// Pointer (touch + mouse) and keyboard input controller.
// Whole screen is the touch zone: left half -> left flipper, right half -> right flipper,
// two fingers -> both (and quick two-finger tap -> nudge in Classic mode).
// Right half while ball is on plunger -> hold or drag down to pull, release to launch.
// pointercancel only lets go (never triggers a launch or nudge).

export function createInput(playArea, callbacks) {
  const keys = {
    left: new Set(),
    right: new Set(),
    pull: new Set(),
  };

  // Active pointers: pointerId -> { side, startY, curY, downAt, mode: 'flip'|'plunger' }
  const pointers = new Map();
  let twoFingerStart = 0;
  let twoFingerMoved = false;

  const LEFT_CODES = new Set(['KeyZ', 'ShiftLeft', 'ArrowLeft']);
  const RIGHT_CODES = new Set(['Slash', 'ShiftRight', 'ArrowRight']);
  const PULL_CODES = new Set(['Enter', 'ArrowDown']);

  function isReady() {
    return callbacks.isPlungerReady ? callbacks.isPlungerReady() : false;
  }

  function isPlaying() {
    return callbacks.isGameActive ? callbacks.isGameActive() : false;
  }

  function onKeyDown(e) {
    if (callbacks.onUserGesture) callbacks.onUserGesture();
    const code = e.code;

    if (code === 'Escape' || code === 'KeyP') {
      if (callbacks.onPauseToggle) {
        e.preventDefault();
        callbacks.onPauseToggle();
      }
      return;
    }

    if (code === 'KeyS' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (callbacks.onSoundToggle) {
        e.preventDefault();
        callbacks.onSoundToggle();
      }
      return;
    }

    if (!isPlaying()) return;

    if (LEFT_CODES.has(code)) {
      e.preventDefault();
      keys.left.add(code);
    } else if (RIGHT_CODES.has(code)) {
      e.preventDefault();
      keys.right.add(code);
    } else if (PULL_CODES.has(code)) {
      e.preventDefault();
      keys.pull.add(code);
    } else if (code === 'Space') {
      e.preventDefault();
      if (!e.repeat && callbacks.onNudge) callbacks.onNudge(0);
    }
  }

  function onKeyUp(e) {
    const code = e.code;
    keys.left.delete(code);
    keys.right.delete(code);
    keys.pull.delete(code);
  }

  function onPointerDown(e) {
    if (callbacks.onUserGesture) callbacks.onUserGesture();
    if (!isPlaying()) return;
    // Ignore taps on buttons inside the HUD overlay
    if (e.target && e.target.closest && e.target.closest('button, .modal-card')) return;

    const rect = playArea.getBoundingClientRect();
    const midX = rect.left + rect.width * 0.5;
    const side = e.clientX < midX ? 'left' : 'right';
    const plunger = side === 'right' && isReady();

    try {
      playArea.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without capture support
    }

    const now = performance.now();
    pointers.set(e.pointerId, {
      side,
      startX: e.clientX,
      startY: e.clientY,
      curY: e.clientY,
      downAt: now,
      mode: plunger ? 'plunger' : 'flip',
    });

    // Track simultaneous two-finger tap for Classic touch nudge
    if (pointers.size === 2 && !plunger) {
      const vals = [...pointers.values()];
      if (Math.abs(vals[0].downAt - vals[1].downAt) < 140) {
        twoFingerStart = now;
        twoFingerMoved = false;
      }
    }
  }

  function onPointerMove(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    p.curY = e.clientY;
    if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) > 22) {
      twoFingerMoved = true;
    }
  }

  function onPointerUp(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const now = performance.now();
    pointers.delete(e.pointerId);

    // Quick two-finger tap (both fingers down together & released within 220 ms) -> gentle nudge
    if (
      twoFingerStart > 0 &&
      pointers.size === 0 &&
      !twoFingerMoved &&
      now - twoFingerStart < 230
    ) {
      twoFingerStart = 0;
      if (callbacks.onNudge) callbacks.onNudge(0);
    } else if (pointers.size === 0) {
      twoFingerStart = 0;
    }
  }

  function onPointerCancel(e) {
    // Brief requirement: pointercancel ONLY lets go (never launches or nudges)
    const p = pointers.get(e.pointerId);
    if (p && p.mode === 'plunger' && callbacks.onCancelPlunger) {
      callbacks.onCancelPlunger();
    }
    pointers.delete(e.pointerId);
    twoFingerStart = 0;
  }

  function onBlur() {
    clearAll();
  }

  function onVisibilityChange() {
    if (document.hidden) {
      clearAll();
      if (callbacks.onAutoPause) callbacks.onAutoPause();
    }
  }

  function clearAll() {
    keys.left.clear();
    keys.right.clear();
    keys.pull.clear();
    pointers.clear();
    twoFingerStart = 0;
  }

  function readInput() {
    let left = keys.left.size > 0;
    let right = keys.right.size > 0;
    let pull = keys.pull.size > 0;
    let pullAmount;

    for (const p of pointers.values()) {
      if (p.mode === 'plunger') {
        pull = true;
        const dy = Math.max(0, p.curY - p.startY);
        if (dy > 10) {
          pullAmount = Math.min(1, dy / 140);
        }
      } else if (p.side === 'left') {
        left = true;
      } else {
        right = true;
      }
    }

    return { left, right, pull, pullAmount };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibilityChange);
  playArea.addEventListener('pointerdown', onPointerDown);
  playArea.addEventListener('pointermove', onPointerMove);
  playArea.addEventListener('pointerup', onPointerUp);
  playArea.addEventListener('pointercancel', onPointerCancel);

  function destroy() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    playArea.removeEventListener('pointerdown', onPointerDown);
    playArea.removeEventListener('pointermove', onPointerMove);
    playArea.removeEventListener('pointerup', onPointerUp);
    playArea.removeEventListener('pointercancel', onPointerCancel);
  }

  return {
    readInput,
    clearAll,
    destroy,
  };
}
