import { z } from 'zod';

export const TypingSessionModeSchema = z.enum([
  'campaign',
  'boss',
  'ai_my_choice',
  'ai_choice',
  'ai_custom',
  'daily',
]);

export const StartGameSchema = z.object({
  mode: TypingSessionModeSchema,
  levelNumber: z.number().int().min(1).max(25).optional(),
  passageId: z.string().trim().min(1).max(120).optional(),
  dailyDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const CompleteGameSchema = z.object({
  sessionId: z.string().trim().min(1, 'sessionId is required').max(120),
  typedText: z.string().max(10000),
  clientElapsedMs: z.number().min(100).max(1800000),
  totalKeystrokes: z.number().int().min(0).max(30000),
  correctKeystrokes: z.number().int().min(0).max(30000),
  correctedErrors: z.number().int().min(0).max(30000),
  focusLossCount: z.number().int().min(0).max(1000),
  timedOut: z.boolean(),
});

export type StartGameInput = z.infer<typeof StartGameSchema>;
export type CompleteGameInput = z.infer<typeof CompleteGameSchema>;
