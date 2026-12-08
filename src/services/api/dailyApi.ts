import type {
  CompleteDailyResponse,
  CompleteGameInput,
  DailyChallengeTodayResponse,
} from '@shared/index';
import { apiRequest } from './client';

export async function fetchTodayDailyChallenge(): Promise<DailyChallengeTodayResponse> {
  return apiRequest<DailyChallengeTodayResponse>('/api/daily-challenges/today', {
    method: 'GET',
  });
}

export async function completeDailyChallenge(
  input: CompleteGameInput,
): Promise<CompleteDailyResponse> {
  return apiRequest<CompleteDailyResponse>('/api/daily-challenges/complete', {
    method: 'POST',
    body: input,
  });
}
