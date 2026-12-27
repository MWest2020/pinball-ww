import test from 'node:test';
import assert from 'node:assert/strict';

import { STEP, R, createBall, closestOnSeg } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import {
  WHALE_HALF_LEN,
  WHALE_RADIUS,
  WHALE_LANE,
  WHALE_SOUND_TIME,
  GAM_SHIPS,
  whalePoseAt,
} from '../../web/js/tables/moby.js';
import { SHIP_FLAG_STYLES, drawMobyDynamic } from '../../web/js/tables/moby-draw.js';
import {
  handleMissionEvent,
  stepMissionTimers,
  createMissionState,
  getActiveGoalShots,
} from '../../web/js/missions.js';
import { STRINGS } from '../../web/js/i18n.js';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

// 1a. HIGH — Whale contact: real impact (vin > ~40), single global cooldown (~0.6 s),
// no repeated hits while resting/grazing, dives on scoring hit in finale,
// zeroes velocity outside real play and eases to a stop instead of freezing mid-frame.
test('r5b-1a: whale requires real impact (vin > 40), global ~0.6 s cooldown, no graze multi-hits, dives in finale, zeroes velocity & eases on non-play', () => {
  // (i) Ball resting/grazing gently on top of surfaced moving whale must NOT score repeatedly
  {
    const g = createGame('moby', 'classic', { seed: 501 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.tableState.whaleSurfaced = true;
    g.tableState.whaleTimer = 6.0;
    g.tableState.whalePhase = 0.0;
    const pose = whalePoseAt(0.0);
    // Place ball gently touching the whale's top back with ~0 relative normal speed
    b.x = pose.x;
    b.y = pose.y - WHALE_RADIUS - R - 0.5;
    b.vx = pose.vx;
    b.vy = 5;
    const ev = runSteps(g, Math.round(1.3 / STEP));
    const hits = ev.filter((e) => e.kind === 'whaleHit').length;
    assert.equal(hits, 0, `Resting/grazing ball on whale back must score 0 hits, got ${hits}`);
    assert.equal(g.tableState.whaleHits, 0);
  }

  // (ii) Single global cooldown (~0.6 s) across ALL balls
  {
    const g = createGame('moby', 'classic', { seed: 502 });
    const b1 = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b1.gate = true;
    g.tableState.whaleSurfaced = true;
    g.tableState.whaleTimer = 6.0;
    g.tableState.whalePhase = 0.0;
    const pose = whalePoseAt(0.0);
    // Sync capsule first
    b1.x = 254;
    b1.y = 700;
    b1.vx = 0;
    b1.vy = 0;
    stepFixed(g, {});

    // Ball 1 hits whale strongly at t = 0
    const cap = g.world.kinematicCapsules[0];
    b1.x = (cap.a[0] + cap.b[0]) * 0.5 - 10;
    b1.y = (cap.a[1] + cap.b[1]) * 0.5 + WHALE_RADIUS + R + 2;
    b1.vx = 0;
    b1.vy = -480;
    const ev1 = runSteps(g, 12);
    assert.equal(ev1.filter((e) => e.kind === 'whaleHit').length, 1, 'First strong hit should score');

    // Ball 2 hits whale strongly only 0.2 s later -> blocked by ~0.6 s global cooldown!
    const b2 = createBall(
      (cap.a[0] + cap.b[0]) * 0.5 + 10,
      (cap.a[1] + cap.b[1]) * 0.5 + WHALE_RADIUS + R + 2,
      0,
      -480,
    );
    b2.gate = true;
    g.world.balls.push(b2);
    runSteps(g, Math.round(0.15 / STEP));
    // Reposition b2 for direct impact at ~0.2 s
    const cap2 = g.world.kinematicCapsules[0];
    b2.x = (cap2.a[0] + cap2.b[0]) * 0.5 + 8;
    b2.y = (cap2.a[1] + cap2.b[1]) * 0.5 + WHALE_RADIUS + R + 2;
    b2.vx = 0;
    b2.vy = -520;
    const ev2 = runSteps(g, 12);
    assert.equal(
      ev2.filter((e) => e.kind === 'whaleHit').length,
      0,
      'Second ball hitting within 0.6 s global cooldown must NOT score',
    );
  }

  // (iii) Whale dives after a scoring hit in the Finale
  {
    const g = createGame('moby', 'classic', { seed: 503 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.missions.rankIndex = 4;
    g.missions.completedRanks = 5;
    g.missions.phase = 'readyStart';
    g.notifyMissionEvent({ kind: 'scoop', id: 'whaleboats' });
    assert.equal(g.missions.phase, 'finale');
    g.tableState.whaleSurfaced = true;
    g.tableState.whaleTimer = 6.0;
    b.x = 254;
    b.y = 700;
    stepFixed(g, {});

    const cap = g.world.kinematicCapsules[0];
    b.x = (cap.a[0] + cap.b[0]) * 0.5;
    b.y = (cap.a[1] + cap.b[1]) * 0.5 + WHALE_RADIUS + R + 2;
    b.vx = 0;
    b.vy = -540;
    const ev = runSteps(g, 16);
    assert.equal(ev.filter((e) => e.kind === 'whaleHit').length, 1);
    assert.equal(g.tableState.whaleSurfaced, false, 'Whale must dive after a scoring hit in the Finale');
    assert.equal(g.world.kinematicCapsules[0].active, false, 'Whale capsule must deactivate immediately on dive');
  }

  // (iv) Velocity zeroed outside real play (plunger & tilt) + eases smoothly to a stop instead of 1-frame freeze
  {
    const g = createGame('moby', 'classic', { seed: 504 });
    // On initial plunger ('ready'), velocity must be 0
    stepFixed(g, {});
    assert.equal(g.tableState.whaleVx, 0, 'Whale vx must be 0 on plunger');
    assert.equal(g.tableState.whaleVy, 0, 'Whale vy must be 0 on plunger');
    assert.equal(g.world.kinematicCapsules[0].vx, 0, 'Whale capsule vx must be 0 on plunger');
    assert.equal(g.world.kinematicCapsules[0].vy, 0, 'Whale capsule vy must be 0 on plunger');

    // Enter real play so whale swims
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.x = 254;
    b.y = 700;
    b.vx = 0;
    b.vy = -100;
    g.tableState.whalePhase = 0.0; // peak horizontal speed
    runSteps(g, Math.round(0.2 / STEP));
    assert.ok(Math.abs(g.world.kinematicCapsules[0].vx) > 25, 'Whale should be actively swimming in real play');

    // Now tilt -> capsule velocity must immediately be 0, and whale eases smoothly to a stop (doesn't freeze mid-frame)
    g.tilted = true;
    const xAtTilt = g.tableState.whaleX;
    stepFixed(g, {});
    assert.equal(g.world.kinematicCapsules[0].vx, 0, 'Whale capsule vx must be 0 while tilted');
    assert.equal(g.world.kinematicCapsules[0].vy, 0, 'Whale capsule vy must be 0 while tilted');
    assert.equal(g.tableState.whaleVx, 0, 'Whale state vx must be 0 while tilted');
    assert.equal(g.tableState.whaleVy, 0, 'Whale state vy must be 0 while tilted');

    runSteps(g, Math.round(0.25 / STEP));
    const xAfterCoast = g.tableState.whaleX;
    assert.ok(
      Math.abs(xAfterCoast - xAtTilt) > 1.0,
      `Whale should ease gently to a stop instead of freezing in 1 frame (moved ${Math.abs(xAfterCoast - xAtTilt).toFixed(2)} u)`,
    );
    // After ease completes (~0.6 s total), whale is completely stopped
    runSteps(g, Math.round(0.5 / STEP));
    const xStopped1 = g.tableState.whaleX;
    runSteps(g, Math.round(0.3 / STEP));
    assert.equal(g.tableState.whaleX, xStopped1, 'Whale must come completely to rest after easing');
  }
});

// 1b. HIGH — Lock #3 at Finale readyStart must not spawn 4 balls; ball counts include pendingLaunches.
test('r5b-1b: lock #3 at finale readyStart does not spawn 4 balls and multiball/finale counts include pendingLaunches', () => {
  const g = createGame('moby', 'classic', { seed: 510 });
  const sc = g.world.geo.scoops[0];
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  g.tableState.locks = 2;
  g.missions.rankIndex = 4;
  g.missions.completedRanks = 5;
  g.missions.phase = 'readyStart';

  // Drop ball into whaleboats saucer when locks===2 and finale is readyStart
  b.x = sc.x;
  b.y = sc.y;
  b.vx = 0;
  b.vy = 0;
  const ev = runSteps(g, 8);
  assert.equal(g.missions.phase, 'finale', 'Saucer should start Finale');
  assert.equal(g.tableState.whaleMultiball, false, 'Saucer at finale readyStart must NOT start Whaleboats Multiball');
  assert.equal(g.tableState.locks, 2, 'Banked boat locks must remain 2 when starting Finale');
  assert.equal(ev.filter((e) => e.kind === 'multiballStart').length, 0, 'No duplicate multiballStart fanfare');
  assert.equal(
    g.world.balls.length + g.pendingLaunches,
    2,
    `Finale must have exactly 2 balls total (in-play + pending), got ${g.world.balls.length} + ${g.pendingLaunches}`,
  );

  // Also verify pendingLaunches is respected when starting multiball/finale
  const g2 = createGame('moby', 'classic', { seed: 511 });
  g2.world.plungerBall = null;
  g2.phase = 'playing';
  g2.world.balls[0].gate = true;
  g2.pendingLaunches = 1; // 1 ball in play + 1 already pending = 2 balls
  g2.missions.rankIndex = 4;
  g2.missions.completedRanks = 5;
  g2.missions.phase = 'readyStart';
  g2.notifyMissionEvent({ kind: 'scoop', id: 'whaleboats' });
  assert.equal(
    g2.world.balls.length + g2.pendingLaunches,
    2,
    `Finale must count pendingLaunches and stay at 2 balls, got ${g2.world.balls.length} + ${g2.pendingLaunches}`,
  );
});

// 1c. MED — Missions must not count rejected whale hits; Rank 4 candles sync lights & 20 s window does not reset per hit.
test('r5b-1c: missions ignore rejected whale hits; Rank 4 candles sync lights to progress & 20 s window starts on hit 1 without resetting', () => {
  // (i) Sounded whale hit rejected by table must NOT count for Rank 5 or Finale
  {
    const g = createGame('moby', 'classic', { seed: 520 });
    g.world.plungerBall = null;
    g.phase = 'playing';
    g.world.balls[0].gate = true;
    g.missions.rankIndex = 4; // Rank 5: The Chase
    g.missions.completedRanks = 4;
    g.missions.phase = 'active';
    g.missions.progress = 0;
    g.missions.target = 3;
    g.tableState.whaleSurfaced = false;

    const ev = { kind: 'whaleHit', x: 230, y: 420 };
    g.tableEntry.onEvent(g, ev, (p) => g.addScore(p), () => {});
    assert.equal(ev.rejected, true, 'Table must flag whaleHit as rejected when not surfaced');
    g.notifyMissionEvent(ev);
    assert.equal(g.missions.progress, 0, 'Rank 5 must NOT count a whaleHit rejected by the table');
  }

  // (ii) Rank 4 ("The Candles"): lights match mission progress & 20 s window does NOT reset on hit 2
  {
    const g = createGame('moby', 'classic', { seed: 521 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.x = 254;
    b.y = 700;
    b.vx = 0;
    b.vy = 0;

    // Pre-light bumpers & set reset timer before Rank 4 starts
    g.tableState.corposantsLit = [true, true, false];
    g.tableState.corposantResetTimer = 1.5;

    // Start Rank 4 via mode-start scoop
    g.missions.rankIndex = 2;
    g.missions.completedRanks = 3;
    g.missions.phase = 'readyStart';
    g.notifyMissionEvent({ kind: 'scoop', id: 'whaleboats' });
    assert.equal(g.missions.rankIndex, 3, 'Should be on Rank 4 (The Candles)');
    assert.deepEqual(g.tableState.corposantsLit, [false, false, false], 'Starting Rank 4 must reset corposant lights');

    // Hit bumper 0 at t = 0
    const ev0 = { kind: 'bumper', index: 0, x: 168, y: 260 };
    g.tableEntry.onEvent(g, ev0, (p) => g.addScore(p), () => {});
    g.notifyMissionEvent(ev0);
    stepFixed(g, {});
    assert.equal(g.missions.progress, 1);
    assert.deepEqual(g.tableState.corposantsLit, [true, false, false]);
    assert.ok(g.missions.comboTimer > 19.5 && g.missions.comboTimer <= 20.0, 'First hit starts 20 s window');

    // Advance 12 s of real play (keep ball safely cradled or hold timer via stepMissionTimers + stepMobyTable)
    stepMissionTimers(g.missions, 12.0, true);
    assert.ok(g.missions.comboTimer > 7.5 && g.missions.comboTimer < 8.5, '12 s elapsed -> ~8 s remaining');

    // Hit bumper 1 at t = 12 s -> must NOT reset 20 s timer back to 20 s!
    const ev1 = { kind: 'bumper', index: 1, x: 256, y: 254 };
    g.tableEntry.onEvent(g, ev1, (p) => g.addScore(p), () => {});
    g.notifyMissionEvent(ev1);
    stepFixed(g, {});
    assert.equal(g.missions.progress, 2);
    assert.deepEqual(g.tableState.corposantsLit, [true, true, false], 'Lights must match 2/3 Rank 4 progress');
    assert.ok(
      g.missions.comboTimer < 9.0,
      `20 s window must NOT reset on hit 2 (got ${g.missions.comboTimer.toFixed(2)} s remaining)`,
    );

    // Advance 9 more seconds -> total 21 s from hit 1 -> Rank 4 resets to 0 AND lights turn off!
    stepMissionTimers(g.missions, 9.0, true);
    stepFixed(g, {});
    assert.equal(g.missions.progress, 0, 'Rank 4 must reset once original 20 s window expires');
    assert.deepEqual(g.tableState.corposantsLit, [false, false, false], 'Lights must clear when Rank 4 times out');
  }
});

// 1d. LOW — Extra-ball label only when really granted; meaningful gam reward when EB already used;
// whaleWantSurface cleared when Finale starts with whale already surfaced.
test('r5b-1d: gam extra-ball label only when granted, meaningful bonus after EB used, and whaleWantSurface cleared if already surfaced', () => {
  // (i) Classic Gam completion when extra ball already earned: no extra-ball label, meaningful bonus >= 1000 + save
  {
    const g = createGame('moby', 'classic', { seed: 530 });
    g.extraBallEarned = true;
    g.totalBalls = 4;
    const labels = [];
    for (let i = 0; i < GAM_SHIPS.length - 1; i++) {
      g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, (p) => g.addScore(p), (k) => labels.push(k));
    }
    const scoreBefore8 = g.score;
    labels.length = 0;
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'right' }, (p) => g.addScore(p), (k) => labels.push(k));

    assert.equal(g.totalBalls, 4, 'Must not grant a second extra ball');
    assert.equal(g.tableState.gamSaveLit, true, 'Must still arm earned outlane save');
    assert.ok(g.score - scoreBefore8 >= 1000, `Expected meaningful Gam bonus >= 1000 when EB used, got ${g.score - scoreBefore8}`);
    for (const k of labels) {
      const en = (STRINGS.en[k] || '').toLowerCase();
      assert.equal(en.includes('extra ball'), false, `Label "${k}" ("${en}") must NOT mention extra ball when already earned`);
    }
  }

  // (ii) Classic Gam completion when extra ball NOT yet earned: grants EB and emits extra-ball label
  {
    const g = createGame('moby', 'classic', { seed: 531 });
    const labels = [];
    for (let i = 0; i < GAM_SHIPS.length; i++) {
      g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, (p) => g.addScore(p), (k) => labels.push(k));
    }
    assert.equal(g.extraBallEarned, true);
    assert.equal(g.totalBalls, 4);
    assert.ok(labels.includes('label.gamFleetClassic'), 'Should emit gamFleetClassic when EB is really granted');
  }

  // (iii) whaleWantSurface cleared when Finale starts with whale already surfaced
  {
    const g = createGame('moby', 'classic', { seed: 532 });
    g.world.plungerBall = null;
    g.phase = 'playing';
    g.world.balls[0].gate = true;
    g.tableState.whaleSurfaced = true;
    g.missions.rankIndex = 4;
    g.missions.completedRanks = 5;
    g.missions.phase = 'readyStart';
    g.notifyMissionEvent({ kind: 'scoop', id: 'whaleboats' });
    assert.equal(
      g.tableState.whaleWantSurface,
      false,
      'whaleWantSurface must be false when Finale starts with whale already surfaced',
    );
  }
});

// 1e. Scripted whale ride / pinch stress test (no trap, no autoNudge, no OOB, no graze spam)
test('r5b-1e: scripted whale ride and pinch scenarios produce zero autoNudges, zero resets, and no repeated grazing hits', () => {
  const phases = [-1.4, -0.7, 0.0, 0.7, 1.4, Math.PI];
  for (let pi = 0; pi < phases.length; pi++) {
    const phase = phases[pi];
    const g = createGame('moby', 'classic', { seed: 540 + pi });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.tableState.whaleSurfaced = true;
    g.tableState.whaleTimer = 6.0;
    g.tableState.whalePhase = phase;
    const pose = whalePoseAt(phase);

    // Drop ball gently directly onto the whale's upper back (ride scenario)
    b.x = pose.x + (pi % 2 === 0 ? -12 : 12);
    b.y = pose.y - WHALE_RADIUS - R - 2;
    b.vx = pose.vx * 0.5;
    b.vy = 10;

    const ev = runSteps(g, Math.round(2.8 / STEP));
    const autoNudges = ev.filter((e) => e.kind === 'autoNudge').length;
    const whaleHits = ev.filter((e) => e.kind === 'whaleHit').length;
    assert.equal(autoNudges, 0, `Ride phase ${phase}: expected 0 autoNudges, got ${autoNudges}`);
    assert.equal(g.world.resets, 0, `Ride phase ${phase}: expected 0 resets`);
    assert.ok(whaleHits <= 1, `Ride phase ${phase}: expected <= 1 whaleHit from gentle drop/ride, got ${whaleHits}`);
  }
});

// 2. Quality invariants: grand whale (~130x36 u, ~400 pts), smooth turnarounds, 8 distinct flag hues,
// Masthead Ramp return clear off right Gam Orbit entrance, and alternating Whale <-> Doubloon Finale.
test('r5b-2: grand whale (~130x36 u, ~400 pts), smooth turnarounds, 8 distinct flags, clear right orbit, alternating Finale', () => {
  // Grand whale dimensions (~130 x 36 u)
  const totalLen = 2 * (WHALE_HALF_LEN + WHALE_RADIUS);
  const totalThick = 2 * WHALE_RADIUS;
  assert.ok(totalLen >= 120 && totalLen <= 140, `Whale length should be ~130 u, got ${totalLen}`);
  assert.ok(totalThick >= 34 && totalThick <= 40, `Whale thickness should be ~36 u, got ${totalThick}`);

  // Smooth turnaround facing (no single-step 180 deg snap!)
  let maxDeltaFacing = 0;
  let prevFacing = whalePoseAt(0).facing;
  for (let i = 1; i <= 1000; i++) {
    const p = (i * WHALE_LANE.omega * STEP) % (Math.PI * 2);
    const f = whalePoseAt(p).facing;
    maxDeltaFacing = Math.max(maxDeltaFacing, Math.abs(f - prevFacing));
    prevFacing = f;
  }
  assert.ok(
    maxDeltaFacing < 0.05,
    `Whale turnaround facing must change smoothly per step (< 0.05), got max delta ${maxDeltaFacing.toFixed(4)}`,
  );

  // Whale normal hit worth ~400 pts
  {
    const g = createGame('moby', 'classic', { seed: 550 });
    const s0 = g.score;
    g.tableEntry.onEvent(g, { kind: 'whaleHit', x: 234, y: 422 }, (p) => g.addScore(p), () => {});
    assert.ok(g.score - s0 >= 380 && g.score - s0 <= 450, `Whale hit should be worth ~400, got ${g.score - s0}`);
  }

  // 8 distinct ship flag colours
  assert.equal(SHIP_FLAG_STYLES.length, 8);
  assert.equal(new Set(SHIP_FLAG_STYLES.map((s) => s.base)).size, 8, 'All 8 Gam ship flags must have distinct base colours');

  // Masthead Ramp return rail clear of right Gam Orbit entrance (y in 220..360 -> right rail <= 430, right orbit channel >= 438)
  {
    const geo = createGame('moby', 'classic', { seed: 551 }).world.geo;
    const ramp = geo.ramps[0];
    let maxRightRailInOrbitZone = 0;
    for (const pt of ramp.rightRail) {
      if (pt[1] >= 220 && pt[1] <= 360) {
        maxRightRailInOrbitZone = Math.max(maxRightRailInOrbitZone, pt[0]);
      }
    }
    assert.ok(
      maxRightRailInOrbitZone <= 432,
      `Masthead Ramp return rail must stay clear of right Gam Orbit (<= 432), got ${maxRightRailInOrbitZone.toFixed(1)}`,
    );
  }

  // Alternating Whale <-> Doubloon Finale (whale -> doubloon -> whale; duplicate whale rejected as jackpot)
  {
    const ms = createMissionState('moby', 'classic');
    ms.rankIndex = 4;
    ms.completedRanks = 5;
    ms.phase = 'readyStart';
    handleMissionEvent(ms, { kind: 'scoop', id: 'whaleboats' });
    assert.equal(ms.phase, 'finale');
    assert.deepEqual(getActiveGoalShots(ms), ['whale'], 'Finale must light Whale first');

    // Doubloon before Whale does not score alternating jackpot
    assert.equal(handleMissionEvent(ms, { kind: 'target', id: 'doubloon' }), null);

    // Whale scores jackpot #1 -> flips lit jackpot to Doubloon
    const jp1 = handleMissionEvent(ms, { kind: 'whaleHit' });
    assert.equal(jp1.type, 'finaleJackpot');
    assert.deepEqual(getActiveGoalShots(ms), ['doubloon'], 'After Whale jackpot, Doubloon must be lit');

    // Whale twice in a row does NOT score jackpot #2
    assert.equal(handleMissionEvent(ms, { kind: 'whaleHit' }), null);

    // Doubloon scores jackpot #2 -> flips lit jackpot back to Whale
    const jp2 = handleMissionEvent(ms, { kind: 'target', id: 'doubloon' });
    assert.equal(jp2.type, 'finaleJackpot');
    assert.deepEqual(getActiveGoalShots(ms), ['whale'], 'After Doubloon jackpot, Whale must be lit again');
  }
});

// r5d-moby-a: Surfaced whale must never cover the Masthead Ramp mouth or rails at ANY lane position,
// and Masthead Ramp remains reachable (>= 3 distinct 20 ms windows) from a cradle with whale surfaced at every lane position.
test('r5d-moby-a: surfaced whale clears Masthead Ramp mouth and rails at every lane position and ramp stays reachable from cradle', () => {
  const geo = createGame('moby', 'classic', { seed: 560 }).world.geo;
  const ramp = geo.ramps[0];
  assert.equal(ramp.id, 'mastheadRamp');

  // 1. Geometric clearance at 120 lane phases (entry mouth segment + every left/right rail segment)
  let minClearEntry = Infinity;
  let minClearRail = Infinity;
  for (let i = 0; i <= 120; i++) {
    const p = (Math.PI * 2 * i) / 120;
    const pose = whalePoseAt(p, WHALE_LANE.omega);
    const maxX = Math.max(pose.ax, pose.bx) + WHALE_RADIUS;
    assert.ok(
      maxX < ramp.entry.x0,
      `Whale outer right (${maxX.toFixed(1)}) overlaps ramp mouth (${ramp.entry.x0.toFixed(1)}) at p=${p.toFixed(2)}`,
    );
    for (const pt of [[ramp.entry.x0, ramp.entry.y], [ramp.entry.x1, ramp.entry.y]]) {
      const cl = closestOnSeg(pt[0], pt[1], pose.ax, pose.ay, pose.bx, pose.by);
      minClearEntry = Math.min(minClearEntry, Math.hypot(pt[0] - cl.x, pt[1] - cl.y) - WHALE_RADIUS);
    }
    for (const rail of [ramp.leftRail, ramp.rightRail]) {
      for (let ri = 0; ri < rail.length - 1; ri++) {
        for (const wEnd of [[pose.ax, pose.ay], [pose.bx, pose.by]]) {
          const cl = closestOnSeg(wEnd[0], wEnd[1], rail[ri][0], rail[ri][1], rail[ri + 1][0], rail[ri + 1][1]);
          minClearRail = Math.min(minClearRail, Math.hypot(wEnd[0] - cl.x, wEnd[1] - cl.y) - 5 - WHALE_RADIUS);
        }
      }
    }
  }
  assert.ok(minClearEntry >= 2 * R, `Expected entry clearance >= ${2 * R} u, got ${minClearEntry.toFixed(1)} u`);
  assert.ok(minClearRail >= 2 * R, `Expected rail clearance >= ${2 * R} u, got ${minClearRail.toFixed(1)} u`);

  // 2. Cradle reachability of Masthead Ramp WITH the whale surfaced at left, centre, and rightmost lane positions
  const fSpec = geo.flippers;
  const g0 = createGame('moby', 'classic', { seed: 7 });
  const b0 = g0.world.balls[0];
  g0.world.plungerBall = null;
  g0.phase = 'playing';
  b0.gate = true;
  g0.world.flippers.left.a = fSpec.up;
  g0.world.flippers.left.up = true;
  b0.x = 92;
  b0.y = 770;
  b0.vx = 0;
  b0.vy = 200;
  runSteps(g0, Math.round(1.0 / STEP), { left: true });
  const sx = b0.x;
  const sy = b0.y;

  for (const startPhase of [-Math.PI * 0.5, 0, Math.PI * 0.5]) {
    const wins = new Set();
    for (let d = 0; d <= 520; d += 5) {
      const g = createGame('moby', 'classic', { seed: 7 });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      g.tableState.whaleSurfaced = true;
      g.tableState.whaleTimer = 30;
      g.tableState.whalePhase = startPhase;
      const pose = whalePoseAt(startPhase);
      g.tableState.whaleX = pose.x;
      g.tableState.whaleY = pose.y;
      g.tableState.whaleAx = pose.ax;
      g.tableState.whaleAy = pose.ay;
      g.tableState.whaleBx = pose.bx;
      g.tableState.whaleBy = pose.by;
      g.world.flippers.left.a = fSpec.up;
      g.world.flippers.left.up = true;
      b.x = sx;
      b.y = sy;
      b.vx = 0;
      b.vy = 0;

      runSteps(g, Math.round((d / 1000) / STEP), {});
      const bucket = Math.floor(d / 20);
      for (let i = 0; i < Math.round(2.5 / STEP); i++) {
        g.frameEvents = [];
        const ev = stepFixed(g, { left: i < 36 });
        if (ev.some((e) => e.kind === 'ramp' && e.id === 'mastheadRamp')) {
          wins.add(bucket);
          break;
        }
        if (ev.some((e) => e.kind === 'drain')) break;
      }
    }
    assert.ok(
      wins.size >= 3,
      `Masthead Ramp must stay reachable (>= 3 windows) with whale surfaced at phase ${startPhase.toFixed(2)}, got ${wins.size}`,
    );
  }
});

// r5d-moby-b: Show each gam ship name ONCE, from i18n (no duplicate banner with hardcoded names in moby-draw.js).
test('r5d-moby-b: each gam ship name is shown once from i18n with no duplicate hardcoded draw banner', () => {
  for (const style of SHIP_FLAG_STYLES) {
    assert.equal('name' in style, false, 'SHIP_FLAG_STYLES must not carry hardcoded ship names');
  }

  const g = createGame('moby', 'classic', { seed: 561 });
  for (let i = 0; i < GAM_SHIPS.length; i++) {
    const shipId = GAM_SHIPS[i];
    const emitted = [];
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, (p) => g.addScore(p), (key, pts) => emitted.push({ key, pts }));
    const shipLabels = emitted.filter((e) => e.key.startsWith('ship.'));
    assert.equal(shipLabels.length, 1, `Orbit ${i + 1} must emit exactly one ship i18n label`);
    assert.equal(shipLabels[0].key, `ship.${shipId}`);
    assert.ok(STRINGS.en[shipLabels[0].key], `Missing en i18n string for ${shipLabels[0].key}`);
    assert.ok(STRINGS.nl[shipLabels[0].key], `Missing nl i18n string for ${shipLabels[0].key}`);
  }

  // Verify drawMobyDynamic does NOT render a second ship-name banner (only the whale sighting counter text)
  const drawnTexts = [];
  const fakeCtx = {
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() {},
    ellipse() {},
    fill() {},
    stroke() {},
    setLineDash() {},
    drawImage() {},
    measureText: () => ({ width: 40 }),
    fillText(txt) {
      drawnTexts.push(String(txt));
    },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  };
  const fakeSprites = { warm: {}, sea: {} };
  drawMobyDynamic(fakeCtx, g, 1 / 60, 1.0, false, fakeSprites, {});
  for (const txt of drawnTexts) {
    for (const bad of ['Town-Ho', 'Jeroboam', 'Virgin', 'Rose-bud', 'Samuel Enderby', 'Bachelor', 'Rachel', 'Delight']) {
      assert.equal(txt.includes(bad), false, `drawMobyDynamic must not draw duplicate ship banner "${txt}"`);
    }
  }
});
