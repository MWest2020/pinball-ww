import test from 'node:test';
import assert from 'node:assert/strict';

import { STEP, XC } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import {
  TABLE_MISSIONS,
  HINT_WAIT,
  createMissionState,
  handleMissionEvent,
  stepMissionTimers,
  getActiveGoalShots,
} from '../../web/js/missions.js';
import {
  TOP_SCORE_LIMIT,
  isValidInitials,
  normalizeInitials,
  qualifiesForTopScore,
  insertTopScore,
} from '../../web/js/storage.js';
import { STRINGS, t } from '../../web/js/i18n.js';

const SCRIPTED_EVENTS = {
  lantern: {
    ranks: [
      { kind: 'target', id: 'L1', bank: 'river' },
      { kind: 'ramp', id: 'bridgeRamp' },
      { kind: 'orbit', side: 'left' },
      { kind: 'dropTarget', id: 'D1', bank: 'lockBank' },
      { kind: 'scoop', id: 'lanternLock' },
    ],
    modeStart: { kind: 'scoop', id: 'lanternLock' },
    finaleShot: { kind: 'ramp', id: 'bridgeRamp' },
  },
  tide: {
    ranks: [
      { kind: 'target', id: 'C1', bank: 'coral' },
      { kind: 'currentFlip', dir: -1 },
      { kind: 'ramp', id: 'kelpRamp' },
      { kind: 'orbit', side: 'left' },
      { kind: 'ramp', id: 'kelpRamp' },
    ],
    modeStart: { kind: 'scoop', id: 'tidePool' },
    finaleShot: { kind: 'ramp', id: 'kelpRamp' },
  },
  atlas: {
    ranks: [
      { kind: 'target', id: 'A1', bank: 'lens' },
      { kind: 'orbit', side: 'left' },
      { kind: 'ramp', id: 'cometRamp' },
      { kind: 'telescopeFire', angle: -1.5 },
      { kind: 'orbit', side: 'right' },
    ],
    modeStart: { kind: 'scoop', id: 'telescope' },
    finaleShot: { kind: 'ramp', id: 'orreryRamp' },
  },
};

test('mission progression per table: 5 ranks -> mode-start -> finale jackpot -> ladder restarts at higher value', () => {
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    const def = TABLE_MISSIONS[tableId];
    const script = SCRIPTED_EVENTS[tableId];
    const ms = createMissionState(tableId, 'classic');

    assert.equal(ms.cycle, 1);
    assert.equal(ms.rankIndex, 0);
    assert.equal(ms.completedRanks, 0);
    assert.equal(ms.phase, 'active');
    assert.ok(ms.timer > 0, `${tableId}: Classic rank 1 should have a timer`);

    // Complete all 5 ranks in sequence
    for (let r = 0; r < 5; r++) {
      const rankDef = def.ranks[r];
      let res = null;
      for (let hit = 0; hit < rankDef.target; hit++) {
        res = handleMissionEvent(ms, script.ranks[r]);
      }
      assert.equal(res.type, 'missionComplete', `${tableId} rank ${r + 1} should complete`);
      assert.equal(ms.completedRanks, r + 1, `${tableId}: rank ladder should light rank ${r + 1}`);
      assert.equal(ms.phase, 'readyStart', `${tableId}: completing rank ${r + 1} must light mode-start`);
      assert.deepEqual(getActiveGoalShots(ms), ['scoop'], `${tableId}: mode-start insert must be lit`);

      // Shoot mode-start scoop to start next rank (or finale after rank 5)
      const startRes = handleMissionEvent(ms, script.modeStart);
      if (r < 4) {
        assert.equal(startRes.type, 'missionStart');
        assert.equal(startRes.rank, r + 2);
        assert.equal(ms.rankIndex, r + 1);
        assert.equal(ms.phase, 'active');
      } else {
        assert.equal(startRes.type, 'finaleStart');
        assert.equal(ms.phase, 'finale');
        assert.ok(ms.timer > 0, `${tableId}: Classic finale should have a timer`);
      }
    }

    // Collect Finale Grand Jackpot -> ladder restarts at cycle 2 with higher value!
    const finRes = handleMissionEvent(ms, script.finaleShot);
    assert.equal(finRes.type, 'finaleJackpot');
    assert.equal(finRes.jackpot, 3500);
    assert.equal(finRes.nextCycle, 2);
    assert.equal(ms.cycle, 2);
    assert.equal(ms.rankIndex, 0);
    assert.equal(ms.completedRanks, 0);
    assert.equal(ms.phase, 'active');

    // Cycle 2 rank 1 reward must be strictly higher than cycle 1
    let c2Res = null;
    for (let hit = 0; hit < def.ranks[0].target; hit++) {
      c2Res = handleMissionEvent(ms, script.ranks[0]);
    }
    assert.equal(c2Res.type, 'missionComplete');
    assert.ok(
      c2Res.reward > def.ranks[0].reward,
      `${tableId}: cycle 2 reward (${c2Res.reward}) must exceed cycle 1 (${def.ranks[0].reward})`,
    );
  }
});

test('Calm mode has no mission timers and hint timers count only real play time', () => {
  const calm = createGame('lantern', 'calm', { seed: 5 });
  assert.equal(calm.missions.timer, null, 'Calm mode must have no mission timer');

  // Waiting on plunger ('ready'): playTime and hintTimer must NOT advance
  for (let i = 0; i < Math.round(5.0 / STEP); i++) {
    calm.frameEvents = [];
    stepFixed(calm, {});
  }
  assert.equal(calm.missions.playTime, 0, 'playTime must not tick while ball waits on plunger');
  assert.equal(calm.missions.hintTimer, 0, 'hintTimer must not tick while ball waits on plunger');

  // Returning pause ('returning'): playTime and hintTimer must NOT advance
  calm.phase = 'returning';
  calm.returnTimer = 0.9;
  for (let i = 0; i < Math.round(0.5 / STEP); i++) {
    calm.frameEvents = [];
    stepFixed(calm, {});
  }
  assert.equal(calm.missions.playTime, 0, 'playTime must not tick during ball return pause');
  assert.equal(calm.missions.hintTimer, 0, 'hintTimer must not tick during ball return pause');

  // Active play ('playing'): hintTimer advances and lights hint after HINT_WAIT; Calm timer stays null
  const ms = createMissionState('tide', 'calm');
  const t1 = stepMissionTimers(ms, HINT_WAIT - 1, false);
  assert.equal(t1, null);
  assert.equal(ms.hintTimer, 0, 'stepMissionTimers with isRealPlay=false must not advance hintTimer');

  stepMissionTimers(ms, HINT_WAIT + 0.5, true);
  assert.equal(ms.hintActive, true, 'hintActive should turn on after HINT_WAIT of real play time');
  assert.equal(ms.timer, null, 'Calm mode mission must never time out');

  // Mission progress resets hintTimer and clears hintActive
  handleMissionEvent(ms, { kind: 'target', id: 'C1', bank: 'coral' });
  assert.equal(ms.hintTimer, 0);
  assert.equal(ms.hintActive, false);

  // Classic mode timer counts down only during real play and resets progress on expiry
  const msClassic = createMissionState('atlas', 'classic');
  handleMissionEvent(msClassic, { kind: 'target', id: 'A1', bank: 'lens' });
  assert.equal(msClassic.progress, 1);
  const expired = stepMissionTimers(msClassic, 50, true);
  assert.equal(expired && expired.type, 'missionReset');
  assert.equal(msClassic.progress, 0);
});

test('all table kick-outs eject at an angle with re-capture cooldown (no loops back into same hole)', () => {
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    const g = createGame(tableId, 'classic', { seed: 12 });
    const sc = g.world.geo.scoops[0];
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.x = sc.x;
    b.y = sc.y;
    b.vx = 0;
    b.vy = 0;

    let scoopHits = 0;
    let ejected = false;
    let ejectVx = 0;
    for (let i = 0; i < Math.round(2.4 / STEP); i++) {
      g.frameEvents = [];
      // Fire Telescope after 0.3 s on Atlas
      const inp = tableId === 'atlas' && i === Math.round(0.35 / STEP) ? { left: true } : {};
      const evs = stepFixed(g, inp);
      for (const e of evs) {
        if (e.kind === 'scoop' && e.id === sc.id) scoopHits++;
        if (e.kind === 'scoopEject' || e.kind === 'telescopeFire') {
          ejected = true;
          ejectVx = b.vx;
          assert.ok(b.scoopCool > g.world.time + 0.9, `${tableId}: kick-out must set re-capture cooldown`);
        }
      }
    }
    assert.equal(ejected, true, `${tableId}: scoop must eject the ball`);
    assert.ok(Math.abs(ejectVx) >= 60, `${tableId}: kick-out must eject at an angle (|vx| >= 60), got ${ejectVx}`);
    assert.equal(scoopHits, 1, `${tableId}: ball must not immediately loop back into the same scoop`);
  }
});

test('Tide and Atlas signature jackpots grow and award correctly', () => {
  // Tide: Current flip grows jackpotValue; High Tide + Kelp Spiral collects Tide Jackpot
  {
    const g = createGame('tide', 'classic', { seed: 7 });
    const startJp = g.tableState.jackpotValue;
    g.topLanes = [true, false, false];
    g.tableEntry.onEvent(g, { kind: 'laneLit', index: 1, x: 220, y: 214 }, (p) => g.addScore(p), () => {});
    // Trigger 2nd lane -> current flip raises Tide Jackpot
    g.topLanes = [true, true, false];
    g.tableEntry.onEvent(g, { kind: 'laneLit', index: 1, x: 220, y: 214 }, (p) => g.addScore(p), () => {});
    assert.ok(g.tableState.jackpotValue > startJp, 'Tide Current flip should grow Tide Jackpot');

    g.tableState.highTide = true;
    const before = g.score;
    const expectedJp = g.tableState.jackpotValue;
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'kelpRamp' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.jackpotsScored, 1);
    assert.equal(g.score, before + expectedJp);
  }

  // Atlas: Telescope fire grows jackpotValue and arms Telescope Jackpot on either ramp
  {
    const g = createGame('atlas', 'classic', { seed: 8 });
    const sc = g.world.geo.scoops[0];
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.x = sc.x;
    b.y = sc.y;
    const startJp = g.tableState.jackpotValue;
    for (let i = 0; i < Math.round(0.35 / STEP); i++) {
      g.frameEvents = [];
      stepFixed(g, {});
    }
    stepFixed(g, { right: true });
    assert.ok(g.tableState.jackpotValue > startJp, 'Telescope fire should grow Star Jackpot');
    assert.ok(g.tableState.telescopeJackpotTimer > 5.0, 'Telescope fire should open Telescope Jackpot window');

    const before = g.score;
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'cometRamp' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.jackpotsScored, 1);
    assert.ok(g.score >= before + 900, 'Ramp after Telescope fire should score Telescope Jackpot');
  }
});

test('layout variety: distinct top-lane blocks, side saucer on Lantern, distinct ramps <= 15% of playfield', () => {
  const fieldArea = 445000;
  const geos = {
    lantern: createGame('lantern', 'classic', { seed: 1 }).world.geo,
    tide: createGame('tide', 'classic', { seed: 1 }).world.geo,
    atlas: createGame('atlas', 'classic', { seed: 1 }).world.geo,
  };

  // Distinct top-lane block positions: Tide upper-left < Lantern centred < Atlas upper-right
  const laneCenterX = (geo) => (geo.lanes[0].x0 + geo.lanes[2].x1) * 0.5;
  assert.ok(
    laneCenterX(geos.tide) < laneCenterX(geos.lantern) - 15 &&
      laneCenterX(geos.lantern) < laneCenterX(geos.atlas) - 10,
    `Top-lane blocks must vary horizontally: tide=${laneCenterX(geos.tide)}, lantern=${laneCenterX(geos.lantern)}, atlas=${laneCenterX(geos.atlas)}`,
  );

  // At least one table without a centre scoop: Lantern side saucer far off-center right
  const lanternScoop = geos.lantern.scoops[0];
  assert.ok(
    Math.abs(lanternScoop.x - XC) >= 140,
    `Lantern must use a side saucer instead of a centre scoop, got x=${lanternScoop.x}`,
  );

  // Every ramp drawing area <= 15% of playfield & distinct shapes/exit sides
  for (const [id, geo] of Object.entries(geos)) {
    for (const ramp of geo.ramps) {
      const areaPct = ((ramp.totalLen * ramp.halfWidth * 2) / fieldArea) * 100;
      assert.ok(areaPct <= 15, `${id}/${ramp.id} drawing area must be <= 15%, got ${areaPct.toFixed(1)}%`);
    }
  }
  const lanternEnd = geos.lantern.ramps[0].pts[geos.lantern.ramps[0].pts.length - 1];
  const tideEnd = geos.tide.ramps[0].pts[geos.tide.ramps[0].pts.length - 1];
  assert.ok(lanternEnd[0] > 380, 'Lantern left-to-right bridge must exit into right inlane');
  assert.ok(tideEnd[0] < 130, 'Tide wide spiral must exit into left inlane');
  assert.ok(geos.atlas.ramps[1].totalLen < 600, 'Atlas Comet Ramp must be a compact short steep ramp');
});

test('local top-5 leaderboard: insert, sort, trim, session replace, and initials validation', () => {
  assert.equal(isValidInitials('MWW'), true);
  assert.equal(isValidInitials('AAA'), true);
  assert.equal(isValidInitials('ab'), false);
  assert.equal(isValidInitials('123'), false);
  assert.equal(isValidInitials('ABCD'), false);
  assert.equal(isValidInitials(''), false);

  assert.equal(normalizeInitials('mww'), 'MWW');
  assert.equal(normalizeInitials('a1b!c2d'), 'ABC');
  assert.equal(normalizeInitials('x', 'ZZZ'), 'XZZ');
  assert.equal(normalizeInitials('!!!', 'PIN'), 'PIN');

  let list = [];
  const entries = [
    { initials: 'one', score: 4000 },
    { initials: 'two', score: 12500 },
    { initials: 'thr', score: 8200 },
    { initials: 'fou', score: 15000 },
    { initials: 'fiv', score: 6100 },
    { initials: 'six', score: 9900 },
  ];
  for (const e of entries) {
    list = insertTopScore(list, e, TOP_SCORE_LIMIT).list;
  }
  assert.equal(list.length, 5, 'Top score list must trim to 5 entries');
  assert.deepEqual(
    list.map((e) => [e.initials, e.score]),
    [
      ['FOU', 15000],
      ['TWO', 12500],
      ['SIX', 9900],
      ['THR', 8200],
      ['FIV', 6100],
    ],
  );
  assert.equal(qualifiesForTopScore(list, 6000), false);
  assert.equal(qualifiesForTopScore(list, 6101), true);
  assert.equal(qualifiesForTopScore(list, 0), false);

  // Calm session replacement keeps one row per session
  let calmList = insertTopScore([], { initials: '---', score: 3000, sessionId: 's1' }).list;
  calmList = insertTopScore(calmList, { initials: '---', score: 7500, sessionId: 's1' }).list;
  assert.equal(calmList.length, 1);
  assert.equal(calmList[0].score, 7500);
});

test('all mission & story i18n keys exist in both en and nl', () => {
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    const def = TABLE_MISSIONS[tableId];
    const keys = [
      def.storyKey,
      def.modeStartGoalKey,
      def.finaleStartGoalKey,
      def.finale.titleKey,
      def.finale.goalKey,
      ...def.ranks.flatMap((r) => [r.titleKey, r.goalKey]),
    ];
    for (const k of keys) {
      assert.ok(STRINGS.en[k] && STRINGS.en[k].length > 0, `Missing en key: ${k}`);
      assert.ok(STRINGS.nl[k] && STRINGS.nl[k].length > 0, `Missing nl key: ${k}`);
      assert.notEqual(t('en', k), k);
      assert.notEqual(t('nl', k), k);
    }
  }
});
