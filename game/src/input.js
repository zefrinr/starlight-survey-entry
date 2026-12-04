// Keyboard and pointer input. Held keys give a thrust vector; one-shot presses
// (confirm, scan, pause, restart, mute) are queued as bit flags and taken once by
// the loop, so a press between two frames is never lost and never counted twice.
export const ACT_CONFIRM = 1;
export const ACT_SCAN = 2;
export const ACT_PAUSE = 4;
export const ACT_MUTE = 8;
export const ACT_RESTART = 16;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const SCAN = new Set(['KeyE']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const RESTART = new Set(['KeyR']);

export function createInput(target) {
  const held = new Set();
  let actions = 0;
  let scanHeld = false;
  // The last pointer position in canvas pixels, for click-to-navigate.
  let pointer = null;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) {
      held.add(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACT_CONFIRM;
    } else if (SCAN.has(event.code)) {
      scanHeld = true;
      if (!event.repeat) actions |= ACT_SCAN;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACT_PAUSE;
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACT_MUTE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACT_RESTART;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    if (SCAN.has(event.code)) scanHeld = false;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    held.clear();
    scanHeld = false;
  });
  target.addEventListener('pointerdown', (event) => {
    const rect = target.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
    actions |= ACT_CONFIRM;
  });

  return {
    /** Thrust vector from held keys, each component -1, 0 or 1. */
    thrust() {
      let x = 0;
      let y = 0;
      for (const code of held) {
        if (LEFT.has(code)) x -= 1;
        if (RIGHT.has(code)) x += 1;
        if (UP.has(code)) y -= 1;
        if (DOWN.has(code)) y += 1;
      }
      return { x, y };
    },
    scanHeld() {
      return scanHeld;
    },
    /** The one-shot presses since the last call, as ACT_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The last pointer press in canvas pixels, taken once. */
    takePointer() {
      const taken = pointer;
      pointer = null;
      return taken;
    },
  };
}
