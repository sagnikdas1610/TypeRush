import React, { useEffect, useState, useCallback } from 'react';
import {
  collection,
  query,
  where,
  onSnapshot,
  Timestamp,
} from 'firebase/firestore';
import { Trophy, ShieldCheck, Medal } from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { LeaderboardEntryRecord } from '../types';
import { useAuth } from '../context/AuthContext';

export const LeaderboardView: React.FC = () => {
  const { user, profile, results, updateUserProfileInfo } = useAuth();
  const [serverEntries, setServerEntries] = useState<LeaderboardEntryRecord[]>([]);
  const [firestoreEntries, setFirestoreEntries] = useState<LeaderboardEntryRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [toggling, setToggling] = useState<boolean>(false);

  const fetchServerLeaderboard = useCallback(async () => {
    try {
      const res = await fetch('/api/leaderboard');
      if (res.ok) {
        const data = await res.json();
        const parsed: LeaderboardEntryRecord[] = (data.entries || []).map(
          (item: {
            uid: string;
            displayName: string;
            bestWpm: number;
            averageAccuracy: number;
            testsCompleted: number;
            optedIn: boolean;
            updatedAtIso?: string;
          }) => ({
            uid: item.uid,
            displayName: item.displayName || 'Typist',
            bestWpm: Number(item.bestWpm) || 0,
            averageAccuracy: Number(item.averageAccuracy) || 0,
            testsCompleted: Number(item.testsCompleted) || 0,
            optedIn: Boolean(item.optedIn),
            updatedAt: item.updatedAtIso ? new Date(item.updatedAtIso) : new Date(),
          })
        );
        setServerEntries(parsed);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchServerLeaderboard();
  }, [fetchServerLeaderboard, results.length, profile?.leaderboardOptIn]);

  useEffect(() => {
    if (!user || user.isFallbackSession || !auth.currentUser) {
      return;
    }

    const lbQuery = query(
      collection(db, 'leaderboard'),
      where('optedIn', '==', true)
    );

    const unsub = onSnapshot(
      lbQuery,
      (snapshot) => {
        const list: LeaderboardEntryRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          const ts = data.updatedAt as Timestamp | undefined;
          return {
            uid: data.uid,
            displayName: data.displayName || 'Typist',
            bestWpm: Number(data.bestWpm) || 0,
            averageAccuracy: Number(data.averageAccuracy) || 0,
            testsCompleted: Number(data.testsCompleted) || 0,
            optedIn: Boolean(data.optedIn),
            updatedAt: ts?.toDate ? ts.toDate() : new Date(),
          };
        });
        setFirestoreEntries(list);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );

    return () => unsub();
  }, [user]);

  // Merge Firestore entries, server entries, and current user's live opt-in stats
  const mergedEntries = React.useMemo(() => {
    const byUid = new Map<string, LeaderboardEntryRecord>();

    serverEntries.forEach((entry) => {
      if (entry.optedIn && entry.bestWpm > 0) {
        byUid.set(entry.uid, entry);
      }
    });

    firestoreEntries.forEach((entry) => {
      if (entry.optedIn && entry.bestWpm > 0) {
        byUid.set(entry.uid, entry);
      }
    });

    if (user && profile) {
      if (!profile.leaderboardOptIn) {
        byUid.delete(user.uid);
      } else if (results.length > 0) {
        const bestWpm = results.reduce((max, r) => Math.max(max, r.wpm), 0);
        const avgAcc =
          Math.round(
            (results.reduce((sum, r) => sum + r.accuracy, 0) / results.length) * 10
          ) / 10;
        if (bestWpm > 0) {
          byUid.set(user.uid, {
            uid: user.uid,
            displayName: profile.displayName || 'Typist',
            bestWpm,
            averageAccuracy: avgAcc,
            testsCompleted: results.length,
            optedIn: true,
            updatedAt: new Date(),
          });
        }
      }
    }

    const list = Array.from(byUid.values());
    list.sort((a, b) => {
      if (b.bestWpm !== a.bestWpm) return b.bestWpm - a.bestWpm;
      return b.averageAccuracy - a.averageAccuracy;
    });
    return list.slice(0, 100);
  }, [serverEntries, firestoreEntries, user, profile, results]);

  const handleToggleOptIn = async () => {
    if (!profile) return;
    setToggling(true);
    try {
      await updateUserProfileInfo(
        profile.displayName,
        !profile.leaderboardOptIn
      );
      await fetchServerLeaderboard();
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header & Opt-in Toggle */}
      <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-violet-600 dark:text-violet-300">
            <ShieldCheck className="w-4 h-4" />
            <span>Server-Verified Cloud Rankings · Zero Private Info Exposed</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Global Leaderboard
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Compare your personal best WPM and average accuracy with opt-in desktop typists worldwide.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
            Public Leaderboard Participation:
          </span>
          <button
            type="button"
            disabled={toggling}
            onClick={handleToggleOptIn}
            className={`px-4 py-2 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
              profile?.leaderboardOptIn
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-700 dark:text-emerald-300'
                : 'bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-400'
            }`}
          >
            {profile?.leaderboardOptIn ? 'Opted In (Public)' : 'Opted Out (Private)'}
          </button>
        </div>
      </div>

      {/* Leaderboard Table */}
      <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6">
        {loading ? (
          <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
            Loading verified global rankings...
          </div>
        ) : mergedEntries.length === 0 ? (
          <div className="py-12 text-center space-y-2">
            <Trophy className="w-8 h-8 text-amber-400 mx-auto" />
            <p className="text-sm font-bold text-slate-900 dark:text-white">
              No Public Leaderboard Entries Yet
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Ensure you are opted into the public leaderboard and complete a typing test to claim the #1 global rank!
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/80 dark:border-white/15 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3.5 px-4 font-semibold">Global Rank</th>
                  <th className="py-3.5 px-4 font-semibold">Username</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Best WPM</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Avg Accuracy</th>
                  <th className="py-3.5 px-4 font-semibold text-right">Tests Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-white/10 text-xs">
                {mergedEntries.map((entry, idx) => {
                  const rank = idx + 1;
                  const isCurrentUser = entry.uid === user?.uid;
                  return (
                    <tr
                      key={entry.uid}
                      className={`transition-colors ${
                        isCurrentUser
                          ? 'bg-violet-600/15 dark:bg-violet-500/20 font-semibold'
                          : 'hover:bg-slate-100/60 dark:hover:bg-white/5'
                      }`}
                    >
                      <td className="py-3.5 px-4 font-typing-jetbrains">
                        <div className="flex items-center gap-2">
                          {rank === 1 ? (
                            <Medal className="w-4 h-4 text-amber-400" />
                          ) : rank === 2 ? (
                            <Medal className="w-4 h-4 text-slate-300" />
                          ) : rank === 3 ? (
                            <Medal className="w-4 h-4 text-amber-600" />
                          ) : null}
                          <span className="text-slate-900 dark:text-white font-bold">
                            #{rank}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-900 dark:text-white">
                        {entry.displayName}
                        {isCurrentUser && (
                          <span className="ml-2 text-[11px] text-violet-600 dark:text-violet-300">
                            (You)
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-typing-jetbrains text-sm font-extrabold text-violet-600 dark:text-violet-300">
                        {entry.bestWpm} WPM
                      </td>
                      <td className="py-3.5 px-4 text-right font-typing-jetbrains text-emerald-600 dark:text-emerald-400 font-bold">
                        {entry.averageAccuracy}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-typing-jetbrains text-slate-600 dark:text-slate-300">
                        {entry.testsCompleted}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
