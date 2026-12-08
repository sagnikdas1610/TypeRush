import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { ToastProvider } from '@/app/providers/ToastProvider';
import { AppShell } from '@/components/layout/AppShell';
import { AudioProvider } from '@/features/audio/AudioContext';
import { useAudio } from '@/features/audio/useAudio';
import { AuthProvider } from '@/features/authentication/AuthProvider';
import type { AuthAdapter, AuthUserSummary } from '@/features/authentication/authContextInstance';
import { AudioManager } from '@/services/audio/AudioManager';
import type { AudioElementLike } from '@/services/audio/types';
import { DEFAULT_PLAYER_PREFERENCES, type AuthSessionData } from '@shared/index';

class SimpleAudioEl implements AudioElementLike {
  src = '';
  loop = false;
  volume = 1;
  preload = 'auto';
  currentTime = 0;
  paused = true;
  private listeners = new Map<string, Set<EventListener>>();

  async play(): Promise<void> {
    this.paused = false;
  }

  pause(): void {
    this.paused = true;
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    const fn = typeof listener === 'function' ? listener : listener.handleEvent.bind(listener);
    const set = this.listeners.get(type) ?? new Set();
    set.add(fn);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    const fn = typeof listener === 'function' ? listener : listener.handleEvent.bind(listener);
    this.listeners.get(type)?.delete(fn);
  }

  triggerError(): void {
    const event = new Event('error');
    for (const fn of this.listeners.get('error') ?? []) {
      fn(event);
    }
  }
}

function createAuthAdapter(): AuthAdapter {
  const userSummary: AuthUserSummary = {
    uid: 'uid-audio-int',
    email: 'audio@example.com',
    displayName: 'Audio Tester',
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('tok'),
  };
  const session: AuthSessionData = {
    isNewUser: false,
    user: {
      uid: 'uid-audio-int',
      email: 'audio@example.com',
      displayName: 'Audio Tester',
      photoURL: null,
      preferences: DEFAULT_PLAYER_PREFERENCES,
      createdAt: '2026-12-07T00:00:00.000Z',
      lastLoginAt: '2026-12-07T00:00:00.000Z',
    },
    progress: {
      uid: 'uid-audio-int',
      totalXp: 0,
      currentLevel: 1,
      currentStage: 1,
      completedLevelsCount: 0,
      bestWpm: 0,
      avgWpm: 0,
      avgAccuracy: 0,
      totalSessions: 0,
      totalCharacters: 0,
      totalErrors: 0,
      totalPracticeTimeMs: 0,
      currentStreak: 0,
      longestStreak: 0,
      lastDailyCompletedDate: null,
      levelStates: {},
      updatedAt: '2026-12-07T00:00:00.000Z',
    },
  };
  return {
    isConfigured: () => true,
    getMissingConfigKeys: () => [],
    subscribeAuthState: (cb) => {
      cb(userSummary);
      return () => {};
    },
    signInWithGoogle: async () => userSummary,
    signOut: async () => {},
    syncSession: async () => session,
    formatError: (e) => (e instanceof Error ? e.message : 'Error'),
  };
}

function PlayTriggerHelper() {
  const { playGameOver } = useAudio();
  const navigate = useNavigate();
  return (
    <div>
      <button type="button" onClick={() => void playGameOver('sess-go-1')}>
        Trigger Game Over
      </button>
      <button type="button" onClick={() => navigate('/')}>
        Return Home
      </button>
    </div>
  );
}

describe('Phase 13 Audio Integration (AppShell & Topbar)', () => {
  it('automatically resumes BGM when navigating away after Game Over pause', async () => {
    const user = userEvent.setup();
    const manager = new AudioManager({
      storageKey: 'test_audio_route_resume',
      createAudioElement: () => new SimpleAudioEl(),
    });
    const resumeSpy = vi.spyOn(manager, 'resumeAfterGameOver');

    render(
      <ThemeProvider>
        <AudioProvider manager={manager}>
          <ToastProvider>
            <AuthProvider adapter={createAuthAdapter()}>
              <MemoryRouter initialEntries={['/play/1']}>
                <Routes>
                  <Route element={<AppShell />}>
                    <Route path="/play/:levelNumber" element={<PlayTriggerHelper />} />
                    <Route path="/" element={<div>Dashboard Route</div>} />
                  </Route>
                </Routes>
              </MemoryRouter>
            </AuthProvider>
          </ToastProvider>
        </AudioProvider>
      </ThemeProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Trigger Game Over' }));
    await waitFor(() => {
      expect(manager.getSnapshot().bgmPausedForGameOver).toBe(true);
    });

    await user.click(screen.getByRole('button', { name: 'Return Home' }));
    expect(await screen.findByText('Dashboard Route')).toBeInTheDocument();
    await waitFor(() => {
      expect(resumeSpy).toHaveBeenCalledTimes(1);
      expect(manager.getSnapshot().bgmPausedForGameOver).toBe(false);
    });
  });

  it('displays Audio Missing indicator in Topbar when required BGM or Game Over audio fails to load', async () => {
    const elements: SimpleAudioEl[] = [];
    const manager = new AudioManager({
      storageKey: 'test_audio_missing_indicator',
      createAudioElement: () => {
        const el = new SimpleAudioEl();
        elements.push(el);
        return el;
      },
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});

    render(
      <ThemeProvider>
        <AudioProvider manager={manager}>
          <ToastProvider>
            <AuthProvider adapter={createAuthAdapter()}>
              <MemoryRouter initialEntries={['/']}>
                <Routes>
                  <Route element={<AppShell />}>
                    <Route path="/" element={<div>Dashboard Route</div>} />
                  </Route>
                </Routes>
              </MemoryRouter>
            </AuthProvider>
          </ToastProvider>
        </AudioProvider>
      </ThemeProvider>,
    );

    expect(screen.queryByText('Audio Missing')).not.toBeInTheDocument();

    // Exhaust .mp3 -> .ogg -> .wav fallback attempts on BGM element
    const bgm = elements[0]!;
    bgm.triggerError();
    bgm.triggerError();
    bgm.triggerError();

    expect(await screen.findByText('Audio Missing')).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
