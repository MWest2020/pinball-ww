// Pointer (touch + mouse) and keyboard input controller.
// Whole screen is the touch zone: left half -> left flipper, right half -> right flipper,
// two fingers -> both (and two-finger upward swipe >= 40 px -> nudge in Classic mode).
// Right half while ball is on plunger -> hold or drag down to pull, release to launch.
// pointercancel only lets go (never triggers a launch or nudge).

export function createInput(playArea, callbacks) {
  const keys = {
    left: new Set(),
    right: new Set(),
    pull: new Set(),
  };

  // Active pointers: pointerId -> { side, startX, startY, curY, downAt, mode: 'flip'|'plunger', dragged }
  const pointers = new Map();
  let twoFingerNudgeFired = false;

  const LEFT_CODES = new Set(['KeyZ', 'ShiftLeft', 'ArrowLeft']);
  const RIGHT_CODES = new Set(['Slash', 'ShiftRight', 'ArrowRight']);
  const PULL_CODES = new Set(['Enter', 'ArrowDown']);

  function isReady() {
    return callbacks.isPlungerReady ? callbacks.isPlungerReady() : false;
  }

  function isPlaying() {
    return callbacks.isGameActive ? callbacks.isGameActive() : false;
  }

  function isModalOpen() {
    return callbacks.isModalOpen ? !!callbacks.isModalOpen() : false;
  }

  function onKeyDown(e) {
    if (callbacks.onUserGesture) callbacks.onUserGesture();
    // While any modal is open, never toggle sound, nudge, or move flippers/plunger.
    // Escape and P close Pause, Settings, and Help via onDismissModal; gameover stays protected.
    if (isModalOpen()) {
      if (callbacks.getActiveModal && callbacks.onDismissModal) {
        if (e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) {
          e.preventDefault();
          return;
        }
        const mRes = handleModalKey(callbacks.getActiveModal(), e.code);
        if (mRes.close) {
          e.preventDefault();
          callbacks.onDismissModal();
        }
      }
      return;
    }
    const code = e.code;

    if (code === 'Escape' || code === 'KeyP') {
      if (e.repeat) {
        e.preventDefault();
        return;
      }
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
    if (isModalOpen() || !isPlaying()) return;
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
      dragged: false,
    });

    if (pointers.size === 2) {
      twoFingerNudgeFired = false;
    }
  }

  function onPointerMove(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    p.curY = e.clientY;
    if (p.mode === 'plunger' && p.curY - p.startY > 10) {
      p.dragged = true;
    }

    // Classic touch nudge: deliberate two-finger upward swipe >= 40 px (never triggered by double-flip taps)
    if (pointers.size === 2 && !twoFingerNudgeFired) {
      let allSwipeUp = true;
      for (const ptr of pointers.values()) {
        if (ptr.mode === 'plunger' || ptr.startY - ptr.curY < 40) {
          allSwipeUp = false;
          break;
        }
      }
      if (allSwipeUp) {
        twoFingerNudgeFired = true;
        if (callbacks.onNudge) callbacks.onNudge(0);
      }
    }
  }

  function onPointerUp(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    // Dragging back up to < 8 px cancels the plunger pull cleanly without launching
    if (p.mode === 'plunger' && p.dragged && p.curY - p.startY < 8) {
      if (callbacks.onCancelPlunger) callbacks.onCancelPlunger();
    }
    pointers.delete(e.pointerId);
    if (pointers.size < 2) {
      twoFingerNudgeFired = false;
    }
  }

  function onPointerCancel(e) {
    // Brief requirement: pointercancel ONLY lets go (never launches or nudges)
    const p = pointers.get(e.pointerId);
    if (p && p.mode === 'plunger' && callbacks.onCancelPlunger) {
      callbacks.onCancelPlunger();
    }
    pointers.delete(e.pointerId);
    if (pointers.size < 2) {
      twoFingerNudgeFired = false;
    }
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
    twoFingerNudgeFired = false;
  }

  function readInput() {
    if (isModalOpen()) {
      return { left: false, right: false, pull: false, pullAmount: undefined };
    }
    let left = keys.left.size > 0;
    let right = keys.right.size > 0;
    let pull = keys.pull.size > 0;
    let pullAmount;

    for (const p of pointers.values()) {
      if (p.mode === 'plunger') {
        const dy = Math.max(0, p.curY - p.startY);
        if (p.dragged) {
          if (dy < 8) {
            // Dragged back to top: show relaxed spring (cancels cleanly if released here)
            pull = true;
            pullAmount = 0;
          } else {
            pull = true;
            pullAmount = Math.min(1, dy / 140);
          }
        } else {
          pull = true;
          if (dy > 10) {
            pullAmount = Math.min(1, dy / 140);
          }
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

/**
 * Pure key handler for dismissable modals (pause, settings, help).
 * Escape and KeyP close Pause, Settings, and Help (resuming play from Pause).
 * The end card ('gameover') is NEVER closed by Escape, P, or S.
 */
export function handleModalKey(activeModal, code) {
  if (!activeModal || activeModal === 'gameover') {
    return { close: false };
  }
  if (
    (activeModal === 'pause' || activeModal === 'settings' || activeModal === 'help') &&
    (code === 'Escape' || code === 'KeyP')
  ) {
    return { close: true };
  }
  // The full-version card and the parental gate (store-prep) have text fields: only Escape closes them.
  if ((activeModal === 'unlock' || activeModal === 'gate') && code === 'Escape') {
    return { close: true };
  }
  return { close: false };
}

/**
 * Pure key handler for the 3-letter Classic game-over initials picker.
 * `state`: { chars: [c0, c1, c2], slot: 0|1|2, open: boolean, pendingSave: boolean }
 * Escape is safely absorbed so the end card never soft-locks; P and S enter letters cleanly.
 */
export function handleInitialsKey(state, key, alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
  if (!state || !state.open || !state.pendingSave) {
    return { handled: false, commit: false, changed: false };
  }
  if (key === 'Escape') {
    return { handled: true, commit: false, changed: false };
  }
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const delta = key === 'ArrowUp' ? 1 : -1;
    const cur = alphabet.indexOf(state.chars[state.slot]);
    const next = ((cur < 0 ? 0 : cur) + delta + alphabet.length) % alphabet.length;
    state.chars[state.slot] = alphabet[next];
    return { handled: true, commit: false, changed: true };
  }
  if (key === 'ArrowLeft') {
    state.slot = (state.slot + 2) % 3;
    return { handled: true, commit: false, changed: true };
  }
  if (key === 'ArrowRight') {
    state.slot = (state.slot + 1) % 3;
    return { handled: true, commit: false, changed: true };
  }
  if (key === 'Backspace') {
    state.slot = Math.max(0, state.slot - 1);
    return { handled: true, commit: false, changed: true };
  }
  if (key === 'Enter') {
    return { handled: true, commit: true, changed: false };
  }
  if (typeof key === 'string' && /^[a-zA-Z]$/.test(key)) {
    state.chars[state.slot] = key.toUpperCase();
    state.slot = Math.min(2, state.slot + 1);
    return { handled: true, commit: false, changed: true };
  }
  return { handled: false, commit: false, changed: false };
}
