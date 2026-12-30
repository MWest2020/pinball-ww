// Round 12: a late flipper press can still finish the second-board goal (Lantern, Tide, Atlas), and Okto's Dutch
// captions fit the apron ribbon.
import test from 'node:test';
import assert from 'node:assert/strict';

import { STEP, XC, DRAIN_Y } from '../../web/js/physics.js';
import { createGame, stepFixed } from '../../web/js/game.js';
import { LATE_CATCH_WINDOW_S, LATE_CATCH_Y, drawApronCameo } from '../../web/js/tables/common.js';
import { WORKSHOP_LATE_CATCHES, WORKSHOP_FEED, WORKSHOP_CANDLE_ID, WORKSHOP_HANG_HITS } from '../../web/js/tables/lantern.js';
import { ORRERY_LATE_CATCHES, ORRERY_FEED } from '../../web/js/tables/atlas.js';
import { GROTTO_LATE_CATCHES, GROTTO_FEED } from '../../web/js/tables/tide.js';
import { STRINGS, t } from '../../web/js/i18n.js';

const BOARDS = [
  { table: 'lantern', id: 'workshop', catches: WORKSHOP_LATE_CATCHES, feed: WORKSHOP_FEED, label: 'label.workshopCatch' },
  { table: 'atlas', id: 'orrery', catches: ORRERY_LATE_CATCHES, feed: ORRERY_FEED, label: 'label.orreryCatch' },
  { table: 'tide', id: 'grotto', catches: GROTTO_LATE_CATCHES, feed: GROTTO_FEED, label: 'label.grottoSave' },
];

function run(g, seconds, input = {}, until = null) {
  const all = [];
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    g.frameEvents = [];
    for (const e of stepFixed(g, input)) all.push(e);
    if (until && until(all)) break;
  }
  return all;
}

function enter(board, seed = 5200) {
  const g = createGame(board.table, 'classic', { seed });
  const b = g.world.balls[0];
  g.world.plungerBall = null;
  g.phase = 'playing';
  b.gate = true;
  b.ridingLaunch = false;
  b.x = 254;
  b.y = 480;
  b.vx = 0;
  b.vy = 0;
  g.enterMiniBoard(board.id, { holdPos: { x: 200, y: 400 } });
  run(g, 0.75);
  assert.equal(g.miniBoard && g.miniBoard.phase, 'active');
  if (g.miniBoard.state.saveLeft) g.miniBoard.state.saveLeft = 0; // Okto's own early catch is tested in tide-r11
  return g;
}

/** Drop the ball straight between the flippers, already too low to be flipped. */
function dropThrough(g) {
  const b = g.world.balls[0];
  b.x = XC;
  b.y = 905;
  b.vx = 0;
  b.vy = 500;
  b.scoopId = null;
}

const caught = (label) => (all) => all.some((e) => e.kind === 'label' && e.key === label);
const left = (all) => all.some((e) => e.kind === 'miniBoardExit');

test('R12 #1: a late press (either flipper) as the ball slips through sends it back in from the top, a fixed number of times per visit', () => {
  for (const board of BOARDS) {
    for (const side of ['left', 'right']) {
      const g = enter(board);
      const balls = g.ballNumber;
      for (let n = 0; n < board.catches; n++) {
        dropThrough(g);
        run(g, STEP, {});
        const ev = run(g, 0.5, { [side]: true }, caught(board.label));
        assert.ok(caught(board.label)(ev), `${board.table} ${side}: catch ${n + 1} of ${board.catches}`);
        assert.equal(g.miniBoard.phase, 'active');
        assert.equal(g.world.balls.length, 1);
        const b = g.world.balls[0];
        assert.ok(Math.abs(b.x - board.feed.x) < 4 && Math.abs(b.y - board.feed.y) < 4, `${board.table}: back at the feed`);
      }
      dropThrough(g);
      run(g, STEP, {});
      const last = run(g, 1.5, { [side]: true }, left);
      assert.ok(last.some((e) => e.kind === 'miniBoardExit' && e.reason === 'drain'), `${board.table}: catches are limited`);
      assert.equal(g.ballNumber, balls, 'the visit never costs a ball');
    }
  }
});

test('R12 #2: no catch without a press, with a flipper held since before the visit, long after the last press, or while tilted', () => {
  for (const board of BOARDS) {
    const g = enter(board);
    dropThrough(g);
    assert.ok(run(g, 1.5, {}, left).some((e) => e.kind === 'miniBoardExit' && e.reason === 'drain'), `${board.table}: no press`);

    const held = enter(board);
    held.prevInput.left = true;
    dropThrough(held);
    const evHeld = run(held, 1.5, { left: true }, left);
    assert.equal(caught(board.label)(evHeld), false, `${board.table}: holding is not a press`);

    const old = enter(board);
    old.world.balls[0].scoopId = '__test'; // park the ball while the press gets old
    old.world.balls[0].scoopTimer = 99;
    run(old, 0.1, { left: true });
    run(old, LATE_CATCH_WINDOW_S + 0.1, {});
    dropThrough(old);
    assert.equal(caught(board.label)(run(old, 1.5, {}, left)), false, `${board.table}: an old press does not count`);

    const tilted = enter(board);
    tilted.tilted = true;
    dropThrough(tilted);
    assert.equal(caught(board.label)(run(tilted, 0.6, { left: true }, left)), false, `${board.table}: tilt`);
  }
  assert.ok(LATE_CATCH_Y > 880 && LATE_CATCH_Y < DRAIN_Y);
});

test('R12 #3: the goal still completes after a late catch', () => {
  const g = enter(BOARDS[0]);
  const mb = g.miniBoard;
  const add = (p) => g.addScore(p);
  const noop = () => {};
  mb.def.onEvent(g, mb, { kind: 'target', id: 'WP1', bank: 'wsPaint' }, add, noop);
  mb.def.onEvent(g, mb, { kind: 'target', id: 'WP2', bank: 'wsPaint' }, add, noop);
  for (let h = 0; h < WORKSHOP_HANG_HITS; h++) mb.def.onEvent(g, mb, { kind: 'bumper', index: h % 2 }, add, noop);
  dropThrough(g);
  run(g, STEP, {});
  run(g, 0.5, { right: true }, caught('label.workshopCatch'));
  assert.equal(mb.state.paintDone && mb.state.hangDone, true, 'finished tasks are kept');
  mb.def.onEvent(g, mb, { kind: 'scoop', id: WORKSHOP_CANDLE_ID }, add, noop);
  const ev = run(g, 1.0, {}, left);
  assert.ok(ev.some((e) => e.kind === 'miniBoardExit' && e.reason === 'complete'));
});

// Per-glyph widths a little wider than DejaVu Sans Bold at 17px, the widest common fallback for the caption font
// (so 3% over in this estimate still fits in the browser)
const glyphW = (c) => {
  if (c === ' ') return 5.9;
  if ('.,:;!\'’'.includes(c)) return 6.5;
  if ('ijlI'.includes(c)) return 5.6;
  if ('mwMW—'.includes(c)) return 17;
  return c >= 'A' && c <= 'Z' ? 13.5 : 11.6;
};
const textW = (s) => [...String(s)].reduce((a, c) => a + glyphW(c), 0);

test('R12 #4: Okto\'s Dutch captions are drawn on at most two lines without being squeezed', () => {
  for (const key of ['knock', 'grottoLit', 'grottoEnter', 'grottoComplete', 'grottoTimer']) {
    const g = createGame('tide', 'classic', { seed: 1 });
    const chars = key === 'grottoComplete' ? ['okto', 'tamar', 'pim'] : null;
    g.tableState.cameo.active = { char: 'okto', chars, textKey: `cameo.tide.${key}`, duration: 4, age: 1 };
    const drawn = [];
    const ctx = new Proxy(
      { measureText: (s) => ({ width: textW(s) }), fillText: (s, x, y, maxW) => drawn.push({ s, maxW }) },
      { get: (o, p) => (p in o ? o[p] : () => {}), set: () => true },
    );
    drawApronCameo(ctx, g, 'nl', true, null, t);
    const lines = drawn.filter((d) => d.maxW);
    assert.ok(lines.length >= 1 && lines.length <= 2);
    assert.equal(lines.map((d) => d.s).join(' '), STRINGS.nl[`cameo.tide.${key}`]);
    for (const d of lines) assert.ok(textW(d.s) <= d.maxW * 1.03, `${key}: ${(textW(d.s) / d.maxW).toFixed(2)}x: ${d.s}`);
  }
});

test('R12 #5: catch labels exist in en + nl', () => {
  for (const { label } of BOARDS) for (const lang of ['en', 'nl']) assert.ok(STRINGS[lang][label], `${lang} ${label}`);
});
