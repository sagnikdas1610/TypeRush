export type AudioFormat = 'mp3' | 'ogg' | 'wav';

export type SfxAssetKey =
  | 'levelComplete'
  | 'levelUnlock'
  | 'achievement'
  | 'uiClick'
  | 'bossVictory';

export type AudioAssetKey = 'backgroundMusic' | 'gameOver' | SfxAssetKey;

export type SfxPreviewResult = 'played' | 'muted' | 'unavailable';

export interface AudioAssetStatusItem {
  key: AudioAssetKey;
  basePath: string;
  optional: boolean;
  available: boolean;
}

export interface AudioAssetConfig {
  basePath: string;
  formats: readonly AudioFormat[];
  optional: boolean;
}

export interface AudioPreferences {
  musicEnabled: boolean;
  sfxEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
}

export interface AudioSnapshot {
  preferences: AudioPreferences;
  isUnlocked: boolean;
  isBgmPlaying: boolean;
  bgmPausedForGameOver: boolean;
  unavailableAssets: readonly AudioAssetKey[];
}

export interface AudioElementLike {
  src: string;
  loop: boolean;
  volume: number;
  preload: string;
  currentTime: number;
  readonly paused: boolean;
  play(): Promise<void>;
  pause(): void;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
}

export interface AudioManagerOptions {
  createAudioElement?: () => AudioElementLike;
  storageKey?: string;
  now?: () => number;
}
