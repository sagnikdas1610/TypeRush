export type ThemePreference = 'light' | 'dark' | 'system';

export interface AudioPreferencesData {
  musicEnabled: boolean;
  sfxEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
}

export interface PlayerPreferences {
  theme: ThemePreference;
  audio: AudioPreferencesData;
}

export interface PlayerProfile {
  uid: string;
  email: string;
  emailVerified?: boolean;
  emailVerifiedAt?: string | null;
  authProvider?: string;
  displayName: string;
  photoURL: string | null;
  preferences: PlayerPreferences;
  createdAt: string;
  lastLoginAt: string;
}

export interface LevelState {
  unlocked: boolean;
  completed: boolean;
  attempts: number;
  bestWpm: number;
  bestAccuracy: number;
  firstCompletedAt: string | null;
  lastPlayedAt: string | null;
}

export interface PlayerProgress {
  uid: string;
  totalXp: number;
  currentLevel: number;
  currentStage: number;
  completedLevelsCount: number;
  bestWpm: number;
  avgWpm: number;
  avgAccuracy: number;
  totalSessions: number;
  totalCharacters: number;
  totalErrors: number;
  totalPracticeTimeMs: number;
  currentStreak: number;
  longestStreak: number;
  lastDailyCompletedDate: string | null;
  aiSessionsCompleted?: number;
  customAiSessionsCompleted?: number;
  highAccuracySessionsCount?: number;
  receiptsGeneratedCount?: number;
  levelStates: Record<string, LevelState>;
  updatedAt: string;
}

export interface AuthSessionData {
  user: PlayerProfile;
  progress: PlayerProgress;
  isNewUser: boolean;
}

export interface ApiMeta {
  requestId: string;
  timestamp: string;
}

export interface ApiSuccessResponse<T> {
  ok: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
  retryable?: boolean;
}

export interface ApiErrorResponse {
  ok: false;
  error: ApiErrorPayload;
  meta?: ApiMeta;
}
