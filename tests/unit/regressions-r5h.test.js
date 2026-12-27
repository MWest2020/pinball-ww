import test from 'node:test';
import assert from 'node:assert/strict';

import { createGame, isTableMultiballBlocked } from '../../web/js/game.js';
import { FINALE_CLASSIC_DURATION } from '../../web/js/missions.js';

const TABLE_CASES = [
  {
    id: 'lantern',
    armOneShort(g) {
      g.tableState.lanternsLit = 2;
      g.tableState.multiball = false;
    },
    lockShot: { kind: 'scoop', id: 'lanternLock', x: 394, y: 448 },
    getLocks: (g) => g.tableState.lanternsLit,
    expectedLocks: 2,
    hasTableMultiball: (g) => !!g.tableState.multiball,
  },
  {
    id: 'tide',
    armOneShort() {},
    lockShot: { kind: 'scoop', id: 'tidePool', x: 156, y: 466 },
    getLocks: null,
    expectedLocks: null,
    hasTableMultiball: (g) => !!g.tableState.multiball,
  },
  {
    id: 'atlas',
    armOneShort() {},
    lockShot: { kind: 'scoop', id: 'telescope', x: 254, y: 530 },
    getLocks: null,
    expectedLocks: null,
    hasTableMultiball: (g) => !!g.tableState.multiball,
  },
  {
    id: 'alice',
    armOneShort(g) {
      g.tableState.locks = 2;
      g.tableState.lockLit = true;
      g.tableState.multiball = false;
      g.tableState.rabbitMultiball = false;
    },
    lockShot: { kind: 'scoop', id: 'rabbitHole', x: 158, y: 398 },
    getLocks: (g) => g.tableState.locks,
    expectedLocks: 2,
    hasTableMultiball: (g) => !!(g.tableState.rabbitMultiball || g.tableState.multiball),
  },
  {
    id: 'moby',
    armOneShort(g) {
      g.tableState.locks = 2;
      g.tableState.multiball = false;
      g.tableState.whaleMultiball = false;
    },
    lockShot: { kind: 'scoop', id: 'whaleboats', x: 120, y: 542 },
    getLocks: (g) => g.tableState.locks,
    expectedLocks: 2,
    hasTableMultiball: (g) => !!(g.tableState.whaleMultiball || g.tableState.multiball),
  },
  {
    id: 'eighty',
    armOneShort(g) {
      g.tableState.locks = 2;
      g.tableState.multiball = false;
      g.tableState.fullSteamMultiball = false;
    },
    lockShot: { kind: 'scoop', id: 'kiouniScoop', x: 382, y: 504 },
    getLocks: (g) => g.tableState.locks,
    expectedLocks: 2,
    hasTableMultiball: (g) => !!(g.tableState.fullSteamMultiball || g.tableState.multiball),
  },
];

test('R5h: shared rule blocks ball locks and table multiballs during finale and finale readyStart across all six tables', () => {
  for (const tc of TABLE_CASES) {
    for (const phase of ['finale', 'readyStart']) {
      const g = createGame(tc.id, 'classic', { seed: 580 });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      g.pendingLaunches = 0;

      // Helper must allow locks during normal play and non-finale readyStart
      assert.equal(isTableMultiballBlocked(g), false, `${tc.id}: active rank 1 must not block locks`);
      g.missions.rankIndex = 3;
      g.missions.phase = 'readyStart';
      assert.equal(isTableMultiballBlocked(g), false, `${tc.id}: non-finale readyStart must not block locks`);

      // Put the game in finale (or readyStart for the finale) with locks one short
      g.missions.rankIndex = 4;
      g.missions.completedRanks = 5;
      g.missions.phase = phase;
      g.missions.timer = phase === 'finale' ? FINALE_CLASSIC_DURATION : null;
      assert.equal(isTableMultiballBlocked(g), true, `${tc.id} (${phase}): shared helper must block locks/multiball`);
      assert.equal(g.isTableMultiballBlocked(), true, `${tc.id} (${phase}): game method must block locks/multiball`);

      tc.armOneShort(g);
      g.frameEvents = [];

      // Trigger the table's lock shot
      g.tableEntry.onEvent(
        g,
        { ...tc.lockShot, ballId: b.id },
        (pts) => g.addScore(pts),
        () => {},
      );

      assert.equal(
        g.pendingLaunches,
        0,
        `${tc.id} (${phase}): lock shot must queue no extra balls`,
      );
      assert.equal(
        tc.hasTableMultiball(g),
        false,
        `${tc.id} (${phase}): lock shot must set no table multiball flag`,
      );
      assert.equal(
        g.frameEvents.some((e) => e.kind === 'multiballStart'),
        false,
        `${tc.id} (${phase}): lock shot must not emit multiballStart`,
      );
      if (tc.getLocks) {
        assert.equal(
          tc.getLocks(g),
          tc.expectedLocks,
          `${tc.id} (${phase}): lock count must remain unchanged at ${tc.expectedLocks}`,
        );
      }
    }
  }
});
