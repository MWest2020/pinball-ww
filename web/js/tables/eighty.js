// Table 6: Around the World in 80 Days (nl: De reis om de wereld in 80 dagen)
// Theme: Warm Victorian travel atlas — Jules Verne's 1872/1873 novel (public domain).
// Strict book fidelity: train, steamer, elephant Kiouni, land-yacht sledge (1873 book only).
// Signature mechanic: The Journey Map — 8 city stamps in book order drawn as a ring around the brass
// calendar dial (London start & finish share the 12-o'clock stamp); each leg lights a different shot with its means of travel on the insert.
// In CLASSIC ONLY, each leg has a visible countdown in real play time (paused during Finale) that
// costs "days" when it runs out (never ending the journey); in CALM there are no leg timers and no days lost.
// Crossing the Date-Line Lane (right orbit) once per journey (when daysUsed > 0) banks 1 day back,
// revealed at London (the book's ending twist). Arriving in London awards its own "Around the World!"
// celebration/bonus with days-spare bonus and NEVER skips story ranks or writes completedRanks.
// The "A Day to Spare" 2-ball Finale starts ONLY after Rank 5 via the normal Kiouni Scoop finale start.
// Also: Railway Ramp (brass railway trestle), Steamer Orbit (left orbit), Kiouni Scoop (right saucer,
// 3 locks -> Full Steam 3-ball multiball, never overlapping Finale), Passepartout's Detours (3 drop targets ->
// earned outlane save + full bank completes Yokohama), Reform Club whist targets, Detective Fix's Warrant
// (wandering stand-up target across 3 clear positions, ball-safe moves), 3 paddle-wheel bumpers, own lower third.

import { buildTableGeo, sampleCubic, sampleArc } from './common.js';
import { STEP, XC, ARCH, R, closestOnSeg } from '../physics.js';

export const TOTAL_JOURNEY_DAYS = 80;
export const LEG_TIMEOUT_DAYS_LOST = 2; // days lost in Classic when a leg countdown expires (never ends journey)
export const FIX_MOVE_PERIOD = 7.0; // seconds of real play between Detective Fix moves
export const FIX_DELAY_BONUS_SEC = 4.0; // delaying Detective Fix grants +4 s breathing room on the active Classic leg
export const KIOUNI_FOLLOWUP_SEC = 8.0; // Classic follow-up window from Kiouni Scoop to Railway Ramp
export const LONDON_CELEBRATION_SEC = 2.6; // seconds daysUsed & all 8 ring stamps stay shown after arriving in London

// 9 city stops in exact book order around the world (Stop 0 = London departure, Stops 1..8 = 8 travel legs).
// Every consecutive leg requires a DIFFERENT shot (including Leg 8 -> Leg 1 wrap), with its book means of travel!
export const JOURNEY_STOPS = Object.freeze([
  Object.freeze({
    id: 'londonStart',
    code: 'LON',
    cityKey: 'city.london',
    cityNameKey: 'cityName.london',
    transport: 'train',
    stampIcon: 'clock',
    shot: null, // departure point (stamped at start)
    legDays: 0,
    classicLegSec: 0,
  }),
  Object.freeze({
    id: 'suez',
    code: 'SUE',
    cityKey: 'city.suez',
    cityNameKey: 'cityName.suez',
    transport: 'train', // Mont Cenis railway & steamer
    stampIcon: 'train',
    shot: 'railwayRamp',
    legDays: 7,
    classicLegSec: 26,
  }),
  Object.freeze({
    id: 'bombay',
    code: 'BOM',
    cityKey: 'city.bombay',
    cityNameKey: 'cityName.bombay',
    transport: 'steamer', // P&O screw steamer Mongolia
    stampIcon: 'steamer',
    shot: 'steamerOrbit',
    legDays: 11,
    classicLegSec: 26,
  }),
  Object.freeze({
    id: 'calcutta',
    code: 'CAL',
    cityKey: 'city.calcutta',
    cityNameKey: 'cityName.calcutta',
    transport: 'elephant', // Elephant Kiouni -> rejoin railway within 8 s (Classic)
    stampIcon: 'elephant',
    shot: 'kiouniScoop',
    steps: Object.freeze(['kiouniScoop', 'railwayRamp']),
    comboSec: KIOUNI_FOLLOWUP_SEC,
    legDays: 5,
    classicLegSec: 26,
  }),
  Object.freeze({
    id: 'hongKong',
    code: 'HKG',
    cityKey: 'city.hongKong',
    cityNameKey: 'cityName.hongKong',
    transport: 'steamer', // Steamer Rangoon / pilot-boat Tankadere
    stampIcon: 'schooner',
    shot: 'steamerOrbit',
    legDays: 11,
    classicLegSec: 26,
  }),
  Object.freeze({
    id: 'yokohama',
    code: 'YOK',
    cityKey: 'city.yokohama',
    cityNameKey: 'cityName.yokohama',
    transport: 'steamer', // Carnatic / Shanghai typhoon & circus detour (full detour bank)
    stampIcon: 'pagoda',
    shot: 'detours',
    legDays: 6,
    classicLegSec: 26,
  }),
  Object.freeze({
    id: 'sanFrancisco',
    code: 'SFO',
    cityKey: 'city.sanFrancisco',
    cityNameKey: 'cityName.sanFrancisco',
    transport: 'steamer', // Pacific steamer then 180th Meridian Date Line
    stampIcon: 'meridian',
    shot: 'dateLine',
    steps: Object.freeze(['steamerOrbit', 'dateLine']),
    legDays: 15,
    classicLegSec: 28,
  }),
  Object.freeze({
    id: 'newYork',
    code: 'NYC',
    cityKey: 'city.newYork',
    cityNameKey: 'cityName.newYork',
    transport: 'sledge', // Wind-driven land-yacht sledge across Nebraska & Pacific Railroad
    stampIcon: 'sledge',
    shot: 'railwayRamp',
    legDays: 7,
    classicLegSec: 26,
  }),
  Object.freeze({
    id: 'londonReturn',
    code: 'LON',
    cityKey: 'city.londonReturn',
    cityNameKey: 'cityName.londonReturn',
    transport: 'steamer', // Screw steamer Henrietta across the Atlantic back to London
    stampIcon: 'bell',
    shot: 'steamerOrbit',
    legDays: 8,
    classicLegSec: 26,
  }),
]);

export const REFORM_IDS = Object.freeze(['RC1', 'RC2', 'RC3']);
export const DETOUR_IDS = Object.freeze(['PD1', 'PD2', 'PD3']);
export const FIX_IDS = Object.freeze(['FX0', 'FX1', 'FX2']);

// Centre of the Journey Map route ring & Calendar Dial
export const MAP_CENTRE = Object.freeze({ x: XC, y: 544, ringR: 75, dialR: 38 });

// 8 distinct cities around the Journey Map ring (London start & London finish share the SAME 12-o'clock stamp!)
export const RING_CITY_COUNT = JOURNEY_STOPS.length - 1;

export const STAMP_POSITIONS = Object.freeze(
  JOURNEY_STOPS.map((stop, i) => {
    const ringIndex = i % RING_CITY_COUNT;
    const a = -Math.PI * 0.5 + (ringIndex / RING_CITY_COUNT) * Math.PI * 2;
    return Object.freeze({
      index: i,
      ringIndex,
      id: stop.id,
      code: stop.code,
      transport: stop.transport,
      stampIcon: stop.stampIcon,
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
  const up = sampleCubic([186, 434], [174, 358], [162, 284], [156, 214], 10);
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
  slingKick: 622,
  skillBands: Object.freeze([
    Object.freeze([0.15, 0.36]), // lane 2 (right)
    Object.freeze([0.37, 0.60]), // lane 1 (middle)
    Object.freeze([0.61, 0.80]), // lane 0 (left)
  ]),
  palette: {
    // Warm Victorian travel atlas: bright warm parchment map, Reform-Club green & brass,
    // steamship red & black, deep ocean blue for sea routes, railway-ticket cream
    bgTop: '#c9ba9c',
    bgMid: '#b5a589',
    bgBot: '#948772',
    vignette: 'rgba(26, 20, 12, 0.14)',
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
    oceanBright: '#4ec5e8',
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
    // Short quick race-against-time flippers: narrow gap, fast snappy solenoid (omegaUp=41.5 -> 25 ms stroke, <= 2150 u/s)
    flippers: { pivotX: 151.0, pivotY: 864, len: 88.5, rest: 0.485, up: -0.44, omegaUp: 41.5, alphaUp: 8500, transfer: 0.506 },
    // Straight brass-railway-track inlanes feeding inward to the narrow pivot stance; >= 31 u outlane channel
    inlane: { topY: 658, midY: 806, endX: 142.0, endY: 846, curved: false, outX: 62.8, guideT: 2.8, postR: 3.5, postE: 0.14 },
    // Short compact rounded railway-buffer slingshots (c=[150,766] stays cleanly behind/above pivot!)
    sling: { a: [120, 682], b: [120, 738], c: [150, 766], upTilt: 0.90, rounded: true },
    // 3-stepped Victorian luggage-trunk & Reform-Club apron
    apron: { leftPts: [[22, 838], [62, 876], [108, 938], [182, 980]] },
    // Aimable Left Steamer Orbit & Right Date-Line Lane inner guide walls + outer railway-buffer deflectors
    walls: [
      // Left Steamer Orbit flared entrance inner wall
      { a: [92, 336], b: [82, 274], kind: 'guide', t: 5.0, e: 0.24, mu: 0.004 },
      // Right Date-Line Lane entrance inner wall
      { a: [426, 224], b: [420, 304], kind: 'guide', t: 4.8, e: 0.24, mu: 0.004 },
      // Outer-wall railway-buffer deflectors above outlanes
      { a: [22, 568], b: [40.0, 602], kind: 'guide', t: 4.0, e: 0.23 },
      { a: [40.0, 602], b: [22, 639], kind: 'guide', t: 4.0, e: 0.44 },
      { a: [486, 568], b: [468.0, 602], kind: 'guide', t: 4.0, e: 0.23 },
      { a: [468.0, 602], b: [486, 639], kind: 'guide', t: 4.0, e: 0.44 },
    ],
    curves: [
      // Left Steamer Orbit inner arch curve
      { pts: sampleArc(ARCH.cx, ARCH.cy, 198, Math.PI, Math.PI * 1.19, 12), t: 5.0, e: 0.20, mu: 0.004 },
      // Right Date-Line Lane inner arch curve
      {
        pts: sampleCubic([418, 148], [425, 170], [426, 196], [426, 224], 8),
        t: 4.8,
        e: 0.20,
        mu: 0.004,
      },
    ],
    posts: [
      [92, 336, 5.5, 0.34, 'steamer-left-mouth'],
      [116.3, 162.7, 5.0, 0.30, 'steamer-left-top'],
      [418, 148, 5.0, 0.30, 'dateline-right-top'],
      [420, 304, 5.5, 0.34, 'dateline-right-mouth'],
    ],
    // 3 Paddle-Wheel / Steam-Vent Pop Bumpers (clear of top lanes, Railway Ramp, and orbits)
    bumpers: [
      { x: 234, y: 276, r: 18.0, kick: 715 },
      { x: 318, y: 272, r: 18.0, kick: 715 },
      { x: 274, y: 332, r: 17.5, kick: 695 },
    ],
    // Reform Club whist card-table targets (mid-left wall) + Detective Fix wandering target (3 spots really apart & clear of ramp rails!)
    standTargets: [
      { id: 'RC1', bank: 'reformClub', a: [38, 428], b: [35, 462] },
      { id: 'RC2', bank: 'reformClub', a: [36, 468], b: [33, 502] },
      { id: 'RC3', bank: 'reformClub', a: [34, 508], b: [31, 542] },
      // Detective Fix's 3 wandering positions (only 1 active at a time via world.hiddenTargets; clear of ramp rails & angled so ball never traps!)
      { id: 'FX0', bank: 'detectiveFix', a: [252, 396], b: [284, 412] },
      { id: 'FX1', bank: 'detectiveFix', a: [378, 332], b: [398, 362] },
      { id: 'FX2', bank: 'detectiveFix', a: [152, 598], b: [174, 624] },
    ],
    // Passepartout's Detours: 3 drop targets on the right wall (Yokohama circus, Medicine Bow bridge, Shanghai typhoon)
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
        halfWidth: 28,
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

/** Helper: return the active shot tag for a stop & step index. */
export function getLegStepShot(stop, step = 0) {
  if (stop && stop.steps && stop.steps.length > 0) {
    return stop.steps[Math.max(0, Math.min(stop.steps.length - 1, step))];
  }
  return stop ? stop.shot : 'railwayRamp';
}

/**
 * Pure HUD formatter for the active Around the World in 80 Days leg.
 * Classic: "Next: Bombay · steamer · Steamer Orbit · 18 s" (timerSec = 18).
 * Calm: "Next: Bombay · steamer · Steamer Orbit" (timerSec = null, NO seconds).
 */
export function formatEightyLegHud(game, lang, translateFn) {
  const ts = game.tableState;
  const stop = getCurrentLegDef(ts);
  const city = translateFn(lang, stop.cityNameKey);
  const transport = translateFn(lang, `transport.${stop.transport}`);
  let shotLabel = translateFn(lang, `shot.${ts.currentLegShot}`);
  if (ts.currentLegShot === 'detours' && game.world && game.world.dropTargets) {
    const down = DETOUR_IDS.filter((id) => game.world.dropTargets[id]).length;
    shotLabel = `${shotLabel} (${down}/${DETOUR_IDS.length})`;
  }
  const prefix = translateFn(lang, 'hud.next');
  const legText = `${prefix}: ${city} · ${transport} · ${shotLabel}`;
  const inFinale = !!(game.missions && game.missions.phase === 'finale');
  let timerSec = null;
  if (game.mode === 'classic' && !inFinale) {
    const rawSec = ts.legComboTimer !== null ? ts.legComboTimer : ts.legTimer;
    if (rawSec !== null && rawSec !== undefined) {
      timerSec = Math.max(1, Math.ceil(rawSec));
    }
  }
  const fullText = timerSec !== null ? `${legText} · ${timerSec} s` : legText;
  return { legText, timerSec, fullText };
}

export function createEightyState() {
  const firstLeg = JOURNEY_STOPS[1];
  return {
    // Signature: The Journey Map (8 ring cities, 9 stop entries: 0 = London start stamped, 1..8 = legs to stamp)
    stamps: JOURNEY_STOPS.map((_, i) => i === 0),
    currentStop: 1, // index 1..8 of the currently lit destination
    legStep: 0, // step index within multi-step legs (Calcutta & San Francisco)
    currentLegShot: getLegStepShot(firstLeg, 0), // 'railwayRamp'
    currentLegTransport: firstLeg.transport, // 'train'
    legsCompleted: 0,
    journeysCompleted: 0,
    wagersWon: 0,
    wagersLost: 0,
    lastWagerResult: null, // 'won' | 'lost' | null
    finaleShortcutLit: false, // armed by winning the 80-day wager -> next Finale start (Rank 5) needs 1 shot less!

    // Calendar dial & Classic-only leg timer
    daysUsed: 0, // 0..80+ (dial shows days used out of 80; Date Line twist revealed at London)
    daysLost: 0, // Classic only: increments when a leg countdown expires (always 0 in Calm!)
    daysSavedByDateLine: 0,
    dateLineBanked: false, // at most 1 day back per journey (only when daysUsed > 0), revealed at London
    dateLineRevealed: false,
    legTimer: null, // initialized to classicLegSec in Classic on first step; ALWAYS null in Calm!
    legDuration: null,
    legComboTimer: null, // Classic-only 8 s follow-up window for Kiouni -> Railway Ramp
    legLastTickSec: null,
    legTimerInit: false,
    dateLineCrossings: 0,
    stampCelebration: 0,
    londonCelebration: 0, // keeps final daysUsed & completed route stamps displayed until celebration ends
    pendingJourneyReset: false,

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
    multiballJackpot: 1150,
    multiballJackpotsScored: 0,

    // Finale stamp-by-stamp celebration tracker (wired to game.js & eighty-draw.js)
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

/** Initialize step-0 world flags (hiddenTargets for Detective Fix) immediately at game creation. */
export function initEightyWorld(game) {
  syncFixTargets(game);
}

/** Return true iff no ball is within (ball.r + 24 u) of Fix target `fixIdx`. */
function isFixSpotClearOfBalls(game, fixIdx) {
  const id = FIX_IDS[fixIdx];
  const tg = game.world.geo.standTargets.find((t) => t.id === id);
  if (!tg) return true;
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    const br = b.r || R;
    const cl = closestOnSeg(b.x, b.y, tg.a[0], tg.a[1], tg.b[0], tg.b[1]);
    if (Math.hypot(b.x - cl.x, b.y - cl.y) < br + 24) {
      return false;
    }
  }
  return true;
}

/** Move Detective Fix to the next spot clear of all balls, or defer if none is clear right now. */
function moveFixSafely(game) {
  const ts = game.tableState;
  for (let offset = 1; offset < FIX_IDS.length; offset++) {
    const cand = (ts.fixPos + offset) % FIX_IDS.length;
    if (isFixSpotClearOfBalls(game, cand)) {
      ts.fixPos = cand;
      ts.fixTimer = FIX_MOVE_PERIOD;
      syncFixTargets(game);
      return true;
    }
  }
  // All other spots currently have a ball nearby — defer slightly instead of popping a ball!
  ts.fixTimer = 0.25;
  syncFixTargets(game);
  return false;
}

/** Reset stamps & day counter after the London celebration finishes (or if next voyage begins early). */
function flushPendingJourneyReset(ts) {
  if (!ts.pendingJourneyReset) return;
  for (let i = 0; i < ts.stamps.length; i++) ts.stamps[i] = i === 0;
  ts.daysUsed = 0;
  ts.dateLineBanked = false;
  ts.dateLineRevealed = false;
  ts.londonCelebration = 0;
  ts.pendingJourneyReset = false;
}

/** Advance the Journey Map by one stamped city when the current leg is completed. */
function completeCurrentLeg(game, addScore, emitLabel) {
  const ts = game.tableState;
  // If Leg 1 is scored before the previous London celebration timer expired, flush cleanly first
  if (ts.pendingJourneyReset) {
    flushPendingJourneyReset(ts);
  }

  const stopIdx = Math.max(1, Math.min(JOURNEY_STOPS.length - 1, ts.currentStop));
  const stop = JOURNEY_STOPS[stopIdx];

  ts.stamps[stopIdx] = true;
  ts.legsCompleted++;
  ts.stampCelebration = 1.6;
  ts.daysUsed = Math.max(0, ts.daysUsed + stop.legDays);
  ts.legStep = 0;
  ts.legComboTimer = null;

  const legPts = 700;
  addScore(legPts);
  emitLabel(stop.cityKey, legPts, MAP_CENTRE.x, MAP_CENTRE.y - 94, stopIdx === JOURNEY_STOPS.length - 1);
  game.frameEvents.push({ kind: 'cityFanfare', stopIndex: stopIdx, stopId: stop.id });

  if (stopIdx >= JOURNEY_STOPS.length - 1) {
    // Arrived back in London! Reveal the International Date Line twist (at most 1 day back per journey)!
    ts.journeysCompleted++;
    if (ts.dateLineBanked && ts.daysUsed > 0) {
      ts.daysUsed = Math.max(0, ts.daysUsed - 1);
      ts.daysSavedByDateLine++;
      ts.dateLineRevealed = true;
      game.frameEvents.push({ kind: 'calendarTick', gained: 1 });
      emitLabel('label.dateLineDayBack', 0, MAP_CENTRE.x, MAP_CENTRE.y - 12, true);
    }

    // THE WAGER (book-true): London never skips ranks or writes completedRanks!
    // Arriving within 80 days (or any Calm arrival) wins the wager with a big bonus + lights a Finale shortcut
    // (next Rank 5 needs 1 shot less). Arriving after 80 days in Classic awards a gentle consolation.
    const daysSpare = Math.max(0, TOTAL_JOURNEY_DAYS - ts.daysUsed);
    const wagerWon = game.mode !== 'classic' || ts.daysUsed <= TOTAL_JOURNEY_DAYS;

    if (wagerWon) {
      ts.wagersWon++;
      ts.lastWagerResult = 'won';
      const arrivalBonus = game.mode === 'classic' ? 2400 + daysSpare * 55 : 2400;
      addScore(arrivalBonus);
      // Light Finale shortcut: if already active on Rank 5, apply 1-shot discount right away (only if not yet complete);
      // otherwise arm ts.finaleShortcutLit for when Rank 5 begins.
      if (
        game.missions &&
        game.missions.phase === 'active' &&
        game.missions.rankIndex === 4 &&
        game.missions.progress < game.missions.target - 1
      ) {
        game.missions.progress++;
        ts.finaleShortcutLit = false;
        emitLabel('label.wagerShortcut', 0, MAP_CENTRE.x, 380, true);
        game.frameEvents.push({
          kind: 'missionProgress',
          rank: 5,
          progress: game.missions.progress,
          target: game.missions.target,
        });
      } else {
        ts.finaleShortcutLit = true;
      }
      emitLabel('label.londonArrival', 0, MAP_CENTRE.x, MAP_CENTRE.y - 72, false);
      emitLabel(
        game.mode === 'calm' ? 'label.wagerWonCalm' : 'label.wagerWon',
        arrivalBonus,
        MAP_CENTRE.x,
        MAP_CENTRE.y - 40,
        true,
      );
    } else {
      ts.wagersLost++;
      ts.lastWagerResult = 'lost';
      const consolationBonus = 800;
      addScore(consolationBonus);
      emitLabel('label.londonArrival', 0, MAP_CENTRE.x, MAP_CENTRE.y - 72, false);
      emitLabel('label.wagerLost', consolationBonus, MAP_CENTRE.x, MAP_CENTRE.y - 40, true);
    }
    game.frameEvents.push({
      kind: 'londonArrival',
      daysUsed: ts.daysUsed,
      daysSpare,
      wagerWon,
      finaleShortcut: wagerWon,
    });

    // Keep final daysUsed & completed route visible until the London celebration ends!
    ts.londonCelebration = LONDON_CELEBRATION_SEC;
    ts.pendingJourneyReset = true;
    ts.currentStop = 1;
  } else {
    ts.currentStop = stopIdx + 1;
  }

  const nextStop = getCurrentLegDef(ts);
  // Raise any downed detour targets when entering the Yokohama leg so the full bank is needed from scratch
  if (nextStop.shot === 'detours') {
    for (const id of DETOUR_IDS) game.world.dropTargets[id] = false;
    ts.detourResetTimer = 0;
  }

  ts.currentLegShot = getLegStepShot(nextStop, 0);
  ts.currentLegTransport = nextStop.transport;
  if (game.mode === 'classic') {
    ts.legDuration = nextStop.classicLegSec;
    ts.legTimer = nextStop.classicLegSec;
    ts.legLastTickSec = Math.ceil(nextStop.classicLegSec) + 1;
  } else {
    ts.legDuration = null;
    ts.legTimer = null;
    ts.legLastTickSec = null;
  }
}

/** Advance a matching leg shot (supports both single-step and two-step book legs). */
function advanceLegShot(game, shotTag, addScore, emitLabel) {
  const ts = game.tableState;
  if (ts.currentLegShot !== shotTag) return null;
  const stop = getCurrentLegDef(ts);
  if (stop.steps && ts.legStep < stop.steps.length - 1) {
    ts.legStep++;
    ts.currentLegShot = stop.steps[ts.legStep];
    if (stop.comboSec && game.mode === 'classic') {
      ts.legComboTimer = stop.comboSec;
      if (ts.legTimer !== null) {
        ts.legTimer = Math.max(ts.legTimer, stop.comboSec);
      }
      ts.legLastTickSec = Math.ceil(stop.comboSec) + 1;
    } else {
      ts.legComboTimer = null;
    }
    const stepLabelKey = stop.id === 'calcutta' ? 'label.kiouniMounted' : 'label.pacificCrossed';
    emitLabel(stepLabelKey, 0, MAP_CENTRE.x, MAP_CENTRE.y - 64, true);
    game.frameEvents.push({ kind: 'chime', step: 2 });
    return 'step';
  }
  completeCurrentLeg(game, addScore, emitLabel);
  return 'complete';
}

export function stepEightyTable(game, events) {
  const ts = game.tableState;
  const isRealPlay = game.phase === 'playing' && !game.tilted;
  const inFinale = !!(game.missions && game.missions.phase === 'finale');

  // 1. Initialize Classic-only leg timer cleanly (Calm ALWAYS stays null!)
  if (!ts.legTimerInit) {
    ts.legTimerInit = true;
    const leg = getCurrentLegDef(ts);
    if (game.mode === 'classic') {
      ts.legDuration = leg.classicLegSec;
      ts.legTimer = leg.classicLegSec;
      ts.legLastTickSec = Math.ceil(leg.classicLegSec) + 1;
    } else {
      ts.legDuration = null;
      ts.legTimer = null;
      ts.legLastTickSec = null;
    }
  }
  if (game.mode !== 'classic') {
    ts.legTimer = null;
    ts.legDuration = null;
    ts.legComboTimer = null;
    ts.legLastTickSec = null;
  }

  // 2. Classic-ONLY leg timer & Kiouni 8 s follow-up timer (PAUSED during Finale, ready, returning, tilted!)
  if (game.mode === 'classic' && isRealPlay && !inFinale) {
    // 2a. Kiouni follow-up rush window (8 s Classic; Calm has no limit)
    if (ts.legComboTimer !== null) {
      ts.legComboTimer = Math.max(0, ts.legComboTimer - STEP);
      const secCeil = Math.ceil(ts.legComboTimer);
      if (secCeil >= 1 && secCeil <= 5 && ts.legLastTickSec !== secCeil) {
        ts.legLastTickSec = secCeil;
        events.push({ kind: 'calendarTick', gentle: true, remaining: secCeil });
      }
      if (ts.legComboTimer === 0) {
        const stop = getCurrentLegDef(ts);
        ts.legStep = 0;
        ts.legComboTimer = null;
        ts.currentLegShot = getLegStepShot(stop, 0);
        ts.legLastTickSec = ts.legTimer !== null ? Math.ceil(ts.legTimer) + 1 : null;
      }
    }

    // 2b. Main leg countdown timer (expiry costs days but NEVER ends the journey!)
    if (ts.legTimer !== null) {
      ts.legTimer = Math.max(0, ts.legTimer - STEP);
      if (ts.legComboTimer === null) {
        const secCeil = Math.ceil(ts.legTimer);
        if (secCeil >= 1 && secCeil <= 5 && ts.legLastTickSec !== secCeil) {
          ts.legLastTickSec = secCeil;
          events.push({ kind: 'calendarTick', gentle: true, remaining: secCeil });
        }
      }
      if (ts.legTimer === 0) {
        ts.daysUsed += LEG_TIMEOUT_DAYS_LOST;
        ts.daysLost += LEG_TIMEOUT_DAYS_LOST;
        const leg = getCurrentLegDef(ts);
        ts.legDuration = leg.classicLegSec;
        ts.legTimer = leg.classicLegSec;
        ts.legLastTickSec = Math.ceil(leg.classicLegSec) + 1;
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
  }

  if (isRealPlay && ts.stampCelebration > 0) {
    ts.stampCelebration = Math.max(0, ts.stampCelebration - STEP);
  }

  // Keep daysUsed & completed route stamps visible until London celebration finishes
  if (isRealPlay && ts.londonCelebration > 0) {
    ts.londonCelebration = Math.max(0, ts.londonCelebration - STEP);
    if (ts.londonCelebration === 0 && ts.pendingJourneyReset) {
      flushPendingJourneyReset(ts);
    }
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

  // 4. Detective Fix wanders between 3 positions in real play time ONLY (never reappearing on top of a ball!)
  if (isRealPlay) {
    ts.fixTimer -= STEP;
    if (ts.fixTimer <= 0) {
      moveFixSafely(game);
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
      ts.multiballJackpot = 1150;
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
    addScore(52);
  } else if (ev.kind === 'sling') {
    addScore(35);
  } else if (ev.kind === 'lanesComplete') {
    // Express Ticket! Completing the 3 top lanes grants +4 s in Classic and a score bonus in Calm (no free rank step).
    addScore(460);
    if (game.mode === 'classic') {
      if (ts.legTimer !== null && ts.legDuration !== null) {
        ts.legTimer = Math.min(ts.legDuration, ts.legTimer + FIX_DELAY_BONUS_SEC);
        ts.legLastTickSec = Math.ceil(ts.legTimer) + 1;
      }
      emitLabel('label.expressTicketClassic', 460, ev.x || XC, (ev.y || 200) + 34, true);
    } else {
      emitLabel('label.expressTicketCalm', 460, ev.x || XC, (ev.y || 200) + 34, true);
    }
    game.frameEvents.push({ kind: 'chime', step: 4 });
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.detourSaveLit = false;
    ts.detourSaveTimer = 0;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(175);
    emitLabel('label.detourSave', 175, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'target' && ev.bank === 'reformClub') {
    addScore(210);
    ts.reformLit[ev.id] = true;
    const allLit = REFORM_IDS.every((id) => ts.reformLit[id]);
    if (allLit) {
      addScore(630);
      ts.reformResetTimer = 0.85;
      emitLabel('label.reformBonus', 630, 126, 486, true);
      game.frameEvents.push({ kind: 'chime', step: 3 });
    } else {
      game.frameEvents.push({ kind: 'chime', step: 1 });
    }
  } else if (ev.kind === 'target' && ev.bank === 'detectiveFix') {
    ts.fixDelays++;
    addScore(520);
    if (game.mode === 'classic' && ts.legTimer !== null && ts.legDuration !== null) {
      ts.legTimer = Math.min(ts.legDuration, ts.legTimer + FIX_DELAY_BONUS_SEC);
      ts.legLastTickSec = Math.ceil(ts.legTimer) + 1;
    }
    moveFixSafely(game);
    emitLabel('label.fixDelayed', 520, ev.x || MAP_CENTRE.x, (ev.y || 400) - 26);
    game.frameEvents.push({ kind: 'calendarTick' });
  } else if (ev.kind === 'dropTarget' && ev.bank === 'detours') {
    addScore(230);
    const allDropped = DETOUR_IDS.every((id) => game.world.dropTargets[id]);
    if (allDropped) {
      ts.detoursCompleted++;
      ts.detourResetTimer = 0.9;
      if (game.mode === 'classic') {
        ts.detourSaveLit = true;
        ts.detourSaveTimer = 7.5;
        addScore(750);
        emitLabel('label.detoursClassic', 750, 360, 410, true);
      } else {
        addScore(920);
        emitLabel('label.detoursCalm', 920, 360, 410, true);
      }
      game.frameEvents.push({ kind: 'chime', step: 4 });
      // Yokohama leg requires the FULL detour bank!
      if (ts.currentLegShot === 'detours') {
        advanceLegShot(game, 'detours', addScore, emitLabel);
      }
    }
  } else if (ev.kind === 'ramp' && ev.id === 'railwayRamp') {
    game.frameEvents.push({ kind: 'railClack' });
    game.frameEvents.push({ kind: 'steamWhistle' });

    const legMatch = ts.currentLegShot === 'railwayRamp';
    if (ts.fullSteamMultiball) {
      const jp = ts.multiballJackpot;
      addScore(jp);
      ts.multiballJackpotsScored++;
      ts.multiballJackpot = Math.min(2550, ts.multiballJackpot + 195);
      emitLabel('label.fullSteamJackpot', jp, 178, 286, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(575);
      if (!legMatch) {
        emitLabel('label.railwayRamp', 575, 178, 286);
      }
    }
    if (legMatch) {
      advanceLegShot(game, 'railwayRamp', addScore, emitLabel);
    }
  } else if (ev.kind === 'orbit') {
    game.frameEvents.push({ kind: 'shipHorn' });
    if (ev.side === 'right') {
      // THE DATE LINE LANE: crossing the 180th meridian banks at most 1 day back per journey (if daysUsed > 0),
      // revealed on arrival in London (the book's ending twist). Never shows "day gained" at 0 days!
      ts.dateLineCrossings++;
      if (ts.daysUsed > 0 && !ts.dateLineBanked) {
        ts.dateLineBanked = true;
      }
      const legMatch = ts.currentLegShot === 'dateLine';
      addScore(575);
      if (!legMatch) {
        emitLabel('label.dateLineCrossed', 575, 344, 174);
      }
      if (legMatch) {
        advanceLegShot(game, 'dateLine', addScore, emitLabel);
      }
    } else {
      // LEFT ORBIT: Steamer Orbit (Mongolia, Rangoon, Carnatic, Henrietta sea routes)
      const legMatch = ts.currentLegShot === 'steamerOrbit';
      if (ts.fullSteamMultiball) {
        const jp = ts.multiballJackpot;
        addScore(jp);
        ts.multiballJackpotsScored++;
        ts.multiballJackpot = Math.min(2550, ts.multiballJackpot + 195);
        emitLabel('label.fullSteamJackpot', jp, 166, 174, true);
        game.frameEvents.push({ kind: 'jackpot' });
        game.awardExtraBallEligible();
      } else {
        addScore(485);
        if (!legMatch) {
          emitLabel('label.steamerOrbit', 485, 166, 174);
        }
      }
      if (legMatch) {
        advanceLegShot(game, 'steamerOrbit', addScore, emitLabel);
      }
    }
  } else if (ev.kind === 'scoop' && ev.id === 'kiouniScoop') {
    game.frameEvents.push({ kind: 'elephantTrumpet' });
    const legRes = ts.currentLegShot === 'kiouniScoop'
      ? advanceLegShot(game, 'kiouniScoop', addScore, emitLabel)
      : null;

    const isMissionStartVisit = !!(game.missions && game.missions.phase === 'readyStart');
    if (game.isTableMultiballBlocked() || isMissionStartVisit) {
      // No Kiouni locks or Full Steam Multiball during Finale OR on any mission-start visit (prevents lock farming!)
      addScore(370);
    } else if (ts.fullSteamMultiball) {
      addScore(415);
      if (!legRes) {
        emitLabel('label.fullSteam', 415, ev.x - 24, ev.y - 28);
      }
    } else {
      ts.locks = Math.min(3, ts.locks + 1);
      game.frameEvents.push({ kind: 'chime', step: ts.locks });
      if (ts.locks >= 3) {
        ts.multiball = true;
        ts.fullSteamMultiball = true;
        ts.multiballSaverLeft = 10.0;
        ts.multiballJackpot = Math.max(1320, ts.multiballJackpot);
        const needed = Math.max(0, 3 - (game.world.balls.length + game.pendingLaunches));
        game.queueMultiball(needed);
        addScore(1150);
        emitLabel('label.fullSteamMultiball', 1150, XC, 336, true);
        game.frameEvents.push({ kind: 'multiballStart' });
      } else {
        addScore(415);
        if (!legRes) {
          emitLabel('label.steamerLocked', 415, ev.x - 28, ev.y - 28);
        }
      }
    }
  }
}
