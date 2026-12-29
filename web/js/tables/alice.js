// Table 4: Alice in Wonderland (nl: Alice in Wonderland)
// Theme: First daylight table — 1865 storybook garden (cream paper, rose red, hedge green, soft gold, ink linework).
// Signature mechanic: Caterpillar's Mushroom (two ramps sharing a mushroom-cap crest: left shrinks ball to r=10,
// right grows ball to r=17 with x2 scoring) + The Little Door (24 u gap passing only r=10 into the rose garden).
// Also: Rabbit-Hole 3-lock multiball with hopping White Rabbit target & Tarts Jackpot / Super Jackpot,
// 5 Card-Guard drop targets painting 5 rose inserts red + earned outlane save, Caucus-Race orbit,
// fading Cheshire Grin (bonus + mission spot), and off-centre Hatter's Scoop for mode start.

import {
  buildTableGeo,
  buildMiniBoardGeo,
  sampleCubic,
  CAMEO_DURATION,
  createCameoState,
  enqueueCameo,
  stepCameo,
} from './common.js';
import { STEP, R, XC } from '../physics.js';

export { CAMEO_DURATION };
export const R_SHRUNK = 10;
export const R_NORMAL = R; // 14
export const R_GROWN = 17;

export const RABBIT_HOP_PERIOD = 6.0; // seconds of real play between White Rabbit hops
export const CHESHIRE_PERIOD = 15.0; // seconds of real play between Cheshire Grin appearances
export const CHESHIRE_DURATION = 4.0; // seconds the Cheshire Grin stays visible

// Top-side Rabbit Chase -> "The Hall of Doors" mini-board constants (Carroll 1865, Ch. 1-2)
export const HALL_CHASE_REQUIRED = 3; // 3 top-side hits open Rabbit Hole (5 on repeat entries)
export const HALL_REPEAT_CHASE_REQUIRED = 5; // repeat entries require 5 top-side hits
export const HALL_REENTRY_COOL_S = 30; // cooldown after exiting the Hall before next chase hits charge
export const HALL_CHASE_DEDUP_S = 0.6; // prevents a single upward shot from double-charging chase
export const HALL_DURATION_S = 40; // seconds to complete 3 of 4 Hall of Doors tasks
export const HALL_TASKS_REQUIRED = 3; // complete any 3 of 4: Key, Doors, Drink & Eat, Little Door
export const HALL_DOORS_REQUIRED = 2; // 2 hits on the 4 side-door stand-up targets complete Doors
export const HALL_COMPLETE_BONUS = 1500; // big award on completing 3 of 4 Hall tasks
export const HALL_DOOR_IDS = Object.freeze(['HD_L1', 'HD_L2', 'HD_R1', 'HD_R2']);
export const HALL_FEED = Object.freeze({ x: 118, y: 178, vx: 165, vy: 95 });
export const HALL_EXIT_KICK = Object.freeze({ x: 96, y: 658, vx: 0, vy: 320 }); // deterministic return down left inlane

export const ALICE_BG_SCALE_NORMAL = 1.0;
export const ALICE_BG_SCALE_SHRUNK = 1.12; // room looks bigger while shrunk
export const ALICE_BG_SCALE_GROWN = 0.92; // room looks smaller while grown
export const ALICE_BG_SCALE_DURATION = 0.4; // seconds to ease background scale

// 6 storybook-ink stage backgrounds (one per story rank + The Trial finale)
export const ALICE_STAGE_BGS = Object.freeze([
  'img/alice/bg-alice-1-rabbithole.webp',
  'img/alice/bg-alice-2-hall.webp',
  'img/alice/bg-alice-3-pool.webp',
  'img/alice/bg-alice-4-teaparty.webp',
  'img/alice/bg-alice-5-croquet.webp',
  'img/alice/bg-alice-6-trial.webp',
]);

// 5 character oval portraits with transparent corners
export const ALICE_CHAR_PORTRAITS = Object.freeze({
  alice: 'img/alice/char-alice.webp',
  cheshire: 'img/alice/char-cheshire.webp',
  caterpillar: 'img/alice/char-caterpillar.webp',
  rabbit: 'img/alice/char-rabbit.webp',
  queen: 'img/alice/char-queen.webp',
});

// 10 on-board transparent storybook sprites (8 main board + 2 Hall of Doors: golden key & little door)
export const ALICE_SPRITES = Object.freeze({
  rabbitWatch: 'img/alice/sprite-rabbit-watch.webp',
  rabbitHop: 'img/alice/sprite-rabbit-hop.webp',
  caterpillar: 'img/alice/sprite-caterpillar.webp',
  cheshire: 'img/alice/sprite-cheshire.webp',
  grin: 'img/alice/sprite-grin.webp',
  cardGuard: 'img/alice/sprite-card-guard.webp',
  bottle: 'img/alice/sprite-bottle.webp',
  cake: 'img/alice/sprite-cake.webp',
  key: 'img/alice/sprite-alice-key.webp',
  door: 'img/alice/sprite-alice-door.webp',
});

/** Map Alice's mission progression to one of the 6 storybook stage backgrounds (0..5). */
export function getAliceBackgroundStage(missions) {
  if (!missions) return 0;
  if (missions.phase === 'finale') return 5;
  return Math.max(0, Math.min(4, missions.rankIndex | 0));
}

/** Return the target background scale for Alice's shrink/grow state (1.12 shrunk, 0.92 grown, 1.0 normal). */
export function getAliceTargetBgScale(ts) {
  if (!ts) return ALICE_BG_SCALE_NORMAL;
  if (ts.sizeMode === 'shrunk') return ALICE_BG_SCALE_SHRUNK;
  if (ts.sizeMode === 'grown') return ALICE_BG_SCALE_GROWN;
  return ALICE_BG_SCALE_NORMAL;
}

/**
 * Compute Cheshire Cat portrait opacity at the upper-left tree during the Cheshire Grin window:
 * fades in, holds briefly, then fades out early so ONLY the Cheshire Grin remains for the last ~1.45 s.
 * Under reducedMotion, snaps cleanly without fade animation.
 */
export function getCheshireCatTreeAlpha(ts, reducedMotion = false) {
  if (!ts || !(ts.cheshireTimer > 0)) return 0;
  const elapsed = Math.max(0, CHESHIRE_DURATION - ts.cheshireTimer);
  if (reducedMotion) {
    return elapsed < CHESHIRE_DURATION * 0.5 ? 1 : 0;
  }
  if (elapsed < 0.55) return elapsed / 0.55;
  if (elapsed < 1.65) return 1;
  if (elapsed < 2.55) return Math.max(0, 1 - (elapsed - 1.65) / 0.9);
  return 0;
}

/** Queue an Alice story character cameo (reusing shared cameo queue: one at a time, deduplicated & bounded). */
export function enqueueAliceCameo(ts, spec) {
  if (!ts || !ts.cameo) return;
  enqueueCameo(ts.cameo, { char: 'alice', ...spec });
}

/** Advance Alice's active cameo timer by `dt` seconds. */
export function stepAliceCameo(ts, dt) {
  if (!ts || !ts.cameo) return;
  stepCameo(ts.cameo, dt);
}

// The Little Door geometry: 26.4 u clear gap between two flush r=4.0 posts (34.4 u center-to-center)
// matching the t=4.0 flared funnel cheeks (zero lip/step!) so shrunk balls glide smoothly into the Garden,
// positioned cleanly in the open right-mid meadow (0% overlap with right mushroom wireform!),
// oriented straight toward left-flipper cradle shots. Passes r=10 (20 u) with 6.4 u spare, blocks r=14 (28 u) & r=17 (34 u).
const LD_CX = 327;
const LD_CY = 488;
const LD_UX = 0.275;
const LD_UY = -0.9614;
const LD_PX = 0.9614;
const LD_PY = 0.275;
const LD_POST_R = 4.0;
const LD_HALF_SPAN = 17.2; // 34.4 - 2*4.0 = 26.4 u clear gap
const LD_DEPTH = 44.0;
const LD_LEFT_POST = Object.freeze([LD_CX - LD_PX * LD_HALF_SPAN, LD_CY - LD_PY * LD_HALF_SPAN]);
const LD_RIGHT_POST = Object.freeze([LD_CX + LD_PX * LD_HALF_SPAN, LD_CY + LD_PY * LD_HALF_SPAN]);
const LD_LEFT_BACK = Object.freeze([LD_LEFT_POST[0] + LD_UX * LD_DEPTH, LD_LEFT_POST[1] + LD_UY * LD_DEPTH]);
const LD_RIGHT_BACK = Object.freeze([LD_RIGHT_POST[0] + LD_UX * LD_DEPTH, LD_RIGHT_POST[1] + LD_UY * LD_DEPTH]);
// Short flush outward-flaring funnel cheeks (same t=4.0 as posts -> zero lip!) guiding shrunk balls smoothly in
const LD_LEFT_FUNNEL = Object.freeze([
  LD_LEFT_POST[0] - LD_UX * 20 - LD_PX * 10,
  LD_LEFT_POST[1] - LD_UY * 20 - LD_PY * 10,
]);
const LD_RIGHT_FUNNEL = Object.freeze([
  LD_RIGHT_POST[0] - LD_UX * 20 + LD_PX * 12,
  LD_RIGHT_POST[1] - LD_UY * 20 + LD_PY * 12,
]);

export const LITTLE_DOOR = Object.freeze({
  cx: LD_CX,
  cy: LD_CY,
  ux: LD_UX,
  uy: LD_UY,
  px: LD_PX,
  py: LD_PY,
  postR: LD_POST_R,
  halfSpan: LD_HALF_SPAN,
  depth: LD_DEPTH,
  leftPost: LD_LEFT_POST,
  rightPost: LD_RIGHT_POST,
  leftBack: LD_LEFT_BACK,
  rightBack: LD_RIGHT_BACK,
  leftFunnel: LD_LEFT_FUNNEL,
  rightFunnel: LD_RIGHT_FUNNEL,
  gardenSensor: Object.freeze({
    x: LD_CX + LD_UX * 22,
    y: LD_CY + LD_UY * 22,
    r: 12.0,
  }),
});

// 3 stand-up target positions really apart across the playfield that the White Rabbit hops between
export const WHITE_RABBIT_IDS = Object.freeze(['WR0', 'WR1', 'WR2']);

// Card-guard drop target IDs on the right wall (painting 5 rose inserts red)
export const CARD_GUARD_IDS = Object.freeze(['CG1', 'CG2', 'CG3', 'CG4', 'CG5']);

function makeMushroomShrinkPts() {
  // Left mushroom ramp: enters at [218, 416], climbs stalk to shared cap crest [212, 344],
  // sweeps around left mushroom lobe [154, 338] -> [88, 396] (100% clear of upper bumpers y<=292!),
  // and glides cleanly down outer-left return [86, 540] -> [96, 686] (clear of Rabbit Hole & Hatter Scoop).
  const up = sampleCubic([218, 416], [216, 382], [218, 356], [208, 344], 8);
  const cap = sampleCubic([208, 344], [164, 330], [104, 344], [88, 400], 10);
  const down = sampleCubic([88, 400], [82, 496], [88, 594], [96, 686], 10);
  return [...up, ...cap.slice(1), ...down.slice(1)];
}

function makeMushroomGrowPts() {
  // Right mushroom ramp: enters at [290, 416], climbs stalk to shared cap crest [296, 344],
  // sweeps around right mushroom lobe [354, 338] -> [420, 396] (100% clear of upper bumpers y<=292!),
  // and glides cleanly down outer-right return [422, 540] -> [412, 686] (100% clear of Little Door & Rose Inserts!).
  const up = sampleCubic([290, 416], [292, 382], [290, 356], [300, 344], 8);
  const cap = sampleCubic([300, 344], [344, 330], [404, 344], [420, 400], 10);
  const down = sampleCubic([420, 400], [426, 496], [420, 594], [412, 686], 10);
  return [...up, ...cap.slice(1), ...down.slice(1)];
}

export const ALICE_TABLE = {
  id: 'alice',
  daylight: true,
  nameKey: 'table.alice.name',
  taglineKey: 'table.alice.tagline',
  mechanicKey: 'table.alice.mechanic',
  coverImg: 'img/cover-alice.webp',
  fieldImg: 'img/field-alice.webp',
  gravityMult: 0.98,
  bumperKick: 710,
  slingKick: 615,
  skillBands: Object.freeze([
    Object.freeze([0.15, 0.38]), // lane 2 (right)
    Object.freeze([0.39, 0.63]), // lane 1 (middle)
    Object.freeze([0.64, 0.81]), // lane 0 (left)
  ]),
  palette: {
    // Daylight storybook palette: cream paper, rose red, hedge green, soft gold, ink linework
    bgTop: '#d7dcc8',
    bgMid: '#d0d5be',
    bgBot: '#c1c9b0',
    vignette: 'rgba(42, 54, 38, 0.24)',
    wood: '#3e5339', // deep hedge green housing
    woodEdge: '#b89246', // soft antique storybook gold
    wall: '#4d6647', // hedge-green rails
    wallHighlight: '#f2e8cc', // warm cream highlight
    rail: '#b9934a', // antique brass/gold wireform
    railGlow: '#f6d88c',
    bumperA: '#b83c43', // painted rose red
    bumperB: '#d2a64c', // soft storybook gold
    bumperC: '#4c7351', // garden hedge green
    accent: '#c89b44', // soft gold
    accentSoft: 'rgba(184, 146, 70, 0.34)',
    warmGlow: '#fff4d4',
    targetLit: '#c43b42', // painted crimson rose
    targetOff: '#ece4ce', // cream playing card
    slingFill: '#3b563a', // rounded rose-bush sling
    apron: '#2e402d', // deep storybook binding green
    flipper: '#f5ecd4', // ivory parchment bat
    flipperRubber: '#b83c43', // rose-red rubber
    ink: '#242923', // engraving ink
    cream: '#f3ecd8',
    roseRed: '#c43b42',
    hedgeGreen: '#3f5f3e',
    waterLine: 'rgba(62, 83, 57, 0.14)',
  },
  spec: {
    // 3 top rollover lanes (50 u spacing -> 42 u clear channel, passes r=17 with 8 u spare!)
    topLanes: {
      xs: [168, 218, 268, 318],
      y0s: [142, 154, 166, 178],
      y1: 212,
      sensorY: 194,
    },
    // Slightly longer playful flippers with balanced gap (~39 u, passes r=17 cleanly) + earned save
    flippers: { pivotX: 148, pivotY: 868, len: 93.0, rest: 0.525, up: -0.42, omegaUp: 36, alphaUp: 6200, transfer: 0.55 },
    // Upper-left flipper by the Cheshire tree (driven by left button) feeding Cheshire's Branch, Tea-Party Spinner & Rabbit Hole!
    extraFlippers: [
      {
        id: 'upperLeft',
        side: 'left',
        pivot: { x: 36, y: 446 },
        length: 42,
        rest: 0.86,
        up: -0.44,
        strength: 1.06,
      },
    ],
    // Asymmetric Wonderland lower third: single LONG straight outlane on the LEFT (topY=638), short curved inlane on the RIGHT (topY=694);
    // wide outlanes (outX=68.5 -> 37.7 u channel, 37.0 u post clearance -> passes r=17 with >= 3 u spare!)
    inlane: {
      topY: 638,
      midY: 812,
      endX: 139,
      endY: 850,
      curved: false,
      right: { topY: 694, curved: true },
      outX: 68.5,
      guideT: 2.8,
      postR: 3.5,
      postE: 0.14,
    },
    // Plump rounded rose-bush slingshots (outer edge at 120-5.5=114.5 -> 43 u wide inlane for r=17!; c=[156,774] clears flipper crook cleanly!)
    sling: { a: [120, 682], b: [120, 748], c: [156, 774], upTilt: 1.02, rounded: true },
    apron: { leftPts: sampleCubic([22, 858], [74, 926], [124, 956], [174, 980], 8) },
    // Garden alcove walls + short flush flared funnel cheeks + smooth upper-left feed rail + asymmetric outer-wall hedge deflectors
    walls: [
      // Little Door / Garden alcove side & back walls (t=4.0 matching postR=4.0 -> zero lip!)
      { a: LITTLE_DOOR.leftPost, b: LITTLE_DOOR.leftBack, kind: 'guide', t: 4.0, e: 0.45 },
      { a: LITTLE_DOOR.rightPost, b: LITTLE_DOOR.rightBack, kind: 'guide', t: 4.0, e: 0.45 },
      { a: LITTLE_DOOR.leftBack, b: LITTLE_DOOR.rightBack, kind: 'guide', t: 4.0, e: 0.72 },
      // Short flush flared funnel cheeks guiding shrunk balls smoothly into the 26.4 u Little Door mouth
      { a: LITTLE_DOOR.leftFunnel, b: LITTLE_DOOR.leftPost, kind: 'guide', t: 4.0, e: 0.04, mu: 0.005 },
      { a: LITTLE_DOOR.rightFunnel, b: LITTLE_DOOR.rightPost, kind: 'guide', t: 4.0, e: 0.04, mu: 0.005 },
      // Smooth left-wall feed rail ending cleanly above upper-left flipper pivot (zero overhang; never wedges r=17!)
      { a: [24, 420], b: [32, 438], kind: 'guide', t: 3.5, e: 0.10, mu: 0.06 },
      // Asymmetric outer-wall hedge deflectors: higher above the long left outlane (topY=638), lower above short right outlane (topY=694)
      { a: [22, 534], b: [68.0, 562], kind: 'guide', t: 4.0, e: 0.22 },
      { a: [68.0, 562], b: [22, 620], kind: 'guide', t: 4.0, e: 0.52 },
      { a: [486, 588], b: [448.0, 620], kind: 'guide', t: 4.0, e: 0.22 },
      { a: [448.0, 620], b: [486, 652], kind: 'guide', t: 4.0, e: 0.46 },
    ],
    // Two Little Door posts (r=4.0, 34.4 u apart -> 26.4 u clear gap: passes r=10, blocks r=14 & r=17!) + funnel tips
    posts: [
      [LITTLE_DOOR.leftPost[0], LITTLE_DOOR.leftPost[1], LITTLE_DOOR.postR, 0.25],
      [LITTLE_DOOR.rightPost[0], LITTLE_DOOR.rightPost[1], LITTLE_DOOR.postR, 0.25],
      [LITTLE_DOOR.leftFunnel[0], LITTLE_DOOR.leftFunnel[1], 4.0, 0.30],
      [LITTLE_DOOR.rightFunnel[0], LITTLE_DOOR.rightFunnel[1], 4.0, 0.30],
    ],
    // 3 rose-garden bumpers cleanly ABOVE the mushroom cap crest (y<=292 vs ramp top rail y>=316; >= 40 u apart for r=17!)
    bumpers: [
      { x: 174, y: 272, r: 18, kick: 720 },
      { x: 254, y: 274, r: 18, kick: 720 },
      { x: 334, y: 272, r: 18, kick: 700 },
    ],
    // Hopping White Rabbit stand-up target: 3 positions REALLY APART (>= 165 u apart, clear of orbits, bumpers & upper flipper!)
    standTargets: [
      { id: 'WR0', bank: 'whiteRabbit', a: [35, 342], b: [35, 380] },
      { id: 'WR1', bank: 'whiteRabbit', a: [106, 204], b: [124, 228] },
      { id: 'WR2', bank: 'whiteRabbit', a: [392, 276], b: [412, 310] },
    ],
    // 5 Card-Guard drop targets on the right wall (each drops to paint a rose insert red; clear of right orbit!)
    dropTargets: [
      { id: 'CG1', bank: 'cardGuards', a: [466, 412], b: [469, 438] },
      { id: 'CG2', bank: 'cardGuards', a: [467, 444], b: [470, 470] },
      { id: 'CG3', bank: 'cardGuards', a: [468, 476], b: [471, 502] },
      { id: 'CG4', bank: 'cardGuards', a: [469, 508], b: [472, 534] },
      { id: 'CG5', bank: 'cardGuards', a: [470, 540], b: [473, 566] },
    ],
    // Two scoops: left-centre Hatter's Scoop (mode start) + upper-left Rabbit Hole (multiball lock & Super Jackpot)
    scoops: [
      {
        id: 'hatterScoop',
        x: 152,
        y: 522,
        r: 22,
        holdTime: 0.65,
        ejectVx: 215,
        ejectVy: 290,
      },
      {
        id: 'rabbitHole',
        x: 158,
        y: 398,
        r: 22,
        holdTime: 1.05,
        ejectVx: 230,
        ejectVy: 270,
      },
    ],
    // "Move Down!" Tea-Party Spinner mounted cleanly across the upper-left lane (clear of Bumper 0, passes r=17 freely!)
    spinners: [
      { id: 'teaSpinner', x0: 30, x1: 156, y: 300 },
    ],
    // Garden rollover behind Little Door + fading Cheshire Grin + upper-left Cheshire's Branch lane (upward shots only)
    rollovers: [
      { id: 'garden', x: LITTLE_DOOR.gardenSensor.x, y: LITTLE_DOOR.gardenSensor.y, r: LITTLE_DOOR.gardenSensor.r, cooldown: 0.75 },
      { id: 'cheshire', x: 254, y: 232, r: 22, cooldown: 1.2 },
      { id: 'cheshireBranch', x: 120, y: 266, r: 28, cooldown: 0.75 },
    ],
    // Two mushroom ramps sharing the middle-upper mushroom cap crest (halfWidth=24 -> 38 u clear for r=17!)
    ramps: [
      {
        id: 'mushroomShrink',
        pts: makeMushroomShrinkPts(),
        halfWidth: 24,
        apex: 0.30,
        minSpeed: 210,
        returnSpeed: 540,
        exitVx: 0,
        exitVy: 320,
      },
      {
        id: 'mushroomGrow',
        pts: makeMushroomGrowPts(),
        halfWidth: 26.0,
        apex: 0.30,
        minSpeed: 205,
        returnSpeed: 540,
        exitVx: 0,
        exitVy: 320,
      },
    ],
  },
  // Mushroom cap visual crest centered between the two ramp stalks (clear below bumpers y<=292!)
  mushroomCrest: Object.freeze({ x: 254, y: 344 }),
  // 5 rose insert positions painted red as Card Guards drop
  roseInserts: Object.freeze([
    { id: 'CG1', x: 451, y: 425 },
    { id: 'CG2', x: 452, y: 459 },
    { id: 'CG3', x: 453, y: 493 },
    { id: 'CG4', x: 454, y: 527 },
    { id: 'CG5', x: 455, y: 561 },
  ]),
};

export function buildAliceGeo() {
  return buildTableGeo(ALICE_TABLE.spec);
}

// --- "THE HALL OF DOORS" MINI-BOARD SPEC & RULES (reuses exact main lower flippers, zero outlanes) ---
// Clearances designed for all 3 Alice ball radii: R_SHRUNK (10), R_NORMAL (14), and R_GROWN (17)!
export const HALL_SPEC = Object.freeze({
  arch: Object.freeze({ cx: XC, cy: 320, r: 232 }),
  funnel: Object.freeze({ startY: 756, endX: 139, endY: 850, guideT: 3.2 }),
  apron: Object.freeze({ leftPts: Object.freeze([[22, 756], [116, 902], [174, 980]]) }),
  // Pair of crystal-table framing posts flanking the top Golden Key saucer (>= 66 u clear of arch, >= 59 u clear of saucer)
  posts: Object.freeze([
    Object.freeze([162, 198, 7.0, 0.42, 'hall-table-l']),
    Object.freeze([346, 198, 7.0, 0.42, 'hall-table-r']),
  ]),
  // 2 Victorian hall-lantern pop bumpers framing the central aisle (>= 76 u clear of side-door targets for r=17!)
  bumpers: Object.freeze([
    Object.freeze({ x: 134, y: 340, r: 17.5, kick: 660 }),
    Object.freeze({ x: 374, y: 340, r: 17.5, kick: 660 }),
  ]),
  // 4 locked Hall doors flush against the left & right walls (zero gap behind for r=10/14/17!)
  standTargets: Object.freeze([
    Object.freeze({ id: 'HD_L1', bank: 'hallDoors', a: Object.freeze([34, 316]), b: Object.freeze([34, 368]) }),
    Object.freeze({ id: 'HD_L2', bank: 'hallDoors', a: Object.freeze([34, 484]), b: Object.freeze([34, 536]) }),
    Object.freeze({ id: 'HD_R1', bank: 'hallDoors', a: Object.freeze([474, 316]), b: Object.freeze([474, 368]) }),
    Object.freeze({ id: 'HD_R2', bank: 'hallDoors', a: Object.freeze([474, 484]), b: Object.freeze([474, 536]) }),
  ]),
  // Tiny Golden Key on the three-legged glass table at top centre
  scoops: Object.freeze([
    Object.freeze({ id: 'hallKey', x: XC, y: 196, r: 26, holdTime: 0.48, ejectVx: 135, ejectVy: 340 }),
  ]),
  // DRINK ME (left bottle, shrinks to r=10), EAT ME (right cake, grows to r=17 x2), Little Door (lower-centre archway)
  rollovers: Object.freeze([
    Object.freeze({ id: 'hallDrink', x: 144, y: 472, r: 26, cooldown: 0.9 }),
    Object.freeze({ id: 'hallEat', x: 364, y: 472, r: 26, cooldown: 0.9 }),
    Object.freeze({ id: 'hallDoor', x: XC, y: 618, r: 26, cooldown: 0.9 }),
  ]),
});

let cachedHallGeo = null;
let cachedHallFlippers = null;
export function buildAliceHallGeo(mainFlippers = ALICE_TABLE.spec.flippers) {
  if (cachedHallGeo && cachedHallFlippers === mainFlippers) {
    return cachedHallGeo;
  }
  cachedHallFlippers = mainFlippers;
  cachedHallGeo = buildMiniBoardGeo(HALL_SPEC, mainFlippers);
  return cachedHallGeo;
}

export function countHallTasksDone(st) {
  if (!st) return 0;
  return (
    (st.keyDone ? 1 : 0) +
    (st.doorsDone ? 1 : 0) +
    (st.sizeDone ? 1 : 0) +
    (st.doorDone ? 1 : 0)
  );
}

function checkHallCompletion(game, mb, addScore, emitLabel) {
  const st = mb.state;
  if (st.completed || countHallTasksDone(st) < HALL_TASKS_REQUIRED) return false;
  st.completed = true;
  addScore(HALL_COMPLETE_BONUS);
  emitLabel('label.hallComplete', HALL_COMPLETE_BONUS, XC, 320, true);
  game.frameEvents.push({ kind: 'jackpot' });
  game.frameEvents.push({ kind: 'garden', x: XC, y: 618 });
  game.exitMiniBoard('complete');
  return true;
}

ALICE_TABLE.miniBoards = Object.freeze({
  hall: Object.freeze({
    id: 'hall',
    spec: HALL_SPEC,
    bg: 'img/alice/mini-alice-hall.webp',
    durationS: HALL_DURATION_S,
    titleKey: 'mini.alice.hall.title',
    goalKey: 'mini.alice.hall.goal',
    holdDuration: 0.65,
    exitHoldDuration: 0.60,
    returnBallSaveS: 2.5,
    feed: HALL_FEED,
    exitKick: HALL_EXIT_KICK,
    buildGeo: (mainFlippers) => buildAliceHallGeo(mainFlippers || ALICE_TABLE.spec.flippers),
    createState: () => ({
      keyDone: false,
      keyHits: 0,
      keyEjectSign: 1,
      doorsDone: false,
      doorsHits: 0,
      doorTargetsHit: { HD_L1: false, HD_L2: false, HD_R1: false, HD_R2: false },
      drinkHit: false,
      eatHit: false,
      sizeDone: false,
      sizeMode: 'normal', // 'normal' | 'shrunk' | 'grown' (isolated to mini-board ball!)
      doorDone: false,
      littleDoorHits: 0,
      completed: false,
    }),
    formatGoal: (mb, lang, translateFn) => {
      const doneCount = Math.min(HALL_TASKS_REQUIRED, countHallTasksDone(mb.state));
      return `${translateFn(lang, 'mini.alice.hall.goal')} (${doneCount}/${HALL_TASKS_REQUIRED})`;
    },
    onEnter: (game) => {
      const ts = game.tableState;
      ts.hallEntries = (ts.hallEntries || 0) + 1;
      game.frameEvents.push({ kind: 'rabbitTick' });
      enqueueAliceCameo(ts, { char: 'alice', textKey: 'cameo.alice.hallEnter' });
    },
    step: (game, mb, events) => {
      const st = mb.state;
      const sc = game.world.geo.scoops && game.world.geo.scoops[0];
      if (!sc || sc.id !== 'hallKey') return;
      for (let i = 0; i < game.world.balls.length; i++) {
        const b = game.world.balls[i];
        if (b.scoopId === 'hallKey') {
          b.scoopTimer -= STEP;
          if (b.scoopTimer <= 0) {
            const sign = st.keyEjectSign || 1;
            st.keyEjectSign = -sign;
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
      const ball = game.world.balls[0] || null;
      const grownMult = ball && (ball.r || R_NORMAL) >= 15.5 ? 2 : 1;

      if (ev.kind === 'bumper') {
        addScore(Math.round(75 * grownMult));
      } else if (ev.kind === 'scoop' && ev.id === 'hallKey') {
        st.keyHits++;
        if (!st.keyDone) {
          st.keyDone = true;
          const pts = Math.round(480 * grownMult);
          addScore(pts);
          emitLabel('label.hallKey', pts, XC, 246, true);
          game.frameEvents.push({ kind: 'chime', step: 5 });
          checkHallCompletion(game, mb, addScore, emitLabel);
        } else {
          const pts = Math.round(220 * grownMult);
          addScore(pts);
          emitLabel('label.hallKey', pts, XC, 246);
          game.frameEvents.push({ kind: 'chime', step: 3 });
        }
      } else if (ev.kind === 'target' && ev.bank === 'hallDoors') {
        st.doorTargetsHit[ev.id] = true;
        st.doorsHits++;
        addScore(Math.round(160 * grownMult));
        game.frameEvents.push({ kind: 'chime', step: 2 });
        if (!st.doorsDone && st.doorsHits >= HALL_DOORS_REQUIRED) {
          st.doorsDone = true;
          const pts = Math.round(420 * grownMult);
          addScore(pts);
          emitLabel('label.hallDoors', pts, ev.x < XC ? 124 : 384, ev.y, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          checkHallCompletion(game, mb, addScore, emitLabel);
        }
      } else if (ev.kind === 'rollover' && ev.id === 'hallDrink') {
        if (ball) setBallSizeTarget(ball, R_SHRUNK, 1.15);
        st.sizeMode = 'shrunk';
        st.drinkHit = true;
        game.frameEvents.push({ kind: 'sizeShrink', x: ev.x, y: ev.y });
        if (!st.sizeDone && st.drinkHit && st.eatHit) {
          st.sizeDone = true;
          addScore(440);
          emitLabel('label.hallSizeDone', 440, 144, 442, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          checkHallCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(180);
          emitLabel('label.hallDrinkMe', 180, 144, 442);
        }
      } else if (ev.kind === 'rollover' && ev.id === 'hallEat') {
        if (ball) setBallSizeTarget(ball, R_GROWN, 0.85);
        st.sizeMode = 'grown';
        st.eatHit = true;
        game.frameEvents.push({ kind: 'sizeGrow', x: ev.x, y: ev.y });
        if (!st.sizeDone && st.drinkHit && st.eatHit) {
          st.sizeDone = true;
          addScore(440);
          emitLabel('label.hallSizeDone', 440, 364, 442, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          checkHallCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(180);
          emitLabel('label.hallEatMe', 180, 364, 442);
        }
      } else if (ev.kind === 'rollover' && ev.id === 'hallDoor') {
        const isShrunk = !!(ball && (ball.r || R_NORMAL) <= R_SHRUNK + 1.5);
        const isUpward = !!(ball && ball.vy < -100);
        if (!isShrunk && !isUpward) {
          ev.rejected = true;
          return;
        }
        st.littleDoorHits++;
        game.frameEvents.push({ kind: 'garden', x: ev.x, y: ev.y });
        if (!st.doorDone) {
          st.doorDone = true;
          const pts = Math.round(480 * grownMult);
          addScore(pts);
          emitLabel('label.hallLittleDoor', pts, XC, 584, true);
          game.frameEvents.push({ kind: 'chime', step: 5 });
          checkHallCompletion(game, mb, addScore, emitLabel);
        } else {
          const pts = Math.round(220 * grownMult);
          addScore(pts);
          emitLabel('label.hallLittleDoor', pts, XC, 584);
        }
      }
    },
    onExit: (game, mb, reason) => {
      const ts = game.tableState;
      ts.hallReentryCool = HALL_REENTRY_COOL_S;
      if (reason === 'complete') {
        ts.hallCompletions = (ts.hallCompletions || 0) + 1;
        ts.jackpotValue = Math.min(3000, ts.jackpotValue + 250);
        enqueueAliceCameo(ts, {
          char: 'alice',
          chars: ['alice', 'rabbit'],
          textKey: 'cameo.alice.hallComplete',
        });
        // Tie Hall completion into Alice's story ranks (while keeping every rank completable directly!)
        if (game.missions && game.missions.phase === 'active') {
          if (game.missions.rankIndex === 1 && game.missions.progress === 0) {
            ts.sizeMode = 'shrunk';
            ts.sizeDuration = game.mode === 'calm' ? 30.0 : 20.0;
            ts.sizeTimer = ts.sizeDuration;
            const b0 = game.world.balls[0];
            if (b0) setBallSizeTarget(b0, R_SHRUNK, 1.15);
            game.frameEvents.push({ kind: 'sizeShrink', x: HALL_EXIT_KICK.x, y: HALL_EXIT_KICK.y });
          }
          game.notifyMissionEvent({ kind: 'cheshireSpot' });
        }
      } else if (reason === 'timer') {
        enqueueAliceCameo(ts, { char: 'rabbit', textKey: 'cameo.alice.hallTimer' });
      } else if (reason === 'drain') {
        enqueueAliceCameo(ts, { char: 'alice', textKey: 'cameo.alice.hallDrain' });
      }
    },
  }),
});

export function createAliceState() {
  return {
    // Size mechanic (Caterpillar's mushroom)
    sizeMode: 'normal', // 'normal' | 'shrunk' | 'grown'
    sizeTimer: 0,
    sizeDuration: 20,
    gardenVisits: 0,

    // Rabbit-Hole Multiball & hopping White Rabbit
    rabbitPos: 0, // 0 | 1 | 2
    rabbitHopTimer: RABBIT_HOP_PERIOD,
    lockLit: false,
    locks: 0, // 0..3
    multiball: false, // true during either Rabbit-Hole 3-ball or Trial 2-ball (used by 10 s saver)
    rabbitMultiball: false, // true ONLY during Rabbit-Hole 3-lock multiball (Tarts/Super Jackpot & lock reset)
    multiballSaverLeft: 0,
    jackpotValue: 900,
    jackpotsScored: 0,
    multiballJackpotsSinceSuper: 0,
    superJackpotLit: false,
    superJackpotsScored: 0,
    subwayProg: 0, // 0..1 visual subway progress while a ball is in rabbitHole

    // Card Guards & painted roses & earned outlane save
    rosesPainted: { CG1: false, CG2: false, CG3: false, CG4: false, CG5: false },
    croquetValue: 540,
    dropResetTimer: 0,
    cardSaveLit: false, // earned Classic outlane save (one use per light)
    cardSaveTimer: 0,

    // Cheshire Grin (fades in for 4 s every 15 s of real play)
    cheshireCycleTimer: 6.0, // first grin arrives after 6 s of real play, then every 15 s
    cheshireTimer: 0, // > 0 while visible
    cheshireAlpha: 0,
    cheshireHits: 0,

    // Upper-playfield challenge: Cheshire's Branch lane & "Move Down!" Tea-Party Spinner
    branchHits: 0,
    teaSpinnerHits: 0,
    teaSpinnerAngle: 0,
    teaSpinnerVel: 0,
    teaSpinnerTickAccum: 0,
    mushroomHits: 0,

    // Top-side Rabbit Chase -> "The Hall of Doors" mini-board (opened at Rabbit Hole scoop)
    rabbitChase: 0,
    rabbitChaseCool: 0,
    hallLit: false,
    hallEntries: 0,
    hallCompletions: 0,
    hallReentryCool: 0,

    // Story character cameo queue (reusing shared cameo system)
    cameo: createCameoState({
      char: 'alice',
      textKey: 'cameo.alice.start',
      duration: CAMEO_DURATION,
    }),
  };
}

/** Initialize step-0 world flags (hiddenTargets & hiddenRollovers) immediately at game creation. */
export function initAliceWorld(game) {
  syncDynamicSensors(game);
}

/** Check if a ball is currently inside the Garden alcove behind the Little Door. */
export function isInsideGardenAlcove(b) {
  if (!b) return false;
  const dx = b.x - LITTLE_DOOR.cx;
  const dy = b.y - LITTLE_DOOR.cy;
  const along = dx * LITTLE_DOOR.ux + dy * LITTLE_DOOR.uy;
  const side = Math.abs(dx * LITTLE_DOOR.px + dy * LITTLE_DOOR.py);
  return along > -6 && along < LITTLE_DOOR.depth + 8 && side < LITTLE_DOOR.halfSpan + 4;
}

/** True iff at least one active ball is physically shrunk enough to pass through the Little Door. */
export function isLittleDoorLit(game) {
  const balls = game && game.world ? game.world.balls : null;
  if (!balls) return false;
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (!b) continue;
    if ((b.r || R_NORMAL) <= R_SHRUNK + 1.5) return true;
  }
  return false;
}

/** Reset a single ball's size smoothly or immediately back to normal (r=14).
 * Never grows or snaps a ball that is currently inside the Garden alcove behind the Little Door. */
export function resetBallSize(ball, immediate = false) {
  if (!ball) return;
  if (
    ball.layer === 0 &&
    !ball.scoopId &&
    (ball.r || R_NORMAL) <= R_NORMAL - 0.5 &&
    isInsideGardenAlcove(ball)
  ) {
    ball.targetR = R_SHRUNK;
    ball.kickScale = 1.15;
    ball.rSpeed = Math.max(ball.rSpeed || 12, 12);
    ball.alcoveHeld = true;
    return;
  }
  ball.targetR = R_NORMAL;
  ball.kickScale = 1;
  ball.rSpeed = Math.max(8, Math.abs(R_NORMAL - (ball.r || R_NORMAL)) / 0.4);
  if (immediate) ball.r = R_NORMAL;
}

/** Reset all Alice balls and table size state to normal (on drain, lock, or multiball start). */
export function resetAliceSizes(game, immediate = false) {
  const ts = game.tableState;
  if (ts) {
    ts.sizeMode = 'normal';
    ts.sizeTimer = 0;
  }
  for (let i = 0; i < game.world.balls.length; i++) {
    resetBallSize(game.world.balls[i], immediate);
  }
}

function setBallSizeTarget(ball, targetR, kickScale) {
  ball.targetR = targetR;
  ball.kickScale = kickScale;
  ball.rSpeed = Math.max(8, Math.abs(targetR - (ball.r || R_NORMAL)) / 0.4);
}

/** Sync which White Rabbit target is collidable and whether Cheshire Grin sensor is active. */
function syncDynamicSensors(game) {
  const ts = game.tableState;
  if (!game.world.hiddenTargets) game.world.hiddenTargets = Object.create(null);
  for (let i = 0; i < WHITE_RABBIT_IDS.length; i++) {
    game.world.hiddenTargets[WHITE_RABBIT_IDS[i]] = i !== ts.rabbitPos;
  }
  if (!game.world.hiddenRollovers) game.world.hiddenRollovers = Object.create(null);
  game.world.hiddenRollovers.cheshire = ts.cheshireTimer <= 0;
}

/** Check if any active ball is close to a target segment (prevents pop-up ejection when spawning targets). */
function isBallNearSeg(balls, a, b, margin = 8) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  for (let i = 0; i < balls.length; i++) {
    const ball = balls[i];
    if (!ball || ball.layer !== 0 || ball.scoopId) continue;
    let t = len2 > 0 ? ((ball.x - a[0]) * dx + (ball.y - a[1]) * dy) / len2 : 0;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const cx = a[0] + dx * t;
    const cy = a[1] + dy * t;
    const reach = (ball.r || R_NORMAL) + 6 + margin;
    if (Math.hypot(ball.x - cx, ball.y - cy) < reach) return true;
  }
  return false;
}

export function stepAliceTable(game, events) {
  const ts = game.tableState;
  const isRealPlay = game.phase === 'playing' && !game.tilted;

  // 0. Advance story character cameo queue (paused/hidden at gameover)
  if (game.phase !== 'gameover') {
    stepAliceCameo(ts, STEP);
  }

  // 0a. Decay Hall of Doors re-entry & chase deduplication timers during real play
  if (isRealPlay) {
    if (ts.hallReentryCool > 0) ts.hallReentryCool = Math.max(0, ts.hallReentryCool - STEP);
    if (ts.rabbitChaseCool > 0) ts.rabbitChaseCool = Math.max(0, ts.rabbitChaseCool - STEP);
  }

  // 0b. Decay "Move Down!" Tea-Party Spinner blade rotation & emit soft porcelain clicks
  if (ts.teaSpinnerVel > 0.2) {
    const dAng = ts.teaSpinnerVel * STEP;
    ts.teaSpinnerAngle += dAng;
    ts.teaSpinnerTickAccum += dAng;
    if (ts.teaSpinnerTickAccum >= Math.PI) {
      ts.teaSpinnerTickAccum -= Math.PI;
      events.push({ kind: 'spinnerTick', id: 'teaSpinner' });
    }
    ts.teaSpinnerVel *= Math.exp(-3.4 * STEP);
    if (ts.teaSpinnerVel <= 0.2) ts.teaSpinnerVel = 0;
  }

  // 1. Earned outlane save timer & world sync (Classic mode, one use per light)
  if (ts.cardSaveTimer > 0) {
    ts.cardSaveTimer = Math.max(0, ts.cardSaveTimer - STEP);
    if (ts.cardSaveTimer === 0) ts.cardSaveLit = false;
  }
  game.world.outlaneSaveY = 768;
  const saveActive = !game.world.outlaneSaver && ts.cardSaveLit;
  game.world.outlaneSaveLeft = saveActive;
  game.world.outlaneSaveRight = saveActive;

  // 2. Any already-shrunk ball inside the Garden alcove ALWAYS targets r=10 until it is out + gentle exit nudge if stalled
  let anyInGarden = false;
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (
      b.layer === 0 &&
      !b.scoopId &&
      (b.r || R_NORMAL) <= R_NORMAL - 0.5 &&
      isInsideGardenAlcove(b)
    ) {
      anyInGarden = true;
      b.targetR = R_SHRUNK;
      b.kickScale = 1.15;
      b.rSpeed = Math.max(b.rSpeed || 12, 12);
      b.alcoveHeld = true;
      // If ball slows down deep inside the garden, gently roll it back out through the Little Door
      const outwardV = -(b.vx * LITTLE_DOOR.ux + b.vy * LITTLE_DOOR.uy);
      if (outwardV < 55 && Math.hypot(b.vx, b.vy) < 110) {
        b.vx -= LITTLE_DOOR.ux * 220 * STEP;
        b.vy -= LITTLE_DOOR.uy * 220 * STEP;
      }
    } else if (b.alcoveHeld) {
      b.alcoveHeld = false;
      if (ts.sizeMode !== 'shrunk') {
        resetBallSize(b, false);
      }
    }
  }

  // 3. Size timer countdown (real play only; pauses expiration while inside Garden alcove)
  if (isRealPlay && ts.sizeMode !== 'normal' && ts.sizeTimer > 0) {
    if (anyInGarden && ts.sizeMode === 'shrunk') {
      ts.sizeTimer = Math.max(ts.sizeTimer, 1.5);
    } else {
      ts.sizeTimer = Math.max(0, ts.sizeTimer - STEP);
      if (ts.sizeTimer === 0) {
        const wasShrunk = ts.sizeMode === 'shrunk';
        ts.sizeMode = 'normal';
        for (let i = 0; i < game.world.balls.length; i++) {
          resetBallSize(game.world.balls[i], false);
        }
        // Rank 2 ("Drink Me") step 1 is tied to the shrink timer: reset when shrink ends
        if (
          wasShrunk &&
          game.missions &&
          game.missions.phase === 'active' &&
          game.missions.rankIndex === 1 &&
          game.missions.progress === 1
        ) {
          game.missions.progress = 0;
          game.missions.comboTimer = null;
        }
      }
    }
  }

  // Sync Rank 2 ("Drink Me") with the live shrink state & timer:
  // If Rank 2 starts while the ball is ALREADY shrunk, advance immediately to step 1 (Little Door);
  // keep Classic comboTimer locked to ts.sizeTimer (hiding seconds while held in the garden), and reset if shrink expires.
  if (game.missions) game.missions.timerHeld = false;
  if (
    isRealPlay &&
    game.missions &&
    game.missions.phase === 'active' &&
    game.missions.rankIndex === 1
  ) {
    const heldInGarden = anyInGarden && ts.sizeMode === 'shrunk';
    if (game.missions.progress === 0 && ts.sizeMode === 'shrunk' && ts.sizeTimer > 2.0 && isLittleDoorLit(game)) {
      game.missions.progress = 1;
      game.missions.timerHeld = heldInGarden;
      game.missions.comboTimer = heldInGarden ? null : (game.mode === 'classic' ? ts.sizeTimer : null);
    } else if (game.missions.progress === 1) {
      if (ts.sizeMode === 'shrunk' && ts.sizeTimer > 0) {
        game.missions.timerHeld = heldInGarden;
        game.missions.comboTimer = heldInGarden ? null : (game.mode === 'classic' ? ts.sizeTimer : null);
      } else if (!isLittleDoorLit(game)) {
        game.missions.progress = 0;
        game.missions.comboTimer = null;
        game.missions.timerHeld = false;
      }
    }
  }

  // 4. Hopping White Rabbit timer (real play only, hops every ~6 s; defers if a ball overlaps next spot)
  if (isRealPlay) {
    ts.rabbitHopTimer -= STEP;
    if (ts.rabbitHopTimer <= 0) {
      const nextPos = (ts.rabbitPos + 1) % WHITE_RABBIT_IDS.length;
      const nextTg = game.world.geo.standTargets.find((tg) => tg.id === WHITE_RABBIT_IDS[nextPos]);
      if (nextTg && isBallNearSeg(game.world.balls, nextTg.a, nextTg.b, 8)) {
        ts.rabbitHopTimer = 0.25;
      } else {
        ts.rabbitHopTimer = RABBIT_HOP_PERIOD;
        ts.rabbitPos = nextPos;
      }
    }
  }

  // 5. Cheshire Grin cycle (real play only: fades in for ~4 s every ~15 s)
  if (isRealPlay) {
    if (ts.cheshireTimer > 0) {
      ts.cheshireTimer = Math.max(0, ts.cheshireTimer - STEP);
      const elapsed = CHESHIRE_DURATION - ts.cheshireTimer;
      const fadeIn = Math.min(1, elapsed / 0.55);
      const fadeOut = Math.min(1, ts.cheshireTimer / 0.55);
      ts.cheshireAlpha = Math.min(fadeIn, fadeOut);
      if (ts.cheshireTimer === 0) {
        ts.cheshireCycleTimer = CHESHIRE_PERIOD;
        ts.cheshireAlpha = 0;
      }
    } else {
      ts.cheshireAlpha = 0;
      ts.cheshireCycleTimer -= STEP;
      if (ts.cheshireCycleTimer <= 0) {
        ts.cheshireTimer = CHESHIRE_DURATION;
        ts.cheshireAlpha = 0.05;
      }
    }
  }

  syncDynamicSensors(game);

  // 6. Multiball ball saver & end detection
  if (ts.multiballSaverLeft > 0) {
    ts.multiballSaverLeft = Math.max(0, ts.multiballSaverLeft - STEP);
  }
  if ((ts.multiball || ts.rabbitMultiball) && game.world.balls.length <= 1 && game.pendingLaunches === 0) {
    ts.multiball = false;
    if (ts.rabbitMultiball) {
      ts.rabbitMultiball = false;
      ts.locks = 0;
      ts.multiballJackpotsSinceSuper = 0;
      ts.superJackpotLit = false;
      ts.jackpotValue = 900;
    }
  }

  // 7. Reset Card Guard drop target bank after brief pause (defer if any ball overlaps a guard)
  if (ts.dropResetTimer > 0) {
    ts.dropResetTimer -= STEP;
    if (ts.dropResetTimer <= 0) {
      const blocked = game.world.geo.dropTargets.some((dtg) =>
        isBallNearSeg(game.world.balls, dtg.a, dtg.b, 8),
      );
      if (blocked) {
        ts.dropResetTimer = 0.25;
      } else {
        for (const id of CARD_GUARD_IDS) {
          game.world.dropTargets[id] = false;
          ts.rosesPainted[id] = false;
        }
        events.push({ kind: 'dropBankReset', bank: 'cardGuards' });
      }
    }
  }

  // 8. Auto-eject balls held in Hatter's Scoop or Rabbit Hole (angled, with re-capture cooldown)
  let subwayActive = false;
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.scoopId === 'hatterScoop' || b.scoopId === 'rabbitHole') {
      const sc = game.world.geo.scoops.find((s) => s.id === b.scoopId);
      if (!sc) continue;
      b.scoopTimer -= STEP;
      if (b.scoopId === 'rabbitHole') {
        subwayActive = true;
        ts.subwayProg = Math.max(0, Math.min(1, 1 - b.scoopTimer / sc.holdTime));
      }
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
  if (!subwayActive) ts.subwayProg = 0;
}

/** Advance top-side Rabbit Chase (N=3 -> opens the Rabbit Hole for "The Hall of Doors" mini-board). */
function advanceRabbitChase(game, addScore, emitLabel, dedupUpper = false) {
  const ts = game.tableState;
  if (game.miniBoard || game.deferredMiniBoard) return false;
  if (ts.hallLit || ts.hallReentryCool > 0) return false;
  if (dedupUpper && ts.rabbitChaseCool > 0) return false;
  const needed = (ts.hallEntries || 0) > 0 ? HALL_REPEAT_CHASE_REQUIRED : HALL_CHASE_REQUIRED;
  ts.rabbitChase = Math.min(needed, (ts.rabbitChase || 0) + 1);
  if (dedupUpper) ts.rabbitChaseCool = HALL_CHASE_DEDUP_S;
  if (ts.rabbitChase >= needed) {
    ts.hallLit = true;
    addScore(200);
    emitLabel('label.hallOpen', 200, XC, 146, true);
    game.frameEvents.push({ kind: 'chime', step: 4 });
    game.frameEvents.push({ kind: 'rabbitTick' });
  }
  return true;
}

/** Enter (or defer) "The Hall of Doors" mini-board when the ball drops into the opened Rabbit Hole. */
function tryEnterHallOfDoors(game, ev, emitLabel) {
  const ts = game.tableState;
  if (!ts.hallLit || game.miniBoard || game.deferredMiniBoard) return null;
  const holdPos =
    Number.isFinite(ev.x) && Number.isFinite(ev.y) ? { x: ev.x, y: ev.y } : { x: 158, y: 398 };
  const res = game.enterMiniBoard('hall', {
    holdPos,
    ballId: ev.ballId,
    exitKick: HALL_EXIT_KICK,
  });
  if (res === 'entering' || res === 'deferred') {
    ts.hallLit = false;
    ts.rabbitChase = 0;
    if (res === 'entering') {
      emitLabel('label.enteringHall', 0, holdPos.x + 24, Math.max(150, holdPos.y - 24), true);
      game.frameEvents.push({ kind: 'rabbitTick' });
    }
  }
  return res;
}

export function onAliceEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;
  const ball = ev.ballId
    ? game.world.balls.find((b) => b.id === ev.ballId)
    : game.world.balls.length === 1
      ? game.world.balls[0]
      : null;
  // Per-ball x2 grown scoring based strictly on THIS ball's radius (never table-wide)
  const grownMult = ball && (ball.r || R_NORMAL) >= 15.5 ? 2 : 1;
  const scoreHit = (pts) => {
    const val = Math.round(pts * grownMult);
    addScore(val);
    return val;
  };

  if (ev.kind === 'bumper') {
    scoreHit(54);
  } else if (ev.kind === 'sling') {
    scoreHit(32);
  } else if (ev.kind === 'laneLit') {
    if (grownMult > 1) addScore(80); // top lanes also double while grown
  } else if (ev.kind === 'lanesComplete') {
    const pts = scoreHit(200);
    emitLabel('label.topLanesChase', pts, XC, 174);
    game.frameEvents.push({ kind: 'chime', step: 3 });
    advanceRabbitChase(game, addScore, emitLabel);
    game.notifyMissionEvent({ kind: 'lanesComplete', x: ev.x, y: ev.y });
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.cardSaveLit = false;
    ts.cardSaveTimer = 0;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    const pts = scoreHit(140);
    emitLabel('label.roseSave', pts, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'target' && ev.bank === 'whiteRabbit') {
    const pts = scoreHit(290);
    ts.lockLit = true;
    ts.rabbitHopTimer = RABBIT_HOP_PERIOD;
    ts.rabbitPos = (ts.rabbitPos + 1) % WHITE_RABBIT_IDS.length;
    syncDynamicSensors(game);
    emitLabel('label.whiteRabbit', pts, ev.x + 36, ev.y - 10);
    game.frameEvents.push({ kind: 'rabbitTick' });
    enqueueAliceCameo(ts, { char: 'rabbit', textKey: 'cameo.alice.rabbit' });
    advanceRabbitChase(game, addScore, emitLabel);
  } else if (ev.kind === 'dropTarget' && ev.bank === 'cardGuards') {
    const pts = scoreHit(240);
    ts.rosesPainted[ev.id] = true;
    const allDown = CARD_GUARD_IDS.every((id) => game.world.dropTargets[id]);
    if (allDown) {
      const bankPts = scoreHit(700);
      ts.croquetValue = Math.min(1800, ts.croquetValue + 200);
      ts.cardSaveLit = true;
      ts.cardSaveTimer = 22.0;
      ts.dropResetTimer = 0.7;
      emitLabel('label.rosesPainted', bankPts, 382, 485, true);
      game.frameEvents.push({ kind: 'chime', step: 4 });
      enqueueAliceCameo(ts, { char: 'queen', textKey: 'cameo.alice.roses' });
      game.notifyMissionEvent({ kind: 'cardBankComplete' });
    } else if (pts > 0) {
      game.frameEvents.push({ kind: 'chime', step: 1 });
    }
  } else if (ev.kind === 'scoop' && ev.id === 'hatterScoop') {
    const pts = scoreHit(390);
    emitLabel('label.hatterScoop', pts, ev.x + 20, ev.y - 24);
    game.frameEvents.push({ kind: 'teaClink' });
  } else if (ev.kind === 'scoop' && ev.id === 'rabbitHole') {
    if (ts.rabbitMultiball) {
      if (ts.superJackpotLit) {
        const superPts = scoreHit(ts.jackpotValue * 2);
        ts.superJackpotsScored++;
        ts.superJackpotLit = false;
        ts.multiballJackpotsSinceSuper = 0;
        emitLabel('label.superJackpot', superPts, 254, 300, true);
        game.frameEvents.push({ kind: 'jackpot' });
        game.awardExtraBallEligible();
      } else {
        const pts = scoreHit(440);
        emitLabel('label.rabbitHole', pts, ev.x + 28, ev.y - 24);
      }
      if (ts.hallLit) tryEnterHallOfDoors(game, ev, emitLabel);
    } else if (ts.lockLit && !game.isTableMultiballBlocked()) {
      // Lock ball! Reset ball radius to 14 on ball lock (and on multiball start)
      if (ball) resetBallSize(ball, true);
      ts.sizeMode = 'normal';
      ts.sizeTimer = 0;
      ts.lockLit = false;
      ts.locks = Math.min(3, ts.locks + 1);
      const pts = scoreHit(540);
      game.frameEvents.push({ kind: 'chime', step: ts.locks });
      if (ts.locks >= 3) {
        ts.multiball = true;
        ts.rabbitMultiball = true;
        ts.multiballSaverLeft = 10.0;
        ts.jackpotValue = 900;
        ts.multiballJackpotsSinceSuper = 0;
        ts.superJackpotLit = false;
        resetAliceSizes(game, true);
        const needed = Math.max(0, 3 - (game.world.balls.length + game.pendingLaunches));
        game.queueMultiball(needed);
        const mbPts = scoreHit(1250);
        emitLabel('label.rabbitMultiball', mbPts, 254, 330, true);
        game.frameEvents.push({ kind: 'multiballStart' });
        enqueueAliceCameo(ts, { char: 'rabbit', textKey: 'cameo.alice.multiball' });
        if (ts.hallLit) tryEnterHallOfDoors(game, ev, emitLabel);
      } else {
        const hallRes = ts.hallLit ? tryEnterHallOfDoors(game, ev, emitLabel) : null;
        if (hallRes !== 'entering') {
          emitLabel('label.rabbitLocked', pts, ev.x + 26, ev.y - 24);
        }
      }
    } else {
      const pts = scoreHit(340);
      const hallRes = ts.hallLit ? tryEnterHallOfDoors(game, ev, emitLabel) : null;
      if (hallRes !== 'entering') {
        emitLabel('label.rabbitHole', pts, ev.x + 26, ev.y - 24);
      }
    }
  } else if (ev.kind === 'ramp' && ev.id === 'mushroomShrink') {
    ts.mushroomHits++;
    if (ts.rabbitMultiball) {
      const jp = scoreHit(ts.jackpotValue);
      ts.jackpotsScored++;
      ts.multiballJackpotsSinceSuper++;
      ts.jackpotValue = Math.min(4500, Math.round(ts.jackpotValue * 1.5));
      if (ts.multiballJackpotsSinceSuper >= 2) {
        ts.superJackpotLit = true;
      }
      emitLabel('label.tartsJackpot', jp, 254, 290, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      const pts = scoreHit(560);
      emitLabel('label.shrunk', pts, 196, 330);
    }
    ts.sizeMode = 'shrunk';
    ts.sizeDuration = game.mode === 'calm' ? 30.0 : 20.0;
    ts.sizeTimer = ts.sizeDuration;
    if (ball) setBallSizeTarget(ball, R_SHRUNK, 1.15);
    game.frameEvents.push({ kind: 'sizeShrink', x: ev.x, y: ev.y });
    enqueueAliceCameo(ts, { char: 'alice', textKey: 'cameo.alice.shrink' });
    if (ts.mushroomHits === 1 || ts.mushroomHits % 3 === 0) {
      enqueueAliceCameo(ts, { char: 'caterpillar', textKey: 'cameo.alice.caterpillar' });
    }
    if (game.missions && game.missions.phase === 'active' && game.missions.rankIndex === 3) {
      game.frameEvents.push({ kind: 'teaClink' });
    }
  } else if (ev.kind === 'ramp' && ev.id === 'mushroomGrow') {
    ts.mushroomHits++;
    if (ts.rabbitMultiball) {
      const jp = scoreHit(ts.jackpotValue);
      ts.jackpotsScored++;
      ts.multiballJackpotsSinceSuper++;
      ts.jackpotValue = Math.min(4500, Math.round(ts.jackpotValue * 1.5));
      if (ts.multiballJackpotsSinceSuper >= 2) {
        ts.superJackpotLit = true;
      }
      emitLabel('label.tartsJackpot', jp, 254, 290, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      const pts = scoreHit(560);
      emitLabel('label.grown', pts, 310, 330);
    }
    ts.sizeMode = 'grown';
    ts.sizeDuration = 20.0;
    ts.sizeTimer = 20.0;
    if (ball) setBallSizeTarget(ball, R_GROWN, 0.85);
    game.frameEvents.push({ kind: 'sizeGrow', x: ev.x, y: ev.y });
    enqueueAliceCameo(ts, { char: 'alice', textKey: 'cameo.alice.grow' });
    if (ts.mushroomHits === 1 || ts.mushroomHits % 3 === 0) {
      enqueueAliceCameo(ts, { char: 'caterpillar', textKey: 'cameo.alice.caterpillar' });
    }
    if (game.missions && game.missions.phase === 'active' && game.missions.rankIndex === 3) {
      game.frameEvents.push({ kind: 'teaClink' });
    }
  } else if (ev.kind === 'rollover' && ev.id === 'garden') {
    ts.gardenVisits++;
    const pts = scoreHit(1600);
    emitLabel('label.theGarden', pts, LITTLE_DOOR.cx - 10, LITTLE_DOOR.cy - 34, true);
    game.frameEvents.push({ kind: 'garden', x: ev.x, y: ev.y });
    enqueueAliceCameo(ts, { char: 'alice', textKey: 'cameo.alice.garden' });
    game.notifyMissionEvent({ kind: 'garden', x: ev.x, y: ev.y });
  } else if (ev.kind === 'rollover' && ev.id === 'cheshireBranch') {
    // Upper-left "Cheshire's Branch" lane: upward/active shots only (reject passive downward balls)
    if (ball && ball.vy > -60) {
      ev.rejected = true;
      return;
    }
    ts.branchHits++;
    const pts = scoreHit(480);
    emitLabel('label.cheshireBranch', pts, 146, 260, ts.rabbitMultiball);
    game.frameEvents.push({ kind: 'chime', step: 4 });
    // Summon/refresh the Cheshire Cat at the tree & activate the Cheshire Grin target!
    if (ts.cheshireTimer <= 0) {
      ts.cheshireTimer = CHESHIRE_DURATION;
      ts.cheshireAlpha = 0.05;
      syncDynamicSensors(game);
    }
    enqueueAliceCameo(ts, { char: 'cheshire', textKey: 'cameo.alice.cheshire' });
    advanceRabbitChase(game, addScore, emitLabel, true);
  } else if (ev.kind === 'spinner' && ev.id === 'teaSpinner') {
    // "Move one place on!" Tea-Party Spinner: upward passes only (reject passive downward drops)
    if (ev.dir > 0) {
      ev.rejected = true;
      return;
    }
    ts.teaSpinnerHits++;
    ts.teaSpinnerVel = Math.min(48, ts.teaSpinnerVel + Math.max(12, (ev.speed || 420) * 0.036));
    const pts = scoreHit(260 + Math.min(110, Math.round((ev.speed || 420) * 0.11)));
    game.frameEvents.push({ kind: 'teaClink' });
    if (ts.teaSpinnerHits % 3 === 0) {
      const bonus = scoreHit(480);
      emitLabel('label.moveDown', pts + bonus, 108, 304, true);
      enqueueAliceCameo(ts, { char: 'alice', textKey: 'cameo.alice.teaparty' });
      advanceRabbitChase(game, addScore, emitLabel, true);
    } else {
      emitLabel('label.moveDown', pts, 108, 304);
    }
  } else if (ev.kind === 'rollover' && ev.id === 'cheshire') {
    if (ts.cheshireTimer > 0) {
      ts.cheshireTimer = 0;
      ts.cheshireAlpha = 0;
      ts.cheshireCycleTimer = CHESHIRE_PERIOD;
      ts.cheshireHits++;
      syncDynamicSensors(game);
      const pts = scoreHit(680);
      emitLabel('label.cheshireGrin', pts, 244, 224, true);
      game.frameEvents.push({ kind: 'chime', step: 5 });
      enqueueAliceCameo(ts, { char: 'cheshire', textKey: 'cameo.alice.cheshire' });
      // Spotting Rank 2 ("Drink Me") step 0 must also shrink the ball so it can physically fit through the Little Door
      if (
        game.missions &&
        game.missions.phase === 'active' &&
        game.missions.rankIndex === 1 &&
        game.missions.progress === 0
      ) {
        ts.sizeMode = 'shrunk';
        ts.sizeDuration = game.mode === 'calm' ? 30.0 : 20.0;
        ts.sizeTimer = ts.sizeDuration;
        if (ball) setBallSizeTarget(ball, R_SHRUNK, 1.15);
        game.frameEvents.push({ kind: 'sizeShrink', x: ev.x, y: ev.y });
      }
      game.notifyMissionEvent({ kind: 'cheshireSpot' });
    }
  } else if (ev.kind === 'orbit') {
    const pts = scoreHit(ts.croquetValue);
    emitLabel('label.caucusOrbit', pts, 254, 150);
    if (game.missions && game.missions.phase === 'active' && game.missions.rankIndex === 3) {
      game.frameEvents.push({ kind: 'teaClink' });
    }
  }
}
