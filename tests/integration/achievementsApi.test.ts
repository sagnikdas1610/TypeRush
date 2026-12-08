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
import {
  handleSocialRequest,
  type SocialCollectionLike,
  type SocialFirestoreLike,
  type SocialQueryDocSnapLike,
  type SocialQueryLike,
} from '../../api/social';
import type { ApiRequestLike, ApiResponseLike } from '../../api/_lib/http';

function createUnifiedDb(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const store = new Map<string, Record<string, unknown>>(
    Object.entries(initialDocs).map(([k, v]) => [k, structuredClone(v)]),
  );

  const makeGameQuery = (collectionName: string, filters: Array<{ field: string; value: unknown }> = []): QueryLike => ({
    where(field, _op, value) {
      return makeGameQuery(collectionName, [...filters, { field, value }]);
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
        if (k.startsWith(`${collectionName}/`) && filters.every((f) => v[f.field] === f.value)) {
          docs.push({ id: k.slice(collectionName.length + 1), exists: true, data: () => structuredClone(v) });
        }
      }
      return { docs };
    },
  });

  const gameDb: GameFirestoreLike = {
    collection(name: string): CollectionHandleLike {
      return {
        ...makeGameQuery(name),
        doc(id: string): DocHandleLike {
          const path = `${name}/${id}`;
          return {
            id: path,
            async get() {
              const data = store.get(path);
              return { id, exists: data !== undefined, data: () => (data ? structuredClone(data) : undefined) };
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
          return { id: ref.id.split('/').pop() ?? ref.id, exists: data !== undefined, data: () => (data ? structuredClone(data) : undefined) };
        },
        set(ref, data, options) {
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

  const makeSocialQuery = (collectionName: string, filters: Array<{ field: string; value: unknown }> = []): SocialQueryLike => ({
    where(field, _op, value) {
      return makeSocialQuery(collectionName, [...filters, { field, value }]);
    },
    orderBy() {
      return this;
    },
    limit() {
      return this;
    },
    async get() {
      const docs: SocialQueryDocSnapLike[] = [];
      for (const [k, v] of store.entries()) {
        if (k.startsWith(`${collectionName}/`) && filters.every((f) => v[f.field] === f.value)) {
          docs.push({ id: k.slice(collectionName.length + 1), exists: true, data: () => structuredClone(v) });
        }
      }
      return { docs };
    },
  });

  const socialDb: SocialFirestoreLike = {
    collection(name: string): SocialCollectionLike {
      return {
        ...makeSocialQuery(name),
        doc(id: string) {
          const path = `${name}/${id}`;
          return {
            id,
            async get() {
              const data = store.get(path);
              return { id, exists: data !== undefined, data: () => (data ? structuredClone(data) : undefined) };
            },
          };
        },
      };
    },
  };

  return { store, gameDb, socialDb };
}

function createMockResponse() {
  let statusCode = 200;
  let body: unknown = null;
  const res: ApiResponseLike = {
    status(code) {
      statusCode = code;
      return res;
    },
    json(payload) {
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

const verifyToken = vi.fn().mockResolvedValue({
  uid: 'uid-ach-1',
  email: 'ach@example.com',
  name: 'Badge Hunter',
  picture: null,
} as unknown as DecodedIdToken);

describe('Phase 09 XP, Rewards & Achievements APIs', () => {
  it('unlocks Level 1 & Speed 40 badges once and prevents duplicate claims on replay', async () => {
    const { store, gameDb, socialDb } = createUnifiedDb({
      'userProgress/uid-ach-1': {
        uid: 'uid-ach-1',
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
          '1': { unlocked: true, completed: false, attempts: 0, bestWpm: 0, bestAccuracy: 0, firstCompletedAt: null, lastPlayedAt: null },
        },
        updatedAt: '2026-12-07T00:00:00.000Z',
      },
      'leaderboardEntries/uid-ach-1': { uid: 'uid-ach-1', totalXp: 0, completedLevelsCount: 0, bestWpm: 0, currentStage: 1 },
    });

    // Pass Level 1 at ~45 WPM -> unlocks first_blood (+100) and speed_40 (+100)
    const start1 = createMockResponse();
    await handleGameRequest(
      { method: 'POST', url: '/api/game/start', headers: { authorization: 'Bearer v' }, body: { mode: 'campaign', levelNumber: 1 } },
      start1.res,
      { verifyIdToken: verifyToken, firestore: gameDb, now: () => new Date('2026-12-07T10:00:00.000Z') },
    );
    const sess1 = String(start1.getBody().data?.sessionId);
    const passage1 = String(start1.getBody().data?.passageText);

    const complete1 = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/complete',
        headers: { authorization: 'Bearer v' },
        body: {
          sessionId: sess1,
          typedText: passage1,
          clientElapsedMs: 22000, // ~49 WPM
          totalKeystrokes: passage1.length,
          correctKeystrokes: passage1.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      complete1.res,
      { verifyIdToken: verifyToken, firestore: gameDb, now: () => new Date('2026-12-07T10:00:25.000Z') },
    );

    expect(complete1.getStatus()).toBe(200);
    expect(complete1.getBody().data).toMatchObject({
      passed: true,
      xpBreakdown: { baseXp: 100, stageBossBonusXp: 0, personalBestBonusXp: 0, achievementBonusXp: 200 },
      totalXpAwarded: 300,
    });
    const unlockedIds = ((complete1.getBody().data?.newlyUnlockedAchievements ?? []) as Array<{ achievementId: string }>).map(
      (a) => a.achievementId,
    );
    expect(unlockedIds).toEqual(['first_blood', 'speed_40']);
    expect(store.has('userAchievements/uid-ach-1_first_blood')).toBe(true);
    expect(store.has('userAchievements/uid-ach-1_speed_40')).toBe(true);

    // Replay Level 1 at >= 40 WPM -> NO duplicate achievement XP
    const start2 = createMockResponse();
    await handleGameRequest(
      { method: 'POST', url: '/api/game/start', headers: { authorization: 'Bearer v' }, body: { mode: 'campaign', levelNumber: 1 } },
      start2.res,
      { verifyIdToken: verifyToken, firestore: gameDb, now: () => new Date('2026-12-07T10:01:00.000Z') },
    );
    const sess2 = String(start2.getBody().data?.sessionId);

    const complete2 = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/complete',
        headers: { authorization: 'Bearer v' },
        body: {
          sessionId: sess2,
          typedText: passage1,
          clientElapsedMs: 22000,
          totalKeystrokes: passage1.length,
          correctKeystrokes: passage1.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      complete2.res,
      { verifyIdToken: verifyToken, firestore: gameDb, now: () => new Date('2026-12-07T10:01:25.000Z') },
    );

    expect(complete2.getStatus()).toBe(200);
    expect(complete2.getBody().data).toMatchObject({
      xpBreakdown: { baseXp: 20, achievementBonusXp: 0 },
      totalXpAwarded: 20,
      newlyUnlockedAchievements: [],
    });

    // GET /api/achievements returns 20 items with 2 unlocked & 200 totalAchievementXp
    const achRes = createMockResponse();
    await handleSocialRequest(
      { method: 'GET', url: '/api/achievements', headers: { authorization: 'Bearer v' } } as ApiRequestLike,
      achRes.res,
      { verifyIdToken: verifyToken, firestore: socialDb },
    );

    expect(achRes.getStatus()).toBe(200);
    expect(achRes.getBody().data).toMatchObject({
      unlockedCount: 2,
      totalCount: 20,
      totalAchievementXp: 200,
      totalXp: 320,
    });
  });

  it('unlocks Stage Boss badge on Level 5 Boss clear and AI Explorer on AI run', async () => {
    const { gameDb } = createUnifiedDb({
      'userProgress/uid-ach-1': {
        uid: 'uid-ach-1',
        totalXp: 500,
        currentLevel: 5,
        currentStage: 1,
        completedLevelsCount: 4,
        bestWpm: 50,
        avgWpm: 45,
        avgAccuracy: 94,
        totalSessions: 4,
        totalCharacters: 600,
        totalErrors: 10,
        totalPracticeTimeMs: 90000,
        currentStreak: 0,
        longestStreak: 0,
        lastDailyCompletedDate: null,
        levelStates: {
          '5': { unlocked: true, completed: false, attempts: 0, bestWpm: 0, bestAccuracy: 0, firstCompletedAt: null, lastPlayedAt: null },
        },
        updatedAt: '2026-12-07T00:00:00.000Z',
      },
      'passageHistory/psg-ach-1': {
        passageId: 'psg-ach-1',
        uid: 'uid-ach-1',
        title: 'AI Sprint',
        passageText: 'Clean AI generated typing passage for prompt explorer badge.',
      },
    });

    const startBoss = createMockResponse();
    await handleGameRequest(
      { method: 'POST', url: '/api/game/start', headers: { authorization: 'Bearer v' }, body: { mode: 'boss', levelNumber: 5 } },
      startBoss.res,
      { verifyIdToken: verifyToken, firestore: gameDb, now: () => new Date('2026-12-07T11:00:00.000Z') },
    );
    const bossSess = String(startBoss.getBody().data?.sessionId);
    const bossPassage = String(startBoss.getBody().data?.passageText);

    const completeBoss = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/complete',
        headers: { authorization: 'Bearer v' },
        body: {
          sessionId: bossSess,
          typedText: bossPassage,
          clientElapsedMs: 45000, // ~63 WPM
          totalKeystrokes: bossPassage.length,
          correctKeystrokes: bossPassage.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      completeBoss.res,
      { verifyIdToken: verifyToken, firestore: gameDb, now: () => new Date('2026-12-07T11:00:50.000Z') },
    );

    const bossUnlocked = ((completeBoss.getBody().data?.newlyUnlockedAchievements ?? []) as Array<{ achievementId: string }>).map(
      (a) => a.achievementId,
    );
    expect(bossUnlocked).toContain('stage_1_clear');
    expect(bossUnlocked).toContain('speed_60');

    // AI session unlocks ai_explorer
    const startAi = createMockResponse();
    await handleGameRequest(
      { method: 'POST', url: '/api/game/start', headers: { authorization: 'Bearer v' }, body: { mode: 'ai_choice', passageId: 'psg-ach-1' } },
      startAi.res,
      { verifyIdToken: verifyToken, firestore: gameDb, now: () => new Date('2026-12-07T11:05:00.000Z') },
    );
    const aiSess = String(startAi.getBody().data?.sessionId);
    const aiText = String(startAi.getBody().data?.passageText);

    const completeAi = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/complete',
        headers: { authorization: 'Bearer v' },
        body: {
          sessionId: aiSess,
          typedText: aiText,
          clientElapsedMs: 25000,
          totalKeystrokes: aiText.length,
          correctKeystrokes: aiText.length,
          correctedErrors: 0,
          focusLossCount: 0,
          timedOut: false,
        },
      },
      completeAi.res,
      { verifyIdToken: verifyToken, firestore: gameDb, now: () => new Date('2026-12-07T11:05:30.000Z') },
    );

    const aiUnlocked = ((completeAi.getBody().data?.newlyUnlockedAchievements ?? []) as Array<{ achievementId: string }>).map(
      (a) => a.achievementId,
    );
    expect(aiUnlocked).toContain('ai_explorer');
  });

  it('rejects unauthenticated GET /api/achievements with 401', async () => {
    const res = createMockResponse();
    await handleSocialRequest(
      { method: 'GET', url: '/api/achievements', headers: {} },
      res.res,
    );
    expect(res.getStatus()).toBe(401);
  });
});
