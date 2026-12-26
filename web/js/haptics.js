// Light, calm tactile haptics using navigator.vibrate (pure, injectable for unit tests).
// Rate-limited to at most one vibration per 70 ms; silent when paused, in menus, or during ball-return.
// Halves durations under prefers-reduced-motion if the user enables vibration manually.

export const HAPTIC_RATE_LIMIT_MS = 70;

export const HAPTIC_PATTERNS = Object.freeze({
  flipHit: 8,
  bumper: 12,
  sling: 10,
  jackpot: Object.freeze([18, 60, 18]),
  finaleJackpot: Object.freeze([18, 60, 18]),
  finaleStart: Object.freeze([20, 80, 20, 80, 20]),
});

// Higher number wins when multiple haptic events occur in the same physics frame.
const EVENT_PRIORITY = Object.freeze({
  finaleStart: 5,
  finaleJackpot: 4,
  jackpot: 4,
  bumper: 3,
  sling: 2,
  flipHit: 1,
});

/** True iff the environment provides navigator.vibrate as a function. */
export function isHapticsSupported(nav = typeof navigator !== 'undefined' ? navigator : null) {
  return !!(nav && typeof nav.vibrate === 'function');
}

/**
 * Default vibration setting: ON only when navigator.vibrate exists AND device has a coarse
 * pointer (matchMedia('(pointer: coarse)')) AND prefers-reduced-motion is NOT set.
 */
export function defaultHapticsEnabled(
  nav = typeof navigator !== 'undefined' ? navigator : null,
  matchMediaFn = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? (q) => window.matchMedia(q)
    : null,
) {
  if (!isHapticsSupported(nav)) return false;
  if (typeof matchMediaFn !== 'function') return false;
  try {
    const coarse = !!matchMediaFn('(pointer: coarse)')?.matches;
    const reduced = !!matchMediaFn('(prefers-reduced-motion: reduce)')?.matches;
    return coarse && !reduced;
  } catch {
    return false;
  }
}

/** Return the vibration pattern for an event kind, halved when reducedMotion is true. */
export function getHapticPattern(kind, reducedMotion = false) {
  const base = HAPTIC_PATTERNS[kind];
  if (base === undefined) return null;
  if (!reducedMotion) {
    return Array.isArray(base) ? [...base] : base;
  }
  if (Array.isArray(base)) {
    return base.map((ms) => Math.max(1, Math.round(ms * 0.5)));
  }
  return Math.max(1, Math.round(base * 0.5));
}

/**
 * Create a rate-limited haptics controller.
 * Options (all optional, injectable for pure unit tests):
 * - enabled: initial boolean
 * - reducedMotion: initial boolean
 * - nav: navigator object (defaults to global navigator)
 * - now: clock function returning ms (defaults to performance.now / Date.now)
 */
export function createHaptics(options = {}) {
  const nav =
    'nav' in options
      ? options.nav
      : typeof navigator !== 'undefined'
        ? navigator
        : null;
  const now =
    typeof options.now === 'function'
      ? options.now
      : () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  const supported = isHapticsSupported(nav);
  let enabled = !!options.enabled;
  let reducedMotion = !!options.reducedMotion;
  let lastVibrateAt = -Infinity;

  function setEnabled(val) {
    enabled = !!val;
  }

  function setReducedMotion(val) {
    reducedMotion = !!val;
  }

  function vibratePattern(pattern, bypassRateLimit = false) {
    if (!supported || !enabled || pattern === null || pattern === undefined) return false;
    const ts = now();
    if (!bypassRateLimit && ts - lastVibrateAt < HAPTIC_RATE_LIMIT_MS) return false;
    lastVibrateAt = ts;
    try {
      nav.vibrate(pattern);
      return true;
    } catch {
      return false;
    }
  }

  /** Immediately cancel any ongoing vibration (e.g. when opening a modal or pausing). */
  function stop() {
    if (!supported) return false;
    try {
      nav.vibrate(0);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Process game frame events.
   * `context`: { paused, inMenu, returning, phase } — silent when paused, in menus,
   * during ball-return, or on gameover.
   */
  function handleEvents(events, context = {}) {
    if (!supported || !enabled || !Array.isArray(events) || events.length === 0) return false;
    if (
      context.paused ||
      context.inMenu ||
      context.returning ||
      context.phase === 'returning' ||
      context.phase === 'gameover'
    ) {
      return false;
    }

    let bestKind = null;
    let bestPrio = 0;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (!ev) continue;
      const prio = EVENT_PRIORITY[ev.kind] || 0;
      if (prio > bestPrio) {
        bestPrio = prio;
        bestKind = ev.kind;
      }
    }
    if (!bestKind) return false;

    const pattern = getHapticPattern(bestKind, reducedMotion);
    return vibratePattern(pattern, bestPrio >= 4);
  }

  function resetRateLimit() {
    lastVibrateAt = -Infinity;
  }

  return {
    isSupported: () => supported,
    isEnabled: () => enabled,
    setEnabled,
    setReducedMotion,
    handleEvents,
    resetRateLimit,
    stop,
  };
}
