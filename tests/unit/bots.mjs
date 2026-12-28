// Shared classic test/tool bot models that read per-table geo.flippers and differ
// ONLY in WHEN they flip (horizontal reach from each flipper pivot):
//   - 'early':  ball within 100 u horizontally of the pivot (the old classic test bot)
//   - 'length': ball within flipper length + 10 u (the classics' test bot)
//   - 'late':   ball over the flipper: within length * cos(rest) + 10 u
// Same hold (60 steps) and cooldown (40 steps) across all three models.

export const BOT_MODELS = Object.freeze(['early', 'length', 'late']);
export const BOT_HOLD_STEPS = 60;
export const BOT_COOLDOWN_STEPS = 40;

/** Horizontal flip-trigger reach (in playfield units from pivot) for a bot model and flipper spec. */
export function getBotReach(model, fSpec) {
  const len = (fSpec && fSpec.len) || 90;
  const rest = fSpec && Number.isFinite(fSpec.rest) ? fSpec.rest : 0.54;
  if (model === 'early') return 100;
  if (model === 'length') return len + 10;
  if (model === 'late') return len * Math.cos(rest) + 10;
  throw new Error(`Unknown bot model: ${model} (expected one of ${BOT_MODELS.join(', ')})`);
}

/** Horizontal flip-trigger reach for an extra/upper flipper spec per bot model. */
export function getExtraBotReach(model, efSpec) {
  const len = (efSpec && (efSpec.length || efSpec.len)) || 64;
  const rest = efSpec && Number.isFinite(efSpec.rest) ? efSpec.rest : 0.54;
  if (model === 'early') return Math.round(len * (100 / 90) + 10);
  if (model === 'length') return len + 10;
  if (model === 'late') return len * Math.cos(rest) + 10;
  throw new Error(`Unknown bot model: ${model} (expected one of ${BOT_MODELS.join(', ')})`);
}

/**
 * Create a stateful bot controller `(game) => input` for one of BOT_MODELS.
 * All three models share identical hold, cooldown, vertical band, and Telescope handling,
 * differing solely in horizontal reach from geo.flippers.pivots (and geo.extraFlippers).
 */
export function createBot(model = 'length') {
  if (!BOT_MODELS.includes(model)) {
    throw new Error(`Unknown bot model: ${model} (expected one of ${BOT_MODELS.join(', ')})`);
  }
  const st = { left: 0, right: 0, cool: { left: 0, right: 0 }, extra: [] };
  return (g) => {
    const inp = {};
    const fSpec = g.world.geo.flippers;
    const pivots = fSpec.pivots;
    const reach = getBotReach(model, fSpec);
    for (const side of ['left', 'right']) {
      if (st[side] > 0) {
        st[side]--;
        inp[side] = true;
        if (st[side] === 0) st.cool[side] = BOT_COOLDOWN_STEPS;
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
          st[side] = BOT_HOLD_STEPS;
          inp[side] = true;
          break;
        }
      }
    }
    const extras = g.world.geo.extraFlippers;
    if (extras && extras.length > 0) {
      while (st.extra.length < extras.length) st.extra.push({ hold: 0, cool: 0 });
      for (let ei = 0; ei < extras.length; ei++) {
        const ef = extras[ei];
        const es = st.extra[ei];
        if (es.hold > 0) {
          es.hold--;
          inp[ef.side] = true;
          if (es.hold === 0) es.cool = BOT_COOLDOWN_STEPS;
          continue;
        }
        if (es.cool > 0) {
          es.cool--;
          continue;
        }
        const p = ef.pivot;
        const dir = ef.dir ?? (ef.side === 'left' ? 1 : -1);
        const efReach = getExtraBotReach(model, ef);
        const tipDrop = Math.max(8, Math.sin(Math.max(0, ef.rest)) * ef.length + 14);
        for (const b of g.world.balls) {
          if (b.layer || b.scoopId) continue;
          const dx = dir * (b.x - p.x);
          if (dx > 14 && dx < efReach && b.y > p.y - 36 && b.y < p.y + tipDrop && b.vy > -30) {
            es.hold = 28;
            inp[ef.side] = true;
            break;
          }
        }
      }
    }
    if (g.tableState && g.tableState.telescopeActive && Math.floor(g.world.time * 4) % 3 === 0) {
      inp.right = true;
    }
    return inp;
  };
}

export const makeEarlyBot = () => createBot('early');
export const makeLengthBot = () => createBot('length');
export const makeLateBot = () => createBot('late');
