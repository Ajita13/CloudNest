import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GithubAuthProvider, GoogleAuthProvider, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { getClientEnv, isFirebaseClientConfigured } from '@/lib/env';

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;
let cachedStorage: FirebaseStorage | null = null;

/** Returns the singleton Firebase Web SDK app, or null if public env vars are not set yet. */
export function getFirebaseClientApp(): FirebaseApp | null {
  if (cachedApp) return cachedApp;

  const env = getClientEnv();
  if (!isFirebaseClientConfigured(env)) {
    return null;
  }

  if (getApps().length > 0) {
    cachedApp = getApp();
    return cachedApp;
  }

  cachedApp = initializeApp({
    apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
  });

  return cachedApp;
}

export function getFirebaseClientAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  const app = getFirebaseClientApp();
  if (!app) return null;
  cachedAuth = getAuth(app);
  return cachedAuth;
}

export function getFirebaseClientDb(): Firestore | null {
  if (cachedDb) return cachedDb;
  const app = getFirebaseClientApp();
  if (!app) return null;
  cachedDb = getFirestore(app);
  return cachedDb;
}

export function getFirebaseClientStorage(): FirebaseStorage | null {
  if (cachedStorage) return cachedStorage;
  const app = getFirebaseClientApp();
  if (!app) return null;
  cachedStorage = getStorage(app);
  return cachedStorage;
}

export function createGoogleAuthProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  return provider;
}

export function createGithubAuthProvider(): GithubAuthProvider {
  const provider = new GithubAuthProvider();
  provider.addScope('user:email');
  return provider;
}
