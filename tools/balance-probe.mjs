// One-shot balance probe for Atlas, Tide, and Alice across 3 disjoint 40-seed ranges.
// Uses the exact bot from tests/unit/tables.test.js classic balance, whole games capped at 1500 s.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

import { STEP, LANE_X, createRng, mirrorX } from '../web/js/physics.js';
import { createGame, stepFixed } from '../web/js/game.js';

const TABLES = ['atlas', 'tide', 'alice'];
const RANGES = [
  { name: 'R1(101..140)', start: 101, count: 40 },
  { name: 'R2(501..540)', start: 501, count: 40 },
  { name: 'R3(901..940)', start: 901, count: 40 },
];
const MAX_GAME_SEC = 1500;

function makeBot() {
  const st = { left: 0, right: 0, cool: { left: 0, right: 0 } };
  return (g) => {
    const inp = {};
    const pivots = g.world.geo.flippers.pivots;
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
        if (dx > -5 && dx < 100 && b.y > p.y - 75 && b.y < p.y + 5 && b.vy > -30) {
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

function measureTableRange(tableId, seedStart, count) {
  let tableOutlane = 0;
  let tableDrains = 0;
  let armedSteps = 0;
  let playSteps = 0;
  let totalFinales = 0;
  let cappedGames = 0;
  const lives = [];
  const ranksDone = [];
  const rankReached = [0, 0, 0, 0, 0, 0]; // completed >= 0..5
  const resetsByRank = [0, 0, 0, 0, 0];
  let readyStartSec = 0;
  let readyFinaleCount = 0;

  const maxSteps = Math.round(MAX_GAME_SEC / STEP);

  for (let s = seedStart; s < seedStart + count; s++) {
    const g = createGame(tableId, 'classic', { seed: s });
    const bot = makeBot();
    const r = createRng(s * 13);
    const ox = g.world.geo.circles.find((c) => c.id === 'outpost-left').x;
    let zone = 'centre';
    let t0 = 0;
    let maxRanks = 0;
    let finStarts = 0;
    let hitReadyFinale = false;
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
        if (g.missions.phase === 'readyStart') {
          readyStartSec += STEP;
          if (g.missions.rankIndex === 4) hitReadyFinale = true;
        }
      }
      const curRanks = (g.missions.cycle - 1) * 5 + g.missions.completedRanks;
      if (curRanks > maxRanks) maxRanks = curRanks;

      for (const b of g.world.balls) {
        const py = prevY[b.id] ?? b.y;
        if (py < 800 && b.y >= 800 && b.layer === 0) {
          zone = b.x < ox + 2 || (b.x > mirrorX(ox) - 2 && b.x < LANE_X) ? 'outlane' : 'centre';
        }
        prevY[b.id] = b.y;
      }
      for (const e of ev) {
        if (e.kind === 'drain' && e.calm === false) {
          tableDrains++;
          if (zone === 'outlane') tableOutlane++;
          lives.push(i * STEP - t0);
          t0 = i * STEP;
        }
        if (e.kind === 'ballReady') t0 = i * STEP;
        if (e.kind === 'finaleStart') finStarts++;
        if (e.kind === 'missionReset' && g.missions.rankIndex >= 0 && g.missions.rankIndex < 5) {
          resetsByRank[g.missions.rankIndex]++;
        }
      }
      if (g.phase === 'gameover') break;
    }
    if (g.phase !== 'gameover') cappedGames++;
    totalFinales += finStarts;
    if (hitReadyFinale) readyFinaleCount++;
    ranksDone.push(maxRanks);
    for (let k = 0; k <= 5; k++) {
      if (maxRanks >= k) rankReached[k]++;
    }
  }

  lives.sort((a, b) => a - b);
  ranksDone.sort((a, b) => a - b);
  return {
    tableId,
    seedStart,
    count,
    drains: tableDrains,
    outlanePct: tableDrains > 0 ? (tableOutlane / tableDrains) * 100 : 0,
    lifeMed: lives.length ? lives[lives.length >> 1] : 0,
    armedPct: playSteps > 0 ? (armedSteps / playSteps) * 100 : 0,
    ranksMed: ranksDone.length ? ranksDone[ranksDone.length >> 1] : 0,
    finalesPerGame: totalFinales / count,
    cappedGames,
    rankReached,
    resetsByRank,
    readyFinaleCount,
    avgReadyStartSec: readyStartSec / count,
  };
}

if (!isMainThread) {
  const { tableId, range } = workerData;
  const res = measureTableRange(tableId, range.start, range.count);
  parentPort.postMessage({ rangeName: range.name, res });
} else {
  const tStart = Date.now();
  const selfPath = fileURLToPath(import.meta.url);
  const jobs = [];
  for (const tableId of TABLES) {
    for (const range of RANGES) {
      jobs.push(
        new Promise((resolve, reject) => {
          const w = new Worker(selfPath, { workerData: { tableId, range } });
          w.on('message', resolve);
          w.on('error', reject);
          w.on('exit', (code) => {
            if (code !== 0) reject(new Error(`Worker exited with ${code}`));
          });
        }),
      );
    }
  }

  const results = await Promise.all(jobs);
  const byTable = Object.create(null);
  for (const { rangeName, res } of results) {
    (byTable[res.tableId] ||= []).push({ rangeName, res });
  }

  const ok = (cond) => (cond ? 'OK' : 'MISS');

  for (const tableId of TABLES) {
    console.log(`\n=== ${tableId.toUpperCase()} ===`);
    for (const { rangeName, res } of byTable[tableId]) {
      const outOk = res.outlanePct >= 42 && res.outlanePct <= 53;
      const lifeOk = res.lifeMed >= 45 && res.lifeMed <= 90;
      const armOk = res.armedPct <= 25;
      const rankOk = res.ranksMed >= 3;
      const finOk = tableId !== 'alice' || res.finalesPerGame >= 0.2;
      const allOk = outOk && lifeOk && armOk && rankOk && finOk;
      console.log(
        `${rangeName} [${ok(allOk)}]: drains=${res.drains} outlane=${res.outlanePct.toFixed(1)}%${outOk ? '' : '!'} lifeMed=${res.lifeMed.toFixed(1)}s${lifeOk ? '' : '!'} armed=${res.armedPct.toFixed(1)}%${armOk ? '' : '!'} ranksMed=${res.ranksMed}${rankOk ? '' : '!'} fin/g=${res.finalesPerGame.toFixed(2)}${finOk ? '' : '!'} cap=${res.cappedGames}`,
      );
      if (tableId === 'alice') {
        console.log(
          `   alice diag: reached>=1..5=[${res.rankReached.slice(1).join(',')}] readyFin=${res.readyFinaleCount} resets=[${res.resetsByRank.join(',')}] avgReadyStart=${res.avgReadyStartSec.toFixed(1)}s`,
        );
      }
    }
  }
  console.log(`\nElapsed: ${((Date.now() - tStart) / 1000).toFixed(1)}s`);
}
