import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  STEP,
  R,
  XL,
  WALL_T,
  LANE_X,
  XC,
  createRng,
  mirrorX,
  closestOnSeg,
} from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { measureClassicRange as measureClassicRangeModel } from './bots.mjs';
import { TABLE_IDS, TABLE_LIST } from '../../web/js/tables/index.js';
import {
  TOTAL_JOURNEY_DAYS,
  LEG_TIMEOUT_DAYS_LOST,
  FIX_MOVE_PERIOD,
  JOURNEY_STOPS,
  REFORM_IDS,
  DETOUR_IDS,
  FIX_IDS,
  STAMP_POSITIONS,
} from '../../web/js/tables/eighty.js';
import {
  TABLE_MISSIONS,
  FINALE_CLASSIC_DURATION,
  createMissionState,
  handleMissionEvent,
  stepMissionTimers,
} from '../../web/js/missions.js';
import { STRINGS, t, formatFinaleSummary } from '../../web/js/i18n.js';
import { createAudio } from '../../web/js/audio.js';
import { insertTopScore, TOP_SCORE_LIMIT } from '../../web/js/storage.js';
import { drawEightyDynamic } from '../../web/js/tables/eighty-draw.js';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

/** Bot reading per-table flipper spec (geo.flippers.pivots & len). */
function makeTableBot() {
  const st = { left: 0, right: 0, cool: { left: 0, right: 0 } };
  return (g) => {
    const inp = {};
    const fSpec = g.world.geo.flippers;
    const pivots = fSpec.pivots;
    const reach = (fSpec.len || 90) + 10;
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
        if (dx > -5 && dx < reach && b.y > p.y - 75 && b.y < p.y + 8 && b.vy > -30) {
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

test('Around the World in 80 Days is registered after Moby-Dick with own geometry, lower third, clean wireforms, distant Fix spots, and monotonic skill shot', () => {
  assert.deepEqual(TABLE_IDS, ['lantern', 'tide', 'atlas', 'alice', 'moby', 'eighty']);
  assert.equal(TABLE_LIST.length, 6);
  assert.equal(TABLE_LIST[5].id, 'eighty');

  const eighty = createGame('eighty', 'classic', { seed: 1 }).world.geo;
  for (const otherId of ['lantern', 'tide', 'atlas', 'alice', 'moby']) {
    const other = createGame(otherId, 'classic', { seed: 1 }).world.geo;
    const sameLower =
      eighty.flippers.pivots.left.x === other.flippers.pivots.left.x &&
      eighty.flippers.pivots.left.y === other.flippers.pivots.left.y &&
      eighty.flippers.len === other.flippers.len &&
      eighty.flippers.rest === other.flippers.rest;
    assert.equal(sameLower, false, `Eighty Days lower third must differ from ${otherId}`);
  }

  // Outlane channel & entry post >= 31 u
  const post = eighty.circles.find((c) => c.id === 'outpost-left');
  const guide = eighty.segs.find((s) => s.kind === 'guide' && s.a[0] === post.x && s.a[1] === post.y);
  const chanW = post.x - guide.t - (XL + WALL_T);
  const postW = post.x - post.r - (XL + WALL_T);
  assert.ok(chanW >= 31, `Eighty outlane channel must be >= 31 u, got ${chanW.toFixed(1)} u`);
  assert.ok(postW >= 31, `Eighty outlane post clearance must be >= 31 u, got ${postW.toFixed(1)} u`);

  // Wireform Railway Ramp: area <= 15%, 0% overlap with bumpers/scoop/Fix targets
  assert.equal(eighty.ramps.length, 1);
  const ramp = eighty.ramps[0];
  assert.equal(ramp.id, 'railwayRamp');
  const areaPct = ((ramp.totalLen * ramp.halfWidth * 2) / 445000) * 100;
  assert.ok(areaPct <= 15, `Railway Ramp area must be <= 15%, got ${areaPct.toFixed(1)}%`);

  const checkPts = [
    ...eighty.circles.filter((c) => c.kind === 'bumper').map((c) => ({ x: c.x, y: c.y, r: c.r, id: c.id })),
    ...eighty.scoops.map((s) => ({ x: s.x, y: s.y, r: s.r, id: s.id })),
  ];
  for (const pt of checkPts) {
    for (const rail of [ramp.leftRail, ramp.rightRail]) {
      for (let i = 0; i < rail.length - 1; i++) {
        const c = closestOnSeg(pt.x, pt.y, rail[i][0], rail[i][1], rail[i + 1][0], rail[i + 1][1]);
        const clearance = Math.hypot(pt.x - c.x, pt.y - c.y) - pt.r - 2.7;
        assert.ok(clearance > 0, `${pt.id} overlaps railwayRamp rail (clearance=${clearance.toFixed(1)} u)`);
      }
    }
  }

  // Detective Fix wandering spots: 3 distinct positions >= 120 u apart and clear of ramp mouth & rails
  const fixTargets = eighty.standTargets.filter((tg) => tg.bank === 'detectiveFix');
  assert.equal(fixTargets.length, 3);
  const fixCenters = fixTargets.map((tg) => [(tg.a[0] + tg.b[0]) * 0.5, (tg.a[1] + tg.b[1]) * 0.5]);
  for (let i = 0; i < fixCenters.length; i++) {
    for (let j = i + 1; j < fixCenters.length; j++) {
      const dist = Math.hypot(fixCenters[i][0] - fixCenters[j][0], fixCenters[i][1] - fixCenters[j][1]);
      assert.ok(dist >= 120, `Fix positions ${i} and ${j} must be >= 120 u apart, got ${dist.toFixed(1)} u`);
    }
    // Must not cover Railway Ramp entry mouth or rails
    const clEntry = closestOnSeg(fixCenters[i][0], fixCenters[i][1], ramp.entry.x0, ramp.entry.y, ramp.entry.x1, ramp.entry.y);
    const dEntry = Math.hypot(fixCenters[i][0] - clEntry.x, fixCenters[i][1] - clEntry.y);
    assert.ok(dEntry >= 45, `Fix spot ${i} too close to Railway Ramp mouth (${dEntry.toFixed(1)} u)`);
    for (const rail of [ramp.leftRail, ramp.rightRail]) {
      for (let k = 0; k < rail.length - 1; k++) {
        for (const pt of [fixTargets[i].a, fixTargets[i].b, fixCenters[i]]) {
          const c = closestOnSeg(pt[0], pt[1], rail[k][0], rail[k][1], rail[k + 1][0], rail[k + 1][1]);
          const dRail = Math.hypot(pt[0] - c.x, pt[1] - c.y);
          assert.ok(dRail >= 16, `Fix spot ${i} overlaps Railway Ramp rail (${dRail.toFixed(1)} u)`);
        }
      }
    }
  }

  // Monotonic skill shot plunger bands (2 -> 1 -> 0 -> orbit, >= 0.15 per lane, 0 dead spots)
  const outcomes = [];
  for (let idx = 0; idx <= 34; idx++) {
    const p = 0.15 + idx * 0.025;
    const g = createGame('eighty', 'classic', { seed: 3 });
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
    assert.notEqual(out, null, `eighty: plunger dead spot at pull ${p.toFixed(3)}`);
    outcomes.push({ p, out });
  }
  for (let i = 1; i < outcomes.length; i++) {
    assert.ok(outcomes[i].out <= outcomes[i - 1].out, `eighty: non-monotonic plunger at p=${outcomes[i].p.toFixed(3)}`);
  }
  for (const lane of [2, 1, 0]) {
    const span = outcomes.filter((o) => o.out === lane).length * 0.025;
    assert.ok(span >= 0.15, `eighty: lane ${lane} band must be >= 0.15, got ${span.toFixed(3)}`);
  }
});

test('Around the World in 80 Days reachability from a cradle: railwayRamp, steamerOrbit, dateLine, kiouniScoop, reformClub, and detours each >= 3 distinct 20 ms windows', (tCtx) => {
  const fSpec = createGame('eighty', 'classic', { seed: 7 }).world.geo.flippers;
  const best = {
    railwayRamp: 0,
    steamerOrbit: 0,
    dateLine: 0,
    kiouniScoop: 0,
    reformClub: 0,
    detours: 0,
  };

  for (const side of ['left', 'right']) {
    const g0 = createGame('eighty', 'classic', { seed: 7 });
    const b0 = g0.world.balls[0];
    g0.world.plungerBall = null;
    g0.phase = 'playing';
    b0.gate = true;
    g0.world.flippers[side].a = fSpec.up;
    g0.world.flippers[side].up = true;
    b0.x = side === 'left' ? 92 : mirrorX(92);
    b0.y = 770;
    b0.vx = 0;
    b0.vy = 200;
    runSteps(g0, Math.round(1.0 / STEP), { [side]: true });
    const sx = b0.x;
    const sy = b0.y;

    const wins = {
      railwayRamp: new Set(),
      steamerOrbit: new Set(),
      dateLine: new Set(),
      kiouniScoop: new Set(),
      reformClub: new Set(),
      detours: new Set(),
    };
    for (let d = 0; d <= 520; d += 5) {
      const g = createGame('eighty', 'classic', { seed: 7 });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      g.world.flippers[side].a = fSpec.up;
      g.world.flippers[side].up = true;
      b.x = sx;
      b.y = sy;
      b.vx = 0;
      b.vy = 0;

      runSteps(g, Math.round((d / 1000) / STEP), {});
      const bucket = Math.floor(d / 20);
      for (let i = 0; i < Math.round(2.5 / STEP); i++) {
        g.frameEvents = [];
        const ev = stepFixed(g, { [side]: i < 36 });
        for (const e of ev) {
          if (e.kind === 'ramp' && e.id === 'railwayRamp') wins.railwayRamp.add(bucket);
          if (e.kind === 'orbit' && e.side === 'left') wins.steamerOrbit.add(bucket);
          if (e.kind === 'orbit' && e.side === 'right') wins.dateLine.add(bucket);
          if (e.kind === 'scoop' && e.id === 'kiouniScoop') wins.kiouniScoop.add(bucket);
          if (e.kind === 'target' && e.bank === 'reformClub') wins.reformClub.add(bucket);
          if (e.kind === 'dropTarget' && e.bank === 'detours') wins.detours.add(bucket);
        }
        if (ev.some((e) => e.kind === 'drain')) break;
      }
    }
    for (const k of Object.keys(best)) {
      best[k] = Math.max(best[k], wins[k].size);
    }
  }

  tCtx.diagnostic(`Eighty cradle 20ms windows: ${JSON.stringify(best)}`);
  assert.ok(best.railwayRamp >= 3, `railwayRamp windows must be >= 3, got ${best.railwayRamp}`);
  assert.ok(best.steamerOrbit >= 3, `steamerOrbit windows must be >= 3, got ${best.steamerOrbit}`);
  assert.ok(best.dateLine >= 3, `dateLine windows must be >= 3, got ${best.dateLine}`);
  assert.ok(best.kiouniScoop >= 3, `kiouniScoop windows must be >= 3, got ${best.kiouniScoop}`);
  assert.ok(best.reformClub >= 3, `reformClub targets windows must be >= 3, got ${best.reformClub}`);
  assert.ok(best.detours >= 3, `detours drop targets windows must be >= 3, got ${best.detours}`);
});

test('Journey Map logic: 9 book stops, each leg lights a different shot, Classic-only real-play leg timers cost days without ending journey, Calm has no timers/no days lost, Date Line gives a day back', () => {
  // 1. 9 stops in exact book order, every consecutive leg (including wrap 8 -> 1) uses a DIFFERENT shot!
  assert.equal(JOURNEY_STOPS.length, 9);
  assert.equal(STAMP_POSITIONS.length, 9);
  assert.deepEqual(
    JOURNEY_STOPS.map((s) => s.id),
    ['londonStart', 'suez', 'bombay', 'calcutta', 'hongKong', 'yokohama', 'sanFrancisco', 'newYork', 'londonReturn'],
  );
  const legShots = JOURNEY_STOPS.slice(1).map((s) => s.shot);
  for (let i = 0; i < legShots.length; i++) {
    const prev = legShots[(i - 1 + legShots.length) % legShots.length];
    assert.notEqual(legShots[i], prev, `Leg ${i + 1} (${legShots[i]}) must differ from previous leg (${prev})`);
  }
  const transports = new Set(JOURNEY_STOPS.slice(1).map((s) => s.transport));
  for (const req of ['train', 'steamer', 'elephant', 'sledge']) {
    assert.ok(transports.has(req), `Journey stops must include book transport: ${req}`);
  }

  // 2. Classic-only leg timers tick ONLY in real play time, cost days on expiry, and NEVER end the journey
  {
    const g = createGame('eighty', 'classic', { seed: 11 });
    stepFixed(g, {}); // initializes legTimer while on plunger ('ready')
    const initTimer = g.tableState.legTimer;
    assert.ok(initTimer > 15, 'Classic leg timer must initialize to a positive countdown');

    // Waiting on plunger ('ready'): legTimer must NOT tick!
    runSteps(g, Math.round(5.0 / STEP), {});
    assert.equal(g.tableState.legTimer, initTimer, 'Classic leg timer must not tick while waiting on plunger');
    assert.equal(g.tableState.daysLost, 0);

    // Returning pause ('returning'): legTimer must NOT tick!
    g.phase = 'returning';
    g.returnTimer = 2.0;
    runSteps(g, Math.round(1.0 / STEP), {});
    assert.equal(g.tableState.legTimer, initTimer, 'Classic leg timer must not tick during ball return');

    // Enter real play (ball cradled on raised left flipper) -> leg timer ticks down!
    const fSpec = g.world.geo.flippers;
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.world.flippers.left.a = fSpec.up;
    g.world.flippers.left.up = true;
    b.x = fSpec.pivots.left.x + 26;
    b.y = fSpec.pivots.left.y - 44;
    b.vx = 0;
    b.vy = 0;

    runSteps(g, Math.round(3.0 / STEP), { left: true });
    assert.ok(g.tableState.legTimer < initTimer - 2.5, 'Classic leg timer must tick down during real play');

    // Tilted: legTimer freezes!
    g.tilted = true;
    const tAtTilt = g.tableState.legTimer;
    runSteps(g, Math.round(0.3 / STEP), {});
    assert.equal(g.tableState.legTimer, tAtTilt, 'Classic leg timer must not tick while tilted');
    g.tilted = false;
    g.phase = 'playing';
    g.world.plungerBall = null;
    const b2 = g.world.balls[0];
    b2.gate = true;
    g.world.flippers.left.a = fSpec.up;
    g.world.flippers.left.up = true;
    b2.x = fSpec.pivots.left.x + 26;
    b2.y = fSpec.pivots.left.y - 44;
    b2.vx = 0;
    b2.vy = 0;

    // Let leg timer expire -> loses days (dial advances) but NEVER ends the journey or resets currentStop!
    const stopBefore = g.tableState.currentStop;
    const daysBefore = g.tableState.daysUsed;
    g.tableState.legTimer = 0.2;
    const ev = runSteps(g, Math.round(0.4 / STEP), { left: true });
    assert.equal(g.tableState.daysUsed, daysBefore + LEG_TIMEOUT_DAYS_LOST, 'Expired Classic leg must add lost days');
    assert.equal(g.tableState.daysLost, LEG_TIMEOUT_DAYS_LOST);
    assert.equal(g.tableState.currentStop, stopBefore, 'Expired leg must NEVER end or reset the journey');
    assert.ok(g.tableState.legTimer > 15, 'Expired leg timer must reset smoothly for continued play');
    assert.ok(ev.some((e) => e.kind === 'calendarTick'), 'Expired leg should emit calendarTick');

    // Date-Line Lane (right orbit) banks 1 day back when daysUsed > 0 (revealed at London — the book's twist!)
    const daysPreDateLine = g.tableState.daysUsed;
    assert.ok(daysPreDateLine > 0);
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'right' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.dateLineBanked, true, 'Crossing Date-Line Lane with daysUsed > 0 must bank 1 day back for London');
    assert.equal(g.tableState.daysUsed, daysPreDateLine, 'Date-Line day back stays hidden until revealed at London');
  }

  // 3. Calm mode: NO leg timers, NO days lost even after 60 s of real play!
  {
    const g = createGame('eighty', 'calm', { seed: 12 });
    const fSpec = g.world.geo.flippers;
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.world.flippers.left.a = fSpec.up;
    g.world.flippers.left.up = true;
    b.x = fSpec.pivots.left.x + 26;
    b.y = fSpec.pivots.left.y - 44;
    b.vx = 0;
    b.vy = 0;

    runSteps(g, Math.round(60.0 / STEP), { left: true });
    assert.equal(g.tableState.legTimer, null, 'Calm mode must have NO leg timer');
    assert.equal(g.tableState.daysLost, 0, 'Calm mode must NEVER lose days');
    assert.equal(g.tableState.daysUsed, 0, 'Calm mode dial must not advance from elapsed time');
  }

  // 4. Full circumnavigation through all 8 distinct leg shots stamps all 9 cities and returns to London!
  {
    const g = createGame('eighty', 'classic', { seed: 13 });
    const addScore = (p) => g.addScore(p);
    const noop = () => {};
    const seenLegs = [];
    for (let leg = 1; leg <= 8; leg++) {
      assert.equal(g.tableState.currentStop, leg);
      const shot = g.tableState.currentLegShot;
      seenLegs.push(shot);
      if (leg === 3) {
        // Calcutta: Kiouni Scoop then Railway Ramp
        g.tableEntry.onEvent(g, { kind: 'scoop', id: 'kiouniScoop' }, addScore, noop);
        g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, addScore, noop);
      } else if (leg === 5) {
        // Yokohama: full detour bank (all 3 drop targets)
        for (const id of DETOUR_IDS) {
          g.world.dropTargets[id] = true;
          g.tableEntry.onEvent(g, { kind: 'dropTarget', id, bank: 'detours' }, addScore, noop);
        }
      } else if (leg === 6) {
        // San Francisco: Steamer Orbit then Date Line
        g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, noop);
        g.tableEntry.onEvent(g, { kind: 'orbit', side: 'right' }, addScore, noop);
      } else if (shot === 'railwayRamp') {
        g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, addScore, noop);
      } else if (shot === 'steamerOrbit') {
        g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, noop);
      }
    }
    assert.equal(g.tableState.legsCompleted, 8);
    assert.equal(g.tableState.journeysCompleted, 1, 'Completing all 8 legs must finish circumnavigation back in London');
    assert.equal(g.tableState.daysSavedByDateLine, 1, 'Crossing Date Line on SF leg reveals 1 day back at London');
    assert.equal(g.tableState.currentStop, 1, 'Next journey starts smoothly at Suez (London start stamped)');
    assert.equal(g.tableState.stamps[0], true);
    assert.equal(seenLegs.length, 8);
  }
});

test('Full Steam 3-ball multiball, Passepartout Detours earned save (20/20 escapes), Detective Fix wandering, scoop angled kickout, zero-autoNudge trap check, audio', () => {
  // 1. 3 locks in Kiouni Scoop -> Full Steam 3-ball multiball with jackpots on Railway Ramp & Steamer Orbit
  {
    const g = createGame('eighty', 'classic', { seed: 21 });
    const sc = g.world.geo.scoops[0];
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;

    for (let lock = 1; lock <= 3; lock++) {
      b.scoopId = null;
      b.scoopCool = 0;
      delete g.world.scoopBusy[sc.id];
      b.x = sc.x;
      b.y = sc.y;
      b.vx = 0;
      b.vy = 0;
      runSteps(g, 5);
    }
    assert.equal(g.tableState.fullSteamMultiball, true, '3 locks must start Full Steam Multiball');
    assert.ok(g.tableState.multiballSaverLeft >= 9.5, 'Full Steam Multiball must arm ~10 s saver');
    runSteps(g, Math.round(1.1 / STEP), { left: true, right: true });
    assert.equal(g.world.balls.length, 3, 'Full Steam Multiball must have 3 balls in play');

    const jp0 = g.tableState.multiballJackpotsScored;
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.multiballJackpotsScored, jp0 + 1, 'Railway Ramp must award Full Steam Jackpot');
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.multiballJackpotsScored, jp0 + 2, 'Steamer Orbit must award Full Steam Jackpot');
  }

  // 2. Lock #3 at Finale readyStart must NOT spawn 4 balls and must preserve banked locks
  {
    const g = createGame('eighty', 'classic', { seed: 22 });
    const sc = g.world.geo.scoops[0];
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.tableState.locks = 2;
    g.missions.rankIndex = 4;
    g.missions.completedRanks = 5;
    g.missions.phase = 'readyStart';

    b.x = sc.x;
    b.y = sc.y;
    b.vx = 0;
    b.vy = 0;
    const ev = runSteps(g, 8);
    assert.equal(g.missions.phase, 'finale');
    assert.equal(g.tableState.fullSteamMultiball, false);
    assert.equal(g.tableState.locks, 2);
    assert.equal(ev.filter((e) => e.kind === 'multiballStart').length, 0);
    assert.equal(g.world.balls.length + g.pendingLaunches, 2, 'Finale must have exactly 2 balls total');
  }

  // 3. Passepartout's Detours (3 drop targets) -> Classic earned outlane save (1 use, 20/20 escapes both sides)
  {
    const g = createGame('eighty', 'classic', { seed: 23 });
    for (const id of DETOUR_IDS) {
      g.world.dropTargets[id] = true;
      g.tableEntry.onEvent(g, { kind: 'dropTarget', id, bank: 'detours' }, (p) => g.addScore(p), () => {});
    }
    assert.equal(g.tableState.detourSaveLit, true, 'Completing 3 Detour drop targets must arm Classic outlane save');

    for (const side of ['left', 'right']) {
      let escaped = 0;
      for (let s = 1; s <= 20; s++) {
        const gEsc = createGame('eighty', 'classic', { seed: s });
        const bEsc = gEsc.world.balls[0];
        gEsc.world.plungerBall = null;
        gEsc.phase = 'playing';
        bEsc.gate = true;
        gEsc.tableState.detourSaveLit = true;
        gEsc.tableState.detourSaveTimer = 60;
        const ox = gEsc.world.geo.circles.find((c) => c.id === 'outpost-left').x;
        bEsc.x = side === 'left' ? 42 : mirrorX(42);
        bEsc.y = 700 + s * 2;
        bEsc.vx = 0;
        bEsc.vy = 250;
        let saved = false;
        let reOutlane = false;
        let prevY = bEsc.y;
        for (let i = 0; i < Math.round(4.0 / STEP); i++) {
          gEsc.frameEvents = [];
          gEsc.ballSaverLeft = 0;
          const ev = stepFixed(gEsc, {});
          if (ev.some((e) => e.kind === 'outlaneSave')) {
            if (saved) reOutlane = true;
            saved = true;
          }
          const bb = gEsc.world.balls[0];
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
          if (saved && bb && bb.y < 520) break;
        }
        if (saved && !reOutlane) escaped++;
      }
      assert.equal(escaped, 20, `Eighty earned ${side} outlane save must escape 20/20 times, got ${escaped}/20`);
    }
  }

  // 4. Detective Fix wanders in real play time only and awards delay bonus + Classic leg timer boost
  {
    const g = createGame('eighty', 'classic', { seed: 24 });
    stepFixed(g, {});
    const p0 = g.tableState.fixPos;
    runSteps(g, Math.round((FIX_MOVE_PERIOD + 1) / STEP), {}); // still on plunger ('ready')
    assert.equal(g.tableState.fixPos, p0, 'Fix must not move while waiting on plunger');

    const b = g.world.balls[0];
    const fSpec = g.world.geo.flippers;
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.world.flippers.left.a = fSpec.up;
    g.world.flippers.left.up = true;
    b.x = fSpec.pivots.left.x + 26;
    b.y = fSpec.pivots.left.y - 44;
    b.vx = 0;
    b.vy = 0;

    runSteps(g, Math.round((FIX_MOVE_PERIOD + 0.2) / STEP), { left: true });
    assert.notEqual(g.tableState.fixPos, p0, 'Fix must wander after FIX_MOVE_PERIOD of real play');

    const posBefore = g.tableState.fixPos;
    g.tableState.legTimer = 10;
    const scoreBefore = g.score;
    g.tableEntry.onEvent(g, { kind: 'target', id: FIX_IDS[posBefore], bank: 'detectiveFix', x: 266, y: 404 }, (p) => g.addScore(p), () => {});
    assert.ok(g.score > scoreBefore, 'Hitting Detective Fix must award delay bonus');
    assert.ok(g.tableState.legTimer > 12, 'Delaying Detective Fix in Classic must add time to active leg');
    assert.notEqual(g.tableState.fixPos, posBefore, 'Fix moves to a new position when delayed');
  }

  // 5. Kiouni Scoop ejects at an angle with re-capture cooldown (no loop back into same hole)
  {
    const g = createGame('eighty', 'classic', { seed: 25 });
    const sc = g.world.geo.scoops[0];
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.x = sc.x;
    b.y = sc.y;
    b.vx = 0;
    b.vy = 0;
    let scoopHits = 0;
    let ejectVx = 0;
    for (let i = 0; i < Math.round(2.2 / STEP); i++) {
      g.frameEvents = [];
      const ev = stepFixed(g, {});
      for (const e of ev) {
        if (e.kind === 'scoop' && e.id === 'kiouniScoop') scoopHits++;
        if (e.kind === 'scoopEject') {
          ejectVx = b.vx;
          assert.ok(b.scoopCool > g.world.time + 0.9, 'Kiouni Scoop must set re-capture cooldown');
        }
      }
    }
    assert.ok(Math.abs(ejectVx) >= 120, `Kiouni Scoop must eject at an angle, got vx=${ejectVx.toFixed(1)}`);
    assert.equal(scoopHits, 1, 'Ball must not immediately loop back into Kiouni Scoop');
  }

  // 6. Trap check over 20 seeds of real bot play: ZERO autoNudge events, maxStill <= 2.4 s, 0 resets!
  for (let s = 1; s <= 20; s++) {
    const g = createGame('eighty', 'calm', { seed: 600 + s });
    const bot = makeTableBot();
    const r = createRng(s * 37);
    const stillTime = Object.create(null);
    let maxStill = 0;
    let autoNudges = 0;

    const steps = Math.round(35 / STEP);
    for (let i = 0; i < steps; i++) {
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
        if (Math.hypot(b.vx, b.vy) < 25) {
          stillTime[b.id] = (stillTime[b.id] || 0) + STEP;
          if (stillTime[b.id] > maxStill) maxStill = stillTime[b.id];
        } else {
          stillTime[b.id] = 0;
        }
      }
    }
    assert.equal(autoNudges, 0, `Seed ${600 + s}: expected 0 autoNudge events, got ${autoNudges}`);
    assert.ok(maxStill <= 2.4, `Seed ${600 + s}: ball still for ${maxStill.toFixed(2)} s (> 2.4 s)`);
    assert.equal(g.world.resets, 0, `Seed ${600 + s}: expected 0 resets, got ${g.world.resets}`);
  }

  // 7. Bespoke Eighty Days audio events synthesize cleanly
  const origWin = globalThis.window;
  let oscCount = 0;
  let noiseCount = 0;
  class FakeAC {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.state = 'running';
      this.destination = {};
    }
    createGain() {
      return {
        gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
    createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: { value: 1000, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} },
        Q: { value: 1 },
        connect() {},
      };
    }
    createBuffer(ch, len) {
      return { getChannelData: () => new Float32Array(len) };
    }
    createBufferSource() {
      return {
        buffer: null,
        connect() {},
        start() {
          noiseCount++;
        },
        stop() {},
      };
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: { value: 440, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() {
          oscCount++;
        },
        stop() {},
      };
    }
  }
  globalThis.window = { AudioContext: FakeAC };
  try {
    const audio = createAudio(true);
    audio.setTable('eighty');
    audio.unlock();
    audio.handleEvents([
      { kind: 'steamWhistle' },
      { kind: 'railClack' },
      { kind: 'shipHorn' },
      { kind: 'calendarTick' },
      { kind: 'elephantTrumpet' },
      { kind: 'cityFanfare' },
    ]);
    assert.ok(oscCount >= 12 && noiseCount >= 4, `Expected rich Eighty audio synthesis, got osc=${oscCount} noise=${noiseCount}`);
  } finally {
    globalThis.window = origWin;
  }
});

test('Around the World in 80 Days 5 story ranks, shared A Day to Spare finale, top-5 per mode, nl+en strings, and zero hot-air balloons', () => {
  const def = TABLE_MISSIONS.eighty;
  const keys = [
    'table.eighty.name',
    'table.eighty.tagline',
    'table.eighty.mechanic',
    def.storyKey,
    def.modeStartGoalKey,
    def.finaleStartGoalKey,
    def.finale.titleKey,
    def.finale.goalKey,
    def.finale.summaryKey,
    def.finale.summaryKeyOne,
    ...JOURNEY_STOPS.map((s) => s.cityKey),
    ...def.ranks.flatMap((r) => [r.titleKey, r.goalKey]),
  ];
  for (const k of keys) {
    assert.ok(STRINGS.en[k] && STRINGS.en[k].length > 0, `Missing en key: ${k}`);
    assert.ok(STRINGS.nl[k] && STRINGS.nl[k].length > 0, `Missing nl key: ${k}`);
  }
  for (const r of def.ranks) {
    for (const lang of ['en', 'nl']) {
      const goal = t(lang, r.goalKey);
      assert.ok(goal.includes(' '), `${lang} ${r.goalKey} must be a readable instruction`);
      assert.ok(goal.length <= 36, `${lang} ${r.goalKey} too long (${goal.length}): "${goal}"`);
    }
  }

  // Strictly NO balloon anywhere in strings or table code!
  const forbidden = /balloon|luchtballon|heteluchtballon/i;
  for (const lang of ['en', 'nl']) {
    for (const [k, v] of Object.entries(STRINGS[lang])) {
      assert.equal(forbidden.test(v), false, `Forbidden balloon word in ${lang}[${k}]: "${v}"`);
    }
  }
  for (const filePath of ['web/js/tables/eighty.js', 'web/js/tables/eighty-draw.js']) {
    const src = fs.readFileSync(new URL(`../../${filePath}`, import.meta.url), 'utf8');
    assert.equal(forbidden.test(src), false, `Forbidden balloon word found in ${filePath}`);
  }

  // 5 ranks in exact story order -> A Day to Spare Finale
  const ms = createMissionState('eighty', 'classic');

  // Rank 1: The Wager (3 Reform Club card-table targets)
  assert.equal(handleMissionEvent(ms, { kind: 'target', id: 'RC1', bank: 'reformClub' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'target', id: 'RC2', bank: 'reformClub' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'target', id: 'RC3', bank: 'reformClub' }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' }).rank, 2);

  // Rank 2: Suez to Bombay (2 steamer orbits)
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'left' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'left' }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' }).rank, 3);

  // Rank 3: The Elephant (Kiouni scoop then Railway Ramp)
  assert.equal(handleMissionEvent(ms, { kind: 'ramp', id: 'railwayRamp' }), null, 'Rank 3 requires Kiouni first');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'ramp', id: 'railwayRamp' }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' }).rank, 4);

  // Rank 4: The Pacific (2 steamer orbits and the date-line lane)
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'left' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'left' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'right' }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' }).rank, 5);

  // Rank 5: Across America (3 railway ramps)
  assert.equal(handleMissionEvent(ms, { kind: 'ramp', id: 'railwayRamp' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'ramp', id: 'railwayRamp' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'ramp', id: 'railwayRamp' }).type, 'missionComplete');

  // Finale: A Day to Spare (30-45 s Classic shared finale, jackpots on Railway Ramp & Date-Line Lane)
  const finStart = handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' });
  assert.equal(finStart.type, 'finaleStart');
  assert.ok(ms.timer >= 30 && ms.timer <= 45, `Finale timer must be 30-45 s, got ${ms.timer}`);
  assert.equal(handleMissionEvent(ms, { kind: 'ramp', id: 'railwayRamp' }).type, 'finaleJackpot');
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'right' }).type, 'finaleJackpot');
  const finEnd = stepMissionTimers(ms, FINALE_CLASSIC_DURATION + 1, true);
  assert.equal(finEnd.type, 'finaleEnd');
  assert.equal(ms.cycle, 2);

  // Closing summary line in en and nl
  const sumEn = formatFinaleSummary('en', 2, 6500, {
    summaryKey: def.finale.summaryKey,
    summaryKeyOne: def.finale.summaryKeyOne,
  });
  const sumNl = formatFinaleSummary('nl', 2, 6500, {
    summaryKey: def.finale.summaryKey,
    summaryKeyOne: def.finale.summaryKeyOne,
  });
  assert.ok(sumEn.includes('Phileas Fogg') && sumEn.includes('wager'), `Unexpected en summary: "${sumEn}"`);
  assert.ok(sumNl.includes('Phileas Fogg') && sumNl.includes('weddenschap'), `Unexpected nl summary: "${sumNl}"`);

  // Top-5 per mode check
  let top = [];
  for (let i = 1; i <= 7; i++) {
    top = insertTopScore(top, { initials: 'FOG', score: i * 1500 }, TOP_SCORE_LIMIT).list;
  }
  assert.equal(top.length, 5);
  assert.equal(top[0].score, 10500);
});

test('80 Days R6b: real 80-day wager (won / lost / calm), single London stamp on ring, no Kiouni lock farming, and unclamped menu card subtitles', () => {
  // 1. Legs total ~70 days so timeouts genuinely matter
  const legSum = JOURNEY_STOPS.reduce((acc, s) => acc + s.legDays, 0);
  assert.ok(legSum >= 66 && legSum <= 74, `Journey leg days must total ~70 days, got ${legSum}`);

  const finishVoyage = (g, emitLabel = () => {}) => {
    const addScore = (p) => g.addScore(p);
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, addScore, emitLabel); // 1 Suez
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, emitLabel); // 2 Bombay
    g.tableEntry.onEvent(g, { kind: 'scoop', id: 'kiouniScoop' }, addScore, emitLabel); // 3 Calcutta step 0
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, addScore, emitLabel); // 3 Calcutta step 1
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, emitLabel); // 4 Hong Kong
    for (const id of DETOUR_IDS) {
      g.world.dropTargets[id] = true;
      g.tableEntry.onEvent(g, { kind: 'dropTarget', id, bank: 'detours' }, addScore, emitLabel); // 5 Yokohama
    }
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, emitLabel); // 6 SF step 0
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'right' }, addScore, emitLabel); // 6 SF step 1
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, addScore, emitLabel); // 7 New York
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, emitLabel); // 8 London
  };

  // 2a. Classic WAGER WON (<= 80 days): big bonus + lights Finale shortcut (next Rank 5 needs 1 shot less!)
  {
    const g = createGame('eighty', 'classic', { seed: 601 });
    const labels = [];
    const sBefore = g.score;
    finishVoyage(g, (k, pts) => labels.push({ k, pts }));
    assert.ok(g.tableState.daysUsed <= TOTAL_JOURNEY_DAYS, `Expected <= 80 days, got ${g.tableState.daysUsed}`);
    assert.equal(g.tableState.wagersWon, 1);
    assert.equal(g.tableState.wagersLost, 0);
    assert.equal(g.tableState.lastWagerResult, 'won');
    assert.equal(g.tableState.finaleShortcutLit, true, 'Winning wager must light Finale shortcut');
    const wonLbl = labels.find((l) => l.k === 'label.wagerWon');
    assert.ok(wonLbl && wonLbl.pts >= 2400, 'Wager won must emit big bonus label');
    assert.ok(g.score > sBefore + 5000);

    // Starting Rank 5 consumes finaleShortcutLit -> Rank 5 starts at 1/3 and needs only 2 ramps (1 shot less)!
    g.missions.rankIndex = 3;
    g.missions.completedRanks = 4;
    g.missions.phase = 'readyStart';
    g.notifyMissionEvent({ kind: 'scoop', id: 'kiouniScoop' });
    assert.equal(g.missions.rankIndex, 4, 'Should now be on Rank 5');
    assert.equal(g.missions.progress, 1, 'Finale shortcut must spot 1 shot on Rank 5');
    assert.equal(g.tableState.finaleShortcutLit, false, 'Finale shortcut must be consumed on Rank 5 start');
    g.notifyMissionEvent({ kind: 'ramp', id: 'railwayRamp' });
    assert.equal(g.missions.progress, 2);
    g.notifyMissionEvent({ kind: 'ramp', id: 'railwayRamp' });
    assert.equal(g.missions.phase, 'readyStart', 'Rank 5 completes in 2 shots instead of 3 thanks to Wager shortcut');
    assert.equal(g.missions.completedRanks, 5);
  }

  // 2b. Classic WAGER LOST (> 80 days via timeouts): gentle consolation, NO Finale shortcut, NO penalty
  {
    const g = createGame('eighty', 'classic', { seed: 602 });
    const labels = [];
    // Simulate 7 leg timeouts (+14 days -> 70 + 14 - 1 Date Line = 83 days > 80)
    g.tableState.daysUsed = 14;
    g.tableState.daysLost = 14;
    finishVoyage(g, (k, pts) => labels.push({ k, pts }));
    assert.ok(g.tableState.daysUsed > TOTAL_JOURNEY_DAYS, `Expected > 80 days, got ${g.tableState.daysUsed}`);
    assert.equal(g.tableState.wagersWon, 0);
    assert.equal(g.tableState.wagersLost, 1);
    assert.equal(g.tableState.lastWagerResult, 'lost');
    assert.equal(g.tableState.finaleShortcutLit, false, 'Losing wager must NOT light Finale shortcut');
    const lostLbl = labels.find((l) => l.k === 'label.wagerLost');
    assert.ok(lostLbl && lostLbl.pts > 0 && lostLbl.pts < 1200, 'Wager lost must award gentle consolation');
    assert.ok(STRINGS.en['label.wagerLost'].toLowerCase().includes('journey'));
  }

  // 2c. Calm mode: NO timers, NO penalty, ALWAYS wins the wager gently
  {
    const g = createGame('eighty', 'calm', { seed: 603 });
    const labels = [];
    finishVoyage(g, (k, pts) => labels.push({ k, pts }));
    assert.equal(g.tableState.legTimer, null, 'Calm mode must have no leg timers');
    assert.equal(g.tableState.daysLost, 0, 'Calm mode must lose 0 days');
    assert.equal(g.tableState.wagersWon, 1, 'Calm mode must always win the wager gently');
    assert.equal(g.tableState.wagersLost, 0);
    assert.ok(labels.some((l) => l.k === 'label.wagerWonCalm'));
  }

  // 3. London shown ONCE on the route ring (start & finish share the same stamp position & single 'LON' drawn)
  assert.equal(STAMP_POSITIONS[0].x, STAMP_POSITIONS[8].x, 'London start & finish X must coincide');
  assert.equal(STAMP_POSITIONS[0].y, STAMP_POSITIONS[8].y, 'London start & finish Y must coincide');
  {
    const g = createGame('eighty', 'classic', { seed: 604 });
    const drawnTexts = [];
    const noop = () => {};
    const mockCtx = new Proxy(
      {
        fillText(txt) {
          drawnTexts.push(String(txt));
        },
        measureText: () => ({ width: 20 }),
      },
      {
        get: (obj, prop) => (prop in obj ? obj[prop] : noop),
        set: (obj, prop, val) => {
          obj[prop] = val;
          return true;
        },
      },
    );
    const spr = { warm: {}, sea: {}, lantern: {} };
    drawEightyDynamic(mockCtx, g, 1 / 60, 1.0, false, spr, {});
    const lonCount = drawnTexts.filter((txt) => txt === 'LON').length;
    assert.equal(lonCount, 1, `Route ring must draw 'LON' exactly ONCE, got ${lonCount} (${drawnTexts.join(',')})`);
  }

  // 4. No Kiouni lock farming: mission-start Kiouni visits on Ranks 1..5 readyStart NEVER increment locks
  for (let rankIdx = 0; rankIdx < 5; rankIdx++) {
    const g = createGame('eighty', 'classic', { seed: 610 + rankIdx });
    g.missions.rankIndex = rankIdx;
    g.missions.completedRanks = rankIdx + 1;
    g.missions.phase = 'readyStart';
    g.tableState.locks = 2; // one short of Full Steam Multiball!
    g.tableEntry.onEvent(g, { kind: 'scoop', id: 'kiouniScoop', x: 382, y: 504 }, (p) => g.addScore(p), () => {});
    assert.equal(
      g.tableState.locks,
      2,
      `Mission-start Kiouni visit at rankIndex=${rankIdx} readyStart must NOT increment locks`,
    );
    assert.equal(
      g.tableState.fullSteamMultiball,
      false,
      `Mission-start Kiouni visit at rankIndex=${rankIdx} readyStart must NOT start Full Steam Multiball`,
    );
  }

  // 5. Menu card subtitles at 390x844: no 1-line clamp/ellipsis in app.css & concise taglines in en + nl
  const css = fs.readFileSync(new URL('../../web/app.css', import.meta.url), 'utf8');
  const tagBlocks = [...css.matchAll(/\.table-card__tagline\s*\{([^}]*)\}/g)];
  assert.ok(tagBlocks.length >= 2, 'Expected base and phone .table-card__tagline rules');
  for (const m of tagBlocks) {
    assert.equal(/-webkit-line-clamp\s*:\s*1\b/i.test(m[1]), false, 'Table card subtitle must not clamp to 1 line');
    assert.equal(/white-space\s*:\s*nowrap/i.test(m[1]), false, 'Table card subtitle must not use nowrap');
    assert.equal(/text-overflow\s*:\s*ellipsis/i.test(m[1]), false, 'Table card subtitle must not clip with ellipsis');
  }
  for (const tid of TABLE_IDS) {
    for (const lang of ['en', 'nl']) {
      const sub = STRINGS[lang][`table.${tid}.tagline`];
      assert.ok(sub && sub.length <= 50, `${lang} tagline for ${tid} too long (${sub?.length}): "${sub}"`);
    }
  }
});

/** Run whole-game Classic balance measurement on a 40-seed range (cap 1500 s per game). */
function measureClassicRange(seedStart, count) {
  let tableOutlane = 0;
  let tableDrains = 0;
  let armedSteps = 0;
  let playSteps = 0;
  let totalFinales = 0;
  const lives = [];
  const ranksCompletedList = [];
  const MAX_GAME_SEC = 1500;

  for (let s = seedStart; s < seedStart + count; s++) {
    const g = createGame('eighty', 'classic', { seed: s });
    const bot = makeTableBot();
    const r = createRng(s * 13);
    const ox = g.world.geo.circles.find((c) => c.id === 'outpost-left').x;
    let zone = 'centre';
    let t0 = 0;
    let ranksCompleted = 0;
    const prevY = Object.create(null);

    const maxSteps = Math.round(MAX_GAME_SEC / STEP);
    for (let i = 0; i < maxSteps; i++) {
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
          zone = b.x < ox + 2 || (b.x > mirrorX(ox) - 2 && b.x < LANE_X) ? 'outlane' : 'centre';
        }
        prevY[b.id] = b.y;
      }
      for (const e of ev) {
        if (e.kind === 'missionComplete') ranksCompleted++;
        if (e.kind === 'finaleStart') totalFinales++;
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
    ranksCompletedList.push(ranksCompleted);
  }
  lives.sort((a, b) => a - b);
  ranksCompletedList.sort((a, b) => a - b);
  return {
    drains: tableDrains,
    outlaneRatio: tableDrains > 0 ? tableOutlane / tableDrains : 0,
    medianLife: lives[lives.length >> 1] || 0,
    armedRatio: playSteps > 0 ? armedSteps / playSteps : 0,
    medianRanks: ranksCompletedList[ranksCompletedList.length >> 1] || 0,
    finalesPerGame: totalFinales / count,
  };
}

test('Around the World in 80 Days balance (two disjoint 40-seed whole-game Classic ranges + Calm finale & score/min vs other tables)', (tCtx) => {
  const rA = measureClassicRange(101, 40);
  const rB = measureClassicRange(501, 40);

  tCtx.diagnostic(
    `classic eighty A (101..140): drains=${rA.drains} outlane=${(rA.outlaneRatio * 100).toFixed(1)}% lifeMed=${rA.medianLife.toFixed(1)}s armed=${(rA.armedRatio * 100).toFixed(1)}% ranksMed=${rA.medianRanks} finales/g=${rA.finalesPerGame.toFixed(2)}`,
  );
  tCtx.diagnostic(
    `classic eighty B (501..540): drains=${rB.drains} outlane=${(rB.outlaneRatio * 100).toFixed(1)}% lifeMed=${rB.medianLife.toFixed(1)}s armed=${(rB.armedRatio * 100).toFixed(1)}% ranksMed=${rB.medianRanks} finales/g=${rB.finalesPerGame.toFixed(2)}`,
  );

  // Calm bot play: EQUAL windows (8 seeds x 8 min) for ALL 6 tables so score/min comparison is unbiased!
  const CALM_SEEDS = 8;
  const CALM_MINS = 8;
  const eightyFinales = [];
  let eightyScoreSum = 0;
  for (let s = 201; s < 201 + CALM_SEEDS; s++) {
    const g = createGame('eighty', 'calm', { seed: s });
    const bot = makeTableBot();
    const r = createRng(s * 17);
    let finStarts = 0;
    const steps = Math.round((CALM_MINS * 60) / STEP);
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
    eightyScoreSum += g.score / CALM_MINS;
    eightyFinales.push((finStarts * 10) / CALM_MINS);
  }
  const eightyScorePerMin = eightyScoreSum / CALM_SEEDS;
  eightyFinales.sort((a, b) => a - b);
  const eightyMedFinales = eightyFinales[eightyFinales.length >> 1];
  const eightyMeanFinales = eightyFinales.reduce((a, b) => a + b, 0) / eightyFinales.length;

  const otherScores = {};
  for (const tid of ['lantern', 'tide', 'atlas', 'alice', 'moby']) {
    let sum = 0;
    for (let s = 201; s < 201 + CALM_SEEDS; s++) {
      const g = createGame(tid, 'calm', { seed: s });
      const bot = makeTableBot();
      const r = createRng(s * 17);
      const steps = Math.round((CALM_MINS * 60) / STEP);
      for (let i = 0; i < steps; i++) {
        const inp = bot(g);
        if (g.phase === 'ready') {
          inp.pull = i % 200 < 60;
          inp.pullAmount = 0.2 + r() * 0.6;
        }
        g.frameEvents = [];
        stepFixed(g, inp);
      }
      sum += g.score / CALM_MINS;
    }
    otherScores[tid] = sum / CALM_SEEDS;
  }
  const otherMean =
    (otherScores.lantern + otherScores.tide + otherScores.atlas + otherScores.alice + otherScores.moby) / 5;
  const scoreDev = Math.abs(eightyScorePerMin - otherMean) / otherMean;

  tCtx.diagnostic(
    `calm (201..${200 + CALM_SEEDS}, ${CALM_MINS}m each): eighty score/min=${eightyScorePerMin.toFixed(0)} vs others mean=${otherMean.toFixed(0)} (L=${otherScores.lantern.toFixed(0)}, T=${otherScores.tide.toFixed(0)}, A=${otherScores.atlas.toFixed(0)}, Al=${otherScores.alice.toFixed(0)}, M=${otherScores.moby.toFixed(0)}, dev=${(scoreDev * 100).toFixed(1)}%); eighty finales/10m med=${eightyMedFinales.toFixed(2)} mean=${eightyMeanFinales.toFixed(2)}`,
  );

  for (const [label, res] of [
    ['range 101..140', rA],
    ['range 501..540', rB],
  ]) {
    assert.ok(
      res.medianLife >= 45 && res.medianLife <= 90,
      `eighty ${label} median ball life must be 45-90 s, got ${res.medianLife.toFixed(1)} s`,
    );
    assert.ok(
      res.outlaneRatio >= 0.42 && res.outlaneRatio <= 0.53,
      `eighty ${label} outlane share must be 42-53%, got ${(res.outlaneRatio * 100).toFixed(1)}%`,
    );
    assert.ok(
      res.armedRatio <= 0.25,
      `eighty ${label} armed save must be <= 25%, got ${(res.armedRatio * 100).toFixed(1)}%`,
    );
    assert.ok(
      res.medianRanks >= 3,
      `eighty ${label} classic median ranks completed must be >= 3, got ${res.medianRanks}`,
    );
    assert.ok(
      res.finalesPerGame >= 0.2,
      `eighty ${label} classic finales must be >= 0.2/game, got ${res.finalesPerGame.toFixed(2)}`,
    );
  }
  assert.ok(
    eightyMeanFinales >= 1.0,
    `eighty calm finales must be >= 1 per 10 bot-min, got mean=${eightyMeanFinales.toFixed(2)} med=${eightyMedFinales.toFixed(2)}`,
  );
  assert.ok(
    scoreDev <= 0.20,
    `eighty calm score/min (${eightyScorePerMin.toFixed(0)}) must be within +-20% of other tables mean (${otherMean.toFixed(0)}), got ${(scoreDev * 100).toFixed(1)}%`,
  );

  // Multi-bot robustness floors under the other two bot models (A and C, 40 seeds 101..140)
  for (const altModel of ['A', 'C']) {
    const alt = measureClassicRangeModel('eighty', 101, 40, altModel, 1500);
    tCtx.diagnostic(
      `classic eighty bot ${altModel} (101..140): drains=${alt.drains} outlane=${(alt.outlaneRatio * 100).toFixed(1)}% lifeMed=${alt.medianLife.toFixed(1)}s`,
    );
    assert.ok(
      alt.medianLife >= 25,
      `eighty (bot ${altModel}): classic median ball life must be >= 25 s, got ${alt.medianLife.toFixed(1)} s`,
    );
    assert.ok(
      alt.outlaneRatio >= 0.25 && alt.outlaneRatio <= 0.70,
      `eighty (bot ${altModel}): classic outlane share must be 25-70%, got ${(alt.outlaneRatio * 100).toFixed(1)}%`,
    );
  }
});
