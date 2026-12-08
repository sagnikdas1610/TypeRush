import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  handleAiRequest,
  type AiCollectionLike,
  type AiFirestoreLike,
  type AiQueryDocSnapLike,
  type AiQueryLike,
} from '../../api/ai';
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
  GeminiServiceError,
  generatePassageWithGemini,
  type GeminiClientLike,
} from '../../api/_lib/geminiClient';
import type { ApiResponseLike } from '../../api/_lib/http';
import { resetRateLimitsForTests } from '../../api/_lib/rateLimit';

function createSharedMockDb(initialDocs: Record<string, Record<string, unknown>> = {}) {
  const store = new Map<string, Record<string, unknown>>(
    Object.entries(initialDocs).map(([k, v]) => [k, structuredClone(v)]),
  );

  const makeAiQuery = (collectionName: string, limitCount?: number): AiQueryLike => ({
    where() {
      return this;
    },
    orderBy() {
      return this;
    },
    limit(n: number) {
      return makeAiQuery(collectionName, n);
    },
    async get() {
      const docs: AiQueryDocSnapLike[] = [];
      for (const [k, v] of store.entries()) {
        if (k.startsWith(`${collectionName}/`)) {
          docs.push({
            id: k.slice(collectionName.length + 1),
            data: () => structuredClone(v),
          });
        }
      }
      return { docs: limitCount !== undefined ? docs.slice(0, limitCount) : docs };
    },
  });

  const aiFirestore: AiFirestoreLike = {
    collection(name: string): AiCollectionLike {
      return {
        ...makeAiQuery(name),
        doc(id: string) {
          return {
            id,
            async set(data: Record<string, unknown>) {
              store.set(`${name}/${id}`, structuredClone(data));
            },
          };
        },
      };
    },
  };

  const makeGameQuery = (collectionName: string): QueryLike => ({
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

  const gameFirestore: GameFirestoreLike = {
    collection(name: string): CollectionHandleLike {
      return {
        ...makeGameQuery(name),
        doc(id: string): DocHandleLike {
          const fullPath = `${name}/${id}`;
          return {
            id: fullPath,
            async get() {
              const data = store.get(fullPath);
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

  return { store, aiFirestore, gameFirestore };
}

function createMockResponse() {
  let statusCode = 200;
  let body: unknown = null;
  const headers: Record<string, string> = {};

  const res: ApiResponseLike = {
    status(code: number) {
      statusCode = code;
      return res;
    },
    json(payload: unknown) {
      body = payload;
      return payload;
    },
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
  };

  return {
    res,
    headers,
    getStatus: () => statusCode,
    getBody: () => body as { ok: boolean; data?: Record<string, unknown>; error?: { code: string } },
  };
}

const verifyToken = vi.fn().mockResolvedValue({
  uid: 'uid-ai-1',
  email: 'ai@example.com',
  name: 'AI Player',
  picture: null,
} as unknown as DecodedIdToken);

describe('Phase 08 Gemini AI APIs & Server Binding', () => {
  beforeEach(() => {
    resetRateLimitsForTests();
  });

  it('rejects unauthenticated and invalid AI generation requests', async () => {
    const unauthRes = createMockResponse();
    await handleAiRequest(
      { method: 'POST', url: '/api/ai/generate-passage', headers: {}, body: {} },
      unauthRes.res,
    );
    expect(unauthRes.getStatus()).toBe(401);

    const { aiFirestore } = createSharedMockDb();
    const invalidRes = createMockResponse();
    await handleAiRequest(
      {
        method: 'POST',
        url: '/api/ai/generate-passage',
        headers: { authorization: 'Bearer valid' },
        body: { mode: 'ai_my_choice', topic: 'X' },
      },
      invalidRes.res,
      { verifyIdToken: verifyToken, firestore: aiFirestore },
    );
    expect(invalidRes.getStatus()).toBe(400);
    expect(invalidRes.getBody().error?.code).toBe('VALIDATION_ERROR');
  });

  it('generates passages with Gemini client, normalizes typography, avoids recent topics, and stores passageHistory', async () => {
    const { store, aiFirestore, gameFirestore } = createSharedMockDb({
      'passageHistory/psg-old': {
        uid: 'uid-ai-1',
        topic: 'Quantum Computing',
        createdAt: '2026-12-06T00:00:00.000Z',
      },
      'userProgress/uid-ai-1': {
        uid: 'uid-ai-1',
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
        levelStates: {},
        updatedAt: '2026-12-07T00:00:00.000Z',
      },
      'leaderboardEntries/uid-ai-1': {
        uid: 'uid-ai-1',
        totalXp: 0,
        completedLevelsCount: 0,
        bestWpm: 0,
        currentStage: 1,
      },
    });

    const mockClient: GeminiClientLike = {
      async generateContent({ contents }) {
        expect(contents).toContain('Quantum Computing');
        return {
          text: JSON.stringify({
            title: 'Pythonic Concurrency',
            topic: 'Python Programming',
            writingStyle: 'technical',
            language: 'English',
            passage:
              '“Python’s async runtime” — built around event loops — lets engineers coordinate thousands of concurrent network tasks cleanly.',
          }),
        };
      },
    };

    const genRes = createMockResponse();
    await handleAiRequest(
      {
        method: 'POST',
        url: '/api/ai/generate-passage',
        headers: { authorization: 'Bearer valid' },
        body: {
          mode: 'ai_my_choice',
          topic: 'Python Programming',
          difficulty: 'advanced',
          length: 'medium',
          writingStyle: 'technical',
          language: 'English',
        },
      },
      genRes.res,
      {
        verifyIdToken: verifyToken,
        firestore: aiFirestore,
        generatePassage: (req, topics) =>
          generatePassageWithGemini(req, topics, {
            env: { apiKey: 'test-key', model: 'gemini-3.8-flash', timeoutMs: 5000 },
            client: mockClient,
          }),
        now: () => new Date('2026-12-07T12:00:00.000Z'),
      },
    );

    expect(genRes.getStatus()).toBe(200);
    const passageData = genRes.getBody().data!;
    expect(passageData.modelUsed).toBe('gemini-3.8-flash');
    expect(passageData.passageText).toContain('"Python\'s async runtime" -- built around event loops --');
    const passageId = String(passageData.passageId);
    const passageText = String(passageData.passageText);
    expect(store.has(`passageHistory/${passageId}`)).toBe(true);

    // Start & complete AI session bound to server-stored passageId
    const startRes = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/start',
        headers: { authorization: 'Bearer valid' },
        body: { mode: 'ai_my_choice', passageId },
      },
      startRes.res,
      {
        verifyIdToken: verifyToken,
        firestore: gameFirestore,
        now: () => new Date('2026-12-07T12:00:10.000Z'),
      },
    );
    expect(startRes.getStatus()).toBe(201);
    const sessionId = String(startRes.getBody().data?.sessionId);

    const completeRes = createMockResponse();
    await handleGameRequest(
      {
        method: 'POST',
        url: '/api/game/complete',
        headers: { authorization: 'Bearer valid' },
        body: {
          sessionId,
          typedText: passageText,
          clientElapsedMs: 25000,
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
        firestore: gameFirestore,
        now: () => new Date('2026-12-07T12:00:35.000Z'),
      },
    );

    expect(completeRes.getStatus()).toBe(200);
    expect(completeRes.getBody().data?.passed).toBe(true);
    expect(Number(completeRes.getBody().data?.totalXpAwarded)).toBeGreaterThanOrEqual(50);
  });

  it('handles Gemini timeouts (504) and invalid outputs (502) truthfully without silent static fallback', async () => {
    const { aiFirestore } = createSharedMockDb();

    const timeoutRes = createMockResponse();
    await handleAiRequest(
      {
        method: 'POST',
        url: '/api/ai/generate-passage',
        headers: { authorization: 'Bearer valid' },
        body: { mode: 'ai_choice', difficulty: 'intermediate', length: 'short' },
      },
      timeoutRes.res,
      {
        verifyIdToken: verifyToken,
        firestore: aiFirestore,
        generatePassage: async () => {
          throw new GeminiServiceError(504, 'AI_TIMEOUT', 'Gemini timed out after 15s.', true);
        },
      },
    );
    expect(timeoutRes.getStatus()).toBe(504);
    expect(timeoutRes.getBody().error?.code).toBe('AI_TIMEOUT');

    const badJsonClient: GeminiClientLike = {
      async generateContent() {
        return { text: 'not valid json {' };
      },
    };
    const badRes = createMockResponse();
    await handleAiRequest(
      {
        method: 'POST',
        url: '/api/ai/generate-passage',
        headers: { authorization: 'Bearer valid' },
        body: {
          mode: 'ai_custom',
          customPrompt: 'Write about distributed caching and system reliability.',
          difficulty: 'advanced',
          length: 'medium',
        },
      },
      badRes.res,
      {
        verifyIdToken: verifyToken,
        firestore: aiFirestore,
        generatePassage: (req, topics) =>
          generatePassageWithGemini(req, topics, {
            env: { apiKey: 'test-key', model: 'gemini-3.8-flash', timeoutMs: 5000 },
            client: badJsonClient,
          }),
      },
    );
    expect(badRes.getStatus()).toBe(502);
    expect(badRes.getBody().error?.code).toBe('AI_INVALID_RESPONSE');
  });

  it('enforces per-user AI rate limiting with 429 RATE_LIMITED', async () => {
    const { aiFirestore } = createSharedMockDb();
    const generatePassage = vi.fn().mockResolvedValue({
      title: 'Test',
      topic: 'AI',
      writingStyle: 'informative',
      language: 'English',
      passageText: 'Clean typing practice sentence with enough characters to pass validation.',
      wordCount: 11,
      modelUsed: 'gemini-3.8-flash',
    });

    for (let i = 0; i < 10; i += 1) {
      const okRes = createMockResponse();
      await handleAiRequest(
        {
          method: 'POST',
          url: '/api/ai/generate-passage',
          headers: { authorization: 'Bearer valid' },
          body: { mode: 'ai_choice', difficulty: 'beginner', length: 'short' },
        },
        okRes.res,
        { verifyIdToken: verifyToken, firestore: aiFirestore, generatePassage },
      );
      expect(okRes.getStatus()).toBe(200);
    }

    const blockedRes = createMockResponse();
    await handleAiRequest(
      {
        method: 'POST',
        url: '/api/ai/generate-passage',
        headers: { authorization: 'Bearer valid' },
        body: { mode: 'ai_choice', difficulty: 'beginner', length: 'short' },
      },
      blockedRes.res,
      { verifyIdToken: verifyToken, firestore: aiFirestore, generatePassage },
    );
    expect(blockedRes.getStatus()).toBe(429);
    expect(blockedRes.getBody().error?.code).toBe('RATE_LIMITED');
  });

  it('computes adaptive difficulty using baseline rules and Gemini coaching', async () => {
    const { aiFirestore } = createSharedMockDb({
      'typingSessions/s1': { uid: 'uid-ai-1', status: 'completed', netWpm: 72, accuracy: 96, totalErrors: 4, totalChars: 200, passed: true },
      'typingSessions/s2': { uid: 'uid-ai-1', status: 'completed', netWpm: 76, accuracy: 97, totalErrors: 3, totalChars: 200, passed: true },
    });

    const recRes = createMockResponse();
    await handleAiRequest(
      {
        method: 'POST',
        url: '/api/ai/recommend-difficulty',
        headers: { authorization: 'Bearer valid' },
        body: {},
      },
      recRes.res,
      {
        verifyIdToken: verifyToken,
        firestore: aiFirestore,
        generateAdaptiveCoaching: async () => ({
          suggestedFocus: 'Technical punctuation & long-form rhythm',
          rationale: 'Your 74 WPM average and 96.5% accuracy qualify you for Expert long passages.',
          modelUsed: 'gemini-3.8-flash',
        }),
      },
    );

    expect(recRes.getStatus()).toBe(200);
    expect(recRes.getBody().data).toMatchObject({
      recommendedDifficulty: 'expert',
      recommendedLength: 'long',
      source: 'gemini_ai',
      modelUsed: 'gemini-3.8-flash',
    });
  });
});
