import { FirebaseError } from 'firebase/app';

const FIREBASE_AUTH_ERROR_MESSAGES: Record<string, string> = {
  'auth/popup-closed-by-user': 'Sign-in popup was closed before completing.',
  'auth/cancelled-popup-request': 'Only one sign-in popup can be open at a time.',
  'auth/popup-blocked': 'Sign-in popup was blocked by your browser. Please allow popups.',
  'auth/network-request-failed': 'Network error. Please check your connection and try again.',
  'auth/invalid-credential': 'Invalid email or password. Please check your credentials.',
  'auth/wrong-password': 'Incorrect password. Please try again.',
  'auth/user-not-found': 'No account found with this email address.',
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/weak-password': 'Password must be at least 6 characters long.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment before trying again.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/account-exists-with-different-credential':
    'An account already exists with this email using a different sign-in method.',
  'auth/operation-not-allowed':
    'This sign-in provider is not enabled in Firebase Console (Authentication → Sign-in method).',
  'auth/unauthorized-domain':
    'This domain is not authorized for Firebase sign-in (add it in Authentication → Settings → Authorized domains).',
  'auth/api-key-not-valid.-please-pass-a-valid-api-key.':
    'Invalid Firebase Web API key in apps/web/.env.local. Check NEXT_PUBLIC_FIREBASE_API_KEY and restart the dev server.',
};

/** Maps Firebase Auth error codes and generic errors into clear user-facing toast messages. */
export function getAuthErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    return FIREBASE_AUTH_ERROR_MESSAGES[error.code] ?? `Authentication failed (${error.code}).`;
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return 'An unexpected authentication error occurred.';
}
