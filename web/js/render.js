// 60 fps layered canvas renderer:
// - Pre-renders static table layer (beveled wood/brass/stone rails, drop shadows,
//   painterly background texture, centre table-art medallion) once per table/size.
// - Pre-renders narrow wireform raised ramps into a second static overlay layer.
// - Per frame draws only moving & lit elements (no shadowBlur, no per-frame gradients).
// - Caps devicePixelRatio at 2; respects prefers-reduced-motion.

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
  PLUNGER_TOP,
  PLUNGER_PULL,
  OUTLANE_SAVER_Y,
  flipperLine,
  extraFlipperLine,
  mirrorX,
} from './physics.js';
import { isBallSaverActive, RETURN_PAUSE } from './game.js';
import { getActiveGoalShots } from './missions.js';
import { CONSTELLATIONS } from './tables/index.js';
import {
  LITTLE_DOOR,
  isLittleDoorLit,
  ALICE_STAGE_BGS,
  ALICE_CHAR_PORTRAITS,
  ALICE_SPRITES,
  ALICE_BG_SCALE_NORMAL,
  ALICE_BG_SCALE_DURATION,
  getAliceBackgroundStage,
  getAliceTargetBgScale,
} from './tables/alice.js';
import { drawSprite } from './tables/common.js';
import {
  drawAliceCabinetFrame,
  drawAliceStaticBackdrop,
  drawAliceStageBackdrop,
  drawAliceCentreArt,
  drawAliceStaticFeatures,
  drawAliceRampsOverlay,
  drawAliceBumperBody,
  drawAliceDynamic,
  drawAliceCameo,
  drawAliceHallBackdrop,
  drawAliceHallStatic,
  drawAliceHallBumperBody,
  drawAliceHallDynamic,
} from './tables/alice-draw.js';
import {
  DOUBLOON_TARGET,
  MOBY_STAGE_BGS,
  MOBY_CHAR_PORTRAITS,
  MOBY_SPRITES,
  getMobyBackgroundStage,
  isMobyLookoutLit,
} from './tables/moby.js';
import {
  drawMobyCabinetFrame,
  drawMobyStaticBackdrop,
  drawMobyStageBackdrop,
  drawMobyCentreArt,
  drawMobyStaticFeatures,
  drawMobyRampsOverlay,
  drawMobyBumperBody,
  drawMobySaucer,
  drawMobySpouterSign,
  drawMobyDynamic,
  drawMobyCameo,
  drawMobyDeckBackdrop,
  drawMobyDeckStatic,
  drawMobyDeckBumperBody,
  drawMobyDeckDynamic,
} from './tables/moby-draw.js';
import {
  EIGHTY_STAGE_BGS,
  EIGHTY_CHAR_PORTRAITS,
  EIGHTY_SPRITES,
  getEightyBackgroundStage,
} from './tables/eighty.js';
import {
  drawEightyCabinetFrame,
  drawEightyStaticBackdrop,
  drawEightyStageBackdrop,
  drawEightyCentreArt,
  drawEightyStaticFeatures,
  drawEightyRampsOverlay,
  drawEightyBumperBody,
  drawEightySaucer,
  drawEightyReformTargets,
  drawEightyDetourTargets,
  drawEightyTicketTargets,
  drawEightyLegCue,
  drawEightyDynamic,
  drawEightyCameo,
  drawEightyCarriageBackdrop,
  drawEightyCarriageStatic,
  drawEightyCarriageDynamic,
} from './tables/eighty-draw.js';
import { TIDE_STAGE_BGS, TIDE_CHAR_PORTRAITS, TIDE_SPRITES, OKTO_CLAM, getTideBackgroundStage } from './tables/tide.js';
import {
  drawTideStageBackdrop,
  drawTideDynamic,
  drawTideCameo,
  drawTideGrottoBackdrop,
  drawTideGrottoStatic,
  drawTideGrottoBumperBody,
  drawTideGrottoDynamic,
} from './tables/tide-draw.js';
import {
  ATLAS_STAGE_BGS,
  ATLAS_CHAR_PORTRAITS,
  ATLAS_SPRITES,
  getAtlasBackgroundStage,
} from './tables/atlas.js';
import {
  drawAtlasStageBackdrop,
  drawAtlasDynamic,
  drawAtlasCameo,
  drawAtlasOrreryBackdrop,
  drawAtlasOrreryStatic,
  drawAtlasOrreryBumperBody,
  drawAtlasOrreryDynamic,
} from './tables/atlas-draw.js';
import {
  LANTERN_STAGE_BGS,
  LANTERN_CHAR_PORTRAITS,
  LANTERN_SPRITES,
  getLanternBackgroundStage,
} from './tables/lantern.js';
import {
  drawLanternStageBackdrop,
  drawLanternStaticBackdrop,
  drawLanternDynamic,
  drawLanternCameo,
  drawLanternWorkshopBackdrop,
  drawLanternWorkshopStatic,
  drawLanternWorkshopDynamic,
} from './tables/lantern-draw.js';
import { t, formatScore } from './i18n.js';

export const MINI_BOARD_RENDERERS = Object.freeze({
  'eighty:carriage': Object.freeze({
    drawBackdrop: drawEightyCarriageBackdrop,
    drawStatic: drawEightyCarriageStatic,
    drawDynamic: drawEightyCarriageDynamic,
  }),
  'moby:deck': Object.freeze({
    drawBackdrop: drawMobyDeckBackdrop,
    drawStatic: drawMobyDeckStatic,
    drawBumperBody: drawMobyDeckBumperBody,
    drawDynamic: drawMobyDeckDynamic,
  }),
  'alice:hall': Object.freeze({
    drawBackdrop: drawAliceHallBackdrop,
    drawStatic: drawAliceHallStatic,
    drawBumperBody: drawAliceHallBumperBody,
    drawDynamic: drawAliceHallDynamic,
  }),
  'atlas:orrery': Object.freeze({
    drawBackdrop: drawAtlasOrreryBackdrop,
    drawStatic: drawAtlasOrreryStatic,
    drawBumperBody: drawAtlasOrreryBumperBody,
    drawDynamic: drawAtlasOrreryDynamic,
  }),
  'tide:grotto': Object.freeze({
    drawBackdrop: drawTideGrottoBackdrop,
    drawStatic: drawTideGrottoStatic,
    drawBumperBody: drawTideGrottoBumperBody,
    drawDynamic: drawTideGrottoDynamic,
  }),
  'lantern:workshop': Object.freeze({
    drawBackdrop: drawLanternWorkshopBackdrop,
    drawStatic: drawLanternWorkshopStatic,
    drawDynamic: drawLanternWorkshopDynamic,
  }),
});

// Tight cabinet bounds inside W x H so phone viewports fill cleanly without large empty bands
const CAB_X0 = 10;
const CAB_X1 = 550;
const CAB_Y0 = 4;
const CAB_Y1 = 998;

export { drawSprite };

export const STAGE_IMG_MAX_DECODED = 3; // cap decoded stage background bitmaps in memory
export const STAGE_IMG_RETRY_MS = 10000; // backoff before retrying a failed stage/portrait/sprite image load

export const STAGE_TABLE_CONFIG = Object.freeze({
  eighty: Object.freeze({
    urls: EIGHTY_STAGE_BGS,
    charUrls: EIGHTY_CHAR_PORTRAITS,
    spriteUrls: EIGHTY_SPRITES,
    getStage: (game) => getEightyBackgroundStage(game.tableState),
    getTargetScale: () => 1.0,
    scaleDuration: 0.4,
    drawBackdrop: drawEightyStageBackdrop,
    drawCameo: drawEightyCameo,
  }),
  alice: Object.freeze({
    urls: ALICE_STAGE_BGS,
    charUrls: ALICE_CHAR_PORTRAITS,
    spriteUrls: ALICE_SPRITES,
    getStage: (game) => getAliceBackgroundStage(game.missions),
    getTargetScale: (game) => getAliceTargetBgScale(game.tableState),
    scaleDuration: ALICE_BG_SCALE_DURATION,
    drawBackdrop: drawAliceStageBackdrop,
    drawCameo: drawAliceCameo,
  }),
  moby: Object.freeze({
    urls: MOBY_STAGE_BGS,
    charUrls: MOBY_CHAR_PORTRAITS,
    spriteUrls: MOBY_SPRITES,
    getStage: (game) => getMobyBackgroundStage(game.missions),
    getTargetScale: () => 1.0,
    scaleDuration: 0.4,
    drawBackdrop: drawMobyStageBackdrop,
    drawCameo: drawMobyCameo,
  }),
  atlas: Object.freeze({
    urls: ATLAS_STAGE_BGS,
    charUrls: ATLAS_CHAR_PORTRAITS,
    spriteUrls: ATLAS_SPRITES,
    getStage: (game) => getAtlasBackgroundStage(game.missions),
    getTargetScale: () => 1.0,
    scaleDuration: 0.4,
    drawBackdrop: drawAtlasStageBackdrop,
    drawCameo: drawAtlasCameo,
  }),
  tide: Object.freeze({
    urls: TIDE_STAGE_BGS,
    charUrls: TIDE_CHAR_PORTRAITS,
    spriteUrls: TIDE_SPRITES,
    getStage: (game) => getTideBackgroundStage(game.missions),
    getTargetScale: () => 1.0,
    scaleDuration: 0.4,
    drawBackdrop: drawTideStageBackdrop,
    drawCameo: drawTideCameo,
  }),
  lantern: Object.freeze({
    urls: LANTERN_STAGE_BGS,
    charUrls: LANTERN_CHAR_PORTRAITS,
    spriteUrls: LANTERN_SPRITES,
    getStage: (game) => getLanternBackgroundStage(game.missions),
    getTargetScale: () => 1.0,
    scaleDuration: 0.4,
    drawBackdrop: drawLanternStageBackdrop,
    drawCameo: drawLanternCameo,
  }),
});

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

/** Pre-render a crisp, high-contrast steel ball sphere sprite once (zero per-frame gradients). */
function createBallSprite(daylight = false) {
  const scale = 3;
  const pad = 6;
  const r = R * scale;
  const size = Math.ceil((r + pad) * 2);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  const cx = size * 0.5;
  const cy = size * 0.5;

  // Metallic sphere shading (slightly deeper steel contrast on the daylight Alice field)
  const grad = g.createRadialGradient(
    cx - r * 0.34,
    cy - r * 0.36,
    r * 0.1,
    cx,
    cy,
    r,
  );
  if (daylight) {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.24, '#e2e9f2');
    grad.addColorStop(0.60, '#8f9fb2');
    grad.addColorStop(0.88, '#445063');
    grad.addColorStop(1, '#222a36');
  } else {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.28, '#eef3fa');
    grad.addColorStop(0.66, '#b0bece');
    grad.addColorStop(0.92, '#627086');
    grad.addColorStop(1, '#3d4758');
  }

  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fillStyle = grad;
  g.fill();

  // Warm subtle lower bounce reflection
  g.beginPath();
  g.arc(cx + r * 0.22, cy + r * 0.28, r * 0.34, 0, Math.PI * 2);
  g.fillStyle = daylight ? 'rgba(246, 236, 210, 0.20)' : 'rgba(255, 245, 224, 0.22)';
  g.fill();

  // Crisp fixed overhead specular glint
  g.beginPath();
  g.arc(cx - r * 0.32, cy - r * 0.35, r * 0.25, 0, Math.PI * 2);
  g.fillStyle = 'rgba(255, 255, 255, 0.96)';
  g.fill();

  // High-contrast crisp dark rim (slightly stronger on daylight table for effortless readability)
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.strokeStyle = daylight ? 'rgba(12, 16, 20, 0.90)' : 'rgba(10, 14, 24, 0.72)';
  g.lineWidth = scale * (daylight ? 1.85 : 1.35);
  g.stroke();

  return { canvas: c, halfDraw: (size * 0.5) / scale };
}

/** Pre-render a soft radial glow sprite once (zero per-frame radial gradients). */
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

/**
 * Pre-render one small reef fish facing right (round 11: the Tide current particles used to be a dot with a
 * straight trailing line, which read badly). A clear fish silhouette: a deep oval body, a forked tail fin
 * joined by a narrow peduncle, a dorsal and a belly fin, a gill line and an eye. Drawn once at 4x; the
 * render loop only blits it (mirrored for leftward current), so there is no per-frame path building.
 */
export const FISH_SPRITE_W = 64;
export const FISH_SPRITE_H = 36;
export function createFishSprite(bodyColor, finColor, eyeColor = '#0c2a2e', doc = globalThis.document) {
  const c = doc.createElement('canvas');
  c.width = FISH_SPRITE_W;
  c.height = FISH_SPRITE_H;
  const g = c.getContext('2d');
  const cy = FISH_SPRITE_H * 0.5;
  // Tail fin: clearly forked, attached by a narrow peduncle (never a thin trailing line)
  g.fillStyle = finColor;
  g.beginPath();
  g.moveTo(17, cy);
  g.lineTo(3, cy - 12);
  g.quadraticCurveTo(9, cy, 3, cy + 12);
  g.closePath();
  g.fill();
  // Dorsal and belly fins
  g.beginPath();
  g.moveTo(26, cy - 8);
  g.quadraticCurveTo(34, cy - 17, 42, cy - 9);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(30, cy + 8);
  g.quadraticCurveTo(35, cy + 14, 40, cy + 8);
  g.closePath();
  g.fill();
  // Body: a deep oval with a rounded snout
  g.fillStyle = bodyColor;
  g.beginPath();
  g.moveTo(14, cy);
  g.bezierCurveTo(22, cy - 13, 48, cy - 13, 58, cy - 1);
  g.quadraticCurveTo(60, cy, 58, cy + 1);
  g.bezierCurveTo(48, cy + 12, 22, cy + 12, 14, cy);
  g.closePath();
  g.fill();
  // Gill line
  g.strokeStyle = finColor;
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(40, cy, 7.5, -0.9, 0.9);
  g.stroke();
  // Eye with a tiny highlight
  g.fillStyle = eyeColor;
  g.beginPath();
  g.arc(49, cy - 2.5, 3.2, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.85)';
  g.beginPath();
  g.arc(50, cy - 3.5, 1.1, 0, Math.PI * 2);
  g.fill();
  return c;
}

/** Clamp floating label X so the pill [x - pillW/2, x + pillW/2] stays inside the playfield. */
export function clampLabelX(x, pillW) {
  const half = (pillW || 0) * 0.5;
  const minX = XL + 8 + half;
  const maxX = LANE_X - 8 - half;
  if (minX > maxX) return XC;
  return Math.max(minX, Math.min(maxX, x || XC));
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const staticCanvas = document.createElement('canvas');
  const sctx = staticCanvas.getContext('2d');
  const stageBgCanvas = document.createElement('canvas');
  const stageBgCtx = stageBgCanvas.getContext('2d');
  const rampCanvas = document.createElement('canvas');
  const rctx = rampCanvas.getContext('2d');

  // Set high-quality image smoothing once at context setup (and re-apply only when a canvas resize resets state)
  function configureSmoothing(g) {
    if (!g) return;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
  }
  configureSmoothing(ctx);
  configureSmoothing(sctx);
  configureSmoothing(stageBgCtx);
  configureSmoothing(rctx);

  // Pre-rendered sprites (built once, zero per-frame gradient allocations)
  const ballSprite = createBallSprite(false);
  const daylightBallSprite = createBallSprite(true);
  const lanternGlowSprite = createGlowSprite('rgba(255, 212, 132, 0.68)', 'rgba(244, 165, 68, 0)');
  const tideGlowSprite = createGlowSprite('rgba(247, 184, 176, 0.64)', 'rgba(110, 196, 180, 0)');
  const seaGlowSprite = createGlowSprite('rgba(158, 224, 204, 0.56)', 'rgba(110, 196, 180, 0)');
  // Tide current fish: two colourways, each pre-mirrored for leftward current ([right, left])
  const mirrorSprite = (src) => {
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const g = c.getContext('2d');
    g.translate(src.width, 0);
    g.scale(-1, 1);
    g.drawImage(src, 0, 0);
    return c;
  };
  const fishA = createFishSprite('#c9f0e4', '#f2a69c');
  const fishB = createFishSprite('#f4b6a8', '#e9f7f1');
  const fishSprites = [
    [fishA, mirrorSprite(fishA)],
    [fishB, mirrorSprite(fishB)],
  ];
  const warmGlowSprite = createGlowSprite('rgba(255, 236, 188, 0.60)', 'rgba(255, 214, 138, 0)');
  const corposantGlowSprite = createGlowSprite('rgba(143, 216, 245, 0.66)', 'rgba(110, 190, 235, 0)');
  const glowSprites = {
    lantern: lanternGlowSprite,
    tide: tideGlowSprite,
    sea: seaGlowSprite,
    warm: warmGlowSprite,
    corposant: corposantGlowSprite,
  };

  // Image cache for playfield background textures (fallback chain: -2.webp -> old .webp -> vector)
  const fieldImages = Object.create(null);
  // Shared bounded stage-background image pools (max STAGE_IMG_MAX_DECODED per active table),
  // character portrait pools, on-board illustrated sprite pools, and mini-board backdrop pools
  const stageImgPools = Object.create(null);
  const miniBgPools = Object.create(null);
  const stageKeepSet = new Set(); // reused per frame to avoid Set allocations
  const charImgPools = Object.create(null);
  const spriteImgPools = Object.create(null);
  // Pre-allocated visual-only animation state for on-board sprites (zero physics mutation, zero per-frame alloc)
  const spriteVis = {
    tableId: null,
    // Alice White Rabbit hop interpolation
    rabbitPos: -1,
    rabbitFromX: 0,
    rabbitFromY: 0,
    rabbitToX: 0,
    rabbitToY: 0,
    rabbitMoveT: 1,
    // Moby brief whale breach moment
    mobyBreachTimer: 0,
    mobyLastPhase: '',
    mobyLastDoubJp: 0,
    mobyLastMbJp: 0,
    mobyLastChaseCombo: 0,
    mobyWasSurfaced: false,
    // 80 Days Passepartout route run & Fogg rank-start stand
    eightyLastLegs: -1,
    eightyPassTimer: 0,
    eightyPassStartAng: -Math.PI * 0.5,
    eightyLastRank: -1,
    eightyLastPhase: '',
    eightyLastCycle: -1,
    eightyFoggTimer: 0,
    eightyFixPos: -1,
    eightyFixFaceRight: null,
    eightyCarriageFixPos: -1,
    eightyCarriageFixFaceRight: null,
  };
  let stageUseSeq = 0;
  const stageBgState = {
    tableId: null,
    miniKey: null,
    fromStage: 0,
    toStage: 0,
    fromImgRef: null,
    lastToImgRef: null,
    fade: 1,
    fadeDur: 0.85,
    scaleFrom: ALICE_BG_SCALE_NORMAL,
    scaleTo: ALICE_BG_SCALE_NORMAL,
    scaleT: 1,
    scale: ALICE_BG_SCALE_NORMAL,
    initialized: false,
  };
  const stageBgCache = {
    tableId: null,
    boardKey: null,
    cw: 0,
    ch: 0,
    dpr: 0,
    stage: -1,
    scale: 1,
    imgRef: null,
    dirty: true,
  };
  let stageBgBakeCount = 0;
  let stageBgLiveCount = 0;
  let stageBgBlitCount = 0;
  // Cached idle bumper sprites per table (avoids redrawing static bumper ribs/petals/stars per frame)
  let bumperSpriteTable = null;
  let bumperSprites = [];

  // Dynamic visual feedback state (fixed pools / small maps to avoid GC spikes)
  const bumperFlash = [0, 0, 0, 0];
  const slingFlash = { left: 0, right: 0 };
  const targetFlash = Object.create(null);
  const floatLabels = [];

  // Current particles in Tide Garden (batched into 3 alpha buckets; bright & dense near top lanes!)
  const PARTICLE_BUCKET_ALPHAS = [0.82, 0.56, 0.34];
  const currentParticles = [[], [], []];
  for (let i = 0; i < 42; i++) {
    // Concentrate 26 particles in the upper lane zone (y 186..335) where current is strongest
    const isUpper = i < 26;
    const frac = isUpper ? (i / 26) * 0.45 : 0.45 + ((i - 26) / 16) * 0.55;
    const y = 186 + frac * 324;
    const upperBoost = 1 - frac;
    const bucket = isUpper ? (i % 3 === 0 ? 1 : 0) : (i % 2 === 0 ? 1 : 2);
    currentParticles[bucket].push({
      x: 42 + ((i * 73) % 416),
      y,
      r: 2.3 + upperBoost * 1.4 + (i % 3) * 0.45,
      speed: 48 + upperBoost * 68 + (i % 4) * 10,
      kind: i % 3 === 1 ? 1 : 0, // fish colourway (sea-glass with coral fins, or coral with pale fins)
    });
  }

  // Tight cropped bounds of rampCanvas in device pixels (eliminates full-screen ramp overdraw)
  const rampBox = { px: 0, py: 0, pw: 1, ph: 1, empty: true };

  // Cached measured pill widths per language (zero per-frame measureText)
  let pillCacheLang = null;
  let pullHintText = '';
  let pullHintW = 224;
  let aimHintText = '';
  let aimHintW = 208;

  function ensurePillCache(lang) {
    if (pillCacheLang === lang) return;
    pillCacheLang = lang;
    pullHintText = t(lang, 'hud.pullHint');
    ctx.font = '500 12px system-ui, -apple-system, sans-serif';
    pullHintW = Math.min(W - 44, Math.ceil(ctx.measureText(pullHintText).width + 28));
    aimHintText = t(lang, 'hud.aim');
    ctx.font = '600 14px system-ui, -apple-system, sans-serif';
    aimHintW = Math.min(W - 44, Math.ceil(ctx.measureText(aimHintText).width + 28));
  }

  let shakeTimer = 0;
  let shakeDir = 0;
  let cw = 390;
  let ch = 844;
  let dpr = 1;
  let fit = fitTable(cw, ch);
  let cachedTableId = null;
  let cachedBaseTableId = null;
  let cachedW = 0;
  let cachedH = 0;
  let reducedMotion = false;

  function setReducedMotion(val) {
    reducedMotion = !!val;
  }

  /** Load playfield background with graceful fallback: -2.webp -> old .webp -> vector gradient. */
  function loadFieldImage(tableDef) {
    const id = tableDef.id;
    if (fieldImages[id]) return fieldImages[id];
    const rec = { img: null, ready: false, tier: 'none' };
    fieldImages[id] = rec;

    const tryLoad = (src, tier, fallbackSrc) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        rec.img = img;
        rec.ready = true;
        rec.tier = tier;
        cachedTableId = null;
      };
      img.onerror = () => {
        if (fallbackSrc) {
          tryLoad(fallbackSrc, 'v1', null);
      } else {
          rec.ready = false;
          rec.tier = 'none';
        }
      };
      img.src = src;
    };

    tryLoad(tableDef.fieldImg, 'v2', tableDef.fieldImgFallback || null);
    return rec;
  }

  function resize(width, height) {
    cw = Math.max(1, Math.floor(width));
    ch = Math.max(1, Math.floor(height));
    dpr = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    configureSmoothing(ctx);
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    fit = fitTable(cw, ch);
    bumperSpriteTable = null;
    stageBgCache.dirty = true;
  }

  function releaseStageImageRecord(rec) {
    if (!rec) return;
    if (rec.img) {
      rec.img.onload = null;
      rec.img.onerror = null;
      try {
        rec.img.src = '';
      } catch {
        // ignore in mock environments
      }
      rec.img = null;
    }
    rec.ready = false;
  }

  function releaseTableStageImages(tableId) {
    const pool = stageImgPools[tableId];
    if (!pool) return;
    for (const key in pool) {
      releaseStageImageRecord(pool[key]);
      delete pool[key];
    }
  }

  function pruneStageImages(tableId, keepSet) {
    const pool = stageImgPools[tableId];
    if (!pool) return;
    const keys = Object.keys(pool);
    if (keys.length <= STAGE_IMG_MAX_DECODED) return;
    const evictable = keys
      .filter((k) => !keepSet.has(Number(k)))
      .sort((a, b) => (pool[a].lastUsed || 0) - (pool[b].lastUsed || 0));
    let count = keys.length;
    for (let i = 0; i < evictable.length && count > STAGE_IMG_MAX_DECODED; i++) {
      const k = evictable[i];
      releaseStageImageRecord(pool[k]);
      delete pool[k];
      count--;
    }
  }

  function ensureStageImage(tableId, stageIdx, keepSet = null) {
    const cfg = STAGE_TABLE_CONFIG[tableId];
    if (!cfg || !cfg.urls || !cfg.urls.length) return { img: null, ready: false, failed: false };
    const idx = Math.max(0, Math.min(cfg.urls.length - 1, stageIdx | 0));
    const pool = (stageImgPools[tableId] ||= Object.create(null));
    const now = Date.now();
    let rec = pool[idx];
    if (rec) {
      rec.lastUsed = ++stageUseSeq;
      if (!rec.failed || now - rec.failedAt < STAGE_IMG_RETRY_MS) {
        return rec;
      }
      // Retry after backoff on prior error
      releaseStageImageRecord(rec);
    } else {
      rec = { img: null, ready: false, failed: false, failedAt: 0, lastUsed: ++stageUseSeq };
      pool[idx] = rec;
    }
    if (typeof Image === 'undefined') return rec;
    rec.failed = false;
    rec.ready = false;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (pool[idx] !== rec) return;
      rec.img = img;
      rec.ready = true;
      rec.failed = false;
      stageBgCache.dirty = true;
    };
    img.onerror = () => {
      if (pool[idx] !== rec) return;
      rec.img = null;
      rec.ready = false;
      rec.failed = true;
      rec.failedAt = Date.now();
      stageBgCache.dirty = true;
    };
    img.src = cfg.urls[idx];
    if (keepSet) pruneStageImages(tableId, keepSet);
    return rec;
  }

  function ensurePoolImage(pools, urlMap, tableId, itemId) {
    const src = urlMap ? urlMap[itemId] : null;
    if (!src) return null;
    const pool = (pools[tableId] ||= Object.create(null));
    const now = Date.now();
    let rec = pool[itemId];
    if (rec) {
      if (!rec.failed || now - rec.failedAt < STAGE_IMG_RETRY_MS) return rec;
      releaseStageImageRecord(rec);
    } else {
      rec = { img: null, ready: false, failed: false, failedAt: 0 };
      pool[itemId] = rec;
    }
    if (typeof Image === 'undefined') return rec;
    rec.failed = false;
    rec.ready = false;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (pool[itemId] !== rec) return;
      rec.img = img;
      rec.ready = true;
      rec.failed = false;
    };
    img.onerror = () => {
      if (pool[itemId] !== rec) return;
      rec.img = null;
      rec.ready = false;
      rec.failed = true;
      rec.failedAt = Date.now();
    };
    img.src = src;
    return rec;
  }

  function ensureCharImage(tableId, charId) {
    const cfg = STAGE_TABLE_CONFIG[tableId];
    return ensurePoolImage(charImgPools, cfg && cfg.charUrls, tableId, charId);
  }

  function ensureSpriteImage(tableId, spriteId) {
    const cfg = STAGE_TABLE_CONFIG[tableId];
    return ensurePoolImage(spriteImgPools, cfg && cfg.spriteUrls, tableId, spriteId);
  }

  function ensureTableSprites(tableId) {
    const cfg = STAGE_TABLE_CONFIG[tableId];
    if (!cfg || !cfg.spriteUrls) return null;
    for (const key in cfg.spriteUrls) {
      ensureSpriteImage(tableId, key);
    }
    return spriteImgPools[tableId] || null;
  }

  function ensureMiniBgImage(tableId, miniId, bgUrl) {
    if (!bgUrl) return { img: null, ready: false, failed: false };
    // Reuse existing stage pool entry when the mini-board shares a stage background URL
    const cfg = STAGE_TABLE_CONFIG[tableId];
    if (cfg && cfg.urls) {
      const idx = cfg.urls.indexOf(bgUrl);
      if (idx >= 0) {
        stageKeepSet.clear();
        stageKeepSet.add(idx);
        return ensureStageImage(tableId, idx, stageKeepSet);
      }
    }
    const pool = (miniBgPools[tableId] ||= Object.create(null));
    const now = Date.now();
    let rec = pool[miniId];
    if (rec && rec.src === bgUrl) {
      if (!rec.failed || now - rec.failedAt < STAGE_IMG_RETRY_MS) return rec;
      releaseStageImageRecord(rec);
    } else {
      rec = { img: null, ready: false, failed: false, failedAt: 0, src: bgUrl };
      pool[miniId] = rec;
    }
    if (typeof Image === 'undefined') return rec;
    rec.failed = false;
    rec.ready = false;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (pool[miniId] !== rec) return;
      rec.img = img;
      rec.ready = true;
      rec.failed = false;
      stageBgCache.dirty = true;
    };
    img.onerror = () => {
      if (pool[miniId] !== rec) return;
      rec.img = null;
      rec.ready = false;
      rec.failed = true;
      rec.failedAt = Date.now();
      stageBgCache.dirty = true;
    };
    img.src = bgUrl;
    return rec;
  }

  function resetSpriteVis() {
    spriteVis.tableId = null;
    spriteVis.rabbitPos = -1;
    spriteVis.rabbitFromX = 0;
    spriteVis.rabbitFromY = 0;
    spriteVis.rabbitToX = 0;
    spriteVis.rabbitToY = 0;
    spriteVis.rabbitMoveT = 1;
    spriteVis.mobyBreachTimer = 0;
    spriteVis.mobyLastPhase = '';
    spriteVis.mobyLastDoubJp = 0;
    spriteVis.mobyLastMbJp = 0;
    spriteVis.mobyLastChaseCombo = 0;
    spriteVis.mobyWasSurfaced = false;
    spriteVis.eightyLastLegs = -1;
    spriteVis.eightyPassTimer = 0;
    spriteVis.eightyPassStartAng = -Math.PI * 0.5;
    spriteVis.eightyLastRank = -1;
    spriteVis.eightyLastPhase = '';
    spriteVis.eightyLastCycle = -1;
    spriteVis.eightyFoggTimer = 0;
    spriteVis.eightyFixPos = -1;
    spriteVis.eightyFixFaceRight = null;
    spriteVis.eightyCarriageFixPos = -1;
    spriteVis.eightyCarriageFixFaceRight = null;
  }

  function resetVisuals() {
    for (let i = 0; i < bumperFlash.length; i++) bumperFlash[i] = 0;
    slingFlash.left = 0;
    slingFlash.right = 0;
    for (const k in targetFlash) delete targetFlash[k];
    floatLabels.length = 0;
    shakeTimer = 0;
    stageBgState.tableId = null;
    stageBgState.miniKey = null;
    stageBgState.fromStage = 0;
    stageBgState.toStage = 0;
    stageBgState.fromImgRef = null;
    stageBgState.lastToImgRef = null;
    stageBgState.fade = 1;
    stageBgState.fadeDur = 0.85;
    stageBgState.scaleFrom = 1;
    stageBgState.scaleTo = 1;
    stageBgState.scaleT = 1;
    stageBgState.scale = 1;
    stageBgState.initialized = false;
    stageBgCache.dirty = true;
    resetSpriteVis();
  }

  function tracePolyline(g, pts, ox = 0, oy = 0) {
    g.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (i === 0) g.moveTo(p[0] + ox, p[1] + oy);
      else g.lineTo(p[0] + ox, p[1] + oy);
    }
  }

  function traceSlingshotPath(g, sl, ox = 0, oy = 0) {
    g.beginPath();
    if (sl.rounded) {
      const dir = sl.side === 'left' ? 1 : -1;
      const abx = sl.b[0] + ox;
      const aby = sl.b[1] - 14 + oy;
      const bcx = sl.b[0] + dir * 16 + ox;
      const bcy = sl.b[1] + 9 + oy;
      g.moveTo(sl.a[0] + ox, sl.a[1] + oy);
      g.lineTo(abx, aby);
      g.quadraticCurveTo(sl.b[0] + ox, sl.b[1] + oy, bcx, bcy);
      g.lineTo(sl.c[0] + ox, sl.c[1] + oy);
      g.closePath();
    } else {
      g.moveTo(sl.a[0] + ox, sl.a[1] + oy);
      g.lineTo(sl.b[0] + ox, sl.b[1] + oy);
      g.lineTo(sl.c[0] + ox, sl.c[1] + oy);
      g.closePath();
    }
  }

  /** Draw soft beveled cabinet frame matching each table's material (cedar, tide-stone, walnut/brass, storybook cloth). */
  function drawCabinetFrame(g, def) {
    if (def.id === 'alice') {
      drawAliceCabinetFrame(g, { x0: CAB_X0, y0: CAB_Y0, x1: CAB_X1, y1: CAB_Y1 }, def.palette);
      return;
    }
    if (def.id === 'moby') {
      drawMobyCabinetFrame(g, { x0: CAB_X0, y0: CAB_Y0, x1: CAB_X1, y1: CAB_Y1 }, def.palette);
      return;
    }
    if (def.id === 'eighty') {
      drawEightyCabinetFrame(g, { x0: CAB_X0, y0: CAB_Y0, x1: CAB_X1, y1: CAB_Y1 }, def.palette);
      return;
    }
    const pal = def.palette;
    const frameGrad = g.createLinearGradient(CAB_X0, CAB_Y0, CAB_X1, CAB_Y1);
    if (def.id === 'lantern') {
      frameGrad.addColorStop(0, '#6a422b');
      frameGrad.addColorStop(0.5, '#4c2e1f');
      frameGrad.addColorStop(1, '#341e14');
    } else if (def.id === 'tide') {
      frameGrad.addColorStop(0, '#315d60');
      frameGrad.addColorStop(0.5, '#214548');
      frameGrad.addColorStop(1, '#163134');
    } else {
      frameGrad.addColorStop(0, '#413248');
      frameGrad.addColorStop(0.5, '#2a2136');
      frameGrad.addColorStop(1, '#1c1626');
    }

    g.fillStyle = frameGrad;
    roundRectPath(g, CAB_X0, CAB_Y0, CAB_X1 - CAB_X0, CAB_Y1 - CAB_Y0, 24);
    g.fill();

    // Outer bevel highlight & lower shadow lip
    g.strokeStyle = pal.woodEdge;
    g.lineWidth = 3.2;
    g.stroke();

    g.strokeStyle = 'rgba(255, 245, 224, 0.22)';
    g.lineWidth = 1.2;
    roundRectPath(g, CAB_X0 + 2.5, CAB_Y0 + 2.5, CAB_X1 - CAB_X0 - 5, CAB_Y1 - CAB_Y0 - 5, 22);
    g.stroke();

    // Subtle decorative corner rivets for Star Atlas observatory brass cabinet
    if (def.id === 'atlas') {
      g.fillStyle = pal.accent;
      for (const [rx, ry] of [
        [CAB_X0 + 14, CAB_Y0 + 16],
        [CAB_X1 - 14, CAB_Y0 + 16],
        [CAB_X0 + 14, CAB_Y1 - 16],
        [CAB_X1 - 14, CAB_Y1 - 16],
      ]) {
        g.beginPath();
        g.arc(rx, ry, 3.2, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  /** Draw bespoke inlaid centre playfield medallion art (lantern, shell/kelp, astrolabe/constellation, pocket watch). */
  function drawCentreArt(g, def) {
    const pal = def.palette;

    if (def.id === 'alice') {
      drawAliceCentreArt(g, pal);
      return;
    }
    if (def.id === 'moby') {
      drawMobyCentreArt(g, pal);
      return;
    }
    if (def.id === 'eighty') {
      drawEightyCentreArt(g, pal);
      return;
    }

    if (def.id === 'lantern') {
      const cx = XC;
      const cy = 586;
      const rad = 74;

      // Calm inlaid river-slate medallion with warm amber inner glow
      const medGrad = g.createRadialGradient(cx, cy - 8, 8, cx, cy, rad);
      medGrad.addColorStop(0, 'rgba(244, 181, 88, 0.22)');
      medGrad.addColorStop(0.55, 'rgba(18, 34, 58, 0.56)');
      medGrad.addColorStop(1, 'rgba(10, 20, 38, 0.64)');
      g.beginPath();
      g.arc(cx, cy, rad, 0, Math.PI * 2);
      g.fillStyle = medGrad;
      g.fill();

      // Double gold filigree border
      g.strokeStyle = 'rgba(240, 207, 150, 0.42)';
      g.lineWidth = 2.2;
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, rad - 7, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(244, 181, 88, 0.24)';
      g.lineWidth = 1.2;
      g.stroke();

      // Delicate river ripples below the floating lantern
      g.strokeStyle = 'rgba(244, 181, 88, 0.30)';
      g.lineWidth = 1.5;
      for (const [ry, rw] of [
        [cy + 30, 34],
        [cy + 39, 44],
        [cy + 47, 26],
      ]) {
        g.beginPath();
        g.ellipse(cx, ry, rw, 5.5, 0, 0.1 * Math.PI, 0.9 * Math.PI);
        g.stroke();
      }

      // Flanking lotus/willow leaves
      g.fillStyle = 'rgba(98, 146, 134, 0.30)';
      for (const sgn of [-1, 1]) {
        g.save();
        g.translate(cx + sgn * 36, cy + 16);
        g.rotate(sgn * 0.45);
        g.beginPath();
        g.ellipse(0, 0, 14, 6.5, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }

      // Central paper lantern silhouette (warm amber glow)
      const lGrad = g.createRadialGradient(cx, cy - 6, 4, cx, cy - 4, 28);
      lGrad.addColorStop(0, 'rgba(255, 232, 168, 0.78)');
      lGrad.addColorStop(0.55, 'rgba(232, 144, 62, 0.52)');
      lGrad.addColorStop(1, 'rgba(186, 86, 48, 0.30)');
      g.beginPath();
      g.ellipse(cx, cy - 4, 21, 25, 0, 0, Math.PI * 2);
      g.fillStyle = lGrad;
      g.fill();
      g.strokeStyle = 'rgba(244, 198, 122, 0.56)';
      g.lineWidth = 1.6;
      g.stroke();

      // Ribbed paper-lantern lines
      g.strokeStyle = 'rgba(140, 74, 38, 0.38)';
      g.lineWidth = 1.1;
      for (const rx of [-11, 0, 11]) {
        g.beginPath();
        g.ellipse(cx, cy - 4, Math.abs(rx) || 1, 24.5, 0, 0, Math.PI * 2);
        g.stroke();
      }
      // Top & bottom wooden lantern caps + tassel
      g.fillStyle = 'rgba(116, 74, 46, 0.78)';
      g.fillRect(cx - 10, cy - 31, 20, 4);
      g.fillRect(cx - 9, cy + 19, 18, 4);
      g.strokeStyle = 'rgba(244, 181, 88, 0.45)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(cx, cy - 39);
      g.lineTo(cx, cy - 31);
      g.stroke();
    } else if (def.id === 'tide') {
      const cx = XC;
      const cy = 588;
      const rad = 76;

      // Calm sea-glass medallion backing
      const medGrad = g.createRadialGradient(cx, cy - 6, 8, cx, cy, rad);
      medGrad.addColorStop(0, 'rgba(128, 208, 192, 0.18)');
      medGrad.addColorStop(0.65, 'rgba(12, 46, 52, 0.52)');
      medGrad.addColorStop(1, 'rgba(9, 34, 38, 0.62)');
      g.beginPath();
      g.arc(cx, cy, rad, 0, Math.PI * 2);
      g.fillStyle = medGrad;
      g.fill();

      // Organic sea-glass double border
      g.strokeStyle = 'rgba(158, 224, 204, 0.38)';
      g.lineWidth = 2.2;
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, rad - 7, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(242, 166, 156, 0.22)';
      g.lineWidth = 1.2;
      g.stroke();

      // Flanking curving kelp fronds inside the medallion
      g.strokeStyle = 'rgba(122, 198, 174, 0.38)';
      g.lineWidth = 3.2;
      g.lineCap = 'round';
      for (const sgn of [-1, 1]) {
        g.beginPath();
        g.moveTo(cx + sgn * 36, cy + 44);
        g.bezierCurveTo(cx + sgn * 54, cy + 16, cx + sgn * 48, cy - 18, cx + sgn * 28, cy - 42);
        g.stroke();
        // Little kelp blades
        g.fillStyle = 'rgba(122, 198, 174, 0.24)';
        for (const [bx, by, rot] of [
          [44, 16, 0.5],
          [47, -6, 0.25],
          [38, -26, -0.15],
        ]) {
          g.save();
          g.translate(cx + sgn * bx, cy + by);
          g.rotate(sgn * rot);
          g.beginPath();
          g.ellipse(0, 0, 10, 4.2, 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
      }

      // Central coral scallop shell motif (above the 3 pearl tide droplets)
      const sy = cy - 6;
      g.beginPath();
      g.moveTo(cx, sy + 18);
      g.arc(cx, sy + 10, 30, Math.PI * 1.12, Math.PI * 1.88, false);
      g.closePath();
      g.fillStyle = 'rgba(242, 166, 156, 0.30)';
      g.fill();
      g.strokeStyle = 'rgba(247, 196, 188, 0.54)';
      g.lineWidth = 1.5;
      g.stroke();

      // Delicate radiating shell ribs
      g.strokeStyle = 'rgba(247, 196, 188, 0.38)';
      g.lineWidth = 1.1;
      for (let i = -2; i <= 2; i++) {
        const a = -Math.PI * 0.5 + i * 0.26;
        g.beginPath();
        g.moveTo(cx, sy + 16);
        g.lineTo(cx + Math.cos(a) * 28, sy + 10 + Math.sin(a) * 28);
        g.stroke();
      }
      // Small pearl hinge at base of shell
      g.beginPath();
      g.arc(cx, sy + 16, 4, 0, Math.PI * 2);
      g.fillStyle = 'rgba(243, 237, 224, 0.55)';
      g.fill();
    } else {
      // Star Atlas: engraved antique brass astrolabe & compass rose framing the live constellation
      const cx = XC;
      const cy = 614;
      const rad = 70;

      const medGrad = g.createRadialGradient(cx, cy, 8, cx, cy, rad);
      medGrad.addColorStop(0, 'rgba(32, 42, 86, 0.54)');
      medGrad.addColorStop(0.7, 'rgba(16, 20, 48, 0.62)');
      medGrad.addColorStop(1, 'rgba(10, 13, 32, 0.72)');
      g.beginPath();
      g.arc(cx, cy, rad, 0, Math.PI * 2);
      g.fillStyle = medGrad;
      g.fill();

      // Engraved brass bezel rings
      g.strokeStyle = 'rgba(212, 175, 99, 0.48)';
      g.lineWidth = 2.2;
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, rad - 8, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(212, 175, 99, 0.28)';
      g.lineWidth = 1.1;
      g.stroke();
      g.beginPath();
      g.arc(cx, cy, rad * 0.54, 0, Math.PI * 2);
      g.strokeStyle = 'rgba(155, 183, 224, 0.18)';
      g.lineWidth = 1;
      g.stroke();

      // 24 fine astrolabe degree ticks around outer bezel
      g.strokeStyle = 'rgba(212, 175, 99, 0.36)';
      g.lineWidth = 1.1;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const inner = i % 6 === 0 ? rad - 13 : rad - 8;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
        g.lineTo(cx + Math.cos(a) * (rad - 1.5), cy + Math.sin(a) * (rad - 1.5));
        g.stroke();
      }

      // Delicate cardinal compass rose points (no text!)
      g.fillStyle = 'rgba(212, 175, 99, 0.36)';
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) * 0.5;
        g.save();
        g.translate(cx + Math.cos(a) * (rad - 14), cy + Math.sin(a) * (rad - 14));
        g.rotate(a);
        g.beginPath();
        g.moveTo(11, 0);
        g.lineTo(0, -3.5);
        g.lineTo(-3, 0);
        g.lineTo(0, 3.5);
        g.closePath();
        g.fill();
        g.restore();
      }
    }
  }

  /** Draw soft painterly backdrop + beveled rails + static drop shadows onto staticCanvas & rampCanvas. */
  function drawStaticPlayfield(game, boardCacheKey = game.tableId) {
    const def = game.tableDef;
    const pal = def.palette;
    const geo = game.world.geo;
    const isMini = !!geo.isMiniBoard;
    const miniId = isMini && game.miniBoard ? game.miniBoard.id : null;
    const miniRend = miniId ? MINI_BOARD_RENDERERS[`${def.id}:${miniId}`] || null : null;
    const imgRec = loadFieldImage(def);

    staticCanvas.width = Math.round(cw * dpr);
    staticCanvas.height = Math.round(ch * dpr);
    configureSmoothing(sctx);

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

    // Beveled cabinet outer frame (wood/stone/brass)
    drawCabinetFrame(sctx, def);

    // Clip to inner playfield contour (rounded top arch + straight sides)
    sctx.save();
    playfieldClipPath(sctx, geo);
    sctx.clip();

    // Base painterly gradient undercoat + texture
    if (isMini) {
      // Punch clean transparent window inside mini-board clip so cached stageBgCanvas composites underneath!
      sctx.save();
      sctx.globalCompositeOperation = 'destination-out';
      sctx.fillStyle = '#000';
      sctx.fillRect(0, 0, W, H);
      sctx.restore();
      if (miniRend && typeof miniRend.drawStatic === 'function') {
        miniRend.drawStatic(sctx, def, geo);
      }
    } else if (def.id === 'alice') {
      // Punch clean transparent window inside playfieldClipPath so offscreen-cached / cross-fading stage backgrounds composite underneath!
      sctx.save();
      sctx.globalCompositeOperation = 'destination-out';
      sctx.fillStyle = '#000';
      sctx.fillRect(0, 0, W, H);
      sctx.restore();
      drawAliceStaticBackdrop(sctx, def, imgRec, true);
    } else if (def.id === 'moby') {
      // Punch clean transparent window inside playfieldClipPath so offscreen-cached / cross-fading marine-oil stage backgrounds composite underneath!
      sctx.save();
      sctx.globalCompositeOperation = 'destination-out';
      sctx.fillStyle = '#000';
      sctx.fillRect(0, 0, W, H);
      sctx.restore();
      drawMobyStaticBackdrop(sctx, def, imgRec, true);
    } else if (def.id === 'eighty') {
      // Punch clean transparent window inside playfieldClipPath so live cross-fading stage backgrounds composite underneath!
      sctx.save();
      sctx.globalCompositeOperation = 'destination-out';
      sctx.fillStyle = '#000';
      sctx.fillRect(0, 0, W, H);
      sctx.restore();
      drawEightyStaticBackdrop(sctx, def, imgRec, true);
    } else if (def.id === 'tide') {
      // Round 11: punch a transparent window so the cached / cross-fading Tide stage paintings composite underneath
      sctx.save();
      sctx.globalCompositeOperation = 'destination-out';
      sctx.fillStyle = '#000';
      sctx.fillRect(0, 0, W, H);
      sctx.restore();
    } else if (def.id === 'lantern') {
      // Punch clean transparent window so the cross-fading river stage backgrounds composite underneath
      sctx.save();
      sctx.globalCompositeOperation = 'destination-out';
      sctx.fillStyle = '#000';
      sctx.fillRect(0, 0, W, H);
      sctx.restore();
      drawLanternStaticBackdrop(sctx, def);
    } else if (def.id === 'atlas') {
      // Punch clean transparent window inside playfieldClipPath so the cross-fading observatory stage backgrounds composite underneath!
      sctx.save();
      sctx.globalCompositeOperation = 'destination-out';
      sctx.fillStyle = '#000';
      sctx.fillRect(0, 0, W, H);
      sctx.restore();
    } else {
      const fieldGrad = sctx.createLinearGradient(0, 0, 0, H);
      fieldGrad.addColorStop(0, pal.bgTop);
      fieldGrad.addColorStop(0.45, pal.bgMid);
      fieldGrad.addColorStop(1, pal.bgBot);
      sctx.fillStyle = fieldGrad;
      sctx.fillRect(0, 0, W, H);

      // Playfield texture (~30% stronger visibility than Round 1; works cleanly with both -2.webp and old .webp)
      if (imgRec.ready && imgRec.img) {
        sctx.save();
        sctx.globalAlpha = imgRec.tier === 'v2' ? 0.90 : 0.92;
        const iw = imgRec.img.naturalWidth || W;
        const ih = imgRec.img.naturalHeight || H;
        const scale = Math.max(W / iw, H / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        sctx.drawImage(imgRec.img, (W - dw) * 0.5, (H - dh) * 0.5, dw, dh);
        sctx.restore();

        // Keep centre calm for effortless steel ball contrast; soften painted river lanterns on Lantern v2 art
        if (imgRec.tier === 'v2' && def.id === 'tide') {
          const calmGlaze = sctx.createRadialGradient(XC, 460, 70, XC, 480, 420);
          calmGlaze.addColorStop(0, 'rgba(10, 38, 44, 0.30)');
          calmGlaze.addColorStop(0.65, 'rgba(10, 36, 42, 0.22)');
          calmGlaze.addColorStop(1, 'rgba(6, 20, 24, 0.34)');
          sctx.fillStyle = calmGlaze;
          sctx.fillRect(0, 0, W, H);
        } else if (imgRec.tier === 'v2' && def.id === 'lantern') {
          // Cover the 7 glowing painted lanterns in field-lantern-2.webp with soft dark river patches
          // so painted art never reads as lit playfield inserts (preserves willows, reeds, rocks & lily pads).
          const paintedLanterns = [
            [121, 208, 42, 50],
            [426, 174, 42, 48],
            [472, 224, 38, 48],
            [125, 644, 42, 52],
            [52, 744, 40, 48],
            [467, 578, 42, 50],
            [478, 810, 44, 52],
          ];
          for (let pi = 0; pi < paintedLanterns.length; pi++) {
            const [lx, ly, rx, ry] = paintedLanterns[pi];
            sctx.save();
            sctx.translate(lx, ly);
            sctx.scale(1, ry / rx);
            const patch = sctx.createRadialGradient(0, 0, rx * 0.28, 0, 0, rx);
            patch.addColorStop(0, 'rgba(14, 30, 52, 0.96)');
            patch.addColorStop(0.62, 'rgba(13, 27, 48, 0.84)');
            patch.addColorStop(1, 'rgba(13, 27, 48, 0)');
            sctx.fillStyle = patch;
            sctx.beginPath();
            sctx.arc(0, 0, rx, 0, Math.PI * 2);
            sctx.fill();
            sctx.restore();
          }
          const vig = sctx.createRadialGradient(XC, 460, 120, XC, 480, 520);
          vig.addColorStop(0, 'rgba(6, 12, 24, 0.14)');
          vig.addColorStop(1, pal.vignette);
          sctx.fillStyle = vig;
          sctx.fillRect(0, 0, W, H);
      } else {
          const vig = sctx.createRadialGradient(XC, 460, 120, XC, 480, 520);
          vig.addColorStop(0, 'rgba(6, 12, 24, 0.12)');
          vig.addColorStop(1, pal.vignette);
          sctx.fillStyle = vig;
          sctx.fillRect(0, 0, W, H);
        }
      } else {
        // Painterly vector fallback motifs so each table looks lush even without images
        drawVectorBackdrop(sctx, def);
        const vig = sctx.createRadialGradient(XC, 460, 120, XC, 480, 520);
        vig.addColorStop(0, 'rgba(0, 0, 0, 0.04)');
        vig.addColorStop(1, pal.vignette);
        sctx.fillStyle = vig;
        sctx.fillRect(0, 0, W, H);
      }
    }

    // Subtle inlaid table floor guides + bespoke centre art medallion (main board only)
    if (!isMini) {
      drawCentreArt(sctx, def);
      drawTableInlays(sctx, def, geo);
      if (def.id === 'alice') {
        drawAliceStaticFeatures(sctx, def);
      } else if (def.id === 'moby') {
        drawMobyStaticFeatures(sctx, def, geo);
      } else if (def.id === 'eighty') {
        drawEightyStaticFeatures(sctx, def, geo);
      }

      // Shooter lane recessed wooden/stone trough with inner bevel shadow
      sctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      sctx.fillRect(LANE_X + 4, 236, XR - LANE_X - 8, H - 236);
      sctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      sctx.fillRect(LANE_X + 4, 236, 7, H - 236);
    }

    // --- STATIC DROP SHADOWS UNDER ALL RAISED PARTS (zero per-frame blur!) ---
    sctx.save();
    sctx.lineCap = 'round';
    sctx.lineJoin = 'round';

    // Shadow under straight walls, guides, inlanes, aprons
    sctx.strokeStyle = 'rgba(0, 0, 0, 0.30)';
    for (const s of geo.segs) {
      if (s.fromCurve || s.kind === 'standTarget' || s.kind === 'dropTarget' || s.kind === 'kicker' || s.kind === 'arch') continue;
      sctx.beginPath();
      sctx.moveTo(s.a[0] + 3.5, s.a[1] + 6);
      sctx.lineTo(s.b[0] + 3.5, s.b[1] + 6);
      sctx.lineWidth = s.t * 2 + 2;
      sctx.stroke();
    }
    // Shadow under smooth curved walls & curved inlanes
    for (const cv of geo.curves || []) {
      tracePolyline(sctx, cv.pts, 3.5, 6);
      sctx.lineWidth = cv.t * 2 + 2;
      sctx.stroke();
    }
    // Shadow under slingshot housings
    sctx.fillStyle = 'rgba(0, 0, 0, 0.30)';
    for (const sl of geo.slings) {
      traceSlingshotPath(sctx, sl, 4, 7);
      sctx.fill();
    }
    // Shadow under pop bumpers & posts
    for (const o of geo.circles) {
      if (o.kind === 'bumper') {
        sctx.beginPath();
        sctx.arc(o.x + 4.5, o.y + 8, o.r + 1.5, 0, Math.PI * 2);
        sctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
        sctx.fill();
      } else if (o.kind === 'post' && !o.dynamic) {
        sctx.beginPath();
        sctx.arc(o.x + 2.5, o.y + 4.5, o.r + 0.5, 0, Math.PI * 2);
        sctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
        sctx.fill();
      }
    }
    // Shadow under narrow twin-rail wireform ramps (NO wide opaque blob!)
    sctx.strokeStyle = 'rgba(0, 0, 0, 0.26)';
    for (const ramp of geo.ramps) {
      for (const rail of [ramp.leftRail, ramp.rightRail]) {
        tracePolyline(sctx, rail, 6, 10);
        sctx.lineWidth = 4.5;
        sctx.stroke();
      }
    }
    sctx.restore();

    // --- BEVELED SLINGSHOT HOUSINGS ---
    for (const sl of geo.slings) {
      traceSlingshotPath(sctx, sl);
      sctx.fillStyle = pal.slingFill;
      sctx.fill();
      sctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
      sctx.lineWidth = 6;
      sctx.lineJoin = 'round';
      sctx.stroke();
      sctx.strokeStyle = pal.wall;
      sctx.lineWidth = 3.6;
      sctx.stroke();
      sctx.strokeStyle = pal.wallHighlight;
      sctx.lineWidth = 1.2;
      sctx.stroke();

      // Subtle themed decorative ornament on slingshot cap
      const cx = (sl.a[0] + sl.b[0] + sl.c[0]) / 3;
      const cy = (sl.a[1] + sl.b[1] + sl.c[1]) / 3;
      sctx.beginPath();
      sctx.arc(cx, cy, 5, 0, Math.PI * 2);
      sctx.fillStyle = pal.accentSoft;
      sctx.fill();
      sctx.strokeStyle = pal.accent;
      sctx.lineWidth = 1.2;
      sctx.stroke();
    }

    // --- LOWER APRON WITH PER-TABLE SHAPE & BEVEL ---
    const apronL = geo.apronLeft || [[XL, 850], [176, 980]];
    const apronR = geo.apronRight || [[LANE_X, 850], [mirrorX(176), 980]];
    const apronGrad = sctx.createLinearGradient(0, 840, 0, H);
    apronGrad.addColorStop(0, pal.apron);
    apronGrad.addColorStop(1, '#0a0f1c');
    sctx.fillStyle = apronGrad;

    sctx.beginPath();
    sctx.moveTo(apronL[0][0], apronL[0][1]);
    for (let i = 1; i < apronL.length; i++) sctx.lineTo(apronL[i][0], apronL[i][1]);
    sctx.lineTo(apronL[apronL.length - 1][0], H);
    sctx.lineTo(XL, H);
    sctx.closePath();
    sctx.fill();

    sctx.beginPath();
    sctx.moveTo(apronR[0][0], apronR[0][1]);
    for (let i = 1; i < apronR.length; i++) sctx.lineTo(apronR[i][0], apronR[i][1]);
    sctx.lineTo(apronR[apronR.length - 1][0], H);
    sctx.lineTo(LANE_X, H);
    sctx.closePath();
    sctx.fill();

    // Subtle per-table apron trim ornament (timber pin-stripe on Lantern, sea-glass arc on Tide, brass plates & left kickback housing on Atlas)
    const strokeApronTrim = (style, lineWidth, yOffset) => {
      sctx.strokeStyle = style;
      sctx.lineWidth = lineWidth;
      for (const pts of [apronL, apronR]) {
        sctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const px = pts[i][0];
          const py = pts[i][1] + yOffset;
          if (i === 0) sctx.moveTo(px, py);
          else sctx.lineTo(px, py);
        }
        sctx.stroke();
      }
    };

    if (def.id === 'lantern') {
      sctx.strokeStyle = 'rgba(244, 181, 88, 0.28)';
      sctx.lineWidth = 1.6;
      sctx.beginPath();
      sctx.moveTo(XL + 12, 876);
      sctx.lineTo(156, 986);
      sctx.moveTo(LANE_X - 12, 876);
      sctx.lineTo(mirrorX(156), 986);
      sctx.stroke();
    } else if (def.id === 'tide') {
      strokeApronTrim('rgba(158, 224, 204, 0.30)', 1.8, 12);
    } else if (def.id === 'atlas') {
      // Brass corner rivets on Atlas faceted apron + recessed left kickback solenoid housing
      sctx.fillStyle = pal.accent;
      for (const [rx, ry] of [
        [44, 922],
        [92, 956],
        [mirrorX(44), 922],
        [mirrorX(92), 956],
      ]) {
        sctx.beginPath();
        sctx.arc(rx, ry, 2.8, 0, Math.PI * 2);
        sctx.fill();
      }
      if (geo.hasLeftKickbackLane) {
        const kx = (XL + 6 + (geo.outX - 3)) * 0.5;
        sctx.fillStyle = 'rgba(212, 175, 99, 0.26)';
        sctx.fillRect(kx - 9, 774, 18, 62);
        sctx.strokeStyle = pal.accent;
        sctx.lineWidth = 1.8;
        sctx.strokeRect(kx - 9, 774, 18, 62);
        // Brass coil ticks inside left kickback lane
        sctx.strokeStyle = 'rgba(247, 230, 184, 0.55)';
        sctx.lineWidth = 1.4;
        for (let ky = 786; ky <= 828; ky += 8) {
          sctx.beginPath();
          sctx.moveTo(kx - 6, ky);
          sctx.lineTo(kx + 6, ky);
          sctx.stroke();
        }
      }
    } else if (def.id === 'alice') {
      // Storybook gold-leaf curved apron border + rose emblem dots
      strokeApronTrim('rgba(200, 155, 68, 0.45)', 1.8, 10);
      sctx.fillStyle = pal.roseRed || '#c43b42';
      for (const [rx, ry] of [[52, 938], [mirrorX(52), 938]]) {
        sctx.beginPath();
        sctx.arc(rx, ry, 4.2, 0, Math.PI * 2);
        sctx.fill();
      }
    } else if (def.id === 'moby') {
      // Ship-hull oak plank seams & nautical brass studs on Moby's steep prow apron
      strokeApronTrim('rgba(200, 160, 82, 0.34)', 1.6, 11);
      sctx.fillStyle = pal.accent;
      for (const [rx, ry] of [[46, 948], [84, 966], [mirrorX(46), 948], [mirrorX(84), 966]]) {
        sctx.beginPath();
        sctx.arc(rx, ry, 2.6, 0, Math.PI * 2);
        sctx.fill();
      }
    } else if (def.id === 'eighty') {
      // Victorian brass trunk corner straps & Reform-Club gold pinstripe on 3-stepped apron
      strokeApronTrim('rgba(207, 161, 76, 0.42)', 1.8, 10);
      sctx.fillStyle = pal.brass || pal.accent;
      for (const [rx, ry] of [[42, 902], [86, 948], [mirrorX(42), 902], [mirrorX(86), 948]]) {
        sctx.fillRect(rx - 3, ry - 3, 6, 6);
      }
    }

    // --- BEVELED WOOD / BRASS / STONE WALLS, ARCH & CURVED GUIDES ---
    sctx.lineCap = 'round';
    sctx.lineJoin = 'round';
    const strokeBeveled = (traceFn, thickness, isApron = false) => {
      // 1. Dark beveled outer shadow edge
      traceFn(0, 0);
      sctx.strokeStyle = 'rgba(0, 0, 0, 0.48)';
      sctx.lineWidth = thickness * 2 + 2.2;
      sctx.stroke();

      // 2. Main wood / stone / brass material body
      traceFn(0, 0);
      sctx.strokeStyle = isApron ? pal.woodEdge : pal.wall;
      sctx.lineWidth = thickness * 2;
      sctx.stroke();

      // 3. Soft top-left bevel specular highlight
      traceFn(-0.8, -0.9);
      sctx.strokeStyle = pal.wallHighlight;
      sctx.lineWidth = Math.max(1.5, thickness * 0.42);
      sctx.stroke();
    };

    // Smooth arch rail
    strokeBeveled((ox, oy) => tracePolyline(sctx, geo.arch, ox, oy), 6, false);

    // Straight walls, guides, lane dividers, inlanes, aprons (skip curved segments handled continuously below)
    for (const s of geo.segs) {
      if (
        s.fromCurve ||
        s.kind === 'arch' ||
        s.kind === 'standTarget' ||
        s.kind === 'dropTarget' ||
        s.kind === 'kicker'
      ) {
        continue;
      }
      strokeBeveled(
        (ox, oy) => {
          sctx.beginPath();
          sctx.moveTo(s.a[0] + ox, s.a[1] + oy);
          sctx.lineTo(s.b[0] + ox, s.b[1] + oy);
        },
        s.t,
        s.kind === 'apron',
      );
    }

    // Smooth continuous curved rubber walls, curved inlanes & curved aprons
    for (const cv of geo.curves || []) {
      strokeBeveled((ox, oy) => tracePolyline(sctx, cv.pts, ox, oy), cv.t, cv.kind === 'apron');
    }

    // Beveled rubber posts (skip dynamic posts such as Moby's rising Finale centre post)
    for (const o of geo.circles) {
      if (o.kind !== 'post' || o.dynamic) continue;
      sctx.beginPath();
      sctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
      sctx.fillStyle = pal.wallHighlight;
      sctx.fill();
      sctx.strokeStyle = pal.wood;
      sctx.lineWidth = 2.2;
      sctx.stroke();
      sctx.beginPath();
      sctx.arc(o.x - o.r * 0.15, o.y - o.r * 0.15, o.r * 0.52, 0, Math.PI * 2);
      sctx.fillStyle = pal.accent;
      sctx.fill();
    }

    sctx.restore(); // end playfield clip
    sctx.restore(); // end table transform

    // --- PRE-RENDER NARROW WIREFORM RAISED RAMPS INTO CROPPED OVERLAY CANVAS ---
    if (!geo.ramps.length) {
      rampBox.empty = true;
      rampCanvas.width = 1;
      rampCanvas.height = 1;
    } else {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const ramp of geo.ramps) {
        for (const rail of [ramp.leftRail, ramp.rightRail, ramp.pts]) {
          for (let i = 0; i < rail.length; i++) {
            const rx = rail[i][0];
            const ry = rail[i][1];
            if (rx < minX) minX = rx;
            if (ry < minY) minY = ry;
            if (rx > maxX) maxX = rx;
            if (ry > maxY) maxY = ry;
          }
        }
      }
      const pad = 16;
      const px0 = Math.max(0, Math.floor((fit.x + (minX - pad) * fit.s) * dpr));
      const py0 = Math.max(0, Math.floor((fit.y + (minY - pad) * fit.s) * dpr));
      const px1 = Math.min(staticCanvas.width, Math.ceil((fit.x + (maxX + pad) * fit.s) * dpr));
      const py1 = Math.min(staticCanvas.height, Math.ceil((fit.y + (maxY + pad) * fit.s) * dpr));
      rampBox.px = px0;
      rampBox.py = py0;
      rampBox.pw = Math.max(1, px1 - px0);
      rampBox.ph = Math.max(1, py1 - py0);
      rampBox.empty = false;

      rampCanvas.width = rampBox.pw;
      rampCanvas.height = rampBox.ph;
      configureSmoothing(rctx);
      rctx.setTransform(1, 0, 0, 1, 0, 0);
      rctx.clearRect(0, 0, rampBox.pw, rampBox.ph);
      rctx.setTransform(dpr, 0, 0, dpr, -rampBox.px, -rampBox.py);
      rctx.save();
      rctx.translate(fit.x, fit.y);
      rctx.scale(fit.s, fit.s);
      rctx.lineCap = 'round';
      rctx.lineJoin = 'round';

      for (const ramp of geo.ramps) {
        const pts = ramp.pts;
        const left = ramp.leftRail;
        const right = ramp.rightRail;

        // 1. Subtle clear-plastic entry chute ONLY over the first 25% rising mouth (NO wide band over playfield!)
        const mouthEnd = Math.min(pts.length - 1, Math.max(4, Math.floor(pts.length * 0.24)));
        rctx.beginPath();
        for (let i = 0; i <= mouthEnd; i++) {
          if (i === 0) rctx.moveTo(left[i][0], left[i][1]);
          else rctx.lineTo(left[i][0], left[i][1]);
        }
        for (let i = mouthEnd; i >= 0; i--) {
          rctx.lineTo(right[i][0], right[i][1]);
        }
        rctx.closePath();
        rctx.fillStyle = 'rgba(255, 252, 244, 0.08)';
        rctx.fill();

        // 2. Wireform cross-ties/rungs along the elevated return path (skipped on Eighty, which draws real railway sleepers + rails)
        if (def.id !== 'eighty') {
          for (let i = 3; i < pts.length - 1; i += 3) {
            rctx.beginPath();
            rctx.moveTo(left[i][0], left[i][1]);
            rctx.lineTo(right[i][0], right[i][1]);
            rctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
            rctx.lineWidth = 3.2;
            rctx.stroke();
            rctx.strokeStyle = pal.rail;
            rctx.lineWidth = 1.6;
            rctx.stroke();
          }
        }

        // 3. Narrow twin beveled wireform rails
        for (const rail of [left, right]) {
          tracePolyline(rctx, rail);
          rctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
          rctx.lineWidth = 5.4;
          rctx.stroke();

          rctx.strokeStyle = pal.rail;
          rctx.lineWidth = 3.6;
          rctx.stroke();

          tracePolyline(rctx, rail, -0.6, -0.7);
          rctx.strokeStyle = pal.wallHighlight;
          rctx.lineWidth = 1.25;
          rctx.stroke();
        }

        // 4. Visible entry gate / arch bracket at pts[0]
        const l0 = left[0];
        const r0 = right[0];
        rctx.beginPath();
        rctx.moveTo(l0[0], l0[1]);
        rctx.lineTo(r0[0], r0[1]);
        rctx.strokeStyle = 'rgba(0, 0, 0, 0.48)';
        rctx.lineWidth = 6.5;
        rctx.stroke();
        rctx.strokeStyle = pal.woodEdge;
        rctx.lineWidth = 4.2;
        rctx.stroke();
        rctx.strokeStyle = pal.wallHighlight;
        rctx.lineWidth = 1.4;
        rctx.stroke();
        for (const ep of [l0, r0]) {
          rctx.beginPath();
          rctx.arc(ep[0], ep[1], 5.2, 0, Math.PI * 2);
          rctx.fillStyle = pal.accent;
          rctx.fill();
          rctx.strokeStyle = pal.wood;
          rctx.lineWidth = 1.8;
          rctx.stroke();
        }

        // 5. Visible exit drop-out bracket at pts[last] feeding cleanly into inlane
        const last = pts.length - 1;
        const lEnd = left[last];
        const rEnd = right[last];
        const pEnd = pts[last];
        rctx.beginPath();
        rctx.moveTo(lEnd[0], lEnd[1]);
        rctx.quadraticCurveTo(pEnd[0], pEnd[1] + 9, rEnd[0], rEnd[1]);
        rctx.strokeStyle = 'rgba(0, 0, 0, 0.42)';
        rctx.lineWidth = 5;
        rctx.stroke();
        rctx.strokeStyle = pal.rail;
        rctx.lineWidth = 2.8;
        rctx.stroke();
        for (const ep of [lEnd, rEnd]) {
          rctx.beginPath();
          rctx.arc(ep[0], ep[1], 4, 0, Math.PI * 2);
          rctx.fillStyle = pal.wallHighlight;
          rctx.fill();
        }
      }
      if (def.id === 'alice') {
        drawAliceRampsOverlay(rctx, def);
      } else if (def.id === 'moby') {
        drawMobyRampsOverlay(rctx, def);
      } else if (def.id === 'eighty') {
        drawEightyRampsOverlay(rctx, def, geo);
      }
      rctx.restore();
    }

    // Release decoded stage images from any previous table when switching tables
    if (cachedBaseTableId && cachedBaseTableId !== def.id) {
      releaseTableStageImages(cachedBaseTableId);
      stageBgCache.dirty = true;
    }
    cachedBaseTableId = def.id;
    cachedTableId = boardCacheKey;
    cachedW = cw;
    cachedH = ch;
  }

  function drawVectorBackdrop(g, def) {
    const pal = def.palette;
    if (def.id === 'lantern') {
      const moon = g.createRadialGradient(254, 180, 12, 254, 180, 260);
      moon.addColorStop(0, 'rgba(244, 181, 88, 0.26)');
      moon.addColorStop(0.6, 'rgba(232, 139, 58, 0.08)');
      moon.addColorStop(1, 'rgba(15, 28, 51, 0)');
      g.fillStyle = moon;
      g.fillRect(0, 0, W, H);

      g.strokeStyle = pal.waterLine;
      g.lineWidth = 3;
      for (let y = 420; y < 840; y += 36) {
        g.beginPath();
        g.moveTo(45, y);
        g.bezierCurveTo(160, y - 10, 340, y + 10, 465, y);
        g.stroke();
      }
    } else if (def.id === 'tide') {
      const beam = g.createRadialGradient(254, 120, 15, 254, 240, 360);
      beam.addColorStop(0, 'rgba(158, 224, 204, 0.24)');
      beam.addColorStop(1, 'rgba(13, 43, 48, 0)');
      g.fillStyle = beam;
      g.fillRect(0, 0, W, H);

      g.strokeStyle = 'rgba(110, 196, 180, 0.14)';
      g.lineWidth = 14;
      g.lineCap = 'round';
      for (const kx of [95, 195, 315, 420]) {
        g.beginPath();
        g.moveTo(kx, 880);
        g.bezierCurveTo(kx - 22, 720, kx + 24, 560, kx - 8, 430);
        g.stroke();
      }
    } else {
      const nebula = g.createRadialGradient(254, 340, 20, 254, 420, 340);
      nebula.addColorStop(0, 'rgba(155, 183, 224, 0.20)');
      nebula.addColorStop(1, 'rgba(16, 20, 43, 0)');
      g.fillStyle = nebula;
      g.fillRect(0, 0, W, H);

      g.strokeStyle = 'rgba(212, 175, 99, 0.14)';
      g.lineWidth = 1.5;
      for (const rad of [85, 145, 205]) {
        g.beginPath();
        g.arc(254, 572, rad, 0, Math.PI * 2);
        g.stroke();
      }
      g.fillStyle = 'rgba(239, 229, 204, 0.38)';
      for (let i = 0; i < 36; i++) {
        const sx = 45 + ((i * 97) % 415);
        const sy = 55 + ((i * 173) % 740);
        g.beginPath();
        g.arc(sx, sy, (i % 3) * 0.6 + 1, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  function drawTableInlays(g, def, geo) {
    // Subtle recessed floor frames for ramp & orbit entry arrows (lit dynamically when goal is active!)
    // Alice uses bespoke shrink (small ball) & grow (big ball) floor medallions in alice-draw.js instead of generic grey chevrons.
    if (def.id !== 'alice') {
      for (const ramp of geo.ramps) {
        const p0 = ramp.pts[0];
        drawArrowInsert(g, p0[0], p0[1] + 28, 13, -Math.PI * 0.5, 'rgba(10, 16, 28, 0.42)', def.palette.accentSoft);
        drawArrowInsert(g, p0[0], p0[1] + 48, 10, -Math.PI * 0.5, 'rgba(10, 16, 28, 0.36)', def.palette.accentSoft);
      }
    }
    // Orbit entry arrow bezels
    const leftOrbX = def.id === 'atlas' ? 52 : def.id === 'moby' || def.id === 'eighty' ? 56 : 66;
    const leftOrbY = def.id === 'atlas' ? 378 : def.id === 'moby' || def.id === 'eighty' ? 344 : 300;
    const rightOrbX = def.id === 'atlas' ? 458 : def.id === 'moby' || def.id === 'eighty' ? 458 : 444;
    const rightOrbY = def.id === 'atlas' ? 316 : def.id === 'moby' || def.id === 'eighty' ? 324 : 300;
    drawArrowInsert(g, leftOrbX, leftOrbY, 11, -Math.PI * 0.5, 'rgba(10, 16, 28, 0.38)', def.palette.accentSoft);
    drawArrowInsert(g, rightOrbX, rightOrbY, 11, -Math.PI * 0.5, 'rgba(10, 16, 28, 0.38)', def.palette.accentSoft);
  }

  function drawArrowInsert(g, x, y, size, ang, fill, stroke) {
    g.save();
    g.translate(x, y);
    g.rotate(ang);
    g.beginPath();
    g.moveTo(size, 0);
    g.lineTo(-size * 0.58, -size * 0.72);
    g.lineTo(-size * 0.26, 0);
    g.lineTo(-size * 0.58, size * 0.72);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = 1.6;
      g.stroke();
    }
    g.restore();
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

  function playfieldClipPath(g, geo = null) {
    if (geo && geo.isMiniBoard && geo.miniArch) {
      const a = geo.miniArch;
      g.beginPath();
      g.moveTo(XL, H);
      g.lineTo(XL, a.cy);
      g.arc(a.cx, a.cy, a.r, Math.PI, Math.PI * 2, false);
      g.lineTo(LANE_X, H);
      g.closePath();
      return;
    }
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
          x: clampLabelX(ev.x || XC, pillW),
          y: Math.max(120, Math.min(780, ev.y || 360)),
          age: 0,
          dur: important ? 1.8 : 1.25,
          important,
        });
        if (floatLabels.length > 6) floatLabels.shift();
      }
    }
  }

  /** Draw pulsing goal inserts & directional arrows showing the shots that advance the current mission. */
  function drawGoalInserts(g, game, time) {
    const def = game.tableDef;
    const pal = def.palette;
    const geo = game.world.geo;
    const ts = game.tableState;
    const ms = game.missions;
    const goals = ms ? getActiveGoalShots(ms) : [];
    const hintBoost = ms && ms.hintActive ? 1.25 : 1.0;
    const speed = ms && ms.hintActive ? 6.2 : 4.4;
    const pulse = Math.min(1, (reducedMotion ? 0.78 : 0.50 + 0.44 * Math.sin(time * speed)) * hintBoost);
    const pulseAlt = Math.min(1, (reducedMotion ? 0.68 : 0.50 + 0.44 * Math.sin(time * speed - 0.9)) * hintBoost);
    const glowSpr =
      def.id === 'lantern' ? lanternGlowSprite : def.id === 'tide' ? tideGlowSprite : warmGlowSprite;
    const orbSpr = def.id === 'tide' ? seaGlowSprite : glowSpr;

    const drawLitArrow = (x, y, size, ang, sprite, alpha, fillCol) => {
      g.globalAlpha = Math.min(1, alpha * 0.62);
      g.drawImage(sprite, x - size * 2.1, y - size * 2.1, size * 4.2, size * 4.2);
      g.globalAlpha = Math.min(1, 0.44 + alpha * 0.56);
      drawArrowInsert(g, x, y, size, ang, fillCol, pal.wallHighlight);
      g.globalAlpha = 1;
    };

    const wants = (tag) => goals.includes(tag);

    // 1. Ramp goal arrows (mission goal OR signature jackpot active!)
    const doorReady = def.id === 'alice' && isLittleDoorLit(game);
    for (const ramp of geo.ramps) {
      const rampActive =
        wants(ramp.id) ||
        (def.id === 'alice' && ramp.id === 'mushroomShrink' && wants('littleDoor') && !doorReady) ||
        (def.id === 'lantern' && ts.multiball) ||
        (def.id === 'tide' && ts.highTide) ||
        (def.id === 'atlas' && ts.telescopeJackpotTimer > 0) ||
        (def.id === 'alice' && ts.rabbitMultiball) ||
        (def.id === 'moby' && (ts.whaleMultiball || ts.chaseComboStep === 1 || ts.goOnDeckLit)) ||
        (def.id === 'eighty' && ts.fullSteamMultiball);
      if (rampActive) {
        const p0 = ramp.pts[0];
        drawLitArrow(p0[0], p0[1] + 48, 10, -Math.PI * 0.5, glowSpr, pulseAlt, pal.bumperB);
        drawLitArrow(p0[0], p0[1] + 28, 13, -Math.PI * 0.5, glowSpr, pulse, pal.warmGlow);
      }
    }

    // 1b. Alice-specific Rabbit Hole, Little Door, Cheshire's Branch & Tea-Party Spinner goal arrows
    if (def.id === 'alice') {
      if (wants('rabbitHole') || ts.lockLit || ts.superJackpotLit || ts.hallLit) {
        drawLitArrow(174, 432, 12, -Math.PI * 0.65, glowSpr, pulse, pal.warmGlow);
      }
      if (doorReady) {
        drawLitArrow(LITTLE_DOOR.cx - 14, LITTLE_DOOR.cy + 34, 12, Math.atan2(LITTLE_DOOR.uy, LITTLE_DOOR.ux), glowSpr, pulse, pal.warmGlow);
      }
      if (wants('cheshireBranch') && geo.rollovers) {
        let brRv = null;
        for (let i = 0; i < geo.rollovers.length; i++) {
          if (geo.rollovers[i].id === 'cheshireBranch') {
            brRv = geo.rollovers[i];
            break;
          }
        }
        if (brRv) {
          drawLitArrow(brRv.x - 10, brRv.y + 34, 11, -Math.PI * 0.38, glowSpr, pulse, pal.warmGlow);
        }
      }
      if (wants('teaSpinner') && geo.spinners && geo.spinners[0]) {
        const sp = geo.spinners[0];
        drawLitArrow((sp.x0 + sp.x1) * 0.5, sp.y + 34, 11, -Math.PI * 0.5, glowSpr, pulseAlt, pal.warmGlow);
      }
    }

    // 1c. Moby-Dick Doubloon, White Whale, Lookout Lane, Try-the-Wind spinner & Corposant Bumper mission/jackpot cues
    if (def.id === 'moby') {
      if (wants('doubloon') || ts.doubloonLit) {
        drawLitArrow(DOUBLOON_TARGET.x, DOUBLOON_TARGET.y + 38, 12, -Math.PI * 0.5, glowSpr, pulse, pal.warmGlow);
      }
      if (wants('windSpinner') && geo.spinners && geo.spinners[0]) {
        const sp = geo.spinners[0];
        drawLitArrow((sp.x0 + sp.x1) * 0.5, sp.y + 44, 11, -Math.PI * 0.5, glowSpr, pulseAlt, pal.warmGlow);
      }
      if (isMobyLookoutLit(ts, ms) && geo.rollovers && geo.rollovers[0]) {
        const lk = geo.rollovers[0];
        drawLitArrow(lk.x + 2, lk.y + 34, 11, -Math.PI * 0.54, glowSpr, pulse, pal.warmGlow);
      }
      if ((wants('whale') || ts.chaseComboStep === 2) && ts.whaleSurfaced) {
        drawLitArrow(ts.whaleX, ts.whaleY + 38, 12, -Math.PI * 0.5, seaGlowSprite, pulse, pal.ivory);
      }
      if (wants('bumpers')) {
        for (const o of geo.circles) {
          if (o.kind === 'bumper' && (!ts.corposantsLit || !ts.corposantsLit[o.index])) {
            g.globalAlpha = pulse * 0.52;
            g.drawImage(corposantGlowSprite, o.x - 32, o.y - 32, 64, 64);
            g.globalAlpha = 1;
          }
        }
      }
    }

    // 2. Orbit entry arrows (including Eighty Days left Steamer Orbit & right Date-Line Lane)
    const orbitActive =
      wants('orbits') ||
      (def.id === 'tide' && !ts.highTide && !wants('kelpRamp')) ||
      (def.id === 'atlas' && ts.constellationLines === 4);
    const leftOrbLit =
      orbitActive ||
      wants('steamerOrbit') ||
      (def.id === 'eighty' && ts.fullSteamMultiball);
    const rightOrbLit = orbitActive || wants('dateLine');
    if (leftOrbLit || rightOrbLit) {
      const leftOrbX = def.id === 'atlas' ? 52 : def.id === 'moby' || def.id === 'eighty' ? 56 : 66;
      const leftOrbY = def.id === 'atlas' ? 378 : def.id === 'moby' || def.id === 'eighty' ? 344 : 300;
      const rightOrbX = def.id === 'atlas' ? 458 : def.id === 'moby' || def.id === 'eighty' ? 458 : 444;
      const rightOrbY = def.id === 'atlas' ? 316 : def.id === 'moby' || def.id === 'eighty' ? 324 : 300;
      if (leftOrbLit) drawLitArrow(leftOrbX, leftOrbY, 11, -Math.PI * 0.5, orbSpr, pulse * 0.9, pal.warmGlow);
      if (rightOrbLit) drawLitArrow(rightOrbX, rightOrbY, 11, -Math.PI * 0.5, orbSpr, pulseAlt * 0.9, pal.accent);
    }

    // 3. Scoop / Mode-Start Saucer arrows & pulsing ring
    if (geo.scoops.length > 0) {
      const sc = geo.scoops[0];
      const modeStartLit = ms && ms.phase === 'readyStart';
      const scoopActive =
        modeStartLit ||
        wants('scoop') ||
        (def.id === 'lantern' && !ts.multiball && (ts.lanternsLit >= 2 || ts.lockBoosted));
      if (scoopActive && !(def.id === 'atlas' && ts.telescopeActive)) {
        const aimAng = def.id === 'lantern' ? -Math.PI * 0.35 : -Math.PI * 0.5;
        const ax = def.id === 'lantern' ? sc.x - 18 : sc.x;
        const ay = def.id === 'lantern' ? sc.y + 34 : sc.y + 34;
        drawLitArrow(ax, ay, modeStartLit ? 14 : 11, aimAng, glowSpr, pulse, pal.warmGlow);
        if (modeStartLit) {
          const ringR = sc.r + 8 + (reducedMotion ? 0 : Math.sin(time * 7) * 3);
          g.globalAlpha = pulse;
          g.beginPath();
          g.arc(sc.x, sc.y, ringR, 0, Math.PI * 2);
          g.strokeStyle = pal.warmGlow;
          g.lineWidth = 3;
          g.stroke();
          g.globalAlpha = 1;
        }
      }
    }

    // 4. Side target bank mission arrows
    const drawBankCue = (list) => {
      if (!list || !list.length) return;
      const visible = game.world.hiddenTargets
        ? list.filter((tg) => !game.world.hiddenTargets[tg.id])
        : list;
      const src = visible.length ? visible : list;
      const mid = src[Math.floor(src.length / 2)];
      const mx = (mid.a[0] + mid.b[0]) * 0.5;
      const my = (mid.a[1] + mid.b[1]) * 0.5;
      const isLeft = mx < XC;
      const cx = isLeft ? mx + 44 : mx - 44;
      const ang = isLeft ? Math.PI : 0;
      drawLitArrow(cx, my, 10, ang, glowSpr, pulseAlt * 0.88, pal.targetLit);
    };
    if (wants('standTargets')) {
      const stList = def.id === 'eighty' ? geo.standTargets.filter((tg) => tg.bank === 'reformClub') : geo.standTargets;
      drawBankCue(stList);
    }
    if (wants('dropTargets')) drawBankCue(geo.dropTargets);

    // 5. Top-lane mission glow cues
    if (wants('lanes')) {
      for (let i = 0; i < geo.lanes.length; i++) {
        if (game.topLanes[i]) continue;
        const lane = geo.lanes[i];
        const lx = (lane.x0 + lane.x1) * 0.5;
        g.globalAlpha = pulse * 0.52;
        g.drawImage(glowSpr, lx - 22, lane.y - 22, 44, 44);
        g.globalAlpha = 1;
      }
    }
  }

  /** Draw the playfield 5-rank mission ladder of inserts that stay lit as you advance. */
  function drawRankLadder(g, game, time) {
    const ms = game.missions;
    if (!ms) return;
    const def = game.tableDef;
    const pal = def.palette;
    const glowSpr =
      def.id === 'lantern' ? lanternGlowSprite : def.id === 'tide' ? tideGlowSprite : warmGlowSprite;
    const isFinale = ms.phase === 'finale';
    const isReady = ms.phase === 'readyStart';
    const pulse = reducedMotion ? 0.72 : 0.45 + 0.45 * Math.sin(time * 5.2);

    // 5 rank inserts arranged in a calm arc below the centre medallion (clear of flippers & scoops)
    const baseY = def.id === 'atlas' ? 696 : 676;
    const spacing = 26;
    for (let i = 0; i < 5; i++) {
      const offset = i - 2;
      const ix = XC + offset * spacing;
      const iy = baseY - Math.abs(offset) * 3;
      const done = isFinale || i < ms.completedRanks;
      const active = !isFinale && !isReady && i === ms.rankIndex;

      if (done || active) {
        g.globalAlpha = done ? (isFinale ? 0.75 * pulse + 0.25 : 0.55) : pulse * 0.45;
        g.drawImage(glowSpr, ix - 16, iy - 16, 32, 32);
        g.globalAlpha = 1;
      }

      // Recessed bezel
      g.beginPath();
      if (def.id === 'lantern') {
        g.ellipse(ix, iy, 6.8, 8.2, 0, 0, Math.PI * 2);
      } else if (def.id === 'tide') {
        g.arc(ix, iy, 7.2, 0, Math.PI * 2);
      } else {
        // 4-point brass star diamond insert for Star Atlas
        g.moveTo(ix, iy - 8.2);
        g.lineTo(ix + 6.8, iy);
        g.lineTo(ix, iy + 8.2);
        g.lineTo(ix - 6.8, iy);
        g.closePath();
      }
      g.fillStyle = done
        ? isFinale
          ? pal.warmGlow
          : pal.accent
        : active
          ? pal.accentSoft
          : 'rgba(8, 14, 24, 0.58)';
      g.fill();
      g.strokeStyle = done || active ? pal.warmGlow : 'rgba(255, 255, 255, 0.24)';
      g.lineWidth = done ? 1.8 : 1.3;
      g.stroke();

      // Inner bright filament pip when completed
      if (done) {
        g.beginPath();
        g.arc(ix, iy, 2.6, 0, Math.PI * 2);
        g.fillStyle = '#fff9e6';
        g.fill();
      }
    }
  }

  /** Draw chunky beveled stand-up & drop targets (>= 12 px wide on phone, light cap + recessed insert). */
  function drawTargets(g, game) {
    const def = game.tableDef;
    const pal = def.palette;
    const geo = game.world.geo;
    const glowSpr = def.id === 'tide' ? tideGlowSprite : def.id === 'lantern' ? lanternGlowSprite : warmGlowSprite;

    const bankState =
      game.tableState.riverLit ||
      game.tableState.coralLit ||
      game.tableState.lensLit ||
      game.tableState.spouterLit ||
      {};

    const drawTargetBlock = (a, b, lit, dropped, flash, isDrop) => {
      const mx = (a[0] + b[0]) * 0.5;
      const my = (a[1] + b[1]) * 0.5;
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // Inward normal pointing toward playfield center XC
      let nx = -dy / (len || 1);
      let ny = dx / (len || 1);
      if (nx * (XC - mx) + ny * (500 - my) < 0) {
        nx = -nx;
        ny = -ny;
      }

      // 1. Recessed lit playfield insert in front of the chunky target
      const ix = mx + nx * 22;
      const iy = my + ny * 22;
      const insertLit = isDrop ? dropped : lit;
      if (insertLit || flash > 0.05) {
        g.globalAlpha = Math.max(insertLit ? 0.62 : 0, flash * 0.85);
        g.drawImage(glowSpr, ix - 20, iy - 20, 40, 40);
        g.globalAlpha = 1;
      }
      g.save();
      g.translate(ix, iy);
      g.rotate(ang);
      roundRectPath(g, -len * 0.30, -5.5, len * 0.60, 11, 5.5);
      g.fillStyle = insertLit || flash > 0.1 ? pal.warmGlow : 'rgba(8, 14, 24, 0.58)';
      g.fill();
      g.strokeStyle = insertLit ? pal.accent : 'rgba(255, 255, 255, 0.28)';
      g.lineWidth = 1.6;
      g.stroke();
      g.restore();

      // 2. Chunky 3D-beveled target pad (18 table units thick => >= 12.8 CSS px on 390px phone!) + light cap
      g.save();
      g.translate(mx, my);
      g.rotate(ang);
      if (dropped) {
        roundRectPath(g, -len * 0.5, -5.5, len, 11, 4);
        g.fillStyle = 'rgba(5, 8, 16, 0.76)';
        g.fill();
        g.strokeStyle = 'rgba(255, 255, 255, 0.18)';
        g.lineWidth = 1.4;
        g.stroke();
      } else {
        // Drop shadow
        roundRectPath(g, -len * 0.5 + 2.5, -9 + 3.5, len, 18, 5.5);
        g.fillStyle = 'rgba(0, 0, 0, 0.36)';
        g.fill();

        // Chunky outer housing bezel (18 u wide -> ~13 px on phone)
        roundRectPath(g, -len * 0.5, -9, len, 18, 5.5);
        g.fillStyle = pal.wood;
        g.fill();
        g.strokeStyle = pal.woodEdge;
        g.lineWidth = 1.6;
        g.stroke();

        // Colored target body
        roundRectPath(g, -len * 0.5 + 2.2, -6.8, len - 4.4, 13.6, 4);
        g.fillStyle = flash > 0.15 ? pal.warmGlow : lit || isDrop ? pal.targetLit : pal.targetOff;
        g.fill();

        // Crisp illuminated light cap on top of target
        roundRectPath(g, -len * 0.38, -4.2, len * 0.76, 5.2, 2.6);
        g.fillStyle =
          flash > 0.1 || lit || isDrop ? '#fff7e0' : 'rgba(255, 248, 232, 0.45)';
        g.fill();
      }
      g.restore();
    };

    if (def.id === 'moby') {
      drawMobySpouterSign(g, geo.standTargets, game.tableState.spouterLit, targetFlash, pal, glowSprites);
    } else if (def.id === 'eighty') {
      drawEightyReformTargets(
        g,
        geo.standTargets,
        game.tableState.reformLit,
        targetFlash,
        pal,
        glowSprites,
        spriteImgPools.eighty || null,
        game.missions,
      );
      drawEightyDetourTargets(g, geo.dropTargets, game.world.dropTargets, targetFlash, pal, glowSprites);
      drawEightyTicketTargets(g, geo.dropTargets, game.world.dropTargets, targetFlash, pal, glowSprites);
    }
    for (const tg of geo.standTargets) {
      if (game.world.hiddenTargets && game.world.hiddenTargets[tg.id]) continue;
      if (def.id === 'alice' && tg.bank === 'whiteRabbit') continue; // drawn as storybook White Rabbit in alice-draw.js
      if (def.id === 'moby' && tg.bank === 'spouterInn') continue; // drawn as Spouter-Inn tavern sign in moby-draw.js
      if (def.id === 'eighty' && (tg.bank === 'reformClub' || tg.bank === 'detectiveFix')) continue; // drawn in eighty-draw.js
      const lit = !!bankState[tg.id];
      const fl = targetFlash[tg.id] || 0;
      drawTargetBlock(tg.a, tg.b, lit, false, fl, false);
    }
    if (def.id !== 'alice' && def.id !== 'eighty') {
      // Alice's 5 Card-Guard drop targets & rose inserts are drawn in alice-draw.js
      for (const dtg of geo.dropTargets) {
        const dropped = !!game.world.dropTargets[dtg.id];
        const fl = targetFlash[dtg.id] || 0;
        drawTargetBlock(dtg.a, dtg.b, !dropped, dropped, fl, true);
      }
    }
  }

  /** Draw one themed bumper body at (cx, cy) with radius rr and flash intensity fl [0..1]. */
  function drawBumperBody(g, defId, pal, baseCol, index, cx, cy, rr, fl, lit = false, customFn = null) {
    if (customFn) {
      customFn(g, pal, baseCol, index, cx, cy, rr, fl, lit);
      return;
    }
    if (defId === 'alice') {
      drawAliceBumperBody(g, pal, baseCol, index, cx, cy, rr, fl);
      return;
    }
    if (defId === 'moby') {
      drawMobyBumperBody(g, pal, baseCol, index, cx, cy, rr, fl, lit);
      return;
    }
    if (defId === 'eighty') {
      drawEightyBumperBody(g, pal, baseCol, index, cx, cy, rr, fl);
      return;
    }
    if (defId === 'lantern') {
      // PAPER LANTERN DOME: warm brass rim, ribbed scalloped lantern dome, glowing amber core, wood finial cap
      g.beginPath();
      g.arc(cx, cy, rr, 0, Math.PI * 2);
      g.fillStyle = pal.wood;
      g.fill();
      g.strokeStyle = pal.wallHighlight;
      g.lineWidth = 2.2;
      g.stroke();

      g.beginPath();
      g.arc(cx, cy, rr - 2.8, 0, Math.PI * 2);
      g.fillStyle = fl > 0.25 ? pal.warmGlow : baseCol;
      g.fill();

      g.strokeStyle = 'rgba(77, 42, 24, 0.36)';
      g.lineWidth = 1.2;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * 5, cy + Math.sin(a) * 5);
        g.lineTo(cx + Math.cos(a) * (rr - 3), cy + Math.sin(a) * (rr - 3));
        g.stroke();
      }

      g.beginPath();
      g.arc(cx, cy, rr * 0.48, 0, Math.PI * 2);
      g.fillStyle = fl > 0.15 ? '#fff6dc' : 'rgba(255, 226, 162, 0.72)';
      g.fill();

      g.beginPath();
      g.arc(cx, cy, rr * 0.22, 0, Math.PI * 2);
      g.fillStyle = pal.wood;
      g.fill();
      g.strokeStyle = pal.warmGlow;
      g.lineWidth = 1.2;
      g.stroke();
    } else if (defId === 'tide') {
      // SOFT CORAL / ANEMONE RING: scalloped organic petal halo, soft cushion ring, pearlescent center
      const petals = 10;
      g.beginPath();
      for (let k = 0; k <= petals * 2; k++) {
        const a = (k / (petals * 2)) * Math.PI * 2;
        const radP = k % 2 === 0 ? rr + 1.2 : rr - 2.6;
        const px = cx + Math.cos(a) * radP;
        const py = cy + Math.sin(a) * radP;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fillStyle = fl > 0.25 ? pal.warmGlow : baseCol;
      g.fill();
      g.strokeStyle = pal.wallHighlight;
      g.lineWidth = 1.8;
      g.stroke();

      g.beginPath();
      g.arc(cx, cy, rr * 0.68, 0, Math.PI * 2);
      g.fillStyle = index % 2 === 0 ? 'rgba(247, 198, 190, 0.55)' : 'rgba(158, 224, 204, 0.52)';
      g.fill();
      g.strokeStyle = 'rgba(255, 255, 255, 0.58)';
      g.lineWidth = 1.6;
      g.stroke();

      g.beginPath();
      g.arc(cx, cy, rr * 0.34, 0, Math.PI * 2);
      g.fillStyle = fl > 0.15 ? '#ffffff' : pal.flipper;
      g.fill();
      g.beginPath();
      g.arc(cx - rr * 0.08, cy - rr * 0.08, rr * 0.14, 0, Math.PI * 2);
      g.fillStyle = 'rgba(255, 255, 255, 0.85)';
      g.fill();
    } else {
      // BRASS ASTROLABE CAP: antique brass ring with degree ticks, indigo enamel inlay, 4-point brass star
      g.beginPath();
      g.arc(cx, cy, rr, 0, Math.PI * 2);
      g.fillStyle = fl > 0.25 ? pal.warmGlow : pal.accent;
      g.fill();
      g.strokeStyle = pal.wallHighlight;
      g.lineWidth = 2;
      g.stroke();

      g.beginPath();
      g.arc(cx, cy, rr * 0.72, 0, Math.PI * 2);
      g.fillStyle = fl > 0.25 ? '#485a98' : '#1b244c';
      g.fill();
      g.strokeStyle = pal.accent;
      g.lineWidth = 1.6;
      g.stroke();

      g.strokeStyle = pal.wallHighlight;
      g.lineWidth = 1.2;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * (rr * 0.72), cy + Math.sin(a) * (rr * 0.72));
        g.lineTo(cx + Math.cos(a) * (rr - 1.5), cy + Math.sin(a) * (rr - 1.5));
        g.stroke();
      }

      const sr = rr * 0.52;
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 - Math.PI * 0.5;
        const rStar = k % 2 === 0 ? sr : sr * 0.34;
        const px = cx + Math.cos(a) * rStar;
        const py = cy + Math.sin(a) * rStar;
        if (k === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fillStyle = fl > 0.2 ? '#ffffff' : pal.warmGlow;
      g.fill();
    }
  }

  /** Pre-render idle bumper sprites once per board (avoids per-frame static bumper vector work). */
  function ensureBumperSprites(game, boardKey = game.tableDef.id, customFn = null) {
    const def = game.tableDef;
    if (bumperSpriteTable === boardKey) return;
    bumperSpriteTable = boardKey;
    bumperSprites = [];
    const pal = def.palette;
    const bumperCols = [pal.bumperA, pal.bumperB, pal.bumperC];
    const scale = Math.max(2, dpr);
    for (const o of game.world.geo.circles) {
      if (o.kind !== 'bumper') continue;
      const pad = 6;
      const half = o.r + pad;
      const size = Math.ceil(half * 2 * scale);
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const bg = c.getContext('2d');
      bg.scale(scale, scale);
      drawBumperBody(bg, def.id, pal, bumperCols[o.index % bumperCols.length], o.index, half, half, o.r, 0, false, customFn);
      bumperSprites[o.index] = { canvas: c, half };
    }
  }

  /** Draw table-themed pop bumpers using cached idle sprites (vector redraw only during active hit flash). */
  function drawThemedBumpers(g, game, boardKey = game.tableDef.id, customFn = null) {
    ensureBumperSprites(game, boardKey, customFn);
    const def = game.tableDef;
    const pal = def.palette;
    const geo = game.world.geo;
    const isMini = !!geo.isMiniBoard;
    const bumperCols = [pal.bumperA, pal.bumperB, pal.bumperC];
    const glowSpr =
      def.id === 'lantern' ? lanternGlowSprite : def.id === 'tide' ? tideGlowSprite : warmGlowSprite;

    for (const o of geo.circles) {
      if (o.kind !== 'bumper') continue;
      const fl = bumperFlash[o.index] || 0;
      const isCorposantLit =
        !isMini && def.id === 'moby' && game.tableState.corposantsLit && game.tableState.corposantsLit[o.index];
      const spr = bumperSprites[o.index];
      if (fl <= 0.02 && !isCorposantLit && spr) {
        g.drawImage(spr.canvas, o.x - spr.half, o.y - spr.half, spr.half * 2, spr.half * 2);
        continue;
      }
      const rr = o.r + fl * 3.2;
      if (isCorposantLit) {
        // Calm steady pale-blue St Elmo's Fire glow (no flashing)
        const calmHaloR = rr + 16;
        g.globalAlpha = 0.68;
        g.drawImage(corposantGlowSprite, o.x - calmHaloR, o.y - calmHaloR, calmHaloR * 2, calmHaloR * 2);
        g.globalAlpha = 1;
      }
      if (fl > 0.02) {
        const haloR = rr + 18 * fl + 8;
        g.globalAlpha = fl * (reducedMotion ? 0.38 : 0.72);
        g.drawImage(
          !isMini && def.id === 'moby' ? corposantGlowSprite : glowSpr,
          o.x - haloR,
          o.y - haloR,
          haloR * 2,
          haloR * 2,
        );
        g.globalAlpha = 1;
      }
      drawBumperBody(g, def.id, pal, bumperCols[o.index % bumperCols.length], o.index, o.x, o.y, rr, fl, isCorposantLit, customFn);
    }
  }

  /** Calm warm ambient light show while Finale celebration mode runs (no flashing; softer under reduced motion). */
  function drawFinaleLightShow(g, game, time) {
    if (!game.missions || game.missions.phase !== 'finale') return;
    const def = game.tableDef;
    const glowSpr =
      def.id === 'tide' ? tideGlowSprite : def.id === 'lantern' ? lanternGlowSprite : warmGlowSprite;
    const breathe = reducedMotion ? 0.22 : 0.18 + 0.12 * Math.sin(time * 2.0);
    const breatheAlt = reducedMotion ? 0.18 : 0.16 + 0.11 * Math.sin(time * 2.0 + 1.8);

    // Warm glowing pools around upper arch & flanks (calm, slow breathing — never strobing)
    g.globalAlpha = breathe;
    g.drawImage(glowSpr, XC - 165, 56, 330, 220);
    g.globalAlpha = breatheAlt;
    g.drawImage(warmGlowSprite, 28, 320, 150, 240);
    g.drawImage(warmGlowSprite, LANE_X - 178, 320, 150, 240);
    g.globalAlpha = 1;
  }

  function drawRaisedRampsLitOverlay(g, game, time) {
    const def = game.tableDef;
    const pal = def.palette;
    const ts = game.tableState;
    const goals = game.missions ? getActiveGoalShots(game.missions) : [];
    const glowSpr =
      def.id === 'tide' ? tideGlowSprite : def.id === 'lantern' ? lanternGlowSprite : warmGlowSprite;
    const pulse = reducedMotion ? 0.68 : 0.52 + 0.36 * Math.sin(time * 5.2);

    for (const ramp of game.world.geo.ramps) {
      const rampLit =
        goals.includes(ramp.id) ||
        (def.id === 'lantern' && ts.multiball) ||
        (def.id === 'tide' && ts.highTide) ||
        (def.id === 'atlas' && ts.telescopeJackpotTimer > 0) ||
        (def.id === 'alice' && ts.rabbitMultiball) ||
        (def.id === 'moby' && (ts.whaleMultiball || ts.chaseComboStep === 1 || ts.goOnDeckLit)) ||
        (def.id === 'eighty' && ts.fullSteamMultiball);
      if (!rampLit) continue;
      const p0 = ramp.pts[0];
      g.globalAlpha = pulse * 0.72;
      g.drawImage(glowSpr, p0[0] - 36, p0[1] - 36, 72, 72);
      g.beginPath();
      g.arc(p0[0], p0[1], ramp.halfWidth + 4, Math.PI, Math.PI * 2);
      g.strokeStyle = pal.warmGlow;
      g.globalAlpha = pulse;
      g.lineWidth = 3.5;
      g.stroke();
      g.globalAlpha = 1;
    }
  }

  function drawSteelBall(g, b, elevated, daylight = false) {
    const br = b.r || R;
    const radScale = br / R;
    const scale = radScale * (elevated ? 1.07 : 1);
    const rad = br * (elevated ? 1.07 : 1);
    const shadowOff = elevated ? 10 : daylight ? 4.2 : 3.5;

    // Grounded contact shadow (stronger on daylight field for crisp contrast)
    g.beginPath();
    g.arc(b.x + shadowOff * 0.7, b.y + shadowOff, rad * (daylight ? 1.02 : 0.96), 0, Math.PI * 2);
    g.fillStyle = elevated
      ? 'rgba(0, 0, 0, 0.32)'
      : daylight
        ? 'rgba(16, 22, 16, 0.48)'
        : 'rgba(0, 0, 0, 0.38)';
    g.fill();

    // Blit pre-rendered metallic sphere sprite scaled to ball.r (zero per-frame gradient allocations)
    const spr = daylight ? daylightBallSprite : ballSprite;
    const half = spr.halfDraw * scale;
    g.drawImage(spr.canvas, b.x - half, b.y - half, half * 2, half * 2);

    // Subtle rolling reflection band driven by integrated ball spin (overhead highlight stays fixed!)
    const sx = Math.sin(b.spinX * 0.55) * rad * 0.34;
    const sy = Math.sin(b.spinY * 0.55) * rad * 0.34;
    g.beginPath();
    g.arc(b.x + sx, b.y + sy, rad * 0.38, 0, Math.PI * 2);
    g.fillStyle = 'rgba(255, 255, 255, 0.22)';
    g.fill();

    // Small crisp "×2" scoring badge on a grown ball (r >= 15.5)
    if (br >= 15.5) {
      const bx = b.x + rad * 0.72;
      const by = b.y - rad * 0.72;
      g.save();
      roundRectPath(g, bx - 10.5, by - 6.5, 21, 13, 6.5);
      g.fillStyle = '#c43b42';
      g.fill();
      g.strokeStyle = '#242923';
      g.lineWidth = 1.2;
      g.stroke();
      g.fillStyle = '#fff9ea';
      g.font = '700 9px system-ui, -apple-system, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('×2', bx, by + 0.5);
      g.restore();
    }
  }

  function drawFlipperSegment(g, L, pal) {
    const dx = L.q.x - L.p.x;
    const dy = L.q.y - L.p.y;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);

    g.save();
    g.translate(L.p.x, L.p.y);
    g.rotate(ang);

    // Subtle drop shadow
    g.fillStyle = 'rgba(0, 0, 0, 0.30)';
    g.beginPath();
    g.arc(2.5, 5, L.r0, Math.PI * 0.5, Math.PI * 1.5);
    g.arc(len + 2.5, 5, L.r1, -Math.PI * 0.5, Math.PI * 0.5);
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

    // Crisp centerline bevel ridge
    g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(8, -1);
    g.lineTo(len - 4, -0.5);
    g.stroke();

    // Pivot cap
    g.beginPath();
    g.arc(0, 0, 4.5, 0, Math.PI * 2);
    g.fillStyle = pal.woodEdge;
    g.fill();

    g.restore();
  }

  function drawFlipper(g, side, angle, pal, flipperSpec = null) {
    drawFlipperSegment(g, flipperLine(side, angle, flipperSpec), pal);
  }

  function drawTableMechanics(g, game, dt, lang = 'en') {
    const def = game.tableDef;
    const pal = def.palette;
    const ts = game.tableState;
    const time = game.world.time;

    if (def.id === 'alice') {
      const tableSprites = ensureTableSprites('alice');
      drawAliceDynamic(g, game, dt, time, reducedMotion, glowSprites, targetFlash, tableSprites, spriteVis, lang, t);
      return;
    }
    if (def.id === 'moby') {
      const tableSprites = ensureTableSprites('moby');
      drawMobyDynamic(g, game, dt, time, reducedMotion, glowSprites, targetFlash, tableSprites, spriteVis, lang, t);
      return;
    }
    if (def.id === 'eighty') {
      const tableSprites = ensureTableSprites('eighty');
      drawEightyDynamic(g, game, dt, time, reducedMotion, glowSprites, targetFlash, tableSprites, spriteVis, lang, t);
      return;
    }

    if (def.id === 'lantern') {
      const tableSprites = ensureTableSprites('lantern');
      drawLanternDynamic(g, game, dt, time, reducedMotion, glowSprites, targetFlash, tableSprites, spriteVis, lang, t);
    } else if (def.id === 'tide') {
      // Visible gentle Current flow field clipped strictly to the playfield arch path (never leaks into bezel!)
      const dir = ts.currentDir;
      const cz = def.currentZone;

      g.save();
      playfieldClipPath(g);
      g.clip();

      // Visible flowing water current ribbons right below the top lanes (y 210..298)
      g.strokeStyle = pal.wallHighlight;
      g.lineWidth = 2.1;
      const phase = reducedMotion ? 0 : time * 56 * dir;
      for (let row = 0; row < 3; row++) {
        const ry = 216 + row * 34;
        g.globalAlpha = 0.36 - row * 0.06;
        g.beginPath();
        for (let seg = 0; seg <= 16; seg++) {
          const sx = 144 + (seg / 16) * 222;
          const sy = ry + Math.sin((sx - phase) * 0.055 + row * 1.4) * 5.5;
          if (seg === 0) g.moveTo(sx, sy);
          else g.lineTo(sx, sy);
        }
        g.stroke();
      }

      // Small reef fish swimming with the current (3 alpha buckets; pre-rendered sprites, mirrored with the
      // current's direction; a clear fish silhouette with a forked tail and an eye, round 11)
      const dirIdx = dir > 0 ? 0 : 1;
      for (let b = 0; b < currentParticles.length; b++) {
        const list = currentParticles[b];
        g.globalAlpha = PARTICLE_BUCKET_ALPHAS[b];
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (!reducedMotion) {
            p.x += dir * p.speed * dt;
            if (p.x > LANE_X - 20) p.x = 40;
            if (p.x < 40) p.x = LANE_X - 20;
          }
          // Round 11: keep the fish clear of Okto's clam and its knock pips
          if (Math.abs(p.x - OKTO_CLAM.x) < 42 && p.y > OKTO_CLAM.y - 36 && p.y < OKTO_CLAM.y + 62) continue;
          const spr = fishSprites[p.kind][dirIdx];
          const fw = p.r * 6.4;
          const fh = fw * (FISH_SPRITE_H / FISH_SPRITE_W);
          g.drawImage(spr, p.x - fw * 0.5, p.y - fh * 0.5, fw, fh);
        }
      }
      g.globalAlpha = 1;

      // Clear current direction chevrons right below the top lanes
      const cPulse = reducedMotion ? 0.72 : 0.56 + 0.32 * Math.sin(time * 3.8);
      g.globalAlpha = cPulse;
      g.fillStyle = pal.wallHighlight;
      drawChevron(g, XC - 32, cz.yMin + 42, 10, dir > 0 ? 0 : Math.PI);
      drawChevron(g, XC, cz.yMin + 42, 10, dir > 0 ? 0 : Math.PI);
      drawChevron(g, XC + 32, cz.yMin + 42, 10, dir > 0 ? 0 : Math.PI);
      g.globalAlpha = 1;
      g.restore();

      // Tide meter (3 pearl droplets harmoniously nestled at base of centre shell medallion)
      for (let i = 0; i < 3; i++) {
        const mx = XC - 26 + i * 26;
        const my = 626;
        const lit = ts.highTide || i < ts.tideLevel;
        if (lit) {
          g.globalAlpha = 0.45;
          g.drawImage(ts.highTide ? tideGlowSprite : seaGlowSprite, mx - 18, my - 18, 36, 36);
          g.globalAlpha = 1;
        }
        g.beginPath();
        g.arc(mx, my, 7.5, 0, Math.PI * 2);
        g.fillStyle = lit ? (ts.highTide ? pal.warmGlow : pal.accent) : 'rgba(255, 255, 255, 0.14)';
        g.fill();
        g.strokeStyle = pal.wallHighlight;
        g.lineWidth = 1.5;
        g.stroke();
      }

      // Round 11: Tamar, Pim, Okto's clam (top side) and the "Enter the grotto" cue
      ensureCharImage('tide', 'pim');
      ensureCharImage('tide', 'okto');
      drawTideDynamic(g, game, dt, time, reducedMotion, glowSprites, targetFlash, ensureTableSprites('tide'), spriteVis, lang, t, charImgPools.tide || null);
    } else if (def.id === 'atlas') {
      // Story layer under the chart: comet, orrery planet, dome shutter, Nox and Elin
      drawAtlasDynamic(g, game, dt, time, reducedMotion, glowSprites, ensureTableSprites('atlas'), lang, t);

      // Live 5-line Constellation chart glowing right inside the centre astrolabe medallion!
      const chart = CONSTELLATIONS[ts.constellationIndex % CONSTELLATIONS.length];
      g.strokeStyle = 'rgba(155, 183, 224, 0.24)';
      g.lineWidth = 1.5;
      for (const [a, b] of chart.edges) {
        const pa = chart.stars[a];
        const pb = chart.stars[b];
        g.beginPath();
        g.moveTo(pa[0], pa[1]);
        g.lineTo(pb[0], pb[1]);
        g.stroke();
      }
      g.strokeStyle = pal.warmGlow;
      g.lineWidth = 2.8;
      for (let i = 0; i < ts.constellationLines && i < chart.edges.length; i++) {
        const [a, b] = chart.edges[i];
        const pa = chart.stars[a];
        const pb = chart.stars[b];
        g.beginPath();
        g.moveTo(pa[0], pa[1]);
        g.lineTo(pb[0], pb[1]);
        g.stroke();
      }
      for (let i = 0; i < chart.stars.length; i++) {
        const p = chart.stars[i];
        const lit = i <= ts.constellationLines && ts.constellationLines > 0;
        if (lit) {
          g.globalAlpha = 0.55;
          g.drawImage(warmGlowSprite, p[0] - 14, p[1] - 14, 28, 28);
          g.globalAlpha = 1;
        }
        g.beginPath();
        g.arc(p[0], p[1], lit ? 4.8 : 3.0, 0, Math.PI * 2);
        g.fillStyle = lit ? pal.warmGlow : 'rgba(239, 229, 204, 0.48)';
        g.fill();
      }

      // Mechanical brass spinner mounted INSIDE the long left orbit lane
      const sp = game.world.geo.spinners[0];
      if (sp) {
        const midX = (sp.x0 + sp.x1) * 0.5;
        const halfW = (sp.x1 - sp.x0) * 0.44;
        const tilt = Math.cos(ts.spinnerAngle);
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
      }

      // Sweeping Telescope aiming arrow when ball is held in scoop!
      if (ts.telescopeActive) {
        const sc = game.world.geo.scoops[0];
        const ang = ts.telescopeAngle;
        const len = 136;
        const ex = sc.x + Math.cos(ang) * len;
        const ey = sc.y + Math.sin(ang) * len;

        // Subtle brass aim arc
        g.beginPath();
        g.arc(sc.x, sc.y, 74, sc.aimMin, sc.aimMax);
        g.strokeStyle = 'rgba(212, 175, 99, 0.42)';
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
    const mb = game.miniBoard;
    const isMiniActive = !!(mb && (mb.phase === 'active' || mb.phase === 'exiting'));
    const miniKey = isMiniActive ? mb.id : null;
    const boardCacheKey = isMiniActive ? `${game.tableId}:mini:${mb.id}` : game.tableId;
    const miniRend = isMiniActive ? MINI_BOARD_RENDERERS[`${game.tableId}:${mb.id}`] || null : null;

    if (cachedTableId !== boardCacheKey || cachedW !== cw || cachedH !== ch) {
      drawStaticPlayfield(game, boardCacheKey);
    }

    // Decay transient visual flashes
    for (let i = 0; i < bumperFlash.length; i++) {
      if (bumperFlash[i] > 0) bumperFlash[i] = Math.max(0, bumperFlash[i] - dt * 5.2);
    }
    if (slingFlash.left > 0) slingFlash.left = Math.max(0, slingFlash.left - dt * 6);
    if (slingFlash.right > 0) slingFlash.right = Math.max(0, slingFlash.right - dt * 6);
    for (const k in targetFlash) {
      targetFlash[k] = Math.max(0, targetFlash[k] - dt * 5);
      if (targetFlash[k] === 0) delete targetFlash[k];
    }
    if (shakeTimer > 0) shakeTimer = Math.max(0, shakeTimer - dt);

    const def = game.tableDef;
    const pal = def.palette;
    const geo = game.world.geo;
    const time = game.world.time;

    let sx = 0;
    let sy = 0;
    if (shakeTimer > 0 && !reducedMotion) {
      const mag = (shakeTimer / 0.16) * 4;
      sx = Math.sin(shakeTimer * 70) * mag * (shakeDir || 1);
      sy = Math.cos(shakeTimer * 55) * mag * 0.5;
    }
    const sxPx = Math.round(sx * dpr);
    const syPx = Math.round(sy * dpr);

    // 1. Blit pre-rendered static layer with matching nudge shake offset.
    //    For stage-background tables and mini-boards, use the shared offscreen stageBgCanvas cache during
    //    steady frames (1 drawImage blit, zero full-image redraw!) and composite live ONLY during cross-fade/scale ease.
    const stageCfg = STAGE_TABLE_CONFIG[def.id] || null;
    const useStageBgPath = !!(stageCfg || isMiniActive);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (sxPx !== 0 || syPx !== 0 || useStageBgPath) {
      ctx.fillStyle = pal.bgBot;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    if (useStageBgPath) {
      const targetStage = isMiniActive ? -1 : stageCfg.getStage(game);
      const targetScale = isMiniActive ? 1.0 : stageCfg.getTargetScale(game);
      if (!stageBgState.initialized || stageBgState.tableId !== def.id) {
        stageBgState.tableId = def.id;
        stageBgState.miniKey = miniKey;
        stageBgState.fromStage = Math.max(0, targetStage);
        stageBgState.toStage = targetStage;
        stageBgState.fromImgRef = null;
        stageBgState.lastToImgRef = null;
        stageBgState.fade = 1;
        stageBgState.fadeDur = 0.85;
        stageBgState.scaleFrom = targetScale;
        stageBgState.scaleTo = targetScale;
        stageBgState.scaleT = 1;
        stageBgState.scale = targetScale;
        stageBgState.initialized = true;
        stageBgCache.dirty = true;
      } else {
        const miniChanged = stageBgState.miniKey !== miniKey;
        if (miniChanged) {
          stageBgState.miniKey = miniKey;
          stageBgState.fromImgRef = stageBgState.lastToImgRef;
          stageBgState.fromStage = Math.max(0, stageBgState.toStage);
          stageBgState.toStage = targetStage;
          stageBgState.fadeDur = 0.35;
          stageBgState.fade = reducedMotion ? 1 : 0;
          stageBgCache.dirty = true;
        } else if (!isMiniActive && targetStage !== stageBgState.toStage) {
          stageBgState.fromImgRef = null;
          stageBgState.fromStage = Math.max(0, stageBgState.toStage);
          stageBgState.toStage = targetStage;
          stageBgState.fadeDur = 0.85;
          stageBgState.fade = reducedMotion ? 1 : 0;
          stageBgCache.dirty = true;
        } else if (stageBgState.fade < 1) {
          const dur = stageBgState.fadeDur || 0.85;
          stageBgState.fade = reducedMotion ? 1 : Math.min(1, stageBgState.fade + dt / dur);
          if (stageBgState.fade >= 1) stageBgCache.dirty = true;
        }
        if (Math.abs(targetScale - stageBgState.scaleTo) > 1e-4) {
          stageBgState.scaleFrom = stageBgState.scale;
          stageBgState.scaleTo = targetScale;
          stageBgState.scaleT = reducedMotion ? 1 : 0;
          if (reducedMotion) stageBgState.scale = targetScale;
          stageBgCache.dirty = true;
        } else if (stageBgState.scaleT < 1) {
          const dur = (stageCfg && stageCfg.scaleDuration) || 0.4;
          stageBgState.scaleT = reducedMotion ? 1 : Math.min(1, stageBgState.scaleT + dt / dur);
          const u = stageBgState.scaleT;
          const eased = u * u * (3 - 2 * u);
          stageBgState.scale = stageBgState.scaleFrom + (stageBgState.scaleTo - stageBgState.scaleFrom) * eased;
          if (stageBgState.scaleT >= 1) {
            stageBgState.scale = stageBgState.scaleTo;
            stageBgCache.dirty = true;
          }
        }
      }

      const fallbackRec = loadFieldImage(def);
      let fromImg = null;
      let toImg = null;
      if (isMiniActive) {
        const miniRec = ensureMiniBgImage(def.id, mb.id, mb.def && mb.def.bg);
        toImg = miniRec.ready ? miniRec.img : (fallbackRec.ready ? fallbackRec.img : null);
        fromImg = stageBgState.fromImgRef || toImg;
      } else {
        const nextStage = (stageBgState.toStage + 1) % stageCfg.urls.length;
        stageKeepSet.clear();
        stageKeepSet.add(stageBgState.toStage);
        if (stageBgState.fade < 1) stageKeepSet.add(stageBgState.fromStage);
        else stageKeepSet.add(nextStage);

        const fromRec = ensureStageImage(def.id, stageBgState.fromStage, stageKeepSet);
        const toRec = ensureStageImage(def.id, stageBgState.toStage, stageKeepSet);
        // Lazily warm ONLY the next stage once the current stage is ready (capped at STAGE_IMG_MAX_DECODED)
        if (toRec.ready && stageBgState.fade >= 1) {
          ensureStageImage(def.id, nextStage, stageKeepSet);
        }
        fromImg = stageBgState.fromImgRef || (fromRec.ready ? fromRec.img : (fallbackRec.ready ? fallbackRec.img : null));
        toImg = toRec.ready ? toRec.img : (fallbackRec.ready ? fallbackRec.img : null);
      }
      stageBgState.lastToImgRef = toImg;

      const backdropFn =
        (isMiniActive && miniRend && miniRend.drawBackdrop) ||
        (stageCfg && stageCfg.drawBackdrop) ||
        drawEightyStageBackdrop;

      const isAnimating = stageBgState.fade < 1 || stageBgState.scaleT < 1;
      if (isAnimating) {
        stageBgLiveCount++;
        stageBgCache.dirty = true;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.save();
        ctx.translate(fit.x + sx, fit.y + sy);
        ctx.scale(fit.s, fit.s);
        playfieldClipPath(ctx, geo);
        ctx.clip();
        backdropFn(ctx, def, fromImg, toImg, stageBgState.fade, stageBgState.scale);
        ctx.restore();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      } else {
        const needsBake =
          stageBgCache.dirty ||
          stageBgCache.tableId !== def.id ||
          stageBgCache.boardKey !== boardCacheKey ||
          stageBgCache.cw !== cw ||
          stageBgCache.ch !== ch ||
          stageBgCache.dpr !== dpr ||
          stageBgCache.stage !== stageBgState.toStage ||
          Math.abs(stageBgCache.scale - stageBgState.scale) > 1e-4 ||
          stageBgCache.imgRef !== toImg;
        if (needsBake) {
          stageBgBakeCount++;
          if (stageBgCanvas.width !== canvas.width || stageBgCanvas.height !== canvas.height) {
            stageBgCanvas.width = canvas.width;
            stageBgCanvas.height = canvas.height;
            configureSmoothing(stageBgCtx);
          }
          stageBgCtx.setTransform(1, 0, 0, 1, 0, 0);
          stageBgCtx.clearRect(0, 0, stageBgCanvas.width, stageBgCanvas.height);
          stageBgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          stageBgCtx.save();
          stageBgCtx.translate(fit.x, fit.y);
          stageBgCtx.scale(fit.s, fit.s);
          playfieldClipPath(stageBgCtx, geo);
          stageBgCtx.clip();
          backdropFn(stageBgCtx, def, null, toImg, 1, stageBgState.scale);
          stageBgCtx.restore();
          stageBgCache.tableId = def.id;
          stageBgCache.boardKey = boardCacheKey;
          stageBgCache.cw = cw;
          stageBgCache.ch = ch;
          stageBgCache.dpr = dpr;
          stageBgCache.stage = stageBgState.toStage;
          stageBgCache.scale = stageBgState.scale;
          stageBgCache.imgRef = toImg;
          stageBgCache.dirty = false;
        }
        stageBgBlitCount++;
        ctx.drawImage(stageBgCanvas, sxPx, syPx);
      }
    }
    ctx.drawImage(staticCanvas, sxPx, syPx);

    // 2. Transform into table space & clip ALL dynamic effects strictly inside the cabinet frame
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.save();
    ctx.translate(fit.x + sx, fit.y + sy);
    ctx.scale(fit.s, fit.s);
    roundRectPath(ctx, CAB_X0 + 4, CAB_Y0 + 4, CAB_X1 - CAB_X0 - 8, CAB_Y1 - CAB_Y0 - 8, 22);
    ctx.clip();

    if (stageCfg && stageCfg.spriteUrls) {
      if (spriteVis.tableId !== def.id) {
        resetSpriteVis();
        spriteVis.tableId = def.id;
      }
      ensureTableSprites(def.id);
    }

    if (isMiniActive) {
      // --- MINI-BOARD DYNAMIC LAYER (whole playfield belongs to the mini-board!) ---
      if (stageCfg && stageCfg.charUrls) {
        for (const ck in stageCfg.charUrls) ensureCharImage(def.id, ck);
      }
      if (miniRend && typeof miniRend.drawDynamic === 'function') {
        miniRend.drawDynamic(
          ctx,
          game,
          mb,
          dt,
          time,
          reducedMotion,
          glowSprites,
          targetFlash,
          spriteImgPools[def.id] || null,
          spriteVis,
          charImgPools[def.id] || null,
        );
      }
      // Mini-board slingshots (if declared)
      if (geo.slings && geo.slings.length) {
        ctx.lineCap = 'round';
        for (const sl of geo.slings) {
          const f = slingFlash[sl.side] || 0;
          ctx.beginPath();
          ctx.moveTo(sl.a[0], sl.a[1]);
          ctx.lineTo(sl.c[0], sl.c[1]);
          ctx.strokeStyle = f > 0.05 ? pal.warmGlow : pal.flipperRubber;
          ctx.lineWidth = 8 + f * 3;
          ctx.stroke();
        }
      }
      // Mini-board pop bumpers
      drawThemedBumpers(ctx, game, boardCacheKey, miniRend && miniRend.drawBumperBody ? miniRend.drawBumperBody : null);
    } else {
      // --- MAIN-BOARD DYNAMIC LAYER ---
      // 3. Calm warm Finale ambient light show (when Finale celebration mode is running)
      drawFinaleLightShow(ctx, game, time);

      // 4. Top rollover lane lights + moving Skill Shot highlight
      for (let i = 0; i < geo.lanes.length; i++) {
        const lane = geo.lanes[i];
        const lx = (lane.x0 + lane.x1) * 0.5;
        const ly = lane.y;
        const lit = game.topLanes[i];
        const isSkill = game.skillActive && game.skillLane === i;

        if (isSkill) {
          const pulse = reducedMotion ? 0.65 : 0.45 + 0.4 * Math.sin(time * 7);
          ctx.globalAlpha = pulse * 0.62;
          ctx.drawImage(warmGlowSprite, lx - 24, ly - 24, 48, 48);
          ctx.globalAlpha = 1;
        }

        ctx.beginPath();
        ctx.arc(lx, ly, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = lit || isSkill ? pal.warmGlow : 'rgba(8, 14, 24, 0.48)';
        ctx.fill();
        ctx.strokeStyle = lit || isSkill ? pal.accent : 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // 4. Pulsing lit shot-goal arrows & inserts + persistent 5-rank playfield ladder
      drawGoalInserts(ctx, game, time);
      if (def.id === 'eighty') {
        drawEightyLegCue(ctx, game, time, reducedMotion, glowSprites, spriteImgPools.eighty || null);
      }
      drawRankLadder(ctx, game, time);

      // 5. Table-specific dynamic mechanics (lanterns, current particles, constellation, spinner, telescope)
      drawTableMechanics(ctx, game, dt, lang);

      // 6. Styled Scoops / Saucers
      for (const sc of geo.scoops) {
        if (def.id === 'lantern' && !game.tableState.multiball) {
          const urgent = game.tableState.lockBoosted || game.tableState.lanternsLit >= 2;
        const pulse = reducedMotion ? 0.65 : 0.42 + 0.36 * Math.sin(time * (urgent ? 6 : 3.5));
        ctx.globalAlpha = pulse * (urgent ? 0.95 : 0.55);
        ctx.drawImage(lanternGlowSprite, sc.x - 36, sc.y - 36, 72, 72);
        ctx.globalAlpha = 1;
      }
      // Outer recessed socket (distinct Hatter's teacup/hat vs Rabbit Hole earthy burrow on Alice!)
      if (def.id === 'alice' && sc.id === 'hatterScoop') {
        // Ornate cream porcelain saucer + curved teacup handle on right
        ctx.beginPath();
        ctx.arc(sc.x + sc.r + 2, sc.y, 7.5, -Math.PI * 0.52, Math.PI * 0.52);
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 4.2;
        ctx.stroke();
        ctx.strokeStyle = pal.cream;
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sc.x, sc.y, sc.r + 4.5, 0, Math.PI * 2);
        ctx.fillStyle = pal.cream;
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(38, 28, 18, 0.88)';
        ctx.fill();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 2.8;
        ctx.stroke();

        // Victorian Hatter top-hat silhouette inside the golden teacup rim (no text!)
        ctx.save();
        ctx.translate(sc.x, sc.y + 1);
        ctx.fillStyle = '#d8b464';
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1.1;
        // Hat crown (slightly flared Victorian silhouette)
        ctx.beginPath();
        ctx.moveTo(-8.5, -10);
        ctx.lineTo(8.5, -10);
        ctx.lineTo(6.5, 4);
        ctx.lineTo(-6.5, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Crimson hatband
        ctx.fillStyle = pal.roseRed;
        ctx.fillRect(-6.8, 0.2, 13.6, 3.6);
        // Curved hat brim
        ctx.beginPath();
        ctx.ellipse(0, 5, 12.5, 3.2, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#e8cf8a';
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else if (def.id === 'alice' && sc.id === 'rabbitHole') {
        // Earthy hedge-rimmed rabbit burrow opening
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, sc.r + 4, 0, Math.PI * 2);
        ctx.fillStyle = '#3a5437';
        ctx.fill();
        ctx.strokeStyle = pal.ink;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(18, 14, 10, 0.90)';
        ctx.fill();
        ctx.strokeStyle = '#6f5538';
        ctx.lineWidth = 3.0;
        ctx.stroke();
        // Concentric dark burrow depth ring
        ctx.beginPath();
        ctx.arc(sc.x - 1, sc.y + 1, sc.r * 0.56, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(4, 6, 8, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(138, 112, 74, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else if (def.id === 'moby' && sc.id === 'whaleboats') {
        drawMobySaucer(ctx, sc, game.tableState, time, reducedMotion, pal, glowSprites, spriteImgPools.moby || null);
      } else if (def.id === 'eighty' && sc.id === 'kiouniScoop') {
        drawEightySaucer(ctx, sc, game.tableState, time, reducedMotion, pal, glowSprites, spriteImgPools.eighty || null);
      } else {
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, sc.r + 3, 0, Math.PI * 2);
        ctx.fillStyle = pal.wood;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(sc.x, sc.y, sc.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(4, 7, 16, 0.84)';
        ctx.fill();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 3.2;
        ctx.stroke();

        // Inner thematic scoop motif (warm amber eye for Lantern, brass crosshair eyepiece for Atlas)
        if (def.id === 'atlas') {
          ctx.strokeStyle = 'rgba(212, 175, 99, 0.45)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, sc.r * 0.56, 0, Math.PI * 2);
          ctx.moveTo(sc.x - sc.r * 0.72, sc.y);
          ctx.lineTo(sc.x + sc.r * 0.72, sc.y);
          ctx.moveTo(sc.x, sc.y - sc.r * 0.72);
          ctx.lineTo(sc.x, sc.y + sc.r * 0.72);
          ctx.stroke();
      } else {
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, sc.r * 0.52, 0, Math.PI * 2);
          ctx.strokeStyle = pal.warmGlow;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
      }
    }

    // 7. Chunky beveled Stand-up & Drop targets with lit inserts
    drawTargets(ctx, game);

    // 8. Active slingshot rubber faces (flash softly when kicked)
    ctx.lineCap = 'round';
    for (const sl of geo.slings) {
      const f = slingFlash[sl.side] || 0;
      ctx.beginPath();
      ctx.moveTo(sl.a[0], sl.a[1]);
      ctx.lineTo(sl.c[0], sl.c[1]);
      ctx.strokeStyle = f > 0.05 ? pal.warmGlow : pal.flipperRubber;
      ctx.lineWidth = 8 + f * 3;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 9. Table-themed Pop Bumpers (lantern domes, coral/anemone rings, brass astrolabe caps)
    drawThemedBumpers(ctx, game, boardCacheKey);

    // 10. Outlane saver lights (Calm mode or earned Classic table save) & Center Ball Save indicator
    const leftOutLit = game.world.outlaneSaver || game.world.outlaneSaveLeft;
    const rightOutLit = game.world.outlaneSaver || game.world.outlaneSaveRight;
    const outY = game.world.outlaneSaver ? OUTLANE_SAVER_Y : (game.world.outlaneSaveY ?? OUTLANE_SAVER_Y);
    const outCenterLeft = (XL + 6 + ((geo.outX ?? 63) - 3)) * 0.5;
    if (leftOutLit || rightOutLit) {
      for (const [isLit, isLeft, sxPos] of [
        [leftOutLit, true, outCenterLeft],
        [rightOutLit, false, mirrorX(outCenterLeft)],
      ]) {
        if (!isLit) continue;
        if (!game.world.outlaneSaver && def.id === 'atlas') {
          if (isLeft && geo.hasLeftKickbackLane) {
            // Glowing brass kickback chevron in Atlas's left kickback lane
            ctx.globalAlpha = 0.72;
            ctx.drawImage(warmGlowSprite, sxPos - 22, outY - 22, 44, 44);
            ctx.globalAlpha = 1;
            ctx.fillStyle = pal.warmGlow;
            drawChevron(ctx, sxPos, outY, 9, -Math.PI * 0.5);
      } else {
            // Brass Comet Gate bar across right outlane mouth
            ctx.strokeStyle = pal.warmGlow;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(sxPos - 13, outY);
            ctx.lineTo(sxPos + 13, outY);
            ctx.stroke();
          }
        } else if (!game.world.outlaneSaver && def.id === 'tide') {
          // Upward current chevron pushing back at Tide outlane mouth
          ctx.fillStyle = pal.wallHighlight;
          drawChevron(ctx, sxPos, outY, 8, -Math.PI * 0.5);
      } else {
          ctx.beginPath();
          ctx.arc(sxPos, outY, 9.5, 0, Math.PI * 2);
          ctx.fillStyle = pal.accentSoft;
          ctx.fill();
          ctx.beginPath();
          ctx.arc(sxPos, outY, 5, 0, Math.PI * 2);
          ctx.fillStyle = pal.warmGlow;
          ctx.fill();
        }
      }
    }

    if (isBallSaverActive(game)) {
      const blink = reducedMotion ? 0.8 : 0.5 + 0.5 * Math.sin(time * 8);
      ctx.globalAlpha = blink;
      ctx.drawImage(warmGlowSprite, XC - 24, 804 - 24, 48, 48);
      ctx.beginPath();
      ctx.arc(XC, 804, 8.5, 0, Math.PI * 2);
      ctx.fillStyle = pal.warmGlow;
      ctx.fill();
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 11. Plunger spring rod & fixed Skill-Shot Gauge beside the plunger
    const gaugeX = 466;
    const gaugeY = 886;
    const gaugeW = 9;
    const gaugeH = 96;
    const bands = def.skillBands || [
      [0.15, 0.31],
      [0.32, 0.56],
      [0.57, 0.80],
    ];
    // Recessed gauge track on the quiet right apron directly beside the plunger
    roundRectPath(ctx, gaugeX - 1, gaugeY - 1, gaugeW + 2, gaugeH + 2, 4);
    ctx.fillStyle = 'rgba(6, 10, 18, 0.76)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 210, 0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 3 fixed coloured skill-shot lane bands (bands[0]=lane 2, bands[1]=lane 1, bands[2]=lane 0)
    const bandColors = ['#e88b58', '#6ec4b4', '#f4cb6a'];
    for (let bi = 0; bi < bands.length; bi++) {
      const [p0, p1] = bands[bi];
      const by0 = gaugeY + p0 * gaugeH;
      const bh = Math.max(4, (p1 - p0) * gaugeH);
      const laneIdx = 2 - bi;
      const isTarget = game.skillActive && game.skillLane === laneIdx;
      ctx.fillStyle = bandColors[bi % bandColors.length];
      ctx.globalAlpha = isTarget ? 0.95 : 0.48;
      ctx.fillRect(gaugeX + 1, by0, gaugeW - 2, bh - 1);
      if (isTarget) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#fff9e6';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(gaugeX + 0.5, by0, gaugeW - 1, bh - 1);
      }
    }
    // Full-pull orbit zone subtle tick at bottom (0.82..1.0)
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = pal.wallHighlight;
    ctx.fillRect(gaugeX + 2, gaugeY + 0.82 * gaugeH, gaugeW - 4, 0.16 * gaugeH);
    ctx.globalAlpha = 1;

    // Live needle following the plunger pull (0..1)
    const needleY = gaugeY + Math.max(0, Math.min(1, game.pull)) * gaugeH;
    ctx.fillStyle = '#fff7e0';
    ctx.strokeStyle = 'rgba(10, 14, 24, 0.85)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(gaugeX - 6, needleY - 4);
    ctx.lineTo(gaugeX + 2, needleY);
    ctx.lineTo(gaugeX - 6, needleY + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(gaugeX, needleY);
    ctx.lineTo(gaugeX + gaugeW + 2, needleY);
    ctx.strokeStyle = '#fff7e0';
    ctx.lineWidth = 2;
    ctx.stroke();

    const plY = PLUNGER_TOP + game.pull * PLUNGER_PULL;
    ctx.strokeStyle = pal.wallHighlight;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(LANE_CX, plY);
    ctx.lineTo(LANE_CX, H - 4);
    ctx.stroke();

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

    ctx.fillStyle = pal.flipper;
    ctx.fillRect(LANE_CX - 12, plY - 3, 24, 6);

    // Gentle rising ball-return animation in shooter lane during Calm/Classic return pause
    if (game.phase === 'returning' && game.returnTimer > 0) {
      const dur = game.returnDuration || RETURN_PAUSE;
      const p = 1 - Math.max(0, Math.min(1, game.returnTimer / dur));
      const ry = H + 12 - p * (H + 12 - (PLUNGER_TOP - R));
      ctx.globalAlpha = 0.25 + p * 0.75;
      const retSpr = def.daylight || def.id === 'moby' || def.id === 'eighty' ? daylightBallSprite : ballSprite;
      const half = retSpr.halfDraw;
      ctx.drawImage(retSpr.canvas, LANE_CX - half, ry - half, half * 2, half * 2);
      ctx.globalAlpha = 1;
    }

    // Saucer-like capture ring while entering a mini-board from the main board
    if (mb && mb.phase === 'entering' && mb.holdPos) {
      const hp = mb.holdPos;
      const ringR = 22 + (reducedMotion ? 0 : Math.sin(time * 10) * 3);
      ctx.globalAlpha = 0.78;
      ctx.drawImage(warmGlowSprite, hp.x - 36, hp.y - 36, 72, 72);
      ctx.beginPath();
      ctx.arc(hp.x, hp.y, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = pal.warmGlow;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    } // end main-board vs mini-board split

    // 11b. Story character cameo on the lower apron below the flippers — drawn BEFORE flippers & balls
    //      so it NEVER covers a live ball (even in the drain gap), and hidden cleanly at gameover!
    const apronCameoActive = !!(
      stageCfg &&
      stageCfg.drawCameo &&
      game.phase !== 'gameover' &&
      game.tableState &&
      game.tableState.cameo &&
      game.tableState.cameo.active
    );
    if (apronCameoActive) {
      const act = game.tableState.cameo.active;
      const list = act.chars && act.chars.length ? act.chars : [act.char];
      for (let ci = 0; ci < list.length; ci++) {
        if (list[ci]) ensureCharImage(def.id, list[ci]);
      }
      stageCfg.drawCameo(ctx, game, lang, reducedMotion, charImgPools[def.id] || null, t);
    }

    // 12. Flippers (using per-table flipper geometry + any optional extra/upper flippers)
    drawFlipper(ctx, 'left', game.world.flippers.left.a, pal, geo.flippers);
    drawFlipper(ctx, 'right', game.world.flippers.right.a, pal, geo.flippers);
    if (geo.extraFlippers && geo.extraFlippers.length && game.world.extraFlippers) {
      for (let ei = 0; ei < geo.extraFlippers.length; ei++) {
        const efSpec = geo.extraFlippers[ei];
        const ef = game.world.extraFlippers[ei];
        if (ef) drawFlipperSegment(ctx, extraFlipperLine(efSpec, ef.a), pal);
      }
    }

    // 13. Playfield balls (layer === 0) drawn UNDER the raised wireform ramp rails
    const isDaylight = !!(def.daylight || def.id === 'moby' || def.id === 'eighty');
    for (let i = 0; i < game.world.balls.length; i++) {
      const b = game.world.balls[i];
      if (b.layer === 0) drawSteelBall(ctx, b, false, isDaylight);
    }

    // 14. Pre-rendered cropped wireform raised ramp layer (1 drawImage call!) + lightweight lit highlight
    if (!rampBox.empty) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(rampCanvas, rampBox.px + sxPx, rampBox.py + syPx);
      ctx.restore();
    }
    drawRaisedRampsLitOverlay(ctx, game, time);

    // 15. Elevated ramp balls (layer === 1) drawn ON TOP of the raised wireform rails!
    for (let i = 0; i < game.world.balls.length; i++) {
      const b = game.world.balls[i];
      if (b.layer === 1) drawSteelBall(ctx, b, true, isDaylight);
    }

    // 16. Subtle pull-to-launch hint positioned cleanly on the quiet lower apron (100% clear of slingshots & flippers)
    ensurePillCache(lang);
    if (!isMiniActive && game.phase === 'ready' && !game.pulling) {
      const alpha = reducedMotion ? 0.84 : 0.62 + 0.26 * Math.sin(time * 3.2);
      const hintY = apronCameoActive ? 772 : 946;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(10, 14, 24, 0.80)';
      roundRectPath(ctx, XC - pullHintW * 0.5, hintY, pullHintW, 24, 12);
      ctx.fill();
      ctx.strokeStyle = pal.accentSoft;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = pal.warmGlow;
      ctx.font = '500 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(pullHintText, XC, hintY + 16);
      ctx.globalAlpha = 1;
    }

    // Star Atlas telescope prompt cleanly clear of slingshots, centre medallion & rank ladder
    if (!isMiniActive && def.id === 'atlas' && game.tableState.telescopeActive) {
      // Moves up between the slings while a story cameo occupies the apron
      const aimY = apronCameoActive ? 710 : 944; // above the sling tips, below the rank ladder
      ctx.fillStyle = 'rgba(10, 14, 24, 0.80)';
      roundRectPath(ctx, XC - aimHintW * 0.5, aimY, aimHintW, 26, 13);
      ctx.fill();
      ctx.strokeStyle = pal.accentSoft;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = pal.warmGlow;
      ctx.font = '600 14px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(aimHintText, XC, aimY + 18);
    }

    // 17. Floating event labels (readable, gentle rise & fade, cached pill widths)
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

      const w = lb.pillW;
      const h = lb.important ? 32 : 26;
      ctx.fillStyle = 'rgba(10, 14, 24, 0.76)';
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
    getStageBgStats: () => ({
      bakes: stageBgBakeCount,
      liveComposites: stageBgLiveCount,
      cachedBlits: stageBgBlitCount,
      stageScale: stageBgState.scale,
      stageIndex: stageBgState.toStage,
      miniKey: stageBgState.miniKey,
      fade: stageBgState.fade,
      decodedCount: stageBgState.tableId && stageImgPools[stageBgState.tableId]
        ? Object.keys(stageImgPools[stageBgState.tableId]).length
        : 0,
    }),
  };
}
