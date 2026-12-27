import test from 'node:test';
import assert from 'node:assert/strict';

import {
  STEP,
  R,
  XL,
  WALL_T,
  LANE_X,
  XC,
  ARCH,
  DRAIN_Y,
  createRng,
  mirrorX,
  closestOnSeg,
} from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { measureClassicRange as measureClassicRangeModel } from './bots.mjs';
import { TABLE_IDS, TABLE_LIST } from '../../web/js/tables/index.js';
import {
  WHALE_SURFACE_TIME,
  WHALE_SOUND_TIME,
  WHALE_MAX_SPEED,
  WHALE_HALF_LEN,
  WHALE_RADIUS,
  WHALE_LANE,
  GAM_SHIPS,
  SPOUTER_IDS,
  DOUBLOON_TARGET,
  CENTRE_POST,
  whalePoseAt,
} from '../../web/js/tables/moby.js';
import {
  TABLE_MISSIONS,
  FINALE_CLASSIC_DURATION,
  createMissionState,
  handleMissionEvent,
  stepMissionTimers,
} from '../../web/js/missions.js';
import { STRINGS, t, formatFinaleSummary } from '../../web/js/i18n.js';
import { createAudio } from '../../web/js/audio.js';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

/** Bot reading per-table flipper spec (geo.flippers.pivots & len). */
function makeTableBot() {
  const st = { left: 0, right: 0, cool: { left: 0, right: 0 } };
  return (g) => {
    const inp = {};
    const fSpec = g.world.geo.flippers;
    const pivots = fSpec.pivots;
    const reach = (fSpec.len || 90) + 10;
    for (const side of ['left', 'right']) {
      if (st[side] > 0) {
        st[side]--;
        inp[side] = true;
        if (st[side] === 0) st.cool[side] = 40;
        continue;
      }
      if (st.cool[side] > 0) {
        st.cool[side]--;
        continue;
      }
      const p = pivots[side];
      for (const b of g.world.balls) {
        if (b.layer || b.scoopId) continue;
        const dx = side === 'left' ? b.x - p.x : p.x - b.x;
        if (dx > -5 && dx < reach && b.y > p.y - 75 && b.y < p.y + 8 && b.vy > -30) {
          st[side] = 60;
          inp[side] = true;
          break;
        }
      }
    }
    if (g.tableState && g.tableState.telescopeActive && Math.floor(g.world.time * 4) % 3 === 0) {
      inp.right = true;
    }
    return inp;
  };
}

test('Moby-Dick is registered after Alice with own geometry, lower third, whale >= 2-ball-width clearance, clean wireforms, and monotonic skill shot', () => {
  assert.deepEqual(TABLE_IDS.slice(0, 5), ['lantern', 'tide', 'atlas', 'alice', 'moby']);
  assert.ok(TABLE_LIST.length >= 5);
  assert.equal(TABLE_LIST[4].id, 'moby');

  const moby = createGame('moby', 'classic', { seed: 1 }).world.geo;
  for (const otherId of ['lantern', 'tide', 'atlas', 'alice']) {
    const other = createGame(otherId, 'classic', { seed: 1 }).world.geo;
    const sameLower =
      moby.flippers.pivots.left.x === other.flippers.pivots.left.x &&
      moby.flippers.pivots.left.y === other.flippers.pivots.left.y &&
      moby.flippers.len === other.flippers.len &&
      moby.flippers.rest === other.flippers.rest;
    assert.equal(sameLower, false, `Moby-Dick lower third must differ from ${otherId}`);
  }

  // Outlane channel & entry post >= 31 u
  const post = moby.circles.find((c) => c.id === 'outpost-left');
  const guide = moby.segs.find((s) => s.kind === 'guide' && s.a[0] === post.x && s.a[1] === post.y);
  const chanW = post.x - guide.t - (XL + WALL_T);
  const postW = post.x - post.r - (XL + WALL_T);
  assert.ok(chanW >= 31, `Moby outlane channel must be >= 31 u, got ${chanW.toFixed(1)} u`);
  assert.ok(postW >= 31, `Moby outlane post clearance must be >= 31 u, got ${postW.toFixed(1)} u`);

  // Whale lane widened grandly (halfSpan >= 48) while speed <= 60 u/s and >= 2 ball widths (56 u) clearance along its ENTIRE sea lane path
  assert.ok(WHALE_LANE.halfSpan >= 48, `Widened whale lane halfSpan must be >= 48, got ${WHALE_LANE.halfSpan}`);
  const twoBallWidths = 4 * R; // 56 u
  for (let i = 0; i <= 120; i++) {
    const p = (Math.PI * 2 * i) / 120;
    for (const omega of [WHALE_LANE.omega, WHALE_LANE.finaleOmega]) {
      const pose = whalePoseAt(p, omega);
      const spd = Math.hypot(pose.vx, pose.vy);
      assert.ok(spd <= WHALE_MAX_SPEED, `Whale speed must be <= ${WHALE_MAX_SPEED} u/s, got ${spd.toFixed(2)} u/s`);

      // Check clearance against outer walls
      const minX = Math.min(pose.ax, pose.bx) - WHALE_RADIUS;
      const maxX = Math.max(pose.ax, pose.bx) + WHALE_RADIUS;
      assert.ok(minX - (XL + WALL_T) >= twoBallWidths, `Whale too close to left wall: ${(minX - (XL + WALL_T)).toFixed(1)} u`);
      assert.ok((LANE_X - WALL_T) - maxX >= twoBallWidths, `Whale too close to right wall: ${((LANE_X - WALL_T) - maxX).toFixed(1)} u`);

      // Check clearance against every playfield circle (bumpers, posts, Doubloon target)
      for (const c of moby.circles) {
        if (c.dynamic) continue;
        const cl = closestOnSeg(c.x, c.y, pose.ax, pose.ay, pose.bx, pose.by);
        const clear = Math.hypot(c.x - cl.x, c.y - cl.y) - c.r - WHALE_RADIUS;
        assert.ok(
          clear >= twoBallWidths,
          `Whale clearance to ${c.id} must be >= ${twoBallWidths} u, got ${clear.toFixed(1)} u at phase ${p.toFixed(2)}`,
        );
      }

      // Check clearance against all playfield guide segments, lane dividers, and stand-up targets
      for (const s of moby.segs) {
        if (s.kind === 'arch' || s.kind === 'wall' || s.kind === 'apron') continue;
        for (const end of [s.a, s.b]) {
          const cl = closestOnSeg(end[0], end[1], pose.ax, pose.ay, pose.bx, pose.by);
          const clear = Math.hypot(end[0] - cl.x, end[1] - cl.y) - s.t - WHALE_RADIUS;
          assert.ok(
            clear >= twoBallWidths,
            `Whale clearance to seg ${s.id} must be >= ${twoBallWidths} u, got ${clear.toFixed(1)} u`,
          );
        }
      }

      // Check clearance against scoops/saucers
      for (const sc of moby.scoops) {
        const cl = closestOnSeg(sc.x, sc.y, pose.ax, pose.ay, pose.bx, pose.by);
        const clear = Math.hypot(sc.x - cl.x, sc.y - cl.y) - sc.r - WHALE_RADIUS;
        assert.ok(
          clear >= twoBallWidths,
          `Whale clearance to scoop ${sc.id} must be >= ${twoBallWidths} u, got ${clear.toFixed(1)} u`,
        );
      }

      // Check clearance against Masthead Ramp entry mouth and rails at EVERY surfaced lane position
      for (const ramp of moby.ramps) {
        const { x0, x1, y: ey } = ramp.entry;
        assert.ok(
          maxX < x0,
          `Surfaced whale (maxX=${maxX.toFixed(1)}) must never cover ${ramp.id} entry mouth (x0=${x0.toFixed(1)}) at phase ${p.toFixed(2)}`,
        );
        for (const end of [[x0, ey], [x1, ey]]) {
          const cl = closestOnSeg(end[0], end[1], pose.ax, pose.ay, pose.bx, pose.by);
          const clear = Math.hypot(end[0] - cl.x, end[1] - cl.y) - WHALE_RADIUS;
          assert.ok(
            clear >= 2 * R,
            `Surfaced whale clearance to ${ramp.id} entry must be >= ${2 * R} u, got ${clear.toFixed(1)} u at phase ${p.toFixed(2)}`,
          );
        }
        for (const rail of [ramp.leftRail, ramp.rightRail]) {
          for (let ri = 0; ri < rail.length - 1; ri++) {
            for (const end of [rail[ri], rail[ri + 1]]) {
              const cl = closestOnSeg(end[0], end[1], pose.ax, pose.ay, pose.bx, pose.by);
              const clear = Math.hypot(end[0] - cl.x, end[1] - cl.y) - 5 - WHALE_RADIUS;
              assert.ok(
                clear >= 2 * R,
                `Surfaced whale clearance to ${ramp.id} rail must be >= ${2 * R} u, got ${clear.toFixed(1)} u at phase ${p.toFixed(2)}`,
              );
            }
            for (const wEnd of [[pose.ax, pose.ay], [pose.bx, pose.by]]) {
              const cl = closestOnSeg(wEnd[0], wEnd[1], rail[ri][0], rail[ri][1], rail[ri + 1][0], rail[ri + 1][1]);
              const clear = Math.hypot(wEnd[0] - cl.x, wEnd[1] - cl.y) - 5 - WHALE_RADIUS;
              assert.ok(
                clear >= 2 * R,
                `Surfaced whale endpoint clearance to ${ramp.id} rail must be >= ${2 * R} u, got ${clear.toFixed(1)} u at phase ${p.toFixed(2)}`,
              );
            }
          }
        }
      }
    }
  }

  // Wireforms: Masthead Ramp 0% overlap with bumpers, Doubloon, saucer, and whale path; area <= 15%
  assert.equal(moby.ramps.length, 1);
  const ramp = moby.ramps[0];
  const areaPct = ((ramp.totalLen * ramp.halfWidth * 2) / 445000) * 100;
  assert.ok(areaPct <= 15, `Masthead Ramp area must be <= 15%, got ${areaPct.toFixed(1)}%`);
  const checkPts = [
    ...moby.circles.filter((c) => c.kind === 'bumper' || c.kind === 'targetCircle').map((c) => ({ x: c.x, y: c.y, r: c.r, id: c.id })),
    ...moby.scoops.map((s) => ({ x: s.x, y: s.y, r: s.r, id: s.id })),
  ];
  for (const pt of checkPts) {
    for (const rail of [ramp.leftRail, ramp.rightRail]) {
      for (let i = 0; i < rail.length - 1; i++) {
        const c = closestOnSeg(pt.x, pt.y, rail[i][0], rail[i][1], rail[i + 1][0], rail[i + 1][1]);
        const clearance = Math.hypot(pt.x - c.x, pt.y - c.y) - pt.r - 2.7;
        assert.ok(clearance > 0, `${pt.id} overlaps mastheadRamp rail (clearance=${clearance.toFixed(1)} u)`);
      }
    }
  }

  // Monotonic skill shot plunger bands (2 -> 1 -> 0 -> orbit, >= 0.15 per lane, 0 dead spots)
  const outcomes = [];
  for (let idx = 0; idx <= 34; idx++) {
    const p = 0.15 + idx * 0.025;
    const g = createGame('moby', 'classic', { seed: 3 });
    for (let i = 0; i < 3; i++) {
      g.frameEvents = [];
      stepFixed(g, { pull: true, pullAmount: p });
    }
    let out = null;
    for (let i = 0; i < Math.round(3.0 / STEP); i++) {
      g.frameEvents = [];
      const ev = stepFixed(g, {});
      const b = g.world.balls[0];
      const l = ev.find((e) => e.kind === 'lane');
      if (l) {
        out = l.index;
        break;
      }
      if (b && b.x < 105 && b.y < 274) {
        out = -1;
        break;
      }
    }
    assert.notEqual(out, null, `moby: plunger dead spot at pull ${p.toFixed(3)}`);
    outcomes.push({ p, out });
  }
  for (let i = 1; i < outcomes.length; i++) {
    assert.ok(outcomes[i].out <= outcomes[i - 1].out, `moby: non-monotonic plunger at p=${outcomes[i].p.toFixed(3)}`);
  }
  for (const lane of [2, 1, 0]) {
    const span = outcomes.filter((o) => o.out === lane).length * 0.025;
    assert.ok(span >= 0.15, `moby: lane ${lane} band must be >= 0.15, got ${span.toFixed(3)}`);
  }
});

test('Moby-Dick reachability from a cradle: masthead ramp (>= 5 windows), windSpinner, gam orbit, saucer, doubloon, Spouter-Inn targets, and whale', (tCtx) => {
  const fSpec = createGame('moby', 'classic', { seed: 7 }).world.geo.flippers;
  const best = { mastheadRamp: 0, windSpinner: 0, orbit: 0, whaleboats: 0, doubloon: 0, spouterInn: 0, whale: 0 };

  for (const side of ['left', 'right']) {
    const g0 = createGame('moby', 'classic', { seed: 7 });
    const b0 = g0.world.balls[0];
    g0.world.plungerBall = null;
    g0.phase = 'playing';
    b0.gate = true;
    g0.world.flippers[side].a = fSpec.up;
    g0.world.flippers[side].up = true;
    b0.x = side === 'left' ? 92 : mirrorX(92);
    b0.y = 770;
    b0.vx = 0;
    b0.vy = 200;
    runSteps(g0, Math.round(1.0 / STEP), { [side]: true });
    const sx = b0.x;
    const sy = b0.y;

    for (const whaleOn of [false, true]) {
      const wins = {
        mastheadRamp: new Set(),
        windSpinner: new Set(),
        orbit: new Set(),
        whaleboats: new Set(),
        doubloon: new Set(),
        spouterInn: new Set(),
        whale: new Set(),
      };
      for (let d = 0; d <= 520; d += 5) {
        const g = createGame('moby', 'classic', { seed: 7 });
        const b = g.world.balls[0];
        g.world.plungerBall = null;
        g.phase = 'playing';
        b.gate = true;
        g.tableState.whaleSurfaced = whaleOn;
        g.tableState.whaleTimer = 30;
        g.world.flippers[side].a = fSpec.up;
        g.world.flippers[side].up = true;
        b.x = sx;
        b.y = sy;
        b.vx = 0;
        b.vy = 0;

        runSteps(g, Math.round((d / 1000) / STEP), {});
        const bucket = Math.floor(d / 20);
        for (let i = 0; i < Math.round(2.5 / STEP); i++) {
          g.frameEvents = [];
          const ev = stepFixed(g, { [side]: i < 36 });
          for (const e of ev) {
            if (!whaleOn) {
              if (e.kind === 'ramp' && e.id === 'mastheadRamp') wins.mastheadRamp.add(bucket);
              if (e.kind === 'spinner' && e.id === 'windSpinner') wins.windSpinner.add(bucket);
              if (e.kind === 'orbit') wins.orbit.add(bucket);
              if (e.kind === 'scoop' && e.id === 'whaleboats') wins.whaleboats.add(bucket);
              if (e.kind === 'target' && e.id === 'doubloon') wins.doubloon.add(bucket);
              if (e.kind === 'target' && e.bank === 'spouterInn') wins.spouterInn.add(bucket);
            } else if (e.kind === 'whaleHit') {
              wins.whale.add(bucket);
            }
          }
          if (ev.some((e) => e.kind === 'drain')) break;
        }
      }
      for (const k of Object.keys(best)) {
        best[k] = Math.max(best[k], wins[k].size);
      }
    }
  }

  tCtx.diagnostic(`Moby cradle 20ms windows: ${JSON.stringify(best)}`);
  assert.ok(best.mastheadRamp >= 5, `mastheadRamp windows must be >= 5, got ${best.mastheadRamp}`);
  assert.ok(best.windSpinner >= 3, `windSpinner lane windows must be >= 3, got ${best.windSpinner}`);
  assert.ok(best.orbit >= 3, `gam orbit windows must be >= 3, got ${best.orbit}`);
  assert.ok(best.whaleboats >= 3, `whaleboats saucer windows must be >= 3, got ${best.whaleboats}`);
  assert.ok(best.doubloon >= 3, `doubloon target windows must be >= 3, got ${best.doubloon}`);
  assert.ok(best.spouterInn >= 3, `spouterInn targets windows must be >= 3, got ${best.spouterInn}`);
  assert.ok(best.whale >= 3, `whale windows must be >= 3, got ${best.whale}`);
});

test('The White Whale: moves only in real play time, surfaces/sounds ~6 s, adds velocity at contact, counts hits only while surfaced, and never traps the ball (>= 20 seeds)', () => {
  // 1. Moves ONLY in real play time (stationary on plunger, during return, and when tilted)
  {
    const g = createGame('moby', 'classic', { seed: 11 });
    const x0 = g.tableState.whaleX;
    const t0 = g.tableState.whaleTimer;
    runSteps(g, Math.round(3.0 / STEP), {}); // phase === 'ready'
    assert.equal(g.tableState.whaleX, x0, 'Whale must not move while ball waits on plunger');
    assert.equal(g.tableState.whaleTimer, t0, 'Whale timer must not tick while waiting on plunger');

    g.phase = 'returning';
    g.returnTimer = 2.0;
    runSteps(g, Math.round(1.0 / STEP), {});
    assert.equal(g.tableState.whaleX, x0, 'Whale must not move during ball return');

    // Now enter real play (cradled on raised flipper) -> whale moves & surfaces ~6 s then sounds ~6 s!
    const fSpec = g.world.geo.flippers;
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.world.flippers.left.a = fSpec.up;
    g.world.flippers.left.up = true;
    b.x = fSpec.pivots.left.x + 26;
    b.y = fSpec.pivots.left.y - 44;
    b.vx = 0;
    b.vy = 0;

    runSteps(g, Math.round(1.0 / STEP), { left: true });
    assert.notEqual(g.tableState.whaleX, x0, 'Whale must move during real play');
    assert.equal(g.tableState.whaleSurfaced, true, 'Whale should still be surfaced at 1 s');

    // Advance past ~6 s surface window -> whale sounds!
    runSteps(g, Math.round((WHALE_SURFACE_TIME - 0.8) / STEP), { left: true });
    assert.equal(g.tableState.whaleSurfaced, false, 'Whale should sound after ~6 s surfaced');
    const zoneBefore = g.tableState.whaleZone;

    // Advance past ~6 s sound window -> whale resurfaces in a NEW zone!
    runSteps(g, Math.round((WHALE_SOUND_TIME + 0.3) / STEP), { left: true });
    assert.equal(g.tableState.whaleSurfaced, true, 'Whale should surface again after ~6 s sounded');
    assert.notEqual(g.tableState.whaleZone, zoneBefore, 'Whale should surface in a new place on the sea lane');
  }

  // 2. Contact adds the whale's surface velocity (compare rightward vs leftward motion on identical head-on bounce)
  {
    const runImpact = (phase) => {
      const g = createGame('moby', 'classic', { seed: 12 });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      g.tableState.whaleSurfaced = true;
      g.tableState.whaleTimer = 6.0;
      g.tableState.whalePhase = phase;
      const pose = whalePoseAt(phase);
      g.tableState.whaleX = pose.x;
      g.tableState.whaleY = pose.y;
      g.tableState.whaleVx = pose.vx;
      g.tableState.whaleVy = pose.vy;
      g.tableState.whaleAx = pose.ax;
      g.tableState.whaleAy = pose.ay;
      g.tableState.whaleBx = pose.bx;
      g.tableState.whaleBy = pose.by;
      // Move ball off plunger BEFORE stepping so returnedToPlunger never resets phase to 'ready'
      b.x = pose.bx + WHALE_RADIUS + R + 2;
      b.y = pose.by;
      b.vx = -260;
      b.vy = 0;
      stepFixed(g, {});
      const cap = g.world.kinematicCapsules[0];
      b.x = cap.b[0] + WHALE_RADIUS + R + 2;
      b.y = cap.b[1];
      b.vx = -260;
      b.vy = 0;
      const ev = runSteps(g, 24);
      assert.ok(ev.some((e) => e.kind === 'whaleHit'), 'Ball should hit surfaced whale');
      return { vx: b.vx, whaleVx: cap.vx };
    };

    const hitRightMoving = runImpact(0.0); // whale moving RIGHT (+51.5 u/s) into approaching ball
    const hitLeftMoving = runImpact(Math.PI); // whale moving LEFT (-51.5 u/s) away from approaching ball
    assert.ok(hitRightMoving.whaleVx > 40, 'Phase 0 whale should move right');
    assert.ok(hitLeftMoving.whaleVx < -40, 'Phase PI whale should move left');
    assert.ok(
      hitRightMoving.vx > hitLeftMoving.vx + 70,
      `Whale velocity must transfer at contact (right-moving exit=${hitRightMoving.vx.toFixed(1)} vs left-moving exit=${hitLeftMoving.vx.toFixed(1)})`,
    );
  }

  // 3. Sighting hits ONLY count while surfaced (sounded whale lets ball pass cleanly over the wake!)
  {
    const g = createGame('moby', 'classic', { seed: 13 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.tableState.whaleSurfaced = false;
    g.tableState.whaleTimer = 6.0;
    const pose = whalePoseAt(0);
    b.x = pose.x;
    b.y = pose.y + 42;
    b.vx = 0;
    b.vy = -700;
    const ev = runSteps(g, Math.round(0.22 / STEP));
    assert.equal(ev.some((e) => e.kind === 'whaleHit'), false, 'Sounded whale must NOT register sighting hits');
    assert.equal(g.tableState.whaleHits, 0);
    assert.ok(b.y < pose.y - 30, `Ball must pass freely over sounded whale wake, got y=${b.y.toFixed(1)}`);
  }

  // 4. Never traps the ball: over >= 20 seeds of bot play, 0 autoNudge events near whale lane, maxStill <= 2.4 s, 0 resets
  for (let s = 1; s <= 20; s++) {
    const g = createGame('moby', 'calm', { seed: 400 + s });
    const bot = makeTableBot();
    const r = createRng(s * 31);
    const stillTime = Object.create(null);
    let maxStill = 0;
    let whaleLaneAutoNudges = 0;

    const steps = Math.round(35 / STEP);
    for (let i = 0; i < steps; i++) {
      const inp = bot(g);
      if (g.phase === 'ready') {
        inp.pull = i % 160 < 55;
        inp.pullAmount = 0.2 + r() * 0.7;
      }
      g.frameEvents = [];
      const ev = stepFixed(g, inp);

      for (const e of ev) {
        if (e.kind === 'autoNudge') {
          const bb = g.world.balls.find((x) => x.id === e.ballId);
          if (!bb || (bb.y >= WHALE_LANE.cy - 110 && bb.y <= WHALE_LANE.cy + 110)) {
            whaleLaneAutoNudges++;
          }
        }
      }

      for (const b of g.world.balls) {
        if (b === g.world.plungerBall || b.scoopId || b.onFlipper || b.x > LANE_X - 6) {
          stillTime[b.id] = 0;
          continue;
        }
        const spd = Math.hypot(b.vx, b.vy);
        if (spd < 25) {
          stillTime[b.id] = (stillTime[b.id] || 0) + STEP;
          if (stillTime[b.id] > maxStill) maxStill = stillTime[b.id];
        } else {
          stillTime[b.id] = 0;
        }
      }
    }
    assert.equal(
      whaleLaneAutoNudges,
      0,
      `Seed ${400 + s}: expected 0 autoNudge events near whale lane, got ${whaleLaneAutoNudges}`,
    );
    assert.ok(maxStill <= 2.4, `Seed ${400 + s}: ball still for ${maxStill.toFixed(2)} s (> 2.4 s)`);
    assert.equal(g.world.resets, 0, `Seed ${400 + s}: expected 0 out-of-bounds resets, got ${g.world.resets}`);
  }
});

test('Moby-Dick mechanics: 3-lock Whaleboats multiball, Doubloon jackpot grows with whale hits, Gam 8 ships + earned save, corposants, rising Finale centre post, audio', () => {
  // 1. 3 sightings light Doubloon; whale hits grow Doubloon Jackpot; hitting lit Doubloon collects it
  {
    const g = createGame('moby', 'classic', { seed: 21 });
    const jp0 = g.tableState.doubloonJackpot;
    g.tableEntry.onEvent(g, { kind: 'whaleHit', x: 216, y: 420 }, (p) => g.addScore(p), () => {});
    g.tableEntry.onEvent(g, { kind: 'whaleHit', x: 216, y: 420 }, (p) => g.addScore(p), () => {});
    assert.ok(g.tableState.doubloonJackpot > jp0, 'Doubloon Jackpot must grow with every whale hit');
    const grownJp = g.tableState.doubloonJackpot;

    for (let k = 0; k < 3; k++) {
      g.tableEntry.onEvent(g, { kind: 'ramp', id: 'mastheadRamp' }, (p) => g.addScore(p), () => {});
    }
    assert.equal(g.tableState.doubloonLit, true, '3 Masthead sightings must light the Doubloon');
    const before = g.score;
    g.tableEntry.onEvent(g, { kind: 'target', id: 'doubloon', bank: 'doubloon' }, (p) => g.addScore(p), () => {});
    assert.equal(g.score - before, grownJp, 'Lit Doubloon must award the grown Doubloon Jackpot');
    assert.equal(g.tableState.doubloonLit, false);
  }

  // 2. 3 locks in Lower the Boats saucer start 3-ball Whaleboats Multiball with jackpots on Masthead Ramp & surfaced Whale
  {
    const g = createGame('moby', 'classic', { seed: 22 });
    const sc = g.world.geo.scoops[0];
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;

    for (let lock = 1; lock <= 3; lock++) {
      b.scoopId = null;
      b.scoopCool = 0;
      delete g.world.scoopBusy[sc.id];
      b.x = sc.x;
      b.y = sc.y;
      b.vx = 0;
      b.vy = 0;
      runSteps(g, 5);
    }
    assert.equal(g.tableState.whaleMultiball, true, '3 locks must start Whaleboats Multiball');
    assert.ok(g.tableState.multiballSaverLeft >= 9.5, 'Whaleboats Multiball must arm ~10 s saver');
    runSteps(g, Math.round(1.0 / STEP), { left: true, right: true });
    assert.equal(g.world.balls.length, 3, 'Whaleboats Multiball must have 3 balls in play');

    const jpBefore = g.tableState.multiballJackpotsScored;
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'mastheadRamp' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.multiballJackpotsScored, jpBefore + 1, 'Masthead Ramp must award multiball jackpot');
    g.tableState.whaleSurfaced = true;
    g.tableEntry.onEvent(g, { kind: 'whaleHit', x: 216, y: 420 }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.multiballJackpotsScored, jpBefore + 2, 'Surfaced whale must award multiball jackpot');
  }

  // 3. Gam Orbit: 8 named ships -> Classic lights Extra Ball + earned outlane save (1 use, 20/20 escapes); Calm awards bonus
  {
    const gClassic = createGame('moby', 'classic', { seed: 23 });
    assert.equal(GAM_SHIPS.length, 8);
    for (let i = 0; i < 7; i++) {
      gClassic.tableEntry.onEvent(gClassic, { kind: 'orbit', side: 'left' }, (p) => gClassic.addScore(p), () => {});
      assert.equal(gClassic.tableState.gamFlags[i], true);
      assert.equal(gClassic.tableState.gamSaveLit, false);
    }
    gClassic.tableEntry.onEvent(gClassic, { kind: 'orbit', side: 'right' }, (p) => gClassic.addScore(p), () => {});
    assert.equal(gClassic.extraBallEarned, true, 'All 8 Gam flags in Classic must light Extra Ball');
    assert.equal(gClassic.tableState.gamSaveLit, true, 'All 8 Gam flags in Classic must arm earned outlane save');

    // Verify earned outlane save leaves the outlane cleanly 20/20 times on both sides
    for (const side of ['left', 'right']) {
      let escaped = 0;
      for (let s = 1; s <= 20; s++) {
        const gEsc = createGame('moby', 'classic', { seed: s });
        const bEsc = gEsc.world.balls[0];
        gEsc.world.plungerBall = null;
        gEsc.phase = 'playing';
        bEsc.gate = true;
        gEsc.tableState.gamSaveLit = true;
        gEsc.tableState.gamSaveTimer = 60;
        const ox = gEsc.world.geo.circles.find((c) => c.id === 'outpost-left').x;
        bEsc.x = side === 'left' ? 42 : mirrorX(42);
        bEsc.y = 700 + s * 2;
        bEsc.vx = 0;
        bEsc.vy = 250;
        let saved = false;
        let reOutlane = false;
        let prevY = bEsc.y;
        for (let i = 0; i < Math.round(4.0 / STEP); i++) {
          gEsc.frameEvents = [];
          gEsc.ballSaverLeft = 0;
          const ev = stepFixed(gEsc, {});
          if (ev.some((e) => e.kind === 'outlaneSave')) {
            if (saved) reOutlane = true;
            saved = true;
          }
          const bb = gEsc.world.balls[0];
          if (
            bb &&
            saved &&
            prevY < 800 &&
            bb.y >= 800 &&
            (bb.x < ox + 2 || (bb.x > mirrorX(ox) - 2 && bb.x < LANE_X))
          ) {
            reOutlane = true;
          }
          if (bb) prevY = bb.y;
          if (saved && bb && bb.y < 520) break;
        }
        if (saved && !reOutlane) escaped++;
      }
      assert.equal(escaped, 20, `Moby earned ${side} outlane save must escape 20/20 times, got ${escaped}/20`);
    }

    // Verify Calm awards bonus instead of Classic extra ball
    const gCalm = createGame('moby', 'calm', { seed: 24 });
    let before8 = 0;
    for (let i = 0; i < 8; i++) {
      if (i === 7) before8 = gCalm.score;
      gCalm.tableEntry.onEvent(gCalm, { kind: 'orbit', side: 'left' }, (p) => gCalm.addScore(p), () => {});
    }
    assert.ok(gCalm.score - before8 >= 700, '8th Gam flag in Calm must award Grand Gam bonus');
  }

  // 3b. Try-the-Wind left-centre spinner lane: grows Doubloon Jackpot, spots a Gam ship every 3rd rip, and counts toward Rank 3 (The Gam)
  {
    const gWind = createGame('moby', 'classic', { seed: 26 });
    const jp0 = gWind.tableState.doubloonJackpot;
    gWind.tableEntry.onEvent(gWind, { kind: 'spinner', id: 'windSpinner', speed: 800, x: 192, y: 540 }, (p) => gWind.addScore(p), () => {});
    assert.ok(gWind.tableState.doubloonJackpot > jp0, 'Try-the-Wind spinner must grow Doubloon Jackpot');
    assert.equal(gWind.tableState.windPips, 1);
    assert.equal(gWind.tableState.gamFlagsCount, 0);
    gWind.tableEntry.onEvent(gWind, { kind: 'spinner', id: 'windSpinner', speed: 800, x: 192, y: 540 }, (p) => gWind.addScore(p), () => {});
    assert.equal(gWind.tableState.windPips, 2);
    assert.equal(gWind.tableState.gamFlagsCount, 0);
    gWind.tableEntry.onEvent(gWind, { kind: 'spinner', id: 'windSpinner', speed: 800, x: 192, y: 540 }, (p) => gWind.addScore(p), () => {});
    assert.equal(gWind.tableState.windPips, 0, '3rd spinner rip resets Fair Wind pips');
    assert.equal(gWind.tableState.gamFlagsCount, 1, '3rd spinner rip spots the next Gam ship flag');

    // Also verify Rank 3 (The Gam) accepts Try-the-Wind spinner shots
    const msWind = createMissionState('moby', 'classic');
    msWind.rankIndex = 2;
    msWind.target = 2;
    assert.equal(handleMissionEvent(msWind, { kind: 'spinner', id: 'windSpinner' }).type, 'missionProgress');
    assert.equal(handleMissionEvent(msWind, { kind: 'spinner', id: 'windSpinner' }).type, 'missionComplete');
  }

  // 4. Centre post between flippers rises ONLY during Finale ball saver
  {
    const g = createGame('moby', 'classic', { seed: 25 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.x = 200;
    b.y = 400;
    runSteps(g, 3);
    assert.equal(g.tableState.centrePostUp, false, 'Centre post must be lowered during normal play');
    assert.equal(g.world.hiddenCircles[CENTRE_POST.id], true);

    // Start Finale ("The Chase - Third Day") -> ~10 s ball saver rises centre post & keeps banked boat locks intact!
    g.tableState.locks = 2;
    g.missions.rankIndex = 4;
    g.missions.completedRanks = 5;
    g.missions.phase = 'readyStart';
    g.notifyMissionEvent({ kind: 'scoop', id: 'whaleboats' });
    runSteps(g, 3);
    assert.equal(g.tableState.centrePostUp, true, 'Centre post must rise during Finale ball saver');
    assert.equal(g.world.hiddenCircles[CENTRE_POST.id], false);
    assert.equal(g.tableState.whaleMultiball, false, 'Finale must not switch on Whaleboats Multiball rules');
    assert.equal(g.tableState.locks, 2, 'Finale must preserve banked whaleboat locks');

    // Ball heading straight down the centre bounces off the raised centre post!
    b.x = CENTRE_POST.x;
    b.y = CENTRE_POST.y - 34;
    b.vx = 0;
    b.vy = 420;
    runSteps(g, 20);
    assert.ok(b.vy < 0 || b.y < CENTRE_POST.y, 'Raised Finale centre post must physically deflect centre drain');

    // Once Finale ball saver expires, centre post lowers cleanly
    g.ballSaverLeft = 0;
    g.tableState.multiballSaverLeft = 0;
    runSteps(g, 3);
    assert.equal(g.tableState.centrePostUp, false, 'Centre post must lower once Finale ball saver expires');
    assert.equal(g.world.hiddenCircles[CENTRE_POST.id], true);
  }

  // 5. Moby-Dick bespoke audio events synthesize cleanly
  const origWin = globalThis.window;
  let oscCount = 0;
  class FakeAC {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.state = 'running';
      this.destination = {};
    }
    createGain() {
      return {
        gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
    createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: { value: 1000, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} },
        Q: { value: 1 },
        connect() {},
      };
    }
    createBuffer(ch, len) {
      return { getChannelData: () => new Float32Array(len) };
    }
    createBufferSource() {
      return { buffer: null, connect() {}, start() {}, stop() {} };
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: { value: 440, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() {
          oscCount++;
        },
        stop() {},
      };
    }
  }
  globalThis.window = { AudioContext: FakeAC };
  try {
    const audio = createAudio(true);
    audio.setTable('moby');
    audio.unlock();
    audio.handleEvents([
      { kind: 'whaleSurface' },
      { kind: 'whaleSpout' },
      { kind: 'shipBell' },
      { kind: 'sighting' },
      { kind: 'woodCreak' },
    ]);
    assert.ok(oscCount >= 10, `Moby audio events should synthesize rich tones, got ${oscCount}`);
  } finally {
    globalThis.window = origWin;
  }
});

test('Moby-Dick missions advance in exact story order (5 ranks -> The Chase - Third Day finale) and all strings exist in nl and en', () => {
  const def = TABLE_MISSIONS.moby;
  const keys = [
    'table.moby.name',
    'table.moby.tagline',
    'table.moby.mechanic',
    def.storyKey,
    def.modeStartGoalKey,
    def.finaleStartGoalKey,
    def.finale.titleKey,
    def.finale.goalKey,
    def.finale.summaryKey,
    def.finale.summaryKeyOne,
    ...GAM_SHIPS.map((s) => `ship.${s}`),
    ...def.ranks.flatMap((r) => [r.titleKey, r.goalKey]),
  ];
  for (const k of keys) {
    assert.ok(STRINGS.en[k] && STRINGS.en[k].length > 0, `Missing en key: ${k}`);
    assert.ok(STRINGS.nl[k] && STRINGS.nl[k].length > 0, `Missing nl key: ${k}`);
  }
  for (const r of def.ranks) {
    for (const lang of ['en', 'nl']) {
      const goal = t(lang, r.goalKey);
      assert.ok(goal.includes(' '), `${lang} ${r.goalKey} must be a readable instruction`);
      assert.ok(goal.length <= 36, `${lang} ${r.goalKey} too long (${goal.length}): "${goal}"`);
    }
  }

  // Classic progression through all 5 ranks in story order
  const ms = createMissionState('moby', 'classic');

  // Rank 1: Call Me Ishmael (3 Spouter-Inn stand-up target hits)
  assert.equal(handleMissionEvent(ms, { kind: 'target', id: 'SI1', bank: 'spouterInn' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'target', id: 'SI2', bank: 'spouterInn' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'target', id: 'SI3', bank: 'spouterInn' }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'whaleboats' }).rank, 2);

  // Rank 2: The Quarter-Deck (2 Masthead Ramps)
  assert.equal(handleMissionEvent(ms, { kind: 'ramp', id: 'mastheadRamp' }).type, 'missionProgress');
  assert.equal(handleMissionEvent(ms, { kind: 'ramp', id: 'mastheadRamp' }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'whaleboats' }).rank, 3);

  // Rank 3: The Gam (2 orbits within 12 s; timeout resets)
  handleMissionEvent(ms, { kind: 'orbit', side: 'left' });
  stepMissionTimers(ms, 13, true);
  assert.equal(ms.progress, 0, 'Rank 3 Gam combo must reset after 12 s');
  handleMissionEvent(ms, { kind: 'orbit', side: 'left' });
  stepMissionTimers(ms, 4, true);
  assert.equal(handleMissionEvent(ms, { kind: 'orbit', side: 'right' }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'whaleboats' }).rank, 4);

  // Rank 4: The Candles (all 3 corposant bumpers within 20 s in Classic; NO timer in Calm!)
  handleMissionEvent(ms, { kind: 'bumper', index: 0 });
  handleMissionEvent(ms, { kind: 'bumper', index: 1 });
  stepMissionTimers(ms, 21, true);
  assert.equal(ms.progress, 0, 'Classic Rank 4 Candles must reset after 20 s');
  assert.deepEqual(ms.hitKeys, [], 'Classic Rank 4 Candles reset must clear hitKeys');
  handleMissionEvent(ms, { kind: 'bumper', index: 0 });
  handleMissionEvent(ms, { kind: 'bumper', index: 1 });
  assert.equal(handleMissionEvent(ms, { kind: 'bumper', index: 2 }).type, 'missionComplete');
  assert.equal(handleMissionEvent(ms, { kind: 'scoop', id: 'whaleboats' }).rank, 5);

  // Verify Calm Rank 4 has NO 20 s timer ("any time (calm)")
  const msCalm = createMissionState('moby', 'calm');
  msCalm.rankIndex = 3;
  msCalm.target = def.ranks[3].target;
  handleMissionEvent(msCalm, { kind: 'bumper', index: 0 });
  assert.equal(msCalm.comboTimer, null, 'Calm Rank 4 Candles must have no combo timer');
  stepMissionTimers(msCalm, 35, true);
  assert.equal(msCalm.progress, 1, 'Calm Rank 4 Candles progress must persist indefinitely');

  // Rank 5: The Chase (hit surfaced whale 3 times)
  handleMissionEvent(ms, { kind: 'whaleHit' });
  handleMissionEvent(ms, { kind: 'whaleHit' });
  assert.equal(handleMissionEvent(ms, { kind: 'whaleHit' }).type, 'missionComplete');

  // Finale: "The Chase - Third Day" (30-45 s Classic mode, jackpots on surfaced whale & doubloon)
  const startFin = handleMissionEvent(ms, { kind: 'scoop', id: 'whaleboats' });
  assert.equal(startFin.type, 'finaleStart');
  assert.ok(ms.timer >= 30 && ms.timer <= 45, `Finale duration must be 30-45 s, got ${ms.timer}`);
  assert.equal(handleMissionEvent(ms, { kind: 'whaleHit' }).type, 'finaleJackpot');
  assert.equal(handleMissionEvent(ms, { kind: 'target', id: 'doubloon' }).type, 'finaleJackpot');
  const endFin = stepMissionTimers(ms, FINALE_CLASSIC_DURATION + 1, true);
  assert.equal(endFin.type, 'finaleEnd');
  assert.equal(ms.cycle, 2);

  // Calm closing summary in en and nl
  const sumEn = formatFinaleSummary('en', 2, 8750, {
    summaryKey: def.finale.summaryKey,
    summaryKeyOne: def.finale.summaryKeyOne,
  });
  const sumNl = formatFinaleSummary('nl', 2, 8750, {
    summaryKey: def.finale.summaryKey,
    summaryKeyOne: def.finale.summaryKeyOne,
  });
  assert.ok(sumEn.includes('white whale') && sumEn.includes('sea rolls on'), `Unexpected en summary: "${sumEn}"`);
  assert.ok(sumNl.includes('witte walvis') && sumNl.includes('zee rolt voort'), `Unexpected nl summary: "${sumNl}"`);
});

/** Run whole-game Classic balance measurement on a 40-seed range (cap >= 1500 s per game). */
function measureClassicRange(seedStart, count) {
  let tableOutlane = 0;
  let tableDrains = 0;
  let armedSteps = 0;
  let playSteps = 0;
  let totalFinales = 0;
  const lives = [];
  const ranksCompletedList = [];
  const MAX_GAME_SEC = 1500;

  for (let s = seedStart; s < seedStart + count; s++) {
    const g = createGame('moby', 'classic', { seed: s });
    const bot = makeTableBot();
    const r = createRng(s * 13);
    const ox = g.world.geo.circles.find((c) => c.id === 'outpost-left').x;
    let zone = 'centre';
    let t0 = 0;
    let ranksCompleted = 0;
    const prevY = Object.create(null);

    const maxSteps = Math.round(MAX_GAME_SEC / STEP);
    for (let i = 0; i < maxSteps; i++) {
      const inp = bot(g);
      if (g.phase === 'ready') {
        inp.pull = i % 200 < 60;
        inp.pullAmount = r() * 0.7;
      }
      g.frameEvents = [];
      const ev = stepFixed(g, inp);
      if (g.phase === 'playing') {
        playSteps++;
        if (g.world.outlaneSaveLeft || g.world.outlaneSaveRight) armedSteps++;
      }

      for (const b of g.world.balls) {
        const py = prevY[b.id] ?? b.y;
        if (py < 800 && b.y >= 800 && b.layer === 0) {
          zone = b.x < ox + 2 || (b.x > mirrorX(ox) - 2 && b.x < LANE_X) ? 'outlane' : 'centre';
        }
        prevY[b.id] = b.y;
      }
      for (const e of ev) {
        if (e.kind === 'missionComplete') ranksCompleted++;
        if (e.kind === 'finaleStart') totalFinales++;
        if (e.kind === 'drain' && e.calm === false) {
          tableDrains++;
          if (zone === 'outlane') tableOutlane++;
          lives.push(i * STEP - t0);
          t0 = i * STEP;
        }
        if (e.kind === 'ballReady') t0 = i * STEP;
      }
      if (g.phase === 'gameover') break;
    }
    ranksCompletedList.push(ranksCompleted);
  }
  lives.sort((a, b) => a - b);
  ranksCompletedList.sort((a, b) => a - b);
  return {
    drains: tableDrains,
    outlaneRatio: tableDrains > 0 ? tableOutlane / tableDrains : 0,
    medianLife: lives[lives.length >> 1] || 0,
    armedRatio: playSteps > 0 ? armedSteps / playSteps : 0,
    medianRanks: ranksCompletedList[ranksCompletedList.length >> 1] || 0,
    finalesPerGame: totalFinales / count,
  };
}

test('Moby-Dick balance (two disjoint 40-seed whole-game Classic ranges + Calm finale & score/min vs other tables)', (tCtx) => {
  // Two disjoint 40-seed whole-game Classic ranges (101..140 and 501..540; cap 1500 s per game)
  const rA = measureClassicRange(101, 40);
  const rB = measureClassicRange(501, 40);

  tCtx.diagnostic(
    `classic moby A (101..140): drains=${rA.drains} outlane=${(rA.outlaneRatio * 100).toFixed(1)}% lifeMed=${rA.medianLife.toFixed(1)}s armed=${(rA.armedRatio * 100).toFixed(1)}% ranksMed=${rA.medianRanks} finales/g=${rA.finalesPerGame.toFixed(2)}`,
  );
  tCtx.diagnostic(
    `classic moby B (501..540): drains=${rB.drains} outlane=${(rB.outlaneRatio * 100).toFixed(1)}% lifeMed=${rB.medianLife.toFixed(1)}s armed=${(rB.armedRatio * 100).toFixed(1)}% ranksMed=${rB.medianRanks} finales/g=${rB.finalesPerGame.toFixed(2)}`,
  );

  // Calm bot play: EQUAL windows (8 seeds x 8 min) for ALL 5 tables so score/min comparison is unbiased!
  const CALM_SEEDS = 8;
  const CALM_MINS = 8;
  const mobyFinales = [];
  let mobyScoreSum = 0;
  for (let s = 201; s < 201 + CALM_SEEDS; s++) {
    const g = createGame('moby', 'calm', { seed: s });
    const bot = makeTableBot();
    const r = createRng(s * 17);
    let finStarts = 0;
    const steps = Math.round((CALM_MINS * 60) / STEP);
    for (let i = 0; i < steps; i++) {
      const inp = bot(g);
      if (g.phase === 'ready') {
        inp.pull = i % 200 < 60;
        inp.pullAmount = 0.2 + r() * 0.6;
      }
      g.frameEvents = [];
      const ev = stepFixed(g, inp);
      for (const e of ev) {
        if (e.kind === 'finaleStart') finStarts++;
      }
    }
    mobyScoreSum += g.score / CALM_MINS;
    mobyFinales.push((finStarts * 10) / CALM_MINS);
  }
  const mobyScorePerMin = mobyScoreSum / CALM_SEEDS;
  mobyFinales.sort((a, b) => a - b);
  const mobyMedFinales = mobyFinales[mobyFinales.length >> 1];
  const mobyMeanFinales = mobyFinales.reduce((a, b) => a + b, 0) / mobyFinales.length;

  const otherScores = {};
  for (const tid of ['lantern', 'tide', 'atlas', 'alice']) {
    let sum = 0;
    for (let s = 201; s < 201 + CALM_SEEDS; s++) {
      const g = createGame(tid, 'calm', { seed: s });
      const bot = makeTableBot();
      const r = createRng(s * 17);
      const steps = Math.round((CALM_MINS * 60) / STEP);
      for (let i = 0; i < steps; i++) {
        const inp = bot(g);
        if (g.phase === 'ready') {
          inp.pull = i % 200 < 60;
          inp.pullAmount = 0.2 + r() * 0.6;
        }
        g.frameEvents = [];
        stepFixed(g, inp);
      }
      sum += g.score / CALM_MINS;
    }
    otherScores[tid] = sum / CALM_SEEDS;
  }
  const otherMean = (otherScores.lantern + otherScores.tide + otherScores.atlas + otherScores.alice) / 4;
  const scoreDev = Math.abs(mobyScorePerMin - otherMean) / otherMean;

  tCtx.diagnostic(
    `calm (201..${200 + CALM_SEEDS}, ${CALM_MINS}m each): moby score/min=${mobyScorePerMin.toFixed(0)} vs others mean=${otherMean.toFixed(0)} (L=${otherScores.lantern.toFixed(0)}, T=${otherScores.tide.toFixed(0)}, A=${otherScores.atlas.toFixed(0)}, Al=${otherScores.alice.toFixed(0)}, dev=${(scoreDev * 100).toFixed(1)}%); moby finales/10m med=${mobyMedFinales.toFixed(2)} mean=${mobyMeanFinales.toFixed(2)}`,
  );

  for (const [label, res] of [
    ['range 101..140', rA],
    ['range 501..540', rB],
  ]) {
    assert.ok(res.medianLife >= 42, `moby ${label} median ball life must be >= 42 s, got ${res.medianLife.toFixed(1)} s`);
    assert.ok(
      res.outlaneRatio >= 0.40 && res.outlaneRatio <= 0.55,
      `moby ${label} outlane share must be 40-55%, got ${(res.outlaneRatio * 100).toFixed(1)}%`,
    );
    assert.ok(res.armedRatio <= 0.30, `moby ${label} armed save must be <= 30%, got ${(res.armedRatio * 100).toFixed(1)}%`);
    assert.ok(res.medianRanks >= 3, `moby ${label} classic median ranks completed must be >= 3, got ${res.medianRanks}`);
    assert.ok(res.finalesPerGame >= 0.2, `moby ${label} classic finales must be >= 0.2/game, got ${res.finalesPerGame.toFixed(2)}`);
  }
  assert.ok(
    mobyMeanFinales >= 1.0,
    `moby calm finales must be >= 1 per 10 bot-min, got mean=${mobyMeanFinales.toFixed(2)} med=${mobyMedFinales.toFixed(2)}`,
  );
  assert.ok(
    scoreDev <= 0.20,
    `moby calm score/min (${mobyScorePerMin.toFixed(0)}) must be within +-20% of other tables mean (${otherMean.toFixed(0)}), got ${(scoreDev * 100).toFixed(1)}%`,
  );

  // Multi-bot robustness floors under the other two bot models (A and C, 40 seeds 101..140)
  for (const altModel of ['A', 'C']) {
    const alt = measureClassicRangeModel('moby', 101, 40, altModel, 1500);
    tCtx.diagnostic(
      `classic moby bot ${altModel} (101..140): drains=${alt.drains} outlane=${(alt.outlaneRatio * 100).toFixed(1)}% lifeMed=${alt.medianLife.toFixed(1)}s`,
    );
    assert.ok(
      alt.medianLife >= 25,
      `moby (bot ${altModel}): classic median ball life must be >= 25 s, got ${alt.medianLife.toFixed(1)} s`,
    );
    assert.ok(
      alt.outlaneRatio >= 0.25 && alt.outlaneRatio <= 0.70,
      `moby (bot ${altModel}): classic outlane share must be 25-70%, got ${(alt.outlaneRatio * 100).toFixed(1)}%`,
    );
  }
});
