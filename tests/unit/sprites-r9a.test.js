import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createGame, stepFixed } from '../../web/js/game.js';
import { TABLE_IDS } from '../../web/js/tables/index.js';
import { drawSprite } from '../../web/js/tables/common.js';
import { createRenderer, STAGE_TABLE_CONFIG } from '../../web/js/render.js';
import { ALICE_SPRITES, CHESHIRE_DURATION, WHITE_RABBIT_IDS } from '../../web/js/tables/alice.js';
import { drawAliceDynamic } from '../../web/js/tables/alice-draw.js';
import { DOUBLOON_TARGET, MOBY_SPRITES, WHALE_HALF_LEN, WHALE_RADIUS, WHALE_SURFACE_TIME, whalePoseAt } from '../../web/js/tables/moby.js';
import { drawMobyDynamic, drawMobySaucer, getWhaleDrawRect } from '../../web/js/tables/moby-draw.js';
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

function mulMat(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyMat(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function makeMockCtx(rec = null) {
  const grad = { addColorStop() {} };
  const noop = () => {};
  let mat = [1, 0, 0, 1, 0, 0];
  const stack = [];
  const ctx = new Proxy(
    {
      globalAlpha: 1,
      shadowBlur: 0,
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'low',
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
        stack.push(mat.slice());
        if (rec) rec.ops.push({ op: 'save' });
      },
      restore() {
        mat = stack.length ? stack.pop() : [1, 0, 0, 1, 0, 0];
        if (rec) rec.ops.push({ op: 'restore' });
      },
      setTransform(a, b, c, d, e, f) {
        mat = [a, b, c, d, e, f];
      },
      translate(x, y) {
        mat = mulMat(mat, [1, 0, 0, 1, x, y]);
        if (rec) rec.ops.push({ op: 'translate', x, y });
      },
      rotate(a) {
        const c = Math.cos(a);
        const s = Math.sin(a);
        mat = mulMat(mat, [c, s, -s, c, 0, 0]);
        if (rec) rec.ops.push({ op: 'rotate', a });
      },
      scale(sx, sy) {
        mat = mulMat(mat, [sx, 0, 0, sy, 0, 0]);
        if (rec) rec.ops.push({ op: 'scale', sx, sy });
      },
      arc(cx, cy, r) {
        if (rec) {
          const [wx, wy] = applyMat(mat, cx, cy);
          rec.ops.push({ op: 'arc', cx: wx, cy: wy, r });
        }
      },
      ellipse(cx, cy, rx, ry) {
        if (rec) rec.ops.push({ op: 'ellipse', cx, cy, rx, ry });
      },
      drawImage(img, x, y, w, h) {
        if (rec) {
          const dw = typeof w === 'number' ? w : img && (img.naturalWidth || img.width || 0);
          const dh = typeof h === 'number' ? h : img && (img.naturalHeight || img.height || 0);
          const c0 = applyMat(mat, x, y);
          const c1 = applyMat(mat, x + dw, y);
          const c2 = applyMat(mat, x + dw, y + dh);
          const c3 = applyMat(mat, x, y + dh);
          const corners = [c0, c1, c2, c3];
          const xs = corners.map((p) => p[0]);
          const ys = corners.map((p) => p[1]);
          const minX = Math.min(...xs);
          const maxX = Math.max(...xs);
          const minY = Math.min(...ys);
          const maxY = Math.max(...ys);
          rec.ops.push({
            op: 'drawImage',
            img,
            x,
            y,
            w: dw,
            h: dh,
            alpha: ctx.globalAlpha,
            corners,
            drawnW: Math.hypot(c1[0] - c0[0], c1[1] - c0[1]),
            drawnH: Math.hypot(c3[0] - c0[0], c3[1] - c0[1]),
            aabb: {
              minX,
              maxX,
              minY,
              maxY,
              w: maxX - minX,
              h: maxY - minY,
              cx: (minX + maxX) * 0.5,
              cy: (minY + maxY) * 0.5,
            },
          });
        }
      },
    },
    {
      get(target, prop) {
        return prop in target ? target[prop] : noop;
      },
      set(target, prop, val) {
        if (prop === 'shadowBlur' && val > 0 && rec) rec.shadowBlurUsed = true;
        if (prop === 'imageSmoothingQuality' && rec) {
          rec.smoothingWrites = (rec.smoothingWrites || 0) + 1;
        }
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
  assert.notEqual(cacheMatch[1], 'pinball-ww-v20a', 'CACHE_NAME must be bumped past v20a');

  // All 3 classics tables declare spriteUrls in STAGE_TABLE_CONFIG
  const expectedCounts = { alice: 10, moby: 10, eighty: 11 };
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
  assert.equal(totalSprites, 31);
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

/** Assert that a captured whale drawImage op covers the physics capsule within +-12% length. */
function assertWhaleDrawCoversCapsule(drawOp, pose, label) {
  assert.ok(drawOp && drawOp.aabb, `${label}: missing drawImage op`);
  const capLen = 2 * (WHALE_HALF_LEN + WHALE_RADIUS); // 122 u
  const capDiam = 2 * WHALE_RADIUS; // 36 u
  const minLen = capLen * 0.88;
  const maxLen = capLen * 1.12;
  assert.ok(
    drawOp.drawnW >= minLen && drawOp.drawnW <= maxLen,
    `${label}: drawn length ${drawOp.drawnW.toFixed(1)} must be within +-12% of capsule length ${capLen} [${minLen.toFixed(1)}, ${maxLen.toFixed(1)}]`,
  );
  assert.ok(
    drawOp.drawnH >= capDiam * 0.88,
    `${label}: drawn height ${drawOp.drawnH.toFixed(1)} must cover capsule diameter ${capDiam}`,
  );
  const centerDist = Math.hypot(drawOp.aabb.cx - pose.x, drawOp.aabb.cy - pose.y);
  assert.ok(
    centerDist <= 8,
    `${label}: drawn centre (${drawOp.aabb.cx.toFixed(1)}, ${drawOp.aabb.cy.toFixed(1)}) too far from capsule (${pose.x.toFixed(1)}, ${pose.y.toFixed(1)})`,
  );
  const capEndMinX = Math.min(pose.ax, pose.bx) - WHALE_RADIUS * 0.60;
  const capEndMaxX = Math.max(pose.ax, pose.bx) + WHALE_RADIUS * 0.60;
  const capEndMinY = Math.min(pose.ay, pose.by) - WHALE_RADIUS * 0.85;
  const capEndMaxY = Math.max(pose.ay, pose.by) + WHALE_RADIUS * 0.85;
  assert.ok(
    drawOp.aabb.minX <= capEndMinX && drawOp.aabb.maxX >= capEndMaxX,
    `${label}: drawn X [${drawOp.aabb.minX.toFixed(1)}, ${drawOp.aabb.maxX.toFixed(1)}] must cover capsule [${capEndMinX.toFixed(1)}, ${capEndMaxX.toFixed(1)}]`,
  );
  assert.ok(
    drawOp.aabb.minY <= capEndMinY && drawOp.aabb.maxY >= capEndMaxY,
    `${label}: drawn Y [${drawOp.aabb.minY.toFixed(1)}, ${drawOp.aabb.maxY.toFixed(1)}] must cover capsule [${capEndMinY.toFixed(1)}, ${capEndMaxY.toFixed(1)}]`,
  );
}

/** Assert that a saucer sprite stays strictly within 60% of the saucer radius OR outside the saucer opening. */
function assertSaucerOpeningClear(drawOp, sc, label) {
  assert.ok(drawOp && drawOp.corners && drawOp.aabb, `${label}: missing saucer sprite drawImage op`);
  const maxCornerDist = Math.max(...drawOp.corners.map(([cx, cy]) => Math.hypot(cx - sc.x, cy - sc.y)));
  const inside60 = maxCornerDist <= sc.r * 0.60;
  const nearX = Math.max(drawOp.aabb.minX, Math.min(sc.x, drawOp.aabb.maxX));
  const nearY = Math.max(drawOp.aabb.minY, Math.min(sc.y, drawOp.aabb.maxY));
  const outsideSaucer = Math.hypot(nearX - sc.x, nearY - sc.y) >= sc.r;
  assert.ok(
    inside60 || outsideSaucer,
    `${label}: sprite AABB [${drawOp.aabb.minX.toFixed(1)}..${drawOp.aabb.maxX.toFixed(1)}, ${drawOp.aabb.minY.toFixed(1)}..${drawOp.aabb.maxY.toFixed(1)}] covers saucer (${sc.x},${sc.y},r=${sc.r})`,
  );
}

test('R9a #3: Moby whale ACTUAL drawImage rect covers its physics capsule within +-12% length across lane positions & both swim directions (and rejects misplaced/30% draws)', () => {
  const surfaceDim = readWebpSize(new URL('../../web/img/moby/sprite-whale-surface.webp', import.meta.url));
  const rollDim = readWebpSize(new URL('../../web/img/moby/sprite-whale-roll.webp', import.meta.url));
  const breachDim = readWebpSize(new URL('../../web/img/moby/sprite-whale-breach.webp', import.meta.url));
  const spoutDim = readWebpSize(new URL('../../web/img/moby/sprite-spout.webp', import.meta.url));

  const g = createGame('moby', 'classic', { seed: 920 });
  const lookout = g.world.geo.rollovers[0];
  const glow = { warm: {}, sea: {}, lantern: {} };
  const tspr = {
    whaleSurface: { ready: true, img: { src: 'whale-surface', naturalWidth: surfaceDim.w, naturalHeight: surfaceDim.h } },
    whaleRoll: { ready: true, img: { src: 'whale-roll', naturalWidth: rollDim.w, naturalHeight: rollDim.h } },
    whaleBreach: { ready: true, img: { src: 'whale-breach', naturalWidth: breachDim.w, naturalHeight: breachDim.h } },
    spout: { ready: true, img: { src: 'spout', naturalWidth: spoutDim.w, naturalHeight: spoutDim.h } },
  };

  // Test both swim directions: dir = +1 (cos(p) >= 0) and dir = -1 (Math.PI - p, cos < 0)
  const samplePhases = [-1.42, -0.7, 0, 0.7, 1.42];
  const allPhases = [...samplePhases, ...samplePhases.map((p) => Math.PI - p)];

  for (const p of allPhases) {
    const pose = whalePoseAt(p);
    const ts = g.tableState;
    ts.whaleSurfaced = true;
    ts.whaleSurfaceAge = 1.2;
    ts.whaleTimer = WHALE_SURFACE_TIME - 1.2;
    ts.whaleX = pose.x;
    ts.whaleY = pose.y;
    ts.whaleAng = pose.ang;
    ts.whaleDir = pose.dir;
    ts.whaleFacing = pose.facing;
    ts.whaleRollTimer = 0;
    ts.whaleSpoutTimer = 0.8;
    g.missions.phase = 'active';

    // 1. Surface swimming sprite via ACTUAL drawMobyDynamic drawImage rect + spout at brow
    // (Use last matching drawImage because the sighting-counter plaque draws a tiny icon first)
    const recSurf = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawMobyDynamic(makeMockCtx(recSurf), g, 0.016, 0, true, glow, {}, tspr);
    const surfOps = recSurf.ops.filter((o) => o.op === 'drawImage' && o.img === tspr.whaleSurface.img);
    const surfOp = surfOps[surfOps.length - 1];
    assertWhaleDrawCoversCapsule(surfOp, pose, `whaleSurface p=${p.toFixed(2)} dir=${pose.dir}`);

    // Verify getWhaleDrawRect matches the actual drawn dimensions
    const expectedRect = getWhaleDrawRect(ts, 'whaleSurface', surfaceDim.w, surfaceDim.h);
    assert.ok(Math.abs(surfOp.drawnW - expectedRect.w) < 1e-3, 'getWhaleDrawRect width must match actual drawImage');

    // Spout must sit near the whale's front brow/head (in swim direction), not mid-back
    const spoutOp = recSurf.ops.find((o) => o.op === 'drawImage' && o.img === tspr.spout.img);
    assert.ok(spoutOp, 'Spout must draw when whaleSpoutTimer > 0');
    const spoutForward = (spoutOp.aabb.cx - pose.x) * pose.dir;
    assert.ok(
      spoutForward >= 48 && spoutForward <= 68,
      `Spout must sit near whale brow (+48..68 u forward), got ${spoutForward.toFixed(1)} u at p=${p.toFixed(2)}`,
    );

    // 2. Roll sprite on hit: covers capsule within +-12% AND clears the Lookout rollover
    ts.whaleRollTimer = 0.5;
    ts.whaleSpoutTimer = 0;
    const recRoll = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawMobyDynamic(makeMockCtx(recRoll), g, 0.016, 0, true, glow, {}, tspr);
    const rollOp = recRoll.ops.find((o) => o.op === 'drawImage' && o.img === tspr.whaleRoll.img);
    assertWhaleDrawCoversCapsule(rollOp, pose, `whaleRoll p=${p.toFixed(2)} dir=${pose.dir}`);
    const nearRollX = Math.max(rollOp.aabb.minX, Math.min(lookout.x, rollOp.aabb.maxX));
    const nearRollY = Math.max(rollOp.aabb.minY, Math.min(lookout.y, rollOp.aabb.maxY));
    assert.ok(
      Math.hypot(lookout.x - nearRollX, lookout.y - nearRollY) >= lookout.r - 0.5,
      `whaleRoll must not overlap Lookout rollover at p=${p.toFixed(2)}`,
    );

    // 3. Breach sprite on finale: covers capsule within +-12% AND clears the Lookout rollover
    ts.whaleRollTimer = 0;
    g.missions.phase = 'finale';
    const vis = {
      mobyBreachTimer: 0.8,
      mobyLastPhase: 'finale',
      mobyLastDoubJp: 0,
      mobyLastMbJp: 0,
      mobyLastChaseCombo: 0,
      mobyWasSurfaced: true,
    };
    const recBreach = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawMobyDynamic(makeMockCtx(recBreach), g, 0.016, 0, false, glow, {}, tspr, vis);
    const breachOp = recBreach.ops.find((o) => o.op === 'drawImage' && o.img === tspr.whaleBreach.img);
    assertWhaleDrawCoversCapsule(breachOp, pose, `whaleBreach p=${p.toFixed(2)} dir=${pose.dir}`);
    const nearBrX = Math.max(breachOp.aabb.minX, Math.min(lookout.x, breachOp.aabb.maxX));
    const nearBrY = Math.max(breachOp.aabb.minY, Math.min(lookout.y, breachOp.aabb.maxY));
    assert.ok(
      Math.hypot(lookout.x - nearBrX, lookout.y - nearBrY) >= lookout.r - 1.5,
      `whaleBreach must not overlap Lookout rollover at p=${p.toFixed(2)}`,
    );
  }

  // 4. Negative self-checks: moving draw to (0,0) OR scaling to 30% MUST FAIL the assertion!
  {
    const pose = whalePoseAt(0);
    const fakeImg = tspr.whaleSurface.img;
    // Moved to (0, 0)
    const recOrigin = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    const ctxOrigin = makeMockCtx(recOrigin);
    ctxOrigin.drawImage(fakeImg, -67.6, -18.6, 135.3, 37.2);
    assert.throws(
      () => assertWhaleDrawCoversCapsule(recOrigin.ops[0], pose, 'moved-to-origin'),
      'Assertion MUST fail if whale draw is moved to (0,0)',
    );
    // Scaled to 30%
    const recSmall = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    const ctxSmall = makeMockCtx(recSmall);
    ctxSmall.translate(pose.x, pose.y);
    ctxSmall.drawImage(fakeImg, -67.6 * 0.3, -18.6 * 0.3, 135.3 * 0.3, 37.2 * 0.3);
    assert.throws(
      () => assertWhaleDrawCoversCapsule(recSmall.ops.find((o) => o.op === 'drawImage'), pose, 'scaled-30pct'),
      'Assertion MUST fail if whale draw is scaled to 30%',
    );
  }

  // 5. getWhaleSurfaceRoll().scaleY is actually applied during early surfacing
  {
    const pose = whalePoseAt(0);
    const ts = g.tableState;
    ts.whaleSurfaced = true;
    ts.whaleSurfaceAge = 0.2;
    ts.whaleTimer = WHALE_SURFACE_TIME - 0.2;
    ts.whaleX = pose.x;
    ts.whaleY = pose.y;
    ts.whaleAng = pose.ang;
    ts.whaleDir = 1;
    ts.whaleRollTimer = 0;
    g.missions.phase = 'active';
    const recEmerge = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawMobyDynamic(makeMockCtx(recEmerge), g, 0.016, 1.0, false, glow, {}, tspr);
    assert.ok(
      recEmerge.ops.some((o) => o.op === 'scale' && o.sy > 0.8 && o.sy < 0.95),
      'Emerging whale must apply getWhaleSurfaceRoll().scaleY via ctx.scale',
    );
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

test('R9b #6: saucer openings uncovered, doubloon behind portholes, Alice/Eighty clearances, Fix hysteresis, Cheshire grin <=0.85, and imageSmoothingQuality=high once at setup', () => {
  const glow = { warm: {}, sea: {}, lantern: {} };

  // 1. Saucer openings are NOT covered on Moby (whaleboat) and Eighty (elephant)
  {
    const boatDim = readWebpSize(new URL('../../web/img/moby/sprite-whaleboat.webp', import.meta.url));
    const gm = createGame('moby', 'classic', { seed: 930 });
    const scM = gm.world.geo.scoops[0];
    const boatImg = { src: 'whaleboat', naturalWidth: boatDim.w, naturalHeight: boatDim.h };
    const recM = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawMobySaucer(makeMockCtx(recM), scM, gm.tableState, 1.0, false, gm.tableDef.palette, glow, {
      whaleboat: { ready: true, img: boatImg },
    });
    const boatOp = recM.ops.find((o) => o.op === 'drawImage' && o.img === boatImg);
    assertSaucerOpeningClear(boatOp, scM, 'Moby whaleboat saucer');

    const eleDim = readWebpSize(new URL('../../web/img/eighty/sprite-elephant.webp', import.meta.url));
    const ge = createGame('eighty', 'classic', { seed: 931 });
    const scE = ge.world.geo.scoops[0];
    const eleImg = { src: 'elephant', naturalWidth: eleDim.w, naturalHeight: eleDim.h };
    const recE = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawEightySaucer(makeMockCtx(recE), scE, ge.tableState, 1.0, false, ge.tableDef.palette, glow, {
      elephant: { ready: true, img: eleImg },
    });
    const eleOp = recE.ops.find((o) => o.op === 'drawImage' && o.img === eleImg);
    assertSaucerOpeningClear(eleOp, scE, 'Eighty Kiouni elephant saucer');

    // Negative check: a large sprite centered over the saucer MUST fail assertSaucerOpeningClear
    const recBad = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    const ctxBad = makeMockCtx(recBad);
    ctxBad.drawImage(eleImg, scE.x - 17, scE.y - 17, 34, 34);
    assert.throws(
      () => assertSaucerOpeningClear(recBad.ops[0], scE, 'covering-saucer'),
      'Saucer check must reject a sprite covering the opening',
    );
  }

  // 2. Moby doubloon: drawn BEFORE the 3 sighting portholes, shifted up ~6 u, h ~ 58
  {
    const doubDim = readWebpSize(new URL('../../web/img/moby/sprite-doubloon.webp', import.meta.url));
    const gm = createGame('moby', 'classic', { seed: 932 });
    const doubImg = { src: 'doubloon', naturalWidth: doubDim.w, naturalHeight: doubDim.h };
    const rec = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawMobyDynamic(makeMockCtx(rec), gm, 0.016, 1.0, false, glow, {}, {
      doubloon: { ready: true, img: doubImg },
    });
    const doubIdx = rec.ops.findIndex((o) => o.op === 'drawImage' && o.img === doubImg);
    assert.ok(doubIdx >= 0, 'Doubloon sprite must draw');
    const doubOp = rec.ops[doubIdx];
    assert.ok(Math.abs(doubOp.aabb.cy - (DOUBLOON_TARGET.y - 6)) <= 1.5, 'Doubloon must be shifted up ~6 u');
    assert.ok(doubOp.drawnH >= 56 && doubOp.drawnH <= 60, `Doubloon height must be ~58, got ${doubOp.drawnH}`);
    const portholesAfter = rec.ops
      .slice(doubIdx + 1)
      .filter((o) => o.op === 'arc' && Math.abs(o.r - 3.6) < 0.2 && o.cy < DOUBLOON_TARGET.y);
    assert.equal(portholesAfter.length, 3, 'All 3 sighting portholes must draw AFTER the doubloon sprite');
  }

  // 3. Alice: Cheshire clears WR0, Card Guard clears CG1..CG5 pads, Cheshire Grin smaller & <= 0.85 opacity
  {
    const ga = createGame('alice', 'classic', { seed: 933 });
    ga.tableState.cheshireTimer = CHESHIRE_DURATION - 1.0;
    ga.tableState.cheshireAlpha = 1.0;
    const cheshDim = readWebpSize(new URL('../../web/img/alice/sprite-cheshire.webp', import.meta.url));
    const grinDim = readWebpSize(new URL('../../web/img/alice/sprite-grin.webp', import.meta.url));
    const guardDim = readWebpSize(new URL('../../web/img/alice/sprite-card-guard.webp', import.meta.url));
    const cheshImg = { src: 'cheshire', naturalWidth: cheshDim.w, naturalHeight: cheshDim.h };
    const grinImg = { src: 'grin', naturalWidth: grinDim.w, naturalHeight: grinDim.h };
    const guardImg = { src: 'card-guard', naturalWidth: guardDim.w, naturalHeight: guardDim.h };
    const tspr = {
      cheshire: { ready: true, img: cheshImg },
      grin: { ready: true, img: grinImg },
      cardGuard: { ready: true, img: guardImg },
    };
    const rec = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawAliceDynamic(makeMockCtx(rec), ga, 0.016, 1.0, false, glow, {}, tspr);

    // Cheshire Cat must not overlap WR0 [35, 342]-[35, 380]
    const cheshOp = rec.ops.find((o) => o.op === 'drawImage' && o.img === cheshImg);
    assert.ok(cheshOp, 'Cheshire Cat must draw');
    const overlapsWR0 =
      cheshOp.aabb.minX <= 42 && cheshOp.aabb.maxX >= 28 && cheshOp.aabb.minY <= 382 && cheshOp.aabb.maxY >= 340;
    assert.equal(overlapsWR0, false, 'Cheshire Cat must not cover WR0 rabbit target');

    // Cheshire Grin must be smaller (<= 26 u) and at most 0.85 opacity (both normal & reducedMotion)
    const grinOp = rec.ops.find((o) => o.op === 'drawImage' && o.img === grinImg);
    assert.ok(grinOp, 'Cheshire Grin must draw');
    assert.ok(grinOp.drawnH <= 26, `Cheshire Grin must be smaller (<= 26 u), got ${grinOp.drawnH}`);
    assert.ok(grinOp.alpha <= 0.85, `Cheshire Grin opacity must be <= 0.85, got ${grinOp.alpha}`);
    const recRM = { ops: [], gradCalls: 0, shadowBlurUsed: false };
    drawAliceDynamic(makeMockCtx(recRM), ga, 0.016, 1.0, true, glow, {}, tspr);
    const grinOpRM = recRM.ops.find((o) => o.op === 'drawImage' && o.img === grinImg);
    assert.ok(grinOpRM && grinOpRM.alpha <= 0.85, 'Reduced-motion Cheshire Grin opacity must also be <= 0.85');

    // Card Guard must not overlap any drop-target pad (x in [461, 478], y in [412, 566])
    const guardOps = rec.ops.filter((o) => o.op === 'drawImage' && o.img === guardImg);
    assert.ok(guardOps.length >= 1, 'Card Guard must draw while drop targets are standing');
    for (const op of guardOps) {
      const overlapsPad =
        op.aabb.minX <= 478 && op.aabb.maxX >= 461 && op.aabb.minY <= 566 && op.aabb.maxY >= 412;
      assert.equal(overlapsPad, false, 'Card Guard must not sit on top of drop-target pads');
    }
  }

  // 4. Eighty: Reform Club & Fogg clear of railway return track (x in [68, 134]), Fix hysteresis works, no per-draw smoothing writes
  {
    const ge = createGame('eighty', 'classic', { seed: 934 });
    const rcDim = readWebpSize(new URL('../../web/img/eighty/sprite-reform-club.webp', import.meta.url));
    const foggDim = readWebpSize(new URL('../../web/img/eighty/sprite-fogg.webp', import.meta.url));
    const fixDim = readWebpSize(new URL('../../web/img/eighty/sprite-fix.webp', import.meta.url));
    const rcImg = { src: 'reform-club', naturalWidth: rcDim.w, naturalHeight: rcDim.h };
    const foggImg = { src: 'fogg', naturalWidth: foggDim.w, naturalHeight: foggDim.h };
    const fixImg = { src: 'fix', naturalWidth: fixDim.w, naturalHeight: fixDim.h };
    const tspr = {
      reformClub: { ready: true, img: rcImg },
      fogg: { ready: true, img: foggImg },
      fix: { ready: true, img: fixImg },
    };
    const recRC = { ops: [], gradCalls: 0, shadowBlurUsed: false, smoothingWrites: 0 };
    drawEightyReformTargets(
      makeMockCtx(recRC),
      ge.world.geo.standTargets,
      ge.tableState.reformLit,
      {},
      ge.tableDef.palette,
      glow,
      tspr,
      ge.missions,
    );
    const rcOp = recRC.ops.find((o) => o.op === 'drawImage' && o.img === rcImg);
    assert.ok(rcOp, 'Reform Club sprite must draw');
    assert.ok(rcOp.aabb.minX > 136 || rcOp.aabb.minY > 664, 'Reform Club must sit clear of the railway return track');

    const vis = {
      eightyLastLegs: 0,
      eightyPassTimer: 0,
      eightyPassStartAng: -Math.PI * 0.5,
      eightyLastRank: -1,
      eightyLastPhase: '',
      eightyLastCycle: -1,
      eightyFoggTimer: 0,
      eightyFixPos: -1,
      eightyFixFaceRight: null,
    };
    const recDyn = { ops: [], gradCalls: 0, shadowBlurUsed: false, smoothingWrites: 0 };
    drawEightyDynamic(makeMockCtx(recDyn), ge, 0.016, 1.0, false, glow, {}, tspr, vis);
    const foggOp = recDyn.ops.find((o) => o.op === 'drawImage' && o.img === foggImg);
    assert.ok(foggOp, 'Fogg must draw at rank start');
    assert.ok(foggOp.aabb.minX > 136 || foggOp.aabb.minY > 664, 'Fogg must sit clear of the railway return track');
    assert.equal(recDyn.smoothingWrites, 0, 'imageSmoothingQuality must NOT be written per draw call');

    // Fix flip hysteresis around FX0 (mx = 153): stays facing right across deadband [-18, +18]
    const fixVis = { eightyFixPos: -1, eightyFixFaceRight: null };
    const stepFix = (bx) => {
      const r = { ops: [], gradCalls: 0, shadowBlurUsed: false };
      drawEightyFixTarget(
        makeMockCtx(r),
        ge.world.geo.standTargets,
        ge.tableState,
        {},
        1.0,
        false,
        ge.tableDef.palette,
        glow,
        tspr,
        [{ x: bx, y: 630 }],
        fixVis,
      );
      return r.ops.some((o) => o.op === 'scale' && o.sx === -1);
    };
    assert.equal(stepFix(195), true, 'Ball well to right -> Fix faces right');
    assert.equal(stepFix(145), true, 'Ball crosses slightly left (-8 u inside deadband) -> Fix holds right');
    assert.equal(stepFix(120), false, 'Ball well to left (-33 u past deadband) -> Fix flips left');
    assert.equal(stepFix(162), false, 'Ball crosses slightly right (+9 u inside deadband) -> Fix holds left');
  }

  // 5. Renderer sets imageSmoothingQuality = 'high' once at context setup / resize, not per frame
  {
    const origDoc = globalThis.document;
    const origImg = globalThis.Image;
    const mainRec = { ops: [], gradCalls: 0, shadowBlurUsed: false, smoothingWrites: 0 };
    class FakeCanvas {
      constructor(rec = null) {
        this.width = 390;
        this.height = 844;
        this.style = {};
        this._ctx = makeMockCtx(rec);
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
      }
      get src() {
        return this._src;
      }
      set src(v) {
        this._src = v;
        if (v && typeof this.onload === 'function') this.onload();
      }
    }
    globalThis.document = { createElement: () => new FakeCanvas(null) };
    globalThis.Image = FakeImage;
    try {
      const mainCanvas = new FakeCanvas(mainRec);
      const renderer = createRenderer(mainCanvas);
      assert.equal(mainCanvas._ctx.imageSmoothingQuality, 'high', 'Context setup must set imageSmoothingQuality = high');
      renderer.resize(390, 844);
      assert.equal(mainCanvas._ctx.imageSmoothingQuality, 'high', 'Resize must preserve imageSmoothingQuality = high');
      const writesAfterSetup = mainRec.smoothingWrites;
      const g = createGame('eighty', 'classic', { seed: 935 });
      g.phase = 'playing';
      renderer.render(g, 0.016, 'en');
      renderer.render(g, 0.016, 'en');
      assert.equal(mainRec.smoothingWrites, writesAfterSetup, 'Rendering frames must not set imageSmoothingQuality per draw call');
    } finally {
      globalThis.document = origDoc;
      globalThis.Image = origImg;
    }
  }
});
