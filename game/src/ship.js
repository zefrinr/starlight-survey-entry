// The survey ship: Newtonian thrust with a whisper of drag, so a burn keeps
// carrying the ship and stopping takes a counter-burn. Fuel is the cost of every
// decision, and the run's statistics are kept here too.
import { HULL, SHIP_TUNING, TANK } from './tuning.js';

export function makeShip(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    // Heading in radians; the nose follows the velocity when the ship is moving.
    angle: -Math.PI / 2,
    fuel: TANK.start,
    hull: HULL.start,
    // Seconds of invulnerability left after a hit, so one rock cannot eat the hull.
    grace: 0,
    // True while the pilot holds thrust this step (the renderer draws the flame).
    thrusting: false,
    // Exhaust particles, newest last.
    trail: [],
    // Run statistics, for the end-of-run summary.
    stats: { fuelBurned: 0, damageTaken: 0, distanceFlown: 0 },
  };
}

/** Steer with a thrust vector (tx, ty) of length 0..1. */
export function applyThrust(ship, dt, tx, ty) {
  const mag = Math.hypot(tx, ty);
  ship.thrusting = mag > 0.1 && ship.fuel > 0;
  if (!ship.thrusting) return;
  const nx = tx / (mag || 1);
  const ny = ty / (mag || 1);
  ship.vx += nx * SHIP_TUNING.accel * mag * dt;
  ship.vy += ny * SHIP_TUNING.accel * mag * dt;
  const speed = Math.hypot(ship.vx, ship.vy);
  const cap = SHIP_TUNING.topSpeed * 1.25;
  if (speed > cap) {
    ship.vx *= cap / speed;
    ship.vy *= cap / speed;
  }
  if (speed > 12) ship.angle = Math.atan2(ship.vy, ship.vx);
  const burned = SHIP_TUNING.thrustBurn * mag * dt;
  ship.fuel = Math.max(0, ship.fuel - burned);
  ship.stats.fuelBurned += burned;
  // Exhaust: a few bright motes that fall behind the ship and fade.
  for (let i = 0; i < 2; i += 1) {
    ship.trail.push({
      x: ship.x - Math.cos(ship.angle) * SHIP_TUNING.radius - (Math.random() - 0.5) * 6,
      y: ship.y - Math.sin(ship.angle) * SHIP_TUNING.radius - (Math.random() - 0.5) * 6,
      vx: -ship.vx * 0.15 + (Math.random() - 0.5) * 30,
      vy: -ship.vy * 0.15 + (Math.random() - 0.5) * 30,
      life: 0.5,
    });
  }
}

/** Coast: drag bleeds speed slowly, the trail fades, grace ticks down. */
export function coast(ship, dt) {
  const keep = Math.pow(SHIP_TUNING.keep, dt);
  ship.vx *= keep;
  ship.vy *= keep;
  const dx = ship.vx * dt;
  const dy = ship.vy * dt;
  ship.x += dx;
  ship.y += dy;
  ship.stats.distanceFlown += Math.hypot(dx, dy);
  if (ship.grace > 0) ship.grace = Math.max(0, ship.grace - dt);
  for (let i = ship.trail.length - 1; i >= 0; i -= 1) {
    const p = ship.trail[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) ship.trail.splice(i, 1);
  }
  if (ship.trail.length > 90) ship.trail.splice(0, ship.trail.length - 90);
}

/** An asteroid strike: hull damage, a bounce away from the rock, brief grace. */
export function strikeShip(ship, rock) {
  if (ship.grace > 0) return 0;
  const dx = ship.x - rock.x;
  const dy = ship.y - rock.y;
  const d = Math.hypot(dx, dy) || 1;
  ship.vx = (dx / d) * 260 + rock.vx;
  ship.vy = (dy / d) * 260 + rock.vy;
  ship.hull = Math.max(0, ship.hull - SHIP_TUNING.hitDamage);
  ship.stats.damageTaken += SHIP_TUNING.hitDamage;
  ship.grace = 1.2;
  return SHIP_TUNING.hitDamage;
}
