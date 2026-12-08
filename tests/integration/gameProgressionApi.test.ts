import { describe, expect, it, vi } from 'vitest';
import type { DecodedIdToken } from 'firebase-admin/auth';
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

function createStatefulGameFirestore(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const store = new Map<string, Record<string, unknown>>(
    Object.entries(initialDocs).map(([k, v]) => [k, structuredClone(v)]),
  );

  const makeDocHandle = (path: string): DocHandleLike => ({
    id: path,
    async get(): Promise<QueryDocSnapLike> {
      const data = store.get(path);
      return {
        id: path.split('/').pop() ?? path,
        exists: data !== undefined,
        data: () => (data ? structuredClone(data) : undefined),
      };
    },
  });

  const makeQuery = (collectionName: string): QueryLike => ({
    where() {
      return this;
    },
    orderBy() {
      return this;
    },
    limit() {
      return this;
    },
    async get() {
      const docs: QueryDocSnapLike[] = [];
      for (const [k, v] of store.entries()) {
        if (k.startsWith(`${collectionName}/`)) {
          docs.push({
            id: k.slice(collectionName.length + 1),
            exists: true,
            data: () => structuredClone(v),
          });
        }
      }
      return { docs };
    },
  });

  const firestore: GameFirestoreLike = {
    collection(name: string): CollectionHandleLike {
      return {
        ...makeQuery(name),
        doc(id: string) {
          return makeDocHandle(`${name}/${id}`);
        },
      };
    },
    async runTransaction<T>(fn: (tx: GameTransactionLike) => Promise<T>): Promise<T> {
      const staged = new Map<string, Record<string, unknown>>();
      const tx: GameTransactionLike = {
        async get(ref: DocHandleLike): Promise<QueryDocSnapLike> {
          const data = staged.get(ref.id) ?? store.get(ref.id);
          return {
            id: ref.id.split('/').pop() ?? ref.id,
            exists: data !== undefined,
            data: () => (data ? structuredClone(data) : undefined),
          };
        },
        set(ref: DocHandleLike, data: Record<string, unknown>, options?: { merge?: boolean }) {
          const prev = staged.get(ref.id) ?? store.get(ref.id) ?? {};
          const next = options?.merge ? { ...prev, ...structuredClone(data) } : structuredClone(data);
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

  return { firestore, store };
}

function createMockResponse() {
  let statusCode = 200;
  let body: unknown = null;

  const res: ApiResponseLike = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return payload;
    },
  };

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body as { ok: boolean; data?: Record<string, unknown>; error?: { code: string } },
  };
}

function createInitialProgressDoc(uid: string) {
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
    levelStates: {
      '1': {
        unlocked: true,
        completed: false,
        attempts: 0,
        bestWpm: 0,
        bestAccuracy: 0,
        firstCompletedAt: null,
        lastPlayedAt: null,
      },
    },
    updatedAt: '2026-12-07T00:00:00.000Z',
  };
}

const verifyToken = vi.fn().mockResolvedValue({
  uid: 'uid-prog-1',
  email: 'prog@example.com',
  name: 'Prog Player',
  picture: null,
} as unknown as DecodedIdToken);

describe('Phase 07 25-Level Progression APIs', () => {
  it('returns all 25 levels with only Level 1 unlocked for a new player', async () => {
    const { firestore } = createStatefulGameFirestore({
      'userProgress/uid-prog-1': createInitialProgressDoc('uid-prog-1'),
    });

    const req: ApiRequestLike = {
      method: 'GET',
      url: '/api/game/levels',
      headers: { authorization: 'Bearer valid' },
    };
    const mockRes = createMockResponse();

    await handleGameRequest(req, mockRes.res, { verifyIdToken: verifyToken, firestore });

    expect(mockRes.getStatus()).toBe(200);
    const levels = (mockRes.getBody().data?.levels ?? []) as Array<{
      levelNumber: number;
      unlocked: boolean;
      completed: boolean;
    }>;
    expect(levels).toHaveLength(25);
    expect(levels[0]?.unlocked).toBe(true);
    expect(levels[1]?.unlocked).toBe(false);
    expect(levels[24]?.unlocked).toBe(false);
  });

  it('rejects starting locked Level 2 with 403 LEVEL_LOCKED', async () => {
    const { firestore } = createStatefulGameFirestore({
      'userProgress/uid-prog-1': createInitialProgressDoc('uid-prog-1'),
    });

    const req: ApiRequestLike = {
      method: 'POST',
      url: '/api/game/start',
      headers: { authorization: 'Bearer valid' },
      body: { mode: 'campaign', levelNumber: 2 },
    };
    const mockRes = createMockResponse();

    await handleGameRequest(req, mockRes.res, { verifyIdToken: verifyToken, firestore });

    expect(mockRes.getStatus()).toBe(403);
    expect(mockRes.getBody().error?.code).toBe('LEVEL_LOCKED');
  });

  it('keeps Level 2 locked and grants 0 XP on failed Level 1 attempt', async () => {
    const { firestore, store } = createStatefulGameFirestore({
      'userProgress/uid-prog-1': createInitialProgressDoc('uid-prog-1'),
      'leaderboardEntries/uid-prog-1': { uid: 'uid-prog-1', totalXp: 0, completedLevelsCount: 0, bestWpm: 0, currentStage: 1 },
    });

    // Start Level 1
    const startRes = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer valid' },
        body: { mode: 'campaign', levelNumber: 1 },
      },
      startRes.res,
      {
        verifyIdToken: verifyToken,
        firestore,
        now: () => new Date('2026-12-07T10:00:00.000Z'),
      },
    );

    expect(startRes.getStatus()).toBe(201);
    const sessionId = String(startRes.getBody().data?.sessionId);
    const passageText = String(startRes.getBody().data?.passageText);

    // Complete too slowly (e.g., 10 WPM < 18 WPM min)
    const completeRes = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/complete',
        headers: { authorization: 'Bearer valid' },
        body: {
          sessionId,
          typedText: passageText,
          clientElapsedMs: 180000,
          totalKeystrokes: passageText.length,
          correctKeystrokes: passageText.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      completeRes.res,
      {
        verifyIdToken: verifyToken,
        firestore,
        now: () => new Date('2026-12-07T10:03:00.000Z'),
      },
    );

    expect(completeRes.getStatus()).toBe(200);
    expect(completeRes.getBody().data).toMatchObject({
      passed: false,
      totalXpAwarded: 0,
      unlockedNextLevel: false,
    });
    const progress = store.get('userProgress/uid-prog-1') as { currentLevel: number; totalXp: number };
    expect(progress.currentLevel).toBe(1);
    expect(progress.totalXp).toBe(0);
  });

  it('unlocks Level 2, awards firstClearXp, prevents double submit, and grants replayXp on subsequent pass', async () => {
    const { firestore, store } = createStatefulGameFirestore({
      'userProgress/uid-prog-1': createInitialProgressDoc('uid-prog-1'),
      'leaderboardEntries/uid-prog-1': { uid: 'uid-prog-1', totalXp: 0, completedLevelsCount: 0, bestWpm: 0, currentStage: 1 },
    });

    // 1. Start Level 1
    const start1 = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer valid' },
        body: { mode: 'campaign', levelNumber: 1 },
      },
      start1.res,
      { verifyIdToken: verifyToken, firestore, now: () => new Date('2026-12-07T10:00:00.000Z') },
    );
    const sess1 = String(start1.getBody().data?.sessionId);
    const passage1 = String(start1.getBody().data?.passageText);

    // 2. Pass Level 1 cleanly (~40 WPM, 100% accuracy)
    const pass1 = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/complete',
        headers: { authorization: 'Bearer valid' },
        body: {
          sessionId: sess1,
          typedText: passage1,
          clientElapsedMs: 25000,
          totalKeystrokes: passage1.length,
          correctKeystrokes: passage1.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      pass1.res,
      { verifyIdToken: verifyToken, firestore, now: () => new Date('2026-12-07T10:00:30.000Z') },
    );

    expect(pass1.getStatus()).toBe(200);
    expect(pass1.getBody().data).toMatchObject({
      passed: true,
      xpBreakdown: { baseXp: 100, achievementBonusXp: 200 },
      totalXpAwarded: 300,
      unlockedNextLevel: true,
      nextLevelNumber: 2,
    });
    expect((store.get('userProgress/uid-prog-1') as { currentLevel: number }).currentLevel).toBe(2);
    expect((store.get('leaderboardEntries/uid-prog-1') as { totalXp: number }).totalXp).toBe(300);

    // 3. Double submission of same sessionId must return 409
    const duplicate = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/complete',
        headers: { authorization: 'Bearer valid' },
        body: {
          sessionId: sess1,
          typedText: passage1,
          clientElapsedMs: 25000,
          totalKeystrokes: passage1.length,
          correctKeystrokes: passage1.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      duplicate.res,
      { verifyIdToken: verifyToken, firestore, now: () => new Date('2026-12-07T10:00:35.000Z') },
    );
    expect(duplicate.getStatus()).toBe(409);
    expect(duplicate.getBody().error?.code).toBe('SESSION_ALREADY_COMPLETED');

    // 4. Replay Level 1 -> awards replayXp (20 XP) instead of firstClearXp (100 XP)
    const startReplay = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer valid' },
        body: { mode: 'campaign', levelNumber: 1 },
      },
      startReplay.res,
      { verifyIdToken: verifyToken, firestore, now: () => new Date('2026-12-07T10:01:00.000Z') },
    );
    const replaySess = String(startReplay.getBody().data?.sessionId);

    const replayComplete = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/complete',
        headers: { authorization: 'Bearer valid' },
        body: {
          sessionId: replaySess,
          typedText: passage1,
          clientElapsedMs: 24000,
          totalKeystrokes: passage1.length,
          correctKeystrokes: passage1.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      replayComplete.res,
      { verifyIdToken: verifyToken, firestore, now: () => new Date('2026-12-07T10:01:30.000Z') },
    );

    expect(replayComplete.getStatus()).toBe(200);
    expect(replayComplete.getBody().data).toMatchObject({
      passed: true,
      totalXpAwarded: 20,
      unlockedNextLevel: false,
    });
    expect((store.get('userProgress/uid-prog-1') as { totalXp: number; completedLevelsCount: number })).toMatchObject({
      totalXp: 320,
      completedLevelsCount: 1,
    });
  });

  it('flags implausible speed (> 260 WPM) and denies pass/XP/leaderboard updates', async () => {
    const { firestore, store } = createStatefulGameFirestore({
      'userProgress/uid-prog-1': createInitialProgressDoc('uid-prog-1'),
      'leaderboardEntries/uid-prog-1': { uid: 'uid-prog-1', totalXp: 0, completedLevelsCount: 0, bestWpm: 0, currentStage: 1 },
    });

    const startRes = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer valid' },
        body: { mode: 'campaign', levelNumber: 1 },
      },
      startRes.res,
      { verifyIdToken: verifyToken, firestore, now: () => new Date('2026-12-07T10:00:00.000Z') },
    );

    const sessionId = String(startRes.getBody().data?.sessionId);
    const passageText = String(startRes.getBody().data?.passageText);

    const cheatRes = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/complete',
        headers: { authorization: 'Bearer valid' },
        body: {
          sessionId,
          typedText: passageText,
          clientElapsedMs: 500, // 90+ chars in 500ms -> > 1000 WPM
          totalKeystrokes: passageText.length,
          correctKeystrokes: passageText.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      cheatRes.res,
      { verifyIdToken: verifyToken, firestore, now: () => new Date('2026-12-07T10:00:00.500Z') },
    );

    expect(cheatRes.getStatus()).toBe(200);
    expect(cheatRes.getBody().data).toMatchObject({
      passed: false,
      antiCheatFlagged: true,
      totalXpAwarded: 0,
    });
    expect((store.get('leaderboardEntries/uid-prog-1') as { bestWpm: number }).bestWpm).toBe(0);
  });
});
