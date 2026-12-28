import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createGame, stepFixed } from '../../web/js/game.js';
import { TABLE_IDS } from '../../web/js/tables/index.js';
import { drawSprite } from '../../web/js/tables/common.js';
import { createRenderer, STAGE_TABLE_CONFIG } from '../../web/js/render.js';
import { ALICE_SPRITES, WHITE_RABBIT_IDS } from '../../web/js/tables/alice.js';
import { drawAliceDynamic } from '../../web/js/tables/alice-draw.js';
import { MOBY_SPRITES, WHALE_HALF_LEN, WHALE_RADIUS, whalePoseAt } from '../../web/js/tables/moby.js';
import { drawMobyDynamic, getWhaleDrawRect } from '../../web/js/tables/moby-draw.js';
import { EIGHTY_SPRITES } from '../../web/js/tables/eighty.js';
import { drawEightyDynamic, drawEightyFixTarget, drawEightyReformTargets, drawEightySaucer, drawEightyLegCue } from '../../web/js/tables/eighty-draw.js';
import { createBot } from './bots.mjs';

/** Read actual pixel width & height from a WebP file header (VP8X or VP8L). */
function readWebpSize(fileUrl) {
  const buf = fs.readFileSync(fileUrl);
  const chunk = buf.subarray(12, 16).toString('ascii');
  if (chunk === 'VP8X') {
    const w = 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16));
    const h = 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16));
    return { w, h };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return { w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 };
  }
  throw new Error(`Unsupported WebP header chunk "${chunk}" in ${fileUrl}`);
}

function makeMockCtx(rec = null) {
  const grad = { addColorStop() {} };
  const noop = () => {};
  const ctx = new Proxy(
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
      measureText: (s) => ({ width: String(s || '').length * 7 }),
      save() {
        if (rec) rec.ops.push({ op: 'save' });
      },
      restore() {
        if (rec) rec.ops.push({ op: 'restore' });
      },
      translate(x, y) {
        if (rec) rec.ops.push({ op: 'translate', x, y });
      },
      rotate(a) {
        if (rec) rec.ops.push({ op: 'rotate', a });
      },
      scale(sx, sy) {
        if (rec) rec.ops.push({ op: 'scale', sx, sy });
      },
      ellipse(cx, cy, rx, ry) {
        if (rec) rec.ops.push({ op: 'ellipse', cx, cy, rx, ry });
      },
      drawImage(img, x, y, w, h) {
        if (rec) rec.ops.push({ op: 'drawImage', img, x, y, w, h, alpha: ctx.globalAlpha });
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
  return ctx;
}

test('R9a #1: every sprite URL resolves to a WebP file in web/img and is precached in web/sw.js with bumped CACHE_NAME', () => {
  const swSrc = fs.readFileSync(new URL('../../web/sw.js', import.meta.url), 'utf8');
  const cacheMatch = swSrc.match(/CACHE_NAME\s*=\s*'([^']+)'/);
  assert.ok(cacheMatch, 'web/sw.js must define CACHE_NAME');
  assert.notEqual(cacheMatch[1], 'pinball-ww-v19d', 'CACHE_NAME must be bumped past v19d');

  // All 3 classics tables declare spriteUrls in STAGE_TABLE_CONFIG
  const expectedCounts = { alice: 8, moby: 8, eighty: 9 };
  let totalSprites = 0;
  for (const [tid, count] of Object.entries(expectedCounts)) {
    const cfg = STAGE_TABLE_CONFIG[tid];
    assert.ok(cfg && cfg.spriteUrls, `${tid} must have spriteUrls in STAGE_TABLE_CONFIG`);
    const urls = Object.values(cfg.spriteUrls);
    assert.equal(urls.length, count, `${tid} sprite count must be ${count}`);
    for (const rel of urls) {
      assert.ok(rel.startsWith('img/') && rel.endsWith('.webp'), `Sprite URL must live under web/img: ${rel}`);
      const abs = new URL(`../../web/${rel}`, import.meta.url);
      assert.equal(fs.existsSync(abs), true, `Sprite file missing on disk: web/${rel}`);
      const dim = readWebpSize(abs);
      assert.ok(dim.w > 0 && dim.h > 0 && Math.max(dim.w, dim.h) <= 320, `Sprite ${rel} dimensions out of bounds: ${dim.w}x${dim.h}`);
      assert.ok(swSrc.includes(`./${rel}`), `Sprite ./${rel} must be in web/sw.js precache`);
      totalSprites++;
    }
  }
  assert.equal(totalSprites, 25);
  assert.deepEqual(STAGE_TABLE_CONFIG.alice.spriteUrls, ALICE_SPRITES);
  assert.deepEqual(STAGE_TABLE_CONFIG.moby.spriteUrls, MOBY_SPRITES);
  assert.deepEqual(STAGE_TABLE_CONFIG.eighty.spriteUrls, EIGHTY_SPRITES);
});

test('R9a #2: drawSprite preserves aspect ratio, handles flipX/alpha/rot/shadow without shadowBlur or per-frame gradients, and draws nothing when not ready', () => {
  // 1. Not-ready / missing / zero-dimension fake images must draw NOTHING
  for (const badRec of [
    null,
    undefined,
    {},
    { ready: false, img: { naturalWidth: 320, naturalHeight: 88 } },
    { ready: true, img: null },
    { ready: true, img: { naturalWidth: 0, naturalHeight: 88 } },
    { ready: true, img: { naturalWidth: 320, naturalHeight: 0 } },
  ]) {
    const rec = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    const drawn = drawSprite(makeMockCtx(rec), badRec, 100, 200, 50);
    assert.equal(drawn, false, 'drawSprite must return false when not ready');
    assert.equal(rec.ops.length, 0, 'drawSprite must perform zero canvas ops when not ready');
  }

  // 2. Ready fake images preserve aspect ratio accurately across varied aspect ratios
  const cases = [
    { iw: 320, ih: 88, h: 50 },
    { iw: 114, ih: 320, h: 34 },
    { iw: 306, ih: 320, h: 36 },
  ];
  for (const { iw, ih, h } of cases) {
    const fakeImg = { naturalWidth: iw, naturalHeight: ih };
    const rec = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    const ok = drawSprite(makeMockCtx(rec), { ready: true, img: fakeImg }, 200, 300, h, {
      flipX: true,
      alpha: 0.75,
      rot: 0.2,
      shadow: true,
    });
    assert.equal(ok, true);
    assert.equal(rec.gradCalls, 0, 'drawSprite must not allocate gradients per frame');
    assert.equal(rec.shadowBlurUsed, false, 'drawSprite must never use shadowBlur');

    const imgOp = rec.ops.find((o) => o.op === 'drawImage' && o.img === fakeImg);
    assert.ok(imgOp, 'Expected drawImage call for sprite');
    const expectedW = h * (iw / ih);
    assert.ok(Math.abs(imgOp.w - expectedW) < 1e-6, `Expected width ${expectedW}, got ${imgOp.w}`);
    assert.ok(Math.abs(imgOp.h - h) < 1e-6, `Expected height ${h}, got ${imgOp.h}`);
    assert.ok(Math.abs(imgOp.w / imgOp.h - iw / ih) < 1e-6, 'Aspect ratio must match native image');
    assert.ok(Math.abs(imgOp.alpha - 0.75) < 1e-6, 'Alpha option must be applied');
    assert.ok(rec.ops.some((o) => o.op === 'scale' && o.sx === -1 && o.sy === 1), 'flipX must mirror horizontally');
    assert.ok(rec.ops.some((o) => o.op === 'rotate' && Math.abs(o.a - 0.2) < 1e-6), 'rot must rotate sprite');
    assert.ok(
      rec.ops.some((o) => o.op === 'ellipse' || (o.op === 'drawImage' && o.img !== fakeImg)),
      'shadow:true must draw soft ellipse shadow',
    );
  }

  // 3. shadow:false draws only the sprite image (no shadow ellipse or shadow bitmap)
  {
    const fakeImg = { naturalWidth: 320, naturalHeight: 201 };
    const rec = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawSprite(makeMockCtx(rec), { ready: true, img: fakeImg }, 254, 232, 30, { shadow: false });
    assert.equal(rec.ops.filter((o) => o.op === 'ellipse').length, 0);
    assert.equal(rec.ops.filter((o) => o.op === 'drawImage').length, 1);
  }
});

test('R9a #3: Moby whale drawn rect covers its physics capsule at several lane positions (real WebP aspect ratios)', () => {
  const surfaceDim = readWebpSize(new URL('../../web/img/moby/sprite-whale-surface.webp', import.meta.url));
  const rollDim = readWebpSize(new URL('../../web/img/moby/sprite-whale-roll.webp', import.meta.url));
  const breachDim = readWebpSize(new URL('../../web/img/moby/sprite-whale-breach.webp', import.meta.url));

  const lanePhases = [-1.42, -1.15, -0.5, 0, 0.5, 1.15, 1.42];
  const variants = [
    ['whaleSurface', surfaceDim],
    ['whaleRoll', rollDim],
    ['whaleBreach', breachDim],
  ];

  for (const p of lanePhases) {
    const pose = whalePoseAt(p);
    const ts = { whaleX: pose.x, whaleY: pose.y, whaleAng: pose.ang, whaleDir: pose.dir };
    // Exact AABB of the physics capsule segment (ax,ay)-(bx,by) inflated by WHALE_RADIUS
    const capMinX = Math.min(pose.ax, pose.bx) - WHALE_RADIUS;
    const capMaxX = Math.max(pose.ax, pose.bx) + WHALE_RADIUS;
    const capMinY = Math.min(pose.ay, pose.by) - WHALE_RADIUS;
    const capMaxY = Math.max(pose.ay, pose.by) + WHALE_RADIUS;
    const capLen = 2 * (WHALE_HALF_LEN + WHALE_RADIUS);

    for (const [key, dim] of variants) {
      const rect = getWhaleDrawRect(ts, key, dim.w, dim.h);
      assert.ok(rect.w >= capLen, `${key} at p=${p}: drawn width (${rect.w.toFixed(1)}) must cover capsule length (${capLen})`);
      assert.ok(rect.x <= capMinX + 1e-6, `${key} at p=${p}: left edge ${rect.x.toFixed(2)} must be <= ${capMinX.toFixed(2)}`);
      assert.ok(rect.x + rect.w >= capMaxX - 1e-6, `${key} at p=${p}: right edge ${(rect.x + rect.w).toFixed(2)} must be >= ${capMaxX.toFixed(2)}`);
      assert.ok(rect.y <= capMinY + 1e-6, `${key} at p=${p}: top edge ${rect.y.toFixed(2)} must be <= ${capMinY.toFixed(2)}`);
      assert.ok(rect.y + rect.h >= capMaxY - 1e-6, `${key} at p=${p}: bottom edge ${(rect.y + rect.h).toFixed(2)} must be >= ${capMaxY.toFixed(2)}`);
    }
  }
});

test('R9a #4: on-board sprite behaviours (Alice rabbit hop, Moby roll/flukes/breach/spout, 80 Days Fix flip & story sprites) and layer order under balls', () => {
  const mkSpr = (src, w, h) => ({ ready: true, img: { src, naturalWidth: w, naturalHeight: h } });
  const glow = { warm: {}, sea: {}, lantern: {} };

  // A. Alice: rabbit-watch standing, rabbit-hop when moving (flips to travel direction), bottle & cake size icons
  {
    const g = createGame('alice', 'classic', { seed: 910 });
    const vis = { rabbitPos: -1, rabbitFromX: 0, rabbitFromY: 0, rabbitToX: 0, rabbitToY: 0, rabbitMoveT: 1 };
    const tspr = {
      rabbitWatch: mkSpr('rabbit-watch', 153, 320),
      rabbitHop: mkSpr('rabbit-hop', 279, 320),
      caterpillar: mkSpr('caterpillar', 224, 320),
      cheshire: mkSpr('cheshire', 320, 267),
      grin: mkSpr('grin', 320, 201),
      cardGuard: mkSpr('card-guard', 159, 320),
      bottle: mkSpr('bottle', 193, 320),
      cake: mkSpr('cake', 320, 241),
    };
    const r1 = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawAliceDynamic(makeMockCtx(r1), g, 0.016, 1.0, false, glow, {}, tspr, vis);
    assert.ok(r1.ops.some((o) => o.op === 'drawImage' && o.img === tspr.rabbitWatch.img), 'Standing rabbit uses rabbit-watch');
    assert.ok(r1.ops.some((o) => o.op === 'drawImage' && o.img === tspr.bottle.img), 'Shrink icon uses bottle sprite');
    assert.ok(r1.ops.some((o) => o.op === 'drawImage' && o.img === tspr.cake.img), 'Grow icon uses cake sprite');
    assert.ok(r1.ops.some((o) => o.op === 'drawImage' && o.img === tspr.cardGuard.img), 'Card-guard targets use card-guard sprite');

    // Rabbit moves from WR0 (left) -> WR2 (right): must draw rabbit-hop while moving!
    g.tableState.rabbitPos = WHITE_RABBIT_IDS.indexOf('WR2');
    const r2 = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawAliceDynamic(makeMockCtx(r2), g, 0.05, 1.05, false, glow, {}, tspr, vis);
    assert.ok(r2.ops.some((o) => o.op === 'drawImage' && o.img === tspr.rabbitHop.img), 'Moving rabbit uses rabbit-hop');

    // Under reduced motion, rabbit snaps immediately to rabbit-watch (no hop animation)
    g.tableState.rabbitPos = 0;
    const r3 = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawAliceDynamic(makeMockCtx(r3), g, 0.05, 1.1, true, glow, {}, tspr, vis);
    assert.ok(r3.ops.some((o) => o.op === 'drawImage' && o.img === tspr.rabbitWatch.img), 'Reduced motion skips hop transition');
  }

  // B. Moby: roll on hit + spout, breach on finale/jackpot (suppressed under reducedMotion), pequod & doubloon
  {
    const g = createGame('moby', 'classic', { seed: 911 });
    const tspr = {
      whaleSurface: mkSpr('whale-surface', 320, 88),
      whaleRoll: mkSpr('whale-roll', 320, 302),
      whaleFlukes: mkSpr('whale-flukes', 320, 304),
      whaleBreach: mkSpr('whale-breach', 320, 316),
      pequod: mkSpr('pequod', 320, 251),
      whaleboat: mkSpr('whaleboat', 320, 81),
      doubloon: mkSpr('doubloon', 148, 320),
      spout: mkSpr('spout', 149, 320),
    };
    const vis = {
      mobyBreachTimer: 0,
      mobyLastPhase: 'active',
      mobyLastDoubJp: 0,
      mobyLastMbJp: 0,
      mobyLastChaseCombo: 0,
      mobyWasSurfaced: true,
    };

    // Hit roll + spout + pequod + doubloon
    g.tableState.whaleSurfaced = true;
    g.tableState.whaleRollTimer = 0.6;
    g.tableState.whaleSpoutTimer = 1.0;
    const rRoll = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawMobyDynamic(makeMockCtx(rRoll), g, 0.016, 1.0, false, glow, {}, tspr, vis);
    assert.ok(rRoll.ops.some((o) => o.op === 'drawImage' && o.img === tspr.whaleRoll.img), 'Hit whale uses whale-roll');
    assert.ok(rRoll.ops.some((o) => o.op === 'drawImage' && o.img === tspr.spout.img), 'Whale hit draws spout sprite');
    assert.ok(rRoll.ops.some((o) => o.op === 'drawImage' && o.img === tspr.pequod.img), 'Pequod sprite drawn on playfield');
    assert.ok(rRoll.ops.some((o) => o.op === 'drawImage' && o.img === tspr.doubloon.img), 'Doubloon sprite drawn on target');

    // Finale triggers brief whale-breach; reducedMotion suppresses breach animation
    g.missions.phase = 'finale';
    g.tableState.whaleRollTimer = 0;
    const rBreach = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawMobyDynamic(makeMockCtx(rBreach), g, 0.016, 1.1, false, glow, {}, tspr, vis);
    assert.ok(rBreach.ops.some((o) => o.op === 'drawImage' && o.img === tspr.whaleBreach.img), 'Finale triggers whale-breach');

    const rRM = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawMobyDynamic(makeMockCtx(rRM), g, 0.016, 1.2, true, glow, {}, tspr, vis);
    assert.equal(rRM.ops.some((o) => o.op === 'drawImage' && o.img === tspr.whaleBreach.img), false, 'Reduced motion suppresses breach animation');
  }

  // C. 80 Days: Fix flips to face ball's side, Reform Club vignette, Kiouni saucer, transport leg cue, Passepartout run, Fogg rank start, Aouda in India leg
  {
    const g = createGame('eighty', 'classic', { seed: 912 });
    const tspr = {
      fogg: mkSpr('fogg', 114, 320),
      passepartout: mkSpr('passepartout', 207, 320),
      fix: mkSpr('fix', 146, 320),
      aouda: mkSpr('aouda', 118, 320),
      train: mkSpr('train', 320, 130),
      steamer: mkSpr('steamer', 320, 152),
      elephant: mkSpr('elephant', 306, 320),
      sledge: mkSpr('sledge', 317, 320),
      reformClub: mkSpr('reform-club', 320, 261),
    };

    // Fix faces ball on right (flipX=true because sprite-fix faces left) vs ball on left (no flip)
    const rFixRight = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawEightyFixTarget(
      makeMockCtx(rFixRight),
      g.world.geo.standTargets,
      g.tableState,
      {},
      1.0,
      false,
      g.tableDef.palette,
      glow,
      tspr,
      [{ x: 420, y: 600 }],
    );
    assert.ok(rFixRight.ops.some((o) => o.op === 'scale' && o.sx === -1), 'Fix must flip horizontally when ball is on his right');

    const rFixLeft = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawEightyFixTarget(
      makeMockCtx(rFixLeft),
      g.world.geo.standTargets,
      g.tableState,
      {},
      1.0,
      false,
      g.tableDef.palette,
      glow,
      tspr,
      [{ x: 50, y: 600 }],
    );
    assert.equal(rFixLeft.ops.some((o) => o.op === 'scale' && o.sx === -1), false, 'Fix must not flip when ball is on his left');

    // Reform Club vignette + Kiouni saucer + leg cue sprites
    const rExtras = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    const eCtx = makeMockCtx(rExtras);
    drawEightyReformTargets(eCtx, g.world.geo.standTargets, g.tableState.reformLit, {}, g.tableDef.palette, glow, tspr, g.missions);
    drawEightySaucer(eCtx, g.world.geo.scoops[0], g.tableState, 1.0, false, g.tableDef.palette, glow, tspr);
    drawEightyLegCue(eCtx, g, 1.0, false, glow, tspr);
    assert.ok(rExtras.ops.some((o) => o.op === 'drawImage' && o.img === tspr.reformClub.img), 'Reform Club targets draw reform-club vignette');
    assert.ok(rExtras.ops.some((o) => o.op === 'drawImage' && o.img === tspr.elephant.img), 'Kiouni saucer draws elephant sprite');
    assert.ok(rExtras.ops.some((o) => o.op === 'drawImage' && o.img === tspr.train.img), 'Leg 1 cue draws train sprite');

    // Rank start -> Fogg; Leg stamped -> Passepartout; India leg (stop 3) -> Aouda
    const vis = {
      eightyLastLegs: 0,
      eightyPassTimer: 0,
      eightyPassStartAng: -Math.PI * 0.5,
      eightyLastRank: -1,
      eightyLastPhase: '',
      eightyLastCycle: -1,
      eightyFoggTimer: 0,
    };
    g.tableState.legsCompleted = 1;
    g.tableState.currentStop = 3; // India leg
    const rChars = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawEightyDynamic(makeMockCtx(rChars), g, 0.016, 1.0, false, glow, {}, tspr, vis);
    assert.ok(rChars.ops.some((o) => o.op === 'drawImage' && o.img === tspr.fogg.img), 'Fogg stands by Reform Club at rank start');
    assert.ok(rChars.ops.some((o) => o.op === 'drawImage' && o.img === tspr.passepartout.img), 'Passepartout runs along route on leg stamp');
    assert.ok(rChars.ops.some((o) => o.op === 'drawImage' && o.img === tspr.aouda.img), 'Aouda appears near elephant saucer on India leg');
  }

  // D. Full renderer draw order: on-board sprites ALWAYS draw BEFORE playfield balls!
  const origDoc = globalThis.document;
  const origImg = globalThis.Image;
  const mainOps = [];
  class FakeCanvas {
    constructor(isMain = false) {
      this.width = 390;
      this.height = 844;
      this.style = {};
      this._ctx = makeMockCtx(isMain ? { ops: mainOps, gradCalls: 0, shadowBlurUsed: false } : null);
    }
    getContext() {
      return this._ctx;
    }
  }
  class FakeImage {
    constructor() {
      this._src = '';
      this.naturalWidth = 320;
      this.naturalHeight = 200;
      this.onload = null;
      this.onerror = null;
    }
    get src() {
      return this._src;
    }
    set src(val) {
      this._src = val;
      if (val && typeof this.onload === 'function') this.onload();
    }
  }
  globalThis.document = { createElement: () => new FakeCanvas(false) };
  globalThis.Image = FakeImage;
  try {
    const renderer = createRenderer(new FakeCanvas(true));
    renderer.resize(390, 844);
    for (const [tid, sampleSrc] of [
      ['alice', 'img/alice/sprite-caterpillar.webp'],
      ['moby', 'img/moby/sprite-whale-surface.webp'],
      ['eighty', 'img/eighty/sprite-fix.webp'],
    ]) {
      const g = createGame(tid, 'classic', { seed: 915 });
      g.phase = 'playing';
      g.world.balls[0].x = 254;
      g.world.balls[0].y = 420;
      mainOps.length = 0;
      renderer.render(g, 0.016, 'en');
      const sprIdx = mainOps.findIndex((o) => o.op === 'drawImage' && o.img && o.img.src === sampleSrc);
      const ballIdx = mainOps.findIndex(
        (o) => o.op === 'drawImage' && Math.abs(o.x + o.w * 0.5 - 254) < 5 && Math.abs(o.y + o.h * 0.5 - 420) < 5,
      );
      assert.ok(sprIdx >= 0 && ballIdx > sprIdx, `${tid}: sprite (${sprIdx}) must draw BEFORE ball (${ballIdx})`);
    }
  } finally {
    globalThis.document = origDoc;
    globalThis.Image = origImg;
  }
});

test('R9a #5: determinism of all six tables unchanged vs pre-R9a baseline (exact score and ball-path hash)', () => {
  const BASELINE = {
    lantern: { score: 800, hash: 1029605262 },
    tide: { score: 650, hash: 2516670373 },
    atlas: { score: 568, hash: 1269496611 },
    alice: { score: 890, hash: 3062647628 },
    moby: { score: 936, hash: 1313718892 },
    eighty: { score: 950, hash: 3488475143 },
  };

  const runHash = (tid) => {
    const g = createGame(tid, 'classic', { seed: 901 });
    const bot = createBot('length');
    let h = 2166136261 >>> 0;
    const mix = (n) => {
      h ^= Math.round(n * 100) | 0;
      h = Math.imul(h, 16777619) >>> 0;
    };
    for (let i = 0; i < 900; i++) {
      g.frameEvents = [];
      const inp = g.phase === 'ready' ? { pull: i % 50 < 38 } : bot(g);
      stepFixed(g, inp);
      if (i % 10 === 0) {
        mix(g.score);
        for (const b of g.world.balls) {
          mix(b.x);
          mix(b.y);
          mix(b.r);
        }
      }
    }
    return { score: g.score, hash: h >>> 0 };
  };

  assert.equal(TABLE_IDS.length, 6);
  for (const tid of TABLE_IDS) {
    const r1 = runHash(tid);
    const r2 = runHash(tid);
    assert.deepEqual(r1, r2, `${tid}: repeated simulation must be deterministic`);
    assert.deepEqual(r1, BASELINE[tid], `${tid}: determinism must match pre-R9a baseline`);
  }
});
