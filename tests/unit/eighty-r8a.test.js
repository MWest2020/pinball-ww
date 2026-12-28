import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  STEP,
  VMAX,
  R,
  mirrorX,
  createRng,
  stepPhysics,
  computeSubsteps,
  extraFlipperLine,
} from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { TABLE_IDS } from '../../web/js/tables/index.js';
import {
  TICKET_IDS,
  DETOUR_IDS,
  FIX_IDS,
  CONNECTION_WINDOW_SEC,
  CONNECTION_BONUS,
  CAMEO_DURATION,
  EIGHTY_STAGE_BGS,
  EIGHTY_CHAR_PORTRAITS,
  getEightyBackgroundStage,
  enqueueEightyCameo,
  stepEightyCameo,
} from '../../web/js/tables/eighty.js';
import {
  drawEightyStageBackdrop,
  drawEightyTicketTargets,
  drawEightyCameo,
} from '../../web/js/tables/eighty-draw.js';
import { STRINGS, t } from '../../web/js/i18n.js';
import { BOT_MODELS, createBot, getExtraBotReach } from './bots.mjs';

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

function makeMockCtx(recorder = null) {
  const grad = { addColorStop() {} };
  const noop = () => {};
  return new Proxy(
    {
      createLinearGradient: () => grad,
      createRadialGradient: () => grad,
      measureText: (s) => ({ width: String(s || '').length * 7 }),
      fillText(txt, x, y) {
        if (recorder) recorder.texts.push({ txt: String(txt), x, y });
      },
      ellipse(cx, cy, rx, ry) {
        if (recorder) recorder.ellipses.push({ cx, cy, rx, ry });
      },
    },
    {
      get(target, prop) {
        return prop in target ? target[prop] : noop;
      },
      set(target, prop, val) {
        target[prop] = val;
        return true;
      },
    },
  );
}

test('R8a #1: shared engine extraFlippers — existing tables unchanged, upper flipper physics, substeps, speed cap, no tunneling, and bots', () => {
  // 1. Existing tables without extraFlippers keep empty extraFlippers arrays
  for (const tid of ['lantern', 'tide', 'atlas', 'moby']) {
    const g = createGame(tid, 'classic', { seed: 1 });
    assert.deepEqual(g.world.geo.extraFlippers, [], `${tid} must have no extraFlippers`);
    assert.deepEqual(g.world.extraFlippers, [], `${tid} world must have empty extraFlippers`);
  }

  // 2. Eighty Days has 1 upper-right flipper driven by the right button
  const g = createGame('eighty', 'classic', { seed: 801 });
  assert.equal(g.world.geo.extraFlippers.length, 1);
  const efSpec = g.world.geo.extraFlippers[0];
  assert.equal(efSpec.side, 'right');
  assert.ok(efSpec.pivot.x > 400 && efSpec.pivot.y < 600);
  assert.ok(efSpec.length > 40 && efSpec.strength > 0.5);

  // Left button must NOT move right-driven upper flipper; right button MUST swing it up
  runSteps(g, 20, { left: true, right: false });
  assert.equal(g.world.extraFlippers[0].a, efSpec.rest, 'Left button must not move right-side extra flipper');
  runSteps(g, 12, { right: true });
  assert.ok(g.world.extraFlippers[0].a < efSpec.rest - 0.5, 'Right button must swing upper-right flipper up');

  // Tilted state disables extra flipper
  g.tilted = true;
  runSteps(g, 30, { right: true });
  assert.equal(g.world.extraFlippers[0].a, efSpec.rest, 'Tilted state must keep upper flipper lowered');

  // 3. computeSubsteps accounts for moving extra flipper
  const gSub = createGame('eighty', 'classic', { seed: 802 });
  gSub.world.flippers.left.w = 0;
  gSub.world.flippers.right.w = 0;
  gSub.world.extraFlippers[0].w = -40;
  const subN = computeSubsteps(
    gSub.world.balls,
    gSub.world.flippers,
    STEP,
    gSub.world.geo.flippers.len,
    null,
    gSub.world.extraFlippers,
    gSub.world.geo.extraFlippers,
  );
  assert.ok(subN >= 3, `Moving extra flipper must increase substeps (>= 3), got ${subN}`);

  // 4. VMAX ball fired onto swinging extra flipper never tunnels and respects VMAX speed cap
  const rand = createRng(803);
  const incomingSideCheck = (ball, L) => {
    const vx = L.q.x - L.p.x;
    const vy = L.q.y - L.p.y;
    const len = Math.hypot(vx, vy) || 1;
    let nx = -vy / len;
    let ny = vx / len;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    const signedDist = (ball.x - L.p.x) * nx + (ball.y - L.p.y) * ny;
    const tAlong = ((ball.x - L.p.x) * vx + (ball.y - L.p.y) * vy) / (len * len);
    return { signedDist, tAlong };
  };
  for (let trial = 0; trial < 20; trial++) {
    const gt = createGame('eighty', 'classic', { seed: 810 + trial, rand });
    const b = gt.world.balls[0];
    gt.world.plungerBall = null;
    gt.phase = 'playing';
    b.gate = true;
    const L = extraFlipperLine(efSpec, efSpec.rest);
    const tPos = 0.25 + (trial / 20) * 0.55;
    b.x = L.p.x + (L.q.x - L.p.x) * tPos;
    b.y = L.p.y + (L.q.y - L.p.y) * tPos - 36;
    b.vx = 0;
    b.vy = VMAX;
    assert.ok(incomingSideCheck(b, L).signedDist > 0, `Trial ${trial}: ball must start on incoming side of flipper line`);

    let hitFlip = false;
    for (let s = 0; s < 24; s++) {
      const ev = stepPhysics(gt.world, { left: false, right: s >= (trial % 5), pull: false }, rand);
      assert.ok(Math.hypot(b.vx, b.vy) <= VMAX + 1e-3, 'Ball speed must remain capped at VMAX');
      if (ev.some((e) => e.kind === 'flipHit' && e.extraFlipperId === efSpec.id)) hitFlip = true;
      const Lcur = extraFlipperLine(efSpec, gt.world.extraFlippers[0].a);
      const cur = incomingSideCheck(b, Lcur);
      if (cur.tAlong >= -0.05 && cur.tAlong <= 1.05) {
        assert.ok(
          cur.signedDist > 0,
          `Trial ${trial} step ${s}: ball crossed to underside of extra flipper blade (t=${cur.tAlong.toFixed(2)}, sd=${cur.signedDist.toFixed(2)})`,
        );
      }
    }
    const endRest = incomingSideCheck(b, L);
    assert.ok(
      endRest.signedDist > 0,
      `Trial ${trial}: ball must end on incoming side of flipper line (signedDist=${endRest.signedDist.toFixed(2)})`,
    );
    assert.ok(hitFlip || b.vy < 0, `Trial ${trial}: ball must rebound cleanly off swinging extra flipper`);
    assert.equal(gt.world.resets, 0, 'No out-of-bounds resets on VMAX extra-flipper impact');
  }

  // 5. Bots flip upper flipper when ball is near it (per-model distinct reach: early > length > late)
  const rEarly = getExtraBotReach('early', efSpec);
  const rLen = getExtraBotReach('length', efSpec);
  const rLate = getExtraBotReach('late', efSpec);
  assert.ok(rEarly > rLen && rLen > rLate, `Expected early (${rEarly}) > length (${rLen}) > late (${rLate})`);

  for (const model of BOT_MODELS) {
    const gb = createGame('eighty', 'classic', { seed: 805 });
    const bot = createBot(model);
    const b = gb.world.balls[0];
    gb.world.plungerBall = null;
    gb.phase = 'playing';
    b.gate = true;
    // Place ball right over the upper-right flipper (far from lower flippers!)
    b.x = efSpec.pivot.x - 28;
    b.y = efSpec.pivot.y - 12;
    b.vx = 0;
    b.vy = 180;
    const inp = bot(gb);
    assert.equal(inp.right, true, `${model} bot must press right button when ball is near upper-right flipper`);
  }
});

test('R8a #2: 80 Days upper-playfield reachability (>= 3 distinct 20 ms windows for Express Lane, Ticket bank, and upper-flipper Railway Ramp)', (tCtx) => {
  const gSample = createGame('eighty', 'classic', { seed: 7 });
  const fSpec = gSample.world.geo.flippers;
  const efSpec = gSample.world.geo.extraFlippers[0];

  // A. Lower-flipper cradle reachability for new shots (expressLane & tickets)
  const lowerBest = { expressLane: 0, tickets: 0 };
  for (const side of ['left', 'right']) {
    const g0 = createGame('eighty', 'classic', { seed: 7 });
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

    const wins = { expressLane: new Set(), tickets: new Set() };
    for (let d = 0; d <= 520; d += 5) {
      const g = createGame('eighty', 'classic', { seed: 7 });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      g.world.flippers[side].a = fSpec.up;
      g.world.flippers[side].up = true;
      b.x = sx;
      b.y = sy;
      b.vx = 0;
      b.vy = 0;
      runSteps(g, Math.round((d / 1000) / STEP), {});
      const bucket = Math.floor(d / 20);
      for (let i = 0; i < Math.round(2.4 / STEP); i++) {
        g.frameEvents = [];
        const ev = stepFixed(g, { [side]: i < 36 });
        for (const e of ev) {
          if (e.kind === 'rollover' && e.id === 'expressLane' && !e.rejected) wins.expressLane.add(bucket);
          if (e.kind === 'dropTarget' && e.bank === 'tickets') wins.tickets.add(bucket);
        }
        if (ev.some((e) => e.kind === 'drain')) break;
      }
    }
    lowerBest.expressLane = Math.max(lowerBest.expressLane, wins.expressLane.size);
    lowerBest.tickets = Math.max(lowerBest.tickets, wins.tickets.size);
  }

  // B. Upper-right flipper cradle reachability (fed to upper flipper, cradled, swept 0..420 ms)
  const gU0 = createGame('eighty', 'classic', { seed: 7 });
  const bU0 = gU0.world.balls[0];
  gU0.world.plungerBall = null;
  gU0.phase = 'playing';
  bU0.gate = true;
  gU0.world.extraFlippers[0].a = efSpec.up;
  gU0.world.extraFlippers[0].up = true;
  bU0.x = efSpec.pivot.x - 18;
  bU0.y = efSpec.pivot.y - 34;
  bU0.vx = 0;
  bU0.vy = 80;
  runSteps(gU0, Math.round(0.9 / STEP), { right: true });
  const ux = bU0.x;
  const uy = bU0.y;

  const upperWins = { railwayRamp: new Set(), expressLane: new Set(), tickets: new Set() };
  for (let d = 0; d <= 420; d += 5) {
    const g = createGame('eighty', 'classic', { seed: 7 });
    const b = g.world.balls[0];
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.world.extraFlippers[0].a = efSpec.up;
    g.world.extraFlippers[0].up = true;
    b.x = ux;
    b.y = uy;
    b.vx = 0;
    b.vy = 0;
    runSteps(g, Math.round((d / 1000) / STEP), {});
    const bucket = Math.floor(d / 20);
    for (let i = 0; i < Math.round(2.0 / STEP); i++) {
      g.frameEvents = [];
      const ev = stepFixed(g, { right: i < 36 });
      for (const e of ev) {
        if (e.kind === 'ramp' && e.id === 'railwayRamp') upperWins.railwayRamp.add(bucket);
        if (e.kind === 'rollover' && e.id === 'expressLane' && !e.rejected) upperWins.expressLane.add(bucket);
        if (e.kind === 'dropTarget' && e.bank === 'tickets') upperWins.tickets.add(bucket);
      }
      if (ev.some((e) => e.kind === 'drain')) break;
    }
  }

  tCtx.diagnostic(
    `R8a 20ms windows — lower: ${JSON.stringify(lowerBest)}, upper-right: ${JSON.stringify({
      railwayRamp: upperWins.railwayRamp.size,
      expressLane: upperWins.expressLane.size,
      tickets: upperWins.tickets.size,
    })}`,
  );
  assert.ok(lowerBest.expressLane >= 3, `Lower expressLane windows must be >= 3, got ${lowerBest.expressLane}`);
  assert.ok(lowerBest.tickets >= 3, `Lower tickets windows must be >= 3, got ${lowerBest.tickets}`);
  assert.ok(upperWins.railwayRamp.size >= 3, `Upper-right railwayRamp windows must be >= 3, got ${upperWins.railwayRamp.size}`);
  assert.ok(upperWins.expressLane.size >= 3, `Upper-right expressLane windows must be >= 3, got ${upperWins.expressLane.size}`);
  assert.ok(upperWins.tickets.size >= 3, `Upper-right tickets windows must be >= 3, got ${upperWins.tickets.size}`);
});

test('R8a #3: Ticket drop bank, Express lane, Connection orbit combo (Steamer -> Railway within 6 s -> Date Line), and journey leg integration', () => {
  // 1. Connection combo: Steamer Orbit -> Railway Ramp within 6 s -> Date Line awards CONNECTION_BONUS
  {
    const g = createGame('eighty', 'classic', { seed: 820 });
    const b = g.world.balls[0];
    const fSpec = g.world.geo.flippers;
    g.world.plungerBall = null;
    g.phase = 'playing';
    b.gate = true;
    g.world.flippers.left.a = fSpec.up;
    g.world.flippers.left.up = true;
    b.x = fSpec.pivots.left.x + 26;
    b.y = fSpec.pivots.left.y - 44;
    b.vx = 0;
    b.vy = 0;

    // Step 1: Steamer Orbit arms 6 s window; letting 6.2 s expire clears it
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.connectionStep, 1);
    assert.equal(g.tableState.connectionTimer, CONNECTION_WINDOW_SEC);
    runSteps(g, Math.round((CONNECTION_WINDOW_SEC + 0.2) / STEP), { left: true });
    assert.equal(g.tableState.connectionStep, 0, 'Connection combo must expire after 6 s without Railway Ramp');

    // Now execute the full 3-shot Connection within the window!
    const labels = [];
    const emitLabel = (k, pts) => labels.push({ k, pts });
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, (p) => g.addScore(p), emitLabel);
    assert.equal(g.tableState.connectionStep, 1);
    runSteps(g, Math.round(3.0 / STEP), { left: true });
    g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, (p) => g.addScore(p), emitLabel);
    assert.equal(g.tableState.connectionStep, 2, 'Railway Ramp within 6 s must advance Connection to step 2');
    assert.ok(labels.some((l) => l.k === 'label.connectionArmed'));

    const scoreBeforeDateLine = g.score;
    g.tableEntry.onEvent(g, { kind: 'orbit', side: 'right' }, (p) => g.addScore(p), emitLabel);
    assert.equal(g.tableState.connectionsCompleted, 1, 'Date Line must complete Connection combo');
    assert.equal(g.tableState.connectionStep, 0);
    assert.ok(g.score >= scoreBeforeDateLine + CONNECTION_BONUS + 500, 'Connection must award big bonus');
    assert.ok(labels.some((l) => l.k === 'label.connectionComplete' && l.pts === CONNECTION_BONUS));
  }

  // 2. Journey leg integration: Leg 1 (Suez) uses Express Lane; Leg 4 (Hong Kong) uses Ticket drop bank; Leg 7 (New York) uses either
  {
    const g = createGame('eighty', 'classic', { seed: 821 });
    assert.equal(g.tableState.currentStop, 1);
    // Leg 1 (Suez) via upper Express Lane!
    g.tableEntry.onEvent(g, { kind: 'rollover', id: 'expressLane' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 2, 'Express Lane must complete Leg 1 (Suez)');
    assert.equal(g.tableState.expressHits, 1);

    // Passive downward ball falling into expressLane rollover must be rejected
    const b = g.world.balls[0];
    b.vy = 200;
    const rejEv = { kind: 'rollover', id: 'expressLane', ballId: b.id };
    g.tableEntry.onEvent(g, rejEv, (p) => g.addScore(p), () => {});
    assert.equal(rejEv.rejected, true, 'Downward fall through Express Lane must be rejected');
    assert.equal(g.tableState.expressHits, 1);

    // Leg 4 (Hong Kong) via completing the 3-target upper Ticket drop bank!
    g.tableState.currentStop = 4;
    g.tableState.currentLegShot = 'steamerOrbit';
    for (const id of TICKET_IDS) {
      g.world.dropTargets[id] = true;
      g.tableEntry.onEvent(g, { kind: 'dropTarget', id, bank: 'tickets' }, (p) => g.addScore(p), () => {});
    }
    assert.equal(g.tableState.ticketsCompleted, 1);
    assert.equal(g.tableState.currentStop, 5, 'Completing upper Ticket drop bank must complete Leg 4 (Hong Kong)');

    // Leg 7 (New York) via upper Express Lane!
    g.tableState.currentStop = 7;
    g.tableState.currentLegShot = 'railwayRamp';
    g.tableEntry.onEvent(g, { kind: 'rollover', id: 'expressLane' }, (p) => g.addScore(p), () => {});
    assert.equal(g.tableState.currentStop, 8, 'Express Lane must complete Leg 7 (New York)');
  }
});

test('R8a #4: Story character cameos (Fogg, Passepartout, Fix, Aouda) — triggers, queueing, ~3 s duration, apron placement, reduced motion, nl+en', () => {
  const g = createGame('eighty', 'classic', { seed: 830 });
  const ts = g.tableState;

  // 1. Journey start immediately queues Fogg (the wager) for ~3 s
  assert.ok(ts.cameo.active, 'Journey start must show Fogg cameo');
  assert.equal(ts.cameo.active.char, 'fogg');
  assert.equal(ts.cameo.active.textKey, 'cameo.eighty.start');
  assert.equal(ts.cameo.active.duration, CAMEO_DURATION);
  assert.equal(ts.aoudaJoined, false, 'Aouda has not joined yet at London departure');

  // 2. Multiple events queue cleanly (at most one active at a time!)
  g.tableEntry.onEvent(g, { kind: 'target', id: FIX_IDS[0], bank: 'detectiveFix', x: 260, y: 474 }, (p) => g.addScore(p), () => {});
  assert.equal(ts.cameo.active.textKey, 'cameo.eighty.start', 'Active cameo must not be abruptly overwritten');
  assert.equal(ts.cameo.queue.length, 1);
  assert.equal(ts.cameo.queue[0].char, 'fix');
  assert.equal(ts.cameo.queue[0].textKey, 'cameo.eighty.fix');

  // Detour bank done queues Passepartout
  for (const id of DETOUR_IDS) {
    g.world.dropTargets[id] = true;
    g.tableEntry.onEvent(g, { kind: 'dropTarget', id, bank: 'detours' }, (p) => g.addScore(p), () => {});
  }
  assert.equal(ts.cameo.queue.length, 2);
  assert.equal(ts.cameo.queue[1].char, 'passepartout');
  assert.equal(ts.cameo.queue[1].textKey, 'cameo.eighty.detour');

  // Advancing 3.05 s moves from Fogg -> Fix -> Passepartout -> null
  stepEightyCameo(ts, CAMEO_DURATION + 0.05);
  assert.equal(ts.cameo.active.char, 'fix');
  stepEightyCameo(ts, CAMEO_DURATION + 0.05);
  assert.equal(ts.cameo.active.char, 'passepartout');
  stepEightyCameo(ts, CAMEO_DURATION + 0.05);
  assert.equal(ts.cameo.active, null);

  // 3. India leg / Kiouni introduces Aouda, and she speaks on subsequent legs
  ts.currentStop = 3;
  ts.currentLegShot = 'kiouniScoop';
  g.tableEntry.onEvent(g, { kind: 'scoop', id: 'kiouniScoop' }, (p) => g.addScore(p), () => {});
  assert.equal(ts.aoudaJoined, true, 'Mounting Kiouni on India leg must introduce Aouda');
  assert.equal(ts.cameo.active.char, 'aouda');
  assert.equal(ts.cameo.active.textKey, 'cameo.eighty.aouda');

  // Completing Calcutta -> Hong Kong leg start features Aouda
  stepEightyCameo(ts, CAMEO_DURATION + 0.1);
  g.tableEntry.onEvent(g, { kind: 'ramp', id: 'railwayRamp' }, (p) => g.addScore(p), () => {});
  assert.equal(ts.currentStop, 4);
  assert.equal(ts.cameo.active.char, 'aouda');
  assert.equal(ts.cameo.active.textKey, 'cameo.eighty.leg.hongKong');

  // 4. London arrival shows Fogg + all (fogg, passepartout, aouda)
  ts.cameo.active = null;
  ts.cameo.queue = [];
  ts.currentStop = 8;
  ts.currentLegShot = 'steamerOrbit';
  g.tableEntry.onEvent(g, { kind: 'orbit', side: 'left' }, (p) => g.addScore(p), () => {});
  assert.ok(ts.cameo.active);
  assert.deepEqual(ts.cameo.active.chars, ['fogg', 'passepartout', 'aouda']);
  assert.equal(ts.cameo.active.textKey, 'cameo.eighty.london');

  // 5. Cameo draws strictly on the apron below the flippers (y > 910) in both normal and reducedMotion modes
  for (const reduced of [false, true]) {
    const rec = { texts: [], ellipses: [] };
    const ctx = makeMockCtx(rec);
    ts.cameo.active.age = 1.0;
    drawEightyCameo(ctx, g, 'en', reduced, {}, t);
    assert.ok(rec.texts.length >= 1, 'Cameo must draw localized caption text');
    assert.ok(rec.ellipses.length >= 3, 'London cameo must draw brass oval portraits');
    for (const el of rec.ellipses) {
      assert.ok(el.cy - el.ry >= 910, `Cameo portrait top (${el.cy - el.ry}) must stay below flippers (>= 910)`);
    }
    for (const tx of rec.texts) {
      assert.ok(tx.y >= 920, `Cameo caption (${tx.y}) must stay below flippers (>= 920)`);
    }
  }

  // 6. All cameo i18n strings exist in en and nl with zero forbidden balloon words
  const forbidden = /balloon|luchtballon|heteluchtballon/i;
  for (const key of Object.keys(STRINGS.en).filter((k) => k.startsWith('cameo.eighty.'))) {
    assert.ok(STRINGS.en[key] && STRINGS.nl[key], `Missing en/nl cameo key: ${key}`);
    assert.equal(forbidden.test(STRINGS.en[key]), false);
    assert.equal(forbidden.test(STRINGS.nl[key]), false);
  }
});

test('R8a #5: Progressive journey stage backgrounds, cross-fade draw, asset presence, and SW precache', () => {
  // 1. Stage mapping matches all 6 stages & returns to London on arrival
  const g = createGame('eighty', 'classic', { seed: 840 });
  const ts = g.tableState;
  const expected = [
    [1, 0], // London
    [2, 1], // Suez / Bombay
    [3, 2], // India
    [4, 3], // Hong Kong
    [5, 3], // Yokohama
    [6, 4], // Pacific / San Francisco
    [7, 5], // America / New York
    [8, 5], // Atlantic -> London
  ];
  for (const [stop, stage] of expected) {
    ts.currentStop = stop;
    ts.londonCelebration = 0;
    assert.equal(getEightyBackgroundStage(ts), stage, `Stop ${stop} should map to stage ${stage}`);
  }
  // Arrival celebration forces back to London (stage 0)
  ts.currentStop = 8;
  ts.londonCelebration = 2.0;
  assert.equal(getEightyBackgroundStage(ts), 0, 'London arrival celebration must switch back to stage 0 (London)');

  // 2. All 6 stage background images & 4 character portraits exist on disk and are precached by web/sw.js
  const swSrc = fs.readFileSync(new URL('../../web/sw.js', import.meta.url), 'utf8');
  const cacheMatch = swSrc.match(/CACHE_NAME\s*=\s*'([^']+)'/);
  assert.ok(cacheMatch && cacheMatch[1] !== 'pinball-ww-v18o', 'web/sw.js CACHE_NAME must be bumped');

  const allAssets = [...EIGHTY_STAGE_BGS, ...Object.values(EIGHTY_CHAR_PORTRAITS)];
  assert.equal(allAssets.length, 10);
  for (const rel of allAssets) {
    const abs = new URL(`../../web/${rel}`, import.meta.url);
    assert.equal(fs.existsSync(abs), true, `Expected art file on disk: web/${rel}`);
    assert.ok(swSrc.includes(`./${rel}`), `Expected ./${rel} in web/sw.js precache list`);
  }

  // 3. drawEightyStageBackdrop & drawEightyTicketTargets execute cleanly
  const ctx = makeMockCtx();
  drawEightyStageBackdrop(ctx, g.tableDef, null, null, 0.5);
  drawEightyStageBackdrop(ctx, g.tableDef, { naturalWidth: 756, naturalHeight: 1344 }, { naturalWidth: 756, naturalHeight: 1344 }, 0.5);
  drawEightyTicketTargets(ctx, g.world.geo.dropTargets, g.world.dropTargets, {}, g.tableDef.palette, { warm: {} });

  // 4. Verify enqueueEightyCameo dedup & cap
  ts.cameo.active = null;
  ts.cameo.queue = [];
  enqueueEightyCameo(ts, { char: 'fogg', textKey: 'cameo.eighty.start' });
  enqueueEightyCameo(ts, { char: 'fogg', textKey: 'cameo.eighty.start' });
  assert.equal(ts.cameo.queue.length, 0, 'Duplicate consecutive cameo must be ignored');
});
