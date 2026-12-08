import { describe, expect, it, vi } from 'vitest';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  handleAuthSession,
  type DocRefLike,
  type DocSnapLike,
  type FirestoreLike,
  type TransactionLike,
} from '../../api/auth';
import type { ApiRequestLike, ApiResponseLike } from '../../api/_lib/http';
import { seedFirestoreCatalog, type SeedFirestoreLike } from '../../scripts/seedFirestoreDbms';

function createMockFirestore(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const store = new Map<string, Record<string, unknown>>(
    Object.entries(initialDocs).map(([k, v]) => [k, structuredClone(v)]),
  );

  const makeRef = (collection: string, id: string): DocRefLike => ({
    id: `${collection}/${id}`,
  });

  const firestore: FirestoreLike = {
    collection(name: string) {
      return {
        doc(id: string) {
          return makeRef(name, id);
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

describe('POST /api/auth/session integration', () => {
  it('rejects non-POST methods with 405', async () => {
    const req: ApiRequestLike = { method: 'GET', headers: {} };
    const mockRes = createMockResponse();

    await handleAuthSession(req, mockRes.res);

    expect(mockRes.getStatus()).toBe(405);
    expect(mockRes.getBody()).toMatchObject({
      ok: false,
      error: { code: 'METHOD_NOT_ALLOWED' },
    });
  });

  it('rejects unauthenticated requests with 401 when Bearer token is missing', async () => {
    const req: ApiRequestLike = { method: 'POST', headers: {} };
    const mockRes = createMockResponse();

    await handleAuthSession(req, mockRes.res);

    expect(mockRes.getStatus()).toBe(401);
    expect(mockRes.getBody()).toMatchObject({
      ok: false,
      error: { code: 'MISSING_AUTH_TOKEN' },
    });
  });

  it('rejects invalid or revoked Firebase tokens with 401', async () => {
    const req: ApiRequestLike = {
      method: 'POST',
      headers: { authorization: 'Bearer bad-token' },
    };
    const mockRes = createMockResponse();
    const verifyIdToken = vi.fn().mockRejectedValue({ code: 'auth/id-token-revoked' });

    await handleAuthSession(req, mockRes.res, { verifyIdToken });

    expect(verifyIdToken).toHaveBeenCalledWith('bad-token', true);
    expect(mockRes.getStatus()).toBe(401);
    expect(mockRes.getBody()).toMatchObject({
      ok: false,
      error: { code: 'TOKEN_REVOKED' },
    });
  });

  it('bootstraps a new player profile, Level 1 progress, and PII-free leaderboard entry', async () => {
    const { firestore, store } = createMockFirestore();
    const req: ApiRequestLike = {
      method: 'POST',
      headers: { authorization: 'Bearer valid-google-token' },
    };
    const mockRes = createMockResponse();
    const verifyIdToken = vi.fn().mockResolvedValue({
      uid: 'google-uid-1',
      email: 'maya@example.com',
      name: 'Maya Dev',
      picture: 'https://example.com/maya.png',
    } as unknown as DecodedIdToken);

    await handleAuthSession(req, mockRes.res, {
      verifyIdToken,
      firestore,
      now: () => new Date('2026-12-07T10:00:00.000Z'),
    });

    expect(mockRes.getStatus()).toBe(200);
    const body = mockRes.getBody();
    expect(body).toMatchObject({
      ok: true,
      data: {
        isNewUser: true,
        user: {
          uid: 'google-uid-1',
          email: 'maya@example.com',
          displayName: 'Maya Dev',
          photoURL: 'https://example.com/maya.png',
        },
        progress: {
          uid: 'google-uid-1',
          totalXp: 0,
          currentLevel: 1,
          currentStage: 1,
          levelStates: {
            '1': { unlocked: true, completed: false },
          },
        },
      },
    });

    const leaderboardDoc = store.get('leaderboardEntries/google-uid-1');
    expect(leaderboardDoc).toBeDefined();
    expect(leaderboardDoc?.displayName).toBe('Maya Dev');
    expect(leaderboardDoc).not.toHaveProperty('email');
  });

  it('restores existing player progress without overwriting saved XP or preferences', async () => {
    const { firestore } = createMockFirestore({
      'users/google-uid-2': {
        uid: 'google-uid-2',
        email: 'liam@example.com',
        displayName: 'Liam Custom',
        photoURL: null,
        preferences: {
          theme: 'dark',
          audio: { musicEnabled: false, sfxEnabled: true, musicVolume: 0.2, sfxVolume: 0.9 },
        },
        createdAt: '2026-11-01T00:00:00.000Z',
        lastLoginAt: '2026-12-01T00:00:00.000Z',
      },
      'userProgress/google-uid-2': {
        uid: 'google-uid-2',
        totalXp: 1250,
        currentLevel: 8,
        currentStage: 2,
        completedLevelsCount: 7,
        bestWpm: 74,
        avgWpm: 68,
        avgAccuracy: 95.2,
        totalSessions: 14,
        totalCharacters: 4200,
        totalErrors: 88,
        totalPracticeTimeMs: 420000,
        currentStreak: 4,
        longestStreak: 6,
        lastDailyCompletedDate: '2026-12-06',
        levelStates: {
          '1': { unlocked: true, completed: true, attempts: 1, bestWpm: 52, bestAccuracy: 95, firstCompletedAt: '2026-11-01T00:10:00.000Z', lastPlayedAt: '2026-11-01T00:10:00.000Z' },
        },
        updatedAt: '2026-12-06T12:00:00.000Z',
      },
    });

    const req: ApiRequestLike = {
      method: 'POST',
      headers: { authorization: 'Bearer valid-existing-token' },
    };
    const mockRes = createMockResponse();
    const verifyIdToken = vi.fn().mockResolvedValue({
      uid: 'google-uid-2',
      email: 'liam@example.com',
      name: 'Liam Google',
      picture: 'https://example.com/liam.png',
    } as unknown as DecodedIdToken);

    await handleAuthSession(req, mockRes.res, {
      verifyIdToken,
      firestore,
      now: () => new Date('2026-12-07T12:00:00.000Z'),
    });

    expect(mockRes.getStatus()).toBe(200);
    expect(mockRes.getBody()).toMatchObject({
      ok: true,
      data: {
        isNewUser: false,
        user: {
          displayName: 'Liam Custom',
          emailVerified: true,
          emailVerifiedAt: '2026-12-07T12:00:00.000Z',
          authProvider: 'google.com',
          photoURL: 'https://example.com/liam.png',
          lastLoginAt: '2026-12-07T12:00:00.000Z',
          preferences: { theme: 'dark' },
        },
        progress: {
          totalXp: 1250,
          currentLevel: 8,
          currentStreak: 4,
        },
      },
    });
  });

  it('rejects unverified email accounts with 403 EMAIL_NOT_VERIFIED before writing any DBMS user record', async () => {
    const { firestore, store } = createMockFirestore();
    const req: ApiRequestLike = {
      method: 'POST',
      headers: { authorization: 'Bearer unverified-email-token' },
    };
    const mockRes = createMockResponse();
    const verifyIdToken = vi.fn().mockResolvedValue({
      uid: 'unverified-uid-1',
      email: 'pending@example.com',
      email_verified: false,
      firebase: { sign_in_provider: 'password' },
    } as unknown as DecodedIdToken);

    await handleAuthSession(req, mockRes.res, { verifyIdToken, firestore });

    expect(mockRes.getStatus()).toBe(403);
    expect(mockRes.getBody()).toMatchObject({
      ok: false,
      error: { code: 'EMAIL_NOT_VERIFIED' },
    });
    expect(store.has('users/unverified-uid-1')).toBe(false);
    expect(store.has('userProgress/unverified-uid-1')).toBe(false);
  });

  it('seeds all 25 levelDefinitions and 20 achievements idempotently into Firestore DBMS', async () => {
    const seededDocs = new Map<string, Record<string, unknown>>();
    const seedDb: SeedFirestoreLike = {
      collection(name: string) {
        return {
          doc(id: string) {
            return {
              async set(data: Record<string, unknown>) {
                seededDocs.set(`${name}/${id}`, structuredClone(data));
              },
            };
          },
        };
      },
    };

    const summary = await seedFirestoreCatalog(seedDb, '2026-12-08T00:00:00.000Z');
    expect(summary).toEqual({ levelsSeeded: 25, achievementsSeeded: 20 });
    expect(seededDocs.has('levelDefinitions/1')).toBe(true);
    expect(seededDocs.has('levelDefinitions/25')).toBe(true);
    expect(seededDocs.get('levelDefinitions/5')?.isBoss).toBe(true);
    expect(seededDocs.has('achievements/first_blood')).toBe(true);
    expect(seededDocs.has('achievements/receipt_sharer')).toBe(true);
  });
});
