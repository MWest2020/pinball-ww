import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STEP,
  VMAX,
  R,
  XL,
  WALL_T,
  LANE_X,
  XC,
  ARCH,
  createRng,
  mirrorX,
  isOutside,
  computeSubsteps,
  stepPhysics,
  flipperLine,
} from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { measureClassicRange } from './bots.mjs';
import { TABLE_IDS, TABLE_LIST } from '../../web/js/tables/index.js';
import {
  LITTLE_DOOR,
  R_SHRUNK,
  R_NORMAL,
  R_GROWN,
  RABBIT_HOP_PERIOD,
  CHESHIRE_PERIOD,
  CHESHIRE_DURATION,
  CARD_GUARD_IDS,
  WHITE_RABBIT_IDS,
} from '../../web/js/tables/alice.js';
import {
  TABLE_MISSIONS,
  FINALE_CLASSIC_DURATION,
  FINALE_CALM_JACKPOTS,
  createMissionState,
  handleMissionEvent,
  stepMissionTimers,
  getActiveGoalShots,
} from '../../web/js/missions.js';
import { STRINGS, t, formatFinaleSummary } from '../../web/js/i18n.js';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

/** Bot that reads per-table flipper pivots from geo.flippers.pivots (round 4a convention). */
function makeTableBot() {
  const st = { left: 0, right: 0, cool: { left: 0, right: 0 } };
  return (g) => {
    const inp = {};
    const pivots = g.world.geo.flippers.pivots;
    for (const side of ['left', 'right']) {
      if (st[side] > 0) {
        st[side]--;
        inp[side] = true;
        if (st[side] === 0) st.cool[side] = 40;
        continue;
      }
      if (st.cool[side] > 0) {
        st.cool[side]--;
        continue;
      }
      const p = pivots[side];
      for (const b of g.world.balls) {
        if (b.layer || b.scoopId) continue;
        const dx = side === 'left' ? b.x - p.x : p.x - b.x;
        if (dx > -5 && dx < 100 && b.y > p.y - 75 && b.y < p.y + 5 && b.vy > -30) {
          st[side] = 60;
          inp[side] = true;
          break;
        }
      }
    }
    if (g.tableState && g.tableState.telescopeActive && Math.floor(g.world.time * 4) % 3 === 0) {
      inp.right = true;
    }
    return inp;
  };
}

test('Alice is registered after Atlas with distinct geometry, lower third, and r=17 channel clearances', () => {
  assert.deepEqual(TABLE_IDS.slice(0, 4), ['lantern', 'tide', 'atlas', 'alice']);
  assert.ok(TABLE_LIST.length >= 4);
  assert.equal(TABLE_LIST[3].id, 'alice');
  assert.equal(TABLE_LIST[3].daylight, true);

  const lantern = createGame('lantern', 'classic', { seed: 1 }).world.geo;
  const tide = createGame('tide', 'classic', { seed: 1 }).world.geo;
  const atlas = createGame('atlas', 'classic', { seed: 1 }).world.geo;
  const alice = createGame('alice', 'classic', { seed: 1 }).world.geo;

  // Distinct lower third from all three existing tables
  assert.notEqual(alice.flippers.pivots.left.x, lantern.flippers.pivots.left.x);
  assert.notEqual(alice.flippers.pivots.left.x, atlas.flippers.pivots.left.x);
  assert.notEqual(alice.flippers.rest, tide.flippers.rest);
  assert.notEqual(alice.flippers.up, lantern.flippers.up);

  // Outlane channel & entry post pass a grown r=17 ball (diameter 34 u) with >= 2 u spare (>= 36 u)
  const post = alice.circles.find((c) => c.id === 'outpost-left');
  const guide = alice.segs.find((s) => s.kind === 'guide' && s.a[0] === post.x && s.a[1] === post.y);
  const chanW = post.x - guide.t - (XL + WALL_T);
  const postW = post.x - post.r - (XL + WALL_T);
  assert.ok(chanW >= 36, `Alice outlane channel must pass r=17 with >=2 u spare (>=36 u), got ${chanW.toFixed(1)} u`);
  assert.ok(postW >= 36, `Alice outlane post clearance must be >=36 u, got ${postW.toFixed(1)} u`);

  // Both mushroom ramps pass r=17 with >= 2 u spare (2 * (halfWidth - 5) >= 36)
  assert.equal(alice.ramps.length, 2);
  for (const r of alice.ramps) {
    const innerW = 2 * (r.halfWidth - 5);
    assert.ok(innerW >= 36, `Alice ${r.id} inner width must be >= 36 u, got ${innerW} u`);
  }

  // Hatter's Scoop is off-centre (left-centre, NOT at table centre XC=254)
  const hatter = alice.scoops.find((s) => s.id === 'hatterScoop');
  assert.ok(hatter && hatter.x < XC - 80, `Hatter's Scoop must be left-centre, got x=${hatter && hatter.x}`);

  // Skill shot plunger bands: monotonic 2 -> 1 -> 0 -> orbit with >= 0.15 band width per lane and 0 dead spots
  const outcomes = [];
  for (let idx = 0; idx <= 34; idx++) {
    const p = 0.15 + idx * 0.025;
    const g = createGame('alice', 'classic', { seed: 3 });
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
        out = l.index;
        break;
      }
      if (b && b.x < 105 && b.y < 274) {
        out = -1;
        break;
      }
    }
    assert.notEqual(out, null, `alice: plunger dead spot at pull ${p.toFixed(3)}`);
    outcomes.push({ p, out });
  }
  for (let i = 1; i < outcomes.length; i++) {
    assert.ok(
      outcomes[i].out <= outcomes[i - 1].out,
      `alice: non-monotonic plunger at p=${outcomes[i].p.toFixed(3)}`,
    );
  }
  for (const lane of [2, 1, 0]) {
    const span = outcomes.filter((o) => o.out === lane).length * 0.025;
    assert.ok(span >= 0.15, `alice: lane ${lane} band must be >= 0.15, got ${span.toFixed(3)}`);
  }
});

test('Little Door passes r=10 into the Garden and blocks r=14 and r=17 (scripted shots)', () => {
  for (const [radius, shouldEnter] of [
    [R_SHRUNK, true],
    [R_NORMAL, false],
    [R_GROWN, false],
  ]) {
    const g = createGame('alice', 'classic', { seed: 10 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.r = radius;
    b.targetR = radius;

    // Place ball 46 u directly in front of the Little Door and fire straight through along (ux, uy)
    b.x = LITTLE_DOOR.cx - LITTLE_DOOR.ux * 46;
    b.y = LITTLE_DOOR.cy - LITTLE_DOOR.uy * 46;
    b.vx = LITTLE_DOOR.ux * 950;
    b.vy = LITTLE_DOOR.uy * 950;

    const evs = runSteps(g, Math.round(0.9 / STEP));
    const enteredGarden = evs.some((e) => e.kind === 'garden');
    assert.equal(
      enteredGarden,
      shouldEnter,
      `Radius ${radius} ball: expected enteredGarden=${shouldEnter}, got ${enteredGarden}`,
    );
    assert.equal(g.tableState.gardenVisits, shouldEnter ? 1 : 0);
  }
});

test('no tunnelling at VMAX for r=10 and r=17, substeps <= 1/3 ball radius, and growth never pushes ball into a wall', () => {
  const rand = createRng(77);

  for (const rad of [R_SHRUNK, R_GROWN]) {
    const g = createGame('alice', 'classic', { seed: 50 + rad, rand });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.r = rad;
    b.targetR = rad;

    // Verify substep invariant: max movement per substep <= 1/3 of THAT ball's radius
    b.vx = VMAX;
    b.vy = 0;
    const n = computeSubsteps(g.world.balls, g.world.flippers, STEP);
    const maxMovePerSubstep = (VMAX * STEP) / n;
    assert.ok(
      maxMovePerSubstep <= rad / 3,
      `r=${rad}: maxMovePerSubstep (${maxMovePerSubstep.toFixed(3)}) must be <= r/3 (${(rad / 3).toFixed(3)})`,
    );

    const fSpec = g.world.geo.flippers;
    for (let trial = 0; trial < 80; trial++) {
      b.layer = 0;
      b.rampId = null;
      b.scoopId = null;
      b.gate = true;
      b.r = rad;
      b.targetR = rad;
      b.x = 110 + rand() * 280;
      b.y = 260 + rand() * 520;
      const ang = rand() * Math.PI * 2;
      b.vx = Math.cos(ang) * VMAX;
      b.vy = Math.sin(ang) * VMAX;

      if (trial % 4 === 0) {
        const side = trial % 8 === 0 ? 'left' : 'right';
        const L = flipperLine(side, fSpec.rest, fSpec);
        b.x = L.p.x + (L.q.x - L.p.x) * 0.5;
        b.y = L.p.y - 52;
        b.vx = 0;
        b.vy = VMAX;
      }

      for (let s = 0; s < 48; s++) {
        const flipNow = trial % 2 === 0 && s >= 2 && s <= 18;
        const ev = stepPhysics(g.world, { left: flipNow, right: flipNow, pull: false }, rand);
        if (ev.some((e) => e.kind === 'drain')) break;
        if (b.layer === 0) {
          assert.equal(
            isOutside(b),
            false,
            `r=${rad} ball escaped bounds on trial ${trial} step ${s}: (${b.x}, ${b.y})`,
          );
        }
      }
    }
    assert.equal(g.world.resets, 0, `r=${rad}: expected 0 out-of-bounds resets`);
  }

  // Growth safety test: growing an r=10 ball right next to the left wall AND inside the narrow Little Door
  // must NEVER push the ball outside bounds or through a wall!
  {
    const g = createGame('alice', 'classic', { seed: 88 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    // 1. Resting against left outer wall -> grows smoothly to 17 while staying strictly inside wall
    b.r = R_SHRUNK;
    b.targetR = R_GROWN;
    b.rSpeed = 20;
    b.x = XL + WALL_T + R_SHRUNK + 0.1;
    b.y = 500;
    b.vx = 0;
    b.vy = 0;
    runSteps(g, Math.round(0.6 / STEP));
    assert.equal(isOutside(b), false, 'Growing against left wall must not push ball outside');
    assert.ok(b.r >= R_GROWN - 0.1, `Ball against single wall should finish growing to 17, got ${b.r.toFixed(2)}`);
    assert.ok(b.x - b.r >= XL + WALL_T - 0.5, 'Grown ball must remain cleanly inside left wall');

    // 2. Pinched directly between the two Little Door posts (24 u gap) -> growth MUST pause rather than clip!
    b.r = R_SHRUNK;
    b.targetR = R_GROWN;
    b.rSpeed = 20;
    b.x = LITTLE_DOOR.cx;
    b.y = LITTLE_DOOR.cy;
    b.vx = 0;
    b.vy = 0;
    for (let i = 0; i < 60; i++) {
      stepPhysics(g.world, {}, createRng(1));
      assert.equal(isOutside(b), false);
      // While centered in the 24 u door gap, ball radius must never exceed 12.1 u
      if (Math.hypot(b.x - LITTLE_DOOR.cx, b.y - LITTLE_DOOR.cy) < 4) {
        assert.ok(b.r <= 12.2, `Pinched ball inside 24 u door must not grow past 12 u, got ${b.r.toFixed(2)}`);
      }
    }
  }
});

test('Alice reachability from cradle: both mushroom ramps, orbit, rabbit hole, Hatter scoop, and Little Door each >= 3 distinct 20 ms windows', (tCtx) => {
  const fSpec = createGame('alice', 'classic', { seed: 7 }).world.geo.flippers;
  const best = {
    mushroomShrink: 0,
    mushroomGrow: 0,
    orbit: 0,
    rabbitHole: 0,
    hatterScoop: 0,
    littleDoor: 0,
  };

  function sweepTable(ballRadius) {
    const res = {
      mushroomShrink: 0,
      mushroomGrow: 0,
      orbit: 0,
      rabbitHole: 0,
      hatterScoop: 0,
      littleDoor: 0,
    };
    for (const side of ['left', 'right']) {
      // Feed ball honestly from inlane onto raised flipper to settle in crook
      const g0 = createGame('alice', 'classic', { seed: 7 });
      const b0 = g0.world.balls[0];
      g0.world.plungerBall = null;
      g0.phase = 'playing';
      b0.gate = true;
      b0.r = ballRadius;
      b0.targetR = ballRadius;
      g0.world.flippers[side].a = fSpec.up;
      g0.world.flippers[side].up = true;
      b0.x = side === 'left' ? 96 : mirrorX(96);
      b0.y = 770;
      b0.vx = 0;
      b0.vy = 200;
      runSteps(g0, Math.round(1.0 / STEP), { [side]: true });
      const sx = b0.x;
      const sy = b0.y;

      const wins = {
        mushroomShrink: new Set(),
        mushroomGrow: new Set(),
        orbit: new Set(),
        rabbitHole: new Set(),
        hatterScoop: new Set(),
        littleDoor: new Set(),
      };
      for (let d = 0; d <= 520; d += 5) {
        const g = createGame('alice', 'classic', { seed: 7 });
        const b = g.world.balls[0];
        g.world.plungerBall = null;
        g.phase = 'playing';
        b.gate = true;
        b.r = ballRadius;
        b.targetR = ballRadius;
        if (ballRadius === R_SHRUNK) {
          g.tableState.sizeMode = 'shrunk';
          g.tableState.sizeTimer = 20;
        }
        g.world.flippers[side].a = fSpec.up;
        g.world.flippers[side].up = true;
        b.x = sx;
        b.y = sy;
        b.vx = 0;
        b.vy = 0;

        runSteps(g, Math.round((d / 1000) / STEP), {});
        const bucket = Math.floor(d / 20);
        for (let i = 0; i < Math.round(2.4 / STEP); i++) {
          g.frameEvents = [];
          const ev = stepFixed(g, { [side]: i < 36 });
          for (const e of ev) {
            if (e.kind === 'ramp' && e.id === 'mushroomShrink') wins.mushroomShrink.add(bucket);
            if (e.kind === 'ramp' && e.id === 'mushroomGrow') wins.mushroomGrow.add(bucket);
            if (e.kind === 'orbit') wins.orbit.add(bucket);
            if (e.kind === 'scoop' && e.id === 'rabbitHole') wins.rabbitHole.add(bucket);
            if (e.kind === 'scoop' && e.id === 'hatterScoop') wins.hatterScoop.add(bucket);
            if (e.kind === 'garden') wins.littleDoor.add(bucket);
          }
          if (ev.some((e) => e.kind === 'drain')) break;
        }
      }
      for (const k of Object.keys(res)) {
        res[k] = Math.max(res[k], wins[k].size);
      }
    }
    return res;
  }

  const normalRes = sweepTable(R_NORMAL);
  const shrunkRes = sweepTable(R_SHRUNK);
  best.mushroomShrink = normalRes.mushroomShrink;
  best.mushroomGrow = normalRes.mushroomGrow;
  best.orbit = normalRes.orbit;
  best.rabbitHole = normalRes.rabbitHole;
  best.hatterScoop = normalRes.hatterScoop;
  best.littleDoor = shrunkRes.littleDoor;

  tCtx.diagnostic(`Alice cradle 20ms windows: ${JSON.stringify(best)}`);

  assert.ok(best.mushroomShrink >= 3, `mushroomShrink windows must be >= 3, got ${best.mushroomShrink}`);
  assert.ok(best.mushroomGrow >= 3, `mushroomGrow windows must be >= 3, got ${best.mushroomGrow}`);
  assert.ok(best.orbit >= 3, `orbit windows must be >= 3, got ${best.orbit}`);
  assert.ok(best.rabbitHole >= 3, `rabbitHole windows must be >= 3, got ${best.rabbitHole}`);
  assert.ok(best.hatterScoop >= 3, `hatterScoop windows must be >= 3, got ${best.hatterScoop}`);
  assert.ok(best.littleDoor >= 3, `littleDoor (r=10) windows must be >= 3, got ${best.littleDoor}`);
});

test('no stuck grown ball across >= 20 seeds of bot play (no autoNudge events and no ball still > 2.4 s)', () => {
  const SEEDS = 20;
  for (let s = 1; s <= SEEDS; s++) {
    const g = createGame('alice', 'calm', { seed: 300 + s });
    const bot = makeTableBot();
    const r = createRng(s * 29);
    const stillTime = Object.create(null);
    let maxStill = 0;
    let autoNudges = 0;

    // Run 35 s per seed with the ball kept grown (r=17) the entire time!
    const steps = Math.round(35 / STEP);
    for (let i = 0; i < steps; i++) {
      if (g.phase === 'playing') {
        g.tableState.sizeMode = 'grown';
        g.tableState.sizeTimer = 20;
        for (const b of g.world.balls) {
          if (b !== g.world.plungerBall) {
            b.r = R_GROWN;
            b.targetR = R_GROWN;
            b.kickScale = 0.85;
          }
        }
      }
      const inp = bot(g);
      if (g.phase === 'ready') {
        inp.pull = i % 160 < 55;
        inp.pullAmount = 0.2 + r() * 0.7;
      }
      g.frameEvents = [];
      const ev = stepFixed(g, inp);
      for (const e of ev) {
        if (e.kind === 'autoNudge') autoNudges++;
      }

      for (const b of g.world.balls) {
        if (b === g.world.plungerBall || b.scoopId || b.onFlipper || b.x > LANE_X - 6) {
          stillTime[b.id] = 0;
          continue;
        }
        const spd = Math.hypot(b.vx, b.vy);
        if (spd < 25) {
          stillTime[b.id] = (stillTime[b.id] || 0) + STEP;
          if (stillTime[b.id] > maxStill) maxStill = stillTime[b.id];
        } else {
          stillTime[b.id] = 0;
        }
      }
    }
    assert.equal(autoNudges, 0, `Seed ${300 + s}: grown r=17 ball triggered ${autoNudges} autoNudge event(s)`);
    assert.ok(maxStill <= 2.4, `Seed ${300 + s}: grown r=17 ball was still for ${maxStill.toFixed(2)} s (> 2.4 s)`);
    assert.equal(g.world.resets, 0, `Seed ${300 + s}: grown ball caused ${g.world.resets} out-of-bounds resets`);
  }
});

test('Alice mechanics: mushroom shrink/grow, Rabbit-Hole 3-lock multiball, Tarts Jackpot (+50%) & Super Jackpot, Card Guards, Cheshire Grin', () => {
  const g = createGame('alice', 'classic', { seed: 42 });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;

  // 1. White Rabbit hops every ~6 s of real play (hold ball cradled on raised flipper so play stays active)
  const fSpec = g.world.geo.flippers;
  g.world.flippers.left.a = fSpec.up;
  g.world.flippers.left.up = true;
  b.x = fSpec.pivots.left.x + 28;
  b.y = fSpec.pivots.left.y - 45;
  b.vx = 0;
  b.vy = 0;
  const pos0 = g.tableState.rabbitPos;
  runSteps(g, Math.round((RABBIT_HOP_PERIOD + 0.15) / STEP), { left: true });
  assert.equal(g.tableState.rabbitPos, (pos0 + 1) % WHITE_RABBIT_IDS.length, 'White Rabbit should hop every ~6 s');

  // 2. Mushroom left shrinks ball to r=10 (kickScale=1.15); right grows to r=17 (kickScale=0.85, x2 scoring)
  const shrinkRamp = g.world.geo.rampsById.mushroomShrink;
  b.x = shrinkRamp.pts[0][0];
  b.y = shrinkRamp.pts[0][1] + 16;
  b.vx = 0;
  b.vy = -780;
  runSteps(g, Math.round(1.6 / STEP));
  assert.equal(g.tableState.sizeMode, 'shrunk');
  assert.ok(Math.abs(b.r - R_SHRUNK) < 0.2, `Expected ball shrunk to 10, got ${b.r}`);
  assert.equal(b.kickScale, 1.15);

  const growRamp = g.world.geo.rampsById.mushroomGrow;
  b.layer = 0;
  b.x = growRamp.pts[0][0];
  b.y = growRamp.pts[0][1] + 16;
  b.vx = 0;
  b.vy = -780;
  runSteps(g, Math.round(1.6 / STEP));
  assert.equal(g.tableState.sizeMode, 'grown');
  assert.ok(Math.abs(b.r - R_GROWN) < 0.2, `Expected ball grown to 17, got ${b.r}`);
  assert.equal(b.kickScale, 0.85);

  // Verify grown x2 scoring on bumper hit
  const scoreBeforeBumper = g.score;
  g.tableEntry.onEvent(g, { kind: 'bumper', index: 0, ballId: b.id }, (p) => g.addScore(p), () => {});
  assert.equal(g.score - scoreBeforeBumper, 108, 'Grown ball bumper hit should score 2x (108)');

  // 3. 3 locks (White Rabbit -> Rabbit Hole x3) start 3-ball Rabbit-Hole multiball & reset radius to 14
  const hole = g.world.geo.scoops.find((s) => s.id === 'rabbitHole');
  for (let lock = 1; lock <= 3; lock++) {
    const activeId = WHITE_RABBIT_IDS[g.tableState.rabbitPos];
    g.tableEntry.onEvent(g, { kind: 'target', id: activeId, bank: 'whiteRabbit', x: 40, y: 380, ballId: b.id }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.lockLit, true, `Lock ${lock}: White Rabbit should light Rabbit Hole`);
    b.scoopId = null;
    b.scoopCool = 0;
    delete g.world.scoopBusy.rabbitHole;
    b.x = hole.x;
    b.y = hole.y;
    b.vx = 0;
    b.vy = 0;
    runSteps(g, 5);
    assert.equal(b.r, R_NORMAL, `Ball radius must reset to 14 on lock ${lock}`);
  }
  assert.equal(g.tableState.multiball, true, '3rd lock must start Down the Rabbit Hole multiball');
  assert.ok(g.tableState.multiballSaverLeft >= 9.5, 'Multiball must have ~10 s ball saver');
  runSteps(g, Math.round(1.5 / STEP));
  assert.equal(g.world.balls.length, 3, 'Multiball must have 3 balls in play');

  // 4. Jackpot ("The Tarts") on mushroom ramps raises next jackpot +50%; after 2 jackpots Rabbit Hole holds Super Jackpot
  const s0 = g.score;
  g.tableEntry.onEvent(g, { kind: 'ramp', id: 'mushroomShrink', x: 200, y: 300, ballId: b.id }, (p) => g.addScore(p), () => {});
  assert.equal(g.score - s0, 900, '1st Tarts Jackpot should score 900');
  assert.equal(g.tableState.jackpotValue, 1350, 'Next jackpot should rise +50% to 1350');
  assert.equal(g.tableState.superJackpotLit, false);

  const s1 = g.score;
  g.tableEntry.onEvent(g, { kind: 'ramp', id: 'mushroomGrow', x: 300, y: 300, ballId: b.id }, (p) => g.addScore(p), () => {});
  assert.equal(g.score - s1, 1350, '2nd Tarts Jackpot should score 1350');
  assert.equal(g.tableState.jackpotValue, 2025, 'Next jackpot should rise +50% to 2025');
  assert.equal(g.tableState.superJackpotLit, true, '2 jackpots must light Super Jackpot at Rabbit Hole');

  const s2 = g.score;
  g.tableEntry.onEvent(g, { kind: 'scoop', id: 'rabbitHole', x: hole.x, y: hole.y, ballId: b.id }, (p) => g.addScore(p), () => {});
  assert.equal(g.tableState.superJackpotsScored, 1, 'Rabbit Hole should collect Super Jackpot');
  assert.ok(g.score >= s2 + 4050, `Super Jackpot should award >= 4050, got ${g.score - s2}`);

  // 5. Card Guards: 5 drop targets paint 5 roses red & light earned outlane save (1 use)
  const g2 = createGame('alice', 'classic', { seed: 43 });
  const b2 = g2.world.balls[0];
  g2.world.plungerBall = null;
  g2.phase = 'playing';
  b2.gate = true;
  for (const id of CARD_GUARD_IDS) {
    g2.world.dropTargets[id] = true;
    g2.tableEntry.onEvent(g2, { kind: 'dropTarget', id, bank: 'cardGuards', ballId: b2.id }, (p) => g2.addScore(p), () => {});
  }
  assert.equal(g2.tableState.cardSaveLit, true, 'Completing 5 Card Guards should light earned outlane save');
  assert.ok(CARD_GUARD_IDS.every((id) => g2.tableState.rosesPainted[id]), 'All 5 roses should be painted red');

  // 6. Cheshire Grin appears for ~4 s every ~15 s and spots 1 mission step when hit
  const g3 = createGame('alice', 'calm', { seed: 44 });
  const b3 = g3.world.balls[0];
  const f3 = g3.world.geo.flippers;
  g3.world.plungerBall = null;
  g3.phase = 'playing';
  b3.gate = true;
  g3.world.flippers.left.a = f3.up;
  g3.world.flippers.left.up = true;
  b3.x = f3.pivots.left.x + 28;
  b3.y = f3.pivots.left.y - 45;
  b3.vx = 0;
  b3.vy = 0;
  // Advance until Cheshire Grin is visible
  let appeared = false;
  for (let i = 0; i < Math.round((CHESHIRE_PERIOD + 2) / STEP); i++) {
    stepFixed(g3, { left: true });
    if (g3.tableState.cheshireTimer > 0) {
      appeared = true;
      break;
    }
  }
  assert.equal(appeared, true, 'Cheshire Grin should fade in during real play');
  assert.ok(g3.tableState.cheshireTimer <= CHESHIRE_DURATION);
  const progBefore = g3.missions.progress;
  g3.tableEntry.onEvent(g3, { kind: 'rollover', id: 'cheshire', x: 244, y: 238, ballId: b3.id }, (p) => g3.addScore(p), () => {});
  assert.equal(g3.tableState.cheshireHits, 1);
  assert.equal(g3.missions.progress, progBefore + 1, 'Cheshire Grin hit must spot 1 mission step');
});

test('Alice missions advance in exact story order (5 ranks -> The Trial finale -> riverbank summary) and strings exist in nl and en', () => {
  const def = TABLE_MISSIONS.alice;
  const ms = createMissionState('alice', 'classic');

  // Check all nl & en strings and phone mission strip length
  const keys = [
    def.storyKey,
    def.modeStartGoalKey,
    def.finaleStartGoalKey,
    def.finale.titleKey,
    def.finale.goalKey,
    def.finale.summaryKey,
    def.finale.summaryKeyOne,
    ...def.ranks.flatMap((r) => [r.titleKey, r.goalKey]),
  ];
  for (const k of keys) {
    assert.ok(STRINGS.en[k] && STRINGS.en[k].length > 0, `Missing en key ${k}`);
    assert.ok(STRINGS.nl[k] && STRINGS.nl[k].length > 0, `Missing nl key ${k}`);
  }
  for (const r of def.ranks) {
    for (const lang of ['en', 'nl']) {
      const goal = t(lang, r.goalKey);
      assert.ok(goal.includes(' '), `${lang} ${r.goalKey} must be a readable instruction`);
      assert.ok(goal.length <= 36, `${lang} ${r.goalKey} too long (${goal.length}): "${goal}"`);
    }
  }

  // Rank 1: Down the Rabbit Hole (White Rabbit -> Rabbit Hole; wrong order must not advance)
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'rabbitHole' }), null, 'Rank 1 requires White Rabbit first');
  assert.equal(handleMissionEvent(ms, { kind: 'target', bank: 'whiteRabbit' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'rabbitHole' }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'hatterScoop' }).rank, 2);

  // Rank 2: Drink Me (shrink left -> Little Door within 20 s; timeout resets)
  assert.equal(handleMissionEvent(ms, { kind: 'ramp', id: 'mushroomShrink' }).type, 'missionProgress');
  stepMissionTimers(ms, 21, true);
  assert.equal(ms.progress, 0, 'Rank 2 Drink Me combo must reset after 20 s');
  handleMissionEvent(ms, { kind: 'ramp', id: 'mushroomShrink' });
  stepMissionTimers(ms, 5, true);
  assert.equal(handleMissionEvent(ms, { kind: 'garden' }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'hatterScoop' }).rank, 3);

  // Rank 3: The Caucus-Race (2 orbits within 12 s)
  handleMissionEvent(ms, { kind: 'orbit', side: 'left' });
  stepMissionTimers(ms, 13, true);
  assert.equal(ms.progress, 0, 'Rank 3 Caucus-Race combo must reset after 12 s');
  handleMissionEvent(ms, { kind: 'orbit', side: 'left' });
  stepMissionTimers(ms, 4, true);
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'right' }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'hatterScoop' }).rank, 4);

  // Rank 4: The Mad Tea-Party (moving seat round the table: shrink -> orbit -> grow -> hatterScoop)
  assert.deepEqual(getActiveGoalShots(ms), ['mushroomShrink']);
  assert.equal(handleMissionEvent(ms, { kind: 'orbit' }), null, 'Unlit seat must not count');
  handleMissionEvent(ms, { kind: 'ramp', id: 'mushroomShrink' });
  assert.deepEqual(getActiveGoalShots(ms), ['orbits']);
  handleMissionEvent(ms, { kind: 'orbit' });
  assert.deepEqual(getActiveGoalShots(ms), ['mushroomGrow']);
  handleMissionEvent(ms, { kind: 'ramp', id: 'mushroomGrow' });
  assert.deepEqual(getActiveGoalShots(ms), ['scoop']);
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'hatterScoop' }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'hatterScoop' }).rank, 5);

  // Rank 5: The Queen's Croquet (drop all 5 card guards -> 2 orbits through arches)
  assert.equal(handleMissionEvent(ms, { kind: 'orbit' }), null, 'Rank 5 requires 5 card guards first');
  handleMissionEvent(ms, { kind: 'cardBankComplete' });
  handleMissionEvent(ms, { kind: 'orbit' });
  assert.equal(handleMissionEvent(ms, { kind: 'orbit' }).type, 'missionComplete');

  // Finale: The Trial (40 s classic mode, 2-ball, riverbank summary)
  const startFin = handleMissionEvent(ms, { kind: 'scoop', id: 'hatterScoop' });
  assert.equal(startFin.type, 'finaleStart');
  assert.equal(ms.phase, 'finale');
  assert.ok(ms.timer >= 30 && ms.timer <= 45, `Trial finale duration must be 30-45 s, got ${ms.timer}`);
  const jp = handleMissionEvent(ms, { kind: 'ramp', id: 'mushroomGrow' });
  assert.equal(jp.type, 'finaleJackpot');
  const endFin = stepMissionTimers(ms, FINALE_CLASSIC_DURATION + 1, true);
  assert.equal(endFin.type, 'finaleEnd');
  assert.equal(ms.cycle, 2);

  // Verify riverbank summary text in both en and nl
  const sumEn = formatFinaleSummary('en', 2, 8750, {
    summaryKey: def.finale.summaryKey,
    summaryKeyOne: def.finale.summaryKeyOne,
  });
  const sumNl = formatFinaleSummary('nl', 2, 8750, {
    summaryKey: def.finale.summaryKey,
    summaryKeyOne: def.finale.summaryKeyOne,
  });
  assert.ok(sumEn.includes('riverbank'), `Expected riverbank summary in en, got "${sumEn}"`);
  assert.ok(sumNl.includes('rivieroever'), `Expected rivieroever summary in nl, got "${sumNl}"`);
});

test('Alice balance: classic outlane 42-53%, median ball life 45-90 s, save armed <= 25%, ranks >= 3, finales >= 0.2/game (40 seeds whole games), calm finale reachable, calm score within +-20% of other tables', (tCtx) => {
  // 1. Classic 40-seed whole-game balance (seeds 101..140, cap 1500 s)
  const CLASSIC_SEEDS = 40;
  const CLASSIC_SEED_START = 101;
  const MAX_GAME_SEC = 1500;
  let tableOutlane = 0;
  let tableDrains = 0;
  let armedSteps = 0;
  let playSteps = 0;
  let classicFinales = 0;
  const lives = [];
  const ranksDone = [];

  for (let s = CLASSIC_SEED_START; s < CLASSIC_SEED_START + CLASSIC_SEEDS; s++) {
    const g = createGame('alice', 'classic', { seed: s });
    const bot = makeTableBot();
    const r = createRng(s * 13);
    const ox = g.world.geo.circles.find((c) => c.id === 'outpost-left').x;
    let zone = 'centre';
    let t0 = 0;
    let ranksCompleted = 0;
    const prevY = Object.create(null);

    for (let i = 0; i < Math.round(MAX_GAME_SEC / STEP); i++) {
      const inp = bot(g);
      if (g.phase === 'ready') {
        inp.pull = i % 200 < 60;
        inp.pullAmount = r() * 0.7;
      }
      g.frameEvents = [];
      const ev = stepFixed(g, inp);
      if (g.phase === 'playing') {
        playSteps++;
        if (g.world.outlaneSaveLeft || g.world.outlaneSaveRight) armedSteps++;
      }
      for (const b of g.world.balls) {
        const py = prevY[b.id] ?? b.y;
        if (py < 800 && b.y >= 800 && b.layer === 0) {
          zone =
            b.x < ox + 2 || (b.x > mirrorX(ox) - 2 && b.x < LANE_X)
              ? 'outlane'
              : 'centre';
        }
        prevY[b.id] = b.y;
      }
      for (const e of ev) {
        if (e.kind === 'missionComplete') ranksCompleted++;
        if (e.kind === 'drain' && e.calm === false) {
          tableDrains++;
          if (zone === 'outlane') tableOutlane++;
          lives.push(i * STEP - t0);
          t0 = i * STEP;
        }
        if (e.kind === 'ballReady') t0 = i * STEP;
        if (e.kind === 'finaleStart') classicFinales++;
      }
      if (g.phase === 'gameover') break;
    }
    ranksDone.push(ranksCompleted);
  }
  lives.sort((a, b) => a - b);
  ranksDone.sort((a, b) => a - b);
  const medianLife = lives[lives.length >> 1];
  const outlaneRatio = tableDrains > 0 ? tableOutlane / tableDrains : 0;
  const armedRatio = playSteps > 0 ? armedSteps / playSteps : 0;
  const medRanks = ranksDone[ranksDone.length >> 1];
  const finalesPerGame = classicFinales / CLASSIC_SEEDS;
  tCtx.diagnostic(
    `classic alice (seeds ${CLASSIC_SEED_START}..${CLASSIC_SEED_START + CLASSIC_SEEDS - 1}): drains=${tableDrains} outlane=${(outlaneRatio * 100).toFixed(1)}% lifeMed=${medianLife.toFixed(1)}s armed=${(armedRatio * 100).toFixed(1)}% ranksMed=${medRanks} fin/g=${finalesPerGame.toFixed(2)}`,
  );

  // 2. Calm bot play: Alice finale reachability (10 seeds x 10 min) + calm score/min vs Lantern/Tide/Atlas (6 seeds x 6 min)
  const aliceFinales = [];
  let aliceScoreMinSum = 0;
  const ALICE_CALM_SEEDS = 10;
  const ALICE_CALM_MINS = 10;
  for (let s = 201; s < 201 + ALICE_CALM_SEEDS; s++) {
    const g = createGame('alice', 'calm', { seed: s });
    const bot = makeTableBot();
    const r = createRng(s * 17);
    let finStarts = 0;
    const steps = Math.round((ALICE_CALM_MINS * 60) / STEP);
    for (let i = 0; i < steps; i++) {
      const inp = bot(g);
      if (g.phase === 'ready') {
        inp.pull = i % 200 < 60;
        inp.pullAmount = 0.2 + r() * 0.6;
      }
      g.frameEvents = [];
      const ev = stepFixed(g, inp);
      for (const e of ev) {
        if (e.kind === 'finaleStart') finStarts++;
      }
    }
    aliceScoreMinSum += g.score / ALICE_CALM_MINS;
    aliceFinales.push((finStarts * 10) / ALICE_CALM_MINS);
  }
  const aliceScorePerMin = aliceScoreMinSum / ALICE_CALM_SEEDS;
  aliceFinales.sort((a, b) => a - b);
  const aliceMedFinales = aliceFinales[aliceFinales.length >> 1];
  const aliceMeanFinales = aliceFinales.reduce((a, b) => a + b, 0) / aliceFinales.length;

  // Measure other 3 tables on seeds 201..206 for direct +-20% comparison
  const otherScores = {};
  for (const tid of ['lantern', 'tide', 'atlas']) {
    let sum = 0;
    const SEEDS = 6;
    const MINS = 6;
    for (let s = 201; s < 201 + SEEDS; s++) {
      const g = createGame(tid, 'calm', { seed: s });
      const bot = makeTableBot();
      const r = createRng(s * 17);
      const steps = Math.round((MINS * 60) / STEP);
      for (let i = 0; i < steps; i++) {
        const inp = bot(g);
        if (g.phase === 'ready') {
          inp.pull = i % 200 < 60;
          inp.pullAmount = 0.2 + r() * 0.6;
        }
        g.frameEvents = [];
        stepFixed(g, inp);
      }
      sum += g.score / MINS;
    }
    otherScores[tid] = sum / SEEDS;
  }
  const otherMean = (otherScores.lantern + otherScores.tide + otherScores.atlas) / 3;
  const scoreDev = Math.abs(aliceScorePerMin - otherMean) / otherMean;

  tCtx.diagnostic(
    `calm (seeds 201..210): alice score/min=${aliceScorePerMin.toFixed(0)} vs others mean=${otherMean.toFixed(0)} (L=${otherScores.lantern.toFixed(0)}, T=${otherScores.tide.toFixed(0)}, A=${otherScores.atlas.toFixed(0)}, dev=${(scoreDev * 100).toFixed(1)}%); alice finales/10m med=${aliceMedFinales.toFixed(2)} mean=${aliceMeanFinales.toFixed(2)}`,
  );

  assert.ok(
    medianLife >= 45 && medianLife <= 90,
    `alice classic median ball life must be 45-90 s, got ${medianLife.toFixed(1)} s`,
  );
  assert.ok(
    outlaneRatio >= 0.42 && outlaneRatio <= 0.53,
    `alice classic outlane share must be 42-53%, got ${(outlaneRatio * 100).toFixed(1)}% (${tableOutlane}/${tableDrains})`,
  );
  assert.ok(
    armedRatio <= 0.25,
    `alice classic earned save armed must be <= 25%, got ${(armedRatio * 100).toFixed(1)}%`,
  );
  assert.ok(medRanks >= 3, `alice classic median ranks completed must be >= 3, got ${medRanks}`);
  assert.ok(
    finalesPerGame >= 0.2,
    `alice classic finales per game must be >= 0.2, got ${finalesPerGame.toFixed(2)} (${classicFinales}/${CLASSIC_SEEDS})`,
  );
  assert.ok(
    aliceMeanFinales >= 0.5 && aliceFinales.some((f) => f >= 1),
    `alice calm finale must be reachable in calm bot play, got med=${aliceMedFinales.toFixed(2)} mean=${aliceMeanFinales.toFixed(2)}`,
  );
  assert.ok(
    scoreDev <= 0.20,
    `alice calm score/min (${aliceScorePerMin.toFixed(0)}) must be within +-20% of other tables mean (${otherMean.toFixed(0)}), got ${(scoreDev * 100).toFixed(1)}%`,
  );

  // Multi-bot robustness floors under the other two bot models (B and C, 40 seeds 101..140)
  for (const altModel of ['B', 'C']) {
    const alt = measureClassicRange('alice', CLASSIC_SEED_START, CLASSIC_SEEDS, altModel, MAX_GAME_SEC);
    tCtx.diagnostic(
      `classic alice bot ${altModel} (seeds ${CLASSIC_SEED_START}..${CLASSIC_SEED_START + CLASSIC_SEEDS - 1}): drains=${alt.drains} outlane=${(alt.outlaneRatio * 100).toFixed(1)}% lifeMed=${alt.medianLife.toFixed(1)}s`,
    );
    assert.ok(
      alt.medianLife >= 25,
      `alice (bot ${altModel}): classic median ball life must be >= 25 s, got ${alt.medianLife.toFixed(1)} s`,
    );
    assert.ok(
      alt.outlaneRatio >= 0.25 && alt.outlaneRatio <= 0.70,
      `alice (bot ${altModel}): classic outlane share must be 25-70%, got ${(alt.outlaneRatio * 100).toFixed(1)}%`,
    );
  }
});
