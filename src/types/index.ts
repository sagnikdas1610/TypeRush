export type DifficultyLevel =
  | 'Beginner'
  | 'Easy'
  | 'Intermediate'
  | 'Medium'
  | 'Advanced'
  | 'Expert';

export type PassageCategory =
  | 'General English'
  | 'General Knowledge'
  | 'Technology'
  | 'Artificial Intelligence'
  | 'Science'
  | 'History'
  | 'Business'
  | 'Education'
  | 'Programming'
  | 'Space'
  | 'Literature'
  | 'Daily Life'
  | 'Random';

export type PassageLength = 'Short' | 'Medium' | 'Long';

export type TypingMode =
  | 'Time Challenge'
  | 'Accuracy Challenge'
  | 'Endless Mode'
  | 'Programming Mode';

export type TestDuration = 15 | 30 | 60 | 120;

export type NavigationTab =
  | 'dashboard'
  | 'typing-test'
  | 'ai-practice'
  | 'statistics'
  | 'leaderboard'
  | 'settings'
  | 'profile';

export interface UserSettings {
  defaultDuration: TestDuration;
  defaultDifficulty: DifficultyLevel;
  defaultCategory: PassageCategory;
  language: string;
  showLiveWpm: boolean;
  showAccuracy: boolean;
  showShortcuts: boolean;
  soundEffects: boolean;
  theme: 'dark' | 'light';
  accentColor: 'violet' | 'blue' | 'purple';
  fontSize: 'md' | 'lg' | 'xl';
  typingFont: 'jetbrains' | 'ibm' | 'space';
  cursorAppearance: 'line' | 'block' | 'underline';
  musicEnabled: boolean;
  musicVolume: number;
  dailyGoalMinutes: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  createdAt: unknown;
  updatedAt: unknown;
  leaderboardOptIn: boolean;
  settings: UserSettings;
}

export interface TypingResultRecord {
  id: string;
  uid: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  correctCharacters: number;
  incorrectCharacters: number;
  duration: number;
  difficulty: DifficultyLevel;
  category: PassageCategory;
  mode: TypingMode;
  createdAt: Date;
}

export interface DailyActivityRecord {
  id: string;
  uid: string;
  date: string; // YYYY-MM-DD
  testsCompleted: number;
  practiceTime: number; // seconds
  wordsTyped: number;
  updatedAt: Date;
}

export interface LeaderboardEntryRecord {
  uid: string;
  displayName: string;
  bestWpm: number;
  averageAccuracy: number;
  testsCompleted: number;
  optedIn: boolean;
  updatedAt: Date;
}

export interface PerformanceReceiptRecord {
  receiptId: string;
  uid?: string;
  playerName: string;
  playerAvatar: string;
  wpm: number;
  rawWpm: number;
  accuracy: number;
  totalErrors: number;
  charactersTyped: number;
  correctCharacters: number;
  incorrectCharacters: number;
  duration: number;
  difficulty: DifficultyLevel;
  category: PassageCategory;
  mode: TypingMode;
  isPersonalRecord: boolean;
  previousBestWpm: number;
  improvementWpm: number;
  achievementId: string;
  isPublic: boolean;
  createdAt: Date;
  updatedAt?: Date;
}

export interface PracticeSessionConfig {
  duration: TestDuration;
  difficulty: DifficultyLevel;
  category: PassageCategory;
  length: PassageLength;
  mode: TypingMode;
  language: string;
  customPassage?: string;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  defaultDuration: 60,
  defaultDifficulty: 'Medium',
  defaultCategory: 'Technology',
  language: 'English',
  showLiveWpm: true,
  showAccuracy: true,
  showShortcuts: true,
  soundEffects: true,
  theme: 'dark',
  accentColor: 'violet',
  fontSize: 'lg',
  typingFont: 'jetbrains',
  cursorAppearance: 'line',
  musicEnabled: true,
  musicVolume: 0.4,
  dailyGoalMinutes: 15,
};

export const CATEGORIES: PassageCategory[] = [
  'General English',
  'General Knowledge',
  'Technology',
  'Artificial Intelligence',
  'Science',
  'History',
  'Business',
  'Education',
  'Programming',
  'Space',
  'Literature',
  'Daily Life',
  'Random',
];

export const DIFFICULTIES: DifficultyLevel[] = [
  'Beginner',
  'Easy',
  'Intermediate',
  'Medium',
  'Advanced',
  'Expert',
];

export const DURATIONS: TestDuration[] = [15, 30, 60, 120];

export const TYPING_MODES: TypingMode[] = [
  'Time Challenge',
  'Accuracy Challenge',
  'Endless Mode',
  'Programming Mode',
];
