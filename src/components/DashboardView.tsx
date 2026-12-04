import React, { useState, useMemo } from 'react';
import {
  Keyboard,
  Sparkles,
  Trophy,
  Target,
  Clock,
  Zap,
  CheckCircle2,
  ArrowUpRight,
  Crown,
  Receipt,
  Share2,
  Eye,
  X,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  NavigationTab,
  DEFAULT_USER_SETTINGS,
  PerformanceReceiptRecord,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { PerformanceReceiptCard } from './PerformanceReceiptCard';

interface DashboardViewProps {
  onSelectTab: (tab: NavigationTab) => void;
  onOpenPublicReceipt?: (receiptId: string) => void;
}

function formatPracticeTime(totalSeconds: number): string {
  if (totalSeconds <= 0) return '0m';
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  onSelectTab,
  onOpenPublicReceipt,
}) => {
  const {
    profile,
    results,
    dailyActivities,
    receipts,
    toggleReceiptPublicAccess,
  } = useAuth();
  const settings = profile?.settings || DEFAULT_USER_SETTINGS;

  const [selectedReceiptId, setSelectedReceiptId] = useState<string | null>(
    null
  );
  const [receiptFilter, setReceiptFilter] = useState<'all' | 'records'>('all');

  const totalTests = results.length;
  const bestWpm =
    totalTests > 0 ? results.reduce((max, r) => Math.max(max, r.wpm), 0) : 0;
  const bestAccuracy =
    totalTests > 0
      ? results.reduce((max, r) => Math.max(max, r.accuracy), 0)
      : 0;
  const avgWpm =
    totalTests > 0
      ? Math.round(results.reduce((sum, r) => sum + r.wpm, 0) / totalTests)
      : 0;
  const avgAccuracy =
    totalTests > 0
      ? Number(
          (
            results.reduce((sum, r) => sum + r.accuracy, 0) / totalTests
          ).toFixed(1)
        )
      : 0;
  const totalPracticeSeconds = results.reduce((sum, r) => sum + r.duration, 0);

  // Today's daily practice progress
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(now.getDate()).padStart(2, '0')}`;
  const todayRecord = dailyActivities.find((a) => a.date === todayStr);
  const todayPracticeSeconds = todayRecord?.practiceTime || 0;
  const dailyGoalSeconds = (settings.dailyGoalMinutes || 15) * 60;
  const goalProgressPercent = Math.min(
    100,
    Math.round((todayPracticeSeconds / Math.max(1, dailyGoalSeconds)) * 100)
  );

  // Build chronological chart data for last 15 tests
  const chartData = [...results]
    .slice(0, 15)
    .reverse()
    .map((r, idx) => ({
      testNumber: `#${idx + 1}`,
      wpm: r.wpm,
      rawWpm: r.rawWpm,
      accuracy: r.accuracy,
      category: r.category,
    }));

  const recentTests = results.slice(0, 6);

  // Personal record receipts & progression history
  const personalRecordReceipts = useMemo(
    () => receipts.filter((r) => r.isPersonalRecord),
    [receipts]
  );

  const latestPersonalRecord = personalRecordReceipts[0] || null;

  const filteredReceipts = useMemo(() => {
    if (receiptFilter === 'records') {
      return personalRecordReceipts;
    }
    return receipts;
  }, [receipts, personalRecordReceipts, receiptFilter]);

  const activeInspectReceipt: PerformanceReceiptRecord | null = useMemo(() => {
    if (!selectedReceiptId) return null;
    return receipts.find((r) => r.receiptId === selectedReceiptId) || null;
  }, [receipts, selectedReceiptId]);

  return (
    <div className="space-y-8">
      {/* Welcome Banner + Quick Actions */}
      <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 shadow-lg flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-violet-600 dark:text-violet-300">
            Command Center · Personal Telemetry &amp; Digital E-Receipts
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Welcome back, {profile?.displayName || 'Typist'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-300">
            {totalTests > 0
              ? `You have completed ${totalTests} typing sessions with a personal best of ${bestWpm} WPM and ${receipts.length} verified receipts.`
              : 'Launch your first AI-powered typing sprint to calibrate your baseline WPM and mint your first Performance Receipt.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectTab('ai-practice')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 border border-slate-300 dark:border-white/25 text-xs font-semibold text-slate-900 dark:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-4 h-4 text-violet-500 dark:text-violet-300" />
            AI Practice Studio
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('typing-test')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-violet-600 hover:bg-violet-500 border border-white/25 text-xs font-semibold text-white shadow-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Keyboard className="w-4 h-4" />
            Quick Start Test
          </button>
        </div>
      </div>

      {/* 5 Core KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Tests Completed</span>
            <CheckCircle2 className="w-4 h-4 text-violet-400" />
          </div>
          <p className="text-3xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-2">
            {totalTests}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Average WPM</span>
            <Zap className="w-4 h-4 text-blue-400" />
          </div>
          <p className="text-3xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-2">
            {avgWpm}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Personal Best</span>
            <Trophy className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-3xl font-extrabold font-typing-jetbrains text-violet-600 dark:text-violet-300 mt-2">
            {bestWpm}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Avg Accuracy</span>
            <Target className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-3xl font-extrabold font-typing-jetbrains text-emerald-600 dark:text-emerald-400 mt-2">
            {avgAccuracy}%
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Practice Time</span>
            <Clock className="w-4 h-4 text-purple-400" />
          </div>
          <p className="text-3xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-2">
            {formatPracticeTime(totalPracticeSeconds)}
          </p>
        </div>
      </div>

      {/* Best Record Showcase Section */}
      <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-amber-400/40 dark:border-amber-400/30 rounded-2xl p-6 shadow-lg space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/70 dark:border-white/15 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-600 dark:text-amber-300">
              <Crown className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Personal Best Record Showcase
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Career milestones, highest WPM certificate, and verified record improvement history
              </p>
            </div>
          </div>

          {latestPersonalRecord && (
            <button
              type="button"
              onClick={() =>
                setSelectedReceiptId(latestPersonalRecord.receiptId)
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-xs font-bold text-amber-800 dark:text-amber-300 transition-colors cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>View Latest Record Certificate</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Highest WPM Achieved
            </p>
            <p className="text-2xl font-extrabold font-typing-jetbrains text-amber-600 dark:text-amber-300 mt-1">
              {bestWpm} WPM
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Best Session Accuracy
            </p>
            <p className="text-2xl font-extrabold font-typing-jetbrains text-emerald-600 dark:text-emerald-400 mt-1">
              {bestAccuracy}%
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Total Typing Tests
            </p>
            <p className="text-2xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
              {totalTests}
            </p>
          </div>

          <div className="p-4 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Latest Record Improvement
            </p>
            <p className="text-2xl font-extrabold font-typing-jetbrains text-violet-600 dark:text-violet-300 mt-1">
              {latestPersonalRecord
                ? `+${latestPersonalRecord.improvementWpm} WPM`
                : '—'}
            </p>
          </div>
        </div>

        {/* Record Improvement History Timeline */}
        {personalRecordReceipts.length > 0 && (
          <div className="space-y-2.5 pt-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <TrendingUp className="w-3.5 h-3.5 text-amber-500" />
              <span>Record Improvement History ({personalRecordReceipts.length})</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {personalRecordReceipts.slice(0, 6).map((rec) => (
                <div
                  key={rec.receiptId}
                  onClick={() => setSelectedReceiptId(rec.receiptId)}
                  className="p-3.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-400/30 flex items-center justify-between gap-3 cursor-pointer transition-colors"
                >
                  <div className="min-w-0">
                    <p className="font-typing-jetbrains text-xs font-bold text-slate-900 dark:text-white truncate">
                      {rec.wpm} WPM{' '}
                      <span className="text-amber-600 dark:text-amber-300">
                        (+{rec.improvementWpm} WPM)
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {rec.createdAt.toLocaleDateString()} · {rec.mode} ·{' '}
                      {rec.accuracy}%
                    </p>
                  </div>
                  <span className="font-typing-jetbrains text-[10px] text-amber-700 dark:text-amber-300 shrink-0">
                    {rec.receiptId}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Active Inspected Performance Receipt Drawer / Modal Card */}
      {activeInspectReceipt && (
        <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border border-violet-400/40 rounded-2xl p-6 shadow-2xl space-y-6">
          <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/15 pb-4">
            <div className="flex items-center gap-2.5">
              <Receipt className="w-5 h-5 text-violet-500" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  TypeRush Performance Receipt #{activeInspectReceipt.receiptId}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Issued on {activeInspectReceipt.createdAt.toLocaleString()}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSelectedReceiptId(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close Receipt</span>
            </button>
          </div>

          <PerformanceReceiptCard
            receipt={activeInspectReceipt}
            isOwnerView={true}
            onTogglePublicAccess={toggleReceiptPublicAccess}
            onOpenPublicPage={onOpenPublicReceipt}
          />
        </div>
      )}

      {/* My Performance Receipts History Section */}
      <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Receipt className="w-5 h-5 text-violet-500 dark:text-violet-400" />
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                My Performance Receipts
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Open, re-download as PNG/PDF, or share your verified digital typing receipts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/15 rounded-xl">
            <button
              type="button"
              onClick={() => setReceiptFilter('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                receiptFilter === 'all'
                  ? 'bg-violet-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              All Receipts ({receipts.length})
            </button>
            <button
              type="button"
              onClick={() => setReceiptFilter('records')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                receiptFilter === 'records'
                  ? 'bg-amber-500 text-stone-950 shadow'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Personal Records ({personalRecordReceipts.length})
            </button>
          </div>
        </div>

        {filteredReceipts.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/15 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-semibold">Receipt ID</th>
                  <th className="py-3 px-4 font-semibold">Date</th>
                  <th className="py-3 px-4 font-semibold">Typing Mode</th>
                  <th className="py-3 px-4 font-semibold text-right">WPM</th>
                  <th className="py-3 px-4 font-semibold text-right">Accuracy</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/10 text-xs">
                {filteredReceipts.slice(0, 20).map((rec) => (
                  <tr
                    key={rec.receiptId}
                    className="hover:bg-slate-100/60 dark:hover:bg-white/5 transition-colors"
                  >
                    <td className="py-3 px-4 font-typing-jetbrains font-bold text-slate-900 dark:text-white">
                      {rec.receiptId}
                    </td>
                    <td className="py-3 px-4 font-typing-jetbrains text-slate-600 dark:text-slate-300">
                      {rec.createdAt.toLocaleDateString()} ·{' '}
                      {rec.createdAt.toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-200">
                      {rec.mode} <span className="text-slate-400">·</span>{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        {rec.category}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-typing-jetbrains font-extrabold text-violet-600 dark:text-violet-300">
                      {rec.wpm}
                    </td>
                    <td className="py-3 px-4 text-right font-typing-jetbrains font-bold text-emerald-600 dark:text-emerald-400">
                      {rec.accuracy}%
                    </td>
                    <td className="py-3 px-4">
                      {rec.isPersonalRecord ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-300">
                          <Crown className="w-3.5 h-3.5" />
                          New Record (+{rec.improvementWpm})
                        </span>
                      ) : (
                        <span className="text-slate-500 dark:text-slate-400">
                          Standard E-Bill
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedReceiptId(rec.receiptId)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-violet-600/15 hover:bg-violet-600/25 border border-violet-400/30 text-violet-700 dark:text-violet-300 font-semibold transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Open / Export</span>
                        </button>
                        {onOpenPublicReceipt && rec.isPublic && (
                          <button
                            type="button"
                            onClick={() => onOpenPublicReceipt(rec.receiptId)}
                            title="View Public Share Page"
                            className="p-1.5 rounded-lg bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-10 text-center space-y-3">
            <Receipt className="w-8 h-8 text-violet-400 mx-auto" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No Performance Receipts Found
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Every completed typing session automatically mints an official TypeRush Performance Receipt that you can download or share.
            </p>
            <button
              type="button"
              onClick={() => onSelectTab('typing-test')}
              className="px-4 py-2 rounded-full bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
            >
              Complete a Test to Generate Receipt
            </button>
          </div>
        )}
      </div>

      {/* Middle Split: WPM Progress Chart, Accuracy Progress Chart & Daily Practice Goal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* WPM Progress Chart */}
        <div className="lg:col-span-4 bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                WPM Progress Chart
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Net WPM velocity over recent sessions
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('statistics')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-300 hover:underline cursor-pointer"
            >
              <span>Analytics</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {chartData.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient
                      id="dashWpmGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148,163,184,0.15)"
                  />
                  <XAxis
                    dataKey="testNumber"
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                  />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: 'rgba(255,255,255,0.2)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="wpm"
                    name="Net WPM"
                    stroke="#8b5cf6"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#dashWpmGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 flex flex-col items-center justify-center text-center p-6 border border-dashed border-slate-300 dark:border-white/15 rounded-2xl">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No completed typing sessions yet
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 mb-4 max-w-sm">
                Complete your first typing test to unlock real-time WPM progression.
              </p>
              <button
                type="button"
                onClick={() => onSelectTab('typing-test')}
                className="px-4 py-2 rounded-full bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
              >
                Start First Test
              </button>
            </div>
          )}
        </div>

        {/* Accuracy Progress Chart */}
        <div className="lg:col-span-4 bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Accuracy Progress Chart
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Precision percentage trend across sessions
              </p>
            </div>
            <span className="font-typing-jetbrains text-xs font-bold text-emerald-600 dark:text-emerald-400">
              {avgAccuracy}% Avg
            </span>
          </div>

          {chartData.length > 0 ? (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient
                      id="dashAccGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="rgba(148,163,184,0.15)"
                  />
                  <XAxis
                    dataKey="testNumber"
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    stroke="#94a3b8"
                    fontSize={11}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: 'rgba(255,255,255,0.2)',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#f8fafc',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="accuracy"
                    name="Accuracy %"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#dashAccGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 flex flex-col items-center justify-center text-center p-6 border border-dashed border-slate-300 dark:border-white/15 rounded-2xl">
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                Awaiting accuracy telemetry
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                Your session-by-session accuracy percentage curve will appear here after your first test.
              </p>
            </div>
          )}
        </div>

        {/* Daily Practice Goal & Activity Statistics Card */}
        <div className="lg:col-span-4 bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Daily Practice Goal
              </h2>
              <span className="font-typing-jetbrains text-xs font-bold text-violet-600 dark:text-violet-300">
                {goalProgressPercent}%
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Target: {settings.dailyGoalMinutes} minutes of focused desktop keyboard practice per day.
            </p>

            <div className="p-1.5 rounded-full bg-slate-200/80 dark:bg-slate-900/90 border border-slate-300/60 dark:border-white/15">
              <div className="h-3 w-full rounded-full overflow-hidden bg-slate-200 dark:bg-slate-900">
                <div
                  className="h-full bg-gradient-to-r from-violet-600 to-blue-500 transition-all duration-300"
                  style={{ width: `${goalProgressPercent}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Today&apos;s Practice
                </p>
                <p className="text-lg font-bold font-typing-jetbrains text-slate-900 dark:text-white mt-0.5">
                  {formatPracticeTime(todayPracticeSeconds)}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10">
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Today&apos;s Words
                </p>
                <p className="text-lg font-bold font-typing-jetbrains text-slate-900 dark:text-white mt-0.5">
                  {todayRecord?.wordsTyped || 0}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 border border-slate-300 dark:border-white/20 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors cursor-pointer"
          >
            Adjust Daily Goal
          </button>
        </div>
      </div>

      {/* Recent Test History Table */}
      <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Recent Test History
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Your latest verified typing sessions stored in Cloud Firestore
            </p>
          </div>
          {recentTests.length > 0 && (
            <button
              type="button"
              onClick={() => onSelectTab('statistics')}
              className="text-xs font-semibold text-violet-600 dark:text-violet-300 hover:underline cursor-pointer"
            >
              View All ({results.length})
            </button>
          )}
        </div>

        {recentTests.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/15 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 font-semibold">Date &amp; Time</th>
                  <th className="py-3 px-4 font-semibold">Mode &amp; Category</th>
                  <th className="py-3 px-4 font-semibold">Difficulty</th>
                  <th className="py-3 px-4 font-semibold text-right">Duration</th>
                  <th className="py-3 px-4 font-semibold text-right">Net WPM</th>
                  <th className="py-3 px-4 font-semibold text-right">Raw WPM</th>
                  <th className="py-3 px-4 font-semibold text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/10 text-xs">
                {recentTests.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-slate-100/60 dark:hover:bg-white/5 transition-colors"
                  >
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 font-typing-jetbrains">
                      {r.createdAt.toLocaleDateString()} ·{' '}
                      {r.createdAt.toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                      {r.category} <span className="text-slate-400">·</span>{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        {r.mode}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                      {r.difficulty}
                    </td>
                    <td className="py-3 px-4 text-right font-typing-jetbrains text-slate-600 dark:text-slate-300">
                      {r.duration}s
                    </td>
                    <td className="py-3 px-4 text-right font-bold font-typing-jetbrains text-violet-600 dark:text-violet-300">
                      {r.wpm}
                    </td>
                    <td className="py-3 px-4 text-right font-typing-jetbrains text-slate-600 dark:text-slate-300">
                      {r.rawWpm}
                    </td>
                    <td className="py-3 px-4 text-right font-bold font-typing-jetbrains text-emerald-600 dark:text-emerald-400">
                      {r.accuracy}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            No test records yet. Complete a test in the Typing Test or AI Practice section to populate your history.
          </div>
        )}
      </div>
    </div>
  );
};
