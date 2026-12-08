import type {
  AudioAssetConfig,
  AudioAssetKey,
  AudioAssetStatusItem,
  AudioElementLike,
  AudioManagerOptions,
  AudioPreferences,
  AudioSnapshot,
  SfxAssetKey,
  SfxPreviewResult,
} from './types';

export const AUDIO_STORAGE_KEY = 'typerush_audio_prefs';

export const DEFAULT_AUDIO_PREFERENCES: AudioPreferences = {
  musicEnabled: true,
  sfxEnabled: true,
  musicVolume: 0.45,
  sfxVolume: 0.75,
};

export const AUDIO_MANIFEST: Record<AudioAssetKey, AudioAssetConfig> = {
  backgroundMusic: {
    basePath: '/audio/background-music',
    formats: ['mp3', 'ogg', 'wav'],
    optional: false,
  },
  gameOver: {
    basePath: '/audio/game-over',
    formats: ['mp3', 'ogg', 'wav'],
    optional: false,
  },
  levelComplete: {
    basePath: '/audio/level-complete',
    formats: ['mp3', 'ogg', 'wav'],
    optional: true,
  },
  levelUnlock: {
    basePath: '/audio/level-unlock',
    formats: ['mp3', 'ogg', 'wav'],
    optional: true,
  },
  achievement: {
    basePath: '/audio/achievement',
    formats: ['mp3', 'ogg', 'wav'],
    optional: true,
  },
  uiClick: {
    basePath: '/audio/ui-click',
    formats: ['mp3', 'ogg', 'wav'],
    optional: true,
  },
  bossVictory: {
    basePath: '/audio/boss-victory',
    formats: ['mp3', 'ogg', 'wav'],
    optional: true,
  },
};

const UI_CLICK_COOLDOWN_MS = 60;

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function isNotAllowedError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'NotAllowedError'
  );
}

/**
 * Centralized AudioManager handling continuous BGM, Game Over duck/pause-and-resume,
 * autoplay unlock, format fallbacks (.mp3 -> .ogg -> .wav), and preference persistence.
 */
export class AudioManager {
  private readonly createAudioElement: () => AudioElementLike;
  private readonly storageKey: string;
  private readonly now: () => number;

  private preferences: AudioPreferences;
  private isUnlocked = false;
  private desiredBgmPlaying = false;
  private bgmPausedForGameOver = false;
  private lastGameOverEventId: string | null = null;
  private lastUiClickAt = 0;

  private bgmAudio: AudioElementLike | null = null;
  private gameOverAudio: AudioElementLike | null = null;
  private readonly sfxAudioPool = new Map<SfxAssetKey, AudioElementLike>();
  private readonly formatAttemptIndex = new Map<AudioAssetKey, number>();
  private readonly unavailableAssets = new Set<AudioAssetKey>();
  private readonly errorListeners = new Map<AudioAssetKey, { el: AudioElementLike; handler: EventListener }>();

  private unlockTarget: Window | null = null;
  private unlockHandler: (() => void) | null = null;
  private readonly listeners = new Set<() => void>();
  private snapshotCache: AudioSnapshot;

  constructor(options: AudioManagerOptions = {}) {
    this.createAudioElement = options.createAudioElement ?? (() => new Audio());
    this.storageKey = options.storageKey ?? AUDIO_STORAGE_KEY;
    this.now = options.now ?? (() => Date.now());
    this.preferences = this.loadPreferences();
    this.snapshotCache = this.buildSnapshot();
  }

  private loadPreferences(): AudioPreferences {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return { ...DEFAULT_AUDIO_PREFERENCES };
      }
      const raw = window.localStorage.getItem(this.storageKey);
      if (!raw) return { ...DEFAULT_AUDIO_PREFERENCES };
      const parsed = JSON.parse(raw) as Partial<AudioPreferences>;
      return {
        musicEnabled:
          typeof parsed.musicEnabled === 'boolean'
            ? parsed.musicEnabled
            : DEFAULT_AUDIO_PREFERENCES.musicEnabled,
        sfxEnabled:
          typeof parsed.sfxEnabled === 'boolean'
            ? parsed.sfxEnabled
            : DEFAULT_AUDIO_PREFERENCES.sfxEnabled,
        musicVolume:
          typeof parsed.musicVolume === 'number'
            ? clampVolume(parsed.musicVolume)
            : DEFAULT_AUDIO_PREFERENCES.musicVolume,
        sfxVolume:
          typeof parsed.sfxVolume === 'number'
            ? clampVolume(parsed.sfxVolume)
            : DEFAULT_AUDIO_PREFERENCES.sfxVolume,
      };
    } catch {
      return { ...DEFAULT_AUDIO_PREFERENCES };
    }
  }

  private persistPreferences(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(this.storageKey, JSON.stringify(this.preferences));
    } catch {
      // Ignore storage write failures (private mode / quota restrictions)
    }
  }

  private buildSnapshot(): AudioSnapshot {
    return {
      preferences: { ...this.preferences },
      isUnlocked: this.isUnlocked,
      isBgmPlaying: Boolean(this.bgmAudio && !this.bgmAudio.paused),
      bgmPausedForGameOver: this.bgmPausedForGameOver,
      unavailableAssets: Array.from(this.unavailableAssets),
    };
  }

  private emit(): void {
    this.snapshotCache = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): AudioSnapshot => {
    return this.snapshotCache;
  };

  /**
   * Registers one-time capture listeners so audio unlocks cleanly on the user's
   * first pointer or keyboard gesture.
   */
  attachUnlockListeners(targetWindow: Window | undefined = typeof window !== 'undefined' ? window : undefined): void {
    if (!targetWindow || this.isUnlocked || this.unlockHandler) return;

    const handleGesture = () => {
      this.isUnlocked = true;
      this.detachUnlockListeners();

      if (this.desiredBgmPlaying && this.preferences.musicEnabled && !this.bgmPausedForGameOver) {
        void this.playBgmInternal();
      } else {
        this.emit();
      }
    };

    this.unlockTarget = targetWindow;
    this.unlockHandler = handleGesture;
    targetWindow.addEventListener('pointerdown', handleGesture, { capture: true, once: true });
    targetWindow.addEventListener('keydown', handleGesture, { capture: true, once: true });
  }

  private detachUnlockListeners(): void {
    if (!this.unlockTarget || !this.unlockHandler) return;
    this.unlockTarget.removeEventListener('pointerdown', this.unlockHandler, { capture: true });
    this.unlockTarget.removeEventListener('keydown', this.unlockHandler, { capture: true });
    this.unlockTarget = null;
    this.unlockHandler = null;
  }

  private getAssetUrl(key: AudioAssetKey, formatIndex: number): string | null {
    const config = AUDIO_MANIFEST[key];
    const format = config.formats[formatIndex];
    if (!format) return null;
    return `${config.basePath}.${format}`;
  }

  private attachElementErrorHandler(key: AudioAssetKey, el: AudioElementLike, onFallbackSource?: () => void): void {
    const existing = this.errorListeners.get(key);
    if (existing) {
      existing.el.removeEventListener('error', existing.handler);
    }

    const handler: EventListener = () => {
      const nextIndex = (this.formatAttemptIndex.get(key) ?? 0) + 1;
      const nextUrl = this.getAssetUrl(key, nextIndex);

      if (nextUrl) {
        this.formatAttemptIndex.set(key, nextIndex);
        el.src = nextUrl;
        onFallbackSource?.();
      } else {
        this.unavailableAssets.add(key);
        if (!AUDIO_MANIFEST[key].optional) {
          console.warn(`[AudioManager] Audio asset unavailable for "${key}" across all supported formats.`);
        }
        this.emit();
      }
    };

    el.addEventListener('error', handler);
    this.errorListeners.set(key, { el, handler });
  }

  private ensureBgmElement(): AudioElementLike | null {
    if (this.unavailableAssets.has('backgroundMusic')) return null;
    if (this.bgmAudio) return this.bgmAudio;

    const el = this.createAudioElement();
    this.formatAttemptIndex.set('backgroundMusic', 0);
    el.src = this.getAssetUrl('backgroundMusic', 0) ?? '';
    el.loop = true;
    el.preload = 'auto';
    el.volume = this.preferences.musicEnabled ? this.preferences.musicVolume : 0;

    this.attachElementErrorHandler('backgroundMusic', el, () => {
      if (this.desiredBgmPlaying && this.preferences.musicEnabled && !this.bgmPausedForGameOver) {
        void this.playBgmInternal();
      }
    });

    this.bgmAudio = el;
    return el;
  }

  private ensureGameOverElement(): AudioElementLike | null {
    if (this.unavailableAssets.has('gameOver')) return null;
    if (this.gameOverAudio) return this.gameOverAudio;

    const el = this.createAudioElement();
    this.formatAttemptIndex.set('gameOver', 0);
    el.src = this.getAssetUrl('gameOver', 0) ?? '';
    el.loop = false;
    el.preload = 'auto';
    el.volume = this.preferences.sfxEnabled ? this.preferences.sfxVolume : 0;
    this.attachElementErrorHandler('gameOver', el);

    this.gameOverAudio = el;
    return el;
  }

  private ensureSfxElement(key: SfxAssetKey): AudioElementLike | null {
    if (this.unavailableAssets.has(key)) return null;
    const cached = this.sfxAudioPool.get(key);
    if (cached) return cached;

    const el = this.createAudioElement();
    this.formatAttemptIndex.set(key, 0);
    el.src = this.getAssetUrl(key, 0) ?? '';
    el.loop = false;
    el.preload = 'auto';
    el.volume = this.preferences.sfxEnabled ? this.preferences.sfxVolume : 0;
    this.attachElementErrorHandler(key, el);

    this.sfxAudioPool.set(key, el);
    return el;
  }

  private async playBgmInternal(): Promise<void> {
    if (this.unavailableAssets.has('backgroundMusic')) return;
    if (!this.preferences.musicEnabled || this.preferences.musicVolume <= 0 || this.bgmPausedForGameOver) {
      return;
    }

    const bgm = this.ensureBgmElement();
    if (!bgm) return;

    bgm.loop = true;
    bgm.volume = this.preferences.musicVolume;

    // Never restart or re-trigger play if background music is already actively playing
    if (!bgm.paused) {
      this.emit();
      return;
    }

    try {
      await bgm.play();
      this.isUnlocked = true;
      this.emit();
    } catch (err) {
      if (isNotAllowedError(err)) {
        this.isUnlocked = false;
        this.attachUnlockListeners();
      }
      this.emit();
    }
  }

  /**
   * Starts continuous looping background music. Safe to call on route/level
   * transitions: will not restart if already playing.
   */
  async startBackgroundMusic(): Promise<void> {
    this.desiredBgmPlaying = true;
    await this.playBgmInternal();
  }

  pauseBackgroundMusic(): void {
    this.desiredBgmPlaying = false;
    if (this.bgmAudio && !this.bgmAudio.paused) {
      this.bgmAudio.pause();
    }
    this.emit();
  }

  /**
   * Plays the Game Over sound once per event, pausing background music until
   * `resumeAfterGameOver()` is called when the player retries or navigates away.
   */
  async playGameOver(eventId?: string): Promise<void> {
    if (eventId && this.lastGameOverEventId === eventId) {
      return;
    }

    if (this.gameOverAudio && !this.gameOverAudio.paused) {
      return;
    }

    if (eventId) {
      this.lastGameOverEventId = eventId;
    }

    if (this.bgmAudio && !this.bgmAudio.paused) {
      this.bgmAudio.pause();
    }
    this.bgmPausedForGameOver = true;

    if (!this.preferences.sfxEnabled || this.preferences.sfxVolume <= 0) {
      this.emit();
      return;
    }

    const sfx = this.ensureGameOverElement();
    if (!sfx) {
      this.emit();
      return;
    }

    try {
      sfx.currentTime = 0;
      sfx.volume = this.preferences.sfxVolume;
      await sfx.play();
    } catch {
      // Non-fatal if autoplay blocked or asset failed
    } finally {
      this.emit();
    }
  }

  /**
   * Stops any active Game Over clip and resumes background music seamlessly.
   */
  async resumeAfterGameOver(): Promise<void> {
    if (this.gameOverAudio && !this.gameOverAudio.paused) {
      this.gameOverAudio.pause();
    }
    if (this.gameOverAudio) {
      this.gameOverAudio.currentTime = 0;
    }

    this.bgmPausedForGameOver = false;
    this.lastGameOverEventId = null;

    if (this.desiredBgmPlaying && this.preferences.musicEnabled) {
      await this.playBgmInternal();
    } else {
      this.emit();
    }
  }

  async playSfx(key: SfxAssetKey): Promise<void> {
    if (!this.preferences.sfxEnabled || this.preferences.sfxVolume <= 0) {
      return;
    }
    if (this.unavailableAssets.has(key)) return;

    if (key === 'uiClick') {
      const nowMs = this.now();
      if (nowMs - this.lastUiClickAt < UI_CLICK_COOLDOWN_MS) return;
      this.lastUiClickAt = nowMs;
    }

    const sfx = this.ensureSfxElement(key);
    if (!sfx) return;

    try {
      sfx.currentTime = 0;
      sfx.volume = this.preferences.sfxVolume;
      await sfx.play();
    } catch {
      // Optional or unready SFX must never break gameplay
    }
  }

  getAssetStatuses(): AudioAssetStatusItem[] {
    return (Object.entries(AUDIO_MANIFEST) as Array<[AudioAssetKey, AudioAssetConfig]>).map(
      ([key, cfg]) => ({
        key,
        basePath: cfg.basePath,
        optional: cfg.optional,
        available: !this.unavailableAssets.has(key),
      }),
    );
  }

  /**
   * Plays a short SFX preview using the owner-supplied Game Over clip without
   * altering BGM playback or game-over pause state (for Settings Test SFX).
   */
  async previewSfx(): Promise<SfxPreviewResult> {
    if (!this.preferences.sfxEnabled || this.preferences.sfxVolume <= 0) {
      return 'muted';
    }

    const sfx = this.ensureGameOverElement();
    if (!sfx) {
      return 'unavailable';
    }

    try {
      sfx.currentTime = 0;
      sfx.volume = this.preferences.sfxVolume;
      await sfx.play();
      return 'played';
    } catch {
      return 'unavailable';
    }
  }

  setMusicEnabled(enabled: boolean): void {
    this.preferences = { ...this.preferences, musicEnabled: enabled };
    this.persistPreferences();

    if (!enabled) {
      if (this.bgmAudio && !this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
      this.emit();
      return;
    }

    if (this.desiredBgmPlaying && !this.bgmPausedForGameOver) {
      void this.playBgmInternal();
    } else {
      this.emit();
    }
  }

  setSfxEnabled(enabled: boolean): void {
    this.preferences = { ...this.preferences, sfxEnabled: enabled };
    this.persistPreferences();

    if (!enabled) {
      if (this.gameOverAudio && !this.gameOverAudio.paused) {
        this.gameOverAudio.pause();
      }
      for (const sfx of this.sfxAudioPool.values()) {
        if (!sfx.paused) sfx.pause();
      }
    }
    this.emit();
  }

  setMusicVolume(volume: number): void {
    const clamped = clampVolume(volume);
    this.preferences = { ...this.preferences, musicVolume: clamped };
    this.persistPreferences();

    if (this.bgmAudio) {
      this.bgmAudio.volume = this.preferences.musicEnabled ? clamped : 0;
    }

    if (clamped === 0) {
      if (this.bgmAudio && !this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
      this.emit();
      return;
    }

    if (
      this.preferences.musicEnabled &&
      this.desiredBgmPlaying &&
      !this.bgmPausedForGameOver &&
      (!this.bgmAudio || this.bgmAudio.paused)
    ) {
      void this.playBgmInternal();
      return;
    }

    this.emit();
  }

  setSfxVolume(volume: number): void {
    const clamped = clampVolume(volume);
    this.preferences = { ...this.preferences, sfxVolume: clamped };
    this.persistPreferences();

    if (this.gameOverAudio) {
      this.gameOverAudio.volume = this.preferences.sfxEnabled ? clamped : 0;
    }
    for (const sfx of this.sfxAudioPool.values()) {
      sfx.volume = this.preferences.sfxEnabled ? clamped : 0;
    }
    this.emit();
  }

  applyPreferences(partial: Partial<AudioPreferences>): void {
    if (typeof partial.musicVolume === 'number') {
      this.setMusicVolume(partial.musicVolume);
    }
    if (typeof partial.sfxVolume === 'number') {
      this.setSfxVolume(partial.sfxVolume);
    }
    if (typeof partial.musicEnabled === 'boolean') {
      this.setMusicEnabled(partial.musicEnabled);
    }
    if (typeof partial.sfxEnabled === 'boolean') {
      this.setSfxEnabled(partial.sfxEnabled);
    }
  }

  dispose(): void {
    this.detachUnlockListeners();

    for (const { el, handler } of this.errorListeners.values()) {
      el.removeEventListener('error', handler);
    }
    this.errorListeners.clear();

    if (this.bgmAudio && !this.bgmAudio.paused) {
      this.bgmAudio.pause();
    }
    if (this.gameOverAudio && !this.gameOverAudio.paused) {
      this.gameOverAudio.pause();
    }
    for (const sfx of this.sfxAudioPool.values()) {
      if (!sfx.paused) sfx.pause();
    }

    this.bgmAudio = null;
    this.gameOverAudio = null;
    this.sfxAudioPool.clear();
    this.desiredBgmPlaying = false;
    this.bgmPausedForGameOver = false;
    this.lastGameOverEventId = null;
    this.listeners.clear();
    this.snapshotCache = this.buildSnapshot();
  }
}

export const audioManager = new AudioManager();
