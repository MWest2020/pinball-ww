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
export const FLIP_LEN = 88;
export const FLIP_R0 = 9.5;
export const FLIP_R1 = 6;
export const FLIP_REST = 0.54; // radians (~31 deg), pointing down-inward
export const FLIP_UP = -0.40; // radians (~-23 deg), pointing up-inward
export const FLIP_OMEGA_UP = 20.5; // peak upward angular velocity (rad/s)
export const FLIP_ALPHA_UP = 4000; // solenoid angular acceleration (rad/s^2)
export const FLIP_OMEGA_DOWN = 32;
export const FLIP_ALPHA_DOWN = 3600;
export const FLIP_E = 0.36; // restitution on active upward flip

export const PLUNGER_TOP = 942;
export const PLUNGER_PULL = 42;
export const PULL_FULL = 0.85; // seconds to pull plunger all the way
export const TAP_POWER = 0.50; // quick tap launches with medium strength into top lanes
export const DRAIN_Y = 986;

export const BASE_GRAVITY = 1320;
export const VMAX = 2400;
export const OUT_GUIDE_X = 68;
export const OUTLANE_SAVER_Y = 842;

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
export function flipperLine(side, a) {
  const p = PIVOTS[side];
  const dir = side === 'left' ? 1 : -1;
  return {
    p,
    q: { x: p.x + dir * Math.cos(a) * FLIP_LEN, y: p.y + Math.sin(a) * FLIP_LEN },
    r0: FLIP_R0,
    r1: FLIP_R1,
  };
}

/** Plunger launch speed for pull power p in [0, 1] and effective gravity g. */
export function launchSpeed(p, g = BASE_GRAVITY) {
  const q = Math.max(0, Math.min(1, p));
  // Tuned so pulls ~0.3/0.5/0.7 land cleanly in top lanes 2/1/0 and full pull (1.0) makes the orbit
  const rise = 882 + 122 * q + 56 * Math.pow(q, 7);
  return Math.sqrt(2 * g * rise);
}

/** Create a new ball object at (x, y). */
let nextBallId = 1;
export function createBall(x = LANE_CX, y = PLUNGER_TOP - R, vx = 0, vy = 0) {
  return {
    id: nextBallId++,
    x,
    y,
    vx,
    vy,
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
  ball.x = LANE_CX;
  ball.y = PLUNGER_TOP + pull * PLUNGER_PULL - R;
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
 * fast flipper sweep can close more than SUB_SHARE * R in one substep.
 */
export function computeSubsteps(balls, flippers, dt = STEP) {
  let maxBallV = 0;
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.scoopId) continue;
    const v = Math.hypot(b.vx, b.vy);
    if (v > maxBallV) maxBallV = v;
  }
  const flipMove =
    (Math.abs(flippers.left.w) > 0 || Math.abs(flippers.right.w) > 0)
      ? Math.max(Math.abs(flippers.left.w), Math.abs(flippers.right.w)) * (FLIP_LEN + FLIP_R1)
      : 0;
  const maxClosing = Math.min(maxBallV, VMAX * 1.05) + flipMove;
  return Math.max(2, Math.ceil((maxClosing * dt) / (R * SUB_SHARE)));
}

/**
 * Resolve a single circle contact against a surface with outward unit normal (nx, ny),
 * penetration `pen`, restitution `e`, surface velocity (vcx, vcy), and tangential friction `mu`.
 * Returns incoming normal speed.
 */
export function resolveContact(ball, nx, ny, pen, e, vcx = 0, vcy = 0, mu = 0.02) {
  ball.x += nx * pen;
  ball.y += ny * pen;
  const rvx = ball.vx - vcx;
  const rvy = ball.vy - vcy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0;
  // Eliminate micro-bounce chatter when resting gently
  const effE = -vn < 42 ? 0 : e;
  const jn = -(1 + effE) * vn;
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
function collidePlayfieldBall(ball, world, events, rand) {
  const t = world.time;
  const geo = world.geo;
  const cool = ball.cool;

  // Static walls + one-way shooter gate (when closed for this ball)
  const segs = geo.segs;
  const totalSegs = ball.gate && geo.gate ? segs.length + 1 : segs.length;
  for (let i = 0; i < totalSegs; i++) {
    const s = i < segs.length ? segs[i] : geo.gate;
    // Skip dropped drop-targets
    if (s.kind === 'dropTarget' && world.dropTargets[s.targetId]) continue;

    const c = closestOnSeg(ball.x, ball.y, s.a[0], s.a[1], s.b[0], s.b[1]);
    let dx = ball.x - c.x;
    let dy = ball.y - c.y;
    const d = Math.hypot(dx, dy);
    const reach = R + s.t;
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
        const mag = world.slingKick * (0.92 + rand() * 0.16);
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

  // Circles: bumpers & rubber posts
  for (let i = 0; i < geo.circles.length; i++) {
    const o = geo.circles[i];
    let dx = ball.x - o.x;
    let dy = ball.y - o.y;
    const d = Math.hypot(dx, dy);
    const reach = R + o.r;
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
      const kick = o.kick ?? world.bumperKick;
      kickOut(ball, kx, ky, kick);
      events.push({ kind: 'bumper', id: o.id, index: o.index, x: o.x, y: o.y, ballId: ball.id });
    } else if (o.kind === 'post' && vin > 320 && isCoolReady(cool, o.id, t, 0.12)) {
      events.push({ kind: 'post', x: o.x, y: o.y, v: vin, ballId: ball.id });
    }
  }

  // Flippers: tapered capsules using real contact normal, restitution, and surface velocity (omega x r, scale 1.0)
  ball.onFlipper = false;
  ball.onFlipperSide = null;
  for (let si = 0; si < SIDES.length; si++) {
    const side = SIDES[si];
    const f = world.flippers[side];
    const L = flipperLine(side, f.a);
    const c = closestOnSeg(ball.x, ball.y, L.p.x, L.p.y, L.q.x, L.q.y);
    const rr = L.r0 + (L.r1 - L.r0) * c.t;
    let dx = ball.x - c.x;
    let dy = ball.y - c.y;
    const d = Math.hypot(dx, dy);
    const reach = R + rr;
    if (d >= reach + 2.0) continue;
    ball.onFlipper = true;
    ball.onFlipperSide = side;
    if (d >= reach) continue;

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

    if (still) {
      // Raised still flipper (cradle): low restitution (~0.1), low rolling friction (~0.05) -> rolls to crook and rests
      // Lowered still flipper (live/dead catch): low restitution absorbs incoming energy
      const e = raised ? 0.1 : 0.12;
      const mu = raised ? 0.05 : 0.03;
      resolveContact(ball, dx, dy, reach - d, e, 0, 0, mu);
    } else if (swingingUp) {
      // Active upward flip: true surface velocity omega x r at the contact point (scale 1.0)
      const rx = c.x + dx * rr - L.p.x;
      const ry = c.y + dy * rr - L.p.y;
      const vcx = -om * ry;
      const vcy = om * rx;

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
      resolveContact(ball, dx, dy, reach - d, 0.12, vcx, vcy, 0.04);
    }
  }
}

/** Collide an elevated ramp ball (layer 1) against ONLY its ramp's own rail segments. */
function collideRampBall(ball, ramp) {
  const segs = ramp.segs;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const c = closestOnSeg(ball.x, ball.y, s.a[0], s.a[1], s.b[0], s.b[1]);
    let dx = ball.x - c.x;
    let dy = ball.y - c.y;
    const d = Math.hypot(dx, dy);
    const reach = R + s.t;
    if (d >= reach) continue;
    if (d < 1e-6) {
      dx = 0;
      dy = -1;
    } else {
      dx /= d;
      dy /= d;
    }
    resolveContact(ball, dx, dy, reach - d, 0.2, 0, 0, 0.01);
  }
}

/** Elastic ball-vs-ball collision for multiball (only between balls on the same layer). */
function resolveBallPair(a, b, world, events) {
  if (a.layer !== b.layer || a.scoopId || b.scoopId) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const minD = 2 * R;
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
function checkSensors(ball, px, py, world, events, dt) {
  const geo = world.geo;
  const t = world.time;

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

    // Gentle forward rail slope once past apex (or assisting momentum around tight upper bend)
    const forwardSpeed = ball.vx * proj.tx + ball.vy * proj.ty;
    if (proj.prog >= ramp.apex) {
      // Wireform return rail gently accelerates ball down to the inlane
      const targetReturnSpeed = ramp.returnSpeed ?? 560;
      if (forwardSpeed < targetReturnSpeed) {
        ball.vx += proj.tx * 780 * dt;
        ball.vy += proj.ty * 780 * dt;
      }
    } else if (proj.prog > 0.08 && forwardSpeed > 90) {
      // Smooth guide rail assist over upper curve scaled to table gravity so solid shots crest cleanly
      const assist = world.gravity * 0.30;
      ball.vx += proj.tx * assist * dt;
      ball.vy += proj.ty * assist * dt;
    }

    // Exit at the end of the wireform rail into the inlane
    if (proj.prog >= 0.96) {
      ball.layer = 0;
      ball.rampId = null;
      ball.rampProg = 0;
      ball.rampScored = false;
      ball.vx = ramp.exitVx;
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
          if (align >= 0.72) {
            ball.layer = 1;
            ball.rampId = ramp.id;
            ball.rampProg = 0.04;
            ball.rampScored = false;
            const maxOff = Math.max(0, ramp.halfWidth - R - 2);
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

  // 6. Orbits / Loops around the top arch
  const dArch = Math.hypot(ball.x - ARCH.cx, ball.y - ARCH.cy);
  const inOrbitBand = ball.y < ARCH.cy + 15 && dArch > ARCH.r - WALL_T - R - 86;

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

  // 1. Update flippers (solenoid angular acceleration so short taps give soft passes and full flips snap crisply)
  const fromA = { left: world.flippers.left.a, right: world.flippers.right.a };
  for (let si = 0; si < SIDES.length; si++) {
    const side = SIDES[si];
    const f = world.flippers[side];
    const want = !!input[side] && !input.tilted;
    if (want && !f.up) {
      events.push({ kind: 'flip', side });
    }
    f.up = want;
    if (want) {
      if (f.a > FLIP_UP) {
        const nextW = Math.max(-FLIP_OMEGA_UP, Math.min(0, f.w) - FLIP_ALPHA_UP * STEP);
        const nextA = Math.max(FLIP_UP, f.a + nextW * STEP);
        f.w = (nextA - f.a) / STEP;
        f.a = nextA;
      } else {
        f.a = FLIP_UP;
        f.w = 0;
      }
    } else if (f.a < FLIP_REST) {
      const nextW = Math.min(FLIP_OMEGA_DOWN, Math.max(0, f.w) + FLIP_ALPHA_DOWN * STEP);
      const nextA = Math.min(FLIP_REST, f.a + nextW * STEP);
      f.w = (nextA - f.a) / STEP;
      f.a = nextA;
    } else {
      f.a = FLIP_REST;
      f.w = 0;
    }
  }

  const balls = world.balls;
  if (!balls.length) return events;

  // 2. Substep active balls
  const n = computeSubsteps(balls, world.flippers, STEP);
  if (n > world.maxSubsteps) world.maxSubsteps = n;
  const dt = STEP / n;
  const endA = { left: world.flippers.left.a, right: world.flippers.right.a };
  const g = world.gravity;
  const flow = world.currentField; // optional { ax, ay, yMin, yMax } for Tide Garden

  for (let k = 1; k <= n; k++) {
    const frac = k / n;
    world.flippers.left.a = fromA.left + (endA.left - fromA.left) * frac;
    world.flippers.right.a = fromA.right + (endA.right - fromA.right) * frac;

    for (let bi = 0; bi < balls.length; bi++) {
      const b = balls[bi];
      if (b.scoopId) continue;
      if (b === world.plungerBall) continue;

      const px = b.x;
      const py = b.y;

      // Gravity (slightly gentler incline on elevated ramps)
      const gEff = b.layer === 1 ? g * 0.62 : g;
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
      b.spinX += (b.vx * dt) / R;
      b.spinY += (b.vy * dt) / R;

      if (b.layer === 1) {
        const ramp = world.geo.rampsById[b.rampId];
        if (ramp) collideRampBall(b, ramp);
      } else {
        collidePlayfieldBall(b, world, events, rand);
      }

      // Speed cap
      const v = Math.hypot(b.vx, b.vy);
      if (v > VMAX) {
        const s = VMAX / v;
        b.vx *= s;
        b.vy *= s;
      }

      checkSensors(b, px, py, world, events, dt);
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

  // Restore exact end-of-step flipper angles
  world.flippers.left.a = endA.left;
  world.flippers.right.a = endA.right;

  // 3. Post-step ball checks (gate closing, outlane saver, drain, scoop timers, anti-stuck)
  for (let bi = 0; bi < balls.length; bi++) {
    const b = balls[bi];
    if (b === world.plungerBall) continue;

    if (b.scoopId) {
      // Scoops handled by game/table rules (some auto-eject, Star Atlas waits for player fire)
      continue;
    }

    // Close shooter gate once ball cleanly enters main playfield
    if (!b.gate && b.layer === 0 && b.x < LANE_X - WALL_T - R - 6) {
      b.gate = true;
      events.push({ kind: 'enteredField', ballId: b.id });
    }

    // Ball fell back down the shooter lane onto plunger
    if (b.layer === 0 && b.x > LANE_X && b.y >= PLUNGER_TOP - R - 1 && b.vy >= 0) {
      events.push({ kind: 'returnedToPlunger', ballId: b.id });
      continue;
    }

    // Outlane ball saver (always on in Calm mode, or when active on a table)
    if (world.outlaneSaver && b.layer === 0 && b.y > OUTLANE_SAVER_Y && b.vy > 0) {
      const inLeftOut = b.x < OUT_GUIDE_X;
      const inRightOut = b.x > mirrorX(OUT_GUIDE_X) && b.x < LANE_X;
      if (inLeftOut || inRightOut) {
        const side = inLeftOut ? 'left' : 'right';
        b.vy = -Math.sqrt(2 * g * 520);
        b.vx = side === 'left' ? 28 : -28;
        b.y = OUTLANE_SAVER_Y - 2;
        events.push({ kind: 'outlaneSave', side, x: b.x, y: b.y, ballId: b.id });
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
