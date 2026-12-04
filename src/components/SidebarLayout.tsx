import React from 'react';
import {
  LayoutDashboard,
  Keyboard,
  Sparkles,
  BarChart3,
  Trophy,
  Settings,
  User as UserIcon,
  LogOut,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Music,
} from 'lucide-react';
import { NavigationTab, DEFAULT_USER_SETTINGS } from '../types';
import { useAuth } from '../context/AuthContext';
import { useAudio } from '../context/AudioContext';

interface SidebarLayoutProps {
  activeTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavigationTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'typing-test', label: 'Typing Test', icon: Keyboard },
  { id: 'ai-practice', label: 'AI Practice', icon: Sparkles },
  { id: 'statistics', label: 'Statistics', icon: BarChart3 },
  { id: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'profile', label: 'Profile', icon: UserIcon },
];

export const SidebarLayout: React.FC<SidebarLayoutProps> = ({
  activeTab,
  onSelectTab,
  children,
}) => {
  const { profile, signOut } = useAuth();
  const {
    isPlaying,
    isMuted,
    volume,
    musicEnabled,
    togglePlay,
    toggleMute,
    setVolume,
    setMusicEnabled,
  } = useAudio();

  const settings = profile?.settings || DEFAULT_USER_SETTINGS;
  const accent = settings.accentColor;

  const activeNavClasses =
    accent === 'blue'
      ? 'bg-blue-600 text-white border-white/25 shadow-lg'
      : accent === 'purple'
      ? 'bg-purple-600 text-white border-white/25 shadow-lg'
      : 'bg-violet-600 text-white border-white/25 shadow-lg';

  const currentTabTitle =
    NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Dashboard';

  // Prevent audio buttons from stealing focus from the typing engine
  const preventFocusLoss = (e: React.MouseEvent) => {
    e.preventDefault();
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex relative overflow-x-hidden transition-colors">
      {/* Ambient Liquid Glass Mesh Background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-48 -left-48 w-[500px] h-[500px] rounded-full bg-violet-500/10 dark:bg-violet-600/15 blur-3xl" />
        <div className="absolute top-1/4 -right-48 w-[460px] h-[460px] rounded-full bg-blue-500/10 dark:bg-blue-600/15 blur-3xl" />
        <div className="absolute -bottom-48 left-1/3 w-[500px] h-[500px] rounded-full bg-purple-500/10 dark:bg-purple-600/15 blur-3xl" />
      </div>

      {/* Left Sidebar Navigation (260px fixed on desktop) */}
      <aside className="relative z-20 w-64 shrink-0 border-r border-slate-200/80 dark:border-white/15 bg-white/75 dark:bg-white/5 backdrop-blur-xl flex flex-col justify-between p-5">
        <div className="space-y-6">
          {/* Brand Title */}
          <div className="flex items-center justify-between px-2">
            <button
              type="button"
              onClick={() => onSelectTab('dashboard')}
              className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 cursor-pointer"
            >
              TypeRush
            </button>
          </div>

          {/* 7 Sidebar Navigation Links */}
          <nav className="space-y-1.5" aria-label="Main Navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl text-sm font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? activeNavClasses
                      : 'border-transparent text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Audio Dock & User Quick Profile */}
        <div className="space-y-4 pt-6 border-t border-slate-200/80 dark:border-white/15">
          {/* Non-Interrupting Lo-Fi Audio Controller */}
          <div
            onMouseDown={preventFocusLoss}
            className="bg-slate-100/90 dark:bg-white/10 backdrop-blur-xl border border-slate-200/80 dark:border-white/25 rounded-2xl p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Music className="w-3.5 h-3.5 text-violet-500 dark:text-violet-400" />
                <span>Lo-Fi Soundtrack</span>
              </div>
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={preventFocusLoss}
                onClick={() => setMusicEnabled(!musicEnabled)}
                className={`px-2 py-0.5 text-[11px] font-medium rounded-full border transition-colors cursor-pointer ${
                  musicEnabled
                    ? 'bg-violet-600/20 border-violet-400/40 text-violet-700 dark:text-violet-300'
                    : 'bg-slate-200 dark:bg-slate-800 border-transparent text-slate-500'
                }`}
              >
                {musicEnabled ? 'ON' : 'OFF'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={preventFocusLoss}
                onClick={togglePlay}
                aria-label={isPlaying ? 'Pause music' : 'Play music'}
                className="w-8 h-8 rounded-xl bg-violet-600 hover:bg-violet-500 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onMouseDown={preventFocusLoss}
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute music' : 'Mute music'}
                className="w-8 h-8 rounded-xl bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300/80 dark:hover:bg-white/20 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-3.5 h-3.5" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5" />
                )}
              </button>

              <input
                type="range"
                tabIndex={-1}
                min={0}
                max={1}
                step={0.02}
                value={isMuted ? 0 : volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                aria-label="Music volume"
                className="w-full accent-violet-500 cursor-pointer h-1.5 bg-slate-300 dark:bg-slate-700 rounded-lg"
              />
            </div>
          </div>

          {/* Signed-in User Summary */}
          <div className="flex items-center justify-between gap-2 px-1">
            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer group"
            >
              <div className="w-8 h-8 rounded-full bg-violet-600/20 border border-violet-400/30 flex items-center justify-center text-xs font-bold text-violet-700 dark:text-violet-300 shrink-0">
                {(profile?.displayName || 'T').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate group-hover:text-violet-500 dark:group-hover:text-violet-300 transition-colors">
                  {profile?.displayName || 'Typist'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {profile?.email || ''}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => signOut()}
              title="Sign Out"
              aria-label="Sign Out"
              className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-white/10 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        {/* Top Workspace Header (SaaS Top Bar Contract: Breadcrumb on left, 1 primary action on right) */}
        <header className="flex items-center justify-between gap-8 px-8 py-4 border-b border-slate-200/80 dark:border-white/15 bg-white/60 dark:bg-white/5 backdrop-blur-xl">
          <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            <span>Workspace</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {currentTabTitle}
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab('typing-test')}
              className="px-4 py-2 text-xs font-semibold text-white bg-violet-600 hover:bg-violet-500 rounded-full border border-white/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Quick Start Test
            </button>
          </div>
        </header>

        {/* Scrollable Viewport Content */}
        <main className="flex-1 p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
