// tracks.js — circuit definitions plus the spline toolkit shared by the
// physics, the rival brains, the minimap and the painter.
//
// Each circuit starts life as a ring of hand-placed control points. We
// run a closed Catmull-Rom spline through them, then resample the curve
// at even arc-length intervals, recording position, heading and a signed
// curvature estimate at every step. Everything downstream reads those
// samples, so the road the player sees is exactly the road the AI plans
// on.
//
//   Mango Coast       — bright beach sweepers, palms and parasols
//   Neon Night Market — lantern alleys after dark, signage everywhere
//   Volcano Sunset    — a caldera-rim road over cooling lava

export const FULL_TURN = Math.PI * 2;

export const clampTo = (value, low, high) => (value < low ? low : value > high ? high : value);
export const mix = (from, to, t) => from + (to - from) * t;

/** Fold an angle into the (-PI, PI] range. */
export function foldAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= FULL_TURN;
  while (a < -Math.PI) a += FULL_TURN;
  return a;
}

/** Tiny deterministic PRNG so scenery dressing is identical every load. */
export function seededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TRACKS = [
  {
    id: 'coast',
    title: 'Mango Coast',
    strapline: 'DAY · BEACH SWEEPERS',
    laps: 3,
    roadWidth: 172,
    blurb: 'Long sunny bends under the palms. Lay a fat groove through the shore curves and dare the pack to surf it.',
    skyStops: ['#79d2f4', '#cdf3e2'],
    ground: '#f3d68f',
    groundCheck: '#ecc987',
    moat: '#2fb3c9',
    tarmac: '#8a7f74',
    tarmacWorn: '#7c7165',
    kerbA: '#ff5d47',
    kerbB: '#fff6e8',
    paintLine: '#ffffff',
    scenery: ['palm', 'parasol', 'boulder', 'shell'],
    accent: '#ff8c42',
    grooveTint: '#ffb02e',
    anchors: [
      [0, -990], [640, -905], [1060, -510], [985, -40], [1255, 395], [905, 765],
      [375, 645], [110, 990], [-435, 905], [-765, 510], [-550, 110], [-1030, -175],
      [-1085, -655], [-510, -910],
    ],
  },
  {
    id: 'neon',
    title: 'Neon Night Market',
    strapline: 'NIGHT · LANTERN ALLEYS',
    laps: 3,
    roadWidth: 152,
    blurb: 'Tight alleys between market stalls. Grooves burn twice as bright here — and get stolen twice as fast.',
    skyStops: ['#0d1030', '#28174d'],
    ground: '#1b1e40',
    groundCheck: '#161936',
    moat: '#10142e',
    tarmac: '#343761',
    tarmacWorn: '#2c2f55',
    kerbA: '#ff2e88',
    kerbB: '#22e6ff',
    paintLine: '#aef4ff',
    scenery: ['lantern', 'stall', 'neonsign', 'crate'],
    accent: '#ff2e88',
    grooveTint: '#22e6ff',
    anchors: [
      [0, -910], [535, -830], [770, -410], [425, -165], [710, 195], [1090, 435],
      [750, 830], [230, 705], [-70, 1020], [-570, 865], [-890, 410], [-550, 45],
      [-930, -335], [-635, -770],
    ],
  },
  {
    id: 'volcano',
    title: 'Volcano Sunset',
    strapline: 'DUSK · CALDERA RIM',
    laps: 3,
    roadWidth: 160,
    blurb: 'A rim road above lava channels at sunset. Every groove you drop glows like a lit fuse behind you.',
    skyStops: ['#3b1d4e', '#ff7a45'],
    ground: '#4b2d34',
    groundCheck: '#41262d',
    moat: '#ff5a1f',
    tarmac: '#5e4b4b',
    tarmacWorn: '#523f3f',
    kerbA: '#ffd23e',
    kerbB: '#2b1a20',
    paintLine: '#ffe9c9',
    scenery: ['basalt', 'embervent', 'crystal', 'embervent'],
    accent: '#ff7a45',
    grooveTint: '#ffd23e',
    anchors: [
      [0, -1030], [715, -870], [1130, -365], [815, 75], [1190, 535], [710, 910],
      [170, 725], [-170, 1050], [-710, 885], [-1050, 365], [-690, -55],
      [-1130, -495], [-710, -930], [-270, -750],
    ],
  },
];

/**
 * Turn a track definition into evenly spaced samples.
 * Each sample: { x, y, dirX, dirY, heading, bend, dist } where `bend` is
 * the signed heading change across a short window — the AI's corner
 * sharpness signal.
 */
export function buildTrack(definition) {
  const anchors = definition.anchors;
  const ringSize = anchors.length;
  const dense = [];
  const stepsPerSpan = 26;
  for (let i = 0; i < ringSize; i++) {
    const before = anchors[(i - 1 + ringSize) % ringSize];
    const here = anchors[i];
    const next = anchors[(i + 1) % ringSize];
    const after = anchors[(i + 2) % ringSize];
    for (let j = 0; j < stepsPerSpan; j++) {
      const t = j / stepsPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const axis = (b, h, n, a) =>
        0.5 * (2 * h + (-b + n) * t + (2 * b - 5 * h + 4 * n - a) * t2 + (-b + 3 * h - 3 * n + a) * t3);
      dense.push([axis(before[0], here[0], next[0], after[0]), axis(before[1], here[1], next[1], after[1])]);
    }
  }

  // Arc-length table over the dense polyline.
  const spanLengths = [];
  let lapLength = 0;
  for (let i = 0; i < dense.length; i++) {
    const a = dense[i];
    const b = dense[(i + 1) % dense.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    spanLengths.push(d);
    lapLength += d;
  }

  const targetSpacing = 14;
  const sampleCount = Math.max(120, Math.round(lapLength / targetSpacing));
  const samples = [];
  let cursor = 0;
  let walked = 0;
  for (let k = 0; k < sampleCount; k++) {
    const wanted = (k / sampleCount) * lapLength;
    while (walked + spanLengths[cursor] < wanted) {
      walked += spanLengths[cursor];
      cursor = (cursor + 1) % dense.length;
    }
    const a = dense[cursor];
    const b = dense[(cursor + 1) % dense.length];
    const frac = spanLengths[cursor] ? (wanted - walked) / spanLengths[cursor] : 0;
    samples.push({ x: mix(a[0], b[0], frac), y: mix(a[1], b[1], frac), dist: wanted });
  }

  for (let k = 0; k < sampleCount; k++) {
    const behind = samples[(k - 3 + sampleCount) % sampleCount];
    const ahead = samples[(k + 3) % sampleCount];
    const dx = ahead.x - behind.x;
    const dy = ahead.y - behind.y;
    const mag = Math.hypot(dx, dy) || 1;
    samples[k].dirX = dx / mag;
    samples[k].dirY = dy / mag;
    samples[k].heading = Math.atan2(dy, dx);
  }
  for (let k = 0; k < sampleCount; k++) {
    const entry = samples[(k - 6 + sampleCount) % sampleCount].heading;
    const exit = samples[(k + 6) % sampleCount].heading;
    samples[k].bend = foldAngle(exit - entry);
  }

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of samples) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  return {
    definition,
    samples,
    sampleCount,
    lapLength,
    spacing: lapLength / sampleCount,
    bounds: { minX, minY, maxX, maxY },
  };
}

/**
 * Closest sample to a world point. Karts move continuously, so searching
 * a window around the previous index is exact in practice and cheap.
 * Pass hint < 0 (or omit) for a full scan. Also reports the signed
 * sideways offset from the centreline.
 */
export function closestSample(track, x, y, hint) {
  const { samples, sampleCount } = track;
  let bestIndex = 0;
  let bestDistSq = Infinity;
  const consider = (i) => {
    const dx = samples[i].x - x;
    const dy = samples[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestDistSq) { bestDistSq = d2; bestIndex = i; }
  };
  if (hint == null || hint < 0) {
    for (let i = 0; i < sampleCount; i++) consider(i);
  } else {
    for (let offset = -42; offset <= 42; offset++) {
      consider((hint + offset + sampleCount) % sampleCount);
    }
  }
  const p = samples[bestIndex];
  const sideways = (x - p.x) * -p.dirY + (y - p.y) * p.dirX;
  return { index: bestIndex, distance: Math.sqrt(bestDistSq), sideways };
}

/** World position of a sample, shifted sideways from the centreline. */
export function pointOnTrack(track, index, sideways = 0) {
  const wrapped = ((index % track.sampleCount) + track.sampleCount) % track.sampleCount;
  const p = track.samples[wrapped];
  return {
    x: p.x - p.dirY * sideways,
    y: p.y + p.dirX * sideways,
    heading: p.heading,
    dirX: p.dirX,
    dirY: p.dirY,
    bend: p.bend,
  };
}

/**
 * Dress a circuit: scatter themed props away from the tarmac (checking
 * they don't land on another leg of the loop) and lay out the five
 * item-box stations, four boxes abreast at each.
 */
export function dressTrack(track, seed) {
  const rng = seededRng(seed);
  const def = track.definition;
  const halfRoad = def.roadWidth / 2;
  const props = [];
  for (let attempt = 0; attempt < 360 && props.length < 235; attempt++) {
    const index = Math.floor(rng() * track.sampleCount);
    const side = rng() < 0.5 ? -1 : 1;
    const offset = halfRoad + 48 + rng() * 430;
    const spot = pointOnTrack(track, index, side * offset);
    if (closestSample(track, spot.x, spot.y, index).distance < halfRoad + 36) continue;
    props.push({
      kind: def.scenery[Math.floor(rng() * def.scenery.length)],
      x: spot.x,
      y: spot.y,
      radius: 16 + rng() * 30,
      rotation: rng() * FULL_TURN,
      variant: rng(),
    });
  }

  const boxes = [];
  for (const lapFraction of [0.14, 0.34, 0.54, 0.74, 0.92]) {
    const index = Math.floor(lapFraction * track.sampleCount);
    for (const lane of [-0.32, -0.11, 0.11, 0.32]) {
      const spot = pointOnTrack(track, index, lane * def.roadWidth);
      boxes.push({ x: spot.x, y: spot.y, index, respawnIn: 0, phase: rng() * FULL_TURN });
    }
  }
  return { props, boxes };
}
