import { useRef } from 'react';
import type { TypingMetrics, TypingSubmissionPayload } from '@shared/index';
import { EyeOff, RotateCcw, Shield } from 'lucide-react';
import { Badge, Button, Card, ProgressBar } from '@/components/common';
import { useTypingEngine } from '@/features/game-engine/useTypingEngine';
import { LiveMetricsHUD } from './LiveMetricsHUD';

export interface TypingArenaProps {
  title: string;
  passage: string;
  timeLimitSec?: number | null;
  minWpm?: number;
  minAccuracy?: number;
  variant?: 'standard' | 'boss';
  disabled?: boolean;
  onComplete?: (payload: TypingSubmissionPayload, metrics: TypingMetrics) => void;
  onRestart?: () => void;
}

export function TypingArena({
  title,
  passage,
  timeLimitSec = null,
  minWpm,
  minAccuracy,
  variant = 'standard',
  disabled = false,
  onComplete,
  onRestart,
}: TypingArenaProps) {
  const inputSurfaceRef = useRef<HTMLDivElement | null>(null);

  const { state, metrics, tokens, handleKeyDown, setArenaFocus, reset } = useTypingEngine({
    passage,
    timeLimitSec,
    disabled,
    onComplete,
  });

  const focusArena = () => {
    inputSurfaceRef.current?.focus();
    setArenaFocus(true);
  };

  const handleRestartClick = () => {
    reset();
    onRestart?.();
    inputSurfaceRef.current?.focus();
  };

  const showFocusWarning = state.status === 'running' && !state.isFocused;

  return (
    <div className="space-y-4">
      <LiveMetricsHUD
        metrics={metrics}
        minWpm={minWpm}
        minAccuracy={minAccuracy}
        variant={variant}
      />

      <Card
        className={
          variant === 'boss' ? 'border-[var(--boss-accent)]/40' : undefined
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5 min-w-0">
            {variant === 'boss' ? (
              <Badge variant="boss" icon={<Shield className="w-3.5 h-3.5" />}>
                Boss Challenge
              </Badge>
            ) : null}
            <h2 className="text-base font-semibold text-[var(--text-primary)] truncate">
              {title}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
              {metrics.progressPercent.toFixed(0)}% complete
            </span>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
              onClick={handleRestartClick}
              disabled={disabled}
            >
              Restart
            </Button>
          </div>
        </div>

        <div className="mt-4">
          <ProgressBar
            value={metrics.progressPercent}
            variant={variant === 'boss' ? 'boss' : 'accent'}
            size="sm"
          />
        </div>

        <div
          ref={inputSurfaceRef}
          role="textbox"
          aria-label="Typing arena"
          aria-multiline="true"
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onFocus={() => setArenaFocus(true)}
          onBlur={() => setArenaFocus(false)}
          onClick={focusArena}
          onPaste={(e) => e.preventDefault()}
          onDrop={(e) => e.preventDefault()}
          onCut={(e) => e.preventDefault()}
          className="relative mt-5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-6 font-mono text-[22px] leading-[38px] tracking-normal select-none cursor-text focus:border-[var(--accent-primary)] focus:outline-none"
        >
          <p className="whitespace-pre-wrap break-words">
            {tokens.map((token) => {
              let className = 'text-[var(--text-muted)]';
              if (token.state === 'correct') {
                className = 'text-[var(--semantic-success)]';
              } else if (token.state === 'incorrect') {
                className =
                  'text-[var(--semantic-danger)] bg-rose-500/18 underline decoration-[var(--semantic-danger)] decoration-2 rounded-[2px]';
              } else if (token.state === 'active') {
                className =
                  'border-l-2 border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)]';
              }

              return (
                <span key={token.index} data-char-state={token.state} className={className}>
                  {token.expected}
                </span>
              );
            })}
          </p>

          {showFocusWarning ? (
            <div
              role="status"
              className="mt-4 flex items-center justify-between gap-3 rounded-[var(--radius-sm)] border border-[var(--semantic-warning)]/40 bg-amber-500/12 px-3.5 py-2 text-xs font-sans text-[var(--text-primary)]"
            >
              <div className="flex items-center gap-2">
                <EyeOff className="w-4 h-4 text-[var(--semantic-warning)]" aria-hidden="true" />
                <span>Focus lost — click the typing box to continue typing.</span>
              </div>
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                Blurs: {state.focusLossCount}
              </span>
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span>
            {state.status === 'idle'
              ? 'Click the passage box and start typing to begin the timer.'
              : state.status === 'running'
                ? 'Timer active. Use Backspace to fix mistakes.'
                : state.status === 'completed'
                  ? 'Passage completed.'
                  : state.status === 'failed_timeout'
                    ? 'Time limit expired.'
                    : 'Session abandoned.'}
          </span>
          <span>Paste disabled • Real-time validation</span>
        </div>
      </Card>
    </div>
  );
}
