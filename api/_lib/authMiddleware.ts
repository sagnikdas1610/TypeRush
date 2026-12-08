import type { DecodedIdToken } from 'firebase-admin/auth';
import { getAdminAuth } from './firebaseAdmin.js';
import { extractBearerToken, type ApiRequestLike } from './http.js';

export interface AuthenticatedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  authProvider: string;
  name: string | null;
  picture: string | null;
}

export class AuthError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
    this.code = code;
  }
}

export type VerifyIdTokenFn = (token: string, checkRevoked?: boolean) => Promise<DecodedIdToken>;

export async function verifyRequestAuth(
  req: ApiRequestLike,
  verifyIdTokenFn?: VerifyIdTokenFn,
): Promise<AuthenticatedUser> {
  const token = extractBearerToken(req);
  if (!token) {
    throw new AuthError(401, 'MISSING_AUTH_TOKEN', 'Authentication token is required.');
  }

  let decoded: DecodedIdToken;
  try {
    const verifier =
      verifyIdTokenFn ?? ((t: string, checkRevoked = true) => getAdminAuth().verifyIdToken(t, checkRevoked));
    decoded = await verifier(token, true);
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    if (code === 'auth/id-token-revoked') {
      throw new AuthError(401, 'TOKEN_REVOKED', 'Your session has been revoked. Please sign in again.');
    }
    if (code === 'auth/id-token-expired') {
      throw new AuthError(401, 'TOKEN_EXPIRED', 'Your session expired. Please sign in again.');
    }
    throw new AuthError(401, 'INVALID_AUTH_TOKEN', 'Invalid or unauthorized Firebase ID token.');
  }

  if (!decoded.uid || !decoded.email) {
    throw new AuthError(
      401,
      'GOOGLE_ACCOUNT_REQUIRED',
      'A verified account with an email address is required.',
    );
  }

  const strictlyRequiresVerifiedClaim = verifyIdTokenFn === undefined;
  if (
    decoded.email_verified === false ||
    (strictlyRequiresVerifiedClaim && decoded.email_verified !== true)
  ) {
    throw new AuthError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Please verify your email address before accessing TypeRush.',
    );
  }

  const firebaseMeta = decoded.firebase as { sign_in_provider?: unknown } | undefined;
  const authProvider =
    typeof firebaseMeta?.sign_in_provider === 'string' && firebaseMeta.sign_in_provider.trim()
      ? firebaseMeta.sign_in_provider.trim()
      : 'google.com';

  return {
    uid: decoded.uid,
    email: decoded.email,
    emailVerified: true,
    authProvider,
    name: typeof decoded.name === 'string' && decoded.name.trim() ? decoded.name.trim() : null,
    picture: typeof decoded.picture === 'string' && decoded.picture.trim() ? decoded.picture.trim() : null,
  };
}
