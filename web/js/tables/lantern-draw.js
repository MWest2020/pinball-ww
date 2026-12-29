// Table-specific drawing for Table 1: Lantern Festival (nl: Lantaarnfeest), round 11.
// River-town night: six watercolour river stages (reeds, old bridge, willows, lock, harbour, parade),
// the top-side lantern line with hung paper lanterns, Bram's ferry drifting along the top, the grey heron
// in the reeds by the river targets, Lina holding up a lantern beside the Lantern Saucer, and the second
// board "Lina's Workshop". Zero per-frame gradients or shadowBlur: the stage glaze is pre-rendered once.

import { W, H, XC } from '../physics.js';
import { drawApronCameo, drawOvalPortrait, drawSprite } from './common.js';
import {
  getLineLanternsNeeded,
  WORKSHOP_DURATION_S,
  WORKSHOP_HANG_HITS,
  WORKSHOP_CANDLE_ID,
} from './lantern.js';

// Pre-allocated sprite options (zero per-frame allocations)
const SPR = { flipX: false, scaleY: 1, alpha: 1, rot: 0, shadow: true };

// On-board story sprite spots (table units). Each spot is checked in tests to stay clear of every target,
// saucer, bumper, ramp entrance and top lane.
export const LANTERN_SPRITE_SPOTS = Object.freeze({
  // The grey heron stands in the reeds just below the river targets (L1/L2 at x 32..40, y 392..486)
  heron: Object.freeze({ x: 86, y: 530, h: 66 }),
  // Lina holds up a lantern just above-left of the Lantern Saucer, below the Bridge Ramp crest rails
  lina: Object.freeze({ x: 364, y: 405, h: 50 }),
  // Bram's ferry drifts along the very top of the river, above the lantern line
  ferry: Object.freeze({ y: 60, h: 32, xMin: 218, xMax: 292 }),
});

// The lantern line: rope hooks above the three backboard lanterns (LANTERN_TABLE.lanterns)
const LINE_ROPE = Object.freeze({ x0: 140, y0: 86, x1: 368, y1: 86 });
const PAPER_H = 38;

const WORKSHOP_LAMPS = Object.freeze([
  Object.freeze({ x: 186, y: 560, field: 'foldDone', sym: '◇' }),
  Object.freeze({ x: 231, y: 552, field: 'paintDone', sym: '●' }),
  Object.freeze({ x: 277, y: 552, field: 'candleDone', sym: '★' }),
  Object.freeze({ x: 322, y: 560, field: 'hangDone', sym: '◎' }),
]);
const WORKSHOP_PAPERS = Object.freeze([
  Object.freeze({ x: XC - 92, y: 132 }),
  Object.freeze({ x: XC, y: 122 }),
  Object.freeze({ x: XC + 92, y: 132 }),
]);
const PAINT_COLOURS = Object.freeze({ WP1: '#5f9fd8', WP2: '#e0745a' });
const WORKSHOP_PORTRAIT_STYLE = Object.freeze({
  plateFill: '#1f2f4a',
  outerStroke: '#2a1a10',
  bezelStroke: '#f4b558',
  innerStroke: 'rgba(255, 224, 158, 0.6)',
  monoFill: '#f4e2b8',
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

/** Cover-fit an image into the W x H playfield, centred on `cx`. */
function drawCover(g, img, alpha, cx = W * 0.5) {
  if (!img) return;
  const iw = img.naturalWidth || W;
  const ih = img.naturalHeight || H;
  const scale = Math.max(W / iw, H / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const prev = g.globalAlpha;
  g.globalAlpha = alpha;
  g.drawImage(img, cx - dw * 0.5, (H - dh) * 0.5, dw, dh);
  g.globalAlpha = prev;
}

// Night glaze for the river stages: calm, slightly darker centre so the steel ball and brass rails read
// on every stage (stage 4's stone quays and stage 5's harbour lanterns are the busiest). Built ONCE.
let glazeCanvas = null;
let glazeTried = false;
function getStageGlaze() {
  if (glazeTried) return glazeCanvas;
  glazeTried = true;
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const gg = c.getContext && c.getContext('2d');
  if (!gg) return null;
  // Even night veil
  gg.fillStyle = 'rgba(8, 14, 28, 0.2)';
  gg.fillRect(0, 0, W, H);
  // Calm centre glaze along the ball's main paths
  const centre = gg.createRadialGradient(XC, 520, 60, XC, 520, 360);
  centre.addColorStop(0, 'rgba(10, 20, 38, 0.30)');
  centre.addColorStop(0.7, 'rgba(10, 20, 38, 0.16)');
  centre.addColorStop(1, 'rgba(10, 20, 38, 0)');
  gg.fillStyle = centre;
  gg.fillRect(0, 0, W, H);
  // Soft edge vignette so painted bank lanterns stay scenery, not lit inserts
  const vig = gg.createRadialGradient(XC, 480, 170, XC, 480, 560);
  vig.addColorStop(0, 'rgba(6, 12, 24, 0)');
  vig.addColorStop(1, 'rgba(6, 12, 24, 0.5)');
  gg.fillStyle = vig;
  gg.fillRect(0, 0, W, H);
  glazeCanvas = c;
  return c;
}

/**
 * Lantern Festival's river stage backdrop with cross-fade (1 reeds, 2 bridge, 3 willows, 4 lock, 5 harbour,
 * 6 parade). Baked into the shared offscreen stage canvas when steady; composited live only while fading.
 */
export function drawLanternStageBackdrop(g, def, fromImg, toImg, fadeAlpha = 1) {
  const alpha = Math.max(0, Math.min(1, fadeAlpha));
  g.fillStyle = def.palette.bgMid || '#172b48';
  g.fillRect(0, 0, W, H);
  if (fromImg && alpha < 0.999) drawCover(g, fromImg, 1);
  if (toImg) drawCover(g, toImg, fromImg && alpha < 0.999 ? alpha : 1);
  const glaze = getStageGlaze();
  if (glaze) {
    g.drawImage(glaze, 0, 0, W, H);
  } else {
    g.fillStyle = 'rgba(8, 14, 28, 0.28)';
    g.fillRect(0, 0, W, H);
  }
}

/**
 * Static-layer accents drawn over the punched-out window (the stage art composites underneath):
 * faint river current lines and the rope anchor posts of the lantern line.
 */
export function drawLanternStaticBackdrop(g, def) {
  const pal = def.palette;
  g.save();
  g.strokeStyle = pal.waterLine || 'rgba(130, 175, 220, 0.14)';
  g.lineWidth = 1.2;
  for (let i = 0; i < 4; i++) {
    const wy = 560 + i * 46;
    g.beginPath();
    g.moveTo(150, wy);
    g.bezierCurveTo(200, wy - 6, 300, wy + 6, 360, wy - 2);
    g.stroke();
  }
  // Two little wooden posts holding the lantern line
  g.fillStyle = pal.wood;
  g.strokeStyle = pal.woodEdge;
  g.lineWidth = 1.2;
  for (const px of [LINE_ROPE.x0, LINE_ROPE.x1]) {
    roundRect(g, px - 3, LINE_ROPE.y0 - 6, 6, 14, 2);
    g.fill();
    g.stroke();
  }
  g.restore();
}

// Reused pose object for the per-frame draw (zero allocations)
const ferryPose = { x: 0, y: 0, facingRight: true };

/** Bram's ferry position along the top river (visual only, non-collidable); static under reduced motion. */
export function getFerryPose(time, reducedMotion, out = ferryPose) {
  const f = LANTERN_SPRITE_SPOTS.ferry;
  if (reducedMotion) {
    out.x = f.xMin;
    out.y = f.y;
    out.facingRight = true;
    return out;
  }
  const ph = time * 0.26;
  out.x = (f.xMin + f.xMax) * 0.5 + (f.xMax - f.xMin) * 0.5 * Math.sin(ph);
  out.y = f.y + Math.sin(time * 1.3) * 0.8;
  out.facingRight = Math.cos(ph) >= 0;
  return out;
}

function drawLanternLine(g, game, time, reducedMotion, pal, glow, sprites) {
  const def = game.tableDef;
  const ts = game.tableState;
  // The three line lanterns show progress toward this visit's need (3, 5, 7, 9); a small counter appears when
  // more than three are needed
  const need = getLineLanternsNeeded(ts);
  const have = Math.min(need, ts.lineLanterns || 0);
  const hung = ts.workshopLit ? 3 : Math.floor((have * 3) / need);
  const festival = !!ts.multiball;
  const pulse = reducedMotion ? 0.8 : 0.58 + 0.34 * Math.sin(time * 4.6);

  // Sagging rope through the three hooks
  const L = def.lanterns;
  g.beginPath();
  g.moveTo(LINE_ROPE.x0, LINE_ROPE.y0);
  g.quadraticCurveTo((LINE_ROPE.x0 + L[0].x) * 0.5, L[0].y - 8, L[0].x, L[0].y - 17);
  g.quadraticCurveTo((L[0].x + L[1].x) * 0.5, L[1].y - 6, L[1].x, L[1].y - 17);
  g.quadraticCurveTo((L[1].x + L[2].x) * 0.5, L[1].y - 6, L[2].x, L[2].y - 17);
  g.quadraticCurveTo((L[2].x + LINE_ROPE.x1) * 0.5, L[2].y - 8, LINE_ROPE.x1, LINE_ROPE.y1);
  g.strokeStyle = 'rgba(240, 207, 150, 0.62)';
  g.lineWidth = 1.6;
  g.stroke();

  for (let i = 0; i < L.length; i++) {
    const pos = L[i];
    const isHung = i < hung;
    const lit = isHung || festival;
    if (lit) {
      g.globalAlpha = ts.workshopLit ? pulse : 0.82;
      g.drawImage(glow.lantern, pos.x - 34, pos.y - 34, 68, 68);
      g.globalAlpha = 1;
    } else {
      // Empty hook: a dark night disc so the waiting (unlit) lantern reads against busy stage art
      g.beginPath();
      g.ellipse(pos.x, pos.y + 1, 15, 19, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(10, 18, 34, 0.72)';
      g.fill();
      g.strokeStyle = 'rgba(240, 207, 150, 0.55)';
      g.lineWidth = 1.4;
      g.stroke();
    }
    SPR.flipX = false;
    SPR.scaleY = 1;
    SPR.rot = reducedMotion ? 0 : Math.sin(time * 1.2 + i * 1.7) * 0.05;
    SPR.alpha = lit ? 1 : 0.5;
    SPR.shadow = false;
    const drew = drawSprite(g, sprites && sprites.paper, pos.x, pos.y, PAPER_H, SPR);
    SPR.alpha = 1;
    SPR.rot = 0;
    if (!drew) {
      g.beginPath();
      g.ellipse(pos.x, pos.y, 12, 15, 0, 0, Math.PI * 2);
      g.fillStyle = lit ? pal.bumperB : '#24354e';
      g.fill();
      g.strokeStyle = lit ? pal.warmGlow : pal.wall;
      g.lineWidth = 2;
      g.stroke();
    }
  }

  // "4/5"-style counter beside the right post once a visit needs more than three lanterns
  if (need > 3 && !ts.workshopLit) {
    const cx = LINE_ROPE.x1 + 2;
    const cy = LINE_ROPE.y1 + 20;
    roundRect(g, cx - 17, cy - 8, 34, 16, 8);
    g.fillStyle = 'rgba(10, 18, 34, 0.82)';
    g.fill();
    g.strokeStyle = 'rgba(240, 207, 150, 0.7)';
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = have > 0 ? pal.warmGlow : '#f4e2b8';
    g.font = '800 10px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`${have}/${need}`, cx, cy + 0.5);
  }
}

/** Lit "To the workshop" plaque under the lantern line and the entry beacon at the Bridge Ramp mouth. */
export function drawLanternWorkshopCue(g, game, time, reducedMotion, pal, glow, lang = 'en', translateFn = null) {
  const ts = game.tableState;
  if (!ts || !ts.workshopLit) return;
  const pulse = reducedMotion ? 0.8 : 0.55 + 0.4 * Math.sin(time * 5.2);
  const text = translateFn ? translateFn(lang, 'hud.toWorkshop') : 'TO THE WORKSHOP';

  // Plaque between the lantern line and the top lanes
  const py = 136;
  const pw = 136;
  const ph = 17;
  g.globalAlpha = pulse * 0.8;
  g.drawImage(glow.lantern, XC - 80, py - 18, 160, 36);
  g.globalAlpha = 1;
  roundRect(g, XC - pw * 0.5, py - ph * 0.5, pw, ph, 8);
  g.fillStyle = '#1b2a44';
  g.fill();
  g.strokeStyle = pal.warmGlow;
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = '#fff4dc';
  g.font = '800 9.5px system-ui, -apple-system, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, XC, py + 0.5, pw - 10);

  // Small lit arrows at both orbit entrances (an orbit also opens the workshop)
  for (let side = 0; side < 2; side++) {
    const ox = side === 0 ? 66 : 444;
    const oy = 262;
    g.globalAlpha = 0.4 + pulse * 0.4;
    g.drawImage(glow.lantern, ox - 22, oy - 22, 44, 44);
    g.globalAlpha = 1;
    g.beginPath();
    g.moveTo(ox, oy - 9);
    g.lineTo(ox + 8, oy + 3);
    g.lineTo(ox, oy - 2);
    g.lineTo(ox - 8, oy + 3);
    g.closePath();
    g.fillStyle = '#fff4dc';
    g.fill();
  }

  // Lit insert + arrow at the Bridge Ramp entrance (the main shot that opens the workshop)
  const ramp = game.world && game.world.geo && game.world.geo.ramps && game.world.geo.ramps[0];
  if (!ramp) return;
  const bx = ramp.pts[0][0];
  const by = ramp.pts[0][1] + 8;
  g.globalAlpha = 0.5 + pulse * 0.45;
  g.drawImage(glow.lantern, bx - 36, by - 36, 72, 72);
  g.globalAlpha = 1;
  g.beginPath();
  g.arc(bx, by, 21 + (reducedMotion ? 0 : Math.sin(time * 5.6) * 2), 0, Math.PI * 2);
  g.strokeStyle = pal.warmGlow;
  g.lineWidth = 2.6;
  g.stroke();
  g.fillStyle = '#fff4dc';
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

/** Draw all Lantern Festival dynamic playfield features per frame (zero per-frame gradients or shadowBlur). */
export function drawLanternDynamic(
  g,
  game,
  dt,
  time,
  reducedMotion,
  glow,
  targetFlash,
  sprites,
  visState = null,
  lang = 'en',
  translateFn = null,
) {
  const pal = game.tableDef.palette;
  const ts = game.tableState;
  const spots = LANTERN_SPRITE_SPOTS;

  // 1. Bram's ferry drifting along the top river (a lantern rides along each time one is hung)
  {
    getFerryPose(time, reducedMotion, ferryPose);
    SPR.flipX = !ferryPose.facingRight;
    SPR.scaleY = 1;
    SPR.rot = 0;
    SPR.alpha = 1;
    SPR.shadow = false;
    drawSprite(g, sprites && sprites.ferry, ferryPose.x, ferryPose.y, spots.ferry.h, SPR);
    if (ts.ferryCargo > 0) {
      SPR.flipX = false;
      SPR.alpha = Math.min(1, ts.ferryCargo * 3);
      const cx = ferryPose.x + (ferryPose.facingRight ? -8 : 8);
      g.globalAlpha = SPR.alpha * 0.7;
      g.drawImage(glow.lantern, cx - 14, ferryPose.y - 24, 28, 28);
      g.globalAlpha = 1;
      drawSprite(g, sprites && sprites.paper, cx, ferryPose.y - 10, 13, SPR);
    }
    SPR.alpha = 1;
    SPR.flipX = false;
  }

  // 2. The lantern line (top-side goal) and its lit workshop cue
  drawLanternLine(g, game, time, reducedMotion, pal, glow, sprites);
  drawLanternWorkshopCue(g, game, time, reducedMotion, pal, glow, lang, translateFn);

  // 3. Three lock-progress pips crowning the centre lantern medallion (Festival Multiball lock)
  for (let i = 0; i < 3; i++) {
    const px = XC - 24 + i * 24;
    const py = 524;
    const lit = ts.multiball || i < ts.lanternsLit;
    g.beginPath();
    g.arc(px, py, 5.2, 0, Math.PI * 2);
    g.fillStyle = lit ? pal.warmGlow : 'rgba(255, 255, 255, 0.14)';
    g.fill();
    g.strokeStyle = lit ? pal.accent : 'rgba(240, 207, 150, 0.35)';
    g.lineWidth = 1.4;
    g.stroke();
  }

  // 4. The grey heron in the reeds below the river targets (gentle breathing; still under reduced motion)
  SPR.flipX = false;
  SPR.rot = 0;
  SPR.alpha = 1;
  SPR.shadow = true;
  SPR.scaleY = reducedMotion ? 1 : 1 + 0.012 * Math.sin(time * 1.4);
  drawSprite(g, sprites && sprites.heron, spots.heron.x, spots.heron.y, spots.heron.h, SPR);
  SPR.scaleY = 1;

  // 5. Lina beside the Lantern Saucer, lantern held high (it glows brighter with each locked lantern)
  {
    const bob = reducedMotion ? 0 : Math.sin(time * 1.7) * 0.9;
    const lx = spots.lina.x - 6;
    const ly = spots.lina.y - spots.lina.h * 0.36 + bob;
    const lockGlow = ts.multiball ? 1 : Math.min(1, 0.3 + 0.22 * (ts.lanternsLit || 0));
    g.globalAlpha = lockGlow * 0.75;
    g.drawImage(glow.lantern, lx - 16, ly - 16, 32, 32);
    g.globalAlpha = 1;
    SPR.shadow = true;
    drawSprite(g, sprites && sprites.lina, spots.lina.x, spots.lina.y + bob, spots.lina.h, SPR);
  }
}

/** Lantern Festival story cameo on the lower apron (shared renderer, warm paper ribbon on night blue). */
export function drawLanternCameo(g, game, lang, reducedMotion, charImages, translateFn) {
  const pal = game && game.tableDef ? game.tableDef.palette : {};
  drawApronCameo(g, game, lang, reducedMotion, charImages, translateFn, {
    ribbonFill: '#fdf3dc',
    ribbonBorder: '#2a1a10',
    ribbonTrim: pal.accent || '#f4b558',
    textFill: '#1c120a',
    plateFill: '#1f2f4a',
    outerStroke: '#2a1a10',
    bezelStroke: pal.accent || '#f4b558',
    innerStroke: 'rgba(255, 224, 158, 0.6)',
    monoFill: '#f4e2b8',
  });
}

// --- LINA'S WORKSHOP (second board) ---

/** Workshop backdrop: Lina's workshop from above, centred on the mini playfield, with a light night veil. */
export function drawLanternWorkshopBackdrop(g, def, fromImg, toImg, fadeAlpha = 1) {
  const alpha = Math.max(0, Math.min(1, fadeAlpha));
  g.fillStyle = '#2a2018';
  g.fillRect(0, 0, W, H);
  if (fromImg && alpha < 0.999) drawCover(g, fromImg, 1, XC);
  if (toImg) drawCover(g, toImg, fromImg && alpha < 0.999 ? alpha : 1, XC);
  g.fillStyle = 'rgba(14, 12, 18, 0.16)';
  g.fillRect(0, 0, W, H);
}

/** Static workshop accents: workbench edges behind the paper and paint targets, candle tray under the beam. */
export function drawLanternWorkshopStatic(g, def) {
  const pal = def.palette;
  g.save();
  // Paper bench behind the fold targets (left)
  roundRect(g, 28, 346, 40, 156, 8);
  g.fillStyle = 'rgba(48, 32, 22, 0.62)';
  g.fill();
  g.strokeStyle = 'rgba(244, 181, 88, 0.5)';
  g.lineWidth = 2;
  g.stroke();
  // Lantern-frame bench under the two bumpers (right)
  roundRect(g, 352, 366, 76, 158, 10);
  g.fillStyle = 'rgba(48, 32, 22, 0.62)';
  g.fill();
  g.stroke();
  // Candle tray under the roof beam
  g.beginPath();
  g.arc(XC, 210, 36, 0, Math.PI * 2);
  g.fillStyle = 'rgba(38, 26, 18, 0.66)';
  g.fill();
  g.strokeStyle = pal.woodEdge;
  g.lineWidth = 2;
  g.stroke();
  g.restore();
}

/** Per-frame workshop renderer: task lamps, countdown, hung lanterns, candle, paper and paint targets, cast. */
export function drawLanternWorkshopDynamic(
  g,
  game,
  mini,
  dt,
  time,
  reducedMotion,
  glow,
  targetFlash,
  sprites = null,
  visState = null,
  charImages = null,
) {
  const pal = game.tableDef.palette;
  const geo = game.world.geo;
  const st = mini.state || {};
  const pulse = reducedMotion ? 0.8 : 0.52 + 0.4 * Math.sin(time * 5.0);

  // 1. Three lanterns waiting under the roof beam: each lantern-frame bumper hit hangs one
  for (let i = 0; i < WORKSHOP_PAPERS.length; i++) {
    const p = WORKSHOP_PAPERS[i];
    const lit = st.hangDone || i < (st.hangHits || 0);
    if (lit) {
      g.globalAlpha = 0.78;
      g.drawImage(glow.lantern, p.x - 30, p.y - 30, 60, 60);
      g.globalAlpha = 1;
    }
    SPR.flipX = false;
    SPR.scaleY = 1;
    SPR.rot = reducedMotion ? 0 : Math.sin(time * 1.1 + i * 2.1) * 0.05;
    SPR.alpha = lit ? 1 : 0.4;
    SPR.shadow = false;
    drawSprite(g, sprites && sprites.paper, p.x, p.y, 30, SPR);
  }
  SPR.alpha = 1;
  SPR.rot = 0;

  // 2. Four task lamps [Fold | Paint | Candle | Hang] (3 of 4 completes the workshop)
  for (let i = 0; i < WORKSHOP_LAMPS.length; i++) {
    const lm = WORKSHOP_LAMPS[i];
    const done = !!st[lm.field];
    if (done) {
      g.globalAlpha = 0.74;
      g.drawImage(glow.lantern, lm.x - 22, lm.y - 22, 44, 44);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(lm.x, lm.y, 13.5, 0, Math.PI * 2);
    g.fillStyle = done ? pal.warmGlow : 'rgba(26, 20, 16, 0.84)';
    g.fill();
    g.strokeStyle = done ? pal.accent : 'rgba(244, 181, 88, 0.55)';
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = done ? '#2a1a10' : 'rgba(253, 243, 220, 0.82)';
    g.font = '800 12px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(lm.sym, lm.x, lm.y + 0.5);
  }

  // 3. Countdown dial on the floorboards
  {
    const frac = Math.max(0, Math.min(1, (mini.timeLeft || 0) / Math.max(1, mini.duration || WORKSHOP_DURATION_S)));
    const sec = Math.max(1, Math.ceil(mini.timeLeft || 0));
    const low = (mini.timeLeft || 0) <= 5;
    g.beginPath();
    g.arc(XC, 470, 30, 0, Math.PI * 2);
    g.fillStyle = 'rgba(26, 20, 16, 0.86)';
    g.fill();
    g.strokeStyle = 'rgba(244, 181, 88, 0.45)';
    g.lineWidth = 4.2;
    g.stroke();
    g.beginPath();
    g.arc(XC, 470, 30, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
    g.strokeStyle = low ? '#ff7a5c' : pal.warmGlow;
    g.lineWidth = 4.2;
    g.lineCap = 'round';
    g.stroke();
    g.fillStyle = low ? '#ffb19c' : '#fdf3dc';
    g.font = '800 16px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`${sec}s`, XC, 471);
  }

  // 4. The candle saucer: a white candle that lights on capture
  let sc = null;
  for (let i = 0; geo.scoops && i < geo.scoops.length; i++) {
    if (geo.scoops[i].id === WORKSHOP_CANDLE_ID) sc = geo.scoops[i];
  }
  if (sc) {
    if (!st.candleDone) {
      g.globalAlpha = pulse * 0.8;
      g.drawImage(glow.warm, sc.x - 40, sc.y - 40, 80, 80);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
    g.fillStyle = '#1c1410';
    g.fill();
    g.strokeStyle = st.candleDone ? pal.warmGlow : pal.wallHighlight;
    g.lineWidth = 2.4;
    g.stroke();
    // Candle stub drawn beside the cup so the opening stays visible
    const cx = sc.x + sc.r + 14;
    const cy = sc.y - 4;
    roundRect(g, cx - 4, cy - 6, 8, 18, 2);
    g.fillStyle = '#f6ecd6';
    g.fill();
    if (st.candleDone) {
      const flick = reducedMotion ? 1 : 0.85 + 0.15 * Math.sin(time * 11);
      g.globalAlpha = 0.9 * flick;
      g.drawImage(glow.lantern, cx - 16, cy - 28, 32, 32);
      g.globalAlpha = 1;
      g.beginPath();
      g.ellipse(cx, cy - 11, 2.6, 4.6 * flick, 0, 0, Math.PI * 2);
      g.fillStyle = '#ffd37c';
      g.fill();
    }
  }

  // 5. Fold the paper: three paper drop targets on the right bench
  for (let i = 0; i < geo.dropTargets.length; i++) {
    const dtg = geo.dropTargets[i];
    if (dtg.bank !== 'wsFold') continue;
    const dropped = !!(game.world.dropTargets && game.world.dropTargets[dtg.id]);
    const fl = (targetFlash && targetFlash[dtg.id]) || 0;
    const mx = (dtg.a[0] + dtg.b[0]) * 0.5;
    const my = (dtg.a[1] + dtg.b[1]) * 0.5;
    const len = Math.hypot(dtg.b[0] - dtg.a[0], dtg.b[1] - dtg.a[1]);
    const ang = Math.atan2(dtg.b[1] - dtg.a[1], dtg.b[0] - dtg.a[0]);
    const ix = mx + 24;
    if (dropped || fl > 0.05) {
      g.globalAlpha = Math.max(dropped ? 0.68 : 0, fl * 0.88);
      g.drawImage(glow.lantern, ix - 16, my - 16, 32, 32);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(ix, my, 7, 0, Math.PI * 2);
    g.fillStyle = dropped ? pal.warmGlow : 'rgba(26, 20, 16, 0.82)';
    g.fill();
    g.strokeStyle = pal.accent;
    g.lineWidth = 1.5;
    g.stroke();
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    if (dropped) {
      roundRect(g, -len * 0.5, -4.5, len, 9, 3);
      g.fillStyle = 'rgba(20, 14, 10, 0.78)';
      g.fill();
    } else {
      roundRect(g, -len * 0.5, -8.5, len, 17, 3);
      g.fillStyle = fl > 0.15 ? '#fffaf0' : '#efe2c4';
      g.fill();
      g.strokeStyle = '#8a6a44';
      g.lineWidth = 1.4;
      g.stroke();
      // Diagonal crease of the folded sheet
      g.beginPath();
      g.moveTo(-len * 0.42, -6.5);
      g.lineTo(len * 0.42, 6.5);
      g.strokeStyle = 'rgba(138, 106, 68, 0.7)';
      g.lineWidth = 1.1;
      g.stroke();
    }
    g.restore();
  }

  // 6. Paint the panes: two paint-pot stand-ups on the left bench (colour fills in once painted)
  for (let i = 0; i < geo.standTargets.length; i++) {
    const tg = geo.standTargets[i];
    if (tg.bank !== 'wsPaint') continue;
    const painted = tg.id === 'WP1' ? !!st.paintWP1 : !!st.paintWP2;
    const fl = (targetFlash && targetFlash[tg.id]) || 0;
    const mx = (tg.a[0] + tg.b[0]) * 0.5;
    const my = (tg.a[1] + tg.b[1]) * 0.5;
    const len = Math.hypot(tg.b[0] - tg.a[0], tg.b[1] - tg.a[1]);
    const ang = Math.atan2(tg.b[1] - tg.a[1], tg.b[0] - tg.a[0]);
    if (!painted || fl > 0.05) {
      g.globalAlpha = Math.max(!painted ? pulse * 0.6 : 0.2, fl * 0.9);
      g.drawImage(glow.warm, mx - 26, my - 26, 52, 52);
      g.globalAlpha = 1;
    }
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    roundRect(g, -len * 0.5, -8, len, 16, 4);
    g.fillStyle = pal.wood;
    g.fill();
    g.strokeStyle = painted || fl > 0.1 ? '#fff4dc' : pal.accent;
    g.lineWidth = 1.8;
    g.stroke();
    roundRect(g, -len * 0.5 + 2.5, -5.5, len - 5, 11, 3);
    g.fillStyle = 'rgba(253, 243, 220, 0.85)';
    g.fill();
    // Paint fills the pane once hit; before that only a stripe of the colour waits in the pot
    g.fillStyle = PAINT_COLOURS[tg.id] || pal.accent;
    if (painted) {
      g.fill();
    } else {
      roundRect(g, -len * 0.5 + 2.5, -5.5, (len - 5) * 0.3, 11, 3);
      g.fill();
    }
    g.restore();
  }

  // 7. Lina at her workbench and Bram & the heron looking in
  SPR.flipX = false;
  SPR.scaleY = 1;
  SPR.rot = 0;
  SPR.alpha = 1;
  SPR.shadow = true;
  drawSprite(g, sprites && sprites.lina, 98, 300 + (reducedMotion ? 0 : Math.sin(time * 1.7) * 0.8), 56, SPR);
  if (charImages) {
    drawOvalPortrait(g, 'bram', 416, 610, 16, 20, charImages, WORKSHOP_PORTRAIT_STYLE);
    drawOvalPortrait(g, 'heron', 92, 610, 16, 20, charImages, WORKSHOP_PORTRAIT_STYLE);
  }

  // 8. Hang-the-lanterns progress pips beneath the lower lantern-frame bumper
  for (let i = 0; i < WORKSHOP_HANG_HITS; i++) {
    const px = 390 - 14 + i * 14;
    const py = 524;
    const lit = st.hangDone || i < (st.hangHits || 0);
    g.beginPath();
    g.arc(px, py, 4, 0, Math.PI * 2);
    g.fillStyle = lit ? pal.warmGlow : 'rgba(26, 20, 16, 0.8)';
    g.fill();
    g.strokeStyle = pal.accent;
    g.lineWidth = 1.4;
    g.stroke();
  }
}
