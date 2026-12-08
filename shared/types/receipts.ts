import type { UnlockedAchievementSummary } from './achievements.js';
import type { TypingSessionMode } from './dashboard.js';

export type ReceiptVisibility = 'private' | 'public';

export interface PerformanceReceipt {
  receiptId: string;
  sessionId: string;
  playerDisplayName: string;
  visibility: ReceiptVisibility;
  publicConsentAt: string | null;
  mode: TypingSessionMode;
  levelNumber: number | null;
  stageName: string | null;
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  totalErrors: number;
  totalChars: number;
  correctChars: number;
  incorrectChars: number;
  durationMs: number;
  passed: boolean;
  xpEarned: number;
  category?: string | null;
  difficulty?: string | null;
  isPersonalBest?: boolean;
  previousBestWpm?: number | null;
  achievementId?: string | null;
  completedAt: string;
  createdAt: string;
}

export interface CreateReceiptResponse {
  receipt: PerformanceReceipt;
  alreadyExisted: boolean;
  unlockedAchievements: UnlockedAchievementSummary[];
}

export interface GetReceiptResponse {
  receipt: PerformanceReceipt;
  isOwner: boolean;
}

export interface UpdateReceiptVisibilityResponse {
  receipt: PerformanceReceipt;
}

export interface ListReceiptsResponse {
  items: PerformanceReceipt[];
}
