// Boot and the one loop: fixed-step simulation, camera-follow rendering,
// menu/pause/results interaction, event-to-sound routing and persistence of
// the player's paint job and best race time.
//
// ?shot=race|grid|items|finish (with &seed=N) stages that screenshot scene
// instead of running the loop, paints it twice and sets window.__shotReady.
import { STEP, PLAYER_PAINTS, BEST_TIME_KEY, PAINT_KEY, createRandom, ordinal } from './config.js';
import { createTrack } from './track.js';
import {
  createRace,
  resetRace,
  startCountdown,
  stepRace,
  PHASE_TITLE,
  PHASE_COUNTDOWN,
  PHASE_RACE,
  PHASE_FINISHED,
} from './race.js';
import { drawWorld } from './render.js';
import { drawHud, titleLayout, resultsLayout, pauseLayout, pointInRect } from './hud.js';
import {
  createInput,
  ACTION_CONFIRM,
  ACTION_PAUSE,
  ACTION_ITEM,
  ACTION_RESTART,
  ACTION_MUTE,
  ACTION_BACK,
} from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

const track = createTrack();
const race = createRace(track, createRandom(seed));
const audio = createAudio();

let paintIndex = readPaintIndex();
let bestMs = readBestMs();
let newBest = false;
let paused = false;

function readPaintIndex() {
  try {
    const value = Number.parseInt(window.localStorage.getItem(PAINT_KEY) ?? '0', 10);
    return Number.isInteger(value) && value >= 0 && value < PLAYER_PAINTS.length ? value : 0;
  } catch {
    return 0;
  }
}

function readBestMs() {
  try {
    const value = Number.parseInt(window.localStorage.getItem(BEST_TIME_KEY) ?? '', 10);
    return Number.isInteger(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

function store(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): the value lasts this visit only.
  }
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function announce(message) {
  status.textContent = message;
}

function applyPaint() {
  const paint = PLAYER_PAINTS[paintIndex];
  const player = race.karts[0];
  player.color = paint.color;
  player.accent = paint.accent;
  race.playerPaint = paint;
}

function beginRace() {
  resetRace(race, PLAYER_PAINTS[paintIndex]);
  newBest = false;
  paused = false;
  startCountdown(race);
  announce('On the grid. Three laps, eight karts. Good luck!');
}

function backToTitle() {
  resetRace(race, PLAYER_PAINTS[paintIndex]);
  race.phase = PHASE_TITLE;
  paused = false;
  audio.silenceEngine();
  announce('Mango Coast Grand Prix title screen. Press Enter or click Start Race.');
}

/** Route race events to sound effects (player-centric, plus race calls). */
function playEventSounds() {
  for (const event of race.events) {
    const mine = event.kart && event.kart.isPlayer;
    switch (event.type) {
      case 'countdownBeep':
        audio.countdownBeep(event.final);
        break;
      case 'boxPickup':
        if (mine) audio.pickup();
        break;
      case 'mangoPickup':
        if (mine) audio.mangoChime();
        break;
      case 'itemReady':
        if (mine) audio.pickup();
        break;
      case 'turbo':
        if (mine) audio.turbo();
        break;
      case 'miniTurbo':
        if (mine) audio.miniTurbo();
        break;
      case 'shieldUp':
        if (mine) audio.shieldUp();
        break;
      case 'shieldPop':
        if (mine) audio.shieldPop();
        break;
      case 'peelDrop':
        if (mine) audio.peelDrop();
        break;
      case 'spinOut':
        if (mine) audio.spinOut();
        break;
      case 'coconutFire':
        if (mine) audio.coconutFire();
        break;
      case 'coconutHit':
        if (mine || (event.kart && event.result === 'spun')) audio.coconutHit();
        break;
      case 'starPower':
        if (mine) audio.starPower();
        break;
      case 'bump':
        audio.bump();
        break;
      case 'lapChime':
        audio.lapChime(event.finalLap);
        announce(event.finalLap ? 'Final lap!' : `Lap ${event.kart.lap} of 3.`);
        break;
      case 'positionUp':
        audio.positionUp();
        break;
      case 'playerFinished': {
        audio.finishJingle(event.position === 1);
        const finishMs = Math.round(event.kart.finishTimeMs);
        if (!bestMs || finishMs < bestMs) {
          bestMs = finishMs;
          newBest = true;
          store(BEST_TIME_KEY, finishMs);
        }
        announce(`Finished ${ordinal(event.position)} of 8.`);
        break;
      }
      default:
        break;
    }
  }
  race.events.length = 0;
}

function handleClicks(input) {
  if (!input.takeClick()) return;
  const { x, y } = input.mouse;
  const w = canvas.width;
  const h = canvas.height;
  audio.unlock();
  if (paused) {
    const layout = pauseLayout(w, h);
    if (pointInRect(x, y, layout.resumeButton)) paused = false;
    else if (pointInRect(x, y, layout.restartButton)) beginRace();
    else if (pointInRect(x, y, layout.quitButton)) backToTitle();
    audio.click();
    return;
  }
  if (race.phase === PHASE_TITLE) {
    const layout = titleLayout(w, h);
    for (const swatch of layout.swatches) {
      if (pointInRect(x, y, swatch)) {
        paintIndex = swatch.index;
        store(PAINT_KEY, paintIndex);
        applyPaint();
        audio.click();
        return;
      }
    }
    if (pointInRect(x, y, layout.startButton)) {
      audio.click();
      beginRace();
    }
  } else if (race.phase === PHASE_FINISHED) {
    const layout = resultsLayout(w, h);
    if (pointInRect(x, y, layout.againButton)) {
      audio.click();
      beginRace();
    } else if (pointInRect(x, y, layout.titleButton)) {
      audio.click();
      backToTitle();
    }
  }
}

let itemQueued = false;

function handleActions(input) {
  const actions = input.takeActions();
  if (!actions) return;
  audio.unlock();
  if (actions & ACTION_ITEM) itemQueued = true;
  if (actions & ACTION_MUTE) {
    const muted = audio.toggleMute();
    announce(muted ? 'Sound muted.' : 'Sound on.');
  }
  if (paused) {
    if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) paused = false;
    else if (actions & ACTION_RESTART) beginRace();
    else if (actions & ACTION_BACK) backToTitle();
    return;
  }
  if (race.phase === PHASE_TITLE) {
    if (actions & ACTION_CONFIRM) beginRace();
  } else if (race.phase === PHASE_COUNTDOWN || race.phase === PHASE_RACE) {
    if (actions & ACTION_PAUSE) {
      paused = true;
      audio.silenceEngine();
    } else if (actions & ACTION_RESTART) beginRace();
    else if (actions & ACTION_BACK) backToTitle();
  } else if (race.phase === PHASE_FINISHED) {
    if (actions & (ACTION_CONFIRM | ACTION_RESTART)) beginRace();
    else if (actions & ACTION_BACK) backToTitle();
  }
}

function runShot(name) {
  stageShot(name, race, PLAYER_PAINTS[paintIndex]);
  let painted = 0;
  function paint() {
    drawWorld(ctx, race, canvas.width, canvas.height);
    drawHud(ctx, race, canvas.width, canvas.height, {
      mouse: null,
      paintIndex,
      bestMs,
      newBest: false,
      muted: false,
      paused: false,
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, () => audio.unlock());
  applyPaint();
  race.phase = PHASE_TITLE;
  announce('Mango Coast Grand Prix. Press Enter or click Start Race.');
  let accumulator = 0;
  let last = performance.now();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && race.phase === PHASE_RACE && !paused) {
      paused = true;
      audio.silenceEngine();
    }
  });

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    handleActions(input);
    handleClicks(input);

    if (!paused) {
      accumulator += frameDt;
      while (accumulator >= STEP) {
        const control = input.driveState();
        stepRace(race, STEP, control, itemQueued);
        itemQueued = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    playEventSounds();

    // Engine and music follow the race state.
    const player = race.karts[0];
    if (!paused && (race.phase === PHASE_RACE || race.phase === PHASE_COUNTDOWN)) {
      const control = input.driveState();
      audio.setEngine(
        Math.abs(player.forwardSpeed) / 590,
        race.phase === PHASE_COUNTDOWN ? (control.throttle > 0 ? 1 : 0) : control.throttle,
        player.boostTime > 0,
      );
      audio.updateMusic(frameDt, race.phase === PHASE_RACE);
    } else if (!paused && race.phase === PHASE_FINISHED) {
      audio.setEngine(Math.abs(player.forwardSpeed) / 590, 0, false);
    } else {
      audio.silenceEngine();
    }

    drawWorld(ctx, race, canvas.width, canvas.height);
    drawHud(ctx, race, canvas.width, canvas.height, {
      mouse: input.mouse,
      paintIndex,
      bestMs,
      newBest,
      muted: audio.muted,
      paused,
    });
  }
  requestAnimationFrame(frame);
}

// Exposed for local play-testing and screenshot tooling.
window.__mangoCoast = { race, track };

if (shot) runShot(shot);
else runGame();
