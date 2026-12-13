import { randomUUID } from 'node:crypto';
import { getAdminDb } from '@/lib/firebase/admin';
import type { ApplicationArchitecture } from '@/lib/ai/title-intelligence';
import type { ProjectDoc } from '@/lib/schemas/firestore';

export class AppRuntimeError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = 'AppRuntimeError';
    this.status = status;
  }
}

export interface RuntimeDbDocRef {
  id: string;
  get(): Promise<{ exists: boolean; id: string; data(): Record<string, unknown> | undefined }>;
  set(data: Record<string, unknown>, options?: { merge?: boolean }): Promise<unknown>;
  delete(): Promise<unknown>;
  collection(name: string): RuntimeDbColRef;
}

export interface RuntimeDbColRef {
  doc(id: string): RuntimeDbDocRef;
  get(): Promise<{ empty: boolean; docs: Array<{ id: string; data(): Record<string, unknown> }> }>;
}

export interface RuntimeDb {
  collection(name: string): RuntimeDbColRef;
}

function sanitizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '')
    .slice(0, 80);
}

function sanitizeEntityName(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 48);
  if (!cleaned) {
    throw new AppRuntimeError('Invalid entity name.', 400);
  }
  return cleaned;
}

function sanitizeRecordId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!cleaned) {
    throw new AppRuntimeError('Invalid record identifier.', 400);
  }
  return cleaned;
}

function sanitizeText(val: unknown, maxLen = 280): string {
  if (typeof val !== 'string') return '';
  return Array.from(val)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('')
    .trim()
    .slice(0, maxLen);
}

function maskEmailForPublicRead(email: string): string {
  const parts = email.split('@');
  if (parts.length !== 2) return '***';
  const [local, domain] = parts;
  const visible = (local ?? '').slice(0, 2);
  return `${visible}***@${domain}`;
}

function recordsCol(db: RuntimeDb, projectId: string, entity: string): RuntimeDbColRef {
  return db
    .collection('app_runtime')
    .doc(projectId)
    .collection('entities')
    .doc(entity)
    .collection('records');
}

export async function resolveRuntimeProjectBySlug(
  db: RuntimeDb,
  rawSlug: string,
): Promise<{ project: ProjectDoc; architecture: ApplicationArchitecture | null }> {
  const slug = sanitizeSlug(rawSlug);
  if (!slug) {
    throw new AppRuntimeError('Invalid application slug.', 400);
  }

  const slugSnap = await db.collection('slugs').doc(slug).get();
  if (!slugSnap.exists) {
    throw new AppRuntimeError('Application not found.', 404);
  }

  const projectId = String(slugSnap.data()?.projectId ?? '');
  if (!projectId) {
    throw new AppRuntimeError('Application project mapping missing.', 404);
  }

  const projectSnap = await db.collection('projects').doc(projectId).get();
  if (!projectSnap.exists) {
    throw new AppRuntimeError('Application project not found.', 404);
  }

  const project = projectSnap.data() as ProjectDoc & {
    appArchitecture?: ApplicationArchitecture | null;
  };
  if (project.status === 'deleting' || project.status === 'paused') {
    throw new AppRuntimeError('Application runtime is unavailable.', 409);
  }

  return {
    project,
    architecture: project.appArchitecture ?? null,
  };
}

export async function seedRuntimeDatabaseForProject(
  db: RuntimeDb,
  projectId: string,
  architecture: ApplicationArchitecture,
): Promise<{ seededCollections: number; seededRecords: number }> {
  let seededCollections = 0;
  let seededRecords = 0;
  const now = new Date().toISOString();

  for (const entity of architecture.databaseSchema) {
    if (!entity.seedRecords.length) continue;
    const entityName = sanitizeEntityName(entity.name);
    const col = recordsCol(db, projectId, entityName);
    const existing = await col.get();
    if (!existing.empty) continue;

    seededCollections += 1;
    for (const seed of entity.seedRecords) {
      const id =
        typeof seed.id === 'string' && seed.id.trim()
          ? sanitizeRecordId(seed.id)
          : `rec_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
      await col.doc(id).set({
        ...seed,
        id,
        createdAt: now,
        updatedAt: now,
      });
      seededRecords += 1;
    }
  }

  return { seededCollections, seededRecords };
}

export async function listRuntimeEntityRecords(params: {
  db?: RuntimeDb | null;
  slug: string;
  entity: string;
  search?: string;
  category?: string;
  status?: string;
  includeUnmaskedEmails?: boolean;
}): Promise<{
  projectId: string;
  projectTitle: string;
  entity: string;
  records: Array<Record<string, unknown>>;
}> {
  const db = params.db ?? (getAdminDb() as unknown as RuntimeDb | null);
  if (!db) {
    throw new AppRuntimeError('Firestore Admin database unavailable.', 503);
  }

  const entity = sanitizeEntityName(params.entity);
  const { project, architecture } = await resolveRuntimeProjectBySlug(db, params.slug);
  const col = recordsCol(db, project.id, entity);
  let snap = await col.get();

  // Auto-seed lazily on first runtime visit if project architecture contains seeds for this entity
  if (snap.empty && architecture) {
    const schemaMatch = architecture.databaseSchema.find(
      (e) => e.name.toLowerCase() === entity && e.seedRecords.length > 0,
    );
    if (schemaMatch) {
      await seedRuntimeDatabaseForProject(db, project.id, {
        ...architecture,
        databaseSchema: [schemaMatch],
      });
      snap = await col.get();
    }
  }

  const entityDef = architecture?.databaseSchema.find((e) => e.name.toLowerCase() === entity);
  const isSubmissionEntity = entityDef?.kind === 'submission';

  const q = (params.search ?? '').trim().toLowerCase();
  const cat = (params.category ?? '').trim().toLowerCase();
  const statusFilter = (params.status ?? '').trim().toLowerCase();

  const records = snap.docs
    .map((d) => {
      const rec = { ...d.data(), id: d.id } as Record<string, unknown>;
      if (isSubmissionEntity && !params.includeUnmaskedEmails && typeof rec.email === 'string') {
        rec.email = maskEmailForPublicRead(rec.email);
      }
      return rec;
    })
    .filter((rec) => {
      if (cat && cat !== 'all') {
        const recCat = String(rec.category ?? '').toLowerCase();
        if (recCat !== cat) return false;
      }
      if (statusFilter && statusFilter !== 'all') {
        const recStatus = String(rec.status ?? '').toLowerCase();
        if (recStatus !== statusFilter) return false;
      }
      if (q) {
        const hay = Object.values(rec)
          .filter((v) => typeof v === 'string' || typeof v === 'number')
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')));

  return {
    projectId: project.id,
    projectTitle: project.name,
    entity,
    records,
  };
}

export async function createRuntimeEntityRecord(params: {
  db?: RuntimeDb | null;
  slug: string;
  entity: string;
  payload: Record<string, unknown>;
  actorUid?: string | null;
}): Promise<{ projectId: string; entity: string; record: Record<string, unknown> }> {
  const db = params.db ?? (getAdminDb() as unknown as RuntimeDb | null);
  if (!db) {
    throw new AppRuntimeError('Firestore Admin database unavailable.', 503);
  }

  const entity = sanitizeEntityName(params.entity);
  const { project, architecture } = await resolveRuntimeProjectBySlug(db, params.slug);
  const entityDef = architecture?.databaseSchema.find((e) => e.name.toLowerCase() === entity);
  const isCatalogWrite = entityDef?.kind === 'catalog';

  // Cross-user isolation: another authenticated user cannot mutate someone else's catalog
  if (isCatalogWrite && params.actorUid && params.actorUid !== project.ownerId) {
    throw new AppRuntimeError('Forbidden.', 403);
  }

  const cleanName = sanitizeText(params.payload.name, 100);
  const cleanTitle = sanitizeText(params.payload.title, 120);
  const cleanEmail = sanitizeText(params.payload.email, 140);
  const cleanCategory = sanitizeText(params.payload.category, 60) || 'General';
  const cleanItemTitle = sanitizeText(params.payload.itemTitle, 160);
  const cleanDescription = sanitizeText(params.payload.description, 400);
  const cleanNotes = sanitizeText(params.payload.notes, 400);
  const cleanPrice = sanitizeText(params.payload.price, 40);
  const cleanMeta = sanitizeText(params.payload.meta, 100);
  const cleanDate = sanitizeText(params.payload.date, 32);
  const cleanCoupon = sanitizeText(params.payload.couponCode, 24).toUpperCase();

  if (isCatalogWrite) {
    if (!cleanTitle) {
      throw new AppRuntimeError('Title is required for catalog items.', 400);
    }
  } else {
    if (!cleanName && !cleanTitle) {
      throw new AppRuntimeError('Your name is required.', 400);
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new AppRuntimeError('Please enter a valid email address.', 400);
    }
  }

  let totalAmount = sanitizeText(params.payload.totalAmount, 32);
  let discountApplied = '';
  const numericSubtotal = Number(params.payload.subtotalAmount);
  if (Number.isFinite(numericSubtotal) && numericSubtotal > 0) {
    if (cleanCoupon === 'SAVE10') {
      const discounted = (numericSubtotal * 0.9).toFixed(2);
      totalAmount = `$${discounted}`;
      discountApplied = 'SAVE10 (10% off)';
    } else {
      totalAmount = `$${numericSubtotal.toFixed(2)}`;
    }
  }

  const defaultStatus = isCatalogWrite
    ? 'Available'
    : (architecture?.workflowStatuses[0] ?? 'Pending');

  const id = `rec_${randomUUID().replace(/-/g, '').slice(0, 12)}`;
  const now = new Date().toISOString();

  const record: Record<string, unknown> = {
    id,
    projectId: project.id,
    entity,
    ...(cleanTitle ? { title: cleanTitle } : {}),
    ...(cleanName ? { name: cleanName } : {}),
    ...(cleanEmail ? { email: cleanEmail } : {}),
    ...(cleanCategory ? { category: cleanCategory } : {}),
    ...(cleanItemTitle ? { itemTitle: cleanItemTitle } : {}),
    ...(cleanDescription ? { description: cleanDescription } : {}),
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    ...(cleanPrice ? { price: cleanPrice } : {}),
    ...(cleanMeta ? { meta: cleanMeta } : {}),
    ...(cleanDate ? { date: cleanDate } : {}),
    ...(cleanCoupon ? { couponCode: cleanCoupon } : {}),
    ...(discountApplied ? { discountApplied } : {}),
    ...(totalAmount ? { totalAmount } : {}),
    status: sanitizeText(params.payload.status, 32) || defaultStatus,
    createdAt: now,
    updatedAt: now,
  };

  await recordsCol(db, project.id, entity).doc(id).set(record);
  return { projectId: project.id, entity, record };
}

export async function updateRuntimeEntityRecord(params: {
  db?: RuntimeDb | null;
  slug: string;
  entity: string;
  recordId: string;
  patch: Record<string, unknown>;
  actorUid?: string | null;
}): Promise<{ projectId: string; entity: string; record: Record<string, unknown> }> {
  const db = params.db ?? (getAdminDb() as unknown as RuntimeDb | null);
  if (!db) {
    throw new AppRuntimeError('Firestore Admin database unavailable.', 503);
  }

  const entity = sanitizeEntityName(params.entity);
  const recordId = sanitizeRecordId(params.recordId);
  const { project } = await resolveRuntimeProjectBySlug(db, params.slug);

  if (params.actorUid && params.actorUid !== project.ownerId) {
    throw new AppRuntimeError('Forbidden.', 403);
  }

  const ref = recordsCol(db, project.id, entity).doc(recordId);
  const existing = await ref.get();
  if (!existing.exists) {
    throw new AppRuntimeError('Record not found.', 404);
  }

  const current = existing.data() ?? {};
  const nextStatus = sanitizeText(params.patch.status, 32);
  const nextNotes = sanitizeText(params.patch.notes, 400);
  const now = new Date().toISOString();

  const updated: Record<string, unknown> = {
    ...current,
    ...(nextStatus ? { status: nextStatus } : {}),
    ...(nextNotes ? { notes: nextNotes } : {}),
    updatedAt: now,
  };

  await ref.set(updated, { merge: true });
  return { projectId: project.id, entity, record: updated };
}

export async function deleteRuntimeEntityRecord(params: {
  db?: RuntimeDb | null;
  slug: string;
  entity: string;
  recordId: string;
  actorUid?: string | null;
}): Promise<void> {
  const db = params.db ?? (getAdminDb() as unknown as RuntimeDb | null);
  if (!db) {
    throw new AppRuntimeError('Firestore Admin database unavailable.', 503);
  }

  const entity = sanitizeEntityName(params.entity);
  const recordId = sanitizeRecordId(params.recordId);
  const { project } = await resolveRuntimeProjectBySlug(db, params.slug);

  if (params.actorUid && params.actorUid !== project.ownerId) {
    throw new AppRuntimeError('Forbidden.', 403);
  }

  const ref = recordsCol(db, project.id, entity).doc(recordId);
  const existing = await ref.get();
  if (!existing.exists) {
    throw new AppRuntimeError('Record not found.', 404);
  }
  await ref.delete();
}
