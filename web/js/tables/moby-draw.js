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
import {
  WHALE_HALF_LEN,
  WHALE_RADIUS,
  WHALE_LANE,
  GAM_SHIPS,
  DOUBLOON_TARGET,
  CENTRE_POST,
  SPOUTER_IDS,
} from './moby.js';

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

/** Draw mid-tone sunlit dawn Atlantic playfield backdrop: warm peach-gold dawn sky to sea-glass and slate-teal below. */
export function drawMobyStaticBackdrop(g, def, imgRec) {
  const pal = def.palette;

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
    g.save();
    g.globalAlpha = 0.96;
    const iw = imgRec.img.naturalWidth || W;
    const ih = imgRec.img.naturalHeight || H;
    const scale = Math.max(W / iw, H / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    g.drawImage(imgRec.img, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
    g.restore();
  }

  // Light warm sunlit dawn shimmer at top (never darkening the mid-tone watercolor sea!)
  const sunGlow = g.createRadialGradient(XC, 130, 10, XC, 136, 220);
  sunGlow.addColorStop(0, 'rgba(255, 238, 198, 0.24)');
  sunGlow.addColorStop(0.55, 'rgba(246, 206, 152, 0.08)');
  sunGlow.addColorStop(1, 'rgba(246, 206, 152, 0)');
  g.fillStyle = sunGlow;
  g.fillRect(0, 0, W, 380);

  // Subtle sunlit dawn sea-foam swells
  g.save();
  for (let i = 0; i < 6; i++) {
    const wy = 228 + i * 54;
    g.strokeStyle = i < 2 ? 'rgba(255, 244, 218, 0.16)' : 'rgba(210, 236, 234, 0.12)';
    g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(34, wy);
    g.bezierCurveTo(154, wy - 8, 326, wy + 8, 472, wy - 3);
    g.stroke();
  }
  g.restore();

  // Very gentle edge vignette so the dawn sea stays luminous while steel ball & rails stay crisp
  const vig = g.createRadialGradient(XC, 460, 170, XC, 480, 540);
  vig.addColorStop(0, 'rgba(12, 26, 32, 0)');
  vig.addColorStop(1, pal.vignette);
  g.fillStyle = vig;
  g.fillRect(0, 0, W, H);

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

/** Draw the Lower the Boats left saucer with wooden whaleboat & brass davits + 3 boat-lock portholes. */
export function drawMobySaucer(g, sc, ts, time, reducedMotion, pal, sprites) {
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

  // Deep sea basin inside saucer
  g.beginPath();
  g.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
  g.fillStyle = 'rgba(8, 17, 21, 0.90)';
  g.fill();
  g.strokeStyle = ts.whaleMultiball ? pal.warmGlow : pal.ivory;
  g.lineWidth = 2.6;
  g.stroke();

  // Double-ended wooden whaleboat silhouette & oars inside the saucer
  g.save();
  g.translate(sc.x, sc.y);
  g.rotate(-0.42);
  g.strokeStyle = 'rgba(239, 228, 204, 0.72)';
  g.lineWidth = 1.4;
  for (const ox of [-4.5, 4.5]) {
    g.beginPath();
    g.moveTo(ox, -13);
    g.lineTo(ox, 13);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(-14, 0);
  g.quadraticCurveTo(0, -8.5, 14, 0);
  g.quadraticCurveTo(0, 8.5, -14, 0);
  g.closePath();
  g.fillStyle = pal.canvas;
  g.fill();
  g.strokeStyle = pal.rust;
  g.lineWidth = 1.6;
  g.stroke();
  g.strokeStyle = pal.wood;
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(-5, -3.5);
  g.lineTo(-5, 3.5);
  g.moveTo(0, -4.2);
  g.lineTo(0, 4.2);
  g.moveTo(5, -3.5);
  g.lineTo(5, 3.5);
  g.stroke();
  g.restore();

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

/** Draw the visible brass-and-oak Whale Sightings Tally Plaque between the whale lane and Doubloon. */
function drawWhaleSightingCounter(g, hits, rollTimer, pal, sprites) {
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

  // Miniature ivory whale silhouette icon on left of plaque
  g.fillStyle = pal.ivory;
  g.beginPath();
  g.ellipse(px - 15, py + 0.5, 9.5, 4.4, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(px - 23, py + 0.5);
  g.lineTo(px - 28, py - 3.5);
  g.lineTo(px - 26.5, py + 0.5);
  g.lineTo(px - 28, py + 4.5);
  g.closePath();
  g.fill();

  // Crisp sighting tally count
  g.fillStyle = glow > 0.1 ? '#fff7d4' : pal.warmGlow;
  g.font = '700 12px system-ui, -apple-system, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(`×${hits}`, px + 1, py + 0.5);
  g.restore();
}

/** Draw all Moby-Dick dynamic playfield features per frame (zero per-frame gradients or shadowBlur). */
export function drawMobyDynamic(g, game, dt, time, reducedMotion, sprites, targetFlash) {
  const def = game.tableDef;
  const pal = def.palette;
  const ts = game.tableState;
  const ms = game.missions;
  const pulse = reducedMotion ? 0.76 : 0.56 + 0.36 * Math.sin(time * 4.2);
  const isFinale = !!(ms && ms.phase === 'finale');
  const finaleLitWhale = isFinale && (ms.finaleStep || 0) === 0;
  const finaleLitDoubloon = isFinale && (ms.finaleStep || 0) === 1;

  // 1. 8 Distinctly Coloured Ship Flag inserts along the Gam Orbit upper arch
  // (Each gam ship name is shown once via the i18n `ship.<id>` floating label emitted in moby.js)
  const flags = def.gamFlagPositions;
  for (let i = 0; i < flags.length; i++) {
    const pos = flags[i];
    drawShipFlagInsert(g, pos.x, pos.y, SHIP_FLAG_STYLES[i], !!ts.gamFlags[i], sprites);
  }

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

  // 2b. Visible Whale Sightings Tally Counter Plaque
  drawWhaleSightingCounter(g, ts.whaleHits || 0, ts.whaleRollTimer || 0, pal, sprites);

  // 2c. Try-the-Wind brass-and-oak mechanical spinner in the right-centre lane + 2 Fair Wind Gam pips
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

  // 3. THE DOUBLOON nailed to the centre mainmast (lit when 3 sightings OR Doubloon's turn in alternating Finale!)
  {
    const dx = DOUBLOON_TARGET.x;
    const dy = DOUBLOON_TARGET.y;
    const dr = DOUBLOON_TARGET.r;
    const fl = targetFlash.doubloon || 0;
    const lit = ts.doubloonLit || finaleLitDoubloon;

    if (lit || fl > 0.05) {
      g.globalAlpha = Math.min(1, Math.max(lit ? pulse * 0.88 : 0, fl * 0.95));
      g.drawImage(sprites.warm, dx - 40, dy - 40, 80, 80);
      g.globalAlpha = 1;
    }

    // 3 small brass sighting portholes crowning the mainmast collar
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

    // Drop shadow under physical Doubloon coin target
    g.beginPath();
    g.arc(dx + 2.5, dy + 4, dr + 1.5, 0, Math.PI * 2);
    g.fillStyle = 'rgba(0, 0, 0, 0.40)';
    g.fill();

    // Embossed gold Spanish/Ecuadorian doubloon disc
    g.beginPath();
    g.arc(dx, dy, dr, 0, Math.PI * 2);
    g.fillStyle = fl > 0.15 ? '#fff8dc' : lit ? '#f6d266' : '#c89e46';
    g.fill();
    g.strokeStyle = lit ? '#fff5cf' : '#7a5922';
    g.lineWidth = 2.4;
    g.stroke();

    // Inner milled coin rim
    g.beginPath();
    g.arc(dx, dy, dr - 3.6, 0, Math.PI * 2);
    g.strokeStyle = lit ? 'rgba(122, 82, 18, 0.72)' : 'rgba(60, 40, 12, 0.56)';
    g.lineWidth = 1.1;
    g.stroke();

    // Engraved twin peaks + sun medallion relief + iron nail head
    g.fillStyle = lit ? '#fff7d4' : '#e6c26c';
    g.beginPath();
    g.arc(dx, dy - 3.2, 2.8, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(dx - 6.5, dy + 4.5);
    g.lineTo(dx - 2.2, dy - 0.5);
    g.lineTo(dx + 0.8, dy + 2.5);
    g.lineTo(dx + 3.5, dy - 1.2);
    g.lineTo(dx + 6.5, dy + 4.5);
    g.closePath();
    g.fill();
    g.beginPath();
    g.arc(dx, dy - dr + 2.8, 1.8, 0, Math.PI * 2);
    g.fillStyle = '#302a24';
    g.fill();
  }

  // 4. THE GRAND WHITE WHALE (~130x36 u along the lane, smooth turnarounds via ts.whaleFacing — NO 1-frame snap!)
  if (ts.whaleSurfaced) {
    const wx = ts.whaleX;
    const wy = ts.whaleY;
    const rollWobble =
      !reducedMotion && ts.whaleRollTimer > 0
        ? Math.sin(ts.whaleRollTimer * 18) * 0.08 * ts.whaleRollTimer
        : 0;
    const isChaseGoal =
      finaleLitWhale ||
      (ms && ms.phase === 'active' && ms.rankIndex === 4) ||
      ts.whaleMultiball;
    const halfLen = WHALE_HALF_LEN + WHALE_RADIUS; // 65 u (total length 130 u)
    const rad = WHALE_RADIUS; // 18 u (thickness 36 u)
    // Continuous turnaround facing in [-1, 1] (smoothly morphs brow & flukes across turns!)
    const f = typeof ts.whaleFacing === 'number' ? ts.whaleFacing : (ts.whaleDir >= 0 ? 1 : -1);
    const absF = Math.abs(f);

    g.save();
    g.translate(wx, wy);
    g.rotate(ts.whaleAng + rollWobble);

    // Grand sea-foam chase aura when Whale is the lit jackpot/chase goal
    if (isChaseGoal) {
      g.globalAlpha = pulse * 0.65;
      g.drawImage(sprites.sea, -84, -40, 168, 80);
      g.globalAlpha = 1;
    }

    // Concentric gentle Atlantic water-line wake ripples lapping around the great whale's flanks
    const rip = reducedMotion ? 0 : Math.sin(time * 3.4) * 2.2;
    g.beginPath();
    g.ellipse(0, 1, halfLen + 11 + rip, rad + 8 + rip * 0.45, 0, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(224, 244, 246, 0.36)';
    g.lineWidth = 2.2;
    g.stroke();

    // Grounded deep-sea shadow under the whale's massive raised back
    g.beginPath();
    g.ellipse(2, 7, halfLen + 1, rad + 1.5, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(6, 14, 18, 0.46)';
    g.fill();

    // Smoothly morphing grand sperm-whale silhouette (full 130x36 u at every turnaround angle!)
    // Right end height & left end height interpolate smoothly with facing `f`
    const rightFactor = 0.5 + 0.5 * f; // 1 when facing right (blunt brow), 0 when facing left (tail)
    const leftFactor = 0.5 - 0.5 * f; // 1 when facing left (blunt brow), 0 when facing right (tail)
    const rightEndH = rad * (0.30 + 0.44 * rightFactor);
    const leftEndH = rad * (0.30 + 0.44 * leftFactor);
    const rightNoseBulge = 3.5 * rightFactor - 3.0 * (1 - rightFactor);
    const leftNoseBulge = 3.5 * leftFactor - 3.0 * (1 - leftFactor);

    // Subtle broad horizontal tail flukes emerging smoothly at the trailing end (-f * halfLen)
    if (absF > 0.12) {
      const tx = -f * (halfLen - 2);
      const flukeSpan = rad * 0.88 * absF;
      const flukeBack = -f * 9 * absF;
      g.beginPath();
      g.moveTo(tx, -3.5);
      g.quadraticCurveTo(tx + flukeBack * 0.6, -flukeSpan, tx + flukeBack, -flukeSpan * 0.88);
      g.quadraticCurveTo(tx + flukeBack * 0.25, 0, tx + flukeBack, flukeSpan * 0.88);
      g.quadraticCurveTo(tx + flukeBack * 0.6, flukeSpan, tx, 3.5);
      g.closePath();
      g.fillStyle = '#ddd6c4';
      g.fill();
      g.strokeStyle = '#687b7e';
      g.lineWidth = 1.4;
      g.stroke();
    }

    // Main grand pale whalebone-ivory body capsule (~130x36 u)
    g.beginPath();
    g.moveTo(halfLen - 2, -rightEndH);
    g.quadraticCurveTo(halfLen + rightNoseBulge, 0, halfLen - 2, rightEndH);
    g.bezierCurveTo(
      halfLen * 0.34,
      rad + 1.5,
      -halfLen * 0.34,
      rad + 1.5,
      -halfLen + 2,
      leftEndH,
    );
    g.quadraticCurveTo(-halfLen - leftNoseBulge, 0, -halfLen + 2, -leftEndH);
    g.bezierCurveTo(
      -halfLen * 0.34,
      -rad - 1.5,
      halfLen * 0.34,
      -rad - 1.5,
      halfLen - 2,
      -rightEndH,
    );
    g.closePath();
    g.fillStyle = '#ede7d8';
    g.fill();
    g.strokeStyle = '#5e7377';
    g.lineWidth = 2.0;
    g.stroke();

    // Raised snow-white hump & dorsal ridge gleaming along the great back (shifts smoothly with f)
    g.beginPath();
    g.ellipse(f * 8, -2.5, 36, 9.5, -0.04 * f, 0, Math.PI * 2);
    g.fillStyle = '#fbf8ee';
    g.fill();

    // Subtle naturalistic weathered brow wrinkles (never hurt!) sliding smoothly toward the brow
    g.strokeStyle = 'rgba(112, 132, 136, 0.44)';
    g.lineWidth = 1.2;
    const browBase = f * 28;
    const browTip = f * 48;
    g.beginPath();
    g.moveTo(browBase, -8);
    g.quadraticCurveTo((browBase + browTip) * 0.5, -4, browTip, -6.5);
    g.moveTo(browBase - f * 4, 4);
    g.quadraticCurveTo((browBase + browTip) * 0.5, 7, browTip - f * 2, 3.5);
    g.stroke();

    // Calm dark eye near the brow (fades smoothly during mid-roll so it never pops abruptly)
    if (absF > 0.25) {
      g.globalAlpha = Math.min(1, (absF - 0.25) * 2.5);
      g.beginPath();
      g.arc(f * 39, 7.2, 2.2, 0, Math.PI * 2);
      g.fillStyle = '#223136';
      g.fill();
      g.globalAlpha = 1;
    }

    // Misty white spout plume rising from the blowhole (glides smoothly across the brow during turns!)
    const spoutAmt = Math.max(0.36, Math.min(1.0, ts.whaleSpoutTimer > 0 ? 0.58 + ts.whaleSpoutTimer * 0.35 : 0.42));
    const bx = f * 44;
    const by = -8.0;
    g.strokeStyle = `rgba(244, 252, 254, ${(0.46 + spoutAmt * 0.44).toFixed(3)})`;
    g.lineWidth = 2.8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(bx, by);
    g.quadraticCurveTo(bx + f * 3, by - 16 * spoutAmt, bx - 6, by - 26 * spoutAmt);
    g.moveTo(bx, by);
    g.quadraticCurveTo(bx + f * 5, by - 16 * spoutAmt, bx + 9, by - 25 * spoutAmt);
    g.stroke();

    // Soft mist spray puffs at crown of spout
    g.fillStyle = `rgba(246, 252, 254, ${(0.30 + spoutAmt * 0.34).toFixed(3)})`;
    g.beginPath();
    g.arc(bx - 6, by - 27 * spoutAmt, 5.2 * spoutAmt, 0, Math.PI * 2);
    g.arc(bx + 8, by - 26 * spoutAmt, 5.6 * spoutAmt, 0, Math.PI * 2);
    g.arc(bx + 1, by - 30 * spoutAmt, 4.4 * spoutAmt, 0, Math.PI * 2);
    g.fill();

    g.restore();
  } else {
    // SOUNDED (diving): draw only the grand foaming oval sea wake & expanding rings where the whale vanished!
    const fade = Math.max(0.18, 1 - ts.wakeAge / 6.2);
    const spread = Math.min(30, ts.wakeAge * 7.2);
    g.save();
    g.translate(ts.wakeX, ts.wakeY);

    g.beginPath();
    g.ellipse(0, 0, 52 + spread, 17 + spread * 0.44, 0, 0, Math.PI * 2);
    g.strokeStyle = `rgba(218, 240, 244, ${(fade * 0.52).toFixed(3)})`;
    g.lineWidth = 2.4;
    g.setLineDash([9, 6]);
    g.stroke();
    g.setLineDash([]);

    g.beginPath();
    g.ellipse(0, 0, 30 + spread * 0.55, 9.5 + spread * 0.24, 0, 0, Math.PI * 2);
    g.strokeStyle = `rgba(182, 224, 232, ${(fade * 0.40).toFixed(3)})`;
    g.lineWidth = 1.7;
    g.stroke();

    g.fillStyle = `rgba(235, 248, 250, ${(fade * 0.36).toFixed(3)})`;
    for (let k = -3; k <= 3; k++) {
      g.beginPath();
      g.arc(k * 14, Math.sin(k * 1.4 + time * 1.5) * 4.2, 2.2, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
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

export { SPOUTER_IDS, GAM_SHIPS };
