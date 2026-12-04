import React, { useState, useEffect } from 'react';
import {
  Keyboard,
  Palette,
  Volume2,
  User as UserIcon,
  CheckCircle2,
  LogOut,
  Mail,
} from 'lucide-react';
import {
  CATEGORIES,
  DIFFICULTIES,
  DURATIONS,
  DEFAULT_USER_SETTINGS,
  DifficultyLevel,
  PassageCategory,
  TestDuration,
  UserSettings,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { useAudio } from '../context/AudioContext';

export const SettingsView: React.FC = () => {
  const {
    profile,
    updateUserSettings,
    updateUserProfileInfo,
    resetPassword,
    signOut,
  } = useAuth();
  const {
    musicEnabled,
    volume,
    soundEffectsEnabled,
    setMusicEnabled,
    setVolume,
    setSoundEffectsEnabled,
  } = useAudio();

  const settings = profile?.settings || DEFAULT_USER_SETTINGS;

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [leaderboardOptIn, setLeaderboardOptIn] = useState(
    profile?.leaderboardOptIn ?? true
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setLeaderboardOptIn(profile.leaderboardOptIn);
    }
  }, [profile]);

  const showToast = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => {
      setStatusMessage(null);
    }, 3000);
  };

  const handleSettingChange = async (partial: Partial<UserSettings>) => {
    await updateUserSettings(partial);
    showToast('Preferences saved to Cloud Firestore.');
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateUserProfileInfo(displayName, leaderboardOptIn);
    showToast('Account profile updated.');
  };

  const handlePasswordReset = async () => {
    if (!profile?.email) return;
    await resetPassword(profile.email);
    showToast(`Password reset email sent to ${profile.email}.`);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Platform Settings &amp; Preferences
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Customize your typing mechanics, visual theme, background soundtrack, and account profile.
          </p>
        </div>

        {statusMessage && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4" />
            <span>{statusMessage}</span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Typing Settings */}
        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/15 pb-3">
            <Keyboard className="w-4 h-4 text-violet-500" />
            <h2>Typing Defaults</h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Default Test Duration
              </label>
              <select
                value={settings.defaultDuration}
                onChange={(e) =>
                  handleSettingChange({
                    defaultDuration: Number(e.target.value) as TestDuration,
                  })
                }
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
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Default Difficulty
              </label>
              <select
                value={settings.defaultDifficulty}
                onChange={(e) =>
                  handleSettingChange({
                    defaultDifficulty: e.target.value as DifficultyLevel,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/20 text-xs font-semibold text-slate-900 dark:text-white"
              >
                {DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Default Category
              </label>
              <select
                value={settings.defaultCategory}
                onChange={(e) =>
                  handleSettingChange({
                    defaultCategory: e.target.value as PassageCategory,
                  })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/20 text-xs font-semibold text-slate-900 dark:text-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Language
              </label>
              <select
                value={settings.language}
                onChange={(e) =>
                  handleSettingChange({ language: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200/80 dark:border-white/20 text-xs font-semibold text-slate-900 dark:text-white"
              >
                {['English', 'Spanish', 'French', 'German'].map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-white/10 text-xs">
            <label className="flex items-center justify-between cursor-pointer">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Show Live WPM During Test
              </span>
              <input
                type="checkbox"
                checked={settings.showLiveWpm}
                onChange={(e) =>
                  handleSettingChange({ showLiveWpm: e.target.checked })
                }
                className="w-4 h-4 accent-violet-600 rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Show Live Accuracy Percentage
              </span>
              <input
                type="checkbox"
                checked={settings.showAccuracy}
                onChange={(e) =>
                  handleSettingChange({ showAccuracy: e.target.checked })
                }
                className="w-4 h-4 accent-violet-600 rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Show Keyboard Shortcuts Footer
              </span>
              <input
                type="checkbox"
                checked={settings.showShortcuts}
                onChange={(e) =>
                  handleSettingChange({ showShortcuts: e.target.checked })
                }
                className="w-4 h-4 accent-violet-600 rounded cursor-pointer"
              />
            </label>

            <div className="flex items-center justify-between pt-1">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Daily Practice Goal (Minutes)
              </span>
              <input
                type="number"
                min={5}
                max={240}
                value={settings.dailyGoalMinutes}
                onChange={(e) =>
                  handleSettingChange({
                    dailyGoalMinutes: Math.min(
                      240,
                      Math.max(5, Number(e.target.value) || 15)
                    ),
                  })
                }
                className="w-20 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-white/20 text-right font-typing-jetbrains text-slate-900 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* 2. Appearance Settings */}
        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/15 pb-3">
            <Palette className="w-4 h-4 text-blue-500" />
            <h2>Appearance &amp; Typography</h2>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-2">
                Interface Theme
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                {(['dark', 'light'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleSettingChange({ theme: t })}
                    className={`py-2.5 px-4 rounded-xl font-semibold capitalize border transition-colors cursor-pointer ${
                      settings.theme === t
                        ? 'bg-violet-600 text-white border-white/25 shadow'
                        : 'bg-slate-100 dark:bg-slate-900/60 border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {t} Theme
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-2">
                Accent Color
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {(['violet', 'blue', 'purple'] as const).map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => handleSettingChange({ accentColor: color })}
                    className={`py-2 px-3 rounded-xl font-semibold capitalize border transition-colors cursor-pointer ${
                      settings.accentColor === color
                        ? 'bg-violet-600 text-white border-white/25 shadow'
                        : 'bg-slate-100 dark:bg-slate-900/60 border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {color}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Typing Font
                </label>
                <select
                  value={settings.typingFont}
                  onChange={(e) =>
                    handleSettingChange({
                      typingFont: e.target.value as 'jetbrains' | 'ibm' | 'space',
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-white/20 font-semibold text-slate-900 dark:text-white"
                >
                  <option value="jetbrains">JetBrains Mono</option>
                  <option value="ibm">IBM Plex Mono</option>
                  <option value="space">Space Mono</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Passage Font Size
                </label>
                <select
                  value={settings.fontSize}
                  onChange={(e) =>
                    handleSettingChange({
                      fontSize: e.target.value as 'md' | 'lg' | 'xl',
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-white/20 font-semibold text-slate-900 dark:text-white"
                >
                  <option value="md">Medium (18px)</option>
                  <option value="lg">Large (20px)</option>
                  <option value="xl">Extra Large (24px)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Cursor Style
                </label>
                <select
                  value={settings.cursorAppearance}
                  onChange={(e) =>
                    handleSettingChange({
                      cursorAppearance: e.target.value as
                        | 'line'
                        | 'block'
                        | 'underline',
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-white/20 font-semibold text-slate-900 dark:text-white"
                >
                  <option value="line">Vertical Line</option>
                  <option value="block">Solid Block</option>
                  <option value="underline">Underline</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Audio Settings */}
        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/15 pb-3">
            <Volume2 className="w-4 h-4 text-purple-500" />
            <h2>Background Music &amp; Sound Effects</h2>
          </div>

          <div className="space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Lo-Fi Gaming Background Music
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  Streams /audio/background.mp3 seamlessly across views
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMusicEnabled(!musicEnabled)}
                className={`px-4 py-1.5 rounded-full font-semibold border transition-colors cursor-pointer ${
                  musicEnabled
                    ? 'bg-violet-600 text-white border-white/25'
                    : 'bg-slate-200 dark:bg-slate-800 border-transparent text-slate-500'
                }`}
              >
                {musicEnabled ? 'Music ON' : 'Music OFF'}
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Music Volume
                </span>
                <span className="font-typing-jetbrains text-slate-600 dark:text-slate-300">
                  {Math.round(volume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                className="w-full accent-violet-500 cursor-pointer h-2 bg-slate-300 dark:bg-slate-700 rounded-lg"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-white/10">
              <div>
                <p className="font-semibold text-slate-800 dark:text-slate-200">
                  Mechanical Keystroke Sound Effects
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  Synthesized tactile feedback on key press and test completion
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSoundEffectsEnabled(!soundEffectsEnabled)}
                className={`px-4 py-1.5 rounded-full font-semibold border transition-colors cursor-pointer ${
                  soundEffectsEnabled
                    ? 'bg-violet-600 text-white border-white/25'
                    : 'bg-slate-200 dark:bg-slate-800 border-transparent text-slate-500'
                }`}
              >
                {soundEffectsEnabled ? 'SFX ON' : 'SFX OFF'}
              </button>
            </div>
          </div>
        </div>

        {/* 4. Account Settings */}
        <div className="bg-white/80 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white border-b border-slate-200/70 dark:border-white/15 pb-3">
            <UserIcon className="w-4 h-4 text-emerald-500" />
            <h2>Account &amp; Security</h2>
          </div>

          <form onSubmit={handleSaveAccount} className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Public Display Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-white/20 text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Account Email (Private)
              </label>
              <input
                type="email"
                disabled
                value={profile?.email || ''}
                className="w-full px-3.5 py-2 rounded-xl bg-slate-200/70 dark:bg-slate-900/40 border border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400"
              />
            </div>

            <label className="flex items-center justify-between cursor-pointer pt-1">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Participate in Public Global Leaderboard
              </span>
              <input
                type="checkbox"
                checked={leaderboardOptIn}
                onChange={(e) => setLeaderboardOptIn(e.target.checked)}
                className="w-4 h-4 accent-violet-600 rounded cursor-pointer"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/70 dark:border-white/10">
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold cursor-pointer"
              >
                Save Account Changes
              </button>

              <div className="flex items-center gap-2">
                {profile?.email && (
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-slate-800 dark:text-slate-200 font-semibold cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    Reset Password
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => signOut()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-400/30 text-red-600 dark:text-red-300 font-semibold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
