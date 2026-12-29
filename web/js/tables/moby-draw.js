// Table-specific maritime drawing for Table 5: Moby-Dick (nl: Moby Dick).
// Dawn on the open Atlantic: warm dawn horizon glow fading into slate-green sea, sail-canvas cream,
// tar black, whalebone ivory, rust red, old brass, and calm pale-blue St Elmo's Fire.
// Story visible on the playfield: grand central moving white whale (~130x36 u with smooth turnarounds,
// spout, sounding wake & visible sighting tally), 8 distinct coloured ship flag inserts along the
// Gam Orbit (with ship name banner as each lights), gold doubloon nailed to the mainmast,
// 3-rung brass porthole sighting ladder, Crow's Nest on the Masthead Ramp, Lower the Boats whaleboat saucer,
// Spouter-Inn wooden tavern sign targets, Pequod's oak deck planks & coiled rope lower third,
// and rising Finale centre post. Zero per-frame gradients or shadowBlur (all glows via pre-rendered sprites).

import { W, H, XL, LANE_X, XC } from '../physics.js';
import { drawApronCameo, drawOvalPortrait, drawSprite } from './common.js';
import {
  WHALE_HALF_LEN,
  WHALE_RADIUS,
  WHALE_LANE,
  WHALE_SURFACE_TIME,
  GAM_SHIPS,
  DOUBLOON_TARGET,
  CENTRE_POST,
  SPOUTER_IDS,
  DECK_CLIMBS_REQUIRED,
  DECK_DURATION_S,
  DECK_DOUBLOON_ID,
  DECK_TRYWORKS_HITS,
  isMobyLookoutLit,
} from './moby.js';

// Pre-allocated sprite option objects & deck lamp/portrait specs (zero per-frame allocations)
const SPR_OPTS = { flipX: false, scaleY: 1, alpha: 1, rot: 0, shadow: true };
const SPR_NO_SHADOW = Object.freeze({ shadow: false });
const SPR_BOAT_OPTS = Object.freeze({ rot: 0, shadow: true });
const SPR_DOUBLOON_OPTS = Object.freeze({ shadow: true });
const DECK_LAMPS = Object.freeze([
  Object.freeze({ x: 186, y: 552, field: 'wheelDone', sym: '⊕' }),
  Object.freeze({ x: 231, y: 544, field: 'ropesDone', sym: '◎' }),
  Object.freeze({ x: 277, y: 544, field: 'tryWorksDone', sym: '◈' }),
  Object.freeze({ x: 322, y: 552, field: 'doubloonDone', sym: '★' }),
]);
const DECK_PORTRAIT_STYLE = Object.freeze({
  plateFill: '#dfd6c2',
  outerStroke: '#1a2224',
  bezelStroke: '#c59b4b',
  innerStroke: 'rgba(248, 242, 224, 0.65)',
  monoFill: '#243438',
});

// Physics capsule dimensions: 122 u long x 36 u diameter
const WHALE_CAP_LEN = 2 * (WHALE_HALF_LEN + WHALE_RADIUS);

/**
 * Compute the sprite draw height so the drawn whale body matches the 122x36 u physics capsule
 * within +-12% length while preserving the sprite's native aspect ratio and clearing the Lookout rollover.
 */
export function getWhaleSpriteHeight(spriteKey, iw, ih) {
  if (spriteKey === 'whaleFlukes') return 68;
  if (spriteKey === 'whaleRoll') return 103;
  if (spriteKey === 'whaleBreach') return 107;
  // whaleSurface (320x88, aspect ~3.636): h=37.2 -> w=135.3 u (+10.9% over 122 u capsule, h > 36 u diameter)
  const aspect = iw > 0 && ih > 0 ? iw / ih : 320 / 88;
  return Math.max(37.2, (WHALE_CAP_LEN * 1.05) / aspect);
}

/** Pure helper returning the drawn bounding rect of the whale sprite at the whale's current physics pose. */
export function getWhaleDrawRect(ts, spriteKey, iw, ih) {
  const h = getWhaleSpriteHeight(spriteKey, iw, ih);
  const w = iw > 0 && ih > 0 ? h * (iw / ih) : h;
  const yOff = spriteKey === 'whaleRoll' || spriteKey === 'whaleBreach' ? 6 : 0;
  return {
    x: ts.whaleX - w * 0.5,
    y: ts.whaleY + yOff - h * 0.5,
    w,
    h,
  };
}

// 8 unmistakably distinct nautical flag hues for the 8 ships gammed with in Melville's 1851 novel
export const SHIP_FLAG_STYLES = Object.freeze([
  { base: '#e0483e', stripe: '#fff7e4', swallow: false },
  { base: '#f0b83a', stripe: '#182d40', swallow: true },
  { base: '#f6f0de', stripe: '#d44438', swallow: false },
  { base: '#eb6e7a', stripe: '#fce08b', swallow: true },
  { base: '#2eb8a8', stripe: '#f8f3e3', swallow: false },
  { base: '#3c7ee0', stripe: '#f7d674', swallow: false },
  { base: '#3ca864', stripe: '#f8f3e3', swallow: true },
  { base: '#9b5cc4', stripe: '#f7d87a', swallow: true },
]);

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

/** Draw weathered ship-oak, tar-black & old-brass outer cabinet frame for Moby-Dick. */
export function drawMobyCabinetFrame(g, bounds, pal) {
  const { x0, y0, x1, y1 } = bounds;
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, '#3a2f25');
  grad.addColorStop(0.5, '#241f1b');
  grad.addColorStop(1, '#141719');
  g.fillStyle = grad;
  roundRect(g, x0, y0, x1 - x0, y1 - y0, 24);
  g.fill();

  g.strokeStyle = pal.woodEdge;
  g.lineWidth = 3.2;
  g.stroke();

  // Whalebone-ivory inner rigging pin-line
  g.strokeStyle = 'rgba(242, 234, 216, 0.30)';
  g.lineWidth = 1.2;
  roundRect(g, x0 + 3, y0 + 3, x1 - x0 - 6, y1 - y0 - 6, 21);
  g.stroke();

  // Four old-brass porthole corner bolts
  for (const [rx, ry] of [
    [x0 + 14, y0 + 16],
    [x1 - 14, y0 + 16],
    [x0 + 14, y1 - 16],
    [x1 - 14, y1 - 16],
  ]) {
    g.beginPath();
    g.arc(rx, ry, 3.6, 0, Math.PI * 2);
    g.fillStyle = pal.accent;
    g.fill();
    g.beginPath();
    g.arc(rx, ry, 1.5, 0, Math.PI * 2);
    g.fillStyle = pal.tar;
    g.fill();
  }
}

/** Draw cover-fitted marine oil painting inside W x H playfield. */
function drawCoverImage(g, img, alpha = 1) {
  if (!img) return;
  const iw = img.naturalWidth || W;
  const ih = img.naturalHeight || H;
  const scale = Math.max(W / iw, H / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  g.save();
  g.globalAlpha = alpha;
  g.drawImage(img, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
  g.restore();
}

/**
 * Draw Moby-Dick's progressive whaling-era marine oil stage background with cross-fade
 * (1 Nantucket harbour, 2 quarter-deck, 3 the gam, 4 typhoon with corposants, 5 the chase, 6 calm sea).
 * Baked into the shared offscreen stage canvas when steady; composited live only during cross-fade.
 */
export function drawMobyStageBackdrop(g, def, fromImg, toImg, fadeAlpha = 1) {
  const alpha = Math.max(0, Math.min(1, fadeAlpha));
  g.fillStyle = def.palette.bgMid || '#7fa19c';
  g.fillRect(0, 0, W, H);

  if (fromImg && alpha < 0.999) {
    drawCoverImage(g, fromImg, 1);
  }
  if (toImg) {
    drawCoverImage(g, toImg, fromImg && alpha < 0.999 ? alpha : 1);
  }

  // Soft marine-oil atmospheric veil so steel ball, brass rails & pale sperm whale read crisply across all 6 stages
  const veil = g.createRadialGradient(XC, 460, 140, XC, 480, 540);
  veil.addColorStop(0, 'rgba(14, 28, 34, 0.08)');
  veil.addColorStop(0.7, 'rgba(12, 24, 30, 0.14)');
  veil.addColorStop(1, 'rgba(10, 20, 26, 0.24)');
  g.fillStyle = veil;
  g.fillRect(0, 0, W, H);
}

/** Draw mid-tone sunlit dawn Atlantic playfield backdrop (transparentBase=true when stage oil paintings composite underneath). */
export function drawMobyStaticBackdrop(g, def, imgRec, transparentBase = false) {
  const pal = def.palette;

  if (!transparentBase) {
    // Mid-tone sunlit dawn Atlantic fallback gradient matching field-moby.webp
    const baseGrad = g.createLinearGradient(0, 0, 0, H);
    baseGrad.addColorStop(0, '#dfc59e');
    baseGrad.addColorStop(0.24, '#b8bd9f');
    baseGrad.addColorStop(0.52, '#789c97');
    baseGrad.addColorStop(0.80, '#557b80');
    baseGrad.addColorStop(1, '#3b5c64');
    g.fillStyle = baseGrad;
    g.fillRect(0, 0, W, H);

    if (imgRec && imgRec.ready && imgRec.img) {
      drawCoverImage(g, imgRec.img, 0.96);
    }

    // Light warm sunlit dawn shimmer at top (never darkening the mid-tone watercolor sea!)
    const sunGlow = g.createRadialGradient(XC, 130, 10, XC, 136, 220);
    sunGlow.addColorStop(0, 'rgba(255, 238, 198, 0.24)');
    sunGlow.addColorStop(0.55, 'rgba(246, 206, 152, 0.08)');
    sunGlow.addColorStop(1, 'rgba(246, 206, 152, 0)');
    g.fillStyle = sunGlow;
    g.fillRect(0, 0, W, 380);

    // Very gentle edge vignette so the dawn sea stays luminous while steel ball & rails stay crisp
    const vig = g.createRadialGradient(XC, 460, 170, XC, 480, 540);
    vig.addColorStop(0, 'rgba(12, 26, 32, 0)');
    vig.addColorStop(1, pal.vignette);
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);
  }

  // Subtle sunlit sea-foam swells
  g.save();
  for (let i = 0; i < 6; i++) {
    const wy = 228 + i * 54;
    g.strokeStyle = i < 2 ? 'rgba(255, 244, 218, 0.12)' : 'rgba(210, 236, 234, 0.10)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(34, wy);
    g.bezierCurveTo(154, wy - 8, 326, wy + 8, 472, wy - 3);
    g.stroke();
  }
  g.restore();

  // Faint old nautical rhumb lines radiating subtly from the mainmast Doubloon
  g.save();
  g.strokeStyle = 'rgba(250, 242, 220, 0.14)';
  g.lineWidth = 1.0;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.moveTo(DOUBLOON_TARGET.x + Math.cos(a) * 38, DOUBLOON_TARGET.y + Math.sin(a) * 38);
    g.lineTo(DOUBLOON_TARGET.x + Math.cos(a) * 126, DOUBLOON_TARGET.y + Math.sin(a) * 126);
    g.stroke();
  }
  g.restore();
}

/** Draw a coiled hemp rope motif for the Pequod's lower-third deck art. */
function drawRopeCoil(g, cx, cy, maxR, turns = 4) {
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = 'rgba(186, 152, 98, 0.34)';
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  g.beginPath();
  const steps = turns * 18;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const ang = u * turns * Math.PI * 2;
    const rad = 3.2 + u * (maxR - 3.2);
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.stroke();
  g.strokeStyle = 'rgba(24, 18, 12, 0.32)';
  g.lineWidth = 1.0;
  g.stroke();
  g.restore();
}

/** Pre-rendered Pequod's lower-third oak deck planks, rope coils, mainmast collar & sea-lane swell markings. */
export function drawMobyCentreArt(g, pal) {
  const cx = DOUBLOON_TARGET.x;
  const cy = DOUBLOON_TARGET.y;

  // --- THE PEQUOD'S QUARTER-DECK (lower-third art: weathered oak planks, caulked seams, bulwark rail & coiled rope) ---
  g.save();
  // Gently curved forward ship-deck contour separating the open Atlantic above from the Pequod's deck below
  const deckTopY = 638;
  g.beginPath();
  g.moveTo(XL, deckTopY + 14);
  g.quadraticCurveTo(XC, deckTopY - 12, LANE_X, deckTopY + 14);
  g.lineTo(LANE_X, H);
  g.lineTo(XL, H);
  g.closePath();

  const deckGrad = g.createLinearGradient(0, deckTopY - 10, 0, H);
  deckGrad.addColorStop(0, 'rgba(72, 56, 40, 0.42)');
  deckGrad.addColorStop(0.45, 'rgba(54, 42, 30, 0.52)');
  deckGrad.addColorStop(1, 'rgba(32, 26, 22, 0.64)');
  g.fillStyle = deckGrad;
  g.fill();

  // Clip plank seams cleanly inside the Pequod's deck silhouette
  g.save();
  g.clip();
  // Alternating subtly shaded weathered oak planks
  const plankW = 24;
  for (let px = XL; px < LANE_X; px += plankW) {
    const idx = Math.floor((px - XL) / plankW);
    g.fillStyle = idx % 2 === 0 ? 'rgba(104, 78, 52, 0.14)' : 'rgba(22, 17, 13, 0.16)';
    g.fillRect(px, deckTopY - 14, plankW, H - deckTopY + 14);
    // Caulked tar seam between planks
    g.strokeStyle = 'rgba(10, 12, 14, 0.36)';
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(px, deckTopY - 14);
    g.lineTo(px, H);
    g.stroke();
    // Staggered plank butt joints + wooden treenail dots
    for (let k = 0; k < 3; k++) {
      const jy = deckTopY + 34 + ((idx * 47 + k * 108) % 270);
      g.strokeStyle = 'rgba(10, 12, 14, 0.34)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(px + 1, jy);
      g.lineTo(px + plankW - 1, jy);
      g.stroke();
      g.fillStyle = 'rgba(14, 16, 18, 0.42)';
      g.beginPath();
      g.arc(px + 6, jy - 4, 1.3, 0, Math.PI * 2);
      g.arc(px + plankW - 6, jy - 4, 1.3, 0, Math.PI * 2);
      g.arc(px + 6, jy + 4, 1.3, 0, Math.PI * 2);
      g.arc(px + plankW - 6, jy + 4, 1.3, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Subtle deck rope coils tucked cleanly on the quiet flanks below the deck line
  drawRopeCoil(g, 92, 718, 16, 4);
  drawRopeCoil(g, 2 * XC - 92, 718, 16, 4);
  drawRopeCoil(g, 198, 804, 12, 3);
  drawRopeCoil(g, 2 * XC - 198, 804, 12, 3);
  g.restore();

  // Carved oak & whalebone-inlaid bulwark trim along the Pequod's forward deck edge
  g.beginPath();
  g.moveTo(XL + 6, deckTopY + 14);
  g.quadraticCurveTo(XC, deckTopY - 12, LANE_X - 6, deckTopY + 14);
  g.strokeStyle = 'rgba(20, 16, 12, 0.55)';
  g.lineWidth = 5.5;
  g.stroke();
  g.strokeStyle = 'rgba(197, 155, 75, 0.50)';
  g.lineWidth = 2.4;
  g.stroke();
  g.strokeStyle = 'rgba(242, 234, 216, 0.30)';
  g.lineWidth = 1.0;
  g.stroke();

  // Brass belaying-pin studs along the deck bulwark rail
  g.fillStyle = 'rgba(218, 182, 108, 0.58)';
  for (let i = 1; i <= 7; i++) {
    const u = i / 8;
    const bx = XL + 18 + u * (LANE_X - XL - 36);
    const by = (1 - u) * (1 - u) * (deckTopY + 14) + 2 * (1 - u) * u * (deckTopY - 12) + u * u * (deckTopY + 14);
    g.beginPath();
    g.arc(bx, by, 2.4, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();

  // Weathered mainmast timber step & brass compass collar around the Doubloon
  g.save();
  g.beginPath();
  g.arc(cx, cy, 40, 0, Math.PI * 2);
  g.fillStyle = 'rgba(18, 30, 34, 0.62)';
  g.fill();
  g.strokeStyle = 'rgba(197, 155, 75, 0.50)';
  g.lineWidth = 1.8;
  g.stroke();

  g.beginPath();
  g.arc(cx, cy, 32, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(242, 234, 216, 0.24)';
  g.lineWidth = 1.1;
  g.stroke();

  // 8 subtle brass compass-point ticks around the mainmast collar
  g.strokeStyle = 'rgba(200, 160, 82, 0.48)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const inner = i % 2 === 0 ? 25 : 29;
    g.lineWidth = i % 2 === 0 ? 1.8 : 1.0;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    g.lineTo(cx + Math.cos(a) * 39, cy + Math.sin(a) * 39);
    g.stroke();
  }

  // Subtle curved sea-lane trough ripples showing where the grand White Whale travels
  g.strokeStyle = 'rgba(214, 236, 238, 0.16)';
  g.lineWidth = 2.2;
  g.setLineDash([8, 9]);
  g.beginPath();
  for (let i = 0; i <= 24; i++) {
    const p = -1.42 + (2.84 * i) / 24;
    const sx = WHALE_LANE.cx + WHALE_LANE.halfSpan * Math.sin(p);
    const sy = WHALE_LANE.cy - WHALE_LANE.archLift * Math.cos(p);
    if (i === 0) g.moveTo(sx, sy);
    else g.lineTo(sx, sy);
  }
  g.stroke();
  g.setLineDash([]);
  g.restore();
}

/** Pre-rendered static Moby-Dick playfield details: sighting ladder rope rails, Gam Orbit arc, rope-and-whalebone trims. */
export function drawMobyStaticFeatures(g, def, geo) {
  const pal = def.palette;
  g.save();

  // 1. Subtle braided rope rail flanking the 3-rung Sighting Ladder beside the Masthead Ramp
  const lad = def.sightingLadder;
  if (lad && lad.length === 3) {
    g.strokeStyle = 'rgba(214, 204, 180, 0.46)';
    g.lineWidth = 2.2;
    for (const off of [-10, 10]) {
      g.beginPath();
      g.moveTo(lad[0].x + off, lad[0].y + 12);
      g.lineTo(lad[2].x + off, lad[2].y - 14);
      g.stroke();
    }
    // Rope ratline rungs
    g.strokeStyle = 'rgba(197, 155, 75, 0.38)';
    g.lineWidth = 1.6;
    for (const rung of lad) {
      g.beginPath();
      g.moveTo(rung.x - 10, rung.y);
      g.lineTo(rung.x + 10, rung.y);
      g.stroke();
    }
  }

  // 2. Subtle halyard rigging line connecting the 8 Gam Orbit ship flags along the top arch
  const flags = def.gamFlagPositions;
  if (flags && flags.length) {
    g.beginPath();
    for (let i = 0; i < flags.length; i++) {
      if (i === 0) g.moveTo(flags[i].x, flags[i].y);
      else g.lineTo(flags[i].x, flags[i].y);
    }
    g.strokeStyle = 'rgba(244, 232, 204, 0.30)';
    g.lineWidth = 1.5;
    g.stroke();
  }

  // 3. Recessed brass deck socket for the rising Finale centre post between flippers
  g.beginPath();
  g.arc(CENTRE_POST.x, CENTRE_POST.y, CENTRE_POST.r + 3.5, 0, Math.PI * 2);
  g.fillStyle = 'rgba(10, 15, 18, 0.72)';
  g.fill();
  g.strokeStyle = 'rgba(197, 155, 75, 0.44)';
  g.lineWidth = 1.6;
  g.stroke();

  // 4. Braided hemp rope & whalebone lashings drawn along the inlane curves
  if (geo && geo.curves) {
    g.strokeStyle = 'rgba(176, 136, 74, 0.56)';
    g.lineWidth = 2.0;
    for (const cv of geo.curves) {
      if (cv.kind !== 'inlaneCurve') continue;
      for (let i = 0; i < cv.pts.length - 1; i++) {
        const a = cv.pts[i];
        const b = cv.pts[i + 1];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len;
        const ny = dx / len;
        const steps = Math.max(1, Math.floor(len / 9));
        for (let k = 0; k < steps; k++) {
          const u = (k + 0.5) / steps;
          const mx = a[0] + dx * u;
          const my = a[1] + dy * u;
          g.beginPath();
          g.moveTo(mx - nx * 3.5 - (dx / len) * 2.2, my - ny * 3.5 - (dy / len) * 2.2);
          g.lineTo(mx + nx * 3.5 + (dx / len) * 2.2, my + ny * 3.5 + (dy / len) * 2.2);
          g.stroke();
        }
      }
    }
  }

  // 5. Ship-hull brass trim & whalebone border strips on the lower tar apron
  g.strokeStyle = 'rgba(242, 234, 216, 0.28)';
  g.lineWidth = 2.0;
  g.beginPath();
  g.moveTo(XL + 12, 874);
  g.lineTo(86, 938);
  g.lineTo(154, 984);
  g.moveTo(LANE_X - 12, 874);
  g.lineTo(2 * XC - 86, 938);
  g.lineTo(2 * XC - 154, 984);
  g.stroke();

  // Brass cleats on the ship apron
  g.fillStyle = pal.brass;
  for (const [cx, cy] of [
    [48, 922],
    [104, 962],
    [2 * XC - 48, 922],
    [2 * XC - 104, 962],
  ]) {
    g.beginPath();
    g.arc(cx, cy, 3.0, 0, Math.PI * 2);
    g.fill();
  }

  g.restore();
}

/** Draw the Spouter-Inn stand-up target bank as a weathered hanging wooden tavern inn sign. */
export function drawMobySpouterSign(g, standTargets, spouterLit, targetFlash, pal, sprites) {
  const targets = standTargets.filter((tg) => tg.bank === 'spouterInn');
  if (!targets.length) return;

  const topA = targets[0].a;
  const botB = targets[targets.length - 1].b;
  const topY = Math.min(topA[1], botB[1]) - 10;
  const botY = Math.max(topA[1], botB[1]) + 8;

  g.save();
  // Wrought-iron hanging tavern bracket fixed to the left oak wall
  g.strokeStyle = '#1b2022';
  g.lineWidth = 4.2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(22, topY - 4);
  g.lineTo(54, topY - 4);
  g.moveTo(22, topY + 12);
  g.lineTo(44, topY - 4);
  g.moveTo(22, botY + 2);
  g.lineTo(48, botY + 2);
  g.stroke();

  g.strokeStyle = pal.brass;
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(24, topY - 4);
  g.lineTo(52, topY - 4);
  g.stroke();

  // Hanging wrought-iron lantern finial & tiny whale-tail crest atop the Spouter-Inn sign
  g.beginPath();
  g.arc(54, topY - 4, 4.2, 0, Math.PI * 2);
  g.fillStyle = '#f6d584';
  g.fill();
  g.strokeStyle = '#2a221b';
  g.lineWidth = 1.5;
  g.stroke();

  // Warm lantern glow halo behind the hanging sign crest
  g.globalAlpha = 0.45;
  g.drawImage(sprites.warm, 54 - 16, topY - 4 - 16, 32, 32);
  g.globalAlpha = 1;

  // Individual carved timber signboard slats (SI1, SI2, SI3) with warm tavern-window glow inserts
  for (let i = 0; i < targets.length; i++) {
    const tg = targets[i];
    const lit = !!(spouterLit && spouterLit[tg.id]);
    const fl = (targetFlash && targetFlash[tg.id]) || 0;
    const mx = (tg.a[0] + tg.b[0]) * 0.5;
    const my = (tg.a[1] + tg.b[1]) * 0.5;
    const dx = tg.b[0] - tg.a[0];
    const dy = tg.b[1] - tg.a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    // Recessed warm amber tavern-window insert in front of each sign plank
    const ix = mx + 22;
    const iy = my + 1;
    if (lit || fl > 0.05) {
      g.globalAlpha = Math.max(lit ? 0.68 : 0, fl * 0.9);
      g.drawImage(sprites.warm, ix - 20, iy - 20, 40, 40);
      g.globalAlpha = 1;
    }
    g.save();
    g.translate(ix, iy);
    roundRect(g, -6, -9, 12, 18, 3);
    g.fillStyle = lit || fl > 0.1 ? '#fbe08d' : 'rgba(12, 20, 24, 0.68)';
    g.fill();
    g.strokeStyle = lit ? pal.brass : 'rgba(197, 155, 75, 0.42)';
    g.lineWidth = 1.5;
    g.stroke();
    // Tiny tavern-window mullion cross
    g.strokeStyle = lit ? 'rgba(92, 58, 22, 0.55)' : 'rgba(197, 155, 75, 0.24)';
    g.lineWidth = 1.0;
    g.beginPath();
    g.moveTo(0, -8);
    g.lineTo(0, 8);
    g.moveTo(-5, 0);
    g.lineTo(5, 0);
    g.stroke();
    g.restore();

    // Carved weathered-oak inn-sign slat pad (chunky 18 u thick for crisp phone visibility)
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    // Drop shadow
    roundRect(g, -len * 0.5 + 2.5, -9 + 3.5, len, 18, 4.5);
    g.fillStyle = 'rgba(0, 0, 0, 0.38)';
    g.fill();

    // Carved dark-oak signboard frame
    roundRect(g, -len * 0.5, -9, len, 18, 4.5);
    g.fillStyle = '#382a1e';
    g.fill();
    g.strokeStyle = pal.brass;
    g.lineWidth = 1.8;
    g.stroke();

    // Inner painted timber plank face
    roundRect(g, -len * 0.5 + 2.4, -6.6, len - 4.8, 13.2, 3.2);
    g.fillStyle = fl > 0.15 ? '#fff3cc' : lit ? '#e8b354' : '#6b533b';
    g.fill();

    // Brass sign rivets at ends + subtle carved plank highlight
    g.fillStyle = lit || fl > 0.1 ? '#fff8df' : pal.brass;
    g.beginPath();
    g.arc(-len * 0.34, 0, 1.8, 0, Math.PI * 2);
    g.arc(len * 0.34, 0, 1.8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = lit || fl > 0.1 ? '#fff7dc' : 'rgba(244, 232, 204, 0.45)';
    roundRect(g, -len * 0.22, -2.5, len * 0.44, 5, 2.2);
    g.fill();
    g.restore();
  }
  g.restore();
}

/** Draw the wooden Crow's Nest lookout basket atop the Masthead Ramp on the elevated ramp overlay canvas. */
export function drawMobyRampsOverlay(rctx, def) {
  const pal = def.palette;
  const { x: nx, y: ny } = def.crowsNest;

  rctx.save();
  // Drop shadow under Crow's Nest barrel platform
  rctx.beginPath();
  rctx.arc(nx + 3, ny + 6, 19, 0, Math.PI * 2);
  rctx.fillStyle = 'rgba(6, 12, 16, 0.34)';
  rctx.fill();

  // Weathered oak Crow's Nest circular lookout ring
  rctx.beginPath();
  rctx.arc(nx, ny, 18, 0, Math.PI * 2);
  rctx.fillStyle = '#3b2d21';
  rctx.fill();
  rctx.strokeStyle = pal.brass;
  rctx.lineWidth = 2.6;
  rctx.stroke();

  // Plank staves inside the Crow's Nest rim
  rctx.beginPath();
  rctx.arc(nx, ny, 11.8, 0, Math.PI * 2);
  rctx.fillStyle = '#1b1714';
  rctx.fill();
  rctx.strokeStyle = 'rgba(242, 234, 216, 0.44)';
  rctx.lineWidth = 1.2;
  rctx.stroke();

  // Brass iron-hoop rivets around the lookout basket
  rctx.fillStyle = pal.warmGlow;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rctx.beginPath();
    rctx.arc(nx + Math.cos(a) * 15, ny + Math.sin(a) * 15, 1.4, 0, Math.PI * 2);
    rctx.fill();
  }

  // Mast-top ivory spar cap in centre
  rctx.beginPath();
  rctx.arc(nx, ny, 4.0, 0, Math.PI * 2);
  rctx.fillStyle = pal.ivory;
  rctx.fill();
  rctx.strokeStyle = pal.brass;
  rctx.lineWidth = 1.1;
  rctx.stroke();

  rctx.restore();
}

/** Draw St Elmo's Fire (corposant) mast-cap bumper body; steady pale-blue glow when lit (no flashing). */
export function drawMobyBumperBody(g, pal, baseCol, index, cx, cy, rr, fl, lit = false) {
  // Dark weathered masthead wood & brass ring
  g.beginPath();
  g.arc(cx, cy, rr, 0, Math.PI * 2);
  g.fillStyle = pal.wood;
  g.fill();
  g.strokeStyle = lit || fl > 0.2 ? pal.corposantGlow : pal.brass;
  g.lineWidth = 2.4;
  g.stroke();

  // Inner porthole ring
  g.beginPath();
  g.arc(cx, cy, rr * 0.72, 0, Math.PI * 2);
  g.fillStyle = fl > 0.25 ? '#dff6ff' : lit ? '#336b82' : '#1b2c32';
  g.fill();
  g.strokeStyle = lit ? '#b8ecff' : 'rgba(242, 234, 216, 0.36)';
  g.lineWidth = 1.4;
  g.stroke();

  // Calm pale-blue St Elmo's Fire flame silhouette when lit (or soft brass cap when unlit)
  if (lit || fl > 0.15) {
    g.beginPath();
    g.moveTo(cx, cy - rr * 0.56);
    g.bezierCurveTo(cx + rr * 0.42, cy - rr * 0.05, cx + rr * 0.36, cy + rr * 0.42, cx, cy + rr * 0.42);
    g.bezierCurveTo(cx - rr * 0.36, cy + rr * 0.42, cx - rr * 0.42, cy - rr * 0.05, cx, cy - rr * 0.56);
    g.closePath();
    g.fillStyle = fl > 0.2 ? '#ffffff' : pal.corposantGlow;
    g.fill();

    g.beginPath();
    g.arc(cx, cy + rr * 0.08, rr * 0.20, 0, Math.PI * 2);
    g.fillStyle = '#eefaff';
    g.fill();
  } else {
    // 4-point brass masthead cap stud
    g.beginPath();
    g.arc(cx, cy, rr * 0.30, 0, Math.PI * 2);
    g.fillStyle = baseCol === pal.bumperA ? pal.brass : baseCol;
    g.fill();
    g.strokeStyle = pal.ivory;
    g.lineWidth = 1.0;
    g.stroke();
  }
}

/** Draw a distinct maritime signal-flag insert for one of the 8 ships on the Gam Orbit. */
function drawShipFlagInsert(g, x, y, style, lit, sprites) {
  g.save();
  g.translate(x, y);
  if (lit) {
    g.globalAlpha = 0.68;
    g.drawImage(sprites.warm, -20, -20, 40, 40);
    g.globalAlpha = 1;
  }

  // Brass porthole mount socket (crisp contrast on phone)
  g.beginPath();
  g.arc(0, 0, 11.2, 0, Math.PI * 2);
  g.fillStyle = lit ? 'rgba(22, 34, 38, 0.94)' : 'rgba(10, 18, 22, 0.78)';
  g.fill();
  g.strokeStyle = lit ? '#fff0be' : 'rgba(208, 170, 92, 0.56)';
  g.lineWidth = lit ? 2.1 : 1.3;
  g.stroke();

  // Miniature mast pole
  g.strokeStyle = lit ? '#fff8e6' : 'rgba(224, 214, 190, 0.58)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-6.2, 6.8);
  g.lineTo(-6.2, -6.8);
  g.stroke();

  // Flying ship pennant/signal flag (each of the 8 ships shows its distinct hue even subtly when unlit, and pops vividly when lit!)
  g.globalAlpha = lit ? 1.0 : 0.44;
  g.beginPath();
  g.moveTo(-5.5, -5.8);
  g.lineTo(7.2, -3.5);
  if (style.swallow) {
    g.lineTo(2.8, 0.2);
    g.lineTo(7.2, 4.0);
  } else {
    g.lineTo(6.6, 3.2);
  }
  g.lineTo(-5.5, 4.0);
  g.closePath();
  g.fillStyle = style.base;
  g.fill();

  // Bold contrasting nautical stripe across flag
  g.strokeStyle = style.stripe;
  g.lineWidth = lit ? 2.2 : 1.5;
  g.beginPath();
  g.moveTo(-4.8, -0.9);
  g.lineTo(4.6, -0.2);
  g.stroke();
  g.globalAlpha = 1;
  g.restore();
}

/** Draw the Lower the Boats left saucer with illustrated whaleboat sprite & 3 boat-lock portholes. */
export function drawMobySaucer(g, sc, ts, time, reducedMotion, pal, sprites, tableSprites = null) {
  const pulse = reducedMotion ? 0.65 : 0.45 + 0.35 * Math.sin(time * 4.4);
  if (ts.locks >= 2 && !ts.whaleMultiball) {
    g.globalAlpha = pulse * 0.85;
    g.drawImage(sprites.warm, sc.x - 36, sc.y - 36, 72, 72);
    g.globalAlpha = 1;
  }

  // Brass & timber davit ring
  g.beginPath();
  g.arc(sc.x, sc.y, sc.r + 4, 0, Math.PI * 2);
  g.fillStyle = pal.wood;
  g.fill();
  g.strokeStyle = pal.brass;
  g.lineWidth = 2.0;
  g.stroke();

  // Deep sea basin inside saucer (kept uncovered so the saucer opening reads clearly)
  g.beginPath();
  g.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
  g.fillStyle = 'rgba(8, 17, 21, 0.90)';
  g.fill();
  g.strokeStyle = ts.whaleMultiball ? pal.warmGlow : pal.ivory;
  g.lineWidth = 2.6;
  g.stroke();

  g.beginPath();
  g.arc(sc.x, sc.y, sc.r * 0.58, 0, Math.PI * 2);
  g.fillStyle = 'rgba(4, 10, 14, 0.78)';
  g.fill();
  g.strokeStyle = 'rgba(197, 155, 75, 0.42)';
  g.lineWidth = 1.3;
  g.stroke();

  // Illustrated whaleboat sprite resting cleanly above the saucer rim (outside the saucer opening)
  drawSprite(g, tableSprites && tableSprites.whaleboat, sc.x, sc.y - sc.r - 16, 14, SPR_BOAT_OPTS);

  // 3 brass porthole boat-lock inserts curving beneath the saucer
  for (let i = 0; i < 3; i++) {
    const lx = sc.x - 20 + i * 20;
    const ly = sc.y + sc.r + 14;
    const lit = ts.whaleMultiball || i < ts.locks;
    if (lit) {
      g.globalAlpha = 0.6;
      g.drawImage(sprites.warm, lx - 14, ly - 14, 28, 28);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(lx, ly, 5.2, 0, Math.PI * 2);
    g.fillStyle = lit ? pal.warmGlow : 'rgba(10, 18, 22, 0.75)';
    g.fill();
    g.strokeStyle = lit ? pal.brass : 'rgba(197, 155, 75, 0.45)';
    g.lineWidth = 1.5;
    g.stroke();
  }
}

/**
 * Pure helper computing the whale's smooth surfacing/sounding roll, vertical emergence, and heave
 * so the painterly sperm whale rolls naturally as it surfaces and sounds (respects reducedMotion).
 */
export function getWhaleSurfaceRoll(ts, isFinale, time, reducedMotion = false) {
  const surfaceAge = typeof ts.whaleSurfaceAge === 'number' ? ts.whaleSurfaceAge : 1.2;
  const surfaceRem = typeof ts.whaleTimer === 'number' ? ts.whaleTimer : WHALE_SURFACE_TIME;
  const emerge = Math.max(0, Math.min(1, surfaceAge / 0.78));
  const submerge = isFinale ? 1 : Math.max(0, Math.min(1, surfaceRem / 0.78));
  const rise = Math.min(emerge, submerge);
  // Smoothstep emergence factor in [0, 1]
  const smoothRise = rise * rise * (3 - 2 * rise);
  const f = typeof ts.whaleFacing === 'number' ? ts.whaleFacing : (ts.whaleDir >= 0 ? 1 : -1);

  if (reducedMotion) {
    return {
      rise: smoothRise,
      rollAng: 0,
      heaveY: 0,
      scaleY: 0.90 + 0.10 * smoothRise,
      alpha: 1.0,
    };
  }
  const emergePitch = (1 - emerge) * -0.13 * f; // nose rises gently out of the swell
  const soundPitch = (1 - submerge) * 0.16 * f; // arches and pitches down as it sounds
  const swellRoll = Math.sin(time * 2.15) * 0.036;
  const hitRoll = ts.whaleRollTimer > 0 ? Math.sin(ts.whaleRollTimer * 15) * 0.08 * ts.whaleRollTimer : 0;
  return {
    rise: smoothRise,
    rollAng: emergePitch + soundPitch + swellRoll + hitRoll,
    heaveY: (1 - smoothRise) * 4.5 + Math.sin(time * 2.4) * 1.4,
    scaleY: 0.84 + 0.16 * smoothRise,
    alpha: 0.88 + 0.12 * smoothRise,
  };
}

/**
 * Draw the White Whale from illustrated whale sprites at its exact physics position & capsule scale:
 * surface while swimming, roll when hit, breach for brief finale/jackpot moment (no animation under reduced motion),
 * plus spout sprite on hits. Whale is never hurt (no harpoon).
 */
function drawWhaleSprite(
  g,
  ts,
  isFinale,
  isChaseGoal,
  time,
  reducedMotion,
  pulse,
  sprites,
  tableSprites,
  breachActive,
) {
  const wx = ts.whaleX;
  const wy = ts.whaleY;
  const roll = getWhaleSurfaceRoll(ts, isFinale, time, reducedMotion);
  const dir = ts.whaleDir >= 0 ? 1 : -1;

  // Subtle sea-glass chase aura behind the whale when active as chase/finale/multiball target
  if (isChaseGoal) {
    g.globalAlpha = roll.alpha * pulse * 0.56;
    g.drawImage(sprites.sea, wx - 84, wy - 40, 168, 80);
    g.globalAlpha = 1;
  }

  // Choose sprite: brief breach (finale/jackpot, disabled under reducedMotion), roll on hit, surface while swimming
  const spriteKey =
    !reducedMotion && breachActive
      ? 'whaleBreach'
      : ts.whaleRollTimer > 0
        ? 'whaleRoll'
        : 'whaleSurface';
  const rec = tableSprites && tableSprites[spriteKey];
  if (rec && rec.ready && rec.img) {
    const iw = rec.img.naturalWidth || rec.img.width || 320;
    const ih = rec.img.naturalHeight || rec.img.height || 88;
    const rect = getWhaleDrawRect(ts, spriteKey, iw, ih);
    // Level the diagonal whale-roll sprite so its tail & torso align cleanly along the horizontal capsule
    const rollLevel = spriteKey === 'whaleRoll' ? dir * 0.16 : 0;
    SPR_OPTS.flipX = dir < 0;
    SPR_OPTS.scaleY = roll.scaleY;
    SPR_OPTS.alpha = roll.alpha;
    SPR_OPTS.rot = ts.whaleAng + roll.rollAng + rollLevel;
    SPR_OPTS.shadow = true;
    drawSprite(g, rec, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5 + roll.heaveY, rect.h, SPR_OPTS);
  }

  // Illustrated water spout sprite emerging at the sperm whale's brow/blowhole on hits & fresh surfacing
  if (ts.whaleSpoutTimer > 0) {
    const spoutAlpha = Math.max(0, Math.min(1, ts.whaleSpoutTimer / 0.9));
    const headDist = 56;
    const spoutX = wx + Math.cos(ts.whaleAng) * dir * headDist;
    const spoutY = wy + roll.heaveY + Math.sin(ts.whaleAng) * dir * headDist - 34;
    SPR_OPTS.flipX = dir < 0;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = spoutAlpha;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = false;
    drawSprite(g, tableSprites && tableSprites.spout, spoutX, spoutY, 44, SPR_OPTS);
  }
}

/** Draw ocean swell rings & diving whale-flukes sprite as the White Whale sounds beneath the waves. */
function drawWhaleDiveWake(g, ts, time, reducedMotion, tableSprites) {
  const fade = Math.max(0.14, 1 - ts.wakeAge / 6.2);
  const spread = Math.min(34, ts.wakeAge * 6.8);

  g.save();
  g.translate(ts.wakeX, ts.wakeY);

  // Translucent sunken swell where the whale sounded
  g.fillStyle = `rgba(14, 30, 36, ${(fade * 0.28).toFixed(3)})`;
  g.beginPath();
  g.ellipse(0, 2, 34 + spread * 0.45, 10 + spread * 0.18, 0, 0, Math.PI * 2);
  g.fill();

  // Broken foam swell arcs
  g.lineCap = 'round';
  g.strokeStyle = `rgba(222, 236, 236, ${(fade * 0.42).toFixed(3)})`;
  g.lineWidth = 2.2;
  g.beginPath();
  g.ellipse(0, 0, 46 + spread, 14 + spread * 0.34, 0, 0.16, Math.PI * 0.86);
  g.stroke();
  g.beginPath();
  g.ellipse(0, 0, 44 + spread, 13 + spread * 0.32, 0, Math.PI * 1.14, Math.PI * 1.86);
  g.stroke();
  g.restore();

  // Flukes sprite as the whale dives / disappears
  const flukeWindow = reducedMotion ? 1.0 : 1.6;
  if (ts.wakeAge < flukeWindow) {
    const u = Math.max(0, Math.min(1, ts.wakeAge / flukeWindow));
    const flukeAlpha = reducedMotion ? 0.9 : Math.max(0, 1 - u * u);
    const sinkY = reducedMotion ? 0 : u * 14;
    SPR_OPTS.flipX = ts.whaleDir < 0;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = flukeAlpha;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = true;
    drawSprite(g, tableSprites && tableSprites.whaleFlukes, ts.wakeX, ts.wakeY - 6 + sinkY, 68, SPR_OPTS);
  }

  // Show spout sprite when a Rank 5 / Finale hit triggers an immediate dive
  if (ts.whaleSpoutTimer > 0 && ts.wakeAge < 1.4) {
    const spoutAlpha = Math.max(0, Math.min(1, ts.whaleSpoutTimer / 0.9));
    SPR_OPTS.flipX = ts.whaleDir < 0;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = spoutAlpha;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = false;
    drawSprite(g, tableSprites && tableSprites.spout, ts.wakeX, ts.wakeY - 28, 44, SPR_OPTS);
  }
}

/** Draw the brass spyglass & compass-star floor insert for the upper-left Lookout Lane. */
function drawMobyLookoutInsert(g, lk, lit, pulse, pal, sprites) {
  g.save();
  g.translate(lk.x, lk.y);
  if (lit) {
    g.globalAlpha = pulse * 0.72;
    g.drawImage(sprites.warm, -28, -28, 56, 56);
    g.globalAlpha = 1;
  }
  // Recessed dark nautical compass ring
  g.beginPath();
  g.arc(0, 0, 14.5, 0, Math.PI * 2);
  g.fillStyle = lit ? 'rgba(30, 44, 48, 0.90)' : 'rgba(12, 22, 26, 0.72)';
  g.fill();
  g.strokeStyle = lit ? pal.warmGlow : 'rgba(197, 155, 75, 0.55)';
  g.lineWidth = lit ? 2.2 : 1.5;
  g.stroke();

  // Miniature brass spyglass silhouette angled up-left along the lookout sightline
  g.rotate(-0.62);
  roundRect(g, -9.5, -2.6, 13, 5.2, 1.8);
  g.fillStyle = lit ? '#f6d884' : pal.brass;
  g.fill();
  roundRect(g, 3.0, -2.0, 6.5, 4.0, 1.4);
  g.fillStyle = lit ? '#fff5cf' : pal.ivory;
  g.fill();
  g.strokeStyle = '#1d1915';
  g.lineWidth = 1.0;
  g.stroke();
  g.restore();
}

/** Draw the 3-step "Gam -> Masthead -> Whale" upper sea Chase Combo indicator pips beside the sighting plaque. */
function drawChaseComboPips(g, step, pulse, pal, sprites) {
  if (!(step > 0)) return;
  const cx = XC;
  const cy = 493;
  g.save();
  for (let i = 0; i < 3; i++) {
    const px = cx - 16 + i * 16;
    const done = i < step;
    const next = i === step;
    if (done || next) {
      g.globalAlpha = done ? 0.65 : pulse * 0.7;
      g.drawImage(sprites.warm, px - 10, cy - 10, 20, 20);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(px, cy, 3.6, 0, Math.PI * 2);
    g.fillStyle = done ? pal.warmGlow : next ? '#8fd8f5' : 'rgba(12, 22, 26, 0.72)';
    g.fill();
    g.strokeStyle = done || next ? pal.ivory : pal.brass;
    g.lineWidth = 1.2;
    g.stroke();
  }
  g.restore();
}

/** Draw the visible brass-and-oak Whale Sightings Tally Plaque between the whale lane and Doubloon. */
function drawWhaleSightingCounter(g, hits, rollTimer, pal, sprites, tableSprites = null) {
  const px = XC;
  const py = 474;
  const w = 74;
  const h = 22;
  const glow = rollTimer > 0 ? Math.min(1, rollTimer * 1.1) : 0;

  g.save();
  if (glow > 0.05) {
    g.globalAlpha = glow * 0.7;
    g.drawImage(sprites.warm, px - 42, py - 24, 84, 48);
    g.globalAlpha = 1;
  }

  // Recessed weathered-oak & brass plaque
  roundRect(g, px - w * 0.5, py - h * 0.5, w, h, 11);
  g.fillStyle = 'rgba(16, 26, 30, 0.84)';
  g.fill();
  g.strokeStyle = glow > 0.1 ? pal.warmGlow : 'rgba(197, 155, 75, 0.66)';
  g.lineWidth = glow > 0.1 ? 2.0 : 1.4;
  g.stroke();

  // Illustrated miniature whale sprite on left of plaque
  drawSprite(g, tableSprites && tableSprites.whaleSurface, px - 17, py, 8.5, SPR_NO_SHADOW);

  // Crisp sighting tally count
  g.fillStyle = glow > 0.1 ? '#fff7d4' : pal.warmGlow;
  g.font = '700 12px system-ui, -apple-system, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(`×${hits}`, px + 1, py + 0.5);
  g.restore();
}

/** Draw the top-side "Climb the masthead" pips / "GO ON DECK" plaque and entry beacons on Moby's main board. */
export function drawMobyTopDeckCue(
  g,
  game,
  time,
  reducedMotion,
  pal,
  sprites,
  lang = 'en',
  translateFn = null,
) {
  const ts = game.tableState;
  if (!ts) return;
  const pulse = reducedMotion ? 0.78 : 0.54 + 0.40 * Math.sin(time * 5.2);
  const deckLit = !!ts.goOnDeckLit;
  const seaSpr = sprites.sea || sprites.warm;

  g.save();
  // Clean open dawn-sky band at y = 116 (strictly between Gam ship flags y<=93 and top rollover lanes y>=146!)
  if (deckLit) {
    const plaqueText = translateFn ? translateFn(lang, 'hud.goOnDeck') : 'GO ON DECK';
    const py = 116;
    const pw = 128;
    const ph = 18.5;
    g.globalAlpha = pulse * 0.85;
    g.drawImage(seaSpr, XC - 78, py - 19, 156, 38);
    g.globalAlpha = 1;

    roundRect(g, XC - pw * 0.5, py - ph * 0.5, pw, ph, 9);
    g.fillStyle = '#122830';
    g.fill();
    g.strokeStyle = '#8fd8f5';
    g.lineWidth = 2.0;
    g.stroke();

    g.fillStyle = '#f6fcff';
    g.font = '800 10px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(plaqueText, XC, py + 0.5);

    // Distinct glowing entry beacons at the two lit top-side entry shots: Masthead Ramp mouth & Lookout Lane
    const ramp0 = game.world && game.world.geo && game.world.geo.ramps && game.world.geo.ramps[0];
    if (ramp0) {
      const bx = ramp0.pts[0][0];
      const by = ramp0.pts[0][1] + 6;
      g.globalAlpha = 0.52 + pulse * 0.42;
      g.drawImage(seaSpr, bx - 34, by - 34, 68, 68);
      g.globalAlpha = 1;

      g.beginPath();
      g.arc(bx, by, 21 + (reducedMotion ? 0 : Math.sin(time * 5.6) * 2.2), 0, Math.PI * 2);
      g.strokeStyle = '#8fd8f5';
      g.lineWidth = 2.6;
      g.stroke();

      g.fillStyle = '#f2fcff';
      for (let k = 0; k < 2; k++) {
        const cy = by + 4 - k * 10;
        g.beginPath();
        g.moveTo(bx, cy - 6);
        g.lineTo(bx + 8, cy + 2);
        g.lineTo(bx, cy - 1.5);
        g.lineTo(bx - 8, cy + 2);
        g.closePath();
        g.fill();
      }
    }
    const lk = game.world && game.world.geo && game.world.geo.rollovers && game.world.geo.rollovers[0];
    if (lk) {
      g.globalAlpha = 0.48 + pulse * 0.40;
      g.drawImage(seaSpr, lk.x - 30, lk.y - 30, 60, 60);
      g.globalAlpha = 1;
      g.beginPath();
      g.arc(lk.x, lk.y, 19 + (reducedMotion ? 0 : Math.sin(time * 5.6) * 2.0), 0, Math.PI * 2);
      g.strokeStyle = '#8fd8f5';
      g.lineWidth = 2.4;
      g.stroke();
    }
  } else {
    const climbsNeeded = Math.min(5, DECK_CLIMBS_REQUIRED + (ts.deckEntries || 0));
    const climbs = ts.mastheadClimbs || 0;
    const py = 116;
    const xStart = XC - (climbsNeeded - 1) * 10;
    // Subtle weathered-oak masthead climb pip bar
    roundRect(g, xStart - 13, py - 9, (climbsNeeded - 1) * 20 + 26, 18, 9);
    g.fillStyle = 'rgba(16, 26, 30, 0.72)';
    g.fill();
    g.strokeStyle = 'rgba(197, 155, 75, 0.56)';
    g.lineWidth = 1.4;
    g.stroke();

    for (let i = 0; i < climbsNeeded; i++) {
      const px = xStart + i * 20;
      const lit = i < climbs;
      if (lit) {
        g.globalAlpha = 0.72;
        g.drawImage(sprites.warm, px - 12, py - 12, 24, 24);
        g.globalAlpha = 1;
      }
      g.beginPath();
      g.arc(px, py, 4.6, 0, Math.PI * 2);
      g.fillStyle = lit ? pal.warmGlow : 'rgba(12, 20, 24, 0.85)';
      g.fill();
      g.strokeStyle = lit ? '#fff8df' : pal.brass;
      g.lineWidth = 1.4;
      g.stroke();
    }
  }
  g.restore();
}

/** Draw all Moby-Dick dynamic playfield features per frame (zero per-frame gradients or shadowBlur). */
export function drawMobyDynamic(
  g,
  game,
  dt,
  time,
  reducedMotion,
  sprites,
  targetFlash,
  tableSprites = null,
  visState = null,
  lang = 'en',
  translateFn = null,
) {
  const def = game.tableDef;
  const pal = def.palette;
  const ts = game.tableState;
  const ms = game.missions;
  const pulse = reducedMotion ? 0.76 : 0.56 + 0.36 * Math.sin(time * 4.2);
  const isFinale = !!(ms && ms.phase === 'finale');
  const finaleLitWhale = isFinale && (ms.finaleStep || 0) === 0;
  const finaleLitDoubloon = isFinale && (ms.finaleStep || 0) === 1;

  // 0. Illustrated Pequod ship sailing just above her quarter-deck (playfield art layer, under balls & ramps)
  SPR_OPTS.flipX = false;
  SPR_OPTS.scaleY = 1;
  SPR_OPTS.alpha = 1;
  SPR_OPTS.rot = reducedMotion ? 0 : Math.sin(time * 1.2) * 0.025;
  SPR_OPTS.shadow = true;
  drawSprite(g, tableSprites && tableSprites.pequod, XC, 606, 62, SPR_OPTS);

  // 1. 8 Distinctly Coloured Ship Flag inserts along the Gam Orbit upper arch
  // (Each gam ship name is shown once via the i18n `ship.<id>` floating label emitted in moby.js)
  const flags = def.gamFlagPositions;
  for (let i = 0; i < flags.length; i++) {
    const pos = flags[i];
    drawShipFlagInsert(g, pos.x, pos.y, SHIP_FLAG_STYLES[i], !!ts.gamFlags[i], sprites);
  }

  // 1b. Top-side "Climb the masthead" progress pips / "GO ON DECK" plaque & beacons
  drawMobyTopDeckCue(g, game, time, reducedMotion, pal, sprites, lang, translateFn);

  // 2. Sighting Ladder (3 brass porthole rungs beside the Masthead Ramp)
  const lad = def.sightingLadder;
  for (let i = 0; i < lad.length; i++) {
    const rung = lad[i];
    const lit = ts.doubloonLit || i < ts.sightings;
    if (lit) {
      g.globalAlpha = ts.doubloonLit ? pulse * 0.78 : 0.62;
      g.drawImage(sprites.warm, rung.x - 17, rung.y - 17, 34, 34);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(rung.x, rung.y, 7.6, 0, Math.PI * 2);
    g.fillStyle = lit ? '#f8e094' : 'rgba(10, 18, 22, 0.78)';
    g.fill();
    g.strokeStyle = lit ? pal.ivory : pal.brass;
    g.lineWidth = 2.0;
    g.stroke();
    if (lit) {
      g.beginPath();
      g.arc(rung.x, rung.y, 3.0, 0, Math.PI * 2);
      g.fillStyle = '#fff9e6';
      g.fill();
    }
  }

  // 2b. Visible Whale Sightings Tally Counter Plaque + active Chase Combo pips + Lookout Lane spyglass insert
  drawWhaleSightingCounter(g, ts.whaleHits || 0, ts.whaleRollTimer || 0, pal, sprites, tableSprites);
  drawChaseComboPips(g, ts.chaseComboStep || 0, pulse, pal, sprites);
  const lookoutRv = game.world.geo.rollovers && game.world.geo.rollovers[0];
  if (lookoutRv) {
    drawMobyLookoutInsert(g, lookoutRv, isMobyLookoutLit(ts, ms), pulse, pal, sprites);
  }

  // 2c. Try-the-Wind brass-and-oak mechanical spinner in the left-centre lane + 3 Fair Wind Gam pips
  const sp = game.world.geo.spinners && game.world.geo.spinners[0];
  if (sp) {
    const midX = (sp.x0 + sp.x1) * 0.5;
    const halfW = (sp.x1 - sp.x0) * 0.45;
    const tilt = Math.cos(ts.spinnerAngle || 0);
    const bladeH = Math.max(2.4, Math.abs(tilt) * 11.5);
    const spinGlow = Math.min(1, (ts.spinnerVel || 0) / 18);

    if (spinGlow > 0.08) {
      g.globalAlpha = spinGlow * 0.68;
      g.drawImage(sprites.warm, midX - 28, sp.y - 24, 56, 48);
      g.globalAlpha = 1;
    }

    // Subtle sea-wind lane guide chevrons beneath the spinner
    g.strokeStyle = 'rgba(242, 234, 216, 0.34)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(midX - 9, sp.y + 18);
    g.lineTo(midX, sp.y + 11);
    g.lineTo(midX + 9, sp.y + 18);
    g.stroke();

    // Brass axle rod
    g.strokeStyle = pal.brass;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(sp.x0 - 4, sp.y);
    g.lineTo(sp.x1 + 4, sp.y);
    g.stroke();

    // Spinning nautical brass-and-ivory wind-vane blade (drawn via roundRect path for crisp corners & mock-ctx safety)
    roundRect(g, midX - halfW, sp.y - bladeH * 0.5, halfW * 2, bladeH, Math.min(2, bladeH * 0.35));
    g.fillStyle = tilt >= 0 ? pal.brass : pal.ivory;
    g.fill();
    g.strokeStyle = '#241e18';
    g.lineWidth = 1.3;
    g.stroke();

    // 3 small brass Fair Wind pips beneath lane (3 rips spot a Gam ship!)
    for (let i = 0; i < 3; i++) {
      const px = midX - 14 + i * 14;
      const py = sp.y + 30;
      const lit = (ts.windPips || 0) > i;
      if (lit) {
        g.globalAlpha = 0.65;
        g.drawImage(sprites.warm, px - 12, py - 12, 24, 24);
        g.globalAlpha = 1;
      }
      g.beginPath();
      g.arc(px, py, 3.8, 0, Math.PI * 2);
      g.fillStyle = lit ? pal.warmGlow : 'rgba(14, 24, 28, 0.72)';
      g.fill();
      g.strokeStyle = lit ? pal.ivory : pal.brass;
      g.lineWidth = 1.4;
      g.stroke();
    }
  }

  // 3. THE DOUBLOON nailed to the centre mainmast (illustrated doubloon sprite over physical target)
  {
    const dx = DOUBLOON_TARGET.x;
    const dy = DOUBLOON_TARGET.y;
    const fl = targetFlash.doubloon || 0;
    const lit = ts.doubloonLit || finaleLitDoubloon;

    if (lit || fl > 0.05) {
      g.globalAlpha = Math.min(1, Math.max(lit ? pulse * 0.88 : 0, fl * 0.95));
      g.drawImage(sprites.warm, dx - 40, dy - 40, 80, 80);
      g.globalAlpha = 1;
    }

    // Illustrated Ecuadorian gold doubloon nailed to the mainmast timber (shifted up 6 u so coin centres on r=12 target)
    drawSprite(g, tableSprites && tableSprites.doubloon, dx, dy - 6, 58, SPR_DOUBLOON_OPTS);

    // 3 small brass sighting portholes crowning the mainmast collar (drawn after doubloon post so middle porthole stays clear)
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI * 0.78 + i * (Math.PI * 0.28);
      const px = dx + Math.cos(a) * 24.5;
      const py = dy + Math.sin(a) * 24.5;
      const sLit = ts.doubloonLit || i < ts.sightings;
      g.beginPath();
      g.arc(px, py, 3.6, 0, Math.PI * 2);
      g.fillStyle = sLit ? '#fff1b8' : 'rgba(12, 20, 24, 0.78)';
      g.fill();
      g.strokeStyle = sLit ? pal.brass : 'rgba(197, 155, 75, 0.45)';
      g.lineWidth = 1.2;
      g.stroke();
    }
  }

  // 4. THE WHITE WHALE (illustrated whale sprites matching exact physics capsule position & size!)
  let breachActive = false;
  if (visState) {
    const phaseNow = ms ? ms.phase : '';
    const doubJp = ts.doubloonJackpotsScored || 0;
    const mbJp = ts.multiballJackpotsScored || 0;
    const chaseDone = ts.chaseCombosCompleted || 0;
    const triggerBreach =
      (isFinale && visState.mobyLastPhase !== 'finale') ||
      (isFinale && ts.whaleSurfaced && !visState.mobyWasSurfaced) ||
      doubJp > visState.mobyLastDoubJp ||
      mbJp > visState.mobyLastMbJp ||
      chaseDone > visState.mobyLastChaseCombo;
    visState.mobyLastPhase = phaseNow;
    visState.mobyLastDoubJp = doubJp;
    visState.mobyLastMbJp = mbJp;
    visState.mobyLastChaseCombo = chaseDone;
    visState.mobyWasSurfaced = !!ts.whaleSurfaced;

    if (reducedMotion) {
      visState.mobyBreachTimer = 0;
    } else {
      if (triggerBreach) visState.mobyBreachTimer = 1.15;
      else if (visState.mobyBreachTimer > 0) {
        visState.mobyBreachTimer = Math.max(0, visState.mobyBreachTimer - Math.max(0, dt));
      }
      breachActive = visState.mobyBreachTimer > 0;
    }
  } else if (!reducedMotion && isFinale && ts.whaleSurfaced && (ts.whaleSurfaceAge || 0) < 0.9) {
    breachActive = true;
  }

  if (ts.whaleSurfaced) {
    const isChaseGoal =
      finaleLitWhale ||
      ts.chaseComboStep === 2 ||
      (ms && ms.phase === 'active' && ms.rankIndex === 4) ||
      ts.whaleMultiball;
    drawWhaleSprite(g, ts, isFinale, isChaseGoal, time, reducedMotion, pulse, sprites, tableSprites, breachActive);
  } else {
    drawWhaleDiveWake(g, ts, time, reducedMotion, tableSprites);
  }

  // 5. Rising brass/whalebone centre post between flippers (visible raised ONLY during Finale ball saver!)
  if (ts.centrePostUp) {
    const px = CENTRE_POST.x;
    const py = CENTRE_POST.y;
    const pr = CENTRE_POST.r;
    g.globalAlpha = pulse * 0.82;
    g.drawImage(sprites.warm, px - 24, py - 24, 48, 48);
    g.globalAlpha = 1;

    g.beginPath();
    g.arc(px + 2, py + 4, pr + 1, 0, Math.PI * 2);
    g.fillStyle = 'rgba(0, 0, 0, 0.44)';
    g.fill();

    g.beginPath();
    g.arc(px, py, pr, 0, Math.PI * 2);
    g.fillStyle = pal.ivory;
    g.fill();
    g.strokeStyle = pal.brass;
    g.lineWidth = 2.4;
    g.stroke();

    g.beginPath();
    g.arc(px, py, pr * 0.44, 0, Math.PI * 2);
    g.fillStyle = pal.warmGlow;
    g.fill();
  }

  // 6. Calm golden sea-spray mist during "The Chase - Third Day" Finale (no flashing)
  if (isFinale) {
    const drift = reducedMotion ? 0 : Math.sin(time * 1.6) * 8;
    g.fillStyle = 'rgba(236, 246, 248, 0.16)';
    for (let i = 0; i < 6; i++) {
      const sx = 86 + i * 68 + drift * (i % 2 === 0 ? 1 : -1);
      const sy = 368 + ((i * 53) % 190);
      g.beginPath();
      g.arc(sx, sy, 3.2 + (i % 2), 0, Math.PI * 2);
      g.fill();
    }
  }
}

/**
 * Mini-board "On the Pequod's deck" backdrop (drawn through the shared cached stageBgCanvas path!).
 * Centres mini-moby-deck.webp horizontally on XC = 254 so the ship's helm, mast, try-works and
 * starboard gunwale align cleanly inside the mini-board walls [XL..LANE_X].
 */
export function drawMobyDeckBackdrop(g, def, fromImg, toImg, fadeAlpha = 1) {
  const alpha = Math.max(0, Math.min(1, fadeAlpha));
  g.fillStyle = '#233438';
  g.fillRect(0, 0, W, H);

  const drawDeckCover = (img, a) => {
    if (!img) return;
    const iw = img.naturalWidth || W;
    const ih = img.naturalHeight || H;
    const scale = Math.max(W / iw, H / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    g.save();
    g.globalAlpha = a;
    g.drawImage(img, XC - dw * 0.5, (H - dh) * 0.5, dw, dh);
    g.restore();
  };

  if (fromImg && alpha < 0.999) {
    drawDeckCover(fromImg, 1);
  }
  if (toImg) {
    drawDeckCover(toImg, fromImg && alpha < 0.999 ? alpha : 1);
  }

  // Subtle weathered-sea veil so steel ball, targets & deck lamps read crisply without dulling the painted deck
  g.fillStyle = 'rgba(14, 22, 26, 0.16)';
  g.fillRect(0, 0, W, H);
}

/**
 * Pre-rendered static functional accents for "On the Pequod's deck" layered over mini-moby-deck.webp
 * (brick try-works hearth, starboard belaying-pin rail, mainmast timber step, stern rail trim).
 */
export function drawMobyDeckStatic(g, def) {
  const pal = def.palette;
  g.save();

  // Cold brick hearth framing the two try-works cast-iron pots on the port deck
  roundRect(g, 82, 366, 72, 158, 10);
  g.fillStyle = 'rgba(72, 46, 38, 0.64)';
  g.fill();
  g.strokeStyle = 'rgba(197, 155, 75, 0.52)';
  g.lineWidth = 2.0;
  g.stroke();
  // Subtle brick mortar course lines (cold masonry, zero fire)
  g.strokeStyle = 'rgba(26, 18, 15, 0.42)';
  g.lineWidth = 1.2;
  for (let by = 384; by <= 506; by += 18) {
    g.beginPath();
    g.moveTo(84, by);
    g.lineTo(152, by);
    g.stroke();
  }

  // Starboard fife-rail & rope-coil pin rack behind RP1..RP3
  g.strokeStyle = 'rgba(197, 155, 75, 0.56)';
  g.lineWidth = 2.2;
  for (let ry = 352; ry <= 496; ry += 14) {
    g.beginPath();
    g.moveTo(438, ry);
    g.lineTo(476, ry);
    g.stroke();
  }

  // Weathered mainmast timber base behind the angled Doubloon stand-up target (312, 327)
  g.beginPath();
  g.arc(312, 327, 30, 0, Math.PI * 2);
  g.fillStyle = 'rgba(38, 28, 20, 0.66)';
  g.fill();
  g.strokeStyle = pal.brass;
  g.lineWidth = 2.0;
  g.stroke();

  // Stern brass taffrail trim curving along the top deck arch
  g.beginPath();
  g.arc(XC, 320, 214, Math.PI * 1.08, Math.PI * 1.92);
  g.strokeStyle = 'rgba(197, 155, 75, 0.36)';
  g.lineWidth = 3.0;
  g.stroke();

  g.restore();
}

/**
 * Cold cast-iron try-works pot pop bumper for "On the Pequod's deck" (strictly cold iron, NO fire!).
 * Cached into bumperSprites on idle frames; drawn directly only during hit flash.
 */
export function drawMobyDeckBumperBody(g, pal, baseCol, index, cx, cy, rr, fl) {
  // Heavy iron kettle rim set on brick hearth
  g.beginPath();
  g.arc(cx, cy, rr, 0, Math.PI * 2);
  g.fillStyle = '#25292c';
  g.fill();
  g.strokeStyle = fl > 0.2 ? pal.warmGlow : pal.brass;
  g.lineWidth = 2.4;
  g.stroke();

  // Cold iron pot interior (dark slate-charcoal, zero embers/flames)
  g.beginPath();
  g.arc(cx, cy, rr * 0.74, 0, Math.PI * 2);
  g.fillStyle = fl > 0.22 ? '#606d75' : '#181e22';
  g.fill();
  g.strokeStyle = fl > 0.2 ? '#fff4d2' : 'rgba(186, 198, 204, 0.42)';
  g.lineWidth = 1.5;
  g.stroke();

  // Subtle metallic bevel highlight crescent inside cold iron kettle
  g.beginPath();
  g.arc(cx, cy, rr * 0.44, Math.PI * 1.15, Math.PI * 1.85);
  g.strokeStyle = fl > 0.2 ? '#ffffff' : 'rgba(210, 222, 228, 0.38)';
  g.lineWidth = 2.0;
  g.stroke();

  // Pair of small cast-iron kettle lifting lugs
  g.fillStyle = fl > 0.2 ? pal.warmGlow : '#4a545a';
  g.beginPath();
  g.arc(cx - rr * 0.82, cy, 2.6, 0, Math.PI * 2);
  g.arc(cx + rr * 0.82, cy, 2.6, 0, Math.PI * 2);
  g.fill();
}

/**
 * Dynamic per-frame renderer for "On the Pequod's deck" mini-board (zero per-frame allocations, zero shadowBlur).
 */
export function drawMobyDeckDynamic(
  g,
  game,
  mini,
  dt,
  time,
  reducedMotion,
  sprites,
  targetFlash,
  tableSprites = null,
  visState = null,
  charImages = null,
) {
  const pal = game.tableDef.palette;
  const geo = game.world.geo;
  const st = mini.state || {};
  const pulse = reducedMotion ? 0.78 : 0.52 + 0.40 * Math.sin(time * 5.0);

  // 1. Distant white whale spouting peacefully on the open horizon beyond the port bow (all-ages, calm!)
  {
    const horizonBob = reducedMotion ? 0 : Math.sin(time * 1.8) * 1.6;
    SPR_OPTS.flipX = false;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = 0.82;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = false;
    drawSprite(g, tableSprites && tableSprites.whaleSurface, 76, 194 + horizonBob, 14, SPR_OPTS);
    SPR_OPTS.alpha = reducedMotion ? 0.65 : 0.45 + 0.35 * Math.sin(time * 2.4);
    drawSprite(g, tableSprites && tableSprites.spout, 90, 178 + horizonBob, 20, SPR_OPTS);
    SPR_OPTS.alpha = 1;
  }

  // 2. Four central deck objective lamp inserts: [Wheel | Ropes | Try-Works | Doubloon] (3 of 4 completes!)
  for (let i = 0; i < DECK_LAMPS.length; i++) {
    const lm = DECK_LAMPS[i];
    const done = !!st[lm.field];
    if (done) {
      g.globalAlpha = 0.74;
      g.drawImage(sprites.warm, lm.x - 22, lm.y - 22, 44, 44);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(lm.x, lm.y, 13.5, 0, Math.PI * 2);
    g.fillStyle = done ? pal.warmGlow : 'rgba(16, 24, 28, 0.82)';
    g.fill();
    g.strokeStyle = done ? pal.brass : 'rgba(197, 155, 75, 0.52)';
    g.lineWidth = 2.0;
    g.stroke();

    g.fillStyle = done ? '#1c2428' : 'rgba(242, 234, 216, 0.78)';
    g.font = '800 12px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(lm.sym, lm.x, lm.y + 0.5);
  }

  // 3. Compact brass ship's-chronometer countdown dial in the centre oak planks (y = 466)
  {
    const frac = Math.max(0, Math.min(1, (mini.timeLeft || 0) / Math.max(1, mini.duration || DECK_DURATION_S)));
    const sec = Math.max(1, Math.ceil(mini.timeLeft || 0));
    const low = (mini.timeLeft || 0) <= 5;
    g.beginPath();
    g.arc(XC, 466, 30, 0, Math.PI * 2);
    g.fillStyle = 'rgba(16, 24, 28, 0.86)';
    g.fill();
    g.strokeStyle = 'rgba(197, 155, 75, 0.48)';
    g.lineWidth = 4.2;
    g.stroke();

    g.beginPath();
    g.arc(XC, 466, 30, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
    g.strokeStyle = low ? '#ff5c4d' : '#8fd8f5';
    g.lineWidth = 4.2;
    g.lineCap = 'round';
    g.stroke();

    g.fillStyle = low ? '#ff9b90' : '#f4eedd';
    g.font = '800 16px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`${sec}s`, XC, 467);
  }

  // 4. Crew on the Pequod's deck: Starbuck (steady first mate with spyglass) + Ishmael, Queequeg & Ahab medallions
  if (charImages) {
    drawOvalPortrait(g, 'ishmael', 408, 548, 16, 20, charImages, DECK_PORTRAIT_STYLE);
    drawOvalPortrait(g, 'queequeg', 88, 586, 16, 20, charImages, DECK_PORTRAIT_STYLE);
    drawOvalPortrait(g, 'ahab', 354, 260, 16, 20, charImages, DECK_PORTRAIT_STYLE);
  }
  SPR_OPTS.flipX = false;
  SPR_OPTS.scaleY = 1;
  SPR_OPTS.alpha = 1;
  SPR_OPTS.rot = 0;
  SPR_OPTS.shadow = true;
  drawSprite(g, tableSprites && tableSprites.starbuck, 192, 272, 60, SPR_OPTS);

  // 5. The Ship's Wheel saucer at top centre ("Hold her steady") with rotating sprite-moby-wheel.webp
  const helmScoop = geo.scoops && geo.scoops[0];
  if (helmScoop) {
    if (!st.wheelDone) {
      g.globalAlpha = pulse * 0.84;
      g.drawImage(sprites.warm, helmScoop.x - 40, helmScoop.y - 40, 80, 80);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(helmScoop.x, helmScoop.y, helmScoop.r + 4, 0, Math.PI * 2);
    g.fillStyle = pal.wood;
    g.fill();
    g.strokeStyle = st.wheelDone ? pal.warmGlow : pal.brass;
    g.lineWidth = 2.4;
    g.stroke();

    g.beginPath();
    g.arc(helmScoop.x, helmScoop.y, helmScoop.r, 0, Math.PI * 2);
    g.fillStyle = '#122228';
    g.fill();
    g.strokeStyle = st.wheelDone ? pal.warmGlow : pal.ivory;
    g.lineWidth = 2.2;
    g.stroke();

    SPR_OPTS.flipX = false;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = reducedMotion ? 0 : (st.wheelAngle || 0);
    SPR_OPTS.shadow = true;
    const drewWheel = drawSprite(g, tableSprites && tableSprites.wheel, helmScoop.x, helmScoop.y, 58, SPR_OPTS);
    if (!drewWheel) {
      // Clean fallback ship's wheel ring while sprite loads
      g.strokeStyle = pal.brass;
      g.lineWidth = 2.4;
      g.beginPath();
      g.arc(helmScoop.x, helmScoop.y, 14, 0, Math.PI * 2);
      g.stroke();
    }
  }

  // 6. Cold Try-Works progress pips beneath the lower iron kettle bumper (3 hits completes Try-Works task)
  {
    const hits = st.tryWorksHits || 0;
    for (let i = 0; i < DECK_TRYWORKS_HITS; i++) {
      const px = 118 - 14 + i * 14;
      const py = 524;
      const lit = st.tryWorksDone || i < hits;
      if (lit) {
        g.globalAlpha = 0.65;
        g.drawImage(sprites.warm, px - 12, py - 12, 24, 24);
        g.globalAlpha = 1;
      }
      g.beginPath();
      g.arc(px, py, 4.0, 0, Math.PI * 2);
      g.fillStyle = lit ? pal.warmGlow : 'rgba(16, 24, 28, 0.80)';
      g.fill();
      g.strokeStyle = lit ? pal.ivory : pal.brass;
      g.lineWidth = 1.4;
      g.stroke();
    }
  }

  // 7. The Doubloon nailed to the mainmast (steep angled stand-up target + sprite-doubloon.webp)
  let doubloonTg = null;
  for (let i = 0; i < geo.standTargets.length; i++) {
    if (geo.standTargets[i].id === DECK_DOUBLOON_ID) {
      doubloonTg = geo.standTargets[i];
      break;
    }
  }
  if (doubloonTg) {
    const mx = (doubloonTg.a[0] + doubloonTg.b[0]) * 0.5;
    const my = (doubloonTg.a[1] + doubloonTg.b[1]) * 0.5;
    const dx = doubloonTg.b[0] - doubloonTg.a[0];
    const dy = doubloonTg.b[1] - doubloonTg.a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const fl = (targetFlash && targetFlash[doubloonTg.id]) || 0;

    if (!st.doubloonDone || fl > 0.05) {
      g.globalAlpha = Math.max(!st.doubloonDone ? pulse * 0.78 : 0.25, fl * 0.92);
      g.drawImage(sprites.warm, mx - 34, my - 34, 68, 68);
      g.globalAlpha = 1;
    }

    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    roundRect(g, -len * 0.5, -8, len, 16, 4);
    g.fillStyle = pal.wood;
    g.fill();
    g.strokeStyle = fl > 0.1 || st.doubloonDone ? '#fff7d4' : pal.brass;
    g.lineWidth = 2.0;
    g.stroke();
    roundRect(g, -len * 0.5 + 2.5, -5.5, len - 5, 11, 2.8);
    g.fillStyle = fl > 0.15 ? '#fff8df' : st.doubloonDone ? '#f6d884' : '#c59b4b';
    g.fill();
    g.restore();

    // Illustrated Ecuadorian gold doubloon nailed directly onto the mast target
    drawSprite(g, tableSprites && tableSprites.doubloon, mx, my - 4, 44, SPR_DOUBLOON_OPTS);
  }

  // 8. Coil the Ropes: 3 drop targets along the starboard gunwale
  for (let i = 0; i < geo.dropTargets.length; i++) {
    const dtg = geo.dropTargets[i];
    if (dtg.bank !== 'deckRopes') continue;
    const dropped = !!(game.world.dropTargets && game.world.dropTargets[dtg.id]);
    const fl = (targetFlash && targetFlash[dtg.id]) || 0;
    const mx = (dtg.a[0] + dtg.b[0]) * 0.5;
    const my = (dtg.a[1] + dtg.b[1]) * 0.5;
    const dx = dtg.b[0] - dtg.a[0];
    const dy = dtg.b[1] - dtg.a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    const ix = mx - 24;
    if (dropped || fl > 0.05) {
      g.globalAlpha = Math.max(dropped ? 0.68 : 0, fl * 0.88);
      g.drawImage(sprites.warm, ix - 16, my - 16, 32, 32);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(ix, my, 7.5, 0, Math.PI * 2);
    g.fillStyle = dropped ? pal.warmGlow : 'rgba(16, 24, 28, 0.80)';
    g.fill();
    g.strokeStyle = pal.brass;
    g.lineWidth = 1.5;
    g.stroke();

    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    if (dropped) {
      roundRect(g, -len * 0.5, -4.5, len, 9, 3);
      g.fillStyle = 'rgba(12, 18, 22, 0.78)';
      g.fill();
      g.strokeStyle = 'rgba(197, 155, 75, 0.34)';
      g.lineWidth = 1.2;
      g.stroke();
    } else {
      // Coiled hemp-rope belaying target pad
      roundRect(g, -len * 0.5, -8.5, len, 17, 4);
      g.fillStyle = pal.wood;
      g.fill();
      g.strokeStyle = pal.brass;
      g.lineWidth = 1.6;
      g.stroke();
      roundRect(g, -len * 0.5 + 2.4, -6.2, len - 4.8, 12.4, 2.8);
      g.fillStyle = fl > 0.15 ? '#fff8df' : '#b89458';
      g.fill();
      // Braided hemp rope lines across pad
      g.strokeStyle = '#5e4424';
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(-len * 0.30, -4.5);
      g.lineTo(-len * 0.30, 4.5);
      g.moveTo(0, -4.5);
      g.lineTo(0, 4.5);
      g.moveTo(len * 0.30, -4.5);
      g.lineTo(len * 0.30, 4.5);
      g.stroke();
    }
    g.restore();
  }
}

/**
 * Draw Moby-Dick's active story character cameo on the lower apron below the flippers (never covers ball or shots!).
 * Delegates to the shared apron cameo renderer with sail-canvas parchment, ship-oak & antique brass styling.
 */
export function drawMobyCameo(g, game, lang, reducedMotion, charImages, translateFn) {
  const pal = game && game.tableDef ? game.tableDef.palette : {};
  drawApronCameo(g, game, lang, reducedMotion, charImages, translateFn, {
    ribbonFill: '#f4ecd8',
    ribbonBorder: pal.tar || '#14181a',
    ribbonTrim: pal.brass || '#c59b4b',
    textFill: '#181e20',
    plateFill: '#dfd6c2',
    outerStroke: '#1a2224',
    bezelStroke: pal.brass || '#c59b4b',
    innerStroke: 'rgba(248, 242, 224, 0.65)',
    monoFill: '#243438',
  });
}

export { SPOUTER_IDS, GAM_SHIPS };
