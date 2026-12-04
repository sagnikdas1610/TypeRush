import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Keyboard } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { NavigationTab } from '../types';

type TimeFilter = '7d' | '30d' | '90d' | 'all';

interface StatisticsViewProps {
  onSelectTab: (tab: NavigationTab) => void;
}

function formatTotalDuration(seconds: number): string {
  if (seconds <= 0) return '0m';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export const StatisticsView: React.FC<StatisticsViewProps> = ({ onSelectTab }) => {
  const { results, dailyActivities } = useAuth();
  const [filter, setFilter] = useState<TimeFilter>('30d');

  const cutoffTimeMs = useMemo(() => {
    const now = Date.now();
    if (filter === '7d') return now - 7 * 24 * 3600 * 1000;
    if (filter === '30d') return now - 30 * 24 * 3600 * 1000;
    if (filter === '90d') return now - 90 * 24 * 3600 * 1000;
    return 0;
  }, [filter]);

  const filteredResults = useMemo(() => {
    if (filter === 'all') return results;
    return results.filter((r) => r.createdAt.getTime() >= cutoffTimeMs);
  }, [results, filter, cutoffTimeMs]);

  const filteredDaily = useMemo(() => {
    if (filter === 'all') return dailyActivities;
    return dailyActivities.filter((d) => {
      const ts = new Date(`${d.date}T00:00:00`).getTime();
      return ts >= cutoffTimeMs;
    });
  }, [dailyActivities, filter, cutoffTimeMs]);

  const totalTests = filteredResults.length;
  const bestWpm =
    totalTests > 0
      ? filteredResults.reduce((max, r) => Math.max(max, r.wpm), 0)
      : 0;
  const avgWpm =
    totalTests > 0
      ? Math.round(
          filteredResults.reduce((sum, r) => sum + r.wpm, 0) / totalTests
        )
      : 0;
  const highestAccuracy =
    totalTests > 0
      ? filteredResults.reduce((max, r) => Math.max(max, r.accuracy), 0)
      : 0;
  const avgAccuracy =
    totalTests > 0
      ? Number(
          (
            filteredResults.reduce((sum, r) => sum + r.accuracy, 0) / totalTests
          ).toFixed(1)
        )
      : 0;
  const totalWordsTyped = filteredResults.reduce(
    (sum, r) => sum + Math.round(r.correctCharacters / 5),
    0
  );
  const totalPracticeSeconds = filteredResults.reduce(
    (sum, r) => sum + r.duration,
    0
  );

  const timelineChartData = [...filteredResults]
    .slice(0, 30)
    .reverse()
    .map((r, idx) => ({
      session: `#${idx + 1}`,
      date: r.createdAt.toLocaleDateString([], { month: 'short', day: 'numeric' }),
      wpm: r.wpm,
      rawWpm: r.rawWpm,
      accuracy: r.accuracy,
    }));

  const dailyChartData = filteredDaily.slice(-14).map((d) => ({
    date: d.date.slice(5),
    minutes: Number((d.practiceTime / 60).toFixed(1)),
    tests: d.testsCompleted,
    words: d.wordsTyped,
  }));

  return (
    <div className="space-y-8">
      {/* Header + Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Statistics &amp; Performance Analytics
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Genuine historical telemetry computed directly from your completed typing sessions.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-xl">
          {(
            [
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: '90d', label: 'Last 90 Days' },
              { id: 'all', label: 'All Time' },
            ] as { id: TimeFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === tab.id
                  ? 'bg-violet-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 7 Aggregated Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3.5">
        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Best WPM</p>
          <p className="text-2xl font-extrabold font-typing-jetbrains text-violet-600 dark:text-violet-300 mt-1">
            {bestWpm}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Average WPM</p>
          <p className="text-2xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
            {avgWpm}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Highest Acc</p>
          <p className="text-2xl font-extrabold font-typing-jetbrains text-emerald-600 dark:text-emerald-400 mt-1">
            {highestAccuracy}%
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Average Acc</p>
          <p className="text-2xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
            {avgAccuracy}%
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Total Tests</p>
          <p className="text-2xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
            {totalTests}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Words Typed</p>
          <p className="text-2xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
            {totalWordsTyped.toLocaleString()}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">Practice Time</p>
          <p className="text-2xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
            {formatTotalDuration(totalPracticeSeconds)}
          </p>
        </div>
      </div>

      {totalTests === 0 ? (
        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-12 text-center space-y-4">
          <Keyboard className="w-10 h-10 text-violet-400 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            No Recorded Telemetry in Selected Range
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Complete a typing challenge to populate your WPM progression, accuracy distribution, and daily activity charts.
          </p>
          <button
            type="button"
            onClick={() => onSelectTab('typing-test')}
            className="px-5 py-2.5 rounded-full bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
          >
            Launch Typing Test
          </button>
        </div>
      ) : (
        <>
          {/* Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Performance Over Time Line Chart */}
            <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Performance Over Time (WPM &amp; Accuracy)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Session-by-session velocity and accuracy percentage
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={timelineChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                    <XAxis dataKey="session" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: 'rgba(255,255,255,0.2)',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#f8fafc',
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="wpm"
                      name="Net WPM"
                      stroke="#8b5cf6"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="accuracy"
                      name="Accuracy %"
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={{ r: 2.5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Daily Activity Bar Chart */}
            <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Daily Practice Activity (Minutes)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Total active keyboard time logged per calendar day
                </p>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailyChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: 'rgba(255,255,255,0.2)',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: '#f8fafc',
                      }}
                    />
                    <Bar
                      dataKey="minutes"
                      name="Practice Minutes"
                      fill="#3b82f6"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Complete Filtered Results Table */}
          <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              Recorded Test Log ({filteredResults.length})
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-white/15 text-xs text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 font-semibold">Timestamp</th>
                    <th className="py-3 px-4 font-semibold">Category</th>
                    <th className="py-3 px-4 font-semibold">Mode</th>
                    <th className="py-3 px-4 font-semibold">Difficulty</th>
                    <th className="py-3 px-4 font-semibold text-right">Duration</th>
                    <th className="py-3 px-4 font-semibold text-right">Correct / Errors</th>
                    <th className="py-3 px-4 font-semibold text-right">Net WPM</th>
                    <th className="py-3 px-4 font-semibold text-right">Raw WPM</th>
                    <th className="py-3 px-4 font-semibold text-right">Accuracy</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-white/10 text-xs">
                  {filteredResults.slice(0, 50).map((r) => (
                    <tr
                      key={r.id}
                      className="hover:bg-slate-100/60 dark:hover:bg-white/5 transition-colors"
                    >
                      <td className="py-3 px-4 font-typing-jetbrains text-slate-600 dark:text-slate-300">
                        {r.createdAt.toLocaleDateString()} ·{' '}
                        {r.createdAt.toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">
                        {r.category}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {r.mode}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        {r.difficulty}
                      </td>
                      <td className="py-3 px-4 text-right font-typing-jetbrains text-slate-600 dark:text-slate-300">
                        {r.duration}s
                      </td>
                      <td className="py-3 px-4 text-right font-typing-jetbrains text-slate-600 dark:text-slate-300">
                        {r.correctCharacters} / {r.incorrectCharacters}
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
          </div>
        </>
      )}
    </div>
  );
};
