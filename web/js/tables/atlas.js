// Table 3: Star Atlas (nl: Sterrenatlas)
// Theme: Old observatory, indigo night, antique brass and warm parchment.
// Signature mechanic: The Telescope (scoop holds ball while brass aiming arrow sweeps slowly;
// pressing either flipper fires the ball in the arrow's direction and arms Telescope Jackpot) +
// Constellation chart (5 orbits complete a Constellation for the growing Star Jackpot).
// Unique layout: Upper-right top-lane block, ONE left hairpin Orrery Ramp + ONE short steep right
// Comet Ramp, r~200 long orbit with brass spinner, and staggered side target banks.
//
// Story (round 11, our own characters): in an old hilltop observatory Professor Elin and her apprentice
// Joris chart the stars through one long night, from dusk to the dawn of the Grand Solstice, while Nox the
// little owl keeps watch from the dome. Ranks 1-5 + finale each show their own stage background.
// Top side "Open the dome": lit top lanes and orbits wind the brass dome shutter (3 steps); a fully open dome
// lights "Enter the Great Orrery" on the Orrery Ramp -> second board "The Great Orrery" (3 of 4 tasks).

import {
  buildTableGeo,
  buildMiniBoardGeo,
  sampleCubic,
  sampleArc,
  CAMEO_DURATION,
  createCameoState,
  enqueueCameo,
  stepCameo,
  stepLateCatch,
} from './common.js';
import { STEP, ARCH, XC } from '../physics.js';

export { CAMEO_DURATION };

// 6 watercolour stage backgrounds: rank 1..5 -> stage 1..5, Grand Solstice finale -> stage 6
export const ATLAS_STAGE_BGS = Object.freeze([
  'img/atlas/bg-atlas-1-dusk.webp',
  'img/atlas/bg-atlas-2-instruments.webp',
  'img/atlas/bg-atlas-3-firststars.webp',
  'img/atlas/bg-atlas-4-milkyway.webp',
  'img/atlas/bg-atlas-5-comet.webp',
  'img/atlas/bg-atlas-6-solstice.webp',
]);

// 3 story character oval portraits (transparent corners)
export const ATLAS_CHAR_PORTRAITS = Object.freeze({
  elin: 'img/atlas/char-elin.webp',
  joris: 'img/atlas/char-joris.webp',
  nox: 'img/atlas/char-nox.webp',
});

// 4 on-board sprites (all non-collidable, drawn under the ball)
export const ATLAS_SPRITES = Object.freeze({
  owl: 'img/atlas/sprite-atlas-owl.webp',
  comet: 'img/atlas/sprite-atlas-comet.webp',
  planet: 'img/atlas/sprite-atlas-planet.webp',
  elin: 'img/atlas/sprite-atlas-elin.webp',
});

/** Map Star Atlas mission progression to one of the 6 stage backgrounds (0..5). */
export function getAtlasBackgroundStage(missions) {
  if (!missions) return 0;
  if (missions.phase === 'finale') return 5;
  return Math.max(0, Math.min(4, missions.rankIndex | 0));
}

// Top-side "Open the dome" -> "Enter the Great Orrery" constants
export const DOME_WINDS_REQUIRED = 3; // 3 winds (lit top lanes / orbits) open the dome shutter
export const DOME_WINDS_STEP = 8; // every later visit needs 8 more winds ...
export const DOME_WINDS_MAX = 11; // ... up to 11 (keeps the second board a treat and the classic ball life in band)
export const DOME_WIND_SCORE = 600; // every wind after the first of an opening, and every wind while open or resting
export const DOME_OPEN_SCORE = 1500; // the dome opening award
export const ORRERY_REENTRY_COOL_S = 90; // real-play seconds after a visit before the shutter winds again
export const ORRERY_HOLD = Object.freeze({ x: 120, y: 150 }); // top of the Orrery Ramp hairpin
export const ORRERY_EXIT_KICK = Object.freeze({ x: 92, y: 690, vx: 0, vy: 320 }); // back down the Orrery Ramp into the left inlane

// "The Great Orrery" second board
export const ORRERY_DURATION_S = 36; // seconds to complete 3 of 4 tasks
export const ORRERY_TASKS_REQUIRED = 3; // Planets, Clockwork, Sun, Comet
export const ORRERY_PLANET_IDS = Object.freeze(['PL1', 'PL2', 'PL3']);
export const ORRERY_PLANETS_TASK_HITS = 2; // 2 of the 3 planet drop targets set the planets
export const ORRERY_CLOCKWORK_WINDS = 3; // 3 cog hits / upward spinner passes wind the clockwork
export const ORRERY_COMET_ID = 'orreryComet';
export const ORRERY_COMPLETE_BONUS = 6000;
export const ORRERY_FEED = Object.freeze({ x: 118, y: 178, vx: 120, vy: 60 }); // drops in on the cog side: no task is given away
export const ORRERY_FEED_SCOOP_COOL_S = 1.5; // the fed ball rolls past the sun saucer instead of into it
export const ORRERY_LATE_CATCHES = 2; // Nox calls back a ball lost just after a flipper press, twice per visit
export const OCCASIONAL_CAMEO_COOL_S = 25; // rate limit for the occasional signature-moment lines

/** Queue a Star Atlas story character cameo (one at a time, deduplicated & bounded). */
export function enqueueAtlasCameo(ts, spec) {
  if (!ts || !ts.cameo) return;
  enqueueCameo(ts.cameo, { char: 'elin', ...spec });
}

/** Queue an occasional (rate-limited) signature-moment cameo; returns true when queued. */
export function enqueueAtlasOccasional(ts, spec) {
  if (!ts || !ts.cameo || ts.cameoCool > 0) return false;
  ts.cameoCool = OCCASIONAL_CAMEO_COOL_S;
  enqueueAtlasCameo(ts, spec);
  return true;
}

/** Winds needed to open the dome on the next visit (3, then 11). */
export function getDomeWindsNeeded(ts) {
  return Math.min(DOME_WINDS_MAX, DOME_WINDS_REQUIRED + DOME_WINDS_STEP * ((ts && ts.orreryEntries) || 0));
}

function makeOrreryRampPts() {
  // Left-center hairpin Orrery Ramp (kept as Star Atlas's single hairpin):
  // Enters at [188, 396] (cleanly clear of Telescope at (254, 530) AND leaves late-timing left orbit wide open!),
  // rises to [160, 188], turns on constant-radius R=40 arc, and returns to left inlane [92, 690].
  const up = sampleCubic([188, 396], [176, 314], [160, 246], [160, 188], 10);
  const arc = sampleArc(120, 188, 40, 0, -Math.PI, 14);
  const down = sampleCubic([80, 188], [82, 362], [88, 535], [92, 690], 12);
  return [...up, ...arc.slice(1), ...down.slice(1)];
}

function makeCometRampPts() {
  // Short steep right-side Comet Ramp (distinct compact shape, ~6% of playfield):
  // Enters at [318, 412] (mid-timing shot from left flipper OR Telescope, leaving late-timing right orbit wide open!),
  // climbs steeply up-right to [390, 280], hooks tightly over [432, 310], and zips briskly straight into the right inlane [418, 654].
  const up = sampleCubic([318, 412], [340, 356], [364, 310], [390, 280], 9);
  const hook = sampleCubic([390, 280], [416, 258], [438, 280], [434, 332], 10);
  const down = sampleCubic([434, 332], [428, 444], [422, 550], [418, 654], 10);
  return [...up, ...hook.slice(1), ...down.slice(1)];
}

// Original 5-line star constellation patterns etched into the center playfield chart
export const CONSTELLATIONS = Object.freeze([
  {
    nameKey: 'constellation.compass',
    stars: [
      [254, 596],
      [290, 620],
      [254, 666],
      [218, 620],
      [254, 566],
    ],
    edges: [
      [4, 0],
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ],
  },
  {
    nameKey: 'constellation.hourglass',
    stars: [
      [222, 570],
      [286, 570],
      [254, 616],
      [222, 662],
      [286, 662],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 2],
    ],
  },
  {
    nameKey: 'constellation.crown',
    stars: [
      [212, 634],
      [228, 584],
      [254, 614],
      [280, 584],
      [296, 634],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
    ],
  },
]);

export const ATLAS_TABLE = {
  id: 'atlas',
  nameKey: 'table.atlas.name',
  taglineKey: 'table.atlas.tagline',
  mechanicKey: 'table.atlas.mechanic',
  coverImg: 'img/cover-atlas.webp',
  fieldImg: 'img/field-atlas-2.webp',
  fieldImgFallback: 'img/field-atlas.webp',
  gravityMult: 1.06, // fastest table
  bumperKick: 850,
  slingKick: 980,
  skillBands: Object.freeze([
    Object.freeze([0.15, 0.36]), // lane 2 (right)
    Object.freeze([0.37, 0.58]), // lane 1 (middle)
    Object.freeze([0.59, 0.80]), // lane 0 (left)
  ]),
  palette: {
    bgTop: '#10142b',
    bgMid: '#1a2146',
    bgBot: '#121734',
    vignette: 'rgba(8, 10, 24, 0.42)',
    wood: '#2b2438',
    woodEdge: '#b88c3e',
    wall: '#c79f52',
    wallHighlight: '#efe5cc',
    rail: '#d4af63',
    railGlow: '#f6df9d',
    bumperA: '#d4af63',
    bumperB: '#9bb7e0',
    bumperC: '#e6c57a',
    accent: '#d4af63',
    accentSoft: 'rgba(212, 175, 99, 0.28)',
    warmGlow: '#f7e6b8',
    targetLit: '#f2d388',
    targetOff: '#4f4b68',
    slingFill: '#222a54',
    apron: '#141936',
    flipper: '#efe5cc',
    flipperRubber: '#b88c3e',
    waterLine: 'rgba(155, 183, 224, 0.16)',
  },
  spec: {
    // Upper-right shifted top-lane block (leaves extra clearance to left orbit arc)
    topLanes: {
      xs: [192, 240, 288, 344],
      y0s: [128, 140, 152, 164],
      y1: 196,
      sensorY: 176,
    },
    // Precision snappy strong flippers (fast 25 ms stroke, steepest rest angle, classic precision gap)
    flippers: { pivotX: 149, pivotY: 866, len: 87.0, rest: 0.61, up: -0.39, omegaUp: 44, alphaUp: 8800, transfer: 0.52 },
    // Longest straight inlanes, >= 31 u outlane channel (63.2 - 2.8 - 28 = 32.4 u; post 31.6 u), tall steep slings, dedicated left kickback lane
    inlane: { topY: 620, midY: 792, endX: 140, endY: 848, curved: false, outX: 63.2, guideT: 2.8, postR: 3.6, postE: 0.20 },
    sling: { a: [118, 634], b: [118, 750], c: [162, 778], upTilt: 0.80, rounded: false },
    apron: { leftPts: [[22, 836], [116, 898], [184, 980]], leftKickbackLane: true },
    // True LONG orbit lane: funnelled left entry + inner wall arc r ~ 200 concentric with top arch + angled outer-wall deflectors
    walls: [
      { a: [110, 356], b: [80, 274], kind: 'guide', t: 5.5, e: 0.32, mu: 0.005 },
      { a: [434, 210], b: [426, 294], kind: 'guide', t: 5.5, e: 0.32, mu: 0.005 },
      { a: [22, 526], b: [55.0, 558], kind: 'guide', t: 4, e: 0.30 },
      { a: [55.0, 558], b: [22, 606], kind: 'guide', t: 4, e: 0.54 },
      { a: [486, 526], b: [453.0, 558], kind: 'guide', t: 4, e: 0.30 },
      { a: [453.0, 558], b: [486, 606], kind: 'guide', t: 4, e: 0.54 },
    ],
    curves: [
      // Left inner orbit arc r = 200 around ARCH(280, 274), stopping at 216 deg (118.2, 156.4) for >= 42 u clearance
      { pts: sampleArc(ARCH.cx, ARCH.cy, 200, Math.PI, Math.PI * 1.20, 12), t: 5.5, e: 0.22, mu: 0.004 },
      // Right inner orbit arc curving cleanly into the right orbit wall (434, 210)
      {
        pts: sampleCubic([419, 130], [429, 148], [434, 178], [434, 210], 8),
        t: 5.5,
        e: 0.22,
        mu: 0.004,
      },
    ],
    posts: [
      [110, 356, 6.5],
      [118.2, 156.4, 5.5],
      [419, 130, 5.5],
      [426, 294, 6.5],
    ],
    bumpers: [
      { x: 218, y: 274, r: 22, kick: 850 },
      { x: 298, y: 288, r: 22, kick: 850 },
    ],
    // Lens stand-up targets on right wall, cleanly clear of right outlane kickback (y <= 500)
    standTargets: [
      { id: 'A1', bank: 'lens', a: [468, 420], b: [474, 456] },
      { id: 'A2', bank: 'lens', a: [470, 464], b: [476, 500] },
    ],
    // Astrolabe drop targets positioned HIGHER on the left wall
    dropTargets: [
      { id: 'T1', bank: 'astrolabe', a: [40, 412], b: [34, 446] },
      { id: 'T2', bank: 'astrolabe', a: [38, 454], b: [32, 488] },
      { id: 'T3', bank: 'astrolabe', a: [36, 496], b: [30, 530] },
    ],
    // Telescope scoop centered symmetrically (high enough to clear Orrery & Comet ramps while reachable from BOTH flippers!)
    scoops: [
      {
        id: 'telescope',
        x: 254,
        y: 530,
        r: 22,
        holdTime: 6.0, // waits for player flipper press; safety auto-fire after 6 s
        aimMin: -2.48, // sweeps across Orrery Ramp, upper observatory, and short steep Comet Ramp
        aimMax: -0.66,
        fireSpeed: 1260,
      },
    ],
    // Brass spinner tucked directly INSIDE the long left orbit lane (x = 22..94)
    spinners: [
      { id: 'orbitSpinner', x0: 28, x1: 94, y: 318 },
    ],
    ramps: [
      {
        id: 'orreryRamp',
        pts: makeOrreryRampPts(),
        halfWidth: 20,
        apex: 0.34,
        minSpeed: 270,
        returnSpeed: 600,
        exitVx: 0,
        exitVy: 360,
      },
      {
        id: 'cometRamp',
        pts: makeCometRampPts(),
        halfWidth: 21,
        apex: 0.38,
        minSpeed: 270,
        returnSpeed: 680, // faster short steep ramp feeding cleanly into right inlane!
        exitVx: 0,
        exitVy: 380,
      },
    ],
  },
};

// --- "THE GREAT ORRERY" MINI-BOARD SPEC & RULES (reuses the exact Atlas lower flippers, zero outlanes) ---
// Viewed from above inside the brass orrery: the brass sun saucer sits top centre on the painted sun, two cog
// bumpers turn on the left, the clockwork spinner winds in the left-centre lane, three planet drop targets ride the
// right-hand gear arm and the comet stand-up hangs right of centre.
export const ORRERY_SPEC = Object.freeze({
  arch: Object.freeze({ cx: XC, cy: 320, r: 232 }),
  funnel: Object.freeze({ startY: 756, guideT: 3.2 }),
  // Brass posts framing the sun saucer (>= 55 u clear of the saucer rim, >= 79 u clear of the arch)
  posts: Object.freeze([
    Object.freeze([166, 226, 7.0, 0.42, 'orrery-sun-l']),
    Object.freeze([342, 226, 7.0, 0.42, 'orrery-sun-r']),
  ]),
  // Two brass cog bumpers on the left (wind the clockwork)
  bumpers: Object.freeze([
    Object.freeze({ x: 118, y: 404, r: 19.0, kick: 660 }),
    Object.freeze({ x: 118, y: 486, r: 19.0, kick: 660 }),
  ]),
  // Set the planets: 3 drop targets flush along the right-hand gear arm (zero trap gap behind)
  dropTargets: Object.freeze([
    Object.freeze({ id: 'PL1', bank: 'orreryPlanets', a: Object.freeze([466, 356]), b: Object.freeze([469, 396]) }),
    Object.freeze({ id: 'PL2', bank: 'orreryPlanets', a: Object.freeze([469, 404]), b: Object.freeze([472, 444]) }),
    Object.freeze({ id: 'PL3', bank: 'orreryPlanets', a: Object.freeze([472, 452]), b: Object.freeze([475, 492]) }),
  ]),
  // Catch the comet: one steep angled stand-up right of centre (no horizontal balance point)
  standTargets: Object.freeze([
    Object.freeze({ id: ORRERY_COMET_ID, bank: 'orreryComet', a: Object.freeze([296, 314]), b: Object.freeze([328, 340]) }),
  ]),
  // Light the brass sun: saucer on the painted sun, top centre
  scoops: Object.freeze([
    Object.freeze({ id: 'brassSun', x: XC, y: 226, r: 26, holdTime: 0.5, ejectVx: 52, ejectVy: 360 }),
  ]),
  // Wind the clockwork: brass spinner across the open left-centre lane (sensor only, no collision)
  spinners: Object.freeze([Object.freeze({ id: 'clockwork', x0: 168, x1: 232, y: 470 })]),
});

let cachedOrreryGeo = null;
let cachedOrreryFlippers = null;
export function buildAtlasOrreryGeo(mainFlippers = ATLAS_TABLE.spec.flippers) {
  if (cachedOrreryGeo && cachedOrreryFlippers === mainFlippers) return cachedOrreryGeo;
  cachedOrreryFlippers = mainFlippers;
  cachedOrreryGeo = buildMiniBoardGeo(ORRERY_SPEC, mainFlippers);
  return cachedOrreryGeo;
}

export function countOrreryTasksDone(st) {
  if (!st) return 0;
  return (st.planetsDone ? 1 : 0) + (st.clockworkDone ? 1 : 0) + (st.sunDone ? 1 : 0) + (st.cometDone ? 1 : 0);
}

function checkOrreryCompletion(game, mb, addScore, emitLabel) {
  const st = mb.state;
  if (st.completed || countOrreryTasksDone(st) < ORRERY_TASKS_REQUIRED) return false;
  st.completed = true;
  addScore(ORRERY_COMPLETE_BONUS);
  emitLabel('label.orreryComplete', ORRERY_COMPLETE_BONUS, XC, 330, true);
  game.frameEvents.push({ kind: 'jackpot' });
  game.exitMiniBoard('complete');
  return true;
}

function windOrreryClockwork(game, mb, addScore, emitLabel) {
  const st = mb.state;
  st.clockworkWinds++;
  st.gearVel = Math.min(9, st.gearVel + 3.2);
  if (!st.clockworkDone && st.clockworkWinds >= ORRERY_CLOCKWORK_WINDS) {
    st.clockworkDone = true;
    addScore(1300);
    emitLabel('label.orreryClockwork', 1300, 170, 430, true);
    game.frameEvents.push({ kind: 'chime', step: 3 });
    checkOrreryCompletion(game, mb, addScore, emitLabel);
  }
}

/** One synthetic mission event per rank so a completed Orrery visit counts one step of the active rank. */
function orreryRankEvent(ms) {
  switch (ms.rankIndex) {
    case 0:
      return { kind: 'orbit', side: 'left' }; // Brass Calibration
    case 1:
      return { kind: 'target', id: 'A1', bank: 'lens' }; // Align the Lenses
    case 2:
      return { kind: 'ramp', id: (ms.hitKeys || []).includes('orreryRamp') ? 'cometRamp' : 'orreryRamp' }; // Twin Lenses
    case 3:
      return { kind: 'telescopeFire', angle: -Math.PI * 0.5 }; // Telescope Sighting
    case 4:
      return { kind: 'orbit', side: 'left' }; // Star Chart
    default:
      return null;
  }
}

ATLAS_TABLE.miniBoards = Object.freeze({
  orrery: Object.freeze({
    id: 'orrery',
    spec: ORRERY_SPEC,
    bg: 'img/atlas/mini-atlas-orrery.webp',
    durationS: ORRERY_DURATION_S,
    titleKey: 'mini.atlas.orrery.title',
    goalKey: 'mini.atlas.orrery.goal',
    holdDuration: 0.65,
    exitHoldDuration: 0.6,
    returnBallSaveS: 2.5,
    feed: ORRERY_FEED,
    exitKick: ORRERY_EXIT_KICK,
    buildGeo: (mainFlippers) => buildAtlasOrreryGeo(mainFlippers || ATLAS_TABLE.spec.flippers),
    // The fed ball cannot drop straight into the sun saucer: every task has to be shot for
    init: (game) => {
      const b = game.world.balls[0];
      if (b) b.scoopCool = game.world.time + ORRERY_FEED_SCOOP_COOL_S;
    },
    createState: () => ({
      planetsDone: false,
      planetHits: 0,
      planetsCompleted: 0,
      planetsResetTimer: 0,
      clockworkDone: false,
      clockworkWinds: 0,
      gearAngle: 0,
      gearVel: 0,
      spinnerAngle: 0,
      spinnerVel: 0,
      sunDone: false,
      sunHolds: 0,
      sunGlow: 0,
      sunEjectSign: 1,
      cometDone: false,
      cometHits: 0,
      completed: false,
    }),
    formatGoal: (mb, lang, translateFn) => {
      const done = Math.min(ORRERY_TASKS_REQUIRED, countOrreryTasksDone(mb.state));
      return `${translateFn(lang, 'mini.atlas.orrery.goal')} (${done}/${ORRERY_TASKS_REQUIRED})`;
    },
    onEnter: (game) => {
      const ts = game.tableState;
      ts.orreryEntries = (ts.orreryEntries || 0) + 1;
      // A ball taken into the Orrery while the Telescope held it must not be fired again on return
      if (ts.telescopeActive) {
        ts.telescopeActive = false;
        ts.telescopeBallId = null;
        ts.telescopeAutoTimer = 0;
        // That Telescope fire never happens, so rank 4 must not wait to skip it (the Orrery's stand-in fire counts)
        if (game.missions) game.missions.skipStartFire = false;
      }
      game.frameEvents.push({ kind: 'chime', step: 4 });
      enqueueAtlasCameo(ts, { char: 'elin', textKey: 'cameo.atlas.orreryEnter' });
    },
    step: (game, mb, events, input) => {
      const st = mb.state;
      stepLateCatch(game, mb, input, events, {
        catches: ORRERY_LATE_CATCHES,
        feed: ORRERY_FEED,
        labelKey: 'label.orreryCatch',
        scoopCoolS: ORRERY_FEED_SCOOP_COOL_S,
      });
      // 1. Visual gear & spinner spin-down (drawn in atlas-draw.js; respects reduced motion there)
      if (st.gearVel > 0.04) {
        st.gearAngle += st.gearVel * STEP;
        st.gearVel *= Math.exp(-1.6 * STEP);
        if (st.gearVel < 0.04) st.gearVel = 0;
      }
      if (Math.abs(st.spinnerVel) > 0.2) {
        st.spinnerAngle += st.spinnerVel * STEP;
        st.spinnerVel *= Math.exp(-2.3 * STEP);
        if (Math.abs(st.spinnerVel) < 0.35) st.spinnerVel = 0;
      }
      if (st.sunGlow > 0) st.sunGlow = Math.max(0, st.sunGlow - STEP * 0.6);
      // 2. Planets reset gently after a full bank
      if (st.planetsResetTimer > 0) {
        st.planetsResetTimer = Math.max(0, st.planetsResetTimer - STEP);
        if (st.planetsResetTimer === 0) {
          for (const id of ORRERY_PLANET_IDS) game.world.dropTargets[id] = false;
        }
      }
      // 3. Eject the ball from the brass sun saucer, alternating down-left / down-right
      for (let i = 0; i < game.world.balls.length; i++) {
        const b = game.world.balls[i];
        if (b.scoopId !== 'brassSun') continue;
        const sc = game.world.geo.scoops[0];
        b.scoopTimer -= STEP;
        if (b.scoopTimer <= 0) {
          const sign = st.sunEjectSign || 1;
          st.sunEjectSign = -sign;
          // Steep, slightly randomised eject between the sun posts: never lines up with the comet stand-up
          const vx = sc.ejectVx * sign + (game.rand() - 0.5) * 40;
          const vy = sc.ejectVy + (game.rand() - 0.5) * 24;
          const mag = Math.hypot(vx, vy) || 1;
          b.scoopId = null;
          b.scoopCool = game.world.time + 1.1;
          delete game.world.scoopBusy[sc.id];
          b.x = sc.x + (vx / mag) * (sc.r + 6);
          b.y = sc.y + (vy / mag) * (sc.r + 6);
          b.vx = vx;
          b.vy = vy;
          events.push({ kind: 'scoopEject', id: sc.id, x: sc.x, y: sc.y });
        }
      }
    },
    onEvent: (game, mb, ev, addScore, emitLabel) => {
      const st = mb.state;
      if (ev.kind === 'bumper') {
        addScore(300);
        windOrreryClockwork(game, mb, addScore, emitLabel);
      } else if (ev.kind === 'spinner' && ev.id === 'clockwork') {
        st.spinnerVel = (ev.dir || -1) * Math.min(40, Math.max(12, (ev.speed || 400) * 0.034));
        if (ev.dir > 0) return; // falling back down flutters the blade but does not wind
        addScore(320);
        windOrreryClockwork(game, mb, addScore, emitLabel);
      } else if (ev.kind === 'dropTarget' && ev.bank === 'orreryPlanets') {
        addScore(450);
        st.planetHits++;
        const allSet = ORRERY_PLANET_IDS.every((id) => game.world.dropTargets[id]);
        if (allSet) {
          st.planetsCompleted++;
          st.planetsResetTimer = 0.85;
          addScore(1600);
          emitLabel('label.orreryPlanets', 1600, 390, 424, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          if (!st.planetsDone) {
            st.planetsDone = true;
            checkOrreryCompletion(game, mb, addScore, emitLabel);
          }
        } else if (!st.planetsDone && st.planetHits >= ORRERY_PLANETS_TASK_HITS) {
          st.planetsDone = true;
          addScore(1300);
          emitLabel('label.orreryPlanets', 1300, 390, 424, true);
          game.frameEvents.push({ kind: 'chime', step: 3 });
          checkOrreryCompletion(game, mb, addScore, emitLabel);
        }
      } else if (ev.kind === 'target' && ev.id === ORRERY_COMET_ID) {
        st.cometHits++;
        if (!st.cometDone) {
          st.cometDone = true;
          addScore(1500);
          emitLabel('label.orreryComet', 1500, 300, 386, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          checkOrreryCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(650);
          emitLabel('label.orreryComet', 650, 300, 386);
        }
      } else if (ev.kind === 'scoop' && ev.id === 'brassSun') {
        st.sunHolds++;
        st.sunGlow = 1;
        st.gearVel = Math.min(9, st.gearVel + 2.0);
        if (!st.sunDone) {
          st.sunDone = true;
          addScore(1600);
          emitLabel('label.orrerySun', 1600, XC, 280, true);
          game.frameEvents.push({ kind: 'chime', step: 5 });
          checkOrreryCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(800);
          emitLabel('label.orrerySun', 800, XC, 280);
          game.frameEvents.push({ kind: 'chime', step: 3 });
        }
      }
    },
    onExit: (game, mb, reason, addScore, emitLabel) => {
      const ts = game.tableState;
      ts.orreryReentryCool = ORRERY_REENTRY_COOL_S;
      ts.domeWinds = 0;
      ts.orreryLit = false;
      if (reason === 'complete') {
        ts.orreryCompletions = (ts.orreryCompletions || 0) + 1;
        ts.jackpotValue = Math.min(6600, ts.jackpotValue + 300);
        enqueueAtlasCameo(ts, { char: 'elin', chars: ['elin', 'joris', 'nox'], textKey: 'cameo.atlas.orreryComplete' });
        // Tie the completed Orrery into the story: it counts one step of whichever rank is active
        const ms = game.missions;
        if (ms && ms.phase === 'active') {
          const rankEv = orreryRankEvent(ms);
          if (rankEv) game.notifyMissionEvent(rankEv);
        }
      } else if (reason === 'timer') {
        enqueueAtlasCameo(ts, { char: 'joris', textKey: 'cameo.atlas.orreryTimer' });
      } else {
        enqueueAtlasCameo(ts, { char: 'nox', textKey: 'cameo.atlas.orreryDrain' });
      }
    },
  }),
});

export function buildAtlasGeo() {
  return buildTableGeo(ATLAS_TABLE.spec);
}

export function createAtlasState() {
  return {
    constellationIndex: 0,
    constellationLines: 0, // 0..5; reaching 5 awards Star Jackpot + starts next pattern
    constellationsCompleted: 0,
    jackpotValue: 1950, // Observatory Star Jackpot: grows with Telescope shots & constellations
    jackpotsScored: 0,
    telescopeJackpotTimer: 0, // 6 s window after firing Telescope where either ramp awards Telescope Jackpot
    telescopeActive: false,
    telescopeBallId: null,
    telescopeAngle: -2.28,
    telescopePhase: 0,
    telescopeAutoTimer: 0,
    telescopeFiredCount: 0,
    spinnerAngle: 0,
    spinnerVel: 0,
    spinnerValue: 16,
    lensLit: { A1: false, A2: false },
    dropResetTimer: 0,
    cometGateLit: false, // earned outlane "comet" gate lit by completing a constellation line
    cometGateTimer: 0,

    // Story character cameo queue (Professor Elin opens the night at dusk)
    cameo: createCameoState({ char: 'elin', textKey: 'cameo.atlas.start', duration: CAMEO_DURATION }),
    cameoCool: 0, // real-play seconds until the next occasional signature-moment line may play
    storyPhase: 'active', // last seen mission phase/rank/cycle (story cameos fire on changes)
    storyRank: 0,
    storyCycle: 1,

    // Top-side "Open the dome" -> "Enter the Great Orrery"
    domeWinds: 0, // 0..getDomeWindsNeeded(); each wind opens the shutter one step
    orreryLit: false, // dome fully open: the Orrery Ramp enters the Great Orrery
    orreryReentryCool: 0,
    orreryEntries: 0,
    orreryCompletions: 0,
  };
}

/** Wind the dome shutter one step (lit top lane or orbit); a fully open dome lights the Great Orrery. */
function windDome(game, addScore, emitLabel) {
  const ts = game.tableState;
  if (game.miniBoard) return;
  if (ts.orreryLit || game.deferredMiniBoard || ts.orreryReentryCool > 0) {
    // Open or resting: the shutter gear still turns and pays, but does not advance
    addScore(DOME_WIND_SCORE);
    return;
  }
  const needed = getDomeWindsNeeded(ts);
  ts.domeWinds = Math.min(needed, ts.domeWinds + 1);
  if (ts.domeWinds >= needed) {
    ts.orreryLit = true;
    addScore(DOME_OPEN_SCORE);
    emitLabel('label.orreryLit', DOME_OPEN_SCORE, 266, 150, true);
    game.frameEvents.push({ kind: 'chime', step: 4 });
    enqueueAtlasCameo(ts, { char: 'nox', textKey: 'cameo.atlas.domeOpen' });
  } else {
    // The first step of each opening is free; every further step of the shutter scores
    if (ts.domeWinds > 1) addScore(DOME_WIND_SCORE);
    game.frameEvents.push({ kind: 'chime', step: ts.domeWinds });
  }
}

/** Shooting the Orrery Ramp with the dome open enters the Great Orrery (or defers it during the finale). */
function tryEnterOrrery(game, ev, emitLabel) {
  const ts = game.tableState;
  if (!ts.orreryLit || game.miniBoard || game.deferredMiniBoard) return;
  const res = game.enterMiniBoard('orrery', { holdPos: ORRERY_HOLD, ballId: ev.ballId, exitKick: ORRERY_EXIT_KICK });
  if (res === 'entering' || res === 'deferred') {
    ts.orreryLit = false;
    ts.domeWinds = 0;
    if (res === 'entering') emitLabel('label.orreryEnter', 0, 170, 214, true);
  }
}

/** Story cameos on mission changes: rank starts, telescope ready, finale start, finale won / ended. */
function stepAtlasStory(game, ts) {
  const ms = game.missions;
  if (!ms) return;
  if (ms.phase === ts.storyPhase && ms.rankIndex === ts.storyRank && ms.cycle === ts.storyCycle) return;
  const prevPhase = ts.storyPhase;
  if (ms.phase === 'finale' && prevPhase !== 'finale') {
    enqueueAtlasCameo(ts, { char: 'elin', textKey: 'cameo.atlas.finaleStart' });
  } else if (prevPhase === 'finale' && ms.phase !== 'finale') {
    if (ms.cycle > ts.storyCycle) {
      enqueueAtlasCameo(ts, { char: 'nox', chars: ['nox', 'elin', 'joris'], textKey: 'cameo.atlas.finaleWon' });
    } else {
      enqueueAtlasCameo(ts, { char: 'elin', textKey: 'cameo.atlas.finaleEnd' });
    }
  } else if (ms.phase === 'readyStart' && prevPhase === 'active') {
    enqueueAtlasCameo(ts, { char: 'joris', textKey: 'cameo.atlas.telescopeReady' });
  } else if (ms.phase === 'active' && ms.rankIndex > 0 && ms.rankIndex !== ts.storyRank) {
    const RANK_CAMEOS = ATLAS_RANK_CAMEOS[ms.rankIndex];
    if (RANK_CAMEOS) enqueueAtlasCameo(ts, RANK_CAMEOS);
  }
  ts.storyPhase = ms.phase;
  ts.storyRank = ms.rankIndex;
  ts.storyCycle = ms.cycle;
}

// Rank-start story lines (rank 1 is told by the game-start cameo)
export const ATLAS_RANK_CAMEOS = Object.freeze([
  null,
  Object.freeze({ char: 'joris', textKey: 'cameo.atlas.rank2' }),
  Object.freeze({ char: 'joris', textKey: 'cameo.atlas.rank3' }),
  Object.freeze({ char: 'elin', textKey: 'cameo.atlas.rank4' }),
  Object.freeze({ char: 'joris', chars: ['joris', 'elin', 'nox'], textKey: 'cameo.atlas.rank5' }),
]);

function fireTelescope(game, events) {
  const ts = game.tableState;
  const sc = game.world.geo.scoops[0];
  const ball = game.world.balls.find((b) => b.id === ts.telescopeBallId);
  ts.telescopeActive = false;
  ts.telescopeBallId = null;
  delete game.world.scoopBusy[sc.id];
  if (!ball) return;

  const ang = ts.telescopeAngle;
  const cx = Math.cos(ang);
  const cy = Math.sin(ang);
  ball.scoopId = null;
  ball.scoopCool = game.world.time + 1.25;
  ball.x = sc.x + cx * (sc.r + 6);
  ball.y = sc.y + cy * (sc.r + 6);
  ball.vx = cx * sc.fireSpeed;
  ball.vy = cy * sc.fireSpeed;
  ts.telescopeFiredCount++;
  ts.jackpotValue = Math.min(6600, ts.jackpotValue + 250);
  ts.telescopeJackpotTimer = 6.0;
  const fireEv = { kind: 'telescopeFire', angle: ang, x: sc.x, y: sc.y };
  events.push(fireEv);
  game.notifyMissionEvent(fireEv);
}

export function stepAtlasTable(game, events, input) {
  const ts = game.tableState;
  const isRealPlay = game.phase === 'playing' && !game.tilted;

  // Story: advance the cameo queue and react to rank / finale changes (paused at gameover)
  if (game.phase !== 'gameover') {
    stepCameo(ts.cameo, STEP);
    stepAtlasStory(game, ts);
  }
  if (isRealPlay && ts.cameoCool > 0) ts.cameoCool = Math.max(0, ts.cameoCool - STEP);
  if (isRealPlay && ts.orreryReentryCool > 0) ts.orreryReentryCool = Math.max(0, ts.orreryReentryCool - STEP);

  if (ts.telescopeJackpotTimer > 0) {
    ts.telescopeJackpotTimer = Math.max(0, ts.telescopeJackpotTimer - STEP);
  }
  if (ts.cometGateTimer > 0) {
    ts.cometGateTimer = Math.max(0, ts.cometGateTimer - STEP);
    if (ts.cometGateTimer === 0) ts.cometGateLit = false;
  }

  // Sync earned outlane comet gate to physics world (Classic mode; saves whichever outlane is entered first, once)
  game.world.outlaneSaveY = 762;
  const gateActive = !game.world.outlaneSaver && ts.cometGateLit;
  game.world.outlaneSaveLeft = gateActive;
  game.world.outlaneSaveRight = gateActive;

  // Spin down mechanical brass spinner and award ticks per half-turn
  if (Math.abs(ts.spinnerVel) > 0.2) {
    const prevHalf = Math.floor(ts.spinnerAngle / Math.PI);
    ts.spinnerAngle += ts.spinnerVel * STEP;
    const nextHalf = Math.floor(ts.spinnerAngle / Math.PI);
    if (nextHalf !== prevHalf) {
      game.addScore(ts.spinnerValue);
      events.push({ kind: 'spinnerTick', x: 55, y: 318 });
    }
    ts.spinnerVel *= Math.exp(-2.3 * STEP);
    if (Math.abs(ts.spinnerVel) < 0.35) ts.spinnerVel = 0;
  }

  // Drop target bank reset
  if (ts.dropResetTimer > 0) {
    ts.dropResetTimer -= STEP;
    if (ts.dropResetTimer <= 0) {
      game.world.dropTargets.T1 = false;
      game.world.dropTargets.T2 = false;
      game.world.dropTargets.T3 = false;
      events.push({ kind: 'dropBankReset', bank: 'astrolabe' });
    }
  }

  // Telescope aiming sweep & fire on flipper press
  if (ts.telescopeActive) {
    const sc = game.world.geo.scoops[0];
    ts.telescopePhase += STEP * 1.65; // smooth readable sweep
    const mid = (sc.aimMin + sc.aimMax) * 0.5;
    const amp = (sc.aimMax - sc.aimMin) * 0.5;
    ts.telescopeAngle = mid + Math.sin(ts.telescopePhase) * amp;
    ts.telescopeAutoTimer -= STEP;

    // Fire when player presses either flipper (blocked while tilted!) or safety timer
    const readyToFire = sc.holdTime - ts.telescopeAutoTimer > 0.18;
    const flipEdge =
      !game.tilted &&
      ((input.left && !game.prevInput.left) || (input.right && !game.prevInput.right));
    if (readyToFire && flipEdge) {
      fireTelescope(game, events);
    } else if (ts.telescopeAutoTimer <= 0) {
      if (game.tilted) {
        // When tilted, eject angled down-left with re-capture cooldown (no loops)
        const ball = game.world.balls.find((b) => b.id === ts.telescopeBallId);
        ts.telescopeActive = false;
        ts.telescopeBallId = null;
        delete game.world.scoopBusy[sc.id];
        if (ball) {
          ball.scoopId = null;
          ball.scoopCool = game.world.time + 1.25;
          ball.x = sc.x - 18;
          ball.y = sc.y + sc.r + 6;
          ball.vx = -180;
          ball.vy = 280;
        }
      } else {
        fireTelescope(game, events);
      }
    }
  }
}

export function onAtlasEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(46);
  } else if (ev.kind === 'sling') {
    addScore(22);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.cometGateLit = false;
    ts.cometGateTimer = 0;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(100);
    emitLabel('label.cometGate', 100, ev.side === 'left' ? 110 : 398, 740);
    enqueueAtlasOccasional(ts, { char: 'nox', textKey: 'cameo.atlas.cometGate' });
  } else if (ev.kind === 'laneLit') {
    // Upper-right top lanes wind the dome shutter
    windDome(game, addScore, emitLabel);
  } else if (ev.kind === 'spinner') {
    // Launch spinner velocity proportional to ball speed through orbit entrance
    const impulse = Math.min(48, Math.max(12, ev.speed * 0.036));
    ts.spinnerVel = ev.dir * impulse;
  } else if (ev.kind === 'scoop' && ev.id === 'telescope') {
    const sc = game.world.geo.scoops[0];
    ts.telescopeActive = true;
    ts.telescopeBallId = ev.ballId;
    ts.telescopePhase = 0;
    ts.telescopeAngle = (sc.aimMin + sc.aimMax) * 0.5;
    ts.telescopeAutoTimer = sc.holdTime;
    addScore(150);
    emitLabel('label.telescopeReady', 150, ev.x - 20, ev.y - 28);
  } else if (ev.kind === 'orbit') {
    // The long spinner orbit winds the dome shutter too
    windDome(game, addScore, emitLabel);
    ts.constellationLines++;
    ts.cometGateLit = true; // completing a constellation line lights the outlane comet gate briefly (one use)
    ts.cometGateTimer = 3.2;
    if (ts.constellationLines >= 5) {
      // Constellation Complete -> Observatory Star Jackpot!
      const jackpot = ts.jackpotValue;
      addScore(jackpot);
      ts.constellationsCompleted++;
      ts.jackpotsScored++;
      ts.constellationLines = 0;
      ts.constellationIndex = (ts.constellationIndex + 1) % CONSTELLATIONS.length;
      ts.jackpotValue = 1750 + ts.jackpotsScored * 260;
      emitLabel('label.starJackpot', jackpot, 254, 280, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
      enqueueAtlasOccasional(ts, { char: 'elin', textKey: 'cameo.atlas.starJackpot' });
    } else {
      addScore(230);
      emitLabel('label.starLine', 230, 254, 175);
      game.frameEvents.push({ kind: 'chime', step: ts.constellationLines });
    }
  } else if (ev.kind === 'ramp' && (ev.id === 'orreryRamp' || ev.id === 'cometRamp')) {
    if (ts.telescopeJackpotTimer > 0) {
      const pts = Math.round(ts.jackpotValue * 0.52);
      ts.telescopeJackpotTimer = 0;
      ts.jackpotsScored++;
      addScore(pts);
      emitLabel('label.telescopeJackpot', pts, 254, 290, true);
      game.frameEvents.push({ kind: 'jackpot' });
      enqueueAtlasOccasional(ts, { char: 'joris', textKey: 'cameo.atlas.telescopeJackpot' });
    } else if (ev.id === 'orreryRamp') {
      addScore(320);
      emitLabel('label.orreryRamp', 320, 170, 290);
      game.frameEvents.push({ kind: 'chime', step: 3 });
    } else {
      addScore(355);
      emitLabel('label.cometRamp', 355, 350, 290);
      game.frameEvents.push({ kind: 'chime', step: 3 });
    }
    // Dome open: the Orrery Ramp carries the ball up into the Great Orrery
    if (ev.id === 'orreryRamp') tryEnterOrrery(game, ev, emitLabel);
  } else if (ev.kind === 'target' && ev.bank === 'lens') {
    addScore(84);
    ts.lensLit[ev.id] = true;
    if (ts.lensLit.A1 && ts.lensLit.A2) {
      ts.spinnerValue = Math.min(62, ts.spinnerValue + 12);
      addScore(230);
      emitLabel('label.spinnerBoost', 230, 380, 540);
      ts.lensLit.A1 = false;
      ts.lensLit.A2 = false;
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'astrolabe') {
    addScore(110);
    const dt = game.world.dropTargets;
    if (dt.T1 && dt.T2 && dt.T3) {
      addScore(320);
      ts.dropResetTimer = 0.7;
      emitLabel('label.astrolabeBonus', 320, 120, 470);
    }
  }
}
