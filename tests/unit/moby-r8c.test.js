import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  STEP,
  VMAX,
  R,
  mirrorX,
  createRng,
  stepPhysics,
  computeSubsteps,
  extraFlipperLine,
} from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import {
  WHALE_SURFACE_TIME,
  CHASE_COMBO_WINDOW,
  CHASE_COMBO_BONUS,
  CAMEO_DURATION,
  MOBY_STAGE_BGS,
  MOBY_CHAR_PORTRAITS,
  SPOUTER_IDS,
  getMobyBackgroundStage,
  isMobyLookoutLit,
  enqueueMobyCameo,
  stepMobyCameo,
} from '../../web/js/tables/moby.js';
import {
  drawMobyStageBackdrop,
  drawMobyDynamic,
  drawMobyCameo,
  getWhaleSurfaceRoll,
} from '../../web/js/tables/moby-draw.js';
import { createRenderer, STAGE_IMG_MAX_DECODED } from '../../web/js/render.js';
import { createMissionState, handleMissionEvent } from '../../web/js/missions.js';
import { STRINGS, t } from '../../web/js/i18n.js';
import { BOT_MODELS, createBot, getExtraBotReach } from './bots.mjs';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

function makeMockCtx(recorder = null) {
  const grad = { addColorStop() {} };
  const noop = () => {};
  return new Proxy(
    {
      createLinearGradient: () => grad,
      createRadialGradient: () => grad,
      measureText: (s) => ({ width: String(s || '').length * 7 }),
      fillText(txt, x, y) {
        if (recorder) {
          recorder.texts.push({ txt: String(txt), x, y });
          recorder.ops.push({ op: 'fillText', txt: String(txt), x, y });
        }
      },
      ellipse(cx, cy, rx, ry) {
        if (recorder) {
          recorder.ellipses.push({ cx, cy, rx, ry });
          recorder.ops.push({ op: 'ellipse', cx, cy, rx, ry });
        }
      },
      drawImage(img, x, y, w, h) {
        if (recorder) recorder.ops.push({ op: 'drawImage', img, x, y, w, h });
      },
      bezierCurveTo() {
        if (recorder) recorder.bezierCount = (recorder.bezierCount || 0) + 1;
      },
      quadraticCurveTo() {
        if (recorder) recorder.quadCount = (recorder.quadCount || 0) + 1;
      },
      fill() {
        if (recorder) recorder.fills.push(recorder._fillStyle || '');
      },
      stroke() {
        if (recorder) recorder.strokes.push(recorder._strokeStyle || '');
      },
    },
    {
      get(target, prop) {
        if (prop === 'fillStyle' && recorder) return recorder._fillStyle;
        if (prop === 'strokeStyle' && recorder) return recorder._strokeStyle;
        return prop in target ? target[prop] : noop;
      },
      set(target, prop, val) {
        if (recorder && prop === 'fillStyle') recorder._fillStyle = val;
        if (recorder && prop === 'strokeStyle') recorder._strokeStyle = val;
        target[prop] = val;
        return true;
      },
    },
  );
}

test('R8c #1: Moby upper-right flipper physics, right-button control, VMAX no-tunnelling, bot support, and untouched lower third', () => {
  const g = createGame('moby', 'classic', { seed: 881 });
  assert.equal(g.world.geo.extraFlippers.length, 1);
  const efSpec = g.world.geo.extraFlippers[0];
  assert.equal(efSpec.id, 'upperRight');
  assert.equal(efSpec.side, 'right');
  assert.ok(efSpec.pivot.x > 420 && efSpec.pivot.y < 550);

  // Untouched lower third invariants
  assert.equal(g.world.geo.flippers.pivots.left.x, 138);
  assert.equal(g.world.geo.flippers.pivots.left.y, 872);
  assert.equal(g.world.geo.flippers.len, 97.5);
  assert.equal(g.world.geo.flippers.rest, 0.52);
  assert.equal(g.world.geo.flippers.omegaUp, 30);
  assert.equal(g.tableDef.gravityMult, 0.99);
  assert.equal(g.tableDef.bumperKick, 720);
  assert.equal(g.tableDef.slingKick, 645);

  // Left button must NOT move right-driven upper flipper; right button MUST swing it up
  runSteps(g, 20, { left: true, right: false });
  assert.equal(g.world.extraFlippers[0].a, efSpec.rest, 'Left button must not move upper-right flipper');
  runSteps(g, 12, { right: true });
  assert.ok(g.world.extraFlippers[0].a < efSpec.rest - 0.5, 'Right button must swing upper-right flipper up');

  // Tilted state lowers and disables upper-right flipper
  g.tilted = true;
  runSteps(g, 30, { right: true });
  assert.equal(g.world.extraFlippers[0].a, efSpec.rest, 'Tilted state must disable upper-right flipper');

  // computeSubsteps scales for moving upper-right flipper
  const gSub = createGame('moby', 'classic', { seed: 882 });
  gSub.world.flippers.left.w = 0;
  gSub.world.flippers.right.w = 0;
  gSub.world.extraFlippers[0].w = -40;
  const subN = computeSubsteps(
    gSub.world.balls,
    gSub.world.flippers,
    STEP,
    gSub.world.geo.flippers.len,
    null,
    gSub.world.extraFlippers,
    gSub.world.geo.extraFlippers,
  );
  assert.ok(subN >= 3, `Moving upper-right flipper must increase substeps (>= 3), got ${subN}`);

  // VMAX ball fired onto swinging upper-right flipper never tunnels (incoming-side check!)
  const incomingSideCheck = (ball, L) => {
    const vx = L.q.x - L.p.x;
    const vy = L.q.y - L.p.y;
    const len = Math.hypot(vx, vy) || 1;
    let nx = -vy / len;
    let ny = vx / len;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const signedDist = (ball.x - L.p.x) * nx + (ball.y - L.p.y) * ny;
    const tAlong = ((ball.x - L.p.x) * vx + (ball.y - L.p.y) * vy) / (len * len);
    return { signedDist, tAlong };
  };

  const rand = createRng(883);
  for (let trial = 0; trial < 12; trial++) {
    const gt = createGame('moby', 'classic', { seed: 890 + trial, rand });
    const b = gt.world.balls[0];
    gt.world.plungerBall = null;
    gt.phase = 'playing';
    b.gate = true;
    const L = extraFlipperLine(efSpec, efSpec.rest);
    const tPos = 0.25 + (trial / 12) * 0.55;
    b.x = L.p.x + (L.q.x - L.p.x) * tPos;
    b.y = L.p.y + (L.q.y - L.p.y) * tPos - 36;
    b.vx = 0;
    b.vy = VMAX;
    assert.ok(incomingSideCheck(b, L).signedDist > 0);

    let hitFlip = false;
    for (let s = 0; s < 24; s++) {
      const ev = stepPhysics(gt.world, { left: false, right: s >= (trial % 5), pull: false }, rand);
      assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3, 'Ball speed must stay capped at VMAX');
      if (ev.some((e) => e.kind === 'flipHit' && e.extraFlipperId === efSpec.id)) hitFlip = true;
      const Lcur = extraFlipperLine(efSpec, gt.world.extraFlippers[0].a);
      const cur = incomingSideCheck(b, Lcur);
      if (cur.tAlong >= -0.05 && cur.tAlong <= 1.05) {
        assert.ok(
          cur.signedDist > 0,
          `trial ${trial} step ${s}: ball crossed to underside of upper-right flipper (sd=${cur.signedDist.toFixed(2)})`,
        );
      }
    }
    assert.ok(incomingSideCheck(b, L).signedDist > 0, `trial ${trial}: ball must end on incoming side`);
    assert.ok(hitFlip || b.vy < 0, `trial ${trial}: ball must rebound cleanly`);
    assert.equal(gt.world.resets, 0);
  }

  // All 3 bot models flip upper-right flipper when ball is near it
  const rEarly = getExtraBotReach('early', efSpec);
  const rLen = getExtraBotReach('length', efSpec);
  const rLate = getExtraBotReach('late', efSpec);
  assert.ok(rEarly > rLen && rLen > rLate);
  for (const model of BOT_MODELS) {
    const gb = createGame('moby', 'classic', { seed: 885 });
    const bot = createBot(model);
    const b = gb.world.balls[0];
    gb.world.plungerBall = null;
    gb.phase = 'playing';
    b.gate = true;
    b.x = efSpec.pivot.x - 32;
    b.y = efSpec.pivot.y - 10;
    b.vx = 0;
    b.vy = 180;
    const inp = bot(gb);
    assert.equal(inp.right, true, `${model} bot must press right button when ball is near upper-right flipper`);
  }
});

test('R8c #2: Moby upper-playfield reachability (>= 3 distinct 20 ms windows from lower cradle AND upper-right flipper)', (tCtx) => {
  const gSample = createGame('moby', 'classic', { seed: 7 });
  const fSpec = gSample.world.geo.flippers;
  const efSpec = gSample.world.geo.extraFlippers[0];

  // A. Lower-flipper cradle reachability for Lookout Lane and Masthead Ramp
  const lowerBest = { lookoutLane: 0, mastheadRamp: 0 };
  for (const side of ['left', 'right']) {
    const g0 = createGame('moby', 'classic', { seed: 7 });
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

    const wins = { lookoutLane: new Set(), mastheadRamp: new Set() };
    for (let d = 0; d <= 520; d += 5) {
      const g = createGame('moby', 'classic', { seed: 7 });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      g.tableState.whaleSurfaced = false;
      g.tableState.whaleTimer = 30;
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
          if (e.kind === 'rollover' && e.id === 'lookoutLane' && !e.rejected) wins.lookoutLane.add(bucket);
          if (e.kind === 'ramp' && e.id === 'mastheadRamp') wins.mastheadRamp.add(bucket);
        }
        if (ev.some((e) => e.kind === 'drain')) break;
      }
    }
    lowerBest.lookoutLane = Math.max(lowerBest.lookoutLane, wins.lookoutLane.size);
    lowerBest.mastheadRamp = Math.max(lowerBest.mastheadRamp, wins.mastheadRamp.size);
  }

  // B. Upper-right flipper when fed/cradled
  const gU0 = createGame('moby', 'classic', { seed: 7 });
  const bU0 = gU0.world.balls[0];
  gU0.world.plungerBall = null;
  gU0.phase = 'playing';
  bU0.gate = true;
  gU0.tableState.whaleSurfaced = false;
  gU0.tableState.whaleTimer = 30;
  gU0.world.extraFlippers[0].a = efSpec.up;
  gU0.world.extraFlippers[0].up = true;
  bU0.x = efSpec.pivot.x - 18;
  bU0.y = efSpec.pivot.y - 34;
  bU0.vx = 0;
  bU0.vy = 80;
  runSteps(gU0, Math.round(0.9 / STEP), { right: true });
  const ux = bU0.x;
  const uy = bU0.y;

  const upperWins = {
    mastheadRamp: new Set(),
    lookoutLane: new Set(),
    whale: new Set(),
    doubloon: new Set(),
    spouterInn: new Set(),
  };
  for (const whaleOn of [false, true]) {
    for (let d = 0; d <= 520; d += 5) {
      const g = createGame('moby', 'classic', { seed: 7 });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      g.tableState.whaleSurfaced = whaleOn;
      g.tableState.whaleTimer = 30;
      g.world.extraFlippers[0].a = efSpec.up;
      g.world.extraFlippers[0].up = true;
      b.x = ux;
      b.y = uy;
      b.vx = 0;
      b.vy = 0;
      runSteps(g, Math.round((d / 1000) / STEP), {});
      const bucket = Math.floor(d / 20);
      for (let i = 0; i < Math.round(2.2 / STEP); i++) {
        g.frameEvents = [];
        const ev = stepFixed(g, { right: i < 36 });
        for (const e of ev) {
          if (!whaleOn) {
            if (e.kind === 'ramp' && e.id === 'mastheadRamp') upperWins.mastheadRamp.add(bucket);
            if (e.kind === 'rollover' && e.id === 'lookoutLane' && !e.rejected) upperWins.lookoutLane.add(bucket);
            if (e.kind === 'target' && e.id === 'doubloon') upperWins.doubloon.add(bucket);
            if (e.kind === 'target' && e.bank === 'spouterInn') upperWins.spouterInn.add(bucket);
          } else if (e.kind === 'whaleHit') {
            upperWins.whale.add(bucket);
          }
        }
        if (ev.some((e) => e.kind === 'drain')) break;
      }
    }
  }

  tCtx.diagnostic(
    `R8c Moby 20ms windows — lower: ${JSON.stringify(lowerBest)}, upper-right: ${JSON.stringify({
      mastheadRamp: upperWins.mastheadRamp.size,
      lookoutLane: upperWins.lookoutLane.size,
      whale: upperWins.whale.size,
      doubloon: upperWins.doubloon.size,
      spouterInn: upperWins.spouterInn.size,
    })}`,
  );
  assert.ok(lowerBest.lookoutLane >= 3, `Lower lookoutLane windows must be >= 3, got ${lowerBest.lookoutLane}`);
  assert.ok(lowerBest.mastheadRamp >= 5, `Lower mastheadRamp windows must be >= 5, got ${lowerBest.mastheadRamp}`);
  assert.ok(upperWins.lookoutLane.size >= 3, `Upper-right lookoutLane windows must be >= 3, got ${upperWins.lookoutLane.size}`);
  assert.ok(upperWins.mastheadRamp.size >= 1, `Upper-right mastheadRamp windows must be >= 1, got ${upperWins.mastheadRamp.size}`);
  assert.ok(upperWins.whale.size >= 3, `Upper-right whale windows must be >= 3, got ${upperWins.whale.size}`);
  assert.ok(upperWins.doubloon.size >= 3, `Upper-right doubloon windows must be >= 3, got ${upperWins.doubloon.size}`);
  assert.ok(upperWins.spouterInn.size >= 3, `Upper-right spouterInn windows must be >= 3, got ${upperWins.spouterInn.size}`);
});

test('R8c #3: Lookout Lane (upward-only), Gam -> Masthead/Lookout -> Whale Chase Combo, and rank/finale weaving', () => {
  const g = createGame('moby', 'classic', { seed: 910 });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;

  // 1. Passive downward fall through lookoutLane must be rejected
  b.vy = 180;
  const downEv = { kind: 'rollover', id: 'lookoutLane', ballId: b.id };
  g.tableEntry.onEvent(g, downEv, (p) => g.addScore(p), () => {});
  assert.equal(downEv.rejected, true, 'Downward fall through Lookout Lane must be rejected');
  assert.equal(g.tableState.lookoutHits, 0);

  // Active upward shot through lookoutLane scores, advances sightings, and calls sounded whale to surface
  b.vy = -620;
  g.tableState.whaleSurfaced = false;
  g.tableState.whaleWantSurface = false;
  const scoreBefore = g.score;
  const upEv = { kind: 'rollover', id: 'lookoutLane', ballId: b.id };
  g.tableEntry.onEvent(g, upEv, (p) => g.addScore(p), () => {});
  assert.equal(upEv.rejected, undefined);
  assert.equal(g.tableState.lookoutHits, 1);
  assert.equal(g.tableState.sightings, 1);
  assert.equal(g.tableState.whaleWantSurface, true, 'Lookout Lane must summon sounded whale to surface early');
  assert.ok(g.score >= scoreBefore + 280);

  // 2. Orbit Combo: Gam Orbit -> Masthead Ramp (or Lookout Lane) -> Surfaced Whale
  const labels = [];
  const emitLabel = (k, pts, x, y, imp) => labels.push({ k, pts, imp });
  g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, (p) => g.addScore(p), emitLabel);
  assert.equal(g.tableState.chaseComboStep, 1);
  assert.ok(g.tableState.chaseComboTimer >= CHASE_COMBO_WINDOW - 0.1);

  // Expiry resets combo cleanly
  g.tableState.chaseComboTimer = 0.01;
  runSteps(g, 10);
  assert.equal(g.tableState.chaseComboStep, 0, 'Expired Chase Combo timer must reset step to 0');

  // Complete full 3-shot chain: Gam -> Masthead Ramp -> Whale
  g.tableState.whaleSurfaced = false;
  g.tableEntry.onEvent(g, { kind: 'orbit', side: 'right' }, (p) => g.addScore(p), emitLabel);
  assert.equal(g.tableState.chaseComboStep, 1);
  g.tableEntry.onEvent(g, { kind: 'ramp', id: 'mastheadRamp' }, (p) => g.addScore(p), emitLabel);
  assert.equal(g.tableState.chaseComboStep, 2);
  assert.equal(g.tableState.whaleWantSurface, true, 'Step 2 of Chase Combo must call sounded whale to surface');
  assert.ok(labels.some((l) => l.k === 'label.chaseArmed'));

  g.tableState.whaleSurfaced = true;
  const jpBefore = g.tableState.doubloonJackpot;
  const scoreBeforeWhale = g.score;
  g.tableEntry.onEvent(g, { kind: 'whaleHit', x: 200, y: 420 }, (p) => g.addScore(p), emitLabel);
  assert.equal(g.tableState.chaseComboStep, 0);
  assert.equal(g.tableState.chaseCombosCompleted, 1);
  assert.ok(g.score >= scoreBeforeWhale + 400 + CHASE_COMBO_BONUS, 'Full Chase Combo must award +1400 combo bonus');
  assert.ok(g.tableState.doubloonJackpot >= jpBefore + 450, 'Full Chase Combo must boost Doubloon Jackpot (+150 + 300)');
  assert.ok(labels.some((l) => l.k === 'label.chaseCombo' && l.imp === true));

  // Lookout Lane also works as Step 2 of the Chase Combo!
  g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, (p) => g.addScore(p), emitLabel);
  b.vy = -500;
  g.tableEntry.onEvent(g, { kind: 'rollover', id: 'lookoutLane', ballId: b.id }, (p) => g.addScore(p), emitLabel);
  assert.equal(g.tableState.chaseComboStep, 2, 'Lookout Lane must advance Chase Combo from step 1 to step 2');

  // 3. Woven into Ranks 2, 3 and Finale
  const ms = createMissionState('moby', 'classic');
  // Rank 2 (The Quarter-Deck): accepts Lookout Lane alongside Masthead Ramp
  ms.rankIndex = 1;
  ms.target = 2;
  assert.equal(handleMissionEvent(ms, { kind: 'rollover', id: 'lookoutLane' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'ramp', id: 'mastheadRamp' }).type, 'missionComplete');

  // Rank 3 (The Gam): accepts Lookout Lane alongside Gam Orbit / Try-the-Wind
  handleMissionEvent(ms, { kind: 'scoop', id: 'whaleboats' });
  assert.equal(handleMissionEvent(ms, { kind: 'rollover', id: 'lookoutLane' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'left' }).type, 'missionComplete');

  // Finale (The Chase — Third Day): "Alternate Whale & Doubloon" requires real whaleHit, NOT Lookout Lane!
  ms.rankIndex = 4;
  ms.completedRanks = 5;
  ms.phase = 'readyStart';
  handleMissionEvent(ms, { kind: 'scoop', id: 'whaleboats' });
  assert.equal(ms.phase, 'finale');
  assert.equal(ms.finaleStep, 0);
  assert.equal(
    handleMissionEvent(ms, { kind: 'rollover', id: 'lookoutLane' }),
    null,
    'Finale whale step must NOT count Lookout Lane (only real whale hits)',
  );
  assert.equal(ms.finaleStep, 0, 'Rejected Lookout Lane must not advance finaleStep');
  const finWhaleJp = handleMissionEvent(ms, { kind: 'whaleHit' });
  assert.equal(finWhaleJp.type, 'finaleJackpot');
  assert.equal(finWhaleJp.jackpot, 1720);
  assert.equal(ms.finaleStep, 1);
  assert.equal(handleMissionEvent(ms, { kind: 'rollover', id: 'lookoutLane' }), null);
  const finDoubJp = handleMissionEvent(ms, { kind: 'target', id: 'doubloon' });
  assert.equal(finDoubJp.type, 'finaleJackpot');
  assert.equal(finDoubJp.jackpot, 2580);

  // Shared Lookout lit helper matches Rank 2, Rank 3, and Chase Combo step 1 (and NOT Finale)
  const tsCheck = { chaseComboStep: 0 };
  assert.equal(isMobyLookoutLit(tsCheck, { phase: 'active', rankIndex: 0 }), false);
  assert.equal(isMobyLookoutLit(tsCheck, { phase: 'active', rankIndex: 1 }), true);
  assert.equal(isMobyLookoutLit(tsCheck, { phase: 'active', rankIndex: 2 }), true);
  assert.equal(isMobyLookoutLit(tsCheck, { phase: 'finale', finaleStep: 0 }), false);
  assert.equal(isMobyLookoutLit({ chaseComboStep: 1 }, { phase: 'finale', finaleStep: 0 }), true);
});

test('R8c #4: Moby character cameos (Ishmael, Queequeg, Ahab), one-at-a-time queue, all-ages nl+en lines, apron bounds & gameover hide', () => {
  const g = createGame('moby', 'classic', { seed: 920 });
  const ts = g.tableState;

  // 1. Story start immediately shows Ishmael ("Call me Ishmael")
  assert.ok(ts.cameo.active);
  assert.equal(ts.cameo.active.char, 'ishmael');
  assert.equal(ts.cameo.active.textKey, 'cameo.moby.start');
  assert.equal(ts.cameo.active.duration, CAMEO_DURATION);
  assert.ok(STRINGS.en['cameo.moby.start'].includes('Call me Ishmael'));
  assert.ok(STRINGS.nl['cameo.moby.start'].includes('Noem mij Ismaël'));

  // 2. Each rank start (Ranks 2-5) triggers Ishmael narrator cameo
  for (let r = 2; r <= 5; r++) {
    ts.cameo.active = null;
    ts.cameo.queue = [];
    g.missions.rankIndex = r - 2;
    g.missions.completedRanks = r - 1;
    g.missions.phase = 'readyStart';
    g.notifyMissionEvent({ kind: 'scoop', id: 'whaleboats' });
    assert.equal(ts.cameo.active.char, 'ishmael');
    assert.equal(ts.cameo.active.textKey, `cameo.moby.rank${r}`);
  }

  // 3. Queequeg: Spouter-Inn friendship, Lower the Boats, and The Gam
  ts.cameo.active = null;
  ts.cameo.queue = [];
  for (const id of SPOUTER_IDS) {
    g.tableEntry.onEvent(g, { kind: 'target', id, bank: 'spouterInn' }, (p) => g.addScore(p), () => {});
  }
  assert.equal(ts.cameo.active.char, 'queequeg');
  assert.equal(ts.cameo.active.textKey, 'cameo.moby.spouter');

  ts.cameo.active = null;
  ts.cameo.queue = [];
  g.missions.phase = 'active';
  g.missions.rankIndex = 0;
  g.tableEntry.onEvent(g, { kind: 'scoop', id: 'whaleboats', x: 120, y: 542 }, (p) => g.addScore(p), () => {});
  assert.equal(ts.cameo.active.char, 'queequeg');
  assert.equal(ts.cameo.active.textKey, 'cameo.moby.boats');

  ts.cameo.active = null;
  ts.cameo.queue = [];
  g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, (p) => g.addScore(p), () => {});
  assert.equal(ts.cameo.active.char, 'queequeg');
  assert.equal(ts.cameo.active.textKey, 'cameo.moby.gam');

  // 4. Ahab: Doubloon lit/jackpot, The Chase, Finale start; Calm Finale end: Ishmael ("the sea rolls on")
  ts.cameo.active = null;
  ts.cameo.queue = [];
  ts.doubloonLit = true;
  g.tableEntry.onEvent(g, { kind: 'target', id: 'doubloon', bank: 'doubloon' }, (p) => g.addScore(p), () => {});
  assert.equal(ts.cameo.active.char, 'ahab');
  assert.equal(ts.cameo.active.textKey, 'cameo.moby.doubloon');

  ts.cameo.active = null;
  ts.cameo.queue = [];
  g.missions.rankIndex = 4;
  g.missions.completedRanks = 5;
  g.missions.phase = 'readyStart';
  g.notifyMissionEvent({ kind: 'scoop', id: 'whaleboats' });
  assert.equal(ts.cameo.active.char, 'ahab');
  assert.equal(ts.cameo.active.textKey, 'cameo.moby.finaleStart');

  // Queueing & advancing one at a time + dedup
  ts.cameo.active = null;
  ts.cameo.queue = [];
  enqueueMobyCameo(ts, { char: 'ishmael', textKey: 'cameo.moby.start' });
  enqueueMobyCameo(ts, { char: 'ishmael', textKey: 'cameo.moby.start' });
  assert.equal(ts.cameo.queue.length, 0, 'Duplicate consecutive cameo must be deduplicated');
  enqueueMobyCameo(ts, { char: 'ahab', textKey: 'cameo.moby.chase' });
  assert.equal(ts.cameo.active.char, 'ishmael');
  assert.equal(ts.cameo.queue.length, 1);
  stepMobyCameo(ts, CAMEO_DURATION + 0.05);
  assert.equal(ts.cameo.active.char, 'ahab');
  stepMobyCameo(ts, CAMEO_DURATION + 0.05);
  assert.equal(ts.cameo.active, null);

  // 5. Apron cameo stays below flippers (>= 910) and hides completely at gameover
  enqueueMobyCameo(ts, { char: 'ishmael', textKey: 'cameo.moby.start' });
  ts.cameo.active.age = 1.0;
  const recPlay = { texts: [], ellipses: [], ops: [], fills: [], strokes: [] };
  drawMobyCameo(makeMockCtx(recPlay), g, 'en', false, {}, t);
  assert.ok(recPlay.texts.length >= 1);
  for (const el of recPlay.ellipses) {
    assert.ok(el.cy - el.ry >= 910, `Moby cameo portrait top (${el.cy - el.ry}) must stay below flippers`);
  }
  const recOver = { texts: [], ellipses: [], ops: [], fills: [], strokes: [] };
  g.phase = 'gameover';
  drawMobyCameo(makeMockCtx(recOver), g, 'en', false, {}, t);
  assert.equal(recOver.texts.length, 0, 'Moby cameo must hide at gameover');

  // 6. All cameo.moby.* keys exist in en & nl with strictly all-ages text (no violence, no harpoon strikes, no film quotes)
  const mobyCameoKeys = Object.keys(STRINGS.en).filter((k) => k.startsWith('cameo.moby.'));
  assert.ok(mobyCameoKeys.length >= 12);
  const forbidden = /harpoon|harpoen|blood|bloed|kill|dood|stab|steek|wound|wond|spear|speer|lance|lans|hell's heart|spit at thee/i;
  for (const key of mobyCameoKeys) {
    assert.ok(STRINGS.en[key] && STRINGS.nl[key], `Missing en/nl Moby cameo key: ${key}`);
    assert.equal(forbidden.test(STRINGS.en[key]), false, `Forbidden violent/harpoon phrase in en[${key}]: ${STRINGS.en[key]}`);
    assert.equal(forbidden.test(STRINGS.nl[key]), false, `Forbidden violent/harpoon phrase in nl[${key}]: ${STRINGS.nl[key]}`);
  }
  // Third-day chase is in the equatorial Pacific (not Atlantic), Dutch wording fixes, and Rank 2/3 Lookout goals
  assert.ok(STRINGS.en['cameo.moby.finaleStart'].includes('the wide Pacific'), 'Finale cameo must reference the wide Pacific');
  assert.equal(/atlantic/i.test(STRINGS.en['cameo.moby.finaleStart']), false, 'Finale cameo must not say Atlantic');
  assert.ok(STRINGS.nl['cameo.moby.finaleStart'].includes('de wijde Stille Oceaan'), 'Dutch finale cameo must reference de wijde Stille Oceaan');
  assert.equal(/atlantisch/i.test(STRINGS.nl['cameo.moby.finaleStart']), false, 'Dutch finale cameo must not say Atlantische');
  assert.ok(STRINGS.nl['cameo.moby.rank2'].includes('Alle hens naar achteren'));
  assert.ok(STRINGS.nl['cameo.moby.rank4'].includes('Sint-Elmsvuur'));
  assert.ok(STRINGS.nl['label.corposants'].includes('Sint-Elmsvuur'));
  assert.ok(/lookout/i.test(STRINGS.en['mission.moby.r2.goal']) && /uitkijk/i.test(STRINGS.nl['mission.moby.r2.goal']));
  assert.ok(/lookout/i.test(STRINGS.en['mission.moby.r3.goal']) && /uitkijk/i.test(STRINGS.nl['mission.moby.r3.goal']));
});

test('R8c #5: Moby 6 marine-oil stage backgrounds, offscreen cache, painterly sperm whale roll/shading, cameo-before-balls order, and SW precache', () => {
  const g = createGame('moby', 'classic', { seed: 930 });

  // 1. Stage mapping: Rank 1..5 -> 0..4, Finale -> 5 (calm sea)
  for (let r = 0; r < 5; r++) {
    g.missions.phase = 'active';
    g.missions.rankIndex = r;
    assert.equal(getMobyBackgroundStage(g.missions), r, `Rank ${r + 1} must map to stage ${r}`);
  }
  g.missions.phase = 'finale';
  assert.equal(getMobyBackgroundStage(g.missions), 5, 'Finale must map to calm sea stage 5');

  // 2. Painterly sperm whale: layered shading, curved brushstrokes, surfacing/sounding roll & reducedMotion respect
  const ts = g.tableState;
  ts.whaleSurfaced = true;
  ts.whaleSurfaceAge = 0.2;
  ts.whaleTimer = WHALE_SURFACE_TIME - 0.2;
  const surfacingRoll = getWhaleSurfaceRoll(ts, false, 1.0, false);
  assert.ok(surfacingRoll.rise > 0 && surfacingRoll.rise < 0.5, 'Early surfacing must show gradual emergence');
  assert.ok(Math.abs(surfacingRoll.rollAng) > 0.02, 'Surfacing whale must roll gently');
  assert.ok(surfacingRoll.scaleY < 0.95);

  ts.whaleSurfaceAge = 2.0;
  ts.whaleTimer = 0.2;
  const soundingRoll = getWhaleSurfaceRoll(ts, false, 2.0, false);
  assert.ok(soundingRoll.rise > 0 && soundingRoll.rise < 0.5, 'Sounding whale must submerge smoothly');
  assert.ok(Math.sign(soundingRoll.rollAng) !== Math.sign(surfacingRoll.rollAng), 'Sounding roll pitches opposite to surfacing');

  const rmRoll = getWhaleSurfaceRoll(ts, false, 2.0, true);
  assert.equal(rmRoll.rollAng, 0, 'Reduced motion must suppress oscillatory whale roll');
  assert.equal(rmRoll.heaveY, 0, 'Reduced motion must suppress whale heave');

  // Drawn whale stays clearly visible (no 34%-opacity ghost) whenever its physics shape is active (even at t=0 / end)
  ts.whaleSurfaceAge = 0;
  ts.whaleTimer = WHALE_SURFACE_TIME;
  const freshRoll = getWhaleSurfaceRoll(ts, false, 1.0, false);
  assert.ok(freshRoll.alpha >= 0.85, `Surfaced whale must be clearly visible at t=0 (alpha >= 0.85), got ${freshRoll.alpha}`);
  ts.whaleSurfaceAge = WHALE_SURFACE_TIME;
  ts.whaleTimer = 0.01;
  const lateRoll = getWhaleSurfaceRoll(ts, false, 1.0, false);
  assert.ok(lateRoll.alpha >= 0.85, `Surfaced whale must remain clearly visible until it sounds (alpha >= 0.85), got ${lateRoll.alpha}`);
  assert.ok(getWhaleSurfaceRoll(ts, false, 1.0, true).alpha >= 0.95, 'Reduced motion surfaced whale must be clearly visible');

  // Verify drawMobyDynamic draws multi-layer painterly whale fills (slate-grey + putty-grey + ivory + cream highlights) & curved skin strokes
  ts.whaleSurfaceAge = 2.0;
  ts.whaleTimer = 4.0;
  const recWhale = { texts: [], ellipses: [], ops: [], fills: [], strokes: [], bezierCount: 0, quadCount: 0 };
  drawMobyDynamic(makeMockCtx(recWhale), g, 0.016, 1.5, false, { warm: {}, sea: {} }, {});
  assert.ok(recWhale.fills.includes('#6f8082'), 'Painterly whale must include cool slate-grey submerged shading');
  assert.ok(recWhale.fills.includes('#a7aba2'), 'Painterly whale must include warm putty-grey mid-flank layer');
  assert.ok(recWhale.fills.includes('#dcd6c6'), 'Painterly whale must include antique off-white ivory body impasto');
  assert.ok(recWhale.fills.includes('#f7f3e6'), 'Painterly whale must include sunlit cream-white dorsal highlight');
  assert.ok(recWhale.fills.includes('#182226'), 'Painterly whale must include dark oceanic eye');
  assert.ok(recWhale.bezierCount >= 8 && recWhale.quadCount >= 12, 'Painterly whale must use rich organic curves & wrinkled skin strokes');

  // Verify sounded wake draws cleanly too
  ts.whaleSurfaced = false;
  ts.wakeAge = 1.2;
  const recWake = { texts: [], ellipses: [], ops: [], fills: [], strokes: [], bezierCount: 0, quadCount: 0 };
  drawMobyDynamic(makeMockCtx(recWake), g, 0.016, 2.0, false, { warm: {}, sea: {} }, {});
  assert.ok(recWake.ellipses.length >= 6, 'Sounded wake must render painterly vortex, foam arcs & spray dabs');

  // 3. Renderer offscreen stage cache, cross-fade, reducedMotion snap, LRU cap, onerror fallback & cameo-before-balls draw order!
  const origDoc = globalThis.document;
  const origImg = globalThis.Image;
  const createdImages = [];
  const mainOps = [];

  class FakeCanvas {
    constructor(isMain = false) {
      this.width = 390;
      this.height = 844;
      this.style = {};
      this._ctx = makeMockCtx(isMain ? { texts: [], ellipses: [], ops: mainOps, fills: [], strokes: [] } : null);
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
      createdImages.push(this);
    }
    get src() {
      return this._src;
    }
    set src(val) {
      this._src = val;
      if (val && typeof this.onload === 'function') {
        if (val.includes('bg-moby-4')) {
          if (typeof this.onerror === 'function') this.onerror(new Error('simulated load error'));
        } else {
          this.onload();
        }
      }
    }
  }

  globalThis.document = { createElement: () => new FakeCanvas(false) };
  globalThis.Image = FakeImage;
  try {
    const mainCanvas = new FakeCanvas(true);
    const renderer = createRenderer(mainCanvas);
    renderer.resize(390, 844);

    g.missions.phase = 'active';
    g.missions.rankIndex = 0;
    g.tableState.cameo.active.age = 0.8;
    g.phase = 'playing';
    g.world.balls[0].x = 254;
    g.world.balls[0].y = 950;

    mainOps.length = 0;
    renderer.render(g, 0.016, 'en');
    const cameoTextIdx = mainOps.findIndex((o) => o.op === 'fillText' && o.txt.includes('Ishmael'));
    const ballDrawIdx = mainOps.findIndex(
      (o) => o.op === 'drawImage' && Math.abs(o.x + o.w * 0.5 - 254) < 5 && Math.abs(o.y + o.h * 0.5 - 950) < 5,
    );
    assert.ok(cameoTextIdx >= 0 && ballDrawIdx > cameoTextIdx, `Cameo (${cameoTextIdx}) must draw BEFORE live ball (${ballDrawIdx})`);

    for (let i = 0; i < 10; i++) renderer.render(g, 0.016, 'en');
    const stSteady = renderer.getStageBgStats();
    assert.equal(stSteady.bakes, 1);
    assert.equal(stSteady.liveComposites, 0);
    assert.equal(stSteady.cachedBlits, 11);

    // Cross-fade to Rank 2 (Quarter-Deck)
    g.missions.rankIndex = 1;
    renderer.render(g, 0.2, 'en');
    assert.ok(renderer.getStageBgStats().liveComposites >= 1, 'Cross-fade must composite live');
    renderer.render(g, 0.9, 'en');
    assert.equal(renderer.getStageBgStats().bakes, 2);

    // Reduced motion snaps stage transitions immediately with zero live frames
    renderer.setReducedMotion(true);
    const liveBeforeRM = renderer.getStageBgStats().liveComposites;
    for (let r = 2; r < 5; r++) {
      g.missions.phase = 'active';
      g.missions.rankIndex = r;
      renderer.render(g, 0.016, 'en');
      assert.ok(renderer.getStageBgStats().decodedCount <= STAGE_IMG_MAX_DECODED);
    }
    g.missions.phase = 'finale';
    renderer.render(g, 0.016, 'en');
    assert.equal(renderer.getStageBgStats().liveComposites, liveBeforeRM, 'Reduced motion must snap stage transitions');
    assert.ok(renderer.getStageBgStats().decodedCount <= STAGE_IMG_MAX_DECODED);
    assert.ok(createdImages.some((im) => im.src === ''), 'Evicted stage images must release src=""');

    // Gameover hides cameo in renderer
    g.phase = 'gameover';
    mainOps.length = 0;
    renderer.render(g, 0.016, 'en');
    assert.equal(
      mainOps.some((o) => o.op === 'fillText' && o.txt.includes('Ishmael')),
      false,
      'Renderer must not draw cameo caption at gameover',
    );
  } finally {
    globalThis.document = origDoc;
    globalThis.Image = origImg;
  }

  // 4. All 9 Moby art files exist on disk and are precached in web/sw.js with bumped CACHE_NAME
  const swSrc = fs.readFileSync(new URL('../../web/sw.js', import.meta.url), 'utf8');
  const cacheMatch = swSrc.match(/CACHE_NAME\s*=\s*'([^']+)'/);
  assert.ok(
    cacheMatch && cacheMatch[1] !== 'pinball-ww-v19b' && cacheMatch[1] !== 'pinball-ww-v19a',
    `web/sw.js CACHE_NAME must be bumped past v19b, got ${cacheMatch && cacheMatch[1]}`,
  );
  const allMobyAssets = [...MOBY_STAGE_BGS, ...Object.values(MOBY_CHAR_PORTRAITS)];
  assert.equal(allMobyAssets.length, 9);
  for (const rel of allMobyAssets) {
    const abs = new URL(`../../web/${rel}`, import.meta.url);
    assert.equal(fs.existsSync(abs), true, `Expected art file on disk: web/${rel}`);
    assert.ok(swSrc.includes(`./${rel}`), `Expected ./${rel} in web/sw.js precache list`);
  }

  // 5. drawMobyStageBackdrop executes cleanly with null and loaded images
  const ctx = makeMockCtx();
  drawMobyStageBackdrop(ctx, g.tableDef, null, null, 0.5);
  drawMobyStageBackdrop(
    ctx,
    g.tableDef,
    { naturalWidth: 756, naturalHeight: 1344 },
    { naturalWidth: 756, naturalHeight: 1344 },
    0.5,
  );
});
