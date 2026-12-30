// Whole-game Classic balance of Lantern Festival, in its own file so the three tables run in parallel.
import test from 'node:test';
import { checkClassicBalance } from './classic-balance.mjs';

test('Lantern Festival classic balance (80 whole games): outlane 40-55%, ball life >= 40 s, armed <= 30%', (tCtx) => {
  checkClassicBalance(tCtx, 'lantern', { outlane: [0.4, 0.55], life: [40, Infinity], armed: 0.3, ranks: 0 });
});
