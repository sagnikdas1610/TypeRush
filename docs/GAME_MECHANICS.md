# TypeRush 2.0 — Game Mechanics, Progression & Economy

## 1. Pure Typing Engine Specification (`shared/engine/`)

The typing engine is implemented as pure, framework-agnostic TypeScript with zero React/DOM dependencies so unit tests and server validation execute the exact same formulas.

### 1.1 Session State Machine
`idle` -> (first printable character key) -> `running` -> `completed` | `failed_timeout` | `abandoned`

### 1.2 Input & Validation Rules
- **Character Matching:** Exact UTF-8 code-unit comparison after server passage normalization (standard ASCII spaces, quotes, hyphens, punctuation).
- **Spaces & Punctuation:** Treated identically to alphanumeric characters; missing or extra spaces count as incorrect characters and block final completion until resolved or matched at passage length.
- **Backspace Behavior:** Moves cursor back 1 index (minimum `0`). If the character being deleted was incorrect, increments `correctedErrors` (so accuracy reflects mistakes even if fixed, while final Net WPM rewards clean resolution).
- **Paste / Drop / Autocomplete Protection:** `onPaste`, `onDrop`, and browser spellcheck/autocomplete are disabled on the typing input capture surface.
- **Timer Precision:**
  - Client starts `performance.now()` on the **first valid keystroke** (not on page load).
  - Server records `startedAt` at `/api/game/start` and `completedAt` at `/api/game/complete` to enforce realistic human duration bounds.
  - **Window Focus Loss:** If browser tab/window loses focus during an active run, `focusLossCount` increments and a visual *"Click or focus arena to resume typing"* indicator shows; in campaign/boss/daily modes the timer keeps running to prevent pause-abuse.
- **Double Submission Guard:** Submitting transitions client state to `submitting` immediately and locks the session; backend enforces `status === 'in_progress'` inside a Firestore transaction.

### 1.3 Canonical Typing Formulas

Let:
- $T_{\text{ms}} = \max(\text{elapsedMs}, 1000)$ (minimum 1-second floor to avoid division spikes)
- $T_{\text{min}} = \frac{T_{\text{ms}}}{60000}$
- $C_{\text{typed}} = \text{typedText.length}$
- $C_{\text{correct}} = \text{count of indices } i \text{ where } \text{typedText}[i] === \text{passageText}[i]$
- $C_{\text{incorrect}} = C_{\text{typed}} - C_{\text{correct}}$
- $K_{\text{total}} = \max(1, \text{totalKeystrokes})$ (printable keystrokes, excluding Backspace)
- $K_{\text{correct}} = \text{correctKeystrokes}$

$$\text{Raw WPM} = \text{round}_1\left(\frac{C_{\text{typed}} / 5}{T_{\text{min}}}\right)$$

$$\text{Net WPM} = \text{round}_1\left(\frac{C_{\text{correct}} / 5}{T_{\text{min}}}\right)$$

$$\text{Accuracy (\%)} = \text{round}_1\left(\frac{K_{\text{correct}}}{K_{\text{total}}} \times 100\right)$$

$$\text{Progress (\%)} = \min\left(100, \text{round}_1\left(\frac{C_{\text{typed}}}{\text{passageText.length}} \times 100\right)\right)$$

$$\text{Total Errors} = C_{\text{incorrect}} + \text{correctedErrors}$$

**Server Reconciliation Rule:** The server verifies `typedText` against canonical `passageText` to compute `correctChars` and `incorrectChars` directly, clamps `correctKeystrokes <= totalKeystrokes` and `correctKeystrokes <= typedText.length + correctedErrors`, and checks timing plausibility against `serverElapsedMs`.

---

## 2. Complete 25-Level Campaign Matrix (5 Stages × 5 Levels)

| Lvl | Stage | Title | Boss | Difficulty | Source | Words | Time Limit | Min WPM | Min Acc | 1st Clear XP | Replay XP |
| :-: | :--- | :--- | :-: | :--- | :--- | :---: | :---: | :-: | :-: | :-: | :-: |
| **1** | 1: Beginner | Home Row Warmup | — | Beginner | Curated | 20–25 | None | 18 | 88% | 100 | 20 |
| **2** | 1: Beginner | Everyday Words | — | Beginner | Curated | 25–30 | None | 22 | 89% | 120 | 25 |
| **3** | 1: Beginner | Short Sentences | — | Beginner | Curated | 30–35 | None | 25 | 90% | 140 | 25 |
| **4** | 1: Beginner | Capital & Comma | — | Beginner | Curated | 35–40 | 120s | 28 | 91% | 160 | 30 |
| **5** | 1: Beginner | **Gatekeeper Trial** | **YES** | Beginner | AI Boss | 45–55 | 120s | 32 | 92% | 300 | 50 |
| **6** | 2: Intermediate | Rhythm Flow | — | Intermediate | Curated | 40–50 | 120s | 35 | 92% | 180 | 35 |
| **7** | 2: Intermediate | Punctuation Pulse | — | Intermediate | Curated | 45–55 | 120s | 38 | 92% | 200 | 35 |
| **8** | 2: Intermediate | Compound Clauses | — | Intermediate | Curated | 50–60 | 120s | 42 | 93% | 220 | 40 |
| **9** | 2: Intermediate | Sustained Pace | — | Intermediate | Curated | 55–65 | 120s | 45 | 93% | 240 | 40 |
| **10** | 2: Intermediate | **Tempo Warden** | **YES** | Intermediate | AI Boss | 65–75 | 135s | 48 | 94% | 450 | 65 |
| **11** | 3: Advanced | Numeric Precision | — | Advanced | Curated | 55–65 | 135s | 50 | 93% | 260 | 45 |
| **12** | 3: Advanced | Symbols & Brackets | — | Advanced | Curated | 60–70 | 135s | 53 | 94% | 280 | 45 |
| **13** | 3: Advanced | Lexical Depth | — | Advanced | Curated | 65–75 | 135s | 56 | 94% | 300 | 50 |
| **14** | 3: Advanced | Multi-Clause Prose | — | Advanced | Curated | 70–80 | 135s | 58 | 94% | 320 | 50 |
| **15** | 3: Advanced | **Syntax Sentinel** | **YES** | Advanced | AI Boss | 80–95 | 150s | 62 | 95% | 650 | 80 |
| **16** | 4: Expert | Systems & Code Prose | — | Expert | Curated | 70–85 | 140s | 64 | 95% | 350 | 55 |
| **17** | 4: Expert | Dense Punctuation | — | Expert | Curated | 75–90 | 140s | 67 | 95% | 380 | 55 |
| **18** | 4: Expert | Rapid Precision | — | Expert | Curated | 80–95 | 140s | 70 | 95% | 410 | 60 |
| **19** | 4: Expert | Pressure Endurance | — | Expert | Curated | 85–100 | 145s | 73 | 96% | 440 | 65 |
| **20** | 4: Expert | **Precision Sovereign** | **YES** | Expert | AI Boss | 95–115 | 160s | 76 | 96% | 900 | 100 |
| **21** | 5: AI Master | Adaptive Genesis | — | Master | AI Adaptive | 85–100 | 150s | 78 | 96% | 500 | 70 |
| **22** | 5: AI Master | Domain Synthesis | — | Master | AI Adaptive | 90–105 | 150s | 81 | 96% | 540 | 75 |
| **23** | 5: AI Master | Polymath Sprint | — | Master | AI Adaptive | 95–115 | 155s | 84 | 97% | 580 | 80 |
| **24** | 5: AI Master | Near-Zero Margin | — | Master | AI Adaptive | 100–120 | 160s | 88 | 97% | 620 | 85 |
| **25** | 5: AI Master | **Apex AI Overlord** | **YES** | Master | AI Boss | 120–140 | 180s | 92 | 97.5% | 1500 | 150 |

---

## 3. Boss Challenge Mechanics

- Levels **5, 10, 15, 20, and 25** are Boss Challenges at the end of each stage.
- **Visual Arena:** Dedicated Boss Banner, Stage Boss crest, prominent minimum WPM & accuracy target gauges, countdown bar, and `boss-victory` SFX upon clearing.
- **Progression Gate:** Passing Level 5 unlocks Stage 2 (Level 6); passing Level 25 completes the campaign.
- **Stage Completion Bonus:** First clear of any Boss grants an additional `+250 * stage` bonus XP (e.g., +250 for Stage 1, +1250 for Stage 5).

---

## 4. XP & Reward Economy

| Source | Reward Rule | Anti-Abuse Guard |
| :--- | :--- | :--- |
| **First Level Clear** | Full `firstClearXp` per level | Checked via `levelStates[lvl].completed === false` inside transaction |
| **Level Replay** | `replayXp` (15–20% of first clear) | Daily cap of max 10 rewarded replays/day; must pass level thresholds |
| **Personal Best WPM** | `+50 XP` when beating previous `bestWpm` by `>= 2 WPM` (after >= 3 sessions) | Requires clean, anti-cheat-free session |
| **AI Free-Play Session** | `50 + round(words / 2)` XP (cap 120 XP) on completion with `accuracy >= 85%` | Server-bound `passageId`, daily cap of 10 AI sessions |
| **Daily Challenge** | `250 XP` + `min(streak * 25, 250) XP` streak bonus | Locked by `dailyCompletions/{uid}_{dateKey}` |
| **Achievements** | `100` to `1000 XP` one-time per badge | Locked by `userAchievements/{uid}_{achievementId}` |

---

## 5. Achievements Catalog (20 Badges)

| ID | Title | Category | Trigger Condition (Server-Verified) | XP |
| :--- | :--- | :--- | :--- | :-: |
| `first_blood` | First Keystroke | Progression | Complete Level 1 | 100 |
| `stage_1_clear` | Beginner Graduate | Boss | Pass Level 5 Boss | 200 |
| `stage_2_clear` | Intermediate Victor | Boss | Pass Level 10 Boss | 300 |
| `stage_3_clear` | Advanced Challenger | Boss | Pass Level 15 Boss | 450 |
| `stage_4_clear` | Expert Tactician | Boss | Pass Level 20 Boss | 650 |
| `stage_5_clear` | TypeRush Sovereign | Boss | Pass Level 25 Final Boss | 1000 |
| `speed_40` | Breaking 40 | Speed | Net WPM >= 40 in any passed session | 100 |
| `speed_60` | Velocity 60 | Speed | Net WPM >= 60 in any passed session | 200 |
| `speed_80` | Rapid Fire 80 | Speed | Net WPM >= 80 in any passed session | 350 |
| `speed_100` | Triple Digit Club | Speed | Net WPM >= 100 in any passed session | 600 |
| `perfectionist` | Zero Flaws | Accuracy | 100.0% accuracy with 0 total errors (>= 30 words) | 300 |
| `sharp_98` | Surgical Precision | Accuracy | >= 98.0% accuracy across 5 completed sessions | 250 |
| `ai_explorer` | Prompt Explorer | AI Mastery | Complete 1 AI Mode session (`my_choice`/`ai_choice`/`custom`) | 150 |
| `ai_architect` | Custom Crafter | AI Mastery | Complete 5 Custom Writing AI sessions | 300 |
| `ai_veteran` | AI Collaborator | AI Mastery | Complete 15 AI sessions total | 450 |
| `daily_first` | Daily Devotee | Streak | Complete your first Daily Challenge | 150 |
| `streak_3` | Three-Day Spark | Streak | Reach a 3-day Daily Challenge streak | 250 |
| `streak_7` | Weekly Warrior | Streak | Reach a 7-day Daily Challenge streak | 500 |
| `streak_30` | Iron Discipline | Streak | Reach a 30-day Daily Challenge streak | 1000 |
| `receipt_sharer` | Verified Typist | Social | Generate your first Performance Receipt | 100 |

---

## 6. Daily Challenges & Adaptive Difficulty

### 6.1 Daily Challenge UTC Rules
- Day boundary is strictly **UTC midnight** (`YYYY-MM-DD`).
- All players receive the same daily passage (`dailyChallenges/{YYYY-MM-DD}`) generated once on first request.
- Streak increments (`+1`) if `lastDailyCompletedDate === yesterdayUtc`; resets to `1` if a UTC day was missed; remains unchanged if replayed on the same day (duplicate XP blocked).

### 6.2 Adaptive Difficulty Rules
- Inspects player's last 10 verified sessions:
  - Rolling Net WPM, Rolling Accuracy, Error Rate (`totalErrors / totalChars`), Pass Rate.
  - **Step Up:** If Pass Rate `>= 80%`, Avg Accuracy `>= 95%`, and Avg WPM exceeds current tier baseline by `+8 WPM`, recommend next higher difficulty tier.
  - **Reinforce / Stabilize:** If Avg Accuracy `< 91%` or Pass Rate `< 50%`, recommend accuracy-focused shorter passages at current or one-step-lower difficulty.
  - **Hold & Stretch:** Otherwise maintain current difficulty with moderate length increase.
