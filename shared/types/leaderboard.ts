export type LeaderboardSortBy = 'totalXp' | 'bestWpm' | 'completedLevelsCount';

export interface LeaderboardEntry {
  rank: number;
  uid: string;
  displayName: string;
  photoURL: string | null;
  totalXp: number;
  completedLevelsCount: number;
  bestWpm: number;
  currentStage: number;
  stageName: string;
  isCurrentUser: boolean;
}

export interface LeaderboardResponse {
  sortBy: LeaderboardSortBy;
  limit: number;
  totalRankedPlayers: number;
  entries: LeaderboardEntry[];
  currentUserRank: number | null;
  currentUserEntry: LeaderboardEntry | null;
}
