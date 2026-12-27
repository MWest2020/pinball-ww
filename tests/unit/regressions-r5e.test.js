import test from 'node:test';
import assert from 'node:assert/strict';

import { STEP, R, XL, LANE_X, XC, closestOnSeg } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import {
  FIX_MOVE_PERIOD,
  FIX_IDS,
  DETOUR_IDS,
  JOURNEY_STOPS,
  STAMP_POSITIONS,
  TOTAL_JOURNEY_DAYS,
  formatEightyLegHud,
} from '../../web/js/tables/eighty.js';
import { clampLabelX } from '../../web/js/render.js';
import { t } from '../../web/js/i18n.js';
import * as aliceDraw from '../../web/js/tables/alice-draw.js';
import * as mobyDraw from '../../web/js/tables/moby-draw.js';
import * as eightyDraw from '../../web/js/tables/eighty-draw.js';
import {
  createMissionState,
  handleMissionEvent,
  stepMissionTimers,
  FINALE_CLASSIC_DURATION,
} from '../../web/js/missions.js';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

function cradleBallOnLeft(g) {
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
}

test('R5e 1a: 8 journey legs from rank 1 leave rank unchanged, London awards own bonus, daysUsed stays shown during celebration', () => {
  const g = createGame('eighty', 'classic', { seed: 41 });
  cradleBallOnLeft(g);
  const addScore = (pts) => g.addScore(pts);
  const labels = [];
  const emitLabel = (key, points, x, y, important) => labels.push({ key, points, x, y, important });

  // Complete all 8 legs from rank 1 (handling multi-step legs too)
  const fire = (ev) => {
    g.tableEntry.onEvent(g, ev, addScore, emitLabel);
    g.notifyMissionEvent(ev);
  };

  // Leg 1: Suez (railwayRamp)
  fire({ kind: 'ramp', id: 'railwayRamp' });
  assert.equal(g.tableState.currentStop, 2);
  // Leg 2: Bombay (steamerOrbit)
  fire({ kind: 'orbit', side: 'left' });
  assert.equal(g.tableState.currentStop, 3);
  // Leg 3: Calcutta (kiouniScoop -> railwayRamp)
  fire({ kind: 'scoop', id: 'kiouniScoop' });
  if (g.tableState.currentStop === 3) fire({ kind: 'ramp', id: 'railwayRamp' });
  assert.equal(g.tableState.currentStop, 4);
  // Leg 4: Hong Kong (steamerOrbit)
  fire({ kind: 'orbit', side: 'left' });
  assert.equal(g.tableState.currentStop, 5);
  // Leg 5: Yokohama (full detour bank)
  for (const id of DETOUR_IDS) {
    g.world.dropTargets[id] = true;
    fire({ kind: 'dropTarget', id, bank: 'detours' });
  }
  assert.equal(g.tableState.currentStop, 6);
  // Leg 6: San Francisco (steamerOrbit -> dateLine)
  fire({ kind: 'orbit', side: 'left' });
  if (g.tableState.currentStop === 6) fire({ kind: 'orbit', side: 'right' });
  assert.equal(g.tableState.currentStop, 7);
  // Leg 7: New York (railwayRamp)
  fire({ kind: 'ramp', id: 'railwayRamp' });
  assert.equal(g.tableState.currentStop, 8);
  // Leg 8: London Return (steamerOrbit)
  const scorePreLondon = g.score;
  fire({ kind: 'orbit', side: 'left' });

  // Rank MUST be completely unchanged (no rank skipping, no writing completedRanks, no mid-rank Finale!)
  assert.equal(g.missions.rankIndex, 0, 'London arrival must never advance rankIndex');
  assert.equal(g.missions.completedRanks, 0, 'London arrival must never write completedRanks');
  assert.equal(g.missions.phase, 'active', 'London arrival must never trigger Finale from Rank 1');
  assert.equal(g.tableState.journeysCompleted, 1, 'London arrival must increment journeysCompleted');
  assert.ok(g.score > scorePreLondon + 400, 'London arrival must award Around the World bonus');
  assert.ok(
    labels.some((l) => l.key === 'label.londonArrival'),
    'London arrival must emit Around the World celebration label',
  );

  // daysUsed must stay shown during the London celebration and reset only after celebration ends
  assert.ok(g.tableState.daysUsed > 0, `daysUsed must remain visible during celebration, got ${g.tableState.daysUsed}`);
  assert.ok(g.tableState.stamps.every(Boolean), 'All 9 stamps must remain lit during London celebration');

  // Step through celebration duration (~3 s real play)
  runSteps(g, Math.round(3.2 / STEP), { left: true });
  assert.equal(g.tableState.daysUsed, 0, 'daysUsed must reset to 0 after London celebration ends');
  assert.equal(g.tableState.stamps[0], true);
  assert.equal(g.tableState.stamps[8], false);

  // Finale must NOT start on a date-line orbit at rank 5 readyStart; only normal Kiouni Scoop starts Finale
  const ms = createMissionState('eighty', 'classic');
  ms.rankIndex = 4;
  ms.completedRanks = 5;
  ms.phase = 'readyStart';
  assert.equal(
    handleMissionEvent(ms, { kind: 'orbit', side: 'right' }),
    null,
    'Date Line orbit must not trigger Finale at rank 5 readyStart',
  );
  assert.equal(
    handleMissionEvent(ms, { kind: 'londonArrival', daysSpare: 2 }),
    null,
    'londonArrival must not bypass normal Finale start',
  );
  assert.equal(
    handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' }).type,
    'finaleStart',
    'Normal Kiouni Scoop starts A Day to Spare Finale after rank 5',
  );
});

test('R5e 1b: No Full Steam during Finale, no Finale on top of Full Steam, no Kiouni locks during Finale', () => {
  // 1. Kiouni Scoop during Finale must NOT add locks or start Full Steam Multiball
  {
    const g = createGame('eighty', 'classic', { seed: 42 });
    cradleBallOnLeft(g);
    g.tableState.locks = 2;
    g.missions.rankIndex = 4;
    g.missions.completedRanks = 5;
    g.missions.phase = 'finale';
    g.missions.timer = FINALE_CLASSIC_DURATION;
    g.tableState.multiball = true;

    g.tableEntry.onEvent(g, { kind: 'scoop', id: 'kiouniScoop' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.locks, 2, 'Kiouni Scoop during Finale must not increment locks');
    assert.equal(g.tableState.fullSteamMultiball, false, 'Full Steam Multiball must never start during Finale');
  }

  // 2. Starting Finale while Full Steam Multiball is running must cleanly end Full Steam first
  {
    const g = createGame('eighty', 'classic', { seed: 43 });
    cradleBallOnLeft(g);
    g.tableState.fullSteamMultiball = true;
    g.tableState.multiball = true;
    g.tableState.locks = 3;
    g.missions.rankIndex = 4;
    g.missions.completedRanks = 5;
    g.missions.phase = 'readyStart';

    g.notifyMissionEvent({ kind: 'scoop', id: 'kiouniScoop' });
    assert.equal(g.missions.phase, 'finale');
    assert.equal(
      g.tableState.fullSteamMultiball,
      false,
      'Starting Finale must end Full Steam Multiball cleanly so jackpots never stack',
    );
  }
});

test('R5e 1c: Date line gives no day gained at 0 days, at most 1 day back per journey revealed at London, leg timer paused in Finale', () => {
  // 1. At 0 days used: Date Line must NOT show "1 day gained" or increment daysSavedByDateLine
  {
    const g = createGame('eighty', 'classic', { seed: 44 });
    const labels = [];
    assert.equal(g.tableState.daysUsed, 0);
    g.tableEntry.onEvent(
      g,
      { kind: 'orbit', side: 'right' },
      (p) => g.addScore(p),
      (key, pts) => labels.push({ key, pts }),
    );
    assert.equal(g.tableState.daysUsed, 0);
    assert.equal(g.tableState.daysSavedByDateLine, 0, 'Date Line at 0 days must not increment daysSavedByDateLine');
    assert.equal(
      labels.some((l) => l.key === 'label.dateLineDayBack'),
      false,
      'Date Line at 0 days must not emit "1 day gained" label',
    );
  }

  // 2. Multiple Date Line crossings mid-journey grant at most 1 day back per journey, revealed at London!
  {
    const g = createGame('eighty', 'classic', { seed: 45 });
    const labels = [];
    const emitLabel = (key, pts) => labels.push({ key, pts });
    const addScore = (pts) => g.addScore(pts);

    // Complete Leg 1 so daysUsed = 7
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, addScore, emitLabel);
    assert.equal(g.tableState.daysUsed, 7);

    // Cross Date Line 3 times mid-journey -> daysUsed must NOT drop 3 times!
    for (let k = 0; k < 3; k++) {
      g.tableEntry.onEvent(g, { kind: 'orbit', side: 'right' }, addScore, emitLabel);
    }
    assert.equal(g.tableState.daysUsed, 7, 'Date Line day back must be revealed at London, not subtract repeatedly mid-journey');
    assert.equal(g.tableState.daysSavedByDateLine, 0, 'daysSavedByDateLine increments when revealed at London');

    // Now finish remaining legs to London (legs 2..8 sum to 13+5+13+6+18+7+9 = 71; total before twist = 78)
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, emitLabel); // 2 Bombay
    g.tableEntry.onEvent(g, { kind: 'scoop', id: 'kiouniScoop' }, addScore, emitLabel); // 3 Calcutta step 0
    if (g.tableState.currentStop === 3) {
      g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, addScore, emitLabel); // 3 Calcutta step 1
    }
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, emitLabel); // 4 Hong Kong
    for (const id of DETOUR_IDS) {
      g.world.dropTargets[id] = true;
      g.tableEntry.onEvent(g, { kind: 'dropTarget', id, bank: 'detours' }, addScore, emitLabel); // 5 Yokohama
    }
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, emitLabel); // 6 SF step 0
    if (g.tableState.currentStop === 6) {
      g.tableEntry.onEvent(g, { kind: 'orbit', side: 'right' }, addScore, emitLabel); // 6 SF step 1
    }
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, addScore, emitLabel); // 7 New York
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, emitLabel); // 8 London!

    // Total legDays = 78; revealed Date Line twist grants AT MOST 1 day back -> 77!
    const expectedSum = JOURNEY_STOPS.reduce((acc, s) => acc + s.legDays, 0);
    assert.equal(g.tableState.daysUsed, expectedSum - 1, 'London must reveal exactly 1 day back from Date Line');
    assert.equal(g.tableState.daysSavedByDateLine, 1, 'At most 1 day saved per journey');
    assert.ok(
      labels.some((l) => l.key === 'label.dateLineDayBack'),
      'London arrival must reveal the Date Line day-gained label',
    );
  }

  // 3. Classic leg timer must pause during Finale!
  {
    const g = createGame('eighty', 'classic', { seed: 46 });
    cradleBallOnLeft(g);
    runSteps(g, 5, { left: true });
    g.missions.phase = 'finale';
    g.missions.timer = FINALE_CLASSIC_DURATION;
    g.tableState.legTimer = 3.0;
    const before = g.tableState.legTimer;
    runSteps(g, Math.round(5.0 / STEP), { left: true });
    assert.equal(g.tableState.legTimer, before, 'Classic leg timer must be paused during Finale');
    assert.equal(g.tableState.daysLost, 0, 'No leg days may be lost during Finale');
  }
});

test('R5e 1d: Ranks 2 and 4 accept only left Steamer Orbits, never right Date-Line orbits as steamers', () => {
  const ms = createMissionState('eighty', 'classic');
  // Jump to Rank 2
  ms.rankIndex = 1;
  ms.progress = 0;
  ms.target = 2;
  ms.phase = 'active';
  assert.equal(
    handleMissionEvent(ms, { kind: 'orbit', side: 'right' }),
    null,
    'Rank 2 must reject right Date-Line orbit',
  );
  assert.equal(ms.progress, 0);
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'left' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'left' }).type, 'missionComplete');

  // Jump to Rank 4 (2 steamer orbits + 1 date line)
  ms.rankIndex = 3;
  ms.progress = 0;
  ms.target = 3;
  ms.hitKeys = [];
  ms.phase = 'active';
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'right' }).type, 'missionProgress');
  assert.equal(
    handleMissionEvent(ms, { kind: 'orbit', side: 'right' }),
    null,
    'Rank 4 must NOT count a second right orbit as a steamer orbit',
  );
  assert.equal(
    handleMissionEvent(ms, { kind: 'orbit', side: 'right' }),
    null,
    'Rank 4 must NOT count a third right orbit as a steamer orbit',
  );
  assert.equal(ms.progress, 1);
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'left' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'left' }).type, 'missionComplete');
});

test('R5e 1e: Yokohama full detour bank, FX2 clear of ramp rails, ball-safe Fix move, step-0 hiddenTargets, finaleStampsLit', () => {
  // 1. hiddenTargets initialized at step 0
  {
    const g = createGame('eighty', 'classic', { seed: 47 });
    assert.ok(g.world.hiddenTargets, 'world.hiddenTargets must be initialized at step 0');
    assert.equal(g.world.hiddenTargets.FX0, false, 'FX0 must be visible at step 0');
    assert.equal(g.world.hiddenTargets.FX1, true, 'FX1 must be hidden at step 0');
    assert.equal(g.world.hiddenTargets.FX2, true, 'FX2 must be hidden at step 0');
  }

  // 2. FX2 (and all Fix spots) clear of Railway Ramp leftRail & rightRail
  {
    const g = createGame('eighty', 'classic', { seed: 48 });
    const ramp = g.world.geo.ramps[0];
    const fixTargets = g.world.geo.standTargets.filter((tg) => tg.bank === 'detectiveFix');
    for (const tg of fixTargets) {
      const mx = (tg.a[0] + tg.b[0]) * 0.5;
      const my = (tg.a[1] + tg.b[1]) * 0.5;
      for (const rail of [ramp.leftRail, ramp.rightRail]) {
        for (let i = 0; i < rail.length - 1; i++) {
          for (const pt of [tg.a, tg.b, [mx, my]]) {
            const c = closestOnSeg(pt[0], pt[1], rail[i][0], rail[i][1], rail[i + 1][0], rail[i + 1][1]);
            const d = Math.hypot(pt[0] - c.x, pt[1] - c.y);
            assert.ok(d >= 16, `${tg.id} too close to Railway Ramp rail (${d.toFixed(1)} u)`);
          }
        }
      }
    }
  }

  // 3. Fix never reappears on top of a ball
  {
    const g = createGame('eighty', 'classic', { seed: 49 });
    const fx1 = g.world.geo.standTargets.find((tg) => tg.id === 'FX1');
    const fx1x = (fx1.a[0] + fx1.b[0]) * 0.5;
    const fx1y = (fx1.a[1] + fx1.b[1]) * 0.5;
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.x = fx1x;
    b.y = fx1y;
    b.vx = 0;
    b.vy = 0;
    g.tableState.fixPos = 0;
    g.tableState.fixTimer = 0.01;
    stepFixed(g, {});
    stepFixed(g, {});
    stepFixed(g, {});
    assert.notEqual(g.tableState.fixPos, 1, 'Fix must NEVER reappear on top of a ball at FX1');
  }

  // 4. Yokohama leg needs the FULL detour bank (all 3 drop targets)
  {
    const g = createGame('eighty', 'classic', { seed: 50 });
    g.tableState.currentStop = 5;
    g.tableState.currentLegShot = 'detours';
    g.tableState.currentLegTransport = 'steamer';

    g.world.dropTargets.PD1 = true;
    g.tableEntry.onEvent(g, { kind: 'dropTarget', id: 'PD1', bank: 'detours' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 5, 'Single detour target PD1 must NOT complete Yokohama');

    g.world.dropTargets.PD2 = true;
    g.tableEntry.onEvent(g, { kind: 'dropTarget', id: 'PD2', bank: 'detours' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 5, 'Two detour targets PD1+PD2 must NOT complete Yokohama');

    g.world.dropTargets.PD3 = true;
    g.tableEntry.onEvent(g, { kind: 'dropTarget', id: 'PD3', bank: 'detours' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 6, 'Completing all 3 detour targets must complete Yokohama');
  }

  // 5. finaleStampsLit advances 1 per Finale jackpot and resets on Finale end
  {
    const g = createGame('eighty', 'classic', { seed: 51 });
    g.missions.rankIndex = 4;
    g.missions.completedRanks = 5;
    g.missions.phase = 'readyStart';
    g.notifyMissionEvent({ kind: 'scoop', id: 'kiouniScoop' });
    assert.equal(g.tableState.finaleStampsLit, 1);
    g.notifyMissionEvent({ kind: 'ramp', id: 'railwayRamp' });
    assert.equal(g.tableState.finaleStampsLit, 2, 'finaleStampsLit must increment by 1 per Finale jackpot');
    g.notifyMissionEvent({ kind: 'orbit', side: 'right' });
    assert.equal(g.tableState.finaleStampsLit, 3);
    const finEnd = stepMissionTimers(g.missions, FINALE_CLASSIC_DURATION + 1, true);
    assert.equal(finEnd.type, 'finaleEnd');
  }
});

test('R5e 3: Book-true tension legs — Kiouni (scoop then ramp within 8 s Classic / no limit Calm) & San Francisco (steamer orbit then date line)', () => {
  // 1. Kiouni leg in Classic: scoop -> railway ramp within 8 s
  {
    const g = createGame('eighty', 'classic', { seed: 52 });
    cradleBallOnLeft(g);
    g.tableState.currentStop = 3;
    g.tableState.currentLegShot = 'kiouniScoop';
    g.tableState.currentLegTransport = 'elephant';

    // Railway ramp alone does NOT complete Calcutta
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 3, 'Calcutta requires Kiouni Scoop first');

    // Hit Kiouni Scoop -> moves to follow-up step (railwayRamp) with 8 s Classic timer
    g.tableEntry.onEvent(g, { kind: 'scoop', id: 'kiouniScoop' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 3, 'Kiouni Scoop alone must not complete Calcutta; railway ramp follow-up needed');
    assert.equal(g.tableState.currentLegShot, 'railwayRamp', 'After Kiouni Scoop, leg target must switch to railwayRamp');

    // Let 8.5 s expire in Classic -> follow-up resets back to kiouniScoop
    runSteps(g, Math.round(8.5 / STEP), { left: true });
    assert.equal(g.tableState.currentStop, 3);
    assert.equal(g.tableState.currentLegShot, 'kiouniScoop', 'Expired 8 s Kiouni follow-up must reset to kiouniScoop');

    // Now hit Kiouni Scoop then Railway Ramp within 8 s -> completes Calcutta!
    g.tableEntry.onEvent(g, { kind: 'scoop', id: 'kiouniScoop' }, (p) => g.addScore(p), () => {});
    runSteps(g, Math.round(2.0 / STEP), { left: true });
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 4, 'Kiouni Scoop then Railway Ramp within 8 s must complete Calcutta');
  }

  // 2. Kiouni leg in Calm: NO 8 s limit!
  {
    const g = createGame('eighty', 'calm', { seed: 53 });
    cradleBallOnLeft(g);
    g.tableState.currentStop = 3;
    g.tableState.currentLegShot = 'kiouniScoop';
    g.tableState.currentLegTransport = 'elephant';

    g.tableEntry.onEvent(g, { kind: 'scoop', id: 'kiouniScoop' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentLegShot, 'railwayRamp');
    // Wait 15 s in Calm -> must NOT expire!
    runSteps(g, Math.round(15.0 / STEP), { left: true });
    assert.equal(g.tableState.currentLegShot, 'railwayRamp', 'Calm Kiouni follow-up must have NO time limit');
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 4, 'Calm Kiouni follow-up completes Calcutta even after 15 s');
  }

  // 3. San Francisco leg: steamer orbit (left) then date line (right)
  {
    const g = createGame('eighty', 'classic', { seed: 54 });
    g.tableState.currentStop = 6;
    g.tableState.currentLegShot = 'steamerOrbit';
    g.tableState.currentLegTransport = 'steamer';

    // Date line alone must NOT complete San Francisco
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'right' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 6, 'Date Line alone must not complete San Francisco');

    // Steamer orbit advances to Date Line
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 6, 'Steamer Orbit alone must not complete San Francisco');
    assert.equal(g.tableState.currentLegShot, 'dateLine', 'After Steamer Orbit, San Francisco leg target switches to dateLine');

    // Date Line completes San Francisco!
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'right' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 7, 'Steamer Orbit then Date Line must complete San Francisco');
  }
});

test('R5e 1e+2: Floating label clamping, leg HUD formatting (one timer Classic / none Calm), gentle ticks in last 5 s, city initials & distinct icons', () => {
  // 1. Floating labels clamped inside [XL, LANE_X] even for wide labels near right Date Line
  for (const [x, pillW] of [
    [450, 280],
    [344, 300],
    [30, 220],
    [254, 480],
  ]) {
    const cx = clampLabelX(x, pillW);
    if (pillW <= LANE_X - XL - 16) {
      assert.ok(cx - pillW * 0.5 >= XL, `Left edge of pill (${cx - pillW * 0.5}) clipped past XL`);
      assert.ok(cx + pillW * 0.5 <= LANE_X, `Right edge of pill (${cx + pillW * 0.5}) clipped past LANE_X`);
    } else {
      assert.equal(cx, XC);
    }
  }

  // 2. HUD formatting for active leg: Classic shows seconds, Calm shows NO seconds
  {
    const gClassic = createGame('eighty', 'classic', { seed: 60 });
    gClassic.tableState.currentStop = 2; // Bombay
    gClassic.tableState.currentLegShot = 'steamerOrbit';
    gClassic.tableState.currentLegTransport = 'steamer';
    gClassic.tableState.legTimer = 17.4;
    const hudEn = formatEightyLegHud(gClassic, 'en', t);
    assert.equal(hudEn.fullText, 'Next: Bombay · steamer · Steamer Orbit · 18 s');
    assert.equal(hudEn.timerSec, 18);

    const hudNl = formatEightyLegHud(gClassic, 'nl', t);
    assert.equal(hudNl.fullText, 'Volgende: Bombay · stoomboot · Stoombootlus · 18 s');

    const gCalm = createGame('eighty', 'calm', { seed: 61 });
    gCalm.tableState.currentStop = 2;
    gCalm.tableState.currentLegShot = 'steamerOrbit';
    gCalm.tableState.currentLegTransport = 'steamer';
    const hudCalm = formatEightyLegHud(gCalm, 'en', t);
    assert.equal(hudCalm.fullText, 'Next: Bombay · steamer · Steamer Orbit');
    assert.equal(hudCalm.timerSec, null, 'Calm mode HUD must show no seconds');
  }

  // 3. Gentle calendar ticks emitted in the last 5 seconds of a Classic leg (5, 4, 3, 2, 1)
  {
    const g = createGame('eighty', 'classic', { seed: 62 });
    cradleBallOnLeft(g);
    runSteps(g, 5, { left: true });
    g.tableState.legTimer = 5.4;
    g.tableState.legLastTickSec = 6;
    const ev = runSteps(g, Math.round(5.0 / STEP), { left: true });
    const ticks = ev.filter((e) => e.kind === 'calendarTick' && e.gentle);
    assert.equal(ticks.length, 5, `Expected 5 gentle ticks in last 5 s, got ${ticks.length}`);
    assert.deepEqual(
      ticks.map((e) => e.remaining),
      [5, 4, 3, 2, 1],
    );
  }

  // 4. All 9 stamps carry book city initials (LON, SUE, BOM, CAL, HKG, YOK, SFO, NYC, LON) & 9 distinct icons
  assert.deepEqual(
    STAMP_POSITIONS.map((s) => s.code),
    ['LON', 'SUE', 'BOM', 'CAL', 'HKG', 'YOK', 'SFO', 'NYC', 'LON'],
  );
  const uniqueIcons = new Set(STAMP_POSITIONS.map((s) => s.stampIcon));
  assert.equal(uniqueIcons.size, 9, `All 9 stamps must have distinct icons, got ${uniqueIcons.size}`);
});

test('R5e audit: every exported function in alice-draw.js, moby-draw.js, and eighty-draw.js executes cleanly (no unimported identifiers)', () => {
  const makeMockCtx = () => {
    const grad = { addColorStop() {} };
    const noop = () => {};
    return new Proxy(
      {
        createLinearGradient: () => grad,
        createRadialGradient: () => grad,
        measureText: (s) => ({ width: String(s || '').length * 8 }),
      },
      {
        get(target, prop) {
          if (prop in target) return target[prop];
          return noop;
        },
        set(target, prop, value) {
          target[prop] = value;
          return true;
        },
      },
    );
  };
  const g = makeMockCtx();
  const mockSprite = {};
  const sprites = { warm: mockSprite, lantern: mockSprite, tide: mockSprite, sea: mockSprite, corposant: mockSprite };
  const bounds = { x0: 10, y0: 10, x1: 530, y1: 990 };

  // Alice draw module
  {
    const game = createGame('alice', 'classic', { seed: 70 });
    const def = game.tableDef;
    const pal = def.palette;
    aliceDraw.drawAliceCabinetFrame(g, bounds, pal);
    aliceDraw.drawAliceStaticBackdrop(g, def, null);
    aliceDraw.drawAliceCentreArt(g, pal);
    aliceDraw.drawAliceStaticFeatures(g, def, game.world.geo);
    aliceDraw.drawAliceRampsOverlay(g, def);
    aliceDraw.drawAliceBumperBody(g, pal, pal.bumperA, 0, 200, 200, 18, 0.5);
    aliceDraw.drawAliceDynamic(g, game, 0.016, 1.5, false, sprites, {});
  }

  // Moby draw module
  {
    const game = createGame('moby', 'classic', { seed: 71 });
    const def = game.tableDef;
    const pal = def.palette;
    mobyDraw.drawMobyCabinetFrame(g, bounds, pal);
    mobyDraw.drawMobyStaticBackdrop(g, def, null);
    mobyDraw.drawMobyCentreArt(g, pal);
    mobyDraw.drawMobyStaticFeatures(g, def, game.world.geo);
    mobyDraw.drawMobyRampsOverlay(g, def);
    mobyDraw.drawMobyBumperBody(g, pal, pal.bumperA, 0, 200, 200, 18, 0.5, true);
    mobyDraw.drawMobySaucer(g, game.world.geo.scoops[0], game.tableState, 1.5, false, pal, sprites);
    mobyDraw.drawMobySpouterSign(g, game.world.geo.standTargets, game.tableState.spouterLit, {}, pal, sprites);
    mobyDraw.drawMobyDynamic(g, game, 0.016, 1.5, false, sprites, {});
  }

  // Eighty draw module (both Classic with active countdown + Calm + Finale + every leg shot)
  for (const mode of ['classic', 'calm']) {
    const game = createGame('eighty', mode, { seed: 72 });
    const def = game.tableDef;
    const pal = def.palette;
    stepFixed(game, {});
    eightyDraw.drawEightyCabinetFrame(g, bounds, pal);
    eightyDraw.drawEightyStaticBackdrop(g, def, null);
    eightyDraw.drawEightyCentreArt(g, pal);
    eightyDraw.drawEightyStaticFeatures(g, def, game.world.geo);
    eightyDraw.drawEightyRampsOverlay(g, def, game.world.geo);
    eightyDraw.drawEightyBumperBody(g, pal, pal.bumperA, 0, 200, 200, 18, 0.5);
    eightyDraw.drawEightySaucer(g, game.world.geo.scoops[0], game.tableState, 1.5, false, pal, sprites);
    eightyDraw.drawEightyReformTargets(g, game.world.geo.standTargets, game.tableState.reformLit, {}, pal, sprites);
    eightyDraw.drawEightyDetourTargets(g, game.world.geo.dropTargets, game.world.dropTargets, {}, pal, sprites);
    for (const shot of ['railwayRamp', 'steamerOrbit', 'dateLine', 'kiouniScoop', 'detours']) {
      game.tableState.currentLegShot = shot;
      eightyDraw.drawEightyLegCue(g, game, 1.5, false, sprites);
    }
    eightyDraw.drawEightyDynamic(g, game, 0.016, 1.5, false, sprites, {});
    // Also exercise Finale & low-time (< 5 s) drawing branches
    game.tableState.legTimer = 3.2;
    eightyDraw.drawEightyDynamic(g, game, 0.016, 1.5, false, sprites, {});
    game.missions.phase = 'finale';
    game.tableState.finaleStampsLit = 4;
    eightyDraw.drawEightyDynamic(g, game, 0.016, 1.5, false, sprites, {});
  }
});
