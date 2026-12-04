# starlight-survey-entry

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/zefrinr/starlight-survey-entry/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/zefrinr/starlight-survey-entry/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

**Starlight Survey** — pilot a survey ship across the Kestrel Reach, a living
sector of seven worlds. Burn fuel to move, hold the scanner to survey each
world, scan it a second time for the deep-scan pay, chase comets, ride out
anomalies, find the caches the dark is hiding, and bring the survey home
before the mission window closes. Every burn is a decision: thrust costs
fuel, scanning costs fuel, and the further worlds pay the most.

## The game

- **Newtonian flight** — thrust in any direction with WASD or the arrow keys;
  the ship drifts, so stopping takes a counter-burn. Click a planet — or a
  point on the star chart — to set a course.
- **Surveying, twice** — hold E inside a planet's survey ring to chart it, then
  hold E again for a deep scan worth half the yield on top. Each world has its
  own look, blurb and payout, and The Veil at the far edge pays the most.
- **Anomaly events** — solar flares whip the asteroids faster, ion storms make
  the scanner run twice as fast, and comets cross the sector carrying data
  worth 60 credits to whoever flies close enough to harvest it.
- **Fuel as the real resource** — thrust and scanning burn it; dock at Kestrel
  Gate or a fuel depot to refuel and repair, or call a rescue tug when the
  tank runs dry.
- **Hidden caches** — scan pings reveal derelicts, ice caches and signal
  buoys; fly to the marker to collect them.
- **Hazards** — drifting asteroids damage the hull; the mission clock runs 10
  minutes.
- **A living log** — every survey, deep scan, find and strike is written to the
  discovery log with a mission timestamp, and the star chart tracks what is
  charted. The HUD's objective line always names the nearest unsurveyed
  world and how far away it is.
- **Original everything** — the sector, names, art and sounds are made for this
  game; sounds are synthesized in code, no audio files.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: `game/index.html` and its ES modules are plain
static files. Screenshots are real renders of the game's own code, staged
with `?shot=start|play|survey|end&seed=7` (see `shots.json` and `shot.mjs`),
and re-taking them reproduces the same four files byte for byte.

## Scoring

- Survey a world: its yield in credits (45–200, The Veil pays 200).
- Deep scan a surveyed world: +50% of its yield.
- Hidden cache: 30–80 credits (ice caches also add 40 fuel).
- Comet data: 60 credits.
- Final score: credits banked + 25 per survey + 15 per deep scan + 50 per
  cache + 30 per comet + a time bonus of 1 point per 10 seconds left on the
  mission clock. Docking, fuel and repairs cost credits, so every detour is
  a trade against the score.

## How it plays

Launch from Kestrel Gate, thrust toward the nearest unsurveyed world (or
click it — or the star chart — to set a course), hold E in its survey ring
until the sweep finishes, then hold E once more for the deep scan. Watch the
fuel gauge: a full tank is about a minute of thrust, and docking at a station
refuels and repairs for a few credits. When an ion storm hits, survey fast;
when a comet crosses, chase it. If the tank runs dry far from help, Space
calls a rescue tug for 30 credits. Survey all seven worlds for the Expedition
Complete screen, or dock back at Kestrel Gate any time after the first survey
Press R any time to restart the expedition.

## Controls

| Key | Action |
| --- | --- |
| WASD / arrows | Thrust (Newtonian — counter-burn to stop) |
| E (hold) | Scan — survey, then deep-scan a surveyed world |
| Click a planet | Set course to it |
| Click the star chart | Set course to that sector point |
| Space / Enter | Launch, confirm, call a rescue tug when out of fuel |
| P / Esc | Pause |
| R | Restart the expedition |
| M | Mute |

## How it plays

---

<sub>Entered on [make.fun](https://make.fun/?ref=zefrinr&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
