export type ProgressBarVariant = 'accent' | 'success' | 'warning' | 'danger' | 'boss';

export interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  showPercentage?: boolean;
  variant?: ProgressBarVariant;
  size?: 'sm' | 'md';
  className?: string;
}

const FILL_CLASSES: Record<ProgressBarVariant, string> = {
  accent: 'bg-[var(--accent-primary)]',
  success: 'bg-[var(--semantic-success)]',
  warning: 'bg-[var(--semantic-warning)]',
  danger: 'bg-[var(--semantic-danger)]',
  boss: 'bg-[var(--boss-accent)]',
};

export function ProgressBar({
  value,
  max = 100,
  label,
  showPercentage = false,
  variant = 'accent',
  size = 'md',
  className = '',
}: ProgressBarProps) {
  const safeMax = max > 0 ? max : 100;
  const pct = Math.min(100, Math.max(0, Math.round((value / safeMax) * 100)));

  return (
    <div className={`w-full ${className}`}>
      {label || showPercentage ? (
        <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
          {label ? (
            <span className="font-medium text-[var(--text-secondary)]">{label}</span>
          ) : (
            <span />
          )}
          {showPercentage ? (
            <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
              {pct}%
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-label={label ?? 'Progress'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className={`w-full overflow-hidden rounded-[var(--radius-full)] bg-[var(--bg-elevated)] ${
          size === 'sm' ? 'h-1.5' : 'h-2.5'
        }`}
      >
        <div
          className={`h-full rounded-[var(--radius-full)] transition-all duration-300 ease-out ${FILL_CLASSES[variant]}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
