// Keyboard and mouse state for NOVA DRIFT.
// Tracks held keys, edge-triggered presses, and the mouse position in canvas
// coordinates. The game polls this once per frame; `endFrame` clears edges.
export function createInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false };
  let anyKey = false;

  function keyCode(e) {
    return e.code;
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (!keys.has(e.code)) pressed.add(e.code);
    keys.add(e.code);
    anyKey = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => { keys.clear(); mouse.down = false; });

  function updateMouse(e) {
    const rect = canvas.getBoundingClientRect();
    // Game coordinates are CSS pixels (the canvas is scaled by devicePixelRatio
    // internally), so keep the mouse in the same space.
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  }

  canvas.addEventListener('mousemove', updateMouse);
  canvas.addEventListener('mousedown', (e) => {
    updateMouse(e);
    mouse.down = true;
    mouse.clicked = true;
    anyKey = true;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function isDown(code) { return keys.has(code); }
  function wasPressed(code) { return pressed.has(code); }
  function consumeClick() {
    const c = mouse.clicked;
    mouse.clicked = false;
    return c;
  }
  function consumeAnyKey() {
    const k = anyKey;
    anyKey = false;
    return k;
  }
  function endFrame() {
    pressed.clear();
    mouse.clicked = false;
  }

  return { keys, mouse, isDown, wasPressed, consumeClick, consumeAnyKey, endFrame, keyCode };
}
