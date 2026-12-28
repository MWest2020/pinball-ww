// Synthesised Web Audio sound engine (no audio files, quiet warm mix, nothing shrill).
// Per-table synth voice identity (Lantern wood/amber, Tide water/glass, Atlas brass/celesta).
// Flipper mechanical click is intentionally quieter than ball hits.
// Starts suspended until the first user gesture (browser autoplay rule).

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

export function createAudio(initialEnabled = true) {
  let ctx = null;
  let master = null;
  let masterLp = null;
  let noiseBuf = null;
  let enabled = !!initialEnabled;
  let unlocked = false;
  let currentTable = 'lantern';

  function voice() {
    return TABLE_VOICES[currentTable] || TABLE_VOICES.lantern;
  }

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.28;

      masterLp = ctx.createBiquadFilter();
      masterLp.type = 'lowpass';
      masterLp.frequency.value = voice().lpFreq;
      masterLp.Q.value = 0.7;

      master.connect(masterLp);
      masterLp.connect(ctx.destination);

      const len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    unlocked = true;
    if (enabled) ensureContext();
  }

  function setTable(tableId) {
    currentTable = TABLE_VOICES[tableId] ? tableId : 'lantern';
    if (masterLp && ctx) {
      masterLp.frequency.setTargetAtTime(voice().lpFreq, ctx.currentTime, 0.04);
    }
  }

  function setEnabled(val) {
    enabled = !!val;
    if (master && ctx) {
      master.gain.setTargetAtTime(enabled ? 0.28 : 0.0001, ctx.currentTime, 0.02);
    }
    if (enabled && unlocked) ensureContext();
  }

  function tone(freq, dur, type = 'sine', gain = 0.35, endFreq = null, delay = 0) {
    if (!enabled || !unlocked) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noiseBurst(dur, filterFreq, endFreq, q, gain, delay = 0) {
    if (!enabled || !unlocked) return;
    const c = ensureContext();
    if (!c || !noiseBuf) return;
    const now = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(filterFreq, now);
    if (endFreq !== null) {
      flt.frequency.exponentialRampToValueAtTime(Math.max(80, endFreq), now + dur);
    }
    flt.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + Math.min(0.03, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(flt);
    flt.connect(g);
    g.connect(master);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  // Soft flipper solenoid click — intentionally quieter than ball hits!
  function playFlip() {
    tone(138, 0.036, 'triangle', 0.10, 70);
    noiseBurst(0.016, 980, 480, 1.4, 0.06);
  }

  // Tactile ball-on-flipper strike (louder than empty flipper click)
  function playFlipHit() {
    const v = voice();
    tone(v.slingFreq * 1.15, 0.055, 'triangle', 0.24, v.slingFreq * 0.65);
    noiseBurst(0.024, 1500, 750, 1.6, 0.14);
  }

  function playBumper(index = 0) {
    const v = voice();
    const base = v.bumperBase + (index % 3) * v.bumperStep;
    if (currentTable === 'tide') {
      // Soft underwater bubble pop (gentle upward pitch bend)
      tone(base, 0.14, 'sine', 0.38, base * 1.38);
      tone(base * 2.0, 0.09, 'sine', 0.14, base * 2.4);
    } else if (currentTable === 'atlas') {
      // Crisp antique brass bell bumper
      tone(base, 0.13, 'triangle', 0.34, base * 0.64);
      tone(base * 2.75, 0.11, 'sine', 0.18, base * 2.68);
    } else if (currentTable === 'alice') {
      // Delicate music-box / celesta bell thump
      tone(base, 0.12, 'sine', 0.30, base * 0.72);
      tone(base * 3.0, 0.16, 'sine', 0.16, base * 2.98);
    } else if (currentTable === 'moby') {
      // Low ship-timber hull thump with calm pale-blue corposant harmonic shimmer
      tone(base, 0.14, 'sine', 0.36, base * 0.62);
      tone(base * 3.5, 0.15, 'sine', 0.12, base * 3.45);
    } else if (currentTable === 'eighty') {
      // Warm brass steam-vent / paddle-wheel puff & thump
      tone(base, 0.12, 'sine', 0.34, base * 0.68);
      noiseBurst(0.05, 1100, 620, 1.8, 0.10);
    } else {
      // Warm wooden lantern drum thump
      tone(base, 0.13, v.bumperType, 0.40, base * 0.52);
      tone(base * 2.02, 0.075, v.bumperOver, 0.16, base * 1.4);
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
    tone(v.slingFreq, 0.08, 'triangle', 0.30, v.slingFreq * 0.45);
    noiseBurst(0.035, 1600, 700, 1.5, 0.18);
  }

  function playTarget() {
    const v = voice();
    tone(v.targetFreq, 0.095, v.targetType, 0.26, v.targetFreq * 0.94);
    tone(v.targetFreq * 1.5, 0.065, 'sine', 0.12, v.targetFreq * 1.36);
  }

  function playDropTarget() {
    const v = voice();
    tone(v.dropFreq, 0.085, 'triangle', 0.28, v.dropFreq * 0.5);
    noiseBurst(0.025, 920, 420, 1.2, 0.13);
  }

  function playRampWhoosh() {
    const v = voice();
    const startF = currentTable === 'tide' ? 320 : currentTable === 'atlas' ? 560 : 420;
    const endF = currentTable === 'tide' ? 1200 : currentTable === 'atlas' ? 2100 : 1650;
    noiseBurst(0.36, startF, endF, 1.8, 0.22);
    tone(v.chimeNotes[0] * 0.65, 0.26, v.chimeType, 0.18, v.chimeNotes[1]);
  }

  function playChime(step = 1) {
    const v = voice();
    const notes = v.chimeNotes;
    const idx = Math.max(0, Math.min(notes.length - 1, (step || 1) - 1));
    const f = notes[idx];
    tone(f, 0.42, v.chimeType, 0.26);
    tone(f * v.chimeHarmonic, 0.28, 'sine', 0.10, null, 0.04);
  }

  function playSpinnerTick() {
    const f = currentTable === 'atlas' ? 1320 : 1140;
    tone(f, 0.018, 'triangle', 0.10, f * 0.78);
  }

  function playMultiballFanfare() {
    const v = voice();
    v.fanfare.forEach((f, i) => {
      tone(f, 0.55, v.chimeType, 0.20, null, i * 0.075);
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

  function playLaunch() {
    tone(120, 0.15, 'triangle', 0.24, 290);
    noiseBurst(0.08, 700, 1400, 1.2, 0.12);
  }

  function playScoop() {
    const f = currentTable === 'tide' ? 250 : currentTable === 'atlas' ? 330 : 290;
    tone(f, 0.16, 'sine', 0.24, f * 0.68);
  }

  function playScoopEject() {
    const f = currentTable === 'tide' ? 200 : currentTable === 'atlas' ? 260 : 220;
    tone(f, 0.12, 'triangle', 0.26, f * 2.0);
  }

  function playWall(v = 400) {
    const g = Math.min(0.18, 0.08 + (v - 350) * 0.00012);
    tone(135, 0.036, 'sine', Math.max(0.06, g), 82);
  }

  function playPost(v = 360) {
    const g = Math.min(0.20, 0.09 + (v - 320) * 0.00012);
    tone(215, 0.042, 'triangle', Math.max(0.07, g), 128);
  }

  function playClack() {
    tone(1650, 0.025, 'triangle', 0.20, 980);
    noiseBurst(0.018, 2200, 1200, 1.8, 0.14);
  }

  function playDrain(calm = true) {
    if (calm) {
      tone(280, 0.28, 'sine', 0.16, 196);
    } else {
      tone(240, 0.34, 'sine', 0.20, 130);
    }
  }

  function playTilt() {
    tone(110, 0.26, 'triangle', 0.30, 62);
  }

  function handleEvents(events) {
    if (!enabled || !unlocked || !events.length) return;
    let spinnerCount = 0;
    let jackpotPlayed = false;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      switch (ev.kind) {
        case 'flip':
          playFlip();
          break;
        case 'flipHit':
          playFlipHit();
          break;
        case 'bumper':
          playBumper(ev.index);
          break;
        case 'sling':
          playSling();
          break;
        case 'target':
          playTarget();
          break;
        case 'dropTarget':
          playDropTarget();
          break;
        case 'lane':
          playChime(ev.index + 1);
          break;
        case 'skillShot':
          if (!jackpotPlayed) {
            playJackpot();
            jackpotPlayed = true;
          }
          break;
        case 'rampEnter':
          playRampWhoosh();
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
        case 'jackpot':
        case 'finaleJackpot':
        case 'extraBall':
          if (!jackpotPlayed) {
            playJackpot();
            jackpotPlayed = true;
          }
          break;
        case 'spinnerTick':
          if (spinnerCount < 2) {
            playSpinnerTick();
            spinnerCount++;
          }
          break;
        case 'launch':
          playLaunch();
          break;
        case 'scoop':
          playScoop();
          break;
        case 'scoopEject':
        case 'telescopeFire':
          playScoopEject();
          break;
        case 'outlaneSave':
        case 'ballSaved':
          playChime(2);
          break;
        case 'wall':
          playWall(ev.v);
          break;
        case 'post':
          playPost(ev.v);
          break;
        case 'clack':
          playClack();
          break;
        case 'drain':
          playDrain(ev.calm);
          break;
        case 'nudge':
        case 'tiltWarning':
        case 'tilt':
          playTilt();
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
    }
  }

  return {
    unlock,
    setTable,
    setEnabled,
    isEnabled: () => enabled,
    getTable: () => currentTable,
    handleEvents,
  };
}
