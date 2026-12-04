import React, { useEffect, useState } from 'react';
import { doc, getDoc, Timestamp } from 'firebase/firestore';
import { ArrowLeft, ShieldCheck, Lock, Sparkles } from 'lucide-react';
import { db } from '../lib/firebase';
import { PerformanceReceiptRecord } from '../types';
import { PerformanceReceiptCard } from './PerformanceReceiptCard';

interface PublicReceiptViewProps {
  receiptId: string;
  onBackToApp: () => void;
}

const PUBLIC_RECEIPTS_LOCAL_KEY = 'typerush_public_receipts_v1';

export const PublicReceiptView: React.FC<PublicReceiptViewProps> = ({
  receiptId,
  onBackToApp,
}) => {
  const [receipt, setReceipt] = useState<PerformanceReceiptRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadPublicReceipt() {
      setLoading(true);
      setErrorMsg(null);

      try {
        // 1. Validate Receipt ID format on the backend first
        const valRes = await fetch(
          `/api/receipts/validate-id/${encodeURIComponent(receiptId)}`
        );
        const valData = await valRes.json().catch(() => ({}));
        if (!valRes.ok || !valData.valid) {
          throw new Error(
            valData.error || 'Invalid TypeRush receipt identifier.'
          );
        }

        const verifiedId: string = valData.receiptId;

        // 2. Check server-side zero-PII public receipt cache first
        try {
          const srvRes = await fetch(
            `/api/receipts/public/${encodeURIComponent(verifiedId)}`
          );
          if (srvRes.ok) {
            const srvJson = await srvRes.json();
            const d = srvJson.receipt;
            if (d && d.isPublic && !cancelled) {
              setReceipt({
                receiptId: d.receiptId,
                playerName: d.playerName || 'Typist',
                playerAvatar: d.playerAvatar || '',
                wpm: Number(d.wpm) || 0,
                rawWpm: Number(d.rawWpm) || 0,
                accuracy: Number(d.accuracy) || 0,
                totalErrors: Number(d.totalErrors) || 0,
                charactersTyped: Number(d.charactersTyped) || 0,
                correctCharacters: Number(d.correctCharacters) || 0,
                incorrectCharacters: Number(d.incorrectCharacters) || 0,
                duration: Number(d.duration) || 60,
                difficulty: d.difficulty || 'Medium',
                category: d.category || 'General Knowledge',
                mode: d.mode || 'Time Challenge',
                isPersonalRecord: Boolean(d.isPersonalRecord),
                previousBestWpm: Number(d.previousBestWpm) || 0,
                improvementWpm: Number(d.improvementWpm) || 0,
                achievementId: d.achievementId || '',
                isPublic: true,
                createdAt: d.issuedAtIso ? new Date(d.issuedAtIso) : new Date(),
              });
              return;
            }
          }
        } catch {
          // continue to local/Firestore lookup
        }

        // 3. Check local browser public receipt cache
        try {
          const localRaw = localStorage.getItem(PUBLIC_RECEIPTS_LOCAL_KEY);
          if (localRaw) {
            const localMap = JSON.parse(localRaw);
            const localDoc = localMap?.[verifiedId];
            if (localDoc && localDoc.isPublic && !cancelled) {
              setReceipt({
                ...localDoc,
                createdAt: localDoc.createdAtIso
                  ? new Date(localDoc.createdAtIso)
                  : new Date(),
              });
              return;
            }
          }
        } catch {
          // continue to Firestore lookup
        }

        // 4. Fetch zero-PII public receipt document from Firestore /publicReceipts/{receiptId}
        const docRef = doc(db, 'publicReceipts', verifiedId);
        const snap = await getDoc(docRef);

        if (!snap.exists()) {
          throw new Error(
            'This receipt is private, has had public access disabled by the player, or does not exist.'
          );
        }

        const data = snap.data();
        if (!data.isPublic) {
          throw new Error(
            'Public access to this receipt has been disabled by the player.'
          );
        }

        const createdTs = data.createdAt as Timestamp | undefined;
        const parsedDate = createdTs?.toDate
          ? createdTs.toDate()
          : data.issuedAtIso
          ? new Date(data.issuedAtIso)
          : new Date();

        if (!cancelled) {
          setReceipt({
            receiptId: data.receiptId,
            playerName: data.playerName || 'Typist',
            playerAvatar: data.playerAvatar || '',
            wpm: Number(data.wpm) || 0,
            rawWpm: Number(data.rawWpm) || 0,
            accuracy: Number(data.accuracy) || 0,
            totalErrors: Number(data.totalErrors) || 0,
            charactersTyped: Number(data.charactersTyped) || 0,
            correctCharacters: Number(data.correctCharacters) || 0,
            incorrectCharacters: Number(data.incorrectCharacters) || 0,
            duration: Number(data.duration) || 60,
            difficulty: data.difficulty || 'Medium',
            category: data.category || 'General Knowledge',
            mode: data.mode || 'Time Challenge',
            isPersonalRecord: Boolean(data.isPersonalRecord),
            previousBestWpm: Number(data.previousBestWpm) || 0,
            improvementWpm: Number(data.improvementWpm) || 0,
            achievementId: data.achievementId || '',
            isPublic: true,
            createdAt: parsedDate,
          });
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : 'This receipt is private or unavailable.'
          );
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadPublicReceipt();
    return () => {
      cancelled = true;
    };
  }, [receiptId]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between relative overflow-hidden">
      {/* Ambient Mesh Background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-48 -left-48 w-[500px] h-[500px] rounded-full bg-violet-600/20 blur-3xl" />
        <div className="absolute -bottom-48 -right-48 w-[500px] h-[500px] rounded-full bg-blue-600/15 blur-3xl" />
      </div>

      {/* Top Bar Contract */}
      <header className="relative z-10 flex items-center justify-between gap-8 px-8 py-5 border-b border-white/15 bg-white/5 backdrop-blur-xl">
        <button
          type="button"
          onClick={onBackToApp}
          className="text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          TypeRush
        </button>

        <div className="hidden md:flex items-center gap-2 text-xs text-slate-300">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Verified Public Performance Receipt · Zero Private Account Data Exposed</span>
        </div>

        <button
          type="button"
          onClick={onBackToApp}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-violet-600 hover:bg-violet-500 border border-white/25 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Open TypeRush Workspace</span>
        </button>
      </header>

      <main className="relative z-10 flex-1 max-w-5xl w-full mx-auto px-6 py-12 flex items-center justify-center">
        {loading ? (
          <div className="flex flex-col items-center justify-center gap-3 text-slate-300 py-16">
            <Sparkles className="w-7 h-7 text-violet-400 animate-spin" />
            <p className="text-sm font-medium">
              Verifying TypeRush Receipt #{receiptId}...
            </p>
          </div>
        ) : errorMsg || !receipt ? (
          <div className="max-w-md w-full bg-white/10 backdrop-blur-xl border border-white/25 rounded-2xl p-8 text-center space-y-4 shadow-2xl">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
              <Lock className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-white">
              Receipt Unavailable or Private
            </h1>
            <p className="text-xs text-slate-300 leading-relaxed">
              {errorMsg}
            </p>
            <button
              type="button"
              onClick={onBackToApp}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Return to TypeRush
            </button>
          </div>
        ) : (
          <div className="w-full">
            <PerformanceReceiptCard receipt={receipt} isOwnerView={false} />
          </div>
        )}
      </main>

      <footer className="relative z-10 px-8 py-4 border-t border-white/10 text-xs text-slate-400 flex items-center justify-between">
        <span>TypeRush Digital Performance E-Bill</span>
        <span className="font-typing-jetbrains">{receiptId}</span>
      </footer>
    </div>
  );
};
