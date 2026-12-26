// Table 2: Tide Garden (nl: Getijdentuin)
// Theme: Underwater kelp-and-coral garden, teal, sea-glass green and coral pink.
// Signature mechanic: The Current (completing the 3 top rollover lanes with flipper lane-change
// flips a visible gentle horizontal flow field in the upper playfield) + Tide meter raised by
// orbits (at High Tide the Coral Ramp lights for a big bonus). Calmest table: softer bumpers.

import { buildTableGeo, sampleCubic, sampleArc } from './common.js';
import { STEP } from '../physics.js';

function makeKelpRampPts() {
  // Gentle RIGHT ramp: entrance at [330, 398] (clean shot from left flipper, leaves wide right orbit open & clear of top lanes),
  // rises gently up-right, turns smoothly on a constant-radius R=46 arc, and glides down the right kelp wireform into right inlane [418, 742].
  const up = sampleCubic([330, 398], [342, 312], [348, 242], [344, 180], 10);
  const arc = sampleArc(390, 180, 46, Math.PI, Math.PI * 2, 16);
  const down = sampleCubic([436, 180], [436, 390], [426, 575], [418, 742], 12);
  return [...up, ...arc.slice(1), ...down.slice(1)];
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
  slingKick: 680,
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
    // Shorter curved inlanes & softer, lower rounded slingshots (upward kick into open basin, not into opposite outlane)
    inlane: { topY: 696, midY: 816, endX: 137, endY: 850, curved: true, outX: 60, guideT: 3.2, postR: 3.5, postE: 0.24 },
    sling: { a: [120, 696], b: [120, 764], c: [160, 790], upTilt: 0.78, rounded: true },
    walls: [],
    // Curved rubber walls and rounded shapes everywhere (arcs instead of straight guides; flush wall transitions with no pockets)
    curves: [
      // Upper-left kelp arch separating wide left orbit from the open current basin
      { pts: sampleArc(212, 248, 34, Math.PI * 0.82, Math.PI * 1.24, 10), t: 6.5, e: 0.52 },
      // Upper-right kelp arch framing the open current basin & wide right orbit
      { pts: sampleArc(308, 260, 40, -Math.PI * 0.24, Math.PI * 0.20, 10), t: 6.5, e: 0.52 },
      // Recessed flush-joined curved coral cushion along upper-left wall (x <= 33, ends at y=424 so C1-C3 stay exposed)
      { pts: sampleCubic([22, 332], [33, 358], [33, 396], [22, 424], 10), t: 5.5, e: 0.52 },
      // Smooth flush-joined curved sea-stone cushion along right wall below ramp mouth
      { pts: sampleCubic([486, 404], [462, 434], [460, 478], [486, 514], 10), t: 6, e: 0.55 },
    ],
    posts: [
      [183, 266, 7.5],
      [187, 225, 7.5],
      [337, 233, 7.5],
      [340, 284, 7.5],
    ],
    // 2 BIG soft coral/anemone bumpers leaving the upper basin wide open for the Current
    // and keeping both orbit lanes, the Tide Pool scoop, and the right Kelp Ramp wide open (off SDTM centerline)!
    bumpers: [
      { x: 232, y: 316, r: 27, kick: 600 },
      { x: 236, y: 404, r: 27, kick: 590 },
    ],
    standTargets: [
      { id: 'C1', bank: 'coral', a: [40, 456], b: [35, 492] },
      { id: 'C2', bank: 'coral', a: [38, 500], b: [33, 536] },
      { id: 'C3', bank: 'coral', a: [36, 544], b: [31, 580] },
    ],
    dropTargets: [
      { id: 'S1', bank: 'seaglass', a: [468, 520], b: [474, 560] },
      { id: 'S2', bank: 'seaglass', a: [470, 568], b: [476, 608] },
    ],
    // Center-left Tide Pool scoop (gives right flipper a clean shot while leaving left orbit wide open!)
    scoops: [
      {
        id: 'tidePool',
        x: 236,
        y: 482,
        r: 20,
        holdTime: 0.65,
        ejectVx: -65,
        ejectVy: 370,
      },
    ],
    spinners: [],
    ramps: [
      {
        id: 'kelpRamp',
        pts: makeKelpRampPts(),
        halfWidth: 28,
        apex: 0.34,
        minSpeed: 215,
        returnSpeed: 500,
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
    tideLevel: 0, // 0..3; 3 = High Tide (ramp lit for bonus!)
    highTide: false,
    highTideCollected: 0,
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

  // Auto-eject any ball held in the Tide Pool scoop
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.scoopId === 'tidePool') {
      b.scoopTimer -= STEP;
      if (b.scoopTimer <= 0) {
        const sc = game.world.geo.scoops[0];
        b.scoopId = null;
        b.scoopCool = game.world.time + 1.0;
        delete game.world.scoopBusy[sc.id];
        b.x = sc.x - 10;
        b.y = sc.y + sc.r + 4;
        b.vx = sc.ejectVx;
        b.vy = sc.ejectVy;
        events.push({ kind: 'scoopEject', id: sc.id, x: sc.x, y: sc.y });
      }
    }
  }
}

function lightTideOutlaneCurrent(ts, duration = 12.0) {
  ts.outlaneCurrentLit = true;
  ts.outlaneCurrentTimer = Math.max(ts.outlaneCurrentTimer, duration);
}

function flipTideCurrent(game, ts, addScore, emitLabel, bonusPts) {
  ts.currentDir = -ts.currentDir;
  ts.currentFlips++;
  lightTideOutlaneCurrent(ts, 22.0);
  addScore(bonusPts);
  emitLabel(ts.currentDir > 0 ? 'label.currentRight' : 'label.currentLeft', bonusPts, 254, 240);
  game.frameEvents.push({ kind: 'chime', step: 2 });
}

export function onTideEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(80);
  } else if (ev.kind === 'sling') {
    addScore(45);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    // Current stays lit for remaining timer duration (or briefly reduced) while earned
    ts.outlaneCurrentTimer = Math.max(0, ts.outlaneCurrentTimer - 5.0);
    if (ts.outlaneCurrentTimer <= 0) {
      ts.outlaneCurrentLit = false;
      game.world.outlaneSaveLeft = false;
      game.world.outlaneSaveRight = false;
    }
    addScore(150);
    emitLabel('label.currentSave', 150, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'laneLit') {
    // Flip the current on 2 lit top lanes (with flipper lane-change); lighting any lane also charges outlane current
    lightTideOutlaneCurrent(ts, 10.0);
    const litCount = (game.topLanes[0] ? 1 : 0) + (game.topLanes[1] ? 1 : 0) + (game.topLanes[2] ? 1 : 0);
    if (litCount >= 2) {
      game.topLanes = [false, false, false];
      flipTideCurrent(game, ts, addScore, emitLabel, 600);
    }
  } else if (ev.kind === 'lanesComplete') {
    flipTideCurrent(game, ts, addScore, emitLabel, 600);
  } else if (ev.kind === 'orbit') {
    addScore(420);
    ts.orbitsSinceFlip++;
    if (ts.orbitsSinceFlip >= 2) {
      ts.orbitsSinceFlip = 0;
      flipTideCurrent(game, ts, addScore, emitLabel, 400);
    }
    if (!ts.highTide) {
      ts.tideLevel = Math.min(3, ts.tideLevel + 1);
      if (ts.tideLevel >= 3) {
        ts.highTide = true;
        emitLabel('label.highTide', 600, 254, 200);
        addScore(600);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      } else {
        emitLabel('label.tideRising', 420, 254, 165);
        game.frameEvents.push({ kind: 'chime', step: ts.tideLevel });
      }
    } else {
      emitLabel('label.orbit', 420, 254, 165);
    }
  } else if (ev.kind === 'scoop' && ev.id === 'tidePool') {
    addScore(550);
    lightTideOutlaneCurrent(ts, 12.0);
    emitLabel('label.tidePool', 550, ev.x, ev.y - 26);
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
      const bonus = 2000 + ts.highTideCollected * 500;
      addScore(bonus);
      ts.highTideCollected++;
      ts.highTide = false;
      ts.tideLevel = 0;
      emitLabel('label.highTideBonus', bonus, 254, 300);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(550);
      emitLabel('label.kelpRamp', 550, 320, 330);
    }
  } else if (ev.kind === 'target' && ev.bank === 'coral') {
    addScore(180);
    ts.coralLit[ev.id] = true;
    if (ts.coralLit.C1 && ts.coralLit.C2 && ts.coralLit.C3) {
      addScore(650);
      lightTideOutlaneCurrent(ts, 12.0);
      emitLabel('label.coralBonus', 650, 120, 520);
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
    addScore(240);
    if (game.world.dropTargets.S1 && game.world.dropTargets.S2) {
      addScore(550);
      ts.dropResetTimer = 0.7;
      emitLabel('label.seaglassBonus', 550, 390, 540);
    }
  }
}
