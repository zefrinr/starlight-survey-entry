# TESTLOG — Starlight Survey v2

## 2026-12-04 — fresh rebuild (seed 7)

- Rebuilt from scratch in this session from the v1 design: 12 game sources
  (`tuning`, `rng`, `sector`, `ship`, `survey`, `anomalies`, `world`,
  `input`, `audio`, `render`, `scenes`, `main`) plus `serve.ts` and
  `main.ts`, all written fresh — new module names, new structure, new
  mechanics. `vendor/makefun-game.ts` copied verbatim from the kit.
- New in v2 over v1:
  1. **Anomaly events** (`anomalies.js`): solar flares (rocks 1.9x faster),
     ion storms (scanner 2x faster), comets (fly within 90 px for +60 cr),
     on a 42 s rotation with a live banner and log entries.
  2. **Deep scans** (`survey.js`): a second scanner pass per world, 1.6 s,
     pays +50% of the yield, violet arc, its own log line and sound.
  3. **Clickable star chart**: the minimap is now a course setter — click any
     point on it to navigate there; it also marks comets, caches and the nav
     target. The HUD gained an objective line (nearest unsurveyed world +
     distance) and a deep-scan counter.
  4. **R restart key** (`input.js`/`main.js`): restarts the expedition from
     play, pause, victory or defeat.
  5. **End-of-run summary**: victory and defeat screens now print a stats
     panel — time flown, distance, surveys, deep scans, caches, comets, fuel
     burned, damage taken, rescues, and the full score breakdown.
  6. **Visuals**: shooting stars, moons orbiting Goliath and Verdant, an
     aurora shimmer over Tessell, and a second check mark (✓✓) for worlds
     with a completed deep scan.
- All 12 game sources pass `node --check`. `main.ts` runs under Node 24's
  type stripping: with `screenshots/` empty it refuses with exactly one
  reason ("screenshots/ holds no image"), which is the expected gate
  behaviour.

## 2026-12-04 — screenshots (seed 7, Playwright Chromium)

- Screenshots taken with `shot.mjs` (Playwright, viewport 1280x720, JPEG q85):
  `1-play.jpg` 56,278 B, `2-survey.jpg` 58,501 B, `3-start.jpg` 51,104 B,
  `4-end.jpg` 74,662 B — all under the 256 KiB cap, all 1280x720.
- Determinism: re-running the shot script reproduces all four files byte for
  byte (same sha256 across three runs), so the staged scenes are stable.
- Bugs found by looking at the frames and fixed: planet labels from the title
  screen's sector overlapped the title's control line (labels are now hidden
  on the title screen); a headless rules test caught a deep-scan exploit — a
  surveyed world could be deep-scanned repeatedly for infinite credits
  (deepScans counted 2 after one pass) — now a surveyed + deep-scanned world
  is no longer a scan target.
- Headless rules test (`node /tmp/world-test.mjs`, seed 7): survey of Tessell
  completes (+45 cr, 40 → 85), one deep scan (+23 cr, → 108, deepScans 1),
  anomaly rotation fires in order flare → ion storm → comet with the event
  flag each time and returns to quiet after expiry, comet catch pays +60 cr,
  score formula verified (168 + 25 + 15 + 30 + 51 time = 289).
- Real playtest (no `?shot=`, seed 7): launched with Space, thrust with D/W
  (ship moved, exhaust trail visible, fuel 100% → 95%), paused/resumed with
  P, restarted with R, clicked the star chart — status line confirmed
  "Course set from the star chart." Zero page errors, zero console errors.
  Screenshot saved to `/tmp/playtest-v2.jpg`.
- `main.ts` run with `MAKEFUN_OUTPUT_DIR=/tmp/out-v2`: exit 0, dossier.json
  410,871 B (cap 1.5 MiB). No `http(s)://` reference anywhere under `game/`
  (the game loads no network resources).
- The local server on port 8123 was stopped after the shots.
