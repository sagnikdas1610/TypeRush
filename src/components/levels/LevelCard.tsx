import type { LevelWithProgress } from '@shared/index';
import { CheckCircle2, Clock, Lock, Play, RotateCcw, Shield } from 'lucide-react';
import { Badge, Button, Card } from '@/components/common';

interface LevelCardProps {
  level: LevelWithProgress;
  onPlay: (levelNumber: number) => void;
}

export function LevelCard({ level, onPlay }: LevelCardProps) {
  const locked = !level.unlocked;

  return (
    <Card
      padding="md"
      interactive={!locked}
      className={`flex flex-col justify-between ${
        locked
          ? 'opacity-70 bg-[var(--bg-elevated)]/40'
          : level.isBoss
            ? 'border-[var(--boss-accent)]/40'
            : ''
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] font-mono text-xs font-bold ${
                level.isBoss
                  ? 'bg-rose-500/15 text-[var(--boss-accent)]'
                  : level.completed
                    ? 'bg-emerald-500/15 text-[var(--semantic-success)]'
                    : level.unlocked
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
              }`}
            >
              {level.levelNumber}
            </span>
            {level.isBoss ? (
              <Badge variant="boss" size="sm" icon={<Shield className="w-3 h-3" />}>
                Boss
              </Badge>
            ) : (
              <Badge variant="neutral" size="sm" className="capitalize">
                {level.difficulty}
              </Badge>
            )}
          </div>

          {level.completed ? (
            <Badge variant="success" size="sm" icon={<CheckCircle2 className="w-3 h-3" />}>
              Cleared
            </Badge>
          ) : locked ? (
            <Badge variant="neutral" size="sm" icon={<Lock className="w-3 h-3" />}>
              Locked
            </Badge>
          ) : (
            <Badge variant="accent" size="sm">
              Unlocked
            </Badge>
          )}
        </div>

        <h3 className="mt-3 text-sm font-bold text-[var(--text-primary)]">{level.title}</h3>
        <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
          {level.description}
        </p>
      </div>

      <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-mono text-[var(--text-secondary)] tabular-nums">
          <span>
            Pass: {level.minWpm}+ WPM • {level.minAccuracy}%
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
            <Clock className="w-3 h-3" aria-hidden="true" />
            {level.timeLimitSec ? `${level.timeLimitSec}s` : 'No limit'}
          </span>
        </div>

        {level.completed ? (
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
            <span>Best: {level.bestWpm} WPM</span>
            <span>{level.bestAccuracy.toFixed(1)}% Acc</span>
          </div>
        ) : (
          <div className="text-[11px] font-mono text-[var(--accent-primary)] tabular-nums">
            Reward: +{level.firstClearXp} XP
            {level.isBoss ? ` (+${250 * level.stage} Stage Bonus)` : ''}
          </div>
        )}

        <Button
          variant={level.isBoss && !locked ? 'boss' : level.completed ? 'secondary' : 'primary'}
          size="sm"
          className="w-full"
          disabled={locked}
          leftIcon={
            locked ? (
              <Lock className="w-3.5 h-3.5" />
            ) : level.completed ? (
              <RotateCcw className="w-3.5 h-3.5" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )
          }
          onClick={() => onPlay(level.levelNumber)}
        >
          {locked
            ? `Locked`
            : level.completed
              ? `Replay Level ${level.levelNumber}`
              : `Play Level ${level.levelNumber}`}
        </Button>
      </div>
    </Card>
  );
}
