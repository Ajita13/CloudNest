/**
 * Rejects project mutations or deployments while cleanup (`deleting` state) is pending,
 * leaving deletion retries unblocked.
 */
export function assertProjectNotDeleting(
  status: string | null | undefined,
  action: string,
  createError: (message: string, httpStatus: number) => Error,
): void {
  if (status === 'deleting') {
    throw createError(
      `Project deletion is pending and cannot be ${action}. Retry deletion instead.`,
      409,
    );
  }
}

/**
 * Structural Firestore interfaces allowing cleanup helpers to accept both
 * Firebase Admin SDK instances and deterministic in-memory test doubles.
 */
export interface CleanupWriteBatch {
  set(ref: CleanupDocRef, data: Record<string, unknown>, options?: { merge?: boolean }): unknown;
  delete(ref: CleanupDocRef): unknown;
  commit(): Promise<unknown>;
}

export interface CleanupDocSnapshot {
  id: string;
  exists: boolean;
  ref: CleanupDocRef;
  data(): Record<string, unknown> | undefined;
}

export interface CleanupQuerySnapshot {
  size: number;
  docs: CleanupDocSnapshot[];
}

export interface CleanupQuery {
  where?(field: string, op: '==' | '!=', value: unknown): CleanupQuery;
  get(): Promise<CleanupQuerySnapshot>;
}

export interface CleanupCollectionRef {
  doc(id: string): CleanupDocRef;
  where(field: string, op: '==' | '!=', value: unknown): CleanupQuery;
  get(): Promise<CleanupQuerySnapshot>;
  listDocuments?: () => Promise<CleanupDocRef[]>;
}

export interface CleanupDocRef {
  id: string;
  path?: string;
  get(): Promise<CleanupDocSnapshot>;
  set(data: Record<string, unknown>, options?: { merge?: boolean }): Promise<unknown>;
  delete(): Promise<unknown>;
  collection(name: string): CleanupCollectionRef;
  listCollections?: () => Promise<CleanupCollectionRef[]>;
}

export interface CleanupTransaction {
  get(ref: CleanupDocRef): Promise<CleanupDocSnapshot>;
  get(query: CleanupQuery): Promise<CleanupQuerySnapshot>;
  set(ref: CleanupDocRef, data: Record<string, unknown>, options?: { merge?: boolean }): unknown;
  delete(ref: CleanupDocRef): unknown;
}

export interface CleanupDb {
  collection(name: string): CleanupCollectionRef;
  batch(): CleanupWriteBatch;
  recursiveDelete?: (ref: CleanupDocRef) => Promise<void>;
  runTransaction?: <T>(fn: (tx: CleanupTransaction) => Promise<T>) => Promise<T>;
}

export interface CleanupBucketFile {
  name?: string;
  delete(options?: { ignoreNotFound?: boolean }): Promise<unknown>;
}

export interface CleanupBucket {
  deleteFiles(options: { prefix: string }): Promise<unknown>;
  file?: (path: string) => CleanupBucketFile;
  getFiles?: (options: { prefix: string }) => Promise<[CleanupBucketFile[], ...unknown[]]>;
}

function validatePathSegment(segment: string, label: string): string {
  if (
    !segment ||
    segment.includes('/') ||
    segment.includes('\\') ||
    segment.includes('..') ||
    segment.includes('\0')
  ) {
    throw new Error(`Invalid ${label} for Storage path scoping.`);
  }
  return segment;
}

function generateStorageVersionTag(): string {
  const token =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : Math.random().toString(36).slice(2, 14);
  return `${Date.now().toString(36)}_${token}`;
}

/**
 * Builds an immutable, unique Storage object path scoped strictly under `users/{uid}/projects/{projectId}/v/{versionTag}/`
 * so updates and overwrites never mutate existing committed Storage objects in place.
 */
export function buildVersionedProjectStoragePath(
  uid: string,
  projectId: string,
  relativePath: string,
  versionTag = generateStorageVersionTag(),
): string {
  validatePathSegment(uid, 'uid');
  validatePathSegment(projectId, 'projectId');
  const cleanRel = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  return `users/${uid}/projects/${projectId}/v/${versionTag}/${cleanRel}`;
}

/**
 * Verifies project existence, ownership, and non-deleting status immediately before writing bytes
 * to external Firebase Storage so late writes are rejected early whenever deletion has begun.
 */
export async function assertProjectStillMutableForStorage(params: {
  db: ProjectTransactionDb;
  projectId: string;
  uid?: string;
  action: string;
  createError: (message: string, httpStatus: number) => Error;
}): Promise<void> {
  const snap = await params.db.collection('projects').doc(params.projectId).get();
  if (!snap.exists) {
    throw params.createError(
      `Project deletion completed while attempting to ${params.action}.`,
      409,
    );
  }
  const project = snap.data() ?? {};
  if (params.uid !== undefined && project.ownerId !== params.uid) {
    throw params.createError('Forbidden.', 403);
  }
  assertProjectNotDeleting(
    project.status as string | null | undefined,
    params.action,
    params.createError,
  );
}

function isStorageNotFoundError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const candidate = err as { code?: unknown; status?: unknown; message?: unknown };
  if (candidate.code === 404 || candidate.status === 404) return true;
  return (
    typeof candidate.message === 'string' &&
    /no such object|not found|does not exist/i.test(candidate.message)
  );
}

function isProjectOwnedStoragePath(objectPath: string, allowedPrefixes: string[]): boolean {
  if (
    !objectPath ||
    objectPath.includes('..') ||
    objectPath.includes('\0') ||
    objectPath.includes('\\')
  ) {
    return false;
  }
  return allowedPrefixes.some(
    (prefix) => objectPath.startsWith(prefix) && objectPath.length > prefix.length,
  );
}

/**
 * Idempotently deletes and reconciles all Firebase Storage objects scoped strictly to one project.
 * Missing objects (`404`) are ignored cleanly, whereas unexpected Storage failures are rethrown so
 * `projects/{projectId}` stays in `deleting` state for safe retry.
 */
export async function reconcileProjectStorageCleanup(
  bucket: CleanupBucket,
  params: {
    uid: string;
    projectId: string;
    slug?: string | null;
    knownFilePaths?: string[];
    knownDeploymentPrefixes?: string[];
  },
): Promise<void> {
  const uid = validatePathSegment(params.uid, 'uid');
  const projectId = validatePathSegment(params.projectId, 'projectId');
  const slug = params.slug ? validatePathSegment(params.slug, 'slug') : null;

  const projectFilesPrefix = `users/${uid}/projects/${projectId}/`;
  const projectStagingPrefix = `users/${uid}/staging/${projectId}/`;
  const siteBundlePrefix = slug ? `sites/${slug}/` : null;

  const allowedPrefixes = [
    projectFilesPrefix,
    projectStagingPrefix,
    ...(siteBundlePrefix ? [siteBundlePrefix] : []),
  ];

  const baseDeletePrefixes = [projectFilesPrefix, ...(siteBundlePrefix ? [siteBundlePrefix] : [])];

  // Delete explicit deployment prefixes known from Firestore if scoped under the project's slug prefix
  if (siteBundlePrefix && params.knownDeploymentPrefixes) {
    for (const rawPrefix of params.knownDeploymentPrefixes) {
      const normalizedPrefix = rawPrefix.endsWith('/') ? rawPrefix : `${rawPrefix}/`;
      if (
        isProjectOwnedStoragePath(normalizedPrefix, [siteBundlePrefix]) &&
        !baseDeletePrefixes.includes(normalizedPrefix)
      ) {
        baseDeletePrefixes.push(normalizedPrefix);
      }
    }
  }

  // Delete known project file Storage paths explicitly before prefix sweep
  if (typeof bucket.file === 'function' && params.knownFilePaths?.length) {
    for (const filePath of params.knownFilePaths) {
      if (!isProjectOwnedStoragePath(filePath, allowedPrefixes)) continue;
      try {
        await bucket.file(filePath).delete({ ignoreNotFound: true });
      } catch (err) {
        if (!isStorageNotFoundError(err)) throw err;
      }
    }
  }

  for (const prefix of baseDeletePrefixes) {
    try {
      await bucket.deleteFiles({ prefix });
    } catch (err) {
      if (!isStorageNotFoundError(err)) throw err;
    }
  }

  // Reconcile any remaining objects (including staging uploads or stragglers) when getFiles is available
  if (typeof bucket.getFiles === 'function') {
    for (const prefix of allowedPrefixes) {
      try {
        await bucket.deleteFiles({ prefix });
      } catch (err) {
        if (!isStorageNotFoundError(err)) throw err;
      }

      let remainingFiles: Array<{
        name?: string;
        delete?: (options?: { ignoreNotFound?: boolean }) => Promise<unknown>;
      }> = [];
      try {
        const [listed] = await bucket.getFiles({ prefix });
        remainingFiles = listed;
      } catch (err) {
        if (!isStorageNotFoundError(err)) throw err;
      }

      for (const obj of remainingFiles) {
        const objPath = obj.name ?? '';
        if (!isProjectOwnedStoragePath(objPath, allowedPrefixes)) continue;
        try {
          if (typeof obj.delete === 'function') {
            await obj.delete({ ignoreNotFound: true });
          } else if (typeof bucket.file === 'function') {
            await bucket.file(objPath).delete({ ignoreNotFound: true });
          }
        } catch (err) {
          if (!isStorageNotFoundError(err)) throw err;
        }
      }
    }
  }
}

export interface ProjectTransactionDb {
  collection(name: string): CleanupCollectionRef;
  runTransaction<T>(fn: (tx: CleanupTransaction) => Promise<T>): Promise<T>;
}

export interface MutationLeaseRecord {
  leaseId?: string;
  ownerToken?: string;
  action: string;
  acquiredAt?: string;
  renewedAt?: string;
  expiresAt: string;
  hardDeadlineAt?: string;
}

export interface LeaseDrainOptions {
  /** Maximum time DELETE waits for active leases to release before returning a retryable 409. */
  drainTimeoutMs?: number;
  /** Polling interval while draining active leases. */
  pollIntervalMs?: number;
  /** Safety window after a lease's TTL expires before treating a stalled/crashed lease as dead. */
  expiredLeaseGraceMs?: number;
  /** Extra quiescence delay after active leases release/drain before Storage reconciliation. */
  postDrainGraceMs?: number;
}

export const DEFAULT_MUTATION_LEASE_TTL_MS = 15_000;
export const DEFAULT_MUTATION_LEASE_RENEW_INTERVAL_MS = 5_000;
export const DEFAULT_MUTATION_MAX_OPERATION_MS = 90_000;
export const DEFAULT_DRAIN_TIMEOUT_MS = 10_000;
export const DEFAULT_DRAIN_POLL_INTERVAL_MS = 150;
export const DEFAULT_EXPIRED_LEASE_GRACE_MS = 3_000;
export const DEFAULT_POST_DRAIN_GRACE_MS = 300;

function sleep(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function generateLeaseId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `lease_${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  }
  return `lease_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function generateLeaseOwnerToken(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `tok_${globalThis.crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `tok_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
}

function parseLeaseEntries(rawLeases: unknown): Array<[string, MutationLeaseRecord]> {
  if (!rawLeases || typeof rawLeases !== 'object' || Array.isArray(rawLeases)) {
    return [];
  }
  const parsed: Array<[string, MutationLeaseRecord]> = [];
  for (const [id, entry] of Object.entries(rawLeases as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Partial<MutationLeaseRecord>;
    if (typeof rec.expiresAt !== 'string') continue;
    parsed.push([
      id,
      {
        leaseId: typeof rec.leaseId === 'string' ? rec.leaseId : id,
        ownerToken: typeof rec.ownerToken === 'string' ? rec.ownerToken : undefined,
        action: typeof rec.action === 'string' ? rec.action : 'mutation',
        acquiredAt: typeof rec.acquiredAt === 'string' ? rec.acquiredAt : undefined,
        renewedAt: typeof rec.renewedAt === 'string' ? rec.renewedAt : undefined,
        expiresAt: rec.expiresAt,
        hardDeadlineAt: typeof rec.hardDeadlineAt === 'string' ? rec.hardDeadlineAt : undefined,
      },
    ]);
  }
  return parsed;
}

function pruneExpiredLeases(
  rawLeases: unknown,
  nowMs: number,
  graceMs = 0,
): Record<string, MutationLeaseRecord> {
  const active: Record<string, MutationLeaseRecord> = {};
  for (const [id, rec] of parseLeaseEntries(rawLeases)) {
    const expiresMs = Date.parse(rec.expiresAt);
    if (Number.isFinite(expiresMs) && expiresMs + graceMs > nowMs) {
      active[id] = rec;
    }
  }
  return active;
}

export interface ProjectMutationTxContext {
  tx: CleanupTransaction;
  projectRef: CleanupDocRef;
  project: Record<string, unknown>;
}

/**
 * Executes a single atomic Firestore transaction verifying project existence, optional ownership,
 * and `status !== 'deleting'` before any mutation writes proceed.
 */
export async function runProjectMutationTransaction<T>(params: {
  db: ProjectTransactionDb;
  projectId: string;
  uid?: string;
  action: string;
  createError: (message: string, httpStatus: number) => Error;
  missingAsConflict?: boolean;
  mutate: (ctx: ProjectMutationTxContext) => Promise<T>;
}): Promise<T> {
  return params.db.runTransaction(async (tx) => {
    const projectRef = params.db.collection('projects').doc(params.projectId);
    const snap = await tx.get(projectRef);
    if (!snap.exists) {
      throw params.createError(
        params.missingAsConflict
          ? `Project deletion completed while attempting to ${params.action}.`
          : 'Project not found.',
        params.missingAsConflict ? 409 : 404,
      );
    }

    const project = snap.data() ?? {};
    if (params.uid !== undefined && project.ownerId !== params.uid) {
      throw params.createError('Forbidden.', 403);
    }

    assertProjectNotDeleting(
      project.status as string | null | undefined,
      params.action,
      params.createError,
    );

    return params.mutate({ tx, projectRef, project });
  });
}

export interface AcquiredProjectMutationLease {
  leaseId: string;
  ownerToken: string;
  expiresAt: string;
  hardDeadlineAt: string;
  project: Record<string, unknown>;
}

/**
 * Transactionally acquires a short-lived, ownership-token-bound mutation lease before external I/O
 * (Storage, GitHub, DNS), failing immediately with HTTP 409 if deletion has already begun.
 */
export async function acquireProjectMutationLease(params: {
  db: ProjectTransactionDb;
  projectId: string;
  uid?: string;
  action: string;
  ttlMs?: number;
  maxOperationMs?: number;
  createError: (message: string, httpStatus: number) => Error;
}): Promise<AcquiredProjectMutationLease> {
  const leaseId = generateLeaseId();
  const ownerToken = generateLeaseOwnerToken();
  const ttlMs = params.ttlMs ?? DEFAULT_MUTATION_LEASE_TTL_MS;
  const maxOpMs = params.maxOperationMs ?? DEFAULT_MUTATION_MAX_OPERATION_MS;
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const hardDeadlineMs = now + Math.max(ttlMs, maxOpMs);
  const expiresAt = new Date(Math.min(now + ttlMs, hardDeadlineMs)).toISOString();
  const hardDeadlineAt = new Date(hardDeadlineMs).toISOString();

  return runProjectMutationTransaction({
    db: params.db,
    projectId: params.projectId,
    uid: params.uid,
    action: params.action,
    createError: params.createError,
    mutate: async ({ tx, projectRef, project }) => {
      const nextLeases = pruneExpiredLeases(project.activeMutationLeases, now);
      nextLeases[leaseId] = {
        leaseId,
        ownerToken,
        action: params.action,
        acquiredAt: nowIso,
        renewedAt: nowIso,
        expiresAt,
        hardDeadlineAt,
      };
      tx.set(projectRef, { activeMutationLeases: nextLeases }, { merge: true });
      return { leaseId, ownerToken, expiresAt, hardDeadlineAt, project };
    },
  });
}

/**
 * Transactionally renews an active lease ONLY while the project has not entered `deleting`,
 * the lease matches its `ownerToken`, has not already expired, and remains within `hardDeadlineAt`.
 */
export async function renewProjectMutationLease(params: {
  db: ProjectTransactionDb;
  projectId: string;
  leaseId: string;
  ownerToken: string;
  action: string;
  ttlMs?: number;
  createError: (message: string, httpStatus: number) => Error;
}): Promise<{ expiresAt: string; hardDeadlineAt: string }> {
  const ttlMs = params.ttlMs ?? DEFAULT_MUTATION_LEASE_TTL_MS;
  const now = Date.now();
  const nowIso = new Date(now).toISOString();

  return runProjectMutationTransaction({
    db: params.db,
    projectId: params.projectId,
    action: params.action,
    missingAsConflict: true,
    createError: params.createError,
    mutate: async ({ tx, projectRef, project }) => {
      const entries = new Map(parseLeaseEntries(project.activeMutationLeases));
      const existing = entries.get(params.leaseId);
      if (!existing || existing.ownerToken !== params.ownerToken) {
        throw params.createError(
          `Mutation lease is missing or owned by another operation while attempting to ${params.action}.`,
          409,
        );
      }

      const currentExpiresMs = Date.parse(existing.expiresAt);
      const hardDeadlineMs = existing.hardDeadlineAt
        ? Date.parse(existing.hardDeadlineAt)
        : currentExpiresMs;

      if (!Number.isFinite(currentExpiresMs) || now >= currentExpiresMs) {
        throw params.createError(
          `Mutation lease expired before renewal while attempting to ${params.action}.`,
          409,
        );
      }
      if (!Number.isFinite(hardDeadlineMs) || now >= hardDeadlineMs) {
        throw params.createError(
          `Mutation exceeded maximum deadline while attempting to ${params.action}.`,
          409,
        );
      }

      const nextExpiresAt = new Date(Math.min(now + ttlMs, hardDeadlineMs)).toISOString();
      const updatedRecord: MutationLeaseRecord = {
        ...existing,
        renewedAt: nowIso,
        expiresAt: nextExpiresAt,
        hardDeadlineAt: new Date(hardDeadlineMs).toISOString(),
      };

      const nextLeases = Object.fromEntries(entries.entries());
      nextLeases[params.leaseId] = updatedRecord;
      tx.set(projectRef, { activeMutationLeases: nextLeases }, { merge: true });

      return {
        expiresAt: nextExpiresAt,
        hardDeadlineAt: updatedRecord.hardDeadlineAt!,
      };
    },
  });
}

/**
 * Best-effort transactional release verifying `ownerToken` so a caller can only release
 * its own lease and never clears leases belonging to other concurrent mutations or deletion.
 */
export async function releaseProjectMutationLease(params: {
  db: ProjectTransactionDb;
  projectId: string;
  leaseId: string;
  ownerToken: string;
}): Promise<void> {
  try {
    await params.db.runTransaction(async (tx) => {
      const projectRef = params.db.collection('projects').doc(params.projectId);
      const snap = await tx.get(projectRef);
      if (!snap.exists) return;
      const project = snap.data() ?? {};
      const entries = parseLeaseEntries(project.activeMutationLeases);
      const nextLeases: Record<string, MutationLeaseRecord> = {};
      let modified = false;

      for (const [id, rec] of entries) {
        if (id === params.leaseId) {
          if (rec.ownerToken === params.ownerToken) {
            modified = true;
            continue;
          }
        }
        nextLeases[id] = rec;
      }

      if (!modified) return;
      tx.set(projectRef, { activeMutationLeases: nextLeases }, { merge: true });
    });
  } catch {
    // Best-effort cleanup; never mask primary errors or block deletion.
  }
}

export interface ActiveProjectLeaseContext {
  leaseId: string;
  ownerToken: string;
  expiresAt: string;
  hardDeadlineAt: string;
  project: Record<string, unknown>;
  /** Throws HTTP 409 if the lease expired, passed its deadline, or failed renewal due to deletion. */
  assertActive: () => void;
  /** Manually renews the lease against Firestore (throws HTTP 409 if deleting/expired). */
  renew: () => Promise<void>;
}

/**
 * Wraps multi-stage operations performing external I/O with a pre-flight transactional lease,
 * background heartbeat renewal up to a bounded deadline, lease-validity assertion helpers, and
 * ownership-verified release in `finally`.
 */
export async function withProjectMutationLease<T>(
  params: {
    db: ProjectTransactionDb;
    projectId: string;
    uid?: string;
    action: string;
    ttlMs?: number;
    renewIntervalMs?: number;
    maxOperationMs?: number;
    autoRenew?: boolean;
    createError: (message: string, httpStatus: number) => Error;
  },
  fn: (ctx: ActiveProjectLeaseContext) => Promise<T>,
): Promise<T> {
  const acquired = await acquireProjectMutationLease(params);
  let currentExpiresAtMs = Date.parse(acquired.expiresAt);
  const hardDeadlineMs = Date.parse(acquired.hardDeadlineAt);
  let invalidatedError: Error | null = null;

  const assertActive = () => {
    if (invalidatedError) {
      throw invalidatedError;
    }
    const now = Date.now();
    if (!Number.isFinite(currentExpiresAtMs) || now >= currentExpiresAtMs) {
      throw params.createError(
        `Mutation authorization lease expired while attempting to ${params.action}.`,
        409,
      );
    }
    if (!Number.isFinite(hardDeadlineMs) || now >= hardDeadlineMs) {
      throw params.createError(
        `Mutation exceeded maximum deadline while attempting to ${params.action}.`,
        409,
      );
    }
  };

  const renew = async () => {
    try {
      const next = await renewProjectMutationLease({
        db: params.db,
        projectId: params.projectId,
        leaseId: acquired.leaseId,
        ownerToken: acquired.ownerToken,
        action: params.action,
        ttlMs: params.ttlMs,
        createError: params.createError,
      });
      currentExpiresAtMs = Date.parse(next.expiresAt);
    } catch (err) {
      invalidatedError =
        err instanceof Error
          ? err
          : params.createError(`Lease renewal failed while attempting to ${params.action}.`, 409);
      throw invalidatedError;
    }
  };

  let renewTimer: ReturnType<typeof setInterval> | null = null;
  if (params.autoRenew !== false) {
    const intervalMs = Math.max(
      10,
      params.renewIntervalMs ??
        Math.min(
          DEFAULT_MUTATION_LEASE_RENEW_INTERVAL_MS,
          Math.floor((params.ttlMs ?? DEFAULT_MUTATION_LEASE_TTL_MS) / 3),
        ),
    );
    renewTimer = setInterval(() => {
      void renew().catch(() => undefined);
    }, intervalMs);
    if (typeof renewTimer === 'object' && renewTimer && 'unref' in renewTimer) {
      renewTimer.unref();
    }
  }

  try {
    return await fn({
      leaseId: acquired.leaseId,
      ownerToken: acquired.ownerToken,
      expiresAt: acquired.expiresAt,
      hardDeadlineAt: acquired.hardDeadlineAt,
      project: acquired.project,
      assertActive,
      renew,
    });
  } finally {
    if (renewTimer) {
      clearInterval(renewTimer);
    }
    await releaseProjectMutationLease({
      db: params.db,
      projectId: params.projectId,
      leaseId: acquired.leaseId,
      ownerToken: acquired.ownerToken,
    });
  }
}

const FIRESTORE_BATCH_LIMIT = 400;

async function commitDeletesInChunks(db: CleanupDb, refs: CleanupDocRef[]): Promise<void> {
  for (let i = 0; i < refs.length; i += FIRESTORE_BATCH_LIMIT) {
    const batch = db.batch();
    for (const ref of refs.slice(i, i + FIRESTORE_BATCH_LIMIT)) {
      batch.delete(ref);
    }
    await batch.commit();
  }
}

async function collectDescendantDocRefs(docRef: CleanupDocRef): Promise<CleanupDocRef[]> {
  if (typeof docRef.listCollections !== 'function') {
    return [docRef];
  }

  const collected: CleanupDocRef[] = [];
  const subcollections = await docRef.listCollections();
  for (const subcol of subcollections) {
    const childRefs =
      typeof subcol.listDocuments === 'function'
        ? await subcol.listDocuments()
        : (await subcol.get()).docs.map((d) => d.ref);
    for (const childRef of childRefs) {
      const nested = await collectDescendantDocRefs(childRef);
      collected.push(...nested);
    }
  }
  collected.push(docRef);
  return collected;
}

/**
 * Idempotently deletes all documents and nested subcollections under `app_runtime/{projectId}`.
 * Uses Admin SDK `recursiveDelete` when available and falls back to recursive subcollection traversal.
 */
export async function deleteProjectRuntimeData(db: CleanupDb, projectId: string): Promise<void> {
  const runtimeRootRef = db.collection('app_runtime').doc(projectId);

  if (typeof db.recursiveDelete === 'function') {
    await db.recursiveDelete(runtimeRootRef);
    return;
  }

  const refs = await collectDescendantDocRefs(runtimeRootRef);
  await commitDeletesInChunks(db, refs);
}

export interface SafeProjectDeletionParams {
  db: CleanupDb;
  bucket?: CleanupBucket | null;
  projectId: string;
  uid: string;
  slug: string;
  alreadyDeletingStartedAt?: string | null;
  recalculateUserQuota?: boolean;
  drainOptions?: LeaseDrainOptions;
  createError?: (message: string, httpStatus: number) => Error;
}

class DefaultDeletionConflictError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ProjectDeletionConflictError';
    this.status = status;
  }
}

/**
 * Waits until all existing non-expired leases release AND any recently expired leases clear the
 * safety grace period so Storage cleanup does not run under active authorized uploads.
 */
export async function drainProjectMutationLeases(params: {
  db: CleanupDb;
  projectId: string;
  drainOptions?: LeaseDrainOptions;
  createError?: (message: string, httpStatus: number) => Error;
}): Promise<{ drainedLeases: boolean }> {
  const { db, projectId } = params;
  const createError =
    params.createError ?? ((message, status) => new DefaultDeletionConflictError(message, status));
  const drainTimeoutMs = params.drainOptions?.drainTimeoutMs ?? DEFAULT_DRAIN_TIMEOUT_MS;
  const pollIntervalMs = params.drainOptions?.pollIntervalMs ?? DEFAULT_DRAIN_POLL_INTERVAL_MS;
  const expiredLeaseGraceMs =
    params.drainOptions?.expiredLeaseGraceMs ?? DEFAULT_EXPIRED_LEASE_GRACE_MS;
  const postDrainGraceMs = params.drainOptions?.postDrainGraceMs ?? DEFAULT_POST_DRAIN_GRACE_MS;

  const projectRef = db.collection('projects').doc(projectId);
  const drainDeadlineMs = Date.now() + Math.max(0, drainTimeoutMs);
  let sawAnyLease = false;

  while (true) {
    const snap = await projectRef.get();
    if (!snap.exists) {
      return { drainedLeases: sawAnyLease };
    }

    const nowMs = Date.now();
    const entries = parseLeaseEntries(snap.data()?.activeMutationLeases);
    if (entries.length === 0) {
      break;
    }

    sawAnyLease = true;

    const blockingLeases = entries.filter(([, rec]) => {
      const expiresMs = Date.parse(rec.expiresAt);
      if (!Number.isFinite(expiresMs)) return false;
      // Wait for BOTH unexpired leases and leases inside their post-expiry grace window
      return expiresMs + expiredLeaseGraceMs > nowMs;
    });

    if (blockingLeases.length === 0) {
      // All remaining leases are expired beyond expiredLeaseGraceMs -> clear stale entries safely
      if (typeof db.runTransaction === 'function') {
        await db.runTransaction(async (tx) => {
          const latestSnap = await tx.get(projectRef);
          if (!latestSnap.exists) return;
          const remainingStillBlocking = pruneExpiredLeases(
            latestSnap.data()?.activeMutationLeases,
            Date.now(),
            expiredLeaseGraceMs,
          );
          tx.set(projectRef, { activeMutationLeases: remainingStillBlocking }, { merge: true });
        });
      }
      break;
    }

    const remainingWaitMs = drainDeadlineMs - Date.now();
    if (remainingWaitMs <= 0) {
      throw createError(
        `Project deletion is waiting for ${blockingLeases.length} active operation(s) to finish before Storage cleanup. Please retry deletion shortly.`,
        409,
      );
    }

    await sleep(Math.min(pollIntervalMs, remainingWaitMs));
  }

  if (sawAnyLease && postDrainGraceMs > 0) {
    await sleep(postDrainGraceMs);
  }

  return { drainedLeases: sawAnyLease };
}

/**
 * Safely deletes a project in coordinated, idempotent stages:
 * 1) Atomically marks project `deleting`, clears `activeDeploymentId`, disables public slug,
 *    and PRESERVES existing `activeMutationLeases` so deletion can drain them.
 * 2) Recursively deletes `app_runtime/{projectId}`.
 * 3) Drains active mutation leases with grace windows, performs initial & final Storage
 *    reconciliation, removes dependent Firestore records, and deletes `projects/{projectId}` last.
 */
export async function executeSafeProjectDeletion(params: SafeProjectDeletionParams): Promise<void> {
  const { db, bucket, projectId, uid, slug } = params;
  const now = new Date().toISOString();
  const projectRef = db.collection('projects').doc(projectId);
  const slugRef = db.collection('slugs').doc(slug);

  // Stage 1: Atomically mark project deleting and disable public slug while preserving existing leases
  if (typeof db.runTransaction === 'function') {
    await db.runTransaction(async (tx) => {
      const snap = await tx.get(projectRef);
      if (snap.exists) {
        const existingData = snap.data() ?? {};
        const existingStartedAt =
          typeof existingData.deletingStartedAt === 'string'
            ? existingData.deletingStartedAt
            : null;
        tx.set(
          projectRef,
          {
            status: 'deleting',
            activeDeploymentId: null,
            deletingStartedAt: params.alreadyDeletingStartedAt ?? existingStartedAt ?? now,
            updatedAt: now,
          },
          { merge: true },
        );
      }
      tx.delete(slugRef);
    });
  } else {
    const preDeleteBatch = db.batch();
    preDeleteBatch.set(
      projectRef,
      {
        status: 'deleting',
        activeDeploymentId: null,
        deletingStartedAt: params.alreadyDeletingStartedAt ?? now,
        updatedAt: now,
      },
      { merge: true },
    );
    preDeleteBatch.delete(slugRef);
    await preDeleteBatch.commit();
  }

  // Stage 2: Recursive runtime cleanup; throws before deleting project doc so failures are safely retryable
  await deleteProjectRuntimeData(db, projectId);

  // Stage 2.5: Drain existing authorized mutation leases before sweeping Storage
  const { drainedLeases } = await drainProjectMutationLeases({
    db,
    projectId,
    drainOptions: params.drainOptions,
    createError: params.createError,
  });

  // Stage 3: Remove Storage bundles & dependent metadata, perform final reconciliation, then delete project doc
  const [
    domainsSnap,
    deploymentsSnap,
    filesSnap,
    projectBlobsSnap,
    formSubmissionsSnap,
    envSnap,
    envVarsSnap,
    analyticsSnap,
  ] = await Promise.all([
    db.collection('domains').where('projectId', '==', projectId).get(),
    db.collection('deployments').where('projectId', '==', projectId).get(),
    projectRef.collection('files').get(),
    projectRef.collection('blobs').get(),
    projectRef.collection('form_submissions').get(),
    projectRef.collection('env').get(),
    projectRef.collection('envVars').get(),
    db.collection('analytics').where('projectId', '==', projectId).get(),
  ]);

  const deploymentBlobSnaps = await Promise.all(
    deploymentsSnap.docs.map((depDoc) =>
      db.collection('deployments').doc(depDoc.id).collection('blobs').get(),
    ),
  );

  if (bucket) {
    const knownFilePaths = filesSnap.docs
      .map((doc) => doc.data()?.storagePath)
      .filter((value): value is string => typeof value === 'string' && value.length > 0);
    const knownDeploymentPrefixes = deploymentsSnap.docs
      .map((doc) => doc.data()?.storagePrefix)
      .filter((value): value is string => typeof value === 'string' && value.length > 0);

    await reconcileProjectStorageCleanup(bucket, {
      uid,
      projectId,
      slug,
      knownFilePaths,
      knownDeploymentPrefixes,
    });

    // Final reconciliation pass before project document removal when draining or full getFiles is active
    if (drainedLeases || typeof bucket.getFiles === 'function') {
      await reconcileProjectStorageCleanup(bucket, {
        uid,
        projectId,
        slug,
      });
    }
  }

  const dependentRefs = [
    ...domainsSnap.docs.map((d) => d.ref),
    ...deploymentBlobSnaps.flatMap((snap) => snap.docs.map((d) => d.ref)),
    ...deploymentsSnap.docs.map((d) => d.ref),
    ...projectBlobsSnap.docs.map((d) => d.ref),
    ...formSubmissionsSnap.docs.map((d) => d.ref),
    ...filesSnap.docs.map((d) => d.ref),
    ...envSnap.docs.map((d) => d.ref),
    ...envVarsSnap.docs.map((d) => d.ref),
    ...analyticsSnap.docs.map((d) => d.ref),
  ];

  // Put projectRef last so the project document is only deleted once all dependencies succeed
  await commitDeletesInChunks(db, [...dependentRefs, projectRef]);

  if (params.recalculateUserQuota !== false) {
    const remainingProjectsSnap = await db.collection('projects').where('ownerId', '==', uid).get();
    const updatedStorageUsed = remainingProjectsSnap.docs.reduce((sum, doc) => {
      const data = doc.data();
      if (data?.status === 'deleting') return sum;
      return sum + (typeof data?.totalBytes === 'number' ? data.totalBytes : 0);
    }, 0);

    await db.collection('users').doc(uid).set(
      {
        storageUsed: updatedStorageUsed,
        updatedAt: new Date().toISOString(),
      },
      { merge: true },
    );
  }
}
