// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play, paused,
// game over, victory.
//
// ?seed=N fixes the sector. ?shot=start|play|survey|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, TICK } from './tuning.js';
import { makeRng } from './rng.js';
import { EV_ANOMALY, EV_CACHE, EV_COMET, EV_DEEP, EV_DOCKED, EV_HIT, EV_OVER, EV_PING, EV_RESCUE, EV_SURVEYED, EV_VICTORY, createWorld } from './world.js';
import { ACT_CONFIRM, ACT_MUTE, ACT_PAUSE, ACT_RESTART, createInput } from './input.js';
import { createAudio } from './audio.js';
import { CHART, SCR_OVER, SCR_PAUSED, SCR_PLAY, SCR_TITLE, SCR_VICTORY, createRenderer } from './render.js';
import { stageScene } from './scenes.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(makeRng(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageScene(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false, 4.2);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCR_TITLE;
  let best = readBest();
  let muted = false;
  let accumulator = 0;
  let last = performance.now();
  let time = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    audio.click();
    world.reset();
    accumulator = 0;
    screen = SCR_PLAY;
    announce('Expedition launched. Survey all seven worlds, then come home.');
  }

  function endGame(victory) {
    if (victory) {
      screen = SCR_VICTORY;
      audio.discovery();
      if (world.state.score > best) {
        best = world.state.score;
        saveBest(best);
      }
      announce(`Expedition complete. Final score ${world.state.score}. Best ${best}.`);
    } else {
      screen = SCR_OVER;
      audio.thud();
      announce(`Expedition lost. Score ${world.state.score}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACT_MUTE) {
      muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACT_RESTART) {
      // R restarts the expedition from anywhere: play, pause, over, victory.
      if (screen !== SCR_TITLE) startGame();
    }
    if (actions & ACT_CONFIRM) {
      audio.unlock();
      if (screen === SCR_TITLE || screen === SCR_OVER || screen === SCR_VICTORY) startGame();
      else if (screen === SCR_PAUSED) screen = SCR_PLAY;
    }
    if (actions & ACT_PAUSE) {
      if (screen === SCR_PLAY) {
        screen = SCR_PAUSED;
        announce('Paused.');
      } else if (screen === SCR_PAUSED) {
        screen = SCR_PLAY;
        announce('Flying.');
      }
    }
    return actions;
  }

  function handlePointer() {
    const point = input.takePointer();
    if (point === null || screen !== SCR_PLAY) return;
    // The canvas is scaled to the window: map the click back to view pixels.
    const rect = canvas.getBoundingClientRect();
    const vx = ((point.x - rect.left) / rect.width) * 1280;
    const vy = ((point.y - rect.top) / rect.height) * 720;
    // A click on the star chart sets a course to that sector point.
    if (vx >= CHART.x && vx <= CHART.x + CHART.w && vy >= CHART.y && vy <= CHART.y + CHART.h) {
      const sx = (vx - CHART.x) / CHART.w;
      const sy = (vy - (CHART.y + 18)) / (CHART.h - 18);
      if (sy >= 0 && sy <= 1) {
        const wx = sx * 3600;
        const wy = sy * 2400;
        world.setNav(wx, wy, `chart ${Math.round(wx)}, ${Math.round(wy)}`);
        announce('Course set from the star chart.');
        return;
      }
    }
    // Otherwise map through the camera to sector coordinates.
    const cam = renderer.camera(world.state.ship);
    const wx = vx + cam.x;
    const wy = vy + cam.y;
    // A click on a planet or station sets the course; anywhere else clears it.
    let hit = null;
    for (const place of [...world.state.sector.worlds, ...world.state.sector.depots]) {
      if (Math.hypot(wx - place.x, wy - place.y) < place.radius + 24) {
        hit = place;
        break;
      }
    }
    if (hit !== null) {
      world.setNav(hit.x, hit.y, hit.name);
      announce(`Course set for ${hit.name}.`);
    } else {
      world.clearNav();
    }
  }

  function step(actions) {
    if (screen === SCR_TITLE) {
      // The sector drifts behind the title: asteroids move, nothing is at risk.
      world.step(TICK, 0, 0, false, false, false);
      return;
    }
    const t = input.thrust();
    // A confirm press while flying is a rescue call when the tank is dry, and an
    // end to the expedition when docked at home with surveys in the log.
    const rescue = (actions & ACT_CONFIRM) !== 0 && world.state.ship.fuel <= 0;
    const returnHome = (actions & ACT_CONFIRM) !== 0;
    const events = world.step(TICK, t.x, t.y, input.scanHeld(), rescue, returnHome);
    if (events & EV_SURVEYED) audio.discovery();
    if (events & EV_DEEP) audio.deepScan();
    if (events & EV_PING) audio.ping();
    if (events & EV_CACHE) audio.cache();
    if (events & EV_HIT) audio.thud();
    if (events & EV_DOCKED) audio.dock();
    if (events & EV_RESCUE) audio.ping();
    if (events & EV_ANOMALY) audio.anomaly();
    if (events & EV_COMET) audio.comet();
    if (events & EV_VICTORY) endGame(true);
    else if (events & EV_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    time = now / 1000;
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = handleActions();
    handlePointer();
    if (screen === SCR_TITLE || screen === SCR_PLAY) {
      while (accumulator >= TICK && (screen === SCR_TITLE || screen === SCR_PLAY)) {
        step(actions);
        accumulator -= TICK;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, muted, time);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCR_PLAY) {
      screen = SCR_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starlight Survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
