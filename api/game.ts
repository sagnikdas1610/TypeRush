import { createHash, randomUUID } from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { evaluateEligibleAchievements } from '../shared/constants/achievements.js';
import { getCuratedPassageForLevel } from '../shared/constants/curatedPassages.js';
import { getDeterministicDailyFallback } from '../shared/constants/dailyPassages.js';
import { getLevelDefinition, LEVEL_DEFINITIONS } from '../shared/constants/levels.js';
import {
  computeXpMilestone,
  getNextUtcMidnightIso,
  getStageForLevel,
  getUtcDateKey,
} from '../shared/constants/stages.js';
import {
  computeTypingMetrics,
  evaluatePassCriteria,
  normalizePassageForTyping,
  roundToOneDecimal,
} from '../shared/engine/calculations.js';
import { CompleteGameSchema, StartGameSchema } from '../shared/schemas/game.js';
import type {
  DashboardProgressData,
  RecentAchievementSummary,
  RecentSessionSummary,
  TypingSessionMode,
} from '../shared/types/dashboard.js';
import type {
  CompleteGameResponse,
  GameLevelsResponse,
  LevelWithProgress,
  PassageSource,
  StartGameResponse,
} from '../shared/types/game.js';
import type { LevelState, PlayerProgress } from '../shared/types/player.js';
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

export interface QueryDocSnapLike {
  id: string;
  exists: boolean;
  data(): Record<string, unknown> | undefined;
}

export interface QuerySnapshotLike {
  docs: QueryDocSnapLike[];
}

export interface QueryLike {
  where(field: string, op: string, value: unknown): QueryLike;
  orderBy(field: string, direction?: 'asc' | 'desc'): QueryLike;
  limit(n: number): QueryLike;
  get(): Promise<QuerySnapshotLike>;
}

export interface DocHandleLike {
  id: string;
  get(): Promise<QueryDocSnapLike>;
}

export interface CollectionHandleLike extends QueryLike {
  doc(id: string): DocHandleLike;
}

export interface GameTransactionLike {
  get(ref: DocHandleLike): Promise<QueryDocSnapLike>;
  set(ref: DocHandleLike, data: Record<string, unknown>, options?: { merge?: boolean }): unknown;
}

export interface GameFirestoreLike {
  collection(name: string): CollectionHandleLike;
  runTransaction?<T>(fn: (tx: GameTransactionLike) => Promise<T>): Promise<T>;
}

export interface GameApiDeps {
  verifyIdToken?: VerifyIdTokenFn;
  firestore?: GameFirestoreLike;
  generateBossPassage?: typeof generatePassageWithGemini;
  now?: () => Date;
}

const SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_PLAUSIBLE_WPM = 260;
const TIME_LIMIT_GRACE_MS = 5000;
const AI_MIN_ACCURACY = 85;
const AI_MIN_WPM = 15;

function isAiMode(mode: TypingSessionMode): boolean {
  return mode === 'ai_my_choice' || mode === 'ai_choice' || mode === 'ai_custom';
}

function toIsoString(value: unknown, fallbackIso: string): string {
  if (typeof value === 'string') return value;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return fallbackIso;
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function isLevelUnlocked(progress: PlayerProgress, levelNumber: number): boolean {
  if (levelNumber === 1) return true;
  if (levelNumber <= progress.currentLevel) return true;
  return progress.levelStates?.[String(levelNumber)]?.unlocked === true;
}

function buildLevelsWithProgress(progress: PlayerProgress): LevelWithProgress[] {
  return LEVEL_DEFINITIONS.map((def) => {
    const state = progress.levelStates?.[String(def.levelNumber)];
    return {
      ...def,
      unlocked: isLevelUnlocked(progress, def.levelNumber),
      completed: state?.completed === true,
      attempts: state?.attempts ?? 0,
      bestWpm: state?.bestWpm ?? 0,
      bestAccuracy: state?.bestAccuracy ?? 0,
    };
  });
}

async function handleGetProgress(
  uid: string,
  res: ApiResponseLike,
  db: GameFirestoreLike,
  now: Date,
): Promise<void> {
  const nowIso = now.toISOString();
  const todayUtc = getUtcDateKey(now);

  const [progressSnap, sessionsSnap, achievementsSnap, dailyCompletionSnap] = await Promise.all([
    db.collection('userProgress').doc(uid).get(),
    db
      .collection('typingSessions')
      .where('uid', '==', uid)
      .where('status', '==', 'completed')
      .orderBy('completedAt', 'desc')
      .limit(5)
      .get(),
    db
      .collection('userAchievements')
      .where('uid', '==', uid)
      .orderBy('unlockedAt', 'desc')
      .limit(4)
      .get(),
    db.collection('dailyCompletions').doc(`${uid}_${todayUtc}`).get(),
  ]);

  if (!progressSnap.exists) {
    sendError(
      res,
      404,
      'PROGRESS_NOT_FOUND',
      'Player progression record not found. Please sign in again.',
    );
    return;
  }

  const progress = progressSnap.data() as unknown as PlayerProgress;
  const stageInfo = getStageForLevel(progress.currentLevel);
  const xpMilestone = computeXpMilestone(progress.totalXp);

  const recentSessions: RecentSessionSummary[] = sessionsSnap.docs.map((doc) => {
    const data = doc.data() ?? {};
    return {
      sessionId: typeof data.sessionId === 'string' ? data.sessionId : doc.id,
      mode: (typeof data.mode === 'string' ? data.mode : 'campaign') as TypingSessionMode,
      levelNumber: typeof data.levelNumber === 'number' ? data.levelNumber : null,
      netWpm: typeof data.netWpm === 'number' ? data.netWpm : 0,
      rawWpm: typeof data.rawWpm === 'number' ? data.rawWpm : 0,
      accuracy: typeof data.accuracy === 'number' ? data.accuracy : 0,
      passed: Boolean(data.passed),
      xpAwarded: typeof data.xpAwarded === 'number' ? data.xpAwarded : 0,
      completedAt: toIsoString(data.completedAt, nowIso),
    };
  });

  const recentAchievements: RecentAchievementSummary[] = achievementsSnap.docs.map((doc) => {
    const data = doc.data() ?? {};
    return {
      achievementId: typeof data.achievementId === 'string' ? data.achievementId : doc.id,
      title:
        typeof data.title === 'string'
          ? data.title
          : typeof data.achievementId === 'string'
            ? data.achievementId
            : 'Achievement',
      xpAwarded: typeof data.xpAwarded === 'number' ? data.xpAwarded : 0,
      unlockedAt: toIsoString(data.unlockedAt, nowIso),
    };
  });

  const payload: DashboardProgressData = {
    progress,
    currentStageName: stageInfo.name,
    nextLevelNumber: Math.min(25, Math.max(1, progress.currentLevel)),
    xpMilestone,
    recentSessions,
    recentAchievements,
    dailyStatus: {
      dateKey: todayUtc,
      completedToday: dailyCompletionSnap.exists,
      currentStreak: progress.currentStreak,
      longestStreak: progress.longestStreak,
      nextResetUtcIso: getNextUtcMidnightIso(now),
    },
  };

  sendSuccess(res, payload, 200);
}

async function handleGetLevels(
  uid: string,
  res: ApiResponseLike,
  db: GameFirestoreLike,
): Promise<void> {
  const progressSnap = await db.collection('userProgress').doc(uid).get();
  if (!progressSnap.exists) {
    sendError(
      res,
      404,
      'PROGRESS_NOT_FOUND',
      'Player progression record not found. Please sign in again.',
    );
    return;
  }

  const progress = progressSnap.data() as unknown as PlayerProgress;
  const levels = buildLevelsWithProgress(progress);

  const payload: GameLevelsResponse = {
    currentLevel: progress.currentLevel,
    currentStage: progress.currentStage,
    completedLevelsCount: progress.completedLevelsCount,
    totalLevels: LEVEL_DEFINITIONS.length,
    levels,
  };

  sendSuccess(res, payload, 200);
}

async function handleStartGame(
  uid: string,
  req: ApiRequestLike,
  res: ApiResponseLike,
  db: GameFirestoreLike,
  now: Date,
  deps: GameApiDeps,
): Promise<void> {
  if (!db.runTransaction) {
    throw new Error('Firestore transaction support is required for /api/game/start.');
  }

  const parsed = StartGameSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(
      res,
      400,
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Invalid start game payload.',
      parsed.error.flatten(),
    );
    return;
  }

  const { mode, levelNumber, passageId } = parsed.data;
  const sessionId = `sess_${randomUUID()}`;
  const nowIso = now.toISOString();
  const expiresIso = new Date(now.getTime() + SESSION_TTL_MS).toISOString();
  const progressRef = db.collection('userProgress').doc(uid);
  const sessionRef = db.collection('typingSessions').doc(sessionId);

  if (isAiMode(mode)) {
    if (!passageId) {
      sendError(res, 400, 'PASSAGE_ID_REQUIRED', 'passageId is required to start an AI session.');
      return;
    }

    const passageRef = db.collection('passageHistory').doc(passageId);
    type AiStartOutcome =
      | { kind: 'NOT_FOUND_PROGRESS' }
      | { kind: 'NOT_FOUND_PASSAGE' }
      | { kind: 'FORBIDDEN_PASSAGE' }
      | { kind: 'OK'; title: string; passageText: string };

    const aiOutcome = await db.runTransaction<AiStartOutcome>(async (tx) => {
      const [progressSnap, passageSnap] = await Promise.all([
        tx.get(progressRef),
        tx.get(passageRef),
      ]);
      if (!progressSnap.exists) return { kind: 'NOT_FOUND_PROGRESS' };
      if (!passageSnap.exists) return { kind: 'NOT_FOUND_PASSAGE' };

      const passageDoc = passageSnap.data() ?? {};
      if (passageDoc.uid !== uid) return { kind: 'FORBIDDEN_PASSAGE' };

      const passageText = typeof passageDoc.passageText === 'string' ? passageDoc.passageText : '';
      const title = typeof passageDoc.title === 'string' ? passageDoc.title : 'AI Practice Passage';
      const category = typeof passageDoc.topic === 'string' ? passageDoc.topic : 'General';
      const difficulty = typeof passageDoc.difficulty === 'string' ? passageDoc.difficulty : 'intermediate';
      const passageHash =
        typeof passageDoc.passageHash === 'string'
          ? passageDoc.passageHash
          : sha256Hex(passageText);

      tx.set(sessionRef, {
        sessionId,
        uid,
        mode,
        levelNumber: null,
        dailyDate: null,
        passageId,
        category,
        difficulty,
        passageText,
        passageHash,
        passageSource: 'gemini_ai',
        status: 'in_progress',
        startedAt: nowIso,
        expiresAt: expiresIso,
        completedAt: null,
        passed: null,
        xpAwarded: 0,
        antiCheatFlags: [],
      });

      return { kind: 'OK', title, passageText };
    });

    if (aiOutcome.kind === 'NOT_FOUND_PROGRESS') {
      sendError(res, 404, 'PROGRESS_NOT_FOUND', 'Player progress not found.');
      return;
    }
    if (aiOutcome.kind === 'NOT_FOUND_PASSAGE') {
      sendError(res, 404, 'PASSAGE_NOT_FOUND', 'Generated AI passage was not found.');
      return;
    }
    if (aiOutcome.kind === 'FORBIDDEN_PASSAGE') {
      sendError(res, 403, 'FORBIDDEN_PASSAGE', 'You do not own this generated AI passage.');
      return;
    }

    const aiStartPayload: StartGameResponse = {
      sessionId,
      mode,
      levelNumber: null,
      title: aiOutcome.title,
      isBoss: false,
      stage: null,
      stageName: null,
      passageText: aiOutcome.passageText,
      passageSource: 'gemini_ai',
      requirements: {
        minWpm: AI_MIN_WPM,
        minAccuracy: AI_MIN_ACCURACY,
        timeLimitSec: null,
      },
      startedAtIso: nowIso,
    };

    sendSuccess(res, aiStartPayload, 201);
    return;
  }

  if (mode === 'daily') {
    const dailyDateKey = getUtcDateKey(now);
    const dailyRef = db.collection('dailyChallenges').doc(dailyDateKey);
    const completionRef = db.collection('dailyCompletions').doc(`${uid}_${dailyDateKey}`);
    const fallback = getDeterministicDailyFallback(dailyDateKey);

    type DailyStartOutcome =
      | { kind: 'NOT_FOUND_PROGRESS' }
      | { kind: 'ALREADY_COMPLETED' }
      | {
          kind: 'OK';
          title: string;
          passageText: string;
          passageSource: PassageSource;
          minWpm: number;
          minAccuracy: number;
          timeLimitSec: number;
        };

    const dailyOutcome = await db.runTransaction<DailyStartOutcome>(async (tx) => {
      const [progressSnap, dailySnap, completionSnap] = await Promise.all([
        tx.get(progressRef),
        tx.get(dailyRef),
        tx.get(completionRef),
      ]);

      if (!progressSnap.exists) {
        return { kind: 'NOT_FOUND_PROGRESS' };
      }
      if (completionSnap.exists) {
        return { kind: 'ALREADY_COMPLETED' };
      }

      let title = fallback.title;
      let passageText = fallback.passageText;
      let passageHash = sha256Hex(passageText);
      let passageSource: PassageSource = 'curated';
      let minWpm = fallback.minWpm;
      let minAccuracy = fallback.minAccuracy;
      let timeLimitSec = fallback.timeLimitSec;

      if (dailySnap.exists) {
        const doc = dailySnap.data() ?? {};
        title = typeof doc.title === 'string' && doc.title ? doc.title : title;
        passageText =
          typeof doc.passageText === 'string' && doc.passageText ? doc.passageText : passageText;
        passageHash =
          typeof doc.passageHash === 'string' && doc.passageHash
            ? doc.passageHash
            : sha256Hex(passageText);
        passageSource = doc.passageSource === 'gemini_ai' ? 'gemini_ai' : 'curated';
        minWpm = typeof doc.minWpm === 'number' ? doc.minWpm : minWpm;
        minAccuracy = typeof doc.minAccuracy === 'number' ? doc.minAccuracy : minAccuracy;
        timeLimitSec = typeof doc.timeLimitSec === 'number' ? doc.timeLimitSec : timeLimitSec;
      } else {
        const wordCount = passageText.split(/\s+/).filter(Boolean).length;
        tx.set(dailyRef, {
          dateKey: dailyDateKey,
          title,
          topic: fallback.topic,
          difficulty: fallback.difficulty,
          passageText,
          wordCount,
          charCount: passageText.length,
          passageHash,
          minWpm,
          minAccuracy,
          timeLimitSec,
          xpReward: fallback.xpReward,
          passageSource,
          createdAt: nowIso,
        });
      }

      tx.set(sessionRef, {
        sessionId,
        uid,
        mode: 'daily',
        levelNumber: null,
        dailyDate: dailyDateKey,
        passageId: null,
        category: fallback.topic,
        difficulty: fallback.difficulty,
        passageText,
        passageHash,
        passageSource,
        status: 'in_progress',
        startedAt: nowIso,
        expiresAt: expiresIso,
        completedAt: null,
        passed: null,
        xpAwarded: 0,
        antiCheatFlags: [],
      });

      return {
        kind: 'OK',
        title,
        passageText,
        passageSource,
        minWpm,
        minAccuracy,
        timeLimitSec,
      };
    });

    if (dailyOutcome.kind === 'NOT_FOUND_PROGRESS') {
      sendError(res, 404, 'PROGRESS_NOT_FOUND', 'Player progress not found.');
      return;
    }
    if (dailyOutcome.kind === 'ALREADY_COMPLETED') {
      sendError(
        res,
        409,
        'DAILY_ALREADY_COMPLETED',
        'You have already completed today\'s UTC daily challenge.',
      );
      return;
    }

    const dailyStartPayload: StartGameResponse = {
      sessionId,
      mode: 'daily',
      levelNumber: null,
      title: dailyOutcome.title,
      isBoss: false,
      stage: null,
      stageName: null,
      passageText: dailyOutcome.passageText,
      passageSource: dailyOutcome.passageSource,
      requirements: {
        minWpm: dailyOutcome.minWpm,
        minAccuracy: dailyOutcome.minAccuracy,
        timeLimitSec: dailyOutcome.timeLimitSec,
      },
      startedAtIso: nowIso,
    };

    sendSuccess(res, dailyStartPayload, 201);
    return;
  }

  if (mode !== 'campaign' && mode !== 'boss') {
    sendError(
      res,
      400,
      'UNSUPPORTED_MODE',
      `Unsupported game mode "${mode}".`,
    );
    return;
  }

  if (levelNumber === undefined) {
    sendError(res, 400, 'LEVEL_NUMBER_REQUIRED', 'levelNumber is required for campaign levels.');
    return;
  }

  const levelDef = getLevelDefinition(levelNumber);
  if (!levelDef) {
    sendError(res, 404, 'LEVEL_NOT_FOUND', `Level ${levelNumber} does not exist.`);
    return;
  }

  let passageText = getCuratedPassageForLevel(levelDef.levelNumber);
  let passageSource: PassageSource = 'curated';

  if (
    levelDef.isBoss &&
    (deps.generateBossPassage || Boolean(process.env.GEMINI_API_KEY?.trim()))
  ) {
    try {
      const bossGenerator = deps.generateBossPassage ?? generatePassageWithGemini;
      const generated = await bossGenerator(
        {
          mode: 'boss',
          levelNumber: levelDef.levelNumber,
          difficulty: levelDef.difficulty,
          length: 'long',
          language: 'English',
          writingStyle: 'technical',
        },
        [],
      );
      const normalized = normalizePassageForTyping(generated.passageText);
      if (normalized.length >= 40) {
        passageText = normalized;
        passageSource = 'gemini_ai';
      }
    } catch (err) {
      console.warn(
        `[api/game] Gemini boss passage generation failed for level ${levelDef.levelNumber}; using curated fallback:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  const passageHash = sha256Hex(passageText);
  const effectiveMode: TypingSessionMode = levelDef.isBoss ? 'boss' : 'campaign';

  const outcome = await db.runTransaction<'OK' | 'NOT_FOUND' | 'LOCKED'>(async (tx) => {
    const progressSnap = await tx.get(progressRef);
    if (!progressSnap.exists) {
      return 'NOT_FOUND';
    }

    const progress = progressSnap.data() as unknown as PlayerProgress;
    if (!isLevelUnlocked(progress, levelDef.levelNumber)) {
      return 'LOCKED';
    }

    tx.set(sessionRef, {
      sessionId,
      uid,
      mode: effectiveMode,
      levelNumber: levelDef.levelNumber,
      dailyDate: null,
      passageId: null,
      category: levelDef.stageName,
      difficulty: levelDef.difficulty,
      passageText,
      passageHash,
      passageSource,
      status: 'in_progress',
      startedAt: nowIso,
      expiresAt: expiresIso,
      completedAt: null,
      passed: null,
      xpAwarded: 0,
      antiCheatFlags: [],
    });

    return 'OK';
  });

  if (outcome === 'NOT_FOUND') {
    sendError(res, 404, 'PROGRESS_NOT_FOUND', 'Player progress not found.');
    return;
  }
  if (outcome === 'LOCKED') {
    sendError(
      res,
      403,
      'LEVEL_LOCKED',
      `Level ${levelDef.levelNumber} is locked. Pass the previous level first.`,
    );
    return;
  }

  const responsePayload: StartGameResponse = {
    sessionId,
    mode: effectiveMode,
    levelNumber: levelDef.levelNumber,
    title: levelDef.title,
    isBoss: levelDef.isBoss,
    stage: levelDef.stage,
    stageName: levelDef.stageName,
    passageText,
    passageSource,
    requirements: {
      minWpm: levelDef.minWpm,
      minAccuracy: levelDef.minAccuracy,
      timeLimitSec: levelDef.timeLimitSec,
    },
    startedAtIso: nowIso,
  };

  sendSuccess(res, responsePayload, 201);
}

interface SessionRecord {
  sessionId: string;
  uid: string;
  mode: TypingSessionMode;
  levelNumber: number | null;
  passageText: string;
  status: string;
  startedAt: string;
  expiresAt: string;
}

async function handleCompleteGame(
  uid: string,
  req: ApiRequestLike,
  res: ApiResponseLike,
  db: GameFirestoreLike,
  now: Date,
): Promise<void> {
  if (!db.runTransaction) {
    throw new Error('Firestore transaction support is required for /api/game/complete.');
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
    | { kind: 'OK'; payload: CompleteGameResponse };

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
        message: 'Typing session not found.',
      };
    }

    const session = sessionSnap.data() as unknown as SessionRecord;
    if (session.uid !== uid) {
      return {
        kind: 'ERROR',
        status: 403,
        code: 'FORBIDDEN_SESSION',
        message: 'You are not authorized to submit this session.',
      };
    }

    if (session.status !== 'in_progress') {
      return {
        kind: 'ERROR',
        status: 409,
        code: 'SESSION_ALREADY_COMPLETED',
        message: 'This typing session has already been finalized.',
      };
    }

    if (session.expiresAt && now.getTime() > Date.parse(session.expiresAt)) {
      tx.set(sessionRef, { status: 'expired', completedAt: nowIso }, { merge: true });
      return {
        kind: 'ERROR',
        status: 410,
        code: 'SESSION_EXPIRED',
        message: 'This typing session expired before completion.',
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

    const aiSession = isAiMode(session.mode);
    const levelDef =
      !aiSession && session.levelNumber !== null
        ? getLevelDefinition(session.levelNumber)
        : undefined;

    if (!aiSession && !levelDef) {
      return {
        kind: 'ERROR',
        status: 400,
        code: 'INVALID_SESSION_LEVEL',
        message: 'Session does not reference a valid campaign level.',
      };
    }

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

    const timeLimitMs =
      levelDef && levelDef.timeLimitSec !== null ? levelDef.timeLimitSec * 1000 : null;
    const serverTimedOut =
      input.timedOut ||
      (timeLimitMs !== null && serverElapsedMs > timeLimitMs + TIME_LIMIT_GRACE_MS);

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
        minWpm: levelDef ? levelDef.minWpm : AI_MIN_WPM,
        minAccuracy: levelDef ? levelDef.minAccuracy : AI_MIN_ACCURACY,
        requireFullPassage: true,
      },
      serverTimedOut,
    );

    const antiCheatFlagged = antiCheatFlags.length > 0;
    const passed = passEval.passed && !antiCheatFlagged;
    const failureReasons = antiCheatFlagged
      ? ['Session flagged by server integrity checks.', ...passEval.reasons]
      : passEval.reasons;

    let baseXp = 0;
    let stageBossBonusXp = 0;
    const isNewPersonalBest =
      passed &&
      !antiCheatFlagged &&
      progress.totalSessions >= 3 &&
      metrics.netWpm >= progress.bestWpm + 2;
    const personalBestBonusXp = isNewPersonalBest ? 50 : 0;

    const nextLevelStates: Record<string, LevelState> = { ...(progress.levelStates ?? {}) };
    let unlockedNextLevel = false;
    let nextLevelNumber: number | null = null;
    let nextHighestLevel = progress.currentLevel;

    if (levelDef) {
      const levelKey = String(levelDef.levelNumber);
      const prevLevelState: LevelState = nextLevelStates[levelKey] ?? {
        unlocked: true,
        completed: false,
        attempts: 0,
        bestWpm: 0,
        bestAccuracy: 0,
        firstCompletedAt: null,
        lastPlayedAt: null,
      };

      const isFirstClear = passed && !prevLevelState.completed;
      baseXp = passed ? (isFirstClear ? levelDef.firstClearXp : levelDef.replayXp) : 0;
      stageBossBonusXp = isFirstClear && levelDef.isBoss ? 250 * levelDef.stage : 0;

      nextLevelStates[levelKey] = {
        unlocked: true,
        completed: prevLevelState.completed || passed,
        attempts: prevLevelState.attempts + 1,
        bestWpm: passed
          ? Math.max(prevLevelState.bestWpm, metrics.netWpm)
          : prevLevelState.bestWpm,
        bestAccuracy: passed
          ? Math.max(prevLevelState.bestAccuracy, metrics.accuracy)
          : prevLevelState.bestAccuracy,
        firstCompletedAt:
          prevLevelState.firstCompletedAt ?? (passed ? nowIso : null),
        lastPlayedAt: nowIso,
      };

      if (passed && levelDef.levelNumber < 25) {
        const candidateNext = levelDef.levelNumber + 1;
        const nextKey = String(candidateNext);
        const existingNext = nextLevelStates[nextKey];
        if (!existingNext?.unlocked) {
          unlockedNextLevel = true;
        }
        nextLevelNumber = candidateNext;
        nextLevelStates[nextKey] = existingNext ?? {
          unlocked: true,
          completed: false,
          attempts: 0,
          bestWpm: 0,
          bestAccuracy: 0,
          firstCompletedAt: null,
          lastPlayedAt: null,
        };
        nextHighestLevel = Math.max(progress.currentLevel, candidateNext);
      }
    } else if (passed) {
      const wordCount = session.passageText.split(/\s+/).filter(Boolean).length;
      baseXp = 50 + Math.min(70, Math.round(wordCount / 2));
    }

    const nextTotalSessions = progress.totalSessions + 1;
    const nextAvgWpm = roundToOneDecimal(
      (progress.avgWpm * progress.totalSessions + metrics.netWpm) / nextTotalSessions,
    );
    const nextAvgAccuracy = roundToOneDecimal(
      (progress.avgAccuracy * progress.totalSessions + metrics.accuracy) / nextTotalSessions,
    );

    const completedLevelsCount = Object.values(nextLevelStates).filter((s) => s.completed).length;
    const wordCount = session.passageText.split(/\s+/).filter(Boolean).length;

    const updatedAiCount =
      (progress.aiSessionsCompleted ?? 0) + (passed && aiSession ? 1 : 0);
    const updatedCustomAiCount =
      (progress.customAiSessionsCompleted ?? 0) +
      (passed && session.mode === 'ai_custom' ? 1 : 0);
    const updatedHighAccCount =
      (progress.highAccuracySessionsCount ?? 0) +
      (passed && metrics.accuracy >= 98 ? 1 : 0);

    const candidateProgress: PlayerProgress = {
      ...progress,
      totalXp: progress.totalXp,
      currentLevel: nextHighestLevel,
      currentStage: getStageForLevel(nextHighestLevel).stage,
      completedLevelsCount,
      bestWpm: antiCheatFlagged ? progress.bestWpm : Math.max(progress.bestWpm, metrics.netWpm),
      avgWpm: nextAvgWpm,
      avgAccuracy: nextAvgAccuracy,
      totalSessions: nextTotalSessions,
      totalCharacters: progress.totalCharacters + metrics.typedChars,
      totalErrors: progress.totalErrors + metrics.totalErrors,
      totalPracticeTimeMs: progress.totalPracticeTimeMs + Math.round(metrics.elapsedMs),
      aiSessionsCompleted: updatedAiCount,
      customAiSessionsCompleted: updatedCustomAiCount,
      highAccuracySessionsCount: updatedHighAccCount,
      levelStates: nextLevelStates,
      updatedAt: nowIso,
    };

    const candidateAchievements =
      passed && !antiCheatFlagged
        ? evaluateEligibleAchievements({
            mode: session.mode,
            levelNumber: session.levelNumber,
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

    const totalXpAwarded =
      baseXp + stageBossBonusXp + personalBestBonusXp + achievementBonusXp;

    const updatedProgress: PlayerProgress = {
      ...candidateProgress,
      totalXp: progress.totalXp + totalXpAwarded,
    };

    const xpBreakdown = {
      baseXp,
      stageBossBonusXp,
      personalBestBonusXp,
      achievementBonusXp,
    };

    const isOverallPersonalBest =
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
        xpAwarded: totalXpAwarded,
        xpBreakdown,
        previousBestWpm: progress.bestWpm,
        isPersonalBest: isOverallPersonalBest,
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
          updatedAt: nowIso,
        },
        { merge: true },
      );
    }

    return {
      kind: 'OK',
      payload: {
        sessionId: input.sessionId,
        passed,
        failureReasons,
        antiCheatFlagged,
        metrics,
        xpBreakdown,
        totalXpAwarded,
        unlockedNextLevel,
        nextLevelNumber,
        isNewPersonalBest,
        newlyUnlockedAchievements: newlyUnlocked,
        updatedProgress,
      },
    };
  });

  if (txResult.kind === 'ERROR') {
    sendError(res, txResult.status, txResult.code, txResult.message);
    return;
  }

  sendSuccess(res, txResult.payload, 200);
}

export async function handleGameRequest(
  req: ApiRequestLike,
  res: ApiResponseLike,
  deps: GameApiDeps = {},
): Promise<void> {
  const pathname = getRequestPathname(req);

  const validPaths = new Set([
    '/api/game/progress',
    '/api/game/levels',
    '/api/game/start',
    '/api/game/complete',
  ]);
  if (!validPaths.has(pathname)) {
    sendError(res, 404, 'NOT_FOUND', `Unknown game endpoint: ${pathname}`);
    return;
  }

  if ((pathname === '/api/game/progress' || pathname === '/api/game/levels') && req.method !== 'GET') {
    sendError(res, 405, 'METHOD_NOT_ALLOWED', `Only GET is allowed on ${pathname}.`);
    return;
  }
  if ((pathname === '/api/game/start' || pathname === '/api/game/complete') && req.method !== 'POST') {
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

    const isWrite = pathname === '/api/game/start' || pathname === '/api/game/complete';
    const rateResult = checkRateLimit(
      `${isWrite ? 'game_write' : 'game_read'}:${authUser.uid}`,
      isWrite ? 30 : 60,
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

    if (pathname === '/api/game/progress') {
      await handleGetProgress(authUser.uid, res, db, now);
      return;
    }
    if (pathname === '/api/game/levels') {
      await handleGetLevels(authUser.uid, res, db);
      return;
    }
    if (pathname === '/api/game/start') {
      await handleStartGame(authUser.uid, req, res, db, now, deps);
      return;
    }
    if (pathname === '/api/game/complete') {
      await handleCompleteGame(authUser.uid, req, res, db, now);
    }
  } catch (err) {
    console.error(`[api/game] Unhandled error on ${pathname}:`, err);
    sendError(
      res,
      500,
      'GAME_API_FAILED',
      'Unable to process game request.',
      undefined,
      true,
    );
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  await handleGameRequest(req, res);
}
