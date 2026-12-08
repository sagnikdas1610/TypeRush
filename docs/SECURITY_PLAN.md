# TypeRush 2.0 — Security & Integrity Plan

## 1. Security Objectives

TypeRush 2.0 is a competitive, database-backed web game integrating Google Authentication and a paid Gemini API key. Security is enforced across five layers:
1. **Authentication & Authorization** (Firebase ID token verification + strict UID ownership)
2. **Server-Authoritative Game Integrity** (anti-cheat, anti-replay, anti-double-claim)
3. **API & AI Abuse Protection** (Zod schemas, rate limiting, prompt sanitization, key isolation)
4. **Database Isolation** (Cloud Firestore Security Rules denying client mutations)
5. **Privacy & Transport Hardening** (private-by-default receipts, security headers, `.env` discipline)

---

## 2. Threat Model & Mitigations

| Threat | Attack Vector | Mitigation |
| :--- | :--- | :--- |
| **Forged XP / Level Unlocks** | Modified client payload or direct Firestore write | Client cannot write to Firestore (`allow write: if false`). `/api/game/complete` accepts telemetry only, recomputes metrics server-side, and executes unlocks inside an Admin SDK transaction. |
| **Copy-Paste / Typing Bots** | Pasting passage text or automated 500 WPM scripts | Typing arena blocks `paste`/`drop`; `/api/game/start` issues server timestamp; `/api/game/complete` verifies passage hash, enforces `serverElapsedMs >= minPlausibleMs`, flags `netWpm > 250` or impossible keystroke ratios (`antiCheatFlags`), and excludes flagged runs from leaderboard/personal bests. |
| **Double Reward / Race Conditions** | Concurrent `POST /api/game/complete` or `/api/daily-challenges/complete` requests | `typingSessions.status` transitions `'in_progress' -> 'completed'` inside a Firestore transaction; `dailyCompletions/{uid}_{date}` and `userAchievements/{uid}_{id}` use deterministic doc IDs with `transaction.create()`. |
| **Gemini API Key Exposure** | Key bundled in Vite client code or committed to Git | `GEMINI_API_KEY` lives exclusively in Vercel server env vars (no `VITE_` prefix); `.gitignore` excludes `.env*` except `.env.example`. |
| **AI Quota Drain & Prompt Injection** | Spamming `/api/ai/generate-passage` or injecting malicious system instructions | Per-UID + per-IP rate limiting (10/min, 60/day); `customPrompt` capped at 300 chars; strict system instruction framing separating untrusted user text; Gemini Safety Settings + Zod output validation. |
| **IDOR / Data Leakage** | Accessing another user's private receipts, email, or sessions | All private queries filter by verified `token.uid`. Public receipts strip `uid` and `email`. Private receipts return `404` to non-owners. `leaderboardEntries` stores display name & avatar only. |
| **Desktop Gate Spoofing** | Modifying UA string on mobile device | Explicitly documented as an application-level UX gate, not cryptographic hardware attestation. |

---

## 3. Firestore Security Rules Blueprint (`firestore.rules`)

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isSignedIn() {
      return request.auth != null;
    }

    function isOwner(uid) {
      return isSignedIn() && request.auth.uid == uid;
    }

    // Default deny
    match /{document=**} {
      allow read, write: if false;
    }

    // Owner read-only profile & progress (all writes via Admin SDK API)
    match /users/{uid} {
      allow read: if isOwner(uid);
      allow write: if false;
    }

    match /userProgress/{uid} {
      allow read: if isOwner(uid);
      allow write: if false;
    }

    // Read-only catalog collections for authenticated users
    match /levelDefinitions/{levelId} {
      allow read: if isSignedIn();
      allow write: if false;
    }

    match /achievements/{achievementId} {
      allow read: if isSignedIn();
      allow write: if false;
    }

    // User-owned historical collections
    match /typingSessions/{sessionId} {
      allow read: if isSignedIn() && resource.data.uid == request.auth.uid;
      allow write: if false;
    }

    match /userAchievements/{docId} {
      allow read: if isSignedIn() && resource.data.uid == request.auth.uid;
      allow write: if false;
    }

    match /dailyCompletions/{docId} {
      allow read: if isSignedIn() && resource.data.uid == request.auth.uid;
      allow write: if false;
    }

    match /passageHistory/{passageId} {
      allow read: if isSignedIn() && resource.data.uid == request.auth.uid;
      allow write: if false;
    }

    // Public projections (non-PII fields only)
    match /leaderboardEntries/{uid} {
      allow read: if isSignedIn();
      allow write: if false;
    }

    // Receipts: owner or explicitly published
    match /receipts/{receiptId} {
      allow read: if resource.data.visibility == 'public'
                  || (isSignedIn() && resource.data.uid == request.auth.uid);
      allow write: if false;
    }
  }
}
```

---

## 4. Rate Limiting Policy

| Endpoint Group | Window | Limit | Key | Excess Response |
| :--- | :--- | :--- | :--- | :--- |
| `POST /api/ai/*` | 1 min / 24 hr | 10 / min & 60 / day | `uid` + IP | `429 Too Many Requests` + `Retry-After` |
| `POST /api/game/*` | 1 min | 30 / min | `uid` | `429 Too Many Requests` |
| `POST /api/receipts*` | 1 min | 20 / min | `uid` | `429 Too Many Requests` |
| `GET /api/receipts/:id` (Public) | 1 min | 60 / min | Client IP | `429 Too Many Requests` |
| Auth & Profile APIs | 1 min | 30 / min | `uid` / IP | `429 Too Many Requests` |

*(AI daily quotas are persisted in Firestore `rateLimits/{uid}_{YYYY-MM-DD}` so serverless cold starts cannot bypass daily caps.)*

---

## 5. Environment Variables Inventory (`.env.example`)

### Public Client Variables (`VITE_` — safe for browser bundle)
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_APP_URL` (canonical URL for shareable receipt links)

### Server-Only Secrets (NEVER prefixed with `VITE_`)
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY` (escaped `\n` normalized at runtime)
- `GEMINI_API_KEY`
- `GEMINI_MODEL` (e.g., `gemini-3.8-flash` — configurable without code changes)
- `GEMINI_TIMEOUT_MS` (default `15000`)

Startup environment validation (`api/_lib/env.ts`) parses server variables with Zod and fails fast with explicit missing-variable messages rather than silent misconfiguration.

---

## 6. HTTP Security Headers (`vercel.json`)

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY`
- `Referrer-Policy: strict-origin-when-cross-origin`
- `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- Strict `Content-Security-Policy` allowing Firebase Auth (`accounts.google.com`, `*.firebaseapp.com`, `*.googleapis.com`) and self-hosted assets.
