// Table 1: Lantern Festival (nl: Lantaarnfeest)
// Theme: River at night, paper lanterns, warm amber and deep blue.
// Signature mechanic: Lantern Lock & 3-ball Festival Multiball with growing ramp jackpot,
// ~10 s multiball ball saver, and a 3-bank drop target that lights the lock faster.

import { buildTableGeo, sampleCubic } from './common.js';
import { STEP } from '../physics.js';

function makeBridgeRampPts() {
  // Entrance at [170, 396] (clean shot from right flipper), arches smoothly up-left
  // and glides down a raised wooden/brass bridge rail directly into the left inlane [91, 682].
  const up = sampleCubic([170, 396], [166, 265], [148, 138], [104, 152], 14);
  const down = sampleCubic([104, 152], [66, 168], [74, 435], [91, 682], 16);
  return [...up, ...down.slice(1)];
}

export const LANTERN_TABLE = {
  id: 'lantern',
  nameKey: 'table.lantern.name',
  taglineKey: 'table.lantern.tagline',
  mechanicKey: 'table.lantern.mechanic',
  coverImg: 'img/cover-lantern.webp',
  fieldImg: 'img/field-lantern.webp',
  gravityMult: 1.0,
  bumperKick: 620,
  slingKick: 760,
  palette: {
    bgTop: '#0f1c33',
    bgMid: '#172b48',
    bgBot: '#101f36',
    vignette: 'rgba(8, 14, 26, 0.56)',
    wood: '#4d3224',
    woodEdge: '#9e6b43',
    wall: '#c7975c',
    wallHighlight: '#f0cf96',
    rail: '#d9a45b',
    railGlow: '#ffd37c',
    bumperA: '#e88b3a',
    bumperB: '#f4b558',
    bumperC: '#d95b43',
    accent: '#f4b558',
    accentSoft: 'rgba(244, 181, 88, 0.25)',
    warmGlow: '#ffe09e',
    targetLit: '#f7c56a',
    targetOff: '#6e5642',
    slingFill: '#243a59',
    apron: '#142238',
    flipper: '#f3dfb9',
    flipperRubber: '#d95b43',
    waterLine: 'rgba(130, 175, 220, 0.12)',
  },
  spec: {
    // Gentle upper guide separating left ramp shoulder from outer orbit
    walls: [
      { a: [106, 232], b: [106, 332], kind: 'guide', t: 5.5, e: 0.45 },
      { a: [414, 248], b: [420, 355], kind: 'guide', t: 5.5, e: 0.45 },
    ],
    posts: [
      [106, 232, 7.5],
      [106, 332, 7.5],
      [414, 248, 7.5],
      [420, 355, 7.5],
      [212, 396, 7.5], // right edge of ramp entrance
    ],
    bumpers: [
      { x: 258, y: 296, r: 24, kick: 620 },
      { x: 348, y: 344, r: 24, kick: 620 },
      { x: 264, y: 404, r: 22, kick: 600 },
    ],
    standTargets: [
      { id: 'L1', bank: 'river', a: [48, 492], b: [58, 536] },
      { id: 'L2', bank: 'river', a: [60, 544], b: [70, 588] },
    ],
    dropTargets: [
      { id: 'D1', bank: 'lockBank', a: [454, 492], b: [445, 527] },
      { id: 'D2', bank: 'lockBank', a: [443, 534], b: [434, 569] },
      { id: 'D3', bank: 'lockBank', a: [432, 576], b: [423, 611] },
    ],
    scoops: [
      {
        id: 'lanternLock',
        x: 404,
        y: 444,
        r: 22,
        holdTime: 0.85,
        ejectVx: -340,
        ejectVy: 340,
      },
    ],
    spinners: [],
    ramps: [
      {
        id: 'bridgeRamp',
        pts: makeBridgeRampPts(),
        halfWidth: 22,
        apex: 0.42,
        minSpeed: 320,
        returnSpeed: 540,
        exitVx: 0,
        exitVy: 340,
      },
    ],
  },
  // Visual lantern positions on the upper playfield backboard
  lanterns: [
    { x: 186, y: 108 },
    { x: 254, y: 94 },
    { x: 322, y: 108 },
  ],
};

export function buildLanternGeo() {
  return buildTableGeo(LANTERN_TABLE.spec);
}

export function createLanternState() {
  return {
    lanternsLit: 0, // 0..3; reaching 3 starts 3-ball Festival Multiball
    multiball: false,
    jackpotValue: 1000,
    jackpotsScored: 0,
    multiballSaverLeft: 0,
    riverLit: { L1: false, L2: false },
    dropResetTimer: 0,
    lockBoosted: false, // completing drop bank lights a lantern / accelerates lock
  };
}

export function stepLanternTable(game, events) {
  const ts = game.tableState;

  // Multiball ball saver countdown
  if (ts.multiballSaverLeft > 0) {
    ts.multiballSaverLeft = Math.max(0, ts.multiballSaverLeft - STEP);
  }

  // End multiball state when down to 1 active ball
  if (ts.multiball && game.world.balls.length <= 1 && game.pendingLaunches === 0) {
    ts.multiball = false;
    ts.lanternsLit = 0;
    ts.jackpotValue = 1000;
  }

  // Reset drop target bank after a brief pause
  if (ts.dropResetTimer > 0) {
    ts.dropResetTimer -= STEP;
    if (ts.dropResetTimer <= 0) {
      game.world.dropTargets.D1 = false;
      game.world.dropTargets.D2 = false;
      game.world.dropTargets.D3 = false;
      events.push({ kind: 'dropBankReset', bank: 'lockBank' });
    }
  }

  // Auto-eject any ball held in the lantern scoop once holdTime finishes
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.scoopId === 'lanternLock') {
      b.scoopTimer -= STEP;
      if (b.scoopTimer <= 0) {
        const sc = game.world.geo.scoops[0];
        b.scoopId = null;
        b.scoopCool = game.world.time + 1.1;
        delete game.world.scoopBusy[sc.id];
        b.x = sc.x - 16;
        b.y = sc.y + 12;
        b.vx = sc.ejectVx;
        b.vy = sc.ejectVy;
        events.push({ kind: 'scoopEject', id: sc.id, x: sc.x, y: sc.y });
      }
    }
  }
}

export function onLanternEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(50);
  } else if (ev.kind === 'sling') {
    addScore(30);
  } else if (ev.kind === 'target' && ev.bank === 'river') {
    addScore(150);
    ts.riverLit[ev.id] = true;
    if (ts.riverLit.L1 && ts.riverLit.L2) {
      addScore(500);
      emitLabel('label.riverBonus', 500, 120, 520);
      ts.riverLit.L1 = false;
      ts.riverLit.L2 = false;
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'lockBank') {
    addScore(200);
    const dt = game.world.dropTargets;
    if (dt.D1 && dt.D2 && dt.D3) {
      addScore(600);
      ts.dropResetTimer = 0.7;
      // Drop-target bank of 3 lights the lock faster!
      if (!ts.multiball && ts.lanternsLit < 2) {
        ts.lanternsLit++;
        emitLabel('label.lanternLit', 600, 390, 540);
        game.frameEvents.push({ kind: 'chime', step: ts.lanternsLit });
      } else {
        ts.lockBoosted = true;
        emitLabel('label.lockReady', 600, 390, 540);
      }
    }
  } else if (ev.kind === 'scoop' && ev.id === 'lanternLock') {
    if (ts.multiball) {
      addScore(400);
      emitLabel('label.lanternBonus', 400, ev.x, ev.y - 24);
    } else {
      ts.lanternsLit = Math.min(3, ts.lanternsLit + 1);
      addScore(350);
      game.frameEvents.push({ kind: 'chime', step: ts.lanternsLit });
      if (ts.lanternsLit >= 3) {
        // Start 3-ball Festival Multiball!
        ts.multiball = true;
        ts.jackpotValue = 1000;
        ts.multiballSaverLeft = 10.0; // ~10 s multiball ball saver
        ts.lockBoosted = false;
        const needed = Math.max(0, 3 - game.world.balls.length);
        game.queueMultiball(needed);
        addScore(1000);
        emitLabel('label.multiball', 1000, 254, 340);
        game.frameEvents.push({ kind: 'multiballStart' });
      } else {
        emitLabel('label.lanternLocked', 350, ev.x, ev.y - 26);
      }
    }
  } else if (ev.kind === 'ramp' && ev.id === 'bridgeRamp') {
    if (ts.multiball) {
      const pts = ts.jackpotValue;
      addScore(pts);
      ts.jackpotsScored++;
      ts.jackpotValue += 500; // growing jackpot during multiball!
      emitLabel('label.jackpot', pts, 254, 290);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(400);
      emitLabel('label.bridgeRamp', 400, 165, 340);
    }
  } else if (ev.kind === 'orbit') {
    addScore(300);
    emitLabel('label.orbit', 300, 254, 150);
  }
}
