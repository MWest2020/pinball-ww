import test from 'node:test';
import assert from 'node:assert/strict';

import {
  HAPTIC_RATE_LIMIT_MS,
  isHapticsSupported,
  defaultHapticsEnabled,
  getHapticPattern,
  createHaptics,
} from '../../web/js/haptics.js';

function makeFakeMatchMedia(matchesMap) {
  return (q) => ({ matches: !!matchesMap[q] });
}

test('haptics patterns match event kinds and empty flipper press (flip) stays silent', () => {
  const calls = [];
  let clock = 1000;
  const h = createHaptics({
    enabled: true,
    reducedMotion: false,
    nav: { vibrate: (p) => calls.push(p) },
    now: () => clock,
  });

  // Empty flipper button press ('flip') must NOT vibrate
  assert.equal(h.handleEvents([{ kind: 'flip', side: 'left' }], { phase: 'playing' }), false);
  assert.equal(calls.length, 0);

  // Flipper striking ball ('flipHit') -> 8 ms
  assert.equal(h.handleEvents([{ kind: 'flipHit', side: 'left' }], { phase: 'playing' }), true);
  assert.equal(calls[calls.length - 1], 8);

  clock += 100;
  assert.equal(h.handleEvents([{ kind: 'bumper', index: 0 }], { phase: 'playing' }), true);
  assert.equal(calls[calls.length - 1], 12);

  clock += 100;
  assert.equal(h.handleEvents([{ kind: 'sling', side: 'right' }], { phase: 'playing' }), true);
  assert.equal(calls[calls.length - 1], 10);

  clock += 100;
  assert.equal(h.handleEvents([{ kind: 'jackpot' }], { phase: 'playing' }), true);
  assert.deepEqual(calls[calls.length - 1], [18, 60, 18]);

  clock += 100;
  assert.equal(h.handleEvents([{ kind: 'finaleStart' }], { phase: 'playing' }), true);
  assert.deepEqual(calls[calls.length - 1], [20, 80, 20, 80, 20]);
});

test('haptics rate-limits to at most one vibration per 70 ms and picks highest priority in same frame', () => {
  const calls = [];
  let clock = 500;
  const h = createHaptics({
    enabled: true,
    nav: { vibrate: (p) => calls.push(p) },
    now: () => clock,
  });

  assert.equal(HAPTIC_RATE_LIMIT_MS, 70);

  // Same frame with flipHit + jackpot -> jackpot wins, only 1 call
  assert.equal(
    h.handleEvents([{ kind: 'flipHit' }, { kind: 'jackpot' }], { phase: 'playing' }),
    true,
  );
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], [18, 60, 18]);

  // 30 ms later (< 70 ms) -> suppressed
  clock += 30;
  assert.equal(h.handleEvents([{ kind: 'bumper' }], { phase: 'playing' }), false);
  assert.equal(calls.length, 1);

  // 69 ms total (< 70 ms) -> still suppressed
  clock += 39;
  assert.equal(h.handleEvents([{ kind: 'bumper' }], { phase: 'playing' }), false);
  assert.equal(calls.length, 1);

  // 70 ms total -> allowed
  clock += 1;
  assert.equal(h.handleEvents([{ kind: 'bumper' }], { phase: 'playing' }), true);
  assert.equal(calls.length, 2);
  assert.equal(calls[1], 12);
});

test('haptics is silent while paused, in menus, during ball-return, or when disabled', () => {
  const calls = [];
  let clock = 100;
  const h = createHaptics({
    enabled: true,
    nav: { vibrate: (p) => calls.push(p) },
    now: () => clock,
  });

  assert.equal(h.handleEvents([{ kind: 'bumper' }], { paused: true, phase: 'playing' }), false);
  assert.equal(h.handleEvents([{ kind: 'bumper' }], { inMenu: true, phase: 'playing' }), false);
  assert.equal(h.handleEvents([{ kind: 'bumper' }], { returning: true, phase: 'playing' }), false);
  assert.equal(h.handleEvents([{ kind: 'bumper' }], { phase: 'returning' }), false);
  assert.equal(h.handleEvents([{ kind: 'bumper' }], { phase: 'gameover' }), false);
  assert.equal(calls.length, 0);

  h.setEnabled(false);
  assert.equal(h.handleEvents([{ kind: 'bumper' }], { phase: 'playing' }), false);
  assert.equal(calls.length, 0);
});

test('haptics is a safe no-op when navigator.vibrate is missing and halves durations under reduced motion', () => {
  assert.equal(isHapticsSupported(null), false);
  assert.equal(isHapticsSupported({}), false);
  assert.equal(isHapticsSupported({ vibrate: () => true }), true);

  const noVib = createHaptics({ enabled: true, nav: {} });
  assert.equal(noVib.isSupported(), false);
  assert.doesNotThrow(() => {
    const res = noVib.handleEvents([{ kind: 'finaleStart' }], { phase: 'playing' });
    assert.equal(res, false);
  });

  // Reduced motion halves durations when user manually turns vibration on
  const calls = [];
  let clock = 1000;
  const h = createHaptics({
    enabled: true,
    reducedMotion: true,
    nav: { vibrate: (p) => calls.push(p) },
    now: () => clock,
  });

  assert.equal(getHapticPattern('flipHit', true), 4);
  assert.equal(getHapticPattern('bumper', true), 6);
  assert.equal(getHapticPattern('sling', true), 5);
  assert.deepEqual(getHapticPattern('jackpot', true), [9, 30, 9]);
  assert.deepEqual(getHapticPattern('finaleStart', true), [10, 40, 10, 40, 10]);

  h.handleEvents([{ kind: 'jackpot' }], { phase: 'playing' });
  assert.deepEqual(calls[0], [9, 30, 9]);
});

test('defaultHapticsEnabled is ON only with vibrate + coarse pointer + no reduced motion', () => {
  const navYes = { vibrate: () => true };
  const navNo = {};

  assert.equal(
    defaultHapticsEnabled(navYes, makeFakeMatchMedia({ '(pointer: coarse)': true })),
    true,
  );
  assert.equal(
    defaultHapticsEnabled(
      navYes,
      makeFakeMatchMedia({ '(pointer: coarse)': true, '(prefers-reduced-motion: reduce)': true }),
    ),
    false,
  );
  assert.equal(
    defaultHapticsEnabled(navYes, makeFakeMatchMedia({ '(pointer: coarse)': false })),
    false,
  );
  assert.equal(
    defaultHapticsEnabled(navNo, makeFakeMatchMedia({ '(pointer: coarse)': true })),
    false,
  );
  assert.equal(defaultHapticsEnabled(navYes, null), false);
});
