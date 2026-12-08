import type { XpMilestoneInfo } from '../constants/stages.js';
import type { PlayerProfile, PlayerProgress } from './player.js';

export type TypingSessionMode =
  | 'campaign'
  | 'boss'
  | 'ai_my_choice'
  | 'ai_choice'
  | 'ai_custom'
  | 'daily';

export interface RecentSessionSummary {
  sessionId: string;
  mode: TypingSessionMode;
  levelNumber: number | null;
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  passed: boolean;
  xpAwarded: number;
  completedAt: string;
}

export interface RecentAchievementSummary {
  achievementId: string;
  title: string;
  xpAwarded: number;
  unlockedAt: string;
}

export interface DailyStatusSummary {
  dateKey: string;
  completedToday: boolean;
  currentStreak: number;
  longestStreak: number;
  nextResetUtcIso: string;
}

export interface DashboardProgressData {
  progress: PlayerProgress;
  currentStageName: string;
  nextLevelNumber: number;
  xpMilestone: XpMilestoneInfo;
  recentSessions: RecentSessionSummary[];
  recentAchievements: RecentAchievementSummary[];
  dailyStatus: DailyStatusSummary;
}

export interface PlayerProfileResponse {
  user: PlayerProfile;
  progress: PlayerProgress;
}
