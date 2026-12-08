import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders, AppRoutes } from '@/app/App';
import type { AuthAdapter, AuthUserSummary } from '@/features/authentication/authContextInstance';
import type { DeviceSignals } from '@/features/device-gate/detectDevice';
import { DEFAULT_PLAYER_PREFERENCES, type AuthSessionData } from '@shared/index';

const WINDOWS_DESKTOP: DeviceSignals = {
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  platform: 'Win32',
  maxTouchPoints: 0,
  uaDataMobile: false,
  uaDataPlatform: 'Windows',
  hasCoarsePrimaryPointer: false,
  hasFineAnyPointer: true,
  hasHoverCapability: true,
  hasNoHover: false,
};

function createSessionFixture(isNewUser = false): AuthSessionData {
  return {
    isNewUser,
    user: {
      uid: 'uid-player-1',
      email: 'player@example.com',
      displayName: 'Aarav Typist',
      photoURL: null,
      preferences: DEFAULT_PLAYER_PREFERENCES,
      createdAt: '2026-12-07T00:00:00.000Z',
      lastLoginAt: '2026-12-07T15:00:00.000Z',
    },
    progress: {
      uid: 'uid-player-1',
      totalXp: 240,
      currentLevel: 3,
      currentStage: 1,
      completedLevelsCount: 2,
      bestWpm: 62,
      avgWpm: 55,
      avgAccuracy: 94.5,
      totalSessions: 4,
      totalCharacters: 900,
      totalErrors: 22,
      totalPracticeTimeMs: 120000,
      currentStreak: 2,
      longestStreak: 2,
      lastDailyCompletedDate: null,
      levelStates: {
        '1': {
          unlocked: true,
          completed: true,
          attempts: 1,
          bestWpm: 50,
          bestAccuracy: 95,
          firstCompletedAt: '2026-12-07T00:10:00.000Z',
          lastPlayedAt: '2026-12-07T00:10:00.000Z',
        },
      },
      updatedAt: '2026-12-07T15:00:00.000Z',
    },
  };
}

function createHarnessAdapter(overrides: Partial<AuthAdapter> = {}) {
  let listener: ((user: AuthUserSummary | null) => void) | null = null;
  const mockFirebaseUser: AuthUserSummary = {
    uid: 'uid-player-1',
    email: 'player@example.com',
    displayName: 'Aarav Typist',
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('mock-firebase-id-token'),
  };

  const adapter: AuthAdapter = {
    isConfigured: () => true,
    getMissingConfigKeys: () => [],
    subscribeAuthState: (cb) => {
      listener = cb;
      return () => {
        listener = null;
      };
    },
    signInWithGoogle: vi.fn(async () => {
      listener?.(mockFirebaseUser);
      return mockFirebaseUser;
    }),
    signOut: vi.fn(async () => {
      listener?.(null);
    }),
    syncSession: vi.fn(async () => createSessionFixture(false)),
    formatError: (err) => (err instanceof Error ? err.message : 'Auth failure'),
    ...overrides,
  };

  return {
    adapter,
    mockFirebaseUser,
    emitAuthState: (user: AuthUserSummary | null) => listener?.(user),
  };
}

function renderWithAuth(adapter: AuthAdapter) {
  return render(
    <AppProviders deviceSignals={WINDOWS_DESKTOP} authAdapter={adapter}>
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  );
}

describe('Phase 04 Authentication System', () => {
  it('shows loading state while Firebase restores session, then renders LoginScreen without guest mode when unauthenticated', async () => {
    const { adapter, emitAuthState } = createHarnessAdapter();
    renderWithAuth(adapter);

    expect(screen.getByText('Restoring Player Session')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary Navigation' })).not.toBeInTheDocument();

    act(() => {
      emitAuthState(null);
    });

    expect(await screen.findByRole('heading', { name: 'Sign In to Play' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeInTheDocument();
    expect(screen.getByText(/Guest mode is not available/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /guest/i })).not.toBeInTheDocument();
  });

  it('signs in with Google, syncs backend session, displays profile, and signs out cleanly', async () => {
    const user = userEvent.setup();
    const { adapter, emitAuthState } = createHarnessAdapter();
    renderWithAuth(adapter);

    act(() => {
      emitAuthState(null);
    });

    await user.click(await screen.findByRole('button', { name: /Continue with Google/i }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Aarav Typist')).toBeInTheDocument();
    expect(screen.getByText('player@example.com')).toBeInTheDocument();
    expect(screen.getByText('Level 3 • 240 XP')).toBeInTheDocument();
    expect(adapter.syncSession).toHaveBeenCalledWith('mock-firebase-id-token');

    await user.click(screen.getByRole('button', { name: /Sign out/i }));
    expect(await screen.findByRole('heading', { name: 'Sign In to Play' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary Navigation' })).not.toBeInTheDocument();
  });

  it('automatically restores an existing authenticated session on page load', async () => {
    const { adapter, emitAuthState, mockFirebaseUser } = createHarnessAdapter();
    renderWithAuth(adapter);

    act(() => {
      emitAuthState(mockFirebaseUser);
    });

    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByText('Aarav Typist')).toBeInTheDocument();
  });

  it('blocks protected routes and surfaces actionable error when backend session verification fails', async () => {
    const { adapter, emitAuthState, mockFirebaseUser } = createHarnessAdapter({
      syncSession: vi.fn().mockRejectedValue(new Error('Token verification rejected')),
    });
    renderWithAuth(adapter);

    act(() => {
      emitAuthState(mockFirebaseUser);
    });

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Token verification rejected')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry Session Sync' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Primary Navigation' })).not.toBeInTheDocument();
  });

  it('displays missing Firebase configuration notice without allowing fake login', async () => {
    const { adapter } = createHarnessAdapter({
      isConfigured: () => false,
      getMissingConfigKeys: () => ['VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_PROJECT_ID'],
    });
    renderWithAuth(adapter);

    expect(await screen.findByText('Firebase Configuration Needed')).toBeInTheDocument();
    expect(screen.getByText('VITE_FIREBASE_API_KEY')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue with Google/i })).toBeDisabled();
  });

  it('gates unverified email users until email verification completes, then syncs session into Dashboard', async () => {
    const user = userEvent.setup();
    let isVerified = false;
    const resendVerificationEmail = vi.fn().mockResolvedValue(undefined);
    const reloadUser = vi.fn(async () => ({
      uid: 'uid-player-1',
      email: 'pending@example.com',
      emailVerified: isVerified,
      displayName: 'Aarav Typist',
      photoURL: null,
      getIdToken: vi.fn().mockResolvedValue('verified-id-token'),
    }));

    const { adapter, emitAuthState } = createHarnessAdapter({
      resendVerificationEmail,
      reloadUser,
    });
    renderWithAuth(adapter);

    act(() => {
      emitAuthState({
        uid: 'uid-player-1',
        email: 'pending@example.com',
        emailVerified: false,
        displayName: 'Aarav Typist',
        photoURL: null,
        getIdToken: vi.fn().mockResolvedValue('unverified-id-token'),
      });
    });

    expect(await screen.findByRole('heading', { name: 'Verify Your Email Address' })).toBeInTheDocument();
    expect(screen.getByText('pending@example.com')).toBeInTheDocument();
    expect(adapter.syncSession).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /Resend Verification Email/i }));
    expect(resendVerificationEmail).toHaveBeenCalledTimes(1);

    // Still unverified check shows inline warning without syncing DB
    await user.click(screen.getByRole('button', { name: /I've Verified My Email — Continue/i }));
    expect(await screen.findByText(/Your email is still unverified/i)).toBeInTheDocument();
    expect(adapter.syncSession).not.toHaveBeenCalled();

    // User verifies email via inbox link and clicks Continue again
    isVerified = true;
    await user.click(screen.getByRole('button', { name: /I've Verified My Email — Continue/i }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    expect(adapter.syncSession).toHaveBeenCalledWith('verified-id-token');
  });
});
