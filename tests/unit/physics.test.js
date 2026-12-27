import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STEP,
  VMAX,
  FLIP_R0,
  PULL_FULL,
  TAP_POWER,
  R,
  mirrorX,
  closestOnSeg,
  createRng,
  isOutside,
  launchSpeed,
  stepPhysics,
  flipperLine,
} from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { createInput } from '../../web/js/input.js';
import { TABLE_IDS } from '../../web/js/tables/index.js';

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
        const p = game.world.geo.flippers.pivots[side];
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

      const fSpec = game.world.geo.flippers;
      const tPos = 0.2 + (trial / 30) * 0.65;
      const L = flipperLine(side, fSpec.rest, fSpec);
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
      assert.ok(b.y < fSpec.pivots[side].y + 40, `Ball must remain above ${side} flipper, got y=${b.y}`);
    }
  }
});

test('cradle: ball dropped onto a raised still flipper comes to rest within 2 s', () => {
  for (const side of ['left', 'right']) {
    const game = createGame('lantern', 'classic', { seed: 7 });
    const b = game.world.balls[0];
    game.world.plungerBall = null;
    game.phase = 'playing';
    const fSpec = game.world.geo.flippers;
    game.world.flippers[side].a = fSpec.up;
    game.world.flippers[side].up = true;
    game.world.flippers[side].w = 0;

    // Drop ball cleanly above the raised still flipper (clear of slingshot)
    const L = flipperLine(side, fSpec.up, fSpec);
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

test('dead-flipper catch: ball dropped at 440 u/s onto a lowered still flipper loses > 55% of its speed (<= 200 u/s out)', () => {
  for (const tableId of ['lantern', 'tide', 'atlas', 'alice', 'moby', 'eighty']) {
    const game = createGame(tableId, 'classic', { seed: 11 });
    const b = game.world.balls[0];
    game.world.plungerBall = null;
    game.phase = 'playing';
    const fSpec = game.world.geo.flippers;
    game.world.flippers.left.a = fSpec.rest;

    const L = flipperLine('left', fSpec.rest, fSpec);
    const tPos = 0.45;
    const rr = L.r0 + (L.r1 - L.r0) * tPos;
    b.x = L.p.x + (L.q.x - L.p.x) * tPos;
    b.y = L.p.y + (L.q.y - L.p.y) * tPos - (R + rr + 3);
    b.vx = 0;
    b.vy = 440;
    b.gate = true;

    let hitStep = -1;
    let inSpeed = 0;
    let outSpeed = 0;
    for (let i = 0; i < 40; i++) {
      const vBefore = Math.hypot(b.vx, b.vy);
      stepFixed(game, { left: false, right: false, pull: false });
      const vNow = Math.hypot(b.vx, b.vy);
      if (hitStep < 0 && vNow < vBefore - 50) {
        hitStep = i;
        inSpeed = vBefore;
      }
      if (hitStep >= 0 && i === hitStep + 5) {
        outSpeed = vNow;
        break;
      }
    }
    assert.ok(hitStep >= 0, `${tableId}: ball should contact the lowered flipper`);
    assert.ok(inSpeed >= 435, `${tableId}: expected ~440 u/s impact speed, got ${inSpeed.toFixed(1)}`);
    assert.ok(
      outSpeed <= 200,
      `${tableId}: dead flipper must absorb >55% of 440 u/s drop (<= 200 u/s out), got ${outSpeed.toFixed(1)} u/s`,
    );
    const loss = 1 - outSpeed / inSpeed;
    assert.ok(loss > 0.55, `${tableId}: expected >55% speed loss on dead-flipper catch, got ${(loss * 100).toFixed(1)}%`);
  }
});

test('aiming by contact point: base shot vs tip shot produce distinct angles and tip hits harder', () => {
  function shootFromT(tPos) {
    const game = createGame('atlas', 'classic', { seed: 15 });
    const b = game.world.balls[0];
    game.world.plungerBall = null;
    game.phase = 'playing';
    const fSpec = game.world.geo.flippers;
    game.world.flippers.left.a = fSpec.rest;

    const L = flipperLine('left', fSpec.rest, fSpec);
    const cx = L.p.x + (L.q.x - L.p.x) * tPos;
    const cy = L.p.y + (L.q.y - L.p.y) * tPos;
    // Place ball resting right on top of the lowered left flipper at fraction tPos
    const nx = Math.sin(fSpec.rest);
    const ny = -Math.cos(fSpec.rest);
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

  const baseShot = shootFromT(0.22);
  const tipShot = shootFromT(0.84);

  assert.ok(
    baseShot.speed >= 700 && baseShot.speed <= 1350,
    `Base shot speed should be ~900-1100 u/s, got ${baseShot.speed.toFixed(0)}`,
  );
  assert.ok(
    tipShot.speed >= 1550 && tipShot.speed <= 2200,
    `Tip shot speed should be ~1800-1950 u/s, got ${tipShot.speed.toFixed(0)}`,
  );
  assert.ok(
    tipShot.speed > baseShot.speed + 400,
    `Tip shot (${tipShot.speed.toFixed(0)}) should hit substantially harder than base shot (${baseShot.speed.toFixed(0)})`,
  );
  assert.ok(
    Math.abs(tipShot.angle - baseShot.angle) > 0.2,
    `Base angle (${baseShot.angle.toFixed(2)}) and tip angle (${tipShot.angle.toFixed(2)}) should differ clearly`,
  );
});

test('classic outlane drain: ball from (45, 700) and mirrored right outlane drains within 2 s', () => {
  for (const x0 of [45, mirrorX(45)]) {
    const game = createGame('lantern', 'classic', { seed: 5 });
    const b = game.world.balls[0];
    game.world.plungerBall = null;
    game.phase = 'playing';
    game.ballSaverLeft = 0;
    b.gate = true;
    b.x = x0;
    b.y = 700;
    b.vx = 0;
    b.vy = 0;

    let drainTime = null;
    let autoNudges = 0;
    const maxSteps = Math.round(2.0 / STEP);
    for (let i = 1; i <= maxSteps; i++) {
      game.frameEvents = [];
      const ev = stepFixed(game, {});
      if (ev.some((e) => e.kind === 'autoNudge')) autoNudges++;
      if (ev.some((e) => e.kind === 'drain')) {
        drainTime = i * STEP;
        break;
      }
    }
    assert.ok(
      drainTime !== null && drainTime < 2.0,
      `Outlane ball at x=${x0} must drain in classic within 2 s, got ${drainTime}`,
    );
    assert.equal(autoNudges, 0, 'Outlane drain must not need auto-nudge');
  }
});

test('cradle-to-crook: ball on raised still flipper rolls to crook and rests in < 0.4 s', () => {
  for (const side of ['left', 'right']) {
    const game = createGame('lantern', 'classic', { seed: 9 });
    const b = game.world.balls[0];
    game.world.plungerBall = null;
    game.phase = 'playing';
    b.gate = true;
    const fSpec = game.world.geo.flippers;
    game.world.flippers[side].a = fSpec.up;
    game.world.flippers[side].up = true;

    const L = flipperLine(side, fSpec.up, fSpec);
    const t0 = 0.55;
    const rr = L.r0 + (L.r1 - L.r0) * t0;
    const dir = side === 'left' ? 1 : -1;
    const nx = dir * Math.sin(fSpec.up);
    const ny = -Math.cos(fSpec.up);
    b.x = L.p.x + (L.q.x - L.p.x) * t0 + nx * (R + rr + 1);
    b.y = L.p.y + (L.q.y - L.p.y) * t0 + ny * (R + rr + 1);
    b.vx = 0;
    b.vy = 0;

    const inp = { left: side === 'left', right: side === 'right' };
    let settledAt = null;
    for (let i = 1; i <= Math.round(0.4 / STEP); i++) {
      game.frameEvents = [];
      stepFixed(game, inp);
      const c = closestOnSeg(b.x, b.y, L.p.x, L.p.y, L.q.x, L.q.y);
      const v = Math.hypot(b.vx, b.vy);
      if (settledAt === null && c.t <= 0.25 && v < 15 && i > 10) {
        settledAt = i * STEP;
      }
    }
    const cEnd = closestOnSeg(b.x, b.y, L.p.x, L.p.y, L.q.x, L.q.y);
    assert.ok(
      settledAt !== null && settledAt < 0.4,
      `${side}: expected ball to roll to crook and rest in < 0.4 s, settledAt=${settledAt}, end t=${cEnd.t.toFixed(2)} v=${Math.hypot(b.vx, b.vy).toFixed(1)}`,
    );
  }
});

test('soft tap: 2-step tap from cradle gives a soft pass < 600 u/s', () => {
  const game = createGame('lantern', 'classic', { seed: 13 });
  const b = game.world.balls[0];
  game.world.plungerBall = null;
  game.phase = 'playing';
  b.gate = true;
  game.world.flippers.left.a = game.world.geo.flippers.up;
  game.world.flippers.left.up = true;

  // Feed from inlane onto raised flipper to cradle in crook
  b.x = 92;
  b.y = 770;
  b.vx = 0;
  b.vy = 200;
  for (let i = 0; i < Math.round(1.0 / STEP); i++) {
    game.frameEvents = [];
    stepFixed(game, { left: true });
  }
  // Drop briefly then tap for 2 steps (8.3 ms)
  for (let i = 0; i < Math.round(0.06 / STEP); i++) {
    game.frameEvents = [];
    stepFixed(game, {});
  }
  let peakV = 0;
  for (let i = 0; i < 120; i++) {
    game.frameEvents = [];
    stepFixed(game, { left: i < 2 });
    peakV = Math.max(peakV, Math.hypot(b.vx, b.vy));
  }
  assert.ok(peakV > 80 && peakV < 600, `2-step soft tap peak speed must be < 600 u/s, got ${peakV.toFixed(0)}`);
});

test('shot direction range across flipper and timing is >= 90 degrees', () => {
  const angles = [];

  // 1. Cradle-drop timing sweep on left flipper (0..520 ms)
  const game0 = createGame('lantern', 'classic', { seed: 7 });
  const b0 = game0.world.balls[0];
  game0.world.plungerBall = null;
  game0.phase = 'playing';
  b0.gate = true;
  const fSpec0 = game0.world.geo.flippers;
  game0.world.flippers.left.a = fSpec0.up;
  game0.world.flippers.left.up = true;
  b0.x = 92;
  b0.y = 770;
  b0.vx = 0;
  b0.vy = 200;
  for (let i = 0; i < Math.round(1.0 / STEP); i++) {
    game0.frameEvents = [];
    stepFixed(game0, { left: true });
  }

  for (let d = 0; d <= 520; d += 10) {
    const g = createGame('lantern', 'classic', { seed: 7 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.world.flippers.left.a = g.world.geo.flippers.up;
    g.world.flippers.left.up = true;
    b.x = b0.x;
    b.y = b0.y;
    b.vx = 0;
    b.vy = 0;
    for (let i = 0; i < Math.round((d / 1000) / STEP); i++) {
      g.frameEvents = [];
      stepFixed(g, {});
    }
    let hit = false;
    for (let i = 0; i < 20; i++) {
      g.frameEvents = [];
      const ev = stepFixed(g, { left: true });
      if (ev.some((e) => e.kind === 'flipHit')) hit = true;
    }
    if (hit && b.vy < -100) angles.push((Math.atan2(b.vy, b.vx) * 180) / Math.PI);
  }

  // 2. Incoming falling balls across the left flipper (t = 0.25..0.90) with varied flip timing
  const Lrest = flipperLine('left', fSpec0.rest, fSpec0);
  for (const tPos of [0.25, 0.5, 0.75, 0.92]) {
    for (let flipDelay = 0; flipDelay <= 24; flipDelay += 4) {
      const g = createGame('lantern', 'classic', { seed: 7 });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      b.x = Lrest.p.x + (Lrest.q.x - Lrest.p.x) * tPos;
      b.y = Lrest.p.y - 36;
      b.vx = 0;
      b.vy = 320;
      let hit = false;
      for (let i = 0; i < 40; i++) {
        g.frameEvents = [];
        const ev = stepFixed(g, { left: i >= flipDelay && i < flipDelay + 24 });
        if (ev.some((e) => e.kind === 'flipHit')) hit = true;
      }
      if (hit && b.vy < -100) angles.push((Math.atan2(b.vy, b.vx) * 180) / Math.PI);
    }
  }

  assert.ok(angles.length >= 25, 'Should record many valid shots across flipper and timing');
  const range = Math.max(...angles) - Math.min(...angles);
  assert.ok(range >= 90, `Expected shot direction range >= 90 deg, got ${range.toFixed(1)} deg`);
});

test('inlane end leaves >= 4 u gap to pivot and rolls freely without wedging on flipper drop', () => {
  const g = createGame('lantern', 'classic', { seed: 7 });
  const inlane = g.world.geo.segs.find((s) => s.kind === 'inlane');
  assert.ok(inlane, 'Expected left inlane segment');
  const fSpec = g.world.geo.flippers;
  const piv = fSpec.pivots.left;
  const distToPivot = Math.hypot(inlane.b[0] - piv.x, inlane.b[1] - piv.y);
  const gap = distToPivot - inlane.t - FLIP_R0;
  assert.ok(gap >= 4, `Expected >= 4 u gap between inlane end and pivot, got ${gap.toFixed(2)}`);

  // Cradle from inlane on raised flipper, then drop and verify ball rolls out smoothly
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  g.world.flippers.left.a = fSpec.up;
  g.world.flippers.left.up = true;
  b.x = 92;
  b.y = 770;
  b.vx = 0;
  b.vy = 200;
  for (let i = 0; i < Math.round(1.0 / STEP); i++) {
    g.frameEvents = [];
    stepFixed(g, { left: true });
  }
  for (let i = 0; i < Math.round(0.40 / STEP); i++) {
    g.frameEvents = [];
    stepFixed(g, {});
  }
  const L = flipperLine('left', fSpec.rest, fSpec);
  const c = closestOnSeg(b.x, b.y, L.p.x, L.p.y, L.q.x, L.q.y);
  assert.ok(c.t > 0.40, `Expected ball to roll freely past t=0.40 within 400 ms of drop, got t=${c.t.toFixed(2)}`);
});

test('plunger pull bands hit top lanes 0/1/2, short tap lands in top lanes, and full pull orbits', () => {
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    function launchPull(pullFrac) {
      const g = createGame(tableId, 'classic', { seed: 3 });
      const steps = pullFrac === 0 ? 1 : Math.round((pullFrac * PULL_FULL) / STEP);
      for (let i = 0; i < steps; i++) {
        g.frameEvents = [];
        stepFixed(g, { pull: true });
      }
      let firstLane = null;
      let orbited = false;
      for (let i = 0; i < Math.round(3.0 / STEP); i++) {
        g.frameEvents = [];
        const ev = stepFixed(g, {});
        const b = g.world.balls[0];
        if (!b) break;
        const l = ev.find((e) => e.kind === 'lane');
        if (l && firstLane === null) {
          firstLane = l.index;
          break;
        }
        if (b.x < 105 && b.y < 274 && firstLane === null) {
          orbited = true;
          break;
        }
      }
      return { firstLane, orbited };
    }

    const tap = launchPull(0);
    assert.ok(tap.firstLane !== null, `${tableId}: short tap should land in top lanes, got ${JSON.stringify(tap)}`);

    const p3 = launchPull(0.3);
    const p5 = launchPull(0.5);
    const p7 = launchPull(0.7);
    const hitLanes = new Set([p3.firstLane, p5.firstLane, p7.firstLane]);
    assert.deepEqual(
      hitLanes,
      new Set([0, 1, 2]),
      `${tableId}: pulls 0.3/0.5/0.7 should cover lanes 0,1,2, got ${p3.firstLane}/${p5.firstLane}/${p7.firstLane}`,
    );

    const full = launchPull(1.0);
    assert.equal(full.orbited, true, `${tableId}: full pull should ride the arch into the left orbit`);
    assert.equal(full.firstLane, null, `${tableId}: full pull should clear the top lanes into orbit`);
  }
});

test('world.cool stays bounded across many balls without per-ball string key leaks', () => {
  const g = createGame('lantern', 'calm', { seed: 19 });
  for (let ballRun = 0; ballRun < 12; ballRun++) {
    // Launch and run 1.5 s of active play
    for (let i = 0; i < 60; i++) {
      g.frameEvents = [];
      stepFixed(g, { pull: true });
    }
    for (let i = 0; i < Math.round(1.5 / STEP); i++) {
      g.frameEvents = [];
      stepFixed(g, { left: i % 40 < 15, right: (i + 20) % 40 < 15 });
    }
    // Force drain to spawn a new ball id
    const b = g.world.balls[0];
    if (b) {
      b.layer = 0;
      b.scoopId = null;
      b.x = 254;
      b.y = 995;
      b.vy = 400;
      stepFixed(g, {});
      for (let i = 0; i < Math.round(1.1 / STEP); i++) {
        g.frameEvents = [];
        stepFixed(g, {});
      }
    }
  }
  const coolKeys = Object.keys(g.world.cool);
  assert.ok(coolKeys.length <= 2, `world.cool must remain bounded, got ${coolKeys.length} keys: ${coolKeys.join(',')}`);
});

test('touch nudge (B5): double-flip tap never nudges; two-finger upward swipe >= 40 px nudges', () => {
  const listeners = Object.create(null);
  const mockEl = {
    addEventListener(type, fn) {
      (listeners[type] ||= []).push(fn);
    },
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 800 }),
    setPointerCapture() {},
  };
  const emit = (type, ev) => {
    for (const fn of listeners[type] || []) fn(ev);
  };
  const origWin = globalThis.window;
  const origDoc = globalThis.document;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.document = { addEventListener() {}, removeEventListener() {}, hidden: false };
  try {
    let nudges = 0;
    const ctrl = createInput(mockEl, {
      isGameActive: () => true,
      isPlungerReady: () => false,
      onNudge: () => {
        nudges++;
      },
    });

    // 1. Rapid two-finger tap (double-flipping both flippers) -> 0 nudges
    for (let k = 0; k < 5; k++) {
      emit('pointerdown', { pointerId: 1, clientX: 80, clientY: 600 });
      emit('pointerdown', { pointerId: 2, clientX: 310, clientY: 600 });
      const inp = ctrl.readInput();
      assert.equal(inp.left, true);
      assert.equal(inp.right, true);
      emit('pointerup', { pointerId: 1, clientX: 80, clientY: 595 });
      emit('pointerup', { pointerId: 2, clientX: 310, clientY: 595 });
    }
    assert.equal(nudges, 0, 'Rapid double-flip taps must never trigger touch nudge');

    // 2. Two-finger upward swipe >= 40 px -> exactly 1 nudge
    emit('pointerdown', { pointerId: 10, clientX: 80, clientY: 600 });
    emit('pointerdown', { pointerId: 11, clientX: 310, clientY: 600 });
    emit('pointermove', { pointerId: 10, clientX: 80, clientY: 555 });
    emit('pointermove', { pointerId: 11, clientX: 310, clientY: 550 });
    emit('pointermove', { pointerId: 10, clientX: 80, clientY: 530 });
    emit('pointerup', { pointerId: 10, clientX: 80, clientY: 530 });
    emit('pointerup', { pointerId: 11, clientX: 310, clientY: 550 });
    assert.equal(nudges, 1, 'Two-finger upward swipe >= 40 px should trigger 1 nudge');

    ctrl.destroy();
  } finally {
    globalThis.window = origWin;
    globalThis.document = origDoc;
  }
});

test('post pass: tapping briefly from a cradle sends the ball across toward the other flipper', () => {
  const game = createGame('lantern', 'classic', { seed: 77 });
  const b = game.world.balls[0];
  game.world.plungerBall = null;
  game.phase = 'playing';
  const fSpec = game.world.geo.flippers;
  game.world.flippers.left.a = fSpec.up;
  game.world.flippers.left.up = true;
  b.gate = true;

  // First cradle the ball cleanly on the raised left flipper
  const L = flipperLine('left', fSpec.up, fSpec);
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

test('snappier flipper stroke (0.024-0.034 s across all tables, 0.026-0.030 s Lantern), tip shot <= 2150 u/s every table, and dead-catch rises with drop speed', () => {
  // 1. Measure full stroke duration and full tip shot across EVERY table
  for (const tid of TABLE_IDS) {
    const g = createGame(tid, 'classic', { seed: 1 });
    const fSpec = g.world.geo.flippers;
    let strokeSteps = 0;
    for (let i = 1; i <= 60; i++) {
      stepFixed(g, { left: true });
      if (g.world.flippers.left.a <= fSpec.up + 1e-6) {
        strokeSteps = i;
        break;
      }
    }
    const strokeSec = strokeSteps * STEP;
    assert.ok(
      strokeSec >= 0.024 && strokeSec <= 0.034,
      `${tid}: flipper stroke must be 0.024-0.034 s, got ${strokeSec.toFixed(4)} s`,
    );
    if (tid === 'lantern') {
      assert.ok(
        strokeSec >= 0.026 && strokeSec <= 0.030,
        `Lantern flipper stroke must be 0.026-0.030 s, got ${strokeSec.toFixed(4)} s`,
      );
    }

    for (const tPos of [0.65, 0.88]) {
      const gt = createGame(tid, 'classic', { seed: 15 });
      const bt = gt.world.balls[0];
      gt.world.plungerBall = null;
      gt.phase = 'playing';
      bt.gate = true;
      const Ltip = flipperLine('left', fSpec.rest, fSpec);
      const rr = Ltip.r0 + (Ltip.r1 - Ltip.r0) * tPos;
      bt.x = Ltip.p.x + (Ltip.q.x - Ltip.p.x) * tPos + Math.sin(fSpec.rest) * (R + rr + 0.5);
      bt.y = Ltip.p.y + (Ltip.q.y - Ltip.p.y) * tPos - Math.cos(fSpec.rest) * (R + rr + 0.5);
      bt.vx = 0;
      bt.vy = 20;
      for (let i = 0; i < 16; i++) stepFixed(gt, { left: true });
      const shotSpeed = Math.hypot(bt.vx, bt.vy);
      const cap = tid === 'atlas' && tPos === 0.88 ? 2100 : 2150;
      assert.ok(
        shotSpeed <= cap,
        `${tid}: shot at t=${tPos} must be <= ${cap} u/s, got ${shotSpeed.toFixed(0)}`,
      );
    }
  }

  // 2. Dead-flipper catch: 440 u/s drop exits around 120-185 u/s AND exit speed rises strictly with drop speed (250 / 440 / 700) on EVERY table
  for (const tid of TABLE_IDS) {
    const fSpec = createGame(tid, 'classic', { seed: 11 }).world.geo.flippers;
    const exitSpeeds = [250, 440, 700].map((vy0) => {
      const gd = createGame(tid, 'classic', { seed: 11 });
      const bd = gd.world.balls[0];
      gd.world.plungerBall = null;
      gd.phase = 'playing';
      bd.gate = true;
      gd.world.flippers.left.a = fSpec.rest;
      const L = flipperLine('left', fSpec.rest, fSpec);
      const t = 0.45;
      const rr = L.r0 + (L.r1 - L.r0) * t;
      bd.x = L.p.x + (L.q.x - L.p.x) * t;
      bd.y = L.p.y + (L.q.y - L.p.y) * t - (R + rr + 3);
      bd.vx = 0;
      bd.vy = vy0;
      let hitStep = -1;
      let vOut = 0;
      for (let i = 0; i < 40; i++) {
        const vb = Math.hypot(bd.vx, bd.vy);
        stepFixed(gd, {});
        const vn = Math.hypot(bd.vx, bd.vy);
        if (hitStep < 0 && vn < vb - 30) hitStep = i;
        if (hitStep >= 0 && i === hitStep + 5) {
          vOut = vn;
          break;
        }
      }
      assert.ok(hitStep >= 0, `${tid}: ball dropped at ${vy0} u/s must contact lowered flipper`);
      return vOut;
    });
    const [v250, v440, v700] = exitSpeeds;
    assert.ok(
      v440 >= 120 && v440 <= 185,
      `${tid}: 440 u/s dead-catch exit speed should be 120-185 u/s, got ${v440.toFixed(1)}`,
    );
    assert.ok(
      v250 < v440 && v440 < v700,
      `${tid}: dead-catch exit speed must rise with drop speed (250/440/700 -> ${v250.toFixed(1)} / ${v440.toFixed(1)} / ${v700.toFixed(1)})`,
    );
  }

  // 3. Ball rolling/dropped fast onto lowered flipper loses speed (live catch, does not gain speed)
  const gc = createGame('lantern', 'classic', { seed: 7 });
  const bc = gc.world.balls[0];
  gc.world.plungerBall = null;
  gc.phase = 'playing';
  bc.gate = true;
  bc.x = 100;
  bc.y = 790;
  bc.vx = 60;
  bc.vy = 500;
  let contactV = null;
  let laterV = null;
  let contactStep = -1;
  for (let i = 0; i < Math.round(1.0 / STEP); i++) {
    gc.frameEvents = [];
    stepFixed(gc, {});
    if (bc.onFlipper && contactStep < 0) {
      contactStep = i;
      contactV = Math.hypot(bc.vx, bc.vy);
    }
    if (contactStep >= 0 && i === contactStep + 24) {
      laterV = Math.hypot(bc.vx, bc.vy);
      break;
    }
  }
  assert.ok(contactV !== null && laterV !== null, 'Ball must contact lowered flipper');
  assert.ok(
    laterV < contactV,
    `Ball on lowered flipper must lose speed, not gain it (${contactV.toFixed(1)} -> ${laterV.toFixed(1)})`,
  );
});

test('plunger monotonicity, >= 0.15 skill lane bands with no dead spots, tap < 60 ms, and touch drag-back cancel', () => {
  // 1. launchSpeed strictly monotonic
  let prevV = launchSpeed(0.15);
  for (let p = 0.175; p <= 1.0001; p += 0.025) {
    const v = launchSpeed(p);
    assert.ok(v > prevV, `launchSpeed must be strictly increasing at p=${p.toFixed(3)}`);
    prevV = v;
  }

  // 2. Tap (< 60 ms) uses TAP_POWER; hold >= 60 ms uses max(pull, 0.15)
  {
    const gTap = createGame('lantern', 'classic', { seed: 3 });
    for (let i = 0; i < 6; i++) {
      gTap.frameEvents = [];
      stepFixed(gTap, { pull: true });
    }
    gTap.frameEvents = [];
    const evTap = stepFixed(gTap, {});
    const launchTap = evTap.find((e) => e.kind === 'launch');
    assert.equal(launchTap.power, TAP_POWER, 'Quick tap (< 60 ms) must launch with fixed TAP_POWER');

    const gHold = createGame('lantern', 'classic', { seed: 3 });
    for (let i = 0; i < 16; i++) {
      // 16 steps = 66.7 ms >= 60 ms, raw pull ~0.078 -> floor 0.15
      gHold.frameEvents = [];
      stepFixed(gHold, { pull: true });
    }
    gHold.frameEvents = [];
    const evHold = stepFixed(gHold, {});
    const launchHold = evHold.find((e) => e.kind === 'launch');
    assert.ok(
      launchHold.power >= 0.15 && launchHold.power < 0.2,
      `Hold >= 60 ms must use max(pull, 0.15), got ${launchHold.power}`,
    );
  }

  // 3. Skill lane bands >= 0.15 wide with no dead spots and monotonic order (2 -> 1 -> 0 -> orbit) on all 3 tables
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    const outcomes = [];
    for (let idx = 0; idx <= 34; idx++) {
      const p = 0.15 + idx * 0.025;
      const g = createGame(tableId, 'classic', { seed: 3 });
      for (let i = 0; i < 3; i++) {
        g.frameEvents = [];
        stepFixed(g, { pull: true, pullAmount: p });
      }
      let out = null;
      for (let i = 0; i < Math.round(3.0 / STEP); i++) {
        g.frameEvents = [];
        const ev = stepFixed(g, {});
        const b = g.world.balls[0];
        const l = ev.find((e) => e.kind === 'lane');
        if (l) {
          out = l.index; // 2, 1, 0
          break;
        }
        if (b && b.x < 105 && b.y < 274) {
          out = -1; // orbit (past lane 0)
          break;
        }
      }
      assert.notEqual(out, null, `${tableId}: dead spot at pull ${p.toFixed(3)}`);
      outcomes.push({ p, out });
    }

    // Verify monotonic non-increasing lane index (2 -> 1 -> 0 -> -1 orbit)
    for (let i = 1; i < outcomes.length; i++) {
      assert.ok(
        outcomes[i].out <= outcomes[i - 1].out,
        `${tableId}: non-monotonic plunger at p=${outcomes[i].p.toFixed(3)} (${outcomes[i - 1].out} -> ${outcomes[i].out})`,
      );
    }
    // Verify each skill lane (2, 1, 0) spans >= 0.15 of pull (at least 6 steps of 0.025 = 0.15)
    for (const lane of [2, 1, 0]) {
      const hits = outcomes.filter((o) => o.out === lane);
      const span = hits.length * 0.025;
      assert.ok(
        span >= 0.15,
        `${tableId}: lane ${lane} band must be >= 0.15 of pull, got ${span.toFixed(3)}`,
      );
    }
  }

  // 4. Touch drag down > 10 px then back to < 8 px cancels cleanly without launching
  const listeners = Object.create(null);
  const mockEl = {
    addEventListener(type, fn) {
      (listeners[type] ||= []).push(fn);
    },
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 800 }),
    setPointerCapture() {},
  };
  const emit = (type, ev) => {
    for (const fn of listeners[type] || []) fn(ev);
  };
  const origWin = globalThis.window;
  const origDoc = globalThis.document;
  globalThis.window = { addEventListener() {}, removeEventListener() {} };
  globalThis.document = { addEventListener() {}, removeEventListener() {}, hidden: false };
  try {
    let canceled = 0;
    const ctrl = createInput(mockEl, {
      isGameActive: () => true,
      isPlungerReady: () => true,
      onCancelPlunger: () => {
        canceled++;
      },
    });
    emit('pointerdown', { pointerId: 1, clientX: 300, clientY: 500 });
    emit('pointermove', { pointerId: 1, clientX: 300, clientY: 580 }); // pulled 80 px
    const pulled = ctrl.readInput();
    assert.ok(pulled.pull && pulled.pullAmount > 0.5, 'Should register dragged pull');
    emit('pointermove', { pointerId: 1, clientX: 300, clientY: 504 }); // dragged back to 4 px (< 8 px)
    emit('pointerup', { pointerId: 1, clientX: 300, clientY: 504 });
    assert.equal(canceled, 1, 'Dragging back to < 8 px and releasing must cancel plunger cleanly');
    ctrl.destroy();
  } finally {
    globalThis.window = origWin;
    globalThis.document = origDoc;
  }
});
