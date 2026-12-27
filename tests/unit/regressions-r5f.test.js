import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createGame } from '../../web/js/game.js';
import { DETOUR_IDS } from '../../web/js/tables/eighty.js';
import {
  TABLE_MISSIONS,
  FINALE_CLASSIC_DURATION,
  createMissionState,
  handleMissionEvent,
  stepMissionTimers,
  endFinale,
} from '../../web/js/missions.js';
import { STRINGS } from '../../web/js/i18n.js';

test('R5f 1: 80 Days Classic has no invisible rank timer (ranks never silently reset; Finale keeps its timer)', () => {
  const def = TABLE_MISSIONS.eighty;
  for (const r of def.ranks) {
    assert.equal(
      r.classicDuration ?? null,
      null,
      `Eighty Days rank ${r.rank} must not have a classicDuration (leg timers carry Classic time pressure)`,
    );
  }

  const ms = createMissionState('eighty', 'classic');
  assert.equal(ms.timer, null, 'Eighty Days Classic rank 1 must start with ms.timer === null');

  // Partial progress on Rank 1 must never silently reset even after 120 s of real play
  assert.equal(handleMissionEvent(ms, { kind: 'target', id: 'RC1', bank: 'reformClub' }).type, 'missionProgress');
  assert.equal(ms.progress, 1);
  assert.equal(stepMissionTimers(ms, 120, true), null, 'Rank 1 must never emit missionReset');
  assert.equal(ms.timer, null);
  assert.equal(ms.progress, 1, 'Rank 1 progress must stay intact after 120 s');

  // Complete Rank 1 -> start Rank 2 -> check Rank 2..5 all have ms.timer === null and never reset
  handleMissionEvent(ms, { kind: 'target', id: 'RC2', bank: 'reformClub' });
  handleMissionEvent(ms, { kind: 'target', id: 'RC3', bank: 'reformClub' });
  handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' });
  assert.equal(ms.rankIndex, 1);
  assert.equal(ms.timer, null, 'Rank 2 must have ms.timer === null');
  handleMissionEvent(ms, { kind: 'orbit', side: 'left' });
  assert.equal(stepMissionTimers(ms, 120, true), null);
  assert.equal(ms.progress, 1, 'Rank 2 progress must stay intact after 120 s');

  // Advance to Rank 3 (sequence)
  handleMissionEvent(ms, { kind: 'orbit', side: 'left' });
  handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' });
  assert.equal(ms.rankIndex, 2);
  assert.equal(ms.timer, null, 'Rank 3 must have ms.timer === null');
  handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' });
  assert.equal(stepMissionTimers(ms, 120, true), null);
  assert.equal(ms.progress, 1, 'Rank 3 progress must stay intact after 120 s');

  // Advance to Rank 4 (checklist)
  handleMissionEvent(ms, { kind: 'ramp', id: 'railwayRamp' });
  handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' });
  assert.equal(ms.rankIndex, 3);
  assert.equal(ms.timer, null, 'Rank 4 must have ms.timer === null');
  handleMissionEvent(ms, { kind: 'orbit', side: 'left' });
  assert.equal(stepMissionTimers(ms, 120, true), null);
  assert.equal(ms.progress, 1, 'Rank 4 progress must stay intact after 120 s');

  // Advance to Rank 5 (count)
  handleMissionEvent(ms, { kind: 'orbit', side: 'left' });
  handleMissionEvent(ms, { kind: 'orbit', side: 'right' });
  handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' });
  assert.equal(ms.rankIndex, 4);
  assert.equal(ms.timer, null, 'Rank 5 must have ms.timer === null');
  handleMissionEvent(ms, { kind: 'ramp', id: 'railwayRamp' });
  assert.equal(stepMissionTimers(ms, 120, true), null);
  assert.equal(ms.progress, 1, 'Rank 5 progress must stay intact after 120 s');

  // Complete Rank 5 -> Finale STILL has its Classic timer; after endFinale(), cycle 2 Rank 1 has timer === null
  handleMissionEvent(ms, { kind: 'ramp', id: 'railwayRamp' });
  handleMissionEvent(ms, { kind: 'ramp', id: 'railwayRamp' });
  const finStart = handleMissionEvent(ms, { kind: 'scoop', id: 'kiouniScoop' });
  assert.equal(finStart.type, 'finaleStart');
  assert.equal(ms.timer, FINALE_CLASSIC_DURATION, 'Classic Finale must keep its visible countdown timer');

  endFinale(ms);
  assert.equal(ms.rankIndex, 0);
  assert.equal(ms.timer, null, 'After endFinale(), Eighty Days Classic Rank 1 must have ms.timer === null');
});

test('R5f 2: Yokohama leg raises any downed detour targets (1, 2, or 3 down) so the full bank is required from scratch', () => {
  for (const preDown of [['PD1'], ['PD1', 'PD2'], ['PD1', 'PD2', 'PD3']]) {
    const g = createGame('eighty', 'classic', { seed: 92 });
    const addScore = (pts) => g.addScore(pts);
    const noop = () => {};

    // Place journey at leg 4 (Hong Kong -> next leg is 5 = Yokohama)
    g.tableState.currentStop = 4;
    g.tableState.currentLegShot = 'steamerOrbit';
    g.tableState.currentLegTransport = 'steamer';

    // Knock down 1, 2, or 3 detour targets prior to entering Yokohama
    for (const id of preDown) {
      g.world.dropTargets[id] = true;
    }
    g.tableState.detourResetTimer = 0.5;

    // Complete Hong Kong via left steamer orbit -> Yokohama starts!
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, addScore, noop);
    assert.equal(g.tableState.currentStop, 5, 'Should advance from Hong Kong to Yokohama');
    assert.equal(g.tableState.currentLegShot, 'detours');
    assert.equal(g.tableState.detourResetTimer, 0, 'detourResetTimer must clear on Yokohama entry');

    for (const id of DETOUR_IDS) {
      assert.equal(
        g.world.dropTargets[id],
        false,
        `With preDown=${preDown.join(',')}, detour target ${id} must be raised when Yokohama starts`,
      );
    }

    // Dropping only PD3 must NOT complete Yokohama; all 3 targets must be dropped from scratch
    g.world.dropTargets.PD3 = true;
    g.tableEntry.onEvent(g, { kind: 'dropTarget', id: 'PD3', bank: 'detours' }, addScore, noop);
    assert.equal(g.tableState.currentStop, 5, 'Only PD3 down must not complete Yokohama');

    g.world.dropTargets.PD1 = true;
    g.tableEntry.onEvent(g, { kind: 'dropTarget', id: 'PD1', bank: 'detours' }, addScore, noop);
    assert.equal(g.tableState.currentStop, 5, 'Two detour targets must not complete Yokohama');

    g.world.dropTargets.PD2 = true;
    g.tableEntry.onEvent(g, { kind: 'dropTarget', id: 'PD2', bank: 'detours' }, addScore, noop);
    assert.equal(g.tableState.currentStop, 6, 'Completing all 3 freshly raised detour targets must complete Yokohama');
  }
});

test('R5f 3: table card titles wrap up to two lines (no nowrap/ellipsis) while keeping compact 2-column phone grid', () => {
  const css = fs.readFileSync(new URL('../../web/app.css', import.meta.url), 'utf8');

  // Extract all .table-card__title blocks across the stylesheet
  const titleBlocks = [...css.matchAll(/\.table-card__title\s*\{([^}]*)\}/g)];
  assert.ok(titleBlocks.length >= 2, 'Expected base and responsive .table-card__title rules');
  for (const m of titleBlocks) {
    const body = m[1];
    assert.equal(
      /white-space\s*:\s*nowrap/i.test(body),
      false,
      `.table-card__title must not use white-space: nowrap (cuts long titles at 390 px): ${body}`,
    );
    assert.equal(
      /text-overflow\s*:\s*ellipsis/i.test(body),
      false,
      `.table-card__title must not use text-overflow: ellipsis (cuts long titles at 390 px): ${body}`,
    );
  }

  // Phone breakpoint (@media (max-width: 720px)) keeps 2-column grid and overrides base .table-card__title in cascade order
  const phoneGridMatch = css.match(/@media\s*\(max-width:\s*720px\)\s*\{[\s\S]*?\.table-grid\s*\{([^}]*)\}/);
  assert.ok(phoneGridMatch, 'Expected .table-grid inside @media (max-width: 720px)');
  assert.ok(
    /grid-template-columns\s*:\s*repeat\(\s*2\s*,/i.test(phoneGridMatch[1]),
    'Phone menu must keep a 2-column grid',
  );

  // Verify base .table-card__title appears BEFORE the phone @media override so phone font-size takes effect
  const baseIdx = css.indexOf('font-family: var(--font-serif);\n  font-size: 1.15rem;');
  assert.ok(baseIdx >= 0, 'Expected base .table-card__title rule');
  const afterBase = css.slice(baseIdx);
  assert.ok(
    /@media\s*\(max-width:\s*720px\)[\s\S]*?\.table-card__title\s*\{[^}]*font-size\s*:/i.test(afterBase),
    'Phone @media (max-width: 720px) .table-card__title override must appear after base .table-card__title in CSS cascade',
  );
});

test('R5f 4: Calm Express Ticket grants no free rank step (no cheshireSpot / no free progress)', () => {
  const g = createGame('eighty', 'calm', { seed: 94 });
  const labels = [];
  const scoreBefore = g.score;

  assert.equal(g.missions.rankIndex, 0);
  assert.equal(g.missions.progress, 0);
  assert.equal(g.missions.completedRanks, 0);

  g.tableEntry.onEvent(
    g,
    { kind: 'lanesComplete', x: 254, y: 200 },
    (pts) => g.addScore(pts),
    (key, pts) => labels.push({ key, pts }),
  );

  assert.equal(g.missions.progress, 0, 'Calm lanesComplete must NOT advance rank progress');
  assert.equal(g.missions.completedRanks, 0, 'Calm lanesComplete must NOT complete ranks');
  assert.equal(g.missions.phase, 'active');
  assert.ok(g.score > scoreBefore, 'Calm lanesComplete may still award points');

  // Repeated completions still grant zero free rank progress
  for (let i = 0; i < 4; i++) {
    g.tableEntry.onEvent(g, { kind: 'lanesComplete', x: 254, y: 200 }, (pts) => g.addScore(pts), () => {});
  }
  assert.equal(g.missions.progress, 0, 'Repeated Calm lanesComplete must never advance rank progress');
  assert.equal(g.missions.completedRanks, 0);

  // Localized Calm label must not promise a free rank step
  if (STRINGS.en['label.expressTicketCalm']) {
    assert.equal(/rank/i.test(STRINGS.en['label.expressTicketCalm']), false, 'EN Calm label must not claim a rank step');
  }
  if (STRINGS.nl['label.expressTicketCalm']) {
    assert.equal(/rang/i.test(STRINGS.nl['label.expressTicketCalm']), false, 'NL Calm label must not claim a rank step');
  }
});

test('R5f 5: dead isFinaleExtra / finaleExtraTrigger branch removed from missions.js', () => {
  const src = fs.readFileSync(new URL('../../web/js/missions.js', import.meta.url), 'utf8');
  assert.equal(/\bisFinaleExtra\b/.test(src), false, 'Dead isFinaleExtra identifier must be removed from missions.js');
  assert.equal(/\bfinaleExtraTrigger\b/.test(src), false, 'Dead finaleExtraTrigger reference must be removed from missions.js');

  // Behavioral check: at rank 5 readyStart, every table starts Finale ONLY via its modeStartScoop
  for (const [tableId, def] of Object.entries(TABLE_MISSIONS)) {
    const ms = createMissionState(tableId, 'classic');
    ms.rankIndex = def.ranks.length - 1;
    ms.completedRanks = def.ranks.length;
    ms.phase = 'readyStart';
    assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'right' }), null, `${tableId}: orbit must not start Finale`);
    assert.equal(handleMissionEvent(ms, { kind: 'ramp', id: 'railwayRamp' }), null, `${tableId}: ramp must not start Finale`);
    const res = handleMissionEvent(ms, { kind: 'scoop', id: def.modeStartScoop });
    assert.equal(res && res.type, 'finaleStart', `${tableId}: modeStartScoop must start Finale`);
  }
});
