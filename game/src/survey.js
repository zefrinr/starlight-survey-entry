// Scanning and surveying: what the pilot learns, what it pays, and the log of
// what was found. A scan is a decision: it burns fuel and takes time, and it is
// the only way a planet counts or a hidden cache shows itself.
//
// v2 adds the deep scan: once a world is surveyed, the pilot can hold the scanner
// a second time for a deeper pass that pays half the yield again.
import { DOCK_TUNING, SCAN_TUNING, SHIP_TUNING } from './tuning.js';
import { dist } from './rng.js';

/** The expedition's log: newest first, capped so the panel never grows past the screen. */
export function makeLog() {
  return { entries: [] };
}

export function addLog(log, clock, text, kind) {
  const minutes = Math.floor(clock / 60);
  const seconds = Math.floor(clock % 60);
  const stamp = `T+${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  log.entries.unshift({ stamp, text, kind: kind ?? 'info' });
  if (log.entries.length > 7) log.entries.length = 7;
}

/** Is the ship close enough, and slow enough, to dock at this station? */
export function inDockRange(ship, station) {
  const d = dist(ship.x, ship.y, station.x, station.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  return d < station.radius + DOCK_TUNING.range && speed < DOCK_TUNING.maxSpeed;
}

/** Docked servicing: fuel and hull creep back, each unit charged to the expedition. */
export function serviceDocked(ship, dt, credits) {
  let spent = 0;
  let served = false;
  if (ship.fuel < 100) {
    const want = Math.min(DOCK_TUNING.fuelPerSecond * dt, 100 - ship.fuel);
    const afford = Math.min(want, credits / DOCK_TUNING.costPerUnit);
    ship.fuel += afford;
    spent += afford * DOCK_TUNING.costPerUnit;
    served = served || afford > 0;
  }
  if (ship.hull < 100) {
    const want = Math.min(DOCK_TUNING.repairPerSecond * dt, 100 - ship.hull);
    const afford = Math.min(want, (credits - spent) / DOCK_TUNING.costPerUnit);
    ship.hull += afford;
    spent += afford * DOCK_TUNING.costPerUnit;
    served = served || afford > 0;
  }
  return { spent, served };
}

export const SCAN_SURVEYED = 1;
export const SCAN_DEEP = 2;
export const SCAN_PING = 4;

export function makeScanner() {
  return {
    // The world currently in range (or null).
    target: null,
    // Which pass the scanner is on: 'survey' for the first, 'deep' for the second.
    pass: 'survey',
    // Progress of the current pass, 0..1.
    progress: 0,
    // The expanding ping ring, in px from the ship.
    ping: 0,
    pingX: 0,
    pingY: 0,
  };
}

/**
 * One step of surveying. `scanning` is whether the pilot holds the scanner,
 * `scanBoost` is the ion-storm multiplier (1 normally, 2 in a storm).
 * Returns events as bit flags and fills `progress` (0..1) for the renderer.
 * `onFound` hears about every completed survey, deep scan and ping.
 */
export function stepScanner(scanner, ship, sector, dt, scanning, scanBoost, onFound) {
  let events = 0;
  // Nearest world inside its survey ring, preferring one that still needs a first survey.
  let best = null;
  let bestScore = Infinity;
  for (const world of sector.worlds) {
    if (world.kind === 'station') continue;
    // A world that is surveyed and deep-scanned has nothing left to give.
    if (world.surveyed && world.deepScanned) continue;
    const d = dist(ship.x, ship.y, world.x, world.y) - world.radius;
    if (d >= SCAN_TUNING.ring) continue;
    // A first survey always outranks a deep scan.
    const rank = world.surveyed ? 1000 : 0;
    if (rank + d < bestScore) {
      best = world;
      bestScore = rank + d;
    }
  }
  scanner.target = best;
  scanner.pass = best !== null && best.surveyed ? 'deep' : 'survey';

  if (best !== null && scanning && ship.fuel > 0) {
    const isDeep = scanner.pass === 'deep';
    const seconds = isDeep ? SCAN_TUNING.deepSeconds : SCAN_TUNING.surveySeconds;
    const burn = isDeep ? SHIP_TUNING.deepScanBurn : SHIP_TUNING.scanBurn;
    scanner.progress += (dt / seconds) * scanBoost;
    const used = burn * dt;
    ship.fuel = Math.max(0, ship.fuel - used);
    ship.stats.fuelBurned += used;
    if (scanner.progress >= 1) {
      scanner.progress = 0;
      if (isDeep) {
        best.deepScanned = true;
        events |= SCAN_DEEP;
        onFound({ type: 'deep', place: best });
      } else {
        best.surveyed = true;
        events |= SCAN_SURVEYED;
        onFound({ type: 'survey', place: best });
      }
    }
  } else if (scanner.progress > 0) {
    // Let go of the scanner and the sweep decays: a survey takes one steady pass.
    scanner.progress = Math.max(0, scanner.progress - dt * 0.5);
  }

  // A scan ping: while the scanner runs it sweeps outward and reveals hidden caches.
  if (scanning && ship.fuel > 0) {
    scanner.ping += dt * 340;
    if (scanner.ping > SCAN_TUNING.pingReach) scanner.ping = 0;
    for (const cache of sector.caches) {
      if (cache.found || cache.revealed) continue;
      if (dist(ship.x, ship.y, cache.x, cache.y) < SCAN_TUNING.pingReach) {
        cache.revealed = true;
        scanner.pingX = cache.x;
        scanner.pingY = cache.y;
        events |= SCAN_PING;
        onFound({ type: 'ping', cache });
      }
    }
  } else {
    scanner.ping = 0;
  }
  return events;
}

/** Flying into a revealed cache collects it. */
export function collectCache(ship, cache) {
  if (cache.found) return null;
  if (dist(ship.x, ship.y, cache.x, cache.y) > 70) return null;
  cache.found = true;
  ship.fuel = Math.min(100, ship.fuel + cache.fuel);
  return { credits: cache.credits, fuel: cache.fuel };
}
