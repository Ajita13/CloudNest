import 'server-only';

import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PLAN_LIMITS } from '@/lib/constants/plans';
import { getServerEnv } from '@/lib/env';
import { getAdminAuth, getAdminDb, getAdminStorage } from '@/lib/firebase/admin';
import { recordActivity, recordNotification } from '@/lib/firebase/activity';
import { deleteProjectRuntimeData, type CleanupDb } from '@/lib/firebase/project-cleanup';
import { ProjectRepositoryError } from '@/lib/firebase/projects';
import {
  apiKeyDocSchema,
  userDocSchema,
  type ApiKeyDoc,
  type DomainDoc,
  type NotificationPreferences,
  type ProjectDoc,
  type UserDoc,
} from '@/lib/schemas/firestore';

export interface PublicApiKey {
  id: string;
  name: string;
  prefix: string;
  scope: ApiKeyDoc['scope'];
  lastUsedAt: string | null;
  createdAt: string;
}

export interface BillingUsageSnapshot {
  plan: UserDoc['plan'];
  limits: UserDoc['limits'];
  usage: {
    projectsCount: number;
    customDomainsCount: number;
    storageBytes: number;
  };
}

export interface SecurityOverview {
  email: string;
  providers: string[];
  lastSignInAt: string | null;
  tokensValidAfterTime: string | null;
  activeApiKeyCount: number;
}

export interface UpdateProfileInput {
  name?: string;
  photoURL?: string | null;
  defaultTheme?: UserDoc['defaultTheme'];
  accentColor?: UserDoc['accentColor'];
  notifications?: NotificationPreferences;
  onboardingCompleted?: boolean;
}

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

/** Updates editable user preferences and profile metadata in Firestore. */
export async function updateUserSettingsProfile(
  uid: string,
  input: UpdateProfileInput,
): Promise<UserDoc> {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError('Firebase Admin is not configured.', 503);
  }

  const userRef = db.collection('users').doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('User profile not found.', 404);
  }

  const existing = snap.data() as Partial<UserDoc>;
  const now = new Date().toISOString();

  const next = userDocSchema.parse({
    ...existing,
    uid,
    name: input.name !== undefined ? input.name.trim() : existing.name,
    photoURL: input.photoURL !== undefined ? input.photoURL : (existing.photoURL ?? null),
    defaultTheme: input.defaultTheme ?? existing.defaultTheme ?? 'dark',
    accentColor: input.accentColor ?? existing.accentColor ?? 'blue',
    notifications: input.notifications ?? existing.notifications,
    onboardingCompleted:
      input.onboardingCompleted !== undefined
        ? input.onboardingCompleted
        : (existing.onboardingCompleted ?? false),
    updatedAt: now,
  });

  await userRef.set(next, { merge: true });

  if (input.name !== undefined || input.photoURL !== undefined) {
    await recordActivity({
      userId: uid,
      action: 'profile.updated',
      resourceType: 'account',
      resourceName: next.name,
      details: 'Updated profile name or avatar URL',
    });
  } else if (input.defaultTheme !== undefined || input.accentColor !== undefined) {
    await recordActivity({
      userId: uid,
      action: 'appearance.updated',
      resourceType: 'account',
      resourceName: `${next.defaultTheme} / ${next.accentColor}`,
      details: 'Updated workspace theme or accent color',
    });
  }

  return next;
}

/** Lists personal API keys belonging to the user without returning hashes. */
export async function listApiKeys(uid: string): Promise<PublicApiKey[]> {
  const db = getAdminDb();
  if (!db) return [];

  const snap = await db.collection('api_keys').where('userId', '==', uid).get();
  return snap.docs
    .map((doc) => {
      const data = doc.data() as ApiKeyDoc;
      return {
        id: data.id,
        name: data.name,
        prefix: data.prefix,
        scope: data.scope,
        lastUsedAt: data.lastUsedAt ?? null,
        createdAt: data.createdAt,
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Generates a new personal API key, storing only its SHA-256 hash in Firestore. */
export async function createApiKey(
  uid: string,
  input: { name: string; scope: ApiKeyDoc['scope'] },
): Promise<{ key: PublicApiKey; plaintextToken: string }> {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError('Firebase Admin is not configured.', 503);
  }

  const existing = await listApiKeys(uid);
  if (existing.length >= 20) {
    throw new ProjectRepositoryError('Maximum of 20 active personal API keys reached.', 400);
  }

  const secretPart = randomBytes(24).toString('hex');
  const plaintextToken = `cn_live_${secretPart}`;
  const prefix = `${plaintextToken.slice(0, 14)}...`;
  const id = randomUUID();
  const now = new Date().toISOString();

  const doc = apiKeyDocSchema.parse({
    id,
    userId: uid,
    name: input.name.trim(),
    prefix,
    tokenHash: hashToken(plaintextToken),
    scope: input.scope,
    lastUsedAt: null,
    createdAt: now,
  });

  await db.collection('api_keys').doc(id).set(doc);
  await recordActivity({
    userId: uid,
    action: 'api_key.created',
    resourceType: 'api_key',
    resourceName: doc.name,
    details: `Scope: ${doc.scope} (${prefix})`,
  });

  return {
    key: {
      id: doc.id,
      name: doc.name,
      prefix: doc.prefix,
      scope: doc.scope,
      lastUsedAt: null,
      createdAt: doc.createdAt,
    },
    plaintextToken,
  };
}

const API_KEY_SCOPE_RANK: Record<ApiKeyDoc['scope'], number> = {
  read: 1,
  deploy: 2,
  full: 3,
};

/** Checks whether a token's scope meets or exceeds the required operation tier. */
export function hasRequiredApiKeyScope(
  granted: ApiKeyDoc['scope'],
  required: ApiKeyDoc['scope'],
): boolean {
  return API_KEY_SCOPE_RANK[granted] >= API_KEY_SCOPE_RANK[required];
}

/** Authenticates a programmatic `cn_live_*` bearer/API key and returns its owner UserDoc. */
export async function authenticateApiKeyToken(
  rawToken: string,
  requiredScope: ApiKeyDoc['scope'] = 'read',
): Promise<{ user: UserDoc; apiKey: PublicApiKey } | null> {
  const token = rawToken.trim();
  if (!token.startsWith('cn_live_') || token.length < 24) {
    return null;
  }

  const db = getAdminDb();
  if (!db) {
    return null;
  }

  const tokenHash = hashToken(token);
  const keySnap = await db
    .collection('api_keys')
    .where('tokenHash', '==', tokenHash)
    .limit(1)
    .get();
  if (keySnap.empty) {
    return null;
  }

  const keyDoc = keySnap.docs[0]!.data() as ApiKeyDoc;
  if (!hasRequiredApiKeyScope(keyDoc.scope, requiredScope)) {
    return null;
  }

  const userSnap = await db.collection('users').doc(keyDoc.userId).get();
  if (!userSnap.exists) {
    return null;
  }

  const parsedUser = userDocSchema.safeParse(userSnap.data());
  if (!parsedUser.success) {
    return null;
  }

  const now = new Date().toISOString();
  void keySnap.docs[0]!.ref.set({ lastUsedAt: now }, { merge: true }).catch(() => undefined);

  return {
    user: parsedUser.data,
    apiKey: {
      id: keyDoc.id,
      name: keyDoc.name,
      prefix: keyDoc.prefix,
      scope: keyDoc.scope,
      lastUsedAt: now,
      createdAt: keyDoc.createdAt,
    },
  };
}

/** Revokes and deletes a personal API key owned by the user. */
export async function revokeApiKey(uid: string, keyId: string): Promise<void> {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError('Firebase Admin is not configured.', 503);
  }

  const ref = db.collection('api_keys').doc(keyId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('API key not found.', 404);
  }

  const data = snap.data() as ApiKeyDoc;
  if (data.userId !== uid) {
    throw new ProjectRepositoryError('Forbidden', 403);
  }

  await ref.delete();
  await recordActivity({
    userId: uid,
    action: 'api_key.revoked',
    resourceType: 'api_key',
    resourceName: data.name,
    details: `Revoked token ${data.prefix}`,
  });
}

/** Retrieves Auth session metadata and active token counts for Security tab. */
export async function getSecurityOverview(uid: string): Promise<SecurityOverview> {
  const adminAuth = getAdminAuth();
  const keys = await listApiKeys(uid);

  if (!adminAuth) {
    return {
      email: '',
      providers: [],
      lastSignInAt: null,
      tokensValidAfterTime: null,
      activeApiKeyCount: keys.length,
    };
  }

  const fbUser = await adminAuth.getUser(uid);
  return {
    email: fbUser.email ?? '',
    providers: fbUser.providerData.map((p) => p.providerId),
    lastSignInAt: fbUser.metadata.lastSignInTime ?? null,
    tokensValidAfterTime: fbUser.tokensValidAfterTime ?? null,
    activeApiKeyCount: keys.length,
  };
}

/** Revokes all Firebase refresh tokens so other signed-in devices must re-authenticate. */
export async function revokeAllUserSessions(uid: string): Promise<void> {
  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    throw new ProjectRepositoryError('Firebase Admin is not configured.', 503);
  }

  await adminAuth.revokeRefreshTokens(uid);
  await Promise.all([
    recordNotification({
      userId: uid,
      type: 'security',
      title: 'Sessions revoked',
      message: 'All other active Firebase refresh tokens were invalidated.',
      href: '/dashboard/settings?tab=security',
    }),
    recordActivity({
      userId: uid,
      action: 'security.sessions_revoked',
      resourceType: 'account',
      resourceName: 'Auth Sessions',
      details: 'Revoked all active refresh tokens across devices',
    }),
  ]);
}

/** Deletes the user's Firestore data, Storage artifacts, and Firebase Auth account. */
export async function deleteUserAccount(uid: string): Promise<void> {
  const db = getAdminDb();
  const adminAuth = getAdminAuth();
  if (!db || !adminAuth) {
    throw new ProjectRepositoryError('Firebase Admin is not configured.', 503);
  }

  const collectionsWithOwnerId = [
    'projects',
    'deployments',
    'files',
    'domains',
    'slugs',
    'analytics',
  ];
  const collectionsWithUserId = ['api_keys', 'notifications', 'activity_logs'];

  const [ownerSnaps, userSnaps] = await Promise.all([
    Promise.all(
      collectionsWithOwnerId.map((col) => db.collection(col).where('ownerId', '==', uid).get()),
    ),
    Promise.all(
      collectionsWithUserId.map((col) => db.collection(col).where('userId', '==', uid).get()),
    ),
  ]);

  const ownedProjectSnaps = ownerSnaps[0]?.docs ?? [];
  const ownedProjects = ownedProjectSnaps.map((d) => ({
    id: d.id,
    slug: (d.data() as { slug?: string }).slug,
    ref: d.ref,
  }));

  // Stage 1: Mark projects as deleting and disable public slug lookup before removing runtime data
  const now = new Date().toISOString();
  const markDeletingRefs = ownedProjects.map((proj) => proj.ref);
  const slugRefsToDisable = ownerSnaps[4]?.docs.map((d) => d.ref) ?? [];
  for (let i = 0; i < markDeletingRefs.length + slugRefsToDisable.length; i += 400) {
    const batch = db.batch();
    for (const projRef of markDeletingRefs.slice(i, i + 400)) {
      batch.set(
        projRef,
        {
          status: 'deleting',
          activeDeploymentId: null,
          deletingStartedAt: now,
          updatedAt: now,
        },
        { merge: true },
      );
    }
    const slugStart = Math.max(0, i - markDeletingRefs.length);
    const slugEnd = Math.max(0, i + 400 - markDeletingRefs.length);
    for (const slugRef of slugRefsToDisable.slice(slugStart, slugEnd)) {
      batch.delete(slugRef);
    }
    await batch.commit();
  }

  // Stage 2: Recursively delete all app_runtime/{projectId} data before deleting project documents
  await Promise.all(
    ownedProjects.map((proj) => deleteProjectRuntimeData(db as unknown as CleanupDb, proj.id)),
  );

  const ownedDeploymentDocs = ownerSnaps[1]?.docs ?? [];
  const subcollectionRefs = (
    await Promise.all([
      ...ownedProjects.map(async (proj) => {
        const [fSnap, bSnap, subSnap, eSnap, envVarsSnap] = await Promise.all([
          db.collection('projects').doc(proj.id).collection('files').get(),
          db.collection('projects').doc(proj.id).collection('blobs').get(),
          db.collection('projects').doc(proj.id).collection('form_submissions').get(),
          db.collection('projects').doc(proj.id).collection('env').get(),
          db.collection('projects').doc(proj.id).collection('envVars').get(),
        ]);
        return [
          ...fSnap.docs.map((d) => d.ref),
          ...bSnap.docs.map((d) => d.ref),
          ...subSnap.docs.map((d) => d.ref),
          ...eSnap.docs.map((d) => d.ref),
          ...envVarsSnap.docs.map((d) => d.ref),
        ];
      }),
      ...ownedDeploymentDocs.map(async (depDoc) => {
        const depBlobsSnap = await db
          .collection('deployments')
          .doc(depDoc.id)
          .collection('blobs')
          .get();
        return depBlobsSnap.docs.map((d) => d.ref);
      }),
    ])
  ).flat();

  const refsToDelete = [
    ...ownerSnaps.flatMap((s) => s.docs.map((d) => d.ref)),
    ...userSnaps.flatMap((s) => s.docs.map((d) => d.ref)),
    ...subcollectionRefs,
    db.collection('users').doc(uid).collection('integrations').doc('github'),
    db.collection('users').doc(uid),
    db.collection('github_connections').doc(uid),
  ];

  // Firestore batch supports up to 500 operations per commit.
  for (let i = 0; i < refsToDelete.length; i += 400) {
    const batch = db.batch();
    for (const ref of refsToDelete.slice(i, i + 400)) {
      batch.delete(ref);
    }
    await batch.commit();
  }

  const env = getServerEnv();
  const storage = getAdminStorage();
  if (storage && env.FIREBASE_STORAGE_BUCKET) {
    const bucket = storage.bucket(env.FIREBASE_STORAGE_BUCKET);
    try {
      await Promise.all([
        bucket.deleteFiles({ prefix: `users/${uid}/` }).catch(() => undefined),
        ...ownedProjects.flatMap((p) =>
          p.slug ? [bucket.deleteFiles({ prefix: `sites/${p.slug}/` }).catch(() => undefined)] : [],
        ),
      ]);
    } catch {
      // Best-effort storage cleanup
    }
  }

  await adminAuth.deleteUser(uid);
}

/** Computes current resource consumption vs active plan limits. */
export async function getBillingUsage(user: UserDoc): Promise<BillingUsageSnapshot> {
  const db = getAdminDb();
  if (!db) {
    return {
      plan: user.plan,
      limits: PLAN_LIMITS[user.plan],
      usage: {
        projectsCount: 0,
        customDomainsCount: 0,
        storageBytes: user.storageUsed ?? 0,
      },
    };
  }

  const [projectsSnap, domainsSnap] = await Promise.all([
    db.collection('projects').where('ownerId', '==', user.uid).get(),
    db.collection('domains').where('ownerId', '==', user.uid).get(),
  ]);

  let computedStorage = 0;
  for (const doc of projectsSnap.docs) {
    const p = doc.data() as Partial<ProjectDoc>;
    computedStorage += p.totalBytes ?? 0;
  }

  const customDomainsCount = domainsSnap.docs.filter((doc) => {
    const d = doc.data() as Partial<DomainDoc>;
    return d.type === 'custom';
  }).length;

  return {
    plan: user.plan,
    limits: PLAN_LIMITS[user.plan],
    usage: {
      projectsCount: projectsSnap.size,
      customDomainsCount,
      storageBytes: Math.max(user.storageUsed ?? 0, computedStorage),
    },
  };
}

/** Upgrades or updates the user's CloudNest plan and Firestore quota limits. */
export async function applyUserPlanUpgrade(
  uid: string,
  nextPlan: UserDoc['plan'],
  referenceLabel: string,
): Promise<UserDoc> {
  const db = getAdminDb();
  if (!db) {
    throw new ProjectRepositoryError('Firebase Admin is not configured.', 503);
  }

  const userRef = db.collection('users').doc(uid);
  const snap = await userRef.get();
  if (!snap.exists) {
    throw new ProjectRepositoryError('User profile not found.', 404);
  }

  const existing = snap.data() as Partial<UserDoc>;
  const now = new Date().toISOString();
  const nextLimits = PLAN_LIMITS[nextPlan];

  const nextUser = userDocSchema.parse({
    ...existing,
    uid,
    plan: nextPlan,
    limits: nextLimits,
    updatedAt: now,
  });

  await userRef.set({ plan: nextPlan, limits: nextLimits, updatedAt: now }, { merge: true });

  await Promise.all([
    recordNotification({
      userId: uid,
      type: 'billing',
      title: `Plan switched to ${nextPlan.toUpperCase()}`,
      message: `Your storage quota and project limits were updated (${referenceLabel}).`,
      href: '/dashboard/settings?tab=billing',
    }),
    recordActivity({
      userId: uid,
      action: 'billing.plan_updated',
      resourceType: 'billing',
      resourceName: `${nextPlan.toUpperCase()} Plan`,
      details: referenceLabel,
    }),
  ]);

  return nextUser;
}
