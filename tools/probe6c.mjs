// Round 6c multi-bot probe: all 6 tables on two disjoint 40-seed ranges under their primary bot (A or B)
// PLUS one 40-seed range under each of the other two bot models (A, B, C), plus Calm score/finale parity!
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

import { STEP, R, FLIP_R1, createRng, flipperLine } from '../web/js/physics.js';
import { createGame, stepFixed } from '../web/js/game.js';
import { makeBot, measureClassicRange } from '../tests/unit/bots.mjs';

const ALL_TABLES = ['lantern', 'tide', 'atlas', 'alice', 'moby', 'eighty'];
const PRIMARY_MODEL = {
  lantern: 'A',
  tide: 'A',
  atlas: 'A',
  alice: 'A',
  moby: 'B',
  eighty: 'B',
};

function measureCalm(tableId, seeds = 6, mins = 6) {
  const model = PRIMARY_MODEL[tableId];
  let scoreSum = 0;
  const finalesPer10 = [];
  for (let s = 201; s < 201 + seeds; s++) {
    const g = createGame(tableId, 'calm', { seed: s });
    const bot = makeBot(model);
    const r = createRng(s * 17);
    let fins = 0;
    const steps = Math.round((mins * 60) / STEP);
    for (let i = 0; i < steps; i++) {
      const inp = bot(g);
      if (g.phase === 'ready') {
        inp.pull = i % 200 < 60;
        inp.pullAmount = 0.2 + r() * 0.6;
      }
      g.frameEvents = [];
      const ev = stepFixed(g, inp);
      for (const e of ev) {
        if (e.kind === 'finaleStart') fins++;
      }
    }
    scoreSum += g.score / mins;
    finalesPer10.push((fins * 10) / mins);
  }
  finalesPer10.sort((a, b) => a - b);
  return {
    tableId,
    scorePerMin: scoreSum / seeds,
    finMean10: finalesPer10.reduce((a, b) => a + b, 0) / finalesPer10.length,
    finMed10: finalesPer10[finalesPer10.length >> 1],
  };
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
  const { jobType, tableId, model, seedStart, count, tag } = workerData;
  if (jobType === 'classic') {
    parentPort.postMessage({
      jobType,
      tableId,
      model,
      tag,
      res: measureClassicRange(tableId, seedStart, count, model),
    });
  } else {
    parentPort.postMessage({
      jobType,
      tableId,
      res: measureCalm(tableId, 8, 8),
    });
  }
} else {
  const tStart = Date.now();
  const filterArg = process.argv[2];
  const noCalm = process.argv.includes('--no-calm');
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
    console.log(
      `  ${tid.padEnd(7)} pivX=${f.pivots.left.x} len=${f.len} str=${f.strength.toFixed(3)} gap=${gap.toFixed(1)} st=${strokeMs.toFixed(1)}ms v65=${v65.toFixed(0)} v72=${v72.toFixed(0)} v88=${v88.toFixed(0)}`,
    );
  }
  const feelOk =
    speeds.eighty.strokeMs < speeds.moby.strokeMs &&
    speeds.atlas.strokeMs < speeds.tide.strokeMs &&
    speeds.atlas.v72 > speeds.tide.v72 + 80 &&
    speeds.tide.v88 < speeds.lantern.v88;
  console.log(
    `  Feel: ${feelOk ? 'OK' : 'FAIL'} (atlas72-tide72=${(speeds.atlas.v72 - speeds.tide.v72).toFixed(0)}, lantern88-tide88=${(speeds.lantern.v88 - speeds.tide.v88).toFixed(0)})`,
  );

  // Build worker queue: for each table:
  //   - Primary bot on R1(101..140) and R2(501..540)
  //   - Other two bot models on R1(101..140)
  //   - Calm parity (8 seeds x 8 min)
  const queue = [];
  for (const tid of tables) {
    const prim = PRIMARY_MODEL[tid];
    queue.push({ jobType: 'classic', tableId: tid, model: prim, seedStart: 101, count: 40, tag: `${prim}:R1(101..140)` });
    queue.push({ jobType: 'classic', tableId: tid, model: prim, seedStart: 501, count: 40, tag: `${prim}:R2(501..540)` });
    for (const m of ['A', 'B', 'C']) {
      if (m !== prim) {
        queue.push({ jobType: 'classic', tableId: tid, model: m, seedStart: 101, count: 40, tag: `${m}:R1(101..140)` });
      }
    }
    if (!noCalm) {
      queue.push({ jobType: 'calm', tableId: tid });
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

  const classicByTable = Object.create(null);
  const calmByTable = Object.create(null);
  for (const r of results) {
    if (r.jobType === 'classic') (classicByTable[r.tableId] ||= []).push(r);
    else calmByTable[r.tableId] = r.res;
  }

  for (const tid of tables) {
    console.log(`\n=== ${tid.toUpperCase()} (primary=${PRIMARY_MODEL[tid]}) ===`);
    const rows = (classicByTable[tid] || []).sort((a, b) => a.tag.localeCompare(b.tag));
    for (const row of rows) {
      const r = row.res;
      const out = r.outlaneRatio * 100;
      const arm = r.armedRatio * 100;
      const isPrim = row.model === PRIMARY_MODEL[tid];
      let ok;
      if (isPrim) {
        const outMin = tid === 'lantern' || tid === 'moby' ? 40 : 42;
        const outMax = tid === 'lantern' || tid === 'moby' ? 55 : 53;
        const lifeMin = tid === 'lantern' ? 40 : tid === 'moby' ? 42 : 45;
        const lifeMax = tid === 'lantern' || tid === 'moby' ? 999 : 90;
        const armMax = tid === 'lantern' || tid === 'moby' ? 30 : 25;
        const finMin = tid === 'alice' || tid === 'moby' || tid === 'eighty' ? 0.2 : 0;
        ok = out >= outMin && out <= outMax && r.medianLife >= lifeMin && r.medianLife <= lifeMax && arm <= armMax && r.medianRanks >= 3 && r.finalesPerGame >= finMin;
      } else {
        ok = r.medianLife >= 25 && out >= 25 && out <= 70;
      }
      console.log(
        `  ${row.tag.padEnd(16)} [${ok ? 'OK' : 'MISS'}]: drains=${r.drains} out=${out.toFixed(1)}% life=${r.medianLife.toFixed(1)}s arm=${arm.toFixed(1)}% ranks=${r.medianRanks} fin/g=${r.finalesPerGame.toFixed(2)} nudges=${r.autoNudges} cap=${r.capped}`,
      );
    }
    if (calmByTable[tid]) {
      const c = calmByTable[tid];
      console.log(`  CALM (8x8m): score/min=${c.scorePerMin.toFixed(0)} fin/10m mean=${c.finMean10.toFixed(2)} med=${c.finMed10.toFixed(2)}`);
    }
  }
  if (!noCalm && Object.keys(calmByTable).length >= 3) {
    console.log('\n=== CALM SCORE PARITY SUMMARY ===');
    const allScores = Object.values(calmByTable).map((c) => c.scorePerMin);
    const mean = allScores.reduce((a, b) => a + b, 0) / allScores.length;
    for (const tid of tables) {
      if (!calmByTable[tid]) continue;
      const s = calmByTable[tid].scorePerMin;
      const dev = ((s - mean) / mean) * 100;
      console.log(`  ${tid.padEnd(7)}: ${s.toFixed(0)}/min (${dev >= 0 ? '+' : ''}${dev.toFixed(1)}% vs mean ${mean.toFixed(0)})`);
    }
  }
  console.log(`\nElapsed: ${((Date.now() - tStart) / 1000).toFixed(1)}s`);
}
