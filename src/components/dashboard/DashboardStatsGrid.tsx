import type { PlayerProgress } from '@shared/index';
import { Award, CheckCircle2, Flame, Gauge } from 'lucide-react';
import { Card } from '@/components/common';

interface DashboardStatsGridProps {
  progress: PlayerProgress;
}

export function DashboardStatsGrid({ progress }: DashboardStatsGridProps) {
  const hasSessions = progress.totalSessions > 0;

  const cards = [
    {
      label: 'Daily Streak',
      value: `${progress.currentStreak} ${progress.currentStreak === 1 ? 'Day' : 'Days'}`,
      subtext: `Longest: ${progress.longestStreak} ${progress.longestStreak === 1 ? 'day' : 'days'}`,
      icon: Flame,
      iconClass: 'text-[var(--semantic-warning)] bg-amber-500/12',
    },
    {
      label: 'Personal Best WPM',
      value: hasSessions ? `${progress.bestWpm} WPM` : '—',
      subtext: hasSessions ? `Avg: ${progress.avgWpm} WPM` : 'Complete a run to record',
      icon: Gauge,
      iconClass: 'text-[var(--accent-primary)] bg-[var(--accent-soft)]',
    },
    {
      label: 'Average Accuracy',
      value: hasSessions ? `${progress.avgAccuracy.toFixed(1)}%` : '—',
      subtext: hasSessions
        ? `${progress.totalCharacters.toLocaleString()} chars typed`
        : 'No verified runs yet',
      icon: Award,
      iconClass: 'text-[var(--semantic-success)] bg-emerald-500/12',
    },
    {
      label: 'Completed Challenges',
      value: `${progress.totalSessions}`,
      subtext: `${progress.completedLevelsCount} / 25 campaign levels`,
      icon: CheckCircle2,
      iconClass: 'text-[var(--accent-primary)] bg-[var(--accent-soft)]',
    },
  ] as const;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      {cards.map((stat) => {
        const Icon = stat.icon;
        return (
          <Card key={stat.label} padding="md">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-medium text-[var(--text-secondary)]">{stat.label}</p>
                <p className="mt-2 text-2xl font-bold font-mono text-[var(--text-primary)] tabular-nums">
                  {stat.value}
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)] truncate">{stat.subtext}</p>
              </div>
              <div
                className={`h-9 w-9 rounded-[var(--radius-sm)] flex items-center justify-center shrink-0 ${stat.iconClass}`}
                aria-hidden="true"
              >
                <Icon className="w-4 h-4" />
              </div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
