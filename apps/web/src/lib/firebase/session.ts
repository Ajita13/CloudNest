import 'server-only';
import { cookies } from 'next/headers';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { PLAN_LIMITS } from '@/lib/constants/plans';
import { getServerEnv, isFirebaseAdminConfigured } from '@/lib/env';
import { getAdminAuth, getAdminDb } from '@/lib/firebase/admin';
import { userDocSchema, type UserDoc } from '@/lib/schemas/firestore';

const FREE_PLAN_LIMITS = PLAN_LIMITS.free;

/**
 * Ensures a Firestore users/{uid} document exists on first login and updates login metadata.
 */
export async function upsertUserDocument(
  decoded: DecodedIdToken,
  preferredName?: string,
): Promise<UserDoc> {
  const now = new Date().toISOString();
  const explicitName =
    (typeof preferredName === 'string' && preferredName.trim()) ||
    (typeof decoded.name === 'string' && decoded.name.trim()) ||
    '';
  const emailPrefixFallback = decoded.email?.split('@')[0] || 'CloudNest Creator';
  const fallbackName = explicitName || emailPrefixFallback;

  const baseUser: UserDoc = {
    uid: decoded.uid,
    name: fallbackName,
    email: decoded.email ?? `${decoded.uid}@users.cloudnest.local`,
    photoURL: typeof decoded.picture === 'string' ? decoded.picture : null,
    defaultTheme: 'dark',
    accentColor: 'blue',
    notifications: {
      deploySuccess: true,
      deployFailed: true,
      domainVerified: true,
      weeklyDigest: false,
    },
    onboardingCompleted: false,
    plan: 'free',
    storageUsed: 0,
    limits: FREE_PLAN_LIMITS,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: now,
  };

  const db = getAdminDb();
  if (!db) {
    return userDocSchema.parse(baseUser);
  }

  const userRef = db.collection('users').doc(decoded.uid);
  const existingSnap = await userRef.get();

  if (!existingSnap.exists) {
    const validated = userDocSchema.parse(baseUser);
    await userRef.set(validated);
    return validated;
  }

  const existing = existingSnap.data() as Partial<UserDoc>;
  const activePlan = existing.plan ?? 'free';
  const planLimits = PLAN_LIMITS[activePlan] ?? FREE_PLAN_LIMITS;
  const resolvedName =
    (typeof preferredName === 'string' && preferredName.trim()) ||
    (existing.name && existing.name !== emailPrefixFallback ? existing.name : '') ||
    explicitName ||
    existing.name ||
    baseUser.name;

  const merged = userDocSchema.parse({
    ...baseUser,
    ...existing,
    uid: decoded.uid,
    name: resolvedName,
    email: existing.email || baseUser.email,
    photoURL: existing.photoURL ?? (typeof decoded.picture === 'string' ? decoded.picture : null),
    limits: {
      maxProjects: Math.max(existing.limits?.maxProjects ?? 0, planLimits.maxProjects),
      maxStorageBytes: Math.max(existing.limits?.maxStorageBytes ?? 0, planLimits.maxStorageBytes),
      maxCustomDomains: Math.max(
        existing.limits?.maxCustomDomains ?? 0,
        planLimits.maxCustomDomains,
      ),
    },
    createdAt: existing.createdAt ?? now,
    updatedAt: now,
    lastLoginAt: now,
  });

  await userRef.set(
    {
      name: merged.name,
      photoURL: merged.photoURL,
      limits: merged.limits,
      updatedAt: now,
      lastLoginAt: now,
    },
    { merge: true },
  );

  return merged;
}

/**
 * Verifies the httpOnly Firebase session cookie on the server using firebase-admin.
 * Returns null if unauthenticated or unconfigured.
 */
export async function getAuthenticatedUser(): Promise<UserDoc | null> {
  const env = getServerEnv();
  if (!isFirebaseAdminConfigured(env)) {
    return null;
  }

  const cookieStore = cookies();
  const sessionCookie = cookieStore.get(env.SESSION_COOKIE_NAME)?.value;
  if (!sessionCookie) {
    return null;
  }

  const adminAuth = getAdminAuth();
  if (!adminAuth) {
    return null;
  }

  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    return await upsertUserDocument(decoded);
  } catch {
    return null;
  }
}
