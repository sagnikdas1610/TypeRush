# TypeRush 2.0 — UI Design System

## 1. Design Direction

- **Aesthetic:** Clean, precision-crafted desktop gaming platform. Restrained purple & indigo accents, crisp neutral surfaces, disciplined whitespace, and high-contrast tabular telemetry.
- **Explicit Anti-Patterns Avoided:** No gaudy neon glow spam, no childish cartoons, no rainbow gradients, no crowded multi-column noise, no jarring keystroke animations.
- **Themes:** Full **Light Mode** and **Dark Mode** parity. First visit honors OS `prefers-color-scheme`; user overrides persist in `localStorage` (pre-paint `<script>` prevents flash) and sync to Firestore `users/{uid}.preferences.theme`.

---

## 2. Color Tokens (CSS Variables -> Tailwind)

| Token | Light Mode | Dark Mode | Usage |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#F7F8FC` | `#0B0D14` | Primary page background |
| `--bg-surface` | `#FFFFFF` | `#131622` | Cards, panels, sidebar |
| `--bg-elevated` | `#F0F2F8` | `#1B2032` | Hover states, inputs, nested tiles |
| `--border-subtle` | `#E2E6F0` | `#252B40` | Card & divider hairlines |
| `--border-strong` | `#CBD2E3` | `#353E5C` | Focused/active borders |
| `--text-primary` | `#0F172A` | `#F1F5F9` | Headings, active typed text |
| `--text-secondary` | `#475569` | `#94A3B8` | Labels, descriptions |
| `--text-muted` | `#64748B` | `#64748B` | Untyped passage text, metadata |
| `--accent-primary` | `#5B46F6` | `#7C69FF` | Primary CTAs, active nav, caret |
| `--accent-hover` | `#4A35E0` | `#9182FF` | Button hover |
| `--accent-soft` | `#EEF0FF` | `rgba(124, 105, 255, 0.14)` | Selected pills, active badges |
| `--semantic-success` | `#10B981` | `#34D399` | Correct char, passed state |
| `--semantic-warning` | `#F59E0B` | `#FBBF24` | Streak flame, near-limit timer |
| `--semantic-danger` | `#EF4444` | `#F87171` | Incorrect char, fail/game-over |
| `--boss-accent` | `#B91C1C` | `#FB7185` | Boss Challenge crests & gauges |

---

## 3. Typography Scale

- **UI Sans Font:** `'Plus Jakarta Sans', 'Inter', system-ui, sans-serif`
- **Typing & Telemetry Mono Font:** `'JetBrains Mono', 'Fira Code', ui-monospace, monospace` (with `font-variant-numeric: tabular-nums` on all WPM, timers, XP, and receipt numbers so digits never jitter).

| Scale | Size / Line-Height | Weight | Usage |
| :--- | :--- | :--- | :--- |
| `display` | `32px / 40px` | `700` | Page & Hero titles |
| `h1` | `24px / 32px` | `700` | Section headers |
| `h2` | `18px / 26px` | `600` | Card titles, Modal titles |
| `body` | `14px / 22px` | `400/500` | Standard prose, controls |
| `caption` | `12px / 16px` | `500` | Badges, helper labels |
| `passage` | `22px / 38px` | `500` (Mono) | Typing Arena passage display |
| `hud-metric` | `28px / 32px` | `700` (Mono) | Live WPM / Accuracy / Timer |

---

## 4. Spacing, Radius & Elevation

- **Spacing Grid:** `4px` base (`4, 8, 12, 16, 20, 24, 32, 40, 48px`).
- **Radius Tokens:** `sm: 8px` (inputs/badges), `md: 12px` (buttons/inner cards), `lg: 16px` (main cards/modals), `full: 9999px` (pills/avatars).
- **Elevation:**
  - Light mode uses crisp `1px solid var(--border-subtle)` + subtle soft shadow `0 4px 20px rgba(15, 23, 42, 0.04)`.
  - Dark mode relies on luminance step-ups (`#0B0D14` -> `#131622` -> `#1B2032`) + hairline borders rather than heavy drop shadows.

---

## 5. Core Component Library (`src/components/common/` & Layout)

1. **App Shell:** Fixed left sidebar (`248px`, collapsible on smaller desktop windows) with navigation (*Dashboard, Campaign, AI Arena, Daily Challenge, Statistics, Achievements, Leaderboard, Settings*) + Topbar showing Stage/Level pill, Total XP, Streak badge, Audio quick-mute, Theme switcher, and User avatar menu.
2. **Buttons:** `primary` (Indigo fill), `secondary` (Surface + border), `ghost`, `danger`, `boss` (Crimson-Indigo), with unified loading spinner & disabled states.
3. **Cards & Modals:** Consistent `16px` radius, `20px–24px` padding, keyboard-accessible focus trap on modals (`Esc` closes non-locked modals).
4. **Progress Indicators:** Linear XP bar, Stage step track, Level progression nodes (`Locked`, `Unlocked/Current`, `Completed`, `Boss`).
5. **Typing Arena:**
   - Top live HUD bar (Net WPM, Raw WPM, Accuracy %, Errors, Timer, Progress %).
   - Centered max-width `820px` passage card with crisp character states: `correct` (`--semantic-success` or primary), `incorrect` (`--semantic-danger` text + subtle red underline/tint so spaces are visibly marked!), `active` (smooth 2px left caret), `untyped` (`--text-muted`).
   - Focus-loss banner overlay when window blurs.
6. **Boss Challenge Arena:** Distinct crimson-indigo header crest, Boss Title & Minimum Target bar, high-visibility threshold warning strip.
7. **Performance Receipt Card:** Print-clean, fixed-aspect card (`640px` wide) styled for screen inspection and crisp `html-to-image` PNG / `jspdf` PDF capture, displaying Verified Badge, Receipt ID, Player Name, Date, Level/Stage, Net/Raw WPM, Accuracy, Char breakdown, Time, Pass/Fail pill, and XP Earned.
8. **Feedback States:** Toast notifications (top-right stack), Skeleton placeholders matching card geometry, and explicit Error/Retry banners for network/AI failures.

---

## 6. Motion & Performance Rules (Framer Motion)

- **Use Framer Motion for:** Route/modal enter-exit (`150–220ms` ease-out), Level unlock celebration badge, Achievement unlocked toast, Boss intro banner.
- **Do NOT use Framer Motion on:** Individual typed character spans inside the Typing Arena (use CSS classes/caret positioning only) so typing input stays strictly `< 16ms` per keystroke.
- Wrap root in `<MotionConfig reducedMotion="user">` to honor OS accessibility preferences.
