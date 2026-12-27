// Shared pinball test bots for balance and multi-bot robustness checks.
// Three bot models so balance is never overfitted to a single flip-trigger distance:
//   A: flip when ball is within 100 u horizontally of pivot (classic tables & Alice test bot)
//   B: flip when ball is within flipper length + 10 u horizontally (Moby & 80 Days test bot)
//   C: flip only when ball is over the lowered flipper: within length * cos(rest) + 10 u
import { STEP, LANE_X, createRng, mirrorX } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';

export const BOT_MODELS = Object.freeze(['A', 'B', 'C']);

/** Return the horizontal reach threshold (u from pivot) for a given bot model and flipper spec. */
export function botReachFor(model, fSpec) {
  const len = (fSpec && fSpec.len) || 90;
  if (model === 'A') return 100;
  if (model === 'B') return len + 10;
  if (model === 'C') {
    const rest = fSpec && Number.isFinite(fSpec.rest) ? fSpec.rest : 0.54;
    return len * Math.cos(rest) + 10;
  }
  throw new Error(`Unknown bot model: ${model}`);
}

/** Create a stateful deterministic flipper bot for model 'A', 'B', or 'C'. */
export function makeBot(model = 'A') {
  const st = { left: 0, right: 0, cool: { left: 0, right: 0 } };
  const yMaxOff = model === 'A' ? 5 : 8;
  return (g) => {
    const inp = {};
    const fSpec = g.world.geo.flippers;
    const pivots = fSpec.pivots;
    const reach = botReachFor(model, fSpec);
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

/**
 * Measure whole-game Classic balance over `count` seeds starting at `seedStart`
 * under bot model `model` ('A' | 'B' | 'C'), capped at `maxGameSec` (default 1500 s).
 */
export function measureClassicRange(tableId, seedStart, count, model = 'A', maxGameSec = 1500) {
  let tableOutlane = 0;
  let tableDrains = 0;
  let armedSteps = 0;
  let playSteps = 0;
  let totalFinales = 0;
  let autoNudges = 0;
  let capped = 0;
  const lives = [];
  const ranksDone = [];
  const maxSteps = Math.round(maxGameSec / STEP);

  for (let s = seedStart; s < seedStart + count; s++) {
    const g = createGame(tableId, 'classic', { seed: s });
    const bot = makeBot(model);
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
    model,
    seedStart,
    count,
    drains: tableDrains,
    outlaneDrains: tableOutlane,
    outlaneRatio: tableDrains > 0 ? tableOutlane / tableDrains : 0,
    medianLife: lives.length ? lives[lives.length >> 1] : 0,
    armedRatio: playSteps > 0 ? armedSteps / playSteps : 0,
    medianRanks: ranksDone.length ? ranksDone[ranksDone.length >> 1] : 0,
    finalesPerGame: totalFinales / count,
    autoNudges,
    capped,
  };
}
