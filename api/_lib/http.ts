import { randomUUID } from 'node:crypto';
import type { ApiErrorResponse, ApiMeta, ApiSuccessResponse } from '../../shared/types/player.js';

export interface ApiRequestLike {
  method?: string;
  url?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

export function getRequestPathname(req: ApiRequestLike): string {
  const raw = req.url ?? '/';
  const pathname = raw.split('?')[0] ?? '/';
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

export function getRequestQuery(req: ApiRequestLike): Record<string, string> {
  const result: Record<string, string> = {};

  if (req.url && req.url.includes('?')) {
    const search = req.url.slice(req.url.indexOf('?') + 1);
    const params = new URLSearchParams(search);
    for (const [key, value] of params.entries()) {
      result[key] = value;
    }
  }

  if (req.query) {
    for (const [key, rawVal] of Object.entries(req.query)) {
      const value = Array.isArray(rawVal) ? rawVal[0] : rawVal;
      if (typeof value === 'string') {
        result[key] = value;
      }
    }
  }

  return result;
}

export interface ApiResponseLike {
  status(code: number): ApiResponseLike;
  json(body: unknown): unknown;
  setHeader?(name: string, value: string): unknown;
}

function createMeta(): ApiMeta {
  return {
    requestId: `req_${randomUUID()}`,
    timestamp: new Date().toISOString(),
  };
}

export function sendSuccess<T>(res: ApiResponseLike, data: T, status = 200): void {
  const payload: ApiSuccessResponse<T> = {
    ok: true,
    data,
    meta: createMeta(),
  };
  res.status(status).json(payload);
}

export function sendError(
  res: ApiResponseLike,
  status: number,
  code: string,
  message: string,
  details?: unknown,
  retryable = false,
): void {
  const payload: ApiErrorResponse = {
    ok: false,
    error: {
      code,
      message,
      ...(details !== undefined ? { details } : {}),
      retryable,
    },
    meta: createMeta(),
  };
  res.status(status).json(payload);
}

export function extractBearerToken(req: ApiRequestLike): string | null {
  const rawHeader = req.headers.authorization ?? req.headers.Authorization;
  const headerValue = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (!headerValue) return null;

  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  const token = match?.[1]?.trim();
  return token ? token : null;
}

export function getClientIp(req: ApiRequestLike): string {
  const fwdRaw = req.headers['x-forwarded-for'] ?? req.headers['X-Forwarded-For'];
  const fwd = Array.isArray(fwdRaw) ? fwdRaw[0] : fwdRaw;
  if (typeof fwd === 'string' && fwd.trim()) {
    const first = fwd.split(',')[0]?.trim();
    if (first) return first;
  }

  const realIpRaw = req.headers['x-real-ip'] ?? req.headers['X-Real-IP'];
  const realIp = Array.isArray(realIpRaw) ? realIpRaw[0] : realIpRaw;
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }

  return 'unknown';
}
