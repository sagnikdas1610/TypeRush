# TypeRush 2.0 — Owner Audio Assets Guide

Place audio files directly into this folder (`public/audio/`).
Supported formats: `.mp3`, `.ogg`, or `.wav` (resolved in that order).

## Installed Owner-Supplied Files
- `background-music.mp3` — Installed (`zephiramusic-lofi-gaming-606302`, continuous looping background soundtrack)
- `game-over.mp3` — Installed (`universfield-game-over-kid-voice-clip-352738`, played once on challenge failure; pauses/ducks BGM until retry)

## Optional Sound Effect Files (Not Yet Supplied)
- `level-complete.mp3` — Played on passing a level
- `level-unlock.mp3` — Played when unlocking a new level
- `achievement.mp3` — Played when unlocking an achievement badge
- `ui-click.mp3` — Subtle UI interaction click
- `boss-victory.mp3` — Played on clearing a Boss Challenge

Missing optional files are handled gracefully by `AudioManager` without breaking gameplay.
