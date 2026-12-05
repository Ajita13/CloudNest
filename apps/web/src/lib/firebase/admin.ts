import 'server-only';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { getStorage, type Storage } from 'firebase-admin/storage';
import { getServerEnv, isFirebaseAdminConfigured } from '@/lib/env';

const globalForFirebaseAdmin = globalThis as unknown as {
  __cloudnestFirebaseAdminApp?: App;
};

/** Returns the singleton firebase-admin App on the server, or null when unconfigured. */
export function getFirebaseAdminApp(): App | null {
  if (globalForFirebaseAdmin.__cloudnestFirebaseAdminApp) {
    return globalForFirebaseAdmin.__cloudnestFirebaseAdminApp;
  }

  const existing = getApps()[0];
  if (existing) {
    globalForFirebaseAdmin.__cloudnestFirebaseAdminApp = existing;
    return existing;
  }

  const env = getServerEnv();
  if (!isFirebaseAdminConfigured(env)) {
    return null;
  }

  if (env.FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64) {
    const decodedJson = JSON.parse(
      Buffer.from(env.FIREBASE_ADMIN_SERVICE_ACCOUNT_BASE64, 'base64').toString('utf-8'),
    ) as { project_id?: string; client_email?: string; private_key?: string };

    const app = initializeApp({
      credential: cert({
        projectId: decodedJson.project_id ?? env.FIREBASE_ADMIN_PROJECT_ID,
        clientEmail: decodedJson.client_email ?? env.FIREBASE_ADMIN_CLIENT_EMAIL,
        privateKey: (decodedJson.private_key ?? '').replace(/\\n/g, '\n'),
      }),
      storageBucket: env.FIREBASE_STORAGE_BUCKET,
    });

    globalForFirebaseAdmin.__cloudnestFirebaseAdminApp = app;
    return app;
  }

  const privateKey = env
    .FIREBASE_ADMIN_PRIVATE_KEY!.trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\\n/g, '\n');

  const app = initializeApp({
    credential: cert({
      projectId: env.FIREBASE_ADMIN_PROJECT_ID!,
      clientEmail: env.FIREBASE_ADMIN_CLIENT_EMAIL!,
      privateKey,
    }),
    storageBucket: env.FIREBASE_STORAGE_BUCKET,
  });

  globalForFirebaseAdmin.__cloudnestFirebaseAdminApp = app;
  return app;
}

export function getAdminAuth(): Auth | null {
  const app = getFirebaseAdminApp();
  return app ? getAuth(app) : null;
}

export function getAdminDb(): Firestore | null {
  const app = getFirebaseAdminApp();
  return app ? getFirestore(app) : null;
}

export function getAdminStorage(): Storage | null {
  const app = getFirebaseAdminApp();
  return app ? getStorage(app) : null;
}
