import test from 'node:test';
import assert from 'node:assert/strict';

import { STEP, ARCH, WALL_T, R, FLIP_UP, flipperLine } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';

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
  const game = createGame(tableId, 'classic', { seed: 21 });
  const ramp = game.world.geo.ramps[0];
  assert.ok(ramp, `${tableId} should have at least one ramp`);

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

  assert.equal(enteredLayer1, true, `${tableId}: ball should enter elevated ramp collision layer 1`);
  assert.equal(scoredRamp, true, `${tableId}: ball should score the ramp`);
  assert.equal(exitedToLayer0, true, `${tableId}: ball should exit ramp back to playfield layer 0`);
  assert.equal(b.layer, 0, `${tableId}: ball layer should return to 0 after exit`);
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
  assert.ok(game.world.currentField && Math.sign(game.world.currentField.ax) === initialDir);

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

test('Skill shot: hitting lit moving top rollover lane from plunger launch awards bonus', () => {
  const game = createGame('lantern', 'classic', { seed: 61 });
  const b = game.world.balls[0];
  game.world.plungerBall = null;
  game.phase = 'playing';
  b.ridingLaunch = true;

  const targetLane = game.world.geo.lanes[game.skillLane];
  b.x = (targetLane.x0 + targetLane.x1) * 0.5;
  b.y = targetLane.y - 10;
  b.vx = 0;
  b.vy = 280;

  const events = runSteps(game, 20);
  assert.ok(events.some((e) => e.kind === 'skillShot'), 'Hitting lit top lane from launch should score Skill Shot');
  assert.ok(game.score >= 500);
});

test('every table ramp and loop/orbit is reachable from a cradle on at least one flipper', () => {
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    let hitRamp = false;
    let hitOrbit = false;
    for (const side of ['left', 'right']) {
      for (let releaseMs = 150; releaseMs <= 520; releaseMs += 15) {
        if (hitRamp && hitOrbit) break;
        const game = createGame(tableId, 'classic', { seed: 7 });
        const b = game.world.balls[0];
        game.world.plungerBall = null;
        game.phase = 'playing';
        b.gate = true;
        game.world.flippers[side].a = FLIP_UP;
        game.world.flippers[side].up = true;

        const L = flipperLine(side, FLIP_UP);
        b.x = L.p.x + (L.q.x - L.p.x) * 0.55;
        b.y = L.p.y - 58;
        b.vx = 0;
        b.vy = 120;

        runSteps(game, Math.round(1.35 / STEP), { left: side === 'left', right: side === 'right' });
        runSteps(game, Math.round((releaseMs / 1000) / STEP));

        for (let i = 0; i < Math.round(2.3 / STEP); i++) {
          game.frameEvents = [];
          const ev = stepFixed(game, { left: side === 'left' && i < 30, right: side === 'right' && i < 30 });
          if (ev.some((e) => e.kind === 'ramp')) hitRamp = true;
          if (ev.some((e) => e.kind === 'orbit')) hitOrbit = true;
        }
      }
    }
    assert.equal(hitRamp, true, `${tableId}: ramp must be reachable from a flipper cradle`);
    assert.equal(hitOrbit, true, `${tableId}: orbit/loop must be reachable from a flipper cradle`);
  }
});
