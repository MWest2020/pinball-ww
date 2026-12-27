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

import { buildTableGeo, sampleCubic } from './common.js';
import { STEP, R, XC, closestOnSeg } from '../physics.js';

export const WHALE_SURFACE_TIME = 6.0; // seconds of real play surfaced
export const WHALE_SOUND_TIME = 6.0; // seconds of real play sounded (diving)
export const WHALE_RANK5_DIVE = 1.2; // brief dive after a Rank 5 hit so whale surfaces in a new place
export const WHALE_MAX_SPEED = 60.0; // hard design ceiling (u/s)
export const WHALE_HALF_LEN = 25.0; // half segment length (total hump length 74 u)
export const WHALE_RADIUS = 12.0; // capsule radius (thickness 24 u)

export const WHALE_LANE = Object.freeze({
  cx: 216,
  cy: 432,
  halfSpan: 66, // wx in [150, 282] -> tips in [113, 319], >= 60 u clear of all walls/bumpers/targets!
  archLift: 14, // gentle curved sea swell: y = 418 at centre, 432 at ends
  omega: 0.78, // peak speed = 66 * 0.78 = 51.48 u/s (strictly <= 60 u/s)
});

// 3 distinct surfacing zones across the sea lane so each surfacing starts in a new place
export const WHALE_ZONES = Object.freeze([-1.15, 0.0, 1.15]);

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

// Centre post between flippers (rises ONLY during Finale ball saver)
export const CENTRE_POST = Object.freeze({
  id: 'centre-post',
  x: XC,
  y: 908,
  r: 8.5,
  e: 0.62,
  dynamic: true,
});

// Mainmast Doubloon circular target in the centre of the playfield
export const DOUBLOON_TARGET = Object.freeze({
  id: 'doubloon',
  bank: 'doubloon',
  x: XC,
  y: 536,
  r: 14.0,
  e: 0.50,
});

/** Compute whale centre, velocity, orientation and capsule endpoints at continuous phase `p`. */
export function whalePoseAt(p) {
  const sinP = Math.sin(p);
  const cosP = Math.cos(p);
  const x = WHALE_LANE.cx + WHALE_LANE.halfSpan * sinP;
  const y = WHALE_LANE.cy - WHALE_LANE.archLift * cosP;
  const vx = WHALE_LANE.halfSpan * WHALE_LANE.omega * cosP;
  const vy = WHALE_LANE.archLift * WHALE_LANE.omega * sinP;
  // Smooth gentle pitch along the sea swell (stays cleanly horizontal-ish even at turnarounds)
  const ang = Math.atan2(WHALE_LANE.archLift * sinP, WHALE_LANE.halfSpan);
  const ux = Math.cos(ang);
  const uy = Math.sin(ang);
  return {
    x,
    y,
    vx,
    vy,
    ang,
    dir: cosP >= 0 ? 1 : -1,
    ax: x - ux * WHALE_HALF_LEN,
    ay: y - uy * WHALE_HALF_LEN,
    bx: x + ux * WHALE_HALF_LEN,
    by: y + uy * WHALE_HALF_LEN,
  };
}

function makeMastheadRampPts() {
  // Tall right-side Masthead Ramp climbing to the Crow's Nest at the top-right,
  // 100% clear of bumpers (x<=265), top lanes (x<=322), whale sea lane (x<=319), saucer & targets!
  // Enters at [368, 434] (crisp mid-late left-flipper shot), climbs to Crow's Nest crest [382, 186],
  // loops tightly to [436, 224], and descends cleanly along the outer right into the right inlane [422, 668].
  const up = sampleCubic([368, 434], [376, 344], [386, 250], [382, 186], 10);
  const nest = sampleCubic([382, 186], [384, 152], [434, 166], [438, 228], 10);
  const down = sampleCubic([438, 228], [442, 374], [434, 520], [422, 668], 12);
  return [...up, ...nest.slice(1), ...down.slice(1)];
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
    // Dawn on the open Atlantic: slate-green & storm-grey sea, sail-canvas cream, tar black, whalebone ivory, rust red, old brass
    bgTop: '#132428',
    bgMid: '#1a2f34',
    bgBot: '#112024',
    vignette: 'rgba(8, 14, 16, 0.40)',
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
    // 3 upper top rollover lanes (clean monotonic skill-shot bands)
    topLanes: {
      xs: [172, 222, 272, 322],
      y0s: [146, 158, 170, 182],
      y1: 214,
      sensorY: 194,
    },
    // Own distinct lower third: pivotX=144, pivotY=870, len=92.6, rest=0.51, up=-0.42
    flippers: { pivotX: 144, pivotY: 870, len: 92.6, rest: 0.51, up: -0.42 },
    // Rope-and-whalebone curved inlanes; >= 31 u outlane channel (63.0 - 2.8 - 28 = 32.2 u; post clearance 31.5 u)
    inlane: { topY: 650, midY: 814, endX: 135, endY: 852, curved: true, outX: 63.0, guideT: 2.8, postR: 3.5, postE: 0.17 },
    // Distinct angled whalebone-and-rope slingshots
    sling: { a: [123, 676], b: [123, 756], c: [160, 786], upTilt: 0.88, rounded: false },
    // Faceted ship-hull tar-and-brass apron
    apron: { leftPts: [[22, 848], [94, 922], [174, 980]] },
    // Calibrated outer-wall wave deflectors above outlanes (keeps outlane share squarely ~45-48% & ball life >= 50 s)
    walls: [
      { a: [22, 560], b: [46.5, 592], kind: 'guide', t: 4.0, e: 0.25 },
      { a: [46.5, 592], b: [22, 634], kind: 'guide', t: 4.0, e: 0.46 },
      { a: [486, 560], b: [461.5, 592], kind: 'guide', t: 4.0, e: 0.25 },
      { a: [461.5, 592], b: [486, 634], kind: 'guide', t: 4.0, e: 0.46 },
    ],
    posts: [
      // Rising brass/whalebone centre post between flippers (active ONLY during Finale ball saver!)
      CENTRE_POST,
    ],
    // Centre mainmast Doubloon circular target
    targetCircles: [DOUBLOON_TARGET],
    // 3 St Elmo's Fire (corposant) pop bumpers — cleanly above whale sea lane (y<=340 vs whale top 406 -> >= 66 u clear!)
    // and cleanly left of Masthead Ramp (x<=265 vs ramp left rail 344 -> >= 79 u clear!)
    bumpers: [
      { x: 160, y: 272, r: 18.5, kick: 720 },
      { x: 246, y: 262, r: 18.5, kick: 720 },
      { x: 206, y: 322, r: 18.0, kick: 700 },
    ],
    // 3 Spouter-Inn stand-up targets along the mid-left wall (cleanly >= 69 u clear of whale leftmost tip x>=113!)
    standTargets: [
      { id: 'SI1', bank: 'spouterInn', a: [38, 428], b: [34, 464] },
      { id: 'SI2', bank: 'spouterInn', a: [36, 470], b: [32, 506] },
      { id: 'SI3', bank: 'spouterInn', a: [34, 512], b: [30, 548] },
    ],
    dropTargets: [],
    // Lower the Boats saucer on the left (locks 3 balls -> 3-ball Whaleboats Multiball; also mode-start saucer)
    scoops: [
      {
        id: 'whaleboats',
        x: 132,
        y: 526,
        r: 20.5,
        holdTime: 0.72,
        ejectVx: 230,
        ejectVy: 275,
      },
    ],
    spinners: [],
    rollovers: [],
    // Tall right-side Masthead Ramp to the Crow's Nest
    ramps: [
      {
        id: 'mastheadRamp',
        pts: makeMastheadRampPts(),
        halfWidth: 24,
        apex: 0.34,
        minSpeed: 210,
        returnSpeed: 540,
        exitVx: 0,
        exitVy: 320,
      },
    ],
  },
  // Visual Crow's Nest crest position atop the Masthead Ramp
  crowsNest: Object.freeze({ x: 404, y: 174 }),
  // Visual Sighting Ladder (3 brass porthole rungs climbing beside Masthead Ramp)
  sightingLadder: Object.freeze([
    Object.freeze({ x: 344, y: 540 }),
    Object.freeze({ x: 348, y: 506 }),
    Object.freeze({ x: 352, y: 472 }),
  ]),
  // 8 Ship Flag inserts arcing gracefully along the Gam Orbit upper sea
  gamFlagPositions: Object.freeze(
    GAM_SHIPS.map((id, i) => {
      const a = Math.PI * (1.22 + (0.56 * i) / 7);
      return Object.freeze({
        id,
        index: i,
        x: Math.round((280 + Math.cos(a) * 204) * 10) / 10,
        y: Math.round((274 + Math.sin(a) * 204) * 10) / 10,
      });
    }),
  ),
};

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
    whaleVx: initPose.vx,
    whaleVy: initPose.vy,
    whaleAng: initPose.ang,
    whaleDir: initPose.dir,
    whaleAx: initPose.ax,
    whaleAy: initPose.ay,
    whaleBx: initPose.bx,
    whaleBy: initPose.by,
    whaleSpoutTimer: 0.9,
    whaleRollTimer: 0,
    whaleHits: 0,
    whaleWantSurface: false,
    wakeX: initPose.x,
    wakeY: initPose.y,
    wakeAge: 99,

    // Masthead Ramp sightings & Doubloon Jackpot
    sightings: 0, // 0..3; 3 lights the Doubloon
    doubloonLit: false,
    doubloonJackpot: 550, // grows with every whale hit!
    doubloonJackpotsScored: 0,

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
    multiballJackpot: 360, // grows with whale hits & jackpots
    multiballJackpotsScored: 0,

    // St Elmo's Fire (3 corposant bumpers)
    corposantsLit: [false, false, false],
    corposantResetTimer: 0,

    // Spouter-Inn stand-up targets
    spouterLit: { SI1: false, SI2: false, SI3: false },
    spouterResetTimer: 0,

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
        cooldown: 0.25,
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
  ts.whaleAx = pose.ax;
  ts.whaleAy = pose.ay;
  ts.whaleBx = pose.bx;
  ts.whaleBy = pose.by;
}

export function stepMobyTable(game, events) {
  const ts = game.tableState;
  const isRealPlay = game.phase === 'playing' && !game.tilted;

  // 1. Earned outlane save timer & physics sync (Classic mode, earned by completing the Gam flags)
  if (ts.gamSaveTimer > 0) {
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
  if (isRealPlay) {
    if (ts.whaleSpoutTimer > 0) ts.whaleSpoutTimer = Math.max(0, ts.whaleSpoutTimer - STEP);
    if (ts.whaleRollTimer > 0) ts.whaleRollTimer = Math.max(0, ts.whaleRollTimer - STEP);

    if (ts.whaleSurfaced) {
      ts.whalePhase += WHALE_LANE.omega * STEP;
      if (ts.whalePhase > Math.PI * 2) ts.whalePhase -= Math.PI * 2;
      applyWhalePose(ts, whalePoseAt(ts.whalePhase));

      ts.whaleTimer -= STEP;
      if (ts.whaleTimer <= 0) {
        // Sound (dive) cleanly for ~6 s — leaves a fading wake; ball passes freely over where it was
        ts.whaleSurfaced = false;
        ts.whaleTimer = WHALE_SOUND_TIME;
        ts.wakeX = ts.whaleX;
        ts.wakeY = ts.whaleY;
        ts.wakeAge = 0;
        events.push({ kind: 'whaleSound', x: ts.whaleX, y: ts.whaleY });
      }
    } else {
      ts.wakeAge += STEP;
      if (ts.whaleWantSurface) {
        ts.whaleTimer = Math.min(ts.whaleTimer, 0.25);
      }
      ts.whaleTimer -= STEP;
      if (ts.whaleTimer <= 0) {
        // Pick a NEW surfacing zone (always different from last zone, and never overlapping a ball!)
        let chosenZone = -1;
        let chosenPose = null;
        for (let offset = 1; offset <= WHALE_ZONES.length; offset++) {
          const z = (ts.whaleZone + offset) % WHALE_ZONES.length;
          const pose = whalePoseAt(WHALE_ZONES[z]);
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
          ts.whaleSurfaced = true;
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
  syncWhaleCapsule(game);

  // 4. St Elmo's Fire corposant bank gentle reset after all 3 glow
  if (ts.corposantResetTimer > 0) {
    ts.corposantResetTimer = Math.max(0, ts.corposantResetTimer - STEP);
    if (ts.corposantResetTimer === 0) {
      ts.corposantsLit[0] = false;
      ts.corposantsLit[1] = false;
      ts.corposantsLit[2] = false;
    }
  }

  // 5. Spouter-Inn target bank gentle reset after all 3 hit
  if (ts.spouterResetTimer > 0) {
    ts.spouterResetTimer = Math.max(0, ts.spouterResetTimer - STEP);
    if (ts.spouterResetTimer === 0) {
      for (const id of SPOUTER_IDS) ts.spouterLit[id] = false;
    }
  }

  // 6. Multiball ball saver & end detection
  if (ts.multiballSaverLeft > 0) {
    ts.multiballSaverLeft = Math.max(0, ts.multiballSaverLeft - STEP);
  }
  if ((ts.multiball || ts.whaleMultiball) && game.world.balls.length <= 1 && game.pendingLaunches === 0) {
    ts.multiball = false;
    if (ts.whaleMultiball) {
      ts.whaleMultiball = false;
      ts.locks = 0;
      ts.multiballJackpot = 360;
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

export function onMobyEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(24);
    const idx = ev.index % 3;
    if (ts.corposantResetTimer <= 0) {
      ts.corposantsLit[idx] = true;
      if (ts.corposantsLit[0] && ts.corposantsLit[1] && ts.corposantsLit[2]) {
        addScore(180);
        ts.corposantResetTimer = 2.2;
        emitLabel('label.corposants', 180, 206, 290, true);
        game.frameEvents.push({ kind: 'chime', step: 4 });
      }
    }
  } else if (ev.kind === 'sling') {
    addScore(15);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.gamSaveLit = false;
    ts.gamSaveTimer = 0;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(80);
    emitLabel('label.gamSave', 80, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'target' && ev.bank === 'spouterInn') {
    addScore(95);
    ts.spouterLit[ev.id] = true;
    const allLit = SPOUTER_IDS.every((id) => ts.spouterLit[id]);
    if (allLit) {
      addScore(220);
      ts.spouterResetTimer = 0.8;
      emitLabel('label.spouterBonus', 220, 128, 488, true);
      game.frameEvents.push({ kind: 'chime', step: 3 });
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
      ts.doubloonJackpot = 550;
      emitLabel('label.doubloonJackpot', jp, DOUBLOON_TARGET.x, DOUBLOON_TARGET.y - 34, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(80);
      emitLabel('label.doubloon', 80, DOUBLOON_TARGET.x, DOUBLOON_TARGET.y - 30);
    }
  } else if (ev.kind === 'whaleHit') {
    // Sighting hits count ONLY while the white whale is surfaced!
    if (!ts.whaleSurfaced) return;
    ts.whaleHits++;
    ts.whaleSpoutTimer = 1.4;
    ts.whaleRollTimer = 0.9;
    // The doubloon jackpot (and multiball jackpot) grow with every whale hit!
    ts.doubloonJackpot = Math.min(2000, ts.doubloonJackpot + 110);
    ts.multiballJackpot = Math.min(1350, ts.multiballJackpot + 90);
    game.frameEvents.push({ kind: 'whaleSpout', x: ev.x, y: ev.y });

    if (ts.whaleMultiball) {
      const jp = ts.multiballJackpot;
      addScore(jp);
      ts.multiballJackpotsScored++;
      ts.multiballJackpot = Math.min(1350, ts.multiballJackpot + 100);
      emitLabel('label.whaleboatJackpot', jp, ts.whaleX, ts.whaleY - 34, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(160);
      emitLabel('label.whaleSighting', 160, ts.whaleX, ts.whaleY - 32);
    }

    // During Rank 5 ("The Chase"), the whale rolls, spouts and dives briefly so it surfaces in a NEW place each time!
    if (game.missions && game.missions.phase === 'active' && game.missions.rankIndex === 4) {
      ts.whaleSurfaced = false;
      ts.whaleTimer = WHALE_RANK5_DIVE;
      ts.wakeX = ts.whaleX;
      ts.wakeY = ts.whaleY;
      ts.wakeAge = 0;
    }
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

    if (ts.whaleMultiball) {
      const jp = ts.multiballJackpot;
      addScore(jp);
      ts.multiballJackpotsScored++;
      ts.multiballJackpot = Math.min(1350, ts.multiballJackpot + 100);
      emitLabel('label.whaleboatJackpot', jp, 340, 260, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else if (justLitDoubloon) {
      addScore(260);
      emitLabel('label.doubloonLit', 260, 254, 480, true);
    } else {
      addScore(210);
      emitLabel('label.thereSheBlows', 210, 340, 250);
    }
  } else if (ev.kind === 'orbit') {
    const idx = Math.min(GAM_SHIPS.length - 1, ts.gamFlagsCount);
    const shipId = GAM_SHIPS[idx];
    ts.gamFlags[idx] = true;
    ts.gamFlagsCount++;
    ts.lastGamShip = shipId;
    addScore(165);

    if (ts.gamFlagsCount >= GAM_SHIPS.length) {
      ts.gamCompleted++;
      // Completing all 8 gam flags: extra ball (classic) or grand bonus (calm), plus earned outlane save!
      if (game.mode === 'classic') {
        ts.gamSaveLit = true;
        ts.gamSaveTimer = 26.0;
        game.grantExtraBall();
        emitLabel('label.gamFleetClassic', 400, 254, 210, true);
        addScore(400);
      } else {
        addScore(700);
        emitLabel('label.gamFleetCalm', 700, 254, 210, true);
      }
      for (let i = 0; i < ts.gamFlags.length; i++) ts.gamFlags[i] = false;
      ts.gamFlagsCount = 0;
      game.frameEvents.push({ kind: 'chime', step: 5 });
    } else {
      emitLabel(`ship.${shipId}`, 165, 254, 152);
    }
  } else if (ev.kind === 'scoop' && ev.id === 'whaleboats') {
    game.frameEvents.push({ kind: 'woodCreak' });
    if (ts.whaleMultiball) {
      addScore(140);
      emitLabel('label.lowerAway', 140, ev.x + 28, ev.y - 26);
    } else {
      ts.locks = Math.min(3, ts.locks + 1);
      game.frameEvents.push({ kind: 'chime', step: ts.locks });
      if (ts.locks >= 3) {
        ts.multiball = true;
        ts.whaleMultiball = true;
        ts.multiballSaverLeft = 10.0;
        ts.multiballJackpot = Math.max(360, ts.multiballJackpot);
        const needed = Math.max(0, 3 - game.world.balls.length);
        game.queueMultiball(needed);
        addScore(400);
        emitLabel('label.whaleboatsMultiball', 400, 254, 330, true);
        game.frameEvents.push({ kind: 'multiballStart' });
      } else {
        addScore(160);
        emitLabel('label.boatLocked', 160, ev.x + 28, ev.y - 26);
      }
    }
  }
}
