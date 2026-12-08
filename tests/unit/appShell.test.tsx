import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppProviders, AppRoutes } from '@/app/App';
import { NAV_ITEMS } from '@/components/layout/navigation';
import type { AuthAdapter, AuthUserSummary } from '@/features/authentication/authContextInstance';
import type { DeviceSignals } from '@/features/device-gate/detectDevice';
import * as aiApi from '@/services/api/aiApi';
import * as dailyApi from '@/services/api/dailyApi';
import * as gameApi from '@/services/api/gameApi';
import * as playerApi from '@/services/api/playerApi';
import * as receiptsApi from '@/services/api/receiptsApi';
import * as socialApi from '@/services/api/socialApi';
import {
  DEFAULT_PLAYER_PREFERENCES,
  LEVEL_DEFINITIONS,
  type AuthSessionData,
} from '@shared/index';

function createAuthenticatedAdapter(): AuthAdapter {
  const user: AuthUserSummary = {
    uid: 'uid-shell-test',
    email: 'shell@example.com',
    displayName: 'Shell Player',
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('shell-token'),
  };

  const session: AuthSessionData = {
    isNewUser: false,
    user: {
      uid: user.uid,
      email: 'shell@example.com',
      displayName: 'Shell Player',
      photoURL: null,
      preferences: DEFAULT_PLAYER_PREFERENCES,
      createdAt: '2026-12-07T00:00:00.000Z',
      lastLoginAt: '2026-12-07T00:00:00.000Z',
    },
    progress: {
      uid: user.uid,
      totalXp: 100,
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
      levelStates: {
        '1': {
          unlocked: true,
          completed: false,
          attempts: 0,
          bestWpm: 0,
          bestAccuracy: 0,
          firstCompletedAt: null,
          lastPlayedAt: null,
        },
      },
      updatedAt: '2026-12-07T00:00:00.000Z',
    },
  };

  let listener: ((u: AuthUserSummary | null) => void) | null = null;

  return {
    isConfigured: () => true,
    getMissingConfigKeys: () => [],
    subscribeAuthState: (cb) => {
      listener = cb;
      cb(user);
      return () => {
        listener = null;
      };
    },
    signInWithGoogle: async () => user,
    signOut: async () => {
      listener?.(null);
    },
    syncSession: async () => session,
    formatError: (e) => (e instanceof Error ? e.message : 'Auth error'),
  };
}

const DESKTOP_SIGNALS: DeviceSignals = {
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

function renderShell(initialPath = '/') {
  return render(
    <AppProviders authAdapter={createAuthenticatedAdapter()} deviceSignals={DESKTOP_SIGNALS}>
      <MemoryRouter initialEntries={[initialPath]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  );
}

describe('AppShell & Navigation', () => {
  beforeEach(() => {
    vi.spyOn(playerApi, 'fetchGameProgress').mockResolvedValue({
      progress: {
        uid: 'uid-shell-test',
        totalXp: 100,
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
        xpIntoTier: 100,
        xpNeededForNextTier: 400,
        progressPercent: 20,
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
    });
    vi.spyOn(gameApi, 'fetchGameLevels').mockResolvedValue({
      currentLevel: 1,
      currentStage: 1,
      completedLevelsCount: 0,
      totalLevels: 25,
      levels: LEVEL_DEFINITIONS.map((lvl) => ({
        ...lvl,
        unlocked: lvl.levelNumber === 1,
        completed: false,
        attempts: 0,
        bestWpm: 0,
        bestAccuracy: 0,
      })),
    });
    vi.spyOn(aiApi, 'recommendAiDifficulty').mockResolvedValue({
      recommendedDifficulty: 'beginner',
      recommendedLength: 'short',
      suggestedFocus: 'Accuracy basics',
      rationale: 'Baseline calibration.',
      metricsSummary: { sessionCount: 0, avgWpm: 0, avgAccuracy: 0, errorRate: 0, passRate: 0 },
      source: 'baseline_rules',
      modelUsed: null,
    });
    vi.spyOn(dailyApi, 'fetchTodayDailyChallenge').mockResolvedValue({
      serverNowIso: '2026-12-07T12:00:00.000Z',
      nextResetIso: '2026-12-08T00:00:00.000Z',
      challenge: {
        dateKey: '2026-12-07',
        title: 'Orbital Telemetry Relay',
        topic: 'aerospace engineering',
        difficulty: 'intermediate',
        passageText: 'Telemetry checks completed cleanly.',
        wordCount: 4,
        charCount: 36,
        passageHash: 'hash-shell',
        minWpm: 45,
        minAccuracy: 94,
        timeLimitSec: 90,
        xpReward: 250,
        passageSource: 'curated',
        createdAt: '2026-12-07T00:00:00.000Z',
      },
      completedToday: false,
      todayCompletion: null,
      streak: { current: 0, longest: 0, lastCompletedDate: null },
      recentHistory: [],
    });
    vi.spyOn(socialApi, 'fetchAchievements').mockResolvedValue({
      unlockedCount: 0,
      totalCount: 0,
      totalAchievementXp: 0,
      totalXp: 100,
      xpMilestone: {
        rankLevel: 1,
        currentTierFloorXp: 0,
        nextTierTargetXp: 500,
        xpIntoTier: 100,
        xpNeededForNextTier: 400,
        progressPercent: 20,
      },
      items: [],
    });
    vi.spyOn(receiptsApi, 'fetchStatistics').mockResolvedValue({
      range: '30d',
      mode: 'all',
      summary: {
        totalSessions: 0,
        passedSessions: 0,
        passRate: 0,
        bestWpm: 0,
        avgWpm: 0,
        avgAccuracy: 0,
        totalErrors: 0,
        totalCharacters: 0,
        totalPracticeTimeMs: 0,
        totalXp: 100,
        currentStreak: 0,
        longestStreak: 0,
      },
      timeSeries: [],
      dailyActivityHeatmap: [],
      stageBreakdown: [],
      modeBreakdown: [],
      recentSessions: [],
    });
    vi.spyOn(receiptsApi, 'listMyReceipts').mockResolvedValue({ items: [] });
    vi.spyOn(socialApi, 'fetchLeaderboard').mockResolvedValue({
      sortBy: 'totalXp',
      limit: 25,
      totalRankedPlayers: 0,
      entries: [],
      currentUserRank: null,
      currentUserEntry: null,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders all 8 navigation links and navigates between routes', async () => {
    const user = userEvent.setup();
    renderShell('/');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeInTheDocument();
    });

    for (const item of NAV_ITEMS) {
      expect(screen.getByRole('link', { name: item.label })).toBeInTheDocument();
    }

    await user.click(screen.getByRole('link', { name: 'Campaign' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Campaign' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'AI Arena' }));
    expect(screen.getByRole('heading', { level: 1, name: 'AI Arena' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Settings' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
  });

  it('toggles sidebar collapse state with accessible aria-expanded', async () => {
    const user = userEvent.setup();
    renderShell('/');

    const collapseBtn = await screen.findByRole('button', { name: 'Collapse sidebar' });
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');

    await user.click(collapseBtn);
    const expandBtn = screen.getByRole('button', { name: 'Expand sidebar' });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
  });

  it('toggles audio mute, theme, and displays authenticated profile in Topbar', async () => {
    const user = userEvent.setup();
    renderShell('/');

    const muteBtn = await screen.findByRole('button', { name: 'Mute background music' });
    await user.click(muteBtn);
    expect(screen.getByRole('button', { name: 'Unmute background music' })).toBeInTheDocument();

    expect(screen.getByText('Shell Player')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign out/i })).toBeInTheDocument();

    const themeBtn = screen.getByRole('button', { name: /Switch to (dark|light) mode/ });
    const initialLabel = themeBtn.getAttribute('aria-label');
    await user.click(themeBtn);
    expect(
      screen.getByRole('button', { name: /Switch to (dark|light) mode/ }).getAttribute('aria-label'),
    ).not.toBe(initialLabel);
  });
});
