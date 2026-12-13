import 'server-only';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { getAdminDb } from '@/lib/firebase/admin';
import { recordActivity, recordNotification } from '@/lib/firebase/activity';
import {
  runProjectMutationTransaction,
  type ProjectTransactionDb,
} from '@/lib/firebase/project-cleanup';
import { verifyPublicFormToken } from '@/lib/security/form-token';
import {
  formSubmissionDocSchema,
  type FormSubmissionDoc,
  type ProjectDoc,
} from '@/lib/schemas/firestore';

export class FormSubmissionError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'FormSubmissionError';
    this.status = status;
  }
}

export const publicFormInputSchema = z.object({
  slug: z.string().trim().min(1, 'Missing website identifier.').max(64),
  formType: z.enum(['contact', 'reservation']).default('contact'),
  name: z
    .string()
    .trim()
    .min(2, 'Please enter your full name (at least 2 characters).')
    .max(120, 'Name must be 120 characters or fewer.'),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address.')
    .max(180, 'Email must be 180 characters or fewer.'),
  message: z
    .string()
    .trim()
    .max(2000, 'Message must be 2,000 characters or fewer.')
    .optional()
    .default(''),
  reservationDate: z.string().trim().optional().nullable(),
  guests: z.union([z.number(), z.string()]).optional().nullable(),
  recipientEmail: z.string().trim().max(180).optional().nullable(),
  pagePath: z.string().trim().max(240).optional().default('/'),
  _cn_hp_trap: z.string().optional().default(''),
  formToken: z.string().trim().max(256).optional().default(''),
});

export type PublicFormInput = z.infer<typeof publicFormInputSchema>;

const URL_PATTERN = /\b(?:https?:\/\/|www\.)\S+/gi;

function parseValidCalendarDate(raw: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export interface ValidateFormOptions {
  requireFormToken?: boolean;
  nowMs?: number;
  minElapsedMs?: number;
}

export function validatePublicFormPayload(
  rawInput: unknown,
  options?: ValidateFormOptions,
): {
  slug: string;
  formType: 'contact' | 'reservation';
  name: string;
  email: string;
  message: string;
  reservationDate: string | null;
  guests: number | null;
  recipientEmail: string | null;
  pagePath: string;
} {
  const parsed = publicFormInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new FormSubmissionError(
      parsed.error.issues[0]?.message ?? 'Please check the form fields and try again.',
      400,
    );
  }

  const data = parsed.data;
  if (data._cn_hp_trap && data._cn_hp_trap.trim().length > 0) {
    throw new FormSubmissionError(
      'Spam verification failed: a hidden anti-spam field was modified unexpectedly. Please reload the page and try again.',
      400,
    );
  }

  if (options?.requireFormToken || data.formToken.length > 0) {
    const tokenCheck = verifyPublicFormToken(data.formToken, data.slug, {
      nowMs: options?.nowMs,
      minElapsedMs: options?.minElapsedMs,
    });
    if (!tokenCheck.ok) {
      throw new FormSubmissionError(tokenCheck.reason, 400);
    }
  }

  if (URL_PATTERN.test(data.name)) {
    URL_PATTERN.lastIndex = 0;
    throw new FormSubmissionError(
      'Please enter your real name without URLs or website links.',
      400,
    );
  }
  URL_PATTERN.lastIndex = 0;

  const messageUrls = data.message.match(URL_PATTERN) ?? [];
  if (messageUrls.length >= 3) {
    throw new FormSubmissionError(
      'Your note contains too many external links. Please keep notes concise and try again.',
      400,
    );
  }

  if (data.formType === 'reservation') {
    const rawDate = data.reservationDate?.trim() ?? '';
    const parsedDate = parseValidCalendarDate(rawDate);
    if (!parsedDate) {
      throw new FormSubmissionError('Please choose a valid reservation date (YYYY-MM-DD).', 400);
    }

    // Allow UTC-12 minimum so visitors in western timezones can book "today" reliably
    const earliestToday = new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (rawDate < earliestToday) {
      throw new FormSubmissionError('Reservation date cannot be in the past.', 400);
    }

    const numericGuests =
      typeof data.guests === 'number'
        ? data.guests
        : typeof data.guests === 'string' && data.guests.trim().length > 0
          ? Number(data.guests)
          : Number.NaN;
    if (!Number.isInteger(numericGuests) || numericGuests < 1 || numericGuests > 20) {
      throw new FormSubmissionError('Guest count must be a whole number between 1 and 20.', 400);
    }

    return {
      slug: data.slug.toLowerCase(),
      formType: 'reservation',
      name: data.name,
      email: data.email.toLowerCase(),
      message: data.message.trim(),
      reservationDate: rawDate,
      guests: numericGuests,
      recipientEmail: data.recipientEmail?.trim() || null,
      pagePath: data.pagePath || '/',
    };
  }

  if (data.message.trim().length < 5) {
    throw new FormSubmissionError('Please enter a message (at least 5 characters).', 400);
  }

  return {
    slug: data.slug.toLowerCase(),
    formType: 'contact',
    name: data.name,
    email: data.email.toLowerCase(),
    message: data.message.trim(),
    reservationDate: null,
    guests: null,
    recipientEmail: data.recipientEmail?.trim() || null,
    pagePath: data.pagePath || '/',
  };
}

export interface FormSubmissionReceipt {
  submissionId: string;
  formType: 'contact' | 'reservation';
  status: 'pending_review';
  receivedAt: string;
  message: string;
}

/** Validates, persists, and notifies the CloudNest site owner for a public site form submission. */
export async function submitPublicSiteForm(
  rawInput: unknown,
  options?: ValidateFormOptions,
): Promise<FormSubmissionReceipt> {
  const input = validatePublicFormPayload(rawInput, options);

  const db = getAdminDb();
  if (!db) {
    throw new FormSubmissionError(
      'Form submissions require Firebase Firestore to be configured on the server.',
      503,
    );
  }

  const slugSnap = await db.collection('slugs').doc(input.slug).get();
  if (!slugSnap.exists) {
    throw new FormSubmissionError('Published site was not found for this form.', 404);
  }

  const { projectId } = slugSnap.data() as { projectId: string };
  const projectSnap = await db.collection('projects').doc(projectId).get();
  if (!projectSnap.exists) {
    throw new FormSubmissionError('Associated project was not found.', 404);
  }

  const project = projectSnap.data() as ProjectDoc;
  if (!project.activeDeploymentId || project.status === 'paused' || project.status === 'deleting') {
    throw new FormSubmissionError(
      'This published website is currently paused or inactive and cannot accept submissions.',
      409,
    );
  }

  const submissionId = `sub_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const now = new Date().toISOString();
  const doc: FormSubmissionDoc = formSubmissionDocSchema.parse({
    id: submissionId,
    projectId: project.id,
    ownerId: project.ownerId,
    slug: project.slug,
    formType: input.formType,
    name: input.name,
    email: input.email,
    message: input.message,
    reservationDate: input.reservationDate,
    guests: input.guests,
    recipientEmail: input.recipientEmail,
    pagePath: input.pagePath,
    status: 'pending_review',
    createdAt: now,
  });

  await db
    .collection('projects')
    .doc(project.id)
    .collection('form_submissions')
    .doc(submissionId)
    .set(doc);

  const shortRef = submissionId.slice(-6).toUpperCase();
  const ownerMessage =
    doc.formType === 'reservation'
      ? `${doc.name} (${doc.email}) requested a table for ${doc.guests} on ${doc.reservationDate}${doc.message ? `: ${doc.message}` : '.'}`
      : `${doc.name} (${doc.email}) sent a message: ${doc.message}`;

  await Promise.all([
    recordNotification({
      userId: project.ownerId,
      type: 'system',
      title:
        doc.formType === 'reservation'
          ? `Reservation request on ${project.name}`
          : `New inquiry on ${project.name}`,
      message: ownerMessage.slice(0, 300),
      href: `/dashboard/projects/${project.id}?tab=submissions`,
    }),
    recordActivity({
      userId: project.ownerId,
      action:
        doc.formType === 'reservation' ? 'form.reservation_requested' : 'form.contact_submitted',
      resourceType: 'project',
      resourceName: project.name,
      details: `${doc.name} (${doc.email}) — Ref ${shortRef}`,
    }),
  ]);

  const userFacingMessage =
    doc.formType === 'reservation'
      ? `Request logged (Ref #${shortRef}) for ${doc.guests} guest${doc.guests === 1 ? '' : 's'} on ${doc.reservationDate}. Your request was saved for venue review; live email/table confirmation requires connecting an email or booking service.`
      : `Inquiry logged (Ref #${shortRef}) and forwarded to the site owner's dashboard for review.`;

  return {
    submissionId,
    formType: doc.formType,
    status: 'pending_review',
    receivedAt: now,
    message: userFacingMessage,
  };
}

/** Lists all form submissions for a project owned by `uid`, sorted newest first. */
export async function listProjectFormSubmissions(
  uid: string,
  projectId: string,
): Promise<FormSubmissionDoc[]> {
  const db = getAdminDb();
  if (!db) {
    return [];
  }

  const projectSnap = await db.collection('projects').doc(projectId).get();
  if (!projectSnap.exists) {
    throw new FormSubmissionError('Project not found.', 404);
  }
  const project = projectSnap.data() as ProjectDoc;
  if (project.ownerId !== uid) {
    throw new FormSubmissionError('Forbidden', 403);
  }

  const snap = await db.collection('projects').doc(projectId).collection('form_submissions').get();

  return snap.docs
    .map((doc) => formSubmissionDocSchema.safeParse(doc.data()))
    .filter((parsed): parsed is { success: true; data: FormSubmissionDoc } => parsed.success)
    .map((parsed) => parsed.data)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Updates a form submission review status (pending_review, reviewed, or archived). */
export async function updateProjectFormSubmissionStatus(
  uid: string,
  projectId: string,
  submissionId: string,
  status: FormSubmissionDoc['status'],
): Promise<FormSubmissionDoc> {
  const db = getAdminDb();
  if (!db) {
    throw new FormSubmissionError('Firebase Admin Firestore is not configured.', 503);
  }

  return runProjectMutationTransaction({
    db: db as unknown as ProjectTransactionDb,
    projectId,
    uid,
    action: 'updated form lead status',
    createError: (message, code) => new FormSubmissionError(message, code),
    mutate: async ({ tx, projectRef, project }) => {
      const typedProject = project as unknown as ProjectDoc;
      const subRef = (projectRef as unknown as FirebaseFirestore.DocumentReference)
        .collection('form_submissions')
        .doc(submissionId);
      const subSnap = await (tx as unknown as FirebaseFirestore.Transaction).get(subRef);
      if (!subSnap.exists) {
        throw new FormSubmissionError('Form submission not found.', 404);
      }

      const existing = formSubmissionDocSchema.parse(subSnap.data());
      const now = new Date().toISOString();
      const updated: FormSubmissionDoc = {
        ...existing,
        status,
        updatedAt: now,
      };
      (tx as unknown as FirebaseFirestore.Transaction).set(subRef, updated, { merge: true });

      void recordActivity({
        userId: uid,
        action: `form.${status}`,
        resourceType: 'project',
        resourceName: typedProject.name,
        details: `${existing.name} (${existing.email}) marked ${status.replace('_', ' ')}`,
      });
      return updated;
    },
  });
}

/** Permanently deletes a single form submission under a project owned by `uid`. */
export async function deleteProjectFormSubmission(
  uid: string,
  projectId: string,
  submissionId: string,
): Promise<void> {
  const db = getAdminDb();
  if (!db) {
    throw new FormSubmissionError('Firebase Admin Firestore is not configured.', 503);
  }

  await runProjectMutationTransaction({
    db: db as unknown as ProjectTransactionDb,
    projectId,
    uid,
    action: 'deleted form lead',
    createError: (message, code) => new FormSubmissionError(message, code),
    mutate: async ({ tx, projectRef, project }) => {
      const typedProject = project as unknown as ProjectDoc;
      const subRef = (projectRef as unknown as FirebaseFirestore.DocumentReference)
        .collection('form_submissions')
        .doc(submissionId);
      const subSnap = await (tx as unknown as FirebaseFirestore.Transaction).get(subRef);
      if (!subSnap.exists) {
        throw new FormSubmissionError('Form submission not found.', 404);
      }
      const existing = subSnap.data() as Partial<FormSubmissionDoc>;
      (tx as unknown as FirebaseFirestore.Transaction).delete(subRef);

      void recordActivity({
        userId: uid,
        action: 'form.deleted',
        resourceType: 'project',
        resourceName: typedProject.name,
        details: `Deleted submission from ${existing.email ?? submissionId}`,
      });
    },
  });
}
