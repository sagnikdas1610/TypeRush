import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CompleteDailyResponse,
  CompleteGameInput,
  DailyChallengeTodayResponse,
  PerformanceReceipt,
  StartGameInput,
  StartGameResponse,
  TypingSubmissionPayload,
} from '@shared/index';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Flame,
  History,
  Loader2,
  Play,
  Receipt,
  RotateCcw,
  Sparkles,
  Target,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useToast } from '@/app/providers/useToast';
import { Badge, Button, Card, ErrorState, Modal, SkeletonCard } from '@/components/common';
import { TypingArena } from '@/components/game';
import { ReceiptCard, ReceiptModal } from '@/components/receipts';
import { useSessionReceiptModal } from '@/components/receipts/useSessionReceiptModal';
import { useAudio } from '@/features/audio/useAudio';
import { useAuth } from '@/features/authentication/useAuth';
import { completeDailyChallenge, fetchTodayDailyChallenge } from '@/services/api/dailyApi';
import { startGameSession } from '@/services/api/gameApi';
import { exportReceiptAsPdf, exportReceiptAsPng } from '@/services/receipts/receiptExport';

export interface DailyChallengePageProps {
  loadToday?: () => Promise<DailyChallengeTodayResponse>;
  startSession?: (input: StartGameInput) => Promise<StartGameResponse>;
  completeDaily?: (input: CompleteGameInput) => Promise<CompleteDailyResponse>;
}

function formatCountdown(targetIso: string, nowMs: number): string {
  const diffMs = Math.max(0, Date.parse(targetIso) - nowMs);
  const totalSec = Math.floor(diffMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

export function DailyChallengePage({
  loadToday = fetchTodayDailyChallenge,
  startSession = startGameSession,
  completeDaily = completeDailyChallenge,
}: DailyChallengePageProps) {
  const { user, updateLocalProgress } = useAuth();
  const { startBackgroundMusic, playGameOver, resumeAfterGameOver, playSfx } = useAudio();
  const { showToast } = useToast();
  const dailyReceiptRef = useRef<HTMLDivElement | null>(null);
  const [exportingKind, setExportingKind] = useState<'png' | 'pdf' | null>(null);
  const {
    receipt,
    loadingReceipt,
    openReceiptForSession,
    handleUpdateVisibility,
    closeReceipt,
  } = useSessionReceiptModal();

  const [todayData, setTodayData] = useState<DailyChallengeTodayResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [session, setSession] = useState<StartGameResponse | null>(null);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastPayload, setLastPayload] = useState<TypingSubmissionPayload | null>(null);
  const [result, setResult] = useState<CompleteDailyResponse | null>(null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const loadTodayRef = useRef(loadToday);
  const startSessionRef = useRef(startSession);
  const completeDailyRef = useRef(completeDaily);
  const startBgmRef = useRef(startBackgroundMusic);

  useEffect(() => {
    loadTodayRef.current = loadToday;
    startSessionRef.current = startSession;
    completeDailyRef.current = completeDaily;
    startBgmRef.current = startBackgroundMusic;
  }, [loadToday, startSession, completeDaily, startBackgroundMusic]);

  const refreshToday = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await loadTodayRef.current();
      setTodayData(data);
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Unable to load today\'s daily challenge.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void startBgmRef.current();

    loadTodayRef
      .current()
      .then((data) => {
        if (!active) return;
        setTodayData(data);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'Unable to load today\'s daily challenge.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleStartDaily = useCallback(async () => {
    await resumeAfterGameOver();
    setStarting(true);
    setStartError(null);
    setSubmitError(null);
    setResult(null);
    setLastPayload(null);

    try {
      const started = await startSessionRef.current({ mode: 'daily' });
      setSession(started);
    } catch (err) {
      setStartError(err instanceof Error ? err.message : 'Unable to start daily challenge.');
    } finally {
      setStarting(false);
    }
  }, [resumeAfterGameOver]);

  const handleCompleteDaily = useCallback(
    async (sessionId: string, payload: TypingSubmissionPayload) => {
      setSubmitting(true);
      setSubmitError(null);
      setLastPayload(payload);

      try {
        const res = await completeDailyRef.current({
          sessionId,
          ...payload,
        });
        setResult(res);
        updateLocalProgress(res.updatedProgress);

        if (res.passed) {
          void playSfx('levelComplete');
          showToast({
            title: `Daily Challenge Cleared! +${res.xpEarned} XP`,
            description: `UTC Streak: ${res.streakCountAfter} day${res.streakCountAfter === 1 ? '' : 's'}.`,
            variant: 'success',
          });
          if (res.unlockedAchievements.length > 0) {
            void playSfx('achievement');
            showToast({
              title: 'Achievement Unlocked!',
              description: res.unlockedAchievements.map((a) => a.title).join(', '),
              variant: 'success',
            });
          }
          const refreshed = await loadTodayRef.current().catch(() => null);
          if (refreshed) {
            setTodayData(refreshed);
          }
        } else {
          await playGameOver(res.sessionId);
        }
      } catch (err) {
        setSubmitError(
          err instanceof Error ? err.message : 'Unable to verify daily challenge run.',
        );
      } finally {
        setSubmitting(false);
      }
    },
    [playGameOver, playSfx, showToast, updateLocalProgress],
  );

  const handleExitToOverview = useCallback(async () => {
    await resumeAfterGameOver();
    setSession(null);
    setResult(null);
    setSubmitError(null);
    setLastPayload(null);
  }, [resumeAfterGameOver]);

  if (loading) {
    return (
      <div className="space-y-4">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (loadError || !todayData) {
    return (
      <ErrorState
        title="Unable to Load Daily Challenge"
        description={loadError ?? 'Daily challenge state could not be retrieved.'}
        onRetry={() => void refreshToday()}
      />
    );
  }

  const { challenge, completedToday, todayCompletion, streak, recentHistory, nextResetIso } =
    todayData;
  const countdownText = formatCountdown(nextResetIso, nowMs);

  return (
    <div className="space-y-6">
      <Card padding="lg">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent" icon={<Calendar className="w-3.5 h-3.5" />}>
                UTC Daily Challenge • {challenge.dateKey}
              </Badge>
              <Badge variant={challenge.difficulty === 'hard' ? 'boss' : 'warning'}>
                {challenge.difficulty.toUpperCase()}
              </Badge>
              {completedToday ? (
                <Badge variant="success" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                  Completed Today
                </Badge>
              ) : null}
            </div>
            <h2 className="text-xl font-bold text-[var(--text-primary)]">{challenge.title}</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              One shared daily challenge across all players. Complete before UTC midnight to keep
              your streak alive and earn {challenge.xpReward} base XP + streak bonus.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 shrink-0">
            <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Current Streak
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-lg font-mono font-bold text-[var(--text-primary)] tabular-nums">
                <Flame className="w-4 h-4 text-[var(--accent-warning)]" aria-hidden="true" />
                {streak.current}d
              </p>
            </div>
            <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Best Streak
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-lg font-mono font-bold text-[var(--text-primary)] tabular-nums">
                <Trophy className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
                {streak.longest}d
              </p>
            </div>
            <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5">
              <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                Next Reset
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-sm font-mono font-bold text-[var(--text-primary)] tabular-nums">
                <Clock className="w-4 h-4 text-[var(--text-secondary)]" aria-hidden="true" />
                {countdownText} UTC
              </p>
            </div>
          </div>
        </div>
      </Card>

      {startError ? (
        <ErrorState
          title="Could Not Start Daily Challenge"
          description={startError}
          onRetry={() => void handleStartDaily()}
          retryLabel="Try Again"
        />
      ) : null}

      {submitError && session && lastPayload ? (
        <ErrorState
          title="Daily Verification Failed"
          description={submitError}
          onRetry={() => void handleCompleteDaily(session.sessionId, lastPayload)}
          retryLabel="Retry Verification"
        />
      ) : null}

      {submitting ? (
        <Card padding="md" className="flex items-center gap-3 text-sm text-[var(--text-secondary)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Verifying daily challenge score and streak...</span>
        </Card>
      ) : null}

      {session ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-mono text-[var(--text-secondary)] tabular-nums">
              Pass: {session.requirements.minWpm}+ WPM • {session.requirements.minAccuracy}% Acc •{' '}
              {session.requirements.timeLimitSec}s limit
            </p>
            <Button variant="ghost" size="sm" onClick={() => void handleExitToOverview()}>
              Cancel Run
            </Button>
          </div>
          <TypingArena
            key={session.sessionId}
            title={`Daily Challenge — ${session.title}`}
            passage={session.passageText}
            timeLimitSec={session.requirements.timeLimitSec}
            minWpm={session.requirements.minWpm}
            minAccuracy={session.requirements.minAccuracy}
            variant="standard"
            disabled={submitting || result !== null}
            onComplete={(payload) => void handleCompleteDaily(session.sessionId, payload)}
            onRestart={() => void handleStartDaily()}
          />
        </div>
      ) : completedToday && todayCompletion ? (
        <Card padding="lg" className="border-[var(--accent-success)]/40">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[var(--accent-success)]" aria-hidden="true" />
                <h3 className="text-lg font-bold text-[var(--text-primary)]">
                  Today&apos;s Daily Challenge Completed!
                </h3>
              </div>
              <p className="text-sm text-[var(--text-secondary)]">
                Your verified run is recorded for {todayCompletion.dateKey}. Come back after UTC
                midnight ({countdownText}) for the next daily passage.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 shrink-0">
              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                <p className="text-[11px] uppercase text-[var(--text-muted)]">Net WPM</p>
                <p className="font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
                  {todayCompletion.wpm}
                </p>
              </div>
              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                <p className="text-[11px] uppercase text-[var(--text-muted)]">Accuracy</p>
                <p className="font-mono text-base font-bold text-[var(--text-primary)] tabular-nums">
                  {todayCompletion.accuracy}%
                </p>
              </div>
              <div className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                <p className="text-[11px] uppercase text-[var(--text-muted)]">XP Earned</p>
                <p className="font-mono text-base font-bold text-[var(--accent-primary)] tabular-nums">
                  +{todayCompletion.xpEarned}
                </p>
              </div>
            </div>
          </div>
        </Card>
      ) : (
        <Card padding="lg">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="space-y-2">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Ready for Today&apos;s Run
              </h3>
              <p className="text-sm text-[var(--text-secondary)] max-w-2xl">
                Topic: <span className="font-medium text-[var(--text-primary)]">{challenge.topic}</span>{' '}
                • {challenge.wordCount} words • Target{' '}
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {challenge.minWpm}+ WPM
                </span>{' '}
                at{' '}
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {challenge.minAccuracy}%+
                </span>{' '}
                accuracy within{' '}
                <span className="font-mono font-semibold text-[var(--text-primary)]">
                  {challenge.timeLimitSec}s
                </span>
                .
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <Target className="w-3.5 h-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>Failed attempts can be retried until you pass today&apos;s challenge.</span>
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              loading={starting}
              onClick={() => void handleStartDaily()}
              leftIcon={<Play className="w-4 h-4" />}
            >
              Start Daily Challenge
            </Button>
          </div>
        </Card>
      )}

      <Card padding="md">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Recent Daily Completions
            </h3>
          </div>
          <span className="text-xs text-[var(--text-muted)]">Last 10 UTC days</span>
        </div>

        {recentHistory.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)]">
            No completed daily challenges yet. Clear today&apos;s run to start your streak!
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {recentHistory.map((item) => (
              <div
                key={item.completionId}
                className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm"
              >
                <div className="flex items-center gap-3">
                  <Badge variant="neutral">{item.dateKey}</Badge>
                  <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                    {item.wpm} WPM
                  </span>
                  <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                    {item.accuracy}% acc
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant="warning" icon={<Flame className="w-3 h-3" />}>
                    {item.streakCountAfter}d streak
                  </Badge>
                  <span className="font-mono font-semibold text-[var(--accent-primary)] tabular-nums">
                    +{item.xpEarned} XP
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={result !== null && receipt === null}
        onClose={() => void handleExitToOverview()}
        title={
          result?.passed
            ? `Daily Challenge Cleared — ${result.dateKey}`
            : `Daily Challenge Failed — ${result?.dateKey ?? challenge.dateKey}`
        }
        description={
          result?.passed
            ? 'Your UTC daily streak and rewards have been saved.'
            : 'Target speed, accuracy, or time limit was not met. Retry to claim today\'s streak.'
        }
        maxWidthClass="max-w-xl"
      >
        {result ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {result.passed ? (
                <Badge variant="success" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                  Daily Cleared
                </Badge>
              ) : (
                <Badge variant="danger" icon={<XCircle className="w-3.5 h-3.5" />}>
                  Failed Attempt
                </Badge>
              )}
              <Badge variant="accent">+{result.xpEarned} XP Earned</Badge>
              {result.passed ? (
                <Badge variant="warning" icon={<Flame className="w-3.5 h-3.5" />}>
                  {result.streakCountAfter}-Day UTC Streak
                </Badge>
              ) : null}
              {result.streakBonusXp > 0 ? (
                <Badge variant="neutral">+{result.streakBonusXp} Streak Bonus XP</Badge>
              ) : null}
            </div>

            {result ? (() => {
              const year = result.dateKey.slice(0, 4) || '2026';
              const suffix =
                result.sessionId.replace(/[^a-zA-Z0-9]/g, '').slice(-10).toUpperCase() || 'DAILY';
              const dailyInstantReceipt: PerformanceReceipt = {
                receiptId: `TR-${year}-${suffix}`,
                sessionId: result.sessionId,
                playerDisplayName: user?.displayName ?? 'TypeRush Player',
                visibility: 'private',
                publicConsentAt: null,
                mode: 'daily',
                levelNumber: null,
                stageName: 'Daily Challenge',
                netWpm: result.metrics.netWpm,
                rawWpm: result.metrics.rawWpm,
                accuracy: result.metrics.accuracy,
                totalErrors: result.metrics.totalErrors,
                totalChars: result.metrics.typedChars,
                correctChars: result.metrics.correctChars,
                incorrectChars: result.metrics.incorrectChars,
                durationMs: result.metrics.elapsedMs,
                passed: result.passed,
                xpEarned: result.xpEarned,
                category: challenge.topic,
                difficulty: challenge.difficulty,
                isPersonalBest: false,
                previousBestWpm: null,
                achievementId: result.unlockedAchievements[0]?.achievementId ?? null,
                completedAt: `${result.dateKey}T00:00:00.000Z`,
                createdAt: `${result.dateKey}T00:00:00.000Z`,
              };

              return (
                <>
                  <ReceiptCard ref={dailyReceiptRef} receipt={dailyInstantReceipt} />

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={exportingKind === 'png'}
                      leftIcon={<Download className="w-3.5 h-3.5" />}
                      onClick={async () => {
                        if (!dailyReceiptRef.current) return;
                        setExportingKind('png');
                        try {
                          await exportReceiptAsPng(
                            dailyReceiptRef.current,
                            dailyInstantReceipt.receiptId,
                          );
                          showToast({ title: 'E-Receipt PNG Downloaded', variant: 'success' });
                        } finally {
                          setExportingKind(null);
                        }
                      }}
                    >
                      Download PNG
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={exportingKind === 'pdf'}
                      leftIcon={<FileText className="w-3.5 h-3.5" />}
                      onClick={async () => {
                        if (!dailyReceiptRef.current) return;
                        setExportingKind('pdf');
                        try {
                          await exportReceiptAsPdf(dailyReceiptRef.current, dailyInstantReceipt);
                          showToast({ title: 'E-Receipt PDF Downloaded', variant: 'success' });
                        } finally {
                          setExportingKind(null);
                        }
                      }}
                    >
                      Download PDF
                    </Button>
                  </div>
                </>
              );
            })() : null}

            {result.reasons.length > 0 ? (
              <div className="rounded-[var(--radius-sm)] border border-[var(--accent-danger)]/30 bg-[var(--accent-danger)]/5 p-3">
                <p className="text-xs font-semibold text-[var(--accent-danger)] uppercase mb-1">
                  Why This Attempt Failed
                </p>
                <ul className="list-disc pl-4 space-y-1 text-sm text-[var(--text-secondary)]">
                  {result.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {result.unlockedAchievements.length > 0 ? (
              <div className="rounded-[var(--radius-sm)] border border-[var(--accent-success)]/30 bg-[var(--accent-success)]/5 p-3 space-y-1.5">
                <p className="text-xs font-semibold text-[var(--accent-success)] uppercase flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Unlocked Achievements
                </p>
                <div className="flex flex-wrap gap-2">
                  {result.unlockedAchievements.map((ach) => (
                    <Badge key={ach.achievementId} variant="success">
                      {ach.title} (+{ach.xpAwarded} XP)
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {result ? (
                <Button
                  variant="secondary"
                  loading={loadingReceipt}
                  onClick={() => void openReceiptForSession(result.sessionId)}
                  leftIcon={<Receipt className="w-4 h-4" />}
                >
                  View E-Receipt
                </Button>
              ) : null}
              {!result.passed ? (
                <Button
                  variant="primary"
                  onClick={() => void handleStartDaily()}
                  leftIcon={<RotateCcw className="w-4 h-4" />}
                >
                  Retry Daily Challenge
                </Button>
              ) : null}
              <Button variant="secondary" onClick={() => void handleExitToOverview()}>
                Back to Daily Overview
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <ReceiptModal
        open={receipt !== null}
        receipt={receipt}
        onClose={closeReceipt}
        onUpdateVisibility={handleUpdateVisibility}
      />
    </div>
  );
}
