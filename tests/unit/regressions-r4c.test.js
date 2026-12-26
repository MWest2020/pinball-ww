import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STEP,
  R,
  DRAIN_Y,
  computeSubsteps,
  stepPhysics,
  closestOnSeg,
} from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import {
  TABLE_MISSIONS,
  FINALE_CALM_JACKPOTS,
  createMissionState,
  handleMissionEvent,
  getMissionHudInfo,
  formatMissionBadge,
} from '../../web/js/missions.js';
import {
  LITTLE_DOOR,
  R_SHRUNK,
  R_NORMAL,
  R_GROWN,
  WHITE_RABBIT_IDS,
  resetAliceSizes,
  isLittleDoorLit,
} from '../../web/js/tables/alice.js';
import { getAliceSizeRingArc, TEA_PARTY_SEATS } from '../../web/js/tables/alice-draw.js';
import { createInput } from '../../web/js/input.js';
import { createAudio } from '../../web/js/audio.js';
import { createHaptics } from '../../web/js/haptics.js';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

// 1a. Garden trap: ball inside the little-door alcove must never be grown or snapped to r=14
test('1a: Garden alcove protects ball from instant reset (3rd lock/multiball, finale start) and regrowth', () => {
  // Path 1: resetAliceSizes(game, true) (3rd lock / multiball start)
  {
    const g = createGame('alice', 'calm', { seed: 10 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.r = R_SHRUNK;
    b.targetR = R_SHRUNK;
    b.x = LITTLE_DOOR.gardenSensor.x;
    b.y = LITTLE_DOOR.gardenSensor.y;
    b.vx = 0;
    b.vy = 0;

    resetAliceSizes(g, true);
    assert.ok(b.r <= R_SHRUNK + 0.5, `resetAliceSizes must not snap alcove ball to 14, got r=${b.r}`);
    assert.equal(b.targetR, R_SHRUNK, 'Alcove ball must keep targetR=R_SHRUNK after resetAliceSizes');

    // Ball must be able to exit the alcove cleanly
    runSteps(g, Math.round(4.0 / STEP));
    const dx = b.x - LITTLE_DOOR.cx;
    const dy = b.y - LITTLE_DOOR.cy;
    const along = dx * LITTLE_DOOR.ux + dy * LITTLE_DOOR.uy;
    assert.ok(along < -6, `Alcove ball must exit after multiball reset, stuck at along=${along.toFixed(1)}`);
  }

  // Path 2: Finale start while ball is inside Garden alcove
  {
    const g = createGame('alice', 'calm', { seed: 11 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.r = R_SHRUNK;
    b.targetR = R_SHRUNK;
    b.x = LITTLE_DOOR.gardenSensor.x;
    b.y = LITTLE_DOOR.gardenSensor.y;
    b.vx = 0;
    b.vy = 0;
    g.missions.rankIndex = 4;
    g.missions.completedRanks = 5;
    g.missions.phase = 'readyStart';

    g.notifyMissionEvent({ kind: 'scoop', id: 'hatterScoop' });
    assert.equal(g.missions.phase, 'finale');
    assert.ok(b.r <= R_SHRUNK + 0.5, `Finale start must not snap alcove ball to 14, got r=${b.r}`);
    assert.equal(b.targetR, R_SHRUNK, 'Alcove ball must keep targetR=R_SHRUNK on finale start');
  }

  // Path 3: Regrowing ball between 10.6 and 14 inside alcove must target R_SHRUNK until out
  {
    const g = createGame('alice', 'calm', { seed: 12 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.r = 11.8;
    b.targetR = R_NORMAL;
    b.x = LITTLE_DOOR.gardenSensor.x;
    b.y = LITTLE_DOOR.gardenSensor.y;
    b.vx = 0;
    b.vy = 0;

    runSteps(g, 10);
    assert.equal(b.targetR, R_SHRUNK, `Regrowing ball inside alcove must target R_SHRUNK, got targetR=${b.targetR}`);
    assert.ok(b.r < 11.8, `Regrowing ball inside alcove must shrink, not grow, got r=${b.r}`);
  }
});

// 1b. Alice x2 grown scoring per ball, not table-wide; door light from actual ball radii
test('1b: Alice x2 grown scoring is per-ball and door light reflects actual ball radii', () => {
  const g = createGame('alice', 'classic', { seed: 20 });
  const bGrown = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  bGrown.gate = true;
  bGrown.r = R_GROWN;
  bGrown.targetR = R_GROWN;
  g.tableState.sizeMode = 'grown';
  g.tableState.sizeTimer = 15;

  // Add a second normal ball (r=14)
  const bNormal = { ...bGrown, id: bGrown.id + 100, r: R_NORMAL, targetR: R_NORMAL, cool: Object.create(null) };
  g.world.balls.push(bNormal);

  // Bumper with normal ball must score 1x (54), NOT 2x (108)
  const s0 = g.score;
  g.tableEntry.onEvent(g, { kind: 'bumper', index: 0, ballId: bNormal.id }, (p) => g.addScore(p), () => {});
  assert.equal(g.score - s0, 54, `Normal ball must score 1x (54) even when another ball is grown, got ${g.score - s0}`);

  // Bumper with grown ball must score 2x (108)
  const s1 = g.score;
  g.tableEntry.onEvent(g, { kind: 'bumper', index: 0, ballId: bGrown.id }, (p) => g.addScore(p), () => {});
  assert.equal(g.score - s1, 108, `Grown ball must score 2x (108), got ${g.score - s1}`);

  // Door light from actual ball radii: shrunk ball + grown ball (ts.sizeMode='grown') => door IS lit
  bNormal.r = R_SHRUNK;
  bNormal.targetR = R_SHRUNK;
  assert.equal(isLittleDoorLit(g), true, 'Door must be lit when any ball has r=10 even if sizeMode is grown');

  // No shrunk ball (all r=14) even if ts.sizeMode='shrunk' => door is NOT lit
  bNormal.r = R_NORMAL;
  bNormal.targetR = R_NORMAL;
  bGrown.r = R_NORMAL;
  bGrown.targetR = R_NORMAL;
  g.tableState.sizeMode = 'shrunk';
  assert.equal(isLittleDoorLit(g), false, 'Door must NOT be lit when no ball has shrunk radius');
});

// 1c. Alice Trial 2-ball finale ball saver
test('1c: Alice Trial 2-ball finale saves a drained ball during its 10 s saver', () => {
  const g = createGame('alice', 'classic', { seed: 30 });
  const bInit = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  bInit.gate = true;
  bInit.x = 254;
  bInit.y = 420;
  bInit.vx = 0;
  bInit.vy = -200;
  g.ballSaverLeft = 0;
  g.missions.rankIndex = 4;
  g.missions.completedRanks = 5;
  g.missions.phase = 'readyStart';

  g.notifyMissionEvent({ kind: 'scoop', id: 'hatterScoop' });
  assert.equal(g.missions.phase, 'finale');
  assert.equal(g.tableState.multiball, true, 'Alice Trial must enable multiball flag');
  assert.ok(g.tableState.multiballSaverLeft >= 9.5, 'Alice Trial must arm ~10 s multiball saver');

  // Let the 2nd Trial ball launch
  runSteps(g, Math.round(0.6 / STEP));
  assert.equal(g.world.balls.length, 2, 'Alice Trial must launch a 2nd ball');

  // Drain 1 of the 2 balls well within the 10 s saver
  const b0 = g.world.balls[0];
  b0.layer = 0;
  b0.scoopId = null;
  b0.x = 254;
  b0.y = DRAIN_Y + 8;
  b0.vy = 400;
  g.frameEvents = [];
  const ev = stepFixed(g, {});
  assert.equal(g.ballsSaved, 1, 'Draining 1 of 2 balls during Alice Trial 10 s saver must save the ball');
  assert.ok(ev.some((e) => e.kind === 'ballSaved'), 'Must emit ballSaved event');

  runSteps(g, Math.round(0.6 / STEP));
  assert.equal(g.world.balls.length, 2, 'Saved Trial ball must relaunch back to 2 balls');
});

// 1d. readyStart HUD shows the NEXT rank's title, not the one just finished (all tables)
test('1d: readyStart HUD displays the NEXT rank title on all four tables', () => {
  for (const tableId of ['lantern', 'tide', 'atlas', 'alice']) {
    const def = TABLE_MISSIONS[tableId];
    const ms = createMissionState(tableId, 'classic');
    for (let r = 0; r < 4; r++) {
      ms.rankIndex = r;
      ms.completedRanks = r + 1;
      ms.phase = 'readyStart';
      const hud = getMissionHudInfo(ms);
      assert.equal(
        hud.titleKey,
        def.ranks[r + 1].titleKey,
        `${tableId} after rank ${r + 1}: readyStart HUD must show rank ${r + 2} title (${def.ranks[r + 1].titleKey}), got ${hud.titleKey}`,
      );
      assert.equal(hud.rank, r + 2);
    }
    ms.rankIndex = 4;
    ms.completedRanks = 5;
    ms.phase = 'readyStart';
    assert.equal(getMissionHudInfo(ms).titleKey, def.finale.titleKey);
  }
});

// 1e. Cheshire spot on Alice rank 2 step 0 must not light the door while the ball cannot fit
test('1e: Cheshire Grin spot on Alice Rank 2 step 0 shrinks the ball so it can fit through the Little Door', () => {
  const g = createGame('alice', 'calm', { seed: 40 });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  b.r = R_NORMAL;
  b.targetR = R_NORMAL;
  g.missions.rankIndex = 1; // Rank 2 ("Drink Me")
  g.missions.progress = 0;
  g.missions.target = 2;
  g.tableState.cheshireTimer = 3.0;

  g.tableEntry.onEvent(g, { kind: 'rollover', id: 'cheshire', x: 244, y: 234, ballId: b.id }, (p) => g.addScore(p), () => {});
  assert.equal(g.missions.progress, 1, 'Cheshire spot must advance Rank 2 to step 1');
  assert.equal(b.targetR, R_SHRUNK, 'Cheshire spot on Rank 2 step 0 must shrink the ball');

  // After 0.5 s transition, ball is physically small enough for the Little Door
  b.x = 254;
  b.y = 500;
  b.vx = 0;
  b.vy = 0;
  runSteps(g, Math.round(0.5 / STEP));
  assert.ok(b.r <= R_SHRUNK + 0.2, `Ball should finish shrinking to r=10, got ${b.r}`);
  assert.equal(isLittleDoorLit(g), true);
});

// 1f. r=17 ramp entry clipping: maxOff must include rail thickness
test('1f: r=17 ball entering mushroom ramp at edge has zero clipping into rail thickness', () => {
  const g = createGame('alice', 'classic', { seed: 50 });
  const ramp = g.world.geo.rampsById.mushroomShrink;
  const p0 = ramp.pts[0];
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  b.r = R_GROWN;
  b.targetR = R_GROWN;

  // Aim straight up right near the outer edge of the ramp mouth
  b.x = p0[0] + ramp.halfWidth - 1;
  b.y = p0[1] + 2;
  b.vx = 0;
  b.vy = -700;

  const ev = stepPhysics(g.world, {}, () => 0.5);
  assert.ok(ev.some((e) => e.kind === 'rampEnter'), 'Ball should enter mushroomShrink ramp');
  assert.equal(b.layer, 1);

  const railT = ramp.segs[0].t;
  const maxAllowedOff = ramp.halfWidth - railT - R_GROWN;
  assert.ok(
    Math.abs(b.x - p0[0]) <= maxAllowedOff + 0.1,
    `r=17 ramp entry offset |${(b.x - p0[0]).toFixed(2)}| must be <= ${maxAllowedOff} (halfWidth - railT - br)`,
  );
  for (const s of ramp.segs.slice(0, 4)) {
    const c = closestOnSeg(b.x, b.y, s.a[0], s.a[1], s.b[0], s.b[1]);
    const dist = Math.hypot(b.x - c.x, b.y - c.y);
    assert.ok(
      dist >= R_GROWN + s.t - 0.5,
      `r=17 ball clipped into rail on entry: dist=${dist.toFixed(2)} < ${R_GROWN + s.t}`,
    );
  }
});

// 1g. Finale jackpot audio plays once per jackpot (no duplicate jackpot + finaleJackpot sound)
test('1g: Finale jackpot emits no duplicate jackpot event and plays jackpot audio once per frame', () => {
  const scripts = {
    lantern: { kind: 'ramp', id: 'bridgeRamp' },
    tide: { kind: 'ramp', id: 'kelpRamp' },
    atlas: { kind: 'ramp', id: 'orreryRamp' },
    alice: { kind: 'ramp', id: 'mushroomShrink' },
  };
  for (const [tableId, shot] of Object.entries(scripts)) {
    const g = createGame(tableId, 'classic', { seed: 60 });
    g.missions.phase = 'finale';
    g.missions.rankIndex = 4;
    g.missions.completedRanks = 5;
    g.frameEvents = [];
    g.notifyMissionEvent(shot);
    assert.equal(
      g.frameEvents.filter((e) => e.kind === 'finaleJackpot').length,
      1,
      `${tableId}: must emit finaleJackpot once`,
    );
    assert.equal(
      g.frameEvents.filter((e) => e.kind === 'jackpot').length,
      0,
      `${tableId}: finaleJackpot must NOT also emit duplicate jackpot event`,
    );
  }

  // Even when a multiball jackpot + finaleJackpot happen in the same frame, audio plays jackpot fanfare ONCE
  const origWin = globalThis.window;
  let oscStarts = 0;
  class FakeAudioContext {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.state = 'running';
      this.destination = {};
    }
    createGain() {
      return {
        gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
    createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: { value: 1000, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} },
        Q: { value: 1 },
        connect() {},
      };
    }
    createBuffer(ch, len) {
      return { getChannelData: () => new Float32Array(len) };
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: { value: 440, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() {
          oscStarts++;
        },
        stop() {},
      };
    }
  }
  globalThis.window = { AudioContext: FakeAudioContext };
  try {
    const audio = createAudio(true);
    audio.unlock();
    oscStarts = 0;
    audio.handleEvents([{ kind: 'finaleJackpot' }]);
    const singleCount = oscStarts;
    assert.ok(singleCount > 0, 'Single finaleJackpot should synthesize tones');

    oscStarts = 0;
    audio.handleEvents([{ kind: 'jackpot' }, { kind: 'finaleJackpot' }]);
    assert.equal(
      oscStarts,
      singleCount,
      `Combined jackpot + finaleJackpot in one frame must play once (${singleCount} oscs), got ${oscStarts}`,
    );
  } finally {
    globalThis.window = origWin;
  }
});

// 1h. Classic finale and last-ball drain behave consistently with calm
test('1h: Classic last-ball drain cleanly ends active Finale (consistent with Calm drain cleanup)', () => {
  const shots = {
    lantern: { kind: 'ramp', id: 'bridgeRamp' },
    tide: { kind: 'ramp', id: 'kelpRamp' },
    atlas: { kind: 'ramp', id: 'orreryRamp' },
    alice: { kind: 'ramp', id: 'mushroomGrow' },
  };
  for (const [tableId, shot] of Object.entries(shots)) {
    const g = createGame(tableId, 'classic', { seed: 70 });
    g.world.plungerBall = null;
    g.phase = 'playing';
    g.ballNumber = g.totalBalls; // last ball of classic game
    g.missions.rankIndex = 4;
    g.missions.completedRanks = 5;
    g.missions.phase = 'readyStart';
    g.notifyMissionEvent({ kind: 'scoop', id: TABLE_MISSIONS[tableId].modeStartScoop });
    assert.equal(g.missions.phase, 'finale');

    g.notifyMissionEvent(shot); // 1 jackpot (may grant extra ball -> set ballNumber to totalBalls after)
    g.ballNumber = g.totalBalls;
    g.ballSaverLeft = 0;
    if (g.tableState.multiballSaverLeft) g.tableState.multiballSaverLeft = 0;
    g.world.balls = g.world.balls.slice(0, 1);
    g.pendingLaunches = 0;
    g.world.balls[0].layer = 0;
    g.world.balls[0].scoopId = null;
    g.world.balls[0].x = 254;
    g.world.balls[0].y = DRAIN_Y + 8;
    g.world.balls[0].vy = 400;

    g.frameEvents = [];
    stepFixed(g, {});
    assert.equal(g.phase, 'gameover', `${tableId}: last-ball drain must reach gameover`);
    assert.equal(g.missions.phase, 'active', `${tableId}: last-ball drain must conclude Finale via endFinale`);
    assert.equal(g.missions.cycle, 2, `${tableId}: last-ball finale end after 1 jackpot updates cycle`);
    assert.ok(
      g.frameEvents.some((e) => e.kind === 'finaleSummary' && e.jackpots === 1),
      `${tableId}: last-ball finale end must emit finaleSummary`,
    );
  }
});

// 1i. Escape/P auto-repeat must not flicker Pause (ignore e.repeat)
test('1i: Escape and P keydown with repeat:true do not toggle or flicker Pause', () => {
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
    let openCount = 0;
    let closeCount = 0;

    const ctrl = createInput(mockPlay, {
      isModalOpen: () => activeModal !== null,
      getActiveModal: () => activeModal,
      onDismissModal: () => {
        activeModal = null;
        closeCount++;
      },
      isGameActive: () => activeModal === null,
      isPlungerReady: () => false,
      onPauseToggle: () => {
        activeModal = 'pause';
        openCount++;
      },
    });

    const fire = (code, repeat) => {
      for (const fn of winListeners.keydown || []) {
        fn({
          code,
          ctrlKey: false,
          metaKey: false,
          altKey: false,
          repeat,
          preventDefault() {},
        });
      }
    };

    for (const code of ['Escape', 'KeyP']) {
      activeModal = null;
      openCount = 0;
      closeCount = 0;

      // Initial press opens pause
      fire(code, false);
      assert.equal(activeModal, 'pause');
      assert.equal(openCount, 1);

      // Auto-repeat events while held must NOT close/reopen Pause
      for (let i = 0; i < 6; i++) fire(code, true);
      assert.equal(activeModal, 'pause', `${code} repeat:true must not flicker Pause closed`);
      assert.equal(openCount, 1);
      assert.equal(closeCount, 0);

      // Fresh press closes pause
      fire(code, false);
      assert.equal(activeModal, null);
      assert.equal(closeCount, 1);

      // Auto-repeat events while closed must NOT reopen Pause
      for (let i = 0; i < 6; i++) fire(code, true);
      assert.equal(activeModal, null, `${code} repeat:true must not reopen Pause`);
      assert.equal(openCount, 1);
    }

    ctrl.destroy();
  } finally {
    globalThis.window = origWin;
    globalThis.document = origDoc;
  }
});

// 1k. Rank 2 "Drink Me" combo window tied to shrink timer, and no countdown-looking ring in calm
test('1k: Alice Rank 2 Drink Me stays active for full 30 s Calm shrink and Calm size ring is non-countdown', () => {
  const g = createGame('alice', 'calm', { seed: 80 });
  const b = g.world.balls[0];
  const fSpec = g.world.geo.flippers;
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  g.missions.rankIndex = 1; // Rank 2 ("Drink Me")
  g.missions.progress = 0;
  g.missions.target = 2;

  // Cradle ball on left flipper so it stays in real play cleanly
  g.world.flippers.left.a = fSpec.up;
  g.world.flippers.left.up = true;
  b.x = fSpec.pivots.left.x + 28;
  b.y = fSpec.pivots.left.y - 45;
  b.vx = 0;
  b.vy = 0;

  // Trigger mushroomShrink -> starts 30 s Calm shrink + advances Rank 2 to step 1
  g.tableEntry.onEvent(g, { kind: 'ramp', id: 'mushroomShrink', x: 210, y: 294, ballId: b.id }, (p) => g.addScore(p), () => {});
  g.notifyMissionEvent({ kind: 'ramp', id: 'mushroomShrink', x: 210, y: 294, ballId: b.id });
  assert.equal(g.missions.progress, 1);
  assert.equal(getMissionHudInfo(g.missions).comboTimer, null, 'Calm Rank 2 must not display a countdown timer');

  // Advance 22 s (> old 20 s hardcoded comboWindow, < 30 s Calm shrink) -> must STILL be shrunk and at progress 1!
  runSteps(g, Math.round(22 / STEP), { left: true });
  assert.equal(g.tableState.sizeMode, 'shrunk', 'Calm shrink must still be active at 22 s');
  assert.equal(g.missions.progress, 1, 'Calm Rank 2 must NOT reset at 20 s while ball is still shrunk');

  // Advance another 9 s (past 30 s) -> shrink expires and Rank 2 resets to 0
  runSteps(g, Math.round(9 / STEP), { left: true });
  assert.equal(g.tableState.sizeMode, 'normal', 'Calm shrink should finish after 30 s');
  assert.equal(g.missions.progress, 0, 'Rank 2 should reset once shrink expires');

  // Calm size ring is a full non-countdown circle; Classic sweeps with remaining fraction
  assert.equal(getAliceSizeRingArc('calm', 0.35), Math.PI * 2, 'Calm mode size ring must not sweep like a countdown');
  assert.ok(Math.abs(getAliceSizeRingArc('classic', 0.35) - Math.PI * 2 * 0.35) < 1e-6);
});

// 1l. r4a-opus findings: computeSubsteps flipLen, 6th calm finale jackpot count, haptics bypass & stop, finale badge
test('1l: computeSubsteps flipLen, 6th calm jackpot count, haptics rate-limit bypass & stop, finale badge next multiplier', () => {
  // 1. computeSubsteps uses the table's flipper length
  const balls = [{ x: 200, y: 500, vx: 0, vy: 0, r: R, scoopId: null }];
  const flippers = { left: { a: 0, w: -36 }, right: { a: 0, w: 0 } };
  const nShort = computeSubsteps(balls, flippers, STEP, 60);
  const nLong = computeSubsteps(balls, flippers, STEP, 130);
  assert.ok(nLong > nShort, `computeSubsteps must scale with flipLen (60->${nShort}, 130->${nLong})`);

  // 2. 6th calm finale jackpot event reports jackpotCount=6 and nextMult=4 (not 0/1)
  const ms = createMissionState('lantern', 'calm');
  ms.rankIndex = 4;
  ms.completedRanks = 5;
  ms.phase = 'readyStart';
  handleMissionEvent(ms, { kind: 'scoop', id: 'lanternLock' });
  let lastRes = null;
  for (let i = 0; i < FINALE_CALM_JACKPOTS; i++) {
    lastRes = handleMissionEvent(ms, { kind: 'ramp', id: 'bridgeRamp' });
  }
  assert.equal(lastRes.jackpotCount, 6, `6th calm finale jackpot must report jackpotCount=6, got ${lastRes.jackpotCount}`);
  assert.equal(lastRes.nextMult, 4, `6th calm finale jackpot must report nextMult=4, got ${lastRes.nextMult}`);

  // 3. Jackpot/finale haptics bypass 70 ms rate limit, and stop() invokes navigator.vibrate(0)
  const calls = [];
  let clock = 1000;
  const h = createHaptics({
    enabled: true,
    nav: { vibrate: (p) => calls.push(p) },
    now: () => clock,
  });
  assert.equal(h.handleEvents([{ kind: 'bumper' }], { phase: 'playing' }), true);
  clock += 15; // < 70 ms rate limit
  assert.equal(h.handleEvents([{ kind: 'bumper' }], { phase: 'playing' }), false, 'Low-priority bumper stays rate-limited');
  assert.equal(h.handleEvents([{ kind: 'jackpot' }], { phase: 'playing' }), true, 'jackpot must bypass rate limit');
  clock += 15;
  assert.equal(h.handleEvents([{ kind: 'finaleJackpot' }], { phase: 'playing' }), true, 'finaleJackpot must bypass rate limit');
  clock += 15;
  assert.equal(h.handleEvents([{ kind: 'finaleStart' }], { phase: 'playing' }), true, 'finaleStart must bypass rate limit');
  assert.equal(h.stop(), true);
  assert.equal(calls[calls.length - 1], 0, 'h.stop() must call navigator.vibrate(0)');

  // 4. Finale badge shows next jackpot multiplier (x1.5 after 1 jackpot, NOT "1x")
  const badge0 = formatMissionBadge({ phase: 'finale', progress: 0, target: null, timer: 40, comboTimer: null });
  const badge1 = formatMissionBadge({ phase: 'finale', progress: 1, target: null, timer: 32, comboTimer: null });
  const badge2 = formatMissionBadge({ phase: 'finale', progress: 2, target: null, timer: 25, comboTimer: null });
  assert.ok(badge1.includes('1.5'), `After 1 jackpot, classic finale badge must show next mult 1.5, got "${badge1}"`);
  assert.ok(!badge1.startsWith('1×'), `Classic finale badge must not read "1×", got "${badge1}"`);
  assert.ok(badge2.includes('2') && badge2.includes('25 s'), `After 2 jackpots badge must show ×2 · 25 s, got "${badge2}"`);
  assert.ok(badge0.includes('40 s'), `Initial finale badge must include timer, got "${badge0}"`);
});

// 2 & 3. Alice layout & story geometry invariants: wireforms clear of bumpers & Little Door,
// Little Door ~26 u blocking r=14, White Rabbit 3 positions really apart, 4 tea-party teacup seats
test('2 & 3: Alice wireforms clear bumpers and Little Door, ~26 u door gap, White Rabbit spread apart, 4 teacup seats', () => {
  const g = createGame('alice', 'classic', { seed: 1 });
  const geo = g.world.geo;

  // Little Door clear gap ~26 u (passes r=10=20 u, still blocks r=14=28 u)
  const postDist = Math.hypot(
    LITTLE_DOOR.rightPost[0] - LITTLE_DOOR.leftPost[0],
    LITTLE_DOOR.rightPost[1] - LITTLE_DOOR.leftPost[1],
  );
  const clearGap = postDist - 2 * LITTLE_DOOR.postR;
  assert.ok(
    clearGap >= 25.5 && clearGap < 27.5,
    `Little Door clear gap must be ~26 u (blocking r=14=28 u), got ${clearGap.toFixed(2)} u`,
  );

  // Ramp wireforms 0% overlap with all 3 bumpers
  const bumpers = geo.circles.filter((c) => c.kind === 'bumper');
  assert.equal(bumpers.length, 3);
  for (const bp of bumpers) {
    for (const ramp of geo.ramps) {
      for (const rail of [ramp.leftRail, ramp.rightRail]) {
        for (let i = 0; i < rail.length - 1; i++) {
          const c = closestOnSeg(bp.x, bp.y, rail[i][0], rail[i][1], rail[i + 1][0], rail[i + 1][1]);
          const clearance = Math.hypot(bp.x - c.x, bp.y - c.y) - bp.r - 2.7;
          assert.ok(
            clearance > 0,
            `Bumper ${bp.id} overlaps ${ramp.id} wireform rail (clearance=${clearance.toFixed(1)} u)`,
          );
        }
      }
    }
  }

  // Ramp wireforms 0% overlap with Little Door posts, alcove, and funnel
  const doorPts = [
    LITTLE_DOOR.leftPost,
    LITTLE_DOOR.rightPost,
    LITTLE_DOOR.leftBack,
    LITTLE_DOOR.rightBack,
    LITTLE_DOOR.leftFunnel,
    LITTLE_DOOR.rightFunnel,
  ];
  for (const pt of doorPts) {
    for (const ramp of geo.ramps) {
      for (const rail of [ramp.leftRail, ramp.rightRail]) {
        for (let i = 0; i < rail.length - 1; i++) {
          const c = closestOnSeg(pt[0], pt[1], rail[i][0], rail[i][1], rail[i + 1][0], rail[i + 1][1]);
          const clearance = Math.hypot(pt[0] - c.x, pt[1] - c.y) - 4.0 - 2.7;
          assert.ok(
            clearance > 0,
            `Little Door overlaps ${ramp.id} wireform rail (clearance=${clearance.toFixed(1)} u)`,
          );
        }
      }
    }
  }

  // White Rabbit 3 positions really apart (>= 150 u pairwise)
  const wrMids = WHITE_RABBIT_IDS.map((id) => {
    const tg = geo.standTargets.find((t) => t.id === id);
    assert.ok(tg, `Missing White Rabbit target ${id}`);
    return [(tg.a[0] + tg.b[0]) * 0.5, (tg.a[1] + tg.b[1]) * 0.5];
  });
  for (let i = 0; i < wrMids.length; i++) {
    for (let j = i + 1; j < wrMids.length; j++) {
      const d = Math.hypot(wrMids[i][0] - wrMids[j][0], wrMids[i][1] - wrMids[j][1]);
      assert.ok(d >= 150, `White Rabbit positions ${i} and ${j} must be >= 150 u apart, got ${d.toFixed(1)} u`);
    }
  }

  // 4 Tea-Party teacup inserts matching Rank 4
  assert.equal(TEA_PARTY_SEATS.length, 4);
});
