import { getStageForLevel, getUtcDateKey, STAGES } from '../constants/stages.js';
import type { RecentSessionSummary, TypingSessionMode } from '../types/dashboard.js';
import type { PlayerProgress } from '../types/player.js';
import type {
  DailyActivityCell,
  ModeBreakdownItem,
  StageBreakdownItem,
  StatisticsResponse,
  StatsModeFilter,
  StatsRange,
  StatsTimeSeriesPoint,
} from '../types/statistics.js';
import { roundToOneDecimal } from './calculations.js';

export interface StatisticsSessionRecord {
  sessionId: string;
  mode: TypingSessionMode;
  levelNumber: number | null;
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  totalErrors: number;
  totalChars: number;
  clientElapsedMs: number;
  passed: boolean;
  xpAwarded: number;
  completedAt: string;
}

const RANGE_DAYS: Record<Exclude<StatsRange, 'all'>, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
};

function computeCutoffMs(range: StatsRange, now: Date): number | null {
  if (range === 'all') return null;
  const days = RANGE_DAYS[range];
  const cutoff = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (days - 1), 0, 0, 0, 0),
  );
  return cutoff.getTime();
}

function toIntensity(sessions: number): 0 | 1 | 2 | 3 | 4 {
  if (sessions <= 0) return 0;
  if (sessions === 1) return 1;
  if (sessions <= 3) return 2;
  if (sessions <= 5) return 3;
  return 4;
}

export function computeStatisticsAggregation(
  sessions: readonly StatisticsSessionRecord[],
  progress: PlayerProgress,
  range: StatsRange = '30d',
  mode: StatsModeFilter = 'all',
  now: Date = new Date(),
): StatisticsResponse {
  const cutoffMs = computeCutoffMs(range, now);

  const filtered = sessions.filter((s) => {
    if (mode !== 'all' && s.mode !== mode) return false;
    if (cutoffMs !== null) {
      const completedMs = Date.parse(s.completedAt);
      if (!Number.isFinite(completedMs) || completedMs < cutoffMs) {
        return false;
      }
    }
    return true;
  });

  const sortedDesc = [...filtered].sort(
    (a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt),
  );

  const totalSessions = sortedDesc.length;
  let passedSessions = 0;
  let bestWpm = 0;
  let sumWpm = 0;
  let sumAcc = 0;
  let totalErrors = 0;
  let totalCharacters = 0;
  let totalPracticeTimeMs = 0;

  const dayMap = new Map<
    string,
    { wpmSum: number; accSum: number; bestWpm: number; sessions: number; passedSessions: number }
  >();
  const modeMap = new Map<
    TypingSessionMode,
    { wpmSum: number; accSum: number; sessions: number; passed: number }
  >();
  const stageMap = new Map<
    number,
    { wpmSum: number; accSum: number; sessions: number }
  >();

  for (const s of sortedDesc) {
    if (s.passed) passedSessions += 1;
    bestWpm = Math.max(bestWpm, s.netWpm);
    sumWpm += s.netWpm;
    sumAcc += s.accuracy;
    totalErrors += s.totalErrors;
    totalCharacters += s.totalChars;
    totalPracticeTimeMs += s.clientElapsedMs;

    const dateKey = s.completedAt.slice(0, 10);
    const dayEntry = dayMap.get(dateKey) ?? {
      wpmSum: 0,
      accSum: 0,
      bestWpm: 0,
      sessions: 0,
      passedSessions: 0,
    };
    dayEntry.wpmSum += s.netWpm;
    dayEntry.accSum += s.accuracy;
    dayEntry.bestWpm = Math.max(dayEntry.bestWpm, s.netWpm);
    dayEntry.sessions += 1;
    if (s.passed) dayEntry.passedSessions += 1;
    dayMap.set(dateKey, dayEntry);

    const modeEntry = modeMap.get(s.mode) ?? { wpmSum: 0, accSum: 0, sessions: 0, passed: 0 };
    modeEntry.wpmSum += s.netWpm;
    modeEntry.accSum += s.accuracy;
    modeEntry.sessions += 1;
    if (s.passed) modeEntry.passed += 1;
    modeMap.set(s.mode, modeEntry);

    if (s.levelNumber !== null) {
      const stageNum = getStageForLevel(s.levelNumber).stage;
      const stageEntry = stageMap.get(stageNum) ?? { wpmSum: 0, accSum: 0, sessions: 0 };
      stageEntry.wpmSum += s.netWpm;
      stageEntry.accSum += s.accuracy;
      stageEntry.sessions += 1;
      stageMap.set(stageNum, stageEntry);
    }
  }

  const timeSeries: StatsTimeSeriesPoint[] = [...dayMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, d]) => ({
      dateKey,
      avgWpm: roundToOneDecimal(d.wpmSum / d.sessions),
      bestWpm: roundToOneDecimal(d.bestWpm),
      avgAccuracy: roundToOneDecimal(d.accSum / d.sessions),
      sessions: d.sessions,
      passedSessions: d.passedSessions,
    }));

  // 28-day UTC heatmap across filtered sessions matching current mode
  const heatmapCounts = new Map<string, number>();
  for (const s of sessions) {
    if (mode !== 'all' && s.mode !== mode) continue;
    const key = s.completedAt.slice(0, 10);
    heatmapCounts.set(key, (heatmapCounts.get(key) ?? 0) + 1);
  }

  const dailyActivityHeatmap: DailyActivityCell[] = [];
  for (let offset = 27; offset >= 0; offset -= 1) {
    const dayDate = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset, 0, 0, 0, 0),
    );
    const dateKey = getUtcDateKey(dayDate);
    const count = heatmapCounts.get(dateKey) ?? 0;
    dailyActivityHeatmap.push({
      dateKey,
      sessions: count,
      intensity: toIntensity(count),
    });
  }

  const stageBreakdown: StageBreakdownItem[] = STAGES.map((stageDef) => {
    let completedLevels = 0;
    for (let lvl = stageDef.minLevel; lvl <= stageDef.maxLevel; lvl += 1) {
      if (progress.levelStates?.[String(lvl)]?.completed) {
        completedLevels += 1;
      }
    }
    const stat = stageMap.get(stageDef.stage);
    return {
      stage: stageDef.stage,
      stageName: stageDef.name,
      completedLevels,
      totalLevels: stageDef.maxLevel - stageDef.minLevel + 1,
      avgWpm: stat && stat.sessions > 0 ? roundToOneDecimal(stat.wpmSum / stat.sessions) : 0,
      avgAccuracy: stat && stat.sessions > 0 ? roundToOneDecimal(stat.accSum / stat.sessions) : 0,
      sessions: stat?.sessions ?? 0,
    };
  });

  const modeBreakdown: ModeBreakdownItem[] = [...modeMap.entries()].map(([m, entry]) => ({
    mode: m,
    sessions: entry.sessions,
    avgWpm: roundToOneDecimal(entry.wpmSum / entry.sessions),
    avgAccuracy: roundToOneDecimal(entry.accSum / entry.sessions),
    passRate: roundToOneDecimal((entry.passed / entry.sessions) * 100),
  }));

  const recentSessions: RecentSessionSummary[] = sortedDesc.slice(0, 15).map((s) => ({
    sessionId: s.sessionId,
    mode: s.mode,
    levelNumber: s.levelNumber,
    netWpm: s.netWpm,
    rawWpm: s.rawWpm,
    accuracy: s.accuracy,
    passed: s.passed,
    xpAwarded: s.xpAwarded,
    completedAt: s.completedAt,
  }));

  return {
    range,
    mode,
    summary: {
      totalSessions,
      passedSessions,
      passRate: totalSessions > 0 ? roundToOneDecimal((passedSessions / totalSessions) * 100) : 0,
      bestWpm: roundToOneDecimal(bestWpm),
      avgWpm: totalSessions > 0 ? roundToOneDecimal(sumWpm / totalSessions) : 0,
      avgAccuracy: totalSessions > 0 ? roundToOneDecimal(sumAcc / totalSessions) : 0,
      totalErrors,
      totalCharacters,
      totalPracticeTimeMs,
      totalXp: progress.totalXp,
      currentStreak: progress.currentStreak ?? 0,
      longestStreak: progress.longestStreak ?? 0,
    },
    timeSeries,
    dailyActivityHeatmap,
    stageBreakdown,
    modeBreakdown,
    recentSessions,
  };
}
