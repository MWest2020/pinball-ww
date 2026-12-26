// Table 1: Lantern Festival (nl: Lantaarnfeest)
// Theme: River at night, paper lanterns, warm amber and deep blue.
// Signature mechanic: Lantern Lock & 3-ball Festival Multiball with growing ramp jackpot,
// ~10 s multiball ball saver, and a 3-bank drop target that lights the lock faster.

import { buildTableGeo, sampleCubic, sampleArc } from './common.js';
import { STEP } from '../physics.js';

function makeBridgeRampPts() {
  // LEFT bridge ramp: entrance at [210, 398] (clean shot from right flipper, leaves wide left orbit open),
  // rises gently up-left past top lanes (x <= 165), turns smoothly on a constant-radius R=45 arc over the river,
  // and glides down the left bridge wireform cleanly into left inlane [90, 728].
  const up = sampleCubic([210, 398], [194, 312], [165, 242], [165, 178], 10);
  const arc = sampleArc(120, 178, 45, 0, -Math.PI, 16);
  const down = sampleCubic([75, 178], [75, 380], [82, 560], [90, 728], 12);
  return [...up, ...arc.slice(1), ...down.slice(1)];
}

export const LANTERN_TABLE = {
  id: 'lantern',
  nameKey: 'table.lantern.name',
  taglineKey: 'table.lantern.tagline',
  mechanicKey: 'table.lantern.mechanic',
  coverImg: 'img/cover-lantern.webp',
  fieldImg: 'img/field-lantern-2.webp',
  fieldImgFallback: 'img/field-lantern.webp',
  gravityMult: 1.0,
  bumperKick: 760,
  slingKick: 880,
  palette: {
    bgTop: '#0f1c33',
    bgMid: '#172b48',
    bgBot: '#101f36',
    vignette: 'rgba(8, 14, 26, 0.44)',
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
    accentSoft: 'rgba(244, 181, 88, 0.28)',
    warmGlow: '#ffe09e',
    targetLit: '#f7c56a',
    targetOff: '#6e5642',
    slingFill: '#243a59',
    apron: '#142238',
    flipper: '#f3dfb9',
    flipperRubber: '#d95b43',
    waterLine: 'rgba(130, 175, 220, 0.14)',
  },
  spec: {
    // Standard-length inlanes & standard slingshots
    inlane: { topY: 656, midY: 813, endX: 137, endY: 850, curved: false },
    sling: { a: [117, 658], b: [117, 748], c: [160, 780], upTilt: 0.70, rounded: false },
    // Compact upper-left orbit shoulder & wide right orbit lane reachable from the left flipper
    walls: [
      { a: [164, 186], b: [162, 224], kind: 'guide', t: 5, e: 0.45 },
      { a: [374, 206], b: [376, 246], kind: 'guide', t: 5, e: 0.42 },
    ],
    posts: [
      [164, 186, 6.5],
      [162, 224, 6.5],
      [374, 206, 6.5],
      [376, 246, 6.5],
    ],
    // 3 paper-lantern bumpers clustered in the upper right (leaving wide right orbit & centre scoop open)
    bumpers: [
      { x: 302, y: 238, r: 20, kick: 760 },
      { x: 334, y: 268, r: 20, kick: 760 },
      { x: 312, y: 318, r: 20, kick: 740 },
    ],
    standTargets: [
      { id: 'L1', bank: 'river', a: [40, 488], b: [34, 532] },
      { id: 'L2', bank: 'river', a: [38, 540], b: [32, 584] },
    ],
    // Drop-target bank of 3 flush along the right wall (faces left flipper, no back-gap trap)
    dropTargets: [
      { id: 'D1', bank: 'lockBank', a: [468, 488], b: [474, 524] },
      { id: 'D2', bank: 'lockBank', a: [470, 532], b: [476, 568] },
      { id: 'D3', bank: 'lockBank', a: [472, 576], b: [478, 612] },
    ],
    // Centre-right lantern scoop (cleanly aimed from left flipper!)
    scoops: [
      {
        id: 'lanternLock',
        x: 310,
        y: 406,
        r: 24,
        holdTime: 0.85,
        ejectVx: -135,
        ejectVy: 450,
      },
    ],
    spinners: [],
    ramps: [
      {
        id: 'bridgeRamp',
        pts: makeBridgeRampPts(),
        halfWidth: 24,
        apex: 0.34,
        minSpeed: 280,
        returnSpeed: 520,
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
    kickbackLit: false, // earned left outlane kickback (lit by river or drop targets)
  };
}

export function stepLanternTable(game, events) {
  const ts = game.tableState;

  // Sync earned left outlane kickback to physics world (Classic mode)
  game.world.outlaneSaveLeft = !game.world.outlaneSaver && ts.kickbackLit;
  game.world.outlaneSaveRight = false;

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
    addScore(65);
  } else if (ev.kind === 'sling') {
    addScore(42);
  } else if (ev.kind === 'outlaneSave' && ev.earned && ev.side === 'left') {
    ts.kickbackLit = false;
    game.world.outlaneSaveLeft = false;
    addScore(180);
    emitLabel('label.kickback', 180, 110, 740);
  } else if (ev.kind === 'target' && ev.bank === 'river') {
    addScore(180);
    const newlyLit = !ts.kickbackLit;
    ts.kickbackLit = true;
    ts.riverLit[ev.id] = true;
    if (ts.riverLit.L1 && ts.riverLit.L2) {
      addScore(520);
      emitLabel(newlyLit ? 'label.kickbackLit' : 'label.riverBonus', 520, 120, 520);
      ts.riverLit.L1 = false;
      ts.riverLit.L2 = false;
    } else if (newlyLit) {
      emitLabel('label.kickbackLit', 180, 120, 520);
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'lockBank') {
    addScore(220);
    if (!ts.kickbackLit) ts.kickbackLit = true;
    const dt = game.world.dropTargets;
    if (dt.D1 && dt.D2 && dt.D3) {
      addScore(620);
      ts.dropResetTimer = 0.7;
      ts.kickbackLit = true;
      // Drop-target bank of 3 lights the lock faster (and arms a boosted lock at 2 lanterns)!
      if (!ts.multiball && ts.lanternsLit < 2) {
        ts.lanternsLit++;
        emitLabel('label.lanternLit', 620, 390, 540);
        game.frameEvents.push({ kind: 'chime', step: ts.lanternsLit });
      } else if (!ts.multiball) {
        ts.lockBoosted = true;
        emitLabel('label.lockReady', 620, 390, 540);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      } else {
        ts.jackpotValue += 400;
        emitLabel('label.jackpot', 620, 390, 540);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      }
    }
  } else if (ev.kind === 'scoop' && ev.id === 'lanternLock') {
    if (ts.multiball) {
      addScore(400);
      emitLabel('label.lanternBonus', 400, ev.x, ev.y - 24);
    } else {
      ts.lanternsLit = Math.min(3, ts.lanternsLit + 1);
      addScore(450);
      game.frameEvents.push({ kind: 'chime', step: ts.lanternsLit });
      if (ts.lanternsLit >= 3) {
        // Start 3-ball Festival Multiball! Boosted lock starts jackpot higher + extra bonus.
        const boost = ts.lockBoosted ? 500 : 0;
        ts.multiball = true;
        ts.jackpotValue = 1000 + boost;
        ts.multiballSaverLeft = 10.0; // ~10 s multiball ball saver
        ts.lockBoosted = false;
        const needed = Math.max(0, 3 - game.world.balls.length);
        game.queueMultiball(needed);
        addScore(1150 + boost);
        emitLabel('label.multiball', 1150 + boost, 254, 340);
        game.frameEvents.push({ kind: 'multiballStart' });
      } else {
        emitLabel('label.lanternLocked', 450, ev.x, ev.y - 26);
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
      addScore(620);
      emitLabel('label.bridgeRamp', 620, 165, 340);
    }
  } else if (ev.kind === 'orbit') {
    addScore(400);
    emitLabel('label.orbit', 400, 254, 150);
  }
}
