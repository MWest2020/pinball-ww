// Table 2: Tide Garden (nl: Getijdentuin)
// Theme: Underwater kelp-and-coral garden, teal, sea-glass green and coral pink.
// Signature mechanic: The Current (completing the 3 top rollover lanes with flipper lane-change
// flips a visible gentle horizontal flow field in the upper playfield) + Tide meter raised by
// orbits (at High Tide the Coral Ramp lights for a big bonus). Calmest table: softer bumpers.

import { buildTableGeo, sampleCubic } from './common.js';
import { STEP } from '../physics.js';

function makeKelpRampPts() {
  // Entrance on upper-right [328, 404] (clean shot from left flipper), curves smoothly up and
  // across the upper garden over to the left wall, descending cleanly into the left inlane [90, 728].
  const up = sampleCubic([328, 404], [358, 265], [338, 128], [238, 122], 14);
  const across = sampleCubic([238, 122], [116, 118], [74, 232], [80, 435], 12);
  const down = sampleCubic([80, 435], [84, 545], [88, 640], [90, 728], 10);
  return [...up, ...across.slice(1), ...down.slice(1)];
}

export const TIDE_TABLE = {
  id: 'tide',
  nameKey: 'table.tide.name',
  taglineKey: 'table.tide.tagline',
  mechanicKey: 'table.tide.mechanic',
  coverImg: 'img/cover-tide.webp',
  fieldImg: 'img/field-tide.webp',
  gravityMult: 0.94, // calmest, gentlest table
  bumperKick: 650, // softer rounded coral bumpers
  slingKick: 790,
  palette: {
    bgTop: '#0d2b30',
    bgMid: '#154249',
    bgBot: '#0f3036',
    vignette: 'rgba(7, 22, 26, 0.50)',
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
    accentSoft: 'rgba(110, 196, 180, 0.24)',
    warmGlow: '#f7b8b0',
    targetLit: '#f2a69c',
    targetOff: '#3b686a',
    slingFill: '#1a4f55',
    apron: '#10343a',
    flipper: '#f3ede0',
    flipperRubber: '#e8847c',
    waterLine: 'rgba(158, 224, 204, 0.14)',
  },
  spec: {
    walls: [
      { a: [118, 232], b: [124, 304], kind: 'guide', t: 6, e: 0.42 },
      { a: [404, 246], b: [410, 336], kind: 'guide', t: 6, e: 0.42 },
    ],
    posts: [
      [118, 232, 8],
      [124, 304, 8],
      [404, 246, 8],
      [410, 336, 8],
      [290, 404, 8], // left mouth post for Kelp Ramp
    ],
    bumpers: [
      { x: 218, y: 336, r: 24, kick: 650 },
      { x: 304, y: 298, r: 23, kick: 650 },
      { x: 244, y: 422, r: 23, kick: 630 },
    ],
    standTargets: [
      { id: 'C1', bank: 'coral', a: [48, 470], b: [56, 506] },
      { id: 'C2', bank: 'coral', a: [58, 514], b: [66, 550] },
      { id: 'C3', bank: 'coral', a: [68, 558], b: [76, 594] },
    ],
    dropTargets: [
      { id: 'S1', bank: 'seaglass', a: [452, 506], b: [443, 546] },
      { id: 'S2', bank: 'seaglass', a: [441, 554], b: [432, 594] },
    ],
    scoops: [],
    spinners: [],
    ramps: [
      {
        id: 'kelpRamp',
        pts: makeKelpRampPts(),
        halfWidth: 23,
        apex: 0.4,
        minSpeed: 275,
        returnSpeed: 520,
        exitVx: 0,
        exitVy: 310,
      },
    ],
  },
  currentZone: { yMin: 185, yMax: 545, strength: 155 },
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

  // Update horizontal flow field in place (no per-step object allocation)
  const cz = TIDE_TABLE.currentZone;
  if (!game.world.currentField) {
    game.world.currentField = {
      ax: ts.currentDir * cz.strength,
      ay: 0,
      yMin: cz.yMin,
      yMax: cz.yMax,
    };
  } else {
    game.world.currentField.ax = ts.currentDir * cz.strength;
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
