# TypeRush 2.0 — Production Deployment Guide

This guide covers end-to-end production provisioning and verification across **Firebase (Auth + Cloud Firestore)** and **Vercel (Frontend + Serverless API)**.

---

## 1. Prerequisites

- A Google Cloud / Firebase project on the Blaze or Spark tier with Cloud Firestore enabled.
- A Vercel account (connected to your Git repository or using the Vercel CLI).
- A Google Gemini API key (`GEMINI_API_KEY`) for AI Arena passage generation.
- Firebase CLI installed (`firebase --version`) and authenticated (`firebase login`).

---

## 2. Firebase Console Configuration

1. **Enable Authentication Providers** (`Authentication -> Sign-in method`):
   - Enable **Google**.
   - Enable **Email/Password** (required for verified email sign-ups).
2. **Configure Authorized Domains** (`Authentication -> Settings -> Authorized domains`):
   - Keep `localhost` for local testing.
   - Add your Vercel production domain (e.g., `typerush-2.vercel.app`) and any custom domain.
3. **Provision Cloud Firestore**:
   - Create a Firestore database in **Production mode** in your chosen region.
4. **Generate Firebase Admin Credentials** (`Project Settings -> Service accounts -> Generate new private key`):
   - Extract `project_id` -> `FIREBASE_PROJECT_ID`
   - Extract `client_email` -> `FIREBASE_CLIENT_EMAIL`
   - Extract `private_key` -> `FIREBASE_PRIVATE_KEY` (preserve `\n` escapes when storing in Vercel or `.env.local`).
5. **Copy Web App Config** (`Project Settings -> General -> Your apps -> Web app`):
   - Record all 6 `VITE_FIREBASE_*` values for Vercel and `.env.local`.

---

## 3. Deploy Firestore DBMS Rules, Indexes & Catalog Seed

TypeRush 2.0 defines strict client-read/server-write Firestore rules (`firestore.rules`), composite query indexes (`firestore.indexes.json`), and a catalog seeding script (`scripts/seedFirestoreDbms.ts`).

1. Link your local workspace to your Firebase project:
   ```bash
   firebase login
   firebase use --add
   ```
2. Deploy security rules and composite indexes:
   ```bash
   firebase deploy --only firestore
   ```
3. Seed the `levelDefinitions` (25 documents) and `achievements` (20 documents) collections using your server-side `FIREBASE_*` variables in `.env.local` (or exported in your shell):
   ```bash
   npx tsx scripts/seedFirestoreDbms.ts
   ```

---

## 4. Vercel Deployment & Environment Variables

`vercel.json` is preconfigured with SPA rewrites, API route mapping, and strict security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security`).

### Configure Vercel Environment Variables
In **Vercel Project Settings -> Environment Variables** (set for **Production** and **Preview**):

| Variable | Visibility | Notes |
| --- | --- | --- |
| `VITE_FIREBASE_API_KEY` | Public client | Firebase Web App API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Public client | `<project>.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | Public client | Firebase project ID |
| `VITE_FIREBASE_STORAGE_BUCKET` | Public client | `<project>.firebasestorage.app` or `.appspot.com` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Public client | Firebase sender ID |
| `VITE_FIREBASE_APP_ID` | Public client | Firebase Web App ID |
| `VITE_APP_URL` | Public client | Deployed HTTPS URL (e.g., `https://typerush.vercel.app`) |
| `FIREBASE_PROJECT_ID` | **Server-only** | Service account project ID |
| `FIREBASE_CLIENT_EMAIL` | **Server-only** | Service account `client_email` |
| `FIREBASE_PRIVATE_KEY` | **Server-only** | Service account `private_key` (with `\n` newlines) |
| `GEMINI_API_KEY` | **Server-only** | Google Gemini Developer API key |
| `GEMINI_MODEL` | **Server-only** | Recommended: `gemini-3.5-flash-lite` |
| `GEMINI_TIMEOUT_MS` | **Server-only** | Recommended: `20000` |

> **Security Rule**: Never commit `.env.local` to Git, and never prefix `FIREBASE_PRIVATE_KEY` or `GEMINI_API_KEY` with `VITE_`.

### Deploy to Production
Connect your Git repository to Vercel (recommended) or deploy directly via Vercel CLI:
```bash
npm i -g vercel
vercel --prod
```

---

## 5. Production Smoke Test & Sign-Off Checklist

### Automated Smoke Test
Run the automated smoke test suite against your live Vercel URL:
```bash
npx tsx scripts/smokeTestProduction.ts https://<your-app>.vercel.app
```
This verifies:
- `GET /` returns HTTP `200` (`text/html`) with TypeRush content
- All 5 `vercel.json` security headers are present
- `GET /audio/background-music.mp3` and `GET /audio/game-over.mp3` return HTTP `200` `audio/*`
- `GET /api/game/levels` without auth returns HTTP `401` (`MISSING_AUTH_TOKEN`)
- `GET /api/receipts/TR-2026-SMOKETEST00` returns HTTP `404` (`RECEIPT_NOT_FOUND`)
- Deep SPA routes (e.g., `/receipt/TR-2026-SMOKETEST00`) rewrite cleanly to `index.html` (`200 text/html`)

*(Use `--local` when testing against a local `vite preview` server where Vercel edge headers are absent.)*

### Manual Production Sign-Off Checklist
- [ ] Desktop browser (`>= 1024px`) passes the Desktop-Only gate; mobile/narrow viewport shows the block screen.
- [ ] Google Sign-In succeeds and provisions `users/{uid}` in Cloud Firestore.
- [ ] Email/Password Sign-Up sends verification email, blocks unverified access on the verification screen (`403 EMAIL_NOT_VERIFIED`), and unlocks full access after email confirmation.
- [ ] Guest Test Mode is **not** shown in production.
- [ ] Background music and Game Over SFX play accurately on user interaction and respect Settings volume/mute toggles.
- [ ] Level 1 Victory and Game Over both display the Official Thermal E-Receipt modal with working PNG and PDF export.
- [ ] Gemini AI Arena generates live passages (`gemini-3.5-flash-lite`).
- [ ] A shared public receipt URL `/receipt/<id>` opens cleanly without logging in, while private receipt IDs return `404`.
