import { z } from 'zod';

export const LeaderboardSortBySchema = z.enum([
  'totalXp',
  'bestWpm',
  'completedLevelsCount',
]);

export const LeaderboardQuerySchema = z.object({
  sortBy: LeaderboardSortBySchema.default('totalXp'),
  limit: z.coerce.number().int().min(1).max(50).default(25),
});

export type LeaderboardQueryInput = z.infer<typeof LeaderboardQuerySchema>;
