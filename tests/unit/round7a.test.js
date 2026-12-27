import test from 'node:test';
import assert from 'node:assert/strict';

import { STEP, R, XC, XL, LANE_X, FLIP_R1, createBall, flipperLine, stepPhysics } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { TABLE_IDS } from '../../web/js/tables/index.js';
import { R_SHRUNK, R_GROWN } from '../../web/js/tables/alice.js';
import { CENTRE_POST } from '../../web/js/tables/moby.js';
import {
  BANNER_PILL_STYLES,
  getBannerPillStyle,
  contrastRatio,
  pillOverlapsRamps,
  placeBannerPill,
} from '../../web/js/render.js';
import {
  BOT_MODELS,
  BOT_HOLD_STEPS,
  BOT_COOLDOWN_STEPS,
  getBotReach,
  createBot,
} from './bots.mjs';

test('R7a #1: shared bot models (early, length, late) read geo.flippers and differ only in horizontal trigger reach', () => {
  assert.deepEqual(BOT_MODELS, ['early', 'length', 'late']);
  assert.equal(BOT_HOLD_STEPS, 60);
  assert.equal(BOT_COOLDOWN_STEPS, 40);

  for (const tid of TABLE_IDS) {
    const fSpec = createGame(tid, 'classic', { seed: 1 }).world.geo.flippers;
    assert.equal(getBotReach('early', fSpec), 100);
    assert.equal(getBotReach('length', fSpec), fSpec.len + 10);
    assert.ok(
      Math.abs(getBotReach('late', fSpec) - (fSpec.len * Math.cos(fSpec.rest) + 10)) < 1e-9,
      `${tid}: late reach must equal len * cos(rest) + 10`,
    );
    assert.ok(
      getBotReach('late', fSpec) < getBotReach('length', fSpec),
      `${tid}: late bot must trigger later than length bot`,
    );
  }

  // On 80 Days (len=82, rest=0.49): late=82.3 u, length=92 u, early=100 u -> distinct flip thresholds
  const placeAtDx = (dx) => {
    const g = createGame('eighty', 'classic', { seed: 2 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    const p = g.world.geo.flippers.pivots.left;
    b.x = p.x + dx;
    b.y = p.y - 20;
    b.vx = 0;
    b.vy = 100;
    return g;
  };

  // At dx=96: only 'early' flips (96 < 100, > 92, > 82.3)
  assert.equal(!!createBot('early')(placeAtDx(96)).left, true);
  assert.equal(!!createBot('length')(placeAtDx(96)).left, false);
  assert.equal(!!createBot('late')(placeAtDx(96)).left, false);

  // At dx=88: 'early' and 'length' flip, 'late' waits (88 > 82.3)
  assert.equal(!!createBot('early')(placeAtDx(88)).left, true);
  assert.equal(!!createBot('length')(placeAtDx(88)).left, true);
  assert.equal(!!createBot('late')(placeAtDx(88)).left, false);

  // At dx=75: all three flip
  assert.equal(!!createBot('early')(placeAtDx(75)).left, true);
  assert.equal(!!createBot('length')(placeAtDx(75)).left, true);
  assert.equal(!!createBot('late')(placeAtDx(75)).left, true);
});

test('R7a #2a: ball-ball collisions weight impulse by mass proportional to r^3 (r=17 hitting resting r=10 and reverse)', () => {
  function runCollision(rA, rB) {
    const g = createGame('alice', 'classic', { seed: 71 });
    g.world.plungerBall = null;
    g.world.gravity = 0;
    g.phase = 'playing';
    // Open centre area well clear of all obstacles
    const a = createBall(210, 560, 420, 0, rA);
    const b = createBall(210 + rA + rB + 0.8, 560, 0, 0, rB);
    a.gate = true;
    b.gate = true;
    g.world.balls = [a, b];

    const mA = rA ** 3;
    const mB = rB ** 3;
    const pBefore = mA * a.vx + mB * b.vx;

    let collided = false;
    for (let i = 0; i < 6; i++) {
      const ev = stepPhysics(g.world, {}, g.rand);
      if (ev.some((e) => e.kind === 'clack')) {
        collided = true;
        break;
      }
    }
    assert.equal(collided, true, `Expected r=${rA} vs r=${rB} collision to occur`);
    const pAfter = mA * a.vx + mB * b.vx;
    return { aVx: a.vx, bVx: b.vx, pBefore, pAfter };
  }

  // Case 1: heavy grown ball (r=17) hits resting light shrunk ball (r=10)
  const heavyHitsLight = runCollision(R_GROWN, R_SHRUNK);
  assert.ok(
    heavyHitsLight.aVx > 220,
    `Heavy r=17 ball must keep ploughing forward after hitting resting r=10, got vx=${heavyHitsLight.aVx.toFixed(1)}`,
  );
  assert.ok(
    heavyHitsLight.bVx > 580,
    `Light r=10 ball must launch faster than incoming heavy r=17 ball (>580 u/s), got vx=${heavyHitsLight.bVx.toFixed(1)}`,
  );
  assert.ok(
    Math.abs(heavyHitsLight.pAfter - heavyHitsLight.pBefore) / heavyHitsLight.pBefore < 0.02,
    `r^3 momentum must be conserved when r=17 hits r=10 (before=${heavyHitsLight.pBefore.toFixed(0)}, after=${heavyHitsLight.pAfter.toFixed(0)})`,
  );

  // Case 2 (reverse): light shrunk ball (r=10) hits resting heavy grown ball (r=17)
  const lightHitsHeavy = runCollision(R_SHRUNK, R_GROWN);
  assert.ok(
    lightHitsHeavy.aVx < -180,
    `Light r=10 ball must rebound backward off resting heavy r=17 ball, got vx=${lightHitsHeavy.aVx.toFixed(1)}`,
  );
  assert.ok(
    lightHitsHeavy.bVx > 80 && lightHitsHeavy.bVx < 180,
    `Heavy r=17 ball must move forward only modestly when hit by r=10 (80..180 u/s), got vx=${lightHitsHeavy.bVx.toFixed(1)}`,
  );
  assert.ok(
    Math.abs(lightHitsHeavy.pAfter - lightHitsHeavy.pBefore) / lightHitsHeavy.pBefore < 0.02,
    `r^3 momentum must be conserved when r=10 hits r=17 (before=${lightHitsHeavy.pBefore.toFixed(0)}, after=${lightHitsHeavy.pAfter.toFixed(0)})`,
  );
});

test('R7a #2b: shot speed <= 2150 u/s across all four contact points (0.3, 0.5, 0.65, 0.88) on every table', () => {
  const CONTACT_POINTS = [0.3, 0.5, 0.65, 0.88];
  for (const tid of TABLE_IDS) {
    const fSpec = createGame(tid, 'classic', { seed: 1 }).world.geo.flippers;
    for (const tPos of CONTACT_POINTS) {
      const g = createGame(tid, 'classic', { seed: 15 });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      g.world.flippers.left.a = fSpec.rest;
      const L = flipperLine('left', fSpec.rest, fSpec);
      const rr = L.r0 + (L.r1 - L.r0) * tPos;
      b.x = L.p.x + (L.q.x - L.p.x) * tPos + Math.sin(fSpec.rest) * (R + rr + 0.5);
      b.y = L.p.y + (L.q.y - L.p.y) * tPos - Math.cos(fSpec.rest) * (R + rr + 0.5);
      b.vx = 0;
      b.vy = 20;
      for (let i = 0; i < 16; i++) stepFixed(g, { left: true });
      const speed = Math.hypot(b.vx, b.vy);
      assert.ok(
        speed > 600 && speed <= 2150,
        `${tid} at t=${tPos}: shot speed must be in (600, 2150] u/s, got ${speed.toFixed(1)} u/s`,
      );
    }
  }
});

test('R7a #2c: Moby finale centre post deflects straight-centre drops across drop speeds while leaving >= 30 u room to lowered tips', () => {
  const fSpec = createGame('moby', 'classic', { seed: 1 }).world.geo.flippers;
  const restTip = flipperLine('left', fSpec.rest, fSpec).q;
  const clear = Math.hypot(CENTRE_POST.x - restTip.x, CENTRE_POST.y - restTip.y) - CENTRE_POST.r - FLIP_R1;
  assert.ok(clear >= 30, `Moby finale post must leave >= 30 u clear room to lowered tips, got ${clear.toFixed(1)} u`);

  for (const vy of [150, 350, 550]) {
    const g = createGame('moby', 'classic', { seed: 642 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.missions.phase = 'finale';
    g.ballSaverLeft = 10;
    g.tableState.multiballSaverLeft = 10;
    g.world.hiddenCircles[CENTRE_POST.id] = false;
    b.x = XC;
    b.y = 820;
    b.vx = 0;
    b.vy = vy;

    let hitPost = false;
    let reboundedAboveTips = false;
    let reachedFlipper = false;
    for (let i = 0; i < Math.round(1.5 / STEP); i++) {
      g.frameEvents = [];
      const ev = stepFixed(g, {});
      if (ev.some((e) => e.kind === 'post')) hitPost = true;
      if (hitPost && b.y < restTip.y - 20) reboundedAboveTips = true;
      if (hitPost && b.onFlipper) {
        reachedFlipper = true;
        break;
      }
      if (ev.some((e) => e.kind === 'drain' || e.kind === 'ballSaved')) break;
    }
    assert.equal(hitPost, true, `Moby finale post must intercept straight-centre drop at vy=${vy}`);
    assert.equal(
      reboundedAboveTips,
      true,
      `Moby finale post must rebound straight-centre drop (vy=${vy}) cleanly above lowered flipper tips`,
    );
    assert.equal(
      reachedFlipper,
      true,
      `Moby finale post must deflect straight-centre drop (vy=${vy}) onto a flipper`,
    );
  }
});

test('R7a #3: opaque banner pill colours have WCAG contrast >= 4.5:1 on every table and placeBannerPill never overlaps any ramp', () => {
  const opaqueHex = /^#[0-9a-f]{6}$/i;
  for (const tid of TABLE_IDS) {
    assert.ok(BANNER_PILL_STYLES[tid], `Missing BANNER_PILL_STYLES entry for ${tid}`);
    const st = getBannerPillStyle(tid);
    assert.match(st.bg, opaqueHex, `${tid}: pill bg must be opaque #rrggbb hex, got ${st.bg}`);
    assert.match(st.text, opaqueHex, `${tid}: pill text must be opaque #rrggbb hex, got ${st.text}`);
    assert.match(st.border, opaqueHex, `${tid}: pill border must be opaque #rrggbb hex, got ${st.border}`);
    const ratio = contrastRatio(st.text, st.bg);
    assert.ok(
      ratio >= 4.5,
      `${tid}: pill text/bg contrast must be >= 4.5:1 (WCAG AA), got ${ratio.toFixed(2)}:1 (${st.text} on ${st.bg})`,
    );

    const ramps = createGame(tid, 'classic', { seed: 1 }).world.geo.ramps;
    // Test both compact score labels and wide mission banners dropped directly onto every ramp & mission banner spot
    const sampleCoords = [[XC, 340], [XC, 360], [XC, 440], [160, 420], [360, 420]];
    for (const r of ramps) {
      const mid = r.pts[Math.floor(r.pts.length / 2)];
      sampleCoords.push([r.pts[0][0], r.pts[0][1]], [mid[0], mid[1]]);
    }
    for (const [pillW, pillH] of [
      [140, 26],
      [240, 32],
      [310, 32],
    ]) {
      for (const [ex, ey] of sampleCoords) {
        const pos = placeBannerPill(ex, ey, pillW, pillH, ramps, 18);
        assert.ok(
          pos.x - pillW * 0.5 >= XL && pos.x + pillW * 0.5 <= LANE_X,
          `${tid}: banner (${pillW}x${pillH}) at (${pos.x}, ${pos.y}) must stay within [XL, LANE_X]`,
        );
        assert.equal(
          pillOverlapsRamps(pos.x, pos.y, pillW, pillH, ramps, 18),
          false,
          `${tid}: banner (${pillW}x${pillH}) from (${ex},${ey}) -> (${pos.x},${pos.y}) must not sit on top of any ramp`,
        );
      }
    }
  }
});
