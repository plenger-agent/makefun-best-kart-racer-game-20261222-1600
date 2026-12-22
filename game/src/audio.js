// Procedural WebAudio sound: engine hum that follows the player's revs,
// countdown beeps, item pickups, turbo whooshes, coconut thuds, spin-out
// wobbles and a finish-line jingle, plus a gentle marimba-ish race loop.
// No audio files; everything is oscillators and filtered noise. The context
// is created on the first user gesture, as browsers require.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let engineFilter = null;
  let musicTimer = 0;
  let musicStep = 0;
  let muted = false;
  let started = false;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return false;
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);
    started = true;
    return true;
  }

  function tone({ freq, endFreq, type = 'sine', duration = 0.2, volume = 0.2, delay = 0 }) {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(master);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function noiseBurst({ duration = 0.3, volume = 0.2, filterFreq = 1200, delay = 0, sweepTo = null }) {
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, start);
    if (sweepTo) filter.frequency.exponentialRampToValueAtTime(sweepTo, start + duration);
    filter.Q.value = 0.9;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filter).connect(gain).connect(master);
    source.start(start);
  }

  function startEngine() {
    if (!ctx || engineOsc) return;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 700;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain).connect(master);
    engineOsc.start();
    engineOsc2.start();
  }

  // A breezy pentatonic loop, scheduled a step at a time from update().
  const MELODY = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440.0,
    523.25, 587.33, 659.25, 880.0, 783.99, 659.25, 587.33, 523.25];
  const BASS = [130.81, 196.0, 146.83, 196.0, 174.61, 196.0, 130.81, 196.0];

  return {
    /** Call from any click/keypress; safe to call repeatedly. */
    unlock() {
      if (ensureContext()) startEngine();
    },

    get muted() {
      return muted;
    },

    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.85;
      return muted;
    },

    /** Engine pitch/volume from the player's speed and throttle. */
    setEngine(speedRatio, throttle, boosting) {
      if (!ctx || !engineOsc) return;
      const now = ctx.currentTime;
      const rev = 62 + speedRatio * 175 + (throttle > 0 ? 26 : 0) + (boosting ? 34 : 0);
      engineOsc.frequency.setTargetAtTime(rev, now, 0.06);
      engineOsc2.frequency.setTargetAtTime(rev * 1.494, now, 0.06);
      engineFilter.frequency.setTargetAtTime(520 + speedRatio * 1500, now, 0.08);
      engineGain.gain.setTargetAtTime(0.028 + speedRatio * 0.05 + (throttle > 0 ? 0.02 : 0), now, 0.09);
    },

    silenceEngine() {
      if (!ctx || !engineGain) return;
      engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    },

    /** Advance the music loop; call every frame with dt and whether racing. */
    updateMusic(dt, playing) {
      if (!ctx || !playing || muted) return;
      musicTimer -= dt;
      if (musicTimer > 0) return;
      musicTimer = 0.235;
      const note = MELODY[musicStep % MELODY.length];
      tone({ freq: note, type: 'triangle', duration: 0.34, volume: 0.075 });
      if (musicStep % 2 === 0) {
        tone({ freq: BASS[(musicStep / 2) % BASS.length], type: 'sine', duration: 0.5, volume: 0.11 });
      }
      if (musicStep % 4 === 2) noiseBurst({ duration: 0.05, volume: 0.03, filterFreq: 6000 });
      musicStep += 1;
    },

    countdownBeep(final) {
      if (!ensureContext()) return;
      tone({ freq: final ? 1046.5 : 523.25, type: 'square', duration: final ? 0.55 : 0.22, volume: 0.16 });
    },

    pickup() {
      tone({ freq: 880, endFreq: 1568, type: 'sine', duration: 0.22, volume: 0.18 });
      tone({ freq: 1318.5, type: 'triangle', duration: 0.3, volume: 0.12, delay: 0.07 });
    },

    mangoChime() {
      tone({ freq: 1568, endFreq: 2093, type: 'sine', duration: 0.16, volume: 0.1 });
    },

    turbo() {
      noiseBurst({ duration: 0.65, volume: 0.22, filterFreq: 500, sweepTo: 3400 });
      tone({ freq: 220, endFreq: 880, type: 'sawtooth', duration: 0.5, volume: 0.07 });
    },

    miniTurbo() {
      noiseBurst({ duration: 0.35, volume: 0.15, filterFreq: 800, sweepTo: 2600 });
    },

    shieldUp() {
      tone({ freq: 659.25, endFreq: 987.77, type: 'sine', duration: 0.35, volume: 0.14 });
      tone({ freq: 1318.5, type: 'sine', duration: 0.4, volume: 0.07, delay: 0.1 });
    },

    shieldPop() {
      noiseBurst({ duration: 0.25, volume: 0.2, filterFreq: 1800, sweepTo: 500 });
      tone({ freq: 987.77, endFreq: 493.88, type: 'triangle', duration: 0.25, volume: 0.14 });
    },

    peelDrop() {
      tone({ freq: 392, endFreq: 196, type: 'sine', duration: 0.18, volume: 0.12 });
    },

    spinOut() {
      tone({ freq: 900, endFreq: 180, type: 'square', duration: 0.7, volume: 0.1 });
      noiseBurst({ duration: 0.4, volume: 0.1, filterFreq: 2400, sweepTo: 700 });
    },

    coconutFire() {
      noiseBurst({ duration: 0.18, volume: 0.16, filterFreq: 900, sweepTo: 2200 });
      tone({ freq: 330, endFreq: 660, type: 'triangle', duration: 0.16, volume: 0.1 });
    },

    coconutHit() {
      tone({ freq: 140, endFreq: 60, type: 'sine', duration: 0.3, volume: 0.3 });
      noiseBurst({ duration: 0.22, volume: 0.2, filterFreq: 700 });
    },

    starPower() {
      const notes = [1046.5, 1318.5, 1568, 2093];
      notes.forEach((freq, i) => tone({ freq, type: 'triangle', duration: 0.3, volume: 0.13, delay: i * 0.08 }));
    },

    bump() {
      tone({ freq: 110, endFreq: 70, type: 'sine', duration: 0.14, volume: 0.16 });
    },

    lapChime(finalLap) {
      const notes = finalLap ? [783.99, 987.77, 1174.66, 1568] : [659.25, 987.77];
      notes.forEach((freq, i) => tone({ freq, type: 'triangle', duration: 0.32, volume: 0.14, delay: i * 0.09 }));
    },

    positionUp() {
      tone({ freq: 783.99, endFreq: 1174.66, type: 'sine', duration: 0.18, volume: 0.1 });
    },

    click() {
      tone({ freq: 740, type: 'triangle', duration: 0.07, volume: 0.1 });
    },

    finishJingle(won) {
      const notes = won
        ? [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5]
        : [523.25, 587.33, 659.25, 587.33, 523.25];
      notes.forEach((freq, i) =>
        tone({ freq, type: 'triangle', duration: 0.42, volume: 0.16, delay: i * 0.16 }),
      );
      noiseBurst({ duration: 0.8, volume: 0.08, filterFreq: 5000, delay: 0.1 });
    },

    get started() {
      return started;
    },
  };
}
