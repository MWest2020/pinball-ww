// Round 7b multi-bot robustness test: every table and every shared bot model
// ('early', 'length', 'late') on one 40-seed whole-game Classic range (cap 1500 s)
// must achieve ball-life median >= 30 s, outlane share 25-75%, and median ranks >= 1.
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

import { STEP, LANE_X, createRng } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { TABLE_IDS } from '../../web/js/tables/index.js';
import { BOT_MODELS, createBot } from './bots.mjs';

const SEED_START = 1000;
const SEED_END = 1039;
const MAX_GAME_SEC = 1500;

function median(arr) {
  if (!arr.length) return 0;
  const sorted = arr.slice().sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
}

function measureTableBot(tableId, botModel, seedStart, seedEnd) {
  const maxSteps = Math.round(MAX_GAME_SEC / STEP);
  let outlaneDrains = 0;
  let totalDrains = 0;
  let totalFinales = 0;
  const lives = [];
  const ranksPerGame = [];

  for (let s = seedStart; s <= seedEnd; s++) {
    const g = createGame(tableId, 'classic', { seed: s });
    const bot = createBot(botModel);
    const r = createRng(s * 13);
    const ox = g.world.geo.circles.find((c) => c.id === 'outpost-left').x;
    const rx = g.world.geo.circles.find((c) => c.id === 'outpost-right').x;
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

      for (const b of g.world.balls) {
        const py = prevY[b.id] ?? b.y;
        if (py < 800 && b.y >= 800 && b.layer === 0) {
          zone = b.x < ox + 2 || (b.x > rx - 2 && b.x < LANE_X) ? 'outlane' : 'centre';
        }
        prevY[b.id] = b.y;
      }

      for (const e of ev) {
        if (e.kind === 'missionComplete') ranksCompleted++;
        if (e.kind === 'finaleStart') totalFinales++;
        if (e.kind === 'ballReady') t0 = i * STEP;
        if (e.kind === 'drain' && e.calm === false) {
          totalDrains++;
          if (zone === 'outlane') outlaneDrains++;
          lives.push(i * STEP - t0);
          t0 = i * STEP;
        }
      }
      if (g.phase === 'gameover') break;
    }
    ranksPerGame.push(ranksCompleted);
  }

  return {
    tableId,
    botModel,
    drains: totalDrains,
    outlaneRatio: totalDrains > 0 ? outlaneDrains / totalDrains : 0,
    lifeMed: median(lives),
    ranksMed: median(ranksPerGame),
    finalesPerGame: totalFinales / (seedEnd - seedStart + 1),
  };
}

if (!isMainThread) {
  const { tableId, botModel, seedStart, seedEnd } = workerData;
  parentPort.postMessage(measureTableBot(tableId, botModel, seedStart, seedEnd));
} else {
  test('R7b robustness: every table and every bot model (early, length, late) on 40 whole Classic games achieves life >= 30 s, outlane 25-75%, and ranks >= 1', async (tCtx) => {
    const selfPath = fileURLToPath(import.meta.url);
    const queue = [];
    for (const tableId of TABLE_IDS) {
      for (const botModel of BOT_MODELS) {
        queue.push({ tableId, botModel, seedStart: SEED_START, seedEnd: SEED_END });
      }
    }

    const maxWorkers = Math.min(
      queue.length,
      Math.max(1, os.availableParallelism ? os.availableParallelism() : os.cpus().length),
    );
    const results = [];
    let nextIdx = 0;

    await new Promise((resolve, reject) => {
      let active = 0;
      const launch = () => {
        while (active < maxWorkers && nextIdx < queue.length) {
          const job = queue[nextIdx++];
          active++;
          const w = new Worker(selfPath, { workerData: job });
          w.on('message', (res) => results.push(res));
          w.on('error', reject);
          w.on('exit', (code) => {
            if (code !== 0) {
              reject(new Error(`Worker exited with ${code} for ${job.tableId}/${job.botModel}`));
              return;
            }
            active--;
            if (active === 0 && nextIdx >= queue.length) resolve();
            else launch();
          });
        }
      };
      launch();
    });

    const byKey = Object.create(null);
    for (const r of results) byKey[`${r.tableId}:${r.botModel}`] = r;

    const failures = [];
    for (const tableId of TABLE_IDS) {
      for (const botModel of BOT_MODELS) {
        const r = byKey[`${tableId}:${botModel}`];
        const outPct = r.outlaneRatio * 100;
        tCtx.diagnostic(
          `${tableId.padEnd(8)} ${botModel.padEnd(7)} outlane=${outPct.toFixed(1)}% lifeMed=${r.lifeMed.toFixed(1)}s ranksMed=${r.ranksMed} fin/g=${r.finalesPerGame.toFixed(2)}`,
        );
        if (r.lifeMed < 30) {
          failures.push(`${tableId}/${botModel}: ball-life median must be >= 30 s, got ${r.lifeMed.toFixed(1)} s`);
        }
        if (r.outlaneRatio < 0.25 || r.outlaneRatio > 0.75) {
          failures.push(`${tableId}/${botModel}: outlane share must be 25-75%, got ${outPct.toFixed(1)}%`);
        }
        if (r.ranksMed < 1) {
          failures.push(`${tableId}/${botModel}: median ranks completed must be >= 1, got ${r.ranksMed}`);
        }
      }
    }

    assert.equal(failures.length, 0, `Robustness failures (seeds ${SEED_START}-${SEED_END}):\n  ${failures.join('\n  ')}`);
  });
}
