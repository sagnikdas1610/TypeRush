import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPage } from '@/app/pages/SettingsPage';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { THEME_STORAGE_KEY } from '@/app/providers/themeContextInstance';
import { ToastProvider } from '@/app/providers/ToastProvider';
import { AudioProvider } from '@/features/audio/AudioContext';
import { AuthProvider } from '@/features/authentication/AuthProvider';
import type { AuthAdapter, AuthUserSummary } from '@/features/authentication/authContextInstance';
import { AUDIO_STORAGE_KEY, AudioManager } from '@/services/audio/AudioManager';
import type { AudioElementLike } from '@/services/audio/types';
import {
  DEFAULT_PLAYER_PREFERENCES,
  type AuthSessionData,
  type PlayerProfile,
  type UpdateProfileInput,
} from '@shared/index';

class FakeAudioElement implements AudioElementLike {
  src = '';
  loop = false;
  volume = 1;
  preload = 'auto';
  currentTime = 0;
  paused = true;
  async play(): Promise<void> {
    this.paused = false;
  }
  pause(): void {
    this.paused = true;
  }
  addEventListener(): void {}
  removeEventListener(): void {}
}

function createAuthAdapter(
  initialName = 'Settings Player',
  themePref: 'light' | 'dark' | 'system' = 'system',
): AuthAdapter {
  const userSummary: AuthUserSummary = {
    uid: 'uid-settings-ui',
    email: 'settings@example.com',
    displayName: initialName,
    photoURL: null,
    getIdToken: vi.fn().mockResolvedValue('settings-tok'),
  };

  const session: AuthSessionData = {
    isNewUser: false,
    user: {
      uid: 'uid-settings-ui',
      email: 'settings@example.com',
      displayName: initialName,
      photoURL: null,
      preferences: {
        theme: themePref,
        audio: { ...DEFAULT_PLAYER_PREFERENCES.audio },
      },
      createdAt: '2026-12-07T00:00:00.000Z',
      lastLoginAt: '2026-12-07T00:00:00.000Z',
    },
    progress: {
      uid: 'uid-settings-ui',
      totalXp: 250,
      currentLevel: 2,
      currentStage: 1,
      completedLevelsCount: 1,
      bestWpm: 45,
      avgWpm: 42,
      avgAccuracy: 95,
      totalSessions: 2,
      totalCharacters: 200,
      totalErrors: 3,
      totalPracticeTimeMs: 30000,
      currentStreak: 1,
      longestStreak: 1,
      lastDailyCompletedDate: '2026-12-07',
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

describe('Phase 14 SettingsPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.dataset.theme = 'light';
    document.documentElement.classList.remove('dark');
  });

  it('validates & saves display name, syncs theme choices, and tests/saves/resets audio controls', async () => {
    const user = userEvent.setup();
    const manager = new AudioManager({
      storageKey: AUDIO_STORAGE_KEY,
      createAudioElement: () => new FakeAudioElement(),
    });
    const previewSpy = vi.spyOn(manager, 'previewSfx');

    let serverProfile: PlayerProfile = {
      uid: 'uid-settings-ui',
      email: 'settings@example.com',
      displayName: 'Settings Player',
      photoURL: null,
      preferences: DEFAULT_PLAYER_PREFERENCES,
      createdAt: '2026-12-07T00:00:00.000Z',
      lastLoginAt: '2026-12-07T00:00:00.000Z',
    };

    const saveProfile = vi.fn(async (input: UpdateProfileInput) => {
      serverProfile = {
        ...serverProfile,
        displayName: input.displayName ?? serverProfile.displayName,
        preferences: {
          theme: input.preferences?.theme ?? serverProfile.preferences.theme,
          audio: {
            ...serverProfile.preferences.audio,
            ...(input.preferences?.audio ?? {}),
          },
        },
      };
      return { user: serverProfile };
    });

    render(
      <ThemeProvider>
        <AudioProvider manager={manager}>
          <ToastProvider>
            <AuthProvider adapter={createAuthAdapter()}>
              <SettingsPage saveProfile={saveProfile} />
            </AuthProvider>
          </ToastProvider>
        </AudioProvider>
      </ThemeProvider>,
    );

    // Wait for auth session hydration
    const nameInput = await screen.findByLabelText('Display Name');
    await waitFor(() => {
      expect(nameInput).toHaveValue('Settings Player');
    });

    // Reject too-short display name without calling API
    await user.clear(nameInput);
    await user.type(nameInput, 'X');
    await user.click(screen.getByRole('button', { name: 'Save Display Name' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Display name must be at least 2 characters/i,
    );
    expect(saveProfile).not.toHaveBeenCalled();

    // Save valid display name
    await user.clear(nameInput);
    await user.type(nameInput, 'Nova Racer');
    await user.click(screen.getByRole('button', { name: 'Save Display Name' }));
    await waitFor(() => {
      expect(saveProfile).toHaveBeenCalledWith({ displayName: 'Nova Racer' });
    });

    // Switch theme to Dark
    await user.click(screen.getByRole('button', { name: /Dark/i }));
    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark');
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
      expect(saveProfile).toHaveBeenCalledWith({ preferences: { theme: 'dark' } });
    });

    // Adjust Audio sliders, toggle music switch, Test SFX, Save Audio Preferences
    const musicSlider = screen.getByLabelText('Background music volume');
    fireEvent.change(musicSlider, { target: { value: '30' } });
    const sfxSlider = screen.getByLabelText('Sound effects volume');
    fireEvent.change(sfxSlider, { target: { value: '90' } });

    await user.click(screen.getByRole('switch', { name: 'Toggle background music' }));
    expect(manager.getSnapshot().preferences).toEqual({
      musicEnabled: false,
      sfxEnabled: true,
      musicVolume: 0.3,
      sfxVolume: 0.9,
    });

    await user.click(screen.getByRole('button', { name: 'Test SFX' }));
    await waitFor(() => {
      expect(previewSpy).toHaveBeenCalledTimes(1);
    });

    await user.click(screen.getByRole('button', { name: 'Save Audio Preferences' }));
    await waitFor(() => {
      expect(saveProfile).toHaveBeenCalledWith({
        preferences: {
          audio: {
            musicEnabled: false,
            sfxEnabled: true,
            musicVolume: 0.3,
            sfxVolume: 0.9,
          },
        },
      });
    });

    // Reset Audio Defaults
    await user.click(screen.getByRole('button', { name: 'Reset Defaults' }));
    await waitFor(() => {
      expect(manager.getSnapshot().preferences).toEqual(DEFAULT_PLAYER_PREFERENCES.audio);
      expect(saveProfile).toHaveBeenCalledWith({
        preferences: { audio: DEFAULT_PLAYER_PREFERENCES.audio },
      });
    });
  });

  it('restores saved theme and audio preferences across remount/reload from localStorage', async () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    window.localStorage.setItem(
      AUDIO_STORAGE_KEY,
      JSON.stringify({
        musicEnabled: false,
        sfxEnabled: true,
        musicVolume: 0.2,
        sfxVolume: 0.65,
      }),
    );

    const manager = new AudioManager({
      storageKey: AUDIO_STORAGE_KEY,
      createAudioElement: () => new FakeAudioElement(),
    });

    const adapter = createAuthAdapter('Reload Player', 'dark');
    // Pre-populate same prefs in backend session sync so AuthProvider keeps them
    const origSync = adapter.syncSession;
    adapter.syncSession = async (token) => {
      const res = await origSync(token);
      res.user.preferences.audio = {
        musicEnabled: false,
        sfxEnabled: true,
        musicVolume: 0.2,
        sfxVolume: 0.65,
      };
      return res;
    };

    const { unmount } = render(
      <ThemeProvider>
        <AudioProvider manager={manager}>
          <ToastProvider>
            <AuthProvider adapter={adapter}>
              <SettingsPage />
            </AuthProvider>
          </ToastProvider>
        </AudioProvider>
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark');
      expect(screen.getByLabelText('Background music volume')).toHaveValue('20');
      expect(screen.getByLabelText('Sound effects volume')).toHaveValue('65');
    });

    unmount();

    const remountManager = new AudioManager({
      storageKey: AUDIO_STORAGE_KEY,
      createAudioElement: () => new FakeAudioElement(),
    });

    render(
      <ThemeProvider>
        <AudioProvider manager={remountManager}>
          <ToastProvider>
            <AuthProvider adapter={adapter}>
              <SettingsPage />
            </AuthProvider>
          </ToastProvider>
        </AudioProvider>
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(document.documentElement.dataset.theme).toBe('dark');
      expect(screen.getByLabelText('Background music volume')).toHaveValue('20');
      expect(screen.getByRole('switch', { name: 'Toggle background music' })).toHaveAttribute(
        'aria-checked',
        'false',
      );
    });
  });
});
