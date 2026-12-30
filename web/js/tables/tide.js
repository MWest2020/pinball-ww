// Table 2: Tide Garden (nl: Getijdentuin)
// Theme: Underwater kelp-and-coral garden, teal, sea-glass green and coral pink.
// Signature mechanic: The Current (top rollover lanes with flipper lane-change or every 2nd orbit
// flips a visible gentle horizontal flow field in the upper playfield) + Tide meter raised by
// orbits (at High Tide the wide Kelp Spiral ramp lights for the growing Tide Jackpot).
// Unique layout: Upper-left top-lane block, wide spiral/habitrail ramp ending in the left inlane,
// curved rubber walls, 2 big soft coral bumpers, and staggered target banks.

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
import { STEP, XC } from '../physics.js';

export { CAMEO_DURATION };

// --- Round 11: story stages, characters, Okto's clam (top side) and Okto's Pearl Grotto (second board) ---

// 6 watercolour stage backgrounds: rank 1..5 -> stage 1..5, the Spring Tide Bloom finale -> stage 6
export const TIDE_STAGE_BGS = Object.freeze([
  'img/tide/bg-tide-1-shallows.webp',
  'img/tide/bg-tide-2-current.webp',
  'img/tide/bg-tide-3-kelp.webp',
  'img/tide/bg-tide-4-swell.webp',
  'img/tide/bg-tide-5-moonlit.webp',
  'img/tide/bg-tide-6-bloom.webp',
]);

// 3 story character oval portraits (transparent corners): Tamar the old sea turtle, Pim the young seahorse, Okto the octopus
export const TIDE_CHAR_PORTRAITS = Object.freeze({
  tamar: 'img/tide/char-tamar.webp',
  pim: 'img/tide/char-pim.webp',
  okto: 'img/tide/char-okto.webp',
});

// On-board keyed sprites: Tamar from above facing up, Okto's giant clam, Pim the seahorse and Okto the octopus
// (the last two landed in round 11's art pass; tide-draw.js falls back to their oval portraits while they load).
export const TIDE_SPRITES = Object.freeze({
  turtle: 'img/tide/sprite-tide-turtle.webp',
  clam: 'img/tide/sprite-tide-clam.webp',
  seahorse: 'img/tide/sprite-tide-seahorse.webp',
  octopus: 'img/tide/sprite-tide-octopus.webp',
});

// Okto's giant clam: a round target high in the open upper-right pocket (right of the Kelp Spiral, inside the right
// orbit), >= 70 u clear of the kelp-arch posts and clear of the right-orbit ball path. "Knock" on it to light the grotto.
// (Retune after the first multibot run: moved up out of the main upper-right flow, r 15 -> 13.)
export const OKTO_CLAM = Object.freeze({ id: 'oktoClam', bank: 'oktoClam', x: 404, y: 192, r: 13, e: 0.5 });
// Knocks: a direct clam hit knocks twice, a Current flip once ("the current knocks too").
// 4 knocks light the first visit, +2 per later visit up to 8 (fix pass after the independent check: the grotto took
// 15-33% of play time; the classics' second boards take 10-12%).
export const GROTTO_KNOCKS_REQUIRED = 4;
export const GROTTO_KNOCKS_STEP = 2;
export const GROTTO_KNOCKS_MAX = 8;
export const CLAM_HIT_KNOCKS = 2;
const LANE_POCKET = Object.freeze({ x: 326, y: 214.6 });
export const GROTTO_REENTRY_COOL_S = 60; // seconds of real main-board play after a visit before knocks count again
export const TIDE_CHATTER_COOL_S = 14; // occasional signature-moment lines: at most one per 14 s of real play

// "Okto's Pearl Grotto" mini-board rules
export const GROTTO_DURATION_S = 38;
export const GROTTO_TASKS_REQUIRED = 3; // any 3 of 4: Pearls, Anemones, Shoal, Pim's shell (later visits)
export const GROTTO_FIRST_TASKS_REQUIRED = 2; // the first visit asks for any 2 of 4
export const GROTTO_SAVE_S = 10; // Okto catches a draining ball during the first 10 s of a visit (re-fed from the top)
export const GROTTO_LATE_CATCHES = 1; // ... and later in the visit once more, for a ball lost just after a flipper press
export const GROTTO_SAVE_Y = 930; // below the flipper tips: a ball here cannot be flipped any more
export const GROTTO_ANEMONE_HITS = 3;
export const GROTTO_SHOAL_TASK_HITS = 2; // 2 fish drop targets guide the shoal (all 3 clears the bank for a bonus)
export const GROTTO_COMPLETE_BONUS = 3000;
export const GROTTO_SHOAL_IDS = Object.freeze(['SH1', 'SH2', 'SH3']);
export const GROTTO_SHELL_ID = 'pimShell';
export const GROTTO_FEED = Object.freeze({ x: 390, y: 178, vx: -165, vy: 95 });
// Deterministic return: down the left inlane exactly like the Kelp Spiral's own return (covered by the 2.5 s save)
export const GROTTO_EXIT_KICK = Object.freeze({ x: 92, y: 724, vx: 0, vy: 300 });
export const GROTTO_HOLD_POS = Object.freeze({ x: 156, y: 466 }); // the Tide Pool (the lit entry shot)

function makeKelpSpiralPts() {
  // Wide spiral / habitrail ramp staying cleanly BELOW the top lanes (y1 = 234; top rail >= 246)
  // and ending cleanly in the LEFT inlane:
  // Enters right-center at [308, 414] with a straight upward mouth (aligns cleanly from both flippers while leaving right orbit open),
  // curves across the upper-mid basin at y=276..282 (above bumpers, well below top lanes),
  // and glides down the left habitrail into the left inlane [92, 742].
  const up = sampleCubic([308, 414], [314, 356], [326, 294], [292, 278], 10);
  const loop = sampleCubic([292, 278], [218, 270], [126, 286], [96, 360], 14);
  const down = sampleCubic([96, 360], [86, 486], [90, 616], [92, 742], 12);
  return [...up, ...loop.slice(1), ...down.slice(1)];
}

export const TIDE_TABLE = {
  id: 'tide',
  nameKey: 'table.tide.name',
  taglineKey: 'table.tide.tagline',
  mechanicKey: 'table.tide.mechanic',
  coverImg: 'img/cover-tide.webp',
  fieldImg: 'img/field-tide-2.webp',
  fieldImgFallback: 'img/field-tide.webp',
  gravityMult: 0.94, // calmest, gentlest table
  bumperKick: 605, // softer, bigger rounded coral/anemone bumpers
  slingKick: 640,
  skillBands: Object.freeze([
    Object.freeze([0.15, 0.41]), // lane 2 (right)
    Object.freeze([0.42, 0.66]), // lane 1 (middle)
    Object.freeze([0.67, 0.80]), // lane 0 (left)
  ]),
  palette: {
    bgTop: '#0d2b30',
    bgMid: '#154249',
    bgBot: '#0f3036',
    vignette: 'rgba(7, 22, 26, 0.38)',
    wood: '#254a4d',
    woodEdge: '#66b5a6',
    wall: '#79c7b6',
    wallHighlight: '#b8ecdd',
    rail: '#6ec4b4',
    railGlow: '#f2a69c',
    bumperA: '#e8847c',
    bumperB: '#6ec4b4',
    bumperC: '#e6cf9e',
    accent: '#9ee0cc',
    accentSoft: 'rgba(110, 196, 180, 0.28)',
    warmGlow: '#f7b8b0',
    targetLit: '#f2a69c',
    targetOff: '#3b686a',
    slingFill: '#1a4f55',
    apron: '#10343a',
    flipper: '#f3ede0',
    flipperRubber: '#e8847c',
    waterLine: 'rgba(158, 224, 204, 0.16)',
  },
  spec: {
    // Upper-left shifted top-lane block (aligned to plunger detachment parabola)
    topLanes: {
      xs: [154, 202, 250, 308],
      y0s: [164, 176, 188, 200],
      y1: 234,
      sensorY: 214,
    },
    // Calm, longer, softer flippers with flatter/wider rest angle (0.49), slower stroke and softer tip than Lantern
    flippers: { pivotX: 144, pivotY: 866, len: 99.2, rest: 0.49, up: -0.38, omegaUp: 33, alphaUp: 5600, transfer: 0.555 },
    // Short deeply curved sea-glass inlanes, >= 31 u outlane channel (62.8 - 2.8 - 28 = 32.0 u; post 31.3 u), plump rounded slings
    inlane: { topY: 680, midY: 814, endX: 135, endY: 848, curved: true, outX: 62.8, guideT: 2.8, postR: 3.5, postE: 0.18 },
    sling: { a: [115, 702], b: [115, 756], c: [160, 784], upTilt: 0.92, rounded: true },
    apron: { leftPts: sampleCubic([22, 846], [56, 922], [116, 962], [182, 980], 10) },
    // Slim outer-wall sea-stone deflectors above outlanes (deflect falling wall balls toward inlane & rising saves cleanly into playfield)
    walls: [
      { a: [22, 574], b: [68.5, 620], kind: 'guide', t: 4, e: 0.30 },
      { a: [68.5, 620], b: [22, 654], kind: 'guide', t: 4, e: 0.48 },
      { a: [486, 574], b: [439.5, 620], kind: 'guide', t: 4, e: 0.30 },
      { a: [439.5, 620], b: [486, 654], kind: 'guide', t: 4, e: 0.48 },
    ],
    // Curved rubber walls and rounded shapes everywhere (flush wall transitions with no pockets)
    curves: [
      // Upper-left kelp arch tucked cleanly clear of left orbit AND upper-left lane-0 bottom post (>= 50 u clearance)
      { pts: sampleArc(214, 300, 26, Math.PI * 0.85, Math.PI * 1.24, 10), t: 6.5, e: 0.52 },
      // Upper-right kelp arch tucked cleanly clear of right orbit
      { pts: sampleArc(298, 260, 36, -Math.PI * 0.24, Math.PI * 0.20, 10), t: 6.5, e: 0.52 },
      // Recessed flush-joined curved coral cushion along upper-left wall (x <= 33, ends at y=424 so C1-C3 stay exposed)
      { pts: sampleCubic([22, 332], [33, 358], [33, 396], [22, 424], 10), t: 5.5, e: 0.52 },
      // Subtle recessed sea-stone cushion along right wall below S1-S2 drop targets (clear of right outlane)
      { pts: sampleCubic([486, 480], [469, 508], [469, 544], [486, 574], 10), t: 5.5, e: 0.50 },
    ],
    posts: [
      [191, 312, 7.5],
      [195, 282, 7.5],
      [324, 236, 7.5],
      [327, 282, 7.5],
    ],
    // 2 BIG soft coral/anemone bumpers cleanly below the Kelp Spiral arc while keeping left orbit open
    bumpers: [
      { x: 234, y: 336, r: 27, kick: 600 },
      { x: 236, y: 420, r: 27, kick: 590 },
    ],
    // Okto's giant clam (round knock target in the upper-right pocket; round 11 top-side feature)
    targetCircles: [OKTO_CLAM],
    // Coral stand-up targets lower-mid left (exposed below recessed left cushion, cleanly clear of rising outlane kickback)
    standTargets: [
      { id: 'C1', bank: 'coral', a: [40, 440], b: [35, 474] },
      { id: 'C2', bank: 'coral', a: [38, 482], b: [33, 516] },
      { id: 'C3', bank: 'coral', a: [36, 524], b: [31, 558] },
    ],
    // Sea-glass drop targets tucked higher along the right wall (leaves right orbit lane open)
    dropTargets: [
      { id: 'S1', bank: 'seaglass', a: [474, 384], b: [478, 422] },
      { id: 'S2', bank: 'seaglass', a: [474, 430], b: [478, 468] },
    ],
    // Off-centre Tide Pool scoop on the left basin (distinct from Atlas's centre Telescope; easy shot from right flipper)
    scoops: [
      {
        id: 'tidePool',
        x: 156,
        y: 466,
        r: 22,
        holdTime: 0.55,
        ejectVx: 96,
        ejectVy: 335,
      },
    ],
    spinners: [],
    ramps: [
      {
        id: 'kelpRamp',
        pts: makeKelpSpiralPts(),
        halfWidth: 29,
        apex: 0.27,
        minSpeed: 130,
        returnSpeed: 520,
        exitVx: 0,
        exitVy: 300,
      },
    ],
  },
  // Visible open upper current zone — stronger near the top lanes, gentler lower down
  currentZone: { yMin: 185, yMax: 520, strengthTop: 255, strengthBot: 110, strength: 185 },
};

// --- "OKTO'S PEARL GROTTO" MINI-BOARD SPEC & RULES (reuses Tide's exact lower flippers, zero outlanes) ---
// Layout: the pearl clam saucer at the top centre between two rock posts, two sleepy anemone bumpers on the
// right, a shoal of three fish drop targets flush along the left rock wall, and Pim's lost shell on an angled
// stand-up target left of centre (steep angle -> no horizontal balance point, zero traps).
export const GROTTO_SPEC = Object.freeze({
  arch: Object.freeze({ cx: XC, cy: 320, r: 232 }),
  funnel: Object.freeze({ startY: 756, endX: 135, endY: 848, guideT: 3.2 }),
  apron: Object.freeze({ leftPts: Object.freeze([[22, 756], [108, 902], [176, 980]]) }),
  posts: Object.freeze([
    Object.freeze([166, 206, 7.0, 0.42, 'grotto-rock-l']),
    Object.freeze([342, 206, 7.0, 0.42, 'grotto-rock-r']),
  ]),
  // Wake the anemones: two soft anemone bumpers on the right rock shelf
  bumpers: Object.freeze([
    Object.freeze({ x: 390, y: 404, r: 19.0, kick: 640 }),
    Object.freeze({ x: 390, y: 486, r: 19.0, kick: 640 }),
  ]),
  // Guide the shoal: 3 fish drop targets flush along the left rock wall (zero trap gap behind)
  dropTargets: Object.freeze([
    Object.freeze({ id: 'SH1', bank: 'grottoShoal', a: Object.freeze([42, 356]), b: Object.freeze([39, 396]) }),
    Object.freeze({ id: 'SH2', bank: 'grottoShoal', a: Object.freeze([39, 404]), b: Object.freeze([36, 444]) }),
    Object.freeze({ id: 'SH3', bank: 'grottoShoal', a: Object.freeze([36, 452]), b: Object.freeze([33, 492]) }),
  ]),
  // Find Pim's lost shell: one steep angled stand-up target left of centre
  standTargets: Object.freeze([
    Object.freeze({ id: GROTTO_SHELL_ID, bank: 'grottoShell', a: Object.freeze([212, 314]), b: Object.freeze([180, 340]) }),
  ]),
  // Collect the pearls: Okto's pearl clam saucer at the top centre
  scoops: Object.freeze([
    Object.freeze({ id: 'pearlClam', x: XC, y: 206, r: 26, holdTime: 0.5, ejectVx: 130, ejectVy: 340 }),
  ]),
});

let cachedGrottoGeo = null;
let cachedGrottoFlippers = null;
export function buildTideGrottoGeo(mainFlippers = TIDE_TABLE.spec.flippers) {
  if (cachedGrottoGeo && cachedGrottoFlippers === mainFlippers) return cachedGrottoGeo;
  cachedGrottoFlippers = mainFlippers;
  cachedGrottoGeo = buildMiniBoardGeo(GROTTO_SPEC, mainFlippers);
  return cachedGrottoGeo;
}

export function countGrottoTasksDone(st) {
  if (!st) return 0;
  return (st.pearlsDone ? 1 : 0) + (st.anemonesDone ? 1 : 0) + (st.shoalDone ? 1 : 0) + (st.shellDone ? 1 : 0);
}

function checkGrottoCompletion(game, mb, addScore, emitLabel) {
  const st = mb.state;
  if (st.completed || countGrottoTasksDone(st) < (st.tasksRequired || GROTTO_TASKS_REQUIRED)) return false;
  st.completed = true;
  addScore(GROTTO_COMPLETE_BONUS);
  emitLabel('label.grottoComplete', GROTTO_COMPLETE_BONUS, XC, 320, true);
  game.frameEvents.push({ kind: 'jackpot' });
  game.exitMiniBoard('complete');
  return true;
}

/**
 * Spot one step of the active Tide rank (the grotto's reward ties the second board into the story):
 * Shallow Reef: a lane; Shifting Current: a Current flip; Kelp Spiral: the ramp; Rising Swell: the missing
 * orbit side; High Tide Call: a coral target. Returns the spotted event kind or null.
 */
export function spotTideRankStep(game) {
  const ms = game.missions;
  if (!ms || ms.phase !== 'active') return null;
  let ev = null;
  if (ms.rankIndex === 0) ev = { kind: 'laneLit', index: 1, spotted: true };
  else if (ms.rankIndex === 1) ev = { kind: 'currentFlip', dir: game.tableState ? game.tableState.currentDir : 1, spotted: true };
  else if (ms.rankIndex === 2) ev = { kind: 'ramp', id: 'kelpRamp', spotted: true };
  else if (ms.rankIndex === 3) ev = { kind: 'orbit', side: (ms.hitKeys || []).includes('left') ? 'right' : 'left', spotted: true };
  else if (ms.rankIndex === 4) ev = { kind: 'target', id: 'C1', bank: 'coral', spotted: true };
  if (!ev) return null;
  game.notifyMissionEvent(ev);
  return ev.kind;
}

TIDE_TABLE.miniBoards = Object.freeze({
  grotto: Object.freeze({
    id: 'grotto',
    spec: GROTTO_SPEC,
    bg: 'img/tide/mini-tide-grotto.webp',
    durationS: GROTTO_DURATION_S,
    titleKey: 'mini.tide.grotto.title',
    goalKey: 'mini.tide.grotto.goal',
    holdDuration: 0.65,
    exitHoldDuration: 0.6,
    returnBallSaveS: 2.5,
    feed: GROTTO_FEED,
    exitKick: GROTTO_EXIT_KICK,
    buildGeo: (mainFlippers) => buildTideGrottoGeo(mainFlippers || TIDE_TABLE.spec.flippers),
    createState: (game) => ({
      tasksRequired:
        game && game.tableState && (game.tableState.grottoEntries || 0) > 0
          ? GROTTO_TASKS_REQUIRED
          : GROTTO_FIRST_TASKS_REQUIRED,
      saveLeft: GROTTO_SAVE_S,
      saves: 0,
      pearlsDone: false,
      pearlHolds: 0,
      pearlEjectSign: 1,
      pearlGlow: 0,
      anemonesDone: false,
      anemoneHits: 0,
      anemoneWake: 0,
      shoalDone: false,
      shoalHits: 0,
      shoalCleared: 0,
      shoalResetTimer: 0,
      shellDone: false,
      shellHits: 0,
      completed: false,
    }),
    formatGoal: (mb, lang, translateFn) => {
      const need = (mb.state && mb.state.tasksRequired) || GROTTO_TASKS_REQUIRED;
      const done = Math.min(need, countGrottoTasksDone(mb.state));
      const key = need === 2 ? 'mini.tide.grotto.goal2' : 'mini.tide.grotto.goal';
      return `${translateFn(lang, key)} (${done}/${need})`;
    },
    onEnter: (game) => {
      const ts = game.tableState;
      ts.grottoEntries = (ts.grottoEntries || 0) + 1;
      ts.grottoLit = false;
      ts.clamKnocks = 0;
      game.frameEvents.push({ kind: 'chime', step: 4 });
      storyOrChatter(ts, 'toldGrottoEnter', { char: 'okto', textKey: 'cameo.tide.grottoEnter' });
    },
    step: (game, mb, events, input) => {
      const st = mb.state;
      // Okto catches a draining ball early in the visit and sends it back in from the top
      if (st.saveLeft > 0 && game.phase === 'playing' && !game.tilted) {
        st.saveLeft = Math.max(0, st.saveLeft - STEP);
        const b0 = game.world.balls[0];
        if (b0 && b0.layer === 0 && !b0.scoopId && b0.y > GROTTO_SAVE_Y && b0.vy > 0) {
          b0.x = GROTTO_FEED.x;
          b0.y = GROTTO_FEED.y;
          b0.vx = GROTTO_FEED.vx;
          b0.vy = GROTTO_FEED.vy;
          b0.rampId = null;
          b0.gate = true;
          st.saves++;
          events.push({ kind: 'label', key: 'label.grottoSave', points: 0, x: XC, y: 700, important: false });
        }
      }
      stepLateCatch(game, mb, input, events, {
        catches: GROTTO_LATE_CATCHES,
        feed: GROTTO_FEED,
        labelKey: 'label.grottoSave',
      });
      if (st.pearlGlow > 0) st.pearlGlow = Math.max(0, st.pearlGlow - STEP);
      if (st.anemoneWake > 0) st.anemoneWake = Math.max(0, st.anemoneWake - STEP);
      if (st.shoalResetTimer > 0) {
        st.shoalResetTimer = Math.max(0, st.shoalResetTimer - STEP);
        if (st.shoalResetTimer === 0) {
          for (let i = 0; i < GROTTO_SHOAL_IDS.length; i++) game.world.dropTargets[GROTTO_SHOAL_IDS[i]] = false;
        }
      }
      // Eject the ball from the pearl clam saucer, alternating sides
      const sc = game.world.geo.scoops[0];
      for (let i = 0; i < game.world.balls.length; i++) {
        const b = game.world.balls[i];
        if (b.scoopId !== 'pearlClam' || !sc) continue;
        b.scoopTimer -= STEP;
        if (b.scoopTimer <= 0) {
          const sign = st.pearlEjectSign || 1;
          st.pearlEjectSign = -sign;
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
        addScore(300);
        st.anemoneHits++;
        st.anemoneWake = 1.2;
        if (!st.anemonesDone && st.anemoneHits >= GROTTO_ANEMONE_HITS) {
          st.anemonesDone = true;
          addScore(900);
          emitLabel('label.grottoAnemones', 900, 356, 444, true);
          game.frameEvents.push({ kind: 'chime', step: 3 });
          checkGrottoCompletion(game, mb, addScore, emitLabel);
        }
      } else if (ev.kind === 'dropTarget' && ev.bank === 'grottoShoal') {
        addScore(550);
        st.shoalHits++;
        let allDown = true;
        for (let i = 0; i < GROTTO_SHOAL_IDS.length; i++) {
          if (!game.world.dropTargets[GROTTO_SHOAL_IDS[i]]) allDown = false;
        }
        if (allDown) {
          st.shoalCleared++;
          st.shoalResetTimer = 0.85;
          addScore(1300);
          emitLabel('label.grottoShoal', 1300, 124, 424, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          if (!st.shoalDone) {
            st.shoalDone = true;
            checkGrottoCompletion(game, mb, addScore, emitLabel);
          }
        } else if (!st.shoalDone && st.shoalHits >= GROTTO_SHOAL_TASK_HITS) {
          st.shoalDone = true;
          addScore(900);
          emitLabel('label.grottoShoal', 900, 124, 424, true);
          game.frameEvents.push({ kind: 'chime', step: 3 });
          checkGrottoCompletion(game, mb, addScore, emitLabel);
        }
      } else if (ev.kind === 'target' && ev.id === GROTTO_SHELL_ID) {
        st.shellHits++;
        if (!st.shellDone) {
          st.shellDone = true;
          addScore(1000);
          emitLabel('label.grottoShell', 1000, 196, 290, true);
          game.frameEvents.push({ kind: 'chime', step: 4 });
          checkGrottoCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(600);
          emitLabel('label.grottoShell', 600, 196, 290);
        }
      } else if (ev.kind === 'scoop' && ev.id === 'pearlClam') {
        st.pearlHolds++;
        st.pearlGlow = 1.0;
        if (!st.pearlsDone) {
          st.pearlsDone = true;
          addScore(1200);
          emitLabel('label.grottoPearls', 1200, XC, 252, true);
          game.frameEvents.push({ kind: 'chime', step: 5 });
          checkGrottoCompletion(game, mb, addScore, emitLabel);
        } else {
          addScore(700);
          emitLabel('label.grottoPearls', 700, XC, 252);
          game.frameEvents.push({ kind: 'chime', step: 3 });
        }
      }
    },
    onExit: (game, mb, reason, addScore, emitLabel) => {
      const ts = game.tableState;
      ts.grottoCool = GROTTO_REENTRY_COOL_S;
      if (reason === 'complete') {
        ts.grottoCompletions = (ts.grottoCompletions || 0) + 1;
        ts.jackpotValue = Math.min(6200, ts.jackpotValue + 300);
        enqueueTideCameo(ts, { char: 'okto', chars: ['okto', 'pim', 'tamar'], textKey: 'cameo.tide.grottoComplete' });
        // Tie the grotto into the story: spot one step of the active rank (every rank stays completable directly)
        spotTideRankStep(game);
      } else if (reason === 'timer') {
        enqueueTideCameo(ts, { char: 'okto', textKey: 'cameo.tide.grottoTimer' });
      } else {
        enqueueTideCameo(ts, { char: 'pim', textKey: 'cameo.tide.grottoDrain' });
      }
    },
  }),
});

/** Map Tide Garden's mission progression to one of the 6 stage backgrounds (0..5). */
export function getTideBackgroundStage(missions) {
  if (!missions) return 0;
  if (missions.phase === 'finale') return 5;
  return Math.max(0, Math.min(4, missions.rankIndex | 0));
}

/** Queue a Tide Garden story cameo (one at a time, deduplicated & bounded by the shared queue). */
export function enqueueTideCameo(ts, spec) {
  if (!ts || !ts.cameo) return;
  enqueueCameo(ts.cameo, { char: 'tamar', ...spec });
}

/** Occasional signature-moment line: only when nothing else is showing, at most once per TIDE_CHATTER_COOL_S. */
function chatterTideCameo(ts, spec) {
  if (!ts || !ts.cameo || ts.chatterCool > 0) return false;
  if (ts.cameo.active || ts.cameo.queue.length > 0) return false;
  ts.chatterCool = TIDE_CHATTER_COOL_S;
  enqueueTideCameo(ts, spec);
  return true;
}

/** Knocks needed to light the grotto: 4 for the first visit, two more per later visit (max 8); a clam hit counts 2. */
export function getGrottoKnocksNeeded(ts) {
  return Math.min(GROTTO_KNOCKS_MAX, GROTTO_KNOCKS_REQUIRED + GROTTO_KNOCKS_STEP * ((ts && ts.grottoEntries) || 0));
}

/** A story line the first time (flag), afterwards only as a rate-limited occasional line. */
function storyOrChatter(ts, flag, spec) {
  if (!ts) return;
  if (!ts[flag]) {
    ts[flag] = true;
    enqueueTideCameo(ts, spec);
  } else {
    chatterTideCameo(ts, spec);
  }
}

/** Whether the "Enter the grotto" insert at the Tide Pool is lit. */
export function isTideGrottoLit(ts) {
  return !!(ts && ts.grottoLit);
}

export function buildTideGeo() {
  return buildTableGeo(TIDE_TABLE.spec);
}

export function createTideState() {
  return {
    currentDir: 1, // +1 flows right, -1 flows left
    currentFlips: 0,
    orbitsSinceFlip: 0,
    tideLevel: 0, // 0..3; 3 = High Tide (Kelp Spiral lights for Tide Jackpot!)
    highTide: false,
    highTideCollected: 0,
    jackpotValue: 2650, // Tide Jackpot: grows with every Current flip!
    jackpotsScored: 0,
    coralLit: { C1: false, C2: false, C3: false },
    dropResetTimer: 0,
    outlaneCurrentLit: false, // earned outlane current pushback at the outlane mouth while lit
    outlaneCurrentTimer: 0,

    // Round 11: story cameos (Tamar opens the story in the sunny shallows)
    cameo: createCameoState({ char: 'tamar', textKey: 'cameo.tide.start', duration: CAMEO_DURATION }),
    chatterCool: 0,
    seenRankIndex: 0,
    seenPhase: 'active',
    seenFinaleSummary: null,

    // Round 11: top-side "Knock on Okto's clam" -> "Enter the grotto" at the Tide Pool
    clamKnocks: 0, // 0..GROTTO_KNOCKS_REQUIRED
    clamHits: 0,
    clamFlash: 0,
    clamRestTimer: 0,
    pocketRestTimer: 0,
    toldHighTide: false,
    toldGrottoLit: false,
    toldGrottoEnter: false,
    grottoCool: 0, // re-entry cooldown after a visit (real main-board play)
    grottoLit: false,
    grottoEntries: 0,
    grottoCompletions: 0,
  };
}

/** Watch the mission state for story moments (rank start, finale start, finale end) without touching game.js. */
function stepTideStory(game, ts) {
  const ms = game.missions;
  if (!ms) return;
  if (ms.phase === 'finale' && ts.seenPhase !== 'finale') {
    enqueueTideCameo(ts, { char: 'tamar', textKey: 'cameo.tide.finaleStart' });
  } else if (ts.seenPhase === 'finale' && ms.phase !== 'finale') {
    const sum = ms.lastFinaleSummary;
    if (sum && sum !== ts.seenFinaleSummary && sum.jackpots > 0) {
      enqueueTideCameo(ts, { char: 'tamar', chars: ['tamar', 'pim', 'okto'], textKey: 'cameo.tide.finaleWon' });
    } else {
      enqueueTideCameo(ts, { char: 'tamar', textKey: 'cameo.tide.finaleCalm' });
    }
    ts.seenFinaleSummary = sum || null;
  } else if (ms.phase === 'active' && ms.rankIndex !== ts.seenRankIndex && ms.rankIndex > 0) {
    const rankCameos = TIDE_RANK_CAMEOS[ms.rankIndex];
    if (rankCameos) enqueueTideCameo(ts, rankCameos);
  }
  ts.seenPhase = ms.phase;
  ts.seenRankIndex = ms.rankIndex;
}

// Rank-start cameos (rank 2..5; rank 1 is the game-start line)
const TIDE_RANK_CAMEOS = Object.freeze({
  1: Object.freeze({ char: 'pim', textKey: 'cameo.tide.rank2' }),
  2: Object.freeze({ char: 'tamar', textKey: 'cameo.tide.rank3' }),
  3: Object.freeze({ char: 'pim', textKey: 'cameo.tide.rank4' }),
  4: Object.freeze({ char: 'tamar', textKey: 'cameo.tide.rank5' }),
});

/** Add knocks on Okto's clam (a clam hit counts 2, a Current flip 1); reaching the needed count lights "Enter the grotto". */
function addClamKnock(game, ts, addScore, emitLabel, fromClam) {
  if (game.miniBoard) return;
  if (ts.grottoLit) {
    if (fromClam) {
      addScore(500);
      emitLabel('label.grottoLit', 500, OKTO_CLAM.x - 40, OKTO_CLAM.y + 34);
    }
    return;
  }
  if (ts.grottoCool > 0) {
    if (fromClam) addScore(450);
    return;
  }
  const needed = getGrottoKnocksNeeded(ts);
  ts.clamKnocks = Math.min(needed, ts.clamKnocks + (fromClam ? CLAM_HIT_KNOCKS : 1));
  // A direct knock is worth more than the passive current: it also grows the Tide Jackpot
  if (fromClam) ts.jackpotValue = Math.min(6200, ts.jackpotValue + 100);
  if (ts.clamKnocks >= needed) {
    ts.grottoLit = true;
    addScore(300);
    emitLabel('label.grottoLit', 300, OKTO_CLAM.x - 40, OKTO_CLAM.y + 34, true);
    game.frameEvents.push({ kind: 'chime', step: 4 });
    storyOrChatter(ts, 'toldGrottoLit', { char: 'okto', textKey: 'cameo.tide.grottoLit' });
  } else if (fromClam) {
    addScore(650);
    emitLabel('label.clamKnock', 650, OKTO_CLAM.x - 40, OKTO_CLAM.y + 34);
    game.frameEvents.push({ kind: 'chime', step: ts.clamKnocks });
    chatterTideCameo(ts, { char: 'okto', textKey: 'cameo.tide.knock' });
  }
}

/** Enter Okto's Pearl Grotto from the lit Tide Pool (deferred by the generic mechanism during the finale). */
function tryEnterGrotto(game, ts, ev, emitLabel) {
  if (!ts.grottoLit || game.miniBoard || game.deferredMiniBoard) return null;
  const holdPos = Number.isFinite(ev.x) && Number.isFinite(ev.y) ? { x: ev.x, y: ev.y } : GROTTO_HOLD_POS;
  const res = game.enterMiniBoard('grotto', { holdPos, ballId: ev.ballId, exitKick: GROTTO_EXIT_KICK });
  if (res === 'entering') {
    emitLabel('label.enterGrotto', 0, holdPos.x + 40, Math.max(150, holdPos.y - 34), true);
  }
  return res;
}

export function stepTideTable(game, events) {
  const ts = game.tableState;
  const isRealPlay = game.phase === 'playing' && !game.tilted;

  // Round 11: story cameo queue, story-moment watcher, occasional-line cooldown & clam flash
  if (game.phase !== 'gameover') stepCameo(ts.cameo, STEP);
  stepTideStory(game, ts);
  if (isRealPlay && ts.chatterCool > 0) ts.chatterCool = Math.max(0, ts.chatterCool - STEP);
  if (isRealPlay && ts.grottoCool > 0) ts.grottoCool = Math.max(0, ts.grottoCool - STEP);
  if (ts.clamFlash > 0) ts.clamFlash = Math.max(0, ts.clamFlash - STEP);

  // Okto's clam is round and sits in the current: a ball dropped dead on its crown could balance there
  // (gravity against the current). After 0.12 s resting on top, roll it gently off the side it leans to.
  let clamRest = false;
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.layer !== 0 || b.scoopId || b.y >= OKTO_CLAM.y) continue;
    const dx = b.x - OKTO_CLAM.x;
    const dy = b.y - OKTO_CLAM.y;
    if (dx * dx + dy * dy > (OKTO_CLAM.r + (b.r || 14) + 2) ** 2) continue;
    if (b.vx * b.vx + b.vy * b.vy > 45 * 45) continue;
    clamRest = true;
    if (ts.clamRestTimer >= 0.12) {
      const side = dx > 0.5 ? 1 : dx < -0.5 ? -1 : ts.currentDir > 0 ? 1 : -1;
      b.vx += side * 110;
      ts.clamRestTimer = 0;
    }
  }
  ts.clamRestTimer = clamRest ? (ts.clamRestTimer || 0) + STEP : 0;

  // Pre-existing rest pocket (found by the round-11 grid drops): with the current flowing left, a slow ball can sit
  // on the kelp-arch end post (324, 236) leaning on the right top-lane guide (x 308). Roll it off to the right.
  let pocketRest = false;
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.layer !== 0 || b.scoopId) continue;
    const dx = b.x - LANE_POCKET.x;
    const dy = b.y - LANE_POCKET.y;
    if (dx * dx + dy * dy > 64 || b.vx * b.vx + b.vy * b.vy > 30 * 30) continue;
    pocketRest = true;
    if (ts.pocketRestTimer >= 0.15) {
      b.vx += 170;
      ts.pocketRestTimer = 0;
    }
  }
  ts.pocketRestTimer = pocketRest ? (ts.pocketRestTimer || 0) + STEP : 0;

  if (ts.outlaneCurrentTimer > 0) {
    ts.outlaneCurrentTimer = Math.max(0, ts.outlaneCurrentTimer - STEP);
    if (ts.outlaneCurrentTimer === 0) ts.outlaneCurrentLit = false;
  }

  // Sync earned outlane mouth current save to physics world (Classic mode)
  game.world.outlaneSaveY = 736;
  const mouthActive = !game.world.outlaneSaver && ts.outlaneCurrentLit;
  game.world.outlaneSaveLeft = mouthActive;
  game.world.outlaneSaveRight = mouthActive;

  // Update horizontal flow field in place (stronger near top lanes, zero per-step allocation)
  const cz = TIDE_TABLE.currentZone;
  if (!game.world.currentField) {
    game.world.currentField = {
      ax: ts.currentDir * cz.strength,
      axTop: ts.currentDir * cz.strengthTop,
      axBot: ts.currentDir * cz.strengthBot,
      ay: 0,
      yMin: cz.yMin,
      yMax: cz.yMax,
    };
  } else {
    game.world.currentField.ax = ts.currentDir * cz.strength;
    game.world.currentField.axTop = ts.currentDir * cz.strengthTop;
    game.world.currentField.axBot = ts.currentDir * cz.strengthBot;
  }

  if (ts.dropResetTimer > 0) {
    ts.dropResetTimer -= STEP;
    if (ts.dropResetTimer <= 0) {
      game.world.dropTargets.S1 = false;
      game.world.dropTargets.S2 = false;
      events.push({ kind: 'dropBankReset', bank: 'seaglass' });
    }
  }

  // Auto-eject any ball held in the Tide Pool scoop at an angle with re-capture cooldown (no loops)
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.scoopId === 'tidePool') {
      b.scoopTimer -= STEP;
      if (b.scoopTimer <= 0) {
        const sc = game.world.geo.scoops[0];
        const mag = Math.hypot(sc.ejectVx, sc.ejectVy) || 1;
        const ux = sc.ejectVx / mag;
        const uy = sc.ejectVy / mag;
        b.scoopId = null;
        b.scoopCool = game.world.time + 1.25;
        delete game.world.scoopBusy[sc.id];
        b.x = sc.x + ux * (sc.r + 6);
        b.y = sc.y + uy * (sc.r + 6);
        b.vx = sc.ejectVx + (game.rand() - 0.5) * 44;
        b.vy = sc.ejectVy + (game.rand() - 0.5) * 36;
        events.push({ kind: 'scoopEject', id: sc.id, x: sc.x, y: sc.y });
      }
    }
  }
}

function lightTideOutlaneCurrent(ts, duration = 3.2) {
  ts.outlaneCurrentLit = true;
  ts.outlaneCurrentTimer = Math.max(ts.outlaneCurrentTimer, duration);
}

function flipTideCurrent(game, ts, addScore, emitLabel, bonusPts) {
  ts.currentDir = -ts.currentDir;
  ts.currentFlips++;
  ts.jackpotValue = Math.min(6200, ts.jackpotValue + 400); // Current flips grow the Tide Jackpot!
  lightTideOutlaneCurrent(ts, 3.2);
  addScore(bonusPts);
  emitLabel(ts.currentDir > 0 ? 'label.currentRight' : 'label.currentLeft', bonusPts, 254, 240);
  game.frameEvents.push({ kind: 'chime', step: 2 });
  game.notifyMissionEvent({ kind: 'currentFlip', dir: ts.currentDir });
  // The current knocks on Okto's clam too (round 11 top side)
  addClamKnock(game, ts, addScore, emitLabel, false);
  if (!ts.grottoLit) chatterTideCameo(ts, { char: 'pim', textKey: 'cameo.tide.current' });
}

/** High Tide rising edge (the table's mode start): Tamar's cameo, except during the finale. */
function onHighTideRise(game, ts) {
  if (game.missions && game.missions.phase === 'finale') return;
  storyOrChatter(ts, 'toldHighTide', { char: 'tamar', textKey: 'cameo.tide.highTide' });
}

export function onTideEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(140);
  } else if (ev.kind === 'sling') {
    addScore(75);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    // Strictly one use per light!
    ts.outlaneCurrentTimer = 0;
    ts.outlaneCurrentLit = false;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(240);
    emitLabel('label.currentSave', 240, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'laneLit') {
    // Flip the current on 2 lit top lanes (with flipper lane-change); only the Current flip lights outlane current
    const litCount = (game.topLanes[0] ? 1 : 0) + (game.topLanes[1] ? 1 : 0) + (game.topLanes[2] ? 1 : 0);
    if (litCount >= 2) {
      game.topLanes = [false, false, false];
      flipTideCurrent(game, ts, addScore, emitLabel, 780);
    }
  } else if (ev.kind === 'lanesComplete') {
    flipTideCurrent(game, ts, addScore, emitLabel, 780);
  } else if (ev.kind === 'orbit') {
    addScore(660);
    ts.orbitsSinceFlip++;
    if (ts.orbitsSinceFlip >= 2) {
      ts.orbitsSinceFlip = 0;
      flipTideCurrent(game, ts, addScore, emitLabel, 650);
    }
    if (!ts.highTide) {
      ts.tideLevel = Math.min(3, ts.tideLevel + 1);
      if (ts.tideLevel >= 3) {
        ts.highTide = true;
        onHighTideRise(game, ts);
        emitLabel('label.highTide', 880, 254, 200);
        addScore(880);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      } else {
        emitLabel('label.tideRising', 660, 254, 165);
        game.frameEvents.push({ kind: 'chime', step: ts.tideLevel });
      }
    } else {
      emitLabel('label.orbit', 660, 254, 165);
    }
  } else if (ev.kind === 'target' && ev.id === OKTO_CLAM.id) {
    // Round 11 top side: knock on Okto's giant clam
    ts.clamHits++;
    ts.clamFlash = 0.5;
    addClamKnock(game, ts, addScore, emitLabel, true);
  } else if (ev.kind === 'scoop' && ev.id === 'tidePool') {
    tryEnterGrotto(game, ts, ev, emitLabel);
    addScore(820);
    emitLabel('label.tidePool', 820, ev.x, ev.y - 26);
    game.frameEvents.push({ kind: 'chime', step: 2 });
    if (!ts.highTide && ts.tideLevel < 3) {
      ts.tideLevel++;
      if (ts.tideLevel >= 3) {
        ts.highTide = true;
        onHighTideRise(game, ts);
        emitLabel('label.highTide', 0, 254, 210);
      }
    }
  } else if (ev.kind === 'ramp' && ev.id === 'kelpRamp') {
    if (ts.highTide) {
      const jackpot = ts.jackpotValue;
      addScore(jackpot);
      ts.highTideCollected++;
      ts.jackpotsScored++;
      ts.highTide = false;
      ts.tideLevel = 0;
      ts.jackpotValue = 2650 + ts.jackpotsScored * 460;
      emitLabel('label.tideJackpot', jackpot, 254, 300, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
      chatterTideCameo(ts, { char: 'tamar', textKey: 'cameo.tide.jackpot' });
    } else {
      addScore(880);
      emitLabel('label.kelpRamp', 880, 320, 330);
    }
  } else if (ev.kind === 'target' && ev.bank === 'coral') {
    addScore(260);
    ts.coralLit[ev.id] = true;
    if (ts.coralLit.C1 && ts.coralLit.C2 && ts.coralLit.C3) {
      addScore(880);
      emitLabel('label.coralBonus', 880, 120, 520);
      ts.coralLit.C1 = false;
      ts.coralLit.C2 = false;
      ts.coralLit.C3 = false;
      if (!ts.highTide && ts.tideLevel < 3) {
        ts.tideLevel++;
        if (ts.tideLevel >= 3) {
          ts.highTide = true;
          onHighTideRise(game, ts);
          emitLabel('label.highTide', 0, 254, 210);
        }
      }
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'seaglass') {
    addScore(340);
    if (game.world.dropTargets.S1 && game.world.dropTargets.S2) {
      addScore(780);
      ts.dropResetTimer = 0.7;
      emitLabel('label.seaglassBonus', 780, 390, 430);
    }
  }
}
