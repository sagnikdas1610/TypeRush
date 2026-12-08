import { z } from 'zod';

export const StatsRangeSchema = z.enum(['7d', '30d', '90d', 'all']);

export const StatsModeFilterSchema = z.enum([
  'all',
  'campaign',
  'boss',
  'ai_my_choice',
  'ai_choice',
  'ai_custom',
  'daily',
]);

export const StatisticsQuerySchema = z.object({
  range: StatsRangeSchema.default('30d'),
  mode: StatsModeFilterSchema.default('all'),
});

export const CreateReceiptSchema = z.object({
  sessionId: z.string().trim().min(1, 'sessionId is required').max(120),
});

export const UpdateReceiptVisibilitySchema = z
  .object({
    visibility: z.enum(['private', 'public']),
    consentConfirmed: z.boolean().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.visibility === 'public' && val.consentConfirmed !== true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['consentConfirmed'],
        message:
          'Explicit consent confirmation (consentConfirmed: true) is required before making a receipt public.',
      });
    }
  });

export type StatisticsQueryInput = z.infer<typeof StatisticsQuerySchema>;
export type CreateReceiptInput = z.infer<typeof CreateReceiptSchema>;
export type UpdateReceiptVisibilityInput = z.infer<typeof UpdateReceiptVisibilitySchema>;
