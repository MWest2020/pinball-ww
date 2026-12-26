// Synthesised Web Audio sound engine (no audio files, quiet warm mix, nothing shrill).
// Starts suspended until the first user gesture (browser autoplay rule).

export function createAudio(initialEnabled = true) {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let enabled = !!initialEnabled;
  let unlocked = false;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.28;

      // Soft low-pass filter on master bus keeps everything warm and calm
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 4200;
      lp.Q.value = 0.7;

      master.connect(lp);
      lp.connect(ctx.destination);

      // Pre-build 0.5 s white noise buffer once for ramp whooshes and clicks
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

  // Pentatonic scale notes for warm musical chimes (C5, D5, E5, G5, A5, C6)
  const CHIME_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

  function playFlip() {
    tone(145, 0.045, 'triangle', 0.24, 72);
    noiseBurst(0.022, 1100, 500, 1.4, 0.14);
  }

  function playBumper(index = 0) {
    const base = 160 + (index % 3) * 28;
    tone(base, 0.13, 'sine', 0.42, base * 0.52);
    tone(base * 2.02, 0.075, 'triangle', 0.16, base * 1.4);
  }

  function playSling() {
    tone(235, 0.08, 'triangle', 0.3, 105);
    noiseBurst(0.035, 1600, 700, 1.5, 0.18);
  }

  function playTarget() {
    tone(660, 0.09, 'sine', 0.24, 620);
    tone(990, 0.06, 'triangle', 0.1, 880);
  }

  function playDropTarget() {
    tone(420, 0.085, 'triangle', 0.26, 210);
    noiseBurst(0.025, 900, 400, 1.2, 0.12);
  }

  function playRampWhoosh() {
    noiseBurst(0.36, 420, 1650, 1.8, 0.22);
    tone(330, 0.26, 'sine', 0.16, 523.25);
  }

  function playChime(step = 1) {
    const idx = Math.max(0, Math.min(CHIME_NOTES.length - 1, (step || 1) - 1));
    const f = CHIME_NOTES[idx];
    tone(f, 0.42, 'sine', 0.26);
    tone(f * 1.5, 0.3, 'sine', 0.1, null, 0.04);
  }

  function playSpinnerTick() {
    tone(1180, 0.018, 'triangle', 0.08, 920);
  }

  function playMultiballFanfare() {
    const chord = [392.0, 523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, i) => {
      tone(f, 0.55, 'sine', 0.2, null, i * 0.075);
      tone(f * 0.5, 0.45, 'triangle', 0.08, null, i * 0.075);
    });
  }

  function playJackpot() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => {
      tone(f, 0.45, 'sine', 0.22, null, i * 0.06);
    });
  }

  function playLaunch() {
    tone(120, 0.15, 'triangle', 0.24, 290);
    noiseBurst(0.08, 700, 1400, 1.2, 0.12);
  }

  function playScoop() {
    tone(290, 0.16, 'sine', 0.22, 195);
  }

  function playScoopEject() {
    tone(220, 0.12, 'triangle', 0.26, 440);
  }

  function playWall(v = 400) {
    const g = Math.min(0.14, 0.05 + (v - 350) * 0.00012);
    tone(130, 0.035, 'sine', Math.max(0.04, g), 80);
  }

  function playPost(v = 360) {
    const g = Math.min(0.16, 0.06 + (v - 320) * 0.00012);
    tone(210, 0.04, 'triangle', Math.max(0.05, g), 125);
  }

  function playClack() {
    tone(1650, 0.025, 'triangle', 0.16, 980);
    noiseBurst(0.018, 2200, 1200, 1.8, 0.12);
  }

  function playDrain(calm = true) {
    if (calm) {
      tone(280, 0.28, 'sine', 0.16, 196);
    } else {
      tone(240, 0.34, 'sine', 0.2, 130);
    }
  }

  function playTilt() {
    tone(110, 0.26, 'triangle', 0.3, 62);
  }

  function handleEvents(events) {
    if (!enabled || !unlocked || !events.length) return;
    let spinnerCount = 0;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      switch (ev.kind) {
        case 'flip':
          playFlip();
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
          playJackpot();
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
          playMultiballFanfare();
          break;
        case 'jackpot':
        case 'extraBall':
          playJackpot();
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
        default:
          break;
      }
    }
  }

  return {
    unlock,
    setEnabled,
    isEnabled: () => enabled,
    handleEvents,
  };
}
