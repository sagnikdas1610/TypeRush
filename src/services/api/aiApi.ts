import type {
  GeneratedPassageResponse,
  GeneratePassageRequest,
  RecommendDifficultyResponse,
} from '@shared/index';
import { apiRequest } from './client';

export async function generateAiPassage(
  input: GeneratePassageRequest,
): Promise<GeneratedPassageResponse> {
  return apiRequest<GeneratedPassageResponse>('/api/ai/generate-passage', {
    method: 'POST',
    body: input,
  });
}

export async function recommendAiDifficulty(): Promise<RecommendDifficultyResponse> {
  return apiRequest<RecommendDifficultyResponse>('/api/ai/recommend-difficulty', {
    method: 'POST',
    body: {},
  });
}
