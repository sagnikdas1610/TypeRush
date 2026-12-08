import type { AchievementCategory, AchievementWithStatus } from '@shared/index';
import {
  CheckCircle2,
  Flame,
  Gauge,
  Lock,
  Receipt,
  Shield,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { Badge, Card, ProgressBar } from '@/components/common';

interface AchievementBadgeCardProps {
  item: AchievementWithStatus;
}

const CATEGORY_META: Record<
  AchievementCategory,
  { label: string; icon: typeof Trophy }
> = {
  progression: { label: 'Campaign', icon: Trophy },
  boss: { label: 'Boss', icon: Shield },
  speed: { label: 'Speed', icon: Gauge },
  accuracy: { label: 'Accuracy', icon: Target },
  ai: { label: 'Gemini AI', icon: Sparkles },
  streak: { label: 'Streak', icon: Flame },
  social: { label: 'Receipt', icon: Receipt },
};

export function AchievementBadgeCard({ item }: AchievementBadgeCardProps) {
  const meta = CATEGORY_META[item.category];
  const Icon = meta.icon;

  return (
    <Card
      padding="md"
      className={`flex flex-col justify-between ${
        item.unlocked
          ? 'border-[var(--accent-primary)]/40'
          : 'opacity-85 bg-[var(--bg-elevated)]/35'
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <div
              className={`h-9 w-9 rounded-[var(--radius-sm)] flex items-center justify-center shrink-0 ${
                item.unlocked
                  ? 'bg-amber-500/15 text-[var(--semantic-warning)]'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-muted)]'
              }`}
              aria-hidden="true"
            >
              <Icon className="w-4 h-4" />
            </div>
            <Badge variant={item.unlocked ? 'accent' : 'neutral'} size="sm">
              {meta.label}
            </Badge>
          </div>

          <Badge variant={item.unlocked ? 'success' : 'neutral'} size="sm">
            +{item.xpReward} XP
          </Badge>
        </div>

        <h3 className="mt-3 text-sm font-bold text-[var(--text-primary)]">{item.title}</h3>
        <p className="mt-1 text-xs text-[var(--text-secondary)] leading-relaxed">
          {item.description}
        </p>
      </div>

      <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] space-y-2">
        {item.unlocked ? (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--semantic-success)]">
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              Unlocked
            </span>
            {item.unlockedAt ? (
              <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {new Date(item.unlockedAt).toLocaleDateString()}
              </span>
            ) : null}
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-mono tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Lock className="w-3 h-3" aria-hidden="true" />
                Locked
              </span>
              <span>
                {item.currentValue} / {item.targetValue} {item.unit}
              </span>
            </div>
            <ProgressBar value={item.progressPercent} size="sm" />
          </div>
        )}
      </div>
    </Card>
  );
}
