import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  computeStatisticsAggregation,
  type StatisticsSessionRecord,
} from '../shared/engine/statistics.js';
import { DEFAULT_PLAYER_PREFERENCES, UpdateProfileSchema } from '../shared/schemas/player.js';
import { StatisticsQuerySchema } from '../shared/schemas/receipts.js';
import type { TypingSessionMode } from '../shared/types/dashboard.js';
import type { PlayerProfile, PlayerProgress } from '../shared/types/player.js';
import type { FirestoreLike } from './auth.js';
import type { GameFirestoreLike } from './game.js';
import { AuthError, verifyRequestAuth, type VerifyIdTokenFn } from './_lib/authMiddleware.js';
import { getAdminFirestore } from './_lib/firebaseAdmin.js';
import {
  getRequestPathname,
  getRequestQuery,
  sendError,
  sendSuccess,
  type ApiRequestLike,
  type ApiResponseLike,
} from './_lib/http.js';
import { applyRateLimitHeaders, checkRateLimit } from './_lib/rateLimit.js';

export interface PlayerApiDeps {
  verifyIdToken?: VerifyIdTokenFn;
  firestore?: FirestoreLike | GameFirestoreLike;
  now?: () => Date;
}

async function handleGetStatistics(
  uid: string,
  req: ApiRequestLike,
  res: ApiResponseLike,
  db: GameFirestoreLike,
  now: Date,
): Promise<void> {
  const rawQuery = getRequestQuery(req);
  const parsed = StatisticsQuerySchema.safeParse({
    range: rawQuery.range,
    mode: rawQuery.mode,
  });
  if (!parsed.success) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Invalid statistics query parameters.',
      parsed.error.flatten(),
    );
    return;
  }

  const [progressSnap, sessionsSnap] = await Promise.all([
    db.collection('userProgress').doc(uid).get(),
    db
      .collection('typingSessions')
      .where('uid', '==', uid)
      .where('status', '==', 'completed')
      .orderBy('completedAt', 'desc')
      .limit(200)
      .get(),
  ]);

  if (!progressSnap.exists) {
    sendError(res, 404, 'PROGRESS_NOT_FOUND', 'Player progress record not found.');
    return;
  }

  const progress = progressSnap.data() as unknown as PlayerProgress;
  const sessions: StatisticsSessionRecord[] = sessionsSnap.docs.map((doc) => {
    const data = doc.data() ?? {};
    return {
      sessionId: typeof data.sessionId === 'string' ? data.sessionId : doc.id,
      mode: (typeof data.mode === 'string' ? data.mode : 'campaign') as TypingSessionMode,
      levelNumber: typeof data.levelNumber === 'number' ? data.levelNumber : null,
      netWpm: typeof data.netWpm === 'number' ? data.netWpm : 0,
      rawWpm: typeof data.rawWpm === 'number' ? data.rawWpm : 0,
      accuracy: typeof data.accuracy === 'number' ? data.accuracy : 0,
      totalErrors: typeof data.totalErrors === 'number' ? data.totalErrors : 0,
      totalChars: typeof data.totalChars === 'number' ? data.totalChars : 0,
      clientElapsedMs: typeof data.clientElapsedMs === 'number' ? data.clientElapsedMs : 0,
      passed: Boolean(data.passed),
      xpAwarded: typeof data.xpAwarded === 'number' ? data.xpAwarded : 0,
      completedAt: typeof data.completedAt === 'string' ? data.completedAt : '',
    };
  });

  const payload = computeStatisticsAggregation(
    sessions,
    progress,
    parsed.data.range,
    parsed.data.mode,
    now,
  );
  sendSuccess(res, payload, 200);
}

export async function handlePlayerRequest(
  req: ApiRequestLike,
  res: ApiResponseLike,
  deps: PlayerApiDeps = {},
): Promise<void> {
  const pathname = getRequestPathname(req);

  if (pathname !== '/api/statistics' && pathname !== '/api/player/profile') {
    sendError(res, 404, 'NOT_FOUND', `Unknown player endpoint: ${pathname}`);
    return;
  }

  if (pathname === '/api/statistics' && req.method !== 'GET') {
    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET is allowed on /api/statistics.');
    return;
  }

  if (pathname === '/api/player/profile' && req.method !== 'GET' && req.method !== 'POST') {
    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET and POST are allowed on /api/player/profile.');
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

  const now = deps.now?.() ?? new Date();
  const rateResult = checkRateLimit(`player:${authUser.uid}`, 40, 60_000, now.getTime());
  applyRateLimitHeaders(res, rateResult);
  if (!rateResult.allowed) {
    sendError(
      res,
      429,
      'RATE_LIMITED',
      `Rate limit exceeded. Try again in ${rateResult.retryAfterSec}s.`,
      undefined,
      true,
    );
    return;
  }

  if (pathname === '/api/statistics') {
    try {
      const gameDb = (deps.firestore ?? getAdminFirestore()) as unknown as GameFirestoreLike;
      await handleGetStatistics(authUser.uid, req, res, gameDb, now);
    } catch (err) {
      console.error('[api/player] Failed to compute statistics:', err);
      sendError(
        res,
        500,
        'STATISTICS_LOAD_FAILED',
        'Unable to load player statistics.',
        undefined,
        true,
      );
    }
    return;
  }

  const db = (deps.firestore ?? getAdminFirestore()) as unknown as FirestoreLike;
  const userRef = db.collection('users').doc(authUser.uid);
  const progressRef = db.collection('userProgress').doc(authUser.uid);
  const leaderboardRef = db.collection('leaderboardEntries').doc(authUser.uid);

  if (req.method === 'GET') {
    try {
      const result = await db.runTransaction(async (tx) => {
        const [userSnap, progressSnap] = await Promise.all([tx.get(userRef), tx.get(progressRef)]);
        if (!userSnap.exists || !progressSnap.exists) {
          return null;
        }
        return {
          user: userSnap.data() as unknown as PlayerProfile,
          progress: progressSnap.data() as unknown as PlayerProgress,
        };
      });

      if (!result) {
        sendError(res, 404, 'PROFILE_NOT_FOUND', 'Player profile not found. Please sign in again.');
        return;
      }

      sendSuccess(res, result, 200);
    } catch (err) {
      console.error('[api/player] Failed to read profile:', err);
      sendError(res, 500, 'PROFILE_READ_FAILED', 'Unable to load player profile.', undefined, true);
    }
    return;
  }

  const parsed = UpdateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Invalid profile update payload.',
      parsed.error.flatten(),
    );
    return;
  }

  try {
    const nowIso = (deps.now?.() ?? new Date()).toISOString();
    const updatedUser = await db.runTransaction<PlayerProfile | null>(async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists) {
        return null;
      }

      const existing = userSnap.data() as unknown as PlayerProfile;
      const input = parsed.data;

      const nextDisplayName = input.displayName ?? existing.displayName;
      const existingPrefs = existing.preferences ?? {
        theme: DEFAULT_PLAYER_PREFERENCES.theme,
        audio: { ...DEFAULT_PLAYER_PREFERENCES.audio },
      };

      const nextPreferences = {
        theme: input.preferences?.theme ?? existingPrefs.theme,
        audio: {
          ...existingPrefs.audio,
          ...(input.preferences?.audio ?? {}),
        },
      };

      const nextProfile: PlayerProfile = {
        ...existing,
        displayName: nextDisplayName,
        preferences: nextPreferences,
      };

      tx.set(
        userRef,
        {
          displayName: nextDisplayName,
          preferences: nextPreferences,
        },
        { merge: true },
      );

      if (input.displayName !== undefined && input.displayName !== existing.displayName) {
        tx.set(
          leaderboardRef,
          {
            displayName: nextDisplayName,
            updatedAt: nowIso,
          },
          { merge: true },
        );
      }

      return nextProfile;
    });

    if (!updatedUser) {
      sendError(res, 404, 'PROFILE_NOT_FOUND', 'Player profile not found. Please sign in again.');
      return;
    }

    sendSuccess(res, { user: updatedUser }, 200);
  } catch (err) {
    console.error('[api/player] Failed to update profile:', err);
    sendError(res, 500, 'PROFILE_UPDATE_FAILED', 'Unable to update player profile.', undefined, true);
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await handlePlayerRequest(req, res);
}
