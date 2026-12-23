// circuits.js — the three DRIFTLINE GP circuits and the spline maths every
// other module leans on. A circuit is a closed Catmull-Rom loop through hand
// placed control points; we bake it once into evenly spaced samples with a
// tangent and a curvature estimate, so physics, AI, the minimap and the
// painter all read the same truth.
//
//   1. Mango Coast        — day beach, wide sweepers, palm shade
//   2. Neon Night Market  — night, tight lantern alleys, glowing signage
//   3. Volcano Sunset     — dusk caldera rim, lava channels, ember drift

export const TAU = Math.PI * 2;
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function angWrap(a) { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; }
export function mulberry(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const CIRCUITS = [
  {
    id: 'coast', name: 'Mango Coast', tag: 'DAY · BEACH SWEEPERS', laps: 3, width: 168,
    blurb: 'Wide sunny sweepers under the palms. Paint long grooves on the shore bends and dare the pack to steal them.',
    sky: ['#7fd4f2', '#c9f2e4'], ground: '#f2d492', groundAlt: '#ecc987', water: '#2fb3c9',
    road: '#8a7f74', roadAlt: '#7e7368', kerbA: '#ff5d47', kerbB: '#fff6e8', line: '#ffffff',
    propKinds: ['palm', 'umbrella', 'rock', 'shell'], accent: '#ff8c42', groove: '#ffb02e',
    points: [[0, -980], [620, -900], [1050, -520], [980, -60], [1240, 380], [900, 760], [380, 640],
             [120, 980], [-420, 900], [-760, 520], [-560, 120], [-1020, -160], [-1080, -640], [-520, -900]],
  },
  {
    id: 'neon', name: 'Neon Night Market', tag: 'NIGHT · LANTERN ALLEYS', laps: 3, width: 150,
    blurb: 'Tight neon alleys between market stalls. Grooves glow twice as bright here — and twice as stealable.',
    sky: ['#0d1030', '#241447'], ground: '#1a1d3d', groundAlt: '#161936', water: '#10142e',
    road: '#33365e', roadAlt: '#2d3054', kerbA: '#ff2e88', kerbB: '#22e6ff', line: '#aef4ff',
    propKinds: ['lantern', 'stall', 'sign', 'crate'], accent: '#ff2e88', groove: '#22e6ff',
    points: [[0, -900], [520, -820], [760, -420], [430, -180], [700, 180], [1080, 420], [760, 820],
             [240, 700], [-60, 1010], [-560, 860], [-880, 420], [-560, 60], [-920, -320], [-640, -760]],
  },
  {
    id: 'volcano', name: 'Volcano Sunset', tag: 'DUSK · CALDERA RIM', laps: 3, width: 158,
    blurb: 'A rim road over lava channels at sunset. Every groove you lay burns like a fuse behind you.',
    sky: ['#3b1d4e', '#ff7a45'], ground: '#4a2c33', groundAlt: '#41262d', water: '#ff5a1f',
    road: '#5d4a4a', roadAlt: '#534040', kerbA: '#ffd23e', kerbB: '#2b1a20', line: '#ffe9c9',
    propKinds: ['basalt', 'ember', 'crystal', 'vent'], accent: '#ff7a45', groove: '#ffd23e',
    points: [[0, -1020], [700, -860], [1120, -380], [820, 60], [1180, 520], [720, 900], [180, 720],
             [-160, 1040], [-700, 880], [-1040, 380], [-700, -40], [-1120, -480], [-720, -920], [-280, -760]],
  },
];

// Bake a circuit definition into samples: [{x,y,tx,ty,curve,s}] spaced ~14px.
export function bakeCircuit(def) {
  const pts = def.points, n = pts.length, raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const steps = 26;
    for (let j = 0; j < steps; j++) {
      const t = j / steps, t2 = t * t, t3 = t2 * t;
      raw.push([
        0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ]);
    }
  }
  // Resample evenly by arc length.
  const segLen = [];
  let total = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i], b = raw[(i + 1) % raw.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]); segLen.push(d); total += d;
  }
  const spacing = 14, count = Math.max(120, Math.round(total / spacing));
  const samples = [];
  let cursor = 0, acc = 0;
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total;
    while (acc + segLen[cursor] < target) { acc += segLen[cursor]; cursor = (cursor + 1) % raw.length; }
    const a = raw[cursor], b = raw[(cursor + 1) % raw.length];
    const f = segLen[cursor] ? (target - acc) / segLen[cursor] : 0;
    samples.push({ x: lerp(a[0], b[0], f), y: lerp(a[1], b[1], f), s: target });
  }
  for (let k = 0; k < count; k++) {
    const prev = samples[(k - 3 + count) % count], next = samples[(k + 3) % count];
    const dx = next.x - prev.x, dy = next.y - prev.y, m = Math.hypot(dx, dy) || 1;
    samples[k].tx = dx / m; samples[k].ty = dy / m;
    samples[k].ang = Math.atan2(dy, dx);
  }
  for (let k = 0; k < count; k++) {
    const a = samples[(k - 6 + count) % count].ang, b = samples[(k + 6) % count].ang;
    samples[k].curve = angWrap(b - a); // signed bend over ~168px ahead window
  }
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const p of samples) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  return { def, samples, count, length: total, spacing: total / count, bounds: { minX, minY, maxX, maxY } };
}

// Nearest sample index to (x,y), searching a window around `hint` (karts move
// continuously, so a local window is exact and cheap). hint<0 = full scan.
export function nearestSample(track, x, y, hint) {
  const { samples, count } = track;
  let best = 0, bestD = Infinity;
  if (hint == null || hint < 0) {
    for (let i = 0; i < count; i++) { const d = (samples[i].x - x) ** 2 + (samples[i].y - y) ** 2; if (d < bestD) { bestD = d; best = i; } }
  } else {
    for (let o = -42; o <= 42; o++) {
      const i = (hint + o + count) % count;
      const d = (samples[i].x - x) ** 2 + (samples[i].y - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  const p = samples[best];
  const lateral = (x - p.x) * -p.ty + (y - p.y) * p.tx; // signed offset from centreline
  return { idx: best, dist: Math.sqrt(bestD), lateral };
}

export function sampleAt(track, idx, lateral = 0) {
  const p = track.samples[((idx % track.count) + track.count) % track.count];
  return { x: p.x - p.ty * lateral, y: p.y + p.tx * lateral, ang: p.ang, tx: p.tx, ty: p.ty, curve: p.curve };
}

// Deterministic scenery: props sprinkled off-road, plus grandstand + arch
// anchors near the start line. Same seed every load = same circuit dressing.
export function scatterProps(track, seed) {
  const rnd = mulberry(seed), def = track.def, props = [];
  const half = def.width / 2;
  for (let i = 0; i < 340 && props.length < 230; i++) {
    const idx = Math.floor(rnd() * track.count);
    const side = rnd() < 0.5 ? -1 : 1;
    const off = half + 46 + rnd() * 420;
    const at = sampleAt(track, idx, side * off);
    if (nearestSample(track, at.x, at.y, idx).dist < half + 34) continue; // keep other road legs clear
    props.push({ kind: def.propKinds[Math.floor(rnd() * def.propKinds.length)], x: at.x, y: at.y,
                 r: 16 + rnd() * 30, rot: rnd() * TAU, tone: rnd() });
  }
  // Item-box rows: five stations around the lap, four boxes abreast.
  const boxes = [];
  for (const frac of [0.14, 0.34, 0.54, 0.74, 0.92]) {
    const idx = Math.floor(frac * track.count);
    for (const lat of [-0.32, -0.11, 0.11, 0.32]) {
      const at = sampleAt(track, idx, lat * def.width);
      boxes.push({ x: at.x, y: at.y, idx, taken: 0, spin: rnd() * TAU });
    }
  }
  return { props, boxes };
}
