# TypeRush 2.0 — Testing & Quality Assurance Strategy

## 1. Testing Principles

1. **No Untested Claims:** No feature or phase is reported as passing unless the corresponding automated test suite or verified check has been executed after the final edit and observed passing.
2. **Shared Truth:** Pure typing math and progression rules are unit-tested directly against `shared/`, guaranteeing identical client and server behavior.
3. **Real Security Boundaries:** Firestore Security Rules and API authorization are tested against real failure cases (unauthenticated requests, cross-user IDOR attempts, direct client DB writes, duplicate reward claims).

---

## 2. Testing Toolchain

| Layer | Tooling | Scope |
| :--- | :--- | :--- |
| **Unit & Domain Logic** | **Vitest** | Typing engine, WPM/accuracy formulas, device classifier, XP/achievement triggers, Zod schemas, audio state machine |
| **UI Components** | **Vitest + React Testing Library** | Theme switcher, DesktopRequiredScreen, TypingArena keystrokes/backspace/focus, Modals, Forms, Error states |
| **Backend API & Integration** | **Vitest + Mock/Emulator Firestore** | Request validation, rate limits, session start/complete transactions, anti-cheat flags, Gemini timeout/error handling |
| **Firestore Security Rules** | **Firebase Emulator + `@firebase/rules-unit-testing`** | Default deny, owner-only reads, public vs private receipts, zero direct client progression writes |
| **End-to-End & Device Gate** | **Playwright** | Full desktop user flows + multi-device emulation (Windows, macOS, small desktop window, Android phone, iPhone, iPad, iPadOS desktop UA, Android tablet) |

---

## 3. Mandatory Test Coverage Matrix

### 3.1 Device Restrictions (Section 22)
- Windows desktop (`Win32`, fine pointer, hover) -> **Allowed**
- Windows touchscreen laptop (`Win32`, `maxTouchPoints: 5`, `any-pointer: fine`, `hover: hover`) -> **Allowed**
- macOS desktop / MacBook (`MacIntel`, `maxTouchPoints: 0`) -> **Allowed**
- Small resized desktop window (`640×480` on Windows/macOS) -> **Allowed**
- Android smartphone (`Android` + `Mobile`) -> **Blocked (Desktop Required)**
- iPhone (`iPhone` UA) -> **Blocked**
- iPad (`iPad` UA) & iPadOS Desktop Mode (`MacIntel` + `maxTouchPoints: 5`) -> **Blocked**
- Android Tablet (landscape `1280×800`, `Android` UA, `pointer: coarse`, `hover: none`) -> **Blocked**

### 3.2 Authentication
- Unauthenticated visit on desktop redirects/renders Sign-In screen (no guest option).
- Google Sign-In success calls `POST /api/auth/session` and loads/creates player profile.
- Logout clears local session and blocks protected routes.
- Protected `/api/*` endpoints return `401` when missing or invalid Bearer token.

### 3.3 Typing Engine & Calculations
- Live & final `rawWpm`, `netWpm`, `accuracy`, `correctChars`, `incorrectChars`, `correctedErrors`, `progressPercent`.
- Space mismatches and punctuation errors properly tracked and highlighted.
- Backspace decrements cursor safely (clamped at `0`) and logs `correctedErrors`.
- Timer starts strictly on first character keystroke, ignores modifier keys.
- Paste/drop blocked; focus loss increments `focusLossCount` and displays resume indicator.
- Double completion submission blocked on client and rejected (`409`) on server.

### 3.4 Progression, XP & Boss/Daily Challenges
- New user starts with Level 1 unlocked and Levels 2–25 locked.
- Passing Level `N` unlocks `N+1`; failing keeps `N+1` locked and awards `0` first-clear XP.
- Replaying completed level awards capped replay XP only.
- Boss Challenge (L5/10/15/20/25) required to unlock next stage.
- Duplicate daily claim or achievement claim inside concurrent transactions awards reward only once.

### 3.5 Gemini AI Integration
- `my_choice`, `ai_choice`, `custom_writing`, and `boss` modes validate input with Zod and persist `passageHistory`.
- Curly quotes / smart punctuation normalized to typing-safe ASCII.
- Simulated Gemini API timeout (`> 15s`) and malformed response return `504`/`502` and render explicit retry error screen (never fake static passage).

### 3.6 Database & Security Rules
- Cross-session persistence across logout/login.
- User A cannot read User B's `users`, `userProgress`, `typingSessions`, `passageHistory`, or private `receipts`.
- Direct client `.set()` / `.update()` on `userProgress` or `leaderboardEntries` denied by Firestore rules.

### 3.7 Audio System
- Autoplay unlock on first user interaction.
- Continuous BGM loop across level transitions without restart.
- Game-over event pauses/ducks BGM and plays `game-over` once; Retry resumes BGM.
- Volume/mute sliders persist across reloads; missing audio files do not crash app.

### 3.8 UI, Theme, Receipts & Exports
- Light/Dark mode toggle, OS `prefers-color-scheme` default, persistence across reload.
- Receipt defaults to `private`, requires explicit consent before switching to `public`, exports valid PNG & PDF blobs, constructs valid WhatsApp share URL.

---

## 4. Standard Verification Commands (From Phase 01 Onward)
- `npm run typecheck` — `tsc --noEmit` across `src/`, `api/`, `shared/`
- `npm run lint` — ESLint checks
- `npm run test:unit` — Vitest unit & component tests
- `npm run test:integration` — API & Firestore Rules tests
- `npm run test:e2e` — Playwright desktop & device-restriction suite
- `npm run build` — Production Vite bundle verification
