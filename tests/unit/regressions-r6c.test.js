import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { STEP, R, FLIP_R1, flipperLine } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { createMissionState, handleMissionEvent } from '../../web/js/missions.js';
import { CENTRE_POST } from '../../web/js/tables/moby.js';
import { DETOUR_IDS } from '../../web/js/tables/eighty.js';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

test('R6c 1a: Moby wind spinner counts only upward passes for missions and pips (falling back through does not count again)', () => {
  // Real physics: shoot ball upward through windSpinner so it crests slightly above y=540 and falls back down through y=540
  const g = createGame('moby', 'classic', { seed: 61 });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  // Start Rank 3 ("The Gam", target 2) active
  g.missions.phase = 'active';
  g.missions.rankIndex = 2;
  g.missions.progress = 0;
  g.missions.target = 2;
  g.missions.comboTimer = null;

  const sp = g.world.geo.spinners[0];
  assert.equal(sp.id, 'windSpinner');
  b.x = (sp.x0 + sp.x1) * 0.5;
  b.y = sp.y + 18;
  b.vx = 0;
  b.vy = -340; // rises ~44 u above sp.y, then falls back down through sp.y

  let wentAbove = false;
  let fellBackBelow = false;
  for (let i = 0; i < Math.round(1.2 / STEP); i++) {
    g.frameEvents = [];
    stepFixed(g, {});
    if (b.y < sp.y - 12) wentAbove = true;
    if (wentAbove && b.y > sp.y + 18) {
      fellBackBelow = true;
      break;
    }
  }
  assert.equal(wentAbove, true, 'Ball should pass upward through windSpinner');
  assert.equal(fellBackBelow, true, 'Ball should fall back downward through windSpinner');
  assert.equal(g.tableState.windSpins, 1, 'Up-and-back pass must count as only 1 wind spin');
  assert.equal(g.tableState.windPips, 1, 'Up-and-back pass must award only 1 Fair Wind pip');
  assert.equal(g.missions.phase, 'active', 'Single up-and-back pass must NOT complete Rank 3 (The Gam)');
  assert.equal(g.missions.progress, 1, 'Single up-and-back pass must advance Rank 3 by only 1');

  // Direct downward event (dir: 1) must be ignored by both Moby handler and mission matcher
  const pipsBefore = g.tableState.windPips;
  const spinsBefore = g.tableState.windSpins;
  g.tableEntry.onEvent(
    g,
    { kind: 'spinner', id: 'windSpinner', dir: 1, speed: 500, x: 192, y: 540 },
    (p) => g.addScore(p),
    () => {},
  );
  assert.equal(g.tableState.windPips, pipsBefore, 'Downward spinner event (dir: 1) must not add a pip');
  assert.equal(g.tableState.windSpins, spinsBefore, 'Downward spinner event (dir: 1) must not increment windSpins');

  const ms = createMissionState('moby', 'classic');
  ms.rankIndex = 2;
  ms.target = 2;
  assert.equal(
    handleMissionEvent(ms, { kind: 'spinner', id: 'windSpinner', dir: 1 }),
    null,
    'Downward windSpinner event (dir: 1) must not advance Rank 3 mission',
  );
  assert.equal(
    handleMissionEvent(ms, { kind: 'spinner', id: 'windSpinner', dir: -1 }).type,
    'missionProgress',
    'Upward windSpinner event (dir: -1) must advance Rank 3 mission',
  );
});

test('R6c 1b: Moby finale centre post moved up (r=4.5, >= 30 u tip clearance) and actually saves centre drains', () => {
  const g0 = createGame('moby', 'classic', { seed: 62 });
  const mPost = g0.world.geo.circles.find((c) => c.id === 'centre-post');
  const mTip = flipperLine('left', g0.world.geo.flippers.rest, g0.world.geo.flippers).q;
  const clear = Math.hypot(mPost.x - mTip.x, mPost.y - mTip.y) - mPost.r - FLIP_R1;
  assert.equal(CENTRE_POST.r, 4.5, `Moby finale post radius must be 4.5, got ${CENTRE_POST.r}`);
  assert.ok(CENTRE_POST.y < 950, `Moby finale post must be moved up above y=950, got ${CENTRE_POST.y}`);
  assert.ok(clear >= 30, `Moby finale post must keep >= 30 u room to lowered flipper tip, got ${clear.toFixed(1)} u`);

  // Across a 12 u centre-drain swath (x = 248..260), the raised post must rebound ALL balls cleanly back above the flipper tips
  let reboundsAboveTips = 0;
  for (let x = 248; x <= 260; x += 2) {
    const g = createGame('moby', 'classic', { seed: 63 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    g.missions.phase = 'finale';
    g.missions.timer = 40;
    g.ballSaverLeft = 10;
    b.gate = true;
    b.x = x;
    b.y = 850;
    b.vx = 0;
    b.vy = 320;
    runSteps(g, 1);
    assert.equal(g.tableState.centrePostUp, true, 'Finale centre post should be raised');
    let hit = false;
    let minY = 999;
    for (let i = 0; i < 240; i++) {
      g.frameEvents = [];
      stepFixed(g, {});
      if (!hit && b.y > 900 && b.vy < 0) hit = true;
      if (hit && b.y < minY) minY = b.y;
    }
    if (hit && minY < mTip.y - 10) reboundsAboveTips++;
  }
  assert.equal(
    reboundsAboveTips,
    7,
    `Raised Moby finale post must rebound all 7/7 centre-drain paths cleanly above flipper tips, got ${reboundsAboveTips}/7`,
  );
});

test('R6c 1c: 80 Days finale shortcut applied mid-rank-5 emits label.wagerShortcut and missionProgress', () => {
  const g = createGame('eighty', 'classic', { seed: 64 });
  g.phase = 'playing';
  // Put player mid-Rank-5 (0/3 shots completed)
  g.missions.phase = 'active';
  g.missions.rankIndex = 4;
  g.missions.progress = 0;
  g.missions.target = 3;

  const labels = [];
  const addScore = (p) => g.addScore(p);
  const emitLabel = (key, points, x, y, important) => {
    labels.push({ key, points, x, y, important });
    g.frameEvents.push({ kind: 'label', key, points, x, y, important: !!important });
  };

  g.frameEvents = [];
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
  g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, emitLabel); // 8 London (wins wager!)

  assert.equal(g.missions.progress, 1, 'Mid-rank-5 wager win must advance Rank 5 progress by 1');
  assert.equal(g.tableState.finaleShortcutLit, false, 'Mid-rank-5 wager shortcut must be consumed immediately');
  assert.ok(
    labels.some((l) => l.key === 'label.wagerShortcut'),
    'Mid-rank-5 wager shortcut must show label.wagerShortcut',
  );
  assert.ok(
    g.frameEvents.some(
      (e) => e.kind === 'missionProgress' && e.rank === 5 && e.progress === 1 && e.target === 3,
    ),
    'Mid-rank-5 wager shortcut must emit missionProgress event',
  );
});

test('R6c 1d: stale comments fixed in eighty.js and moby-draw.js', () => {
  const eightySrc = fs.readFileSync(new URL('../../web/js/tables/eighty.js', import.meta.url), 'utf8');
  const mobyDrawSrc = fs.readFileSync(new URL('../../web/js/tables/moby-draw.js', import.meta.url), 'utf8');
  assert.equal(eightySrc.includes('9 stamps'), false, 'eighty.js must not contain stale "9 stamps" comment');
  assert.equal(eightySrc.includes('9 city stamps'), false, 'eighty.js must not contain stale "9 city stamps" comment');
  assert.equal(
    mobyDrawSrc.includes('right-centre lane + 2 Fair Wind'),
    false,
    'moby-draw.js must not contain stale right-centre / 2 pips spinner comment',
  );
});
