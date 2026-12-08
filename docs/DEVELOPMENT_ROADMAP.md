# TypeRush 2.0 — Phased Development Roadmap

## 1. Phase Dependency Graph

```mermaid
flowchart LR
    P00["00: Architecture"] --> P01["01: Init & Deps"]
    P01 --> P02["02: Design System & Shell"]
    P02 --> P03["03: Desktop Gate"]
    P03 --> P04["04: Firebase Auth"]
    P04 --> P05["05: Dashboard & Profile"]
    P01 --> P06["06: Typing Engine"]
    P05 --> P07["07: 25-Level Progression"]
    P06 --> P07
    P07 --> P08["08: Gemini AI"]
    P07 --> P09["09: XP & Achievements"]
    P08 --> P10["10: Boss & Daily Challenges"]
    P09 --> P10
    P10 --> P11["11: Stats & Receipts"]
    P09 --> P12["12: Leaderboard"]
    P02 --> P13["13: AudioManager"]
    P13 --> P14["14: Settings & Prefs"]
    P11 --> P15["15: Security & QA"]
    P12 --> P15
    P14 --> P15
    P15 --> P16["16: Production Deploy"]
```

---

## 2. Detailed Phase Breakdown (Phases 00–16)

Every phase concludes with: implementation summary, file list, executed test results, remaining issues, configuration notes, and explicit user approval before proceeding.

| Phase | Scope & Key Deliverables | Verification Gate | User Action Required? |
| :--- | :--- | :--- | :--- |
| **00** | Architecture & planning docs (`docs/*.md` — 10 docs). | All 10 docs verified in `docs/`. | Approve Phase 00; confirm Vercel tier/repo plan. |
| **01** | `git init`, Vite + React + TS + Tailwind + Vitest + Playwright + ESLint/Prettier, folder skeleton, `.env.example`, `vercel.json`, `public/audio/README.md`. | `npm run build`, `npm run typecheck`, `npm test` baseline pass. | Optional: GitHub repo URL if remote ready. |
| **02** | Light/Dark CSS tokens, OS preference + pre-paint theme script, common UI primitives, AppShell (Sidebar + Topbar), Framer Motion config. | Component tests for Theme switcher & Shell navigation. | None. |
| **03** | Multi-signal `detectDeviceEligibility`, `DeviceGate`, `DesktopRequiredScreen`. | Unit + Playwright tests across Windows/macOS/small window vs Android/iPhone/iPad/Android Tablet. | None. |
| **04** | Firebase Web SDK + Admin SDK setup, Google Sign-In UI, AuthGuard, `POST /api/auth/session`, Firestore bootstrap & `firestore.rules`. | Auth flow tests, token verification tests, 401 unauthorized API tests. | **YES:** Firebase Web config + Service Account credentials in `.env.local`. |
| **05** | Dashboard UI, `GET /api/player/profile`, `GET /api/game/progress`, profile card, streak/XP/stats placeholders powered by real initial DB state. | Dashboard component + API integration tests. | None. |
| **06** | Pure TS Typing Engine (`shared/engine/`), WPM/Raw WPM/Accuracy/Error/Timer/Focus/Backspace logic, `TypingArena` UI. | Comprehensive Vitest unit suite on all formulas & edge cases. | None. |
| **07** | 25-level / 5-stage definitions (`shared/constants/levels.ts`), `GET /api/game/levels`, `POST /api/game/start`, `POST /api/game/complete`, Campaign Map UI. | Server progression tests (Level 1 open, pass unlocks N+1, fail stays locked, double-submit rejected). | None. |
| **08** | `@google/genai` server client, `POST /api/ai/generate-passage` (My Choice, AI Choice, Custom Writing), `POST /api/ai/recommend-difficulty`, `passageHistory`, AI Arena UI. | Zod schema tests, timeout/error UI tests, live Gemini verification. | **YES:** `GEMINI_API_KEY` (+ optional preferred `GEMINI_MODEL`). |
| **09** | XP economy, 20 achievements catalog, `GET /api/achievements`, transactional unlock & duplicate claim prevention, Achievements gallery. | Transaction & idempotency tests (no duplicate XP/achievement claims). | None. |
| **10** | Stage Boss Challenges (L5/10/15/20/25) with Boss Arena UI + Daily Challenges (`GET /api/daily-challenges/today`, `POST /api/daily-challenges/complete`, UTC streaks). | Boss gating tests, UTC daily idempotency & streak tests. | None. |
| **11** | Statistics dashboard (`GET /api/statistics`, Recharts), Verified Performance Receipts (`POST /api/receipts`, `GET /api/receipts/:id`, `PATCH /api/receipts/:id`), PNG/PDF export, WhatsApp share, privacy consent toggle. | Receipt privacy/isolation tests, export service tests, stats aggregation tests. | None. |
| **12** | Global Leaderboard (`GET /api/leaderboard`) with sort filters & public-only projection. | Leaderboard ranking, filter & zero-PII tests. | None. |
| **13** | Centralized `AudioManager`, BGM continuous loop, `game-over` duck/pause & resume, optional SFX hooks, graceful missing-file handling. | AudioManager unit/mock tests + live verification with supplied audio. | **YES:** Supply `background-music` & `game-over` (plus any optional SFX) into `public/audio/`. |
| **14** | Settings page (Audio sliders/mutes, Theme persistence, Display Name edit) synced to `POST /api/player/profile`. | Settings persistence & cross-reload tests. | None. |
| **15** | Full security audit, Firestore Rules emulator tests, Playwright E2E suite, Lighthouse/a11y/contrast check, rate-limit verification. | Full `vitest` + `firestore rules` + `playwright` green run. | None. |
| **16** | Vercel env setup, Firebase authorized domains, Firestore rules/indexes deploy, production build & smoke tests on live URL. | Live production smoke test checklist signed off. | **YES:** Vercel project & Firebase production deploy authorization. |
