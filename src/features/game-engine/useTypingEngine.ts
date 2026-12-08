import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  abandonSession,
  buildCharTokens,
  buildSubmissionPayload,
  createTypingSessionState,
  getLiveMetrics,
  handleFocusChange,
  markSubmitted,
  processKeyInput,
  tickTimer,
  type TypingCharToken,
  type TypingEngineState,
  type TypingMetrics,
  type TypingSubmissionPayload,
} from '@shared/index';

export interface UseTypingEngineOptions {
  passage: string;
  timeLimitSec?: number | null;
  disabled?: boolean;
  onComplete?: (payload: TypingSubmissionPayload, metrics: TypingMetrics) => void;
}

export interface UseTypingEngineResult {
  state: TypingEngineState;
  metrics: TypingMetrics;
  tokens: TypingCharToken[];
  handleKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  setArenaFocus: (focused: boolean) => void;
  reset: (nextPassage?: string, nextTimeLimitSec?: number | null) => void;
  abandon: () => void;
}

export function useTypingEngine({
  passage,
  timeLimitSec = null,
  disabled = false,
  onComplete,
}: UseTypingEngineOptions): UseTypingEngineResult {
  const [state, setState] = useState<TypingEngineState>(() =>
    createTypingSessionState({ passage, timeLimitSec }),
  );
  const [nowMs, setNowMs] = useState<number>(() => performance.now());

  const stateRef = useRef(state);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const emitCompletionOnce = useCallback((terminalState: TypingEngineState, atMs: number) => {
    const { nextState, accepted } = markSubmitted(terminalState);
    if (!accepted) return terminalState;

    const payload = buildSubmissionPayload(nextState);
    const finalMetrics = getLiveMetrics(nextState, atMs);
    queueMicrotask(() => {
      onCompleteRef.current?.(payload, finalMetrics);
    });
    return nextState;
  }, []);

  // Tick timer every 100ms while actively typing
  useEffect(() => {
    if (state.status !== 'running') return;

    const intervalId = window.setInterval(() => {
      const currentNow = performance.now();
      setNowMs(currentNow);

      const current = stateRef.current;
      const ticked = tickTimer(current, currentNow);
      if (ticked.status === 'failed_timeout' && current.status === 'running') {
        const submittedState = emitCompletionOnce(ticked, currentNow);
        stateRef.current = submittedState;
        setState(submittedState);
      }
    }, 100);

    return () => window.clearInterval(intervalId);
  }, [state.status, emitCompletionOnce]);

  // Track browser focus / visibility changes
  useEffect(() => {
    const onBlur = () => {
      const next = handleFocusChange(stateRef.current, false);
      if (next !== stateRef.current) {
        stateRef.current = next;
        setState(next);
      }
    };

    const onFocus = () => {
      const next = handleFocusChange(stateRef.current, true);
      if (next !== stateRef.current) {
        stateRef.current = next;
        setState(next);
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        onBlur();
      }
    };

    window.addEventListener('blur', onBlur);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      if (disabled) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const isPrintable = event.key.length === 1;
      const isBackspace = event.key === 'Backspace';
      if (!isPrintable && !isBackspace) return;

      // Prevent browser scroll on Spacebar or history navigation on Backspace
      event.preventDefault();

      const currentNow = performance.now();
      setNowMs(currentNow);

      const current = stateRef.current;
      const focusedState = current.isFocused ? current : handleFocusChange(current, true);
      let nextState = processKeyInput(focusedState, event.key, currentNow);

      if (
        (nextState.status === 'completed' || nextState.status === 'failed_timeout') &&
        !nextState.submitted
      ) {
        nextState = emitCompletionOnce(nextState, currentNow);
      }

      stateRef.current = nextState;
      setState(nextState);
    },
    [disabled, emitCompletionOnce],
  );

  const setArenaFocus = useCallback((focused: boolean) => {
    const next = handleFocusChange(stateRef.current, focused);
    if (next !== stateRef.current) {
      stateRef.current = next;
      setState(next);
    }
  }, []);

  const reset = useCallback(
    (nextPassage = passage, nextTimeLimitSec = timeLimitSec) => {
      const currentNow = performance.now();
      const fresh = createTypingSessionState({
        passage: nextPassage,
        timeLimitSec: nextTimeLimitSec,
      });
      stateRef.current = fresh;
      setNowMs(currentNow);
      setState(fresh);
    },
    [passage, timeLimitSec],
  );

  const abandon = useCallback(() => {
    const currentNow = performance.now();
    const abandoned = abandonSession(stateRef.current, currentNow);
    stateRef.current = abandoned;
    setNowMs(currentNow);
    setState(abandoned);
  }, []);

  const metrics = useMemo(() => getLiveMetrics(state, nowMs), [state, nowMs]);
  const tokens = useMemo(
    () => buildCharTokens(state.passage, state.typedText),
    [state.passage, state.typedText],
  );

  return {
    state,
    metrics,
    tokens,
    handleKeyDown,
    setArenaFocus,
    reset,
    abandon,
  };
}
