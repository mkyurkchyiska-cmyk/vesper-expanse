// Keyboard and pointer: the ship thrusts where the keys point, aims where the pointer points,
// scans while E or the left button is held, and fires a pulse with the right button or Space.
export function createInput(canvas) {
  const keys = new Set();
  const pointer = { x: 0, y: 0, down: false, right: false, inside: false };
  const pressed = new Set();
  let anyGesture = false;
  const listeners = new Set();

  const code = (event) => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    return key;
  };

  window.addEventListener('keydown', (event) => {
    const key = code(event);
    if (['w', 'a', 's', 'd', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'e', 'r', 'p', 'm', 'Enter'].includes(key)) {
      event.preventDefault();
    }
    if (!keys.has(key)) pressed.add(key);
    keys.add(key);
    anyGesture = true;
    for (const fn of listeners) fn('key', key);
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(code(event));
  });
  window.addEventListener('blur', () => keys.clear());

  const place = (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * canvas.width;
    pointer.y = ((event.clientY - rect.top) / rect.height) * canvas.height;
  };
  canvas.addEventListener('pointermove', (event) => {
    place(event);
    pointer.inside = true;
  });
  canvas.addEventListener('pointerdown', (event) => {
    place(event);
    pointer.inside = true;
    anyGesture = true;
    if (event.button === 0) pointer.down = true;
    if (event.button === 2) pointer.right = true;
    pressed.add('pointer-' + event.button);
    for (const fn of listeners) fn('pointer', event.button);
  });
  window.addEventListener('pointerup', (event) => {
    if (event.button === 0) pointer.down = false;
    if (event.button === 2) pointer.right = false;
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    keys,
    pointer,
    pressed,
    get used() {
      return anyGesture;
    },
    on(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    takePress(key) {
      if (!pressed.has(key)) return false;
      pressed.delete(key);
      return true;
    },
    axis() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
      if (keys.has('d') || keys.has('ArrowRight')) x += 1;
      if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
      if (keys.has('s') || keys.has('ArrowDown')) y += 1;
      const length = Math.hypot(x, y);
      return length > 0 ? { x: x / length, y: y / length } : { x: 0, y: 0 };
    },
    endFrame() {
      pressed.clear();
    },
  };
}
