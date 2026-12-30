// Table 1: Lantern Festival (nl: Lantaarnfeest)
// Theme: River at night, paper lanterns, warm amber and deep blue.
// Signature mechanic: Lantern Side Saucer Lock & 3-ball Festival Multiball with growing ramp jackpot,
// ~10 s multiball ball saver, and a 3-bank drop target that lights the lock faster.
// Unique layout: Long left-to-right arched Bridge Ramp crossing over the upper river into the right inlane,
// 3 centred top lanes, staggered side target banks, and a right-side Lantern Saucer (no centre scoop).

// Story (round 11): one night a year a small river town lights paper lanterns. Lina, a young lantern maker,
// and old Bram the ferryman carry them from the reeds, over the old bridge, through the lock, to the
// Grand River Parade, while a grey heron watches from the reeds (the narrator gives it the odd dry line).
// Top side: orbits and completed top lanes hang paper lanterns on the lantern line; 3 hung lanterns light
// "To the workshop": the next Bridge Ramp or orbit opens the second board "Lina's Workshop".

import {
  buildTableGeo,
  buildMiniBoardGeo,
  sampleCubic,
  CAMEO_DURATION,
  createCameoState,
  enqueueCameo,
  stepCameo,
  stepLateCatch,
} from './common.js';
import { STEP, XC } from '../physics.js';

export { CAMEO_DURATION };

// 6 river stage backgrounds: rank 1..5 -> stage 1..5, Grand River Parade finale -> stage 6
export const LANTERN_STAGE_BGS = Object.freeze([
  'img/lantern/bg-lantern-1-reeds.webp',
  'img/lantern/bg-lantern-2-bridge.webp',
  'img/lantern/bg-lantern-3-willows.webp',
  'img/lantern/bg-lantern-4-lock.webp',
  'img/lantern/bg-lantern-5-harbour.webp',
  'img/lantern/bg-lantern-6-parade.webp',
]);

// 3 story character oval portraits (transparent corners)
export const LANTERN_CHAR_PORTRAITS = Object.freeze({
  lina: 'img/lantern/char-lina.webp',
  bram: 'img/lantern/char-bram.webp',
  heron: 'img/lantern/char-heron.webp',
});

// 4 on-board keyed sprites
export const LANTERN_SPRITES = Object.freeze({
  ferry: 'img/lantern/sprite-lantern-ferry.webp',
  heron: 'img/lantern/sprite-lantern-heron.webp',
  paper: 'img/lantern/sprite-lantern-paper.webp',
  lina: 'img/lantern/sprite-lantern-lina.webp',
});

// Top-side "lantern line" -> "To the workshop" -> "Lina's Workshop" second board
export const LINE_LANTERNS_REQUIRED = 3; // orbits / completed top lanes hang lanterns; 3 light the first visit
export const LINE_LANTERNS_STEP = 2; // each later visit needs 2 more (3, 5, 7, 9), like the classics' climbs
export const LINE_LANTERNS_MAX = 9;
export const WORKSHOP_REENTRY_COOL_S = 40; // the line rests about as long as a visit lasts before it fills again
export const WORKSHOP_DURATION_S = 38; // seconds to finish 3 of 4 tasks
export const WORKSHOP_TASKS_REQUIRED = 3; // any 3 of Fold, Paint, Candle, Hang
export const WORKSHOP_FOLD_HITS = 2; // 2 of 3 paper drop targets fold the paper (3rd clears the bank for a bonus)
export const WORKSHOP_HANG_HITS = 3; // 3 lantern-frame bumper hits hang the finished lanterns
export const WORKSHOP_COMPLETE_BONUS = 1800;
export const WORKSHOP_FOLD_IDS = Object.freeze(['WF1', 'WF2', 'WF3']);
export const WORKSHOP_PAINT_IDS = Object.freeze(['WP1', 'WP2']);
export const WORKSHOP_CANDLE_ID = 'wsCandle';
export const WORKSHOP_FEED = Object.freeze({ x: 130, y: 196, vx: 150, vy: 110 });
// Deterministic return down the reed-side (left) inlane onto the left flipper. (A right-inlane return, the Bridge
// Ramp's drop point, fed the right flipper every visit and pulled the classic outlane share below 40%.)
export const WORKSHOP_EXIT_KICK = Object.freeze({ x: 86, y: 728, vx: 0, vy: 340 });
export const WORKSHOP_LATE_CATCHES = 2; // Bram fishes out a ball lost just after a flipper press, twice per visit
export const WORKSHOP_HOLD_FALLBACK = Object.freeze({ x: 390, y: 350 });
export const STORY_LINE_COOL_S = 25; // occasional signature-moment lines: at most one per 25 s of real play

/** Map Lantern Festival's mission progression to one of the 6 river stage backgrounds (0..5). */
export function getLanternBackgroundStage(missions) {
  if (!missions) return 0;
  if (missions.phase === 'finale') return 5;
  return Math.max(0, Math.min(4, missions.rankIndex | 0));
}

/** Queue a Lantern Festival story cameo (one at a time, deduplicated & bounded). */
export function enqueueLanternCameo(ts, spec) {
  if (!ts || !ts.cameo) return;
  enqueueCameo(ts.cameo, { char: 'lina', ...spec });
}

/** Queue an occasional signature-moment line, rate-limited to one per STORY_LINE_COOL_S of real play. */
function enqueueStoryLine(ts, spec) {
  if (!ts || !ts.cameo || ts.storyLineCool > 0) return false;
  if (ts.cameo.active || ts.cameo.queue.length > 0) return false;
  ts.storyLineCool = STORY_LINE_COOL_S;
  enqueueLanternCameo(ts, spec);
  return true;
}

// Rank-start cameos (rank 1 is covered by the game-start line and the parade-end line)
const RANK_CAMEOS = Object.freeze({
  1: Object.freeze({ char: 'bram', textKey: 'cameo.lantern.rank2' }),
  2: Object.freeze({ char: 'lina', textKey: 'cameo.lantern.rank3' }),
  3: Object.freeze({ char: 'bram', textKey: 'cameo.lantern.rank4' }),
  4: Object.freeze({ char: 'lina', textKey: 'cameo.lantern.rank5' }),
});

function makeBridgeRampPts() {
  // Long left-to-right arched bridge crossing cleanly BELOW the upper-right bumpers and CLEAR of the side saucer:
  // Enters at [214, 398] aligned up-left for clean right-flipper shots (leaving left orbit wide open for >= 3 windows),
  // crests at [254, 344] -> [356, 342] -> [438, 368] (below bumper cluster y<=317),
  // sweeps past the right of the side saucer (x=446, left rail 424 > saucer right edge 417),
  // and glides cleanly down into the right inlane [422, 728].
  const up = sampleCubic([214, 398], [206, 368], [220, 346], [264, 344], 10);
  const cross = sampleCubic([264, 344], [336, 342], [412, 346], [442, 386], 12);
  const down = sampleCubic([442, 386], [448, 494], [434, 610], [422, 728], 12);
  return [...up, ...cross.slice(1), ...down.slice(1)];
}

export const LANTERN_TABLE = {
  id: 'lantern',
  nameKey: 'table.lantern.name',
  taglineKey: 'table.lantern.tagline',
  mechanicKey: 'table.lantern.mechanic',
  coverImg: 'img/cover-lantern.webp',
  fieldImg: 'img/field-lantern-2.webp',
  fieldImgFallback: 'img/field-lantern.webp',
  gravityMult: 1.0,
  bumperKick: 760,
  slingKick: 700,
  skillBands: Object.freeze([
    Object.freeze([0.15, 0.31]), // lane 2 (right)
    Object.freeze([0.32, 0.56]), // lane 1 (middle)
    Object.freeze([0.57, 0.80]), // lane 0 (left)
  ]),
  palette: {
    bgTop: '#0f1c33',
    bgMid: '#172b48',
    bgBot: '#101f36',
    vignette: 'rgba(8, 14, 26, 0.44)',
    wood: '#4d3224',
    woodEdge: '#9e6b43',
    wall: '#c7975c',
    wallHighlight: '#f0cf96',
    rail: '#d9a45b',
    railGlow: '#ffd37c',
    bumperA: '#e88b3a',
    bumperB: '#f4b558',
    bumperC: '#d95b43',
    accent: '#f4b558',
    accentSoft: 'rgba(244, 181, 88, 0.28)',
    warmGlow: '#ffe09e',
    targetLit: '#f7c56a',
    targetOff: '#6e5642',
    slingFill: '#243a59',
    apron: '#142238',
    flipper: '#f3dfb9',
    flipperRubber: '#d95b43',
    waterLine: 'rgba(130, 175, 220, 0.14)',
  },
  spec: {
    // 3 centred top lanes
    topLanes: {
      xs: [178, 228, 278, 328],
      y0s: [150, 162, 174, 186],
      y1: 222,
      sensorY: 202,
    },
    // Classic medium flippers balanced by permanent brass/amber rubber centre post
    flippers: { pivotX: 147, pivotY: 868, len: 86.5, rest: 0.54, up: -0.40, omegaUp: 38, alphaUp: 6900, transfer: 0.582 },
    // Medium straight inlanes, >= 31 u outlane channel (63.6 - 2.8 - 28 = 32.8 u; post clearance 32.1 u)
    inlane: { topY: 662, midY: 814, endX: 138, endY: 850, curved: false, outX: 63.6, guideT: 2.8, postR: 3.5, postE: 0.14 },
    sling: { a: [116, 682], b: [116, 756], c: [163, 784], upTilt: 0.90, rounded: false },
    apron: { leftPts: [[22, 854], [172, 980]] },
    // Compact upper-left orbit shoulder & upper-right deflector
    walls: [
      { a: [164, 186], b: [162, 224], kind: 'guide', t: 5, e: 0.45 },
      { a: [374, 206], b: [376, 246], kind: 'guide', t: 5, e: 0.42 },
    ],
    // Upper guide posts + outer-wall outlane rubber guard posts + permanent amber rubber centre post (33 u side clearance)
    posts: [
      [164, 186, 6.5],
      [162, 224, 6.5],
      [374, 206, 6.5],
      [376, 246, 6.5],
      [38.0, 592, 7.5, 0.25],
      [470.0, 592, 7.5, 0.25],
      [32.1, 624, 7.5, 0.35],
      [475.9, 624, 7.5, 0.35],
      { id: 'centre-post', x: 254, y: 938, r: 5.5, e: 0.58 },
    ],
    // 3 paper-lantern bumpers clustered in the upper right (x > 300), cleanly above the Bridge Ramp arc
    bumpers: [
      { x: 304, y: 246, r: 19, kick: 760 },
      { x: 336, y: 266, r: 19, kick: 760 },
      { x: 308, y: 298, r: 19, kick: 740 },
    ],
    // River stand-up targets positioned HIGHER on the left wall
    standTargets: [
      { id: 'L1', bank: 'river', a: [40, 392], b: [34, 434] },
      { id: 'L2', bank: 'river', a: [38, 444], b: [32, 486] },
    ],
    // Drop-target bank of 3 flush along the right wall (placed above right deflector so kickback rises cleanly)
    dropTargets: [
      { id: 'D1', bank: 'lockBank', a: [472, 418], b: [476, 450] },
      { id: 'D2', bank: 'lockBank', a: [473, 456], b: [477, 488] },
      { id: 'D3', bank: 'lockBank', a: [474, 494], b: [478, 526] },
    ],
    // Side Lantern Saucer (no centre scoop!) cleanly clear of the Bridge Ramp and reachable from left flipper;
    // kicks out angled down-left toward the left flipper with re-capture cooldown (no loops, no drain feed)
    scoops: [
      {
        id: 'lanternLock',
        x: 394,
        y: 448,
        r: 19,
        holdTime: 0.85,
        ejectVx: -275,
        ejectVy: 215,
      },
    ],
    spinners: [],
    ramps: [
      {
        id: 'bridgeRamp',
        pts: makeBridgeRampPts(),
        halfWidth: 27.5,
        apex: 0.34,
        minSpeed: 205,
        returnSpeed: 540,
        exitVx: 0,
        exitVy: 340,
      },
    ],
  },
  // Visual lantern positions on the upper playfield backboard
  lanterns: [
    { x: 186, y: 108 },
    { x: 254, y: 94 },
    { x: 322, y: 108 },
  ],
};

// --- "LINA'S WORKSHOP" SECOND BOARD (reuses the exact main lower flippers, zero outlanes) ---
export const WORKSHOP_SPEC = Object.freeze({
  arch: Object.freeze({ cx: XC, cy: 320, r: 232 }),
  // Inlane funnel ends exactly where the main inlanes end (pivot x 147 - 9) so the ball always reaches the flipper
  funnel: Object.freeze({ startY: 756, endX: 138, endY: 850, guideT: 3.2 }),
  apron: Object.freeze({ leftPts: Object.freeze([[22, 756], [108, 902], [170, 980]]) }),
  // Two brass hooks framing the candle saucer under the roof beam
  posts: Object.freeze([
    Object.freeze([166, 210, 7.0, 0.42, 'ws-hook-l']),
    Object.freeze([342, 210, 7.0, 0.42, 'ws-hook-r']),
  ]),
  // Hang the lanterns: two lantern-frame bumpers on the right bench (>= 44 u apart, >= 71 u from the wall)
  bumpers: Object.freeze([
    Object.freeze({ x: 390, y: 404, r: 19.0, kick: 660 }),
    Object.freeze({ x: 390, y: 486, r: 19.0, kick: 660 }),
  ]),
  // Fold the paper: 3 drop targets flush along the left workbench (zero trap gap behind)
  dropTargets: Object.freeze([
    Object.freeze({ id: 'WF1', bank: 'wsFold', a: Object.freeze([42, 356]), b: Object.freeze([39, 396]) }),
    Object.freeze({ id: 'WF2', bank: 'wsFold', a: Object.freeze([39, 404]), b: Object.freeze([36, 444]) }),
    Object.freeze({ id: 'WF3', bank: 'wsFold', a: Object.freeze([36, 452]), b: Object.freeze([33, 492]) }),
  ]),
  // Paint the panes: 2 steeply angled paint-pot stand-ups either side of the centre lane (no balance point)
  standTargets: Object.freeze([
    Object.freeze({ id: 'WP1', bank: 'wsPaint', a: Object.freeze([180, 340]), b: Object.freeze([212, 314]) }),
    Object.freeze({ id: 'WP2', bank: 'wsPaint', a: Object.freeze([296, 314]), b: Object.freeze([328, 340]) }),
  ]),
  // Light the candle: saucer at the top centre under the roof beam
  scoops: Object.freeze([
    Object.freeze({ id: WORKSHOP_CANDLE_ID, x: XC, y: 210, r: 26, holdTime: 0.5, ejectVx: 130, ejectVy: 340 }),
  ]),
});

let cachedWorkshopGeo = null;
let cachedWorkshopFlippers = null;
export function buildLanternWorkshopGeo(mainFlippers = LANTERN_TABLE.spec.flippers) {
  if (cachedWorkshopGeo && cachedWorkshopFlippers === mainFlippers) return cachedWorkshopGeo;
  cachedWorkshopFlippers = mainFlippers;
  cachedWorkshopGeo = buildMiniBoardGeo(WORKSHOP_SPEC, mainFlippers);
  return cachedWorkshopGeo;
}

export function countWorkshopTasksDone(st) {
  if (!st) return 0;
  return (st.foldDone ? 1 : 0) + (st.paintDone ? 1 : 0) + (st.candleDone ? 1 : 0) + (st.hangDone ? 1 : 0);
}

function checkWorkshopCompletion(game, mb, addScore, emitLabel) {
  const st = mb.state;
  if (st.completed || countWorkshopTasksDone(st) < WORKSHOP_TASKS_REQUIRED) return false;
  st.completed = true;
  addScore(WORKSHOP_COMPLETE_BONUS);
  emitLabel('label.workshopComplete', WORKSHOP_COMPLETE_BONUS, XC, 320, true);
  game.frameEvents.push({ kind: 'jackpot' });
  game.exitMiniBoard('complete');
  return true;
}

// Mission event a finished workshop adds to the active rank (River Reeds, Bridge Crossing, Lantern Sweep,
// Light the Lock); Lantern Gathering stays a pure Lantern Saucer rank.
const WORKSHOP_RANK_EVENTS = Object.freeze([
  Object.freeze({ kind: 'target', id: 'L1', bank: 'river' }),
  Object.freeze({ kind: 'ramp', id: 'bridgeRamp' }),
  Object.freeze({ kind: 'orbit', side: 'left' }),
  Object.freeze({ kind: 'laneLit', index: 1 }),
]);

LANTERN_TABLE.miniBoards = Object.freeze({
  workshop: Object.freeze({
    id: 'workshop',
    spec: WORKSHOP_SPEC,
    bg: 'img/lantern/mini-lantern-workshop.webp',
    durationS: WORKSHOP_DURATION_S,
    titleKey: 'mini.lantern.workshop.title',
    goalKey: 'mini.lantern.workshop.goal',
    holdDuration: 0.65,
    exitHoldDuration: 0.6,
    returnBallSaveS: 2.5,
    feed: WORKSHOP_FEED,
    exitKick: WORKSHOP_EXIT_KICK,
    buildGeo: (mainFlippers) => buildLanternWorkshopGeo(mainFlippers || LANTERN_TABLE.spec.flippers),
    createState: () => ({
      foldDone: false,
      foldHits: 0,
      foldBanks: 0,
      foldResetTimer: 0,
      paintDone: false,
      paintWP1: false,
      paintWP2: false,
      candleDone: false,
      candleHolds: 0,
      candleEjectSign: 1,
      hangDone: false,
      hangHits: 0,
      completed: false,
    }),
    formatGoal: (mb, lang, translateFn) => {
      const doneCount = Math.min(WORKSHOP_TASKS_REQUIRED, countWorkshopTasksDone(mb.state));
      return `${translateFn(lang, 'mini.lantern.workshop.goal')} (${doneCount}/${WORKSHOP_TASKS_REQUIRED})`;
    },
    onEnter: (game) => {
      const ts = game.tableState;
      ts.workshopEntries = (ts.workshopEntries || 0) + 1;
      enqueueLanternCameo(ts, { char: 'lina', textKey: 'cameo.lantern.workshopEnter' });
    },
    step: (game, mb, events, input) => {
      const st = mb.state;
      stepLateCatch(game, mb, input, events, {
        catches: WORKSHOP_LATE_CATCHES,
        feed: WORKSHOP_FEED,
        labelKey: 'label.workshopCatch',
      });
      // 1. Put the folded paper back after a full bank
      if (st.foldResetTimer > 0) {
        st.foldResetTimer = Math.max(0, st.foldResetTimer - STEP);
        if (st.foldResetTimer === 0) {
          for (const id of WORKSHOP_FOLD_IDS) game.world.dropTargets[id] = false;
        }
      }
      // 2. Eject the ball from the candle saucer, alternating down-left / down-right
      for (let i = 0; i < game.world.balls.length; i++) {
        const b = game.world.balls[i];
        if (b.scoopId !== WORKSHOP_CANDLE_ID) continue;
        const sc = game.world.geo.scoops[0];
        b.scoopTimer -= STEP;
        if (b.scoopTimer <= 0) {
          const sign = st.candleEjectSign || 1;
          st.candleEjectSign = -sign;
          const vx = sc.ejectVx * sign + (game.rand() - 0.5) * 32;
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
        addScore(90);
        st.hangHits++;
        if (!st.hangDone && st.hangHits >= WORKSHOP_HANG_HITS) {
          st.hangDone = true;
          addScore(450);
          emitLabel('label.workshopHang', 450, 360, 444, true);
          game.frameEvents.push({ kind: 'chime', step: 3 });
          checkWorkshopCompletion(game, mb, addScore, emitLabel);
        }
      } else if (ev.kind === 'dropTarget' && ev.bank === 'wsFold') {
        addScore(180);
        st.foldHits++;
        const allDown = WORKSHOP_FOLD_IDS.every((id) => game.world.dropTargets[id]);
        if (allDown) {
          st.foldBanks++;
          st.foldResetTimer = 0.85;
          addScore(650);
          emitLabel('label.workshopFold', 650, 124, 424, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          if (!st.foldDone) {
            st.foldDone = true;
            checkWorkshopCompletion(game, mb, addScore, emitLabel);
          }
        } else if (!st.foldDone && st.foldHits >= WORKSHOP_FOLD_HITS) {
          st.foldDone = true;
          addScore(420);
          emitLabel('label.workshopFold', 420, 124, 424, true);
          game.frameEvents.push({ kind: 'chime', step: 3 });
          checkWorkshopCompletion(game, mb, addScore, emitLabel);
        }
      } else if (ev.kind === 'target' && ev.bank === 'wsPaint') {
        addScore(160);
        if (ev.id === 'WP1') st.paintWP1 = true;
        if (ev.id === 'WP2') st.paintWP2 = true;
        if (!st.paintDone && st.paintWP1 && st.paintWP2) {
          st.paintDone = true;
          addScore(450);
          emitLabel('label.workshopPaint', 450, XC, 372, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          checkWorkshopCompletion(game, mb, addScore, emitLabel);
        }
      } else if (ev.kind === 'scoop' && ev.id === WORKSHOP_CANDLE_ID) {
        st.candleHolds++;
        if (!st.candleDone) {
          st.candleDone = true;
          addScore(550);
          emitLabel('label.workshopCandle', 550, XC, 262, true);
          game.frameEvents.push({ kind: 'chime', step: 5 });
          checkWorkshopCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(280);
          emitLabel('label.workshopCandle', 280, XC, 262);
          game.frameEvents.push({ kind: 'chime', step: 3 });
        }
      }
    },
    onExit: (game, mb, reason, addScore, emitLabel) => {
      const ts = game.tableState;
      ts.workshopCool = WORKSHOP_REENTRY_COOL_S;
      if (reason === 'complete') {
        ts.workshopCompletions = (ts.workshopCompletions || 0) + 1;
        ts.ferryCargo = 1;
        enqueueLanternCameo(ts, {
          char: 'lina',
          chars: ['lina', 'bram', 'heron'],
          textKey: 'cameo.lantern.workshopComplete',
        });
        // A finished string of lanterns also lights one lantern toward Festival Multiball
        if (!ts.multiball && !game.isTableMultiballBlocked() && ts.lanternsLit < 2) {
          ts.lanternsLit++;
          emitLabel('label.lanternLit', 0, 390, 560);
        }
        // ... and carries the current rank one step (ranks 1-4; rank 5 stays a Lantern Saucer rank)
        const ms = game.missions;
        if (ms && ms.phase === 'active' && ms.rankIndex >= 0 && ms.rankIndex < WORKSHOP_RANK_EVENTS.length) {
          game.notifyMissionEvent(WORKSHOP_RANK_EVENTS[ms.rankIndex]);
        }
      } else if (reason === 'timer') {
        enqueueLanternCameo(ts, { char: 'bram', textKey: 'cameo.lantern.workshopTimer' });
      } else {
        enqueueLanternCameo(ts, { char: 'heron', textKey: 'cameo.lantern.workshopDrain' });
      }
    },
  }),
});

export function buildLanternGeo() {
  return buildTableGeo(LANTERN_TABLE.spec);
}

export function createLanternState() {
  return {
    lanternsLit: 0, // 0..3; reaching 3 starts 3-ball Festival Multiball
    multiball: false,
    jackpotValue: 1000,
    jackpotsScored: 0,
    multiballSaverLeft: 0,
    riverLit: { L1: false, L2: false },
    dropResetTimer: 0,
    lockBoosted: false, // completing drop bank lights a lantern / accelerates lock
    kickbackLit: false, // earned outlane kickback (lit ONLY by completing river targets bank L1+L2)
    kickbackTimer: 0,

    // Top-side lantern line -> "To the workshop" -> Lina's Workshop second board
    lineLanterns: 0, // paper lanterns hung on the line toward getLineLanternsNeeded()
    lanternsHung: 0, // total hung this game (visual: Bram's ferry carries one downriver each time)
    workshopLit: false,
    workshopCool: 0,
    workshopEntries: 0,
    workshopCompletions: 0,
    ferryCargo: 0, // 1 -> 0 visual timer: a lantern rides on Bram's ferry

    // Story cameo queue (Lina opens the night) & story-progress tracking for rank/finale cameos
    cameo: createCameoState({ char: 'lina', textKey: 'cameo.lantern.start', duration: CAMEO_DURATION }),
    storyLineCool: 0,
    seenPhase: null,
    seenRank: 0,
  };
}

/** Story cameos at rank starts, finale start and parade end (watched from the mission state, no game.js hooks). */
function trackStoryProgress(game, ts) {
  const ms = game.missions;
  if (!ms) return;
  if (ts.seenPhase === null) {
    ts.seenPhase = ms.phase;
    ts.seenRank = ms.rankIndex;
    return;
  }
  if (ms.phase === ts.seenPhase && ms.rankIndex === ts.seenRank) return;
  if (ms.phase === 'finale' && ts.seenPhase !== 'finale') {
    enqueueLanternCameo(ts, { char: 'bram', textKey: 'cameo.lantern.finaleStart' });
  } else if (ts.seenPhase === 'finale' && ms.phase !== 'finale') {
    const won = !!(ms.lastFinaleSummary && ms.lastFinaleSummary.jackpots > 0);
    enqueueLanternCameo(ts, {
      char: won ? 'lina' : 'bram',
      chars: won ? ['lina', 'bram', 'heron'] : null,
      textKey: won ? 'cameo.lantern.finaleWon' : 'cameo.lantern.finaleEnd',
    });
  } else if (ms.phase === 'active' && RANK_CAMEOS[ms.rankIndex] && ms.rankIndex !== ts.seenRank) {
    enqueueLanternCameo(ts, RANK_CAMEOS[ms.rankIndex]);
  }
  ts.seenPhase = ms.phase;
  ts.seenRank = ms.rankIndex;
}

/** Lanterns needed on the line for the next workshop visit (3 for the first, then +2 per visit, max 9). */
export function getLineLanternsNeeded(ts) {
  const entries = (ts && ts.workshopEntries) || 0;
  return Math.min(LINE_LANTERNS_MAX, LINE_LANTERNS_REQUIRED + LINE_LANTERNS_STEP * entries);
}

/** Hang one paper lantern on the top-side lantern line (orbit or completed top lanes); 3 light the workshop. */
function hangLantern(game, addScore, emitLabel) {
  const ts = game.tableState;
  if (game.miniBoard || game.deferredMiniBoard || ts.workshopLit || ts.workshopCool > 0) return;
  const need = getLineLanternsNeeded(ts);
  ts.lineLanterns = Math.min(need, ts.lineLanterns + 1);
  ts.lanternsHung++;
  ts.ferryCargo = 1;
  addScore(150);
  if (ts.lineLanterns >= need) {
    ts.workshopLit = true;
    addScore(200);
    emitLabel('label.workshopLit', 200, XC, 150, true);
    game.frameEvents.push({ kind: 'chime', step: 4 });
    enqueueLanternCameo(ts, { char: 'lina', textKey: 'cameo.lantern.workshopLit' });
  } else {
    emitLabel('label.lanternHung', 150, XC, 150);
    game.frameEvents.push({ kind: 'chime', step: Math.min(5, ts.lineLanterns) });
  }
}

/** Shoot the lit Bridge Ramp or an orbit: enter Lina's Workshop (or defer it while multiball / the parade runs). */
function tryEnterWorkshop(game, ev, emitLabel) {
  const ts = game.tableState;
  if (!ts.workshopLit || game.miniBoard || game.deferredMiniBoard) return;
  const holdPos =
    Number.isFinite(ev.x) && Number.isFinite(ev.y) ? { x: ev.x, y: ev.y } : { ...WORKSHOP_HOLD_FALLBACK };
  const res = game.enterMiniBoard('workshop', { holdPos, ballId: ev.ballId, exitKick: WORKSHOP_EXIT_KICK });
  if (res === 'entering' || res === 'deferred') {
    ts.workshopLit = false;
    ts.lineLanterns = 0;
    if (res === 'entering') {
      emitLabel('label.toWorkshop', 0, holdPos.x, Math.max(150, holdPos.y + 24), true);
    }
  }
}

export function stepLanternTable(game, events) {
  const ts = game.tableState;
  const isRealPlay = game.phase === 'playing' && !game.tilted;

  // Story: cameo queue, rank/finale cameos, occasional-line cooldown, workshop re-entry pause, ferry cargo
  if (game.phase !== 'gameover') stepCameo(ts.cameo, STEP);
  trackStoryProgress(game, ts);
  if (isRealPlay) {
    if (ts.storyLineCool > 0) ts.storyLineCool = Math.max(0, ts.storyLineCool - STEP);
    if (ts.workshopCool > 0) ts.workshopCool = Math.max(0, ts.workshopCool - STEP);
  }
  if (ts.ferryCargo > 0) ts.ferryCargo = Math.max(0, ts.ferryCargo - STEP / 9);

  if (ts.kickbackTimer > 0) {
    ts.kickbackTimer = Math.max(0, ts.kickbackTimer - STEP);
    if (ts.kickbackTimer === 0) ts.kickbackLit = false;
  }

  // Sync earned outlane kickback to physics world (Classic mode; saves either outlane once when lit)
  game.world.outlaneSaveY = 776;
  const kbActive = !game.world.outlaneSaver && ts.kickbackLit;
  game.world.outlaneSaveLeft = kbActive;
  game.world.outlaneSaveRight = kbActive;

  // Multiball ball saver countdown
  if (ts.multiballSaverLeft > 0) {
    ts.multiballSaverLeft = Math.max(0, ts.multiballSaverLeft - STEP);
  }

  // End multiball state when down to 1 active ball
  if (ts.multiball && game.world.balls.length <= 1 && game.pendingLaunches === 0) {
    ts.multiball = false;
    ts.lanternsLit = 0;
    ts.jackpotValue = 1000;
  }

  // Reset drop target bank after a brief pause
  if (ts.dropResetTimer > 0) {
    ts.dropResetTimer -= STEP;
    if (ts.dropResetTimer <= 0) {
      game.world.dropTargets.D1 = false;
      game.world.dropTargets.D2 = false;
      game.world.dropTargets.D3 = false;
      events.push({ kind: 'dropBankReset', bank: 'lockBank' });
    }
  }

  // Auto-eject any ball held in the side lantern saucer at an angle with re-capture cooldown (no loops)
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.scoopId === 'lanternLock') {
      b.scoopTimer -= STEP;
      if (b.scoopTimer <= 0) {
        const sc = game.world.geo.scoops[0];
        const mag = Math.hypot(sc.ejectVx, sc.ejectVy) || 1;
        const ux = sc.ejectVx / mag;
        const uy = sc.ejectVy / mag;
        b.scoopId = null;
        b.scoopCool = game.world.time + 1.35;
        delete game.world.scoopBusy[sc.id];
        b.x = sc.x + ux * (sc.r + 6);
        b.y = sc.y + uy * (sc.r + 6);
        b.vx = sc.ejectVx + (game.rand() - 0.5) * 44;
        b.vy = sc.ejectVy + (game.rand() - 0.5) * 32;
        events.push({ kind: 'scoopEject', id: sc.id, x: sc.x, y: sc.y });
      }
    }
  }
}

export function onLanternEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(150);
  } else if (ev.kind === 'sling') {
    addScore(98);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.kickbackLit = false;
    ts.kickbackTimer = 0;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(390);
    emitLabel('label.kickback', 390, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'target' && ev.bank === 'river') {
    addScore(370);
    ts.riverLit[ev.id] = true;
    if (ts.riverLit.L1 && ts.riverLit.L2) {
      addScore(1100);
      const newlyLit = !ts.kickbackLit;
      ts.kickbackLit = true;
      ts.kickbackTimer = 13.5;
      emitLabel(newlyLit ? 'label.kickbackLit' : 'label.riverBonus', 1100, 120, 440);
      enqueueStoryLine(ts, { char: 'heron', textKey: 'cameo.lantern.heronReeds' });
      ts.riverLit.L1 = false;
      ts.riverLit.L2 = false;
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'lockBank') {
    addScore(440);
    const dt = game.world.dropTargets;
    if (dt.D1 && dt.D2 && dt.D3) {
      addScore(1260);
      ts.dropResetTimer = 0.7;
      // Drop-target bank of 3 lights the lock faster (and arms a boosted lock at 2 lanterns)!
      if (game.isTableMultiballBlocked()) {
        if (ts.multiball) ts.jackpotValue += 500;
        emitLabel(ts.multiball ? 'label.jackpot' : 'label.lanternBonus', 1260, 390, 560);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      } else if (!ts.multiball && ts.lanternsLit < 2) {
        ts.lanternsLit++;
        emitLabel('label.lanternLit', 1260, 390, 560);
        game.frameEvents.push({ kind: 'chime', step: ts.lanternsLit });
      } else if (!ts.multiball) {
        ts.lockBoosted = true;
        emitLabel('label.lockReady', 1260, 390, 560);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      } else {
        ts.jackpotValue += 500;
        emitLabel('label.jackpot', 1260, 390, 560);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      }
    }
  } else if (ev.kind === 'scoop' && ev.id === 'lanternLock') {
    if (game.isTableMultiballBlocked()) {
      addScore(900);
    } else if (ts.multiball) {
      addScore(900);
      emitLabel('label.lanternBonus', 900, ev.x - 20, ev.y - 24);
    } else {
      ts.lanternsLit = Math.min(3, ts.lanternsLit + 1);
      addScore(980);
      game.frameEvents.push({ kind: 'chime', step: ts.lanternsLit });
      if (ts.lanternsLit >= 3) {
        // Start 3-ball Festival Multiball! Boosted lock starts jackpot higher + extra bonus.
        const boost = ts.lockBoosted ? 500 : 0;
        ts.multiball = true;
        ts.jackpotValue = 1000 + boost;
        ts.multiballSaverLeft = 10.0; // ~10 s multiball ball saver
        ts.lockBoosted = false;
        const needed = Math.max(0, 3 - (game.world.balls.length + game.pendingLaunches));
        game.queueMultiball(needed);
        addScore(2450 + boost);
        emitLabel('label.multiball', 2450 + boost, 254, 340);
        game.frameEvents.push({ kind: 'multiballStart' });
        enqueueLanternCameo(ts, { char: 'bram', textKey: 'cameo.lantern.festival' });
      } else {
        emitLabel('label.lanternLocked', 980, ev.x - 20, ev.y - 26);
        if (ts.lanternsLit === 2) enqueueStoryLine(ts, { char: 'heron', textKey: 'cameo.lantern.heronCount' });
      }
    }
  } else if (ev.kind === 'ramp' && ev.id === 'bridgeRamp') {
    if (ts.multiball) {
      const pts = ts.jackpotValue;
      addScore(pts);
      ts.jackpotsScored++;
      ts.jackpotValue += 500; // growing jackpot during multiball!
      emitLabel('label.jackpot', pts, 254, 290);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(1350);
      emitLabel('label.bridgeRamp', 1350, 240, 320);
      if (!ts.workshopLit) enqueueStoryLine(ts, { char: 'heron', textKey: 'cameo.lantern.heronBridge' });
    }
    tryEnterWorkshop(game, ev, emitLabel);
  } else if (ev.kind === 'orbit') {
    addScore(900);
    emitLabel('label.orbit', 900, 254, 150);
    if (ts.workshopLit) tryEnterWorkshop(game, ev, emitLabel);
    else hangLantern(game, addScore, emitLabel);
  } else if (ev.kind === 'lanesComplete') {
    hangLantern(game, addScore, emitLabel);
  }
}
