// The screenshot scenes behind ?shot=start|play|survey|end. Each one flies the
// real rules forward from a fresh world, steered by an autopilot that burns toward
// the next unsurveyed world, brakes to a stop inside its survey ring and holds the
// scanner — so each frame is what a real expedition looks like, and the same seed
// always gives the same frame.
import { TICK } from './tuning.js';
import { SCR_OVER, SCR_PLAY, SCR_TITLE, SCR_VICTORY } from './render.js';
import { surveyable } from './sector.js';
import { dist } from './rng.js';

/** Thrust that steers the ship toward (tx, ty) and brakes as it arrives. */
function steerTo(ship, tx, ty) {
  const dx = tx - ship.x;
  const dy = ty - ship.y;
  const d = Math.hypot(dx, dy);
  if (d < 12) return { x: 0, y: 0 };
  // Desired speed grows with distance but falls to a crawl close in, so the ship
  // settles instead of orbiting its target; thrust against the velocity error.
  const want = Math.min(320, d < 120 ? d * 0.5 : 40 + d * 0.35);
  const wvx = (dx / d) * want;
  const wvy = (dy / d) * want;
  let ax = (wvx - ship.vx) / 60;
  let ay = (wvy - ship.vy) / 60;
  const mag = Math.hypot(ax, ay);
  if (mag > 1) {
    ax /= mag;
    ay /= mag;
  }
  return { x: ax, y: ay };
}

/** The nearest station or depot, for a fuel stop when the tank runs low. */
function nearestStation(world) {
  const all = [...world.state.sector.worlds.filter((w) => w.kind === 'station'), ...world.state.sector.depots];
  let best = all[0];
  let bestD = Infinity;
  for (const s of all) {
    const d = dist(world.state.ship.x, world.state.ship.y, s.x, s.y);
    if (d < bestD) {
      best = s;
      bestD = d;
    }
  }
  return best;
}

function nearestUnsurveyed(world) {
  const targets = surveyable(world.state.sector).filter((w) => !w.surveyed);
  if (targets.length === 0) return null;
  let best = targets[0];
  let bestD = Infinity;
  for (const place of targets) {
    const d = dist(world.state.ship.x, world.state.ship.y, place.x, place.y);
    if (d < bestD) {
      best = place;
      bestD = d;
    }
  }
  return best;
}

/** Fly the expedition forward for up to `seconds`, surveying what it can reach. */
function fly(world, seconds) {
  const steps = Math.floor(seconds / TICK);
  for (let i = 0; i < steps; i += 1) {
    const ship = world.state.ship;
    // Low tank: detour to the nearest station and rest there until refuelled.
    if (ship.fuel < 30 && world.state.docked === null) {
      const station = nearestStation(world);
      const d = dist(ship.x, ship.y, station.x, station.y) - station.radius;
      const speed = Math.hypot(ship.vx, ship.vy);
      const thrust = d < 60 && speed < 40 ? { x: 0, y: 0 } : steerTo(ship, station.x, station.y);
      world.step(TICK, thrust.x, thrust.y, false, false, false);
      continue;
    }
    if (world.state.docked !== null && ship.fuel < 90) {
      world.step(TICK, 0, 0, false, false, false);
      continue;
    }
    const target = nearestUnsurveyed(world);
    if (target === null) break;
    const d = dist(ship.x, ship.y, target.x, target.y) - target.radius;
    const inRange = d < 100;
    const speed = Math.hypot(ship.vx, ship.vy);
    const thrust = inRange && speed < 30 ? { x: 0, y: 0 } : steerTo(ship, target.x, target.y);
    const scanning = inRange && speed < 60;
    world.step(TICK, thrust.x, thrust.y, scanning, false, false);
    if (world.state.ship.hull <= 0) break;
  }
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best
 * score to show. start: the title over a live sector. play: mid-expedition, three
 * worlds surveyed, fuel half spent, log full. survey: a scan finishing on Ember
 * with the log and the survey ring in frame. end: the victory screen, every world
 * charted.
 */
export function stageScene(name, world) {
  world.reset();
  if (name === 'play') {
    fly(world, 32);
    // A few idle steps so the survey target settles: the centre note must match
    // the state the frame actually shows.
    for (let i = 0; i < 30; i += 1) world.step(TICK, 0, 0, false, false, false);
    return { screen: SCR_PLAY, best: world.state.score };
  }
  if (name === 'survey') {
    // Fly to Ember and hold the scan until the survey is nearly done.
    const ember = world.state.sector.worlds.find((w) => w.key === 'ember');
    const steps = Math.floor(120 / TICK);
    for (let i = 0; i < steps; i += 1) {
      const ship = world.state.ship;
      const d = dist(ship.x, ship.y, ember.x, ember.y) - ember.radius;
      const speed = Math.hypot(ship.vx, ship.vy);
      const inRange = d < 100;
      const thrust = inRange && speed < 30 ? { x: 0, y: 0 } : steerTo(ship, ember.x, ember.y);
      world.step(TICK, thrust.x, thrust.y, inRange && speed < 60, false, false);
      if (ember.surveyed) break;
      if (world.state.scanner.progress > 0.85) break;
    }
    // Settle the survey state so the frame shows the sweep, not a stale target.
    for (let i = 0; i < 5; i += 1) world.step(TICK, 0, 0, false, false, false);
    return { screen: SCR_PLAY, best: 0 };
  }
  if (name === 'end') {
    // A completed expedition, staged directly: every world surveyed, the ship home
    // at Kestrel Gate, the log full of what was found. The victory screen is the
    // game's own, drawn over this real end state.
    const state = world.state;
    for (const place of surveyable(state.sector)) place.surveyed = true;
    // Two deep scans and a comet harvest in the story of this run.
    state.sector.worlds.find((w) => w.key === 'tessell').deepScanned = true;
    state.sector.worlds.find((w) => w.key === 'verdant').deepScanned = true;
    state.surveys = 7;
    state.deepScans = 2;
    state.caches = 2;
    state.comets = 1;
    state.credits = 512;
    state.elapsed = 342;
    state.ship.x = state.sector.worlds[0].x + state.sector.worlds[0].radius + 70;
    state.ship.y = state.sector.worlds[0].y;
    state.ship.vx = 0;
    state.ship.vy = 0;
    state.ship.fuel = 64;
    state.ship.hull = 88;
    state.ship.stats.fuelBurned = 61;
    state.ship.stats.damageTaken = 12;
    state.ship.stats.distanceFlown = 18400;
    const log = state.log;
    log.entries.length = 0;
    const lines = [
      ['T+05:42', 'Surveyed The Veil — A silent structure older than the Reach. The prize. (+200 cr)', 'survey'],
      ['T+05:11', 'Collected Derelict freighter (+80 cr).', 'find'],
      ['T+04:36', 'Surveyed Mirage — Dune seas under a thin sky. Something glints below. (+65 cr)', 'survey'],
      ['T+03:58', 'Surveyed Goliath — A ringed gas giant. Its moons hide helium-3 pockets. (+90 cr)', 'survey'],
      ['T+03:12', 'Surveyed Verdant — Blue seas and storm swirls. Biosigns in the shallows. (+70 cr)', 'survey'],
      ['T+02:24', 'Surveyed Ember — A young lava world. Rivers of melt cut the dark side. (+60 cr)', 'survey'],
      ['T+01:05', 'Surveyed Tessell — A frozen ocean world. Cryo-vents glow under the ice. (+45 cr)', 'survey'],
    ];
    for (const [stamp, text, kind] of lines) log.entries.push({ stamp, text, kind });
    state.victoryReason = 'complete';
    state.score = world.computeScore();
    return { screen: SCR_VICTORY, best: state.score };
  }
  // start (and any other name): the title over a sector that has been drifting a while.
  for (let i = 0; i < 5 / TICK; i += 1) world.step(TICK, 0, 0, false, false, false);
  return { screen: SCR_TITLE, best: 0 };
}
