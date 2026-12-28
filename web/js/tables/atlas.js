// Table 3: Star Atlas (nl: Sterrenatlas)
// Theme: Old observatory, indigo night, antique brass and warm parchment.
// Signature mechanic: The Telescope (scoop holds ball while brass aiming arrow sweeps slowly;
// pressing either flipper fires the ball in the arrow's direction and arms Telescope Jackpot) +
// Constellation chart (5 orbits complete a Constellation for the growing Star Jackpot).
// Unique layout: Upper-right top-lane block, ONE left hairpin Orrery Ramp + ONE short steep right
// Comet Ramp, r~200 long orbit with brass spinner, and staggered side target banks.

import { buildTableGeo, sampleCubic, sampleArc } from './common.js';
import { STEP, ARCH } from '../physics.js';

function makeOrreryRampPts() {
  // Left-center hairpin Orrery Ramp (kept as Star Atlas's single hairpin):
  // Enters at [188, 396] (cleanly clear of Telescope at (254, 530) AND leaves late-timing left orbit wide open!),
  // rises to [160, 188], turns on constant-radius R=40 arc, and returns to left inlane [92, 690].
  const up = sampleCubic([188, 396], [176, 314], [160, 246], [160, 188], 10);
  const arc = sampleArc(120, 188, 40, 0, -Math.PI, 14);
  const down = sampleCubic([80, 188], [82, 362], [88, 535], [92, 690], 12);
  return [...up, ...arc.slice(1), ...down.slice(1)];
}

function makeCometRampPts() {
  // Short steep right-side Comet Ramp (distinct compact shape, ~6% of playfield):
  // Enters at [318, 412] (mid-timing shot from left flipper OR Telescope, leaving late-timing right orbit wide open!),
  // climbs steeply up-right to [390, 280], hooks tightly over [432, 310], and zips briskly straight into the right inlane [418, 654].
  const up = sampleCubic([318, 412], [340, 356], [364, 310], [390, 280], 9);
  const hook = sampleCubic([390, 280], [416, 258], [438, 280], [434, 332], 10);
  const down = sampleCubic([434, 332], [428, 444], [422, 550], [418, 654], 10);
  return [...up, ...hook.slice(1), ...down.slice(1)];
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
  skillBands: Object.freeze([
    Object.freeze([0.15, 0.36]), // lane 2 (right)
    Object.freeze([0.37, 0.58]), // lane 1 (middle)
    Object.freeze([0.59, 0.80]), // lane 0 (left)
  ]),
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
    // Upper-right shifted top-lane block (leaves extra clearance to left orbit arc)
    topLanes: {
      xs: [192, 240, 288, 344],
      y0s: [128, 140, 152, 164],
      y1: 196,
      sensorY: 176,
    },
    // Precision snappy strong flippers (fast 25 ms stroke, steepest rest angle among classics, 54.9 u resting gap, 30.0 u horizGap)
    flippers: { pivotX: 152.0, pivotY: 866, len: 87.0, rest: 0.542, up: -0.37, omegaUp: 43, alphaUp: 7600, transfer: 0.486 },
    // Longest straight inlanes, >= 31 u outlane channel (63.2 - 2.8 - 28 = 32.4 u; post 31.6 u), tall steep slings, dedicated left kickback lane
    inlane: { topY: 620, midY: 792, endX: 143.0, endY: 848, curved: false, outX: 62.6, guideT: 2.8, postR: 3.6, postE: 0.20 },
    sling: { a: [118, 634], b: [118, 750], c: [165.0, 778], upTilt: 0.80, rounded: false },
    apron: { leftPts: [[22, 836], [116, 898], [184, 980]], leftKickbackLane: true },
    // True LONG orbit lane: funnelled left entry + inner wall arc r ~ 200 concentric with top arch + angled outer-wall deflectors
    walls: [
      { a: [110, 356], b: [80, 274], kind: 'guide', t: 5.5, e: 0.32, mu: 0.005 },
      { a: [434, 210], b: [426, 294], kind: 'guide', t: 5.5, e: 0.32, mu: 0.005 },
      { a: [22, 526], b: [51.0, 558], kind: 'guide', t: 4, e: 0.30 },
      { a: [51.0, 558], b: [22, 606], kind: 'guide', t: 4, e: 0.54 },
      { a: [486, 526], b: [457.0, 558], kind: 'guide', t: 4, e: 0.30 },
      { a: [457.0, 558], b: [486, 606], kind: 'guide', t: 4, e: 0.54 },
    ],
    curves: [
      // Left inner orbit arc r = 200 around ARCH(280, 274), stopping at 216 deg (118.2, 156.4) for >= 42 u clearance
      { pts: sampleArc(ARCH.cx, ARCH.cy, 200, Math.PI, Math.PI * 1.20, 12), t: 5.5, e: 0.22, mu: 0.004 },
      // Right inner orbit arc curving cleanly into the right orbit wall (434, 210)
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
    // Lens stand-up targets on right wall, cleanly clear of right outlane kickback (y <= 500)
    standTargets: [
      { id: 'A1', bank: 'lens', a: [468, 420], b: [474, 456] },
      { id: 'A2', bank: 'lens', a: [470, 464], b: [476, 500] },
    ],
    // Astrolabe drop targets positioned HIGHER on the left wall
    dropTargets: [
      { id: 'T1', bank: 'astrolabe', a: [40, 412], b: [34, 446] },
      { id: 'T2', bank: 'astrolabe', a: [38, 454], b: [32, 488] },
      { id: 'T3', bank: 'astrolabe', a: [36, 496], b: [30, 530] },
    ],
    // Telescope scoop centered symmetrically (high enough to clear Orrery & Comet ramps while reachable from BOTH flippers!)
    scoops: [
      {
        id: 'telescope',
        x: 254,
        y: 542,
        r: 22,
        holdTime: 6.0, // waits for player flipper press; safety auto-fire after 6 s
        aimMin: -2.48, // sweeps across Orrery Ramp, upper observatory, and short steep Comet Ramp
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
        halfWidth: 20,
        apex: 0.34,
        minSpeed: 270,
        returnSpeed: 600,
        exitVx: 0,
        exitVy: 360,
      },
      {
        id: 'cometRamp',
        pts: makeCometRampPts(),
        halfWidth: 21,
        apex: 0.38,
        minSpeed: 270,
        returnSpeed: 680, // faster short steep ramp feeding cleanly into right inlane!
        exitVx: 0,
        exitVy: 380,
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
    constellationLines: 0, // 0..5; reaching 5 awards Star Jackpot + starts next pattern
    constellationsCompleted: 0,
    jackpotValue: 1950, // Observatory Star Jackpot: grows with Telescope shots & constellations
    jackpotsScored: 0,
    telescopeJackpotTimer: 0, // 6 s window after firing Telescope where either ramp awards Telescope Jackpot
    telescopeActive: false,
    telescopeBallId: null,
    telescopeAngle: -2.28,
    telescopePhase: 0,
    telescopeAutoTimer: 0,
    telescopeFiredCount: 0,
    spinnerAngle: 0,
    spinnerVel: 0,
    spinnerValue: 16,
    lensLit: { A1: false, A2: false },
    dropResetTimer: 0,
    cometGateLit: false, // earned outlane "comet" gate lit by completing a constellation line
    cometGateTimer: 0,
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
  ball.scoopCool = game.world.time + 1.25;
  ball.x = sc.x + cx * (sc.r + 6);
  ball.y = sc.y + cy * (sc.r + 6);
  ball.vx = cx * sc.fireSpeed;
  ball.vy = cy * sc.fireSpeed;
  ts.telescopeFiredCount++;
  ts.jackpotValue = Math.min(6600, ts.jackpotValue + 250);
  ts.telescopeJackpotTimer = 6.0;
  const fireEv = { kind: 'telescopeFire', angle: ang, x: sc.x, y: sc.y };
  events.push(fireEv);
  game.notifyMissionEvent(fireEv);
}

export function stepAtlasTable(game, events, input) {
  const ts = game.tableState;

  if (ts.telescopeJackpotTimer > 0) {
    ts.telescopeJackpotTimer = Math.max(0, ts.telescopeJackpotTimer - STEP);
  }
  if (ts.cometGateTimer > 0) {
    ts.cometGateTimer = Math.max(0, ts.cometGateTimer - STEP);
    if (ts.cometGateTimer === 0) ts.cometGateLit = false;
  }

  // Sync earned outlane comet gate to physics world (Classic mode; saves whichever outlane is entered first, once)
  game.world.outlaneSaveY = 762;
  const gateActive = !game.world.outlaneSaver && ts.cometGateLit;
  game.world.outlaneSaveLeft = gateActive;
  game.world.outlaneSaveRight = gateActive;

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
        // When tilted, eject angled down-left with re-capture cooldown (no loops)
        const ball = game.world.balls.find((b) => b.id === ts.telescopeBallId);
        ts.telescopeActive = false;
        ts.telescopeBallId = null;
        delete game.world.scoopBusy[sc.id];
        if (ball) {
          ball.scoopId = null;
          ball.scoopCool = game.world.time + 1.25;
          ball.x = sc.x - 18;
          ball.y = sc.y + sc.r + 6;
          ball.vx = -180;
          ball.vy = 280;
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
    addScore(46);
  } else if (ev.kind === 'sling') {
    addScore(22);
  } else if (ev.kind === 'outlaneSave' && ev.earned) {
    ts.cometGateLit = false;
    ts.cometGateTimer = 0;
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
    addScore(100);
    emitLabel('label.cometGate', 100, ev.side === 'left' ? 110 : 398, 740);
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
    addScore(150);
    emitLabel('label.telescopeReady', 150, ev.x - 20, ev.y - 28);
  } else if (ev.kind === 'orbit') {
    ts.constellationLines++;
    ts.cometGateLit = true; // completing a constellation line lights the outlane comet gate briefly (one use)
    ts.cometGateTimer = 2.2;
    if (ts.constellationLines >= 5) {
      // Constellation Complete -> Observatory Star Jackpot!
      const jackpot = ts.jackpotValue;
      addScore(jackpot);
      ts.constellationsCompleted++;
      ts.jackpotsScored++;
      ts.constellationLines = 0;
      ts.constellationIndex = (ts.constellationIndex + 1) % CONSTELLATIONS.length;
      ts.jackpotValue = 1750 + ts.jackpotsScored * 260;
      emitLabel('label.starJackpot', jackpot, 254, 280, true);
      game.frameEvents.push({ kind: 'jackpot' });
      game.awardExtraBallEligible();
    } else {
      addScore(230);
      emitLabel('label.starLine', 230, 254, 175);
      game.frameEvents.push({ kind: 'chime', step: ts.constellationLines });
    }
  } else if (ev.kind === 'ramp' && (ev.id === 'orreryRamp' || ev.id === 'cometRamp')) {
    if (ts.telescopeJackpotTimer > 0) {
      const pts = Math.round(ts.jackpotValue * 0.52);
      ts.telescopeJackpotTimer = 0;
      ts.jackpotsScored++;
      addScore(pts);
      emitLabel('label.telescopeJackpot', pts, 254, 290, true);
      game.frameEvents.push({ kind: 'jackpot' });
    } else if (ev.id === 'orreryRamp') {
      addScore(320);
      emitLabel('label.orreryRamp', 320, 170, 290);
      game.frameEvents.push({ kind: 'chime', step: 3 });
    } else {
      addScore(355);
      emitLabel('label.cometRamp', 355, 350, 290);
      game.frameEvents.push({ kind: 'chime', step: 3 });
    }
  } else if (ev.kind === 'target' && ev.bank === 'lens') {
    addScore(84);
    ts.lensLit[ev.id] = true;
    if (ts.lensLit.A1 && ts.lensLit.A2) {
      ts.spinnerValue = Math.min(62, ts.spinnerValue + 12);
      addScore(230);
      emitLabel('label.spinnerBoost', 230, 380, 540);
      ts.lensLit.A1 = false;
      ts.lensLit.A2 = false;
    }
  } else if (ev.kind === 'dropTarget' && ev.bank === 'astrolabe') {
    addScore(110);
    const dt = game.world.dropTargets;
    if (dt.T1 && dt.T2 && dt.T3) {
      addScore(320);
      ts.dropResetTimer = 0.7;
      emitLabel('label.astrolabeBonus', 320, 120, 470);
    }
  }
}
