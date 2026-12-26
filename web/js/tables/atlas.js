// Table 3: Star Atlas (nl: Sterrenatlas)
// Theme: Old observatory, indigo night, antique brass and warm parchment.
// Signature mechanic: The Telescope (scoop holds ball while brass aiming arrow sweeps slowly;
// pressing either flipper fires the ball in the arrow's direction) + Constellation chart
// (each completed orbit draws 1 line of a 5-line constellation; 5 = big bonus + next pattern).
// Fastest table: longer sweeping orbit and a brass spinner on the left orbit entrance.

import { buildTableGeo, sampleCubic } from './common.js';
import { STEP } from '../physics.js';

function makeOrreryRampPts() {
  // Entrance at [194, 404] (clean shot from right flipper OR aimed from the Telescope!),
  // sweeps up and around the observatory dome to exit down the right wireform into right inlane [418, 728].
  const up = sampleCubic([194, 404], [200, 255], [232, 132], [326, 146], 14);
  const down = sampleCubic([326, 146], [428, 162], [428, 445], [418, 728], 16);
  return [...up, ...down.slice(1)];
}

// Original 5-line star constellation patterns etched into the center playfield chart
export const CONSTELLATIONS = Object.freeze([
  {
    nameKey: 'constellation.compass',
    stars: [
      [254, 520],
      [296, 560],
      [254, 622],
      [212, 560],
      [254, 482],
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
      [218, 502],
      [290, 502],
      [254, 560],
      [218, 618],
      [290, 618],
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
      [204, 578],
      [224, 522],
      [254, 558],
      [284, 522],
      [304, 578],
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
  fieldImg: 'img/field-atlas.webp',
  gravityMult: 1.06, // fastest table
  bumperKick: 840,
  slingKick: 950,
  palette: {
    bgTop: '#10142b',
    bgMid: '#1a2146',
    bgBot: '#121734',
    vignette: 'rgba(8, 10, 24, 0.56)',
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
    accentSoft: 'rgba(212, 175, 99, 0.24)',
    warmGlow: '#f7e6b8',
    targetLit: '#f2d388',
    targetOff: '#4f4b68',
    slingFill: '#222a54',
    apron: '#141936',
    flipper: '#efe5cc',
    flipperRubber: '#b88c3e',
    waterLine: 'rgba(155, 183, 224, 0.14)',
  },
  spec: {
    walls: [
      { a: [136, 224], b: [142, 286], kind: 'guide', t: 5.5, e: 0.48 },
      { a: [388, 232], b: [392, 296], kind: 'guide', t: 5.5, e: 0.48 },
    ],
    posts: [
      [136, 224, 7],
      [142, 286, 7],
      [388, 232, 7],
      [392, 296, 7],
      [230, 404, 7.5],
    ],
    bumpers: [
      { x: 256, y: 300, r: 24, kick: 840 },
      { x: 332, y: 334, r: 24, kick: 840 },
    ],
    standTargets: [
      // Flush along right wall below orbit exit so right orbit lane stays wide open
      { id: 'A1', bank: 'lens', a: [474, 368], b: [471, 404] },
      { id: 'A2', bank: 'lens', a: [470, 412], b: [467, 448] },
    ],
    dropTargets: [
      { id: 'T1', bank: 'astrolabe', a: [48, 492], b: [56, 526] },
      { id: 'T2', bank: 'astrolabe', a: [58, 534], b: [66, 568] },
      { id: 'T3', bank: 'astrolabe', a: [68, 576], b: [76, 610] },
    ],
    scoops: [
      {
        id: 'telescope',
        x: 392,
        y: 506,
        r: 22,
        holdTime: 6.0, // waits for player flipper press; safety auto-fire after 6 s
        aimMin: -2.76, // sweeps from Orrery Ramp (-2.70) across spinner orbit (-2.32) to upper bumpers (-1.78)
        aimMax: -1.78,
        fireSpeed: 1260,
      },
    ],
    spinners: [
      { id: 'orbitSpinner', x0: 32, x1: 102, y: 416 },
    ],
    ramps: [
      {
        id: 'orreryRamp',
        pts: makeOrreryRampPts(),
        halfWidth: 22,
        apex: 0.42,
        minSpeed: 330,
        returnSpeed: 600,
        exitVx: 0,
        exitVy: 360,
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

  // Spin down mechanical brass spinner and award ticks per half-turn
  if (Math.abs(ts.spinnerVel) > 0.2) {
    const prevHalf = Math.floor(ts.spinnerAngle / Math.PI);
    ts.spinnerAngle += ts.spinnerVel * STEP;
    const nextHalf = Math.floor(ts.spinnerAngle / Math.PI);
    if (nextHalf !== prevHalf) {
      game.addScore(ts.spinnerValue);
      events.push({ kind: 'spinnerTick', x: 67, y: 416 });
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
    if (ts.constellationLines >= 5) {
      // Constellation Complete!
      const bonus = 2000 + ts.constellationsCompleted * 500;
      addScore(bonus);
      ts.constellationsCompleted++;
      ts.constellationLines = 0;
      ts.constellationIndex = (ts.constellationIndex + 1) % CONSTELLATIONS.length;
      emitLabel('label.constellationDone', bonus, 254, 280);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(350);
      emitLabel('label.starLine', 350, 254, 175);
      game.frameEvents.push({ kind: 'chime', step: ts.constellationLines });
    }
  } else if (ev.kind === 'ramp' && ev.id === 'orreryRamp') {
    addScore(500);
    emitLabel('label.orreryRamp', 500, 254, 290);
    game.frameEvents.push({ kind: 'chime', step: 3 });
  } else if (ev.kind === 'target' && ev.bank === 'lens') {
    addScore(150);
    ts.lensLit[ev.id] = true;
    if (ts.lensLit.A1 && ts.lensLit.A2) {
      ts.spinnerValue = Math.min(100, ts.spinnerValue + 25);
      addScore(450);
      emitLabel('label.spinnerBoost', 450, 380, 360);
      ts.lensLit.A1 = false;
      ts.lensLit.A2 = false;
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'astrolabe') {
    addScore(200);
    const dt = game.world.dropTargets;
    if (dt.T1 && dt.T2 && dt.T3) {
      addScore(650);
      ts.dropResetTimer = 0.7;
      emitLabel('label.astrolabeBonus', 650, 120, 540);
    }
  }
}
