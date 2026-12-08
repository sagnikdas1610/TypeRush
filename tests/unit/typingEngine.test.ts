import { describe, expect, it } from 'vitest';
import {
  abandonSession,
  buildCharTokens,
  buildSubmissionPayload,
  computeTypingMetrics,
  createTypingSessionState,
  evaluatePassCriteria,
  getLiveMetrics,
  handleFocusChange,
  markSubmitted,
  normalizePassageForTyping,
  processKeyInput,
  tickTimer,
} from '@shared/engine';

describe('Typing Engine & Calculations', () => {
  it('normalizes curly quotes, em-dashes, non-breaking spaces, and erratic whitespace', () => {
    const raw = '  “Hello,\u00A0world!” — it’s   clean…  ';
    expect(normalizePassageForTyping(raw)).toBe('"Hello, world!" -- it\'s clean...');
  });

  it('computes canonical WPM, Raw WPM, accuracy, errors, and progress metrics accurately', () => {
    // 25 chars = 5 words in 30,000 ms (0.5 min) => 10 WPM raw; 23 correct chars = 4.6 words => 9.2 net WPM
    const passage = 'the quick brown fox jumps';
    const typed = 'the quixk brown fox xumps'; // 2 wrong chars ('x' instead of 'c' and 'j')

    const metrics = computeTypingMetrics({
      passage,
      typedText: typed,
      elapsedMs: 30000,
      totalKeystrokes: 27,
      correctKeystrokes: 23,
      correctedErrors: 2,
      timeLimitMs: 60000,
    });

    expect(metrics.rawWpm).toBe(10);
    expect(metrics.netWpm).toBe(9.2);
    expect(metrics.correctChars).toBe(23);
    expect(metrics.incorrectChars).toBe(2);
    expect(metrics.correctedErrors).toBe(2);
    expect(metrics.totalErrors).toBe(4);
    expect(metrics.accuracy).toBe(85.2); // 23/27 = 85.185...
    expect(metrics.finalMatchAccuracy).toBe(92); // 23/25 = 92.0
    expect(metrics.progressPercent).toBe(100);
    expect(metrics.remainingMs).toBe(30000);
  });

  it('returns zero WPM and 100% accuracy when idle and applies 1s floor to prevent spikes', () => {
    const idleMetrics = computeTypingMetrics({
      passage: 'hello',
      typedText: '',
      elapsedMs: 0,
      totalKeystrokes: 0,
      correctKeystrokes: 0,
      correctedErrors: 0,
    });
    expect(idleMetrics.rawWpm).toBe(0);
    expect(idleMetrics.netWpm).toBe(0);
    expect(idleMetrics.accuracy).toBe(100);

    const floorMetrics = computeTypingMetrics({
      passage: 'hello',
      typedText: 'hello',
      elapsedMs: 200, // floored to 1000ms => 1 word / (1/60 min) = 60 WPM
      totalKeystrokes: 5,
      correctKeystrokes: 5,
      correctedErrors: 0,
    });
    expect(floorMetrics.netWpm).toBe(60);
    expect(floorMetrics.rawWpm).toBe(60);
  });

  it('ignores non-printable modifier keys and starts timer strictly on first character', () => {
    let state = createTypingSessionState({ passage: 'Hi!' });

    for (const key of ['Shift', 'Control', 'Alt', 'Meta', 'Tab', 'Enter', 'Escape', 'ArrowRight']) {
      state = processKeyInput(state, key, 1000);
    }
    expect(state.status).toBe('idle');
    expect(state.startedAtMs).toBeNull();

    state = processKeyInput(state, 'H', 2500);
    expect(state.status).toBe('running');
    expect(state.startedAtMs).toBe(2500);

    state = processKeyInput(state, 'i', 2700);
    state = processKeyInput(state, '!', 3000);
    expect(state.status).toBe('completed');
    expect(state.endedAtMs).toBe(3000);

    // Post-completion keystrokes are ignored
    const locked = processKeyInput(state, 'x', 3500);
    expect(locked.typedText).toBe('Hi!');
    expect(locked.totalKeystrokes).toBe(3);
  });

  it('validates spaces and punctuation and tracks Backspace corrections accurately', () => {
    let state = createTypingSessionState({ passage: 'a, b' });

    // Backspace at index 0 is a safe no-op
    state = processKeyInput(state, 'Backspace', 1000);
    expect(state.typedText).toBe('');

    state = processKeyInput(state, 'a', 1000);
    // Miss comma with space
    state = processKeyInput(state, ' ', 1200);
    expect(state.typedText).toBe('a ');

    const tokensBeforeFix = buildCharTokens(state.passage, state.typedText);
    expect(tokensBeforeFix[1]?.state).toBe('incorrect');
    expect(tokensBeforeFix[2]?.state).toBe('active');

    // Fix wrong char via Backspace -> increments correctedErrors
    state = processKeyInput(state, 'Backspace', 1400);
    expect(state.typedText).toBe('a');
    expect(state.correctedErrors).toBe(1);

    state = processKeyInput(state, ',', 1600);
    state = processKeyInput(state, ' ', 1800);
    state = processKeyInput(state, 'b', 2000);

    expect(state.status).toBe('completed');
    const metrics = getLiveMetrics(state, 2000);
    expect(metrics.correctChars).toBe(4);
    expect(metrics.incorrectChars).toBe(0);
    expect(metrics.correctedErrors).toBe(1);
    expect(metrics.totalErrors).toBe(1);
    expect(metrics.accuracy).toBe(80); // 4 correct keystrokes out of 5 total
  });

  it('transitions to failed_timeout when time limit expires', () => {
    let state = createTypingSessionState({ passage: 'timed test passage', timeLimitSec: 10 });
    state = processKeyInput(state, 't', 5000);
    expect(state.status).toBe('running');

    state = tickTimer(state, 14999);
    expect(state.status).toBe('running');

    state = tickTimer(state, 15000);
    expect(state.status).toBe('failed_timeout');
    expect(state.endedAtMs).toBe(15000);

    const payload = buildSubmissionPayload(state);
    expect(payload.timedOut).toBe(true);
    expect(payload.clientElapsedMs).toBe(10000);
  });

  it('tracks focus loss while running, handles abandonment, prevents double submit, and evaluates pass criteria', () => {
    let state = createTypingSessionState({ passage: 'focus' });

    // Focus change while idle does not increment focusLossCount
    state = handleFocusChange(state, false);
    expect(state.focusLossCount).toBe(0);
    state = handleFocusChange(state, true);

    state = processKeyInput(state, 'f', 1000);
    state = handleFocusChange(state, false);
    expect(state.focusLossCount).toBe(1);

    const abandoned = abandonSession(state, 2500);
    expect(abandoned.status).toBe('abandoned');

    const firstSubmit = markSubmitted(abandoned);
    expect(firstSubmit.accepted).toBe(true);
    const secondSubmit = markSubmitted(firstSubmit.nextState);
    expect(secondSubmit.accepted).toBe(false);

    const metrics = computeTypingMetrics({
      passage: 'focus',
      typedText: 'focus',
      elapsedMs: 3000,
      totalKeystrokes: 5,
      correctKeystrokes: 5,
      correctedErrors: 0,
    });
    expect(evaluatePassCriteria(metrics, { minWpm: 15, minAccuracy: 90 }).passed).toBe(true);
    expect(evaluatePassCriteria(metrics, { minWpm: 40, minAccuracy: 90 }).passed).toBe(false);
    expect(evaluatePassCriteria(metrics, { minWpm: 15, minAccuracy: 90 }, true).passed).toBe(false);
  });
});
