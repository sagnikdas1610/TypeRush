import type { VercelRequest, VercelResponse } from '@vercel/node';
import { DEFAULT_PLAYER_PREFERENCES } from '../shared/schemas/player.js';
import type {
  AuthSessionData,
  LevelState,
  PlayerProfile,
  PlayerProgress,
} from '../shared/types/player.js';
import { AuthError, verifyRequestAuth, type VerifyIdTokenFn } from './_lib/authMiddleware.js';
import { getAdminFirestore } from './_lib/firebaseAdmin.js';
import { sendError, sendSuccess, type ApiRequestLike, type ApiResponseLike } from './_lib/http.js';
import { applyRateLimitHeaders, checkRateLimit } from './_lib/rateLimit.js';

export interface DocRefLike {
  id: string;
}

export interface DocSnapLike<T = Record<string, unknown>> {
  exists: boolean;
  data(): T | undefined;
}

export interface TransactionLike {
  get(ref: DocRefLike): Promise<DocSnapLike>;
  set(ref: DocRefLike, data: Record<string, unknown>, options?: { merge?: boolean }): unknown;
}

export interface FirestoreLike {
  collection(name: string): {
    doc(id: string): DocRefLike;
  };
  runTransaction<T>(fn: (tx: TransactionLike) => Promise<T>): Promise<T>;
}

export interface AuthSessionDeps {
  verifyIdToken?: VerifyIdTokenFn;
  firestore?: FirestoreLike;
  now?: () => Date;
}

function deriveInitialDisplayName(name: string | null, email: string): string {
  if (name && name.trim().length >= 2) {
    return name.trim().slice(0, 40);
  }
  const localPart = email.split('@')[0]?.trim();
  return (localPart && localPart.length >= 2 ? localPart : 'Player').slice(0, 40);
}

function createInitialLevelStates(): Record<string, LevelState> {
  return {
    '1': {
      unlocked: true,
      completed: false,
      attempts: 0,
      bestWpm: 0,
      bestAccuracy: 0,
      firstCompletedAt: null,
      lastPlayedAt: null,
    },
  };
}

function createInitialProgress(uid: string, nowIso: string): PlayerProgress {
  return {
    uid,
    totalXp: 0,
    currentLevel: 1,
    currentStage: 1,
    completedLevelsCount: 0,
    bestWpm: 0,
    avgWpm: 0,
    avgAccuracy: 0,
    totalSessions: 0,
    totalCharacters: 0,
    totalErrors: 0,
    totalPracticeTimeMs: 0,
    currentStreak: 0,
    longestStreak: 0,
    lastDailyCompletedDate: null,
    levelStates: createInitialLevelStates(),
    updatedAt: nowIso,
  };
}

export async function handleAuthSession(
  req: ApiRequestLike,
  res: ApiResponseLike,
  deps: AuthSessionDeps = {},
): Promise<void> {
  if (req.method !== 'POST') {
    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Only POST is allowed for /api/auth/session.');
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
    const db = deps.firestore ?? (getAdminFirestore() as unknown as FirestoreLike);
    const nowDate = deps.now?.() ?? new Date();
    const rateResult = checkRateLimit(
      `auth:${authUser.uid}`,
      30,
      60_000,
      nowDate.getTime(),
    );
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

    const nowIso = nowDate.toISOString();

    const userRef = db.collection('users').doc(authUser.uid);
    const progressRef = db.collection('userProgress').doc(authUser.uid);
    const leaderboardRef = db.collection('leaderboardEntries').doc(authUser.uid);

    const sessionData = await db.runTransaction<AuthSessionData>(async (tx) => {
      const [userSnap, progressSnap] = await Promise.all([tx.get(userRef), tx.get(progressRef)]);

      if (!userSnap.exists) {
        const newProfile: PlayerProfile = {
          uid: authUser.uid,
          email: authUser.email,
          emailVerified: authUser.emailVerified,
          emailVerifiedAt: authUser.emailVerified ? nowIso : null,
          authProvider: authUser.authProvider,
          displayName: deriveInitialDisplayName(authUser.name, authUser.email),
          photoURL: authUser.picture,
          preferences: {
            theme: DEFAULT_PLAYER_PREFERENCES.theme,
            audio: { ...DEFAULT_PLAYER_PREFERENCES.audio },
          },
          createdAt: nowIso,
          lastLoginAt: nowIso,
        };

        const newProgress = createInitialProgress(authUser.uid, nowIso);

        tx.set(userRef, newProfile as unknown as Record<string, unknown>);
        tx.set(progressRef, newProgress as unknown as Record<string, unknown>);
        tx.set(leaderboardRef, {
          uid: newProfile.uid,
          displayName: newProfile.displayName,
          photoURL: newProfile.photoURL,
          totalXp: 0,
          completedLevelsCount: 0,
          bestWpm: 0,
          currentStage: 1,
          updatedAt: nowIso,
        });

        return {
          user: newProfile,
          progress: newProgress,
          isNewUser: true,
        };
      }

      const existingRaw = userSnap.data() as Partial<PlayerProfile>;
      const resolvedVerifiedAt =
        typeof existingRaw.emailVerifiedAt === 'string'
          ? existingRaw.emailVerifiedAt
          : authUser.emailVerified
            ? nowIso
            : null;
      const updatedProfile: PlayerProfile = {
        uid: authUser.uid,
        email: authUser.email,
        emailVerified: authUser.emailVerified,
        emailVerifiedAt: resolvedVerifiedAt,
        authProvider: authUser.authProvider,
        displayName:
          typeof existingRaw.displayName === 'string' && existingRaw.displayName.trim()
            ? existingRaw.displayName
            : deriveInitialDisplayName(authUser.name, authUser.email),
        photoURL: authUser.picture ?? existingRaw.photoURL ?? null,
        preferences: existingRaw.preferences ?? {
          theme: DEFAULT_PLAYER_PREFERENCES.theme,
          audio: { ...DEFAULT_PLAYER_PREFERENCES.audio },
        },
        createdAt: typeof existingRaw.createdAt === 'string' ? existingRaw.createdAt : nowIso,
        lastLoginAt: nowIso,
      };

      tx.set(
        userRef,
        {
          email: updatedProfile.email,
          emailVerified: updatedProfile.emailVerified,
          emailVerifiedAt: updatedProfile.emailVerifiedAt,
          authProvider: updatedProfile.authProvider,
          photoURL: updatedProfile.photoURL,
          lastLoginAt: nowIso,
        },
        { merge: true },
      );

      let progress: PlayerProgress;
      if (progressSnap.exists) {
        progress = progressSnap.data() as unknown as PlayerProgress;
      } else {
        progress = createInitialProgress(authUser.uid, nowIso);
        tx.set(progressRef, progress as unknown as Record<string, unknown>);
      }

      return {
        user: updatedProfile,
        progress,
        isNewUser: false,
      };
    });

    sendSuccess(res, sessionData, 200);
  } catch (err) {
    console.error('[api/auth] Failed to initialize/restore session:', err);
    sendError(
      res,
      500,
      'SESSION_SYNC_FAILED',
      'Unable to synchronize player session with database.',
      undefined,
      true,
    );
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await handleAuthSession(req, res);
}
