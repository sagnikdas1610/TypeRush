import type {
  AchievementsResponse,
  LeaderboardResponse,
  LeaderboardSortBy,
} from '@shared/index';
import { apiRequest } from './client';

export async function fetchAchievements(): Promise<AchievementsResponse> {
  return apiRequest<AchievementsResponse>('/api/achievements', {
    method: 'GET',
  });
}

export async function fetchLeaderboard(
  sortBy: LeaderboardSortBy = 'totalXp',
  limit = 25,
): Promise<LeaderboardResponse> {
  const params = new URLSearchParams({
    sortBy,
    limit: String(limit),
  });
  return apiRequest<LeaderboardResponse>(`/api/leaderboard?${params.toString()}`, {
    method: 'GET',
  });
}
