import { useRef, useState } from 'react';
import type {
  CompleteGameResponse,
  PerformanceReceipt,
  TypingSessionMode,
} from '@shared/index';
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileText,
  Receipt,
  RotateCcw,
  Sparkles,
  Trophy,
  XCircle,
} from 'lucide-react';
import { useToast } from '@/app/providers/useToast';
import { Badge, Button, Modal } from '@/components/common';
import { ReceiptCard } from '@/components/receipts';
import { exportReceiptAsPdf, exportReceiptAsPng } from '@/services/receipts/receiptExport';

interface SessionResultModalProps {
  open: boolean;
  result: CompleteGameResponse | null;
  levelTitle: string;
  mode?: TypingSessionMode;
  levelNumber?: number | null;
  stageName?: string | null;
  category?: string | null;
  difficulty?: string | null;
  playerDisplayName?: string;
  onRetry: () => void;
  onNextLevel: (nextLevelNumber: number) => void;
  onBackToCampaign: () => void;
  onViewReceipt?: () => void;
  loadingReceipt?: boolean;
}

export function SessionResultModal({
  open,
  result,
  levelTitle,
  mode = 'campaign',
  levelNumber = null,
  stageName = null,
  category = null,
  difficulty = null,
  playerDisplayName = 'TypeRush Player',
  onRetry,
  onNextLevel,
  onBackToCampaign,
  onViewReceipt,
  loadingReceipt = false,
}: SessionResultModalProps) {
  const { showToast } = useToast();
  const receiptRef = useRef<HTMLDivElement | null>(null);
  const [exportingKind, setExportingKind] = useState<'png' | 'pdf' | null>(null);

  if (!result) return null;

  const year = result.updatedProgress.updatedAt.slice(0, 4) || '2026';
  const suffix = result.sessionId.replace(/[^a-zA-Z0-9]/g, '').slice(-10).toUpperCase() || 'SESSION';
  const instantReceipt: PerformanceReceipt = {
    receiptId: `TR-${year}-${suffix}`,
    sessionId: result.sessionId,
    playerDisplayName,
    visibility: 'private',
    publicConsentAt: null,
    mode,
    levelNumber,
    stageName,
    netWpm: result.metrics.netWpm,
    rawWpm: result.metrics.rawWpm,
    accuracy: result.metrics.accuracy,
    totalErrors: result.metrics.totalErrors,
    totalChars: result.metrics.typedChars,
    correctChars: result.metrics.correctChars,
    incorrectChars: result.metrics.incorrectChars,
    durationMs: result.metrics.elapsedMs,
    passed: result.passed,
    xpEarned: result.totalXpAwarded,
    category: category ?? stageName ?? levelTitle,
    difficulty,
    isPersonalBest: result.isNewPersonalBest,
    previousBestWpm: result.isNewPersonalBest ? result.updatedProgress.bestWpm : null,
    achievementId: result.newlyUnlockedAchievements[0]?.achievementId ?? null,
    completedAt: result.updatedProgress.updatedAt,
    createdAt: result.updatedProgress.updatedAt,
  };

  const handleDownloadPng = async () => {
    if (!receiptRef.current) return;
    setExportingKind('png');
    try {
      await exportReceiptAsPng(receiptRef.current, instantReceipt.receiptId);
      showToast({ title: 'E-Receipt PNG Downloaded', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Export Failed',
        description: err instanceof Error ? err.message : 'Unable to export PNG.',
        variant: 'error',
      });
    } finally {
      setExportingKind(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!receiptRef.current) return;
    setExportingKind('pdf');
    try {
      await exportReceiptAsPdf(receiptRef.current, instantReceipt);
      showToast({ title: 'E-Receipt PDF Downloaded', variant: 'success' });
    } catch (err) {
      showToast({
        title: 'Export Failed',
        description: err instanceof Error ? err.message : 'Unable to export PDF.',
        variant: 'error',
      });
    } finally {
      setExportingKind(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onBackToCampaign}
      title={result.passed ? `Level Cleared — ${levelTitle}` : `Challenge Failed — ${levelTitle}`}
      description={
        result.passed
          ? 'Your Official E-Receipt has been verified and saved to Cloud Firestore.'
          : 'Game Over — review your Official E-Receipt below and retry when ready.'
      }
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {result.passed ? (
            <Badge variant="success" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
              Verified Pass
            </Badge>
          ) : (
            <Badge variant="danger" icon={<XCircle className="w-3.5 h-3.5" />}>
              Failed Attempt
            </Badge>
          )}
          <Badge variant="accent">+{result.totalXpAwarded} XP Earned</Badge>
          {result.unlockedNextLevel && result.nextLevelNumber ? (
            <Badge variant="success" icon={<Sparkles className="w-3.5 h-3.5" />}>
              Level {result.nextLevelNumber} Unlocked!
            </Badge>
          ) : null}
          {result.isNewPersonalBest ? (
            <Badge variant="warning">New Personal Best!</Badge>
          ) : null}
        </div>

        <ReceiptCard ref={receiptRef} receipt={instantReceipt} />

        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={exportingKind === 'png'}
            leftIcon={<Download className="w-3.5 h-3.5" />}
            onClick={() => void handleDownloadPng()}
          >
            Download PNG
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={exportingKind === 'pdf'}
            leftIcon={<FileText className="w-3.5 h-3.5" />}
            onClick={() => void handleDownloadPdf()}
          >
            Download PDF
          </Button>
          {onViewReceipt ? (
            <Button
              variant="secondary"
              size="sm"
              loading={loadingReceipt}
              leftIcon={<Receipt className="w-3.5 h-3.5" />}
              onClick={onViewReceipt}
            >
              Share E-Receipt
            </Button>
          ) : null}
        </div>

        {!result.passed && result.failureReasons.length > 0 ? (
          <div
            role="alert"
            className="rounded-[var(--radius-md)] border border-[var(--semantic-danger)]/35 bg-rose-500/10 p-3.5 text-xs space-y-1"
          >
            <p className="font-semibold text-[var(--semantic-danger)]">Why it did not pass:</p>
            <ul className="list-disc pl-4 space-y-0.5 text-[var(--text-secondary)]">
              {result.failureReasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {result.passed ? (
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs text-[var(--text-secondary)] flex flex-wrap gap-4 font-mono tabular-nums">
            <span>Base XP: +{result.xpBreakdown.baseXp}</span>
            {result.xpBreakdown.stageBossBonusXp > 0 ? (
              <span>Stage Boss Bonus: +{result.xpBreakdown.stageBossBonusXp}</span>
            ) : null}
            {result.xpBreakdown.personalBestBonusXp > 0 ? (
              <span>Personal Best Bonus: +{result.xpBreakdown.personalBestBonusXp}</span>
            ) : null}
            {result.xpBreakdown.achievementBonusXp > 0 ? (
              <span>Achievements Bonus: +{result.xpBreakdown.achievementBonusXp}</span>
            ) : null}
          </div>
        ) : null}

        {result.newlyUnlockedAchievements.length > 0 ? (
          <div className="rounded-[var(--radius-md)] border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[var(--semantic-warning)]">
              <Trophy className="w-4 h-4" aria-hidden="true" />
              <span>Achievements Unlocked!</span>
            </div>
            <ul className="space-y-1.5">
              {result.newlyUnlockedAchievements.map((ach) => (
                <li
                  key={ach.achievementId}
                  className="flex items-center justify-between text-xs text-[var(--text-primary)]"
                >
                  <span className="font-semibold">{ach.title}</span>
                  <Badge variant="accent" size="sm">
                    +{ach.xpAwarded} XP
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="pt-2 flex flex-wrap items-center justify-end gap-2.5">
          <Button variant="secondary" size="sm" onClick={onBackToCampaign}>
            Back to Campaign
          </Button>
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
            onClick={onRetry}
          >
            Retry Level
          </Button>
          {result.passed && result.nextLevelNumber ? (
            <Button
              variant="primary"
              size="sm"
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
              onClick={() => onNextLevel(result.nextLevelNumber!)}
            >
              Play Level {result.nextLevelNumber}
            </Button>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
