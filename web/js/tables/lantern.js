// Table 1: Lantern Festival (nl: Lantaarnfeest)
// Theme: River at night, paper lanterns, warm amber and deep blue.
// Signature mechanic: Lantern Side Saucer Lock & 3-ball Festival Multiball with growing ramp jackpot,
// ~10 s multiball ball saver, and a 3-bank drop target that lights the lock faster.
// Unique layout: Long left-to-right arched Bridge Ramp crossing over the upper river into the right inlane,
// 3 centred top lanes, staggered side target banks, and a right-side Lantern Saucer (no centre scoop).

import { buildTableGeo, sampleCubic } from './common.js';
import { STEP } from '../physics.js';

function makeBridgeRampPts() {
  // Long left-to-right arched bridge crossing cleanly BELOW the upper-right bumpers and CLEAR of the side saucer:
  // Enters at [214, 398] aligned up-left for clean right-flipper shots (leaving left orbit wide open for >= 3 windows),
  // crests at [254, 344] -> [356, 342] -> [438, 368] (below bumper cluster y<=317),
  // sweeps past the right of the side saucer (x=446, left rail 424 > saucer right edge 417),
  // and glides cleanly down into the right inlane [422, 728].
  const up = sampleCubic([214, 398], [206, 368], [220, 346], [264, 344], 10);
  const cross = sampleCubic([264, 344], [336, 342], [412, 346], [442, 386], 12);
  const down = sampleCubic([442, 386], [448, 494], [434, 610], [422, 728], 12);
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
  slingKick: 700,
  skillBands: Object.freeze([
    Object.freeze([0.15, 0.31]), // lane 2 (right)
    Object.freeze([0.32, 0.56]), // lane 1 (middle)
    Object.freeze([0.57, 0.80]), // lane 0 (left)
  ]),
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
    // Classic medium flippers (54.0 u resting centre gap, 33.0 u horizGap) balanced by permanent brass/amber rubber centre post
    flippers: { pivotX: 151.0, pivotY: 868, len: 86.5, rest: 0.498, up: -0.38, omegaUp: 38, alphaUp: 6850, transfer: 0.567 },
    // Medium straight inlanes, >= 31 u outlane channel (63.6 - 2.8 - 28 = 32.8 u; post clearance 32.1 u)
    inlane: { topY: 662, midY: 814, endX: 142.0, endY: 850, curved: false, outX: 63.6, guideT: 2.8, postR: 3.5, postE: 0.14 },
    sling: { a: [116, 682], b: [116, 756], c: [164.5, 784], upTilt: 0.90, rounded: false },
    apron: { leftPts: [[22, 854], [172, 980]] },
    // Compact upper-left orbit shoulder, upper-right deflector, and angled outer-wall outlane deflectors
    walls: [
      { a: [164, 186], b: [162, 224], kind: 'guide', t: 5, e: 0.45 },
      { a: [374, 206], b: [375, 226], kind: 'guide', t: 5, e: 0.42 },
      { a: [22, 558], b: [50.0, 604], kind: 'guide', t: 4, e: 0.25 },
      { a: [50.0, 604], b: [22, 646], kind: 'guide', t: 4, e: 0.48 },
      { a: [486, 558], b: [458.0, 604], kind: 'guide', t: 4, e: 0.25 },
      { a: [458.0, 604], b: [486, 646], kind: 'guide', t: 4, e: 0.48 },
    ],
    // Upper guide posts + permanent amber rubber centre post (>= 28 u side clearance)
    posts: [
      [164, 186, 6.5],
      [162, 224, 6.5],
      [374, 206, 6.5],
      [375, 226, 6.5],
      { id: 'centre-post', x: 254, y: 940, r: 5.5, e: 0.80 },
    ],
    // 3 paper-lantern bumpers clustered in the upper right (x > 300), cleanly above the Bridge Ramp arc
    bumpers: [
      { x: 304, y: 246, r: 19, kick: 760 },
      { x: 336, y: 266, r: 19, kick: 760 },
      { x: 308, y: 298, r: 19, kick: 740 },
    ],
    // River stand-up targets positioned HIGHER on the left wall
    standTargets: [
      { id: 'L1', bank: 'river', a: [40, 392], b: [34, 434] },
      { id: 'L2', bank: 'river', a: [38, 444], b: [32, 486] },
    ],
    // Drop-target bank of 3 flush along the right wall (placed above right deflector so kickback rises cleanly)
    dropTargets: [
      { id: 'D1', bank: 'lockBank', a: [472, 434], b: [476, 466] },
      { id: 'D2', bank: 'lockBank', a: [473, 472], b: [477, 504] },
      { id: 'D3', bank: 'lockBank', a: [474, 510], b: [478, 542] },
    ],
    // Side Lantern Saucer (no centre scoop!) cleanly clear of the Bridge Ramp and reachable from left flipper;
    // kicks out angled down-left toward the left flipper with re-capture cooldown (no loops, no drain feed)
    scoops: [
      {
        id: 'lanternLock',
        x: 394,
        y: 448,
        r: 19,
        holdTime: 0.85,
        ejectVx: -275,
        ejectVy: 215,
      },
    ],
    spinners: [],
    ramps: [
      {
        id: 'bridgeRamp',
        pts: makeBridgeRampPts(),
        halfWidth: 27.5,
        apex: 0.34,
        minSpeed: 155,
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
    kickbackLit: false, // earned outlane kickback (lit ONLY by completing river targets bank L1+L2)
    kickbackTimer: 0,
  };
}

export function stepLanternTable(game, events) {
  const ts = game.tableState;

  if (ts.kickbackTimer > 0) {
    ts.kickbackTimer = Math.max(0, ts.kickbackTimer - STEP);
    if (ts.kickbackTimer === 0) ts.kickbackLit = false;
  }

  // Sync earned outlane kickback to physics world (Classic mode; saves either outlane once when lit)
  game.world.outlaneSaveY = 776;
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
        b.vx = sc.ejectVx + (game.rand() - 0.5) * 44;
        b.vy = sc.ejectVy + (game.rand() - 0.5) * 32;
        events.push({ kind: 'scoopEject', id: sc.id, x: sc.x, y: sc.y });
      }
    }
  }
}

export function onLanternEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(95);
  } else if (ev.kind === 'sling') {
    addScore(62);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.kickbackLit = false;
    ts.kickbackTimer = 0;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(260);
    emitLabel('label.kickback', 260, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'target' && ev.bank === 'river') {
    addScore(240);
    ts.riverLit[ev.id] = true;
    if (ts.riverLit.L1 && ts.riverLit.L2) {
      addScore(720);
      const newlyLit = !ts.kickbackLit;
      ts.kickbackLit = true;
      ts.kickbackTimer = 13.5;
      emitLabel(newlyLit ? 'label.kickbackLit' : 'label.riverBonus', 720, 120, 440);
      ts.riverLit.L1 = false;
      ts.riverLit.L2 = false;
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'lockBank') {
    addScore(290);
    const dt = game.world.dropTargets;
    if (dt.D1 && dt.D2 && dt.D3) {
      addScore(820);
      ts.dropResetTimer = 0.7;
      // Drop-target bank of 3 lights the lock faster (and arms a boosted lock at 2 lanterns)!
      if (game.isTableMultiballBlocked()) {
        if (ts.multiball) ts.jackpotValue += 500;
        emitLabel(ts.multiball ? 'label.jackpot' : 'label.lanternBonus', 820, 390, 560);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      } else if (!ts.multiball && ts.lanternsLit < 2) {
        ts.lanternsLit++;
        emitLabel('label.lanternLit', 820, 390, 560);
        game.frameEvents.push({ kind: 'chime', step: ts.lanternsLit });
      } else if (!ts.multiball) {
        ts.lockBoosted = true;
        emitLabel('label.lockReady', 820, 390, 560);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      } else {
        ts.jackpotValue += 500;
        emitLabel('label.jackpot', 820, 390, 560);
        game.frameEvents.push({ kind: 'chime', step: 3 });
      }
    }
  } else if (ev.kind === 'scoop' && ev.id === 'lanternLock') {
    if (game.isTableMultiballBlocked()) {
      addScore(580);
    } else if (ts.multiball) {
      addScore(580);
      emitLabel('label.lanternBonus', 580, ev.x - 20, ev.y - 24);
    } else {
      ts.lanternsLit = Math.min(3, ts.lanternsLit + 1);
      addScore(640);
      game.frameEvents.push({ kind: 'chime', step: ts.lanternsLit });
      if (ts.lanternsLit >= 3) {
        // Start 3-ball Festival Multiball! Boosted lock starts jackpot higher + extra bonus.
        const boost = ts.lockBoosted ? 500 : 0;
        ts.multiball = true;
        ts.jackpotValue = 1000 + boost;
        ts.multiballSaverLeft = 10.0; // ~10 s multiball ball saver
        ts.lockBoosted = false;
        const needed = Math.max(0, 3 - (game.world.balls.length + game.pendingLaunches));
        game.queueMultiball(needed);
        addScore(1600 + boost);
        emitLabel('label.multiball', 1600 + boost, 254, 340);
        game.frameEvents.push({ kind: 'multiballStart' });
      } else {
        emitLabel('label.lanternLocked', 640, ev.x - 20, ev.y - 26);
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
      addScore(880);
      emitLabel('label.bridgeRamp', 880, 240, 320);
    }
  } else if (ev.kind === 'orbit') {
    addScore(580);
    emitLabel('label.orbit', 580, 254, 150);
  }
}
