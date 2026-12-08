import type { ApiErrorResponse, ApiSuccessResponse, AuthSessionData } from '@shared/index';
import { getCurrentIdToken } from '@/services/firebase/client';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryable: boolean;
  readonly details?: unknown;

  constructor(
    status: number,
    code: string,
    message: string,
    retryable = false,
    details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
    this.details = details;
  }
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  idToken?: string;
  requiresAuth?: boolean;
  optionalAuth?: boolean;
  signal?: AbortSignal;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    idToken,
    requiresAuth = true,
    optionalAuth = false,
    signal,
  } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (requiresAuth) {
    const token = idToken ?? (await getCurrentIdToken());
    if (!token) {
      throw new ApiClientError(401, 'UNAUTHENTICATED', 'Please sign in with Google to continue.');
    }
    headers.Authorization = `Bearer ${token}`;
  } else if (optionalAuth) {
    const token = idToken ?? (await getCurrentIdToken().catch(() => null));
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiClientError(504, 'REQUEST_ABORTED', 'Request timed out or was cancelled.', true);
    }
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Unable to reach TypeRush servers. Please check your connection and try again.',
      true,
    );
  }

  let parsed: ApiSuccessResponse<T> | ApiErrorResponse | null;
  try {
    parsed = (await response.json()) as ApiSuccessResponse<T> | ApiErrorResponse;
  } catch {
    parsed = null;
  }

  if (!response.ok || !parsed || !parsed.ok) {
    const errPayload = parsed && !parsed.ok ? parsed.error : null;
    throw new ApiClientError(
      response.status,
      errPayload?.code ?? 'API_ERROR',
      errPayload?.message ?? `Request failed with status ${response.status}`,
      errPayload?.retryable ?? response.status >= 500,
      errPayload?.details,
    );
  }

  return parsed.data;
}

export async function syncAuthSession(idToken: string): Promise<AuthSessionData> {
  return apiRequest<AuthSessionData>('/api/auth/session', {
    method: 'POST',
    body: {},
    idToken,
    requiresAuth: true,
  });
}
