# TypeRush 2.0 — Cloud Firestore Database Schema

## 1. Data Modeling Principles

1. **Zero Unbounded Arrays:** Documents that update frequently (`userProgress`, `users`) never store unbounded history arrays (which risk hitting Firestore's 1 MiB document limit). Historical records live in dedicated top-level collections (`typingSessions`, `passageHistory`, `userAchievements`, `dailyCompletions`).
2. **Deterministic Composite IDs for Idempotency:** Collections representing one-time or once-per-day claims (`userAchievements`, `dailyCompletions`) use deterministic document IDs (`{uid}_{achievementId}`, `{uid}_{YYYY-MM-DD}`) inside Firestore transactions to make duplicate reward claims structurally impossible.
3. **Strict Public/Private Separation:** Private fields (`email`, anti-cheat flags, full session logs) never appear in public projections (`leaderboardEntries`, public `receipts`).
4. **Server-Authoritative Writes:** Progression, XP, achievements, receipts, daily challenges, and leaderboard collections are writable **only** via the Firebase Admin SDK in Vercel Serverless Functions.

---

## 2. Entity-Relationship Overview

```mermaid
erDiagram
    USERS ||--|| USER_PROGRESS : "1:1 (uid)"
    USERS ||--|| LEADERBOARD_ENTRIES : "1:1 public projection"
    USERS ||--o{ TYPING_SESSIONS : "1:N plays"
    USERS ||--o{ USER_ACHIEVEMENTS : "1:N unlocks"
    USERS ||--o{ DAILY_COMPLETIONS : "1:N claims"
    USERS ||--o{ PASSAGE_HISTORY : "1:N AI prompts"
    USERS ||--o{ RECEIPTS : "1:N exports"
    LEVEL_DEFINITIONS ||--o{ TYPING_SESSIONS : "referenced by levelNumber"
    ACHIEVEMENTS ||--o{ USER_ACHIEVEMENTS : "referenced by achievementId"
    DAILY_CHALLENGES ||--o{ DAILY_COMPLETIONS : "referenced by YYYY-MM-DD"
    TYPING_SESSIONS ||--o| RECEIPTS : "1:0..1 verified snapshot"
```

---

## 3. Collection Specifications

### 3.1 `users/{uid}`
Stores identity profile and user preferences.

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `uid` | `string` | Yes | Firebase Auth UID (matches doc ID) |
| `email` | `string` | Yes | Account email (private; never exposed publicly) |
| `emailVerified` | `boolean` | Yes | Must be `true` (enforced server-side before creating any user record) |
| `emailVerifiedAt` | `Timestamp \| null` | No | Server timestamp when verified session was first synchronized |
| `authProvider` | `string` | No | Sign-in provider (`'google.com'` or `'password'`) |
| `displayName` | `string` | Yes | Player display name (max 40 chars) |
| `photoURL` | `string \| null` | Yes | Google profile avatar URL |
| `preferences.theme` | `'light' \| 'dark' \| 'system'` | Yes | UI theme choice (default `'system'`) |
| `preferences.audio.musicEnabled` | `boolean` | Yes | Default `true` |
| `preferences.audio.sfxEnabled` | `boolean` | Yes | Default `true` |
| `preferences.audio.musicVolume` | `number` | Yes | `0.0` to `1.0` (default `0.5`) |
| `preferences.audio.sfxVolume` | `number` | Yes | `0.0` to `1.0` (default `0.7`) |
| `createdAt` | `Timestamp` | Yes | Server timestamp at first login |
| `lastLoginAt` | `Timestamp` | Yes | Updated on `POST /api/auth/session` |

### 3.2 `userProgress/{uid}`
Aggregated progression state and dashboard counters. Bounded size (max 25 keys in `levelStates`).

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `uid` | `string` | Yes | Owner UID |
| `totalXp` | `number` | Yes | Cumulative verified XP (starts `0`) |
| `currentLevel` | `number` | Yes | Highest unlocked campaign level `1..25` (starts `1`) |
| `currentStage` | `number` | Yes | Stage `1..5` corresponding to `currentLevel` |
| `completedLevelsCount` | `number` | Yes | Count of unique campaign levels passed `0..25` |
| `bestWpm` | `number` | Yes | Highest verified net WPM across valid sessions |
| `avgWpm` | `number` | Yes | Running weighted average net WPM |
| `avgAccuracy` | `number` | Yes | Running average accuracy (%) |
| `totalSessions` | `number` | Yes | Total completed sessions |
| `totalCharacters` | `number` | Yes | Total verified characters typed |
| `totalErrors` | `number` | Yes | Total typing errors recorded |
| `totalPracticeTimeMs` | `number` | Yes | Cumulative active typing milliseconds |
| `currentStreak` | `number` | Yes | Current consecutive UTC daily challenge streak |
| `longestStreak` | `number` | Yes | All-time longest daily streak |
| `lastDailyCompletedDate` | `string \| null` | Yes | `'YYYY-MM-DD'` UTC date of last daily claim |
| `levelStates` | `Record<string, LevelState>` | Yes | Map keyed `'1'`..`'25'` (bounded <= 25 entries) |
| `updatedAt` | `Timestamp` | Yes | Last progression update |

**`LevelState` sub-object:**
```ts
{
  unlocked: boolean;
  completed: boolean;
  attempts: number;
  bestWpm: number;
  bestAccuracy: number;
  firstCompletedAt: Timestamp | null;
  lastPlayedAt: Timestamp | null;
}
```

### 3.3 `levelDefinitions/{levelId}` (Doc ID: `'1'` .. `'25'`)
Canonical 25-level catalog (synced from `shared/constants/levels.ts` seed script & cached in backend).

| Field | Type | Description |
| :--- | :--- | :--- |
| `levelNumber` | `number` | `1..25` |
| `stage` | `number` | `1..5` (`1=Beginner`, `2=Intermediate`, `3=Advanced`, `4=Expert`, `5=AI Master`) |
| `stageName` | `string` | Human-readable stage name |
| `title` | `string` | Level title |
| `description` | `string` | Objective summary |
| `difficulty` | `'beginner' \| 'intermediate' \| 'advanced' \| 'expert' \| 'master'` | Tier |
| `isBoss` | `boolean` | `true` for Levels 5, 10, 15, 20, 25 |
| `minWpm` | `number` | Required net WPM to pass |
| `minAccuracy` | `number` | Required accuracy % to pass |
| `minWords` | `number` | Minimum passage word count |
| `maxWords` | `number` | Maximum passage word count |
| `timeLimitSec` | `number \| null` | Optional strict countdown limit in seconds |
| `firstClearXp` | `number` | XP awarded on first completion |
| `replayXp` | `number` | Reduced XP on subsequent passes |
| `passageMode` | `'curated' \| 'ai_boss' \| 'ai_adaptive'` | Source strategy |

### 3.4 `typingSessions/{sessionId}`
Server-controlled session lifecycle preventing fake or double-submitted completions.

| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `sessionId` | `string` | Yes | Crypto-random UUID |
| `uid` | `string` | Yes | Owner UID |
| `mode` | `'campaign' \| 'boss' \| 'ai_my_choice' \| 'ai_choice' \| 'ai_custom' \| 'daily'` | Yes | Game mode |
| `levelNumber` | `number \| null` | Yes | `1..25` for campaign/boss, else `null` |
| `dailyDate` | `string \| null` | Yes | `'YYYY-MM-DD'` for daily mode, else `null` |
| `passageId` | `string \| null` | Yes | Link to `passageHistory` if AI-generated |
| `passageText` | `string` | Yes | Exact canonical passage text issued at start |
| `passageHash` | `string` | Yes | SHA-256 hash of `passageText` |
| `status` | `'in_progress' \| 'completed' \| 'failed' \| 'abandoned' \| 'expired'` | Yes | Server state transition lock |
| `startedAt` | `Timestamp` | Yes | Server timestamp when `/api/game/start` executed |
| `expiresAt` | `Timestamp` | Yes | Max session TTL (e.g., `startedAt + 30 min`) |
| `completedAt` | `Timestamp \| null` | Yes | Server timestamp on `/api/game/complete` |
| `clientElapsedMs` | `number \| null` | No | Client `performance.now()` typing duration |
| `serverElapsedMs` | `number \| null` | No | `completedAt - startedAt` server duration |
| `netWpm` | `number \| null` | No | Server-verified net WPM |
| `rawWpm` | `number \| null` | No | Server-verified raw WPM |
| `accuracy` | `number \| null` | No | Server-verified accuracy % |
| `correctChars` | `number \| null` | No | Verified matching characters |
| `incorrectChars` | `number \| null` | No | Uncorrected wrong characters |
| `correctedErrors` | `number \| null` | No | Errors fixed via backspace |
| `totalErrors` | `number \| null` | No | `incorrectChars + correctedErrors` |
| `totalChars` | `number \| null` | No | Passage length / typed length |
| `passed` | `boolean \| null` | No | Whether level/boss/daily thresholds were met |
| `xpAwarded` | `number` | Yes | Verified XP granted (`0` while in progress) |
| `xpBreakdown` | `object \| null` | No | `{ base, personalBestBonus, stageBonus, achievementBonus, dailyBonus }` |
| `focusLossCount` | `number` | No | Number of window blur events during session |
| `antiCheatFlags` | `string[]` | Yes | Server anomaly markers (empty `[]` if clean) |

### 3.5 `achievements/{achievementId}` & `userAchievements/{uid}_{achievementId}`
- `achievements/{achievementId}`: `{ achievementId, title, description, category, icon, xpReward, threshold, metric }`.
- `userAchievements/{uid}_{achievementId}`: `{ uid, achievementId, sessionId, xpAwarded, unlockedAt }`. Deterministic ID enforces at-most-once unlock inside a Firestore transaction.

### 3.6 `dailyChallenges/{YYYY-MM-DD}` & `dailyCompletions/{uid}_{YYYY-MM-DD}`
- `dailyChallenges/{YYYY-MM-DD}`: `{ dateKey, title, topic, difficulty, passageText, passageHash, minWpm, minAccuracy, xpReward, modelUsed, createdAt }`.
- `dailyCompletions/{uid}_{YYYY-MM-DD}`: `{ uid, dateKey, sessionId, netWpm, rawWpm, accuracy, xpAwarded, streakAfter, completedAt }`. Deterministic ID prevents multiple reward claims on the same UTC date.

### 3.7 `receipts/{receiptId}`
Verified, immutable snapshot of a completed session with explicit privacy controls.

| Field | Type | Description |
| :--- | :--- | :--- |
| `receiptId` | `string` | URL-safe crypto-random ID (`tr_...`) |
| `uid` | `string` | Owner UID (returned to owner only; stripped from public responses) |
| `sessionId` | `string` | Source `typingSessions` ID (1 receipt per session via deterministic lookup or index) |
| `playerDisplayName` | `string` | Snapshot of player display name |
| `visibility` | `'private' \| 'public'` | Defaults to `'private'` |
| `publicConsentAt` | `Timestamp \| null` | Recorded when user explicitly publishes |
| `mode` | `string` | Session mode |
| `levelNumber` | `number \| null` | Level if campaign/boss |
| `stageName` | `string \| null` | Stage name |
| `netWpm` | `number` | Verified Net WPM |
| `rawWpm` | `number` | Verified Raw WPM |
| `accuracy` | `number` | Verified Accuracy % |
| `totalErrors` | `number` | Verified total errors |
| `totalChars` | `number` | Verified chars typed |
| `correctChars` | `number` | Verified correct chars |
| `incorrectChars` | `number` | Verified incorrect chars |
| `durationMs` | `number` | Verified completion duration |
| `passed` | `boolean` | Pass/fail status |
| `xpEarned` | `number` | Verified XP earned |
| `completedAt` | `Timestamp` | Session completion timestamp |
| `createdAt` | `Timestamp` | Receipt creation timestamp |

### 3.8 `leaderboardEntries/{uid}`
Publicly readable ranking projection (no email or sensitive fields).

| Field | Type | Description |
| :--- | :--- | :--- |
| `uid` | `string` | Player UID |
| `displayName` | `string` | Public display name |
| `photoURL` | `string \| null` | Google avatar URL |
| `totalXp` | `number` | Verified total XP |
| `completedLevelsCount` | `number` | `0..25` |
| `bestWpm` | `number` | Best verified clean WPM |
| `currentStage` | `number` | `1..5` |
| `updatedAt` | `Timestamp` | Last ranking update |

### 3.9 `passageHistory/{passageId}`
Stores AI-generated passage metadata & canonical text so `start` binds to server-generated text and prompts avoid repetition.

| Field | Type | Description |
| :--- | :--- | :--- |
| `passageId` | `string` | UUID |
| `uid` | `string` | Requesting player UID |
| `mode` | `'ai_my_choice' \| 'ai_choice' \| 'ai_custom' \| 'boss'` | Generation mode |
| `topic` | `string` | Topic chosen by user or Gemini |
| `difficulty` | `string` | Difficulty tier |
| `language` | `string` | Target language (default `'English'`) |
| `writingStyle` | `string` | Style (e.g., `'technical'`, `'narrative'`) |
| `title` | `string` | Passage title |
| `passageText` | `string` | Normalized typing-safe text |
| `passageHash` | `string` | SHA-256 hash |
| `modelUsed` | `string` | Actual Gemini model ID used |
| `createdAt` | `Timestamp` | Creation timestamp |

---

## 4. Required Composite Indexes (`firestore.indexes.json`)

| Collection | Fields Indexed | Purpose |
| :--- | :--- | :--- |
| `typingSessions` | `uid ASC`, `status ASC`, `completedAt DESC` | Recent player history, stats queries, adaptive difficulty window |
| `typingSessions` | `uid ASC`, `mode ASC`, `completedAt DESC` | Mode-filtered statistics |
| `userAchievements` | `uid ASC`, `unlockedAt DESC` | Recent achievements on Dashboard |
| `passageHistory` | `uid ASC`, `createdAt DESC` | Anti-repetition topic lookup for Gemini prompts |
| `receipts` | `uid ASC`, `sessionId ASC` | Prevent duplicate receipt records per session |
| `receipts` | `uid ASC`, `createdAt DESC` | Player's receipt list |
| `leaderboardEntries` | `totalXp DESC`, `bestWpm DESC` | Global XP ranking |
| `leaderboardEntries` | `bestWpm DESC`, `totalXp DESC` | Global Speed ranking |
| `leaderboardEntries` | `completedLevelsCount DESC`, `totalXp DESC` | Campaign Progress ranking |

---

## 5. Atomic Transaction & Security Rules Blueprint

### 5.1 Critical Transactions
1. **Complete Game Session (`POST /api/game/complete`):** Single `db.runTransaction()` reads `typingSessions/{sessionId}` (asserts `status === 'in_progress'` & `uid === callerUid`), reads `userProgress/{uid}`, reads candidate `userAchievements/{uid}_{id}` docs, computes new stats/unlocks/XP, writes session `'completed'`, updates `userProgress/{uid}`, creates `userAchievements` docs, and updates `leaderboardEntries/{uid}`.
2. **Complete Daily Challenge (`POST /api/daily-challenges/complete`):** Transaction checks `dailyCompletions/{uid}_{dateKey}` does not exist before awarding XP and updating `currentStreak` / `longestStreak`.
3. **Create Today's Daily Challenge (`GET /api/daily-challenges/today`):** Checks `dailyChallenges/{dateKey}`; if absent, acquires/writes inside a `create()` transaction so concurrent midnight requests only generate one daily passage.

### 5.2 Firestore Security Rules Principles (`firestore.rules`)
- Default deny all (`match /{document=**} { allow read, write: if false; }`).
- Clients **cannot write** to any collection directly (all profile updates, progression, receipts, and game actions go through authenticated Vercel API routes validated by Zod and Firebase Admin SDK).
- Clients may read (if desired for real-time listeners, though primary reads also come via API):
  - `users/{uid}`, `userProgress/{uid}`, `typingSessions` (where `resource.data.uid == request.auth.uid`), `userAchievements` (where `resource.data.uid == request.auth.uid`), `dailyCompletions` (where `resource.data.uid == request.auth.uid`).
  - Public read (authenticated desktop users): `levelDefinitions`, `achievements`, `leaderboardEntries`.
  - `receipts/{id}`: readable only when `resource.data.visibility == 'public'` OR (`request.auth != null && resource.data.uid == request.auth.uid`).

### 5.3 DBMS Deployment & Catalog Seeding
- `firebase.json` binds [firestore.rules](file:///c:/TYPERUSH/firestore.rules) and [firestore.indexes.json](file:///c:/TYPERUSH/firestore.indexes.json) so running `firebase deploy --only firestore` provisions the full Cloud Firestore DBMS ruleset and composite indexes cleanly.
- [scripts/seedFirestoreDbms.ts](file:///c:/TYPERUSH/scripts/seedFirestoreDbms.ts) exports `seedFirestoreCatalog(db)` to idempotently populate `levelDefinitions/{1..25}` and `achievements/{achievementId}` using Firebase Admin SDK.
