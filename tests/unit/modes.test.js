import test from 'node:test';
import assert from 'node:assert/strict';

import { STEP, DRAIN_Y, OUT_GUIDE_X, OUTLANE_SAVER_Y, mirrorX } from '../../web/js/physics.js';
import {
  createGame,
  stepFixed,
  triggerNudge,
  EXTRA_BALL_SCORE,
  RETURN_PAUSE,
  SAVER_RETURN_PAUSE,
} from '../../web/js/game.js';

function advanceSeconds(game, seconds, input = {}) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    game.frameEvents = [];
    stepFixed(game, input);
  }
}

function forceDrain(game) {
  // Launch if currently ready
  if (game.phase === 'ready') {
    advanceSeconds(game, 0.08, { pull: true });
    advanceSeconds(game, 0.02, { pull: false });
  }
  // Expire launch ball saver in Classic so drain counts
  game.ballSaverLeft = 0;
  const b = game.world.balls[0];
  b.layer = 0;
  b.scoopId = null;
  b.x = 254;
  b.y = DRAIN_Y + 6;
  b.vx = 0;
  b.vy = 400;
  stepFixed(game, {});
}

test('Calm mode: gentler gravity, outlane saver always on, never ends after many drains', () => {
  const calm = createGame('lantern', 'calm', { seed: 10 });
  const classic = createGame('lantern', 'classic', { seed: 10 });

  assert.ok(
    Math.abs(calm.world.gravity / classic.world.gravity - 0.85) < 0.01,
    'Calm mode gravity should be ~85% of Classic',
  );
  assert.equal(calm.world.outlaneSaver, true, 'Calm mode outlane saver should always be on');

  // Outlane saver bounces a ball in the left outlane back upward
  const b = calm.world.balls[0];
  calm.world.plungerBall = null;
  calm.phase = 'playing';
  b.x = OUT_GUIDE_X - 20;
  b.y = OUTLANE_SAVER_Y + 4;
  b.vx = 0;
  b.vy = 220;
  stepFixed(calm, {});
  assert.ok(b.vy < -500, 'Calm outlane saver should kick ball back up the outlane');

  // Score some points and drain 10 times in a row — Calm mode never ends and keeps score
  calm.addScore(1250);
  for (let d = 0; d < 10; d++) {
    forceDrain(calm);
    assert.equal(calm.phase, 'returning', `Drain ${d + 1} should trigger calm ball return`);
    advanceSeconds(calm, 1.1);
    assert.equal(calm.phase, 'ready', `Ball should return to plunger after drain ${d + 1}`);
  }
  assert.equal(calm.score, 1250, 'Score should persist across calm ball returns');
  assert.notEqual(calm.phase, 'gameover');
});

test('Classic mode: 8 s ball saver protects early drain, then ends after 3 balls', () => {
  const game = createGame('tide', 'classic', { seed: 20 });

  // Launch ball 1
  advanceSeconds(game, 0.1, { pull: true });
  advanceSeconds(game, 0.02, { pull: false });
  assert.equal(game.phase, 'playing');
  assert.ok(game.ballSaverLeft > 7.5, 'Classic launch should start ~8 s ball saver');

  // Early drain during ball saver should save the ball without advancing ballNumber
  const b = game.world.balls[0];
  b.x = 254;
  b.y = DRAIN_Y + 6;
  b.vy = 300;
  stepFixed(game, {});
  assert.equal(game.ballsSaved, 1, 'Early drain should be saved by 8 s ball saver');
  assert.equal(game.ballNumber, 1, 'Saved ball should stay on ball 1');
  assert.equal(game.returnDuration, SAVER_RETURN_PAUSE, 'Saved return must record SAVER_RETURN_PAUSE duration');
  advanceSeconds(game, 0.6);
  assert.equal(game.phase, 'playing');

  // Now drain 3 real balls -> game over on ball 3
  forceDrain(game);
  assert.equal(game.ballNumber, 2);
  assert.equal(game.returnDuration, RETURN_PAUSE, 'Normal drain must record RETURN_PAUSE duration');
  advanceSeconds(game, 1.1);

  forceDrain(game);
  assert.equal(game.ballNumber, 3);
  advanceSeconds(game, 1.1);

  forceDrain(game);
  assert.equal(game.phase, 'gameover', 'Classic mode should end after 3 lost balls');
});

test('Classic mode: extra ball earnable once per game gives a 4th ball and then ends', () => {
  const game = createGame('atlas', 'classic', { seed: 30 });
  assert.equal(game.totalBalls, 3);

  // Earn extra ball by reaching score threshold
  game.addScore(EXTRA_BALL_SCORE);
  assert.equal(game.extraBallEarned, true);
  assert.equal(game.totalBalls, 4);

  // Trying to earn another extra ball must be ignored (max 1 per game)
  game.grantExtraBall();
  assert.equal(game.totalBalls, 4);

  for (let i = 1; i <= 3; i++) {
    forceDrain(game);
    assert.notEqual(game.phase, 'gameover', `Should still have balls after drain ${i}`);
    advanceSeconds(game, 1.1);
  }
  assert.equal(game.ballNumber, 4);

  forceDrain(game);
  assert.equal(game.phase, 'gameover', 'Should end after 4th ball drains');
});

test('Classic mode: repeated nudges warn and trigger Tilt, locking flippers until drain', () => {
  const game = createGame('lantern', 'classic', { seed: 40 });
  advanceSeconds(game, 0.1, { pull: true });
  advanceSeconds(game, 0.02, { pull: false });

  // 3 rapid nudges spaced past nudgeCool (0.25s) trigger tilt
  assert.equal(triggerNudge(game, 1), true);
  advanceSeconds(game, 0.3);
  assert.equal(triggerNudge(game, -1), true);
  assert.ok(game.tiltWarnings >= 1, 'Second rapid nudge should warn');
  advanceSeconds(game, 0.3);
  assert.equal(triggerNudge(game, 1), true);
  assert.equal(game.tilted, true, 'Third rapid nudge should trigger tilt');

  // Flippers stay lowered while tilted
  advanceSeconds(game, 0.1, { left: true, right: true });
  assert.equal(game.world.flippers.left.up, false);
  assert.equal(game.world.flippers.right.up, false);
});

test('Calm outlane kickback clears divider cleanly with <= 1 consecutive save in 3 s', () => {
  for (const tableId of ['lantern', 'tide', 'atlas']) {
    for (const side of ['left', 'right']) {
      const g = createGame(tableId, 'calm', { seed: 5 });
      const b = g.world.balls[0];
      g.world.plungerBall = null;
      g.phase = 'playing';
      b.gate = true;
      b.x = side === 'left' ? 43 : mirrorX(43);
      b.y = 700;
      b.vx = 0;
      b.vy = 300;

      const outpost = g.world.geo.circles.find((c) => c.kind === 'outpost' && (side === 'left' ? c.x < 100 : c.x > 400));
      const dividerY = outpost ? outpost.y : 660;
      const saveTimes = [];
      let clearedDivider = false;
      const steps = Math.round(3.5 / STEP);
      for (let i = 0; i < steps; i++) {
        g.frameEvents = [];
        const ev = stepFixed(g, {});
        for (const e of ev) {
          if (e.kind === 'outlaneSave') saveTimes.push(i * STEP);
        }
        if (saveTimes.length > 0 && (b.y < dividerY - 13 || (b.x > 80 && b.x < mirrorX(80)))) {
          clearedDivider = true;
        }
      }

      assert.equal(clearedDivider, true, `${tableId} ${side}: saved ball must clear the outlane divider`);
      // No two saves within 3 s of each other (<= 1 save in any 3 s window)
      for (let i = 0; i < saveTimes.length; i++) {
        let inWindow = 0;
        for (let j = i; j < saveTimes.length; j++) {
          if (saveTimes[j] - saveTimes[i] <= 3.0) inWindow++;
        }
        assert.ok(
          inWindow <= 1,
          `${tableId} ${side}: expected <= 1 consecutive outlane save in 3 s, got ${inWindow} (${saveTimes.map((t) => t.toFixed(2)).join(', ')})`,
        );
      }
    }
  }
});
