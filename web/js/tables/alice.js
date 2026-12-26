// Table 4: Alice in Wonderland (nl: Alice in Wonderland)
// Theme: First daylight table — 1865 storybook garden (cream paper, rose red, hedge green, soft gold, ink linework).
// Signature mechanic: Caterpillar's Mushroom (two ramps sharing a mushroom-cap crest: left shrinks ball to r=10,
// right grows ball to r=17 with x2 scoring) + The Little Door (24 u gap passing only r=10 into the rose garden).
// Also: Rabbit-Hole 3-lock multiball with hopping White Rabbit target & Tarts Jackpot / Super Jackpot,
// 5 Card-Guard drop targets painting 5 rose inserts red + earned outlane save, Caucus-Race orbit,
// fading Cheshire Grin (bonus + mission spot), and off-centre Hatter's Scoop for mode start.

import { buildTableGeo, sampleCubic } from './common.js';
import { STEP, R } from '../physics.js';

export const R_SHRUNK = 10;
export const R_NORMAL = R; // 14
export const R_GROWN = 17;

export const RABBIT_HOP_PERIOD = 6.0; // seconds of real play between White Rabbit hops
export const CHESHIRE_PERIOD = 15.0; // seconds of real play between Cheshire Grin appearances
export const CHESHIRE_DURATION = 4.0; // seconds the Cheshire Grin stays visible

// The Little Door geometry: ~24.8 u clear gap between two r=7 posts (38.8 u center-to-center)
// oriented toward left-flipper shots, opening into a short rose-garden alcove cleanly between
// the right mushroom ramp (x<=316) and the right orbit lane (x>=410). Passes r=10 (20 u), blocks r=14 (28 u) & r=17 (34 u).
export const LITTLE_DOOR = Object.freeze({
  cx: 355,
  cy: 344,
  ux: 0.286,
  uy: -0.9582,
  px: 0.9582,
  py: 0.286,
  postR: 7.0,
  halfSpan: 19.4, // 38.8 - 2*7 = 24.8 u clear gap (passes r=10=20 u, blocks r=14=28 u & r=17=34 u)
  depth: 56.0,
  leftPost: Object.freeze([336.4, 338.5]),
  rightPost: Object.freeze([373.6, 349.5]),
  leftBack: Object.freeze([352.4, 284.8]),
  rightBack: Object.freeze([389.6, 295.8]),
  gardenSensor: Object.freeze({ x: 364.4, y: 312.4, r: 10.5 }),
});

// 3 stand-up target positions around the Rabbit Hole that the White Rabbit hops between
export const WHITE_RABBIT_IDS = Object.freeze(['WR0', 'WR1', 'WR2']);

// Card-guard drop target IDs on the right wall (painting 5 rose inserts red)
export const CARD_GUARD_IDS = Object.freeze(['CG1', 'CG2', 'CG3', 'CG4', 'CG5']);

function makeMushroomShrinkPts() {
  // Left mushroom ramp: enters at [216, 396], climbs stalk to shared cap crest [232, 298],
  // sweeps around the left mushroom lobe [144, 292] -> [94, 356], and glides cleanly into left inlane [100, 738].
  const up = sampleCubic([216, 396], [218, 350], [230, 314], [210, 294], 9);
  const cap = sampleCubic([210, 294], [166, 274], [108, 292], [94, 356], 11);
  const down = sampleCubic([94, 356], [88, 480], [94, 608], [100, 738], 11);
  return [...up, ...cap.slice(1), ...down.slice(1)];
}

function makeMushroomGrowPts() {
  // Right mushroom ramp: enters at [292, 396], climbs stalk to shared cap crest [276, 298],
  // sweeps around the right mushroom lobe [364, 292] -> [414, 356], and glides cleanly into right inlane [408, 738].
  const up = sampleCubic([292, 396], [290, 350], [278, 314], [298, 294], 9);
  const cap = sampleCubic([298, 294], [342, 274], [400, 292], [414, 356], 11);
  const down = sampleCubic([414, 356], [420, 480], [414, 608], [408, 738], 11);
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
    // Distinct lower third: unique flipper gap/angle, curved hedge inlanes, wider r=17-safe outlanes, round rose-bush slings
    flippers: { pivotX: 145, pivotY: 868, len: 92.2, rest: 0.535, up: -0.41 },
    // Wider outlanes (outX=68.5 -> 37.7 u channel, 37.0 u post clearance -> passes r=17 with >= 3 u spare!)
    inlane: { topY: 674, midY: 810, endX: 137, endY: 850, curved: true, outX: 68.5, guideT: 2.8, postR: 3.5, postE: 0.14 },
    // Rounded rose-bush slingshots (outer edge at 128-5.5=122.5 -> 51 u wide inlane for r=17!; steep upward tilt reduces cross-table outlane kicks)
    sling: { a: [128, 688], b: [128, 752], c: [164, 782], upTilt: 1.02, rounded: true },
    apron: { leftPts: sampleCubic([22, 856], [68, 904], [126, 948], [174, 980], 8) },
    // Garden alcove walls behind the Little Door + angled outer-wall hedge deflectors above outlanes (all >= 51 u clear for r=17!)
    walls: [
      // Little Door / Garden alcove side & back walls (t=4; clear inside width = 30.8 u for r=10)
      { a: LITTLE_DOOR.leftPost, b: LITTLE_DOOR.leftBack, kind: 'guide', t: 4.0, e: 0.45 },
      { a: LITTLE_DOOR.rightPost, b: LITTLE_DOOR.rightBack, kind: 'guide', t: 4.0, e: 0.45 },
      { a: LITTLE_DOOR.leftBack, b: LITTLE_DOOR.rightBack, kind: 'guide', t: 4.0, e: 0.72 },
      // Outer-wall hedge deflectors above outlanes: deflect wall-huggers cleanly into the inlane (51 u clear to outpost!)
      { a: [22, 582], b: [58, 614], kind: 'guide', t: 4.0, e: 0.24 },
      { a: [58, 614], b: [22, 646], kind: 'guide', t: 4.0, e: 0.46 },
      { a: [486, 582], b: [450, 614], kind: 'guide', t: 4.0, e: 0.24 },
      { a: [450, 614], b: [486, 646], kind: 'guide', t: 4.0, e: 0.46 },
    ],
    // Two Little Door posts (r=7, 38 u apart -> 24.0 u clear gap: passes r=10, blocks r=14 & r=17!)
    posts: [
      [LITTLE_DOOR.leftPost[0], LITTLE_DOOR.leftPost[1], LITTLE_DOOR.postR, 0.55],
      [LITTLE_DOOR.rightPost[0], LITTLE_DOOR.rightPost[1], LITTLE_DOOR.postR, 0.55],
    ],
    // 3 rose-garden bumpers spaced >= 42 u apart everywhere so r=17 never wedges and Little Door stays open!
    bumpers: [
      { x: 186, y: 266, r: 18, kick: 720 },
      { x: 274, y: 266, r: 18, kick: 720 },
      { x: 230, y: 332, r: 18, kick: 700 },
    ],
    // Hopping White Rabbit stand-up target (3 positions around the Rabbit Hole; clear of upper-left orbit!)
    standTargets: [
      { id: 'WR0', bank: 'whiteRabbit', a: [35, 434], b: [35, 468] },
      { id: 'WR1', bank: 'whiteRabbit', a: [35, 480], b: [35, 514] },
      { id: 'WR2', bank: 'whiteRabbit', a: [130, 324], b: [148, 354] },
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
        x: 142,
        y: 394,
        r: 22,
        holdTime: 1.05,
        ejectVx: 230,
        ejectVy: 270,
      },
    ],
    spinners: [],
    // Garden rollover behind the Little Door + fading Cheshire Grin sensor near top
    rollovers: [
      { id: 'garden', x: LITTLE_DOOR.gardenSensor.x, y: LITTLE_DOOR.gardenSensor.y, r: LITTLE_DOOR.gardenSensor.r, cooldown: 0.75 },
      { id: 'cheshire', x: 244, y: 234, r: 22, cooldown: 1.2 },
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
        halfWidth: 24,
        apex: 0.30,
        minSpeed: 210,
        returnSpeed: 540,
        exitVx: 0,
        exitVy: 320,
      },
    ],
  },
  // Mushroom cap visual crest centered between the two ramp stalks
  mushroomCrest: Object.freeze({ x: 254, y: 294 }),
  // 5 rose insert positions painted red as Card Guards drop
  roseInserts: Object.freeze([
    { id: 'CG1', x: 448, y: 425 },
    { id: 'CG2', x: 449, y: 459 },
    { id: 'CG3', x: 450, y: 493 },
    { id: 'CG4', x: 451, y: 527 },
    { id: 'CG5', x: 452, y: 561 },
  ]),
};

export function buildAliceGeo() {
  return buildTableGeo(ALICE_TABLE.spec);
}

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
    multiball: false,
    multiballSaverLeft: 0,
    jackpotValue: 900,
    jackpotsScored: 0,
    multiballJackpotsSinceSuper: 0,
    superJackpotLit: false,
    superJackpotsScored: 0,
    subwayProg: 0, // 0..1 visual subway progress while a ball is in rabbitHole

    // Card Guards & painted roses & earned outlane save
    rosesPainted: { CG1: false, CG2: false, CG3: false, CG4: false, CG5: false },
    croquetValue: 340,
    dropResetTimer: 0,
    cardSaveLit: false, // earned Classic outlane save (one use per light)
    cardSaveTimer: 0,

    // Cheshire Grin (fades in for 4 s every 15 s of real play)
    cheshireCycleTimer: 6.0, // first grin arrives after 6 s of real play, then every 15 s
    cheshireTimer: 0, // > 0 while visible
    cheshireAlpha: 0,
    cheshireHits: 0,
  };
}

/** Reset a single ball's size smoothly or immediately back to normal (r=14). */
export function resetBallSize(ball, immediate = false) {
  if (!ball) return;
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

/** Check if a ball is currently inside the Garden alcove behind the Little Door. */
function isInsideGardenAlcove(b) {
  const dx = b.x - LITTLE_DOOR.cx;
  const dy = b.y - LITTLE_DOOR.cy;
  const along = dx * LITTLE_DOOR.ux + dy * LITTLE_DOOR.uy;
  const side = Math.abs(dx * LITTLE_DOOR.px + dy * LITTLE_DOOR.py);
  return along > -6 && along < LITTLE_DOOR.depth + 8 && side < LITTLE_DOOR.halfSpan + 4;
}

export function stepAliceTable(game, events) {
  const ts = game.tableState;
  const isRealPlay = game.phase === 'playing' && !game.tilted;

  // 1. Earned outlane save timer & world sync (Classic mode, one use per light)
  if (ts.cardSaveTimer > 0) {
    ts.cardSaveTimer = Math.max(0, ts.cardSaveTimer - STEP);
    if (ts.cardSaveTimer === 0) ts.cardSaveLit = false;
  }
  game.world.outlaneSaveY = 768;
  const saveActive = !game.world.outlaneSaver && ts.cardSaveLit;
  game.world.outlaneSaveLeft = saveActive;
  game.world.outlaneSaveRight = saveActive;

  // 2. Keep shrunk balls shrunk while inside the Garden alcove + gentle exit nudge if stalled inside
  let anyInGarden = false;
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.layer === 0 && !b.scoopId && isInsideGardenAlcove(b)) {
      anyInGarden = true;
      if ((b.r || R_NORMAL) <= R_SHRUNK + 0.6) {
        b.targetR = R_SHRUNK;
      }
      // If ball slows down deep inside the garden, gently roll it back out through the Little Door
      const outwardV = -(b.vx * LITTLE_DOOR.ux + b.vy * LITTLE_DOOR.uy);
      if (outwardV < 55 && Math.hypot(b.vx, b.vy) < 110) {
        b.vx -= LITTLE_DOOR.ux * 220 * STEP;
        b.vy -= LITTLE_DOOR.uy * 220 * STEP;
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
        ts.sizeMode = 'normal';
        for (let i = 0; i < game.world.balls.length; i++) {
          resetBallSize(game.world.balls[i], false);
        }
      }
    }
  }

  // 4. Hopping White Rabbit timer (real play only, hops every ~6 s)
  if (isRealPlay) {
    ts.rabbitHopTimer -= STEP;
    if (ts.rabbitHopTimer <= 0) {
      ts.rabbitHopTimer = RABBIT_HOP_PERIOD;
      ts.rabbitPos = (ts.rabbitPos + 1) % WHITE_RABBIT_IDS.length;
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
  if (ts.multiball && game.world.balls.length <= 1 && game.pendingLaunches === 0) {
    ts.multiball = false;
    ts.locks = 0;
    ts.multiballJackpotsSinceSuper = 0;
    ts.superJackpotLit = false;
    ts.jackpotValue = 900;
  }

  // 7. Reset Card Guard drop target bank after brief pause
  if (ts.dropResetTimer > 0) {
    ts.dropResetTimer -= STEP;
    if (ts.dropResetTimer <= 0) {
      for (const id of CARD_GUARD_IDS) {
        game.world.dropTargets[id] = false;
        ts.rosesPainted[id] = false;
      }
      events.push({ kind: 'dropBankReset', bank: 'cardGuards' });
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

export function onAliceEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;
  const ball = ev.ballId ? game.world.balls.find((b) => b.id === ev.ballId) : game.world.balls[0];
  const grownMult = ts.sizeMode === 'grown' || (ball && (ball.r || R_NORMAL) >= 15.5) ? 2 : 1;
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
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.cardSaveLit = false;
    ts.cardSaveTimer = 0;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    const pts = scoreHit(140);
    emitLabel('label.roseSave', pts, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'target' && ev.bank === 'whiteRabbit') {
    const pts = scoreHit(185);
    ts.lockLit = true;
    ts.rabbitHopTimer = RABBIT_HOP_PERIOD;
    ts.rabbitPos = (ts.rabbitPos + 1) % WHITE_RABBIT_IDS.length;
    syncDynamicSensors(game);
    emitLabel('label.whiteRabbit', pts, ev.x + 36, ev.y - 10);
    game.frameEvents.push({ kind: 'rabbitTick' });
  } else if (ev.kind === 'dropTarget' && ev.bank === 'cardGuards') {
    const pts = scoreHit(145);
    ts.rosesPainted[ev.id] = true;
    const allDown = CARD_GUARD_IDS.every((id) => game.world.dropTargets[id]);
    if (allDown) {
      const bankPts = scoreHit(420);
      ts.croquetValue = Math.min(1300, ts.croquetValue + 160);
      ts.cardSaveLit = true;
      ts.cardSaveTimer = 22.0;
      ts.dropResetTimer = 0.7;
      emitLabel('label.rosesPainted', bankPts, 382, 485, true);
      game.frameEvents.push({ kind: 'chime', step: 4 });
      game.notifyMissionEvent({ kind: 'cardBankComplete' });
    } else if (pts > 0) {
      game.frameEvents.push({ kind: 'chime', step: 1 });
    }
  } else if (ev.kind === 'scoop' && ev.id === 'hatterScoop') {
    const pts = scoreHit(240);
    emitLabel('label.hatterScoop', pts, ev.x + 20, ev.y - 24);
    game.frameEvents.push({ kind: 'teaClink' });
  } else if (ev.kind === 'scoop' && ev.id === 'rabbitHole') {
    if (ts.multiball) {
      if (ts.superJackpotLit) {
        const superPts = scoreHit(ts.jackpotValue * 2);
        ts.superJackpotsScored++;
        ts.superJackpotLit = false;
        ts.multiballJackpotsSinceSuper = 0;
        emitLabel('label.superJackpot', superPts, 254, 300, true);
        game.frameEvents.push({ kind: 'jackpot' });
        game.awardExtraBallEligible();
      } else {
        const pts = scoreHit(280);
        emitLabel('label.rabbitHole', pts, ev.x + 28, ev.y - 24);
      }
    } else if (ts.lockLit) {
      // Lock ball! Reset ball radius to 14 on ball lock (and on multiball start)
      if (ball) resetBallSize(ball, true);
      ts.sizeMode = 'normal';
      ts.sizeTimer = 0;
      ts.lockLit = false;
      ts.locks = Math.min(3, ts.locks + 1);
      const pts = scoreHit(340);
      game.frameEvents.push({ kind: 'chime', step: ts.locks });
      if (ts.locks >= 3) {
        ts.multiball = true;
        ts.multiballSaverLeft = 10.0;
        ts.jackpotValue = 900;
        ts.multiballJackpotsSinceSuper = 0;
        ts.superJackpotLit = false;
        resetAliceSizes(game, true);
        const needed = Math.max(0, 3 - game.world.balls.length);
        game.queueMultiball(needed);
        const mbPts = scoreHit(800);
        emitLabel('label.rabbitMultiball', mbPts, 254, 330, true);
        game.frameEvents.push({ kind: 'multiballStart' });
      } else {
        emitLabel('label.rabbitLocked', pts, ev.x + 26, ev.y - 24);
      }
    } else {
      const pts = scoreHit(210);
      emitLabel('label.rabbitHole', pts, ev.x + 26, ev.y - 24);
    }
  } else if (ev.kind === 'ramp' && ev.id === 'mushroomShrink') {
    if (ts.multiball) {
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
      const pts = scoreHit(350);
      emitLabel('label.shrunk', pts, 196, 330);
    }
    ts.sizeMode = 'shrunk';
    ts.sizeDuration = game.mode === 'calm' ? 30.0 : 20.0;
    ts.sizeTimer = ts.sizeDuration;
    if (ball) setBallSizeTarget(ball, R_SHRUNK, 1.15);
    game.frameEvents.push({ kind: 'sizeShrink', x: ev.x, y: ev.y });
    if (game.missions && game.missions.phase === 'active' && game.missions.rankIndex === 3) {
      game.frameEvents.push({ kind: 'teaClink' });
    }
  } else if (ev.kind === 'ramp' && ev.id === 'mushroomGrow') {
    if (ts.multiball) {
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
      const pts = scoreHit(350);
      emitLabel('label.grown', pts, 310, 330);
    }
    ts.sizeMode = 'grown';
    ts.sizeDuration = 20.0;
    ts.sizeTimer = 20.0;
    if (ball) setBallSizeTarget(ball, R_GROWN, 0.85);
    game.frameEvents.push({ kind: 'sizeGrow', x: ev.x, y: ev.y });
    if (game.missions && game.missions.phase === 'active' && game.missions.rankIndex === 3) {
      game.frameEvents.push({ kind: 'teaClink' });
    }
  } else if (ev.kind === 'rollover' && ev.id === 'garden') {
    ts.gardenVisits++;
    const pts = scoreHit(950);
    emitLabel('label.theGarden', pts, LITTLE_DOOR.cx - 10, LITTLE_DOOR.cy - 34, true);
    game.frameEvents.push({ kind: 'garden', x: ev.x, y: ev.y });
    game.notifyMissionEvent({ kind: 'garden', x: ev.x, y: ev.y });
  } else if (ev.kind === 'rollover' && ev.id === 'cheshire') {
    if (ts.cheshireTimer > 0) {
      ts.cheshireTimer = 0;
      ts.cheshireAlpha = 0;
      ts.cheshireCycleTimer = CHESHIRE_PERIOD;
      ts.cheshireHits++;
      syncDynamicSensors(game);
      const pts = scoreHit(420);
      emitLabel('label.cheshireGrin', pts, 244, 224, true);
      game.frameEvents.push({ kind: 'chime', step: 5 });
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
