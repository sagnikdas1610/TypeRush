import { z } from 'zod';

export const ThemePreferenceSchema = z.enum(['light', 'dark', 'system']);

export const AudioPreferencesSchema = z.object({
  musicEnabled: z.boolean(),
  sfxEnabled: z.boolean(),
  musicVolume: z.number().min(0).max(1),
  sfxVolume: z.number().min(0).max(1),
});

export const PlayerPreferencesSchema = z.object({
  theme: ThemePreferenceSchema,
  audio: AudioPreferencesSchema,
});

export const UpdateProfileSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(2, 'Display name must be at least 2 characters.')
      .max(40, 'Display name must be 40 characters or fewer.')
      .optional(),
    preferences: z
      .object({
        theme: ThemePreferenceSchema.optional(),
        audio: AudioPreferencesSchema.partial().optional(),
      })
      .optional(),
  })
  .refine((val) => val.displayName !== undefined || val.preferences !== undefined, {
    message: 'At least one profile field must be provided.',
  });

export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;

export const DEFAULT_PLAYER_PREFERENCES = {
  theme: 'system' as const,
  audio: {
    musicEnabled: true,
    sfxEnabled: true,
    musicVolume: 0.45,
    sfxVolume: 0.75,
  },
};
