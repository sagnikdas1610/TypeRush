import { randomBytes } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { evaluateEligibleAchievements } from '../shared/constants/achievements.js';
import { getStageForLevel } from '../shared/constants/stages.js';
import {
  CreateReceiptSchema,
  UpdateReceiptVisibilitySchema,
} from '../shared/schemas/receipts.js';
import type { TypingSessionMode } from '../shared/types/dashboard.js';
import type { PlayerProgress } from '../shared/types/player.js';
import type {
  CreateReceiptResponse,
  GetReceiptResponse,
  ListReceiptsResponse,
  PerformanceReceipt,
  ReceiptVisibility,
  UpdateReceiptVisibilityResponse,
} from '../shared/types/receipts.js';
import {
  commitAchievementUnlocks,
  prepareAchievementUnlocks,
} from './_lib/achievements.js';
import { AuthError, verifyRequestAuth, type VerifyIdTokenFn } from './_lib/authMiddleware.js';
import { getAdminFirestore } from './_lib/firebaseAdmin.js';
import {
  extractBearerToken,
  getClientIp,
  getRequestPathname,
  sendError,
  sendSuccess,
  type ApiRequestLike,
  type ApiResponseLike,
} from './_lib/http.js';
import { applyRateLimitHeaders, checkRateLimit } from './_lib/rateLimit.js';
import type { GameFirestoreLike } from './game.js';

export interface ReceiptsApiDeps {
  verifyIdToken?: VerifyIdTokenFn;
  firestore?: GameFirestoreLike;
  now?: () => Date;
}

interface StoredReceiptDoc {
  receiptId: string;
  uid: string;
  sessionId: string;
  playerDisplayName: string;
  visibility: ReceiptVisibility;
  publicConsentAt: string | null;
  mode: TypingSessionMode;
  levelNumber: number | null;
  stageName: string | null;
  netWpm: number;
  rawWpm: number;
  accuracy: number;
  totalErrors: number;
  totalChars: number;
  correctChars: number;
  incorrectChars: number;
  durationMs: number;
  passed: boolean;
  xpEarned: number;
  category: string | null;
  difficulty: string | null;
  isPersonalBest: boolean;
  previousBestWpm: number | null;
  achievementId: string | null;
  completedAt: string;
  createdAt: string;
}

interface StoredSessionDoc {
  sessionId: string;
  uid: string;
  mode: TypingSessionMode;
  levelNumber: number | null;
  category?: string | null;
  difficulty?: string | null;
  previousBestWpm?: number | null;
  isPersonalBest?: boolean;
  primaryAchievementCode?: string | null;
  passageText?: string;
  status: string;
  netWpm?: number;
  rawWpm?: number;
  accuracy?: number;
  totalErrors?: number;
  totalChars?: number;
  correctChars?: number;
  incorrectChars?: number;
  clientElapsedMs?: number;
  passed?: boolean;
  xpAwarded?: number;
  completedAt?: string;
}

function sanitizeReceipt(raw: Record<string, unknown>, fallbackId: string): PerformanceReceipt {
  const mode = (typeof raw.mode === 'string' ? raw.mode : 'campaign') as TypingSessionMode;
  const levelNumber = typeof raw.levelNumber === 'number' ? raw.levelNumber : null;
  const stageName =
    typeof raw.stageName === 'string'
      ? raw.stageName
      : levelNumber !== null
        ? getStageForLevel(levelNumber).name
        : null;

  return {
    receiptId: typeof raw.receiptId === 'string' ? raw.receiptId : fallbackId,
    sessionId: typeof raw.sessionId === 'string' ? raw.sessionId : '',
    playerDisplayName:
      typeof raw.playerDisplayName === 'string' && raw.playerDisplayName.trim()
        ? raw.playerDisplayName
        : 'TypeRush Player',
    visibility: raw.visibility === 'public' ? 'public' : 'private',
    publicConsentAt: typeof raw.publicConsentAt === 'string' ? raw.publicConsentAt : null,
    mode,
    levelNumber,
    stageName,
    netWpm: typeof raw.netWpm === 'number' ? raw.netWpm : 0,
    rawWpm: typeof raw.rawWpm === 'number' ? raw.rawWpm : 0,
    accuracy: typeof raw.accuracy === 'number' ? raw.accuracy : 0,
    totalErrors: typeof raw.totalErrors === 'number' ? raw.totalErrors : 0,
    totalChars: typeof raw.totalChars === 'number' ? raw.totalChars : 0,
    correctChars: typeof raw.correctChars === 'number' ? raw.correctChars : 0,
    incorrectChars: typeof raw.incorrectChars === 'number' ? raw.incorrectChars : 0,
    durationMs: typeof raw.durationMs === 'number' ? raw.durationMs : 0,
    passed: Boolean(raw.passed),
    xpEarned: typeof raw.xpEarned === 'number' ? raw.xpEarned : 0,
    category: typeof raw.category === 'string' ? raw.category : null,
    difficulty: typeof raw.difficulty === 'string' ? raw.difficulty : null,
    isPersonalBest: typeof raw.isPersonalBest === 'boolean' ? raw.isPersonalBest : false,
    previousBestWpm: typeof raw.previousBestWpm === 'number' ? raw.previousBestWpm : null,
    achievementId: typeof raw.achievementId === 'string' ? raw.achievementId : null,
    completedAt: typeof raw.completedAt === 'string' ? raw.completedAt : '',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : '',
  };
}

async function handleListReceipts(
  uid: string,
  res: ApiResponseLike,
  db: GameFirestoreLike,
): Promise<void> {
  const snap = await db
    .collection('receipts')
    .where('uid', '==', uid)
    .orderBy('createdAt', 'desc')
    .limit(30)
    .get();

  const items = snap.docs.map((doc) => sanitizeReceipt(doc.data() ?? {}, doc.id));
  const payload: ListReceiptsResponse = { items };
  sendSuccess(res, payload, 200);
}

async function handleCreateReceipt(
  uid: string,
  req: ApiRequestLike,
  res: ApiResponseLike,
  db: GameFirestoreLike,
  now: Date,
): Promise<void> {
  if (!db.runTransaction) {
    throw new Error('Firestore transaction support is required for POST /api/receipts.');
  }

  const parsed = CreateReceiptSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Invalid receipt creation payload.',
      parsed.error.flatten(),
    );
    return;
  }

  const { sessionId } = parsed.data;
  const nowIso = now.toISOString();
  const sessionRef = db.collection('typingSessions').doc(sessionId);
  const indexRef = db.collection('receiptBySession').doc(`${uid}_${sessionId}`);
  const userRef = db.collection('users').doc(uid);
  const progressRef = db.collection('userProgress').doc(uid);
  const leaderboardRef = db.collection('leaderboardEntries').doc(uid);

  type TxResult =
    | { kind: 'ERROR'; status: number; code: string; message: string }
    | { kind: 'EXISTING'; receipt: PerformanceReceipt }
    | { kind: 'CREATED'; payload: CreateReceiptResponse };

  const txResult = await db.runTransaction<TxResult>(async (tx) => {
    const [sessionSnap, indexSnap, userSnap, progressSnap] = await Promise.all([
      tx.get(sessionRef),
      tx.get(indexRef),
      tx.get(userRef),
      tx.get(progressRef),
    ]);

    if (!sessionSnap.exists) {
      return {
        kind: 'ERROR',
        status: 404,
        code: 'SESSION_NOT_FOUND',
        message: 'Typing session not found.',
      };
    }

    const session = sessionSnap.data() as unknown as StoredSessionDoc;
    if (session.uid !== uid) {
      return {
        kind: 'ERROR',
        status: 403,
        code: 'FORBIDDEN_SESSION',
        message: 'You are not authorized to generate a receipt for this session.',
      };
    }

    if (session.status !== 'completed') {
      return {
        kind: 'ERROR',
        status: 400,
        code: 'SESSION_NOT_COMPLETED',
        message: 'Only completed typing sessions can generate verified receipts.',
      };
    }

    if (!progressSnap.exists) {
      return {
        kind: 'ERROR',
        status: 404,
        code: 'PROGRESS_NOT_FOUND',
        message: 'Player progress record missing.',
      };
    }

    if (indexSnap.exists) {
      const existingReceiptId = String(indexSnap.data()?.receiptId ?? '');
      if (existingReceiptId) {
        const existingSnap = await tx.get(db.collection('receipts').doc(existingReceiptId));
        if (existingSnap.exists) {
          return {
            kind: 'EXISTING',
            receipt: sanitizeReceipt(existingSnap.data() ?? {}, existingReceiptId),
          };
        }
      }
    }

    const progress = progressSnap.data() as unknown as PlayerProgress;
    const userDoc = userSnap.exists ? (userSnap.data() ?? {}) : {};
    const playerDisplayName =
      typeof userDoc.displayName === 'string' && userDoc.displayName.trim()
        ? userDoc.displayName
        : 'TypeRush Player';

    const nextReceiptsCount = (progress.receiptsGeneratedCount ?? 0) + 1;
    const candidateProgress: PlayerProgress = {
      ...progress,
      receiptsGeneratedCount: nextReceiptsCount,
      updatedAt: nowIso,
    };

    const wordCount =
      typeof session.passageText === 'string'
        ? session.passageText.split(/\s+/).filter(Boolean).length
        : 0;

    const candidateAchievements = evaluateEligibleAchievements({
      mode: session.mode,
      levelNumber: session.levelNumber ?? null,
      passed: Boolean(session.passed),
      netWpm: session.netWpm ?? 0,
      accuracy: session.accuracy ?? 0,
      totalErrors: session.totalErrors ?? 0,
      wordCount,
      updatedProgress: candidateProgress,
      receiptGenerated: true,
    });

    // Read all candidate userAchievements BEFORE issuing any tx.set writes
    const unlockedDefs = await prepareAchievementUnlocks(tx, db, uid, candidateAchievements);
    const { newlyUnlocked, achievementBonusXp } = commitAchievementUnlocks(
      tx,
      db,
      uid,
      sessionId,
      unlockedDefs,
      nowIso,
    );

    const updatedProgress: PlayerProgress = {
      ...candidateProgress,
      totalXp: progress.totalXp + achievementBonusXp,
    };

    const year = now.getUTCFullYear();
    const receiptId = `TR-${year}-${randomBytes(5).toString('hex').toUpperCase()}`;
    const levelNumber = session.levelNumber ?? null;
    const stageName = levelNumber !== null ? getStageForLevel(levelNumber).name : null;
    const derivedIsPb =
      typeof session.isPersonalBest === 'boolean'
        ? session.isPersonalBest
        : Boolean(session.passed) && (session.netWpm ?? 0) > progress.bestWpm;
    const achievementRefCode =
      newlyUnlocked[0]?.achievementId ??
      session.primaryAchievementCode ??
      `PR-${year}-${randomBytes(4).toString('hex').toUpperCase()}`;

    const receiptRecord: StoredReceiptDoc = {
      receiptId,
      uid,
      sessionId,
      playerDisplayName,
      visibility: 'private',
      publicConsentAt: null,
      mode: session.mode,
      levelNumber,
      stageName,
      netWpm: session.netWpm ?? 0,
      rawWpm: session.rawWpm ?? 0,
      accuracy: session.accuracy ?? 0,
      totalErrors: session.totalErrors ?? 0,
      totalChars: session.totalChars ?? 0,
      correctChars: session.correctChars ?? 0,
      incorrectChars: session.incorrectChars ?? 0,
      durationMs: session.clientElapsedMs ?? 0,
      passed: Boolean(session.passed),
      xpEarned: session.xpAwarded ?? 0,
      category: session.category ?? stageName ?? null,
      difficulty: session.difficulty ?? null,
      isPersonalBest: derivedIsPb,
      previousBestWpm:
        typeof session.previousBestWpm === 'number' ? session.previousBestWpm : null,
      achievementId: achievementRefCode,
      completedAt: session.completedAt ?? nowIso,
      createdAt: nowIso,
    };

    tx.set(db.collection('receipts').doc(receiptId), receiptRecord as unknown as Record<string, unknown>);
    tx.set(indexRef, {
      receiptId,
      uid,
      sessionId,
      createdAt: nowIso,
    });
    tx.set(progressRef, updatedProgress as unknown as Record<string, unknown>);

    if (achievementBonusXp > 0) {
      tx.set(
        leaderboardRef,
        {
          totalXp: updatedProgress.totalXp,
          updatedAt: nowIso,
        },
        { merge: true },
      );
    }

    return {
      kind: 'CREATED',
      payload: {
        receipt: sanitizeReceipt(receiptRecord as unknown as Record<string, unknown>, receiptId),
        alreadyExisted: false,
        unlockedAchievements: newlyUnlocked,
      },
    };
  });

  if (txResult.kind === 'ERROR') {
    sendError(res, txResult.status, txResult.code, txResult.message);
    return;
  }

  if (txResult.kind === 'EXISTING') {
    const existingPayload: CreateReceiptResponse = {
      receipt: txResult.receipt,
      alreadyExisted: true,
      unlockedAchievements: [],
    };
    sendSuccess(res, existingPayload, 200);
    return;
  }

  sendSuccess(res, txResult.payload, 201);
}

async function handleGetReceiptById(
  receiptId: string,
  req: ApiRequestLike,
  res: ApiResponseLike,
  db: GameFirestoreLike,
  deps: ReceiptsApiDeps,
): Promise<void> {
  let callerUid: string | null = null;
  if (extractBearerToken(req)) {
    try {
      const authUser = await verifyRequestAuth(req, deps.verifyIdToken);
      callerUid = authUser.uid;
    } catch {
      callerUid = null;
    }
  }

  const receiptSnap = await db.collection('receipts').doc(receiptId).get();
  if (!receiptSnap.exists) {
    sendError(res, 404, 'RECEIPT_NOT_FOUND', 'Verified receipt not found.');
    return;
  }

  const rawDoc = receiptSnap.data() ?? {};
  const isOwner = callerUid !== null && rawDoc.uid === callerUid;

  // Return 404 without leaking existence for private receipts when unauthenticated or non-owner
  if (rawDoc.visibility !== 'public' && !isOwner) {
    sendError(res, 404, 'RECEIPT_NOT_FOUND', 'Verified receipt not found.');
    return;
  }

  const payload: GetReceiptResponse = {
    receipt: sanitizeReceipt(rawDoc, receiptId),
    isOwner,
  };
  sendSuccess(res, payload, 200);
}

async function handlePatchReceiptVisibility(
  receiptId: string,
  uid: string,
  req: ApiRequestLike,
  res: ApiResponseLike,
  db: GameFirestoreLike,
  now: Date,
): Promise<void> {
  if (!db.runTransaction) {
    throw new Error('Firestore transaction support is required for PATCH /api/receipts/:id.');
  }

  const parsed = UpdateReceiptVisibilitySchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Invalid visibility update payload.',
      parsed.error.flatten(),
    );
    return;
  }

  const { visibility } = parsed.data;
  const nowIso = now.toISOString();
  const receiptRef = db.collection('receipts').doc(receiptId);

  const updated = await db.runTransaction<PerformanceReceipt | null>(async (tx) => {
    const snap = await tx.get(receiptRef);
    if (!snap.exists) return null;

    const raw = snap.data() ?? {};
    if (raw.uid !== uid) return null;

    const nextConsentAt =
      visibility === 'public'
        ? (typeof raw.publicConsentAt === 'string' ? raw.publicConsentAt : nowIso)
        : null;

    const nextData: Record<string, unknown> = {
      ...raw,
      visibility,
      publicConsentAt: nextConsentAt,
    };

    tx.set(
      receiptRef,
      {
        visibility,
        publicConsentAt: nextConsentAt,
      },
      { merge: true },
    );

    return sanitizeReceipt(nextData, receiptId);
  });

  if (!updated) {
    sendError(res, 404, 'RECEIPT_NOT_FOUND', 'Verified receipt not found.');
    return;
  }

  const payload: UpdateReceiptVisibilityResponse = { receipt: updated };
  sendSuccess(res, payload, 200);
}

export async function handleReceiptsRequest(
  req: ApiRequestLike,
  res: ApiResponseLike,
  deps: ReceiptsApiDeps = {},
): Promise<void> {
  const pathname = getRequestPathname(req);

  if (pathname === '/api/receipts') {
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
      const db = deps.firestore ?? (getAdminFirestore() as unknown as GameFirestoreLike);
      const now = deps.now?.() ?? new Date();

      if (req.method === 'GET') {
        await handleListReceipts(authUser.uid, res, db);
        return;
      }
      if (req.method === 'POST') {
        const rateResult = checkRateLimit(
          `receipts_write:${authUser.uid}`,
          20,
          60_000,
          now.getTime(),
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
        await handleCreateReceipt(authUser.uid, req, res, db, now);
        return;
      }
      sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET and POST are allowed on /api/receipts.');
    } catch (err) {
      console.error('[api/receipts] Unhandled error on /api/receipts:', err);
      sendError(
        res,
        500,
        'RECEIPTS_API_FAILED',
        'Unable to process receipt request.',
        undefined,
        true,
      );
    }
    return;
  }

  const match = /^\/api\/receipts\/([^/]+)$/.exec(pathname);
  if (!match?.[1]) {
    sendError(res, 404, 'NOT_FOUND', `Unknown receipts endpoint: ${pathname}`);
    return;
  }

  const receiptId = decodeURIComponent(match[1]);

  if (req.method === 'GET') {
    try {
      const db = deps.firestore ?? (getAdminFirestore() as unknown as GameFirestoreLike);
      const now = deps.now?.() ?? new Date();
      const rateResult = checkRateLimit(
        `receipts_public:${getClientIp(req)}`,
        60,
        60_000,
        now.getTime(),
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
      await handleGetReceiptById(receiptId, req, res, db, deps);
    } catch (err) {
      console.error(`[api/receipts] Failed to fetch receipt ${receiptId}:`, err);
      sendError(
        res,
        500,
        'RECEIPT_FETCH_FAILED',
        'Unable to load verified receipt.',
        undefined,
        true,
      );
    }
    return;
  }

  if (req.method === 'PATCH') {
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
      const db = deps.firestore ?? (getAdminFirestore() as unknown as GameFirestoreLike);
      const now = deps.now?.() ?? new Date();
      const rateResult = checkRateLimit(
        `receipts_write:${authUser.uid}`,
        20,
        60_000,
        now.getTime(),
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
      await handlePatchReceiptVisibility(receiptId, authUser.uid, req, res, db, now);
    } catch (err) {
      console.error(`[api/receipts] Failed to update receipt ${receiptId}:`, err);
      sendError(
        res,
        500,
        'RECEIPT_UPDATE_FAILED',
        'Unable to update receipt visibility.',
        undefined,
        true,
      );
    }
    return;
  }

  sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Only GET and PATCH are allowed on /api/receipts/:id.');
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await handleReceiptsRequest(req, res);
}
