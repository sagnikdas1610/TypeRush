import type { RecentSessionSummary } from '@shared/index';
import { Activity, ArrowRight } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState } from '@/components/common';

interface RecentActivityCardProps {
  sessions: readonly RecentSessionSummary[];
  onOpenStatistics: () => void;
}

function formatModeLabel(session: RecentSessionSummary): string {
  switch (session.mode) {
    case 'campaign':
      return session.levelNumber ? `Level ${session.levelNumber}` : 'Campaign';
    case 'boss':
      return session.levelNumber ? `Boss Level ${session.levelNumber}` : 'Boss Challenge';
    case 'daily':
      return 'Daily Challenge';
    case 'ai_my_choice':
      return 'AI: My Choice';
    case 'ai_choice':
      return 'AI: AI Choice';
    case 'ai_custom':
      return 'AI: Custom';
    default:
      return 'Session';
  }
}

export function RecentActivityCard({ sessions, onOpenStatistics }: RecentActivityCardProps) {
  return (
    <Card className="flex flex-col">
      <CardHeader>
        <div>
          <CardTitle>Recent Activity</CardTitle>
          <CardDescription>Your latest verified typing sessions.</CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
          onClick={onOpenStatistics}
        >
          View All
        </Button>
      </CardHeader>

      <CardContent className="flex-1">
        {sessions.length === 0 ? (
          <EmptyState
            icon={<Activity className="w-5 h-5" />}
            title="No typing sessions yet"
            description="Complete Level 1 or a Daily Challenge to start tracking verified WPM, accuracy, and XP history."
          />
        ) : (
          <ul className="space-y-2.5">
            {sessions.map((session) => (
              <li
                key={session.sessionId}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/50 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {formatModeLabel(session)}
                    </span>
                    <Badge variant={session.passed ? 'success' : 'danger'} size="sm">
                      {session.passed ? 'Passed' : 'Failed'}
                    </Badge>
                  </div>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)] font-mono tabular-nums">
                    {new Date(session.completedAt).toLocaleDateString()}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-sm font-bold font-mono text-[var(--text-primary)] tabular-nums">
                    {session.netWpm} WPM • {session.accuracy.toFixed(1)}%
                  </p>
                  <p className="text-xs font-mono text-[var(--accent-primary)] tabular-nums">
                    +{session.xpAwarded} XP
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
