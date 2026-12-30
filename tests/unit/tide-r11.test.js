import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  STEP,
  VMAX,
  R,
  XC,
  XL,
  LANE_X,
  DRAIN_Y,
  ARCH,
  closestOnSeg,
  createRng,
  isOutside,
  stepPhysics,
  flipperLine,
} from '../../web/js/physics.js';
import { createGame, stepFixed, triggerNudge, formatMiniBoardHud, getGameSnapshot } from '../../web/js/game.js';
import { endFinale } from '../../web/js/missions.js';
import { createRenderer, STAGE_TABLE_CONFIG, STAGE_IMG_MAX_DECODED, MINI_BOARD_RENDERERS } from '../../web/js/render.js';
import {
  TIDE_TABLE,
  TIDE_STAGE_BGS,
  TIDE_CHAR_PORTRAITS,
  TIDE_SPRITES,
  OKTO_CLAM,
  GROTTO_KNOCKS_REQUIRED,
  GROTTO_DURATION_S,
  GROTTO_TASKS_REQUIRED,
  GROTTO_ANEMONE_HITS,
  GROTTO_SHOAL_TASK_HITS,
  GROTTO_COMPLETE_BONUS,
  GROTTO_SHOAL_IDS,
  GROTTO_SHELL_ID,
  GROTTO_EXIT_KICK,
  TIDE_CHATTER_COOL_S,
  GROTTO_KNOCKS_MAX,
  GROTTO_KNOCKS_STEP,
  GROTTO_REENTRY_COOL_S,
  GROTTO_FIRST_TASKS_REQUIRED,
  GROTTO_SAVE_S,
  GROTTO_FEED,
  CLAM_HIT_KNOCKS,
  getGrottoKnocksNeeded,
  getTideBackgroundStage,
  countGrottoTasksDone,
} from '../../web/js/tables/tide.js';
import {
  drawTideDynamic,
  drawTideGrottoDynamic,
  drawTideGrottoBumperBody,
  drawTideStageBackdrop,
  getShoalFishSprites,
  getTamarPose,
  getTideGlazeFor,
  TIDE_STAGE_GLAZE,
  TAMAR_GLIDE,
  PIM_RIDE,
} from '../../web/js/tables/tide-draw.js';
import { STRINGS, t } from '../../web/js/i18n.js';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

function makePlayingTide(seed = 4001, mode = 'classic') {
  const g = createGame('tide', mode, { seed });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  b.ridingLaunch = false;
  b.x = 254;
  b.y = 480;
  b.vx = 0;
  b.vy = 0;
  return g;
}

function enterGrotto(g) {
  const res = g.enterMiniBoard('grotto', { holdPos: { x: 156, y: 466 } });
  runSteps(g, Math.round(0.75 / STEP), {});
  return res;
}

function cameoKeys(ts) {
  const keys = [];
  if (ts.cameo.active) keys.push(ts.cameo.active.textKey);
  for (const c of ts.cameo.queue) keys.push(c.textKey);
  return keys;
}

function makeMockCtx(rec = null) {
  const grad = { addColorStop() {} };
  const noop = () => {};
  let tx = 0;
  let ty = 0;
  const stack = [];
  return new Proxy(
    {
      globalAlpha: 1,
      shadowBlur: 0,
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
      createLinearGradient() {
        if (rec) rec.gradCalls++;
        return grad;
      },
      createRadialGradient() {
        if (rec) rec.gradCalls++;
        return grad;
      },
      save() {
        stack.push([tx, ty]);
      },
      restore() {
        const prev = stack.length ? stack.pop() : [0, 0];
        tx = prev[0];
        ty = prev[1];
      },
      translate(dx, dy) {
        tx += dx;
        ty += dy;
      },
      measureText: (s) => ({ width: String(s || '').length * 7 }),
      fillText(text, x, y) {
        if (rec && rec.texts) rec.texts.push({ text: String(text), x: x + tx, y: y + ty });
      },
      drawImage(img, x, y, w, h) {
        if (rec) {
          rec.drawImages.push({ img, x, y, w, h, cx: tx + x + (w || 0) * 0.5, cy: ty + y + (h || 0) * 0.5 });
        }
      },
      ellipse() {
        if (rec) rec.ellipses = (rec.ellipses || 0) + 1;
      },
    },
    {
      get(target, prop) {
        return prop in target ? target[prop] : noop;
      },
      set(target, prop, val) {
        if (prop === 'shadowBlur' && val > 0 && rec) rec.shadowBlurUsed = true;
        target[prop] = val;
        return true;
      },
    },
  );
}

function withFakeDom(fn) {
  const origDoc = globalThis.document;
  const origImg = globalThis.Image;
  const mainRec = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], texts: [] };
  const loadedUrls = [];
  class FakeCanvas {
    constructor(isMain = false) {
      this.width = 390;
      this.height = 844;
      this.style = {};
      this._ctx = makeMockCtx(isMain ? mainRec : null);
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
    }
    get src() {
      return this._src;
    }
    set src(val) {
      this._src = val;
      if (val) loadedUrls.push(val);
      if (val && typeof this.onload === 'function') this.onload();
    }
  }
  globalThis.document = { createElement: () => new FakeCanvas(false) };
  globalThis.Image = FakeImage;
  try {
    return fn({ FakeCanvas, mainRec, loadedUrls });
  } finally {
    globalThis.document = origDoc;
    globalThis.Image = origImg;
  }
}

test('R11 tide #1: six stage backgrounds follow the story (rank 1..5 -> stage 1..5, finale -> 6), wired into the shared stage path', () => {
  assert.equal(TIDE_STAGE_BGS.length, 6);
  const ms = { phase: 'active', rankIndex: 0 };
  for (let r = 0; r < 5; r++) {
    ms.rankIndex = r;
    assert.equal(getTideBackgroundStage(ms), r);
    ms.phase = 'readyStart';
    assert.equal(getTideBackgroundStage(ms), r, 'readyStart keeps the current stage');
    ms.phase = 'active';
  }
  ms.phase = 'finale';
  assert.equal(getTideBackgroundStage(ms), 5);
  assert.equal(getTideBackgroundStage(null), 0);

  const cfg = STAGE_TABLE_CONFIG.tide;
  assert.ok(cfg, 'STAGE_TABLE_CONFIG must declare tide');
  assert.equal(cfg.urls, TIDE_STAGE_BGS);
  assert.equal(cfg.charUrls, TIDE_CHAR_PORTRAITS);
  assert.equal(cfg.spriteUrls, TIDE_SPRITES);
  assert.equal(TIDE_TABLE.fieldImg, 'img/field-tide-2.webp', 'the old field stays as the loading/failure fallback');
  assert.ok(MINI_BOARD_RENDERERS['tide:grotto']);

  // Calm glaze: per stage, strongest on the pale shallows
  assert.equal(TIDE_STAGE_GLAZE.length, 6);
  assert.ok(TIDE_STAGE_GLAZE[0] >= 0.5 && TIDE_STAGE_GLAZE[1] >= 0.5, 'pale stages 1-2 need a strong glaze');
  for (let i = 0; i < 6; i++) {
    assert.equal(getTideGlazeFor({ src: `http://x/${TIDE_STAGE_BGS[i]}` }), TIDE_STAGE_GLAZE[i]);
  }
});

test('R11 tide #2: renderer cross-fades stages via the cached stage canvas, caps decoded images, falls back to field-tide-2, reduced motion cuts instantly, zero gradients/shadowBlur in steady frames', () => {
  withFakeDom(({ FakeCanvas, mainRec, loadedUrls }) => {
    const r = createRenderer(new FakeCanvas(true));
    r.resize(390, 844);
    const g = makePlayingTide(4010);
    r.render(g, 0.016, 'en');
    assert.ok(loadedUrls.includes(TIDE_STAGE_BGS[0]));
    assert.equal(r.getStageBgStats().stageIndex, 0);
    r.render(g, 0.016, 'en');
    const s0 = r.getStageBgStats();
    mainRec.gradCalls = 0;
    for (let f = 0; f < 4; f++) r.render(g, 0.016, 'en');
    const s1 = r.getStageBgStats();
    assert.equal(s1.bakes, s0.bakes, 'steady frames must not re-bake');
    assert.equal(s1.cachedBlits, s0.cachedBlits + 4);
    assert.equal(mainRec.gradCalls, 0, 'no per-frame gradients on steady frames');
    assert.equal(mainRec.shadowBlurUsed, false);

    for (let rank = 1; rank <= 4; rank++) {
      g.missions.rankIndex = rank;
      r.render(g, 0.016, 'en');
      assert.ok(r.getStageBgStats().fade < 1, `rank ${rank + 1} must cross-fade`);
      r.render(g, 1.0, 'en');
      assert.equal(r.getStageBgStats().fade, 1);
      assert.equal(r.getStageBgStats().stageIndex, rank);
      assert.ok(r.getStageBgStats().decodedCount <= STAGE_IMG_MAX_DECODED);
    }
    g.missions.phase = 'finale';
    r.render(g, 0.016, 'en');
    r.render(g, 1.0, 'en');
    assert.equal(r.getStageBgStats().stageIndex, 5);
    assert.ok(loadedUrls.includes(TIDE_STAGE_BGS[5]));
    assert.ok(r.getStageBgStats().decodedCount <= STAGE_IMG_MAX_DECODED);
    assert.ok(loadedUrls.includes(TIDE_SPRITES.turtle));
    assert.ok(loadedUrls.includes(TIDE_SPRITES.clam));
    assert.ok(loadedUrls.includes(TIDE_CHAR_PORTRAITS.tamar), 'the game-start cameo loads Tamar');

    const rr = createRenderer(new FakeCanvas(false));
    rr.setReducedMotion(true);
    rr.resize(390, 844);
    const g2 = makePlayingTide(4011);
    rr.render(g2, 0.016, 'en');
    g2.missions.rankIndex = 2;
    rr.render(g2, 0.016, 'en');
    assert.equal(rr.getStageBgStats().fade, 1);
    assert.equal(rr.getStageBgStats().liveComposites, 0);

    // Grotto: cross-fade in (normal motion), instant cut (reduced motion)
    g.missions.phase = 'active';
    enterGrotto(g);
    r.render(g, 0.016, 'en');
    assert.ok(r.getStageBgStats().fade < 1);
    r.render(g, 0.5, 'en');
    assert.equal(r.getStageBgStats().miniKey, 'grotto');
    assert.ok(loadedUrls.includes('img/tide/mini-tide-grotto.webp'));
    enterGrotto(g2);
    rr.render(g2, 0.016, 'en');
    assert.equal(rr.getStageBgStats().fade, 1);
    assert.equal(rr.getStageBgStats().liveComposites, 0);
  });

  const rec = { gradCalls: 0, shadowBlurUsed: false, drawImages: [] };
  const fieldImg = { src: 'http://x/img/field-tide-2.webp', naturalWidth: 768, naturalHeight: 1344 };
  drawTideStageBackdrop(makeMockCtx(rec), TIDE_TABLE, null, fieldImg, 1);
  assert.ok(rec.drawImages.some((d) => d.img === fieldImg));
  assert.equal(rec.shadowBlurUsed, false);
});

test('R11 tide #3: story cameos at game start, every rank start, High Tide, finale start and finale won; occasional lines rate-limited; one at a time on the apron', () => {
  const g = makePlayingTide(4020);
  const ts = g.tableState;
  assert.equal(ts.cameo.active.textKey, 'cameo.tide.start');
  assert.equal(ts.cameo.active.char, 'tamar');

  const expected = { 2: 'cameo.tide.rank2', 3: 'cameo.tide.rank3', 4: 'cameo.tide.rank4', 5: 'cameo.tide.rank5' };
  for (let rank = 2; rank <= 5; rank++) {
    g.missions.phase = 'readyStart';
    g.missions.rankIndex = rank - 2;
    ts.seenRankIndex = rank - 2;
    g.notifyMissionEvent({ kind: 'scoop', id: 'tidePool' });
    assert.equal(g.missions.rankIndex, rank - 1);
    runSteps(g, 1, {});
    assert.ok(cameoKeys(ts).includes(expected[rank]), `rank ${rank} start must queue ${expected[rank]}`);
  }
  assert.ok(ts.cameo.queue.length <= 6, 'queue stays bounded');

  const g2 = makePlayingTide(4021);
  g2.tableState.cameo.active = null;
  g2.tableState.tideLevel = 2;
  g2.tableEntry.onEvent(g2, { kind: 'orbit', side: 'left' }, (p) => g2.addScore(p), () => {});
  assert.equal(g2.tableState.highTide, true);
  assert.ok(cameoKeys(g2.tableState).includes('cameo.tide.highTide'));

  const g3 = makePlayingTide(4022);
  g3.tableState.cameo.active = null;
  g3.missions.phase = 'readyStart';
  g3.missions.rankIndex = 4;
  g3.tableState.seenRankIndex = 4;
  g3.notifyMissionEvent({ kind: 'scoop', id: 'tidePool' });
  assert.equal(g3.missions.phase, 'finale');
  runSteps(g3, 1, {});
  assert.ok(cameoKeys(g3.tableState).includes('cameo.tide.finaleStart'));
  g3.missions.finaleRunJackpots = 2;
  endFinale(g3.missions);
  runSteps(g3, 1, {});
  const won = [g3.tableState.cameo.active, ...g3.tableState.cameo.queue].find((c) => c && c.textKey === 'cameo.tide.finaleWon');
  assert.ok(won && won.chars.includes('tamar') && won.chars.includes('pim'));

  const g4 = makePlayingTide(4023);
  g4.tableState.cameo.active = null;
  g4.missions.phase = 'finale';
  runSteps(g4, 1, {});
  g4.missions.finaleRunJackpots = 0;
  endFinale(g4.missions);
  runSteps(g4, 1, {});
  assert.ok(cameoKeys(g4.tableState).includes('cameo.tide.finaleCalm'));
  assert.equal(cameoKeys(g4.tableState).includes('cameo.tide.finaleWon'), false);

  const g5 = makePlayingTide(4024);
  const ts5 = g5.tableState;
  ts5.cameo.active = null;
  const add = (p) => g5.addScore(p);
  g5.tableEntry.onEvent(g5, { kind: 'lanesComplete' }, add, () => {});
  assert.ok(cameoKeys(ts5).includes('cameo.tide.current'));
  ts5.cameo.active = null;
  ts5.cameo.queue.length = 0;
  g5.tableEntry.onEvent(g5, { kind: 'lanesComplete' }, add, () => {});
  assert.equal(cameoKeys(ts5).includes('cameo.tide.current'), false, 'second flip within the cooldown stays quiet');
  assert.ok(ts5.chatterCool > TIDE_CHATTER_COOL_S - 0.1, 'cooldown armed');
  ts5.chatterCool = 3 * STEP; // the cooldown decays in real play only
  runSteps(g5, 5, {});
  assert.equal(ts5.chatterCool, 0);
  ts5.cameo.active = null;
  ts5.cameo.queue.length = 0;
  ts5.grottoLit = false;
  ts5.clamKnocks = 0;
  g5.tableEntry.onEvent(g5, { kind: 'lanesComplete' }, add, () => {});
  assert.ok(cameoKeys(ts5).includes('cameo.tide.current'), 'after the cooldown a line may play again');

  for (const k of Object.keys(STRINGS.en).filter((x) => x.startsWith('cameo.tide.'))) {
    assert.ok(STRINGS.nl[k], `nl missing ${k}`);
    assert.match(STRINGS.en[k], /^(Tamar|Pim|Okto): /);
    assert.match(STRINGS.nl[k], /^(Tamar|Pim|Okto): /);
  }
});

test('R11 tide #4: top side: knocks on Okto\'s clam (a hit counts 2, a Current flip 1; 4 then +2 per visit) light the grotto at the Tide Pool; the grotto spots a rank step', () => {
  const g = makePlayingTide(4030);
  const ts = g.tableState;
  const b = g.world.balls[0];
  const add = (p) => g.addScore(p);
  const labels = [];
  const emit = (k) => labels.push(k);

  const clam = g.world.geo.circles.find((c) => c.kind === 'targetCircle' && c.targetId === OKTO_CLAM.id);
  assert.ok(clam && clam.y < 333, 'the clam must sit in the upper third');

  const jp0 = ts.jackpotValue;
  g.tableEntry.onEvent(g, { kind: 'target', id: OKTO_CLAM.id, bank: OKTO_CLAM.bank, ballId: b.id }, add, emit);
  assert.equal(ts.clamKnocks, CLAM_HIT_KNOCKS, 'a direct clam hit knocks twice');
  assert.ok(ts.jackpotValue > jp0, 'a direct knock also grows the Tide Jackpot');
  assert.ok(labels.includes('label.clamKnock'));
  g.tableEntry.onEvent(g, { kind: 'lanesComplete' }, add, emit);
  assert.equal(ts.clamKnocks, CLAM_HIT_KNOCKS + 1, 'a Current flip knocks once');
  assert.equal(ts.grottoLit, false);
  g.tableEntry.onEvent(g, { kind: 'target', id: OKTO_CLAM.id, bank: OKTO_CLAM.bank, ballId: b.id }, add, emit);
  assert.equal(ts.clamKnocks, GROTTO_KNOCKS_REQUIRED);
  assert.equal(ts.grottoLit, true);
  assert.ok(labels.includes('label.grottoLit'));
  assert.ok(cameoKeys(ts).includes('cameo.tide.grottoLit'));

  // A physical hit on the clam emits a target event and knocks
  const gp = makePlayingTide(4031);
  const bp = gp.world.balls[0];
  bp.x = OKTO_CLAM.x;
  bp.y = OKTO_CLAM.y + 60;
  bp.vx = 0;
  bp.vy = -900;
  const evs = runSteps(gp, 40, {});
  assert.ok(evs.some((e) => e.kind === 'target' && e.id === OKTO_CLAM.id));
  assert.equal(gp.tableState.clamKnocks, CLAM_HIT_KNOCKS);

  // Rank tie-in: Rank 2 (Shifting Current, 0/1) -> enter via the lit Tide Pool -> complete -> rank completes
  g.missions.phase = 'active';
  g.missions.rankIndex = 1;
  g.missions.progress = 0;
  g.missions.target = 1;
  ts.seenRankIndex = 1;
  const pool = g.world.geo.scoops[0];
  b.x = pool.x;
  b.y = pool.y;
  b.vx = 0;
  b.vy = 0;
  b.scoopCool = 0;
  const entryEvs = runSteps(g, Math.round(0.9 / STEP), {});
  assert.ok(entryEvs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'grotto'));
  assert.equal(ts.grottoLit, false);
  assert.equal(ts.clamKnocks, 0);
  assert.equal(ts.grottoEntries, 1);
  assert.ok(cameoKeys(ts).includes('cameo.tide.grottoEnter'));
  const mb = g.miniBoard;
  mb.def.onEvent(g, mb, { kind: 'scoop', id: 'pearlClam' }, add, emit);
  mb.def.onEvent(g, mb, { kind: 'target', id: GROTTO_SHELL_ID, bank: 'grottoShell' }, add, emit);
  for (let h = 0; h < GROTTO_ANEMONE_HITS; h++) mb.def.onEvent(g, mb, { kind: 'bumper', index: h % 2 }, add, emit);
  assert.equal(mb.state.completed, true);
  assert.equal(g.miniBoard.exitReason, 'complete');
  runSteps(g, Math.round(0.75 / STEP), {});
  assert.equal(g.miniBoard, null);
  assert.equal(ts.grottoCompletions, 1);
  assert.equal(g.missions.phase, 'readyStart', 'grotto completion spots the Shifting Current step');
  assert.ok(cameoKeys(ts).includes('cameo.tide.grottoComplete'));

  // After a visit: a 20 s re-entry cooldown (knocks do not count), then one more knock is needed (max 5)
  assert.ok(ts.grottoCool > GROTTO_REENTRY_COOL_S - 0.5 && ts.grottoCool <= GROTTO_REENTRY_COOL_S);
  g.tableEntry.onEvent(g, { kind: 'target', id: OKTO_CLAM.id, bank: OKTO_CLAM.bank, ballId: b.id }, add, emit);
  assert.equal(ts.clamKnocks, 0, 'no knocks during the cooldown');
  ts.grottoCool = 0;
  assert.equal(getGrottoKnocksNeeded(ts), GROTTO_KNOCKS_REQUIRED + GROTTO_KNOCKS_STEP);
  for (let k = 0; k < 2; k++) {
    g.tableEntry.onEvent(g, { kind: 'target', id: OKTO_CLAM.id, bank: OKTO_CLAM.bank, ballId: b.id }, add, emit);
  }
  assert.equal(ts.grottoLit, false);
  g.tableEntry.onEvent(g, { kind: 'target', id: OKTO_CLAM.id, bank: OKTO_CLAM.bank, ballId: b.id }, add, emit);
  assert.equal(ts.grottoLit, true);
  ts.grottoEntries = 9;
  assert.equal(getGrottoKnocksNeeded(ts), GROTTO_KNOCKS_MAX);

  // Rank 4 (Rising Swell, alternate orbits): the grotto spots the missing side
  const g4 = makePlayingTide(4032);
  g4.missions.rankIndex = 3;
  g4.missions.target = 2;
  g4.missions.progress = 1;
  g4.missions.hitKeys = ['left'];
  g4.tableState.seenRankIndex = 3;
  enterGrotto(g4);
  const mb4 = g4.miniBoard;
  const a4 = (p) => g4.addScore(p);
  mb4.def.onEvent(g4, mb4, { kind: 'scoop', id: 'pearlClam' }, a4, () => {});
  mb4.def.onEvent(g4, mb4, { kind: 'target', id: GROTTO_SHELL_ID, bank: 'grottoShell' }, a4, () => {});
  for (const id of GROTTO_SHOAL_IDS.slice(0, GROTTO_SHOAL_TASK_HITS)) {
    g4.world.dropTargets[id] = true;
    mb4.def.onEvent(g4, mb4, { kind: 'dropTarget', id, bank: 'grottoShoal' }, a4, () => {});
  }
  runSteps(g4, Math.round(0.75 / STEP), {});
  assert.equal(g4.missions.phase, 'readyStart', 'grotto spots the right orbit for Rising Swell');

  // Every rank stays completable directly (the grotto only spots)
  const g5 = makePlayingTide(4033);
  g5.missions.rankIndex = 2;
  g5.missions.target = 1;
  g5.notifyMissionEvent({ kind: 'ramp', id: 'kelpRamp' });
  assert.equal(g5.missions.phase, 'readyStart');
});

test('R11 tide #5: grotto declaration, identical lower flippers, exact freeze/restore, HUD en+nl, held-flipper exit and the 2.5 s return save', () => {
  const g = makePlayingTide(4040);
  const mainGeo = g.world.geo;
  const mbDef = TIDE_TABLE.miniBoards.grotto;
  assert.equal(mbDef.durationS, GROTTO_DURATION_S);
  assert.ok(GROTTO_DURATION_S >= 35 && GROTTO_DURATION_S <= 40);
  assert.equal(GROTTO_TASKS_REQUIRED, 3);
  assert.equal(mbDef.returnBallSaveS, 2.5);
  assert.equal(mbDef.bg, 'img/tide/mini-tide-grotto.webp');

  g.score = 3456;
  g.topLanes = [true, false, true];
  g.skillActive = false;
  g.skillLane = 2;
  g.ballSaverLeft = 0.3;
  const ts = g.tableState;
  ts.currentDir = -1;
  ts.tideLevel = 2;
  ts.jackpotValue = 3450;
  ts.outlaneCurrentLit = true;
  ts.outlaneCurrentTimer = 2.1;
  ts.chatterCool = 5.5;
  g.missions.rankIndex = 2;
  g.missions.progress = 0;
  g.missions.hintTimer = 4.4;
  g.missions.playTime = 21.0;
  g.missions.timer = 33.3;
  ts.seenRankIndex = 2;
  const frozenTs = () => JSON.stringify({ ...ts, cameo: null, grottoEntries: 0, grottoLit: false, clamKnocks: 0, toldGrottoEnter: false });
  const before = frozenTs();
  const msBefore = JSON.stringify(g.missions);

  assert.equal(enterGrotto(g), 'entering');
  assert.equal(g.miniBoard.phase, 'active');
  const miniGeo = g.world.geo;
  assert.equal(miniGeo.isMiniBoard, true);
  assert.equal(miniGeo.hasOutlanes, false);
  assert.deepEqual(miniGeo.flippers, mainGeo.flippers, 'grotto flippers must equal Tide flippers exactly');

  const hudEn = formatMiniBoardHud(g, 'en', t);
  const hudNl = formatMiniBoardHud(g, 'nl', t);
  assert.ok(hudEn.titleText.includes('Grotto') && hudEn.goalText.includes('2 of 4') && hudEn.goalText.includes('(0/2)') && hudEn.badgeText.endsWith(' s'));
  assert.ok(hudNl.titleText.includes('parelgrot') && hudNl.goalText.includes('2 van 4') && hudNl.goalText.includes('(0/2)'));
  assert.equal(g.miniBoard.state.tasksRequired, GROTTO_FIRST_TASKS_REQUIRED);

  const mbBall = g.world.balls[0];
  g.world.flippers.left.a = miniGeo.flippers.up;
  g.world.flippers.left.up = true;
  mbBall.x = miniGeo.flippers.pivots.left.x + 26;
  mbBall.y = miniGeo.flippers.pivots.left.y - 44;
  mbBall.vx = 0;
  mbBall.vy = 0;
  runSteps(g, Math.round(2.0 / STEP), { left: true });
  g.addScore(500);
  assert.equal(frozenTs(), before, 'Tide table state frozen inside the grotto');
  assert.equal(JSON.stringify(g.missions), msBefore, 'missions frozen inside the grotto');
  assert.ok(getGameSnapshot(g).miniBoard.id === 'grotto');

  g.miniBoard.timeLeft = 0.05;
  const exitEvs = [];
  for (let i = 0; i < Math.round(1.0 / STEP) && g.miniBoard; i++) exitEvs.push(...runSteps(g, 1, { left: true }));
  assert.ok(exitEvs.some((e) => e.kind === 'miniBoardExit' && e.id === 'grotto' && e.reason === 'timer'));
  assert.equal(exitEvs.some((e) => e.kind === 'flip' || e.kind === 'laneShift'), false, 'held flipper: no spurious flip');
  assert.equal(g.world.geo, mainGeo);
  assert.equal(g.score, 3456 + 500);
  assert.deepEqual(g.topLanes, [true, false, true]);
  assert.equal(g.skillLane, 2);
  assert.equal(ts.currentDir, -1);
  assert.equal(ts.jackpotValue, 3450);
  assert.equal(ts.outlaneCurrentTimer, 2.1);
  assert.equal(g.missions.timer, 33.3);
  assert.ok(g.ballSaverLeft >= 2.2);
  assert.ok(cameoKeys(ts).includes('cameo.tide.grottoTimer'));

  const gs = makePlayingTide(4041);
  gs.ballSaverLeft = 0;
  enterGrotto(gs);
  gs.miniBoard.timeLeft = 0.03;
  const sEvs = runSteps(gs, Math.round(3.0 / STEP), {});
  assert.ok(sEvs.some((e) => e.kind === 'miniBoardExit'));
  assert.equal(gs.drains, 0);
  assert.equal(gs.ballNumber, 1);
});

test('R11 tide #6: ball conservation on timer, drain and complete exits with the deterministic left-inlane return', () => {
  for (const reason of ['timer', 'drain', 'complete']) {
    const g = makePlayingTide(4050 + reason.length);
    g.enterMiniBoard('grotto', { holdPos: { x: 156, y: 466 } });
    let entered = false;
    let exited = null;
    let triggered = false;
    for (let step = 0; step < Math.round(4.0 / STEP); step++) {
      g.frameEvents = [];
      const ev = stepFixed(g, {});
      assert.equal(g.world.balls.length, 1, `${reason} step ${step}: exactly one ball`);
      for (const e of ev) {
        if (e.kind === 'miniBoardEnter' && e.id === 'grotto') entered = true;
        if (e.kind === 'miniBoardExit' && e.id === 'grotto') exited = e.reason;
      }
      if (entered && !triggered && g.miniBoard && g.miniBoard.phase === 'active') {
        triggered = true;
        const b = g.world.balls[0];
        if (reason === 'timer') g.miniBoard.timeLeft = 0.04;
        else if (reason === 'drain') {
          b.x = XC;
          b.y = DRAIN_Y + 6;
          b.vx = 0;
          b.vy = 320;
        } else {
          const add = (p) => g.addScore(p);
          const mb = g.miniBoard;
          mb.def.onEvent(g, mb, { kind: 'scoop', id: 'pearlClam' }, add, () => {});
          mb.def.onEvent(g, mb, { kind: 'target', id: GROTTO_SHELL_ID, bank: 'grottoShell' }, add, () => {});
          for (let h = 0; h < GROTTO_ANEMONE_HITS; h++) mb.def.onEvent(g, mb, { kind: 'bumper', index: h % 2 }, add, () => {});
        }
      }
      if (exited) {
        const bo = g.world.balls[0];
        assert.equal(bo.x, GROTTO_EXIT_KICK.x);
        assert.equal(bo.y, GROTTO_EXIT_KICK.y);
        assert.equal(bo.vx, GROTTO_EXIT_KICK.vx);
        assert.equal(bo.vy, GROTTO_EXIT_KICK.vy);
        break;
      }
    }
    assert.equal(exited, reason);
    assert.equal(g.drains, 0);
    assert.equal(g.ballNumber, 1);
    assert.equal(g.world.resets, 0);
  }
  const gc = makePlayingTide(4059);
  enterGrotto(gc);
  const s0 = gc.score;
  const mb = gc.miniBoard;
  const add = (p) => gc.addScore(p);
  mb.def.onEvent(gc, mb, { kind: 'scoop', id: 'pearlClam' }, add, () => {});
  for (let h = 0; h < GROTTO_ANEMONE_HITS; h++) mb.def.onEvent(gc, mb, { kind: 'bumper', index: 0 }, add, () => {});
  for (const id of GROTTO_SHOAL_IDS) {
    gc.world.dropTargets[id] = true;
    if (gc.miniBoard && gc.miniBoard.phase === 'active') mb.def.onEvent(gc, mb, { kind: 'dropTarget', id, bank: 'grottoShoal' }, add, () => {});
  }
  assert.ok(gc.score >= s0 + GROTTO_COMPLETE_BONUS);
  assert.equal(countGrottoTasksDone(mb.state), GROTTO_FIRST_TASKS_REQUIRED, 'the first visit completes at 2 of 4');

  // Later visits ask for 3 of 4
  const g2 = makePlayingTide(4058);
  g2.tableState.grottoEntries = 1;
  enterGrotto(g2);
  assert.equal(g2.miniBoard.state.tasksRequired, GROTTO_TASKS_REQUIRED);
  const mb2 = g2.miniBoard;
  const add2 = (p) => g2.addScore(p);
  mb2.def.onEvent(g2, mb2, { kind: 'scoop', id: 'pearlClam' }, add2, () => {});
  mb2.def.onEvent(g2, mb2, { kind: 'target', id: GROTTO_SHELL_ID, bank: 'grottoShell' }, add2, () => {});
  assert.equal(g2.miniBoard.phase, 'active', 'two tasks are not enough on a later visit');
  for (let h = 0; h < GROTTO_ANEMONE_HITS; h++) mb2.def.onEvent(g2, mb2, { kind: 'bumper', index: 0 }, add2, () => {});
  assert.equal(g2.miniBoard.exitReason, 'complete');

  // Okto catches a draining ball during the first GROTTO_SAVE_S seconds (re-fed from the top), not after
  const gs = makePlayingTide(4057);
  enterGrotto(gs);
  const bs = gs.world.balls[0];
  bs.x = XC;
  bs.y = 900;
  bs.vx = 0;
  bs.vy = 600;
  const evs = runSteps(gs, Math.round(0.3 / STEP), {});
  assert.equal(gs.miniBoard && gs.miniBoard.phase, 'active', 'early drain is caught');
  assert.equal(evs.some((e) => e.kind === 'miniBoardExit'), false);
  assert.ok(evs.some((e) => e.kind === 'label' && e.key === 'label.grottoSave'));
  assert.equal(gs.miniBoard.state.saves, 1);
  assert.equal(gs.world.balls.length, 1);
  gs.miniBoard.state.saveLeft = 0;
  const b2 = gs.world.balls[0];
  b2.x = XC;
  b2.y = 900;
  b2.vx = 0;
  b2.vy = 600;
  const evs2 = runSteps(gs, Math.round(1.0 / STEP), {});
  assert.ok(evs2.some((e) => e.kind === 'miniBoardExit' && e.reason === 'drain'), 'after the save window a drain ends the visit');
  assert.ok(GROTTO_SAVE_S >= 8 && GROTTO_SAVE_S <= 12);
  assert.ok(GROTTO_FEED.y < 300);
});

test('R11 tide #7: deferral during the finale (consumed on the next scoop, cleared at ball end), multiball blocked inside, nudge/tilt decay', () => {
  {
    const g = makePlayingTide(4060);
    g.ballSaverLeft = 0;
    g.missions.phase = 'finale';
    g.tableState.seenPhase = 'finale';
    g.tableState.grottoLit = true;
    const pool = g.world.geo.scoops[0];
    const b = g.world.balls[0];
    b.x = pool.x;
    b.y = pool.y;
    b.scoopCool = 0;
    runSteps(g, 2, {});
    assert.equal(g.miniBoard, null);
    assert.equal(g.deferredMiniBoard && g.deferredMiniBoard.id, 'grotto');
    assert.equal(g.tableState.grottoLit, true);
    const b2 = g.world.balls[0];
    b2.scoopId = null;
    delete g.world.scoopBusy[pool.id];
    b2.x = XC;
    b2.y = DRAIN_Y + 10;
    b2.vx = 0;
    b2.vy = 300;
    g.missions.phase = 'active';
    runSteps(g, Math.round(1.6 / STEP), {});
    assert.equal(g.deferredMiniBoard, null);
    assert.equal(g.miniBoard, null);
    assert.equal(g.tableState.grottoLit, true, 'the lit grotto survives a drain');
  }
  {
    const g = makePlayingTide(4061);
    g.missions.phase = 'finale';
    g.tableState.seenPhase = 'finale';
    g.tableState.grottoLit = true;
    assert.equal(g.enterMiniBoard('grotto', { holdPos: { x: 156, y: 466 } }), 'deferred');
    g.missions.phase = 'active';
    const pool = g.world.geo.scoops[0];
    const b = g.world.balls[0];
    b.x = pool.x;
    b.y = pool.y;
    b.scoopCool = 0;
    const evs = runSteps(g, Math.round(0.9 / STEP), {});
    assert.ok(evs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'grotto'));
    assert.equal(g.deferredMiniBoard, null);
    assert.equal(g.tableState.grottoEntries, 1, 'exactly one entry');
  }
  {
    const g = makePlayingTide(4062);
    enterGrotto(g);
    assert.equal(g.isTableMultiballBlocked(), true);
    g.queueMultiball(2);
    assert.equal(g.pendingLaunches, 0);
    assert.equal(triggerNudge(g, 1), true);
    const heat0 = g.tiltHeat;
    runSteps(g, Math.round(0.4 / STEP), {});
    assert.equal(g.nudgeCool, 0);
    assert.ok(g.tiltHeat < heat0);
  }
});

test('R11 tide #8: grotto physics: VMAX walls/targets/flippers without tunnelling, speed cap, zero traps on grid drops (free and held)', () => {
  const gs = makePlayingTide(4070);
  enterGrotto(gs);
  const geo = gs.world.geo;
  const rand = createRng(4071);

  let shots = 0;
  for (let i = 0; i < geo.segs.length; i += 2) {
    const s = geo.segs[i];
    const mx = (s.a[0] + s.b[0]) * 0.5;
    const my = (s.a[1] + s.b[1]) * 0.5;
    const dx = s.b[0] - s.a[0];
    const dy = s.b[1] - s.a[1];
    const len = Math.hypot(dx, dy) || 1;
    let nx = -dy / len;
    let ny = dx / len;
    if (nx * (XC - mx) + ny * (500 - my) < 0) {
      nx = -nx;
      ny = -ny;
    }
    const gt = makePlayingTide(4100 + i);
    enterGrotto(gt);
    const b = gt.world.balls[0];
    b.x = mx + nx * (R + s.t + 18);
    b.y = my + ny * (R + s.t + 18);
    if (isOutside(b)) continue;
    b.vx = -nx * VMAX;
    b.vy = -ny * VMAX;
    shots++;
    for (let k = 0; k < 20; k++) {
      const ev = stepPhysics(gt.world, { left: k % 4 === 0, right: k % 4 === 2 }, rand);
      assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3);
      if (ev.some((e) => e.kind === 'drain')) break;
      assert.equal(isOutside(b), false, `grotto ball tunnelled seg ${s.id}`);
    }
    assert.equal(gt.world.resets, 0);
  }
  assert.ok(shots >= 25, `expected >= 25 VMAX wall shots, got ${shots}`);
  for (const o of geo.circles) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const gt = makePlayingTide(4300 + k);
      enterGrotto(gt);
      const b = gt.world.balls[0];
      b.x = o.x + Math.cos(a) * (o.r + R + 20);
      b.y = o.y + Math.sin(a) * (o.r + R + 20);
      if (isOutside(b)) continue;
      b.vx = -Math.cos(a) * VMAX;
      b.vy = -Math.sin(a) * VMAX;
      for (let s = 0; s < 20; s++) {
        stepPhysics(gt.world, {}, rand);
        assert.equal(isOutside(b), false, `grotto circle ${o.id} tunnelled`);
        assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3);
      }
    }
  }
  for (const side of ['left', 'right']) {
    for (let trial = 0; trial < 8; trial++) {
      const gt = makePlayingTide(4400 + trial);
      enterGrotto(gt);
      const b = gt.world.balls[0];
      const fs2 = gt.world.geo.flippers;
      const L = flipperLine(side, fs2.rest, fs2);
      const tp = 0.25 + (trial / 8) * 0.6;
      b.x = L.p.x + (L.q.x - L.p.x) * tp;
      b.y = L.p.y - 42;
      b.vx = 0;
      b.vy = VMAX;
      for (let k = 0; k < 20; k++) {
        const up = k >= trial % 5;
        const ev = stepPhysics(gt.world, { left: side === 'left' && up, right: side === 'right' && up }, rand);
        assert.equal(ev.some((e) => e.kind === 'drain'), false, `VMAX through grotto ${side} flipper`);
      }
    }
  }

  for (const held of [false, true]) {
    let tested = 0;
    for (let x = XL + 32; x <= LANE_X - 32; x += 48) {
      for (let y = 130; y <= 800; y += 64) {
        const a = geo.miniArch;
        if (y < a.cy && Math.hypot(x - a.cx, y - a.cy) > a.r - 24) continue;
        let overlap = false;
        for (const s of geo.segs) {
          const c = closestOnSeg(x, y, s.a[0], s.a[1], s.b[0], s.b[1]);
          if (Math.hypot(x - c.x, y - c.y) < R + s.t + 2) {
            overlap = true;
            break;
          }
        }
        for (const o of geo.circles) {
          if (Math.hypot(x - o.x, y - o.y) < R + o.r + 2) overlap = true;
        }
        if (overlap) continue;
        const gt = makePlayingTide(4500 + tested);
        enterGrotto(gt);
        tested++;
        const b = gt.world.balls[0];
        b.x = x;
        b.y = y;
        b.vx = 0;
        b.vy = 0;
        if (held) {
          gt.world.flippers.left.a = gt.world.geo.flippers.up;
          gt.world.flippers.right.a = gt.world.geo.flippers.up;
        }
        const inp = held ? { left: true, right: true } : {};
        let still = 0;
        for (let k = 0; k < Math.round(5.0 / STEP); k++) {
          gt.frameEvents = [];
          const ev = stepFixed(gt, inp);
          assert.equal(ev.some((e) => e.kind === 'autoNudge'), false, `trap autoNudge at (${x},${y}) held=${held}`);
          if (!gt.miniBoard || gt.miniBoard.phase !== 'active') break;
          const bb = gt.world.balls[0];
          if (!bb.scoopId && !bb.onFlipper && Math.hypot(bb.vx, bb.vy) < 22) {
            still += STEP;
            assert.ok(still <= 1.8, `ball trapped at (${x},${y}) held=${held}`);
          } else still = 0;
        }
        assert.equal(gt.world.resets, 0);
      }
    }
    assert.ok(tested >= 60, `expected >= 60 grid drops, got ${tested}`);
  }
});

test('R11 tide #9: main-board clam physics: VMAX from every side without tunnelling, grid drops around the clam with zero traps, launch unaffected', () => {
  const rand = createRng(4601);
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    const g = makePlayingTide(4600 + k);
    const b = g.world.balls[0];
    b.x = OKTO_CLAM.x + Math.cos(a) * (OKTO_CLAM.r + R + 22);
    b.y = OKTO_CLAM.y + Math.sin(a) * (OKTO_CLAM.r + R + 22);
    if (isOutside(b)) continue;
    b.vx = -Math.cos(a) * VMAX;
    b.vy = -Math.sin(a) * VMAX;
    for (let s = 0; s < 30; s++) {
      stepPhysics(g.world, {}, rand);
      assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3);
      assert.equal(isOutside(b), false, `clam tunnelled from angle ${k}`);
      assert.ok(Math.hypot(b.x - OKTO_CLAM.x, b.y - OKTO_CLAM.y) >= OKTO_CLAM.r + R - 3, 'ball must not pass through the clam');
    }
  }

  let tested = 0;
  for (const dir of [1, -1]) {
    for (let x = 344; x <= 470; x += 14) {
      for (let y = 120; y <= 330; y += 18) {
        if (Math.hypot(x - ARCH.cx, y - ARCH.cy) > ARCH.r - R - 10) continue;
        const g = makePlayingTide(4700 + tested);
        g.tableState.currentDir = dir;
        const geo = g.world.geo;
        let overlap = false;
        for (const s of geo.segs) {
          const c = closestOnSeg(x, y, s.a[0], s.a[1], s.b[0], s.b[1]);
          if (Math.hypot(x - c.x, y - c.y) < R + s.t + 2) overlap = true;
        }
        for (const o of geo.circles) {
          if (Math.hypot(x - o.x, y - o.y) < R + o.r + 2) overlap = true;
        }
        if (overlap) continue;
        tested++;
        const b = g.world.balls[0];
        b.x = x;
        b.y = y;
        b.vx = 0;
        b.vy = 0;
        let still = 0;
        for (let k = 0; k < Math.round(3.0 / STEP); k++) {
          g.frameEvents = [];
          const ev = stepFixed(g, {});
          assert.equal(ev.some((e) => e.kind === 'autoNudge'), false, `main-board trap near the clam at (${x},${y})`);
          const bb = g.world.balls[0];
          if (!bb || g.phase !== 'playing') break;
          if (bb.y > 360) break;
          if (!bb.scoopId && Math.hypot(bb.vx, bb.vy) < 22) {
            still += STEP;
            assert.ok(still <= 1.2, `ball stuck near the clam at (${x},${y}) dir=${dir}`);
          } else still = 0;
        }
        assert.equal(g.world.resets, 0);
      }
    }
  }
  assert.ok(tested >= 80, `expected >= 80 grid drops near the clam, got ${tested}`);

  // Launches of every strength still feed the top lanes as before, and no launch touches the clam
  for (const p of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]) {
    const gl = createGame('tide', 'classic', { seed: 4801 });
    let lanes = 0;
    for (let i = 0; i < Math.round(3.0 / STEP); i++) {
      gl.frameEvents = [];
      const ev = stepFixed(gl, { pull: i < Math.round(0.9 / STEP), pullAmount: p });
      for (const e of ev) {
        if (e.kind === 'lane') lanes++;
        assert.equal(e.kind === 'target' && e.id === OKTO_CLAM.id, false, `launch ${p} must not touch the clam`);
      }
    }
    if (p <= 0.75) assert.ok(lanes >= 1, `launch ${p} still rolls through a top lane`);
  }
});

test('R11 tide #10: draw layer: real sprites wired (Tamar, clam, Pim, Okto), portraits as the loading fallback, shoal fish are fish sprites, no gradients, no shadowBlur, reduced motion stops idle motion, cues in en + nl', () => {
  withFakeDom(() => {
    const g = makePlayingTide(4900);
    const glow = { warm: { id: 'warm' }, sea: { id: 'sea' }, tide: { id: 'tide' }, lantern: {} };
    const spr = {};
    for (const k of Object.keys(TIDE_SPRITES)) spr[k] = { ready: true, img: { id: k, naturalWidth: 300, naturalHeight: 300 } };
    assert.deepEqual(Object.keys(TIDE_SPRITES).sort(), ['clam', 'octopus', 'seahorse', 'turtle']);
    const chars = {};
    for (const k of Object.keys(TIDE_CHAR_PORTRAITS)) chars[k] = { ready: true, img: { id: `char-${k}`, naturalWidth: 300, naturalHeight: 300 } };
    g.tableState.grottoLit = true;
    for (const lang of ['en', 'nl']) {
      const rec = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], texts: [] };
      drawTideDynamic(makeMockCtx(rec), g, 0.016, 3.0, false, glow, {}, spr, {}, lang, t, chars);
      assert.equal(rec.gradCalls, 0);
      assert.equal(rec.shadowBlurUsed, false);
      assert.ok(rec.drawImages.some((d) => d.img === spr.turtle.img), 'Tamar glides on the main board');
      assert.ok(rec.drawImages.some((d) => d.img === spr.clam.img), 'the clam sprite is drawn');
      assert.ok(rec.drawImages.some((d) => d.img === spr.seahorse.img), 'Pim rides the current');
      assert.ok(rec.drawImages.some((d) => d.img === spr.octopus.img), 'Okto peeks when the grotto is lit');
      assert.ok(rec.texts.some((x) => x.text === t(lang, 'hud.enterGrotto')));
    }
    // Without any sprites nothing breaks and the clam still shows (vector fallback)
    const recNo = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], texts: [], ellipses: 0 };
    drawTideDynamic(makeMockCtx(recNo), g, 0.016, 3.0, false, glow, {}, {}, {}, 'en', t, null);
    assert.ok(recNo.ellipses >= 2, 'vector clam fallback');
    assert.ok(TAMAR_GLIDE.y + TAMAR_GLIDE.h * 0.5 <= 146, 'Tamar stays above the top lane guides');
    assert.ok(Math.hypot(PIM_RIDE.x - OKTO_CLAM.x, PIM_RIDE.y - OKTO_CLAM.y) >= OKTO_CLAM.r + PIM_RIDE.h * 0.5 + 12, 'Pim never covers the clam');
    assert.deepEqual(getTamarPose(1.0, true), getTamarPose(9.0, true));
    assert.notEqual(getTamarPose(1.0, false).x, getTamarPose(9.0, false).x);

    g.tableState.grottoLit = false;
    enterGrotto(g);
    const recG = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], texts: [] };
    drawTideGrottoDynamic(makeMockCtx(recG), g, g.miniBoard, 0.016, 2.0, false, glow, {}, spr, {}, chars);
    assert.equal(recG.gradCalls, 0);
    assert.equal(recG.shadowBlurUsed, false);
    assert.ok(recG.drawImages.some((d) => d.img === spr.clam.img), 'grotto pearl clam');
    assert.ok(recG.drawImages.some((d) => d.img === spr.octopus.img), 'Okto by his pearls');
    assert.ok(recG.drawImages.some((d) => d.img === spr.seahorse.img), 'Pim by his shell');
    // Without the two character sprites (still loading) the grotto falls back to their oval portraits
    const recP = { gradCalls: 0, shadowBlurUsed: false, drawImages: [], texts: [] };
    drawTideGrottoDynamic(makeMockCtx(recP), g, g.miniBoard, 0.016, 2.0, false, glow, {}, { clam: spr.clam, turtle: spr.turtle }, {}, chars);
    assert.ok(recP.drawImages.some((d) => d.img === chars.okto.img), 'Okto portrait fallback');
    assert.ok(recP.drawImages.some((d) => d.img === chars.pim.img), 'Pim portrait fallback');
    const fish = getShoalFishSprites();
    assert.ok(fish && fish.normal);
    const fishDraws = recG.drawImages.filter((d) => d.img === fish.normal);
    assert.ok(fishDraws.length >= 3, 'three shoal fish (plus the task icon)');
    for (const d of fishDraws.slice(0, 3)) assert.ok(d.w > d.h * 1.5, 'fish are drawn horizontally, swimming into the board');
    assert.ok(recG.texts.some((x) => /^\d+s$/.test(x.text)), 'grotto shows its countdown');
    assert.equal(recG.texts.some((x) => /[◉✿≋◎]/.test(x.text)), false, 'task lamps use drawn icons, not symbols');
    const recB = { gradCalls: 0, shadowBlurUsed: false, drawImages: [] };
    drawTideGrottoBumperBody(makeMockCtx(recB), TIDE_TABLE.palette, '#e8847c', 0, 390, 404, 19, 0);
    assert.equal(recB.gradCalls, 0);
  });
});

test('R11 tide #11: i18n en+nl complete and gentle, SW precache + bumped cache, ?test enterMini/jumpRank hooks, other tables untouched', () => {
  const keys = [
    'hud.enterGrotto',
    'mini.tide.grotto.title',
    'mini.tide.grotto.goal',
    'mini.tide.grotto.goal2',
    'label.grottoSave',
    'label.clamKnock',
    'label.grottoLit',
    'label.enterGrotto',
    'label.grottoPearls',
    'label.grottoAnemones',
    'label.grottoShoal',
    'label.grottoShell',
    'label.grottoComplete',
    'cameo.tide.start',
    'cameo.tide.rank2',
    'cameo.tide.rank3',
    'cameo.tide.rank4',
    'cameo.tide.rank5',
    'cameo.tide.highTide',
    'cameo.tide.grottoEnter',
    'cameo.tide.grottoComplete',
    'cameo.tide.grottoTimer',
    'cameo.tide.grottoDrain',
    'cameo.tide.finaleStart',
    'cameo.tide.finaleWon',
    'story.tide',
  ];
  const forbidden = /shark|haai|teeth|tanden|kill|dood|blood|bloed|bite|bijt/i;
  for (const k of keys) {
    assert.ok(STRINGS.en[k] && STRINGS.en[k].trim(), `en ${k}`);
    assert.ok(STRINGS.nl[k] && STRINGS.nl[k].trim(), `nl ${k}`);
    assert.equal(forbidden.test(STRINGS.en[k]), false, `en ${k}`);
    assert.equal(forbidden.test(STRINGS.nl[k]), false, `nl ${k}`);
  }
  assert.ok(STRINGS.en['story.tide'].includes('Tamar') && STRINGS.nl['story.tide'].includes('Tamar'));

  const swSrc = fs.readFileSync(new URL('../../web/sw.js', import.meta.url), 'utf8');
  const cacheVer = swSrc.match(/CACHE_NAME = 'pinball-ww-v(\d+)/);
  assert.ok(cacheVer && Number(cacheVer[1]) >= 23, 'CACHE_NAME bumped to v23 or later');
  assert.ok(swSrc.includes("'./js/tables/tide-draw.js'"));
  // Required art: present and precached. Optional sprites: precached whenever the file exists.
  const required = [
    ...TIDE_STAGE_BGS,
    ...Object.values(TIDE_CHAR_PORTRAITS),
    TIDE_SPRITES.turtle,
    TIDE_SPRITES.clam,
    TIDE_TABLE.miniBoards.grotto.bg,
  ];
  for (const rel of required) {
    assert.ok(fs.existsSync(new URL(`../../web/${rel}`, import.meta.url)), `asset missing: web/${rel}`);
    assert.ok(swSrc.includes(`'./${rel}'`), `${rel} must be precached`);
  }
  for (const rel of Object.values(TIDE_SPRITES)) {
    if (fs.existsSync(new URL(`../../web/${rel}`, import.meta.url))) {
      assert.ok(swSrc.includes(`'./${rel}'`), `${rel} exists and must be precached`);
    }
  }
  const mainSrc = fs.readFileSync(new URL('../../web/js/main.js', import.meta.url), 'utf8');
  assert.ok(/params\.has\('test'\)[\s\S]*jumpRank\(n\)/.test(mainSrc), 'jumpRank lives behind the ?test flag');

  const gHook = makePlayingTide(4950);
  assert.ok(gHook.getMiniBoardDef('grotto'));
  assert.equal(gHook.enterMiniBoard('grotto'), 'entering');

  for (const tid of ['lantern', 'atlas', 'alice', 'moby', 'eighty']) {
    const g = createGame(tid, 'classic', { seed: 7 });
    assert.equal(g.getMiniBoardDef('grotto'), null);
    assert.equal(!!(STAGE_TABLE_CONFIG[tid] && STAGE_TABLE_CONFIG[tid].urls === TIDE_STAGE_BGS), false);
  }
});
