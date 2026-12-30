// Shared whole-game Classic balance measurement for the three original tables (used by balance-*.test.js).
//
// Why not a plain "is the measured number inside the band" on 40 games: 40 games give only ~160 drains, so the
// outlane share has a standard error of ~4 points and the median ball life one of ~10 s. Any harmless code change
// reshuffles the bot's games, and a value near a band edge then fails (or passes) by luck. So:
//   - 80 games per table instead of 40;
//   - a check fails only when the sample shows, at 3 standard errors, that the table is OUTSIDE its design band
//     (the bands themselves are unchanged);
//   - ball life counts main-board time only: a visit to the second board can never cost a ball, so its length says
//     nothing about how fast the main board drains.
import assert from 'node:assert/strict';
import { STEP, LANE_X, createRng, mirrorX } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';

export const SEED_START = 101;
export const SEEDS = 80;
export const Z = 3; // standard errors
const MAX_GAME_SEC = 1500;

/** The classic test bot: flips while a ball is within reach of a flipper, fires the Telescope now and then. */
export function makeClassicBot() {
  const st = { left: 0, right: 0, cool: { left: 0, right: 0 } };
  return (g) => {
    const inp = {};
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
      const p = g.world.geo.flippers.pivots[side];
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
    if (g.tableState.telescopeActive && Math.floor(g.world.time * 4) % 3 === 0) {
      inp.right = true;
    }
    return inp;
  };
}

/** Play whole Classic games and collect drains, main-board ball lives, armed-save time and completed ranks. */
export function measureClassic(tableId, seedStart = SEED_START, seeds = SEEDS) {
  const out = { drains: 0, outlane: 0, armedSteps: 0, playSteps: 0, lives: [], ranks: [] };
  for (let s = seedStart; s < seedStart + seeds; s++) {
    const g = createGame(tableId, 'classic', { seed: s });
    const bot = makeClassicBot();
    const r = createRng(s * 13);
    const ox = g.world.geo.circles.find((c) => c.id === 'outpost-left').x;
    let zone = 'centre';
    let lifeSteps = 0;
    let ranksCompleted = 0;
    const prevY = Object.create(null);
    for (let i = 0; i < Math.round(MAX_GAME_SEC / STEP); i++) {
      const inp = bot(g);
      if (g.phase === 'ready') {
        inp.pull = i % 200 < 60;
        inp.pullAmount = r() * 0.7;
      }
      g.frameEvents = [];
      const ev = stepFixed(g, inp);
      if (g.phase === 'playing') {
        out.playSteps++;
        if (g.world.outlaneSaveLeft || g.world.outlaneSaveRight) out.armedSteps++;
      }
      if (!g.miniBoard) {
        lifeSteps++;
        for (const b of g.world.balls) {
          const py = prevY[b.id] ?? b.y;
          if (py < 800 && b.y >= 800 && b.layer === 0) {
            zone = b.x < ox + 2 || (b.x > mirrorX(ox) - 2 && b.x < LANE_X) ? 'outlane' : 'centre';
          }
          prevY[b.id] = b.y;
        }
      }
      for (const e of ev) {
        if (e.kind === 'missionComplete') ranksCompleted++;
        if (e.kind === 'drain' && e.calm === false) {
          out.drains++;
          if (zone === 'outlane') out.outlane++;
          out.lives.push(lifeSteps * STEP);
          lifeSteps = 0;
        }
        if (e.kind === 'ballReady') lifeSteps = 0;
      }
      if (g.phase === 'gameover') break;
    }
    out.ranks.push(ranksCompleted);
  }
  return out;
}

/** Share with its Z-standard-error interval. */
export function shareInterval(hits, n, z = Z) {
  const p = n > 0 ? hits / n : 0;
  const se = n > 0 ? Math.sqrt(Math.max(p * (1 - p), 1e-9) / n) : 0;
  return { value: p, lo: p - z * se, hi: p + z * se };
}

/** Median with its distribution-free Z-standard-error interval (order statistics n/2 -+ Z * sqrt(n) / 2). */
export function medianInterval(values, z = Z) {
  const v = values.slice().sort((a, b) => a - b);
  const n = v.length;
  const half = (z * Math.sqrt(n)) / 2;
  const at = (i) => v[Math.max(0, Math.min(n - 1, Math.round(i)))];
  return { value: v[n >> 1], lo: at(n / 2 - half), hi: at(n / 2 + half) };
}

/** Fail only when the interval lies completely outside [min, max]. */
export function assertInBand(name, iv, min, max, fmt = (x) => x.toFixed(1)) {
  assert.ok(
    iv.hi >= min && iv.lo <= max,
    `${name} must be ${fmt(min)}-${fmt(max)}, measured ${fmt(iv.value)} (${Z} s.e. interval ${fmt(iv.lo)}-${fmt(iv.hi)})`,
  );
}

/** Measure one table and check it against its design band. */
export function checkClassicBalance(tCtx, tableId, band) {
  const m = measureClassic(tableId);
  const outlane = shareInterval(m.outlane, m.drains);
  const life = medianInterval(m.lives);
  const armed = m.playSteps > 0 ? m.armedSteps / m.playSteps : 0;
  const ranks = m.ranks.slice().sort((a, b) => a - b)[m.ranks.length >> 1];
  const pct = (x) => `${(x * 100).toFixed(1)}%`;
  const sec = (x) => `${x.toFixed(1)}s`;
  tCtx.diagnostic(
    `classic ${tableId} (seeds ${SEED_START}..${SEED_START + SEEDS - 1}): drains=${m.drains} ` +
      `outlane=${pct(outlane.value)} [${pct(outlane.lo)}..${pct(outlane.hi)}] ` +
      `mainLifeMed=${sec(life.value)} [${sec(life.lo)}..${sec(life.hi)}] armed=${pct(armed)} ranksMed=${ranks}`,
  );
  assert.ok(m.drains >= SEEDS * 3, `${tableId}: expected >= ${SEEDS * 3} drains, got ${m.drains}`);
  assertInBand(`${tableId}: classic outlane-drain ratio`, outlane, band.outlane[0], band.outlane[1], pct);
  assertInBand(`${tableId}: classic median main-board ball life`, life, band.life[0], band.life[1], sec);
  assert.ok(armed <= band.armed, `${tableId}: classic save armed time must be <= ${pct(band.armed)}, got ${pct(armed)}`);
  assert.ok(ranks >= band.ranks, `${tableId}: classic median completed ranks must be >= ${band.ranks}, got ${ranks}`);
}
