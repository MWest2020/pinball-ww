import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  STEP,
  VMAX,
  R,
  XC,
  XL,
  LANE_X,
  DRAIN_Y,
  closestOnSeg,
  createRng,
  isOutside,
  stepPhysics,
  flipperLine,
} from '../../web/js/physics.js';
import { createGame, stepFixed, formatMiniBoardHud, getGameSnapshot } from '../../web/js/game.js';
import { createRenderer } from '../../web/js/render.js';
import {
  TRAIN_HITS_REQUIRED,
  TRAIN_VIADUCT_Y,
  CARRIAGE_DURATION_S,
  CARRIAGE_COMPLETE_BONUS,
  CARRIAGE_LUGGAGE_IDS,
  CARRIAGE_FIX_IDS,
  CARRIAGE_EXIT_KICK,
  CARRIAGE_FIX_MOVE_PERIOD,
  EIGHTY_TABLE,
} from '../../web/js/tables/eighty.js';
import { drawEightyCarriageDynamic, drawEightyTopTrain } from '../../web/js/tables/eighty-draw.js';
import { STRINGS, t } from '../../web/js/i18n.js';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

function makePlayingEighty(seed = 1001, mode = 'classic') {
  const g = createGame('eighty', mode, { seed });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  b.ridingLaunch = false;
  b.x = 200;
  b.y = 450;
  b.vx = 0;
  b.vy = 0;
  return g;
}

function makeMockCtx(rec = null) {
  const grad = { addColorStop() {} };
  const noop = () => {};
  return new Proxy(
    {
      globalAlpha: 1,
      shadowBlur: 0,
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
      createLinearGradient() {
        if (rec) rec.gradCalls++;
        return grad;
      },
      createRadialGradient() {
        if (rec) rec.gradCalls++;
        return grad;
      },
      measureText: (s) => ({ width: String(s || '').length * 7 }),
      drawImage(img, x, y, w, h) {
        if (rec) rec.drawImages.push({ img, x, y, w, h });
      },
      scale(sx, sy) {
        if (rec) rec.scales.push({ sx, sy });
      },
    },
    {
      get(target, prop) {
        return prop in target ? target[prop] : noop;
      },
      set(target, prop, val) {
        if (prop === 'shadowBlur' && val > 0 && rec) rec.shadowBlurUsed = true;
        target[prop] = val;
        return true;
      },
    },
  );
}

test('R10a #1: generic mini-board declaration, identical lower flippers, zero outlanes, freeze/restore of main state, and HUD banner', () => {
  const g = makePlayingEighty(1010, 'classic');
  const mainGeo = g.world.geo;
  const mainFlippers = mainGeo.flippers;

  assert.ok(EIGHTY_TABLE.miniBoards && EIGHTY_TABLE.miniBoards.carriage, 'Eighty must declare miniBoards.carriage');
  const mbDef = EIGHTY_TABLE.miniBoards.carriage;
  assert.equal(mbDef.durationS, CARRIAGE_DURATION_S);
  assert.ok(mbDef.holdDuration >= 0.6 && mbDef.holdDuration <= 0.8, 'Entry hold must be 0.6-0.8 s');

  // Set distinct main-board state to verify exact freeze & restore!
  g.score = 1234;
  g.topLanes = [true, false, true];
  g.skillActive = false;
  g.skillLane = 2;
  g.ballSaverLeft = 0.2;
  g.tableState.locks = 2;
  g.tableState.legTimer = 17.5;
  g.tableState.fixTimer = 4.2;
  g.tableState.detourSaveLit = true;
  g.tableState.detourSaveTimer = 5.0;
  g.missions.rankIndex = 2;
  g.missions.progress = 1;
  g.missions.hintTimer = 7.25;
  g.missions.playTime = 42.5;

  const snapBefore = {
    locks: g.tableState.locks,
    legTimer: g.tableState.legTimer,
    fixTimer: g.tableState.fixTimer,
    detourSaveLit: g.tableState.detourSaveLit,
    detourSaveTimer: g.tableState.detourSaveTimer,
    rankIndex: g.missions.rankIndex,
    progress: g.missions.progress,
    hintTimer: g.missions.hintTimer,
    playTime: g.missions.playTime,
    topLanes: [...g.topLanes],
    skillLane: g.skillLane,
  };

  // Trigger entry -> saucer-like hold (0.65 s)
  const res = g.enterMiniBoard('carriage', { holdPos: { x: 156, y: 204 } });
  assert.equal(res, 'entering');
  assert.equal(g.miniBoard.phase, 'entering');
  assert.equal(g.world.balls.length, 1);
  assert.equal(g.world.balls[0].scoopId, '__miniBoardHold');

  // Step through hold into active mini-board
  const enterEvs = runSteps(g, Math.round(0.75 / STEP), {});
  assert.ok(enterEvs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'carriage'), 'Must emit miniBoardEnter');
  assert.equal(g.miniBoard.phase, 'active');

  // Mini-board geometry uses EXACT same lower flippers as main board and has NO outlanes
  const miniGeo = g.world.geo;
  assert.equal(miniGeo.isMiniBoard, true);
  assert.equal(miniGeo.hasOutlanes, false);
  assert.deepEqual(miniGeo.flippers, mainFlippers, 'Mini-board lower flippers must match main table exactly');
  assert.deepEqual(miniGeo.extraFlippers, [], 'Mini-board must have only the 2 lower flippers');
  assert.equal(g.world.outlaneSaver, false);

  // HUD banner reports localized title, goal & countdown timer in en and nl
  const hudEn = formatMiniBoardHud(g, 'en', t);
  const hudNl = formatMiniBoardHud(g, 'nl', t);
  assert.ok(hudEn && hudEn.titleText.includes('Carriage') && hudEn.badgeText.endsWith(' s'));
  assert.ok(hudNl && hudNl.titleText.includes('treinwagon') && hudNl.badgeText.endsWith(' s'));

  // Play 2.5 seconds inside mini-board (ball cradled cleanly on raised left flipper so it stays active), add score, verify main state stays completely frozen!
  const mbBall = g.world.balls[0];
  g.world.flippers.left.a = miniGeo.flippers.up;
  g.world.flippers.left.up = true;
  mbBall.x = miniGeo.flippers.pivots.left.x + 26;
  mbBall.y = miniGeo.flippers.pivots.left.y - 44;
  mbBall.vx = 0;
  mbBall.vy = 0;
  runSteps(g, Math.round(2.5 / STEP), { left: true });
  assert.equal(g.miniBoard && g.miniBoard.phase, 'active', 'Mini-board should still be active after 2.5 s');
  g.addScore(500);
  assert.equal(g.tableState.locks, snapBefore.locks, 'Main locks must remain frozen during mini-board');
  assert.equal(g.tableState.legTimer, snapBefore.legTimer, 'Main legTimer must remain frozen during mini-board');
  assert.equal(g.tableState.fixTimer, snapBefore.fixTimer, 'Main fixTimer must remain frozen during mini-board');
  assert.equal(g.tableState.detourSaveTimer, snapBefore.detourSaveTimer, 'Main detourSaveTimer must remain frozen');
  assert.equal(g.missions.progress, snapBefore.progress, 'Main mission progress must remain frozen');
  assert.equal(g.missions.hintTimer, snapBefore.hintTimer, 'Main mission hintTimer must remain frozen');
  assert.equal(g.missions.playTime, snapBefore.playTime, 'Main mission playTime must remain frozen');

  // Snapshot includes miniBoard state
  const snap = getGameSnapshot(g);
  assert.ok(snap.miniBoard && snap.miniBoard.id === 'carriage' && snap.miniBoard.phase === 'active');

  // Let mini-board timer expire -> exits with reason 'timer' and restores exact main state + >= 1 s ball saver!
  g.miniBoard.timeLeft = 0.05;
  const exitEvs = runSteps(g, Math.round(0.8 / STEP), { left: true });
  assert.ok(
    exitEvs.some((e) => e.kind === 'miniBoardExit' && e.id === 'carriage' && e.reason === 'timer'),
    'Timer expiry must emit miniBoardExit reason=timer',
  );
  assert.equal(g.miniBoard, null);
  assert.equal(g.world.geo, mainGeo, 'Main geometry must be restored');
  assert.equal(g.score, 1234 + 500, 'Score earned in mini-board must carry over to main score');
  assert.deepEqual(g.topLanes, snapBefore.topLanes, 'Main topLanes must be restored');
  assert.equal(g.skillLane, snapBefore.skillLane, 'Main skillLane must be restored');
  assert.equal(g.tableState.locks, snapBefore.locks, 'Main locks must be restored');
  assert.ok(g.ballSaverLeft >= 0.95, `Return kickout must arm ~1 s ball saver, got ${g.ballSaverLeft}`);
  assert.equal(g.drains, 0, 'Mini-board exit must never count as a drain');
});

test('R10a #2: ball conservation (balls.length === 1 every step, zero resets/tunnels) through enter/exit for timer, drain, and complete', () => {
  for (const reason of ['timer', 'drain', 'complete']) {
    const g = makePlayingEighty(1020 + reason.length, 'classic');
    const initBallNum = g.ballNumber;
    const initDrains = g.drains;
    g.enterMiniBoard('carriage', { holdPos: { x: 156, y: 204 } });

    let entered = false;
    let exitedReason = null;
    let triggeredExit = false;

    for (let step = 0; step < Math.round(4.0 / STEP); step++) {
      g.frameEvents = [];
      const ev = stepFixed(g, {});
      // STRICT ball conservation on EVERY SINGLE STEP of enter, active, exit, and return!
      assert.equal(
        g.world.balls.length,
        1,
        `reason=${reason} step=${step}: expected exactly 1 ball, got ${g.world.balls.length}`,
      );
      const b = g.world.balls[0];
      assert.equal(Number.isFinite(b.x) && Number.isFinite(b.y), true, `reason=${reason}: ball position must be finite`);

      for (const e of ev) {
        if (e.kind === 'miniBoardEnter' && e.id === 'carriage') entered = true;
        if (e.kind === 'miniBoardExit' && e.id === 'carriage') exitedReason = e.reason;
      }

      if (entered && !triggeredExit && g.miniBoard && g.miniBoard.phase === 'active') {
        triggeredExit = true;
        if (reason === 'timer') {
          g.miniBoard.timeLeft = 0.04;
        } else if (reason === 'drain') {
          b.x = XC;
          b.y = DRAIN_Y + 6;
          b.vx = 0;
          b.vy = 320;
        } else if (reason === 'complete') {
          const addScore = (p) => g.addScore(p);
          const noop = () => {};
          g.miniBoard.def.onEvent(g, g.miniBoard, { kind: 'spinner', id: 'ticketPunch', speed: 500 }, addScore, noop);
          g.miniBoard.def.onEvent(g, g.miniBoard, { kind: 'target', id: CARRIAGE_FIX_IDS[0], bank: 'carriageFix' }, addScore, noop);
          g.miniBoard.def.onEvent(g, g.miniBoard, { kind: 'scoop', id: 'whistTable' }, addScore, noop);
        }
      }

      if (exitedReason) {
        // Verify deterministic return kickout into left inlane!
        const bOut = g.world.balls[0];
        assert.ok(Math.abs(bOut.x - CARRIAGE_EXIT_KICK.x) <= 2, `reason=${reason}: return X should match exitKick`);
        assert.ok(Math.abs(bOut.y - CARRIAGE_EXIT_KICK.y) <= 2, `reason=${reason}: return Y should match exitKick`);
        assert.equal(bOut.vx, CARRIAGE_EXIT_KICK.vx);
        assert.equal(bOut.vy, CARRIAGE_EXIT_KICK.vy);
        break;
      }
    }

    assert.equal(entered, true, `reason=${reason}: must enter mini-board`);
    assert.equal(exitedReason, reason, `reason=${reason}: must exit with reason ${reason}`);
    assert.equal(g.ballNumber, initBallNum, `reason=${reason}: must NEVER cost a ball`);
    assert.equal(g.drains, initDrains, `reason=${reason}: must NEVER increment main drains`);
    assert.equal(g.world.resets, 0, `reason=${reason}: expected 0 out-of-bounds resets during transfer`);
  }
});

test('R10a #3: multiball blocked inside mini-board, and mini-board trigger during multiball is deferred until single-ball play', () => {
  // 1. Multiball cannot start inside a mini-board
  {
    const g = makePlayingEighty(1030, 'classic');
    g.enterMiniBoard('carriage', { holdPos: { x: 156, y: 204 } });
    runSteps(g, Math.round(0.75 / STEP), {});
    assert.equal(g.miniBoard.phase, 'active');
    assert.equal(g.isTableMultiballBlocked(), true, 'Multiball must be blocked while mini-board is active');
    g.queueMultiball(2);
    assert.equal(g.pendingLaunches, 0, 'queueMultiball must be a no-op inside mini-board');
  }

  // 2. Triggering mini-board during multiball defers it until multiball finishes down to 1 active playfield ball
  {
    const g = makePlayingEighty(1031, 'classic');
    g.tableState.multiball = true;
    g.tableState.fullSteamMultiball = true;
    g.queueMultiball(1);
    runSteps(g, Math.round(0.6 / STEP), {});
    assert.ok(g.world.balls.length >= 2, 'Multiball must have >= 2 balls');

    const res = g.enterMiniBoard('carriage', { holdPos: { x: 156, y: 204 } });
    assert.equal(res, 'deferred', 'Triggering mini-board during multiball must defer it');
    assert.equal(g.miniBoard, null, 'Mini-board must NOT start while multiball is running');
    assert.equal(g.deferredMiniBoard && g.deferredMiniBoard.id, 'carriage');

    // End multiball cleanly down to 1 active ball on the main playfield
    g.world.balls = [g.world.balls[0]];
    g.world.balls[0].layer = 0;
    g.world.balls[0].scoopId = null;
    g.world.balls[0].gate = true;
    g.world.balls[0].x = 220;
    g.world.balls[0].y = 480;
    g.pendingLaunches = 0;
    g.tableState.multiball = false;
    g.tableState.fullSteamMultiball = false;

    const evs = runSteps(g, Math.round(0.8 / STEP), {});
    assert.equal(g.deferredMiniBoard, null, 'Deferred mini-board must be consumed');
    assert.ok(evs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'carriage'), 'Deferred mini-board must enter once multiball ends');
    assert.equal(g.miniBoard && g.miniBoard.phase, 'active');
  }
});

test('R10a #4: 80 Days top-side train entry path (N=3 -> Board the train -> Railway Ramp), carriage goal, journey tie-in, and book-true cameos', () => {
  const g = makePlayingEighty(1040, 'classic');
  const ts = g.tableState;

  // Train moves in real play time, not while waiting on plunger
  const gReady = createGame('eighty', 'classic', { seed: 1041 });
  const tx0 = gReady.tableState.trainX;
  runSteps(gReady, Math.round(1.0 / STEP), {});
  assert.equal(gReady.tableState.trainX, tx0, 'Top-side train must stay still while waiting on plunger');

  const txPlay0 = ts.trainX;
  runSteps(g, Math.round(0.5 / STEP), {});
  assert.notEqual(ts.trainX, txPlay0, 'Top-side train must run along viaduct during real play');

  // N=3 hits charge "Board the train", next Railway Ramp enters "carriage"
  const addScore = (p) => g.addScore(p);
  const labels = [];
  const emitLabel = (k, pts) => labels.push({ k, pts });

  // Hit 1: direct top-side train hit (ball moving upward into trainX, TRAIN_VIADUCT_Y)
  const b = g.world.balls[0];
  b.x = ts.trainX;
  b.y = TRAIN_VIADUCT_Y;
  b.vx = 0;
  b.vy = -240;
  b.orbit = null;
  runSteps(g, 2, {});
  assert.equal(ts.trainHits, 1, 'Direct upward hit on moving top train must increment trainHits to 1');
  assert.equal(ts.boardTrainLit, false);

  // Hit 2: Express Lane while train is on right half
  ts.trainX = XC + 50;
  g.tableEntry.onEvent(g, { kind: 'rollover', id: 'expressLane', ballId: b.id }, addScore, emitLabel);
  assert.equal(ts.trainHits, 2);
  assert.equal(ts.boardTrainLit, false);

  // Hit 3: Railway Ramp lights "Board the train"!
  g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp', ballId: b.id }, addScore, emitLabel);
  assert.equal(ts.trainHits, TRAIN_HITS_REQUIRED);
  assert.equal(ts.boardTrainLit, true, '3rd train hit must light Board the train');
  assert.ok(labels.some((l) => l.k === 'label.boardTrainLit'));

  // Next Railway Ramp shot boards the carriage mini-board!
  g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp', ballId: b.id }, addScore, emitLabel);
  assert.ok(g.miniBoard && g.miniBoard.id === 'carriage' && g.miniBoard.phase === 'entering');
  assert.equal(ts.boardTrainLit, false);

  // Enter carriage and verify Fogg entry cameo
  runSteps(g, Math.round(0.75 / STEP), {});
  assert.equal(g.miniBoard.phase, 'active');
  const enterCameo = ts.cameo.active?.textKey === 'cameo.eighty.carriageEnter' ||
    ts.cameo.queue.some((c) => c.textKey === 'cameo.eighty.carriageEnter');
  assert.equal(enterCameo, true, 'Entering carriage must queue Fogg entry cameo');

  // Verify Detective Fix moves inside carriage after CARRIAGE_FIX_MOVE_PERIOD
  const fix0 = g.miniBoard.state.fixPos;
  g.miniBoard.state.fixTimer = 0.05;
  g.world.balls[0].x = 80;
  g.world.balls[0].y = 260;
  runSteps(g, Math.round(0.1 / STEP), {});
  assert.notEqual(g.miniBoard.state.fixPos, fix0, 'Carriage Detective Fix must alternate seats safely');

  // Set up main journey on a railway leg (New York, stop 7) with 12 daysUsed & Rank 5 active to verify journey tie-in!
  ts.currentStop = 7;
  ts.currentLegShot = 'railwayRamp';
  ts.daysUsed = 12;
  g.missions.rankIndex = 4;
  g.missions.phase = 'active';
  g.missions.progress = 0;
  g.missions.target = 3;

  // Complete all 3 carriage goals: Ticket Punch + Luggage Rack (also spots Fix!) + Whist Table!
  const scoreBeforeComp = g.score;
  const mb = g.miniBoard;
  mb.def.onEvent(g, mb, { kind: 'spinner', id: 'ticketPunch', speed: 500 }, addScore, emitLabel);
  assert.equal(mb.state.ticketDone, true);
  for (const id of CARRIAGE_LUGGAGE_IDS) {
    g.world.dropTargets[id] = true;
    mb.def.onEvent(g, mb, { kind: 'dropTarget', id, bank: 'luggage' }, addScore, emitLabel);
  }
  assert.equal(mb.state.luggageCompleted, 1);
  assert.equal(mb.state.fixDone, true, 'Clearing luggage rack must flush out & spot Detective Fix');

  mb.def.onEvent(g, mb, { kind: 'scoop', id: 'whistTable' }, addScore, emitLabel);
  assert.equal(mb.state.whistDone, true);
  assert.equal(mb.state.completed, true);
  assert.equal(g.miniBoard.phase, 'exiting');
  assert.equal(g.miniBoard.exitReason, 'complete');
  assert.ok(g.score >= scoreBeforeComp + CARRIAGE_COMPLETE_BONUS, 'Carriage completion must award big bonus');

  // Finish exit hold -> verify journey tie-in (railway leg completed, days saved, Rank 5 advanced, completion cameo queued!)
  const exitEvs = runSteps(g, Math.round(0.75 / STEP), {});
  assert.ok(exitEvs.some((e) => e.kind === 'miniBoardExit' && e.reason === 'complete'));
  assert.equal(g.miniBoard, null);
  assert.equal(ts.carriageCompletions, 1);
  assert.equal(ts.currentStop, 8, 'Completing carriage on New York rail leg must advance journey to London return leg');
  assert.equal(g.missions.progress, 1, 'Completing carriage during Rank 5 must advance Rank 5 by 1 step');
  const compCameo = ts.cameo.active?.textKey === 'cameo.eighty.carriageComplete' ||
    ts.cameo.queue.some((c) => c.textKey === 'cameo.eighty.carriageComplete');
  assert.equal(compCameo, true, 'Carriage completion must queue book-true completion cameo');
});

test('R10a #5: carriage physics validation — VMAX wall/post/flipper anti-tunneling, speed cap, and zero traps on grid drops', () => {
  const gSample = makePlayingEighty(1050, 'classic');
  gSample.enterMiniBoard('carriage', { holdPos: { x: 156, y: 204 } });
  runSteps(gSample, Math.round(0.75 / STEP), {});
  const geo = gSample.world.geo;
  const rand = createRng(1051);

  // 1. VMAX impacts on walls, posts, and swinging flippers
  for (let i = 0; i < geo.segs.length; i += 3) {
    const s = geo.segs[i];
    const mx = (s.a[0] + s.b[0]) * 0.5;
    const my = (s.a[1] + s.b[1]) * 0.5;
    const dx = s.b[0] - s.a[0];
    const dy = s.b[1] - s.a[1];
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    if (nx * (XC - mx) + ny * (500 - my) < 0) {
      nx = -nx;
      ny = -ny;
    }
    const gt = makePlayingEighty(1100 + i, 'classic');
    gt.enterMiniBoard('carriage', { holdPos: { x: 156, y: 204 } });
    runSteps(gt, Math.round(0.75 / STEP), {});
    const b = gt.world.balls[0];
    b.x = mx + nx * (R + s.t + 18);
    b.y = my + ny * (R + s.t + 18);
    if (isOutside(b)) continue;
    b.vx = -nx * VMAX;
    b.vy = -ny * VMAX;
    for (let k = 0; k < 20; k++) {
      const ev = stepPhysics(gt.world, { left: k % 4 === 0, right: k % 4 === 2 }, rand);
      assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3, 'Mini-board speed cap must hold');
      if (ev.some((e) => e.kind === 'drain')) break;
      assert.equal(isOutside(b), false, `Carriage ball tunneled seg ${s.id}`);
    }
    assert.equal(gt.world.resets, 0);
  }

  // VMAX straight down onto swinging lower flippers inside carriage
  for (const side of ['left', 'right']) {
    for (let trial = 0; trial < 10; trial++) {
      const gt = makePlayingEighty(1200 + trial, 'classic');
      gt.enterMiniBoard('carriage', { holdPos: { x: 156, y: 204 } });
      runSteps(gt, Math.round(0.75 / STEP), {});
      const b = gt.world.balls[0];
      const fSpec = gt.world.geo.flippers;
      const L = flipperLine(side, fSpec.rest, fSpec);
      const tPos = 0.25 + (trial / 10) * 0.6;
      b.x = L.p.x + (L.q.x - L.p.x) * tPos;
      b.y = L.p.y - 42;
      b.vx = 0;
      b.vy = VMAX;
      for (let k = 0; k < 20; k++) {
        const up = k >= (trial % 5);
        const ev = stepPhysics(gt.world, { left: side === 'left' && up, right: side === 'right' && up }, rand);
        assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3);
        assert.equal(ev.some((e) => e.kind === 'drain'), false, `VMAX ball tunneled carriage ${side} flipper`);
      }
    }
  }

  // 2. Grid drop trap check (no input & held flippers): ZERO traps, ZERO autoNudge, ZERO resets
  for (const held of [false, true]) {
    let tested = 0;
    for (let x = XL + 32; x <= LANE_X - 32; x += 48) {
      for (let y = 130; y <= 800; y += 64) {
        const a = geo.miniArch;
        if (y < a.cy && Math.hypot(x - a.cx, y - a.cy) > a.r - 24) continue;
        const gt = makePlayingEighty(1300 + tested, 'classic');
        gt.enterMiniBoard('carriage', { holdPos: { x: 156, y: 204 } });
        runSteps(gt, Math.round(0.75 / STEP), {});
        const b = gt.world.balls[0];
        let overlap = false;
        for (const s of gt.world.geo.segs) {
          if (s.kind === 'standTarget' && gt.world.hiddenTargets[s.targetId]) continue;
          const c = closestOnSeg(x, y, s.a[0], s.a[1], s.b[0], s.b[1]);
          if (Math.hypot(x - c.x, y - c.y) < R + s.t + 2) {
            overlap = true;
            break;
          }
        }
        for (const o of gt.world.geo.circles) {
          if (Math.hypot(x - o.x, y - o.y) < R + o.r + 2) {
            overlap = true;
            break;
          }
        }
        if (overlap) continue;
        tested++;
        b.x = x;
        b.y = y;
        b.vx = 0;
        b.vy = 0;
        if (held) {
          gt.world.flippers.left.a = gt.world.geo.flippers.up;
          gt.world.flippers.right.a = gt.world.geo.flippers.up;
        }
        let stillOffFlip = 0;
        const inp = held ? { left: true, right: true } : {};
        for (let k = 0; k < Math.round(5.0 / STEP); k++) {
          gt.frameEvents = [];
          const ev = stepFixed(gt, inp);
          assert.equal(ev.some((e) => e.kind === 'autoNudge'), false, `Trap autoNudge at (${x},${y}) held=${held}`);
          if (!gt.miniBoard || gt.miniBoard.phase !== 'active') break;
          const bb = gt.world.balls[0];
          if (!bb.scoopId && !bb.onFlipper && Math.hypot(bb.vx, bb.vy) < 22) {
            stillOffFlip += STEP;
            assert.ok(stillOffFlip <= 1.8, `Ball trapped at (${x},${y}) held=${held} for ${stillOffFlip.toFixed(2)}s`);
          } else {
            stillOffFlip = 0;
          }
        }
        assert.equal(gt.world.resets, 0);
      }
    }
    assert.ok(tested >= 60, `Expected >= 60 grid drop points, tested ${tested}`);
  }
});

test('R10a #6: renderer draw cost (cached stage-bg path, zero shadowBlur/per-frame gradients), reduced motion instant cut, i18n, and SW precache', () => {
  // 1. Direct carriage & top-train dynamic draw: zero per-frame gradients, zero shadowBlur, Fix hysteresis
  {
    const g = makePlayingEighty(1060, 'classic');
    const glow = { warm: {}, sea: {}, lantern: {} };
    const tspr = {
      train: { ready: true, img: { naturalWidth: 320, naturalHeight: 130 } },
      fogg: { ready: true, img: { naturalWidth: 114, naturalHeight: 320 } },
      aouda: { ready: true, img: { naturalWidth: 118, naturalHeight: 320 } },
      passepartout: { ready: true, img: { naturalWidth: 207, naturalHeight: 320 } },
      fix: { ready: true, img: { naturalWidth: 146, naturalHeight: 320 } },
    };

    const recTop = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [] };
    drawEightyTopTrain(makeMockCtx(recTop), g.tableState, 1.0, false, g.tableDef.palette, glow, tspr);
    assert.equal(recTop.gradCalls, 0);
    assert.equal(recTop.shadowBlurUsed, false);
    assert.ok(recTop.drawImages.some((d) => d.img === tspr.train.img), 'Top train must draw sprite-train.webp');

    g.enterMiniBoard('carriage', { holdPos: { x: 156, y: 204 } });
    runSteps(g, Math.round(0.75 / STEP), {});
    const recMini = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [] };
    const vis = { eightyCarriageFixPos: -1, eightyCarriageFixFaceRight: null };
    drawEightyCarriageDynamic(makeMockCtx(recMini), g, g.miniBoard, 0.016, 1.0, false, glow, {}, tspr, vis);
    assert.equal(recMini.gradCalls, 0, 'Carriage dynamic draw must allocate zero per-frame gradients');
    assert.equal(recMini.shadowBlurUsed, false, 'Carriage dynamic draw must never use shadowBlur');
    assert.ok(recMini.drawImages.some((d) => d.img === tspr.fogg.img), 'Carriage must draw Fogg at Whist table');
    assert.ok(recMini.drawImages.some((d) => d.img === tspr.aouda.img), 'Carriage must draw Aouda at Whist table');
    assert.ok(recMini.drawImages.some((d) => d.img === tspr.passepartout.img), 'Carriage must draw Passepartout');
    assert.ok(recMini.drawImages.some((d) => d.img === tspr.fix.img), 'Carriage must draw Detective Fix');
  }

  // 2. Full renderer: mini-board uses cached stageBgCanvas path + reducedMotion instant cut vs cross-fade
  const origDoc = globalThis.document;
  const origImg = globalThis.Image;
  const mainRec = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [] };
  class FakeCanvas {
    constructor(isMain = false) {
      this.width = 390;
      this.height = 844;
      this.style = {};
      this._ctx = makeMockCtx(isMain ? mainRec : null);
    }
    getContext() {
      return this._ctx;
    }
  }
  class FakeImage {
    constructor() {
      this._src = '';
      this.naturalWidth = 756;
      this.naturalHeight = 1344;
      this.onload = null;
      this.onerror = null;
    }
    get src() {
      return this._src;
    }
    set src(val) {
      this._src = val;
      if (val && typeof this.onload === 'function') this.onload();
    }
  }
  globalThis.document = { createElement: () => new FakeCanvas(false) };
  globalThis.Image = FakeImage;
  try {
    // 2a. Normal motion: cross-fades on entry, then uses cached stageBgCanvas blits on steady frames!
    const rNorm = createRenderer(new FakeCanvas(true));
    rNorm.resize(390, 844);
    const g = makePlayingEighty(1061, 'classic');
    rNorm.render(g, 0.016, 'en'); // main board bake
    g.enterMiniBoard('carriage', { holdPos: { x: 156, y: 204 } });
    runSteps(g, Math.round(0.75 / STEP), {});
    rNorm.render(g, 0.016, 'en'); // triggers cross-fade (fade = 0)
    assert.ok(rNorm.getStageBgStats().fade < 1, 'Normal motion must cross-fade into mini-board');
    // Finish cross-fade (0.35 s)
    rNorm.render(g, 0.40, 'en');
    const sAfterFade = rNorm.getStageBgStats();
    assert.equal(sAfterFade.fade, 1);
    assert.equal(sAfterFade.miniKey, 'carriage');
    const bakesBefore = sAfterFade.bakes;
    const blitsBefore = sAfterFade.cachedBlits;
    mainRec.gradCalls = 0;
    mainRec.shadowBlurUsed = false;
    for (let f = 0; f < 5; f++) rNorm.render(g, 0.016, 'en');
    const sSteady = rNorm.getStageBgStats();
    assert.equal(sSteady.bakes, bakesBefore, 'Steady mini-board frames must NOT rebake stageBgCanvas');
    assert.equal(sSteady.cachedBlits, blitsBefore + 5, 'Steady mini-board frames must blit cached stageBgCanvas');
    assert.equal(mainRec.gradCalls, 0, 'Steady mini-board frames must allocate zero gradients');
    assert.equal(mainRec.shadowBlurUsed, false, 'Steady mini-board frames must never use shadowBlur');

    // 2b. Reduced motion: instant cut (fade === 1, zero live cross-fade composites!)
    const rRed = createRenderer(new FakeCanvas(false));
    rRed.setReducedMotion(true);
    rRed.resize(390, 844);
    const g2 = makePlayingEighty(1062, 'classic');
    rRed.render(g2, 0.016, 'en');
    g2.enterMiniBoard('carriage', { holdPos: { x: 156, y: 204 } });
    runSteps(g2, Math.round(0.75 / STEP), {});
    rRed.render(g2, 0.016, 'en');
    const sRed = rRed.getStageBgStats();
    assert.equal(sRed.fade, 1, 'Reduced motion must instant-cut into mini-board');
    assert.equal(sRed.liveComposites, 0, 'Reduced motion must perform zero live cross-fade composites');
  } finally {
    globalThis.document = origDoc;
    globalThis.Image = origImg;
  }

  // 3. i18n completeness (en + nl) & zero balloon words & SW precache bumped
  const newKeys = [
    'mini.eighty.carriage.title',
    'mini.eighty.carriage.goal',
    'label.trainHit',
    'label.boardTrainLit',
    'label.boardingTrain',
    'label.carriageTicket',
    'label.carriageLuggage',
    'label.carriageFix',
    'label.carriageWhist',
    'label.carriageComplete',
    'cameo.eighty.carriageEnter',
    'cameo.eighty.carriageComplete',
    'cameo.eighty.carriageTimer',
    'cameo.eighty.carriageDrain',
  ];
  const forbidden = /balloon|luchtballon|heteluchtballon/i;
  for (const k of newKeys) {
    assert.ok(STRINGS.en[k] && STRINGS.en[k].trim().length > 0, `Missing en key: ${k}`);
    assert.ok(STRINGS.nl[k] && STRINGS.nl[k].trim().length > 0, `Missing nl key: ${k}`);
    assert.equal(forbidden.test(STRINGS.en[k]), false);
    assert.equal(forbidden.test(STRINGS.nl[k]), false);
  }

  const swSrc = fs.readFileSync(new URL('../../web/sw.js', import.meta.url), 'utf8');
  const cacheMatch = swSrc.match(/CACHE_NAME\s*=\s*'([^']+)'/);
  assert.ok(cacheMatch && cacheMatch[1] !== 'pinball-ww-v20b', 'web/sw.js CACHE_NAME must be bumped past v20b');
  const bgUrl = EIGHTY_TABLE.miniBoards.carriage.bg;
  assert.equal(fs.existsSync(new URL(`../../web/${bgUrl}`, import.meta.url)), true, `Carriage bg missing on disk: web/${bgUrl}`);
  assert.ok(swSrc.includes(`./${bgUrl}`), `Carriage bg ./${bgUrl} must be in web/sw.js precache`);
});
