import type { PassageSource } from '@shared/index';
import { Clock, Shield, Sparkles, Target, Trophy } from 'lucide-react';
import { Badge, Card } from '@/components/common';

export interface BossChallengeBannerProps {
  stage: number | null;
  stageName: string | null;
  levelNumber: number | null;
  title: string;
  minWpm: number;
  minAccuracy: number;
  timeLimitSec: number | null;
  passageSource: PassageSource;
}

export function BossChallengeBanner({
  stage,
  stageName,
  levelNumber,
  title,
  minWpm,
  minAccuracy,
  timeLimitSec,
  passageSource,
}: BossChallengeBannerProps) {
  const stageClearBonusXp = stage ? 250 * stage : 250;

  return (
    <Card
      padding="md"
      className="border-[var(--boss-border)] bg-[var(--boss-surface)]"
      role="region"
      aria-label="Boss Challenge Gatekeeper"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="boss" icon={<Shield className="w-3.5 h-3.5" />}>
              Stage {stage ?? '?'} Boss Encounter
            </Badge>
            <Badge variant="warning" icon={<Trophy className="w-3.5 h-3.5" />}>
              +{stageClearBonusXp} Stage Clear Bonus XP
            </Badge>
            {passageSource === 'gemini_ai' ? (
              <Badge variant="accent" icon={<Sparkles className="w-3.5 h-3.5" />}>
                Gemini AI Boss Passage
              </Badge>
            ) : null}
          </div>
          <h3 className="text-base font-bold text-[var(--text-primary)]">
            {title} {levelNumber ? `(Level ${levelNumber})` : ''}
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            Defeat the {stageName ?? 'Stage'} gatekeeper under strict timing and precision rules to
            unlock the next stage.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0">
          <div className="rounded-[var(--radius-sm)] border border-[var(--boss-border)] bg-[var(--bg-surface)] px-3 py-2">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Target</p>
            <p className="mt-0.5 flex items-center gap-1 text-sm font-mono font-bold text-[var(--text-primary)] tabular-nums">
              <Target className="w-3.5 h-3.5 text-[var(--boss-accent)]" aria-hidden="true" />
              {minWpm}+ WPM
            </p>
          </div>
          <div className="rounded-[var(--radius-sm)] border border-[var(--boss-border)] bg-[var(--bg-surface)] px-3 py-2">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
              Accuracy
            </p>
            <p className="mt-0.5 text-sm font-mono font-bold text-[var(--text-primary)] tabular-nums">
              {minAccuracy}%+
            </p>
          </div>
          <div className="rounded-[var(--radius-sm)] border border-[var(--boss-border)] bg-[var(--bg-surface)] px-3 py-2">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Clock</p>
            <p className="mt-0.5 flex items-center gap-1 text-sm font-mono font-bold text-[var(--text-primary)] tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[var(--boss-accent)]" aria-hidden="true" />
              {timeLimitSec ? `${timeLimitSec}s` : 'Open'}
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
