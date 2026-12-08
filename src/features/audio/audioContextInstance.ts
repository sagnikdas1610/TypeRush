import { createContext } from 'react';
import type {
  AudioAssetStatusItem,
  AudioPreferences,
  AudioSnapshot,
  SfxAssetKey,
  SfxPreviewResult,
} from '@/services/audio/types';

export interface AudioContextValue extends AudioSnapshot {
  startBackgroundMusic: () => Promise<void>;
  pauseBackgroundMusic: () => void;
  playGameOver: (eventId?: string) => Promise<void>;
  resumeAfterGameOver: () => Promise<void>;
  playSfx: (key: SfxAssetKey) => Promise<void>;
  previewSfx: () => Promise<SfxPreviewResult>;
  getAssetStatuses: () => AudioAssetStatusItem[];
  setMusicEnabled: (enabled: boolean) => void;
  setSfxEnabled: (enabled: boolean) => void;
  setMusicVolume: (volume: number) => void;
  setSfxVolume: (volume: number) => void;
  applyPreferences: (partial: Partial<AudioPreferences>) => void;
}

export const AudioContext = createContext<AudioContextValue | null>(null);
