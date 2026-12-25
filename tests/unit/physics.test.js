import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STEP,
  VMAX,
  FLIP_UP,
  FLIP_REST,
  PIVOTS,
  R,
  createRng,
  isOutside,
  stepPhysics,
  flipperLine,
} from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';

test('no tunneling through walls or flippers at maximum speed across many random trials', () => {
  const rand = createRng(42);

  for (const tableId of ['lantern', 'tide', 'atlas']) {
    const game = createGame(tableId, 'classic', { seed: 99, rand });
    const b = game.world.balls[0];
    game.world.plungerBall = null;
    game.phase = 'playing';

    for (let trial = 0; trial < 80; trial++) {
      // Place ball randomly inside playfield and fire at maximum speed toward walls or flippers
      b.layer = 0;
      b.rampId = null;
      b.scoopId = null;
      b.gate = true;
      b.x = 100 + rand() * 300;
      b.y = 260 + rand() * 540;
      const ang = rand() * Math.PI * 2;
      b.vx = Math.cos(ang) * VMAX;
      b.vy = Math.sin(ang) * VMAX;

      // Also explicitly fire straight down onto swinging flippers on every 4th trial
      if (trial % 4 === 0) {
        const side = trial % 8 === 0 ? 'left' : 'right';
        const p = PIVOTS[side];
        b.x = p.x + (side === 'left' ? 42 : -42);
        b.y = p.y - 55;
        b.vx = 0;
        b.vy = VMAX;
      }

      for (let s = 0; s < 48; s++) {
        const flipNow = trial % 2 === 0 && s >= 2 && s <= 18;
        const ev = stepPhysics(game.world, { left: flipNow, right: flipNow, pull: false }, rand);
        if (ev.some((e) => e.kind === 'drain')) break;
        if (b.layer === 0) {
          assert.equal(
            isOutside(b),
            false,
            `Ball escaped bounds on ${tableId} trial ${trial} step ${s}: (${b.x}, ${b.y})`,
          );
        }
      }
    }

    assert.equal(game.world.resets, 0, `Expected 0 out-of-bounds resets on ${tableId}`);
  }
});

test('ball fired at VMAX straight onto a swinging or raised flipper never tunnels through', () => {
  const rand = createRng(101);
  for (const side of ['left', 'right']) {
    for (let trial = 0; trial < 30; trial++) {
      const game = createGame('lantern', 'classic', { seed: 200 + trial, rand });
      const b = game.world.balls[0];
      game.world.plungerBall = null;
      game.phase = 'playing';
      b.gate = true;

      const tPos = 0.2 + (trial / 30) * 0.65;
      const L = flipperLine(side, FLIP_REST);
      b.x = L.p.x + (L.q.x - L.p.x) * tPos;
      b.y = L.p.y - 45;
      b.vx = 0;
      b.vy = VMAX;

      const startFlipAt = trial % 6;
      for (let s = 0; s < 24; s++) {
        const up = s >= startFlipAt;
        const ev = stepPhysics(
          game.world,
          { left: side === 'left' && up, right: side === 'right' && up, pull: false },
          rand,
        );
        assert.equal(
          ev.some((e) => e.kind === 'drain'),
          false,
          `Ball tunneled through ${side} flipper at t=${tPos.toFixed(2)} (trial ${trial})`,
        );
      }
      assert.ok(b.y < PIVOTS[side].y + 40, `Ball must remain above ${side} flipper, got y=${b.y}`);
    }
  }
});

test('cradle: ball dropped onto a raised still flipper comes to rest within 2 s', () => {
  for (const side of ['left', 'right']) {
    const game = createGame('lantern', 'classic', { seed: 7 });
    const b = game.world.balls[0];
    game.world.plungerBall = null;
    game.phase = 'playing';
    game.world.flippers[side].a = FLIP_UP;
    game.world.flippers[side].up = true;
    game.world.flippers[side].w = 0;

    // Drop ball cleanly above the raised still flipper (clear of slingshot)
    const L = flipperLine(side, FLIP_UP);
    b.x = L.p.x + (L.q.x - L.p.x) * 0.58;
    b.y = L.p.y - 62;
    b.vx = 0;
    b.vy = 140;
    b.gate = true;

    const input = { left: side === 'left', right: side === 'right', pull: false };
    const totalSteps = Math.round(2.0 / STEP);
    for (let i = 0; i < totalSteps; i++) {
      stepFixed(game, input);
    }

    const speed = Math.hypot(b.vx, b.vy);
    assert.ok(
      speed < 25,
      `Expected cradled ball on ${side} flipper to come to rest (<25 u/s) within 2s, got ${speed.toFixed(1)}`,
    );
    assert.ok(b.y < 880 && b.y > 780, `Expected ball cradled near ${side} crook, got y=${b.y}`);
  }
});

test('dead-flipper catch: ball dropped onto a lowered still flipper loses most of its speed', () => {
  const game = createGame('tide', 'classic', { seed: 11 });
  const b = game.world.balls[0];
  game.world.plungerBall = null;
  game.phase = 'playing';
  game.world.flippers.left.a = FLIP_REST;

  const L = flipperLine('left', FLIP_REST);
  b.x = L.p.x + (L.q.x - L.p.x) * 0.45;
  b.y = L.p.y - 24;
  b.vx = 0;
  b.vy = 520;
  b.gate = true;

  let hit = false;
  let postBounceVy = 0;
  for (let i = 0; i < 40; i++) {
    stepFixed(game, { left: false, right: false, pull: false });
    if (!hit && b.vy < 400) {
      hit = true;
      postBounceVy = Math.abs(b.vy);
      break;
    }
  }
  assert.ok(hit, 'Ball should contact the lowered flipper');
  assert.ok(
    postBounceVy < 260,
    `Expected dead flipper to absorb most bounce speed, got |vy|=${postBounceVy.toFixed(1)}`,
  );
});

test('aiming by contact point: base shot vs tip shot produce distinct angles and tip hits harder', () => {
  function shootFromT(tPos) {
    const game = createGame('atlas', 'classic', { seed: 15 });
    const b = game.world.balls[0];
    game.world.plungerBall = null;
    game.phase = 'playing';
    game.world.flippers.left.a = FLIP_REST;

    const L = flipperLine('left', FLIP_REST);
    const cx = L.p.x + (L.q.x - L.p.x) * tPos;
    const cy = L.p.y + (L.q.y - L.p.y) * tPos;
    // Place ball resting right on top of the lowered left flipper at fraction tPos
    const nx = Math.sin(FLIP_REST);
    const ny = -Math.cos(FLIP_REST);
    const rr = L.r0 + (L.r1 - L.r0) * tPos;
    b.x = cx + nx * (R + rr + 0.5);
    b.y = cy + ny * (R + rr + 0.5);
    b.vx = 0;
    b.vy = 20;
    b.gate = true;

    for (let i = 0; i < 16; i++) {
      stepFixed(game, { left: true, right: false, pull: false });
    }
    return { vx: b.vx, vy: b.vy, speed: Math.hypot(b.vx, b.vy), angle: Math.atan2(b.vy, b.vx) };
  }

  const baseShot = shootFromT(0.24);
  const tipShot = shootFromT(0.84);

  assert.ok(baseShot.vy < -300, `Base shot should launch upward, got vy=${baseShot.vy}`);
  assert.ok(tipShot.vy < -500, `Tip shot should launch strongly upward, got vy=${tipShot.vy}`);
  assert.ok(
    tipShot.speed > baseShot.speed,
    `Tip shot (${tipShot.speed.toFixed(0)}) should hit harder than base shot (${baseShot.speed.toFixed(0)})`,
  );
  assert.ok(
    Math.abs(tipShot.angle - baseShot.angle) > 0.14,
    `Base angle (${baseShot.angle.toFixed(2)}) and tip angle (${tipShot.angle.toFixed(2)}) should differ clearly`,
  );
});

test('post pass: tapping briefly from a cradle sends the ball across toward the other flipper', () => {
  const game = createGame('lantern', 'classic', { seed: 77 });
  const b = game.world.balls[0];
  game.world.plungerBall = null;
  game.phase = 'playing';
  game.world.flippers.left.a = FLIP_UP;
  game.world.flippers.left.up = true;
  b.gate = true;

  // First cradle the ball cleanly on the raised left flipper
  const L = flipperLine('left', FLIP_UP);
  b.x = L.p.x + (L.q.x - L.p.x) * 0.52;
  b.y = L.p.y - 58;
  b.vx = 0;
  b.vy = 120;
  for (let i = 0; i < Math.round(1.4 / STEP); i++) {
    stepFixed(game, { left: true, right: false, pull: false });
  }
  assert.ok(Math.hypot(b.vx, b.vy) < 25, 'Ball should be cradled before post pass');

  // Release briefly (~110 ms) so ball rolls slightly down, then tap flipper up to pass across to right side
  for (let i = 0; i < Math.round(0.11 / STEP); i++) {
    stepFixed(game, { left: false, right: true, pull: false });
  }
  let crossedCenter = false;
  for (let i = 0; i < Math.round(0.9 / STEP); i++) {
    stepFixed(game, { left: i < 8, right: true, pull: false });
    if (b.x > 265) {
      crossedCenter = true;
      break;
    }
  }
  assert.equal(crossedCenter, true, 'Brief tap from cradle should pass the ball across toward the right flipper');
});
