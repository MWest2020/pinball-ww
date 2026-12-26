// Table 2: Tide Garden (nl: Getijdentuin)
// Theme: Underwater kelp-and-coral garden, teal, sea-glass green and coral pink.
// Signature mechanic: The Current (completing the 3 top rollover lanes with flipper lane-change
// flips a visible gentle horizontal flow field in the upper playfield) + Tide meter raised by
// orbits (at High Tide the Coral Ramp lights for a big bonus). Calmest table: softer bumpers.

import { buildTableGeo, sampleCubic, sampleArc } from './common.js';
import { STEP } from '../physics.js';

function makeKelpRampPts() {
  // Gentle RIGHT ramp: entrance at [316, 398] (clean shot from left flipper, leaves wide right orbit open & clear of top lanes),
  // rises gently up-right, turns smoothly on a constant-radius R=46 arc, and glides down the right kelp wireform into right inlane [418, 742].
  const up = sampleCubic([316, 398], [326, 312], [344, 242], [344, 180], 10);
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
  slingKick: 740,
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
    // Shorter curved inlanes & softer, lower rounded slingshots
    inlane: { topY: 736, midY: 816, endX: 137, endY: 850, curved: true },
    sling: { a: [112, 696], b: [112, 764], c: [158, 790], upTilt: 0.26, rounded: true },
    walls: [],
    // Curved rubber walls and rounded shapes everywhere (arcs instead of straight guides; flush wall transitions with no pockets)
    curves: [
      // Upper-left kelp arch separating left orbit from the wide-open current basin
      { pts: sampleArc(174, 260, 50, Math.PI * 0.80, Math.PI * 1.24, 10), t: 6.5, e: 0.52 },
      // Upper-right kelp arch framing the open current basin
      { pts: sampleArc(342, 260, 50, -Math.PI * 0.24, Math.PI * 0.20, 10), t: 6.5, e: 0.52 },
      // Smooth flush-joined curved coral cushion along upper-left wall (steep top so ball never rests)
      { pts: sampleCubic([22, 336], [46, 368], [48, 418], [22, 458], 10), t: 6, e: 0.55 },
      // Smooth flush-joined curved sea-stone cushion along right wall below ramp mouth
      { pts: sampleCubic([486, 404], [462, 434], [460, 478], [486, 514], 10), t: 6, e: 0.55 },
    ],
    posts: [
      [134, 289, 8.5],
      [137, 226, 8.5],
      [379, 226, 8.5],
      [382, 289, 8.5],
    ],
    // 2 BIG soft coral/anemone bumpers leaving the upper basin wide open for the Current
    // and keeping both orbit lanes and the right Kelp Ramp clean!
    bumpers: [
      { x: 208, y: 344, r: 28, kick: 610 },
      { x: 250, y: 440, r: 28, kick: 600 },
    ],
    standTargets: [
      { id: 'C1', bank: 'coral', a: [48, 474], b: [56, 510] },
      { id: 'C2', bank: 'coral', a: [58, 518], b: [66, 554] },
      { id: 'C3', bank: 'coral', a: [68, 562], b: [76, 598] },
    ],
    dropTargets: [
      { id: 'S1', bank: 'seaglass', a: [452, 520], b: [443, 560] },
      { id: 'S2', bank: 'seaglass', a: [441, 568], b: [432, 608] },
    ],
    scoops: [],
    spinners: [],
    ramps: [
      {
        id: 'kelpRamp',
        pts: makeKelpRampPts(),
        halfWidth: 23,
        apex: 0.34,
        minSpeed: 245,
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
    tideLevel: 0, // 0..3; 3 = High Tide (ramp lit for bonus!)
    highTide: false,
    highTideCollected: 0,
    coralLit: { C1: false, C2: false, C3: false },
    dropResetTimer: 0,
  };
}

export function stepTideTable(game, events) {
  const ts = game.tableState;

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
}

export function onTideEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(45);
  } else if (ev.kind === 'sling') {
    addScore(25);
  } else if (ev.kind === 'lanesComplete') {
    // Completing the 3 top rollover lanes flips the gentle current!
    ts.currentDir = -ts.currentDir;
    ts.currentFlips++;
    addScore(450);
    emitLabel(ts.currentDir > 0 ? 'label.currentRight' : 'label.currentLeft', 450, 254, 240);
    game.frameEvents.push({ kind: 'chime', step: 2 });
  } else if (ev.kind === 'orbit') {
    addScore(300);
    if (!ts.highTide) {
      ts.tideLevel = Math.min(3, ts.tideLevel + 1);
      if (ts.tideLevel >= 3) {
        ts.highTide = true;
        emitLabel('label.highTide', 500, 254, 200);
        addScore(500);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      } else {
        emitLabel('label.tideRising', 300, 254, 165);
        game.frameEvents.push({ kind: 'chime', step: ts.tideLevel });
      }
    } else {
      emitLabel('label.orbit', 300, 254, 165);
    }
  } else if (ev.kind === 'ramp' && ev.id === 'kelpRamp') {
    if (ts.highTide) {
      const bonus = 1500 + ts.highTideCollected * 500;
      addScore(bonus);
      ts.highTideCollected++;
      ts.highTide = false;
      ts.tideLevel = 0;
      emitLabel('label.highTideBonus', bonus, 254, 300);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(350);
      emitLabel('label.kelpRamp', 350, 320, 330);
    }
  } else if (ev.kind === 'target' && ev.bank === 'coral') {
    addScore(120);
    ts.coralLit[ev.id] = true;
    if (ts.coralLit.C1 && ts.coralLit.C2 && ts.coralLit.C3) {
      addScore(450);
      emitLabel('label.coralBonus', 450, 120, 520);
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
    addScore(180);
    if (game.world.dropTargets.S1 && game.world.dropTargets.S2) {
      addScore(400);
      ts.dropResetTimer = 0.7;
      emitLabel('label.seaglassBonus', 400, 390, 540);
    }
  }
}
