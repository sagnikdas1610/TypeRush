import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/app/App';
import { LeaderboardPage } from '@/app/pages/LeaderboardPage';
import type { AuthAdapter, AuthUserSummary } from '@/features/authentication/authContextInstance';
import type { DeviceSignals } from '@/features/device-gate/detectDevice';
import {
  DEFAULT_PLAYER_PREFERENCES,
  type AuthSessionData,
  type LeaderboardResponse,
} from '@shared/index';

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

function createAuthAdapter(): AuthAdapter {
  const userSummary: AuthUserSummary = {
    uid: 'uid-lb-ui',
    email: 'lb@example.com',
    displayName: 'Beta Racer',
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('lb-token'),
  };

  const session: AuthSessionData = {
    isNewUser: false,
    user: {
      uid: 'uid-lb-ui',
      email: 'lb@example.com',
      displayName: 'Beta Racer',
      photoURL: null,
      preferences: DEFAULT_PLAYER_PREFERENCES,
      createdAt: '2026-12-07T00:00:00.000Z',
      lastLoginAt: '2026-12-07T00:00:00.000Z',
    },
    progress: {
      uid: 'uid-lb-ui',
      totalXp: 1400,
      currentLevel: 8,
      currentStage: 2,
      completedLevelsCount: 7,
      bestWpm: 79,
      avgWpm: 72,
      avgAccuracy: 97,
      totalSessions: 8,
      totalCharacters: 2000,
      totalErrors: 18,
      totalPracticeTimeMs: 180000,
      currentStreak: 2,
      longestStreak: 2,
      lastDailyCompletedDate: '2026-12-07',
      levelStates: {},
      updatedAt: '2026-12-07T00:00:00.000Z',
    },
  };

  return {
    isConfigured: () => true,
    getMissingConfigKeys: () => [],
    subscribeAuthState: (cb) => {
      cb(userSummary);
      return () => {};
    },
    signInWithGoogle: async () => userSummary,
    signOut: async () => {},
    syncSession: async () => session,
    formatError: (e) => (e instanceof Error ? e.message : 'Error'),
  };
}

const LEADERBOARD_FIXTURE: LeaderboardResponse = {
  sortBy: 'totalXp',
  limit: 25,
  totalRankedPlayers: 2,
  currentUserRank: 2,
  currentUserEntry: {
    rank: 2,
    uid: 'uid-lb-ui',
    displayName: 'Beta Racer',
    photoURL: null,
    totalXp: 1400,
    completedLevelsCount: 7,
    bestWpm: 79,
    currentStage: 2,
    stageName: 'Intermediate',
    isCurrentUser: true,
  },
  entries: [
    {
      rank: 1,
      uid: 'uid-top-1',
      displayName: 'Apex Typist',
      photoURL: null,
      totalXp: 2600,
      completedLevelsCount: 15,
      bestWpm: 94,
      currentStage: 3,
      stageName: 'Advanced',
      isCurrentUser: false,
    },
    {
      rank: 2,
      uid: 'uid-lb-ui',
      displayName: 'Beta Racer',
      photoURL: null,
      totalXp: 1400,
      completedLevelsCount: 7,
      bestWpm: 79,
      currentStage: 2,
      stageName: 'Intermediate',
      isCurrentUser: true,
    },
  ],
};

describe('Phase 12 LeaderboardPage', () => {
  it('renders current standing, podium cards, and full ranked table with sort and limit filters', async () => {
    const user = userEvent.setup();
    const loadLeaderboard = vi.fn().mockResolvedValue(LEADERBOARD_FIXTURE);

    render(
      <AppProviders authAdapter={createAuthAdapter()} deviceSignals={WINDOWS_DESKTOP}>
        <MemoryRouter>
          <LeaderboardPage loadLeaderboard={loadLeaderboard} />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(await screen.findByText('Global TypeRush Leaderboard')).toBeInTheDocument();
    expect(screen.getByText('Your Standing')).toBeInTheDocument();
    expect(screen.getAllByText('Apex Typist').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('You').length).toBeGreaterThanOrEqual(1);

    await user.click(screen.getByRole('button', { name: 'Best WPM' }));
    await waitFor(() => {
      expect(loadLeaderboard).toHaveBeenCalledWith('bestWpm', 25);
    });

    await user.selectOptions(screen.getByLabelText('Leaderboard entry limit'), '50');
    await waitFor(() => {
      expect(loadLeaderboard).toHaveBeenCalledWith('bestWpm', 50);
    });
  });

  it('renders empty state and recovers from API error on retry', async () => {
    const user = userEvent.setup();
    const loadLeaderboard = vi
      .fn<() => Promise<LeaderboardResponse>>()
      .mockRejectedValueOnce(new Error('Service timeout'))
      .mockResolvedValueOnce({
        sortBy: 'totalXp',
        limit: 25,
        totalRankedPlayers: 0,
        currentUserRank: null,
        currentUserEntry: null,
        entries: [],
      });

    render(
      <AppProviders authAdapter={createAuthAdapter()} deviceSignals={WINDOWS_DESKTOP}>
        <MemoryRouter>
          <LeaderboardPage loadLeaderboard={loadLeaderboard} />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(await screen.findByText('Unable to Load Leaderboard')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(await screen.findByText('No Ranked Players Yet')).toBeInTheDocument();
  });
});
