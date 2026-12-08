import { describe, expect, it, vi } from 'vitest';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  type CollectionHandleLike,
  type DocHandleLike,
  type GameFirestoreLike,
  type GameTransactionLike,
  type QueryDocSnapLike,
  type QueryLike,
} from '../../api/game';
import { handlePlayerRequest } from '../../api/player';
import { handleReceiptsRequest } from '../../api/receipts';
import type { ApiResponseLike } from '../../api/_lib/http';

function createMemoryDb(initialDocs: Record<string, Record<string, unknown>> = {}) {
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
  const res: ApiResponseLike = {
    setHeader: vi.fn(),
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
  };
}

describe('Statistics & Performance Receipts API Integration', () => {
  const verifyFor = (uid: string) =>
    vi.fn(async () => ({ uid, email: `${uid}@example.com` }) as unknown as DecodedIdToken);

  it('rejects unauthenticated GET /api/statistics and aggregates range/mode filters accurately', async () => {
    const fixedNow = new Date('2026-12-07T15:00:00.000Z');
    const { firestore } = createMemoryDb({
      'userProgress/uid-stat': {
        uid: 'uid-stat',
        totalXp: 700,
        currentLevel: 3,
        currentStage: 1,
        completedLevelsCount: 2,
        bestWpm: 72,
        avgWpm: 60,
        avgAccuracy: 96,
        totalSessions: 3,
        totalCharacters: 600,
        totalErrors: 10,
        totalPracticeTimeMs: 90000,
        currentStreak: 2,
        longestStreak: 4,
        lastDailyCompletedDate: '2026-12-07',
        levelStates: {
          '1': { completed: true },
          '2': { completed: true },
        },
      },
      'typingSessions/s1': {
        sessionId: 's1',
        uid: 'uid-stat',
        mode: 'campaign',
        levelNumber: 1,
        status: 'completed',
        netWpm: 50,
        rawWpm: 52,
        accuracy: 96,
        totalErrors: 2,
        totalChars: 180,
        clientElapsedMs: 30000,
        passed: true,
        xpAwarded: 100,
        completedAt: '2026-12-06T12:00:00.000Z',
      },
      'typingSessions/s2': {
        sessionId: 's2',
        uid: 'uid-stat',
        mode: 'daily',
        levelNumber: null,
        status: 'completed',
        netWpm: 72,
        rawWpm: 74,
        accuracy: 98,
        totalErrors: 1,
        totalChars: 220,
        clientElapsedMs: 30000,
        passed: true,
        xpAwarded: 275,
        completedAt: '2026-12-07T10:00:00.000Z',
      },
      'typingSessions/s3-old': {
        sessionId: 's3-old',
        uid: 'uid-stat',
        mode: 'campaign',
        levelNumber: 2,
        status: 'completed',
        netWpm: 40,
        rawWpm: 44,
        accuracy: 92,
        totalErrors: 5,
        totalChars: 200,
        clientElapsedMs: 30000,
        passed: false,
        xpAwarded: 0,
        completedAt: '2026-10-01T10:00:00.000Z',
      },
    });

    const unauthRes = createMockRes();
    await handlePlayerRequest(
      { method: 'GET', url: '/api/statistics?range=7d', headers: {} },
      unauthRes.res,
      { firestore },
    );
    expect(unauthRes.getStatus()).toBe(401);

    const res7d = createMockRes();
    await handlePlayerRequest(
      {
        method: 'GET',
        url: '/api/statistics?range=7d&mode=all',
        headers: { authorization: 'Bearer tok' },
      },
      res7d.res,
      { firestore, verifyIdToken: verifyFor('uid-stat'), now: () => fixedNow },
    );
    expect(res7d.getStatus()).toBe(200);
    const data7d = res7d.getBody().data as {
      summary: { totalSessions: number; bestWpm: number; passRate: number };
      timeSeries: Array<{ dateKey: string }>;
      dailyActivityHeatmap: Array<{ dateKey: string }>;
      stageBreakdown: Array<{ stage: number; completedLevels: number }>;
    };
    expect(data7d.summary.totalSessions).toBe(2);
    expect(data7d.summary.bestWpm).toBe(72);
    expect(data7d.summary.passRate).toBe(100);
    expect(data7d.timeSeries).toHaveLength(2);
    expect(data7d.dailyActivityHeatmap).toHaveLength(28);
    expect(data7d.stageBreakdown[0]?.completedLevels).toBe(2);

    const resDailyAll = createMockRes();
    await handlePlayerRequest(
      {
        method: 'GET',
        url: '/api/statistics?range=all&mode=daily',
        headers: { authorization: 'Bearer tok' },
      },
      resDailyAll.res,
      { firestore, verifyIdToken: verifyFor('uid-stat'), now: () => fixedNow },
    );
    expect(resDailyAll.getStatus()).toBe(200);
    const dataDaily = resDailyAll.getBody().data as {
      summary: { totalSessions: number; bestWpm: number };
    };
    expect(dataDaily.summary.totalSessions).toBe(1);
    expect(dataDaily.summary.bestWpm).toBe(72);
  });

  it('enforces receipt privacy, consent checks, zero PII leakage, ownership isolation, and idempotent creation', async () => {
    const fixedNow = new Date('2026-12-07T16:00:00.000Z');
    const { store, firestore } = createMemoryDb({
      'users/uid-owner': {
        uid: 'uid-owner',
        email: 'owner-secret@example.com',
        displayName: 'SpeedRunner',
      },
      'userProgress/uid-owner': {
        uid: 'uid-owner',
        totalXp: 300,
        currentLevel: 2,
        currentStage: 1,
        completedLevelsCount: 1,
        bestWpm: 68,
        avgWpm: 68,
        avgAccuracy: 97,
        totalSessions: 1,
        totalCharacters: 250,
        totalErrors: 3,
        totalPracticeTimeMs: 25000,
        currentStreak: 0,
        longestStreak: 0,
        lastDailyCompletedDate: null,
        receiptsGeneratedCount: 0,
        levelStates: {},
      },
      'typingSessions/sess-done': {
        sessionId: 'sess-done',
        uid: 'uid-owner',
        mode: 'campaign',
        levelNumber: 1,
        passageText: 'Quick brown fox jumps over the lazy dog accurately cleanly.',
        status: 'completed',
        netWpm: 68,
        rawWpm: 70,
        accuracy: 97.5,
        totalErrors: 3,
        totalChars: 250,
        correctChars: 247,
        incorrectChars: 3,
        clientElapsedMs: 25000,
        passed: true,
        xpAwarded: 120,
        completedAt: '2026-12-07T15:50:00.000Z',
      },
      'typingSessions/sess-open': {
        sessionId: 'sess-open',
        uid: 'uid-owner',
        mode: 'campaign',
        levelNumber: 2,
        status: 'in_progress',
      },
    });

    // Reject incomplete session
    const openRes = createMockRes();
    await handleReceiptsRequest(
      {
        method: 'POST',
        url: '/api/receipts',
        headers: { authorization: 'Bearer tok' },
        body: { sessionId: 'sess-open' },
      },
      openRes.res,
      { firestore, verifyIdToken: verifyFor('uid-owner'), now: () => fixedNow },
    );
    expect(openRes.getStatus()).toBe(400);

    // Reject non-owner creation
    const otherCreate = createMockRes();
    await handleReceiptsRequest(
      {
        method: 'POST',
        url: '/api/receipts',
        headers: { authorization: 'Bearer tok' },
        body: { sessionId: 'sess-done' },
      },
      otherCreate.res,
      { firestore, verifyIdToken: verifyFor('uid-other'), now: () => fixedNow },
    );
    expect(otherCreate.getStatus()).toBe(403);

    // Create receipt + unlock receipt_sharer
    const createRes = createMockRes();
    await handleReceiptsRequest(
      {
        method: 'POST',
        url: '/api/receipts',
        headers: { authorization: 'Bearer tok' },
        body: { sessionId: 'sess-done' },
      },
      createRes.res,
      { firestore, verifyIdToken: verifyFor('uid-owner'), now: () => fixedNow },
    );
    expect(createRes.getStatus()).toBe(201);
    const created = createRes.getBody().data as {
      receipt: Record<string, unknown>;
      alreadyExisted: boolean;
      unlockedAchievements: Array<{ achievementId: string }>;
    };
    expect(created.alreadyExisted).toBe(false);
    expect(created.receipt.visibility).toBe('private');
    expect(created.receipt.uid).toBeUndefined();
    expect(created.receipt.email).toBeUndefined();
    expect(created.unlockedAchievements.map((a) => a.achievementId)).toContain('receipt_sharer');
    const xpAfterFirst = store.get('userProgress/uid-owner')?.totalXp as number;
    expect(xpAfterFirst).toBe(800);

    const receiptId = String(created.receipt.receiptId);

    // Idempotent second POST returns existing receipt without duplicate XP
    const secondCreate = createMockRes();
    await handleReceiptsRequest(
      {
        method: 'POST',
        url: '/api/receipts',
        headers: { authorization: 'Bearer tok' },
        body: { sessionId: 'sess-done' },
      },
      secondCreate.res,
      { firestore, verifyIdToken: verifyFor('uid-owner'), now: () => fixedNow },
    );
    expect(secondCreate.getStatus()).toBe(200);
    expect((secondCreate.getBody().data as { alreadyExisted: boolean }).alreadyExisted).toBe(true);
    expect((store.get('userProgress/uid-owner')?.totalXp as number)).toBe(xpAfterFirst);

    // Private receipt returns 404 to anonymous caller and non-owner
    const anonPrivate = createMockRes();
    await handleReceiptsRequest(
      { method: 'GET', url: `/api/receipts/${receiptId}`, headers: {} },
      anonPrivate.res,
      { firestore },
    );
    expect(anonPrivate.getStatus()).toBe(404);

    const otherPrivate = createMockRes();
    await handleReceiptsRequest(
      {
        method: 'GET',
        url: `/api/receipts/${receiptId}`,
        headers: { authorization: 'Bearer tok' },
      },
      otherPrivate.res,
      { firestore, verifyIdToken: verifyFor('uid-other') },
    );
    expect(otherPrivate.getStatus()).toBe(404);

    // Owner CAN view private receipt
    const ownerPrivate = createMockRes();
    await handleReceiptsRequest(
      {
        method: 'GET',
        url: `/api/receipts/${receiptId}`,
        headers: { authorization: 'Bearer tok' },
      },
      ownerPrivate.res,
      { firestore, verifyIdToken: verifyFor('uid-owner') },
    );
    expect(ownerPrivate.getStatus()).toBe(200);
    expect((ownerPrivate.getBody().data as { isOwner: boolean }).isOwner).toBe(true);

    // Publishing without consentConfirmed === true returns 400
    const noConsentPatch = createMockRes();
    await handleReceiptsRequest(
      {
        method: 'PATCH',
        url: `/api/receipts/${receiptId}`,
        headers: { authorization: 'Bearer tok' },
        body: { visibility: 'public' },
      },
      noConsentPatch.res,
      { firestore, verifyIdToken: verifyFor('uid-owner'), now: () => fixedNow },
    );
    expect(noConsentPatch.getStatus()).toBe(400);

    // Publishing with consentConfirmed: true succeeds and allows anonymous access without PII
    const publishPatch = createMockRes();
    await handleReceiptsRequest(
      {
        method: 'PATCH',
        url: `/api/receipts/${receiptId}`,
        headers: { authorization: 'Bearer tok' },
        body: { visibility: 'public', consentConfirmed: true },
      },
      publishPatch.res,
      { firestore, verifyIdToken: verifyFor('uid-owner'), now: () => fixedNow },
    );
    expect(publishPatch.getStatus()).toBe(200);
    expect((publishPatch.getBody().data as { receipt: { visibility: string } }).receipt.visibility).toBe(
      'public',
    );

    const anonPublic = createMockRes();
    await handleReceiptsRequest(
      { method: 'GET', url: `/api/receipts/${receiptId}`, headers: {} },
      anonPublic.res,
      { firestore },
    );
    expect(anonPublic.getStatus()).toBe(200);
    const pubData = anonPublic.getBody().data as {
      receipt: Record<string, unknown>;
      isOwner: boolean;
    };
    expect(pubData.isOwner).toBe(false);
    expect(pubData.receipt.visibility).toBe('public');
    expect(pubData.receipt.playerDisplayName).toBe('SpeedRunner');
    expect(pubData.receipt.uid).toBeUndefined();
    expect(pubData.receipt.email).toBeUndefined();
  });
});
