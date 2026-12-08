import { z } from 'zod';

export const AiGenerationModeSchema = z.enum([
  'ai_my_choice',
  'ai_choice',
  'ai_custom',
  'boss',
]);

export const AiDifficultySchema = z.enum([
  'beginner',
  'intermediate',
  'advanced',
  'expert',
  'master',
]);

export const PassageLengthSchema = z.enum(['short', 'medium', 'long']);

export const WritingStyleSchema = z.enum([
  'informative',
  'narrative',
  'technical',
  'conversational',
  'creative',
]);

export const GeneratePassageRequestSchema = z
  .object({
    mode: AiGenerationModeSchema,
    topic: z.string().trim().max(80).optional(),
    difficulty: AiDifficultySchema.default('intermediate'),
    length: PassageLengthSchema.default('medium'),
    language: z.string().trim().min(2).max(30).default('English'),
    writingStyle: WritingStyleSchema.default('informative'),
    customPrompt: z.string().trim().max(300).optional(),
    levelNumber: z.number().int().min(1).max(25).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.mode === 'ai_my_choice' && (!val.topic || val.topic.length < 2)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['topic'],
        message: 'Please enter a topic (at least 2 characters) for My Choice mode.',
      });
    }
    if (val.mode === 'ai_custom' && (!val.customPrompt || val.customPrompt.length < 10)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customPrompt'],
        message: 'Custom writing instructions must be at least 10 characters.',
      });
    }
    if (val.mode === 'boss' && val.levelNumber === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['levelNumber'],
        message: 'levelNumber is required for Boss Challenge generation.',
      });
    }
  });

export type GeneratePassageRequest = z.infer<typeof GeneratePassageRequestSchema>;

export const GeminiPassageOutputSchema = z.object({
  title: z.string().trim().min(2).max(100),
  topic: z.string().trim().min(2).max(80),
  writingStyle: WritingStyleSchema.optional().default('informative'),
  language: z.string().trim().min(2).max(30).optional().default('English'),
  passage: z.string().trim().min(40).max(2500),
});

export const GeminiAdaptiveOutputSchema = z.object({
  suggestedFocus: z.string().trim().min(5).max(140),
  rationale: z.string().trim().min(10).max(400),
});
