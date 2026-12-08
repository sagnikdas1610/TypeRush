import { useContext } from 'react';
import { AudioContext, type AudioContextValue } from './audioContextInstance';

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioContext);
  if (!ctx) {
    throw new Error('useAudio must be used within an AudioProvider');
  }
  return ctx;
}
