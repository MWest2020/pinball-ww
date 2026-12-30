// The statistics behind the balance checks: sampling noise passes, a real shift still fails.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assertInBand, medianInterval, shareInterval } from './classic-balance.mjs';

test('balance intervals: a value just outside the band passes on noise, a clear shift fails', () => {
  const band = (hits, n) => assertInBand('share', shareInterval(hits, n), 0.42, 0.53);
  assert.doesNotThrow(() => band(131, 320)); // 40.9%: within noise
  assert.throws(() => band(96, 320), /share must be/); // 30%
  assert.throws(() => band(208, 320), /share must be/); // 65%

  const lives = (median) => Array.from({ length: 320 }, (_, i) => -Math.log(1 - (i + 0.5) / 320) * (median / Math.LN2));
  assert.ok(Math.abs(medianInterval(lives(60)).value - 60) < 1);
  const life = (median) => assertInBand('life', medianInterval(lives(median)), 45, 90);
  assert.doesNotThrow(() => life(95));
  assert.throws(() => life(130), /life must be/);
  assert.throws(() => life(30), /life must be/);
});
