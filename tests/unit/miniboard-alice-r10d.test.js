import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  STEP,
  VMAX,
  R,
  XC,
  XL,
  WALL_T,
  LANE_X,
  DRAIN_Y,
  closestOnSeg,
  createRng,
  isOutside,
  stepPhysics,
  flipperLine,
} from '../../web/js/physics.js';
import { createGame, stepFixed, triggerNudge, formatMiniBoardHud, getGameSnapshot } from '../../web/js/game.js';
import { createRenderer } from '../../web/js/render.js';
import {
  ALICE_TABLE,
  ALICE_SPRITES,
  R_SHRUNK,
  R_NORMAL,
  R_GROWN,
  WHITE_RABBIT_IDS,
  HALL_CHASE_REQUIRED,
  HALL_DURATION_S,
  HALL_TASKS_REQUIRED,
  HALL_DOORS_REQUIRED,
  HALL_COMPLETE_BONUS,
  HALL_DOOR_IDS,
  HALL_EXIT_KICK,
} from '../../web/js/tables/alice.js';
import {
  drawAliceTopChaseCue,
  drawAliceHallDynamic,
  drawAliceHallBumperBody,
} from '../../web/js/tables/alice-draw.js';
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

function makePlayingAlice(seed = 4001, mode = 'classic') {
  const g = createGame('alice', mode, { seed });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  b.ridingLaunch = false;
  b.x = 200;
  b.y = 480;
  b.vx = 0;
  b.vy = 0;
  return g;
}

function makeMockCtx(rec = null) {
  const grad = { addColorStop() {} };
  const noop = () => {};
  let tx = 0;
  let ty = 0;
  const stack = [];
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
      save() {
        stack.push([tx, ty]);
      },
      restore() {
        const prev = stack.length ? stack.pop() : [0, 0];
        tx = prev[0];
        ty = prev[1];
      },
      translate(dx, dy) {
        tx += dx;
        ty += dy;
      },
      measureText: (s) => ({ width: String(s || '').length * 7 }),
      fillText(text, x, y) {
        if (rec && rec.texts) rec.texts.push({ text: String(text), x: x + tx, y: y + ty });
      },
      drawImage(img, x, y, w, h) {
        if (rec) {
          const cx = tx + x + (w || 0) * 0.5;
          const cy = ty + y + (h || 0) * 0.5;
          const maxY = ty + y + (h || 0);
          rec.drawImages.push({ img, x, y, w, h, cx, cy, maxY });
        }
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

test('R10d #1: Alice Hall of Doors declaration, identical lower flippers, zero outlanes, exact freeze/restore, HUD banner, held-flipper exits, and 2.5 s return save', () => {
  const g = makePlayingAlice(4010, 'classic');
  const mainGeo = g.world.geo;
  const mainFlippers = mainGeo.flippers;

  assert.ok(ALICE_TABLE.miniBoards && ALICE_TABLE.miniBoards.hall, 'Alice must declare miniBoards.hall');
  const mbDef = ALICE_TABLE.miniBoards.hall;
  assert.equal(mbDef.durationS, HALL_DURATION_S);
  assert.equal(HALL_DURATION_S, 40);
  assert.ok(mbDef.holdDuration >= 0.6 && mbDef.holdDuration <= 0.8);

  // Set distinct main-board state (including sizeMode & sizeTimer) to verify exact freeze & restore
  g.score = 2450;
  g.topLanes = [true, false, true];
  g.skillActive = false;
  g.skillLane = 2;
  g.ballSaverLeft = 0.2;
  g.tableState.locks = 2;
  g.tableState.sizeMode = 'grown';
  g.tableState.sizeTimer = 14.25;
  g.world.balls[0].r = R_GROWN;
  g.world.balls[0].targetR = R_GROWN;
  g.tableState.rabbitPos = 1;
  g.tableState.rabbitHopTimer = 3.4;
  g.tableState.cheshireTimer = 2.1;
  g.tableState.rosesPainted.CG1 = true;
  g.tableState.rosesPainted.CG3 = true;
  g.tableState.cardSaveLit = true;
  g.tableState.cardSaveTimer = 11.5;
  g.missions.rankIndex = 2;
  g.missions.progress = 1;
  g.missions.hintTimer = 6.5;
  g.missions.playTime = 41.0;

  const snapBefore = {
    locks: g.tableState.locks,
    sizeMode: g.tableState.sizeMode,
    sizeTimer: g.tableState.sizeTimer,
    rabbitPos: g.tableState.rabbitPos,
    rabbitHopTimer: g.tableState.rabbitHopTimer,
    cheshireTimer: g.tableState.cheshireTimer,
    rosesPainted: { ...g.tableState.rosesPainted },
    cardSaveLit: g.tableState.cardSaveLit,
    cardSaveTimer: g.tableState.cardSaveTimer,
    rankIndex: g.missions.rankIndex,
    progress: g.missions.progress,
    hintTimer: g.missions.hintTimer,
    playTime: g.missions.playTime,
    topLanes: [...g.topLanes],
    skillLane: g.skillLane,
  };

  const res = g.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
  assert.equal(res, 'entering');
  assert.equal(g.miniBoard.phase, 'entering');
  assert.equal(g.world.balls.length, 1);

  const enterEvs = runSteps(g, Math.round(0.75 / STEP), {});
  assert.ok(enterEvs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'hall'));
  assert.equal(g.miniBoard.phase, 'active');

  const miniGeo = g.world.geo;
  assert.equal(miniGeo.isMiniBoard, true);
  assert.equal(miniGeo.hasOutlanes, false);
  assert.deepEqual(miniGeo.flippers, mainFlippers, 'Hall lower flippers must match Alice main flippers exactly');
  assert.deepEqual(miniGeo.extraFlippers, [], 'Hall must use only the 2 lower flippers');
  assert.equal(g.world.outlaneSaver, false);

  // HUD banner in en and nl
  const hudEn = formatMiniBoardHud(g, 'en', t);
  const hudNl = formatMiniBoardHud(g, 'nl', t);
  assert.ok(hudEn && hudEn.titleText.includes('Hall of Doors') && hudEn.badgeText.endsWith(' s'));
  assert.ok(hudNl && hudNl.titleText.includes('Zaal der Deuren') && hudNl.badgeText.endsWith(' s'));

  // Shrink the mini-board ball inside the Hall & play 2.5 s -> main-board grown state MUST stay strictly frozen!
  const mbBall = g.world.balls[0];
  g.miniBoard.def.onEvent(g, g.miniBoard, { kind: 'rollover', id: 'hallDrink', x: 144, y: 472 }, (p) => g.addScore(p), () => {});
  g.world.flippers.left.a = miniGeo.flippers.up;
  g.world.flippers.left.up = true;
  mbBall.x = miniGeo.flippers.pivots.left.x + 26;
  mbBall.y = miniGeo.flippers.pivots.left.y - 44;
  mbBall.vx = 0;
  mbBall.vy = 0;
  runSteps(g, Math.round(2.5 / STEP), { left: true });
  assert.equal(g.miniBoard && g.miniBoard.phase, 'active');
  assert.ok(Math.abs(g.world.balls[0].r - R_SHRUNK) < 0.2, 'Hall ball must shrink to R_SHRUNK via DRINK ME');
  g.addScore(500);

  assert.equal(g.tableState.locks, snapBefore.locks);
  assert.equal(g.tableState.sizeMode, snapBefore.sizeMode);
  assert.equal(g.tableState.sizeTimer, snapBefore.sizeTimer);
  assert.equal(g.tableState.rabbitPos, snapBefore.rabbitPos);
  assert.equal(g.tableState.rabbitHopTimer, snapBefore.rabbitHopTimer);
  assert.equal(g.tableState.cheshireTimer, snapBefore.cheshireTimer);
  assert.equal(g.tableState.cardSaveTimer, snapBefore.cardSaveTimer);
  assert.equal(g.missions.progress, snapBefore.progress);
  assert.equal(g.missions.hintTimer, snapBefore.hintTimer);
  assert.equal(g.missions.playTime, snapBefore.playTime);

  const snap = getGameSnapshot(g);
  assert.ok(snap.miniBoard && snap.miniBoard.id === 'hall' && snap.miniBoard.phase === 'active');

  // Timer exit while holding left flipper -> zero spurious flip or laneShift, main ball radius & timers restored exact!
  g.miniBoard.timeLeft = 0.05;
  const exitEvs = [];
  for (let i = 0; i < Math.round(0.9 / STEP); i++) {
    g.frameEvents = [];
    const ev = stepFixed(g, { left: true });
    for (const e of ev) exitEvs.push(e);
    if (ev.some((e) => e.kind === 'miniBoardExit' && e.id === 'hall')) break;
  }
  assert.ok(exitEvs.some((e) => e.kind === 'miniBoardExit' && e.id === 'hall' && e.reason === 'timer'));
  assert.equal(exitEvs.some((e) => e.kind === 'flip' || e.kind === 'laneShift'), false);
  assert.equal(g.miniBoard, null);
  assert.equal(g.world.geo, mainGeo);
  assert.equal(g.score, 2450 + 180 + 500);
  assert.deepEqual(g.topLanes, snapBefore.topLanes);
  assert.equal(g.skillLane, snapBefore.skillLane);
  assert.equal(g.tableState.sizeMode, snapBefore.sizeMode);
  assert.equal(g.tableState.sizeTimer, snapBefore.sizeTimer);
  assert.equal(g.world.balls[0].r, R_GROWN, 'Restored main ball must retain its frozen grown radius');
  assert.deepEqual(g.tableState.rosesPainted, snapBefore.rosesPainted);
  assert.ok(g.ballSaverLeft >= 2.2, `Return save must be >= 2.5 s, got ${g.ballSaverLeft}`);
  assert.equal(g.drains, 0);

  // Unflipped returned ball draining from HALL_EXIT_KICK MUST be caught by the 2.5 s return ball-save!
  const gSave = makePlayingAlice(4011, 'classic');
  gSave.ballSaverLeft = 0;
  gSave.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
  runSteps(gSave, Math.round(0.75 / STEP), {});
  gSave.miniBoard.timeLeft = 0.03;
  const saveEvs = runSteps(gSave, Math.round(2.4 / STEP), {});
  assert.ok(saveEvs.some((e) => e.kind === 'miniBoardExit' && e.id === 'hall'));
  assert.ok(saveEvs.some((e) => e.kind === 'ballSaved'), 'Unflipped returned ball must be saved by 2.5 s saver');
  assert.equal(gSave.drains, 0);
  assert.equal(gSave.ballNumber, 1);
});

test('R10d #2: strict ball conservation on timer, drain, and complete exits across all 4 flipper-hold patterns with deterministic left-inlane kickout', () => {
  const holdPatterns = [
    { left: false, right: false },
    { left: true, right: false },
    { left: false, right: true },
    { left: true, right: true },
  ];
  for (const reason of ['timer', 'drain', 'complete']) {
    for (let hi = 0; hi < holdPatterns.length; hi++) {
      const hold = holdPatterns[hi];
      const g = makePlayingAlice(4020 + reason.length * 10 + hi, 'classic');
      g.topLanes = [true, false, false];
      const initBallNum = g.ballNumber;
      const initDrains = g.drains;
      g.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });

      let entered = false;
      let exitedReason = null;
      let triggeredExit = false;

      for (let step = 0; step < Math.round(4.0 / STEP); step++) {
        g.frameEvents = [];
        const ev = stepFixed(g, hold);
        assert.equal(g.world.balls.length, 1, `reason=${reason} hold=${hi} step=${step}: expected 1 ball`);
        const b = g.world.balls[0];
        assert.equal(Number.isFinite(b.x) && Number.isFinite(b.y), true);

        for (const e of ev) {
          if (e.kind === 'miniBoardEnter' && e.id === 'hall') entered = true;
          if (e.kind === 'miniBoardExit' && e.id === 'hall') exitedReason = e.reason;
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
            g.miniBoard.def.onEvent(g, g.miniBoard, { kind: 'scoop', id: 'hallKey' }, addScore, noop);
            g.miniBoard.def.onEvent(g, g.miniBoard, { kind: 'target', id: 'HD_L1', bank: 'hallDoors', x: 34, y: 340 }, addScore, noop);
            g.miniBoard.def.onEvent(g, g.miniBoard, { kind: 'target', id: 'HD_R1', bank: 'hallDoors', x: 474, y: 340 }, addScore, noop);
            b.vy = -420;
            g.miniBoard.def.onEvent(g, g.miniBoard, { kind: 'rollover', id: 'hallDoor', x: XC, y: 618 }, addScore, noop);
          }
        }

        if (exitedReason) {
          const bOut = g.world.balls[0];
          assert.ok(Math.abs(bOut.x - HALL_EXIT_KICK.x) <= 2);
          assert.ok(Math.abs(bOut.y - HALL_EXIT_KICK.y) <= 2);
          assert.equal(bOut.vx, HALL_EXIT_KICK.vx);
          assert.equal(bOut.vy, HALL_EXIT_KICK.vy);
          assert.equal(ev.some((e) => e.kind === 'flip' || e.kind === 'laneShift'), false, `Spurious flip/laneShift on exit hold=${hi}`);
          break;
        }
      }
      assert.equal(entered, true, `reason=${reason} hold=${hi}: must enter hall`);
      assert.equal(exitedReason, reason, `reason=${reason} hold=${hi}: must exit with reason ${reason}`);
      assert.equal(g.ballNumber, initBallNum);
      assert.equal(g.drains, initDrains);
      assert.equal(g.world.resets, 0);
    }
  }
});

test('R10d #3: multiball blocked in Hall, deferral during multiball waits for scoop/ramp, cleared on ball end, and nudge/tilt decay', () => {
  // 1. Multiball blocked inside Hall
  {
    const g = makePlayingAlice(4030, 'classic');
    g.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
    runSteps(g, Math.round(0.75 / STEP), {});
    assert.equal(g.miniBoard.phase, 'active');
    assert.equal(g.isTableMultiballBlocked(), true);
    g.queueMultiball(2);
    assert.equal(g.pendingLaunches, 0);
  }

  // 2. Deferral during Rabbit-Hole Multiball -> does not freeze in open play, enters cleanly at scoop
  {
    const g = makePlayingAlice(4031, 'classic');
    g.tableState.multiball = true;
    g.tableState.rabbitMultiball = true;
    g.queueMultiball(1);
    runSteps(g, Math.round(0.6 / STEP), {});
    assert.ok(g.world.balls.length >= 2);

    const res = g.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
    assert.equal(res, 'deferred');
    assert.equal(g.miniBoard, null);
    assert.equal(g.deferredMiniBoard && g.deferredMiniBoard.id, 'hall');

    // Return to single-ball open play: must stay deferred until ramp or scoop
    g.world.balls = [g.world.balls[0]];
    g.world.balls[0].layer = 0;
    g.world.balls[0].scoopId = null;
    g.world.balls[0].gate = true;
    g.world.balls[0].x = 240;
    g.world.balls[0].y = 500;
    g.world.balls[0].vx = 0;
    g.world.balls[0].vy = 0;
    g.pendingLaunches = 0;
    g.tableState.multiball = false;
    g.tableState.rabbitMultiball = false;
    runSteps(g, Math.round(0.25 / STEP), {});
    assert.equal(g.miniBoard, null);
    assert.equal(g.deferredMiniBoard && g.deferredMiniBoard.id, 'hall');

    // Ball reaches Rabbit Hole scoop -> consumes deferred Hall cleanly
    const hole = g.world.geo.scoops.find((s) => s.id === 'rabbitHole');
    const b0 = g.world.balls[0];
    b0.x = hole.x;
    b0.y = hole.y;
    b0.vx = 0;
    b0.vy = 0;
    b0.scoopCool = 0;
    const evs = runSteps(g, Math.round(0.8 / STEP), {});
    assert.equal(g.deferredMiniBoard, null);
    assert.ok(evs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'hall'));
  }

  // 3. Deferred Hall cleared at ball end (never fires on next ball)
  {
    const g = makePlayingAlice(4032, 'classic');
    g.ballSaverLeft = 0;
    g.tableState.multiball = true;
    g.queueMultiball(1);
    runSteps(g, Math.round(0.5 / STEP), {});
    assert.equal(g.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } }), 'deferred');
    g.pendingLaunches = 0;
    g.tableState.multiball = false;
    g.tableState.multiballSaverLeft = 0;
    g.world.balls = [g.world.balls[0]];
    g.world.balls[0].x = XC;
    g.world.balls[0].y = DRAIN_Y + 10;
    g.world.balls[0].vx = 0;
    g.world.balls[0].vy = 300;
    runSteps(g, Math.round(1.8 / STEP), {});
    assert.equal(g.deferredMiniBoard, null);
    assert.equal(g.miniBoard, null);
  }

  // 4. nudgeCool & tiltHeat decay inside active Hall mini-board
  {
    const g = makePlayingAlice(4033, 'classic');
    g.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
    runSteps(g, Math.round(0.75 / STEP), {});
    assert.equal(triggerNudge(g, 1), true);
    const heat0 = g.tiltHeat;
    assert.ok(g.nudgeCool > 0 && heat0 > 0);
    runSteps(g, Math.round(0.4 / STEP), {});
    assert.equal(g.nudgeCool, 0);
    assert.ok(g.tiltHeat < heat0);
  }
});

test('R10d #4: top-side Rabbit Chase (White Rabbit 3 spots, Top Lanes, Branch, Tea Spinner) opens Rabbit Hole -> Hall 3-of-4 tasks, Drink/Eat size scaling, Little Door validation, and rank tie-in', () => {
  const g = makePlayingAlice(4040, 'classic');
  const ts = g.tableState;
  const b = g.world.balls[0];
  const addScore = (p) => g.addScore(p);
  const labels = [];
  const emitLabel = (k, pts) => labels.push({ k, pts });

  // Hit White Rabbit at all 3 spots in turn (3 hits) -> opens Rabbit Hole for Hall of Doors!
  assert.equal(ts.hallLit, false);
  for (let i = 0; i < HALL_CHASE_REQUIRED; i++) {
    const id = WHITE_RABBIT_IDS[ts.rabbitPos];
    g.tableEntry.onEvent(g, { kind: 'target', id, bank: 'whiteRabbit', x: 40, y: 350, ballId: b.id }, addScore, emitLabel);
    assert.equal(ts.rabbitChase, i + 1);
  }
  assert.equal(ts.hallLit, true);
  assert.ok(labels.some((l) => l.k === 'label.hallOpen'));

  // Entering Rabbit Hole while Rank 1 step 1 is active MUST STILL complete Rank 1 (entering phase counts for missions)!
  g.missions.phase = 'active';
  g.missions.rankIndex = 0;
  g.missions.progress = 1; // already hit White Rabbit
  g.missions.target = 2;
  const holeEv = { kind: 'scoop', id: 'rabbitHole', x: 158, y: 398, ballId: b.id };
  g.tableEntry.onEvent(g, holeEv, addScore, emitLabel);
  assert.ok(g.miniBoard && g.miniBoard.id === 'hall' && g.miniBoard.phase === 'entering');
  assert.equal(ts.hallLit, false);
  g.notifyMissionEvent(holeEv);
  assert.equal(g.missions.phase, 'readyStart', 'Entry Rabbit Hole shot must still complete active Rank 1');

  // Activate Hall -> verify entry cameo & hallEntries
  runSteps(g, Math.round(0.75 / STEP), {});
  assert.equal(g.miniBoard.phase, 'active');
  assert.equal(ts.hallEntries, 1);
  const hasEnterCameo =
    ts.cameo.active?.textKey === 'cameo.alice.hallEnter' ||
    ts.cameo.queue.some((c) => c.textKey === 'cameo.alice.hallEnter');
  assert.equal(hasEnterCameo, true);

  // Inside Hall: test DRINK ME (shrink to r=10), EAT ME (grow to r=17 + 2x score), Little Door passive rejection vs shrunk/upward acceptance!
  const mb = g.miniBoard;
  const hb = g.world.balls[0];

  // Passive downward normal ball on hallDoor MUST be rejected
  hb.r = R_NORMAL;
  hb.targetR = R_NORMAL;
  hb.vy = 200;
  const passiveDoor = { kind: 'rollover', id: 'hallDoor', x: XC, y: 618 };
  mb.def.onEvent(g, mb, passiveDoor, addScore, emitLabel);
  assert.equal(passiveDoor.rejected, true, 'Passive downward normal ball must not trigger Hall Little Door');
  assert.equal(mb.state.doorDone, false);

  // DRINK ME shrinks ball to r=10
  mb.def.onEvent(g, mb, { kind: 'rollover', id: 'hallDrink', x: 144, y: 472 }, addScore, emitLabel);
  assert.equal(mb.state.drinkHit, true);
  assert.equal(mb.state.sizeDone, false);
  assert.equal(hb.targetR, R_SHRUNK);
  assert.equal(hb.kickScale, 1.15);

  // Shrunk ball slips through Little Door even moving gently downward -> completes Task 1 (Little Door)!
  hb.r = R_SHRUNK;
  hb.vy = 120;
  const shrunkDoor = { kind: 'rollover', id: 'hallDoor', x: XC, y: 618 };
  mb.def.onEvent(g, mb, shrunkDoor, addScore, emitLabel);
  assert.equal(shrunkDoor.rejected, undefined);
  assert.equal(mb.state.doorDone, true);

  // EAT ME grows ball to r=17 -> completes Task 2 (Drink & Eat)!
  mb.def.onEvent(g, mb, { kind: 'rollover', id: 'hallEat', x: 364, y: 472 }, addScore, emitLabel);
  assert.equal(mb.state.eatHit, true);
  assert.equal(mb.state.sizeDone, true);
  assert.equal(hb.targetR, R_GROWN);
  assert.equal(hb.kickScale, 0.85);

  // Grown ball scores 2x on Golden Key saucer -> completes Task 3 of 4 -> completes Hall with big bonus & reason 'complete'!
  hb.r = R_GROWN;
  const scoreBeforeKey = g.score;
  const jpBefore = ts.jackpotValue;
  assert.equal(HALL_TASKS_REQUIRED, 3);
  assert.equal(HALL_DOORS_REQUIRED, 2);
  mb.def.onEvent(g, mb, { kind: 'scoop', id: 'hallKey', x: XC, y: 196 }, addScore, emitLabel);
  assert.equal(mb.state.keyDone, true);
  assert.equal(mb.state.completed, true);
  assert.equal(g.miniBoard.phase, 'exiting');
  assert.equal(g.miniBoard.exitReason, 'complete');
  assert.ok(g.score >= scoreBeforeKey + 960 + HALL_COMPLETE_BONUS, 'Grown key (2x) + Hall complete bonus must award');

  const exitEvs = runSteps(g, Math.round(0.75 / STEP), {});
  assert.ok(exitEvs.some((e) => e.kind === 'miniBoardExit' && e.reason === 'complete'));
  assert.equal(g.miniBoard, null);
  assert.equal(ts.hallCompletions, 1);
  assert.ok(ts.jackpotValue >= jpBefore + 250);

  const compCameo =
    ts.cameo.active?.textKey === 'cameo.alice.hallComplete'
      ? ts.cameo.active
      : ts.cameo.queue.find((c) => c.textKey === 'cameo.alice.hallComplete');
  assert.ok(compCameo && compCameo.chars.includes('alice') && compCameo.chars.includes('rabbit'));

  // Verify Top Lanes Complete + Cheshire Branch + Tea Spinner 3x ALSO drive Rabbit Chase & top-side rank progression!
  const gTop = makePlayingAlice(4041, 'classic');
  const bTop = gTop.world.balls[0];
  gTop.missions.phase = 'active';
  gTop.missions.rankIndex = 2; // Rank 3 Caucus-Race
  gTop.missions.progress = 0;
  gTop.missions.target = 2;

  gTop.tableEntry.onEvent(gTop, { kind: 'lanesComplete', x: XC, y: 194, ballId: bTop.id }, (p) => gTop.addScore(p), () => {});
  assert.equal(gTop.tableState.rabbitChase, 1, 'Top Lanes Complete must advance Rabbit Chase');
  assert.equal(gTop.missions.progress, 1, 'Top Lanes Complete must advance Rank 3');

  bTop.vy = -500;
  gTop.tableEntry.onEvent(gTop, { kind: 'rollover', id: 'cheshireBranch', ballId: bTop.id }, (p) => gTop.addScore(p), () => {});
  assert.equal(gTop.tableState.rabbitChase, 2, 'Cheshire Branch must advance Rabbit Chase');

  // Advance past 0.6 s upper dedup window, then 3 spins of Tea-Party Spinner advance chase to 3 -> opens Rabbit Hole!
  runSteps(gTop, Math.round(0.7 / STEP), {});
  for (let s = 0; s < 3; s++) {
    gTop.tableEntry.onEvent(gTop, { kind: 'spinner', id: 'teaSpinner', dir: -1, speed: 520, ballId: bTop.id }, (p) => gTop.addScore(p), () => {});
  }
  assert.equal(gTop.tableState.hallLit, true, '3rd Tea-Party Spinner spin must finish opening Rabbit Hole');
});

test('R10d #5: Hall of Doors physics validation for r=10, r=14, and r=17 — VMAX anti-tunnelling, growth safety, and zero traps on grid drops', () => {
  const gSample = makePlayingAlice(4050, 'classic');
  gSample.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
  runSteps(gSample, Math.round(0.75 / STEP), {});
  const geo = gSample.world.geo;
  const rand = createRng(4051);

  // 1. VMAX impacts on walls, targets & rails across ALL THREE ball radii (r=10, r=14, r=17)!
  for (const rad of [R_SHRUNK, R_NORMAL, R_GROWN]) {
    for (let i = 0; i < geo.segs.length; i += 4) {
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
      const gt = makePlayingAlice(4100 + rad * 100 + i, 'classic');
      gt.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
      runSteps(gt, Math.round(0.75 / STEP), {});
      const b = gt.world.balls[0];
      b.r = rad;
      b.targetR = rad;
      b.x = mx + nx * (rad + s.t + 18);
      b.y = my + ny * (rad + s.t + 18);
      if (isOutside(b)) continue;
      b.vx = -nx * VMAX;
      b.vy = -ny * VMAX;
      for (let k = 0; k < 20; k++) {
        const ev = stepPhysics(gt.world, { left: k % 4 === 0, right: k % 4 === 2 }, rand);
        assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3, `Hall speed cap violated for r=${rad}`);
        if (ev.some((e) => e.kind === 'drain')) break;
        assert.equal(isOutside(b), false, `Hall ball r=${rad} tunneled seg ${s.id}`);
      }
      assert.equal(gt.world.resets, 0);
    }

    // 2. VMAX straight down onto swinging lower flippers inside Hall for r=10, r=14, r=17
    for (const side of ['left', 'right']) {
      for (let trial = 0; trial < 8; trial++) {
        const gt = makePlayingAlice(4200 + rad * 20 + trial, 'classic');
        gt.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
        runSteps(gt, Math.round(0.75 / STEP), {});
        const b = gt.world.balls[0];
        b.r = rad;
        b.targetR = rad;
        const fSpec = gt.world.geo.flippers;
        const L = flipperLine(side, fSpec.rest, fSpec);
        const tPos = 0.25 + (trial / 8) * 0.6;
        b.x = L.p.x + (L.q.x - L.p.x) * tPos;
        b.y = L.p.y - 42;
        b.vx = 0;
        b.vy = VMAX;
        for (let k = 0; k < 20; k++) {
          const up = k >= (trial % 5);
          const ev = stepPhysics(gt.world, { left: side === 'left' && up, right: side === 'right' && up }, rand);
          assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3);
          assert.equal(ev.some((e) => e.kind === 'drain'), false, `VMAX r=${rad} ball tunneled Hall ${side} flipper`);
        }
      }
    }
  }

  // 3. Growth safety inside Hall: growing r=10 -> r=17 right against left wall / door target never pushes outside
  {
    const gt = makePlayingAlice(4299, 'classic');
    gt.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
    runSteps(gt, Math.round(0.75 / STEP), {});
    const b = gt.world.balls[0];
    b.r = R_SHRUNK;
    b.targetR = R_GROWN;
    b.rSpeed = 20;
    b.x = XL + WALL_T + R_SHRUNK + 12;
    b.y = 342;
    b.vx = 0;
    b.vy = 0;
    runSteps(gt, Math.round(0.6 / STEP), {});
    assert.equal(isOutside(b), false, 'Growing r=10 -> r=17 against Hall side door must not push ball outside');
    assert.ok(b.r >= R_GROWN - 0.2, `Ball should grow smoothly to 17, got ${b.r.toFixed(2)}`);
    assert.equal(gt.world.resets, 0);
  }

  // 4. Exhaustive grid drop trap check across r=10, r=14, r=17 (unheld & held flippers): ZERO traps, ZERO autoNudge, ZERO resets!
  for (const rad of [R_SHRUNK, R_NORMAL, R_GROWN]) {
    for (const held of [false, true]) {
      let tested = 0;
      for (let x = XL + 34; x <= LANE_X - 34; x += 52) {
        for (let y = 136; y <= 796; y += 68) {
          const a = geo.miniArch;
          if (y < a.cy && Math.hypot(x - a.cx, y - a.cy) > a.r - rad - 10) continue;
          const gt = makePlayingAlice(4300 + rad * 100 + tested, 'classic');
          gt.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
          runSteps(gt, Math.round(0.75 / STEP), {});
          const b = gt.world.balls[0];
          let overlap = false;
          for (const s of gt.world.geo.segs) {
            const c = closestOnSeg(x, y, s.a[0], s.a[1], s.b[0], s.b[1]);
            if (Math.hypot(x - c.x, y - c.y) < rad + s.t + 2) {
              overlap = true;
              break;
            }
          }
          for (const o of gt.world.geo.circles) {
            if (Math.hypot(x - o.x, y - o.y) < rad + o.r + 2) {
              overlap = true;
              break;
            }
          }
          if (overlap) continue;
          tested++;
          b.r = rad;
          b.targetR = rad;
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
            assert.equal(ev.some((e) => e.kind === 'autoNudge'), false, `Trap autoNudge r=${rad} at (${x},${y}) held=${held}`);
            if (!gt.miniBoard || gt.miniBoard.phase !== 'active') break;
            const bb = gt.world.balls[0];
            if (!bb.scoopId && !bb.onFlipper && Math.hypot(bb.vx, bb.vy) < 22) {
              stillOffFlip += STEP;
              assert.ok(stillOffFlip <= 1.8, `Ball r=${rad} trapped at (${x},${y}) held=${held} for ${stillOffFlip.toFixed(2)}s`);
            } else {
              stillOffFlip = 0;
            }
          }
          assert.equal(gt.world.resets, 0);
        }
      }
      assert.ok(tested >= 50, `Expected >= 50 grid drop points for r=${rad} held=${held}, tested ${tested}`);
    }
  }
});

test('R10d #6: renderer cached stageBgCanvas path, zero shadowBlur/gradients, all sprites wired, reduced motion instant cut, i18n, SW precache, ?test enterMini(hall), and other 5 tables unchanged', () => {
  // 1. Direct draw checks: zero gradients, zero shadowBlur, key/door/bottle/cake/rabbit/Alice portrait drawn
  {
    const g = makePlayingAlice(4060, 'classic');
    const glow = { warm: {}, sea: {}, lantern: {} };
    const tspr = {
      key: { ready: true, img: { naturalWidth: 304, naturalHeight: 320 } },
      door: { ready: true, img: { naturalWidth: 278, naturalHeight: 320 } },
      bottle: { ready: true, img: { naturalWidth: 193, naturalHeight: 320 } },
      cake: { ready: true, img: { naturalWidth: 320, naturalHeight: 241 } },
      rabbitHop: { ready: true, img: { naturalWidth: 279, naturalHeight: 320 } },
      rabbitWatch: { ready: true, img: { naturalWidth: 153, naturalHeight: 320 } },
    };
    const cImgs = {
      alice: { ready: true, img: { naturalWidth: 235, naturalHeight: 300 } },
    };

    // Main board HALL OF DOORS plaque in en & nl
    g.tableState.hallLit = true;
    const recTopEn = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [], texts: [] };
    drawAliceTopChaseCue(makeMockCtx(recTopEn), g, 1.0, false, g.tableDef.palette, glow, 'en', t);
    assert.equal(recTopEn.gradCalls, 0);
    assert.equal(recTopEn.shadowBlurUsed, false);
    assert.ok(recTopEn.texts.some((x) => x.text === 'HALL OF DOORS'));

    const recTopNl = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [], texts: [] };
    drawAliceTopChaseCue(makeMockCtx(recTopNl), g, 1.0, false, g.tableDef.palette, glow, 'nl', t);
    assert.ok(recTopNl.texts.some((x) => x.text === 'ZAAL DER DEUREN'));

    // Hall-lantern bumper body: zero gradients, zero shadowBlur
    const recBmp = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [] };
    drawAliceHallBumperBody(makeMockCtx(recBmp), g.tableDef.palette, '#d2a64c', 0, 134, 340, 17.5, 0);
    assert.equal(recBmp.gradCalls, 0);
    assert.equal(recBmp.shadowBlurUsed, false);

    // Hall dynamic draw wires key, door, bottle, cake, rabbitHop & Alice portrait
    g.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
    runSteps(g, Math.round(0.75 / STEP), {});
    const recHall = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [], texts: [] };
    drawAliceHallDynamic(makeMockCtx(recHall), g, g.miniBoard, 0.016, 1.0, false, glow, {}, tspr, {}, cImgs);
    assert.equal(recHall.gradCalls, 0);
    assert.equal(recHall.shadowBlurUsed, false);
    assert.ok(recHall.drawImages.some((d) => d.img === tspr.key.img), 'Hall must draw sprite-alice-key.webp');
    assert.ok(recHall.drawImages.some((d) => d.img === tspr.door.img), 'Hall must draw sprite-alice-door.webp');
    assert.ok(recHall.drawImages.some((d) => d.img === tspr.bottle.img), 'Hall must draw sprite-bottle.webp');
    assert.ok(recHall.drawImages.some((d) => d.img === tspr.cake.img), 'Hall must draw sprite-cake.webp');
    assert.ok(recHall.drawImages.some((d) => d.img === tspr.rabbitHop.img), 'Hall must draw sprite-rabbit-hop.webp');
    assert.ok(recHall.drawImages.some((d) => d.img === cImgs.alice.img), 'Hall must draw Alice portrait');
  }

  // 2. Full renderer: cached stageBgCanvas path + reducedMotion instant cut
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
  const loadedUrls = [];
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
      if (val) loadedUrls.push(val);
      if (val && typeof this.onload === 'function') this.onload();
    }
  }
  globalThis.document = { createElement: () => new FakeCanvas(false) };
  globalThis.Image = FakeImage;
  try {
    const rNorm = createRenderer(new FakeCanvas(true));
    rNorm.resize(390, 844);
    const g = makePlayingAlice(4061, 'classic');
    rNorm.render(g, 0.016, 'en');
    g.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
    runSteps(g, Math.round(0.75 / STEP), {});
    rNorm.render(g, 0.016, 'en');
    assert.ok(rNorm.getStageBgStats().fade < 1, 'Normal motion must cross-fade into Hall');
    rNorm.render(g, 0.40, 'en');
    const sAfter = rNorm.getStageBgStats();
    assert.equal(sAfter.fade, 1);
    assert.equal(sAfter.miniKey, 'hall');
    const bakesBefore = sAfter.bakes;
    const blitsBefore = sAfter.cachedBlits;
    mainRec.gradCalls = 0;
    mainRec.shadowBlurUsed = false;
    for (let f = 0; f < 5; f++) rNorm.render(g, 0.016, 'en');
    const sSteady = rNorm.getStageBgStats();
    assert.equal(sSteady.bakes, bakesBefore);
    assert.equal(sSteady.cachedBlits, blitsBefore + 5);
    assert.equal(mainRec.gradCalls, 0);
    assert.equal(mainRec.shadowBlurUsed, false);
    assert.ok(loadedUrls.includes('img/alice/mini-alice-hall.webp'));
    assert.ok(loadedUrls.includes('img/alice/sprite-alice-key.webp'));
    assert.ok(loadedUrls.includes('img/alice/sprite-alice-door.webp'));

    const rRed = createRenderer(new FakeCanvas(false));
    rRed.setReducedMotion(true);
    rRed.resize(390, 844);
    const g2 = makePlayingAlice(4062, 'classic');
    rRed.render(g2, 0.016, 'en');
    g2.enterMiniBoard('hall', { holdPos: { x: 158, y: 398 } });
    runSteps(g2, Math.round(0.75 / STEP), {});
    rRed.render(g2, 0.016, 'en');
    const sRed = rRed.getStageBgStats();
    assert.equal(sRed.fade, 1, 'Reduced motion must instant-cut into Hall');
    assert.equal(sRed.liveComposites, 0, 'Reduced motion must perform zero live cross-fade composites');
  } finally {
    globalThis.document = origDoc;
    globalThis.Image = origImg;
  }

  // 3. i18n en + nl complete, strictly all-ages & 1865 book-true
  const newKeys = [
    'hud.rabbitHoleOpen',
    'mini.alice.hall.title',
    'mini.alice.hall.goal',
    'label.topLanesChase',
    'label.hallOpen',
    'label.enteringHall',
    'label.hallKey',
    'label.hallDoors',
    'label.hallDrinkMe',
    'label.hallEatMe',
    'label.hallSizeDone',
    'label.hallLittleDoor',
    'label.hallComplete',
    'cameo.alice.hallEnter',
    'cameo.alice.hallComplete',
    'cameo.alice.hallTimer',
    'cameo.alice.hallDrain',
  ];
  const forbidden = /off with|kop eraf|onthoofd|doorknob|unbirthday|tulgey|disney|follow the white rabbit|volg het witte konijn/i;
  for (const k of newKeys) {
    assert.ok(STRINGS.en[k] && STRINGS.en[k].trim().length > 0, `Missing en key: ${k}`);
    assert.ok(STRINGS.nl[k] && STRINGS.nl[k].trim().length > 0, `Missing nl key: ${k}`);
    assert.equal(forbidden.test(STRINGS.en[k]), false, `Forbidden phrase in en[${k}]: ${STRINGS.en[k]}`);
    assert.equal(forbidden.test(STRINGS.nl[k]), false, `Forbidden phrase in nl[${k}]: ${STRINGS.nl[k]}`);
  }

  // 4. SW precache bumped & lists the 3 new Alice art files
  const swSrc = fs.readFileSync(new URL('../../web/sw.js', import.meta.url), 'utf8');
  const cacheMatch = swSrc.match(/CACHE_NAME\s*=\s*'([^']+)'/);
  assert.ok(cacheMatch && cacheMatch[1] !== 'pinball-ww-v22a', 'web/sw.js CACHE_NAME must be bumped past v22a');
  const bgUrl = ALICE_TABLE.miniBoards.hall.bg;
  assert.equal(bgUrl, 'img/alice/mini-alice-hall.webp');
  for (const rel of [bgUrl, ALICE_SPRITES.key, ALICE_SPRITES.door]) {
    assert.equal(fs.existsSync(new URL(`../../web/${rel}`, import.meta.url)), true, `Asset missing: web/${rel}`);
    assert.ok(swSrc.includes(`./${rel}`), `Asset ./${rel} must be in web/sw.js precache`);
  }

  // 5. ?test enterMini('hall') hook works via getMiniBoardDef('hall')
  const gHook = makePlayingAlice(4063, 'classic');
  assert.ok(gHook.getMiniBoardDef('hall'));
  assert.equal(gHook.enterMiniBoard('hall'), 'entering');

  // 6. Other 5 tables determinism check (repeat identical runs are byte-equal & never declare hall)
  for (const tid of ['lantern', 'tide', 'atlas', 'moby', 'eighty']) {
    const a = createGame(tid, 'classic', { seed: 42 });
    const b = createGame(tid, 'classic', { seed: 42 });
    for (let i = 0; i < Math.round(5.0 / STEP); i++) {
      const inp = {
        pull: i < 40,
        pullAmount: 0.55,
        left: i % 90 === 0,
        right: i % 110 === 0,
      };
      stepFixed(a, inp);
      stepFixed(b, inp);
    }
    const sa = getGameSnapshot(a);
    const sb = getGameSnapshot(b);
    sa.balls = sa.balls.map(({ id: _id, ...rest }) => rest);
    sb.balls = sb.balls.map(({ id: _id, ...rest }) => rest);
    assert.deepEqual(sa, sb, `${tid} must remain strictly deterministic`);
    assert.equal(a.getMiniBoardDef('hall'), null, `${tid} must not declare Alice's hall mini-board`);
  }
});
