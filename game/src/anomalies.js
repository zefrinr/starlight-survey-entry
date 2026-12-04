// Anomaly events: the Reach is not a quiet place. Every so often the sector
// throws something at the expedition — a solar flare that whips the rocks faster,
// an ion storm that makes the scanner run twice as fast, or a comet worth chasing
// for its data. Each event is announced, timed, and then gone; the pilot who
// plays along earns for it.
//
// State machine: idle (counting down to the next event) -> active (one of the
// three kinds, with its own timer) -> idle again. The comet is a physical object
// the ship can catch; the other two are sector-wide conditions the world reads.
import { ANOMALY_TUNING, SECTOR_H, SECTOR_W } from './tuning.js';
import { dist } from './rng.js';

export const ANOMALY_NONE = 'none';
export const ANOMALY_FLARE = 'flare';
export const ANOMALY_STORM = 'storm';
export const ANOMALY_COMET = 'comet';

const KIND_ORDER = [ANOMALY_FLARE, ANOMALY_STORM, ANOMALY_COMET];

export function makeAnomalies() {
  return {
    // Which event is live right now ('none' when the sector is quiet).
    kind: ANOMALY_NONE,
    // Seconds until the current event ends (or the next one starts, while idle).
    timer: ANOMALY_TUNING.gapSeconds,
    // How many events have run so far; picks the next kind in rotation.
    count: 0,
    // The comet, when one is crossing the sector.
    comet: null,
    // True on the exact step an event starts or ends, so the world can log it.
    started: null,
    ended: null,
  };
}

/** Advance the anomaly clock one step. Returns nothing; read started/ended after. */
export function stepAnomalies(anomalies, dt, rng) {
  anomalies.started = null;
  anomalies.ended = null;
  anomalies.timer -= dt;
  if (anomalies.kind === ANOMALY_NONE) {
    if (anomalies.timer > 0) return;
    const kind = KIND_ORDER[anomalies.count % KIND_ORDER.length];
    anomalies.kind = kind;
    anomalies.count += 1;
    anomalies.started = kind;
    if (kind === ANOMALY_FLARE) anomalies.timer = ANOMALY_TUNING.flareSeconds;
    else if (kind === ANOMALY_STORM) anomalies.timer = ANOMALY_TUNING.stormSeconds;
    else {
      anomalies.timer = ANOMALY_TUNING.cometSeconds;
      // The comet enters from a random edge and crosses the sector diagonally.
      const edge = Math.floor(rng() * 4);
      const sx = edge === 0 ? -60 : edge === 1 ? SECTOR_W + 60 : rng() * SECTOR_W;
      const sy = edge === 2 ? -60 : edge === 3 ? SECTOR_H + 60 : rng() * SECTOR_H;
      const tx = rng() * SECTOR_W;
      const ty = rng() * SECTOR_H;
      const len = Math.hypot(tx - sx, ty - sy) || 1;
      const speed = 320;
      anomalies.comet = {
        x: sx, y: sy,
        vx: ((tx - sx) / len) * speed,
        vy: ((ty - sy) / len) * speed,
        caught: false,
      };
    }
    return;
  }
  // An event is live: move the comet, end the event when its timer runs out.
  if (anomalies.comet !== null) {
    anomalies.comet.x += anomalies.comet.vx * dt;
    anomalies.comet.y += anomalies.comet.vy * dt;
  }
  if (anomalies.timer <= 0) {
    anomalies.ended = anomalies.kind;
    anomalies.kind = ANOMALY_NONE;
    anomalies.comet = null;
    anomalies.timer = ANOMALY_TUNING.gapSeconds;
  }
}

/** The rock-speed multiplier right now (solar flare whips the rocks faster). */
export function rockBoost(anomalies) {
  return anomalies.kind === ANOMALY_FLARE ? ANOMALY_TUNING.flareRockBoost : 1;
}

/** The scan-speed multiplier right now (ion storm doubles the scanner). */
export function scanBoost(anomalies) {
  return anomalies.kind === ANOMALY_STORM ? ANOMALY_TUNING.stormScanBoost : 1;
}

/** Catch the comet: fly close to it while it crosses the sector. */
export function catchComet(ship, anomalies) {
  const comet = anomalies.comet;
  if (anomalies.kind !== ANOMALY_COMET || comet === null || comet.caught) return false;
  if (dist(ship.x, ship.y, comet.x, comet.y) > ANOMALY_TUNING.cometCatch) return false;
  comet.caught = true;
  return true;
}

/** One-line banner text for the live event, for the HUD. */
export function anomalyBanner(anomalies) {
  if (anomalies.kind === ANOMALY_FLARE) return `SOLAR FLARE — asteroids are faster! (${Math.ceil(anomalies.timer)}s)`;
  if (anomalies.kind === ANOMALY_STORM) return `ION STORM — scanner runs 2x faster! (${Math.ceil(anomalies.timer)}s)`;
  if (anomalies.kind === ANOMALY_COMET) {
    return anomalies.comet !== null && anomalies.comet.caught
      ? 'COMET DATA SECURED'
      : `COMET CROSSING — fly close to harvest its data! (${Math.ceil(anomalies.timer)}s)`;
  }
  return null;
}
