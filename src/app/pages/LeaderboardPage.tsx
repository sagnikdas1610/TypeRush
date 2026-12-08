import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  LeaderboardEntry,
  LeaderboardResponse,
  LeaderboardSortBy,
} from '@shared/index';
import { Crown, Gauge, Map, Medal, Sparkles, Trophy, User } from 'lucide-react';
import { Badge, Card, ErrorState, SkeletonCard } from '@/components/common';
import { fetchLeaderboard } from '@/services/api/socialApi';

export interface LeaderboardPageProps {
  loadLeaderboard?: (sortBy: LeaderboardSortBy, limit: number) => Promise<LeaderboardResponse>;
}

const SORT_TABS: Array<{ value: LeaderboardSortBy; label: string; metricLabel: string }> = [
  { value: 'totalXp', label: 'Total XP', metricLabel: 'XP' },
  { value: 'bestWpm', label: 'Best WPM', metricLabel: 'WPM' },
  { value: 'completedLevelsCount', label: 'Levels Cleared', metricLabel: 'Levels' },
];

const LIMIT_OPTIONS = [10, 25, 50] as const;

function PlayerAvatar({ entry }: { entry: LeaderboardEntry }) {
  if (entry.photoURL) {
    return (
      <img
        src={entry.photoURL}
        alt={entry.displayName}
        className="w-8 h-8 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
      />
    );
  }
  return (
    <div className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
      <User className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
    </div>
  );
}

function getRankBadgeVariant(rank: number): 'warning' | 'accent' | 'neutral' {
  if (rank === 1) return 'warning';
  if (rank <= 3) return 'accent';
  return 'neutral';
}

export function LeaderboardPage({
  loadLeaderboard = fetchLeaderboard,
}: LeaderboardPageProps) {
  const [sortBy, setSortBy] = useState<LeaderboardSortBy>('totalXp');
  const [limit, setLimit] = useState<number>(25);
  const [data, setData] = useState<LeaderboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadRef = useRef(loadLeaderboard);
  useEffect(() => {
    loadRef.current = loadLeaderboard;
  }, [loadLeaderboard]);

  const reload = useCallback(async (nextSort: LeaderboardSortBy, nextLimit: number) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await loadRef.current(nextSort, nextLimit);
      setData(res);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load global leaderboard.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    loadRef
      .current(sortBy, limit)
      .then((res) => {
        if (!active) return;
        setData(res);
        setErrorMessage(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to load global leaderboard.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sortBy, limit]);

  const topThree = data?.entries.slice(0, 3) ?? [];

  return (
    <div className="space-y-6">
      <Card padding="md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Medal className="w-5 h-5 text-[var(--accent-primary)]" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Global TypeRush Leaderboard
              </h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Server-verified rankings across all players. Public projections contain display
              names and verified performance stats only.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
              {SORT_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setSortBy(tab.value);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                    sortBy === tab.value
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Leaderboard entry limit"
              value={limit}
              onChange={(e) => {
                setLoading(true);
                setLimit(Number(e.target.value));
              }}
              className="h-8 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
            >
              {LIMIT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  Top {opt}
                </option>
              ))}
            </select>
          </div>
        </div>
      </Card>

      {loading ? (
        <div className="space-y-4">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : errorMessage || !data ? (
        <ErrorState
          title="Unable to Load Leaderboard"
          description={errorMessage ?? 'Leaderboard rankings could not be loaded.'}
          onRetry={() => void reload(sortBy, limit)}
        />
      ) : (
        <>
          {data.currentUserEntry ? (
            <Card padding="md" className="border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <PlayerAvatar entry={data.currentUserEntry} />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[var(--text-primary)]">
                        {data.currentUserEntry.displayName}
                      </span>
                      <Badge variant="accent">Your Standing</Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Stage {data.currentUserEntry.currentStage}: {data.currentUserEntry.stageName}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
                  <div>
                    <span className="text-[var(--text-muted)] block">Rank</span>
                    <span className="text-base font-bold text-[var(--accent-primary)]">
                      {data.currentUserRank ? `#${data.currentUserRank}` : 'Unranked'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] block">Total XP</span>
                    <span className="text-base font-bold text-[var(--text-primary)]">
                      {data.currentUserEntry.totalXp.toLocaleString()}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] block">Best WPM</span>
                    <span className="text-base font-bold text-[var(--text-primary)]">
                      {data.currentUserEntry.bestWpm}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--text-muted)] block">Levels</span>
                    <span className="text-base font-bold text-[var(--text-primary)]">
                      {data.currentUserEntry.completedLevelsCount}/25
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          ) : null}

          {data.entries.length === 0 ? (
            <Card padding="lg" className="text-center space-y-2">
              <Trophy className="w-8 h-8 mx-auto text-[var(--text-muted)]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                No Ranked Players Yet
              </h3>
              <p className="text-sm text-[var(--text-secondary)]">
                Complete campaign levels or daily challenges to claim your spot on the leaderboard.
              </p>
            </Card>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {topThree.map((entry) => (
                  <Card
                    key={entry.uid}
                    padding="md"
                    className={
                      entry.rank === 1
                        ? 'border-amber-500/40 bg-amber-500/5'
                        : undefined
                    }
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <Badge
                        variant={getRankBadgeVariant(entry.rank)}
                        icon={<Crown className="w-3.5 h-3.5" />}
                      >
                        #{entry.rank}
                      </Badge>
                      {entry.isCurrentUser ? <Badge variant="accent">You</Badge> : null}
                    </div>
                    <div className="flex items-center gap-3 mb-3">
                      <PlayerAvatar entry={entry} />
                      <div className="min-w-0">
                        <p className="font-bold text-sm text-[var(--text-primary)] truncate">
                          {entry.displayName}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          Stage {entry.currentStage} • {entry.stageName}
                        </p>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs font-mono tabular-nums">
                      <div>
                        <span className="text-[var(--text-muted)] block text-[10px]">XP</span>
                        <span className="font-bold text-[var(--text-primary)]">
                          {entry.totalXp.toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)] block text-[10px]">WPM</span>
                        <span className="font-bold text-[var(--text-primary)]">
                          {entry.bestWpm}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--text-muted)] block text-[10px]">Levels</span>
                        <span className="font-bold text-[var(--text-primary)]">
                          {entry.completedLevelsCount}/25
                        </span>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>

              <Card padding="md">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-xs uppercase text-[var(--text-muted)]">
                        <th className="py-2.5 pr-4">Rank</th>
                        <th className="py-2.5 pr-4">Player</th>
                        <th className="py-2.5 pr-4">Stage</th>
                        <th className="py-2.5 pr-4 text-right">
                          <span className="inline-flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                            Total XP
                          </span>
                        </th>
                        <th className="py-2.5 pr-4 text-right">
                          <span className="inline-flex items-center gap-1">
                            <Gauge className="w-3.5 h-3.5" aria-hidden="true" />
                            Best WPM
                          </span>
                        </th>
                        <th className="py-2.5 text-right">
                          <span className="inline-flex items-center gap-1">
                            <Map className="w-3.5 h-3.5" aria-hidden="true" />
                            Levels
                          </span>
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {data.entries.map((entry) => (
                        <tr
                          key={entry.uid}
                          className={
                            entry.isCurrentUser ? 'bg-[var(--accent-primary)]/5' : undefined
                          }
                        >
                          <td className="py-3 pr-4 font-mono font-bold tabular-nums">
                            #{entry.rank}
                          </td>
                          <td className="py-3 pr-4">
                            <div className="flex items-center gap-2.5">
                              <PlayerAvatar entry={entry} />
                              <span className="font-semibold text-[var(--text-primary)]">
                                {entry.displayName}
                              </span>
                              {entry.isCurrentUser ? <Badge variant="accent">You</Badge> : null}
                            </div>
                          </td>
                          <td className="py-3 pr-4 text-xs text-[var(--text-secondary)]">
                            Stage {entry.currentStage} ({entry.stageName})
                          </td>
                          <td className="py-3 pr-4 text-right font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                            {entry.totalXp.toLocaleString()}
                          </td>
                          <td className="py-3 pr-4 text-right font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                            {entry.bestWpm}
                          </td>
                          <td className="py-3 text-right font-mono text-[var(--text-secondary)] tabular-nums">
                            {entry.completedLevelsCount}/25
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
