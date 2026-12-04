import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  RotateCcw,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Trophy,
  Award,
  Square,
  Play,
  Pause,
} from 'lucide-react';
import {
  CATEGORIES,
  DIFFICULTIES,
  DURATIONS,
  TYPING_MODES,
  DifficultyLevel,
  PassageCategory,
  PerformanceReceiptRecord,
  PracticeSessionConfig,
  TestDuration,
  TypingMode,
  DEFAULT_USER_SETTINGS,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { useAudio } from '../context/AudioContext';
import {
  checkIsUnsupportedMobileDevice,
  DesktopRequiredScreen,
} from './DeviceGuard';
import { PerformanceReceiptCard } from './PerformanceReceiptCard';

interface TypingTestViewProps {
  initialConfig?: Partial<PracticeSessionConfig> | null;
  onClearInitialConfig?: () => void;
  onOpenAIPractice?: () => void;
  onOpenPublicReceipt?: (receiptId: string) => void;
}

interface CompletedSessionSummary {
  wpm: number;
  rawWpm: number;
  accuracy: number;
  correctCharacters: number;
  incorrectCharacters: number;
  duration: number;
  difficulty: DifficultyLevel;
  category: PassageCategory;
  mode: TypingMode;
  isNewPersonalBest: boolean;
  previousBestWpm: number;
  receipt?: PerformanceReceiptRecord;
}

export const TypingTestView: React.FC<TypingTestViewProps> = ({
  initialConfig,
  onClearInitialConfig,
  onOpenAIPractice,
  onOpenPublicReceipt,
}) => {
  const {
    profile,
    receipts,
    recordTypingResult,
    toggleReceiptPublicAccess,
  } = useAuth();
  const { playKeystrokeSound, playCompletionSound } = useAudio();

  const settings = profile?.settings || DEFAULT_USER_SETTINGS;

  // Device eligibility state re-evaluated on mount and right before starting a test
  const [isMobileBlocked, setIsMobileBlocked] = useState<boolean>(() =>
    checkIsUnsupportedMobileDevice()
  );

  const [mode, setMode] = useState<TypingMode>(
    initialConfig?.mode || 'Time Challenge'
  );
  const [duration, setDuration] = useState<TestDuration>(
    initialConfig?.duration || settings.defaultDuration
  );
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(
    initialConfig?.difficulty || settings.defaultDifficulty
  );
  const [category, setCategory] = useState<PassageCategory>(
    initialConfig?.category || settings.defaultCategory
  );

  const [passage, setPassage] = useState<string>(
    initialConfig?.customPassage || ''
  );
  const [typedText, setTypedText] = useState<string>('');
  const [isLoadingPassage, setIsLoadingPassage] = useState<boolean>(false);
  const [passageWarning, setPassageWarning] = useState<string | null>(null);

  const [status, setStatus] = useState<
    'idle' | 'running' | 'paused' | 'finished'
  >('idle');
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [totalKeystrokes, setTotalKeystrokes] = useState<number>(0);
  const [correctKeystrokes, setCorrectKeystrokes] = useState<number>(0);
  const [savingResult, setSavingResult] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [completedSummary, setCompletedSummary] =
    useState<CompletedSessionSummary | null>(null);

  // Accurate pause-aware timer refs
  const accumulatedElapsedMsRef = useRef<number>(0);
  const activeRunStartMsRef = useRef<number | null>(null);
  const lastKeyTimeMsRef = useRef<number>(0);
  const lastKeyCharRef = useRef<string>('');
  const typingContainerRef = useRef<HTMLDivElement | null>(null);
  const finishingRef = useRef<boolean>(false);

  // Recheck device eligibility before starting or resuming a typing test
  const verifyDesktopEligibility = useCallback((): boolean => {
    const unsupported = checkIsUnsupportedMobileDevice();
    setIsMobileBlocked(unsupported);
    return !unsupported;
  }, []);

  // Fetch passage from server-side Gemini endpoint
  const fetchNewPassage = useCallback(
    async (
      targetDifficulty = difficulty,
      targetCategory = category,
      targetMode = mode,
      previousSnippet = passage
    ) => {
      if (!verifyDesktopEligibility()) return;

      setIsLoadingPassage(true);
      setPassageWarning(null);
      setSaveError(null);
      setCompletedSummary(null);
      setStatus('idle');
      setTypedText('');
      setElapsedSeconds(0);
      setTotalKeystrokes(0);
      setCorrectKeystrokes(0);
      accumulatedElapsedMsRef.current = 0;
      activeRunStartMsRef.current = null;
      finishingRef.current = false;

      try {
        const effectiveCategory =
          targetMode === 'Programming Mode' ? 'Programming' : targetCategory;
        const response = await fetch('/api/gemini/generate-passage', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            difficulty: targetDifficulty,
            category: effectiveCategory,
            length: duration >= 60 ? 'Long' : 'Medium',
            language: settings.language || 'English',
            mode: targetMode,
            previousSnippet: previousSnippet.slice(0, 80),
          }),
        });

        const data = await response.json();
        if (!response.ok || !data.passage) {
          throw new Error(data.error || 'Failed to generate typing passage.');
        }

        setPassage(data.passage);
        if (data.warning) {
          setPassageWarning(data.warning);
        }
      } catch (err: unknown) {
        setPassage(
          'Consistent deliberate practice builds muscle memory by strengthening neural pathways between visual pattern recognition and fine motor execution across every finger on the keyboard.'
        );
        setPassageWarning(
          err instanceof Error ? err.message : 'Loaded offline backup passage.'
        );
      } finally {
        setIsLoadingPassage(false);
        setTimeout(() => {
          typingContainerRef.current?.focus();
        }, 40);
      }
    },
    [
      difficulty,
      category,
      mode,
      duration,
      passage,
      settings.language,
      verifyDesktopEligibility,
    ]
  );

  // Load initial passage on mount or when initialConfig arrives from AI Practice
  useEffect(() => {
    if (!verifyDesktopEligibility()) return;

    if (initialConfig?.customPassage) {
      setPassage(initialConfig.customPassage);
      if (initialConfig.difficulty) setDifficulty(initialConfig.difficulty);
      if (initialConfig.category) setCategory(initialConfig.category);
      if (initialConfig.duration) setDuration(initialConfig.duration);
      if (initialConfig.mode) setMode(initialConfig.mode);
      setStatus('idle');
      setTypedText('');
      setElapsedSeconds(0);
      setTotalKeystrokes(0);
      setCorrectKeystrokes(0);
      setCompletedSummary(null);
      accumulatedElapsedMsRef.current = 0;
      activeRunStartMsRef.current = null;
      onClearInitialConfig?.();
      setTimeout(() => {
        typingContainerRef.current?.focus();
      }, 40);
    } else if (!passage) {
      fetchNewPassage(difficulty, category, mode, '');
    }
  }, [initialConfig]);

  // Restart / Retry same passage without making a new network call
  const handleRetrySamePassage = useCallback(() => {
    if (!verifyDesktopEligibility()) return;
    setStatus('idle');
    setTypedText('');
    setElapsedSeconds(0);
    setTotalKeystrokes(0);
    setCorrectKeystrokes(0);
    setCompletedSummary(null);
    setSaveError(null);
    accumulatedElapsedMsRef.current = 0;
    activeRunStartMsRef.current = null;
    finishingRef.current = false;
    setTimeout(() => {
      typingContainerRef.current?.focus();
    }, 30);
  }, [verifyDesktopEligibility]);

  // Explicit Start / Resume control
  const handleStartOrResume = useCallback(() => {
    if (!verifyDesktopEligibility()) return;
    if (status === 'idle' || status === 'paused') {
      activeRunStartMsRef.current = Date.now();
      setStatus('running');
      setTimeout(() => {
        typingContainerRef.current?.focus();
      }, 20);
    }
  }, [status, verifyDesktopEligibility]);

  // Explicit Pause control
  const handlePause = useCallback(() => {
    if (status === 'running') {
      if (activeRunStartMsRef.current) {
        accumulatedElapsedMsRef.current +=
          Date.now() - activeRunStartMsRef.current;
        activeRunStartMsRef.current = null;
      }
      setElapsedSeconds(accumulatedElapsedMsRef.current / 1000);
      setStatus('paused');
    }
  }, [status]);

  // Calculate character-level correctness
  let correctCharsCount = 0;
  let incorrectCharsCount = 0;
  for (let i = 0; i < typedText.length; i++) {
    if (typedText[i] === passage[i]) {
      correctCharsCount++;
    } else {
      incorrectCharsCount++;
    }
  }

  const effectiveElapsedMinutes = Math.max(elapsedSeconds, 1) / 60;
  const liveWpm =
    status === 'idle' && elapsedSeconds === 0
      ? 0
      : Math.round(correctCharsCount / 5 / effectiveElapsedMinutes);
  const liveRawWpm =
    status === 'idle' && elapsedSeconds === 0
      ? 0
      : Math.round(typedText.length / 5 / effectiveElapsedMinutes);
  const liveAccuracy =
    totalKeystrokes > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Number(((correctKeystrokes / totalKeystrokes) * 100).toFixed(1))
          )
        )
      : 100;

  // Complete test & persist to Firestore
  const completeSession = useCallback(
    async (
      finalCorrectChars: number,
      finalIncorrectChars: number,
      finalTotalKeys: number,
      finalElapsedSec: number
    ) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      activeRunStartMsRef.current = null;
      setStatus('finished');
      playCompletionSound();

      const actualDuration = Math.max(1, Math.round(finalElapsedSec));
      setSavingResult(true);
      setSaveError(null);

      try {
        const verified = await recordTypingResult({
          correctCharacters: finalCorrectChars,
          incorrectCharacters: finalIncorrectChars,
          totalKeystrokes: Math.max(
            finalTotalKeys,
            finalCorrectChars + finalIncorrectChars
          ),
          elapsedSeconds: actualDuration,
          duration: mode === 'Endless Mode' ? actualDuration : duration,
          difficulty,
          category: mode === 'Programming Mode' ? 'Programming' : category,
          mode,
        });

        setCompletedSummary({
          wpm: verified.wpm,
          rawWpm: verified.rawWpm,
          accuracy: verified.accuracy,
          correctCharacters: finalCorrectChars,
          incorrectCharacters: finalIncorrectChars,
          duration: actualDuration,
          difficulty,
          category: mode === 'Programming Mode' ? 'Programming' : category,
          mode,
          isNewPersonalBest: verified.isNewPersonalBest,
          previousBestWpm: verified.previousBestWpm,
          receipt: verified.receipt,
        });
      } catch (err: unknown) {
        const mins = actualDuration / 60;
        const fallbackWpm = Math.round(finalCorrectChars / 5 / mins);
        const fallbackRaw = Math.round(
          (finalCorrectChars + finalIncorrectChars) / 5 / mins
        );
        const fallbackAcc =
          finalTotalKeys > 0
            ? Number(((finalCorrectChars / finalTotalKeys) * 100).toFixed(1))
            : 0;
        setSaveError(
          err instanceof Error ? err.message : 'Could not save result to cloud.'
        );
        const fallbackReceipt: PerformanceReceiptRecord = {
          receiptId: `TR-${new Date().getFullYear()}-LOCAL`,
          playerName: profile?.displayName || 'Typist',
          playerAvatar: profile?.photoURL || '',
          wpm: fallbackWpm,
          rawWpm: fallbackRaw,
          accuracy: fallbackAcc,
          totalErrors: finalIncorrectChars,
          charactersTyped: finalCorrectChars + finalIncorrectChars,
          correctCharacters: finalCorrectChars,
          incorrectCharacters: finalIncorrectChars,
          duration: actualDuration,
          difficulty,
          category: mode === 'Programming Mode' ? 'Programming' : category,
          mode,
          isPersonalRecord: false,
          previousBestWpm: 0,
          improvementWpm: 0,
          achievementId: '',
          isPublic: false,
          createdAt: new Date(),
        };
        setCompletedSummary({
          wpm: fallbackWpm,
          rawWpm: fallbackRaw,
          accuracy: fallbackAcc,
          correctCharacters: finalCorrectChars,
          incorrectCharacters: finalIncorrectChars,
          duration: actualDuration,
          difficulty,
          category,
          mode,
          isNewPersonalBest: false,
          previousBestWpm: 0,
          receipt: fallbackReceipt,
        });
      } finally {
        setSavingResult(false);
      }
    },
    [
      playCompletionSound,
      recordTypingResult,
      mode,
      duration,
      difficulty,
      category,
      profile?.displayName,
      profile?.photoURL,
    ]
  );

  // Real-time 100ms timer tick when status === 'running'
  useEffect(() => {
    if (status !== 'running') return;

    const interval = setInterval(() => {
      const now = Date.now();
      const activeMs = activeRunStartMsRef.current
        ? now - activeRunStartMsRef.current
        : 0;
      const totalElapsedSec =
        (accumulatedElapsedMsRef.current + activeMs) / 1000;

      if (mode !== 'Endless Mode' && totalElapsedSec >= duration) {
        setElapsedSeconds(duration);
        clearInterval(interval);

        let cChars = 0;
        let iChars = 0;
        for (let i = 0; i < typedText.length; i++) {
          if (typedText[i] === passage[i]) cChars++;
          else iChars++;
        }
        completeSession(cChars, iChars, totalKeystrokes, duration);
      } else {
        setElapsedSeconds(totalElapsedSec);
      }
    }, 100);

    return () => clearInterval(interval);
  }, [
    status,
    mode,
    duration,
    typedText,
    passage,
    totalKeystrokes,
    completeSession,
  ]);

  // Direct keyboard handler on the typing arena
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (isLoadingPassage || status === 'finished') return;

    // Keyboard shortcuts: Tab to restart, Escape to generate new passage
    if (e.key === 'Tab') {
      e.preventDefault();
      handleRetrySamePassage();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      fetchNewPassage(difficulty, category, mode, passage);
      return;
    }

    // Ignore modifier combos (Ctrl+V, Cmd+V, Alt, Meta)
    if (e.ctrlKey || e.metaKey || e.altKey) {
      return;
    }

    if (e.key === 'Backspace') {
      e.preventDefault();
      if (status === 'paused') return;
      if (typedText.length > 0) {
        setTypedText((prev) => prev.slice(0, -1));
      }
      return;
    }

    // Only accept single printable characters
    if (e.key.length !== 1) {
      return;
    }

    e.preventDefault();

    // Anti-cheat: block holding down a key (e.repeat) or < 15ms same-key macro spam
    const now = Date.now();
    if (
      e.repeat ||
      (e.key === lastKeyCharRef.current && now - lastKeyTimeMsRef.current < 15)
    ) {
      return;
    }
    lastKeyTimeMsRef.current = now;
    lastKeyCharRef.current = e.key;

    // Start or resume timer on valid keystroke, verifying desktop device eligibility first
    if (status === 'idle' || status === 'paused') {
      if (!verifyDesktopEligibility()) return;
      activeRunStartMsRef.current = now;
      setStatus('running');
    }

    const targetIndex = typedText.length;
    const expectedChar = passage[targetIndex];
    if (expectedChar === undefined) return;

    const isCorrect = e.key === expectedChar;
    const nextTyped = typedText + e.key;
    const nextTotalKeys = totalKeystrokes + 1;
    const nextCorrectKeys = isCorrect
      ? correctKeystrokes + 1
      : correctKeystrokes;

    playKeystrokeSound(isCorrect);
    setTypedText(nextTyped);
    setTotalKeystrokes(nextTotalKeys);
    setCorrectKeystrokes(nextCorrectKeys);

    const currentTotalElapsedSec =
      (accumulatedElapsedMsRef.current +
        (activeRunStartMsRef.current ? now - activeRunStartMsRef.current : 0)) /
      1000;

    // Check Accuracy Challenge mode threshold (must keep accuracy >= 92% after first 12 keystrokes)
    if (mode === 'Accuracy Challenge' && nextTotalKeys >= 12) {
      const currentAcc = (nextCorrectKeys / nextTotalKeys) * 100;
      if (currentAcc < 92) {
        let cChars = 0;
        let iChars = 0;
        for (let i = 0; i < nextTyped.length; i++) {
          if (nextTyped[i] === passage[i]) cChars++;
          else iChars++;
        }
        completeSession(
          cChars,
          iChars,
          nextTotalKeys,
          Math.max(1, currentTotalElapsedSec)
        );
        return;
      }
    }

    // Check if user reached the end of the passage
    if (nextTyped.length >= passage.length) {
      let cChars = 0;
      let iChars = 0;
      for (let i = 0; i < nextTyped.length; i++) {
        if (nextTyped[i] === passage[i]) cChars++;
        else iChars++;
      }
      completeSession(
        cChars,
        iChars,
        nextTotalKeys,
        Math.max(1, currentTotalElapsedSec)
      );
    }
  };

  if (isMobileBlocked) {
    return <DesktopRequiredScreen />;
  }

  const remainingSeconds =
    mode === 'Endless Mode'
      ? Math.floor(elapsedSeconds)
      : Math.max(0, Math.ceil(duration - elapsedSeconds));

  const progressPercentage =
    passage.length > 0
      ? Math.min(100, Math.round((typedText.length / passage.length) * 100))
      : 0;

  const fontClass =
    settings.typingFont === 'ibm'
      ? 'font-typing-ibm'
      : settings.typingFont === 'space'
      ? 'font-typing-space'
      : 'font-typing-jetbrains';

  const fontSizeClass =
    settings.fontSize === 'xl'
      ? 'text-2xl leading-relaxed'
      : settings.fontSize === 'md'
      ? 'text-lg leading-relaxed'
      : 'text-xl leading-relaxed';

  return (
    <div className="space-y-6">
      {/* Mode & Configuration Toolbar */}
      <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
        {/* Typing Mode Selector */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/15 rounded-xl">
          {TYPING_MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                fetchNewPassage(difficulty, category, m, passage);
              }}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === m
                  ? 'bg-violet-600 text-white shadow'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {/* Timer Options (hidden in Endless Mode) */}
        {mode !== 'Endless Mode' && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900/80 border border-slate-200/70 dark:border-white/15 rounded-xl">
            {DURATIONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDuration(d);
                  handleRetrySamePassage();
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg font-typing-jetbrains transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  duration === d
                    ? 'bg-violet-600 text-white shadow'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {d}s
              </button>
            ))}
          </div>
        )}

        {/* Difficulty & Category Selectors */}
        <div className="flex items-center gap-2.5">
          <select
            value={difficulty}
            onChange={(e) => {
              const nextDiff = e.target.value as DifficultyLevel;
              setDifficulty(nextDiff);
              fetchNewPassage(nextDiff, category, mode, passage);
            }}
            aria-label="Difficulty"
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/20 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-violet-400 cursor-pointer"
          >
            {DIFFICULTIES.map((diff) => (
              <option key={diff} value={diff}>
                {diff}
              </option>
            ))}
          </select>

          <select
            value={mode === 'Programming Mode' ? 'Programming' : category}
            disabled={mode === 'Programming Mode'}
            onChange={(e) => {
              const nextCat = e.target.value as PassageCategory;
              setCategory(nextCat);
              fetchNewPassage(difficulty, nextCat, mode, passage);
            }}
            aria-label="Category"
            className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/20 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-violet-400 cursor-pointer disabled:opacity-50"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          {onOpenAIPractice && (
            <button
              type="button"
              onClick={onOpenAIPractice}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-violet-600/15 hover:bg-violet-600/25 border border-violet-400/30 text-xs font-semibold text-violet-700 dark:text-violet-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              AI Generator
            </button>
          )}
        </div>
      </div>

      {/* Live HUD Metrics Bar + Timer Start / Pause / Restart Controls */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-4">
        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {mode === 'Endless Mode' ? 'Elapsed Time' : 'Remaining Time'}
          </p>
          <p className="text-2xl font-bold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
            {remainingSeconds}s
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Live WPM</p>
          <p className="text-2xl font-bold font-typing-jetbrains text-violet-600 dark:text-violet-300 mt-1">
            {settings.showLiveWpm ? liveWpm : '—'}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Raw WPM</p>
          <p className="text-2xl font-bold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
            {settings.showLiveWpm ? liveRawWpm : '—'}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Accuracy</p>
          <p className="text-2xl font-bold font-typing-jetbrains text-emerald-600 dark:text-emerald-400 mt-1">
            {settings.showAccuracy ? `${liveAccuracy}%` : '—'}
          </p>
        </div>

        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Errors</p>
          <p className="text-2xl font-bold font-typing-jetbrains text-red-500 dark:text-red-400 mt-1">
            {incorrectCharsCount}
          </p>
        </div>

        {/* Dedicated Timer Controls Card: Start/Resume, Pause, Restart, Finish */}
        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-4 flex flex-col justify-between">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Timer Controls
          </p>
          <div className="flex items-center gap-1.5 mt-1">
            {status === 'running' ? (
              <button
                type="button"
                onClick={handlePause}
                title="Pause Timer"
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer whitespace-nowrap"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartOrResume}
                disabled={status === 'finished' || isLoadingPassage}
                title={status === 'paused' ? 'Resume Timer' : 'Start Timer'}
                className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{status === 'paused' ? 'Resume' : 'Start'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleRetrySamePassage}
              title="Restart Timer & Passage"
              className="p-1.5 rounded-xl bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>

            {mode === 'Endless Mode' &&
              (status === 'running' || status === 'paused') && (
                <button
                  type="button"
                  onClick={() =>
                    completeSession(
                      correctCharsCount,
                      incorrectCharsCount,
                      totalKeystrokes,
                      elapsedSeconds
                    )
                  }
                  title="Finish Endless Session"
                  className="p-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 border border-red-400/30 text-red-500 dark:text-red-300 cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5" />
                </button>
              )}
          </div>
        </div>
      </div>

      {/* Gaming-Inspired Progress Bar */}
      <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-full p-1.5">
        <div className="h-2 w-full bg-slate-200 dark:bg-slate-900 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-violet-600 via-purple-500 to-blue-500 transition-all duration-150"
            style={{ width: `${progressPercentage}%` }}
          />
        </div>
      </div>

      {/* Main Typing Arena or Results Screen */}
      {status === 'finished' && completedSummary ? (
        <div className="bg-white/90 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-8 shadow-2xl space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-white/15 pb-6">
            <div>
              <div className="flex items-center gap-2 text-xs text-violet-600 dark:text-violet-300 font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>Session Complete · {completedSummary.mode}</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mt-1">
                Typing Performance Report
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {completedSummary.category} · {completedSummary.difficulty} ·{' '}
                {completedSummary.duration}s Duration
              </p>
            </div>

            {completedSummary.isNewPersonalBest ? (
              <div className="flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-amber-500/15 border border-amber-400/30 text-amber-600 dark:text-amber-300">
                <Trophy className="w-5 h-5" />
                <div>
                  <p className="text-xs font-bold">New Personal Best!</p>
                  <p className="text-[11px] opacity-85">
                    Previous record: {completedSummary.previousBestWpm} WPM
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 px-4 py-2 rounded-2xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-white/15 text-xs text-slate-600 dark:text-slate-300">
                <Award className="w-4 h-4 text-violet-400" />
                <span>
                  Personal Best:{' '}
                  <strong className="font-typing-jetbrains text-slate-900 dark:text-white">
                    {Math.max(
                      completedSummary.previousBestWpm,
                      completedSummary.wpm
                    )}{' '}
                    WPM
                  </strong>
                </span>
              </div>
            )}
          </div>

          {saveError && (
            <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-xs text-amber-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{saveError}</span>
            </div>
          )}

          {/* Primary Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/15">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Final WPM
              </p>
              <p className="text-3xl font-extrabold font-typing-jetbrains text-violet-600 dark:text-violet-300 mt-1">
                {completedSummary.wpm}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/15">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Raw WPM
              </p>
              <p className="text-3xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
                {completedSummary.rawWpm}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/15">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Accuracy
              </p>
              <p className="text-3xl font-extrabold font-typing-jetbrains text-emerald-600 dark:text-emerald-400 mt-1">
                {completedSummary.accuracy}%
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/15">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Correct Chars
              </p>
              <p className="text-3xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
                {completedSummary.correctCharacters}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/15">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Incorrect Chars
              </p>
              <p className="text-3xl font-extrabold font-typing-jetbrains text-red-500 dark:text-red-400 mt-1">
                {completedSummary.incorrectCharacters}
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/15">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Duration
              </p>
              <p className="text-3xl font-extrabold font-typing-jetbrains text-slate-900 dark:text-white mt-1">
                {completedSummary.duration}s
              </p>
            </div>
          </div>

          {/* Automatic TypeRush Performance Receipt & Record Certificate */}
          {completedSummary.receipt && (
            <div className="pt-6 border-t border-slate-200/80 dark:border-white/15">
              <PerformanceReceiptCard
                receipt={
                  receipts.find(
                    (r) => r.receiptId === completedSummary.receipt?.receiptId
                  ) || completedSummary.receipt
                }
                isOwnerView={true}
                onTogglePublicAccess={toggleReceiptPublicAccess}
                onOpenPublicPage={onOpenPublicReceipt}
              />
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-200/80 dark:border-white/15">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {savingResult
                ? 'Saving verified telemetry & official receipt to Cloud Firestore...'
                : 'Result and TypeRush Performance Receipt verified and saved to your private account.'}
            </p>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleRetrySamePassage}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 border border-slate-300 dark:border-white/25 text-xs font-semibold text-slate-900 dark:text-white transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Retry Passage
              </button>

              <button
                type="button"
                onClick={() =>
                  fetchNewPassage(difficulty, category, mode, passage)
                }
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-violet-600 hover:bg-violet-500 border border-white/25 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                New AI Test
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div
          ref={typingContainerRef}
          tabIndex={0}
          onKeyDown={handleKeyDown}
          onPaste={(e) => e.preventDefault()}
          onContextMenu={(e) => e.preventDefault()}
          onClick={() => typingContainerRef.current?.focus()}
          aria-label="Typing test passage area. Click here and begin typing to start the timer."
          className="relative bg-white/90 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 focus:border-violet-500 dark:focus:border-violet-400 rounded-2xl p-8 shadow-2xl outline-none transition-colors cursor-text min-h-[260px] flex flex-col justify-between select-none"
        >
          {isLoadingPassage ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Sparkles className="w-7 h-7 text-violet-400 animate-spin" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
                Generating {difficulty}{' '}
                {mode === 'Programming Mode' ? 'Programming' : category} passage
                with Google Gemini...
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 border-b border-slate-200/70 dark:border-white/10 pb-3">
                  <span>
                    {mode} ·{' '}
                    {mode === 'Programming Mode' ? 'Programming' : category} ·{' '}
                    {difficulty}
                  </span>
                  <span>
                    {status === 'idle'
                      ? 'Timer starts on your first keystroke or Start button'
                      : status === 'paused'
                      ? 'Timer Paused — press any key or Resume to continue'
                      : 'Live telemetry recording'}
                  </span>
                </div>

                {/* Character-by-character display with cursor */}
                <div
                  className={`${fontClass} ${fontSizeClass} tracking-wide break-words ${
                    status === 'paused' ? 'opacity-60' : ''
                  }`}
                >
                  {passage.split('').map((char, index) => {
                    const isTyped = index < typedText.length;
                    const isCurrent = index === typedText.length;
                    const typedChar = typedText[index];
                    const isCorrect = isTyped && typedChar === char;

                    let charStyle = 'text-slate-400 dark:text-slate-500';
                    if (isTyped) {
                      charStyle = isCorrect
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'bg-red-500/25 text-red-600 dark:text-red-300 underline decoration-red-400 rounded-xs';
                    }

                    let cursorStyle = '';
                    if (isCurrent) {
                      if (settings.cursorAppearance === 'block') {
                        cursorStyle =
                          'bg-violet-500/40 text-slate-900 dark:text-white rounded-xs animate-caret';
                      } else if (settings.cursorAppearance === 'underline') {
                        cursorStyle =
                          'border-b-2 border-violet-500 dark:border-violet-400 text-slate-900 dark:text-white animate-caret';
                      } else {
                        cursorStyle =
                          'border-l-2 border-violet-500 dark:border-violet-400 text-slate-900 dark:text-white animate-caret';
                      }
                    }

                    return (
                      <span
                        key={index}
                        className={`${charStyle} ${cursorStyle}`}
                      >
                        {char}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="mt-8 pt-4 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
                {settings.showShortcuts ? (
                  <div className="flex items-center gap-4">
                    <span>
                      <kbd className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-typing-jetbrains">
                        Tab
                      </kbd>{' '}
                      Restart passage
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      <kbd className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-typing-jetbrains">
                        Esc
                      </kbd>{' '}
                      New AI passage
                    </span>
                  </div>
                ) : (
                  <span>Click passage area if keyboard focus is lost</span>
                )}

                <div className="flex items-center gap-2">
                  {status === 'running' ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePause();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/30 text-amber-700 dark:text-amber-300 font-semibold transition-colors cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" />
                      Pause
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStartOrResume();
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/30 text-emerald-700 dark:text-emerald-300 font-semibold transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {status === 'paused' ? 'Resume' : 'Start'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRetrySamePassage();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-slate-800 dark:text-slate-200 font-semibold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restart
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      fetchNewPassage(difficulty, category, mode, passage);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-violet-600 hover:bg-violet-500 text-white font-semibold transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    New Passage
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {passageWarning && (
        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between px-2">
          <span>Note: {passageWarning}</span>
          <button
            type="button"
            onClick={() => fetchNewPassage(difficulty, category, mode, passage)}
            className="text-violet-500 hover:text-violet-400 font-medium cursor-pointer"
          >
            Retry Gemini Generation
          </button>
        </div>
      )}
    </div>
  );
};
