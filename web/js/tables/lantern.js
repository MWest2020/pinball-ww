// Table 1: Lantern Festival (nl: Lantaarnfeest)
// Theme: River at night, paper lanterns, warm amber and deep blue.
// Signature mechanic: Lantern Side Saucer Lock & 3-ball Festival Multiball with growing ramp jackpot,
// ~10 s multiball ball saver, and a 3-bank drop target that lights the lock faster.
// Unique layout: Long left-to-right arched Bridge Ramp crossing over the upper river into the right inlane,
// 3 centred top lanes, staggered side target banks, and a right-side Lantern Saucer (no centre scoop).

import { buildTableGeo, sampleCubic } from './common.js';
import { STEP } from '../physics.js';

function makeBridgeRampPts() {
  // Long left-to-right arched bridge crossing over the upper river:
  // Enters at [206, 398] aligned slightly up-left for clean right-flipper shots (leaving left orbit wide open),
  // curves smoothly across the upper river left-to-right [196, 336] -> [268, 286] -> [396, 308] -> [426, 378],
  // and glides cleanly down the right wireform into the right inlane [418, 728].
  const up = sampleCubic([206, 398], [192, 350], [196, 302], [264, 288], 10);
  const cross = sampleCubic([264, 288], [336, 276], [406, 298], [426, 376], 12);
  const down = sampleCubic([426, 376], [430, 492], [424, 610], [418, 728], 12);
  return [...up, ...cross.slice(1), ...down.slice(1)];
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
    // 3 centred top lanes
    topLanes: {
      xs: [178, 228, 278, 328],
      y0s: [150, 162, 174, 186],
      y1: 222,
      sensorY: 202,
    },
    // Standard-length inlanes (gentle low-e outlane post) & standard slingshots
    inlane: { topY: 656, midY: 813, endX: 137, endY: 850, curved: false, outX: 60, postE: 0.28 },
    sling: { a: [117, 658], b: [117, 748], c: [160, 780], upTilt: 0.70, rounded: false },
    // Compact upper-left orbit shoulder & upper-right deflector guiding shots cleanly toward orbit & side saucer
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
    // 3 paper-lantern bumpers clustered in the upper right (x > 300), leaving wide left bridge & right side saucer open
    bumpers: [
      { x: 304, y: 244, r: 20, kick: 760 },
      { x: 338, y: 274, r: 20, kick: 760 },
      { x: 310, y: 322, r: 20, kick: 740 },
    ],
    // River stand-up targets positioned HIGHER on the left wall
    standTargets: [
      { id: 'L1', bank: 'river', a: [40, 392], b: [34, 434] },
      { id: 'L2', bank: 'river', a: [38, 444], b: [32, 486] },
    ],
    // Drop-target bank of 3 flush along the right wall (clears rising kickback cleanly, no ping-pong)
    dropTargets: [
      { id: 'D1', bank: 'lockBank', a: [468, 478], b: [474, 512] },
      { id: 'D2', bank: 'lockBank', a: [470, 518], b: [476, 552] },
      { id: 'D3', bank: 'lockBank', a: [472, 558], b: [478, 592] },
    ],
    // Side Lantern Saucer (no centre scoop!) cleanly reachable from left flipper while keeping right orbit open;
    // kicks out angled down-left toward the left flipper with re-capture cooldown (no loops, no drain feed)
    scoops: [
      {
        id: 'lanternLock',
        x: 404,
        y: 348,
        r: 22,
        holdTime: 0.85,
        ejectVx: -295,
        ejectVy: 210,
      },
    ],
    spinners: [],
    ramps: [
      {
        id: 'bridgeRamp',
        pts: makeBridgeRampPts(),
        halfWidth: 23,
        apex: 0.36,
        minSpeed: 280,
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
    kickbackLit: false, // earned left outlane kickback (lit by river or drop targets)
  };
}

export function stepLanternTable(game, events) {
  const ts = game.tableState;

  // Sync earned outlane kickback to physics world (Classic mode; saves either outlane once when lit)
  const kbActive = !game.world.outlaneSaver && ts.kickbackLit;
  game.world.outlaneSaveLeft = kbActive;
  game.world.outlaneSaveRight = kbActive;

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

  // Auto-eject any ball held in the side lantern saucer at an angle with re-capture cooldown (no loops)
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.scoopId === 'lanternLock') {
      b.scoopTimer -= STEP;
      if (b.scoopTimer <= 0) {
        const sc = game.world.geo.scoops[0];
        const mag = Math.hypot(sc.ejectVx, sc.ejectVy) || 1;
        const ux = sc.ejectVx / mag;
        const uy = sc.ejectVy / mag;
        b.scoopId = null;
        b.scoopCool = game.world.time + 1.35;
        delete game.world.scoopBusy[sc.id];
        b.x = sc.x + ux * (sc.r + 6);
        b.y = sc.y + uy * (sc.r + 6);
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
    addScore(88);
  } else if (ev.kind === 'sling') {
    addScore(56);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.kickbackLit = false;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(220);
    emitLabel('label.kickback', 220, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'target' && ev.bank === 'river') {
    addScore(220);
    const newlyLit = !ts.kickbackLit;
    ts.kickbackLit = true;
    ts.riverLit[ev.id] = true;
    if (ts.riverLit.L1 && ts.riverLit.L2) {
      addScore(640);
      emitLabel(newlyLit ? 'label.kickbackLit' : 'label.riverBonus', 640, 120, 440);
      ts.riverLit.L1 = false;
      ts.riverLit.L2 = false;
    } else if (newlyLit) {
      emitLabel('label.kickbackLit', 220, 120, 440);
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'lockBank') {
    addScore(260);
    if (!ts.kickbackLit) ts.kickbackLit = true;
    const dt = game.world.dropTargets;
    if (dt.D1 && dt.D2 && dt.D3) {
      addScore(760);
      ts.dropResetTimer = 0.7;
      ts.kickbackLit = true;
      // Drop-target bank of 3 lights the lock faster (and arms a boosted lock at 2 lanterns)!
      if (!ts.multiball && ts.lanternsLit < 2) {
        ts.lanternsLit++;
        emitLabel('label.lanternLit', 760, 390, 560);
        game.frameEvents.push({ kind: 'chime', step: ts.lanternsLit });
      } else if (!ts.multiball) {
        ts.lockBoosted = true;
        emitLabel('label.lockReady', 760, 390, 560);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      } else {
        ts.jackpotValue += 500;
        emitLabel('label.jackpot', 760, 390, 560);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      }
    }
  } else if (ev.kind === 'scoop' && ev.id === 'lanternLock') {
    ts.kickbackLit = true;
    if (ts.multiball) {
      addScore(520);
      emitLabel('label.lanternBonus', 520, ev.x - 20, ev.y - 24);
    } else {
      ts.lanternsLit = Math.min(3, ts.lanternsLit + 1);
      addScore(580);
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
        addScore(1450 + boost);
        emitLabel('label.multiball', 1450 + boost, 254, 340);
        game.frameEvents.push({ kind: 'multiballStart' });
      } else {
        emitLabel('label.lanternLocked', 580, ev.x - 20, ev.y - 26);
      }
    }
  } else if (ev.kind === 'ramp' && ev.id === 'bridgeRamp') {
    ts.kickbackLit = true;
    if (ts.multiball) {
      const pts = ts.jackpotValue;
      addScore(pts);
      ts.jackpotsScored++;
      ts.jackpotValue += 500; // growing jackpot during multiball!
      emitLabel('label.jackpot', pts, 254, 290);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(780);
      emitLabel('label.bridgeRamp', 780, 240, 320);
    }
  } else if (ev.kind === 'orbit') {
    addScore(520);
    emitLabel('label.orbit', 520, 254, 150);
  }
}
