// Table 2: Tide Garden (nl: Getijdentuin)
// Theme: Underwater kelp-and-coral garden, teal, sea-glass green and coral pink.
// Signature mechanic: The Current (top rollover lanes with flipper lane-change or every 2nd orbit
// flips a visible gentle horizontal flow field in the upper playfield) + Tide meter raised by
// orbits (at High Tide the wide Kelp Spiral ramp lights for the growing Tide Jackpot).
// Unique layout: Upper-left top-lane block, wide spiral/habitrail ramp ending in the left inlane,
// curved rubber walls, 2 big soft coral bumpers, and staggered target banks.

import { buildTableGeo, sampleCubic, sampleArc } from './common.js';
import { STEP } from '../physics.js';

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
    // Calm, longer, softer flippers with flatter rest angle (0.435), slower stroke, softer tip than Lantern, and balanced centre gap (46.3 u rest / 29.0 u horizGap)
    flippers: { pivotX: 146.5, pivotY: 866, len: 93.0, rest: 0.442, up: -0.32, omegaUp: 29, alphaUp: 4800, transfer: 0.594 },
    // Short deeply curved sea-glass inlanes, >= 31 u outlane channel (62.8 - 2.8 - 28 = 32.0 u; post 31.3 u), plump rounded slings
    inlane: { topY: 680, midY: 814, endX: 137.5, endY: 848, curved: true, outX: 64.2, guideT: 2.8, postR: 3.5, postE: 0.18 },
    sling: { a: [115, 702], b: [115, 756], c: [162.5, 784], upTilt: 0.92, rounded: true },
    apron: { leftPts: sampleCubic([22, 846], [56, 922], [116, 962], [182, 980], 10) },
    // Slim outer-wall sea-stone deflectors above outlanes (deflect falling wall balls toward inlane & rising saves cleanly into playfield)
    walls: [
      { a: [22, 574], b: [60.0, 620], kind: 'guide', t: 4, e: 0.30 },
      { a: [60.0, 620], b: [22, 654], kind: 'guide', t: 4, e: 0.48 },
      { a: [486, 574], b: [448.0, 620], kind: 'guide', t: 4, e: 0.30 },
      { a: [448.0, 620], b: [486, 654], kind: 'guide', t: 4, e: 0.48 },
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
    jackpotValue: 3000, // Tide Jackpot: grows with every Current flip!
    jackpotsScored: 0,
    coralLit: { C1: false, C2: false, C3: false },
    dropResetTimer: 0,
    outlaneCurrentLit: false, // earned outlane current pushback at the outlane mouth while lit
    outlaneCurrentTimer: 0,
  };
}

export function stepTideTable(game, events) {
  const ts = game.tableState;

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

function lightTideOutlaneCurrent(ts, duration = 2.8) {
  ts.outlaneCurrentLit = true;
  ts.outlaneCurrentTimer = Math.max(ts.outlaneCurrentTimer, duration);
}

function flipTideCurrent(game, ts, addScore, emitLabel, bonusPts) {
  ts.currentDir = -ts.currentDir;
  ts.currentFlips++;
  ts.jackpotValue = Math.min(7000, ts.jackpotValue + 450); // Current flips grow the Tide Jackpot!
  lightTideOutlaneCurrent(ts, 2.8);
  addScore(bonusPts);
  emitLabel(ts.currentDir > 0 ? 'label.currentRight' : 'label.currentLeft', bonusPts, 254, 240);
  game.frameEvents.push({ kind: 'chime', step: 2 });
  game.notifyMissionEvent({ kind: 'currentFlip', dir: ts.currentDir });
}

export function onTideEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(160);
  } else if (ev.kind === 'sling') {
    addScore(85);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    // Strictly one use per light!
    ts.outlaneCurrentTimer = 0;
    ts.outlaneCurrentLit = false;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(270);
    emitLabel('label.currentSave', 270, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'laneLit') {
    // Flip the current on 2 lit top lanes (with flipper lane-change); only the Current flip lights outlane current
    const litCount = (game.topLanes[0] ? 1 : 0) + (game.topLanes[1] ? 1 : 0) + (game.topLanes[2] ? 1 : 0);
    if (litCount >= 2) {
      game.topLanes = [false, false, false];
      flipTideCurrent(game, ts, addScore, emitLabel, 880);
    }
  } else if (ev.kind === 'lanesComplete') {
    flipTideCurrent(game, ts, addScore, emitLabel, 880);
  } else if (ev.kind === 'orbit') {
    addScore(750);
    ts.orbitsSinceFlip++;
    if (ts.orbitsSinceFlip >= 2) {
      ts.orbitsSinceFlip = 0;
      flipTideCurrent(game, ts, addScore, emitLabel, 740);
    }
    if (!ts.highTide) {
      ts.tideLevel = Math.min(3, ts.tideLevel + 1);
      if (ts.tideLevel >= 3) {
        ts.highTide = true;
        emitLabel('label.highTide', 1000, 254, 200);
        addScore(1000);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      } else {
        emitLabel('label.tideRising', 750, 254, 165);
        game.frameEvents.push({ kind: 'chime', step: ts.tideLevel });
      }
    } else {
      emitLabel('label.orbit', 750, 254, 165);
    }
  } else if (ev.kind === 'scoop' && ev.id === 'tidePool') {
    addScore(930);
    emitLabel('label.tidePool', 930, ev.x, ev.y - 26);
    game.frameEvents.push({ kind: 'chime', step: 2 });
    if (!ts.highTide && ts.tideLevel < 3) {
      ts.tideLevel++;
      if (ts.tideLevel >= 3) {
        ts.highTide = true;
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
      ts.jackpotValue = 3000 + ts.jackpotsScored * 520;
      emitLabel('label.tideJackpot', jackpot, 254, 300, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(1000);
      emitLabel('label.kelpRamp', 1000, 320, 330);
    }
  } else if (ev.kind === 'target' && ev.bank === 'coral') {
    addScore(295);
    ts.coralLit[ev.id] = true;
    if (ts.coralLit.C1 && ts.coralLit.C2 && ts.coralLit.C3) {
      addScore(1000);
      emitLabel('label.coralBonus', 1000, 120, 520);
      ts.coralLit.C1 = false;
      ts.coralLit.C2 = false;
      ts.coralLit.C3 = false;
      if (!ts.highTide && ts.tideLevel < 3) {
        ts.tideLevel++;
        if (ts.tideLevel >= 3) {
          ts.highTide = true;
          emitLabel('label.highTide', 0, 254, 210);
        }
      }
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'seaglass') {
    addScore(385);
    if (game.world.dropTargets.S1 && game.world.dropTargets.S2) {
      addScore(880);
      ts.dropResetTimer = 0.7;
      emitLabel('label.seaglassBonus', 880, 390, 430);
    }
  }
}
