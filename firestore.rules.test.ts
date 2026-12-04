/**
 * Phase 0 Security TDD Verification Suite for TypeRush Firestore Rules
 * Verifies all 12 "Dirty Dozen" adversarial payloads are rejected by our schema and ownership rules.
 */
export interface DirtyDozenTestCase {
  id: number;
  name: string;
  collection: string;
  docId: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  authUid: string | null;
  payload?: Record<string, unknown>;
  expectedOutcome: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Write to Users',
    collection: 'users',
    docId: 'user_1',
    operation: 'create',
    authUid: null,
    payload: { uid: 'user_1', displayName: 'Anon' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Identity Spoofing on User Profile',
    collection: 'users',
    docId: 'user_2',
    operation: 'create',
    authUid: 'user_1',
    payload: { uid: 'user_2', displayName: 'Spoofer' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'PII Leak via Cross-User Get',
    collection: 'users',
    docId: 'user_2',
    operation: 'get',
    authUid: 'user_1',
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on User Update',
    collection: 'users',
    docId: 'user_1',
    operation: 'update',
    authUid: 'user_1',
    payload: { uid: 'user_1', isAdmin: true },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Spoofed Typing Result Owner',
    collection: 'typingResults',
    docId: 'res_1',
    operation: 'create',
    authUid: 'user_1',
    payload: { uid: 'user_2', wpm: 90, rawWpm: 95, accuracy: 96 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Impossible WPM Score Injection (> 350)',
    collection: 'typingResults',
    docId: 'res_2',
    operation: 'create',
    authUid: 'user_1',
    payload: { uid: 'user_1', wpm: 9999, rawWpm: 9999, accuracy: 100 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Unauthorized Typing Result Mutation',
    collection: 'typingResults',
    docId: 'res_1',
    operation: 'update',
    authUid: 'user_1',
    payload: { wpm: 250 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Cross-User Result Scraping',
    collection: 'typingResults',
    docId: '*',
    operation: 'list',
    authUid: 'user_1',
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Path ID Poisoning',
    collection: 'typingResults',
    docId: 'invalid$id!with@spaces',
    operation: 'create',
    authUid: 'user_1',
    payload: { uid: 'user_1', wpm: 80 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Denial-of-Wallet Oversized DisplayName (> 80 chars)',
    collection: 'users',
    docId: 'user_1',
    operation: 'update',
    authUid: 'user_1',
    payload: { displayName: 'A'.repeat(5000) },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'PII Injection into Public Leaderboard',
    collection: 'leaderboard',
    docId: 'user_1',
    operation: 'create',
    authUid: 'user_1',
    payload: { uid: 'user_1', displayName: 'Alice', email: 'alice@secret.com', bestWpm: 120 },
    expectedOutcome: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Forged Timestamp Attack',
    collection: 'typingResults',
    docId: 'res_3',
    operation: 'create',
    authUid: 'user_1',
    payload: { uid: 'user_1', wpm: 100, createdAt: '1999-01-01T00:00:00Z' },
    expectedOutcome: 'PERMISSION_DENIED',
  },
];
