// Synthesised Web Audio sound engine (no audio files, no samples, quiet warm mix, nothing shrill).
// Everything you hear is made here at run time from oscillators and one-off noise buffers.
//
// Three gain buses feed the master (master -> table lowpass -> gentle compressor -> speakers):
//   - mechBus:  realistic machine sounds (flipper solenoid, pop bumper, slingshot, rubber and
//               wall hits, drop targets, saucer kick, spinner, plunger, rolling ball, drain).
//   - fxBus:    melodic game sounds (chimes, fanfares, jackpot, story moments, the table-voiced
//               melodic layer on hits). Off when Effects is off or Mechanical only is on.
//   - musicBus: calm generative ambient per table (slow pad chords + a sparse melody from the
//               table's own chimeNotes). Only while a game is in play; about 18-22 dB under a chime.
// The master Sound switch overrides all three.
// Flipper mechanical click is intentionally quieter than ball hits.
// Starts suspended until the first user gesture (browser autoplay rule).
// Reduced motion: Music defaults to off (main.js) and, when on, is pad-only (no rhythmic melody).
// No sound ever drives a visual (no audio-reactive visuals).

const TABLE_VOICES = Object.freeze({
  lantern: Object.freeze({
    lpFreq: 3700,
    chimeNotes: [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5], // warm C pentatonic
    chimeType: 'sine',
    chimeHarmonic: 1.5,
    bumperBase: 158,
    bumperStep: 26,
    bumperType: 'sine',
    bumperOver: 'triangle',
    slingFreq: 230,
    targetFreq: 640,
    targetType: 'sine',
    dropFreq: 410,
    fanfare: [392.0, 523.25, 659.25, 783.99, 1046.5],
  }),
  tide: Object.freeze({
    lpFreq: 3100,
    chimeNotes: [587.33, 659.25, 783.99, 880.0, 987.77, 1174.66], // D pentatonic sea-glass
    chimeType: 'sine',
    chimeHarmonic: 2.0,
    bumperBase: 136,
    bumperStep: 22,
    bumperType: 'sine',
    bumperOver: 'sine',
    slingFreq: 196,
    targetFreq: 587,
    targetType: 'sine',
    dropFreq: 350,
    fanfare: [440.0, 587.33, 783.99, 880.0, 1174.66],
  }),
  atlas: Object.freeze({
    lpFreq: 4500,
    chimeNotes: [659.25, 739.99, 830.61, 987.77, 1108.73, 1318.51], // E major/celesta brass
    chimeType: 'triangle',
    chimeHarmonic: 2.0,
    bumperBase: 192,
    bumperStep: 32,
    bumperType: 'triangle',
    bumperOver: 'sine',
    slingFreq: 275,
    targetFreq: 784,
    targetType: 'triangle',
    dropFreq: 470,
    fanfare: [493.88, 659.25, 830.61, 987.77, 1318.51],
  }),
  alice: Object.freeze({
    lpFreq: 4100,
    chimeNotes: [698.46, 783.99, 880.0, 1046.5, 1174.66, 1396.91], // gentle F major music-box / celesta
    chimeType: 'sine',
    chimeHarmonic: 2.0,
    bumperBase: 220,
    bumperStep: 28,
    bumperType: 'sine',
    bumperOver: 'triangle',
    slingFreq: 256,
    targetFreq: 880,
    targetType: 'sine',
    dropFreq: 523,
    fanfare: [523.25, 698.46, 880.0, 1046.5, 1396.91],
  }),
  moby: Object.freeze({
    lpFreq: 3150,
    chimeNotes: [293.66, 349.23, 392.0, 440.0, 523.25, 587.33], // warm nautical D Dorian / sea-shanty
    chimeType: 'triangle',
    chimeHarmonic: 1.5,
    bumperBase: 128,
    bumperStep: 20,
    bumperType: 'sine',
    bumperOver: 'sine',
    slingFreq: 184,
    targetFreq: 523.25,
    targetType: 'triangle',
    dropFreq: 330,
    fanfare: [293.66, 349.23, 440.0, 523.25, 587.33],
  }),
  eighty: Object.freeze({
    lpFreq: 3650,
    chimeNotes: [466.16, 523.25, 587.33, 698.46, 783.99, 932.33], // warm Victorian brass Bb major
    chimeType: 'triangle',
    chimeHarmonic: 1.5,
    bumperBase: 164,
    bumperStep: 24,
    bumperType: 'sine',
    bumperOver: 'triangle',
    slingFreq: 218,
    targetFreq: 587.33,
    targetType: 'triangle',
    dropFreq: 392,
    fanfare: [466.16, 587.33, 698.46, 783.99, 932.33],
  }),
});

// Generative ambient mood per table. Chords and melody use indices into that table's chimeNotes,
// so every table keeps its own scale (pentatonic, Dorian, major) and its own colour.
const MUSIC_MOODS = Object.freeze({
  lantern: Object.freeze({
    chordDur: 8.0, padType: 'triangle', padCut: 820, padDiv: 4, bassDiv: 8, melDiv: 2,
    beat: 1.6, density: 0.34,
    prog: [[0, 2, 4], [3, 5, 1], [1, 3, 5], [4, 0, 2]],
  }),
  tide: Object.freeze({
    chordDur: 10.0, padType: 'sine', padCut: 700, padDiv: 4, bassDiv: 8, melDiv: 2,
    beat: 2.0, density: 0.28,
    prog: [[0, 2, 4], [2, 4, 0], [1, 3, 5], [3, 5, 1]],
  }),
  atlas: Object.freeze({
    chordDur: 9.0, padType: 'triangle', padCut: 980, padDiv: 4, bassDiv: 8, melDiv: 2,
    beat: 1.4, density: 0.32,
    prog: [[0, 2, 4], [3, 5, 1], [5, 1, 3], [2, 4, 0]],
  }),
  alice: Object.freeze({
    chordDur: 8.0, padType: 'sine', padCut: 900, padDiv: 4, bassDiv: 8, melDiv: 2,
    beat: 1.2, density: 0.38,
    prog: [[0, 2, 4], [1, 3, 5], [4, 0, 2], [3, 5, 1]],
  }),
  moby: Object.freeze({
    chordDur: 11.0, padType: 'triangle', padCut: 640, padDiv: 2, bassDiv: 4, melDiv: 1,
    beat: 2.2, density: 0.24,
    prog: [[0, 2, 4], [3, 5, 1], [0, 3, 5], [2, 4, 0]],
  }),
  eighty: Object.freeze({
    chordDur: 8.0, padType: 'triangle', padCut: 860, padDiv: 4, bassDiv: 8, melDiv: 2,
    beat: 1.5, density: 0.32,
    prog: [[0, 2, 4], [3, 5, 1], [1, 3, 5], [0, 3, 4]],
  }),
});

export const MASTER_LEVEL = 0.28;
export const FX_LEVEL = 1.0;
export const MECH_LEVEL = 1.0;
// Music bus about -23 dB under the effects bus, and music voices are softer than effect voices.
// Rendered offline in Chromium: the music sits about -18 dB (RMS) / -22 dB (peak) under one chime.
export const MUSIC_LEVEL = 0.07;
export const MAX_VOICES = 44; // simultaneous effect + mechanical voices (music has its own few)
// Mechanical voices may use at most this many slots, so at least 14 stay free for jackpots and
// fanfares in a busy multiball. Effects may use any slot.
export const MECH_VOICES = 30;
const LAYER = 0.6; // melodic table-voice layer on hits, under the mechanical layer
const PAD_PEAK = 0.06;
const BASS_PEAK = 0.07;
const MEL_PEAK = 0.13;
const MUSIC_LOOKAHEAD = 1.5; // seconds of music scheduled ahead
const MUSIC_TICK_MS = 400; // scheduler wake-up (2.5 Hz, never per frame)
const MUSIC_SLOTS = 32;
const ROLL_MAX = 0.085;

/** Pure: which buses are audible for a settings object { sound, music, effects, mechOnly }. */
export function soundRouting(s) {
  const sound = !!(s && s.sound);
  const mechOnly = !!(s && s.mechOnly);
  return {
    mechanical: sound,
    effects: sound && !mechOnly && !!(s && s.effects),
    music: sound && !mechOnly && !!(s && s.music),
  };
}

function setParam(p, v, t, tc) {
  if (!p) return;
  if (typeof p.cancelScheduledValues === 'function') p.cancelScheduledValues(t);
  if (typeof p.setTargetAtTime === 'function') p.setTargetAtTime(v, t, tc);
  else p.value = v;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createAudio(initialEnabled = true, opts = {}) {
  const o = opts || {};
  let ctx = null;
  let master = null;
  let masterLp = null;
  let comp = null;
  let fxBus = null;
  let mechBus = null;
  let musicBus = null;
  let noiseBuf = null;
  let rollBuf = null;
  let rollSrc = null;
  let rollFlt = null;
  let rollGain = null;
  let enabled = !!initialEnabled;
  let unlocked = false;
  let currentTable = 'lantern';
  let musicOn = o.music !== undefined ? !!o.music : true;
  let effectsOn = o.effects !== undefined ? !!o.effects : true;
  let mechOnly = !!o.mechOnly;
  let reducedMotion = !!o.reducedMotion;
  let playing = false;
  let hidden = false;

  const setTimer =
    o.setTimeout || ((fn, ms) => (typeof setTimeout === 'function' ? setTimeout(fn, ms) : null));
  const clearTimer =
    o.clearTimeout || ((id) => (typeof clearTimeout === 'function' ? clearTimeout(id) : undefined));
  const nav = o.nav !== undefined ? o.nav : typeof navigator !== 'undefined' ? navigator : null;

  const voiceEnds = new Float64Array(MAX_VOICES);
  const stats = { music: 0, fx: 0, mech: 0, skipped: 0 };

  // Music scheduler state
  let musicRunning = false;
  let musicTimer = null;
  let padFlt = null;
  let melIn = null;
  let nextChordAt = 0;
  let nextNoteAt = 0;
  let chordIdx = 0;
  let melIdx = 2;
  let rng = mulberry32(1);
  const musicOscs = new Array(MUSIC_SLOTS).fill(null);
  const musicEnds = new Float64Array(MUSIC_SLOTS);
  let musicSlot = 0;

  // Rolling-rumble throttle
  let rollFrame = 0;
  let rollLast = -1;

  // iPhone: the ring/silent switch mutes us and we never interrupt other apps' audio.
  function applyAudioSession() {
    try {
      if (nav && nav.audioSession && nav.audioSession.type !== 'ambient') {
        nav.audioSession.type = 'ambient';
      }
    } catch {
      // not supported here
    }
  }
  applyAudioSession();

  function voice() {
    return TABLE_VOICES[currentTable] || TABLE_VOICES.lantern;
  }

  function mood() {
    return MUSIC_MOODS[currentTable] || MUSIC_MOODS.lantern;
  }

  function fxAllowed() {
    return effectsOn && !mechOnly;
  }

  function ensureContext() {
    if (!enabled || hidden) return null;
    if (!ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      applyAudioSession();
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = MASTER_LEVEL;

      masterLp = ctx.createBiquadFilter();
      masterLp.type = 'lowpass';
      masterLp.frequency.value = voice().lpFreq;
      masterLp.Q.value = 0.7;

      master.connect(masterLp);
      if (typeof ctx.createDynamicsCompressor === 'function') {
        // Safety limiter only: many overlapping hits never clip. Threshold near 0 dBFS so normal play
        // is untouched (a lower threshold brings in the compressor's automatic makeup gain, which
        // flattens the hits and lifts the music).
        comp = ctx.createDynamicsCompressor();
        if (comp.threshold) comp.threshold.value = -4;
        if (comp.knee) comp.knee.value = 4;
        if (comp.ratio) comp.ratio.value = 12;
        if (comp.attack) comp.attack.value = 0.003;
        if (comp.release) comp.release.value = 0.2;
        masterLp.connect(comp);
        comp.connect(ctx.destination);
      } else {
        masterLp.connect(ctx.destination);
      }

      fxBus = ctx.createGain();
      fxBus.gain.value = fxAllowed() ? FX_LEVEL : 0;
      fxBus.connect(master);
      mechBus = ctx.createGain();
      mechBus.gain.value = MECH_LEVEL;
      mechBus.connect(master);
      musicBus = ctx.createGain();
      musicBus.gain.value = 0;
      musicBus.connect(master);

      // One white-noise buffer (0.5 s) for every burst, made once
      const len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      // One persistent rolling-ball rumble: looped brown-ish noise -> lowpass -> gain (follows speed).
      // Skipped where buffer sources are missing (updateRolling/silenceRolling then do nothing).
      if (typeof ctx.createBufferSource === 'function') {
        const rlen = Math.floor(ctx.sampleRate * 2);
        rollBuf = ctx.createBuffer(1, rlen, ctx.sampleRate);
        const rd = rollBuf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < rlen; i++) {
          last = (last + 0.04 * (Math.random() * 2 - 1)) / 1.04;
          rd[i] = last * 3.2;
        }
        rollSrc = ctx.createBufferSource();
        rollSrc.buffer = rollBuf;
        rollSrc.loop = true;
        rollFlt = ctx.createBiquadFilter();
        rollFlt.type = 'lowpass';
        rollFlt.frequency.value = 260;
        rollFlt.Q.value = 0.9;
        rollGain = ctx.createGain();
        rollGain.gain.value = 0;
        rollSrc.connect(rollFlt);
        rollFlt.connect(rollGain);
        rollGain.connect(mechBus);
        rollSrc.start(0);
      }
    }
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
    return ctx;
  }

  function claimVoice(now, end, bus) {
    if (bus === mechBus) {
      // mechanical: low slots only
      for (let i = 0; i < MECH_VOICES; i++) {
        if (voiceEnds[i] <= now) {
          voiceEnds[i] = end;
          return true;
        }
      }
    } else {
      // effects: from the top down, so the reserved slots are used first
      for (let i = MAX_VOICES - 1; i >= 0; i--) {
        if (voiceEnds[i] <= now) {
          voiceEnds[i] = end;
          return true;
        }
      }
    }
    stats.skipped++;
    return false;
  }

  function count(bus) {
    if (bus === mechBus) stats.mech++;
    else if (bus === musicBus) stats.music++;
    else stats.fx++;
  }

  function unlock() {
    unlocked = true;
    if (enabled) ensureContext();
    syncMusic();
  }

  function setTable(tableId) {
    currentTable = TABLE_VOICES[tableId] ? tableId : 'lantern';
    if (masterLp && ctx) {
      masterLp.frequency.setTargetAtTime(voice().lpFreq, ctx.currentTime, 0.04);
    }
    if (musicRunning) {
      stopMusic();
      syncMusic();
    }
  }

  function setEnabled(val) {
    enabled = !!val;
    if (master && ctx) {
      setParam(master.gain, enabled ? MASTER_LEVEL : 0.0001, ctx.currentTime, 0.02);
    }
    if (!enabled) {
      silenceRolling();
      syncMusic();
      // Sound off: suspend so the echo loop and the rolling source stop running
      suspendContext();
      return;
    }
    // Sound on: resume now only when a game is in play (otherwise the next sound resumes it)
    if (unlocked && playing && !hidden) ensureContext();
    syncMusic();
  }

  function suspendContext() {
    if (ctx && ctx.state !== 'suspended' && typeof ctx.suspend === 'function') {
      const p = ctx.suspend();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  }

  function applyFxBus() {
    if (fxBus && ctx) setParam(fxBus.gain, fxAllowed() ? FX_LEVEL : 0, ctx.currentTime, 0.03);
  }

  function setEffects(val) {
    effectsOn = !!val;
    applyFxBus();
  }

  function setMusic(val) {
    musicOn = !!val;
    syncMusic();
  }

  function setMechOnly(val) {
    mechOnly = !!val;
    applyFxBus();
    syncMusic();
  }

  function setReducedMotion(val) {
    reducedMotion = !!val;
  }

  function setPlaying(val) {
    const p = !!val;
    if (p === playing) return;
    playing = p;
    if (!playing) silenceRolling();
    syncMusic();
  }

  function setHidden(val) {
    const h = !!val;
    if (h === hidden) return;
    hidden = h;
    if (hidden) {
      stopMusic();
      silenceRolling();
      suspendContext();
      return;
    }
    // Back in view: resume only when a game is actually in play
    if (playing && enabled && unlocked) ensureContext();
    syncMusic();
  }

  function tone(freq, dur, type = 'sine', gain = 0.35, endFreq = null, delay = 0, bus = null) {
    if (!enabled || !unlocked) return;
    const c = ensureContext();
    if (!c) return;
    const dest = bus || fxBus;
    const now = c.currentTime + delay;
    if (!claimVoice(c.currentTime, now + dur + 0.02, dest)) return;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(0.006, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(now);
    osc.stop(now + dur + 0.02);
    count(dest);
  }

  // Filtered noise voice. attack = null keeps the soft melodic-effect attack.
  function noiseVoice(dur, filterFreq, endFreq, q, gain, delay, bus, type, attack) {
    if (!enabled || !unlocked) return;
    const c = ensureContext();
    if (!c || !noiseBuf || typeof c.createBufferSource !== 'function') return;
    const dest = bus || fxBus;
    const now = c.currentTime + delay;
    if (!claimVoice(c.currentTime, now + dur + 0.02, dest)) return;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(filterFreq, now);
    if (endFreq !== null) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), now + dur);
    }
    flt.Q.value = q;
    const g = c.createGain();
    const att = attack === null ? Math.min(0.03, dur * 0.25) : attack;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + att);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(dest);
    // Random start inside the buffer so repeated hits never sound identical
    const offset = Math.random() * Math.max(0, 0.48 - dur);
    src.start(now, offset);
    src.stop(now + dur + 0.02);
    count(dest);
  }

  function noiseBurst(dur, filterFreq, endFreq, q, gain, delay = 0) {
    noiseVoice(dur, filterFreq, endFreq, q, gain, delay, fxBus, 'bandpass', null);
  }

  // --- Mechanical building blocks (mechBus) ---
  // Short body thump: a sine with a fast pitch drop, like a cabinet or coil body.
  function thump(freq, endFreq, dur, gain, delay = 0) {
    tone(freq, dur, 'sine', gain, endFreq, delay, mechBus);
  }
  // Sharp filtered-noise transient (snap, click, knock).
  function snap(freq, q, dur, gain, delay = 0, type = 'bandpass', endFreq = null) {
    noiseVoice(dur, freq, endFreq, q, gain, delay, mechBus, type, 0.0015);
  }
  // Metallic resonance: narrow bandpass on noise, a little longer decay.
  function ring(freq, q, dur, gain, delay = 0) {
    noiseVoice(dur, freq, null, q, gain, delay, mechBus, 'bandpass', 0.002);
  }

  function impact(v, lo, hi) {
    return Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
  }

  // Flipper solenoid clack — intentionally quieter than ball hits
  function mechFlip() {
    snap(1900, 0.9, 0.018, 0.1);
    thump(96, 52, 0.045, 0.12);
    ring(2600, 14, 0.05, 0.12);
  }

  // Ball meets flipper rubber
  function mechFlipHit() {
    thump(150, 84, 0.05, 0.2);
    snap(900, 1.2, 0.03, 0.15);
  }

  // Pop bumper: coil thwack, cap snap and the metal skirt ringing
  function mechBumper(index = 0) {
    thump(78, 46, 0.09, 0.32);
    snap(1400, 0.7, 0.05, 0.2, 0, 'lowpass');
    snap(2200, 1.5, 0.015, 0.11);
    ring(1250 + (index % 3) * 90, 16, 0.12, 0.16);
  }

  // Slingshot: rubber snap and kicker arm
  function mechSling() {
    thump(105, 60, 0.06, 0.25);
    snap(1300, 0.9, 0.035, 0.19);
    ring(1900, 12, 0.07, 0.09);
  }

  function mechPost(v) {
    const k = impact(v, 200, 1400);
    thump(172, 96, 0.045, 0.06 + 0.13 * k);
    snap(700, 0.8, 0.03, 0.05 + 0.09 * k, 0, 'lowpass');
  }

  function mechWall(v) {
    const k = impact(v, 250, 1600);
    thump(124, 70, 0.04, 0.05 + 0.12 * k);
    snap(520, 1.6, 0.035, 0.05 + 0.1 * k);
    if (k > 0.5) ring(2300, 10, 0.04, 0.05 * k);
  }

  // Steel ball on steel ball
  function mechClack() {
    snap(2800, 2.5, 0.012, 0.15);
    ring(3300, 22, 0.06, 0.12);
  }

  function mechTarget() {
    snap(1500, 1.4, 0.02, 0.13);
    thump(190, 120, 0.04, 0.14);
  }

  function mechDropTarget() {
    thump(140, 64, 0.08, 0.22);
    snap(800, 1.0, 0.05, 0.14);
    snap(2400, 3, 0.012, 0.07, 0.03);
  }

  function mechDropReset() {
    thump(70, 42, 0.12, 0.28);
    snap(900, 0.7, 0.08, 0.18, 0, 'lowpass');
    ring(1500, 12, 0.09, 0.09, 0.01);
  }

  // Ball drops into a saucer / scoop
  function mechScoop() {
    thump(110, 58, 0.1, 0.24);
    snap(600, 0.7, 0.07, 0.12, 0, 'lowpass');
    ring(1700, 10, 0.08, 0.07, 0.02);
  }

  // Saucer / kicker solenoid fires the ball out
  function mechKick() {
    thump(86, 50, 0.07, 0.3);
    snap(1800, 1.2, 0.02, 0.17);
    ring(1400, 14, 0.1, 0.1);
  }

  function mechSpinner() {
    snap(3000, 6, 0.01, 0.09);
    ring(2400, 16, 0.03, 0.05);
  }

  // Plunger release: spring swish, plunger tip on ball, spring ring
  function mechLaunch() {
    snap(500, 1.4, 0.09, 0.12, 0, 'bandpass', 1600);
    thump(90, 60, 0.06, 0.24);
    ring(1650, 20, 0.16, 0.08);
  }

  function mechRollover() {
    snap(2000, 2, 0.008, 0.05);
    thump(300, 220, 0.015, 0.03);
  }

  // Ball on a plastic ramp entrance
  function mechRamp() {
    const startF = currentTable === 'tide' ? 320 : currentTable === 'atlas' ? 560 : 420;
    const endF = currentTable === 'tide' ? 1200 : currentTable === 'atlas' ? 2100 : 1650;
    noiseVoice(0.36, startF, endF, 1.8, 0.16, 0, mechBus, 'bandpass', 0.02);
  }

  // Ball rolls down the drain and lands in the trough
  function mechDrain() {
    snap(800, 0.7, 0.22, 0.1, 0, 'lowpass', 260);
    thump(90, 55, 0.09, 0.2, 0.16);
    snap(2200, 2, 0.012, 0.08, 0.17);
  }

  function mechNudge() {
    thump(60, 40, 0.12, 0.26);
    snap(300, 0.7, 0.1, 0.12, 0, 'lowpass');
  }

  // Tilt relay clunk
  function mechTilt() {
    thump(70, 45, 0.14, 0.24);
    snap(1200, 1, 0.03, 0.11);
    ring(900, 8, 0.12, 0.06);
  }

  // --- Melodic table-voiced layer on hits (fxBus) ---
  function playBumper(index = 0) {
    const v = voice();
    const base = v.bumperBase + (index % 3) * v.bumperStep;
    const L = LAYER;
    if (currentTable === 'tide') {
      // Soft underwater bubble pop (gentle upward pitch bend)
      tone(base, 0.14, 'sine', 0.38 * L, base * 1.38);
      tone(base * 2.0, 0.09, 'sine', 0.14 * L, base * 2.4);
    } else if (currentTable === 'atlas') {
      // Crisp antique brass bell bumper
      tone(base, 0.13, 'triangle', 0.34 * L, base * 0.64);
      tone(base * 2.75, 0.11, 'sine', 0.18 * L, base * 2.68);
    } else if (currentTable === 'alice') {
      // Delicate music-box / celesta bell thump
      tone(base, 0.12, 'sine', 0.3 * L, base * 0.72);
      tone(base * 3.0, 0.16, 'sine', 0.16 * L, base * 2.98);
    } else if (currentTable === 'moby') {
      // Low ship-timber hull thump with calm pale-blue corposant harmonic shimmer
      tone(base, 0.14, 'sine', 0.36 * L, base * 0.62);
      tone(base * 3.5, 0.15, 'sine', 0.12 * L, base * 3.45);
    } else if (currentTable === 'eighty') {
      // Warm brass steam-vent / paddle-wheel puff & thump
      tone(base, 0.12, 'sine', 0.34 * L, base * 0.68);
      noiseBurst(0.05, 1100, 620, 1.8, 0.1 * L);
    } else {
      // Warm wooden lantern drum thump
      tone(base, 0.13, v.bumperType, 0.4 * L, base * 0.52);
      tone(base * 2.02, 0.075, v.bumperOver, 0.16 * L, base * 1.4);
    }
  }

  // Soft pocket-watch tick on hitting the White Rabbit
  function playRabbitTick() {
    tone(1480, 0.022, 'triangle', 0.16, 1180);
    tone(1180, 0.024, 'triangle', 0.14, 920, 0.075);
  }

  // Gentle rising music-box glissando when shrinking at the mushroom's left side
  function playSizeShrink() {
    const notes = [698.46, 783.99, 880.0, 1046.5, 1174.66];
    notes.forEach((f, i) => {
      tone(f, 0.16, 'sine', 0.16, null, i * 0.045);
      tone(f * 2.0, 0.10, 'sine', 0.06, null, i * 0.045);
    });
  }

  // Warm falling celesta glissando when growing at the mushroom's right side
  function playSizeGrow() {
    const notes = [880.0, 783.99, 698.46, 587.33, 523.25];
    notes.forEach((f, i) => {
      tone(f, 0.19, 'sine', 0.17, null, i * 0.05);
      tone(f * 1.5, 0.12, 'triangle', 0.06, null, i * 0.05);
    });
  }

  // Delicate porcelain teacup clink on tea-party / Hatter's Scoop shots
  function playTeaClink() {
    tone(1760, 0.14, 'sine', 0.15, 1745);
    tone(2637, 0.09, 'sine', 0.09, 2610, 0.008);
  }

  // Soft storybook arpeggio on entering the Garden through the Little Door
  function playGarden() {
    const notes = [698.46, 880.0, 1046.5, 1396.91];
    notes.forEach((f, i) => {
      tone(f, 0.32, 'sine', 0.18, null, i * 0.055);
    });
  }

  // Deep, quiet synthesised whale call when the white whale surfaces
  function playWhaleSurface() {
    tone(132, 0.72, 'sine', 0.16, 174);
    tone(174, 0.68, 'sine', 0.12, 114, 0.42);
    tone(264, 0.55, 'sine', 0.06, 228, 0.22);
  }

  // Soft ocean spray spout + low roll on whale sighting hit
  function playWhaleSpout() {
    noiseBurst(0.28, 620, 1180, 1.3, 0.16);
    tone(174, 0.30, 'sine', 0.16, 232);
  }

  // Old brass ship's bell double strike for the Doubloon
  function playShipBell() {
    tone(587.33, 0.48, 'triangle', 0.20, 582);
    tone(1174.66, 0.34, 'sine', 0.11, 1166);
    tone(1567.98, 0.22, 'sine', 0.07, 1554);
    tone(587.33, 0.54, 'triangle', 0.18, 582, 0.14);
    tone(1174.66, 0.38, 'sine', 0.09, 1166, 0.14);
  }

  // Sea-shanty-like rising 3-note motif for Crow's Nest sightings
  function playSightingMotif() {
    const notes = [293.66, 349.23, 440.0];
    notes.forEach((f, i) => {
      tone(f, 0.24, 'triangle', 0.18, null, i * 0.085);
      tone(f * 1.5, 0.16, 'sine', 0.07, null, i * 0.085);
    });
  }

  // Low wooden ship-hull creak for rope/davits on Lower the Boats
  function playWoodCreak() {
    tone(118, 0.16, 'triangle', 0.16, 86);
    noiseBurst(0.12, 420, 260, 2.2, 0.11);
  }

  // Soft two-note Victorian steam locomotive whistle (never shrill)
  function playSteamWhistle() {
    tone(587.33, 0.32, 'sine', 0.14, 576);
    tone(739.99, 0.32, 'sine', 0.11, 728);
    noiseBurst(0.24, 980, 740, 2.4, 0.06);
  }

  // Rhythmic railway sleeper clack-clack on the Railway Ramp
  function playRailClack() {
    noiseBurst(0.022, 1300, 760, 1.8, 0.12, 0);
    noiseBurst(0.022, 1180, 680, 1.8, 0.11, 0.075);
    noiseBurst(0.022, 1280, 740, 1.8, 0.10, 0.21);
    noiseBurst(0.022, 1160, 660, 1.8, 0.09, 0.285);
  }

  // Warm deep steamer ship's horn for Steamer Orbits & Date Line
  function playShipHorn() {
    tone(146.83, 0.50, 'triangle', 0.18, 144);
    tone(220.0, 0.46, 'sine', 0.11, 217);
  }

  // Gentle pocket-watch / calendar dial tick (extra-soft single tick for last 5 s of Classic leg)
  function playCalendarTick(gentle = false) {
    if (gentle) {
      tone(1120, 0.018, 'triangle', 0.08, 860);
      return;
    }
    tone(1260, 0.022, 'triangle', 0.13, 960);
    tone(940, 0.024, 'triangle', 0.10, 740, 0.09);
  }

  // Quiet, friendly Kiouni elephant trumpet call
  function playElephantTrumpet() {
    tone(293.66, 0.22, 'triangle', 0.15, 466.16);
    tone(466.16, 0.24, 'sine', 0.12, 392.0, 0.18);
  }

  // Cheerful brass-band 3-note fanfare for each stamped city on the Journey Map
  function playCityFanfare() {
    const notes = [466.16, 587.33, 698.46];
    notes.forEach((f, i) => {
      tone(f, 0.24, 'triangle', 0.17, null, i * 0.085);
      tone(f * 1.5, 0.16, 'sine', 0.07, null, i * 0.085);
    });
  }

  function playSling() {
    const v = voice();
    tone(v.slingFreq, 0.08, 'triangle', 0.3 * LAYER, v.slingFreq * 0.45);
  }

  function playTarget() {
    const v = voice();
    tone(v.targetFreq, 0.095, v.targetType, 0.26 * LAYER, v.targetFreq * 0.94);
    tone(v.targetFreq * 1.5, 0.065, 'sine', 0.12 * LAYER, v.targetFreq * 1.36);
  }

  function playDropTarget() {
    const v = voice();
    tone(v.dropFreq, 0.085, 'triangle', 0.28 * LAYER, v.dropFreq * 0.5);
  }

  function playRampTone() {
    const v = voice();
    tone(v.chimeNotes[0] * 0.65, 0.26, v.chimeType, 0.18, v.chimeNotes[1]);
  }

  function playChime(step = 1) {
    const v = voice();
    const notes = v.chimeNotes;
    const idx = Math.max(0, Math.min(notes.length - 1, (step || 1) - 1));
    const f = notes[idx];
    tone(f, 0.42, v.chimeType, 0.26);
    tone(f * v.chimeHarmonic, 0.28, 'sine', 0.1, null, 0.04);
  }

  function playMultiballFanfare() {
    const v = voice();
    v.fanfare.forEach((f, i) => {
      tone(f, 0.55, v.chimeType, 0.2, null, i * 0.075);
      tone(f * 0.5, 0.45, 'sine', 0.08, null, i * 0.075);
    });
  }

  function playJackpot() {
    const v = voice();
    const notes = v.fanfare.slice(1);
    notes.forEach((f, i) => {
      tone(f, 0.45, v.chimeType, 0.22, null, i * 0.06);
    });
  }

  function playScoop() {
    const f = currentTable === 'tide' ? 250 : currentTable === 'atlas' ? 330 : 290;
    tone(f, 0.16, 'sine', 0.24 * LAYER, f * 0.68);
  }

  function playScoopEject() {
    const f = currentTable === 'tide' ? 200 : currentTable === 'atlas' ? 260 : 220;
    tone(f, 0.12, 'triangle', 0.26 * LAYER, f * 2.0);
  }

  function playDrain(calm = true) {
    if (calm) {
      tone(280, 0.28, 'sine', 0.16, 196, 0.12);
    } else {
      tone(240, 0.34, 'sine', 0.2, 130, 0.12);
    }
  }

  function playTilt() {
    tone(110, 0.26, 'triangle', 0.3 * LAYER, 62);
  }

  // --- Rolling ball (one persistent source; gain and filter follow the fastest ball) ---
  function silenceRolling() {
    rollLast = 0;
    if (rollGain && ctx) setParam(rollGain.gain, 0, ctx.currentTime, 0.05);
  }

  /** Call once per frame with game.world; does real work every 4th call, allocates nothing. */
  function updateRolling(world) {
    if (!rollGain || !ctx) return;
    rollFrame++;
    if (rollFrame < 4) return;
    rollFrame = 0;
    let s = 0;
    if (enabled && unlocked && playing && !hidden && world && world.balls) {
      const balls = world.balls;
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (!b || b === world.plungerBall || b.scoopId) continue;
        const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        if (sp > s) s = sp;
      }
    }
    const k = s < 60 ? 0 : Math.min(1, (s - 60) / 1500);
    const g = ROLL_MAX * Math.sqrt(k);
    if (Math.abs(g - rollLast) < 0.003) return;
    rollLast = g;
    const now = ctx.currentTime;
    setParam(rollGain.gain, g, now, 0.06);
    setParam(rollFlt.frequency, 220 + 900 * k, now, 0.08);
  }

  // --- Generative ambient music (lookahead scheduler, 2.5 Hz timer, never per frame) ---
  function buildMusicChain() {
    if (padFlt) return;
    padFlt = ctx.createBiquadFilter();
    padFlt.type = 'lowpass';
    padFlt.frequency.value = mood().padCut;
    padFlt.Q.value = 0.5;
    padFlt.connect(musicBus);
    melIn = ctx.createGain();
    melIn.gain.value = 1;
    melIn.connect(musicBus);
    if (typeof ctx.createDelay === 'function') {
      // Soft echo on the melody only: delay -> damping lowpass -> feedback
      const dly = ctx.createDelay(2);
      dly.delayTime.value = 0.46;
      const damp = ctx.createBiquadFilter();
      damp.type = 'lowpass';
      damp.frequency.value = 1600;
      damp.Q.value = 0.5;
      const fb = ctx.createGain();
      fb.gain.value = 0.3;
      const wet = ctx.createGain();
      wet.gain.value = 0.35;
      melIn.connect(dly);
      dly.connect(damp);
      damp.connect(fb);
      fb.connect(dly);
      damp.connect(wet);
      wet.connect(musicBus);
    }
  }

  function trackMusicOsc(osc, end) {
    musicOscs[musicSlot] = osc;
    musicEnds[musicSlot] = end;
    musicSlot = (musicSlot + 1) % MUSIC_SLOTS;
  }

  function musicNote(freq, t, dur, type, peak, attack, dest, sustain) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    if (sustain) {
      g.gain.setValueAtTime(peak, t + dur - sustain);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
    } else {
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    }
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + dur + 0.05);
    trackMusicOsc(osc, t + dur + 0.05);
    stats.music++;
  }

  function scheduleChord(t) {
    const v = voice();
    const m = mood();
    const chord = m.prog[chordIdx % m.prog.length];
    chordIdx++;
    const dur = m.chordDur + 2.5; // overlap into the next chord
    for (let i = 0; i < chord.length; i++) {
      const f = v.chimeNotes[chord[i]] / m.padDiv;
      musicNote(f, t, dur, m.padType, PAD_PEAK, 2.4, padFlt, 3.0);
      musicNote(f * 1.0025, t, dur, 'sine', PAD_PEAK * 0.7, 2.8, padFlt, 3.0);
    }
    musicNote(v.chimeNotes[chord[0]] / m.bassDiv, t, dur, 'sine', BASS_PEAK, 3.0, padFlt, 3.0);
  }

  function scheduleMelody(t) {
    const m = mood();
    if (rng() > m.density) return;
    const v = voice();
    const steps = [-2, -1, -1, 1, 1, 2];
    melIdx += steps[Math.floor(rng() * steps.length)];
    if (melIdx < 0) melIdx = 1;
    if (melIdx > v.chimeNotes.length - 1) melIdx = v.chimeNotes.length - 2;
    const f = v.chimeNotes[melIdx] / m.melDiv;
    musicNote(f, t, 1.4 + rng() * 1.0, v.chimeType, MEL_PEAK, 0.04, melIn, 0);
  }

  function musicTick() {
    musicTimer = null;
    if (!musicRunning || !ctx) return;
    const m = mood();
    const now = ctx.currentTime;
    const horizon = now + MUSIC_LOOKAHEAD;
    if (nextChordAt < now - 0.2) nextChordAt = now + 0.05;
    let guard = 0;
    while (nextChordAt < horizon && guard++ < 3) {
      scheduleChord(nextChordAt);
      nextChordAt += m.chordDur;
    }
    if (!reducedMotion) {
      if (nextNoteAt < now - 0.2) nextNoteAt = now + 0.05;
      guard = 0;
      while (nextNoteAt < horizon && guard++ < 6) {
        scheduleMelody(nextNoteAt);
        nextNoteAt += m.beat * (rng() < 0.3 ? 2 : 1);
      }
    }
    musicTimer = setTimer(musicTick, MUSIC_TICK_MS);
  }

  function startMusic() {
    if (musicRunning || !ctx || !musicBus) return;
    buildMusicChain();
    const now = ctx.currentTime;
    setParam(padFlt.frequency, mood().padCut, now, 0.1);
    musicRunning = true;
    rng = mulberry32((Math.floor(now * 1000) ^ currentTable.length * 7919) >>> 0);
    chordIdx = 0;
    melIdx = 2;
    nextChordAt = now + 0.08;
    nextNoteAt = now + mood().chordDur * 0.5;
    setParam(musicBus.gain, MUSIC_LEVEL, now, 1.2);
    musicTick();
  }

  function stopMusic() {
    if (!musicRunning) return;
    musicRunning = false;
    if (musicTimer !== null) {
      clearTimer(musicTimer);
      musicTimer = null;
    }
    if (!ctx) return;
    const now = ctx.currentTime;
    setParam(musicBus.gain, 0, now, 0.25);
    // End scheduled pad tails so a quick resume does not stack old chords
    for (let i = 0; i < MUSIC_SLOTS; i++) {
      const osc = musicOscs[i];
      if (osc && musicEnds[i] > now + 1.0) {
        try {
          osc.stop(now + 1.0);
        } catch {
          // already stopped
        }
      }
      musicOscs[i] = null;
    }
  }

  function syncMusic() {
    const want = enabled && unlocked && playing && !hidden && musicOn && !mechOnly;
    if (want && !musicRunning) {
      if (ensureContext()) startMusic();
    } else if (!want && musicRunning) {
      stopMusic();
    }
  }

  function handleEvents(events) {
    if (!enabled || !unlocked || !events.length) return;
    const fx = fxAllowed();
    let spinnerCount = 0;
    let impactCount = 0;
    let jackpotPlayed = false;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      switch (ev.kind) {
        // --- mechanical (+ melodic table-voice layer when Effects is on) ---
        case 'flip':
          mechFlip();
          break;
        case 'flipHit':
          mechFlipHit();
          break;
        case 'bumper':
          mechBumper(ev.index);
          if (fx) playBumper(ev.index);
          break;
        case 'sling':
          mechSling();
          if (fx) playSling();
          break;
        case 'target':
          mechTarget();
          if (fx) playTarget();
          break;
        case 'dropTarget':
          mechDropTarget();
          if (fx) playDropTarget();
          break;
        case 'dropBankReset':
          mechDropReset();
          break;
        case 'rollover':
          mechRollover();
          break;
        case 'lane':
          mechRollover();
          if (fx) playChime(ev.index + 1);
          break;
        case 'rampEnter':
          mechRamp();
          if (fx) playRampTone();
          break;
        case 'spinnerTick':
          if (spinnerCount < 2) {
            mechSpinner();
            spinnerCount++;
          }
          break;
        case 'launch':
          mechLaunch();
          break;
        case 'scoop':
          mechScoop();
          if (fx) playScoop();
          break;
        case 'scoopEject':
        case 'telescopeFire':
          mechKick();
          if (fx) playScoopEject();
          break;
        case 'wall':
          if (impactCount < 3) {
            mechWall(ev.v || 400);
            impactCount++;
          }
          break;
        case 'post':
          if (impactCount < 3) {
            mechPost(ev.v || 360);
            impactCount++;
          }
          break;
        case 'clack':
          mechClack();
          break;
        case 'drain':
          mechDrain();
          if (fx) playDrain(ev.calm);
          break;
        case 'nudge':
          mechNudge();
          break;
        case 'tiltWarning':
        case 'tilt':
          mechTilt();
          if (fx) playTilt();
          break;
        default:
          if (fx) {
            jackpotPlayed = playEffectEvent(ev, jackpotPlayed);
          }
          break;
      }
    }
  }

  // --- melodic effects only (fxBus): chimes, fanfares, jackpots, story moments ---
  function playEffectEvent(ev, jackpotPlayed) {
    switch (ev.kind) {
      case 'skillShot':
      case 'jackpot':
      case 'finaleJackpot':
      case 'extraBall':
        if (!jackpotPlayed) {
          playJackpot();
          return true;
        }
        break;
      case 'ramp':
        playChime(4);
        break;
      case 'orbit':
        playChime(3);
        break;
      case 'chime':
        playChime(ev.step);
        break;
      case 'multiballStart':
      case 'finaleStart':
        playMultiballFanfare();
        break;
      case 'outlaneSave':
      case 'ballSaved':
        playChime(2);
        break;
      case 'rabbitTick':
        playRabbitTick();
        break;
      case 'sizeShrink':
        playSizeShrink();
        break;
      case 'sizeGrow':
        playSizeGrow();
        break;
      case 'teaClink':
        playTeaClink();
        break;
      case 'garden':
        playGarden();
        break;
      case 'whaleSurface':
        playWhaleSurface();
        break;
      case 'whaleSpout':
        playWhaleSpout();
        break;
      case 'shipBell':
        playShipBell();
        break;
      case 'sighting':
        playSightingMotif();
        break;
      case 'woodCreak':
        playWoodCreak();
        break;
      case 'steamWhistle':
        playSteamWhistle();
        break;
      case 'railClack':
        playRailClack();
        break;
      case 'shipHorn':
        playShipHorn();
        break;
      case 'calendarTick':
        playCalendarTick(!!ev.gentle);
        break;
      case 'elephantTrumpet':
        playElephantTrumpet();
        break;
      case 'cityFanfare':
        playCityFanfare();
        break;
      case 'miniBoardEnter':
        playSteamWhistle();
        playChime(3);
        break;
      case 'miniBoardExit':
        if (ev.reason === 'complete') {
          playMultiballFanfare();
        } else {
          playChime(2);
        }
        break;
      default:
        break;
    }
    return jackpotPlayed;
  }

  return {
    unlock,
    setTable,
    setEnabled,
    setMusic,
    setEffects,
    setMechOnly,
    setReducedMotion,
    setPlaying,
    setHidden,
    updateRolling,
    isEnabled: () => enabled,
    getTable: () => currentTable,
    isMusicRunning: () => musicRunning,
    getState: () => ({
      enabled,
      unlocked,
      playing,
      hidden,
      music: musicOn,
      effects: effectsOn,
      mechOnly,
      reducedMotion,
      musicRunning,
      contextState: ctx ? ctx.state : 'none',
    }),
    getStats: () => ({ ...stats }),
    handleEvents,
  };
}
