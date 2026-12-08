import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/app/App';
import { DashboardPage } from '@/app/pages/DashboardPage';
import type { AuthAdapter, AuthUserSummary } from '@/features/authentication/authContextInstance';
import type { DeviceSignals } from '@/features/device-gate/detectDevice';
import {
  DEFAULT_PLAYER_PREFERENCES,
  type AuthSessionData,
  type DashboardProgressData,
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

function createAuthFixture(): AuthAdapter {
  const userSummary: AuthUserSummary = {
    uid: 'uid-dash-1',
    email: 'dash@example.com',
    displayName: 'Maya Typist',
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('dash-token'),
  };

  const session: AuthSessionData = {
    isNewUser: false,
    user: {
      uid: 'uid-dash-1',
      email: 'dash@example.com',
      displayName: 'Maya Typist',
      photoURL: null,
      preferences: DEFAULT_PLAYER_PREFERENCES,
      createdAt: '2026-12-01T00:00:00.000Z',
      lastLoginAt: '2026-12-07T00:00:00.000Z',
    },
    progress: {
      uid: 'uid-dash-1',
      totalXp: 0,
      currentLevel: 1,
      currentStage: 1,
      completedLevelsCount: 0,
      bestWpm: 0,
      avgWpm: 0,
      avgAccuracy: 0,
      totalSessions: 0,
      totalCharacters: 0,
      totalErrors: 0,
      totalPracticeTimeMs: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastDailyCompletedDate: null,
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

function createPopulatedProgress(): DashboardProgressData {
  return {
    progress: {
      uid: 'uid-dash-1',
      totalXp: 820,
      currentLevel: 7,
      currentStage: 2,
      completedLevelsCount: 6,
      bestWpm: 84,
      avgWpm: 76,
      avgAccuracy: 96.4,
      totalSessions: 12,
      totalCharacters: 3400,
      totalErrors: 42,
      totalPracticeTimeMs: 420000,
      currentStreak: 4,
      longestStreak: 7,
      lastDailyCompletedDate: '2026-12-07',
      levelStates: {},
      updatedAt: '2026-12-07T16:00:00.000Z',
    },
    currentStageName: 'Intermediate',
    nextLevelNumber: 7,
    xpMilestone: {
      rankLevel: 2,
      currentTierFloorXp: 500,
      nextTierTargetXp: 1500,
      xpIntoTier: 320,
      xpNeededForNextTier: 680,
      progressPercent: 32,
    },
    recentSessions: [
      {
        sessionId: 's-1',
        mode: 'campaign',
        levelNumber: 6,
        netWpm: 84,
        rawWpm: 87,
        accuracy: 97.2,
        passed: true,
        xpAwarded: 180,
        completedAt: '2026-12-07T14:00:00.000Z',
      },
    ],
    recentAchievements: [
      {
        achievementId: 'speed_80',
        title: 'Rapid Fire 80',
        xpAwarded: 350,
        unlockedAt: '2026-12-07T14:00:00.000Z',
      },
    ],
    dailyStatus: {
      dateKey: '2026-12-07',
      completedToday: true,
      currentStreak: 4,
      longestStreak: 7,
      nextResetUtcIso: '2026-12-08T00:00:00.000Z',
    },
  };
}

function renderDashboard(
  loadProgress: () => Promise<DashboardProgressData>,
  saveProfile?: (name: string) => Promise<{ user: AuthSessionData['user'] }>,
) {
  return render(
    <AppProviders deviceSignals={WINDOWS_DESKTOP} authAdapter={createAuthFixture()}>
      <MemoryRouter initialEntries={['/']}>
        <Routes>
          <Route
            path="/"
            element={<DashboardPage loadProgress={loadProgress} saveProfile={saveProfile} />}
          />
          <Route path="/levels" element={<h1>Campaign Route</h1>} />
          <Route path="/daily" element={<h1>Daily Route</h1>} />
          <Route path="/statistics" element={<h1>Statistics Route</h1>} />
          <Route path="/achievements" element={<h1>Achievements Route</h1>} />
        </Routes>
      </MemoryRouter>
    </AppProviders>,
  );
}

describe('Phase 05 Player Dashboard & Profile', () => {
  it('renders loading skeletons then full player metrics, activity, achievements, and navigation CTAs', async () => {
    const user = userEvent.setup();
    const data = createPopulatedProgress();
    const loadProgress = vi.fn().mockResolvedValue(data);

    renderDashboard(loadProgress);

    expect(await screen.findByText('Welcome back, Maya Typist')).toBeInTheDocument();
    expect(screen.getByText('Stage 2: Intermediate')).toBeInTheDocument();
    expect(screen.getByText('Level 7 / 25')).toBeInTheDocument();
    expect(screen.getByText('820 XP')).toBeInTheDocument();
    expect(screen.getByText('4 Days')).toBeInTheDocument();
    expect(screen.getByText('84 WPM')).toBeInTheDocument();
    expect(screen.getByText('96.4%')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
    expect(screen.getByText('Level 6')).toBeInTheDocument();
    expect(screen.getByText('Rapid Fire 80')).toBeInTheDocument();
    expect(screen.getByText('Completed Today')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Continue Playing \(Level 7\)/i }));
    expect(screen.getByRole('heading', { name: 'Campaign Route' })).toBeInTheDocument();
  });

  it('renders honest empty states and dashes for brand-new players with zero sessions', async () => {
    const emptyProgress: DashboardProgressData = {
      progress: {
        uid: 'uid-dash-1',
        totalXp: 0,
        currentLevel: 1,
        currentStage: 1,
        completedLevelsCount: 0,
        bestWpm: 0,
        avgWpm: 0,
        avgAccuracy: 0,
        totalSessions: 0,
        totalCharacters: 0,
        totalErrors: 0,
        totalPracticeTimeMs: 0,
        currentStreak: 0,
        longestStreak: 0,
        lastDailyCompletedDate: null,
        levelStates: {},
        updatedAt: '2026-12-07T00:00:00.000Z',
      },
      currentStageName: 'Beginner',
      nextLevelNumber: 1,
      xpMilestone: {
        rankLevel: 1,
        currentTierFloorXp: 0,
        nextTierTargetXp: 500,
        xpIntoTier: 0,
        xpNeededForNextTier: 500,
        progressPercent: 0,
      },
      recentSessions: [],
      recentAchievements: [],
      dailyStatus: {
        dateKey: '2026-12-07',
        completedToday: false,
        currentStreak: 0,
        longestStreak: 0,
        nextResetUtcIso: '2026-12-08T00:00:00.000Z',
      },
    };

    renderDashboard(vi.fn().mockResolvedValue(emptyProgress));

    expect(await screen.findByText('No typing sessions yet')).toBeInTheDocument();
    expect(screen.getByText('No achievements unlocked yet')).toBeInTheDocument();
    expect(screen.getByText('Available')).toBeInTheDocument();
    expect(screen.getAllByText('—')).toHaveLength(2);
  });

  it('validates and saves updated display name from Edit Profile modal', async () => {
    const user = userEvent.setup();
    const saveProfile = vi.fn(async (displayName: string) => ({
      user: {
        uid: 'uid-dash-1',
        email: 'dash@example.com',
        displayName,
        photoURL: null,
        preferences: DEFAULT_PLAYER_PREFERENCES,
        createdAt: '2026-12-01T00:00:00.000Z',
        lastLoginAt: '2026-12-07T00:00:00.000Z',
      },
    }));

    renderDashboard(vi.fn().mockResolvedValue(createPopulatedProgress()), saveProfile);

    await user.click(await screen.findByRole('button', { name: 'Edit Profile' }));

    const input = screen.getByLabelText('Display Name');
    await user.clear(input);
    await user.type(input, 'X');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));
    expect(screen.getByText('Display name must be at least 2 characters.')).toBeInTheDocument();
    expect(saveProfile).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, 'Maya Pro');
    await user.click(screen.getByRole('button', { name: 'Save Changes' }));

    await waitFor(() => {
      expect(saveProfile).toHaveBeenCalledWith('Maya Pro');
    });
    expect(await screen.findByText('Welcome back, Maya Pro')).toBeInTheDocument();
  });

  it('displays ErrorState when loading fails and recovers on Try Again', async () => {
    const user = userEvent.setup();
    const loadProgress = vi
      .fn()
      .mockRejectedValueOnce(new Error('Database temporarily unreachable'))
      .mockResolvedValueOnce(createPopulatedProgress());

    renderDashboard(loadProgress);

    expect(await screen.findByText('Dashboard Unavailable')).toBeInTheDocument();
    expect(screen.getByText('Database temporarily unreachable')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(await screen.findByText('Welcome back, Maya Typist')).toBeInTheDocument();
  });
});
