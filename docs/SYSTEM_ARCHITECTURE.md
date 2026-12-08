# TypeRush 2.0 — System & Technical Architecture

## 1. High-Level Architecture Overview

TypeRush 2.0 uses a decoupled **Client SPA + Serverless Authoritative Backend** architecture deployed on Vercel, backed by Firebase Authentication, Cloud Firestore, and the Google Gemini API (`@google/genai`).

```mermaid
flowchart TD
    Browser["Desktop Browser (Windows / macOS Only)"] --> Gate["Device Eligibility Gate (Multi-Signal)"]
    Gate -->|Unsupported| Blocked["Desktop Required Screen"]
    Gate -->|Supported| Auth["Firebase Auth (Google Sign-In)"]
    Auth -->|ID Token| SPA["React + Vite + Tailwind SPA"]
    SPA -->|HTTPS + Bearer ID Token| API["Vercel Serverless Functions (/api/*)"]
    SPA -->|Read-Only Cached Views| FSClient["Firestore Client SDK (Optional/Rules-Guarded)"]
    API -->|Verify Token + Transactions| Admin["Firebase Admin SDK"]
    Admin --> Firestore["Cloud Firestore"]
    API -->|Server-Side Prompting| Gemini["Google Gemini API (@google/genai)"]
    SPA -->|Local Audio Assets| Audio["AudioManager (public/audio/*)"]
    SPA -->|Client Canvas/PDF| Export["Receipt Exporter (PNG / PDF)"]
```

### Core Architectural Principles
1. **Trusted Server Authority:** The React SPA handles UI rendering, real-time typing input, local audio playback, and PNG/PDF rendering. All authoritative state transitions (session validation, WPM/accuracy verification, level unlocks, XP, achievements, streaks, receipts, leaderboard updates) execute inside Vercel Serverless Functions using `firebase-admin`.
2. **Shared Domain Contracts (`shared/`):** Pure TypeScript typing-metric formulas, 25-level definitions, achievement definitions, and Zod schemas live in `shared/` and are imported by both `src/` and `api/` so live client previews and server-verified final calculations never diverge.
3. **Zero Secret Exposure:** Only `VITE_FIREBASE_*` public web configuration keys exist in the client bundle. `GEMINI_API_KEY` and `FIREBASE_SERVICE_ACCOUNT_KEY` / Admin credentials exist strictly in Vercel server environment variables.

---

## 2. Technology Stack & Rationale

| Layer | Technology | Rationale |
| :--- | :--- | :--- |
| **Frontend Core** | React 19 + TypeScript (strict) + Vite | Fast HMR, strict type safety, modern concurrent rendering, clean tree-shaking. |
| **Styling & Motion** | Tailwind CSS + Framer Motion + Lucide React | Tokenized Light/Dark theming via CSS variables, restrained purposeful transitions, crisp consistent iconography. |
| **Routing & Data** | React Router + TanStack Query (or clean custom fetch hooks) | Predictable client routing, caching, loading/error states, token injection. |
| **Charts & Export** | Recharts + `html-to-image` + `jspdf` | Declarative responsive SVG charts for statistics; crisp DOM-to-PNG and PDF generation for verified receipts. |
| **Backend Runtime** | Vercel Serverless Functions (`@vercel/node`, TypeScript) | Zero-ops scaling, native GitHub/Vercel integration, clean REST endpoints. |
| **Validation** | Zod | Runtime schema validation on every API request, environment variable, and Gemini structured JSON output. |
| **Auth & Database** | Firebase Auth (Google) + Cloud Firestore + Firebase Admin SDK | Reliable Google OAuth, real-time/transactional NoSQL persistence, strong security rules. |
| **Generative AI** | Official `@google/genai` SDK | Current unified Google Gen AI SDK replacing deprecated `@google/generative-ai`; server-configurable `GEMINI_MODEL`. |
| **Testing** | Vitest + React Testing Library + Playwright + Firebase Emulator | Fast unit/API tests, component tests, multi-device Playwright emulation, Firestore security rule unit tests. |

---

## 3. Vercel Serverless Function Organization (Critical Architecture Decision)

Vercel's Hobby plan enforces a limit of **12 Serverless Functions per deployment**, while our API specification exposes 15+ logical REST endpoints.

### Mitigation Strategy: Domain-Grouped Routers + `vercel.json` Rewrites
Instead of creating 16 separate `.ts` files directly under `api/` (which would exceed 12 functions on Hobby), we group handlers into **7 domain entrypoints** under `api/` with modular internal controllers under `api/_lib/` and route clean REST paths via `vercel.json` rewrites:

| Serverless Entrypoint | Handled REST Routes |
| :--- | :--- |
| `api/auth.ts` | `POST /api/auth/session` |
| `api/player.ts` | `GET /api/player/profile`, `POST /api/player/profile`, `GET /api/statistics` |
| `api/game.ts` | `GET /api/game/levels`, `GET /api/game/progress`, `POST /api/game/start`, `POST /api/game/complete` |
| `api/ai.ts` | `POST /api/ai/generate-passage`, `POST /api/ai/recommend-difficulty` |
| `api/social.ts` | `GET /api/achievements`, `GET /api/leaderboard` |
| `api/receipts.ts` | `POST /api/receipts`, `GET /api/receipts/:id`, `PATCH /api/receipts/:id` |
| `api/daily.ts` | `GET /api/daily-challenges/today`, `POST /api/daily-challenges/complete` |

- **Benefits:** Uses only **7** of 12 functions (compatible with both Vercel Hobby and Pro), preserves exact REST URLs in Section 19 of the specification, and shares cold-start Admin SDK initialization efficiently.

---

## 4. Mandatory Desktop-Only Gate Architecture

The Device Eligibility Gate (`src/features/device-gate/`) executes at the root of the application before Firebase Auth listeners or app routes render:

1. **Multi-Signal Classifier (`detectDeviceEligibility`):**
   - **Modern UA-CH:** `navigator.userAgentData?.mobile` (`true` -> block) and `navigator.userAgentData?.platform` (`Android`, `iOS` -> block; `Windows`, `macOS` -> desktop candidate).
   - **Legacy UA String:** Reject `Android`, `iPhone`, `iPod`, `iPad`, `Mobile`, `Tablet`, `Silk`, `Kindle`, `PlayBook`, `Opera Mini`, `IEMobile`, `BlackBerry`, `webOS`.
   - **iPadOS Desktop-Mode Detection:** iPadOS Safari spoofs a `Macintosh` UA. Detect via `(platform === 'MacIntel' || /Macintosh/i.test(ua)) && navigator.maxTouchPoints > 1` -> **Block** (real macOS laptops/desktops have `maxTouchPoints === 0` in browsers, even with Magic Trackpad).
   - **Pointer / Hover Media Signals:** `(pointer: coarse)` combined with `(hover: none)` indicates a touch-first mobile/tablet environment -> **Block**. Crucially, Windows touchscreen laptops expose `(any-pointer: fine)` and `(hover: hover)` and a non-Mac `maxTouchPoints`, so they remain **Allowed**.
   - **Viewport Independence:** `window.innerWidth` / `innerHeight` are **never** used as a blocking threshold. Resizing a desktop browser window to 600px wide will never trigger the block screen.
2. **Testable Dependency Injection:** `detectDeviceEligibility(signals)` accepts a pure `DeviceSignals` object so unit tests and Playwright E2E tests can deterministically test Windows desktop, Windows touchscreen laptop, macOS desktop, small desktop window, Android phone, iPhone, iPad, iPadOS desktop-mode, and Android tablet.

---

## 5. Google Gemini AI Integration Architecture

1. **SDK & Model Configuration:**
   - Uses `@google/genai` (`new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })`).
   - Model identifier comes exclusively from `process.env.GEMINI_MODEL` (defaulting to a current production Flash identifier verified against the live API in Phase 08; never hardcoded to deprecated `gemini-2.5-*` or legacy SDKs).
2. **Structured Output & Typing-Safe Normalization:**
   - Requests structured JSON (`{ title, topic, difficulty, writingStyle, language, passage }`) validated with Zod.
   - Server runs `normalizePassageForTyping(rawText)` to convert smart/curly quotes (`“”‘’`) to ASCII quotes (`""''`), em-dashes (`—`) to `--` or `-`, collapse erratic whitespace, and verify character count falls within target word/length bounds.
3. **Passage Integrity Binding:**
   - `POST /api/ai/generate-passage` saves the generated passage in `passageHistory/{passageId}` and returns `{ passageId, passage, metadata }`.
   - When the user clicks **Start**, `POST /api/game/start` receives `passageId` and loads the canonical passage text from Firestore (`passageHistory/{passageId}`) rather than trusting passage text sent back from the browser. This guarantees the player cannot swap an AI passage for `"aaa aaa"` before starting.
4. **Resilience & Truthfulness:**
   - `15,000 ms` AbortController timeout, max 1 automatic transient retry, per-UID sliding-window rate limit.
   - If Gemini fails, times out, or returns unsafe/malformed output, the backend returns a structured `502/504/429` error. The frontend renders an explicit AI Error & Retry card—**never** silently substituting a canned passage as AI-generated. (An optional, explicitly badged *"Practice with Standard Curated Passage (Offline Mode)"* button may be offered only after user click).

---

## 6. Modular Folder Structure

```text
c:\TYPERUSH\
├── docs/                       # Phase 00 architecture & planning documentation
├── shared/                     # Pure TS domain logic shared between client & API
│   ├── constants/              # 25 level definitions, 20 achievement definitions, XP config
│   ├── engine/                 # Pure typing state machine & WPM/accuracy formulas
│   ├── schemas/                # Zod schemas for API payloads & Firestore entities
│   └── types/                  # Shared TypeScript interfaces
├── src/                        # React + Vite frontend
│   ├── app/                    # App root, router, providers (Theme, Auth, Query, Toast, Audio)
│   ├── components/
│   │   ├── common/             # Button, Input, Card, Modal, Badge, Skeleton, Toast, ErrorState
│   │   ├── layout/             # AppShell, Sidebar, Topbar, ThemeToggle
│   │   ├── dashboard/          # WelcomeHero, StatCards, RecentActivity, ContinueCTA
│   │   ├── game/               # TypingArena, LiveMetricsHUD, FocusOverlay, SessionResultModal
│   │   ├── levels/             # StageMap, LevelCard, BossBanner
│   │   ├── achievements/       # AchievementGrid, BadgeCard
│   │   ├── statistics/         # WpmChart, ActivityHeatmap, SessionHistoryTable
│   │   ├── receipts/           # ReceiptCard, ReceiptExportControls, ShareModal
│   │   └── settings/           # AudioSettings, AppearanceSettings, ProfileSection
│   ├── features/
│   │   ├── device-gate/        # Multi-signal desktop detection & DesktopRequiredScreen
│   │   ├── authentication/     # Google Sign-In screen, AuthGuard, session sync
│   │   ├── game-engine/        # React bindings around shared/engine
│   │   ├── progression/        # Campaign map & level launch logic
│   │   ├── gemini-ai/          # My Choice, AI Choice, Custom Writing, Adaptive card
│   │   ├── audio/              # AudioManager singleton & useAudio hook
│   │   ├── leaderboard/        # Global leaderboard filters & table
│   │   └── daily-challenges/   # Daily countdown, daily card, streak display
│   ├── hooks/                  # Reusable UI/keyboard/async hooks
│   ├── services/
│   │   ├── firebase/           # Firebase web app init & auth helpers
│   │   ├── api/                # Typed HTTP client with Firebase ID token injection
│   │   └── export/             # PNG (html-to-image) & PDF (jspdf) receipt exporters
│   ├── styles/                 # Tailwind entry & Light/Dark CSS variable tokens
│   └── utils/                  # Formatting, date/UTC helpers, WhatsApp share URL builder
├── api/                        # Vercel Serverless Functions (7 entrypoints + _lib)
│   ├── _lib/                   # Firebase Admin, auth middleware, rate limiter, Gemini client, validators
│   ├── auth.ts
│   ├── player.ts
│   ├── game.ts
│   ├── ai.ts
│   ├── social.ts
│   ├── receipts.ts
│   └── daily.ts
├── public/
│   ├── audio/                  # Owner-supplied MP3/WAV/OGG assets + README.md
│   ├── images/
│   └── icons/
├── tests/
│   ├── unit/                   # Typing engine, device gate, XP/progression, Zod schemas
│   ├── integration/            # API handler tests + Firestore security rules tests
│   └── e2e/                    # Playwright desktop & mobile/tablet block tests
├── firestore.rules             # Firestore Security Rules
├── firestore.indexes.json      # Composite index definitions
├── vercel.json                 # API rewrites & security headers
├── .env.example                # Environment variable template (names only)
└── package.json
```

---

## 7. Key Risks, Trade-offs & Mitigations

| Risk / Trade-off | Impact | Mitigation |
| :--- | :--- | :--- |
| **Vercel Hobby 12-function cap** | Deployment fails if >12 files in `api/` | Consolidate into 7 domain router functions via `vercel.json` rewrites. |
| **In-memory rate limiting on serverless** | Cold starts reset local memory maps | Implement Firestore/token-bucket hybrid or short-window rate tracking in Firestore for costly AI routes (`/api/ai/*`). |
| **Typing bot / macro injection** | Fake WPM on leaderboard | Block paste/drop, validate server wall-clock vs passage length, cap plausible human WPM/keystroke cadence, flag anomalies before leaderboard update. |
| **Gemini latency / malformed JSON** | Poor UX or broken typing passages | Enforce `responseMimeType: "application/json"`, Zod validation, character normalization, 15s timeout, explicit retry UI. |
| **Missing owner audio files during dev** | Audio errors could crash game UI | Build `AudioManager` with asset-probe / `onerror` graceful degradation so missing optional/owner files log warnings silently and never block gameplay. |
| **iPadOS Desktop UA spoofing** | iPads pass naive UA checks | Combine `MacIntel` + `maxTouchPoints > 1` + coarse pointer checks while preserving Windows touchscreen laptops. |
