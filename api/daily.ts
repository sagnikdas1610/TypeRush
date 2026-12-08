import { createHash } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { evaluateEligibleAchievements } from '../shared/constants/achievements.js';
import { getDeterministicDailyFallback } from '../shared/constants/dailyPassages.js';
import {
  computeXpMilestone,
  getNextUtcMidnightIso,
  getUtcDateKey,
  getYesterdayUtcDateKey,
} from '../shared/constants/stages.js';
import {
  computeTypingMetrics,
  evaluatePassCriteria,
  normalizePassageForTyping,
  roundToOneDecimal,
} from '../shared/engine/calculations.js';
import { CompleteGameSchema } from '../shared/schemas/game.js';
import type {
  CompleteDailyResponse,
  DailyChallengeDefinition,
  DailyChallengeTodayResponse,
  DailyCompletionRecord,
} from '../shared/types/daily.js';
import type { PlayerProgress } from '../shared/types/player.js';
import {
  commitAchievementUnlocks,
  prepareAchievementUnlocks,
} from './_lib/achievements.js';
import { AuthError, verifyRequestAuth, type VerifyIdTokenFn } from './_lib/authMiddleware.js';
import { getAdminFirestore } from './_lib/firebaseAdmin.js';
import { generatePassageWithGemini } from './_lib/geminiClient.js';
import {
  getRequestPathname,
  sendError,
  sendSuccess,
  type ApiRequestLike,
  type ApiResponseLike,
} from './_lib/http.js';
import { applyRateLimitHeaders, checkRateLimit } from './_lib/rateLimit.js';
import type { GameFirestoreLike } from './game.js';

export interface DailyApiDeps {
  verifyIdToken?: VerifyIdTokenFn;
  firestore?: GameFirestoreLike;
  generateDailyPassage?: typeof generatePassageWithGemini;
  now?: () => Date;
}

const MAX_PLAUSIBLE_WPM = 260;
const TIME_LIMIT_GRACE_MS = 5000;

function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function buildDailyDefinitionFromDoc(
  dateKey: string,
  doc: Record<string, unknown>,
  nowIso: string,
): DailyChallengeDefinition {
  const fallback = getDeterministicDailyFallback(dateKey);
  const passageText =
    typeof doc.passageText === 'string' && doc.passageText.length > 0
      ? doc.passageText
      : fallback.passageText;
  const wordCount =
    typeof doc.wordCount === 'number'
      ? doc.wordCount
      : passageText.split(/\s+/).filter(Boolean).length;
  const charCount =
    typeof doc.charCount === 'number' ? doc.charCount : passageText.length;

  return {
    dateKey,
    title: typeof doc.title === 'string' && doc.title.length > 0 ? doc.title : fallback.title,
    topic: typeof doc.topic === 'string' && doc.topic.length > 0 ? doc.topic : fallback.topic,
    difficulty: doc.difficulty === 'hard' ? 'hard' : fallback.difficulty,
    passageText,
    wordCount,
    charCount,
    passageHash:
      typeof doc.passageHash === 'string' && doc.passageHash.length > 0
        ? doc.passageHash
        : sha256Hex(passageText),
    minWpm: typeof doc.minWpm === 'number' ? doc.minWpm : fallback.minWpm,
    minAccuracy: typeof doc.minAccuracy === 'number' ? doc.minAccuracy : fallback.minAccuracy,
    timeLimitSec:
      typeof doc.timeLimitSec === 'number' ? doc.timeLimitSec : fallback.timeLimitSec,
    xpReward: typeof doc.xpReward === 'number' ? doc.xpReward : fallback.xpReward,
    passageSource: doc.passageSource === 'gemini_ai' ? 'gemini_ai' : 'curated',
    createdAt: typeof doc.createdAt === 'string' ? doc.createdAt : nowIso,
  };
}

function mapDailyCompletionDoc(
  id: string,
  data: Record<string, unknown>,
): DailyCompletionRecord {
  return {
    completionId: typeof data.completionId === 'string' ? data.completionId : id,
    uid: typeof data.uid === 'string' ? data.uid : '',
    dateKey: typeof data.dateKey === 'string' ? data.dateKey : '',
    sessionId: typeof data.sessionId === 'string' ? data.sessionId : '',
    wpm: typeof data.wpm === 'number' ? data.wpm : 0,
    accuracy: typeof data.accuracy === 'number' ? data.accuracy : 0,
    elapsedMs: typeof data.elapsedMs === 'number' ? data.elapsedMs : 0,
    xpEarned: typeof data.xpEarned === 'number' ? data.xpEarned : 0,
    streakCountAfter: typeof data.streakCountAfter === 'number' ? data.streakCountAfter : 0,
    completedAt: typeof data.completedAt === 'string' ? data.completedAt : '',
  };
}

async function resolveOrCreateDailyChallenge(
  dateKey: string,
  nowIso: string,
  db: GameFirestoreLike,
  deps: DailyApiDeps,
): Promise<DailyChallengeDefinition> {
  const dailyRef = db.collection('dailyChallenges').doc(dateKey);
  const existingSnap = await dailyRef.get();
  if (existingSnap.exists) {
    return buildDailyDefinitionFromDoc(dateKey, existingSnap.data() ?? {}, nowIso);
  }

  const fallback = getDeterministicDailyFallback(dateKey);
  let title = fallback.title;
  let topic = fallback.topic;
  let passageText = fallback.passageText;
  let passageSource: 'curated' | 'gemini_ai' = 'curated';

  if (deps.generateDailyPassage || Boolean(process.env.GEMINI_API_KEY?.trim())) {
    try {
      const generator = deps.generateDailyPassage ?? generatePassageWithGemini;
      const generated = await generator(
        {
          mode: 'ai_custom',
          customPrompt: `Global TypeRush Daily Challenge for ${dateKey}: engaging technical and precision prose.`,
          difficulty: fallback.difficulty === 'hard' ? 'advanced' : 'intermediate',
          length: 'medium',
          language: 'English',
          writingStyle: 'informative',
        },
        [],
      );
      const normalized = normalizePassageForTyping(generated.passageText);
      if (normalized.length >= 40) {
        title = generated.title || fallback.title;
        topic = generated.topic || fallback.topic;
        passageText = normalized;
        passageSource = 'gemini_ai';
      }
    } catch (err) {
      console.warn(
        `[api/daily] Gemini generation failed for daily ${dateKey}; using deterministic fallback:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  const wordCount = passageText.split(/\s+/).filter(Boolean).length;
  const candidateRecord: DailyChallengeDefinition = {
    dateKey,
    title,
    topic,
    difficulty: fallback.difficulty,
    passageText,
    wordCount,
    charCount: passageText.length,
    passageHash: sha256Hex(passageText),
    minWpm: fallback.minWpm,
    minAccuracy: fallback.minAccuracy,
    timeLimitSec: fallback.timeLimitSec,
    xpReward: fallback.xpReward,
    passageSource,
    createdAt: nowIso,
  };

  if (db.runTransaction) {
    return db.runTransaction<DailyChallengeDefinition>(async (tx) => {
      const txSnap = await tx.get(dailyRef);
      if (txSnap.exists) {
        return buildDailyDefinitionFromDoc(dateKey, txSnap.data() ?? {}, nowIso);
      }
      tx.set(dailyRef, candidateRecord as unknown as Record<string, unknown>);
      return candidateRecord;
    });
  }

  return candidateRecord;
}

async function handleGetToday(
  uid: string,
  res: ApiResponseLike,
  db: GameFirestoreLike,
  now: Date,
  deps: DailyApiDeps,
): Promise<void> {
  const dateKey = getUtcDateKey(now);
  const yesterdayKey = getYesterdayUtcDateKey(now);
  const nowIso = now.toISOString();

  const challenge = await resolveOrCreateDailyChallenge(dateKey, nowIso, db, deps);

  const progressRef = db.collection('userProgress').doc(uid);
  const completionRef = db.collection('dailyCompletions').doc(`${uid}_${dateKey}`);

  const [progressSnap, completionSnap, historySnap] = await Promise.all([
    progressRef.get(),
    completionRef.get(),
    db
      .collection('dailyCompletions')
      .where('uid', '==', uid)
      .orderBy('completedAt', 'desc')
      .limit(10)
      .get(),
  ]);

  if (!progressSnap.exists) {
    sendError(res, 404, 'PROGRESS_NOT_FOUND', 'Player progress not found.');
    return;
  }

  const progress = progressSnap.data() as unknown as PlayerProgress;
  const lastDate = progress.lastDailyCompletedDate ?? null;
  const streakActive = lastDate === dateKey || lastDate === yesterdayKey;
  const effectiveCurrentStreak = streakActive ? (progress.currentStreak ?? 0) : 0;

  const todayCompletion = completionSnap.exists
    ? mapDailyCompletionDoc(completionSnap.id, completionSnap.data() ?? {})
    : null;

  const recentHistory = historySnap.docs.map((doc) =>
    mapDailyCompletionDoc(doc.id, doc.data() ?? {}),
  );

  const payload: DailyChallengeTodayResponse = {
    serverNowIso: nowIso,
    nextResetIso: getNextUtcMidnightIso(now),
    challenge,
    completedToday: completionSnap.exists,
    todayCompletion,
    streak: {
      current: effectiveCurrentStreak,
      longest: progress.longestStreak ?? 0,
      lastCompletedDate: lastDate,
    },
    recentHistory,
  };

  sendSuccess(res, payload, 200);
}

interface DailySessionRecord {
  sessionId: string;
  uid: string;
  mode: string;
  dailyDate: string | null;
  passageText: string;
  status: string;
  startedAt: string;
  expiresAt: string;
}

async function handleCompleteDaily(
  uid: string,
  req: ApiRequestLike,
  res: ApiResponseLike,
  db: GameFirestoreLike,
  now: Date,
): Promise<void> {
  if (!db.runTransaction) {
    throw new Error('Firestore transaction support is required for /api/daily-challenges/complete.');
  }

  const parsed = CompleteGameSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Invalid completion payload.',
      parsed.error.flatten(),
    );
    return;
  }

  const input = parsed.data;
  const nowIso = now.toISOString();
  const sessionRef = db.collection('typingSessions').doc(input.sessionId);
  const progressRef = db.collection('userProgress').doc(uid);
  const leaderboardRef = db.collection('leaderboardEntries').doc(uid);

  type TxResult =
    | { kind: 'ERROR'; status: number; code: string; message: string }
    | { kind: 'OK'; payload: CompleteDailyResponse };

  const txResult = await db.runTransaction<TxResult>(async (tx) => {
    const [sessionSnap, progressSnap] = await Promise.all([
      tx.get(sessionRef),
      tx.get(progressRef),
    ]);

    if (!sessionSnap.exists) {
      return {
        kind: 'ERROR',
        status: 404,
        code: 'SESSION_NOT_FOUND',
        message: 'Daily typing session not found.',
      };
    }

    const session = sessionSnap.data() as unknown as DailySessionRecord;
    if (session.uid !== uid) {
      return {
        kind: 'ERROR',
        status: 403,
        code: 'FORBIDDEN_SESSION',
        message: 'You are not authorized to submit this daily session.',
      };
    }

    if (session.mode !== 'daily') {
      return {
        kind: 'ERROR',
        status: 400,
        code: 'INVALID_DAILY_SESSION',
        message: 'Provided session is not a daily challenge session.',
      };
    }

    if (session.status !== 'in_progress') {
      return {
        kind: 'ERROR',
        status: 409,
        code: 'SESSION_ALREADY_COMPLETED',
        message: 'This daily typing session has already been finalized.',
      };
    }

    if (session.expiresAt && now.getTime() > Date.parse(session.expiresAt)) {
      tx.set(sessionRef, { status: 'expired', completedAt: nowIso }, { merge: true });
      return {
        kind: 'ERROR',
        status: 410,
        code: 'SESSION_EXPIRED',
        message: 'This daily typing session expired before completion.',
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

    const dateKey = session.dailyDate || getUtcDateKey(now);
    const dailyRef = db.collection('dailyChallenges').doc(dateKey);
    const completionId = `${uid}_${dateKey}`;
    const completionRef = db.collection('dailyCompletions').doc(completionId);

    // Read dailyChallenge and completion BEFORE any tx.set writes
    const [dailySnap, existingCompletionSnap] = await Promise.all([
      tx.get(dailyRef),
      tx.get(completionRef),
    ]);

    if (existingCompletionSnap.exists) {
      return {
        kind: 'ERROR',
        status: 409,
        code: 'DAILY_ALREADY_CLAIMED',
        message: 'You have already claimed today\'s UTC daily challenge reward.',
      };
    }

    const dailyDef = dailySnap.exists
      ? buildDailyDefinitionFromDoc(dateKey, dailySnap.data() ?? {}, nowIso)
      : buildDailyDefinitionFromDoc(dateKey, {}, nowIso);

    const progress = progressSnap.data() as unknown as PlayerProgress;
    const startedMs = Date.parse(session.startedAt);
    const serverElapsedMs = Number.isFinite(startedMs)
      ? Math.max(0, now.getTime() - startedMs)
      : input.clientElapsedMs;

    const antiCheatFlags: string[] = [];
    if (session.passageText.length > 25 && serverElapsedMs < 1000) {
      antiCheatFlags.push('IMPLAUSIBLE_SERVER_DURATION');
    }
    if (input.clientElapsedMs > serverElapsedMs + 3000) {
      antiCheatFlags.push('CLIENT_ELAPSED_EXCEEDS_SERVER_WINDOW');
    }

    const clampedCorrectKeystrokes = Math.min(
      input.totalKeystrokes,
      input.typedText.length + input.correctedErrors,
    );

    const timeLimitMs = dailyDef.timeLimitSec * 1000;
    const serverTimedOut =
      input.timedOut || serverElapsedMs > timeLimitMs + TIME_LIMIT_GRACE_MS;

    const metrics = computeTypingMetrics({
      passage: session.passageText,
      typedText: input.typedText,
      elapsedMs: input.clientElapsedMs,
      totalKeystrokes: input.totalKeystrokes,
      correctKeystrokes: clampedCorrectKeystrokes,
      correctedErrors: input.correctedErrors,
      timeLimitMs,
    });

    if (metrics.netWpm > MAX_PLAUSIBLE_WPM) {
      antiCheatFlags.push('IMPLAUSIBLE_WPM');
    }

    const passEval = evaluatePassCriteria(
      metrics,
      {
        minWpm: dailyDef.minWpm,
        minAccuracy: dailyDef.minAccuracy,
        requireFullPassage: true,
      },
      serverTimedOut,
    );

    const antiCheatFlagged = antiCheatFlags.length > 0;
    const passed = passEval.passed && !antiCheatFlagged;
    const reasons = antiCheatFlagged
      ? ['Session flagged by server integrity checks.', ...passEval.reasons]
      : passEval.reasons;

    const yesterdayKey = getYesterdayUtcDateKey(now);
    const prevLastCompleted = progress.lastDailyCompletedDate ?? null;

    let nextCurrentStreak = progress.currentStreak ?? 0;
    let nextLongestStreak = progress.longestStreak ?? 0;
    let nextLastCompleted = prevLastCompleted;
    let baseXp = 0;
    let streakBonusXp = 0;

    if (passed) {
      if (prevLastCompleted === yesterdayKey) {
        nextCurrentStreak = (progress.currentStreak ?? 0) + 1;
      } else {
        nextCurrentStreak = 1;
      }
      nextLongestStreak = Math.max(nextLongestStreak, nextCurrentStreak);
      nextLastCompleted = dateKey;
      baseXp = dailyDef.xpReward;
      streakBonusXp = Math.min(250, nextCurrentStreak * 25);
    }

    const nextTotalSessions = progress.totalSessions + 1;
    const nextAvgWpm = roundToOneDecimal(
      (progress.avgWpm * progress.totalSessions + metrics.netWpm) / nextTotalSessions,
    );
    const nextAvgAccuracy = roundToOneDecimal(
      (progress.avgAccuracy * progress.totalSessions + metrics.accuracy) / nextTotalSessions,
    );

    const wordCount = session.passageText.split(/\s+/).filter(Boolean).length;
    const updatedHighAccCount =
      (progress.highAccuracySessionsCount ?? 0) + (passed && metrics.accuracy >= 98 ? 1 : 0);

    const candidateProgress: PlayerProgress = {
      ...progress,
      bestWpm: antiCheatFlagged ? progress.bestWpm : Math.max(progress.bestWpm, metrics.netWpm),
      avgWpm: nextAvgWpm,
      avgAccuracy: nextAvgAccuracy,
      totalSessions: nextTotalSessions,
      totalCharacters: progress.totalCharacters + metrics.typedChars,
      totalErrors: progress.totalErrors + metrics.totalErrors,
      totalPracticeTimeMs: progress.totalPracticeTimeMs + Math.round(metrics.elapsedMs),
      currentStreak: nextCurrentStreak,
      longestStreak: nextLongestStreak,
      lastDailyCompletedDate: nextLastCompleted,
      highAccuracySessionsCount: updatedHighAccCount,
      updatedAt: nowIso,
    };

    const candidateAchievements =
      passed && !antiCheatFlagged
        ? evaluateEligibleAchievements({
            mode: 'daily',
            levelNumber: null,
            passed,
            netWpm: metrics.netWpm,
            accuracy: metrics.accuracy,
            totalErrors: metrics.totalErrors,
            wordCount,
            updatedProgress: candidateProgress,
          })
        : [];

    // Read all candidate userAchievements BEFORE issuing any tx.set writes
    const unlockedDefs = await prepareAchievementUnlocks(tx, db, uid, candidateAchievements);
    const { newlyUnlocked, achievementBonusXp } = commitAchievementUnlocks(
      tx,
      db,
      uid,
      input.sessionId,
      unlockedDefs,
      nowIso,
    );

    const totalXpEarned = baseXp + streakBonusXp + achievementBonusXp;
    const updatedProgress: PlayerProgress = {
      ...candidateProgress,
      totalXp: progress.totalXp + totalXpEarned,
    };

    let completionRecord: DailyCompletionRecord | null = null;
    if (passed) {
      completionRecord = {
        completionId,
        uid,
        dateKey,
        sessionId: input.sessionId,
        wpm: metrics.netWpm,
        accuracy: metrics.accuracy,
        elapsedMs: Math.round(metrics.elapsedMs),
        xpEarned: totalXpEarned,
        streakCountAfter: nextCurrentStreak,
        completedAt: nowIso,
      };
      tx.set(completionRef, completionRecord as unknown as Record<string, unknown>);
    }

    const isDailyPersonalBest =
      passed && !antiCheatFlagged && metrics.netWpm > progress.bestWpm;
    const primaryAchievementCode = newlyUnlocked[0]?.achievementId ?? null;

    tx.set(
      sessionRef,
      {
        status: 'completed',
        completedAt: nowIso,
        clientElapsedMs: Math.round(metrics.elapsedMs),
        serverElapsedMs: Math.round(serverElapsedMs),
        netWpm: metrics.netWpm,
        rawWpm: metrics.rawWpm,
        accuracy: metrics.accuracy,
        correctChars: metrics.correctChars,
        incorrectChars: metrics.incorrectChars,
        correctedErrors: metrics.correctedErrors,
        totalErrors: metrics.totalErrors,
        totalChars: metrics.typedChars,
        passed,
        xpAwarded: totalXpEarned,
        category: dailyDef.topic,
        difficulty: dailyDef.difficulty,
        previousBestWpm: progress.bestWpm,
        isPersonalBest: isDailyPersonalBest,
        primaryAchievementCode,
        focusLossCount: input.focusLossCount,
        antiCheatFlags,
      },
      { merge: true },
    );

    tx.set(progressRef, updatedProgress as unknown as Record<string, unknown>);

    if (!antiCheatFlagged) {
      tx.set(
        leaderboardRef,
        {
          totalXp: updatedProgress.totalXp,
          completedLevelsCount: updatedProgress.completedLevelsCount,
          bestWpm: updatedProgress.bestWpm,
          currentStage: updatedProgress.currentStage,
          currentStreak: updatedProgress.currentStreak,
          longestStreak: updatedProgress.longestStreak,
          updatedAt: nowIso,
        },
        { merge: true },
      );
    }

    const profileMilestone = computeXpMilestone(updatedProgress.totalXp);

    return {
      kind: 'OK',
      payload: {
        sessionId: input.sessionId,
        dateKey,
        passed,
        reasons,
        metrics,
        xpEarned: totalXpEarned,
        streakBonusXp,
        achievementBonusXp,
        streakCountAfter: nextCurrentStreak,
        longestStreakAfter: nextLongestStreak,
        unlockedAchievements: newlyUnlocked,
        completion: completionRecord,
        updatedProgress,
        progress: {
          totalXp: updatedProgress.totalXp,
          profileLevel: profileMilestone.rankLevel,
          currentStreak: updatedProgress.currentStreak,
          longestStreak: updatedProgress.longestStreak,
          stats: {
            bestWpm: updatedProgress.bestWpm,
            avgWpm: updatedProgress.avgWpm,
            avgAccuracy: updatedProgress.avgAccuracy,
            totalSessions: updatedProgress.totalSessions,
            totalCharacters: updatedProgress.totalCharacters,
            totalPracticeTimeMs: updatedProgress.totalPracticeTimeMs,
          },
        },
      },
    };
  });

  if (txResult.kind === 'ERROR') {
    sendError(res, txResult.status, txResult.code, txResult.message);
    return;
  }

  sendSuccess(res, txResult.payload, 200);
}

export async function handleDailyRequest(
  req: ApiRequestLike,
  res: ApiResponseLike,
  deps: DailyApiDeps = {},
): Promise<void> {
  const pathname = getRequestPathname(req);

  const validPaths = new Set([
    '/api/daily-challenges/today',
    '/api/daily-challenges/complete',
  ]);
  if (!validPaths.has(pathname)) {
    sendError(res, 404, 'NOT_FOUND', `Unknown daily challenge endpoint: ${pathname}`);
    return;
  }

  if (pathname === '/api/daily-challenges/today' && req.method !== 'GET') {
    sendError(res, 405, 'METHOD_NOT_ALLOWED', `Only GET is allowed on ${pathname}.`);
    return;
  }

  if (pathname === '/api/daily-challenges/complete' && req.method !== 'POST') {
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
    const db = deps.firestore ?? (getAdminFirestore() as unknown as GameFirestoreLike);
    const now = deps.now?.() ?? new Date();

    const isWrite = pathname === '/api/daily-challenges/complete';
    const rateResult = checkRateLimit(
      `${isWrite ? 'daily_write' : 'daily_read'}:${authUser.uid}`,
      isWrite ? 15 : 40,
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

    if (pathname === '/api/daily-challenges/today') {
      await handleGetToday(authUser.uid, res, db, now, deps);
      return;
    }

    await handleCompleteDaily(authUser.uid, req, res, db, now);
  } catch (err) {
    console.error(`[api/daily] Unhandled error on ${pathname}:`, err);
    sendError(
      res,
      500,
      'DAILY_API_FAILED',
      'Unable to process daily challenge request.',
      undefined,
      true,
    );
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await handleDailyRequest(req, res);
}
