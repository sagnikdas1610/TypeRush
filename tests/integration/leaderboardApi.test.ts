import { describe, expect, it, vi } from 'vitest';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  handleSocialRequest,
  type SocialCollectionLike,
  type SocialFirestoreLike,
  type SocialQueryDocSnapLike,
  type SocialQueryLike,
} from '../../api/social';
import type { ApiResponseLike } from '../../api/_lib/http';

function createLeaderboardDb(entries: Record<string, Record<string, unknown>> = {}) {
  const makeQuery = (
    filters: Array<{ field: string; value: unknown }> = [],
    sortField: string | null = null,
    sortDir: 'asc' | 'desc' = 'desc',
    limitNum: number | null = null,
  ): SocialQueryLike => ({
    where(field, _op, value) {
      return makeQuery([...filters, { field, value }], sortField, sortDir, limitNum);
    },
    orderBy(field, direction = 'desc') {
      return makeQuery(filters, field, direction, limitNum);
    },
    limit(n) {
      return makeQuery(filters, sortField, sortDir, n);
    },
    async get() {
      let docs: SocialQueryDocSnapLike[] = Object.entries(entries)
        .filter(([, data]) => filters.every((f) => data[f.field] === f.value))
        .map(([id, data]) => ({
          id,
          exists: true,
          data: () => structuredClone(data),
        }));
      if (sortField) {
        docs = docs.sort((a, b) => {
          const av = Number((a.data()?.[sortField] ?? 0) as number);
          const bv = Number((b.data()?.[sortField] ?? 0) as number);
          return sortDir === 'desc' ? bv - av : av - bv;
        });
      }
      if (limitNum !== null) {
        docs = docs.slice(0, limitNum);
      }
      return { docs };
    },
  });

  const firestore: SocialFirestoreLike = {
    collection(): SocialCollectionLike {
      return {
        ...makeQuery(),
        doc(id: string) {
          return {
            id: `leaderboardEntries/${id}`,
            async get() {
              const found = entries[id];
              return {
                id,
                exists: found !== undefined,
                data: () => (found ? structuredClone(found) : undefined),
              };
            },
          };
        },
      };
    },
  };

  return firestore;
}

function createMockRes() {
  let statusCode = 200;
  let body: unknown = null;
  const headers: Record<string, string> = {};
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

describe('GET /api/leaderboard API Integration', () => {
  const verifyFor = (uid: string) =>
    vi.fn(async () => ({ uid, email: `${uid}@example.com` }) as unknown as DecodedIdToken);

  it('rejects unauthenticated requests (401), non-GET (405), and invalid query params (400)', async () => {
    const firestore = createLeaderboardDb();

    const r401 = createMockRes();
    await handleSocialRequest(
      { method: 'GET', url: '/api/leaderboard', headers: {} },
      r401.res,
      { firestore },
    );
    expect(r401.getStatus()).toBe(401);

    const r405 = createMockRes();
    await handleSocialRequest(
      {
        method: 'POST',
        url: '/api/leaderboard',
        headers: { authorization: 'Bearer tok' },
      },
      r405.res,
      { firestore, verifyIdToken: verifyFor('uid-lb-err') },
    );
    expect(r405.getStatus()).toBe(405);

    const r400 = createMockRes();
    await handleSocialRequest(
      {
        method: 'GET',
        url: '/api/leaderboard?sortBy=email&limit=100',
        headers: { authorization: 'Bearer tok' },
      },
      r400.res,
      { firestore, verifyIdToken: verifyFor('uid-lb-err') },
    );
    expect(r400.getStatus()).toBe(400);
  });

  it('sorts deterministically by totalXp, bestWpm, and completedLevelsCount with limit & zero PII', async () => {
    const firestore = createLeaderboardDb({
      'uid-alpha': {
        uid: 'uid-alpha',
        email: 'alpha-secret@example.com',
        phoneNumber: '+15550001111',
        displayName: 'Alpha',
        photoURL: 'https://example.com/a.png',
        totalXp: 1500,
        bestWpm: 72,
        completedLevelsCount: 10,
        currentStage: 2,
      },
      'uid-beta': {
        uid: 'uid-beta',
        email: 'beta-secret@example.com',
        displayName: 'Beta',
        photoURL: null,
        totalXp: 1200,
        bestWpm: 98,
        completedLevelsCount: 8,
        currentStage: 2,
      },
      'uid-gamma': {
        uid: 'uid-gamma',
        email: 'gamma-secret@example.com',
        displayName: 'Gamma',
        photoURL: null,
        totalXp: 900,
        bestWpm: 64,
        completedLevelsCount: 15,
        currentStage: 3,
      },
    });

    // Sort by totalXp desc with limit=2 while caller is Rank #3 (uid-gamma)
    const xpRes = createMockRes();
    await handleSocialRequest(
      {
        method: 'GET',
        url: '/api/leaderboard?sortBy=totalXp&limit=2',
        headers: { authorization: 'Bearer tok' },
      },
      xpRes.res,
      { firestore, verifyIdToken: verifyFor('uid-gamma') },
    );
    expect(xpRes.getStatus()).toBe(200);
    const xpData = xpRes.getBody().data as {
      entries: Array<Record<string, unknown>>;
      currentUserRank: number;
      currentUserEntry: Record<string, unknown>;
      totalRankedPlayers: number;
    };
    expect(xpData.totalRankedPlayers).toBe(3);
    expect(xpData.entries).toHaveLength(2);
    expect(xpData.entries[0]?.uid).toBe('uid-alpha');
    expect(xpData.entries[0]?.rank).toBe(1);
    expect(xpData.entries[0]?.email).toBeUndefined();
    expect(xpData.entries[0]?.phoneNumber).toBeUndefined();
    expect(xpData.entries[1]?.uid).toBe('uid-beta');
    expect(xpData.currentUserRank).toBe(3);
    expect(xpData.currentUserEntry.uid).toBe('uid-gamma');
    expect(xpData.currentUserEntry.isCurrentUser).toBe(true);

    // Sort by bestWpm desc
    const wpmRes = createMockRes();
    await handleSocialRequest(
      {
        method: 'GET',
        url: '/api/leaderboard?sortBy=bestWpm&limit=10',
        headers: { authorization: 'Bearer tok' },
      },
      wpmRes.res,
      { firestore, verifyIdToken: verifyFor('uid-gamma') },
    );
    expect(wpmRes.getStatus()).toBe(200);
    const wpmEntries = (wpmRes.getBody().data as { entries: Array<{ uid: string }> }).entries;
    expect(wpmEntries.map((e) => e.uid)).toEqual(['uid-beta', 'uid-alpha', 'uid-gamma']);

    // Sort by completedLevelsCount desc
    const lvlRes = createMockRes();
    await handleSocialRequest(
      {
        method: 'GET',
        url: '/api/leaderboard?sortBy=completedLevelsCount&limit=10',
        headers: { authorization: 'Bearer tok' },
      },
      lvlRes.res,
      { firestore, verifyIdToken: verifyFor('uid-gamma') },
    );
    expect(lvlRes.getStatus()).toBe(200);
    const lvlEntries = (
      lvlRes.getBody().data as { entries: Array<{ uid: string; stageName: string }> }
    ).entries;
    expect(lvlEntries.map((e) => e.uid)).toEqual(['uid-gamma', 'uid-alpha', 'uid-beta']);
    expect(lvlEntries[0]?.stageName).toBe('Advanced');
  });

  it('enforces 40 requests per minute rate limiting with 429', async () => {
    const firestore = createLeaderboardDb();
    const uid = `uid-rate-limit-${Date.now()}`;
    const fixedNow = () => new Date('2026-12-07T18:00:00.000Z');

    for (let i = 0; i < 40; i += 1) {
      const okRes = createMockRes();
      await handleSocialRequest(
        {
          method: 'GET',
          url: '/api/leaderboard',
          headers: { authorization: 'Bearer tok' },
        },
        okRes.res,
        { firestore, verifyIdToken: verifyFor(uid), now: fixedNow },
      );
      expect(okRes.getStatus()).toBe(200);
    }

    const blockedRes = createMockRes();
    await handleSocialRequest(
      {
        method: 'GET',
        url: '/api/leaderboard',
        headers: { authorization: 'Bearer tok' },
      },
      blockedRes.res,
      { firestore, verifyIdToken: verifyFor(uid), now: fixedNow },
    );
    expect(blockedRes.getStatus()).toBe(429);
    expect((blockedRes.getBody().error as { code: string }).code).toBe('RATE_LIMITED');
  });
});
