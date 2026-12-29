// Table-specific daylight storybook drawing for Table 4: Alice in Wonderland.
// 1860s wood-engraving ink linework pre-rendered into the static layer, cream paper,
// rose red, hedge green, soft gold. Zero film references; no letters or numbers on cards.

import { W, H, XL, LANE_X, XC } from '../physics.js';
import { drawApronCameo, drawOvalPortrait, drawSprite } from './common.js';
import {
  LITTLE_DOOR,
  WHITE_RABBIT_IDS,
  CARD_GUARD_IDS,
  HALL_CHASE_REQUIRED,
  HALL_REPEAT_CHASE_REQUIRED,
  HALL_DURATION_S,
  R_SHRUNK,
  R_NORMAL,
  isLittleDoorLit,
  getCheshireCatTreeAlpha,
} from './alice.js';

// Pre-allocated sprite option objects & Hall of Doors lamp/portrait specs (zero per-frame allocations)
const SPR_OPTS = { flipX: false, alpha: 1, rot: 0, shadow: true };
const SPR_NO_SHADOW = Object.freeze({ shadow: false });
const SPR_GUARD_OPTS = Object.freeze({ flipX: false, shadow: true });
const HALL_LAMPS = Object.freeze([
  Object.freeze({ x: 186, y: 546, field: 'keyDone', sym: '★' }),
  Object.freeze({ x: 231, y: 540, field: 'doorsDone', sym: '◈' }),
  Object.freeze({ x: 277, y: 540, field: 'sizeDone', sym: '◎' }),
  Object.freeze({ x: 322, y: 546, field: 'doorDone', sym: '⊕' }),
]);
const HALL_PORTRAIT_STYLE = Object.freeze({
  plateFill: '#f1e9d2',
  outerStroke: '#242923',
  bezelStroke: '#c89b44',
  innerStroke: 'rgba(255, 252, 240, 0.72)',
  monoFill: '#3f5f3e',
});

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

  // 2. DISTINCT FLOOR MEDALLION BEZELS below shrink (bottle) and grow (cake) mushroom entrances
  g.save();
  // Shrink floor medallion bezel below mushroomShrink [218, 416] -> (218, 444)
  g.beginPath();
  g.arc(218, 444, 16.5, 0, Math.PI * 2);
  g.fillStyle = 'rgba(243, 236, 216, 0.86)';
  g.fill();
  g.strokeStyle = '#3f6a46';
  g.lineWidth = 2.6;
  g.stroke();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.0;
  g.stroke();

  // Grow floor medallion bezel below mushroomGrow [290, 416] -> (290, 444)
  g.beginPath();
  g.arc(290, 444, 16.5, 0, Math.PI * 2);
  g.fillStyle = 'rgba(248, 236, 224, 0.88)';
  g.fill();
  g.strokeStyle = pal.roseRed;
  g.lineWidth = 2.6;
  g.stroke();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.0;
  g.stroke();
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

  // 5. Subtle Cheshire's Branch lane cue on the upper-left branch lane (116, 274)
  g.save();
  g.strokeStyle = 'rgba(63, 95, 62, 0.48)';
  g.lineWidth = 2.0;
  g.beginPath();
  g.moveTo(98, 286);
  g.quadraticCurveTo(116, 270, 134, 258);
  g.stroke();
  g.restore();
}

/** Draw subtle antique-gold ramp crest bridge on the elevated ramp overlay (Caterpillar-on-mushroom sprite sits cleanly in the playfield art layer below). */
export function drawAliceRampsOverlay(rctx, def) {
  const pal = def.palette;
  const { x: mx, y: my } = def.mushroomCrest;

  rctx.save();
  rctx.strokeStyle = 'rgba(36, 41, 35, 0.40)';
  rctx.lineWidth = 4.2;
  rctx.lineCap = 'round';
  rctx.beginPath();
  rctx.moveTo(mx - 42, my + 2);
  rctx.quadraticCurveTo(mx, my - 10, mx + 42, my + 2);
  rctx.stroke();

  rctx.strokeStyle = pal.rail;
  rctx.lineWidth = 2.2;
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

/** Draw top-side Rabbit Chase progress pips & "HALL OF DOORS" plaque above the top lanes (zero per-frame gradients/allocs). */
export function drawAliceTopChaseCue(g, game, time, reducedMotion, pal, sprites, lang = 'en', translateFn = null) {
  const ts = game.tableState;
  if (!ts) return;
  const pulse = reducedMotion ? 0.78 : 0.54 + 0.38 * Math.sin(time * 5.2);
  const py = 114;

  if (ts.hallLit) {
    const plaqueText = translateFn ? translateFn(lang, 'hud.rabbitHoleOpen') : 'HALL OF DOORS';
    const pw = 136;
    const ph = 18;
    g.globalAlpha = pulse * 0.86;
    g.drawImage(sprites.warm, XC - 80, py - 18, 160, 36);
    g.globalAlpha = 1;

    roundRect(g, XC - pw * 0.5, py - ph * 0.5, pw, ph, 8);
    g.fillStyle = '#2e442c';
    g.fill();
    g.strokeStyle = pal.accent;
    g.lineWidth = 2.0;
    g.stroke();

    g.fillStyle = '#fff8e2';
    g.font = '800 9.5px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(plaqueText, XC, py + 0.5);
  } else {
    const needed = (ts.hallEntries || 0) > 0 ? HALL_REPEAT_CHASE_REQUIRED : HALL_CHASE_REQUIRED;
    const hits = ts.rabbitChase || 0;
    const xStart = XC - (needed - 1) * 9.5;
    for (let i = 0; i < needed; i++) {
      const px = xStart + i * 19;
      const lit = i < hits;
      if (lit) {
        g.globalAlpha = 0.74;
        g.drawImage(sprites.warm, px - 12, py - 12, 24, 24);
        g.globalAlpha = 1;
      }
      g.beginPath();
      g.arc(px, py, 4.6, 0, Math.PI * 2);
      g.fillStyle = lit ? pal.warmGlow : 'rgba(36, 41, 35, 0.42)';
      g.fill();
      g.strokeStyle = lit ? pal.accent : pal.ink;
      g.lineWidth = 1.4;
      g.stroke();
    }
  }
}

/** Draw all Alice-specific dynamic elements per frame (zero per-frame gradients or shadowBlur). */
export function drawAliceDynamic(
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
  const geo = game.world.geo;
  const ms = game.missions;
  const pulse = reducedMotion ? 0.72 : 0.52 + 0.38 * Math.sin(time * 4.5);

  // 0a. Top-side Rabbit Chase progress pips / "HALL OF DOORS" plaque above the top lanes
  drawAliceTopChaseCue(g, game, time, reducedMotion, pal, sprites, lang, translateFn);

  // 0. Illustrated Caterpillar on the mushroom crest (playfield art layer, under balls & ramps; physics unchanged!)
  drawSprite(g, tableSprites && tableSprites.caterpillar, def.mushroomCrest.x, def.mushroomCrest.y + 4, 98, null);

  // 0b. Illustrated size-change icons below mushroom entrances: Bottle (shrink, no text) & Cake (grow)
  if (ts.sizeMode === 'shrunk') {
    g.globalAlpha = pulse * 0.72;
    g.drawImage(sprites.warm, 218 - 22, 444 - 22, 44, 44);
    g.globalAlpha = 1;
  } else if (ts.sizeMode === 'grown') {
    g.globalAlpha = pulse * 0.72;
    g.drawImage(sprites.warm, 290 - 22, 444 - 22, 44, 44);
    g.globalAlpha = 1;
  }
  drawSprite(g, tableSprites && tableSprites.bottle, 218, 444, 28, SPR_NO_SHADOW);
  drawSprite(g, tableSprites && tableSprites.cake, 290, 444, 21, SPR_NO_SHADOW);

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
    g.restore();
    // Illustrated bottle (shrink) or cake (grow) inside the pocket-watch ring
    drawSprite(
      g,
      tableSprites && (isShrunk ? tableSprites.bottle : tableSprites.cake),
      XC,
      588,
      isShrunk ? 34 : 26,
      SPR_NO_SHADOW,
    );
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

  // Glowing lock / Hall of Doors / Super Jackpot ring on the Rabbit Hole
  if (ts.lockLit || ts.superJackpotLit || ts.hallLit) {
    g.globalAlpha = pulse;
    g.drawImage(sprites.warm, 158 - 34, 398 - 34, 68, 68);
    g.beginPath();
    g.arc(158, 398, 26 + (reducedMotion ? 0 : Math.sin(time * 6) * 2.5), 0, Math.PI * 2);
    g.strokeStyle = ts.superJackpotLit ? pal.roseRed : ts.hallLit ? '#fff4d4' : pal.accent;
    g.lineWidth = ts.hallLit ? 3.8 : 3.2;
    g.stroke();
    g.globalAlpha = 1;
  }

  // 4. Hopping White Rabbit stand-up target: rabbit-watch standing, rabbit-hop while moving between 3 positions
  const activeRabbitId = WHITE_RABBIT_IDS[ts.rabbitPos];
  let rabbitTg = null;
  for (let i = 0; i < geo.standTargets.length; i++) {
    if (geo.standTargets[i].id === activeRabbitId) {
      rabbitTg = geo.standTargets[i];
      break;
    }
  }
  if (rabbitTg) {
    const mx = (rabbitTg.a[0] + rabbitTg.b[0]) * 0.5;
    const my = (rabbitTg.a[1] + rabbitTg.b[1]) * 0.5;
    const dx = rabbitTg.b[0] - rabbitTg.a[0];
    const dy = rabbitTg.b[1] - rabbitTg.a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const fl = targetFlash[rabbitTg.id] || 0;
    const faceDir = mx < XC ? 1 : -1;

    // Readable physical stand-up target pad on the active rail position
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    roundRect(g, -len * 0.5, -6, len, 12, 3.5);
    g.fillStyle = fl > 0.15 ? '#fff8df' : pal.accent;
    g.fill();
    g.strokeStyle = pal.ink;
    g.lineWidth = 1.4;
    g.stroke();
    g.restore();

    // Visual-only hop transition between the 3 positions (no physics change; instant under reducedMotion)
    let hopping = false;
    let drawX = mx + faceDir * (mx < 60 ? 15 : 8);
    let drawY = my - 4;
    let flipX = faceDir < 0;

    if (visState) {
      if (visState.rabbitPos < 0 || reducedMotion) {
        visState.rabbitPos = ts.rabbitPos;
        visState.rabbitFromX = drawX;
        visState.rabbitFromY = drawY;
        visState.rabbitToX = drawX;
        visState.rabbitToY = drawY;
        visState.rabbitMoveT = 1;
      } else if (visState.rabbitPos !== ts.rabbitPos) {
        visState.rabbitFromX = visState.rabbitToX;
        visState.rabbitFromY = visState.rabbitToY;
        visState.rabbitToX = drawX;
        visState.rabbitToY = drawY;
        visState.rabbitPos = ts.rabbitPos;
        visState.rabbitMoveT = 0;
      } else if (visState.rabbitMoveT < 1) {
        visState.rabbitMoveT = Math.min(1, visState.rabbitMoveT + Math.max(0, dt) / 0.48);
      }

      if (visState.rabbitMoveT < 1 && !reducedMotion) {
        hopping = true;
        const u = visState.rabbitMoveT;
        const ease = u * u * (3 - 2 * u);
        drawX = visState.rabbitFromX + (visState.rabbitToX - visState.rabbitFromX) * ease;
        drawY = visState.rabbitFromY + (visState.rabbitToY - visState.rabbitFromY) * ease - Math.sin(u * Math.PI) * 18;
        flipX = visState.rabbitToX < visState.rabbitFromX;
      }
    }

    g.globalAlpha = 0.48 + fl * 0.52;
    g.drawImage(sprites.warm, drawX - 28, drawY - 28, 56, 56);
    g.globalAlpha = 1;

    SPR_OPTS.flipX = flipX;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = true;
    drawSprite(
      g,
      tableSprites && (hopping ? tableSprites.rabbitHop : tableSprites.rabbitWatch),
      drawX,
      drawY,
      hopping ? 56 : 64,
      SPR_OPTS,
    );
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

  // 6. Card-Guard 5 drop targets (readable physical drop bezel + rose inserts; guard stands clear of pads in open meadow)
  const croquetArches = ms && ms.phase === 'active' && ms.rankIndex === 4 && ms.progress >= 1;
  let anyGuardUp = false;
  for (let i = 0; i < geo.dropTargets.length; i++) {
    const dtg = geo.dropTargets[i];
    const dropped = !!game.world.dropTargets[dtg.id];
    const painted = !!ts.rosesPainted[dtg.id];
    const fl = targetFlash[dtg.id] || 0;
    const mx = (dtg.a[0] + dtg.b[0]) * 0.5;
    const my = (dtg.a[1] + dtg.b[1]) * 0.5;
    const rose = def.roseInserts[i];
    if (!dropped) anyGuardUp = true;

    // Real rose shape: parchment white when unpainted, painted crimson red when card guard dropped!
    if (rose) {
      drawRoseShape(g, rose.x, rose.y, painted, fl, pal, sprites);
    }

    // Readable target slot / bezel (phone-clear up vs dropped state)
    g.save();
    g.translate(mx, my);
    if (dropped) {
      roundRect(g, -5.5, -13, 11, 26, 2.5);
      g.fillStyle = 'rgba(36, 41, 35, 0.38)';
      g.fill();
      g.strokeStyle = 'rgba(36, 41, 35, 0.52)';
      g.lineWidth = 1.1;
      g.stroke();
    } else {
      // Compact cream/gold target backing pad so hit surface stays crisp at phone size
      roundRect(g, -6, -13, 12, 26, 2.8);
      g.fillStyle = fl > 0.15 ? '#ffffff' : '#f4ebd4';
      g.fill();
      g.strokeStyle = fl > 0.15 ? pal.accent : pal.ink;
      g.lineWidth = 1.5;
      g.stroke();
      // During Rank 5 Croquet arches step, highlight standing card hoop cue
      if (croquetArches) {
        g.beginPath();
        g.arc(-7, 0, 12, Math.PI * 0.5, Math.PI * 1.5);
        g.strokeStyle = pal.accent;
        g.lineWidth = 2.4;
        g.stroke();
      }
    }
    g.restore();
  }

  // Illustrated Card-Guard figure standing in open garden meadow beside the rose bank (clear of pads, roses & ramp)
  if (anyGuardUp) {
    drawSprite(g, tableSprites && tableSprites.cardGuard, 366, 580, 54, SPR_GUARD_OPTS);
  }

  // 7. THE CHESHIRE CAT ON THE TREE BOUGH (fades in/out leaving ONLY the amused floating grin sprite!)
  if (ts.cheshireTimer > 0) {
    // 7a. Cheshire Cat sprite in clear upper-right meadow bough (clear of WR0/WR1/WR2, top lanes & bumpers!)
    const catAlpha = getCheshireCatTreeAlpha(ts, reducedMotion);
    if (catAlpha > 0.02) {
      SPR_OPTS.flipX = false;
      SPR_OPTS.alpha = catAlpha;
      SPR_OPTS.rot = 0;
      SPR_OPTS.shadow = true;
      drawSprite(g, tableSprites && tableSprites.cheshire, 392, 204, 64, SPR_OPTS);
    }

    // 7b. Floating Cheshire Grin sprite (slightly smaller & <= 0.85 opacity so it reads amused, not menacing)
    const alpha = reducedMotion ? 1.0 : ts.cheshireAlpha;
    if (alpha > 0.02) {
      const gx = 254;
      const gy = 232;
      g.globalAlpha = alpha * 0.50;
      g.drawImage(sprites.warm, gx - 30, gy - 22, 60, 44);
      g.globalAlpha = 1;
      SPR_OPTS.flipX = false;
      SPR_OPTS.alpha = alpha * 0.82;
      SPR_OPTS.rot = 0;
      SPR_OPTS.shadow = false;
      drawSprite(g, tableSprites && tableSprites.grin, gx, gy, 24, SPR_OPTS);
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

/**
 * Mini-board "The Hall of Doors" backdrop (drawn through the shared cached stageBgCanvas path!).
 * Aligns mini-alice-hall.webp (756x1344) horizontally on XC = 254 and vertically at y0 = 56, dh = 948
 * so the painted three-legged glass table sits directly under the Golden Key saucer (254, 196) and
 * the painted side doors align cleanly with the left/right wall stand-up targets!
 */
export function drawAliceHallBackdrop(g, def, fromImg, toImg, fadeAlpha = 1) {
  const alpha = Math.max(0, Math.min(1, fadeAlpha));
  g.fillStyle = '#c8c5b2';
  g.fillRect(0, 0, W, H);

  const drawHallCover = (img, a) => {
    if (!img) return;
    const iw = img.naturalWidth || 756;
    const ih = img.naturalHeight || 1344;
    const scale = 948 / ih;
    const dw = iw * scale;
    const dh = ih * scale;
    g.save();
    g.globalAlpha = a;
    g.drawImage(img, XC - dw * 0.5, 56, dw, dh);
    g.restore();
  };

  if (fromImg && alpha < 0.999) {
    drawHallCover(fromImg, 1);
  }
  if (toImg) {
    drawHallCover(toImg, fromImg && alpha < 0.999 ? alpha : 1);
  }

  // Gentle parchment daylight veil so silver steel ball (r=10/14/17), sprites & lamps read crisply
  g.fillStyle = 'rgba(220, 214, 192, 0.12)';
  g.fillRect(0, 0, W, H);
}

/**
 * Pre-rendered static storybook accents for "The Hall of Doors" layered over mini-alice-hall.webp
 * (glass-table bezel, DRINK ME & EAT ME floor medallions, Little Door archway mat, top arch gold trim).
 */
export function drawAliceHallStatic(g, def) {
  const pal = def.palette;
  g.save();

  // Glass-table antique gold halo around the top Golden Key saucer (254, 196)
  g.beginPath();
  g.arc(XC, 196, 36, 0, Math.PI * 2);
  g.fillStyle = 'rgba(245, 240, 224, 0.28)';
  g.fill();
  g.strokeStyle = 'rgba(184, 146, 70, 0.62)';
  g.lineWidth = 2.0;
  g.stroke();

  // Floor medallion bezel for DRINK ME bottle rollover (144, 472)
  g.beginPath();
  g.arc(144, 472, 24, 0, Math.PI * 2);
  g.fillStyle = 'rgba(243, 236, 216, 0.76)';
  g.fill();
  g.strokeStyle = '#3f6a46';
  g.lineWidth = 2.4;
  g.stroke();

  // Floor medallion bezel for EAT ME cake rollover (364, 472)
  g.beginPath();
  g.arc(364, 472, 24, 0, Math.PI * 2);
  g.fillStyle = 'rgba(248, 236, 224, 0.78)';
  g.fill();
  g.strokeStyle = pal.roseRed;
  g.lineWidth = 2.4;
  g.stroke();

  // Little Door floor threshold mat at lower-centre (254, 618)
  g.beginPath();
  g.arc(XC, 618, 28, 0, Math.PI * 2);
  g.fillStyle = 'rgba(63, 95, 62, 0.28)';
  g.fill();
  g.strokeStyle = pal.accent;
  g.lineWidth = 2.0;
  g.stroke();

  // Fine antique-gold hall roof trim curving inside the upper arch
  g.beginPath();
  g.arc(XC, 320, 214, Math.PI * 1.08, Math.PI * 1.92);
  g.strokeStyle = 'rgba(184, 146, 70, 0.36)';
  g.lineWidth = 2.8;
  g.stroke();

  g.restore();
}

/**
 * Victorian brass-and-glass hall-lantern pop bumper for "The Hall of Doors" (zero gradients, zero shadowBlur).
 */
export function drawAliceHallBumperBody(g, pal, baseCol, index, cx, cy, rr, fl) {
  g.beginPath();
  g.arc(cx, cy, rr, 0, Math.PI * 2);
  g.fillStyle = fl > 0.2 ? pal.warmGlow : '#f5ecd4';
  g.fill();
  g.strokeStyle = pal.ink;
  g.lineWidth = 2.0;
  g.stroke();

  g.beginPath();
  g.arc(cx, cy, rr * 0.72, 0, Math.PI * 2);
  g.fillStyle = fl > 0.22 ? '#fff8df' : '#d2a64c';
  g.fill();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.2;
  g.stroke();

  g.beginPath();
  g.arc(cx, cy, rr * 0.34, 0, Math.PI * 2);
  g.fillStyle = fl > 0.15 ? '#ffffff' : '#fff4d4';
  g.fill();
  g.strokeStyle = pal.ink;
  g.lineWidth = 1.0;
  g.stroke();
}

/**
 * Dynamic per-frame renderer for "The Hall of Doors" mini-board (zero per-frame allocations, zero gradients, zero shadowBlur).
 */
export function drawAliceHallDynamic(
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
  const b0 = game.world.balls && game.world.balls[0];
  const ballShrunk = !!(b0 && (b0.r || R_NORMAL) <= R_SHRUNK + 1.5);

  // 1. Four central Hall objective lamps: [Key | Doors | Bottle & Cake | Little Door] (3 of 4 completes!)
  for (let i = 0; i < HALL_LAMPS.length; i++) {
    const lm = HALL_LAMPS[i];
    const done = !!st[lm.field];
    if (done) {
      g.globalAlpha = 0.76;
      g.drawImage(sprites.warm, lm.x - 22, lm.y - 22, 44, 44);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(lm.x, lm.y, 13.5, 0, Math.PI * 2);
    g.fillStyle = done ? pal.warmGlow : 'rgba(36, 41, 35, 0.76)';
    g.fill();
    g.strokeStyle = done ? pal.accent : 'rgba(243, 232, 198, 0.60)';
    g.lineWidth = 2.0;
    g.stroke();

    g.fillStyle = done ? '#242923' : '#f4ecd6';
    g.font = '800 12px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(lm.sym, lm.x, lm.y + 0.5);
  }

  // 2. Compact pocket-watch countdown dial on the checkered hall floor (y = 386)
  {
    const frac = Math.max(0, Math.min(1, (mini.timeLeft || 0) / Math.max(1, mini.duration || HALL_DURATION_S)));
    const sec = Math.max(1, Math.ceil(mini.timeLeft || 0));
    const low = (mini.timeLeft || 0) <= 5;
    g.beginPath();
    g.arc(XC, 386, 29, 0, Math.PI * 2);
    g.fillStyle = 'rgba(36, 46, 34, 0.84)';
    g.fill();
    g.strokeStyle = 'rgba(200, 155, 68, 0.56)';
    g.lineWidth = 4.0;
    g.stroke();

    g.beginPath();
    g.arc(XC, 386, 29, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
    g.strokeStyle = low ? '#df5858' : '#f6d88c';
    g.lineWidth = 4.0;
    g.lineCap = 'round';
    g.stroke();

    g.fillStyle = low ? '#ffd0cc' : '#fff8e4';
    g.font = '800 16px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`${sec}s`, XC, 387);
  }

  // 3. Alice portrait & hurrying White Rabbit sprite along the hall margins (clear of shots & targets)
  if (charImages) {
    drawOvalPortrait(g, 'alice', 96, 614, 16, 20, charImages, HALL_PORTRAIT_STYLE);
  }
  {
    const bob = reducedMotion ? 0 : Math.sin(time * 4.2) * 3.0;
    SPR_OPTS.flipX = true;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = true;
    drawSprite(
      g,
      tableSprites && (reducedMotion ? tableSprites.rabbitWatch : tableSprites.rabbitHop),
      400,
      246 + bob,
      54,
      SPR_OPTS,
    );
  }

  // 4. Tiny Golden Key saucer on the three-legged glass table at top centre (254, 196)
  const keyScoop = geo.scoops && geo.scoops[0];
  if (keyScoop) {
    if (!st.keyDone) {
      g.globalAlpha = pulse * 0.86;
      g.drawImage(sprites.warm, keyScoop.x - 40, keyScoop.y - 40, 80, 80);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(keyScoop.x, keyScoop.y, keyScoop.r + 3.5, 0, Math.PI * 2);
    g.fillStyle = 'rgba(244, 248, 246, 0.45)';
    g.fill();
    g.strokeStyle = st.keyDone ? pal.warmGlow : pal.accent;
    g.lineWidth = 2.4;
    g.stroke();

    g.beginPath();
    g.arc(keyScoop.x, keyScoop.y, keyScoop.r, 0, Math.PI * 2);
    g.fillStyle = 'rgba(32, 46, 34, 0.72)';
    g.fill();
    g.strokeStyle = st.keyDone ? pal.warmGlow : '#fff5d4';
    g.lineWidth = 1.8;
    g.stroke();

    SPR_OPTS.flipX = false;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = reducedMotion ? 0 : Math.sin(time * 2.2) * 0.08;
    SPR_OPTS.shadow = true;
    const drewKey = drawSprite(g, tableSprites && tableSprites.key, keyScoop.x, keyScoop.y, 44, SPR_OPTS);
    if (!drewKey) {
      g.strokeStyle = pal.accent;
      g.lineWidth = 2.2;
      g.beginPath();
      g.arc(keyScoop.x, keyScoop.y, 10, 0, Math.PI * 2);
      g.stroke();
    }
  }

  // 5. DRINK ME bottle rollover (144, 472) & EAT ME cake rollover (364, 472)
  if (!st.drinkHit || st.sizeMode === 'shrunk') {
    g.globalAlpha = st.sizeMode === 'shrunk' ? 0.82 : pulse * 0.62;
    g.drawImage(sprites.warm, 144 - 28, 472 - 28, 56, 56);
    g.globalAlpha = 1;
  }
  drawSprite(g, tableSprites && tableSprites.bottle, 144, 472, 40, SPR_NO_SHADOW);
  if (st.drinkHit) {
    g.beginPath();
    g.arc(144, 472, 24, 0, Math.PI * 2);
    g.strokeStyle = '#3f6a46';
    g.lineWidth = 3.0;
    g.stroke();
  }

  if (!st.eatHit || st.sizeMode === 'grown') {
    g.globalAlpha = st.sizeMode === 'grown' ? 0.82 : pulse * 0.62;
    g.drawImage(sprites.warm, 364 - 28, 472 - 28, 56, 56);
    g.globalAlpha = 1;
  }
  drawSprite(g, tableSprites && tableSprites.cake, 364, 472, 32, SPR_NO_SHADOW);
  if (st.eatHit) {
    g.beginPath();
    g.arc(364, 472, 24, 0, Math.PI * 2);
    g.strokeStyle = pal.roseRed;
    g.lineWidth = 3.0;
    g.stroke();
  }

  // 6. The Little Door archway rollover at lower-centre (254, 618)
  {
    const doorHot = !st.doorDone || ballShrunk;
    if (doorHot) {
      g.globalAlpha = (ballShrunk ? 0.90 : 0.66) * pulse;
      g.drawImage(sprites.warm, XC - 38, 618 - 38, 76, 76);
      g.globalAlpha = 1;
    }
    SPR_OPTS.flipX = false;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = true;
    const drewDoor = drawSprite(g, tableSprites && tableSprites.door, XC, 618, 56, SPR_OPTS);
    if (!drewDoor) {
      g.beginPath();
      g.arc(XC, 618, 18, 0, Math.PI * 2);
      g.fillStyle = pal.accent;
      g.fill();
      g.strokeStyle = pal.ink;
      g.lineWidth = 1.6;
      g.stroke();
    }
    if (st.doorDone) {
      g.beginPath();
      g.arc(XC, 618, 28, 0, Math.PI * 2);
      g.strokeStyle = pal.warmGlow;
      g.lineWidth = 2.8;
      g.stroke();
    }
  }

  // 7. Four locked Hall doors along the left & right walls (stand-up targets)
  const hitMap = st.doorTargetsHit || {};
  for (let i = 0; i < geo.standTargets.length; i++) {
    const tg = geo.standTargets[i];
    if (tg.bank !== 'hallDoors') continue;
    const hit = !!hitMap[tg.id];
    const fl = (targetFlash && targetFlash[tg.id]) || 0;
    const mx = (tg.a[0] + tg.b[0]) * 0.5;
    const my = (tg.a[1] + tg.b[1]) * 0.5;
    const dx = tg.b[0] - tg.a[0];
    const dy = tg.b[1] - tg.a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const inward = mx < XC ? 1 : -1;

    // Brass keyhole indicator insert beside each side door
    const ix = mx + inward * 20;
    if (hit || fl > 0.05) {
      g.globalAlpha = Math.max(hit ? 0.72 : 0, fl * 0.90);
      g.drawImage(sprites.warm, ix - 16, my - 16, 32, 32);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(ix, my, 6.8, 0, Math.PI * 2);
    g.fillStyle = hit ? pal.warmGlow : 'rgba(36, 41, 35, 0.72)';
    g.fill();
    g.strokeStyle = pal.accent;
    g.lineWidth = 1.4;
    g.stroke();

    // Door-panel stand-up target pad flush against the hall wall
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    roundRect(g, -len * 0.5, -7, len, 14, 3.5);
    g.fillStyle = pal.wood;
    g.fill();
    g.strokeStyle = fl > 0.1 || hit ? '#fff7d4' : pal.accent;
    g.lineWidth = 1.6;
    g.stroke();
    roundRect(g, -len * 0.5 + 2.5, -4.5, len - 5, 9, 2.2);
    g.fillStyle = fl > 0.15 ? '#fff8df' : hit ? '#e8c470' : '#a87d48';
    g.fill();
    g.restore();
  }
}

export { CARD_GUARD_IDS };
