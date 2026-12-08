import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  ACHIEVEMENT_DEFINITIONS,
  computeAchievementProgress,
} from '../shared/constants/achievements.js';
import { computeXpMilestone, getStageInfo } from '../shared/constants/stages.js';
import { LeaderboardQuerySchema } from '../shared/schemas/leaderboard.js';
import type {
  AchievementsResponse,
  AchievementWithStatus,
} from '../shared/types/achievements.js';
import type {
  LeaderboardEntry,
  LeaderboardResponse,
  LeaderboardSortBy,
} from '../shared/types/leaderboard.js';
import type { PlayerProgress } from '../shared/types/player.js';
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

export interface SocialQueryDocSnapLike {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}

export interface SocialQueryLike {
  where(field: string, op: string, value: unknown): SocialQueryLike;
  orderBy(field: string, direction?: 'asc' | 'desc'): SocialQueryLike;
  limit(n: number): SocialQueryLike;
  get(): Promise<{ docs: SocialQueryDocSnapLike[] }>;
}

export interface SocialCollectionLike extends SocialQueryLike {
  doc(id: string): {
    id: string;
    get(): Promise<SocialQueryDocSnapLike>;
  };
}

export interface SocialFirestoreLike {
  collection(name: string): SocialCollectionLike;
}

export interface SocialApiDeps {
  verifyIdToken?: VerifyIdTokenFn;
  firestore?: SocialFirestoreLike;
  now?: () => Date;
}

const LEADERBOARD_RATE_LIMIT = 40;
const LEADERBOARD_RATE_WINDOW_MS = 60_000;

interface PublicProjectionBase {
  uid: string;
  displayName: string;
  photoURL: string | null;
  totalXp: number;
  completedLevelsCount: number;
  bestWpm: number;
  currentStage: number;
  stageName: string;
  isCurrentUser: boolean;
}

function projectLeaderboardDoc(
  docId: string,
  raw: Record<string, unknown>,
  callerUid: string,
): PublicProjectionBase {
  const uid = typeof raw.uid === 'string' && raw.uid.trim() ? raw.uid : docId;
  const displayName =
    typeof raw.displayName === 'string' && raw.displayName.trim()
      ? raw.displayName.trim()
      : 'TypeRush Player';
  const photoURL = typeof raw.photoURL === 'string' ? raw.photoURL : null;
  const totalXp = typeof raw.totalXp === 'number' && Number.isFinite(raw.totalXp) ? raw.totalXp : 0;
  const completedLevelsCount =
    typeof raw.completedLevelsCount === 'number' && Number.isFinite(raw.completedLevelsCount)
      ? raw.completedLevelsCount
      : 0;
  const bestWpm = typeof raw.bestWpm === 'number' && Number.isFinite(raw.bestWpm) ? raw.bestWpm : 0;
  const currentStage =
    typeof raw.currentStage === 'number' && Number.isFinite(raw.currentStage)
      ? Math.min(5, Math.max(1, Math.floor(raw.currentStage)))
      : 1;

  return {
    uid,
    displayName,
    photoURL,
    totalXp,
    completedLevelsCount,
    bestWpm,
    currentStage,
    stageName: getStageInfo(currentStage).name,
    isCurrentUser: uid === callerUid,
  };
}

function compareLeaderboardEntries(
  a: PublicProjectionBase,
  b: PublicProjectionBase,
  sortBy: LeaderboardSortBy,
): number {
  if (sortBy === 'bestWpm') {
    return (
      b.bestWpm - a.bestWpm ||
      b.totalXp - a.totalXp ||
      b.completedLevelsCount - a.completedLevelsCount ||
      a.displayName.localeCompare(b.displayName)
    );
  }
  if (sortBy === 'completedLevelsCount') {
    return (
      b.completedLevelsCount - a.completedLevelsCount ||
      b.totalXp - a.totalXp ||
      b.bestWpm - a.bestWpm ||
      a.displayName.localeCompare(b.displayName)
    );
  }
  return (
    b.totalXp - a.totalXp ||
    b.bestWpm - a.bestWpm ||
    b.completedLevelsCount - a.completedLevelsCount ||
    a.displayName.localeCompare(b.displayName)
  );
}

async function handleGetLeaderboard(
  uid: string,
  req: ApiRequestLike,
  res: ApiResponseLike,
  db: SocialFirestoreLike,
  now: Date,
): Promise<void> {
  const rateResult = checkRateLimit(
    `leaderboard:${uid}`,
    LEADERBOARD_RATE_LIMIT,
    LEADERBOARD_RATE_WINDOW_MS,
    now.getTime(),
  );
  applyRateLimitHeaders(res, rateResult);
  if (!rateResult.allowed) {
    sendError(
      res,
      429,
      'RATE_LIMITED',
      `Leaderboard rate limit exceeded. Try again in ${rateResult.retryAfterSec}s.`,
      undefined,
      true,
    );
    return;
  }

  const rawQuery = getRequestQuery(req);
  const parsed = LeaderboardQuerySchema.safeParse({
    sortBy: rawQuery.sortBy,
    limit: rawQuery.limit,
  });
  if (!parsed.success) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Invalid leaderboard query parameters.',
      parsed.error.flatten(),
    );
    return;
  }

  const { sortBy, limit } = parsed.data;
  const snap = await db
    .collection('leaderboardEntries')
    .orderBy(sortBy, 'desc')
    .limit(200)
    .get();

  const projected = snap.docs.map((doc) =>
    projectLeaderboardDoc(doc.id, doc.data() ?? {}, uid),
  );
  projected.sort((a, b) => compareLeaderboardEntries(a, b, sortBy));

  const ranked: LeaderboardEntry[] = projected.map((item, idx) => ({
    rank: idx + 1,
    ...item,
  }));

  let currentUserEntry = ranked.find((entry) => entry.isCurrentUser) ?? null;
  const currentUserRank = currentUserEntry ? currentUserEntry.rank : null;

  if (!currentUserEntry) {
    const userEntrySnap = await db.collection('leaderboardEntries').doc(uid).get();
    if (userEntrySnap.exists) {
      currentUserEntry = {
        rank: 0,
        ...projectLeaderboardDoc(userEntrySnap.id, userEntrySnap.data() ?? {}, uid),
      };
    }
  }

  const payload: LeaderboardResponse = {
    sortBy,
    limit,
    totalRankedPlayers: ranked.length,
    entries: ranked.slice(0, limit),
    currentUserRank,
    currentUserEntry,
  };

  sendSuccess(res, payload, 200);
}

async function handleGetAchievements(
  uid: string,
  res: ApiResponseLike,
  db: SocialFirestoreLike,
): Promise<void> {
  const [progressSnap, unlockedSnap] = await Promise.all([
    db.collection('userProgress').doc(uid).get(),
    db.collection('userAchievements').where('uid', '==', uid).get(),
  ]);

  if (!progressSnap.exists) {
    sendError(res, 404, 'PROGRESS_NOT_FOUND', 'Player progress record not found.');
    return;
  }

  const progress = progressSnap.data() as unknown as PlayerProgress;
  const unlockedById = new Map<string, { unlockedAt: string; xpAwarded: number }>();

  for (const doc of unlockedSnap.docs) {
    const data = doc.data() ?? {};
    const achievementId =
      typeof data.achievementId === 'string' ? data.achievementId : doc.id;
    const unlockedAt =
      typeof data.unlockedAt === 'string' ? data.unlockedAt : new Date().toISOString();
    const xpAwarded = typeof data.xpAwarded === 'number' ? data.xpAwarded : 0;
    unlockedById.set(achievementId, { unlockedAt, xpAwarded });
  }

  let unlockedCount = 0;
  let totalAchievementXp = 0;

  const items: AchievementWithStatus[] = ACHIEVEMENT_DEFINITIONS.map((def) => {
    const record = unlockedById.get(def.achievementId);
    const unlocked = record !== undefined;
    if (unlocked) {
      unlockedCount += 1;
      totalAchievementXp += record.xpAwarded || def.xpReward;
    }

    const { currentValue, progressPercent } = computeAchievementProgress(
      def,
      progress,
      unlocked,
    );

    return {
      ...def,
      unlocked,
      unlockedAt: record?.unlockedAt ?? null,
      currentValue,
      progressPercent,
    };
  });

  const payload: AchievementsResponse = {
    unlockedCount,
    totalCount: ACHIEVEMENT_DEFINITIONS.length,
    totalAchievementXp,
    totalXp: progress.totalXp,
    xpMilestone: computeXpMilestone(progress.totalXp),
    items,
  };

  sendSuccess(res, payload, 200);
}

export async function handleSocialRequest(
  req: ApiRequestLike,
  res: ApiResponseLike,
  deps: SocialApiDeps = {},
): Promise<void> {
  const pathname = getRequestPathname(req);

  if (pathname !== '/api/achievements' && pathname !== '/api/leaderboard') {
    sendError(res, 404, 'NOT_FOUND', `Unknown social endpoint: ${pathname}`);
    return;
  }

  if (req.method !== 'GET') {
    sendError(res, 405, 'METHOD_NOT_ALLOWED', `Only GET is allowed on ${pathname}.`);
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
    const db = deps.firestore ?? (getAdminFirestore() as unknown as SocialFirestoreLike);
    const now = deps.now?.() ?? new Date();
    if (pathname === '/api/leaderboard') {
      await handleGetLeaderboard(authUser.uid, req, res, db, now);
      return;
    }
    await handleGetAchievements(authUser.uid, res, db);
  } catch (err) {
    console.error(`[api/social] Failed on ${pathname}:`, err);
    sendError(
      res,
      500,
      pathname === '/api/leaderboard' ? 'LEADERBOARD_LOAD_FAILED' : 'ACHIEVEMENTS_LOAD_FAILED',
      pathname === '/api/leaderboard'
        ? 'Unable to load leaderboard from database.'
        : 'Unable to load achievements from database.',
      undefined,
      true,
    );
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await handleSocialRequest(req, res);
}
