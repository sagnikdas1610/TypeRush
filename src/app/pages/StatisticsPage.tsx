import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CreateReceiptResponse,
  PerformanceReceipt,
  ReceiptVisibility,
  StatisticsResponse,
  StatsModeFilter,
  StatsRange,
  UpdateReceiptVisibilityResponse,
} from '@shared/index';
import {
  Activity,
  Award,
  BarChart3,
  Clock,
  Flame,
  Gauge,
  Globe,
  Lock,
  Receipt,
  Sparkles,
  Target,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useToast } from '@/app/providers/useToast';
import { Badge, Button, Card, ErrorState, SkeletonCard } from '@/components/common';
import { ReceiptModal } from '@/components/receipts';
import { useAudio } from '@/features/audio/useAudio';
import {
  createPerformanceReceipt,
  fetchStatistics,
  listMyReceipts,
  updateReceiptVisibility,
} from '@/services/api/receiptsApi';

export interface StatisticsPageProps {
  loadStatistics?: (range: StatsRange, mode: StatsModeFilter) => Promise<StatisticsResponse>;
  loadReceipts?: () => Promise<{ items: PerformanceReceipt[] }>;
  generateReceipt?: (sessionId: string) => Promise<CreateReceiptResponse>;
  setReceiptVisibility?: (
    receiptId: string,
    visibility: ReceiptVisibility,
    consentConfirmed?: boolean,
  ) => Promise<UpdateReceiptVisibilityResponse>;
}

const RANGE_OPTIONS: Array<{ value: StatsRange; label: string }> = [
  { value: '7d', label: 'Last 7 Days' },
  { value: '30d', label: 'Last 30 Days' },
  { value: '90d', label: 'Last 90 Days' },
  { value: 'all', label: 'All Time' },
];

const MODE_OPTIONS: Array<{ value: StatsModeFilter; label: string }> = [
  { value: 'all', label: 'All Modes' },
  { value: 'campaign', label: 'Campaign' },
  { value: 'boss', label: 'Boss Encounters' },
  { value: 'daily', label: 'Daily Challenge' },
  { value: 'ai_my_choice', label: 'AI My Choice' },
  { value: 'ai_choice', label: 'AI Choice' },
  { value: 'ai_custom', label: 'AI Custom' },
];

const INTENSITY_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]',
  1: 'bg-[var(--accent-primary)]/25 border-[var(--accent-primary)]/30',
  2: 'bg-[var(--accent-primary)]/50 border-[var(--accent-primary)]/55',
  3: 'bg-[var(--accent-primary)]/75 border-[var(--accent-primary)]/80',
  4: 'bg-[var(--accent-primary)] border-[var(--accent-primary)]',
};

function formatDuration(ms: number): string {
  const totalSec = Math.round(ms / 1000);
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}m ${secs}s`;
}

export function StatisticsPage({
  loadStatistics = fetchStatistics,
  loadReceipts = listMyReceipts,
  generateReceipt = createPerformanceReceipt,
  setReceiptVisibility = updateReceiptVisibility,
}: StatisticsPageProps) {
  const { showToast } = useToast();
  const { playSfx } = useAudio();

  const [range, setRange] = useState<StatsRange>('30d');
  const [mode, setMode] = useState<StatsModeFilter>('all');
  const [stats, setStats] = useState<StatisticsResponse | null>(null);
  const [receipts, setReceipts] = useState<PerformanceReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [generatingSessionId, setGeneratingSessionId] = useState<string | null>(null);
  const [activeReceipt, setActiveReceipt] = useState<PerformanceReceipt | null>(null);

  const loadStatsRef = useRef(loadStatistics);
  const loadReceiptsRef = useRef(loadReceipts);

  useEffect(() => {
    loadStatsRef.current = loadStatistics;
    loadReceiptsRef.current = loadReceipts;
  }, [loadStatistics, loadReceipts]);

  const fetchAll = useCallback(async (nextRange: StatsRange, nextMode: StatsModeFilter) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [statsRes, receiptsRes] = await Promise.all([
        loadStatsRef.current(nextRange, nextMode),
        loadReceiptsRef.current(),
      ]);
      setStats(statsRes);
      setReceipts(receiptsRes.items);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load statistics dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([loadStatsRef.current(range, mode), loadReceiptsRef.current()])
      .then(([statsRes, receiptsRes]) => {
        if (!active) return;
        setStats(statsRes);
        setReceipts(receiptsRes.items);
        setErrorMessage(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to load statistics dashboard.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [range, mode]);

  const handleGenerateReceipt = async (sessionId: string) => {
    setGeneratingSessionId(sessionId);
    try {
      const res = await generateReceipt(sessionId);
      setActiveReceipt(res.receipt);
      setReceipts((prev) => {
        const filtered = prev.filter((item) => item.receiptId !== res.receipt.receiptId);
        return [res.receipt, ...filtered];
      });
      if (res.unlockedAchievements.length > 0) {
        void playSfx('achievement');
        showToast({
          title: 'Achievement Unlocked!',
          description: res.unlockedAchievements.map((a) => a.title).join(', '),
          variant: 'success',
        });
      }
    } catch (err) {
      showToast({
        title: 'Receipt Generation Failed',
        description: err instanceof Error ? err.message : 'Unable to generate receipt.',
        variant: 'error',
      });
    } finally {
      setGeneratingSessionId(null);
    }
  };

  const handleUpdateVisibility = async (
    receiptId: string,
    visibility: ReceiptVisibility,
    consentConfirmed?: boolean,
  ) => {
    const res = await setReceiptVisibility(receiptId, visibility, consentConfirmed);
    setActiveReceipt(res.receipt);
    setReceipts((prev) =>
      prev.map((item) => (item.receiptId === res.receipt.receiptId ? res.receipt : item)),
    );
  };

  return (
    <div className="space-y-6">
      <Card padding="md">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[var(--accent-primary)]" aria-hidden="true" />
              <h2 className="text-lg font-bold text-[var(--text-primary)]">
                Performance Telemetry & Verified Receipts
              </h2>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Filter completed server-verified runs, inspect trends, and issue exportable receipts.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setLoading(true);
                    setRange(opt.value);
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-[var(--radius-sm)] transition-colors ${
                    range === opt.value
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by game mode"
              value={mode}
              onChange={(e) => {
                setLoading(true);
                setMode(e.target.value as StatsModeFilter);
              }}
              className="h-8 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)]"
            >
              {MODE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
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
      ) : errorMessage || !stats ? (
        <ErrorState
          title="Unable to Load Statistics"
          description={errorMessage ?? 'Telemetry data could not be loaded.'}
          onRetry={() => void fetchAll(range, mode)}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Card padding="md">
              <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                Average / Best WPM
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {stats.summary.avgWpm}{' '}
                <span className="text-sm font-normal text-[var(--text-secondary)]">
                  / {stats.summary.bestWpm} peak
                </span>
              </p>
            </Card>
            <Card padding="md">
              <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-[var(--accent-success)]" aria-hidden="true" />
                Average Accuracy
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {stats.summary.avgAccuracy}%
              </p>
            </Card>
            <Card padding="md">
              <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                Completed Runs ({stats.summary.passRate}% Pass)
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {stats.summary.totalSessions}
              </p>
            </Card>
            <Card padding="md">
              <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[var(--accent-warning)]" aria-hidden="true" />
                Practice Time / Streak
              </p>
              <p className="mt-2 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                {formatDuration(stats.summary.totalPracticeTimeMs)}{' '}
                <span className="text-sm font-normal text-[var(--text-secondary)]">
                  • {stats.summary.currentStreak}d
                </span>
              </p>
            </Card>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card padding="md">
              <h3 className="text-sm font-bold text-[var(--text-primary)] mb-3">
                WPM & Accuracy Trend
              </h3>
              {stats.timeSeries.length === 0 ? (
                <div className="h-64 flex items-center justify-center text-sm text-[var(--text-secondary)] border border-dashed border-[var(--border-subtle)] rounded-[var(--radius-sm)]">
                  No completed sessions in this filter window yet.
                </div>
              ) : (
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={stats.timeSeries}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="dateKey" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Area
                        type="monotone"
                        dataKey="avgWpm"
                        name="Avg WPM"
                        stroke="#6366f1"
                        fill="#6366f1"
                        fillOpacity={0.2}
                      />
                      <Area
                        type="monotone"
                        dataKey="avgAccuracy"
                        name="Accuracy %"
                        stroke="#10b981"
                        fill="#10b981"
                        fillOpacity={0.12}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card padding="md">
              <h3 className="text-sm font-bold text-[var(--text-primary)] mb-3">
                Stage Performance Breakdown
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.stageBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="stageName" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="avgWpm" name="Avg WPM" fill="#6366f1" radius={[4, 4, 0, 0]} />
                    <Bar
                      dataKey="completedLevels"
                      name="Cleared Levels"
                      fill="#10b981"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card padding="md">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[var(--accent-warning)]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  28-Day UTC Practice Heatmap
                </h3>
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                Best streak: {stats.summary.longestStreak}d
              </span>
            </div>
            <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5">
              {stats.dailyActivityHeatmap.map((cell) => (
                <div
                  key={cell.dateKey}
                  title={`${cell.dateKey}: ${cell.sessions} session${cell.sessions === 1 ? '' : 's'}`}
                  className={`h-7 rounded-[var(--radius-sm)] border flex items-center justify-center font-mono text-[10px] tabular-nums ${
                    INTENSITY_CLASSES[cell.intensity]
                  }`}
                >
                  {cell.sessions > 0 ? cell.sessions : ''}
                </div>
              ))}
            </div>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
            <Card padding="md">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  Recent Verified Sessions
                </h3>
                <span className="text-xs text-[var(--text-muted)]">
                  Click Generate Receipt to export or share
                </span>
              </div>

              {stats.recentSessions.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  Complete any campaign level, AI run, or Daily Challenge to see your telemetry here.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {stats.recentSessions.map((sess) => (
                    <div
                      key={sess.sessionId}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Badge variant={sess.passed ? 'success' : 'danger'}>
                            {sess.passed ? 'PASS' : 'FAIL'}
                          </Badge>
                          <span className="font-semibold text-[var(--text-primary)]">
                            {sess.levelNumber !== null
                              ? `Level ${sess.levelNumber}`
                              : sess.mode.replace(/_/g, ' ')}
                          </span>
                        </div>
                        <p className="font-mono text-[var(--text-secondary)] tabular-nums">
                          {sess.netWpm} WPM • {sess.accuracy}% acc • +{sess.xpAwarded} XP
                        </p>
                      </div>

                      <Button
                        variant="secondary"
                        size="sm"
                        loading={generatingSessionId === sess.sessionId}
                        onClick={() => void handleGenerateReceipt(sess.sessionId)}
                        leftIcon={<Receipt className="w-3.5 h-3.5" />}
                      >
                        Generate Receipt
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card padding="md">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
                  <h3 className="text-sm font-bold text-[var(--text-primary)]">
                    Issued Performance Receipts ({receipts.length})
                  </h3>
                </div>
              </div>

              {receipts.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">
                  No receipts generated yet. Every receipt is private until you consent to sharing.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {receipts.map((rec) => (
                    <div
                      key={rec.receiptId}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={rec.visibility === 'public' ? 'accent' : 'neutral'}
                            icon={
                              rec.visibility === 'public' ? (
                                <Globe className="w-3 h-3" />
                              ) : (
                                <Lock className="w-3 h-3" />
                              )
                            }
                          >
                            {rec.visibility === 'public' ? 'Public' : 'Private'}
                          </Badge>
                          <span className="font-mono font-semibold text-[var(--text-primary)]">
                            {rec.receiptId}
                          </span>
                        </div>
                        <p className="font-mono text-[var(--text-secondary)] tabular-nums">
                          {rec.netWpm} WPM • {rec.accuracy}% •{' '}
                          {rec.levelNumber !== null ? `Level ${rec.levelNumber}` : rec.mode}
                        </p>
                      </div>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setActiveReceipt(rec)}
                        leftIcon={<Sparkles className="w-3.5 h-3.5" />}
                      >
                        Open Receipt
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}

      <ReceiptModal
        open={activeReceipt !== null}
        receipt={activeReceipt}
        onClose={() => setActiveReceipt(null)}
        onUpdateVisibility={handleUpdateVisibility}
      />
    </div>
  );
}
