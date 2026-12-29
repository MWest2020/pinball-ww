// Table-specific drawing for Table 3: Star Atlas (nl: Sterrenatlas), round 11.
// One long night in an old hilltop observatory: six watercolour stage backgrounds (dusk -> Grand Solstice),
// Professor Elin with her brass telescope beside the Telescope scoop, Nox the little owl keeping watch beside the
// dome, a slow comet crossing the sky in the Star Chart rank, the brass dome shutter that winds open on the top side,
// and the second board "The Great Orrery". Story cameos use the shared apron renderer.
// Zero shadowBlur; zero per-frame gradients (the stage glaze is pre-rendered once into a small canvas);
// zero per-frame allocations (pre-allocated sprite option objects and constant tables).

import { W, H, XC, ARCH } from '../physics.js';
import { drawApronCameo, drawSprite } from './common.js';
import {
  ORRERY_DURATION_S,
  ORRERY_CLOCKWORK_WINDS,
  ORRERY_COMET_ID,
  getDomeWindsNeeded,
} from './atlas.js';

// Pre-allocated sprite option objects (mutated in place; never allocated per frame)
const SPR_OPTS = { flipX: false, scaleY: 1, alpha: 1, rot: 0, shadow: true };

// On-board sprite placements (non-collidable, drawn under the ball, clear of every target and shot mouth)
export const ATLAS_SPRITE_SPOTS = Object.freeze({
  // Professor Elin with her brass telescope, right of the Telescope scoop and above the right sling
  elin: Object.freeze({ x: 356, y: 588, h: 62 }),
  // Nox perched beside the dome on the top side, left of the top lanes and right of the left orbit
  owl: Object.freeze({ x: 176, y: 98, h: 46 }),
  // A small ringed planet inside the Orrery Ramp hairpin (the ramp's namesake)
  planet: Object.freeze({ x: 120, y: 196, h: 22 }),
});

// Brass dome shutter on the top side (between the arch and the top-lane guides)
export const ATLAS_DOME = Object.freeze({ x: 266, y: 104, rx: 52, ry: 40 });
// Lit "Enter the Great Orrery" beacon at the Orrery Ramp mouth
const ORRERY_MOUTH = Object.freeze({ x: 188, y: 402 });
// Up-chevrons below the three top lanes while the dome is still closed
const LANE_CUE_XS = Object.freeze([216, 264, 316]);

// Comet path in the Star Chart stage: a slow arc over the top of the playfield (concentric with the arch)
const COMET_R = 228;
const COMET_A0 = -Math.PI * 0.7;
const COMET_A1 = -Math.PI * 0.3;
const COMET_CROSS_S = 18;
const COMET_CYCLE_S = 24;
const COMET_STATIC_A = -Math.PI * 0.34;

// Orrery task lamps [Planets | Clockwork | Sun | Comet]
const ORRERY_LAMPS = Object.freeze([
  Object.freeze({ x: 186, y: 560, field: 'planetsDone', sym: '◎' }),
  Object.freeze({ x: 231, y: 552, field: 'clockworkDone', sym: '⚙' }),
  Object.freeze({ x: 277, y: 552, field: 'sunDone', sym: '☀' }),
  Object.freeze({ x: 322, y: 560, field: 'cometDone', sym: '★' }),
]);
const ORRERY_DIAL = Object.freeze({ x: XC, y: 640, r: 28 });

// Module-level visual-only state (never touches physics or rules)
const vis = { owlTilt: 0, lastTime: -1 };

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

function drawChevron(g, x, y, size, ang) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.beginPath();
  g.moveTo(size, 0);
  g.lineTo(-size * 0.6, -size * 0.72);
  g.lineTo(-size * 0.18, 0);
  g.lineTo(-size * 0.6, size * 0.72);
  g.closePath();
  g.fill();
  g.restore();
}

let glazeCanvas = null;
/** Pre-render (once) the calm centre glaze + edge vignette that keeps the steel ball readable on every stage. */
function getStageGlaze() {
  if (glazeCanvas) return glazeCanvas;
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = 112;
  c.height = 200;
  const gg = c.getContext && c.getContext('2d');
  if (!gg || typeof gg.createRadialGradient !== 'function') return null;
  gg.save();
  gg.scale(112 / W, 200 / H);
  const grad = gg.createRadialGradient(XC, 520, 60, XC, 520, 560);
  grad.addColorStop(0, 'rgba(10, 13, 34, 0.30)');
  grad.addColorStop(0.55, 'rgba(10, 13, 34, 0.24)');
  grad.addColorStop(1, 'rgba(6, 8, 22, 0.50)');
  gg.fillStyle = grad;
  gg.fillRect(0, 0, W, H);
  gg.restore();
  glazeCanvas = c;
  return c;
}

function drawCoverImage(g, img, alpha) {
  if (!img) return;
  const iw = img.naturalWidth || W;
  const ih = img.naturalHeight || H;
  const scale = Math.max(W / iw, H / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  g.save();
  g.globalAlpha = alpha;
  // Centre the painting on the playfield centre line (XC), like the classics' second boards
  g.drawImage(img, XC - dw * 0.5, (H - dh) * 0.5, dw, dh);
  g.restore();
}

/**
 * Star Atlas stage background with cross-fade (1 dusk, 2 instruments, 3 first stars, 4 Milky Way, 5 comet,
 * 6 Grand Solstice). Baked into the shared stage canvas when steady; composited live only during a cross-fade.
 */
export function drawAtlasStageBackdrop(g, def, fromImg, toImg, fadeAlpha = 1) {
  const alpha = Math.max(0, Math.min(1, fadeAlpha));
  g.fillStyle = def.palette.bgMid || '#1a2146';
  g.fillRect(0, 0, W, H);
  if (fromImg && alpha < 0.999) drawCoverImage(g, fromImg, 1);
  if (toImg) drawCoverImage(g, toImg, fromImg && alpha < 0.999 ? alpha : 1);

  // Calm centre glaze & vignette so the steel ball, brass rails and inserts read on every stage (pre-rendered)
  const glaze = getStageGlaze();
  if (glaze) {
    g.drawImage(glaze, 0, 0, W, H);
  } else {
    g.fillStyle = 'rgba(10, 13, 34, 0.30)';
    g.fillRect(0, 0, W, H);
  }
  // The two light paintings (parchment instruments, solstice dawn) get an extra calm night wash for ball contrast
  const wash = getStageWash(toImg);
  if (wash > 0) {
    g.fillStyle = wash > 0.2 ? 'rgba(14, 18, 44, 0.30)' : 'rgba(14, 18, 44, 0.16)';
    g.fillRect(0, 0, W, H);
  }
}

/** Extra night-wash strength for the light stage paintings (0 for the dark night skies). */
export function getStageWash(img) {
  const src = (img && img.src) || '';
  if (src.includes('bg-atlas-2-instruments')) return 0.3;
  if (src.includes('bg-atlas-6-solstice')) return 0.16;
  return 0;
}

/** Brass-and-parchment apron cameo for Elin, Joris and Nox (shared renderer; never covers ball or shots). */
export function drawAtlasCameo(g, game, lang, reducedMotion, charImages, translateFn) {
  const pal = game && game.tableDef ? game.tableDef.palette : {};
  drawApronCameo(g, game, lang, reducedMotion, charImages, translateFn, {
    ribbonFill: '#f7efd9',
    ribbonBorder: '#141936',
    ribbonTrim: pal.accent || '#d4af63',
    textFill: '#151a33',
    plateFill: '#e6dcc2',
    outerStroke: '#141936',
    bezelStroke: pal.accent || '#d4af63',
    innerStroke: 'rgba(250, 244, 226, 0.65)',
    monoFill: '#1a2146',
  });
}

/** Comet pose along its slow arc (t in seconds); returns false while hidden between crossings. */
function cometPose(time, reducedMotion, out) {
  let a;
  let alpha;
  if (reducedMotion) {
    a = COMET_STATIC_A;
    alpha = 0.9;
  } else {
    const cyc = ((time % COMET_CYCLE_S) + COMET_CYCLE_S) % COMET_CYCLE_S;
    if (cyc > COMET_CROSS_S) return false;
    const u = cyc / COMET_CROSS_S;
    a = COMET_A0 + (COMET_A1 - COMET_A0) * u;
    alpha = Math.min(1, u / 0.12, (1 - u) / 0.12) * 0.92;
  }
  out.x = ARCH.cx + Math.cos(a) * COMET_R;
  out.y = ARCH.cy + Math.sin(a) * COMET_R;
  // Moving left -> right over the top: velocity angle = atan2(cos a, -sin a); the sprite's head points up-right
  out.rot = Math.atan2(Math.cos(a), -Math.sin(a)) + Math.PI * 0.25;
  out.alpha = alpha;
  return true;
}
const cometOut = { x: 0, y: 0, rot: 0, alpha: 1 };

/** Whether the Star Chart comet is in the sky (rank 5 active / ready, the comet stage). */
export function isAtlasCometStage(ms) {
  return !!ms && ms.phase !== 'finale' && (ms.rankIndex | 0) === 4;
}

/**
 * Top-side dome shutter: closed -> 3 winding steps -> open; pips show the winds; when open, an
 * "ENTER THE ORRERY" plaque plus a lit beacon and arrow at the Orrery Ramp mouth.
 */
export function drawAtlasDomeCue(g, game, time, reducedMotion, pal, sprites, lang = 'en', translateFn = null) {
  const ts = game.tableState;
  if (!ts) return;
  const d = ATLAS_DOME;
  const needed = getDomeWindsNeeded(ts);
  const lit = !!ts.orreryLit;
  const open = lit ? 1 : Math.min(1, (ts.domeWinds || 0) / needed);
  const pulse = reducedMotion ? 0.8 : 0.55 + 0.38 * Math.sin(time * 5.0);
  const warm = sprites && sprites.warm;

  g.save();
  // Dome body: brass half-dome on a riveted drum
  if (lit && warm) {
    g.globalAlpha = pulse * 0.7;
    g.drawImage(warm, d.x - 84, d.y - 76, 168, 112);
    g.globalAlpha = 1;
  }
  g.beginPath();
  g.ellipse(d.x, d.y, d.rx, d.ry, 0, Math.PI, Math.PI * 2);
  g.closePath();
  g.fillStyle = '#5a4526';
  g.fill();
  g.strokeStyle = pal.accent;
  g.lineWidth = 2.2;
  g.stroke();
  // Dome ribs
  g.strokeStyle = 'rgba(246, 223, 157, 0.38)';
  g.lineWidth = 1.2;
  for (let i = 1; i < 6; i++) {
    const k = -1 + i / 3;
    g.beginPath();
    g.ellipse(d.x, d.y, Math.abs(k) * d.rx + 0.01, d.ry, 0, Math.PI, Math.PI * 2);
    g.stroke();
  }
  // Shutter slit: widens with each wind, showing the night sky (and a star once fully open)
  const slitHalf = 3 + open * 15;
  g.beginPath();
  g.moveTo(d.x - slitHalf, d.y);
  g.lineTo(d.x - slitHalf * 0.55, d.y - d.ry + 2);
  g.lineTo(d.x + slitHalf * 0.55, d.y - d.ry + 2);
  g.lineTo(d.x + slitHalf, d.y);
  g.closePath();
  g.fillStyle = lit ? '#0c1230' : '#151a38';
  g.fill();
  g.strokeStyle = lit ? pal.warmGlow : 'rgba(239, 229, 204, 0.62)';
  g.lineWidth = 1.6;
  g.stroke();
  if (open > 0.3) {
    g.fillStyle = lit ? pal.warmGlow : 'rgba(246, 223, 157, 0.7)';
    g.beginPath();
    g.arc(d.x, d.y - d.ry * 0.55, 2.2 + open * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  // Drum base
  roundRect(g, d.x - d.rx - 4, d.y - 1, (d.rx + 4) * 2, 9, 3);
  g.fillStyle = '#2b2438';
  g.fill();
  g.strokeStyle = pal.accent;
  g.lineWidth = 1.6;
  g.stroke();

  if (lit) {
    // "ENTER THE ORRERY" plaque right under the dome (above the top-lane guides)
    const text = translateFn ? translateFn(lang, 'hud.enterOrrery') : 'ENTER THE ORRERY';
    const pw = 140;
    const ph = 17;
    const py = d.y + 16;
    roundRect(g, d.x - pw * 0.5, py - ph * 0.5, pw, ph, 8.5);
    g.fillStyle = '#141936';
    g.fill();
    g.strokeStyle = pal.warmGlow;
    g.lineWidth = 1.8;
    g.stroke();
    g.fillStyle = '#fff6dc';
    g.font = '800 9.5px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, d.x, py + 0.5, pw - 10);

    // Lit insert + arrow at the Orrery Ramp mouth
    const m = ORRERY_MOUTH;
    if (warm) {
      g.globalAlpha = 0.5 + pulse * 0.42;
      g.drawImage(warm, m.x - 34, m.y - 34, 68, 68);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(m.x, m.y, 20 + (reducedMotion ? 0 : Math.sin(time * 5.6) * 2.2), 0, Math.PI * 2);
    g.strokeStyle = pal.warmGlow;
    g.lineWidth = 2.6;
    g.stroke();
    g.fillStyle = '#fff6dc';
    for (let k = 0; k < 2; k++) drawChevron(g, m.x + 2, m.y + 11 - k * 12, 10, -Math.PI * 0.56);
  } else {
    // Wind pips on the drum (3, rising to 5 on later visits)
    const x0 = d.x - (needed - 1) * 9;
    for (let i = 0; i < needed; i++) {
      const px = x0 + i * 18;
      const on = i < (ts.domeWinds || 0);
      if (on && warm) {
        g.globalAlpha = 0.7;
        g.drawImage(warm, px - 10, d.y + 3.5 - 10, 20, 20);
        g.globalAlpha = 1;
      }
      g.beginPath();
      g.arc(px, d.y + 3.5, 3.4, 0, Math.PI * 2);
      g.fillStyle = on ? pal.warmGlow : 'rgba(10, 13, 30, 0.9)';
      g.fill();
      g.strokeStyle = on ? '#fff6dc' : pal.accent;
      g.lineWidth = 1.1;
      g.stroke();
    }
    // Small caption under the drum and soft up-chevrons under the three top lanes: the top side winds the dome
    if (!(ts.orreryReentryCool > 0) && !game.miniBoard) {
      g.globalAlpha = 0.8;
      g.fillStyle = '#efe5cc';
      g.font = '700 8px system-ui, -apple-system, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(translateFn ? translateFn(lang, 'hud.openDome') : 'OPEN THE DOME', d.x, d.y + 17, 120);
      g.globalAlpha = 1;
      g.globalAlpha = reducedMotion ? 0.42 : 0.26 + 0.2 * Math.sin(time * 3.4);
      g.fillStyle = pal.warmGlow;
      for (let i = 0; i < LANE_CUE_XS.length; i++) drawChevron(g, LANE_CUE_XS[i], 216, 6.5, -Math.PI * 0.5);
      g.globalAlpha = 1;
    }
  }
  g.restore();
}

/**
 * Per-frame Star Atlas story layer (under the ball): comet in the Star Chart stage, the orrery planet in the
 * ramp hairpin, the dome shutter cue, Nox beside the dome (tilts toward the ball) and Elin beside the Telescope.
 */
export function drawAtlasDynamic(
  g,
  game,
  dt,
  time,
  reducedMotion,
  sprites,
  tableSprites = null,
  lang = 'en',
  translateFn = null,
) {
  const def = game.tableDef;
  const pal = def.palette;
  const ts = game.tableState;
  const ms = game.missions;

  // 1. The comet crosses the sky slowly in the Star Chart stage (static under reduced motion)
  if (isAtlasCometStage(ms) && cometPose(time, reducedMotion, cometOut)) {
    SPR_OPTS.flipX = false;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = cometOut.alpha;
    SPR_OPTS.rot = cometOut.rot;
    SPR_OPTS.shadow = false;
    drawSprite(g, tableSprites && tableSprites.comet, cometOut.x, cometOut.y, 44, SPR_OPTS);
  }

  // 2. Ringed orrery planet inside the Orrery Ramp hairpin (the raised rails are drawn over it)
  const pl = ATLAS_SPRITE_SPOTS.planet;
  SPR_OPTS.flipX = false;
  SPR_OPTS.scaleY = 1;
  SPR_OPTS.alpha = 0.95;
  SPR_OPTS.rot = reducedMotion ? 0 : Math.sin(time * 0.6) * 0.06;
  SPR_OPTS.shadow = false;
  drawSprite(g, tableSprites && tableSprites.planet, pl.x, pl.y, pl.h, SPR_OPTS);

  // 3. Top side: the brass dome shutter
  drawAtlasDomeCue(g, game, time, reducedMotion, pal, sprites, lang, translateFn);

  // 4. Nox keeps watch beside the dome: tilts gently toward the ball, a small hop when he speaks
  {
    const ow = ATLAS_SPRITE_SPOTS.owl;
    let target = 0;
    const b = game.world.balls && game.world.balls[0];
    if (b) target = Math.max(-0.16, Math.min(0.16, (b.x - ow.x) / 900));
    if (reducedMotion) {
      vis.owlTilt = 0;
    } else {
      const step = Math.max(0, Math.min(0.1, dt || 0));
      vis.owlTilt += (target - vis.owlTilt) * Math.min(1, step * 4);
    }
    const speaking = !!(ts && ts.cameo && ts.cameo.active && ts.cameo.active.char === 'nox');
    const hop = !reducedMotion && speaking ? Math.abs(Math.sin(time * 6)) * 2.5 : 0;
    SPR_OPTS.flipX = false;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = vis.owlTilt;
    SPR_OPTS.shadow = true;
    drawSprite(g, tableSprites && tableSprites.owl, ow.x, ow.y - hop, ow.h, SPR_OPTS);
  }

  // 5. Professor Elin beside the Telescope (gentle idle sway; still under reduced motion)
  {
    const el = ATLAS_SPRITE_SPOTS.elin;
    SPR_OPTS.flipX = false;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = reducedMotion ? 0 : Math.sin(time * 0.9) * 0.03;
    SPR_OPTS.shadow = true;
    drawSprite(g, tableSprites && tableSprites.elin, el.x, el.y, el.h, SPR_OPTS);
  }
}

// --- "THE GREAT ORRERY" SECOND BOARD ---

/** Orrery backdrop (mini-atlas-orrery.webp) with a light veil; baked into the stage canvas when steady. */
export function drawAtlasOrreryBackdrop(g, def, fromImg, toImg, fadeAlpha = 1) {
  const alpha = Math.max(0, Math.min(1, fadeAlpha));
  g.fillStyle = '#18203f';
  g.fillRect(0, 0, W, H);
  if (fromImg && alpha < 0.999) drawCoverImage(g, fromImg, 1);
  if (toImg) drawCoverImage(g, toImg, fromImg && alpha < 0.999 ? alpha : 1);
  g.fillStyle = 'rgba(10, 13, 34, 0.14)';
  g.fillRect(0, 0, W, H);
}

/** Static Orrery accents (pre-rendered once into the static layer): sun ring, gear-arm rail, cog plinth. */
export function drawAtlasOrreryStatic(g, def) {
  const pal = def.palette;
  g.save();
  // Brass ring around the sun saucer
  g.beginPath();
  g.arc(XC, 226, 40, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(212, 175, 99, 0.55)';
  g.lineWidth = 3;
  g.stroke();
  // Right gear arm behind the three planet drop targets
  g.strokeStyle = 'rgba(212, 175, 99, 0.5)';
  g.lineWidth = 2.2;
  for (let ry = 352; ry <= 496; ry += 16) {
    g.beginPath();
    g.moveTo(440, ry);
    g.lineTo(476, ry + 1);
    g.stroke();
  }
  // Plinth under the two cog bumpers
  roundRect(g, 86, 372, 64, 146, 12);
  g.fillStyle = 'rgba(20, 25, 54, 0.55)';
  g.fill();
  g.strokeStyle = pal.accent;
  g.lineWidth = 1.6;
  g.stroke();
  // Clockwork spinner lane marks
  g.strokeStyle = 'rgba(246, 223, 157, 0.35)';
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(168, 452);
  g.lineTo(168, 488);
  g.moveTo(232, 452);
  g.lineTo(232, 488);
  g.stroke();
  // Orbit line through the comet target
  g.beginPath();
  g.arc(XC, 226, 120, Math.PI * 0.05, Math.PI * 0.42);
  g.strokeStyle = 'rgba(155, 183, 224, 0.28)';
  g.lineWidth = 1.2;
  g.stroke();
  g.restore();
}

/** Brass cog bumper body for the Orrery (cached into the bumper sprite cache on idle frames). */
export function drawAtlasOrreryBumperBody(g, pal, baseCol, index, cx, cy, rr, fl) {
  const teeth = 10;
  g.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const r = i % 2 === 0 ? rr + 3 : rr;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fillStyle = fl > 0.2 ? '#e8c879' : '#b88c3e';
  g.fill();
  g.strokeStyle = fl > 0.2 ? '#fff6dc' : '#5a4526';
  g.lineWidth = 1.6;
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, rr * 0.62, 0, Math.PI * 2);
  g.fillStyle = fl > 0.2 ? '#fff0c4' : '#1a2146';
  g.fill();
  g.strokeStyle = pal.accent;
  g.lineWidth = 1.4;
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, rr * 0.2, 0, Math.PI * 2);
  g.fillStyle = pal.accent;
  g.fill();
}

/** Per-frame Orrery renderer: task lamps, countdown dial, brass sun, clockwork spinner, planets, comet, Nox. */
export function drawAtlasOrreryDynamic(
  g,
  game,
  mini,
  dt,
  time,
  reducedMotion,
  sprites,
  targetFlash,
  tableSprites = null,
) {
  const pal = game.tableDef.palette;
  const geo = game.world.geo;
  const st = mini.state || {};
  const pulse = reducedMotion ? 0.78 : 0.52 + 0.4 * Math.sin(time * 5.0);
  const warm = sprites && sprites.warm;

  // 1. Task lamps [Planets | Clockwork | Sun | Comet] (3 of 4 completes)
  for (let i = 0; i < ORRERY_LAMPS.length; i++) {
    const lm = ORRERY_LAMPS[i];
    const done = !!st[lm.field];
    if (done && warm) {
      g.globalAlpha = 0.74;
      g.drawImage(warm, lm.x - 22, lm.y - 22, 44, 44);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(lm.x, lm.y, 13.5, 0, Math.PI * 2);
    g.fillStyle = done ? pal.warmGlow : 'rgba(14, 18, 40, 0.84)';
    g.fill();
    g.strokeStyle = done ? pal.accent : 'rgba(212, 175, 99, 0.6)';
    g.lineWidth = 2.0;
    g.stroke();
    g.fillStyle = done ? '#141936' : 'rgba(239, 229, 204, 0.82)';
    g.font = '800 12px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(lm.sym, lm.x, lm.y + 0.5);
  }

  // 2. Brass clock dial countdown
  {
    const dl = ORRERY_DIAL;
    const frac = Math.max(0, Math.min(1, (mini.timeLeft || 0) / Math.max(1, mini.duration || ORRERY_DURATION_S)));
    const sec = Math.max(1, Math.ceil(mini.timeLeft || 0));
    const low = (mini.timeLeft || 0) <= 5;
    g.beginPath();
    g.arc(dl.x, dl.y, dl.r, 0, Math.PI * 2);
    g.fillStyle = 'rgba(14, 18, 40, 0.86)';
    g.fill();
    g.strokeStyle = 'rgba(212, 175, 99, 0.5)';
    g.lineWidth = 4.2;
    g.stroke();
    g.beginPath();
    g.arc(dl.x, dl.y, dl.r, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
    g.strokeStyle = low ? '#f2a35e' : pal.warmGlow;
    g.lineWidth = 4.2;
    g.lineCap = 'round';
    g.stroke();
    g.fillStyle = low ? '#ffd2a0' : '#efe5cc';
    g.font = '800 16px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`${sec}s`, dl.x, dl.y + 1);
  }

  // 3. Light the brass sun: saucer on the painted sun (glows while unlit, blazes once lit)
  const sun = geo.scoops && geo.scoops[0];
  if (sun) {
    if (warm && (!st.sunDone || st.sunGlow > 0)) {
      g.globalAlpha = st.sunDone ? 0.5 + st.sunGlow * 0.4 : pulse * 0.8;
      g.drawImage(warm, sun.x - 44, sun.y - 44, 88, 88);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(sun.x, sun.y, sun.r + 4, 0, Math.PI * 2);
    g.fillStyle = '#5a4526';
    g.fill();
    g.strokeStyle = st.sunDone ? pal.warmGlow : pal.accent;
    g.lineWidth = 2.4;
    g.stroke();
    g.beginPath();
    g.arc(sun.x, sun.y, sun.r, 0, Math.PI * 2);
    g.fillStyle = st.sunDone ? '#f2d388' : '#141936';
    g.fill();
    // Sun rays turn with the clockwork gear angle (still under reduced motion)
    const rot = reducedMotion ? 0 : st.gearAngle || 0;
    g.strokeStyle = st.sunDone ? '#fff6dc' : 'rgba(239, 229, 204, 0.7)';
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = rot + (i / 8) * Math.PI * 2;
      g.moveTo(sun.x + Math.cos(a) * 8, sun.y + Math.sin(a) * 8);
      g.lineTo(sun.x + Math.cos(a) * (sun.r - 4), sun.y + Math.sin(a) * (sun.r - 4));
    }
    g.stroke();
  }

  // 4. Wind the clockwork: brass spinner blade + 3 wind pips under it
  const sp = geo.spinners && geo.spinners[0];
  if (sp) {
    const midX = (sp.x0 + sp.x1) * 0.5;
    const halfW = (sp.x1 - sp.x0) * 0.44;
    const tilt = Math.cos(reducedMotion ? 0 : st.spinnerAngle || 0);
    const h = Math.max(2.2, Math.abs(tilt) * 11);
    g.strokeStyle = pal.wall;
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(sp.x0 - 3, sp.y);
    g.lineTo(sp.x1 + 3, sp.y);
    g.stroke();
    g.fillStyle = tilt >= 0 ? pal.accent : pal.bumperB;
    g.fillRect(midX - halfW, sp.y - h * 0.5, halfW * 2, h);
    g.strokeStyle = pal.wallHighlight;
    g.lineWidth = 1.2;
    g.strokeRect(midX - halfW, sp.y - h * 0.5, halfW * 2, h);
    const winds = st.clockworkWinds || 0;
    for (let i = 0; i < ORRERY_CLOCKWORK_WINDS; i++) {
      const px = midX - 14 + i * 14;
      const py = sp.y + 20;
      const on = st.clockworkDone || i < winds;
      g.beginPath();
      g.arc(px, py, 4.0, 0, Math.PI * 2);
      g.fillStyle = on ? pal.warmGlow : 'rgba(14, 18, 40, 0.84)';
      g.fill();
      g.strokeStyle = on ? '#fff6dc' : pal.accent;
      g.lineWidth = 1.3;
      g.stroke();
    }
  }

  // 5. Set the planets: 3 drop targets on the right gear arm, each carrying a small ringed planet
  for (let i = 0; i < geo.dropTargets.length; i++) {
    const dtg = geo.dropTargets[i];
    const dropped = !!(game.world.dropTargets && game.world.dropTargets[dtg.id]);
    const fl = (targetFlash && targetFlash[dtg.id]) || 0;
    const mx = (dtg.a[0] + dtg.b[0]) * 0.5;
    const my = (dtg.a[1] + dtg.b[1]) * 0.5;
    const dx = dtg.b[0] - dtg.a[0];
    const dy = dtg.b[1] - dtg.a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    roundRect(g, -len * 0.5, dropped ? -4 : -8, len, dropped ? 8 : 16, 4);
    g.fillStyle = dropped ? 'rgba(14, 18, 40, 0.75)' : '#2b2438';
    g.fill();
    g.strokeStyle = fl > 0.1 ? '#fff6dc' : pal.accent;
    g.lineWidth = 1.6;
    g.stroke();
    g.restore();
    // The planet sits in front of its target and lights up once set
    if (dropped && warm) {
      g.globalAlpha = 0.6;
      g.drawImage(warm, mx - 38, my - 16, 32, 32);
      g.globalAlpha = 1;
    }
    SPR_OPTS.flipX = false;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = dropped ? 1 : 0.72;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = false;
    drawSprite(g, tableSprites && tableSprites.planet, mx - 22, my, 17, SPR_OPTS);
  }

  // 6. Catch the comet: lit stand-up target with the comet sprite hanging just above it
  for (let i = 0; i < geo.standTargets.length; i++) {
    const tg = geo.standTargets[i];
    if (tg.id !== ORRERY_COMET_ID) continue;
    const mx = (tg.a[0] + tg.b[0]) * 0.5;
    const my = (tg.a[1] + tg.b[1]) * 0.5;
    const len = Math.hypot(tg.b[0] - tg.a[0], tg.b[1] - tg.a[1]);
    const ang = Math.atan2(tg.b[1] - tg.a[1], tg.b[0] - tg.a[0]);
    const fl = (targetFlash && targetFlash[tg.id]) || 0;
    if (warm && (!st.cometDone || fl > 0.05)) {
      g.globalAlpha = Math.max(!st.cometDone ? pulse * 0.78 : 0.25, fl * 0.92);
      g.drawImage(warm, mx - 32, my - 32, 64, 64);
      g.globalAlpha = 1;
    }
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    roundRect(g, -len * 0.5, -8, len, 16, 4);
    g.fillStyle = '#2b2438';
    g.fill();
    g.strokeStyle = fl > 0.1 || st.cometDone ? '#fff6dc' : pal.accent;
    g.lineWidth = 2.0;
    g.stroke();
    roundRect(g, -len * 0.5 + 2.5, -5.5, len - 5, 11, 2.8);
    g.fillStyle = fl > 0.15 ? '#fff6dc' : st.cometDone ? '#f2d388' : '#9bb7e0';
    g.fill();
    g.restore();
    SPR_OPTS.flipX = false;
    SPR_OPTS.scaleY = 1;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = false;
    drawSprite(g, tableSprites && tableSprites.comet, mx + 34, my - 36, 40, SPR_OPTS);
  }

  // 7. Nox has followed the ball inside and perches on the orrery frame, upper left
  SPR_OPTS.flipX = false;
  SPR_OPTS.scaleY = 1;
  SPR_OPTS.alpha = 1;
  SPR_OPTS.rot = reducedMotion ? 0 : Math.sin(time * 0.8) * 0.04;
  SPR_OPTS.shadow = true;
  drawSprite(g, tableSprites && tableSprites.owl, 92, 254, 42, SPR_OPTS);
}
