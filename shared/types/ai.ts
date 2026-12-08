import type { LevelDifficulty } from './game.js';

export type AiGenerationMode = 'ai_my_choice' | 'ai_choice' | 'ai_custom' | 'boss';
export type PassageLength = 'short' | 'medium' | 'long';
export type WritingStyle =
  | 'informative'
  | 'narrative'
  | 'technical'
  | 'conversational'
  | 'creative';

export interface GeneratedPassageResponse {
  passageId: string;
  mode: AiGenerationMode;
  title: string;
  topic: string;
  difficulty: LevelDifficulty;
  writingStyle: WritingStyle;
  language: string;
  wordCount: number;
  passageText: string;
  modelUsed: string;
  createdAtIso: string;
}

export interface AdaptiveMetricsSummary {
  sessionCount: number;
  avgWpm: number;
  avgAccuracy: number;
  errorRate: number;
  passRate: number;
}

export interface RecommendDifficultyResponse {
  recommendedDifficulty: LevelDifficulty;
  recommendedLength: PassageLength;
  suggestedFocus: string;
  rationale: string;
  metricsSummary: AdaptiveMetricsSummary;
  source: 'gemini_ai' | 'baseline_rules';
  modelUsed: string | null;
}
