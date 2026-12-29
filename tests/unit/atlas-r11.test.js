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
  closestOnSeg,
  createRng,
  isOutside,
  stepPhysics,
  flipperLine,
} from '../../web/js/physics.js';
import { createGame, stepFixed, triggerNudge, formatMiniBoardHud, getGameSnapshot } from '../../web/js/game.js';
import { createRenderer, STAGE_TABLE_CONFIG, STAGE_IMG_MAX_DECODED, MINI_BOARD_RENDERERS } from '../../web/js/render.js';
import {
  ATLAS_TABLE,
  ATLAS_STAGE_BGS,
  ATLAS_CHAR_PORTRAITS,
  ATLAS_SPRITES,
  ATLAS_RANK_CAMEOS,
  getAtlasBackgroundStage,
  getDomeWindsNeeded,
  buildAtlasGeo,
  DOME_WINDS_REQUIRED,
  DOME_WINDS_MAX,
  ORRERY_REENTRY_COOL_S,
  ORRERY_HOLD,
  ORRERY_EXIT_KICK,
  ORRERY_DURATION_S,
  ORRERY_TASKS_REQUIRED,
  ORRERY_PLANET_IDS,
  ORRERY_PLANETS_TASK_HITS,
  ORRERY_CLOCKWORK_WINDS,
  ORRERY_COMET_ID,
  ORRERY_COMPLETE_BONUS,
  ORRERY_FEED_SCOOP_COOL_S,
  countOrreryTasksDone,
  OCCASIONAL_CAMEO_COOL_S,
} from '../../web/js/tables/atlas.js';
import {
  ATLAS_SPRITE_SPOTS,
  ATLAS_DOME,
  drawAtlasDynamic,
  drawAtlasDomeCue,
  drawAtlasStageBackdrop,
  drawAtlasOrreryDynamic,
  drawAtlasOrreryBumperBody,
  drawAtlasOrreryStatic,
  isAtlasPaintedDomeStage,
} from '../../web/js/tables/atlas-draw.js';
import { STRINGS, t } from '../../web/js/i18n.js';

const ROOT = new URL('../../web/', import.meta.url);
// Fingerprint of the Atlas main-board segments + circles on origin/main before round 11 (no new collidable parts)
const GEO_FINGERPRINT_PRE_R11 = '750181.443';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

function makePlayingAtlas(seed = 1101, mode = 'classic') {
  const g = createGame('atlas', mode, { seed });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  b.ridingLaunch = false;
  b.x = 200;
  b.y = 480;
  b.vx = 0;
  b.vy = 0;
  return g;
}

function enterOrrery(g) {
  const res = g.enterMiniBoard('orrery', { holdPos: ORRERY_HOLD, exitKick: ORRERY_EXIT_KICK });
  runSteps(g, Math.round(0.75 / STEP), {});
  return res;
}

function readWebpSize(rel) {
  const buf = fs.readFileSync(new URL(rel, ROOT));
  const chunk = buf.subarray(12, 16).toString('ascii');
  if (chunk === 'VP8X') {
    return { w: 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)), h: 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16)) };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === 'VP8 ') {
    return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  }
  throw new Error(`Unsupported WebP chunk ${chunk} in ${rel}`);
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
        const p = stack.length ? stack.pop() : [0, 0];
        tx = p[0];
        ty = p[1];
      },
      translate(dx, dy) {
        tx += dx;
        ty += dy;
      },
      measureText: (s) => ({ width: String(s || '').length * 7 }),
      fillText(text, x, y) {
        if (rec) {
          rec.texts.push({ text: String(text), x: x + tx, y: y + ty });
          if (rec.ops) rec.ops.push({ op: 'fillText', txt: String(text) });
        }
      },
      drawImage(img, x, y, w, h) {
        if (rec) {
          rec.drawImages.push({ img, x: x + tx, y: y + ty, w, h, cx: tx + x + (w || 0) * 0.5, cy: ty + y + (h || 0) * 0.5 });
          if (rec.ops) rec.ops.push({ op: 'drawImage', img, x, y, w, h });
        }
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

// Apron ribbon text widths from drawApronCameo (common.js): ribbon 90..456 (single) or 128..456 (group) minus 24 px
const RIBBON_TEXT_W_SINGLE = 456 - 90 - 24;
const RIBBON_TEXT_W_GROUP = 456 - 128 - 24;
const GROUP_CAMEOS = new Set(['cameo.atlas.rank5', 'cameo.atlas.finaleWon', 'cameo.atlas.orreryComplete']);
// Conservative per-glyph widths for '700 17px system-ui' (calibrated a little wider than measured DejaVu Sans Bold)
const glyphW = (c) =>
  c === ' '
    ? 5.9
    : '.,:;!\''.includes(c)
      ? 6.5
      : 'ijlI'.includes(c)
        ? 5.6
        : 'mwMW—'.includes(c)
          ? 17
          : c >= 'A' && c <= 'Z'
            ? 13.5
            : 11.6;
const approxTextW = (s) => [...String(s || '')].reduce((a, c) => a + glyphW(c), 0);
/** Same greedy two-line wrap as drawApronCameo: the first line fills up, the rest goes on line two. */
function wrapTwoLinesApprox(str, maxW) {
  const words = String(str).trim().split(/\s+/);
  let line1 = words[0];
  let i = 1;
  while (i < words.length && approxTextW(`${line1} ${words[i]}`) <= maxW) {
    line1 = `${line1} ${words[i]}`;
    i++;
  }
  return [line1, words.slice(i).join(' ')];
}

const newRec = () => ({ gradCalls: 0, shadowBlurUsed: false, drawImages: [], texts: [], ops: [] });
const fakeImg = (rel) => {
  const d = readWebpSize(rel);
  return { src: rel, naturalWidth: d.w, naturalHeight: d.h };
};
function fakeSprites() {
  const out = {};
  for (const [k, rel] of Object.entries(ATLAS_SPRITES)) out[k] = { ready: true, img: fakeImg(rel) };
  return out;
}
function cameoKeys(ts) {
  const keys = [];
  if (ts.cameo.active) keys.push(ts.cameo.active.textKey);
  for (const c of ts.cameo.queue) keys.push(c.textKey);
  return keys;
}

test('R11 Atlas #1: six story stages (rank 1..5 + finale), stage-bg cache path, cross-fade, reduced-motion cut, decoded cap, fallback and SW precache', () => {
  // 1. Mapping: rank 1..5 -> stage 0..4, finale -> 5; readyStart keeps the completed rank's stage
  const ms = { phase: 'active', rankIndex: 0 };
  for (let r = 0; r < 5; r++) {
    ms.rankIndex = r;
    assert.equal(getAtlasBackgroundStage(ms), r);
  }
  ms.phase = 'readyStart';
  ms.rankIndex = 2;
  assert.equal(getAtlasBackgroundStage(ms), 2);
  ms.phase = 'finale';
  ms.rankIndex = 4;
  assert.equal(getAtlasBackgroundStage(ms), 5);
  assert.equal(getAtlasBackgroundStage(null), 0);

  const cfg = STAGE_TABLE_CONFIG.atlas;
  assert.ok(cfg, 'Atlas must be registered in STAGE_TABLE_CONFIG');
  assert.deepEqual(cfg.urls, ATLAS_STAGE_BGS);
  assert.equal(ATLAS_STAGE_BGS.length, 6);
  assert.deepEqual(cfg.charUrls, ATLAS_CHAR_PORTRAITS);
  assert.deepEqual(cfg.spriteUrls, ATLAS_SPRITES);
  assert.equal(ATLAS_TABLE.fieldImg, 'img/field-atlas-2.webp', 'The old field art stays as the loading/error fallback');

  // 2. All 14 art files exist (stage images are 756x1344) and are precached; cache name bumped for this round
  const swSrc = fs.readFileSync(new URL('sw.js', ROOT), 'utf8');
  // bumped past the round-10 name (v22*); later rounds bump it again, so only the version floor is pinned
  const cacheVer = Number((swSrc.match(/CACHE_NAME\s*=\s*'pinball-ww-v(\d+)/) || [])[1]);
  assert.ok(cacheVer >= 23, `CACHE_NAME must be bumped for round 11 (got v${cacheVer})`);
  assert.ok(swSrc.includes("'./js/tables/atlas-draw.js'"), 'atlas-draw.js must be a core asset');
  const art = [
    ...ATLAS_STAGE_BGS,
    ...Object.values(ATLAS_CHAR_PORTRAITS),
    ...Object.values(ATLAS_SPRITES),
    ATLAS_TABLE.miniBoards.orrery.bg,
  ];
  assert.equal(art.length, 14);
  for (const rel of art) {
    assert.ok(fs.existsSync(new URL(rel, ROOT)), `missing web/${rel}`);
    assert.ok(swSrc.includes(`./${rel}`), `./${rel} must be precached in web/sw.js`);
  }
  for (const rel of ATLAS_STAGE_BGS) assert.deepEqual(readWebpSize(rel), { w: 756, h: 1344 });

  // 3. Renderer: cached stage canvas, live cross-fade, reduced-motion snap, decoded cap, error fallback
  const origDoc = globalThis.document;
  const origImg = globalThis.Image;
  const created = [];
  const mainRec = newRec();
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
      created.push(this);
    }
    get src() {
      return this._src;
    }
    set src(val) {
      this._src = val;
      if (!val) return;
      if (val.includes('bg-atlas-3')) {
        if (typeof this.onerror === 'function') this.onerror(new Error('simulated'));
      } else if (typeof this.onload === 'function') {
        this.onload();
      }
    }
  }
  globalThis.document = { createElement: () => new FakeCanvas(false) };
  globalThis.Image = FakeImage;
  try {
    const renderer = createRenderer(new FakeCanvas(true));
    renderer.resize(390, 844);
    const g = makePlayingAtlas(1110);
    g.world.balls[0].x = 254;
    g.world.balls[0].y = 950;
    g.tableState.cameo.active.age = 0.8;

    mainRec.ops.length = 0;
    renderer.render(g, 0.016, 'en');
    assert.ok(created.some((im) => im.src === 'img/atlas/bg-atlas-1-dusk.webp'), 'Rank 1 loads the dusk stage');
    // Cameo caption on the apron draws BEFORE the live ball
    const capIdx = mainRec.ops.findIndex((o) => o.op === 'fillText' && o.txt.includes('Elin'));
    const ballIdx = mainRec.ops.findIndex(
      (o) => o.op === 'drawImage' && Math.abs(o.x + o.w * 0.5 - 254) < 5 && Math.abs(o.y + o.h * 0.5 - 950) < 5,
    );
    assert.ok(capIdx >= 0 && ballIdx > capIdx, `cameo (${capIdx}) must draw before the ball (${ballIdx})`);

    for (let i = 0; i < 8; i++) renderer.render(g, 0.016, 'en');
    const steady = renderer.getStageBgStats();
    assert.equal(steady.liveComposites, 0);
    assert.equal(steady.stageIndex, 0);
    const bakes0 = steady.bakes;
    mainRec.gradCalls = 0;
    for (let i = 0; i < 5; i++) renderer.render(g, 0.016, 'en');
    assert.equal(renderer.getStageBgStats().bakes, bakes0, 'Steady frames must blit the cached stage canvas');
    assert.equal(mainRec.gradCalls, 0, 'Steady frames must create zero gradients');
    assert.equal(mainRec.shadowBlurUsed, false);

    // Rank 2 -> live cross-fade, then a new bake
    g.missions.rankIndex = 1;
    renderer.render(g, 0.2, 'en');
    assert.ok(renderer.getStageBgStats().liveComposites >= 1, 'Stage change must cross-fade live');
    renderer.render(g, 0.9, 'en');
    assert.equal(renderer.getStageBgStats().fade, 1);
    assert.equal(renderer.getStageBgStats().stageIndex, 1);

    // Rank 3 image fails -> falls back to field-atlas-2 without throwing
    g.missions.rankIndex = 2;
    renderer.render(g, 0.9, 'en');
    renderer.render(g, 0.9, 'en');
    assert.ok(created.some((im) => im.src === 'img/field-atlas-2.webp'), 'Fallback field art must be loaded');

    // Reduced motion: instant cuts, decoded images capped
    renderer.setReducedMotion(true);
    const liveBefore = renderer.getStageBgStats().liveComposites;
    for (const r of [3, 4]) {
      g.missions.rankIndex = r;
      renderer.render(g, 0.016, 'en');
      assert.equal(renderer.getStageBgStats().fade, 1);
      assert.ok(renderer.getStageBgStats().decodedCount <= STAGE_IMG_MAX_DECODED);
    }
    g.missions.phase = 'finale';
    renderer.render(g, 0.016, 'en');
    assert.equal(renderer.getStageBgStats().stageIndex, 5);
    assert.equal(renderer.getStageBgStats().liveComposites, liveBefore, 'Reduced motion must snap stages');
    assert.ok(renderer.getStageBgStats().decodedCount <= STAGE_IMG_MAX_DECODED);
    assert.ok(created.some((im) => im.src === ''), 'Evicted stage images release their src');

    // Gameover hides the cameo
    g.phase = 'gameover';
    mainRec.ops.length = 0;
    renderer.render(g, 0.016, 'en');
    assert.equal(mainRec.ops.some((o) => o.op === 'fillText' && o.txt.includes('Elin')), false);
  } finally {
    globalThis.document = origDoc;
    globalThis.Image = origImg;
  }

  // 4. Backdrop draws cleanly with missing and loaded images
  const rec = newRec();
  drawAtlasStageBackdrop(makeMockCtx(rec), ATLAS_TABLE, null, null, 0.5);
  drawAtlasStageBackdrop(makeMockCtx(rec), ATLAS_TABLE, fakeImg(ATLAS_STAGE_BGS[0]), fakeImg(ATLAS_STAGE_BGS[1]), 0.5);
  assert.equal(rec.shadowBlurUsed, false);
});

test('R11 Atlas #2: story cameos (start, every rank, telescope ready, finale start/won/ended, Orrery enter/complete/timer/drain, dome open) and rate-limited occasional lines', () => {
  const g = makePlayingAtlas(1120);
  const ts = g.tableState;
  assert.equal(ts.cameo.active.textKey, 'cameo.atlas.start');
  assert.equal(ts.cameo.active.char, 'elin');

  // Rank 1 complete -> telescope ready (Joris); telescope starts rank 2 -> rank-2 line
  const addScore = (p) => g.addScore(p);
  const noop = () => {};
  for (let i = 0; i < 3; i++) g.notifyMissionEvent({ kind: 'orbit', side: 'left' });
  assert.equal(g.missions.phase, 'readyStart');
  runSteps(g, 2, {});
  assert.ok(cameoKeys(ts).includes('cameo.atlas.telescopeReady'));
  g.notifyMissionEvent({ kind: 'scoop', id: 'telescope' });
  assert.equal(g.missions.rankIndex, 1);
  runSteps(g, 2, {});
  assert.ok(cameoKeys(ts).includes('cameo.atlas.rank2'));

  // Ranks 3..5 each get their own line; rank 5 is the comet stage
  for (let r = 2; r <= 4; r++) {
    g.missions.phase = 'readyStart';
    g.missions.rankIndex = r - 1;
    runSteps(g, 1, {});
    g.notifyMissionEvent({ kind: 'scoop', id: 'telescope' });
    runSteps(g, 1, {});
    assert.equal(g.missions.rankIndex, r);
    assert.ok(cameoKeys(ts).includes(ATLAS_RANK_CAMEOS[r].textKey), `rank ${r + 1} cameo`);
  }
  assert.equal(ATLAS_RANK_CAMEOS[4].textKey, 'cameo.atlas.rank5');

  // Finale start and finale won (a jackpot raises the cycle)
  g.missions.phase = 'readyStart';
  g.missions.rankIndex = 4;
  runSteps(g, 1, {});
  g.notifyMissionEvent({ kind: 'scoop', id: 'telescope' });
  assert.equal(g.missions.phase, 'finale');
  runSteps(g, 1, {});
  assert.ok(cameoKeys(ts).includes('cameo.atlas.finaleStart'));
  g.notifyMissionEvent({ kind: 'ramp', id: 'orreryRamp' });
  g.missions.timer = 0.001;
  runSteps(g, 3, {});
  assert.equal(g.missions.phase, 'active');
  assert.ok(cameoKeys(ts).includes('cameo.atlas.finaleWon'));
  const won = [ts.cameo.active, ...ts.cameo.queue].find((c) => c && c.textKey === 'cameo.atlas.finaleWon');
  assert.deepEqual(won.chars, ['nox', 'elin', 'joris']);

  // Finale ended without a jackpot -> the gentle "tomorrow night" line
  const g2 = makePlayingAtlas(1121);
  g2.missions.phase = 'readyStart';
  g2.missions.rankIndex = 4;
  runSteps(g2, 1, {});
  g2.notifyMissionEvent({ kind: 'scoop', id: 'telescope' });
  runSteps(g2, 1, {});
  g2.missions.timer = 0.001;
  runSteps(g2, 3, {});
  assert.ok(cameoKeys(g2.tableState).includes('cameo.atlas.finaleEnd'));

  // Occasional lines are rate limited: two Star Jackpots within the cool-down queue only one line
  const g3 = makePlayingAtlas(1122);
  const ts3 = g3.tableState;
  ts3.cameo.active = null;
  ts3.cameo.queue.length = 0;
  for (let k = 0; k < 2; k++) {
    ts3.constellationLines = 4;
    g3.tableEntry.onEvent(g3, { kind: 'orbit', side: 'left' }, (p) => g3.addScore(p), noop);
  }
  assert.equal(cameoKeys(ts3).filter((k) => k === 'cameo.atlas.starJackpot').length, 1);
  ts3.telescopeJackpotTimer = 2;
  g3.tableEntry.onEvent(g3, { kind: 'ramp', id: 'cometRamp' }, (p) => g3.addScore(p), noop);
  assert.equal(cameoKeys(ts3).includes('cameo.atlas.telescopeJackpot'), false, 'still cooling down');
  runSteps(g3, Math.round((OCCASIONAL_CAMEO_COOL_S + 0.5) / STEP), { left: true, right: true });
  assert.equal(ts3.cameoCool, 0);
  ts3.telescopeJackpotTimer = 2;
  g3.tableEntry.onEvent(g3, { kind: 'ramp', id: 'cometRamp' }, (p) => g3.addScore(p), noop);
  assert.ok(cameoKeys(ts3).includes('cameo.atlas.telescopeJackpot'));

  // At most one cameo on screen at a time, bounded queue
  assert.ok(ts.cameo.queue.length <= 6);

  // Orrery enter / complete / timer / drain lines
  const g4 = makePlayingAtlas(1123);
  enterOrrery(g4);
  assert.ok(cameoKeys(g4.tableState).includes('cameo.atlas.orreryEnter'));
  const mb = g4.miniBoard;
  mb.def.onEvent(g4, mb, { kind: 'scoop', id: 'brassSun' }, (p) => g4.addScore(p), noop);
  mb.def.onEvent(g4, mb, { kind: 'target', id: ORRERY_COMET_ID, bank: 'orreryComet' }, (p) => g4.addScore(p), noop);
  for (let i = 0; i < ORRERY_CLOCKWORK_WINDS; i++) mb.def.onEvent(g4, mb, { kind: 'bumper', index: 0 }, (p) => g4.addScore(p), noop);
  runSteps(g4, Math.round(0.7 / STEP), {});
  const comp = [g4.tableState.cameo.active, ...g4.tableState.cameo.queue].find((c) => c && c.textKey === 'cameo.atlas.orreryComplete');
  assert.ok(comp && comp.chars.includes('elin') && comp.chars.includes('joris') && comp.chars.includes('nox'));
  for (const [reason, key] of [
    ['timer', 'cameo.atlas.orreryTimer'],
    ['drain', 'cameo.atlas.orreryDrain'],
  ]) {
    const gx = makePlayingAtlas(1124 + reason.length);
    enterOrrery(gx);
    if (reason === 'timer') gx.miniBoard.timeLeft = 0.02;
    else {
      const b = gx.world.balls[0];
      b.x = XC;
      b.y = DRAIN_Y + 6;
      b.vy = 300;
    }
    runSteps(gx, Math.round(0.8 / STEP), {});
    assert.equal(gx.miniBoard, null);
    assert.ok(cameoKeys(gx.tableState).includes(key), `${reason} exit line`);
  }

  // 2. Strings: en + nl present, all ages, short enough for the 2-line apron ribbon
  const keys = [
    'cameo.atlas.start',
    'cameo.atlas.rank2',
    'cameo.atlas.rank3',
    'cameo.atlas.rank4',
    'cameo.atlas.rank5',
    'cameo.atlas.telescopeReady',
    'cameo.atlas.finaleStart',
    'cameo.atlas.finaleWon',
    'cameo.atlas.finaleEnd',
    'cameo.atlas.domeOpen',
    'cameo.atlas.orreryEnter',
    'cameo.atlas.orreryComplete',
    'cameo.atlas.orreryTimer',
    'cameo.atlas.orreryDrain',
    'cameo.atlas.starJackpot',
    'cameo.atlas.telescopeJackpot',
    'cameo.atlas.cometGate',
    'story.atlas',
  ];
  const forbidden = /kill|dood|blood|bloed|weapon|wapen|scary|eng\b|monster|ghost|spook|zodiac|dierenriem|orion|ursa|cassiopeia/i;
  for (const k of keys) {
    for (const lang of ['en', 'nl']) {
      const s = STRINGS[lang][k];
      assert.ok(s && s.trim().length > 0, `missing ${lang}.${k}`);
      assert.equal(forbidden.test(s), false, `${lang}.${k} must stay calm and original: ${s}`);
      if (k.startsWith('cameo.')) {
        const maxW = GROUP_CAMEOS.has(k) ? RIBBON_TEXT_W_GROUP : RIBBON_TEXT_W_SINGLE;
        const lines = wrapTwoLinesApprox(s, maxW);
        const widest = Math.max(approxTextW(lines[0]), approxTextW(lines[1]));
        assert.ok(widest <= maxW, `${lang}.${k} overflows the 2-line apron ribbon (${(widest / maxW).toFixed(2)}x): ${s}`);
      }
    }
  }
  assert.ok(STRINGS.en['story.atlas'].includes('Elin') && STRINGS.en['story.atlas'].includes('Nox'));
  assert.ok(STRINGS.nl['story.atlas'].includes('Joris') && STRINGS.nl['story.atlas'].includes('Zonnewende'));
});

test('R11 Atlas #3: on-board sprites (Nox, Elin on her ledge, planet; no second comet) drawn under the ball, clear of every target and shot mouth, idle motion stops under reduced motion', () => {
  const g = makePlayingAtlas(1130);
  const geo = g.world.geo;
  const spr = fakeSprites();
  const glow = { warm: { id: 'warm' } };

  // 1. Draw rects of the static sprites never cover a target, scoop, bumper, top lane, spinner or ramp mouth
  const rectOf = (key, spot) => {
    const d = readWebpSize(ATLAS_SPRITES[key]);
    const w = spot.h * (d.w / d.h);
    return { x0: spot.x - w / 2, x1: spot.x + w / 2, y0: spot.y - spot.h / 2, y1: spot.y + spot.h / 2 };
  };
  const hitsCircle = (r, x, y, rad) => {
    const cx = Math.max(r.x0, Math.min(x, r.x1));
    const cy = Math.max(r.y0, Math.min(y, r.y1));
    return Math.hypot(cx - x, cy - y) < rad;
  };
  const hitsSeg = (r, s, pad) => {
    for (let k = 0; k <= 20; k++) {
      const x = s.a[0] + (s.b[0] - s.a[0]) * (k / 20);
      const y = s.a[1] + (s.b[1] - s.a[1]) * (k / 20);
      if (hitsCircle(r, x, y, pad)) return true;
    }
    return false;
  };
  for (const key of ['owl', 'elin']) {
    const r = rectOf(key, ATLAS_SPRITE_SPOTS[key]);
    for (const sc of geo.scoops) assert.equal(hitsCircle(r, sc.x, sc.y, sc.r + 10), false, `${key} covers scoop`);
    for (const o of geo.circles) {
      if (o.kind === 'bumper') assert.equal(hitsCircle(r, o.x, o.y, o.r + 8), false, `${key} covers bumper`);
    }
    for (const s of geo.segs) {
      if (s.kind === 'standTarget' || s.kind === 'dropTarget' || s.kind === 'kicker' || s.kind === 'slingWall') {
        assert.equal(hitsSeg(r, s, 10), false, `${key} covers ${s.kind} ${s.id}`);
      }
    }
    for (const lane of geo.lanes) {
      assert.equal(r.x1 > lane.x0 && r.x0 < lane.x1 && r.y1 > lane.y - 40 && r.y0 < lane.y + 20, false, `${key} covers a top lane`);
    }
    for (const sp of geo.spinners) assert.equal(r.x1 > sp.x0 && r.x0 < sp.x1 && r.y1 > sp.y - 10 && r.y0 < sp.y + 10, false);
    for (const rp of geo.ramps) {
      const p0 = rp.pts[0];
      assert.equal(hitsCircle(r, p0[0], p0[1], rp.halfWidth + 14), false, `${key} covers the ${rp.id} mouth`);
    }
  }
  // Elin stands near the Telescope; Nox sits beside the dome on the top side
  const scope = geo.scoops.find((s) => s.id === 'telescope');
  assert.ok(Math.hypot(ATLAS_SPRITE_SPOTS.elin.x - scope.x, ATLAS_SPRITE_SPOTS.elin.y - scope.y) < 120);
  assert.ok(ATLAS_SPRITE_SPOTS.owl.y < 130 && Math.abs(ATLAS_SPRITE_SPOTS.owl.x - ATLAS_DOME.x) < 120);

  // 2. Nox, Elin and the planet wired; no flying comet on the main board (the comet stage's painting has one);
  //    zero gradients / shadowBlur; the dusk stage draws only the shutter on its painted dome
  g.missions.rankIndex = 0;
  const rec = newRec();
  drawAtlasDynamic(makeMockCtx(rec), g, 0.016, 3.0, false, glow, spr, 'en', t);
  assert.equal(rec.gradCalls, 0);
  assert.equal(rec.shadowBlurUsed, false);
  for (const k of ['owl', 'elin', 'planet']) assert.ok(rec.drawImages.some((d) => d.img === spr[k].img), `${k} drawn`);
  for (const r of [0, 1, 2, 3, 4]) {
    g.missions.rankIndex = r;
    const recC = newRec();
    drawAtlasDynamic(makeMockCtx(recC), g, 0.016, 3.0, false, glow, spr, 'en', t);
    assert.equal(recC.drawImages.some((d) => d.img === spr.comet.img), false, `no second comet over the painting (rank ${r + 1})`);
  }
  assert.equal(isAtlasPaintedDomeStage({ phase: 'active', rankIndex: 0 }), true);
  assert.equal(isAtlasPaintedDomeStage({ phase: 'active', rankIndex: 1 }), false);
  assert.equal(isAtlasPaintedDomeStage({ phase: 'finale', rankIndex: 4 }), false);
  // Elin is drawn at least as tall as Nox
  assert.ok(ATLAS_SPRITE_SPOTS.elin.h >= ATLAS_SPRITE_SPOTS.owl.h * 1.5);

  // Elin and Nox sway in normal motion and stand still under reduced motion (sum of rotate() angles per frame)
  const rotSum = (time, rm) => {
    let n = 0;
    const base = makeMockCtx(newRec());
    const ctx = new Proxy(base, {
      get(target, prop) {
        if (prop === 'rotate') return (a) => (n += a);
        return target[prop];
      },
    });
    drawAtlasDynamic(ctx, g, 0.016, time, rm, glow, spr, 'en', t);
    return n;
  };
  g.missions.rankIndex = 0;
  assert.ok(Math.abs(rotSum(1.3, false) - rotSum(2.9, false)) > 1e-4, 'gentle idle motion in normal motion');
  assert.ok(Math.abs(rotSum(1.3, true) - rotSum(2.9, true)) < 1e-9, 'no idle motion under reduced motion');
});

test('R11 Atlas #4: top side "Open the dome" (3 winds from lit top lanes / orbits) lights the Orrery Ramp, rank tie-in, re-entry cool-down and escalation, readable cue', () => {
  const g = makePlayingAtlas(1140);
  const ts = g.tableState;
  const b = g.world.balls[0];
  const addScore = (p) => g.addScore(p);
  const labels = [];
  const emitLabel = (k) => labels.push(k);
  assert.equal(DOME_WINDS_REQUIRED, 3);
  assert.equal(getDomeWindsNeeded(ts), 3);

  // Two lit top lanes and one long orbit open the dome
  g.tableEntry.onEvent(g, { kind: 'laneLit', index: 0 }, addScore, emitLabel);
  g.tableEntry.onEvent(g, { kind: 'laneLit', index: 2 }, addScore, emitLabel);
  assert.equal(ts.domeWinds, 2);
  assert.equal(ts.orreryLit, false);
  g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left', ballId: b.id }, addScore, emitLabel);
  assert.equal(ts.orreryLit, true);
  assert.ok(labels.includes('label.orreryLit'));
  assert.ok(cameoKeys(ts).includes('cameo.atlas.domeOpen'));

  // The Comet Ramp does not enter; the Orrery Ramp does, and still counts for Twin Lenses (rank 3)
  g.missions.phase = 'active';
  g.missions.rankIndex = 2;
  g.missions.progress = 0;
  g.missions.target = 2;
  g.missions.hitKeys = [];
  g.tableEntry.onEvent(g, { kind: 'ramp', id: 'cometRamp', ballId: b.id }, addScore, emitLabel);
  assert.equal(g.miniBoard, null);
  const rampEv = { kind: 'ramp', id: 'orreryRamp', ballId: b.id };
  g.tableEntry.onEvent(g, rampEv, addScore, emitLabel);
  assert.ok(g.miniBoard && g.miniBoard.id === 'orrery' && g.miniBoard.phase === 'entering');
  assert.deepEqual(g.miniBoard.holdPos, { x: ORRERY_HOLD.x, y: ORRERY_HOLD.y });
  assert.equal(ts.orreryLit, false);
  g.notifyMissionEvent(rampEv);
  assert.equal(g.missions.progress, 1, 'the entry shot still counts for the active rank');

  // Complete the Orrery -> the visit counts the other ramp for Twin Lenses -> rank complete
  runSteps(g, Math.round(0.75 / STEP), {});
  assert.equal(g.miniBoard.phase, 'active');
  const mb = g.miniBoard;
  const noop = () => {};
  mb.def.onEvent(g, mb, { kind: 'scoop', id: 'brassSun' }, addScore, noop);
  mb.def.onEvent(g, mb, { kind: 'target', id: ORRERY_COMET_ID, bank: 'orreryComet' }, addScore, noop);
  const jp0 = ts.jackpotValue;
  for (const id of ORRERY_PLANET_IDS.slice(0, ORRERY_PLANETS_TASK_HITS)) {
    g.world.dropTargets[id] = true;
    mb.def.onEvent(g, mb, { kind: 'dropTarget', id, bank: 'orreryPlanets' }, addScore, noop);
  }
  assert.equal(g.miniBoard.exitReason, 'complete');
  runSteps(g, Math.round(0.7 / STEP), {});
  assert.equal(g.miniBoard, null);
  assert.equal(g.missions.phase, 'readyStart', 'a completed Orrery advances Twin Lenses');
  assert.equal(ts.orreryCompletions, 1);
  assert.ok(ts.jackpotValue >= jp0 + 300, 'completion grows the Star Jackpot');

  // Re-entry cool-down: winds are ignored for 20 s of real play, then the dome needs one more wind
  assert.ok(ts.orreryReentryCool > ORRERY_REENTRY_COOL_S - 1 && ts.orreryReentryCool <= ORRERY_REENTRY_COOL_S);
  g.tableEntry.onEvent(g, { kind: 'laneLit', index: 1 }, addScore, emitLabel);
  assert.equal(ts.domeWinds, 0);
  ts.orreryReentryCool = 0;
  assert.equal(getDomeWindsNeeded(ts), 11);
  ts.orreryEntries = 9;
  assert.equal(getDomeWindsNeeded(ts), DOME_WINDS_MAX);

  // Rank 1 (Brass Calibration) and rank 4 (Telescope Sighting) also advance through a completed visit
  for (const [rankIndex, target] of [
    [0, 3],
    [3, 2],
    [4, 3],
  ]) {
    const gr = makePlayingAtlas(1141 + rankIndex);
    gr.missions.phase = 'active';
    gr.missions.rankIndex = rankIndex;
    gr.missions.progress = 0;
    gr.missions.target = target;
    gr.missions.skipStartFire = false;
    enterOrrery(gr);
    const m = gr.miniBoard;
    m.def.onEvent(gr, m, { kind: 'scoop', id: 'brassSun' }, (p) => gr.addScore(p), noop);
    m.def.onEvent(gr, m, { kind: 'target', id: ORRERY_COMET_ID, bank: 'orreryComet' }, (p) => gr.addScore(p), noop);
    for (let i = 0; i < ORRERY_CLOCKWORK_WINDS; i++) m.def.onEvent(gr, m, { kind: 'bumper', index: 1 }, (p) => gr.addScore(p), noop);
    runSteps(gr, Math.round(0.7 / STEP), {});
    assert.equal(gr.missions.progress, 1, `rank ${rankIndex + 1} must advance one step`);
  }

  // Taken into the Orrery from the Telescope (deferred entry) -> the Telescope must not fire it again on return
  const gt = makePlayingAtlas(1146);
  const tsT = gt.tableState;
  tsT.telescopeActive = true;
  tsT.telescopeBallId = gt.world.balls[0].id;
  gt.missions.phase = 'active';
  gt.missions.rankIndex = 3;
  gt.missions.progress = 0;
  gt.missions.target = 2;
  gt.missions.skipStartFire = true; // the Telescope fire that would have followed the rank-4 start
  enterOrrery(gt);
  assert.equal(tsT.telescopeActive, false);
  assert.equal(tsT.telescopeBallId, null);
  assert.equal(gt.missions.skipStartFire, false, 'the cancelled Telescope fire must not swallow the next one');
  {
    const m = gt.miniBoard;
    m.def.onEvent(gt, m, { kind: 'scoop', id: 'brassSun' }, (p) => gt.addScore(p), noop);
    m.def.onEvent(gt, m, { kind: 'target', id: ORRERY_COMET_ID, bank: 'orreryComet' }, (p) => gt.addScore(p), noop);
    for (let i = 0; i < ORRERY_CLOCKWORK_WINDS; i++) m.def.onEvent(gt, m, { kind: 'bumper', index: 0 }, (p) => gt.addScore(p), noop);
    runSteps(gt, Math.round(0.7 / STEP), {});
    assert.equal(gt.missions.progress, 1, 'rank 4 counts the completed Orrery');
  }

  // Readable cue: pips while winding, plaque + lit beacon when open (en + nl), zero gradients
  const glow = { warm: { id: 'warm' } };
  const gc = makePlayingAtlas(1147);
  gc.tableState.domeWinds = 1;
  const recW = newRec();
  drawAtlasDomeCue(makeMockCtx(recW), gc, 1.0, false, gc.tableDef.palette, glow, 'en', t);
  assert.equal(recW.gradCalls, 0);
  assert.ok(recW.texts.some((x) => x.text === 'OPEN THE DOME'), 'caption while winding');
  assert.equal(recW.drawImages.filter((d) => d.img === glow.warm).length, 1, 'one lit wind pip');
  gc.tableState.orreryLit = true;
  for (const [lang, txt] of [
    ['en', 'ENTER THE ORRERY'],
    ['nl', 'NAAR HET PLANETARIUM'],
  ]) {
    const recL = newRec();
    drawAtlasDomeCue(makeMockCtx(recL), gc, 1.0, false, gc.tableDef.palette, glow, lang, t);
    assert.ok(recL.texts.some((x) => x.text === txt), `${lang} plaque`);
    assert.ok(recL.drawImages.some((d) => d.img === glow.warm && Math.abs(d.cx - 188) < 4 && Math.abs(d.cy - 402) < 4), 'lit insert at the Orrery Ramp mouth');
    assert.equal(recL.gradCalls, 0);
  }
});

test('R11 Atlas #5: the Great Orrery declaration, identical lower flippers, zero outlanes, exact freeze/restore, HUD, held-flipper exit and 2.5 s return save', () => {
  const g = makePlayingAtlas(1150);
  const mainGeo = g.world.geo;
  const def = ATLAS_TABLE.miniBoards.orrery;
  assert.ok(def);
  assert.equal(def.durationS, ORRERY_DURATION_S);
  assert.ok(ORRERY_DURATION_S >= 35 && ORRERY_DURATION_S <= 40);
  assert.equal(ORRERY_TASKS_REQUIRED, 3);
  assert.equal(def.returnBallSaveS, 2.5);
  assert.equal(def.bg, 'img/atlas/mini-atlas-orrery.webp');
  assert.ok(MINI_BOARD_RENDERERS['atlas:orrery']);

  g.score = 4321;
  g.topLanes = [true, false, true];
  g.skillActive = false;
  g.skillLane = 2;
  const ts = g.tableState;
  ts.constellationLines = 3;
  ts.jackpotValue = 2600;
  ts.spinnerValue = 40;
  ts.cometGateLit = true;
  ts.cometGateTimer = 2.4;
  ts.telescopeJackpotTimer = 4.5;
  ts.lensLit.A1 = true;
  g.world.dropTargets.T2 = true;
  g.missions.rankIndex = 1;
  g.missions.progress = 2;
  g.missions.timer = 31.5;
  g.missions.hintTimer = 6.5;
  g.missions.playTime = 44;
  const snap = JSON.stringify({
    c: ts.constellationLines,
    j: ts.jackpotValue,
    s: ts.spinnerValue,
    g: ts.cometGateTimer,
    tj: ts.telescopeJackpotTimer,
    l: ts.lensLit,
    m: [g.missions.rankIndex, g.missions.progress, g.missions.timer, g.missions.hintTimer, g.missions.playTime],
  });

  assert.equal(g.enterMiniBoard('orrery', { holdPos: ORRERY_HOLD, exitKick: ORRERY_EXIT_KICK }), 'entering');
  const enterEvs = runSteps(g, Math.round(0.75 / STEP), {});
  assert.ok(enterEvs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'orrery'));
  const miniGeo = g.world.geo;
  assert.equal(miniGeo.isMiniBoard, true);
  assert.equal(miniGeo.hasOutlanes, false);
  assert.deepEqual(miniGeo.flippers, mainGeo.flippers, 'Orrery flippers must be the Atlas flippers');
  assert.deepEqual(miniGeo.extraFlippers, []);
  assert.equal(miniGeo.scoops.length, 1);
  assert.equal(miniGeo.spinners.length, 1);
  assert.equal(miniGeo.dropTargets.length, 3);
  assert.equal(miniGeo.standTargets.length, 1);
  assert.equal(miniGeo.circles.filter((c) => c.kind === 'bumper').length, 2);

  for (const [lang, title] of [
    ['en', 'The Great Orrery'],
    ['nl', 'Het Grote Planetarium'],
  ]) {
    const hud = formatMiniBoardHud(g, lang, t);
    assert.equal(hud.titleText, title);
    assert.ok(hud.goalText.endsWith('(0/3)') && hud.badgeText.endsWith(' s'));
  }

  // Cradle on the left flipper for 2.5 s: main board frozen
  const mbBall = g.world.balls[0];
  g.world.flippers.left.a = miniGeo.flippers.up;
  g.world.flippers.left.up = true;
  mbBall.x = miniGeo.flippers.pivots.left.x + 26;
  mbBall.y = miniGeo.flippers.pivots.left.y - 44;
  mbBall.vx = 0;
  mbBall.vy = 0;
  runSteps(g, Math.round(2.5 / STEP), { left: true });
  assert.equal(g.miniBoard.phase, 'active');
  g.addScore(500);
  assert.equal(
    JSON.stringify({
      c: ts.constellationLines,
      j: ts.jackpotValue,
      s: ts.spinnerValue,
      g: ts.cometGateTimer,
      tj: ts.telescopeJackpotTimer,
      l: ts.lensLit,
      m: [g.missions.rankIndex, g.missions.progress, g.missions.timer, g.missions.hintTimer, g.missions.playTime],
    }),
    snap,
  );
  assert.ok(getGameSnapshot(g).miniBoard.id === 'orrery');

  // Timer exit with the flipper held: no spurious flip / lane shift; everything restored
  g.miniBoard.timeLeft = 0.05;
  const exitEvs = runSteps(g, Math.round(0.8 / STEP), { left: true });
  assert.ok(exitEvs.some((e) => e.kind === 'miniBoardExit' && e.reason === 'timer'));
  assert.equal(exitEvs.some((e) => e.kind === 'flip' || e.kind === 'laneShift'), false);
  assert.equal(g.world.geo, mainGeo);
  assert.equal(g.score, 4321 + 500);
  assert.deepEqual(g.topLanes, [true, false, true]);
  assert.equal(g.skillLane, 2);
  assert.equal(g.world.dropTargets.T2, true);
  assert.equal(ts.constellationLines, 3);
  assert.equal(g.missions.progress, 2);
  assert.ok(g.ballSaverLeft >= 2.2);
  assert.equal(g.drains, 0);

  // An unflipped returned ball is caught by the 2.5 s return ball-save
  const gs = makePlayingAtlas(1151);
  gs.ballSaverLeft = 0;
  enterOrrery(gs);
  gs.miniBoard.timeLeft = 0.03;
  const evs = runSteps(gs, Math.round(3.0 / STEP), {});
  assert.ok(evs.some((e) => e.kind === 'miniBoardExit'));
  assert.equal(gs.drains, 0);
  assert.equal(gs.ballNumber, 1);
});

test('R11 Atlas #5b: the Orrery gives no task away on entry (feed passes the sun saucer, first ejects miss the comet)', () => {
  assert.ok(ORRERY_FEED_SCOOP_COOL_S >= 1.2);
  for (let s = 1; s <= 30; s++) {
    const g = makePlayingAtlas(1700 + s);
    g.enterMiniBoard('orrery', { holdPos: ORRERY_HOLD, exitKick: ORRERY_EXIT_KICK });
    let most = 0;
    for (let i = 0; i < Math.round(4.7 / STEP); i++) {
      g.frameEvents = [];
      stepFixed(g, {});
      if (g.miniBoard && g.miniBoard.state) most = Math.max(most, countOrreryTasksDone(g.miniBoard.state));
    }
    assert.equal(most, 0, `seed ${1700 + s}: no task may be completed without a flip`);
  }
  // A ball resting in the sun saucer ejects steeply: 40 ejects, none reaches the comet stand-up untouched
  let cometHits = 0;
  for (let s = 0; s < 40; s++) {
    const g = makePlayingAtlas(1800 + s);
    enterOrrery(g);
    const b = g.world.balls[0];
    const sun = g.world.geo.scoops[0];
    b.x = sun.x;
    b.y = sun.y - 2;
    b.vx = 0;
    b.vy = 10;
    b.scoopCool = 0;
    for (let i = 0; i < Math.round(1.6 / STEP); i++) {
      g.frameEvents = [];
      const ev = stepFixed(g, {});
      if (ev.some((e) => e.kind === 'target' && e.id === ORRERY_COMET_ID)) cometHits++;
      if (!g.miniBoard || g.miniBoard.phase !== 'active') break;
    }
  }
  assert.ok(cometHits <= 2, `sun ejects must not line up with the comet (${cometHits}/40)`);
});

test('R11 Atlas #6: Orrery ball conservation on timer/drain/complete exits, multiball blocked, deferral during the finale consumed on the next scoop and cleared at ball end, nudge/tilt decay', () => {
  for (const reason of ['timer', 'drain', 'complete']) {
    const g = makePlayingAtlas(1160 + reason.length);
    const n0 = g.ballNumber;
    g.enterMiniBoard('orrery', { holdPos: ORRERY_HOLD, exitKick: ORRERY_EXIT_KICK });
    let entered = false;
    let exited = null;
    let fired = false;
    for (let step = 0; step < Math.round(4 / STEP); step++) {
      g.frameEvents = [];
      const ev = stepFixed(g, {});
      assert.equal(g.world.balls.length, 1, `${reason}: exactly one ball at step ${step}`);
      for (const e of ev) {
        if (e.kind === 'miniBoardEnter') entered = true;
        if (e.kind === 'miniBoardExit') exited = e.reason;
      }
      if (entered && !fired && g.miniBoard && g.miniBoard.phase === 'active') {
        fired = true;
        const b = g.world.balls[0];
        if (reason === 'timer') g.miniBoard.timeLeft = 0.04;
        else if (reason === 'drain') {
          b.x = XC;
          b.y = DRAIN_Y + 6;
          b.vx = 0;
          b.vy = 320;
        } else {
          const mb = g.miniBoard;
          const a = (p) => g.addScore(p);
          const noop = () => {};
          mb.def.onEvent(g, mb, { kind: 'scoop', id: 'brassSun' }, a, noop);
          mb.def.onEvent(g, mb, { kind: 'target', id: ORRERY_COMET_ID, bank: 'orreryComet' }, a, noop);
          const s0 = g.score;
          for (let i = 0; i < ORRERY_CLOCKWORK_WINDS; i++) mb.def.onEvent(g, mb, { kind: 'spinner', id: 'clockwork', dir: -1, speed: 600 }, a, noop);
          assert.ok(g.score >= s0 + ORRERY_COMPLETE_BONUS);
        }
      }
      if (exited) {
        const bo = g.world.balls[0];
        assert.ok(Math.abs(bo.x - ORRERY_EXIT_KICK.x) <= 2 && Math.abs(bo.y - ORRERY_EXIT_KICK.y) <= 2);
        assert.equal(bo.vy, ORRERY_EXIT_KICK.vy);
        break;
      }
    }
    assert.equal(exited, reason);
    assert.equal(g.ballNumber, n0);
    assert.equal(g.drains, 0);
    assert.equal(g.world.resets, 0);
  }

  // A falling ball through the clockwork spinner flutters it but does not wind
  {
    const g = makePlayingAtlas(1165);
    enterOrrery(g);
    const mb = g.miniBoard;
    mb.def.onEvent(g, mb, { kind: 'spinner', id: 'clockwork', dir: 1, speed: 600 }, (p) => g.addScore(p), () => {});
    assert.equal(mb.state.clockworkWinds, 0);
  }

  // Multiball blocked inside the Orrery
  {
    const g = makePlayingAtlas(1166);
    enterOrrery(g);
    assert.equal(g.isTableMultiballBlocked(), true);
    g.queueMultiball(2);
    assert.equal(g.pendingLaunches, 0);
  }

  // During the finale the entry is deferred; consumed on the next ramp in single-ball play
  {
    const g = makePlayingAtlas(1167);
    g.missions.phase = 'finale';
    g.tableState.orreryLit = true;
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'orreryRamp', ballId: g.world.balls[0].id }, (p) => g.addScore(p), () => {});
    assert.equal(g.miniBoard, null);
    assert.equal(g.deferredMiniBoard && g.deferredMiniBoard.id, 'orrery');
    assert.equal(g.tableState.orreryLit, false);
    g.missions.phase = 'active';
    // The next scoop visit in single-ball play consumes it (the Telescope hold is handed over cleanly)
    const b = g.world.balls[0];
    const sc = g.world.geo.scoops[0];
    b.x = sc.x;
    b.y = sc.y - 4;
    b.vx = 0;
    b.vy = 20;
    b.scoopCool = 0;
    const evs = runSteps(g, Math.round(0.9 / STEP), {});
    assert.equal(g.deferredMiniBoard, null);
    assert.ok(evs.some((e) => e.kind === 'miniBoardEnter' && e.id === 'orrery'));
    assert.equal(g.tableState.telescopeActive, false, 'the Telescope releases the ball it handed to the Orrery');
    g.miniBoard.timeLeft = 0.02;
    runSteps(g, Math.round(1.0 / STEP), {});
    assert.equal(g.miniBoard, null);
    const bOut = g.world.balls[0];
    runSteps(g, Math.round(0.5 / STEP), {});
    assert.ok(bOut.y > 600, 'the returned ball is not pulled back into the Telescope');
  }

  // Deferred entry is cleared at ball end
  {
    const g = makePlayingAtlas(1168);
    g.ballSaverLeft = 0;
    g.missions.phase = 'finale';
    g.missions.timer = 30;
    assert.equal(g.enterMiniBoard('orrery', { holdPos: ORRERY_HOLD }), 'deferred');
    const b = g.world.balls[0];
    b.x = XC;
    b.y = DRAIN_Y + 10;
    b.vy = 300;
    runSteps(g, Math.round(1.6 / STEP), {});
    assert.equal(g.deferredMiniBoard, null);
    assert.equal(g.miniBoard, null);
  }

  // Nudge cool-down and tilt heat decay inside the Orrery
  {
    const g = makePlayingAtlas(1169);
    enterOrrery(g);
    assert.equal(triggerNudge(g, -1), true);
    const heat = g.tiltHeat;
    runSteps(g, Math.round(0.4 / STEP), {});
    assert.equal(g.nudgeCool, 0);
    assert.ok(g.tiltHeat < heat);
  }
});

test('R11 Atlas #7: Orrery physics — VMAX on every wall/post/target and the flippers, speed cap, zero traps on grid drops (free and held flippers)', () => {
  const gs = makePlayingAtlas(1170);
  enterOrrery(gs);
  const geo = gs.world.geo;
  const rand = createRng(1171);

  for (let i = 0; i < geo.segs.length; i += 2) {
    const s = geo.segs[i];
    const mx = (s.a[0] + s.b[0]) * 0.5;
    const my = (s.a[1] + s.b[1]) * 0.5;
    const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1;
    let nx = -(s.b[1] - s.a[1]) / len;
    let ny = (s.b[0] - s.a[0]) / len;
    if (nx * (XC - mx) + ny * (500 - my) < 0) {
      nx = -nx;
      ny = -ny;
    }
    const gt = makePlayingAtlas(1200 + i);
    enterOrrery(gt);
    const b = gt.world.balls[0];
    b.x = mx + nx * (R + s.t + 18);
    b.y = my + ny * (R + s.t + 18);
    if (isOutside(b)) continue;
    b.vx = -nx * VMAX;
    b.vy = -ny * VMAX;
    for (let k = 0; k < 20; k++) {
      const ev = stepPhysics(gt.world, { left: k % 4 === 0, right: k % 4 === 2 }, rand);
      assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3);
      if (ev.some((e) => e.kind === 'drain')) break;
      assert.equal(isOutside(b), false, `tunnelled ${s.id}`);
    }
    assert.equal(gt.world.resets, 0);
  }
  for (const o of geo.circles) {
    for (const ang of [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5]) {
      const gt = makePlayingAtlas(1300);
      enterOrrery(gt);
      const b = gt.world.balls[0];
      b.x = o.x + Math.cos(ang) * (o.r + R + 16);
      b.y = o.y + Math.sin(ang) * (o.r + R + 16);
      if (isOutside(b)) continue;
      b.vx = -Math.cos(ang) * VMAX;
      b.vy = -Math.sin(ang) * VMAX;
      for (let k = 0; k < 16; k++) {
        stepPhysics(gt.world, {}, rand);
        assert.ok(Math.hypot(b.x - o.x, b.y - o.y) >= o.r + R - 3, `ball entered ${o.id}`);
      }
    }
  }

  for (const side of ['left', 'right']) {
    for (let trial = 0; trial < 8; trial++) {
      const gt = makePlayingAtlas(1400 + trial);
      enterOrrery(gt);
      const b = gt.world.balls[0];
      const f = gt.world.geo.flippers;
      const L = flipperLine(side, f.rest, f);
      const u = 0.25 + (trial / 8) * 0.6;
      b.x = L.p.x + (L.q.x - L.p.x) * u;
      b.y = L.p.y - 42;
      b.vx = 0;
      b.vy = VMAX;
      for (let k = 0; k < 20; k++) {
        const up = k >= trial % 5;
        const ev = stepPhysics(gt.world, { left: side === 'left' && up, right: side === 'right' && up }, rand);
        assert.equal(ev.some((e) => e.kind === 'drain'), false, `VMAX through the ${side} flipper`);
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
          if (Math.hypot(x - c.x, y - c.y) < R + s.t + 2) overlap = true;
        }
        for (const o of geo.circles) if (Math.hypot(x - o.x, y - o.y) < R + o.r + 2) overlap = true;
        if (overlap) continue;
        const gt = makePlayingAtlas(1500 + tested);
        enterOrrery(gt);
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
        let still = 0;
        const inp = held ? { left: true, right: true } : {};
        for (let k = 0; k < Math.round(5 / STEP); k++) {
          gt.frameEvents = [];
          const ev = stepFixed(gt, inp);
          assert.equal(ev.some((e) => e.kind === 'autoNudge'), false, `autoNudge trap at (${x},${y}) held=${held}`);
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

test('R11 Atlas #8: main board keeps its geometry and lower third (no new collidable parts), renderer mini path (cached, zero gradients, reduced-motion cut), Orrery draw wiring, enterMini hook, other tables unchanged', () => {
  // 1. Every new main-board piece is visual only: same segments, circles, ramps, scoops, flippers as before round 11
  const geo = buildAtlasGeo();
  assert.equal(geo.segs.length, 119);
  assert.equal(geo.circles.length, 21);
  let fp = 0;
  for (const s of geo.segs) fp += s.a[0] + s.a[1] * 3 + s.b[0] * 7 + s.b[1] * 11 + s.t;
  for (const c of geo.circles) fp += c.x + c.y * 3 + c.r * 7;
  assert.equal(fp.toFixed(3), GEO_FINGERPRINT_PRE_R11, 'Atlas main-board geometry must be byte-identical to before round 11');
  assert.deepEqual(
    geo.ramps.map((r) => r.id),
    ['orreryRamp', 'cometRamp'],
  );
  assert.deepEqual(geo.scoops.map((s) => s.id), ['telescope']);
  assert.deepEqual(ATLAS_TABLE.spec.flippers, { pivotX: 149, pivotY: 866, len: 87.0, rest: 0.61, up: -0.39, omegaUp: 44, alphaUp: 8800, transfer: 0.52 });
  assert.deepEqual(ATLAS_TABLE.spec.inlane, { topY: 620, midY: 792, endX: 140, endY: 848, curved: false, outX: 63.2, guideT: 2.8, postR: 3.6, postE: 0.2 });
  assert.equal(ATLAS_TABLE.gravityMult, 1.06);
  assert.equal(ATLAS_TABLE.slingKick, 980);
  assert.equal(ATLAS_TABLE.bumperKick, 850);

  // 2. Orrery draw functions: all art wired, zero gradients / shadowBlur
  const g = makePlayingAtlas(1180);
  enterOrrery(g);
  const glow = { warm: { id: 'warm' } };
  const spr = fakeSprites();
  const rec = newRec();
  drawAtlasOrreryDynamic(makeMockCtx(rec), g, g.miniBoard, 0.016, 1.0, false, glow, {}, spr);
  assert.equal(rec.gradCalls, 0);
  assert.equal(rec.shadowBlurUsed, false);
  for (const k of ['planet', 'comet', 'owl']) assert.ok(rec.drawImages.some((d) => d.img === spr[k].img), `Orrery draws ${k}`);
  assert.ok(rec.texts.some((x) => x.text.endsWith('s')), 'countdown dial');
  const recB = newRec();
  drawAtlasOrreryBumperBody(makeMockCtx(recB), ATLAS_TABLE.palette, '#d4af63', 0, 118, 404, 19, 0);
  drawAtlasOrreryStatic(makeMockCtx(recB), ATLAS_TABLE);
  assert.equal(recB.gradCalls, 0);

  // 3. Renderer: cached stage canvas inside the Orrery, normal cross-fade vs reduced-motion instant cut
  const origDoc = globalThis.document;
  const origImg = globalThis.Image;
  const mainRec = newRec();
  const loaded = [];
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
    set src(v) {
      this._src = v;
      if (v) loaded.push(v);
      if (v && typeof this.onload === 'function') this.onload();
    }
  }
  globalThis.document = { createElement: () => new FakeCanvas(false) };
  globalThis.Image = FakeImage;
  try {
    const r = createRenderer(new FakeCanvas(true));
    r.resize(390, 844);
    const gm = makePlayingAtlas(1181);
    r.render(gm, 0.016, 'en');
    enterOrrery(gm);
    r.render(gm, 0.016, 'en');
    assert.ok(r.getStageBgStats().fade < 1, 'normal motion cross-fades into the Orrery');
    r.render(gm, 0.4, 'en');
    assert.equal(r.getStageBgStats().miniKey, 'orrery');
    const s0 = r.getStageBgStats();
    mainRec.gradCalls = 0;
    for (let f = 0; f < 5; f++) r.render(gm, 0.016, 'en');
    const s1 = r.getStageBgStats();
    assert.equal(s1.bakes, s0.bakes);
    assert.equal(s1.cachedBlits, s0.cachedBlits + 5);
    assert.equal(mainRec.gradCalls, 0);
    assert.equal(mainRec.shadowBlurUsed, false);
    assert.ok(loaded.includes('img/atlas/mini-atlas-orrery.webp'));
    for (const rel of Object.values(ATLAS_SPRITES)) assert.ok(loaded.includes(rel), `${rel} loaded`);

    const rr = createRenderer(new FakeCanvas(false));
    rr.setReducedMotion(true);
    rr.resize(390, 844);
    const g2 = makePlayingAtlas(1182);
    rr.render(g2, 0.016, 'en');
    enterOrrery(g2);
    rr.render(g2, 0.016, 'en');
    assert.equal(rr.getStageBgStats().fade, 1, 'reduced motion: instant cut into the Orrery');
    assert.equal(rr.getStageBgStats().liveComposites, 0);
  } finally {
    globalThis.document = origDoc;
    globalThis.Image = origImg;
  }

  // 4. en + nl for every new label / HUD / mini key
  for (const k of [
    'label.orreryLit',
    'label.orreryEnter',
    'label.orreryComplete',
    'label.orreryPlanets',
    'label.orreryClockwork',
    'label.orrerySun',
    'label.orreryComet',
    'hud.openDome',
    'hud.enterOrrery',
    'mini.atlas.orrery.title',
    'mini.atlas.orrery.goal',
  ]) {
    assert.ok(STRINGS.en[k] && STRINGS.nl[k], `missing ${k}`);
  }

  // 5. ?test enterMini('orrery') path
  const gh = makePlayingAtlas(1183);
  assert.ok(gh.getMiniBoardDef('orrery'));
  assert.equal(gh.enterMiniBoard('orrery'), 'entering');

  // 6. The other five tables stay deterministic and never declare the Orrery
  for (const tid of ['lantern', 'tide', 'alice', 'moby', 'eighty']) {
    const a = createGame(tid, 'classic', { seed: 42 });
    const b = createGame(tid, 'classic', { seed: 42 });
    for (let i = 0; i < Math.round(4 / STEP); i++) {
      const inp = { pull: i < 40, pullAmount: 0.55, left: i % 90 === 0, right: i % 110 === 0 };
      stepFixed(a, inp);
      stepFixed(b, inp);
    }
    const sa = getGameSnapshot(a);
    const sb = getGameSnapshot(b);
    sa.balls = sa.balls.map(({ id: _id, ...rest }) => rest);
    sb.balls = sb.balls.map(({ id: _id, ...rest }) => rest);
    assert.deepEqual(sa, sb);
    assert.equal(a.getMiniBoardDef('orrery'), null);
  }
});
