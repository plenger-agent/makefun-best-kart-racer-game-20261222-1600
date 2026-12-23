// driftline.js — DRIFTLINE GP entry point: game state, race/cup flow, input,
// camera and the main loop. The hook: every drift paints a glowing groove
// line on the road for ~6 seconds; any kart riding a groove boosts along it,
// so your best line is also your rivals' best shortcut. 3 tracks, 8 karts,
// 12 items, a 3-race cup with points and a podium.
//
// Controls: W/↑ drive · S/↓ brake · A D steer · SHIFT drift · SPACE item
//           P/Esc pause · R restart · M mute · mouse for menus

import { CIRCUITS, bakeCircuit, scatterProps, clamp, lerp, mulberry } from './circuits.js';
import { makeKart, stepKart, collideKarts, rankKarts, pruneGrooves, stepParticles, puff, layGroove } from './field.js';
import { stepArsenal, useItem } from './arsenal.js';
import { paintWorld } from './paint.js';
import { drawHUD, drawMenu, drawCountdown, drawResults, drawPause, CUP_POINTS } from './interface.js';
import { wakeAudio, engineSound, setMuted, muted, sfx } from './synth.js';

const W = 1280, H = 720;
const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');

const G = {
  phase: 'menu',           // menu | countdown | race | results
  paused: false, frozen: false,
  time: 0, raceTime: 0, countdown: 0, goFlash: 0, lastBeep: 99,
  track: null, props: [], boxes: [], karts: [], player: null, standings: [],
  grooves: [], grooveSeq: 0, hazards: [], shots: [], particles: [], confetti: [],
  camera: { x: 0, y: 0, zoom: 1 }, shake: 0, flash: 0,
  banner: null, buttons: [], mouse: { x: -99, y: -99 },
  menuTrack: 1, menuTracks: CIRCUITS.map(bakeCircuit),
  cup: null, cupRank: 0, finishTimer: -1, resultsCounted: false,
  keys: new Set(), lastItemUse: null,
};
window.__driftline = G; // handy for debugging; harmless in play

// ---- race setup -------------------------------------------------------------
function setupRace(trackIdx) {
  const def = CIRCUITS[trackIdx];
  G.track = bakeCircuit(def);
  const { props, boxes } = scatterProps(G.track, 1234 + trackIdx * 777);
  G.props = props; G.boxes = boxes;
  G.karts = [];
  // Grid order: rivals shuffled by seed, player starts 8th and carves through.
  const order = [1, 2, 3, 4, 5, 6, 7].sort(() => 0.5 - Math.random());
  order.forEach((rosterIdx, slot) => G.karts.push(makeKart(rosterIdx, slot, G.track)));
  G.player = makeKart(0, 7, G.track);
  G.karts.push(G.player);
  G.grooves = []; G.hazards = []; G.shots = []; G.particles = []; G.confetti = [];
  G.raceTime = 0; G.banner = null; G.finishTimer = -1; G.resultsCounted = false;
  G.standings = rankKarts(G);
  snapCamera();
}

function startRace(trackIdx, { cup = null } = {}) {
  setupRace(trackIdx);
  G.cup = cup;
  G.phase = 'countdown';
  G.countdown = 3.6; G.lastBeep = 99; G.goFlash = 0; G.paused = false;
  wakeAudio();
}

function snapCamera() {
  const p = G.player;
  G.camera.x = p.x + Math.cos(p.ang) * 60;
  G.camera.y = p.y + Math.sin(p.ang) * 60;
  G.camera.zoom = 1.02;
}

G.onPlayerFinish = () => {
  sfx.fanfare();
  G.banner = { text: G.player.place === 1 ? '🏁 FIRST PLACE!' : `🏁 FINISHED ${G.player.place}`, until: G.time + 2.4, color: '#ffd23e' };
  spawnConfetti(160);
  G.finishTimer = 2.2; // brief victory roll, then the podium
};

function spawnConfetti(n) {
  const colors = ['#ffcf3e', '#ff2e88', '#22e6ff', '#7dff9a', '#c86bff', '#ff7a45'];
  for (let i = 0; i < n; i++) {
    G.confetti.push({ x: Math.random() * W, y: -30 - Math.random() * 320, vx: (Math.random() - 0.5) * 60,
                      vy: 90 + Math.random() * 150, rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 7,
                      s: 7 + Math.random() * 8, color: colors[i % colors.length] });
  }
}

function enterResults() {
  // Project unfinished rivals' times so the table is complete.
  for (const kart of G.karts) {
    if (!kart.finished) {
      const remaining = (G.track.def.laps * G.track.count - kart.progress) * G.track.spacing;
      kart.finishTime = G.raceTime + Math.max(1.5, remaining / 330);
      kart.finished = true; kart.projected = true;
    }
  }
  G.standings = rankKarts(G);
  if (G.cup && !G.resultsCounted) {
    G.standings.forEach((kart, i) => { G.cup.points[kart.id] += CUP_POINTS[i]; });
    G.resultsCounted = true;
    const cupOrder = [...G.karts].sort((a, b) => G.cup.points[b.id] - G.cup.points[a.id]);
    G.cupRank = cupOrder.findIndex((k) => k.isPlayer) + 1;
  }
  if (G.confetti.length < 60) spawnConfetti(130);
  G.phase = 'results';
}

// ---- input ------------------------------------------------------------------
const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift', Space: 'item',
};
window.addEventListener('keydown', (e) => {
  wakeAudio();
  if (KEYMAP[e.code]) { G.keys.add(KEYMAP[e.code]); e.preventDefault(); }
  if (e.code === 'KeyM') setMuted(!muted);
  if (e.code === 'KeyP' || e.code === 'Escape') {
    if (G.phase === 'race' || G.phase === 'countdown') G.paused = !G.paused;
  }
  if (e.code === 'KeyR' && (G.phase === 'race' || G.phase === 'countdown')) {
    startRace(CIRCUITS.indexOf(G.track.def), { cup: G.cup });
  }
  if (e.code === 'Enter') {
    if (G.phase === 'menu') startRace(G.menuTrack);
    else if (G.phase === 'results') advanceFromResults();
  }
  if (G.phase === 'menu' && ['Digit1', 'Digit2', 'Digit3'].includes(e.code)) {
    G.menuTrack = Number(e.code.slice(-1)) - 1;
    setupRace(G.menuTrack); sfx.click();
  }
});
window.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) G.keys.delete(KEYMAP[e.code]); });

function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left) / rect.width * W, y: (e.clientY - rect.top) / rect.height * H };
}
canvas.addEventListener('mousemove', (e) => { G.mouse = canvasPos(e); });
canvas.addEventListener('click', (e) => {
  wakeAudio();
  const pos = canvasPos(e);
  const hit = [...G.buttons].reverse().find((b) => pos.x >= b.x && pos.x <= b.x + b.w && pos.y >= b.y && pos.y <= b.y + b.h);
  if (hit) activate(hit.action);
});

function advanceFromResults() {
  if (G.cup && G.cup.race < 2) {
    G.cup.race++;
    startRace((G.cup.startTrack + G.cup.race) % 3, { cup: G.cup });
  } else if (G.cup) {
    G.cup = null; G.phase = 'menu'; setupRace(G.menuTrack);
  } else {
    startRace(CIRCUITS.indexOf(G.track.def));
  }
}

function activate(action) {
  sfx.click();
  if (action.startsWith('track:')) {
    G.menuTrack = Number(action.slice(6));
    setupRace(G.menuTrack);
  } else if (action === 'single') startRace(G.menuTrack);
  else if (action === 'cup') {
    startRace(G.menuTrack, { cup: { race: 0, startTrack: G.menuTrack, points: new Array(8).fill(0) } });
  } else if (action === 'next' || action === 'again') advanceFromResults();
  else if (action === 'menu') { G.cup = null; G.paused = false; G.phase = 'menu'; setupRace(G.menuTrack); }
  else if (action === 'resume') G.paused = false;
  else if (action === 'restart') { G.paused = false; startRace(CIRCUITS.indexOf(G.track.def), { cup: G.cup }); }
}

function readPlayerInput() {
  const inp = G.player.input, k = G.keys;
  inp.throttle = k.has('up') ? 1 : 0;
  inp.brake = k.has('down') ? 1 : 0;
  inp.steer = (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0);
  inp.drift = k.has('drift');
  inp.useItem = k.has('item');
  if (inp.useItem && G.phase === 'race') { useItem(G, G.player); G.keys.delete('item'); }
}

// ---- simulation ---------------------------------------------------------------
function simulate(dt) {
  G.time += dt;
  if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 1.6);
  if (G.goFlash > 0) G.goFlash = Math.max(0, G.goFlash - dt);

  if (G.phase === 'menu') {
    // Attract mode: the whole field cruises the selected circuit behind the menu.
    G.raceTime += dt;
    G.player.isPlayer = false;
    for (const kart of G.karts) stepKart(G, kart, dt);
    G.player.isPlayer = true;
    collideKarts(G); stepArsenal(G, dt); pruneGrooves(G); stepParticles(G, dt);
    G.standings = rankKarts(G);
    const focus = G.standings[2] || G.player;
    G.camera.x = lerp(G.camera.x, focus.x, Math.min(1, dt * 1.6));
    G.camera.y = lerp(G.camera.y, focus.y, Math.min(1, dt * 1.6));
    G.camera.zoom = lerp(G.camera.zoom, 0.78, Math.min(1, dt * 1.6));
    return;
  }

  if (G.phase === 'countdown') {
    G.countdown -= dt;
    const beepAt = Math.ceil(G.countdown);
    if (beepAt !== G.lastBeep && G.countdown > 0 && G.countdown <= 3.05) {
      G.lastBeep = beepAt; sfx.countBeep(false);
    }
    // Revving on the grid: tiny shake, exhaust puffs.
    for (const kart of G.karts) {
      if (Math.random() < 0.3) {
        puff(G, kart.x - Math.cos(kart.ang) * 26, kart.y - Math.sin(kart.ang) * 26,
             { n: 1, color: 'rgba(220,225,245,0.8)', speed: 36, life: 0.5, size: 4 });
      }
    }
    stepParticles(G, dt);
    if (G.countdown <= 0) {
      G.phase = 'race'; G.goFlash = 0.9; sfx.countBeep(true);
      G.banner = { text: 'GO! PAINT YOUR LINE!', until: G.time + 1.5, color: '#7dff9a' };
      for (const kart of G.karts) kart.lapStart = 0;
    }
    followCamera(dt, 0.92);
    return;
  }

  if (G.phase === 'race') {
    G.raceTime += dt;
    readPlayerInput();
    for (const kart of G.karts) {
      if (!kart.isPlayer && kart.input.useItem) { useItem(G, kart); kart.input.useItem = false; }
      stepKart(G, kart, dt);
    }
    collideKarts(G);
    stepArsenal(G, dt);
    pruneGrooves(G);
    stepParticles(G, dt);
    G.standings = rankKarts(G);
    if (G.finishTimer > 0) {
      G.finishTimer -= dt;
      if (G.finishTimer <= 0) enterResults();
    }
    followCamera(dt, 1.02);
    const pl = G.player;
    engineSound(clamp(Math.abs(pl.speed) / 640, 0, 1), pl.drifting, true);
    return;
  }

  if (G.phase === 'results') {
    stepParticles(G, dt);
    for (const c of G.confetti) {
      c.x += c.vx * dt + Math.sin(G.time * 3 + c.rot) * 22 * dt;
      c.y += c.vy * dt; c.rot += c.vr * dt;
      if (c.y > H + 24) { c.y = -24; c.x = Math.random() * W; }
    }
    engineSound(0, false, false);
  }
}

function followCamera(dt, baseZoom) {
  const p = G.player;
  const lookX = p.x + p.vx * 0.34 + Math.cos(p.ang) * 46;
  const lookY = p.y + p.vy * 0.34 + Math.sin(p.ang) * 46;
  const k = Math.min(1, dt * 4.2);
  G.camera.x = lerp(G.camera.x, lookX, k);
  G.camera.y = lerp(G.camera.y, lookY, k);
  const speedZoom = baseZoom - clamp(Math.abs(p.speed) / 640, 0, 1) * 0.1 + (p.boostT > 0 ? -0.045 : 0);
  G.camera.zoom = lerp(G.camera.zoom, speedZoom, Math.min(1, dt * 2));
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 26);
}

// ---- render -------------------------------------------------------------------
function render() {
  G.buttons = [];
  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (G.shake > 0) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  paintWorld(ctx, G, W, H);
  ctx.restore();
  if (G.phase === 'menu') drawMenu(ctx, G, W, H);
  else if (G.phase === 'results') drawResults(ctx, G, W, H);
  else {
    drawHUD(ctx, G, W, H);
    if (G.phase === 'countdown') drawCountdown(ctx, G, W, H);
  }
  if (G.paused) drawPause(ctx, G, W, H);
}

let lastTs = 0, accumulator = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, lastTs ? (ts - lastTs) / 1000 : 0.016);
  lastTs = ts;
  if (!G.paused && !G.frozen) {
    accumulator += dt;
    const step = 1 / 60;
    let guard = 0;
    while (accumulator >= step && guard++ < 4) { simulate(step); accumulator -= step; }
    if (guard >= 4) accumulator = 0;
  }
  render();
  if (G.frozen) window.__ready = true;
}

// ---- staged screenshot scenes (?shot=cover|grid|chaos|podium) ----------------
// Real renders of the real simulation: warm the race up with every kart under
// AI control, dress the moment, then freeze one frame for the camera.
function warmUp(seconds) {
  G.phase = 'race';
  G.player.isPlayer = false;
  // Staging only: a slightly heroic player kart so shots show mid-pack action.
  G.player.stats = { ...G.player.stats, speed: 1.13, grip: 1.08 };
  const step = 1 / 60;
  for (let t = 0; t < seconds; t += step) {
    G.time += step; G.raceTime += step;
    for (const kart of G.karts) {
      if (kart.input.useItem) { useItem(G, kart); kart.input.useItem = false; }
      stepKart(G, kart, step);
    }
    collideKarts(G); stepArsenal(G, step); pruneGrooves(G); stepParticles(G, step);
  }
  G.player.isPlayer = true;
  G.standings = rankKarts(G);
}

// Dress a frozen frame: clear status effects the warm-up inflicted, and lay a
// fresh groove ribbon behind a kart so the hook reads instantly.
function clearStates() {
  for (const kart of G.karts) { kart.inkT = 0; kart.shrinkT = 0; kart.spinT = 0; }
  G.flash = 0; G.shake = 0;
}
function ribbonBehind(kart, segments = 16) {
  for (let i = 0; i < segments; i++) {
    const back = 20 + i * 26;
    const bend = Math.sin(i * 0.32) * 34;
    const px = kart.x - Math.cos(kart.ang) * back - Math.sin(kart.ang) * bend;
    const py = kart.y - Math.sin(kart.ang) * back + Math.cos(kart.ang) * bend;
    G.grooves.push({ id: ++G.grooveSeq, x: px, y: py, px: px + Math.cos(kart.ang) * 26, py: py + Math.sin(kart.ang) * 26,
                     owner: kart.id, color: kart.paint, born: G.time - i * 0.16, life: 6 });
  }
}

function stageShot(name) {
  Math.random = mulberry({ cover: 20261223, grid: 7, chaos: 424242, podium: 99 }[name] ?? 1);
  if (name === 'grid') {
    setupRace(2); // Volcano Sunset
    G.phase = 'countdown'; G.countdown = 2.35;
    // Camera close behind the grid, whole field + start band in frame.
    const s0 = G.track.samples[0];
    G.camera.x = s0.x - s0.tx * 205; G.camera.y = s0.y - s0.ty * 205; G.camera.zoom = 1.0;
    G.raceTime = 0;
  } else if (name === 'cover') {
    setupRace(1); // Neon Night Market
    warmUp(26);
    clearStates();
    const pl = G.player;
    pl.item = 'rocket'; pl.roulette = 0;
    pl.grooveChain = 14; pl.grooveBoostT = 0.3; pl.boostT = 0.8; pl.boostPower = 1.1;
    pl.drifting = true; pl.driftTier = 2; pl.driftCharge = 1.25;
    pl.vx = Math.cos(pl.ang) * 540; pl.vy = Math.sin(pl.ang) * 540; pl.speed = 540;
    ribbonBehind(pl, 18);
    for (const rival of G.standings.filter((k) => !k.isPlayer).slice(0, 3)) ribbonBehind(rival, 12);
    G.banner = { text: 'GROOVE STOLEN x14!', until: G.time + 9, color: '#ffd23e' };
    snapCamera(); G.camera.zoom = 1.04;
  } else if (name === 'chaos') {
    setupRace(0); // Mango Coast
    warmUp(30);
    clearStates();
    const pl = G.player;
    pl.roulette = 0.6; pl.rouletteShown = 'lightning'; pl.item = null;
    pl.grooveChain = 9; pl.grooveBoostT = 0.3; pl.boostT = 0.5; pl.boostPower = 0.9;
    pl.drifting = true; pl.driftTier = 1; pl.driftCharge = 0.6;
    ribbonBehind(pl, 14);
    const fx = Math.cos(pl.ang), fy = Math.sin(pl.ang);
    G.hazards.push({ kind: 'banana', x: pl.x + fx * 128 - fy * 40, y: pl.y + fy * 128 + fx * 40, owner: 3, born: G.time - 2, r: 17 });
    G.hazards.push({ kind: 'oil', x: pl.x + fx * 196 + fy * 52, y: pl.y + fy * 196 - fx * 52, owner: 1, born: G.time - 2, r: 34 });
    G.shots.push({ kind: 'coconut', x: pl.x + fx * 96, y: pl.y + fy * 96, vx: fx * 200, vy: fy * 200, owner: 2, born: G.time, fuse: 0.55 });
    G.shots.push({ kind: 'rocket', x: pl.x - fx * 150 - fy * 70, y: pl.y - fy * 150 + fx * 70, vx: fx * 300, vy: fy * 300, ang: pl.ang, owner: 4, born: G.time, target: pl.id, fuse: 4 });
    const rival = G.standings.find((k) => !k.isPlayer);
    if (rival) { rival.shrinkT = 2.4; rival.shieldT = 5; ribbonBehind(rival, 12); }
    puff(G, pl.x + fx * 240, pl.y + fy * 240, { n: 26, color: '#ff9a3e', speed: 240, life: 0.7, size: 7, glow: true });
    G.banner = { text: 'GROOVE STOLEN x9!', until: G.time + 9, color: '#ffd23e' };
    snapCamera(); G.camera.zoom = 1.0;
  } else if (name === 'podium') {
    setupRace(0);
    G.cup = { race: 2, startTrack: 1, points: [42, 38, 35, 29, 24, 19, 13, 8] };
    G.raceTime = 148.4;
    G.karts.forEach((kart, i) => {
      kart.finished = true;
      kart.finishTime = kart.isPlayer ? 148.4 : 148.4 + (i + 1) * 2.7;
      kart.progress = G.track.count * 3 - (kart.isPlayer ? 0 : (i + 1) * 60);
      kart.bestLap = 47.2; kart.painted = 96; kart.steals = 23;
    });
    G.player.bestLap = 46.8;
    G.standings = rankKarts(G);
    G.standings.forEach((kart, i) => { G.cup.points[kart.id] = [42, 38, 34, 30, 26, 21, 15, 9][i]; });
    G.cupRank = 1;
    spawnConfetti(170);
    for (const c of G.confetti) c.y = Math.random() * H * 0.85;
    G.phase = 'results';
    snapCamera();
  }
  G.frozen = true;
  render();
  window.__ready = true;
}

// ---- boot ---------------------------------------------------------------------
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  stageShot(shot);
} else {
  setupRace(G.menuTrack);
  G.phase = 'menu';
  // Let the attract field get rolling so the menu backdrop is alive.
  warmUp(7);
  G.phase = 'menu'; G.raceTime = 0;
}
requestAnimationFrame(frame);
