import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CompleteGameInput,
  CompleteGameResponse,
  StartGameInput,
  StartGameResponse,
  TypingSubmissionPayload,
} from '@shared/index';
import { ArrowLeft, Loader2, Shield, Target } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useToast } from '@/app/providers/useToast';
import { Badge, Button, Card, ErrorState, SkeletonCard } from '@/components/common';
import { BossChallengeBanner, TypingArena } from '@/components/game';
import { SessionResultModal } from '@/components/levels';
import { ReceiptModal } from '@/components/receipts';
import { useSessionReceiptModal } from '@/components/receipts/useSessionReceiptModal';
import { useAudio } from '@/features/audio/useAudio';
import { useAuth } from '@/features/authentication/useAuth';
import { completeGameSession, startGameSession } from '@/services/api/gameApi';

interface PlayLevelPageProps {
  startSession?: (input: StartGameInput) => Promise<StartGameResponse>;
  completeSession?: (input: CompleteGameInput) => Promise<CompleteGameResponse>;
}

function PlayLevelSession({
  levelNumber,
  startSession,
  completeSession,
}: {
  levelNumber: number;
  startSession: (input: StartGameInput) => Promise<StartGameResponse>;
  completeSession: (input: CompleteGameInput) => Promise<CompleteGameResponse>;
}) {
  const navigate = useNavigate();
  const { user, updateLocalProgress } = useAuth();
  const { startBackgroundMusic, playGameOver, resumeAfterGameOver, playSfx } = useAudio();
  const { showToast } = useToast();
  const {
    receipt,
    loadingReceipt,
    openReceiptForSession,
    handleUpdateVisibility,
    closeReceipt,
  } = useSessionReceiptModal();

  const [session, setSession] = useState<StartGameResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lastPayload, setLastPayload] = useState<TypingSubmissionPayload | null>(null);
  const [result, setResult] = useState<CompleteGameResponse | null>(null);

  const startSessionRef = useRef(startSession);
  const completeSessionRef = useRef(completeSession);
  const startBgmRef = useRef(startBackgroundMusic);

  useEffect(() => {
    startSessionRef.current = startSession;
    completeSessionRef.current = completeSession;
    startBgmRef.current = startBackgroundMusic;
  }, [startSession, completeSession, startBackgroundMusic]);

  useEffect(() => {
    let active = true;
    void startBgmRef.current();

    startSessionRef
      .current({ mode: 'campaign', levelNumber })
      .then((started) => {
        if (!active) return;
        setSession(started);
        setErrorMessage(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to start level session.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [levelNumber]);

  const launchFreshSession = useCallback(async () => {
    await resumeAfterGameOver();
    setLoading(true);
    setErrorMessage(null);
    setSubmitError(null);
    setResult(null);
    setLastPayload(null);

    try {
      const started = await startSessionRef.current({ mode: 'campaign', levelNumber });
      setSession(started);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to start level session.');
    } finally {
      setLoading(false);
    }
  }, [levelNumber, resumeAfterGameOver]);

  const submitRun = useCallback(
    async (sessionId: string, payload: TypingSubmissionPayload, isBoss: boolean) => {
      setSubmitting(true);
      setSubmitError(null);
      setLastPayload(payload);

      try {
        const res = await completeSessionRef.current({
          sessionId,
          ...payload,
        });
        setResult(res);
        updateLocalProgress(res.updatedProgress);

        if (res.passed) {
          void playSfx(isBoss ? 'bossVictory' : 'levelComplete');
          if (res.unlockedNextLevel) {
            void playSfx('levelUnlock');
            showToast({
              title: `Level ${res.nextLevelNumber} Unlocked!`,
              description: `Earned +${res.totalXpAwarded} XP.`,
              variant: 'success',
            });
          }
          if (res.newlyUnlockedAchievements.length > 0) {
            void playSfx('achievement');
            showToast({
              title: 'Achievement Unlocked!',
              description: res.newlyUnlockedAchievements.map((a) => a.title).join(', '),
              variant: 'success',
            });
          }
        } else {
          await playGameOver(res.sessionId);
        }
      } catch (err) {
        setSubmitError(
          err instanceof Error ? err.message : 'Unable to verify completion with server.',
        );
      } finally {
        setSubmitting(false);
      }
    },
    [playGameOver, playSfx, showToast, updateLocalProgress],
  );

  const handleBackToCampaign = async () => {
    await resumeAfterGameOver();
    navigate('/levels');
  };

  const handleNextLevel = async (nextLevelNumber: number) => {
    await resumeAfterGameOver();
    navigate(`/play/${nextLevelNumber}`);
  };

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Starting level">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  if (errorMessage || !session) {
    return (
      <div className="space-y-4">
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<ArrowLeft className="w-4 h-4" />}
          onClick={() => void handleBackToCampaign()}
        >
          Back to Campaign
        </Button>
        <ErrorState
          title="Cannot Start Level"
          description={errorMessage ?? 'Level session could not be initialized.'}
          onRetry={() => void launchFreshSession()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Card padding="md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeft className="w-4 h-4" />}
              onClick={() => void handleBackToCampaign()}
            >
              Campaign
            </Button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="accent">
                  Stage {session.stage}: {session.stageName}
                </Badge>
                <Badge variant={session.isBoss ? 'boss' : 'neutral'}>
                  {session.isBoss ? 'Boss ' : ''}Level {session.levelNumber}
                </Badge>
                {session.isBoss ? (
                  <Badge variant="boss" icon={<Shield className="w-3 h-3" />}>
                    Stage Gatekeeper
                  </Badge>
                ) : null}
              </div>
              <h2 className="mt-1 text-lg font-bold text-[var(--text-primary)] truncate">
                {session.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono text-[var(--text-secondary)] tabular-nums">
            <Target className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <span>
              Pass: {session.requirements.minWpm}+ WPM • {session.requirements.minAccuracy}% Acc
              {session.requirements.timeLimitSec
                ? ` • ${session.requirements.timeLimitSec}s limit`
                : ''}
            </span>
          </div>
        </div>
      </Card>

      {submitError && lastPayload ? (
        <ErrorState
          title="Score Verification Failed"
          description={submitError}
          onRetry={() => void submitRun(session.sessionId, lastPayload, session.isBoss)}
          retryLabel="Retry Verification"
        />
      ) : null}

      {submitting ? (
        <Card padding="md" className="flex items-center gap-3 text-sm text-[var(--text-secondary)]">
          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Verifying typing performance and progression on server...</span>
        </Card>
      ) : null}

      {session.isBoss ? (
        <BossChallengeBanner
          stage={session.stage}
          stageName={session.stageName}
          levelNumber={session.levelNumber}
          title={session.title}
          minWpm={session.requirements.minWpm}
          minAccuracy={session.requirements.minAccuracy}
          timeLimitSec={session.requirements.timeLimitSec}
          passageSource={session.passageSource}
        />
      ) : null}

      <TypingArena
        key={session.sessionId}
        title={`Level ${session.levelNumber}: ${session.title}`}
        passage={session.passageText}
        timeLimitSec={session.requirements.timeLimitSec}
        minWpm={session.requirements.minWpm}
        minAccuracy={session.requirements.minAccuracy}
        variant={session.isBoss ? 'boss' : 'standard'}
        disabled={submitting || result !== null}
        onComplete={(payload) => void submitRun(session.sessionId, payload, session.isBoss)}
        onRestart={() => void launchFreshSession()}
      />

      <SessionResultModal
        open={result !== null && receipt === null}
        result={result}
        levelTitle={session.title}
        mode={session.mode}
        levelNumber={session.levelNumber}
        stageName={session.stageName}
        category={session.stageName}
        playerDisplayName={user?.displayName ?? 'TypeRush Player'}
        onRetry={() => void launchFreshSession()}
        onNextLevel={(nextLvl) => void handleNextLevel(nextLvl)}
        onBackToCampaign={() => void handleBackToCampaign()}
        onViewReceipt={
          result ? () => void openReceiptForSession(result.sessionId) : undefined
        }
        loadingReceipt={loadingReceipt}
      />

      <ReceiptModal
        open={receipt !== null}
        receipt={receipt}
        onClose={closeReceipt}
        onUpdateVisibility={handleUpdateVisibility}
      />
    </div>
  );
}

export function PlayLevelPage({
  startSession = startGameSession,
  completeSession = completeGameSession,
}: PlayLevelPageProps) {
  const { levelNumber } = useParams();
  const navigate = useNavigate();
  const parsedLevel = Number(levelNumber);

  if (!Number.isInteger(parsedLevel) || parsedLevel < 1 || parsedLevel > 25) {
    return (
      <ErrorState
        title="Invalid Level"
        description="Please choose a valid level between 1 and 25 from the Campaign Map."
        onRetry={() => navigate('/levels')}
        retryLabel="Go to Campaign"
      />
    );
  }

  return (
    <PlayLevelSession
      key={parsedLevel}
      levelNumber={parsedLevel}
      startSession={startSession}
      completeSession={completeSession}
    />
  );
}
