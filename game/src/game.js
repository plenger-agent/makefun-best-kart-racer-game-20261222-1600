// game.js — DRIFTLINE GP entry: state, race/cup flow, input, camera,
// fixed-step loop. Drifting paints a stealable glowing groove; riding
// any groove boosts and grows the chain. 3 tracks, 8 karts, 12 items.
// W/S drive/brake, A/D steer, SHIFT drift, SPACE item, G ghost,
// 1/2/3 circuit, P pause, R restart, M mute, mouse for menus.

import { TRACKS, buildTrack, dressTrack, clampTo, mix, seededRng } from './tracks.js';
import {
  spawnKart, updateKart, separateKarts, computeOrder,
  cullGrooves, updateSparks, emitSparks,
} from './racers.js';
import { updateItems, fireItem } from './items.js';
import { paintScene } from './render.js';
import { paintHud, paintMenu, paintCountdown, paintResults, paintPause, CUP_POINTS } from './hud.js';
import { initAudio, engineHum, setSoundMuted, soundMuted, sounds } from './audio.js';
import {
  createFestival, noteRaceEvent,
  updateFestival, drawBadgeShelf, toggleGhost,
} from './festival.js';

const VIEW_W = 1280;
const VIEW_H = 720;
const canvas = document.getElementById('screen');
const ctx = canvas.getContext('2d');

const G = {
  phase: 'menu', // menu | countdown | race | results
  paused: false,
  frozen: false,
  clock: 0,
  raceClock: 0,
  countdownFor: 0,
  goFlashFor: 0,
  lastBeepSecond: 99,
  track: null,
  props: [],
  boxes: [],
  karts: [],
  player: null,
  order: [],
  grooves: [],
  grooveCounter: 0,
  hazards: [],
  projectiles: [],
  sparks: [],
  confetti: [],
  camera: { x: 0, y: 0, zoom: 1 },
  shake: 0,
  flash: 0,
  banner: null,
  buttons: [],
  mouse: { x: -99, y: -99 },
  menuChoice: 1,
  menuTracks: TRACKS.map(buildTrack),
  cup: null,
  cupPlace: 0,
  finishCountdown: -1,
  resultsBanked: false,
  keysDown: new Set(),
  lastItemUse: null,
  onPlayerFinish: null,
  festival: createFestival(),
};
window.__driftline = G; // handy while debugging; harmless in play

// ---- race setup ----
function prepareRace(trackIndex) {
  const definition = TRACKS[trackIndex];
  G.track = buildTrack(definition);
  const dressed = dressTrack(G.track, 1234 + trackIndex * 777);
  G.props = dressed.props;
  G.boxes = dressed.boxes;

  G.karts = [];
  // Rivals shuffle across the front seven slots; the player starts eighth
  // and has to carve through the whole pack.
  const rivalSlots = [1, 2, 3, 4, 5, 6, 7].sort(() => 0.5 - Math.random());
  rivalSlots.forEach((lineupIndex, slot) => {
    G.karts.push(spawnKart(lineupIndex, slot, G.track));
  });
  G.player = spawnKart(0, 7, G.track);
  G.karts.push(G.player);

  G.grooves = [];
  G.hazards = [];
  G.projectiles = [];
  G.sparks = [];
  G.confetti = [];
  G.raceClock = 0;
  G.banner = null;
  G.finishCountdown = -1;
  G.resultsBanked = false;
  G.order = computeOrder(G);
  noteRaceEvent(G.festival, { kind: 'race-start' });
  snapCameraToPlayer();
}

function beginRace(trackIndex, cup = null) {
  prepareRace(trackIndex);
  G.cup = cup;
  G.phase = 'countdown';
  G.countdownFor = 3.6;
  G.lastBeepSecond = 99;
  G.goFlashFor = 0;
  G.paused = false;
  initAudio();
}

function snapCameraToPlayer() {
  const p = G.player;
  G.camera.x = p.x + Math.cos(p.heading) * 60;
  G.camera.y = p.y + Math.sin(p.heading) * 60;
  G.camera.zoom = 1.02;
}

function rainConfetti(count) {
  const tints = ['#ffcf3e', '#ff2e88', '#22e6ff', '#7dff9a', '#c86bff', '#ff7a45'];
  for (let i = 0; i < count; i++) {
    G.confetti.push({
      x: Math.random() * VIEW_W,
      y: -30 - Math.random() * 320,
      vx: (Math.random() - 0.5) * 60,
      vy: 90 + Math.random() * 150,
      rotation: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 7,
      size: 7 + Math.random() * 8,
      tint: tints[i % tints.length],
    });
  }
}

G.onPlayerFinish = () => {
  sounds.fanfare();
  G.banner = {
    text: G.player.place === 1 ? '🏁 FIRST PLACE!' : `🏁 FINISHED ${G.player.place}`,
    until: G.clock + 2.4,
    tint: '#ffd23e',
  };
  rainConfetti(160);
  const rival = G.order.find((k) => !k.human && k.finished);
  noteRaceEvent(G.festival, {
    kind: 'finish',
    place: G.player.place,
    gap: rival ? Math.abs(G.player.finishClock - rival.finishClock) : null,
  });
  G.finishCountdown = 2.2; // a short victory roll, then the podium
};

function showResults() {
  // Project unfinished rivals' times so the table is always complete.
  for (const kart of G.karts) {
    if (!kart.finished) {
      const remainingPixels = (G.track.definition.laps * G.track.sampleCount - kart.raceDist) * G.track.spacing;
      kart.finishClock = G.raceClock + Math.max(1.5, remainingPixels / 330);
      kart.finished = true;
      kart.projected = true;
    }
  }
  G.order = computeOrder(G);
  if (G.cup && !G.resultsBanked) {
    G.order.forEach((kart, i) => { G.cup.points[kart.id] += CUP_POINTS[i]; });
    G.resultsBanked = true;
    const cupOrder = [...G.karts].sort((a, b) => G.cup.points[b.id] - G.cup.points[a.id]);
    G.cupPlace = cupOrder.findIndex((k) => k.human) + 1;
    if (G.cup.raceIndex >= 2) {
      noteRaceEvent(G.festival, { kind: 'cup', place: G.cupPlace });
    }
  }
  noteRaceEvent(G.festival, {
    kind: 'podium-talk',
    kart: G.order.find((k) => !k.human),
  });
  if (G.confetti.length < 60) rainConfetti(130);
  G.phase = 'results';
}

// ---- input ----
const KEY_BINDINGS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'drift', ShiftRight: 'drift',
  Space: 'item',
};

window.addEventListener('keydown', (event) => {
  initAudio();
  if (KEY_BINDINGS[event.code]) {
    G.keysDown.add(KEY_BINDINGS[event.code]);
    event.preventDefault();
  }
  if (event.code === 'KeyM') setSoundMuted(!soundMuted);
  if (event.code === 'KeyG') {
    const on = toggleGhost(G.festival);
    G.banner = {
      text: on ? 'GHOST ON' : 'GHOST OFF',
      until: G.clock + 1.2,
      tint: '#bffcff',
    };
  }
  if (event.code === 'KeyP' || event.code === 'Escape') {
    if (G.phase === 'race' || G.phase === 'countdown') G.paused = !G.paused;
  }
  if (event.code === 'KeyR' && (G.phase === 'race' || G.phase === 'countdown')) {
    beginRace(TRACKS.indexOf(G.track.definition), G.cup);
  }
  if (event.code === 'Enter') {
    if (G.phase === 'menu') beginRace(G.menuChoice);
    else if (G.phase === 'results') advancePastResults();
  }
  if (G.phase === 'menu' && ['Digit1', 'Digit2', 'Digit3'].includes(event.code)) {
    G.menuChoice = Number(event.code.slice(-1)) - 1;
    prepareRace(G.menuChoice);
    sounds.click();
  }
});
window.addEventListener('keyup', (event) => {
  if (KEY_BINDINGS[event.code]) G.keysDown.delete(KEY_BINDINGS[event.code]);
});

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / rect.width * VIEW_W,
    y: (event.clientY - rect.top) / rect.height * VIEW_H,
  };
}
canvas.addEventListener('mousemove', (event) => { G.mouse = canvasPoint(event); });
canvas.addEventListener('click', (event) => {
  initAudio();
  const point = canvasPoint(event);
  const hit = [...G.buttons].reverse().find(
    (b) => point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h,
  );
  if (hit) activateButton(hit.action);
});

function advancePastResults() {
  if (G.cup && G.cup.raceIndex < 2) {
    G.cup.raceIndex += 1;
    beginRace((G.cup.firstTrack + G.cup.raceIndex) % 3, G.cup);
  } else if (G.cup) {
    G.cup = null;
    G.phase = 'menu';
    prepareRace(G.menuChoice);
  } else {
    beginRace(TRACKS.indexOf(G.track.definition));
  }
}

function activateButton(action) {
  sounds.click();
  if (action.startsWith('track:')) {
    G.menuChoice = Number(action.slice(6));
    prepareRace(G.menuChoice);
  } else if (action === 'single') {
    beginRace(G.menuChoice);
  } else if (action === 'cup') {
    beginRace(G.menuChoice, {
      raceIndex: 0,
      firstTrack: G.menuChoice,
      points: new Array(8).fill(0),
    });
  } else if (action === 'next' || action === 'again') {
    advancePastResults();
  } else if (action === 'menu') {
    G.cup = null;
    G.paused = false;
    G.phase = 'menu';
    prepareRace(G.menuChoice);
  } else if (action === 'resume') {
    G.paused = false;
  } else if (action === 'restart') {
    G.paused = false;
    beginRace(TRACKS.indexOf(G.track.definition), G.cup);
  }
}

function pollPlayerControls() {
  const controls = G.player.controls;
  const keys = G.keysDown;
  controls.gas = keys.has('up') ? 1 : 0;
  controls.brake = keys.has('down') ? 1 : 0;
  controls.steer = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
  controls.drift = keys.has('drift');
  controls.fire = keys.has('item');
  if (controls.fire && G.phase === 'race') {
    fireItem(G, G.player);
    G.keysDown.delete('item');
  }
}

// ---- simulation ----
function chaseCamera(dt, baseZoom) {
  const p = G.player;
  const lookX = p.x + p.vx * 0.34 + Math.cos(p.heading) * 46;
  const lookY = p.y + p.vy * 0.34 + Math.sin(p.heading) * 46;
  const blend = Math.min(1, dt * 4.2);
  G.camera.x = mix(G.camera.x, lookX, blend);
  G.camera.y = mix(G.camera.y, lookY, blend);
  const speedZoom = baseZoom
    - clampTo(Math.abs(p.pace) / 640, 0, 1) * 0.1
    - (p.boostFor > 0 ? 0.045 : 0);
  G.camera.zoom = mix(G.camera.zoom, speedZoom, Math.min(1, dt * 2));
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 26);
}

function simulate(dt) {
  G.clock += dt;
  updateFestival(G, dt);
  if (G.flash > 0) G.flash = Math.max(0, G.flash - dt * 1.6);
  if (G.goFlashFor > 0) G.goFlashFor = Math.max(0, G.goFlashFor - dt);

  if (G.phase === 'menu') {
    // Attract mode: the full field cruises the chosen circuit behind the
    // menu, grooves and all.
    G.raceClock += dt;
    G.player.human = false;
    for (const kart of G.karts) updateKart(G, kart, dt);
    G.player.human = true;
    separateKarts(G);
    updateItems(G, dt);
    cullGrooves(G);
    updateSparks(G, dt);
    G.order = computeOrder(G);
    const focus = G.order[2] || G.player;
    G.camera.x = mix(G.camera.x, focus.x, Math.min(1, dt * 1.6));
    G.camera.y = mix(G.camera.y, focus.y, Math.min(1, dt * 1.6));
    G.camera.zoom = mix(G.camera.zoom, 0.78, Math.min(1, dt * 1.6));
    return;
  }

  if (G.phase === 'countdown') {
    G.countdownFor -= dt;
    const beepSecond = Math.ceil(G.countdownFor);
    if (beepSecond !== G.lastBeepSecond && G.countdownFor > 0 && G.countdownFor <= 3.05) {
      G.lastBeepSecond = beepSecond;
      sounds.countdownBeep(false);
    }
    // Engines revving on the grid: exhaust puffs while the lights build.
    for (const kart of G.karts) {
      if (Math.random() < 0.3) {
        emitSparks(G,
          kart.x - Math.cos(kart.heading) * 26,
          kart.y - Math.sin(kart.heading) * 26,
          { count: 1, tint: 'rgba(220,225,245,0.8)', velocity: 36, life: 0.5, radius: 4 });
      }
    }
    updateSparks(G, dt);
    if (G.countdownFor <= 0) {
      G.phase = 'race';
      G.goFlashFor = 0.9;
      sounds.countdownBeep(true);
      G.banner = { text: 'GO! PAINT YOUR LINE!', until: G.clock + 1.5, tint: '#7dff9a' };
      for (const kart of G.karts) kart.lapStartedAt = 0;
    }
    chaseCamera(dt, 0.92);
    return;
  }

  if (G.phase === 'race') {
    G.raceClock += dt;
    pollPlayerControls();
    for (const kart of G.karts) {
      if (!kart.human && kart.controls.fire) {
        fireItem(G, kart);
        kart.controls.fire = false;
      }
      updateKart(G, kart, dt);
    }
    separateKarts(G);
    updateItems(G, dt);
    cullGrooves(G);
    updateSparks(G, dt);
    G.order = computeOrder(G);
    if (G.finishCountdown > 0) {
      G.finishCountdown -= dt;
      if (G.finishCountdown <= 0) showResults();
    }
    chaseCamera(dt, 1.02);
    engineHum(clampTo(Math.abs(G.player.pace) / 640, 0, 1), G.player.drifting, true);
    return;
  }

  if (G.phase === 'results') {
    updateSparks(G, dt);
    for (const piece of G.confetti) {
      piece.x += piece.vx * dt + Math.sin(G.clock * 3 + piece.rotation) * 22 * dt;
      piece.y += piece.vy * dt;
      piece.rotation += piece.spin * dt;
      if (piece.y > VIEW_H + 24) {
        piece.y = -24;
        piece.x = Math.random() * VIEW_W;
      }
    }
    engineHum(0, false, false);
  }
}

// ---- rendering ----
function render() {
  G.buttons = [];
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  if (G.shake > 0) {
    ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  }
  paintScene(ctx, G, VIEW_W, VIEW_H);
  ctx.restore();

  if (G.phase === 'menu') {
    paintMenu(ctx, G, VIEW_W, VIEW_H);
    drawBadgeShelf(ctx, G, VIEW_W / 2, 706, true);
  } else if (G.phase === 'results') {
    paintResults(ctx, G, VIEW_W, VIEW_H);
    drawBadgeShelf(ctx, G, VIEW_W / 2, 706, true);
  }
  else {
    paintHud(ctx, G, VIEW_W, VIEW_H);
    if (G.phase === 'countdown') paintCountdown(ctx, G, VIEW_W, VIEW_H);
  }
  if (G.paused) paintPause(ctx, G, VIEW_W, VIEW_H);
}

let previousTimestamp = 0;
let accumulated = 0;
function frame(timestamp) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.05, previousTimestamp ? (timestamp - previousTimestamp) / 1000 : 0.016);
  previousTimestamp = timestamp;
  if (!G.paused && !G.frozen) {
    accumulated += elapsed;
    const step = 1 / 60;
    let guard = 0;
    while (accumulated >= step && guard < 4) {
      simulate(step);
      accumulated -= step;
      guard += 1;
    }
    if (guard >= 4) accumulated = 0;
  }
  render();
  if (G.frozen) window.__ready = true;
}

// ---- staged shots (?shot=cover|grid|chaos|podium): warm the real
// simulation up under AI control, dress the moment, freeze a frame.
function warmUpRace(seconds) {
  G.phase = 'race';
  G.player.human = false;
  // Staging only: a slightly heroic player kart so frames show the pack.
  G.player.stats = { ...G.player.stats, speed: 1.13, grip: 1.08 };
  const step = 1 / 60;
  for (let t = 0; t < seconds; t += step) {
    G.clock += step;
    G.raceClock += step;
    for (const kart of G.karts) {
      if (kart.controls.fire) {
        fireItem(G, kart);
        kart.controls.fire = false;
      }
      updateKart(G, kart, step);
    }
    separateKarts(G);
    updateItems(G, step);
    cullGrooves(G);
    updateSparks(G, step);
  }
  G.player.human = true;
  G.order = computeOrder(G);
}

function clearStatusEffects() {
  for (const kart of G.karts) {
    kart.inkFor = 0;
    kart.shrinkFor = 0;
    kart.spinFor = 0;
  }
  G.flash = 0;
  G.shake = 0;
}

/** Lay a fresh, fat groove ribbon curling away behind a kart. */
function ribbonBehind(kart, segments = 16) {
  for (let i = 0; i < segments; i++) {
    const back = 20 + i * 26;
    const bend = Math.sin(i * 0.32) * 36;
    const px = kart.x - Math.cos(kart.heading) * back - Math.sin(kart.heading) * bend;
    const py = kart.y - Math.sin(kart.heading) * back + Math.cos(kart.heading) * bend;
    G.grooves.push({
      seq: ++G.grooveCounter,
      x: px, y: py,
      fromX: px + Math.cos(kart.heading) * 26,
      fromY: py + Math.sin(kart.heading) * 26,
      owner: kart.id,
      tint: kart.livery,
      bornAt: G.clock - i * 0.14,
      ttl: 6,
    });
  }
}

function stageShot(name) {
  Math.random = seededRng({ cover: 20261223, grid: 7, chaos: 424242, podium: 99 }[name] ?? 1);

  if (name === 'grid') {
    prepareRace(2); // Volcano Sunset
    G.phase = 'countdown';
    G.countdownFor = 2.35;
    const start = G.track.samples[0];
    G.camera.x = start.x - start.dirX * 205;
    G.camera.y = start.y - start.dirY * 205;
    G.camera.zoom = 1.0;
    G.raceClock = 0;
  } else if (name === 'cover') {
    prepareRace(1); // Neon Night Market
    warmUpRace(26);
    clearStatusEffects();
    const player = G.player;
    player.item = 'rocket';
    player.rouletteFor = 0;
    player.chain = 14;
    player.grooveBoostFor = 0.3;
    player.boostFor = 0.8;
    player.boostStrength = 1.1;
    player.drifting = true;
    player.driftTier = 2;
    player.driftCharge = 1.25;
    player.vx = Math.cos(player.heading) * 540;
    player.vy = Math.sin(player.heading) * 540;
    player.pace = 540;
    ribbonBehind(player, 19);
    for (const rival of G.order.filter((k) => !k.human).slice(0, 3)) ribbonBehind(rival, 12);
    G.banner = { text: 'GROOVE STOLEN x14!', until: G.clock + 9, tint: '#ffd23e' };
    snapCameraToPlayer();
    G.camera.zoom = 1.04;
  } else if (name === 'chaos') {
    prepareRace(0); // Mango Coast
    warmUpRace(30);
    clearStatusEffects();
    const player = G.player;
    player.rouletteFor = 0.6;
    player.rouletteFace = 'lightning';
    player.item = null;
    player.chain = 9;
    player.grooveBoostFor = 0.3;
    player.boostFor = 0.5;
    player.boostStrength = 0.9;
    player.drifting = true;
    player.driftTier = 1;
    player.driftCharge = 0.6;
    ribbonBehind(player, 15);
    const noseX = Math.cos(player.heading);
    const noseY = Math.sin(player.heading);
    G.hazards.push({
      kind: 'banana',
      x: player.x + noseX * 128 - noseY * 40,
      y: player.y + noseY * 128 + noseX * 40,
      owner: 3, bornAt: G.clock - 2, radius: 17,
    });
    G.hazards.push({
      kind: 'oil',
      x: player.x + noseX * 196 + noseY * 52,
      y: player.y + noseY * 196 - noseX * 52,
      owner: 1, bornAt: G.clock - 2, radius: 34,
    });
    G.projectiles.push({
      kind: 'coconut',
      x: player.x + noseX * 96, y: player.y + noseY * 96,
      vx: noseX * 200, vy: noseY * 200,
      owner: 2, bornAt: G.clock, fuseFor: 0.55,
    });
    G.projectiles.push({
      kind: 'rocket',
      x: player.x - noseX * 150 - noseY * 70,
      y: player.y - noseY * 150 + noseX * 70,
      vx: noseX * 300, vy: noseY * 300,
      heading: player.heading, owner: 4, bornAt: G.clock,
      targetId: player.id, fuseFor: 4,
    });
    const rival = G.order.find((k) => !k.human);
    if (rival) {
      rival.shrinkFor = 2.4;
      rival.shieldFor = 5;
      ribbonBehind(rival, 12);
    }
    emitSparks(G, player.x + noseX * 240, player.y + noseY * 240, {
      count: 26, tint: '#ff9a3e', velocity: 240, life: 0.7, radius: 7, glowing: true,
    });
    G.banner = { text: 'GROOVE STOLEN x9!', until: G.clock + 9, tint: '#ffd23e' };
    snapCameraToPlayer();
    G.camera.zoom = 1.0;
  } else if (name === 'podium') {
    prepareRace(0);
    G.cup = { raceIndex: 2, firstTrack: 1, points: [42, 38, 35, 29, 24, 19, 13, 8] };
    G.raceClock = 148.4;
    G.karts.forEach((kart, i) => {
      kart.finished = true;
      kart.finishClock = kart.human ? 148.4 : 148.4 + (i + 1) * 2.7;
      kart.raceDist = G.track.sampleCount * 3 - (kart.human ? 0 : (i + 1) * 60);
      kart.bestLap = 47.2;
      kart.paintedCount = 96;
      kart.stealCount = 23;
    });
    G.player.bestLap = 46.8;
    G.order = computeOrder(G);
    G.order.forEach((kart, i) => {
      G.cup.points[kart.id] = [42, 38, 34, 30, 26, 21, 15, 9][i];
    });
    G.cupPlace = 1;
    rainConfetti(170);
    for (const piece of G.confetti) piece.y = Math.random() * VIEW_H * 0.85;
    G.phase = 'results';
    snapCameraToPlayer();
  }

  G.frozen = true;
  render();
  window.__ready = true;
}

// ---- boot ----
const requestedShot = new URLSearchParams(location.search).get('shot');
if (requestedShot) {
  stageShot(requestedShot);
} else {
  prepareRace(G.menuChoice);
  G.phase = 'menu';
  warmUpRace(7); // let the attract field get rolling behind the menu
  G.phase = 'menu';
  G.raceClock = 0;
}
requestAnimationFrame(frame);
