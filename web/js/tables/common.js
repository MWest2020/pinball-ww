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
  FLIP_R0,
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
export const LANE_GUIDE_Y0 = 148;
export const LANE_GUIDE_Y1 = 206;
export const LANE_SENSOR_Y = 178;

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
    x0: p0[0] - halfWidth - 10,
    x1: p0[0] + halfWidth + 10,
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

/**
 * Build the base playfield geometry shared by all tables, then merge table-specific
 * walls, bumpers, targets, drop targets, scoops, spinners, and ramps.
 */
export function buildTableGeo(spec) {
  const segs = [];
  const circles = [];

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

  // 1. Outer left wall -> apron slope -> drain wall
  addSeg([XL, 850], [XL, ARCH.cy], 'wall');
  addSeg([XL, 850], [136, 944], 'apron', { e: 0.35 });
  addSeg([136, 944], [136, H + 40], 'apron', { e: 0.3 });

  // 2. Top arch (left wall over top to right shooter wall) — smooth hugging curve for clean orbits
  const arch = archPoints(40);
  for (let i = 0; i < arch.length - 1; i++) {
    addSeg(arch[i], arch[i + 1], 'arch', { e: 0.12, mu: 0.002 });
  }

  // 3. Outer right wall (shooter lane outer side)
  addSeg([XR, ARCH.cy], [XR, H + 40], 'wall');

  // 4. Shooter lane inner divider (right wall of playfield) + right apron slope
  addSeg([LANE_X, 236], [LANE_X, 850], 'wall');
  addSeg([LANE_X, 850], [mirrorX(136), 944], 'apron', { e: 0.35 });
  addSeg([mirrorX(136), 944], [mirrorX(136), H + 40], 'apron', { e: 0.3 });
  // Keep shooter lane separated all the way down behind right apron
  addSeg([LANE_X, 850], [LANE_X, H + 40], 'wall');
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

  // 6. Lower playfield (symmetric left & right): inlanes, outlanes, slingshots, posts
  const slings = [];
  for (const side of ['left', 'right']) {
    const m = side === 'left' ? (p) => p : mirrorPt;

    // Outlane divider post & inlane feed rail (forms clean cradle crook with raised flipper)
    const dTop = m([OUT_GUIDE_X, 690]);
    const dMid = m([OUT_GUIDE_X, 800]);
    const dEnd = m([136, 857]);
    addSeg(dTop, dMid, 'guide', { t: 5, e: 0.48 });
    addSeg(dMid, dEnd, 'inlane', { t: 5, e: 0.25, mu: 0.04 });
    circles.push({ x: dTop[0], y: dTop[1], r: 8, e: 0.62, kind: 'post', id: `outpost-${side}` });

    // Slingshot triangle: passive sides a-b and b-c, active kicking face a-c
    const sa = m(SLING_LEFT.a);
    const sb = m(SLING_LEFT.b);
    const sc = m(SLING_LEFT.c);
    addSeg(sa, sb, 'slingWall', { t: 5, e: 0.52 });
    addSeg(sb, sc, 'slingWall', { t: 5, e: 0.45 });

    // Kicker face normal pointing inward and tilted slightly upward
    const len = Math.hypot(sc[0] - sa[0], sc[1] - sa[1]);
    const dir = side === 'left' ? 1 : -1;
    const baseNx = Math.abs(sc[1] - sa[1]) / len;
    const baseNy = -Math.abs(sc[0] - sa[0]) / len;
    const ang = Math.atan2(-baseNy, baseNx) + SLING_UP_TILT;
    const kick = [dir * Math.cos(ang), -Math.sin(ang)];
    addSeg(sa, sc, 'kicker', { t: 5.5, e: 0.55, side, kick, id: `sling-${side}` });

    // Rounded rubber posts at slingshot corners for lively rebounds
    circles.push({ x: sa[0], y: sa[1], r: 6.5, e: 0.62, kind: 'post', id: `sling-top-${side}` });
    circles.push({ x: sc[0], y: sc[1], r: 6.5, e: 0.62, kind: 'post', id: `sling-bot-${side}` });
    slings.push({ side, a: sa, b: sb, c: sc });

    // Guard under pivot down to apron so a drained ball can't hide under apron
    const piv = PIVOTS[side];
    addSeg([piv.x, piv.y + FLIP_R0 + 4], [m([136, 944])[0], 944], 'apron', { t: 5, e: 0.25 });
  }

  // 7. Top 3 rollover lane guides (shared skill shot & lane-change area)
  const lanes = [];
  for (let i = 0; i < LANE_GUIDES_X.length; i++) {
    const gx = LANE_GUIDES_X[i];
    addSeg([gx, LANE_GUIDE_Y0], [gx, LANE_GUIDE_Y1], 'laneGuide', { t: 5, e: 0.45 });
    circles.push({ x: gx, y: LANE_GUIDE_Y0, r: 5.5, e: 0.55, kind: 'post', id: `lane-top-${i}` });
    circles.push({ x: gx, y: LANE_GUIDE_Y1, r: 5.5, e: 0.55, kind: 'post', id: `lane-bot-${i}` });
  }
  for (let i = 0; i < LANE_GUIDES_X.length - 1; i++) {
    lanes.push({
      index: i,
      x0: LANE_GUIDES_X[i] + 5,
      x1: LANE_GUIDES_X[i + 1] - 5,
      y: LANE_SENSOR_Y,
    });
  }

  // 8. Table-specific guide walls & posts
  for (const w of spec.walls || []) {
    addSeg(w.a, w.b, w.kind || 'guide', { t: w.t ?? 5.5, e: w.e ?? 0.5 });
  }
  for (const p of spec.posts || []) {
    circles.push({
      x: p[0],
      y: p[1],
      r: p[2] ?? 8,
      e: p[3] ?? 0.62,
      kind: 'post',
      id: `tpost-${circles.length}`,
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

  return {
    segs,
    circles,
    gate,
    slings,
    lanes,
    standTargets,
    dropTargets,
    ramps,
    rampsById,
    scoops: spec.scoops || [],
    spinners: spec.spinners || [],
    arch,
  };
}

export { W, H, XC, XL, XR, LANE_X };
