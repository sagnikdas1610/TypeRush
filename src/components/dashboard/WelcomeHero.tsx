import { useState } from 'react';
import type { PlayerProfile, PlayerProgress, XpMilestoneInfo } from '@shared/index';
import { ArrowRight, Pencil, Sparkles } from 'lucide-react';
import { Badge, Button, Card, CardContent, ProgressBar } from '@/components/common';

interface WelcomeHeroProps {
  user: PlayerProfile;
  progress: PlayerProgress;
  currentStageName: string;
  nextLevelNumber: number;
  xpMilestone: XpMilestoneInfo;
  onContinuePlaying: () => void;
  onEditProfile: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'TR';
}

export function WelcomeHero({
  user,
  progress,
  currentStageName,
  nextLevelNumber,
  xpMilestone,
  onContinuePlaying,
  onEditProfile,
}: WelcomeHeroProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);

  return (
    <Card>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-start gap-4 min-w-0">
          {user.photoURL && !avatarFailed ? (
            <img
              src={user.photoURL}
              alt={user.displayName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="h-14 w-14 rounded-2xl object-cover border border-[var(--border-subtle)] shrink-0"
            />
          ) : (
            <div
              aria-hidden="true"
              className="h-14 w-14 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-primary)]/25 flex items-center justify-center text-lg font-bold shrink-0"
            >
              {getInitials(user.displayName)}
            </div>
          )}

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent" icon={<Sparkles className="w-3 h-3" />}>
                Stage {progress.currentStage}: {currentStageName}
              </Badge>
              <Badge variant="neutral">
                Level {progress.currentLevel} / 25
              </Badge>
              <Badge variant="neutral">Rank Tier {xpMilestone.rankLevel}</Badge>
            </div>

            <h2 className="text-2xl font-bold text-[var(--text-primary)] tracking-tight truncate">
              Welcome back, {user.displayName}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] truncate">{user.email}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="secondary"
            size="md"
            leftIcon={<Pencil className="w-4 h-4" />}
            onClick={onEditProfile}
          >
            Edit Profile
          </Button>
          <Button
            variant="primary"
            size="lg"
            rightIcon={<ArrowRight className="w-4 h-4" />}
            onClick={onContinuePlaying}
          >
            Continue Playing (Level {nextLevelNumber})
          </Button>
        </div>
      </div>

      <CardContent className="mt-6 pt-5 border-t border-[var(--border-subtle)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-xs">
          <span className="font-semibold text-[var(--text-secondary)]">
            Total XP:{' '}
            <span className="font-mono text-[var(--text-primary)] tabular-nums">
              {progress.totalXp.toLocaleString()} XP
            </span>
          </span>
          <span className="text-[var(--text-secondary)] tabular-nums font-mono">
            {xpMilestone.xpNeededForNextTier.toLocaleString()} XP to Tier {xpMilestone.rankLevel + 1}
          </span>
        </div>
        <ProgressBar
          value={xpMilestone.xpIntoTier}
          max={Math.max(1, xpMilestone.nextTierTargetXp - xpMilestone.currentTierFloorXp)}
          label={`Progress towards Tier ${xpMilestone.rankLevel + 1}`}
          showPercentage
        />
      </CardContent>
    </Card>
  );
}
