// Table-specific maritime drawing for Table 5: Moby-Dick (nl: Moby Dick).
// Dawn on the open Atlantic: slate-green & storm-grey sea, sail-canvas cream, tar black,
// whalebone ivory, rust red, old brass, and calm pale-blue St Elmo's Fire.
// Story visible on the playfield: the moving white whale (with spout & sounding wake),
// 8 ship flag inserts along the Gam Orbit, gold doubloon nailed to the mainmast,
// 3-rung brass porthole sighting ladder, Crow's Nest on the Masthead Ramp,
// Lower the Boats whaleboat saucer, rope-and-whalebone inlanes, and rising Finale centre post.
// Zero per-frame gradients or shadowBlur (all glows via pre-rendered sprites).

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

// Distinct nautical flag stripes/pennant hues for the 8 ships from Melville's 1851 novel (no text/letters)
const SHIP_FLAG_STYLES = Object.freeze([
  { base: '#c44b3c', stripe: '#f2ead8', swallow: false }, // Town-Ho
  { base: '#d9a44a', stripe: '#1e3238', swallow: true }, // Jeroboam
  { base: '#efe4cc', stripe: '#a84a3b', swallow: false }, // Virgin
  { base: '#b85c52', stripe: '#f5dc96', swallow: true }, // Rose-bud
  { base: '#3d7482', stripe: '#f2ead8', swallow: false }, // Samuel Enderby
  { base: '#c59b4b', stripe: '#a84a3b', swallow: false }, // Bachelor
  { base: '#4a6b78', stripe: '#f4eedd', swallow: true }, // Rachel
  { base: '#8c3f35', stripe: '#c8a052', swallow: true }, // Delight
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
  grad.addColorStop(0, '#322921');
  grad.addColorStop(0.5, '#1f1b18');
  grad.addColorStop(1, '#121517');
  g.fillStyle = grad;
  roundRect(g, x0, y0, x1 - x0, y1 - y0, 24);
  g.fill();

  g.strokeStyle = pal.woodEdge;
  g.lineWidth = 3.2;
  g.stroke();

  // Whalebone-ivory inner rigging pin-line
  g.strokeStyle = 'rgba(242, 234, 216, 0.28)';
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

/** Draw dawn open-Atlantic playfield backdrop with field-moby.webp & subtle sea-chart lines. */
export function drawMobyStaticBackdrop(g, def, imgRec) {
  const pal = def.palette;

  const baseGrad = g.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, '#162c31');
  baseGrad.addColorStop(0.42, '#1a3036');
  baseGrad.addColorStop(1, '#101d21');
  g.fillStyle = baseGrad;
  g.fillRect(0, 0, W, H);

  if (imgRec && imgRec.ready && imgRec.img) {
    g.save();
    g.globalAlpha = 0.92;
    const iw = imgRec.img.naturalWidth || W;
    const ih = imgRec.img.naturalHeight || H;
    const scale = Math.max(W / iw, H / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    g.drawImage(imgRec.img, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
    g.restore();

    // Subtle dawn mist glaze near top arch + calm vignette so steel ball & brass inserts pop crisply
    const dawn = g.createLinearGradient(0, 20, 0, 320);
    dawn.addColorStop(0, 'rgba(218, 198, 160, 0.12)');
    dawn.addColorStop(0.55, 'rgba(26, 48, 54, 0.04)');
    dawn.addColorStop(1, 'rgba(16, 28, 32, 0)');
    g.fillStyle = dawn;
    g.fillRect(0, 0, W, 320);

    const vig = g.createRadialGradient(XC, 480, 140, XC, 500, 520);
    vig.addColorStop(0, 'rgba(10, 20, 24, 0.04)');
    vig.addColorStop(1, pal.vignette);
    g.fillStyle = vig;
    g.fillRect(0, 0, W, H);
  } else {
    // Rich vector Atlantic fallback if WebP absent
    g.strokeStyle = pal.waterLine;
    g.lineWidth = 2.2;
    for (let y = 140; y < 860; y += 44) {
      g.beginPath();
      g.moveTo(36, y);
      g.bezierCurveTo(150, y - 10, 330, y + 10, 470, y - 4);
      g.stroke();
    }
  }

  // Faint old nautical rhumb lines radiating subtly from the mainmast Doubloon (story sea-chart feel)
  g.save();
  g.strokeStyle = 'rgba(239, 228, 204, 0.08)';
  g.lineWidth = 1.0;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.moveTo(DOUBLOON_TARGET.x + Math.cos(a) * 38, DOUBLOON_TARGET.y + Math.sin(a) * 38);
    g.lineTo(DOUBLOON_TARGET.x + Math.cos(a) * 140, DOUBLOON_TARGET.y + Math.sin(a) * 140);
    g.stroke();
  }
  g.restore();
}

/** Pre-rendered mainmast deck collar around the Doubloon & subtle sea-lane swell markings. */
export function drawMobyCentreArt(g, pal) {
  const cx = DOUBLOON_TARGET.x;
  const cy = DOUBLOON_TARGET.y;

  // Weathered mainmast timber step & brass compass collar around the Doubloon
  g.save();
  g.beginPath();
  g.arc(cx, cy, 42, 0, Math.PI * 2);
  g.fillStyle = 'rgba(16, 26, 30, 0.56)';
  g.fill();
  g.strokeStyle = 'rgba(197, 155, 75, 0.45)';
  g.lineWidth = 1.8;
  g.stroke();

  g.beginPath();
  g.arc(cx, cy, 34, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(242, 234, 216, 0.22)';
  g.lineWidth = 1.1;
  g.stroke();

  // 8 subtle brass compass-point ticks around the mainmast collar
  g.strokeStyle = 'rgba(200, 160, 82, 0.44)';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const inner = i % 2 === 0 ? 27 : 31;
    g.lineWidth = i % 2 === 0 ? 1.8 : 1.0;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    g.lineTo(cx + Math.cos(a) * 41, cy + Math.sin(a) * 41);
    g.stroke();
  }

  // Subtle curved sea-lane trough ripples showing where the White Whale travels
  g.strokeStyle = 'rgba(206, 228, 230, 0.14)';
  g.lineWidth = 2.0;
  g.setLineDash([7, 9]);
  g.beginPath();
  for (let i = 0; i <= 24; i++) {
    const p = -1.35 + (2.7 * i) / 24;
    const sx = WHALE_LANE.cx + WHALE_LANE.halfSpan * Math.sin(p);
    const sy = WHALE_LANE.cy - WHALE_LANE.archLift * Math.cos(p);
    if (i === 0) g.moveTo(sx, sy);
    else g.lineTo(sx, sy);
  }
  g.stroke();
  g.setLineDash([]);
  g.restore();
}

/** Pre-rendered static Moby-Dick playfield details: sighting ladder rope rails, Gam Orbit arc, whaleboat davit bay, rope-and-whalebone trims. */
export function drawMobyStaticFeatures(g, def, geo) {
  const pal = def.palette;
  g.save();

  // 1. Subtle braided rope rail flanking the 3-rung Sighting Ladder beside the Masthead Ramp
  const lad = def.sightingLadder;
  if (lad && lad.length === 3) {
    g.strokeStyle = 'rgba(214, 204, 180, 0.44)';
    g.lineWidth = 2.2;
    for (const off of [-10, 10]) {
      g.beginPath();
      g.moveTo(lad[0].x + off, lad[0].y + 12);
      g.lineTo(lad[2].x + off, lad[2].y - 14);
      g.stroke();
    }
    // Rope ratline rungs
    g.strokeStyle = 'rgba(197, 155, 75, 0.36)';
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
    g.strokeStyle = 'rgba(239, 228, 204, 0.24)';
    g.lineWidth = 1.4;
    g.stroke();
  }

  // 3. Recessed brass deck socket for the rising Finale centre post between flippers
  g.beginPath();
  g.arc(CENTRE_POST.x, CENTRE_POST.y, CENTRE_POST.r + 3.5, 0, Math.PI * 2);
  g.fillStyle = 'rgba(10, 15, 18, 0.72)';
  g.fill();
  g.strokeStyle = 'rgba(197, 155, 75, 0.42)';
  g.lineWidth = 1.6;
  g.stroke();

  // 4. Braided hemp rope & whalebone lashings drawn along the inlane curves & slingshots
  if (geo && geo.curves) {
    g.strokeStyle = 'rgba(168, 128, 68, 0.52)';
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

  // 5. Ship-hull brass trim & harpoon-free whalebone border strips on the lower tar apron
  g.strokeStyle = 'rgba(242, 234, 216, 0.26)';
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

/** Draw the wooden Crow's Nest lookout basket atop the Masthead Ramp on the elevated ramp overlay canvas. */
export function drawMobyRampsOverlay(rctx, def) {
  const pal = def.palette;
  const { x: nx, y: ny } = def.crowsNest;

  rctx.save();
  // Drop shadow under Crow's Nest barrel platform
  rctx.beginPath();
  rctx.arc(nx + 3, ny + 6, 20, 0, Math.PI * 2);
  rctx.fillStyle = 'rgba(6, 12, 16, 0.34)';
  rctx.fill();

  // Weathered oak Crow's Nest circular lookout ring
  rctx.beginPath();
  rctx.arc(nx, ny, 19, 0, Math.PI * 2);
  rctx.fillStyle = '#36291e';
  rctx.fill();
  rctx.strokeStyle = pal.brass;
  rctx.lineWidth = 2.6;
  rctx.stroke();

  // Plank staves inside the Crow's Nest rim
  rctx.beginPath();
  rctx.arc(nx, ny, 12.5, 0, Math.PI * 2);
  rctx.fillStyle = '#1b1714';
  rctx.fill();
  rctx.strokeStyle = 'rgba(242, 234, 216, 0.42)';
  rctx.lineWidth = 1.2;
  rctx.stroke();

  // Brass iron-hoop rivets around the lookout basket
  rctx.fillStyle = pal.warmGlow;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    rctx.beginPath();
    rctx.arc(nx + Math.cos(a) * 15.8, ny + Math.sin(a) * 15.8, 1.4, 0, Math.PI * 2);
    rctx.fill();
  }

  // Mast-top ivory spar cap in centre
  rctx.beginPath();
  rctx.arc(nx, ny, 4.2, 0, Math.PI * 2);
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

/** Draw a small maritime signal-flag insert for one of the 8 ships on the Gam Orbit. */
function drawShipFlagInsert(g, x, y, style, lit, pulse, sprites) {
  g.save();
  g.translate(x, y);
  if (lit) {
    g.globalAlpha = 0.58;
    g.drawImage(sprites.warm, -18, -18, 36, 36);
    g.globalAlpha = 1;
  }

  // Brass porthole mount socket
  g.beginPath();
  g.arc(0, 0, 10.2, 0, Math.PI * 2);
  g.fillStyle = lit ? 'rgba(26, 40, 44, 0.90)' : 'rgba(10, 18, 22, 0.70)';
  g.fill();
  g.strokeStyle = lit ? '#f5dc96' : 'rgba(197, 155, 75, 0.46)';
  g.lineWidth = lit ? 1.8 : 1.2;
  g.stroke();

  // Miniature mast pole
  g.strokeStyle = lit ? '#f4eedd' : 'rgba(214, 204, 180, 0.45)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-5.5, 6);
  g.lineTo(-5.5, -6);
  g.stroke();

  // Flying ship pennant/signal flag
  g.beginPath();
  g.moveTo(-5, -5.2);
  g.lineTo(6.2, -3.2);
  if (style.swallow) {
    g.lineTo(2.4, 0.2);
    g.lineTo(6.2, 3.6);
  } else {
    g.lineTo(5.6, 2.8);
  }
  g.lineTo(-5, 3.6);
  g.closePath();
  g.fillStyle = lit ? style.base : 'rgba(70, 86, 92, 0.55)';
  g.fill();

  // Nautical stripe across flag
  if (lit) {
    g.strokeStyle = style.stripe;
    g.lineWidth = 1.9;
    g.beginPath();
    g.moveTo(-4.4, -0.8);
    g.lineTo(3.6, -0.2);
    g.stroke();
  }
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

  // Double-ended wooden whaleboat silhouette & oars inside the saucer (completely distinct from every other scoop!)
  g.save();
  g.translate(sc.x, sc.y);
  g.rotate(-0.42);
  // 4 slender wooden oars
  g.strokeStyle = 'rgba(239, 228, 204, 0.72)';
  g.lineWidth = 1.4;
  for (const ox of [-4.5, 4.5]) {
    g.beginPath();
    g.moveTo(ox, -13);
    g.lineTo(ox, 13);
    g.stroke();
  }
  // Pointed double-ended whaleboat hull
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
  // Thwart benches inside whaleboat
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

/** Draw all Moby-Dick dynamic playfield features per frame (zero per-frame gradients or shadowBlur). */
export function drawMobyDynamic(g, game, dt, time, reducedMotion, sprites, targetFlash) {
  const def = game.tableDef;
  const pal = def.palette;
  const ts = game.tableState;
  const ms = game.missions;
  const pulse = reducedMotion ? 0.76 : 0.56 + 0.36 * Math.sin(time * 4.2);

  // 1. 8 Ship Flag inserts along the Gam Orbit upper arch
  const flags = def.gamFlagPositions;
  for (let i = 0; i < flags.length; i++) {
    const pos = flags[i];
    drawShipFlagInsert(g, pos.x, pos.y, SHIP_FLAG_STYLES[i], !!ts.gamFlags[i], pulse, sprites);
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
    // Brass porthole bezel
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

  // 3. THE DOUBLOON nailed to the centre mainmast (gold coin target + 3 sighting porthole jewels)
  {
    const dx = DOUBLOON_TARGET.x;
    const dy = DOUBLOON_TARGET.y;
    const dr = DOUBLOON_TARGET.r;
    const fl = targetFlash.doubloon || 0;
    const isFinale = ms && ms.phase === 'finale';
    const lit = ts.doubloonLit || isFinale;

    if (lit || fl > 0.05) {
      g.globalAlpha = Math.min(1, Math.max(lit ? pulse * 0.85 : 0, fl * 0.95));
      g.drawImage(sprites.warm, dx - 38, dy - 38, 76, 76);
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

    // Embossed gold Spanish/Ecuadorian doubloon disc (no text — geometric sun & peaks relief)
    g.beginPath();
    g.arc(dx, dy, dr, 0, Math.PI * 2);
    g.fillStyle = fl > 0.15 ? '#fff8dc' : lit ? '#f4cd62' : '#c89e46';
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

    // Engraved twin peaks + sun medallion relief + brass nail head at top of coin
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
    // Tiny iron nail pin at top rim (nailed to the mainmast!)
    g.beginPath();
    g.arc(dx, dy - dr + 2.8, 1.8, 0, Math.PI * 2);
    g.fillStyle = '#302a24';
    g.fill();
  }

  // 4. THE WHITE WHALE (moving surfaced hump + spout, OR foaming sea wake when sounded!)
  if (ts.whaleSurfaced) {
    const wx = ts.whaleX;
    const wy = ts.whaleY;
    const rollWobble =
      !reducedMotion && ts.whaleRollTimer > 0
        ? Math.sin(ts.whaleRollTimer * 18) * 0.10 * ts.whaleRollTimer
        : 0;
    const isChaseGoal = ms && ((ms.phase === 'active' && ms.rankIndex === 4) || ms.phase === 'finale');

    g.save();
    g.translate(wx, wy);
    g.rotate(ts.whaleAng + rollWobble);

    // Subtle sea-foam aura / chase glow around surfaced whale
    if (isChaseGoal || ts.whaleMultiball) {
      g.globalAlpha = pulse * 0.55;
      g.drawImage(sprites.sea, -54, -30, 108, 60);
      g.globalAlpha = 1;
    }

    // Concentric gentle water-line wake ripples lapping around the whale's flanks
    const rip = reducedMotion ? 0 : Math.sin(time * 3.6) * 1.8;
    g.beginPath();
    g.ellipse(0, 1, WHALE_HALF_LEN + WHALE_RADIUS + 8 + rip, WHALE_RADIUS + 6.5 + rip * 0.4, 0, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(220, 240, 242, 0.34)';
    g.lineWidth = 2.0;
    g.stroke();

    // Grounded deep-sea shadow under the whale's raised back
    g.beginPath();
    g.ellipse(2, 6, WHALE_HALF_LEN + WHALE_RADIUS, WHALE_RADIUS + 1, 0, 0, Math.PI * 2);
    g.fillStyle = 'rgba(6, 14, 18, 0.46)';
    g.fill();

    // Sculpted pale white whale body & blunt sperm-whale brow (faces swimming direction whaleDir!)
    const dir = ts.whaleDir >= 0 ? 1 : -1;
    g.scale(dir, 1);

    // Pale whalebone-ivory body capsule silhouette (blunt squared forehead at +x, tapering flukes at -x)
    g.beginPath();
    g.moveTo(WHALE_HALF_LEN + WHALE_RADIUS - 2, -WHALE_RADIUS * 0.68);
    g.quadraticCurveTo(WHALE_HALF_LEN + WHALE_RADIUS + 3, 0, WHALE_HALF_LEN + WHALE_RADIUS - 2, WHALE_RADIUS * 0.72);
    g.bezierCurveTo(10, WHALE_RADIUS + 1.5, -16, WHALE_RADIUS * 0.92, -WHALE_HALF_LEN - WHALE_RADIUS + 2, WHALE_RADIUS * 0.32);
    g.quadraticCurveTo(-WHALE_HALF_LEN - WHALE_RADIUS - 4, 0, -WHALE_HALF_LEN - WHALE_RADIUS + 2, -WHALE_RADIUS * 0.32);
    g.bezierCurveTo(-14, -WHALE_RADIUS * 0.98, 10, -WHALE_RADIUS - 2, WHALE_HALF_LEN + WHALE_RADIUS - 2, -WHALE_RADIUS * 0.68);
    g.closePath();
    g.fillStyle = '#ece6d6';
    g.fill();
    g.strokeStyle = '#68797c';
    g.lineWidth = 1.8;
    g.stroke();

    // Raised ivory-white hump & dorsal ridge highlight along the back
    g.beginPath();
    g.ellipse(4, -2.2, 22, 6.8, -0.06, 0, Math.PI * 2);
    g.fillStyle = '#faf6ea';
    g.fill();

    // Subtle weathered wrinkles along the great white brow (purely naturalistic, never hurt!)
    g.strokeStyle = 'rgba(116, 134, 138, 0.45)';
    g.lineWidth = 1.1;
    g.beginPath();
    g.moveTo(16, -6);
    g.quadraticCurveTo(22, -3, 28, -5);
    g.moveTo(14, 3);
    g.quadraticCurveTo(21, 5, 27, 2);
    g.stroke();

    // Calm dark eye near the brow
    g.beginPath();
    g.arc(21, 5.2, 1.8, 0, Math.PI * 2);
    g.fillStyle = '#243236';
    g.fill();

    // Misty white spout plume rising from the blowhole (grows taller on surfacing & sighting hits!)
    const spoutAmt = Math.max(0.32, Math.min(1.0, ts.whaleSpoutTimer > 0 ? 0.55 + ts.whaleSpoutTimer * 0.35 : 0.38));
    const bx = 26;
    const by = -5.5;
    g.strokeStyle = `rgba(242, 250, 252, ${0.42 + spoutAmt * 0.44})`;
    g.lineWidth = 2.4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(bx, by);
    g.quadraticCurveTo(bx + 2, by - 14 * spoutAmt, bx - 4, by - 22 * spoutAmt);
    g.moveTo(bx, by);
    g.quadraticCurveTo(bx + 4, by - 14 * spoutAmt, bx + 9, by - 21 * spoutAmt);
    g.stroke();

    // Soft mist spray puffs at crown of spout
    g.fillStyle = `rgba(244, 250, 252, ${0.28 + spoutAmt * 0.34})`;
    g.beginPath();
    g.arc(bx - 5, by - 23 * spoutAmt, 4.5 * spoutAmt, 0, Math.PI * 2);
    g.arc(bx + 8, by - 22 * spoutAmt, 5.0 * spoutAmt, 0, Math.PI * 2);
    g.arc(bx + 1, by - 25 * spoutAmt, 3.8 * spoutAmt, 0, Math.PI * 2);
    g.fill();

    g.restore();
  } else {
    // SOUNDED (diving): draw only the foaming oval sea wake & expanding rings where the whale vanished!
    const fade = Math.max(0.18, 1 - ts.wakeAge / 6.2);
    const spread = Math.min(26, ts.wakeAge * 6.5);
    g.save();
    g.translate(ts.wakeX, ts.wakeY);

    // Outer swirling foam oval
    g.beginPath();
    g.ellipse(0, 0, 32 + spread, 12 + spread * 0.42, 0, 0, Math.PI * 2);
    g.strokeStyle = `rgba(218, 240, 244, ${(fade * 0.52).toFixed(3)})`;
    g.lineWidth = 2.2;
    g.setLineDash([8, 6]);
    g.stroke();
    g.setLineDash([]);

    // Inner calm sea-foam eddy
    g.beginPath();
    g.ellipse(0, 0, 18 + spread * 0.55, 6.5 + spread * 0.24, 0, 0, Math.PI * 2);
    g.strokeStyle = `rgba(182, 224, 232, ${(fade * 0.40).toFixed(3)})`;
    g.lineWidth = 1.6;
    g.stroke();

    // Trailing faint foam flecks
    g.fillStyle = `rgba(235, 248, 250, ${(fade * 0.36).toFixed(3)})`;
    for (let k = -2; k <= 2; k++) {
      g.beginPath();
      g.arc(k * 13, Math.sin(k * 1.4 + time * 1.5) * 3.5, 2.0, 0, Math.PI * 2);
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

    // Grounded shadow of raised post
    g.beginPath();
    g.arc(px + 2, py + 4, pr + 1, 0, Math.PI * 2);
    g.fillStyle = 'rgba(0, 0, 0, 0.44)';
    g.fill();

    // Raised whalebone-ivory post with brass cap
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
  if (ms && ms.phase === 'finale') {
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
