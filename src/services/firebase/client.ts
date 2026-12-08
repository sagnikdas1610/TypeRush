import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Auth,
  type Unsubscribe,
  type User,
} from 'firebase/auth';

const REQUIRED_FIREBASE_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

export interface FirebaseConfigStatus {
  configured: boolean;
  missingKeys: string[];
}

function readViteFirebaseEnv(): Record<(typeof REQUIRED_FIREBASE_KEYS)[number], string> {
  return {
    VITE_FIREBASE_API_KEY: (import.meta.env.VITE_FIREBASE_API_KEY ?? '').trim(),
    VITE_FIREBASE_AUTH_DOMAIN: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '').trim(),
    VITE_FIREBASE_PROJECT_ID: (import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '').trim(),
    VITE_FIREBASE_STORAGE_BUCKET: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '').trim(),
    VITE_FIREBASE_MESSAGING_SENDER_ID: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '').trim(),
    VITE_FIREBASE_APP_ID: (import.meta.env.VITE_FIREBASE_APP_ID ?? '').trim(),
  };
}

export function getFirebaseConfigStatus(): FirebaseConfigStatus {
  const env = readViteFirebaseEnv();
  const missingKeys = REQUIRED_FIREBASE_KEYS.filter((key) => !env[key]);
  return {
    configured: missingKeys.length === 0,
    missingKeys,
  };
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;
let persistenceConfigured = false;

export function getFirebaseAuthInstance(): Auth {
  const status = getFirebaseConfigStatus();
  if (!status.configured) {
    throw new Error(
      `Firebase Web SDK is not configured. Missing: ${status.missingKeys.join(', ')}`,
    );
  }

  if (!cachedApp) {
    const env = readViteFirebaseEnv();
    cachedApp =
      getApps()[0] ??
      initializeApp({
        apiKey: env.VITE_FIREBASE_API_KEY,
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: env.VITE_FIREBASE_PROJECT_ID,
        storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
        messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
        appId: env.VITE_FIREBASE_APP_ID,
      });
  }

  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }

  if (!persistenceConfigured) {
    persistenceConfigured = true;
    void setPersistence(cachedAuth, browserLocalPersistence).catch(() => {
      persistenceConfigured = false;
    });
  }

  return cachedAuth;
}

export function formatFirebaseAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google sign-in was cancelled before completion.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in popup is already open.';
    case 'auth/popup-blocked':
      return 'Sign-in popup was blocked by your browser. Please allow popups for this site and retry.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Google Authentication. Check your connection and retry.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized in Firebase Authentication settings.';
    case 'auth/user-disabled':
      return 'This account has been disabled in Firebase Authentication.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment before trying again.';
    default:
      if (error instanceof Error && error.message) {
        return error.message;
      }
      return 'Unable to authenticate with Firebase. Please try again.';
  }
}

export async function signInWithGooglePopup(): Promise<User> {
  const auth = getFirebaseAuthInstance();
  await setPersistence(auth, browserLocalPersistence);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const credential = await signInWithPopup(auth, provider);
  return credential.user;
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  displayName: string,
): Promise<User> {
  const auth = getFirebaseAuthInstance();
  await setPersistence(auth, browserLocalPersistence);
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  if (displayName.trim()) {
    await updateProfile(credential.user, { displayName: displayName.trim() });
  }
  await sendEmailVerification(credential.user);
  return credential.user;
}

export async function signInWithEmailPassword(email: string, password: string): Promise<User> {
  const auth = getFirebaseAuthInstance();
  await setPersistence(auth, browserLocalPersistence);
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function resendVerificationEmail(): Promise<void> {
  const auth = getFirebaseAuthInstance();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('No active user session found for email verification.');
  }
  await sendEmailVerification(user);
}

export async function reloadCurrentFirebaseUser(): Promise<User | null> {
  const auth = getFirebaseAuthInstance();
  const user = auth.currentUser;
  if (!user) return null;
  await reload(user);
  if (user.emailVerified) {
    await user.getIdToken(true);
  }
  return auth.currentUser;
}

export function signOutFirebase(): Promise<void> {
  setLocalGuestSessionActive(false);
  const status = getFirebaseConfigStatus();
  if (!status.configured) return Promise.resolve();
  const auth = getFirebaseAuthInstance();
  return signOut(auth);
}

const LOCAL_GUEST_SESSION_KEY = 'typerush_local_dev_guest';
export const DEV_LOCAL_GUEST_TOKEN = 'dev-local-guest-token';

export function isLocalGuestModeAllowed(): boolean {
  return (
    import.meta.env.DEV &&
    import.meta.env.MODE !== 'test' &&
    !getFirebaseConfigStatus().configured
  );
}

export function isLocalGuestSessionActive(): boolean {
  if (!isLocalGuestModeAllowed()) return false;
  try {
    return typeof window !== 'undefined' && window.sessionStorage?.getItem(LOCAL_GUEST_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLocalGuestSessionActive(active: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    if (active) {
      window.sessionStorage.setItem(LOCAL_GUEST_SESSION_KEY, '1');
    } else {
      window.sessionStorage.removeItem(LOCAL_GUEST_SESSION_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

export function subscribeToAuthChanges(callback: (user: User | null) => void): Unsubscribe {
  const status = getFirebaseConfigStatus();
  if (!status.configured) {
    callback(null);
    return () => {};
  }
  const auth = getFirebaseAuthInstance();
  return onAuthStateChanged(auth, callback);
}

export async function getCurrentIdToken(forceRefresh = false): Promise<string | null> {
  if (isLocalGuestSessionActive()) {
    return DEV_LOCAL_GUEST_TOKEN;
  }
  const status = getFirebaseConfigStatus();
  if (!status.configured) return null;
  const auth = getFirebaseAuthInstance();
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}
