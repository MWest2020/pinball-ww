// Table-specific daylight storybook drawing for Table 4: Alice in Wonderland.
// 1860s wood-engraving ink linework pre-rendered into the static layer, cream paper,
// rose red, hedge green, soft gold. Zero film references; no letters or numbers on cards.

import { W, H, XL, LANE_X, XC } from '../physics.js';
import { drawApronCameo, drawOvalPortrait } from './common.js';
import {
  LITTLE_DOOR,
  WHITE_RABBIT_IDS,
  CARD_GUARD_IDS,
  isLittleDoorLit,
  getCheshireCatTreeAlpha,
} from './alice.js';

/** Pure arc-length helper for the pocket-watch size ring: Calm shows a full steady ring (no countdown sweep). */
export function getAliceSizeRingArc(mode, frac) {
  if (mode === 'calm') return Math.PI * 2;
  return Math.PI * 2 * Math.max(0, Math.min(1, frac));
}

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

/** Draw cover-fitted image inside W x H playfield with overscan & gentle shrink/grow scale. */
function drawScaledCoverImage(g, img, alpha = 1, bgScale = 1.0) {
  if (!img) return;
  const iw = img.naturalWidth || W;
  const ih = img.naturalHeight || H;
  // 1.10 base overscan ensures even 0.92x (grown) covers 100% of W x H with zero blank margins
  const baseScale = Math.max(W / iw, H / ih) * 1.10;
  const scale = baseScale * Math.max(0.85, Math.min(1.25, bgScale || 1.0));
  const dw = iw * scale;
  const dh = ih * scale;
  const pivotX = XC;
  const pivotY = 480;
  g.save();
  g.globalAlpha = alpha;
  g.drawImage(img, pivotX - dw * 0.5, pivotY - dh * 0.5, dw, dh);
  g.restore();
}

/**
 * Draw Alice's story-stage background with cross-fade and gentle shrink/grow room scaling
 * (1.12x when shrunk so the room looks bigger; 0.92x when grown so the room looks smaller).
 * Baked into the shared offscreen stage canvas when steady; composited live only during transitions.
 */
export function drawAliceStageBackdrop(g, def, fromImg, toImg, fadeAlpha = 1, bgScale = 1.0) {
  const alpha = Math.max(0, Math.min(1, fadeAlpha));
  g.fillStyle = def.palette.bgMid || '#d0d5be';
  g.fillRect(0, 0, W, H);

  if (fromImg && alpha < 0.999) {
    drawScaledCoverImage(g, fromImg, 1, bgScale);
  }
  if (toImg) {
    drawScaledCoverImage(g, toImg, fromImg && alpha < 0.999 ? alpha : 1, bgScale);
  }

  // Gentle mid-light daylight wash so the dark-rimmed silver ball reads crisply on all 6 story stages
  const wash = g.createRadialGradient(XC, 470, 90, XC, 480, 480);
  wash.addColorStop(0, 'rgba(182, 190, 164, 0.14)');
  wash.addColorStop(0.65, 'rgba(154, 164, 138, 0.16)');
  wash.addColorStop(1, 'rgba(46, 62, 42, 0.24)');
  g.fillStyle = wash;
  g.fillRect(0, 0, W, H);
}

/** Draw daylight storybook playfield background + pre-rendered 1860s ink engraving hatching. */
export function drawAliceStaticBackdrop(g, def, imgRec, transparentBase = false) {
  if (!transparentBase) {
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

// 4 Mad Tea-Party teacup insert positions matching Rank 4's moving seat sequence:
// 0: mushroomShrink, 1: orbits, 2: mushroomGrow, 3: hatterScoop
export const TEA_PARTY_SEATS = Object.freeze([
  Object.freeze({ x: 192, y: 468, shot: 'mushroomShrink' }),
  Object.freeze({ x: 64, y: 344, shot: 'orbits' }),
  Object.freeze({ x: 316, y: 468, shot: 'mushroomGrow' }),
  Object.freeze({ x: 152, y: 562, shot: 'scoop' }),
]);

/** Draw an engraved Victorian porcelain teacup + saucer floor insert (lit seat glows warm gold). */
function drawTeacupInsert(g, x, y, state, pulse, pal, sprites) {
  // state: 'idle' | 'done' | 'active'
  g.save();
  g.translate(x, y);
  if (state === 'active') {
    g.globalAlpha = pulse * 0.85;
    g.drawImage(sprites.warm, -24, -24, 48, 48);
    g.globalAlpha = 1;
  } else if (state === 'done') {
    g.globalAlpha = 0.35;
    g.drawImage(sprites.warm, -18, -18, 36, 36);
    g.globalAlpha = 1;
  }

  // Porcelain saucer
  g.beginPath();
  g.ellipse(0, 6.5, 13.5, 4.4, 0, 0, Math.PI * 2);
  g.fillStyle = state === 'active' ? '#fff7dc' : state === 'done' ? '#f2e0aa' : 'rgba(245, 238, 218, 0.72)';
  g.fill();
  g.strokeStyle = state === 'active' ? pal.accent : pal.ink;
  g.lineWidth = state === 'active' ? 1.6 : 1.1;
  g.stroke();

  // Teacup curved handle on right
  g.beginPath();
  g.arc(9.2, 0.5, 4.2, -Math.PI * 0.55, Math.PI * 0.55);
  g.strokeStyle = pal.ink;
  g.lineWidth = 2.0;
  g.stroke();
  g.strokeStyle = state === 'active' ? '#fff4d0' : '#f4ecd6';
  g.lineWidth = 1.0;
  g.stroke();

  // Teacup bowl
  g.beginPath();
  g.moveTo(-9.5, -4);
  g.quadraticCurveTo(-9, 6.2, 0, 6.2);
  g.quadraticCurveTo(9, 6.2, 9.5, -4);
  g.closePath();
  g.fillStyle = state === 'active' ? '#fff7e0' : state === 'done' ? '#ebd69c' : '#efe7d2';
  g.fill();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.3;
  g.stroke();

  // Rim & warm amber tea inside
  g.beginPath();
  g.ellipse(0, -4, 9.5, 2.8, 0, 0, Math.PI * 2);
  g.fillStyle = state === 'active' ? '#e6a83a' : state === 'done' ? '#c89b44' : 'rgba(130, 96, 54, 0.45)';
  g.fill();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.1;
  g.stroke();

  // Delicate rising steam curls on the lit teacup seat
  if (state === 'active') {
    g.strokeStyle = 'rgba(255, 248, 224, 0.85)';
    g.lineWidth = 1.4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-3, -9);
    g.quadraticCurveTo(-5, -13, -2, -16);
    g.moveTo(3, -9.5);
    g.quadraticCurveTo(5, -13.5, 2, -16.5);
    g.stroke();
  }
  g.restore();
}

/** Draw a real layered storybook rose bloom (white when unpainted, rich painted crimson when dropped). */
function drawRoseShape(g, x, y, painted, flash, pal, sprites) {
  if (painted || flash > 0.1) {
    g.globalAlpha = Math.max(painted ? 0.55 : 0, flash * 0.85);
    g.drawImage(sprites.warm, x - 20, y - 20, 40, 40);
    g.globalAlpha = 1;
  }
  g.save();
  g.translate(x, y);

  // 3 pointed green calyx leaves peeking out behind the rose
  g.fillStyle = '#3f6340';
  g.strokeStyle = pal.ink;
  g.lineWidth = 0.9;
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4;
    g.save();
    g.rotate(a);
    g.beginPath();
    g.moveTo(6, -2.6);
    g.quadraticCurveTo(13.5, 0, 6, 2.6);
    g.closePath();
    g.fill();
    g.stroke();
    g.restore();
  }

  // 5 scalloped outer rose petals
  const outerCol = flash > 0.2 ? '#fff4ea' : painted ? pal.roseRed : '#faf5e8';
  const innerCol = flash > 0.2 ? '#ffffff' : painted ? '#de575c' : '#f1e9d4';
  const budCol = painted ? '#f8b5ae' : '#e4dac0';

  g.fillStyle = outerCol;
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.15;
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 - Math.PI * 0.5;
    g.beginPath();
    g.arc(Math.cos(a) * 4.5, Math.sin(a) * 4.5, 5.2, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  // 5 offset inner cupped petals
  g.fillStyle = innerCol;
  g.lineWidth = 1.0;
  for (let k = 0; k < 5; k++) {
    const a = ((k + 0.5) / 5) * Math.PI * 2 - Math.PI * 0.5;
    g.beginPath();
    g.arc(Math.cos(a) * 2.5, Math.sin(a) * 2.5, 3.6, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  // Tight spiral centre rosebud
  g.beginPath();
  g.arc(0, 0, 2.3, 0, Math.PI * 2);
  g.fillStyle = budCol;
  g.fill();
  g.strokeStyle = painted ? 'rgba(120, 22, 28, 0.72)' : 'rgba(36, 41, 35, 0.42)';
  g.lineWidth = 0.9;
  g.beginPath();
  g.arc(0, 0, 1.4, 0, Math.PI * 1.55);
  g.stroke();

  g.restore();
}

/** Draw a bent playing-card croquet arch over an orbit entry during Rank 5 ("The Queen's Croquet"). */
function drawCroquetCardArch(g, cx, cy, spanHalf, suit, lit, pulse, pal, sprites) {
  g.save();
  g.translate(cx, cy);
  if (lit) {
    g.globalAlpha = pulse * 0.78;
    g.drawImage(sprites.warm, -spanHalf - 16, -34, (spanHalf + 16) * 2, 56);
    g.globalAlpha = 1;
  }

  // Soft shadow underneath the standing bent card hoop
  g.beginPath();
  g.arc(0, 8, spanHalf, Math.PI, 0, false);
  g.strokeStyle = 'rgba(20, 28, 20, 0.28)';
  g.lineWidth = 10;
  g.lineCap = 'butt';
  g.stroke();

  // Bent parchment playing card forming a standing hoop over the orbit lane
  g.beginPath();
  g.arc(0, 4, spanHalf, Math.PI, 0, false);
  g.strokeStyle = pal.ink;
  g.lineWidth = 13.5;
  g.stroke();

  g.beginPath();
  g.arc(0, 4, spanHalf, Math.PI, 0, false);
  g.strokeStyle = lit ? '#fff8e2' : '#faf4e4';
  g.lineWidth = 10.5;
  g.stroke();

  // Inner antique gold card frame border
  g.beginPath();
  g.arc(0, 4, spanHalf, Math.PI + 0.12, -0.12, false);
  g.strokeStyle = lit ? pal.accent : 'rgba(184, 146, 70, 0.58)';
  g.lineWidth = 1.6;
  g.stroke();

  // Two small ground-post feet anchoring the card arch to the croquet lawn
  for (const fx of [-spanHalf, spanHalf]) {
    g.beginPath();
    g.arc(fx, 4, 4.2, 0, Math.PI * 2);
    g.fillStyle = pal.accent;
    g.fill();
    g.strokeStyle = pal.ink;
    g.lineWidth = 1.2;
    g.stroke();
  }

  // Geometric suit pip on the crown of the card arch (NO letters or numbers!)
  drawSuitPip(g, 0, 4 - spanHalf, 4.4, suit);
  g.restore();
}

/** Pre-rendered static Alice playfield details: Little Door & Garden paving, Rabbit Hole hedge, distinct shrink/grow floor inserts, rose beds. */
export function drawAliceStaticFeatures(g, def) {
  const pal = def.palette;

  // 1. Overhanging hedge & burrow track around the upper-left Rabbit Hole (158, 398)
  g.save();
  // Underground burrow dashed trail (illuminated dynamically when ball goes down the hole!)
  g.setLineDash([5, 5]);
  g.strokeStyle = 'rgba(46, 64, 45, 0.34)';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(158, 398);
  g.bezierCurveTo(114, 420, 110, 466, 154, 458);
  g.stroke();
  g.setLineDash([]);

  // Overhanging storybook hedge leaves curving above the rabbit hole
  g.fillStyle = '#3b5839';
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.3;
  for (const [hx, hy, hr] of [
    [136, 376, 14],
    [154, 368, 16],
    [172, 374, 13],
  ]) {
    g.beginPath();
    g.arc(hx, hy, hr, Math.PI * 0.9, Math.PI * 2.1);
    g.fill();
    g.stroke();
  }
  g.restore();

  // 2. DISTINCT FLOOR INSERTS below the shrink (small ball) and grow (big ball) mushroom entrances!
  g.save();
  // Shrink floor medallion below mushroomShrink [218, 416] -> (218, 444)
  {
    const sx = 218;
    const sy = 444;
    g.beginPath();
    g.arc(sx, sy, 15.5, 0, Math.PI * 2);
    g.fillStyle = 'rgba(243, 236, 216, 0.88)';
    g.fill();
    g.strokeStyle = '#3f6a46';
    g.lineWidth = 2.6;
    g.stroke();
    g.strokeStyle = pal.ink;
    g.lineWidth = 1.0;
    g.stroke();
    // Small steel ball icon in center
    g.beginPath();
    g.arc(sx, sy, 4.3, 0, Math.PI * 2);
    g.fillStyle = '#556578';
    g.fill();
    g.strokeStyle = pal.ink;
    g.lineWidth = 1.1;
    g.stroke();
    g.beginPath();
    g.arc(sx - 1.3, sy - 1.3, 1.3, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    // Inward-pointing shrink chevrons (> o <)
    g.strokeStyle = '#2f5a38';
    g.lineWidth = 1.8;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(sx - 11.5, sy - 3.5);
    g.lineTo(sx - 7.5, sy);
    g.lineTo(sx - 11.5, sy + 3.5);
    g.moveTo(sx + 11.5, sy - 3.5);
    g.lineTo(sx + 7.5, sy);
    g.lineTo(sx + 11.5, sy + 3.5);
    g.stroke();
  }
  // Grow floor medallion below mushroomGrow [290, 416] -> (290, 444)
  {
    const gx = 290;
    const gy = 444;
    g.beginPath();
    g.arc(gx, gy, 15.5, 0, Math.PI * 2);
    g.fillStyle = 'rgba(248, 236, 224, 0.90)';
    g.fill();
    g.strokeStyle = pal.roseRed;
    g.lineWidth = 2.6;
    g.stroke();
    g.strokeStyle = pal.ink;
    g.lineWidth = 1.0;
    g.stroke();
    // Large steel ball icon in center
    g.beginPath();
    g.arc(gx, gy, 8.2, 0, Math.PI * 2);
    g.fillStyle = '#556578';
    g.fill();
    g.strokeStyle = pal.ink;
    g.lineWidth = 1.2;
    g.stroke();
    g.beginPath();
    g.arc(gx - 2.6, gy - 2.6, 2.4, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    // Outward-pointing grow chevrons (< O >)
    g.strokeStyle = pal.roseRed;
    g.lineWidth = 1.8;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(gx - 10.2, gy - 3.5);
    g.lineTo(gx - 13.5, gy);
    g.lineTo(gx - 10.2, gy + 3.5);
    g.moveTo(gx + 10.2, gy - 3.5);
    g.lineTo(gx + 13.5, gy);
    g.lineTo(gx + 10.2, gy + 3.5);
    g.stroke();
  }
  g.restore();

  // 3. THE LITTLE DOOR & ROSE GARDEN alcove (right-mid meadow, clear of ramp wireforms!)
  g.save();
  const { leftPost, rightPost, leftBack, rightBack, leftFunnel, rightFunnel, cx, cy, ux, uy, px, py } = LITTLE_DOOR;
  // Soft emerald garden floor inside the alcove + short funnel threshold
  g.beginPath();
  g.moveTo(leftFunnel[0], leftFunnel[1]);
  g.lineTo(leftPost[0], leftPost[1]);
  g.lineTo(leftBack[0], leftBack[1]);
  g.lineTo(rightBack[0], rightBack[1]);
  g.lineTo(rightPost[0], rightPost[1]);
  g.lineTo(rightFunnel[0], rightFunnel[1]);
  g.closePath();
  g.fillStyle = 'rgba(72, 118, 70, 0.24)';
  g.fill();

  g.beginPath();
  g.moveTo(leftPost[0], leftPost[1]);
  g.lineTo(leftBack[0], leftBack[1]);
  g.lineTo(rightBack[0], rightBack[1]);
  g.lineTo(rightPost[0], rightPost[1]);
  g.closePath();
  g.fillStyle = 'rgba(72, 118, 70, 0.36)';
  g.fill();

  // Small arched Little Door insert right across the 26.4 u entrance!
  const doorAngle = Math.atan2(py, px);
  g.save();
  g.translate(cx, cy);
  g.rotate(doorAngle);
  g.beginPath();
  g.moveTo(-11, 4);
  g.lineTo(-11, -8);
  g.arc(0, -8, 11, Math.PI, 0, false);
  g.lineTo(11, 4);
  g.closePath();
  g.fillStyle = 'rgba(184, 146, 70, 0.48)';
  g.fill();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.6;
  g.stroke();
  // Vertical oak plank lines on the little door (no doorknob! see classics.md!)
  g.strokeStyle = 'rgba(36, 41, 35, 0.42)';
  g.lineWidth = 1.0;
  g.beginPath();
  g.moveTo(-3.8, -17);
  g.lineTo(-3.8, 4);
  g.moveTo(3.8, -17);
  g.lineTo(3.8, 4);
  g.stroke();
  g.restore();

  // Tiny garden flowerbed dots at the back of the alcove
  const gx = cx + ux * 36;
  const gy = cy + uy * 36;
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

  // 4. Leafy shadow beds around the 5 rose inserts on the right
  for (const rose of def.roseInserts) {
    g.beginPath();
    g.arc(rose.x, rose.y, 12.5, 0, Math.PI * 2);
    g.fillStyle = 'rgba(63, 95, 62, 0.24)';
    g.fill();
  }

  // 5. Engraved Cheshire Tree bough overhanging the upper-left wall beside the upper flipper
  g.save();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.4;
  // Gnarled oak branch curving out from left hedge wall around (22, 378) -> (94, 386)
  g.fillStyle = '#6f583d';
  g.beginPath();
  g.moveTo(22, 374);
  g.quadraticCurveTo(56, 370, 96, 384);
  g.quadraticCurveTo(98, 392, 92, 394);
  g.quadraticCurveTo(54, 384, 22, 394);
  g.closePath();
  g.fill();
  g.stroke();
  // Engraved oak leaves framing the Cheshire Tree bough
  g.fillStyle = 'rgba(63, 99, 64, 0.72)';
  for (const [lx, ly, lr, rot] of [
    [34, 366, 9, -0.4],
    [52, 360, 10, -0.2],
    [72, 366, 9, 0.15],
    [90, 376, 8, 0.45],
    [42, 400, 8, 0.3],
  ]) {
    g.save();
    g.translate(lx, ly);
    g.rotate(rot);
    g.beginPath();
    g.ellipse(0, 0, lr, lr * 0.56, 0, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
  }
  // Subtle Cheshire's Branch leafy floor cue on the upper-left branch lane (116, 274)
  g.strokeStyle = 'rgba(63, 95, 62, 0.48)';
  g.lineWidth = 2.0;
  g.beginPath();
  g.moveTo(98, 286);
  g.quadraticCurveTo(116, 270, 134, 258);
  g.stroke();
  // Faint engraved resting Cheshire Grin watermark in the playfield art layer at (254, 232)
  g.beginPath();
  g.moveTo(234, 228);
  g.quadraticCurveTo(254, 246, 274, 228);
  g.quadraticCurveTo(254, 237, 234, 228);
  g.closePath();
  g.fillStyle = 'rgba(248, 244, 230, 0.22)';
  g.fill();
  g.strokeStyle = 'rgba(36, 41, 35, 0.26)';
  g.lineWidth = 1.1;
  g.stroke();
  g.restore();
}

/** Draw Tenniel's plain 1865 wood-engraving field mushroom cap (NO toadstool spots!) onto the elevated ramp overlay canvas. */
export function drawAliceRampsOverlay(rctx, def) {
  const pal = def.palette;
  const { x: mx, y: my } = def.mushroomCrest;

  rctx.save();
  // Subtle drop shadow under mushroom cap
  rctx.beginPath();
  rctx.ellipse(mx + 3, my + 7, 54, 22, 0, Math.PI, Math.PI * 2);
  rctx.ellipse(mx + 3, my + 7, 54, 9, 0, 0, Math.PI);
  rctx.fillStyle = 'rgba(20, 28, 20, 0.22)';
  rctx.fill();

  // Cream underside gills
  rctx.beginPath();
  rctx.ellipse(mx, my + 2, 50, 11, 0, 0, Math.PI * 2);
  rctx.fillStyle = '#e9e0c5';
  rctx.fill();
  rctx.strokeStyle = pal.ink;
  rctx.lineWidth = 1.4;
  rctx.stroke();

  // Fine engraved radiating gill lines (Tenniel pen-and-ink style)
  rctx.strokeStyle = 'rgba(36, 41, 35, 0.42)';
  rctx.lineWidth = 0.85;
  for (let i = -8; i <= 8; i++) {
    rctx.beginPath();
    rctx.moveTo(mx + i * 2.5, my + 1);
    rctx.lineTo(mx + i * 5.8, my + 9.5);
    rctx.stroke();
  }

  // Tenniel's plain field-mushroom domed cap: warm ivory-parchment to soft taupe-cream (NO polka-dot spots!)
  const capGrad = rctx.createLinearGradient(mx - 50, my - 30, mx + 50, my + 4);
  capGrad.addColorStop(0, '#ebe2c9');
  capGrad.addColorStop(0.55, '#dfd2b2');
  capGrad.addColorStop(1, '#c3b28e');
  rctx.beginPath();
  rctx.moveTo(mx - 52, my + 2);
  rctx.bezierCurveTo(mx - 48, my - 36, mx + 48, my - 36, mx + 52, my + 2);
  rctx.quadraticCurveTo(mx, my - 6, mx - 52, my + 2);
  rctx.closePath();
  rctx.fillStyle = capGrad;
  rctx.fill();
  rctx.strokeStyle = pal.ink;
  rctx.lineWidth = 1.8;
  rctx.stroke();

  // Fine 1860s wood-engraving contour hatching lines across the plain mushroom cap (replaces toadstool spots!)
  rctx.strokeStyle = 'rgba(36, 41, 35, 0.26)';
  rctx.lineWidth = 0.85;
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const x1 = mx + 6 + t * 38;
    const y1 = my - 23 + t * 18;
    const x2 = mx + 12 + t * 34;
    const y2 = my - 11 + t * 11;
    rctx.beginPath();
    rctx.moveTo(x1, y1);
    rctx.lineTo(x2, y2);
    rctx.stroke();
  }
  // Delicate crown contour highlight
  rctx.strokeStyle = 'rgba(255, 252, 240, 0.65)';
  rctx.lineWidth = 1.4;
  rctx.beginPath();
  rctx.moveTo(mx - 34, my - 13);
  rctx.quadraticCurveTo(mx - 10, my - 24, mx + 14, my - 21);
  rctx.stroke();

  // Subtle botanical size cues at left/right cap edges (small bead left, larger bead right)
  rctx.fillStyle = '#4c7351';
  rctx.strokeStyle = pal.ink;
  rctx.lineWidth = 1.2;
  rctx.beginPath();
  rctx.arc(mx - 36, my - 4, 3.0, 0, Math.PI * 2);
  rctx.fill();
  rctx.stroke();

  rctx.fillStyle = pal.roseRed;
  rctx.beginPath();
  rctx.arc(mx + 35, my - 5, 5.4, 0, Math.PI * 2);
  rctx.fill();
  rctx.stroke();

  // Small 1865 storybook-ink Caterpillar perched calmly atop the mushroom crest (matches char-caterpillar.webp; all-ages!)
  rctx.save();
  rctx.translate(mx, my - 26);
  // Curled blue-grey segmented tail resting along the mushroom cap
  const segs = [
    [14, 4.2, 4.2],
    [9, 3.6, 4.7],
    [3.5, 1.8, 5.2],
    [-1.5, -1.6, 5.5],
    [-4.2, -6.4, 5.4],
    [-3.5, -11.4, 5.0],
  ];
  for (let i = 0; i < segs.length; i++) {
    const [sx, sy, sr] = segs[i];
    rctx.beginPath();
    rctx.arc(sx, sy, sr, 0, Math.PI * 2);
    rctx.fillStyle = i % 2 === 0 ? '#89a3b3' : '#9eb6c4';
    rctx.fill();
    rctx.strokeStyle = pal.ink;
    rctx.lineWidth = 1.2;
    rctx.stroke();
  }
  // Caterpillar head looking thoughtfully right
  rctx.beginPath();
  rctx.arc(0.5, -15.5, 5.4, 0, Math.PI * 2);
  rctx.fillStyle = '#a9bfcc';
  rctx.fill();
  rctx.strokeStyle = pal.ink;
  rctx.lineWidth = 1.25;
  rctx.stroke();
  // Tiny calm eyes & gentle brow line
  rctx.fillStyle = pal.ink;
  rctx.beginPath();
  rctx.arc(2.6, -16.4, 1.0, 0, Math.PI * 2);
  rctx.fill();
  rctx.beginPath();
  rctx.moveTo(1.2, -13.6);
  rctx.quadraticCurveTo(3.0, -13.2, 4.2, -14.0);
  rctx.strokeStyle = pal.ink;
  rctx.lineWidth = 0.9;
  rctx.stroke();
  // Tiny folded arms on chest
  rctx.strokeStyle = pal.ink;
  rctx.lineWidth = 1.1;
  rctx.beginPath();
  rctx.moveTo(-2.5, -8.5);
  rctx.quadraticCurveTo(2.0, -7.2, 1.5, -9.8);
  rctx.stroke();
  rctx.restore();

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
export function drawAliceDynamic(g, game, dt, time, reducedMotion, sprites, targetFlash, charImages = null) {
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

  // 2. Gentle size-state insert inside the centre pocket-watch medallion (full non-countdown ring in Calm!)
  if (ts.sizeMode !== 'normal' && ts.sizeTimer > 0) {
    const frac = Math.max(0, Math.min(1, ts.sizeTimer / (ts.sizeDuration || 20)));
    const isShrunk = ts.sizeMode === 'shrunk';
    const col = isShrunk ? '#4c7351' : pal.roseRed;
    const sweep = getAliceSizeRingArc(game.mode, frac);
    g.save();
    g.globalAlpha = game.mode === 'calm' ? 0.55 : 0.25 + frac * 0.55;
    g.beginPath();
    g.arc(XC, 588, isShrunk ? 26 : 38, -Math.PI * 0.5, -Math.PI * 0.5 + sweep);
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

  // 2b. 4 Mad Tea-Party teacup inserts at the tea-party shots (lit teacup moves round during Rank 4!)
  const inTeaParty = ms && ms.phase === 'active' && ms.rankIndex === 3;
  for (let i = 0; i < TEA_PARTY_SEATS.length; i++) {
    const seat = TEA_PARTY_SEATS[i];
    const seatState = inTeaParty
      ? i === ms.progress
        ? 'active'
        : i < ms.progress
          ? 'done'
          : 'idle'
      : 'idle';
    drawTeacupInsert(g, seat.x, seat.y, seatState, pulse, pal, sprites);
  }

  // 2c. Rank 5 ("The Queen's Croquet") bent playing-card arches over BOTH orbit entries!
  if (ms && ms.phase === 'active' && ms.rankIndex === 4) {
    const archesLit = ms.progress >= 1;
    drawCroquetCardArch(g, 56, 304, 24, 0, archesLit, pulse, pal, sprites);
    drawCroquetCardArch(g, 452, 304, 24, 2, archesLit, pulse, pal, sprites);
  }

  // 3. Rabbit-Hole 3-lock pips & visible underground subway glow when ball travels down the hole
  for (let i = 0; i < 3; i++) {
    const px = 132 + i * 26;
    const py = 432;
    const lit = ts.rabbitMultiball || i < ts.locks;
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
    const sx = t * t * t * 158 + 3 * t * t * u * 114 + 3 * t * u * u * 110 + u * u * u * 158;
    const sy = t * t * t * 398 + 3 * t * t * u * 420 + 3 * t * u * u * 466 + u * u * u * 398;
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
    g.drawImage(sprites.warm, 158 - 34, 398 - 34, 68, 68);
    g.beginPath();
    g.arc(158, 398, 26 + (reducedMotion ? 0 : Math.sin(time * 6) * 2.5), 0, Math.PI * 2);
    g.strokeStyle = ts.superJackpotLit ? pal.roseRed : pal.accent;
    g.lineWidth = 3.2;
    g.stroke();
    g.globalAlpha = 1;
  }

  // 4. Hopping White Rabbit stand-up target (1.5x bigger, 3 positions really apart, faces inward!)
  const activeRabbitId = WHITE_RABBIT_IDS[ts.rabbitPos];
  const rabbitTg = geo.standTargets.find((tg) => tg.id === activeRabbitId);
  if (rabbitTg) {
    const mx = (rabbitTg.a[0] + rabbitTg.b[0]) * 0.5;
    const my = (rabbitTg.a[1] + rabbitTg.b[1]) * 0.5;
    const fl = targetFlash[rabbitTg.id] || 0;
    const hopBob = reducedMotion ? 0 : Math.abs(Math.sin(time * 4.2)) * 3.0;
    const faceDir = mx < XC ? 1 : -1;
    // Draw storybook White Rabbit silhouette + gold pocket watch at 1.5x scale facing inward
    g.save();
    g.translate(mx + faceDir * (mx < 60 ? 16 : 6), my - hopBob);
    g.scale(faceDir * 1.5, 1.5);
    g.globalAlpha = 0.58 + fl * 0.42;
    g.drawImage(sprites.warm, -24, -24, 48, 48);
    g.globalAlpha = 1;
    // Long upright rabbit ears with soft inner pink
    g.fillStyle = fl > 0.15 ? '#ffffff' : '#faf6ea';
    g.strokeStyle = pal.ink;
    g.lineWidth = 1.25;
    g.beginPath();
    g.ellipse(-3.6, -12.5, 3.1, 8.6, -0.18, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(3.6, -12.5, 3.1, 8.6, 0.18, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = 'rgba(218, 148, 146, 0.55)';
    g.beginPath();
    g.ellipse(-3.6, -12.2, 1.3, 5.2, -0.18, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.ellipse(3.6, -12.2, 1.3, 5.2, 0.18, 0, Math.PI * 2);
    g.fill();
    // Tweed-style waistcoat collar beneath head
    g.fillStyle = '#8b6a42';
    g.beginPath();
    g.arc(0, 7.5, 6.2, Math.PI, 0, false);
    g.closePath();
    g.fill();
    g.stroke();
    // Rabbit head
    g.fillStyle = fl > 0.15 ? '#ffffff' : '#faf6ea';
    g.beginPath();
    g.arc(0, 0, 8.5, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // Expressive eye & nose dot
    g.fillStyle = pal.ink;
    g.beginPath();
    g.arc(3.2, -1.6, 1.2, 0, Math.PI * 2);
    g.arc(7.2, 1.2, 1.1, 0, Math.PI * 2);
    g.fill();
    // Prominent antique-gold pocket watch held beside rabbit
    g.beginPath();
    g.arc(10.2, 5.2, 4.6, 0, Math.PI * 2);
    g.fillStyle = pal.accent;
    g.fill();
    g.stroke();
    g.beginPath();
    g.arc(10.2, 5.2, 3.1, 0, Math.PI * 2);
    g.fillStyle = '#fff9ea';
    g.fill();
    g.beginPath();
    g.moveTo(10.2, 5.2);
    g.lineTo(10.2, 2.8);
    g.moveTo(10.2, 5.2);
    g.lineTo(12.2, 5.6);
    g.strokeStyle = pal.ink;
    g.lineWidth = 0.85;
    g.stroke();
    g.restore();
  }

  // 5. Little Door glow driven strictly by actual ball radii (lights iff a ball can fit!)
  const doorLit = isLittleDoorLit(game);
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

  // 6. Card-Guard 5 drop targets (upright playing cards, NO numbers or letters!) + 5 Real Painted Rose Shapes
  const croquetArches = ms && ms.phase === 'active' && ms.rankIndex === 4 && ms.progress >= 1;
  for (let i = 0; i < geo.dropTargets.length; i++) {
    const dtg = geo.dropTargets[i];
    const dropped = !!game.world.dropTargets[dtg.id];
    const painted = !!ts.rosesPainted[dtg.id];
    const fl = targetFlash[dtg.id] || 0;
    const mx = (dtg.a[0] + dtg.b[0]) * 0.5;
    const my = (dtg.a[1] + dtg.b[1]) * 0.5;
    const rose = def.roseInserts[i];

    // Real rose shape: parchment white when unpainted, painted crimson red when card guard dropped!
    if (rose) {
      drawRoseShape(g, rose.x, rose.y, painted, fl, pal, sprites);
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

  // 7. THE CHESHIRE CAT AT THE TREE (fades in when grin shows, fades out leaving ONLY the grin!) & CHESHIRE GRIN
  if (ts.cheshireTimer > 0) {
    // 7a. Cheshire Cat portrait perched on the upper-left tree bough (playfield art layer, UNDER balls & ramps!)
    const catAlpha = getCheshireCatTreeAlpha(ts, reducedMotion);
    if (catAlpha > 0.02) {
      g.save();
      g.globalAlpha = catAlpha;
      drawOvalPortrait(g, 'cheshire', 64, 356, 22, 28, charImages, {
        plateFill: '#f2ead4',
        outerStroke: '#242923',
        bezelStroke: pal.accent || '#c89b44',
        innerStroke: 'rgba(255, 252, 240, 0.72)',
        monoFill: '#3f5f3e',
      });
      g.restore();
    }

    // 7b. The Cheshire Grin crescent smile in the playfield art layer (remains after the cat vanishes!)
    const alpha = reducedMotion ? 1.0 : ts.cheshireAlpha;
    if (alpha > 0.02) {
      const gx = 254;
      const gy = 232;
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

  // 8. "Move Down!" Tea-Party Spinner (spinning porcelain teacup paddle mounted in upper lane)
  const teaSp = geo.spinners && geo.spinners[0];
  if (teaSp) {
    const midX = (teaSp.x0 + teaSp.x1) * 0.5;
    const halfW = Math.min(24, (teaSp.x1 - teaSp.x0) * 0.36);
    const tilt = Math.cos(ts.teaSpinnerAngle || 0);
    const h = Math.max(2.6, Math.abs(tilt) * 11.5);
    g.save();
    // Brass spinner axle across the lane
    g.strokeStyle = pal.ink;
    g.lineWidth = 3.2;
    g.beginPath();
    g.moveTo(teaSp.x0 - 2, teaSp.y);
    g.lineTo(teaSp.x1 + 2, teaSp.y);
    g.stroke();
    g.strokeStyle = pal.accent;
    g.lineWidth = 1.6;
    g.stroke();
    // Porcelain teacup spinner vane
    g.fillStyle = tilt >= 0 ? '#fff7e2' : '#e6d3a0';
    g.fillRect(midX - halfW, teaSp.y - h * 0.5, halfW * 2, h);
    g.strokeStyle = pal.ink;
    g.lineWidth = 1.3;
    g.strokeRect(midX - halfW, teaSp.y - h * 0.5, halfW * 2, h);
    // Rose-red teacup stripe on spinner face
    if (h >= 5) {
      g.fillStyle = pal.roseRed;
      g.fillRect(midX - halfW + 3, teaSp.y - 1.4, halfW * 2 - 6, 2.8);
    }
    g.restore();
  }
}

/**
 * Draw Alice's active story character cameo on the lower apron below the flippers (never covers ball or shots!).
 * Delegates to the shared apron cameo renderer with Alice's cream-paper, gold-leaf & engraving-ink theme.
 */
export function drawAliceCameo(g, game, lang, reducedMotion, charImages, translateFn) {
  const pal = game && game.tableDef ? game.tableDef.palette : {};
  drawApronCameo(g, game, lang, reducedMotion, charImages, translateFn, {
    ribbonFill: '#faf4e2',
    ribbonBorder: pal.ink || '#242923',
    ribbonTrim: pal.accent || '#c89b44',
    textFill: '#1a2019',
    plateFill: '#f1e9d2',
    outerStroke: '#242923',
    bezelStroke: pal.accent || '#c89b44',
    innerStroke: 'rgba(255, 252, 240, 0.72)',
    monoFill: '#3f5f3e',
  });
}

export { CARD_GUARD_IDS };
