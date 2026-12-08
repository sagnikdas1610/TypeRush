import { forwardRef, useMemo } from 'react';
import type { PerformanceReceipt } from '@shared/index';
import { Crown, Trophy, XCircle } from 'lucide-react';

export interface ReceiptCardProps {
  receipt: PerformanceReceipt;
}

function formatModeText(receipt: PerformanceReceipt): string {
  switch (receipt.mode) {
    case 'boss':
      return receipt.levelNumber !== null
        ? `BOSS • LEVEL ${receipt.levelNumber}`
        : 'BOSS CHALLENGE';
    case 'daily':
      return 'DAILY CHALLENGE';
    case 'ai_my_choice':
      return 'AI MY CHOICE';
    case 'ai_choice':
      return 'AI CHOICE';
    case 'ai_custom':
      return 'CUSTOM WRITING';
    default:
      return receipt.levelNumber !== null
        ? `CAMPAIGN • LEVEL ${receipt.levelNumber}`
        : 'CAMPAIGN RUN';
  }
}

function formatCategoryText(receipt: PerformanceReceipt): string {
  const raw = receipt.category ?? receipt.stageName ?? 'GENERAL';
  return raw.toUpperCase();
}

function formatDifficultyText(receipt: PerformanceReceipt): string {
  if (receipt.difficulty && receipt.difficulty.trim()) {
    return receipt.difficulty.toUpperCase();
  }
  if (receipt.levelNumber !== null) {
    if (receipt.levelNumber <= 5) return 'BEGINNER';
    if (receipt.levelNumber <= 10) return 'INTERMEDIATE';
    if (receipt.levelNumber <= 15) return 'ADVANCED';
    if (receipt.levelNumber <= 20) return 'EXPERT';
    return 'MASTER';
  }
  return 'MEDIUM';
}

function formatReceiptDate(iso: string): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return 'VERIFIED RUN';
  const d = new Date(ms);
  const day = String(d.getDate()).padStart(2, '0');
  const month = d.toLocaleString('en-US', { month: 'short' }).toUpperCase();
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year} • ${hours}:${mins}`;
}

function buildBarcodeBars(seed: string): Array<{ x: number; w: number }> {
  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 4;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let i = 0; i < 34; i += 1) {
    hash = Math.imul(hash ^ (i + 7), 16777619) >>> 0;
    const width = (hash % 3) + 1;
    const gap = ((hash >>> 3) % 3) + 1.5;
    bars.push({ x: cursor, w: width });
    cursor += width + gap;
    if (cursor > 192) break;
  }
  return bars;
}

export const ReceiptCard = forwardRef<HTMLDivElement, ReceiptCardProps>(function ReceiptCard(
  { receipt },
  ref,
) {
  const isPersonalBest = Boolean(receipt.isPersonalBest);
  const previousBest =
    typeof receipt.previousBestWpm === 'number' ? receipt.previousBestWpm : null;
  const improvement =
    previousBest !== null ? Math.round((receipt.netWpm - previousBest) * 10) / 10 : null;
  const initial = (receipt.playerDisplayName.trim()[0] ?? 'T').toUpperCase();
  const achievementLabel = (receipt.achievementId ?? `PR-${receipt.receiptId.slice(-8)}`).toUpperCase();

  const barcodeBars = useMemo(() => buildBarcodeBars(receipt.receiptId), [receipt.receiptId]);

  const highlightBannerText = isPersonalBest
    ? 'NEW PERSONAL RECORD!'
    : receipt.passed
      ? 'CHALLENGE CLEARED!'
      : 'GAME OVER — TRY AGAIN';

  const statusText = isPersonalBest
    ? 'RECORD ACHIEVED'
    : receipt.passed
      ? 'VERIFIED PASS'
      : 'GAME OVER';

  const sealText = isPersonalBest
    ? 'RECORD SEAL'
    : receipt.passed
      ? 'VERIFIED SEAL'
      : 'GAME OVER';

  return (
    <div
      ref={ref}
      className="mx-auto w-full max-w-[430px] overflow-hidden rounded-2xl border border-[#E5DEC9] bg-[#FFFEFA] text-[#1E242B] shadow-md font-mono"
    >
      {/* Header Brand & Seal */}
      <div className="flex items-center justify-between gap-3 border-b border-dashed border-[#DDD5C1] px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F59E0B] text-[#1E242B] shadow-xs">
            <Crown className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-extrabold tracking-wide text-[#111827] leading-tight">
              TYPERUSH
            </p>
            <p className="text-[10px] tracking-[0.14em] text-[#6B7280] uppercase">
              OFFICIAL E-RECEIPT
            </p>
          </div>
        </div>

        <span
          className={`rounded-md border px-2.5 py-1 text-[10px] font-bold tracking-[0.1em] uppercase ${
            receipt.passed
              ? 'border-[#F2D399] bg-[#FEF3C7] text-[#92400E]'
              : 'border-[#FCA5A5] bg-[#FEE2E2] text-[#991B1B]'
          }`}
        >
          {sealText}
        </span>
      </div>

      {/* Centered Receipt Title & Record Pill */}
      <div className="px-6 pt-5 pb-4 text-center space-y-2.5">
        <p className="text-xs font-semibold tracking-[0.22em] text-[#374151] uppercase">
          PERFORMANCE RECEIPT
        </p>
        <div
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-[11px] font-bold tracking-[0.06em] uppercase ${
            receipt.passed
              ? 'border-[#F3D7A4] bg-[#FEF4E1] text-[#B45309]'
              : 'border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C]'
          }`}
        >
          {receipt.passed ? (
            <Trophy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{highlightBannerText}</span>
        </div>
      </div>

      {/* Metadata Rows */}
      <div className="space-y-2 border-b border-dashed border-[#DDD5C1] px-6 pb-4 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#6B7280]">RECEIPT ID:</span>
          <span className="font-bold text-[#111827] tabular-nums">{receipt.receiptId}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#6B7280]">ACHIEVEMENT ID:</span>
          <span className="font-bold text-[#B45309] tabular-nums">{achievementLabel}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#6B7280]">PLAYER:</span>
          <span className="inline-flex items-center gap-1.5 font-bold text-[#111827]">
            <span
              aria-hidden="true"
              className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#0F766E] text-[9px] font-bold text-white"
            >
              {initial}
            </span>
            {receipt.playerDisplayName}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#6B7280]">DATE:</span>
          <span className="font-semibold text-[#111827] tabular-nums">
            {formatReceiptDate(receipt.completedAt || receipt.createdAt)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#6B7280]">MODE:</span>
          <span className="font-semibold text-[#111827]">{formatModeText(receipt)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#6B7280]">CATEGORY:</span>
          <span className="font-semibold text-[#111827] truncate max-w-[210px] text-right">
            {formatCategoryText(receipt)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#6B7280]">DIFFICULTY:</span>
          <span className="font-semibold text-[#111827]">{formatDifficultyText(receipt)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[#6B7280]">DURATION:</span>
          <span className="font-semibold text-[#111827] tabular-nums">
            {Math.max(1, Math.round(receipt.durationMs / 1000))} SECONDS
          </span>
        </div>
      </div>

      {/* Telemetry Breakdown */}
      <div className="px-6 py-4 space-y-2.5 text-xs">
        <div className="flex items-center justify-between border-b border-dashed border-[#DDD5C1] pb-2 text-[10px] tracking-[0.12em] text-[#6B7280] uppercase">
          <span>TELEMETRY METRIC</span>
          <span>VERIFIED VALUE</span>
        </div>

        <div className="flex items-baseline justify-between pt-1">
          <span className="text-xs font-extrabold tracking-wide text-[#111827] uppercase">
            FINAL WPM
          </span>
          <span className="text-3xl font-extrabold text-[#B45309] tabular-nums leading-none">
            {receipt.netWpm}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-[#374151]">RAW WPM</span>
          <span className="font-bold text-[#111827] tabular-nums">{receipt.rawWpm}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#374151]">ACCURACY</span>
          <span className="font-bold text-[#059669] tabular-nums">{receipt.accuracy}%</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#374151]">TOTAL ERRORS</span>
          <span className="font-bold text-[#DC2626] tabular-nums">{receipt.totalErrors}</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[#374151]">CHARACTERS TYPED</span>
          <span className="font-bold text-[#111827] tabular-nums">{receipt.totalChars}</span>
        </div>
        <div className="flex items-center justify-between text-[#6B7280]">
          <span>CORRECT CHARACTERS</span>
          <span className="tabular-nums">{receipt.correctChars}</span>
        </div>
        <div className="flex items-center justify-between text-[#6B7280]">
          <span>INCORRECT CHARACTERS</span>
          <span className="tabular-nums">{receipt.incorrectChars}</span>
        </div>
      </div>

      {/* Highlight Record / XP Band */}
      <div className="border-y border-dashed border-[#EAD5AE] bg-[#FEF4E1] px-6 py-3.5 space-y-1.5 text-[11px]">
        {isPersonalBest && previousBest !== null ? (
          <>
            <div className="flex items-center justify-between font-bold text-[#92400E]">
              <span>PERSONAL RECORD:</span>
              <span>NEW!</span>
            </div>
            <div className="flex items-center justify-between text-[#374151]">
              <span>PREVIOUS BEST:</span>
              <span className="font-semibold tabular-nums">{previousBest} WPM</span>
            </div>
            <div className="flex items-center justify-between text-[#111827]">
              <span>NEW BEST:</span>
              <span className="font-bold tabular-nums">{receipt.netWpm} WPM</span>
            </div>
            <div className="flex items-center justify-between font-bold text-[#92400E]">
              <span>IMPROVEMENT:</span>
              <span className="tabular-nums">
                +{Math.max(0, improvement ?? 0)} WPM
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between font-bold text-[#92400E]">
              <span>XP EARNED:</span>
              <span className="tabular-nums">+{receipt.xpEarned} XP</span>
            </div>
            <div className="flex items-center justify-between text-[#374151]">
              <span>PRIVACY STATUS:</span>
              <span className="font-semibold uppercase">{receipt.visibility}</span>
            </div>
          </>
        )}
      </div>

      {/* Final Status + Barcode + Footer */}
      <div className="px-6 py-4 space-y-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#6B7280] uppercase">STATUS:</span>
          <span
            className={`font-extrabold uppercase ${
              receipt.passed ? 'text-[#92400E]' : 'text-[#DC2626]'
            }`}
          >
            {statusText}
          </span>
        </div>

        <div className="flex flex-col items-center space-y-2.5 pt-1">
          <svg
            width="196"
            height="34"
            viewBox="0 0 196 34"
            role="img"
            aria-label={`Verification barcode for ${receipt.receiptId}`}
          >
            {barcodeBars.map((bar, idx) => (
              <rect
                key={`${bar.x}-${idx}`}
                x={bar.x}
                y={0}
                width={bar.w}
                height={34}
                fill="#374151"
              />
            ))}
          </svg>

          <div className="text-center space-y-0.5">
            <p className="text-[10px] tracking-[0.14em] text-[#6B7280] uppercase">
              KEEP TYPING. KEEP IMPROVING.
            </p>
            <p className="text-[11px] font-bold tracking-[0.06em] text-[#111827] uppercase">
              TYPERUSH — TYPE YOUR LIMIT.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
});
