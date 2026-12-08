import { describe, expect, it, vi } from 'vitest';
import type { DecodedIdToken } from 'firebase-admin/auth';
import type { DocRefLike, DocSnapLike, FirestoreLike, TransactionLike } from '../../api/auth';
import {
  handleGameRequest,
  type CollectionHandleLike,
  type GameFirestoreLike,
  type QueryDocSnapLike,
  type QueryLike,
} from '../../api/game';
import { handlePlayerRequest } from '../../api/player';
import type { ApiRequestLike, ApiResponseLike } from '../../api/_lib/http';

function createMockTransactionalFirestore(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const store = new Map<string, Record<string, unknown>>(
    Object.entries(initialDocs).map(([k, v]) => [k, structuredClone(v)]),
  );

  const firestore: FirestoreLike = {
    collection(name: string) {
      return {
        doc(id: string): DocRefLike {
          return { id: `${name}/${id}` };
        },
      };
    },
    async runTransaction<T>(fn: (tx: TransactionLike) => Promise<T>): Promise<T> {
      const staged = new Map<string, Record<string, unknown>>();
      const tx: TransactionLike = {
        async get(ref: DocRefLike): Promise<DocSnapLike> {
          const data = staged.get(ref.id) ?? store.get(ref.id);
          return {
            exists: data !== undefined,
            data: () => (data ? structuredClone(data) : undefined),
          };
        },
        set(ref: DocRefLike, data: Record<string, unknown>, options?: { merge?: boolean }) {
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

function createMockQueryFirestore(collections: Record<string, Record<string, Record<string, unknown>>>) {
  const makeQuery = (
    collectionName: string,
    filters: Array<{ field: string; value: unknown }> = [],
    orderField?: string,
    orderDir: 'asc' | 'desc' = 'asc',
    limitCount?: number,
  ): QueryLike => ({
    where(field: string, _op: string, value: unknown) {
      return makeQuery(collectionName, [...filters, { field, value }], orderField, orderDir, limitCount);
    },
    orderBy(field: string, direction: 'asc' | 'desc' = 'asc') {
      return makeQuery(collectionName, filters, field, direction, limitCount);
    },
    limit(n: number) {
      return makeQuery(collectionName, filters, orderField, orderDir, n);
    },
    async get() {
      const col = collections[collectionName] ?? {};
      let entries = Object.entries(col).filter(([, doc]) =>
        filters.every((f) => doc[f.field] === f.value),
      );
      if (orderField) {
        entries.sort(([, a], [, b]) => {
          const av = String(a[orderField] ?? '');
          const bv = String(b[orderField] ?? '');
          return orderDir === 'desc' ? bv.localeCompare(av) : av.localeCompare(bv);
        });
      }
      if (limitCount !== undefined) {
        entries = entries.slice(0, limitCount);
      }
      const docs: QueryDocSnapLike[] = entries.map(([id, data]) => ({
        id,
        exists: true,
        data: () => structuredClone(data),
      }));
      return { docs };
    },
  });

  const firestore: GameFirestoreLike = {
    collection(name: string): CollectionHandleLike {
      const base = makeQuery(name);
      return {
        ...base,
        doc(id: string) {
          return {
            id,
            async get(): Promise<QueryDocSnapLike> {
              const data = collections[name]?.[id];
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
  };

  return firestore;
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
    getBody: () => body as Record<string, unknown>,
  };
}

const mockTokenVerifier = vi.fn().mockResolvedValue({
  uid: 'uid-player-5',
  email: 'player5@example.com',
  name: 'Player Five',
  picture: null,
} as unknown as DecodedIdToken);

describe('Phase 05 Player & Dashboard APIs', () => {
  it('rejects unauthenticated GET /api/player/profile with 401', async () => {
    const req: ApiRequestLike = {
      method: 'GET',
      url: '/api/player/profile',
      headers: {},
    };
    const mockRes = createMockResponse();

    await handlePlayerRequest(req, mockRes.res);
    expect(mockRes.getStatus()).toBe(401);
  });

  it('validates POST /api/player/profile, updates allowlisted fields, syncs leaderboard, and ignores privileged fields', async () => {
    const { firestore, store } = createMockTransactionalFirestore({
      'users/uid-player-5': {
        uid: 'uid-player-5',
        email: 'player5@example.com',
        displayName: 'Old Name',
        photoURL: null,
        preferences: {
          theme: 'system',
          audio: { musicEnabled: true, sfxEnabled: true, musicVolume: 0.45, sfxVolume: 0.75 },
        },
        createdAt: '2026-12-01T00:00:00.000Z',
        lastLoginAt: '2026-12-07T00:00:00.000Z',
      },
      'leaderboardEntries/uid-player-5': {
        uid: 'uid-player-5',
        displayName: 'Old Name',
        photoURL: null,
        totalXp: 300,
        completedLevelsCount: 2,
        bestWpm: 55,
        currentStage: 1,
        updatedAt: '2026-12-07T00:00:00.000Z',
      },
    });

    // 400 on invalid short displayName
    const badReq: ApiRequestLike = {
      method: 'POST',
      url: '/api/player/profile',
      headers: { authorization: 'Bearer valid' },
      body: { displayName: 'A' },
    };
    const badRes = createMockResponse();
    await handlePlayerRequest(badReq, badRes.res, {
      verifyIdToken: mockTokenVerifier,
      firestore,
    });
    expect(badRes.getStatus()).toBe(400);

    // 200 on valid update; injected totalXp must not modify user or leaderboard XP
    const goodReq: ApiRequestLike = {
      method: 'POST',
      url: '/api/player/profile',
      headers: { authorization: 'Bearer valid' },
      body: {
        displayName: 'Nova Typist',
        preferences: { theme: 'dark' },
        totalXp: 999999,
      },
    };
    const goodRes = createMockResponse();
    await handlePlayerRequest(goodReq, goodRes.res, {
      verifyIdToken: mockTokenVerifier,
      firestore,
      now: () => new Date('2026-12-07T18:00:00.000Z'),
    });

    expect(goodRes.getStatus()).toBe(200);
    expect(goodRes.getBody()).toMatchObject({
      ok: true,
      data: {
        user: {
          displayName: 'Nova Typist',
          preferences: { theme: 'dark' },
        },
      },
    });
    expect(store.get('users/uid-player-5')).not.toHaveProperty('totalXp');
    expect(store.get('leaderboardEntries/uid-player-5')?.displayName).toBe('Nova Typist');
    expect(store.get('leaderboardEntries/uid-player-5')?.totalXp).toBe(300);
  });

  it('returns 401 when unauthenticated on GET /api/game/progress', async () => {
    const req: ApiRequestLike = {
      method: 'GET',
      url: '/api/game/progress',
      headers: {},
    };
    const mockRes = createMockResponse();

    await handleGameRequest(req, mockRes.res);
    expect(mockRes.getStatus()).toBe(401);
  });

  it('aggregates verified player progress, recent activity, achievements, and daily status on GET /api/game/progress', async () => {
    const firestore = createMockQueryFirestore({
      userProgress: {
        'uid-player-5': {
          uid: 'uid-player-5',
          totalXp: 720,
          currentLevel: 6,
          currentStage: 2,
          completedLevelsCount: 5,
          bestWpm: 71,
          avgWpm: 63,
          avgAccuracy: 95.8,
          totalSessions: 9,
          totalCharacters: 2800,
          totalErrors: 41,
          totalPracticeTimeMs: 310000,
          currentStreak: 3,
          longestStreak: 5,
          lastDailyCompletedDate: '2026-12-07',
          levelStates: {},
          updatedAt: '2026-12-07T16:00:00.000Z',
        },
      },
      typingSessions: {
        'sess-1': {
          sessionId: 'sess-1',
          uid: 'uid-player-5',
          status: 'completed',
          mode: 'boss',
          levelNumber: 5,
          netWpm: 71,
          rawWpm: 74,
          accuracy: 96.4,
          passed: true,
          xpAwarded: 300,
          completedAt: '2026-12-07T15:30:00.000Z',
        },
      },
      userAchievements: {
        'uid-player-5_stage_1_clear': {
          uid: 'uid-player-5',
          achievementId: 'stage_1_clear',
          title: 'Beginner Graduate',
          xpAwarded: 200,
          unlockedAt: '2026-12-07T15:30:00.000Z',
        },
      },
      dailyCompletions: {
        'uid-player-5_2026-12-07': {
          uid: 'uid-player-5',
          dateKey: '2026-12-07',
        },
      },
    });

    const req: ApiRequestLike = {
      method: 'GET',
      url: '/api/game/progress',
      headers: { authorization: 'Bearer valid' },
    };
    const mockRes = createMockResponse();

    await handleGameRequest(req, mockRes.res, {
      verifyIdToken: mockTokenVerifier,
      firestore,
      now: () => new Date('2026-12-07T16:00:00.000Z'),
    });

    expect(mockRes.getStatus()).toBe(200);
    expect(mockRes.getBody()).toMatchObject({
      ok: true,
      data: {
        currentStageName: 'Intermediate',
        nextLevelNumber: 6,
        xpMilestone: {
          rankLevel: 2,
        },
        recentSessions: [
          {
            sessionId: 'sess-1',
            mode: 'boss',
            netWpm: 71,
            passed: true,
          },
        ],
        recentAchievements: [
          {
            achievementId: 'stage_1_clear',
            title: 'Beginner Graduate',
          },
        ],
        dailyStatus: {
          dateKey: '2026-12-07',
          completedToday: true,
          currentStreak: 3,
        },
      },
    });
  });
});
