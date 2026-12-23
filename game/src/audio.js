// audio.js — the whole soundtrack is synthesised in the browser with
// WebAudio. No audio files, nothing fetched. A two-oscillator engine
// putter follows the player's speed, filtered noise screeches through
// drifts, and the groove chain climbs a pentatonic ladder note by note
// so a long steal literally sounds like it is rising.

let audioCtx = null;
let masterBus = null;
let engineOsc = null;
let engineSub = null;
let engineFilter = null;
let engineLevel = null;
let screechSource = null;
let screechFilter = null;
let screechLevel = null;

export let soundMuted = false;

/** Create (or resume) the audio graph. Safe to call on every gesture. */
export function initAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return;
  audioCtx = new Ctor();
  masterBus = audioCtx.createGain();
  masterBus.gain.value = soundMuted ? 0 : 0.5;
  masterBus.connect(audioCtx.destination);

  // Engine voice: detuned saw + square sub through a tracking lowpass.
  engineOsc = audioCtx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineOsc.frequency.value = 72;
  engineSub = audioCtx.createOscillator();
  engineSub.type = 'square';
  engineSub.frequency.value = 36;
  engineFilter = audioCtx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 640;
  engineFilter.Q.value = 2;
  engineLevel = audioCtx.createGain();
  engineLevel.gain.value = 0;
  engineOsc.connect(engineFilter);
  engineSub.connect(engineFilter);
  engineFilter.connect(engineLevel);
  engineLevel.connect(masterBus);
  engineOsc.start();
  engineSub.start();

  // Drift screech: a looping white-noise buffer behind a bandpass whose
  // centre wobbles while the tyres are lit.
  const noiseLength = audioCtx.sampleRate;
  const noiseBuffer = audioCtx.createBuffer(1, noiseLength, audioCtx.sampleRate);
  const channel = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseLength; i++) channel[i] = Math.random() * 2 - 1;
  screechSource = audioCtx.createBufferSource();
  screechSource.buffer = noiseBuffer;
  screechSource.loop = true;
  screechFilter = audioCtx.createBiquadFilter();
  screechFilter.type = 'bandpass';
  screechFilter.frequency.value = 1500;
  screechFilter.Q.value = 6;
  screechLevel = audioCtx.createGain();
  screechLevel.gain.value = 0;
  screechSource.connect(screechFilter);
  screechFilter.connect(screechLevel);
  screechLevel.connect(masterBus);
  screechSource.start();
}

export function setSoundMuted(muted) {
  soundMuted = muted;
  if (masterBus) masterBus.gain.value = muted ? 0 : 0.5;
}

/** Continuous voices, updated once per frame from the player's kart. */
export function engineHum(speedFraction, drifting, racing) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const rpm = 64 + speedFraction * 214;
  engineOsc.frequency.setTargetAtTime(rpm, now, 0.05);
  engineSub.frequency.setTargetAtTime(rpm / 2, now, 0.05);
  engineFilter.frequency.setTargetAtTime(430 + speedFraction * 1520, now, 0.08);
  engineLevel.gain.setTargetAtTime(racing ? 0.055 + speedFraction * 0.05 : 0, now, 0.09);
  screechLevel.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, now, 0.05);
  if (drifting) {
    screechFilter.frequency.setTargetAtTime(1220 + Math.sin(now * 23) * 330, now, 0.03);
  }
}

function blip(freq, seconds, { wave = 'sine', volume = 0.16, glideTo = 0, delay = 0 } = {}) {
  if (!audioCtx) return;
  const start = audioCtx.currentTime + delay;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(freq, start);
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + glideTo), start + seconds);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(volume, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + seconds);
  osc.connect(gain);
  gain.connect(masterBus);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

function noiseHit(seconds, volume, cutoff, delay = 0) {
  if (!audioCtx) return;
  const start = audioCtx.currentTime + delay;
  const frames = Math.floor(audioCtx.sampleRate * seconds);
  const buffer = audioCtx.createBuffer(1, frames, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;
  const lowpass = audioCtx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = cutoff;
  const gain = audioCtx.createGain();
  gain.gain.value = volume;
  source.connect(lowpass);
  lowpass.connect(gain);
  gain.connect(masterBus);
  source.start(start);
}

const CHAIN_LADDER = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093];

export const sounds = {
  click: () => blip(880, 0.07, { wave: 'triangle', volume: 0.1 }),
  countdownBeep: (go) => blip(go ? 1180 : 520, go ? 0.5 : 0.18, { wave: 'square', volume: 0.12 }),
  boxPickup: () => {
    blip(740, 0.09, { wave: 'triangle' });
    blip(1108, 0.12, { wave: 'triangle', delay: 0.07 });
  },
  rouletteTick: () => blip(1500, 0.03, { wave: 'square', volume: 0.045 }),
  itemLocked: () => {
    blip(988, 0.1, { wave: 'triangle' });
    blip(1319, 0.16, { wave: 'triangle', delay: 0.08 });
  },
  boostFired: (tier = 1) => {
    noiseHit(0.45, 0.14, 2600);
    blip(320 + tier * 140, 0.4, { wave: 'sawtooth', volume: 0.06, glideTo: 620 });
  },
  grooveNote: (chain) => blip(CHAIN_LADDER[Math.min(Math.max(chain - 1, 0), CHAIN_LADDER.length - 1)], 0.16, { volume: 0.13 }),
  grooveStolen: () => {
    blip(1568, 0.1, { wave: 'triangle', volume: 0.14 });
    blip(2093, 0.2, { wave: 'triangle', volume: 0.14, delay: 0.06 });
  },
  slipstreamBurst: () => noiseHit(0.5, 0.07, 1800),
  spunOut: () => blip(700, 0.5, { wave: 'sawtooth', volume: 0.09, glideTo: -520 }),
  explosion: () => {
    noiseHit(0.55, 0.3, 900);
    blip(90, 0.5, { volume: 0.3, glideTo: -50 });
  },
  lightningZap: () => {
    blip(1900, 0.22, { wave: 'square', volume: 0.08, glideTo: -1500 });
    noiseHit(0.18, 0.1, 5000);
  },
  splat: () => noiseHit(0.25, 0.18, 700),
  springBoing: () => blip(300, 0.32, { volume: 0.16, glideTo: 900 }),
  shieldUp: () => blip(1047, 0.35, { volume: 0.1, glideTo: 300 }),
  lapDone: () => {
    blip(784, 0.12, { wave: 'triangle' });
    blip(1047, 0.2, { wave: 'triangle', delay: 0.1 });
  },
  finalLap: () => [659, 784, 1047].forEach((f, i) => blip(f, 0.18, { wave: 'triangle', delay: i * 0.11 })),
  fanfare: () => {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => blip(f, 0.34, { wave: 'square', volume: 0.07, delay: i * 0.16 }));
    noiseHit(0.8, 0.05, 6000, 0.2);
  },
  jingle: () => [440, 554, 659, 880].forEach((f, i) => blip(f, 0.22, { wave: 'triangle', volume: 0.09, delay: i * 0.13 })),
};
