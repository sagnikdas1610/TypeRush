import type {
  DashboardProgressData,
  PlayerProfile,
  PlayerProfileResponse,
  UpdateProfileInput,
} from '@shared/index';
import { apiRequest } from './client';

export async function fetchPlayerProfile(): Promise<PlayerProfileResponse> {
  return apiRequest<PlayerProfileResponse>('/api/player/profile', {
    method: 'GET',
  });
}

export async function updatePlayerProfile(
  input: UpdateProfileInput,
): Promise<{ user: PlayerProfile }> {
  return apiRequest<{ user: PlayerProfile }>('/api/player/profile', {
    method: 'POST',
    body: input,
  });
}

export async function fetchGameProgress(): Promise<DashboardProgressData> {
  return apiRequest<DashboardProgressData>('/api/game/progress', {
    method: 'GET',
  });
}
