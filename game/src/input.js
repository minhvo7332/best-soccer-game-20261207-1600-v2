// Keyboard + mouse input. One job: turn browser events into a plain input state
// the match reads each tick. No game logic lives here.
export function createInput(canvas) {
  const keys = new Set();
  const state = {
    moveX: 0, // -1..1, screen-right positive
    moveZ: 0, // -1..1, screen-down positive
    sprint: false,
    shootHeld: false,
    shootPressed: false, // consumed by the match on release
    shootReleased: false, // edge: set true on keyup, cleared each tick by the match
    passPressed: false, // edge, cleared each tick
    aimX: 0, // mouse aim point on the pitch (world x), 0 when unused
    aimZ: 0,
    hasAim: false,
    pausePressed: false,
    restartPressed: false,
    menuPressed: false,
    enterPressed: false,
    anyKey: false,
  };

  function recomputeMove() {
    const left = keys.has('KeyA') || keys.has('ArrowLeft');
    const right = keys.has('KeyD') || keys.has('ArrowRight');
    const up = keys.has('KeyW') || keys.has('ArrowUp');
    const down = keys.has('KeyS') || keys.has('ArrowDown');
    state.moveX = (right ? 1 : 0) - (left ? 1 : 0);
    state.moveZ = (down ? 1 : 0) - (up ? 1 : 0);
    state.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    state.anyKey = true;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    if (e.code === 'Space') state.shootHeld = true;
    if (e.code === 'KeyX') state.passPressed = true;
    if (e.code === 'KeyP' || e.code === 'Escape') state.pausePressed = true;
    if (e.code === 'KeyR') state.restartPressed = true;
    if (e.code === 'KeyM') state.menuPressed = true;
    if (e.code === 'Enter') state.enterPressed = true;
    recomputeMove();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    if (e.code === 'Space') {
      state.shootHeld = false;
      state.shootReleased = true;
    }
    recomputeMove();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    state.shootHeld = false;
    recomputeMove();
  });

  // Mouse aim: the match raycasts the pointer onto the pitch itself.
  canvas.addEventListener('pointermove', (e) => {
    state.hasAim = true;
    state.pointerClientX = e.clientX;
    state.pointerClientY = e.clientY;
  });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 0) state.passPressed = true;
  });

  /** Clear the one-tick edges after the match has read them. */
  state.endTick = function endTick() {
    state.shootReleased = false;
    state.passPressed = false;
    state.pausePressed = false;
    state.restartPressed = false;
    state.menuPressed = false;
    state.enterPressed = false;
    state.anyKey = false;
  };

  return state;
}
