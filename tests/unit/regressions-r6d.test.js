import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { STEP, R, XC, FLIP_R1, flipperLine } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { CENTRE_POST } from '../../web/js/tables/moby.js';
import { DETOUR_IDS } from '../../web/js/tables/eighty.js';
import { createMissionState, handleMissionEvent } from '../../web/js/missions.js';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

test('R6d #1: Moby wind spinner counts only UPWARD passes for wind pips, score, and Rank 3 mission', () => {
  const g = createGame('moby', 'classic', { seed: 641 });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;

  // Put Moby onto Rank 3 ("The Gam": 2 gam orbits or Try-the-Wind spins)
  g.missions.phase = 'active';
  g.missions.rankIndex = 2;
  g.missions.progress = 0;
  g.missions.target = 2;

  const sp = g.world.geo.spinners.find((s) => s.id === 'windSpinner');
  assert.ok(sp, 'Expected windSpinner on Moby');
  const midX = (sp.x0 + sp.x1) * 0.5;
  const jp0 = g.tableState.doubloonJackpot;
  const score0 = g.score;

  // 1. Pass UPWARD through the wind spinner (vy < 0 -> dir === -1)
  b.x = midX;
  b.y = sp.y + 18;
  b.vx = 0;
  b.vy = -480;
  const upEvents = runSteps(g, 20);
  const upSpin = upEvents.find((e) => e.kind === 'spinner' && e.id === 'windSpinner');
  assert.ok(upSpin && upSpin.dir === -1, 'Upward crossing must emit spinner event with dir=-1');
  assert.equal(g.tableState.windPips, 1, 'Upward pass must increment windPips to 1');
  assert.equal(g.tableState.windSpins, 1, 'Upward pass must increment windSpins to 1');
  assert.ok(g.tableState.doubloonJackpot > jp0, 'Upward pass must grow Doubloon Jackpot');
  assert.ok(g.score > score0, 'Upward pass must award spinner points');
  assert.equal(g.missions.progress, 1, 'Upward pass must advance Rank 3 mission progress to 1/2');
  assert.equal(g.missions.phase, 'active', 'Single upward pass must leave Rank 3 active');

  // 2. Let cooldown clear (> 0.16 s), then fall BACK DOWN through the wind spinner (vy > 0 -> dir === 1)
  b.x = midX;
  b.y = sp.y - 60;
  b.vx = 0;
  b.vy = 0;
  runSteps(g, Math.round(0.22 / STEP));

  const jpAfterUp = g.tableState.doubloonJackpot;
  const scoreAfterUp = g.score;
  b.x = midX;
  b.y = sp.y - 18;
  b.vx = 0;
  b.vy = 480;
  const downEvents = runSteps(g, 20);
  const downSpin = downEvents.find((e) => e.kind === 'spinner' && e.id === 'windSpinner');
  assert.ok(downSpin && downSpin.dir === 1, 'Downward crossing must emit spinner event with dir=1');
  assert.equal(downSpin.rejected, true, 'Downward windSpinner pass must be marked rejected');
  assert.equal(g.tableState.windPips, 1, 'Downward pass must NOT increment windPips again');
  assert.equal(g.tableState.windSpins, 1, 'Downward pass must NOT increment windSpins again');
  assert.equal(g.tableState.doubloonJackpot, jpAfterUp, 'Downward pass must NOT grow Doubloon Jackpot');
  assert.equal(g.score, scoreAfterUp, 'Downward pass must NOT award points again');
  assert.equal(g.missions.progress, 1, 'Downward pass must NOT advance Rank 3 mission progress');
  assert.equal(g.missions.phase, 'active', 'Ball falling back through spinner must NOT finish Rank 3');

  // 3. Direct mission state machine must also reject downward windSpinner events (dir: 1) and accept upward (dir: -1)
  const ms = createMissionState('moby', 'classic');
  ms.rankIndex = 2;
  ms.target = 2;
  assert.equal(
    handleMissionEvent(ms, { kind: 'spinner', id: 'windSpinner', dir: 1 }),
    null,
    'Mission matcher must ignore downward windSpinner pass (dir=1)',
  );
  assert.equal(ms.progress, 0);
  assert.equal(
    handleMissionEvent(ms, { kind: 'spinner', id: 'windSpinner', dir: -1 }).type,
    'missionProgress',
    'Mission matcher must accept upward windSpinner pass (dir=-1)',
  );
  assert.equal(
    handleMissionEvent(ms, { kind: 'spinner', id: 'windSpinner', dir: 1 }),
    null,
    'Second downward pass must still be ignored',
  );
  assert.equal(
    handleMissionEvent(ms, { kind: 'spinner', id: 'windSpinner', dir: -1 }).type,
    'missionComplete',
    'Second upward pass must complete Rank 3',
  );
});

test('R6d #2: Moby finale centre post keeps >= 30 u no-wedge room, saves dead-centre drops when flipped, and documents the flipper-geometry trade-off', () => {
  const g0 = createGame('moby', 'classic', { seed: 642 });
  const fSpec = g0.world.geo.flippers;
  const restTip = flipperLine('left', fSpec.rest, fSpec).q;
  const clearance = Math.hypot(CENTRE_POST.x - restTip.x, CENTRE_POST.y - restTip.y) - CENTRE_POST.r - FLIP_R1;
  assert.ok(
    clearance >= 30,
    `Moby finale centre post must leave >= 30 u room to lowered flipper tips (no wedge), got ${clearance.toFixed(1)} u`,
  );

  // Confirm mathematically that moving post up to y=930, r=4.5 cannot hold with the current flipper geometry (< 28 u ball width!)
  const hypoClear = Math.hypot(XC - restTip.x, 930 - restTip.y) - 4.5 - FLIP_R1;
  assert.ok(
    hypoClear < 2 * R,
    `Expected y=930 r=4.5 to violate ball-width clearance (< ${2 * R} u) with current Moby flippers, got ${hypoClear.toFixed(1)} u`,
  );

  // Verify dead-centre drop between flippers is saved by rebounding onto a flipper when finale post is UP, vs drains when DOWN
  const runCentreDrop = (postUp) => {
    const g = createGame('moby', 'classic', { seed: 642 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    if (postUp) {
      g.missions.phase = 'finale';
      g.ballSaverLeft = 10;
      g.tableState.multiballSaverLeft = 10;
      g.world.hiddenCircles[CENTRE_POST.id] = false;
    } else {
      g.ballSaverLeft = 0;
      g.world.hiddenCircles[CENTRE_POST.id] = true;
    }
    b.x = XC;
    b.y = 820;
    b.vx = 0;
    b.vy = 350;
    let drained = false;
    let savedBackToPlayfield = false;
    for (let i = 0; i < Math.round(2.0 / STEP); i++) {
      const inp = {};
      if (b.onFlipper && b.y < restTip.y + 2) {
        if (b.x < XC) inp.left = true;
        else inp.right = true;
      }
      g.frameEvents = [];
      const ev = stepFixed(g, inp);
      if (ev.some((e) => e.kind === 'drain' || e.kind === 'ballSaved')) {
        drained = true;
        break;
      }
      if (b.y < 760) {
        savedBackToPlayfield = true;
        break;
      }
    }
    return { drained, savedBackToPlayfield };
  };

  assert.equal(runCentreDrop(false).drained, true, 'With centre post lowered, dead-centre drop must drain');
  const upRes = runCentreDrop(true);
  assert.equal(upRes.drained, false, 'With finale centre post up, dead-centre drop must not drain');
  assert.equal(upRes.savedBackToPlayfield, true, 'With finale centre post up, rebound onto flipper must save ball back into play');

  // Verify the code comment documents the no-wedge / current-flipper-geometry constraint
  const mobySrc = fs.readFileSync(new URL('../../web/js/tables/moby.js', import.meta.url), 'utf8');
  const postIdx = mobySrc.indexOf('export const CENTRE_POST');
  assert.ok(postIdx > 0);
  const commentBlock = mobySrc.slice(Math.max(0, postIdx - 700), postIdx);
  assert.ok(
    /no-wedge/i.test(commentBlock) && /30\s*u/.test(commentBlock) && /947/.test(commentBlock),
    'CENTRE_POST comment in moby.js must document the >= 30 u no-wedge geometric constraint with current flipper tips',
  );
});

test('R6d #3: 80 Days finale shortcut applied mid-Rank-5 shows label.wagerShortcut and emits missionProgress', () => {
  const finishVoyage = (g, emitLabel) => {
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
    g.frameEvents = [];
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, emitLabel); // 8 London arrival
  };

  // Case A: Mid-Rank-5 with progress=0 (< target - 1 = 2) applies shortcut immediately with label + missionProgress
  {
    const g = createGame('eighty', 'classic', { seed: 643 });
    g.missions.phase = 'active';
    g.missions.rankIndex = 4;
    g.missions.progress = 0;
    g.missions.target = 3;
    g.missions.hintTimer = 15;
    g.missions.hintActive = true;

    const labels = [];
    const emitLabel = (key, points, x, y, important = false) => {
      labels.push({ key, points, x, y, important });
      g.frameEvents.push({ kind: 'label', key, points, x, y, important });
    };

    finishVoyage(g, emitLabel);

    assert.equal(g.missions.progress, 1, 'Mid-Rank-5 wager win must advance Rank 5 progress by 1');
    assert.equal(g.missions.phase, 'active', 'Mid-Rank-5 shortcut must keep Rank 5 active');
    assert.equal(g.tableState.finaleShortcutLit, false, 'Immediate mid-Rank-5 shortcut must not stay armed');
    assert.equal(g.missions.hintActive, false, 'Mid-Rank-5 shortcut should reset mission hint state');

    const shortcutLabel = labels.find((l) => l.key === 'label.wagerShortcut');
    assert.ok(shortcutLabel, 'Mid-Rank-5 shortcut must emit label.wagerShortcut');
    assert.equal(shortcutLabel.important, true, 'label.wagerShortcut must be marked important');

    const progEv = g.frameEvents.find((e) => e.kind === 'missionProgress');
    assert.ok(progEv, 'Mid-Rank-5 shortcut must emit a missionProgress frameEvent');
    assert.equal(progEv.rank, 5);
    assert.equal(progEv.progress, 1);
    assert.equal(progEv.target, 3);
  }

  // Case B: Mid-Rank-5 at progress=2 (only 1 shot left) must NOT complete Rank 5; arms finaleShortcutLit instead
  {
    const g = createGame('eighty', 'classic', { seed: 644 });
    g.missions.phase = 'active';
    g.missions.rankIndex = 4;
    g.missions.progress = 2;
    g.missions.target = 3;

    const labels = [];
    finishVoyage(g, (key, points, x, y, important = false) => labels.push({ key, points, x, y, important }));

    assert.equal(g.missions.progress, 2, 'Shortcut must never auto-complete Rank 5');
    assert.equal(g.missions.phase, 'active');
    assert.equal(g.tableState.finaleShortcutLit, true, 'Unused shortcut must arm for the next Rank 5');
    assert.equal(labels.some((l) => l.key === 'label.wagerShortcut'), false);
    assert.equal(g.frameEvents.some((e) => e.kind === 'missionProgress'), false);
  }
});

test('R6d #4: stale comments fixed in eighty.js and moby-draw.js', () => {
  const eightySrc = fs.readFileSync(new URL('../../web/js/tables/eighty.js', import.meta.url), 'utf8');
  assert.equal(/all 9 stamps|9 city stamps/i.test(eightySrc), false, 'eighty.js must not contain stale "9 stamps" comments');

  const mobyDrawSrc = fs.readFileSync(new URL('../../web/js/tables/moby-draw.js', import.meta.url), 'utf8');
  assert.equal(/right-centre lane|2 Fair Wind/i.test(mobyDrawSrc), false, 'moby-draw.js must not contain stale right-centre / 2 Fair Wind spinner comment');
  assert.ok(/left-centre lane \+ 3 Fair Wind/.test(mobyDrawSrc), 'moby-draw.js spinner comment must state left-centre lane + 3 Fair Wind pips');
});
