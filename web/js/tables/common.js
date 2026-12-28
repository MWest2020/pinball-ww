// Shared playfield geometry builders used by all three tables (pure, no DOM).
// Builds outer walls, top arch, shooter lane, one-way gate, inlanes, outlanes,
// slingshots, top rollover lanes, and elevated ramp corridors (layer 1).

import {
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
export function archPoints(steps = 32) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI + (Math.PI * i) / steps;
    pts.push([ARCH.cx + ARCH.r * Math.cos(a), ARCH.cy + ARCH.r * Math.sin(a)]);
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

export { W, H, XC, XL, XR, LANE_X };
