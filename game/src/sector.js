// The sector: the worlds worth reaching, the rocks between them, the hidden
// caches the scanner can find, and the sky they hang in. Generation is seeded, so
// a seed always builds the same map; only the jitter moves, never the shape of
// the expedition.
import { CACHE_DEFS, DEPOT_DEFS, ROCK_TUNING, SECTOR_H, SECTOR_W, WORLD_DEFS } from './tuning.js';
import { dist, pickOne } from './rng.js';

// A world as the game plays it: anchor position, survey state, drawn details.
function buildWorld(def, rng) {
  const jx = (rng() - 0.5) * 90;
  const jy = (rng() - 0.5) * 90;
  return {
    ...def,
    x: def.x + jx,
    y: def.y + jy,
    surveyed: false,
    // A second, deeper survey pass is available once the first is done.
    deepScanned: false,
    // Surface details the renderer draws: crater spots, storm bands, ring tilt.
    spots: Array.from({ length: 5 }, () => ({
      angle: rng() * Math.PI * 2,
      radius: rng() * 0.62,
      size: 0.08 + rng() * 0.16,
    })),
    band: rng(),
    tilt: (rng() - 0.5) * 0.5,
    // Worlds with moons get one or two little orbiters.
    moons: def.kind === 'giant' || def.kind === 'ocean'
      ? Array.from({ length: def.kind === 'giant' ? 2 : 1 }, () => ({
        orbit: 1.5 + rng() * 0.5,
        speed: 0.15 + rng() * 0.25,
        phase: rng() * Math.PI * 2,
        size: 3 + rng() * 3,
      }))
      : [],
  };
}

export function buildSector(rng) {
  const worlds = WORLD_DEFS.map((def) => buildWorld(def, rng));
  const depots = DEPOT_DEFS.map((def) => buildWorld(def, rng));
  const settled = [...worlds, ...depots];

  const rocks = [];
  let guard = 0;
  while (rocks.length < ROCK_TUNING.count && guard < 4000) {
    guard += 1;
    const x = 200 + rng() * (SECTOR_W - 400);
    const y = 200 + rng() * (SECTOR_H - 400);
    if (settled.some((p) => dist(x, y, p.x, p.y) < p.radius + ROCK_TUNING.keepClear)) continue;
    const heading = rng() * Math.PI * 2;
    const speed = 4 + rng() * ROCK_TUNING.maxSpeed;
    rocks.push({
      x,
      y,
      radius: ROCK_TUNING.minRadius + rng() * (ROCK_TUNING.maxRadius - ROCK_TUNING.minRadius),
      vx: Math.cos(heading) * speed,
      vy: Math.sin(heading) * speed,
      spin: (rng() - 0.5) * 0.8,
      rot: rng() * Math.PI * 2,
      crag: rng(),
    });
  }

  const caches = [];
  for (let i = 0; i < 3; i += 1) {
    const def = CACHE_DEFS[i];
    let x = 0;
    let y = 0;
    let tries = 0;
    do {
      x = 300 + rng() * (SECTOR_W - 600);
      y = 300 + rng() * (SECTOR_H - 600);
      tries += 1;
    } while (tries < 200 && settled.some((p) => dist(x, y, p.x, p.y) < p.radius + 260));
    caches.push({ ...def, x, y, found: false, revealed: false });
  }

  // Star layers for parallax: near stars are bigger and fewer, far stars many and dim.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = [170, 110, 60][layer];
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: rng() * SECTOR_W,
        y: rng() * SECTOR_H,
        layer,
        size: 0.6 + rng() * (layer === 2 ? 1.8 : 1.1),
        twinkle: rng() * Math.PI * 2,
      });
    }
  }

  // Shooting stars: bright streaks that cross the sky every so often.
  const meteors = Array.from({ length: 6 }, () => ({
    x: rng() * SECTOR_W,
    y: rng() * SECTOR_H,
    vx: -(180 + rng() * 220),
    vy: 90 + rng() * 140,
    next: 4 + rng() * 26,
    life: 0,
  }));

  // Nebula blobs: big soft colour washes that make one corner of the map feel different.
  const nebulae = Array.from({ length: 7 }, () => ({
    x: rng() * SECTOR_W,
    y: rng() * SECTOR_H,
    radius: 260 + rng() * 420,
    hue: pickOne(rng, ['#274b8f', '#5b2a6e', '#0f5b4a', '#7a3b1e']),
  }));

  return { worlds, depots, rocks, caches, stars, meteors, nebulae };
}

/** The worlds the expedition can survey, in reach order (home first, the Veil last). */
export function surveyable(sector) {
  return sector.worlds.filter((w) => w.kind !== 'station');
}

/** Every station and depot the ship can dock at. */
export function stations(sector) {
  return [...sector.worlds.filter((w) => w.kind === 'station'), ...sector.depots];
}
