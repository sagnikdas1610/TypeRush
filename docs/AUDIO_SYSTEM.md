# TypeRush 2.0 — Audio System Specification

## 1. Core Asset Policy

- **Owner-Supplied Audio Only:** The project owner will supply the actual background music and sound-effect files.
- **No Fake Final Soundtrack:** TypeRush 2.0 will **never** bundle random stock tracks or Web Audio synthesized beeps as a permanent replacement for the owner's soundtrack.
- **Graceful Degradation:** Any missing audio file (during early development or if optional SFX are not yet supplied) must fail silently/softly—logging a single non-fatal console warning and never throwing unhandled exceptions or interrupting gameplay.

---

## 2. Asset Directory & File Manifest (`public/audio/`)

Supported extensions per asset (resolved in order: `.mp3`, `.ogg`, `.wav`, or explicitly configured manifest):

| Asset Key | Required? | Recommended Filename (`public/audio/`) | Playback Behavior |
| :--- | :---: | :--- | :--- |
| `backgroundMusic` | **Owner-Supplied** | `background-music.mp3` (or `.wav`/`.ogg`) | Loops continuously across gameplay & level transitions |
| `gameOver` | **Owner-Supplied** | `game-over.mp3` (or `.wav`/`.ogg`) | Plays once on failed level/boss/daily; pauses/ducks BGM |
| `levelComplete` | Optional | `level-complete.mp3` | Plays once on passing a level |
| `levelUnlock` | Optional | `level-unlock.mp3` | Plays once when next level unlocks |
| `achievement` | Optional | `achievement.mp3` | Plays once when achievement badge unlocks |
| `uiClick` | Optional | `ui-click.mp3` | Subtle UI interaction sound (debounced) |
| `bossVictory` | Optional | `boss-victory.mp3` | Plays once when clearing a Boss Challenge |

*(A `public/audio/README.md` guide will be created in Phase 01/13 documenting exact drop-in filenames for the owner.)*

---

## 3. `AudioManager` Architecture (`src/services/audio/AudioManager.ts`)

Implemented as a framework-independent singleton mounted at the application root (above React Router) so music never resets when navigating between Dashboard, Levels, and Typing Arena.

### 3.1 Autoplay & Browser Unlock Lifecycle
1. Modern desktop browsers block `audio.play()` until a user gesture (`pointerdown` or `keydown`).
2. `AudioManager` registers a one-time global unlock listener on `window`.
3. Before unlock: calls to `startBackgroundMusic()` mark `desiredBgmState = 'playing'`.
4. Immediately upon the first valid user interaction, `AudioManager` unlocks playback and starts looping `background-music` seamlessly (if `musicEnabled === true`).

### 3.2 Continuous BGM & Game-Over Duck/Pause State Machine

```mermaid
stateDiagram-v2
    [*] --> Locked
    Locked --> PlayingBGM : First user gesture (musicEnabled=true)
    Locked --> MutedOrPaused : First user gesture (musicEnabled=false)
    PlayingBGM --> PlayingBGM : Level change / Route change (NO restart)
    PlayingBGM --> GameOverSequence : Fail event -> pause/duck BGM + play game-over once
    GameOverSequence --> PlayingBGM : Player clicks Retry / Continue (resume BGM)
    PlayingBGM --> MutedOrPaused : User mutes music / turns volume to 0
    MutedOrPaused --> PlayingBGM : User unmutes music
```

### 3.3 Key Technical Guarantees
- **No Unnecessary Restarts:** `startBackgroundMusic()` checks `bgmAudio.paused` and `currentTrack`; if already playing, it is a no-op.
- **Game Over Debounce:** Guards against duplicate `game-over` triggers per session result (`lastGameOverSessionId`). When triggered, pauses (or fades down and pauses) BGM, plays `game-over` once, and sets `bgmInterruptedByGameOver = true`. Clicking **Retry** or returning to Dashboard resumes BGM smoothly.
- **Separate Volume Channels:** Independent `musicVolume` (`0.0–1.0`) and `sfxVolume` (`0.0–1.0`) plus independent `musicEnabled` and `sfxEnabled` booleans.
- **Overlap Prevention:** Short SFX channels clone or reset `currentTime = 0` with a minimum cooldown (`uiClick`: 60ms) so rapid clicks never distort audio.
- **Resource Cleanup:** `dispose()` stops tracks, revokes listeners, and cleans up audio elements on teardown.

---

## 4. Preference Persistence & Settings UI

- **Local Persistence:** `localStorage['typerush_audio_prefs']` saves `{ musicEnabled, sfxEnabled, musicVolume, sfxVolume }` immediately on change.
- **Cloud Sync:** Authenticated preference updates sync to `users/{uid}.preferences.audio` via `POST /api/player/profile`.
- **UI Controls:**
  - Topbar quick-mute toggle (Music/All Audio) + active asset status indicator if owner audio files are missing.
  - Settings page dedicated **Audio Settings** card with independent Music & SFX sliders, mute switches, and a "Test SFX" button.
