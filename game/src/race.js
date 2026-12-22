// Race direction: the state machine (title -> countdown -> race -> results),
// lap and position bookkeeping, the follow camera, banner announcements and
// turning gameplay events into particles. Sound is left to the caller, which
// drains race.events each frame.

import { RACERS, TOTAL_LAPS, clamp } from './config.js';
import { createKart, stepKartPhysics, resolveKartCollisions, aiControl } from './karts.js';
import { createItemField, resetItemField, updateItemField, useItem, aiItemUrgency } from './items.js';
import { createParticles } from './particles.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACE = 'race';
export const PHASE_FINISHED = 'finished';

const COUNTDOWN_SECONDS = 3.4;

export function createRace(track, random) {
  const race = {
    track,
    random,
    karts: [],
    items: createItemField(track),
    particles: createParticles(),
    phase: PHASE_TITLE,
    time: 0, // race clock, seconds since GO
    titleTime: 0, // free-running clock for menu animation
    countdown: 0,
    countdownBeeped: 99,
    goFlashUntil: -1,
    banner: null, // { text, sub, until }
    toast: null, // { text, until }
    events: [],
    camera: { x: 0, y: 0, zoom: 0.62 },
    playerPaint: null,
    results: null,
    playerPositionBefore: 8,
    finishCelebrationAt: -1,
  };
  resetRace(race, null);
  return race;
}

/** Put every kart back on the grid and clear the field. */
export function resetRace(race, playerPaint) {
  race.playerPaint = playerPaint;
  race.karts = RACERS.map((roster, index) => {
    const entry =
      index === 0 && playerPaint
        ? { ...roster, color: playerPaint.color, accent: playerPaint.accent }
        : roster;
    // The player starts at the back of the grid: eight karts to carve through.
    const slotIndex = index === 0 ? 7 : index - 1;
    const kart = createKart(entry, race.track.gridSlots[slotIndex], index, index === 0);
    kart.position = slotIndex + 1;
    kart.sampleIndex = race.track.nearestSample(kart.x, kart.y, -1).index;
    kart.lateral = race.track.lateralOffset(kart.x, kart.y, kart.sampleIndex);
    return kart;
  });
  resetItemField(race.items);
  race.particles.clear();
  race.time = 0;
  race.countdown = 0;
  race.banner = null;
  race.toast = null;
  race.results = null;
  race.events.length = 0;
  race.playerPositionBefore = 8;
  race.finishCelebrationAt = -1;
  updatePositions(race);
  snapCameraToPlayer(race);
}

export function startCountdown(race) {
  race.phase = PHASE_COUNTDOWN;
  race.countdown = COUNTDOWN_SECONDS;
  race.countdownBeeped = 99;
  for (const kart of race.karts) {
    if (!kart.isPlayer) kart.ai.launchDelay = 0.08 + race.random() * 0.3;
  }
}

function snapCameraToPlayer(race) {
  const player = race.karts[0];
  race.camera.x = player.x;
  race.camera.y = player.y;
  race.camera.zoom = 0.9;
}

export function showBanner(race, text, sub, seconds = 2.2) {
  race.banner = { text, sub, until: race.titleTime + seconds, shownAt: race.titleTime };
}

export function showToast(race, text, seconds = 1.8) {
  race.toast = { text, until: race.titleTime + seconds };
}

/** Rank karts by finish time, then by unwrapped progress. */
export function updatePositions(race) {
  const ranked = [...race.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTimeMs - b.finishTimeMs;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ranked.forEach((kart, index) => {
    kart.position = index + 1;
  });
  return ranked;
}

/** Lap crossing and finish detection for one kart. */
function checkLapProgress(race, kart) {
  const lapLength = race.track.sampleCount;
  const lapsDone = Math.floor(kart.progress / lapLength);
  const currentLap = clamp(lapsDone + 1, 1, TOTAL_LAPS);
  if (currentLap > kart.lap && !kart.finished) {
    const lapMs = race.time * 1000 - kart.lapStartedAt;
    kart.lapTimes.push(lapMs);
    kart.bestLapMs = Math.min(kart.bestLapMs, lapMs);
    kart.lapStartedAt = race.time * 1000;
    kart.lap = currentLap;
    if (kart.isPlayer) {
      if (currentLap === TOTAL_LAPS) {
        showBanner(race, 'FINAL LAP!', 'One more time around the Mango Coast', 2.4);
        race.events.push({ type: 'lapChime', kart, finalLap: true });
      } else {
        showBanner(race, `LAP ${currentLap} / ${TOTAL_LAPS}`, '', 1.8);
        race.events.push({ type: 'lapChime', kart, finalLap: false });
      }
    }
  }
  if (!kart.finished && kart.progress >= TOTAL_LAPS * lapLength) {
    kart.finished = true;
    kart.finishTimeMs = race.time * 1000;
    const finalLapMs = kart.finishTimeMs - kart.lapStartedAt;
    kart.lapTimes.push(finalLapMs);
    kart.bestLapMs = Math.min(kart.bestLapMs, finalLapMs);
    updatePositions(race);
    race.events.push({ type: 'kartFinished', kart, position: kart.position });
    if (kart.isPlayer) {
      race.phase = PHASE_FINISHED;
      race.results = updatePositions(race);
      race.finishCelebrationAt = race.titleTime;
      const line = race.track.startLine;
      race.particles.confettiBurst(line.x, line.y - 30, race.random, 170);
      race.particles.confettiBurst(kart.x, kart.y, race.random, 90);
      race.events.push({ type: 'playerFinished', kart, position: kart.position });
    }
  }
}

/** Convert gameplay events into particle bursts (sound happens in main). */
function dressEventsWithParticles(race, events) {
  for (const event of events) {
    const kart = event.kart;
    switch (event.type) {
      case 'boxPickup':
        race.particles.pickupBurst(event.x, event.y, '#7fd0ff', race.random);
        break;
      case 'mangoPickup':
        race.particles.pickupBurst(event.x, event.y, '#ffb62e', race.random);
        break;
      case 'peelHit':
        race.particles.pickupBurst(event.x, event.y, '#ffd23f', race.random);
        break;
      case 'coconutHit':
        race.particles.coconutShards(event.x, event.y, race.random);
        break;
      case 'shieldPop':
        race.particles.shockRing(kart.x, kart.y, '#7fd0ff');
        break;
      case 'starPower':
        race.particles.shockRing(kart.x, kart.y, '#ffe45e');
        race.particles.pickupBurst(kart.x, kart.y, '#ffe45e', race.random);
        break;
      case 'turbo':
        race.particles.shockRing(kart.x, kart.y, '#ff9a3d');
        break;
      default:
        break;
    }
  }
}

/** Continuous emitters: drift sparks, boost flames, spray, dizzy stars. */
function emitKartParticles(race, kart) {
  const random = race.random;
  if (kart.drift.active && Math.abs(kart.forwardSpeed) > 170) {
    const charge = kart.drift.charge / 0.85;
    for (const side of [-13, 13]) {
      const wx = kart.x - Math.cos(kart.heading) * 20 - Math.sin(kart.heading) * side;
      const wy = kart.y - Math.sin(kart.heading) * 20 + Math.cos(kart.heading) * side;
      race.particles.driftSparks(wx, wy, kart.heading, charge, random);
    }
    // Rubber lines from both rear wheels.
    for (const side of [-13, 13]) {
      const wx = kart.x - Math.cos(kart.heading) * 20 - Math.sin(kart.heading) * side;
      const wy = kart.y - Math.sin(kart.heading) * 20 + Math.cos(kart.heading) * side;
      if (kart.lastSkid && kart.lastSkid[side]) {
        race.particles.addSkid(kart.lastSkid[side].x, kart.lastSkid[side].y, wx, wy, charge);
      }
      kart.lastSkid = kart.lastSkid || {};
      kart.lastSkid[side] = { x: wx, y: wy };
    }
  } else if (kart.lastSkid) {
    kart.lastSkid = null;
  }
  if ((kart.boostTime > 0 || kart.starTime > 0) && kart.forwardSpeed > 60) {
    race.particles.boostFlames(kart.x, kart.y, kart.heading, random, kart.starTime > 0);
  }
  if (
    (kart.surface === 'sand' || kart.surface === 'grass') &&
    Math.abs(kart.forwardSpeed) > 130 &&
    random() < 0.75
  ) {
    race.particles.surfaceSpray(kart.x, kart.y, kart.heading, kart.surface, random);
  }
  if (kart.spinTime > 0 && random() < 0.4) {
    race.particles.dizzyStars(kart.x, kart.y, random);
  }
}

/**
 * Advance the whole race one fixed step.
 * `playerControl` is {steer, throttle, drift}; `playerUsesItem` is a one-shot.
 */
export function stepRace(race, dt, playerControl, playerUsesItem) {
  race.titleTime += dt;
  const events = [];

  if (race.phase === PHASE_TITLE) {
    // Slow scenic pan over the island behind the menu.
    const t = race.titleTime * 0.045;
    race.camera.x = Math.cos(t) * 420;
    race.camera.y = -40 + Math.sin(t * 1.3) * 260;
    race.camera.zoom += (0.52 - race.camera.zoom) * Math.min(1, dt * 1.5);
    race.particles.update(dt);
    return;
  }

  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= dt;
    const shown = Math.ceil(race.countdown - 0.4);
    if (shown !== race.countdownBeeped && shown >= 0 && shown <= 3) {
      race.countdownBeeped = shown;
      race.events.push({ type: 'countdownBeep', final: shown === 0 });
    }
    if (race.countdown <= 0.4) {
      race.phase = PHASE_RACE;
      race.time = 0;
      race.goFlashUntil = race.titleTime + 0.9;
      for (const kart of race.karts) kart.lapStartedAt = 0;
      showBanner(race, 'GO!', '', 0.9);
    }
  }

  const racing = race.phase === PHASE_RACE || race.phase === PHASE_FINISHED;
  if (racing) race.time += dt;
  const canDrive = racing;

  // Player item button.
  const player = race.karts[0];
  if (playerUsesItem && racing && !player.finished) {
    useItem(player, race.items, events);
  }

  // Drive every kart.
  for (const kart of race.karts) {
    let control;
    if (kart.isPlayer && !kart.finished) {
      control = playerControl;
    } else {
      control = aiControl(kart, race, dt, race.random);
      // Rivals fire items when the moment is right.
      if (racing && kart.item && aiItemUrgency(kart, race.karts) >= 1) {
        useItem(kart, race.items, events);
      }
    }
    stepKartPhysics(kart, control, dt, race.track, canDrive, events);
    if (racing) checkLapProgress(race, kart);
    emitKartParticles(race, kart);
  }
  resolveKartCollisions(race.karts, events);
  if (racing) updateItemField(race.items, race.karts, dt, race.random, events);

  const ranked = updatePositions(race);
  if (racing && !player.finished && player.position !== race.playerPositionBefore) {
    if (player.position < race.playerPositionBefore && race.time > 4) {
      showToast(race, `Up to ${player.position}${['st', 'nd', 'rd'][player.position - 1] || 'th'}!`);
      race.events.push({ type: 'positionUp', kart: player });
    }
    race.playerPositionBefore = player.position;
  }
  void ranked;

  dressEventsWithParticles(race, events);
  race.events.push(...events);
  race.particles.update(dt);

  // Follow camera: lead the player by velocity, ease the zoom with speed.
  const speedRatio = clamp(Math.abs(player.forwardSpeed) / 590, 0, 1);
  const targetZoom = race.phase === PHASE_COUNTDOWN ? 0.98 : 0.94 - speedRatio * 0.17;
  const lead = 0.32;
  const targetX = player.x + player.vx * lead;
  const targetY = player.y + player.vy * lead;
  const follow = Math.min(1, dt * (race.phase === PHASE_COUNTDOWN ? 2.2 : 4.2));
  race.camera.x += (targetX - race.camera.x) * follow;
  race.camera.y += (targetY - race.camera.y) * follow;
  race.camera.zoom += (targetZoom - race.camera.zoom) * Math.min(1, dt * 2.4);

  // A second confetti volley shortly after the player finishes.
  if (
    race.phase === PHASE_FINISHED &&
    race.finishCelebrationAt > 0 &&
    race.titleTime - race.finishCelebrationAt > 1.1 &&
    race.titleTime - race.finishCelebrationAt < 1.2
  ) {
    const line = race.track.startLine;
    race.particles.confettiBurst(line.x + 160, line.y - 60, race.random, 110);
  }
}
