# TypeRush 2.0 — Backend API Design

## 1. Global API Conventions

- **Base Path:** `/api`
- **Transport & Format:** HTTPS JSON (`Content-Type: application/json`).
- **Authentication:** Every protected endpoint requires `Authorization: Bearer <Firebase_ID_Token>` verified on the server via `admin.auth().verifyIdToken(token, true)`.
- **Validation:** Every request body and query string is parsed with **Zod** (`safeParse`). Unknown fields are stripped; invalid payloads return `400 Bad Request`.
- **Standard Success Envelope:**
  ```json
  {
    "ok": true,
    "data": {},
    "meta": { "requestId": "req_...", "timestamp": "2026-12-06T18:00:00.000Z" }
  }
  ```
- **Standard Error Envelope:**
  ```json
  {
    "ok": false,
    "error": {
      "code": "VALIDATION_ERROR",
      "message": "Human-readable explanation",
      "details": {},
      "retryable": false
    }
  }
  ```
- **HTTP Status Codes:** `200 OK`, `201 Created`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `429 Too Many Requests`, `500 Internal Error`, `502 Bad Gateway` (Gemini failure), `504 Gateway Timeout` (Gemini timeout).
- **Rate-Limit Headers:** `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.

---

## 2. Vercel Serverless Routing Map (7 Functions -> 16 Routes)

| Serverless File | Routes Served (via `vercel.json` rewrites) |
| :--- | :--- |
| `api/auth.ts` | `POST /api/auth/session` |
| `api/player.ts` | `GET /api/player/profile`, `POST /api/player/profile`, `GET /api/statistics` |
| `api/game.ts` | `GET /api/game/levels`, `GET /api/game/progress`, `POST /api/game/start`, `POST /api/game/complete` |
| `api/ai.ts` | `POST /api/ai/generate-passage`, `POST /api/ai/recommend-difficulty` |
| `api/social.ts` | `GET /api/achievements`, `GET /api/leaderboard` |
| `api/receipts.ts` | `POST /api/receipts`, `GET /api/receipts/:id`, `PATCH /api/receipts/:id` |
| `api/daily.ts` | `GET /api/daily-challenges/today`, `POST /api/daily-challenges/complete` |

---

## 3. Endpoint Specifications

### 3.1 Authentication & Player Profile

#### `POST /api/auth/session`
- **Auth:** Required (Firebase ID Token) | **Rate Limit:** 20 req / min / UID
- **Request:** `{}` (identity extracted strictly from verified Firebase token)
- **Logic:** Verifies Google Firebase ID token. In a transaction/batch, creates `users/{uid}`, `userProgress/{uid}` (Level 1 unlocked), and `leaderboardEntries/{uid}` if new; updates `lastLoginAt` and Google photo if existing.
- **Response (`200`):** `{ user, progress, isNewUser }`

#### `GET /api/player/profile`
- **Auth:** Required | **Rate Limit:** 60 req / min / UID
- **Response (`200`):** `{ user: { uid, email, displayName, photoURL, preferences, createdAt }, progressSummary }`

#### `POST /api/player/profile`
- **Auth:** Required | **Rate Limit:** 30 req / min / UID
- **Request (Zod):**
  ```ts
  {
    displayName?: string (min 2, max 40, trimmed),
    preferences?: {
      theme?: 'light' | 'dark' | 'system',
      audio?: {
        musicEnabled?: boolean,
        sfxEnabled?: boolean,
        musicVolume?: number (0..1),
        sfxVolume?: number (0..1)
      }
    }
  }
  ```
- **Logic:** Updates only allowlisted profile/preference fields in `users/{uid}` (and syncs `displayName` to `leaderboardEntries/{uid}`). Never accepts XP, level, or streak fields.
- **Response (`200`):** `{ user }`

---

### 3.2 Campaign & Typing Session Lifecycle

#### `GET /api/game/levels`
- **Auth:** Required | **Rate Limit:** 60 req / min / UID
- **Response (`200`):** Array of all 25 levels merged with `userProgress.levelStates`: `{ levelNumber, stage, stageName, title, description, difficulty, isBoss, minWpm, minAccuracy, timeLimitSec, firstClearXp, replayXp, unlocked, completed, attempts, bestWpm, bestAccuracy }`.

#### `GET /api/game/progress`
- **Auth:** Required | **Rate Limit:** 60 req / min / UID
- **Response (`200`):** Dashboard payload: `{ progress, nextLevel, recentSessions (last 5), recentAchievements (last 4), dailyStatus }`.

#### `POST /api/game/start`
- **Auth:** Required | **Rate Limit:** 30 req / min / UID
- **Request (Zod):**
  ```ts
  {
    mode: 'campaign' | 'boss' | 'ai_my_choice' | 'ai_choice' | 'ai_custom' | 'daily',
    levelNumber?: number (1..25), // required for campaign/boss
    passageId?: string,           // required for ai_* modes (issued by /api/ai/generate-passage)
    dailyDate?: string            // YYYY-MM-DD for daily mode
  }
  ```
- **Logic:**
  1. For `campaign`/`boss`: verifies `levelNumber <= userProgress.currentLevel` (returns `403 LEVEL_LOCKED` otherwise). Loads curated passage or generates Boss AI passage if `isBoss && passageMode === 'ai_boss'`.
  2. For `ai_*`: loads `passageHistory/{passageId}` owned by `uid` (prevents passage tampering).
  3. For `daily`: loads `dailyChallenges/{todayUtc}`; rejects if `dailyCompletions/{uid}_{todayUtc}` already exists (`409 DAILY_ALREADY_COMPLETED`) or allow unrewarded practice replay only if flagged.
  4. Expires any stale `in_progress` sessions for `uid` and creates `typingSessions/{sessionId}` with `status: 'in_progress'`, `startedAt: serverTimestamp()`, `passageHash`.
- **Response (`201`):** `{ sessionId, mode, levelNumber, passageText, title, requirements: { minWpm, minAccuracy, timeLimitSec }, startedAtIso }`

#### `POST /api/game/complete`
- **Auth:** Required | **Rate Limit:** 30 req / min / UID
- **Request (Zod):**
  ```ts
  {
    sessionId: string,
    typedText: string,
    clientElapsedMs: number (min 500, max 1800000),
    totalKeystrokes: number,
    correctKeystrokes: number,
    correctedErrors: number,
    focusLossCount: number,
    timedOut: boolean
  }
  ```
- **Logic:**
  1. Inside Firestore transaction, asserts `typingSessions/{sessionId}` exists, `uid === callerUid`, and `status === 'in_progress'` (prevents double submission with `409 SESSION_ALREADY_COMPLETED`).
  2. Compares `typedText` character-by-character against server-stored `passageText` to compute authoritative `correctChars`, `incorrectChars`, `rawWpm`, `netWpm`, and `accuracy`.
  3. Cross-checks `clientElapsedMs` against `serverElapsedMs = now - startedAt` (flags excessive drift or impossible speed > 260 WPM as anti-cheat anomaly; rejects fabricated negative/zero durations).
  4. Evaluates pass/fail against level/boss thresholds (`!timedOut && netWpm >= minWpm && accuracy >= minAccuracy && typedText.length === passageText.length`).
  5. Calculates verified XP (`firstClearXp` vs `replayXp`, personal-best bonus, stage completion bonus), unlocks `levelNumber + 1` if passed, evaluates all eligible achievements atomically, and updates `userProgress` + `leaderboardEntries`.
- **Response (`200`):** `{ sessionId, passed, metrics: { netWpm, rawWpm, accuracy, correctChars, incorrectChars, correctedErrors, totalErrors, durationMs }, xpBreakdown, totalXpAwarded, unlockedNextLevel, newlyUnlockedAchievements, isNewPersonalBest }`

---

### 3.3 Gemini AI Endpoints

#### `POST /api/ai/generate-passage`
- **Auth:** Required | **Rate Limit:** 10 req / min / UID, 60 req / day / UID
- **Request (Zod):**
  ```ts
  {
    mode: 'ai_my_choice' | 'ai_choice' | 'ai_custom' | 'boss',
    topic?: string (max 80),          // required for ai_my_choice
    difficulty: 'beginner' | 'intermediate' | 'advanced' | 'expert' | 'master',
    length: 'short' | 'medium' | 'long',
    language?: string (default 'English', max 30),
    writingStyle?: 'informative' | 'narrative' | 'technical' | 'conversational' | 'creative',
    customPrompt?: string (min 10, max 300), // required for ai_custom
    levelNumber?: number (5 | 10 | 15 | 20 | 25) // for boss
  }
  ```
- **Logic:**
  1. Fetches last 8 entries from `passageHistory` for `uid` to pass anti-repetition constraints ("Avoid these recent topics: ...").
  2. Constructs sanitized system/user prompt with safety boundaries (no prompt injection override, clean typing-safe prose).
  3. Calls `@google/genai` with `process.env.GEMINI_MODEL`, `15s` timeout, and JSON response schema.
  4. Validates with Zod, normalizes curly quotes/dashes, stores in `passageHistory/{passageId}`.
  5. On timeout/error, returns `504 AI_TIMEOUT` or `502 AI_GENERATION_FAILED` (`retryable: true`)—never returns static text pretending to be Gemini.
- **Response (`200`):** `{ passageId, title, topic, difficulty, writingStyle, language, wordCount, passageText, modelUsed }`

#### `POST /api/ai/recommend-difficulty`
- **Auth:** Required | **Rate Limit:** 15 req / min / UID
- **Request:** `{}`
- **Logic:** Reads last 10 completed `typingSessions` for `uid`. Computes deterministic baseline metrics (avg WPM, avg accuracy, error rate, pass rate) and requests concise Gemini coaching rationale + recommended mode/difficulty/topic focus. If player has `< 2` sessions, returns deterministic beginner baseline without wasting an AI call.
- **Response (`200`):** `{ recommendedDifficulty, recommendedLength, suggestedFocus, rationale, basedOnSessions }`

---

### 3.4 Statistics, Achievements & Leaderboard

#### `GET /api/statistics`
- **Auth:** Required | **Rate Limit:** 40 req / min / UID
- **Query (Zod):** `{ range?: '7d' | '30d' | '90d' | 'all', mode?: string }`
- **Response (`200`):** `{ summary, timeSeries (date, avgWpm, avgAccuracy, sessions), dailyActivityHeatmap, stageBreakdown, recentSessions }`

#### `GET /api/achievements`
- **Auth:** Required | **Rate Limit:** 60 req / min / UID
- **Response (`200`):** `{ unlockedCount, totalCount, totalAchievementXp, items: [{ ...achievementDef, unlocked, unlockedAt }] }`

#### `GET /api/leaderboard`
- **Auth:** Required | **Rate Limit:** 40 req / min / UID
- **Query (Zod):** `{ sortBy?: 'totalXp' | 'bestWpm' | 'completedLevelsCount', limit?: number (1..50, default 25) }`
- **Response (`200`):** `{ sortBy, entries: [{ rank, uid, displayName, photoURL, totalXp, completedLevelsCount, bestWpm, currentStage }], currentUserRank }`

---

### 3.5 Performance Receipts

#### `POST /api/receipts`
- **Auth:** Required | **Rate Limit:** 20 req / min / UID
- **Request (Zod):** `{ sessionId: string }`
- **Logic:** Verifies session belongs to `uid` and is completed; returns existing receipt if already generated for `sessionId`, otherwise creates `receipts/{receiptId}` with `visibility: 'private'`.
- **Response (`201` / `200`):** `{ receipt }`

#### `PATCH /api/receipts/:id`
- **Auth:** Required (Owner only) | **Rate Limit:** 20 req / min / UID
- **Request (Zod):** `{ visibility: 'private' | 'public', consentConfirmed?: boolean }`
- **Logic:** Rejects switching to `'public'` unless `consentConfirmed === true`. Updates `visibility` and `publicConsentAt`.
- **Response (`200`):** `{ receipt }`

#### `GET /api/receipts/:id`
- **Auth:** Optional (Required if receipt is `private`) | **Rate Limit:** 60 req / min / IP
- **Logic:** If `visibility === 'public'`, returns sanitized public receipt (never includes `uid` or `email`). If `visibility === 'private'`, verifies Bearer token belongs to owner `uid`, else returns `404` (avoiding existence leakage).
- **Response (`200`):** `{ receipt, isOwner }`

---

### 3.6 Daily Challenges

#### `GET /api/daily-challenges/today`
- **Auth:** Required | **Rate Limit:** 40 req / min / UID
- **Logic:** Computes UTC `dateKey = YYYY-MM-DD`. Fetches `dailyChallenges/{dateKey}`; if missing, generates via Gemini (with transaction lock) and saves. Checks `dailyCompletions/{uid}_{dateKey}` for completion status.
- **Response (`200`):** `{ dateKey, challenge: { title, topic, difficulty, passageText, minWpm, minAccuracy, xpReward }, completedToday, completionRecord, streak: { currentStreak, longestStreak }, nextResetUtcIso }`

#### `POST /api/daily-challenges/complete`
- **Auth:** Required | **Rate Limit:** 15 req / min / UID
- **Request (Zod):** Same telemetry payload as `/api/game/complete` with `sessionId` of `mode === 'daily'`.
- **Logic:** Validates metrics & pass status (`netWpm >= minWpm && accuracy >= minAccuracy`). Inside transaction, checks `dailyCompletions/{uid}_{dateKey}` does not exist (`409` if already claimed), calculates streak (`yesterdayUtc ? currentStreak + 1 : 1`), awards daily XP + streak milestone bonus, checks streak achievements, updates `userProgress` & `leaderboardEntries`.
- **Response (`200`):** `{ passed, alreadyClaimed, metrics, xpAwarded, streak: { currentStreak, longestStreak }, newlyUnlockedAchievements }`
