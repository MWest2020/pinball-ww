import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { STEP, DRAIN_Y, mirrorX } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import * as gameMod from '../../web/js/game.js';
import {
  TABLE_MISSIONS,
  getMissionHudInfo,
  formatMissionBadge,
} from '../../web/js/missions.js';
import {
  LITTLE_DOOR,
  R_SHRUNK,
  R_NORMAL,
  R_GROWN,
  WHITE_RABBIT_IDS,
} from '../../web/js/tables/alice.js';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

// 1. MED: Alice Trial finale must not switch on rabbit-hole multiball rules
test('r4d-1: Alice Trial finale keeps banked rabbit locks, skips Tarts jackpot on mushrooms, blocks new locks during finale, and keeps 10 s 2-ball saver', () => {
  const g = createGame('alice', 'classic', { seed: 101 });
  const bInit = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  bInit.gate = true;
  bInit.x = 254;
  bInit.y = 440;
  bInit.vx = 0;
  bInit.vy = -120;
  g.ballSaverLeft = 0;

  // Bank 1 rabbit lock BEFORE The Trial starts
  const hole = g.world.geo.scoops.find((s) => s.id === 'rabbitHole');
  {
    const activeId = WHITE_RABBIT_IDS[g.tableState.rabbitPos];
    g.tableEntry.onEvent(
      g,
      { kind: 'target', id: activeId, bank: 'whiteRabbit', x: 40, y: 480, ballId: bInit.id },
      (p) => g.addScore(p),
      () => {},
    );
    assert.equal(g.tableState.lockLit, true);
    g.tableEntry.onEvent(
      g,
      { kind: 'scoop', id: 'rabbitHole', x: hole.x, y: hole.y, ballId: bInit.id },
      (p) => g.addScore(p),
      () => {},
    );
  }
  assert.equal(g.tableState.locks, 1, 'Should have 1 banked rabbit lock before Trial');
  assert.equal(g.tableState.multiball, false);

  // Start The Trial finale
  g.missions.rankIndex = 4;
  g.missions.completedRanks = 5;
  g.missions.phase = 'readyStart';
  g.notifyMissionEvent({ kind: 'scoop', id: 'hatterScoop' });
  assert.equal(g.missions.phase, 'finale');

  // Let the 2nd Trial ball launch
  runSteps(g, Math.round(0.6 / STEP));
  assert.equal(g.world.balls.length, 2, 'Trial must launch 2nd ball');

  // Rabbit locks are blocked during The Trial (shared finale rule: banked lock 1 stays intact, no new lock)
  {
    const activeId = WHITE_RABBIT_IDS[g.tableState.rabbitPos];
    g.tableEntry.onEvent(
      g,
      { kind: 'target', id: activeId, bank: 'whiteRabbit', x: 40, y: 480, ballId: g.world.balls[0].id },
      (p) => g.addScore(p),
      () => {},
    );
    g.tableEntry.onEvent(
      g,
      { kind: 'scoop', id: 'rabbitHole', x: hole.x, y: hole.y, ballId: g.world.balls[0].id },
      (p) => g.addScore(p),
      () => {},
    );
  }
  assert.equal(g.tableState.locks, 1, 'Rabbit lock must not increment during The Trial (stays at 1)');
  assert.equal(g.tableState.rabbitMultiball, false, 'Rabbit-Hole Multiball must not start during The Trial');

  // 1a. Mushroom ramp during Trial must NOT pay Tarts jackpot on top of Grand Jackpot
  g.frameEvents = [];
  const jpBefore = g.tableState.jackpotsScored;
  const scoreBefore = g.score;
  const evRamp = { kind: 'ramp', id: 'mushroomShrink', x: 210, y: 344, ballId: g.world.balls[0].id };
  g.tableEntry.onEvent(
    g,
    evRamp,
    (p) => g.addScore(p),
    (key, points, x, y, important) => g.frameEvents.push({ kind: 'label', key, points, x, y, important }),
  );
  g.notifyMissionEvent(evRamp);
  assert.equal(
    g.tableState.jackpotsScored,
    jpBefore,
    'Trial mushroom shot must NOT increment rabbit-hole Tarts jackpotsScored',
  );
  assert.equal(
    g.frameEvents.some((e) => e.kind === 'label' && e.key === 'label.tartsJackpot'),
    false,
    'Trial mushroom shot must NOT emit label.tartsJackpot on top of Grand Jackpot',
  );
  assert.equal(
    g.frameEvents.some((e) => e.kind === 'finaleJackpot'),
    true,
    'Trial mushroom shot must still award the Trial Grand Jackpot',
  );
  assert.equal(
    g.score - scoreBefore,
    560 + 3500,
    'Trial mushroom shot must pay regular mushroom (560) + Trial Grand Jackpot (3500), not Tarts jackpot (900)',
  );

  // 1b. Same check for mushroomGrow
  g.frameEvents = [];
  const evGrow = { kind: 'ramp', id: 'mushroomGrow', x: 296, y: 344, ballId: g.world.balls[0].id };
  g.tableEntry.onEvent(
    g,
    evGrow,
    (p) => g.addScore(p),
    (key, points, x, y, important) => g.frameEvents.push({ kind: 'label', key, points, x, y, important }),
  );
  assert.equal(
    g.frameEvents.some((e) => e.kind === 'label' && e.key === 'label.tartsJackpot'),
    false,
    'Trial mushroomGrow must NOT emit label.tartsJackpot',
  );

  // 1c. 10 s 2-ball Trial saver still works
  const bDrain = g.world.balls[0];
  bDrain.layer = 0;
  bDrain.scoopId = null;
  bDrain.x = 254;
  bDrain.y = DRAIN_Y + 8;
  bDrain.vy = 400;
  g.frameEvents = [];
  const saveEvs = stepFixed(g, {});
  assert.ok(saveEvs.some((e) => e.kind === 'ballSaved'), '10 s Trial 2-ball saver must still save drained ball');
  runSteps(g, Math.round(0.6 / STEP));
  assert.equal(g.world.balls.length, 2, 'Saved Trial ball must relaunch');

  // 1d. When Trial saver expires and 1 ball drains (dropping to 1 ball), banked locks MUST be kept (not reset to 0)
  g.tableState.multiballSaverLeft = 0;
  g.ballSaverLeft = 0;
  const bDrop = g.world.balls[0];
  bDrop.layer = 0;
  bDrop.scoopId = null;
  bDrop.x = 254;
  bDrop.y = DRAIN_Y + 8;
  bDrop.vy = 400;
  runSteps(g, 5);
  assert.equal(g.world.balls.length, 1);
  assert.equal(
    g.tableState.locks,
    1,
    `Banked rabbit locks (1) must be kept when Trial drops to 1 ball, got ${g.tableState.locks}`,
  );
});

// 2. LOW: r=14 ball pressed into the little-door mouth must not get shrunk
test('r4d-2: r=14 ball pressed into the Little Door mouth never shrinks (even in multiball while another ball is resized)', () => {
  const g = createGame('alice', 'classic', { seed: 102 });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  b.r = R_NORMAL;
  b.targetR = R_NORMAL;

  // Simulate multiball where another ball has shrunk/grown the table sizeMode
  g.tableState.sizeMode = 'grown';
  g.tableState.sizeTimer = 15;
  const bOther = { ...b, id: b.id + 50, x: 180, y: 400, vx: 0, vy: 0, r: R_GROWN, targetR: R_GROWN, cool: Object.create(null) };
  g.world.balls.push(bOther);

  // Press the r=14 ball into the Little Door mouth at along = -5.3 (just touching both door posts)
  b.x = LITTLE_DOOR.cx + LITTLE_DOOR.ux * -5.3;
  b.y = LITTLE_DOOR.cy + LITTLE_DOOR.uy * -5.3;
  b.vx = LITTLE_DOOR.ux * 250;
  b.vy = LITTLE_DOOR.uy * 250;

  runSteps(g, Math.round(0.5 / STEP));

  assert.equal(b.targetR, R_NORMAL, `r=14 ball pressed into Little Door mouth must keep targetR=14, got ${b.targetR}`);
  assert.ok(b.r >= R_NORMAL - 0.05, `r=14 ball pressed into Little Door mouth must not shrink, got r=${b.r}`);
  assert.equal(g.tableState.gardenVisits, 0, 'r=14 ball must not sneak into the garden');
});

// 3. LOW: no finale summary toast at the same time as the Classic game-over card
test('r4d-3: finale summary toast is suppressed when Classic last-ball drain triggers gameover', () => {
  assert.equal(
    typeof gameMod.findFinaleSummaryForToast,
    'function',
    'game.js must export findFinaleSummaryForToast(phase, events)',
  );

  // Trigger a real Classic last-ball drain during Finale
  const g = createGame('alice', 'classic', { seed: 103 });
  g.world.plungerBall = null;
  g.phase = 'playing';
  g.missions.rankIndex = 4;
  g.missions.completedRanks = 5;
  g.missions.phase = 'readyStart';
  g.notifyMissionEvent({ kind: 'scoop', id: TABLE_MISSIONS.alice.modeStartScoop });
  g.notifyMissionEvent({ kind: 'ramp', id: 'mushroomGrow' });
  g.ballNumber = g.totalBalls;
  g.ballSaverLeft = 0;
  g.tableState.multiballSaverLeft = 0;
  g.world.balls = g.world.balls.slice(0, 1);
  g.pendingLaunches = 0;
  g.world.balls[0].layer = 0;
  g.world.balls[0].scoopId = null;
  g.world.balls[0].x = 254;
  g.world.balls[0].y = DRAIN_Y + 8;
  g.world.balls[0].vy = 400;

  g.frameEvents = [];
  stepFixed(g, {});
  assert.equal(g.phase, 'gameover');
  assert.ok(
    g.frameEvents.some((e) => e.kind === 'finaleSummary'),
    'gameover drain still emits finaleSummary event for state consumers',
  );
  assert.equal(
    gameMod.findFinaleSummaryForToast(g.phase, g.frameEvents),
    null,
    'findFinaleSummaryForToast must suppress the toast when phase is gameover',
  );
  assert.ok(
    gameMod.findFinaleSummaryForToast('returning', g.frameEvents),
    'findFinaleSummaryForToast must still return finaleSummary when not gameover',
  );
  assert.ok(
    gameMod.findFinaleSummaryForToast('playing', g.frameEvents),
    'findFinaleSummaryForToast must still return finaleSummary during active play',
  );

  // Verify main.js wires findFinaleSummaryForToast and hides any open toast in showGameOver()
  const mainSrc = fs.readFileSync(new URL('../../web/js/main.js', import.meta.url), 'utf8');
  assert.ok(
    mainSrc.includes('findFinaleSummaryForToast(game.phase, events)'),
    'main.js must use findFinaleSummaryForToast(game.phase, events) before showing finale summary toast',
  );
  const showGoMatch = mainSrc.match(/function showGameOver\(\)\s*\{[\s\S]*?\n\}/);
  assert.ok(
    showGoMatch && showGoMatch[0].includes('hideStoryToast()'),
    'showGameOver() must call hideStoryToast() so no toast overlaps the Classic game-over card',
  );
});

// 4. LOW: Rank-2 badge must not freeze at "2 s" while a ball is in the garden (show no seconds while held)
test('r4d-4: Alice Rank-2 badge hides seconds while a shrunk ball is held in the garden and resumes on exit', () => {
  const g = createGame('alice', 'classic', { seed: 104 });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;

  // Put Rank 2 ("Drink Me") at progress 1 with a shrunk ball whose sizeTimer is low (1.2 s) inside the garden alcove
  g.missions.rankIndex = 1;
  g.missions.progress = 1;
  g.missions.target = 2;
  g.missions.timer = 45;
  g.tableState.sizeMode = 'shrunk';
  g.tableState.sizeTimer = 1.2;
  b.r = R_SHRUNK;
  b.targetR = R_SHRUNK;
  // Place inside garden alcove just past the door mouth (before hitting gardenSensor so Rank 2 stays at progress 1)
  b.x = LITTLE_DOOR.cx + LITTLE_DOOR.ux * 4;
  b.y = LITTLE_DOOR.cy + LITTLE_DOOR.uy * 4;
  b.vx = 0;
  b.vy = 0;

  runSteps(g, 5);
  assert.equal(g.missions.progress, 1, 'Rank 2 should still be at step 1');
  const heldHud = getMissionHudInfo(g.missions);
  const heldBadge = formatMissionBadge(heldHud);
  assert.equal(
    heldBadge,
    '1/2',
    `Rank-2 badge must show no seconds while ball is held in the garden (not frozen at "2 s"), got "${heldBadge}"`,
  );

  // Move ball cleanly out of the garden alcove -> badge resumes showing seconds
  b.x = 254;
  b.y = 500;
  b.vx = 0;
  b.vy = 0;
  runSteps(g, 5);
  const outHud = getMissionHudInfo(g.missions);
  const outBadge = formatMissionBadge(outHud);
  assert.match(
    outBadge,
    /^1\/2 · \d+ s$/,
    `Rank-2 badge should resume showing seconds after leaving garden, got "${outBadge}"`,
  );
});
