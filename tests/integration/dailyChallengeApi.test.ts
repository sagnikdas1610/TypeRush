import { describe, expect, it, vi } from 'vitest';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { handleDailyRequest } from '../../api/daily';
import {
  handleGameRequest,
  type CollectionHandleLike,
  type DocHandleLike,
  type GameFirestoreLike,
  type GameTransactionLike,
  type QueryDocSnapLike,
  type QueryLike,
} from '../../api/game';
import type { ApiRequestLike, ApiResponseLike } from '../../api/_lib/http';

function createMemoryGameDb(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const store = new Map<string, Record<string, unknown>>(
    Object.entries(initialDocs).map(([k, v]) => [k, structuredClone(v)]),
  );

  const makeQuery = (
    collectionName: string,
    filters: Array<{ field: string; value: unknown }> = [],
    sortField: string | null = null,
    sortDir: 'asc' | 'desc' = 'desc',
    limitNum: number | null = null,
  ): QueryLike => ({
    where(field, _op, value) {
      return makeQuery(collectionName, [...filters, { field, value }], sortField, sortDir, limitNum);
    },
    orderBy(field, direction = 'desc') {
      return makeQuery(collectionName, filters, field, direction, limitNum);
    },
    limit(n) {
      return makeQuery(collectionName, filters, sortField, sortDir, n);
    },
    async get() {
      let docs: QueryDocSnapLike[] = [];
      for (const [key, val] of store.entries()) {
        if (
          key.startsWith(`${collectionName}/`) &&
          filters.every((f) => val[f.field] === f.value)
        ) {
          docs.push({
            id: key.slice(collectionName.length + 1),
            exists: true,
            data: () => structuredClone(val),
          });
        }
      }
      if (sortField) {
        docs = docs.sort((a, b) => {
          const av = String((a.data()?.[sortField] ?? '') as string);
          const bv = String((b.data()?.[sortField] ?? '') as string);
          return sortDir === 'desc' ? bv.localeCompare(av) : av.localeCompare(bv);
        });
      }
      if (limitNum !== null) {
        docs = docs.slice(0, limitNum);
      }
      return { docs };
    },
  });

  const firestore: GameFirestoreLike = {
    collection(name: string): CollectionHandleLike {
      return {
        ...makeQuery(name),
        doc(id: string): DocHandleLike {
          const path = `${name}/${id}`;
          return {
            id: path,
            async get() {
              const data = store.get(path);
              return {
                id,
                exists: data !== undefined,
                data: () => (data ? structuredClone(data) : undefined),
              };
            },
          };
        },
      };
    },
    async runTransaction<T>(fn: (tx: GameTransactionLike) => Promise<T>): Promise<T> {
      const staged = new Map<string, Record<string, unknown>>();
      const tx: GameTransactionLike = {
        async get(ref) {
          const data = staged.get(ref.id) ?? store.get(ref.id);
          return {
            id: ref.id.split('/').pop() ?? ref.id,
            exists: data !== undefined,
            data: () => (data ? structuredClone(data) : undefined),
          };
        },
        set(ref, data, options) {
          const prev = staged.get(ref.id) ?? store.get(ref.id) ?? {};
          const next = options?.merge
            ? { ...prev, ...structuredClone(data) }
            : structuredClone(data);
          staged.set(ref.id, next);
        },
      };
      const result = await fn(tx);
      for (const [k, v] of staged.entries()) {
        store.set(k, v);
      }
      return result;
    },
  };

  return { store, firestore };
}

function createMockRes() {
  let statusCode = 200;
  let body: unknown = null;
  const headers: Record<string, string | number> = {};

  const res: ApiResponseLike = {
    setHeader(name, value) {
      headers[name] = value;
    },
    status(code) {
      statusCode = code;
      return res;
    },
    json(payload) {
      body = payload;
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body as Record<string, unknown>,
    headers,
  };
}

function makeProgress(
  uid: string,
  overrides: Partial<Record<string, unknown>> = {},
): Record<string, unknown> {
  return {
    uid,
    totalXp: 500,
    currentLevel: 5,
    currentStage: 1,
    completedLevelsCount: 4,
    bestWpm: 65,
    avgWpm: 58,
    avgAccuracy: 96,
    totalSessions: 4,
    totalCharacters: 900,
    totalErrors: 12,
    totalPracticeTimeMs: 90000,
    currentStreak: 0,
    longestStreak: 0,
    lastDailyCompletedDate: null,
    highAccuracySessionsCount: 1,
    aiSessionsCompleted: 0,
    customAiSessionsCompleted: 0,
    receiptsGeneratedCount: 0,
    levelStates: {
      '5': {
        unlocked: true,
        completed: false,
        attempts: 0,
        bestWpm: 0,
        bestAccuracy: 0,
        firstCompletedAt: null,
        lastPlayedAt: null,
      },
    },
    updatedAt: '2026-12-06T12:00:00.000Z',
    ...overrides,
  };
}

describe('Daily Challenges & Boss Generation API Integration', () => {
  const verifyIdToken = (uid: string) =>
    vi.fn(async () => ({ uid, email: `${uid}@example.com` }) as unknown as DecodedIdToken);

  it('rejects unauthenticated requests on daily endpoints with 401', async () => {
    const { firestore } = createMemoryGameDb();
    const resWrap = createMockRes();
    const req: ApiRequestLike = {
      method: 'GET',
      url: '/api/daily-challenges/today',
      headers: {},
    };

    await handleDailyRequest(req, resWrap.res, { firestore });
    expect(resWrap.getStatus()).toBe(401);
    expect((resWrap.getBody().error as { code: string }).code).toBe('MISSING_AUTH_TOKEN');
  });

  it('shares the same deterministic daily passage across players and updates on pass', async () => {
    const fixedNow = new Date('2026-12-07T10:00:00.000Z');
    const { store, firestore } = createMemoryGameDb({
      'userProgress/uid-a': makeProgress('uid-a'),
      'userProgress/uid-b': makeProgress('uid-b'),
    });

    const resA = createMockRes();
    await handleDailyRequest(
      {
        method: 'GET',
        url: '/api/daily-challenges/today',
        headers: { authorization: 'Bearer tok-a' },
      },
      resA.res,
      { firestore, verifyIdToken: verifyIdToken('uid-a'), now: () => fixedNow },
    );
    expect(resA.getStatus()).toBe(200);
    const dataA = resA.getBody().data as {
      challenge: { dateKey: string; passageText: string; passageHash: string };
      nextResetIso: string;
    };
    expect(dataA.challenge.dateKey).toBe('2026-12-07');
    expect(dataA.nextResetIso).toBe('2026-12-08T00:00:00.000Z');
    expect(store.has('dailyChallenges/2026-12-07')).toBe(true);

    const resB = createMockRes();
    await handleDailyRequest(
      {
        method: 'GET',
        url: '/api/daily-challenges/today',
        headers: { authorization: 'Bearer tok-b' },
      },
      resB.res,
      { firestore, verifyIdToken: verifyIdToken('uid-b'), now: () => fixedNow },
    );
    expect(resB.getStatus()).toBe(200);
    const dataB = resB.getBody().data as {
      challenge: { dateKey: string; passageText: string; passageHash: string };
    };
    expect(dataB.challenge.passageText).toBe(dataA.challenge.passageText);
    expect(dataB.challenge.passageHash).toBe(dataA.challenge.passageHash);
  });

  it('allows retry after failed daily attempt, increments streak on consecutive UTC day, and blocks duplicate claim', async () => {
    const tStart = new Date('2026-12-07T10:00:00.000Z');
    const tCompleteFail = new Date('2026-12-07T10:00:45.000Z');
    const tStartRetry = new Date('2026-12-07T10:01:00.000Z');
    const tCompletePass = new Date('2026-12-07T10:01:35.000Z');

    const { store, firestore } = createMemoryGameDb({
      'userProgress/uid-streak': makeProgress('uid-streak', {
        currentStreak: 2,
        longestStreak: 2,
        lastDailyCompletedDate: '2026-12-06',
      }),
    });

    // 1. Start first daily session
    const start1 = createMockRes();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer tok' },
        body: { mode: 'daily' },
      },
      start1.res,
      { firestore, verifyIdToken: verifyIdToken('uid-streak'), now: () => tStart },
    );
    expect(start1.getStatus()).toBe(201);
    const s1 = start1.getBody().data as { sessionId: string; passageText: string; mode: string };
    expect(s1.mode).toBe('daily');

    // 2. Submit failing attempt (incomplete passage)
    const failRes = createMockRes();
    await handleDailyRequest(
      {
        method: 'POST',
        url: '/api/daily-challenges/complete',
        headers: { authorization: 'Bearer tok' },
        body: {
          sessionId: s1.sessionId,
          typedText: s1.passageText.slice(0, 20),
          clientElapsedMs: 40000,
          totalKeystrokes: 20,
          correctKeystrokes: 20,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      failRes.res,
      { firestore, verifyIdToken: verifyIdToken('uid-streak'), now: () => tCompleteFail },
    );
    expect(failRes.getStatus()).toBe(200);
    const failData = failRes.getBody().data as { passed: boolean; xpEarned: number };
    expect(failData.passed).toBe(false);
    expect(failData.xpEarned).toBe(0);
    expect(store.has('dailyCompletions/uid-streak_2026-12-07')).toBe(false);

    // 3. Start two concurrent sessions before completion so we can also test 409 DAILY_ALREADY_CLAIMED
    const start2 = createMockRes();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer tok' },
        body: { mode: 'daily' },
      },
      start2.res,
      { firestore, verifyIdToken: verifyIdToken('uid-streak'), now: () => tStartRetry },
    );
    expect(start2.getStatus()).toBe(201);
    const s2 = start2.getBody().data as { sessionId: string; passageText: string };

    const startExtra = createMockRes();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer tok' },
        body: { mode: 'daily' },
      },
      startExtra.res,
      { firestore, verifyIdToken: verifyIdToken('uid-streak'), now: () => tStartRetry },
    );
    expect(startExtra.getStatus()).toBe(201);
    const sExtra = startExtra.getBody().data as { sessionId: string; passageText: string };

    // 4. Complete retry run with passing metrics (30s for ~37 words -> ~74 WPM, 100% accuracy)
    const passRes = createMockRes();
    await handleDailyRequest(
      {
        method: 'POST',
        url: '/api/daily-challenges/complete',
        headers: { authorization: 'Bearer tok' },
        body: {
          sessionId: s2.sessionId,
          typedText: s2.passageText,
          clientElapsedMs: 30000,
          totalKeystrokes: s2.passageText.length,
          correctKeystrokes: s2.passageText.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      passRes.res,
      { firestore, verifyIdToken: verifyIdToken('uid-streak'), now: () => tCompletePass },
    );
    expect(passRes.getStatus()).toBe(200);
    const passData = passRes.getBody().data as {
      passed: boolean;
      streakCountAfter: number;
      longestStreakAfter: number;
      streakBonusXp: number;
      xpEarned: number;
      unlockedAchievements: Array<{ achievementId: string }>;
    };
    expect(passData.passed).toBe(true);
    expect(passData.streakCountAfter).toBe(3);
    expect(passData.longestStreakAfter).toBe(3);
    expect(passData.streakBonusXp).toBe(75);
    const unlockedIds = passData.unlockedAchievements.map((a) => a.achievementId);
    expect(unlockedIds).toContain('daily_first');
    expect(unlockedIds).toContain('streak_3');
    expect(store.has('dailyCompletions/uid-streak_2026-12-07')).toBe(true);

    // 5. Attempting to start daily again returns 409 DAILY_ALREADY_COMPLETED
    const startAfterPass = createMockRes();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer tok' },
        body: { mode: 'daily' },
      },
      startAfterPass.res,
      { firestore, verifyIdToken: verifyIdToken('uid-streak'), now: () => tCompletePass },
    );
    expect(startAfterPass.getStatus()).toBe(409);
    expect((startAfterPass.getBody().error as { code: string }).code).toBe(
      'DAILY_ALREADY_COMPLETED',
    );

    // 6. Attempting to claim extra in-progress daily session returns 409 DAILY_ALREADY_CLAIMED
    const duplicateClaim = createMockRes();
    await handleDailyRequest(
      {
        method: 'POST',
        url: '/api/daily-challenges/complete',
        headers: { authorization: 'Bearer tok' },
        body: {
          sessionId: sExtra.sessionId,
          typedText: sExtra.passageText,
          clientElapsedMs: 30000,
          totalKeystrokes: sExtra.passageText.length,
          correctKeystrokes: sExtra.passageText.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      duplicateClaim.res,
      { firestore, verifyIdToken: verifyIdToken('uid-streak'), now: () => tCompletePass },
    );
    expect(duplicateClaim.getStatus()).toBe(409);
    expect((duplicateClaim.getBody().error as { code: string }).code).toBe('DAILY_ALREADY_CLAIMED');
  });

  it('resets streak to 1 after a skipped UTC day', async () => {
    const tStart = new Date('2026-12-07T08:00:00.000Z');
    const tEnd = new Date('2026-12-07T08:00:32.000Z');
    const { firestore } = createMemoryGameDb({
      'userProgress/uid-gap': makeProgress('uid-gap', {
        currentStreak: 5,
        longestStreak: 5,
        lastDailyCompletedDate: '2026-12-04',
      }),
    });

    const startRes = createMockRes();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer tok' },
        body: { mode: 'daily' },
      },
      startRes.res,
      { firestore, verifyIdToken: verifyIdToken('uid-gap'), now: () => tStart },
    );
    const { sessionId, passageText } = startRes.getBody().data as {
      sessionId: string;
      passageText: string;
    };

    const completeRes = createMockRes();
    await handleDailyRequest(
      {
        method: 'POST',
        url: '/api/daily-challenges/complete',
        headers: { authorization: 'Bearer tok' },
        body: {
          sessionId,
          typedText: passageText,
          clientElapsedMs: 28000,
          totalKeystrokes: passageText.length,
          correctKeystrokes: passageText.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      completeRes.res,
      { firestore, verifyIdToken: verifyIdToken('uid-gap'), now: () => tEnd },
    );

    const data = completeRes.getBody().data as {
      passed: boolean;
      streakCountAfter: number;
      longestStreakAfter: number;
    };
    expect(data.passed).toBe(true);
    expect(data.streakCountAfter).toBe(1);
    expect(data.longestStreakAfter).toBe(5);
  });

  it('supports optional Gemini boss passage generation and falls back to curated when generator throws', async () => {
    const now = new Date('2026-12-07T12:00:00.000Z');
    const { firestore } = createMemoryGameDb({
      'userProgress/uid-boss': makeProgress('uid-boss'),
    });

    const aiRes = createMockRes();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer tok' },
        body: { mode: 'campaign', levelNumber: 5 },
      },
      aiRes.res,
      {
        firestore,
        verifyIdToken: verifyIdToken('uid-boss'),
        now: () => now,
        generateBossPassage: vi.fn(async () => ({
          title: 'Stage 1 Guardian',
          topic: 'Boss Trials',
          writingStyle: 'technical' as const,
          language: 'English',
          passageText:
            'Precision typing demands calm focus across alternating consonant clusters and steady breathing under timed boss pressure.',
          wordCount: 16,
          modelUsed: 'gemini-test',
        })),
      },
    );
    expect(aiRes.getStatus()).toBe(201);
    const aiData = aiRes.getBody().data as {
      mode: string;
      isBoss: boolean;
      passageSource: string;
    };
    expect(aiData.mode).toBe('boss');
    expect(aiData.isBoss).toBe(true);
    expect(aiData.passageSource).toBe('gemini_ai');

    const fallbackRes = createMockRes();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer tok' },
        body: { mode: 'campaign', levelNumber: 5 },
      },
      fallbackRes.res,
      {
        firestore,
        verifyIdToken: verifyIdToken('uid-boss'),
        now: () => now,
        generateBossPassage: vi.fn(async () => {
          throw new Error('Gemini unavailable');
        }),
      },
    );
    expect(fallbackRes.getStatus()).toBe(201);
    const fbData = fallbackRes.getBody().data as {
      mode: string;
      isBoss: boolean;
      passageSource: string;
      passageText: string;
    };
    expect(fbData.mode).toBe('boss');
    expect(fbData.isBoss).toBe(true);
    expect(fbData.passageSource).toBe('curated');
    expect(fbData.passageText.length).toBeGreaterThan(50);
  });
});
