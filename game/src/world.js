// The game's rules and state, with no drawing and no browser in it: the ship, the
// sector, surveying, deep scans, anomalies, docking, the mission clock and the
// score. step() advances one fixed step and returns what happened as bit flags,
// so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns, except the log's short entries.
import { ANOMALY_TUNING, MISSION_TIME, SECTOR_H, SECTOR_W, SHIP_TUNING } from './tuning.js';
import { buildSector, stations, surveyable } from './sector.js';
import { applyThrust, coast, makeShip, strikeShip } from './ship.js';
import { SCAN_DEEP, SCAN_PING, SCAN_SURVEYED, addLog, collectCache, inDockRange, makeLog, makeScanner, serviceDocked, stepScanner } from './survey.js';
import { catchComet, makeAnomalies, rockBoost, scanBoost, stepAnomalies } from './anomalies.js';
import { dist } from './rng.js';

export const EV_SURVEYED = 1;
export const EV_DEEP = 2;
export const EV_PING = 4;
export const EV_CACHE = 8;
export const EV_HIT = 16;
export const EV_OVER = 32;
export const EV_VICTORY = 64;
export const EV_DOCKED = 128;
export const EV_RESCUE = 256;
export const EV_ANOMALY = 512;
export const EV_COMET = 1024;

const RESCUE_COST = 30;
const RESCUE_FUEL = 50;

function bounceOffEdge(ship) {
  const m = SHIP_TUNING.radius + 4;
  if (ship.x < m) { ship.x = m; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > SECTOR_W - m) { ship.x = SECTOR_W - m; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < m) { ship.y = m; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > SECTOR_H - m) { ship.y = SECTOR_H - m; ship.vy = -Math.abs(ship.vy) * 0.5; }
}

export function createWorld(rng) {
  const sector = buildSector(rng);
  const home = sector.worlds[0];
  const ship = makeShip(home.x + home.radius + 170, home.y);
  const scanner = makeScanner();
  const log = makeLog();
  const anomalies = makeAnomalies();
  const state = {
    ship,
    sector,
    scanner,
    log,
    anomalies,
    credits: 40,
    elapsed: 0,
    surveys: 0,
    deepScans: 0,
    caches: 0,
    comets: 0,
    docked: null,
    dockedAnnounced: false,
    // Click-to-navigate target: {x, y, label} or null.
    nav: null,
    rescued: 0,
    overReason: null,
    victoryReason: null,
    score: 0,
    // The nearest unsurveyed world, recomputed each step for the HUD's objective line.
    objective: null,
    objectiveDist: 0,
  };

  function reset() {
    const fresh = buildSector(rng);
    // The sector is regenerated from the same generator, so reset keeps the map
    // the seed promised; only the ship and the expedition start over.
    state.sector.worlds = fresh.worlds;
    state.sector.depots = fresh.depots;
    state.sector.rocks = fresh.rocks;
    state.sector.caches = fresh.caches;
    state.sector.stars = fresh.stars;
    state.sector.meteors = fresh.meteors;
    state.sector.nebulae = fresh.nebulae;
    const h = state.sector.worlds[0];
    ship.x = h.x + h.radius + 170;
    ship.y = h.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.angle = -Math.PI / 2;
    ship.fuel = 100;
    ship.hull = 100;
    ship.grace = 0;
    ship.trail.length = 0;
    ship.stats.fuelBurned = 0;
    ship.stats.damageTaken = 0;
    ship.stats.distanceFlown = 0;
    scanner.target = null;
    scanner.pass = 'survey';
    scanner.progress = 0;
    scanner.ping = 0;
    log.entries.length = 0;
    state.anomalies.kind = 'none';
    state.anomalies.timer = ANOMALY_TUNING.gapSeconds;
    state.anomalies.count = 0;
    state.anomalies.comet = null;
    state.anomalies.started = null;
    state.anomalies.ended = null;
    state.credits = 40;
    state.elapsed = 0;
    state.surveys = 0;
    state.deepScans = 0;
    state.caches = 0;
    state.comets = 0;
    state.docked = null;
    state.dockedAnnounced = false;
    state.nav = null;
    state.rescued = 0;
    state.overReason = null;
    state.victoryReason = null;
    state.score = 0;
    state.objective = null;
    state.objectiveDist = 0;
    addLog(log, 0, 'Expedition launched from Kestrel Gate. Survey all seven worlds.', 'info');
  }

  function timeBonus() {
    return Math.max(0, Math.floor((MISSION_TIME - state.elapsed) / 10));
  }

  function computeScore() {
    return state.credits + 25 * state.surveys + 15 * state.deepScans + 50 * state.caches + 30 * state.comets + timeBonus();
  }

  function onFound(found) {
    if (found.type === 'survey') {
      const place = found.place;
      state.surveys += 1;
      state.credits += place.yield;
      addLog(log, state.elapsed, `Surveyed ${place.name} — ${place.blurb} (+${place.yield} cr)`, 'survey');
      if (place.kind === 'artifact') {
        addLog(log, state.elapsed, 'The Veil answers: a star chart to a cache, already marked.', 'find');
      }
    } else if (found.type === 'deep') {
      const place = found.place;
      const pay = Math.round(place.yield * 0.5);
      state.deepScans += 1;
      state.credits += pay;
      addLog(log, state.elapsed, `Deep scan of ${place.name}: core samples, mineral veins (+${pay} cr)`, 'survey');
    } else if (found.type === 'ping') {
      addLog(log, state.elapsed, `Scan ping: ${found.cache.hint}. Fly to the marker to collect it.`, 'find');
    }
  }

  /**
   * One fixed step. `tx, ty` is the thrust vector, `scanning` holds the scanner,
   * `rescue` asks for the emergency tug, `returnHome` ends the expedition docked.
   */
  function step(dt, tx, ty, scanning, rescue, returnHome) {
    let events = 0;
    state.elapsed += dt;

    // Anomaly events tick, and the rocks speed up while a flare burns.
    stepAnomalies(anomalies, dt, rng);
    const boost = rockBoost(anomalies);
    if (anomalies.started !== null) {
      const label = anomalies.started === 'flare'
        ? 'SOLAR FLARE — asteroids are moving faster. Keep clear!'
        : anomalies.started === 'storm'
          ? 'ION STORM — scanner runs twice as fast. Survey now!'
          : 'COMET CROSSING — a comet is crossing the sector. Fly close to harvest its data!';
      addLog(log, state.elapsed, label, 'find');
      events |= EV_ANOMALY;
    }
    if (anomalies.ended !== null) {
      addLog(log, state.elapsed, `The ${anomalies.ended === 'flare' ? 'solar flare' : anomalies.ended === 'storm' ? 'ion storm' : 'comet'} has passed.`, 'info');
    }

    // Rocks drift and turn, bouncing softly off the sector's edge.
    for (const rock of sector.rocks) {
      rock.x += rock.vx * boost * dt;
      rock.y += rock.vy * boost * dt;
      rock.rot += rock.spin * dt;
      if (rock.x < rock.radius || rock.x > SECTOR_W - rock.radius) rock.vx *= -1;
      if (rock.y < rock.radius || rock.y > SECTOR_H - rock.radius) rock.vy *= -1;
    }

    // Shooting stars streak across the sky on their own timer.
    for (const meteor of sector.meteors) {
      if (meteor.life > 0) {
        meteor.life -= dt;
        meteor.x += meteor.vx * dt;
        meteor.y += meteor.vy * dt;
      } else {
        meteor.next -= dt;
        if (meteor.next <= 0) {
          meteor.life = 0.9;
          meteor.next = 6 + rng() * 22;
          meteor.x = rng() * SECTOR_W;
          meteor.y = rng() * SECTOR_H * 0.5;
        }
      }
    }

    applyThrust(ship, dt, tx, ty);
    coast(ship, dt);
    bounceOffEdge(ship);

    // Collisions with rocks: one hit per grace window, then a bounce clear.
    for (const rock of sector.rocks) {
      const d = dist(ship.x, ship.y, rock.x, rock.y);
      if (d < rock.radius + SHIP_TUNING.radius) {
        if (strikeShip(ship, rock) > 0) {
          events |= EV_HIT;
          addLog(log, state.elapsed, `Hull strike — asteroid impact. Hull ${Math.round(ship.hull)}%.`, 'warn');
        }
      }
    }

    const scanEvents = stepScanner(scanner, ship, sector, dt, scanning, scanBoost(anomalies), onFound);
    if (scanEvents & SCAN_SURVEYED) events |= EV_SURVEYED;
    if (scanEvents & SCAN_DEEP) events |= EV_DEEP;
    if (scanEvents & SCAN_PING) events |= EV_PING;

    // Catching the comet's data.
    if (catchComet(ship, anomalies)) {
      state.comets += 1;
      state.credits += ANOMALY_TUNING.cometPay;
      addLog(log, state.elapsed, `Comet data harvested (+${ANOMALY_TUNING.cometPay} cr).`, 'find');
      events |= EV_COMET;
    }

    for (const cache of sector.caches) {
      if (!cache.revealed || cache.found) continue;
      const got = collectCache(ship, cache);
      if (got !== null) {
        state.caches += 1;
        state.credits += got.credits;
        addLog(log, state.elapsed, `Collected ${cache.name} (+${got.credits} cr${got.fuel ? `, +${got.fuel} fuel` : ''}).`, 'find');
        events |= EV_CACHE;
      }
    }

    // Docking: rest beside a station and the crew refuels and patches the hull.
    let docked = null;
    for (const station of stations(sector)) {
      if (inDockRange(ship, station)) {
        docked = station;
        break;
      }
    }
    state.docked = docked;
    if (docked !== null) {
      const { spent, served } = serviceDocked(ship, dt, state.credits);
      state.credits -= spent;
      if (served && !state.dockedAnnounced) {
        events |= EV_DOCKED;
        state.dockedAnnounced = true;
        addLog(log, state.elapsed, `Docked at ${docked.name} — refuelling and repairs underway.`, 'info');
      }
    } else {
      state.dockedAnnounced = false;
    }

    // The emergency tug: out of fuel, call for a tow to the nearest station's orbit.
    if (rescue && ship.fuel <= 0 && state.docked === null) {
      if (state.credits >= RESCUE_COST) {
        state.credits -= RESCUE_COST;
        ship.fuel = RESCUE_FUEL;
        state.rescued += 1;
        state.elapsed += 10;
        addLog(log, state.elapsed, `Rescue tug answered (-${RESCUE_COST} cr, +${RESCUE_FUEL} fuel). Keep a reserve next time.`, 'warn');
        events |= EV_RESCUE;
      } else {
        state.overReason = 'stranded';
        events |= EV_OVER;
      }
    }

    // Ending the expedition: docked at home, the pilot calls it a day.
    if (returnHome && state.docked !== null && state.docked.key === 'kestrel' && state.surveys > 0) {
      state.victoryReason = 'returned';
      state.score = computeScore();
      events |= EV_VICTORY;
    }

    // The HUD's objective line: nearest world still waiting for its first survey.
    let nearest = null;
    let nearestD = Infinity;
    for (const target of surveyable(sector)) {
      if (target.surveyed) continue;
      const d = dist(ship.x, ship.y, target.x, target.y);
      if (d < nearestD) {
        nearest = target;
        nearestD = d;
      }
    }
    state.objective = nearest;
    state.objectiveDist = nearestD;

    // Victory: every world surveyed. Defeat: hull gone, or the clock run out.
    if (surveyable(sector).every((p) => p.surveyed)) {
      state.victoryReason = 'complete';
      state.score = computeScore();
      events |= EV_VICTORY;
    } else if (ship.hull <= 0) {
      state.overReason = 'wrecked';
      events |= EV_OVER;
    } else if (state.elapsed >= MISSION_TIME) {
      state.overReason = 'time';
      state.score = computeScore();
      events |= EV_OVER;
    }
    return events;
  }

  /** Aim the nav marker at a world point (from a click on the map). */
  function setNav(x, y, label) {
    state.nav = { x, y, label };
  }

  function clearNav() {
    state.nav = null;
  }

  reset();
  return { state, reset, step, setNav, clearNav, computeScore, timeBonus };
}
