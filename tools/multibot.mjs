// Multi-bot whole-game Classic balance runner across all 6 tables and all 3 shared bot models.
// Usage:
//   node tools/multibot.mjs 1000-1039
//   node tools/multibot.mjs 1000 1039
//   node tools/multibot.mjs 1000-1039 --tables=lantern,moby --bots=early,length,late
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

import { STEP, LANE_X, createRng } from '../web/js/physics.js';
import { createGame, stepFixed } from '../web/js/game.js';
import { TABLE_IDS } from '../web/js/tables/index.js';
import { BOT_MODELS, createBot } from '../tests/unit/bots.mjs';

const MAX_GAME_SEC = 1500;

function median(arr) {
  if (!arr.length) return 0;
  const sorted = arr.slice().sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
}

function measureTableBot(tableId, botModel, seedStart, seedEnd) {
  const count = seedEnd - seedStart + 1;
  const maxSteps = Math.round(MAX_GAME_SEC / STEP);

  let outlaneDrains = 0;
  let totalDrains = 0;
  let armedSteps = 0;
  let playSteps = 0;
  let totalFinales = 0;
  let cappedGames = 0;
  let totalMiniEntries = 0;
  let gamesWithMini = 0;
  let totalMiniCompletions = 0;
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
    let gameMiniEntries = 0;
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

      if (!g.miniBoard) {
        for (const b of g.world.balls) {
          const py = prevY[b.id] ?? b.y;
          if (py < 800 && b.y >= 800 && b.layer === 0) {
            zone = b.x < ox + 2 || (b.x > rx - 2 && b.x < LANE_X) ? 'outlane' : 'centre';
          }
          prevY[b.id] = b.y;
        }
      }

      for (const e of ev) {
        if (e.kind === 'missionComplete') ranksCompleted++;
        if (e.kind === 'finaleStart') totalFinales++;
        if (e.kind === 'miniBoardEnter') {
          totalMiniEntries++;
          gameMiniEntries++;
        }
        if (e.kind === 'miniBoardExit' && e.reason === 'complete') {
          totalMiniCompletions++;
        }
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

    if (g.phase !== 'gameover') cappedGames++;
    if (gameMiniEntries > 0) gamesWithMini++;
    ranksPerGame.push(ranksCompleted);
  }

  return {
    tableId,
    botModel,
    seedStart,
    seedEnd,
    games: count,
    drains: totalDrains,
    outlaneDrains,
    armedSteps,
    playSteps,
    totalFinales,
    totalMiniEntries,
    gamesWithMini,
    totalMiniCompletions,
    lives,
    ranksPerGame,
    cappedGames,
  };
}

function summarizeTableBot(tableId, botModel, seedStart, seedEnd, parts) {
  let games = 0;
  let drains = 0;
  let outlaneDrains = 0;
  let armedSteps = 0;
  let playSteps = 0;
  let totalFinales = 0;
  let totalMiniEntries = 0;
  let gamesWithMini = 0;
  let totalMiniCompletions = 0;
  let cappedGames = 0;
  const lives = [];
  const ranksPerGame = [];
  for (const p of parts) {
    games += p.games;
    drains += p.drains;
    outlaneDrains += p.outlaneDrains;
    armedSteps += p.armedSteps;
    playSteps += p.playSteps;
    totalFinales += p.totalFinales;
    totalMiniEntries += p.totalMiniEntries;
    gamesWithMini += p.gamesWithMini;
    totalMiniCompletions += p.totalMiniCompletions;
    cappedGames += p.cappedGames;
    for (let i = 0; i < p.lives.length; i++) lives.push(p.lives[i]);
    for (let i = 0; i < p.ranksPerGame.length; i++) ranksPerGame.push(p.ranksPerGame[i]);
  }
  return {
    tableId,
    botModel,
    seedStart,
    seedEnd,
    games,
    drains,
    outlanePct: drains > 0 ? (outlaneDrains / drains) * 100 : 0,
    lifeMed: median(lives),
    armedPct: playSteps > 0 ? (armedSteps / playSteps) * 100 : 0,
    ranksMed: median(ranksPerGame),
    finalesPerGame: games > 0 ? totalFinales / games : 0,
    miniGamesPct: games > 0 ? (gamesWithMini / games) * 100 : 0,
    miniEntriesPerGame: games > 0 ? totalMiniEntries / games : 0,
    miniCompPerEntry: totalMiniEntries > 0 ? totalMiniCompletions / totalMiniEntries : 0,
    cappedGames,
  };
}

function parseArgs(argv) {
  let seedStart = 1000;
  let seedEnd = 1039;
  let tables = [...TABLE_IDS];
  let bots = [...BOT_MODELS];
  const positional = [];

  for (const arg of argv) {
    if (arg.startsWith('--tables=')) {
      tables = arg
        .slice('--tables='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (arg.startsWith('--bots=')) {
      bots = arg
        .slice('--bots='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    } else if (!arg.startsWith('--')) {
      positional.push(arg);
    }
  }

  if (positional.length === 1) {
    const m = positional[0].match(/^(\d+)(?:-|\.\.)(\d+)$/);
    if (!m) {
      throw new Error(`Invalid seed range "${positional[0]}". Expected START-END (e.g. 1000-1039).`);
    }
    seedStart = Number(m[1]);
    seedEnd = Number(m[2]);
  } else if (positional.length >= 2) {
    seedStart = Number(positional[0]);
    seedEnd = Number(positional[1]);
  }

  if (!Number.isInteger(seedStart) || !Number.isInteger(seedEnd) || seedEnd < seedStart) {
    throw new Error(`Invalid seed range: ${seedStart}..${seedEnd}`);
  }
  for (const tid of tables) {
    if (!TABLE_IDS.includes(tid)) throw new Error(`Unknown table: ${tid}`);
  }
  for (const b of bots) {
    if (!BOT_MODELS.includes(b)) throw new Error(`Unknown bot model: ${b}`);
  }
  return { seedStart, seedEnd, tables, bots };
}

if (!isMainThread) {
  const { tableId, botModel, seedStart, seedEnd } = workerData;
  parentPort.postMessage(measureTableBot(tableId, botModel, seedStart, seedEnd));
} else {
  const tStart = Date.now();
  const { seedStart, seedEnd, tables, bots } = parseArgs(process.argv.slice(2));
  const selfPath = fileURLToPath(import.meta.url);
  const cpus = Math.max(1, os.availableParallelism ? os.availableParallelism() : os.cpus().length);
  const totalSeeds = seedEnd - seedStart + 1;
  const chunkSize = totalSeeds > 16 ? Math.max(8, Math.ceil(totalSeeds / (cpus * 2))) : totalSeeds;
  const queue = [];
  for (const tableId of tables) {
    for (const botModel of bots) {
      for (let s0 = seedStart; s0 <= seedEnd; s0 += chunkSize) {
        const s1 = Math.min(seedEnd, s0 + chunkSize - 1);
        queue.push({ tableId, botModel, seedStart: s0, seedEnd: s1 });
      }
    }
  }

  const maxWorkers = Math.min(queue.length, cpus);
  const results = [];
  let nextIdx = 0;

  await new Promise((resolve, reject) => {
    let active = 0;
    const launch = () => {
      while (active < maxWorkers && nextIdx < queue.length) {
        const job = queue[nextIdx++];
        active++;
        const w = new Worker(selfPath, { workerData: job });
        w.on('message', (res) => {
          results.push(res);
        });
        w.on('error', reject);
        w.on('exit', (code) => {
          if (code !== 0) {
            reject(new Error(`Worker exited with ${code} for ${job.tableId}/${job.botModel}`));
            return;
          }
          active--;
          if (active === 0 && nextIdx >= queue.length) {
            resolve();
          } else {
            launch();
          }
        });
      }
    };
    launch();
  });

  const grouped = Object.create(null);
  for (const r of results) {
    const k = `${r.tableId}:${r.botModel}`;
    (grouped[k] ||= []).push(r);
  }
  const byKey = Object.create(null);
  for (const tableId of tables) {
    for (const botModel of bots) {
      const k = `${tableId}:${botModel}`;
      byKey[k] = summarizeTableBot(tableId, botModel, seedStart, seedEnd, grouped[k] || []);
    }
  }

  const count = seedEnd - seedStart + 1;
  console.log(`Multibot Classic whole-game report (seeds ${seedStart}-${seedEnd}, n=${count}, cap=${MAX_GAME_SEC}s)`);
  console.log('table     bot     outlane%   lifeMed   armed%   ranksMed   fin/game  mini%  mini/g  comp/ent  drains   cap');
  console.log('------------------------------------------------------------------------------------------------------------');
  for (const tableId of tables) {
    for (const botModel of bots) {
      const r = byKey[`${tableId}:${botModel}`];
      console.log(
        `${tableId.padEnd(9)} ${botModel.padEnd(7)} ` +
          `${r.outlanePct.toFixed(1).padStart(7)}% ` +
          `${(r.lifeMed.toFixed(1) + 's').padStart(9)} ` +
          `${(r.armedPct.toFixed(1) + '%').padStart(8)} ` +
          `${String(r.ranksMed).padStart(10)} ` +
          `${r.finalesPerGame.toFixed(2).padStart(10)} ` +
          `${(r.miniGamesPct.toFixed(0) + '%').padStart(6)} ` +
          `${r.miniEntriesPerGame.toFixed(2).padStart(7)} ` +
          `${r.miniCompPerEntry.toFixed(2).padStart(9)} ` +
          `${String(r.drains).padStart(8)} ` +
          `${String(r.cappedGames).padStart(5)}`,
      );
    }
  }
  console.log(`Elapsed: ${((Date.now() - tStart) / 1000).toFixed(1)}s`);
}
