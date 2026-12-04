import React, { useState } from 'react';
import {
  User as UserIcon,
  Trophy,
  Target,
  Clock,
  CheckCircle2,
  Shield,
  LogOut,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ProfileView: React.FC = () => {
  const {
    profile,
    results,
    updateUserProfileInfo,
    resetPassword,
    signOut,
  } = useAuth();

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(
    profile?.leaderboardOptIn ?? true
  );
  const [message, setMessage] = useState<string | null>(null);

  const totalTests = results.length;
  const bestWpm =
    totalTests > 0 ? results.reduce((max, r) => Math.max(max, r.wpm), 0) : 0;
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
  const totalSeconds = results.reduce((sum, r) => sum + r.duration, 0);
  const totalMinutes = Math.round(totalSeconds / 60);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUserProfileInfo(displayName, leaderboardOptIn);
    setMessage('Profile saved successfully.');
    setTimeout(() => setMessage(null), 3000);
  };

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Typist Profile
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Manage your identity, personal career records, and privacy settings.
        </p>
      </div>

      {/* Career Summary Banner */}
      <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-8 flex flex-wrap items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="w-16 h-16 rounded-2xl bg-violet-600/20 border border-violet-400/40 flex items-center justify-center text-2xl font-extrabold text-violet-700 dark:text-violet-300">
            {(profile?.displayName || 'T').charAt(0).toUpperCase()}
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              {profile?.displayName || 'Typist'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {profile?.email || ''}
            </p>
            <div className="flex items-center gap-2 mt-2 text-xs text-violet-600 dark:text-violet-300">
              <Shield className="w-3.5 h-3.5" />
              <span>
                {profile?.leaderboardOptIn
                  ? 'Public Leaderboard Active'
                  : 'Private Account Mode'}
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span>Best WPM</span>
            </div>
            <p className="text-xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
              {bestWpm}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <UserIcon className="w-3.5 h-3.5 text-violet-400" />
              <span>Avg WPM</span>
            </div>
            <p className="text-xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
              {avgWpm}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Target className="w-3.5 h-3.5 text-emerald-400" />
              <span>Accuracy</span>
            </div>
            <p className="text-xl font-extrabold font-typing-jetbrains text-emerald-600 dark:text-emerald-400 mt-1">
              {avgAccuracy}%
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/10">
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <Clock className="w-3.5 h-3.5 text-blue-400" />
              <span>Time</span>
            </div>
            <p className="text-xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
              {totalMinutes}m
            </p>
          </div>
        </div>
      </div>

      {/* Edit Profile Form */}
      <form
        onSubmit={handleSave}
        className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            Profile Details
          </h3>
          {message && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="w-4 h-4" />
              {message}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-white/20 text-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Email Address (Never shown publicly)
            </label>
            <input
              type="email"
              disabled
              value={profile?.email || ''}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-200/70 dark:bg-slate-900/40 border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400"
            />
          </div>
        </div>

        <label className="flex items-center gap-3 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={leaderboardOptIn}
            onChange={(e) => setLeaderboardOptIn(e.target.checked)}
            className="w-4 h-4 accent-violet-600 rounded cursor-pointer"
          />
          <span className="text-slate-700 dark:text-slate-200 font-medium">
            Display my Display Name, Best WPM, and Average Accuracy on the Global Leaderboard
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200/70 dark:border-white/10 text-xs">
          <button
            type="submit"
            className="px-5 py-2.5 rounded-full bg-violet-600 hover:bg-violet-500 text-white font-semibold cursor-pointer"
          >
            Update Profile
          </button>

          <div className="flex items-center gap-2.5">
            {profile?.email && (
              <button
                type="button"
                onClick={async () => {
                  await resetPassword(profile.email);
                  setMessage(`Password reset link sent to ${profile.email}`);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                Send Password Reset Email
              </button>
            )}

            <button
              type="button"
              onClick={() => signOut()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-red-600 dark:text-red-300 font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
