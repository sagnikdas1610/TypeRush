import type {
  CompleteGameInput,
  CompleteGameResponse,
  GameLevelsResponse,
  StartGameInput,
  StartGameResponse,
} from '@shared/index';
import { apiRequest } from './client';

export async function fetchGameLevels(): Promise<GameLevelsResponse> {
  return apiRequest<GameLevelsResponse>('/api/game/levels', {
    method: 'GET',
  });
}

export async function startGameSession(input: StartGameInput): Promise<StartGameResponse> {
  return apiRequest<StartGameResponse>('/api/game/start', {
    method: 'POST',
    body: input,
  });
}

export async function completeGameSession(
  input: CompleteGameInput,
): Promise<CompleteGameResponse> {
  return apiRequest<CompleteGameResponse>('/api/game/complete', {
    method: 'POST',
    body: input,
  });
}
