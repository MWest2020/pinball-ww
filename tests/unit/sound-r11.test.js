// Round 11: sound options (Music / Effects / Mechanical only), routing over three buses,
// settings defaults + migration, reduced motion, iPhone audio session, and music lifecycle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  createAudio,
  soundRouting,
  MUSIC_LEVEL,
  FX_LEVEL,
  MAX_VOICES,
  MECH_VOICES,
} from '../../web/js/audio.js';
import { loadSettings, saveSettings } from '../../web/js/storage.js';

// ---------- fakes ----------
class FakeParam {
  constructor(v) {
    this.value = v;
    this.target = v;
  }
  setValueAtTime(v) {
    this.target = v;
  }
  linearRampToValueAtTime(v) {
    this.target = v;
  }
  exponentialRampToValueAtTime(v) {
    this.target = v;
  }
  setTargetAtTime(v) {
    this.target = v;
  }
  cancelScheduledValues() {}
}

function makeFakeAC() {
  class FakeAC {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = 4000;
      this.state = 'running';
      this.destination = { kind: 'destination', outs: [] };
      this.nodes = [];
      this.sources = []; // started oscillators and buffer sources, in order
      this.suspendCalls = 0;
      this.resumeCalls = 0;
      FakeAC.instances.push(this);
    }
    node(kind, extra) {
      const n = {
        kind,
        outs: [],
        connect(d) {
          this.outs.push(d);
          return d;
        },
        disconnect() {},
        ...extra,
      };
      this.nodes.push(n);
      return n;
    }
    createGain() {
      return this.node('gain', { gain: new FakeParam(1) });
    }
    createBiquadFilter() {
      return this.node('biquad', { type: 'lowpass', frequency: new FakeParam(1000), Q: new FakeParam(1) });
    }
    createDynamicsCompressor() {
      return this.node('compressor', {
        threshold: new FakeParam(0),
        knee: new FakeParam(0),
        ratio: new FakeParam(1),
        attack: new FakeParam(0),
        release: new FakeParam(0),
      });
    }
    createDelay() {
      return this.node('delay', { delayTime: new FakeParam(0) });
    }
    createBuffer(ch, len) {
      const data = new Float32Array(len);
      return { getChannelData: () => data };
    }
    createBufferSource() {
      const ac = this;
      return this.node('noise', {
        buffer: null,
        loop: false,
        start() {
          ac.sources.push(this);
        },
        stop() {},
      });
    }
    createOscillator() {
      const ac = this;
      return this.node('osc', {
        type: 'sine',
        frequency: new FakeParam(440),
        start(t) {
          this.startAt = t;
          ac.sources.push(this);
        },
        stop(t) {
          this.stopAt = t;
        },
      });
    }
    suspend() {
      this.state = 'suspended';
      this.suspendCalls++;
      return Promise.resolve();
    }
    resume() {
      this.state = 'running';
      this.resumeCalls++;
      return Promise.resolve();
    }
  }
  FakeAC.instances = [];
  return FakeAC;
}

function makeTimers() {
  const pending = new Map();
  let id = 0;
  const t = {
    calls: 0,
    cleared: 0,
    setTimeout(fn, ms) {
      t.calls++;
      assert.ok(ms >= 100, `music scheduler must not run per frame (got ${ms} ms)`);
      id++;
      pending.set(id, fn);
      return id;
    },
    clearTimeout(i) {
      t.cleared++;
      pending.delete(i);
    },
    runPending() {
      const fns = [...pending.values()];
      pending.clear();
      for (const fn of fns) fn();
    },
    get pendingCount() {
      return pending.size;
    },
  };
  return t;
}

function withWindow(FakeAC, fn) {
  const orig = globalThis.window;
  globalThis.window = { AudioContext: FakeAC };
  try {
    return fn();
  } finally {
    globalThis.window = orig;
  }
}

// The three buses are the gain nodes that feed the master gain (the first gain made).
function busesOf(ac) {
  const master = ac.nodes.find((n) => n.kind === 'gain');
  return ac.nodes.filter((n) => n.kind === 'gain' && n.outs.includes(master));
}

function busOf(node, buses) {
  const seen = new Set();
  const queue = [node];
  while (queue.length) {
    const n = queue.shift();
    if (!n || seen.has(n)) continue;
    seen.add(n);
    if (buses.includes(n)) return n;
    for (const o of n.outs || []) queue.push(o);
  }
  return null;
}

function newSources(ac, from) {
  return ac.sources.slice(from);
}

function setup(opts = {}) {
  const FakeAC = makeFakeAC();
  const timers = makeTimers();
  const nav = opts.nav !== undefined ? opts.nav : null;
  const audio = withWindow(FakeAC, () => {
    const a = createAudio(opts.enabled !== undefined ? opts.enabled : true, {
      music: opts.music,
      effects: opts.effects,
      mechOnly: opts.mechOnly,
      reducedMotion: opts.reducedMotion,
      nav,
      setTimeout: timers.setTimeout,
      clearTimeout: timers.clearTimeout,
    });
    a.unlock();
    return a;
  });
  const ac = FakeAC.instances[0];
  return { audio, ac, timers, FakeAC };
}

// Find the mechanical bus by playing a flipper clack (purely mechanical) and the fx bus by a chime.
function identifyBuses(audio, ac, FakeAC) {
  const buses = busesOf(ac);
  assert.equal(buses.length, 3, 'master must be fed by exactly three buses (music, fx, mech)');
  let from = ac.sources.length;
  withWindow(FakeAC, () => audio.handleEvents([{ kind: 'flip' }]));
  const mechBus = busOf(newSources(ac, from)[0], buses);
  assert.ok(mechBus, 'flip must route to a bus');
  return { buses, mechBus };
}

const MECH_EVENTS = [
  { kind: 'flip' },
  { kind: 'flipHit' },
  { kind: 'bumper', index: 1 },
  { kind: 'sling' },
  { kind: 'wall', v: 900 },
  { kind: 'post', v: 700 },
  { kind: 'clack' },
  { kind: 'dropTarget' },
  { kind: 'scoop' },
  { kind: 'scoopEject' },
  { kind: 'spinnerTick' },
  { kind: 'launch' },
  { kind: 'drain', calm: true },
];
const FX_ONLY_EVENTS = [
  { kind: 'chime', step: 3 },
  { kind: 'jackpot' },
  { kind: 'multiballStart' },
  { kind: 'ramp' },
  { kind: 'orbit' },
  { kind: 'steamWhistle' },
  { kind: 'shipBell' },
  { kind: 'garden' },
  { kind: 'miniBoardExit', reason: 'complete' },
];

// ---------- tests ----------
test('soundRouting: master overrides all, Mechanical only mutes music + effects, mechanical always with sound', () => {
  assert.deepEqual(soundRouting({ sound: true, music: true, effects: true, mechOnly: false }), {
    mechanical: true,
    effects: true,
    music: true,
  });
  assert.deepEqual(soundRouting({ sound: true, music: true, effects: true, mechOnly: true }), {
    mechanical: true,
    effects: false,
    music: false,
  });
  assert.deepEqual(soundRouting({ sound: false, music: true, effects: true, mechOnly: false }), {
    mechanical: false,
    effects: false,
    music: false,
  });
  assert.deepEqual(soundRouting({ sound: true, music: false, effects: false, mechOnly: false }), {
    mechanical: true,
    effects: false,
    music: false,
  });
});

test('default routing: mechanical sounds on the mech bus (with filtered noise), melodic effects on a different bus', () => {
  const { audio, ac, FakeAC } = setup();
  const { buses, mechBus } = identifyBuses(audio, ac, FakeAC);

  // Mechanical sounds are built from filtered noise bursts, not only tonal boops
  let from = ac.sources.length;
  withWindow(FakeAC, () => audio.handleEvents([{ kind: 'flip' }]));
  const flipSources = newSources(ac, from);
  assert.ok(flipSources.some((s) => s.kind === 'noise'), 'flip clack must include a noise transient');
  assert.ok(flipSources.every((s) => busOf(s, buses) === mechBus));

  from = ac.sources.length;
  withWindow(FakeAC, () => audio.handleEvents([{ kind: 'chime', step: 2 }]));
  const chime = newSources(ac, from);
  assert.ok(chime.length > 0, 'chime must play with effects on');
  const fxBus = busOf(chime[0], buses);
  assert.ok(fxBus && fxBus !== mechBus, 'chimes must route to the effects bus, not the mechanical bus');

  // Bumper = mechanical layer + melodic table-voice layer when effects are on
  from = ac.sources.length;
  withWindow(FakeAC, () => audio.handleEvents([{ kind: 'bumper', index: 0 }]));
  const bumper = newSources(ac, from).map((s) => busOf(s, buses));
  assert.ok(bumper.includes(mechBus) && bumper.includes(fxBus));
  const st = audio.getStats();
  assert.ok(st.mech > 0 && st.fx > 0);
});

test('Mechanical only: no effect or music voices start, every voice is mechanical', () => {
  const { audio, ac, timers, FakeAC } = setup({ mechOnly: true, music: true, effects: true });
  const { buses, mechBus } = identifyBuses(audio, ac, FakeAC);

  withWindow(FakeAC, () => audio.setPlaying(true));
  assert.equal(audio.isMusicRunning(), false, 'music must not run with Mechanical only');
  assert.equal(timers.calls, 0, 'music scheduler must never start with Mechanical only');

  const from = ac.sources.length;
  ac.currentTime = 10; // free all voice slots
  withWindow(FakeAC, () => audio.handleEvents([...MECH_EVENTS, ...FX_ONLY_EVENTS]));
  const started = newSources(ac, from);
  assert.ok(started.length > 10, 'mechanical sounds must still play');
  for (const s of started) {
    assert.equal(busOf(s, buses), mechBus, 'every voice must be on the mechanical bus');
  }
  const st = audio.getStats();
  assert.equal(st.fx, 0, 'no effect voices with Mechanical only');
  assert.equal(st.music, 0, 'no music voices with Mechanical only');

  // Only effect events: nothing at all
  const from2 = ac.sources.length;
  ac.currentTime = 20;
  withWindow(FakeAC, () => audio.handleEvents(FX_ONLY_EVENTS));
  assert.equal(newSources(ac, from2).length, 0);

  // Turning Mechanical only off restores the previous Music/Effects values
  withWindow(FakeAC, () => audio.setMechOnly(false));
  assert.equal(audio.isMusicRunning(), true, 'music returns when Mechanical only is turned off');
  const from3 = ac.sources.length;
  ac.currentTime = 30;
  withWindow(FakeAC, () => audio.handleEvents([{ kind: 'chime', step: 1 }]));
  assert.ok(newSources(ac, from3).length > 0, 'effects return when Mechanical only is turned off');
});

test('Effects off: no chimes, fanfares or story sounds, but mechanical sounds play', () => {
  const { audio, ac, FakeAC } = setup({ effects: false });
  const { buses, mechBus } = identifyBuses(audio, ac, FakeAC);

  let from = ac.sources.length;
  withWindow(FakeAC, () => audio.handleEvents(FX_ONLY_EVENTS));
  assert.equal(newSources(ac, from).length, 0, 'no effect voices when Effects is off');

  from = ac.sources.length;
  ac.currentTime = 5;
  withWindow(FakeAC, () => audio.handleEvents(MECH_EVENTS));
  const mech = newSources(ac, from);
  assert.ok(mech.length > 10, 'mechanical sounds must play with Effects off');
  assert.ok(mech.every((s) => busOf(s, buses) === mechBus));
  assert.equal(audio.getStats().fx, 0);

  withWindow(FakeAC, () => audio.setEffects(true));
  from = ac.sources.length;
  ac.currentTime = 9;
  withWindow(FakeAC, () => audio.handleEvents([{ kind: 'jackpot' }]));
  assert.ok(newSources(ac, from).length > 0, 'effects play again once turned on');
});

test('Music off: the scheduler never starts; on: it runs on its own quiet bus with a slow timer', () => {
  const { audio, ac, timers, FakeAC } = setup({ music: false });
  const { buses, mechBus } = identifyBuses(audio, ac, FakeAC);

  withWindow(FakeAC, () => audio.setPlaying(true));
  timers.runPending();
  assert.equal(audio.isMusicRunning(), false);
  assert.equal(timers.calls, 0, 'scheduler must never start with Music off');
  assert.equal(audio.getStats().music, 0);

  withWindow(FakeAC, () => audio.setMusic(true));
  assert.equal(audio.isMusicRunning(), true);
  assert.equal(timers.calls, 1, 'one lookahead timer, not per frame');
  const musicVoices = ac.sources.filter((s) => busOf(s, buses) && busOf(s, buses) !== mechBus);
  assert.ok(audio.getStats().music >= 6, 'a pad chord is scheduled straight away');
  const musicBus = busOf(musicVoices[musicVoices.length - 1], buses);
  assert.notEqual(musicBus, mechBus);
  assert.equal(musicBus.gain.target, MUSIC_LEVEL, 'music fades in to its quiet level');

  // The scheduler keeps itself going at its slow rate
  ac.currentTime = 1.0;
  timers.runPending();
  assert.equal(timers.calls, 2);
});

test('music is clearly quieter than effects (about -18 to -26 dB)', () => {
  const db = 20 * Math.log10(MUSIC_LEVEL / FX_LEVEL);
  assert.ok(db <= -18 && db >= -26, `music bus at ${db.toFixed(1)} dB relative to effects`);
});

test('music stops on pause, game over / menu, sound off and a hidden tab; resumes only while playing', () => {
  const { audio, ac, timers, FakeAC } = setup({ music: true });
  const buses = busesOf(ac);

  // Not in a game yet: no music
  assert.equal(audio.isMusicRunning(), false);
  withWindow(FakeAC, () => audio.setPlaying(true));
  assert.equal(audio.isMusicRunning(), true);
  const musicBus = buses.find((b) => b.gain.target === MUSIC_LEVEL);
  assert.ok(musicBus, 'music bus faded in');

  // Pause (or game over / menu: main.js passes playing=false for all of them)
  withWindow(FakeAC, () => audio.setPlaying(false));
  assert.equal(audio.isMusicRunning(), false, 'music stops on pause');
  assert.equal(timers.pendingCount, 0, 'scheduler timer cleared');
  assert.equal(musicBus.gain.target, 0, 'music fades out');

  // Back to play, then the tab is hidden
  withWindow(FakeAC, () => audio.setPlaying(true));
  assert.equal(audio.isMusicRunning(), true);
  withWindow(FakeAC, () => audio.setHidden(true));
  assert.equal(audio.isMusicRunning(), false, 'music stops when hidden');
  assert.equal(ac.suspendCalls, 1, 'AudioContext suspended when hidden');
  assert.equal(ac.state, 'suspended');

  // Hidden: no sounds start, nothing resumes the context
  const from = ac.sources.length;
  withWindow(FakeAC, () => audio.handleEvents([{ kind: 'bumper', index: 0 }]));
  assert.equal(ac.sources.length, from, 'nothing plays while hidden');
  assert.equal(ac.state, 'suspended');

  // Visible again while the game is in play: resume + music
  const resumes = ac.resumeCalls;
  withWindow(FakeAC, () => audio.setHidden(false));
  assert.ok(ac.resumeCalls > resumes, 'context resumes when visible and a game is playing');
  assert.equal(audio.isMusicRunning(), true);

  // Hidden, then the game was paused meanwhile: visible again must not resume
  withWindow(FakeAC, () => audio.setHidden(true));
  withWindow(FakeAC, () => audio.setPlaying(false));
  const resumes2 = ac.resumeCalls;
  withWindow(FakeAC, () => audio.setHidden(false));
  assert.equal(ac.resumeCalls, resumes2, 'no resume when no game is in play');
  assert.equal(ac.state, 'suspended');
  assert.equal(audio.isMusicRunning(), false);

  // Master sound off overrides music
  withWindow(FakeAC, () => audio.setPlaying(true));
  assert.equal(audio.isMusicRunning(), true);
  withWindow(FakeAC, () => audio.setEnabled(false));
  assert.equal(audio.isMusicRunning(), false, 'master Sound off stops the music');
  withWindow(FakeAC, () => audio.setEnabled(true));
  assert.equal(audio.isMusicRunning(), true);
});

test('music waits for the first user gesture (autoplay rule)', () => {
  const FakeAC = makeFakeAC();
  const timers = makeTimers();
  const audio = withWindow(FakeAC, () =>
    createAudio(true, { music: true, nav: null, setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout }),
  );
  withWindow(FakeAC, () => audio.setPlaying(true));
  assert.equal(audio.isMusicRunning(), false);
  assert.equal(FakeAC.instances.length, 0, 'no AudioContext before a gesture');
  withWindow(FakeAC, () => audio.unlock());
  assert.equal(audio.isMusicRunning(), true);
});

function runMusic(opts, seconds) {
  const { audio, ac, timers, FakeAC } = setup({ music: true, ...opts });
  const buses = busesOf(ac);
  withWindow(FakeAC, () => audio.setTable(opts.table || 'lantern'));
  withWindow(FakeAC, () => audio.setPlaying(true));
  for (let t = 0; t < seconds; t += 0.4) {
    ac.currentTime = t;
    timers.runPending();
  }
  const mech = (() => {
    // the rolling rumble sits on the mechanical bus
    const loop = ac.nodes.find((n) => n.kind === 'noise' && n.loop);
    return busOf(loop, buses);
  })();
  const music = ac.sources.filter((s) => {
    const b = busOf(s, buses);
    return b && b !== mech && b.gain.target === MUSIC_LEVEL;
  });
  // A voice's own gain feeds either the pad filter (biquad) or the melody input (gain)
  const melody = music.filter((s) => s.outs[0].outs[0].kind === 'gain');
  const pads = music.filter((s) => s.outs[0].outs[0].kind === 'biquad');
  return { audio, music, melody, pads };
}

test('reduced motion: music is pad-only (no rhythmic melody); full motion has a sparse melody', () => {
  const calm = runMusic({ reducedMotion: true }, 40);
  assert.ok(calm.pads.length >= 20, `pads keep playing (${calm.pads.length})`);
  assert.equal(calm.melody.length, 0, 'no melody notes under reduced motion');

  const full = runMusic({ reducedMotion: false }, 40);
  assert.ok(full.melody.length >= 3, `a sparse melody plays (${full.melody.length})`);
  assert.ok(full.melody.length <= 40, 'the melody stays sparse');

  // Each table has its own mood: different pad pitches per table
  const firstPadFreq = (table) => {
    const r = runMusic({ table, reducedMotion: true }, 2);
    return r.pads[0].frequency.target;
  };
  const freqs = new Set(['lantern', 'tide', 'atlas', 'alice', 'moby', 'eighty'].map(firstPadFreq));
  assert.equal(freqs.size, 6, 'six tables, six moods');
});

test('reduced motion sets the Music default to off in main.js (player can still turn it on)', () => {
  const src = readFileSync(new URL('../../web/js/main.js', import.meta.url), 'utf8');
  assert.match(src, /prefers-reduced-motion: reduce/);
  assert.match(src, /loadSettings\(\{[^}]*music: !reducedAtStart/, 'music default follows reduced motion');
  assert.match(src, /audio\.setReducedMotion\(/);
  assert.match(src, /audio\.setHidden\(document\.hidden\)/, 'visibilitychange suspends audio');
  assert.match(src, /addListener\('pause'[\s\S]*?audio\.setHidden\(true\)/, 'Capacitor pause suspends audio');
});

test('iPhone audio session: set to ambient when available, harmless when not', () => {
  const session = { type: 'auto' };
  const FakeAC = makeFakeAC();
  withWindow(FakeAC, () => createAudio(true, { nav: { audioSession: session } }));
  assert.equal(session.type, 'ambient');
  assert.doesNotThrow(() => withWindow(FakeAC, () => createAudio(true, { nav: {} })));
  assert.doesNotThrow(() => withWindow(FakeAC, () => createAudio(true, { nav: null })));
});

test('voice cap: a burst of overlapping hits never starts more than MAX_VOICES voices', () => {
  const { audio, ac, FakeAC } = setup({});
  const before = ac.sources.length; // the persistent rolling source
  const burst = [];
  for (let i = 0; i < 120; i++) burst.push({ kind: 'bumper', index: i });
  withWindow(FakeAC, () => audio.handleEvents(burst));
  assert.ok(ac.sources.length - before <= MAX_VOICES, `started ${ac.sources.length - before}`);
  assert.ok(audio.getStats().skipped > 0);
  assert.ok(
    ac.nodes.some((n) => n.kind === 'compressor'),
    'a gentle compressor guards the master against clipping',
  );
  // One noise buffer and one rolling buffer, never one per hit
  const loops = ac.nodes.filter((n) => n.kind === 'noise' && n.loop);
  assert.equal(loops.length, 1, 'exactly one persistent rolling source');
});

test('rolling rumble follows ball speed and goes quiet when not playing', () => {
  const { audio, ac, FakeAC } = setup({ music: false });
  const loop = ac.nodes.find((n) => n.kind === 'noise' && n.loop);
  const flt = loop.outs[0];
  const g = flt.outs[0];
  const world = { balls: [{ vx: 900, vy: -600 }], plungerBall: null };
  withWindow(FakeAC, () => audio.setPlaying(true));
  for (let i = 0; i < 4; i++) audio.updateRolling(world);
  const fast = g.gain.target;
  assert.ok(fast > 0, 'a moving ball rolls');
  world.balls[0].vx = 100;
  world.balls[0].vy = 0;
  for (let i = 0; i < 4; i++) audio.updateRolling(world);
  assert.ok(g.gain.target < fast, 'slower ball, quieter roll');
  world.balls[0].vx = 1200;
  for (let i = 0; i < 4; i++) audio.updateRolling(world);
  withWindow(FakeAC, () => audio.setPlaying(false));
  assert.equal(g.gain.target, 0, 'roll silent on pause');
  // ball on the plunger does not roll
  withWindow(FakeAC, () => audio.setPlaying(true));
  const b = { vx: 0, vy: 0 };
  for (let i = 0; i < 4; i++) audio.updateRolling({ balls: [b], plungerBall: b });
  assert.equal(g.gain.target, 0);
});

test('older fake AudioContexts without createBufferSource / suspend / setTargetAtTime are tolerated', () => {
  let oscStarts = 0;
  class MinimalAC {
    constructor() {
      this.currentTime = 0;
      this.sampleRate = 44100;
      this.state = 'running';
      this.destination = {};
    }
    createGain() {
      return {
        gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
    createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: { value: 1000, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} },
        Q: { value: 1 },
        connect() {},
      };
    }
    createBuffer(ch, len) {
      return { getChannelData: () => new Float32Array(len) };
    }
    createOscillator() {
      return {
        type: 'sine',
        frequency: { value: 440, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
        connect() {},
        start() {
          oscStarts++;
        },
        stop() {},
      };
    }
  }
  const timers = makeTimers();
  withWindow(MinimalAC, () => {
    const a = createAudio(true, { nav: null, setTimeout: timers.setTimeout, clearTimeout: timers.clearTimeout });
    a.unlock();
    a.handleEvents([...MECH_EVENTS, ...FX_ONLY_EVENTS]);
    assert.ok(oscStarts > 0);
    a.setPlaying(true);
    timers.runPending();
    for (let i = 0; i < 8; i++) a.updateRolling({ balls: [{ vx: 800, vy: 0 }] });
    a.setEnabled(false);
    a.setEnabled(true);
    a.setHidden(true);
    a.setHidden(false);
    a.setPlaying(false);
  });
});

test('busy multiball: mechanical voices cannot take the slots reserved for jackpots and fanfares', () => {
  const { audio, ac, FakeAC } = setup({ music: false });
  const buses = busesOf(ac);
  const burst = [];
  for (let i = 0; i < 80; i++) burst.push({ kind: 'wall', v: 1500 }, { kind: 'flip' }, { kind: 'clack' });
  withWindow(FakeAC, () => {
    for (let i = 0; i < 10; i++) audio.handleEvents(burst.slice(i * 24, i * 24 + 24));
  });
  assert.ok(audio.getStats().mech <= MECH_VOICES, 'mechanical voices stay inside their share');
  const from = ac.sources.length;
  withWindow(FakeAC, () => audio.handleEvents([{ kind: 'jackpot' }, { kind: 'multiballStart' }]));
  const fx = newSources(ac, from);
  assert.ok(fx.length >= MAX_VOICES - MECH_VOICES, `jackpot + fanfare still play (${fx.length} voices)`);
  assert.ok(fx.every((s) => busOf(s, buses) !== busOf(ac.nodes.find((n) => n.kind === 'noise' && n.loop), buses)));
});

test('master Sound off suspends the AudioContext; on again resumes only while a game is in play', () => {
  const { audio, ac, FakeAC } = setup({ music: true });
  withWindow(FakeAC, () => audio.setEnabled(false));
  assert.equal(ac.state, 'suspended', 'sound off suspends the context (echo loop + rolling stop)');
  const r0 = ac.resumeCalls;
  withWindow(FakeAC, () => audio.setEnabled(true));
  assert.equal(ac.resumeCalls, r0, 'no resume in the menu');
  assert.equal(ac.state, 'suspended');
  withWindow(FakeAC, () => audio.setPlaying(true));
  assert.equal(ac.state, 'running', 'a game in play resumes it');
  withWindow(FakeAC, () => audio.setEnabled(false));
  withWindow(FakeAC, () => audio.setEnabled(true));
  assert.equal(ac.state, 'running');
  assert.equal(audio.isMusicRunning(), true);
});

test('main.js: any card (pause, settings, game over) and going to the background stop play audio at once', () => {
  const src = readFileSync(new URL('../../web/js/main.js', import.meta.url), 'utf8');
  assert.match(src, /function openModal\([^)]*\) \{[\s\S]*?audio\.setPlaying\(false\)[\s\S]*?\n\}/);
  assert.match(src, /if \(document\.hidden\) audio\.setPlaying\(false\);\s*audio\.setHidden\(document\.hidden\)/);
  assert.match(src, /addListener\('pause'[\s\S]*?audio\.setPlaying\(false\);\s*audio\.setHidden\(true\)/);
  // Sound off disables the three sub-rows
  assert.match(src, /btn\.disabled = mech \|\| soundOff/);
  assert.match(src, /els\.btnMechOn\.disabled = soundOff/);
});

// ---------- settings ----------
function withStorage(initial, fn) {
  const store = new Map();
  if (initial !== undefined) store.set('pinball_ww_settings_v1', JSON.stringify(initial));
  const orig = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  try {
    return fn(store);
  } finally {
    if (orig === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = orig;
  }
}

test('settings: fresh install defaults (Music on, Effects on, Mechanical only off)', () => {
  withStorage(undefined, () => {
    const s = loadSettings({ vibration: false, music: true });
    assert.equal(s.sound, true);
    assert.equal(s.music, true);
    assert.equal(s.effects, true);
    assert.equal(s.mechOnly, false);
    // No defaults passed at all: same answer
    const s2 = loadSettings();
    assert.equal(s2.music, true);
    assert.equal(s2.effects, true);
    assert.equal(s2.mechOnly, false);
  });
});

test('settings: reduced motion makes Music default to off', () => {
  withStorage(undefined, () => {
    const s = loadSettings({ vibration: false, music: false });
    assert.equal(s.music, false);
    assert.equal(s.effects, true);
  });
  // ...but an explicit saved choice wins
  withStorage({ music: true }, () => {
    assert.equal(loadSettings({ music: false }).music, true);
  });
});

test('settings: old saves without the new keys migrate with defaults and keep their own values', () => {
  withStorage({ lang: 'nl', mode: 'classic', sound: false, vibration: true }, (store) => {
    const s = loadSettings({ vibration: false, music: true });
    assert.equal(s.lang, 'nl');
    assert.equal(s.mode, 'classic');
    assert.equal(s.sound, false);
    assert.equal(s.vibration, true);
    assert.equal(s.music, true);
    assert.equal(s.effects, true);
    assert.equal(s.mechOnly, false);

    // Round trip persists the new keys
    saveSettings({ ...s, music: false, effects: false, mechOnly: true });
    const saved = JSON.parse(store.get('pinball_ww_settings_v1'));
    assert.equal(saved.music, false);
    assert.equal(saved.effects, false);
    assert.equal(saved.mechOnly, true);
    const back = loadSettings({ music: true });
    assert.equal(back.music, false);
    assert.equal(back.effects, false);
    assert.equal(back.mechOnly, true);
  });
  // Garbage values fall back to defaults
  withStorage({ music: 'yes', effects: 1, mechOnly: null }, () => {
    const s = loadSettings({ music: true });
    assert.equal(s.music, true);
    assert.equal(s.effects, true);
    assert.equal(s.mechOnly, false);
  });
});

test('settings UI: Music, Effects and Mechanical only rows exist with en + nl labels', async () => {
  const html = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8');
  for (const id of ['btn-music-on', 'btn-music-off', 'btn-effects-on', 'btn-effects-off', 'btn-mech-on', 'btn-mech-off']) {
    assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
  }
  const { t } = await import('../../web/js/i18n.js');
  assert.equal(t('nl', 'settings.music'), 'Muziek');
  assert.equal(t('nl', 'settings.effects'), 'Effecten');
  assert.equal(t('en', 'settings.mechOnly'), 'Mechanical only');
  assert.ok(t('nl', 'settings.mechOnly').length > 0);
});
