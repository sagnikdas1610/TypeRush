import { useCallback, useEffect, useRef, useState } from 'react';
import type { AchievementCategory, AchievementsResponse } from '@shared/index';
import { Award, Trophy } from 'lucide-react';
import { AchievementBadgeCard } from '@/components/achievements';
import { Badge, Button, Card, ErrorState, ProgressBar, SkeletonCard } from '@/components/common';
import { fetchAchievements } from '@/services/api/socialApi';

interface AchievementsPageProps {
  loadAchievements?: () => Promise<AchievementsResponse>;
}

type StatusFilter = 'all' | 'unlocked' | 'locked';

const CATEGORY_FILTERS: ReadonlyArray<{ id: AchievementCategory | 'all'; label: string }> = [
  { id: 'all', label: 'All Categories' },
  { id: 'progression', label: 'Campaign' },
  { id: 'boss', label: 'Boss' },
  { id: 'speed', label: 'Speed' },
  { id: 'accuracy', label: 'Accuracy' },
  { id: 'ai', label: 'Gemini AI' },
  { id: 'streak', label: 'Streaks' },
  { id: 'social', label: 'Receipts' },
];

export function AchievementsPage({
  loadAchievements = fetchAchievements,
}: AchievementsPageProps) {
  const [data, setData] = useState<AchievementsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<AchievementCategory | 'all'>('all');

  const loadRef = useRef(loadAchievements);
  useEffect(() => {
    loadRef.current = loadAchievements;
  }, [loadAchievements]);

  useEffect(() => {
    let active = true;
    loadRef
      .current()
      .then((res) => {
        if (!active) return;
        setData(res);
        setErrorMessage(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMessage(err instanceof Error ? err.message : 'Unable to load achievements.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const retryLoad = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await loadRef.current();
      setData(res);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load achievements.');
    } finally {
      setLoading(false);
    }
  }, []);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading achievements">
        <SkeletonCard />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </div>
    );
  }

  if (errorMessage || !data) {
    return (
      <ErrorState
        title="Achievements Unavailable"
        description={errorMessage ?? 'Unable to load achievements.'}
        onRetry={() => void retryLoad()}
      />
    );
  }

  const filtered = data.items.filter((item) => {
    if (statusFilter === 'unlocked' && !item.unlocked) return false;
    if (statusFilter === 'locked' && item.unlocked) return false;
    if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent" icon={<Trophy className="w-3.5 h-3.5" />}>
                {data.unlockedCount} / {data.totalCount} Unlocked
              </Badge>
              <Badge variant="success" icon={<Award className="w-3.5 h-3.5" />}>
                {data.totalAchievementXp.toLocaleString()} Badge XP
              </Badge>
              <Badge variant="neutral">Rank Tier {data.xpMilestone.rankLevel}</Badge>
            </div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">
              Achievements &amp; Milestones
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Every badge is awarded once and verified server-side on completion.
            </p>
          </div>

          <div className="w-full lg:w-64 shrink-0 space-y-2">
            <ProgressBar
              value={data.unlockedCount}
              max={data.totalCount}
              label="Collection Completion"
              showPercentage
            />
            <p className="text-xs font-mono text-[var(--text-muted)] tabular-nums text-right">
              Total Player XP: {data.totalXp.toLocaleString()} XP
            </p>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-[var(--border-subtle)] flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {(['all', 'unlocked', 'locked'] as const).map((status) => (
              <Button
                key={status}
                variant={statusFilter === status ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setStatusFilter(status)}
                className="capitalize"
              >
                {status === 'all' ? 'All Badges' : status}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {CATEGORY_FILTERS.map((cat) => (
              <Button
                key={cat.id}
                variant={categoryFilter === cat.id ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => setCategoryFilter(cat.id)}
              >
                {cat.label}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {filtered.map((item) => (
          <AchievementBadgeCard key={item.achievementId} item={item} />
        ))}
      </div>
    </div>
  );
}
