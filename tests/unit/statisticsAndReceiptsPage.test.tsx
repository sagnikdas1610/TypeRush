import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { AppProviders } from '@/app/App';
import { PublicReceiptPage } from '@/app/pages/PublicReceiptPage';
import { StatisticsPage } from '@/app/pages/StatisticsPage';
import type { AuthAdapter, AuthUserSummary } from '@/features/authentication/authContextInstance';
import type { DeviceSignals } from '@/features/device-gate/detectDevice';
import {
  DEFAULT_PLAYER_PREFERENCES,
  type AuthSessionData,
  type CreateReceiptResponse,
  type PerformanceReceipt,
  type StatisticsResponse,
} from '@shared/index';

beforeAll(() => {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }
});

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
    uid: 'uid-stat-ui',
    email: 'stat@example.com',
    displayName: 'Telemetry Player',
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('stat-token'),
  };

  const session: AuthSessionData = {
    isNewUser: false,
    user: {
      uid: 'uid-stat-ui',
      email: 'stat@example.com',
      displayName: 'Telemetry Player',
      photoURL: null,
      preferences: DEFAULT_PLAYER_PREFERENCES,
      createdAt: '2026-12-07T00:00:00.000Z',
      lastLoginAt: '2026-12-07T00:00:00.000Z',
    },
    progress: {
      uid: 'uid-stat-ui',
      totalXp: 400,
      currentLevel: 2,
      currentStage: 1,
      completedLevelsCount: 1,
      bestWpm: 68,
      avgWpm: 62,
      avgAccuracy: 97,
      totalSessions: 2,
      totalCharacters: 400,
      totalErrors: 5,
      totalPracticeTimeMs: 45000,
      currentStreak: 2,
      longestStreak: 3,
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

const STATS_FIXTURE: StatisticsResponse = {
  range: '30d',
  mode: 'all',
  summary: {
    totalSessions: 2,
    passedSessions: 2,
    passRate: 100,
    bestWpm: 68,
    avgWpm: 62,
    avgAccuracy: 97,
    totalErrors: 5,
    totalCharacters: 400,
    totalPracticeTimeMs: 45000,
    totalXp: 400,
    currentStreak: 2,
    longestStreak: 3,
  },
  timeSeries: [
    {
      dateKey: '2026-12-06',
      avgWpm: 56,
      bestWpm: 56,
      avgAccuracy: 96,
      sessions: 1,
      passedSessions: 1,
    },
    {
      dateKey: '2026-12-07',
      avgWpm: 68,
      bestWpm: 68,
      avgAccuracy: 98,
      sessions: 1,
      passedSessions: 1,
    },
  ],
  dailyActivityHeatmap: Array.from({ length: 28 }, (_, idx) => ({
    dateKey: `2026-12-${String((idx % 28) + 1).padStart(2, '0')}`,
    sessions: idx === 27 ? 1 : 0,
    intensity: idx === 27 ? 1 : 0,
  })),
  stageBreakdown: [
    { stage: 1, stageName: 'Beginner', completedLevels: 1, totalLevels: 5, avgWpm: 62, avgAccuracy: 97, sessions: 2 },
    { stage: 2, stageName: 'Intermediate', completedLevels: 0, totalLevels: 5, avgWpm: 0, avgAccuracy: 0, sessions: 0 },
    { stage: 3, stageName: 'Advanced', completedLevels: 0, totalLevels: 5, avgWpm: 0, avgAccuracy: 0, sessions: 0 },
    { stage: 4, stageName: 'Expert', completedLevels: 0, totalLevels: 5, avgWpm: 0, avgAccuracy: 0, sessions: 0 },
    { stage: 5, stageName: 'AI Master', completedLevels: 0, totalLevels: 5, avgWpm: 0, avgAccuracy: 0, sessions: 0 },
  ],
  modeBreakdown: [
    { mode: 'campaign', sessions: 2, avgWpm: 62, avgAccuracy: 97, passRate: 100 },
  ],
  recentSessions: [
    {
      sessionId: 'sess-ui-stat-1',
      mode: 'campaign',
      levelNumber: 1,
      netWpm: 68,
      rawWpm: 70,
      accuracy: 98,
      passed: true,
      xpAwarded: 150,
      completedAt: '2026-12-07T10:00:00.000Z',
    },
  ],
};

const PRIVATE_RECEIPT: PerformanceReceipt = {
  receiptId: 'tr_ui_123',
  sessionId: 'sess-ui-stat-1',
  playerDisplayName: 'Telemetry Player',
  visibility: 'private',
  publicConsentAt: null,
  mode: 'campaign',
  levelNumber: 1,
  stageName: 'Beginner',
  netWpm: 68,
  rawWpm: 70,
  accuracy: 98,
  totalErrors: 1,
  totalChars: 200,
  correctChars: 199,
  incorrectChars: 1,
  durationMs: 25000,
  passed: true,
  xpEarned: 150,
  completedAt: '2026-12-07T10:00:00.000Z',
  createdAt: '2026-12-07T10:05:00.000Z',
};

describe('StatisticsPage & PublicReceiptPage', () => {
  it('renders statistics telemetry, switches range filters, generates a private receipt, and gates public sharing behind consent', async () => {
    const user = userEvent.setup();
    const loadStatistics = vi.fn().mockResolvedValue(STATS_FIXTURE);
    const loadReceipts = vi.fn().mockResolvedValue({ items: [] });
    const generateReceipt = vi.fn(
      async (): Promise<CreateReceiptResponse> => ({
        receipt: PRIVATE_RECEIPT,
        alreadyExisted: false,
        unlockedAchievements: [
          {
            achievementId: 'receipt_sharer',
            title: 'Certified Proof',
            category: 'social',
            xpAwarded: 100,
            unlockedAt: '2026-12-07T10:05:00.000Z',
          },
        ],
      }),
    );
    const setReceiptVisibility = vi.fn(async () => ({
      receipt: {
        ...PRIVATE_RECEIPT,
        visibility: 'public' as const,
        publicConsentAt: '2026-12-07T10:06:00.000Z',
      },
    }));

    render(
      <AppProviders authAdapter={createAuthAdapter()} deviceSignals={WINDOWS_DESKTOP}>
        <MemoryRouter>
          <StatisticsPage
            loadStatistics={loadStatistics}
            loadReceipts={loadReceipts}
            generateReceipt={generateReceipt}
            setReceiptVisibility={setReceiptVisibility}
          />
        </MemoryRouter>
      </AppProviders>,
    );

    expect(
      await screen.findByText(/Performance Telemetry & Verified Receipts/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Last 7 Days/i)).toBeInTheDocument();

    // Switch range filter
    await user.click(screen.getByRole('button', { name: 'Last 7 Days' }));
    await waitFor(() => {
      expect(loadStatistics).toHaveBeenCalledWith('7d', 'all');
    });

    // Generate receipt
    await user.click(screen.getByRole('button', { name: /Generate Receipt/i }));
    expect(
      await screen.findByRole('heading', { name: 'Verified Performance Receipt' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Private by Default')).toBeInTheDocument();

    const publishBtn = screen.getByRole('button', { name: /Publish Public Receipt/i });
    expect(publishBtn).toBeDisabled();

    // Check explicit consent checkbox then publish
    await user.click(screen.getByRole('checkbox'));
    expect(publishBtn).toBeEnabled();
    await user.click(publishBtn);

    await waitFor(() => {
      expect(setReceiptVisibility).toHaveBeenCalledWith('tr_ui_123', 'public', true);
    });
    expect(await screen.findByRole('link', { name: /Share on WhatsApp/i })).toBeInTheDocument();
  });

  it('renders public receipt anonymously and displays private/not-found fallback on error', async () => {
    const publicLoad = vi.fn().mockResolvedValue({
      receipt: {
        ...PRIVATE_RECEIPT,
        visibility: 'public',
        publicConsentAt: '2026-12-07T10:06:00.000Z',
      },
      isOwner: false,
    });

    render(
      <AppProviders authAdapter={createAuthAdapter()} deviceSignals={WINDOWS_DESKTOP}>
        <MemoryRouter initialEntries={['/receipt/tr_ui_123']}>
          <Routes>
            <Route
              path="/receipt/:receiptId"
              element={<PublicReceiptPage loadReceipt={publicLoad} />}
            />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    );

    expect(await screen.findByText('Telemetry Player')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Share on WhatsApp/i })).toBeInTheDocument();

    const missingLoad = vi.fn().mockRejectedValue(new Error('404'));
    render(
      <AppProviders authAdapter={createAuthAdapter()} deviceSignals={WINDOWS_DESKTOP}>
        <MemoryRouter initialEntries={['/receipt/tr_missing']}>
          <Routes>
            <Route
              path="/receipt/:receiptId"
              element={<PublicReceiptPage loadReceipt={missingLoad} />}
            />
          </Routes>
        </MemoryRouter>
      </AppProviders>,
    );

    expect(
      await screen.findByText(/Receipt Unavailable or Private/i),
    ).toBeInTheDocument();
  });
});
