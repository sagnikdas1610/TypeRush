import { computeTypingMetrics, normalizePassageForTyping } from './calculations.js';
import type {
  TypingEngineConfig,
  TypingEngineState,
  TypingMetrics,
  TypingSubmissionPayload,
} from './types.js';

function isTerminalStatus(status: TypingEngineState['status']): boolean {
  return status === 'completed' || status === 'failed_timeout' || status === 'abandoned';
}

export function createTypingSessionState(config: TypingEngineConfig): TypingEngineState {
  const normalizedPassage = normalizePassageForTyping(config.passage);
  const timeLimitMs =
    typeof config.timeLimitSec === 'number' && config.timeLimitSec > 0
      ? Math.round(config.timeLimitSec * 1000)
      : null;

  return {
    status: 'idle',
    passage: normalizedPassage,
    typedText: '',
    timeLimitMs,
    startedAtMs: null,
    endedAtMs: null,
    totalKeystrokes: 0,
    correctKeystrokes: 0,
    correctedErrors: 0,
    focusLossCount: 0,
    isFocused: true,
    submitted: false,
  };
}

export function tickTimer(state: TypingEngineState, nowMs: number): TypingEngineState {
  if (state.status !== 'running' || state.startedAtMs === null || state.timeLimitMs === null) {
    return state;
  }

  if (nowMs - state.startedAtMs >= state.timeLimitMs) {
    return {
      ...state,
      status: 'failed_timeout',
      endedAtMs: state.startedAtMs + state.timeLimitMs,
    };
  }

  return state;
}

export function processKeyInput(
  state: TypingEngineState,
  key: string,
  nowMs: number,
): TypingEngineState {
  if (isTerminalStatus(state.status) || state.passage.length === 0) {
    return state;
  }

  const ticked = tickTimer(state, nowMs);
  if (isTerminalStatus(ticked.status)) {
    return ticked;
  }

  if (key === 'Backspace') {
    if (ticked.typedText.length === 0) {
      return ticked;
    }

    const removedIndex = ticked.typedText.length - 1;
    const removedChar = ticked.typedText[removedIndex];
    const expectedChar = ticked.passage[removedIndex];
    const wasIncorrect = removedChar !== expectedChar;

    return {
      ...ticked,
      typedText: ticked.typedText.slice(0, -1),
      correctedErrors: wasIncorrect ? ticked.correctedErrors + 1 : ticked.correctedErrors,
    };
  }

  // Ignore non-printable / control keys (Shift, Tab, Enter, Escape, Arrows, etc.)
  if (key.length !== 1) {
    return ticked;
  }

  const startedAtMs = ticked.startedAtMs ?? nowMs;
  const nextIndex = ticked.typedText.length;
  if (nextIndex >= ticked.passage.length) {
    return ticked;
  }

  const expectedChar = ticked.passage[nextIndex];
  const isCorrect = key === expectedChar;
  const nextTypedText = ticked.typedText + key;
  const isComplete = nextTypedText.length === ticked.passage.length;

  return {
    ...ticked,
    status: isComplete ? 'completed' : 'running',
    startedAtMs,
    endedAtMs: isComplete ? nowMs : null,
    typedText: nextTypedText,
    totalKeystrokes: ticked.totalKeystrokes + 1,
    correctKeystrokes: isCorrect ? ticked.correctKeystrokes + 1 : ticked.correctKeystrokes,
  };
}

export function handleFocusChange(
  state: TypingEngineState,
  isFocused: boolean,
): TypingEngineState {
  if (state.isFocused === isFocused) {
    return state;
  }

  const lostFocusWhileRunning = !isFocused && state.status === 'running';
  return {
    ...state,
    isFocused,
    focusLossCount: lostFocusWhileRunning ? state.focusLossCount + 1 : state.focusLossCount,
  };
}

export function abandonSession(state: TypingEngineState, nowMs: number): TypingEngineState {
  if (isTerminalStatus(state.status)) {
    return state;
  }
  return {
    ...state,
    status: 'abandoned',
    endedAtMs: state.startedAtMs !== null ? nowMs : null,
  };
}

export function markSubmitted(state: TypingEngineState): {
  nextState: TypingEngineState;
  accepted: boolean;
} {
  if (state.submitted) {
    return { nextState: state, accepted: false };
  }
  return {
    nextState: { ...state, submitted: true },
    accepted: true,
  };
}

export function getLiveMetrics(state: TypingEngineState, nowMs: number): TypingMetrics {
  const effectiveEnd = state.endedAtMs ?? nowMs;
  const elapsedMs = state.startedAtMs !== null ? Math.max(0, effectiveEnd - state.startedAtMs) : 0;

  return computeTypingMetrics({
    passage: state.passage,
    typedText: state.typedText,
    elapsedMs,
    totalKeystrokes: state.totalKeystrokes,
    correctKeystrokes: state.correctKeystrokes,
    correctedErrors: state.correctedErrors,
    timeLimitMs: state.timeLimitMs,
  });
}

export function buildSubmissionPayload(state: TypingEngineState): TypingSubmissionPayload {
  const elapsedMs =
    state.startedAtMs !== null && state.endedAtMs !== null
      ? Math.max(0, Math.round(state.endedAtMs - state.startedAtMs))
      : 0;

  return {
    typedText: state.typedText,
    clientElapsedMs: elapsedMs,
    totalKeystrokes: state.totalKeystrokes,
    correctKeystrokes: state.correctKeystrokes,
    correctedErrors: state.correctedErrors,
    focusLossCount: state.focusLossCount,
    timedOut: state.status === 'failed_timeout',
  };
}
