import type { XpMilestoneInfo } from '../constants/stages.js';

export type AchievementCategory =
  | 'progression'
  | 'boss'
  | 'speed'
  | 'accuracy'
  | 'ai'
  | 'streak'
  | 'social';

export interface AchievementDefinition {
  achievementId: string;
  title: string;
  description: string;
  category: AchievementCategory;
  xpReward: number;
  targetValue: number;
  unit: string;
}

export interface UnlockedAchievementSummary {
  achievementId: string;
  title: string;
  category: AchievementCategory;
  xpAwarded: number;
  unlockedAt: string;
}

export interface AchievementWithStatus extends AchievementDefinition {
  unlocked: boolean;
  unlockedAt: string | null;
  currentValue: number;
  progressPercent: number;
}

export interface AchievementsResponse {
  unlockedCount: number;
  totalCount: number;
  totalAchievementXp: number;
  totalXp: number;
  xpMilestone: XpMilestoneInfo;
  items: AchievementWithStatus[];
}
