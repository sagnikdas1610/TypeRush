import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/app/App';
import { LevelsPage } from '@/app/pages/LevelsPage';
import { PlayLevelPage } from '@/app/pages/PlayLevelPage';
import type { AuthAdapter, AuthUserSummary } from '@/features/authentication/authContextInstance';
import type { DeviceSignals } from '@/features/device-gate/detectDevice';
import { audioManager } from '@/services/audio/AudioManager';
import {
  DEFAULT_PLAYER_PREFERENCES,
  LEVEL_DEFINITIONS,
  type AuthSessionData,
  type CompleteGameResponse,
  type GameLevelsResponse,
  type StartGameResponse,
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
    uid: 'uid-lvl-1',
    email: 'lvl@example.com',
    displayName: 'Campaign Player',
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('lvl-token'),
  };

  const session: AuthSessionData = {
    isNewUser: false,
    user: {
      uid: 'uid-lvl-1',
      email: 'lvl@example.com',
      displayName: 'Campaign Player',
      photoURL: null,
      preferences: DEFAULT_PLAYER_PREFERENCES,
      createdAt: '2026-12-07T00:00:00.000Z',
      lastLoginAt: '2026-12-07T00:00:00.000Z',
    },
    progress: {
      uid: 'uid-lvl-1',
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

function buildLevelsFixture(): GameLevelsResponse {
  return {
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
  };
}

describe('Phase 07 LevelsPage & PlayLevelPage', () => {
  it('renders all 5 stages and 25 levels, filters by stage, and navigates to /play/1', async () => {
    const user = userEvent.setup();
    const loadLevels = vi.fn().mockResolvedValue(buildLevelsFixture());

    render(
      <AppProviders deviceSignals={WINDOWS_DESKTOP} authAdapter={createAuthAdapter()}>
        <MemoryRouter initialEntries={['/levels']}>
          <Routes>
            <Route path="/levels" element={<LevelsPage loadLevels={loadLevels} />} />
            <Route path="/play/:levelNumber" element={<h1>Playing Level 1</h1>} />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    );

    expect(await screen.findByText('Campaign Progression Map')).toBeInTheDocument();
    expect(screen.getByText('Home Row Warmup')).toBeInTheDocument();
    expect(screen.getByText('Apex AI Overlord')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play Level 1' })).toBeEnabled();
    expect(screen.getAllByRole('button', { name: 'Locked' })).toHaveLength(24);

    // Filter to Stage 5
    await user.click(screen.getByRole('button', { name: 'Stage 5: AI Master' }));
    expect(screen.queryByText('Home Row Warmup')).not.toBeInTheDocument();
    expect(screen.getByText('Apex AI Overlord')).toBeInTheDocument();

    // Back to All Stages and launch Level 1
    await user.click(screen.getByRole('button', { name: 'All Stages' }));
    await user.click(screen.getByRole('button', { name: 'Play Level 1' }));
    expect(screen.getByRole('heading', { name: 'Playing Level 1' })).toBeInTheDocument();
  });

  it('completes a level run, displays Victory modal, and triggers Game Over + Retry audio flow on fail', async () => {
    const user = userEvent.setup();
    const gameOverSpy = vi.spyOn(audioManager, 'playGameOver').mockResolvedValue(undefined);
    const resumeSpy = vi.spyOn(audioManager, 'resumeAfterGameOver').mockResolvedValue(undefined);

    let attempt = 0;
    const startSession = vi.fn(async (): Promise<StartGameResponse> => {
      attempt += 1;
      return {
        sessionId: `sess-ui-${attempt}`,
        mode: 'campaign',
        levelNumber: 1,
        title: 'Home Row Warmup',
        isBoss: false,
        stage: 1,
        stageName: 'Beginner',
        passageText: 'go!',
        passageSource: 'curated',
        requirements: { minWpm: 18, minAccuracy: 88, timeLimitSec: null },
        startedAtIso: '2026-12-07T00:00:00.000Z',
      };
    });

    const failResponse: CompleteGameResponse = {
      sessionId: 'sess-ui-1',
      passed: false,
      failureReasons: ['Net speed 10 WPM is below minimum 18 WPM.'],
      antiCheatFlagged: false,
      metrics: {
        netWpm: 10,
        rawWpm: 12,
        accuracy: 100,
        finalMatchAccuracy: 100,
        correctChars: 3,
        incorrectChars: 0,
        correctedErrors: 0,
        totalErrors: 0,
        totalKeystrokes: 3,
        correctKeystrokes: 3,
        typedChars: 3,
        passageLength: 3,
        progressPercent: 100,
        elapsedMs: 3600,
        remainingMs: null,
      },
      xpBreakdown: { baseXp: 0, stageBossBonusXp: 0, personalBestBonusXp: 0, achievementBonusXp: 0 },
      totalXpAwarded: 0,
      unlockedNextLevel: false,
      nextLevelNumber: null,
      isNewPersonalBest: false,
      newlyUnlockedAchievements: [],
      updatedProgress: {
        uid: 'uid-lvl-1',
        totalXp: 0,
        currentLevel: 1,
        currentStage: 1,
        completedLevelsCount: 0,
        bestWpm: 10,
        avgWpm: 10,
        avgAccuracy: 100,
        totalSessions: 1,
        totalCharacters: 3,
        totalErrors: 0,
        totalPracticeTimeMs: 3600,
        currentStreak: 0,
        longestStreak: 0,
        lastDailyCompletedDate: null,
        levelStates: {},
        updatedAt: '2026-12-07T00:01:00.000Z',
      },
    };

    const passResponse: CompleteGameResponse = {
      ...failResponse,
      sessionId: 'sess-ui-2',
      passed: true,
      failureReasons: [],
      metrics: { ...failResponse.metrics, netWpm: 45, rawWpm: 45 },
      xpBreakdown: { baseXp: 100, stageBossBonusXp: 0, personalBestBonusXp: 0, achievementBonusXp: 0 },
      totalXpAwarded: 100,
      unlockedNextLevel: true,
      nextLevelNumber: 2,
      updatedProgress: {
        ...failResponse.updatedProgress,
        totalXp: 100,
        currentLevel: 2,
        completedLevelsCount: 1,
      },
    };

    const completeSession = vi
      .fn()
      .mockResolvedValueOnce(failResponse)
      .mockResolvedValueOnce(passResponse);

    render(
      <AppProviders deviceSignals={WINDOWS_DESKTOP} authAdapter={createAuthAdapter()}>
        <MemoryRouter initialEntries={['/play/1']}>
          <Routes>
            <Route
              path="/play/:levelNumber"
              element={
                <PlayLevelPage startSession={startSession} completeSession={completeSession} />
              }
            />
            <Route path="/levels" element={<h1>Campaign Route</h1>} />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    );

    const arena1 = await screen.findByRole('textbox', { name: 'Typing arena' });
    await user.click(arena1);
    await user.keyboard('go!');

    expect(
      await screen.findByText(/Challenge Failed — Home Row Warmup/i),
    ).toBeInTheDocument();
    expect(gameOverSpy).toHaveBeenCalledWith('sess-ui-1');

    // Retry invokes resumeAfterGameOver and starts a fresh session
    await user.click(screen.getByRole('button', { name: 'Retry Level' }));
    await waitFor(() => {
      expect(resumeSpy).toHaveBeenCalled();
      expect(startSession).toHaveBeenCalledTimes(2);
    });

    const arena2 = await screen.findByRole('textbox', { name: 'Typing arena' });
    await user.click(arena2);
    await user.keyboard('go!');

    expect(
      await screen.findByText(/Level Cleared — Home Row Warmup/i),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Level 2 Unlocked!').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: 'Play Level 2' })).toBeInTheDocument();

    gameOverSpy.mockRestore();
    resumeSpy.mockRestore();
  });
});
