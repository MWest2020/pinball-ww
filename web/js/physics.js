// Pure 240 Hz fixed-step pinball physics engine (no DOM).
// Reuses the fixed-step substep & circle-vs-segment approach from ref/rules.js,
// extended with realistic flipper cradling/dead-catch/aiming, raised ramp layers,
// drop targets, scoops, spinners, flow-field currents, and multiball.

export const W = 560;
export const H = 1000;
export const STEP = 1 / 240;
export const SUB_SHARE = 0.3; // max closing movement per substep as share of ball radius
export const R = 14; // realistic steel ball radius
export const WALL_T = 6;
export const XL = 22;
export const XR = 538;
export const LANE_X = 486;
export const XC = (XL + LANE_X) / 2; // 254
export const LANE_CX = (LANE_X + XR) / 2; // 512

export const ARCH = Object.freeze({
  cx: (XL + XR) / 2, // 280
  cy: 274,
  r: (XR - XL) / 2, // 258
});

export const PIVOT_Y = 868;
export const PIVOTS = Object.freeze({
  left: Object.freeze({ x: 146, y: PIVOT_Y }),
  right: Object.freeze({ x: 2 * XC - 146, y: PIVOT_Y }),
});
export const FLIP_LEN = 90;
export const FLIP_R0 = 9.5;
export const FLIP_R1 = 6;
export const FLIP_REST = 0.54; // radians (~31 deg), pointing down-inward
export const FLIP_UP = -0.40; // radians (~-23 deg), pointing up-inward
export const FLIP_OMEGA_UP = 36; // peak upward angular velocity (rad/s) -> ~0.028 s stroke
export const FLIP_ALPHA_UP = 6200; // solenoid angular acceleration (rad/s^2)
export const FLIP_OMEGA_DOWN = 34;
export const FLIP_ALPHA_DOWN = 3800;
export const FLIP_E = 0.26; // restitution on active upward flip
export const FLIP_TRANSFER = 0.57; // elastomer/bat inertia surface velocity transfer (gives <= ~2050 u/s tip, ~1000 u/s base)

export const PLUNGER_TOP = 942;
export const PLUNGER_PULL = 42;
export const PULL_FULL = 0.85; // seconds to pull plunger all the way
export const TAP_POWER = 0.50; // quick tap launches with medium strength into top lanes
export const DRAIN_Y = 986;

export const BASE_GRAVITY = 1320;
export const VMAX = 2400;
export const OUT_GUIDE_X = 63;
export const OUTLANE_SAVER_Y = 780;

export const SIDES = Object.freeze(['left', 'right']);

/** Deterministic PRNG (Mulberry32) for reproducible physics/tests. */
export function createRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mirror an x-coordinate or [x, y] point across the playfield centerline XC. */
export const mirrorX = (x) => 2 * XC - x;
export const mirrorPt = ([x, y]) => [2 * XC - x, y];

/** Closest point on segment AB to point P, returning { x, y, t }. */
export function closestOnSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((px - ax) * dx + (py - ay) * dy) / len2 : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return { x: ax + dx * t, y: ay + dy * t, t };
}

/** Flipper segment geometry at angle `a` (left convention; mirrored for right). */
export function flipperLine(side, a, spec = null) {
  const p = spec && spec.pivots ? spec.pivots[side] : PIVOTS[side];
  const len = spec && spec.len ? spec.len : FLIP_LEN;
  const dir = side === 'left' ? 1 : -1;
  return {
    p,
    q: { x: p.x + dir * Math.cos(a) * len, y: p.y + Math.sin(a) * len },
    r0: FLIP_R0,
    r1: FLIP_R1,
  };
}

/** Extra/upper flipper segment geometry at angle `a` (uses efSpec.pivot, length, side/dir). */
export function extraFlipperLine(efSpec, a) {
  const p = efSpec.pivot;
  const len = efSpec.length;
  const dir = efSpec.dir ?? (efSpec.side === 'left' ? 1 : -1);
  return {
    p,
    q: { x: p.x + dir * Math.cos(a) * len, y: p.y + Math.sin(a) * len },
    r0: efSpec.r0 ?? FLIP_R0 * 0.9,
    r1: efSpec.r1 ?? FLIP_R1 * 0.9,
  };
}

/** Plunger launch speed for pull power p in [0, 1] and effective gravity g. */
export function launchSpeed(p, g = BASE_GRAVITY) {
  const q = Math.max(0, Math.min(1, p));
  // Wide, strictly monotonic launch curve: linear across top-lane skill bands (each >= 0.15 of pull),
  // then smoothly ramps up for full-pull arch-hugging orbits.
  const extra = q > 0.80 ? (q - 0.80) / 0.20 : 0;
  const rise = 878 + 124 * q + 260 * extra;
  return Math.sqrt(2 * g * rise);
}

/** Create a new ball object at (x, y) with optional per-ball radius `r` (default R = 14). */
let nextBallId = 1;
export function createBall(x = LANE_CX, y = PLUNGER_TOP - R, vx = 0, vy = 0, r = R) {
  return {
    id: nextBallId++,
    x,
    y,
    vx,
    vy,
    r,
    targetR: r,
    rSpeed: 12,
    kickScale: 1,
    layer: 0, // 0 = playfield, 1 = elevated ramp
    rampId: null,
    rampProg: 0,
    rampScored: false,
    gate: false, // shooter lane one-way gate closed once out on playfield
    onFlipper: false,
    onFlipperSide: null,
    still: 0,
    orbit: null, // { side: 'left'|'right', enteredAt }
    ridingLaunch: false, // true from launch until ball enters main field / crosses rollover
    scoopId: null, // when held inside a scoop
    scoopTimer: 0,
    scoopCool: 0,
    spinX: 0, // visual roll phase
    spinY: 0,
    cool: Object.create(null), // per-ball cooldown timestamps (bounded, GC'd with ball)
  };
}

/** Position a ball cleanly on the plunger spring. */
export function placeBallOnPlunger(ball, pull = 0) {
  ball.r = R;
  ball.targetR = R;
  ball.kickScale = 1;
  ball.x = LANE_CX;
  ball.y = PLUNGER_TOP + pull * PLUNGER_PULL - ball.r;
  ball.vx = 0;
  ball.vy = 0;
  ball.layer = 0;
  ball.rampId = null;
  ball.rampProg = 0;
  ball.rampScored = false;
  ball.gate = false;
  ball.onFlipper = false;
  ball.onFlipperSide = null;
  ball.still = 0;
  ball.orbit = null;
  ball.ridingLaunch = false;
  ball.scoopId = null;
  ball.scoopTimer = 0;
  ball.cool = Object.create(null);
}

/** Check if a playfield ball is outside valid bounds. */
export function isOutside(ball) {
  if (!Number.isFinite(ball.x) || !Number.isFinite(ball.y)) return true;
  if (ball.layer === 1) {
    return ball.x < -20 || ball.x > W + 20 || ball.y < -20 || ball.y > H + 40;
  }
  if (ball.x < XL - 4 || ball.x > XR + 4 || ball.y < 0 || ball.y > H + 45) return true;
  if (ball.y < ARCH.cy && Math.hypot(ball.x - ARCH.cx, ball.y - ARCH.cy) > ARCH.r + 4) return true;
  return false;
}

/**
 * Compute dynamic substep count for the current step so neither ball velocity nor
 * fast flipper sweep can close more than SUB_SHARE * ball.r in one substep.
 */
export function computeSubsteps(
  balls,
  flippers,
  dt = STEP,
  flipLen = FLIP_LEN,
  kinematicCapsules = null,
  extraFlippers = null,
  extraFlipperSpecs = null,
) {
  let flipMove =
    (Math.abs(flippers.left.w) > 0 || Math.abs(flippers.right.w) > 0)
      ? Math.max(Math.abs(flippers.left.w), Math.abs(flippers.right.w)) * (flipLen + 6 + FLIP_R1)
      : 0;
  if (extraFlippers && extraFlipperSpecs && extraFlippers.length) {
    for (let i = 0; i < extraFlippers.length; i++) {
      const ef = extraFlippers[i];
      const efSpec = extraFlipperSpecs[i];
      if (!ef || !efSpec || ef.w === 0) continue;
      const move = Math.abs(ef.w) * (efSpec.length + 6 + (efSpec.r1 ?? FLIP_R1));
      if (move > flipMove) flipMove = move;
    }
  }
  let capMove = 0;
  if (kinematicCapsules && kinematicCapsules.length) {
    for (let i = 0; i < kinematicCapsules.length; i++) {
      const cap = kinematicCapsules[i];
      if (!cap || !cap.active) continue;
      const spd = Math.hypot(cap.vx || 0, cap.vy || 0);
      if (spd > capMove) capMove = spd;
    }
  }
  const extraMove = Math.max(flipMove, capMove);
  let maxN = Math.max(2, Math.ceil((extraMove * dt) / (R * SUB_SHARE)));
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.scoopId) continue;
    const br = b.r || R;
    const v = Math.hypot(b.vx, b.vy);
    const closing = Math.min(v, VMAX * 1.05) + extraMove;
    const need = Math.ceil((closing * dt) / (br * SUB_SHARE));
    if (need > maxN) maxN = need;
  }
  return maxN;
}

/**
 * Test whether a ball at (x, y) on `ball.layer` fits with radius `testR` without penetrating
 * any active wall, circle, or flipper beyond `tol`.
 */
export function hasRoomForRadius(ball, testR, world, x = ball.x, y = ball.y, tol = 0.05) {
  const geo = world.geo;
  if (ball.layer === 1) {
    const ramp = geo.rampsById[ball.rampId];
    if (!ramp) return true;
    for (let i = 0; i < ramp.segs.length; i++) {
      const s = ramp.segs[i];
      const c = closestOnSeg(x, y, s.a[0], s.a[1], s.b[0], s.b[1]);
      if (Math.hypot(x - c.x, y - c.y) < testR + s.t - tol) return false;
    }
    return true;
  }

  if (x - testR < XL + WALL_T - tol || x + testR > XR - WALL_T + tol) return false;
  if (y < ARCH.cy && Math.hypot(x - ARCH.cx, y - ARCH.cy) + testR > ARCH.r - WALL_T + tol) return false;

  const segs = geo.segs;
  const totalSegs = ball.gate && geo.gate ? segs.length + 1 : segs.length;
  for (let i = 0; i < totalSegs; i++) {
    const s = i < segs.length ? segs[i] : geo.gate;
    if (s.kind === 'dropTarget' && world.dropTargets[s.targetId]) continue;
    if (s.kind === 'standTarget' && world.hiddenTargets && world.hiddenTargets[s.targetId]) continue;
    const c = closestOnSeg(x, y, s.a[0], s.a[1], s.b[0], s.b[1]);
    if (Math.hypot(x - c.x, y - c.y) < testR + s.t - tol) return false;
  }

  for (let i = 0; i < geo.circles.length; i++) {
    const o = geo.circles[i];
    if (world.hiddenCircles && world.hiddenCircles[o.id]) continue;
    if (Math.hypot(x - o.x, y - o.y) < testR + o.r - tol) return false;
  }

  const fSpec = geo.flippers || null;
  for (let si = 0; si < SIDES.length; si++) {
    const side = SIDES[si];
    const f = world.flippers[side];
    const L = flipperLine(side, f.a, fSpec);
    const c = closestOnSeg(x, y, L.p.x, L.p.y, L.q.x, L.q.y);
    const rr = L.r0 + (L.r1 - L.r0) * c.t;
    if (Math.hypot(x - c.x, y - c.y) < testR + rr - tol) return false;
  }

  const extraSpecs = geo.extraFlippers;
  if (extraSpecs && extraSpecs.length && world.extraFlippers) {
    for (let ei = 0; ei < extraSpecs.length; ei++) {
      const ef = world.extraFlippers[ei];
      if (!ef) continue;
      const L = extraFlipperLine(extraSpecs[ei], ef.a);
      const c = closestOnSeg(x, y, L.p.x, L.p.y, L.q.x, L.q.y);
      const rr = L.r0 + (L.r1 - L.r0) * c.t;
      if (Math.hypot(x - c.x, y - c.y) < testR + rr - tol) return false;
    }
  }

  return true;
}

/**
 * Smoothly step ball.r toward ball.targetR over ~0.4 s.
 * Growing only proceeds when the ball has room (never pushes a ball into or through a wall).
 */
export function stepBallRadius(ball, world, dt = STEP) {
  const cur = ball.r || R;
  const target = ball.targetR ?? cur;
  if (Math.abs(target - cur) < 1e-4) {
    ball.r = target;
    return;
  }
  const speed = ball.rSpeed || 12;
  const maxDelta = speed * dt;
  if (target < cur) {
    ball.r = Math.max(target, cur - maxDelta);
    return;
  }

  const nextR = Math.min(target, cur + maxDelta);
  if (ball.scoopId) {
    ball.r = nextR;
    return;
  }
  if (hasRoomForRadius(ball, nextR, world, ball.x, ball.y, 0.05)) {
    ball.r = nextR;
    return;
  }

  const dr = nextR - cur;
  let ox = 0;
  let oy = 0;
  const geo = world.geo;
  if (ball.layer === 1) {
    const ramp = geo.rampsById[ball.rampId];
    if (ramp) {
      for (let i = 0; i < ramp.segs.length; i++) {
        const s = ramp.segs[i];
        const c = closestOnSeg(ball.x, ball.y, s.a[0], s.a[1], s.b[0], s.b[1]);
        const dx = ball.x - c.x;
        const dy = ball.y - c.y;
        const d = Math.hypot(dx, dy);
        const pen = nextR + s.t - d;
        if (pen > 0 && d > 1e-6) {
          ox += (dx / d) * pen;
          oy += (dy / d) * pen;
        }
      }
    }
  } else {
    const segs = geo.segs;
    const totalSegs = ball.gate && geo.gate ? segs.length + 1 : segs.length;
    for (let i = 0; i < totalSegs; i++) {
      const s = i < segs.length ? segs[i] : geo.gate;
      if (s.kind === 'dropTarget' && world.dropTargets[s.targetId]) continue;
      if (s.kind === 'standTarget' && world.hiddenTargets && world.hiddenTargets[s.targetId]) continue;
      const c = closestOnSeg(ball.x, ball.y, s.a[0], s.a[1], s.b[0], s.b[1]);
      const dx = ball.x - c.x;
      const dy = ball.y - c.y;
      const d = Math.hypot(dx, dy);
      const pen = nextR + s.t - d;
      if (pen > 0 && d > 1e-6) {
        ox += (dx / d) * pen;
        oy += (dy / d) * pen;
      }
    }
    for (let i = 0; i < geo.circles.length; i++) {
      const o = geo.circles[i];
      if (world.hiddenCircles && world.hiddenCircles[o.id]) continue;
      const dx = ball.x - o.x;
      const dy = ball.y - o.y;
      const d = Math.hypot(dx, dy);
      const pen = nextR + o.r - d;
      if (pen > 0 && d > 1e-6) {
        ox += (dx / d) * pen;
        oy += (dy / d) * pen;
      }
    }
    const fSpec = geo.flippers || null;
    for (let si = 0; si < SIDES.length; si++) {
      const side = SIDES[si];
      const f = world.flippers[side];
      const L = flipperLine(side, f.a, fSpec);
      const c = closestOnSeg(ball.x, ball.y, L.p.x, L.p.y, L.q.x, L.q.y);
      const rr = L.r0 + (L.r1 - L.r0) * c.t;
      const dx = ball.x - c.x;
      const dy = ball.y - c.y;
      const d = Math.hypot(dx, dy);
      const pen = nextR + rr - d;
      if (pen > 0 && d > 1e-6) {
        ox += (dx / d) * pen;
        oy += (dy / d) * pen;
      }
    }
    const extraSpecs = geo.extraFlippers;
    if (extraSpecs && extraSpecs.length && world.extraFlippers) {
      for (let ei = 0; ei < extraSpecs.length; ei++) {
        const ef = world.extraFlippers[ei];
        if (!ef) continue;
        const L = extraFlipperLine(extraSpecs[ei], ef.a);
        const c = closestOnSeg(ball.x, ball.y, L.p.x, L.p.y, L.q.x, L.q.y);
        const rr = L.r0 + (L.r1 - L.r0) * c.t;
        const dx = ball.x - c.x;
        const dy = ball.y - c.y;
        const d = Math.hypot(dx, dy);
        const pen = nextR + rr - d;
        if (pen > 0 && d > 1e-6) {
          ox += (dx / d) * pen;
          oy += (dy / d) * pen;
        }
      }
    }
  }

  const shift = Math.hypot(ox, oy);
  if (shift > 1e-6 && shift <= dr * 2.2) {
    const nx = ball.x + ox;
    const ny = ball.y + oy;
    if (hasRoomForRadius(ball, nextR, world, nx, ny, 0.05)) {
      ball.x = nx;
      ball.y = ny;
      ball.r = nextR;
    }
  }
}

/**
 * Resolve a single circle contact against a surface with outward unit normal (nx, ny),
 * penetration `pen`, restitution `e`, surface velocity (vcx, vcy), tangential friction `mu`,
 * and optional effective mass transfer factor `massFactor` (1.0 for rigid/infinite mass).
 * Returns incoming normal speed.
 */
export function resolveContact(ball, nx, ny, pen, e, vcx = 0, vcy = 0, mu = 0.02, massFactor = 1) {
  ball.x += nx * pen;
  ball.y += ny * pen;
  const rvx = ball.vx - vcx;
  const rvy = ball.vy - vcy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0;
  // Eliminate micro-bounce chatter when resting gently
  const effE = -vn < 42 ? 0 : e;
  const jn = -(1 + effE) * vn * massFactor;
  ball.vx += jn * nx;
  ball.vy += jn * ny;
  // dt-invariant Coulomb tangential friction: impulse bounded by mu * jn
  const tx = rvx - vn * nx;
  const ty = rvy - vn * ny;
  const vt = Math.hypot(tx, ty);
  if (vt > 1e-6 && mu > 0) {
    const jt = Math.min(vt, mu * jn);
    const invVt = jt / vt;
    ball.vx -= tx * invVt;
    ball.vy -= ty * invVt;
  }
  return -vn;
}

/** Check and update a per-ball cooldown timestamp without allocating keys or closures. */
function isCoolReady(cool, id, t, gap) {
  if ((cool[id] || 0) > t) return false;
  cool[id] = t + gap;
  return true;
}

/** Give a ball at least `kick` speed along normal (nx, ny). */
function kickOut(ball, nx, ny, kick) {
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < kick) {
    ball.vx += nx * (kick - vn);
    ball.vy += ny * (kick - vn);
  }
}

/** Project a point onto a ramp centerline polyline, returning progress [0..1] and unit tangent. */
export function projectOnRamp(ramp, x, y) {
  const pts = ramp.pts;
  let bestD2 = Infinity;
  let bestSeg = 0;
  let bestT = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const c = closestOnSeg(x, y, a[0], a[1], b[0], b[1]);
    const dx = x - c.x;
    const dy = y - c.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      bestSeg = i;
      bestT = c.t;
    }
  }
  const a = pts[bestSeg];
  const b = pts[bestSeg + 1];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const segLen = Math.hypot(dx, dy) || 1;
  const distAlong = ramp.cumLen[bestSeg] + bestT * segLen;
  return {
    prog: ramp.totalLen > 0 ? distAlong / ramp.totalLen : 0,
    tx: dx / segLen,
    ty: dy / segLen,
    dist: Math.sqrt(bestD2),
  };
}

/** Collide a single playfield ball (layer 0) against walls, targets, bumpers, posts, flippers. */
function collidePlayfieldBall(ball, world, events, rand, dt) {
  const t = world.time;
  const geo = world.geo;
  const cool = ball.cool;
  const br = ball.r || R;
  const kickScale = ball.kickScale ?? 1;

  // Static walls + one-way shooter gate (when closed for this ball)
  const segs = geo.segs;
  const totalSegs = ball.gate && geo.gate ? segs.length + 1 : segs.length;
  for (let i = 0; i < totalSegs; i++) {
    const s = i < segs.length ? segs[i] : geo.gate;
    // Skip dropped drop-targets and currently hidden dynamic stand-up targets
    if (s.kind === 'dropTarget' && world.dropTargets[s.targetId]) continue;
    if (s.kind === 'standTarget' && world.hiddenTargets && world.hiddenTargets[s.targetId]) continue;

    const c = closestOnSeg(ball.x, ball.y, s.a[0], s.a[1], s.b[0], s.b[1]);
    let dx = ball.x - c.x;
    let dy = ball.y - c.y;
    const d = Math.hypot(dx, dy);
    const reach = br + s.t;
    if (d >= reach) continue;

    if (d < 1e-6) {
      dx = 0;
      dy = -1;
    } else {
      dx /= d;
      dy /= d;
    }

    const vin = resolveContact(ball, dx, dy, reach - d, s.e, 0, 0, s.mu ?? 0.02);

    if (s.kind === 'kicker') {
      if (vin > 55 && dx * s.kick[0] + dy * s.kick[1] > 0.45 && isCoolReady(cool, s.id, t, 0.14)) {
        const turn = (rand() * 2 - 1) * 0.14;
        const cs = Math.cos(turn);
        const sn = Math.sin(turn);
        const kx = s.kick[0] * cs - s.kick[1] * sn;
        const ky = s.kick[0] * sn + s.kick[1] * cs;
        const mag = world.slingKick * kickScale * (0.92 + rand() * 0.16);
        ball.vx = kx * mag;
        ball.vy = ky * mag;
        events.push({ kind: 'sling', side: s.side, x: c.x, y: c.y, ballId: ball.id });
      }
    } else if (s.kind === 'standTarget') {
      if (vin > 35 && isCoolReady(cool, s.id, t, 0.18)) {
        events.push({ kind: 'target', id: s.targetId, bank: s.bank, x: c.x, y: c.y, ballId: ball.id });
      }
    } else if (s.kind === 'dropTarget') {
      if (vin > 35 && !world.dropTargets[s.targetId] && isCoolReady(cool, s.id, t, 0.15)) {
        world.dropTargets[s.targetId] = true;
        events.push({ kind: 'dropTarget', id: s.targetId, bank: s.bank, x: c.x, y: c.y, ballId: ball.id });
      }
    } else if (vin > 360 && isCoolReady(cool, 'wall', t, 0.1)) {
      events.push({ kind: 'wall', v: vin, x: c.x, y: c.y, ballId: ball.id });
    }
  }

  // Circles: bumpers, circular targets & rubber posts (skipping temporarily lowered dynamic posts)
  for (let i = 0; i < geo.circles.length; i++) {
    const o = geo.circles[i];
    if (world.hiddenCircles && world.hiddenCircles[o.id]) continue;
    let dx = ball.x - o.x;
    let dy = ball.y - o.y;
    const d = Math.hypot(dx, dy);
    const reach = br + o.r;
    if (d >= reach) continue;
    if (d < 1e-6) {
      dx = 0;
      dy = -1;
    } else {
      dx /= d;
      dy /= d;
    }
    const vin = resolveContact(ball, dx, dy, reach - d, o.e, 0, 0, 0.015);
    if (o.kind === 'bumper' && isCoolReady(cool, o.id, t, 0.1)) {
      const turn = (rand() * 2 - 1) * 0.26;
      const cs = Math.cos(turn);
      const sn = Math.sin(turn);
      const kx = dx * cs - dy * sn;
      const ky = dx * sn + dy * cs;
      const kick = (o.kick ?? world.bumperKick) * kickScale;
      kickOut(ball, kx, ky, kick);
      events.push({ kind: 'bumper', id: o.id, index: o.index, x: o.x, y: o.y, ballId: ball.id });
    } else if (o.kind === 'targetCircle') {
      if (vin > 35 && isCoolReady(cool, o.id, t, 0.18)) {
        events.push({ kind: 'target', id: o.targetId, bank: o.bank, x: o.x, y: o.y, ballId: ball.id });
      }
    } else if (o.kind === 'post') {
      // Break razor-thin dead-centre equilibrium on vertical crown drops (e.g., x === XC on centre post)
      if (dy < -0.6 && Math.abs(dx) < 0.08 && Math.abs(ball.vx) < 25) {
        const dir = Math.abs(dx) > 1e-4 ? Math.sign(dx) : (rand() < 0.5 ? -1 : 1);
        ball.vx += dir * 32;
        ball.x += dir * 0.4;
      }
      if (vin > 320 && isCoolReady(cool, o.id, t, 0.12)) {
        events.push({ kind: 'post', x: o.x, y: o.y, v: vin, ballId: ball.id });
      }
    }
  }

  // Dynamic kinematic capsules (e.g., Moby-Dick's moving surfaced white whale):
  // surface velocity (vx, vy) is added at contact just like a moving flipper.
  if (world.kinematicCapsules && world.kinematicCapsules.length > 0) {
    for (let i = 0; i < world.kinematicCapsules.length; i++) {
      const cap = world.kinematicCapsules[i];
      if (!cap || !cap.active) continue;
      const c = closestOnSeg(ball.x, ball.y, cap.a[0], cap.a[1], cap.b[0], cap.b[1]);
      let dx = ball.x - c.x;
      let dy = ball.y - c.y;
      const d = Math.hypot(dx, dy);
      const reach = br + cap.r;
      if (d >= reach) continue;
      if (d < 1e-6) {
        dx = 0;
        dy = -1;
      } else {
        dx /= d;
        dy /= d;
      }
      const vx = cap.vx || 0;
      const vy = cap.vy || 0;
      const vin = resolveContact(ball, dx, dy, reach - d, cap.e ?? 0.56, vx, vy, cap.mu ?? 0.03);
      const minVin = cap.minVin ?? 42;
      const coolMap = cap.globalCooldown ? world.cool : cool;
      if (vin > minVin && isCoolReady(coolMap, cap.id, t, cap.cooldown ?? 0.6)) {
        events.push({
          kind: cap.eventKind || 'kinematicHit',
          id: cap.id,
          x: c.x,
          y: c.y,
          vx,
          vy,
          vin,
          ballId: ball.id,
        });
      }
    }
  }

  // Flippers: tapered capsules using real contact normal, restitution, and surface velocity (omega x r, scale 1.0)
  const fSpec = geo.flippers || null;
  ball.onFlipper = false;
  ball.onFlipperSide = null;
  for (let si = 0; si < SIDES.length; si++) {
    const side = SIDES[si];
    const f = world.flippers[side];
    const L = flipperLine(side, f.a, fSpec);
    const c = closestOnSeg(ball.x, ball.y, L.p.x, L.p.y, L.q.x, L.q.y);
    const rr = L.r0 + (L.r1 - L.r0) * c.t;
    let dx = ball.x - c.x;
    let dy = ball.y - c.y;
    const d = Math.hypot(dx, dy);
    const reach = br + rr;
    if (d >= reach + 2.0) continue;
    ball.onFlipper = true;
    ball.onFlipperSide = side;

    if (d < 1e-6) {
      dx = 0;
      dy = -1;
    } else {
      dx /= d;
      dy /= d;
    }

    // Angular velocity in screen coordinates (left: -w is upward CCW; right: +w is upward CW)
    const om = side === 'left' ? f.w : -f.w;
    const swingingUp = f.w < -0.5;
    const still = Math.abs(f.w) < 0.5;
    const raised = f.a < -0.15;

    // Lowered still flipper: gentle elastomer hysteresis slows very fast tangential skids
    // while preserving smooth, monotonic exit speed vs drop speed and free cradle-drop rolls.
    if (still && !raised && d < reach + 1.5) {
      const tx = -dy;
      const ty = dx;
      const vt = ball.vx * tx + ball.vy * ty;
      const absVt = Math.abs(vt);
      if (absVt > 240) {
        const excess = absVt - 240;
        const decel = Math.sign(vt) * (0.008 * absVt * excess) * dt;
        const clamped = Math.abs(decel) > absVt ? vt : decel;
        ball.vx -= tx * clamped;
        ball.vy -= ty * clamped;
      }
    }

    if (d >= reach) continue;

    if (still) {
      // Raised still flipper (cradle): low restitution (~0.08), low rolling friction (~0.03) -> rolls to crook and rests < 0.4 s
      // Lowered still flipper (dead/live catch): capped elastomer friction (mu <= 0.22) and smooth restitution
      // so 440 u/s drops exit cleanly around 120-180 u/s and exit speed rises physically with drop speed.
      const vnIn = -(ball.vx * dx + ball.vy * dy);
      let e = 0.08;
      let mu = 0.03;
      if (!raised) {
        const impact = Math.max(0, Math.min(1, (vnIn - 180) / 340));
        e = 0.05 + 0.09 * impact;
        const grip = Math.max(0, Math.min(1, (vnIn - 180) / 150));
        mu = 0.03 + 0.20 * grip;
      }
      resolveContact(ball, dx, dy, reach - d, e, 0, 0, mu);
    } else if (swingingUp) {
      // Active upward flip: surface velocity omega x r scaled by per-table elastomer/bat inertia transfer
      // so each table's solenoid omegaUp & transfer produce honest, distinct shot feel without saturating VMAX.
      const fTransfer = fSpec && fSpec.transfer ? fSpec.transfer : FLIP_TRANSFER;
      const rx = c.x + dx * rr - L.p.x;
      const ry = c.y + dy * rr - L.p.y;
      const vcx = -om * ry * fTransfer;
      const vcy = om * rx * fTransfer;

      const hit = resolveContact(ball, dx, dy, reach - d, FLIP_E, vcx, vcy, 0.04);
      const flipKey = side === 'left' ? 'flipHit-left' : 'flipHit-right';
      if (hit > 110 && isCoolReady(cool, flipKey, t, 0.11)) {
        events.push({ kind: 'flipHit', side, t: c.t, x: c.x, y: c.y, ballId: ball.id });
      }
    } else {
      // Flipper returning down: true surface velocity omega x r (scale 1.0)
      const rx = c.x + dx * rr - L.p.x;
      const ry = c.y + dy * rr - L.p.y;
      const vcx = -om * ry;
      const vcy = om * rx;
      resolveContact(ball, dx, dy, reach - d, 0.10, vcx, vcy, 0.04);
    }
  }

  // Optional extra/upper flippers (same tapered capsule collision & surface velocity model)
  const extraSpecs = geo.extraFlippers;
  if (extraSpecs && extraSpecs.length && world.extraFlippers) {
    for (let ei = 0; ei < extraSpecs.length; ei++) {
      const efSpec = extraSpecs[ei];
      const f = world.extraFlippers[ei];
      if (!f) continue;
      const L = extraFlipperLine(efSpec, f.a);
      const c = closestOnSeg(ball.x, ball.y, L.p.x, L.p.y, L.q.x, L.q.y);
      const rr = L.r0 + (L.r1 - L.r0) * c.t;
      let dx = ball.x - c.x;
      let dy = ball.y - c.y;
      const d = Math.hypot(dx, dy);
      const reach = br + rr;
      if (d >= reach + 2.0) continue;
      ball.onFlipper = true;
      ball.onFlipperSide = efSpec.side;

      if (d < 1e-6) {
        dx = 0;
        dy = -1;
      } else {
        dx /= d;
        dy /= d;
      }

      const dir = efSpec.dir ?? (efSpec.side === 'left' ? 1 : -1);
      const om = dir * f.w;
      const swingingUp = f.w < -0.5;
      const still = Math.abs(f.w) < 0.5;
      const raised = f.a < efSpec.up + (efSpec.rest - efSpec.up) * 0.28;

      if (still && !raised && d < reach + 1.5) {
        const tx = -dy;
        const ty = dx;
        const vt = ball.vx * tx + ball.vy * ty;
        const absVt = Math.abs(vt);
        if (absVt > 240) {
          const excess = absVt - 240;
          const decel = Math.sign(vt) * (0.008 * absVt * excess) * dt;
          const clamped = Math.abs(decel) > absVt ? vt : decel;
          ball.vx -= tx * clamped;
          ball.vy -= ty * clamped;
        }
      }

      if (d >= reach) continue;

      if (still) {
        const vnIn = -(ball.vx * dx + ball.vy * dy);
        let e = 0.08;
        let mu = 0.03;
        if (!raised) {
          const impact = Math.max(0, Math.min(1, (vnIn - 180) / 340));
          e = 0.05 + 0.09 * impact;
          const grip = Math.max(0, Math.min(1, (vnIn - 180) / 150));
          mu = 0.03 + 0.20 * grip;
        }
        resolveContact(ball, dx, dy, reach - d, e, 0, 0, mu);
      } else if (swingingUp) {
        const fTransfer = efSpec.transfer ?? FLIP_TRANSFER;
        const rx = c.x + dx * rr - L.p.x;
        const ry = c.y + dy * rr - L.p.y;
        const vcx = -om * ry * fTransfer;
        const vcy = om * rx * fTransfer;
        const hit = resolveContact(ball, dx, dy, reach - d, FLIP_E, vcx, vcy, 0.04);
        const flipKey = `flipHit-${efSpec.id}`;
        if (hit > 110 && isCoolReady(cool, flipKey, t, 0.11)) {
          events.push({
            kind: 'flipHit',
            side: efSpec.side,
            extraFlipperId: efSpec.id,
            t: c.t,
            x: c.x,
            y: c.y,
            ballId: ball.id,
          });
        }
      } else {
        const rx = c.x + dx * rr - L.p.x;
        const ry = c.y + dy * rr - L.p.y;
        const vcx = -om * ry;
        const vcy = om * rx;
        resolveContact(ball, dx, dy, reach - d, 0.10, vcx, vcy, 0.04);
      }
    }
  }
}

/** Collide an elevated ramp ball (layer 1) against ONLY its ramp's own rail segments. */
function collideRampBall(ball, ramp) {
  const segs = ramp.segs;
  const br = ball.r || R;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const c = closestOnSeg(ball.x, ball.y, s.a[0], s.a[1], s.b[0], s.b[1]);
    let dx = ball.x - c.x;
    let dy = ball.y - c.y;
    const d = Math.hypot(dx, dy);
    const reach = br + s.t;
    if (d >= reach) continue;
    if (d < 1e-6) {
      dx = 0;
      dy = -1;
    } else {
      dx /= d;
      dy /= d;
    }
    resolveContact(ball, dx, dy, reach - d, 0.12, 0, 0, 0.002);
  }
}

/** Elastic ball-vs-ball collision for multiball (only between balls on the same layer). */
function resolveBallPair(a, b, world, events) {
  if (a.layer !== b.layer || a.scoopId || b.scoopId) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const minD = (a.r || R) + (b.r || R);
  if (d >= minD) return;
  const nx = d > 1e-6 ? dx / d : 1;
  const ny = d > 1e-6 ? dy / d : 0;
  const pen = (minD - d) * 0.5;
  a.x -= nx * pen;
  a.y -= ny * pen;
  b.x += nx * pen;
  b.y += ny * pen;
  const vn = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (vn >= 0) return;
  const j = -(1 + 0.88) * vn * 0.5;
  a.vx -= j * nx;
  a.vy -= j * ny;
  b.vx += j * nx;
  b.vy += j * ny;
  if (-vn > 180 && (world.cool.clack || 0) <= world.time) {
    world.cool.clack = world.time + 0.1;
    events.push({ kind: 'clack', x: (a.x + b.x) * 0.5, y: (a.y + b.y) * 0.5 });
  }
}

/** Check ramp entrance, ramp apex/exit, scoops, rollover lanes, spinners, and orbits for a ball. */
function checkSensors(ball, px, py, world, events, dt, rand) {
  const geo = world.geo;
  const t = world.time;
  const br = ball.r || R;

  // 1. Elevated ramp progression (layer === 1)
  if (ball.layer === 1) {
    const ramp = geo.rampsById[ball.rampId];
    if (!ramp) {
      ball.layer = 0;
      ball.rampId = null;
      return;
    }
    const proj = projectOnRamp(ramp, ball.x, ball.y);
    ball.rampProg = proj.prog;

    // Score once the ball crosses the ramp apex
    if (!ball.rampScored && proj.prog >= ramp.apex) {
      ball.rampScored = true;
      events.push({ kind: 'ramp', id: ramp.id, x: ball.x, y: ball.y, ballId: ball.id });
    }

    // Realistic wireform physics: no uphill push while climbing; once past the apex,
    // only a gentle downward 3D wireform slope (~180 u/s^2) guides the ball smoothly around the upper bend.
    const forwardSpeed = ball.vx * proj.tx + ball.vy * proj.ty;
    if (proj.prog >= ramp.apex) {
      const targetReturnSpeed = ramp.returnSpeed ?? 520;
      if (forwardSpeed < targetReturnSpeed) {
        const slopeAccel = 180;
        ball.vx += proj.tx * slopeAccel * dt;
        ball.vy += proj.ty * slopeAccel * dt;
      }
    }

    // Exit at the end of the wireform rail into the inlane
    if (proj.prog >= 0.96) {
      ball.layer = 0;
      ball.rampId = null;
      ball.rampProg = 0;
      ball.rampScored = false;
      ball.vx = ramp.exitVx + (rand() - 0.5) * 24;
      ball.vy = ramp.exitVy;
      events.push({ kind: 'rampExit', id: ramp.id, x: ball.x, y: ball.y, ballId: ball.id });
      return;
    }

    // Rolled back out of the ramp entrance (too weak to crest)
    if (!ball.rampScored && proj.prog <= 0.02 && forwardSpeed < -40) {
      ball.layer = 0;
      ball.rampId = null;
      ball.rampProg = 0;
      return;
    }
    return;
  }

  // 2. Ramp entrances (layer === 0 -> layer === 1)
  for (let i = 0; i < geo.ramps.length; i++) {
    const ramp = geo.ramps[i];
    const ent = ramp.entry;
    if (ball.vy < -180 && py >= ent.y && ball.y < ent.y) {
      if (ball.x >= ent.x0 && ball.x <= ent.x1) {
        const speed = Math.hypot(ball.vx, ball.vy);
        if (speed >= ramp.minSpeed) {
          const p0 = ramp.pts[0];
          const p1 = ramp.pts[1];
          const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) || 1;
          const ux = (p1[0] - p0[0]) / len;
          const uy = (p1[1] - p0[1]) / len;
          // Require ball trajectory reasonably aligned with ramp mouth (no grazing teleports)
          const align = (ball.vx * ux + ball.vy * uy) / speed;
          if (align >= 0.58) {
            ball.layer = 1;
            ball.rampId = ramp.id;
            ball.rampProg = 0.04;
            ball.rampScored = false;
            const railT = ramp.segs && ramp.segs[0] ? ramp.segs[0].t : 5;
            const maxOff = Math.max(0, ramp.halfWidth - railT - br);
            const off = Math.max(-maxOff, Math.min(maxOff, ball.x - p0[0]));
            ball.x = p0[0] + off;
            ball.y = p0[1] + uy * 4;
            events.push({ kind: 'rampEnter', id: ramp.id, x: ball.x, y: ball.y, ballId: ball.id });
            return;
          }
        }
      }
    }
  }

  // 3. Scoops / Saucers
  for (let i = 0; i < geo.scoops.length; i++) {
    const sc = geo.scoops[i];
    if (ball.scoopCool > t) continue;
    // Check if another ball already occupies this scoop
    if (world.scoopBusy[sc.id]) continue;
    const d = Math.hypot(ball.x - sc.x, ball.y - sc.y);
    if (d < sc.r * 0.85) {
      ball.x = sc.x;
      ball.y = sc.y;
      ball.vx = 0;
      ball.vy = 0;
      ball.scoopId = sc.id;
      ball.scoopTimer = sc.holdTime;
      world.scoopBusy[sc.id] = ball.id;
      events.push({ kind: 'scoop', id: sc.id, x: sc.x, y: sc.y, ballId: ball.id });
      return;
    }
  }

  // 4. Top rollover lanes
  const cool = ball.cool;
  for (let i = 0; i < geo.lanes.length; i++) {
    const lane = geo.lanes[i];
    if ((py - lane.y) * (ball.y - lane.y) <= 0 && py !== ball.y) {
      if (ball.x > lane.x0 && ball.x < lane.x1) {
        if (isCoolReady(cool, lane.coolId, t, 0.35)) {
          events.push({
            kind: 'lane',
            index: lane.index,
            fromLaunch: ball.ridingLaunch,
            x: (lane.x0 + lane.x1) * 0.5,
            y: lane.y,
            ballId: ball.id,
          });
          ball.ridingLaunch = false;
        }
      }
    }
  }

  // 5. Mechanical spinners
  for (let i = 0; i < geo.spinners.length; i++) {
    const sp = geo.spinners[i];
    if ((py - sp.y) * (ball.y - sp.y) <= 0 && py !== ball.y) {
      if (ball.x >= sp.x0 && ball.x <= sp.x1) {
        if (isCoolReady(cool, sp.coolId, t, 0.16)) {
          events.push({
            kind: 'spinner',
            id: sp.id,
            speed: Math.abs(ball.vy),
            dir: ball.vy < 0 ? -1 : 1,
            x: (sp.x0 + sp.x1) * 0.5,
            y: sp.y,
            ballId: ball.id,
          });
        }
      }
    }
  }

  // 5b. Playfield circular rollovers (e.g. Alice's Garden behind the little door & Cheshire Grin)
  if (geo.rollovers && geo.rollovers.length > 0) {
    for (let i = 0; i < geo.rollovers.length; i++) {
      const rv = geo.rollovers[i];
      if (world.hiddenRollovers && world.hiddenRollovers[rv.id]) continue;
      const d = Math.hypot(ball.x - rv.x, ball.y - rv.y);
      if (d < rv.r + br * 0.5) {
        if (isCoolReady(cool, rv.coolId, t, rv.cooldown ?? 0.55)) {
          events.push({
            kind: 'rollover',
            id: rv.id,
            x: rv.x,
            y: rv.y,
            ballId: ball.id,
          });
        }
      }
    }
  }

  // 6. Orbits / Loops around the top arch
  const dArch = Math.hypot(ball.x - ARCH.cx, ball.y - ARCH.cy);
  const inOrbitBand = ball.y < ARCH.cy + 15 && dArch > ARCH.r - WALL_T - br - 86;

  if (ball.ridingLaunch && ball.y > ARCH.cy + 80 && ball.x < LANE_X - 20) {
    ball.ridingLaunch = false;
  }

  if (!inOrbitBand) {
    if (ball.orbit && t - ball.orbit.enteredAt > 0.85) {
      ball.orbit = null;
    }
  } else if (!ball.orbit) {
    if (!ball.ridingLaunch && ball.gate && ball.vy < -180 && ball.y > ARCH.cy - 140) {
      ball.orbit = { side: ball.x < ARCH.cx ? 'left' : 'right', enteredAt: t };
    }
  } else {
    const side = ball.orbit.side;
    const crossed =
      (side === 'left' && ball.x > ARCH.cx + 115 && ball.vy > -120) ||
      (side === 'right' && ball.x < ARCH.cx - 115 && ball.vy > -120);
    if (crossed) {
      ball.orbit = null;
      if (isCoolReady(cool, 'orbit', t, 0.7)) {
        events.push({ kind: 'orbit', side, x: ball.x, y: ball.y, ballId: ball.id });
      }
    }
  }
}

/**
 * Advance the physics world by one fixed step (STEP = 1/240 s).
 * Mutates `world` in place and returns an array of physics events.
 * `input`: { left, right, pull, tilted }
 */
export function stepPhysics(world, input = {}, rand = Math.random) {
  const events = [];
  world.time += STEP;

  // 1. Update flipper solenoid targets & angular velocity (angles integrated inside substeps so recoil takes effect)
  const fSpec = world.geo.flippers || null;
  const fUp = fSpec ? fSpec.up : FLIP_UP;
  const fRest = fSpec ? fSpec.rest : FLIP_REST;
  const fOmegaUp = (fSpec && fSpec.omegaUp) || FLIP_OMEGA_UP;
  const fAlphaUp = (fSpec && fSpec.alphaUp) || FLIP_ALPHA_UP;
  const fOmegaDown = (fSpec && fSpec.omegaDown) || FLIP_OMEGA_DOWN;
  const fAlphaDown = (fSpec && fSpec.alphaDown) || FLIP_ALPHA_DOWN;
  for (let si = 0; si < SIDES.length; si++) {
    const side = SIDES[si];
    const f = world.flippers[side];
    const want = !!input[side] && !input.tilted;
    if (want && !f.up) {
      events.push({ kind: 'flip', side });
    }
    f.up = want;
    if (want) {
      if (f.a > fUp) {
        f.w = Math.max(-fOmegaUp, Math.min(0, f.w) - fAlphaUp * STEP);
      } else {
        f.a = fUp;
        f.w = 0;
      }
    } else if (f.a < fRest) {
      f.w = Math.min(fOmegaDown, Math.max(0, f.w) + fAlphaDown * STEP);
    } else {
      f.a = fRest;
      f.w = 0;
    }
  }

  const extraSpecs = world.geo.extraFlippers;
  const hasExtras = !!(extraSpecs && extraSpecs.length && world.extraFlippers);
  if (hasExtras) {
    for (let ei = 0; ei < extraSpecs.length; ei++) {
      const efSpec = extraSpecs[ei];
      const ef = world.extraFlippers[ei];
      if (!ef) continue;
      const want = !!input[efSpec.side] && !input.tilted;
      ef.up = want;
      if (want) {
        if (ef.a > efSpec.up) {
          ef.w = Math.max(-efSpec.omegaUp, Math.min(0, ef.w) - efSpec.alphaUp * STEP);
        } else {
          ef.a = efSpec.up;
          ef.w = 0;
        }
      } else if (ef.a < efSpec.rest) {
        ef.w = Math.min(efSpec.omegaDown, Math.max(0, ef.w) + efSpec.alphaDown * STEP);
      } else {
        ef.a = efSpec.rest;
        ef.w = 0;
      }
    }
  }

  const balls = world.balls;
  if (!balls.length) {
    for (let si = 0; si < SIDES.length; si++) {
      const f = world.flippers[SIDES[si]];
      if (f.w !== 0) {
        f.a = Math.max(fUp, Math.min(fRest, f.a + f.w * STEP));
        if (f.a <= fUp || f.a >= fRest) f.w = 0;
      }
    }
    if (hasExtras) {
      for (let ei = 0; ei < extraSpecs.length; ei++) {
        const efSpec = extraSpecs[ei];
        const ef = world.extraFlippers[ei];
        if (ef && ef.w !== 0) {
          ef.a = Math.max(efSpec.up, Math.min(efSpec.rest, ef.a + ef.w * STEP));
          if (ef.a <= efSpec.up || ef.a >= efSpec.rest) ef.w = 0;
        }
      }
    }
    return events;
  }

  // 2. Substep active balls & flipper sweep
  const n = computeSubsteps(
    balls,
    world.flippers,
    STEP,
    fSpec ? fSpec.len : FLIP_LEN,
    world.kinematicCapsules,
    hasExtras ? world.extraFlippers : null,
    hasExtras ? extraSpecs : null,
  );
  if (n > world.maxSubsteps) world.maxSubsteps = n;
  const dt = STEP / n;
  const g = world.gravity;
  const flow = world.currentField; // optional { ax, ay, yMin, yMax } for Tide Garden

  for (let k = 1; k <= n; k++) {
    for (let si = 0; si < SIDES.length; si++) {
      const f = world.flippers[SIDES[si]];
      if (f.w !== 0) {
        const nextA = f.a + f.w * dt;
        if (nextA <= fUp) {
          f.a = fUp;
          f.w = 0;
        } else if (nextA >= fRest) {
          f.a = fRest;
          f.w = 0;
        } else {
          f.a = nextA;
        }
      }
    }
    if (hasExtras) {
      for (let ei = 0; ei < extraSpecs.length; ei++) {
        const efSpec = extraSpecs[ei];
        const ef = world.extraFlippers[ei];
        if (ef && ef.w !== 0) {
          const nextA = ef.a + ef.w * dt;
          if (nextA <= efSpec.up) {
            ef.a = efSpec.up;
            ef.w = 0;
          } else if (nextA >= efSpec.rest) {
            ef.a = efSpec.rest;
            ef.w = 0;
          } else {
            ef.a = nextA;
          }
        }
      }
    }

    for (let bi = 0; bi < balls.length; bi++) {
      const b = balls[bi];
      if (b.scoopId) continue;
      if (b === world.plungerBall) continue;

      const px = b.x;
      const py = b.y;

      // Gravity (gentler incline on elevated chrome wireform ramps, ~3 deg vs 6.5 deg playfield)
      const gEff = b.layer === 1 ? g * 0.46 : g;
      b.vy += gEff * dt;

      // Optional flow-field current (Tide Garden upper playfield; supports stronger flow near lanes)
      if (flow && b.layer === 0 && b.y >= flow.yMin && b.y <= flow.yMax && b.x < LANE_X - 10) {
        let ax = flow.ax;
        if (flow.axTop !== undefined && flow.axBot !== undefined) {
          const u = (b.y - flow.yMin) / Math.max(1, flow.yMax - flow.yMin);
          ax = flow.axTop + (flow.axBot - flow.axTop) * u;
        }
        b.vx += ax * dt;
        b.vy += flow.ay * dt;
      }

      // Subtle dt-invariant rolling/air drag
      const drag = b.layer === 1 ? 0.015 : 0.032;
      const damp = Math.exp(-drag * dt);
      b.vx *= damp;
      b.vy *= damp;

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Update visual rolling phase
      const br = b.r || R;
      b.spinX += (b.vx * dt) / br;
      b.spinY += (b.vy * dt) / br;

      if (b.layer === 1) {
        const ramp = world.geo.rampsById[b.rampId];
        if (ramp) collideRampBall(b, ramp);
      } else {
        collidePlayfieldBall(b, world, events, rand, dt);
      }

      // Speed cap
      const v = Math.hypot(b.vx, b.vy);
      if (v > VMAX) {
        const s = VMAX / v;
        b.vx *= s;
        b.vy *= s;
      }

      checkSensors(b, px, py, world, events, dt, rand);
    }

    // Ball-vs-ball collisions in multiball
    if (balls.length > 1) {
      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          resolveBallPair(balls[i], balls[j], world, events);
        }
      }
    }
  }

  // 3. Post-step ball checks (smooth radius transitions, gate closing, outlane saver, drain, scoop timers, anti-stuck)
  for (let bi = 0; bi < balls.length; bi++) {
    const b = balls[bi];
    if (b === world.plungerBall) continue;

    if (b.targetR !== undefined && b.targetR !== b.r) {
      stepBallRadius(b, world, STEP);
    }

    if (b.scoopId) {
      // Scoops handled by game/table rules (some auto-eject, Star Atlas waits for player fire)
      continue;
    }

    const br = b.r || R;

    // Close shooter gate once ball cleanly enters main playfield
    if (!b.gate && b.layer === 0 && b.x < LANE_X - WALL_T - br - 6) {
      b.gate = true;
      events.push({ kind: 'enteredField', ballId: b.id });
    }

    // Ball fell back down the shooter lane onto plunger
    if (b.layer === 0 && b.x > LANE_X && b.y >= PLUNGER_TOP - br - 1 && b.vy >= 0) {
      events.push({ kind: 'returnedToPlunger', ballId: b.id });
      continue;
    }

    // Outlane ball saver / kickback solenoid (always on in Calm mode, or earned per-side save feature in Classic)
    // Pure initial kick impulse only — no mid-air forces after launch.
    if (
      (world.outlaneSaver || world.outlaneSaveLeft || world.outlaneSaveRight) &&
      !input.tilted &&
      b.layer === 0 &&
      b.vy > 0
    ) {
      const saveY = world.outlaneSaver ? OUTLANE_SAVER_Y : (world.outlaneSaveY ?? OUTLANE_SAVER_Y);
      const outX = world.geo.outX ?? OUT_GUIDE_X;
      if (b.y > saveY) {
        const inLeftOut = b.x < outX;
        const inRightOut = b.x > mirrorX(outX) && b.x < LANE_X;
        if (inLeftOut && (world.outlaneSaver || world.outlaneSaveLeft)) {
          const earned = !world.outlaneSaver && world.outlaneSaveLeft;
          if (earned) world.outlaneSaveLeft = false;
          // Pure solenoid kick straight up the outlane into the upper playfield / deflector (zero mid-air boost)
          b.vy = -Math.min(VMAX * 0.92, Math.sqrt(2 * g * 1350));
          b.vx = 18;
          b.y = saveY - 2;
          events.push({ kind: 'outlaneSave', side: 'left', earned, x: b.x, y: b.y, ballId: b.id });
        } else if (inRightOut && (world.outlaneSaver || world.outlaneSaveRight)) {
          const earned = !world.outlaneSaver && world.outlaneSaveRight;
          if (earned) world.outlaneSaveRight = false;
          b.vy = -Math.min(VMAX * 0.92, Math.sqrt(2 * g * 1350));
          b.vx = -18;
          b.y = saveY - 2;
          events.push({ kind: 'outlaneSave', side: 'right', earned, x: b.x, y: b.y, ballId: b.id });
        }
      }
    }

    // Drain below flippers (check before isOutside so a fast draining ball never counts as out-of-bounds)
    if (b.layer === 0 && b.y > DRAIN_Y && b.x < LANE_X) {
      events.push({ kind: 'drain', ballId: b.id, x: b.x, y: b.y });
      continue;
    }

    // Safety bounds check
    if (isOutside(b)) {
      world.resets++;
      events.push({ kind: 'outsideReset', ballId: b.id });
      continue;
    }

    // Gentle anti-stuck nudge if stationary off the flippers and outside shooter lane
    const spd = Math.hypot(b.vx, b.vy);
    if (spd < 22 && !b.onFlipper && b.x < LANE_X - 8 && b.layer === 0) {
      b.still += STEP;
      if (b.still > 2.4) {
        b.still = 0;
        b.vx = (rand() < 0.5 ? -1 : 1) * (110 + rand() * 70);
        b.vy = -340;
        events.push({ kind: 'autoNudge', ballId: b.id });
      }
    } else {
      b.still = 0;
    }
  }

  return events;
}
