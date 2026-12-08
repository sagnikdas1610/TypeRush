export interface StageDefinition {
  stage: number;
  name: string;
  minLevel: number;
  maxLevel: number;
  description: string;
}

export const STAGES: readonly StageDefinition[] = [
  {
    stage: 1,
    name: 'Beginner',
    minLevel: 1,
    maxLevel: 5,
    description: 'Basic typing, common words, short sentences, and accuracy fundamentals.',
  },
  {
    stage: 2,
    name: 'Intermediate',
    minLevel: 6,
    maxLevel: 10,
    description: 'Faster pacing, longer sentences, and richer punctuation.',
  },
  {
    stage: 3,
    name: 'Advanced',
    minLevel: 11,
    maxLevel: 15,
    description: 'Complex paragraphs, numbers, symbols, and sustained precision.',
  },
  {
    stage: 4,
    name: 'Expert',
    minLevel: 16,
    maxLevel: 20,
    description: 'Technical vocabulary, dense punctuation, and speed under pressure.',
  },
  {
    stage: 5,
    name: 'AI Master',
    minLevel: 21,
    maxLevel: 25,
    description: 'Adaptive AI passages, complex vocabulary, and the Final Boss Challenge.',
  },
] as const;

export function getStageForLevel(levelNumber: number): StageDefinition {
  const clamped = Math.min(25, Math.max(1, Math.floor(levelNumber)));
  const found = STAGES.find((s) => clamped >= s.minLevel && clamped <= s.maxLevel);
  return found ?? STAGES[0]!;
}

export function getStageInfo(stageNumber: number): StageDefinition {
  const clamped = Math.min(5, Math.max(1, Math.floor(stageNumber)));
  return STAGES[clamped - 1] ?? STAGES[0]!;
}

export interface XpMilestoneInfo {
  rankLevel: number;
  currentTierFloorXp: number;
  nextTierTargetXp: number;
  xpIntoTier: number;
  xpNeededForNextTier: number;
  progressPercent: number;
}

const XP_TIER_STEP = 500;

/**
 * Computes player XP rank tier and progress towards the next rank milestone.
 * Each rank tier scales cleanly by 500 * rankLevel XP (500, 1500, 3000, ...).
 */
export function computeXpMilestone(totalXp: number): XpMilestoneInfo {
  const safeXp = Math.max(0, Math.floor(totalXp));
  let rankLevel = 1;
  let floorXp = 0;
  let tierCost = XP_TIER_STEP;

  while (safeXp >= floorXp + tierCost) {
    floorXp += tierCost;
    rankLevel += 1;
    tierCost = rankLevel * XP_TIER_STEP;
  }

  const nextTierTargetXp = floorXp + tierCost;
  const xpIntoTier = safeXp - floorXp;
  const xpNeededForNextTier = Math.max(0, nextTierTargetXp - safeXp);
  const progressPercent = Math.min(100, Math.max(0, Math.round((xpIntoTier / tierCost) * 100)));

  return {
    rankLevel,
    currentTierFloorXp: floorXp,
    nextTierTargetXp,
    xpIntoTier,
    xpNeededForNextTier,
    progressPercent,
  };
}

export function getUtcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function getYesterdayUtcDateKey(date: Date = new Date()): string {
  const yesterday = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - 1, 0, 0, 0, 0),
  );
  return yesterday.toISOString().slice(0, 10);
}

export function getNextUtcMidnightIso(date: Date = new Date()): string {
  const next = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1, 0, 0, 0, 0),
  );
  return next.toISOString();
}
