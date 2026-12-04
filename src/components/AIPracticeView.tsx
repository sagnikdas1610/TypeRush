import React, { useState } from 'react';
import {
  Sparkles,
  Play,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  BookOpen,
  Layers,
  Globe,
  Clock,
} from 'lucide-react';
import {
  CATEGORIES,
  DIFFICULTIES,
  DURATIONS,
  TYPING_MODES,
  DifficultyLevel,
  PassageCategory,
  PassageLength,
  PracticeSessionConfig,
  TestDuration,
  TypingMode,
  DEFAULT_USER_SETTINGS,
} from '../types';
import { useAuth } from '../context/AuthContext';

interface AIPracticeViewProps {
  onLaunchSession: (config: PracticeSessionConfig) => void;
}

const LENGTHS: { id: PassageLength; label: string; desc: string }[] = [
  { id: 'Short', label: 'Short', desc: '28–40 words · Quick burst' },
  { id: 'Medium', label: 'Medium', desc: '55–75 words · Standard sprint' },
  { id: 'Long', label: 'Long', desc: '95–130 words · Endurance focus' },
];

const LANGUAGES = ['English', 'Spanish', 'French', 'German'];

export const AIPracticeView: React.FC<AIPracticeViewProps> = ({
  onLaunchSession,
}) => {
  const { profile } = useAuth();
  const settings = profile?.settings || DEFAULT_USER_SETTINGS;

  const [difficulty, setDifficulty] = useState<DifficultyLevel>(
    settings.defaultDifficulty
  );
  const [category, setCategory] = useState<PassageCategory>(
    settings.defaultCategory
  );
  const [length, setLength] = useState<PassageLength>('Medium');
  const [language, setLanguage] = useState<string>(
    settings.language || 'English'
  );
  const [duration, setDuration] = useState<TestDuration>(
    settings.defaultDuration
  );
  const [mode, setMode] = useState<TypingMode>('Time Challenge');

  const [generatedPassage, setGeneratedPassage] = useState<string>('');
  const [generating, setGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [warningMsg, setWarningMsg] = useState<string | null>(null);

  const handleGeneratePreview = async () => {
    setGenerating(true);
    setErrorMsg(null);
    setWarningMsg(null);

    try {
      const response = await fetch('/api/gemini/generate-passage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          difficulty,
          category: mode === 'Programming Mode' ? 'Programming' : category,
          length,
          language,
          mode,
          previousSnippet: generatedPassage.slice(0, 80),
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.passage) {
        throw new Error(data.error || 'Failed to generate AI passage.');
      }

      setGeneratedPassage(data.passage);
      if (data.warning) {
        setWarningMsg(data.warning);
      }
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to reach Gemini API.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleStartPractice = async () => {
    if (generatedPassage) {
      onLaunchSession({
        duration,
        difficulty,
        category: mode === 'Programming Mode' ? 'Programming' : category,
        length,
        mode,
        language,
        customPassage: generatedPassage,
      });
      return;
    }

    // Generate on the fly then launch
    setGenerating(true);
    setErrorMsg(null);
    try {
      const response = await fetch('/api/gemini/generate-passage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          difficulty,
          category: mode === 'Programming Mode' ? 'Programming' : category,
          length,
          language,
          mode,
        }),
      });
      const data = await response.json();
      onLaunchSession({
        duration,
        difficulty,
        category: mode === 'Programming Mode' ? 'Programming' : category,
        length,
        mode,
        language,
        customPassage: data.passage || undefined,
      });
    } catch {
      onLaunchSession({
        duration,
        difficulty,
        category,
        length,
        mode,
        language,
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Google Gemini AI Passage Studio
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Configure custom difficulty tiers, domain categories, and passage lengths to generate tailored practice texts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left Configuration Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Difficulty Selection */}
          <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Layers className="w-4 h-4 text-violet-500" />
              <span>1. Select Difficulty Level</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {DIFFICULTIES.map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => setDifficulty(diff)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    difficulty === diff
                      ? 'bg-violet-600 text-white border-white/25 shadow'
                      : 'bg-slate-100/80 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/15 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {diff}
                </button>
              ))}
            </div>
          </div>

          {/* Category Grid */}
          <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <BookOpen className="w-4 h-4 text-blue-500" />
              <span>2. Select Knowledge Domain</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategory(cat);
                    if (cat === 'Programming') {
                      setMode('Programming Mode');
                    } else if (mode === 'Programming Mode') {
                      setMode('Time Challenge');
                    }
                  }}
                  className={`py-2.5 px-3.5 rounded-xl text-xs font-semibold text-left border transition-colors cursor-pointer ${
                    category === cat
                      ? 'bg-violet-600 text-white border-white/25 shadow'
                      : 'bg-slate-100/80 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/15 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Passage Length, Duration, Mode, and Language */}
          <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-5">
            <div>
              <label className="block text-sm font-semibold text-slate-900 dark:text-white mb-3">
                3. Passage Length
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {LENGTHS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLength(item.id)}
                    className={`p-3.5 rounded-xl text-left border transition-colors cursor-pointer ${
                      length === item.id
                        ? 'bg-violet-600 text-white border-white/25 shadow'
                        : 'bg-slate-100/80 dark:bg-slate-900/60 border-slate-200/80 dark:border-white/15 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <p className="text-xs font-bold">{item.label}</p>
                    <p
                      className={`text-[11px] mt-0.5 ${
                        length === item.id
                          ? 'text-violet-100'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-200/70 dark:border-white/10">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Timer Duration
                </label>
                <select
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value) as TestDuration)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/20 text-xs font-semibold text-slate-900 dark:text-white"
                >
                  {DURATIONS.map((d) => (
                    <option key={d} value={d}>
                      {d} seconds
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Challenge Mode
                </label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as TypingMode)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/20 text-xs font-semibold text-slate-900 dark:text-white"
                >
                  {TYPING_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  <Globe className="w-3.5 h-3.5" />
                  Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/20 text-xs font-semibold text-slate-900 dark:text-white"
                >
                  {LANGUAGES.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Right Preview & Launch Card */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 shadow-xl space-y-6">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Generated Passage Preview
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {difficulty} · {category} · {length}
              </span>
            </div>

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-400/30 text-xs text-red-300 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {warningMsg && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/30 text-xs text-amber-200">
                {warningMsg}
              </div>
            )}

            <div className="min-h-[210px] p-5 rounded-2xl bg-slate-100/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/15 flex flex-col justify-center">
              {generating ? (
                <div className="flex flex-col items-center justify-center gap-3 text-center py-8">
                  <Sparkles className="w-6 h-6 text-violet-400 animate-spin" />
                  <p className="text-xs text-slate-500 dark:text-slate-300">
                    Synthesizing fresh passage via Google Gemini...
                  </p>
                </div>
              ) : generatedPassage ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Ready for practice ({generatedPassage.split(' ').length} words)</span>
                  </div>
                  <p className="font-typing-jetbrains text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {generatedPassage}
                  </p>
                </div>
              ) : (
                <div className="text-center space-y-2 py-8">
                  <Sparkles className="w-6 h-6 text-violet-400 mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                    Click &ldquo;Preview AI Passage&rdquo; to inspect the generated text first, or launch directly into the typing arena.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-slate-200/70 dark:border-white/10">
            <button
              type="button"
              onClick={handleGeneratePreview}
              disabled={generating}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 border border-slate-300 dark:border-white/25 text-xs font-semibold text-slate-900 dark:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${generating ? 'animate-spin' : ''}`} />
              <span>{generatedPassage ? 'Regenerate Passage' : 'Preview AI Passage'}</span>
            </button>

            <button
              type="button"
              onClick={handleStartPractice}
              disabled={generating}
              className="w-full py-3 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 border border-white/25 text-sm font-semibold text-white flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer disabled:opacity-50"
            >
              <Play className="w-4 h-4" />
              <span>Start Typing Session</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
