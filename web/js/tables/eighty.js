// Table 6: Around the World in 80 Days (nl: De reis om de wereld in 80 dagen)
// Theme: Warm Victorian travel atlas — Jules Verne's 1872/1873 novel (public domain).
// Strict book fidelity: train, steamer, elephant Kiouni, land-yacht sledge (1873 book only).
// Signature mechanic: The Journey Map — 8 city stamps in book order drawn as a ring around the brass
// calendar dial; each leg lights a different shot with its means of travel on the insert.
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
import { STEP, XC, ARCH, R, closestOnSeg } from '../physics.js';

export { CAMEO_DURATION };
export const TOTAL_JOURNEY_DAYS = 80;
export const LEG_TIMEOUT_DAYS_LOST = 2; // days lost in Classic when a leg countdown expires (never ends journey)
export const FIX_MOVE_PERIOD = 7.0; // seconds of real play between Detective Fix moves
export const FIX_DELAY_BONUS_SEC = 4.0; // delaying Detective Fix grants +4 s breathing room on the active Classic leg
export const KIOUNI_FOLLOWUP_SEC = 8.0; // Classic follow-up window from Kiouni Scoop to Railway Ramp
export const CONNECTION_WINDOW_SEC = 6.0; // Steamer Orbit -> Railway Ramp within 6 s -> Date Line ("Connection")
export const CONNECTION_DATELINE_SEC = 6.0; // Tight follow-up window from Railway Ramp to Date Line
export const CONNECTION_BONUS = 1400; // Big bonus for completing the 3-shot Connection orbit combo
export const LONDON_CELEBRATION_SEC = 2.6; // seconds daysUsed & all 8 ring stamps stay shown after arriving in London

// Top-side illustrated train story toy & "Inside the carriage" mini-board constants
export const TRAIN_VIADUCT_Y = 114;
export const TRAIN_HIT_Y = 106; // center of the drawn 120x39 side-view train sprite
export const TRAIN_X_MIN = 186;
export const TRAIN_X_MAX = 358;
export const TRAIN_HIT_HALF_W = 28; // aimed locomotive/center body hitbox on the drawn train (zero traps)
export const TRAIN_HIT_HALF_H = 14; // strictly on the drawn train sprite (y=92..120), well above top lanes
export const TRAIN_SPEED = 78; // u/s gentle scenic pace along the upper viaduct rails
export const TRAIN_HITS_REQUIRED = 3; // N=3 aimed train/railway hits light "Board the train" (scales +2 per re-entry)
export const TRAIN_REENTRY_COOL_S = 25; // brief departure cooldown after leaving the carriage before next train charges
export const CARRIAGE_DURATION_S = 35;
export const CARRIAGE_TASKS_REQUIRED = 3; // complete any 3 of 4 carriage tasks (Ticket, Luggage, Fix, Whist)
export const CARRIAGE_LUGGAGE_TASK_HITS = 2; // stowing 2 suitcases completes the Luggage task (all 3 = rack bonus)
export const CARRIAGE_FIX_MOVE_PERIOD = 4.5;
export const CARRIAGE_COMPLETE_BONUS = 4500;
export const CARRIAGE_LUGGAGE_IDS = Object.freeze(['LR1', 'LR2', 'LR3']);
export const CARRIAGE_FIX_IDS = Object.freeze(['CFX0', 'CFX1']);
export const CARRIAGE_FEED = Object.freeze({ x: 112, y: 186, vx: 175, vy: 95 });
export const CARRIAGE_EXIT_KICK = Object.freeze({ x: 96, y: 658, vx: 0, vy: 320 });
const RAIL_LEG_IDS = Object.freeze(['suez', 'calcutta', 'newYork']);

// 6 Victorian travel-poster stage backgrounds (lazy-loaded & SW-precached):
// 0: London, 1: Suez/Bombay, 2: India, 3: Hong Kong/Yokohama, 4: Pacific/San Francisco, 5: America/Atlantic
export const EIGHTY_STAGE_BGS = Object.freeze([
  'img/eighty/bg-eighty-1-london.webp',
  'img/eighty/bg-eighty-2-suez.webp',
  'img/eighty/bg-eighty-3-india.webp',
  'img/eighty/bg-eighty-4-hongkong.webp',
  'img/eighty/bg-eighty-5-pacific.webp',
  'img/eighty/bg-eighty-6-america.webp',
]);

// 4 story character oval portraits (transparent corners, lazy-loaded & SW-precached)
export const EIGHTY_CHAR_PORTRAITS = Object.freeze({
  fogg: 'img/eighty/char-fogg.webp',
  passepartout: 'img/eighty/char-passepartout.webp',
  fix: 'img/eighty/char-fix.webp',
  aouda: 'img/eighty/char-aouda.webp',
});

// 11 on-board transparent Victorian travel-poster / chromolithograph sprites
export const EIGHTY_SPRITES = Object.freeze({
  fogg: 'img/eighty/sprite-fogg.webp',
  passepartout: 'img/eighty/sprite-passepartout.webp',
  fix: 'img/eighty/sprite-fix.webp',
  aouda: 'img/eighty/sprite-aouda.webp',
  train: 'img/eighty/sprite-train.webp',
  steamer: 'img/eighty/sprite-steamer.webp',
  elephant: 'img/eighty/sprite-elephant.webp',
  sledge: 'img/eighty/sprite-sledge.webp',
  reformClub: 'img/eighty/sprite-reform-club.webp',
  conductor: 'img/eighty/sprite-eighty-conductor.webp',
  trainSide: 'img/eighty/sprite-eighty-train-side.webp',
});

// Book-faithful speaker & caption key for the start of each leg (stops 1..8)
const LEG_START_CAMEOS = Object.freeze({
  suez: Object.freeze({ char: 'fogg', textKey: 'cameo.eighty.leg.suez' }),
  bombay: Object.freeze({ char: 'passepartout', textKey: 'cameo.eighty.leg.bombay' }),
  calcutta: Object.freeze({ char: 'fogg', textKey: 'cameo.eighty.leg.calcutta' }),
  hongKong: Object.freeze({ char: 'aouda', textKey: 'cameo.eighty.leg.hongKong' }),
  yokohama: Object.freeze({ char: 'passepartout', textKey: 'cameo.eighty.leg.yokohama' }),
  sanFrancisco: Object.freeze({ char: 'aouda', textKey: 'cameo.eighty.leg.sanFrancisco' }),
  newYork: Object.freeze({ char: 'fogg', textKey: 'cameo.eighty.leg.newYork' }),
  londonReturn: Object.freeze({ char: 'fogg', textKey: 'cameo.eighty.leg.londonReturn' }),
});

/** Map the current journey progress to one of the 6 stage background indices (0..5). */
export function getEightyBackgroundStage(ts) {
  if (!ts || ts.londonCelebration > 0) return 0; // 1 London (departure & arrival)
  const stop = ts.currentStop || 1;
  if (stop <= 1) return 0; // 1 London -> Suez
  if (stop === 2) return 1; // 2 Suez / Bombay
  if (stop === 3) return 2; // 3 India (Bombay -> Calcutta / Kiouni)
  if (stop === 4 || stop === 5) return 3; // 4 Hong Kong / Yokohama
  if (stop === 6) return 4; // 5 Pacific / San Francisco
  return 5; // 6 America / Atlantic (New York & return voyage)
}

/** Queue a story character cameo (at most one active at a time; deduplicated & bounded). */
export function enqueueEightyCameo(ts, spec) {
  if (!ts || !ts.cameo) return;
  enqueueCameo(ts.cameo, { char: 'fogg', ...spec });
}

/** Advance the active cameo timer by `dt` seconds and pop the next queued cameo when finished. */
export function stepEightyCameo(ts, dt) {
  if (!ts || !ts.cameo) return;
  stepCameo(ts.cameo, dt);
}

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
    transport: 'train', // Mont Cenis railway & upper Express lane
    stampIcon: 'train',
    shot: 'railwayRamp',
    altShots: Object.freeze(['expressLane']),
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
    transport: 'steamer', // Steamer Rangoon / pilot-boat Tankadere (or upper Ticket bank)
    stampIcon: 'schooner',
    shot: 'steamerOrbit',
    altShots: Object.freeze(['tickets']),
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
    transport: 'sledge', // Wind-driven land-yacht sledge across Nebraska & Pacific Express
    stampIcon: 'sledge',
    shot: 'railwayRamp',
    altShots: Object.freeze(['expressLane', 'tickets']),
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
export const TICKET_IDS = Object.freeze(['TK1', 'TK2', 'TK3']);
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
  // Enters left-centre at [206, 404] (angled gently up-left so both lower flippers AND upper-right flipper align cleanly!),
  // climbs smoothly clear of bumpers and top lanes to [156, 214],
  // sweeps around the upper trestle arch [156, 162] -> [106, 168] -> [104, 236],
  // and returns cleanly down [104, 236] -> [104, 378] -> [102, 520] -> [98, 658] into the left inlane.
  const up = sampleCubic([206, 404], [166, 336], [156, 272], [156, 214], 10);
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
  slingKick: 605,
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
    // Quick race-against-time flippers: narrow gap, fast snappy solenoid (omegaUp=43)
    flippers: { pivotX: 155, pivotY: 864, len: 83.4, rest: 0.492, up: -0.44, omegaUp: 43, alphaUp: 8200, transfer: 0.54 },
    // Upper-right flipper (driven by right button) for shooting Railway Ramp & upper Express Lane!
    extraFlippers: [
      {
        id: 'upperRight',
        side: 'right',
        pivot: { x: 470, y: 546 },
        length: 60,
        rest: 0.70,
        up: -0.44,
        strength: 1.06,
      },
    ],
    // Straight brass-railway-track inlanes feeding inward cleanly; >= 31 u outlane channel
    inlane: { topY: 658, midY: 806, endX: 146, endY: 846, curved: false, outX: 63.45, guideT: 2.8, postR: 3.5, postE: 0.19 },
    // Short compact rounded railway-buffer slingshots kicking cleanly across the playfield
    sling: { a: [120, 682], b: [120, 738], c: [156, 766], upTilt: 0.50, rounded: true },
    // 3-stepped Victorian luggage-trunk & Reform-Club apron
    apron: { leftPts: [[22, 838], [62, 876], [108, 938], [182, 980]] },
    // Aimable Left Steamer Orbit, Upper Express Lane & Right Date-Line Lane guide walls + upper-flipper feed & lower deflectors
    walls: [
      // Left Steamer Orbit flared entrance inner wall
      { a: [92, 336], b: [82, 274], kind: 'guide', t: 5.0, e: 0.24, mu: 0.004 },
      // Upper Express Lane inner divider wall (between right bumper & Date-Line orbit)
      { a: [326, 254], b: [328, 304], kind: 'guide', t: 4.5, e: 0.24, mu: 0.004 },
      // Right Date-Line Lane entrance inner wall
      { a: [426, 224], b: [420, 304], kind: 'guide', t: 4.8, e: 0.24, mu: 0.004 },
      // Smooth right-wall feed rail ending outside the pivot (zero overhang above blade; never wedges!)
      { a: [484, 498], b: [474, 534], kind: 'guide', t: 3.5, e: 0.10, mu: 0.06 },
      // Outer-wall railway-buffer deflectors above outlanes
      { a: [22, 568], b: [43.0, 602], kind: 'guide', t: 4.0, e: 0.23 },
      { a: [43.0, 602], b: [22, 639], kind: 'guide', t: 4.0, e: 0.44 },
      { a: [486, 598], b: [465.0, 624], kind: 'guide', t: 4.0, e: 0.23 },
      { a: [465.0, 624], b: [486, 650], kind: 'guide', t: 4.0, e: 0.44 },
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
      [326, 254, 4.5, 0.30, 'express-top'],
      [328, 304, 4.5, 0.30, 'express-bot'],
      [418, 148, 5.0, 0.30, 'dateline-right-top'],
      [420, 304, 5.5, 0.34, 'dateline-right-mouth'],
    ],
    // 3 Paddle-Wheel / Steam-Vent Pop Bumpers (clear of top lanes, Railway Ramp, Express Lane & Ticket bank)
    bumpers: [
      { x: 224, y: 262, r: 17.5, kick: 715 },
      { x: 288, y: 260, r: 17.5, kick: 715 },
      { x: 256, y: 312, r: 16.5, kick: 695 },
    ],
    // Reform Club whist card-table targets (mid-left wall) + Detective Fix wandering target (3 spots >= 120 u apart & clear of ramp rails!)
    standTargets: [
      { id: 'RC1', bank: 'reformClub', a: [38, 428], b: [35, 462] },
      { id: 'RC2', bank: 'reformClub', a: [36, 468], b: [33, 502] },
      { id: 'RC3', bank: 'reformClub', a: [34, 508], b: [31, 542] },
      // Detective Fix's 3 wandering positions (only 1 active at a time via world.hiddenTargets; clear of ramp rails & upper shots!)
      { id: 'FX0', bank: 'detectiveFix', a: [148, 618], b: [158, 642] },
      { id: 'FX1', bank: 'detectiveFix', a: [410, 442], b: [426, 464] },
      { id: 'FX2', bank: 'detectiveFix', a: [298, 514], b: [314, 534] },
    ],
    // Passepartout's Detours (tucked along right wall so right orbit feeds cleanly onto upper-right flipper!) + Upper 3-target "Ticket" drop bank
    dropTargets: [
      { id: 'PD1', bank: 'detours', a: [475, 356], b: [476, 386] },
      { id: 'PD2', bank: 'detours', a: [476, 392], b: [477, 422] },
      { id: 'PD3', bank: 'detours', a: [477, 428], b: [478, 458] },
      { id: 'TK1', bank: 'tickets', a: [214, 342], b: [236, 350] },
      { id: 'TK2', bank: 'tickets', a: [241, 352], b: [263, 360] },
      { id: 'TK3', bank: 'tickets', a: [268, 362], b: [290, 370] },
    ],
    // Kiouni Scoop on the mid-lower right (offset clear of resting upper-right flipper rollout; angled kick feeds left flipper safely!)
    scoops: [
      {
        id: 'kiouniScoop',
        x: 400,
        y: 620,
        r: 20.5,
        holdTime: 0.70,
        ejectVx: -340,
        ejectVy: 125,
      },
    ],
    spinners: [],
    // Upper "Express" lane rollover sensor (between Express divider & Date-Line wall; upward shots only)
    rollovers: [
      { id: 'expressLane', x: 374, y: 274, r: 34, cooldown: 0.75 },
    ],
    // Long elevated Railway Ramp on a brass trestle bridge
    ramps: [
      {
        id: 'railwayRamp',
        pts: makeRailwayRampPts(),
        halfWidth: 30,
        apex: 0.28,
        minSpeed: 210,
        returnSpeed: 540,
        exitVx: 0,
        exitVy: 320,
      },
    ],
  },
  mapCentre: MAP_CENTRE,
  stampPositions: STAMP_POSITIONS,
};

// --- "INSIDE THE CARRIAGE" MINI-BOARD SPEC & RULES (reuses exact main lower flippers, zero outlanes) ---
export const CARRIAGE_SPEC = Object.freeze({
  arch: Object.freeze({ cx: XC, cy: 320, r: 232 }),
  funnel: Object.freeze({ startY: 756, endX: 146, endY: 846, guideT: 3.2 }),
  apron: Object.freeze({ leftPts: Object.freeze([[22, 756], [118, 896], [182, 980]]) }),
  walls: Object.freeze([
    // Sleek mahogany seat-back divider separating the left Conductor's Ticket Punch aisle
    Object.freeze({ a: Object.freeze([144, 374]), b: Object.freeze([138, 472]), kind: 'guide', t: 5.0, e: 0.34, mu: 0.01 }),
  ]),
  posts: Object.freeze([
    Object.freeze([144, 374, 7.0, 0.38, 'carriage-aisle-top']),
    Object.freeze([138, 472, 7.0, 0.38, 'carriage-aisle-bot']),
  ]),
  // 2 brass carriage-lantern pop bumpers framing the upper arch above Fogg's Whist Table
  bumpers: Object.freeze([
    Object.freeze({ x: 154, y: 232, r: 16.5, kick: 680 }),
    Object.freeze({ x: 354, y: 232, r: 16.5, kick: 680 }),
  ]),
  // Conductor's Ticket Punch spinner in the wide left carriage aisle
  spinners: Object.freeze([
    Object.freeze({ id: 'ticketPunch', x0: 36, x1: 132, y: 424 }),
  ]),
  // 3 Luggage-Rack drop targets flush along the right carriage wall (zero gap behind!)
  dropTargets: Object.freeze([
    Object.freeze({ id: 'LR1', bank: 'luggage', a: Object.freeze([466, 358]), b: Object.freeze([469, 396]) }),
    Object.freeze({ id: 'LR2', bank: 'luggage', a: Object.freeze([469, 404]), b: Object.freeze([472, 442]) }),
    Object.freeze({ id: 'LR3', bank: 'luggage', a: Object.freeze([472, 450]), b: Object.freeze([475, 488]) }),
  ]),
  // Detective Fix popping up behind a carriage seat (2 alternating spots, steep 34 deg angle -> zero traps!)
  standTargets: Object.freeze([
    Object.freeze({ id: 'CFX0', bank: 'carriageFix', a: Object.freeze([164, 540]), b: Object.freeze([194, 560]) }),
    Object.freeze({ id: 'CFX1', bank: 'carriageFix', a: Object.freeze([344, 540]), b: Object.freeze([314, 560]) }),
  ]),
  // Fogg's Whist Table in the central carriage sweet spot ("win the trick")
  scoops: Object.freeze([
    Object.freeze({ id: 'whistTable', x: XC, y: 286, r: 28, holdTime: 0.48, ejectVx: 115, ejectVy: 340 }),
  ]),
});

let cachedCarriageGeo = null;
let cachedCarriageFlippers = null;
export function buildEightyCarriageGeo(mainFlippers = EIGHTY_TABLE.spec.flippers) {
  if (cachedCarriageGeo && cachedCarriageFlippers === mainFlippers) {
    return cachedCarriageGeo;
  }
  cachedCarriageFlippers = mainFlippers;
  cachedCarriageGeo = buildMiniBoardGeo(CARRIAGE_SPEC, mainFlippers);
  return cachedCarriageGeo;
}

function syncCarriageFixTargets(game, st) {
  if (!game.world.hiddenTargets) game.world.hiddenTargets = Object.create(null);
  for (let i = 0; i < CARRIAGE_FIX_IDS.length; i++) {
    game.world.hiddenTargets[CARRIAGE_FIX_IDS[i]] = i !== st.fixPos;
  }
}

function isCarriageFixSpotClear(game, fixIdx) {
  const id = CARRIAGE_FIX_IDS[fixIdx];
  const tg = game.world.geo.standTargets.find((t) => t.id === id);
  if (!tg) return true;
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    const br = b.r || R;
    const cl = closestOnSeg(b.x, b.y, tg.a[0], tg.a[1], tg.b[0], tg.b[1]);
    if (Math.hypot(b.x - cl.x, b.y - cl.y) < br + 24) return false;
  }
  return true;
}

function moveCarriageFixSafely(game, st) {
  const cand = (st.fixPos + 1) % CARRIAGE_FIX_IDS.length;
  if (isCarriageFixSpotClear(game, cand)) {
    st.fixPos = cand;
    st.fixTimer = CARRIAGE_FIX_MOVE_PERIOD;
    syncCarriageFixTargets(game, st);
    return true;
  }
  st.fixTimer = 0.25;
  syncCarriageFixTargets(game, st);
  return false;
}

function countCarriageTasksDone(st) {
  if (!st) return 0;
  return (
    (st.ticketDone ? 1 : 0) +
    (st.luggageDone ? 1 : 0) +
    (st.fixDone ? 1 : 0) +
    (st.whistDone ? 1 : 0)
  );
}

function checkCarriageCompletion(game, mb, addScore, emitLabel) {
  const st = mb.state;
  if (st.completed || countCarriageTasksDone(st) < CARRIAGE_TASKS_REQUIRED) return false;
  st.completed = true;
  addScore(CARRIAGE_COMPLETE_BONUS);
  emitLabel('label.carriageComplete', CARRIAGE_COMPLETE_BONUS, XC, 320, true);
  game.frameEvents.push({ kind: 'jackpot' });
  game.exitMiniBoard('complete');
  return true;
}

EIGHTY_TABLE.miniBoards = Object.freeze({
  carriage: Object.freeze({
    id: 'carriage',
    spec: CARRIAGE_SPEC,
    bg: 'img/eighty/mini-eighty-carriage.webp',
    durationS: CARRIAGE_DURATION_S,
    titleKey: 'mini.eighty.carriage.title',
    goalKey: 'mini.eighty.carriage.goal',
    holdDuration: 0.65,
    exitHoldDuration: 0.60,
    returnBallSaveS: 2.5,
    feed: CARRIAGE_FEED,
    exitKick: CARRIAGE_EXIT_KICK,
    buildGeo: (mainFlippers) => buildEightyCarriageGeo(mainFlippers || EIGHTY_TABLE.spec.flippers),
    createState: () => ({
      ticketDone: false,
      ticketSpins: 0,
      spinnerAngle: 0,
      spinnerVel: 0,
      luggageDone: false,
      luggageHits: 0,
      luggageCompleted: 0,
      luggageResetTimer: 0,
      fixPos: 0,
      fixTimer: CARRIAGE_FIX_MOVE_PERIOD,
      fixDone: false,
      fixHits: 0,
      whistDone: false,
      whistTricks: 0,
      whistEjectSign: 1,
      completed: false,
    }),
    init: (game, mb) => {
      syncCarriageFixTargets(game, mb.state);
    },
    formatGoal: (mb, lang, translateFn) => {
      const doneCount = Math.min(CARRIAGE_TASKS_REQUIRED, countCarriageTasksDone(mb.state));
      return `${translateFn(lang, 'mini.eighty.carriage.goal')} (${doneCount}/${CARRIAGE_TASKS_REQUIRED})`;
    },
    onEnter: (game) => {
      const ts = game.tableState;
      ts.carriageEntries = (ts.carriageEntries || 0) + 1;
      game.frameEvents.push({ kind: 'steamWhistle' });
      enqueueEightyCameo(ts, { char: 'fogg', textKey: 'cameo.eighty.carriageEnter' });
    },
    step: (game, mb, events) => {
      const st = mb.state;
      // 1. Decay Ticket Punch spinner angular velocity for visual spin & soft tick sound
      if (st.spinnerVel > 0.2) {
        const prevTurn = Math.floor(st.spinnerAngle / Math.PI);
        st.spinnerAngle += st.spinnerVel * STEP;
        const nextTurn = Math.floor(st.spinnerAngle / Math.PI);
        if (nextTurn > prevTurn) {
          events.push({ kind: 'spinnerTick' });
        }
        st.spinnerVel = Math.max(0, st.spinnerVel - 22 * STEP);
      }
      // 2. Detective Fix pops up behind alternating seats (ball-safe move)
      st.fixTimer -= STEP;
      if (st.fixTimer <= 0) {
        moveCarriageFixSafely(game, st);
      }
      syncCarriageFixTargets(game, st);
      // 3. Reset luggage drop targets gently after full bank clear
      if (st.luggageResetTimer > 0) {
        st.luggageResetTimer = Math.max(0, st.luggageResetTimer - STEP);
        if (st.luggageResetTimer === 0) {
          for (const id of CARRIAGE_LUGGAGE_IDS) game.world.dropTargets[id] = false;
        }
      }
      // 4. Eject ball from Fogg's Whist Table saucer cleanly downward-left/right
      for (let i = 0; i < game.world.balls.length; i++) {
        const b = game.world.balls[i];
        if (b.scoopId === 'whistTable') {
          const sc = game.world.geo.scoops.find((s) => s.id === 'whistTable');
          if (!sc) continue;
          b.scoopTimer -= STEP;
          if (b.scoopTimer <= 0) {
            const sign = st.whistEjectSign || 1;
            st.whistEjectSign = -sign;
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
        addScore(140);
      } else if (ev.kind === 'spinner' && ev.id === 'ticketPunch') {
        st.ticketSpins++;
        st.spinnerVel = Math.max(st.spinnerVel, Math.min(48, 16 + (ev.speed || 400) * 0.025));
        if (!st.ticketDone) {
          st.ticketDone = true;
          addScore(750);
          emitLabel('label.carriageTicket', 750, 96, 396, true);
          game.frameEvents.push({ kind: 'chime', step: 3 });
          checkCarriageCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(280);
          game.frameEvents.push({ kind: 'chime', step: 1 });
        }
      } else if (ev.kind === 'dropTarget' && ev.bank === 'luggage') {
        addScore(300);
        st.luggageHits++;
        const allDropped = CARRIAGE_LUGGAGE_IDS.every((id) => game.world.dropTargets[id]);
        if (allDropped) {
          st.luggageCompleted++;
          st.luggageResetTimer = 0.85;
          addScore(1100);
          emitLabel('label.carriageLuggage', 1100, 380, 420, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          if (!st.luggageDone) {
            st.luggageDone = true;
            checkCarriageCompletion(game, mb, addScore, emitLabel);
          }
        } else if (!st.luggageDone && st.luggageHits >= CARRIAGE_LUGGAGE_TASK_HITS) {
          st.luggageDone = true;
          addScore(650);
          emitLabel('label.carriageLuggage', 650, 380, 420, true);
          game.frameEvents.push({ kind: 'chime', step: 3 });
          checkCarriageCompletion(game, mb, addScore, emitLabel);
        }
      } else if (ev.kind === 'target' && ev.bank === 'carriageFix') {
        st.fixHits++;
        moveCarriageFixSafely(game, st);
        if (!st.fixDone) {
          st.fixDone = true;
          addScore(800);
          emitLabel('label.carriageFix', 800, ev.x || XC, (ev.y || 540) - 24, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          checkCarriageCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(360);
          emitLabel('label.fixDelayed', 360, ev.x || XC, (ev.y || 540) - 24);
          game.frameEvents.push({ kind: 'calendarTick' });
        }
      } else if (ev.kind === 'scoop' && ev.id === 'whistTable') {
        st.whistTricks++;
        if (!st.whistDone) {
          st.whistDone = true;
          addScore(900);
          emitLabel('label.carriageWhist', 900, XC, 330, true);
          game.frameEvents.push({ kind: 'chime', step: 5 });
          checkCarriageCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(420);
          emitLabel('label.carriageWhist', 420, XC, 330);
          game.frameEvents.push({ kind: 'chime', step: 3 });
        }
      }
    },
    onExit: (game, mb, reason, addScore, emitLabel) => {
      const ts = game.tableState;
      ts.trainReentryCool = TRAIN_REENTRY_COOL_S;
      if (reason === 'complete') {
        ts.carriageCompletions = (ts.carriageCompletions || 0) + 1;
        // Book-true completion cameo from Fogg & companions (Aouda only once she has joined in India!)
        enqueueEightyCameo(ts, {
          char: 'fogg',
          chars: ts.aoudaJoined ? ['fogg', 'passepartout', 'aouda'] : ['fogg', 'passepartout'],
          textKey: 'cameo.eighty.carriageComplete',
        });
        // Tie into the Journey: save 2 days on the calendar dial & advance active railway/sledge legs faster!
        if (ts.daysUsed > 0) {
          ts.daysUsed = Math.max(0, ts.daysUsed - 2);
          game.frameEvents.push({ kind: 'calendarTick', gained: 2 });
        }
        const curLeg = getCurrentLegDef(ts);
        if (curLeg && RAIL_LEG_IDS.includes(curLeg.id)) {
          completeCurrentLeg(game, addScore, emitLabel);
        }
        // Also advance Rank 5 ("Across America") by 1 railway step if currently active
        if (game.missions && game.missions.phase === 'active' && game.missions.rankIndex === 4) {
          game.notifyMissionEvent({ kind: 'ramp', id: 'railwayRamp' });
        }
      } else if (reason === 'timer') {
        enqueueEightyCameo(ts, { char: 'passepartout', textKey: 'cameo.eighty.carriageTimer' });
      } else {
        enqueueEightyCameo(ts, { char: 'fix', textKey: 'cameo.eighty.carriageDrain' });
      }
    },
  }),
});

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
    // Signature: The Journey Map (8 ring stamps across 9 stops: 0 = London start stamped, 1..8 = legs to stamp)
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
    londonCelebration: 0, // keeps final daysUsed & all 8 ring stamps displayed until celebration ends
    pendingJourneyReset: false,

    // Reform Club whist card-table targets (Rank 1 + bonus)
    reformLit: { RC1: false, RC2: false, RC3: false },
    reformResetTimer: 0,

    // Passepartout's Detours drop targets (earned outlane save + detour bonus)
    detoursCompleted: 0,
    detourResetTimer: 0,
    detourSaveLit: false,
    detourSaveTimer: 0,

    // Upper-field 3-target "Ticket" drop bank & Upper "Express" lane
    ticketsCompleted: 0,
    ticketResetTimer: 0,
    expressHits: 0,

    // Orbit combo "Connection": Steamer Orbit -> Railway Ramp within 6 s -> Date Line within 6 s
    connectionStep: 0, // 0 = idle, 1 = steamer hit (6 s for ramp), 2 = ramp hit (6 s for date line)
    connectionTimer: 0,
    connectionsCompleted: 0,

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

    // Finale stamp-by-stamp celebration tracker (wired to game.js & eighty-draw.js)
    finaleStampsLit: 0,

    // Top-side illustrated train story toy -> "Board the train" -> "Inside the carriage" mini-board
    trainX: XC,
    trainDir: 1,
    trainHits: 0, // 0..TRAIN_HITS_REQUIRED (3)
    boardTrainLit: false,
    trainHitFlash: 0,
    trainHitCool: 0,
    trainReentryCool: 0,
    carriageEntries: 0,
    carriageCompletions: 0,

    // Story character cameo queue & Aouda book progression (joins on India/Kiouni leg)
    aoudaJoined: false,
    cameo: createCameoState({
      char: 'fogg',
      textKey: 'cameo.eighty.start',
      duration: CAMEO_DURATION,
    }),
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

  const legPts = 520;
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
      const arrivalBonus = game.mode === 'classic' ? 2400 + daysSpare * 40 : 2400;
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
        game.missions.hintTimer = 0;
        game.missions.hintActive = false;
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
      const consolationBonus = 600;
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
    // Story cameo: London arrival (Fogg + Passepartout + Aouda together!)
    enqueueEightyCameo(ts, {
      char: 'fogg',
      chars: ['fogg', 'passepartout', 'aouda'],
      textKey: wagerWon ? 'cameo.eighty.london' : 'cameo.eighty.londonLate',
    });
  } else {
    ts.currentStop = stopIdx + 1;
    // Reaching Calcutta marks Aouda joining the party from India onward
    if (stop.id === 'calcutta') {
      ts.aoudaJoined = true;
    }
    const nextStopInfo = getCurrentLegDef(ts);
    const legCameo = LEG_START_CAMEOS[nextStopInfo.id];
    if (legCameo) {
      enqueueEightyCameo(ts, legCameo);
    }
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

/** Advance a matching leg shot (supports single-step, two-step book legs, and alternate upper-field shots). */
function advanceLegShot(game, shotTag, addScore, emitLabel) {
  const ts = game.tableState;
  const stop = getCurrentLegDef(ts);
  const isPrimary = ts.currentLegShot === shotTag;
  const isAlt = !isPrimary && !!(stop && stop.altShots && stop.altShots.includes(shotTag));
  if (!isPrimary && !isAlt) return null;
  if (isPrimary && stop.steps && ts.legStep < stop.steps.length - 1) {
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
    if (stop.id === 'calcutta') {
      ts.aoudaJoined = true;
      enqueueEightyCameo(ts, { char: 'aouda', textKey: 'cameo.eighty.aouda' });
    }
    return 'step';
  }
  completeCurrentLeg(game, addScore, emitLabel);
  return 'complete';
}

export function stepEightyTable(game, events) {
  const ts = game.tableState;
  const isRealPlay = game.phase === 'playing' && !game.tilted;
  const inFinale = !!(game.missions && game.missions.phase === 'finale');

  // 0. Advance story character cameo queue (runs smoothly during ready/playing/returning)
  if (game.phase !== 'gameover') {
    stepEightyCameo(ts, STEP);
  }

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

  // Keep daysUsed & all 8 ring stamps visible until London celebration finishes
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

  // 6b. Upper-field Ticket drop targets reset after all 3 dropped
  if (isRealPlay && ts.ticketResetTimer > 0) {
    ts.ticketResetTimer = Math.max(0, ts.ticketResetTimer - STEP);
    if (ts.ticketResetTimer === 0) {
      for (const id of TICKET_IDS) game.world.dropTargets[id] = false;
    }
  }

  // 6c. Connection orbit combo timer (Steamer Orbit -> Railway Ramp within 6 s -> Date Line)
  if (isRealPlay && ts.connectionTimer > 0) {
    ts.connectionTimer = Math.max(0, ts.connectionTimer - STEP);
    if (ts.connectionTimer === 0) {
      ts.connectionStep = 0;
    }
  }

  // 6d. Top-side illustrated train running along the upper viaduct rails -> hit 3x to light "Board the train"!
  if (ts.trainHitFlash > 0) {
    ts.trainHitFlash = Math.max(0, ts.trainHitFlash - STEP * 2.5);
  }
  if (ts.trainHitCool > 0) {
    ts.trainHitCool = Math.max(0, ts.trainHitCool - STEP);
  }
  if (isRealPlay && ts.trainReentryCool > 0) {
    ts.trainReentryCool = Math.max(0, ts.trainReentryCool - STEP);
  }
  if (isRealPlay) {
    if (game.reducedMotion) {
      ts.trainX = XC;
    } else {
      ts.trainX += ts.trainDir * TRAIN_SPEED * STEP;
      if (ts.trainX >= TRAIN_X_MAX) {
        ts.trainX = TRAIN_X_MAX;
        ts.trainDir = -1;
      } else if (ts.trainX <= TRAIN_X_MIN) {
        ts.trainX = TRAIN_X_MIN;
        ts.trainDir = 1;
      }
    }
    if (ts.trainHitCool <= 0 && !game.miniBoard) {
      for (let i = 0; i < game.world.balls.length; i++) {
        const b = game.world.balls[i];
        // Aimed upward shot striking the passing locomotive body (never interrupts top-arch orbits or plunger launch!)
        if (!b || b.layer !== 0 || b.scoopId || b.ridingLaunch || !b.gate || b.orbit || b.vy >= -140) continue;
        if (Math.abs(b.x - ts.trainX) <= TRAIN_HIT_HALF_W && Math.abs(b.y - TRAIN_HIT_Y) <= TRAIN_HIT_HALF_H) {
          ts.trainHitCool = 0.85;
          const addScore = (pts) => game.addScore(pts);
          const emitLabel = (key, points, x, y, important = false) => {
            events.push({ kind: 'label', key, points, x, y, important });
          };
          handleTrainProgressOrBoard(
            game,
            'trainTop',
            { x: ts.trainX, y: TRAIN_VIADUCT_Y },
            b.id,
            addScore,
            emitLabel,
            events,
          );
          break;
        }
      }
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

/** Advance the top-side train meter (3 hits -> light "Board the train") or board via Railway Ramp! */
function handleTrainProgressOrBoard(game, source, holdPos, ballId, addScore, emitLabel, evList = null) {
  const ts = game.tableState;
  const pushEv = (e) => {
    if (evList) evList.push(e);
    else game.frameEvents.push(e);
  };
  ts.trainHitFlash = 1.0;

  if (ts.boardTrainLit) {
    // Only the Railway Ramp boards the train (clean trestle capture & identical left-inlane exit; never steals orbits!)
    if (source !== 'railwayRamp') return;
    const res = game.enterMiniBoard('carriage', {
      holdPos,
      ballId,
      exitKick: CARRIAGE_EXIT_KICK,
    });
    if (res === 'entering' || res === 'deferred') {
      ts.boardTrainLit = false;
      ts.trainHits = 0;
      if (res === 'entering') {
        emitLabel('label.boardingTrain', 0, holdPos.x, Math.max(150, holdPos.y + 24), true);
        pushEv({ kind: 'steamWhistle' });
      }
    }
    return;
  }

  if (ts.trainReentryCool > 0) return;

  // 1st carriage entry requires 3 hits; subsequent entries in the same game require +1 hit each (up to 5)
  const hitsNeeded = Math.min(5, TRAIN_HITS_REQUIRED + (ts.carriageEntries || 0));
  ts.trainHits = Math.min(hitsNeeded, (ts.trainHits || 0) + 1);
  if (source === 'trainTop') {
    addScore(150);
    pushEv({ kind: 'steamWhistle' });
  }
  if (ts.trainHits >= hitsNeeded) {
    ts.boardTrainLit = true;
    addScore(250);
    emitLabel('label.boardTrainLit', 250, XC, 158, true);
    pushEv({ kind: 'chime', step: 4 });
    pushEv({ kind: 'steamWhistle' });
  } else if (source === 'trainTop') {
    emitLabel('label.trainHit', 150, ts.trainX, TRAIN_VIADUCT_Y + 30);
    pushEv({ kind: 'chime', step: Math.min(4, ts.trainHits) });
  }
}

export function onEightyEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(35);
  } else if (ev.kind === 'sling') {
    addScore(25);
  } else if (ev.kind === 'lanesComplete') {
    // Express Ticket! Completing the 3 top lanes grants +4 s in Classic and a score bonus in Calm (no free rank step).
    addScore(300);
    if (game.mode === 'classic') {
      if (ts.legTimer !== null && ts.legDuration !== null) {
        ts.legTimer = Math.min(ts.legDuration, ts.legTimer + FIX_DELAY_BONUS_SEC);
        ts.legLastTickSec = Math.ceil(ts.legTimer) + 1;
      }
      emitLabel('label.expressTicketClassic', 300, ev.x || XC, (ev.y || 200) + 34, true);
    } else {
      emitLabel('label.expressTicketCalm', 300, ev.x || XC, (ev.y || 200) + 34, true);
    }
    game.frameEvents.push({ kind: 'chime', step: 4 });
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.detourSaveLit = false;
    ts.detourSaveTimer = 0;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(120);
    emitLabel('label.detourSave', 120, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'target' && ev.bank === 'reformClub') {
    addScore(140);
    ts.reformLit[ev.id] = true;
    const allLit = REFORM_IDS.every((id) => ts.reformLit[id]);
    if (allLit) {
      addScore(430);
      ts.reformResetTimer = 0.85;
      emitLabel('label.reformBonus', 430, 126, 486, true);
      game.frameEvents.push({ kind: 'chime', step: 3 });
    } else {
      game.frameEvents.push({ kind: 'chime', step: 1 });
    }
  } else if (ev.kind === 'target' && ev.bank === 'detectiveFix') {
    ts.fixDelays++;
    addScore(340);
    if (game.mode === 'classic' && ts.legTimer !== null && ts.legDuration !== null) {
      ts.legTimer = Math.min(ts.legDuration, ts.legTimer + FIX_DELAY_BONUS_SEC);
      ts.legLastTickSec = Math.ceil(ts.legTimer) + 1;
    }
    moveFixSafely(game);
    emitLabel('label.fixDelayed', 340, ev.x || MAP_CENTRE.x, (ev.y || 400) - 26);
    game.frameEvents.push({ kind: 'calendarTick' });
    enqueueEightyCameo(ts, { char: 'fix', textKey: 'cameo.eighty.fix' });
  } else if (ev.kind === 'dropTarget' && ev.bank === 'detours') {
    addScore(150);
    const allDropped = DETOUR_IDS.every((id) => game.world.dropTargets[id]);
    if (allDropped) {
      ts.detoursCompleted++;
      ts.detourResetTimer = 0.9;
      if (game.mode === 'classic') {
        ts.detourSaveLit = true;
        ts.detourSaveTimer = 6.5;
        addScore(480);
        emitLabel('label.detoursClassic', 480, 360, 410, true);
      } else {
        addScore(580);
        emitLabel('label.detoursCalm', 580, 360, 410, true);
      }
      game.frameEvents.push({ kind: 'chime', step: 4 });
      enqueueEightyCameo(ts, { char: 'passepartout', textKey: 'cameo.eighty.detour' });
      // Yokohama leg requires the FULL detour bank!
      if (ts.currentLegShot === 'detours') {
        advanceLegShot(game, 'detours', addScore, emitLabel);
      }
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'tickets') {
    addScore(130);
    const allTickets = TICKET_IDS.every((id) => game.world.dropTargets[id]);
    if (allTickets) {
      ts.ticketsCompleted++;
      ts.ticketResetTimer = 0.9;
      addScore(540);
      if (game.mode === 'classic' && ts.legTimer !== null && ts.legDuration !== null) {
        ts.legTimer = Math.min(ts.legDuration, ts.legTimer + FIX_DELAY_BONUS_SEC);
        ts.legLastTickSec = Math.ceil(ts.legTimer) + 1;
      }
      emitLabel('label.ticketBank', 540, 286, 362, true);
      game.frameEvents.push({ kind: 'chime', step: 4 });
      advanceLegShot(game, 'tickets', addScore, emitLabel);
    } else {
      game.frameEvents.push({ kind: 'chime', step: 1 });
    }
  } else if (ev.kind === 'rollover' && ev.id === 'expressLane') {
    const ball = ev.ballId ? game.world.balls.find((b) => b.id === ev.ballId) : null;
    if (ball && ball.vy > -35) {
      ev.rejected = true;
      return;
    }
    ts.expressHits++;
    addScore(380);
    game.frameEvents.push({ kind: 'steamWhistle' });
    const legRes = advanceLegShot(game, 'expressLane', addScore, emitLabel);
    if (!legRes) {
      emitLabel('label.expressLane', 380, ev.x || 389, (ev.y || 274) + 28, true);
    }
    // Express Lane charges the top-side train only when the locomotive is passing directly over the Express side
    if (!ts.boardTrainLit && ts.trainX >= XC + 46) {
      handleTrainProgressOrBoard(game, 'expressLane', { x: 374, y: 244 }, ev.ballId, addScore, emitLabel);
    }
  } else if (ev.kind === 'ramp' && ev.id === 'railwayRamp') {
    game.frameEvents.push({ kind: 'railClack' });
    game.frameEvents.push({ kind: 'steamWhistle' });

    // Connection combo Step 2: Railway Ramp within 6 s of Steamer Orbit -> arms Date Line finale shot!
    if (ts.connectionStep === 1 && ts.connectionTimer > 0) {
      ts.connectionStep = 2;
      ts.connectionTimer = CONNECTION_DATELINE_SEC;
      addScore(340);
      emitLabel('label.connectionArmed', 340, 240, 250, true);
      game.frameEvents.push({ kind: 'chime', step: 4 });
    }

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
      addScore(390);
      if (!legMatch) {
        emitLabel('label.railwayRamp', 390, 178, 286);
      }
    }
    if (legMatch) {
      advanceLegShot(game, 'railwayRamp', addScore, emitLabel);
    }
    // Railway Ramp always boards when "Board the train" is lit; otherwise charges only when train is on the trestle side
    if (ts.boardTrainLit || ts.trainX <= XC - 18) {
      handleTrainProgressOrBoard(game, 'railwayRamp', { x: 156, y: 204 }, ev.ballId, addScore, emitLabel);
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
      // Connection combo Step 3: Date Line after Steamer Orbit -> Railway Ramp!
      if (ts.connectionStep === 2 && ts.connectionTimer > 0) {
        ts.connectionStep = 0;
        ts.connectionTimer = 0;
        ts.connectionsCompleted++;
        addScore(CONNECTION_BONUS);
        emitLabel('label.connectionComplete', CONNECTION_BONUS, 344, 206, true);
        game.frameEvents.push({ kind: 'jackpot' });
      }
      const legMatch = ts.currentLegShot === 'dateLine';
      addScore(500);
      if (!legMatch) {
        emitLabel('label.dateLineCrossed', 500, 344, 174);
      }
      if (legMatch) {
        advanceLegShot(game, 'dateLine', addScore, emitLabel);
      }
    } else {
      // LEFT ORBIT: Steamer Orbit (Mongolia, Rangoon, Carnatic, Henrietta sea routes)
      // Connection combo Step 1: opens 6 s window to shoot Railway Ramp!
      if (ts.connectionStep === 0 || ts.connectionStep === 1) {
        ts.connectionStep = 1;
        ts.connectionTimer = CONNECTION_WINDOW_SEC;
      }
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
        addScore(320);
        if (!legMatch) {
          emitLabel('label.steamerOrbit', 320, 166, 174);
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
      addScore(250);
    } else if (ts.fullSteamMultiball) {
      addScore(280);
      if (!legRes) {
        emitLabel('label.fullSteam', 280, ev.x - 24, ev.y - 28);
      }
    } else {
      ts.locks = Math.min(3, ts.locks + 1);
      game.frameEvents.push({ kind: 'chime', step: ts.locks });
      if (ts.locks >= 3) {
        ts.multiball = true;
        ts.fullSteamMultiball = true;
        ts.multiballSaverLeft = 10.0;
        ts.multiballJackpot = Math.max(920, ts.multiballJackpot);
        const needed = Math.max(0, 3 - (game.world.balls.length + game.pendingLaunches));
        game.queueMultiball(needed);
        addScore(780);
        emitLabel('label.fullSteamMultiball', 780, XC, 336, true);
        game.frameEvents.push({ kind: 'multiballStart' });
      } else {
        addScore(280);
        if (!legRes) {
          emitLabel('label.steamerLocked', 280, ev.x - 28, ev.y - 28);
        }
      }
    }
  }
}
