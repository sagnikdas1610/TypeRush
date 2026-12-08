import type { TypingMetrics } from '../engine/types.js';
import type { UnlockedAchievementSummary } from './achievements.js';
import type { PassageSource } from './game.js';
import type { PlayerProgress } from './player.js';

export interface DailyProgressStatsSummary {
  bestWpm: number;
  avgWpm: number;
  avgAccuracy: number;
  totalSessions: number;
  totalCharacters: number;
  totalPracticeTimeMs: number;
}

export interface DailyChallengeDefinition {
  dateKey: string;
  title: string;
  topic: string;
  difficulty: 'intermediate' | 'hard';
  passageText: string;
  wordCount: number;
  charCount: number;
  passageHash: string;
  minWpm: number;
  minAccuracy: number;
  timeLimitSec: number;
  xpReward: number;
  passageSource: PassageSource;
  createdAt: string;
}

export interface DailyCompletionRecord {
  completionId: string;
  uid: string;
  dateKey: string;
  sessionId: string;
  wpm: number;
  accuracy: number;
  elapsedMs: number;
  xpEarned: number;
  streakCountAfter: number;
  completedAt: string;
}

export interface DailyChallengeTodayResponse {
  serverNowIso: string;
  nextResetIso: string;
  challenge: DailyChallengeDefinition;
  completedToday: boolean;
  todayCompletion: DailyCompletionRecord | null;
  streak: {
    current: number;
    longest: number;
    lastCompletedDate: string | null;
  };
  recentHistory: DailyCompletionRecord[];
}

export interface CompleteDailyResponse {
  sessionId: string;
  dateKey: string;
  passed: boolean;
  reasons: string[];
  metrics: TypingMetrics;
  xpEarned: number;
  streakBonusXp: number;
  achievementBonusXp: number;
  streakCountAfter: number;
  longestStreakAfter: number;
  unlockedAchievements: UnlockedAchievementSummary[];
  completion: DailyCompletionRecord | null;
  updatedProgress: PlayerProgress;
  progress: {
    totalXp: number;
    profileLevel: number;
    currentStreak: number;
    longestStreak: number;
    stats: DailyProgressStatsSummary;
  };
}
