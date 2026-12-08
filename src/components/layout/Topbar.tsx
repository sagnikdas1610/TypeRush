import { useState } from 'react';
import { LogOut, Volume2, VolumeX } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Badge, Button } from '@/components/common';
import { useAudio } from '@/features/audio/useAudio';
import { useAuth } from '@/features/authentication/useAuth';
import { getNavItemByPath } from './navigation';
import { ThemeToggle } from './ThemeToggle';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ''}${parts[1]?.[0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || 'TR';
}

export function Topbar() {
  const { pathname } = useLocation();
  const activeRoute = getNavItemByPath(pathname);
  const { preferences, setMusicEnabled, unavailableAssets } = useAudio();
  const { user, progress, signOut } = useAuth();
  const [avatarFailed, setAvatarFailed] = useState(false);

  const missingRequiredAudio =
    unavailableAssets.includes('backgroundMusic') || unavailableAssets.includes('gameOver');

  return (
    <header className="h-16 shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 flex items-center justify-between gap-4">
      <div className="min-w-0 flex items-center gap-3">
        <h1 className="text-lg font-bold text-[var(--text-primary)] truncate">
          {activeRoute.label}
        </h1>
        {progress ? (
          <Badge variant="accent" size="sm">
            Level {progress.currentLevel} • {progress.totalXp} XP
          </Badge>
        ) : (
          <Badge variant="accent" size="sm">
            {activeRoute.phaseLabel}
          </Badge>
        )}
      </div>

      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setMusicEnabled(!preferences.musicEnabled)}
          aria-label={preferences.musicEnabled ? 'Mute background music' : 'Unmute background music'}
          title={preferences.musicEnabled ? 'Mute background music' : 'Unmute background music'}
          className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          {preferences.musicEnabled ? (
            <Volume2 className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
          ) : (
            <VolumeX className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">
            {preferences.musicEnabled ? 'Music On' : 'Muted'}
          </span>
        </button>

        {missingRequiredAudio ? (
          <span title="Required owner audio files could not be loaded from public/audio/">
            <Badge variant="warning" size="sm">
              Audio Missing
            </Badge>
          </span>
        ) : null}

        <ThemeToggle />

        {user ? (
          <div className="flex items-center gap-2.5 pl-2 border-l border-[var(--border-subtle)]">
            {user.photoURL && !avatarFailed ? (
              <img
                src={user.photoURL}
                alt={user.displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="h-8 w-8 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
              />
            ) : (
              <div
                aria-hidden="true"
                className="h-8 w-8 rounded-full bg-[var(--accent-soft)] text-[var(--accent-primary)] border border-[var(--accent-primary)]/25 flex items-center justify-center text-xs font-bold shrink-0"
              >
                {getInitials(user.displayName)}
              </div>
            )}

            <div className="hidden md:block min-w-0 max-w-44">
              <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                {user.displayName}
              </p>
              <p className="text-[11px] text-[var(--text-muted)] truncate">{user.email}</p>
            </div>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => void signOut()}
              aria-label="Sign out"
              title="Sign out"
              leftIcon={<LogOut className="w-3.5 h-3.5" />}
            >
              <span className="hidden lg:inline">Sign Out</span>
            </Button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
