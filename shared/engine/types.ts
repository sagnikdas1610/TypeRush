export type TypingEngineStatus =
  | 'idle'
  | 'running'
  | 'completed'
  | 'failed_timeout'
  | 'abandoned';

export type CharValidationState = 'correct' | 'incorrect' | 'active' | 'untyped';

export interface TypingCharToken {
  index: number;
  expected: string;
  typed: string | null;
  state: CharValidationState;
}

export interface TypingMetrics {
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  finalMatchAccuracy: number;
  correctChars: number;
  incorrectChars: number;
  correctedErrors: number;
  totalErrors: number;
  totalKeystrokes: number;
  correctKeystrokes: number;
  typedChars: number;
  passageLength: number;
  progressPercent: number;
  elapsedMs: number;
  remainingMs: number | null;
}

export interface TypingEngineConfig {
  passage: string;
  timeLimitSec?: number | null;
}

export interface TypingEngineState {
  status: TypingEngineStatus;
  passage: string;
  typedText: string;
  timeLimitMs: number | null;
  startedAtMs: number | null;
  endedAtMs: number | null;
  totalKeystrokes: number;
  correctKeystrokes: number;
  correctedErrors: number;
  focusLossCount: number;
  isFocused: boolean;
  submitted: boolean;
}

export interface TypingSubmissionPayload {
  typedText: string;
  clientElapsedMs: number;
  totalKeystrokes: number;
  correctKeystrokes: number;
  correctedErrors: number;
  focusLossCount: number;
  timedOut: boolean;
}

export interface PassCriteria {
  minWpm: number;
  minAccuracy: number;
  requireFullPassage?: boolean;
}

export interface PassEvaluationResult {
  passed: boolean;
  reasons: string[];
}
