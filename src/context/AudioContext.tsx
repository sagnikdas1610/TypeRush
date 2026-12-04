import React, {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useCallback,
} from 'react';
import { useAuth } from './AuthContext';

interface AudioContextValue {
  isPlaying: boolean;
  isMuted: boolean;
  volume: number;
  musicEnabled: boolean;
  soundEffectsEnabled: boolean;
  hasInteracted: boolean;
  togglePlay: () => void;
  toggleMute: () => void;
  setVolume: (val: number) => void;
  setMusicEnabled: (enabled: boolean) => void;
  setSoundEffectsEnabled: (enabled: boolean) => void;
  playKeystrokeSound: (isCorrect: boolean) => void;
  playCompletionSound: () => void;
}

const AudioContext = createContext<AudioContextValue | undefined>(undefined);

const STORAGE_MUSIC_ENABLED = 'typerush_music_enabled';
const STORAGE_MUSIC_VOLUME = 'typerush_music_volume';
const STORAGE_SFX_ENABLED = 'typerush_sfx_enabled';

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, updateUserSettings } = useAuth();

  const [musicEnabled, setMusicEnabledState] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_MUSIC_ENABLED);
    return saved !== null ? saved === 'true' : true;
  });

  const [volume, setVolumeState] = useState<number>(() => {
    const saved = localStorage.getItem(STORAGE_MUSIC_VOLUME);
    const parsed = saved !== null ? parseFloat(saved) : 0.4;
    return Number.isNaN(parsed) ? 0.4 : Math.min(1, Math.max(0, parsed));
  });

  const [soundEffectsEnabled, setSoundEffectsEnabledState] = useState<boolean>(() => {
    const saved = localStorage.getItem(STORAGE_SFX_ENABLED);
    return saved !== null ? saved === 'true' : true;
  });

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [hasInteracted, setHasInteracted] = useState<boolean>(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const webAudioCtxRef = useRef<globalThis.AudioContext | null>(null);

  // Sync from user profile settings when loaded
  useEffect(() => {
    if (!profile?.settings) return;
    setMusicEnabledState(profile.settings.musicEnabled);
    setVolumeState(profile.settings.musicVolume);
    setSoundEffectsEnabledState(profile.settings.soundEffects);
  }, [
    profile?.settings?.musicEnabled,
    profile?.settings?.musicVolume,
    profile?.settings?.soundEffects,
  ]);

  // Initialize HTML5 Audio element pointing to /audio/background.mp3
  useEffect(() => {
    const audio = new Audio('/audio/background.mp3');
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = volume;
    audioRef.current = audio;

    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);

    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);

    return () => {
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.pause();
      audioRef.current = null;
    };
  }, []);

  // Sync volume & mute to audio element
  useEffect(() => {
    if (!audioRef.current) return;
    audioRef.current.volume = isMuted ? 0 : volume;
    audioRef.current.muted = isMuted;
  }, [volume, isMuted]);

  // Start music only AFTER user's first interaction if musicEnabled is true
  useEffect(() => {
    const handleFirstInteraction = () => {
      setHasInteracted(true);
    };

    window.addEventListener('keydown', handleFirstInteraction, { once: true });
    window.addEventListener('pointerdown', handleFirstInteraction, { once: true });

    return () => {
      window.removeEventListener('keydown', handleFirstInteraction);
      window.removeEventListener('pointerdown', handleFirstInteraction);
    };
  }, []);

  useEffect(() => {
    if (!audioRef.current) return;
    if (hasInteracted && musicEnabled) {
      audioRef.current.play().catch(() => {
        setIsPlaying(false);
      });
    } else if (!musicEnabled) {
      audioRef.current.pause();
    }
  }, [hasInteracted, musicEnabled]);

  const togglePlay = useCallback(() => {
    setHasInteracted(true);
    const audio = audioRef.current;
    if (!audio) return;

    if (audio.paused) {
      if (!musicEnabled) {
        setMusicEnabledState(true);
        localStorage.setItem(STORAGE_MUSIC_ENABLED, 'true');
        updateUserSettings({ musicEnabled: true }).catch(() => {});
      }
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [musicEnabled, updateUserSettings]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const setVolume = useCallback(
    (val: number) => {
      const clamped = Math.min(1, Math.max(0, Number(val.toFixed(2))));
      setVolumeState(clamped);
      if (clamped > 0 && isMuted) {
        setIsMuted(false);
      }
      localStorage.setItem(STORAGE_MUSIC_VOLUME, String(clamped));
      updateUserSettings({ musicVolume: clamped }).catch(() => {});
    },
    [isMuted, updateUserSettings]
  );

  const setMusicEnabled = useCallback(
    (enabled: boolean) => {
      setHasInteracted(true);
      setMusicEnabledState(enabled);
      localStorage.setItem(STORAGE_MUSIC_ENABLED, String(enabled));
      updateUserSettings({ musicEnabled: enabled }).catch(() => {});
      if (!audioRef.current) return;
      if (enabled) {
        audioRef.current.play().catch(() => {});
      } else {
        audioRef.current.pause();
      }
    },
    [updateUserSettings]
  );

  const setSoundEffectsEnabled = useCallback(
    (enabled: boolean) => {
      setSoundEffectsEnabledState(enabled);
      localStorage.setItem(STORAGE_SFX_ENABLED, String(enabled));
      updateUserSettings({ soundEffects: enabled }).catch(() => {});
    },
    [updateUserSettings]
  );

  // Subtle mechanical keystroke & completion sound synthesizer via Web Audio API
  const getWebAudioContext = (): globalThis.AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!webAudioCtxRef.current) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        webAudioCtxRef.current = new AudioCtx();
      }
    }
    if (webAudioCtxRef.current && webAudioCtxRef.current.state === 'suspended') {
      webAudioCtxRef.current.resume().catch(() => {});
    }
    return webAudioCtxRef.current;
  };

  const playKeystrokeSound = useCallback(
    (isCorrect: boolean) => {
      if (!soundEffectsEnabled) return;
      const ctx = getWebAudioContext();
      if (!ctx) return;

      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = isCorrect ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(isCorrect ? 220 : 130, now);
        osc.frequency.exponentialRampToValueAtTime(isCorrect ? 95 : 80, now + 0.032);

        gain.gain.setValueAtTime(isCorrect ? 0.045 : 0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        osc.stop(now + 0.036);
      } catch {
        // Ignore audio context errors
      }
    },
    [soundEffectsEnabled]
  );

  const playCompletionSound = useCallback(() => {
    if (!soundEffectsEnabled) return;
    const ctx = getWebAudioContext();
    if (!ctx) return;

    try {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const now = ctx.currentTime + idx * 0.07;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.24);
      });
    } catch {
      // Ignore audio context errors
    }
  }, [soundEffectsEnabled]);

  return (
    <AudioContext.Provider
      value={{
        isPlaying,
        isMuted,
        volume,
        musicEnabled,
        soundEffectsEnabled,
        hasInteracted,
        togglePlay,
        toggleMute,
        setVolume,
        setMusicEnabled,
        setSoundEffectsEnabled,
        playKeystrokeSound,
        playCompletionSound,
      }}
    >
      {children}
    </AudioContext.Provider>
  );
};

export function useAudio(): AudioContextValue {
  const ctx = useContext(AudioContext);
  if (!ctx) {
    throw new Error('useAudio must be used within an AudioProvider');
  }
  return ctx;
}
