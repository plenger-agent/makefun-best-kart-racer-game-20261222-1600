// Deterministic screenshot scenes behind ?shot=race|grid|items|finish.
// Each scene stages the real race state — karts placed on the centreline with
// real speeds, items, lap counts and particles — then the normal renderer
// paints it, so a screenshot is exactly what the game looks like mid-race.
//   race   the cover: lap 2, boost burning, pack around, gantry ahead
//   grid   eight karts on the grid under the countdown lights
//   items  item box burst, shield bubble, peel and a coconut in flight
//   finish crossing the line first under confetti
import { TOTAL_LAPS } from './config.js';
import {
  PHASE_COUNTDOWN,
  PHASE_RACE,
  resetRace,
  showBanner,
  updatePositions,
} from './race.js';

/** Place a kart on the centreline at a progress/lateral with a speed. */
function placeKart(race, kart, progress, lateral, speed) {
  const at = race.track.pointAt(progress);
  kart.x = at.x + at.nx * lateral;
  kart.y = at.y + at.ny * lateral;
  kart.heading = at.heading;
  kart.vx = Math.cos(at.heading) * speed;
  kart.vy = Math.sin(at.heading) * speed;
  kart.forwardSpeed = speed;
  kart.lateralSpeed = 0;
  kart.progress = progress;
  kart.sampleIndex = race.track.nearestSample(kart.x, kart.y, -1).index;
  kart.lateral = lateral;
  kart.surface = 'tarmac';
  kart.steerVisual = 0;
}

/** Pre-roll particles so bursts are mid-flight in the still frame. */
function rollParticles(race, seconds) {
  const steps = Math.round(seconds * 60);
  for (let i = 0; i < steps; i += 1) race.particles.update(1 / 60);
}

/** Lay a pair of skid arcs behind a kart. */
function laySkids(race, kart, length = 130) {
  for (const side of [-13, 13]) {
    let prev = null;
    for (let d = length; d >= 0; d -= 16) {
      const bend = Math.sin((d / length) * Math.PI) * 22;
      const x =
        kart.x - Math.cos(kart.heading) * d - Math.sin(kart.heading) * (side + bend * 0.4);
      const y =
        kart.y - Math.sin(kart.heading) * d + Math.cos(kart.heading) * (side + bend * 0.4);
      if (prev) race.particles.addSkid(prev.x, prev.y, x, y, 0.8);
      prev = { x, y };
    }
  }
}

function frameCamera(race, x, y, zoom) {
  race.camera.x = x;
  race.camera.y = y;
  race.camera.zoom = zoom;
}

function stageRaceCover(race) {
  const lap = race.track.sampleCount;
  race.phase = PHASE_RACE;
  race.time = 74.25;
  race.titleTime = 14.6;
  const player = race.karts[0];
  // Player third, boost burning down the start straight on lap 2, gantry and
  // grandstand in frame, item boxes waiting just past the line.
  placeKart(race, player, lap * 2 - 26, -18, 520);
  player.lap = 2;
  player.lapTimes = [38240];
  player.bestLapMs = 38240;
  player.item = 'turbo';
  player.boostTime = 1.4;
  player.mangoCount = 7;
  const spots = [
    [lap * 2 - 12, 34, 455], // PINA ahead right
    [lap * 2 - 17, -52, 470], // KOKO ahead left
    [lap * 2 - 40, 30, 490], // SARI close behind
    [lap * 2 - 48, -38, 462], // BAYU
    [lap * 2 - 63, 6, 448], // LUNA
    [lap * 1.62, 20, 430], // RIMBA further back (minimap dot)
    [lap * 1.45, -24, 415], // ORIN
  ];
  spots.forEach(([progress, lateral, speed], i) => {
    const kart = race.karts[i + 1];
    placeKart(race, kart, progress, lateral, speed);
    kart.lap = progress > lap * 2 - 100 ? 2 : 2;
    kart.mangoCount = 3 + i;
  });
  race.karts[3].item = 'peel';
  race.karts[5].shieldTime = 8;
  updatePositions(race);
  laySkids(race, player, 170);
  laySkids(race, race.karts[3], 120);
  for (let i = 0; i < 7; i += 1) {
    race.particles.boostFlames(player.x - i * 26, player.y + i * 2, player.heading, race.random, false);
    race.particles.driftSparks(race.karts[3].x - 18, race.karts[3].y + 12, race.karts[3].heading, 0.8, race.random);
  }
  rollParticles(race, 0.12);
  frameCamera(race, player.x + 130, player.y - 36, 0.82);
}

function stageGrid(race) {
  race.phase = PHASE_COUNTDOWN;
  race.countdown = 2.4; // two red lights lit, big "2" on screen
  race.time = 0;
  race.titleTime = 9.2;
  updatePositions(race);
  const player = race.karts[0];
  frameCamera(race, player.x + 330, player.y - 40, 0.92);
}

function stageItems(race) {
  const lap = race.track.sampleCount;
  race.phase = PHASE_RACE;
  race.time = 96.8;
  race.titleTime = 21.3;
  const player = race.karts[0];
  const rowProgress = lap * 1.34; // an item-box row on the headland, lap 2
  placeKart(race, player, rowProgress - 3, -22, 430);
  player.lap = 2;
  player.lapTimes = [39110];
  player.bestLapMs = 39110;
  player.item = 'coconut';
  player.mangoCount = 9;
  const spots = [
    [rowProgress + 15, 26, 440],
    [rowProgress + 8, -48, 452],
    [rowProgress - 14, 38, 470],
    [rowProgress - 24, -30, 438],
    [rowProgress - 38, 12, 425],
    [lap * 1.56, -18, 430],
    [lap * 1.47, 30, 410],
  ];
  spots.forEach(([progress, lateral, speed], i) => {
    const kart = race.karts[i + 1];
    placeKart(race, kart, progress, lateral, speed);
    kart.lap = 2;
  });
  race.karts[1].shieldTime = 9; // bubble up ahead
  race.karts[2].item = 'star';
  race.karts[4].drift.active = true;
  race.karts[4].drift.direction = 1;
  race.karts[4].drift.charge = 0.7;
  race.karts[4].heading += 0.38;
  updatePositions(race);
  // A peel on the tarmac and a coconut already in flight.
  const peelAt = race.track.pointAt(rowProgress + 6);
  race.items.peels.push({
    x: peelAt.x + peelAt.nx * 44,
    y: peelAt.y + peelAt.ny * 44,
    age: 2,
    owner: race.karts[1],
    armIn: 0,
  });
  const coconutAt = race.track.pointAt(rowProgress + 9);
  race.items.coconuts.push({
    x: coconutAt.x + coconutAt.nx * 8,
    y: coconutAt.y + coconutAt.ny * 8,
    vx: coconutAt.tx * 760,
    vy: coconutAt.ty * 760,
    age: 0.4,
    owner: race.karts[3],
    spin: 2.2,
  });
  // The box the player just collected bursts beside them; one box is spent.
  const spent = race.items.boxes.find((box) => Math.abs(box.y - player.y) < 400 && box.active);
  if (spent) {
    spent.active = false;
    spent.respawnIn = 5;
  }
  race.particles.pickupBurst(player.x + 26, player.y - 10, '#7fd0ff', race.random);
  race.particles.pickupBurst(player.x + 26, player.y - 10, '#ffd23f', race.random);
  for (let i = 0; i < 6; i += 1) {
    race.particles.driftSparks(
      race.karts[4].x - 16,
      race.karts[4].y + 14,
      race.karts[4].heading,
      0.85,
      race.random,
    );
  }
  laySkids(race, race.karts[4], 150);
  rollParticles(race, 0.16);
  frameCamera(race, player.x + 60, player.y - 20, 0.9);
}

function stageFinish(race) {
  const lap = race.track.sampleCount;
  race.phase = PHASE_RACE; // the crossing moment, before the podium overlay
  race.time = 118.42;
  race.titleTime = 32.8;
  const player = race.karts[0];
  placeKart(race, player, lap * TOTAL_LAPS + 7, -14, 505);
  player.lap = TOTAL_LAPS;
  player.lapTimes = [38410, 37980, 42030];
  player.bestLapMs = 37980;
  player.finished = true;
  player.finishTimeMs = 118420;
  player.boostTime = 0.8;
  player.mangoCount = 12;
  const spots = [
    [lap * TOTAL_LAPS - 16, 36, 470],
    [lap * TOTAL_LAPS - 30, -44, 458],
    [lap * TOTAL_LAPS - 52, 18, 445],
    [lap * TOTAL_LAPS - 74, -26, 432],
    [lap * 2.72, 22, 428],
    [lap * 2.58, -30, 414],
    [lap * 2.44, 8, 402],
  ];
  spots.forEach(([progress, lateral, speed], i) => {
    const kart = race.karts[i + 1];
    placeKart(race, kart, progress, lateral, speed);
    kart.lap = TOTAL_LAPS;
  });
  updatePositions(race);
  showBanner(race, 'FINISH — 1st!', 'Mango Coast champion', 30);
  const line = race.track.startLine;
  race.particles.confettiBurst(line.x, line.y - 20, race.random, 190);
  race.particles.confettiBurst(player.x + 60, player.y - 40, race.random, 90);
  for (let i = 0; i < 6; i += 1) {
    race.particles.boostFlames(player.x - i * 24, player.y, player.heading, race.random, false);
  }
  laySkids(race, player, 150);
  rollParticles(race, 0.55);
  frameCamera(race, player.x + 40, player.y - 26, 0.9);
}

/** Stage the named screenshot scene on a freshly reset race. */
export function stageShot(name, race, playerPaint) {
  resetRace(race, playerPaint);
  race.events.length = 0;
  switch (name) {
    case 'grid':
      stageGrid(race);
      break;
    case 'items':
      stageItems(race);
      break;
    case 'finish':
      stageFinish(race);
      break;
    case 'race':
    default:
      stageRaceCover(race);
      break;
  }
  race.events.length = 0;
}
