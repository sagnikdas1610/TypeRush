import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager } from '@/services/audio/AudioManager';
import type { AudioElementLike } from '@/services/audio/types';

class MockAudioElement implements AudioElementLike {
  src = '';
  loop = false;
  volume = 1;
  preload = 'auto';
  currentTime = 0;
  paused = true;
  playCalls = 0;
  pauseCalls = 0;
  rejectPlayWith: Error | null = null;
  private listeners = new Map<string, Set<EventListener>>();

  async play(): Promise<void> {
    this.playCalls += 1;
    if (this.rejectPlayWith) {
      throw this.rejectPlayWith;
    }
    this.paused = false;
  }

  pause(): void {
    this.pauseCalls += 1;
    this.paused = true;
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void {
    const fn = typeof listener === 'function' ? listener : listener.handleEvent.bind(listener);
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(fn);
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

describe('AudioManager', () => {
  let created: MockAudioElement[] = [];
  let currentTimeMs = 1000;

  beforeEach(() => {
    created = [];
    currentTimeMs = 1000;
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function createTestManager(options?: { failInitialAutoplay?: boolean }) {
    return new AudioManager({
      storageKey: 'test_audio_prefs',
      now: () => currentTimeMs,
      createAudioElement: () => {
        const el = new MockAudioElement();
        if (options?.failInitialAutoplay && created.length === 0) {
          const err = new Error('Autoplay blocked');
          err.name = 'NotAllowedError';
          el.rejectPlayWith = err;
        }
        created.push(el);
        return el;
      },
    });
  }

  it('unlocks autoplay on first user gesture and starts looping background music', async () => {
    const manager = createTestManager({ failInitialAutoplay: true });

    await manager.startBackgroundMusic();
    const bgm = created[0]!;
    expect(bgm.src).toBe('/audio/background-music.mp3');
    expect(bgm.loop).toBe(true);
    expect(bgm.paused).toBe(true);
    expect(manager.getSnapshot().isUnlocked).toBe(false);

    // Simulate user interaction unlocking browser audio
    bgm.rejectPlayWith = null;
    window.dispatchEvent(new Event('pointerdown'));
    await Promise.resolve();

    expect(manager.getSnapshot().isUnlocked).toBe(true);
    expect(bgm.paused).toBe(false);
    expect(bgm.playCalls).toBe(2);

    manager.dispose();
  });

  it('keeps background music playing continuously without restarting across transitions', async () => {
    const manager = createTestManager();

    await manager.startBackgroundMusic();
    const bgm = created[0]!;
    bgm.currentTime = 42.5;

    await manager.startBackgroundMusic();
    await manager.startBackgroundMusic();

    expect(bgm.playCalls).toBe(1);
    expect(bgm.currentTime).toBe(42.5);
    expect(bgm.paused).toBe(false);

    manager.dispose();
  });

  it('pauses BGM on Game Over, prevents duplicate overlap, and resumes on retry', async () => {
    const manager = createTestManager();
    await manager.startBackgroundMusic();
    const bgm = created[0]!;
    expect(bgm.paused).toBe(false);

    await manager.playGameOver('session-1');
    const gameOverEl = created[1]!;
    expect(gameOverEl.src).toBe('/audio/game-over.mp3');
    expect(gameOverEl.loop).toBe(false);
    expect(bgm.paused).toBe(true);
    expect(manager.getSnapshot().bgmPausedForGameOver).toBe(true);
    expect(gameOverEl.playCalls).toBe(1);

    // Duplicate trigger for same session must not replay
    await manager.playGameOver('session-1');
    expect(gameOverEl.playCalls).toBe(1);

    // Retry resumes BGM and resets game-over clip
    await manager.resumeAfterGameOver();
    expect(gameOverEl.paused).toBe(true);
    expect(gameOverEl.currentTime).toBe(0);
    expect(bgm.paused).toBe(false);
    expect(manager.getSnapshot().bgmPausedForGameOver).toBe(false);

    manager.dispose();
  });

  it('persists separate music and SFX volumes and mute toggles', async () => {
    const manager = createTestManager();
    await manager.startBackgroundMusic();
    const bgm = created[0]!;

    manager.setMusicVolume(0.25);
    manager.setSfxVolume(0.8);
    manager.setMusicEnabled(false);

    expect(bgm.paused).toBe(true);
    expect(manager.getSnapshot().preferences).toEqual({
      musicEnabled: false,
      sfxEnabled: true,
      musicVolume: 0.25,
      sfxVolume: 0.8,
    });

    // Fresh instance restores persisted preferences
    const restored = createTestManager();
    expect(restored.getSnapshot().preferences).toEqual({
      musicEnabled: false,
      sfxEnabled: true,
      musicVolume: 0.25,
      sfxVolume: 0.8,
    });

    manager.dispose();
    restored.dispose();
  });

  it('falls back through .mp3 -> .ogg -> .wav and handles missing optional SFX gracefully', async () => {
    const manager = createTestManager();

    await manager.playSfx('levelComplete');
    const sfx = created[0]!;
    expect(sfx.src).toBe('/audio/level-complete.mp3');

    sfx.triggerError();
    expect(sfx.src).toBe('/audio/level-complete.ogg');

    sfx.triggerError();
    expect(sfx.src).toBe('/audio/level-complete.wav');

    // Final format error marks asset unavailable without throwing
    sfx.triggerError();
    expect(manager.getSnapshot().unavailableAssets).toContain('levelComplete');

    // Subsequent calls safely no-op
    await expect(manager.playSfx('levelComplete')).resolves.toBeUndefined();
    expect(sfx.playCalls).toBe(1);

    manager.dispose();
  });

  it('cleans up audio elements and listeners on dispose()', async () => {
    const manager = createTestManager();
    await manager.startBackgroundMusic();
    const bgm = created[0]!;
    expect(bgm.paused).toBe(false);

    manager.dispose();
    expect(bgm.paused).toBe(true);
    expect(manager.getSnapshot().isBgmPlaying).toBe(false);
  });

  it('starts BGM when raising musicVolume from 0 and previews SFX without pausing BGM', async () => {
    window.localStorage.setItem(
      'test_audio_prefs',
      JSON.stringify({
        musicEnabled: true,
        sfxEnabled: true,
        musicVolume: 0,
        sfxVolume: 0.7,
      }),
    );
    const manager = createTestManager();

    await manager.startBackgroundMusic();
    expect(created).toHaveLength(0);

    manager.setMusicVolume(0.5);
    await Promise.resolve();
    expect(created).toHaveLength(1);
    const bgm = created[0]!;
    expect(bgm.paused).toBe(false);
    expect(bgm.volume).toBe(0.5);

    const previewRes = await manager.previewSfx();
    expect(previewRes).toBe('played');
    expect(manager.getSnapshot().bgmPausedForGameOver).toBe(false);
    expect(bgm.paused).toBe(false);

    manager.setSfxEnabled(false);
    expect(await manager.previewSfx()).toBe('muted');

    manager.dispose();
  });

  it('reports manifest asset statuses via getAssetStatuses()', async () => {
    const manager = createTestManager();
    await manager.playSfx('achievement');
    const ach = created[0]!;
    ach.triggerError();
    ach.triggerError();
    ach.triggerError();

    const statuses = manager.getAssetStatuses();
    const bgmStatus = statuses.find((s) => s.key === 'backgroundMusic');
    const achStatus = statuses.find((s) => s.key === 'achievement');

    expect(bgmStatus).toEqual({
      key: 'backgroundMusic',
      basePath: '/audio/background-music',
      optional: false,
      available: true,
    });
    expect(achStatus?.available).toBe(false);
    expect(achStatus?.optional).toBe(true);

    manager.dispose();
  });
});
