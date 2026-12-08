import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/app/App';
import { AchievementsPage } from '@/app/pages/AchievementsPage';
import type { AuthAdapter, AuthUserSummary } from '@/features/authentication/authContextInstance';
import type { DeviceSignals } from '@/features/device-gate/detectDevice';
import {
  ACHIEVEMENT_DEFINITIONS,
  DEFAULT_PLAYER_PREFERENCES,
  type AchievementsResponse,
  type AuthSessionData,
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
    uid: 'uid-ach-ui',
    email: 'ach-ui@example.com',
    displayName: 'Badge Collector',
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('ach-ui-token'),
  };

  const session: AuthSessionData = {
    isNewUser: false,
    user: {
      uid: 'uid-ach-ui',
      email: 'ach-ui@example.com',
      displayName: 'Badge Collector',
      photoURL: null,
      preferences: DEFAULT_PLAYER_PREFERENCES,
      createdAt: '2026-12-07T00:00:00.000Z',
      lastLoginAt: '2026-12-07T00:00:00.000Z',
    },
    progress: {
      uid: 'uid-ach-ui',
      totalXp: 300,
      currentLevel: 2,
      currentStage: 1,
      completedLevelsCount: 1,
      bestWpm: 48,
      avgWpm: 45,
      avgAccuracy: 95,
      totalSessions: 2,
      totalCharacters: 200,
      totalErrors: 4,
      totalPracticeTimeMs: 40000,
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

function buildAchievementsFixture(): AchievementsResponse {
  return {
    unlockedCount: 2,
    totalCount: 20,
    totalAchievementXp: 200,
    totalXp: 300,
    xpMilestone: {
      rankLevel: 1,
      currentTierFloorXp: 0,
      nextTierTargetXp: 500,
      xpIntoTier: 300,
      xpNeededForNextTier: 200,
      progressPercent: 60,
    },
    items: ACHIEVEMENT_DEFINITIONS.map((def) => {
      const unlocked =
        def.achievementId === 'first_blood' || def.achievementId === 'speed_40';
      return {
        ...def,
        unlocked,
        unlockedAt: unlocked ? '2026-12-07T10:00:00.000Z' : null,
        currentValue: unlocked ? def.targetValue : 0,
        progressPercent: unlocked ? 100 : 0,
      };
    }),
  };
}

describe('Phase 09 AchievementsPage', () => {
  it('renders summary stats, all 20 badges, and filters by unlock status and category', async () => {
    const user = userEvent.setup();
    const loadAchievements = vi.fn().mockResolvedValue(buildAchievementsFixture());

    render(
      <AppProviders deviceSignals={WINDOWS_DESKTOP} authAdapter={createAuthAdapter()}>
        <MemoryRouter initialEntries={['/achievements']}>
          <AchievementsPage loadAchievements={loadAchievements} />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(await screen.findByText('Achievements & Milestones')).toBeInTheDocument();
    expect(screen.getByText('2 / 20 Unlocked')).toBeInTheDocument();
    expect(screen.getByText('200 Badge XP')).toBeInTheDocument();
    expect(screen.getByText('First Keystroke')).toBeInTheDocument();
    expect(screen.getByText('TypeRush Sovereign')).toBeInTheDocument();

    // Filter to Unlocked only
    await user.click(screen.getByRole('button', { name: 'unlocked' }));
    expect(screen.getByText('First Keystroke')).toBeInTheDocument();
    expect(screen.getByText('Breaking 40')).toBeInTheDocument();
    expect(screen.queryByText('TypeRush Sovereign')).not.toBeInTheDocument();

    // Switch back to All Badges and filter by Boss category
    await user.click(screen.getByRole('button', { name: 'All Badges' }));
    await user.click(screen.getByRole('button', { name: 'Boss' }));
    expect(screen.getByText('Beginner Graduate')).toBeInTheDocument();
    expect(screen.getByText('TypeRush Sovereign')).toBeInTheDocument();
    expect(screen.queryByText('Breaking 40')).not.toBeInTheDocument();
  });

  it('displays ErrorState on API failure and recovers on retry', async () => {
    const user = userEvent.setup();
    const loadAchievements = vi
      .fn()
      .mockRejectedValueOnce(new Error('Failed to fetch badges'))
      .mockResolvedValueOnce(buildAchievementsFixture());

    render(
      <AppProviders deviceSignals={WINDOWS_DESKTOP} authAdapter={createAuthAdapter()}>
        <MemoryRouter initialEntries={['/achievements']}>
          <AchievementsPage loadAchievements={loadAchievements} />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(await screen.findByText('Achievements Unavailable')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(await screen.findByText('Achievements & Milestones')).toBeInTheDocument();
  });
});
