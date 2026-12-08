import type {
  PassCriteria,
  PassEvaluationResult,
  TypingCharToken,
  TypingMetrics,
} from './types.js';

export function roundToOneDecimal(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 10) / 10;
}

/**
 * Normalizes typography characters (smart quotes, em-dashes, non-breaking spaces)
 * into standard desktop keyboard characters so typing tests remain fair and deterministic.
 */
export function normalizePassageForTyping(raw: string): string {
  return raw
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/\u2014/g, '--')
    .replace(/[\u2013\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function compareTypedToPassage(
  passage: string,
  typedText: string,
): {
  correctChars: number;
  incorrectChars: number;
  typedChars: number;
} {
  const limit = Math.min(passage.length, typedText.length);
  let correctChars = 0;

  for (let i = 0; i < limit; i += 1) {
    if (typedText[i] === passage[i]) {
      correctChars += 1;
    }
  }

  const typedChars = typedText.length;
  const incorrectChars = Math.max(0, typedChars - correctChars);

  return {
    correctChars,
    incorrectChars,
    typedChars,
  };
}

export interface ComputeMetricsInput {
  passage: string;
  typedText: string;
  elapsedMs: number;
  totalKeystrokes: number;
  correctKeystrokes: number;
  correctedErrors: number;
  timeLimitMs?: number | null;
}

export function computeTypingMetrics(input: ComputeMetricsInput): TypingMetrics {
  const {
    passage,
    typedText,
    elapsedMs,
    totalKeystrokes,
    correctKeystrokes,
    correctedErrors,
    timeLimitMs = null,
  } = input;

  const safeElapsedMs = Math.max(0, elapsedMs);
  const { correctChars, incorrectChars, typedChars } = compareTypedToPassage(passage, typedText);
  const passageLength = passage.length;
  const safeTotalKeystrokes = Math.max(0, totalKeystrokes);
  const clampedCorrectKeystrokes = Math.min(safeTotalKeystrokes, Math.max(0, correctKeystrokes));
  const safeCorrectedErrors = Math.max(0, correctedErrors);

  const isIdle = typedChars === 0 && safeElapsedMs === 0;
  const effectiveMinutes = Math.max(safeElapsedMs, 1000) / 60000;

  const rawWpm = isIdle ? 0 : roundToOneDecimal(typedChars / 5 / effectiveMinutes);
  const netWpm = isIdle ? 0 : roundToOneDecimal(correctChars / 5 / effectiveMinutes);

  const accuracy =
    safeTotalKeystrokes > 0
      ? roundToOneDecimal((clampedCorrectKeystrokes / safeTotalKeystrokes) * 100)
      : 100;

  const finalMatchAccuracy =
    passageLength > 0 ? roundToOneDecimal((correctChars / passageLength) * 100) : 100;

  const totalErrors = incorrectChars + safeCorrectedErrors;
  const progressPercent =
    passageLength > 0 ? Math.min(100, roundToOneDecimal((typedChars / passageLength) * 100)) : 0;

  const remainingMs = timeLimitMs !== null ? Math.max(0, timeLimitMs - safeElapsedMs) : null;

  return {
    netWpm,
    rawWpm,
    accuracy,
    finalMatchAccuracy,
    correctChars,
    incorrectChars,
    correctedErrors: safeCorrectedErrors,
    totalErrors,
    totalKeystrokes: safeTotalKeystrokes,
    correctKeystrokes: clampedCorrectKeystrokes,
    typedChars,
    passageLength,
    progressPercent,
    elapsedMs: safeElapsedMs,
    remainingMs,
  };
}

export function buildCharTokens(passage: string, typedText: string): TypingCharToken[] {
  const tokens: TypingCharToken[] = [];
  const activeIndex = typedText.length;

  for (let i = 0; i < passage.length; i += 1) {
    const expected = passage[i] ?? '';
    if (i < activeIndex) {
      const typed = typedText[i] ?? '';
      tokens.push({
        index: i,
        expected,
        typed,
        state: typed === expected ? 'correct' : 'incorrect',
      });
    } else if (i === activeIndex) {
      tokens.push({
        index: i,
        expected,
        typed: null,
        state: 'active',
      });
    } else {
      tokens.push({
        index: i,
        expected,
        typed: null,
        state: 'untyped',
      });
    }
  }

  return tokens;
}

export function evaluatePassCriteria(
  metrics: TypingMetrics,
  criteria: PassCriteria,
  timedOut = false,
): PassEvaluationResult {
  const reasons: string[] = [];

  if (timedOut) {
    reasons.push('Time limit expired before finishing the passage.');
  }

  if (criteria.requireFullPassage !== false && metrics.typedChars < metrics.passageLength) {
    reasons.push('Complete the entire passage to pass.');
  }

  if (metrics.netWpm < criteria.minWpm) {
    reasons.push(`Net speed ${metrics.netWpm} WPM is below minimum ${criteria.minWpm} WPM.`);
  }

  if (metrics.accuracy < criteria.minAccuracy) {
    reasons.push(
      `Accuracy ${metrics.accuracy.toFixed(1)}% is below minimum ${criteria.minAccuracy}%.`,
    );
  }

  return {
    passed: reasons.length === 0,
    reasons,
  };
}
