import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/app/App';
import { AiArenaPage } from '@/app/pages/AiArenaPage';
import type { AuthAdapter, AuthUserSummary } from '@/features/authentication/authContextInstance';
import type { DeviceSignals } from '@/features/device-gate/detectDevice';
import {
  DEFAULT_PLAYER_PREFERENCES,
  type AuthSessionData,
  type CompleteGameResponse,
  type GeneratedPassageResponse,
  type RecommendDifficultyResponse,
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
    uid: 'uid-ai-ui',
    email: 'ai-ui@example.com',
    displayName: 'AI Tester',
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('ai-ui-token'),
  };

  const session: AuthSessionData = {
    isNewUser: false,
    user: {
      uid: 'uid-ai-ui',
      email: 'ai-ui@example.com',
      displayName: 'AI Tester',
      photoURL: null,
      preferences: DEFAULT_PLAYER_PREFERENCES,
      createdAt: '2026-12-07T00:00:00.000Z',
      lastLoginAt: '2026-12-07T00:00:00.000Z',
    },
    progress: {
      uid: 'uid-ai-ui',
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

const REC_FIXTURE: RecommendDifficultyResponse = {
  recommendedDifficulty: 'advanced',
  recommendedLength: 'long',
  suggestedFocus: 'Technical punctuation fluency',
  rationale: 'Strong recent speed supports advanced vocabulary.',
  metricsSummary: { sessionCount: 4, avgWpm: 62, avgAccuracy: 95.5, errorRate: 0.02, passRate: 1 },
  source: 'gemini_ai',
  modelUsed: 'gemini-3.8-flash',
};

describe('Phase 08 AiArenaPage', () => {
  it('supports My Choice, AI Choice, Custom Writing, Adaptive Recommendation, and full AI typing run', async () => {
    const user = userEvent.setup();
    const recommendDifficulty = vi.fn().mockResolvedValue(REC_FIXTURE);
    const generatePassage = vi.fn(
      async (): Promise<GeneratedPassageResponse> => ({
        passageId: 'psg-test-1',
        mode: 'ai_custom',
        title: 'AI Robotics Sprint',
        topic: 'Robotics',
        difficulty: 'advanced',
        writingStyle: 'technical',
        language: 'English',
        wordCount: 1,
        passageText: 'bot!',
        modelUsed: 'gemini-3.8-flash',
        createdAtIso: '2026-12-07T12:00:00.000Z',
      }),
    );

    const startSession = vi.fn(
      async (): Promise<StartGameResponse> => ({
        sessionId: 'sess-ai-ui-1',
        mode: 'ai_custom',
        levelNumber: null,
        title: 'AI Robotics Sprint',
        isBoss: false,
        stage: null,
        stageName: null,
        passageText: 'bot!',
        passageSource: 'gemini_ai',
        requirements: { minWpm: 15, minAccuracy: 85, timeLimitSec: null },
        startedAtIso: '2026-12-07T12:00:05.000Z',
      }),
    );

    const completeSession = vi.fn(
      async (): Promise<CompleteGameResponse> => ({
        sessionId: 'sess-ai-ui-1',
        passed: true,
        failureReasons: [],
        antiCheatFlagged: false,
        metrics: {
          netWpm: 45,
          rawWpm: 45,
          accuracy: 100,
          finalMatchAccuracy: 100,
          correctChars: 4,
          incorrectChars: 0,
          correctedErrors: 0,
          totalErrors: 0,
          totalKeystrokes: 4,
          correctKeystrokes: 4,
          typedChars: 4,
          passageLength: 4,
          progressPercent: 100,
          elapsedMs: 1200,
          remainingMs: null,
        },
        xpBreakdown: { baseXp: 51, stageBossBonusXp: 0, personalBestBonusXp: 0, achievementBonusXp: 0 },
        totalXpAwarded: 51,
        unlockedNextLevel: false,
        nextLevelNumber: null,
        isNewPersonalBest: false,
        newlyUnlockedAchievements: [],
        updatedProgress: {
          uid: 'uid-ai-ui',
          totalXp: 151,
          currentLevel: 1,
          currentStage: 1,
          completedLevelsCount: 0,
          bestWpm: 45,
          avgWpm: 45,
          avgAccuracy: 100,
          totalSessions: 1,
          totalCharacters: 4,
          totalErrors: 0,
          totalPracticeTimeMs: 1200,
          currentStreak: 0,
          longestStreak: 0,
          lastDailyCompletedDate: null,
          levelStates: {},
          updatedAt: '2026-12-07T12:00:10.000Z',
        },
      }),
    );

    render(
      <AppProviders deviceSignals={WINDOWS_DESKTOP} authAdapter={createAuthAdapter()}>
        <MemoryRouter initialEntries={['/ai']}>
          <AiArenaPage
            recommendDifficulty={recommendDifficulty}
            generatePassage={generatePassage}
            startSession={startSession}
            completeSession={completeSession}
          />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(await screen.findByText('Adaptive Difficulty Coach')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Apply \(advanced • long\)/i }));

    // Switch to Custom Writing and validate short prompt
    await user.click(screen.getByRole('tab', { name: 'Custom Writing' }));
    await user.click(screen.getByRole('button', { name: 'Generate Passage' }));
    expect(
      screen.getByText('Custom writing instructions must be at least 10 characters.'),
    ).toBeInTheDocument();
    expect(generatePassage).not.toHaveBeenCalled();

    await user.type(
      screen.getByLabelText('Custom Instructions'),
      'Write a short passage about robotics engineering.',
    );
    await user.click(screen.getByRole('button', { name: 'Generate Passage' }));

    expect(await screen.findByText('AI Robotics Sprint')).toBeInTheDocument();
    expect(screen.getByText(/Gemini AI • gemini-3.8-flash/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Start Typing Challenge' }));
    const arena = await screen.findByRole('textbox', { name: 'Typing arena' });
    await user.click(arena);
    await user.keyboard('bot!');

    expect(await screen.findByText(/Level Cleared — AI Robotics Sprint/i)).toBeInTheDocument();
    expect(completeSession).toHaveBeenCalledTimes(1);
  });

  it('displays explicit error state on Gemini failure without disguising offline practice as AI', async () => {
    const user = userEvent.setup();
    const generatePassage = vi
      .fn()
      .mockRejectedValue(new Error('Gemini AI timed out after 15s. Please try again.'));

    render(
      <AppProviders deviceSignals={WINDOWS_DESKTOP} authAdapter={createAuthAdapter()}>
        <MemoryRouter initialEntries={['/ai']}>
          <AiArenaPage
            recommendDifficulty={vi.fn().mockRejectedValue(new Error('skip'))}
            generatePassage={generatePassage}
          />
        </MemoryRouter>
      </AppProviders>,
    );

    await user.click(await screen.findByRole('button', { name: 'Generate Passage' }));

    expect(await screen.findByText('Gemini Passage Generation Failed')).toBeInTheDocument();
    expect(screen.getByText('Gemini AI timed out after 15s. Please try again.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry Gemini Generation' })).toBeInTheDocument();

    // Optional offline mode must be clearly labeled Non-AI
    await user.click(screen.getByRole('button', { name: 'Use Offline Practice' }));
    await waitFor(() => {
      expect(screen.getByText(/Offline Curated Practice \(Non-AI • Unranked\)/i)).toBeInTheDocument();
    });
  });
});
