import { useEffect, useRef, useState } from 'react';
import {
  getCuratedPassageForLevel,
  type CompleteGameInput,
  type CompleteGameResponse,
  type GeneratedPassageResponse,
  type GeneratePassageRequest,
  type LevelDifficulty,
  type PassageLength,
  type RecommendDifficultyResponse,
  type StartGameInput,
  type StartGameResponse,
  type TypingSubmissionPayload,
} from '@shared/index';
import { Play, RotateCcw, Sparkles, WifiOff } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useToast } from '@/app/providers/useToast';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ErrorState,
} from '@/components/common';
import { TypingArena } from '@/components/game';
import { SessionResultModal } from '@/components/levels';
import { ReceiptModal } from '@/components/receipts';
import { useSessionReceiptModal } from '@/components/receipts/useSessionReceiptModal';
import { useAudio } from '@/features/audio/useAudio';
import { useAuth } from '@/features/authentication/useAuth';
import { AdaptiveRecommendationCard } from '@/features/gemini-ai/AdaptiveRecommendationCard';
import {
  AiModeConfigurator,
  type SelectableAiMode,
} from '@/features/gemini-ai/AiModeConfigurator';
import { generateAiPassage, recommendAiDifficulty } from '@/services/api/aiApi';
import { completeGameSession, startGameSession } from '@/services/api/gameApi';

interface AiArenaPageProps {
  generatePassage?: (input: GeneratePassageRequest) => Promise<GeneratedPassageResponse>;
  recommendDifficulty?: () => Promise<RecommendDifficultyResponse>;
  startSession?: (input: StartGameInput) => Promise<StartGameResponse>;
  completeSession?: (input: CompleteGameInput) => Promise<CompleteGameResponse>;
}

export function AiArenaPage({
  generatePassage = generateAiPassage,
  recommendDifficulty = recommendAiDifficulty,
  startSession = startGameSession,
  completeSession = completeGameSession,
}: AiArenaPageProps) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { user, updateLocalProgress } = useAuth();
  const { startBackgroundMusic, playGameOver, resumeAfterGameOver, playSfx } = useAudio();
  const {
    receipt,
    loadingReceipt,
    openReceiptForSession,
    handleUpdateVisibility,
    closeReceipt,
  } = useSessionReceiptModal();

  const [mode, setMode] = useState<SelectableAiMode>('ai_my_choice');
  const [difficulty, setDifficulty] = useState<LevelDifficulty>('intermediate');
  const [length, setLength] = useState<PassageLength>('medium');

  const [recommendation, setRecommendation] = useState<RecommendDifficultyResponse | null>(null);
  const [recLoading, setRecLoading] = useState(true);

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [generatedPassage, setGeneratedPassage] = useState<GeneratedPassageResponse | null>(null);
  const [offlinePassage, setOfflinePassage] = useState<string | null>(null);

  const [activeSession, setActiveSession] = useState<StartGameResponse | null>(null);
  const [startingRun, setStartingRun] = useState(false);
  const [submittingRun, setSubmittingRun] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [result, setResult] = useState<CompleteGameResponse | null>(null);

  const recFnRef = useRef(recommendDifficulty);
  useEffect(() => {
    recFnRef.current = recommendDifficulty;
  }, [recommendDifficulty]);

  useEffect(() => {
    let active = true;
    recFnRef
      .current()
      .then((res) => {
        if (!active) return;
        setRecommendation(res);
      })
      .catch(() => {
        // Non-blocking: recommendation panel stays hidden if unavailable
      })
      .finally(() => {
        if (active) setRecLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleGenerate = async (request: GeneratePassageRequest) => {
    setGenerating(true);
    setGenError(null);
    setOfflinePassage(null);
    setActiveSession(null);
    setResult(null);

    try {
      const res = await generatePassage(request);
      setGeneratedPassage(res);
    } catch (err) {
      setGeneratedPassage(null);
      setGenError(
        err instanceof Error
          ? err.message
          : 'Unable to generate passage with Gemini AI. Please retry.',
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleUseOfflineFallback = () => {
    setOfflinePassage(getCuratedPassageForLevel(6));
    setGeneratedPassage(null);
    setActiveSession(null);
    setResult(null);
  };

  const handleStartAiRun = async () => {
    if (!generatedPassage) return;
    setStartingRun(true);
    setRunError(null);
    setResult(null);
    await resumeAfterGameOver();
    void startBackgroundMusic();

    try {
      const started = await startSession({
        mode: generatedPassage.mode === 'boss' ? 'ai_choice' : generatedPassage.mode,
        passageId: generatedPassage.passageId,
      });
      setActiveSession(started);
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Unable to start AI typing session.');
    } finally {
      setStartingRun(false);
    }
  };

  const handleCompleteAiRun = async (sessionId: string, payload: TypingSubmissionPayload) => {
    setSubmittingRun(true);
    setRunError(null);
    try {
      const completed = await completeSession({ sessionId, ...payload });
      setResult(completed);
      updateLocalProgress(completed.updatedProgress);

      if (completed.passed) {
        void playSfx('levelComplete');
        if (completed.newlyUnlockedAchievements.length > 0) {
          void playSfx('achievement');
        }
        showToast({
          title: 'AI Session Completed!',
          description: `${completed.metrics.netWpm} WPM • +${completed.totalXpAwarded} XP`,
          variant: 'success',
        });
      } else {
        await playGameOver(completed.sessionId);
      }
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Unable to verify AI session.');
    } finally {
      setSubmittingRun(false);
    }
  };

  const handleRetryAiRun = async () => {
    await resumeAfterGameOver();
    await handleStartAiRun();
  };

  const handleExitToStudio = async () => {
    await resumeAfterGameOver();
    setActiveSession(null);
    setResult(null);
  };

  return (
    <div className="space-y-6">
      <AdaptiveRecommendationCard
        recommendation={recommendation}
        loading={recLoading}
        onApply={(recDiff, recLen) => {
          setDifficulty(recDiff);
          setLength(recLen);
          showToast({
            title: 'Recommendation Applied',
            description: `Configured ${recDiff} difficulty (${recLen} passage).`,
            variant: 'info',
          });
        }}
      />

      {!activeSession && !offlinePassage ? (
        <AiModeConfigurator
          mode={mode}
          difficulty={difficulty}
          length={length}
          generating={generating}
          errorMessage={genError}
          onModeChange={setMode}
          onDifficultyChange={setDifficulty}
          onLengthChange={setLength}
          onGenerate={handleGenerate}
          onUseOfflineFallback={handleUseOfflineFallback}
        />
      ) : null}

      {generatedPassage && !activeSession ? (
        <Card>
          <CardHeader>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="accent" icon={<Sparkles className="w-3 h-3" />}>
                  Gemini AI • {generatedPassage.modelUsed}
                </Badge>
                <Badge variant="neutral" className="capitalize">
                  {generatedPassage.difficulty}
                </Badge>
                <Badge variant="neutral" className="capitalize">
                  {generatedPassage.writingStyle}
                </Badge>
                <Badge variant="neutral">{generatedPassage.wordCount} words</Badge>
              </div>
              <CardTitle className="mt-2">{generatedPassage.title}</CardTitle>
              <CardDescription>Topic: {generatedPassage.topic}</CardDescription>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <p className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4 font-mono text-sm text-[var(--text-primary)] leading-relaxed">
              {generatedPassage.passageText}
            </p>

            {runError ? <ErrorState title="Session Error" description={runError} /> : null}

            <div className="flex flex-wrap items-center justify-end gap-2.5">
              <Button
                variant="secondary"
                size="md"
                leftIcon={<RotateCcw className="w-4 h-4" />}
                onClick={() => setGeneratedPassage(null)}
              >
                Change Prompt
              </Button>
              <Button
                variant="primary"
                size="lg"
                loading={startingRun}
                leftIcon={<Play className="w-4 h-4" />}
                onClick={() => void handleStartAiRun()}
              >
                Start Typing Challenge
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {activeSession ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <Badge variant="accent" icon={<Sparkles className="w-3 h-3" />}>
              Gemini AI Session ({generatedPassage?.modelUsed ?? 'Verified'})
            </Badge>
            <Button variant="secondary" size="sm" onClick={() => void handleExitToStudio()}>
              Back to AI Studio
            </Button>
          </div>

          {runError ? <ErrorState title="Submission Error" description={runError} /> : null}

          <TypingArena
            key={activeSession.sessionId}
            title={activeSession.title}
            passage={activeSession.passageText}
            minWpm={activeSession.requirements.minWpm}
            minAccuracy={activeSession.requirements.minAccuracy}
            disabled={submittingRun || result !== null}
            onComplete={(payload) => void handleCompleteAiRun(activeSession.sessionId, payload)}
            onRestart={() => void handleRetryAiRun()}
          />

          <SessionResultModal
            open={result !== null && receipt === null}
            result={result}
            levelTitle={activeSession.title}
            mode={activeSession.mode}
            category={generatedPassage?.topic ?? activeSession.title}
            difficulty={generatedPassage?.difficulty ?? difficulty}
            playerDisplayName={user?.displayName ?? 'TypeRush Player'}
            onRetry={() => void handleRetryAiRun()}
            onNextLevel={() => navigate('/levels')}
            onBackToCampaign={() => void handleExitToStudio()}
            onViewReceipt={
              result ? () => void openReceiptForSession(result.sessionId) : undefined
            }
            loadingReceipt={loadingReceipt}
          />
        </div>
      ) : null}

      <ReceiptModal
        open={receipt !== null}
        receipt={receipt}
        onClose={closeReceipt}
        onUpdateVisibility={handleUpdateVisibility}
      />

      {offlinePassage ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge variant="warning" icon={<WifiOff className="w-3 h-3" />}>
              Offline Curated Practice (Non-AI • Unranked)
            </Badge>
            <Button variant="secondary" size="sm" onClick={() => setOfflinePassage(null)}>
              Return to Gemini Studio
            </Button>
          </div>
          <TypingArena title="Offline Curated Practice" passage={offlinePassage} />
        </div>
      ) : null}
    </div>
  );
}
