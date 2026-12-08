import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PlayerProfile, PlayerProgress } from '@shared/index';
import { useTheme } from '@/app/providers/useTheme';
import { useToast } from '@/app/providers/useToast';
import { useAudio } from '@/features/audio/useAudio';
import { syncAuthSession } from '@/services/api/client';
import {
  DEV_LOCAL_GUEST_TOKEN,
  formatFirebaseAuthError,
  getFirebaseConfigStatus,
  isLocalGuestModeAllowed,
  isLocalGuestSessionActive,
  reloadCurrentFirebaseUser,
  resendVerificationEmail as resendFirebaseVerificationEmail,
  setLocalGuestSessionActive,
  signInWithEmailPassword,
  signInWithGooglePopup,
  signOutFirebase,
  signUpWithEmailPassword,
  subscribeToAuthChanges,
} from '@/services/firebase/client';
import {
  AuthContext,
  type AuthAdapter,
  type AuthContextValue,
  type AuthStatus,
  type AuthUserSummary,
} from './authContextInstance';

function mapFirebaseSummary(firebaseUser: {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  photoURL: string | null;
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
}): AuthUserSummary {
  return {
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    emailVerified: firebaseUser.emailVerified,
    displayName: firebaseUser.displayName,
    photoURL: firebaseUser.photoURL,
    getIdToken: (forceRefresh = false) => firebaseUser.getIdToken(forceRefresh),
  };
}

const defaultAuthAdapter: AuthAdapter = {
  isConfigured: () => getFirebaseConfigStatus().configured,
  getMissingConfigKeys: () => getFirebaseConfigStatus().missingKeys,
  subscribeAuthState: (callback) =>
    subscribeToAuthChanges((firebaseUser) => {
      if (!firebaseUser) {
        callback(null);
        return;
      }
      callback(mapFirebaseSummary(firebaseUser));
    }),
  signInWithGoogle: async () => mapFirebaseSummary(await signInWithGooglePopup()),
  signInWithEmail: async (email: string, password: string) =>
    mapFirebaseSummary(await signInWithEmailPassword(email, password)),
  signUpWithEmail: async (email: string, password: string, displayName: string) =>
    mapFirebaseSummary(await signUpWithEmailPassword(email, password, displayName)),
  resendVerificationEmail: () => resendFirebaseVerificationEmail(),
  reloadUser: async () => {
    const refreshed = await reloadCurrentFirebaseUser();
    return refreshed ? mapFirebaseSummary(refreshed) : null;
  },
  signOut: () => signOutFirebase(),
  syncSession: (idToken: string) => syncAuthSession(idToken),
  formatError: (err: unknown) => formatFirebaseAuthError(err),
};

interface AuthProviderProps {
  children: ReactNode;
  adapter?: AuthAdapter;
}

const GUEST_USER_SUMMARY: AuthUserSummary = {
  uid: 'guest-local-1',
  email: 'guest@typerush.local',
  emailVerified: true,
  displayName: 'Guest Racer',
  photoURL: null,
  getIdToken: async () => DEV_LOCAL_GUEST_TOKEN,
};

export function AuthProvider({ children, adapter = defaultAuthAdapter }: AuthProviderProps) {
  const { setTheme } = useTheme();
  const { applyPreferences } = useAudio();
  const { showToast } = useToast();

  const isConfigured = adapter.isConfigured();
  const missingConfigKeys = adapter.getMissingConfigKeys();
  const canSignInAsGuest = !isConfigured && isLocalGuestModeAllowed();

  const [status, setStatus] = useState<AuthStatus>(() =>
    isConfigured || (canSignInAsGuest && isLocalGuestSessionActive())
      ? 'loading'
      : 'unauthenticated',
  );
  const [user, setUser] = useState<PlayerProfile | null>(null);
  const [progress, setProgress] = useState<PlayerProgress | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [hasFirebaseUser, setHasFirebaseUser] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);

  const activeFirebaseUserRef = useRef<AuthUserSummary | null>(null);
  const syncedPrefsUidRef = useRef<string | null>(null);
  const syncRunIdRef = useRef(0);

  // Keep preference/toast callbacks in refs so subscribing to Firebase Auth never
  // re-triggers when theme or audio state updates.
  const setThemeRef = useRef(setTheme);
  const applyPreferencesRef = useRef(applyPreferences);
  const showToastRef = useRef(showToast);

  useEffect(() => {
    setThemeRef.current = setTheme;
    applyPreferencesRef.current = applyPreferences;
    showToastRef.current = showToast;
  }, [setTheme, applyPreferences, showToast]);

  const performSessionSync = useCallback(
    async (firebaseUser: AuthUserSummary, forceRefresh = false) => {
      const runId = ++syncRunIdRef.current;
      activeFirebaseUserRef.current = firebaseUser;
      setHasFirebaseUser(true);

      // Strictly enforce email verification before provisioning Firestore DBMS records
      if (firebaseUser.emailVerified === false) {
        setUser(null);
        setProgress(null);
        setPendingVerificationEmail(firebaseUser.email ?? null);
        setErrorMessage(null);
        setStatus('email_unverified');
        return;
      }

      setPendingVerificationEmail(null);
      setStatus('loading');
      setErrorMessage(null);

      try {
        const idToken = await firebaseUser.getIdToken(forceRefresh);
        const sessionData = await adapter.syncSession(idToken);
        if (syncRunIdRef.current !== runId) return;

        setUser(sessionData.user);
        setProgress(sessionData.progress);
        setStatus('authenticated');

        if (syncedPrefsUidRef.current !== sessionData.user.uid) {
          syncedPrefsUidRef.current = sessionData.user.uid;
          setThemeRef.current(sessionData.user.preferences.theme);
          applyPreferencesRef.current(sessionData.user.preferences.audio);
        }

        if (sessionData.isNewUser) {
          showToastRef.current({
            title: `Welcome, ${sessionData.user.displayName}!`,
            description: 'Level 1 is unlocked and ready.',
            variant: 'success',
          });
        }
      } catch (err) {
        if (syncRunIdRef.current !== runId) return;
        setUser(null);
        setProgress(null);
        setStatus('error');
        setErrorMessage(adapter.formatError(err));
      }
    },
    [adapter],
  );

  useEffect(() => {
    if (!isConfigured) {
      if (canSignInAsGuest && isLocalGuestSessionActive()) {
        let active = true;
        void Promise.resolve().then(() => {
          if (active) {
            void performSessionSync(GUEST_USER_SUMMARY);
          }
        });
        return () => {
          active = false;
        };
      }
      return;
    }

    const unsubscribe = adapter.subscribeAuthState((firebaseUser) => {
      if (!firebaseUser) {
        syncRunIdRef.current += 1;
        activeFirebaseUserRef.current = null;
        syncedPrefsUidRef.current = null;
        setHasFirebaseUser(false);
        setPendingVerificationEmail(null);
        setUser(null);
        setProgress(null);
        setStatus('unauthenticated');
        return;
      }

      void performSessionSync(firebaseUser);
    });

    return () => {
      unsubscribe();
    };
  }, [adapter, canSignInAsGuest, isConfigured, performSessionSync]);

  const signInWithGoogle = useCallback(async () => {
    if (!isConfigured) {
      setErrorMessage(
        `Firebase configuration is missing (${missingConfigKeys.join(', ')}). Populate .env.local first.`,
      );
      return;
    }

    setErrorMessage(null);
    setIsSigningIn(true);
    try {
      await adapter.signInWithGoogle();
    } catch (err) {
      setErrorMessage(adapter.formatError(err));
    } finally {
      setIsSigningIn(false);
    }
  }, [adapter, isConfigured, missingConfigKeys]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!isConfigured || !adapter.signInWithEmail) {
        setErrorMessage(
          `Firebase configuration is missing (${missingConfigKeys.join(', ')}). Populate .env.local first.`,
        );
        return;
      }

      setErrorMessage(null);
      setIsSigningIn(true);
      try {
        const summary = await adapter.signInWithEmail(email, password);
        if (summary.emailVerified === false) {
          showToastRef.current({
            title: 'Email Verification Required',
            description: `Check your inbox (${summary.email ?? email}) and click the verification link.`,
            variant: 'info',
          });
        }
      } catch (err) {
        setErrorMessage(adapter.formatError(err));
      } finally {
        setIsSigningIn(false);
      }
    },
    [adapter, isConfigured, missingConfigKeys],
  );

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      if (!isConfigured || !adapter.signUpWithEmail) {
        setErrorMessage(
          `Firebase configuration is missing (${missingConfigKeys.join(', ')}). Populate .env.local first.`,
        );
        return;
      }

      setErrorMessage(null);
      setIsSigningIn(true);
      try {
        const summary = await adapter.signUpWithEmail(email, password, displayName);
        showToastRef.current({
          title: 'Verification Email Sent',
          description: `Confirm ${summary.email ?? email} via the link in your inbox before accessing TypeRush.`,
          variant: 'success',
        });
      } catch (err) {
        setErrorMessage(adapter.formatError(err));
      } finally {
        setIsSigningIn(false);
      }
    },
    [adapter, isConfigured, missingConfigKeys],
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!adapter.resendVerificationEmail) return;
    setErrorMessage(null);
    try {
      await adapter.resendVerificationEmail();
      showToastRef.current({
        title: 'Verification Email Resent',
        description: `Sent a new verification email to ${pendingVerificationEmail ?? 'your inbox'}.`,
        variant: 'info',
      });
    } catch (err) {
      setErrorMessage(adapter.formatError(err));
    }
  }, [adapter, pendingVerificationEmail]);

  const checkEmailVerification = useCallback(async () => {
    if (!adapter.reloadUser) return;
    setErrorMessage(null);
    setIsSigningIn(true);
    try {
      const refreshed = await adapter.reloadUser();
      if (!refreshed) {
        setStatus('unauthenticated');
        return;
      }
      if (refreshed.emailVerified === false) {
        setErrorMessage(
          'Your email is still unverified. Click the verification link in your inbox, then check again.',
        );
        return;
      }
      await performSessionSync(refreshed, true);
    } catch (err) {
      setErrorMessage(adapter.formatError(err));
    } finally {
      setIsSigningIn(false);
    }
  }, [adapter, performSessionSync]);

  const signInAsGuest = useCallback(async () => {
    if (!canSignInAsGuest) {
      return;
    }

    setErrorMessage(null);
    setIsSigningIn(true);
    setLocalGuestSessionActive(true);
    try {
      await performSessionSync(GUEST_USER_SUMMARY);
    } catch (err) {
      setLocalGuestSessionActive(false);
      setErrorMessage(adapter.formatError(err));
    } finally {
      setIsSigningIn(false);
    }
  }, [adapter, canSignInAsGuest, performSessionSync]);

  const signOut = useCallback(async () => {
    setErrorMessage(null);
    setLocalGuestSessionActive(false);
    syncRunIdRef.current += 1;
    activeFirebaseUserRef.current = null;
    syncedPrefsUidRef.current = null;
    setHasFirebaseUser(false);
    setPendingVerificationEmail(null);

    try {
      await adapter.signOut();
      setUser(null);
      setProgress(null);
      setStatus('unauthenticated');
    } catch (err) {
      const msg = adapter.formatError(err);
      setErrorMessage(msg);
      showToastRef.current({
        title: 'Sign-out failed',
        description: msg,
        variant: 'error',
      });
    }
  }, [adapter]);

  const retrySessionSync = useCallback(async () => {
    if (!activeFirebaseUserRef.current) {
      setHasFirebaseUser(false);
      setStatus('unauthenticated');
      return;
    }
    await performSessionSync(activeFirebaseUserRef.current);
  }, [performSessionSync]);

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  const updateLocalUser = useCallback((nextUser: PlayerProfile) => {
    setUser(nextUser);
  }, []);

  const updateLocalProgress = useCallback((nextProgress: PlayerProgress) => {
    setProgress(nextProgress);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      progress,
      isSigningIn,
      isConfigured,
      missingConfigKeys,
      errorMessage,
      canRetrySessionSync: status === 'error' && hasFirebaseUser,
      canSignInAsGuest,
      pendingVerificationEmail,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resendVerificationEmail,
      checkEmailVerification,
      signInAsGuest,
      signOut,
      retrySessionSync,
      clearError,
      updateLocalUser,
      updateLocalProgress,
    }),
    [
      status,
      user,
      progress,
      isSigningIn,
      isConfigured,
      missingConfigKeys,
      errorMessage,
      hasFirebaseUser,
      canSignInAsGuest,
      pendingVerificationEmail,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      resendVerificationEmail,
      checkEmailVerification,
      signInAsGuest,
      signOut,
      retrySessionSync,
      clearError,
      updateLocalUser,
      updateLocalProgress,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
