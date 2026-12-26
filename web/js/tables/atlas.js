// Table 3: Star Atlas (nl: Sterrenatlas)
// Theme: Old observatory, indigo night, antique brass and warm parchment.
// Signature mechanic: The Telescope (scoop holds ball while brass aiming arrow sweeps slowly;
// pressing either flipper fires the ball in the arrow's direction) + Constellation chart
// (each completed orbit draws 1 line of a 5-line constellation; 5 = big bonus + next pattern).
// Fastest table: longer sweeping orbit and a brass spinner on the left orbit entrance.

import { buildTableGeo, sampleCubic, sampleArc } from './common.js';
import { STEP, ARCH } from '../physics.js';

function makeOrreryRampPts() {
  // Left-center Orrery Ramp: entrance at [198, 394] (clean shot from right flipper OR Telescope, leaves left orbit wide open),
  // rises past top lanes (x <= 166), turns on a smooth constant-radius R=44 arc, and returns to left inlane [90, 690].
  const up = sampleCubic([206, 394], [192, 310], [166, 240], [166, 178], 10);
  const arc = sampleArc(122, 178, 44, 0, -Math.PI, 16);
  const down = sampleCubic([78, 178], [80, 360], [86, 535], [90, 690], 12);
  return [...up, ...arc.slice(1), ...down.slice(1)];
}

function makeCometRampPts() {
  // Second faster right-side Comet Ramp: entrance at [314, 394] (clean shot from left flipper OR Telescope, leaves right orbit wide open),
  // rises past top lanes (x >= 344), turns on a smooth constant-radius R=44 arc, and zips down to right inlane [418, 690].
  const up = sampleCubic([314, 394], [324, 310], [344, 240], [344, 178], 10);
  const arc = sampleArc(388, 178, 44, Math.PI, Math.PI * 2, 16);
  const down = sampleCubic([432, 178], [430, 360], [424, 535], [418, 690], 12);
  return [...up, ...arc.slice(1), ...down.slice(1)];
}

// Original 5-line star constellation patterns etched into the center playfield chart
export const CONSTELLATIONS = Object.freeze([
  {
    nameKey: 'constellation.compass',
    stars: [
      [254, 596],
      [290, 620],
      [254, 666],
      [218, 620],
      [254, 566],
    ],
    edges: [
      [4, 0],
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
    ],
  },
  {
    nameKey: 'constellation.hourglass',
    stars: [
      [222, 570],
      [286, 570],
      [254, 616],
      [222, 662],
      [286, 662],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 2],
    ],
  },
  {
    nameKey: 'constellation.crown',
    stars: [
      [212, 634],
      [228, 584],
      [254, 614],
      [280, 584],
      [296, 634],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 0],
    ],
  },
]);

export const ATLAS_TABLE = {
  id: 'atlas',
  nameKey: 'table.atlas.name',
  taglineKey: 'table.atlas.tagline',
  mechanicKey: 'table.atlas.mechanic',
  coverImg: 'img/cover-atlas.webp',
  fieldImg: 'img/field-atlas-2.webp',
  fieldImgFallback: 'img/field-atlas.webp',
  gravityMult: 1.06, // fastest table
  bumperKick: 850,
  slingKick: 980,
  palette: {
    bgTop: '#10142b',
    bgMid: '#1a2146',
    bgBot: '#121734',
    vignette: 'rgba(8, 10, 24, 0.42)',
    wood: '#2b2438',
    woodEdge: '#b88c3e',
    wall: '#c79f52',
    wallHighlight: '#efe5cc',
    rail: '#d4af63',
    railGlow: '#f6df9d',
    bumperA: '#d4af63',
    bumperB: '#9bb7e0',
    bumperC: '#e6c57a',
    accent: '#d4af63',
    accentSoft: 'rgba(212, 175, 99, 0.28)',
    warmGlow: '#f7e6b8',
    targetLit: '#f2d388',
    targetOff: '#4f4b68',
    slingFill: '#222a54',
    apron: '#141936',
    flipper: '#efe5cc',
    flipperRubber: '#b88c3e',
    waterLine: 'rgba(155, 183, 224, 0.16)',
  },
  spec: {
    // Longer inlanes & steeper, taller slingshots
    inlane: { topY: 622, midY: 812, endX: 137, endY: 850, curved: false },
    sling: { a: [114, 622], b: [114, 748], c: [158, 780], upTilt: 0.64, rounded: false },
    // True LONG orbit lane: funnelled left entry + inner wall arc r ~ 200 concentric with top arch!
    walls: [
      { a: [110, 356], b: [80, 274], kind: 'guide', t: 5.5, e: 0.32, mu: 0.005 },
      { a: [434, 210], b: [426, 294], kind: 'guide', t: 5.5, e: 0.32, mu: 0.005 },
    ],
    curves: [
      // Left inner orbit arc r = 200 around ARCH(280, 274), stopping at 216 deg (118.2, 156.4) for >= 42 u clearance to lane-0 post
      { pts: sampleArc(ARCH.cx, ARCH.cy, 200, Math.PI, Math.PI * 1.20, 12), t: 5.5, e: 0.22, mu: 0.004 },
      // Right inner orbit arc curving from r = 200 near (419, 130) cleanly into the right orbit wall (434, 210)
      {
        pts: sampleCubic([419, 130], [429, 148], [434, 178], [434, 210], 8),
        t: 5.5,
        e: 0.22,
        mu: 0.004,
      },
    ],
    posts: [
      [110, 356, 6.5],
      [118.2, 156.4, 5.5],
      [419, 130, 5.5],
      [426, 294, 6.5],
    ],
    bumpers: [
      { x: 218, y: 274, r: 22, kick: 850 },
      { x: 298, y: 288, r: 22, kick: 850 },
    ],
    standTargets: [
      { id: 'A1', bank: 'lens', a: [468, 466], b: [474, 504] },
      { id: 'A2', bank: 'lens', a: [470, 512], b: [476, 550] },
    ],
    dropTargets: [
      { id: 'T1', bank: 'astrolabe', a: [40, 468], b: [34, 502] },
      { id: 'T2', bank: 'astrolabe', a: [38, 510], b: [32, 544] },
      { id: 'T3', bank: 'astrolabe', a: [36, 552], b: [30, 586] },
    ],
    // Telescope scoop centered symmetrically so it is cleanly reachable from BOTH left and right flippers!
    scoops: [
      {
        id: 'telescope',
        x: 254,
        y: 522,
        r: 26,
        holdTime: 6.0, // waits for player flipper press; safety auto-fire after 6 s
        aimMin: -2.48, // sweeps across Orrery Ramp, upper observatory, and fast Comet Ramp
        aimMax: -0.66,
        fireSpeed: 1260,
      },
    ],
    // Brass spinner tucked directly INSIDE the long left orbit lane (x = 22..94)
    spinners: [
      { id: 'orbitSpinner', x0: 28, x1: 94, y: 318 },
    ],
    ramps: [
      {
        id: 'orreryRamp',
        pts: makeOrreryRampPts(),
        halfWidth: 23,
        apex: 0.34,
        minSpeed: 280,
        returnSpeed: 600,
        exitVx: 0,
        exitVy: 360,
      },
      {
        id: 'cometRamp',
        pts: makeCometRampPts(),
        halfWidth: 24,
        apex: 0.34,
        minSpeed: 280,
        returnSpeed: 680, // faster second ramp!
        exitVx: 0,
        exitVy: 400,
      },
    ],
  },
};

export function buildAtlasGeo() {
  return buildTableGeo(ATLAS_TABLE.spec);
}

export function createAtlasState() {
  return {
    constellationIndex: 0,
    constellationLines: 0, // 0..5; reaching 5 awards Constellation Complete + starts next
    constellationsCompleted: 0,
    telescopeActive: false,
    telescopeBallId: null,
    telescopeAngle: -2.28,
    telescopePhase: 0,
    telescopeAutoTimer: 0,
    telescopeFiredCount: 0,
    spinnerAngle: 0,
    spinnerVel: 0,
    spinnerValue: 25,
    lensLit: { A1: false, A2: false },
    dropResetTimer: 0,
    cometGateLit: false, // earned outlane "comet" gate lit by completing a constellation line
  };
}

function fireTelescope(game, events) {
  const ts = game.tableState;
  const sc = game.world.geo.scoops[0];
  const ball = game.world.balls.find((b) => b.id === ts.telescopeBallId);
  ts.telescopeActive = false;
  ts.telescopeBallId = null;
  delete game.world.scoopBusy[sc.id];
  if (!ball) return;

  const ang = ts.telescopeAngle;
  const cx = Math.cos(ang);
  const cy = Math.sin(ang);
  ball.scoopId = null;
  ball.scoopCool = game.world.time + 1.0;
  ball.x = sc.x + cx * (sc.r + 4);
  ball.y = sc.y + cy * (sc.r + 4);
  ball.vx = cx * sc.fireSpeed;
  ball.vy = cy * sc.fireSpeed;
  ts.telescopeFiredCount++;
  events.push({ kind: 'telescopeFire', angle: ang, x: sc.x, y: sc.y });
}

export function stepAtlasTable(game, events, input) {
  const ts = game.tableState;

  // Sync earned left outlane comet gate to physics world (Classic mode)
  game.world.outlaneSaveY = 762;
  const gateActive = !game.world.outlaneSaver && ts.cometGateLit;
  game.world.outlaneSaveLeft = gateActive;
  game.world.outlaneSaveRight = false;

  // Spin down mechanical brass spinner and award ticks per half-turn
  if (Math.abs(ts.spinnerVel) > 0.2) {
    const prevHalf = Math.floor(ts.spinnerAngle / Math.PI);
    ts.spinnerAngle += ts.spinnerVel * STEP;
    const nextHalf = Math.floor(ts.spinnerAngle / Math.PI);
    if (nextHalf !== prevHalf) {
      game.addScore(ts.spinnerValue);
      events.push({ kind: 'spinnerTick', x: 55, y: 318 });
    }
    ts.spinnerVel *= Math.exp(-2.3 * STEP);
    if (Math.abs(ts.spinnerVel) < 0.35) ts.spinnerVel = 0;
  }

  // Drop target bank reset
  if (ts.dropResetTimer > 0) {
    ts.dropResetTimer -= STEP;
    if (ts.dropResetTimer <= 0) {
      game.world.dropTargets.T1 = false;
      game.world.dropTargets.T2 = false;
      game.world.dropTargets.T3 = false;
      events.push({ kind: 'dropBankReset', bank: 'astrolabe' });
    }
  }

  // Telescope aiming sweep & fire on flipper press
  if (ts.telescopeActive) {
    const sc = game.world.geo.scoops[0];
    ts.telescopePhase += STEP * 1.65; // smooth readable sweep
    const mid = (sc.aimMin + sc.aimMax) * 0.5;
    const amp = (sc.aimMax - sc.aimMin) * 0.5;
    ts.telescopeAngle = mid + Math.sin(ts.telescopePhase) * amp;
    ts.telescopeAutoTimer -= STEP;

    // Fire when player presses either flipper (blocked while tilted!) or safety timer
    const readyToFire = sc.holdTime - ts.telescopeAutoTimer > 0.18;
    const flipEdge =
      !game.tilted &&
      ((input.left && !game.prevInput.left) || (input.right && !game.prevInput.right));
    if (readyToFire && flipEdge) {
      fireTelescope(game, events);
    } else if (ts.telescopeAutoTimer <= 0) {
      if (game.tilted) {
        // When tilted, gently drop the ball out without firing the telescope
        const ball = game.world.balls.find((b) => b.id === ts.telescopeBallId);
        ts.telescopeActive = false;
        ts.telescopeBallId = null;
        delete game.world.scoopBusy[sc.id];
        if (ball) {
          ball.scoopId = null;
          ball.scoopCool = game.world.time + 1.0;
          ball.x = sc.x - 16;
          ball.y = sc.y + sc.r + 4;
          ball.vx = -120;
          ball.vy = 220;
        }
      } else {
        fireTelescope(game, events);
      }
    }
  }
}

export function onAtlasEvent(game, ev, addScore, emitLabel) {
  const ts = game.tableState;

  if (ev.kind === 'bumper') {
    addScore(60);
  } else if (ev.kind === 'sling') {
    addScore(35);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.cometGateLit = false;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(150);
    emitLabel('label.cometGate', 150, ev.side === 'left' ? 110 : 398, 740);
  } else if (ev.kind === 'spinner') {
    // Launch spinner velocity proportional to ball speed through orbit entrance
    const impulse = Math.min(48, Math.max(12, ev.speed * 0.036));
    ts.spinnerVel = ev.dir * impulse;
  } else if (ev.kind === 'scoop' && ev.id === 'telescope') {
    const sc = game.world.geo.scoops[0];
    ts.telescopeActive = true;
    ts.telescopeBallId = ev.ballId;
    ts.telescopePhase = 0;
    ts.telescopeAngle = (sc.aimMin + sc.aimMax) * 0.5;
    ts.telescopeAutoTimer = sc.holdTime;
    addScore(250);
    emitLabel('label.telescopeReady', 250, ev.x - 20, ev.y - 28);
  } else if (ev.kind === 'orbit') {
    ts.constellationLines++;
    ts.cometGateLit = true; // completing a constellation line lights the outlane comet gate
    if (ts.constellationLines >= 5) {
      // Constellation Complete!
      const bonus = 1600 + ts.constellationsCompleted * 400;
      addScore(bonus);
      ts.constellationsCompleted++;
      ts.constellationLines = 0;
      ts.constellationIndex = (ts.constellationIndex + 1) % CONSTELLATIONS.length;
      emitLabel('label.constellationDone', bonus, 254, 280);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(300);
      emitLabel('label.starLine', 300, 254, 175);
      game.frameEvents.push({ kind: 'chime', step: ts.constellationLines });
    }
  } else if (ev.kind === 'ramp' && ev.id === 'orreryRamp') {
    addScore(420);
    emitLabel('label.orreryRamp', 420, 170, 290);
    game.frameEvents.push({ kind: 'chime', step: 3 });
  } else if (ev.kind === 'ramp' && ev.id === 'cometRamp') {
    addScore(480);
    emitLabel('label.cometRamp', 480, 340, 290);
    game.frameEvents.push({ kind: 'chime', step: 3 });
  } else if (ev.kind === 'target' && ev.bank === 'lens') {
    addScore(120);
    ts.lensLit[ev.id] = true;
    if (ts.lensLit.A1 && ts.lensLit.A2) {
      ts.spinnerValue = Math.min(100, ts.spinnerValue + 25);
      addScore(350);
      emitLabel('label.spinnerBoost', 350, 380, 360);
      ts.lensLit.A1 = false;
      ts.lensLit.A2 = false;
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'astrolabe') {
    addScore(160);
    const dt = game.world.dropTargets;
    if (dt.T1 && dt.T2 && dt.T3) {
      addScore(500);
      ts.dropResetTimer = 0.7;
      emitLabel('label.astrolabeBonus', 500, 120, 540);
    }
  }
}
