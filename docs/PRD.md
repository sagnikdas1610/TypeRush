# TypeRush 2.0 — Product Requirements Document (PRD)

**Tagline:** *Type Your Limit.*  
**Product Category:** AI-Powered Typing Game and Progressive Typing Practice Platform  
**Platform:** Desktop & Laptop Web Application Only (Windows & macOS)  
**Version:** 2.0.0-draft (Phase 00)

---

## 1. Executive Summary & Vision

TypeRush 2.0 is a production-oriented, AI-powered typing game engineered from scratch for desktop and laptop users. Unlike generic WPM speed testers, TypeRush 2.0 combines structured 25-level campaign progression, server-verified competitive mechanics, real-time Gemini AI passage generation, adaptive difficulty, daily challenges, boss encounters, and exportable performance receipts under a unified, modern gaming interface.

### Core Philosophy
- **Progressive Mastery:** Players unlock content sequentially across 5 distinct stages (25 levels), culminating in stage Boss Challenges and an AI Master finale.
- **Server-Authoritative Integrity:** Progression, XP, level unlocks, achievements, daily streaks, and leaderboard entries are verified and persisted by trusted Vercel Serverless Functions backed by Cloud Firestore.
- **Genuine AI Integration:** Google Gemini (`@google/genai`) dynamically generates original, topic-aware, typing-safe passages and adaptive difficulty recommendations on the server.
- **Zero-Fabrication Guarantee:** All statistics, receipts, leaderboard rankings, and AI outputs reflect real verified executions—never mocked metrics or disguised static fallbacks.

### Legacy Ideas Preserved & Upgraded
Built on a completely fresh codebase and architecture (leaving any legacy repository untouched), TypeRush 2.0 preserves and elevates key concepts from the original TypeRush:
1. Detailed typing statistics & longitudinal performance history.
2. Verified Performance Receipts with unique IDs.
3. High-resolution PNG and PDF receipt exports.
4. WhatsApp sharing & shareable receipt links (with explicit privacy controls).
5. Continuous background music and event-driven sound effects (using owner-supplied audio assets).

---

## 2. Target Platform & Mandatory Desktop-Only Restriction

TypeRush 2.0 is **exclusively** for physical desktop and laptop computers with hardware keyboards.

| Category | Status | Examples |
| :--- | :--- | :--- |
| **Supported** | Allowed | Windows Desktop PCs, Windows Laptops (including touchscreen laptops with fine mouse/trackpad & desktop UA), macOS Desktops (iMac, Mac Studio, Mac mini), Apple MacBooks |
| **Unsupported** | Blocked | Android Smartphones, iPhones, Android Tablets, iPads (including iPadOS Safari reporting `Macintosh` / Desktop UA), other mobile/tablet/e-reader devices |

### Enforcement Requirements
1. Evaluate device eligibility **before** rendering authentication or gameplay routes.
2. Display a dedicated, informative **Desktop Required** screen on unsupported devices explaining why mobile/tablet access is disabled and how to access TypeRush 2.0 on Windows/macOS.
3. **Never** rely on viewport width alone:
   - Small/resized desktop browser windows (e.g., split-screen on a MacBook or Windows laptop) **must remain allowed**.
   - Tablets in landscape orientation with wide viewports (e.g., 1366×1024 iPad Pro) **must remain blocked**.
4. Combine multiple browser signals (`navigator.userAgentData`, `navigator.userAgent`, `navigator.platform` + `navigator.maxTouchPoints` for iPadOS detection, and pointer/hover CSS media features) so Windows touchscreen laptops are permitted while iPads/tablets are blocked.
5. **Security Disclaimer:** Browser-side device detection is a practical application-level UX restriction, not cryptographic hardware or OS attestation (Determined users can spoof browser signals).

---

## 3. Target User Personas

1. **The Skill Builder ("Aarav", 20, CS Student):** Wants to transition from 45 WPM hunt-and-peck to 85+ WPM with technical vocabulary, numbers, and symbols for coding and exams.
2. **The Competitive Typist ("Maya", 27, Software Engineer):** Competes on the global leaderboard, chases 99%+ accuracy achievements, defeats Boss Challenges, and shares verified PNG receipts.
3. **The Daily Habit Learner ("Liam", 34, Technical Writer):** Uses Daily Challenges and Gemini's *My Choice* / *Custom Writing* modes to maintain a daily typing streak while practicing domain-specific prose.

---

## 4. End-to-End User Journeys

### 4.1 First-Time Onboarding Journey
1. User opens TypeRush 2.0 on a Windows/macOS desktop browser.
2. Device Eligibility Gate verifies desktop signals -> passes.
3. Unauthenticated user sees the branded Sign-In screen (no guest mode).
4. User clicks **Continue with Google** -> Firebase Auth popup/redirect completes.
5. Client sends Firebase ID Token to `POST /api/auth/session`.
6. Backend initializes `users/{uid}`, `userProgress/{uid}` (Level 1 unlocked, 0 XP), and `leaderboardEntries/{uid}`.
7. User lands on the Dashboard with Level 1 highlighted and **Continue Playing** CTA ready.

### 4.2 Campaign Progression & Boss Journey
1. Player selects an unlocked level (e.g., Level 1) on the Campaign Map or clicks **Continue Playing**.
2. `POST /api/game/start` issues a `sessionId` and passage. AudioManager continues BGM seamlessly.
3. Player types in real time; Typing Engine computes live WPM, Raw WPM, Accuracy, Errors, Timer, and Progress %.
4. On completion or timeout, client submits telemetry to `POST /api/game/complete`.
5. Server validates elapsed time, passage hash, and metrics:
   - **Pass:** Awards first-clear XP, unlocks Level `N+1`, checks achievements, updates leaderboard, shows victory summary & receipt link.
   - **Fail:** AudioManager ducks/pauses BGM and plays `game-over` sound; next level remains locked; player can Retry (resuming BGM).
6. Completing Level 5, 10, 15, 20, or 25 triggers a **Boss Challenge** arena with higher thresholds and stage-unlock rewards.

### 4.3 Gemini AI Practice Journey
1. Player opens AI Arena and chooses **My Choice**, **AI Choice**, or **Custom Writing**.
2. Server calls `@google/genai` (`POST /api/ai/generate-passage`), checks `passageHistory` to avoid repetition, validates output via Zod, normalizes non-keyboard punctuation, and stores passage metadata.
3. Player starts and completes the AI session; stats feed into **Adaptive Difficulty** (`POST /api/ai/recommend-difficulty`).

### 4.4 Daily Challenge, Receipt Export & Sharing Journey
1. Player opens Daily Challenge -> `GET /api/daily-challenges/today` serves today's UTC passage.
2. On completion (`POST /api/daily-challenges/complete`), backend atomically marks `dailyCompletions/{uid}_{YYYY-MM-DD}`, increments streak, and awards daily XP (preventing duplicate claims).
3. Player views the verified **Performance Receipt**, exports it as **PNG** or **PDF**, optionally toggles visibility from **Private** to **Public** with explicit consent, and shares via **WhatsApp** or copyable URL.

---

## 5. Functional Requirements

| ID | Area | Requirement Summary |
| :--- | :--- | :--- |
| **FR-01** | Device Gate | Multi-signal Windows/macOS desktop enforcement; block phones/tablets with Desktop Required view. |
| **FR-02** | Authentication | Mandatory Google Sign-In via Firebase Auth; no guest mode; session restore, logout, loading/error states, server token verification. |
| **FR-03** | Dashboard | Welcome header, profile card, current level/stage, total XP, next-level XP bar, daily streak, best WPM, avg accuracy, completed count, recent activity, recent achievements, Continue Playing CTA, Daily Challenge card. |
| **FR-04** | 25-Level Campaign | 5 stages × 5 levels (Beginner, Intermediate, Advanced, Expert, AI Master); Level 1 unlocked initially; server-validated sequential unlocking; replayable completed levels. |
| **FR-05** | Typing Engine | Decoupled pure TS engine: real-time char validation, spaces, punctuation, backspace, timer, focus-loss handling, double-submit prevention, WPM/Raw WPM/Accuracy/Errors/Progress. |
| **FR-06** | Gemini AI | Server-only `@google/genai` integration: My Choice, AI Choice, Custom Writing, Boss Challenge, Adaptive Difficulty, Passage History, timeout/retry/rate-limit/error UI (never silent fake passages). |
| **FR-07** | XP & Achievements | XP from levels, bosses, dailies, personal bests, streaks, achievements; duplicate claim prevention; dedicated Achievements gallery. |
| **FR-08** | Boss Challenges | Stage-ending levels (5, 10, 15, 20, 25) with elevated thresholds, distinct Boss Arena UI, stage-unlock gating, unique rewards. |
| **FR-09** | Daily Challenges | Shared UTC daily passage, 1 reward claim per UTC day, streak tracking & reset logic, history view. |
| **FR-10** | Statistics | Verified metrics (best/avg/raw WPM, accuracy, errors, chars, sessions, practice time), charts over time, level/daily history. |
| **FR-11** | Performance Receipts | Unique receipt ID, full verified stats, PNG & PDF download, WhatsApp share, shareable URL, private-by-default with explicit consent before public publishing. |
| **FR-12** | Leaderboard | Global rankings with sort filters (Total XP, Best WPM, Completed Levels), public player fields only (display name, avatar, XP, levels, best WPM), server-verified data only. |
| **FR-13** | Audio System | Centralized `AudioManager` for owner-supplied `background-music` (continuous loop), `game-over` (ducks/pauses BGM), and optional event SFX; MP3/WAV/OGG support; autoplay unlock; separate volumes & mute; graceful missing-file handling. |
| **FR-14** | Theme & Settings | Light & Dark modes, OS preference detection on first visit, persisted theme & audio preferences, profile & audio settings panel. |

---

## 6. Non-Functional Requirements

- **Responsiveness & Typing Latency:** Keystroke validation and visual caret update must complete within `< 16 ms` (60fps) with zero network blocking during typing.
- **API Performance:** Standard read/write APIs `< 500 ms` p95; Gemini generation timeout capped at `15,000 ms` with clear loading & retry UX.
- **Accessibility & Contrast:** WCAG 2.1 AA contrast compliance across both Light and Dark themes; full keyboard navigation; `prefers-reduced-motion` honored.
- **Security & Privacy:** Zero exposed secrets in client bundle; strict Firestore isolation; public endpoints never leak `email` or private flags; private receipts inaccessible to non-owners.
- **Reliability & Truthfulness:** Uncaught errors caught by Error Boundaries; network errors surface actionable retry UI; zero fabricated stats or silent fake AI passages.

---

## 7. Explicit Out-of-Scope Items

- Mobile or tablet gameplay layouts (explicitly forbidden).
- Guest / anonymous play without Google authentication.
- Synthesized or placeholder audio shipped as the final soundtrack.
- Client-side level unlocking, XP calculation, or direct Firestore progression writes.
- Overwriting or deleting any pre-existing TypeRush repository or deployment.
