import type { DailyStatusSummary } from '@shared/index';
import { ArrowRight, CalendarCheck, CheckCircle2, Clock } from 'lucide-react';
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/common';

interface DailyChallengeWidgetProps {
  dailyStatus: DailyStatusSummary;
  onOpenDaily: () => void;
}

export function DailyChallengeWidget({ dailyStatus, onOpenDaily }: DailyChallengeWidgetProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-[var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent-primary)] flex items-center justify-center shrink-0">
            <CalendarCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <CardTitle>Daily Challenge</CardTitle>
            <CardDescription>
              UTC Challenge for <span className="font-mono">{dailyStatus.dateKey}</span>
            </CardDescription>
          </div>
        </div>
        {dailyStatus.completedToday ? (
          <Badge variant="success" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
            Completed Today
          </Badge>
        ) : (
          <Badge variant="warning" icon={<Clock className="w-3.5 h-3.5" />}>
            Available
          </Badge>
        )}
      </CardHeader>

      <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="text-xs text-[var(--text-secondary)] space-y-1">
          <p>
            Current streak:{' '}
            <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
              {dailyStatus.currentStreak} {dailyStatus.currentStreak === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="text-[var(--text-muted)]">
            Resets at 00:00 UTC daily. Complete one run per UTC day to grow your streak bonus.
          </p>
        </div>

        <Button
          variant={dailyStatus.completedToday ? 'secondary' : 'primary'}
          size="md"
          rightIcon={<ArrowRight className="w-4 h-4" />}
          onClick={onOpenDaily}
          className="shrink-0"
        >
          {dailyStatus.completedToday ? 'View Daily Challenge' : 'Play Daily Challenge'}
        </Button>
      </CardContent>
    </Card>
  );
}
