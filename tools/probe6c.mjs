// Round 6c unified probe: all 6 tables on THREE disjoint 40-seed ranges (101..140, 501..540, 901..940),
// whole classic games (cap 1500 s), reachability windows, 20/20 earned saves, feel & shot-speed checks (0.65 & 0.88).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

import { STEP, LANE_X, R, FLIP_R1, createRng, mirrorX, flipperLine } from '../web/js/physics.js';
import { createGame, stepFixed } from '../web/js/game.js';
import { R_SHRUNK, R_NORMAL } from '../web/js/tables/alice.js';

const ALL_TABLES = ['lantern', 'tide', 'atlas', 'alice', 'moby', 'eighty'];
const RANGES = [
  { name: 'R1(101..140)', start: 101, count: 40 },
  { name: 'R2(501..540)', start: 501, count: 40 },
  { name: 'R3(901..940)', start: 901, count: 40 },
];
const MAX_GAME_SEC = 1500;

function makeBot(tableId) {
  const st = { left: 0, right: 0, cool: { left: 0, right: 0 } };
  const useDynReach = tableId === 'moby' || tableId === 'eighty';
  return (g) => {
    const inp = {};
    const fSpec = g.world.geo.flippers;
    const pivots = fSpec.pivots;
    const reach = useDynReach ? (fSpec.len || 90) + 10 : 100;
    const yMaxOff = useDynReach ? 8 : 5;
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
        if (dx > -5 && dx < reach && b.y > p.y - 75 && b.y < p.y + yMaxOff && b.vy > -30) {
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

function measureBalance(tableId, seedStart, count) {
  let tableOutlane = 0;
  let tableDrains = 0;
  let armedSteps = 0;
  let playSteps = 0;
  let totalFinales = 0;
  let autoNudges = 0;
  let capped = 0;
  const lives = [];
  const ranksDone = [];
  const maxSteps = Math.round(MAX_GAME_SEC / STEP);

  for (let s = seedStart; s < seedStart + count; s++) {
    const g = createGame(tableId, 'classic', { seed: s });
    const bot = makeBot(tableId);
    const r = createRng(s * 13);
    const ox = g.world.geo.circles.find((c) => c.id === 'outpost-left').x;
    let zone = 'centre';
    let t0 = 0;
    let ranksCompleted = 0;
    const prevY = Object.create(null);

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
        if (e.kind === 'autoNudge') autoNudges++;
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
    if (g.phase !== 'gameover') capped++;
    ranksDone.push(ranksCompleted);
  }

  lives.sort((a, b) => a - b);
  ranksDone.sort((a, b) => a - b);
  return {
    tableId,
    drains: tableDrains,
    outlanePct: tableDrains > 0 ? (tableOutlane / tableDrains) * 100 : 0,
    lifeMed: lives.length ? lives[lives.length >> 1] : 0,
    armedPct: playSteps > 0 ? (armedSteps / playSteps) * 100 : 0,
    ranksMed: ranksDone.length ? ranksDone[ranksDone.length >> 1] : 0,
    finalesPerGame: totalFinales / count,
    autoNudges,
    capped,
  };
}

function runSteps(game, steps, input = {}) {
  const all = [];
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    const ev = stepFixed(game, input);
    for (const e of ev) all.push(e);
  }
  return all;
}

function measureReachability(tableId) {
  const sampleGeo = createGame(tableId, 'classic', { seed: 7 }).world.geo;
  const rampIds = sampleGeo.ramps.map((r) => r.id);
  const fSpec = sampleGeo.flippers;
  const maxD = tableId === 'lantern' || tableId === 'tide' || tableId === 'atlas' ? 400 : 520;
  const dropX = tableId === 'alice' ? 96 : 92;

  const best = { orbit: 0, scoop: 0 };
  for (const rid of rampIds) best[rid] = 0;
  if (tableId === 'atlas') { best.teleL = 0; best.teleR = 0; }
  if (tableId === 'alice') { best.rabbitHole = 0; best.hatterScoop = 0; best.littleDoor = 0; }
  if (tableId === 'moby') { best.windSpinner = 0; best.doubloon = 0; best.spouterInn = 0; best.whale = 0; }
  if (tableId === 'eighty') { best.steamer = 0; best.dateLine = 0; best.reform = 0; best.detours = 0; }

  const configs =
    tableId === 'alice'
      ? [{ rad: R_NORMAL, whaleOn: false }, { rad: R_SHRUNK, whaleOn: false }]
      : tableId === 'moby'
        ? [{ rad: R, whaleOn: false }, { rad: R, whaleOn: true }]
        : [{ rad: R, whaleOn: false }];

  const sideMajorMs = { left: null, right: null };

  for (const side of ['left', 'right']) {
    for (const cfg of configs) {
      const g0 = createGame(tableId, 'classic', { seed: 7 });
      const b0 = g0.world.balls[0];
      g0.world.plungerBall = null;
      g0.phase = 'playing';
      b0.gate = true;
      b0.r = cfg.rad;
      b0.targetR = cfg.rad;
      g0.world.flippers[side].a = fSpec.up;
      g0.world.flippers[side].up = true;
      b0.x = side === 'left' ? dropX : mirrorX(dropX);
      b0.y = 770;
      b0.vx = 0;
      b0.vy = 200;
      runSteps(g0, Math.round(1.0 / STEP), { [side]: true });
      const sx = b0.x;
      const sy = b0.y;

      const wins = Object.create(null);
      for (const k of Object.keys(best)) wins[k] = new Set();
      const msTotal = { ramp: 0, orbit: 0, scoop: 0 };
      const sweepEnd = tableId === 'lantern' || tableId === 'tide' || tableId === 'atlas' ? 550 : maxD;

      for (let d = 0; d <= sweepEnd; d += 5) {
        const g = createGame(tableId, 'classic', { seed: 7 });
        const b = g.world.balls[0];
        g.world.plungerBall = null;
        g.phase = 'playing';
        b.gate = true;
        b.r = cfg.rad;
        b.targetR = cfg.rad;
        if (tableId === 'alice' && cfg.rad === R_SHRUNK) {
          g.tableState.sizeMode = 'shrunk';
          g.tableState.sizeTimer = 20;
        }
        if (tableId === 'moby') {
          g.tableState.whaleSurfaced = cfg.whaleOn;
          g.tableState.whaleTimer = 30;
        }
        g.world.flippers[side].a = fSpec.up;
        g.world.flippers[side].up = true;
        b.x = sx;
        b.y = sy;
        b.vx = 0;
        b.vy = 0;

        runSteps(g, Math.round((d / 1000) / STEP), {});
        const bucket = Math.floor(d / 20);
        const hitStep = { ramp: false, orbit: false, scoop: false };
        for (let i = 0; i < Math.round(2.5 / STEP); i++) {
          g.frameEvents = [];
          const ev = stepFixed(g, { [side]: i < 36 });
          for (const e of ev) {
            if (e.kind === 'ramp') {
              hitStep.ramp = true;
              if (d <= maxD && wins[e.id] && !cfg.whaleOn && cfg.rad === R) wins[e.id].add(bucket);
            }
            if (e.kind === 'orbit') {
              hitStep.orbit = true;
              if (d <= maxD && !cfg.whaleOn && cfg.rad === R) {
                wins.orbit.add(bucket);
                if (tableId === 'eighty') {
                  if (e.side === 'left') wins.steamer.add(bucket);
                  if (e.side === 'right') wins.dateLine.add(bucket);
                }
              }
            }
            if (e.kind === 'scoop') {
              hitStep.scoop = true;
              if (d <= maxD && !cfg.whaleOn && cfg.rad === R) {
                wins.scoop.add(bucket);
                if (tableId === 'atlas' && e.id === 'telescope') wins[side === 'left' ? 'teleL' : 'teleR'].add(bucket);
                if (tableId === 'alice' && wins[e.id]) wins[e.id].add(bucket);
              }
            }
            if (tableId === 'alice' && cfg.rad === R_SHRUNK && e.kind === 'garden') wins.littleDoor.add(bucket);
            if (tableId === 'moby') {
              if (!cfg.whaleOn && e.kind === 'spinner' && e.id === 'windSpinner') wins.windSpinner.add(bucket);
              if (!cfg.whaleOn && e.kind === 'target' && e.id === 'doubloon') wins.doubloon.add(bucket);
              if (!cfg.whaleOn && e.kind === 'target' && e.bank === 'spouterInn') wins.spouterInn.add(bucket);
              if (cfg.whaleOn && e.kind === 'whaleHit') wins.whale.add(bucket);
            }
            if (tableId === 'eighty') {
              if (e.kind === 'target' && e.bank === 'reformClub') wins.reform.add(bucket);
              if (e.kind === 'dropTarget' && e.bank === 'detours') wins.detours.add(bucket);
            }
          }
          if (ev.some((e) => e.kind === 'drain')) break;
        }
        for (const k of ['ramp', 'orbit', 'scoop']) {
          if (hitStep[k]) msTotal[k] += 5;
        }
      }
      if (!cfg.whaleOn && cfg.rad === R) sideMajorMs[side] = msTotal;
      for (const k of Object.keys(best)) {
        best[k] = Math.max(best[k], wins[k].size);
      }
    }
  }

  // Earned outlane save 20/20 check
  const saveEscapes = { left: 0, right: 0 };
  for (const side of ['left', 'right']) {
    for (let s = 1; s <= 20; s++) {
      const g = createGame(tableId, 'classic', { seed: s });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      const ts = g.tableState;
      for (const k of ['kickbackLit', 'outlaneCurrentLit', 'cometGateLit', 'cardSaveLit', 'gamSaveLit', 'detourSaveLit']) {
        if (k in ts) ts[k] = true;
      }
      for (const k of ['kickbackTimer', 'outlaneCurrentTimer', 'cometGateTimer', 'cardSaveTimer', 'gamSaveTimer', 'detourSaveTimer']) {
        if (k in ts) ts[k] = 60;
      }
      const ox = g.world.geo.circles.find((c) => c.id === 'outpost-left').x;
      b.x = side === 'left' ? 42 : mirrorX(42);
      b.y = 700 + s * 3;
      b.vx = 0;
      b.vy = 250;
      let saved = false;
      let reOut = false;
      let prevY = b.y;
      for (let i = 0; i < Math.round(5 / STEP); i++) {
        g.frameEvents = [];
        g.ballSaverLeft = 0;
        const ev = stepFixed(g, {});
        if (ev.some((e) => e.kind === 'outlaneSave')) {
          if (saved) reOut = true;
          saved = true;
        }
        const bb = g.world.balls[0];
        if (bb && saved && prevY < 800 && bb.y >= 800 && (bb.x < ox + 2 || (bb.x > mirrorX(ox) - 2 && bb.x < LANE_X))) {
          reOut = true;
        }
        if (bb) prevY = bb.y;
        if (ev.some((e) => e.kind === 'drain')) break;
      }
      if (saved && !reOut) saveEscapes[side]++;
    }
  }

  return { tableId, best, sideMajorMs, saveEscapes };
}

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

if (!isMainThread) {
  const { jobType, tableId, range } = workerData;
  if (jobType === 'balance') {
    parentPort.postMessage({ jobType, tableId, rangeName: range.name, res: measureBalance(tableId, range.start, range.count) });
  } else {
    parentPort.postMessage({ jobType, tableId, res: measureReachability(tableId) });
  }
} else {
  const tStart = Date.now();
  const filterArg = process.argv[2];
  const reachOnly = process.argv.includes('--reach');
  const tables = filterArg && !filterArg.startsWith('--') ? filterArg.split(',') : ALL_TABLES;
  const selfPath = fileURLToPath(import.meta.url);

  console.log('=== QUICK PHYSICS, FEEL & SHOT-SPEED CHECKS ===');
  const specs = {};
  const speeds = {};
  for (const tid of ALL_TABLES) {
    const g = createGame(tid, 'classic', { seed: 11 });
    const f = g.world.geo.flippers;
    specs[tid] = f;
    let strokeSteps = 0;
    for (let i = 1; i <= 60; i++) {
      stepFixed(g, { left: true });
      if (g.world.flippers.left.a <= f.up + 1e-6) { strokeSteps = i; break; }
    }
    const strokeMs = strokeSteps * STEP * 1000;
    const v65 = shotSpeedAt(tid, 0.65);
    const v72 = shotSpeedAt(tid, 0.72);
    const v88 = shotSpeedAt(tid, 0.88);
    speeds[tid] = { v65, v72, v88, strokeMs };
    const tip = flipperLine('left', f.rest, f).q;
    const gap = 2 * (254 - tip.x) - 2 * FLIP_R1;
    const ok65 = v65 <= 2150;
    const ok88 = v88 <= (tid === 'atlas' ? 2100 : 2150);
    console.log(
      `  ${tid.padEnd(7)} str=${f.strength.toFixed(3)} gap=${gap.toFixed(1)} stroke=${strokeMs.toFixed(1)}ms v65=${v65.toFixed(0)}${ok65 ? '' : '!'} v72=${v72.toFixed(0)} v88=${v88.toFixed(0)}${ok88 ? '' : '!'}`,
    );
  }
  let pairFails = 0;
  for (let i = 0; i < ALL_TABLES.length; i++) {
    for (let j = i + 1; j < ALL_TABLES.length; j++) {
      const a = specs[ALL_TABLES[i]];
      const b = specs[ALL_TABLES[j]];
      const dp = Math.abs(a.pivots.left.x - b.pivots.left.x);
      const dl = Math.abs(a.len - b.len);
      const dr = Math.abs(a.rest - b.rest);
      const ds = Math.abs(a.strength - b.strength) / Math.min(a.strength, b.strength);
      if (!(dp >= 6 || dl >= 6 || dr >= 0.04 || ds >= 0.10)) {
        pairFails++;
        console.log(`  PAIR FAIL ${ALL_TABLES[i]}-${ALL_TABLES[j]}`);
      }
    }
  }
  const uniqStr = new Set(ALL_TABLES.map((id) => specs[id].strength)).size;
  const feelOk =
    pairFails === 0 &&
    uniqStr >= 3 &&
    speeds.eighty.strokeMs < speeds.moby.strokeMs &&
    speeds.atlas.strokeMs < speeds.tide.strokeMs &&
    speeds.atlas.v72 > speeds.tide.v72 + 80 &&
    speeds.tide.v88 < speeds.lantern.v88;
  console.log(
    `  Feel check: ${feelOk ? 'OK' : 'FAIL'} (pairFails=${pairFails}, uniqStr=${uniqStr}, atlas72-tide72=${(speeds.atlas.v72 - speeds.tide.v72).toFixed(0)}, lantern88-tide88=${(speeds.lantern.v88 - speeds.tide.v88).toFixed(0)})`,
  );

  // Queue worker tasks (pool of 4 workers)
  const queue = [];
  for (const tid of tables) {
    queue.push({ jobType: 'reach', tableId: tid });
    if (!reachOnly) {
      for (const range of RANGES) {
        queue.push({ jobType: 'balance', tableId: tid, range });
      }
    }
  }

  const results = [];
  let cursor = 0;
  async function runWorker() {
    while (cursor < queue.length) {
      const task = queue[cursor++];
      const res = await new Promise((resolve, reject) => {
        const w = new Worker(selfPath, { workerData: task });
        w.on('message', resolve);
        w.on('error', reject);
        w.on('exit', (code) => { if (code !== 0) reject(new Error(`Worker exited ${code}`)); });
      });
      results.push(res);
    }
  }
  await Promise.all([runWorker(), runWorker(), runWorker(), runWorker()]);

  const balByTable = Object.create(null);
  const reachByTable = Object.create(null);
  for (const r of results) {
    if (r.jobType === 'balance') (balByTable[r.tableId] ||= []).push(r);
    else reachByTable[r.tableId] = r.res;
  }

  for (const tid of tables) {
    console.log(`\n=== ${tid.toUpperCase()} ===`);
    const rc = reachByTable[tid];
    console.log(`  reach: ${JSON.stringify(rc.best)} saves=${rc.saveEscapes.left}/20,${rc.saveEscapes.right}/20`);
    if (tid === 'lantern' || tid === 'tide' || tid === 'atlas') {
      console.log(`  sideMs: L=${JSON.stringify(rc.sideMajorMs.left)} R=${JSON.stringify(rc.sideMajorMs.right)}`);
    }
    for (const b of (balByTable[tid] || []).sort((x, y) => x.rangeName.localeCompare(y.rangeName))) {
      const r = b.res;
      const okOut = r.outlanePct >= 42 && r.outlanePct <= 53;
      const okLife = r.lifeMed >= 45 && r.lifeMed <= 90;
      const okArm = r.armedPct <= 25;
      const okRank = r.ranksMed >= 3;
      const finMin = tid === 'alice' || tid === 'eighty' ? 0.2 : 0;
      const okFin = r.finalesPerGame >= finMin;
      const tag = okOut && okLife && okArm && okRank && okFin ? 'OK' : 'MISS';
      console.log(
        `  ${b.rangeName} [${tag}]: drains=${r.drains} out=${r.outlanePct.toFixed(1)}%${okOut ? '' : '!'} life=${r.lifeMed.toFixed(1)}s${okLife ? '' : '!'} arm=${r.armedPct.toFixed(1)}%${okArm ? '' : '!'} ranks=${r.ranksMed}${okRank ? '' : '!'} fin/g=${r.finalesPerGame.toFixed(2)}${okFin ? '' : '!'} nudges=${r.autoNudges} cap=${r.capped}`,
      );
    }
  }
  console.log(`\nElapsed: ${((Date.now() - tStart) / 1000).toFixed(1)}s`);
}
