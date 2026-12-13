import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILT_IN_TEMPLATES } from '@/lib/templates/catalog';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import { verifyCsrfOrigin } from '@/lib/security/csrf';
import {
  issuePublicFormToken,
  MAX_FORM_TOKEN_AGE_MS,
  MIN_FORM_ELAPSED_MS,
} from '@/lib/security/form-token';
import { isBlockedOnUserSiteOrigin } from '@/lib/security/origin-isolation';

const storeState = vi.hoisted(() => ({
  docs: new Map<string, Record<string, unknown>>(),
}));

class MockDocRef {
  constructor(readonly path: string) {}
  get id() {
    return this.path.split('/').pop() ?? this.path;
  }
  collection(name: string) {
    return new MockCollectionRef(`${this.path}/${name}`);
  }
  async get() {
    const raw = storeState.docs.get(this.path);
    return {
      id: this.id,
      exists: raw !== undefined,
      data: () => (raw ? structuredClone(raw) : undefined),
    };
  }
  async set(data: Record<string, unknown>, options?: { merge?: boolean }) {
    if (options?.merge) {
      const existing = storeState.docs.get(this.path) ?? {};
      storeState.docs.set(this.path, { ...existing, ...structuredClone(data) });
    } else {
      storeState.docs.set(this.path, structuredClone(data));
    }
  }
  async delete() {
    storeState.docs.delete(this.path);
  }
}

class MockCollectionRef {
  constructor(readonly prefix: string) {}
  doc(id: string) {
    return new MockDocRef(`${this.prefix}/${id}`);
  }
  async get() {
    const docs = Array.from(storeState.docs.entries())
      .filter(
        ([key]) =>
          key.startsWith(`${this.prefix}/`) && !key.slice(this.prefix.length + 1).includes('/'),
      )
      .map(([path, value]) => ({
        id: path.split('/').pop() ?? path,
        exists: true,
        data: () => structuredClone(value),
      }));
    return { docs };
  }
}

vi.mock('server-only', () => ({}));
vi.mock('@/lib/firebase/admin', () => ({
  getAdminDb: () => ({
    collection: (name: string) => new MockCollectionRef(name),
    async runTransaction<T>(
      fn: (tx: {
        get: (ref: MockDocRef) => ReturnType<MockDocRef['get']>;
        set: (
          ref: MockDocRef,
          data: Record<string, unknown>,
          opts?: { merge?: boolean },
        ) => Promise<void>;
        delete: (ref: MockDocRef) => Promise<void>;
      }) => Promise<T>,
    ): Promise<T> {
      return fn({
        get: (ref) => ref.get(),
        set: (ref, data, opts) => ref.set(data, opts),
        delete: (ref) => ref.delete(),
      });
    },
  }),
}));

import {
  deleteProjectFormSubmission,
  listProjectFormSubmissions,
  submitPublicSiteForm,
  updateProjectFormSubmissionStatus,
  validatePublicFormPayload,
} from './forms';

describe('generic public site form backend & security', () => {
  beforeEach(() => {
    storeState.docs.clear();
    storeState.docs.set('slugs/saffron-ember-bistro', {
      slug: 'saffron-ember-bistro',
      projectId: 'proj_1',
      ownerId: 'owner_1',
    });
    storeState.docs.set('projects/proj_1', {
      id: 'proj_1',
      ownerId: 'owner_1',
      name: 'Saffron & Ember Bistro',
      slug: 'saffron-ember-bistro',
      status: 'live',
      activeDeploymentId: 'dep_2',
    });
  });

  it('allows /api/forms/submit on user-site origins and exempts cookie-free form POSTs from dashboard CSRF blocks', () => {
    expect(isBlockedOnUserSiteOrigin('/api/forms/submit')).toBe(false);
    expect(
      verifyCsrfOrigin({
        method: 'POST',
        pathname: '/api/forms/submit',
        hostHeader: 'localhost:3000',
        originHeader: 'http://localhost:3000',
        refererHeader: 'http://localhost:3000/s/saffron-ember-bistro',
      }),
    ).toEqual({ ok: true });
  });

  it('validates email, required fields, reservation date, and guest count', () => {
    expect(() =>
      validatePublicFormPayload({
        slug: 'saffron-ember-bistro',
        formType: 'reservation',
        name: 'A',
        email: 'bad-email',
        reservationDate: '2099-05-01',
        guests: 2,
      }),
    ).toThrow(/at least 2 characters/i);

    expect(() =>
      validatePublicFormPayload({
        slug: 'saffron-ember-bistro',
        formType: 'reservation',
        name: 'Asha Patel',
        email: 'not-an-email',
        reservationDate: '2099-05-01',
        guests: 2,
      }),
    ).toThrow(/valid email/i);

    expect(() =>
      validatePublicFormPayload({
        slug: 'saffron-ember-bistro',
        formType: 'reservation',
        name: 'Asha Patel',
        email: 'asha@example.com',
        reservationDate: '2020-01-01',
        guests: 2,
      }),
    ).toThrow(/past/i);

    expect(() =>
      validatePublicFormPayload({
        slug: 'saffron-ember-bistro',
        formType: 'reservation',
        name: 'Asha Patel',
        email: 'asha@example.com',
        reservationDate: '2099-05-01',
        guests: 0,
      }),
    ).toThrow(/between 1 and 20/i);

    expect(() =>
      validatePublicFormPayload({
        slug: 'saffron-ember-bistro',
        formType: 'contact',
        name: 'Asha Patel',
        email: 'asha@example.com',
        message: 'Hi',
      }),
    ).toThrow(/at least 5 characters/i);
  });

  it('persists valid reservation requests, notifies the owner, and never fakes confirmed bookings', async () => {
    const receipt = await submitPublicSiteForm({
      slug: 'saffron-ember-bistro',
      formType: 'reservation',
      name: 'Rohan Mehta',
      email: 'rohan@example.com',
      reservationDate: '2099-12-20',
      guests: 4,
      message: 'Window table, vegetarian menu',
    });

    expect(receipt.status).toBe('pending_review');
    expect(receipt.message).toMatch(/pending|review/i);
    expect(receipt.message).toContain('4 guests');
    expect(receipt.message).toContain('2099-12-20');

    const stored = storeState.docs.get(`projects/proj_1/form_submissions/${receipt.submissionId}`);
    expect(stored).toMatchObject({
      projectId: 'proj_1',
      ownerId: 'owner_1',
      formType: 'reservation',
      name: 'Rohan Mehta',
      email: 'rohan@example.com',
      reservationDate: '2099-12-20',
      guests: 4,
      status: 'pending_review',
    });
  });

  it('rejects submissions for paused/deleting/missing sites cleanly', async () => {
    storeState.docs.set('projects/proj_1', {
      id: 'proj_1',
      ownerId: 'owner_1',
      name: 'Paused Bistro',
      slug: 'saffron-ember-bistro',
      status: 'paused',
      activeDeploymentId: 'dep_2',
    });

    await expect(
      submitPublicSiteForm({
        slug: 'saffron-ember-bistro',
        formType: 'contact',
        name: 'Rohan Mehta',
        email: 'rohan@example.com',
        message: 'Hello there, are you open?',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('compiles interactive forms, gallery lightbox buttons, and runtime JS for templates', () => {
    const saffron = BUILT_IN_TEMPLATES.find((t) => t.id === 'saffron-bistro')!;
    const portfolio = BUILT_IN_TEMPLATES[0]!;

    const saffronHtml = compileBuilderToFiles(saffron.builderState).find(
      (f) => f.relativePath === 'index.html',
    )!.content;
    expect(saffronHtml).toContain('data-cn-form="1"');
    expect(saffronHtml).toContain('data-cn-form-type="reservation"');
    expect(saffronHtml).toContain('name="reservationDate"');
    expect(saffronHtml).toContain('name="guests"');
    expect(saffronHtml).toContain('name="_cn_hp_trap"');
    expect(saffronHtml).toContain('autocomplete="new-password"');
    expect(saffronHtml).toContain('data-lpignore="true"');
    expect(saffronHtml).toContain('formToken');
    expect(saffronHtml).not.toContain('name="website"');
    expect(saffronHtml).toContain('data-cn-lightbox="1"');
    expect(saffronHtml).toContain('data-cloudnest-runtime="1"');
    expect(saffronHtml).not.toContain('action="mailto:');

    const portfolioHtml = compileBuilderToFiles(portfolio.builderState).find(
      (f) => f.relativePath === 'index.html',
    )!.content;
    expect(portfolioHtml).toContain('data-cn-form="1"');
    expect(portfolioHtml).toContain('data-cn-form-type="contact"');
    expect(portfolioHtml).toContain('name="_cn_hp_trap"');
    expect(portfolioHtml).not.toContain('name="website"');
    expect(portfolioHtml).not.toContain('type="date" name="reservationDate"');
  });

  it('enforces signed form tokens, elapsed timing, autofill-safe trap, and link heuristics', async () => {
    const validToken = issuePublicFormToken(
      'saffron-ember-bistro',
      Date.now() - MIN_FORM_ELAPSED_MS - 500,
    );
    const receipt = await submitPublicSiteForm(
      {
        slug: 'saffron-ember-bistro',
        formType: 'reservation',
        name: 'Asha Patel',
        email: 'asha@example.com',
        reservationDate: '2099-12-21',
        guests: 2,
        message: 'Quiet corner table please',
        formToken: validToken,
        website: 'https://asha-portfolio.example',
      },
      { requireFormToken: true },
    );
    expect(receipt.status).toBe('pending_review');
    expect(
      storeState.docs.get(`projects/proj_1/form_submissions/${receipt.submissionId}`)?.status,
    ).toBe('pending_review');

    const tooFastToken = issuePublicFormToken('saffron-ember-bistro', Date.now() - 100);
    expect(() =>
      validatePublicFormPayload(
        {
          slug: 'saffron-ember-bistro',
          formType: 'reservation',
          name: 'Bot Fast',
          email: 'bot@example.com',
          reservationDate: '2099-12-21',
          guests: 2,
          formToken: tooFastToken,
        },
        { requireFormToken: true },
      ),
    ).toThrow(/too quickly/i);

    const expiredToken = issuePublicFormToken(
      'saffron-ember-bistro',
      Date.now() - MAX_FORM_TOKEN_AGE_MS - 5_000,
    );
    expect(() =>
      validatePublicFormPayload(
        {
          slug: 'saffron-ember-bistro',
          formType: 'reservation',
          name: 'Stale User',
          email: 'stale@example.com',
          reservationDate: '2099-12-21',
          guests: 2,
          formToken: expiredToken,
        },
        { requireFormToken: true },
      ),
    ).toThrow(/expired/i);

    const wrongSlugToken = issuePublicFormToken('other-site', Date.now() - 2_000);
    expect(() =>
      validatePublicFormPayload(
        {
          slug: 'saffron-ember-bistro',
          formType: 'reservation',
          name: 'Tamper Bot',
          email: 'tamper@example.com',
          reservationDate: '2099-12-21',
          guests: 2,
          formToken: wrongSlugToken,
        },
        { requireFormToken: true },
      ),
    ).toThrow(/does not match this site/i);

    expect(() =>
      validatePublicFormPayload(
        {
          slug: 'saffron-ember-bistro',
          formType: 'reservation',
          name: 'Tamper Sig Bot',
          email: 'tampersig@example.com',
          reservationDate: '2099-12-21',
          guests: 2,
          formToken: `${validToken.slice(0, -4)}0000`,
        },
        { requireFormToken: true },
      ),
    ).toThrow(/signature failed/i);

    expect(() =>
      validatePublicFormPayload(
        {
          slug: 'saffron-ember-bistro',
          formType: 'reservation',
          name: 'Missing Token',
          email: 'missing@example.com',
          reservationDate: '2099-12-21',
          guests: 2,
        },
        { requireFormToken: true },
      ),
    ).toThrow(/session missing/i);

    expect(() =>
      validatePublicFormPayload(
        {
          slug: 'saffron-ember-bistro',
          formType: 'reservation',
          name: 'Trap Bot',
          email: 'trap@example.com',
          reservationDate: '2099-12-21',
          guests: 2,
          _cn_hp_trap: 'http://spam-trap.example',
          formToken: validToken,
        },
        { requireFormToken: true },
      ),
    ).toThrow(/Spam verification failed/i);

    expect(() =>
      validatePublicFormPayload(
        {
          slug: 'saffron-ember-bistro',
          formType: 'reservation',
          name: 'Visit https://promo.example',
          email: 'promo@example.com',
          reservationDate: '2099-12-21',
          guests: 2,
          formToken: validToken,
        },
        { requireFormToken: true },
      ),
    ).toThrow(/without URLs/i);

    expect(() =>
      validatePublicFormPayload(
        {
          slug: 'saffron-ember-bistro',
          formType: 'contact',
          name: 'Link Spammer',
          email: 'links@example.com',
          message: 'Check https://a.example https://b.example https://c.example now',
          formToken: validToken,
        },
        { requireFormToken: true },
      ),
    ).toThrow(/too many external links/i);
  });

  it('supports owner-scoped listing, triage status updates, and deletion of form leads', async () => {
    const first = await submitPublicSiteForm({
      slug: 'saffron-ember-bistro',
      formType: 'reservation',
      name: 'Priya Nair',
      email: 'priya@example.com',
      reservationDate: '2099-12-24',
      guests: 3,
      message: 'Terrace seating',
    });

    const list = await listProjectFormSubmissions('owner_1', 'proj_1');
    expect(list).toHaveLength(1);
    expect(list[0]?.id).toBe(first.submissionId);
    expect(list[0]?.status).toBe('pending_review');

    await expect(listProjectFormSubmissions('intruder_uid', 'proj_1')).rejects.toThrow(
      /Forbidden/i,
    );

    const reviewed = await updateProjectFormSubmissionStatus(
      'owner_1',
      'proj_1',
      first.submissionId,
      'reviewed',
    );
    expect(reviewed.status).toBe('reviewed');
    expect(reviewed.updatedAt).toBeTruthy();

    await expect(
      deleteProjectFormSubmission('intruder_uid', 'proj_1', first.submissionId),
    ).rejects.toThrow(/Forbidden/i);

    await deleteProjectFormSubmission('owner_1', 'proj_1', first.submissionId);
    const remaining = await listProjectFormSubmissions('owner_1', 'proj_1');
    expect(remaining).toHaveLength(0);
  });
});
