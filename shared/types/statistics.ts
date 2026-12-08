import type { RecentSessionSummary, TypingSessionMode } from './dashboard.js';

export type StatsRange = '7d' | '30d' | '90d' | 'all';
export type StatsModeFilter = 'all' | TypingSessionMode;

export interface StatsSummary {
  totalSessions: number;
  passedSessions: number;
  passRate: number;
  bestWpm: number;
  avgWpm: number;
  avgAccuracy: number;
  totalErrors: number;
  totalCharacters: number;
  totalPracticeTimeMs: number;
  totalXp: number;
  currentStreak: number;
  longestStreak: number;
}

export interface StatsTimeSeriesPoint {
  dateKey: string;
  avgWpm: number;
  bestWpm: number;
  avgAccuracy: number;
  sessions: number;
  passedSessions: number;
}

export interface DailyActivityCell {
  dateKey: string;
  sessions: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

export interface StageBreakdownItem {
  stage: number;
  stageName: string;
  completedLevels: number;
  totalLevels: number;
  avgWpm: number;
  avgAccuracy: number;
  sessions: number;
}

export interface ModeBreakdownItem {
  mode: TypingSessionMode;
  sessions: number;
  avgWpm: number;
  avgAccuracy: number;
  passRate: number;
}

export interface StatisticsResponse {
  range: StatsRange;
  mode: StatsModeFilter;
  summary: StatsSummary;
  timeSeries: StatsTimeSeriesPoint[];
  dailyActivityHeatmap: DailyActivityCell[];
  stageBreakdown: StageBreakdownItem[];
  modeBreakdown: ModeBreakdownItem[];
  recentSessions: RecentSessionSummary[];
}
