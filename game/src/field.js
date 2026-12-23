// field.js — the eight racers, kart physics, the DRIFTLINE groove system and
// the rival AI. The hook lives here: holding a drift paints a glowing groove
// segment onto the road every few metres; the groove lives ~6 seconds and
// ANY kart that rides it — the painter or a thief — gets boosted along it,
// building a GROOVE xN chain. Rivals actively hunt your grooves to steal
// them, and you should hunt theirs.

import { clamp, lerp, angWrap, nearestSample, sampleAt, mulberry } from './circuits.js';
import { sfx } from './synth.js';

// name, paint, accent, top-speed / grip / boost stats (0.85–1.15), personality
export const ROSTER = [
  { name: 'YOU',        paint: '#ffcf3e', accent: '#e63b2e', speed: 1.00, grip: 1.00, boost: 1.00, skill: 1.00 },
  { name: 'MIRA VOLT',  paint: '#ff2e88', accent: '#22e6ff', speed: 1.04, grip: 0.94, boost: 1.08, skill: 0.97 },
  { name: 'CAPT. COCO', paint: '#2ec4b6', accent: '#fff3d6', speed: 0.97, grip: 1.08, boost: 0.96, skill: 0.93 },
  { name: 'BARON VEX',  paint: '#5b2ee5', accent: '#ffd23e', speed: 1.06, grip: 0.90, boost: 1.04, skill: 0.95 },
  { name: 'PIPPA JET',  paint: '#ff7a45', accent: '#2b2d5c', speed: 1.01, grip: 1.02, boost: 1.10, skill: 0.92 },
  { name: 'OLD SALT',   paint: '#4a90d9', accent: '#ffffff', speed: 0.95, grip: 1.10, boost: 0.92, skill: 0.90 },
  { name: 'NOVA-9',     paint: '#c0c8e8', accent: '#ff2e88', speed: 1.03, grip: 0.97, boost: 1.02, skill: 0.94 },
  { name: 'DUCHESS RUE',paint: '#37b24d', accent: '#ffe066', speed: 0.99, grip: 1.04, boost: 1.06, skill: 0.91 },
];

export const GROOVE_LIFE = 6.0;      // seconds a painted groove stays stealable
export const DRIFT_TIERS = [0.45, 1.0, 1.7]; // charge seconds for blue / orange / violet

export function makeKart(rosterIdx, gridSlot, track) {
  const r = ROSTER[rosterIdx];
  // Staggered grid behind the start line: two columns, player last (slot 7).
  const row = Math.floor(gridSlot / 2), col = gridSlot % 2;
  const back = 46 + row * 62, lat = (col === 0 ? -0.24 : 0.24) * track.def.width;
  const idx = track.count - Math.round(back / track.spacing);
  const at = sampleAt(track, idx, lat);
  return {
    id: rosterIdx, name: r.name, paint: r.paint, accent: r.accent, stats: r,
    isPlayer: rosterIdx === 0,
    x: at.x, y: at.y, ang: at.ang, vx: 0, vy: 0, idx: ((idx % track.count) + track.count) % track.count,
    lateral: lat, offroad: false, speed: 0,
    lap: 1, progress: -back / track.spacing, prevIdx: ((idx % track.count) + track.count) % track.count,
    finished: false, finishTime: 0, place: gridSlot + 1,
    item: null, roulette: 0, rouletteShown: 0,
    drifting: false, driftDir: 0, driftCharge: 0, driftTier: 0, grooveDrop: 0,
    boostT: 0, boostPower: 0, spinT: 0, shrinkT: 0, shieldT: 0, ghostT: 0, inkT: 0,
    hopT: 0, magnetT: 0, slipCharge: 0, slipT: 0,
    grooveChain: 0, grooveIdle: 0, grooveSeen: new Set(), grooveBoostT: 0, steals: 0, painted: 0,
    lapStart: 0, bestLap: 0, lastLap: 0, wheelSpin: 0, steerVis: 0,
    ai: { offset: lat, offsetGoal: lat, wander: Math.random() * 9, itemDelay: 2 + Math.random() * 3, driftCool: 0 },
    input: { throttle: 0, brake: 0, steer: 0, drift: false, useItem: false },
  };
}

// ---- particles (simulation side; paint.js draws them) --------------------
export function puff(G, x, y, opts = {}) {
  const { n = 6, color = '#ffffff', speed = 90, life = 0.6, size = 5, dir = null, spread = Math.PI * 2, grav = 0, glow = false } = opts;
  for (let i = 0; i < n; i++) {
    const a = dir == null ? Math.random() * Math.PI * 2 : dir + (Math.random() - 0.5) * spread;
    const v = speed * (0.35 + Math.random() * 0.85);
    G.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + Math.random() * 0.7),
                       maxLife: life, size: size * (0.6 + Math.random() * 0.9), color, grav, glow });
  }
  if (G.particles.length > 900) G.particles.splice(0, G.particles.length - 900);
}
export function stepParticles(G, dt) {
  for (let i = G.particles.length - 1; i >= 0; i--) {
    const p = G.particles[i];
    p.life -= dt; if (p.life <= 0) { G.particles.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt;
    p.vx *= (1 - 1.6 * dt); p.vy *= (1 - 1.6 * dt);
  }
}

// ---- the groove system -----------------------------------------------------
// A groove segment is a short glowing ribbon quad laid behind a drifting
// kart. Riding any live segment (yours or a rival's) feeds boost; riding a
// rival's counts as a STEAL and pays a bigger chain bonus.
export function layGroove(G, kart) {
  const bx = kart.x - Math.cos(kart.ang) * 16, by = kart.y - Math.sin(kart.ang) * 16;
  const fresh = kart._gx == null || Math.hypot(bx - kart._gx, by - kart._gy) > 90;
  const seg = { id: ++G.grooveSeq, x: bx, y: by, px: fresh ? bx : kart._gx, py: fresh ? by : kart._gy,
                owner: kart.id, color: kart.paint, born: G.time, life: GROOVE_LIFE };
  kart._gx = bx; kart._gy = by;
  G.grooves.push(seg);
  kart.painted++;
  if (G.grooves.length > 1100) G.grooves.splice(0, G.grooves.length - 1100);
}

function rideGrooves(G, kart, dt) {
  kart.grooveIdle += dt;
  if (kart.grooveIdle > 1.1 && kart.grooveChain > 0) { kart.grooveChain = 0; kart.grooveSeen.clear(); }
  if (kart.speed < 120 || kart.spinT > 0) return;
  // Newest segments are likeliest under the wheels: scan backwards, bounded.
  let touched = false;
  for (let i = G.grooves.length - 1, scanned = 0; i >= 0 && scanned < 420; i--, scanned++) {
    const s = G.grooves[i];
    if (G.time - s.born > s.life) continue;
    const dx = kart.x - s.x, dy = kart.y - s.y;
    if (dx * dx + dy * dy > 34 * 34) continue;
    touched = true;
    if (!kart.grooveSeen.has(s.id)) {
      kart.grooveSeen.add(s.id);
      kart.grooveChain++;
      kart.grooveIdle = 0;
      const stolen = s.owner !== kart.id;
      if (stolen) kart.steals++;
      if (kart.isPlayer) { stolen ? sfx.steal() : sfx.groove(kart.grooveChain); }
      if (kart.grooveChain > 0 && kart.grooveChain % 8 === 0) {
        G.banner = { text: stolen ? `GROOVE STOLEN x${kart.grooveChain}!` : `GROOVE x${kart.grooveChain}`, until: G.time + 1.4, color: kart.paint };
      }
      puff(G, kart.x, kart.y, { n: 3, color: s.color, speed: 60, life: 0.4, size: 4, glow: true });
    }
    break; // one segment per step is enough to keep the boost fed
  }
  if (touched) {
    kart.grooveBoostT = 0.35; // refreshed while riding the line
    kart.grooveIdle = 0;
  }
}

export function pruneGrooves(G) {
  while (G.grooves.length && G.time - G.grooves[0].born > G.grooves[0].life + 0.4) G.grooves.shift();
}

// ---- AI brain ---------------------------------------------------------------
function aiDrive(G, kart, dt) {
  const track = G.track, inp = kart.input;
  const skill = kart.stats.skill;
  kart.ai.wander -= dt;
  if (kart.ai.wander <= 0) {
    kart.ai.wander = 1.6 + Math.random() * 2.4;
    kart.ai.offsetGoal = (Math.random() * 2 - 1) * track.def.width * 0.3;
  }
  kart.ai.offset = lerp(kart.ai.offset, kart.ai.offsetGoal, Math.min(1, dt * 0.8));
  // Groove hunting: if a live rival groove lies just ahead, aim for it.
  let targetLat = kart.ai.offset;
  if (kart.speed > 170) {
    for (let i = G.grooves.length - 1, scanned = 0; i >= 0 && scanned < 300; i--, scanned++) {
      const s = G.grooves[i];
      if (s.owner === kart.id || G.time - s.born > s.life) continue;
      const dx = s.x - kart.x, dy = s.y - kart.y;
      const ahead = dx * Math.cos(kart.ang) + dy * Math.sin(kart.ang);
      const side = -dx * Math.sin(kart.ang) + dy * Math.cos(kart.ang);
      if (ahead > 40 && ahead < 230 && Math.abs(side) < 90) { targetLat = clamp(kart.lateral + side, -track.def.width * 0.42, track.def.width * 0.42); break; }
    }
  }
  const look = Math.round((120 + kart.speed * 0.55) / track.spacing);
  const target = sampleAt(track, kart.idx + look, targetLat);
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const diff = angWrap(want - kart.ang);
  inp.steer = clamp(diff * 2.4, -1, 1);
  // Corner speed judgement from baked curvature ahead.
  const curveAhead = Math.abs(sampleAt(track, kart.idx + Math.round(190 / track.spacing)).curve);
  const cornerCap = clamp(1.12 - curveAhead * (1.55 - skill * 0.5), 0.42, 1);
  const topNow = topSpeed(G, kart);
  inp.throttle = kart.speed < topNow * cornerCap ? 1 : 0;
  inp.brake = kart.speed > topNow * (cornerCap + 0.22) ? 1 : 0;
  // Drift the committed bends — this is what paints stealable grooves.
  kart.ai.driftCool -= dt;
  const bend = sampleAt(track, kart.idx + Math.round(150 / track.spacing)).curve;
  inp.drift = Math.abs(bend) > 0.34 && kart.speed > 250 && kart.ai.driftCool <= 0 && Math.abs(diff) > 0.12;
  if (!inp.drift && kart.drifting) kart.ai.driftCool = 1.2 + Math.random();
  // Item use: hold a beat, then fire; hazards only with someone behind.
  inp.useItem = false;
  if (kart.item && kart.roulette <= 0) {
    kart.ai.itemDelay -= dt;
    if (kart.ai.itemDelay <= 0) { inp.useItem = true; kart.ai.itemDelay = 2.5 + Math.random() * 4; }
  }
  // Traffic: nudge away from a kart dead ahead.
  for (const other of G.karts) {
    if (other === kart) continue;
    const dx = other.x - kart.x, dy = other.y - kart.y;
    const ahead = dx * Math.cos(kart.ang) + dy * Math.sin(kart.ang);
    const side = -dx * Math.sin(kart.ang) + dy * Math.cos(kart.ang);
    if (ahead > 0 && ahead < 74 && Math.abs(side) < 30) inp.steer += side > 0 ? -0.55 : 0.55;
  }
  inp.steer = clamp(inp.steer, -1, 1);
}

export function topSpeed(G, kart) {
  let top = 438 * kart.stats.speed;
  if (kart.boostT > 0) top += 190 * kart.boostPower * kart.stats.boost;
  if (kart.grooveBoostT > 0) top += 74 + Math.min(66, kart.grooveChain * 4); // chain pays speed
  if (kart.slipT > 0) top += 120;
  if (kart.shrinkT > 0) top *= 0.62;
  if (kart.offroad && kart.hopT <= 0) top *= 0.46;
  if (!kart.isPlayer && G.player) {
    // Rubber band: keep the pack honest but beatable.
    const gap = (G.player.progress - kart.progress) * G.track.spacing; // px ahead of rival
    top *= clamp(1 + gap * 0.000045, 0.94, 1.09);
  }
  return top;
}

// ---- one physics step for one kart ------------------------------------------
export function stepKart(G, kart, dt) {
  const track = G.track;
  if (!kart.isPlayer && G.phase === 'race') aiDrive(G, kart, dt);
  const inp = kart.input;
  const fx = Math.cos(kart.ang), fy = Math.sin(kart.ang);
  let fwd = kart.vx * fx + kart.vy * fy;
  let lat = -kart.vx * fy + kart.vy * fx;
  kart.speed = fwd;

  for (const k of ['boostT', 'spinT', 'shrinkT', 'shieldT', 'ghostT', 'inkT', 'magnetT', 'slipT', 'grooveBoostT']) {
    if (kart[k] > 0) kart[k] = Math.max(0, kart[k] - dt);
  }
  if (kart.hopT > 0) kart.hopT = Math.max(0, kart.hopT - dt);

  const frozen = G.phase !== 'race' || kart.spinT > 0;
  // Steering: authority grows with speed, drift sharpens it.
  const steerAuthority = clamp(Math.abs(fwd) / 190, 0, 1) * (kart.drifting ? 1.5 : 1);
  if (!frozen) {
    kart.ang += inp.steer * 2.55 * steerAuthority * dt * (fwd < 0 ? -1 : 1) * (0.9 + kart.stats.grip * 0.1);
    kart.steerVis = lerp(kart.steerVis, inp.steer, Math.min(1, dt * 10));
  }
  if (kart.spinT > 0) kart.ang += 11 * dt;

  // Drift state machine: hold + steer + speed starts it, release pays boost.
  const wantDrift = !frozen && inp.drift && Math.abs(inp.steer) > 0.25 && fwd > 185 && kart.hopT <= 0;
  if (wantDrift && !kart.drifting) { kart.drifting = true; kart.driftDir = Math.sign(inp.steer); kart.driftCharge = 0; kart._gx = null; kart._gy = null; }
  if (kart.drifting) {
    if (!inp.drift || fwd < 130) {
      kart.drifting = false;
      const tier = kart.driftTier;
      if (tier > 0 && kart.spinT <= 0) {
        kart.boostT = [0, 0.55, 0.95, 1.45][tier];
        kart.boostPower = [0, 0.75, 1.0, 1.3][tier];
        if (kart.isPlayer) sfx.boost(tier);
        puff(G, kart.x, kart.y, { n: 14, color: ['#fff', '#3ec6ff', '#ffb02e', '#c86bff'][tier], speed: 130, life: 0.5, size: 5, glow: true });
      }
      kart.driftCharge = 0; kart.driftTier = 0;
    } else {
      kart.driftCharge += dt * (0.8 + Math.abs(inp.steer) * 0.45);
      kart.driftTier = kart.driftCharge >= DRIFT_TIERS[2] ? 3 : kart.driftCharge >= DRIFT_TIERS[1] ? 2 : kart.driftCharge >= DRIFT_TIERS[0] ? 1 : 0;
      kart.grooveDrop -= Math.abs(fwd) * dt;
      if (kart.grooveDrop <= 0) { kart.grooveDrop = 30; layGroove(G, kart); }
      if (Math.random() < 0.75) {
        puff(G, kart.x - fx * 18, kart.y - fy * 18, { n: 2, color: kart.driftTier >= 2 ? '#ffb02e' : kart.driftTier === 1 ? '#3ec6ff' : '#e8e8f0', speed: 55, life: 0.45, size: 4.5, glow: kart.driftTier > 0 });
      }
    }
  }

  // Longitudinal forces.
  const top = topSpeed(G, kart);
  if (!frozen && inp.throttle > 0) {
    const accel = 355 * (kart.boostT > 0 ? 1.5 : 1) * (kart.grooveBoostT > 0 ? 1.28 : 1);
    fwd += accel * inp.throttle * dt * clamp(1 - fwd / (top * 1.06), 0, 1.4);
  }
  if (!frozen && inp.brake > 0) fwd -= (fwd > 12 ? 520 : 210) * dt;
  fwd -= fwd * (kart.offroad ? 0.85 : 0.22) * dt;                 // drag
  if (fwd > top) fwd = Math.max(top, fwd - 300 * dt);             // soft cap
  fwd = clamp(fwd, -150, 760);
  // Grip: kill lateral slide, less while drifting (that slide IS the drift).
  const grip = (kart.drifting ? 2.1 : 8.5) * kart.stats.grip * (kart.offroad ? 0.6 : 1);
  lat *= Math.exp(-grip * dt);
  if (kart.drifting) lat += kart.driftDir * 46 * dt;

  const nfx = Math.cos(kart.ang), nfy = Math.sin(kart.ang);
  kart.vx = nfx * fwd - nfy * lat;
  kart.vy = nfy * fwd + nfx * lat;
  kart.x += kart.vx * dt; kart.y += kart.vy * dt;
  kart.wheelSpin += fwd * dt * 0.09;
  kart.speed = fwd;

  // Track position, lap + progress unwrap.
  const near = nearestSample(track, kart.x, kart.y, kart.idx);
  kart.idx = near.idx; kart.lateral = near.lateral;
  kart.offroad = near.dist > track.def.width / 2 + 6;
  let delta = near.idx - kart.prevIdx;
  if (delta > track.count / 2) delta -= track.count;
  if (delta < -track.count / 2) delta += track.count;
  kart.progress += delta;
  kart.prevIdx = near.idx;
  const lapNow = Math.floor(kart.progress / track.count) + 1;
  if (lapNow > kart.lap && G.phase === 'race' && !kart.finished) {
    kart.lastLap = G.raceTime - kart.lapStart;
    if (kart.lap >= 1 && kart.lastLap > 5) kart.bestLap = kart.bestLap ? Math.min(kart.bestLap, kart.lastLap) : kart.lastLap;
    kart.lapStart = G.raceTime;
    kart.lap = lapNow;
    if (kart.isPlayer) {
      if (lapNow === track.def.laps) { G.banner = { text: 'FINAL LAP!', until: G.time + 2, color: '#ffd23e' }; sfx.finalLap(); }
      else if (lapNow <= track.def.laps) { G.banner = { text: `LAP ${lapNow} / ${track.def.laps}`, until: G.time + 1.6, color: '#ffffff' }; sfx.lap(); }
    }
    if (lapNow > track.def.laps) {
      kart.finished = true; kart.finishTime = G.raceTime;
      if (kart.isPlayer) G.onPlayerFinish?.();
    }
  }

  rideGrooves(G, kart, dt);

  // Slipstream: sit in a rival's wake, then burst past.
  kart.slipCharge = Math.max(0, kart.slipCharge - dt * 0.7);
  if (fwd > 240 && kart.spinT <= 0) {
    for (const other of G.karts) {
      if (other === kart || other.finished) continue;
      const dx = other.x - kart.x, dy = other.y - kart.y;
      const ahead = dx * fx + dy * fy, side = Math.abs(-dx * fy + dy * fx);
      if (ahead > 34 && ahead < 118 && side < 26) {
        kart.slipCharge += dt;
        if (kart.slipCharge > 0.85 && kart.slipT <= 0) {
          kart.slipT = 1.1; kart.slipCharge = 0;
          if (kart.isPlayer) { sfx.slipstream(); G.banner = { text: 'SLIPSTREAM!', until: G.time + 1.1, color: '#aef4ff' }; }
        }
        break;
      }
    }
  }
  // Exhaust + boost flames.
  if ((kart.boostT > 0 || kart.grooveBoostT > 0) && Math.random() < 0.9) {
    puff(G, kart.x - nfx * 24, kart.y - nfy * 24, { n: 2, color: kart.grooveBoostT > 0 ? kart.paint : '#ff9a3e',
      speed: 40, life: 0.32, size: 6, dir: kart.ang + Math.PI, spread: 0.5, glow: true });
  }
  if (kart.offroad && Math.abs(fwd) > 90 && Math.random() < 0.5) {
    puff(G, kart.x, kart.y, { n: 2, color: track.def.groundAlt, speed: 70, life: 0.55, size: 6 });
  }
}

// Kart-on-kart: soft circle shove, ghost karts pass through.
export function collideKarts(G) {
  const ks = G.karts;
  for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
    const a = ks[i], b = ks[j];
    if (a.ghostT > 0 || b.ghostT > 0) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
    if (d2 > 46 * 46 || d2 === 0) continue;
    const d = Math.sqrt(d2), push = (46 - d) / 2, ux = dx / d, uy = dy / d;
    a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
    const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
    if (rel < 0) {
      a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
      b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
      if ((a.isPlayer || b.isPlayer) && Math.abs(rel) > 90) puff(G, (a.x + b.x) / 2, (a.y + b.y) / 2, { n: 8, color: '#ffe9a8', speed: 110, life: 0.35, size: 3.5, glow: true });
    }
  }
}

export function rankKarts(G) {
  const sorted = [...G.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((k, i) => { k.place = i + 1; });
  return sorted;
}

export { mulberry };
