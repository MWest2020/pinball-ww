// Round 11a: Tide current fish read as fish, the free part includes one classic, and a quiet
// "more tables coming" hint (no dates, no titles).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { createFishSprite, FISH_SPRITE_W, FISH_SPRITE_H } from '../../web/js/render.js';
import { FREE_TABLES, createUnlock } from '../../web/js/unlock.js';
import { STRINGS } from '../../web/js/i18n.js';

/** A fake 2D context that records the drawing calls. */
function recordingDoc() {
  const calls = [];
  const ctx = new Proxy(
    {},
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return (...args) => calls.push([prop, ...args]);
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    },
  );
  const doc = {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
  };
  return { doc, calls };
}

test('the Tide current fish sprite is a fish: body, forked tail, fins and an eye', () => {
  const { doc, calls } = recordingDoc();
  const c = createFishSprite('#c9f0e4', '#f2a69c', '#0c2a2e', doc);
  assert.equal(c.width, FISH_SPRITE_W);
  assert.equal(c.height, FISH_SPRITE_H);
  const fills = calls.filter((k) => k[0] === 'fill').length;
  // tail + dorsal + belly fin + body + eye + eye highlight
  assert.ok(fills >= 6, `expected at least 6 filled shapes, got ${fills}`);
  const eyes = calls.filter((k) => k[0] === 'arc' && k[3] <= 3.5);
  assert.ok(eyes.length >= 1, 'an eye is drawn');
  const tail = calls.filter((k) => k[0] === 'lineTo' && k[1] <= 4);
  assert.ok(tail.length >= 1, 'a tail fin reaches the back edge');
});

test('the Tide current no longer draws a dot with a straight trailing streak', () => {
  const src = fs.readFileSync(new URL('../../web/js/render.js', import.meta.url), 'utf8');
  assert.equal(/p\.streak/.test(src), false, 'no streak tails on the current particles');
  assert.match(src, /fishSprites\[p\.kind\]\[dirIdx\]/, 'the current particles are drawn as fish sprites');
});

test('the free part: the three originals plus Around the World in 80 Days; Alice and Moby-Dick paid', async () => {
  assert.deepEqual([...FREE_TABLES], ['lantern', 'tide', 'atlas', 'eighty']);
  const u = createUnlock({ active: true });
  await u.start();
  assert.equal(u.isLocked('eighty'), false);
  assert.equal(u.isLocked('alice'), true);
  assert.equal(u.isLocked('moby'), true);
});

test('the "more tables coming" hint: en and nl, no dates or numbers, no table titles', () => {
  const tableNames = [];
  for (const lang of ['en', 'nl']) {
    for (const [k, v] of Object.entries(STRINGS[lang])) if (/^table\.[a-z]+\.name$/.test(k)) tableNames.push(v);
  }
  for (const lang of ['en', 'nl']) {
    const title = STRINGS[lang]['menu.moreSoon.title'];
    const body = STRINGS[lang]['menu.moreSoon.body'];
    assert.ok(title && body, `${lang} strings exist`);
    for (const s of [title, body]) {
      assert.equal(/\d/.test(s), false, `${lang}: no dates or numbers in "${s}"`);
      for (const n of tableNames) assert.equal(s.includes(n), false, `${lang}: no table title in "${s}"`);
    }
  }
  assert.equal(STRINGS.nl['menu.moreSoon.title'], 'Binnenkort meer tafels');
  assert.equal(STRINGS.en['menu.moreSoon.title'], 'More tables coming');
  const main = fs.readFileSync(new URL('../../web/js/main.js', import.meta.url), 'utf8');
  assert.match(main, /table-card--soon/);
  assert.match(main, /role', 'note'/, 'the hint is a note, not a button');
});
