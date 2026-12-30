// Shared playfield geometry builders used by all three tables (pure, no DOM).
// Builds outer walls, top arch, shooter lane, one-way gate, inlanes, outlanes,
// slingshots, top rollover lanes, and elevated ramp corridors (layer 1).

import {
  STEP,
  W,
  H,
  XL,
  XR,
  LANE_X,
  XC,
  ARCH,
  WALL_T,
  PIVOTS,
  FLIP_LEN,
  FLIP_REST,
  FLIP_UP,
  FLIP_R0,
  FLIP_R1,
  FLIP_OMEGA_UP,
  FLIP_ALPHA_UP,
  FLIP_OMEGA_DOWN,
  FLIP_ALPHA_DOWN,
  FLIP_TRANSFER,
  OUT_GUIDE_X,
  mirrorX,
  mirrorPt,
} from '../physics.js';

export const SLING_LEFT = Object.freeze({
  a: Object.freeze([112, 658]),
  b: Object.freeze([112, 748]),
  c: Object.freeze([164, 782]),
});
export const SLING_UP_TILT = 0.36; // radians tilted upward from face normal

export const LANE_GUIDES_X = Object.freeze([178, 228, 278, 328]);
export const LANE_GUIDE_Y0S = Object.freeze([150, 162, 174, 186]);
export const LANE_GUIDE_Y0 = 150;
export const LANE_GUIDE_Y1 = 222;
export const LANE_SENSOR_Y = 202;

/** Arch polyline points from left wall (pi) over top (1.5*pi) to right wall (2*pi). */
export function archPoints(steps = 32, arch = ARCH) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (Math.PI * i) / steps;
    pts.push([arch.cx + arch.r * Math.cos(a), arch.cy + arch.r * Math.sin(a)]);
  }
  return pts;
}

/**
 * Build a smooth elevated ramp corridor (layer 1) from a centerline polyline `pts`.
 * Generates left and right offset guide rails so the ball rolls physically inside
 * its own elevated collision layer without touching playfield objects below.
 */
export function buildRamp({
  id,
  pts,
  halfWidth = 22,
  apex = 0.45,
  minSpeed = 340,
  returnSpeed = 560,
  exitVx = 0,
  exitVy = 320,
}) {
  // Compute cumulative arc length
  const cumLen = [0];
  for (let i = 1; i < pts.length; i++) {
    cumLen.push(cumLen[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const totalLen = cumLen[cumLen.length - 1];

  // Compute smooth unit normals at each centerline vertex
  const leftRail = [];
  const rightRail = [];
  for (let i = 0; i < pts.length; i++) {
    let tx = 0;
    let ty = 0;
    if (i > 0) {
      const dx = pts[i][0] - pts[i - 1][0];
      const dy = pts[i][1] - pts[i - 1][1];
      const len = Math.hypot(dx, dy) || 1;
      tx += dx / len;
      ty += dy / len;
    }
    if (i < pts.length - 1) {
      const dx = pts[i + 1][0] - pts[i][0];
      const dy = pts[i + 1][1] - pts[i][1];
      const len = Math.hypot(dx, dy) || 1;
      tx += dx / len;
      ty += dy / len;
    }
    const tlen = Math.hypot(tx, ty) || 1;
    tx /= tlen;
    ty /= tlen;
    // Left normal (-ty, tx), right normal (ty, -tx)
    const nx = -ty;
    const ny = tx;
    leftRail.push([pts[i][0] + nx * halfWidth, pts[i][1] + ny * halfWidth]);
    rightRail.push([pts[i][0] - nx * halfWidth, pts[i][1] - ny * halfWidth]);
  }

  // Build collision segments for both rails (thickness 5)
  const segs = [];
  for (let i = 0; i < leftRail.length - 1; i++) {
    segs.push({ a: leftRail[i], b: leftRail[i + 1], t: 5, e: 0.2, kind: 'rampRail', id: `${id}-L${i}` });
    segs.push({ a: rightRail[i], b: rightRail[i + 1], t: 5, e: 0.2, kind: 'rampRail', id: `${id}-R${i}` });
  }

  // Entrance sensor line across the mouth at pts[0]
  const p0 = pts[0];
  const entry = {
    x0: p0[0] - halfWidth,
    x1: p0[0] + halfWidth,
    y: p0[1],
  };

  return {
    id,
    pts,
    leftRail,
    rightRail,
    cumLen,
    totalLen,
    halfWidth,
    apex,
    minSpeed,
    returnSpeed,
    exitVx,
    exitVy,
    entry,
    segs,
  };
}

/** Sample a cubic Bezier curve into a polyline for clean curved ramps and guides. */
export function sampleCubic(p0, p1, p2, p3, steps = 14) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    out.push([x, y]);
  }
  return out;
}

/** Sample a circular arc from angle a0 to a1 (radians) into a smooth polyline. */
export function sampleArc(cx, cy, r, a0, a1, steps = 12) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
}

/**
 * Build the base playfield geometry shared by all tables, then merge table-specific
 * lower-half dimensions (inlane length, slingshot profile), curved walls, bumpers,
 * targets, drop targets, scoops, spinners, and ramps.
 */
export function buildTableGeo(spec) {
  const segs = [];
  const circles = [];
  const curves = [];

  const addSeg = (a, b, kind = 'wall', extra = {}) => {
    segs.push({
      a,
      b,
      t: WALL_T,
      e: 0.48,
      mu: 0.02,
      kind,
      id: `${kind}-${segs.length}`,
      ...extra,
    });
  };

  // 1. Outer left wall -> per-table open apron drain slope -> drain chute
  const apronLeft = spec.apron && spec.apron.leftPts ? spec.apron.leftPts : [[XL, 850], [176, 980]];
  const apronRight = spec.apron && spec.apron.rightPts ? spec.apron.rightPts : apronLeft.map(mirrorPt);
  const leftStartY = apronLeft[0][1];
  const leftDrainX = apronLeft[apronLeft.length - 1][0];
  const leftDrainY = apronLeft[apronLeft.length - 1][1];
  const rightStartY = apronRight[0][1];
  const rightDrainX = apronRight[apronRight.length - 1][0];
  const rightDrainY = apronRight[apronRight.length - 1][1];

  addSeg([XL, leftStartY], [XL, ARCH.cy], 'wall');
  for (let i = 0; i < apronLeft.length - 1; i++) {
    addSeg(apronLeft[i], apronLeft[i + 1], 'apron', { e: 0.3, fromCurve: apronLeft.length > 3 });
  }
  addSeg([leftDrainX, leftDrainY], [leftDrainX, H + 40], 'apron', { e: 0.25 });

  // 2. Top arch (left wall over top to right shooter wall) — smooth hugging curve for clean orbits & skill shots
  const arch = archPoints(64);
  for (let i = 0; i < arch.length - 1; i++) {
    addSeg(arch[i], arch[i + 1], 'arch', { e: 0.04, mu: 0.002 });
  }

  // 3. Outer right wall (shooter lane outer side)
  addSeg([XR, ARCH.cy], [XR, H + 40], 'wall');

  // 4. Shooter lane inner divider (right wall of playfield) + open right apron drain slope
  addSeg([LANE_X, 236], [LANE_X, rightStartY], 'wall');
  for (let i = 0; i < apronRight.length - 1; i++) {
    addSeg(apronRight[i], apronRight[i + 1], 'apron', { e: 0.3, fromCurve: apronRight.length > 3 });
  }
  addSeg([rightDrainX, rightDrainY], [rightDrainX, H + 40], 'apron', { e: 0.25 });
  // Keep shooter lane separated all the way down behind right apron
  addSeg([LANE_X, rightStartY], [LANE_X, H + 40], 'wall');
  // Rounded post at top of shooter divider
  circles.push({ x: LANE_X, y: 236, r: WALL_T + 1, e: 0.45, kind: 'post', id: 'lane-top-post' });

  // 5. One-way gate closing the shooter lane once ball enters the field
  // Meets arch at y=198 -> x = 280 + sqrt(258^2 - 76^2) = 526.5
  const gate = {
    a: [526.5, 198],
    b: [LANE_X, 236],
    t: WALL_T,
    e: 0.32,
    mu: 0.01,
    kind: 'gate',
    id: 'shooter-gate',
  };

  // 6. Lower playfield (per-table distinct inlane length/curve, optional left/right asymmetry, slingshot angle & shape)
  const inlBase = {
    topY: 690,
    midY: 813,
    endX: 137,
    endY: 850,
    curved: false,
    ...(spec.inlane || {}),
  };
  const slBase = {
    a: SLING_LEFT.a,
    b: SLING_LEFT.b,
    c: SLING_LEFT.c,
    upTilt: SLING_UP_TILT,
    rounded: false,
    ...(spec.sling || {}),
  };

  const slings = [];
  const inlanesBySide = {};
  for (const side of ['left', 'right']) {
    const m = side === 'left' ? (p) => p : mirrorPt;
    const inl = inlBase[side] ? { ...inlBase, ...inlBase[side] } : inlBase;
    const slSpec = slBase[side] ? { ...slBase, ...slBase[side] } : slBase;
    inlanesBySide[side] = {
      topY: inl.topY,
      midY: inl.midY,
      endX: inl.endX,
      endY: inl.endY,
      curved: !!inl.curved,
      outX: inl.outX ?? OUT_GUIDE_X,
    };

    // Outlane divider post & inlane feed rail: narrow outlane (x~60-61, uniform t so zero pinch at dMid)
    // and low-e post (~0.34); feeds ball smoothly onto flipper at t~0.1 with >= 4 u gap to pivot
    const outX = inl.outX ?? OUT_GUIDE_X;
    const guideT = inl.guideT ?? 3.0;
    const dTop = m([outX, inl.topY]);
    const dMid = m([outX, inl.midY]);
    const dEnd = m([inl.endX, inl.endY]);
    if (inl.curved) {
      const bendStart = m([outX, inl.midY - 22]);
      const bendEnd = m([outX + 28, inl.midY + 14]);
      addSeg(dTop, bendStart, 'guide', { t: guideT, e: 0.30 });
      const elbow = sampleCubic(
        bendStart,
        m([outX, inl.midY + 2]),
        m([outX + 10, inl.midY + 8]),
        bendEnd,
        6,
      );
      for (let i = 0; i < elbow.length - 1; i++) {
        addSeg(elbow[i], elbow[i + 1], 'guide', { t: guideT, e: 0.16, mu: 0.025, fromCurve: true });
      }
      addSeg(bendEnd, dEnd, 'inlane', { t: guideT, e: 0.14, mu: 0.03 });
      curves.push({ pts: [dTop, ...elbow, dEnd], t: guideT, kind: 'inlaneCurve' });
    } else {
      addSeg(dTop, dMid, 'guide', { t: guideT, e: 0.34 });
      addSeg(dMid, dEnd, 'inlane', { t: guideT, e: 0.14, mu: 0.03 });
    }
    circles.push({
      x: dTop[0],
      y: dTop[1],
      r: inl.postR ?? 4.0,
      e: inl.postE ?? 0.34,
      kind: 'post',
      id: `outpost-${side}`,
    });

    // Slingshot: passive sides a-b and b-c, active kicking face a-c
    const sa = m(slSpec.a);
    const sb = m(slSpec.b);
    const sc = m(slSpec.c);
    if (slSpec.rounded) {
      // Soft rounded elbow on outer slingshot corner
      const abMid = m([slSpec.b[0], slSpec.b[1] - 14]);
      const bcMid = m([slSpec.b[0] + 16, slSpec.b[1] + 9]);
      addSeg(sa, abMid, 'slingWall', { t: 5.5, e: 0.48 });
      const sCurve = sampleCubic(abMid, sb, sb, bcMid, 5);
      for (let i = 0; i < sCurve.length - 1; i++) {
        addSeg(sCurve[i], sCurve[i + 1], 'slingWall', { t: 5.5, e: 0.46, fromCurve: true });
      }
      addSeg(bcMid, sc, 'slingWall', { t: 5.5, e: 0.44 });
    } else {
      addSeg(sa, sb, 'slingWall', { t: 5, e: 0.52 });
      addSeg(sb, sc, 'slingWall', { t: 5, e: 0.45 });
    }

    // Kicker face normal pointing inward and tilted slightly upward
    const len = Math.hypot(sc[0] - sa[0], sc[1] - sa[1]);
    const dir = side === 'left' ? 1 : -1;
    const baseNx = Math.abs(sc[1] - sa[1]) / len;
    const baseNy = -Math.abs(sc[0] - sa[0]) / len;
    const ang = Math.atan2(-baseNy, baseNx) + slSpec.upTilt;
    const kick = [dir * Math.cos(ang), -Math.sin(ang)];
    addSeg(sa, sc, 'kicker', { t: 5.5, e: 0.55, side, kick, id: `sling-${side}` });

    // Rounded rubber posts at slingshot corners (low e at sling-top to prevent unfair outlane bounces)
    const postR = slSpec.rounded ? 7.5 : 6.5;
    circles.push({ x: sa[0], y: sa[1], r: postR, e: 0.34, kind: 'post', id: `sling-top-${side}` });
    circles.push({ x: sc[0], y: sc[1], r: postR, e: 0.45, kind: 'post', id: `sling-bot-${side}` });
    slings.push({ side, a: sa, b: sb, c: sc, rounded: !!slSpec.rounded });
  }

  // 7. Top rollover lane guides (per-table configurable block position; staggered tops prevent skips)
  const tl = spec.topLanes || {};
  const guideXs = tl.xs || LANE_GUIDES_X;
  const guideY0s = tl.y0s || LANE_GUIDE_Y0S;
  const guideY1 = tl.y1 ?? LANE_GUIDE_Y1;
  const sensorY = tl.sensorY ?? LANE_SENSOR_Y;
  const lanes = [];
  for (let i = 0; i < guideXs.length; i++) {
    const gx = guideXs[i];
    const gy0 = guideY0s[i];
    addSeg([gx, gy0], [gx, guideY1], 'laneGuide', { t: 4.0, e: 0.12 });
    circles.push({ x: gx, y: gy0, r: 3.5, e: 0.02, kind: 'post', id: `lane-top-${i}` });
    circles.push({ x: gx, y: guideY1, r: 4.5, e: 0.35, kind: 'post', id: `lane-bot-${i}` });
  }
  for (let i = 0; i < guideXs.length - 1; i++) {
    lanes.push({
      index: i,
      coolId: `lane-${i}`,
      x0: guideXs[i] + 5,
      x1: guideXs[i + 1] - 5,
      y: sensorY,
    });
  }

  // 8. Table-specific guide walls, curved rubber arcs & posts
  for (const w of spec.walls || []) {
    addSeg(w.a, w.b, w.kind || 'guide', { t: w.t ?? 5.5, e: w.e ?? 0.5, mu: w.mu ?? 0.02 });
  }
  for (const cv of spec.curves || []) {
    const pts = cv.pts;
    const t = cv.t ?? 6;
    const e = cv.e ?? 0.45;
    const mu = cv.mu ?? 0.015;
    const kind = cv.kind || 'curvedWall';
    for (let i = 0; i < pts.length - 1; i++) {
      addSeg(pts[i], pts[i + 1], kind, { t, e, mu, fromCurve: true });
    }
    curves.push({ pts, t, kind });
  }
  if (apronLeft.length > 3) curves.push({ pts: apronLeft, t: WALL_T, kind: 'apron' });
  if (apronRight.length > 3) curves.push({ pts: apronRight, t: WALL_T, kind: 'apron' });
  for (const p of spec.posts || []) {
    if (Array.isArray(p)) {
      circles.push({
        x: p[0],
        y: p[1],
        r: p[2] ?? 8,
        e: p[3] ?? 0.62,
        kind: 'post',
        id: p[4] || `tpost-${circles.length}`,
      });
    } else {
      circles.push({
        x: p.x,
        y: p.y,
        r: p.r ?? 8,
        e: p.e ?? 0.62,
        kind: 'post',
        dynamic: !!p.dynamic,
        id: p.id || `tpost-${circles.length}`,
      });
    }
  }

  // 8b. Circular targets (e.g., Moby-Dick's Doubloon on the mainmast)
  for (const tc of spec.targetCircles || []) {
    circles.push({
      x: tc.x,
      y: tc.y,
      r: tc.r ?? 14,
      e: tc.e ?? 0.52,
      kind: 'targetCircle',
      targetId: tc.id,
      bank: tc.bank,
      id: `tc-${tc.id}`,
    });
  }

  // 9. Pop bumpers
  for (let i = 0; i < (spec.bumpers || []).length; i++) {
    const bp = spec.bumpers[i];
    circles.push({
      x: bp.x,
      y: bp.y,
      r: bp.r,
      e: bp.e ?? 0.65,
      kick: bp.kick,
      kind: 'bumper',
      index: i,
      id: `bumper-${i}`,
    });
  }

  // 10. Stand-up targets
  const standTargets = [];
  for (const tg of spec.standTargets || []) {
    addSeg(tg.a, tg.b, 'standTarget', {
      t: 6,
      e: 0.55,
      targetId: tg.id,
      bank: tg.bank,
      id: `st-${tg.id}`,
    });
    standTargets.push(tg);
  }

  // 11. Drop targets (collidable while false in world.dropTargets)
  const dropTargets = [];
  for (const dt of spec.dropTargets || []) {
    addSeg(dt.a, dt.b, 'dropTarget', {
      t: 6,
      e: 0.5,
      targetId: dt.id,
      bank: dt.bank,
      id: `dt-${dt.id}`,
    });
    dropTargets.push(dt);
  }

  // 12. Ramps (each with its own layer 1 collision segments)
  const ramps = (spec.ramps || []).map(buildRamp);
  const rampsById = Object.create(null);
  for (const r of ramps) rampsById[r.id] = r;

  const spinners = (spec.spinners || []).map((sp) => ({
    ...sp,
    coolId: `spinner-${sp.id}`,
  }));

  const rollovers = (spec.rollovers || []).map((rv) => ({
    ...rv,
    coolId: `rollover-${rv.id}`,
  }));

  const fSpecRaw = spec.flippers || {};
  const flipPivotX = fSpecRaw.pivotX ?? PIVOTS.left.x;
  const flipPivotY = fSpecRaw.pivotY ?? PIVOTS.left.y;
  const flipOmegaUp = fSpecRaw.omegaUp ?? FLIP_OMEGA_UP;
  const flipAlphaUp = fSpecRaw.alphaUp ?? Math.round(FLIP_ALPHA_UP * (flipOmegaUp / FLIP_OMEGA_UP));
  const flipOmegaDown = fSpecRaw.omegaDown ?? FLIP_OMEGA_DOWN;
  const flipAlphaDown = fSpecRaw.alphaDown ?? FLIP_ALPHA_DOWN;
  const flipTransfer = fSpecRaw.transfer ?? FLIP_TRANSFER;
  const flipStrength = Math.round(((flipOmegaUp * flipTransfer) / (FLIP_OMEGA_UP * FLIP_TRANSFER)) * 1000) / 1000;
  const flippers = Object.freeze({
    pivots: Object.freeze({
      left: Object.freeze({ x: flipPivotX, y: flipPivotY }),
      right: Object.freeze({ x: mirrorX(flipPivotX), y: flipPivotY }),
    }),
    len: fSpecRaw.len ?? FLIP_LEN,
    rest: fSpecRaw.rest ?? FLIP_REST,
    up: fSpecRaw.up ?? FLIP_UP,
    omegaUp: flipOmegaUp,
    alphaUp: flipAlphaUp,
    omegaDown: flipOmegaDown,
    alphaDown: flipAlphaDown,
    transfer: flipTransfer,
    strength: flipStrength,
  });

  const extraFlippers = Object.freeze(
    (spec.extraFlippers || []).map((ef, idx) => {
      const side = ef.side === 'left' ? 'left' : 'right';
      const dir = ef.dir ?? (side === 'left' ? 1 : -1);
      const length = ef.length ?? ef.len ?? 64;
      const rest = ef.rest ?? FLIP_REST;
      const up = ef.up ?? FLIP_UP;
      const strength = ef.strength ?? 1.0;
      const rootStr = Math.sqrt(Math.max(0.25, strength));
      const omegaUp = ef.omegaUp ?? FLIP_OMEGA_UP * rootStr;
      const alphaUp = ef.alphaUp ?? Math.round(FLIP_ALPHA_UP * (omegaUp / FLIP_OMEGA_UP));
      const omegaDown = ef.omegaDown ?? FLIP_OMEGA_DOWN;
      const alphaDown = ef.alphaDown ?? FLIP_ALPHA_DOWN;
      const transfer = ef.transfer ?? FLIP_TRANSFER * rootStr;
      return Object.freeze({
        id: ef.id || `extra-${idx}`,
        side,
        dir,
        pivot: Object.freeze({ x: ef.pivot.x, y: ef.pivot.y }),
        length,
        len: length,
        rest,
        up,
        strength,
        omegaUp,
        alphaUp,
        omegaDown,
        alphaDown,
        transfer,
        r0: ef.r0 ?? FLIP_R0 * 0.9,
        r1: ef.r1 ?? FLIP_R1 * 0.9,
      });
    }),
  );

  return {
    segs,
    curves,
    circles,
    gate,
    slings,
    lanes,
    standTargets,
    dropTargets,
    ramps,
    rampsById,
    scoops: spec.scoops || [],
    spinners,
    rollovers,
    arch,
    flippers,
    extraFlippers,
    apronLeft,
    apronRight,
    inlaneLeft: Object.freeze(inlanesBySide.left),
    inlaneRight: Object.freeze(inlanesBySide.right),
    hasLeftKickbackLane: !!(spec.apron && spec.apron.leftKickbackLane),
    hasCentrePost: circles.some((c) => c.id === 'centre-post'),
    outX: inlanesBySide.left.outX,
    outpostY: inlanesBySide.left.topY,
    outpostRightY: inlanesBySide.right.topY,
  };
}

/**
 * Resolve a frozen lower-flipper specification from either an already-built `geo.flippers`
 * or a raw table `spec.flippers` object so mini-boards use IDENTICAL flipper pivots and physics.
 */
function resolveMainFlippers(mainFlippers) {
  if (mainFlippers && mainFlippers.pivots) {
    return mainFlippers;
  }
  const fSpecRaw = mainFlippers || {};
  const flipPivotX = fSpecRaw.pivotX ?? PIVOTS.left.x;
  const flipPivotY = fSpecRaw.pivotY ?? PIVOTS.left.y;
  const flipOmegaUp = fSpecRaw.omegaUp ?? FLIP_OMEGA_UP;
  const flipAlphaUp = fSpecRaw.alphaUp ?? Math.round(FLIP_ALPHA_UP * (flipOmegaUp / FLIP_OMEGA_UP));
  const flipOmegaDown = fSpecRaw.omegaDown ?? FLIP_OMEGA_DOWN;
  const flipAlphaDown = fSpecRaw.alphaDown ?? FLIP_ALPHA_DOWN;
  const flipTransfer = fSpecRaw.transfer ?? FLIP_TRANSFER;
  const flipStrength = Math.round(((flipOmegaUp * flipTransfer) / (FLIP_OMEGA_UP * FLIP_TRANSFER)) * 1000) / 1000;
  return Object.freeze({
    pivots: Object.freeze({
      left: Object.freeze({ x: flipPivotX, y: flipPivotY }),
      right: Object.freeze({ x: mirrorX(flipPivotX), y: flipPivotY }),
    }),
    len: fSpecRaw.len ?? FLIP_LEN,
    rest: fSpecRaw.rest ?? FLIP_REST,
    up: fSpecRaw.up ?? FLIP_UP,
    omegaUp: flipOmegaUp,
    alphaUp: flipAlphaUp,
    omegaDown: flipOmegaDown,
    alphaDown: flipAlphaDown,
    transfer: flipTransfer,
    strength: flipStrength,
  });
}

/**
 * Sibling geometry builder for compact temporary mini-boards ("second boards").
 * - Reuses the main table's EXACT lower flipper spec, pivots, and physics (`mainFlippers`).
 * - Has NO outlanes and NO shooter lane: outer walls funnel cleanly straight into the flippers.
 * - Centre drain stays open (draining ends the mini-board without costing a ball).
 * - Compact arched top strictly inside physics.js ARCH so isOutside() never false-triggers.
 */
export function buildMiniBoardGeo(spec, mainFlippers) {
  const segs = [];
  const circles = [];
  const curves = [];

  const addSeg = (a, b, kind = 'wall', extra = {}) => {
    segs.push({
      a,
      b,
      t: WALL_T,
      e: 0.48,
      mu: 0.02,
      kind,
      id: `${kind}-${segs.length}`,
      ...extra,
    });
  };

  const flippers = resolveMainFlippers(mainFlippers);

  // Compact top arch centered on XC = 254, r = 232 (XL=22 .. LANE_X=486), strictly inside main ARCH!
  const archSpec = spec.arch || {};
  const miniArch = Object.freeze({
    cx: archSpec.cx ?? XC,
    cy: archSpec.cy ?? 320,
    r: archSpec.r ?? (LANE_X - XL) * 0.5, // 232
  });
  const arch = archPoints(64, miniArch);
  for (let i = 0; i < arch.length - 1; i++) {
    addSeg(arch[i], arch[i + 1], 'arch', { e: 0.06, mu: 0.004 });
  }

  // Lower inlane funnel (NO outlanes!): outer walls sweep straight into flipper pivots with >= 4 u gap
  const funnel = spec.funnel || {};
  const startY = funnel.startY ?? 756;
  const endX = funnel.endX ?? Math.round(flippers.pivots.left.x - 9);
  const endY = funnel.endY ?? Math.round(flippers.pivots.left.y - 18);
  const guideT = funnel.guideT ?? 3.2;

  // Left & right vertical outer walls down to funnel start
  addSeg([XL, miniArch.cy], [XL, startY], 'wall');
  addSeg([LANE_X, miniArch.cy], [LANE_X, startY], 'wall');

  // Diagonal no-outlane inlane rails feeding straight onto the two flippers
  addSeg([XL, startY], [endX, endY], 'inlane', { t: guideT, e: 0.14, mu: 0.03 });
  addSeg([LANE_X, startY], [mirrorX(endX), endY], 'inlane', { t: guideT, e: 0.14, mu: 0.03 });

  // Lower apron drain funnel below the inlanes (seals outer lower corners cleanly into centre drain)
  const apronLeft = spec.apron && spec.apron.leftPts
    ? spec.apron.leftPts
    : [[XL, startY], [118, 896], [182, 980]];
  const apronRight = spec.apron && spec.apron.rightPts
    ? spec.apron.rightPts
    : apronLeft.map(mirrorPt);
  for (let i = 0; i < apronLeft.length - 1; i++) {
    addSeg(apronLeft[i], apronLeft[i + 1], 'apron', { e: 0.3, fromCurve: apronLeft.length > 3 });
  }
  addSeg(apronLeft[apronLeft.length - 1], [apronLeft[apronLeft.length - 1][0], H + 40], 'apron', { e: 0.25 });
  for (let i = 0; i < apronRight.length - 1; i++) {
    addSeg(apronRight[i], apronRight[i + 1], 'apron', { e: 0.3, fromCurve: apronRight.length > 3 });
  }
  addSeg(apronRight[apronRight.length - 1], [apronRight[apronRight.length - 1][0], H + 40], 'apron', { e: 0.25 });

  // Optional slingshots
  const slings = [];
  if (spec.sling) {
    const slBase = {
      a: SLING_LEFT.a,
      b: SLING_LEFT.b,
      c: SLING_LEFT.c,
      upTilt: SLING_UP_TILT,
      rounded: false,
      ...spec.sling,
    };
    for (const side of ['left', 'right']) {
      const m = side === 'left' ? (p) => p : mirrorPt;
      const slSpec = slBase[side] ? { ...slBase, ...slBase[side] } : slBase;
      const sa = m(slSpec.a);
      const sb = m(slSpec.b);
      const sc = m(slSpec.c);
      addSeg(sa, sb, 'slingWall', { t: 5, e: 0.50 });
      addSeg(sb, sc, 'slingWall', { t: 5, e: 0.45 });
      const len = Math.hypot(sc[0] - sa[0], sc[1] - sa[1]);
      const dir = side === 'left' ? 1 : -1;
      const baseNx = Math.abs(sc[1] - sa[1]) / len;
      const baseNy = -Math.abs(sc[0] - sa[0]) / len;
      const ang = Math.atan2(-baseNy, baseNx) + slSpec.upTilt;
      const kick = [dir * Math.cos(ang), -Math.sin(ang)];
      addSeg(sa, sc, 'kicker', { t: 5.5, e: 0.55, side, kick, id: `sling-${side}` });
      circles.push({ x: sa[0], y: sa[1], r: 6.5, e: 0.34, kind: 'post', id: `sling-top-${side}` });
      circles.push({ x: sc[0], y: sc[1], r: 6.5, e: 0.45, kind: 'post', id: `sling-bot-${side}` });
      slings.push({ side, a: sa, b: sb, c: sc, rounded: !!slSpec.rounded });
    }
  }

  // Mini-board walls, curves, posts, targetCircles, bumpers, standTargets, dropTargets, ramps, scoops, spinners, rollovers
  for (const w of spec.walls || []) {
    addSeg(w.a, w.b, w.kind || 'guide', { t: w.t ?? 5.5, e: w.e ?? 0.45, mu: w.mu ?? 0.02 });
  }
  for (const cv of spec.curves || []) {
    const pts = cv.pts;
    const t = cv.t ?? 5.5;
    const e = cv.e ?? 0.42;
    const mu = cv.mu ?? 0.015;
    const kind = cv.kind || 'curvedWall';
    for (let i = 0; i < pts.length - 1; i++) {
      addSeg(pts[i], pts[i + 1], kind, { t, e, mu, fromCurve: true });
    }
    curves.push({ pts, t, kind });
  }
  for (const p of spec.posts || []) {
    if (Array.isArray(p)) {
      circles.push({
        x: p[0],
        y: p[1],
        r: p[2] ?? 7,
        e: p[3] ?? 0.55,
        kind: 'post',
        id: p[4] || `mpost-${circles.length}`,
      });
    } else {
      circles.push({
        x: p.x,
        y: p.y,
        r: p.r ?? 7,
        e: p.e ?? 0.55,
        kind: 'post',
        dynamic: !!p.dynamic,
        id: p.id || `mpost-${circles.length}`,
      });
    }
  }
  for (const tc of spec.targetCircles || []) {
    circles.push({
      x: tc.x,
      y: tc.y,
      r: tc.r ?? 14,
      e: tc.e ?? 0.52,
      kind: 'targetCircle',
      targetId: tc.id,
      bank: tc.bank,
      id: `tc-${tc.id}`,
    });
  }
  for (let i = 0; i < (spec.bumpers || []).length; i++) {
    const bp = spec.bumpers[i];
    circles.push({
      x: bp.x,
      y: bp.y,
      r: bp.r,
      e: bp.e ?? 0.65,
      kick: bp.kick,
      kind: 'bumper',
      index: i,
      id: `bumper-${i}`,
    });
  }
  const standTargets = [];
  for (const tg of spec.standTargets || []) {
    addSeg(tg.a, tg.b, 'standTarget', {
      t: 6,
      e: 0.55,
      targetId: tg.id,
      bank: tg.bank,
      id: `st-${tg.id}`,
    });
    standTargets.push(tg);
  }
  const dropTargets = [];
  for (const dt of spec.dropTargets || []) {
    addSeg(dt.a, dt.b, 'dropTarget', {
      t: 6,
      e: 0.5,
      targetId: dt.id,
      bank: dt.bank,
      id: `dt-${dt.id}`,
    });
    dropTargets.push(dt);
  }
  const ramps = (spec.ramps || []).map(buildRamp);
  const rampsById = Object.create(null);
  for (const r of ramps) rampsById[r.id] = r;

  const spinners = (spec.spinners || []).map((sp) => ({
    ...sp,
    coolId: `spinner-${sp.id}`,
  }));
  const rollovers = (spec.rollovers || []).map((rv) => ({
    ...rv,
    coolId: `rollover-${rv.id}`,
  }));

  return {
    isMiniBoard: true,
    hasOutlanes: false,
    miniArch,
    segs,
    curves,
    circles,
    gate: null,
    slings,
    lanes: [],
    standTargets,
    dropTargets,
    ramps,
    rampsById,
    scoops: spec.scoops || [],
    spinners,
    rollovers,
    arch,
    flippers,
    extraFlippers: Object.freeze([]),
    apronLeft,
    apronRight,
    inlaneLeft: Object.freeze({ topY: startY, midY: startY, endX, endY, curved: false, outX: XL }),
    inlaneRight: Object.freeze({ topY: startY, midY: startY, endX, endY, curved: false, outX: XL }),
    hasLeftKickbackLane: false,
    hasCentrePost: false,
    outX: XL,
    outpostY: startY,
    outpostRightY: startY,
  };
}

export const CAMEO_DURATION = 3.0; // seconds each story character cameo stays on screen

/** Create a bounded, deduplicated character cameo queue state (at most one active at a time). */
export function createCameoState(initialSpec = null) {
  return {
    active: initialSpec
      ? {
          char: initialSpec.char || null,
          chars: initialSpec.chars ? [...initialSpec.chars] : null,
          textKey: initialSpec.textKey,
          duration: initialSpec.duration || CAMEO_DURATION,
          age: 0,
        }
      : null,
    queue: [],
  };
}

/** Queue a story character cameo (at most one active at a time; deduplicated & bounded). */
export function enqueueCameo(cameo, spec) {
  if (!cameo || !spec || !spec.textKey) return;
  const tail = cameo.queue.length > 0 ? cameo.queue[cameo.queue.length - 1] : cameo.active;
  if (tail && tail.textKey === spec.textKey) return;
  const item = {
    char: spec.char || null,
    chars: spec.chars ? [...spec.chars] : null,
    textKey: spec.textKey,
    duration: spec.duration || CAMEO_DURATION,
    age: 0,
  };
  if (!cameo.active) {
    cameo.active = item;
  } else {
    if (cameo.queue.length >= 6) cameo.queue.shift();
    cameo.queue.push(item);
  }
}

/** Advance the active cameo timer by `dt` seconds and pop the next queued cameo when finished. */
export function stepCameo(cameo, dt) {
  if (!cameo || dt <= 0) return;
  if (!cameo.active) {
    if (cameo.queue.length > 0) cameo.active = cameo.queue.shift();
    return;
  }
  cameo.active.age += dt;
  if (cameo.active.age >= cameo.active.duration) {
    cameo.active = cameo.queue.length > 0 ? cameo.queue.shift() : null;
  }
}

// Late-flip catch on a second board: a ball that slips away shortly after a flipper press is sent back in from the
// top, so a late press can still finish the goal. A drain without a recent press ends the visit as before.
export const LATE_CATCH_Y = 930; // below the flipper tips: a ball here cannot be flipped any more
export const LATE_CATCH_WINDOW_S = 2; // seconds after the last flipper press in which a lost ball is still caught
export const LATE_CATCH_SPREAD = 60; // u/s of sideways variation on the way back in

/**
 * Step the late-flip catch of the active second board (call it from the mini-board's `step`).
 * `opts`: { catches: number per visit, feed: {x, y, vx, vy}, labelKey, scoopCoolS? }. Returns true on a catch.
 */
export function stepLateCatch(game, mb, input, events, opts) {
  const lc = mb.lateCatch || (mb.lateCatch = { left: opts.catches, pressAge: Infinity });
  lc.pressAge += STEP;
  if (game.phase !== 'playing' || game.tilted) return false;
  const pressed =
    (input && input.left && !game.prevInput.left) || (input && input.right && !game.prevInput.right);
  if (pressed) lc.pressAge = 0;
  if (lc.left <= 0 || lc.pressAge > LATE_CATCH_WINDOW_S) return false;
  const b = game.world.balls[0];
  if (!b || b.layer !== 0 || b.scoopId || b.y <= LATE_CATCH_Y || b.vy <= 0) return false;
  b.x = opts.feed.x;
  b.y = opts.feed.y;
  // A little spread, so the second try is not a replay of the first
  b.vx = opts.feed.vx + (game.rand() - 0.5) * LATE_CATCH_SPREAD;
  b.vy = opts.feed.vy;
  b.rampId = null;
  b.gate = true;
  if (opts.scoopCoolS) b.scoopCool = game.world.time + opts.scoopCoolS;
  lc.left--;
  lc.pressAge = Infinity; // the next catch needs a new press
  events.push({ kind: 'label', key: opts.labelKey, points: 0, x: XC, y: 700, important: false });
  return true;
}

/** Clear active and queued cameos (e.g. at gameover). */
export function clearCameo(cameo) {
  if (!cameo) return;
  cameo.active = null;
  cameo.queue.length = 0;
}

function cameoRoundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

/**
 * Draw an oval character portrait with aspect-preserving cover fit (no stretching!) and framed bezel.
 */
export function drawOvalPortrait(g, charId, cx, cy, rx, ry, charImages, style = {}) {
  const plateFill = style.plateFill || '#dfd0b0';
  const outerStroke = style.outerStroke || '#382413';
  const bezelStroke = style.bezelStroke || '#cfa14c';
  const innerStroke = style.innerStroke || 'rgba(255, 245, 220, 0.55)';
  const monoFill = style.monoFill || '#3a2a1a';

  g.save();
  // Subtle dark backing shadow behind oval
  g.beginPath();
  g.ellipse(cx + 1.5, cy + 2.5, rx + 2.5, ry + 2.5, 0, 0, Math.PI * 2);
  g.fillStyle = 'rgba(0, 0, 0, 0.40)';
  g.fill();

  // Warm interior plate
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fillStyle = plateFill;
  g.fill();

  // Portrait image clipped to inner oval with aspect-ratio-preserving cover fit
  const rec = charImages && charImages[charId];
  if (rec && rec.ready && rec.img) {
    const iw = rec.img.naturalWidth || rx * 2;
    const ih = rec.img.naturalHeight || ry * 2;
    const scale = Math.max((rx * 2) / iw, (ry * 2) / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    g.save();
    g.beginPath();
    g.ellipse(cx, cy, rx - 1, ry - 1, 0, 0, Math.PI * 2);
    g.clip();
    g.drawImage(rec.img, cx - dw * 0.5, cy - dh * 0.5, dw, dh);
    g.restore();
  } else {
    g.fillStyle = monoFill;
    g.font = `700 ${Math.round(rx * 0.85)}px Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(charId || 'A')[0].toUpperCase(), cx, cy + 1);
  }

  // Double framed oval bezel
  g.beginPath();
  g.ellipse(cx, cy, rx + 1.2, ry + 1.2, 0, 0, Math.PI * 2);
  g.strokeStyle = outerStroke;
  g.lineWidth = 3.8;
  g.stroke();
  g.strokeStyle = bezelStroke;
  g.lineWidth = 2.2;
  g.stroke();
  g.beginPath();
  g.ellipse(cx, cy, rx - 1.2, ry - 1.2, 0, 0, Math.PI * 2);
  g.strokeStyle = innerStroke;
  g.lineWidth = 0.9;
  g.stroke();
  g.restore();
}

/**
 * Shared apron character cameo renderer (reused by 80 Days, Alice, and future literary tables).
 * Drawn on the lower apron below the flippers (y=928..984), BEFORE playfield balls so it never covers
 * a live ball, and hidden automatically at gameover. Respects prefers-reduced-motion.
 */
export function drawApronCameo(g, game, lang, reducedMotion, charImages, translateFn, style = {}) {
  if (!game || game.phase === 'gameover') return;
  const ts = game.tableState;
  const active = ts && ts.cameo && ts.cameo.active;
  if (!active) return;

  const dur = active.duration || CAMEO_DURATION;
  const age = Math.max(0, active.age || 0);
  if (age >= dur) return;

  let alpha = 1;
  let slideY = 0;
  if (!reducedMotion) {
    const fadeIn = 0.32;
    const fadeOut = 0.42;
    if (age < fadeIn) {
      alpha = age / fadeIn;
      slideY = (1 - alpha) * 7;
    } else if (age > dur - fadeOut) {
      alpha = Math.max(0, (dur - age) / fadeOut);
      slideY = (1 - alpha) * 4;
    }
  }
  if (alpha <= 0.01) return;

  const pal = game.tableDef.palette;
  const chars = active.chars && active.chars.length ? active.chars : [active.char || 'fogg'];
  const isGroup = chars.length > 1;
  const text = translateFn ? translateFn(lang, active.textKey) : active.textKey;

  const ribbonFill = style.ribbonFill || '#fdf5df';
  const ribbonBorder = style.ribbonBorder || '#1f1206';
  const ribbonTrim = style.ribbonTrim || pal.brass || pal.accent || '#c89438';
  const textFill = style.textFill || '#140b04';
  const portraitStyle = {
    plateFill: style.plateFill || '#dfd0b0',
    outerStroke: style.outerStroke || '#382413',
    bezelStroke: style.bezelStroke || pal.brass || pal.accent || '#cfa14c',
    innerStroke: style.innerStroke || 'rgba(255, 245, 220, 0.55)',
    monoFill: style.monoFill || '#3a2a1a',
  };

  g.save();
  g.globalAlpha = Math.max(0, Math.min(1, alpha));
  g.translate(0, slideY);

  // Caption ribbon sits cleanly on the lower apron below the flippers (y=928..984, clear of skill gauge x=466)
  const ribX0 = isGroup ? 128 : 90;
  const ribX1 = 456;
  const ribY = 928;
  const ribH = 56;
  const ribW = ribX1 - ribX0;

  // Ribbon drop shadow for strong separation against apron
  cameoRoundRect(g, ribX0 + 2, ribY + 3, ribW, ribH, 8);
  g.fillStyle = 'rgba(0, 0, 0, 0.50)';
  g.fill();

  // High-contrast parchment/storybook ribbon body
  cameoRoundRect(g, ribX0, ribY, ribW, ribH, 8);
  g.fillStyle = ribbonFill;
  g.fill();
  g.strokeStyle = ribbonBorder;
  g.lineWidth = 2.8;
  g.stroke();

  // Inner gold/brass pin-line border
  cameoRoundRect(g, ribX0 + 3.5, ribY + 3.5, ribW - 7, ribH - 7, 5);
  g.strokeStyle = ribbonTrim;
  g.lineWidth = 1.4;
  g.stroke();

  // Crisp 17px bold caption (~12 CSS px at 390px phone width) wrapped across up to 2 lines
  const textLeft = ribX0 + 14;
  const textMaxW = ribW - 24;
  g.fillStyle = textFill;
  g.font = '700 17px system-ui, -apple-system, "Segoe UI", Georgia, serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';

  const measureW = (str) => {
    if (typeof g.measureText === 'function') {
      const m = g.measureText(str);
      if (m && Number.isFinite(m.width) && m.width > 0) return m.width;
    }
    return str.length * 9.0;
  };
  const wrapTwoLines = (str, maxW) => {
    const raw = String(str || '').trim();
    if (!raw || measureW(raw) <= maxW) return [raw];
    const words = raw.split(/\s+/);
    if (words.length <= 1) return [raw];
    let line1 = words[0];
    let idx = 1;
    while (idx < words.length && measureW(`${line1} ${words[idx]}`) <= maxW) {
      line1 = `${line1} ${words[idx]}`;
      idx++;
    }
    if (idx >= words.length) return [line1];
    return [line1, words.slice(idx).join(' ')];
  };
  const lines = wrapTwoLines(text, textMaxW);
  if (lines.length === 1) {
    g.fillText(lines[0], textLeft, ribY + ribH * 0.5 + 0.5, textMaxW);
  } else {
    g.fillText(lines[0], textLeft, ribY + 18, textMaxW);
    g.fillText(lines[1], textLeft, ribY + 39, textMaxW);
  }

  // Aspect-true (~0.75 ratio) oval portrait(s) on the left apron strictly below flippers (top >= 911, bottom <= 999)
  if (isGroup) {
    drawOvalPortrait(g, chars[1] || 'passepartout', 36, 962, 24, 32, charImages, portraitStyle);
    drawOvalPortrait(g, chars[2] || 'aouda', 106, 962, 24, 32, charImages, portraitStyle);
    drawOvalPortrait(g, chars[0] || 'fogg', 71, 955, 30, 40, charImages, portraitStyle);
  } else {
    drawOvalPortrait(g, chars[0], 58, 955, 32, 42, charImages, portraitStyle);
  }

  g.restore();
}

let cachedSpriteShadowCanvas = null;

/** Lazily build and cache a soft radial-ellipse drop shadow bitmap (zero per-frame gradients or shadowBlur). */
function getSpriteShadowCanvas() {
  if (cachedSpriteShadowCanvas) return cachedSpriteShadowCanvas;
  if (typeof document === 'undefined' || !document.createElement) return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const sg = c.getContext && c.getContext('2d');
  if (!sg) return null;
  sg.save();
  sg.translate(32, 16);
  sg.scale(1, 0.5);
  const grad = sg.createRadialGradient(0, 0, 2, 0, 0, 30);
  grad.addColorStop(0, 'rgba(8, 12, 14, 0.42)');
  grad.addColorStop(0.55, 'rgba(8, 12, 14, 0.18)');
  grad.addColorStop(1, 'rgba(8, 12, 14, 0)');
  sg.fillStyle = grad;
  sg.beginPath();
  sg.arc(0, 0, 30, 0, Math.PI * 2);
  sg.fill();
  sg.restore();
  cachedSpriteShadowCanvas = c;
  return c;
}

/**
 * Shared sprite drawing helper: keeps native aspect ratio, draws a cached soft ellipse shadow
 * (no shadowBlur, no per-frame gradient allocation), and draws nothing while the image is not ready.
 * Drawn centred at (x, y) with height `h` in table units.
 */
export function drawSprite(g, rec, x, y, h, opts = null) {
  if (!rec || !rec.ready || !rec.img || !(h > 0)) return false;
  const img = rec.img;
  const iw = img.naturalWidth || img.width || 0;
  const ih = img.naturalHeight || img.height || 0;
  if (!(iw > 0 && ih > 0)) return false;

  const flipX = !!(opts && opts.flipX);
  const scaleY = opts && typeof opts.scaleY === 'number' ? opts.scaleY : 1;
  const rot = opts && typeof opts.rot === 'number' ? opts.rot : 0;
  const alphaOpt = opts && typeof opts.alpha === 'number' ? opts.alpha : 1;
  const shadowOpt = opts && 'shadow' in opts ? opts.shadow : true;

  const prevAlpha = typeof g.globalAlpha === 'number' ? g.globalAlpha : 1;
  const finalAlpha = Math.max(0, Math.min(1, prevAlpha * alphaOpt));
  if (finalAlpha <= 0.005) return false;

  const w = h * (iw / ih);

  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);

  if (shadowOpt) {
    const sw = w * 0.84;
    const sh = Math.max(5, Math.min(24, h * 0.24));
    const sy = h * 0.42;
    g.globalAlpha = finalAlpha * (typeof shadowOpt === 'number' ? shadowOpt : 0.8);
    const sc = getSpriteShadowCanvas();
    if (sc) {
      g.drawImage(sc, -sw * 0.5 + 1.5, sy - sh * 0.5, sw, sh);
    } else {
      g.beginPath();
      g.ellipse(1.5, sy, sw * 0.44, sh * 0.42, 0, 0, Math.PI * 2);
      g.fillStyle = 'rgba(8, 12, 14, 0.26)';
      g.fill();
    }
  }

  g.globalAlpha = finalAlpha;
  if ((flipX || scaleY !== 1) && typeof g.scale === 'function') {
    g.scale(flipX ? -1 : 1, scaleY);
  }
  g.drawImage(img, -w * 0.5, -h * 0.5, w, h);
  g.restore();
  return true;
}

export { W, H, XC, XL, XR, LANE_X };
