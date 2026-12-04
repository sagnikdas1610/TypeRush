import React, { useRef, useState } from 'react';
import {
  Share2,
  Download,
  FileText,
  Link2,
  Check,
  Crown,
  Trophy,
  Globe,
  Lock,
  MessageCircle,
  Keyboard,
  ExternalLink,
} from 'lucide-react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { PerformanceReceiptRecord } from '../types';

interface PerformanceReceiptCardProps {
  receipt: PerformanceReceiptRecord;
  isOwnerView?: boolean;
  onTogglePublicAccess?: (receiptId: string, makePublic: boolean) => Promise<void>;
  onOpenPublicPage?: (receiptId: string) => void;
}

function formatReceiptDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const months = [
    'JAN',
    'FEB',
    'MAR',
    'APR',
    'MAY',
    'JUN',
    'JUL',
    'AUG',
    'SEP',
    'OCT',
    'NOV',
    'DEC',
  ];
  const month = months[date.getMonth()] || 'DEC';
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, '0');
  const mins = String(date.getMinutes()).padStart(2, '0');
  return `${day} ${month} ${year} · ${hours}:${mins}`;
}

export const PerformanceReceiptCard: React.FC<PerformanceReceiptCardProps> = ({
  receipt,
  isOwnerView = true,
  onTogglePublicAccess,
  onOpenPublicPage,
}) => {
  const receiptNodeRef = useRef<HTMLDivElement | null>(null);
  const [exportingPng, setExportingPng] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [sharingNative, setSharingNative] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [togglingPrivacy, setTogglingPrivacy] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setFeedbackMsg(msg);
    setTimeout(() => setFeedbackMsg(null), 3500);
  };

  const getPublicShareUrl = () => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/receipt/${encodeURIComponent(receipt.receiptId)}`;
  };

  // Generate high-resolution 3x PNG data URL from the receipt DOM element
  const generateReceiptPngDataUrl = async (): Promise<string> => {
    if (!receiptNodeRef.current) {
      throw new Error('Receipt element is not mounted.');
    }
    return await toPng(receiptNodeRef.current, {
      cacheBust: true,
      pixelRatio: 3,
      backgroundColor: receipt.isPersonalRecord ? '#FFFDF7' : '#FAF9F5',
    });
  };

  const handleDownloadPng = async () => {
    setExportingPng(true);
    try {
      const dataUrl = await generateReceiptPngDataUrl();
      const link = document.createElement('a');
      link.download = `${receipt.receiptId}-TypeRush-Receipt.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast('High-resolution PNG receipt downloaded.');
    } catch (err) {
      console.error('PNG export failed:', err);
      showToast('Failed to export PNG receipt. Please try again.');
    } finally {
      setExportingPng(false);
    }
  };

  const handleDownloadPdf = async () => {
    setExportingPdf(true);
    try {
      if (!receiptNodeRef.current) {
        throw new Error('Receipt node missing');
      }
      const dataUrl = await generateReceiptPngDataUrl();
      const rect = receiptNodeRef.current.getBoundingClientRect();
      const widthPt = Math.max(320, Math.round(rect.width * 0.85));
      const heightPt = Math.max(480, Math.round(rect.height * 0.85));

      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'pt',
        format: [widthPt + 48, heightPt + 48],
      });

      pdf.setFillColor(
        receipt.isPersonalRecord ? 255 : 250,
        receipt.isPersonalRecord ? 253 : 249,
        receipt.isPersonalRecord ? 247 : 245
      );
      pdf.rect(0, 0, widthPt + 48, heightPt + 48, 'F');
      pdf.addImage(dataUrl, 'PNG', 24, 24, widthPt, heightPt);
      pdf.save(`${receipt.receiptId}-TypeRush-Receipt.pdf`);
      showToast('PDF performance receipt downloaded.');
    } catch (err) {
      console.error('PDF export failed:', err);
      showToast('Failed to export PDF receipt. Please try again.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleShareReceipt = async () => {
    setSharingNative(true);
    try {
      const shareUrl = getPublicShareUrl();
      const shareTitle = receipt.isPersonalRecord
        ? `TypeRush New Personal Record — ${receipt.wpm} WPM!`
        : `TypeRush Performance Receipt — ${receipt.wpm} WPM (${receipt.accuracy}%)`;
      const shareText = `${shareTitle} · Receipt #${receipt.receiptId}`;

      // Try Web Share API with high-res PNG file attachment if supported
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          const dataUrl = await generateReceiptPngDataUrl();
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          const file = new File(
            [blob],
            `${receipt.receiptId}-TypeRush.png`,
            { type: 'image/png' }
          );

          if (
            typeof navigator.canShare === 'function' &&
            navigator.canShare({ files: [file] })
          ) {
            await navigator.share({
              title: shareTitle,
              text: shareText,
              files: [file],
            });
            showToast('Receipt shared successfully.');
            return;
          }
        } catch {
          // Fallback to URL/text share if file sharing isn't supported
        }

        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: receipt.isPublic ? shareUrl : window.location.origin,
        });
        showToast('Receipt shared.');
        return;
      }

      // If Web Share API is unavailable on desktop browser, copy link & download PNG automatically
      if (!receipt.isPublic && isOwnerView && onTogglePublicAccess) {
        await onTogglePublicAccess(receipt.receiptId, true);
      }
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
      showToast('Public receipt link enabled & copied to clipboard!');
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        await handleDownloadPng();
      }
    } finally {
      setSharingNative(false);
    }
  };

  const handleCopyShareLink = async () => {
    try {
      if (!receipt.isPublic && isOwnerView && onTogglePublicAccess) {
        setTogglingPrivacy(true);
        await onTogglePublicAccess(receipt.receiptId, true);
        setTogglingPrivacy(false);
      }
      const url = getPublicShareUrl();
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
      showToast('Public shareable receipt link copied to clipboard.');
    } catch {
      showToast('Could not copy link automatically.');
      setTogglingPrivacy(false);
    }
  };

  const handleWhatsAppShare = async () => {
    if (!receipt.isPublic && isOwnerView && onTogglePublicAccess) {
      setTogglingPrivacy(true);
      try {
        await onTogglePublicAccess(receipt.receiptId, true);
      } finally {
        setTogglingPrivacy(false);
      }
    }
    const shareUrl = getPublicShareUrl();
    const recordTag = receipt.isPersonalRecord
      ? `NEW PERSONAL RECORD (+${receipt.improvementWpm} WPM)! `
      : '';
    const message = `TYPERUSH PERFORMANCE RECEIPT (${receipt.receiptId})\n${recordTag}Final WPM: ${receipt.wpm} | Accuracy: ${receipt.accuracy}% | Mode: ${receipt.mode} (${receipt.duration}s)\nView Verified E-Receipt: ${shareUrl}`;
    const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.location.href = waUrl;
  };

  const handleTogglePrivacy = async () => {
    if (!onTogglePublicAccess) return;
    setTogglingPrivacy(true);
    try {
      const nextState = !receipt.isPublic;
      await onTogglePublicAccess(receipt.receiptId, nextState);
      showToast(
        nextState
          ? 'Public receipt link enabled. Anyone with the link can view this receipt.'
          : 'Public access disabled. This receipt is now strictly private.'
      );
    } finally {
      setTogglingPrivacy(false);
    }
  };

  const isRecord = receipt.isPersonalRecord;

  return (
    <div className="flex flex-col lg:flex-row items-center lg:items-start justify-center gap-8">
      {/* The Physical E-Bill / Digital Transaction Receipt Container */}
      <div className="w-full max-w-[400px] shrink-0">
        <div
          ref={receiptNodeRef}
          className={`relative rounded-xl p-7 shadow-2xl border transition-all ${
            isRecord
              ? 'bg-[#FFFDF7] text-stone-900 border-amber-400/80'
              : 'bg-[#FAF9F5] text-stone-900 border-stone-300/90'
          }`}
        >
          {/* Subtle top serrated ticket dots */}
          <div className="flex items-center justify-between mb-5 pb-3 border-b border-dashed border-stone-300">
            <div className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                  isRecord
                    ? 'bg-amber-500 text-stone-950'
                    : 'bg-stone-900 text-stone-50'
                }`}
              >
                {isRecord ? (
                  <Crown className="w-4 h-4" />
                ) : (
                  <Keyboard className="w-4 h-4" />
                )}
              </div>
              <div>
                <p className="font-display text-sm font-extrabold tracking-tight text-stone-950 leading-none">
                  TYPERUSH
                </p>
                <p className="font-typing-jetbrains text-[10px] tracking-widest text-stone-500 mt-0.5">
                  OFFICIAL E-RECEIPT
                </p>
              </div>
            </div>

            <div className="text-right font-typing-jetbrains">
              <span
                className={`inline-block px-2 py-0.5 text-[10px] font-bold tracking-wider uppercase rounded ${
                  isRecord
                    ? 'bg-amber-500/20 text-amber-900 border border-amber-500/40'
                    : 'bg-stone-200 text-stone-800'
                }`}
              >
                {isRecord ? 'RECORD SEAL' : 'VERIFIED'}
              </span>
            </div>
          </div>

          {/* Primary Receipt Title & Upgraded Personal Record Banner */}
          <div className="text-center space-y-1.5 pb-5 border-b border-dashed border-stone-300">
            <p className="font-typing-jetbrains text-xs font-bold tracking-[0.18em] text-stone-600 uppercase">
              PERFORMANCE RECEIPT
            </p>
            {isRecord && (
              <div className="pt-1">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-amber-500/15 border border-amber-500/40 text-amber-900">
                  <Trophy className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span className="font-typing-jetbrains text-xs font-extrabold tracking-wider">
                    NEW PERSONAL RECORD!
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Metadata Section */}
          <div className="py-4 border-b border-dashed border-stone-300 font-typing-jetbrains text-[11px] space-y-1.5 text-stone-700">
            <div className="flex items-center justify-between gap-2">
              <span className="text-stone-500">RECEIPT ID:</span>
              <span className="font-bold text-stone-950">{receipt.receiptId}</span>
            </div>

            {isRecord && receipt.achievementId && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-stone-500">ACHIEVEMENT ID:</span>
                <span className="font-bold text-amber-800">
                  {receipt.achievementId}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-stone-500">PLAYER:</span>
              <span className="inline-flex items-center gap-1.5 font-bold text-stone-950 truncate max-w-[200px]">
                {receipt.playerAvatar ? (
                  <img
                    src={receipt.playerAvatar}
                    alt={receipt.playerName}
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 rounded-full object-cover border border-stone-300"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <span className="w-4 h-4 rounded-full bg-stone-800 text-stone-100 text-[9px] inline-flex items-center justify-center font-bold">
                    {(receipt.playerName || 'T').charAt(0).toUpperCase()}
                  </span>
                )}
                <span className="truncate">{receipt.playerName}</span>
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-stone-500">DATE:</span>
              <span className="text-stone-900">
                {formatReceiptDate(receipt.createdAt)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-stone-500">MODE:</span>
              <span className="uppercase text-stone-900">{receipt.mode}</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-stone-500">CATEGORY:</span>
              <span className="uppercase text-stone-900 truncate max-w-[200px]">
                {receipt.category}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-stone-500">DIFFICULTY:</span>
              <span className="uppercase text-stone-900">
                {receipt.difficulty}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-stone-500">DURATION:</span>
              <span className="text-stone-900">{receipt.duration} SECONDS</span>
            </div>
          </div>

          {/* Itemized Telemetry Line Items */}
          <div className="py-4 border-b border-dashed border-stone-300 font-typing-jetbrains text-xs space-y-2">
            <div className="flex items-center justify-between text-[10px] text-stone-400 tracking-wider pb-1 border-b border-stone-200">
              <span>TELEMETRY METRIC</span>
              <span>VERIFIED VALUE</span>
            </div>

            <div className="flex items-baseline justify-between pt-1">
              <span className="font-bold text-stone-900">FINAL WPM</span>
              <span
                className={`text-2xl font-extrabold ${
                  isRecord ? 'text-amber-700' : 'text-stone-950'
                }`}
              >
                {receipt.wpm}
              </span>
            </div>

            <div className="flex items-center justify-between text-stone-700">
              <span>RAW WPM</span>
              <span className="font-bold text-stone-950">{receipt.rawWpm}</span>
            </div>

            <div className="flex items-center justify-between text-stone-700">
              <span>ACCURACY</span>
              <span className="font-bold text-emerald-700">
                {receipt.accuracy}%
              </span>
            </div>

            <div className="flex items-center justify-between text-stone-700">
              <span>TOTAL ERRORS</span>
              <span className="font-bold text-red-700">
                {receipt.totalErrors}
              </span>
            </div>

            <div className="flex items-center justify-between text-stone-700">
              <span>CHARACTERS TYPED</span>
              <span className="font-bold text-stone-950">
                {receipt.charactersTyped}
              </span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-stone-600">
              <span>CORRECT CHARACTERS</span>
              <span>{receipt.correctCharacters}</span>
            </div>

            <div className="flex items-center justify-between text-[11px] text-stone-600">
              <span>INCORRECT CHARACTERS</span>
              <span>{receipt.incorrectCharacters}</span>
            </div>
          </div>

          {/* Upgraded Personal Record Breakdown Section */}
          {isRecord && (
            <div className="py-4 border-b border-dashed border-amber-400/90 bg-amber-500/10 -mx-7 px-7 font-typing-jetbrains text-[11px] space-y-1.5">
              <div className="flex items-center justify-between font-extrabold text-amber-900">
                <span>PERSONAL RECORD:</span>
                <span>NEW!</span>
              </div>
              <div className="flex items-center justify-between text-stone-700">
                <span>PREVIOUS BEST:</span>
                <span className="font-semibold text-stone-900">
                  {receipt.previousBestWpm} WPM
                </span>
              </div>
              <div className="flex items-center justify-between text-stone-700">
                <span>NEW BEST:</span>
                <span className="font-bold text-stone-950">
                  {receipt.wpm} WPM
                </span>
              </div>
              <div className="flex items-center justify-between text-amber-900 font-bold">
                <span>IMPROVEMENT:</span>
                <span>+{receipt.improvementWpm} WPM</span>
              </div>
            </div>
          )}

          {/* Status & Brand Footer */}
          <div className="pt-4 text-center font-typing-jetbrains space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold text-stone-800 pb-2 border-b border-stone-200">
              <span>STATUS:</span>
              <span className={isRecord ? 'text-amber-800' : 'text-stone-900'}>
                {isRecord ? 'RECORD ACHIEVED' : 'SESSION VERIFIED'}
              </span>
            </div>

            {/* Minimal Monospace Barcode Graphic */}
            <div
              aria-hidden="true"
              className="py-1.5 flex items-center justify-center gap-[2px] opacity-75"
            >
              {[2, 1, 3, 1, 2, 1, 4, 1, 2, 2, 1, 3, 1, 2, 1, 3, 2, 1, 2, 3, 1, 2].map(
                (w, idx) => (
                  <span
                    key={idx}
                    className="inline-block h-6 bg-stone-900"
                    style={{ width: `${w * 2}px` }}
                  />
                )
              )}
            </div>

            <p className="text-[10px] tracking-widest text-stone-500 uppercase">
              KEEP TYPING. KEEP IMPROVING.
            </p>
            <p className="text-[11px] font-bold tracking-wider text-stone-900 uppercase">
              TYPERUSH — TYPE YOUR LIMIT.
            </p>
          </div>
        </div>
      </div>

      {/* Right Column: E-Bill Sharing, Export & Privacy Controls */}
      <div className="w-full max-w-md space-y-5">
        <div className="bg-white/85 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-5 shadow-xl">
          <div>
            <p className="text-xs font-semibold text-violet-600 dark:text-violet-300">
              {isRecord
                ? 'Personal Best Record Certificate'
                : 'Digital Performance E-Bill'}
            </p>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              Share &amp; Export Your Receipt
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-300 mt-1 leading-relaxed">
              Export this performance receipt as a high-resolution PNG or PDF invoice, or share a verified public receipt link without exposing any private account information.
            </p>
          </div>

          {feedbackMsg && (
            <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <Check className="w-4 h-4 shrink-0" />
              <span>{feedbackMsg}</span>
            </div>
          )}

          {/* Prominent SHARE RECEIPT Primary CTA */}
          <button
            type="button"
            onClick={handleShareReceipt}
            disabled={sharingNative}
            className="w-full py-3 px-5 rounded-xl bg-violet-600 hover:bg-violet-500 border border-white/25 text-white font-bold text-xs tracking-wider uppercase flex items-center justify-center gap-2.5 shadow-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            <Share2 className="w-4 h-4" />
            <span>{sharingNative ? 'Preparing Receipt...' : 'SHARE RECEIPT'}</span>
          </button>

          {/* High-Res PNG & PDF Download Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={exportingPng}
              className="py-2.5 px-3.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 border border-slate-200 dark:border-white/20 text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5 text-violet-500 dark:text-violet-300" />
              <span>{exportingPng ? 'Exporting...' : 'Download PNG'}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={exportingPdf}
              className="py-2.5 px-3.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 border border-slate-200 dark:border-white/20 text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5 text-blue-500 dark:text-blue-300" />
              <span>{exportingPdf ? 'Building PDF...' : 'Download PDF'}</span>
            </button>
          </div>

          {/* WhatsApp & Copy Shareable Link */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="py-2.5 px-3.5 rounded-xl bg-emerald-600/15 hover:bg-emerald-600/25 border border-emerald-500/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Share on WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handleCopyShareLink}
              disabled={togglingPrivacy}
              className="py-2.5 px-3.5 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 border border-slate-200 dark:border-white/20 text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {copiedLink ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Link Copied!</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5 text-purple-400" />
                  <span>Copy Share Link</span>
                </>
              )}
            </button>
          </div>

          {/* Public / Private Receipt Access Controls (Owner Only) */}
          {isOwnerView && onTogglePublicAccess && (
            <div className="pt-4 border-t border-slate-200/70 dark:border-white/15 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  {receipt.isPublic ? (
                    <Globe className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                  <div>
                    <p className="font-semibold text-slate-900 dark:text-white">
                      {receipt.isPublic
                        ? 'Public Share Link Active'
                        : 'Private Receipt Only'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {receipt.isPublic
                        ? 'Anyone with /receipt/' +
                          receipt.receiptId +
                          ' can view this receipt.'
                        : 'Only you can view this receipt in your account.'}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={togglingPrivacy}
                  onClick={handleTogglePrivacy}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    receipt.isPublic
                      ? 'bg-red-500/15 hover:bg-red-500/25 border-red-400/30 text-red-600 dark:text-red-300'
                      : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-400/30 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {receipt.isPublic ? 'Disable Public Link' : 'Make Public'}
                </button>
              </div>

              {receipt.isPublic && (
                <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-100/90 dark:bg-slate-900/70 border border-slate-200/80 dark:border-white/10 text-[11px] font-typing-jetbrains text-slate-600 dark:text-slate-300">
                  <span className="truncate">/receipt/{receipt.receiptId}</span>
                  {onOpenPublicPage && (
                    <button
                      type="button"
                      onClick={() => onOpenPublicPage(receipt.receiptId)}
                      className="inline-flex items-center gap-1 text-violet-600 dark:text-violet-300 hover:underline font-sans font-semibold shrink-0 cursor-pointer"
                    >
                      <span>Preview</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
