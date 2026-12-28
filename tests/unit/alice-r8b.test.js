import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  STEP,
  VMAX,
  R,
  XL,
  WALL_T,
  mirrorX,
  createRng,
  stepPhysics,
  computeSubsteps,
  extraFlipperLine,
} from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import {
  R_SHRUNK,
  R_NORMAL,
  R_GROWN,
  LITTLE_DOOR,
  CARD_GUARD_IDS,
  WHITE_RABBIT_IDS,
  CHESHIRE_DURATION,
  CAMEO_DURATION,
  ALICE_STAGE_BGS,
  ALICE_CHAR_PORTRAITS,
  ALICE_BG_SCALE_NORMAL,
  ALICE_BG_SCALE_SHRUNK,
  ALICE_BG_SCALE_GROWN,
  getAliceBackgroundStage,
  getAliceTargetBgScale,
  getCheshireCatTreeAlpha,
  enqueueAliceCameo,
  stepAliceCameo,
} from '../../web/js/tables/alice.js';
import {
  drawAliceStageBackdrop,
  drawAliceRampsOverlay,
  drawAliceDynamic,
  drawAliceCameo,
} from '../../web/js/tables/alice-draw.js';
import { drawEightyCameo } from '../../web/js/tables/eighty-draw.js';
import { createRenderer, STAGE_IMG_MAX_DECODED } from '../../web/js/render.js';
import {
  ALICE_UPPER_PASS_WINDOW,
  createMissionState,
  handleMissionEvent,
  stepMissionTimers,
  getActiveGoalShots,
} from '../../web/js/missions.js';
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
    },
    {
      get(target, prop) {
        return prop in target ? target[prop] : noop;
      },
      set(target, prop, val) {
        target[prop] = val;
        return true;
      },
    },
  );
}

test('R8b #1: Alice upper-left flipper physics, no tunnelling for r=10/14/17, bot support, and r=17 channel clearances', () => {
  const g = createGame('alice', 'classic', { seed: 851 });
  assert.equal(g.world.geo.extraFlippers.length, 1);
  const efSpec = g.world.geo.extraFlippers[0];
  assert.equal(efSpec.id, 'upperLeft');
  assert.equal(efSpec.side, 'left');
  assert.ok(efSpec.pivot.x < 100 && efSpec.pivot.y < 550);

  // Right button must NOT move left-driven upper flipper; left button MUST swing it up
  runSteps(g, 20, { left: false, right: true });
  assert.equal(g.world.extraFlippers[0].a, efSpec.rest, 'Right button must not move upper-left flipper');
  runSteps(g, 12, { left: true });
  assert.ok(g.world.extraFlippers[0].a < efSpec.rest - 0.5, 'Left button must swing upper-left flipper up');

  // Tilted state lowers and disables upper-left flipper
  g.tilted = true;
  runSteps(g, 30, { left: true });
  assert.equal(g.world.extraFlippers[0].a, efSpec.rest, 'Tilted state must disable upper-left flipper');

  // computeSubsteps scales for moving upper-left flipper
  const gSub = createGame('alice', 'classic', { seed: 852 });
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
  assert.ok(subN >= 3, `Moving upper-left flipper must increase substeps (>= 3), got ${subN}`);

  // VMAX ball fired onto swinging upper-left flipper never tunnels for r=10, r=14, and r=17 (incoming-side check!)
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

  const rand = createRng(853);
  for (const rad of [R_SHRUNK, R_NORMAL, R_GROWN]) {
    for (let trial = 0; trial < 12; trial++) {
      const gt = createGame('alice', 'classic', { seed: 860 + rad * 20 + trial, rand });
      const b = gt.world.balls[0];
      gt.world.plungerBall = null;
      gt.phase = 'playing';
      b.gate = true;
      b.r = rad;
      b.targetR = rad;
      const L = extraFlipperLine(efSpec, efSpec.rest);
      const tPos = 0.25 + (trial / 12) * 0.55;
      b.x = L.p.x + (L.q.x - L.p.x) * tPos;
      b.y = L.p.y + (L.q.y - L.p.y) * tPos - 36;
      b.vx = 0;
      b.vy = VMAX;
      assert.ok(incomingSideCheck(b, L).signedDist > 0);

      let hitFlip = false;
      for (let s = 0; s < 24; s++) {
        const ev = stepPhysics(gt.world, { left: s >= (trial % 5), right: false, pull: false }, rand);
        assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3, 'Ball speed must stay capped at VMAX');
        if (ev.some((e) => e.kind === 'flipHit' && e.extraFlipperId === efSpec.id)) hitFlip = true;
        const Lcur = extraFlipperLine(efSpec, gt.world.extraFlippers[0].a);
        const cur = incomingSideCheck(b, Lcur);
        if (cur.tAlong >= -0.05 && cur.tAlong <= 1.05) {
          assert.ok(
            cur.signedDist > 0,
            `r=${rad} trial ${trial} step ${s}: ball crossed to underside of upper-left flipper (sd=${cur.signedDist.toFixed(2)})`,
          );
        }
      }
      assert.ok(
        incomingSideCheck(b, L).signedDist > 0,
        `r=${rad} trial ${trial}: ball must end on incoming side of upper-left flipper`,
      );
      assert.ok(hitFlip || b.vy < 0, `r=${rad} trial ${trial}: ball must rebound cleanly`);
      assert.equal(gt.world.resets, 0);
    }
  }

  // All 3 bot models flip upper-left flipper when ball is near it
  const rEarly = getExtraBotReach('early', efSpec);
  const rLen = getExtraBotReach('length', efSpec);
  const rLate = getExtraBotReach('late', efSpec);
  assert.ok(rEarly > rLen && rLen > rLate);
  for (const model of BOT_MODELS) {
    const gb = createGame('alice', 'classic', { seed: 855 });
    const bot = createBot(model);
    const b = gb.world.balls[0];
    gb.world.plungerBall = null;
    gb.phase = 'playing';
    b.gate = true;
    b.x = efSpec.pivot.x + 28;
    b.y = efSpec.pivot.y - 12;
    b.vx = 0;
    b.vy = 180;
    const inp = bot(gb);
    assert.equal(inp.left, true, `${model} bot must press left button when ball is near upper-left flipper`);
  }

  // r=17 grown ball clearances (diameter 34 u -> >= 36 u everywhere except the Little Door!)
  const geo = g.world.geo;
  const fSpec = geo.flippers;
  const restTipX = fSpec.pivots.left.x + fSpec.len * Math.cos(fSpec.rest);
  const flipperGap = 2 * (254 - restTipX) - 12;
  assert.ok(flipperGap >= 36, `Lower flipper resting gap must be >= 36 u for r=17, got ${flipperGap.toFixed(1)} u`);

  const post = geo.circles.find((c) => c.id === 'outpost-left');
  const guide = geo.segs.find((s) => s.kind === 'guide' && s.a[0] === post.x && s.a[1] === post.y);
  assert.ok(post.x - guide.t - (XL + WALL_T) >= 36, 'Outlane channel must pass r=17 with >= 2 u spare');
  assert.ok(post.x - post.r - (XL + WALL_T) >= 36, 'Outlane post must pass r=17 with >= 2 u spare');

  const teaSp = geo.spinners.find((s) => s.id === 'teaSpinner');
  assert.ok(teaSp && teaSp.x1 - teaSp.x0 >= 36, 'Tea-Party Spinner channel must pass r=17 freely');
});

test('R8b #2: Alice upper-playfield reachability (>= 3 distinct 20 ms windows from lower cradle AND upper-left flipper)', (tCtx) => {
  const gSample = createGame('alice', 'classic', { seed: 7 });
  const fSpec = gSample.world.geo.flippers;
  const efSpec = gSample.world.geo.extraFlippers[0];

  // A. Lower-flipper cradle reachability for new upper shots (cheshireBranch & teaSpinner)
  const lowerBest = { cheshireBranch: 0, teaSpinner: 0 };
  for (const side of ['left', 'right']) {
    const g0 = createGame('alice', 'classic', { seed: 7 });
    const b0 = g0.world.balls[0];
    g0.world.plungerBall = null;
    g0.phase = 'playing';
    b0.gate = true;
    g0.world.flippers[side].a = fSpec.up;
    g0.world.flippers[side].up = true;
    b0.x = side === 'left' ? 96 : mirrorX(96);
    b0.y = 770;
    b0.vx = 0;
    b0.vy = 200;
    runSteps(g0, Math.round(1.0 / STEP), { [side]: true });
    const sx = b0.x;
    const sy = b0.y;

    const wins = { cheshireBranch: new Set(), teaSpinner: new Set() };
    for (let d = 0; d <= 520; d += 5) {
      const g = createGame('alice', 'classic', { seed: 7 });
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
      for (let i = 0; i < Math.round(2.4 / STEP); i++) {
        g.frameEvents = [];
        const ev = stepFixed(g, { [side]: i < 36 });
        for (const e of ev) {
          if (e.kind === 'rollover' && e.id === 'cheshireBranch' && !e.rejected) wins.cheshireBranch.add(bucket);
          if (e.kind === 'spinner' && e.id === 'teaSpinner' && !(e.dir > 0) && !e.rejected) wins.teaSpinner.add(bucket);
        }
        if (ev.some((e) => e.kind === 'drain')) break;
      }
    }
    lowerBest.cheshireBranch = Math.max(lowerBest.cheshireBranch, wins.cheshireBranch.size);
    lowerBest.teaSpinner = Math.max(lowerBest.teaSpinner, wins.teaSpinner.size);
  }

  // B. Upper-left flipper when fed/cradled
  const gU0 = createGame('alice', 'classic', { seed: 7 });
  const bU0 = gU0.world.balls[0];
  gU0.world.plungerBall = null;
  gU0.phase = 'playing';
  bU0.gate = true;
  gU0.world.extraFlippers[0].a = efSpec.up;
  gU0.world.extraFlippers[0].up = true;
  bU0.x = efSpec.pivot.x + 18;
  bU0.y = efSpec.pivot.y - 34;
  bU0.vx = 0;
  bU0.vy = 80;
  runSteps(gU0, Math.round(0.9 / STEP), { left: true });
  const ux = bU0.x;
  const uy = bU0.y;

  const upperWins = { cheshireBranch: new Set(), teaSpinner: new Set(), rabbitHole: new Set(), cardGuards: new Set() };
  for (let d = 0; d <= 440; d += 5) {
    const g = createGame('alice', 'classic', { seed: 7 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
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
      const ev = stepFixed(g, { left: i < 36 });
      for (const e of ev) {
        if (e.kind === 'rollover' && e.id === 'cheshireBranch' && !e.rejected) upperWins.cheshireBranch.add(bucket);
        if (e.kind === 'spinner' && e.id === 'teaSpinner' && !(e.dir > 0) && !e.rejected) upperWins.teaSpinner.add(bucket);
        if (e.kind === 'scoop' && e.id === 'rabbitHole') upperWins.rabbitHole.add(bucket);
        if (e.kind === 'dropTarget' && e.bank === 'cardGuards') upperWins.cardGuards.add(bucket);
      }
      if (ev.some((e) => e.kind === 'drain')) break;
    }
  }

  tCtx.diagnostic(
    `R8b Alice 20ms windows — lower: ${JSON.stringify(lowerBest)}, upper-left: ${JSON.stringify({
      cheshireBranch: upperWins.cheshireBranch.size,
      teaSpinner: upperWins.teaSpinner.size,
      rabbitHole: upperWins.rabbitHole.size,
      cardGuards: upperWins.cardGuards.size,
    })}`,
  );
  assert.ok(lowerBest.cheshireBranch >= 3, `Lower cheshireBranch windows must be >= 3, got ${lowerBest.cheshireBranch}`);
  assert.ok(lowerBest.teaSpinner >= 3, `Lower teaSpinner windows must be >= 3, got ${lowerBest.teaSpinner}`);
  assert.ok(upperWins.cheshireBranch.size >= 3, `Upper-left cheshireBranch windows must be >= 3, got ${upperWins.cheshireBranch.size}`);
  assert.ok(upperWins.teaSpinner.size >= 3, `Upper-left teaSpinner windows must be >= 3, got ${upperWins.teaSpinner.size}`);
  assert.ok(upperWins.rabbitHole.size >= 3, `Upper-left rabbitHole windows must be >= 3, got ${upperWins.rabbitHole.size}`);
  assert.ok(upperWins.cardGuards.size >= 3, `Upper-left cardGuards windows must be >= 3, got ${upperWins.cardGuards.size}`);
});

test('R8b #3: Cheshire Branch lane & Move Down Tea-Party Spinner mechanics, upward-only validation, and rank/finale weaving', () => {
  const g = createGame('alice', 'classic', { seed: 870 });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;

  // 1. Passive downward pass into cheshireBranch must be rejected
  b.vy = 180;
  const downBranch = { kind: 'rollover', id: 'cheshireBranch', ballId: b.id };
  g.tableEntry.onEvent(g, downBranch, (p) => g.addScore(p), () => {});
  assert.equal(downBranch.rejected, true, 'Downward fall through Cheshire Branch must be rejected');
  assert.equal(g.tableState.branchHits, 0);

  // Active upward shot into cheshireBranch scores, wakes Cheshire Cat/Grin, and enqueues Cheshire cameo
  b.vy = -650;
  g.tableState.cheshireTimer = 0;
  const scoreBeforeBranch = g.score;
  const upBranch = { kind: 'rollover', id: 'cheshireBranch', ballId: b.id };
  g.tableEntry.onEvent(g, upBranch, (p) => g.addScore(p), () => {});
  assert.equal(upBranch.rejected, undefined);
  assert.equal(g.tableState.branchHits, 1);
  assert.ok(g.score >= scoreBeforeBranch + 260);
  assert.ok(g.tableState.cheshireTimer >= CHESHIRE_DURATION - 0.1, 'Cheshire Branch must summon the Cheshire Cat & Grin');

  // 2. Passive downward pass through teaSpinner must be rejected; upward pass spins & awards bonus every 3 spins
  const downSpin = { kind: 'spinner', id: 'teaSpinner', dir: 1, speed: 500, ballId: b.id };
  g.tableEntry.onEvent(g, downSpin, (p) => g.addScore(p), () => {});
  assert.equal(downSpin.rejected, true, 'Downward fall through Tea-Party Spinner must be rejected');
  assert.equal(g.tableState.teaSpinnerHits, 0);

  const labels = [];
  const emitLabel = (k, pts, x, y, imp) => labels.push({ k, pts, imp });
  for (let i = 1; i <= 3; i++) {
    const upSpin = { kind: 'spinner', id: 'teaSpinner', dir: -1, speed: 600, ballId: b.id };
    g.tableEntry.onEvent(g, upSpin, (p) => g.addScore(p), emitLabel);
    assert.equal(g.tableState.teaSpinnerHits, i);
  }
  assert.ok(g.tableState.teaSpinnerVel > 10, 'Tea-Party Spinner must build angular velocity');
  assert.ok(labels.some((l) => l.k === 'label.moveDown' && l.imp === true), '3rd spin must award Move Down bonus');

  // Step physics/table to confirm spinner emits spinnerTick events as it spins down
  const spEvs = runSteps(g, 30);
  assert.ok(spEvs.some((e) => e.kind === 'spinnerTick' && e.id === 'teaSpinner'));

  // 3. Woven into Ranks 3, 4, 5 and The Trial Finale
  const ms = createMissionState('alice', 'classic');
  // Rank 3 (Caucus-Race): accepts cheshireBranch + upward teaSpinner, rejects downward teaSpinner
  ms.rankIndex = 2;
  ms.target = 2;
  assert.equal(handleMissionEvent(ms, { kind: 'spinner', id: 'teaSpinner', dir: 1 }), null);
  assert.equal(handleMissionEvent(ms, { kind: 'rollover', id: 'cheshireBranch' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'spinner', id: 'teaSpinner', dir: -1 }).type, 'missionComplete');

  // Rank 4 (Mad Tea-Party): step 1 accepts upward teaSpinner / cheshireBranch
  handleMissionEvent(ms, { kind: 'scoop', id: 'hatterScoop' });
  handleMissionEvent(ms, { kind: 'ramp', id: 'mushroomShrink' });
  assert.equal(handleMissionEvent(ms, { kind: 'spinner', id: 'teaSpinner', dir: 1 }), null);
  assert.equal(handleMissionEvent(ms, { kind: 'spinner', id: 'teaSpinner', dir: -1 }).type, 'missionProgress');
  handleMissionEvent(ms, { kind: 'ramp', id: 'mushroomGrow' });
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'hatterScoop' }).type, 'missionComplete');

  // Rank 5 (The Queen's Croquet): after card guards, arrows include teaSpinner, and cheshireBranch/teaSpinner count through croquet arches!
  handleMissionEvent(ms, { kind: 'scoop', id: 'hatterScoop' });
  handleMissionEvent(ms, { kind: 'cardBankComplete' });
  assert.ok(getActiveGoalShots(ms).includes('teaSpinner'), 'Rank 5 step 1 arrows must include teaSpinner');
  assert.ok(getActiveGoalShots(ms).includes('cheshireBranch'), 'Rank 5 step 1 arrows must include cheshireBranch');
  assert.equal(handleMissionEvent(ms, { kind: 'rollover', id: 'cheshireBranch' }).type, 'missionProgress');
  assert.ok(getActiveGoalShots(ms).includes('teaSpinner'), 'Rank 5 step 2 arrows must include teaSpinner');
  assert.equal(handleMissionEvent(ms, { kind: 'rollover', id: 'cheshireBranch' }).type, 'missionComplete');

  // Finale (The Trial): cheshireBranch awards Grand Jackpot!
  handleMissionEvent(ms, { kind: 'scoop', id: 'hatterScoop' });
  assert.equal(ms.phase, 'finale');
  const finJp = handleMissionEvent(ms, { kind: 'rollover', id: 'cheshireBranch' });
  assert.equal(finJp.type, 'finaleJackpot');
  assert.equal(finJp.jackpot, 3500);

  // 4. Single upward pass firing BOTH teaSpinner and cheshireBranch from the same ball counts as ONE mission event (Rank 3 & Rank 5)
  for (const rankCase of ['rank3', 'rank5']) {
    const gPass = createGame('alice', 'classic', { seed: 871 });
    const bp = gPass.world.balls[0];
    gPass.world.plungerBall = null;
    gPass.phase = 'playing';
    bp.gate = true;
    if (rankCase === 'rank3') {
      gPass.missions.rankIndex = 2;
      gPass.missions.target = 2;
      gPass.missions.progress = 0;
    } else {
      gPass.missions.rankIndex = 4;
      gPass.missions.target = 3;
      gPass.missions.progress = 1; // card guards already dropped
    }
    const startProgress = gPass.missions.progress;

    // Fire one straight upward pass through teaSpinner (y=300) into cheshireBranch (120, 266)
    bp.x = 120;
    bp.y = 326;
    bp.vx = 0;
    bp.vy = -780;
    const passEvs = runSteps(gPass, Math.round(0.22 / STEP));
    assert.ok(
      passEvs.some((e) => e.kind === 'spinner' && e.id === 'teaSpinner' && !(e.dir > 0)),
      `${rankCase}: single upward pass must hit teaSpinner`,
    );
    assert.ok(
      passEvs.some((e) => e.kind === 'rollover' && e.id === 'cheshireBranch' && !e.rejected),
      `${rankCase}: single upward pass must also hit cheshireBranch`,
    );
    assert.equal(
      gPass.missions.progress,
      startProgress + 1,
      `${rankCase}: single upward pass hitting both spinner and branch must count ONLY ONCE`,
    );
    assert.equal(gPass.missions.phase, 'active', `${rankCase}: single pass must not complete rank at once`);
  }

  // Same-ball deduplication window (~0.6 s) allows a later pass (> 0.6 s) or a different ball (multiball) to count
  const msDedup = createMissionState('alice', 'classic');
  msDedup.rankIndex = 2;
  msDedup.target = 2;
  assert.equal(handleMissionEvent(msDedup, { kind: 'spinner', id: 'teaSpinner', dir: -1, ballId: 1 }).type, 'missionProgress');
  stepMissionTimers(msDedup, ALICE_UPPER_PASS_WINDOW * 0.5, true);
  assert.equal(handleMissionEvent(msDedup, { kind: 'rollover', id: 'cheshireBranch', ballId: 1 }), null);
  assert.equal(msDedup.progress, 1);
  // Different ball in multiball counts even inside 0.6 s
  assert.equal(handleMissionEvent(msDedup, { kind: 'rollover', id: 'cheshireBranch', ballId: 2 }).type, 'missionComplete');

  // Same ball after >= 0.6 s counts as a separate shot (reverse order: branch then spinner)
  const msDedup2 = createMissionState('alice', 'classic');
  msDedup2.rankIndex = 2;
  msDedup2.target = 2;
  assert.equal(handleMissionEvent(msDedup2, { kind: 'rollover', id: 'cheshireBranch', ballId: 1 }).type, 'missionProgress');
  stepMissionTimers(msDedup2, ALICE_UPPER_PASS_WINDOW - 0.1, true);
  assert.equal(handleMissionEvent(msDedup2, { kind: 'spinner', id: 'teaSpinner', dir: -1, ballId: 1 }), null);
  stepMissionTimers(msDedup2, 0.15, true);
  assert.equal(handleMissionEvent(msDedup2, { kind: 'spinner', id: 'teaSpinner', dir: -1, ballId: 1 }).type, 'missionComplete');
});

test('R8b #4: Alice character cameos (Alice, Rabbit, Caterpillar, Cheshire Cat, Queen), tree fade leaving grin, playfield art, nl+en all-ages strings', () => {
  const g = createGame('alice', 'classic', { seed: 880 });
  const ts = g.tableState;

  // 1. Story start immediately shows Alice cameo
  assert.ok(ts.cameo.active);
  assert.equal(ts.cameo.active.char, 'alice');
  assert.equal(ts.cameo.active.textKey, 'cameo.alice.start');
  assert.equal(ts.cameo.active.duration, CAMEO_DURATION);

  // 2. White Rabbit, Mushroom (Alice + Caterpillar), Card Guards (Queen), Cheshire Cat queue cleanly one at a time
  ts.cameo.active = null;
  ts.cameo.queue = [];
  g.tableEntry.onEvent(g, { kind: 'target', id: WHITE_RABBIT_IDS[0], bank: 'whiteRabbit', x: 40, y: 400 }, (p) => g.addScore(p), () => {});
  assert.equal(ts.cameo.active.char, 'rabbit');
  assert.equal(ts.cameo.active.textKey, 'cameo.alice.rabbit');

  // Mushroom ramp queues Alice shrink + Caterpillar ("Who are YOU?")
  ts.cameo.active = null;
  ts.cameo.queue = [];
  g.tableEntry.onEvent(g, { kind: 'ramp', id: 'mushroomShrink', x: 218, y: 344 }, (p) => g.addScore(p), () => {});
  assert.equal(ts.cameo.active.char, 'alice');
  assert.equal(ts.cameo.active.textKey, 'cameo.alice.shrink');
  assert.equal(ts.cameo.queue.length, 1);
  assert.equal(ts.cameo.queue[0].char, 'caterpillar');
  assert.equal(ts.cameo.queue[0].textKey, 'cameo.alice.caterpillar');

  stepAliceCameo(ts, CAMEO_DURATION + 0.05);
  assert.equal(ts.cameo.active.char, 'caterpillar');
  stepAliceCameo(ts, CAMEO_DURATION + 0.05);
  assert.equal(ts.cameo.active, null);

  // Completing Card Guards triggers Queen (1865 book line)
  for (const id of CARD_GUARD_IDS) {
    g.world.dropTargets[id] = true;
    g.tableEntry.onEvent(g, { kind: 'dropTarget', id, bank: 'cardGuards' }, (p) => g.addScore(p), () => {});
  }
  assert.equal(ts.cameo.active.char, 'queen');
  assert.equal(ts.cameo.active.textKey, 'cameo.alice.roses');

  // Starting Rank 5 (Croquet) & Finale (The Trial) triggers Queen
  ts.cameo.active = null;
  ts.cameo.queue = [];
  g.missions.rankIndex = 3;
  g.missions.completedRanks = 4;
  g.missions.phase = 'readyStart';
  g.notifyMissionEvent({ kind: 'scoop', id: 'hatterScoop' });
  assert.equal(ts.cameo.active.char, 'queen');
  assert.equal(ts.cameo.active.textKey, 'cameo.alice.croquet');

  ts.cameo.active = null;
  ts.cameo.queue = [];
  g.missions.rankIndex = 4;
  g.missions.completedRanks = 5;
  g.missions.phase = 'readyStart';
  g.notifyMissionEvent({ kind: 'scoop', id: 'hatterScoop' });
  assert.equal(ts.cameo.active.char, 'queen');
  assert.equal(ts.cameo.active.textKey, 'cameo.alice.trial');

  // 3. Cheshire Cat fades in at the tree, then fades out via REAL stepped simulation leaving ONLY the grin!
  const gGrin = createGame('alice', 'classic', { seed: 882 });
  const bGrin = gGrin.world.balls[0];
  const fGrin = gGrin.world.geo.flippers;
  gGrin.world.plungerBall = null;
  gGrin.phase = 'playing';
  bGrin.gate = true;
  gGrin.world.flippers.left.a = fGrin.up;
  gGrin.world.flippers.left.up = true;
  bGrin.x = fGrin.pivots.left.x + 28;
  bGrin.y = fGrin.pivots.left.y - 45;
  bGrin.vx = 0;
  bGrin.vy = 0;
  // Advance real play until Cheshire Grin cycle naturally begins
  let grinStarted = false;
  for (let i = 0; i < Math.round(7.0 / STEP); i++) {
    stepFixed(gGrin, { left: true });
    if (gGrin.tableState.cheshireTimer > 0) {
      grinStarted = true;
      break;
    }
  }
  assert.equal(grinStarted, true, 'Cheshire Grin window must start naturally during real play');
  assert.ok(getCheshireCatTreeAlpha(gGrin.tableState, false) < 0.1, 'Cat starts faded out at window start');

  // Step 1.0 s into window -> both cat and grin fully visible
  runSteps(gGrin, Math.round(1.0 / STEP), { left: true });
  assert.equal(getCheshireCatTreeAlpha(gGrin.tableState, false), 1, 'Cat must be fully visible at ~1.0 s');
  assert.ok(gGrin.tableState.cheshireAlpha > 0.9, 'Grin alpha must be full at ~1.0 s');

  // Step another 1.1 s (elapsed ~2.1 s) -> cat fading out while grin stays full
  runSteps(gGrin, Math.round(1.1 / STEP), { left: true });
  const midFade = getCheshireCatTreeAlpha(gGrin.tableState, false);
  assert.ok(midFade > 0 && midFade < 1, `Expected partial cat fade at ~2.1 s, got ${midFade}`);
  assert.ok(gGrin.tableState.cheshireAlpha > 0.9, 'Grin must stay full while cat fades');

  // Step another 0.9 s (elapsed ~3.0 s) -> cat completely gone, REAL stepped cheshireAlpha & timer still show grin!
  runSteps(gGrin, Math.round(0.9 / STEP), { left: true });
  assert.equal(getCheshireCatTreeAlpha(gGrin.tableState, false), 0, 'Cheshire Cat must vanish early leaving only the grin');
  assert.ok(
    gGrin.tableState.cheshireTimer > 0.5 && gGrin.tableState.cheshireAlpha > 0.9,
    `Real stepped Cheshire Grin must remain visible after cat fades out (timer=${gGrin.tableState.cheshireTimer}, alpha=${gGrin.tableState.cheshireAlpha})`,
  );
  const fakeCheshireImg = { src: 'img/alice/sprite-cheshire.webp', naturalWidth: 320, naturalHeight: 267 };
  const fakeGrinImg = { src: 'img/alice/sprite-grin.webp', naturalWidth: 320, naturalHeight: 201 };
  const fakeCatImg = { src: 'img/alice/sprite-caterpillar.webp', naturalWidth: 224, naturalHeight: 320 };
  const fakeTableSprites = {
    cheshire: { ready: true, img: fakeCheshireImg },
    grin: { ready: true, img: fakeGrinImg },
    caterpillar: { ready: true, img: fakeCatImg },
  };
  const recGrinOnly = { texts: [], ellipses: [], ops: [] };
  drawAliceDynamic(makeMockCtx(recGrinOnly), gGrin, 0.016, 1.0, false, { warm: {} }, {}, fakeTableSprites);
  assert.equal(
    recGrinOnly.ops.some((o) => o.op === 'drawImage' && o.img === fakeCheshireImg),
    false,
    'Cheshire Cat tree sprite must NOT draw once cat has vanished',
  );
  assert.ok(
    recGrinOnly.ops.some((o) => o.op === 'drawImage' && o.img === fakeGrinImg),
    'Cheshire Grin sprite must still draw after cat vanishes',
  );

  // Step past end of window (~1.2 s more) -> grin fades out completely too
  runSteps(gGrin, Math.round(1.2 / STEP), { left: true });
  assert.equal(gGrin.tableState.cheshireTimer, 0, 'Cheshire window must conclude after CHESHIRE_DURATION');
  assert.equal(gGrin.tableState.cheshireAlpha, 0, 'Cheshire Grin alpha must return to 0 after window ends');

  // Under reduced motion, snaps cleanly 1 -> 0 without partial fade values
  ts.cheshireTimer = CHESHIRE_DURATION - 0.3;
  assert.equal(getCheshireCatTreeAlpha(ts, true), 1);
  ts.cheshireTimer = CHESHIRE_DURATION - 2.5;
  assert.equal(getCheshireCatTreeAlpha(ts, true), 0);

  // 4. Playfield art renders Caterpillar sprite + Cheshire tree sprite + grin sprite + apron cameo (hiding at gameover)
  const rec = { texts: [], ellipses: [], ops: [] };
  const ctx = makeMockCtx(rec);
  const sprites = { warm: {} };
  drawAliceRampsOverlay(ctx, g.tableDef);
  ts.cheshireTimer = CHESHIRE_DURATION - 1.0;
  ts.cheshireAlpha = 1;
  drawAliceDynamic(ctx, g, 0.016, 1.0, false, sprites, {}, fakeTableSprites);
  assert.ok(
    rec.ops.some((o) => o.op === 'drawImage' && o.img === fakeCheshireImg),
    'Cheshire Cat sprite must draw at upper-left tree',
  );
  assert.ok(
    rec.ops.some((o) => o.op === 'drawImage' && o.img === fakeCatImg),
    'Caterpillar sprite must draw on the mushroom crest',
  );

  // Apron cameo stays below flippers (>= 910) and hides completely at gameover
  const recPlay = { texts: [], ellipses: [], ops: [] };
  ts.cameo.active.age = 1.0;
  drawAliceCameo(makeMockCtx(recPlay), g, 'en', false, {}, t);
  assert.ok(recPlay.texts.length >= 1);
  for (const el of recPlay.ellipses) {
    assert.ok(el.cy - el.ry >= 910, `Alice cameo portrait top (${el.cy - el.ry}) must stay below flippers`);
  }
  const recOver = { texts: [], ellipses: [], ops: [] };
  g.phase = 'gameover';
  drawAliceCameo(makeMockCtx(recOver), g, 'en', false, {}, t);
  assert.equal(recOver.texts.length, 0, 'Alice cameo must hide at gameover');

  // Eighty cameo also hides at gameover (shared fix from R8a review!)
  const g80 = createGame('eighty', 'classic', { seed: 881 });
  g80.phase = 'gameover';
  const rec80Over = { texts: [], ellipses: [], ops: [] };
  drawEightyCameo(makeMockCtx(rec80Over), g80, 'en', false, {}, t);
  assert.equal(rec80Over.texts.length, 0, 'Eighty Days cameo must hide at gameover');

  // 5. All cameo.alice.* keys exist in en & nl with zero violent Queen lines and zero film references (1865 book-true!)
  const aliceCameoKeys = Object.keys(STRINGS.en).filter((k) => k.startsWith('cameo.alice.'));
  assert.ok(aliceCameoKeys.length >= 12);
  const forbidden = /off with|kop eraf|onthoofd|doorknob|unbirthday|tulgey|disney|painting my roses|let the game begin|move down|follow the white rabbit|wie verft mijn rozen|laat het spel beginnen|schuif op|volg het witte konijn/i;
  for (const key of [...aliceCameoKeys, 'story.alice', 'label.moveDown']) {
    assert.ok(STRINGS.en[key] && STRINGS.nl[key], `Missing en/nl Alice key: ${key}`);
    assert.equal(forbidden.test(STRINGS.en[key]), false, `Forbidden phrase in en[${key}]: ${STRINGS.en[key]}`);
    assert.equal(forbidden.test(STRINGS.nl[key]), false, `Forbidden phrase in nl[${key}]: ${STRINGS.nl[key]}`);
  }
  assert.ok(STRINGS.en['cameo.alice.start'].includes('Curiouser and curiouser!'));
  assert.ok(STRINGS.en['cameo.alice.rabbit'].includes('Oh dear! Oh dear! I shall be too late!'));
  assert.ok(STRINGS.en['cameo.alice.caterpillar'].includes('Who are YOU?'));
  assert.ok(STRINGS.en['cameo.alice.cheshire'].includes("We're all mad here."));
  assert.ok(STRINGS.en['cameo.alice.teaparty'].includes("Let's all move one place on."));
  assert.ok(STRINGS.en['cameo.alice.croquet'].includes('Get to your places!'));
  assert.ok(STRINGS.en['cameo.alice.trial'].includes('Sentence first'));

  // Goal texts mention Cheshire Branch / Tea-Party Spinner where ranks accept them (both en & nl, <= 36 chars)
  assert.ok(/branch/i.test(STRINGS.en['mission.alice.r1.goal']) && /tak/i.test(STRINGS.nl['mission.alice.r1.goal']));
  assert.ok(/branch/i.test(STRINGS.en['mission.alice.r3.goal']) && /spinner/i.test(STRINGS.en['mission.alice.r3.goal']));
  assert.ok(/tak/i.test(STRINGS.nl['mission.alice.r3.goal']) && /spinner/i.test(STRINGS.nl['mission.alice.r3.goal']));
  assert.ok(/branch/i.test(STRINGS.en['mission.alice.r5.goal']) && /spinner/i.test(STRINGS.en['mission.alice.r5.goal']));
  assert.ok(/tak/i.test(STRINGS.nl['mission.alice.r5.goal']) && /spinner/i.test(STRINGS.nl['mission.alice.r5.goal']));
  assert.ok(/branch/i.test(STRINGS.en['mission.alice.finale.goal']) && /tak/i.test(STRINGS.nl['mission.alice.finale.goal']));

  // Dedup check
  ts.cameo.active = null;
  ts.cameo.queue = [];
  enqueueAliceCameo(ts, { char: 'alice', textKey: 'cameo.alice.start' });
  enqueueAliceCameo(ts, { char: 'alice', textKey: 'cameo.alice.start' });
  assert.equal(ts.cameo.queue.length, 0);
});

test('R8b #5: Alice 6 story backgrounds, shrink/grow 1.12x/0.92x scale, offscreen cache, decoded image cap, onerror fallback, cameo-before-balls order, SW precache & R8a review fixes', () => {
  // 1. Stage mapping: rank 1..5 -> 0..4, finale -> 5
  const g = createGame('alice', 'classic', { seed: 890 });
  for (let r = 0; r < 5; r++) {
    g.missions.phase = 'active';
    g.missions.rankIndex = r;
    assert.equal(getAliceBackgroundStage(g.missions), r, `Rank ${r + 1} must map to stage ${r}`);
  }
  g.missions.phase = 'finale';
  assert.equal(getAliceBackgroundStage(g.missions), 5, 'Finale (The Trial) must map to stage 5');

  // 2. Shrink/grow scale targets
  g.tableState.sizeMode = 'normal';
  assert.equal(getAliceTargetBgScale(g.tableState), ALICE_BG_SCALE_NORMAL);
  g.tableState.sizeMode = 'shrunk';
  assert.equal(getAliceTargetBgScale(g.tableState), ALICE_BG_SCALE_SHRUNK);
  g.tableState.sizeMode = 'grown';
  assert.equal(getAliceTargetBgScale(g.tableState), ALICE_BG_SCALE_GROWN);

  // 3. Renderer offscreen stage cache, scale easing, reducedMotion instant snap, LRU decoded image release, onerror fallback & cameo-before-balls order!
  const origDoc = globalThis.document;
  const origImg = globalThis.Image;
  const createdImages = [];
  const mainOps = [];
  const offscreenOps = [];
  let bgAlice4Errors = 0;

  class FakeCanvas {
    constructor(isMain = false) {
      this.width = 390;
      this.height = 844;
      this.style = {};
      this._isMain = isMain;
      this._ctx = makeMockCtx(isMain ? { texts: [], ellipses: [], ops: mainOps } : { texts: [], ellipses: [], ops: offscreenOps });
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
        if (val.includes('bg-alice-4')) {
          // Simulate load failure on stage 4 to verify onerror fallback!
          bgAlice4Errors++;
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

    // Steady Rank 1 frames: bake ONCE into offscreen canvas, then blit from cache with ZERO live redraws!
    g.missions.phase = 'active';
    g.missions.rankIndex = 0;
    g.tableState.sizeMode = 'normal';
    g.tableState.cameo.active.age = 0.8;
    g.phase = 'playing';
    g.world.balls[0].x = 254;
    g.world.balls[0].y = 950; // ball right in drain gap where cameo ribbon is!

    mainOps.length = 0;
    renderer.render(g, 0.016, 'en');
    // Verify cameo text was drawn BEFORE the ball sprite drawImage (so ball is NEVER covered by cameo!)
    const cameoTextIdx = mainOps.findIndex((o) => o.op === 'fillText' && o.txt.includes('Alice'));
    const ballDrawIdx = mainOps.findIndex(
      (o) => o.op === 'drawImage' && Math.abs((o.x + o.w * 0.5) - 254) < 5 && Math.abs((o.y + o.h * 0.5) - 950) < 5,
    );
    assert.ok(cameoTextIdx >= 0 && ballDrawIdx > cameoTextIdx, `Cameo (${cameoTextIdx}) must draw BEFORE live ball (${ballDrawIdx})`);

    for (let i = 0; i < 10; i++) renderer.render(g, 0.016, 'en');
    const stSteady = renderer.getStageBgStats();
    assert.equal(stSteady.bakes, 1, `Steady stage must bake offscreen cache once, got ${stSteady.bakes}`);
    assert.equal(stSteady.liveComposites, 0, 'Steady stage must do 0 live full-image redraws');
    assert.equal(stSteady.cachedBlits, 11, 'All 11 steady frames must blit cached offscreen canvas');

    // Cross-fade to Rank 2 (Hall of Doors): composites live during fade, then bakes once settled
    g.missions.rankIndex = 1;
    renderer.render(g, 0.2, 'en'); // initiates cross-fade at fade=0
    assert.ok(renderer.getStageBgStats().liveComposites >= 1, 'Active cross-fade must composite live');
    renderer.render(g, 0.9, 'en'); // completes 0.85 s fade -> bakes settled stage
    const stAfterFade = renderer.getStageBgStats();
    assert.equal(stAfterFade.bakes, 2);

    // Shrink ball -> background scale eases smoothly over ~0.4 s toward 1.12x
    g.tableState.sizeMode = 'shrunk';
    renderer.render(g, 0.016, 'en'); // initiates scale ease at scaleT=0
    renderer.render(g, 0.2, 'en'); // halfway through 0.4 s ease
    const midScale = renderer.getStageBgStats().stageScale;
    assert.ok(midScale > 1.01 && midScale < ALICE_BG_SCALE_SHRUNK, `Expected eased scale between 1.0 and 1.12, got ${midScale}`);
    renderer.render(g, 0.25, 'en');
    assert.ok(Math.abs(renderer.getStageBgStats().stageScale - ALICE_BG_SCALE_SHRUNK) < 1e-4);

    // Grow ball under reducedMotion -> snaps immediately to 0.92x with zero live-easing frames
    renderer.setReducedMotion(true);
    const liveBeforeRM = renderer.getStageBgStats().liveComposites;
    g.tableState.sizeMode = 'grown';
    renderer.render(g, 0.016, 'en');
    assert.ok(Math.abs(renderer.getStageBgStats().stageScale - ALICE_BG_SCALE_GROWN) < 1e-4, 'Reduced motion must snap scale instantly');
    assert.equal(renderer.getStageBgStats().liveComposites, liveBeforeRM, 'Reduced motion must not animate live frames');

    // Cycle through all 6 stages (including stage 3 which triggers simulated onerror!) -> decoded count stays <= STAGE_IMG_MAX_DECODED
    for (let r = 0; r < 5; r++) {
      g.missions.phase = 'active';
      g.missions.rankIndex = r;
      if (r === 3) offscreenOps.length = 0;
      renderer.render(g, 0.016, 'en');
      if (r === 3) {
        assert.ok(bgAlice4Errors >= 1, 'Stage 3 (bg-alice-4) must trigger simulated onerror');
        const stage3Imgs = offscreenOps
          .filter((o) => o.op === 'drawImage' && o.img && typeof o.img.src === 'string')
          .map((o) => o.img.src);
        assert.ok(
          stage3Imgs.includes('img/field-alice.webp'),
          `Stage 3 onerror must fall back to img/field-alice.webp, drew: ${JSON.stringify(stage3Imgs)}`,
        );
        assert.equal(
          stage3Imgs.some((s) => s.includes('bg-alice-4')),
          false,
          'Failed bg-alice-4 image must never be drawn',
        );
      }
      assert.ok(
        renderer.getStageBgStats().decodedCount <= STAGE_IMG_MAX_DECODED,
        `Decoded stage images (${renderer.getStageBgStats().decodedCount}) must stay <= ${STAGE_IMG_MAX_DECODED}`,
      );
    }
    g.missions.phase = 'finale';
    renderer.render(g, 0.016, 'en');
    assert.ok(renderer.getStageBgStats().decodedCount <= STAGE_IMG_MAX_DECODED);
    assert.ok(createdImages.some((im) => im.src === ''), 'Evicted stage images must release src=""');

    // Gameover hides cameo in renderer
    g.phase = 'gameover';
    mainOps.length = 0;
    renderer.render(g, 0.016, 'en');
    assert.equal(
      mainOps.some((o) => o.op === 'fillText' && o.txt.includes('Alice')),
      false,
      'Renderer must not draw cameo caption at gameover',
    );
  } finally {
    globalThis.document = origDoc;
    globalThis.Image = origImg;
  }

  // 4. All 11 Alice art files exist on disk and are precached in web/sw.js with bumped CACHE_NAME
  const swSrc = fs.readFileSync(new URL('../../web/sw.js', import.meta.url), 'utf8');
  const cacheMatch = swSrc.match(/CACHE_NAME\s*=\s*'([^']+)'/);
  assert.ok(
    cacheMatch && cacheMatch[1] !== 'pinball-ww-v19c' && cacheMatch[1] !== 'pinball-ww-v19a' && cacheMatch[1] !== 'pinball-ww-v18o',
    `web/sw.js CACHE_NAME must be bumped past v19c, got ${cacheMatch && cacheMatch[1]}`,
  );
  const allAliceAssets = [...ALICE_STAGE_BGS, ...Object.values(ALICE_CHAR_PORTRAITS)];
  assert.equal(allAliceAssets.length, 11);
  for (const rel of allAliceAssets) {
    const abs = new URL(`../../web/${rel}`, import.meta.url);
    assert.equal(fs.existsSync(abs), true, `Expected art file on disk: web/${rel}`);
    assert.ok(swSrc.includes(`./${rel}`), `Expected ./${rel} in web/sw.js precache list`);
  }

  // 5. Verify R8a review comment & import cleanups
  const eightySrc = fs.readFileSync(new URL('../../web/js/tables/eighty.js', import.meta.url), 'utf8');
  assert.equal(/10 s for date line/i.test(eightySrc), false, 'Stale 10 s comment in eighty.js must be fixed to 6 s');
  const eightyDrawSrc = fs.readFileSync(new URL('../../web/js/tables/eighty-draw.js', import.meta.url), 'utf8');
  assert.equal(/\bJOURNEY_STOPS\b/.test(eightyDrawSrc), false, 'Unused JOURNEY_STOPS import must be removed from eighty-draw.js');

  // 6. drawAliceStageBackdrop executes cleanly with null and loaded images
  const ctx = makeMockCtx();
  drawAliceStageBackdrop(ctx, g.tableDef, null, null, 0.5, 1.12);
  drawAliceStageBackdrop(ctx, g.tableDef, { naturalWidth: 756, naturalHeight: 1344 }, { naturalWidth: 756, naturalHeight: 1344 }, 0.5, 0.92);
});
