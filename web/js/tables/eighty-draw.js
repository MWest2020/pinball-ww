// Table-specific Victorian travel-atlas drawing for Table 6: Around the World in 80 Days
// (nl: De reis om de wereld in 80 dagen).
// Warm parchment & sepia map, Reform-Club green & antique brass, steamship red & black,
// deep ocean blue sea routes, and railway-ticket cream (1873 book transport only).
// Story visible on the playfield:
// - 9 round city-stamp inserts arranged in a route ring around the pocket-watch / calendar dial
// - Each stamp carries its 3-letter city code (LON, SUE, BOM, CAL, HKG, YOK, SFO, NYC) and a distinct icon
// - Brass pocket-watch calendar dial shows days used out of 80 + Classic-only high-contrast countdown ring
//   on a dark bezel with numeric seconds inside (never shown in Calm or during Finale)
// - Distinct ocean-blue ring + transport icon at the current leg's target shot (vs amber mission arrows)
// - Victorian railway track (dense wooden sleepers + twin parallel metallic running rails) on the Railway Ramp
// - Kiouni elephant-howdah saucer + 3 brass steam-lock gauges
// - Reform Club green baize whist card-table targets (spade/heart/diamond pips)
// - Passepartout's 3 detour drop targets (Yokohama circus, Medicine Bow bridge, Shanghai typhoon)
// - Detective Fix peering sprite wandering across 3 distant, rail-clear spots
// - Paddle-wheel / brass steam-vent pop bumpers
// - Reform Club emerald & railway-ticket cream lower third
// Zero per-frame gradients or shadowBlur (all glows via pre-rendered sprites).

import { W, H, XL, LANE_X, XC, ARCH } from '../physics.js';
import { drawApronCameo, drawSprite } from './common.js';
import {
  TOTAL_JOURNEY_DAYS,
  KIOUNI_FOLLOWUP_SEC,
  RING_CITY_COUNT,
  MAP_CENTRE,
  STAMP_POSITIONS,
  FIX_IDS,
  DETOUR_IDS,
  TICKET_IDS,
  TRAIN_VIADUCT_Y,
  TRAIN_X_MIN,
  TRAIN_X_MAX,
  TRAIN_HITS_REQUIRED,
  CARRIAGE_LUGGAGE_IDS,
  CARRIAGE_FIX_IDS,
  getCurrentLegDef,
} from './eighty.js';

// Pre-allocated sprite option objects & carriage lamp specs (zero per-frame allocations)
const SPR_OPTS = { flipX: false, alpha: 1, rot: 0, shadow: true };
const SPR_NO_SHADOW = Object.freeze({ shadow: false });
const SPR_SHADOW = Object.freeze({ shadow: true });
const FIX_FLIP_HYST = 18; // deadband (table units) so Detective Fix does not jitter-flip as ball crosses his x
const CARRIAGE_LAMPS = Object.freeze([
  Object.freeze({ x: XC - 72, y: 660, field: 'ticketDone', sym: 'T' }),
  Object.freeze({ x: XC - 24, y: 650, field: 'luggageDone', sym: 'L' }),
  Object.freeze({ x: XC + 24, y: 650, field: 'fixDone', sym: 'F' }),
  Object.freeze({ x: XC + 72, y: 660, field: 'whistDone', sym: '♠' }),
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

/** Draw mahogany & antique brass Victorian travel-trunk outer cabinet frame. */
export function drawEightyCabinetFrame(g, bounds, pal) {
  const { x0, y0, x1, y1 } = bounds;
  const grad = g.createLinearGradient(x0, y0, x1, y1);
  grad.addColorStop(0, '#4f3522');
  grad.addColorStop(0.5, '#332215');
  grad.addColorStop(1, '#20150d');
  g.fillStyle = grad;
  roundRect(g, x0, y0, x1 - x0, y1 - y0, 24);
  g.fill();

  // Polished Victorian brass rim
  g.strokeStyle = pal.woodEdge;
  g.lineWidth = 3.4;
  g.stroke();

  // Railway-ticket cream inner pin-line
  g.strokeStyle = 'rgba(243, 231, 204, 0.34)';
  g.lineWidth = 1.2;
  roundRect(g, x0 + 3.5, y0 + 3.5, x1 - x0 - 7, y1 - y0 - 7, 21);
  g.stroke();

  // Brass leather-trunk corner brackets & rivets
  for (const [rx, ry] of [
    [x0 + 14, y0 + 16],
    [x1 - 14, y0 + 16],
    [x0 + 14, y1 - 16],
    [x1 - 14, y1 - 16],
  ]) {
    g.beginPath();
    g.arc(rx, ry, 4.0, 0, Math.PI * 2);
    g.fillStyle = pal.brass;
    g.fill();
    g.beginPath();
    g.arc(rx, ry, 1.6, 0, Math.PI * 2);
    g.fillStyle = '#24180e';
    g.fill();
  }
}

/** Draw cover-fitted image inside W x H playfield. */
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
 * Draw the progressive Victorian travel-poster stage background with a soft cross-fade
 * (instant when fadeAlpha >= 1) and a gentle darkening overlay only as much as needed for readability.
 */
export function drawEightyStageBackdrop(g, def, fromImg, toImg, fadeAlpha = 1) {
  const alpha = Math.max(0, Math.min(1, fadeAlpha));
  // Warm parchment base fallback when images are still lazy-loading
  g.fillStyle = def.palette.bgMid || '#b5a589';
  g.fillRect(0, 0, W, H);

  if (fromImg && alpha < 0.999) {
    drawCoverImage(g, fromImg, 1);
  }
  if (toImg) {
    drawCoverImage(g, toImg, fromImg && alpha < 0.999 ? alpha : 1);
  }

  // Gentle darkening veil — just enough so steel ball, brass rails & lit inserts stay crisp
  g.fillStyle = 'rgba(20, 15, 10, 0.16)';
  g.fillRect(0, 0, W, H);
}

/** Draw static Victorian travel-atlas chart overlay lines (drawn on staticCanvas over the stage backdrop). */
export function drawEightyStaticBackdrop(g, def, imgRec, transparentBase = false) {
  const pal = def.palette;

  if (!transparentBase) {
    // Warm parchment base undercoat matching brightened field-eighty.webp
    const baseGrad = g.createLinearGradient(0, 0, 0, H);
    baseGrad.addColorStop(0, '#cfc1a4');
    baseGrad.addColorStop(0.38, '#bdb095');
    baseGrad.addColorStop(0.74, '#a69a83');
    baseGrad.addColorStop(1, '#8c816d');
    g.fillStyle = baseGrad;
    g.fillRect(0, 0, W, H);

    if (imgRec && imgRec.ready && imgRec.img) {
      drawCoverImage(g, imgRec.img, 0.96);
    }

    // Light warm sunlit paper glaze (keeps map reading clearly as warm parchment!)
    const warmMap = g.createRadialGradient(XC, 380, 30, XC, 420, 420);
    warmMap.addColorStop(0, 'rgba(255, 240, 206, 0.14)');
    warmMap.addColorStop(0.65, 'rgba(244, 224, 182, 0.06)');
    warmMap.addColorStop(1, 'rgba(42, 32, 20, 0.06)');
    g.fillStyle = warmMap;
    g.fillRect(0, 0, W, H);
  }

  // Fine engraved brass meridian & latitude atlas grid lines
  g.save();
  g.strokeStyle = 'rgba(104, 82, 54, 0.14)';
  g.lineWidth = 1.0;
  for (let ly = 140; ly <= 640; ly += 84) {
    g.beginPath();
    g.moveTo(XL + 10, ly);
    g.quadraticCurveTo(XC, ly - 10, LANE_X - 10, ly);
    g.stroke();
  }
  for (const mx of [118, 186, 254, 322, 390]) {
    g.beginPath();
    g.moveTo(mx, 56);
    g.lineTo(mx, 660);
    g.stroke();
  }

  // Deep ocean-blue curved shipping-route arcs flanking the Steamer Orbit (left) and Date Line (right)
  g.strokeStyle = 'rgba(34, 96, 134, 0.34)';
  g.lineWidth = 12;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(ARCH.cx, ARCH.cy, 224, Math.PI * 1.03, Math.PI * 1.24);
  g.stroke();
  g.beginPath();
  g.arc(ARCH.cx, ARCH.cy, 224, Math.PI * 1.72, Math.PI * 1.94);
  g.stroke();

  // Dashed Victorian chart shipping route lines inside the ocean-blue channels
  g.strokeStyle = 'rgba(250, 242, 224, 0.42)';
  g.lineWidth = 1.6;
  g.setLineDash([6, 6]);
  g.beginPath();
  g.arc(ARCH.cx, ARCH.cy, 224, Math.PI * 1.03, Math.PI * 1.24);
  g.stroke();
  g.beginPath();
  g.arc(ARCH.cx, ARCH.cy, 224, Math.PI * 1.72, Math.PI * 1.94);
  g.stroke();
  g.setLineDash([]);

  // Engraved 180th Meridian ("Date Line") vertical dashed brass-and-blue seam on the right orbit mouth
  g.strokeStyle = 'rgba(42, 118, 158, 0.46)';
  g.lineWidth = 2.0;
  g.setLineDash([5, 5]);
  g.beginPath();
  g.moveTo(454, 212);
  g.lineTo(454, 334);
  g.stroke();
  g.setLineDash([]);
  g.restore();

  // Very gentle edge vignette so warm parchment stays luminous while ball & rails stay crisp
  const vig = g.createRadialGradient(XC, 460, 175, XC, 480, 540);
  vig.addColorStop(0, 'rgba(24, 18, 10, 0)');
  vig.addColorStop(1, pal.vignette);
  g.fillStyle = vig;
  g.fillRect(0, 0, W, H);
}

/** Pre-rendered centre Journey Map parchment medallion + Reform-Club green & brass lower third. */
export function drawEightyCentreArt(g, pal) {
  const { x: cx, y: cy, ringR, dialR } = MAP_CENTRE;

  // --- REFORM CLUB GREEN & BRASS LOWER THIRD (distinct from all 5 other tables) ---
  g.save();
  const baizeTop = 648;
  g.beginPath();
  g.moveTo(XL, baizeTop + 10);
  g.lineTo(148, baizeTop - 10);
  g.lineTo(2 * XC - 148, baizeTop - 10);
  g.lineTo(LANE_X, baizeTop + 10);
  g.lineTo(LANE_X, H);
  g.lineTo(XL, H);
  g.closePath();

  const clubGrad = g.createLinearGradient(0, baizeTop - 10, 0, H);
  clubGrad.addColorStop(0, 'rgba(28, 68, 50, 0.58)');
  clubGrad.addColorStop(0.55, 'rgba(20, 50, 38, 0.68)');
  clubGrad.addColorStop(1, 'rgba(15, 34, 26, 0.78)');
  g.fillStyle = clubGrad;
  g.fill();

  // Subtle brass double-fillet wainscoting trim along the Reform Club baize edge
  g.beginPath();
  g.moveTo(XL + 6, baizeTop + 10);
  g.lineTo(148, baizeTop - 10);
  g.lineTo(2 * XC - 148, baizeTop - 10);
  g.lineTo(LANE_X - 6, baizeTop + 10);
  g.strokeStyle = 'rgba(207, 161, 76, 0.64)';
  g.lineWidth = 2.6;
  g.stroke();

  // Subtle brass diamond inlay corner motifs on the Reform Club baize flanks
  g.strokeStyle = 'rgba(243, 231, 204, 0.16)';
  g.lineWidth = 1.2;
  for (const bx of [96, 2 * XC - 96]) {
    g.beginPath();
    g.moveTo(bx, 712);
    g.lineTo(bx + 10, 724);
    g.lineTo(bx, 736);
    g.lineTo(bx - 10, 724);
    g.closePath();
    g.stroke();
  }
  g.restore();

  // --- CENTRE VICTORIAN JOURNEY MAP & BRASS POCKET-WATCH DIAL MEDALLION ---
  g.save();
  // Warm parchment-and-ocean outer map plate behind the 8 unique city stamps
  const plateR = ringR + 23;
  const plateGrad = g.createRadialGradient(cx, cy, dialR * 0.5, cx, cy, plateR);
  plateGrad.addColorStop(0, 'rgba(28, 62, 86, 0.66)'); // deep ocean blue core
  plateGrad.addColorStop(0.62, 'rgba(64, 50, 34, 0.58)'); // warm sepia atlas ring
  plateGrad.addColorStop(1, 'rgba(34, 25, 17, 0.68)');
  g.beginPath();
  g.arc(cx, cy, plateR, 0, Math.PI * 2);
  g.fillStyle = plateGrad;
  g.fill();

  // Double antique brass atlas bezel
  g.strokeStyle = 'rgba(207, 161, 76, 0.68)';
  g.lineWidth = 2.4;
  g.stroke();
  g.beginPath();
  g.arc(cx, cy, plateR - 6, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(243, 231, 204, 0.24)';
  g.lineWidth = 1.0;
  g.stroke();

  // Engraved dotted globe route circle connecting all 9 city stamps
  g.beginPath();
  g.arc(cx, cy, ringR, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(243, 231, 204, 0.30)';
  g.lineWidth = 2.0;
  g.setLineDash([5, 5]);
  g.stroke();
  g.setLineDash([]);

  // Subtle 16-point compass rose hairlines between calendar dial and stamp ring
  g.strokeStyle = 'rgba(207, 161, 76, 0.22)';
  g.lineWidth = 1.0;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * (dialR + 9), cy + Math.sin(a) * (dialR + 9));
    g.lineTo(cx + Math.cos(a) * (ringR - 15), cy + Math.sin(a) * (ringR - 15));
    g.stroke();
  }

  // Pocket-watch crown loop sitting atop the brass calendar dial
  g.beginPath();
  g.arc(cx, cy - dialR - 10, 5.0, Math.PI, Math.PI * 2);
  g.strokeStyle = pal.brass;
  g.lineWidth = 2.0;
  g.stroke();
  g.restore();
}

/** Pre-rendered static lower apron railway-ticket cream borders & brass railway sleepers on inlanes. */
export function drawEightyStaticFeatures(g, def, geo) {
  const pal = def.palette;
  g.save();

  // 1. Railway-ticket cream perforated ticket-stub trim on the lower Reform-Club apron
  g.strokeStyle = 'rgba(243, 231, 204, 0.42)';
  g.lineWidth = 2.0;
  g.setLineDash([7, 4]);
  g.beginPath();
  g.moveTo(XL + 12, 868);
  g.lineTo(68, 916);
  g.lineTo(124, 956);
  g.lineTo(162, 984);
  g.moveTo(LANE_X - 12, 868);
  g.lineTo(2 * XC - 68, 916);
  g.lineTo(2 * XC - 124, 956);
  g.lineTo(2 * XC - 162, 984);
  g.stroke();
  g.setLineDash([]);

  // Brass trunk studs on the stepped apron corners
  g.fillStyle = pal.brass;
  for (const [bx, by] of [
    [46, 914],
    [98, 954],
    [2 * XC - 46, 914],
    [2 * XC - 98, 954],
  ]) {
    g.beginPath();
    g.arc(bx, by, 3.2, 0, Math.PI * 2);
    g.fill();
  }

  // 2. Miniature brass railway sleepers drawn along the straight inlane tracks
  if (geo && geo.segs) {
    g.strokeStyle = 'rgba(207, 161, 76, 0.46)';
    g.lineWidth = 2.0;
    for (const s of geo.segs) {
      if (s.kind !== 'inlane') continue;
      const dx = s.b[0] - s.a[0];
      const dy = s.b[1] - s.a[1];
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const steps = Math.max(2, Math.floor(len / 11));
      for (let k = 1; k < steps; k++) {
        const u = k / steps;
        const mx = s.a[0] + dx * u;
        const my = s.a[1] + dy * u;
        g.beginPath();
        g.moveTo(mx - nx * 4.5, my - ny * 4.5);
        g.lineTo(mx + nx * 4.5, my + ny * 4.5);
        g.stroke();
      }
    }
  }

  // 3. Faint sepia detective shoe-print marks for Detective Fix's 3 watchpoints (never dark holes/burn marks!)
  for (const tg of geo.standTargets) {
    if (tg.bank !== 'detectiveFix') continue;
    const mx = (tg.a[0] + tg.b[0]) * 0.5;
    const my = (tg.a[1] + tg.b[1]) * 0.5;
    g.save();
    g.translate(mx, my);
    g.fillStyle = 'rgba(78, 58, 38, 0.16)';
    for (const [ox, oy, rot] of [[-4.5, -2.5, -0.2], [4.5, 2.5, 0.15]]) {
      g.save();
      g.translate(ox, oy);
      g.rotate(rot);
      g.beginPath();
      g.ellipse(0, -1.8, 2.2, 3.6, 0, 0, Math.PI * 2);
      g.ellipse(0, 3.0, 1.7, 1.6, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    }
    g.restore();
  }

  g.restore();
}

/** Sample a polyline evenly by arc length for railway sleepers & continuous running rails. */
function sampleTrackEvenly(pts, spacing) {
  const out = [];
  if (!pts || pts.length < 2) return out;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = cum[cum.length - 1];
  if (total < 1) return out;
  const count = Math.max(4, Math.floor(total / spacing));
  for (let k = 0; k <= count; k++) {
    const dist = (k / count) * total;
    let idx = 0;
    while (idx < cum.length - 2 && cum[idx + 1] < dist) idx++;
    const segLen = Math.max(1e-4, cum[idx + 1] - cum[idx]);
    const u = (dist - cum[idx]) / segLen;
    const x = pts[idx][0] + (pts[idx + 1][0] - pts[idx][0]) * u;
    const y = pts[idx][1] + (pts[idx + 1][1] - pts[idx][1]) * u;
    const dx = pts[idx + 1][0] - pts[idx][0];
    const dy = pts[idx + 1][1] - pts[idx][1];
    const d = Math.hypot(dx, dy) || 1;
    out.push({ x, y, nx: -dy / d, ny: dx / d });
  }
  return out;
}

/** Draw the Railway Ramp trestle as true Victorian railway track: dense wooden sleepers + twin running rails. */
export function drawEightyRampsOverlay(rctx, def, geo) {
  const pal = def.palette;
  const ramp = geo && geo.ramps && geo.ramps[0];
  if (!ramp || !ramp.pts || ramp.pts.length < 2) return;

  const halfW = ramp.halfWidth || 27;
  const sleeperHalf = halfW - 3.5; // wooden sleepers extend slightly outside the running rails
  const railOff = halfW - 9.0; // twin inner running rails set inside the guard wireforms
  const samples = sampleTrackEvenly(ramp.pts, 9.5);

  rctx.save();
  rctx.lineCap = 'butt';
  rctx.lineJoin = 'round';

  // 1. Subtle longitudinal dark timber trestle stringers under the running rails
  for (const sign of [-1, 1]) {
    rctx.beginPath();
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const rx = s.x + s.nx * (railOff * sign);
      const ry = s.y + s.ny * (railOff * sign);
      if (i === 0) rctx.moveTo(rx, ry);
      else rctx.lineTo(rx, ry);
    }
    rctx.strokeStyle = 'rgba(26, 16, 9, 0.56)';
    rctx.lineWidth = 6.2;
    rctx.stroke();
  }

  // 2. Dense creosote-timber railway sleepers spaced every ~9.5 u (reads as track, never a ladder!)
  for (let i = 1; i < samples.length - 1; i++) {
    const s = samples[i];
    const x0 = s.x - s.nx * sleeperHalf;
    const y0 = s.y - s.ny * sleeperHalf;
    const x1 = s.x + s.nx * sleeperHalf;
    const y1 = s.y + s.ny * sleeperHalf;

    // Contact shadow beneath each wooden tie
    rctx.beginPath();
    rctx.moveTo(x0 + 1.2, y0 + 1.8);
    rctx.lineTo(x1 + 1.2, y1 + 1.8);
    rctx.strokeStyle = 'rgba(10, 6, 3, 0.52)';
    rctx.lineWidth = 4.2;
    rctx.stroke();

    // Rich dark timber sleeper body
    rctx.beginPath();
    rctx.moveTo(x0, y0);
    rctx.lineTo(x1, y1);
    rctx.strokeStyle = '#4a2f1b';
    rctx.lineWidth = 3.6;
    rctx.stroke();

    // Subtle warm wood-grain top bevel
    rctx.strokeStyle = 'rgba(154, 114, 70, 0.55)';
    rctx.lineWidth = 1.0;
    rctx.stroke();
  }

  // 3. Twin parallel gleaming steel-brass running rails sitting ON TOP of the sleepers!
  rctx.lineCap = 'round';
  for (const sign of [-1, 1]) {
    const traceRunningRail = (ox = 0, oy = 0) => {
      rctx.beginPath();
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const rx = s.x + s.nx * (railOff * sign) + ox;
        const ry = s.y + s.ny * (railOff * sign) + oy;
        if (i === 0) rctx.moveTo(rx, ry);
        else rctx.lineTo(rx, ry);
      }
    };
    // Rail flange / iron base
    traceRunningRail(0.6, 0.8);
    rctx.strokeStyle = 'rgba(14, 10, 7, 0.78)';
    rctx.lineWidth = 3.6;
    rctx.stroke();

    // Polished Victorian steel-brass rail web
    traceRunningRail(0, 0);
    rctx.strokeStyle = '#c8c2b4';
    rctx.lineWidth = 2.2;
    rctx.stroke();

    // Crisp metallic top glint along the rail head
    traceRunningRail(-0.4, -0.4);
    rctx.strokeStyle = '#fff9ec';
    rctx.lineWidth = 0.85;
    rctx.stroke();
  }

  // 4. Tiny brass tie-plate fasteners where sleepers meet the twin running rails (every 2nd sleeper)
  rctx.fillStyle = pal.brass;
  for (let i = 2; i < samples.length - 1; i += 2) {
    const s = samples[i];
    for (const sign of [-1, 1]) {
      const rx = s.x + s.nx * (railOff * sign);
      const ry = s.y + s.ny * (railOff * sign);
      rctx.fillRect(rx - 1.5, ry - 1.5, 3.0, 3.0);
    }
  }

  // 5. Brass trestle bridge arch crest badge at the apex of the Railway Ramp
  const apexIdx = Math.floor(ramp.pts.length * 0.36);
  const ap = ramp.pts[apexIdx] || [134, 184];
  rctx.beginPath();
  rctx.arc(ap[0], ap[1], 11, 0, Math.PI * 2);
  rctx.fillStyle = pal.steamBlack;
  rctx.fill();
  rctx.strokeStyle = pal.brass;
  rctx.lineWidth = 2.2;
  rctx.stroke();
  // Miniature spoked locomotive wheel inside crest
  rctx.strokeStyle = pal.warmGlow;
  rctx.lineWidth = 1.2;
  rctx.beginPath();
  rctx.arc(ap[0], ap[1], 6.5, 0, Math.PI * 2);
  rctx.stroke();
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI;
    rctx.beginPath();
    rctx.moveTo(ap[0] - Math.cos(a) * 6.5, ap[1] - Math.sin(a) * 6.5);
    rctx.lineTo(ap[0] + Math.cos(a) * 6.5, ap[1] + Math.sin(a) * 6.5);
    rctx.stroke();
  }
  rctx.restore();
}

/** Draw paddle-wheel / brass steam-vent pop bumper body. */
export function drawEightyBumperBody(g, pal, baseCol, index, cx, cy, rr, fl) {
  // Outer brass paddle-wheel rim with 8 paddle-blade notches
  g.beginPath();
  g.arc(cx, cy, rr, 0, Math.PI * 2);
  g.fillStyle = pal.steamBlack;
  g.fill();
  g.strokeStyle = fl > 0.2 ? pal.warmGlow : pal.brass;
  g.lineWidth = 2.6;
  g.stroke();

  // 8 radiating brass paddle-wheel spokes
  g.strokeStyle = fl > 0.2 ? '#fff8df' : pal.brass;
  g.lineWidth = 2.0;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + index * 0.22;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * (rr * 0.34), cy + Math.sin(a) * (rr * 0.34));
    g.lineTo(cx + Math.cos(a) * (rr - 2.2), cy + Math.sin(a) * (rr - 2.2));
    g.stroke();
  }

  // Enamel inner wheel ring (steamship red, antique brass, or Reform-Club green)
  g.beginPath();
  g.arc(cx, cy, rr * 0.58, 0, Math.PI * 2);
  g.fillStyle = fl > 0.2 ? pal.warmGlow : baseCol;
  g.fill();
  g.strokeStyle = pal.parchment;
  g.lineWidth = 1.5;
  g.stroke();

  // Central brass steam-vent cap stud
  g.beginPath();
  g.arc(cx, cy, rr * 0.24, 0, Math.PI * 2);
  g.fillStyle = fl > 0.15 ? '#ffffff' : pal.brass;
  g.fill();
}

/** Return true if a stamp/leg icon maps to one of the 4 illustrated transport sprites. */
function isTransportSpriteIcon(icon) {
  return icon === 'train' || icon === 'steamer' || icon === 'elephant' || icon === 'sledge';
}

/** Draw one of the 4 illustrated 1873 book transport sprites (train, steamer, elephant, sledge). */
function drawTransportSprite(g, icon, x, y, tableSprites, scale = 1) {
  if (!tableSprites) return false;
  let rec = null;
  let baseH = 14;
  if (icon === 'train') {
    rec = tableSprites.train;
    baseH = 10.5;
  } else if (icon === 'steamer') {
    rec = tableSprites.steamer;
    baseH = 12;
  } else if (icon === 'elephant') {
    rec = tableSprites.elephant;
    baseH = 19;
  } else if (icon === 'sledge') {
    rec = tableSprites.sledge;
    baseH = 19;
  }
  return drawSprite(g, rec, x, y, baseH * scale, SPR_NO_SHADOW);
}

/** Draw non-vehicle geometric city-stamp emblems (clock, pagoda, meridian, bell). */
function drawCityEmblem(g, icon, x, y, col, scale = 1) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.fillStyle = col;
  g.strokeStyle = col;
  g.lineWidth = 1.25;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  if (icon === 'clock') {
    // Reform Club / Big Ben departure pocket watch
    g.beginPath();
    g.arc(0, 0.5, 5.2, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(0, 0.5);
    g.lineTo(0, -3.0);
    g.moveTo(0, 0.5);
    g.lineTo(2.8, 1.8);
    g.stroke();
    g.fillRect(-1.5, -6.2, 3.0, 1.4);
  } else if (icon === 'pagoda') {
    // Yokohama curved harbour gate / pavilion
    g.beginPath();
    g.moveTo(-6.2, -2.8);
    g.quadraticCurveTo(0, -5.2, 6.2, -2.8);
    g.stroke();
    g.fillRect(-4.4, -1.6, 8.8, 1.6);
    g.fillRect(-3.6, -1.2, 1.6, 6.2);
    g.fillRect(2.0, -1.2, 1.6, 6.2);
  } else if (icon === 'meridian') {
    // San Francisco Pacific globe & bold 180th Meridian line
    g.beginPath();
    g.arc(0, 0, 5.4, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.moveTo(0, -5.4);
    g.lineTo(0, 5.4);
    g.moveTo(-5.4, 0);
    g.lineTo(5.4, 0);
    g.stroke();
    g.beginPath();
    g.ellipse(0, 0, 2.6, 5.4, 0, 0, Math.PI * 2);
    g.stroke();
  } else {
    // London return chime bell
    g.beginPath();
    g.moveTo(-4.6, 3.0);
    g.quadraticCurveTo(-4.2, -4.4, 0, -5.0);
    g.quadraticCurveTo(4.2, -4.4, 4.6, 3.0);
    g.closePath();
    g.fill();
    g.beginPath();
    g.arc(0, 4.4, 1.4, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** Draw Kiouni Scoop saucer on the right with illustrated elephant sprite & 3 brass steam-lock gauges. */
export function drawEightySaucer(g, sc, ts, time, reducedMotion, pal, sprites, tableSprites = null) {
  const pulse = reducedMotion ? 0.68 : 0.48 + 0.36 * Math.sin(time * 4.4);
  if (ts.locks >= 2 && !ts.fullSteamMultiball) {
    g.globalAlpha = pulse * 0.85;
    g.drawImage(sprites.warm, sc.x - 36, sc.y - 36, 72, 72);
    g.globalAlpha = 1;
  }

  // Mahogany & brass saucer surround
  g.beginPath();
  g.arc(sc.x, sc.y, sc.r + 4, 0, Math.PI * 2);
  g.fillStyle = pal.wood;
  g.fill();
  g.strokeStyle = pal.brass;
  g.lineWidth = 2.2;
  g.stroke();

  // Deep Reform-Club emerald basin (kept uncovered so the saucer opening reads clearly)
  g.beginPath();
  g.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
  g.fillStyle = '#122920';
  g.fill();
  g.strokeStyle = ts.fullSteamMultiball ? pal.warmGlow : pal.parchment;
  g.lineWidth = 2.4;
  g.stroke();

  g.beginPath();
  g.arc(sc.x, sc.y, sc.r * 0.58, 0, Math.PI * 2);
  g.fillStyle = 'rgba(7, 16, 12, 0.78)';
  g.fill();
  g.strokeStyle = 'rgba(207, 161, 76, 0.45)';
  g.lineWidth = 1.3;
  g.stroke();

  // Illustrated Kiouni elephant sprite standing cleanly beside the saucer (outside the saucer opening)
  drawSprite(g, tableSprites && tableSprites.elephant, sc.x - 45, sc.y - 6, 34, SPR_SHADOW);

  // 3 brass steam-lock gauge portholes curving beneath Kiouni Scoop
  for (let i = 0; i < 3; i++) {
    const lx = sc.x - 19 + i * 19;
    const ly = sc.y + sc.r + 14;
    const lit = ts.fullSteamMultiball || i < ts.locks;
    if (lit) {
      g.globalAlpha = 0.64;
      g.drawImage(sprites.warm, lx - 14, ly - 14, 28, 28);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(lx, ly, 5.2, 0, Math.PI * 2);
    g.fillStyle = lit ? pal.warmGlow : 'rgba(14, 12, 9, 0.78)';
    g.fill();
    g.strokeStyle = lit ? pal.steamRed : 'rgba(207, 161, 76, 0.52)';
    g.lineWidth = 1.6;
    g.stroke();
  }
}

/** Draw Reform Club whist card-table targets + illustrated Reform Club facade vignette. */
export function drawEightyReformTargets(
  g,
  standTargets,
  reformLit,
  targetFlash,
  pal,
  sprites,
  tableSprites = null,
  missions = null,
) {
  let hasReform = false;
  let allLit = true;
  for (let i = 0; i < standTargets.length; i++) {
    const tg = standTargets[i];
    if (tg.bank !== 'reformClub') continue;
    hasReform = true;
    if (!reformLit || !reformLit[tg.id]) allLit = false;
  }
  if (!hasReform) return;

  // Illustrated Reform Club architectural vignette on the open Reform Club baize (clear of the railway return track)
  const isWagerRank = !!(missions && missions.phase === 'active' && missions.rankIndex === 0);
  if (isWagerRank || allLit) {
    g.globalAlpha = allLit ? 0.65 : 0.36;
    g.drawImage(sprites.warm, 240 - 34, 728 - 28, 68, 56);
    g.globalAlpha = 1;
  }
  drawSprite(g, tableSprites && tableSprites.reformClub, 240, 728, 44, SPR_SHADOW);

  const suits = ['♠', '♥', '♦'];
  let suitIdx = 0;
  g.save();
  for (let i = 0; i < standTargets.length; i++) {
    const tg = standTargets[i];
    if (tg.bank !== 'reformClub') continue;
    const lit = !!(reformLit && reformLit[tg.id]);
    const fl = (targetFlash && targetFlash[tg.id]) || 0;
    const mx = (tg.a[0] + tg.b[0]) * 0.5;
    const my = (tg.a[1] + tg.b[1]) * 0.5;
    const dx = tg.b[0] - tg.a[0];
    const dy = tg.b[1] - tg.a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    // Whist card-suit insert in front of each target
    const ix = mx + 22;
    const iy = my;
    if (lit || fl > 0.05) {
      g.globalAlpha = Math.max(lit ? 0.68 : 0, fl * 0.9);
      g.drawImage(sprites.warm, ix - 20, iy - 20, 40, 40);
      g.globalAlpha = 1;
    }
    roundRect(g, ix - 7, iy - 10, 14, 20, 3);
    g.fillStyle = lit || fl > 0.1 ? pal.parchment : 'rgba(18, 42, 30, 0.80)';
    g.fill();
    g.strokeStyle = lit ? pal.brass : 'rgba(207, 161, 76, 0.45)';
    g.lineWidth = 1.5;
    g.stroke();

    g.fillStyle = suitIdx === 0 ? (lit ? '#1c1b19' : pal.parchment) : pal.steamRed;
    g.font = '700 11px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(suits[suitIdx % 3], ix, iy + 0.5);
    suitIdx++;

    // Chunky mahogany & baize card-table target pad
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    roundRect(g, -len * 0.5 + 2.5, -9 + 3.5, len, 18, 4.5);
    g.fillStyle = 'rgba(0, 0, 0, 0.36)';
    g.fill();

    roundRect(g, -len * 0.5, -9, len, 18, 4.5);
    g.fillStyle = pal.clubGreen;
    g.fill();
    g.strokeStyle = pal.brass;
    g.lineWidth = 1.8;
    g.stroke();

    roundRect(g, -len * 0.5 + 2.4, -6.6, len - 4.8, 13.2, 3.2);
    g.fillStyle = fl > 0.15 ? '#fff8df' : lit ? pal.warmGlow : pal.parchment;
    g.fill();

    // Inner brass card-table trim stripe
    roundRect(g, -len * 0.28, -2.5, len * 0.56, 5, 2.2);
    g.fillStyle = lit || fl > 0.1 ? pal.steamRed : pal.clubGreen;
    g.fill();
    g.restore();
  }
  g.restore();
}

/** Draw Passepartout's 3 Detour drop targets (Yokohama circus, Medicine Bow bridge, Shanghai typhoon). */
export function drawEightyDetourTargets(g, dropTargets, droppedMap, targetFlash, pal, sprites) {
  const targets = dropTargets.filter((dt) => dt.bank === 'detours');
  if (!targets.length) return;

  const icons = ['circus', 'bridge', 'typhoon'];
  g.save();
  for (let i = 0; i < targets.length; i++) {
    const dt = targets[i];
    const dropped = !!(droppedMap && droppedMap[dt.id]);
    const fl = (targetFlash && targetFlash[dt.id]) || 0;
    const mx = (dt.a[0] + dt.b[0]) * 0.5;
    const my = (dt.a[1] + dt.b[1]) * 0.5;
    const dx = dt.b[0] - dt.a[0];
    const dy = dt.b[1] - dt.a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    // Detour ticket insert to the left of each drop target
    const ix = mx - 24;
    const iy = my;
    if (dropped || fl > 0.05) {
      g.globalAlpha = Math.max(dropped ? 0.68 : 0, fl * 0.88);
      g.drawImage(sprites.warm, ix - 18, iy - 18, 36, 36);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(ix, iy, 9.5, 0, Math.PI * 2);
    g.fillStyle = dropped ? pal.warmGlow : 'rgba(18, 14, 10, 0.72)';
    g.fill();
    g.strokeStyle = dropped ? pal.steamRed : pal.brass;
    g.lineWidth = 1.6;
    g.stroke();

    // Miniature detour emblem inside each ticket insert
    const ic = dropped ? '#2a1d12' : pal.parchment;
    g.strokeStyle = ic;
    g.fillStyle = ic;
    g.lineWidth = 1.2;
    if (icons[i] === 'circus') {
      // Yokohama circus pavilion peak
      g.beginPath();
      g.moveTo(ix - 5, iy + 3.5);
      g.lineTo(ix, iy - 4.5);
      g.lineTo(ix + 5, iy + 3.5);
      g.closePath();
      g.stroke();
    } else if (icons[i] === 'bridge') {
      // Medicine Bow railway trestle bridge
      g.beginPath();
      g.moveTo(ix - 5.5, iy - 1.5);
      g.lineTo(ix + 5.5, iy - 1.5);
      g.moveTo(ix - 3.5, iy - 1.5);
      g.lineTo(ix - 4.5, iy + 4.5);
      g.moveTo(ix + 3.5, iy - 1.5);
      g.lineTo(ix + 4.5, iy + 4.5);
      g.stroke();
    } else {
      // Shanghai typhoon sea swells
      g.beginPath();
      g.moveTo(ix - 5, iy - 2);
      g.quadraticCurveTo(ix, iy - 4, ix + 5, iy - 2);
      g.moveTo(ix - 5, iy + 2.5);
      g.quadraticCurveTo(ix, iy + 0.5, ix + 5, iy + 2.5);
      g.stroke();
    }

    // Drop target physical body
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    if (dropped) {
      roundRect(g, -len * 0.5, -5.5, len, 11, 3.5);
      g.fillStyle = 'rgba(10, 8, 6, 0.78)';
      g.fill();
      g.strokeStyle = 'rgba(207, 161, 76, 0.30)';
      g.lineWidth = 1.4;
      g.stroke();
    } else {
      roundRect(g, -len * 0.5 + 2.5, -9 + 3.5, len, 18, 4.5);
      g.fillStyle = 'rgba(0, 0, 0, 0.36)';
      g.fill();
      roundRect(g, -len * 0.5, -9, len, 18, 4.5);
      g.fillStyle = pal.wood;
      g.fill();
      g.strokeStyle = pal.brass;
      g.lineWidth = 1.7;
      g.stroke();
      roundRect(g, -len * 0.5 + 2.4, -6.6, len - 4.8, 13.2, 3.2);
      g.fillStyle = fl > 0.15 ? '#fff7dc' : pal.steamRed;
      g.fill();
      roundRect(g, -len * 0.30, -2.8, len * 0.60, 5.6, 2.4);
      g.fillStyle = pal.parchment;
      g.fill();
    }
    g.restore();
  }
  g.restore();
}

/** Draw the upper-field 3-target "Ticket" drop bank (cream railway-ticket stubs with brass punch inserts). */
export function drawEightyTicketTargets(g, dropTargets, droppedMap, targetFlash, pal, sprites) {
  const targets = dropTargets.filter((dt) => dt.bank === 'tickets');
  if (!targets.length) return;

  g.save();
  for (let i = 0; i < targets.length; i++) {
    const dt = targets[i];
    const dropped = !!(droppedMap && droppedMap[dt.id]);
    const fl = (targetFlash && targetFlash[dt.id]) || 0;
    const mx = (dt.a[0] + dt.b[0]) * 0.5;
    const my = (dt.a[1] + dt.b[1]) * 0.5;
    const dx = dt.b[0] - dt.a[0];
    const dy = dt.b[1] - dt.a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    // Outward normal facing downward toward the lower playfield
    let nx = -dy / (len || 1);
    let ny = dx / (len || 1);
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
    }

    // Small round ticket-punch insert in front of each target
    const ix = mx + nx * 18;
    const iy = my + ny * 18;
    if (dropped || fl > 0.05) {
      g.globalAlpha = Math.max(dropped ? 0.65 : 0, fl * 0.85);
      g.drawImage(sprites.warm, ix - 15, iy - 15, 30, 30);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(ix, iy, 6.2, 0, Math.PI * 2);
    g.fillStyle = dropped ? pal.warmGlow : 'rgba(18, 14, 10, 0.72)';
    g.fill();
    g.strokeStyle = dropped ? pal.brass : 'rgba(207, 161, 76, 0.55)';
    g.lineWidth = 1.4;
    g.stroke();

    // Physical railway-ticket drop target body
    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    if (dropped) {
      roundRect(g, -len * 0.5, -4.5, len, 9, 3);
      g.fillStyle = 'rgba(10, 8, 6, 0.76)';
      g.fill();
      g.strokeStyle = 'rgba(207, 161, 76, 0.30)';
      g.lineWidth = 1.2;
      g.stroke();
    } else {
      roundRect(g, -len * 0.5 + 2, -8 + 3, len, 16, 3.8);
      g.fillStyle = 'rgba(0, 0, 0, 0.34)';
      g.fill();
      roundRect(g, -len * 0.5, -8, len, 16, 3.8);
      g.fillStyle = pal.wood;
      g.fill();
      g.strokeStyle = pal.brass;
      g.lineWidth = 1.6;
      g.stroke();
      roundRect(g, -len * 0.5 + 2.2, -5.8, len - 4.4, 11.6, 2.5);
      g.fillStyle = fl > 0.15 ? '#fff8df' : pal.parchment;
      g.fill();
      // Cream ticket crimson punch stripe
      g.fillStyle = pal.steamRed;
      g.fillRect(-len * 0.32, -1.6, len * 0.64, 3.2);
    }
    g.restore();
  }
  g.restore();
}

/** Draw Detective Fix's wandering stand-up target using the peering fix sprite (flipped to face the ball's side). */
export function drawEightyFixTarget(
  g,
  standTargets,
  ts,
  targetFlash,
  time,
  reducedMotion,
  pal,
  sprites,
  tableSprites = null,
  balls = null,
  visState = null,
) {
  const activeId = FIX_IDS[ts.fixPos] || FIX_IDS[0];
  const tg = standTargets.find((x) => x.id === activeId);
  if (!tg) return;

  const mx = (tg.a[0] + tg.b[0]) * 0.5;
  const my = (tg.a[1] + tg.b[1]) * 0.5;
  const dx = tg.b[0] - tg.a[0];
  const dy = tg.b[1] - tg.a[1];
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  const fl = (targetFlash && targetFlash[tg.id]) || 0;
  const pulse = reducedMotion ? 0.65 : 0.45 + 0.35 * Math.sin(time * 4.8);

  g.save();
  // Soft brass warrant glow behind Detective Fix's active spot
  g.globalAlpha = Math.max(pulse * 0.55, fl * 0.9);
  g.drawImage(sprites.warm, mx - 28, my - 28, 56, 56);
  g.globalAlpha = 1;

  // Physical stand-up target housing
  g.save();
  g.translate(mx, my);
  g.rotate(ang);
  roundRect(g, -len * 0.5 + 2, -7.5 + 3, len, 15, 4.0);
  g.fillStyle = 'rgba(0, 0, 0, 0.36)';
  g.fill();
  roundRect(g, -len * 0.5, -7.5, len, 15, 4.0);
  g.fillStyle = pal.steamBlack;
  g.fill();
  g.strokeStyle = fl > 0.1 ? '#fff7d4' : pal.brass;
  g.lineWidth = 2.0;
  g.stroke();
  roundRect(g, -len * 0.5 + 2.5, -5.2, len - 5, 10.4, 2.8);
  g.fillStyle = fl > 0.15 ? '#fff7dc' : '#3a4a5e';
  g.fill();
  g.restore();
  g.restore();

  // Determine nearest active ball side with hysteresis so Fix does not jitter-flip as the ball crosses mx;
  // sprite-fix peers LEFT by default, so flipX=true when facing right
  let ballX = null;
  if (balls && balls.length) {
    let bestD2 = Infinity;
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!b) continue;
      const d2 = (b.x - mx) * (b.x - mx) + (b.y - my) * (b.y - my);
      if (d2 < bestD2) {
        bestD2 = d2;
        ballX = b.x;
      }
    }
  }
  let faceRight;
  if (visState) {
    if (visState.eightyFixPos !== ts.fixPos || typeof visState.eightyFixFaceRight !== 'boolean') {
      visState.eightyFixPos = ts.fixPos;
      visState.eightyFixFaceRight = ballX !== null ? ballX > mx : mx < XC;
    }
    if (ballX !== null) {
      if (ballX > mx + FIX_FLIP_HYST) visState.eightyFixFaceRight = true;
      else if (ballX < mx - FIX_FLIP_HYST) visState.eightyFixFaceRight = false;
    }
    faceRight = visState.eightyFixFaceRight;
  } else {
    faceRight = ballX !== null ? ballX > mx : mx < XC;
  }
  const isTightSpot = activeId === 'FX2';
  SPR_OPTS.flipX = faceRight;
  SPR_OPTS.alpha = 1;
  SPR_OPTS.rot = 0;
  SPR_OPTS.shadow = true;
  drawSprite(g, tableSprites && tableSprites.fix, mx, my - (isTightSpot ? 4 : 10), isTightSpot ? 46 : 56, SPR_OPTS);
}

/**
 * Draw the active Journey Leg cue as an unmistakable ocean-blue glowing ring + the leg's transport sprite
 * right at the target shot — visually distinct from the amber Rank Mission arrows!
 */
export function drawEightyLegCue(g, game, time, reducedMotion, sprites, tableSprites = null) {
  const ts = game.tableState;
  const ms = game.missions;
  if (!ts || (ms && ms.phase === 'finale')) return;

  const stop = getCurrentLegDef(ts);
  const shotsToCue = [ts.currentLegShot];
  if (stop && stop.altShots && ts.legStep === 0) {
    for (const alt of stop.altShots) {
      if (!shotsToCue.includes(alt)) shotsToCue.push(alt);
    }
  }
  const transport = ts.currentLegTransport || 'train';
  const ramp0 = game.world.geo.ramps && game.world.geo.ramps[0];
  const sc0 = game.world.geo.scoops && game.world.geo.scoops[0];
  const pulse = reducedMotion ? 0.78 : 0.56 + 0.36 * Math.sin(time * 4.2);
  const oceanSpr = sprites.sea || sprites.warm;

  for (let si = 0; si < shotsToCue.length; si++) {
    const shot = shotsToCue[si];
    let tx = ramp0 ? ramp0.pts[0][0] : 212;
    let ty = ramp0 ? ramp0.pts[0][1] + 34 : 434;
    let ringAround = null;
    let icon = transport;

    if (shot === 'railwayRamp') {
      tx = ramp0 ? ramp0.pts[0][0] : 212;
      ty = ramp0 ? ramp0.pts[0][1] + 34 : 434;
    } else if (shot === 'steamerOrbit') {
      tx = 56;
      ty = 374;
    } else if (shot === 'dateLine') {
      tx = 456;
      ty = 354;
    } else if (shot === 'kiouniScoop') {
      const sx = sc0 ? sc0.x : 384;
      const sy = sc0 ? sc0.y : 610;
      tx = sx;
      ty = sy - 38;
      ringAround = { x: sx, y: sy, r: 28 };
    } else if (shot === 'detours') {
      tx = 432;
      ty = 408;
    } else if (shot === 'expressLane') {
      tx = 378;
      ty = 278;
      icon = 'train';
    } else if (shot === 'tickets') {
      tx = 270;
      ty = 398;
    } else {
      continue;
    }

    g.save();
    g.globalAlpha = pulse * (si === 0 ? 0.82 : 0.62);
    g.drawImage(oceanSpr, tx - 28, ty - 28, 56, 56);
    g.globalAlpha = 1;

    if (ringAround) {
      const rPulse = ringAround.r + (reducedMotion ? 0 : Math.sin(time * 5.2) * 2.5);
      g.beginPath();
      g.arc(ringAround.x, ringAround.y, rPulse, 0, Math.PI * 2);
      g.strokeStyle = '#4ec5e8';
      g.lineWidth = 3.0;
      g.globalAlpha = 0.55 + pulse * 0.4;
      g.stroke();
      g.globalAlpha = 1;
    }

    const rOuter = si === 0 ? 15.5 : 12.5;
    const rInner = si === 0 ? 13.0 : 10.2;
    g.beginPath();
    g.arc(tx, ty, rOuter, 0, Math.PI * 2);
    g.strokeStyle = '#4ec5e8';
    g.lineWidth = si === 0 ? 2.8 : 2.2;
    g.globalAlpha = 0.65 + pulse * 0.35;
    g.stroke();
    g.globalAlpha = 1;

    g.beginPath();
    g.arc(tx, ty, rInner, 0, Math.PI * 2);
    g.fillStyle = '#0f2f45';
    g.fill();
    g.strokeStyle = '#c8f0ff';
    g.lineWidth = 1.2;
    g.stroke();

    drawTransportSprite(g, icon, tx, ty, tableSprites, si === 0 ? 1.0 : 0.80);
    g.restore();
  }

  // Distinct glowing boarding beacon at the Railway Ramp entrance when "Board the train" is lit!
  if (ts.boardTrainLit && ramp0) {
    const bx = ramp0.pts[0][0];
    const by = ramp0.pts[0][1] + 6;
    g.save();
    g.globalAlpha = 0.55 + pulse * 0.42;
    g.drawImage(oceanSpr, bx - 34, by - 34, 68, 68);
    g.globalAlpha = 1;

    g.beginPath();
    g.arc(bx, by, 21 + (reducedMotion ? 0 : Math.sin(time * 5.8) * 2.2), 0, Math.PI * 2);
    g.strokeStyle = '#4ec5e8';
    g.lineWidth = 2.8;
    g.stroke();

    // Crisp upward double-chevron pointing onto the railway trestle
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
    g.restore();
  }
}

/** Draw all Eighty Days dynamic playfield features per frame (zero per-frame gradients or shadowBlur). */
export function drawEightyDynamic(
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
  const { x: cx, y: cy, ringR, dialR } = MAP_CENTRE;
  const pulse = reducedMotion ? 0.78 : 0.56 + 0.36 * Math.sin(time * 4.6);
  const isFinale = !!(ms && ms.phase === 'finale');
  const inLondonCelebrate = !isFinale && ts.londonCelebration > 0;

  // 1. Calm warm golden glow during Full Steam Multiball (the Henrietta burning her woodwork for fuel)
  if (ts.fullSteamMultiball) {
    const warmPulse = reducedMotion ? 0.36 : 0.28 + 0.16 * Math.sin(time * 2.8);
    g.globalAlpha = warmPulse;
    g.drawImage(sprites.lantern, cx - 122, cy - 122, 244, 244);
    g.globalAlpha = 1;
  }

  // 2. Illuminated golden route arc connecting stamped cities around the 8-city Journey Map ring
  // Uses ts.finaleStampsLit (1 stamp per Finale jackpot) during Finale!
  const stampedCount = isFinale
    ? Math.max(1, Math.min(RING_CITY_COUNT, ts.finaleStampsLit || 1))
    : inLondonCelebrate
      ? RING_CITY_COUNT
      : Math.min(RING_CITY_COUNT, ts.currentStop);
  if (stampedCount > 1 || inLondonCelebrate) {
    g.save();
    const startA = STAMP_POSITIONS[0].angle;
    const span =
      inLondonCelebrate || (isFinale && (ts.finaleStampsLit || 0) >= RING_CITY_COUNT)
        ? Math.PI * 2
        : ((stampedCount - 1) / RING_CITY_COUNT) * Math.PI * 2;
    g.beginPath();
    g.arc(cx, cy, ringR, startA, startA + span);
    g.strokeStyle = isFinale || inLondonCelebrate ? pal.warmGlow : pal.brass;
    g.lineWidth = 4.2;
    g.lineCap = 'round';
    g.stroke();
    g.restore();
  }

  // 3. The 8 unique City Stamp inserts around the Journey Map ring (London shown ONCE at 12 o'clock as start & finish!)
  for (let i = 0; i < RING_CITY_COUNT; i++) {
    const sp = STAMP_POSITIONS[i];
    const isLondonReturnLeg = i === 0 && !isFinale && !inLondonCelebrate && ts.currentStop === RING_CITY_COUNT;
    const stamped = isFinale
      ? i < Math.max(1, Math.min(RING_CITY_COUNT, ts.finaleStampsLit || 1))
      : i === 0
        ? !!(ts.stamps[0] || ts.stamps[RING_CITY_COUNT])
        : !!ts.stamps[i];
    const isDest = !isFinale && !inLondonCelebrate && (i === ts.currentStop || isLondonReturnLeg);
    // Sea leg (Rangoon/Tankadere): use the steamer sprite (land-yacht sledge stays Nebraska-only; vector-free)
    const rawIcon =
      i === 0 && (isLondonReturnLeg || inLondonCelebrate || ts.stamps[RING_CITY_COUNT])
        ? STAMP_POSITIONS[RING_CITY_COUNT].stampIcon
        : sp.stampIcon || sp.transport;
    const stampIcon = rawIcon === 'schooner' ? sp.transport : rawIcon;

    if (stamped || isDest) {
      g.globalAlpha = isDest ? pulse * 0.88 : 0.52;
      g.drawImage(isDest ? (sprites.sea || sprites.warm) : sprites.warm, sp.x - 23, sp.y - 23, 46, 46);
      g.globalAlpha = 1;
    }

    // Round Victorian passport-stamp insert
    g.beginPath();
    g.arc(sp.x, sp.y, isDest ? 13.8 : 12.2, 0, Math.PI * 2);
    g.fillStyle = isDest
      ? '#163c54'
      : stamped
        ? '#d9ae54'
        : 'rgba(18, 22, 26, 0.86)';
    g.fill();
    g.strokeStyle = isDest
      ? '#4ec5e8'
      : stamped
        ? pal.parchment
        : 'rgba(207, 161, 76, 0.52)';
    g.lineWidth = isDest ? 2.5 : 1.5;
    g.stroke();

    // Inner postal-cancellation ring on stamped cities
    if (stamped && !isDest) {
      g.beginPath();
      g.arc(sp.x, sp.y, 9.2, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(42, 26, 14, 0.42)';
      g.lineWidth = 1.0;
      g.stroke();
    }

    // Distinct transport sprite or geometric city emblem drawn crisply in the stamp centre!
    if (isTransportSpriteIcon(stampIcon)) {
      drawTransportSprite(g, stampIcon, sp.x, sp.y - 2.0, tableSprites, isDest ? 0.78 : 0.68);
    } else {
      const iconCol = isDest ? '#eaf8ff' : stamped ? '#26180d' : 'rgba(243, 231, 204, 0.66)';
      drawCityEmblem(g, stampIcon, sp.x, sp.y - 2.0, iconCol, isDest ? 0.94 : 0.84);
    }

    // Crisp 3-letter city code badge (LON, SUE, BOM, CAL, HKG, YOK, SFO, NYC) at lower rim of stamp!
    roundRect(g, sp.x - 12.5, sp.y + 6.4, 25, 9.6, 4.2);
    g.fillStyle = isDest ? '#0d2638' : stamped ? '#2a1d11' : 'rgba(12, 10, 8, 0.88)';
    g.fill();
    g.strokeStyle = isDest ? '#4ec5e8' : stamped ? pal.brass : 'rgba(207, 161, 76, 0.44)';
    g.lineWidth = 1.0;
    g.stroke();

    g.fillStyle = isDest ? '#eefaff' : stamped ? '#fff4d6' : 'rgba(243, 231, 204, 0.78)';
    g.font = '800 7.5px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(sp.code, sp.x, sp.y + 11.4);
  }

  // 4. THE BRASS POCKET-WATCH / CALENDAR DIAL in the centre of the Journey Map
  {
    const daysShown = Math.max(0, Math.floor(ts.daysUsed || 0));
    const dayFrac = Math.min(1, daysShown / TOTAL_JOURNEY_DAYS);
    const showLegClock =
      game.mode === 'classic' &&
      !isFinale &&
      (ts.legComboTimer !== null || (ts.legTimer !== null && ts.legDuration > 0));

    // Subtle celebration halo when a city is stamped
    if (ts.stampCelebration > 0 || inLondonCelebrate) {
      g.globalAlpha = Math.min(0.8, Math.max(ts.stampCelebration, ts.londonCelebration) * 0.5);
      g.drawImage(sprites.warm, cx - 56, cy - 56, 112, 112);
      g.globalAlpha = 1;
    }

    // Dark high-contrast outer bezel track surrounding the pocket-watch face
    g.beginPath();
    g.arc(cx, cy, dialR + 4.5, 0, Math.PI * 2);
    g.strokeStyle = '#15110d';
    g.lineWidth = 7.8;
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, dialR + 8.6, 0, Math.PI * 2);
    g.strokeStyle = pal.brass;
    g.lineWidth = 1.5;
    g.stroke();

    // Pocket-watch cream enamel dial face & antique brass inner bezel
    g.beginPath();
    g.arc(cx, cy, dialR, 0, Math.PI * 2);
    g.fillStyle = '#f3e7cc';
    g.fill();
    g.strokeStyle = pal.brass;
    g.lineWidth = 2.6;
    g.stroke();

    // Inner dial track ring
    g.beginPath();
    g.arc(cx, cy, dialR - 5.2, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(94, 70, 48, 0.34)';
    g.lineWidth = 1.1;
    g.stroke();

    // 8 major 10-day ticks around the 80-day dial
    g.strokeStyle = '#3b2b1d';
    g.lineWidth = 1.3;
    for (let k = 0; k < 8; k++) {
      const a = -Math.PI * 0.5 + (k / 8) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * (dialR - 9.8), cy + Math.sin(a) * (dialR - 9.8));
      g.lineTo(cx + Math.cos(a) * (dialR - 5.4), cy + Math.sin(a) * (dialR - 5.4));
      g.stroke();
    }

    // Days-used progress arc around the inner enamel dial (deep ocean blue if <= 80, steamship red if > 80)
    if (dayFrac > 0) {
      g.beginPath();
      g.arc(cx, cy, dialR - 7.8, -Math.PI * 0.5, -Math.PI * 0.5 + dayFrac * Math.PI * 2);
      g.strokeStyle = daysShown > TOTAL_JOURNEY_DAYS ? pal.steamRed : pal.oceanBlue;
      g.lineWidth = 3.2;
      g.lineCap = 'round';
      g.stroke();
    }

    // Pocket-watch brass hand pointing to current day out of 80
    const handAng = -Math.PI * 0.5 + dayFrac * Math.PI * 2;
    g.strokeStyle = 'rgba(184, 60, 50, 0.72)';
    g.lineWidth = 1.8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(handAng) * (dialR - 13), cy + Math.sin(handAng) * (dialR - 13));
    g.stroke();

    // CLASSIC MODE ONLY: high-contrast countdown ring on the dark bezel + numeric seconds inside!
    // (Steady color shift to crimson-coral in last 5 s — NO flashing; never shown in Calm or Finale!)
    if (showLegClock) {
      const isCombo = ts.legComboTimer !== null;
      const activeSec = isCombo ? ts.legComboTimer : ts.legTimer;
      const activeDur = isCombo ? KIOUNI_FOLLOWUP_SEC : ts.legDuration;
      const legFrac = Math.max(0, Math.min(1, activeSec / Math.max(1, activeDur)));
      const lowTime = activeSec <= 5.0;
      const secNum = Math.max(1, Math.ceil(activeSec));
      const ringCol = lowTime ? '#ff5c4d' : isCombo ? '#ffd15c' : '#4ec5e8';

      g.beginPath();
      g.arc(cx, cy, dialR + 4.5, -Math.PI * 0.5, -Math.PI * 0.5 + legFrac * Math.PI * 2);
      g.strokeStyle = ringCol;
      g.lineWidth = 5.4;
      g.lineCap = 'round';
      g.stroke();

      // Upper day counter ("12/80")
      g.fillStyle = '#241910';
      g.font = '700 11.5px system-ui, -apple-system, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(`${daysShown}/${TOTAL_JOURNEY_DAYS}`, cx, cy - 8.5);

      // High-contrast numeric seconds pill ("18s" / "4s") inside lower watch face
      roundRect(g, cx - 18, cy + 2.5, 36, 15.5, 7.5);
      g.fillStyle = '#15110d';
      g.fill();
      g.strokeStyle = ringCol;
      g.lineWidth = 1.4;
      g.stroke();

      g.fillStyle = lowTime ? '#ff9388' : '#f7f1e1';
      g.font = '800 11.5px system-ui, -apple-system, sans-serif';
      g.fillText(`${secNum}s`, cx, cy + 10.6);
    } else {
      // Calm mode (or Finale): clean centered day counter, NO seconds!
      g.fillStyle = '#241910';
      g.font = '700 13px system-ui, -apple-system, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(`${daysShown}/${TOTAL_JOURNEY_DAYS}`, cx, cy + 2);
    }

    // Quiet ocean-blue meridian jewel at 12-o'clock crown once Date Line twist is banked for London
    if (ts.dateLineBanked && !ts.dateLineRevealed) {
      g.beginPath();
      g.arc(cx, cy - dialR - 4.5, 3.2, 0, Math.PI * 2);
      g.fillStyle = '#4ec5e8';
      g.fill();
    }

    // Warm golden jewel at 6-o'clock bezel when a Wager Win has armed the Finale shortcut
    if (ts.finaleShortcutLit) {
      g.beginPath();
      g.arc(cx, cy + dialR + 4.5, 3.4, 0, Math.PI * 2);
      g.fillStyle = pal.warmGlow;
      g.fill();
      g.strokeStyle = pal.brass;
      g.lineWidth = 1.1;
      g.stroke();
    }
  }

  // 5. Upper Express Lane brass chevrons & 3-pip Connection combo gauge (Steamer -> Railway -> Date Line)
  {
    // Express Lane upward brass chevrons at x=378, y=262..294
    g.save();
    for (let k = 0; k < 2; k++) {
      const cyE = 294 - k * 20;
      g.beginPath();
      g.moveTo(378, cyE - 7);
      g.lineTo(387, cyE + 3);
      g.lineTo(378, cyE - 1);
      g.lineTo(369, cyE + 3);
      g.closePath();
      g.fillStyle = k === 0 ? 'rgba(207, 161, 76, 0.72)' : 'rgba(250, 232, 184, 0.85)';
      g.fill();
    }

    // 3-step Connection orbit combo pips nestled cleanly between top lanes & pop bumpers (x=256, y=230)
    const connStep = ts.connectionStep || 0;
    for (let i = 0; i < 3; i++) {
      const px = 242 + i * 14;
      const py = 230;
      const lit = i < connStep;
      const armed = i === connStep && connStep > 0;
      if (lit || armed) {
        g.globalAlpha = lit ? 0.72 : pulse * 0.85;
        g.drawImage(sprites.warm, px - 13, py - 13, 26, 26);
        g.globalAlpha = 1;
      }
      g.beginPath();
      g.arc(px, py, 4.4, 0, Math.PI * 2);
      g.fillStyle = lit ? pal.warmGlow : armed ? '#4ec5e8' : 'rgba(18, 15, 11, 0.72)';
      g.fill();
      g.strokeStyle = lit || armed ? pal.brass : 'rgba(207, 161, 76, 0.45)';
      g.lineWidth = 1.3;
      g.stroke();
    }
    g.restore();
  }

  // 6. On-board story characters (all small, playfield art layer under balls & ramps, never covering shots!)
  // 6a. Passepartout runs a short way along the Journey Map route each time a leg is stamped (reduced motion: stationary)
  if (visState) {
    const legsNow = ts.legsCompleted || 0;
    if (visState.eightyLastLegs < 0) {
      visState.eightyLastLegs = legsNow;
    } else if (legsNow > visState.eightyLastLegs) {
      visState.eightyLastLegs = legsNow;
      const stampedIdx = inLondonCelebrate
        ? 0
        : (ts.currentStop - 1 + RING_CITY_COUNT) % RING_CITY_COUNT;
      visState.eightyPassStartAng = STAMP_POSITIONS[stampedIdx].angle;
      visState.eightyPassTimer = 2.0;
    }
    if (visState.eightyPassTimer > 0) {
      visState.eightyPassTimer = Math.max(0, visState.eightyPassTimer - Math.max(0, dt));
      const u = 1 - visState.eightyPassTimer / 2.0;
      const runAng = reducedMotion
        ? visState.eightyPassStartAng
        : visState.eightyPassStartAng + u * 0.56;
      const trackR = ringR - 15;
      const px = cx + Math.cos(runAng) * trackR;
      const py = cy + Math.sin(runAng) * trackR;
      const tangentX = -Math.sin(runAng);
      SPR_OPTS.flipX = tangentX < 0;
      SPR_OPTS.alpha = reducedMotion ? 1 : Math.min(1, visState.eightyPassTimer / 0.35);
      SPR_OPTS.rot = 0;
      SPR_OPTS.shadow = true;
      drawSprite(g, tableSprites && tableSprites.passepartout, px, py, 36, SPR_OPTS);
    }

    // 6b. Phileas Fogg stands beside the Reform Club on the green baize when a rank starts (clear of railway return track)
    const phaseNow = ms ? ms.phase : '';
    const rankNow = ms ? ms.rankIndex : -1;
    const cycleNow = ms ? ms.cycle : -1;
    if (
      phaseNow === 'active' &&
      (visState.eightyLastRank !== rankNow ||
        visState.eightyLastPhase !== phaseNow ||
        visState.eightyLastCycle !== cycleNow)
    ) {
      visState.eightyFoggTimer = 3.6;
    }
    visState.eightyLastRank = rankNow;
    visState.eightyLastPhase = phaseNow;
    visState.eightyLastCycle = cycleNow;
    if (visState.eightyFoggTimer > 0) {
      visState.eightyFoggTimer = Math.max(0, visState.eightyFoggTimer - Math.max(0, dt));
      SPR_OPTS.flipX = false;
      SPR_OPTS.alpha = reducedMotion ? 1 : Math.min(1, visState.eightyFoggTimer / 0.4);
      SPR_OPTS.rot = 0;
      SPR_OPTS.shadow = true;
      drawSprite(g, tableSprites && tableSprites.fogg, 282, 729, 52, SPR_OPTS);
    }
  } else if (ts.stampCelebration > 0) {
    // Fallback when drawEightyDynamic is called standalone without visState
    const stampedIdx = inLondonCelebrate
      ? 0
      : (ts.currentStop - 1 + RING_CITY_COUNT) % RING_CITY_COUNT;
    const a = STAMP_POSITIONS[stampedIdx].angle;
    SPR_OPTS.flipX = -Math.sin(a) < 0;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = true;
    drawSprite(g, tableSprites && tableSprites.passepartout, cx + Math.cos(a) * (ringR - 15), cy + Math.sin(a) * (ringR - 15), 36, SPR_OPTS);
  }

  // 6c. Princess Aouda appears near Kiouni & saucer during the India leg (stop 3: Calcutta)
  if (ts.currentStop === 3 && !isFinale && !inLondonCelebrate) {
    drawSprite(g, tableSprites && tableSprites.aouda, 366, 564, 44, SPR_SHADOW);
  }

  // 7. Detective Fix wandering stand-up target (peering fix sprite flipped with hysteresis to face the ball)
  drawEightyFixTarget(
    g,
    game.world.geo.standTargets,
    ts,
    targetFlash,
    time,
    reducedMotion,
    pal,
    sprites,
    tableSprites,
    game.world.balls,
    visState,
  );

  // 8. Top-side brass viaduct rails & moving illustrated train story toy ("Board the train" after 3 hits!)
  drawEightyTopTrain(g, ts, time, reducedMotion, pal, sprites, tableSprites, lang, translateFn);
}

/** Draw the top-side railway viaduct & moving illustrated train across the upper playfield. */
export function drawEightyTopTrain(
  g,
  ts,
  time,
  reducedMotion,
  pal,
  sprites,
  tableSprites = null,
  lang = 'en',
  translateFn = null,
) {
  const vy = TRAIN_VIADUCT_Y;
  const x0 = TRAIN_X_MIN - 64;
  const x1 = TRAIN_X_MAX + 66;
  // Always draw at the train's actual hitbox position so visual and hitbox never desync under reduced motion
  const trainX = ts.trainX ?? XC;
  const dir = ts.trainDir ?? 1;
  const boardLit = !!ts.boardTrainLit;
  const hitFl = ts.trainHitFlash || 0;
  const pulse = reducedMotion ? 0.8 : 0.56 + 0.38 * Math.sin(time * 5.2);

  g.save();
  // Elevated brass viaduct deck & twin running rails spanning cleanly above the top lanes
  g.strokeStyle = 'rgba(20, 12, 7, 0.72)';
  g.lineWidth = 9.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x0, vy + 10);
  g.lineTo(x1, vy + 10);
  g.stroke();

  // Wooden sleepers along the viaduct deck
  g.strokeStyle = '#6b4528';
  g.lineWidth = 2.2;
  for (let sx = x0 + 6; sx <= x1 - 6; sx += 10) {
    g.beginPath();
    g.moveTo(sx, vy + 6);
    g.lineTo(sx, vy + 14);
    g.stroke();
  }

  // Twin gleaming brass-steel running rails
  g.strokeStyle = boardLit ? '#4ec5e8' : pal.brass;
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(x0, vy + 7.5);
  g.lineTo(x1, vy + 7.5);
  g.stroke();
  g.strokeStyle = boardLit ? '#e4f9ff' : '#fff8e2';
  g.lineWidth = 1.2;
  g.beginPath();
  g.moveTo(x0, vy + 11.5);
  g.lineTo(x1, vy + 11.5);
  g.stroke();

  // Brass viaduct buffer end-stops
  g.fillStyle = pal.brass;
  g.fillRect(x0 - 2.5, vy + 4.5, 4, 10);
  g.fillRect(x1 - 1.5, vy + 4.5, 4, 10);

  // Boarding progress pips OR unmistakable glowing "BOARD THE TRAIN" marquee plaque (cleanly above y=146 top lanes!)
  if (boardLit) {
    const plaqueText = translateFn ? translateFn(lang, 'hud.boardTrain') : 'BOARD THE TRAIN';
    const py = vy + 20.5;
    const pw = 136;
    const ph = 16.5;
    g.globalAlpha = pulse * 0.85;
    g.drawImage(sprites.sea || sprites.warm, XC - 80, py - 18, 160, 36);
    g.globalAlpha = 1;

    roundRect(g, XC - pw * 0.5, py - ph * 0.5, pw, ph, 8);
    g.fillStyle = '#0d2538';
    g.fill();
    g.strokeStyle = '#4ec5e8';
    g.lineWidth = 2.0;
    g.stroke();

    g.fillStyle = '#f4fcff';
    g.font = '800 9.5px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(plaqueText, XC, py + 0.5);
  } else {
    const hitsNeeded = Math.min(5, TRAIN_HITS_REQUIRED + (ts.carriageEntries || 0));
    const hits = ts.trainHits || 0;
    const xStart = XC - (hitsNeeded - 1) * 9;
    for (let i = 0; i < hitsNeeded; i++) {
      const px = xStart + i * 18;
      const py = vy + 21;
      const lit = i < hits;
      if (lit) {
        g.globalAlpha = 0.72;
        g.drawImage(sprites.warm, px - 12, py - 12, 24, 24);
        g.globalAlpha = 1;
      }
      g.beginPath();
      g.arc(px, py, 4.4, 0, Math.PI * 2);
      g.fillStyle = lit ? pal.warmGlow : 'rgba(18, 14, 10, 0.82)';
      g.fill();
      g.strokeStyle = lit ? '#fff5d2' : pal.brass;
      g.lineWidth = 1.4;
      g.stroke();
    }
  }

  // Warm lantern / boarding glow behind the passing express train on hit or when lit
  if (boardLit || hitFl > 0.05) {
    g.globalAlpha = Math.max(boardLit ? pulse * 0.88 : 0, hitFl * 0.92);
    g.drawImage(boardLit ? (sprites.sea || sprites.warm) : sprites.warm, trainX - 72, vy - 34, 144, 62);
    g.globalAlpha = 1;
  }

  // Illustrated side-view Victorian express train (~120 u long) gliding along the viaduct rails!
  SPR_OPTS.flipX = dir < 0;
  SPR_OPTS.alpha = 1;
  SPR_OPTS.rot = 0;
  SPR_OPTS.shadow = true;
  const trainSpr = tableSprites && (tableSprites.trainSide || tableSprites.train);
  const drew = drawSprite(g, trainSpr, trainX, vy - 8, 39, SPR_OPTS);
  if (!drew) {
    // Fallback brass locomotive & carriage silhouette while sprite loads
    roundRect(g, trainX - 58, vy - 12, 116, 20, 4);
    g.fillStyle = pal.steamBlack;
    g.fill();
    g.strokeStyle = boardLit ? '#4ec5e8' : pal.brass;
    g.lineWidth = 2;
    g.stroke();
  }
  g.restore();
}

/**
 * Mini-board "Inside the carriage" backdrop (drawn through the shared cached stageBgCanvas path!).
 */
export function drawEightyCarriageBackdrop(g, def, fromImg, toImg, fadeAlpha = 1) {
  const alpha = Math.max(0, Math.min(1, fadeAlpha));
  g.fillStyle = '#3c2518';
  g.fillRect(0, 0, W, H);

  if (fromImg && alpha < 0.999) {
    drawCoverImage(g, fromImg, 1);
  }
  if (toImg) {
    drawCoverImage(g, toImg, fromImg && alpha < 0.999 ? alpha : 1);
  }

  // Light Victorian carriage vignette tint so mini-eighty-carriage.webp shines while ball & inserts stay crisp
  g.fillStyle = 'rgba(24, 13, 8, 0.24)';
  g.fillRect(0, 0, W, H);
}

/**
 * Pre-rendered static functional accents for "Inside the carriage" layered over mini-eighty-carriage.webp
 * (brass luggage rack rails, subtle green-baize Whist Table cloth ring, seat-back trim, roof arch).
 */
export function drawEightyCarriageStatic(g, def) {
  const pal = def.palette;
  g.save();

  // Brass luggage-rack rails painted along right wall behind the 3 luggage drop targets
  g.strokeStyle = 'rgba(207, 161, 76, 0.64)';
  g.lineWidth = 2.2;
  for (let ly = 352; ly <= 494; ly += 14) {
    g.beginPath();
    g.moveTo(436, ly);
    g.lineTo(476, ly);
    g.stroke();
  }

  // Green-baize Reform-Club Whist Table cloth medallion under Fogg's saucer (XC, 286)
  g.beginPath();
  g.ellipse(XC, 286, 62, 46, 0, 0, Math.PI * 2);
  g.fillStyle = 'rgba(22, 66, 46, 0.72)';
  g.fill();
  g.strokeStyle = pal.brass;
  g.lineWidth = 2.6;
  g.stroke();
  g.beginPath();
  g.ellipse(XC, 286, 54, 38, 0, 0, Math.PI * 2);
  g.strokeStyle = 'rgba(243, 231, 204, 0.30)';
  g.lineWidth = 1.1;
  g.stroke();

  // Plush emerald velvet carriage seat-back highlights behind Detective Fix's 2 pop-up spots
  for (const [sx, sy, ang] of [[179, 550, 0.58], [329, 550, -0.58]]) {
    g.save();
    g.translate(sx, sy);
    g.rotate(ang);
    roundRect(g, -24, -14, 48, 28, 7);
    g.fillStyle = 'rgba(22, 56, 40, 0.66)';
    g.fill();
    g.strokeStyle = 'rgba(207, 161, 76, 0.56)';
    g.lineWidth = 1.6;
    g.stroke();
    g.restore();
  }

  // Brass carriage window arch trim along top roof
  g.beginPath();
  g.arc(XC, 320, 214, Math.PI * 1.08, Math.PI * 1.92);
  g.strokeStyle = 'rgba(207, 161, 76, 0.34)';
  g.lineWidth = 3.0;
  g.stroke();

  g.restore();
}

/**
 * Dynamic per-frame renderer for "Inside the carriage" mini-board (zero per-frame allocations, zero shadowBlur).
 */
export function drawEightyCarriageDynamic(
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
) {
  const pal = game.tableDef.palette;
  const geo = game.world.geo;
  const st = mini.state || {};
  const pulse = reducedMotion ? 0.78 : 0.52 + 0.40 * Math.sin(time * 5.0);

  // 1. Four central carriage objective lamp inserts: [Ticket | Luggage | Fix | Whist] (3 of 4 completes!)
  for (let i = 0; i < CARRIAGE_LAMPS.length; i++) {
    const lm = CARRIAGE_LAMPS[i];
    const done = !!st[lm.field];
    if (done) {
      g.globalAlpha = 0.72;
      g.drawImage(sprites.warm, lm.x - 22, lm.y - 22, 44, 44);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(lm.x, lm.y, 13.5, 0, Math.PI * 2);
    g.fillStyle = done ? pal.warmGlow : 'rgba(18, 12, 8, 0.80)';
    g.fill();
    g.strokeStyle = done ? pal.brass : 'rgba(207, 161, 76, 0.50)';
    g.lineWidth = 2.0;
    g.stroke();

    g.fillStyle = done ? '#24150a' : 'rgba(243, 231, 204, 0.76)';
    g.font = '800 12px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(lm.sym, lm.x, lm.y + 0.5);
  }

  // 2. Compact brass carriage timer dial in the middle of the carpet (y = 438)
  {
    const frac = Math.max(0, Math.min(1, (mini.timeLeft || 0) / Math.max(1, mini.duration || 30)));
    const sec = Math.max(1, Math.ceil(mini.timeLeft || 0));
    const low = (mini.timeLeft || 0) <= 5;
    g.beginPath();
    g.arc(XC, 438, 30, 0, Math.PI * 2);
    g.fillStyle = 'rgba(20, 14, 10, 0.86)';
    g.fill();
    g.strokeStyle = 'rgba(207, 161, 76, 0.44)';
    g.lineWidth = 4.2;
    g.stroke();

    g.beginPath();
    g.arc(XC, 438, 30, -Math.PI * 0.5, -Math.PI * 0.5 + frac * Math.PI * 2);
    g.strokeStyle = low ? '#ff5c4d' : '#4ec5e8';
    g.lineWidth = 4.2;
    g.lineCap = 'round';
    g.stroke();

    g.fillStyle = low ? '#ff9b90' : '#f7edd4';
    g.font = '800 16px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`${sec}s`, XC, 439);
  }

  // 3. Fogg's Whist Table saucer at top centre + Fogg & Aouda sprites seated beside the table!
  const whistScoop = geo.scoops && geo.scoops[0];
  if (whistScoop) {
    if (!st.whistDone) {
      g.globalAlpha = pulse * 0.85;
      g.drawImage(sprites.warm, whistScoop.x - 40, whistScoop.y - 40, 80, 80);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(whistScoop.x, whistScoop.y, whistScoop.r + 4, 0, Math.PI * 2);
    g.fillStyle = pal.wood;
    g.fill();
    g.strokeStyle = pal.brass;
    g.lineWidth = 2.4;
    g.stroke();

    g.beginPath();
    g.arc(whistScoop.x, whistScoop.y, whistScoop.r, 0, Math.PI * 2);
    g.fillStyle = '#12291f';
    g.fill();
    g.strokeStyle = st.whistDone ? pal.warmGlow : pal.parchment;
    g.lineWidth = 2.4;
    g.stroke();

    // Whist spade emblem inside saucer
    g.fillStyle = st.whistDone ? pal.warmGlow : 'rgba(243, 231, 204, 0.72)';
    g.font = '700 18px system-ui, -apple-system, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('♠', whistScoop.x, whistScoop.y + 1);

    // Illustrated Fogg (left) & Aouda (right, only after she joins in India!) seated outside the saucer opening
    SPR_OPTS.flipX = false;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = true;
    drawSprite(g, tableSprites && tableSprites.fogg, whistScoop.x - 66, whistScoop.y + 2, 46, SPR_OPTS);
    if (game.tableState && game.tableState.aoudaJoined) {
      SPR_OPTS.flipX = true;
      drawSprite(g, tableSprites && tableSprites.aouda, whistScoop.x + 66, whistScoop.y + 2, 44, SPR_OPTS);
    }
  }

  // 4. Conductor's Ticket Punch spinner in the left carriage aisle + Conductor & Passepartout sprites
  const sp = geo.spinners && geo.spinners[0];
  if (sp) {
    const midX = (sp.x0 + sp.x1) * 0.5;
    const halfW = (sp.x1 - sp.x0) * 0.44;
    const tilt = Math.cos(st.spinnerAngle || 0);
    const h = Math.max(2.6, Math.abs(tilt) * 12);
    if (!st.ticketDone) {
      g.globalAlpha = pulse * 0.72;
      g.drawImage(sprites.warm, midX - 28, sp.y - 28, 56, 56);
      g.globalAlpha = 1;
    }
    g.strokeStyle = pal.brass;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(sp.x0 - 3, sp.y);
    g.lineTo(sp.x1 + 3, sp.y);
    g.stroke();
    g.fillStyle = st.ticketDone ? pal.warmGlow : tilt >= 0 ? pal.parchment : pal.steamRed;
    g.fillRect(midX - halfW, sp.y - h * 0.5, halfW * 2, h);
    g.strokeStyle = pal.wood;
    g.lineWidth = 1.4;
    g.strokeRect(midX - halfW, sp.y - h * 0.5, halfW * 2, h);

    // Railway conductor with ticket punch standing beside the left ticket aisle
    SPR_OPTS.flipX = false;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = true;
    drawSprite(g, tableSprites && tableSprites.conductor, 84, 514, 54, SPR_OPTS);
    // Passepartout tending the luggage rack on the right carriage side
    SPR_OPTS.flipX = true;
    drawSprite(g, tableSprites && tableSprites.passepartout, 422, 534, 42, SPR_OPTS);
  }

  // 5. Three Luggage-Rack drop targets along the right carriage wall
  for (let i = 0; i < geo.dropTargets.length; i++) {
    const dtg = geo.dropTargets[i];
    if (dtg.bank !== 'luggage') continue;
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
      g.globalAlpha = Math.max(dropped ? 0.65 : 0, fl * 0.88);
      g.drawImage(sprites.warm, ix - 16, my - 16, 32, 32);
      g.globalAlpha = 1;
    }
    g.beginPath();
    g.arc(ix, my, 7.5, 0, Math.PI * 2);
    g.fillStyle = dropped ? pal.warmGlow : 'rgba(18, 12, 8, 0.78)';
    g.fill();
    g.strokeStyle = pal.brass;
    g.lineWidth = 1.5;
    g.stroke();

    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    if (dropped) {
      roundRect(g, -len * 0.5, -4.5, len, 9, 3);
      g.fillStyle = 'rgba(12, 8, 6, 0.76)';
      g.fill();
      g.strokeStyle = 'rgba(207, 161, 76, 0.30)';
      g.lineWidth = 1.2;
      g.stroke();
    } else {
      // Victorian leather suitcase drop target
      roundRect(g, -len * 0.5, -8.5, len, 17, 4);
      g.fillStyle = pal.wood;
      g.fill();
      g.strokeStyle = pal.brass;
      g.lineWidth = 1.6;
      g.stroke();
      roundRect(g, -len * 0.5 + 2.4, -6.2, len - 4.8, 12.4, 2.8);
      g.fillStyle = fl > 0.15 ? '#fff8df' : '#8c4c26';
      g.fill();
      g.fillStyle = pal.brass;
      g.fillRect(-len * 0.28, -5.8, 3.0, 11.6);
      g.fillRect(len * 0.28 - 3.0, -5.8, 3.0, 11.6);
    }
    g.restore();
  }

  // 6. Detective Fix popping up behind the active carriage seat (flips side with hysteresis!)
  const activeFixId = CARRIAGE_FIX_IDS[st.fixPos || 0] || CARRIAGE_FIX_IDS[0];
  let fixTg = null;
  for (let i = 0; i < geo.standTargets.length; i++) {
    if (geo.standTargets[i].id === activeFixId) {
      fixTg = geo.standTargets[i];
      break;
    }
  }
  if (fixTg) {
    const mx = (fixTg.a[0] + fixTg.b[0]) * 0.5;
    const my = (fixTg.a[1] + fixTg.b[1]) * 0.5;
    const dx = fixTg.b[0] - fixTg.a[0];
    const dy = fixTg.b[1] - fixTg.a[1];
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const fl = (targetFlash && targetFlash[fixTg.id]) || 0;

    g.globalAlpha = Math.max(!st.fixDone ? pulse * 0.65 : 0.25, fl * 0.9);
    g.drawImage(sprites.warm, mx - 28, my - 28, 56, 56);
    g.globalAlpha = 1;

    g.save();
    g.translate(mx, my);
    g.rotate(ang);
    roundRect(g, -len * 0.5, -7.5, len, 15, 4);
    g.fillStyle = pal.steamBlack;
    g.fill();
    g.strokeStyle = fl > 0.1 ? '#fff7d4' : pal.brass;
    g.lineWidth = 2.0;
    g.stroke();
    roundRect(g, -len * 0.5 + 2.5, -5.2, len - 5, 10.4, 2.8);
    g.fillStyle = fl > 0.15 ? '#fff7dc' : '#3a4a5e';
    g.fill();
    g.restore();

    let ballX = null;
    if (game.world.balls && game.world.balls.length) {
      ballX = game.world.balls[0].x;
    }
    let faceRight;
    if (visState) {
      if (visState.eightyCarriageFixPos !== st.fixPos || typeof visState.eightyCarriageFixFaceRight !== 'boolean') {
        visState.eightyCarriageFixPos = st.fixPos;
        visState.eightyCarriageFixFaceRight = ballX !== null ? ballX > mx : mx < XC;
      }
      if (ballX !== null) {
        if (ballX > mx + FIX_FLIP_HYST) visState.eightyCarriageFixFaceRight = true;
        else if (ballX < mx - FIX_FLIP_HYST) visState.eightyCarriageFixFaceRight = false;
      }
      faceRight = visState.eightyCarriageFixFaceRight;
    } else {
      faceRight = ballX !== null ? ballX > mx : mx < XC;
    }
    SPR_OPTS.flipX = faceRight;
    SPR_OPTS.alpha = 1;
    SPR_OPTS.rot = 0;
    SPR_OPTS.shadow = true;
    drawSprite(g, tableSprites && tableSprites.fix, mx, my - 12, 52, SPR_OPTS);
  }
}

export { CARRIAGE_LUGGAGE_IDS, CARRIAGE_FIX_IDS };

/**
 * Draw the active story character cameo on the lower apron below the flippers (never hides ball or shots!).
 * Delegates to the shared apron cameo renderer with Eighty Days' Victorian brass & parchment theme.
 */
export function drawEightyCameo(g, game, lang, reducedMotion, charImages, translateFn) {
  const pal = game && game.tableDef ? game.tableDef.palette : {};
  drawApronCameo(g, game, lang, reducedMotion, charImages, translateFn, {
    ribbonFill: '#fdf5df',
    ribbonBorder: '#1f1206',
    ribbonTrim: pal.brass || '#c89438',
    textFill: '#140b04',
    plateFill: '#dfd0b0',
    outerStroke: '#382413',
    bezelStroke: pal.brass || '#cfa14c',
    monoFill: '#3a2a1a',
  });
}

export { DETOUR_IDS, FIX_IDS, TICKET_IDS };
