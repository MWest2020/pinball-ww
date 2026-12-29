// Table 5: Moby-Dick (nl: Moby Dick)
// Theme: Dawn on the open Atlantic — Herman Melville's 1851 novel (public domain).
// All-ages: awe at the sea; the white whale is grand, ancient and free (never hurt; rolls, spouts and swims on).
// Signature mechanic: The White Whale — a moving kinematic capsule (<= 60 u/s) travelling along a curved
// upper-middle sea lane, surfacing for ~6 s and sounding for ~6 s in real-play time only, adding its surface
// velocity on contact and keeping >= 2 ball widths clearance along its whole path.
// Also: Masthead Ramp & Crow's Nest sightings, Doubloon Jackpot on the centre mainmast (grows with whale hits),
// Gam Orbit with 8 ship flag inserts from the book (earned outlane save + extra ball/bonus), Lower the Boats
// left saucer (3 locks -> 3-ball Whaleboats Multiball), St Elmo's Fire corposant bumpers, Spouter-Inn targets,
// rope-and-whalebone lower third, and rising centre post during the Finale ball saver.

import {
  buildTableGeo,
  buildMiniBoardGeo,
  sampleCubic,
  sampleArc,
  CAMEO_DURATION,
  createCameoState,
  enqueueCameo,
  stepCameo,
} from './common.js';
import { STEP, R, XC, ARCH, closestOnSeg } from '../physics.js';

export { CAMEO_DURATION };
export const WHALE_SURFACE_TIME = 6.0; // seconds of real play surfaced
export const WHALE_SOUND_TIME = 6.0; // seconds of real play sounded (diving)
export const WHALE_RANK5_DIVE = 1.2; // brief dive after a Rank 5 hit so whale surfaces in a new place
export const WHALE_FINALE_DIVE = 1.4; // brief dive after a Finale hit so whale crosses from a fresh side
export const WHALE_MAX_SPEED = 60.0; // hard design ceiling (u/s)
export const WHALE_HALF_LEN = 43.0; // half segment length (total grand whale length 122 u)
export const WHALE_RADIUS = 18.0; // capsule radius (thickness 36 u -> ~122x36 u)
export const CHASE_COMBO_WINDOW = 8.0; // seconds per step in Gam -> Masthead/Lookout -> Whale combo
export const CHASE_COMBO_BONUS = 1400; // big bonus for completing the 3-shot upper sea chase combo

// Top-side "Climb the masthead" -> "On the Pequod's deck" mini-board constants
export const DECK_CLIMBS_REQUIRED = 3; // 3 Masthead Ramp / Lookout climbs light "Go on deck"
export const DECK_REENTRY_COOL_S = 20; // brief deck cooldown after returning aloft before next climbs charge
export const DECK_DURATION_S = 40; // seconds to complete 3 of 4 deck tasks
export const DECK_TASKS_REQUIRED = 3; // complete any 3 of 4 tasks (Wheel, Ropes, Try-Works, Doubloon)
export const DECK_ROPES_TASK_HITS = 2; // 2 rope drop targets complete the Ropes task (3rd clears bank for extra bonus)
export const DECK_TRYWORKS_HITS = 3; // 3 cold try-works bumper hits complete the Try-Works task
export const DECK_COMPLETE_BONUS = 1800; // big award on completing 3 of 4 deck tasks
export const DECK_ROPE_IDS = Object.freeze(['RP1', 'RP2', 'RP3']);
export const DECK_DOUBLOON_ID = 'deckDoubloon';
export const DECK_FEED = Object.freeze({ x: 118, y: 178, vx: 165, vy: 95 });
export const DECK_EXIT_KICK = Object.freeze({ x: 414, y: 668, vx: 0, vy: 320 }); // deterministic return into right inlane

// 6 whaling-era marine oil stage backgrounds (one per story rank + calm sea Finale)
export const MOBY_STAGE_BGS = Object.freeze([
  'img/moby/bg-moby-1-nantucket.webp',
  'img/moby/bg-moby-2-quarterdeck.webp',
  'img/moby/bg-moby-3-gam.webp',
  'img/moby/bg-moby-4-typhoon.webp',
  'img/moby/bg-moby-5-chase.webp',
  'img/moby/bg-moby-6-calm.webp',
]);

// 3 story character oval portraits (transparent corners)
export const MOBY_CHAR_PORTRAITS = Object.freeze({
  ishmael: 'img/moby/char-ishmael.webp',
  queequeg: 'img/moby/char-queequeg.webp',
  ahab: 'img/moby/char-ahab.webp',
});

// 10 on-board transparent marine-oil & whaling-engraving sprites (8 main board + 2 Pequod deck)
export const MOBY_SPRITES = Object.freeze({
  whaleSurface: 'img/moby/sprite-whale-surface.webp',
  whaleRoll: 'img/moby/sprite-whale-roll.webp',
  whaleFlukes: 'img/moby/sprite-whale-flukes.webp',
  whaleBreach: 'img/moby/sprite-whale-breach.webp',
  pequod: 'img/moby/sprite-pequod.webp',
  whaleboat: 'img/moby/sprite-whaleboat.webp',
  doubloon: 'img/moby/sprite-doubloon.webp',
  spout: 'img/moby/sprite-spout.webp',
  wheel: 'img/moby/sprite-moby-wheel.webp',
  starbuck: 'img/moby/sprite-moby-starbuck.webp',
});

/** Map Moby-Dick's mission progression to one of the 6 marine-oil stage backgrounds (0..5). */
export function getMobyBackgroundStage(missions) {
  if (!missions) return 0;
  if (missions.phase === 'finale') return 5;
  return Math.max(0, Math.min(4, missions.rankIndex | 0));
}

/** Shared helper for whether Moby-Dick's Masthead Lookout lane insert & arrow are lit. */
export function isMobyLookoutLit(ts, ms) {
  if (!ts) return false;
  if (ts.goOnDeckLit || ts.chaseComboStep === 1) return true;
  return !!(ms && ms.phase === 'active' && (ms.rankIndex === 1 || ms.rankIndex === 2));
}

/** Queue a Moby-Dick story character cameo (one at a time, deduplicated & bounded). */
export function enqueueMobyCameo(ts, spec) {
  if (!ts || !ts.cameo) return;
  enqueueCameo(ts.cameo, { char: 'ishmael', ...spec });
}

/** Advance Moby-Dick's active cameo timer by `dt` seconds. */
export function stepMobyCameo(ts, dt) {
  if (!ts || !ts.cameo) return;
  stepCameo(ts.cameo, dt);
}

export const WHALE_LANE = Object.freeze({
  cx: 199,
  cy: 422,
  halfSpan: 53, // wx in [146, 252] -> tips [103, 295], outer [85, 313] -> grand wide sweep across Atlantic (+39% wider!), >= 56 u clear of walls/bumpers/targets/saucer AND >= 35 u clear of Masthead Ramp mouth & rails!
  archLift: 8, // gentle curved sea swell: y = 414 at centre, 422 at ends
  omega: 0.90, // peak speed = 53 * 0.90 = 47.70 u/s (strictly <= 60 u/s)
  finaleOmega: 1.10, // full-lane Finale crossing speed = 53 * 1.10 = 58.30 u/s (strictly <= 60 u/s)
});

// 3 distinct surfacing zones across the sea lane so each surfacing starts in a new place
export const WHALE_ZONES = Object.freeze([-1.15, 0.0, 1.15]);
// Finale full-lane crossing entry phases (left end -> crosses right, right end -> crosses left)
const WHALE_FINALE_ZONES = Object.freeze([-1.42, 1.42]);

export const SPOUTER_IDS = Object.freeze(['SI1', 'SI2', 'SI3']);

// The 8 ships gammed with in Melville's 1851 novel (in book order)
export const GAM_SHIPS = Object.freeze([
  'townHo',
  'jeroboam',
  'virgin',
  'roseBud',
  'samuelEnderby',
  'bachelor',
  'rachel',
  'delight',
]);

// Centre post between flippers (rises ONLY during Finale ball saver).
// No-wedge geometry constraint: Moby's lowered flipper tip sits at (222.6, 920.4) with r1=6,
// only 31.4 u horizontally from XC=254. Keeping >= 30 u clearance between post and lowered tips
// (hypot(31.4, y - 920.4) - r - 6 >= 30) mathematically forces y >= 947.6 at r=5.5 (or y >= 946.0
// even at r=4.5; e.g. y=930, r=4.5 would leave only 22.3 u < 28 u ball width and wedge the ball).
// With the current flipper geometry we therefore keep the no-wedge rule at y=952, r=5.5 (33.0 u
// room): dead-centre drops rebound above the tips onto a flipper to be saved, while wider shoulder
// grazes cannot be blocked without breaking the >= 30 u no-wedge rule.
export const CENTRE_POST = Object.freeze({
  id: 'centre-post',
  x: XC,
  y: 952,
  r: 5.5,
  e: 0.62,
  dynamic: true,
});

// Mainmast Doubloon circular target in the centre of the playfield
export const DOUBLOON_TARGET = Object.freeze({
  id: 'doubloon',
  bank: 'doubloon',
  x: XC,
  y: 519,
  r: 12.0,
  e: 0.50,
});

/** Compute whale centre, velocity, orientation, smooth turnaround facing, and capsule endpoints at continuous phase `p`. */
export function whalePoseAt(p, omega = WHALE_LANE.omega) {
  const sinP = Math.sin(p);
  const cosP = Math.cos(p);
  const x = WHALE_LANE.cx + WHALE_LANE.halfSpan * sinP;
  const y = WHALE_LANE.cy - WHALE_LANE.archLift * cosP;
  const vx = WHALE_LANE.halfSpan * omega * cosP;
  const vy = WHALE_LANE.archLift * omega * sinP;
  // Smooth gentle pitch along the sea swell (stays cleanly horizontal-ish even at turnarounds)
  const ang = Math.atan2(WHALE_LANE.archLift * sinP, WHALE_LANE.halfSpan);
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  // Smooth turnaround facing in [-1, 1] across |cosP| < 0.34 (no 1-frame 180 deg snap!)
  const clamped = Math.max(-1, Math.min(1, cosP / 0.34));
  const facing = Math.sin(clamped * Math.PI * 0.5);
  return {
    x,
    y,
    vx,
    vy,
    ang,
    dir: cosP >= 0 ? 1 : -1,
    facing,
    ax: x - ux * WHALE_HALF_LEN,
    ay: y - uy * WHALE_HALF_LEN,
    bx: x + ux * WHALE_HALF_LEN,
    by: y + uy * WHALE_HALF_LEN,
  };
}

function makeMastheadRampPts() {
  // Tall right-side Masthead Ramp climbing to the Crow's Nest, routed cleanly INSIDE of the right Gam Orbit
  // (upper down-leg x=401 -> rightRail 428.5 <= 432 for y in 220..360), entering at [352, 368] cleanly
  // above & right of the wide White Whale sea lane with ZERO self-overlap and a flared brass cheek (>= 5 cradle windows!),
  // and 100% clear of bumpers, Doubloon, Whaleboats saucer, AND the surfaced White Whale at every phase!
  const up1 = sampleCubic([352, 368], [348, 338], [342, 306], [338, 272], 8);
  const up2 = sampleCubic([338, 272], [336, 250], [338, 230], [342, 212], 6);
  const nest = sampleCubic([342, 212], [342, 152], [401, 156], [401, 234], 12);
  const downUpper = sampleCubic([401, 234], [401, 276], [401, 318], [401, 360], 8);
  const downMid = sampleCubic([401, 360], [406, 382], [438, 414], [444, 488], 10);
  const downLower = sampleCubic([444, 488], [442, 554], [428, 614], [414, 668], 8);
  return [
    ...up1,
    ...up2.slice(1),
    ...nest.slice(1),
    ...downUpper.slice(1),
    ...downMid.slice(1),
    ...downLower.slice(1),
  ];
}

export const MOBY_TABLE = {
  id: 'moby',
  nameKey: 'table.moby.name',
  taglineKey: 'table.moby.tagline',
  mechanicKey: 'table.moby.mechanic',
  coverImg: 'img/cover-moby.webp',
  fieldImg: 'img/field-moby.webp',
  gravityMult: 0.99,
  bumperKick: 720,
  slingKick: 645,
  skillBands: Object.freeze([
    Object.freeze([0.15, 0.36]), // lane 2 (right)
    Object.freeze([0.37, 0.61]), // lane 1 (middle)
    Object.freeze([0.62, 0.80]), // lane 0 (left)
  ]),
  palette: {
    // Mid-tone sunlit dawn Atlantic: warm peach-gold dawn sky fading to sea-glass & slate-teal below, sail-canvas cream, tar black, whalebone ivory, rust red, old brass
    bgTop: '#d7be98',
    bgMid: '#7fa19c',
    bgBot: '#466a70',
    vignette: 'rgba(12, 26, 32, 0.14)',
    wood: '#28211b', // weathered dark ship oak / tar timber
    woodEdge: '#b89048', // old nautical brass
    wall: '#d6ccb4', // carved whalebone ivory & hemp rope
    wallHighlight: '#f4eedd', // sail-canvas cream highlight
    rail: '#c59b4b', // antique brass & rigging wireform
    railGlow: '#f5dc96',
    bumperA: '#8fd8f5', // St Elmo's fire pale-blue corposant flame
    bumperB: '#c59b4b', // old brass masthead ring
    bumperC: '#a84a3b', // rust red whaling-ship trim
    accent: '#c8a052', // old brass
    accentSoft: 'rgba(200, 160, 82, 0.28)',
    warmGlow: '#f6e1a8', // lantern & doubloon gold glow
    corposantGlow: '#8fd8f5', // calm pale-blue St Elmo's fire
    targetLit: '#e8b95a', // warm Spouter-Inn amber
    targetOff: '#4f463d', // weathered plank
    slingFill: '#1c2b2e', // tar-and-slate whaleboat hull
    apron: '#141c1f', // tar black hull apron
    flipper: '#f2ead8', // whalebone ivory bat
    flipperRubber: '#a84a3b', // rust red rubber
    ivory: '#f4efe2',
    canvas: '#efe4cc',
    tar: '#14181a',
    rust: '#a84a3b',
    brass: '#c59b4b',
    slate: '#1c3237',
    waterLine: 'rgba(180, 214, 218, 0.16)',
  },
  spec: {
    // 3 upper top rollover lanes (clean monotonic skill-shot bands, 0 dead spots)
    topLanes: {
      xs: [172, 222, 272, 322],
      y0s: [146, 158, 170, 182],
      y1: 214,
      sensorY: 194,
    },
    // Long heavy whalebone flippers: wide stance, slower heavy stroke (omegaUp=30), controlled transfer (0.67 -> <= 2100 u/s tip)
    flippers: { pivotX: 138, pivotY: 872, len: 97.5, rest: 0.52, up: -0.41, omegaUp: 30, alphaUp: 4800, transfer: 0.67 },
    // Upper-right flipper below the Crow's Nest / right Gam Orbit (right button): feeds Lookout Lane, White Whale, Doubloon & Masthead Ramp!
    extraFlippers: [
      {
        id: 'upperRight',
        side: 'right',
        pivot: { x: 472, y: 484 },
        length: 52,
        rest: 0.72,
        up: -0.44,
        strength: 1.02,
      },
    ],
    // Rope-and-whalebone curved inlanes; >= 31 u outlane channel (64.7 - 2.8 - 28 = 33.9 u; post clearance 33.2 u)
    inlane: { topY: 654, midY: 816, endX: 129, endY: 854, curved: true, outX: 64.7, guideT: 2.8, postR: 3.5, postE: 0.17 },
    // Broad sturdy whaleboat-hull slingshots following the wide flipper stance
    sling: { a: [114, 678], b: [114, 756], c: [152, 786], upTilt: 0.88, rounded: false },
    // Steep V-keel ship-prow tar-and-brass hull apron
    apron: { leftPts: [[22, 854], [74, 936], [170, 980]] },
    // Real aimable Gam Orbit entrance & return inner guide walls + calibrated outer-wall wave deflectors above outlanes
    walls: [
      // Left Gam Orbit flared entrance inner wall (channel ~55-65 u wide; >= 58 u clear of whale!)
      { a: [101, 336], b: [82, 274], kind: 'guide', t: 5.0, e: 0.24, mu: 0.004 },
      // Right Gam Orbit return / entrance inner wall (channel ~41-45 u wide; cleanly RIGHT of Masthead Ramp!)
      { a: [434, 224], b: [430, 304], kind: 'guide', t: 4.8, e: 0.24, mu: 0.004 },
      // Flared brass right entrance cheek funnelling wide left-flipper shots cleanly into the Masthead Ramp mouth
      { a: [378, 370], b: [406, 420], kind: 'guide', t: 4.0, e: 0.06, mu: 0.002 },
      // Smooth right-wall feed rail ending cleanly above upper-right flipper pivot (zero overhang; >= 165 u clear of whale!)
      { a: [484, 442], b: [475, 472], kind: 'guide', t: 3.5, e: 0.10, mu: 0.06 },
      // Outer-wall wave deflectors above outlanes (calibrated 40-55% outlane share & 20/20 escape geometry!)
      { a: [22, 560], b: [44.5, 592], kind: 'guide', t: 4.0, e: 0.24 },
      { a: [44.5, 592], b: [22, 634], kind: 'guide', t: 4.0, e: 0.46 },
      { a: [486, 560], b: [463.5, 592], kind: 'guide', t: 4.0, e: 0.24 },
      { a: [463.5, 592], b: [486, 634], kind: 'guide', t: 4.0, e: 0.46 },
    ],
    curves: [
      // Left Gam Orbit inner arch curve (r = 198 concentric with top arch)
      { pts: sampleArc(ARCH.cx, ARCH.cy, 198, Math.PI, Math.PI * 1.19, 12), t: 5.0, e: 0.20, mu: 0.004 },
      // Right Gam Orbit inner arch curve curving smoothly into the right orbit return lane
      {
        pts: sampleCubic([422, 146], [431, 168], [434, 194], [434, 224], 8),
        t: 4.8,
        e: 0.20,
        mu: 0.004,
      },
    ],
    posts: [
      // Gam Orbit lane rounded mouth & arch posts
      [101, 336, 5.5, 0.34, 'gam-left-mouth'],
      [116.3, 162.7, 5.0, 0.30, 'gam-left-top'],
      [422, 146, 5.0, 0.30, 'gam-right-top'],
      [430, 304, 5.5, 0.34, 'gam-right-mouth'],
      [406, 420, 4.5, 0.26, 'masthead-cheek-r'],
      // Rising brass/whalebone centre post between flippers (active ONLY during Finale ball saver!)
      CENTRE_POST,
    ],
    // Centre mainmast Doubloon circular target
    targetCircles: [DOUBLOON_TARGET],
    // 3 St Elmo's Fire (corposant) pop bumpers — >= 64 u clear above whale sea lane and >= 61 u left of Masthead Ramp!
    bumpers: [
      { x: 168, y: 262, r: 18.5, kick: 720 },
      { x: 254, y: 254, r: 18.5, kick: 720 },
      { x: 214, y: 308, r: 18.0, kick: 700 },
    ],
    // 3 Spouter-Inn stand-up targets along the mid-left wall (>= 57 u clear of wide whale & above wave deflector!)
    standTargets: [
      { id: 'SI1', bank: 'spouterInn', a: [38, 478], b: [36, 502] },
      { id: 'SI2', bank: 'spouterInn', a: [36, 505], b: [34, 529] },
      { id: 'SI3', bank: 'spouterInn', a: [34, 532], b: [32, 556] },
    ],
    dropTargets: [],
    // Lower the Boats saucer on the left (>= 81 u clear of grand whale; locks 3 balls -> 3-ball Whaleboats Multiball)
    scoops: [
      {
        id: 'whaleboats',
        x: 120,
        y: 542,
        r: 20.5,
        holdTime: 0.72,
        ejectVx: 235,
        ejectVy: 270,
      },
    ],
    // Try-the-Wind brass anemometer spinner spanning the open left-centre lane (between Whaleboats Saucer & Doubloon!)
    spinners: [
      { id: 'windSpinner', x0: 160, x1: 224, y: 540 },
    ],
    // Upper-left Lookout Lane between Left Gam Orbit wall & corposant bumpers (upward shots only; reachable from lower cradle AND upper-right flipper!)
    rollovers: [
      { id: 'lookoutLane', x: 132, y: 332, r: 28, cooldown: 0.75 },
    ],
    // Tall right-side Masthead Ramp to the Crow's Nest (return rail cleanly left of right Gam Orbit & clear of up-leg!)
    ramps: [
      {
        id: 'mastheadRamp',
        pts: makeMastheadRampPts(),
        halfWidth: 27.5,
        apex: 0.30,
        minSpeed: 145,
        returnSpeed: 540,
        exitVx: 0,
        exitVy: 320,
      },
    ],
  },
  // Visual Crow's Nest crest position atop the Masthead Ramp
  crowsNest: Object.freeze({ x: 375, y: 174 }),
  // Visual Sighting Ladder (3 brass porthole rungs flanking the Masthead Ramp approach on the left)
  sightingLadder: Object.freeze([
    Object.freeze({ x: 322, y: 552 }),
    Object.freeze({ x: 325, y: 518 }),
    Object.freeze({ x: 328, y: 484 }),
  ]),
  // 8 Ship Flag inserts arcing gracefully along the Gam Orbit upper sea
  gamFlagPositions: Object.freeze(
    GAM_SHIPS.map((id, i) => {
      const a = Math.PI * (1.22 + (0.56 * i) / 7);
      return Object.freeze({
        id,
        index: i,
        x: Math.round((280 + Math.cos(a) * 224) * 10) / 10,
        y: Math.round((274 + Math.sin(a) * 224) * 10) / 10,
      });
    }),
  ),
};

// --- "ON THE PEQUOD'S DECK" MINI-BOARD SPEC & RULES (reuses exact main lower flippers, zero outlanes) ---
export const DECK_SPEC = Object.freeze({
  arch: Object.freeze({ cx: XC, cy: 320, r: 232 }),
  funnel: Object.freeze({ startY: 756, endX: 129, endY: 854, guideT: 3.2 }),
  apron: Object.freeze({ leftPts: Object.freeze([[22, 756], [108, 902], [170, 980]]) }),
  // Pair of brass-capped fife-rail posts framing the upper ship's wheel saucer (>= 55 u clear of saucer & >= 79 u clear of arch)
  posts: Object.freeze([
    Object.freeze([166, 204, 7.0, 0.42, 'deck-helm-l']),
    Object.freeze([342, 204, 7.0, 0.42, 'deck-helm-r']),
  ]),
  // The Try-Works (cold cast-iron pot bumper pair on the port deck, NO fire; >= 44 u between pots, >= 71 u to port wall)
  bumpers: Object.freeze([
    Object.freeze({ x: 118, y: 404, r: 19.0, kick: 660 }),
    Object.freeze({ x: 118, y: 486, r: 19.0, kick: 660 }),
  ]),
  // Coil the Ropes: 3 drop targets flush along the starboard gunwale (zero trap gap behind)
  dropTargets: Object.freeze([
    Object.freeze({ id: 'RP1', bank: 'deckRopes', a: Object.freeze([466, 356]), b: Object.freeze([469, 396]) }),
    Object.freeze({ id: 'RP2', bank: 'deckRopes', a: Object.freeze([469, 404]), b: Object.freeze([472, 444]) }),
    Object.freeze({ id: 'RP3', bank: 'deckRopes', a: Object.freeze([472, 452]), b: Object.freeze([475, 492]) }),
  ]),
  // The Doubloon nailed to the mainmast (steep 39 deg angled stand-up target -> zero horizontal balance point / zero traps)
  standTargets: Object.freeze([
    Object.freeze({ id: DECK_DOUBLOON_ID, bank: 'deckDoubloon', a: Object.freeze([296, 314]), b: Object.freeze([328, 340]) }),
  ]),
  // The Ship's Wheel saucer at the stern top centre ("Hold her steady")
  scoops: Object.freeze([
    Object.freeze({ id: 'helmWheel', x: XC, y: 204, r: 26, holdTime: 0.50, ejectVx: 130, ejectVy: 340 }),
  ]),
});

let cachedDeckGeo = null;
let cachedDeckFlippers = null;
export function buildMobyDeckGeo(mainFlippers = MOBY_TABLE.spec.flippers) {
  if (cachedDeckGeo && cachedDeckFlippers === mainFlippers) {
    return cachedDeckGeo;
  }
  cachedDeckFlippers = mainFlippers;
  cachedDeckGeo = buildMiniBoardGeo(DECK_SPEC, mainFlippers);
  return cachedDeckGeo;
}

function countDeckTasksDone(st) {
  if (!st) return 0;
  return (
    (st.wheelDone ? 1 : 0) +
    (st.ropesDone ? 1 : 0) +
    (st.tryWorksDone ? 1 : 0) +
    (st.doubloonDone ? 1 : 0)
  );
}

function checkDeckCompletion(game, mb, addScore, emitLabel) {
  const st = mb.state;
  if (st.completed || countDeckTasksDone(st) < DECK_TASKS_REQUIRED) return false;
  st.completed = true;
  addScore(DECK_COMPLETE_BONUS);
  emitLabel('label.deckComplete', DECK_COMPLETE_BONUS, XC, 320, true);
  game.frameEvents.push({ kind: 'jackpot' });
  game.frameEvents.push({ kind: 'shipBell' });
  game.exitMiniBoard('complete');
  return true;
}

MOBY_TABLE.miniBoards = Object.freeze({
  deck: Object.freeze({
    id: 'deck',
    spec: DECK_SPEC,
    bg: 'img/moby/mini-moby-deck.webp',
    durationS: DECK_DURATION_S,
    titleKey: 'mini.moby.deck.title',
    goalKey: 'mini.moby.deck.goal',
    holdDuration: 0.65,
    exitHoldDuration: 0.60,
    returnBallSaveS: 2.5,
    feed: DECK_FEED,
    exitKick: DECK_EXIT_KICK,
    buildGeo: (mainFlippers) => buildMobyDeckGeo(mainFlippers || MOBY_TABLE.spec.flippers),
    createState: () => ({
      wheelDone: false,
      wheelHolds: 0,
      wheelAngle: 0,
      wheelVel: 0,
      wheelEjectSign: 1,
      ropesDone: false,
      ropesHits: 0,
      ropesCompleted: 0,
      ropesResetTimer: 0,
      tryWorksDone: false,
      tryWorksHits: 0,
      doubloonDone: false,
      doubloonHits: 0,
      completed: false,
    }),
    formatGoal: (mb, lang, translateFn) => {
      const doneCount = Math.min(DECK_TASKS_REQUIRED, countDeckTasksDone(mb.state));
      return `${translateFn(lang, 'mini.moby.deck.goal')} (${doneCount}/${DECK_TASKS_REQUIRED})`;
    },
    onEnter: (game) => {
      const ts = game.tableState;
      ts.deckEntries = (ts.deckEntries || 0) + 1;
      game.frameEvents.push({ kind: 'shipBell' });
      enqueueMobyCameo(ts, { char: 'ishmael', textKey: 'cameo.moby.deckEnter' });
    },
    step: (game, mb, events) => {
      const st = mb.state;
      // 1. Gently rotate ship's wheel visual after helm captures (respects reducedMotion in draw layer)
      if (Math.abs(st.wheelVel) > 0.04) {
        st.wheelAngle += st.wheelVel * STEP;
        st.wheelVel *= Math.exp(-3.0 * STEP);
        if (Math.abs(st.wheelVel) < 0.04) st.wheelVel = 0;
      }
      // 2. Reset coiled rope drop targets gently after full bank clear
      if (st.ropesResetTimer > 0) {
        st.ropesResetTimer = Math.max(0, st.ropesResetTimer - STEP);
        if (st.ropesResetTimer === 0) {
          for (const id of DECK_ROPE_IDS) game.world.dropTargets[id] = false;
        }
      }
      // 3. Eject ball cleanly from the Ship's Wheel saucer downward-left/right
      for (let i = 0; i < game.world.balls.length; i++) {
        const b = game.world.balls[i];
        if (b.scoopId === 'helmWheel') {
          const sc = game.world.geo.scoops.find((s) => s.id === 'helmWheel');
          if (!sc) continue;
          b.scoopTimer -= STEP;
          if (b.scoopTimer <= 0) {
            const sign = st.wheelEjectSign || 1;
            st.wheelEjectSign = -sign;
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
      }
    },
    onEvent: (game, mb, ev, addScore, emitLabel) => {
      const st = mb.state;
      if (ev.kind === 'bumper') {
        addScore(90);
        st.tryWorksHits++;
        if (!st.tryWorksDone && st.tryWorksHits >= DECK_TRYWORKS_HITS) {
          st.tryWorksDone = true;
          addScore(450);
          emitLabel('label.deckTryWorks', 450, 152, 444, true);
          game.frameEvents.push({ kind: 'chime', step: 3 });
          checkDeckCompletion(game, mb, addScore, emitLabel);
        }
      } else if (ev.kind === 'dropTarget' && ev.bank === 'deckRopes') {
        addScore(180);
        st.ropesHits++;
        const allDropped = DECK_ROPE_IDS.every((id) => game.world.dropTargets[id]);
        if (allDropped) {
          st.ropesCompleted++;
          st.ropesResetTimer = 0.85;
          addScore(650);
          emitLabel('label.deckRopes', 650, 384, 424, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          if (!st.ropesDone) {
            st.ropesDone = true;
            checkDeckCompletion(game, mb, addScore, emitLabel);
          }
        } else if (!st.ropesDone && st.ropesHits >= DECK_ROPES_TASK_HITS) {
          st.ropesDone = true;
          addScore(420);
          emitLabel('label.deckRopes', 420, 384, 424, true);
          game.frameEvents.push({ kind: 'chime', step: 3 });
          checkDeckCompletion(game, mb, addScore, emitLabel);
        }
      } else if (ev.kind === 'target' && ev.id === DECK_DOUBLOON_ID) {
        st.doubloonHits++;
        game.frameEvents.push({ kind: 'shipBell' });
        if (!st.doubloonDone) {
          st.doubloonDone = true;
          addScore(500);
          emitLabel('label.deckDoubloon', 500, 312, 300, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          checkDeckCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(240);
          emitLabel('label.deckDoubloon', 240, 312, 300);
        }
      } else if (ev.kind === 'scoop' && ev.id === 'helmWheel') {
        st.wheelHolds++;
        st.wheelVel = 6.5 * (st.wheelEjectSign || 1);
        game.frameEvents.push({ kind: 'woodCreak' });
        if (!st.wheelDone) {
          st.wheelDone = true;
          addScore(550);
          emitLabel('label.deckWheel', 550, XC, 250, true);
          game.frameEvents.push({ kind: 'chime', step: 5 });
          checkDeckCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(280);
          emitLabel('label.deckWheel', 280, XC, 250);
          game.frameEvents.push({ kind: 'chime', step: 3 });
        }
      }
    },
    onExit: (game, mb, reason, addScore, emitLabel) => {
      const ts = game.tableState;
      ts.deckReentryCool = DECK_REENTRY_COOL_S;
      if (reason === 'complete') {
        ts.deckCompletions = (ts.deckCompletions || 0) + 1;
        ts.doubloonJackpot = Math.min(2750, ts.doubloonJackpot + 250);
        if (!ts.whaleSurfaced) ts.whaleWantSurface = true;
        enqueueMobyCameo(ts, {
          char: 'ishmael',
          chars: ['ishmael', 'queequeg', 'ahab'],
          textKey: 'cameo.moby.deckComplete',
        });
        // Tie deck completion into the Gam fleet & Quarter-Deck / Gam ranks (while keeping every rank completable directly!)
        advanceGamShip(game, addScore, emitLabel, 180);
        if (game.missions && game.missions.phase === 'active') {
          if (game.missions.rankIndex === 1) {
            game.notifyMissionEvent({ kind: 'ramp', id: 'mastheadRamp' });
          } else if (game.missions.rankIndex === 2) {
            game.notifyMissionEvent({ kind: 'orbit', side: 'left' });
          }
        }
      } else if (reason === 'timer') {
        enqueueMobyCameo(ts, { char: 'queequeg', textKey: 'cameo.moby.deckTimer' });
      } else {
        enqueueMobyCameo(ts, { char: 'ahab', textKey: 'cameo.moby.deckDrain' });
      }
    },
  }),
});

export function buildMobyGeo() {
  return buildTableGeo(MOBY_TABLE.spec);
}

export function createMobyState() {
  const initPose = whalePoseAt(WHALE_ZONES[1]);
  return {
    // Signature: The White Whale (kinematic target)
    whaleSurfaced: true,
    whaleTimer: WHALE_SURFACE_TIME,
    whaleZone: 1, // index into WHALE_ZONES
    whalePhase: WHALE_ZONES[1],
    whaleX: initPose.x,
    whaleY: initPose.y,
    whaleVx: 0,
    whaleVy: 0,
    whaleAng: initPose.ang,
    whaleDir: initPose.dir,
    whaleFacing: initPose.facing,
    whaleCoast: 0,
    whaleFinaleSide: 0,
    whaleAx: initPose.ax,
    whaleAy: initPose.ay,
    whaleBx: initPose.bx,
    whaleBy: initPose.by,
    whaleSpoutTimer: 0.9,
    whaleRollTimer: 0,
    whaleSurfaceAge: 1.2, // > 0.75 at start so initial whale is already surfaced and calm
    whaleHits: 0,
    whaleWantSurface: false,
    wakeX: initPose.x,
    wakeY: initPose.y,
    wakeAge: 99,

    // Upper-playfield Lookout Lane & "Gam -> Masthead/Lookout -> Whale" Chase Combo
    lookoutHits: 0,
    chaseComboStep: 0, // 0 = idle, 1 = Gam hit (shoot Masthead/Lookout), 2 = Masthead/Lookout hit (shoot Whale!)
    chaseComboTimer: 0,
    chaseCombosCompleted: 0,

    // Story character cameo queue (Ishmael narrator at story start: "Call me Ishmael")
    cameo: createCameoState({
      char: 'ishmael',
      textKey: 'cameo.moby.start',
      duration: CAMEO_DURATION,
    }),

    // Masthead Ramp sightings & Doubloon Jackpot
    sightings: 0, // 0..3; 3 lights the Doubloon
    doubloonLit: false,
    doubloonJackpot: 850, // grows with every whale hit & wind spin!
    doubloonJackpotsScored: 0,

    // Top-side "Climb the masthead" -> "Go on deck" -> "On the Pequod's deck" mini-board
    mastheadClimbs: 0, // 0..3 (subsequent entries scale up to 5)
    goOnDeckLit: false,
    deckReentryCool: 0,
    deckEntries: 0,
    deckCompletions: 0,

    // Gam Orbit (8 ships from the book) & earned outlane save
    gamFlags: GAM_SHIPS.map(() => false),
    gamFlagsCount: 0,
    gamCompleted: 0,
    lastGamShip: null,
    gamSaveLit: false,
    gamSaveTimer: 0,

    // Lower the Boats saucer -> 3-ball Whaleboats Multiball
    locks: 0, // 0..3
    multiball: false, // true during Whaleboats 3-ball OR Finale 2-ball (for 10 s saver)
    whaleMultiball: false, // true ONLY during 3-lock Whaleboats Multiball
    multiballSaverLeft: 0,
    multiballJackpot: 320, // grows with whale hits & jackpots
    multiballJackpotsScored: 0,

    // St Elmo's Fire (3 corposant bumpers)
    corposantsLit: [false, false, false],
    corposantResetTimer: 0,

    // Spouter-Inn stand-up targets
    spouterLit: { SI1: false, SI2: false, SI3: false },
    spouterResetTimer: 0,

    // Try-the-Wind left-centre spinner lane (grows Doubloon & spots Gam ships every 3rd rip!)
    spinnerAngle: 0,
    spinnerVel: 0,
    windPips: 0, // 0..3; 3 spots the next Gam ship flag
    windSpins: 0,

    // Rising centre post state (rises ONLY during Finale ball saver)
    centrePostUp: false,
  };
}

/** Check if any active playfield ball overlaps a capsule (a-b, r) plus safety margin. */
function isBallNearCapsule(balls, ax, ay, bx, by, r, margin = 10) {
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (!b || b.layer !== 0 || b.scoopId) continue;
    const c = closestOnSeg(b.x, b.y, ax, ay, bx, by);
    if (Math.hypot(b.x - c.x, b.y - c.y) < (b.r || R) + r + margin) return true;
  }
  return false;
}

/** Check if any active playfield ball overlaps a circle (cx, cy, r) plus safety margin. */
function isBallNearCircle(balls, cx, cy, r, margin = 3) {
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (!b || b.layer !== 0 || b.scoopId) continue;
    if (Math.hypot(b.x - cx, b.y - cy) < (b.r || R) + r + margin) return true;
  }
  return false;
}

/** Ensure world.kinematicCapsules has our single pre-allocated whale capsule object. */
function syncWhaleCapsule(game) {
  const ts = game.tableState;
  if (!game.world.kinematicCapsules) {
    game.world.kinematicCapsules = [
      {
        id: 'whiteWhale',
        eventKind: 'whaleHit',
        a: [ts.whaleAx, ts.whaleAy],
        b: [ts.whaleBx, ts.whaleBy],
        r: WHALE_RADIUS,
        vx: ts.whaleVx,
        vy: ts.whaleVy,
        e: 0.56,
        mu: 0.03,
        minVin: 42,
        cooldown: 0.6,
        globalCooldown: true,
        active: ts.whaleSurfaced,
      },
    ];
  }
  const cap = game.world.kinematicCapsules[0];
  cap.a[0] = ts.whaleAx;
  cap.a[1] = ts.whaleAy;
  cap.b[0] = ts.whaleBx;
  cap.b[1] = ts.whaleBy;
  cap.vx = ts.whaleVx;
  cap.vy = ts.whaleVy;
  cap.active = !!ts.whaleSurfaced;
}

function applyWhalePose(ts, pose) {
  ts.whaleX = pose.x;
  ts.whaleY = pose.y;
  ts.whaleVx = pose.vx;
  ts.whaleVy = pose.vy;
  ts.whaleAng = pose.ang;
  ts.whaleDir = pose.dir;
  ts.whaleFacing = pose.facing;
  ts.whaleAx = pose.ax;
  ts.whaleAy = pose.ay;
  ts.whaleBx = pose.bx;
  ts.whaleBy = pose.by;
}

export function stepMobyTable(game, events) {
  const ts = game.tableState;
  const isRealPlay = game.phase === 'playing' && !game.tilted;

  // 0. Advance story character cameo queue (paused/hidden at gameover)
  if (game.phase !== 'gameover') {
    stepMobyCameo(ts, STEP);
  }

  // 0b. Decay "Gam -> Masthead/Lookout -> Whale" upper orbit combo window & deck re-entry cooldown (real play only)
  if (isRealPlay && ts.chaseComboTimer > 0) {
    ts.chaseComboTimer = Math.max(0, ts.chaseComboTimer - STEP);
    if (ts.chaseComboTimer === 0) {
      ts.chaseComboStep = 0;
    }
  }
  if (isRealPlay && ts.deckReentryCool > 0) {
    ts.deckReentryCool = Math.max(0, ts.deckReentryCool - STEP);
  }

  // 1. Earned outlane save timer & physics sync (Classic mode, earned by completing the Gam flags)
  if (isRealPlay && ts.gamSaveTimer > 0) {
    ts.gamSaveTimer = Math.max(0, ts.gamSaveTimer - STEP);
    if (ts.gamSaveTimer === 0) ts.gamSaveLit = false;
  }
  game.world.outlaneSaveY = 766;
  const saveActive = !game.world.outlaneSaver && ts.gamSaveLit;
  game.world.outlaneSaveLeft = saveActive;
  game.world.outlaneSaveRight = saveActive;

  // 2. Rising centre post between flippers: active ONLY during the Finale ball saver!
  if (!game.world.hiddenCircles) game.world.hiddenCircles = Object.create(null);
  const finaleSaverActive =
    game.missions &&
    game.missions.phase === 'finale' &&
    (game.ballSaverLeft > 0 || ts.multiballSaverLeft > 0);
  if (finaleSaverActive) {
    if (game.world.hiddenCircles[CENTRE_POST.id] !== false) {
      // Raise only once clear of any ball so it never pops a ball out of bounds
      if (!isBallNearCircle(game.world.balls, CENTRE_POST.x, CENTRE_POST.y, CENTRE_POST.r, 4)) {
        game.world.hiddenCircles[CENTRE_POST.id] = false;
      }
    }
  } else {
    game.world.hiddenCircles[CENTRE_POST.id] = true;
  }
  ts.centrePostUp = game.world.hiddenCircles[CENTRE_POST.id] === false;

  // 3. The White Whale: moves, surfaces (~6 s), and sounds (~6 s) in REAL-PLAY TIME ONLY!
  // During "The Chase — Third Day" Finale, the whale crosses the full sea lane continuously until struck.
  const isFinale = !!(game.missions && game.missions.phase === 'finale');
  const activeOmega = isFinale ? WHALE_LANE.finaleOmega : WHALE_LANE.omega;
  if (isRealPlay) {
    if (ts.whaleSpoutTimer > 0) ts.whaleSpoutTimer = Math.max(0, ts.whaleSpoutTimer - STEP);
    if (ts.whaleRollTimer > 0) ts.whaleRollTimer = Math.max(0, ts.whaleRollTimer - STEP);

    if (ts.whaleSurfaced) {
      ts.whaleCoast = 1.0;
      ts.whaleSurfaceAge = (ts.whaleSurfaceAge || 0) + STEP;
      ts.whalePhase += activeOmega * STEP;
      if (ts.whalePhase > Math.PI * 2) ts.whalePhase -= Math.PI * 2;
      applyWhalePose(ts, whalePoseAt(ts.whalePhase, activeOmega));

      if (!isFinale) {
        ts.whaleTimer -= STEP;
        if (ts.whaleTimer <= 0) {
          // Sound (dive) cleanly for ~6 s — leaves a fading wake; ball passes freely over where it was
          ts.whaleSurfaced = false;
          ts.whaleCoast = 0;
          ts.whaleVx = 0;
          ts.whaleVy = 0;
          ts.whaleTimer = WHALE_SOUND_TIME;
          ts.wakeX = ts.whaleX;
          ts.wakeY = ts.whaleY;
          ts.wakeAge = 0;
          events.push({ kind: 'whaleSound', x: ts.whaleX, y: ts.whaleY });
        }
      }
    } else {
      ts.whaleVx = 0;
      ts.whaleVy = 0;
      ts.whaleCoast = 0;
      ts.wakeAge += STEP;
      if (ts.whaleWantSurface) {
        ts.whaleTimer = Math.min(ts.whaleTimer, 0.25);
      }
      ts.whaleTimer -= STEP;
      if (ts.whaleTimer <= 0) {
        if (isFinale) {
          // Finale: surface at the opposite end of the sea lane so the whale crosses the FULL lane!
          let chosenPose = null;
          let chosenPhase = null;
          for (let tries = 0; tries < WHALE_FINALE_ZONES.length; tries++) {
            const sideIdx = (ts.whaleFinaleSide + tries) % WHALE_FINALE_ZONES.length;
            const phase = WHALE_FINALE_ZONES[sideIdx];
            const pose = whalePoseAt(phase, WHALE_LANE.finaleOmega);
            if (!isBallNearCapsule(game.world.balls, pose.ax, pose.ay, pose.bx, pose.by, WHALE_RADIUS, 12)) {
              ts.whaleFinaleSide = (sideIdx + 1) % WHALE_FINALE_ZONES.length;
              chosenPhase = phase;
              chosenPose = pose;
              break;
            }
          }
          if (chosenPose) {
            ts.whalePhase = chosenPhase;
            applyWhalePose(ts, chosenPose);
            ts.whaleCoast = 1.0;
            ts.whaleSurfaced = true;
            ts.whaleSurfaceAge = 0;
            ts.whaleWantSurface = false;
            ts.whaleTimer = WHALE_SURFACE_TIME;
            ts.whaleSpoutTimer = 1.6;
            events.push({ kind: 'whaleSurface', x: ts.whaleX, y: ts.whaleY });
          } else {
            ts.whaleTimer = 0.15;
          }
        } else {
          // Pick a NEW surfacing zone (always different from last zone, and never overlapping a ball!)
          let chosenZone = -1;
          let chosenPose = null;
          for (let offset = 1; offset <= WHALE_ZONES.length; offset++) {
            const z = (ts.whaleZone + offset) % WHALE_ZONES.length;
            const pose = whalePoseAt(WHALE_ZONES[z], WHALE_LANE.omega);
            if (!isBallNearCapsule(game.world.balls, pose.ax, pose.ay, pose.bx, pose.by, WHALE_RADIUS, 12)) {
              chosenZone = z;
              chosenPose = pose;
              break;
            }
          }
          if (chosenZone >= 0 && chosenPose) {
            ts.whaleZone = chosenZone;
            ts.whalePhase = WHALE_ZONES[chosenZone];
            applyWhalePose(ts, chosenPose);
            ts.whaleCoast = 1.0;
            ts.whaleSurfaced = true;
            ts.whaleSurfaceAge = 0;
            ts.whaleWantSurface = false;
            ts.whaleTimer = WHALE_SURFACE_TIME;
            ts.whaleSpoutTimer = 1.6;
            events.push({ kind: 'whaleSurface', x: ts.whaleX, y: ts.whaleY });
          } else {
            // All zones momentarily occupied by balls — defer briefly
            ts.whaleTimer = 0.15;
          }
        }
      }
    }
  } else {
    // Outside real play (plunger, returning, tilt): zero physics velocity immediately and ease smoothly to a stop
    ts.whaleVx = 0;
    ts.whaleVy = 0;
    if (ts.whaleSurfaced && ts.whaleCoast > 0) {
      ts.whaleCoast = Math.max(0, ts.whaleCoast - STEP * 2.5);
      ts.whalePhase += activeOmega * ts.whaleCoast * STEP;
      if (ts.whalePhase > Math.PI * 2) ts.whalePhase -= Math.PI * 2;
      const easedPose = whalePoseAt(ts.whalePhase, activeOmega);
      applyWhalePose(ts, easedPose);
      ts.whaleVx = 0;
      ts.whaleVy = 0;
    }
  }
  syncWhaleCapsule(game);

  // 4. St Elmo's Fire corposant bank: sync lights strictly to Rank 4 ("The Candles") while active
  const isRank4 =
    game.missions &&
    game.missions.phase === 'active' &&
    game.missions.rankIndex === 3;
  if (isRank4) {
    ts.corposantResetTimer = 0;
    for (let i = 0; i < 3; i++) {
      ts.corposantsLit[i] = game.missions.hitKeys.includes(String(i));
    }
  } else if (isRealPlay && ts.corposantResetTimer > 0) {
    ts.corposantResetTimer = Math.max(0, ts.corposantResetTimer - STEP);
    if (ts.corposantResetTimer === 0) {
      ts.corposantsLit[0] = false;
      ts.corposantsLit[1] = false;
      ts.corposantsLit[2] = false;
    }
  }

  // 5. Spouter-Inn target bank gentle reset after all 3 hit
  if (isRealPlay && ts.spouterResetTimer > 0) {
    ts.spouterResetTimer = Math.max(0, ts.spouterResetTimer - STEP);
    if (ts.spouterResetTimer === 0) {
      for (const id of SPOUTER_IDS) ts.spouterLit[id] = false;
    }
  }

  // 5b. Try-the-Wind mechanical spinner rotation decay
  if (ts.spinnerVel > 0.05) {
    ts.spinnerAngle += ts.spinnerVel * STEP;
    ts.spinnerVel *= Math.exp(-3.4 * STEP);
    if (ts.spinnerVel < 0.05) ts.spinnerVel = 0;
  }

  // 6. Multiball ball saver & end detection
  if (isRealPlay && ts.multiballSaverLeft > 0) {
    ts.multiballSaverLeft = Math.max(0, ts.multiballSaverLeft - STEP);
  }
  if ((ts.multiball || ts.whaleMultiball) && game.world.balls.length <= 1 && game.pendingLaunches === 0) {
    ts.multiball = false;
    if (ts.whaleMultiball) {
      ts.whaleMultiball = false;
      ts.locks = 0;
      ts.multiballJackpot = 320;
    }
  }

  // 7. Auto-eject balls held in Lower the Boats saucer (angled down-right with re-capture cooldown)
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.scoopId === 'whaleboats') {
      const sc = game.world.geo.scoops.find((s) => s.id === 'whaleboats');
      if (!sc) continue;
      b.scoopTimer -= STEP;
      if (b.scoopTimer <= 0) {
        const mag = Math.hypot(sc.ejectVx, sc.ejectVy) || 1;
        const ux = sc.ejectVx / mag;
        const uy = sc.ejectVy / mag;
        b.scoopId = null;
        b.scoopCool = game.world.time + 1.4;
        delete game.world.scoopBusy[sc.id];
        b.x = sc.x + ux * (sc.r + 6);
        b.y = sc.y + uy * (sc.r + 6);
        b.vx = sc.ejectVx + (game.rand() - 0.5) * 44;
        b.vy = sc.ejectVy + (game.rand() - 0.5) * 34;
        events.push({ kind: 'scoopEject', id: sc.id, x: sc.x, y: sc.y });
      }
    }
  }
}

/** Advance the 8-ship Gam fleet by one ship flag (triggered by Gam Orbits or Fair Wind spinner). */
function advanceGamShip(game, addScore, emitLabel, points = 250) {
  const ts = game.tableState;
  const idx = Math.min(GAM_SHIPS.length - 1, ts.gamFlagsCount);
  const shipId = GAM_SHIPS[idx];
  ts.gamFlags[idx] = true;
  ts.gamFlagsCount++;
  ts.lastGamShip = shipId;
  addScore(points);
  emitLabel(`ship.${shipId}`, points, 254, 154);

  if (ts.gamFlagsCount >= GAM_SHIPS.length) {
    ts.gamCompleted++;
    // Completing all 8 gam flags: extra ball (classic) or grand bonus (calm), plus earned outlane save!
    if (game.mode === 'classic') {
      ts.gamSaveLit = true;
      ts.gamSaveTimer = 16.0;
      if (!game.extraBallEarned) {
        game.grantExtraBall();
        emitLabel('label.gamFleetClassic', 680, 254, 218, true);
        addScore(680);
      } else {
        emitLabel('label.gamFleetBonus', 1320, 254, 218, true);
        addScore(1320);
      }
    } else {
      addScore(1000);
      emitLabel('label.gamFleetCalm', 1000, 254, 218, true);
    }
    for (let i = 0; i < ts.gamFlags.length; i++) ts.gamFlags[i] = false;
    ts.gamFlagsCount = 0;
    game.frameEvents.push({ kind: 'chime', step: 5 });
  }
}

/** Advance top-side "Climb the masthead" meter (N=3 -> light "Go on deck") or enter the Pequod's deck mini-board. */
function handleMastheadClimbOrDeck(game, holdPos, ballId, addScore, emitLabel) {
  const ts = game.tableState;
  if (game.miniBoard || game.deferredMiniBoard) return;
  if (ts.goOnDeckLit) {
    const res = game.enterMiniBoard('deck', {
      holdPos,
      ballId,
      exitKick: DECK_EXIT_KICK,
    });
    if (res === 'entering' || res === 'deferred') {
      ts.goOnDeckLit = false;
      ts.mastheadClimbs = 0;
      if (res === 'entering') {
        emitLabel('label.goingOnDeck', 0, holdPos.x, Math.max(150, holdPos.y + 24), true);
        game.frameEvents.push({ kind: 'shipBell' });
      }
    }
    return;
  }
  if (ts.deckReentryCool > 0) return;
  const climbsNeeded = Math.min(5, DECK_CLIMBS_REQUIRED + (ts.deckEntries || 0));
  ts.mastheadClimbs = Math.min(climbsNeeded, (ts.mastheadClimbs || 0) + 1);
  if (ts.mastheadClimbs >= climbsNeeded) {
    ts.goOnDeckLit = true;
    addScore(200);
    emitLabel('label.goOnDeckLit', 200, XC, 148, true);
    game.frameEvents.push({ kind: 'chime', step: 4 });
    game.frameEvents.push({ kind: 'shipBell' });
  }
}

export function onMobyEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(50);
    const idx = ev.index % 3;
    if (ts.corposantResetTimer <= 0) {
      ts.corposantsLit[idx] = true;
      if (ts.corposantsLit[0] && ts.corposantsLit[1] && ts.corposantsLit[2]) {
        addScore(310);
        ts.corposantResetTimer = 2.2;
        emitLabel('label.corposants', 310, 206, 290, true);
        game.frameEvents.push({ kind: 'chime', step: 4 });
      }
    }
  } else if (ev.kind === 'sling') {
    addScore(36);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.gamSaveLit = false;
    ts.gamSaveTimer = 0;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(180);
    emitLabel('label.gamSave', 180, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'target' && ev.bank === 'spouterInn') {
    addScore(155);
    ts.spouterLit[ev.id] = true;
    const allLit = SPOUTER_IDS.every((id) => ts.spouterLit[id]);
    if (allLit) {
      addScore(410);
      ts.spouterResetTimer = 0.8;
      emitLabel('label.spouterBonus', 410, 128, 488, true);
      game.frameEvents.push({ kind: 'chime', step: 3 });
      enqueueMobyCameo(ts, { char: 'queequeg', textKey: 'cameo.moby.spouter' });
    } else {
      game.frameEvents.push({ kind: 'chime', step: 1 });
    }
  } else if (ev.kind === 'target' && ev.id === 'doubloon') {
    game.frameEvents.push({ kind: 'shipBell' });
    if (ts.doubloonLit) {
      const jp = ts.doubloonJackpot;
      addScore(jp);
      ts.doubloonJackpotsScored++;
      ts.doubloonLit = false;
      ts.sightings = 0;
      ts.doubloonJackpot = 850;
      emitLabel('label.doubloonJackpot', jp, DOUBLOON_TARGET.x, DOUBLOON_TARGET.y - 34, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
      enqueueMobyCameo(ts, { char: 'ahab', textKey: 'cameo.moby.doubloon' });
    } else {
      addScore(150);
      emitLabel('label.doubloon', 150, DOUBLOON_TARGET.x, DOUBLOON_TARGET.y - 30);
    }
  } else if (ev.kind === 'whaleHit') {
    // Sighting hits count ONLY while the white whale is surfaced!
    if (!ts.whaleSurfaced) {
      ev.rejected = true;
      return;
    }
    ev.surfaced = true;
    ts.whaleHits++;
    ts.whaleSpoutTimer = 1.4;
    ts.whaleRollTimer = 0.9;
    // The doubloon jackpot (and multiball jackpot) grow with every whale hit!
    ts.doubloonJackpot = Math.min(2750, ts.doubloonJackpot + 150);
    ts.multiballJackpot = Math.min(1650, ts.multiballJackpot + 85);
    game.frameEvents.push({ kind: 'whaleSpout', x: ev.x, y: ev.y });

    if (ts.whaleMultiball) {
      const jp = ts.multiballJackpot;
      addScore(jp);
      ts.multiballJackpotsScored++;
      ts.multiballJackpot = Math.min(1650, ts.multiballJackpot + 85);
      emitLabel('label.whaleboatJackpot', jp, ts.whaleX, ts.whaleY - 36, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(400);
      emitLabel('label.whaleSighting', 400, ts.whaleX, ts.whaleY - 36);
    }

    // Step 3 of "Gam -> Masthead/Lookout -> Whale" upper sea Chase Combo!
    if (ts.chaseComboStep === 2 && ts.chaseComboTimer > 0) {
      ts.chaseComboStep = 0;
      ts.chaseComboTimer = 0;
      ts.chaseCombosCompleted++;
      ts.doubloonJackpot = Math.min(2750, ts.doubloonJackpot + 300);
      addScore(CHASE_COMBO_BONUS);
      emitLabel('label.chaseCombo', CHASE_COMBO_BONUS, ts.whaleX, ts.whaleY - 62, true);
      game.frameEvents.push({ kind: 'jackpot' });
      enqueueMobyCameo(ts, { char: 'ahab', textKey: 'cameo.moby.chase' });
    } else if (
      game.missions &&
      ((game.missions.phase === 'active' && game.missions.rankIndex === 4) || game.missions.phase === 'finale')
    ) {
      enqueueMobyCameo(ts, { char: 'ahab', textKey: 'cameo.moby.chase' });
    }

    // During Rank 5 ("The Chase") OR the Finale, the whale rolls, spouts and dives briefly so it never multi-scores!
    const inFinale = game.missions && game.missions.phase === 'finale';
    const inRank5 = game.missions && game.missions.phase === 'active' && game.missions.rankIndex === 4;
    if (inRank5 || inFinale) {
      ts.whaleSurfaced = false;
      ts.whaleCoast = 0;
      ts.whaleVx = 0;
      ts.whaleVy = 0;
      ts.whaleTimer = inFinale ? WHALE_FINALE_DIVE : WHALE_RANK5_DIVE;
      ts.wakeX = ts.whaleX;
      ts.wakeY = ts.whaleY;
      ts.wakeAge = 0;
      if (game.world.kinematicCapsules && game.world.kinematicCapsules[0]) {
        game.world.kinematicCapsules[0].active = false;
      }
    }
  } else if (ev.kind === 'rollover' && ev.id === 'lookoutLane') {
    // Upper-left Lookout Lane: count ONLY active upward shots (vy < -140), rejecting passive downward falls!
    const ball = ev.ballId
      ? game.world.balls.find((b) => b.id === ev.ballId)
      : game.world.balls.length === 1
        ? game.world.balls[0]
        : null;
    if (ball && ball.vy > -140) {
      ev.rejected = true;
      return;
    }
    ts.lookoutHits++;
    game.frameEvents.push({ kind: 'sighting' });
    // Spotting from the lookout calls the white whale to surface sooner if currently diving!
    if (!ts.whaleSurfaced) {
      ts.whaleWantSurface = true;
    }
    // Advance sightings toward lighting the Doubloon
    let justLitDoubloon = false;
    if (!ts.doubloonLit) {
      ts.sightings = Math.min(3, ts.sightings + 1);
      if (ts.sightings >= 3) {
        ts.doubloonLit = true;
        justLitDoubloon = true;
      }
    }
    // Step 2 of "Gam -> Masthead/Lookout -> Whale" Chase Combo!
    if (ts.chaseComboStep === 1 && ts.chaseComboTimer > 0) {
      ts.chaseComboStep = 2;
      ts.chaseComboTimer = CHASE_COMBO_WINDOW;
      addScore(360);
      emitLabel('label.chaseArmed', 360, 178, 326, true);
    } else if (justLitDoubloon) {
      addScore(340);
      emitLabel('label.doubloonLit', 340, 254, 480, true);
      enqueueMobyCameo(ts, { char: 'ahab', textKey: 'cameo.moby.doubloon' });
    } else {
      addScore(280);
      emitLabel('label.lookoutLane', 280, 168, 322);
      enqueueMobyCameo(ts, { char: 'ishmael', textKey: 'cameo.moby.lookout' });
    }
    handleMastheadClimbOrDeck(game, { x: 132, y: 332 }, ev.ballId, addScore, emitLabel);
  } else if (ev.kind === 'ramp' && ev.id === 'mastheadRamp') {
    game.frameEvents.push({ kind: 'sighting' });
    // Advance sightings toward lighting the Doubloon (3 sightings light the Doubloon!)
    let justLitDoubloon = false;
    if (!ts.doubloonLit) {
      ts.sightings = Math.min(3, ts.sightings + 1);
      if (ts.sightings >= 3) {
        ts.doubloonLit = true;
        justLitDoubloon = true;
      }
    }
    // Step 2 of "Gam -> Masthead -> Whale" Chase Combo!
    let armedChase = false;
    if (ts.chaseComboStep === 1 && ts.chaseComboTimer > 0) {
      ts.chaseComboStep = 2;
      ts.chaseComboTimer = CHASE_COMBO_WINDOW;
      armedChase = true;
      if (!ts.whaleSurfaced) ts.whaleWantSurface = true;
    }

    if (ts.whaleMultiball) {
      const jp = ts.multiballJackpot;
      addScore(jp);
      ts.multiballJackpotsScored++;
      ts.multiballJackpot = Math.min(1650, ts.multiballJackpot + 85);
      emitLabel('label.whaleboatJackpot', jp, 340, 260, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else if (armedChase) {
      addScore(390);
      emitLabel('label.chaseArmed', 390, 320, 260, true);
    } else if (justLitDoubloon) {
      addScore(390);
      emitLabel('label.doubloonLit', 390, 254, 480, true);
      enqueueMobyCameo(ts, { char: 'ahab', textKey: 'cameo.moby.doubloon' });
    } else {
      addScore(310);
      emitLabel('label.thereSheBlows', 310, 340, 250);
    }
    handleMastheadClimbOrDeck(game, { x: 375, y: 174 }, ev.ballId, addScore, emitLabel);
  } else if (ev.kind === 'spinner' && ev.id === 'windSpinner') {
    ts.spinnerVel = Math.max(ts.spinnerVel, Math.min(44, 14 + (ev.speed || 400) * 0.032));
    // Only UPWARD passes (dir < 0, or synthetic events with dir omitted) count for wind pips, score & missions.
    // A ball falling back down through the spinner (dir > 0) flutters the blade visually but must not count again.
    if (ev.dir > 0) {
      ev.rejected = true;
      return;
    }
    ts.windSpins++;
    ts.doubloonJackpot = Math.min(2750, ts.doubloonJackpot + 35);
    ts.windPips++;
    game.frameEvents.push({ kind: 'chime', step: ts.windPips >= 3 ? 3 : 1 });
    if (ts.windPips >= 3) {
      ts.windPips = 0;
      advanceGamShip(game, addScore, emitLabel, 190);
      enqueueMobyCameo(ts, { char: 'queequeg', textKey: 'cameo.moby.gam' });
    } else {
      addScore(100);
      emitLabel('label.tryTheWind', 100, ev.x || 192, (ev.y || 540) - 24);
    }
  } else if (ev.kind === 'orbit') {
    advanceGamShip(game, addScore, emitLabel, 290);
    // Step 1 of "Gam -> Masthead -> Whale" upper sea Chase Combo!
    if (ts.chaseComboStep === 0) {
      ts.chaseComboStep = 1;
      ts.chaseComboTimer = CHASE_COMBO_WINDOW;
    } else if (ts.chaseComboStep === 1) {
      ts.chaseComboTimer = CHASE_COMBO_WINDOW;
    }
    enqueueMobyCameo(ts, { char: 'queequeg', textKey: 'cameo.moby.gam' });
  } else if (ev.kind === 'scoop' && ev.id === 'whaleboats') {
    game.frameEvents.push({ kind: 'woodCreak' });
    if (game.isTableMultiballBlocked()) {
      // Finale is active or starting on this saucer visit — do not lock a boat or start 3-ball Whaleboats Multiball!
      addScore(280);
    } else if (ts.whaleMultiball) {
      addScore(280);
      emitLabel('label.lowerAway', 280, ev.x + 28, ev.y - 26);
    } else {
      ts.locks = Math.min(3, ts.locks + 1);
      game.frameEvents.push({ kind: 'chime', step: ts.locks });
      enqueueMobyCameo(ts, { char: 'queequeg', textKey: 'cameo.moby.boats' });
      if (ts.locks >= 3) {
        ts.multiball = true;
        ts.whaleMultiball = true;
        ts.multiballSaverLeft = 10.0;
        ts.multiballJackpot = Math.max(580, ts.multiballJackpot);
        const needed = Math.max(0, 3 - (game.world.balls.length + game.pendingLaunches));
        game.queueMultiball(needed);
        addScore(580);
        emitLabel('label.whaleboatsMultiball', 580, 254, 330, true);
        game.frameEvents.push({ kind: 'multiballStart' });
      } else {
        addScore(300);
        emitLabel('label.boatLocked', 300, ev.x + 28, ev.y - 26);
      }
    }
  }
}
