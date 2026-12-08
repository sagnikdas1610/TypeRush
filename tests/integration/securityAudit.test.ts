import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { describe, expect, it, vi } from 'vitest';
import { handleAiRequest } from '../../api/ai';
import { handleAuthSession } from '../../api/auth';
import { handleDailyRequest } from '../../api/daily';
import { handleGameRequest, type GameFirestoreLike } from '../../api/game';
import { handlePlayerRequest } from '../../api/player';
import { handleReceiptsRequest } from '../../api/receipts';
import { handleSocialRequest } from '../../api/social';
import type { ApiResponseLike } from '../../api/_lib/http';

const ROOT_DIR = resolve(import.meta.dirname, '../..');

function collectFilesRecursive(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      out.push(...collectFilesRecursive(full));
    } else if (/\.(ts|tsx|js|jsx|css|html)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

function createStubDb(): GameFirestoreLike {
  const docHandle = (path: string) => ({
    id: path,
    async get() {
      return { id: path.split('/').pop() ?? path, exists: false, data: () => undefined };
    },
  });
  return {
    collection(name: string) {
      return {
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
          return { docs: [] };
        },
        doc(id: string) {
          return docHandle(`${name}/${id}`);
        },
      };
    },
    async runTransaction(fn) {
      return fn({
        async get(ref) {
          return ref.get();
        },
        set() {},
      });
    },
  };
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

describe('Phase 15 Security & Configuration Audit', () => {
  it('verifies client src/ contains zero server secrets or firebase-admin imports', () => {
    const srcFiles = collectFilesRecursive(join(ROOT_DIR, 'src'));
    expect(srcFiles.length).toBeGreaterThan(20);

    const forbidden = /\b(GEMINI_API_KEY|FIREBASE_PRIVATE_KEY|FIREBASE_CLIENT_EMAIL|firebase-admin)\b/;
    const hits: string[] = [];

    for (const file of srcFiles) {
      const text = readFileSync(file, 'utf8');
      if (forbidden.test(text)) {
        hits.push(file);
      }
    }

    expect(hits).toEqual([]);
  });

  it('verifies .gitignore, .env.example, firestore.rules, firestore.indexes.json, and vercel.json security posture', () => {
    const gitignore = readFileSync(join(ROOT_DIR, '.gitignore'), 'utf8');
    expect(gitignore).toContain('.env.local');
    expect(gitignore).toContain('.env');
    expect(gitignore).toContain('serviceAccountKey.json');

    const envExample = readFileSync(join(ROOT_DIR, '.env.example'), 'utf8');
    expect(envExample).toMatch(/^GEMINI_API_KEY=\s*$/m);
    expect(envExample).toMatch(/^FIREBASE_PRIVATE_KEY=\s*$/m);

    const rules = readFileSync(join(ROOT_DIR, 'firestore.rules'), 'utf8');
    expect(rules).toContain('allow read, write: if false;');
    expect(rules).toContain('match /dailyChallenges/{dateKey}');
    expect(rules).toContain('match /receiptBySession/{docId}');
    expect(rules).toContain('match /rateLimits/{docId}');
    expect(rules).not.toMatch(/allow\s+write\s*:\s*if\s+true/);
    expect(rules).not.toMatch(/allow\s+write\s*:\s*if\s+isSignedIn/);

    const indexes = JSON.parse(readFileSync(join(ROOT_DIR, 'firestore.indexes.json'), 'utf8')) as {
      indexes: Array<{ collectionGroup: string }>;
    };
    const indexedCollections = new Set(indexes.indexes.map((idx) => idx.collectionGroup));
    expect(indexedCollections.has('typingSessions')).toBe(true);
    expect(indexedCollections.has('userAchievements')).toBe(true);
    expect(indexedCollections.has('passageHistory')).toBe(true);
    expect(indexedCollections.has('dailyCompletions')).toBe(true);
    expect(indexedCollections.has('receipts')).toBe(true);
    expect(indexedCollections.has('leaderboardEntries')).toBe(true);

    const vercelConfig = JSON.parse(readFileSync(join(ROOT_DIR, 'vercel.json'), 'utf8')) as {
      headers: Array<{ headers: Array<{ key: string; value: string }> }>;
    };
    const headerKeys = vercelConfig.headers[0]?.headers.map((h) => h.key) ?? [];
    expect(headerKeys).toContain('X-Content-Type-Options');
    expect(headerKeys).toContain('X-Frame-Options');
    expect(headerKeys).toContain('Referrer-Policy');
    expect(headerKeys).toContain('Permissions-Policy');
    expect(headerKeys).toContain('Strict-Transport-Security');
  });

  it('requires authentication across all protected API modules', async () => {
    const db = createStubDb();

    const authRes = createMockRes();
    await handleAuthSession(
      { method: 'POST', url: '/api/auth/session', headers: {} },
      authRes.res,
      { firestore: db as unknown as never },
    );
    expect(authRes.getStatus()).toBe(401);

    const playerRes = createMockRes();
    await handlePlayerRequest(
      { method: 'GET', url: '/api/player/profile', headers: {} },
      playerRes.res,
      { firestore: db },
    );
    expect(playerRes.getStatus()).toBe(401);

    const gameRes = createMockRes();
    await handleGameRequest(
      { method: 'GET', url: '/api/game/levels', headers: {} },
      gameRes.res,
      { firestore: db },
    );
    expect(gameRes.getStatus()).toBe(401);

    const aiRes = createMockRes();
    await handleAiRequest(
      { method: 'POST', url: '/api/ai/recommend-difficulty', headers: {} },
      aiRes.res,
      { firestore: db as unknown as never },
    );
    expect(aiRes.getStatus()).toBe(401);

    const dailyRes = createMockRes();
    await handleDailyRequest(
      { method: 'GET', url: '/api/daily-challenges/today', headers: {} },
      dailyRes.res,
      { firestore: db },
    );
    expect(dailyRes.getStatus()).toBe(401);

    const receiptPostRes = createMockRes();
    await handleReceiptsRequest(
      { method: 'POST', url: '/api/receipts', headers: {}, body: { sessionId: 's1' } },
      receiptPostRes.res,
      { firestore: db },
    );
    expect(receiptPostRes.getStatus()).toBe(401);

    const socialRes = createMockRes();
    await handleSocialRequest(
      { method: 'GET', url: '/api/achievements', headers: {} },
      socialRes.res,
      { firestore: db as unknown as never },
    );
    expect(socialRes.getStatus()).toBe(401);
  });

  it('enforces per-UID and per-IP rate limits with 429 and Retry-After across game, daily, and receipts APIs', async () => {
    const db = createStubDb();
    const fixedNow = () => new Date('2026-12-07T20:00:00.000Z');
    const verifyFor = (uid: string) =>
      vi.fn(async () => ({ uid, email: `${uid}@example.com` }) as unknown as DecodedIdToken);

    // 1. Game write limit: 30/min per UID
    const gameUid = `uid-sec-game-${Date.now()}`;
    for (let i = 0; i < 30; i += 1) {
      const ok = createMockRes();
      await handleGameRequest(
        {
          method: 'POST',
          url: '/api/game/start',
          headers: { authorization: 'Bearer tok' },
          body: {},
        },
        ok.res,
        { firestore: db, verifyIdToken: verifyFor(gameUid), now: fixedNow },
      );
      expect(ok.getStatus()).not.toBe(429);
    }
    const gameLimited = createMockRes();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer tok' },
        body: {},
      },
      gameLimited.res,
      { firestore: db, verifyIdToken: verifyFor(gameUid), now: fixedNow },
    );
    expect(gameLimited.getStatus()).toBe(429);
    expect(gameLimited.headers['Retry-After']).toBeDefined();

    // 2. Daily write limit: 15/min per UID
    const dailyUid = `uid-sec-daily-${Date.now()}`;
    for (let i = 0; i < 15; i += 1) {
      const ok = createMockRes();
      await handleDailyRequest(
        {
          method: 'POST',
          url: '/api/daily-challenges/complete',
          headers: { authorization: 'Bearer tok' },
          body: {},
        },
        ok.res,
        { firestore: db, verifyIdToken: verifyFor(dailyUid), now: fixedNow },
      );
      expect(ok.getStatus()).not.toBe(429);
    }
    const dailyLimited = createMockRes();
    await handleDailyRequest(
      {
        method: 'POST',
        url: '/api/daily-challenges/complete',
        headers: { authorization: 'Bearer tok' },
        body: {},
      },
      dailyLimited.res,
      { firestore: db, verifyIdToken: verifyFor(dailyUid), now: fixedNow },
    );
    expect(dailyLimited.getStatus()).toBe(429);

    // 3. Public receipt GET limit: 60/min per IP
    const ipHeader = { 'x-forwarded-for': '198.51.100.77, 10.0.0.1' };
    for (let i = 0; i < 60; i += 1) {
      const ok = createMockRes();
      await handleReceiptsRequest(
        { method: 'GET', url: '/api/receipts/tr_missing', headers: ipHeader },
        ok.res,
        { firestore: db, now: fixedNow },
      );
      expect(ok.getStatus()).toBe(404);
    }
    const publicLimited = createMockRes();
    await handleReceiptsRequest(
      { method: 'GET', url: '/api/receipts/tr_missing', headers: ipHeader },
      publicLimited.res,
      { firestore: db, now: fixedNow },
    );
    expect(publicLimited.getStatus()).toBe(429);
    expect(publicLimited.headers['X-RateLimit-Limit']).toBe('60');
  });
});
