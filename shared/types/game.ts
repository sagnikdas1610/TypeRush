import type { TypingMetrics } from '../engine/types.js';
import type { UnlockedAchievementSummary } from './achievements.js';
import type { TypingSessionMode } from './dashboard.js';
import type { PlayerProgress } from './player.js';

export type LevelDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert' | 'master';
export type PassageSource = 'curated' | 'gemini_ai';

export interface LevelDefinition {
  levelNumber: number;
  stage: number;
  stageName: string;
  title: string;
  description: string;
  difficulty: LevelDifficulty;
  isBoss: boolean;
  minWpm: number;
  minAccuracy: number;
  minWords: number;
  maxWords: number;
  timeLimitSec: number | null;
  firstClearXp: number;
  replayXp: number;
  preferredPassageMode: 'curated' | 'ai_boss' | 'ai_adaptive';
}

export interface LevelWithProgress extends LevelDefinition {
  unlocked: boolean;
  completed: boolean;
  attempts: number;
  bestWpm: number;
  bestAccuracy: number;
}

export interface GameLevelsResponse {
  currentLevel: number;
  currentStage: number;
  completedLevelsCount: number;
  totalLevels: number;
  levels: LevelWithProgress[];
}

export interface StartGameResponse {
  sessionId: string;
  mode: TypingSessionMode;
  levelNumber: number | null;
  title: string;
  isBoss: boolean;
  stage: number | null;
  stageName: string | null;
  passageText: string;
  passageSource: PassageSource;
  requirements: {
    minWpm: number;
    minAccuracy: number;
    timeLimitSec: number | null;
  };
  startedAtIso: string;
}

export interface XpBreakdown {
  baseXp: number;
  stageBossBonusXp: number;
  personalBestBonusXp: number;
  achievementBonusXp: number;
}

export interface CompleteGameResponse {
  sessionId: string;
  passed: boolean;
  failureReasons: string[];
  antiCheatFlagged: boolean;
  metrics: TypingMetrics;
  xpBreakdown: XpBreakdown;
  totalXpAwarded: number;
  unlockedNextLevel: boolean;
  nextLevelNumber: number | null;
  isNewPersonalBest: boolean;
  newlyUnlockedAchievements: UnlockedAchievementSummary[];
  updatedProgress: PlayerProgress;
}
