# TypeRush Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation (`/users/{userId}`)**: Contains user `email` and private `settings`. Only the authenticated document owner (`request.auth.uid == userId`) can `get`, `create`, or `update` their user document. Listing all users is strictly forbidden (`allow list: if false`).
2. **Private Typing Results (`/typingResults/{resultId}`)**: A typing result belongs exclusively to `uid == request.auth.uid`. It must have valid bounded telemetry (`wpm <= 350`, `rawWpm <= 400`, `accuracy >= 0 && accuracy <= 100`, `correctCharacters == int`, `duration in [15, 30, 60, 120]` or up to `3600` for endless). Once created, typing results are immutable (`allow update, delete: if false`). `allow list` strictly enforces `resource.data.uid == request.auth.uid`.
3. **Private Daily Activity (`/dailyActivity/{activityId}`)**: Tracks daily practice totals (`testsCompleted`, `practiceTime`, `wordsTyped`) for `uid == request.auth.uid`. `allow get, list` requires `resource.data.uid == request.auth.uid`.
4. **Public Opt-In Leaderboard (`/leaderboard/{userId}`)**: Isolates public display rankings (`displayName`, `bestWpm`, `averageAccuracy`, `testsCompleted`, `optedIn`) without `email` or PII. Only the authenticated owner (`request.auth.uid == userId`) can create, update, or delete their leaderboard record, and mathematical boundaries (`bestWpm > 0 && bestWpm <= 350`, `averageAccuracy >= 0 && averageAccuracy <= 100`, `testsCompleted >= 1`) are enforced. `allow list, get` requires `isSignedIn() && resource.data.optedIn == true`.
5. **Temporal & Schema Integrity**: Every write validates exact key sets via `keys().hasAll(...)` and `keys().hasOnly(...)`, enforces string `.size()` limits, checks `isValidId()`, and verifies server timestamps (`request.time`).

## 2. The "Dirty Dozen" Payloads
1. **Unauthenticated Write**: Creating `/users/user_1` with `auth = null`.
2. **Identity Spoofing on User Profile**: Creating `/users/user_2` while authenticated as `user_1`.
3. **PII Leak via User Read**: Reading `/users/user_2` while authenticated as `user_1`.
4. **Shadow Field Injection on User Update**: Updating `/users/user_1` with extra key `{ isAdmin: true }`.
5. **Spoofed Typing Result Owner**: Creating `/typingResults/res_1` with `uid: "user_2"` while signed in as `user_1`.
6. **Impossible WPM Score Injection**: Creating `/typingResults/res_2` with `wpm: 9999` (exceeds physical human & mathematical limit `<= 350`).
7. **Unauthorized Result Mutation**: Attempting to update an existing `/typingResults/res_1` document to inflate `wpm`.
8. **Cross-User Result Scraping**: Listing `/typingResults` without filtering `resource.data.uid == request.auth.uid`.
9. **Path ID Poisoning**: Creating `/typingResults/invalid$id!with@spaces` that violates `^[a-zA-Z0-9_\-]+$`.
10. **Denial-of-Wallet Oversized String**: Updating `displayName` in `/users/user_1` with a 5,000-character string (`> 80`).
11. **PII Injection into Public Leaderboard**: Attempting to write `email: "victim@example.com"` into `/leaderboard/user_1`.
12. **Forged Timestamp Attack**: Creating `/typingResults/res_3` with a past or future client timestamp instead of `request.time`.
