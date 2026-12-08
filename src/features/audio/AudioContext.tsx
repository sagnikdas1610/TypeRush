import { useEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { audioManager, AudioManager } from '@/services/audio/AudioManager';
import type { AudioPreferences, SfxAssetKey } from '@/services/audio/types';
import { AudioContext, type AudioContextValue } from './audioContextInstance';

interface AudioProviderProps {
  children: ReactNode;
  manager?: AudioManager;
}

export function AudioProvider({ children, manager = audioManager }: AudioProviderProps) {
  const snapshot = useSyncExternalStore(manager.subscribe, manager.getSnapshot, manager.getSnapshot);

  useEffect(() => {
    manager.attachUnlockListeners();
    void manager.startBackgroundMusic();

    return () => {
      manager.dispose();
    };
  }, [manager]);

  const value = useMemo<AudioContextValue>(
    () => ({
      ...snapshot,
      startBackgroundMusic: () => manager.startBackgroundMusic(),
      pauseBackgroundMusic: () => manager.pauseBackgroundMusic(),
      playGameOver: (eventId?: string) => manager.playGameOver(eventId),
      resumeAfterGameOver: () => manager.resumeAfterGameOver(),
      playSfx: (key: SfxAssetKey) => manager.playSfx(key),
      previewSfx: () => manager.previewSfx(),
      getAssetStatuses: () => manager.getAssetStatuses(),
      setMusicEnabled: (enabled: boolean) => manager.setMusicEnabled(enabled),
      setSfxEnabled: (enabled: boolean) => manager.setSfxEnabled(enabled),
      setMusicVolume: (volume: number) => manager.setMusicVolume(volume),
      setSfxVolume: (volume: number) => manager.setSfxVolume(volume),
      applyPreferences: (partial: Partial<AudioPreferences>) => manager.applyPreferences(partial),
    }),
    [snapshot, manager],
  );

  return <AudioContext.Provider value={value}>{children}</AudioContext.Provider>;
}
