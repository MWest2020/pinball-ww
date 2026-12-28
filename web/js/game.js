// Pure game state, modes (Calm & Classic), scoring, skill shot, multiball launcher,
// nudge/tilt, and table rule dispatch (no DOM).

import {
  STEP,
  BASE_GRAVITY,
  PULL_FULL,
  TAP_POWER,
  PLUNGER_TOP,
  LANE_CX,
  XC,
  DRAIN_Y,
  R,
  FLIP_REST,
  createRng,
  createBall,
  placeBallOnPlunger,
  launchSpeed,
  stepPhysics,
} from './physics.js';
import { getTable } from './tables/index.js';
import { resetAliceSizes, enqueueAliceCameo } from './tables/alice.js';
import { enqueueMobyCameo } from './tables/moby.js';
import { clearCameo, stepCameo } from './tables/common.js';
import {
  createMissionState,
  handleMissionEvent,
  stepMissionTimers,
  endFinale,
  getMissionDef,
} from './missions.js';

export const MODES = Object.freeze(['calm', 'classic']);
export const CLASSIC_BALLS = 3;
export const CLASSIC_BALL_SAVER = 8.0; // seconds after launch
export const EXTRA_BALL_SCORE = 12000; // classic mode extra ball threshold (max 1 per game)
export const RETURN_PAUSE = 0.95; // soft pause in calm mode / between balls
export const SAVER_RETURN_PAUSE = 0.45;
export const SKILL_CYCLE_PERIOD = 1.15; // seconds per lit top rollover lane shift

/** Create a brand-new game session for `tableId` ('lantern'|'tide'|'atlas') and `mode` ('calm'|'classic'). */
export function createGame(tableId = 'lantern', mode = 'calm', options = {}) {
  const cleanMode = mode === 'classic' ? 'classic' : 'calm';
  const entry = getTable(tableId);
  const def = entry.def;
  const geo = entry.buildGeo();
  const seed = options.seed ?? 1337;
  const rand = options.rand || createRng(seed);

  const gravityScale = cleanMode === 'calm' ? 0.85 : 1.0;
  const gravity = BASE_GRAVITY * def.gravityMult * gravityScale;

  const flipRest = geo.flippers ? geo.flippers.rest : FLIP_REST;
  const firstBall = createBall(LANE_CX, PLUNGER_TOP - R, 0, 0);
  const world = {
    geo,
    gravity,
    bumperKick: def.bumperKick,
    slingKick: def.slingKick,
    outlaneSaver: cleanMode === 'calm',
    outlaneSaveLeft: false,
    outlaneSaveRight: false,
    outlaneSaveY: null,
    currentField: null,
    balls: [firstBall],
    plungerBall: firstBall,
    flippers: {
      left: { a: flipRest, w: 0, up: false },
      right: { a: flipRest, w: 0, up: false },
    },
    extraFlippers: (geo.extraFlippers || []).map((ef) => ({
      id: ef.id,
      side: ef.side,
      a: ef.rest,
      w: 0,
      up: false,
    })),
    dropTargets: Object.create(null),
    hiddenTargets: Object.create(null),
    hiddenCircles: Object.create(null),
    kinematicCapsules: null,
    scoopBusy: Object.create(null),
    cool: Object.create(null),
    time: 0,
    maxSubsteps: 0,
    resets: 0,
  };

  for (const dt of geo.dropTargets) {
    world.dropTargets[dt.id] = false;
  }

  const game = {
    tableId: def.id,
    tableEntry: entry,
    tableDef: def,
    mode: cleanMode,
    world,
    tableState: entry.createState(),
    missions: createMissionState(def.id, cleanMode),
    rand,

    // Mode & ball progression
    phase: 'ready', // 'ready' | 'playing' | 'returning' | 'gameover'
    score: 0,
    ballNumber: 1,
    totalBalls: cleanMode === 'classic' ? CLASSIC_BALLS : Infinity,
    extraBallEarned: false,
    drains: 0,
    ballsSaved: 0,
    ballSaverLeft: 0,
    returnTimer: 0,
    returnDuration: RETURN_PAUSE,
    returnWasSave: false,

    // Plunger
    pull: 0,
    pulling: false,
    pullTime: 0,
    pullExplicit: false,

    // Skill shot & top rollover lanes
    topLanes: [false, false, false],
    skillLane: 1,
    skillTimer: 0,
    skillActive: true,

    // Multiball auto-launcher queue
    pendingLaunches: 0,
    launchQueueTimer: 0,

    // Classic nudge & tilt
    tiltHeat: 0,
    tiltWarnings: 0,
    tilted: false,
    nudgeCool: 0,

    // Visual/audio events collected during step
    frameEvents: [],
    prevInput: { left: false, right: false, pull: false },
    accumulator: 0,

    // Generic temporary mini-board ("second board") state
    miniBoard: null,
    deferredMiniBoard: null,
    reducedMotion: !!options.reducedMotion,

    // Helpers exposed to table rule handlers
    addScore(pts) {
      if (this.tilted || pts <= 0) return;
      this.score += Math.round(pts);
      if (
        this.mode === 'classic' &&
        !this.extraBallEarned &&
        this.score >= EXTRA_BALL_SCORE
      ) {
        this.grantExtraBall();
      }
    },
    grantExtraBall() {
      if (this.mode !== 'classic' || this.extraBallEarned) return;
      this.extraBallEarned = true;
      this.totalBalls += 1;
      this.frameEvents.push({
        kind: 'label',
        key: 'label.extraBall',
        points: 0,
        x: 254,
        y: 360,
        important: true,
      });
      this.frameEvents.push({ kind: 'extraBall' });
    },
    awardExtraBallEligible() {
      if (this.mode === 'classic' && !this.extraBallEarned) {
        this.grantExtraBall();
      }
    },
    queueMultiball(count) {
      if (this.miniBoard) return;
      this.pendingLaunches += Math.max(0, count);
      if (this.launchQueueTimer <= 0) this.launchQueueTimer = 0.25;
    },
    isTableMultiballBlocked() {
      return isTableMultiballBlocked(this);
    },
    getMiniBoardDef(id) {
      const mbs = this.tableDef && this.tableDef.miniBoards;
      return mbs && id ? mbs[id] || null : null;
    },
    enterMiniBoard(id, opts = {}) {
      return beginMiniBoardEntry(this, id, opts);
    },
    exitMiniBoard(reason = 'timer') {
      return beginMiniBoardExit(this, reason);
    },
    notifyMissionEvent(ev) {
      if (this.tilted || (ev && ev.rejected) || (this.miniBoard && this.miniBoard.phase !== 'entering')) return;
      applyMissionTransition(this, handleMissionEvent(this.missions, ev));
    },
  };

  placeBallOnPlunger(firstBall, 0);
  if (typeof entry.init === 'function') {
    entry.init(game);
  }
  return game;
}

/** Apply side effects (scoring, labels, finale celebration boosts) for a mission transition. */
function applyMissionTransition(game, res) {
  if (!res) return;
  if (res.type === 'missionComplete') {
    game.addScore(res.reward);
    game.frameEvents.push({
      kind: 'label',
      key: res.nextIsFinale ? 'label.finaleReady' : 'label.missionComplete',
      points: res.reward,
      x: 254,
      y: 350,
      important: true,
    });
    game.frameEvents.push({ kind: 'chime', step: 5 });
    game.frameEvents.push({ kind: 'missionComplete', rank: res.rank, nextIsFinale: res.nextIsFinale });
  } else if (res.type === 'missionStart') {
    if (game.tableId === 'moby' && game.tableState) {
      if (res.rank === 4) {
        game.tableState.corposantsLit[0] = false;
        game.tableState.corposantsLit[1] = false;
        game.tableState.corposantsLit[2] = false;
        game.tableState.corposantResetTimer = 0;
      }
      const mobyRankCameos = {
        2: { char: 'ishmael', textKey: 'cameo.moby.rank2' },
        3: { char: 'ishmael', textKey: 'cameo.moby.rank3' },
        4: { char: 'ishmael', textKey: 'cameo.moby.rank4' },
        5: { char: 'ishmael', textKey: 'cameo.moby.rank5' },
      };
      if (mobyRankCameos[res.rank]) enqueueMobyCameo(game.tableState, mobyRankCameos[res.rank]);
    }
    if (game.tableId === 'eighty' && res.rank === 5 && game.tableState && game.tableState.finaleShortcutLit) {
      game.tableState.finaleShortcutLit = false;
      game.missions.progress = Math.min(game.missions.target - 1, game.missions.progress + 1);
      game.frameEvents.push({
        kind: 'label',
        key: 'label.wagerShortcut',
        points: 0,
        x: 254,
        y: 380,
        important: true,
      });
    }
    if (game.tableId === 'alice' && game.tableState) {
      const rankCameos = {
        2: { char: 'caterpillar', textKey: 'cameo.alice.caterpillar' },
        3: { char: 'alice', textKey: 'cameo.alice.caucus' },
        4: { char: 'alice', textKey: 'cameo.alice.teaparty' },
        5: { char: 'queen', textKey: 'cameo.alice.croquet' },
      };
      if (rankCameos[res.rank]) enqueueAliceCameo(game.tableState, rankCameos[res.rank]);
    }
    game.frameEvents.push({
      kind: 'label',
      key: res.titleKey,
      points: 0,
      x: 254,
      y: 340,
      important: true,
    });
    game.frameEvents.push({ kind: 'chime', step: 3 });
    game.frameEvents.push({ kind: 'missionStart', rank: res.rank });
  } else if (res.type === 'finaleStart') {
    game.frameEvents.push({
      kind: 'label',
      key: res.titleKey,
      points: 0,
      x: 254,
      y: 330,
      important: true,
    });
    game.frameEvents.push({ kind: 'finaleStart', cycle: res.cycle });
    // Short finale ball saver (~10 s) on all three tables
    game.ballSaverLeft = Math.max(game.ballSaverLeft, 10.0);
    // Calm, joyful celebration boost tailored to each table's signature!
    const ts = game.tableState;
    if (game.tableId === 'lantern') {
      ts.multiball = true;
      ts.multiballSaverLeft = Math.max(ts.multiballSaverLeft, 10.0);
      const needed = Math.max(0, 2 - (game.world.balls.length + game.pendingLaunches));
      if (needed > 0) game.queueMultiball(needed);
    } else if (game.tableId === 'tide') {
      ts.highTide = true;
      ts.tideLevel = 3;
      ts.outlaneCurrentLit = true;
      ts.outlaneCurrentTimer = Math.max(ts.outlaneCurrentTimer, 8.0);
    } else if (game.tableId === 'atlas') {
      ts.cometGateLit = true;
      ts.cometGateTimer = Math.max(ts.cometGateTimer || 0, 8.0);
      ts.telescopeJackpotTimer = Math.max(ts.telescopeJackpotTimer, 15.0);
    } else if (game.tableId === 'alice') {
      // "The Trial" finale: 2-ball with ~10 s saver (keeps rabbitMultiball off so banked locks & mushroom scoring stay separate), safe size reset
      ts.multiball = true;
      ts.multiballSaverLeft = Math.max(ts.multiballSaverLeft, 10.0);
      resetAliceSizes(game, true);
      enqueueAliceCameo(ts, { char: 'queen', textKey: 'cameo.alice.trial' });
      const needed = Math.max(0, 2 - (game.world.balls.length + game.pendingLaunches));
      if (needed > 0) game.queueMultiball(needed);
    } else if (game.tableId === 'moby') {
      // "The Chase - Third Day" finale: 2-ball with ~10 s saver & rising centre post (keeps whaleMultiball off so banked boat locks stay intact)
      ts.multiball = true;
      ts.multiballSaverLeft = Math.max(ts.multiballSaverLeft, 10.0);
      ts.whaleWantSurface = !ts.whaleSurfaced;
      enqueueMobyCameo(ts, { char: 'ahab', textKey: 'cameo.moby.finaleStart' });
      const needed = Math.max(0, 2 - (game.world.balls.length + game.pendingLaunches));
      if (needed > 0) game.queueMultiball(needed);
    } else if (game.tableId === 'eighty') {
      // "A Day to Spare" finale: end any running Full Steam Multiball cleanly first so jackpots never stack,
      // then run 2-ball Finale with ~10 s saver and stamp-by-stamp finaleStampsLit progression.
      if (ts.fullSteamMultiball) {
        ts.fullSteamMultiball = false;
        ts.locks = 0;
        ts.multiballJackpot = 1150;
      }
      ts.multiball = true;
      ts.multiballSaverLeft = Math.max(ts.multiballSaverLeft, 10.0);
      ts.finaleStampsLit = 1;
      const needed = Math.max(0, 2 - (game.world.balls.length + game.pendingLaunches));
      if (needed > 0) game.queueMultiball(needed);
    }
  } else if (res.type === 'finaleJackpot') {
    game.addScore(res.jackpot);
    if (game.tableId === 'eighty' && game.tableState) {
      game.tableState.finaleStampsLit = Math.min(9, (game.tableState.finaleStampsLit || 1) + 1);
    }
    if (
      game.tableId === 'moby' &&
      game.missions &&
      game.missions.phase === 'finale' &&
      game.missions.finaleStep === 0 &&
      game.tableState &&
      !game.tableState.whaleSurfaced
    ) {
      game.tableState.whaleWantSurface = true;
    }
    game.frameEvents.push({
      kind: 'label',
      key: 'label.grandJackpot',
      points: res.jackpot,
      x: 254,
      y: 310,
      important: true,
    });
    game.frameEvents.push({
      kind: 'finaleJackpot',
      jackpot: res.jackpot,
      jackpotCount: res.jackpotCount,
      nextCycle: res.nextCycle,
    });
    game.awardExtraBallEligible();
    if (res.ended) {
      applyMissionTransition(game, res.ended);
    }
  } else if (res.type === 'finaleEnd') {
    if (game.tableId === 'eighty' && game.tableState) {
      game.tableState.finaleStampsLit = 0;
    }
    if (game.tableId === 'alice' && game.tableState && game.phase !== 'gameover') {
      enqueueAliceCameo(game.tableState, { char: 'alice', textKey: 'cameo.alice.riverbank' });
    }
    if (game.tableId === 'moby' && game.tableState && game.phase !== 'gameover') {
      enqueueMobyCameo(game.tableState, { char: 'ishmael', textKey: 'cameo.moby.calmSea' });
    }
    const finDef = getMissionDef(game.tableId).finale;
    const titleKey = finDef.titleKey;
    game.frameEvents.push({
      kind: 'finaleEnd',
      jackpots: res.jackpots ?? 0,
      totalScore: res.totalScore ?? 0,
      nextCycle: res.nextCycle,
    });
    game.frameEvents.push({
      kind: 'finaleSummary',
      titleKey,
      summaryKey: finDef.summaryKey || null,
      summaryKeyOne: finDef.summaryKeyOne || null,
      jackpots: res.jackpots ?? 0,
      totalScore: res.totalScore ?? 0,
      nextCycle: res.nextCycle,
    });
  } else if (res.type === 'missionReset') {
    game.frameEvents.push({ kind: res.type });
  }
}

/** Return the finaleSummary event to display as a toast, or null (suppressed on gameover). */
export function findFinaleSummaryForToast(phase, events) {
  if (phase === 'gameover' || !events) return null;
  for (let i = 0; i < events.length; i++) {
    if (events[i] && events[i].kind === 'finaleSummary') return events[i];
  }
  return null;
}

/** Whether table ball locks and table multiballs are blocked (during mini-board, Finale, or readyStart for Finale). */
export function isTableMultiballBlocked(game) {
  if (game && game.miniBoard) return true;
  const ms = game && game.missions;
  if (!ms) return false;
  if (ms.phase === 'finale') return true;
  if (ms.phase === 'readyStart') {
    const def = getMissionDef(ms.tableId);
    const lastRankIdx = def && def.ranks ? def.ranks.length - 1 : 4;
    return ms.rankIndex >= lastRankIdx;
  }
  return false;
}

/** Whether multiball (or a multi-ball Finale) is currently running on the main board. */
function isMultiballRunning(game) {
  if (!game) return false;
  if (game.world.balls.length > 1 || game.pendingLaunches > 0) return true;
  if (game.tableState && game.tableState.multiball) return true;
  if (game.missions && game.missions.phase === 'finale') return true;
  return false;
}

/** Resolve and cache a mini-board's compiled physics geometry (built with exact main lower flippers). */
function getMiniBoardGeo(game, miniDef) {
  if (typeof miniDef.buildGeo === 'function') {
    return miniDef.buildGeo(game.world.geo.flippers);
  }
  return miniDef.geo;
}

/** Begin entering a declared mini-board (captures ball in saucer-like hold, or defers during multiball). */
function beginMiniBoardEntry(game, id, opts = {}) {
  const miniDef = game.getMiniBoardDef(id);
  if (!miniDef || game.miniBoard || game.phase !== 'playing' || game.tilted) return null;

  // Defer mini-board trigger if multiball or Finale is currently active
  if (isMultiballRunning(game)) {
    game.deferredMiniBoard = { id, opts: { ...opts } };
    return 'deferred';
  }

  const ball =
    (opts.ballId && game.world.balls.find((b) => b.id === opts.ballId)) ||
    game.world.balls[0];
  if (!ball) return null;

  const holdPos = opts.holdPos || { x: ball.x, y: ball.y };
  const holdDuration = miniDef.holdDuration ?? 0.65;
  const exitKick = opts.exitKick || miniDef.exitKick || { x: 96, y: 658, vx: 0, vy: 320 };

  // Capture ball cleanly in saucer-like hold on the main board (no loss, no duplicate, no drain)
  if (ball.scoopId && game.world.scoopBusy) {
    delete game.world.scoopBusy[ball.scoopId];
  }
  ball.layer = 0;
  ball.rampId = null;
  ball.rampProg = 0;
  ball.rampScored = false;
  ball.x = holdPos.x;
  ball.y = holdPos.y;
  ball.vx = 0;
  ball.vy = 0;
  ball.scoopId = '__miniBoardHold';
  ball.scoopTimer = holdDuration;

  game.miniBoard = {
    id,
    def: miniDef,
    phase: 'entering', // 'entering' | 'active' | 'exiting'
    holdTimer: holdDuration,
    holdDuration,
    timeLeft: miniDef.durationS ?? 30,
    duration: miniDef.durationS ?? 30,
    exitReason: null,
    holdPos: { x: holdPos.x, y: holdPos.y },
    exitKick: { x: exitKick.x, y: exitKick.y, vx: exitKick.vx, vy: exitKick.vy },
    mainBallId: ball.id,
    savedWorld: null,
    savedBallSaverLeft: game.ballSaverLeft,
    savedTopLanes: [...game.topLanes],
    savedSkillActive: game.skillActive,
    savedSkillLane: game.skillLane,
    savedSkillTimer: game.skillTimer,
    state: null,
  };
  return 'entering';
}

/** Activate the mini-board playfield after the entry hold finishes (freezes main world & swaps in miniWorld). */
function activateMiniBoard(game, mb, addScore, emitLabel) {
  const miniDef = mb.def;
  const savedWorld = game.world;
  const miniGeo = getMiniBoardGeo(game, miniDef);
  const flipRest = miniGeo.flippers ? miniGeo.flippers.rest : FLIP_REST;

  const feed = miniDef.feed || { x: 112, y: 186, vx: 175, vy: 95 };
  const miniBall = createBall(feed.x, feed.y, feed.vx, feed.vy, R);
  miniBall.gate = true;
  miniBall.ridingLaunch = false;

  const miniWorld = {
    geo: miniGeo,
    gravity: savedWorld.gravity,
    bumperKick: miniDef.bumperKick ?? game.tableDef.bumperKick,
    slingKick: miniDef.slingKick ?? game.tableDef.slingKick,
    outlaneSaver: false,
    outlaneSaveLeft: false,
    outlaneSaveRight: false,
    outlaneSaveY: null,
    currentField: null,
    balls: [miniBall],
    plungerBall: null,
    flippers: {
      left: {
        a: savedWorld.flippers.left ? savedWorld.flippers.left.a : flipRest,
        w: 0,
        up: !!(savedWorld.flippers.left && savedWorld.flippers.left.up),
      },
      right: {
        a: savedWorld.flippers.right ? savedWorld.flippers.right.a : flipRest,
        w: 0,
        up: !!(savedWorld.flippers.right && savedWorld.flippers.right.up),
      },
    },
    extraFlippers: [],
    dropTargets: Object.create(null),
    hiddenTargets: Object.create(null),
    hiddenCircles: Object.create(null),
    kinematicCapsules: null,
    scoopBusy: Object.create(null),
    cool: Object.create(null),
    time: 0,
    maxSubsteps: 0,
    resets: 0,
  };
  for (const dt of miniGeo.dropTargets) {
    miniWorld.dropTargets[dt.id] = false;
  }

  mb.savedWorld = savedWorld;
  mb.savedBallSaverLeft = game.ballSaverLeft;
  mb.savedTopLanes = [...game.topLanes];
  mb.savedSkillActive = game.skillActive;
  mb.savedSkillLane = game.skillLane;
  mb.savedSkillTimer = game.skillTimer;
  mb.phase = 'active';
  mb.timeLeft = miniDef.durationS ?? 30;
  mb.duration = miniDef.durationS ?? 30;
  mb.state = typeof miniDef.createState === 'function' ? miniDef.createState(game) : {};

  game.world = miniWorld;
  if (typeof miniDef.init === 'function') {
    miniDef.init(game, mb);
  }
  game.frameEvents.push({ kind: 'miniBoardEnter', id: mb.id });
  if (typeof miniDef.onEnter === 'function') {
    miniDef.onEnter(game, mb, addScore, emitLabel);
  }
}

/** Begin exiting an active mini-board (short hold before restoring main board & deterministic kickout). */
function beginMiniBoardExit(game, reason = 'timer') {
  const mb = game.miniBoard;
  if (!mb || mb.phase !== 'active') return false;
  const cleanReason = reason === 'complete' || reason === 'drain' ? reason : 'timer';
  const exitHold = mb.def.exitHoldDuration ?? 0.60;

  mb.phase = 'exiting';
  mb.exitReason = cleanReason;
  mb.holdTimer = exitHold;
  mb.holdDuration = exitHold;

  // Hold the single ball cleanly during exit transition so ball count is always 1 (never 0 or 2)
  const b = game.world.balls[0];
  if (b) {
    if (b.scoopId && game.world.scoopBusy) {
      delete game.world.scoopBusy[b.scoopId];
    }
    b.layer = 0;
    b.rampId = null;
    b.rampProg = 0;
    b.rampScored = false;
    if (cleanReason === 'drain') {
      b.x = XC;
      b.y = Math.min(b.y, DRAIN_Y - 12);
    }
    b.vx = 0;
    b.vy = 0;
    b.scoopId = '__miniBoardExitHold';
    b.scoopTimer = exitHold;
    game.world.balls = [b];
  }
  return true;
}

/** Finish exiting the mini-board: restore frozen main world & state, kick out ball deterministically with ~1 s ball-save. */
function finishMiniBoardExit(game, mb, addScore, emitLabel) {
  const miniWorld = game.world;
  const savedWorld = mb.savedWorld;
  const miniDef = mb.def;
  const reason = mb.exitReason || 'timer';

  // Propagate physics stats (maxSubsteps & resets) so diagnostic/safety invariants cover mini-board play too
  savedWorld.maxSubsteps = Math.max(savedWorld.maxSubsteps || 0, miniWorld.maxSubsteps || 0);
  savedWorld.resets = (savedWorld.resets || 0) + (miniWorld.resets || 0);

  // Restore main board world & frozen indicators exactly
  game.world = savedWorld;
  game.topLanes = [...mb.savedTopLanes];
  game.skillActive = mb.savedSkillActive;
  game.skillLane = mb.savedSkillLane;
  game.skillTimer = mb.savedSkillTimer;

  // Deterministic return kickout & post-return ball saver (~2.5 s so returned ball cannot drain unprotected)
  const returnSave = miniDef.returnBallSaveS ?? 2.5;
  game.ballSaverLeft = Math.max(mb.savedBallSaverLeft || 0, returnSave);

  const mainBall =
    savedWorld.balls.find((b) => b.id === mb.mainBallId) ||
    savedWorld.balls[0] ||
    createBall(mb.exitKick.x, mb.exitKick.y, mb.exitKick.vx, mb.exitKick.vy, R);
  if (mainBall.scoopId && savedWorld.scoopBusy) {
    delete savedWorld.scoopBusy[mainBall.scoopId];
  }
  mainBall.x = mb.exitKick.x;
  mainBall.y = mb.exitKick.y;
  mainBall.vx = mb.exitKick.vx;
  mainBall.vy = mb.exitKick.vy;
  mainBall.layer = 0;
  mainBall.rampId = null;
  mainBall.rampProg = 0;
  mainBall.rampScored = false;
  mainBall.scoopId = null;
  mainBall.scoopTimer = 0;
  mainBall.scoopCool = savedWorld.time + 1.4;
  mainBall.gate = true;
  mainBall.ridingLaunch = false;
  mainBall.still = 0;
  mainBall.orbit = null;
  savedWorld.balls = [mainBall];
  savedWorld.plungerBall = null;
  // Carry mini-board flipper held/angle state onto saved world so held flippers never emit a spurious flip/lane-shift
  savedWorld.flippers.left.up = !!miniWorld.flippers.left.up;
  savedWorld.flippers.left.a = miniWorld.flippers.left.a;
  savedWorld.flippers.left.w = 0;
  savedWorld.flippers.right.up = !!miniWorld.flippers.right.up;
  savedWorld.flippers.right.a = miniWorld.flippers.right.a;
  savedWorld.flippers.right.w = 0;

  game.miniBoard = null;
  game.frameEvents.push({ kind: 'miniBoardExit', id: mb.id, reason });
  if (typeof miniDef.onExit === 'function') {
    miniDef.onExit(game, mb, reason, addScore, emitLabel);
  }
}

/** Pure HUD formatter for an active mini-board banner (title, goal, countdown seconds). */
export function formatMiniBoardHud(game, lang, translateFn) {
  const mb = game && game.miniBoard;
  if (!mb || (mb.phase !== 'active' && mb.phase !== 'exiting')) return null;
  const def = mb.def;
  const titleText = translateFn(lang, def.titleKey);
  const goalText =
    typeof def.formatGoal === 'function'
      ? def.formatGoal(mb, lang, translateFn)
      : translateFn(lang, def.goalKey);
  const timerSec = Math.max(1, Math.ceil(mb.timeLeft || 0));
  const badgeText = mb.phase === 'exiting' ? '' : `${timerSec} s`;
  return { titleText, goalText, timerSec, badgeText };
}

/** Whether the ball saver (launch saver or multiball saver) is currently active. */
export function isBallSaverActive(game) {
  if (game.ballSaverLeft > 0) return true;
  if (game.tableState && game.tableState.multiballSaverLeft > 0) return true;
  return false;
}

/** Apply a gentle physical nudge (Classic mode only; triggers tilt warnings if abused). */
export function triggerNudge(game, dirX = 0) {
  if (game.phase !== 'playing' || game.tilted) return false;
  if (game.mode === 'calm') return false; // Calm mode has no tilt/nudge needed
  if (game.nudgeCool > 0) return false;

  game.nudgeCool = 0.25;
  game.tiltHeat += 1.0;

  if (game.tiltHeat >= 2.65) {
    game.tilted = true;
    game.tiltWarnings = 3;
    game.frameEvents.push({ kind: 'tilt' });
    game.frameEvents.push({
      kind: 'label',
      key: 'label.tilt',
      points: 0,
      x: 254,
      y: 440,
      important: true,
    });
    return true;
  }

  const dx = dirX === 0 ? (game.rand() < 0.5 ? -1 : 1) : Math.sign(dirX);
  for (let i = 0; i < game.world.balls.length; i++) {
    const b = game.world.balls[i];
    if (b.scoopId || b === game.world.plungerBall) continue;
    b.vx += dx * 95;
    b.vy -= 75;
  }

  game.frameEvents.push({ kind: 'nudge', dx });
  if (game.tiltHeat >= 1.55) {
    game.tiltWarnings++;
    game.frameEvents.push({ kind: 'tiltWarning' });
    game.frameEvents.push({
      kind: 'label',
      key: 'label.tiltWarning',
      points: 0,
      x: 254,
      y: 440,
    });
  }
  return true;
}

/** Serve a fresh ball onto the plunger. */
function serveNextBall(game) {
  const b = createBall(LANE_CX, PLUNGER_TOP - R, 0, 0);
  placeBallOnPlunger(b, 0);
  game.world.balls = [b];
  game.world.plungerBall = b;
  game.world.scoopBusy = Object.create(null);
  game.phase = 'ready';
  game.pull = 0;
  game.pulling = false;
  game.pullTime = 0;
  game.pullExplicit = false;
  game.skillActive = true;
  game.tilted = false;
  game.tiltHeat = 0;
  game.tiltWarnings = 0;
  game.deferredMiniBoard = null;
  // Reset earned Classic outlane saves & Alice ball-size state when serving a fresh ball
  if (game.tableState && 'sizeMode' in game.tableState) {
    game.tableState.sizeMode = 'normal';
    game.tableState.sizeTimer = 0;
  }
  if (game.mode === 'classic' && game.tableState) {
    if ('kickbackLit' in game.tableState) {
      game.tableState.kickbackLit = false;
      game.tableState.kickbackTimer = 0;
    }
    if ('outlaneCurrentLit' in game.tableState) {
      game.tableState.outlaneCurrentLit = false;
      game.tableState.outlaneCurrentTimer = 0;
    }
    if ('cometGateLit' in game.tableState) {
      game.tableState.cometGateLit = false;
      game.tableState.cometGateTimer = 0;
    }
    if ('cardSaveLit' in game.tableState) {
      game.tableState.cardSaveLit = false;
      game.tableState.cardSaveTimer = 0;
    }
    if ('gamSaveLit' in game.tableState) {
      game.tableState.gamSaveLit = false;
      game.tableState.gamSaveTimer = 0;
    }
    if ('detourSaveLit' in game.tableState) {
      game.tableState.detourSaveLit = false;
      game.tableState.detourSaveTimer = 0;
    }
    game.world.outlaneSaveLeft = false;
    game.world.outlaneSaveRight = false;
  }
  game.frameEvents.push({ kind: 'ballReady', ballNumber: game.ballNumber });
}

/** Launch an extra ball automatically up the shooter lane (for multiball / saved launch). */
function autoLaunchBall(game, power = 0.72) {
  const b = createBall(LANE_CX, PLUNGER_TOP - R, 0, 0);
  placeBallOnPlunger(b, 0);
  b.vy = -launchSpeed(power, game.world.gravity);
  b.ridingLaunch = true;
  game.world.balls.push(b);
  game.frameEvents.push({ kind: 'launch', power, auto: true });
}

/** Handle a single ball draining below the flippers. */
function handleBallDrain(game, ballId) {
  const idx = game.world.balls.findIndex((b) => b.id === ballId);
  if (idx >= 0) {
    game.world.balls.splice(idx, 1);
  }

  // If multiball saver is active while multiball is running, auto-relaunch the drained ball!
  if (
    game.tableState &&
    game.tableState.multiball &&
    game.tableState.multiballSaverLeft > 0 &&
    !game.tilted
  ) {
    game.ballsSaved++;
    game.queueMultiball(1);
    game.frameEvents.push({ kind: 'ballSaved' });
    game.frameEvents.push({ kind: 'label', key: 'label.ballSaved', points: 0, x: 254, y: 760 });
    return;
  }

  // If other balls are still in play (or queued to launch), keep playing!
  if (game.world.balls.length > 0 || game.pendingLaunches > 0) {
    game.frameEvents.push({ kind: 'extraBallDrain' });
    return;
  }

  // Last ball drained! Clear any deferred mini-board & reset Alice size state immediately on drain.
  game.deferredMiniBoard = null;
  if (game.tableState && 'sizeMode' in game.tableState) {
    game.tableState.sizeMode = 'normal';
    game.tableState.sizeTimer = 0;
  }
  if (game.mode === 'calm') {
    // During Calm Finale, honour the short finale ball saver; once expired, draining ends the Finale.
    if (game.missions && game.missions.phase === 'finale') {
      if (game.ballSaverLeft > 0) {
        game.ballsSaved++;
        game.ballSaverLeft = 0;
        game.phase = 'returning';
        game.returnWasSave = true;
        game.returnTimer = SAVER_RETURN_PAUSE;
        game.returnDuration = SAVER_RETURN_PAUSE;
        game.frameEvents.push({ kind: 'ballSaved' });
        game.frameEvents.push({ kind: 'label', key: 'label.ballSaved', points: 0, x: 254, y: 740 });
        return;
      }
      applyMissionTransition(game, endFinale(game.missions));
    }
    game.drains++;
    game.phase = 'returning';
    game.returnWasSave = true;
    game.returnTimer = RETURN_PAUSE;
    game.returnDuration = RETURN_PAUSE;
    game.frameEvents.push({ kind: 'drain', calm: true });
    game.frameEvents.push({ kind: 'label', key: 'label.ballReturns', points: 0, x: 254, y: 740 });
    return;
  }

  // Classic mode: check 8-second launch ball saver (disabled if tilted)
  if (!game.tilted && game.ballSaverLeft > 0) {
    game.ballsSaved++;
    game.ballSaverLeft = 0;
    game.phase = 'returning';
    game.returnWasSave = true;
    game.returnTimer = SAVER_RETURN_PAUSE;
    game.returnDuration = SAVER_RETURN_PAUSE;
    game.frameEvents.push({ kind: 'ballSaved' });
    game.frameEvents.push({ kind: 'label', key: 'label.ballSaved', points: 0, x: 254, y: 740 });
    return;
  }

  // Classic mode: real ball lost.
  // Finale drain policy (consistent with Calm):
  // - Calm has infinite balls and no Finale timer, so draining the last active playfield ball ends Finale via endFinale.
  // - Classic has a 40 s Finale timer and finite balls: losing a non-last ball pauses the Finale timer while returning
  //   so the timed Finale stays active into the next ball, whereas draining the LAST ball concludes the active Finale
  //   via endFinale (emitting finaleEnd/finaleSummary & updating cycle) before gameover.
  game.drains++;
  game.frameEvents.push({ kind: 'drain', calm: false });

  if (game.ballNumber >= game.totalBalls) {
    if (game.missions && game.missions.phase === 'finale') {
      applyMissionTransition(game, endFinale(game.missions));
    }
    if (game.tableState && game.tableState.cameo) {
      clearCameo(game.tableState.cameo);
    }
    game.deferredMiniBoard = null;
    game.phase = 'gameover';
    game.frameEvents.push({ kind: 'gameover', score: game.score });
  } else {
    game.ballNumber++;
    game.phase = 'returning';
    game.returnWasSave = false;
    game.returnTimer = RETURN_PAUSE;
    game.returnDuration = RETURN_PAUSE;
  }
}

/** Run one fixed 240 Hz step of the full game (physics + rules + modes). */
export function stepFixed(game, input = {}) {
  const stepEvents = [];
  if (game.phase === 'gameover') return stepEvents;

  const emitLabel = (key, points, x, y, important = false) => {
    game.frameEvents.push({ kind: 'label', key, points, x, y, important });
  };
  const addScore = (pts) => game.addScore(pts);

  // Decay tilt heat & nudge cooldown (runs on both main board and mini-board)
  if (game.nudgeCool > 0) game.nudgeCool = Math.max(0, game.nudgeCool - STEP);
  if (game.tiltHeat > 0) game.tiltHeat = Math.max(0, game.tiltHeat - STEP * 0.38);

  // Generic Mini-Board ("second board") step: main board state, timers & missions stay completely frozen!
  if (game.miniBoard) {
    const mb = game.miniBoard;
    if (game.tableState && game.tableState.cameo) {
      stepCameo(game.tableState.cameo, STEP);
    }
    if (mb.phase === 'entering') {
      mb.holdTimer = Math.max(0, mb.holdTimer - STEP);
      if (mb.holdTimer <= 0) {
        activateMiniBoard(game, mb, addScore, emitLabel);
      }
    } else if (mb.phase === 'active') {
      if (game.phase === 'playing') {
        mb.timeLeft = Math.max(0, mb.timeLeft - STEP);
      }
      const physInput = {
        left: !!input.left,
        right: !!input.right,
        pull: false,
        tilted: game.tilted,
      };
      const physEvents = stepPhysics(game.world, physInput, game.rand);
      for (let i = 0; i < physEvents.length; i++) {
        const ev = physEvents[i];
        if (ev.kind === 'drain') {
          // Mini-board drain NEVER costs a ball — ends the mini-board cleanly!
          beginMiniBoardExit(game, 'drain');
          break;
        }
        game.frameEvents.push(ev);
        if (ev.kind === 'outsideReset') {
          const b = game.world.balls[0];
          const feed = mb.def.feed || { x: 112, y: 186, vx: 175, vy: 95 };
          if (b) {
            b.x = feed.x;
            b.y = feed.y;
            b.vx = feed.vx;
            b.vy = feed.vy;
            b.layer = 0;
            b.rampId = null;
            b.scoopId = null;
            b.gate = true;
          }
        } else if (!game.tilted && typeof mb.def.onEvent === 'function') {
          mb.def.onEvent(game, mb, ev, addScore, emitLabel);
          if (!game.miniBoard || game.miniBoard.phase !== 'active') break;
        }
      }
      if (game.miniBoard && game.miniBoard.phase === 'active') {
        const miniStepEvents = [];
        if (typeof mb.def.step === 'function') {
          mb.def.step(game, mb, miniStepEvents, input);
        }
        for (let i = 0; i < miniStepEvents.length; i++) {
          game.frameEvents.push(miniStepEvents[i]);
        }
      }
      if (game.miniBoard && game.miniBoard.phase === 'active' && mb.timeLeft <= 0) {
        beginMiniBoardExit(game, 'timer');
      }
    } else if (mb.phase === 'exiting') {
      mb.holdTimer = Math.max(0, mb.holdTimer - STEP);
      if (mb.holdTimer <= 0) {
        finishMiniBoardExit(game, mb, addScore, emitLabel);
      }
    }
    game.prevInput.left = !!input.left;
    game.prevInput.right = !!input.right;
    game.prevInput.pull = !!input.pull;
    return game.frameEvents;
  }

  // Classic launch ball saver countdown & real-play mission/hint timers (ONLY during real play!)
  if (game.phase === 'playing') {
    if (game.ballSaverLeft > 0) {
      game.ballSaverLeft = Math.max(0, game.ballSaverLeft - STEP);
    }
    if (!game.tilted) {
      applyMissionTransition(game, stepMissionTimers(game.missions, STEP, true));
    }
  }

  // Skill shot lane indicator cycles smoothly while ready or riding launch
  if (game.skillActive) {
    game.skillTimer += STEP;
    if (game.skillTimer >= SKILL_CYCLE_PERIOD) {
      game.skillTimer -= SKILL_CYCLE_PERIOD;
      game.skillLane = (game.skillLane + 1) % 3;
    }
  }

  // Handle ball return pause
  if (game.phase === 'returning') {
    game.returnTimer -= STEP;
    if (game.returnTimer <= 0) {
      if (game.returnWasSave && (game.mode === 'classic' || (game.missions && game.missions.phase === 'finale'))) {
        // Saved ball launches straight back onto playfield
        game.phase = 'playing';
        game.world.balls = [];
        game.world.plungerBall = null;
        autoLaunchBall(game, 0.68);
      } else {
        serveNextBall(game);
      }
    }
    game.prevInput.left = !!input.left;
    game.prevInput.right = !!input.right;
    game.prevInput.pull = !!input.pull;
    return game.frameEvents;
  }

  // Handle plunger pull & release when ready
  if (game.phase === 'ready' && game.world.plungerBall) {
    if (input.pull) {
      game.pulling = true;
      game.pullTime += STEP;
      if (typeof input.pullAmount === 'number') {
        game.pullExplicit = true;
        game.pull = Math.max(0, Math.min(1, input.pullAmount));
      } else {
        game.pull = Math.min(1, game.pull + STEP / PULL_FULL);
      }
      placeBallOnPlunger(game.world.plungerBall, game.pull);
    } else if (game.pulling) {
      // Quick tap (< 60 ms, not dragged) launches with fixed medium TAP_POWER;
      // intentional pull/drag is strictly monotonic with floor 0.15.
      const isQuickTap = !game.pullExplicit && game.pullTime < 0.06;
      const p = isQuickTap ? TAP_POWER : Math.max(game.pull, 0.15);
      const b = game.world.plungerBall;
      game.pulling = false;
      game.pull = 0;
      game.pullTime = 0;
      game.pullExplicit = false;
      placeBallOnPlunger(b, 0);
      b.vy = -launchSpeed(p, game.world.gravity);
      b.ridingLaunch = true;
      game.world.plungerBall = null;
      game.phase = 'playing';
      if (game.mode === 'classic') {
        game.ballSaverLeft = CLASSIC_BALL_SAVER;
      }
      game.frameEvents.push({ kind: 'launch', power: p, auto: false });
    } else {
      placeBallOnPlunger(game.world.plungerBall, 0);
    }
  }

  // Auto-launch queued multiball balls smoothly
  if (game.pendingLaunches > 0) {
    game.launchQueueTimer -= STEP;
    if (game.launchQueueTimer <= 0) {
      game.pendingLaunches--;
      game.launchQueueTimer = 0.45;
      autoLaunchBall(game, 0.72 + game.rand() * 0.16);
    }
  }

  // Step physics
  const physInput = {
    left: !!input.left,
    right: !!input.right,
    pull: !!input.pull,
    tilted: game.tilted,
  };
  const physEvents = stepPhysics(game.world, physInput, game.rand);

  // Process physics events
  for (let i = 0; i < physEvents.length; i++) {
    const ev = physEvents[i];
    game.frameEvents.push(ev);

    if (ev.kind === 'flip') {
      // Flipper lane-change: shift top rollover lights left/right
      if (game.phase === 'playing' && !game.tilted) {
        const L = game.topLanes;
        if (L[0] || L[1] || L[2]) {
          if (ev.side === 'left') {
            game.topLanes = [L[1], L[2], L[0]];
          } else {
            game.topLanes = [L[2], L[0], L[1]];
          }
          game.frameEvents.push({ kind: 'laneShift', side: ev.side });
        }
      }
    } else if (ev.kind === 'lane') {
      if (!game.tilted) {
        // Skill shot check!
        if (ev.fromLaunch && game.skillActive && ev.index === game.skillLane) {
          game.skillActive = false;
          addScore(500);
          emitLabel('label.skillShot', 500, ev.x, ev.y + 34, true);
          game.frameEvents.push({ kind: 'skillShot', index: ev.index });
        } else {
          game.skillActive = false;
          addScore(100);
        }
        // Light the rollover lane
        if (!game.topLanes[ev.index]) {
          game.topLanes[ev.index] = true;
          const laneLitEv = { kind: 'laneLit', index: ev.index, x: ev.x, y: ev.y, ballId: ev.ballId };
          game.tableEntry.onEvent(game, laneLitEv, addScore, emitLabel);
          game.notifyMissionEvent(laneLitEv);
          if (game.topLanes[0] && game.topLanes[1] && game.topLanes[2]) {
            addScore(350);
            game.topLanes = [false, false, false];
            game.tableEntry.onEvent(
              game,
              { kind: 'lanesComplete', x: ev.x, y: ev.y },
              addScore,
              emitLabel,
            );
          }
        }
      }
    } else if (ev.kind === 'returnedToPlunger') {
      // Soft launch rolled back onto plunger: let player launch again
      if (game.world.balls.length === 1) {
        const b = game.world.balls[0];
        placeBallOnPlunger(b, 0);
        game.world.plungerBall = b;
        game.phase = 'ready';
        game.pull = 0;
        game.pulling = false;
        game.pullTime = 0;
        game.pullExplicit = false;
        game.skillActive = true;
      } else {
        const b = game.world.balls.find((x) => x.id === ev.ballId);
        if (b) {
          b.vy = -launchSpeed(0.75, game.world.gravity);
        }
      }
    } else if (ev.kind === 'outsideReset') {
      const b = game.world.balls.find((x) => x.id === ev.ballId);
      if (b) {
        if (game.world.balls.length === 1) {
          placeBallOnPlunger(b, 0);
          game.world.plungerBall = b;
          game.phase = 'ready';
        } else {
          b.x = LANE_CX;
          b.y = PLUNGER_TOP - R;
          b.vx = 0;
          b.vy = -launchSpeed(0.75, game.world.gravity);
          b.layer = 0;
          b.rampId = null;
          b.gate = false;
        }
      }
    } else if (ev.kind === 'drain') {
      handleBallDrain(game, ev.ballId);
    } else if (!game.tilted) {
      game.tableEntry.onEvent(game, ev, addScore, emitLabel);
      if (!ev.rejected) {
        game.notifyMissionEvent(ev);
      }
      // Consume a deferred mini-board ONLY when the ball cleanly reaches a ramp or scoop in single-ball play
      if (
        (ev.kind === 'ramp' || ev.kind === 'scoop') &&
        !ev.rejected &&
        game.deferredMiniBoard &&
        !game.miniBoard &&
        game.phase === 'playing' &&
        !isMultiballRunning(game) &&
        game.world.balls.length === 1
      ) {
        const b0 = (ev.ballId && game.world.balls.find((b) => b.id === ev.ballId)) || game.world.balls[0];
        if (b0 && b0 !== game.world.plungerBall) {
          const defMb = game.deferredMiniBoard;
          game.deferredMiniBoard = null;
          const holdPos =
            ev.kind === 'scoop' && Number.isFinite(ev.x) && Number.isFinite(ev.y)
              ? { x: ev.x, y: ev.y }
              : defMb.opts.holdPos || { x: b0.x, y: b0.y };
          beginMiniBoardEntry(game, defMb.id, {
            ...defMb.opts,
            holdPos,
            ballId: b0.id,
          });
        }
      }
    }
  }

  // Step table-specific timers & signature mechanics (frozen immediately if an event entered a mini-board)
  if (!game.miniBoard) {
    const tableEvents = [];
    game.tableEntry.step(game, tableEvents, input);
    for (let i = 0; i < tableEvents.length; i++) {
      game.frameEvents.push(tableEvents[i]);
    }
  }

  game.prevInput.left = !!input.left;
  game.prevInput.right = !!input.right;
  game.prevInput.pull = !!input.pull;
  return game.frameEvents;
}

/**
 * Advance the game by frame delta `dt` seconds using a fixed-step 240 Hz accumulator
 * (clamped at 0.05 s to avoid spiral of death on tab switches).
 * Returns all events emitted during this frame.
 */
export function stepGame(game, input, dt) {
  game.frameEvents = [];
  const clamped = Math.min(0.05, Math.max(0, dt));
  game.accumulator += clamped;
  while (game.accumulator >= STEP) {
    stepFixed(game, input);
    game.accumulator -= STEP;
  }
  return game.frameEvents;
}

/** Pure snapshot for HUD and `?test` inspection. */
export function getGameSnapshot(game) {
  return {
    table: game.tableId,
    mode: game.mode,
    phase: game.phase,
    score: game.score,
    ballNumber: game.ballNumber,
    totalBalls: game.mode === 'classic' ? game.totalBalls : null,
    extraBallEarned: game.extraBallEarned,
    ballSaverActive: isBallSaverActive(game),
    outlaneSaver: game.world.outlaneSaver,
    tilted: game.tilted,
    time: Number(game.world.time.toFixed(3)),
    maxSubsteps: game.world.maxSubsteps,
    resets: game.world.resets,
    topLanes: [...game.topLanes],
    skillLane: game.skillLane,
    balls: game.world.balls.map((b) => ({
      id: b.id,
      x: Math.round(b.x * 10) / 10,
      y: Math.round(b.y * 10) / 10,
      vx: Math.round(b.vx),
      vy: Math.round(b.vy),
      r: Math.round((b.r || R) * 10) / 10,
      layer: b.layer,
      rampId: b.rampId,
      scoopId: b.scoopId,
    })),
    tableState: { ...game.tableState },
    missions: { ...game.missions },
    miniBoard: game.miniBoard
      ? {
          id: game.miniBoard.id,
          phase: game.miniBoard.phase,
          timeLeft: Number((game.miniBoard.timeLeft || 0).toFixed(2)),
          duration: game.miniBoard.duration,
          exitReason: game.miniBoard.exitReason,
          state: game.miniBoard.state ? { ...game.miniBoard.state } : null,
        }
      : null,
    deferredMiniBoard: game.deferredMiniBoard ? game.deferredMiniBoard.id : null,
  };
}
