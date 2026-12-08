import { createHash, randomUUID } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GeneratePassageRequestSchema, type GeneratePassageRequest } from '../shared/schemas/ai.js';
import type {
  AdaptiveMetricsSummary,
  GeneratedPassageResponse,
  PassageLength,
  RecommendDifficultyResponse,
} from '../shared/types/ai.js';
import type { LevelDifficulty } from '../shared/types/game.js';
import { AuthError, verifyRequestAuth, type VerifyIdTokenFn } from './_lib/authMiddleware.js';
import { getAdminFirestore } from './_lib/firebaseAdmin.js';
import {
  GeminiServiceError,
  generateAdaptiveCoachingWithGemini,
  generatePassageWithGemini,
} from './_lib/geminiClient.js';
import {
  getRequestPathname,
  sendError,
  sendSuccess,
  type ApiRequestLike,
  type ApiResponseLike,
} from './_lib/http.js';
import { applyRateLimitHeaders, checkRateLimit } from './_lib/rateLimit.js';

export interface AiQueryDocSnapLike {
  id: string;
  data(): Record<string, unknown> | undefined;
}

export interface AiQueryLike {
  where(field: string, op: string, value: unknown): AiQueryLike;
  orderBy(field: string, direction?: 'asc' | 'desc'): AiQueryLike;
  limit(n: number): AiQueryLike;
  get(): Promise<{ docs: AiQueryDocSnapLike[] }>;
}

export interface AiCollectionLike extends AiQueryLike {
  doc(id: string): {
    id: string;
    set(data: Record<string, unknown>): Promise<unknown>;
  };
}

export interface AiFirestoreLike {
  collection(name: string): AiCollectionLike;
}

export interface AiApiDeps {
  verifyIdToken?: VerifyIdTokenFn;
  firestore?: AiFirestoreLike;
  generatePassage?: typeof generatePassageWithGemini;
  generateAdaptiveCoaching?: typeof generateAdaptiveCoachingWithGemini;
  now?: () => Date;
}

const GENERATE_RATE_LIMIT = 10;
const RECOMMEND_RATE_LIMIT = 15;
const RATE_WINDOW_MS = 60_000;

function computeAdaptiveRecommendation(
  sessions: Array<Record<string, unknown>>,
): {
  summary: AdaptiveMetricsSummary;
  recommendedDifficulty: LevelDifficulty;
  recommendedLength: PassageLength;
  baselineFocus: string;
  baselineRationale: string;
} {
  if (sessions.length === 0) {
    return {
      summary: { sessionCount: 0, avgWpm: 0, avgAccuracy: 0, errorRate: 0, passRate: 0 },
      recommendedDifficulty: 'beginner',
      recommendedLength: 'short',
      baselineFocus: 'Steady accuracy fundamentals',
      baselineRationale:
        'Complete a couple of typing runs so TypeRush can calibrate speed and difficulty to your verified history.',
    };
  }

  let sumWpm = 0;
  let sumAcc = 0;
  let totalErrors = 0;
  let totalChars = 0;
  let passedCount = 0;

  for (const s of sessions) {
    sumWpm += typeof s.netWpm === 'number' ? s.netWpm : 0;
    sumAcc += typeof s.accuracy === 'number' ? s.accuracy : 0;
    totalErrors += typeof s.totalErrors === 'number' ? s.totalErrors : 0;
    totalChars += typeof s.totalChars === 'number' ? s.totalChars : 0;
    if (s.passed === true) passedCount += 1;
  }

  const count = sessions.length;
  const avgWpm = Math.round((sumWpm / count) * 10) / 10;
  const avgAccuracy = Math.round((sumAcc / count) * 10) / 10;
  const errorRate = totalChars > 0 ? Math.round((totalErrors / totalChars) * 1000) / 1000 : 0;
  const passRate = Math.round((passedCount / count) * 100) / 100;

  let recommendedDifficulty: LevelDifficulty = 'beginner';
  if (avgWpm >= 82 && avgAccuracy >= 96) {
    recommendedDifficulty = 'master';
  } else if (avgWpm >= 65 && avgAccuracy >= 94.5) {
    recommendedDifficulty = 'expert';
  } else if (avgWpm >= 48 && avgAccuracy >= 93) {
    recommendedDifficulty = 'advanced';
  } else if (avgWpm >= 30 && avgAccuracy >= 90) {
    recommendedDifficulty = 'intermediate';
  }

  let recommendedLength: PassageLength = 'medium';
  let baselineFocus = 'Rhythm & balanced cadence';
  let baselineRationale = `Based on ${count} verified sessions (${avgWpm} avg WPM, ${avgAccuracy}% accuracy), ${recommendedDifficulty} medium passages match your current pace.`;

  if (avgAccuracy < 91 || passRate < 0.5) {
    recommendedLength = 'short';
    baselineFocus = 'Clean keystroke accuracy before pushing raw speed';
    baselineRationale = `Your recent accuracy (${avgAccuracy}%) suggests practicing shorter ${recommendedDifficulty} passages at a controlled rhythm.`;
  } else if (avgAccuracy >= 95.5 && passRate >= 0.8) {
    recommendedLength = 'long';
    baselineFocus = 'Endurance at elevated vocabulary complexity';
    baselineRationale = `Strong ${avgAccuracy}% accuracy and ${(passRate * 100).toFixed(0)}% pass rate indicate readiness for longer ${recommendedDifficulty} passages.`;
  }

  return {
    summary: { sessionCount: count, avgWpm, avgAccuracy, errorRate, passRate },
    recommendedDifficulty,
    recommendedLength,
    baselineFocus,
    baselineRationale,
  };
}

async function handleGeneratePassage(
  uid: string,
  req: ApiRequestLike,
  res: ApiResponseLike,
  db: AiFirestoreLike,
  deps: AiApiDeps,
  now: Date,
): Promise<void> {
  const rate = checkRateLimit(`ai:gen:${uid}`, GENERATE_RATE_LIMIT, RATE_WINDOW_MS, now.getTime());
  applyRateLimitHeaders(res, rate);
  if (!rate.allowed) {
    sendError(
      res,
      429,
      'RATE_LIMITED',
      `AI generation rate limit reached. Try again in ${rate.retryAfterSec}s.`,
      undefined,
      true,
    );
    return;
  }

  const parsed = GeneratePassageRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Invalid AI generation parameters.',
      parsed.error.flatten(),
    );
    return;
  }

  const request: GeneratePassageRequest = parsed.data;

  const historySnap = await db
    .collection('passageHistory')
    .where('uid', '==', uid)
    .orderBy('createdAt', 'desc')
    .limit(8)
    .get();

  const recentTopics = historySnap.docs
    .map((d) => d.data()?.topic)
    .filter((t): t is string => typeof t === 'string' && t.trim().length > 0);

  const generator = deps.generatePassage ?? generatePassageWithGemini;
  const generated = await generator(request, recentTopics);

  const passageId = `psg_${randomUUID()}`;
  const createdAtIso = now.toISOString();
  const passageHash = createHash('sha256').update(generated.passageText, 'utf8').digest('hex');

  await db.collection('passageHistory').doc(passageId).set({
    passageId,
    uid,
    mode: request.mode,
    topic: generated.topic,
    difficulty: request.difficulty,
    language: generated.language,
    writingStyle: generated.writingStyle,
    title: generated.title,
    wordCount: generated.wordCount,
    passageText: generated.passageText,
    passageHash,
    modelUsed: generated.modelUsed,
    createdAt: createdAtIso,
  });

  const payload: GeneratedPassageResponse = {
    passageId,
    mode: request.mode,
    title: generated.title,
    topic: generated.topic,
    difficulty: request.difficulty,
    writingStyle: generated.writingStyle,
    language: generated.language,
    wordCount: generated.wordCount,
    passageText: generated.passageText,
    modelUsed: generated.modelUsed,
    createdAtIso,
  };

  sendSuccess(res, payload, 200);
}

async function handleRecommendDifficulty(
  uid: string,
  res: ApiResponseLike,
  db: AiFirestoreLike,
  deps: AiApiDeps,
  now: Date,
): Promise<void> {
  const rate = checkRateLimit(`ai:rec:${uid}`, RECOMMEND_RATE_LIMIT, RATE_WINDOW_MS, now.getTime());
  applyRateLimitHeaders(res, rate);
  if (!rate.allowed) {
    sendError(
      res,
      429,
      'RATE_LIMITED',
      `Recommendation rate limit reached. Try again in ${rate.retryAfterSec}s.`,
      undefined,
      true,
    );
    return;
  }

  const sessionsSnap = await db
    .collection('typingSessions')
    .where('uid', '==', uid)
    .where('status', '==', 'completed')
    .orderBy('completedAt', 'desc')
    .limit(10)
    .get();

  const sessionDocs = sessionsSnap.docs
    .map((d) => d.data())
    .filter((d): d is Record<string, unknown> => Boolean(d));

  const baseline = computeAdaptiveRecommendation(sessionDocs);

  if (baseline.summary.sessionCount < 2) {
    const payload: RecommendDifficultyResponse = {
      recommendedDifficulty: baseline.recommendedDifficulty,
      recommendedLength: baseline.recommendedLength,
      suggestedFocus: baseline.baselineFocus,
      rationale: baseline.baselineRationale,
      metricsSummary: baseline.summary,
      source: 'baseline_rules',
      modelUsed: null,
    };
    sendSuccess(res, payload, 200);
    return;
  }

  try {
    const coach = deps.generateAdaptiveCoaching ?? generateAdaptiveCoachingWithGemini;
    const aiAdvice = await coach(
      baseline.summary,
      baseline.recommendedDifficulty,
      baseline.recommendedLength,
    );

    const payload: RecommendDifficultyResponse = {
      recommendedDifficulty: baseline.recommendedDifficulty,
      recommendedLength: baseline.recommendedLength,
      suggestedFocus: aiAdvice.suggestedFocus,
      rationale: aiAdvice.rationale,
      metricsSummary: baseline.summary,
      source: 'gemini_ai',
      modelUsed: aiAdvice.modelUsed,
    };
    sendSuccess(res, payload, 200);
  } catch {
    // Transparently mark source as baseline_rules when Gemini coaching is unavailable
    const payload: RecommendDifficultyResponse = {
      recommendedDifficulty: baseline.recommendedDifficulty,
      recommendedLength: baseline.recommendedLength,
      suggestedFocus: baseline.baselineFocus,
      rationale: baseline.baselineRationale,
      metricsSummary: baseline.summary,
      source: 'baseline_rules',
      modelUsed: null,
    };
    sendSuccess(res, payload, 200);
  }
}

export async function handleAiRequest(
  req: ApiRequestLike,
  res: ApiResponseLike,
  deps: AiApiDeps = {},
): Promise<void> {
  const pathname = getRequestPathname(req);

  if (
    pathname !== '/api/ai/generate-passage' &&
    pathname !== '/api/ai/recommend-difficulty'
  ) {
    sendError(res, 404, 'NOT_FOUND', `Unknown AI endpoint: ${pathname}`);
    return;
  }

  if (req.method !== 'POST') {
    sendError(res, 405, 'METHOD_NOT_ALLOWED', `Only POST is allowed on ${pathname}.`);
    return;
  }

  let authUser;
  try {
    authUser = await verifyRequestAuth(req, deps.verifyIdToken);
  } catch (err) {
    if (err instanceof AuthError) {
      sendError(res, err.status, err.code, err.message);
      return;
    }
    sendError(res, 401, 'UNAUTHORIZED', 'Authentication verification failed.');
    return;
  }

  try {
    const db = deps.firestore ?? (getAdminFirestore() as unknown as AiFirestoreLike);
    const now = deps.now?.() ?? new Date();

    if (pathname === '/api/ai/generate-passage') {
      await handleGeneratePassage(authUser.uid, req, res, db, deps, now);
      return;
    }

    await handleRecommendDifficulty(authUser.uid, res, db, deps, now);
  } catch (err) {
    if (err instanceof GeminiServiceError) {
      sendError(res, err.status, err.code, err.message, undefined, err.retryable);
      return;
    }
    console.error(`[api/ai] Unhandled error on ${pathname}:`, err);
    sendError(res, 500, 'AI_INTERNAL_ERROR', 'Unable to process AI request.', undefined, true);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await handleAiRequest(req, res);
}
