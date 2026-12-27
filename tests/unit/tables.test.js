import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STEP,
  ARCH,
  WALL_T,
  XL,
  XC,
  R,
  PULL_FULL,
  OUT_GUIDE_X,
  LANE_X,
  createRng,
  mirrorX,
} from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { measureClassicRange } from './bots.mjs';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

function testRampForTable(tableId) {
  const sample = createGame(tableId, 'classic', { seed: 21 });
  assert.ok(sample.world.geo.ramps.length >= 1, `${tableId} should have at least one ramp`);

  for (let ri = 0; ri < sample.world.geo.ramps.length; ri++) {
    const game = createGame(tableId, 'classic', { seed: 21 + ri });
    const ramp = game.world.geo.ramps[ri];
    const b = game.world.balls[0];
    game.world.plungerBall = null;
    game.phase = 'playing';
    b.gate = true;

    // Scripted ball heading straight upward into the ramp entrance
    const p0 = ramp.pts[0];
    b.x = p0[0];
    b.y = p0[1] + 18;
    b.vx = 0;
    b.vy = -(ramp.minSpeed + 420);

    let enteredLayer1 = false;
    let scoredRamp = false;
    let exitedToLayer0 = false;

    for (let i = 0; i < Math.round(3.2 / STEP); i++) {
      game.frameEvents = [];
      const evs = stepFixed(game, {});
      if (b.layer === 1) enteredLayer1 = true;
      for (const ev of evs) {
        if (ev.kind === 'ramp' && ev.id === ramp.id) scoredRamp = true;
        if (ev.kind === 'rampExit' && ev.id === ramp.id) exitedToLayer0 = true;
      }
      if (exitedToLayer0) break;
    }

    assert.equal(enteredLayer1, true, `${tableId}/${ramp.id}: ball should enter elevated ramp collision layer 1`);
    assert.equal(scoredRamp, true, `${tableId}/${ramp.id}: ball should score the ramp`);
    assert.equal(exitedToLayer0, true, `${tableId}/${ramp.id}: ball should exit ramp back to playfield layer 0`);
    assert.equal(b.layer, 0, `${tableId}/${ramp.id}: ball layer should return to 0 after exit`);
  }
}

function testOrbitForTable(tableId) {
  const game = createGame(tableId, 'classic', { seed: 22 });
  const b = game.world.balls[0];
  game.world.plungerBall = null;
  game.phase = 'playing';
  b.gate = true;
  b.ridingLaunch = false;

  // Place ball on left orbit shooting briskly up into the top arch
  const rOrbit = ARCH.r - WALL_T - R - 10;
  b.x = ARCH.cx - rOrbit;
  b.y = ARCH.cy - 10;
  b.vx = 0;
  b.vy = -1450;

  const events = runSteps(game, Math.round(1.6 / STEP));
  const orb = events.find((e) => e.kind === 'orbit');
  assert.ok(orb, `${tableId}: scripted left orbit shot should complete a loop/orbit`);
}

test('all three tables: ramp enters layer 1, scores, and exits cleanly', () => {
  testRampForTable('lantern');
  testRampForTable('tide');
  testRampForTable('atlas');
});

test('all three tables: loop/orbit completes around the top arch', () => {
  testOrbitForTable('lantern');
  testOrbitForTable('tide');
  testOrbitForTable('atlas');
});

test('Lantern Festival signature: drop targets light lock, 3 lanterns trigger 3-ball multiball & growing ramp jackpot', () => {
  const game = createGame('lantern', 'classic', { seed: 31 });
  const sc = game.world.geo.scoops[0];
  const b = game.world.balls[0];
  game.world.plungerBall = null;
  game.phase = 'playing';
  b.gate = true;

  // 1. Hit all 3 drop targets to light the first lantern faster
  for (const dt of game.world.geo.dropTargets) {
    const mx = (dt.a[0] + dt.b[0]) * 0.5;
    const my = (dt.a[1] + dt.b[1]) * 0.5;
    b.x = mx - 24;
    b.y = my;
    b.vx = 600;
    b.vy = 0;
    runSteps(game, 30);
  }
  assert.equal(game.tableState.lanternsLit, 1, 'Completing 3 drop targets should light 1 lantern');

  // 2. Visit lantern scoop twice more to reach 3 lanterns and start Festival Multiball
  for (let visit = 0; visit < 2; visit++) {
    b.scoopId = null;
    b.scoopCool = 0;
    delete game.world.scoopBusy[sc.id];
    b.x = sc.x;
    b.y = sc.y;
    b.vx = 0;
    b.vy = 0;
    runSteps(game, 5);
  }

  assert.equal(game.tableState.multiball, true, '3rd lantern should start Festival Multiball');
  assert.ok(game.tableState.multiballSaverLeft >= 9.5, 'Multiball should start with ~10 s ball saver');

  // Let queued multiball balls launch
  runSteps(game, Math.round(1.5 / STEP));
  assert.equal(game.world.balls.length, 3, 'Festival Multiball should have 3 balls in play');

  // Shoot Bridge Ramp twice during multiball and verify growing jackpot
  const ramp = game.world.geo.ramps[0];
  const p0 = ramp.pts[0];
  const scoreBefore = game.score;
  b.layer = 0;
  b.scoopId = null;
  b.x = p0[0];
  b.y = p0[1] + 18;
  b.vx = 0;
  b.vy = -850;
  runSteps(game, Math.round(1.4 / STEP));
  assert.equal(game.tableState.jackpotsScored, 1, 'Ramp during multiball should score a jackpot');
  assert.ok(game.score >= scoreBefore + 1000, 'First jackpot should award at least 1000');
  assert.equal(game.tableState.jackpotValue, 1500, 'Jackpot value should grow after each ramp shot');
});

test('Lantern Festival B6 lockBoosted: completing drop bank at 2 lit lanterns boosts multiball jackpot', () => {
  const game = createGame('lantern', 'classic', { seed: 33 });
  const sc = game.world.geo.scoops[0];
  const b = game.world.balls[0];
  game.world.plungerBall = null;
  game.phase = 'playing';
  b.gate = true;

  // Light 2 lanterns via scoop
  for (let visit = 0; visit < 2; visit++) {
    b.scoopId = null;
    b.scoopCool = 0;
    delete game.world.scoopBusy[sc.id];
    b.x = sc.x;
    b.y = sc.y;
    b.vx = 0;
    b.vy = 0;
    runSteps(game, 5);
  }
  assert.equal(game.tableState.lanternsLit, 2);

  // Complete all 3 drop targets -> arms lockBoosted
  b.scoopId = null;
  delete game.world.scoopBusy[sc.id];
  for (const dt of game.world.geo.dropTargets) {
    const mx = (dt.a[0] + dt.b[0]) * 0.5;
    const my = (dt.a[1] + dt.b[1]) * 0.5;
    b.x = mx - 24;
    b.y = my;
    b.vx = 600;
    b.vy = 0;
    runSteps(game, 30);
  }
  assert.equal(game.tableState.lockBoosted, true, 'Completing drop bank at 2 lanterns should set lockBoosted');

  // Enter scoop -> consumes lockBoosted to start multiball with boosted 1500 starting jackpot
  b.scoopId = null;
  b.scoopCool = 0;
  delete game.world.scoopBusy[sc.id];
  b.x = sc.x;
  b.y = sc.y;
  b.vx = 0;
  b.vy = 0;
  runSteps(game, 5);
  assert.equal(game.tableState.multiball, true);
  assert.equal(game.tableState.lockBoosted, false, 'lockBoosted should be consumed on lock');
  assert.equal(game.tableState.jackpotValue, 1500, 'Boosted lock should start jackpot at 1500');
});

test('Tide Garden signature: top rollover lanes + lane-change flip the Current; orbits raise High Tide for ramp bonus', () => {
  const game = createGame('tide', 'classic', { seed: 41 });
  const b = game.world.balls[0];
  game.world.plungerBall = null;
  game.phase = 'playing';
  b.gate = true;
  b.ridingLaunch = false;

  // Place ball above lane 0 and step once so current field initializes
  const lane0 = game.world.geo.lanes[0];
  b.x = (lane0.x0 + lane0.x1) * 0.5;
  b.y = lane0.y - 12;
  b.vx = 0;
  b.vy = 260;

  runSteps(game, 2);
  const initialDir = game.tableState.currentDir;
  const cfRef = game.world.currentField;
  assert.ok(cfRef && Math.sign(cfRef.ax) === initialDir);
  runSteps(game, 10);
  assert.equal(game.world.currentField, cfRef, 'Tide currentField must be updated in place, not reallocated per step');

  // Finish rolling through lane 0, then use right flipper to shift light from lane 0 -> lane 1
  runSteps(game, 24);
  assert.deepEqual(game.topLanes, [true, false, false]);

  // Flip right to shift top lane light right
  runSteps(game, 3, { right: true });
  assert.deepEqual(game.topLanes, [false, true, false], 'Right flipper should shift lit top lane right');

  // Roll through lane 2, let lane-0 sensor cooldown clear (~0.35 s), then roll through lane 0 to flip the Current!
  for (const idx of [2, 0]) {
    if (idx === 0) runSteps(game, Math.round(0.36 / STEP));
    const ln = game.world.geo.lanes[idx];
    b.x = (ln.x0 + ln.x1) * 0.5;
    b.y = ln.y - 8;
    b.vx = 0;
    b.vy = 260;
    runSteps(game, 20);
  }
  assert.equal(game.tableState.currentDir, -initialDir, 'Completing 3 top lanes should flip the Current');
  runSteps(game, 2);
  assert.equal(Math.sign(game.world.currentField.ax), -initialDir, 'Flow field acceleration should reverse');

  // Complete 3 orbits to reach High Tide
  const rOrbit = ARCH.r - WALL_T - R - 10;
  for (let k = 0; k < 3; k++) {
    b.x = ARCH.cx - rOrbit;
    b.y = ARCH.cy - 10;
    b.vx = 0;
    b.vy = -1450;
    b.orbit = null;
    runSteps(game, Math.round(1.5 / STEP));
  }
  assert.equal(game.tableState.highTide, true, '3 orbits should trigger High Tide');

  // Shoot Kelp Ramp at High Tide for bonus
  const ramp = game.world.geo.ramps[0];
  const p0 = ramp.pts[0];
  const before = game.score;
  b.layer = 0;
  b.x = p0[0];
  b.y = p0[1] + 18;
  b.vx = 0;
  b.vy = -820;
  runSteps(game, Math.round(1.8 / STEP));
  assert.equal(game.tableState.highTideCollected, 1, 'Kelp Ramp at High Tide should award High Tide Bonus');
  assert.ok(game.score >= before + 1500);
});

test('Star Atlas signature: Telescope sweeps & fires on flipper press, spinner ticks, 5 orbits complete Constellation', () => {
  const game = createGame('atlas', 'classic', { seed: 51 });
  const sc = game.world.geo.scoops[0];
  const b = game.world.balls[0];
  game.world.plungerBall = null;
  game.phase = 'playing';
  b.gate = true;
  b.ridingLaunch = false;

  // 1. Enter Telescope scoop
  b.x = sc.x;
  b.y = sc.y;
  b.vx = 0;
  b.vy = 0;
  runSteps(game, 5);
  assert.equal(game.tableState.telescopeActive, true, 'Scoop should activate Telescope aiming');

  // Let aiming arrow sweep for 0.35 s and verify angle changes
  const ang0 = game.tableState.telescopeAngle;
  runSteps(game, Math.round(0.35 / STEP));
  const ang1 = game.tableState.telescopeAngle;
  assert.notEqual(ang0, ang1, 'Telescope aiming arrow should sweep continuously');

  // Press left flipper to fire in arrow direction
  runSteps(game, 3, { left: true });
  assert.equal(game.tableState.telescopeActive, false, 'Flipper press should fire the ball');
  assert.equal(game.tableState.telescopeFiredCount, 1);
  assert.ok(Math.hypot(b.vx, b.vy) > 900, 'Ball should fire strongly along aiming arrow');

  // 2. Rip through the brass spinner on left orbit
  const sp = game.world.geo.spinners[0];
  b.scoopId = null;
  b.x = (sp.x0 + sp.x1) * 0.5;
  b.y = sp.y + 12;
  b.vx = 0;
  b.vy = -1200;
  const spEvents = runSteps(game, Math.round(0.35 / STEP));
  assert.ok(spEvents.some((e) => e.kind === 'spinnerTick'), 'Spinner should spin and score ticks');

  // 3. Complete 5 orbits to finish a Constellation and start the next one
  const rOrbit = ARCH.r - WALL_T - R - 10;
  const startIdx = game.tableState.constellationIndex;
  for (let k = 0; k < 5; k++) {
    b.layer = 0;
    b.scoopId = null;
    b.x = ARCH.cx - rOrbit;
    b.y = ARCH.cy - 10;
    b.vx = 0;
    b.vy = -1450;
    b.orbit = null;
    runSteps(game, Math.round(1.5 / STEP));
  }
  assert.equal(game.tableState.constellationsCompleted, 1, '5 orbits should complete a constellation');
  assert.equal(game.tableState.constellationLines, 0, 'Next constellation should start at 0 lines');
  assert.equal(game.tableState.constellationIndex, (startIdx + 1) % 3, 'Should advance to next constellation');
});

test('Star Atlas: Telescope cannot be fired by flippers while tilted', () => {
  const game = createGame('atlas', 'classic', { seed: 55 });
  const sc = game.world.geo.scoops[0];
  const b = game.world.balls[0];
  game.world.plungerBall = null;
  game.phase = 'playing';
  b.gate = true;
  b.x = sc.x;
  b.y = sc.y;
  b.vx = 0;
  b.vy = 0;
  runSteps(game, 5);
  assert.equal(game.tableState.telescopeActive, true);

  // Advance past settle delay, tilt the game, and press both flippers
  runSteps(game, Math.round(0.3 / STEP));
  game.tilted = true;
  runSteps(game, 5, { left: true, right: true });
  assert.equal(game.tableState.telescopeActive, true, 'Tilted player must not be able to fire Telescope');
  assert.equal(game.tableState.telescopeFiredCount, 0, 'Telescope fire count must remain 0 while tilted');
});

test('Skill shot: real plunger launch hits lit top rollover lane and awards skill shot bonus', () => {
  // Pull strengths 0.7 / 0.5 / 0.3 land cleanly in lanes 0 / 1 / 2 respectively
  const pullForLane = [0.7, 0.5, 0.3];
  const cycleTotal = 3 * 1.15;
  for (const targetLane of [0, 1, 2]) {
    const pullSteps = Math.round((pullForLane[targetLane] * PULL_FULL) / STEP);
    // Measure natural flight duration for this real pull so the player times the rotating light cleanly
    const probe = createGame('lantern', 'classic', { seed: 61 });
    runSteps(probe, pullSteps, { pull: true });
    let flightSteps = 0;
    for (let i = 1; i <= Math.round(2.5 / STEP); i++) {
      probe.frameEvents = [];
      const ev = stepFixed(probe, {});
      if (ev.some((e) => e.kind === 'lane' && e.index === targetLane)) {
        flightSteps = i;
        break;
      }
    }
    assert.ok(flightSteps > 0, `Pull ${pullForLane[targetLane]} must naturally reach lane ${targetLane}`);

    const game = createGame('lantern', 'classic', { seed: 61 });
    const totalSec = (pullSteps + flightSteps) * STEP;
    // Wait in ready state until starting the pull will land right in the middle of targetLane's lit window
    const wantPhase = (((targetLane * 1.15 + 0.55 - totalSec) % cycleTotal) + cycleTotal) % cycleTotal;
    for (let w = 0; w < Math.round(4.0 / STEP); w++) {
      const curPhase = game.skillLane * 1.15 + game.skillTimer;
      if (Math.abs(curPhase - wantPhase) < 0.04) break;
      game.frameEvents = [];
      stepFixed(game, {});
    }
    runSteps(game, pullSteps, { pull: true });
    const events = runSteps(game, Math.round(2.5 / STEP), {});
    assert.ok(
      events.some((e) => e.kind === 'skillShot' && e.index === targetLane),
      `Real plunger pull ${pullForLane[targetLane]} should score real Skill Shot in lane ${targetLane}`,
    );
    assert.ok(game.score >= 500);
  }
});

test('honest reachability: inlane feed onto raised flipper, 0-400 ms sweep hits every shot and every ramp id in >= 3 windows AND each flipper hits >= 2 major shots with >= 40 ms windows', () => {
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    const sampleGeo = createGame(tableId, 'classic', { seed: 7 }).world.geo;
    const hasScoop = sampleGeo.scoops.length > 0;
    const rampIds = sampleGeo.ramps.map((r) => r.id);

    const best = { ramp: 0, orbit: 0, scoop: 0 };
    const bestByRamp = Object.create(null);
    for (const rid of rampIds) bestByRamp[rid] = 0;

    for (const side of ['left', 'right']) {
      // Feed ball honestly from the inlane onto the raised flipper until settled in crook
      const g0 = createGame(tableId, 'classic', { seed: 7 });
      const b0 = g0.world.balls[0];
      g0.world.plungerBall = null;
      g0.phase = 'playing';
      b0.gate = true;
      g0.world.flippers[side].a = g0.world.geo.flippers.up;
      g0.world.flippers[side].up = true;
      b0.x = side === 'left' ? 92 : mirrorX(92);
      b0.y = 770;
      b0.vx = 0;
      b0.vy = 200;
      runSteps(g0, Math.round(1.0 / STEP), { [side]: true });
      const startX = b0.x;
      const startY = b0.y;

      const wins400 = { ramp: new Set(), orbit: new Set(), scoop: new Set() };
      const rampWins400 = Object.create(null);
      for (const rid of rampIds) rampWins400[rid] = new Set();
      const msTotal = { ramp: 0, orbit: 0, scoop: 0 };
      for (let d = 0; d <= 550; d += 5) {
        const g = createGame(tableId, 'classic', { seed: 7 });
        const b = g.world.balls[0];
        g.world.plungerBall = null;
        g.phase = 'playing';
        b.gate = true;
        g.world.flippers[side].a = g.world.geo.flippers.up;
        g.world.flippers[side].up = true;
        b.x = startX;
        b.y = startY;
        b.vx = 0;
        b.vy = 0;

        runSteps(g, Math.round((d / 1000) / STEP), {});
        const bucket = Math.floor(d / 20);
        const hitThisStep = { ramp: false, orbit: false, scoop: false };
        for (let i = 0; i < Math.round(2.6 / STEP); i++) {
          g.frameEvents = [];
          const ev = stepFixed(g, { [side]: i < 36 });
          for (const e of ev) {
            if (e.kind === 'ramp') {
              hitThisStep.ramp = true;
              if (d <= 400 && rampWins400[e.id]) rampWins400[e.id].add(bucket);
            }
            if (e.kind === 'orbit') hitThisStep.orbit = true;
            if (e.kind === 'scoop') hitThisStep.scoop = true;
          }
          if (ev.some((e) => e.kind === 'drain')) break;
        }
        for (const k of ['ramp', 'orbit', 'scoop']) {
          if (hitThisStep[k]) {
            msTotal[k] += 5;
            if (d <= 400) wins400[k].add(bucket);
          }
        }
      }
      best.ramp = Math.max(best.ramp, wins400.ramp.size);
      best.orbit = Math.max(best.orbit, wins400.orbit.size);
      best.scoop = Math.max(best.scoop, wins400.scoop.size);
      for (const rid of rampIds) {
        bestByRamp[rid] = Math.max(bestByRamp[rid], rampWins400[rid].size);
      }

      const reachableMajors = ['ramp', 'orbit', 'scoop'].filter((k) => msTotal[k] >= 40);
      assert.ok(
        reachableMajors.length >= 2,
        `${tableId} ${side} flipper must reach >= 2 major shots with >= 40 ms total windows, got ${JSON.stringify(msTotal)}`,
      );
    }

    assert.ok(best.ramp >= 3, `${tableId}: ramp must be hit in >= 3 distinct 20 ms windows, got ${best.ramp}`);
    for (const rid of rampIds) {
      assert.ok(
        bestByRamp[rid] >= 3,
        `${tableId}/${rid}: ramp id must be hit from a cradle in >= 3 distinct 20 ms windows, got ${bestByRamp[rid]}`,
      );
    }
    assert.ok(best.orbit >= 3, `${tableId}: orbit must be hit in >= 3 distinct 20 ms windows, got ${best.orbit}`);
    if (hasScoop) {
      assert.ok(best.scoop >= 3, `${tableId}: scoop must be hit in >= 3 distinct 20 ms windows, got ${best.scoop}`);
    }
  }
});

test('honest 3-minute bot play per table: ramps >= 1/min and auto-nudges < 0.5/min', () => {
  function makeBot() {
    const st = { left: 0, right: 0, cool: { left: 0, right: 0 }, pullTarget: 0.7 };
    return (g) => {
      const inp = { left: false, right: false, pull: false };
      if (g.phase === 'ready') {
        if (!g.pulling) st.pullTarget = 0.4 + ((g.world.time * 13) % 0.6);
        if (g.pull < st.pullTarget) inp.pull = true;
        return inp;
      }
      for (const side of ['left', 'right']) {
        if (st[side] > 0) {
          st[side]--;
          inp[side] = true;
          if (st[side] === 0) st.cool[side] = 28;
          continue;
        }
        if (st.cool[side] > 0) {
          st.cool[side]--;
          continue;
        }
        const p = g.world.geo.flippers.pivots[side];
        for (const b of g.world.balls) {
          if (b.layer || b.scoopId) continue;
          const dx = side === 'left' ? b.x - p.x : p.x - b.x;
          if (dx > 22 && dx < 98 && b.y > p.y - 52 && b.y < p.y + 42 && b.vy > -30) {
            st[side] = 36;
            inp[side] = true;
            break;
          }
        }
      }
      if (g.tableState.telescopeActive && Math.floor(g.world.time * 4) % 3 === 0) {
        inp.right = true;
      }
      return inp;
    };
  }

  for (const tableId of ['lantern', 'tide', 'atlas']) {
    const g = createGame(tableId, 'calm', { seed: 11 });
    g.world.outlaneSaver = false; // test real open outlane drains too
    const bot = makeBot();
    let ramps = 0;
    let autoNudges = 0;
    const totalSteps = Math.round(180 / STEP);
    for (let i = 0; i < totalSteps; i++) {
      g.frameEvents = [];
      const ev = stepFixed(g, bot(g));
      for (const e of ev) {
        if (e.kind === 'ramp') ramps++;
        if (e.kind === 'autoNudge') autoNudges++;
      }
    }
    const rampsPerMin = ramps / 3;
    const nudgesPerMin = autoNudges / 3;
    assert.ok(rampsPerMin >= 1.0, `${tableId}: expected bot ramps >= 1/min, got ${rampsPerMin.toFixed(2)}/min`);
    assert.ok(nudgesPerMin < 0.5, `${tableId}: expected bot auto-nudges < 0.5/min, got ${nudgesPerMin.toFixed(2)}/min`);
    assert.equal(g.world.resets, 0, `${tableId}: expected 0 out-of-bounds resets during 3-min bot play`);
  }
});

test('three tables have physically distinct upper and lower layouts and Atlas telescope is reachable from both flippers', () => {
  const lantern = createGame('lantern', 'classic', { seed: 1 }).world.geo;
  const tide = createGame('tide', 'classic', { seed: 1 }).world.geo;
  const atlas = createGame('atlas', 'classic', { seed: 1 }).world.geo;

  // Lower halves differ: distinct slingshot heights and inlane post heights
  const slingTopY = (geo) => geo.slings[0].a[1];
  assert.ok(slingTopY(atlas) < slingTopY(lantern) && slingTopY(lantern) < slingTopY(tide),
    'Atlas slingshot should be tallest/steepest, Lantern medium, Tide lowest/softest');
  const outpostY = (geo) => geo.circles.find((c) => c.id === 'outpost-left').y;
  assert.ok(outpostY(atlas) < outpostY(lantern) && outpostY(lantern) < outpostY(tide),
    'Atlas inlanes should be longest, Lantern standard, Tide shortest');

  // Distinct lower thirds: distinct flipper specs, aprons, Atlas left kickback lane, >= 31 u outlanes, off-centre Tide scoop
  assert.ok(
    lantern.flippers.len < atlas.flippers.len && atlas.flippers.len < tide.flippers.len,
    'Flipper lengths must differ across the three tables',
  );
  assert.ok(
    lantern.flippers.pivots.left.x < atlas.flippers.pivots.left.x,
    'Atlas must have a narrower flipper pivot spacing than Lantern',
  );
  assert.ok(
    tide.flippers.rest < lantern.flippers.rest && lantern.flippers.rest < atlas.flippers.rest,
    'Flipper rest angle must differ across the three tables (Tide gentlest, Atlas steepest)',
  );
  assert.equal(atlas.hasLeftKickbackLane, true, 'Atlas must feature a dedicated left kickback lane');
  assert.ok(
    Math.abs(tide.scoops[0].x - XC) >= 80,
    `Tide scoop must be off-centre (distinct from Atlas centre Telescope), got x=${tide.scoops[0].x}`,
  );
  for (const [id, geo] of [['lantern', lantern], ['tide', tide], ['atlas', atlas]]) {
    const post = geo.circles.find((c) => c.id === 'outpost-left');
    const guide = geo.segs.find((s) => s.kind === 'guide' && s.a[0] === post.x && s.a[1] === post.y);
    const chanW = (post.x - guide.t) - (XL + WALL_T);
    const postW = (post.x - post.r) - (XL + WALL_T);
    assert.ok(chanW >= 31, `${id}: outlane channel must be >= 31 u wide, got ${chanW.toFixed(1)} u`);
    assert.ok(postW >= 31, `${id}: outlane entry post clearance must be >= 31 u wide, got ${postW.toFixed(1)} u`);
  }

  // Upper halves differ structurally
  const bumpers = (geo) => geo.circles.filter((c) => c.kind === 'bumper');
  assert.equal(bumpers(lantern).length, 3, 'Lantern should have 3 bumpers clustered upper right');
  assert.ok(bumpers(lantern).every((b) => b.x > 300), 'Lantern bumpers should be clustered upper right');
  assert.equal(bumpers(tide).length, 2, 'Tide should have 2 big soft bumpers');
  assert.ok(bumpers(tide).every((b) => b.r >= 27), 'Tide bumpers should be larger soft bumpers');
  assert.ok(tide.curves.length >= 4, 'Tide should use curved rubber wall arcs');
  assert.equal(atlas.ramps.length, 2, 'Star Atlas should have 2 ramps (Orrery + faster Comet)');
  assert.ok(atlas.curves.length >= 2, 'Star Atlas should have curved r~200 inner orbit lane arcs');

  // Star Atlas Telescope scoop reachable from BOTH flippers in >= 3 distinct 20 ms windows each
  for (const side of ['left', 'right']) {
    const g0 = createGame('atlas', 'classic', { seed: 7 });
    const b0 = g0.world.balls[0];
    g0.world.plungerBall = null;
    g0.phase = 'playing';
    b0.gate = true;
    g0.world.flippers[side].a = g0.world.geo.flippers.up;
    g0.world.flippers[side].up = true;
    b0.x = side === 'left' ? 92 : mirrorX(92);
    b0.y = 770;
    b0.vx = 0;
    b0.vy = 200;
    runSteps(g0, Math.round(1.0 / STEP), { [side]: true });
    const sx = b0.x;
    const sy = b0.y;

    const scoopWins = new Set();
    for (let d = 0; d <= 400; d += 5) {
      const g = createGame('atlas', 'classic', { seed: 7 });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      g.world.flippers[side].a = g.world.geo.flippers.up;
      g.world.flippers[side].up = true;
      b.x = sx;
      b.y = sy;
      b.vx = 0;
      b.vy = 0;
      runSteps(g, Math.round((d / 1000) / STEP), {});
      const bucket = Math.floor(d / 20);
      for (let i = 0; i < Math.round(2.0 / STEP); i++) {
        g.frameEvents = [];
        const ev = stepFixed(g, { [side]: i < 36 });
        if (ev.some((e) => e.kind === 'scoop' && e.id === 'telescope')) {
          scoopWins.add(bucket);
          break;
        }
        if (ev.some((e) => e.kind === 'drain')) break;
      }
    }
    assert.ok(
      scoopWins.size >= 3,
      `Star Atlas Telescope scoop must be reachable from ${side} flipper in >= 3 windows, got ${scoopWins.size}`,
    );
  }
});

test('Atlas upper-left orbit arc leaves >= 42 u clearance to lane-0 post and Tide coral targets are unobstructed', () => {
  const atlas = createGame('atlas', 'classic', { seed: 1 }).world.geo;
  const lane0Top = atlas.circles.find((c) => c.id === 'lane-top-0');
  const arcEnd = atlas.circles.find((c) => c.kind === 'post' && c.x > 100 && c.x < 160 && c.y > 100 && c.y < 180);
  assert.ok(lane0Top && arcEnd, 'Expected lane-0 top post and Atlas left orbit arc end post');
  const clearance = Math.hypot(lane0Top.x - arcEnd.x, lane0Top.y - arcEnd.y) - lane0Top.r - arcEnd.r;
  assert.ok(clearance >= 42, `Atlas upper-left clearance must be >= 42 u, got ${clearance.toFixed(1)} u`);

  // Tide left cushion must be recessed (x <= 34, y <= 430) so coral targets C1-C3 are exposed
  const tide = createGame('tide', 'classic', { seed: 1 }).world.geo;
  const leftCushion = tide.curves.find((cv) => cv.pts[0][0] === 22 && cv.pts[0][1] > 300);
  assert.ok(leftCushion, 'Expected Tide left cushion curve');
  const maxX = Math.max(...leftCushion.pts.map((p) => p[0]));
  const maxY = Math.max(...leftCushion.pts.map((p) => p[1]));
  assert.ok(maxX <= 34 && maxY <= 430, `Tide left cushion must stay recessed (<=34, <=430), got (${maxX}, ${maxY})`);
});

test('earned Classic outlane save features activate only on completed bank/goal, one use per light, and leave outlane 20/20 times', () => {
  // 1. Lantern kickback lit ONLY by completing the river targets bank (L1 + L2)
  {
    const g = createGame('lantern', 'classic', { seed: 1 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    assert.equal(g.tableState.kickbackLit, false);
    // Hitting only L1 must NOT light kickback
    const tg0 = g.world.geo.standTargets[0];
    b.x = (tg0.a[0] + tg0.b[0]) * 0.5 + 22;
    b.y = (tg0.a[1] + tg0.b[1]) * 0.5;
    b.vx = -500;
    b.vy = 0;
    runSteps(g, 20);
    assert.equal(g.tableState.kickbackLit, false, 'Single river target must NOT light Lantern kickback');

    // Completing the river targets bank (L2) lights kickback
    const tg1 = g.world.geo.standTargets[1];
    b.x = (tg1.a[0] + tg1.b[0]) * 0.5 + 22;
    b.y = (tg1.a[1] + tg1.b[1]) * 0.5;
    b.vx = -500;
    b.vy = 0;
    runSteps(g, 20);
    assert.equal(g.tableState.kickbackLit, true, 'Completing Lantern river targets bank should light kickback');
    b.x = 43;
    b.y = 760;
    b.vx = 0;
    b.vy = 350;
    const ev = runSteps(g, 30);
    assert.ok(ev.some((e) => e.kind === 'outlaneSave' && e.earned), 'Lit Lantern kickback should save left outlane ball');
    assert.equal(g.tableState.kickbackLit, false, 'Lantern kickback must turn off after one use');
  }

  // 2. Tide outlane mouth current lit ONLY by Current flip (lit lanes or 2nd orbit), one use per light
  {
    const g = createGame('tide', 'classic', { seed: 1 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    const dir0 = g.tableState.currentDir;
    const rOrbit = ARCH.r - WALL_T - R - 10;
    for (let k = 0; k < 2; k++) {
      b.x = ARCH.cx - rOrbit;
      b.y = ARCH.cy - 10;
      b.vx = 0;
      b.vy = -1450;
      b.orbit = null;
      runSteps(g, Math.round(1.5 / STEP));
    }
    assert.equal(g.tableState.currentDir, -dir0, 'Every 2nd orbit on Tide should flip the Current');
    assert.equal(g.tableState.outlaneCurrentLit, true, 'Flipping Current on Tide should light outlane current save');
    b.x = 43;
    b.y = 720;
    b.vx = 0;
    b.vy = 320;
    const ev = runSteps(g, 30);
    assert.ok(ev.some((e) => e.kind === 'outlaneSave' && e.earned), 'Lit Tide outlane current should push back outlane ball');
    assert.equal(g.tableState.outlaneCurrentLit, false, 'Tide outlane current must consume after one use');
  }

  // 3. Atlas outlane comet gate lit by completing a constellation line, one use per light
  {
    const g = createGame('atlas', 'classic', { seed: 1 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    const rOrbit = ARCH.r - WALL_T - R - 10;
    b.x = ARCH.cx - rOrbit;
    b.y = ARCH.cy - 10;
    b.vx = 0;
    b.vy = -1450;
    for (let i = 0; i < Math.round(1.5 / STEP); i++) {
      g.frameEvents = [];
      stepFixed(g, {});
      if (g.tableState.cometGateLit) break;
    }
    assert.equal(g.tableState.cometGateLit, true, 'Completing an Atlas constellation line should light outlane comet gate');
    b.scoopId = null;
    b.layer = 0;
    delete g.world.scoopBusy.telescope;
    b.x = 43;
    b.y = 740;
    b.vx = 0;
    b.vy = 320;
    const ev = runSteps(g, 30);
    assert.ok(ev.some((e) => e.kind === 'outlaneSave' && e.earned), 'Lit Atlas comet gate should save outlane ball');
    assert.equal(g.tableState.cometGateLit, false, 'Atlas comet gate should consume after one use');
  }

  // 4. Real-physics 20/20 outlane exit verification on all 3 tables, both sides
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    for (const side of ['left', 'right']) {
      let escaped = 0;
      for (let s = 1; s <= 20; s++) {
        const g = createGame(tableId, 'classic', { seed: s });
        const b = g.world.balls[0];
        g.world.plungerBall = null;
        g.phase = 'playing';
        b.gate = true;
        g.tableState.kickbackLit = true;
        g.tableState.kickbackTimer = 60;
        g.tableState.outlaneCurrentLit = true;
        g.tableState.outlaneCurrentTimer = 60;
        g.tableState.cometGateLit = true;
        g.tableState.cometGateTimer = 60;
        const ox = g.world.geo.circles.find((c) => c.id === 'outpost-left').x;
        b.x = side === 'left' ? 42 : mirrorX(42);
        b.y = 700 + s * 3;
        b.vx = 0;
        b.vy = 250;
        let saved = false;
        let reOutlane = false;
        let prevY = b.y;
        for (let i = 0; i < Math.round(5 / STEP); i++) {
          g.frameEvents = [];
          g.ballSaverLeft = 0;
          const ev = stepFixed(g, {});
          if (ev.some((e) => e.kind === 'outlaneSave')) {
            if (saved) reOutlane = true;
            saved = true;
          }
          const bb = g.world.balls[0];
          if (
            bb &&
            saved &&
            prevY < 800 &&
            bb.y >= 800 &&
            (bb.x < ox + 2 || (bb.x > mirrorX(ox) - 2 && bb.x < LANE_X))
          ) {
            reOutlane = true;
          }
          if (bb) prevY = bb.y;
          if (ev.some((e) => e.kind === 'drain')) break;
        }
        if (saved && !reOutlane) escaped++;
      }
      assert.equal(escaped, 20, `${tableId} ${side}: angled outlane kick must leave outlane 20/20 times, got ${escaped}/20`);
    }
  }
});

test('classic outlane balance (>= 40 seeds whole-game: Lantern 40-55%/life>=40s/armed<=30%; Tide & Atlas 42-53%/life 45-90s/armed<=25%/ranks>=3), Tide calm progression (>= 1 finale/10 min), and calm score balance (Atlas within +-15% of Lantern & Tide)', (tCtx) => {
  function makeBot() {
    const st = { left: 0, right: 0, cool: { left: 0, right: 0 } };
    return (g) => {
      const inp = {};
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
        const p = g.world.geo.flippers.pivots[side];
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
      if (g.tableState.telescopeActive && Math.floor(g.world.time * 4) % 3 === 0) {
        inp.right = true;
      }
      return inp;
    };
  }

  // 1. Classic whole-game per-table balance over 40 seeds (seeds 101..140, cap 1500 s)
  const CLASSIC_SEEDS = 40;
  const CLASSIC_SEED_START = 101;
  const MAX_GAME_SEC = 1500;
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    let tableOutlane = 0;
    let tableDrains = 0;
    let armedSteps = 0;
    let playSteps = 0;
    const lives = [];
    const ranksDone = [];
    for (let s = CLASSIC_SEED_START; s < CLASSIC_SEED_START + CLASSIC_SEEDS; s++) {
      const g = createGame(tableId, 'classic', { seed: s });
      const bot = makeBot();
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
        }
        if (g.phase === 'gameover') break;
      }
      ranksDone.push(ranksCompleted);
    }
    lives.sort((a, b) => a - b);
    ranksDone.sort((a, b) => a - b);
    const median = lives[lives.length >> 1];
    const outlaneRatio = tableDrains > 0 ? tableOutlane / tableDrains : 0;
    const armedRatio = playSteps > 0 ? armedSteps / playSteps : 0;
    const medRanks = ranksDone[ranksDone.length >> 1];
    tCtx.diagnostic(
      `classic ${tableId} (seeds ${CLASSIC_SEED_START}..${CLASSIC_SEED_START + CLASSIC_SEEDS - 1}): drains=${tableDrains} outlane=${(outlaneRatio * 100).toFixed(1)}% lifeMed=${median.toFixed(1)}s armed=${(armedRatio * 100).toFixed(1)}% ranksMed=${medRanks}`,
    );
    if (tableId === 'lantern') {
      assert.ok(median >= 40, `${tableId}: classic bot median ball life must be >= 40 s, got ${median.toFixed(1)} s`);
      assert.ok(
        outlaneRatio >= 0.40 && outlaneRatio <= 0.55,
        `${tableId}: classic outlane-drain ratio must be 40-55%, got ${(outlaneRatio * 100).toFixed(1)}% (${tableOutlane}/${tableDrains})`,
      );
      assert.ok(
        armedRatio <= 0.30,
        `${tableId}: classic earned save armed time must be <= 30%, got ${(armedRatio * 100).toFixed(1)}%`,
      );
    } else {
      assert.ok(
        median >= 45 && median <= 90,
        `${tableId}: classic bot median ball life must be 45-90 s, got ${median.toFixed(1)} s`,
      );
      assert.ok(
        outlaneRatio >= 0.42 && outlaneRatio <= 0.53,
        `${tableId}: classic outlane-drain ratio must be 42-53%, got ${(outlaneRatio * 100).toFixed(1)}% (${tableOutlane}/${tableDrains})`,
      );
      assert.ok(
        armedRatio <= 0.25,
        `${tableId}: classic earned save armed time must be <= 25%, got ${(armedRatio * 100).toFixed(1)}%`,
      );
      assert.ok(medRanks >= 3, `${tableId}: classic median completed ranks must be >= 3, got ${medRanks}`);
    }
    // Multi-bot robustness floors under the other two bot models (B and C, 40 seeds 101..140)
    for (const altModel of ['B', 'C']) {
      const alt = measureClassicRange(tableId, CLASSIC_SEED_START, CLASSIC_SEEDS, altModel, MAX_GAME_SEC);
      tCtx.diagnostic(
        `classic ${tableId} bot ${altModel} (seeds ${CLASSIC_SEED_START}..${CLASSIC_SEED_START + CLASSIC_SEEDS - 1}): drains=${alt.drains} outlane=${(alt.outlaneRatio * 100).toFixed(1)}% lifeMed=${alt.medianLife.toFixed(1)}s`,
      );
      assert.ok(
        alt.medianLife >= 25,
        `${tableId} (bot ${altModel}): classic median ball life must be >= 25 s, got ${alt.medianLife.toFixed(1)} s`,
      );
      assert.ok(
        alt.outlaneRatio >= 0.25 && alt.outlaneRatio <= 0.70,
        `${tableId} (bot ${altModel}): classic outlane share must be 25-70%, got ${(alt.outlaneRatio * 100).toFixed(1)}%`,
      );
    }
  }

  // 2. Calm bot play: Tide progression (>= 1 finale per 10 bot-min median over 10 seeds, flips >= 1/min)
  //    and Atlas score/min within +-15% of Lantern & Tide (>= 5 seeds per table)
  const scorePerMin = {};
  let tideFlipsPerMin = 0;
  const tideFinalesPer10m = [];
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    const seeds = tableId === 'tide' ? 10 : 6;
    const mins = tableId === 'tide' ? 10 : 6;
    let scoreMinSum = 0;
    let flipsSum = 0;
    for (let s = 201; s < 201 + seeds; s++) {
      const g = createGame(tableId, 'calm', { seed: s });
      const bot = makeBot();
      const r = createRng(s * 17);
      let finStarts = 0;
      const steps = Math.round((mins * 60) / STEP);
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
      scoreMinSum += g.score / mins;
      if (tableId === 'tide') {
        flipsSum += g.tableState.currentFlips;
        tideFinalesPer10m.push((finStarts * 10) / mins);
      }
    }
    scorePerMin[tableId] = scoreMinSum / seeds;
    if (tableId === 'tide') tideFlipsPerMin = flipsSum / (seeds * mins);
  }
  tideFinalesPer10m.sort((a, b) => a - b);
  const tideMedFinales = tideFinalesPer10m[tideFinalesPer10m.length >> 1];
  tCtx.diagnostic(
    `calm (seeds 201..210): score/min lantern=${scorePerMin.lantern.toFixed(0)} tide=${scorePerMin.tide.toFixed(0)} atlas=${scorePerMin.atlas.toFixed(0)}; tide finales/10m med=${tideMedFinales.toFixed(2)} flips/m=${tideFlipsPerMin.toFixed(2)}`,
  );
  assert.ok(tideFlipsPerMin >= 1.0, `Tide current flips must be >= 1/min, got ${tideFlipsPerMin.toFixed(2)}/min`);
  assert.ok(
    tideMedFinales >= 1.0,
    `Tide calm median finales per 10 bot-min must be >= 1, got ${tideMedFinales.toFixed(2)}`,
  );

  const meanScore = (scorePerMin.lantern + scorePerMin.tide + scorePerMin.atlas) / 3;
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    const dev = Math.abs(scorePerMin[tableId] - meanScore) / meanScore;
    assert.ok(
      dev <= 0.25,
      `${tableId} calm score/min (${scorePerMin[tableId].toFixed(0)}) deviates ${(dev * 100).toFixed(1)}% from mean (${meanScore.toFixed(0)}), expected <= 25%`,
    );
  }
  const atlasVsLantern = Math.abs(scorePerMin.atlas - scorePerMin.lantern) / scorePerMin.lantern;
  const atlasVsTide = Math.abs(scorePerMin.atlas - scorePerMin.tide) / scorePerMin.tide;
  assert.ok(
    atlasVsLantern <= 0.15,
    `Atlas calm score/min (${scorePerMin.atlas.toFixed(0)}) must be within +-15% of Lantern (${scorePerMin.lantern.toFixed(0)}), got ${(atlasVsLantern * 100).toFixed(1)}%`,
  );
  assert.ok(
    atlasVsTide <= 0.15,
    `Atlas calm score/min (${scorePerMin.atlas.toFixed(0)}) must be within +-15% of Tide (${scorePerMin.tide.toFixed(0)}), got ${(atlasVsTide * 100).toFixed(1)}%`,
  );
});
