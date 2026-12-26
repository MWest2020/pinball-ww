// Table-specific daylight storybook drawing for Table 4: Alice in Wonderland.
// 1860s wood-engraving ink linework pre-rendered into the static layer, cream paper,
// rose red, hedge green, soft gold. Zero film references; no letters or numbers on cards.

import { W, H, XL, LANE_X, XC } from '../physics.js';
import { LITTLE_DOOR, WHITE_RABBIT_IDS, CARD_GUARD_IDS } from './alice.js';

// Precomputed deterministic gentle Trial Finale drifting cards (calm, no flashing)
const TRIAL_CARDS = Object.freeze([
  { x: 96, y: 210, rot: -0.28, vy: 18, vx: 6, suit: 0 },
  { x: 178, y: 420, rot: 0.22, vy: 14, vx: -5, suit: 1 },
  { x: 266, y: 170, rot: -0.15, vy: 16, vx: 4, suit: 2 },
  { x: 356, y: 310, rot: 0.34, vy: 15, vx: -6, suit: 3 },
  { x: 422, y: 520, rot: -0.24, vy: 17, vx: -4, suit: 0 },
  { x: 146, y: 610, rot: 0.18, vy: 13, vx: 5, suit: 2 },
  { x: 320, y: 650, rot: -0.31, vy: 15, vx: -4, suit: 1 },
  { x: 230, y: 490, rot: 0.12, vy: 12, vx: 3, suit: 3 },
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

/** Draw simple geometric playing-card suit pip (0=heart, 1=diamond, 2=spade, 3=club; NO letters/numbers). */
function drawSuitPip(g, x, y, size, suit) {
  g.save();
  g.translate(x, y);
  g.fillStyle = suit < 2 ? '#c43b42' : '#242923';
  g.beginPath();
  if (suit === 0) {
    // Heart
    g.moveTo(0, size * 0.85);
    g.bezierCurveTo(-size * 1.1, size * 0.1, -size * 1.0, -size * 0.9, 0, -size * 0.25);
    g.bezierCurveTo(size * 1.0, -size * 0.9, size * 1.1, size * 0.1, 0, size * 0.85);
  } else if (suit === 1) {
    // Diamond
    g.moveTo(0, -size);
    g.lineTo(size * 0.72, 0);
    g.lineTo(0, size);
    g.lineTo(-size * 0.72, 0);
  } else if (suit === 2) {
    // Spade
    g.moveTo(0, -size * 0.95);
    g.bezierCurveTo(size * 1.05, -size * 0.1, size * 0.95, size * 0.65, 0, size * 0.25);
    g.bezierCurveTo(-size * 0.95, size * 0.65, -size * 1.05, -size * 0.1, 0, -size * 0.95);
    g.fill();
    g.beginPath();
    g.moveTo(-size * 0.32, size * 0.85);
    g.lineTo(0, size * 0.15);
    g.lineTo(size * 0.32, size * 0.85);
  } else {
    // Club (3 circles + stem)
    const cr = size * 0.42;
    g.arc(0, -size * 0.36, cr, 0, Math.PI * 2);
    g.moveTo(-size * 0.40 + cr, size * 0.15);
    g.arc(-size * 0.40, size * 0.15, cr, 0, Math.PI * 2);
    g.moveTo(size * 0.40 + cr, size * 0.15);
    g.arc(size * 0.40, size * 0.15, cr, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.moveTo(-size * 0.28, size * 0.85);
    g.lineTo(0, size * 0.15);
    g.lineTo(size * 0.28, size * 0.85);
  }
  g.closePath();
  g.fill();
  g.restore();
}

/** Draw storybook green-cloth & gold-leaf outer cabinet frame for Alice. */
export function drawAliceCabinetFrame(g, bounds, pal) {
  const { x0, y0, x1, y1 } = bounds;
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, '#4a6445');
  grad.addColorStop(0.5, '#334831');
  grad.addColorStop(1, '#233322');
  g.fillStyle = grad;
  roundRect(g, x0, y0, x1 - x0, y1 - y0, 24);
  g.fill();

  g.strokeStyle = pal.woodEdge;
  g.lineWidth = 3.2;
  g.stroke();

  // Fine gold-leaf storybook inner double rule
  g.strokeStyle = 'rgba(243, 232, 198, 0.36)';
  g.lineWidth = 1.2;
  roundRect(g, x0 + 3, y0 + 3, x1 - x0 - 6, y1 - y0 - 6, 21);
  g.stroke();

  // Four antique gold corner florets
  g.fillStyle = pal.accent;
  for (const [rx, ry] of [
    [x0 + 14, y0 + 16],
    [x1 - 14, y0 + 16],
    [x0 + 14, y1 - 16],
    [x1 - 14, y1 - 16],
  ]) {
    g.beginPath();
    g.arc(rx, ry, 3.0, 0, Math.PI * 2);
    g.fill();
  }
}

/** Draw daylight storybook playfield background + pre-rendered 1860s ink engraving hatching. */
export function drawAliceStaticBackdrop(g, def, imgRec) {
  const pal = def.palette;

  // Mid-light parchment-sage base undercoat (never stark white so silver ball reads crisply)
  const baseGrad = g.createLinearGradient(0, 0, 0, H);
  baseGrad.addColorStop(0, '#d7ddc8');
  baseGrad.addColorStop(0.5, '#ced4bc');
  baseGrad.addColorStop(1, '#bcc5aa');
  g.fillStyle = baseGrad;
  g.fillRect(0, 0, W, H);

  if (imgRec && imgRec.ready && imgRec.img) {
    g.save();
    g.globalAlpha = 0.84;
    const iw = imgRec.img.naturalWidth || W;
    const ih = imgRec.img.naturalHeight || H;
    const scale = Math.max(W / iw, H / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    g.drawImage(imgRec.img, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
    g.restore();

    // Soft warm parchment-sage daylight wash keeps centre calm mid-light (not white!) for steel ball readability
    const wash = g.createRadialGradient(XC, 470, 90, XC, 480, 480);
    wash.addColorStop(0, 'rgba(186, 194, 168, 0.24)');
    wash.addColorStop(0.65, 'rgba(164, 174, 146, 0.26)');
    wash.addColorStop(1, 'rgba(54, 72, 48, 0.34)');
    g.fillStyle = wash;
    g.fillRect(0, 0, W, H);
  } else {
    // Fallback croquet-lawn subtle checkerboard if WebP absent
    const tile = 78;
    for (let y = 0; y < H; y += tile) {
      for (let x = 0; x < W; x += tile) {
        if (((x / tile + y / tile) | 0) % 2 === 0) {
          g.fillStyle = 'rgba(244, 238, 218, 0.22)';
          g.fillRect(x, y, tile, tile);
        }
      }
    }
  }

  // Cheap 1860s wood-engraving ink cross-hatching along outer hedge edges (pre-rendered once!)
  g.save();
  g.strokeStyle = 'rgba(36, 41, 35, 0.13)';
  g.lineWidth = 0.9;
  g.beginPath();
  // Left hedge engraving strokes
  for (let y = 260; y < 830; y += 9) {
    g.moveTo(XL + 5, y);
    g.lineTo(XL + 24 + ((y * 7) % 9), y + 7);
  }
  // Right hedge engraving strokes
  for (let y = 260; y < 830; y += 9) {
    g.moveTo(LANE_X - 5, y);
    g.lineTo(LANE_X - 24 - ((y * 5) % 9), y + 7);
  }
  // Upper arch fine ink stipple hatching
  for (let i = 0; i < 36; i++) {
    const a = Math.PI + (Math.PI * i) / 36;
    const x1 = 280 + Math.cos(a) * 244;
    const y1 = 274 + Math.sin(a) * 244;
    const x2 = 280 + Math.cos(a) * 228;
    const y2 = 274 + Math.sin(a) * 228;
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
  }
  g.stroke();
  g.restore();

  // Subtle decorative cream-and-ink inner framing arch line
  g.strokeStyle = 'rgba(36, 41, 35, 0.16)';
  g.lineWidth = 1.2;
  g.beginPath();
  g.arc(280, 274, 240, Math.PI * 1.05, Math.PI * 1.95);
  g.stroke();
}

/** Pre-rendered engraved storybook pocket-watch & rose-wreath centre medallion. */
export function drawAliceCentreArt(g, pal) {
  const cx = XC;
  const cy = 588;
  const rad = 72;

  // Parchment & soft olive engraved watch face
  const face = g.createRadialGradient(cx, cy - 6, 8, cx, cy, rad);
  face.addColorStop(0, 'rgba(245, 239, 220, 0.72)');
  face.addColorStop(0.68, 'rgba(220, 218, 194, 0.66)');
  face.addColorStop(1, 'rgba(182, 188, 158, 0.62)');
  g.beginPath();
  g.arc(cx, cy, rad, 0, Math.PI * 2);
  g.fillStyle = face;
  g.fill();

  // Ink-engraved pocket watch double ring
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.8;
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, rad - 6, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(184, 146, 70, 0.72)';
  g.lineWidth = 2.0;
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, rad - 13, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(36, 41, 35, 0.34)';
  g.lineWidth = 1.0;
  g.stroke();

  // Pocket-watch crown loop at top
  g.beginPath();
  g.arc(cx, cy - rad - 6, 7.5, 0, Math.PI * 2);
  g.strokeStyle = pal.woodEdge;
  g.lineWidth = 2.4;
  g.stroke();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.0;
  g.stroke();

  // 12 engraved dial ticks (no text/numbers)
  g.strokeStyle = 'rgba(36, 41, 35, 0.56)';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
    const inner = i % 3 === 0 ? rad - 22 : rad - 18;
    g.lineWidth = i % 3 === 0 ? 1.8 : 1.0;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    g.lineTo(cx + Math.cos(a) * (rad - 13.5), cy + Math.sin(a) * (rad - 13.5));
    g.stroke();
  }

  // Fine engraved watch hands pointing calmly at tea-time (six o'clock!)
  g.strokeStyle = 'rgba(36, 41, 35, 0.42)';
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx, cy - 30);
  g.moveTo(cx, cy);
  g.lineTo(cx, cy + 20);
  g.stroke();

  // Subtle hatched shading crescent on lower watch bezel
  g.strokeStyle = 'rgba(36, 41, 35, 0.16)';
  g.lineWidth = 0.9;
  for (let i = 0; i < 10; i++) {
    const a = 0.35 + i * 0.24;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * (rad - 12), cy + Math.sin(a) * (rad - 12));
    g.lineTo(cx + Math.cos(a) * (rad - 2), cy + Math.sin(a) * (rad - 2));
    g.stroke();
  }
}

/** Pre-rendered static Alice playfield details: Little Door & Garden paving, Rabbit Hole hedge, rose beds. */
export function drawAliceStaticFeatures(g, def) {
  const pal = def.palette;

  // 1. Overhanging hedge & burrow track around the upper-left Rabbit Hole (142, 394)
  g.save();
  // Underground burrow dashed trail (illuminated dynamically when ball goes down the hole!)
  g.setLineDash([5, 5]);
  g.strokeStyle = 'rgba(46, 64, 45, 0.34)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(142, 394);
  g.bezierCurveTo(96, 418, 92, 466, 138, 458);
  g.stroke();
  g.setLineDash([]);

  // Overhanging storybook hedge leaves curving above the rabbit hole
  g.fillStyle = '#3b5839';
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.3;
  for (const [hx, hy, hr] of [
    [120, 372, 14],
    [138, 364, 16],
    [156, 370, 13],
  ]) {
    g.beginPath();
    g.arc(hx, hy, hr, Math.PI * 0.9, Math.PI * 2.1);
    g.fill();
    g.stroke();
  }
  g.restore();

  // 2. THE LITTLE DOOR & ROSE GARDEN alcove (upper right)
  g.save();
  const { leftPost, rightPost, leftBack, rightBack, cx, cy, ux, uy, px, py } = LITTLE_DOOR;
  // Soft emerald garden floor inside the alcove
  g.beginPath();
  g.moveTo(leftPost[0], leftPost[1]);
  g.lineTo(leftBack[0], leftBack[1]);
  g.lineTo(rightBack[0], rightBack[1]);
  g.lineTo(rightPost[0], rightPost[1]);
  g.closePath();
  g.fillStyle = 'rgba(72, 118, 70, 0.34)';
  g.fill();

  // Small arched Little Door insert right across the 24 u entrance!
  const doorAngle = Math.atan2(py, px);
  g.save();
  g.translate(cx, cy);
  g.rotate(doorAngle);
  g.beginPath();
  g.moveTo(-10, 4);
  g.lineTo(-10, -8);
  g.arc(0, -8, 10, Math.PI, 0, false);
  g.lineTo(10, 4);
  g.closePath();
  g.fillStyle = 'rgba(184, 146, 70, 0.42)';
  g.fill();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.6;
  g.stroke();
  // Vertical oak plank lines on the little door (no doorknob! see classics.md!)
  g.strokeStyle = 'rgba(36, 41, 35, 0.42)';
  g.lineWidth = 1.0;
  g.beginPath();
  g.moveTo(-3.5, -16);
  g.lineTo(-3.5, 4);
  g.moveTo(3.5, -16);
  g.lineTo(3.5, 4);
  g.stroke();
  g.restore();

  // Tiny garden flowerbed dots at the back of the alcove
  const gx = cx + ux * 46;
  const gy = cy + uy * 46;
  for (const [off, col] of [[-8, pal.roseRed], [0, '#f4d98c'], [8, pal.roseRed]]) {
    g.beginPath();
    g.arc(gx + px * off, gy + py * off, 3.6, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
    g.strokeStyle = pal.ink;
    g.lineWidth = 0.8;
    g.stroke();
  }
  g.restore();

  // 3. Leafy calyx rings around the 5 rose inserts on the right
  for (const rose of def.roseInserts) {
    g.beginPath();
    g.arc(rose.x, rose.y, 11.5, 0, Math.PI * 2);
    g.fillStyle = 'rgba(63, 95, 62, 0.28)';
    g.fill();
  }
}

/** Draw the shared Caterpillar's Mushroom cap crest onto the elevated ramp overlay canvas. */
export function drawAliceRampsOverlay(rctx, def) {
  const pal = def.palette;
  const { x: mx, y: my } = def.mushroomCrest;

  rctx.save();
  // Subtle drop shadow under mushroom cap
  rctx.beginPath();
  rctx.ellipse(mx + 3, my + 7, 52, 22, 0, Math.PI, Math.PI * 2);
  rctx.ellipse(mx + 3, my + 7, 52, 8, 0, 0, Math.PI);
  rctx.fillStyle = 'rgba(20, 28, 20, 0.24)';
  rctx.fill();

  // Cream underside gills
  rctx.beginPath();
  rctx.ellipse(mx, my + 2, 48, 10, 0, 0, Math.PI * 2);
  rctx.fillStyle = '#ede4c8';
  rctx.fill();
  rctx.strokeStyle = pal.ink;
  rctx.lineWidth = 1.4;
  rctx.stroke();

  // Fine engraved gill lines
  rctx.strokeStyle = 'rgba(36, 41, 35, 0.36)';
  rctx.lineWidth = 0.9;
  for (let i = -6; i <= 6; i++) {
    rctx.beginPath();
    rctx.moveTo(mx + i * 3, my + 1);
    rctx.lineTo(mx + i * 7, my + 8);
    rctx.stroke();
  }

  // Storybook ochre-rose mushroom cap arching over BOTH ramp stalks
  const capGrad = rctx.createLinearGradient(mx - 48, my - 26, mx + 48, my + 4);
  capGrad.addColorStop(0, '#c89b4c'); // left shrink side: warm golden ochre
  capGrad.addColorStop(0.5, '#d6b062');
  capGrad.addColorStop(1, '#c4644e'); // right grow side: warm storybook russet-rose
  rctx.beginPath();
  rctx.moveTo(mx - 50, my + 2);
  rctx.bezierCurveTo(mx - 46, my - 34, mx + 46, my - 34, mx + 50, my + 2);
  rctx.quadraticCurveTo(mx, my - 5, mx - 50, my + 2);
  rctx.closePath();
  rctx.fillStyle = capGrad;
  rctx.fill();
  rctx.strokeStyle = pal.ink;
  rctx.lineWidth = 1.8;
  rctx.stroke();

  // Engraved cream spots + fine ink hatching along right slope
  rctx.fillStyle = 'rgba(246, 240, 222, 0.72)';
  for (const [sx, sy, sr] of [
    [-26, -10, 4.5],
    [-8, -17, 5.2],
    [14, -15, 4.8],
    [30, -8, 4.0],
  ]) {
    rctx.beginPath();
    rctx.arc(mx + sx, my + sy, sr, 0, Math.PI * 2);
    rctx.fill();
    rctx.strokeStyle = 'rgba(36, 41, 35, 0.30)';
    rctx.lineWidth = 0.9;
    rctx.stroke();
  }

  // Tiny botanical shrink (small circle) on left cap edge, grow (large circle) on right cap edge
  rctx.fillStyle = pal.cream;
  rctx.strokeStyle = pal.ink;
  rctx.lineWidth = 1.3;
  rctx.beginPath();
  rctx.arc(mx - 36, my - 3, 3.2, 0, Math.PI * 2);
  rctx.fill();
  rctx.stroke();
  rctx.beginPath();
  rctx.arc(mx + 35, my - 4, 5.8, 0, Math.PI * 2);
  rctx.fill();
  rctx.stroke();

  rctx.restore();
}

/** Draw Victorian porcelain rose-rosette bumper body for Alice. */
export function drawAliceBumperBody(g, pal, baseCol, index, cx, cy, rr, fl) {
  // Ink-ringed cream saucer outer rim
  g.beginPath();
  g.arc(cx, cy, rr, 0, Math.PI * 2);
  g.fillStyle = fl > 0.2 ? pal.warmGlow : pal.cream;
  g.fill();
  g.strokeStyle = pal.ink;
  g.lineWidth = 2.0;
  g.stroke();

  // Scalloped painted rose/gold/hedge inner ring
  const petals = 8;
  g.beginPath();
  for (let k = 0; k <= petals * 2; k++) {
    const a = (k / (petals * 2)) * Math.PI * 2;
    const rP = k % 2 === 0 ? rr * 0.80 : rr * 0.62;
    const px = cx + Math.cos(a) * rP;
    const py = cy + Math.sin(a) * rP;
    if (k === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
  g.fillStyle = fl > 0.25 ? pal.warmGlow : baseCol;
  g.fill();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.2;
  g.stroke();

  // Gold center stud
  g.beginPath();
  g.arc(cx, cy, rr * 0.28, 0, Math.PI * 2);
  g.fillStyle = fl > 0.15 ? '#ffffff' : pal.accent;
  g.fill();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.1;
  g.stroke();
}

/** Draw all Alice-specific dynamic elements per frame (zero per-frame gradients or shadowBlur). */
export function drawAliceDynamic(g, game, dt, time, reducedMotion, sprites, targetFlash) {
  const def = game.tableDef;
  const pal = def.palette;
  const ts = game.tableState;
  const geo = game.world.geo;
  const ms = game.missions;
  const pulse = reducedMotion ? 0.72 : 0.52 + 0.38 * Math.sin(time * 4.5);

  // 1. Calm Trial Finale drifting cards across the playfield art (no flashing)
  if (ms && ms.phase === 'finale') {
    g.save();
    for (let i = 0; i < TRIAL_CARDS.length; i++) {
      const c = TRIAL_CARDS[i];
      const cx = reducedMotion
        ? c.x
        : 54 + (((c.x + time * c.vx) - 54) % 400 + 400) % 400;
      const cy = reducedMotion
        ? c.y
        : 120 + (((c.y + time * c.vy) - 120) % 680 + 680) % 680;
      const rot = reducedMotion ? c.rot : c.rot + Math.sin(time * 0.9 + i) * 0.14;
      g.save();
      g.translate(cx, cy);
      g.rotate(rot);
      g.globalAlpha = 0.34;
      roundRect(g, -9, -13, 18, 26, 2.5);
      g.fillStyle = pal.cream;
      g.fill();
      g.strokeStyle = pal.ink;
      g.lineWidth = 1.1;
      g.stroke();
      drawSuitPip(g, 0, 0, 4.4, c.suit);
      g.restore();
    }
    g.globalAlpha = 1;
    g.restore();
  }

  // 2. Gentle size-state insert inside the centre pocket-watch medallion (fades softly; no numeric timer in Calm!)
  if (ts.sizeMode !== 'normal' && ts.sizeTimer > 0) {
    const frac = Math.max(0, Math.min(1, ts.sizeTimer / (ts.sizeDuration || 20)));
    const isShrunk = ts.sizeMode === 'shrunk';
    const col = isShrunk ? '#4c7351' : pal.roseRed;
    g.save();
    g.globalAlpha = 0.25 + frac * 0.55;
    g.beginPath();
    g.arc(XC, 588, isShrunk ? 26 : 38, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * frac);
    g.strokeStyle = col;
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.stroke();
    // Subtle inner size emblem dot
    g.beginPath();
    g.arc(XC, 588, isShrunk ? 7 : 13, 0, Math.PI * 2);
    g.fillStyle = col;
    g.fill();
    g.strokeStyle = pal.ink;
    g.lineWidth = 1.3;
    g.stroke();
    g.restore();
  }

  // 3. Rabbit-Hole 3-lock pips & visible underground subway glow when ball travels down the hole
  for (let i = 0; i < 3; i++) {
    const px = 116 + i * 26;
    const py = 428;
    const lit = ts.multiball || i < ts.locks;
    if (lit) {
      g.globalAlpha = 0.45;
      g.drawImage(sprites.warm, px - 14, py - 14, 28, 28);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(px, py, 5.2, 0, Math.PI * 2);
    g.fillStyle = lit ? pal.accent : 'rgba(36, 41, 35, 0.28)';
    g.fill();
    g.strokeStyle = pal.ink;
    g.lineWidth = 1.3;
    g.stroke();
  }

  if (ts.subwayProg > 0 && ts.subwayProg < 1) {
    // Glowing orb moving down the rabbit burrow curve!
    const u = ts.subwayProg;
    const t = 1 - u;
    const sx = t * t * t * 142 + 3 * t * t * u * 96 + 3 * t * u * u * 92 + u * u * u * 142;
    const sy = t * t * t * 394 + 3 * t * t * u * 418 + 3 * t * u * u * 466 + u * u * u * 394;
    g.globalAlpha = 0.85;
    g.drawImage(sprites.warm, sx - 26, sy - 26, 52, 52);
    g.beginPath();
    g.arc(sx, sy, 8, 0, Math.PI * 2);
    g.fillStyle = pal.warmGlow;
    g.fill();
    g.globalAlpha = 1;
  }

  // Glowing lock / Super Jackpot ring on the Rabbit Hole
  if (ts.lockLit || ts.superJackpotLit) {
    g.globalAlpha = pulse;
    g.drawImage(sprites.warm, 142 - 34, 394 - 34, 68, 68);
    g.beginPath();
    g.arc(142, 394, 26 + (reducedMotion ? 0 : Math.sin(time * 6) * 2.5), 0, Math.PI * 2);
    g.strokeStyle = ts.superJackpotLit ? pal.roseRed : pal.accent;
    g.lineWidth = 3.2;
    g.stroke();
    g.globalAlpha = 1;
  }

  // 4. Hopping White Rabbit stand-up target (only the active position is shown!)
  const activeRabbitId = WHITE_RABBIT_IDS[ts.rabbitPos];
  const rabbitTg = geo.standTargets.find((tg) => tg.id === activeRabbitId);
  if (rabbitTg) {
    const mx = (rabbitTg.a[0] + rabbitTg.b[0]) * 0.5;
    const my = (rabbitTg.a[1] + rabbitTg.b[1]) * 0.5;
    const fl = targetFlash[rabbitTg.id] || 0;
    const hopBob = reducedMotion ? 0 : Math.abs(Math.sin(time * 4.2)) * 2.4;
    // Draw storybook White Rabbit silhouette + gold pocket watch facing inward
    g.save();
    g.translate(mx + (mx < 100 ? 12 : 0), my - hopBob);
    g.globalAlpha = 0.52 + fl * 0.48;
    g.drawImage(sprites.warm, -22, -22, 44, 44);
    g.globalAlpha = 1;
    // Long upright rabbit ears
    g.fillStyle = fl > 0.15 ? '#ffffff' : '#faf6ea';
    g.strokeStyle = pal.ink;
    g.lineWidth = 1.4;
    g.beginPath();
    g.ellipse(-3.5, -12, 3.0, 8.2, -0.18, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(3.5, -12, 3.0, 8.2, 0.18, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // Rabbit head
    g.beginPath();
    g.arc(0, 0, 8.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // Tiny pocket watch beside rabbit
    g.beginPath();
    g.arc(9.5, 5, 4.2, 0, Math.PI * 2);
    g.fillStyle = pal.accent;
    g.fill();
    g.stroke();
    g.restore();
  }

  // 5. Little Door glow when ball is shrunk (inviting the player through the 24 u door!)
  const doorLit =
    ts.sizeMode === 'shrunk' ||
    (ms && ms.phase === 'active' && ms.rankIndex === 1 && ms.progress >= 1);
  if (doorLit) {
    g.globalAlpha = pulse * 0.85;
    g.drawImage(sprites.warm, LITTLE_DOOR.cx - 32, LITTLE_DOOR.cy - 32, 64, 64);
    g.globalAlpha = pulse;
    g.beginPath();
    g.arc(LITTLE_DOOR.gardenSensor.x, LITTLE_DOOR.gardenSensor.y, 11, 0, Math.PI * 2);
    g.fillStyle = pal.warmGlow;
    g.fill();
    g.strokeStyle = pal.accent;
    g.lineWidth = 2;
    g.stroke();
    g.globalAlpha = 1;
  }

  // 6. Card-Guard 5 drop targets (upright playing cards, NO numbers or letters!) + 5 Painted Rose Inserts
  const croquetArches = ms && ms.phase === 'active' && ms.rankIndex === 4 && ms.progress >= 1;
  for (let i = 0; i < geo.dropTargets.length; i++) {
    const dtg = geo.dropTargets[i];
    const dropped = !!game.world.dropTargets[dtg.id];
    const painted = !!ts.rosesPainted[dtg.id];
    const fl = targetFlash[dtg.id] || 0;
    const mx = (dtg.a[0] + dtg.b[0]) * 0.5;
    const my = (dtg.a[1] + dtg.b[1]) * 0.5;
    const rose = def.roseInserts[i];

    // Rose insert: white when unlit, painted crimson red when card guard dropped!
    if (rose) {
      if (painted || fl > 0.1) {
        g.globalAlpha = Math.max(painted ? 0.55 : 0, fl * 0.8);
        g.drawImage(sprites.warm, rose.x - 18, rose.y - 18, 36, 36);
        g.globalAlpha = 1;
      }
      g.beginPath();
      g.arc(rose.x, rose.y, 8.2, 0, Math.PI * 2);
      g.fillStyle = painted ? pal.roseRed : '#f7f3e8';
      g.fill();
      g.strokeStyle = pal.ink;
      g.lineWidth = 1.4;
      g.stroke();
      // Subtle inner rose spiral swirl
      g.beginPath();
      g.arc(rose.x, rose.y, 4.2, 0, Math.PI * 1.65);
      g.strokeStyle = painted ? 'rgba(255, 224, 218, 0.78)' : 'rgba(36, 41, 35, 0.30)';
      g.lineWidth = 1.1;
      g.stroke();
    }

    // Upright playing-card guard target (red/black geometric suit, NO numbers or letters)
    g.save();
    g.translate(mx, my);
    if (dropped) {
      roundRect(g, -6, -13, 12, 26, 2.5);
      g.fillStyle = 'rgba(36, 41, 35, 0.34)';
      g.fill();
      g.strokeStyle = 'rgba(36, 41, 35, 0.48)';
      g.lineWidth = 1.1;
      g.stroke();
    } else {
      // Soft contact shadow
      roundRect(g, -6 + 2.5, -14 + 3, 16, 28, 3);
      g.fillStyle = 'rgba(20, 28, 20, 0.28)';
      g.fill();
      // Cream playing card body
      roundRect(g, -8, -14, 16, 28, 3);
      g.fillStyle = fl > 0.15 ? '#ffffff' : '#faf4e4';
      g.fill();
      g.strokeStyle = pal.ink;
      g.lineWidth = 1.5;
      g.stroke();
      // Decorative inner border & geometric suit pip (0=heart, 1=diamond, 2=spade, 3=club)
      g.strokeStyle = 'rgba(184, 146, 70, 0.45)';
      g.lineWidth = 0.9;
      roundRect(g, -5.5, -11.5, 11, 23, 1.8);
      g.stroke();
      drawSuitPip(g, 0, 0, 4.6, i % 4);
      // During Rank 5 Croquet arches step, cards bend into visible hoop arches!
      if (croquetArches) {
        g.beginPath();
        g.arc(-8, 0, 12, Math.PI * 0.5, Math.PI * 1.5);
        g.strokeStyle = pal.accent;
        g.lineWidth = 2.4;
        g.stroke();
      }
    }
    g.restore();
  }

  // 7. THE CHESHIRE GRIN (crescent smile near top; snaps without fade under reducedMotion; NO striped cat!)
  if (ts.cheshireTimer > 0) {
    const alpha = reducedMotion ? 1.0 : ts.cheshireAlpha;
    if (alpha > 0.02) {
      const gx = 244;
      const gy = 238;
      g.save();
      g.globalAlpha = alpha * 0.65;
      g.drawImage(sprites.warm, gx - 34, gy - 26, 68, 52);
      g.globalAlpha = alpha;
      // Cream crescent grin outlined in fine engraving ink
      g.beginPath();
      g.moveTo(gx - 22, gy - 4);
      g.quadraticCurveTo(gx, gy + 16, gx + 22, gy - 4);
      g.quadraticCurveTo(gx, gy + 6, gx - 22, gy - 4);
      g.closePath();
      g.fillStyle = '#fffdf4';
      g.fill();
      g.strokeStyle = pal.ink;
      g.lineWidth = 1.7;
      g.stroke();
      // Subtle engraved tooth divisions
      g.strokeStyle = 'rgba(36, 41, 35, 0.46)';
      g.lineWidth = 1.0;
      for (const tx of [-10, -3.5, 3.5, 10]) {
        g.beginPath();
        g.moveTo(gx + tx, gy + 1);
        g.lineTo(gx + tx, gy + 6.5 - Math.abs(tx) * 0.25);
        g.stroke();
      }
      g.restore();
    }
  }
}

export { CARD_GUARD_IDS };
