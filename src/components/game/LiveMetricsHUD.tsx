import type { TypingMetrics } from '@shared/index';
import { AlertCircle, Clock, Gauge, Percent, Target } from 'lucide-react';
import { Card } from '@/components/common';

interface LiveMetricsHUDProps {
  metrics: TypingMetrics;
  minWpm?: number;
  minAccuracy?: number;
  variant?: 'standard' | 'boss';
}

function formatDurationMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function LiveMetricsHUD({
  metrics,
  minWpm,
  minAccuracy,
  variant = 'standard',
}: LiveMetricsHUDProps) {
  const isCountdown = metrics.remainingMs !== null;
  const displayedMs = isCountdown ? (metrics.remainingMs ?? 0) : metrics.elapsedMs;
  const lowTimeWarning = isCountdown && displayedMs > 0 && displayedMs <= 15000;

  const tiles = [
    {
      label: 'Net WPM',
      value: `${metrics.netWpm}`,
      subtext:
        minWpm !== undefined ? `Target: ${minWpm}+ WPM` : `Raw: ${metrics.rawWpm} WPM`,
      icon: Gauge,
      highlightClass:
        variant === 'boss' ? 'text-[var(--boss-accent)]' : 'text-[var(--accent-primary)]',
    },
    {
      label: 'Raw WPM',
      value: `${metrics.rawWpm}`,
      subtext: `${metrics.typedChars}/${metrics.passageLength} chars`,
      icon: Target,
      highlightClass: 'text-[var(--text-primary)]',
    },
    {
      label: 'Accuracy',
      value: `${metrics.accuracy.toFixed(1)}%`,
      subtext:
        minAccuracy !== undefined ? `Target: ${minAccuracy}%+` : `${metrics.correctChars} correct`,
      icon: Percent,
      highlightClass:
        minAccuracy !== undefined && metrics.accuracy < minAccuracy
          ? 'text-[var(--semantic-warning)]'
          : 'text-[var(--semantic-success)]',
    },
    {
      label: 'Errors',
      value: `${metrics.totalErrors}`,
      subtext: `${metrics.incorrectChars} active • ${metrics.correctedErrors} fixed`,
      icon: AlertCircle,
      highlightClass:
        metrics.totalErrors > 0 ? 'text-[var(--semantic-danger)]' : 'text-[var(--text-primary)]',
    },
    {
      label: isCountdown ? 'Time Left' : 'Elapsed',
      value: formatDurationMs(displayedMs),
      subtext: isCountdown ? 'Countdown limit' : 'Active timer',
      icon: Clock,
      highlightClass: lowTimeWarning
        ? 'text-[var(--semantic-warning)]'
        : 'text-[var(--text-primary)]',
    },
  ] as const;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {tiles.map((tile) => {
        const Icon = tile.icon;
        return (
          <Card key={tile.label} padding="sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {tile.label}
              </span>
              <Icon className="w-3.5 h-3.5 text-[var(--text-muted)]" aria-hidden="true" />
            </div>
            <p
              className={`mt-1.5 text-2xl font-bold font-mono tabular-nums leading-tight ${tile.highlightClass}`}
            >
              {tile.value}
            </p>
            <p className="mt-1 text-[11px] text-[var(--text-secondary)] truncate font-mono tabular-nums">
              {tile.subtext}
            </p>
          </Card>
        );
      })}
    </div>
  );
}
