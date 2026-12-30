// Whole-game Classic balance of Tide Garden, in its own file so the three tables run in parallel.
import test from 'node:test';
import { checkClassicBalance } from './classic-balance.mjs';

test('Tide Garden classic balance (80 whole games): outlane 42-53%, ball life 45-90 s, armed <= 25%, ranks >= 3', (tCtx) => {
  checkClassicBalance(tCtx, 'tide', { outlane: [0.42, 0.53], life: [45, 90], armed: 0.25, ranks: 3 });
});
