// synth.js — every sound in DRIFTLINE GP is synthesised live with WebAudio:
// no audio files, no network. Engine putter tracks speed, drift screech is
// filtered noise, the groove chain chimes up a pentatonic ladder as it grows,
// and the podium gets a little brass fanfare.

let ctx = null, master = null, engineOsc = null, engineGain = null, driftSrc = null, driftGain = null;
export let muted = false;

export function wakeAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
  // Engine: two detuned saws through a lowpass, pitch follows the kart.
  engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 70;
  const sub = ctx.createOscillator(); sub.type = 'square'; sub.frequency.value = 35;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 640; lp.Q.value = 2;
  engineGain = ctx.createGain(); engineGain.gain.value = 0;
  engineOsc.connect(lp); sub.connect(lp); lp.connect(engineGain); engineGain.connect(master);
  engineOsc.start(); sub.start(); engineOsc._sub = sub; engineOsc._lp = lp;
  // Drift screech: looped noise through a bandpass.
  const len = ctx.sampleRate;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  driftSrc = ctx.createBufferSource(); driftSrc.buffer = buf; driftSrc.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1500; bp.Q.value = 6;
  driftGain = ctx.createGain(); driftGain.gain.value = 0;
  driftSrc.connect(bp); bp.connect(driftGain); driftGain.connect(master); driftSrc.start();
  driftSrc._bp = bp;
}

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; }

export function engineSound(speedFrac, drifting, racing) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const rpm = 62 + speedFrac * 210;
  engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
  engineOsc._sub.frequency.setTargetAtTime(rpm / 2, t, 0.05);
  engineOsc._lp.frequency.setTargetAtTime(420 + speedFrac * 1500, t, 0.08);
  engineGain.gain.setTargetAtTime(racing ? 0.055 + speedFrac * 0.05 : 0, t, 0.09);
  driftGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, t, 0.05);
  if (drifting) driftSrc._bp.frequency.setTargetAtTime(1200 + Math.sin(t * 23) * 320, t, 0.03);
}

function tone(freq, dur, { type = 'sine', vol = 0.16, slide = 0, delay = 0 } = {}) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, freq, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(lp); lp.connect(g); g.connect(master); src.start(t0);
}

export const sfx = {
  click: () => tone(880, 0.07, { type: 'triangle', vol: 0.1 }),
  countBeep: (go) => tone(go ? 1180 : 520, go ? 0.5 : 0.18, { type: 'square', vol: 0.12 }),
  pickup: () => { tone(740, 0.09, { type: 'triangle' }); tone(1108, 0.12, { type: 'triangle', delay: 0.07 }); },
  rouletteTick: () => tone(1500, 0.03, { type: 'square', vol: 0.045 }),
  itemReady: () => { tone(988, 0.1, { type: 'triangle' }); tone(1319, 0.16, { type: 'triangle', delay: 0.08 }); },
  boost: (tier = 1) => { noiseBurst(0.45, 0.14, 2600); tone(320 + tier * 140, 0.4, { type: 'sawtooth', vol: 0.06, slide: 620 }); },
  groove: (chain) => { const scale = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760]; tone(scale[Math.min(chain - 1, scale.length - 1)], 0.16, { type: 'sine', vol: 0.13 }); },
  steal: () => { tone(1568, 0.1, { type: 'triangle', vol: 0.14 }); tone(2093, 0.2, { type: 'triangle', vol: 0.14, delay: 0.06 }); },
  slipstream: () => noiseBurst(0.5, 0.07, 1800),
  spin: () => tone(700, 0.5, { type: 'sawtooth', vol: 0.09, slide: -520 }),
  explode: () => { noiseBurst(0.55, 0.3, 900); tone(90, 0.5, { type: 'sine', vol: 0.3, slide: -50 }); },
  zap: () => { tone(1900, 0.22, { type: 'square', vol: 0.08, slide: -1500 }); noiseBurst(0.18, 0.1, 5000); },
  splat: () => noiseBurst(0.25, 0.18, 700),
  spring: () => tone(300, 0.32, { type: 'sine', vol: 0.16, slide: 900 }),
  shield: () => tone(1047, 0.35, { type: 'sine', vol: 0.1, slide: 300 }),
  lap: () => { tone(784, 0.12, { type: 'triangle' }); tone(1047, 0.2, { type: 'triangle', delay: 0.1 }); },
  finalLap: () => { [659, 784, 1047].forEach((f, i) => tone(f, 0.18, { type: 'triangle', delay: i * 0.11 })); },
  fanfare: () => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.34, { type: 'square', vol: 0.07, delay: i * 0.16 })); noiseBurst(0.8, 0.05, 6000, 0.2); },
  jingle: () => { [440, 554, 659, 880].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.09, delay: i * 0.13 })); },
};
