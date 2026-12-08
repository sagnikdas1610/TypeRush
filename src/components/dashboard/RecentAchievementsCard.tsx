import type { RecentAchievementSummary } from '@shared/index';
import { ArrowRight, Trophy } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState } from '@/components/common';

interface RecentAchievementsCardProps {
  achievements: readonly RecentAchievementSummary[];
  onOpenAchievements: () => void;
}

export function RecentAchievementsCard({
  achievements,
  onOpenAchievements,
}: RecentAchievementsCardProps) {
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <div>
          <CardTitle>Recent Achievements</CardTitle>
          <CardDescription>Recently unlocked competitive badges.</CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          onClick={onOpenAchievements}
        >
          All Badges
        </Button>
      </CardHeader>

      <CardContent className="flex-1">
        {achievements.length === 0 ? (
          <EmptyState
            icon={<Trophy className="w-5 h-5" />}
            title="No achievements unlocked yet"
            description="Pass campaign milestones, hit speed targets, or maintain streaks to earn XP badges."
          />
        ) : (
          <ul className="space-y-2.5">
            {achievements.map((item) => (
              <li
                key={item.achievementId}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-3.5 py-2.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-8 w-8 rounded-[var(--radius-sm)] bg-amber-500/12 text-[var(--semantic-warning)] flex items-center justify-center shrink-0">
                    <Trophy className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                      {new Date(item.unlockedAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <Badge variant="accent" size="sm">
                  +{item.xpAwarded} XP
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
