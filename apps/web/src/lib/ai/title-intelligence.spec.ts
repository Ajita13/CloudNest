import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { generateWebsiteBuilderWithAi } from '@/lib/ai/site-generator';
import {
  buildApplicationArchitectureFromTitle,
  inferApplicationDomainFromTitle,
} from '@/lib/ai/title-intelligence';
import { compileBuilderToFiles } from '@/lib/builder/compiler';
import {
  createRuntimeEntityRecord,
  deleteRuntimeEntityRecord,
  listRuntimeEntityRecords,
  seedRuntimeDatabaseForProject,
  updateRuntimeEntityRecord,
  type RuntimeDb,
  type RuntimeDbColRef,
  type RuntimeDbDocRef,
} from '@/lib/firebase/app-runtime';

function createMemoryRuntimeDb(): RuntimeDb {
  const store = new Map<string, Record<string, unknown>>();

  const makeDoc = (docPath: string): RuntimeDbDocRef => ({
    id: docPath.split('/').pop() ?? docPath,
    async get() {
      const val = store.get(docPath);
      return {
        exists: val !== undefined,
        id: docPath.split('/').pop() ?? docPath,
        data: () => (val ? structuredClone(val) : undefined),
      };
    },
    async set(data, options) {
      if (options?.merge && store.has(docPath)) {
        store.set(docPath, { ...store.get(docPath)!, ...structuredClone(data) });
      } else {
        store.set(docPath, structuredClone(data));
      }
    },
    async delete() {
      store.delete(docPath);
    },
    collection: (sub) => makeCol(`${docPath}/${sub}`),
  });

  const makeCol = (colPath: string): RuntimeDbColRef => ({
    doc: (id) => makeDoc(`${colPath}/${id}`),
    async get() {
      const docs = Array.from(store.entries())
        .filter(([k]) => k.startsWith(`${colPath}/`) && !k.slice(colPath.length + 1).includes('/'))
        .map(([p, v]) => ({
          id: p.split('/').pop() ?? p,
          data: () => structuredClone(v),
        }));
      return { empty: docs.length === 0, docs };
    },
  });

  return {
    collection: (name) => makeCol(name),
  };
}

describe('Title-to-Complete-Website Intelligence Engine', () => {
  it('auto-discovers distinct architectures, roles, modules, and database schemas from ONLY a project title', () => {
    const cases: Array<[string, string, string]> = [
      ['Hospital Management System', 'hospital', 'appointments'],
      ['Restaurant Management Website', 'restaurant', 'orders'],
      ['College Management System', 'college', 'admissions'],
      ['E-Commerce Platform', 'ecommerce', 'orders'],
      ['Online Learning Platform', 'online_learning', 'enrollments'],
      ['Travel Booking Website', 'travel', 'bookings'],
      ['Job Portal', 'job_portal', 'applications'],
      ['Real Estate Management Platform', 'real_estate', 'viewings'],
      ['Event Management System', 'event', 'registrations'],
      ['Gym Management Website', 'gym', 'memberships'],
      ['Library Management System', 'library', 'borrowings'],
      ['Hotel Booking Platform', 'hotel', 'reservations'],
      ['Personal Portfolio', 'portfolio', 'inquiries'],
      ['Business Website', 'business', 'leads'],
    ];

    for (const [title, expectedDomain, expectedSubEntity] of cases) {
      expect(inferApplicationDomainFromTitle(title)).toBe(expectedDomain);
      const arch = buildApplicationArchitectureFromTitle({ projectTitle: title });
      expect(arch.domain).toBe(expectedDomain);
      expect(arch.primarySubmissionEntity).toBe(expectedSubEntity);
      expect(arch.modules.length).toBeGreaterThanOrEqual(3);
      expect(arch.databaseSchema.length).toBeGreaterThanOrEqual(2);
      expect(arch.apiEndpoints.length).toBeGreaterThanOrEqual(4);
      expect(arch.userRoles.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('generates multi-page full-stack apps with live portal wiring and 100% self-verification pass', async () => {
    for (const title of [
      'Hospital Management System',
      'Library Management System',
      'Job Portal',
      'E-Commerce Platform',
    ]) {
      const res = await generateWebsiteBuilderWithAi({
        projectName: title,
      });

      expect(res.verificationReport.checks.filter((c) => !c.passed)).toEqual([]);
      expect(res.verificationReport.passed).toBe(true);
      expect(res.verificationReport.scorePercent).toBe(100);
      expect(res.builderDocument.pages.some((p) => p.path === '/')).toBe(true);
      expect(res.builderDocument.pages.some((p) => p.path === '/portal')).toBe(true);
      expect(res.builderDocument.pages.some((p) => p.path === '/admin')).toBe(true);

      const files = compileBuilderToFiles(res.builderDocument);
      const indexHtml = files.find((f) => f.relativePath === 'index.html')!.content;
      expect(indexHtml).toContain('data-cn-app-portal="1"');
      expect(indexHtml).toContain('/api/app-runtime/');
      expect(indexHtml).toContain('Staff / Admin Panel');
    }
  });

  it('connects generated entities to real Firestore CRUD, search filtering, coupons, workflows, and cross-user isolation', async () => {
    const db = createMemoryRuntimeDb();
    const arch = buildApplicationArchitectureFromTitle({
      projectTitle: 'Restaurant Management Website',
      slugPlaceholder: 'saffron-bistro',
    });

    await db.collection('slugs').doc('saffron-bistro').set({
      projectId: 'proj_rest_1',
      ownerId: 'owner_1',
    });
    await db.collection('projects').doc('proj_rest_1').set({
      id: 'proj_rest_1',
      ownerId: 'owner_1',
      name: 'Restaurant Management Website',
      slug: 'saffron-bistro',
      status: 'draft',
      appArchitecture: arch,
    });

    const seeded = await seedRuntimeDatabaseForProject(db, 'proj_rest_1', arch);
    expect(seeded.seededRecords).toBeGreaterThanOrEqual(4);

    // Search catalog
    const menuSearch = await listRuntimeEntityRecords({
      db,
      slug: 'saffron-bistro',
      entity: 'menu_items',
      search: 'risotto',
    });
    expect(menuSearch.records.length).toBe(1);
    expect(String(menuSearch.records[0]?.title)).toContain('Risotto');

    // Submit order with SAVE10 coupon (verified server-side calculation)
    const createdOrder = await createRuntimeEntityRecord({
      db,
      slug: 'saffron-bistro',
      entity: 'orders',
      payload: {
        name: 'Aarav',
        email: 'aarav@example.com',
        itemTitle: '2x Truffle Wild Mushroom Risotto',
        subtotalAmount: 50,
        couponCode: 'SAVE10',
      },
    });
    expect(createdOrder.record.totalAmount).toBe('$45.00');
    expect(createdOrder.record.status).toBe('Pending');

    const recId = String(createdOrder.record.id);

    // Cross-user authenticated intruder must receive 403 Forbidden on admin mutation
    await expect(
      updateRuntimeEntityRecord({
        db,
        slug: 'saffron-bistro',
        entity: 'orders',
        recordId: recId,
        patch: { status: 'Delivered' },
        actorUid: 'intruder_user',
      }),
    ).rejects.toMatchObject({ status: 403 });

    // Owner / valid workflow update transitions cleanly
    const updatedOrder = await updateRuntimeEntityRecord({
      db,
      slug: 'saffron-bistro',
      entity: 'orders',
      recordId: recId,
      patch: { status: 'Delivered' },
      actorUid: 'owner_1',
    });
    expect(updatedOrder.record.status).toBe('Delivered');

    // Delete cleanly
    await deleteRuntimeEntityRecord({
      db,
      slug: 'saffron-bistro',
      entity: 'orders',
      recordId: recId,
      actorUid: 'owner_1',
    });

    const afterDelete = await listRuntimeEntityRecords({
      db,
      slug: 'saffron-bistro',
      entity: 'orders',
      includeUnmaskedEmails: true,
    });
    expect(afterDelete.records.some((r) => r.id === recId)).toBe(false);
  });
});
