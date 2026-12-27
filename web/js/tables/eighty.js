// Table 6: Around the World in 80 Days (nl: De reis om de wereld in 80 dagen)
// Theme: Warm Victorian travel atlas — Jules Verne's 1872/1873 novel (public domain).
// Strict book fidelity: train, steamer, elephant Kiouni, land-yacht sledge (1873 book only).
// Signature mechanic: The Journey Map — 9 city stamps in book order drawn as a ring around the brass
// calendar dial; each leg lights a different shot with its means of travel on the insert.
// In CLASSIC ONLY, each leg has a visible countdown in real play time that costs "days" when it runs out
// (never ending the journey); in CALM there are no leg timers and no days lost.
// Crossing the Date-Line Lane (right orbit) gains a day back; arriving in London / finishing the 5 story ranks
// triggers the "A Day to Spare" 2-ball Finale through the shared finale mode.
// Also: Railway Ramp (brass trestle), Steamer Orbit (left orbit), Kiouni Scoop (right saucer, 3 locks -> Full Steam
// 3-ball multiball), Passepartout's Detours (3 drop targets -> earned outlane save), Reform Club whist targets,
// Detective Fix's Warrant (wandering stand-up target across 3 positions), 3 paddle-wheel bumpers, own lower third.

import { buildTableGeo, sampleCubic, sampleArc } from './common.js';
import { STEP, XC, ARCH } from '../physics.js';

export const TOTAL_JOURNEY_DAYS = 80;
export const LEG_TIMEOUT_DAYS_LOST = 2; // days lost in Classic when a leg countdown expires (never ends journey)
export const FIX_MOVE_PERIOD = 7.0; // seconds of real play between Detective Fix moves
export const FIX_DELAY_BONUS_SEC = 4.0; // delaying Detective Fix grants +4 s breathing room on the active Classic leg

// 9 city stops in exact book order around the world (Stop 0 = London departure, Stops 1..8 = 8 travel legs).
// Every consecutive leg requires a DIFFERENT shot (including Leg 8 -> Leg 1 wrap), with its book means of travel!
export const JOURNEY_STOPS = Object.freeze([
  Object.freeze({
    id: 'londonStart',
    cityKey: 'city.london',
    transport: 'train',
    shot: null, // departure point (stamped at start)
    legDays: 0,
    classicLegSec: 0,
  }),
  Object.freeze({
    id: 'suez',
    cityKey: 'city.suez',
    transport: 'train', // Mont Cenis railway & steamer
    shot: 'railwayRamp',
    legDays: 7,
    classicLegSec: 26,
  }),
  Object.freeze({
    id: 'bombay',
    cityKey: 'city.bombay',
    transport: 'steamer', // P&O steamer Mongolia
    shot: 'steamerOrbit',
    legDays: 13,
    classicLegSec: 26,
  }),
  Object.freeze({
    id: 'calcutta',
    cityKey: 'city.calcutta',
    transport: 'elephant', // Elephant Kiouni through the Indian jungle detour
    shot: 'kiouniScoop',
    legDays: 5,
    classicLegSec: 24,
  }),
  Object.freeze({
    id: 'hongKong',
    cityKey: 'city.hongKong',
    transport: 'steamer', // Steamer Rangoon
    shot: 'steamerOrbit',
    legDays: 13,
    classicLegSec: 26,
  }),
  Object.freeze({
    id: 'yokohama',
    cityKey: 'city.yokohama',
    transport: 'steamer', // Carnatic / Shanghai fog detour
    shot: 'detours',
    legDays: 6,
    classicLegSec: 24,
  }),
  Object.freeze({
    id: 'sanFrancisco',
    cityKey: 'city.sanFrancisco',
    transport: 'steamer', // Pacific steamer crossing the International Date Line
    shot: 'dateLine',
    legDays: 18,
    classicLegSec: 26,
  }),
  Object.freeze({
    id: 'newYork',
    cityKey: 'city.newYork',
    transport: 'sledge', // Wind-driven land-yacht sledge across Nebraska & Pacific Railroad
    shot: 'railwayRamp',
    legDays: 7,
    classicLegSec: 26,
  }),
  Object.freeze({
    id: 'londonReturn',
    cityKey: 'city.londonReturn',
    transport: 'steamer', // Henrietta across the Atlantic back to London
    shot: 'steamerOrbit',
    legDays: 9,
    classicLegSec: 26,
  }),
]);

export const REFORM_IDS = Object.freeze(['RC1', 'RC2', 'RC3']);
export const DETOUR_IDS = Object.freeze(['PD1', 'PD2', 'PD3']);
export const FIX_IDS = Object.freeze(['FX0', 'FX1', 'FX2']);

// Centre of the Journey Map route ring & Calendar Dial
export const MAP_CENTRE = Object.freeze({ x: XC, y: 544, ringR: 75, dialR: 38 });

// 9 City Stamp positions arranged evenly around the Journey Map ring (starting at top-left London, clockwise!)
export const STAMP_POSITIONS = Object.freeze(
  JOURNEY_STOPS.map((stop, i) => {
    const a = -Math.PI * 0.5 + (i / JOURNEY_STOPS.length) * Math.PI * 2;
    return Object.freeze({
      index: i,
      id: stop.id,
      transport: stop.transport,
      shot: stop.shot,
      x: Math.round((MAP_CENTRE.x + Math.cos(a) * MAP_CENTRE.ringR) * 10) / 10,
      y: Math.round((MAP_CENTRE.y + Math.sin(a) * MAP_CENTRE.ringR) * 10) / 10,
      angle: a,
    });
  }),
);

function makeRailwayRampPts() {
  // Long elevated brass railway on a trestle bridge (Bombay-Calcutta & Transcontinental line).
  // Enters left-centre at [180, 434] (wide halfWidth=27, >= 4-5 cradle windows),
  // climbs smoothly clear of bumpers (x>=216) and top lanes (x>=182) to [156, 214],
  // sweeps around the upper trestle arch [156, 162] -> [106, 168] -> [104, 236],
  // and returns cleanly down [104, 236] -> [104, 378] -> [102, 520] -> [98, 658] into the left inlane.
  const up = sampleCubic([180, 434], [170, 358], [160, 284], [156, 214], 10);
  const arch = sampleCubic([156, 214], [156, 162], [106, 168], [104, 236], 12);
  const down = sampleCubic([104, 236], [104, 378], [102, 520], [98, 658], 12);
  return [...up, ...arch.slice(1), ...down.slice(1)];
}

export const EIGHTY_TABLE = {
  id: 'eighty',
  nameKey: 'table.eighty.name',
  taglineKey: 'table.eighty.tagline',
  mechanicKey: 'table.eighty.mechanic',
  coverImg: 'img/cover-eighty.webp',
  fieldImg: 'img/field-eighty.webp',
  gravityMult: 0.99,
  bumperKick: 715,
  slingKick: 635,
  skillBands: Object.freeze([
    Object.freeze([0.15, 0.36]), // lane 2 (right)
    Object.freeze([0.37, 0.60]), // lane 1 (middle)
    Object.freeze([0.61, 0.80]), // lane 0 (left)
  ]),
  palette: {
    // Warm Victorian travel atlas: parchment & sepia map, Reform-Club green & brass,
    // steamship red & black, deep ocean blue for sea routes, railway-ticket cream
    bgTop: '#3a2d1f',
    bgMid: '#2a2117',
    bgBot: '#1b150f',
    vignette: 'rgba(14, 10, 6, 0.30)',
    wood: '#2f2014', // dark mahogany travel trunk
    woodEdge: '#c89c4a', // Victorian polished brass
    wall: '#d8b774', // antique brass railway rail
    wallHighlight: '#f6ebd2', // railway-ticket cream highlight
    rail: '#c99c46', // brass railway trestle wireform
    railGlow: '#fae3a4',
    bumperA: '#b83c32', // steamship funnel red
    bumperB: '#c89c4a', // brass paddle wheel
    bumperC: '#255c47', // Reform-Club green
    accent: '#cfa14c', // antique brass
    accentSoft: 'rgba(207, 161, 76, 0.30)',
    warmGlow: '#fae8b8', // warm station lantern & ticket cream glow
    targetLit: '#e6b858', // warm brass stamp amber
    targetOff: '#574635', // sepia leather
    slingFill: '#1e4232', // Reform-Club baize green
    apron: '#1e3529', // Reform-Club deep green apron
    flipper: '#f3e7cc', // railway-ticket cream bat
    flipperRubber: '#b83c32', // steamship red rubber
    parchment: '#ede0c2',
    sepia: '#5e4630',
    clubGreen: '#1f4a36',
    oceanBlue: '#1f4f6e',
    steamRed: '#b83c32',
    steamBlack: '#1c1b19',
    brass: '#cfa14c',
    waterLine: 'rgba(62, 134, 174, 0.24)',
  },
  spec: {
    // 3 upper top rollover lanes (clean monotonic skill-shot bands, 0 dead spots)
    topLanes: {
      xs: [182, 232, 282, 332],
      y0s: [146, 158, 170, 182],
      y1: 214,
      sensorY: 194,
    },
    // Own distinct lower third (unique pivotX, pivotY, len, rest, up vs all 5 other tables)
    flippers: { pivotX: 145.5, pivotY: 866, len: 91.4, rest: 0.50, up: -0.43 },
    // Straight brass-railway-track inlanes; >= 31 u outlane channel (62.6 - 2.8 - 28 = 31.8 u; post 31.1 u)
    inlane: { topY: 658, midY: 806, endX: 137.0, endY: 848, curved: false, outX: 62.6, guideT: 2.8, postR: 3.5, postE: 0.12 },
    // Reform-Club green & brass slingshots
    sling: { a: [122, 668], b: [122, 750], c: [161, 780], upTilt: 0.86, rounded: false },
    // Stepped Victorian railway-ticket & Reform-Club apron
    apron: { leftPts: [[22, 844], [64, 898], [122, 944], [176, 980]] },
    // Aimable Left Steamer Orbit & Right Date-Line Lane inner guide walls + outer railway-buffer deflectors
    walls: [
      // Left Steamer Orbit flared entrance inner wall
      { a: [92, 336], b: [82, 274], kind: 'guide', t: 5.0, e: 0.24, mu: 0.004 },
      // Right Date-Line Lane entrance inner wall
      { a: [430, 224], b: [426, 304], kind: 'guide', t: 4.8, e: 0.24, mu: 0.004 },
      // Outer-wall railway-buffer deflectors above outlanes
      { a: [22, 566], b: [55.0, 598], kind: 'guide', t: 4.0, e: 0.24 },
      { a: [55.0, 598], b: [22, 636], kind: 'guide', t: 4.0, e: 0.34 },
      { a: [486, 566], b: [453.0, 598], kind: 'guide', t: 4.0, e: 0.24 },
      { a: [453.0, 598], b: [486, 636], kind: 'guide', t: 4.0, e: 0.34 },
    ],
    curves: [
      // Left Steamer Orbit inner arch curve
      { pts: sampleArc(ARCH.cx, ARCH.cy, 198, Math.PI, Math.PI * 1.19, 12), t: 5.0, e: 0.20, mu: 0.004 },
      // Right Date-Line Lane inner arch curve
      {
        pts: sampleCubic([418, 148], [427, 170], [430, 196], [430, 224], 8),
        t: 4.8,
        e: 0.20,
        mu: 0.004,
      },
    ],
    posts: [
      [92, 336, 5.5, 0.34, 'steamer-left-mouth'],
      [116.3, 162.7, 5.0, 0.30, 'steamer-left-top'],
      [418, 148, 5.0, 0.30, 'dateline-right-top'],
      [426, 304, 5.5, 0.34, 'dateline-right-mouth'],
    ],
    // 3 Paddle-Wheel / Steam-Vent Pop Bumpers (clear of top lanes, Railway Ramp, and orbits)
    bumpers: [
      { x: 234, y: 276, r: 18.0, kick: 715 },
      { x: 318, y: 272, r: 18.0, kick: 715 },
      { x: 274, y: 332, r: 17.5, kick: 695 },
    ],
    // Reform Club whist card-table targets (mid-left wall) + Detective Fix wandering target (3 spots really apart!)
    standTargets: [
      { id: 'RC1', bank: 'reformClub', a: [38, 428], b: [35, 462] },
      { id: 'RC2', bank: 'reformClub', a: [36, 468], b: [33, 502] },
      { id: 'RC3', bank: 'reformClub', a: [34, 508], b: [31, 542] },
      // Detective Fix's 3 wandering positions (only 1 active at a time via world.hiddenTargets; angled so ball never rests on top!)
      { id: 'FX0', bank: 'detectiveFix', a: [252, 396], b: [284, 412] },
      { id: 'FX1', bank: 'detectiveFix', a: [378, 332], b: [398, 362] },
      { id: 'FX2', bank: 'detectiveFix', a: [116, 542], b: [132, 574] },
    ],
    // Passepartout's Detours: 3 drop targets on the right wall (Yokohama circus, Medicine Bow bridge, Shanghai fog)
    dropTargets: [
      { id: 'PD1', bank: 'detours', a: [466, 356], b: [469, 386] },
      { id: 'PD2', bank: 'detours', a: [468, 392], b: [471, 422] },
      { id: 'PD3', bank: 'detours', a: [470, 428], b: [473, 458] },
    ],
    // Kiouni Scoop on the right (elephant ride; starts lit leg/mode & locks 3 balls for Full Steam Multiball)
    scoops: [
      {
        id: 'kiouniScoop',
        x: 382,
        y: 504,
        r: 21.0,
        holdTime: 0.70,
        ejectVx: -225,
        ejectVy: 275,
      },
    ],
    spinners: [],
    rollovers: [],
    // Long elevated Railway Ramp on a brass trestle bridge
    ramps: [
      {
        id: 'railwayRamp',
        pts: makeRailwayRampPts(),
        halfWidth: 27,
        apex: 0.34,
        minSpeed: 165,
        returnSpeed: 540,
        exitVx: 0,
        exitVy: 320,
      },
    ],
  },
  mapCentre: MAP_CENTRE,
  stampPositions: STAMP_POSITIONS,
};

export function buildEightyGeo() {
  return buildTableGeo(EIGHTY_TABLE.spec);
}

/** Helper: return the stop definition for the currently lit destination leg (1..8). */
export function getCurrentLegDef(ts) {
  const idx = Math.max(1, Math.min(JOURNEY_STOPS.length - 1, ts.currentStop || 1));
  return JOURNEY_STOPS[idx];
}

export function createEightyState() {
  return {
    // Signature: The Journey Map (9 stamps: 0 = London start stamped, 1..8 = legs to stamp)
    stamps: JOURNEY_STOPS.map((_, i) => i === 0),
    currentStop: 1, // index 1..8 of the currently lit destination
    currentLegShot: JOURNEY_STOPS[1].shot, // 'railwayRamp'
    currentLegTransport: JOURNEY_STOPS[1].transport, // 'train'
    legsCompleted: 0,
    journeysCompleted: 0,

    // Calendar dial & Classic-only leg timer
    daysUsed: 0, // 0..80+ (dial shows days used out of 80; Date Line subtracts 1)
    daysLost: 0, // Classic only: increments when a leg countdown expires (always 0 in Calm!)
    daysSavedByDateLine: 0,
    legTimer: null, // initialized to classicLegSec in Classic on first step; ALWAYS null in Calm!
    legDuration: null,
    legTimerInit: false,
    dateLineCrossings: 0,
    stampCelebration: 0,

    // Reform Club whist card-table targets (Rank 1 + bonus)
    reformLit: { RC1: false, RC2: false, RC3: false },
    reformResetTimer: 0,

    // Passepartout's Detours drop targets (earned outlane save + detour bonus)
    detoursCompleted: 0,
    detourResetTimer: 0,
    detourSaveLit: false,
    detourSaveTimer: 0,

    // Detective Fix wandering target (3 positions; calm delay bonus)
    fixPos: 0, // 0 | 1 | 2
    fixTimer: FIX_MOVE_PERIOD,
    fixDelays: 0,

    // Full Steam 3-Ball Multiball (3 locks in Kiouni Scoop / Steamer Hold)
    locks: 0, // 0..3
    multiball: false, // true during Full Steam 3-ball OR "A Day to Spare" 2-ball Finale
    fullSteamMultiball: false, // true ONLY during 3-lock Full Steam Multiball
    multiballSaverLeft: 0,
    multiballJackpot: 800,
    multiballJackpotsScored: 0,

    // Finale stamp-by-stamp celebration tracker
    finaleStampsLit: 0,
  };
}

function syncFixTargets(game) {
  const ts = game.tableState;
  if (!game.world.hiddenTargets) game.world.hiddenTargets = Object.create(null);
  for (let i = 0; i < FIX_IDS.length; i++) {
    game.world.hiddenTargets[FIX_IDS[i]] = i !== ts.fixPos;
  }
}

/** Advance the Journey Map by one stamped city when the current leg's shot is hit. */
function completeCurrentLeg(game, addScore, emitLabel) {
  const ts = game.tableState;
  const stopIdx = Math.max(1, Math.min(JOURNEY_STOPS.length - 1, ts.currentStop));
  const stop = JOURNEY_STOPS[stopIdx];

  ts.stamps[stopIdx] = true;
  ts.legsCompleted++;
  ts.stampCelebration = 1.6;
  ts.daysUsed = Math.max(0, ts.daysUsed + stop.legDays);

  const legPts = 400;
  addScore(legPts);
  emitLabel(stop.cityKey, legPts, MAP_CENTRE.x, MAP_CENTRE.y - 94, stopIdx === JOURNEY_STOPS.length - 1);
  game.frameEvents.push({ kind: 'cityFanfare', stopIndex: stopIdx, stopId: stop.id });

  if (stopIdx >= JOURNEY_STOPS.length - 1) {
    // Arrived back in London! Full circumnavigation complete!
    ts.journeysCompleted++;
    const daysSpare = Math.max(0, TOTAL_JOURNEY_DAYS - ts.daysUsed);
    const arrivalBonus = game.mode === 'classic' ? 900 + daysSpare * 35 : 1000;
    addScore(arrivalBonus);
    emitLabel('label.londonArrival', arrivalBonus, MAP_CENTRE.x, MAP_CENTRE.y - 44, true);
    game.frameEvents.push({ kind: 'londonArrival', daysUsed: ts.daysUsed, daysSpare });

    // Arriving back in London with days to spare triggers "A Day to Spare" Finale (book ending twist)!
    if (game.missions && game.missions.phase !== 'finale') {
      game.notifyMissionEvent({ kind: 'londonArrival', daysSpare });
    }

    // Begin the next round-the-world voyage cleanly
    for (let i = 0; i < ts.stamps.length; i++) ts.stamps[i] = i === 0;
    ts.currentStop = 1;
    ts.daysUsed = 0;
  } else {
    ts.currentStop = stopIdx + 1;
  }

  const nextStop = getCurrentLegDef(ts);
  ts.currentLegShot = nextStop.shot;
  ts.currentLegTransport = nextStop.transport;
  if (game.mode === 'classic') {
    ts.legDuration = nextStop.classicLegSec;
    ts.legTimer = nextStop.classicLegSec;
  } else {
    ts.legDuration = null;
    ts.legTimer = null;
  }
}

export function stepEightyTable(game, events) {
  const ts = game.tableState;
  const isRealPlay = game.phase === 'playing' && !game.tilted;

  // 1. Initialize Classic-only leg timer cleanly (Calm ALWAYS stays null!)
  if (!ts.legTimerInit) {
    ts.legTimerInit = true;
    const leg = getCurrentLegDef(ts);
    if (game.mode === 'classic') {
      ts.legDuration = leg.classicLegSec;
      ts.legTimer = leg.classicLegSec;
    } else {
      ts.legDuration = null;
      ts.legTimer = null;
    }
  }
  if (game.mode !== 'classic') {
    ts.legTimer = null;
    ts.legDuration = null;
  }

  // 2. Classic-ONLY leg timer ticks ONLY in real play time; expiry costs days but NEVER ends the journey!
  if (game.mode === 'classic' && isRealPlay && ts.legTimer !== null) {
    ts.legTimer = Math.max(0, ts.legTimer - STEP);
    if (ts.legTimer === 0) {
      ts.daysUsed += LEG_TIMEOUT_DAYS_LOST;
      ts.daysLost += LEG_TIMEOUT_DAYS_LOST;
      const leg = getCurrentLegDef(ts);
      ts.legDuration = leg.classicLegSec;
      ts.legTimer = leg.classicLegSec;
      events.push({ kind: 'calendarTick', daysUsed: ts.daysUsed, lost: LEG_TIMEOUT_DAYS_LOST });
      events.push({
        kind: 'label',
        key: 'label.daysLost',
        points: 0,
        x: MAP_CENTRE.x,
        y: MAP_CENTRE.y - 46,
      });
    }
  }

  if (isRealPlay && ts.stampCelebration > 0) {
    ts.stampCelebration = Math.max(0, ts.stampCelebration - STEP);
  }

  // 3. Earned outlane save (Classic, lit by completing Passepartout's 3 detour drop targets)
  if (isRealPlay && ts.detourSaveTimer > 0) {
    ts.detourSaveTimer = Math.max(0, ts.detourSaveTimer - STEP);
    if (ts.detourSaveTimer === 0) ts.detourSaveLit = false;
  }
  game.world.outlaneSaveY = 766;
  const saveActive = !game.world.outlaneSaver && ts.detourSaveLit;
  game.world.outlaneSaveLeft = saveActive;
  game.world.outlaneSaveRight = saveActive;

  // 4. Detective Fix wanders between 3 positions in real play time ONLY
  if (isRealPlay) {
    ts.fixTimer -= STEP;
    if (ts.fixTimer <= 0) {
      ts.fixTimer = FIX_MOVE_PERIOD;
      ts.fixPos = (ts.fixPos + 1) % FIX_IDS.length;
    }
  }
  syncFixTargets(game);

  // 5. Reform Club card-table target bank gentle reset after all 3 hit
  if (isRealPlay && ts.reformResetTimer > 0) {
    ts.reformResetTimer = Math.max(0, ts.reformResetTimer - STEP);
    if (ts.reformResetTimer === 0) {
      for (const id of REFORM_IDS) ts.reformLit[id] = false;
    }
  }

  // 6. Passepartout's Detour drop targets reset after all 3 dropped
  if (isRealPlay && ts.detourResetTimer > 0) {
    ts.detourResetTimer = Math.max(0, ts.detourResetTimer - STEP);
    if (ts.detourResetTimer === 0) {
      for (const id of DETOUR_IDS) game.world.dropTargets[id] = false;
    }
  }

  // 7. Multiball ball saver & end detection
  if (isRealPlay && ts.multiballSaverLeft > 0) {
    ts.multiballSaverLeft = Math.max(0, ts.multiballSaverLeft - STEP);
  }
  if ((ts.multiball || ts.fullSteamMultiball) && game.world.balls.length <= 1 && game.pendingLaunches === 0) {
    ts.multiball = false;
    if (ts.fullSteamMultiball) {
      ts.fullSteamMultiball = false;
      ts.locks = 0;
      ts.multiballJackpot = 800;
    }
  }

  // 8. Auto-eject balls held in Kiouni Scoop (angled down-left with re-capture cooldown)
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.scoopId === 'kiouniScoop') {
      const sc = game.world.geo.scoops.find((s) => s.id === 'kiouniScoop');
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

export function onEightyEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(30);
  } else if (ev.kind === 'sling') {
    addScore(20);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.detourSaveLit = false;
    ts.detourSaveTimer = 0;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(100);
    emitLabel('label.detourSave', 100, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'target' && ev.bank === 'reformClub') {
    addScore(120);
    ts.reformLit[ev.id] = true;
    const allLit = REFORM_IDS.every((id) => ts.reformLit[id]);
    if (allLit) {
      addScore(350);
      ts.reformResetTimer = 0.85;
      emitLabel('label.reformBonus', 350, 126, 486, true);
      game.frameEvents.push({ kind: 'chime', step: 3 });
    } else {
      game.frameEvents.push({ kind: 'chime', step: 1 });
    }
  } else if (ev.kind === 'target' && ev.bank === 'detectiveFix') {
    ts.fixDelays++;
    addScore(300);
    if (game.mode === 'classic' && ts.legTimer !== null && ts.legDuration !== null) {
      ts.legTimer = Math.min(ts.legDuration, ts.legTimer + FIX_DELAY_BONUS_SEC);
    }
    ts.fixPos = (ts.fixPos + 1) % FIX_IDS.length;
    ts.fixTimer = FIX_MOVE_PERIOD;
    syncFixTargets(game);
    emitLabel('label.fixDelayed', 300, ev.x || MAP_CENTRE.x, (ev.y || 400) - 26);
    game.frameEvents.push({ kind: 'calendarTick' });
  } else if (ev.kind === 'dropTarget' && ev.bank === 'detours') {
    addScore(140);
    const legMatch = ts.currentLegShot === 'detours';
    if (legMatch) {
      completeCurrentLeg(game, addScore, emitLabel);
    }
    const allDropped = DETOUR_IDS.every((id) => game.world.dropTargets[id]);
    if (allDropped) {
      ts.detoursCompleted++;
      ts.detourResetTimer = 0.9;
      if (game.mode === 'classic') {
        ts.detourSaveLit = true;
        ts.detourSaveTimer = 9.5;
        addScore(400);
        emitLabel('label.detoursClassic', 400, 360, 410, true);
      } else {
        addScore(500);
        emitLabel('label.detoursCalm', 500, 360, 410, true);
      }
      game.frameEvents.push({ kind: 'chime', step: 4 });
    }
  } else if (ev.kind === 'ramp' && ev.id === 'railwayRamp') {
    game.frameEvents.push({ kind: 'railClack' });
    game.frameEvents.push({ kind: 'steamWhistle' });

    const legMatch = ts.currentLegShot === 'railwayRamp';
    if (ts.fullSteamMultiball) {
      const jp = ts.multiballJackpot;
      addScore(jp);
      ts.multiballJackpotsScored++;
      ts.multiballJackpot = Math.min(1800, ts.multiballJackpot + 140);
      emitLabel('label.fullSteamJackpot', jp, 178, 286, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(300);
      if (!legMatch) {
        emitLabel('label.railwayRamp', 300, 178, 286);
      }
    }
    if (legMatch) {
      completeCurrentLeg(game, addScore, emitLabel);
    }
  } else if (ev.kind === 'orbit') {
    game.frameEvents.push({ kind: 'shipHorn' });
    if (ev.side === 'right') {
      // THE DATE LINE LANE: crossing the 180th meridian gains a day back!
      ts.dateLineCrossings++;
      if (ts.daysUsed > 0) {
        ts.daysUsed = Math.max(0, ts.daysUsed - 1);
      }
      ts.daysSavedByDateLine++;
      game.frameEvents.push({ kind: 'calendarTick', gained: 1 });
      const legMatch = ts.currentLegShot === 'dateLine';
      addScore(320);
      emitLabel('label.dateLineDayBack', 320, 344, 174, true);
      if (legMatch) {
        completeCurrentLeg(game, addScore, emitLabel);
      }
    } else {
      // LEFT ORBIT: Steamer Orbit (Mongolia, Rangoon, Carnatic, Henrietta sea routes)
      const legMatch = ts.currentLegShot === 'steamerOrbit';
      if (ts.fullSteamMultiball) {
        const jp = ts.multiballJackpot;
        addScore(jp);
        ts.multiballJackpotsScored++;
        ts.multiballJackpot = Math.min(1800, ts.multiballJackpot + 140);
        emitLabel('label.fullSteamJackpot', jp, 166, 174, true);
        game.frameEvents.push({ kind: 'jackpot' });
        game.awardExtraBallEligible();
      } else {
        addScore(240);
        if (!legMatch) {
          emitLabel('label.steamerOrbit', 240, 166, 174);
        }
      }
      if (legMatch) {
        completeCurrentLeg(game, addScore, emitLabel);
      }
    }
  } else if (ev.kind === 'scoop' && ev.id === 'kiouniScoop') {
    game.frameEvents.push({ kind: 'elephantTrumpet' });
    const legMatch = ts.currentLegShot === 'kiouniScoop';
    if (legMatch) {
      completeCurrentLeg(game, addScore, emitLabel);
    }

    const finaleReady =
      game.missions &&
      game.missions.phase === 'readyStart' &&
      game.missions.rankIndex >= 4;
    if (finaleReady) {
      // Finale starts on this Kiouni Scoop visit — preserve banked locks and do not start 3-ball Full Steam!
      addScore(200);
    } else if (ts.fullSteamMultiball) {
      addScore(220);
      emitLabel('label.fullSteam', 220, ev.x - 24, ev.y - 28);
    } else {
      ts.locks = Math.min(3, ts.locks + 1);
      game.frameEvents.push({ kind: 'chime', step: ts.locks });
      if (ts.locks >= 3) {
        ts.multiball = true;
        ts.fullSteamMultiball = true;
        ts.multiballSaverLeft = 10.0;
        ts.multiballJackpot = Math.max(800, ts.multiballJackpot);
        const needed = Math.max(0, 3 - (game.world.balls.length + game.pendingLaunches));
        game.queueMultiball(needed);
        addScore(650);
        emitLabel('label.fullSteamMultiball', 650, XC, 336, true);
        game.frameEvents.push({ kind: 'multiballStart' });
      } else {
        addScore(220);
        if (!legMatch) {
          emitLabel('label.steamerLocked', 220, ev.x - 28, ev.y - 28);
        }
      }
    }
  }
}
