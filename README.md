# TypeRush 2.0 — *"Type Your Limit."*

[![Live Demo](https://img.shields.io/badge/Live%20Demo-typerush--rho--two.vercel.app-0F172A?style=for-the-badge&logo=vercel)](https://typerush-rho-two.vercel.app)
[![React 19](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Auth%20%26%20Firestore-DD2C00?style=flat-square&logo=firebase)](https://firebase.google.com/)
[![Google Gemini](https://img.shields.io/badge/Google%20Gemini-AI%20Arena-4285F4?style=flat-square&logo=google)](https://ai.google.dev/)

TypeRush 2.0 is a desktop-only, AI-powered competitive typing platform built with **React 19**, **TypeScript**, **Tailwind CSS v4**, **Vercel Serverless Functions**, **Cloud Firestore**, **Firebase Authentication**, and **Google Gemini AI**.

## Live Demo

- **Production Web App:** https://typerush-rho-two.vercel.app

---

## Core Features

- **Desktop-Only Arena Gate**: Enforces desktop/hardware-keyboard gameplay (`>= 1024px` viewport and non-touch primary device) with a dedicated block screen on mobile/tablet devices.
- **25-Level Campaign & Stage Bosses**: Five progressive stages (*Beginner* through *AI Master*), high-accuracy Stage Boss Trials, and UTC Daily Challenges with server-tracked streaks.
- **Google Gemini AI Arena**: Four passage generation modes (`My Choice`, `AI Choice`, `Custom Writing`, and `Adaptive Difficulty`) with Zod output validation, prompt-injection hardening, and deterministic fallbacks.
- **Official Thermal E-Receipts**: Server-verified performance e-bills automatically presented on Victory and Game Over, with high-DPI PNG export (`html-to-image`), A4 PDF export (`jspdf`), WhatsApp share links, and public `/receipt/:receiptId` verification (with `404` anti-leakage for private receipts).
- **Verified Authentication & Cloud Firestore DBMS**: Google Sign-In and Email/Password Sign-Up with strict `email_verified` enforcement (`403 EMAIL_NOT_VERIFIED` before any database write), server-computed XP, 20 Achievements, and Global Leaderboard rankings.
- **Custom Owner Audio Engine**: Seamless background music loop and Game Over transition SFX (`public/audio/background-music.mp3` & `public/audio/game-over.mp3`) with persistent user volume and mute settings.

---

## Tech Stack & Architecture

- **Frontend**: React 19, TypeScript, Vite 8, React Router v7, Framer Motion, Recharts, Lucide Icons, Tailwind CSS v4
- **Backend API**: Vercel Serverless Functions (`api/*.ts`) executing on Node.js ESM with strict Zod request schemas and rate limiting
- **Auth & Database**: Firebase Client Auth (`firebase`) + Firebase Admin SDK (`firebase-admin`) + Cloud Firestore with locked-down client write rules (`firestore.rules`) and 10 composite indexes (`firestore.indexes.json`)
- **AI Engine**: Server-only `@google/genai` integration (`gemini-3.5-flash-lite`)

---

## Security & Verification

- Client source (`src/`) contains **zero** server credentials (`GEMINI_API_KEY`, `FIREBASE_PRIVATE_KEY`, or `firebase-admin`).
- All Firestore mutations (`users`, `userProgress`, `typingSessions`, `receipts`, `leaderboardEntries`, `dailyCompletions`, `userAchievements`) happen exclusively inside server-side transactions.
- `vercel.json` enforces strict response headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).
- `.github/workflows/ci.yml` automatically validates `typecheck`, `lint`, `test:integration`, `test:unit`, and `build` on every push and pull request.

---

## Quick Start (Local Development)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy [`.env.example`](.env.example) to `.env.local` (never commit `.env.local` to Git):
```bash
cp .env.example .env.local
```

- **With Firebase credentials set**: Authenticates against your Firebase project (Google & Email/Password with verification) and persists to Cloud Firestore.
- **Without `VITE_FIREBASE_*` credentials (Local Dev Guest Mode)**: Vite dev mode (`npm run dev`) enables **Guest Test Mode** (`scripts/devLocalApiPlugin.ts`) backed by an in-memory local store. Guest Mode is automatically disabled in production builds (`import.meta.env.PROD`).
- **Gemini AI Passages**: Set `GEMINI_API_KEY` in `.env.local` (server-side only; never prefix with `VITE_`).

### 3. Start local development
```bash
npm run dev
```

---

## Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Starts Vite dev server + local `/api/*` dev middleware on `http://localhost:5173`. |
| `npm run typecheck` | Runs `tsc --noEmit` across frontend (`tsconfig.app.json`), API (`tsconfig.api.json`), and tooling (`tsconfig.node.json`). |
| `npm run lint` | Runs ESLint across all TypeScript/TSX files. |
| `npm run test:unit` | Runs Vitest unit tests (`tests/unit`). |
| `npm run test:integration` | Runs Vitest API, security, DBMS, and smoke integration tests (`tests/integration`). |
| `npm run build` | Type-checks and builds the production bundle into `dist/`. |
| `npm run test:e2e` | Runs Playwright end-to-end tests (`tests/e2e`) against `dist/`. |

---

## Environment Variables

See [`.env.example`](.env.example) for the complete template:

| Scope | Variables |
| --- | --- |
| **Public Client (`VITE_*`)** | `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_APP_URL` |
| **Server-Only (Never `VITE_*`)** | `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL` (`gemini-3.5-flash-lite`), `GEMINI_TIMEOUT_MS` |

---

## Testing & Production Smoke Verification

```bash
# Run full local automated verification
npm run typecheck
npm run lint
npm run test:integration
npm run test:unit
npm run build
npm run test:e2e

# Verify a live Vercel deployment
npx tsx scripts/smokeTestProduction.ts https://typerush-rho-two.vercel.app
```

---

## Project Structure

```text
typerush-2/
├── api/                 # Vercel serverless functions & Firebase Admin / Gemini clients
├── docs/                # Architecture, PRD, database schema, security plan & deploy guide
├── public/audio/        # Owner MP3 audio assets (BGM & Game Over)
├── scripts/             # Dev API middleware, Firestore catalog seeder & live smoke test
├── shared/              # Shared typing metrics engine, level definitions & Zod schemas
├── src/                 # React 19 UI, pages, typing arena, theme, audio & auth providers
├── tests/               # Vitest unit/integration suites + Playwright E2E specs
├── firestore.rules      # Locked-down Cloud Firestore security rules
├── firestore.indexes.json
└── vercel.json          # API/SPA rewrites & HTTP security headers
```

---

## Documentation

- [Product Requirements (PRD)](docs/PRD.md)
- [System Architecture](docs/SYSTEM_ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [API Design](docs/API_DESIGN.md)
- [Security Plan](docs/SECURITY_PLAN.md)
- [Development Roadmap](docs/DEVELOPMENT_ROADMAP.md)
- [Production Deployment Guide](docs/DEPLOYMENT_GUIDE.md)
