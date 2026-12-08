import type { AchievementDefinition } from '../types/achievements.js';
import type { TypingSessionMode } from '../types/dashboard.js';
import type { PlayerProgress } from '../types/player.js';

export const ACHIEVEMENT_DEFINITIONS: readonly AchievementDefinition[] = [
  {
    achievementId: 'first_blood',
    title: 'First Keystroke',
    description: 'Complete Level 1 to begin your TypeRush campaign.',
    category: 'progression',
    xpReward: 100,
    targetValue: 1,
    unit: 'level',
  },
  {
    achievementId: 'stage_1_clear',
    title: 'Beginner Graduate',
    description: 'Defeat the Stage 1 Boss at Level 5.',
    category: 'boss',
    xpReward: 200,
    targetValue: 5,
    unit: 'level',
  },
  {
    achievementId: 'stage_2_clear',
    title: 'Intermediate Victor',
    description: 'Defeat the Stage 2 Boss at Level 10.',
    category: 'boss',
    xpReward: 300,
    targetValue: 10,
    unit: 'level',
  },
  {
    achievementId: 'stage_3_clear',
    title: 'Advanced Challenger',
    description: 'Defeat the Stage 3 Boss at Level 15.',
    category: 'boss',
    xpReward: 450,
    targetValue: 15,
    unit: 'level',
  },
  {
    achievementId: 'stage_4_clear',
    title: 'Expert Tactician',
    description: 'Defeat the Stage 4 Boss at Level 20.',
    category: 'boss',
    xpReward: 650,
    targetValue: 20,
    unit: 'level',
  },
  {
    achievementId: 'stage_5_clear',
    title: 'TypeRush Sovereign',
    description: 'Conquer the Final Boss at Level 25.',
    category: 'boss',
    xpReward: 1000,
    targetValue: 25,
    unit: 'level',
  },
  {
    achievementId: 'speed_40',
    title: 'Breaking 40',
    description: 'Achieve 40+ Net WPM in any passed typing session.',
    category: 'speed',
    xpReward: 100,
    targetValue: 40,
    unit: 'WPM',
  },
  {
    achievementId: 'speed_60',
    title: 'Velocity 60',
    description: 'Achieve 60+ Net WPM in any passed typing session.',
    category: 'speed',
    xpReward: 200,
    targetValue: 60,
    unit: 'WPM',
  },
  {
    achievementId: 'speed_80',
    title: 'Rapid Fire 80',
    description: 'Achieve 80+ Net WPM in any passed typing session.',
    category: 'speed',
    xpReward: 350,
    targetValue: 80,
    unit: 'WPM',
  },
  {
    achievementId: 'speed_100',
    title: 'Triple Digit Club',
    description: 'Achieve 100+ Net WPM in any passed typing session.',
    category: 'speed',
    xpReward: 600,
    targetValue: 100,
    unit: 'WPM',
  },
  {
    achievementId: 'perfectionist',
    title: 'Zero Flaws',
    description: 'Finish a 30+ word passage with 100.0% accuracy and 0 total errors.',
    category: 'accuracy',
    xpReward: 300,
    targetValue: 1,
    unit: 'run',
  },
  {
    achievementId: 'sharp_98',
    title: 'Surgical Precision',
    description: 'Record 98.0%+ accuracy across 5 completed sessions.',
    category: 'accuracy',
    xpReward: 250,
    targetValue: 5,
    unit: 'runs',
  },
  {
    achievementId: 'ai_explorer',
    title: 'Prompt Explorer',
    description: 'Complete your first Gemini AI typing session.',
    category: 'ai',
    xpReward: 150,
    targetValue: 1,
    unit: 'runs',
  },
  {
    achievementId: 'ai_architect',
    title: 'Custom Crafter',
    description: 'Complete 5 Custom Writing Gemini AI sessions.',
    category: 'ai',
    xpReward: 300,
    targetValue: 5,
    unit: 'runs',
  },
  {
    achievementId: 'ai_veteran',
    title: 'AI Collaborator',
    description: 'Complete 15 Gemini AI sessions across any AI mode.',
    category: 'ai',
    xpReward: 450,
    targetValue: 15,
    unit: 'runs',
  },
  {
    achievementId: 'daily_first',
    title: 'Daily Devotee',
    description: 'Complete your first Daily Challenge.',
    category: 'streak',
    xpReward: 150,
    targetValue: 1,
    unit: 'days',
  },
  {
    achievementId: 'streak_3',
    title: 'Three-Day Spark',
    description: 'Reach a 3-day Daily Challenge streak.',
    category: 'streak',
    xpReward: 250,
    targetValue: 3,
    unit: 'days',
  },
  {
    achievementId: 'streak_7',
    title: 'Weekly Warrior',
    description: 'Reach a 7-day Daily Challenge streak.',
    category: 'streak',
    xpReward: 500,
    targetValue: 7,
    unit: 'days',
  },
  {
    achievementId: 'streak_30',
    title: 'Iron Discipline',
    description: 'Reach a 30-day Daily Challenge streak.',
    category: 'streak',
    xpReward: 1000,
    targetValue: 30,
    unit: 'days',
  },
  {
    achievementId: 'receipt_sharer',
    title: 'Verified Typist',
    description: 'Generate your first verified Performance Receipt.',
    category: 'social',
    xpReward: 100,
    targetValue: 1,
    unit: 'receipt',
  },
] as const;

export interface AchievementEvalContext {
  mode: TypingSessionMode;
  levelNumber: number | null;
  passed: boolean;
  netWpm: number;
  accuracy: number;
  totalErrors: number;
  wordCount: number;
  updatedProgress: PlayerProgress;
  receiptGenerated?: boolean;
}

export function evaluateEligibleAchievements(
  ctx: AchievementEvalContext,
): AchievementDefinition[] {
  const byId = new Map(ACHIEVEMENT_DEFINITIONS.map((def) => [def.achievementId, def]));
  const eligible: AchievementDefinition[] = [];
  const add = (id: string) => {
    const def = byId.get(id);
    if (def) eligible.push(def);
  };

  if (ctx.receiptGenerated || (ctx.updatedProgress.receiptsGeneratedCount ?? 0) >= 1) {
    add('receipt_sharer');
  }

  if (!ctx.passed) {
    return eligible;
  }

  // Progression & Bosses
  if (ctx.updatedProgress.levelStates['1']?.completed || ctx.levelNumber === 1) {
    add('first_blood');
  }
  if (ctx.updatedProgress.levelStates['5']?.completed || ctx.levelNumber === 5) {
    add('stage_1_clear');
  }
  if (ctx.updatedProgress.levelStates['10']?.completed || ctx.levelNumber === 10) {
    add('stage_2_clear');
  }
  if (ctx.updatedProgress.levelStates['15']?.completed || ctx.levelNumber === 15) {
    add('stage_3_clear');
  }
  if (ctx.updatedProgress.levelStates['20']?.completed || ctx.levelNumber === 20) {
    add('stage_4_clear');
  }
  if (ctx.updatedProgress.levelStates['25']?.completed || ctx.levelNumber === 25) {
    add('stage_5_clear');
  }

  // Speed
  if (ctx.netWpm >= 40) add('speed_40');
  if (ctx.netWpm >= 60) add('speed_60');
  if (ctx.netWpm >= 80) add('speed_80');
  if (ctx.netWpm >= 100) add('speed_100');

  // Accuracy
  if (ctx.accuracy >= 100 && ctx.totalErrors === 0 && ctx.wordCount >= 30) {
    add('perfectionist');
  }
  if ((ctx.updatedProgress.highAccuracySessionsCount ?? 0) >= 5) {
    add('sharp_98');
  }

  // AI Mastery
  const aiCount = ctx.updatedProgress.aiSessionsCompleted ?? 0;
  const customAiCount = ctx.updatedProgress.customAiSessionsCompleted ?? 0;
  if (aiCount >= 1) add('ai_explorer');
  if (customAiCount >= 5) add('ai_architect');
  if (aiCount >= 15) add('ai_veteran');

  // Streaks & Daily
  const longestStreak = ctx.updatedProgress.longestStreak ?? 0;
  if (ctx.mode === 'daily' || longestStreak >= 1 || ctx.updatedProgress.lastDailyCompletedDate !== null) {
    add('daily_first');
  }
  if (longestStreak >= 3) add('streak_3');
  if (longestStreak >= 7) add('streak_7');
  if (longestStreak >= 30) add('streak_30');

  return eligible;
}

export function computeAchievementProgress(
  def: AchievementDefinition,
  progress: PlayerProgress,
  unlocked: boolean,
): { currentValue: number; progressPercent: number } {
  if (unlocked) {
    return { currentValue: def.targetValue, progressPercent: 100 };
  }

  let currentValue: number;
  switch (def.achievementId) {
    case 'first_blood':
    case 'stage_1_clear':
    case 'stage_2_clear':
    case 'stage_3_clear':
    case 'stage_4_clear':
    case 'stage_5_clear':
      currentValue = Math.min(def.targetValue, progress.completedLevelsCount);
      break;
    case 'speed_40':
    case 'speed_60':
    case 'speed_80':
    case 'speed_100':
      currentValue = Math.min(def.targetValue, Math.round(progress.bestWpm));
      break;
    case 'sharp_98':
      currentValue = Math.min(def.targetValue, progress.highAccuracySessionsCount ?? 0);
      break;
    case 'ai_explorer':
    case 'ai_veteran':
      currentValue = Math.min(def.targetValue, progress.aiSessionsCompleted ?? 0);
      break;
    case 'ai_architect':
      currentValue = Math.min(def.targetValue, progress.customAiSessionsCompleted ?? 0);
      break;
    case 'daily_first':
    case 'streak_3':
    case 'streak_7':
    case 'streak_30':
      currentValue = Math.min(def.targetValue, progress.longestStreak);
      break;
    case 'receipt_sharer':
      currentValue = Math.min(def.targetValue, progress.receiptsGeneratedCount ?? 0);
      break;
    default:
      currentValue = 0;
  }

  const progressPercent =
    def.targetValue > 0
      ? Math.min(100, Math.max(0, Math.round((currentValue / def.targetValue) * 100)))
      : 0;

  return { currentValue, progressPercent };
}
