// The Mango Coast circuit: a closed Catmull-Rom spline through hand-placed
// control points, resampled into evenly spaced centreline points. Every other
// system (kart physics, AI steering, lap counting, the minimap, scenery
// placement) queries this module instead of knowing the track shape itself.
//
// Progress around the lap is measured in "sample units": sample 0 is the
// start/finish line and progress grows in the direction of travel, wrapping
// once per lap. A kart's race progress is its unwrapped progress, so cutting
// across the infield never gains a lap — the nearest-sample search is windowed
// around the kart's last known sample and simply will not teleport forward.

import { TRACK, createRandom, clamp } from './config.js';

// Control points in travel order. The lap starts on the southern straight,
// runs east along the beach, climbs the headland hairpin, kinks through the
// palm grove infield, sweeps the northern ridge and dives back down the west
// shore to the start gantry.
const CONTROL_POINTS = [
  [-350, 620], // start/finish line, heading east
  [150, 645],
  [650, 560],
  [1020, 360], // beach curve
  [1150, -40], // headland climb
  [980, -420], // lighthouse hairpin
  [560, -560],
  [180, -380], // palm grove kink
  [-140, -620],
  [-620, -700], // northern ridge
  [-1020, -460],
  [-1120, 0], // west shore straight
  [-980, 420],
  [-700, 600],
];

// Island outline: a wobbled ellipse. The ocean is everything outside it.
export const ISLAND = { cx: 0, cy: -40, rx: 1520, ry: 1060 };
export const GRASS = { cx: -30, cy: -60, rx: 1300, ry: 880 };

/** Radius multiplier of the island/grass outline at an angle (gentle wobble). */
export function outlineWobble(angle, phase) {
  return (
    1 +
    0.045 * Math.sin(angle * 3 + phase) +
    0.03 * Math.sin(angle * 5 + phase * 2.1) +
    0.018 * Math.sin(angle * 8 + phase * 0.7)
  );
}

/** Point on a wobbled-ellipse outline. */
export function outlinePoint(blob, angle, phase, scale = 1) {
  const wobble = outlineWobble(angle, phase) * scale;
  return {
    x: blob.cx + Math.cos(angle) * blob.rx * wobble,
    y: blob.cy + Math.sin(angle) * blob.ry * wobble,
  };
}

/** Is a world point inside the wobbled ellipse (roughly, for scenery)? */
export function insideBlob(blob, x, y, phase, scale = 1) {
  const dx = (x - blob.cx) / (blob.rx * scale);
  const dy = (y - blob.cy) / (blob.ry * scale);
  const angle = Math.atan2(dy, dx);
  const wobble = outlineWobble(angle, phase);
  return dx * dx + dy * dy < wobble * wobble;
}

/** One point on a Catmull-Rom segment. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1[0] +
        (-p0[0] + p2[0]) * t +
        (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
        (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    y:
      0.5 *
      (2 * p1[1] +
        (-p0[1] + p2[1]) * t +
        (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
        (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  };
}

/** Resample the spline into centreline samples with tangent, normal, curvature. */
function buildCentreline() {
  const raw = [];
  const count = CONTROL_POINTS.length;
  for (let i = 0; i < count; i += 1) {
    const p0 = CONTROL_POINTS[(i + count - 1) % count];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % count];
    const p3 = CONTROL_POINTS[(i + 2) % count];
    const chord = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(6, Math.round(chord / TRACK.sampleSpacing));
    for (let s = 0; s < steps; s += 1) raw.push(catmullRom(p0, p1, p2, p3, s / steps));
  }
  const samples = raw.map((point, index) => {
    const prev = raw[(index + raw.length - 1) % raw.length];
    const next = raw[(index + 1) % raw.length];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    tx /= len;
    ty /= len;
    return {
      x: point.x,
      y: point.y,
      tx,
      ty,
      nx: -ty, // left-hand normal
      ny: tx,
      heading: Math.atan2(ty, tx),
      curvature: 0,
      distance: 0, // cumulative metres-ish (pixels) from the start line
    };
  });
  let total = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const here = samples[i];
    const next = samples[(i + 1) % samples.length];
    here.distance = total;
    total += Math.hypot(next.x - here.x, next.y - here.y);
    const prev = samples[(i + samples.length - 1) % samples.length];
    let turn = next.heading - prev.heading;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    here.curvature = turn; // signed heading change across this sample
  }
  return { samples, length: total };
}

/**
 * Scatter scenery with a fixed seed: palms, flowers, rocks and beach
 * umbrellas that keep clear of the tarmac, plus the grandstand, the start
 * gantry, the lighthouse and boats bobbing offshore.
 */
function buildScenery(track) {
  const random = createRandom(20261222);
  const palms = [];
  const flowers = [];
  const rocks = [];
  const umbrellas = [];
  const bushes = [];

  function clearOfTrack(x, y, margin) {
    const near = track.nearestSample(x, y, -1);
    return near.distance > TRACK.halfWidth + margin;
  }

  for (let attempt = 0; attempt < 900 && palms.length < 130; attempt += 1) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random());
    const x = ISLAND.cx + Math.cos(angle) * ISLAND.rx * 0.96 * radius;
    const y = ISLAND.cy + Math.sin(angle) * ISLAND.ry * 0.96 * radius;
    if (!insideBlob(ISLAND, x, y, 1.7, 0.985)) continue;
    if (!clearOfTrack(x, y, 46)) continue;
    palms.push({
      x,
      y,
      size: 0.8 + random() * 0.65,
      lean: (random() - 0.5) * 0.5,
      phase: random() * Math.PI * 2,
      fronds: 7 + Math.floor(random() * 3),
    });
  }

  for (let attempt = 0; attempt < 1400 && flowers.length < 260; attempt += 1) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random());
    const x = GRASS.cx + Math.cos(angle) * GRASS.rx * radius;
    const y = GRASS.cy + Math.sin(angle) * GRASS.ry * radius;
    if (!insideBlob(GRASS, x, y, 4.2, 0.99)) continue;
    if (!clearOfTrack(x, y, 18)) continue;
    flowers.push({
      x,
      y,
      hue: ['#ff6b9d', '#ffd23f', '#ffffff', '#ff8c42', '#c77dff'][Math.floor(random() * 5)],
      size: 2.4 + random() * 2.6,
    });
  }

  for (let attempt = 0; attempt < 500 && bushes.length < 70; attempt += 1) {
    const angle = random() * Math.PI * 2;
    const radius = Math.sqrt(random());
    const x = GRASS.cx + Math.cos(angle) * GRASS.rx * radius;
    const y = GRASS.cy + Math.sin(angle) * GRASS.ry * radius;
    if (!insideBlob(GRASS, x, y, 4.2, 0.98)) continue;
    if (!clearOfTrack(x, y, 34)) continue;
    bushes.push({ x, y, size: 14 + random() * 22, phase: random() * Math.PI * 2 });
  }

  for (let attempt = 0; attempt < 400 && umbrellas.length < 26; attempt += 1) {
    const angle = random() * Math.PI * 2;
    const point = outlinePoint(ISLAND, angle, 1.7, 0.9 + random() * 0.06);
    if (!clearOfTrack(point.x, point.y, 60)) continue;
    if (insideBlob(GRASS, point.x, point.y, 4.2, 1.0)) continue;
    umbrellas.push({
      x: point.x,
      y: point.y,
      color: ['#e8433f', '#2b7fd4', '#ffb62e', '#2e9e5b', '#e563b8'][Math.floor(random() * 5)],
      angle: random() * Math.PI * 2,
    });
  }

  for (let attempt = 0; attempt < 300 && rocks.length < 34; attempt += 1) {
    const angle = random() * Math.PI * 2;
    const point = outlinePoint(ISLAND, angle, 1.7, 0.97 + random() * 0.1);
    if (!clearOfTrack(point.x, point.y, 40)) continue;
    rocks.push({ x: point.x, y: point.y, size: 10 + random() * 26, seed: random() * 100 });
  }

  const boats = [];
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2 + random() * 0.5;
    const point = outlinePoint(ISLAND, angle, 1.7, 1.16 + random() * 0.22);
    boats.push({
      x: point.x,
      y: point.y,
      heading: random() * Math.PI * 2,
      color: ['#e8433f', '#2b7fd4', '#ffb62e', '#ffffff'][Math.floor(random() * 4)],
      phase: random() * Math.PI * 2,
    });
  }

  // Grandstand south of the start straight, facing the grid.
  const grandstand = { x: -60, y: 862, width: 620, depth: 96, rows: 6, seed: 77 };
  // Lighthouse on the headland outside the hairpin.
  const lighthouse = { x: 1365, y: -330 };
  // Festival tents in the infield.
  const tents = [
    { x: -60, y: 120, color: '#e8433f' },
    { x: 90, y: 190, color: '#2b7fd4' },
    { x: -210, y: 230, color: '#ffb62e' },
    { x: 420, y: -80, color: '#2e9e5b' },
  ];
  // Bunting poles flanking the start straight.
  const bunting = [];
  for (let i = 0; i < 6; i += 1) {
    const at = track.pointAt(track.sampleCount * 0.0 + i * 16 - 30);
    bunting.push({ x: at.x + at.nx * (TRACK.halfWidth + 26), y: at.y + at.ny * (TRACK.halfWidth + 26) });
    bunting.push({ x: at.x - at.nx * (TRACK.halfWidth + 26), y: at.y - at.ny * (TRACK.halfWidth + 26) });
  }

  return { palms, flowers, rocks, umbrellas, bushes, boats, grandstand, lighthouse, tents, bunting };
}

/** Item-box rows: four boxes across the tarmac at four points of the lap. */
function buildItemBoxSpots(track) {
  const spots = [];
  const rowsAt = [0.085, 0.34, 0.565, 0.815];
  for (const fraction of rowsAt) {
    const at = track.pointAt(fraction * track.sampleCount);
    for (const lateral of [-64, -22, 22, 64]) {
      spots.push({ x: at.x + at.nx * lateral, y: at.y + at.ny * lateral, row: fraction });
    }
  }
  return spots;
}

/** Golden mango pickups strung along the racing line in short arcs. */
function buildMangoSpots(track) {
  const spots = [];
  const arcsAt = [0.16, 0.27, 0.44, 0.68, 0.76, 0.93];
  for (let a = 0; a < arcsAt.length; a += 1) {
    const base = arcsAt[a] * track.sampleCount;
    const side = a % 2 === 0 ? 34 : -34;
    for (let i = 0; i < 5; i += 1) {
      const at = track.pointAt(base + i * 4.2);
      const lateral = side * Math.sin((i / 4) * Math.PI) + (a % 2 === 0 ? 8 : -8);
      spots.push({ x: at.x + at.nx * lateral, y: at.y + at.ny * lateral });
    }
  }
  return spots;
}

/** The eight starting-grid slots behind the line, two abreast and staggered. */
function buildGridSlots(track) {
  const slots = [];
  for (let slot = 0; slot < 8; slot += 1) {
    const row = Math.floor(slot / 2);
    const column = slot % 2;
    const backSamples = (76 + row * 86 + column * 34) / TRACK.sampleSpacing;
    const at = track.pointAt(-backSamples);
    const lateral = column === 0 ? -44 : 44;
    slots.push({
      x: at.x + at.nx * lateral,
      y: at.y + at.ny * lateral,
      heading: at.heading,
      progress: -backSamples,
    });
  }
  return slots;
}

/**
 * Build the circuit and its query helpers.
 * - pointAt(progress): interpolated centreline point (progress in samples,
 *   may be fractional or negative; wraps around the lap).
 * - nearestSample(x, y, hint): closest centreline sample; with a hint index
 *   the search is windowed so progress cannot jump across the infield.
 * - surfaceAt(x, y, hint): 'tarmac' | 'kerb' | 'grass' | 'sand'.
 */
export function createTrack() {
  const { samples, length } = buildCentreline();
  const sampleCount = samples.length;

  const track = {
    samples,
    sampleCount,
    length,
    halfWidth: TRACK.halfWidth,

    pointAt(progress) {
      const wrapped = ((progress % sampleCount) + sampleCount) % sampleCount;
      const index = Math.floor(wrapped);
      const frac = wrapped - index;
      const a = samples[index];
      const b = samples[(index + 1) % sampleCount];
      const tx = a.tx + (b.tx - a.tx) * frac;
      const ty = a.ty + (b.ty - a.ty) * frac;
      const len = Math.hypot(tx, ty) || 1;
      return {
        x: a.x + (b.x - a.x) * frac,
        y: a.y + (b.y - a.y) * frac,
        tx: tx / len,
        ty: ty / len,
        nx: -ty / len,
        ny: tx / len,
        heading: Math.atan2(ty, tx),
        curvature: a.curvature + (b.curvature - a.curvature) * frac,
      };
    },

    nearestSample(x, y, hint) {
      let bestIndex = 0;
      let bestDistanceSq = Infinity;
      if (hint >= 0) {
        const window = 46;
        for (let offset = -window; offset <= window; offset += 1) {
          const index = ((hint + offset) % sampleCount + sampleCount) % sampleCount;
          const sample = samples[index];
          const dx = x - sample.x;
          const dy = y - sample.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < bestDistanceSq) {
            bestDistanceSq = distSq;
            bestIndex = index;
          }
        }
        // Far from the window (respawn, first frame): fall back to a full scan.
        if (bestDistanceSq < 520 * 520) {
          return { index: bestIndex, distance: Math.sqrt(bestDistanceSq) };
        }
      }
      bestDistanceSq = Infinity;
      for (let index = 0; index < sampleCount; index += 1) {
        const sample = samples[index];
        const dx = x - sample.x;
        const dy = y - sample.y;
        const distSq = dx * dx + dy * dy;
        if (distSq < bestDistanceSq) {
          bestDistanceSq = distSq;
          bestIndex = index;
        }
      }
      return { index: bestIndex, distance: Math.sqrt(bestDistanceSq) };
    },

    /** Signed lateral offset from the centreline (positive = left of travel). */
    lateralOffset(x, y, sampleIndex) {
      const sample = samples[((sampleIndex % sampleCount) + sampleCount) % sampleCount];
      return (x - sample.x) * sample.nx + (y - sample.y) * sample.ny;
    },

    surfaceAt(x, y, hint) {
      const near = track.nearestSample(x, y, hint);
      if (near.distance <= TRACK.halfWidth - 4) return 'tarmac';
      if (near.distance <= TRACK.halfWidth + TRACK.kerbWidth) return 'kerb';
      return insideBlob(GRASS, x, y, 4.2, 1.0) ? 'grass' : 'sand';
    },

    /** How sharply the track bends over the next `lookahead` samples (radians). */
    bendAhead(progress, lookahead) {
      let bend = 0;
      const start = Math.floor(progress);
      for (let i = 0; i < lookahead; i += 1) {
        const sample = samples[((start + i) % sampleCount + sampleCount) % sampleCount];
        bend += Math.abs(sample.curvature);
      }
      return bend;
    },

    /** Clamp a lateral offset to stay on the tarmac with a margin. */
    clampLateral(lateral, margin = 26) {
      return clamp(lateral, -(TRACK.halfWidth - margin), TRACK.halfWidth - margin);
    },
  };

  track.scenery = buildScenery(track);
  track.itemBoxSpots = buildItemBoxSpots(track);
  track.mangoSpots = buildMangoSpots(track);
  track.gridSlots = buildGridSlots(track);
  track.startLine = track.pointAt(0);
  return track;
}
