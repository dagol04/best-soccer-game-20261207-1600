// Keyboard + mouse input, read once per frame. Actions are edge-triggered where it
// matters (shoot release, pass tap, pause), movement is level-triggered.
export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_RESTART = 'restart';
export const ACTION_MUTE = 'mute';
export const ACTION_PASS = 'pass';
export const ACTION_SHOOT = 'shoot';

const KEY_ACTIONS = {
  Enter: ACTION_CONFIRM,
  ' ': ACTION_CONFIRM,
  p: ACTION_PAUSE,
  P: ACTION_PAUSE,
  Escape: ACTION_PAUSE,
  r: ACTION_RESTART,
  R: ACTION_RESTART,
  m: ACTION_MUTE,
  M: ACTION_MUTE,
  x: ACTION_PASS,
  X: ACTION_PASS,
  k: ACTION_PASS,
  K: ACTION_PASS,
};

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  let shootHeld = false;
  let shootReleased = false;
  let mouseX = 0;
  let mouseY = 0;
  let mouseClicked = false;
  let mouseDown = false;

  function keyOf(event) {
    if (event.key === ' ') return ' ';
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  window.addEventListener('keydown', (event) => {
    const key = keyOf(event);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
    }
    if (!event.repeat) {
      down.add(key);
      pressed.add(key);
      if (key === ' ') shootHeld = true;
    }
  });
  window.addEventListener('keyup', (event) => {
    const key = keyOf(event);
    down.delete(key);
    if (key === ' ') {
      shootHeld = false;
      shootReleased = true;
    }
  });
  window.addEventListener('blur', () => {
    down.clear();
    shootHeld = false;
  });

  canvas.addEventListener('pointermove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  });
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
    mouseDown = true;
    mouseClicked = true;
  });
  window.addEventListener('pointerup', () => {
    mouseDown = false;
  });

  const MOVE_KEYS = {
    up: ['w', 'ArrowUp'],
    down: ['s', 'ArrowDown'],
    left: ['a', 'ArrowLeft'],
    right: ['d', 'ArrowRight'],
  };

  return {
    /** Normalised movement vector from WASD / arrows, length 0..1. */
    moveVector() {
      let x = 0;
      let y = 0;
      if (MOVE_KEYS.left.some((k) => down.has(k))) x -= 1;
      if (MOVE_KEYS.right.some((k) => down.has(k))) x += 1;
      if (MOVE_KEYS.up.some((k) => down.has(k))) y -= 1;
      if (MOVE_KEYS.down.some((k) => down.has(k))) y += 1;
      if (x !== 0 && y !== 0) {
        const inv = 1 / Math.hypot(x, y);
        x *= inv;
        y *= inv;
      }
      return { x, y };
    },
    sprint() {
      return down.has('Shift');
    },
    shootHeldNow() {
      return shootHeld;
    },
    /** True once when Space is released (a charged shot). Consumed by the caller. */
    consumeShootRelease() {
      const value = shootReleased;
      shootReleased = false;
      return value;
    },
    mouseDownNow() {
      return mouseDown;
    },
    /** True once per click, with the canvas position. Consumed by the caller. */
    consumeClick() {
      if (!mouseClicked) return null;
      mouseClicked = false;
      return { x: mouseX, y: mouseY };
    },
    mousePos() {
      return { x: mouseX, y: mouseY };
    },
    /** True once per key press of a mapped action. Consumed by the caller. */
    consumeAction(action) {
      for (const [key, mapped] of Object.entries(KEY_ACTIONS)) {
        if (mapped === action && pressed.has(key)) {
          pressed.delete(key);
          return true;
        }
      }
      return false;
    },
    /** Drop this frame's edge events (call at the end of each update). */
    endFrame() {
      pressed.clear();
      shootReleased = false;
      mouseClicked = false;
    },
  };
}
