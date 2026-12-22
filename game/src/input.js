// Keyboard and mouse input. Driving keys are read as a held-state snapshot
// each simulation step; menu/pause/item presses are queued as one-shot
// actions so a tap between frames is never lost.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_ITEM = 4;
export const ACTION_RESTART = 8;
export const ACTION_MUTE = 16;
export const ACTION_BACK = 32;

const DRIVE_KEYS = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  ShiftLeft: 'drift',
  ShiftRight: 'drift',
  KeyJ: 'drift',
};

export function createInput(canvas, onFirstGesture) {
  const held = { up: false, down: false, left: false, right: false, drift: false };
  let queuedActions = 0;
  const mouse = { x: 0, y: 0, down: false, clicked: false, moved: false };

  function gesture() {
    if (onFirstGesture) onFirstGesture();
  }

  window.addEventListener('keydown', (event) => {
    gesture();
    const drive = DRIVE_KEYS[event.code];
    if (drive) {
      held[drive] = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case 'Enter':
      case 'NumpadEnter':
        queuedActions |= ACTION_CONFIRM;
        break;
      case 'Space':
      case 'KeyK':
        queuedActions |= ACTION_ITEM;
        event.preventDefault();
        break;
      case 'KeyP':
      case 'Escape':
        queuedActions |= ACTION_PAUSE;
        break;
      case 'KeyR':
        queuedActions |= ACTION_RESTART;
        break;
      case 'KeyM':
        queuedActions |= ACTION_MUTE;
        break;
      case 'KeyQ':
        queuedActions |= ACTION_BACK;
        break;
      default:
        break;
    }
  });

  window.addEventListener('keyup', (event) => {
    const drive = DRIVE_KEYS[event.code];
    if (drive) held[drive] = false;
  });

  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = held.drift = false;
  });

  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    mouse.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
    mouse.moved = true;
  }

  canvas.addEventListener('pointermove', updateMouse);
  canvas.addEventListener('pointerdown', (event) => {
    gesture();
    updateMouse(event);
    mouse.down = true;
    mouse.clicked = true;
  });
  window.addEventListener('pointerup', () => {
    mouse.down = false;
  });

  return {
    held,
    mouse,

    /** Steering -1 (left) .. 1 (right), throttle -1 (brake/reverse) .. 1. */
    driveState() {
      return {
        steer: (held.right ? 1 : 0) - (held.left ? 1 : 0),
        throttle: (held.up ? 1 : 0) - (held.down ? 1 : 0),
        drift: held.drift,
      };
    },

    /** Drain queued one-shot actions as a bitmask. */
    takeActions() {
      const actions = queuedActions;
      queuedActions = 0;
      return actions;
    },

    /** True once per click; the caller decides what the click hit. */
    takeClick() {
      const clicked = mouse.clicked;
      mouse.clicked = false;
      return clicked;
    },
  };
}
