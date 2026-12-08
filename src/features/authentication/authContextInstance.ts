import { createContext } from 'react';
import type { AuthSessionData, PlayerProfile, PlayerProgress } from '@shared/index';

export type AuthStatus =
  | 'loading'
  | 'unauthenticated'
  | 'email_unverified'
  | 'authenticated'
  | 'error';

export interface AuthUserSummary {
  uid: string;
  email: string | null;
  emailVerified?: boolean;
  displayName: string | null;
  photoURL: string | null;
  getIdToken: (forceRefresh?: boolean) => Promise<string>;
}

export interface AuthAdapter {
  isConfigured: () => boolean;
  getMissingConfigKeys: () => string[];
  subscribeAuthState: (callback: (user: AuthUserSummary | null) => void) => () => void;
  signInWithGoogle: () => Promise<AuthUserSummary>;
  signInWithEmail?: (email: string, password: string) => Promise<AuthUserSummary>;
  signUpWithEmail?: (email: string, password: string, displayName: string) => Promise<AuthUserSummary>;
  resendVerificationEmail?: () => Promise<void>;
  reloadUser?: () => Promise<AuthUserSummary | null>;
  signOut: () => Promise<void>;
  syncSession: (idToken: string) => Promise<AuthSessionData>;
  formatError: (err: unknown) => string;
}

export interface AuthContextValue {
  status: AuthStatus;
  user: PlayerProfile | null;
  progress: PlayerProgress | null;
  isSigningIn: boolean;
  isConfigured: boolean;
  missingConfigKeys: readonly string[];
  errorMessage: string | null;
  canRetrySessionSync: boolean;
  canSignInAsGuest: boolean;
  pendingVerificationEmail: string | null;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  checkEmailVerification: () => Promise<void>;
  signInAsGuest: () => Promise<void>;
  signOut: () => Promise<void>;
  retrySessionSync: () => Promise<void>;
  clearError: () => void;
  updateLocalUser: (user: PlayerProfile) => void;
  updateLocalProgress: (progress: PlayerProgress) => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
