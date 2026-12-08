# TypeRush 2.0 — *"Type Your Limit."*

TypeRush 2.0 is a desktop-first, AI-powered competitive typing platform built with React 19, TypeScript, Tailwind CSS, Vercel Serverless Functions, Cloud Firestore, Firebase Authentication, and Google Gemini AI.

## Core Capabilities

- **Desktop-Only Arena Gate**: Hardware keyboard/desktop enforcement (`>= 1024px` viewport and non-touch primary device) with a dedicated block screen on mobile/tablet devices.
- **25-Level Campaign & Stage Bosses**: 5 progressive stages (Beginner through AI Master), stage Boss Challenges, and UTC Daily Challenges with streak tracking.
- **Google Gemini AI Arena**: Four passage generation modes (`My Choice`, `AI Choice`, `Custom Writing`, and `Adaptive Difficulty`) with server-side caching, validation, and fallback handling.
- **Official Thermal E-Receipts**: Server-verified performance e-bills automatically presented on session completion and Game Over, supporting PNG export (`html-to-image`), PDF export (`jspdf`), WhatsApp share links, and public anti-leakage `/receipts/:id` verification.
- **Verified Authentication & Cloud Firestore DBMS**: Google Sign-In and Email/Password Sign-Up with mandatory email verification (`403 EMAIL_NOT_VERIFIED` enforcement before any database write), server-computed XP & 20 Achievements, and Global Leaderboard rankings.
- **Custom Owner Audio**: Integrated Web/HTMLAudio engine powered by `public/audio/background-music.mp3` and `public/audio/game-over.mp3` with persistent volume/mute settings.

---

## Quick Start (Local Development)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy the environment template to `.env.local` (never commit `.env.local` to Git):
```bash
cp .env.example .env.local
```

- **With Firebase credentials filled in**: Signs in through real Firebase Authentication (Google & Email/Password with verification) and reads/writes Cloud Firestore.
- **Without `VITE_FIREBASE_*` credentials (Local Dev Guest Mode)**: In Vite dev mode (`npm run dev`), the app enables **Guest Test Mode** (`scripts/devLocalApiPlugin.ts`) backed by an in-memory local store so you can test levels, daily challenges, receipts, and leaderboard locally. Guest Mode is automatically disabled in production builds (`import.meta.env.PROD`).
- **Gemini AI Passages**: Set `GEMINI_API_KEY` in `.env.local` (never prefix with `VITE_`).

### 3. Run the dev server
```bash
npm run dev
```

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts Vite dev server + local `/api/*` dev middleware on `http://localhost:5173`. |
| `npm run typecheck` | Runs `tsc --noEmit` across frontend (`tsconfig.app.json`), API (`tsconfig.api.json`), and tooling (`tsconfig.node.json`). |
| `npm run lint` | Runs ESLint across all TypeScript/TSX sources. |
| `npm run test:unit` | Runs Vitest unit tests (`tests/unit`). |
| `npm run test:integration` | Runs Vitest API, security, DBMS, and smoke integration tests (`tests/integration`). |
| `npm run build` | Type-checks and creates the production bundle in `dist/`. |
| `npm run test:e2e` | Runs Playwright end-to-end tests (`tests/e2e`) against `dist/`. |

---

## Environment Variables

See [`.env.example`](.env.example) for the complete template:

- **Public Client Variables (`VITE_*`)**: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_APP_URL`.
- **Server-Only Variables (Vercel / `.env.local` only — NEVER prefix with `VITE_`)**: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL` (recommended: `gemini-3.5-flash-lite`), `GEMINI_TIMEOUT_MS`.

---

## Project Structure

- `src/` — React 19 UI, pages, typing engine components, audio manager, and theme system
- `api/` — Vercel serverless endpoints (`/api/auth`, `/api/player`, `/api/game`, `/api/daily`, `/api/ai`, `/api/receipts`, `/api/social`)
- `shared/` — Shared typing rules, WPM/accuracy engine, XP/achievement logic, Zod schemas, and level definitions
- `scripts/` — Local dev API middleware (`devLocalApiPlugin.ts`), Firestore DBMS catalog seeder (`seedFirestoreDbms.ts`), and production smoke test runner (`smokeTestProduction.ts`)
- `docs/` — Product, architecture, database, API, security, and deployment documentation:
  - [Product Requirements](docs/PRD.md)
  - [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
  - [Database Schema](docs/DATABASE_SCHEMA.md)
  - [API Design](docs/API_DESIGN.md)
  - [Security Plan](docs/SECURITY_PLAN.md)
  - [Production Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
