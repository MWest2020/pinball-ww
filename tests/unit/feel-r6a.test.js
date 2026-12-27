import test from 'node:test';
import assert from 'node:assert/strict';

import { STEP, R, FLIP_R1, flipperLine } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { TABLE_IDS } from '../../web/js/tables/index.js';

test('per-table flipper feel: minimum pairwise differences across all six tables and >= 3 distinct strengths', () => {
  const specs = Object.create(null);
  for (const id of TABLE_IDS) {
    specs[id] = createGame(id, 'classic', { seed: 1 }).world.geo.flippers;
    assert.ok(Number.isFinite(specs[id].omegaUp) && specs[id].omegaUp > 0, `${id}: must define omegaUp`);
    assert.ok(Number.isFinite(specs[id].transfer) && specs[id].transfer > 0, `${id}: must define transfer`);
    assert.ok(Number.isFinite(specs[id].strength) && specs[id].strength > 0, `${id}: must define strength`);
  }

  for (let i = 0; i < TABLE_IDS.length; i++) {
    for (let j = i + 1; j < TABLE_IDS.length; j++) {
      const aId = TABLE_IDS[i];
      const bId = TABLE_IDS[j];
      const a = specs[aId];
      const b = specs[bId];
      const dPivot = Math.abs(a.pivots.left.x - b.pivots.left.x);
      const dLen = Math.abs(a.len - b.len);
      const dRest = Math.abs(a.rest - b.rest);
      const dStrength = Math.abs(a.strength - b.strength) / Math.min(a.strength, b.strength);
      const distinct = dPivot >= 6 || dLen >= 6 || dRest >= 0.04 || dStrength >= 0.10;
      assert.ok(
        distinct,
        `Pair (${aId}, ${bId}) too similar: dPivot=${dPivot.toFixed(1)}, dLen=${dLen.toFixed(1)}, dRest=${dRest.toFixed(3)}, dStr=${(dStrength * 100).toFixed(1)}%`,
      );
    }
  }

  const distinctStrengths = new Set(TABLE_IDS.map((id) => specs[id].strength));
  assert.ok(
    distinctStrengths.size >= 3,
    `Expected at least 3 distinct flipper strength values across the 6 tables, got ${distinctStrengths.size}`,
  );

  // Behavioral feel checks: compare stroke time DIRECTLY between snappy (Atlas, 80 Days) and soft/heavy (Tide, Moby),
  // and verify soft Tide hits softer than Lantern & Atlas even at the tip!
  function measureStrokeTime(tableId) {
    const g = createGame(tableId, 'classic', { seed: 1 });
    const fSpec = g.world.geo.flippers;
    for (let i = 1; i <= 60; i++) {
      stepFixed(g, { left: true });
      if (g.world.flippers.left.a <= fSpec.up + 1e-6) {
        return i * STEP;
      }
    }
    return Infinity;
  }
  const strokeAtlas = measureStrokeTime('atlas');
  const strokeEighty = measureStrokeTime('eighty');
  const strokeTide = measureStrokeTime('tide');
  const strokeMoby = measureStrokeTime('moby');
  assert.ok(
    strokeEighty < strokeMoby,
    `80 Days quick stroke (${(strokeEighty * 1000).toFixed(1)} ms) must be strictly faster than Moby heavy stroke (${(strokeMoby * 1000).toFixed(1)} ms)`,
  );
  assert.ok(
    strokeAtlas < strokeTide,
    `Atlas snappy stroke (${(strokeAtlas * 1000).toFixed(1)} ms) must be strictly faster than Tide gentle stroke (${(strokeTide * 1000).toFixed(1)} ms)`,
  );

  function shotSpeedAt(tableId, tPos) {
    const g = createGame(tableId, 'classic', { seed: 15 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    const fSpec = g.world.geo.flippers;
    g.world.flippers.left.a = fSpec.rest;
    const L = flipperLine('left', fSpec.rest, fSpec);
    const rr = L.r0 + (L.r1 - L.r0) * tPos;
    b.x = L.p.x + (L.q.x - L.p.x) * tPos + Math.sin(fSpec.rest) * (R + rr + 0.5);
    b.y = L.p.y + (L.q.y - L.p.y) * tPos - Math.cos(fSpec.rest) * (R + rr + 0.5);
    b.vx = 0;
    b.vy = 20;
    for (let i = 0; i < 16; i++) stepFixed(g, { left: true });
    return Math.hypot(b.vx, b.vy);
  }
  assert.ok(
    shotSpeedAt('atlas', 0.72) > shotSpeedAt('tide', 0.72) + 80,
    'Strong Atlas flippers must hit noticeably harder than gentle Tide flippers',
  );
  const tideTip = shotSpeedAt('tide', 0.88);
  const lanternTip = shotSpeedAt('lantern', 0.88);
  assert.ok(
    tideTip < lanternTip,
    `Gentle Tide tip shot (${tideTip.toFixed(0)} u/s) must be strictly softer than Lantern tip shot (${lanternTip.toFixed(0)} u/s)`,
  );
});

test('distinct lower thirds across all six tables: inlanes, outlanes, slings, aprons, centre posts, and kickback lane', () => {
  const geos = Object.create(null);
  for (const id of TABLE_IDS) {
    geos[id] = createGame(id, 'classic', { seed: 1 }).world.geo;
  }

  // 1. Curved vs straight inlanes across tables
  assert.equal(geos.lantern.inlaneLeft.curved, false, 'Lantern should have straight inlanes');
  assert.equal(geos.tide.inlaneLeft.curved, true, 'Tide should have curved inlanes');
  assert.equal(geos.atlas.inlaneLeft.curved, false, 'Atlas should have straight inlanes');
  assert.equal(geos.moby.inlaneLeft.curved, true, 'Moby-Dick should have curved inlanes');
  assert.equal(geos.eighty.inlaneLeft.curved, false, '80 Days should have straight inlanes');

  // 2. Single long outlane on one side (Alice: asymmetric long straight left outlane vs short curved right inlane)
  const aliceLeftPost = geos.alice.circles.find((c) => c.id === 'outpost-left');
  const aliceRightPost = geos.alice.circles.find((c) => c.id === 'outpost-right');
  assert.ok(aliceLeftPost && aliceRightPost);
  assert.ok(
    aliceRightPost.y - aliceLeftPost.y >= 50,
    `Alice must have a single long left outlane (>= 50 u longer than right), got delta=${(aliceRightPost.y - aliceLeftPost.y).toFixed(1)} u`,
  );
  assert.equal(geos.alice.inlaneLeft.curved, false, 'Alice long left outlane should be straight');
  assert.equal(geos.alice.inlaneRight.curved, true, 'Alice short right inlane should be curved');

  // 3. Round vs tall/long slings with real measurable height spread
  const slingHeight = (geo) => geo.slings[0].b[1] - geo.slings[0].a[1];
  assert.equal(geos.tide.slings[0].rounded, true, 'Tide should have rounded pebble slings');
  assert.equal(geos.alice.slings[0].rounded, true, 'Alice should have rounded rose-bush slings');
  assert.equal(geos.eighty.slings[0].rounded, true, '80 Days should have compact rounded buffer slings');
  assert.equal(geos.lantern.slings[0].rounded, false, 'Lantern should have classic straight triangular slings');
  assert.equal(geos.atlas.slings[0].rounded, false, 'Atlas should have tall sharp angled slings');
  assert.equal(geos.moby.slings[0].rounded, false, 'Moby should have broad sharp whaleboat slings');
  assert.ok(
    slingHeight(geos.atlas) >= 110 && slingHeight(geos.eighty) <= 60,
    `Sling heights must span compact to tall (Atlas=${slingHeight(geos.atlas)}, 80Days=${slingHeight(geos.eighty)})`,
  );

  // 4. Dedicated left kickback lane on Atlas & centre posts on Lantern (permanent) and Moby (Finale)
  assert.equal(geos.atlas.hasLeftKickbackLane, true, 'Atlas must have a dedicated left kickback lane');
  assert.equal(geos.lantern.hasCentrePost, true, 'Lantern must have a permanent centre post');
  assert.equal(geos.moby.hasCentrePost, true, 'Moby-Dick must have a rising Finale centre post');

  // Verify Lantern permanent centre post leaves >= 28 u clear passage on each side (no trapping)
  const lPost = geos.lantern.circles.find((c) => c.id === 'centre-post');
  const lTip = flipperLine('left', geos.lantern.flippers.rest, geos.lantern.flippers).q;
  const clear = Math.hypot(lPost.x - lTip.x, lPost.y - lTip.y) - lPost.r - FLIP_R1;
  assert.ok(clear >= 2 * R, `Lantern centre post side clearance must pass ball (>= ${2 * R} u), got ${clear.toFixed(1)} u`);

  // Verify Moby finale centre post leaves >= 30 u clear room to lowered flipper tip (no wedge!)
  const mPost = geos.moby.circles.find((c) => c.id === 'centre-post');
  const mTip = flipperLine('left', geos.moby.flippers.rest, geos.moby.flippers).q;
  const mobyClear = Math.hypot(mPost.x - mTip.x, mPost.y - mTip.y) - mPost.r - FLIP_R1;
  assert.ok(mobyClear >= 30, `Moby finale centre post must leave >= 30 u room to lowered flipper tip, got ${mobyClear.toFixed(1)} u`);

  // Verify a ball dropping at exact x=254 onto Lantern's centre post deflects off without balancing/auto-nudging
  {
    const g = createGame('lantern', 'classic', { seed: 42 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    b.x = 254;
    b.y = lPost.y - lPost.r - R - 20;
    b.vx = 0;
    b.vy = 180;
    let autoNudges = 0;
    let deflected = false;
    for (let i = 0; i < Math.round(1.5 / STEP); i++) {
      g.frameEvents = [];
      const ev = stepFixed(g, {});
      if (ev.some((e) => e.kind === 'autoNudge')) autoNudges++;
      if (Math.abs(b.x - 254) > 12) {
        deflected = true;
        break;
      }
    }
    assert.equal(autoNudges, 0, 'Exact x=254 drop onto Lantern centre post must not need auto-nudge');
    assert.equal(deflected, true, 'Exact x=254 drop onto Lantern centre post must deflect sideways promptly');
  }

  // 5. Distinct apron shapes (all 6 tables have unique apron polylines)
  const apronSigs = TABLE_IDS.map((id) =>
    geos[id].apronLeft.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(';'),
  );
  assert.equal(new Set(apronSigs).size, 6, 'All six tables must have distinct apron shapes');
});
