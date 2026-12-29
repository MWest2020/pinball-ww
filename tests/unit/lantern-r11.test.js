// Round 11: Lantern Festival brought to the level of the classics — river stage backgrounds, story cameos
// (Lina, Bram, the heron), the top-side lantern line, and the second board "Lina's Workshop".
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
import { createGame, stepFixed, triggerNudge, formatMiniBoardHud, getGameSnapshot } from '../../web/js/game.js';
import { createRenderer, STAGE_TABLE_CONFIG, MINI_BOARD_RENDERERS } from '../../web/js/render.js';
import {
  LANTERN_TABLE,
  LANTERN_STAGE_BGS,
  LANTERN_CHAR_PORTRAITS,
  LANTERN_SPRITES,
  LINE_LANTERNS_REQUIRED,
  getLineLanternsNeeded,
  WORKSHOP_DURATION_S,
  WORKSHOP_TASKS_REQUIRED,
  WORKSHOP_FOLD_HITS,
  WORKSHOP_HANG_HITS,
  WORKSHOP_COMPLETE_BONUS,
  WORKSHOP_FOLD_IDS,
  WORKSHOP_CANDLE_ID,
  WORKSHOP_EXIT_KICK,
  WORKSHOP_REENTRY_COOL_S,
  STORY_LINE_COOL_S,
  getLanternBackgroundStage,
} from '../../web/js/tables/lantern.js';
import {
  LANTERN_SPRITE_SPOTS,
  getFerryPose,
  drawLanternDynamic,
  drawLanternWorkshopCue,
  drawLanternWorkshopDynamic,
  drawLanternStageBackdrop,
} from '../../web/js/tables/lantern-draw.js';
import { STRINGS, t } from '../../web/js/i18n.js';
import { createBot } from './bots.mjs';

const HOLD = { x: 390, y: 350 };

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

function makePlaying(seed = 4001, mode = 'classic') {
  const g = createGame('lantern', mode, { seed });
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

function enterWorkshop(g) {
  const res = g.enterMiniBoard('workshop', { holdPos: HOLD });
  runSteps(g, Math.round(0.75 / STEP), {});
  return res;
}

function hasCameo(ts, key) {
  return ts.cameo.active?.textKey === key || ts.cameo.queue.some((c) => c.textKey === key);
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
        if (rec) rec.drawImages.push({ img, x: tx + x, y: ty + y, w, h, cx: tx + x + (w || 0) * 0.5, cy: ty + y + (h || 0) * 0.5 });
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

function newRec() {
  return { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [], texts: [] };
}

test("R11 lantern #1: Lina's Workshop declaration, identical lower flippers, zero outlanes, exact freeze/restore, HUD, held-flipper exit, 2.5 s return save", () => {
  const g = makePlaying(4010, 'classic');
  const mainGeo = g.world.geo;
  const mainFlippers = mainGeo.flippers;

  assert.ok(LANTERN_TABLE.miniBoards && LANTERN_TABLE.miniBoards.workshop, 'Lantern must declare miniBoards.workshop');
  const mbDef = LANTERN_TABLE.miniBoards.workshop;
  assert.equal(mbDef.durationS, WORKSHOP_DURATION_S);
  assert.ok(WORKSHOP_DURATION_S >= 35 && WORKSHOP_DURATION_S <= 40);
  assert.ok(mbDef.holdDuration >= 0.6 && mbDef.holdDuration <= 0.8);
  assert.equal(mbDef.returnBallSaveS, 2.5);

  g.score = 3456;
  g.topLanes = [true, false, true];
  g.skillActive = false;
  g.skillLane = 2;
  g.ballSaverLeft = 0.2;
  const ts = g.tableState;
  ts.lanternsLit = 2;
  ts.lockBoosted = true;
  ts.kickbackLit = true;
  ts.kickbackTimer = 7.25;
  ts.dropResetTimer = 0.4;
  ts.storyLineCool = 12.5;
  g.world.dropTargets.D1 = true;
  g.missions.rankIndex = 1;
  g.missions.progress = 1;
  g.missions.hintTimer = 4.5;
  g.missions.playTime = 21.0;
  const before = {
    lanternsLit: ts.lanternsLit,
    lockBoosted: ts.lockBoosted,
    kickbackTimer: ts.kickbackTimer,
    dropResetTimer: ts.dropResetTimer,
    storyLineCool: ts.storyLineCool,
    progress: g.missions.progress,
    hintTimer: g.missions.hintTimer,
    playTime: g.missions.playTime,
    topLanes: [...g.topLanes],
  };

  assert.equal(g.enterMiniBoard('workshop', { holdPos: HOLD }), 'entering');
  assert.equal(g.world.balls.length, 1);
  const enterEvs = runSteps(g, Math.round(0.75 / STEP), {});
  assert.ok(enterEvs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'workshop'));
  assert.equal(g.miniBoard.phase, 'active');

  const miniGeo = g.world.geo;
  assert.equal(miniGeo.isMiniBoard, true);
  assert.equal(miniGeo.hasOutlanes, false);
  assert.deepEqual(miniGeo.flippers, mainFlippers, 'Workshop lower flippers must match the Lantern main flippers exactly');
  assert.deepEqual(miniGeo.extraFlippers, []);
  assert.equal(g.world.outlaneSaver, false);
  assert.equal(g.world.outlaneSaveLeft, false);
  assert.equal(g.world.outlaneSaveRight, false);

  const hudEn = formatMiniBoardHud(g, 'en', t);
  const hudNl = formatMiniBoardHud(g, 'nl', t);
  assert.equal(hudEn.titleText, "Lina's Workshop");
  assert.equal(hudNl.titleText, "Lina's werkplaats");
  assert.ok(hudEn.goalText.endsWith('(0/3)') && hudEn.badgeText.endsWith(' s'));
  assert.ok(hudNl.goalText.startsWith('3 van 4') && hudNl.goalText.endsWith('(0/3)'));
  assert.ok(hudNl.goalText.length <= hudEn.goalText.length + 2, 'nl goal must fit the HUD like en (checked in a 390 px screenshot)');

  // Cradle on the left flipper for 2.5 s: main state strictly frozen
  const mbBall = g.world.balls[0];
  g.world.flippers.left.a = miniGeo.flippers.up;
  g.world.flippers.left.up = true;
  mbBall.x = miniGeo.flippers.pivots.left.x + 26;
  mbBall.y = miniGeo.flippers.pivots.left.y - 44;
  mbBall.vx = 0;
  mbBall.vy = 0;
  runSteps(g, Math.round(2.5 / STEP), { left: true });
  assert.equal(g.miniBoard && g.miniBoard.phase, 'active');
  g.addScore(500);
  assert.equal(ts.kickbackTimer, before.kickbackTimer);
  assert.equal(ts.dropResetTimer, before.dropResetTimer);
  assert.equal(ts.storyLineCool, before.storyLineCool);
  assert.equal(g.missions.progress, before.progress);
  assert.equal(g.missions.hintTimer, before.hintTimer);
  assert.equal(g.missions.playTime, before.playTime);
  const snap = getGameSnapshot(g);
  assert.ok(snap.miniBoard && snap.miniBoard.id === 'workshop' && snap.miniBoard.phase === 'active');

  // Timer exit while holding the left flipper: zero spurious flip / laneShift
  g.miniBoard.timeLeft = 0.05;
  const exitEvs = runSteps(g, Math.round(0.8 / STEP), { left: true });
  assert.ok(exitEvs.some((e) => e.kind === 'miniBoardExit' && e.id === 'workshop' && e.reason === 'timer'));
  assert.equal(exitEvs.some((e) => e.kind === 'flip' || e.kind === 'laneShift'), false);
  assert.equal(g.miniBoard, null);
  assert.equal(g.world.geo, mainGeo);
  assert.equal(g.world.dropTargets.D1, true, 'Main drop-target state restored');
  assert.equal(g.score, 3456 + 500);
  assert.deepEqual(g.topLanes, before.topLanes);
  assert.equal(g.skillLane, 2);
  assert.equal(ts.lanternsLit, before.lanternsLit);
  assert.equal(ts.lockBoosted, before.lockBoosted);
  assert.ok(g.ballSaverLeft >= 2.2, `Return save must be ~2.5 s, got ${g.ballSaverLeft}`);
  assert.equal(g.drains, 0);
  assert.ok(hasCameo(ts, 'cameo.lantern.workshopTimer'), 'Timer exit queues Bram');

  // Unflipped return (exit kick into the right inlane) must be caught by the 2.5 s return save
  const gSave = makePlaying(4011, 'classic');
  gSave.ballSaverLeft = 0;
  enterWorkshop(gSave);
  gSave.miniBoard.timeLeft = 0.03;
  const saveEvs = runSteps(gSave, Math.round(2.6 / STEP), {});
  assert.ok(saveEvs.some((e) => e.kind === 'miniBoardExit' && e.id === 'workshop'));
  assert.ok(saveEvs.some((e) => e.kind === 'ballSaved'), 'Unflipped returned ball must be saved');
  assert.equal(gSave.drains, 0);
  assert.equal(gSave.ballNumber, 1);
});

test('R11 lantern #2: strict ball conservation on timer, drain and complete exits with the deterministic left-inlane return', () => {
  for (const reason of ['timer', 'drain', 'complete']) {
    const g = makePlaying(4020 + reason.length, 'classic');
    const ballNum = g.ballNumber;
    g.enterMiniBoard('workshop', { holdPos: HOLD });
    let entered = false;
    let exited = null;
    let triggered = false;
    for (let step = 0; step < Math.round(4.0 / STEP); step++) {
      g.frameEvents = [];
      const ev = stepFixed(g, {});
      assert.equal(g.world.balls.length, 1, `reason=${reason} step=${step}: expected exactly 1 ball`);
      const b = g.world.balls[0];
      assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y));
      for (const e of ev) {
        if (e.kind === 'miniBoardEnter' && e.id === 'workshop') entered = true;
        if (e.kind === 'miniBoardExit' && e.id === 'workshop') exited = e.reason;
      }
      if (entered && !triggered && g.miniBoard && g.miniBoard.phase === 'active') {
        triggered = true;
        if (reason === 'timer') {
          g.miniBoard.timeLeft = 0.04;
        } else if (reason === 'drain') {
          b.x = XC;
          b.y = DRAIN_Y + 6;
          b.vx = 0;
          b.vy = 320;
        } else {
          const add = (p) => g.addScore(p);
          const noop = () => {};
          const mb = g.miniBoard;
          mb.def.onEvent(g, mb, { kind: 'scoop', id: WORKSHOP_CANDLE_ID }, add, noop);
          mb.def.onEvent(g, mb, { kind: 'target', id: 'WP1', bank: 'wsPaint' }, add, noop);
          mb.def.onEvent(g, mb, { kind: 'target', id: 'WP2', bank: 'wsPaint' }, add, noop);
          for (let h = 0; h < WORKSHOP_HANG_HITS; h++) mb.def.onEvent(g, mb, { kind: 'bumper', index: h % 2 }, add, noop);
        }
      }
      if (exited) {
        const out = g.world.balls[0];
        assert.ok(Math.abs(out.x - WORKSHOP_EXIT_KICK.x) <= 2);
        assert.ok(Math.abs(out.y - WORKSHOP_EXIT_KICK.y) <= 2);
        assert.equal(out.vx, WORKSHOP_EXIT_KICK.vx);
        assert.equal(out.vy, WORKSHOP_EXIT_KICK.vy);
        break;
      }
    }
    assert.equal(entered, true, `reason=${reason}: must enter`);
    assert.equal(exited, reason, `reason=${reason}: must exit with that reason`);
    assert.equal(g.ballNumber, ballNum);
    assert.equal(g.drains, 0);
    assert.equal(g.world.resets, 0);
  }

  // The returned ball rolls down the left inlane onto the left flipper (no trap)
  const g = makePlaying(4025, 'classic');
  enterWorkshop(g);
  g.miniBoard.timeLeft = 0.03;
  runSteps(g, Math.round(0.7 / STEP), {});
  assert.equal(g.miniBoard, null);
  let reachedFlipper = false;
  for (let i = 0; i < Math.round(2.0 / STEP); i++) {
    g.frameEvents = [];
    stepFixed(g, {});
    const b = g.world.balls[0];
    if (b && b.y > 800) {
      reachedFlipper = true;
      break;
    }
  }
  assert.ok(reachedFlipper, 'Exit kick must feed the left inlane towards the flipper');
});

test('R11 lantern #3: multiball blocked in the workshop, deferral during multiball consumed on ramp/scoop, cleared at ball end, nudge/tilt decay', () => {
  {
    const g = makePlaying(4030, 'classic');
    enterWorkshop(g);
    assert.equal(g.miniBoard.phase, 'active');
    assert.equal(g.isTableMultiballBlocked(), true);
    g.queueMultiball(2);
    assert.equal(g.pendingLaunches, 0);
  }
  {
    // Lit workshop shot during Festival Multiball -> deferred, then consumed on the Lantern Saucer
    const g = makePlaying(4031, 'classic');
    g.tableState.multiball = true;
    g.queueMultiball(1);
    runSteps(g, Math.round(0.6 / STEP), {});
    assert.ok(g.world.balls.length >= 2);
    g.tableState.workshopLit = true;
    const b = g.world.balls[0];
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'bridgeRamp', x: 390, y: 350, ballId: b.id }, (p) => g.addScore(p), () => {});
    assert.equal(g.miniBoard, null);
    assert.equal(g.deferredMiniBoard && g.deferredMiniBoard.id, 'workshop');
    assert.equal(g.tableState.workshopLit, false);

    g.world.balls = [g.world.balls[0]];
    const b0 = g.world.balls[0];
    b0.layer = 0;
    b0.scoopId = null;
    b0.gate = true;
    b0.x = 220;
    b0.y = 480;
    b0.vx = 0;
    b0.vy = 0;
    g.pendingLaunches = 0;
    g.tableState.multiball = false;
    runSteps(g, Math.round(0.25 / STEP), {});
    assert.equal(g.miniBoard, null, 'Deferred workshop waits for a ramp or scoop');
    assert.equal(g.deferredMiniBoard && g.deferredMiniBoard.id, 'workshop');
    const sc = g.world.geo.scoops[0];
    b0.x = sc.x;
    b0.y = sc.y;
    b0.vx = 0;
    b0.vy = 0;
    b0.scoopCool = 0;
    const evs = runSteps(g, Math.round(0.8 / STEP), {});
    assert.equal(g.deferredMiniBoard, null);
    assert.ok(evs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'workshop'));
  }
  {
    const g = makePlaying(4032, 'classic');
    g.ballSaverLeft = 0;
    g.tableState.multiball = true;
    g.queueMultiball(1);
    runSteps(g, Math.round(0.5 / STEP), {});
    assert.equal(g.enterMiniBoard('workshop', { holdPos: HOLD }), 'deferred');
    g.pendingLaunches = 0;
    g.tableState.multiball = false;
    g.tableState.multiballSaverLeft = 0;
    g.world.balls = [g.world.balls[0]];
    const b = g.world.balls[0];
    b.x = XC;
    b.y = DRAIN_Y + 10;
    b.vx = 0;
    b.vy = 300;
    runSteps(g, Math.round(1.8 / STEP), {});
    assert.equal(g.deferredMiniBoard, null, 'Deferred workshop is cleared at ball end');
    assert.equal(g.miniBoard, null);
  }
  {
    const g = makePlaying(4033, 'classic');
    enterWorkshop(g);
    assert.equal(triggerNudge(g, 1), true);
    const heat0 = g.tiltHeat;
    runSteps(g, Math.round(0.4 / STEP), {});
    assert.equal(g.nudgeCool, 0);
    assert.ok(g.tiltHeat < heat0);
  }
});

test('R11 lantern #4: top-side lantern line (N=3 via orbits / top lanes) -> To the workshop -> 3 of 4 tasks, rank tie-in, lock lantern, cooldown and cameos', () => {
  const g = makePlaying(4040, 'classic');
  const ts = g.tableState;
  const b = g.world.balls[0];
  const add = (p) => g.addScore(p);
  const labels = [];
  const emit = (k, pts) => labels.push({ k, pts });
  assert.equal(LINE_LANTERNS_REQUIRED, 3);

  g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left', x: 60, y: 300, ballId: b.id }, add, emit);
  assert.equal(ts.lineLanterns, 1);
  assert.equal(ts.workshopLit, false);
  assert.ok(labels.some((l) => l.k === 'label.lanternHung'));
  g.tableEntry.onEvent(g, { kind: 'lanesComplete', x: 254, y: 200 }, add, emit);
  assert.equal(ts.lineLanterns, 2);
  g.tableEntry.onEvent(g, { kind: 'orbit', side: 'right', x: 440, y: 300, ballId: b.id }, add, emit);
  assert.equal(ts.lineLanterns, 3);
  assert.equal(ts.workshopLit, true);
  assert.ok(labels.some((l) => l.k === 'label.workshopLit'));
  assert.ok(hasCameo(ts, 'cameo.lantern.workshopLit'));
  assert.ok(ts.ferryCargo > 0, "Bram's ferry carries a lantern away");

  // While lit, an orbit is the second way in (top side)
  {
    const go = makePlaying(4047, 'classic');
    go.tableState.workshopLit = true;
    go.tableState.lineLanterns = 3;
    const bo = go.world.balls[0];
    go.tableEntry.onEvent(go, { kind: 'orbit', side: 'right', x: 150, y: 60, ballId: bo.id }, (p) => go.addScore(p), () => {});
    assert.ok(go.miniBoard && go.miniBoard.id === 'workshop' && go.miniBoard.phase === 'entering');
    assert.equal(go.tableState.lineLanterns, 0);
  }

  // Rank 2 (Bridge Crossing) at 0/2: the entering Bridge Ramp shot still counts for the rank
  g.missions.phase = 'active';
  g.missions.rankIndex = 1;
  g.missions.progress = 0;
  g.missions.target = 2;
  const rampEv = { kind: 'ramp', id: 'bridgeRamp', x: 392, y: 352, ballId: b.id };
  g.tableEntry.onEvent(g, rampEv, add, emit);
  assert.ok(g.miniBoard && g.miniBoard.id === 'workshop' && g.miniBoard.phase === 'entering');
  assert.deepEqual(g.miniBoard.holdPos, { x: 392, y: 352 });
  assert.equal(ts.workshopLit, false);
  assert.equal(ts.lineLanterns, 0);
  g.notifyMissionEvent(rampEv);
  assert.equal(g.missions.progress, 1, 'Entering Bridge Ramp shot counts toward Rank 2');

  runSteps(g, Math.round(0.75 / STEP), {});
  assert.equal(g.miniBoard.phase, 'active');
  assert.equal(ts.workshopEntries, 1);
  assert.ok(hasCameo(ts, 'cameo.lantern.workshopEnter'));

  // Fold (2 of 3 drops, 3rd clears the bank), Paint (both pots), Candle saucer -> complete
  const mb = g.miniBoard;
  assert.equal(WORKSHOP_TASKS_REQUIRED, 3);
  assert.equal(WORKSHOP_FOLD_HITS, 2);
  for (const id of WORKSHOP_FOLD_IDS) {
    g.world.dropTargets[id] = true;
    mb.def.onEvent(g, mb, { kind: 'dropTarget', id, bank: 'wsFold' }, add, emit);
  }
  assert.equal(mb.state.foldDone, true);
  assert.equal(mb.state.foldBanks, 1);
  mb.def.onEvent(g, mb, { kind: 'target', id: 'WP1', bank: 'wsPaint' }, add, emit);
  assert.equal(mb.state.paintDone, false, 'Both paint pots are needed');
  mb.def.onEvent(g, mb, { kind: 'target', id: 'WP2', bank: 'wsPaint' }, add, emit);
  assert.equal(mb.state.paintDone, true);
  assert.equal(formatMiniBoardHud(g, 'en', t).goalText.endsWith('(2/3)'), true);
  const scoreBefore = g.score;
  const lockBefore = ts.lanternsLit;
  mb.def.onEvent(g, mb, { kind: 'scoop', id: WORKSHOP_CANDLE_ID }, add, emit);
  assert.equal(mb.state.candleDone, true);
  assert.equal(mb.state.completed, true);
  assert.equal(g.miniBoard.phase, 'exiting');
  assert.equal(g.miniBoard.exitReason, 'complete');
  assert.ok(g.score >= scoreBefore + WORKSHOP_COMPLETE_BONUS);

  const exitEvs = runSteps(g, Math.round(0.75 / STEP), {});
  assert.ok(exitEvs.some((e) => e.kind === 'miniBoardExit' && e.reason === 'complete'));
  assert.equal(g.miniBoard, null);
  assert.equal(ts.workshopCompletions, 1);
  assert.equal(ts.lanternsLit, lockBefore + 1, 'A finished workshop lights one Festival lock lantern');
  assert.equal(g.missions.phase, 'readyStart', 'Workshop completion during Rank 2 (1/2) completes Bridge Crossing');
  const comp = ts.cameo.active?.textKey === 'cameo.lantern.workshopComplete'
    ? ts.cameo.active
    : ts.cameo.queue.find((c) => c.textKey === 'cameo.lantern.workshopComplete');
  assert.ok(comp && comp.chars.includes('lina') && comp.chars.includes('bram') && comp.chars.includes('heron'));

  // Re-entry pause: hangs do not count for WORKSHOP_REENTRY_COOL_S of real play
  assert.ok(ts.workshopCool > WORKSHOP_REENTRY_COOL_S - 0.5 && ts.workshopCool <= WORKSHOP_REENTRY_COOL_S);
  g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left', x: 60, y: 300, ballId: g.world.balls[0].id }, add, emit);
  assert.equal(ts.lineLanterns, 0);
  ts.workshopCool = 0;
  g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left', x: 60, y: 300, ballId: g.world.balls[0].id }, add, emit);
  assert.equal(ts.lineLanterns, 1);

  // Each later visit needs 2 more lanterns (3, 5, 7, 9 max), like the classics' climbs
  assert.equal(getLineLanternsNeeded({ workshopEntries: 0 }), 3);
  assert.equal(ts.workshopEntries, 1);
  assert.equal(getLineLanternsNeeded(ts), 5);
  assert.equal(getLineLanternsNeeded({ workshopEntries: 2 }), 7);
  assert.equal(getLineLanternsNeeded({ workshopEntries: 9 }), 9);
  for (let k = 0; k < 3; k++) {
    g.tableEntry.onEvent(g, { kind: 'lanesComplete', x: 254, y: 200 }, add, emit);
  }
  assert.equal(ts.lineLanterns, 4);
  assert.equal(ts.workshopLit, false, 'Second visit is not lit at 4 of 5');
  g.tableEntry.onEvent(g, { kind: 'lanesComplete', x: 254, y: 200 }, add, emit);
  assert.equal(ts.workshopLit, true, 'Second visit lights at 5 of 5');

  // Rank 3 (Lantern Sweep, orbit combo) and Rank 4 (Light the Lock) also advance on completion
  for (const [rankIndex, target] of [[2, 2], [3, 3]]) {
    const gr = makePlaying(4041 + rankIndex, 'classic');
    gr.missions.phase = 'active';
    gr.missions.rankIndex = rankIndex;
    gr.missions.progress = 0;
    gr.missions.target = target;
    enterWorkshop(gr);
    const m = gr.miniBoard;
    const a2 = (p) => gr.addScore(p);
    m.def.onEvent(gr, m, { kind: 'scoop', id: WORKSHOP_CANDLE_ID }, a2, () => {});
    m.def.onEvent(gr, m, { kind: 'target', id: 'WP1', bank: 'wsPaint' }, a2, () => {});
    m.def.onEvent(gr, m, { kind: 'target', id: 'WP2', bank: 'wsPaint' }, a2, () => {});
    for (let h = 0; h < WORKSHOP_HANG_HITS; h++) m.def.onEvent(gr, m, { kind: 'bumper', index: h % 2 }, a2, () => {});
    runSteps(gr, Math.round(0.75 / STEP), {});
    assert.equal(gr.missions.progress, 1, `Workshop completion advances rank index ${rankIndex}`);
  }

  // Rank 5 (Lantern Gathering) stays a pure Lantern Saucer rank
  const g5 = makePlaying(4046, 'classic');
  g5.missions.phase = 'active';
  g5.missions.rankIndex = 4;
  g5.missions.progress = 0;
  g5.missions.target = 2;
  enterWorkshop(g5);
  const m5 = g5.miniBoard;
  const a5 = (p) => g5.addScore(p);
  m5.def.onEvent(g5, m5, { kind: 'scoop', id: WORKSHOP_CANDLE_ID }, a5, () => {});
  m5.def.onEvent(g5, m5, { kind: 'target', id: 'WP1', bank: 'wsPaint' }, a5, () => {});
  m5.def.onEvent(g5, m5, { kind: 'target', id: 'WP2', bank: 'wsPaint' }, a5, () => {});
  runSteps(g5, Math.round(0.75 / STEP), {});
  assert.equal(g5.missions.progress, 0);
});

test('R11 lantern #5: physics — workshop VMAX anti-tunnelling, speed cap, zero traps on grid drops; main board geometry unchanged', () => {
  // Main board: no new collidable piece (lantern line, ferry, heron and Lina are visual only)
  {
    const g = createGame('lantern', 'classic', { seed: 1 });
    const geo = g.world.geo;
    let h = 2166136261 >>> 0;
    const mix = (n) => {
      h ^= Math.round(n * 100) | 0;
      h = Math.imul(h, 16777619) >>> 0;
    };
    for (const s of geo.segs) {
      mix(s.a[0]);
      mix(s.a[1]);
      mix(s.b[0]);
      mix(s.b[1]);
      mix(s.t);
      mix(s.e);
    }
    for (const c of geo.circles) {
      mix(c.x);
      mix(c.y);
      mix(c.r);
      mix(c.e || 0);
    }
    assert.equal(geo.segs.length, 93);
    assert.equal(geo.circles.length, 27);
    assert.equal(h >>> 0, 306123710, 'Lantern main-board geometry must be identical to round 10');
  }

  const rand = createRng(4051);
  const sample = makePlaying(4050, 'classic');
  enterWorkshop(sample);
  const geo = sample.world.geo;

  for (let i = 0; i < geo.segs.length; i += 2) {
    const s = geo.segs[i];
    const mx = (s.a[0] + s.b[0]) * 0.5;
    const my = (s.a[1] + s.b[1]) * 0.5;
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1;
    let nx = -(s.b[1] - s.a[1]) / len;
    let ny = (s.b[0] - s.a[0]) / len;
    if (nx * (XC - mx) + ny * (500 - my) < 0) {
      nx = -nx;
      ny = -ny;
    }
    const gt = makePlaying(4100 + i, 'classic');
    enterWorkshop(gt);
    const b = gt.world.balls[0];
    b.x = mx + nx * (R + s.t + 18);
    b.y = my + ny * (R + s.t + 18);
    if (isOutside(b)) continue;
    b.vx = -nx * VMAX;
    b.vy = -ny * VMAX;
    for (let k = 0; k < 20; k++) {
      const ev = stepPhysics(gt.world, { left: k % 4 === 0, right: k % 4 === 2 }, rand);
      assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3, 'Workshop speed cap must hold');
      if (ev.some((e) => e.kind === 'drain')) break;
      assert.equal(isOutside(b), false, `Workshop ball tunnelled seg ${s.id}`);
    }
    assert.equal(gt.world.resets, 0);
  }

  // VMAX into posts, bumpers and the candle saucer rim from 8 directions
  for (const o of geo.circles) {
    for (let d = 0; d < 8; d++) {
      const ang = (d / 8) * Math.PI * 2;
      const gt = makePlaying(4400 + d, 'classic');
      enterWorkshop(gt);
      const b = gt.world.balls[0];
      b.x = o.x + Math.cos(ang) * (o.r + R + 20);
      b.y = o.y + Math.sin(ang) * (o.r + R + 20);
      if (isOutside(b)) continue;
      b.vx = -Math.cos(ang) * VMAX;
      b.vy = -Math.sin(ang) * VMAX;
      for (let k = 0; k < 16; k++) {
        stepPhysics(gt.world, {}, rand);
        assert.ok(Math.hypot(b.x - o.x, b.y - o.y) >= o.r + R - 3, `Ball tunnelled into ${o.id}`);
        assert.equal(isOutside(b), false);
      }
    }
  }

  for (const side of ['left', 'right']) {
    for (let trial = 0; trial < 10; trial++) {
      const gt = makePlaying(4200 + trial, 'classic');
      enterWorkshop(gt);
      const b = gt.world.balls[0];
      const fSpec = gt.world.geo.flippers;
      const L = flipperLine(side, fSpec.rest, fSpec);
      const tPos = 0.25 + (trial / 10) * 0.6;
      b.x = L.p.x + (L.q.x - L.p.x) * tPos;
      b.y = L.p.y - 42;
      b.vx = 0;
      b.vy = VMAX;
      for (let k = 0; k < 20; k++) {
        const up = k >= trial % 5;
        const ev = stepPhysics(gt.world, { left: side === 'left' && up, right: side === 'right' && up }, rand);
        assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3);
        assert.equal(ev.some((e) => e.kind === 'drain'), false, `VMAX ball tunnelled the workshop ${side} flipper`);
      }
    }
  }

  // Inlane funnels feed the flippers: never a dead ball resting over a flipper pivot (round-11 regression: a
  // funnel ending 18 u outside the Lantern pivot left a dead ball there that flipping could not free)
  for (let seed = 701; seed <= 704; seed++) {
    const gt = createGame('lantern', 'classic', { seed });
    const b = gt.world.balls[0];
    gt.world.plungerBall = null;
    gt.phase = 'playing';
    b.gate = true;
    b.ridingLaunch = false;
    b.x = 254;
    b.y = 420;
    gt.enterMiniBoard('workshop');
    const bot = createBot('length');
    let near = 0;
    let active = 0;
    for (let k = 0; k < Math.round(12 / STEP); k++) {
      gt.frameEvents = [];
      stepFixed(gt, bot(gt));
      if (!gt.miniBoard) break;
      if (gt.miniBoard.phase !== 'active') continue;
      active += STEP;
      const bb = gt.world.balls[0];
      for (const side of ['left', 'right']) {
        const pv = gt.world.geo.flippers.pivots[side];
        if (Math.abs(bb.x - pv.x) < 22 && bb.y < pv.y + 4 && bb.y > pv.y - 40) near += STEP;
      }
    }
    // Old funnel: ~9.3 s of 11.3 s parked over the right pivot; fixed funnel: <= 1.5 s
    assert.ok(near < 4.0, `seed ${seed}: ball parked over a flipper pivot for ${near.toFixed(1)} of ${active.toFixed(1)} s`);
  }

  // Exhaustive grid drops (no input & held flippers): zero traps, zero autoNudge, zero resets
  for (const held of [false, true]) {
    let tested = 0;
    for (let x = XL + 32; x <= LANE_X - 32; x += 48) {
      for (let y = 130; y <= 800; y += 64) {
        const a = geo.miniArch;
        if (y < a.cy && Math.hypot(x - a.cx, y - a.cy) > a.r - 24) continue;
        let overlap = false;
        for (const s of geo.segs) {
          const c = closestOnSeg(x, y, s.a[0], s.a[1], s.b[0], s.b[1]);
          if (Math.hypot(x - c.x, y - c.y) < R + s.t + 2) {
            overlap = true;
            break;
          }
        }
        for (const o of geo.circles) {
          if (Math.hypot(x - o.x, y - o.y) < R + o.r + 2) {
            overlap = true;
            break;
          }
        }
        if (overlap) continue;
        const gt = makePlaying(4300 + tested, 'classic');
        enterWorkshop(gt);
        tested++;
        const b = gt.world.balls[0];
        b.x = x;
        b.y = y;
        b.vx = 0;
        b.vy = 0;
        if (held) {
          gt.world.flippers.left.a = gt.world.geo.flippers.up;
          gt.world.flippers.right.a = gt.world.geo.flippers.up;
        }
        let still = 0;
        const inp = held ? { left: true, right: true } : {};
        for (let k = 0; k < Math.round(5.0 / STEP); k++) {
          gt.frameEvents = [];
          const ev = stepFixed(gt, inp);
          assert.equal(ev.some((e) => e.kind === 'autoNudge'), false, `Trap autoNudge at (${x},${y}) held=${held}`);
          if (!gt.miniBoard || gt.miniBoard.phase !== 'active') break;
          const bb = gt.world.balls[0];
          if (!bb.scoopId && !bb.onFlipper && Math.hypot(bb.vx, bb.vy) < 22) {
            still += STEP;
            assert.ok(still <= 1.8, `Ball trapped at (${x},${y}) held=${held} for ${still.toFixed(2)} s`);
          } else {
            still = 0;
          }
        }
        assert.equal(gt.world.resets, 0);
      }
    }
    assert.ok(tested >= 60, `Expected >= 60 grid drop points, tested ${tested}`);
  }
});

test('R11 lantern #6: story arc — start, rank starts, Festival Multiball, finale start and parade end cameos; rate-limited heron lines; one at a time', () => {
  const g = makePlaying(4060, 'calm');
  const ts = g.tableState;
  assert.equal(ts.cameo.active && ts.cameo.active.textKey, 'cameo.lantern.start');
  assert.equal(ts.cameo.active.char, 'lina');

  // Rank starts 2..5 (rank 1 is opened by the start line and by the parade-end line)
  const ms = g.missions;
  const expected = { 1: 'cameo.lantern.rank2', 2: 'cameo.lantern.rank3', 3: 'cameo.lantern.rank4', 4: 'cameo.lantern.rank5' };
  for (let r = 0; r < 4; r++) {
    ms.phase = 'readyStart';
    ms.rankIndex = r;
    runSteps(g, 1, {});
    g.notifyMissionEvent({ kind: 'scoop', id: 'lanternLock' });
    assert.equal(ms.phase, 'active');
    assert.equal(ms.rankIndex, r + 1);
    runSteps(g, 1, {});
    assert.ok(hasCameo(ts, expected[r + 1]), `Rank ${r + 2} start cameo`);
  }
  // Queue stays bounded and at most one is active
  assert.ok(ts.cameo.queue.length <= 6);

  // Festival Multiball start -> Bram
  const g2 = makePlaying(4061, 'classic');
  const t2 = g2.tableState;
  t2.lanternsLit = 2;
  g2.tableEntry.onEvent(g2, { kind: 'scoop', id: 'lanternLock', x: 394, y: 448 }, (p) => g2.addScore(p), () => {});
  assert.equal(t2.multiball, true);
  assert.ok(hasCameo(t2, 'cameo.lantern.festival'));

  // Finale start and a won parade (calm: 6 jackpots end the finale)
  const g3 = makePlaying(4062, 'calm');
  const t3 = g3.tableState;
  g3.missions.phase = 'readyStart';
  g3.missions.rankIndex = 4;
  runSteps(g3, 1, {});
  g3.notifyMissionEvent({ kind: 'scoop', id: 'lanternLock' });
  assert.equal(g3.missions.phase, 'finale');
  runSteps(g3, 1, {});
  assert.ok(hasCameo(t3, 'cameo.lantern.finaleStart'));
  for (let i = 0; i < 6 && g3.missions.phase === 'finale'; i++) {
    g3.notifyMissionEvent({ kind: 'ramp', id: 'bridgeRamp' });
  }
  assert.notEqual(g3.missions.phase, 'finale');
  runSteps(g3, 1, {});
  const won = t3.cameo.active?.textKey === 'cameo.lantern.finaleWon' ? t3.cameo.active : t3.cameo.queue.find((c) => c.textKey === 'cameo.lantern.finaleWon');
  assert.ok(won && won.chars.includes('bram') && won.chars.includes('heron'), 'Won parade: group cameo');

  // Occasional heron lines: rate-limited to one per STORY_LINE_COOL_S of real play, only when the queue is idle
  const g4 = makePlaying(4063, 'classic');
  const t4 = g4.tableState;
  t4.cameo.active = null;
  t4.cameo.queue.length = 0;
  const add4 = (p) => g4.addScore(p);
  g4.tableEntry.onEvent(g4, { kind: 'ramp', id: 'bridgeRamp', x: 390, y: 350 }, add4, () => {});
  assert.equal(t4.cameo.active && t4.cameo.active.textKey, 'cameo.lantern.heronBridge');
  assert.equal(t4.cameo.active.char, 'heron');
  assert.equal(t4.storyLineCool, STORY_LINE_COOL_S);
  t4.cameo.active = null;
  g4.tableEntry.onEvent(g4, { kind: 'target', id: 'L1', bank: 'river' }, add4, () => {});
  g4.tableEntry.onEvent(g4, { kind: 'target', id: 'L2', bank: 'river' }, add4, () => {});
  assert.equal(t4.cameo.active, null, 'Second heron line within the cooldown is suppressed');
  t4.storyLineCool = 0;
  g4.tableEntry.onEvent(g4, { kind: 'target', id: 'L1', bank: 'river' }, add4, () => {});
  g4.tableEntry.onEvent(g4, { kind: 'target', id: 'L2', bank: 'river' }, add4, () => {});
  assert.equal(t4.cameo.active && t4.cameo.active.textKey, 'cameo.lantern.heronReeds');
  // Cooldown ticks only in real play
  g4.phase = 'returning';
  const cool0 = t4.storyLineCool;
  runSteps(g4, 60, {});
  assert.equal(t4.storyLineCool, cool0);
});

test('R11 lantern #7: stages, sprites and renderer — stage mapping, cached stage path, zero gradients/shadowBlur, reduced motion, sprite spots clear of every shot', () => {
  // Stage mapping: rank 1..5 -> stage 1..5, finale -> 6
  assert.equal(LANTERN_STAGE_BGS.length, 6);
  for (let r = 0; r < 5; r++) assert.equal(getLanternBackgroundStage({ phase: 'active', rankIndex: r }), r);
  assert.equal(getLanternBackgroundStage({ phase: 'readyStart', rankIndex: 2 }), 2);
  assert.equal(getLanternBackgroundStage({ phase: 'finale', rankIndex: 4 }), 5);
  assert.equal(getLanternBackgroundStage(null), 0);
  const cfg = STAGE_TABLE_CONFIG.lantern;
  assert.ok(cfg && cfg.drawCameo && cfg.drawBackdrop);
  assert.deepEqual(cfg.urls, LANTERN_STAGE_BGS);
  assert.deepEqual(cfg.charUrls, LANTERN_CHAR_PORTRAITS);
  assert.deepEqual(cfg.spriteUrls, LANTERN_SPRITES);
  assert.ok(MINI_BOARD_RENDERERS['lantern:workshop']);
  assert.equal(LANTERN_TABLE.fieldImg, 'img/field-lantern-2.webp', 'Old field art stays as the loading fallback');

  // Sprite spots never cover a target, saucer, bumper, ramp entrance, top lane or the drop/river banks
  const g = makePlaying(4070, 'classic');
  const geo = g.world.geo;
  const aspect = { heron: 189 / 320, lina: 130 / 320, ferry: 320 / 153 };
  const rects = [];
  for (const key of ['heron', 'lina']) {
    const s = LANTERN_SPRITE_SPOTS[key];
    const w = s.h * aspect[key];
    const r = { key, x0: s.x - w / 2, x1: s.x + w / 2, y0: s.y - s.h / 2 - 2, y1: s.y + s.h / 2 + 2 };
    if (s.plankW) {
      // Lina's little jetty (plank + posts) counts as part of her spot
      r.x0 = Math.min(r.x0, s.plankX - s.plankW / 2);
      r.x1 = Math.max(r.x1, s.plankX + s.plankW / 2);
      r.y1 = Math.max(r.y1, s.plankY + s.plankH + 6);
    }
    rects.push(r);
  }
  {
    const f = LANTERN_SPRITE_SPOTS.ferry;
    const w = f.h * aspect.ferry;
    rects.push({ key: 'ferry', x0: f.xMin - w / 2, x1: f.xMax + w / 2, y0: f.y - f.h / 2 - 2, y1: f.y + f.h / 2 + 2 });
  }
  const distRect = (r, x, y) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1));
  for (const r of rects) {
    for (const tg of [...geo.standTargets, ...geo.dropTargets]) {
      for (let k = 0; k <= 4; k++) {
        const x = tg.a[0] + (tg.b[0] - tg.a[0]) * (k / 4);
        const y = tg.a[1] + (tg.b[1] - tg.a[1]) * (k / 4);
        assert.ok(distRect(r, x, y) >= 14, `${r.key} sprite too close to target ${tg.id}`);
      }
    }
    for (const sc of geo.scoops) assert.ok(distRect(r, sc.x, sc.y) >= sc.r + 4, `${r.key} covers saucer`);
    for (const o of geo.circles) {
      if (o.kind === 'bumper') assert.ok(distRect(r, o.x, o.y) >= o.r + 8, `${r.key} covers a bumper`);
    }
    const mouth = geo.ramps[0].pts[0];
    assert.ok(distRect(r, mouth[0], mouth[1]) >= 60, `${r.key} covers the Bridge Ramp entrance`);
    for (const lane of geo.lanes) assert.ok(distRect(r, (lane.x0 + lane.x1) / 2, lane.y) >= 30, `${r.key} covers a top lane`);
  }

  // Reduced motion: the ferry stays still; normal motion: it drifts within its band
  const p0 = { ...getFerryPose(0, true, {}) };
  const p1 = { ...getFerryPose(37.3, true, {}) };
  assert.deepEqual(p0, p1);
  const m0 = { ...getFerryPose(2, false, {}) };
  const m1 = { ...getFerryPose(9, false, {}) };
  assert.notEqual(m0.x, m1.x);
  for (const m of [m0, m1]) {
    assert.ok(m.x >= LANTERN_SPRITE_SPOTS.ferry.xMin - 1e-6 && m.x <= LANTERN_SPRITE_SPOTS.ferry.xMax + 1e-6);
  }

  // Direct draw: all 4 sprites wired, zero gradients and zero shadowBlur, plaque in en + nl
  const glow = { warm: {}, sea: {}, lantern: {} };
  const spr = {
    ferry: { ready: true, img: { naturalWidth: 320, naturalHeight: 153 } },
    heron: { ready: true, img: { naturalWidth: 189, naturalHeight: 320 } },
    paper: { ready: true, img: { naturalWidth: 201, naturalHeight: 320 } },
    lina: { ready: true, img: { naturalWidth: 130, naturalHeight: 320 } },
  };
  g.tableState.lineLanterns = 2;
  g.tableState.ferryCargo = 0.5;
  const rec = newRec();
  drawLanternDynamic(makeMockCtx(rec), g, 0.016, 3.0, false, glow, {}, spr, {}, 'en', t);
  assert.equal(rec.gradCalls, 0);
  assert.equal(rec.shadowBlurUsed, false);
  for (const k of ['ferry', 'heron', 'paper', 'lina']) {
    assert.ok(rec.drawImages.some((d) => d.img === spr[k].img), `Main board must draw sprite ${k}`);
  }
  g.tableState.workshopLit = true;
  const recEn = newRec();
  drawLanternWorkshopCue(makeMockCtx(recEn), g, 1.0, false, g.tableDef.palette, glow, 'en', t);
  assert.ok(recEn.texts.some((x) => x.text === 'TO THE WORKSHOP'));
  assert.equal(recEn.gradCalls, 0);
  const recNl = newRec();
  drawLanternWorkshopCue(makeMockCtx(recNl), g, 1.0, false, g.tableDef.palette, glow, 'nl', t);
  assert.ok(recNl.texts.some((x) => x.text === 'NAAR DE WERKPLAATS'));

  // Reduced-motion main draw is identical at two different times (no bobbing, no drifting)
  const recA = newRec();
  const recB = newRec();
  drawLanternDynamic(makeMockCtx(recA), g, 0.016, 1.0, true, glow, {}, spr, {}, 'en', t);
  drawLanternDynamic(makeMockCtx(recB), g, 0.016, 7.7, true, glow, {}, spr, {}, 'en', t);
  assert.deepEqual(
    recA.drawImages.map((d) => [Math.round(d.cx), Math.round(d.cy)]),
    recB.drawImages.map((d) => [Math.round(d.cx), Math.round(d.cy)]),
  );

  // Workshop dynamic: paper, Lina, Bram & heron portraits; zero gradients
  enterWorkshop(g);
  const cImgs = {
    lina: { ready: true, img: { naturalWidth: 224, naturalHeight: 300 } },
    bram: { ready: true, img: { naturalWidth: 225, naturalHeight: 300 } },
    heron: { ready: true, img: { naturalWidth: 223, naturalHeight: 300 } },
  };
  const recW = newRec();
  drawLanternWorkshopDynamic(makeMockCtx(recW), g, g.miniBoard, 0.016, 1.0, false, glow, {}, spr, {}, cImgs);
  assert.equal(recW.gradCalls, 0);
  assert.equal(recW.shadowBlurUsed, false);
  assert.ok(recW.drawImages.some((d) => d.img === spr.lina.img));
  assert.equal(recW.drawImages.some((d) => d.img === spr.paper.img), false, 'No translucent lantern sprites over the painted roof lanterns');
  assert.ok(recW.drawImages.some((d) => d.img === cImgs.bram.img));
  assert.ok(recW.drawImages.some((d) => d.img === cImgs.heron.img));

  // Full renderer: cached stage path (steady frames: zero bakes, zero gradients), stage change cross-fades,
  // reduced motion instant cuts for both a stage change and the workshop entry.
  const origDoc = globalThis.document;
  const origImg = globalThis.Image;
  const mainRec = newRec();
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
  const loaded = [];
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
    set src(v) {
      this._src = v;
      if (v) loaded.push(v);
      if (v && typeof this.onload === 'function') this.onload();
    }
  }
  globalThis.document = { createElement: () => new FakeCanvas(false) };
  globalThis.Image = FakeImage;
  try {
    const r = createRenderer(new FakeCanvas(true));
    r.resize(390, 844);
    const gr = makePlaying(4071, 'classic');
    r.render(gr, 0.016, 'en');
    r.render(gr, 0.016, 'en');
    let s = r.getStageBgStats();
    const bakes0 = s.bakes;
    const blits0 = s.cachedBlits;
    mainRec.gradCalls = 0;
    for (let f = 0; f < 5; f++) r.render(gr, 0.016, 'en');
    s = r.getStageBgStats();
    assert.equal(s.bakes, bakes0, 'Steady frames must not re-bake the stage');
    assert.equal(s.cachedBlits, blits0 + 5);
    assert.equal(mainRec.gradCalls, 0, 'Zero per-frame gradients on the main canvas');
    assert.equal(mainRec.shadowBlurUsed, false);
    assert.ok(loaded.includes(LANTERN_STAGE_BGS[0]));
    for (const k of Object.keys(LANTERN_SPRITES)) assert.ok(loaded.includes(LANTERN_SPRITES[k]), `sprite ${k} loaded`);
    assert.ok(loaded.includes(LANTERN_CHAR_PORTRAITS.lina), 'Start cameo portrait loaded');
    // Lazy: only the current stage and the next one are requested
    assert.equal(loaded.includes(LANTERN_STAGE_BGS[3]), false);

    gr.missions.rankIndex = 1;
    r.render(gr, 0.016, 'en');
    assert.ok(r.getStageBgStats().fade < 1, 'Normal motion cross-fades to the bridge stage');
    r.render(gr, 1.0, 'en');
    assert.equal(r.getStageBgStats().fade, 1);

    gr.enterMiniBoard('workshop', { holdPos: HOLD });
    runSteps(gr, Math.round(0.75 / STEP), {});
    r.render(gr, 0.016, 'en');
    r.render(gr, 0.5, 'en');
    assert.equal(r.getStageBgStats().miniKey, 'workshop');
    assert.ok(loaded.includes('img/lantern/mini-lantern-workshop.webp'));

    const rr = createRenderer(new FakeCanvas(false));
    rr.setReducedMotion(true);
    rr.resize(390, 844);
    const g2 = makePlaying(4072, 'classic');
    rr.render(g2, 0.016, 'en');
    g2.missions.rankIndex = 3;
    rr.render(g2, 0.016, 'en');
    assert.equal(rr.getStageBgStats().fade, 1, 'Reduced motion: instant stage cut');
    g2.enterMiniBoard('workshop', { holdPos: HOLD });
    runSteps(g2, Math.round(0.75 / STEP), {});
    rr.render(g2, 0.016, 'en');
    const sr = rr.getStageBgStats();
    assert.equal(sr.fade, 1, 'Reduced motion: instant cut into the workshop');
    assert.equal(sr.liveComposites, 0);
  } finally {
    globalThis.document = origDoc;
    globalThis.Image = origImg;
  }

  // Backdrop without a DOM falls back to a flat glaze (no crash)
  const recBd = newRec();
  drawLanternStageBackdrop(makeMockCtx(recBd), LANTERN_TABLE, null, { naturalWidth: 756, naturalHeight: 1344 }, 1);
  assert.ok(recBd.drawImages.length >= 1);
});

test('R11 lantern #8: i18n en + nl complete and all-ages, art on disk and precached, CACHE_NAME bumped, ?test enterMini(workshop), other tables unchanged', () => {
  const required = [
    'hud.toWorkshop',
    'mini.lantern.workshop.title',
    'mini.lantern.workshop.goal',
    'label.lanternHung',
    'label.workshopLit',
    'label.toWorkshop',
    'label.workshopFold',
    'label.workshopPaint',
    'label.workshopCandle',
    'label.workshopHang',
    'label.workshopComplete',
    'cameo.lantern.start',
    'cameo.lantern.rank2',
    'cameo.lantern.rank3',
    'cameo.lantern.rank4',
    'cameo.lantern.rank5',
    'cameo.lantern.festival',
    'cameo.lantern.workshopLit',
    'cameo.lantern.workshopEnter',
    'cameo.lantern.workshopComplete',
    'cameo.lantern.workshopTimer',
    'cameo.lantern.workshopDrain',
    'cameo.lantern.finaleStart',
    'cameo.lantern.finaleWon',
    'cameo.lantern.finaleEnd',
    'cameo.lantern.heronReeds',
    'cameo.lantern.heronBridge',
    'cameo.lantern.heronCount',
    'story.lantern',
  ];
  const forbidden = /blood|bloed|kill|dood|stab|wound|wond|weapon|wapen|scary|monster/i;
  for (const k of required) {
    assert.ok(STRINGS.en[k] && STRINGS.en[k].trim().length > 0, `Missing en key: ${k}`);
    assert.ok(STRINGS.nl[k] && STRINGS.nl[k].trim().length > 0, `Missing nl key: ${k}`);
    assert.notEqual(STRINGS.en[k], STRINGS.nl[k], `nl must be translated: ${k}`);
    assert.equal(forbidden.test(STRINGS.en[k]), false, `en[${k}]`);
    assert.equal(forbidden.test(STRINGS.nl[k]), false, `nl[${k}]`);
    if (k.startsWith('cameo.')) {
      assert.ok(STRINGS.en[k].length <= 72, `en cameo fits two apron lines: ${k}`);
      assert.ok(STRINGS.nl[k].length <= 74, `nl cameo fits two apron lines: ${k}`);
    }
  }
  assert.ok(STRINGS.en['story.lantern'].includes('Lina') && STRINGS.en['story.lantern'].includes('Bram'));
  assert.ok(STRINGS.nl['story.lantern'].includes('Lina') && STRINGS.nl['story.lantern'].includes('veerman'));
  // The heron never speaks: its lines are narration without a speaker prefix
  for (const k of ['cameo.lantern.heronReeds', 'cameo.lantern.heronBridge', 'cameo.lantern.heronCount', 'cameo.lantern.workshopDrain']) {
    assert.equal(/^(Heron|Reiger):/.test(STRINGS.en[k]) || /^(Heron|Reiger):/.test(STRINGS.nl[k]), false);
  }

  const swSrc = fs.readFileSync(new URL('../../web/sw.js', import.meta.url), 'utf8');
  const cache = swSrc.match(/CACHE_NAME\s*=\s*'([^']+)'/);
  const ver = cache && cache[1].match(/^pinball-ww-v(\d+)/);
  assert.ok(ver && Number(ver[1]) >= 23, `CACHE_NAME must be at least v23, got ${cache && cache[1]}`);
  assert.ok(swSrc.includes("'./js/tables/lantern-draw.js'"));
  const art = [
    ...LANTERN_STAGE_BGS,
    ...Object.values(LANTERN_CHAR_PORTRAITS),
    ...Object.values(LANTERN_SPRITES),
    LANTERN_TABLE.miniBoards.workshop.bg,
  ];
  assert.equal(art.length, 14);
  for (const rel of art) {
    assert.ok(rel.endsWith('.webp'));
    assert.equal(fs.existsSync(new URL(`../../web/${rel}`, import.meta.url)), true, `Asset missing: web/${rel}`);
    assert.ok(swSrc.includes(`'./${rel}'`), `Asset ./${rel} must be precached`);
  }

  const gHook = makePlaying(4080, 'classic');
  assert.ok(gHook.getMiniBoardDef('workshop'));
  assert.equal(gHook.enterMiniBoard('workshop'), 'entering');
  const mainSrc = fs.readFileSync(new URL('../../web/js/main.js', import.meta.url), 'utf8');
  assert.ok(/enterMini\(id\)/.test(mainSrc) && /setRank\(n\)/.test(mainSrc));

  // game.js stays free of Lantern round-11 special cases
  const gameSrc = fs.readFileSync(new URL('../../web/js/game.js', import.meta.url), 'utf8');
  assert.equal(/workshop|enqueueLanternCameo/.test(gameSrc), false);

  for (const tid of ['tide', 'atlas', 'alice', 'moby', 'eighty']) {
    const a = createGame(tid, 'classic', { seed: 42 });
    const b = createGame(tid, 'classic', { seed: 42 });
    for (let i = 0; i < Math.round(5.0 / STEP); i++) {
      const inp = { pull: i < 40, pullAmount: 0.55, left: i % 90 === 0, right: i % 110 === 0 };
      stepFixed(a, inp);
      stepFixed(b, inp);
    }
    const sa = getGameSnapshot(a);
    const sb = getGameSnapshot(b);
    sa.balls = sa.balls.map(({ id: _id, ...rest }) => rest);
    sb.balls = sb.balls.map(({ id: _id, ...rest }) => rest);
    assert.deepEqual(sa, sb, `${tid} must remain deterministic`);
    assert.equal(a.getMiniBoardDef('workshop'), null, `${tid} must not declare the workshop`);
  }
});
