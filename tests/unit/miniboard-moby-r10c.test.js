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
import { createRenderer } from '../../web/js/render.js';
import {
  MOBY_TABLE,
  MOBY_SPRITES,
  DECK_CLIMBS_REQUIRED,
  DECK_DURATION_S,
  DECK_TASKS_REQUIRED,
  DECK_ROPES_TASK_HITS,
  DECK_TRYWORKS_HITS,
  DECK_COMPLETE_BONUS,
  DECK_ROPE_IDS,
  DECK_DOUBLOON_ID,
  DECK_EXIT_KICK,
} from '../../web/js/tables/moby.js';
import {
  drawMobyTopDeckCue,
  drawMobyDeckDynamic,
  drawMobyDeckBumperBody,
} from '../../web/js/tables/moby-draw.js';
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

function makePlayingMoby(seed = 3001, mode = 'classic') {
  const g = createGame('moby', mode, { seed });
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

test('R10c #1: Moby deck declaration, identical lower flippers, zero outlanes, exact freeze/restore, HUD banner, held-flipper exit, and 2.5 s return save', () => {
  const g = makePlayingMoby(3010, 'classic');
  const mainGeo = g.world.geo;
  const mainFlippers = mainGeo.flippers;

  assert.ok(MOBY_TABLE.miniBoards && MOBY_TABLE.miniBoards.deck, 'Moby must declare miniBoards.deck');
  const mbDef = MOBY_TABLE.miniBoards.deck;
  assert.equal(mbDef.durationS, DECK_DURATION_S);
  assert.equal(DECK_DURATION_S, 40);
  assert.ok(mbDef.holdDuration >= 0.6 && mbDef.holdDuration <= 0.8);

  // Set distinct main-board state to verify exact freeze & restore
  g.score = 2345;
  g.topLanes = [false, true, true];
  g.skillActive = false;
  g.skillLane = 0;
  g.ballSaverLeft = 0.2;
  g.tableState.locks = 2;
  g.tableState.sightings = 2;
  g.tableState.doubloonJackpot = 1300;
  g.tableState.whaleTimer = 4.35;
  g.tableState.whalePhase = 0.72;
  g.tableState.gamSaveLit = true;
  g.tableState.gamSaveTimer = 9.5;
  g.tableState.chaseComboStep = 1;
  g.tableState.chaseComboTimer = 6.2;
  g.missions.rankIndex = 1;
  g.missions.progress = 1;
  g.missions.hintTimer = 5.5;
  g.missions.playTime = 33.0;

  const snapBefore = {
    locks: g.tableState.locks,
    sightings: g.tableState.sightings,
    doubloonJackpot: g.tableState.doubloonJackpot,
    whaleTimer: g.tableState.whaleTimer,
    whalePhase: g.tableState.whalePhase,
    gamSaveLit: g.tableState.gamSaveLit,
    gamSaveTimer: g.tableState.gamSaveTimer,
    chaseComboStep: g.tableState.chaseComboStep,
    chaseComboTimer: g.tableState.chaseComboTimer,
    rankIndex: g.missions.rankIndex,
    progress: g.missions.progress,
    hintTimer: g.missions.hintTimer,
    playTime: g.missions.playTime,
    topLanes: [...g.topLanes],
    skillLane: g.skillLane,
  };

  const res = g.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
  assert.equal(res, 'entering');
  assert.equal(g.miniBoard.phase, 'entering');
  assert.equal(g.world.balls.length, 1);

  const enterEvs = runSteps(g, Math.round(0.75 / STEP), {});
  assert.ok(enterEvs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'deck'));
  assert.equal(g.miniBoard.phase, 'active');

  const miniGeo = g.world.geo;
  assert.equal(miniGeo.isMiniBoard, true);
  assert.equal(miniGeo.hasOutlanes, false);
  assert.deepEqual(miniGeo.flippers, mainFlippers, 'Deck lower flippers must match Moby main flippers exactly');
  assert.deepEqual(miniGeo.extraFlippers, [], 'Deck must use only the 2 lower flippers');
  assert.equal(g.world.outlaneSaver, false);

  // HUD banner in en and nl
  const hudEn = formatMiniBoardHud(g, 'en', t);
  const hudNl = formatMiniBoardHud(g, 'nl', t);
  assert.ok(hudEn && hudEn.titleText.includes('Pequod') && hudEn.badgeText.endsWith(' s'));
  assert.ok(hudNl && hudNl.titleText.includes('Pequod') && hudNl.badgeText.endsWith(' s'));

  // Play 2.5 s inside deck (cradled on left flipper), verify main state stays strictly frozen
  const mbBall = g.world.balls[0];
  g.world.flippers.left.a = miniGeo.flippers.up;
  g.world.flippers.left.up = true;
  mbBall.x = miniGeo.flippers.pivots.left.x + 26;
  mbBall.y = miniGeo.flippers.pivots.left.y - 44;
  mbBall.vx = 0;
  mbBall.vy = 0;
  runSteps(g, Math.round(2.5 / STEP), { left: true });
  assert.equal(g.miniBoard && g.miniBoard.phase, 'active');
  g.addScore(600);

  assert.equal(g.tableState.locks, snapBefore.locks);
  assert.equal(g.tableState.whaleTimer, snapBefore.whaleTimer);
  assert.equal(g.tableState.whalePhase, snapBefore.whalePhase);
  assert.equal(g.tableState.gamSaveTimer, snapBefore.gamSaveTimer);
  assert.equal(g.tableState.chaseComboTimer, snapBefore.chaseComboTimer);
  assert.equal(g.missions.progress, snapBefore.progress);
  assert.equal(g.missions.hintTimer, snapBefore.hintTimer);
  assert.equal(g.missions.playTime, snapBefore.playTime);

  const snap = getGameSnapshot(g);
  assert.ok(snap.miniBoard && snap.miniBoard.id === 'deck' && snap.miniBoard.phase === 'active');

  // Timer exit while holding left flipper -> zero spurious flip or laneShift!
  g.miniBoard.timeLeft = 0.05;
  const exitEvs = runSteps(g, Math.round(0.8 / STEP), { left: true });
  assert.ok(exitEvs.some((e) => e.kind === 'miniBoardExit' && e.id === 'deck' && e.reason === 'timer'));
  assert.equal(exitEvs.some((e) => e.kind === 'flip' || e.kind === 'laneShift'), false);
  assert.equal(g.miniBoard, null);
  assert.equal(g.world.geo, mainGeo);
  assert.equal(g.score, 2345 + 600);
  assert.deepEqual(g.topLanes, snapBefore.topLanes);
  assert.equal(g.skillLane, snapBefore.skillLane);
  assert.equal(g.tableState.locks, snapBefore.locks);
  assert.ok(g.ballSaverLeft >= 2.2, `Return save must be >= 2.5 s, got ${g.ballSaverLeft}`);
  assert.equal(g.drains, 0);

  // Unflipped returned ball draining from DECK_EXIT_KICK MUST be caught by the 2.5 s return ball-save!
  const gSave = makePlayingMoby(3011, 'classic');
  gSave.ballSaverLeft = 0;
  gSave.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
  runSteps(gSave, Math.round(0.75 / STEP), {});
  gSave.miniBoard.timeLeft = 0.03;
  const saveEvs = runSteps(gSave, Math.round(2.4 / STEP), {});
  assert.ok(saveEvs.some((e) => e.kind === 'miniBoardExit' && e.id === 'deck'));
  assert.ok(saveEvs.some((e) => e.kind === 'ballSaved'), 'Unflipped returned ball must be saved by 2.5 s saver');
  assert.equal(gSave.drains, 0);
  assert.equal(gSave.ballNumber, 1);
});

test('R10c #2: strict ball conservation on timer, drain, and complete exits with deterministic right-inlane kickout', () => {
  for (const reason of ['timer', 'drain', 'complete']) {
    const g = makePlayingMoby(3020 + reason.length, 'classic');
    const initBallNum = g.ballNumber;
    const initDrains = g.drains;
    g.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });

    let entered = false;
    let exitedReason = null;
    let triggeredExit = false;

    for (let step = 0; step < Math.round(4.0 / STEP); step++) {
      g.frameEvents = [];
      const ev = stepFixed(g, {});
      assert.equal(g.world.balls.length, 1, `reason=${reason} step=${step}: expected 1 ball`);
      const b = g.world.balls[0];
      assert.equal(Number.isFinite(b.x) && Number.isFinite(b.y), true);

      for (const e of ev) {
        if (e.kind === 'miniBoardEnter' && e.id === 'deck') entered = true;
        if (e.kind === 'miniBoardExit' && e.id === 'deck') exitedReason = e.reason;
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
          g.miniBoard.def.onEvent(g, g.miniBoard, { kind: 'scoop', id: 'helmWheel' }, addScore, noop);
          g.miniBoard.def.onEvent(g, g.miniBoard, { kind: 'target', id: DECK_DOUBLOON_ID, bank: 'deckDoubloon' }, addScore, noop);
          for (let h = 0; h < DECK_TRYWORKS_HITS; h++) {
            g.miniBoard.def.onEvent(g, g.miniBoard, { kind: 'bumper', index: h % 2 }, addScore, noop);
          }
        }
      }

      if (exitedReason) {
        const bOut = g.world.balls[0];
        assert.ok(Math.abs(bOut.x - DECK_EXIT_KICK.x) <= 2);
        assert.ok(Math.abs(bOut.y - DECK_EXIT_KICK.y) <= 2);
        assert.equal(bOut.vx, DECK_EXIT_KICK.vx);
        assert.equal(bOut.vy, DECK_EXIT_KICK.vy);
        break;
      }
    }

    assert.equal(entered, true, `reason=${reason}: must enter deck`);
    assert.equal(exitedReason, reason, `reason=${reason}: must exit with reason ${reason}`);
    assert.equal(g.ballNumber, initBallNum);
    assert.equal(g.drains, initDrains);
    assert.equal(g.world.resets, 0);
  }
});

test('R10c #3: multiball blocked in deck, deferral during multiball consumed cleanly on ramp/scoop, cleared on ball end, and nudge/tilt decay', () => {
  // 1. Multiball blocked inside deck
  {
    const g = makePlayingMoby(3030, 'classic');
    g.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
    runSteps(g, Math.round(0.75 / STEP), {});
    assert.equal(g.miniBoard.phase, 'active');
    assert.equal(g.isTableMultiballBlocked(), true);
    g.queueMultiball(2);
    assert.equal(g.pendingLaunches, 0);
  }

  // 2. Deferral during Whaleboats Multiball -> does not freeze in open play, enters on scoop/ramp
  {
    const g = makePlayingMoby(3031, 'classic');
    g.tableState.multiball = true;
    g.tableState.whaleMultiball = true;
    g.queueMultiball(1);
    runSteps(g, Math.round(0.6 / STEP), {});
    assert.ok(g.world.balls.length >= 2);

    const res = g.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
    assert.equal(res, 'deferred');
    assert.equal(g.miniBoard, null);
    assert.equal(g.deferredMiniBoard && g.deferredMiniBoard.id, 'deck');

    // Return to single-ball open play: must stay deferred until ramp or scoop
    g.world.balls = [g.world.balls[0]];
    g.world.balls[0].layer = 0;
    g.world.balls[0].scoopId = null;
    g.world.balls[0].gate = true;
    g.world.balls[0].x = 220;
    g.world.balls[0].y = 480;
    g.world.balls[0].vx = 0;
    g.world.balls[0].vy = 0;
    g.pendingLaunches = 0;
    g.tableState.multiball = false;
    g.tableState.whaleMultiball = false;
    runSteps(g, Math.round(0.25 / STEP), {});
    assert.equal(g.miniBoard, null);
    assert.equal(g.deferredMiniBoard && g.deferredMiniBoard.id, 'deck');

    // Ball reaches Whaleboats saucer -> consumes deferred deck cleanly
    const sc = g.world.geo.scoops[0];
    const b0 = g.world.balls[0];
    b0.x = sc.x;
    b0.y = sc.y;
    b0.vx = 0;
    b0.vy = 0;
    b0.scoopCool = 0;
    const evs = runSteps(g, Math.round(0.8 / STEP), {});
    assert.equal(g.deferredMiniBoard, null);
    assert.ok(evs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'deck'));
  }

  // 3. Deferred deck cleared at ball end (never fires on next ball)
  {
    const g = makePlayingMoby(3032, 'classic');
    g.ballSaverLeft = 0;
    g.tableState.multiball = true;
    g.queueMultiball(1);
    runSteps(g, Math.round(0.5 / STEP), {});
    assert.equal(g.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } }), 'deferred');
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

  // 4. nudgeCool & tiltHeat decay inside active deck mini-board
  {
    const g = makePlayingMoby(3033, 'classic');
    g.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
    runSteps(g, Math.round(0.75 / STEP), {});
    assert.equal(triggerNudge(g, 1), true);
    const heat0 = g.tiltHeat;
    assert.ok(g.nudgeCool > 0 && heat0 > 0);
    runSteps(g, Math.round(0.4 / STEP), {});
    assert.equal(g.nudgeCool, 0);
    assert.ok(g.tiltHeat < heat0);
  }
});

test('R10c #4: top-side Climb the Masthead (N=3 via Masthead Ramp or Lookout Lane) -> Go on Deck -> 3-of-4 tasks, rank tie-in (Quarter-Deck & Gam), and book-true cameos', () => {
  const g = makePlayingMoby(3040, 'classic');
  const ts = g.tableState;
  const b = g.world.balls[0];
  const addScore = (p) => g.addScore(p);
  const labels = [];
  const emitLabel = (k, pts) => labels.push({ k, pts });

  // Climb 1: Masthead Ramp
  g.tableEntry.onEvent(g, { kind: 'ramp', id: 'mastheadRamp', ballId: b.id }, addScore, emitLabel);
  assert.equal(ts.mastheadClimbs, 1);
  assert.equal(ts.goOnDeckLit, false);

  // Climb 2: Lookout Lane (upward shot)
  b.vy = -480;
  g.tableEntry.onEvent(g, { kind: 'rollover', id: 'lookoutLane', ballId: b.id }, addScore, emitLabel);
  assert.equal(ts.mastheadClimbs, 2);
  assert.equal(ts.goOnDeckLit, false);

  // Climb 3: Masthead Ramp lights "Go on deck"!
  g.tableEntry.onEvent(g, { kind: 'ramp', id: 'mastheadRamp', ballId: b.id }, addScore, emitLabel);
  assert.equal(ts.mastheadClimbs, DECK_CLIMBS_REQUIRED);
  assert.equal(ts.goOnDeckLit, true);
  assert.ok(labels.some((l) => l.k === 'label.goOnDeckLit'));

  // Set Rank 2 (The Quarter-Deck) at 0/2 -> boarding via Lookout Lane must STILL count for Rank 2 (1/2)!
  g.missions.phase = 'active';
  g.missions.rankIndex = 1;
  g.missions.progress = 0;
  g.missions.target = 2;
  const boardEv = { kind: 'rollover', id: 'lookoutLane', ballId: b.id };
  b.vy = -500;
  g.tableEntry.onEvent(g, boardEv, addScore, emitLabel);
  assert.ok(g.miniBoard && g.miniBoard.id === 'deck' && g.miniBoard.phase === 'entering');
  assert.equal(ts.goOnDeckLit, false);
  g.notifyMissionEvent(boardEv);
  assert.equal(g.missions.progress, 1, 'Boarding Lookout shot must still count toward active Rank 2');

  // Activate deck -> verify entry cameo & deckEntries
  runSteps(g, Math.round(0.75 / STEP), {});
  assert.equal(g.miniBoard.phase, 'active');
  assert.equal(ts.deckEntries, 1);
  const hasEnterCameo =
    ts.cameo.active?.textKey === 'cameo.moby.deckEnter' ||
    ts.cameo.queue.some((c) => c.textKey === 'cameo.moby.deckEnter');
  assert.equal(hasEnterCameo, true);

  // Complete 3 of 4 deck tasks: Ropes (2 of 3 -> done, 3rd resets), Doubloon, and Ship's Wheel saucer!
  const scoreBeforeComp = g.score;
  const gamBefore = ts.gamFlagsCount;
  const jpBefore = ts.doubloonJackpot;
  const mb = g.miniBoard;
  assert.equal(DECK_TASKS_REQUIRED, 3);
  assert.equal(DECK_ROPES_TASK_HITS, 2);

  for (const id of DECK_ROPE_IDS) {
    g.world.dropTargets[id] = true;
    mb.def.onEvent(g, mb, { kind: 'dropTarget', id, bank: 'deckRopes' }, addScore, emitLabel);
  }
  assert.equal(mb.state.ropesDone, true);
  assert.equal(mb.state.ropesCompleted, 1);

  mb.def.onEvent(g, mb, { kind: 'target', id: DECK_DOUBLOON_ID, bank: 'deckDoubloon' }, addScore, emitLabel);
  assert.equal(mb.state.doubloonDone, true);

  mb.def.onEvent(g, mb, { kind: 'scoop', id: 'helmWheel' }, addScore, emitLabel);
  assert.equal(mb.state.wheelDone, true);
  assert.equal(mb.state.completed, true);
  assert.equal(g.miniBoard.phase, 'exiting');
  assert.equal(g.miniBoard.exitReason, 'complete');
  assert.ok(g.score >= scoreBeforeComp + DECK_COMPLETE_BONUS);

  // Finish exit -> Rank 2 (Quarter-Deck) completes, Gam flag advances, Doubloon Jackpot grows, cameo queued!
  const exitEvs = runSteps(g, Math.round(0.75 / STEP), {});
  assert.ok(exitEvs.some((e) => e.kind === 'miniBoardExit' && e.reason === 'complete'));
  assert.equal(g.miniBoard, null);
  assert.equal(ts.deckCompletions, 1);
  assert.equal(ts.gamFlagsCount, gamBefore + 1, 'Deck completion must advance a Gam ship flag');
  assert.ok(ts.doubloonJackpot >= jpBefore + 250, 'Deck completion must grow Doubloon Jackpot');
  assert.equal(g.missions.phase, 'readyStart', 'Deck completion during Rank 2 (1/2) must complete The Quarter-Deck');

  const compCameo =
    ts.cameo.active?.textKey === 'cameo.moby.deckComplete'
      ? ts.cameo.active
      : ts.cameo.queue.find((c) => c.textKey === 'cameo.moby.deckComplete');
  assert.ok(compCameo && compCameo.chars.includes('ishmael') && compCameo.chars.includes('queequeg') && compCameo.chars.includes('ahab'));

  // Also verify Rank 3 (The Gam) advances on deck completion!
  const gGam = makePlayingMoby(3041, 'classic');
  gGam.missions.phase = 'active';
  gGam.missions.rankIndex = 2;
  gGam.missions.progress = 0;
  gGam.missions.target = 2;
  gGam.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
  runSteps(gGam, Math.round(0.75 / STEP), {});
  const mbG = gGam.miniBoard;
  mbG.def.onEvent(gGam, mbG, { kind: 'scoop', id: 'helmWheel' }, (p) => gGam.addScore(p), () => {});
  mbG.def.onEvent(gGam, mbG, { kind: 'target', id: DECK_DOUBLOON_ID, bank: 'deckDoubloon' }, (p) => gGam.addScore(p), () => {});
  for (let h = 0; h < DECK_TRYWORKS_HITS; h++) {
    mbG.def.onEvent(gGam, mbG, { kind: 'bumper', index: h % 2 }, (p) => gGam.addScore(p), () => {});
  }
  runSteps(gGam, Math.round(0.75 / STEP), {});
  assert.equal(gGam.missions.progress, 1, 'Deck completion during Rank 3 (The Gam) must advance Rank 3');
});

test('R10c #5: deck physics validation — VMAX wall/post/target/flipper anti-tunneling, speed cap, and zero traps on grid drops', () => {
  const gSample = makePlayingMoby(3050, 'classic');
  gSample.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
  runSteps(gSample, Math.round(0.75 / STEP), {});
  const geo = gSample.world.geo;
  const rand = createRng(3051);

  // 1. VMAX impacts on walls, targets & rails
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
    const gt = makePlayingMoby(3100 + i, 'classic');
    gt.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
    runSteps(gt, Math.round(0.75 / STEP), {});
    const b = gt.world.balls[0];
    b.x = mx + nx * (R + s.t + 18);
    b.y = my + ny * (R + s.t + 18);
    if (isOutside(b)) continue;
    b.vx = -nx * VMAX;
    b.vy = -ny * VMAX;
    for (let k = 0; k < 20; k++) {
      const ev = stepPhysics(gt.world, { left: k % 4 === 0, right: k % 4 === 2 }, rand);
      assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3, 'Deck speed cap must hold');
      if (ev.some((e) => e.kind === 'drain')) break;
      assert.equal(isOutside(b), false, `Deck ball tunneled seg ${s.id}`);
    }
    assert.equal(gt.world.resets, 0);
  }

  // 2. VMAX straight down onto swinging lower flippers inside deck
  for (const side of ['left', 'right']) {
    for (let trial = 0; trial < 10; trial++) {
      const gt = makePlayingMoby(3200 + trial, 'classic');
      gt.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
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
        assert.equal(ev.some((e) => e.kind === 'drain'), false, `VMAX ball tunneled deck ${side} flipper`);
      }
    }
  }

  // 3. Exhaustive grid drop trap check (no input & held flippers): ZERO traps, ZERO autoNudge, ZERO resets
  for (const held of [false, true]) {
    let tested = 0;
    for (let x = XL + 32; x <= LANE_X - 32; x += 48) {
      for (let y = 130; y <= 800; y += 64) {
        const a = geo.miniArch;
        if (y < a.cy && Math.hypot(x - a.cx, y - a.cy) > a.r - 24) continue;
        const gt = makePlayingMoby(3300 + tested, 'classic');
        gt.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
        runSteps(gt, Math.round(0.75 / STEP), {});
        const b = gt.world.balls[0];
        let overlap = false;
        for (const s of gt.world.geo.segs) {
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

test('R10c #6: renderer cached stageBgCanvas path, zero shadowBlur/gradients, all new+existing sprites wired, reduced motion instant cut, i18n, SW precache, ?test enterMini(deck), and other 5 tables unchanged', () => {
  // 1. Direct draw checks: zero gradients, zero shadowBlur, wheel/starbuck/doubloon/whale/spout/portraits drawn
  {
    const g = makePlayingMoby(3060, 'classic');
    const glow = { warm: {}, sea: {}, lantern: {} };
    const tspr = {
      wheel: { ready: true, img: { naturalWidth: 320, naturalHeight: 320 } },
      starbuck: { ready: true, img: { naturalWidth: 108, naturalHeight: 320 } },
      doubloon: { ready: true, img: { naturalWidth: 148, naturalHeight: 320 } },
      whaleSurface: { ready: true, img: { naturalWidth: 320, naturalHeight: 88 } },
      spout: { ready: true, img: { naturalWidth: 149, naturalHeight: 320 } },
    };
    const cImgs = {
      ishmael: { ready: true, img: { naturalWidth: 235, naturalHeight: 300 } },
      queequeg: { ready: true, img: { naturalWidth: 236, naturalHeight: 300 } },
      ahab: { ready: true, img: { naturalWidth: 234, naturalHeight: 300 } },
    };

    // Main board GO ON DECK plaque in en & nl
    g.tableState.goOnDeckLit = true;
    const recTopEn = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [], texts: [] };
    drawMobyTopDeckCue(makeMockCtx(recTopEn), g, 1.0, false, g.tableDef.palette, glow, 'en', t);
    assert.equal(recTopEn.gradCalls, 0);
    assert.equal(recTopEn.shadowBlurUsed, false);
    assert.ok(recTopEn.texts.some((x) => x.text === 'GO ON DECK'));

    const recTopNl = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [], texts: [] };
    drawMobyTopDeckCue(makeMockCtx(recTopNl), g, 1.0, false, g.tableDef.palette, glow, 'nl', t);
    assert.ok(recTopNl.texts.some((x) => x.text === 'NAAR HET DEK'));

    // Cold try-works bumper body: zero gradients, zero shadowBlur
    const recBmp = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [] };
    drawMobyDeckBumperBody(makeMockCtx(recBmp), g.tableDef.palette, '#c59b4b', 0, 118, 404, 19, 0);
    assert.equal(recBmp.gradCalls, 0);
    assert.equal(recBmp.shadowBlurUsed, false);

    // Deck dynamic draw wires wheel, starbuck, doubloon, whale horizon + spout, Ishmael, Queequeg & Ahab
    g.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
    runSteps(g, Math.round(0.75 / STEP), {});
    const recDeck = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], scales: [], texts: [] };
    drawMobyDeckDynamic(makeMockCtx(recDeck), g, g.miniBoard, 0.016, 1.0, false, glow, {}, tspr, {}, cImgs);
    assert.equal(recDeck.gradCalls, 0);
    assert.equal(recDeck.shadowBlurUsed, false);
    assert.ok(recDeck.drawImages.some((d) => d.img === tspr.wheel.img), 'Deck must draw sprite-moby-wheel.webp');
    assert.ok(recDeck.drawImages.some((d) => d.img === tspr.starbuck.img), 'Deck must draw sprite-moby-starbuck.webp');
    assert.ok(recDeck.drawImages.some((d) => d.img === tspr.doubloon.img), 'Deck must draw sprite-doubloon.webp');
    assert.ok(recDeck.drawImages.some((d) => d.img === tspr.whaleSurface.img), 'Deck must draw horizon whale');
    assert.ok(recDeck.drawImages.some((d) => d.img === tspr.spout.img), 'Deck must draw horizon spout');
    assert.ok(recDeck.drawImages.some((d) => d.img === cImgs.ishmael.img), 'Deck must draw Ishmael portrait');
    assert.ok(recDeck.drawImages.some((d) => d.img === cImgs.queequeg.img), 'Deck must draw Queequeg portrait');
    assert.ok(recDeck.drawImages.some((d) => d.img === cImgs.ahab.img), 'Deck must draw Ahab portrait');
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
    const g = makePlayingMoby(3061, 'classic');
    rNorm.render(g, 0.016, 'en');
    g.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
    runSteps(g, Math.round(0.75 / STEP), {});
    rNorm.render(g, 0.016, 'en');
    assert.ok(rNorm.getStageBgStats().fade < 1, 'Normal motion must cross-fade into deck');
    rNorm.render(g, 0.40, 'en');
    const sAfter = rNorm.getStageBgStats();
    assert.equal(sAfter.fade, 1);
    assert.equal(sAfter.miniKey, 'deck');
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
    assert.ok(loadedUrls.includes('img/moby/mini-moby-deck.webp'));
    assert.ok(loadedUrls.includes('img/moby/sprite-moby-wheel.webp'));
    assert.ok(loadedUrls.includes('img/moby/sprite-moby-starbuck.webp'));

    const rRed = createRenderer(new FakeCanvas(false));
    rRed.setReducedMotion(true);
    rRed.resize(390, 844);
    const g2 = makePlayingMoby(3062, 'classic');
    rRed.render(g2, 0.016, 'en');
    g2.enterMiniBoard('deck', { holdPos: { x: 375, y: 174 } });
    runSteps(g2, Math.round(0.75 / STEP), {});
    rRed.render(g2, 0.016, 'en');
    const sRed = rRed.getStageBgStats();
    assert.equal(sRed.fade, 1, 'Reduced motion must instant-cut into deck');
    assert.equal(sRed.liveComposites, 0, 'Reduced motion must perform zero live cross-fade composites');
  } finally {
    globalThis.document = origDoc;
    globalThis.Image = origImg;
  }

  // 3. i18n en + nl complete & strictly all-ages (no harpoons, blood, violence)
  const newKeys = [
    'hud.goOnDeck',
    'mini.moby.deck.title',
    'mini.moby.deck.goal',
    'label.mastheadClimb',
    'label.goOnDeckLit',
    'label.goingOnDeck',
    'label.deckWheel',
    'label.deckRopes',
    'label.deckTryWorks',
    'label.deckDoubloon',
    'label.deckComplete',
    'cameo.moby.deckEnter',
    'cameo.moby.deckComplete',
    'cameo.moby.deckTimer',
    'cameo.moby.deckDrain',
  ];
  const forbidden = /harpoon|harpoen|blood|bloed|kill|dood|stab|steek|wound|wond|spear|speer|lance|lans/i;
  for (const k of newKeys) {
    assert.ok(STRINGS.en[k] && STRINGS.en[k].trim().length > 0, `Missing en key: ${k}`);
    assert.ok(STRINGS.nl[k] && STRINGS.nl[k].trim().length > 0, `Missing nl key: ${k}`);
    assert.equal(forbidden.test(STRINGS.en[k]), false, `Forbidden word in en[${k}]`);
    assert.equal(forbidden.test(STRINGS.nl[k]), false, `Forbidden word in nl[${k}]`);
  }

  // 4. SW precache bumped & lists the 3 new Moby art files
  const swSrc = fs.readFileSync(new URL('../../web/sw.js', import.meta.url), 'utf8');
  const cacheMatch = swSrc.match(/CACHE_NAME\s*=\s*'([^']+)'/);
  assert.ok(cacheMatch && cacheMatch[1] !== 'pinball-ww-v21c', 'web/sw.js CACHE_NAME must be bumped past v21c');
  const bgUrl = MOBY_TABLE.miniBoards.deck.bg;
  assert.equal(bgUrl, 'img/moby/mini-moby-deck.webp');
  for (const rel of [bgUrl, MOBY_SPRITES.wheel, MOBY_SPRITES.starbuck]) {
    assert.equal(fs.existsSync(new URL(`../../web/${rel}`, import.meta.url)), true, `Asset missing: web/${rel}`);
    assert.ok(swSrc.includes(`./${rel}`), `Asset ./${rel} must be in web/sw.js precache`);
  }

  // 5. ?test enterMini('deck') hook works via getMiniBoardDef('deck')
  const gHook = makePlayingMoby(3063, 'classic');
  assert.ok(gHook.getMiniBoardDef('deck'));
  assert.equal(gHook.enterMiniBoard('deck'), 'entering');

  // 6. Other 5 tables determinism check (repeat identical runs are byte-equal & never declare deck)
  for (const tid of ['lantern', 'tide', 'atlas', 'alice', 'eighty']) {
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
    assert.equal(a.getMiniBoardDef('deck'), null, `${tid} must not declare Moby's deck mini-board`);
  }
});
