import { z } from 'zod';

const FirebaseAdminEnvSchema = z.object({
  FIREBASE_PROJECT_ID: z.string().trim().min(1, 'FIREBASE_PROJECT_ID is required'),
  FIREBASE_CLIENT_EMAIL: z.string().trim().email('FIREBASE_CLIENT_EMAIL must be a valid email'),
  FIREBASE_PRIVATE_KEY: z.string().min(1, 'FIREBASE_PRIVATE_KEY is required'),
});

const GeminiEnvSchema = z.object({
  GEMINI_API_KEY: z.string().trim().min(1, 'GEMINI_API_KEY is required'),
  GEMINI_MODEL: z.string().trim().min(1).default('gemini-3.5-flash-lite'),
  GEMINI_TIMEOUT_MS: z.coerce.number().int().min(3000).max(45000).default(15000),
});

export interface FirebaseAdminEnv {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

export interface GeminiEnv {
  apiKey: string;
  model: string;
  timeoutMs: number;
}

export class MissingGeminiEnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MissingGeminiEnvError';
  }
}

export function getFirebaseAdminEnv(env: NodeJS.ProcessEnv = process.env): FirebaseAdminEnv {
  const parsed = FirebaseAdminEnvSchema.safeParse({
    FIREBASE_PROJECT_ID: env.FIREBASE_PROJECT_ID,
    FIREBASE_CLIENT_EMAIL: env.FIREBASE_CLIENT_EMAIL,
    FIREBASE_PRIVATE_KEY: env.FIREBASE_PRIVATE_KEY,
  });

  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Missing or invalid Firebase Admin environment variables: ${missing}`);
  }

  return {
    projectId: parsed.data.FIREBASE_PROJECT_ID,
    clientEmail: parsed.data.FIREBASE_CLIENT_EMAIL,
    privateKey: parsed.data.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
  };
}

export function getGeminiEnv(env: NodeJS.ProcessEnv = process.env): GeminiEnv {
  const parsed = GeminiEnvSchema.safeParse({
    GEMINI_API_KEY: env.GEMINI_API_KEY,
    GEMINI_MODEL: env.GEMINI_MODEL || undefined,
    GEMINI_TIMEOUT_MS: env.GEMINI_TIMEOUT_MS || undefined,
  });

  if (!parsed.success) {
    const missing = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new MissingGeminiEnvError(
      `Gemini AI is not configured on the server (${missing}). Set GEMINI_API_KEY in .env.local.`,
    );
  }

  return {
    apiKey: parsed.data.GEMINI_API_KEY,
    model: parsed.data.GEMINI_MODEL,
    timeoutMs: parsed.data.GEMINI_TIMEOUT_MS,
  };
}
