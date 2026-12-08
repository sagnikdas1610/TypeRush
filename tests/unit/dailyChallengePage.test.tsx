import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/app/App';
import { DailyChallengePage } from '@/app/pages/DailyChallengePage';
import { PlayLevelPage } from '@/app/pages/PlayLevelPage';
import type { AuthAdapter, AuthUserSummary } from '@/features/authentication/authContextInstance';
import type { DeviceSignals } from '@/features/device-gate/detectDevice';
import { audioManager } from '@/services/audio/AudioManager';
import {
  DEFAULT_PLAYER_PREFERENCES,
  type AuthSessionData,
  type CompleteDailyResponse,
  type CompleteGameResponse,
  type DailyChallengeTodayResponse,
  type PlayerProgress,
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

function makeProgressFixture(overrides: Partial<PlayerProgress> = {}): PlayerProgress {
  return {
    uid: 'uid-daily-ui',
    totalXp: 500,
    currentLevel: 5,
    currentStage: 1,
    completedLevelsCount: 4,
    bestWpm: 62,
    avgWpm: 55,
    avgAccuracy: 95,
    totalSessions: 4,
    totalCharacters: 800,
    totalErrors: 10,
    totalPracticeTimeMs: 60000,
    currentStreak: 2,
    longestStreak: 4,
    lastDailyCompletedDate: '2026-12-06',
    levelStates: {},
    updatedAt: '2026-12-07T00:00:00.000Z',
    ...overrides,
  };
}

function createAuthAdapter(): AuthAdapter {
  const userSummary: AuthUserSummary = {
    uid: 'uid-daily-ui',
    email: 'daily@example.com',
    displayName: 'Daily Challenger',
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('daily-token'),
  };

  const session: AuthSessionData = {
    isNewUser: false,
    user: {
      uid: 'uid-daily-ui',
      email: 'daily@example.com',
      displayName: 'Daily Challenger',
      photoURL: null,
      preferences: DEFAULT_PLAYER_PREFERENCES,
      createdAt: '2026-12-07T00:00:00.000Z',
      lastLoginAt: '2026-12-07T00:00:00.000Z',
    },
    progress: makeProgressFixture(),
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
    formatError: (e) => (e instanceof Error ? e.message : 'Auth Error'),
  };
}

describe('DailyChallengePage & Boss Challenge Banner', () => {
  it('renders UTC daily challenge state, triggers Game Over audio on fail, resumes on Retry, and transitions to Completed Today on pass', async () => {
    const user = userEvent.setup();
    const gameOverSpy = vi.spyOn(audioManager, 'playGameOver').mockResolvedValue();
    const resumeSpy = vi.spyOn(audioManager, 'resumeAfterGameOver').mockResolvedValue();

    const todayBefore: DailyChallengeTodayResponse = {
      serverNowIso: '2026-12-07T12:00:00.000Z',
      nextResetIso: '2026-12-08T00:00:00.000Z',
      challenge: {
        dateKey: '2026-12-07',
        title: 'Orbital Telemetry Relay',
        topic: 'aerospace engineering',
        difficulty: 'intermediate',
        passageText: 'ab cd',
        wordCount: 2,
        charCount: 5,
        passageHash: 'hash-1',
        minWpm: 45,
        minAccuracy: 94,
        timeLimitSec: 90,
        xpReward: 250,
        passageSource: 'curated',
        createdAt: '2026-12-07T00:00:00.000Z',
      },
      completedToday: false,
      todayCompletion: null,
      streak: {
        current: 2,
        longest: 4,
        lastCompletedDate: '2026-12-06',
      },
      recentHistory: [
        {
          completionId: 'uid-daily-ui_2026-12-06',
          uid: 'uid-daily-ui',
          dateKey: '2026-12-06',
          sessionId: 'sess-prev',
          wpm: 58,
          accuracy: 96.5,
          elapsedMs: 32000,
          xpEarned: 300,
          streakCountAfter: 2,
          completedAt: '2026-12-06T15:00:00.000Z',
        },
      ],
    };

    const todayAfter: DailyChallengeTodayResponse = {
      ...todayBefore,
      completedToday: true,
      todayCompletion: {
        completionId: 'uid-daily-ui_2026-12-07',
        uid: 'uid-daily-ui',
        dateKey: '2026-12-07',
        sessionId: 'daily-sess-2',
        wpm: 68,
        accuracy: 100,
        elapsedMs: 12000,
        xpEarned: 425,
        streakCountAfter: 3,
        completedAt: '2026-12-07T12:02:00.000Z',
      },
      streak: {
        current: 3,
        longest: 4,
        lastCompletedDate: '2026-12-07',
      },
    };

    const loadToday = vi
      .fn<() => Promise<DailyChallengeTodayResponse>>()
      .mockResolvedValueOnce(todayBefore)
      .mockResolvedValueOnce(todayAfter);

    const startSession = vi
      .fn<() => Promise<StartGameResponse>>()
      .mockResolvedValueOnce({
        sessionId: 'daily-sess-1',
        mode: 'daily',
        levelNumber: null,
        title: 'Orbital Telemetry Relay',
        isBoss: false,
        stage: null,
        stageName: null,
        passageText: 'ab cd',
        passageSource: 'curated',
        requirements: { minWpm: 45, minAccuracy: 94, timeLimitSec: 90 },
        startedAtIso: '2026-12-07T12:00:00.000Z',
      })
      .mockResolvedValueOnce({
        sessionId: 'daily-sess-2',
        mode: 'daily',
        levelNumber: null,
        title: 'Orbital Telemetry Relay',
        isBoss: false,
        stage: null,
        stageName: null,
        passageText: 'ab cd',
        passageSource: 'curated',
        requirements: { minWpm: 45, minAccuracy: 94, timeLimitSec: 90 },
        startedAtIso: '2026-12-07T12:01:00.000Z',
      });

    const failResponse: CompleteDailyResponse = {
      sessionId: 'daily-sess-1',
      dateKey: '2026-12-07',
      passed: false,
      reasons: ['Required speed is 45 WPM (achieved 22 WPM).'],
      metrics: {
        netWpm: 22,
        rawWpm: 22,
        accuracy: 100,
        finalMatchAccuracy: 100,
        correctChars: 5,
        incorrectChars: 0,
        correctedErrors: 0,
        totalErrors: 0,
        totalKeystrokes: 5,
        correctKeystrokes: 5,
        typedChars: 5,
        passageLength: 5,
        progressPercent: 100,
        elapsedMs: 12000,
        remainingMs: 78000,
      },
      xpEarned: 0,
      streakBonusXp: 0,
      achievementBonusXp: 0,
      streakCountAfter: 2,
      longestStreakAfter: 4,
      unlockedAchievements: [],
      completion: null,
      updatedProgress: makeProgressFixture(),
      progress: {
        totalXp: 500,
        profileLevel: 1,
        currentStreak: 2,
        longestStreak: 4,
        stats: {
          bestWpm: 62,
          avgWpm: 55,
          avgAccuracy: 95,
          totalSessions: 4,
          totalCharacters: 800,
          totalPracticeTimeMs: 60000,
        },
      },
    };

    const passResponse: CompleteDailyResponse = {
      ...failResponse,
      sessionId: 'daily-sess-2',
      passed: true,
      reasons: [],
      xpEarned: 425,
      streakBonusXp: 75,
      achievementBonusXp: 100,
      streakCountAfter: 3,
      longestStreakAfter: 4,
      unlockedAchievements: [
        {
          achievementId: 'streak_3',
          title: 'Three-Day Ignition',
          category: 'streak',
          xpAwarded: 100,
          unlockedAt: '2026-12-07T12:02:00.000Z',
        },
      ],
      completion: todayAfter.todayCompletion,
      updatedProgress: makeProgressFixture({ totalXp: 925, currentStreak: 3 }),
    };

    const completeDaily = vi
      .fn<() => Promise<CompleteDailyResponse>>()
      .mockResolvedValueOnce(failResponse)
      .mockResolvedValueOnce(passResponse);

    render(
      <AppProviders authAdapter={createAuthAdapter()} deviceSignals={WINDOWS_DESKTOP}>
        <MemoryRouter>
          <DailyChallengePage
            loadToday={loadToday}
            startSession={startSession}
            completeDaily={completeDaily}
          />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(await screen.findByText('Orbital Telemetry Relay')).toBeInTheDocument();
    expect(screen.getByText('2d')).toBeInTheDocument();
    expect(screen.getByText('2026-12-06')).toBeInTheDocument();

    // Start first run and type passage to trigger failed response
    await user.click(screen.getByRole('button', { name: /Start Daily Challenge/i }));
    const surface1 = await screen.findByRole('textbox', { name: 'Typing arena' });
    await user.click(surface1);
    await user.keyboard('ab cd');

    await waitFor(() => {
      expect(screen.getByText(/Daily Challenge Failed/i)).toBeInTheDocument();
    });
    expect(gameOverSpy).toHaveBeenCalledWith('daily-sess-1');

    // Retry resumes audio & starts second session
    await user.click(screen.getByRole('button', { name: /Retry Daily Challenge/i }));
    expect(resumeSpy).toHaveBeenCalled();

    const surface2 = await screen.findByRole('textbox', { name: 'Typing arena' });
    await user.click(surface2);
    await user.keyboard('ab cd');

    await waitFor(() => {
      expect(screen.getByText(/Daily Challenge Cleared — 2026-12-07/i)).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /Back to Daily Overview/i }));
    expect(await screen.findByText(/Today's Daily Challenge Completed!/i)).toBeInTheDocument();
  });

  it('renders BossChallengeBanner on PlayLevelPage for Boss Level 5', async () => {
    const startSession = vi.fn(
      async (): Promise<StartGameResponse> => ({
        sessionId: 'boss-sess-5',
        mode: 'boss',
        levelNumber: 5,
        title: 'Stage 1 Guardian',
        isBoss: true,
        stage: 1,
        stageName: 'Beginner',
        passageText: 'boss test passage text',
        passageSource: 'gemini_ai',
        requirements: {
          minWpm: 35,
          minAccuracy: 94,
          timeLimitSec: 75,
        },
        startedAtIso: '2026-12-07T12:00:00.000Z',
      }),
    );
    const completeSession = vi.fn(async () => ({}) as CompleteGameResponse);

    render(
      <AppProviders authAdapter={createAuthAdapter()} deviceSignals={WINDOWS_DESKTOP}>
        <MemoryRouter initialEntries={['/play/5']}>
          <Routes>
            <Route
              path="/play/:levelNumber"
              element={
                <PlayLevelPage startSession={startSession} completeSession={completeSession} />
              }
            />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    );

    const banner = await screen.findByRole('region', { name: /Boss Challenge Gatekeeper/i });
    expect(banner).toBeInTheDocument();
    expect(screen.getByText(/Stage 1 Boss Encounter/i)).toBeInTheDocument();
    expect(screen.getByText(/\+250 Stage Clear Bonus XP/i)).toBeInTheDocument();
    expect(screen.getByText(/Gemini AI Boss Passage/i)).toBeInTheDocument();
  });
});
