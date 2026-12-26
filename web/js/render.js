// 60 fps layered canvas renderer:
// - Pre-renders static table layer into an offscreen canvas once per table/size.
// - Per frame draws only moving & lit elements (no shadowBlur, no per-frame filters).
// - Caps devicePixelRatio at 2.
// - Gracefully renders a soft painterly vector fallback if field-*.webp is missing.
// - Respects prefers-reduced-motion.

import {
  W,
  H,
  XL,
  XR,
  LANE_X,
  XC,
  LANE_CX,
  ARCH,
  R,
  PIVOTS,
  PLUNGER_TOP,
  PLUNGER_PULL,
  OUT_GUIDE_X,
  OUTLANE_SAVER_Y,
  flipperLine,
  mirrorX,
} from './physics.js';
import { isBallSaverActive } from './game.js';
import { CONSTELLATIONS } from './tables/index.js';
import { t, formatScore } from './i18n.js';

// Tight cabinet bounds inside W x H so phone viewports fill cleanly without large empty bands
const CAB_X0 = 10;
const CAB_X1 = 550;
const CAB_Y0 = 4;
const CAB_Y1 = 998;

/** Compute centered, letterboxed fit for table inside viewport CSS size (cw x ch). */
export function fitTable(cw, ch) {
  const padX = cw <= 500 ? 2 : 10;
  const padY = cw <= 500 ? 3 : 10;
  const cabW = CAB_X1 - CAB_X0;
  const cabH = CAB_Y1 - CAB_Y0;
  const s = Math.max(0.1, Math.min((cw - padX * 2) / cabW, (ch - padY * 2) / cabH));
  const w = W * s;
  const h = H * s;
  const cxCab = (CAB_X0 + CAB_X1) * 0.5;
  const cyCab = (CAB_Y0 + CAB_Y1) * 0.5;
  return {
    s,
    w,
    h,
    x: cw * 0.5 - cxCab * s,
    y: ch * 0.5 - cyCab * s,
  };
}

/** Pre-render a crisp steel ball sphere sprite once (no per-frame radial gradients). */
function createBallSprite() {
  const scale = 3;
  const pad = 4;
  const r = R * scale;
  const size = Math.ceil((r + pad) * 2);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  const grad = g.createRadialGradient(
    cx - r * 0.34,
    cy - r * 0.36,
    r * 0.12,
    cx,
    cy,
    r,
  );
  grad.addColorStop(0, '#fffdf8');
  grad.addColorStop(0.32, '#dde3ec');
  grad.addColorStop(0.75, '#8c99ad');
  grad.addColorStop(1, '#4b5568');

  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fillStyle = grad;
  g.fill();

  // Crisp fixed overhead specular highlight
  g.beginPath();
  g.arc(cx - r * 0.32, cy - r * 0.34, r * 0.24, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255, 255, 255, 0.88)';
  g.fill();

  // Subtle rim outline for contrast on every table background
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(20, 26, 38, 0.42)';
  g.lineWidth = scale;
  g.stroke();

  return { canvas: c, halfDraw: (size * 0.5) / scale };
}

/** Pre-render a soft radial glow sprite once (no per-frame radial gradients). */
function createGlowSprite(innerColor, outerColor) {
  const size = 96;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const half = size * 0.5;
  const grad = g.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0, innerColor);
  grad.addColorStop(1, outerColor);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const staticCanvas = document.createElement('canvas');
  const sctx = staticCanvas.getContext('2d', { alpha: false });
  const rampCanvas = document.createElement('canvas');
  const rctx = rampCanvas.getContext('2d');

  // Pre-rendered sprites (built once, zero per-frame gradient allocations)
  const ballSprite = createBallSprite();
  const lanternGlowSprite = createGlowSprite('rgba(255, 224, 158, 0.62)', 'rgba(244, 181, 88, 0)');
  const warmGlowSprite = createGlowSprite('rgba(255, 236, 188, 0.55)', 'rgba(255, 224, 158, 0)');

  // Image cache for playfield background textures (may be absent while art generates)
  const fieldImages = Object.create(null);

  // Dynamic visual feedback state (fixed pools / small maps to avoid GC spikes)
  const bumperFlash = [0, 0, 0, 0];
  const slingFlash = { left: 0, right: 0 };
  const targetFlash = Object.create(null);
  const floatLabels = [];
  const currentParticles = [];
  for (let i = 0; i < 28; i++) {
    currentParticles.push({
      x: 42 + ((i * 73) % 416),
      y: 195 + ((i * 131) % 335),
      r: 1.8 + (i % 3) * 0.9,
      alpha: 0.25 + (i % 4) * 0.14,
      speed: 42 + (i % 5) * 14,
    });
  }

  let shakeTimer = 0;
  let shakeDir = 0;
  let cw = 390;
  let ch = 844;
  let dpr = 1;
  let fit = fitTable(cw, ch);
  let cachedTableId = null;
  let cachedW = 0;
  let cachedH = 0;
  let reducedMotion = false;

  function setReducedMotion(val) {
    reducedMotion = !!val;
  }

  function loadFieldImage(tableDef) {
    const id = tableDef.id;
    if (fieldImages[id]) return fieldImages[id];
    const rec = { img: null, ready: false };
    fieldImages[id] = rec;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      rec.img = img;
      rec.ready = true;
      // Invalidate static layer so it redraws once with the loaded artwork
      cachedTableId = null;
    };
    img.onerror = () => {
      rec.ready = false;
    };
    img.src = tableDef.fieldImg;
    return rec;
  }

  function resize(width, height) {
    cw = Math.max(1, Math.floor(width));
    ch = Math.max(1, Math.floor(height));
    dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    fit = fitTable(cw, ch);
  }

  function resetVisuals() {
    for (let i = 0; i < bumperFlash.length; i++) bumperFlash[i] = 0;
    slingFlash.left = 0;
    slingFlash.right = 0;
    for (const k of Object.keys(targetFlash)) delete targetFlash[k];
    floatLabels.length = 0;
    shakeTimer = 0;
  }

  /** Draw soft painterly fallback backdrop + table-specific decorative floor motifs onto static layer. */
  function drawStaticPlayfield(game) {
    const def = game.tableDef;
    const pal = def.palette;
    const geo = game.world.geo;
    const imgRec = loadFieldImage(def);

    staticCanvas.width = Math.round(cw * dpr);
    staticCanvas.height = Math.round(ch * dpr);

    sctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Outer letterbox ambient background
    const outerGrad = sctx.createLinearGradient(0, 0, 0, ch);
    outerGrad.addColorStop(0, pal.bgTop);
    outerGrad.addColorStop(0.5, pal.bgMid);
    outerGrad.addColorStop(1, pal.bgBot);
    sctx.fillStyle = outerGrad;
    sctx.fillRect(0, 0, cw, ch);

    sctx.save();
    sctx.translate(fit.x, fit.y);
    sctx.scale(fit.s, fit.s);

    // Cabinet wooden/brass frame hugging outer table walls
    sctx.fillStyle = pal.wood;
    roundRectPath(sctx, CAB_X0, CAB_Y0, CAB_X1 - CAB_X0, CAB_Y1 - CAB_Y0, 24);
    sctx.fill();
    sctx.strokeStyle = pal.woodEdge;
    sctx.lineWidth = 3;
    sctx.stroke();

    // Clip to inner playfield contour (rounded top arch + straight sides)
    sctx.save();
    playfieldClipPath(sctx);
    sctx.clip();

    // Base painterly gradient fallback
    const fieldGrad = sctx.createLinearGradient(0, 0, 0, H);
    fieldGrad.addColorStop(0, pal.bgTop);
    fieldGrad.addColorStop(0.45, pal.bgMid);
    fieldGrad.addColorStop(1, pal.bgBot);
    sctx.fillStyle = fieldGrad;
    sctx.fillRect(0, 0, W, H);

    // Subtle loaded texture (if present in web/img/field-*.webp)
    if (imgRec.ready && imgRec.img) {
      sctx.save();
      sctx.globalAlpha = 0.68;
      // Cover-fit portrait texture cleanly inside playfield bounds
      const iw = imgRec.img.naturalWidth || W;
      const ih = imgRec.img.naturalHeight || H;
      const scale = Math.max(W / iw, H / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      sctx.drawImage(imgRec.img, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
      sctx.restore();
    } else {
      // Painterly vector fallback motifs so each table looks lush even without images
      drawVectorBackdrop(sctx, def);
    }

    // Gentle calm vignette for crystal-clear steel ball readability
    const vig = sctx.createRadialGradient(XC, 460, 120, XC, 480, 520);
    vig.addColorStop(0, 'rgba(0,0,0,0.04)');
    vig.addColorStop(1, pal.vignette);
    sctx.fillStyle = vig;
    sctx.fillRect(0, 0, W, H);

    // Subtle playfield inlaid rings & guides
    drawTableInlays(sctx, def, geo);

    // Shooter lane subtle trough
    sctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
    sctx.fillRect(LANE_X + 4, 240, XR - LANE_X - 8, H - 240);

    // Slingshot filled triangles (static body)
    for (const sl of geo.slings) {
      sctx.beginPath();
      sctx.moveTo(sl.a[0], sl.a[1]);
      sctx.lineTo(sl.b[0], sl.b[1]);
      sctx.lineTo(sl.c[0], sl.c[1]);
      sctx.closePath();
      sctx.fillStyle = pal.slingFill;
      sctx.fill();
      sctx.strokeStyle = pal.wall;
      sctx.lineWidth = 4;
      sctx.lineJoin = 'round';
      sctx.stroke();
    }

    // Lower apron cover (matches open outlane drain slopes)
    sctx.fillStyle = pal.apron;
    sctx.beginPath();
    sctx.moveTo(XL, 850);
    sctx.lineTo(176, 980);
    sctx.lineTo(176, H);
    sctx.lineTo(XL, H);
    sctx.closePath();
    sctx.fill();

    sctx.beginPath();
    sctx.moveTo(LANE_X, 850);
    sctx.lineTo(mirrorX(176), 980);
    sctx.lineTo(mirrorX(176), H);
    sctx.lineTo(LANE_X, H);
    sctx.closePath();
    sctx.fill();

    // Static wall, arch, inlane, guide, and apron strokes
    sctx.lineCap = 'round';
    sctx.lineJoin = 'round';
    for (const s of geo.segs) {
      if (s.kind === 'standTarget' || s.kind === 'dropTarget' || s.kind === 'kicker') continue;
      sctx.beginPath();
      sctx.moveTo(s.a[0], s.a[1]);
      sctx.lineTo(s.b[0], s.b[1]);
      sctx.strokeStyle = s.kind === 'apron' ? pal.woodEdge : pal.wall;
      sctx.lineWidth = s.t * 2;
      sctx.stroke();

      sctx.strokeStyle = pal.wallHighlight;
      sctx.lineWidth = Math.max(1.5, s.t * 0.45);
      sctx.stroke();
    }

    // Static rubber posts
    for (const o of geo.circles) {
      if (o.kind !== 'post') continue;
      sctx.beginPath();
      sctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
      sctx.fillStyle = pal.wallHighlight;
      sctx.fill();
      sctx.strokeStyle = pal.wood;
      sctx.lineWidth = 2;
      sctx.stroke();
      sctx.beginPath();
      sctx.arc(o.x, o.y, o.r * 0.42, 0, Math.PI * 2);
      sctx.fillStyle = pal.accent;
      sctx.fill();
    }

    // Ramp soft floor shadow (drawn underneath playfield balls for depth!)
    for (const ramp of geo.ramps) {
      sctx.save();
      sctx.beginPath();
      for (let i = 0; i < ramp.pts.length; i++) {
        const p = ramp.pts[i];
        if (i === 0) sctx.moveTo(p[0] + 6, p[1] + 10);
        else sctx.lineTo(p[0] + 6, p[1] + 10);
      }
      sctx.strokeStyle = 'rgba(0, 0, 0, 0.24)';
      sctx.lineWidth = ramp.halfWidth * 2;
      sctx.lineCap = 'round';
      sctx.lineJoin = 'round';
      sctx.stroke();
      sctx.restore();
    }

    sctx.restore(); // end playfield clip
    sctx.restore(); // end table transform

    // Pre-render static raised ramps into a dedicated offscreen overlay layer (blitted above layer-0 balls)
    rampCanvas.width = Math.round(cw * dpr);
    rampCanvas.height = Math.round(ch * dpr);
    rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    rctx.clearRect(0, 0, cw, ch);
    rctx.save();
    rctx.translate(fit.x, fit.y);
    rctx.scale(fit.s, fit.s);
    rctx.lineCap = 'round';
    rctx.lineJoin = 'round';
    for (const ramp of geo.ramps) {
      // Subtle translucent deck
      rctx.beginPath();
      for (let i = 0; i < ramp.pts.length; i++) {
        const p = ramp.pts[i];
        if (i === 0) rctx.moveTo(p[0], p[1]);
        else rctx.lineTo(p[0], p[1]);
      }
      rctx.lineWidth = ramp.halfWidth * 1.92;
      rctx.strokeStyle = 'rgba(255, 255, 255, 0.10)';
      rctx.stroke();

      // Static raised wireform rails
      for (const rail of [ramp.leftRail, ramp.rightRail]) {
        rctx.beginPath();
        for (let i = 0; i < rail.length; i++) {
          const p = rail[i];
          if (i === 0) rctx.moveTo(p[0], p[1]);
          else rctx.lineTo(p[0], p[1]);
        }
        rctx.lineWidth = 4.2;
        rctx.strokeStyle = pal.rail;
        rctx.stroke();

        rctx.lineWidth = 1.4;
        rctx.strokeStyle = pal.wallHighlight;
        rctx.stroke();
      }
    }
    rctx.restore();

    cachedTableId = def.id;
    cachedW = cw;
    cachedH = ch;
  }

  function drawVectorBackdrop(g, def) {
    const pal = def.palette;
    if (def.id === 'lantern') {
      // Soft river reflection bands & warm lantern moonlight halo
      const moon = g.createRadialGradient(254, 180, 12, 254, 180, 260);
      moon.addColorStop(0, 'rgba(244, 181, 88, 0.24)');
      moon.addColorStop(0.6, 'rgba(232, 139, 58, 0.08)');
      moon.addColorStop(1, 'rgba(15, 28, 51, 0)');
      g.fillStyle = moon;
      g.fillRect(0, 0, W, H);

      g.strokeStyle = pal.waterLine;
      g.lineWidth = 3;
      for (let y = 440; y < 840; y += 36) {
        g.beginPath();
        g.moveTo(45, y);
        g.bezierCurveTo(160, y - 10, 340, y + 10, 465, y);
        g.stroke();
      }
    } else if (def.id === 'tide') {
      // Soft underwater sunbeams & swaying kelp silhouettes
      const beam = g.createRadialGradient(254, 120, 15, 254, 240, 360);
      beam.addColorStop(0, 'rgba(158, 224, 204, 0.22)');
      beam.addColorStop(1, 'rgba(13, 43, 48, 0)');
      g.fillStyle = beam;
      g.fillRect(0, 0, W, H);

      g.strokeStyle = 'rgba(110, 196, 180, 0.13)';
      g.lineWidth = 14;
      g.lineCap = 'round';
      for (const kx of [95, 195, 315, 420]) {
        g.beginPath();
        g.moveTo(kx, 880);
        g.bezierCurveTo(kx - 22, 720, kx + 24, 560, kx - 8, 430);
        g.stroke();
      }
    } else {
      // Star Atlas observatory rings & subtle starfield
      const nebula = g.createRadialGradient(254, 340, 20, 254, 420, 340);
      nebula.addColorStop(0, 'rgba(155, 183, 224, 0.18)');
      nebula.addColorStop(1, 'rgba(16, 20, 43, 0)');
      g.fillStyle = nebula;
      g.fillRect(0, 0, W, H);

      g.strokeStyle = 'rgba(212, 175, 99, 0.14)';
      g.lineWidth = 1.5;
      for (const rad of [85, 145, 205]) {
        g.beginPath();
        g.arc(254, 555, rad, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = 'rgba(239, 229, 204, 0.35)';
      for (let i = 0; i < 32; i++) {
        const sx = 45 + ((i * 97) % 415);
        const sy = 55 + ((i * 173) % 740);
        g.beginPath();
        g.arc(sx, sy, (i % 3) * 0.6 + 1, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  function drawTableInlays(g, def, geo) {
    const pal = def.palette;
    // Soft directional chevrons pointing into ramps & orbits
    g.fillStyle = pal.accentSoft;
    for (const ramp of geo.ramps) {
      const p0 = ramp.pts[0];
      drawChevron(g, p0[0], p0[1] + 28, 16, -Math.PI * 0.5);
      drawChevron(g, p0[0], p0[1] + 46, 12, -Math.PI * 0.5);
    }
    // Orbit entry arrows
    drawChevron(g, 66, 290, 13, -Math.PI * 0.5);
    drawChevron(g, 444, 290, 13, -Math.PI * 0.5);

    // Subtle brass/wood compass ring in lower center playfield
    g.strokeStyle = pal.accentSoft;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(XC, 560, 74, 0, Math.PI * 2);
    g.stroke();
  }

  function drawChevron(g, x, y, size, ang) {
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.beginPath();
    g.moveTo(size, 0);
    g.lineTo(-size * 0.6, -size * 0.72);
    g.lineTo(-size * 0.25, 0);
    g.lineTo(-size * 0.6, size * 0.72);
    g.closePath();
    g.fill();
    g.restore();
  }

  function playfieldClipPath(g) {
    g.beginPath();
    g.moveTo(XL, H);
    g.lineTo(XL, ARCH.cy);
    g.arc(ARCH.cx, ARCH.cy, ARCH.r, Math.PI, Math.PI * 2, false);
    g.lineTo(XR, H);
    g.closePath();
  }

  function roundRectPath(g, x, y, w, h, r) {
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

  /** Feed frame events from game step into visual flashes & floating labels. */
  function processEvents(events, lang) {
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.kind === 'bumper') {
        bumperFlash[ev.index] = 1;
      } else if (ev.kind === 'sling') {
        slingFlash[ev.side] = 1;
      } else if (ev.kind === 'target' || ev.kind === 'dropTarget') {
        targetFlash[ev.id] = 1;
      } else if (ev.kind === 'nudge' && !reducedMotion) {
        shakeTimer = 0.16;
        shakeDir = ev.dx || 1;
      } else if (ev.kind === 'label') {
        const text = t(lang, ev.key);
        const pts = ev.points > 0 ? ` +${formatScore(ev.points, lang)}` : '';
        const fullText = text + pts;
        const important = !!ev.important;
        ctx.font = important
          ? '600 20px system-ui, -apple-system, sans-serif'
          : '600 16px system-ui, -apple-system, sans-serif';
        const pillW = ctx.measureText(fullText).width + 24;
        floatLabels.push({
          text: fullText,
          pillW,
          x: Math.max(96, Math.min(415, ev.x || XC)),
          y: Math.max(120, Math.min(780, ev.y || 360)),
          age: 0,
          dur: important ? 1.8 : 1.25,
          important,
        });
        if (floatLabels.length > 6) floatLabels.shift();
      }
    }
  }

  function drawRaisedRampsLitOverlay(g, game, time) {
    const def = game.tableDef;
    const pal = def.palette;
    const ts = game.tableState;
    const rampLit =
      (def.id === 'lantern' && ts.multiball) ||
      (def.id === 'tide' && ts.highTide);
    if (!rampLit) return;

    const pulse = reducedMotion ? 0.65 : 0.55 + 0.35 * Math.sin(time * 6);
    for (const ramp of game.world.geo.ramps) {
      const p0 = ramp.pts[0];
      g.globalAlpha = pulse * 0.7;
      g.drawImage(warmGlowSprite, p0[0] - 34, p0[1] - 34, 68, 68);
      g.beginPath();
      g.arc(p0[0], p0[1], ramp.halfWidth + 4, Math.PI, Math.PI * 2);
      g.strokeStyle = pal.warmGlow;
      g.globalAlpha = pulse;
      g.lineWidth = 4;
      g.stroke();
      g.globalAlpha = 1;
    }
  }

  function drawSteelBall(g, b, elevated) {
    const scale = elevated ? 1.07 : 1;
    const rad = R * scale;
    const shadowOff = elevated ? 9 : 3.5;

    // Grounded contact shadow (further offset when elevated on a ramp!)
    g.beginPath();
    g.arc(b.x + shadowOff * 0.7, b.y + shadowOff, rad * 0.96, 0, Math.PI * 2);
    g.fillStyle = elevated ? 'rgba(0, 0, 0, 0.30)' : 'rgba(0, 0, 0, 0.34)';
    g.fill();

    // Blit pre-rendered metallic sphere sprite (zero per-frame gradient allocations)
    const half = ballSprite.halfDraw * scale;
    g.drawImage(ballSprite.canvas, b.x - half, b.y - half, half * 2, half * 2);

    // Subtle rolling reflection band driven by integrated ball spin (overhead highlight stays fixed!)
    const sx = Math.sin(b.spinX * 0.55) * rad * 0.36;
    const sy = Math.sin(b.spinY * 0.55) * rad * 0.36;
    g.beginPath();
    g.arc(b.x + sx, b.y + sy, rad * 0.42, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 255, 255, 0.18)';
    g.fill();
  }

  function drawFlipper(g, side, angle, pal) {
    const L = flipperLine(side, angle);
    const dx = L.q.x - L.p.x;
    const dy = L.q.y - L.p.y;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    g.save();
    g.translate(L.p.x, L.p.y);
    g.rotate(ang);

    // Subtle drop shadow
    g.fillStyle = 'rgba(0, 0, 0, 0.28)';
    g.beginPath();
    g.arc(2, 4, L.r0, Math.PI * 0.5, Math.PI * 1.5);
    g.arc(len + 2, 4, L.r1, -Math.PI * 0.5, Math.PI * 0.5);
    g.closePath();
    g.fill();

    // Outer rubber ring
    g.fillStyle = pal.flipperRubber;
    g.beginPath();
    g.arc(0, 0, L.r0, Math.PI * 0.5, Math.PI * 1.5);
    g.arc(len, 0, L.r1, -Math.PI * 0.5, Math.PI * 0.5);
    g.closePath();
    g.fill();

    // Inner cream/brass flipper bat
    g.fillStyle = pal.flipper;
    g.beginPath();
    g.arc(0, 0, L.r0 - 2.6, Math.PI * 0.5, Math.PI * 1.5);
    g.arc(len, 0, Math.max(2.5, L.r1 - 2.2), -Math.PI * 0.5, Math.PI * 0.5);
    g.closePath();
    g.fill();

    // Pivot cap
    g.beginPath();
    g.arc(0, 0, 4.5, 0, Math.PI * 2);
    g.fillStyle = pal.woodEdge;
    g.fill();

    g.restore();
  }

  function drawTableMechanics(g, game, dt) {
    const def = game.tableDef;
    const pal = def.palette;
    const ts = game.tableState;
    const time = game.world.time;

    if (def.id === 'lantern') {
      // Backboard paper lanterns (3 lanterns showing lock progress!)
      for (let i = 0; i < def.lanterns.length; i++) {
        const pos = def.lanterns[i];
        const lit = ts.multiball || i < ts.lanternsLit;
        if (lit) {
          g.drawImage(lanternGlowSprite, pos.x - 32, pos.y - 32, 64, 64);
        }
        // Lantern oval body
        g.beginPath();
        g.ellipse(pos.x, pos.y, 12, 15, 0, 0, Math.PI * 2);
        g.fillStyle = lit ? pal.bumperB : '#2a3954';
        g.fill();
        g.strokeStyle = lit ? pal.warmGlow : pal.wall;
        g.lineWidth = 2;
        g.stroke();
        // Top & bottom lantern caps
        g.fillStyle = pal.wood;
        g.fillRect(pos.x - 6, pos.y - 17, 12, 3);
        g.fillRect(pos.x - 5, pos.y + 14, 10, 3);
      }
    } else if (def.id === 'tide') {
      // Visible gentle Current flow field particles in the upper playfield!
      const dir = ts.currentDir;
      const cz = def.currentZone;
      g.fillStyle = pal.accent;
      for (let i = 0; i < currentParticles.length; i++) {
        const p = currentParticles[i];
        if (!reducedMotion) {
          p.x += dir * p.speed * dt;
          if (p.x > 466) p.x = 36;
          if (p.x < 36) p.x = 466;
        }
        g.globalAlpha = p.alpha;
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        g.fill();
        // Tiny gentle trail streak showing flow direction
        g.beginPath();
        g.moveTo(p.x, p.y);
        g.lineTo(p.x - dir * 11, p.y);
        g.strokeStyle = pal.accent;
        g.lineWidth = 1.2;
        g.stroke();
      }
      g.globalAlpha = 1;

      // Subtle current direction chevron at upper center
      g.fillStyle = pal.accentSoft;
      drawChevron(g, XC, cz.yMin + 24, 11, dir > 0 ? 0 : Math.PI);

      // Tide meter (3 pearl droplets in center ring)
      for (let i = 0; i < 3; i++) {
        const mx = XC - 28 + i * 28;
        const my = 560;
        const lit = ts.highTide || i < ts.tideLevel;
        g.beginPath();
        g.arc(mx, my, 8.5, 0, Math.PI * 2);
        g.fillStyle = lit ? (ts.highTide ? pal.warmGlow : pal.accent) : 'rgba(255,255,255,0.12)';
        g.fill();
        g.strokeStyle = pal.wallHighlight;
        g.lineWidth = 1.5;
        g.stroke();
      }
    } else if (def.id === 'atlas') {
      // Constellation chart in center playfield (5 lines drawn one by one per orbit!)
      const chart = CONSTELLATIONS[ts.constellationIndex % CONSTELLATIONS.length];
      // Dim blueprint edges
      g.strokeStyle = 'rgba(155, 183, 224, 0.22)';
      g.lineWidth = 1.5;
      for (const [a, b] of chart.edges) {
        const pa = chart.stars[a];
        const pb = chart.stars[b];
        g.beginPath();
        g.moveTo(pa[0], pa[1]);
        g.lineTo(pb[0], pb[1]);
        g.stroke();
      }
      // Lit glowing brass constellation edges
      g.strokeStyle = pal.warmGlow;
      g.lineWidth = 3;
      for (let i = 0; i < ts.constellationLines && i < chart.edges.length; i++) {
        const [a, b] = chart.edges[i];
        const pa = chart.stars[a];
        const pb = chart.stars[b];
        g.beginPath();
        g.moveTo(pa[0], pa[1]);
        g.lineTo(pb[0], pb[1]);
        g.stroke();
      }
      // Star nodes
      for (let i = 0; i < chart.stars.length; i++) {
        const p = chart.stars[i];
        const lit = i <= ts.constellationLines && ts.constellationLines > 0;
        g.beginPath();
        g.arc(p[0], p[1], lit ? 5 : 3.2, 0, Math.PI * 2);
        g.fillStyle = lit ? pal.warmGlow : 'rgba(239, 229, 204, 0.45)';
        g.fill();
      }

      // Mechanical brass spinner on left orbit entrance
      const sp = game.world.geo.spinners[0];
      if (sp) {
        const midX = (sp.x0 + sp.x1) * 0.5;
        const halfW = (sp.x1 - sp.x0) * 0.44;
        const tilt = Math.cos(ts.spinnerAngle);
        const h = Math.max(2, Math.abs(tilt) * 11);
        g.strokeStyle = pal.wall;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(sp.x0, sp.y);
        g.lineTo(sp.x1, sp.y);
        g.stroke();
        g.fillStyle = tilt >= 0 ? pal.accent : pal.bumperB;
        g.fillRect(midX - halfW, sp.y - h * 0.5, halfW * 2, h);
        g.strokeStyle = pal.wallHighlight;
        g.lineWidth = 1.2;
        g.strokeRect(midX - halfW, sp.y - h * 0.5, halfW * 2, h);
      }

      // Sweeping Telescope aiming arrow when ball is held in scoop!
      if (ts.telescopeActive) {
        const sc = game.world.geo.scoops[0];
        const ang = ts.telescopeAngle;
        const len = 132;
        const ex = sc.x + Math.cos(ang) * len;
        const ey = sc.y + Math.sin(ang) * len;

        // Subtle brass aim arc
        g.beginPath();
        g.arc(sc.x, sc.y, 70, sc.aimMin, sc.aimMax);
        g.strokeStyle = 'rgba(212, 175, 99, 0.35)';
        g.lineWidth = 2;
        g.stroke();

        // Sweeping dotted ray & arrowhead
        g.save();
        g.setLineDash([7, 7]);
        g.beginPath();
        g.moveTo(sc.x, sc.y);
        g.lineTo(ex, ey);
        g.strokeStyle = pal.warmGlow;
        g.lineWidth = 3;
        g.stroke();
        g.restore();

        g.fillStyle = pal.warmGlow;
        drawChevron(g, ex, ey, 11, ang);

        // Pulsing ring around scoop
        const pr = sc.r + 6 + (reducedMotion ? 0 : Math.sin(time * 8) * 3);
        g.beginPath();
        g.arc(sc.x, sc.y, pr, 0, Math.PI * 2);
        g.strokeStyle = pal.warmGlow;
        g.lineWidth = 2.5;
        g.stroke();
      }
    }
  }

  function render(game, dt, lang) {
    if (!game) return;
    if (cachedTableId !== game.tableId || cachedW !== cw || cachedH !== ch) {
      drawStaticPlayfield(game);
    }

    // Decay transient visual flashes
    for (let i = 0; i < bumperFlash.length; i++) {
      if (bumperFlash[i] > 0) bumperFlash[i] = Math.max(0, bumperFlash[i] - dt * 5.2);
    }
    if (slingFlash.left > 0) slingFlash.left = Math.max(0, slingFlash.left - dt * 6);
    if (slingFlash.right > 0) slingFlash.right = Math.max(0, slingFlash.right - dt * 6);
    for (const k of Object.keys(targetFlash)) {
      targetFlash[k] = Math.max(0, targetFlash[k] - dt * 5);
      if (targetFlash[k] === 0) delete targetFlash[k];
    }
    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);

    const def = game.tableDef;
    const pal = def.palette;
    const geo = game.world.geo;
    const time = game.world.time;

    // 1. Blit pre-rendered static layer (1 drawImage call!)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(staticCanvas, 0, 0);

    // 2. Transform into table space (with optional gentle nudge shake)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let sx = 0;
    let sy = 0;
    if (shakeTimer > 0 && !reducedMotion) {
      const mag = (shakeTimer / 0.16) * 4;
      sx = Math.sin(shakeTimer * 70) * mag * (shakeDir || 1);
      sy = Math.cos(shakeTimer * 55) * mag * 0.5;
    }

    ctx.save();
    ctx.translate(fit.x + sx, fit.y + sy);
    ctx.scale(fit.s, fit.s);

    // 3. Top rollover lane lights + moving Skill Shot highlight
    for (let i = 0; i < geo.lanes.length; i++) {
      const lane = geo.lanes[i];
      const lx = (lane.x0 + lane.x1) * 0.5;
      const ly = lane.y;
      const lit = game.topLanes[i];
      const isSkill = game.skillActive && game.skillLane === i;

      if (isSkill) {
        const pulse = reducedMotion ? 0.65 : 0.45 + 0.4 * Math.sin(time * 7);
        ctx.beginPath();
        ctx.arc(lx, ly, 16, 0, Math.PI * 2);
        ctx.fillStyle = pal.warmGlow;
        ctx.globalAlpha = pulse * 0.45;
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.beginPath();
      ctx.arc(lx, ly, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = lit || isSkill ? pal.warmGlow : 'rgba(255, 255, 255, 0.12)';
      ctx.fill();
      ctx.strokeStyle = lit || isSkill ? pal.accent : 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 4. Table-specific dynamic mechanics (lanterns, current particles, constellation, spinner, telescope)
    drawTableMechanics(ctx, game, dt);

    // 5. Scoops / saucers
    for (const sc of geo.scoops) {
      if (def.id === 'lantern' && !game.tableState.multiball && (game.tableState.lockBoosted || game.tableState.lanternsLit === 2)) {
        const pulse = reducedMotion ? 0.65 : 0.45 + 0.35 * Math.sin(time * 6);
        ctx.globalAlpha = pulse;
        ctx.drawImage(lanternGlowSprite, sc.x - 34, sc.y - 34, 68, 68);
        ctx.globalAlpha = 1;
      }
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(5, 8, 18, 0.72)';
      ctx.fill();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(sc.x, sc.y, sc.r * 0.55, 0, Math.PI * 2);
      ctx.strokeStyle = pal.accentSoft;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 6. Stand-up targets & Drop targets
    ctx.lineCap = 'round';
    for (const tg of geo.standTargets) {
      const bankState =
        game.tableState.riverLit || game.tableState.coralLit || game.tableState.lensLit || {};
      const lit = !!bankState[tg.id] || (targetFlash[tg.id] || 0) > 0;
      ctx.beginPath();
      ctx.moveTo(tg.a[0], tg.a[1]);
      ctx.lineTo(tg.b[0], tg.b[1]);
      ctx.strokeStyle = lit ? pal.targetLit : pal.targetOff;
      ctx.lineWidth = 11;
      ctx.stroke();
      ctx.strokeStyle = pal.wallHighlight;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    for (const dtg of geo.dropTargets) {
      const dropped = !!game.world.dropTargets[dtg.id];
      ctx.beginPath();
      ctx.moveTo(dtg.a[0], dtg.a[1]);
      ctx.lineTo(dtg.b[0], dtg.b[1]);
      if (dropped) {
        // Recessed slot on playfield floor
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
        ctx.lineWidth = 7;
        ctx.stroke();
      } else {
        ctx.strokeStyle = pal.targetLit;
        ctx.lineWidth = 11;
        ctx.stroke();
        ctx.strokeStyle = pal.wallHighlight;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }

    // 7. Active slingshot rubber faces (flash softly when kicked)
    for (const sl of geo.slings) {
      const f = slingFlash[sl.side] || 0;
      ctx.beginPath();
      ctx.moveTo(sl.a[0], sl.a[1]);
      ctx.lineTo(sl.c[0], sl.c[1]);
      ctx.strokeStyle = f > 0.05 ? pal.warmGlow : pal.flipperRubber;
      ctx.lineWidth = 8 + f * 3;
      ctx.stroke();
    }

    // 8. Pop bumpers (soft layered glow ring + crisp painted cap)
    const bumperCols = [pal.bumperA, pal.bumperB, pal.bumperC];
    for (const o of geo.circles) {
      if (o.kind !== 'bumper') continue;
      const fl = bumperFlash[o.index] || 0;
      const rr = o.r + fl * 3.5;

      // Subtle ambient halo when struck (uses pre-rendered glow sprite)
      if (fl > 0.02) {
        const haloR = rr + 14 * fl;
        ctx.globalAlpha = fl * (reducedMotion ? 0.35 : 0.6);
        ctx.drawImage(warmGlowSprite, o.x - haloR, o.y - haloR, haloR * 2, haloR * 2);
        ctx.globalAlpha = 1;
      }

      // Outer ring
      ctx.beginPath();
      ctx.arc(o.x, o.y, rr, 0, Math.PI * 2);
      ctx.fillStyle = pal.wallHighlight;
      ctx.fill();

      // Painted dome
      ctx.beginPath();
      ctx.arc(o.x, o.y, rr - 3.5, 0, Math.PI * 2);
      ctx.fillStyle = fl > 0.25 ? pal.warmGlow : bumperCols[o.index % bumperCols.length];
      ctx.fill();

      // Inner medallion ring
      ctx.beginPath();
      ctx.arc(o.x, o.y, rr * 0.48, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 9. Outlane saver lights (always on in Calm mode) & Center Ball Save indicator (Classic 8s / multiball)
    if (game.world.outlaneSaver) {
      for (const sxPos of [45, mirrorX(45)]) {
        ctx.beginPath();
        ctx.arc(sxPos, OUTLANE_SAVER_Y, 10, 0, Math.PI * 2);
        ctx.fillStyle = pal.accentSoft;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sxPos, OUTLANE_SAVER_Y, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = pal.warmGlow;
        ctx.fill();
      }
    }

    if (isBallSaverActive(game)) {
      const blink = reducedMotion ? 0.8 : 0.5 + 0.5 * Math.sin(time * 9);
      ctx.globalAlpha = blink;
      ctx.beginPath();
      ctx.arc(XC, 804, 15, 0, Math.PI * 2);
      ctx.fillStyle = pal.accentSoft;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(XC, 804, 7.5, 0, Math.PI * 2);
      ctx.fillStyle = pal.warmGlow;
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // 10. Plunger spring rod in shooter lane
    const plY = PLUNGER_TOP + game.pull * PLUNGER_PULL;
    ctx.strokeStyle = pal.wallHighlight;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(LANE_CX, plY);
    ctx.lineTo(LANE_CX, H - 4);
    ctx.stroke();

    // Spring coils
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 2.4;
    const coils = 6;
    const span = H - 8 - plY;
    ctx.beginPath();
    for (let i = 0; i <= coils; i++) {
      const cy = plY + (span * i) / coils;
      const cx = LANE_CX + (i % 2 === 0 ? -9 : 9);
      if (i === 0) ctx.moveTo(LANE_CX, cy);
      else ctx.lineTo(cx, cy);
    }
    ctx.stroke();

    // Plunger head pad
    ctx.fillStyle = pal.flipper;
    ctx.fillRect(LANE_CX - 12, plY - 3, 24, 6);

    // 11. Flippers
    drawFlipper(ctx, 'left', game.world.flippers.left.a, pal);
    drawFlipper(ctx, 'right', game.world.flippers.right.a, pal);

    // 12. Playfield balls (layer === 0) drawn UNDER the raised ramp rails
    for (let i = 0; i < game.world.balls.length; i++) {
      const b = game.world.balls[i];
      if (b.layer === 0) drawSteelBall(ctx, b, false);
    }

    // 13. Pre-rendered static raised ramp layer (1 drawImage call!) + lightweight lit highlight
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(rampCanvas, Math.round(sx * dpr), Math.round(sy * dpr));
    ctx.restore();
    drawRaisedRampsLitOverlay(ctx, game, time);

    // 14. Elevated ramp balls (layer === 1) drawn ON TOP of the raised ramp rails!
    for (let i = 0; i < game.world.balls.length; i++) {
      const b = game.world.balls[i];
      if (b.layer === 1) drawSteelBall(ctx, b, true);
    }

    // 15. Subtle pull-to-launch hint while ball rests on plunger (positioned clear of slingshots)
    if (game.phase === 'ready' && !game.pulling) {
      const alpha = reducedMotion ? 0.78 : 0.58 + 0.28 * Math.sin(time * 3.2);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(10, 14, 24, 0.65)';
      roundRectPath(ctx, XC - 138, 622, 276, 26, 13);
      ctx.fill();
      ctx.fillStyle = pal.warmGlow;
      ctx.font = '500 14px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t(lang, 'hud.pullHint'), XC, 640);
      ctx.globalAlpha = 1;
    }

    // Star Atlas telescope prompt right above flippers
    if (def.id === 'atlas' && game.tableState.telescopeActive) {
      ctx.fillStyle = pal.warmGlow;
      ctx.font = '600 16px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t(lang, 'hud.aim'), XC, 640);
    }

    // 16. Floating event labels (readable, gentle rise & fade, cached pill widths)
    ctx.textAlign = 'center';
    for (let i = floatLabels.length - 1; i >= 0; i--) {
      const lb = floatLabels[i];
      lb.age += dt;
      if (lb.age >= lb.dur) {
        floatLabels.splice(i, 1);
        continue;
      }
      const p = lb.age / lb.dur;
      const alpha = p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85;
      const rise = reducedMotion ? 0 : p * 36;
      const ly = lb.y - rise;

      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.font = lb.important
        ? '600 20px system-ui, -apple-system, sans-serif'
        : '600 16px system-ui, -apple-system, sans-serif';

      // Soft pill backing using pre-measured width (no per-frame measureText)
      const w = lb.pillW;
      const h = lb.important ? 32 : 26;
      ctx.fillStyle = 'rgba(10, 14, 24, 0.72)';
      roundRectPath(ctx, lb.x - w * 0.5, ly - h * 0.68, w, h, h * 0.5);
      ctx.fill();
      ctx.strokeStyle = pal.accentSoft;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = pal.warmGlow;
      ctx.fillText(lb.text, lb.x, ly + 1);
    }
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  return {
    resize,
    render,
    processEvents,
    resetVisuals,
    setReducedMotion,
    getFit: () => fit,
  };
}
