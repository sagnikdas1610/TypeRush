import type { IncomingMessage, ServerResponse } from 'node:http';
import { loadEnv, type Plugin } from 'vite';
import type { ApiRequestLike, ApiResponseLike } from '../api/_lib/http';

function createDevMemoryStore() {
  const store = new Map<string, Record<string, unknown>>([
    [
      'leaderboardEntries/seed-1',
      {
        uid: 'seed-1',
        displayName: 'NovaKey',
        photoURL: null,
        totalXp: 3450,
        completedLevelsCount: 18,
        bestWpm: 92,
        currentStage: 4,
        updatedAt: '2026-12-07T08:00:00.000Z',
      },
    ],
    [
      'leaderboardEntries/seed-2',
      {
        uid: 'seed-2',
        displayName: 'ByteSprint',
        photoURL: null,
        totalXp: 2100,
        completedLevelsCount: 12,
        bestWpm: 76,
        currentStage: 3,
        updatedAt: '2026-12-07T08:00:00.000Z',
      },
    ],
    [
      'leaderboardEntries/seed-3',
      {
        uid: 'seed-3',
        displayName: 'EchoType',
        photoURL: null,
        totalXp: 850,
        completedLevelsCount: 5,
        bestWpm: 58,
        currentStage: 1,
        updatedAt: '2026-12-07T08:00:00.000Z',
      },
    ],
  ]);

  const makeQuery = (
    collectionName: string,
    filters: Array<{ field: string; value: unknown }> = [],
    sortField: string | null = null,
    sortDir: 'asc' | 'desc' = 'desc',
    limitNum: number | null = null,
  ) => ({
    where(field: string, _op: string, value: unknown) {
      return makeQuery(collectionName, [...filters, { field, value }], sortField, sortDir, limitNum);
    },
    orderBy(field: string, direction: 'asc' | 'desc' = 'desc') {
      return makeQuery(collectionName, filters, field, direction, limitNum);
    },
    limit(n: number) {
      return makeQuery(collectionName, filters, sortField, sortDir, n);
    },
    async get() {
      let docs: Array<{
        id: string;
        exists: boolean;
        data(): Record<string, unknown> | undefined;
      }> = [];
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
          const av = a.data()?.[sortField];
          const bv = b.data()?.[sortField];
          if (typeof av === 'number' && typeof bv === 'number') {
            return sortDir === 'desc' ? bv - av : av - bv;
          }
          return sortDir === 'desc'
            ? String(bv ?? '').localeCompare(String(av ?? ''))
            : String(av ?? '').localeCompare(String(bv ?? ''));
        });
      }
      if (limitNum !== null) {
        docs = docs.slice(0, limitNum);
      }
      return { docs };
    },
  });

  return {
    collection(name: string) {
      return {
        ...makeQuery(name),
        doc(id: string) {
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
            async set(data: Record<string, unknown>) {
              store.set(path, structuredClone(data));
            },
          };
        },
      };
    },
    async runTransaction<T>(
      fn: (tx: {
        get: (ref: { id: string }) => Promise<{
          id: string;
          exists: boolean;
          data(): Record<string, unknown> | undefined;
        }>;
        set: (
          ref: { id: string },
          data: Record<string, unknown>,
          options?: { merge?: boolean },
        ) => void;
      }) => Promise<T>,
    ): Promise<T> {
      const staged = new Map<string, Record<string, unknown>>();
      const tx = {
        async get(ref: { id: string }) {
          const data = staged.get(ref.id) ?? store.get(ref.id);
          return {
            id: ref.id.split('/').pop() ?? ref.id,
            exists: data !== undefined,
            data: () => (data ? structuredClone(data) : undefined),
          };
        },
        set(
          ref: { id: string },
          data: Record<string, unknown>,
          options?: { merge?: boolean },
        ) {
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
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return undefined;
  }
}

export function devLocalApiPlugin(): Plugin {
  const firestore = createDevMemoryStore();
  const verifyIdToken = async (token: string) => {
    if (token !== 'dev-local-guest-token') {
      throw new Error('Invalid local guest token');
    }
    return {
      uid: 'guest-local-1',
      email: 'guest@typerush.local',
      email_verified: true,
      firebase: { sign_in_provider: 'google.com' },
      name: 'Guest Racer',
      picture: null,
    } as never;
  };

  return {
    name: 'typerush-dev-local-api',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      for (const key of ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_TIMEOUT_MS'] as const) {
        if (env[key] && !process.env[key]) {
          process.env[key] = env[key];
        }
      }

      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next) => {
        const url = req.url ?? '/';
        if (!url.startsWith('/api/')) {
          next();
          return;
        }

        void (async () => {
          try {
            const body =
              req.method === 'POST' || req.method === 'PATCH'
                ? await readJsonBody(req)
                : undefined;

            const apiReq: ApiRequestLike = {
              method: req.method,
              url,
              headers: req.headers as Record<string, string | string[] | undefined>,
              body,
            };

            const apiRes: ApiResponseLike = {
              setHeader(name, value) {
                res.setHeader(name, value);
              },
              status(code) {
                res.statusCode = code;
                return apiRes;
              },
              json(payload) {
                if (!res.headersSent) {
                  res.setHeader('Content-Type', 'application/json; charset=utf-8');
                }
                res.end(JSON.stringify(payload));
              },
            };

            const path = url.split('?')[0] ?? '/';
            const deps = {
              verifyIdToken,
              firestore: firestore as never,
            };

            if (path.startsWith('/api/auth/')) {
              const mod = (await server.ssrLoadModule('/api/auth.ts')) as {
                handleAuthSession: (a: ApiRequestLike, b: ApiResponseLike, d: unknown) => Promise<void>;
              };
              await mod.handleAuthSession(apiReq, apiRes, deps);
              return;
            }
            if (path.startsWith('/api/player/') || path === '/api/statistics') {
              const mod = (await server.ssrLoadModule('/api/player.ts')) as {
                handlePlayerRequest: (a: ApiRequestLike, b: ApiResponseLike, d: unknown) => Promise<void>;
              };
              await mod.handlePlayerRequest(apiReq, apiRes, deps);
              return;
            }
            if (path.startsWith('/api/game/')) {
              const mod = (await server.ssrLoadModule('/api/game.ts')) as {
                handleGameRequest: (a: ApiRequestLike, b: ApiResponseLike, d: unknown) => Promise<void>;
              };
              await mod.handleGameRequest(apiReq, apiRes, deps);
              return;
            }
            if (path.startsWith('/api/daily-challenges/')) {
              const mod = (await server.ssrLoadModule('/api/daily.ts')) as {
                handleDailyRequest: (a: ApiRequestLike, b: ApiResponseLike, d: unknown) => Promise<void>;
              };
              await mod.handleDailyRequest(apiReq, apiRes, deps);
              return;
            }
            if (path.startsWith('/api/receipts')) {
              const mod = (await server.ssrLoadModule('/api/receipts.ts')) as {
                handleReceiptsRequest: (a: ApiRequestLike, b: ApiResponseLike, d: unknown) => Promise<void>;
              };
              await mod.handleReceiptsRequest(apiReq, apiRes, deps);
              return;
            }
            if (path.startsWith('/api/ai/')) {
              const mod = (await server.ssrLoadModule('/api/ai.ts')) as {
                handleAiRequest: (a: ApiRequestLike, b: ApiResponseLike, d: unknown) => Promise<void>;
              };
              await mod.handleAiRequest(apiReq, apiRes, deps);
              return;
            }
            if (path === '/api/achievements' || path === '/api/leaderboard') {
              const mod = (await server.ssrLoadModule('/api/social.ts')) as {
                handleSocialRequest: (a: ApiRequestLike, b: ApiResponseLike, d: unknown) => Promise<void>;
              };
              await mod.handleSocialRequest(apiReq, apiRes, deps);
              return;
            }

            apiRes.status(404).json({
              ok: false,
              error: { code: 'NOT_FOUND', message: `Unknown API path: ${path}`, retryable: false },
            });
          } catch (err) {
            console.error('[devLocalApiPlugin] Error handling local API request:', err);
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json; charset=utf-8');
            }
            res.end(
              JSON.stringify({
                ok: false,
                error: { code: 'DEV_API_ERROR', message: 'Local dev API error', retryable: true },
              }),
            );
          }
        })();
      });
    },
  };
}
