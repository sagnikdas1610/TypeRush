import type { ReactNode } from 'react';

export type BadgeVariant = 'neutral' | 'accent' | 'success' | 'warning' | 'danger' | 'boss';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps {
  variant?: BadgeVariant;
  size?: BadgeSize;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
  accent: 'bg-[var(--accent-soft)] text-[var(--accent-primary)] border-[var(--accent-primary)]/25',
  success: 'bg-emerald-500/12 text-[var(--semantic-success)] border-emerald-500/25',
  warning: 'bg-amber-500/12 text-[var(--semantic-warning)] border-amber-500/25',
  danger: 'bg-rose-500/12 text-[var(--semantic-danger)] border-rose-500/25',
  boss: 'bg-rose-500/15 text-[var(--boss-accent)] border-[var(--boss-accent)]/30',
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-[11px] gap-1',
  md: 'px-2.5 py-1 text-xs gap-1.5',
};

export function Badge({
  variant = 'neutral',
  size = 'md',
  icon,
  className = '',
  children,
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center font-semibold rounded-[var(--radius-full)] border ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
    >
      {icon ? <span className="shrink-0 inline-flex items-center">{icon}</span> : null}
      <span>{children}</span>
    </span>
  );
}
