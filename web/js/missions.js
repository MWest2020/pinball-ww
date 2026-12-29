// Pure per-table story, 5-rank mission progression, non-counting missions (timed combos & alternating shots),
// finale mode, and real-play hint timer (no DOM).

export const HINT_WAIT = 16.0; // seconds of real play time without progress before goal hint pulses brighter
export const FINALE_CLASSIC_DURATION = 40; // seconds of real play in Classic Finale mode
export const FINALE_CALM_JACKPOTS = 6; // Calm Finale ends after 6 jackpots or on ball drain

export const ALICE_UPPER_PASS_WINDOW = 0.6; // seconds: same-ball spinner + branch hit counts as one mission event

function getAliceUpperPassSource(ev) {
  if (!ev || ev.rejected) return null;
  if (ev.kind === 'rollover' && ev.id === 'cheshireBranch') return 'cheshireBranch';
  if (ev.kind === 'spinner' && ev.id === 'teaSpinner' && !(ev.dir > 0)) return 'teaSpinner';
  return null;
}

function isAliceOrbitOrUpperShot(ev) {
  return !!ev && (ev.kind === 'orbit' || ev.kind === 'lanesComplete' || getAliceUpperPassSource(ev) !== null);
}

export function cycleMultiplier(cycle = 1) {
  return 1 + Math.max(0, (cycle || 1) - 1) * 0.5;
}

export function finaleJackpotMultiplier(runJackpots = 0) {
  return 1 + Math.max(0, runJackpots || 0) * 0.5;
}

export const TABLE_MISSIONS = Object.freeze({
  lantern: Object.freeze({
    storyKey: 'story.lantern',
    modeStartScoop: 'lanternLock',
    modeStartShot: 'scoop',
    modeStartGoalKey: 'mission.lantern.startMode',
    finaleStartGoalKey: 'mission.lantern.startFinale',
    ranks: Object.freeze([
      Object.freeze({
        rank: 1,
        titleKey: 'mission.lantern.r1.title',
        goalKey: 'mission.lantern.r1.goal',
        type: 'count',
        target: 3,
        reward: 800,
        classicDuration: 45,
        goalShots: Object.freeze(['standTargets', 'dropTargets']),
        match: (ev) => ev.kind === 'target' || ev.kind === 'dropTarget',
      }),
      Object.freeze({
        rank: 2,
        titleKey: 'mission.lantern.r2.title',
        goalKey: 'mission.lantern.r2.goal',
        type: 'count',
        target: 2,
        reward: 1000,
        classicDuration: 42,
        goalShots: Object.freeze(['bridgeRamp']),
        match: (ev) => ev.kind === 'ramp' && ev.id === 'bridgeRamp',
      }),
      Object.freeze({
        rank: 3,
        titleKey: 'mission.lantern.r3.title',
        goalKey: 'mission.lantern.r3.goal',
        type: 'combo',
        comboWindow: 10, // non-counting timed combo: 2 orbits within 10 s!
        target: 2,
        reward: 1300,
        classicDuration: 45,
        goalShots: Object.freeze(['orbits']),
        match: (ev) => ev.kind === 'orbit',
      }),
      Object.freeze({
        rank: 4,
        titleKey: 'mission.lantern.r4.title',
        goalKey: 'mission.lantern.r4.goal',
        type: 'count',
        target: 3,
        reward: 1400,
        classicDuration: 45,
        goalShots: Object.freeze(['dropTargets', 'lanes']),
        match: (ev) => ev.kind === 'dropTarget' || ev.kind === 'laneLit',
      }),
      Object.freeze({
        rank: 5,
        titleKey: 'mission.lantern.r5.title',
        goalKey: 'mission.lantern.r5.goal',
        type: 'count',
        target: 2,
        reward: 1600,
        classicDuration: 45,
        goalShots: Object.freeze(['scoop']),
        match: (ev) => ev.kind === 'scoop' && ev.id === 'lanternLock',
      }),
    ]),
    finale: Object.freeze({
      titleKey: 'mission.lantern.finale.title',
      goalKey: 'mission.lantern.finale.goal',
      jackpotBase: 3500,
      classicDuration: FINALE_CLASSIC_DURATION,
      calmMaxJackpots: FINALE_CALM_JACKPOTS,
      goalShots: Object.freeze(['bridgeRamp', 'scoop']),
      match: (ev) =>
        (ev.kind === 'ramp' && ev.id === 'bridgeRamp') ||
        (ev.kind === 'scoop' && ev.id === 'lanternLock'),
    }),
  }),

  tide: Object.freeze({
    storyKey: 'story.tide',
    modeStartScoop: 'tidePool',
    modeStartShot: 'scoop',
    modeStartGoalKey: 'mission.tide.startMode',
    finaleStartGoalKey: 'mission.tide.startFinale',
    ranks: Object.freeze([
      Object.freeze({
        rank: 1,
        titleKey: 'mission.tide.r1.title',
        goalKey: 'mission.tide.r1.goal',
        type: 'count',
        target: 3,
        reward: 800,
        classicDuration: 52,
        goalShots: Object.freeze(['lanes']),
        match: (ev) => ev.kind === 'laneLit',
      }),
      Object.freeze({
        rank: 2,
        titleKey: 'mission.tide.r2.title',
        goalKey: 'mission.tide.r2.goal',
        type: 'count',
        target: 1,
        reward: 1000,
        classicDuration: 50,
        goalShots: Object.freeze(['lanes', 'orbits']),
        match: (ev) => ev.kind === 'currentFlip',
      }),
      Object.freeze({
        rank: 3,
        titleKey: 'mission.tide.r3.title',
        goalKey: 'mission.tide.r3.goal',
        type: 'count',
        target: 1,
        reward: 1200,
        classicDuration: 55,
        goalShots: Object.freeze(['kelpRamp']),
        match: (ev) => ev.kind === 'ramp' && ev.id === 'kelpRamp',
      }),
      Object.freeze({
        rank: 4,
        titleKey: 'mission.tide.r4.title',
        goalKey: 'mission.tide.r4.goal',
        type: 'alternate',
        distinctKey: (ev) => ev.side, // non-counting: left AND right orbits!
        target: 2,
        reward: 1400,
        classicDuration: 52,
        goalShots: Object.freeze(['orbits']),
        match: (ev) => ev.kind === 'orbit' && (ev.side === 'left' || ev.side === 'right'),
      }),
      Object.freeze({
        rank: 5,
        titleKey: 'mission.tide.r5.title',
        goalKey: 'mission.tide.r5.goal',
        type: 'count',
        target: 2,
        reward: 1600,
        classicDuration: 50,
        goalShots: Object.freeze(['standTargets', 'kelpRamp', 'scoop']),
        match: (ev) =>
          (ev.kind === 'target' && ev.bank === 'coral') ||
          (ev.kind === 'ramp' && ev.id === 'kelpRamp') ||
          (ev.kind === 'scoop' && ev.id === 'tidePool'),
      }),
    ]),
    finale: Object.freeze({
      titleKey: 'mission.tide.finale.title',
      goalKey: 'mission.tide.finale.goal',
      jackpotBase: 3500,
      classicDuration: FINALE_CLASSIC_DURATION,
      calmMaxJackpots: FINALE_CALM_JACKPOTS,
      goalShots: Object.freeze(['kelpRamp']),
      match: (ev) => ev.kind === 'ramp' && ev.id === 'kelpRamp',
    }),
  }),

  atlas: Object.freeze({
    storyKey: 'story.atlas',
    modeStartScoop: 'telescope',
    modeStartShot: 'scoop',
    modeStartGoalKey: 'mission.atlas.startMode',
    finaleStartGoalKey: 'mission.atlas.startFinale',
    ranks: Object.freeze([
      Object.freeze({
        rank: 1,
        titleKey: 'mission.atlas.r1.title',
        goalKey: 'mission.atlas.r1.goal',
        type: 'count',
        target: 3,
        reward: 800,
        classicDuration: 45,
        goalShots: Object.freeze(['orbits']),
        match: (ev) => ev.kind === 'spinner' || ev.kind === 'orbit',
      }),
      Object.freeze({
        rank: 2,
        titleKey: 'mission.atlas.r2.title',
        goalKey: 'mission.atlas.r2.goal',
        type: 'count',
        target: 3,
        reward: 1000,
        classicDuration: 45,
        goalShots: Object.freeze(['standTargets', 'dropTargets']),
        match: (ev) => ev.kind === 'target' || ev.kind === 'dropTarget',
      }),
      Object.freeze({
        rank: 3,
        titleKey: 'mission.atlas.r3.title',
        goalKey: 'mission.atlas.r3.goal',
        type: 'alternate',
        distinctKey: (ev) => ev.id, // non-counting: shoot BOTH Orrery & Comet ramps!
        target: 2,
        reward: 1300,
        classicDuration: 48,
        goalShots: Object.freeze(['orreryRamp', 'cometRamp']),
        match: (ev) => ev.kind === 'ramp' && (ev.id === 'orreryRamp' || ev.id === 'cometRamp'),
      }),
      Object.freeze({
        rank: 4,
        titleKey: 'mission.atlas.r4.title',
        goalKey: 'mission.atlas.r4.goal',
        type: 'count',
        ignoreStartFire: true, // do not count the telescope fire from the scoop visit that started rank 4
        target: 2,
        reward: 1400,
        classicDuration: 48,
        goalShots: Object.freeze(['scoop']),
        match: (ev) => ev.kind === 'telescopeFire',
      }),
      Object.freeze({
        rank: 5,
        titleKey: 'mission.atlas.r5.title',
        goalKey: 'mission.atlas.r5.goal',
        type: 'count',
        target: 3,
        reward: 1600,
        classicDuration: 45,
        goalShots: Object.freeze(['orbits']),
        match: (ev) => ev.kind === 'orbit',
      }),
    ]),
    finale: Object.freeze({
      titleKey: 'mission.atlas.finale.title',
      goalKey: 'mission.atlas.finale.goal',
      jackpotBase: 3500,
      classicDuration: FINALE_CLASSIC_DURATION,
      calmMaxJackpots: FINALE_CALM_JACKPOTS,
      goalShots: Object.freeze(['orreryRamp', 'cometRamp']),
      match: (ev) => ev.kind === 'ramp' && (ev.id === 'orreryRamp' || ev.id === 'cometRamp'),
    }),
  }),

  alice: Object.freeze({
    storyKey: 'story.alice',
    modeStartScoop: 'hatterScoop',
    modeStartShot: 'scoop',
    modeStartGoalKey: 'mission.alice.startMode',
    finaleStartGoalKey: 'mission.alice.startFinale',
    ranks: Object.freeze([
      Object.freeze({
        rank: 1,
        titleKey: 'mission.alice.r1.title',
        goalKey: 'mission.alice.r1.goal',
        type: 'sequence',
        target: 2,
        reward: 850,
        classicDuration: 68,
        goalShots: Object.freeze(['standTargets', 'rabbitHole', 'cheshireBranch']),
        steps: Object.freeze([
          Object.freeze({
            goalShots: Object.freeze(['standTargets']),
            match: (ev) => ev.kind === 'target' && ev.bank === 'whiteRabbit',
          }),
          Object.freeze({
            goalShots: Object.freeze(['rabbitHole', 'cheshireBranch']),
            match: (ev) =>
              (ev.kind === 'scoop' && ev.id === 'rabbitHole') ||
              ev.kind === 'lanesComplete' ||
              getAliceUpperPassSource(ev) === 'cheshireBranch',
          }),
        ]),
      }),
      Object.freeze({
        rank: 2,
        titleKey: 'mission.alice.r2.title',
        goalKey: 'mission.alice.r2.goal',
        type: 'sequence',
        comboWindow: 20, // Classic shrink lasts 20 s; Calm ties directly to 30 s shrink timer (no separate 20 s cutoff)
        tieToShrink: true,
        target: 2,
        reward: 1100,
        classicDuration: 70,
        goalShots: Object.freeze(['mushroomShrink', 'littleDoor']),
        steps: Object.freeze([
          Object.freeze({
            goalShots: Object.freeze(['mushroomShrink']),
            match: (ev) => ev.kind === 'ramp' && ev.id === 'mushroomShrink',
          }),
          Object.freeze({
            goalShots: Object.freeze(['littleDoor']),
            match: (ev) => ev.kind === 'garden',
          }),
        ]),
      }),
      Object.freeze({
        rank: 3,
        titleKey: 'mission.alice.r3.title',
        goalKey: 'mission.alice.r3.goal',
        type: 'combo',
        comboWindow: 12, // 2 orbits (or Cheshire's Branch / Tea-Party Spinner) within 12 s ("everybody has won")
        target: 2,
        reward: 1550,
        classicDuration: 68,
        goalShots: Object.freeze(['orbits', 'cheshireBranch', 'teaSpinner']),
        match: isAliceOrbitOrUpperShot,
      }),
      Object.freeze({
        rank: 4,
        titleKey: 'mission.alice.r4.title',
        goalKey: 'mission.alice.r4.goal',
        type: 'sequence', // "Move one place on!" — lit shot shifts 1 seat round the table each time hit
        target: 4,
        reward: 1500,
        classicDuration: 95,
        refreshTimer: true,
        goalShots: Object.freeze(['mushroomShrink', 'orbits', 'mushroomGrow', 'scoop']),
        steps: Object.freeze([
          Object.freeze({
            goalShots: Object.freeze(['mushroomShrink']),
            match: (ev) => ev.kind === 'ramp' && ev.id === 'mushroomShrink',
          }),
          Object.freeze({
            goalShots: Object.freeze(['orbits']),
            match: isAliceOrbitOrUpperShot,
          }),
          Object.freeze({
            goalShots: Object.freeze(['mushroomGrow']),
            match: (ev) => ev.kind === 'ramp' && ev.id === 'mushroomGrow',
          }),
          Object.freeze({
            goalShots: Object.freeze(['scoop']),
            match: (ev) => ev.kind === 'scoop' && ev.id === 'hatterScoop',
          }),
        ]),
      }),
      Object.freeze({
        rank: 5,
        titleKey: 'mission.alice.r5.title',
        goalKey: 'mission.alice.r5.goal',
        type: 'sequence', // drop all 5 card guards, then 2 orbits, Cheshire's Branch, or Tea-Party Spinner through the standing card arches
        target: 3,
        reward: 2000,
        classicDuration: 95,
        refreshTimer: true,
        goalShots: Object.freeze(['dropTargets', 'orbits', 'cheshireBranch', 'teaSpinner']),
        steps: Object.freeze([
          Object.freeze({
            goalShots: Object.freeze(['dropTargets']),
            match: (ev) => ev.kind === 'cardBankComplete',
          }),
          Object.freeze({
            goalShots: Object.freeze(['orbits', 'cheshireBranch', 'teaSpinner']),
            match: isAliceOrbitOrUpperShot,
          }),
          Object.freeze({
            goalShots: Object.freeze(['orbits', 'cheshireBranch', 'teaSpinner']),
            match: isAliceOrbitOrUpperShot,
          }),
        ]),
      }),
    ]),
    finale: Object.freeze({
      titleKey: 'mission.alice.finale.title',
      goalKey: 'mission.alice.finale.goal',
      summaryKey: 'label.aliceFinaleSummary',
      summaryKeyOne: 'label.aliceFinaleSummaryOne',
      jackpotBase: 3500,
      classicDuration: FINALE_CLASSIC_DURATION,
      calmMaxJackpots: FINALE_CALM_JACKPOTS,
      goalShots: Object.freeze(['mushroomShrink', 'mushroomGrow', 'cheshireBranch']),
      match: (ev) =>
        (ev.kind === 'ramp' && (ev.id === 'mushroomShrink' || ev.id === 'mushroomGrow')) ||
        ev.kind === 'lanesComplete' ||
        getAliceUpperPassSource(ev) === 'cheshireBranch',
    }),
  }),

  moby: Object.freeze({
    storyKey: 'story.moby',
    modeStartScoop: 'whaleboats',
    modeStartShot: 'scoop',
    modeStartGoalKey: 'mission.moby.startMode',
    finaleStartGoalKey: 'mission.moby.startFinale',
    ranks: Object.freeze([
      Object.freeze({
        rank: 1,
        titleKey: 'mission.moby.r1.title',
        goalKey: 'mission.moby.r1.goal',
        type: 'count',
        target: 3, // hit the Spouter-Inn stand-up targets 3 times
        reward: 580,
        classicDuration: 72,
        goalShots: Object.freeze(['standTargets']),
        match: (ev) => ev.kind === 'target' && ev.bank === 'spouterInn',
      }),
      Object.freeze({
        rank: 2,
        titleKey: 'mission.moby.r2.title',
        goalKey: 'mission.moby.r2.goal',
        type: 'count',
        target: 2,
        reward: 740,
        classicDuration: 70,
        goalShots: Object.freeze(['mastheadRamp', 'lookoutLane']),
        match: (ev) =>
          (ev.kind === 'ramp' && ev.id === 'mastheadRamp') ||
          (ev.kind === 'rollover' && ev.id === 'lookoutLane' && !ev.rejected),
      }),
      Object.freeze({
        rank: 3,
        titleKey: 'mission.moby.r3.title',
        goalKey: 'mission.moby.r3.goal',
        type: 'combo',
        comboWindow: 12, // 2 gam orbits, Try-the-Wind spins, or Lookout Lane shots within 12 s
        target: 2,
        reward: 920,
        classicDuration: 70,
        goalShots: Object.freeze(['orbits', 'windSpinner', 'lookoutLane']),
        match: (ev) =>
          ev.kind === 'orbit' ||
          (ev.kind === 'spinner' && ev.id === 'windSpinner' && !(ev.dir > 0) && !ev.rejected) ||
          (ev.kind === 'rollover' && ev.id === 'lookoutLane' && !ev.rejected),
      }),
      Object.freeze({
        rank: 4,
        titleKey: 'mission.moby.r4.title',
        goalKey: 'mission.moby.r4.goal',
        type: 'alternate',
        distinctKey: (ev) => String(ev.index), // all 3 corposant bumpers
        comboWindow: 20, // within 20 s in Classic; any time in Calm
        classicComboOnly: true,
        target: 3,
        reward: 1100,
        classicDuration: 66,
        goalShots: Object.freeze(['bumpers']),
        match: (ev) => ev.kind === 'bumper',
      }),
      Object.freeze({
        rank: 5,
        titleKey: 'mission.moby.r5.title',
        goalKey: 'mission.moby.r5.goal',
        type: 'count',
        target: 3,
        reward: 1280,
        classicDuration: 68,
        goalShots: Object.freeze(['whale']),
        match: (ev) => ev.kind === 'whaleHit' && !ev.rejected,
      }),
    ]),
    finale: Object.freeze({
      titleKey: 'mission.moby.finale.title',
      goalKey: 'mission.moby.finale.goal',
      summaryKey: 'label.mobyFinaleSummary',
      summaryKeyOne: 'label.mobyFinaleSummaryOne',
      jackpotBase: 1720,
      classicDuration: FINALE_CLASSIC_DURATION,
      calmMaxJackpots: FINALE_CALM_JACKPOTS,
      goalShots: Object.freeze(['whale', 'doubloon']),
      alternateSteps: Object.freeze([
        Object.freeze({
          id: 'whale',
          goalShots: Object.freeze(['whale']),
          match: (ev) => ev.kind === 'whaleHit' && !ev.rejected,
        }),
        Object.freeze({
          id: 'doubloon',
          goalShots: Object.freeze(['doubloon']),
          match: (ev) => ev.kind === 'target' && ev.id === 'doubloon',
        }),
      ]),
      match: (ev) =>
        (ev.kind === 'whaleHit' && !ev.rejected) ||
        (ev.kind === 'target' && ev.id === 'doubloon'),
    }),
  }),

  eighty: Object.freeze({
    storyKey: 'story.eighty',
    modeStartScoop: 'kiouniScoop',
    modeStartShot: 'scoop',
    modeStartGoalKey: 'mission.eighty.startMode',
    finaleStartGoalKey: 'mission.eighty.startFinale',
    // "A Day to Spare" Finale starts ONLY after Rank 5 via the normal Kiouni Scoop finale start.
    // Arriving back in London awards its own "Around the World!" celebration/bonus and never skips ranks.
    // Eighty Days Classic has NO rank classicDuration: the visible Journey Map leg timers carry the
    // Classic time pressure, so there is never an invisible rank countdown or silent rank reset
    // (only the shared Finale uses classicDuration, while leg timers pause).
    ranks: Object.freeze([
      Object.freeze({
        rank: 1,
        titleKey: 'mission.eighty.r1.title',
        goalKey: 'mission.eighty.r1.goal',
        type: 'count',
        target: 3, // Reform Club whist card-table targets
        reward: 600,
        goalShots: Object.freeze(['standTargets']),
        match: (ev) => ev.kind === 'target' && ev.bank === 'reformClub',
      }),
      Object.freeze({
        rank: 2,
        titleKey: 'mission.eighty.r2.title',
        goalKey: 'mission.eighty.r2.goal',
        type: 'count',
        target: 2, // 2 left Steamer Orbits (never right Date-Line lane)
        reward: 750,
        goalShots: Object.freeze(['steamerOrbit']),
        match: (ev) => ev.kind === 'orbit' && ev.side === 'left',
      }),
      Object.freeze({
        rank: 3,
        titleKey: 'mission.eighty.r3.title',
        goalKey: 'mission.eighty.r3.goal',
        type: 'sequence', // ride Kiouni (scoop) then the Railway Ramp
        target: 2,
        reward: 900,
        goalShots: Object.freeze(['scoop', 'railwayRamp']),
        steps: Object.freeze([
          Object.freeze({
            goalShots: Object.freeze(['scoop']),
            match: (ev) => ev.kind === 'scoop' && ev.id === 'kiouniScoop',
          }),
          Object.freeze({
            goalShots: Object.freeze(['railwayRamp']),
            match: (ev) => ev.kind === 'ramp' && ev.id === 'railwayRamp',
          }),
        ]),
      }),
      Object.freeze({
        rank: 4,
        titleKey: 'mission.eighty.r4.title',
        goalKey: 'mission.eighty.r4.goal',
        type: 'checklist', // Yokohama to San Francisco: 2 left steamer orbits and 1 right date-line lane
        target: 3,
        reward: 1050,
        goalShots: Object.freeze(['steamerOrbit', 'dateLine']),
        checklist: Object.freeze({ steamerOrbit: 2, dateLine: 1 }),
        checklistKey: (ev) => {
          if (ev.kind !== 'orbit') return null;
          if (ev.side === 'left') return 'steamerOrbit';
          if (ev.side === 'right') return 'dateLine';
          return null;
        },
        match: (ev) => ev.kind === 'orbit',
      }),
      Object.freeze({
        rank: 5,
        titleKey: 'mission.eighty.r5.title',
        goalKey: 'mission.eighty.r5.goal',
        type: 'count',
        target: 3, // land-yacht sledge across America: 3 railway ramps
        reward: 1200,
        goalShots: Object.freeze(['railwayRamp']),
        match: (ev) => ev.kind === 'ramp' && ev.id === 'railwayRamp',
      }),
    ]),
    finale: Object.freeze({
      titleKey: 'mission.eighty.finale.title',
      goalKey: 'mission.eighty.finale.goal',
      summaryKey: 'label.eightyFinaleSummary',
      summaryKeyOne: 'label.eightyFinaleSummaryOne',
      jackpotBase: 2350,
      classicDuration: FINALE_CLASSIC_DURATION,
      calmMaxJackpots: FINALE_CALM_JACKPOTS,
      goalShots: Object.freeze(['railwayRamp', 'dateLine']),
      match: (ev) =>
        (ev.kind === 'ramp' && ev.id === 'railwayRamp') ||
        (ev.kind === 'orbit' && ev.side === 'right'),
    }),
  }),
});

export function getMissionDef(tableId) {
  return TABLE_MISSIONS[tableId] || TABLE_MISSIONS.lantern;
}

export function createMissionState(tableId = 'lantern', mode = 'calm') {
  const def = getMissionDef(tableId);
  const first = def.ranks[0];
  const cleanMode = mode === 'classic' ? 'classic' : 'calm';
  return {
    tableId: TABLE_MISSIONS[tableId] ? tableId : 'lantern',
    mode: cleanMode,
    cycle: 1,
    rankIndex: 0, // 0..4
    completedRanks: 0, // 0..5 lit ladder inserts
    phase: 'active', // 'active' | 'readyStart' | 'finale'
    progress: 0,
    target: first.target,
    timer: cleanMode === 'classic' && first.classicDuration != null ? first.classicDuration : null,
    comboTimer: null, // live countdown for timed-combo missions when progress > 0
    timerHeld: false, // suppresses badge seconds while timer is paused (e.g. ball held in Alice garden)
    hitKeys: [], // distinct shot keys collected in alternating-shot missions
    upperPassByBall: Object.create(null), // deduplicates Alice same-ball teaSpinner + cheshireBranch within 0.6 s
    skipStartFire: false, // prevents Atlas rank 4 from counting the telescope fire that started it
    finaleCompleted: 0,
    finaleJackpots: 0,
    finaleRunJackpots: 0,
    finaleRunScore: 0,
    finaleDuration: 0,
    finaleStep: 0,
    lastFinaleSummary: null,
    playTime: 0,
    hintTimer: 0,
    hintActive: false,
  };
}

/** Return the currently active goal shot tags for playfield pulsing inserts. */
export function getActiveGoalShots(ms) {
  const def = getMissionDef(ms.tableId);
  if (ms.phase === 'readyStart') {
    return [def.modeStartShot];
  }
  if (ms.phase === 'finale') {
    if (def.finale.alternateSteps && def.finale.alternateSteps.length > 0) {
      const step = def.finale.alternateSteps[(ms.finaleStep || 0) % def.finale.alternateSteps.length];
      if (step && step.goalShots) return step.goalShots;
    }
    return def.finale.goalShots;
  }
  const rank = def.ranks[ms.rankIndex] || def.ranks[0];
  if (rank.type === 'sequence' && rank.steps && rank.steps.length > 0) {
    const step = rank.steps[Math.min(ms.progress, rank.steps.length - 1)];
    if (step && step.goalShots) return step.goalShots;
  }
  if (rank.type === 'checklist' && rank.checklist) {
    const remaining = Object.keys(rank.checklist).filter((tag) => {
      const done = (ms.hitKeys || []).filter((k) => k === tag).length;
      return done < rank.checklist[tag];
    });
    if (remaining.length > 0) return remaining;
  }
  if (rank.type === 'alternate' && ms.hitKeys && ms.hitKeys.length > 0 && rank.goalShots.length > 1) {
    const remaining = rank.goalShots.filter((tag) => !ms.hitKeys.includes(tag));
    if (remaining.length > 0) return remaining;
  }
  return rank.goalShots;
}

/** Return structured descriptor for the two-line HUD mission strip. */
export function getMissionHudInfo(ms) {
  const def = getMissionDef(ms.tableId);
  const rank = def.ranks[ms.rankIndex] || def.ranks[0];
  if (ms.phase === 'readyStart') {
    const nextIsFinale = ms.rankIndex >= def.ranks.length - 1;
    const nextRank = nextIsFinale ? null : def.ranks[ms.rankIndex + 1];
    return {
      phase: 'readyStart',
      rank: nextIsFinale ? def.ranks.length : nextRank.rank,
      cycle: ms.cycle,
      titleKey: nextIsFinale ? def.finale.titleKey : nextRank.titleKey,
      goalKey: nextIsFinale ? def.finaleStartGoalKey : def.modeStartGoalKey,
      progress: null,
      target: null,
      timer: null,
      comboTimer: null,
    };
  }
  if (ms.phase === 'finale') {
    return {
      phase: 'finale',
      rank: 5,
      cycle: ms.cycle,
      titleKey: def.finale.titleKey,
      goalKey: def.finale.goalKey,
      progress: ms.finaleRunJackpots || 0,
      target: ms.mode === 'calm' ? (def.finale.calmMaxJackpots || FINALE_CALM_JACKPOTS) : null,
      timer: ms.timer,
      comboTimer: null,
    };
  }
  return {
    phase: 'active',
    rank: rank.rank,
    cycle: ms.cycle,
    titleKey: rank.titleKey,
    goalKey: rank.goalKey,
    progress: ms.progress,
    target: ms.target,
    timer: ms.timer,
    comboTimer: ms.comboTimer,
    timerHeld: !!ms.timerHeld,
  };
}

/** Format the compact mission progress/timer/multiplier badge for the HUD. */
export function formatMissionBadge(mh) {
  if (!mh) return '';
  if (mh.phase === 'active') {
    const prog = `${mh.progress}/${mh.target}`;
    if (mh.timerHeld) return prog;
    const activeSec = mh.comboTimer !== null ? mh.comboTimer : mh.timer;
    return activeSec !== null ? `${prog} · ${Math.ceil(activeSec)} s` : prog;
  }
  if (mh.phase === 'finale') {
    const nextMult = finaleJackpotMultiplier(mh.progress || 0);
    const multStr = Number.isInteger(nextMult) ? `${nextMult}` : nextMult.toFixed(1);
    if (mh.timer !== null) {
      return mh.progress > 0 ? `×${multStr} · ${Math.ceil(mh.timer)} s` : `${Math.ceil(mh.timer)} s`;
    }
    if (mh.target !== null) {
      return mh.progress > 0 ? `${mh.progress}/${mh.target} · ×${multStr}` : `${mh.progress}/${mh.target}`;
    }
  }
  return '';
}

/**
 * Conclude an active Finale mode, advancing the cycle multiplier ONLY if at least one
 * jackpot was collected during this Finale run, and restarting the 5-rank ladder.
 */
export function endFinale(ms) {
  if (!ms || ms.phase !== 'finale') return null;
  const def = getMissionDef(ms.tableId);
  const jackpots = ms.finaleRunJackpots || 0;
  const totalScore = ms.finaleRunScore || 0;
  const duration = ms.finaleDuration || 0;
  if (jackpots > 0) {
    ms.cycle++;
    ms.finaleCompleted++;
  }
  const summary = {
    type: 'finaleEnd',
    jackpots,
    totalScore,
    nextCycle: ms.cycle,
    duration,
  };
  ms.lastFinaleSummary = summary;
  ms.rankIndex = 0;
  ms.completedRanks = 0;
  ms.phase = 'active';
  ms.progress = 0;
  ms.comboTimer = null;
  ms.timerHeld = false;
  ms.hitKeys = [];
  ms.upperPassByBall = Object.create(null);
  ms.skipStartFire = false;
  ms.finaleRunJackpots = 0;
  ms.finaleRunScore = 0;
  ms.finaleDuration = 0;
  ms.finaleStep = 0;
  ms.target = def.ranks[0].target;
  ms.timer = ms.mode === 'classic' && def.ranks[0].classicDuration != null ? def.ranks[0].classicDuration : null;
  return summary;
}

/**
 * Advance real-play hint timer, combo streak window, and Classic mission countdown.
 * Must be called ONLY when real play is active (not paused, not ready on plunger, not returning).
 */
export function stepMissionTimers(ms, dt, isRealPlay) {
  if (!isRealPlay || dt <= 0) return null;
  ms.playTime += dt;
  ms.hintTimer += dt;
  if (ms.hintTimer >= HINT_WAIT) {
    ms.hintActive = true;
  }
  if (ms.phase === 'finale') {
    ms.finaleDuration = (ms.finaleDuration || 0) + dt;
  }

  // Timed combo window (resets only the combo streak if the follow-up shot takes too long)
  if (ms.phase === 'active' && ms.comboTimer !== null && ms.comboTimer > 0) {
    ms.comboTimer = Math.max(0, ms.comboTimer - dt);
    if (ms.comboTimer === 0) {
      ms.progress = 0;
      ms.comboTimer = null;
      ms.hitKeys = [];
    }
  }

  // Calm mode has NO mission timers — missions simply wait.
  if (ms.mode !== 'classic' || ms.timer === null) return null;

  ms.timer = Math.max(0, ms.timer - dt);
  if (ms.timer > 0) return null;

  const def = getMissionDef(ms.tableId);
  if (ms.phase === 'active') {
    const rank = def.ranks[ms.rankIndex];
    ms.progress = 0;
    ms.comboTimer = null;
    ms.timerHeld = false;
    ms.hitKeys = [];
    ms.upperPassByBall = Object.create(null);
    ms.timer = rank.classicDuration != null ? rank.classicDuration : null;
    return { type: 'missionReset', rank: rank.rank };
  }
  if (ms.phase === 'finale') {
    // End Classic Finale: cycle multiplier rises ONLY if >= 1 jackpot was collected!
    return endFinale(ms);
  }
  return null;
}

/**
 * Feed a game/table event into the mission state machine.
 * Returns null or a transition object:
 * - { type: 'missionProgress', rank, progress, target }
 * - { type: 'missionComplete', rank, reward, nextIsFinale }
 * - { type: 'missionStart', rank, titleKey }
 * - { type: 'finaleStart', cycle, titleKey }
 * - { type: 'finaleJackpot', jackpot, nextCycle }
 */
export function handleMissionEvent(ms, ev) {
  if (!ms || !ev) return null;
  const def = getMissionDef(ms.tableId);
  const mult = cycleMultiplier(ms.cycle);

  if (ms.phase === 'active') {
    const rank = def.ranks[ms.rankIndex];
    if (!rank) return null;

    // Spot one mission step during any active mission (Alice Cheshire Grin)
    if (ev.kind === 'cheshireSpot') {
      if (rank.type === 'alternate' && rank.goalShots) {
        const nextKey = rank.goalShots.find((k) => !ms.hitKeys.includes(k));
        if (nextKey) ms.hitKeys.push(nextKey);
      } else if (rank.type === 'checklist' && rank.checklist) {
        const nextKey = Object.keys(rank.checklist).find(
          (k) => ms.hitKeys.filter((x) => x === k).length < rank.checklist[k],
        );
        if (nextKey) ms.hitKeys.push(nextKey);
      }
      ms.progress++;
      ms.hintTimer = 0;
      ms.hintActive = false;
      if (rank.refreshTimer && ms.mode === 'classic' && ms.progress < ms.target && rank.classicDuration != null) {
        ms.timer = rank.classicDuration;
      }
      if (rank.comboWindow > 0 && ms.progress < ms.target && !(rank.tieToShrink && ms.mode === 'calm')) {
        ms.comboTimer = rank.comboWindow;
      }
      if (ms.progress >= ms.target) {
        ms.completedRanks = Math.max(ms.completedRanks, rank.rank);
        ms.phase = 'readyStart';
        ms.timer = null;
        ms.comboTimer = null;
        ms.hitKeys = [];
        ms.upperPassByBall = Object.create(null);
        ms.skipStartFire = false;
        const reward = Math.round(rank.reward * mult);
        return {
          type: 'missionComplete',
          rank: rank.rank,
          reward,
          nextIsFinale: ms.rankIndex >= def.ranks.length - 1,
        };
      }
      return {
        type: 'missionProgress',
        rank: rank.rank,
        progress: ms.progress,
        target: ms.target,
      };
    }

    // A fresh telescope scoop visit always clears any pending skipStartFire guard
    if (rank.ignoreStartFire && ev.kind === 'scoop' && ev.id === def.modeStartScoop) {
      ms.skipStartFire = false;
      return null;
    }

    if (rank.type === 'sequence' && rank.steps) {
      const step = rank.steps[ms.progress];
      if (!step || !step.match(ev)) return null;
    } else if (!rank.match(ev)) {
      return null;
    }

    // Ignore the telescope fire from the same scoop visit that started Atlas rank 4
    if (rank.ignoreStartFire && ms.skipStartFire && ev.kind === 'telescopeFire') {
      ms.skipStartFire = false;
      return null;
    }

    // Checklist mission (e.g., 2 steamer orbits + 1 date-line lane in any order)
    if (rank.type === 'checklist' && rank.checklist && typeof rank.checklistKey === 'function') {
      const key = rank.checklistKey(ev, ms.hitKeys);
      if (!key || !(key in rank.checklist)) return null;
      const done = ms.hitKeys.filter((k) => k === key).length;
      if (done >= rank.checklist[key]) return null;
      ms.hitKeys.push(key);
    }

    // Alternating / distinct-shot mission: ignore duplicate side or ramp id
    if (rank.type === 'alternate' && typeof rank.distinctKey === 'function') {
      const key = rank.distinctKey(ev);
      if (!key || ms.hitKeys.includes(key)) return null;
      ms.hitKeys.push(key);
    }

    // Alice: one upward pass hitting both Tea-Party Spinner and Cheshire's Branch counts as one mission event
    const upperPassSource = ms.tableId === 'alice' ? getAliceUpperPassSource(ev) : null;
    if (upperPassSource && ev.ballId != null) {
      const prev = ms.upperPassByBall && ms.upperPassByBall[ev.ballId];
      const now = ms.playTime || 0;
      if (
        prev &&
        prev.source !== upperPassSource &&
        now - prev.time >= 0 &&
        now - prev.time < ALICE_UPPER_PASS_WINDOW
      ) {
        return null;
      }
      if (!ms.upperPassByBall) ms.upperPassByBall = Object.create(null);
      ms.upperPassByBall[ev.ballId] = { source: upperPassSource, time: now };
    }

    ms.progress++;
    ms.hintTimer = 0;
    ms.hintActive = false;
    if (rank.refreshTimer && ms.mode === 'classic' && ms.progress < ms.target && rank.classicDuration != null) {
      ms.timer = rank.classicDuration;
    }

    if (
      rank.comboWindow > 0 &&
      ms.progress < ms.target &&
      ms.comboTimer === null &&
      !(rank.tieToShrink && ms.mode === 'calm') &&
      !(rank.classicComboOnly && ms.mode !== 'classic')
    ) {
      ms.comboTimer = rank.comboWindow;
    }

    if (ms.progress >= ms.target) {
      ms.completedRanks = Math.max(ms.completedRanks, rank.rank);
      ms.phase = 'readyStart';
      ms.timer = null;
      ms.comboTimer = null;
      ms.hitKeys = [];
      ms.upperPassByBall = Object.create(null);
      ms.skipStartFire = false;
      const reward = Math.round(rank.reward * mult);
      return {
        type: 'missionComplete',
        rank: rank.rank,
        reward,
        nextIsFinale: ms.rankIndex >= def.ranks.length - 1,
      };
    }
    return {
      type: 'missionProgress',
      rank: rank.rank,
      progress: ms.progress,
      target: ms.target,
    };
  }

  if (ms.phase === 'readyStart') {
    if (ev.kind !== 'scoop' || ev.id !== def.modeStartScoop) return null;
    ms.hintTimer = 0;
    ms.hintActive = false;
    if (ms.rankIndex < def.ranks.length - 1) {
      ms.rankIndex++;
      const next = def.ranks[ms.rankIndex];
      ms.phase = 'active';
      ms.progress = 0;
      ms.comboTimer = null;
      ms.hitKeys = [];
      ms.upperPassByBall = Object.create(null);
      ms.skipStartFire = !!next.ignoreStartFire;
      ms.target = next.target;
      ms.timer = ms.mode === 'classic' && next.classicDuration != null ? next.classicDuration : null;
      return {
        type: 'missionStart',
        rank: next.rank,
        titleKey: next.titleKey,
      };
    }
    // After Rank 5 -> start the calm, joyful Finale celebration mode!
    ms.phase = 'finale';
    ms.progress = 0;
    ms.comboTimer = null;
    ms.hitKeys = [];
    ms.skipStartFire = false;
    ms.finaleRunJackpots = 0;
    ms.finaleRunScore = 0;
    ms.finaleDuration = 0;
    ms.finaleStep = 0;
    ms.target = def.finale.calmMaxJackpots || FINALE_CALM_JACKPOTS;
    ms.timer = ms.mode === 'classic' ? (def.finale.classicDuration || FINALE_CLASSIC_DURATION) : null;
    return {
      type: 'finaleStart',
      cycle: ms.cycle,
      titleKey: def.finale.titleKey,
    };
  }

  if (ms.phase === 'finale') {
    const altSteps = def.finale.alternateSteps;
    if (altSteps && altSteps.length > 0) {
      const step = altSteps[(ms.finaleStep || 0) % altSteps.length];
      if (!step || !step.match(ev)) return null;
      ms.finaleStep = ((ms.finaleStep || 0) + 1) % altSteps.length;
    } else if (!def.finale.match(ev)) {
      return null;
    }
    ms.hintTimer = 0;
    ms.hintActive = false;
    const stepMult = finaleJackpotMultiplier(ms.finaleRunJackpots);
    const jackpot = Math.round(def.finale.jackpotBase * mult * stepMult);
    ms.finaleRunJackpots = (ms.finaleRunJackpots || 0) + 1;
    ms.finaleJackpots++;
    ms.finaleRunScore = (ms.finaleRunScore || 0) + jackpot;
    ms.progress = ms.finaleRunJackpots;

    const jackpotCount = ms.finaleRunJackpots;
    const nextMult = finaleJackpotMultiplier(jackpotCount);

    // Calm mode has no timers: finale ends after 6 jackpots (or when the ball drains)
    const maxCalm = def.finale.calmMaxJackpots || FINALE_CALM_JACKPOTS;
    let ended = null;
    if (ms.mode === 'calm' && jackpotCount >= maxCalm) {
      ended = endFinale(ms);
    }
    return {
      type: 'finaleJackpot',
      jackpot,
      jackpotCount,
      nextMult,
      ended,
      nextCycle: ended ? ended.nextCycle : ms.cycle,
    };
  }

  return null;
}
