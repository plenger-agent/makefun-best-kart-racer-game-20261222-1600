// arsenal.js — twelve items, the roulette that deals them, and everything
// they leave on the road. Position-weighted odds: leaders draw defence,
// tail-enders draw comebacks. Every item is real, usable by rivals too.

import { clamp } from './circuits.js';
import { puff } from './field.js';
import { sfx } from './synth.js';

export const ITEMS = [
  { id: 'turbo',    name: 'Turbo Can',    color: '#ff9a3e', desc: 'Instant boost burn',        front: 3, back: 3 },
  { id: 'coconut',  name: 'Coconut Bomb', color: '#8a5a33', desc: 'Lobbed blast, spins karts', front: 1, back: 3 },
  { id: 'banana',   name: 'Banana Peel',  color: '#ffd23e', desc: 'Drop a slippery trap',      front: 4, back: 1 },
  { id: 'shield',   name: 'Star Shield',  color: '#ffe066', desc: 'Blocks one hit, 8s',       front: 4, back: 2 },
  { id: 'magnet',   name: 'Groove Magnet',color: '#c86bff', desc: 'Pulls you onto grooves',    front: 2, back: 4 },
  { id: 'lightning',name: 'Lightning',    color: '#3ec6ff', desc: 'Shrinks everyone ahead',    front: 0, back: 3 },
  { id: 'ink',      name: 'Ink Squid',    color: '#3b3f66', desc: 'Blots rivals\u2019 view',  front: 1, back: 3 },
  { id: 'rocket',   name: 'Homing Rocket',color: '#e63b2e', desc: 'Hunts the kart ahead',      front: 0, back: 4 },
  { id: 'ghost',    name: 'Ghost Veil',   color: '#dfe9ff', desc: 'Phase through karts+traps', front: 2, back: 3 },
  { id: 'spring',   name: 'Spring Hop',   color: '#37b24d', desc: 'Leap + landing boost',      front: 3, back: 2 },
  { id: 'oil',      name: 'Oil Slick',    color: '#23233a', desc: 'Wide spin-out puddle',      front: 4, back: 1 },
  { id: 'crown',    name: 'Crown Steal',  color: '#ffb02e', desc: 'Steal the leader\u2019s item', front: 0, back: 3 },
];
export const itemById = (id) => ITEMS.find((i) => i.id === id);

function drawItem(kart) {
  const backness = clamp((kart.place - 1) / 7, 0, 1); // 0 = leader, 1 = last
  let total = 0;
  const weights = ITEMS.map((it) => { const w = it.front + (it.back - it.front) * backness; total += w; return w; });
  let roll = Math.random() * total;
  for (let i = 0; i < ITEMS.length; i++) { roll -= weights[i]; if (roll <= 0) return ITEMS[i].id; }
  return 'turbo';
}

export function hurtKart(G, victim, attacker, kind) {
  if (victim.ghostT > 0 || victim.hopT > 0.25 || victim.spinT > 0) return false;
  if (victim.shieldT > 0) {
    victim.shieldT = 0;
    puff(G, victim.x, victim.y, { n: 16, color: '#ffe066', speed: 150, life: 0.5, size: 5, glow: true });
    if (victim.isPlayer) G.banner = { text: 'SHIELD BLOCKED IT!', until: G.time + 1.3, color: '#ffe066' };
    return false;
  }
  victim.spinT = 1.15;
  victim.drifting = false; victim.driftCharge = 0; victim.driftTier = 0;
  victim.grooveChain = 0; victim.grooveSeen.clear();
  victim.vx *= 0.25; victim.vy *= 0.25;
  puff(G, victim.x, victim.y, { n: 18, color: '#ffffff', speed: 170, life: 0.6, size: 5 });
  if (victim.isPlayer) { sfx.spin(); G.shake = Math.max(G.shake, 7); G.banner = { text: kind === 'banana' ? 'BANANA!' : kind === 'oil' ? 'OIL SLICK!' : 'SPUN OUT!', until: G.time + 1.2, color: '#ff5d47' }; }
  if (attacker?.isPlayer) G.banner = { text: `GOT ${victim.name}!`, until: G.time + 1.2, color: '#ffd23e' };
  return true;
}

export function useItem(G, kart) {
  if (!kart.item || kart.roulette > 0 || kart.spinT > 0) return;
  const id = kart.item; kart.item = null;
  const fx = Math.cos(kart.ang), fy = Math.sin(kart.ang);
  const mine = kart.isPlayer;
  switch (id) {
    case 'turbo':
      kart.boostT = 1.25; kart.boostPower = 1.15;
      puff(G, kart.x, kart.y, { n: 16, color: '#ff9a3e', speed: 140, life: 0.5, size: 6, glow: true });
      if (mine) sfx.boost(2);
      break;
    case 'banana':
      G.hazards.push({ kind: 'banana', x: kart.x - fx * 34, y: kart.y - fy * 34, owner: kart.id, born: G.time, r: 17 });
      if (mine) sfx.click();
      break;
    case 'oil':
      G.hazards.push({ kind: 'oil', x: kart.x - fx * 40, y: kart.y - fy * 40, owner: kart.id, born: G.time, r: 34 });
      if (mine) sfx.splat();
      break;
    case 'coconut':
      G.shots.push({ kind: 'coconut', x: kart.x + fx * 26, y: kart.y + fy * 26, vx: kart.vx + fx * 330, vy: kart.vy + fy * 330, owner: kart.id, born: G.time, fuse: 1.05 });
      if (mine) sfx.spring();
      break;
    case 'rocket': {
      const ahead = G.karts.filter((k) => k !== kart && !k.finished && k.progress > kart.progress)
        .sort((a, b) => a.progress - b.progress)[0];
      G.shots.push({ kind: 'rocket', x: kart.x + fx * 30, y: kart.y + fy * 30, vx: fx * 300, vy: fy * 300,
                     ang: kart.ang, owner: kart.id, born: G.time, target: ahead?.id ?? null, fuse: 5 });
      if (mine) sfx.boost(3);
      break;
    }
    case 'shield':
      kart.shieldT = 8;
      if (mine) sfx.shield();
      break;
    case 'ghost':
      kart.ghostT = 3.2; kart.boostT = Math.max(kart.boostT, 0.7); kart.boostPower = Math.max(kart.boostPower, 0.8);
      if (mine) sfx.shield();
      break;
    case 'spring':
      kart.hopT = 0.62; kart.boostT = Math.max(kart.boostT, 0.8); kart.boostPower = Math.max(kart.boostPower, 0.85);
      puff(G, kart.x, kart.y, { n: 10, color: '#37b24d', speed: 100, life: 0.4, size: 5 });
      if (mine) sfx.spring();
      break;
    case 'magnet':
      kart.magnetT = 5;
      if (mine) { sfx.itemReady(); G.banner = { text: 'GROOVE MAGNET!', until: G.time + 1.3, color: '#c86bff' }; }
      break;
    case 'lightning': {
      let hit = 0;
      for (const other of G.karts) {
        if (other === kart || other.finished || other.progress <= kart.progress) continue;
        if (other.shieldT > 0) { other.shieldT = 0; continue; }
        other.shrinkT = 3.4; hit++;
        puff(G, other.x, other.y, { n: 12, color: '#3ec6ff', speed: 160, life: 0.45, size: 4, glow: true });
      }
      G.flash = 0.22;
      if (mine) { sfx.zap(); G.banner = { text: `LIGHTNING x${hit}!`, until: G.time + 1.4, color: '#3ec6ff' }; }
      else if (G.player.shrinkT > 0) { sfx.zap(); G.banner = { text: 'LIGHTNING! SHRUNK!', until: G.time + 1.4, color: '#3ec6ff' }; }
      break;
    }
    case 'ink': {
      for (const other of G.karts) {
        if (other === kart || other.finished) continue;
        other.inkT = 3.6;
        puff(G, other.x, other.y, { n: 10, color: '#23233a', speed: 110, life: 0.6, size: 7 });
      }
      if (mine) { sfx.splat(); G.banner = { text: 'INK SQUID!', until: G.time + 1.3, color: '#aab4ff' }; }
      else if (G.player.inkT > 0) sfx.splat();
      break;
    }
    case 'crown': {
      const leader = [...G.karts].filter((k) => k !== kart).sort((a, b) => b.progress - a.progress)[0];
      if (leader && leader.item) { kart.item = leader.item; leader.item = null; }
      else { kart.boostT = 1.0; kart.boostPower = 1.0; }
      puff(G, kart.x, kart.y, { n: 18, color: '#ffb02e', speed: 150, life: 0.6, size: 5, glow: true });
      if (mine) { sfx.steal(); G.banner = { text: leader?.item ? 'CROWN STOLEN!' : 'CROWN BOOST!', until: G.time + 1.4, color: '#ffb02e' }; }
      break;
    }
  }
  G.lastItemUse = { id, by: kart.name, at: G.time };
}

export function stepArsenal(G, dt) {
  // Item boxes: pickup starts the roulette; boxes respawn after 6s.
  for (const box of G.boxes) {
    if (box.taken > 0) { box.taken -= dt; continue; }
    for (const kart of G.karts) {
      if (kart.item || kart.roulette > 0 || kart.finished || kart.ghostT > 0) continue;
      const dx = kart.x - box.x, dy = kart.y - box.y;
      if (dx * dx + dy * dy < 36 * 36) {
        box.taken = 6;
        kart.roulette = 0.95;
        puff(G, box.x, box.y, { n: 12, color: '#aef4ff', speed: 120, life: 0.45, size: 4.5, glow: true });
        if (kart.isPlayer) sfx.pickup();
        break;
      }
    }
  }
  for (const kart of G.karts) {
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      kart.rouletteShown = ITEMS[Math.floor(G.time * 14 + kart.id * 3) % ITEMS.length].id;
      if (kart.isPlayer && Math.floor(G.time * 14) !== kart._tick) { kart._tick = Math.floor(G.time * 14); sfx.rouletteTick(); }
      if (kart.roulette <= 0) {
        kart.item = drawItem(kart);
        if (kart.isPlayer) sfx.itemReady();
      }
    }
    // Groove magnet: gentle pull toward the nearest live groove + feed boost.
    if (kart.magnetT > 0) {
      let best = null, bestD = 260 * 260;
      for (let i = G.grooves.length - 1, scanned = 0; i >= 0 && scanned < 400; i--, scanned++) {
        const s = G.grooves[i];
        if (G.time - s.born > s.life) continue;
        const d = (s.x - kart.x) ** 2 + (s.y - kart.y) ** 2;
        if (d < bestD) { bestD = d; best = s; }
      }
      if (best) {
        const d = Math.sqrt(bestD) || 1;
        kart.vx += ((best.x - kart.x) / d) * 300 * dt;
        kart.vy += ((best.y - kart.y) / d) * 300 * dt;
        if (Math.random() < 0.5) puff(G, kart.x, kart.y, { n: 1, color: '#c86bff', speed: 30, life: 0.35, size: 4, glow: true });
      }
    }
  }
  // Hazards on the road.
  for (let i = G.hazards.length - 1; i >= 0; i--) {
    const h = G.hazards[i];
    if (G.time - h.born > 26) { G.hazards.splice(i, 1); continue; }
    for (const kart of G.karts) {
      if (G.time - h.born < 0.7 && kart.id === h.owner) continue; // grace for the dropper
      const dx = kart.x - h.x, dy = kart.y - h.y;
      if (dx * dx + dy * dy < (h.r + 15) ** 2) {
        const attacker = G.karts.find((k) => k.id === h.owner);
        if (hurtKart(G, kart, attacker, h.kind)) { G.hazards.splice(i, 1); break; }
        if (kart.shieldT <= 0 && kart.ghostT <= 0 && kart.hopT <= 0.25) { /* shield ate it in hurtKart */ G.hazards.splice(i, 1); break; }
      }
    }
  }
  // Projectiles: lobbed coconuts and homing rockets.
  for (let i = G.shots.length - 1; i >= 0; i--) {
    const s = G.shots[i];
    s.fuse -= dt;
    if (s.kind === 'rocket') {
      const target = G.karts.find((k) => k.id === s.target);
      if (target && !target.finished) {
        const want = Math.atan2(target.y - s.y, target.x - s.x);
        let diff = want - s.ang;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        s.ang += clamp(diff, -2.6 * dt, 2.6 * dt);
      }
      const spd = 560;
      s.vx = Math.cos(s.ang) * spd; s.vy = Math.sin(s.ang) * spd;
      puff(G, s.x, s.y, { n: 1, color: '#ffb02e', speed: 24, life: 0.35, size: 5, glow: true });
    } else {
      s.vx *= (1 - 0.55 * dt); s.vy *= (1 - 0.55 * dt);
    }
    s.x += s.vx * dt; s.y += s.vy * dt;
    let boom = s.fuse <= 0;
    if (!boom) {
      for (const kart of G.karts) {
        if (kart.id === s.owner && G.time - s.born < 0.45) continue;
        const dx = kart.x - s.x, dy = kart.y - s.y;
        if (dx * dx + dy * dy < 30 * 30) { boom = true; break; }
      }
    }
    if (boom) {
      const attacker = G.karts.find((k) => k.id === s.owner);
      const radius = s.kind === 'coconut' ? 86 : 64;
      puff(G, s.x, s.y, { n: 30, color: '#ff9a3e', speed: 260, life: 0.6, size: 7, glow: true });
      puff(G, s.x, s.y, { n: 16, color: '#5a4632', speed: 150, life: 0.8, size: 6 });
      if (Math.hypot(G.player.x - s.x, G.player.y - s.y) < 520) { sfx.explode(); G.shake = Math.max(G.shake, 5); }
      for (const kart of G.karts) {
        if (kart.id === s.owner && s.kind === 'rocket') continue;
        const dx = kart.x - s.x, dy = kart.y - s.y;
        if (dx * dx + dy * dy < radius * radius) hurtKart(G, kart, attacker, s.kind);
      }
      G.shots.splice(i, 1);
    }
  }
}
