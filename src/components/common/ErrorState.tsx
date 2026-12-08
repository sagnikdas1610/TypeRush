import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  description: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  onRetry,
  retryLabel = 'Try Again',
  className = '',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={`rounded-[var(--radius-lg)] border border-[var(--semantic-danger)]/30 bg-[var(--bg-surface)] p-6 text-center shadow-[var(--shadow-card)] ${className}`}
    >
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-rose-500/12 text-[var(--semantic-danger)]">
        <AlertTriangle className="w-5 h-5" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-base font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1.5 text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {onRetry ? (
        <div className="mt-4">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            onClick={onRetry}
          >
            {retryLabel}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
