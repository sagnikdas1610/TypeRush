import { type FormEvent, useState } from 'react';
import {
  DEFAULT_PLAYER_PREFERENCES,
  UpdateProfileSchema,
  type PlayerProfile,
  type UpdateProfileInput,
} from '@shared/index';
import {
  CheckCircle2,
  LogOut,
  Monitor,
  Moon,
  Music,
  Palette,
  RotateCcw,
  Save,
  Settings,
  Sun,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ThemePreference } from '@/app/providers/themeContextInstance';
import { useTheme } from '@/app/providers/useTheme';
import { useToast } from '@/app/providers/useToast';
import { Badge, Button, Card } from '@/components/common';
import { useAudio } from '@/features/audio/useAudio';
import { useAuth } from '@/features/authentication/useAuth';
import { updatePlayerProfile } from '@/services/api/playerApi';

export interface SettingsPageProps {
  saveProfile?: (input: UpdateProfileInput) => Promise<{ user: PlayerProfile }>;
}

const THEME_OPTIONS: Array<{
  value: ThemePreference;
  label: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    value: 'light',
    label: 'Light',
    description: 'High-clarity slate & sky daylight palette.',
    icon: Sun,
  },
  {
    value: 'dark',
    label: 'Dark',
    description: 'Deep charcoal cockpit for low-glare sessions.',
    icon: Moon,
  },
  {
    value: 'system',
    label: 'System',
    description: 'Follow your desktop operating system preference.',
    icon: Monitor,
  },
];

export function SettingsPage({
  saveProfile = updatePlayerProfile,
}: SettingsPageProps) {
  const { user, signOut, updateLocalUser } = useAuth();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();
  const {
    preferences,
    setMusicEnabled,
    setSfxEnabled,
    setMusicVolume,
    setSfxVolume,
    applyPreferences,
    previewSfx,
    getAssetStatuses,
  } = useAudio();

  const [draftName, setDraftName] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);
  const [savingAudio, setSavingAudio] = useState(false);
  const [testingSfx, setTestingSfx] = useState(false);

  const displayNameValue = draftName ?? user?.displayName ?? '';
  const assetStatuses = getAssetStatuses();
  const requiredStatuses = assetStatuses.filter((item) => !item.optional);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = displayNameValue.trim();
    const parsed = UpdateProfileSchema.safeParse({ displayName: trimmed });
    if (!parsed.success) {
      setNameError(parsed.error.issues[0]?.message ?? 'Enter a valid display name (2–40 chars).');
      return;
    }

    setNameError(null);
    setSavingProfile(true);
    try {
      const res = await saveProfile({ displayName: trimmed });
      updateLocalUser(res.user);
      setDraftName(null);
      showToast({
        title: 'Display Name Saved',
        description: `Signed profile updated to "${res.user.displayName}".`,
        variant: 'success',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to save display name.';
      setNameError(message);
      showToast({
        title: 'Profile Update Failed',
        description: message,
        variant: 'error',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSelectTheme = async (next: ThemePreference) => {
    setTheme(next);
    setSavingTheme(true);
    try {
      const res = await saveProfile({ preferences: { theme: next } });
      updateLocalUser(res.user);
      showToast({
        title: 'Appearance Updated',
        description: `Theme preference saved as ${next}.`,
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Cloud Sync Failed',
        description:
          err instanceof Error
            ? err.message
            : 'Saved theme locally, but failed to sync to Cloud Firestore.',
        variant: 'error',
      });
    } finally {
      setSavingTheme(false);
    }
  };

  const handleTestSfx = async () => {
    setTestingSfx(true);
    try {
      const outcome = await previewSfx();
      if (outcome === 'played') {
        showToast({
          title: 'SFX Preview Played',
          description: `Tested at ${Math.round(preferences.sfxVolume * 100)}% SFX volume.`,
          variant: 'success',
        });
      } else if (outcome === 'muted') {
        showToast({
          title: 'Sound Effects Muted',
          description: 'Enable Sound Effects or raise SFX volume above 0% to preview.',
          variant: 'info',
        });
      } else {
        showToast({
          title: 'SFX Unavailable',
          description: 'Could not play owner SFX file in this environment.',
          variant: 'warning',
        });
      }
    } finally {
      setTestingSfx(false);
    }
  };

  const handleSaveAudio = async () => {
    setSavingAudio(true);
    try {
      const res = await saveProfile({
        preferences: {
          audio: {
            musicEnabled: preferences.musicEnabled,
            sfxEnabled: preferences.sfxEnabled,
            musicVolume: preferences.musicVolume,
            sfxVolume: preferences.sfxVolume,
          },
        },
      });
      updateLocalUser(res.user);
      showToast({
        title: 'Audio Preferences Saved',
        description: 'Music and SFX levels synced to your account.',
        variant: 'success',
      });
    } catch (err) {
      showToast({
        title: 'Audio Save Failed',
        description:
          err instanceof Error
            ? err.message
            : 'Saved locally, but failed to sync audio settings to server.',
        variant: 'error',
      });
    } finally {
      setSavingAudio(false);
    }
  };

  const handleResetAudioDefaults = async () => {
    const defaults = DEFAULT_PLAYER_PREFERENCES.audio;
    applyPreferences(defaults);
    setSavingAudio(true);
    try {
      const res = await saveProfile({ preferences: { audio: defaults } });
      updateLocalUser(res.user);
      showToast({
        title: 'Audio Reset to Defaults',
        description: 'Restored default music and SFX preferences.',
        variant: 'info',
      });
    } catch (err) {
      showToast({
        title: 'Reset Sync Failed',
        description: err instanceof Error ? err.message : 'Unable to sync reset preferences.',
        variant: 'error',
      });
    } finally {
      setSavingAudio(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card padding="md">
        <div className="flex items-center gap-2.5">
          <Settings className="w-5 h-5 text-[var(--accent-primary)]" aria-hidden="true" />
          <div>
            <h2 className="text-lg font-bold text-[var(--text-primary)]">
              Settings & Persistent Preferences
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Customize your profile name, Light/Dark theme, and audio channels. Changes persist
              locally and sync to your TypeRush profile.
            </p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card padding="lg">
          <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[var(--text-primary)]">Player Profile</h3>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="settings-display-name"
                className="block text-xs font-medium text-[var(--text-secondary)]"
              >
                Display Name
              </label>
              <input
                id="settings-display-name"
                type="text"
                value={displayNameValue}
                maxLength={40}
                onChange={(e) => {
                  setDraftName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder="Enter display name (2-40 characters)"
                className="w-full h-10 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              />
              {nameError ? (
                <p role="alert" className="text-xs text-[var(--semantic-danger)]">
                  {nameError}
                </p>
              ) : (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Shown on leaderboards and published performance receipts.
                </p>
              )}
            </div>

            <div className="space-y-1">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">
                Google Account Email (Private)
              </span>
              <p className="text-sm font-mono text-[var(--text-primary)]">
                {user?.email ?? '—'}
              </p>
            </div>

            <div className="pt-1">
              <Button
                type="submit"
                variant="primary"
                size="sm"
                loading={savingProfile}
                leftIcon={<Save className="w-4 h-4" />}
              >
                Save Display Name
              </Button>
            </div>
          </form>
        </Card>

        <Card padding="lg" className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[var(--text-primary)]">Appearance</h3>
            </div>
            <Badge variant="neutral" size="sm">
              Active: {resolvedTheme === 'dark' ? 'Dark' : 'Light'}
              {savingTheme ? ' (Syncing...)' : ''}
            </Badge>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {THEME_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const selected = theme === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => void handleSelectTheme(opt.value)}
                  className={`rounded-[var(--radius-md)] border p-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)]/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-2 font-semibold text-sm text-[var(--text-primary)]">
                    <Icon className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
                    {opt.label}
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">
                    {opt.description}
                  </p>
                </button>
              );
            })}
          </div>
        </Card>
      </div>

      <Card padding="lg" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[var(--text-primary)]">Audio Settings</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {requiredStatuses.map((asset) => (
              <Badge
                key={asset.key}
                variant={asset.available ? 'success' : 'warning'}
                size="sm"
                icon={<CheckCircle2 className="w-3 h-3" />}
              >
                {asset.key === 'backgroundMusic' ? 'BGM Track' : 'Game Over Track'}:{' '}
                {asset.available ? 'Ready' : 'Missing'}
              </Badge>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  Background Music
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.musicEnabled}
                aria-label="Toggle background music"
                onClick={() => setMusicEnabled(!preferences.musicEnabled)}
                className={`px-3 py-1 rounded-[var(--radius-full)] text-xs font-semibold border cursor-pointer transition-colors ${
                  preferences.musicEnabled
                    ? 'bg-[var(--accent-primary)] text-white border-transparent'
                    : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-subtle)]'
                }`}
              >
                {preferences.musicEnabled ? 'On' : 'Muted'}
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>Music Volume</span>
                <span className="font-mono font-semibold tabular-nums">
                  {Math.round(preferences.musicVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(preferences.musicVolume * 100)}
                aria-label="Background music volume"
                onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
                className="w-full accent-[var(--accent-primary)] cursor-pointer"
              />
            </div>
          </div>

          <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {preferences.sfxEnabled ? (
                  <Volume2 className="w-4 h-4 text-[var(--accent-primary)]" aria-hidden="true" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[var(--text-muted)]" aria-hidden="true" />
                )}
                <span className="text-sm font-semibold text-[var(--text-primary)]">
                  Sound Effects & Game Over
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={preferences.sfxEnabled}
                aria-label="Toggle sound effects"
                onClick={() => setSfxEnabled(!preferences.sfxEnabled)}
                className={`px-3 py-1 rounded-[var(--radius-full)] text-xs font-semibold border cursor-pointer transition-colors ${
                  preferences.sfxEnabled
                    ? 'bg-[var(--accent-primary)] text-white border-transparent'
                    : 'bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-subtle)]'
                }`}
              >
                {preferences.sfxEnabled ? 'On' : 'Muted'}
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span>SFX Volume</span>
                <span className="font-mono font-semibold tabular-nums">
                  {Math.round(preferences.sfxVolume * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(preferences.sfxVolume * 100)}
                aria-label="Sound effects volume"
                onChange={(e) => setSfxVolume(Number(e.target.value) / 100)}
                className="w-full accent-[var(--accent-primary)] cursor-pointer"
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={testingSfx}
              onClick={() => void handleTestSfx()}
              leftIcon={<Volume2 className="w-4 h-4" />}
            >
              Test SFX
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={savingAudio}
              onClick={() => void handleResetAudioDefaults()}
              leftIcon={<RotateCcw className="w-4 h-4" />}
            >
              Reset Defaults
            </Button>
          </div>

          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={savingAudio}
            onClick={() => void handleSaveAudio()}
            leftIcon={<Save className="w-4 h-4" />}
          >
            Save Audio Preferences
          </Button>
        </div>
      </Card>

      <Card padding="md" className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[var(--text-primary)]">Session & Account</p>
          <p className="text-xs text-[var(--text-secondary)]">
            Sign out cleanly from TypeRush 2.0 on this desktop browser.
          </p>
        </div>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void signOut()}
          leftIcon={<LogOut className="w-4 h-4" />}
        >
          Sign Out
        </Button>
      </Card>
    </div>
  );
}
