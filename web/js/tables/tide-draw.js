// Table-specific drawing for Table 2: Tide Garden (nl: Getijdentuin), round 11.
// Our own story: Tamar, a wise old green sea turtle, guides Pim, a young seahorse, from the sunny shallows
// through the shifting currents and the kelp to the night of the Spring Tide Bloom. Okto, a shy and clever
// octopus, keeps a pearl grotto and opens it only for those who knock nicely.
// Drawn here: the six watercolour stage backgrounds with a calm per-stage glaze (pre-rendered, so the silver
// ball reads on the pale shallows), Tamar gliding along the top edge, Pim riding the current above Okto's clam,
// the clam knock target with its pips, lit insert and arrow, the "Enter the grotto" cue at the Tide Pool,
// the apron cameo, and Okto's Pearl Grotto second board (pearl clam saucer, anemone bumpers, a shoal of fish
// drop targets, Pim's lost shell). Zero shadowBlur, zero per-frame gradients, zero per-frame allocations
// beyond the shared text calls.

import { W, H, XC } from '../physics.js';
import { drawApronCameo, drawOvalPortrait, drawSprite } from './common.js';
import {
  OKTO_CLAM,
  getGrottoKnocksNeeded,
  GROTTO_DURATION_S,
  GROTTO_ANEMONE_HITS,
  GROTTO_SHELL_ID,
  TIDE_STAGE_BGS,
  getTideBackgroundStage,
} from './tide.js';
// The round-11a current fish look (cached sprites; render.js imports this module too, used at draw time only)
import { createFishSprite, FISH_SPRITE_W, FISH_SPRITE_H } from '../render.js';

// Calm per-stage glaze strength (stage 1 is pale sand, stage 5 is already a night scene)
export const TIDE_STAGE_GLAZE = Object.freeze([0.62, 0.56, 0.44, 0.38, 0.14, 0.12]);
export const TIDE_GROTTO_GLAZE = 0.5;
export const TIDE_FALLBACK_GLAZE = 0.3;

// Story-toy placements on the main board (non-collidable, drawn under the ball, clear of every shot lane)
export const TAMAR_GLIDE = Object.freeze({ cx: 255, y: 116, halfSpan: 100, omega: 0.17, h: 56 });
export const PIM_RIDE = Object.freeze({ x: 356, y: 166, h: 34 });
export const CLAM_PIPS_Y = 222;
export const GROTTO_CUE = Object.freeze({ x: 166, y: 514, w: 104, h: 17 });

// Pre-allocated sprite option objects (mutated in place, zero per-frame allocations)
const SPR_OPTS = { flipX: false, scaleY: 1, alpha: 1, rot: 0, shadow: true };
const GROTTO_LAMPS = Object.freeze([
  Object.freeze({ x: 186, y: 552, field: 'pearlsDone', icon: 'pearl' }),
  Object.freeze({ x: 231, y: 544, field: 'anemonesDone', icon: 'anemone' }),
  Object.freeze({ x: 277, y: 544, field: 'shoalDone', icon: 'fish' }),
  Object.freeze({ x: 322, y: 552, field: 'shellDone', icon: 'shell' }),
]);
const SEC_LABELS = Object.freeze(Array.from({ length: 61 }, (_, i) => `${i}s`));
export const SHOAL_FISH_W = 44;

let shoalFish = null;
/** Lazily build the three cached shoal-fish sprites (the same fish look as the round-11a current fish). */
export function getShoalFishSprites() {
  if (shoalFish) return shoalFish;
  if (typeof document === 'undefined' || !document.createElement) return null;
  shoalFish = {
    normal: createFishSprite('#f2a69c', '#ffe3da'),
    flash: createFishSprite('#fff4ee', '#f2a69c'),
    dropped: createFishSprite('#9fd9c8', '#6ec4b4'),
  };
  return shoalFish;
}
const PORTRAIT_STYLE = Object.freeze({
  plateFill: '#d9ece4',
  outerStroke: '#0c2a2e',
  bezelStroke: '#e8a89d',
  innerStroke: 'rgba(240, 252, 246, 0.6)',
  monoFill: '#16454a',
});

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

// --- Stage backgrounds -------------------------------------------------------------------------------------

let cachedGlazeCanvas = null;

/** Lazily pre-render one soft teal glaze bitmap (darker in the centre where the ball plays). */
export function getTideGlazeCanvas() {
  if (cachedGlazeCanvas) return cachedGlazeCanvas;
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = 112;
  c.height = 200;
  const gg = c.getContext && c.getContext('2d');
  if (!gg) return null;
  const grad = gg.createRadialGradient(56, 96, 6, 56, 100, 118);
  grad.addColorStop(0, 'rgba(6, 38, 48, 1)');
  grad.addColorStop(0.6, 'rgba(6, 38, 48, 0.9)');
  grad.addColorStop(1, 'rgba(5, 28, 36, 0.72)');
  gg.fillStyle = grad;
  gg.fillRect(0, 0, 112, 200);
  cachedGlazeCanvas = c;
  return c;
}

/** Glaze strength for an image: per stage for the 6 stage paintings, a lighter one for the old field fallback. */
export function getTideGlazeFor(img) {
  const src = img && typeof img.src === 'string' ? img.src : '';
  if (src) {
    for (let i = 0; i < TIDE_STAGE_BGS.length; i++) {
      if (src.endsWith(TIDE_STAGE_BGS[i])) return TIDE_STAGE_GLAZE[i];
    }
    if (src.indexOf('mini-tide-grotto') >= 0) return TIDE_GROTTO_GLAZE;
  }
  return TIDE_FALLBACK_GLAZE;
}

function drawCover(g, img, alpha) {
  if (!img || alpha <= 0) return;
  const iw = img.naturalWidth || W;
  const ih = img.naturalHeight || H;
  const scale = Math.max(W / iw, H / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  g.globalAlpha = alpha;
  g.drawImage(img, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
  g.globalAlpha = 1;
}

function drawGlaze(g, strength, alpha) {
  const gc = getTideGlazeCanvas();
  const a = Math.max(0, Math.min(1, strength * alpha));
  if (a <= 0) return;
  g.globalAlpha = a;
  if (gc) {
    g.drawImage(gc, 0, 0, W, H);
  } else {
    g.fillStyle = 'rgb(8, 36, 42)';
    g.fillRect(0, 0, W, H);
  }
  g.globalAlpha = 1;
}

/**
 * Tide Garden stage backdrop with cross-fade (1 shallows, 2 current flats, 3 kelp, 4 rocky swell, 5 moonlit
 * high tide, 6 Spring Tide Bloom). Each painting carries its own calm glaze so the ball stays readable.
 * Baked into the shared offscreen stage canvas when steady; composited live only during a cross-fade.
 */
export function drawTideStageBackdrop(g, def, fromImg, toImg, fadeAlpha = 1) {
  const alpha = Math.max(0, Math.min(1, fadeAlpha));
  g.fillStyle = def.palette.bgMid || '#154249';
  g.fillRect(0, 0, W, H);
  const fading = !!fromImg && alpha < 0.999;
  if (fading) {
    drawCover(g, fromImg, 1);
    drawGlaze(g, getTideGlazeFor(fromImg), 1);
  }
  if (toImg) {
    const a = fading ? alpha : 1;
    drawCover(g, toImg, a);
    drawGlaze(g, getTideGlazeFor(toImg), a);
  } else if (!fading) {
    drawGlaze(g, 0.4, 1);
  }
}

/** Okto's Pearl Grotto backdrop (mini-tide-grotto.webp) with the same glaze approach. */
export function drawTideGrottoBackdrop(g, def, fromImg, toImg, fadeAlpha = 1) {
  drawTideStageBackdrop(g, def, fromImg, toImg, fadeAlpha);
}

/** Static accents on the grotto board (pre-rendered once into the static layer). */
export function drawTideGrottoStatic(g) {
  g.save();
  // Soft sand floor ring under the timer and task lamps
  g.beginPath();
  g.ellipse(XC, 508, 104, 70, 0, 0, Math.PI * 2);
  g.fillStyle = 'rgba(8, 34, 40, 0.42)';
  g.fill();
  g.strokeStyle = 'rgba(158, 224, 204, 0.28)';
  g.lineWidth = 1.6;
  g.stroke();
  // Rock shelf under the two anemone bumpers
  roundRect(g, 356, 368, 68, 156, 22);
  g.fillStyle = 'rgba(30, 58, 60, 0.5)';
  g.fill();
  g.strokeStyle = 'rgba(184, 236, 221, 0.32)';
  g.lineWidth = 1.6;
  g.stroke();
  // Shoal current lines along the left rock wall
  g.strokeStyle = 'rgba(184, 236, 221, 0.22)';
  g.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    const y = 360 + i * 40;
    g.beginPath();
    g.moveTo(52, y);
    g.bezierCurveTo(70, y - 6, 88, y + 6, 104, y);
    g.stroke();
  }
  // Grotto mouth trim along the arch
  g.beginPath();
  g.arc(XC, 320, 214, Math.PI * 1.08, Math.PI * 1.92);
  g.strokeStyle = 'rgba(242, 166, 156, 0.32)';
  g.lineWidth = 3;
  g.stroke();
  g.restore();
}

/** Sleepy sea-anemone pop bumper for the grotto: a soft fringe of curling tentacles round a plump body (cached). */
export function drawTideGrottoBumperBody(g, pal, baseCol, index, cx, cy, rr, fl) {
  const awake = fl > 0.2;
  g.save();
  g.lineCap = 'round';
  // Outer fringe: 18 soft tentacles, alternating long/short, each curling a little
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + index * 0.17;
    const long = i % 2 === 0;
    const r0 = rr * 0.55;
    const r1 = rr * (long ? 1.12 : 0.94);
    const bend = (long ? 0.32 : -0.26) + (awake ? 0.1 : 0);
    const x0 = cx + Math.cos(a) * r0;
    const y0 = cy + Math.sin(a) * r0;
    const x1 = cx + Math.cos(a + bend) * r1;
    const y1 = cy + Math.sin(a + bend) * r1;
    const qx = cx + Math.cos(a + bend * 0.2) * rr * 0.95;
    const qy = cy + Math.sin(a + bend * 0.2) * rr * 0.95;
    g.beginPath();
    g.moveTo(x0, y0);
    g.quadraticCurveTo(qx, qy, x1, y1);
    g.strokeStyle = awake ? '#ffd2c8' : long ? '#d98378' : '#c76f66';
    g.lineWidth = long ? 3.4 : 2.8;
    g.stroke();
    g.beginPath();
    g.arc(x1, y1, long ? 1.9 : 1.5, 0, Math.PI * 2);
    g.fillStyle = awake ? '#fff4ee' : '#f2b4aa';
    g.fill();
  }
  // Plump body with a soft inner ring and the oral disc
  g.beginPath();
  g.arc(cx, cy, rr * 0.6, 0, Math.PI * 2);
  g.fillStyle = awake ? '#ffc9bd' : '#b9625a';
  g.fill();
  g.beginPath();
  g.arc(cx, cy, rr * 0.42, 0, Math.PI * 2);
  g.strokeStyle = awake ? '#fff4ee' : 'rgba(255, 214, 204, 0.55)';
  g.lineWidth = 1.4;
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, rr * 0.2, 0, Math.PI * 2);
  g.fillStyle = awake ? '#e8847c' : '#6e2f2c';
  g.fill();
  g.restore();
}

// --- Shared little drawings --------------------------------------------------------------------------------

/** A clear spiral sea shell (whelk) centred at (x, y), scale s: shell body, spiral whorl and aperture lip. */
export function drawSpiralShell(g, x, y, s, lit) {
  g.save();
  g.translate(x, y);
  g.beginPath();
  g.moveTo(-11 * s, 7 * s);
  g.quadraticCurveTo(-13 * s, -8 * s, 1 * s, -11 * s);
  g.quadraticCurveTo(13 * s, -8 * s, 11 * s, 3 * s);
  g.quadraticCurveTo(2 * s, 11 * s, -11 * s, 7 * s);
  g.closePath();
  g.fillStyle = lit ? '#ffe6cc' : '#f0c39c';
  g.fill();
  g.strokeStyle = '#7d4a30';
  g.lineWidth = 1.3;
  g.stroke();
  // Spiral whorl
  g.beginPath();
  for (let k = 0; k <= 26; k++) {
    const a = k * 0.48;
    const r = 7.5 * s * (1 - k / 30);
    const px = 1 * s + Math.cos(a) * r;
    const py = -1 * s + Math.sin(a) * r;
    if (k === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.strokeStyle = '#9a5c3a';
  g.lineWidth = 1.2;
  g.stroke();
  // Aperture lip
  g.beginPath();
  g.ellipse(-8 * s, 5 * s, 3.2 * s, 2.2 * s, -0.5, 0, Math.PI * 2);
  g.fillStyle = '#f7a9a0';
  g.fill();
  g.restore();
}

/** Small drawn task icon for the grotto lamps (pearl, anemone, fish, shell). */
function drawTaskIcon(g, icon, x, y, done) {
  if (icon === 'pearl') {
    g.beginPath();
    g.arc(x, y, 5.2, 0, Math.PI * 2);
    g.fillStyle = done ? '#ffffff' : '#e9e4d6';
    g.fill();
    g.beginPath();
    g.arc(x - 1.6, y - 1.8, 1.5, 0, Math.PI * 2);
    g.fillStyle = '#b9d6d0';
    g.fill();
  } else if (icon === 'anemone') {
    g.lineCap = 'round';
    g.strokeStyle = done ? '#7a2f2a' : '#f2a69c';
    g.lineWidth = 1.6;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3);
      g.lineTo(x + Math.cos(a + 0.25) * 7.5, y + Math.sin(a + 0.25) * 7.5);
      g.stroke();
    }
    g.beginPath();
    g.arc(x, y, 3, 0, Math.PI * 2);
    g.fillStyle = done ? '#7a2f2a' : '#f2a69c';
    g.fill();
  } else if (icon === 'fish') {
    const fish = getShoalFishSprites();
    if (fish) g.drawImage(done ? fish.flash : fish.normal, x - 10, y - 5.6, 20, 11.25);
  } else {
    drawSpiralShell(g, x, y, 0.55, done);
  }
}

/** Vector giant clam (fallback while the clam sprite loads): two ribbed shells and a soft pearl. */
function drawVectorClam(g, x, y, s, lit) {
  g.save();
  g.translate(x, y);
  // Lower shell
  g.beginPath();
  g.ellipse(0, 4 * s, 19 * s, 11 * s, 0, 0, Math.PI);
  g.fillStyle = lit ? '#f4c3b8' : '#c9877e';
  g.fill();
  // Upper shell (open)
  g.beginPath();
  g.ellipse(0, 1 * s, 19 * s, 12 * s, 0, Math.PI, Math.PI * 2);
  g.fillStyle = lit ? '#f7d3ca' : '#d99a90';
  g.fill();
  g.strokeStyle = '#6e3a36';
  g.lineWidth = 1.4;
  g.stroke();
  g.strokeStyle = 'rgba(110, 58, 54, 0.6)';
  g.lineWidth = 1;
  for (let i = -2; i <= 2; i++) {
    g.beginPath();
    g.moveTo(0, 1 * s);
    g.lineTo(i * 7 * s, -10 * s);
    g.stroke();
  }
  // Pearl
  g.beginPath();
  g.arc(0, 4 * s, 4.2 * s, 0, Math.PI * 2);
  g.fillStyle = '#fbf7ee';
  g.fill();
  g.restore();
}

// --- Main board --------------------------------------------------------------------------------------------

/** Tamar's pose while gliding slowly along the top edge (pure; fixed under reduced motion). */
export function getTamarPose(time, reducedMotion) {
  if (reducedMotion) return { x: TAMAR_GLIDE.cx - 40, y: TAMAR_GLIDE.y, rot: Math.PI * 0.5 };
  const ph = time * TAMAR_GLIDE.omega;
  const x = TAMAR_GLIDE.cx + TAMAR_GLIDE.halfSpan * Math.sin(ph);
  const vx = Math.cos(ph);
  const turn = Math.max(-1, Math.min(1, vx * 3));
  return { x, y: TAMAR_GLIDE.y + Math.sin(time * 0.9) * 2.2, rot: turn * Math.PI * 0.5 };
}

/** Draw all Tide Garden round-11 story features on the main board (called from render's tide branch). */
export function drawTideDynamic(
  g,
  game,
  dt,
  time,
  reducedMotion,
  sprites,
  targetFlash,
  tableSprites,
  visState,
  lang,
  translateFn,
  charImages = null,
) {
  const ts = game.tableState;
  if (!ts) return;
  const pal = game.tableDef.palette;
  const ms = game.missions;
  const pulse = reducedMotion ? 0.78 : 0.52 + 0.4 * Math.sin(time * 5.0);

  // 1. Tamar glides slowly along the top edge (above the top lanes, under the launch arc)
  {
    let tx;
    let ty;
    let rot;
    if (reducedMotion) {
      tx = TAMAR_GLIDE.cx - 40;
      ty = TAMAR_GLIDE.y;
      rot = Math.PI * 0.5;
    } else {
      const ph = time * TAMAR_GLIDE.omega;
      tx = TAMAR_GLIDE.cx + TAMAR_GLIDE.halfSpan * Math.sin(ph);
      ty = TAMAR_GLIDE.y + Math.sin(time * 0.9) * 2.2;
      rot = Math.max(-1, Math.min(1, Math.cos(ph) * 3)) * Math.PI * 0.5;
    }
    SPR_OPTS.flipX = false;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = 0.95;
    SPR_OPTS.rot = rot;
    SPR_OPTS.shadow = 0.5;
    drawSprite(g, tableSprites && tableSprites.turtle, tx, ty, TAMAR_GLIDE.h, SPR_OPTS);
  }

  // 2. Okto's giant clam: lit insert ring + arrow while knocking, warm glow once the grotto is lit
  const cx = OKTO_CLAM.x;
  const cy = OKTO_CLAM.y;
  const fl = Math.max(ts.clamFlash || 0, (targetFlash && targetFlash[OKTO_CLAM.id]) || 0);
  const needed = getGrottoKnocksNeeded(ts);
  const cooling = (ts.grottoCool || 0) > 0;
  if (ts.grottoLit) {
    g.globalAlpha = 0.55 + pulse * 0.35;
    g.drawImage(sprites.warm, cx - 38, cy - 38, 76, 76);
    g.globalAlpha = 1;
  } else if (!cooling) {
    g.globalAlpha = 0.3 + pulse * 0.4;
    g.drawImage(sprites.sea, cx - 32, cy - 32, 64, 64);
    g.globalAlpha = 1;
  }
  if (fl > 0.05) {
    g.globalAlpha = Math.min(1, fl * 1.6);
    g.drawImage(sprites.tide, cx - 34, cy - 34, 68, 68);
    g.globalAlpha = 1;
  }
  g.beginPath();
  g.arc(cx, cy, OKTO_CLAM.r + 5 + (reducedMotion ? 0 : Math.sin(time * 4.2) * 1.4), 0, Math.PI * 2);
  g.strokeStyle = ts.grottoLit ? pal.warmGlow : pal.accent;
  g.lineWidth = 2.2;
  g.stroke();
  SPR_OPTS.flipX = false;
  SPR_OPTS.scaleY = 1;
  SPR_OPTS.alpha = 1;
  SPR_OPTS.rot = 0;
  SPR_OPTS.shadow = 0.6;
  if (!drawSprite(g, tableSprites && tableSprites.clam, cx, cy - 2, 32, SPR_OPTS)) {
    drawVectorClam(g, cx, cy, 0.85, ts.grottoLit || fl > 0.1);
  }

  // Knock pips under the clam (4 knocks light the grotto, two more per later visit, max 8) and an upward arrow toward it
  for (let i = 0; i < needed; i++) {
    const px = cx - (needed - 1) * 7 + i * 14;
    const lit = ts.grottoLit || i < (ts.clamKnocks || 0);
    if (lit) {
      g.globalAlpha = 0.7;
      g.drawImage(sprites.tide, px - 11, CLAM_PIPS_Y - 11, 22, 22);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(px, CLAM_PIPS_Y, 4.4, 0, Math.PI * 2);
    g.fillStyle = lit ? pal.warmGlow : 'rgba(8, 30, 34, 0.85)';
    g.fill();
    g.strokeStyle = lit ? '#fff4ee' : pal.accent;
    g.lineWidth = 1.4;
    g.stroke();
  }
  if (!ts.grottoLit && !cooling) {
    g.globalAlpha = 0.45 + pulse * 0.45;
    g.fillStyle = pal.accent;
    for (let k = 0; k < 2; k++) {
      const ay = CLAM_PIPS_Y + 26 - k * 10;
      g.beginPath();
      g.moveTo(cx, ay - 7);
      g.lineTo(cx + 8, ay + 2);
      g.lineTo(cx, ay - 2);
      g.lineTo(cx - 8, ay + 2);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;
  }

  // 3. Pim rides the current just above the clam (faces the way the current flows)
  {
    const dir = ts.currentDir > 0 ? 1 : -1;
    const sway = reducedMotion ? 0 : Math.sin(time * 1.3) * 4;
    const bob = reducedMotion ? 0 : Math.sin(time * 2.1) * 3;
    SPR_OPTS.flipX = dir < 0;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = 0.45;
    const px = PIM_RIDE.x + dir * 6 + sway;
    const py = PIM_RIDE.y + bob;
    if (!drawSprite(g, tableSprites && tableSprites.seahorse, px, py, PIM_RIDE.h, SPR_OPTS) && charImages) {
      drawOvalPortrait(g, 'pim', px, py, 11, 14, charImages, PORTRAIT_STYLE);
    }
    SPR_OPTS.flipX = false;
  }

  // 4. Okto peeks out beside the clam once the grotto is lit, and the Tide Pool shows "Enter the grotto"
  if (ts.grottoLit) {
    SPR_OPTS.flipX = false;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = reducedMotion ? 0 : Math.sin(time * 1.6) * 0.08;
    SPR_OPTS.shadow = 0.5;
    if (!drawSprite(g, tableSprites && tableSprites.octopus, cx - 34, cy + 6, 30, SPR_OPTS) && charImages) {
      drawOvalPortrait(g, 'okto', cx - 34, cy + 6, 10, 13, charImages, PORTRAIT_STYLE);
    }
    SPR_OPTS.rot = 0;

    const pool = game.world.geo.scoops && game.world.geo.scoops[0];
    if (pool) {
      g.globalAlpha = 0.5 + pulse * 0.4;
      g.drawImage(sprites.warm, pool.x - 40, pool.y - 40, 80, 80);
      g.globalAlpha = 1;
      g.beginPath();
      g.arc(pool.x, pool.y, pool.r + 7 + (reducedMotion ? 0 : Math.sin(time * 5.6) * 2.2), 0, Math.PI * 2);
      g.strokeStyle = pal.warmGlow;
      g.lineWidth = 2.6;
      g.stroke();
    }
    const cue = GROTTO_CUE;
    roundRect(g, cue.x - cue.w * 0.5, cue.y - cue.h * 0.5, cue.w, cue.h, 8);
    g.fillStyle = '#0b2a2f';
    g.fill();
    g.strokeStyle = pal.warmGlow;
    g.lineWidth = 1.8;
    g.stroke();
    g.fillStyle = '#fff4ee';
    g.font = '800 9px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(translateFn ? translateFn(lang, 'hud.enterGrotto') : 'ENTER THE GROTTO', cue.x, cue.y + 0.5, cue.w - 8);
    // Arrow from the cue up toward the pool
    g.globalAlpha = 0.5 + pulse * 0.45;
    g.fillStyle = pal.warmGlow;
    g.beginPath();
    g.moveTo(cue.x - 8, cue.y - cue.h * 0.5 - 14);
    g.lineTo(cue.x, cue.y - cue.h * 0.5 - 4);
    g.lineTo(cue.x - 4, cue.y - cue.h * 0.5 - 4);
    g.lineTo(cue.x - 13, cue.y - cue.h * 0.5 - 11);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
  }

  // 5. Finale: the bloom (soft warm glows breathing along the garden, calm; no flashing)
  if (ms && ms.phase === 'finale' && getTideBackgroundStage(ms) === 5) {
    const breathe = reducedMotion ? 0.24 : 0.2 + 0.1 * Math.sin(time * 1.6);
    g.globalAlpha = breathe;
    g.drawImage(sprites.tide, 30, 380, 110, 110);
    g.drawImage(sprites.tide, 380, 520, 100, 100);
    g.globalAlpha = 1;
  }
}

/** Tide Garden apron cameo (shared renderer; sea-glass ribbon with coral trim). */
export function drawTideCameo(g, game, lang, reducedMotion, charImages, translateFn) {
  const pal = game && game.tableDef ? game.tableDef.palette : {};
  drawApronCameo(g, game, lang, reducedMotion, charImages, translateFn, {
    ribbonFill: '#eef8f3',
    ribbonBorder: '#0c2a2e',
    ribbonTrim: pal.railGlow || '#f2a69c',
    textFill: '#0d2629',
    plateFill: PORTRAIT_STYLE.plateFill,
    outerStroke: PORTRAIT_STYLE.outerStroke,
    bezelStroke: PORTRAIT_STYLE.bezelStroke,
    innerStroke: PORTRAIT_STYLE.innerStroke,
    monoFill: PORTRAIT_STYLE.monoFill,
  });
}

// --- Okto's Pearl Grotto (second board) --------------------------------------------------------------------

/** Dynamic per-frame renderer for Okto's Pearl Grotto (zero per-frame gradients, zero shadowBlur). */
export function drawTideGrottoDynamic(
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
  const pulse = reducedMotion ? 0.78 : 0.52 + 0.4 * Math.sin(time * 5.0);

  // 1. Four task lamps: [Pearls | Anemones | Shoal | Shell] (any 3 of 4 completes)
  for (let i = 0; i < GROTTO_LAMPS.length; i++) {
    const lm = GROTTO_LAMPS[i];
    const done = !!st[lm.field];
    if (done) {
      g.globalAlpha = 0.74;
      g.drawImage(sprites.tide, lm.x - 22, lm.y - 22, 44, 44);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(lm.x, lm.y, 13.5, 0, Math.PI * 2);
    g.fillStyle = done ? pal.warmGlow : 'rgba(8, 30, 34, 0.84)';
    g.fill();
    g.strokeStyle = done ? '#fff4ee' : pal.accent;
    g.lineWidth = 2;
    g.stroke();
    drawTaskIcon(g, lm.icon, lm.x, lm.y, done);
  }

  // 2. Tide-clock countdown ring in the sand (y = 466)
  {
    const frac = Math.max(0, Math.min(1, (mini.timeLeft || 0) / Math.max(1, mini.duration || GROTTO_DURATION_S)));
    const sec = Math.max(1, Math.ceil(mini.timeLeft || 0));
    const low = (mini.timeLeft || 0) <= 5;
    g.beginPath();
    g.arc(XC, 466, 30, 0, Math.PI * 2);
    g.fillStyle = 'rgba(8, 30, 34, 0.86)';
    g.fill();
    g.strokeStyle = 'rgba(158, 224, 204, 0.4)';
    g.lineWidth = 4.2;
    g.stroke();
    g.beginPath();
    g.arc(XC, 466, 30, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
    g.strokeStyle = low ? '#ff8a7a' : pal.accent;
    g.lineWidth = 4.2;
    g.lineCap = 'round';
    g.stroke();
    g.fillStyle = low ? '#ffc2b8' : '#eefaf5';
    g.font = '800 16px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(SEC_LABELS[Math.min(60, sec)], XC, 467);
  }

  // 3. The pearl clam saucer at the top centre, with the clam shell above the opening and Okto beside it
  const sc = geo.scoops && geo.scoops[0];
  if (sc) {
    if (!st.pearlsDone || st.pearlGlow > 0) {
      g.globalAlpha = Math.max(st.pearlsDone ? 0 : pulse * 0.8, st.pearlGlow || 0);
      g.drawImage(sprites.warm, sc.x - 42, sc.y - 42, 84, 84);
      g.globalAlpha = 1;
    }
    SPR_OPTS.flipX = false;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = 0.6;
    if (!drawSprite(g, tableSprites && tableSprites.clam, sc.x, sc.y - 44, 42, SPR_OPTS)) {
      drawVectorClam(g, sc.x, sc.y - 42, 1.15, st.pearlsDone);
    }
    g.beginPath();
    g.arc(sc.x, sc.y, sc.r + 4, 0, Math.PI * 2);
    g.fillStyle = '#1d4a4f';
    g.fill();
    g.strokeStyle = st.pearlsDone ? pal.warmGlow : '#f3ede0';
    g.lineWidth = 2.4;
    g.stroke();
    g.beginPath();
    g.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
    g.fillStyle = '#0a2226';
    g.fill();
    // A ring of pearls around the opening (collected pearls glow)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + (reducedMotion ? 0 : time * 0.4);
      const px = sc.x + Math.cos(a) * (sc.r + 4);
      const py = sc.y + Math.sin(a) * (sc.r + 4);
      g.beginPath();
      g.arc(px, py, 2.8, 0, Math.PI * 2);
      g.fillStyle = st.pearlsDone || i < (st.pearlHolds || 0) * 4 ? '#fffaf0' : 'rgba(250, 246, 236, 0.5)';
      g.fill();
    }
    // Okto keeps an eye on the pearls from the left of the clam
    SPR_OPTS.rot = reducedMotion ? 0 : Math.sin(time * 1.4) * 0.07;
    SPR_OPTS.shadow = 0.5;
    if (!drawSprite(g, tableSprites && tableSprites.octopus, sc.x - 70, sc.y - 52, 44, SPR_OPTS) && charImages) {
      drawOvalPortrait(g, 'okto', sc.x - 70, sc.y - 52, 15, 19, charImages, PORTRAIT_STYLE);
    }
    SPR_OPTS.rot = 0;
  }

  // 4. Anemone progress pips beside the right rock shelf (3 hits wake them)
  {
    const hits = st.anemoneHits || 0;
    for (let i = 0; i < GROTTO_ANEMONE_HITS; i++) {
      const px = 376 + i * 14;
      const py = 532;
      const lit = st.anemonesDone || i < hits;
      if (lit) {
        g.globalAlpha = 0.65;
        g.drawImage(sprites.tide, px - 12, py - 12, 24, 24);
        g.globalAlpha = 1;
      }
      g.beginPath();
      g.arc(px, py, 4, 0, Math.PI * 2);
      g.fillStyle = lit ? pal.warmGlow : 'rgba(8, 30, 34, 0.82)';
      g.fill();
      g.strokeStyle = lit ? '#fff4ee' : pal.accent;
      g.lineWidth = 1.4;
      g.stroke();
    }
  }

  // 5. Pim's lost shell on the angled stand-up target, Pim waiting nearby
  let shellTg = null;
  for (let i = 0; i < geo.standTargets.length; i++) {
    if (geo.standTargets[i].id === GROTTO_SHELL_ID) {
      shellTg = geo.standTargets[i];
      break;
    }
  }
  if (shellTg) {
    const mx = (shellTg.a[0] + shellTg.b[0]) * 0.5;
    const my = (shellTg.a[1] + shellTg.b[1]) * 0.5;
    const dx = shellTg.b[0] - shellTg.a[0];
    const dy = shellTg.b[1] - shellTg.a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const tfl = (targetFlash && targetFlash[shellTg.id]) || 0;
    if (!st.shellDone || tfl > 0.05) {
      g.globalAlpha = Math.max(!st.shellDone ? pulse * 0.75 : 0.25, tfl * 0.92);
      g.drawImage(sprites.warm, mx - 32, my - 32, 64, 64);
      g.globalAlpha = 1;
    }
    // The target itself: a slim rock ledge (the hit line), with Pim's spiral shell resting on it
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    roundRect(g, -len * 0.5, -3.5, len, 7, 3.5);
    g.fillStyle = '#2b5a5c';
    g.fill();
    g.strokeStyle = tfl > 0.1 || st.shellDone ? '#fff4ee' : pal.accent;
    g.lineWidth = 1.6;
    g.stroke();
    g.restore();
    drawSpiralShell(g, mx, my - 8, 1.15, st.shellDone || tfl > 0.1);

    SPR_OPTS.flipX = false;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = 0.45;
    const bob = reducedMotion ? 0 : Math.sin(time * (st.shellDone ? 4.2 : 2.0)) * (st.shellDone ? 3 : 2);
    if (!drawSprite(g, tableSprites && tableSprites.seahorse, 146, 268 + bob, 34, SPR_OPTS) && charImages) {
      drawOvalPortrait(g, 'pim', 146, 268, 13, 16, charImages, PORTRAIT_STYLE);
    }
  }

  // 6. Guide the shoal: 3 fish drop targets swimming up along the left rock wall
  for (let i = 0; i < geo.dropTargets.length; i++) {
    const dtg = geo.dropTargets[i];
    if (dtg.bank !== 'grottoShoal') continue;
    const dropped = !!(game.world.dropTargets && game.world.dropTargets[dtg.id]);
    const tfl = (targetFlash && targetFlash[dtg.id]) || 0;
    const mx = (dtg.a[0] + dtg.b[0]) * 0.5;
    const my = (dtg.a[1] + dtg.b[1]) * 0.5;
    if (tfl > 0.05) {
      g.globalAlpha = tfl * 0.85;
      g.drawImage(sprites.tide, mx - 22, my - 22, 44, 44);
      g.globalAlpha = 1;
    }
    // Horizontal fish swimming into the board, nose away from the rock wall (the round-11a fish look)
    const fish = getShoalFishSprites();
    const fw = dropped ? SHOAL_FISH_W * 0.8 : SHOAL_FISH_W;
    const fh = fw * (FISH_SPRITE_H / FISH_SPRITE_W);
    if (fish) {
      g.globalAlpha = dropped ? 0.3 : 1;
      g.drawImage(dropped ? fish.dropped : tfl > 0.15 ? fish.flash : fish.normal, mx + 1, my - fh * 0.5, fw, fh);
      g.globalAlpha = 1;
    }
  }
}
