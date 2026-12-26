import test from 'node:test';
import assert from 'node:assert/strict';

import { STEP, XC, DRAIN_Y } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { createInput, handleInitialsKey, handleModalKey } from '../../web/js/input.js';
import {
  TABLE_MISSIONS,
  HINT_WAIT,
  FINALE_CLASSIC_DURATION,
  FINALE_CALM_JACKPOTS,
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
import { STRINGS, t, formatFinaleSummary } from '../../web/js/i18n.js';

const SCRIPTED_EVENTS = {
  lantern: {
    ranks: [
      [{ kind: 'target', id: 'L1', bank: 'river' }],
      [{ kind: 'ramp', id: 'bridgeRamp' }],
      [{ kind: 'orbit', side: 'left' }, { kind: 'orbit', side: 'right' }],
      [{ kind: 'dropTarget', id: 'D1', bank: 'lockBank' }],
      [{ kind: 'scoop', id: 'lanternLock' }],
    ],
    modeStart: { kind: 'scoop', id: 'lanternLock' },
    finaleShot: { kind: 'ramp', id: 'bridgeRamp' },
  },
  tide: {
    ranks: [
      [{ kind: 'laneLit', index: 0 }],
      [{ kind: 'currentFlip', dir: -1 }],
      [{ kind: 'ramp', id: 'kelpRamp' }],
      [{ kind: 'orbit', side: 'left' }, { kind: 'orbit', side: 'right' }],
      [{ kind: 'ramp', id: 'kelpRamp' }],
    ],
    modeStart: { kind: 'scoop', id: 'tidePool' },
    finaleShot: { kind: 'ramp', id: 'kelpRamp' },
  },
  atlas: {
    ranks: [
      [{ kind: 'spinner', id: 'orbitSpinner' }],
      [{ kind: 'target', id: 'A1', bank: 'lens' }],
      [{ kind: 'ramp', id: 'cometRamp' }, { kind: 'ramp', id: 'orreryRamp' }],
      [{ kind: 'scoop', id: 'telescope' }, { kind: 'telescopeFire', angle: -1.5 }],
      [{ kind: 'orbit', side: 'right' }],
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
      const seq = script.ranks[r];
      let res = null;
      if (rankDef.ignoreStartFire) {
        // First fire from the scoop visit that started Atlas rank 4 must NOT count!
        const ignored = handleMissionEvent(ms, { kind: 'telescopeFire', angle: -1.5 });
        assert.equal(ignored, null, `${tableId} rank ${r + 1}: starting telescope fire must not count`);
        assert.equal(ms.progress, 0);
        for (let hit = 0; hit < rankDef.target; hit++) {
          handleMissionEvent(ms, { kind: 'scoop', id: 'telescope' });
          res = handleMissionEvent(ms, { kind: 'telescopeFire', angle: -1.5 });
        }
      } else {
        for (let hit = 0; hit < rankDef.target; hit++) {
          res = handleMissionEvent(ms, seq[hit % seq.length]);
        }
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

    // Collect stacking Finale Jackpots during the 40 s mode -> then timer ends Finale & restarts ladder at cycle 2!
    const finRes = handleMissionEvent(ms, script.finaleShot);
    assert.equal(finRes.type, 'finaleJackpot');
    assert.equal(finRes.jackpot, 3500);
    assert.equal(ms.phase, 'finale', `${tableId}: single jackpot must keep Finale mode running`);
    const finRes2 = handleMissionEvent(ms, script.finaleShot);
    assert.equal(finRes2.type, 'finaleJackpot');
    assert.equal(finRes2.jackpot, 5250, `${tableId}: 2nd Finale jackpot should stack to x1.5 (5250)`);

    const finEnd = stepMissionTimers(ms, FINALE_CLASSIC_DURATION, true);
    assert.equal(finEnd.type, 'finaleEnd');
    assert.equal(finEnd.jackpots, 2);
    assert.equal(finEnd.totalScore, 8750);
    assert.equal(finEnd.nextCycle, 2);
    assert.equal(ms.cycle, 2);
    assert.equal(ms.rankIndex, 0);
    assert.equal(ms.completedRanks, 0);
    assert.equal(ms.phase, 'active');

    // Cycle 2 rank 1 reward must be strictly higher than cycle 1
    let c2Res = null;
    for (let hit = 0; hit < def.ranks[0].target; hit++) {
      c2Res = handleMissionEvent(ms, script.ranks[0][0]);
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
  handleMissionEvent(ms, { kind: 'laneLit', index: 0 });
  assert.equal(ms.hintTimer, 0);
  assert.equal(ms.hintActive, false);

  // Classic mode timer counts down only during real play and resets progress on expiry
  const msClassic = createMissionState('atlas', 'classic');
  handleMissionEvent(msClassic, { kind: 'spinner', id: 'orbitSpinner' });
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

test('all mission & story i18n keys exist in both en and nl and fit phone mission strip', () => {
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
    // Line-2 mission instructions must be full readable sentences (not 1-word nouns) and fit at 390 px
    for (const r of def.ranks) {
      for (const lang of ['en', 'nl']) {
        const goal = t(lang, r.goalKey);
        assert.ok(goal.includes(' '), `${lang} ${r.goalKey} must be a readable instruction sentence, got "${goal}"`);
        assert.ok(goal.length <= 36, `${lang} ${r.goalKey} too long for 390 px strip (${goal.length}): "${goal}"`);
      }
    }
  }
});

test('modals block input.js pause/sound/flippers; P/S/Escape on end card keep initials usable & save score', () => {
  const winListeners = Object.create(null);
  const playListeners = Object.create(null);
  const mockPlay = {
    addEventListener(type, fn) {
      (playListeners[type] ||= []).push(fn);
    },
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 800 }),
    setPointerCapture() {},
  };
  const origWin = globalThis.window;
  const origDoc = globalThis.document;
  globalThis.window = {
    addEventListener(type, fn) {
      (winListeners[type] ||= []).push(fn);
    },
    removeEventListener() {},
  };
  globalThis.document = { addEventListener() {}, removeEventListener() {}, hidden: false };
  try {
    let modalOpen = true;
    let pauseToggles = 0;
    let soundToggles = 0;
    let nudges = 0;
    const ctrl = createInput(mockPlay, {
      isModalOpen: () => modalOpen,
      isGameActive: () => !modalOpen,
      isPlungerReady: () => false,
      onPauseToggle: () => {
        pauseToggles++;
      },
      onSoundToggle: () => {
        soundToggles++;
      },
      onNudge: () => {
        nudges++;
      },
    });

    const fireKey = (code, key = code) => {
      let prevented = false;
      for (const fn of winListeners.keydown || []) {
        fn({
          code,
          key,
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          repeat: false,
          preventDefault() {
            prevented = true;
          },
        });
      }
      return prevented;
    };

    // While ANY modal is open: Escape, P, S, Space, Z, Slash, pointer taps must NOT toggle pause/sound or move flippers
    for (const code of ['Escape', 'KeyP', 'KeyS', 'Space', 'KeyZ', 'Slash', 'ArrowLeft', 'ArrowRight']) {
      const prevented = fireKey(code);
      assert.equal(prevented, false, `input.js must not intercept ${code} while modal is open`);
    }
    for (const fn of playListeners.pointerdown || []) {
      fn({ pointerId: 1, clientX: 60, clientY: 500 });
    }
    assert.equal(pauseToggles, 0, 'Pause must not toggle while modal is open');
    assert.equal(soundToggles, 0, 'Sound must not toggle while modal is open');
    assert.equal(nudges, 0, 'Nudge must not fire while modal is open');
    const inp = ctrl.readInput();
    assert.equal(inp.left, false);
    assert.equal(inp.right, false);
    assert.equal(inp.pull, false);

    // On end card: Escape leaves initials picker open & usable, typing P and S enters letters, Enter commits & saves
    const picker = { chars: ['A', 'A', 'A'], slot: 0, open: true, pendingSave: true };
    const escRes = handleInitialsKey(picker, 'Escape');
    assert.equal(escRes.handled, true);
    assert.equal(escRes.commit, false);
    assert.equal(picker.open, true, 'Escape must keep end card open');

    handleInitialsKey(picker, 'p');
    handleInitialsKey(picker, 's');
    handleInitialsKey(picker, 'w');
    assert.deepEqual(picker.chars, ['P', 'S', 'W'], 'P and S must enter into initials slots cleanly');
    const enterRes = handleInitialsKey(picker, 'Enter');
    assert.equal(enterRes.commit, true, 'Enter must commit initials');
    const saved = insertTopScore([], { initials: picker.chars.join(''), score: 18500 });
    assert.equal(saved.rank, 0);
    assert.equal(saved.list[0].initials, 'PSW');
    assert.equal(saved.list[0].score, 18500);

    // Once modal closes, P and S work normally again
    modalOpen = false;
    fireKey('KeyP');
    fireKey('KeyS');
    assert.equal(pauseToggles, 1);
    assert.equal(soundToggles, 1);

    ctrl.destroy();
  } finally {
    globalThis.window = origWin;
    globalThis.document = origDoc;
  }
});

test('finaleStart emits no duplicate multiballStart, finale timeout does not raise cycle, Atlas R4 ignores start fire, and non-counting missions work', () => {
  // 1. finaleStart must NOT emit duplicate multiballStart (no double fanfare)
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    const g = createGame(tableId, 'classic', { seed: 9 });
    g.missions.rankIndex = 4;
    g.missions.completedRanks = 5;
    g.missions.phase = 'readyStart';
    g.frameEvents = [];
    g.notifyMissionEvent({ kind: 'scoop', id: TABLE_MISSIONS[tableId].modeStartScoop });
    assert.equal(
      g.frameEvents.filter((e) => e.kind === 'finaleStart').length,
      1,
      `${tableId}: finaleStart must emit once`,
    );
    assert.equal(
      g.frameEvents.filter((e) => e.kind === 'multiballStart').length,
      0,
      `${tableId}: finaleStart must NOT push duplicate multiballStart`,
    );
  }

  // 2. Finale timeout must NOT raise cycle multiplier
  const msFin = createMissionState('lantern', 'classic');
  msFin.rankIndex = 4;
  msFin.completedRanks = 5;
  msFin.phase = 'finale';
  msFin.timer = 10;
  const endRes = stepMissionTimers(msFin, 12, true);
  assert.equal(endRes.type, 'finaleEnd');
  assert.equal(msFin.cycle, 1, 'Finale timeout must NOT increment cycle multiplier');
  assert.equal(endRes.nextCycle, 1);

  // 3. Atlas rank 4 real-game test: telescope fire from scoop visit that started rank 4 must NOT count
  {
    const g = createGame('atlas', 'classic', { seed: 12 });
    const sc = g.world.geo.scoops[0];
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.missions.rankIndex = 2; // rank 3 done -> readyStart for rank 4
    g.missions.completedRanks = 3;
    g.missions.phase = 'readyStart';
    b.x = sc.x;
    b.y = sc.y;
    b.vx = 0;
    b.vy = 0;
    for (let i = 0; i < Math.round(0.35 / STEP); i++) {
      g.frameEvents = [];
      stepFixed(g, {});
    }
    assert.equal(g.missions.rankIndex, 3, 'Scoop entry should start Atlas rank 4');
    assert.equal(g.missions.phase, 'active');
    // Fire THAT same ball from Telescope
    for (let i = 0; i < 6; i++) {
      g.frameEvents = [];
      stepFixed(g, { left: i < 2 });
    }
    assert.equal(g.tableState.telescopeFiredCount, 1, 'Telescope should have fired');
    assert.equal(g.missions.progress, 0, 'Telescope fire that started Atlas rank 4 must NOT count toward rank 4');
  }

  // 4. Distinct Rank 1 across all three tables
  const r1Sigs = ['lantern', 'tide', 'atlas'].map((id) => TABLE_MISSIONS[id].ranks[0].goalShots.join('+'));
  assert.equal(new Set(r1Sigs).size, 3, `Rank 1 must differ on all 3 tables, got ${r1Sigs.join(', ')}`);

  // 5. Non-counting missions: Lantern R3 timed combo (2 orbits in 10 s), Tide R4 alternating orbits, Atlas R3 alternating ramps
  {
    // Lantern R3: 1 orbit, wait > 10 s -> combo resets to 0; then 2 orbits within 10 s -> completes
    const msL = createMissionState('lantern', 'calm');
    msL.rankIndex = 2;
    msL.target = TABLE_MISSIONS.lantern.ranks[2].target;
    handleMissionEvent(msL, { kind: 'orbit', side: 'left' });
    assert.equal(msL.progress, 1);
    assert.ok(msL.comboTimer > 9);
    stepMissionTimers(msL, 11, true);
    assert.equal(msL.progress, 0, 'Lantern R3 combo must reset after 10 s window expires');
    handleMissionEvent(msL, { kind: 'orbit', side: 'left' });
    stepMissionTimers(msL, 4, true);
    const doneL = handleMissionEvent(msL, { kind: 'orbit', side: 'right' });
    assert.equal(doneL && doneL.type, 'missionComplete');

    // Tide R4: hitting left orbit twice must NOT complete; left then right completes
    const msT = createMissionState('tide', 'classic');
    msT.rankIndex = 3;
    msT.target = TABLE_MISSIONS.tide.ranks[3].target;
    handleMissionEvent(msT, { kind: 'orbit', side: 'left' });
    assert.equal(msT.progress, 1);
    const dupT = handleMissionEvent(msT, { kind: 'orbit', side: 'left' });
    assert.equal(dupT, null, 'Tide R4 must not count duplicate same-side orbit');
    assert.equal(msT.progress, 1);
    const doneT = handleMissionEvent(msT, { kind: 'orbit', side: 'right' });
    assert.equal(doneT && doneT.type, 'missionComplete');

    // Atlas R3: hitting cometRamp twice must NOT complete; cometRamp then orreryRamp completes
    const msA = createMissionState('atlas', 'classic');
    msA.rankIndex = 2;
    msA.target = TABLE_MISSIONS.atlas.ranks[2].target;
    handleMissionEvent(msA, { kind: 'ramp', id: 'cometRamp' });
    assert.equal(msA.progress, 1);
    assert.deepEqual(getActiveGoalShots(msA), ['orreryRamp'], 'Atlas R3 must light only remaining ramp');
    const dupA = handleMissionEvent(msA, { kind: 'ramp', id: 'cometRamp' });
    assert.equal(dupA, null, 'Atlas R3 must not count same ramp twice');
    const doneA = handleMissionEvent(msA, { kind: 'ramp', id: 'orreryRamp' });
    assert.equal(doneA && doneA.type, 'missionComplete');
  }
});

test('Escape and P close Pause, Settings, and Help (resuming play from Pause) while gameover stays protected', () => {
  // 1. Pure handleModalKey checks
  for (const modal of ['pause', 'settings', 'help']) {
    assert.deepEqual(handleModalKey(modal, 'Escape'), { close: true }, `Escape should close ${modal}`);
    assert.deepEqual(handleModalKey(modal, 'KeyP'), { close: true }, `P should close ${modal}`);
    assert.deepEqual(handleModalKey(modal, 'KeyS'), { close: false }, `S must not close ${modal}`);
  }
  for (const code of ['Escape', 'KeyP', 'KeyS']) {
    assert.deepEqual(handleModalKey('gameover', code), { close: false }, `${code} must never close gameover`);
  }

  // 2. Wired createInput behavior across Pause/Settings/Help and Gameover
  const winListeners = Object.create(null);
  const mockPlay = {
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 390, height: 800 }),
    setPointerCapture() {},
  };
  const origWin = globalThis.window;
  const origDoc = globalThis.document;
  globalThis.window = {
    addEventListener(type, fn) {
      (winListeners[type] ||= []).push(fn);
    },
    removeEventListener() {},
  };
  globalThis.document = { addEventListener() {}, removeEventListener() {}, hidden: false };
  try {
    let activeModal = null;
    let paused = false;
    let soundToggles = 0;

    const closeModal = () => {
      activeModal = null;
      paused = false;
    };

    const ctrl = createInput(mockPlay, {
      isModalOpen: () => activeModal !== null,
      getActiveModal: () => activeModal,
      onDismissModal: closeModal,
      isGameActive: () => !paused && activeModal === null,
      isPlungerReady: () => false,
      onPauseToggle: () => {
        if (!activeModal) {
          activeModal = 'pause';
          paused = true;
        }
      },
      onSoundToggle: () => {
        if (!activeModal) soundToggles++;
      },
    });

    const fireKey = (code) => {
      let prevented = false;
      for (const fn of winListeners.keydown || []) {
        fn({
          code,
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          repeat: false,
          preventDefault() {
            prevented = true;
          },
        });
      }
      return prevented;
    };

    // Pause opens with Escape, closes & resumes play with Escape; same with P
    fireKey('Escape');
    assert.equal(activeModal, 'pause');
    assert.equal(paused, true);
    assert.equal(fireKey('Escape'), true);
    assert.equal(activeModal, null);
    assert.equal(paused, false, 'Escape on Pause must resume play');

    fireKey('KeyP');
    assert.equal(activeModal, 'pause');
    assert.equal(fireKey('KeyP'), true);
    assert.equal(activeModal, null);
    assert.equal(paused, false, 'P on Pause must resume play');

    // Settings and Help close with Escape and P
    for (const modal of ['settings', 'help']) {
      for (const key of ['Escape', 'KeyP']) {
        activeModal = modal;
        assert.equal(fireKey(key), true);
        assert.equal(activeModal, null, `${key} must close ${modal}`);
      }
    }

    // End card (gameover) stays protected: Escape, P, S never close it or toggle sound
    activeModal = 'gameover';
    paused = true;
    for (const key of ['Escape', 'KeyP', 'KeyS']) {
      assert.equal(fireKey(key), false, `${key} must not be intercepted on gameover`);
      assert.equal(activeModal, 'gameover', `${key} must leave gameover open`);
    }
    assert.equal(soundToggles, 0, 'S must not toggle sound on gameover');

    ctrl.destroy();
  } finally {
    globalThis.window = origWin;
    globalThis.document = origDoc;
  }
});

test('finale mode: lasts >= 30 s in classic unless last ball drains, jackpots stack x1/x1.5/x2, timeout gives no cycle bonus, calm has no timer and ends on 6 jackpots or drain', () => {
  assert.equal(formatFinaleSummary('en', 4, 120000), 'Finale: 4 jackpots, 120,000');
  assert.equal(formatFinaleSummary('en', 1, 3500), 'Finale: 1 jackpot, 3,500');
  assert.equal(formatFinaleSummary('nl', 4, 120000), 'Finale: 4 jackpots, 120.000');

  for (const tableId of ['lantern', 'tide', 'atlas']) {
    const def = TABLE_MISSIONS[tableId];
    const script = SCRIPTED_EVENTS[tableId];

    // 1. Classic Finale: 40 s timer, ~10 s ball saver, lasts >= 30 s even across non-last ball drain, jackpots stack
    const gClassic = createGame(tableId, 'classic', { seed: 42 });
    gClassic.world.plungerBall = null;
    gClassic.phase = 'playing';
    gClassic.ballSaverLeft = 0;
    gClassic.missions.rankIndex = 4;
    gClassic.missions.completedRanks = 5;
    gClassic.missions.phase = 'readyStart';
    gClassic.notifyMissionEvent(script.modeStart);

    assert.equal(gClassic.missions.phase, 'finale');
    assert.equal(gClassic.missions.timer, FINALE_CLASSIC_DURATION);
    assert.ok(gClassic.missions.timer >= 30, `${tableId}: classic finale timer must be >= 30 s`);
    assert.ok(gClassic.ballSaverLeft >= 9.5, `${tableId}: finale must arm ~10 s ball saver`);

    // Stacking jackpots: x1, x1.5, x2
    const jps = [];
    for (let k = 0; k < 3; k++) {
      gClassic.frameEvents = [];
      gClassic.notifyMissionEvent(script.finaleShot);
      const ev = gClassic.frameEvents.find((e) => e.kind === 'finaleJackpot');
      assert.ok(ev, `${tableId}: finale shot ${k + 1} must award finaleJackpot`);
      jps.push(ev.jackpot);
    }
    assert.deepEqual(jps, [3500, 5250, 7000], `${tableId}: jackpots must stack x1, x1.5, x2`);
    assert.equal(gClassic.missions.phase, 'finale', `${tableId}: finale must still be running after 3 jackpots`);

    // After 30 s of play, finale is STILL running (>= 30 s duration)
    stepMissionTimers(gClassic.missions, 30, true);
    assert.equal(gClassic.missions.phase, 'finale', `${tableId}: classic finale must still run at 30 s`);

    // Draining ball 1 (not last ball) after ball saver expires does NOT end classic finale
    gClassic.ballSaverLeft = 0;
    if (gClassic.tableState.multiballSaverLeft) gClassic.tableState.multiballSaverLeft = 0;
    gClassic.world.balls = gClassic.world.balls.slice(0, 1);
    gClassic.pendingLaunches = 0;
    gClassic.world.balls[0].x = 254;
    gClassic.world.balls[0].y = DRAIN_Y + 8;
    gClassic.world.balls[0].vy = 400;
    stepFixed(gClassic, {});
    assert.equal(gClassic.missions.phase, 'finale', `${tableId}: losing non-last ball must not end classic finale`);

    // Finish remaining 10 s -> finale ends, emits summary, raises cycle to 2
    gClassic.frameEvents = [];
    const endRes = stepMissionTimers(gClassic.missions, 11, true);
    assert.equal(endRes.type, 'finaleEnd');
    assert.equal(endRes.jackpots, 3);
    assert.equal(endRes.totalScore, 3500 + 5250 + 7000);
    assert.equal(gClassic.missions.cycle, 2, `${tableId}: >= 1 jackpot must raise cycle multiplier`);

    // 2. Classic Finale timeout with 0 jackpots does NOT reward cycle multiplier
    const msZero = createMissionState(tableId, 'classic');
    msZero.rankIndex = 4;
    msZero.completedRanks = 5;
    msZero.phase = 'readyStart';
    handleMissionEvent(msZero, script.modeStart);
    const zeroEnd = stepMissionTimers(msZero, FINALE_CLASSIC_DURATION + 1, true);
    assert.equal(zeroEnd.type, 'finaleEnd');
    assert.equal(zeroEnd.jackpots, 0);
    assert.equal(msZero.cycle, 1, `${tableId}: 0-jackpot timeout must not raise cycle`);

    // 3. Calm Finale: NO timer; ends after 6 jackpots
    const msCalm6 = createMissionState(tableId, 'calm');
    msCalm6.rankIndex = 4;
    msCalm6.completedRanks = 5;
    msCalm6.phase = 'readyStart';
    handleMissionEvent(msCalm6, script.modeStart);
    assert.equal(msCalm6.timer, null, `${tableId}: calm finale must have no timer`);
    stepMissionTimers(msCalm6, 120, true);
    assert.equal(msCalm6.phase, 'finale', `${tableId}: calm finale must never time out`);
    for (let k = 0; k < FINALE_CALM_JACKPOTS - 1; k++) {
      const r = handleMissionEvent(msCalm6, script.finaleShot);
      assert.equal(r.ended, null);
      assert.equal(msCalm6.phase, 'finale');
    }
    const lastJp = handleMissionEvent(msCalm6, script.finaleShot);
    assert.ok(lastJp.ended && lastJp.ended.type === 'finaleEnd', `${tableId}: calm finale must end on 6th jackpot`);
    assert.equal(msCalm6.phase, 'active');
    assert.equal(msCalm6.cycle, 2);

    // 4. Calm Finale: ends when ball drains (after finale ball saver expires)
    const gCalmDrain = createGame(tableId, 'calm', { seed: 44 });
    gCalmDrain.world.plungerBall = null;
    gCalmDrain.phase = 'playing';
    gCalmDrain.missions.rankIndex = 4;
    gCalmDrain.missions.completedRanks = 5;
    gCalmDrain.missions.phase = 'readyStart';
    gCalmDrain.notifyMissionEvent(script.modeStart);
    gCalmDrain.notifyMissionEvent(script.finaleShot); // collect 1 jackpot
    gCalmDrain.ballSaverLeft = 0;
    if (gCalmDrain.tableState.multiballSaverLeft) gCalmDrain.tableState.multiballSaverLeft = 0;
    gCalmDrain.world.balls = gCalmDrain.world.balls.slice(0, 1);
    gCalmDrain.pendingLaunches = 0;
    gCalmDrain.world.balls[0].x = 254;
    gCalmDrain.world.balls[0].y = DRAIN_Y + 8;
    gCalmDrain.world.balls[0].vy = 400;
    gCalmDrain.frameEvents = [];
    stepFixed(gCalmDrain, {});
    assert.equal(gCalmDrain.missions.phase, 'active', `${tableId}: calm drain after saver must end finale`);
    assert.equal(gCalmDrain.missions.cycle, 2, `${tableId}: calm finale drain after 1 jackpot raises cycle`);
    assert.ok(
      gCalmDrain.frameEvents.some((e) => e.kind === 'finaleSummary' && e.jackpots === 1),
      `${tableId}: calm finale end must emit finaleSummary`,
    );
  }
});
