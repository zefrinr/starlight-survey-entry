// Everything the eye sees: the sector, the ship, the HUD and the screens. The
// renderer reads the world and paints it; it never changes a rule.
//
// v2 changes: an objective tracker under the title panel, a live anomaly banner,
// a clickable star chart (the minimap doubles as a course setter), a deep-scan
// arc in violet, comet + shooting-star + moon + aurora dressing, and a full
// end-of-run statistics panel on the victory and defeat screens.
import { COLORS, MISSION_TIME, SCAN_TUNING, SECTOR_H, SECTOR_W, VIEW_H, VIEW_W } from './tuning.js';
import { anomalyBanner } from './anomalies.js';

export const SCR_TITLE = 0;
export const SCR_PLAY = 1;
export const SCR_PAUSED = 2;
export const SCR_OVER = 3;
export const SCR_VICTORY = 4;

const WORLD_COLORS = {
  ice: { body: '#a8d8f0', deep: '#5d94b8', glow: '#bfe8ff', accent: '#e8f6ff' },
  lava: { body: '#5c1a12', deep: '#2a0a08', glow: '#ff6b35', accent: '#ffd166' },
  ocean: { body: '#1b6fb5', deep: '#0d3a5c', glow: '#7fd4ff', accent: '#cfeeff' },
  barren: { body: '#b8a88f', deep: '#7a6a52', glow: '#d8c8a8', accent: '#efe4cc' },
  giant: { body: '#d9a05b', deep: '#8a5f2c', glow: '#f0c98a', accent: '#ffe9bd' },
  desert: { body: '#e0b070', deep: '#a87c40', glow: '#f5cf96', accent: '#ffedcc' },
  artifact: { body: '#2a2f4a', deep: '#12152a', glow: '#9ff5ff', accent: '#d8fbff' },
  station: { body: '#9fb4d8', deep: '#4a5a78', glow: '#cfe0ff', accent: '#ffffff' },
};

// The star chart's rectangle on screen, so clicks on it can set a course.
export const CHART = { x: VIEW_W - 212, y: VIEW_H - 146, w: 200, h: 134 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function gauge(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, Math.max(0, frac))), h - 2, 3);
  ctx.fill();
  ctx.fillStyle = COLORS.ink;
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 6, y + h / 2 + 0.5);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;

  function camera(ship) {
    return {
      x: Math.max(0, Math.min(SECTOR_W - VIEW_W, ship.x - VIEW_W / 2)),
      y: Math.max(0, Math.min(SECTOR_H - VIEW_H, ship.y - VIEW_H / 2)),
    };
  }

  // --- sky -----------------------------------------------------------------
  function paintSky(state, cam, time) {
    ctx.fillStyle = COLORS.backdrop;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Nebula washes, drifting slowly with the camera at a third of its speed.
    for (const neb of state.sector.nebulae) {
      const x = neb.x - cam.x * 0.3;
      const y = neb.y - cam.y * 0.3;
      const g = ctx.createRadialGradient(x, y, 0, x, y, neb.radius);
      g.addColorStop(0, neb.hue + '55');
      g.addColorStop(1, neb.hue + '00');
      ctx.fillStyle = g;
      ctx.fillRect(x - neb.radius, y - neb.radius, neb.radius * 2, neb.radius * 2);
    }
    // Star layers: the further the layer, the slower it moves with the camera.
    for (const star of state.sector.stars) {
      const par = [0.15, 0.45, 0.8][star.layer];
      const x = (((star.x - cam.x * par) % SECTOR_W) + SECTOR_W) % SECTOR_W;
      const y = (((star.y - cam.y * par) % SECTOR_H) + SECTOR_H) % SECTOR_H;
      const tw = 0.55 + 0.45 * Math.sin(time * 1.7 + star.twinkle);
      ctx.globalAlpha = tw * (0.5 + star.layer * 0.22);
      ctx.fillStyle = star.layer === 2 ? '#ffffff' : '#c8d8f8';
      ctx.fillRect(x, y, star.size, star.size);
    }
    ctx.globalAlpha = 1;
    // Shooting stars: brief bright streaks across the sky.
    for (const meteor of state.sector.meteors) {
      if (meteor.life <= 0) continue;
      const x = meteor.x - cam.x * 0.45;
      const y = meteor.y - cam.y * 0.45;
      if (x < -80 || x > VIEW_W + 80 || y < -80 || y > VIEW_H + 80) continue;
      const tail = 46;
      const nx = meteor.vx / Math.hypot(meteor.vx, meteor.vy);
      const ny = meteor.vy / Math.hypot(meteor.vx, meteor.vy);
      const grad = ctx.createLinearGradient(x, y, x - nx * tail, y - ny * tail);
      grad.addColorStop(0, `rgba(255,255,255,${Math.min(1, meteor.life * 1.4)})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - nx * tail, y - ny * tail);
      ctx.stroke();
    }
  }

  // --- bodies ---------------------------------------------------------------
  function paintWorld(world, cam, time, shipPos, showLabels) {
    const x = world.x - cam.x;
    const y = world.y - cam.y;
    if (x < -170 || x > VIEW_W + 170 || y < -170 || y > VIEW_H + 170) return;
    const c = WORLD_COLORS[world.kind] ?? WORLD_COLORS.barren;
    // Atmosphere glow.
    const glow = ctx.createRadialGradient(x, y, world.radius * 0.7, x, y, world.radius * 1.7);
    glow.addColorStop(0, c.glow + '33');
    glow.addColorStop(1, c.glow + '00');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, world.radius * 1.7, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    const body = ctx.createRadialGradient(x - world.radius * 0.35, y - world.radius * 0.4, world.radius * 0.1, x, y, world.radius);
    body.addColorStop(0, c.accent);
    body.addColorStop(0.45, c.body);
    body.addColorStop(1, c.deep);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, world.radius, 0, Math.PI * 2);
    ctx.fill();
    // Surface details, clipped to the disc.
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, world.radius, 0, Math.PI * 2);
    ctx.clip();
    if (world.kind === 'giant') {
      for (let i = 0; i < 5; i += 1) {
        ctx.fillStyle = i % 2 ? 'rgba(255,233,189,0.28)' : 'rgba(138,95,44,0.3)';
        ctx.fillRect(x - world.radius, y - world.radius + (i / 5) * world.radius * 2, world.radius * 2, world.radius * 0.22);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.ellipse(x + world.radius * 0.25, y - world.radius * 0.2, world.radius * 0.22, world.radius * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (world.kind === 'artifact') {
      ctx.strokeStyle = 'rgba(159,245,255,0.85)';
      ctx.lineWidth = 1.5;
      for (const spot of world.spots) {
        ctx.beginPath();
        ctx.arc(x + Math.cos(spot.angle) * spot.radius * world.radius, y + Math.sin(spot.angle) * spot.radius * world.radius, 3 + spot.size * 14, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      for (const spot of world.spots) {
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.beginPath();
        ctx.arc(x + Math.cos(spot.angle) * spot.radius * world.radius, y + Math.sin(spot.angle) * spot.radius * world.radius, spot.size * world.radius * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      if (world.kind === 'lava') {
        ctx.strokeStyle = 'rgba(255,209,102,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - world.radius * 0.7, y + world.radius * 0.2);
        ctx.bezierCurveTo(x - world.radius * 0.2, y - world.radius * 0.3, x + world.radius * 0.3, y + world.radius * 0.5, x + world.radius * 0.8, y - world.radius * 0.1);
        ctx.stroke();
      }
      if (world.kind === 'ice') {
        // Aurora shimmer over the frozen ocean world.
        ctx.strokeStyle = `rgba(125,255,168,${0.25 + 0.2 * Math.sin(time * 1.3)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - world.radius * 0.8, y - world.radius * 0.35);
        ctx.bezierCurveTo(x - world.radius * 0.3, y - world.radius * 0.7, x + world.radius * 0.2, y - world.radius * 0.1, x + world.radius * 0.85, y - world.radius * 0.45);
        ctx.stroke();
      }
    }
    ctx.restore();
    // Rings for the gas giant.
    if (world.kind === 'giant') {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(world.tilt);
      ctx.strokeStyle = 'rgba(232,200,143,0.75)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, world.radius * 1.7, world.radius * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,233,189,0.4)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, world.radius * 1.45, world.radius * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Moons orbiting the giant and the ocean world.
    for (const moon of world.moons) {
      const a = moon.phase + time * moon.speed;
      const mx = x + Math.cos(a) * world.radius * moon.orbit;
      const my = y + Math.sin(a) * world.radius * moon.orbit * 0.6;
      ctx.fillStyle = '#c8d2e8';
      ctx.beginPath();
      ctx.arc(mx, my, moon.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // Name, distance and surveyed mark — only when the world itself is on screen
    // and only off the title screen, so a label never floats over the HUD from a
    // world just past the edge, or over the title's own control line.
    if (showLabels && x >= 0 && x <= VIEW_W && y >= 0 && y <= VIEW_H) {
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const mark = world.surveyed ? (world.deepScanned ? '✓✓ ' : '✓ ') : '';
      ctx.fillStyle = world.surveyed ? COLORS.green : COLORS.ink;
      ctx.fillText(`${mark}${world.name}`, x, y + world.radius + 30);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = COLORS.dim;
      const d = Math.round(Math.hypot(shipPos.x - world.x, shipPos.y - world.y));
      ctx.fillText(`${d} km${world.surveyed && !world.deepScanned ? ' · deep scan ready' : ''}`, x, y + world.radius + 47);
    }
  }

  function paintStation(station, cam, time, showLabels) {
    const x = station.x - cam.x;
    const y = station.y - cam.y;
    if (x < -120 || x > VIEW_W + 120 || y < -120 || y > VIEW_H + 120) return;
    ctx.strokeStyle = WORLD_COLORS.station.body;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, station.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, station.radius * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2 + time * 0.15;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(a) * station.radius * 0.45, y + Math.sin(a) * station.radius * 0.45);
      ctx.lineTo(x + Math.cos(a) * station.radius, y + Math.sin(a) * station.radius);
      ctx.stroke();
    }
    const blink = 0.5 + 0.5 * Math.sin(time * 3);
    ctx.fillStyle = `rgba(255,209,102,${0.4 + blink * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fill();
    if (showLabels && x >= 0 && x <= VIEW_W && y >= 0 && y <= VIEW_H) {
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = COLORS.ink;
      ctx.fillText(station.name, x, y + station.radius + 30);
      ctx.font = '11px system-ui, sans-serif';
      ctx.fillStyle = COLORS.dim;
      ctx.fillText(station.key === 'kestrel' ? 'home station' : 'fuel depot — dock to refuel', x, y + station.radius + 47);
    }
  }

  function paintRock(rock, cam) {
    const x = rock.x - cam.x;
    const y = rock.y - cam.y;
    if (x < -60 || x > VIEW_W + 60 || y < -60 || y > VIEW_H + 60) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rock.rot);
    ctx.fillStyle = '#6e6258';
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const r = rock.radius * (0.75 + 0.25 * Math.sin(rock.crag * 20 + i * 2.4));
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.arc(-rock.radius * 0.25, -rock.radius * 0.2, rock.radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function paintComet(state, cam, time) {
    const comet = state.anomalies.comet;
    if (state.anomalies.kind !== 'comet' || comet === null) return;
    const x = comet.x - cam.x;
    const y = comet.y - cam.y;
    if (x < -120 || x > VIEW_W + 120 || y < -120 || y > VIEW_H + 120) return;
    const len = Math.hypot(comet.vx, comet.vy) || 1;
    const nx = comet.vx / len;
    const ny = comet.vy / len;
    const grad = ctx.createLinearGradient(x, y, x - nx * 70, y - ny * 70);
    grad.addColorStop(0, 'rgba(255,143,212,0.9)');
    grad.addColorStop(1, 'rgba(255,143,212,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - nx * 70, y - ny * 70);
    ctx.stroke();
    ctx.fillStyle = comet.caught ? COLORS.green : '#ff8fd4';
    ctx.beginPath();
    ctx.arc(x, y, comet.caught ? 5 : 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8fd4';
    ctx.fillText(comet.caught ? 'data secured' : 'COMET — fly close!', x, y - 22);
  }

  function paintShip(ship, cam, time) {
    const x = ship.x - cam.x;
    const y = ship.y - cam.y;
    // Exhaust trail.
    for (const p of ship.trail) {
      ctx.globalAlpha = Math.max(0, p.life * 1.6);
      ctx.fillStyle = '#ffb347';
      ctx.beginPath();
      ctx.arc(p.x - cam.x, p.y - cam.y, 2.5 + p.life * 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ship.angle);
    // Thrust flame, flickering.
    if (ship.thrusting) {
      const flick = 14 + Math.sin(time * 40) * 5 + Math.random() * 4;
      const g = ctx.createLinearGradient(-12, 0, -12 - flick, 0);
      g.addColorStop(0, '#ffe08a');
      g.addColorStop(0.5, '#ff9f43');
      g.addColorStop(1, 'rgba(255,107,53,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-10, -5);
      ctx.lineTo(-12 - flick, 0);
      ctx.lineTo(-10, 5);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a swept dart with twin tail fins, nose to the right (angle 0).
    ctx.globalAlpha = ship.grace > 0 && Math.floor(time * 12) % 2 === 0 ? 0.45 : 1;
    ctx.fillStyle = COLORS.ship;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-8, -11);
    ctx.lineTo(-14, -16);
    ctx.lineTo(-10, -4);
    ctx.lineTo(-12, 0);
    ctx.lineTo(-10, 4);
    ctx.lineTo(-14, 16);
    ctx.lineTo(-8, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLORS.shipTrim;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(4, -4);
    ctx.lineTo(4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.arc(6, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function paintScan(state, cam) {
    const { scanner, ship } = state;
    if (scanner.ping > 0) {
      ctx.strokeStyle = `rgba(125,255,168,${Math.max(0, 0.7 - scanner.ping / 700)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(ship.x - cam.x, ship.y - cam.y, scanner.ping, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (scanner.target !== null && scanner.progress > 0) {
      const t = scanner.target;
      const x = t.x - cam.x;
      const y = t.y - cam.y;
      const arcColor = scanner.pass === 'deep' ? COLORS.deep : COLORS.scan;
      ctx.strokeStyle = arcColor;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, t.radius + 18, -Math.PI / 2, -Math.PI / 2 + scanner.progress * Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = scanner.pass === 'deep' ? 'rgba(201,167,255,0.35)' : 'rgba(125,255,168,0.35)';
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(x, y, t.radius + SCAN_TUNING.ring, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function paintNav(state, cam) {
    if (state.nav === null) return;
    const { ship } = state;
    const tx = state.nav.x - cam.x;
    const ty = state.nav.y - cam.y;
    ctx.strokeStyle = 'rgba(127,212,255,0.6)';
    ctx.setLineDash([8, 8]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(ship.x - cam.x, ship.y - cam.y);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.accent;
    ctx.beginPath();
    ctx.arc(tx, ty, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(state.nav.label, tx + 10, ty - 6);
  }

  // --- HUD ------------------------------------------------------------------
  function formatClock(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  /** Shorten text with an ellipsis so it fits `maxWidth` at the current font. */
  function fitText(text, maxWidth) {
    if (ctx.measureText(text).width <= maxWidth) return text;
    let lo = 0;
    let hi = text.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (ctx.measureText(text.slice(0, mid) + '…').width <= maxWidth) lo = mid + 1;
      else hi = mid;
    }
    return text.slice(0, Math.max(0, lo - 1)) + '…';
  }

  function centreNote(text, color) {
    ctx.font = 'bold 15px system-ui, sans-serif';
    const w = ctx.measureText(text).width + 28;
    ctx.fillStyle = 'rgba(5,8,18,0.8)';
    roundRect(ctx, (VIEW_W - w) / 2, 92, w, 30, 8);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, VIEW_W / 2, 108);
  }

  function paintChart(state, cam) {
    const { x: x0, y: y0, w: mw, h: mh } = CHART;
    const sx = mw / SECTOR_W;
    const sy = (mh - 18) / SECTOR_H;
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, x0, y0, mw, mh, 8);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.stroke();
    ctx.fillStyle = COLORS.dim;
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('STAR CHART — click to set course', x0 + 8, y0 + 6);
    const toChart = (wx, wy) => ({ x: x0 + wx * sx, y: y0 + 18 + wy * sy });
    for (const world of [...state.sector.worlds, ...state.sector.depots]) {
      const p = toChart(world.x, world.y);
      ctx.fillStyle = world.kind === 'station' ? '#7fd4ff' : world.surveyed ? COLORS.green : COLORS.gold;
      ctx.beginPath();
      ctx.arc(p.x, p.y, world.kind === 'station' ? 3 : 4, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const cache of state.sector.caches) {
      if (!cache.revealed || cache.found) continue;
      const p = toChart(cache.x, cache.y);
      ctx.fillStyle = '#ff9f43';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
    if (state.anomalies.kind === 'comet' && state.anomalies.comet !== null && !state.anomalies.comet.caught) {
      const p = toChart(state.anomalies.comet.x, state.anomalies.comet.y);
      ctx.fillStyle = '#ff8fd4';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (state.nav !== null) {
      const p = toChart(state.nav.x, state.nav.y);
      ctx.strokeStyle = COLORS.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
      ctx.stroke();
    }
    const ship = state.ship;
    const sp = toChart(ship.x, ship.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.strokeRect(x0 + cam.x * sx, y0 + 18 + cam.y * sy, VIEW_W * sx, VIEW_H * sy);
  }

  function paintHud(state, screen, best, muted, time, cam) {
    const { ship } = state;
    const surveyed = state.sector.worlds.filter((w) => w.kind !== 'station' && w.surveyed).length;
    const deep = state.sector.worlds.filter((w) => w.deepScanned).length;
    const targets = state.sector.worlds.filter((w) => w.kind !== 'station').length;
    // Top-left: expedition, objective and the mission clock.
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, 12, 12, 330, 92, 8);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('STARLIGHT SURVEY', 24, 20);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = COLORS.dim;
    ctx.fillText(`Survey worlds: ${surveyed}/${targets}  ·  Deep scans: ${deep}  ·  T+${formatClock(state.elapsed)}`, 24, 44);
    const left = Math.max(0, MISSION_TIME - Math.floor(state.elapsed));
    ctx.fillText(`Mission window: ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left`, 24, 62);
    ctx.fillStyle = COLORS.accent;
    if (state.objective !== null) {
      ctx.fillText(`▸ Next: ${state.objective.name} — ${Math.round(state.objectiveDist)} km`, 24, 80);
    } else {
      ctx.fillText('▸ All worlds surveyed — head home to Kestrel Gate!', 24, 80);
    }
    // Top-right: resources.
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, VIEW_W - 262, 12, 250, 64, 8);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.stroke();
    ctx.fillStyle = COLORS.gold;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillText(`◈ ${Math.floor(state.credits)} cr`, VIEW_W - 250, 20);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText(`best ${best}`, VIEW_W - 150, 24);
    gauge(ctx, VIEW_W - 250, 42, 226, 12, ship.fuel / 100, COLORS.fuel, `FUEL ${Math.round(ship.fuel)}%`);
    gauge(ctx, VIEW_W - 250, 58, 226, 12, ship.hull / 100, COLORS.hull, `HULL ${Math.round(ship.hull)}%`);
    // Right: the discovery log.
    const log = state.log.entries;
    const logH = 30 + log.length * 20;
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, VIEW_W - 262, 88, 250, Math.max(52, logH), 8);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelEdge;
    ctx.stroke();
    ctx.fillStyle = COLORS.ink;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('DISCOVERY LOG', VIEW_W - 250, 96);
    ctx.font = '11px system-ui, sans-serif';
    log.forEach((entry, i) => {
      ctx.fillStyle = entry.kind === 'find' ? COLORS.gold : entry.kind === 'warn' ? COLORS.red : entry.kind === 'survey' ? COLORS.green : COLORS.dim;
      ctx.fillText(fitText(`${entry.stamp}  ${entry.text}`, 226), VIEW_W - 250, 116 + i * 20);
    });
    // Bottom-left: controls.
    ctx.fillStyle = 'rgba(10,16,32,0.7)';
    roundRect(ctx, 12, VIEW_H - 40, 560, 28, 8);
    ctx.fill();
    ctx.fillStyle = COLORS.dim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('WASD / arrows thrust  ·  E scan  ·  click a planet or the star chart to set course  ·  P pause  ·  R restart  ·  M mute', 24, VIEW_H - 31);
    if (muted) {
      ctx.fillStyle = COLORS.gold;
      ctx.fillText('MUTED', VIEW_W - 320, VIEW_H - 31);
    }
    paintChart(state, cam);
    // Centre messages.
    if (screen === SCR_PLAY) {
      const banner = anomalyBanner(state.anomalies);
      if (banner !== null) {
        centreNote(banner, '#ff8fd4');
      } else if (state.docked !== null) {
        centreNote(`DOCKED AT ${state.docked.name.toUpperCase()} — refuelling & repairs…`, COLORS.green);
      } else if (ship.fuel <= 0) {
        centreNote('OUT OF FUEL — press SPACE for a rescue tug (30 cr)', COLORS.red);
      } else if (state.scanner.target !== null && state.scanner.progress > 0) {
        const label = state.scanner.pass === 'deep' ? 'DEEP SCANNING' : 'SURVEYING';
        centreNote(`${label} ${state.scanner.target.name.toUpperCase()} — ${Math.round(state.scanner.progress * 100)}%`, state.scanner.pass === 'deep' ? COLORS.deep : COLORS.scan);
      } else if (state.scanner.target !== null) {
        const hint = state.scanner.pass === 'deep' ? 'hold E for a deep scan (+50% yield)' : 'hold E to survey';
        centreNote(`In range of ${state.scanner.target.name} — ${hint}`, COLORS.accent);
      }
    }
  }

  // --- screens ---------------------------------------------------------------
  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(3,5,12,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = accent ?? COLORS.accent;
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText(title, VIEW_W / 2, 150);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillStyle = COLORS.ink;
    let y = 240;
    for (const line of lines) {
      ctx.fillText(line, VIEW_W / 2, y);
      y += 28;
    }
    return y;
  }

  function statLines(state) {
    const km = (state.ship.stats.distanceFlown / 1000).toFixed(1);
    return [
      `Time flown: ${formatClock(state.elapsed)}  ·  Distance: ${km} km`,
      `Worlds surveyed: ${state.surveys}/7  ·  Deep scans: ${state.deepScans}  ·  Caches found: ${state.caches}  ·  Comets harvested: ${state.comets}`,
      `Fuel burned: ${Math.round(state.ship.stats.fuelBurned)}  ·  Hull damage taken: ${Math.round(state.ship.stats.damageTaken)}  ·  Rescues called: ${state.rescued}`,
      `Score: ${Math.floor(state.credits)} credits + ${25 * state.surveys} surveys + ${15 * state.deepScans} deep + ${50 * state.caches} caches + ${30 * state.comets} comets + ${Math.max(0, Math.floor((MISSION_TIME - state.elapsed) / 10))} time = ${state.score}`,
    ];
  }

  function draw(state, screen, best, muted, time) {
    const cam = camera(state.ship);
    paintSky(state, cam, time);
    for (const cache of state.sector.caches) {
      if (!cache.revealed || cache.found) continue;
      const pulse = 0.6 + 0.4 * Math.sin(time * 4);
      ctx.fillStyle = `rgba(255,159,67,${pulse})`;
      ctx.save();
      ctx.translate(cache.x - cam.x, cache.y - cam.y);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-7, -7, 14, 14);
      ctx.restore();
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff9f43';
      ctx.fillText('?', cache.x - cam.x, cache.y - cam.y - 24);
    }
    for (const rock of state.sector.rocks) paintRock(rock, cam);
    for (const world of state.sector.worlds) {
      if (world.kind === 'station') paintStation(world, cam, time, screen !== SCR_TITLE);
      else paintWorld(world, cam, time, state.ship, screen !== SCR_TITLE);
    }
    for (const depot of state.sector.depots) paintStation(depot, cam, time, screen !== SCR_TITLE);
    paintComet(state, cam, time);
    paintNav(state, cam);
    paintScan(state, cam);
    paintShip(state.ship, cam, time);
    if (screen !== SCR_TITLE) paintHud(state, screen, best, muted, time, cam);
    if (screen === SCR_TITLE) {
      ctx.fillStyle = 'rgba(3,5,12,0.55)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = COLORS.accent;
      ctx.font = 'bold 64px system-ui, sans-serif';
      ctx.fillText('STARLIGHT SURVEY', VIEW_W / 2, 140);
      ctx.fillStyle = COLORS.gold;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('An expedition to the Kestrel Reach', VIEW_W / 2, 220);
      ctx.fillStyle = COLORS.ink;
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillText('Pilot a survey ship across a living sector. Burn fuel to move,', VIEW_W / 2, 290);
      ctx.fillText('scan seven worlds — twice, if you want the deep-scan pay —', VIEW_W / 2, 316);
      ctx.fillText('chase comets, ride out anomalies, and get home.', VIEW_W / 2, 342);
      ctx.fillStyle = COLORS.green;
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText('Press SPACE or click to launch', VIEW_W / 2, 396);
      ctx.fillStyle = COLORS.dim;
      ctx.font = '14px system-ui, sans-serif';
      ctx.fillText('WASD / arrows thrust  ·  E scan  ·  click a planet or the star chart to set course  ·  P pause  ·  R restart  ·  M mute', VIEW_W / 2, 446);
      if (best > 0) {
        ctx.fillStyle = COLORS.gold;
        ctx.fillText(`Best expedition: ${best}`, VIEW_W / 2, 482);
      }
    } else if (screen === SCR_PAUSED) {
      overlay('PAUSED', ['The sector waits. Press P or SPACE to keep flying.', 'Press R to restart the expedition.'], COLORS.dim);
    } else if (screen === SCR_OVER) {
      const reason = state.overReason === 'wrecked'
        ? 'The hull gave out among the rocks.'
        : state.overReason === 'stranded'
          ? 'Out of fuel, out of credits, out of luck.'
          : 'The mission window closed with worlds still uncharted.';
      const y = overlay('EXPEDITION LOST', [reason, ...statLines(state)], COLORS.red);
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillStyle = COLORS.ink;
      ctx.textAlign = 'center';
      ctx.fillText('Press SPACE or click to fly again — or R to restart right now.', VIEW_W / 2, y + 16);
    } else if (screen === SCR_VICTORY) {
      const lines = state.victoryReason === 'complete'
        ? ['Every world in the Reach is charted. The Veil gave up its secret.']
        : ['You brought the survey home. The Reach is on the charts now.'];
      const y = overlay('EXPEDITION COMPLETE', [...lines, ...statLines(state)], COLORS.green);
      ctx.font = '16px system-ui, sans-serif';
      ctx.fillStyle = COLORS.ink;
      ctx.textAlign = 'center';
      ctx.fillText('Press SPACE or click to fly another expedition — or R to restart right now.', VIEW_W / 2, y + 16);
    }
  }

  return { draw, camera };
}
