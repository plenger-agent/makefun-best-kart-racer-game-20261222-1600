// Mango Coast Grand Prix — shared tuning constants, palette and the racer roster.
// Everything visual in the game is drawn procedurally on a 2D canvas; there are
// no image, font or sound files anywhere in the entry.

export const GAME_TITLE = 'Mango Coast Grand Prix';
export const GAME_SUBTITLE = 'Sunset kart racing on the Mango Coast circuit';

export const STEP = 1 / 60; // fixed simulation step, seconds
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 8;

// ---- kart physics (world units are pixels at camera zoom 1) ----
export const KART = {
  radius: 21, // collision circle
  length: 54, // drawn body length, nose to spoiler
  width: 34, // drawn body width
  engineAccel: 460, // px/s^2 at full throttle
  brakeAccel: 640,
  reverseMaxSpeed: 150,
  topSpeed: 430, // px/s on tarmac
  boostTopSpeed: 590,
  starTopSpeed: 560,
  offRoadTopSpeed: 215, // sand and grass drag a kart down hard
  drag: 0.55, // quadratic-ish air drag factor
  rollingDrag: 26, // constant px/s^2 bleed so karts settle to a stop
  grip: 9.5, // lateral velocity kill rate on tarmac (1/s)
  driftGrip: 2.1, // lateral kill rate while drifting: the kart slides
  steerRate: 2.55, // rad/s at full lock and racing speed
  driftSteerRate: 3.35,
  driftMinSpeed: 240, // below this the drift button does nothing
  miniTurboChargeTime: 0.85, // seconds of drift to earn the mini-turbo
  miniTurboBoostTime: 0.75,
  spinOutTime: 1.15, // seconds spent pirouetting after a peel or a coconut
};

// ---- track geometry ----
export const TRACK = {
  halfWidth: 98, // tarmac half-width from the centreline
  kerbWidth: 15,
  sampleSpacing: 14, // centreline samples are roughly this far apart
  startProgress: 0, // sample index 0 is the start/finish line
};

// ---- items ----
export const ITEM_BOX_RESPAWN_SECONDS = 6;
export const PEEL_LIFETIME_SECONDS = 26;
export const COCONUT_SPEED = 720;
export const COCONUT_LIFETIME_SECONDS = 2.6;
export const SHIELD_SECONDS = 14;
export const STAR_SECONDS = 6.5;
export const TURBO_SECONDS = 2.3;

// ---- sunset palette ----
export const PALETTE = {
  oceanDeep: '#14608c',
  oceanShallow: '#2b93b8',
  oceanFoam: 'rgba(255,252,240,0.85)',
  sand: '#f2d492',
  sandShade: '#e4bd76',
  grass: '#58a34c',
  grassDark: '#478a3e',
  grassLight: '#6db75e',
  tarmac: '#4a4a55',
  tarmacDark: '#3e3e48',
  tarmacLine: 'rgba(255,255,255,0.75)',
  kerbRed: '#d8443c',
  kerbWhite: '#f6f1e7',
  palmTrunk: '#8a5a33',
  palmLeaf: '#2e8b57',
  palmLeafLight: '#43b06f',
  sunsetGlow: 'rgba(255,150,70,0.20)',
  ink: '#26202e',
  paper: '#fff7e8',
  gold: '#ffb62e',
  mango: '#ff9a3d',
};

// The eight racers. The player picks a paint job on the title screen; the
// seven rivals keep their colours and personalities every race.
export const RACERS = [
  { name: 'YOU', color: '#e8433f', accent: '#ffd23f', helmet: '#fff3d6', skill: 1.0, aggression: 0.5 },
  { name: 'PINA', color: '#f2b705', accent: '#2e8b57', helmet: '#2e8b57', skill: 0.985, aggression: 0.55 },
  { name: 'KOKO', color: '#7a4a21', accent: '#f2d492', helmet: '#f6f1e7', skill: 0.975, aggression: 0.7 },
  { name: 'SARI', color: '#e563b8', accent: '#ffffff', helmet: '#7b2d8b', skill: 0.995, aggression: 0.45 },
  { name: 'BAYU', color: '#2b7fd4', accent: '#bfe8ff', helmet: '#123c63', skill: 0.965, aggression: 0.6 },
  { name: 'LUNA', color: '#7b5cd6', accent: '#ffd6f2', helmet: '#2c1e5e', skill: 1.0, aggression: 0.5 },
  { name: 'RIMBA', color: '#2e9e5b', accent: '#ffe45e', helmet: '#14532d', skill: 0.955, aggression: 0.8 },
  { name: 'ORIN', color: '#f2762e', accent: '#3a2b5c', helmet: '#fff3d6', skill: 0.99, aggression: 0.65 },
];

// Paint jobs the player can choose on the title screen (click a swatch).
export const PLAYER_PAINTS = [
  { name: 'Sunset Red', color: '#e8433f', accent: '#ffd23f' },
  { name: 'Lagoon Teal', color: '#12a5a0', accent: '#fff3d6' },
  { name: 'Mango Gold', color: '#ffb62e', accent: '#7a2d12' },
  { name: 'Orchid Violet', color: '#9b4dca', accent: '#ffd6f2' },
  { name: 'Palm Green', color: '#2e9e5b', accent: '#ffe45e' },
  { name: 'Midnight Navy', color: '#274690', accent: '#8fd0ff' },
];

export const BEST_TIME_KEY = 'mango-coast-gp-best-race-ms';
export const PAINT_KEY = 'mango-coast-gp-paint-index';

/** Clamp value into [lo, hi]. */
export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

/** Linear interpolation. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Wrap an angle to [-PI, PI]. */
export function wrapAngle(angle) {
  while (angle > Math.PI) angle -= Math.PI * 2;
  while (angle < -Math.PI) angle += Math.PI * 2;
  return angle;
}

/** Deterministic PRNG (mulberry32) so screenshot scenes and scenery are stable. */
export function createRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Format milliseconds as m:ss.mmm for the race clock. */
export function formatRaceTime(ms) {
  if (!Number.isFinite(ms) || ms < 0) return '--:--.---';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const millis = Math.floor(ms % 1000);
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

/** 1 -> "1st", 2 -> "2nd", 3 -> "3rd", otherwise "Nth". */
export function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}
