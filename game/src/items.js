// items.js — twelve pickups, the roulette that deals them, and everything
// they leave lying on the road. Draw odds lean on race position: the
// leader mostly pulls defence, the tail of the field pulls comebacks.
// Every item works in rival hands too — including the Groove Magnet,
// which drags its holder onto the nearest glowing line.

import { clampTo, foldAngle } from './tracks.js';
import { emitSparks } from './racers.js';
import { sounds } from './audio.js';

// front/back are draw weights at the head and tail of the field.
export const CATALOG = [
  { id: 'turbo',     title: 'Turbo Can',     tint: '#ff9a3e', blurb: 'Instant boost burn',       front: 3, back: 3 },
  { id: 'coconut',   title: 'Coconut Bomb',  tint: '#8a5a33', blurb: 'Lobbed blast, spins karts', front: 1, back: 3 },
  { id: 'banana',    title: 'Banana Peel',   tint: '#ffd23e', blurb: 'Drop a slippery trap',      front: 4, back: 1 },
  { id: 'shield',    title: 'Star Shield',   tint: '#ffe066', blurb: 'Blocks one hit, 8s',        front: 4, back: 2 },
  { id: 'magnet',    title: 'Groove Magnet', tint: '#c86bff', blurb: 'Pulls you onto grooves',    front: 2, back: 4 },
  { id: 'lightning', title: 'Lightning',     tint: '#3ec6ff', blurb: 'Shrinks everyone ahead',    front: 0, back: 3 },
  { id: 'ink',       title: 'Ink Squid',     tint: '#565d94', blurb: 'Blots rivals’ view',        front: 1, back: 3 },
  { id: 'rocket',    title: 'Homing Rocket', tint: '#e63b2e', blurb: 'Hunts the kart ahead',      front: 0, back: 4 },
  { id: 'ghost',     title: 'Ghost Veil',    tint: '#dfe9ff', blurb: 'Phase through karts+traps', front: 2, back: 3 },
  { id: 'spring',    title: 'Spring Hop',    tint: '#37b24d', blurb: 'Leap + landing boost',      front: 3, back: 2 },
  { id: 'oil',       title: 'Oil Slick',     tint: '#3a3f66', blurb: 'Wide spin-out puddle',      front: 4, back: 1 },
  { id: 'crown',     title: 'Crown Steal',   tint: '#ffb02e', blurb: 'Steal the leader’s item',   front: 0, back: 3 },
];

export const catalogEntry = (id) => CATALOG.find((entry) => entry.id === id);

function rollItem(kart) {
  const tailness = clampTo((kart.place - 1) / 7, 0, 1); // 0 leading, 1 last
  let totalWeight = 0;
  const weights = CATALOG.map((entry) => {
    const w = entry.front + (entry.back - entry.front) * tailness;
    totalWeight += w;
    return w;
  });
  let roll = Math.random() * totalWeight;
  for (let i = 0; i < CATALOG.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return CATALOG[i].id;
  }
  return 'turbo';
}

/**
 * Land a hit on a kart. Returns true when it actually spun them.
 * Ghosts and airborne karts shrug hits off; a shield eats exactly one.
 */
export function strikeKart(G, victim, attacker, kind) {
  if (victim.ghostFor > 0 || victim.hopFor > 0.25 || victim.spinFor > 0) return false;
  if (victim.shieldFor > 0) {
    victim.shieldFor = 0;
    emitSparks(G, victim.x, victim.y, { count: 16, tint: '#ffe066', velocity: 150, life: 0.5, radius: 5, glowing: true });
    if (victim.human) {
      G.banner = { text: 'SHIELD BLOCKED IT!', until: G.clock + 1.3, tint: '#ffe066' };
    }
    return false;
  }
  victim.spinFor = 1.15;
  victim.drifting = false;
  victim.driftCharge = 0;
  victim.driftTier = 0;
  victim.chain = 0;
  victim.chainSeen.clear();
  victim.vx *= 0.25;
  victim.vy *= 0.25;
  emitSparks(G, victim.x, victim.y, { count: 18, tint: '#ffffff', velocity: 170, life: 0.6, radius: 5 });
  if (victim.human) {
    sounds.spunOut();
    G.shake = Math.max(G.shake, 7);
    const shout = kind === 'banana' ? 'BANANA!' : kind === 'oil' ? 'OIL SLICK!' : 'SPUN OUT!';
    G.banner = { text: shout, until: G.clock + 1.2, tint: '#ff5d47' };
  }
  if (attacker && attacker.human) {
    G.banner = { text: `GOT ${victim.name}!`, until: G.clock + 1.2, tint: '#ffd23e' };
  }
  return true;
}

export function fireItem(G, kart) {
  if (!kart.item || kart.rouletteFor > 0 || kart.spinFor > 0) return;
  const id = kart.item;
  kart.item = null;
  const noseX = Math.cos(kart.heading);
  const noseY = Math.sin(kart.heading);
  const mine = kart.human;

  switch (id) {
    case 'turbo': {
      kart.boostFor = 1.25;
      kart.boostStrength = 1.15;
      emitSparks(G, kart.x, kart.y, { count: 16, tint: '#ff9a3e', velocity: 140, life: 0.5, radius: 6, glowing: true });
      if (mine) sounds.boostFired(2);
      break;
    }
    case 'banana': {
      G.hazards.push({ kind: 'banana', x: kart.x - noseX * 34, y: kart.y - noseY * 34, owner: kart.id, bornAt: G.clock, radius: 17 });
      if (mine) sounds.click();
      break;
    }
    case 'oil': {
      G.hazards.push({ kind: 'oil', x: kart.x - noseX * 40, y: kart.y - noseY * 40, owner: kart.id, bornAt: G.clock, radius: 34 });
      if (mine) sounds.splat();
      break;
    }
    case 'coconut': {
      G.projectiles.push({
        kind: 'coconut',
        x: kart.x + noseX * 26, y: kart.y + noseY * 26,
        vx: kart.vx + noseX * 330, vy: kart.vy + noseY * 330,
        owner: kart.id, bornAt: G.clock, fuseFor: 1.05,
      });
      if (mine) sounds.springBoing();
      break;
    }
    case 'rocket': {
      const quarry = G.karts
        .filter((k) => k !== kart && !k.finished && k.raceDist > kart.raceDist)
        .sort((a, b) => a.raceDist - b.raceDist)[0];
      G.projectiles.push({
        kind: 'rocket',
        x: kart.x + noseX * 30, y: kart.y + noseY * 30,
        vx: noseX * 300, vy: noseY * 300,
        heading: kart.heading, owner: kart.id, bornAt: G.clock,
        targetId: quarry ? quarry.id : null, fuseFor: 5,
      });
      if (mine) sounds.boostFired(3);
      break;
    }
    case 'shield': {
      kart.shieldFor = 8;
      if (mine) sounds.shieldUp();
      break;
    }
    case 'ghost': {
      kart.ghostFor = 3.2;
      kart.boostFor = Math.max(kart.boostFor, 0.7);
      kart.boostStrength = Math.max(kart.boostStrength, 0.8);
      if (mine) sounds.shieldUp();
      break;
    }
    case 'spring': {
      kart.hopFor = 0.62;
      kart.boostFor = Math.max(kart.boostFor, 0.8);
      kart.boostStrength = Math.max(kart.boostStrength, 0.85);
      emitSparks(G, kart.x, kart.y, { count: 10, tint: '#37b24d', velocity: 100, life: 0.4, radius: 5 });
      if (mine) sounds.springBoing();
      break;
    }
    case 'magnet': {
      kart.magnetFor = 5;
      if (mine) {
        sounds.itemLocked();
        G.banner = { text: 'GROOVE MAGNET!', until: G.clock + 1.3, tint: '#c86bff' };
      }
      break;
    }
    case 'lightning': {
      let struck = 0;
      for (const other of G.karts) {
        if (other === kart || other.finished || other.raceDist <= kart.raceDist) continue;
        if (other.shieldFor > 0) { other.shieldFor = 0; continue; }
        other.shrinkFor = 3.4;
        struck += 1;
        emitSparks(G, other.x, other.y, { count: 12, tint: '#3ec6ff', velocity: 160, life: 0.45, radius: 4, glowing: true });
      }
      G.flash = 0.22;
      if (mine) {
        sounds.lightningZap();
        G.banner = { text: `LIGHTNING x${struck}!`, until: G.clock + 1.4, tint: '#3ec6ff' };
      } else if (G.player.shrinkFor > 0) {
        sounds.lightningZap();
        G.banner = { text: 'LIGHTNING! SHRUNK!', until: G.clock + 1.4, tint: '#3ec6ff' };
      }
      break;
    }
    case 'ink': {
      for (const other of G.karts) {
        if (other === kart || other.finished) continue;
        other.inkFor = 3.6;
        emitSparks(G, other.x, other.y, { count: 10, tint: '#23233a', velocity: 110, life: 0.6, radius: 7 });
      }
      if (mine) {
        sounds.splat();
        G.banner = { text: 'INK SQUID!', until: G.clock + 1.3, tint: '#aab4ff' };
      } else if (G.player.inkFor > 0) {
        sounds.splat();
      }
      break;
    }
    case 'crown': {
      const leader = [...G.karts].filter((k) => k !== kart).sort((a, b) => b.raceDist - a.raceDist)[0];
      const loot = leader && leader.item ? leader.item : null;
      if (loot) {
        kart.item = loot;
        leader.item = null;
      } else {
        kart.boostFor = 1.0;
        kart.boostStrength = 1.0;
      }
      emitSparks(G, kart.x, kart.y, { count: 18, tint: '#ffb02e', velocity: 150, life: 0.6, radius: 5, glowing: true });
      if (mine) {
        sounds.grooveStolen();
        G.banner = { text: loot ? 'CROWN STOLEN!' : 'CROWN BOOST!', until: G.clock + 1.4, tint: '#ffb02e' };
      }
      break;
    }
    default:
      break;
  }
  G.lastItemUse = { id, by: kart.name, at: G.clock };
}

export function updateItems(G, dt) {
  // Item boxes: touching one starts the roulette; boxes return after 6s.
  for (const box of G.boxes) {
    if (box.respawnIn > 0) { box.respawnIn -= dt; continue; }
    for (const kart of G.karts) {
      if (kart.item || kart.rouletteFor > 0 || kart.finished || kart.ghostFor > 0) continue;
      const dx = kart.x - box.x;
      const dy = kart.y - box.y;
      if (dx * dx + dy * dy < 36 * 36) {
        box.respawnIn = 6;
        kart.rouletteFor = 0.95;
        emitSparks(G, box.x, box.y, { count: 12, tint: '#aef4ff', velocity: 120, life: 0.45, radius: 4.5, glowing: true });
        if (kart.human) sounds.boxPickup();
        break;
      }
    }
  }

  for (const kart of G.karts) {
    if (kart.rouletteFor > 0) {
      kart.rouletteFor -= dt;
      kart.rouletteFace = CATALOG[Math.floor(G.clock * 14 + kart.id * 3) % CATALOG.length].id;
      if (kart.human && Math.floor(G.clock * 14) !== kart.rouletteTickMark) {
        kart.rouletteTickMark = Math.floor(G.clock * 14);
        sounds.rouletteTick();
      }
      if (kart.rouletteFor <= 0) {
        kart.item = rollItem(kart);
        if (kart.human) sounds.itemLocked();
      }
    }

    // Groove Magnet: a steady tug toward the nearest live groove, which
    // then feeds the usual chain boost once the wheels find it.
    if (kart.magnetFor > 0) {
      let nearest = null;
      let nearestDistSq = 260 * 260;
      for (let i = G.grooves.length - 1, scanned = 0; i >= 0 && scanned < 400; i--, scanned++) {
        const seg = G.grooves[i];
        if (G.clock - seg.bornAt > seg.ttl) continue;
        const d2 = (seg.x - kart.x) ** 2 + (seg.y - kart.y) ** 2;
        if (d2 < nearestDistSq) { nearestDistSq = d2; nearest = seg; }
      }
      if (nearest) {
        const dist = Math.sqrt(nearestDistSq) || 1;
        kart.vx += ((nearest.x - kart.x) / dist) * 300 * dt;
        kart.vy += ((nearest.y - kart.y) / dist) * 300 * dt;
        if (Math.random() < 0.5) {
          emitSparks(G, kart.x, kart.y, { count: 1, tint: '#c86bff', velocity: 30, life: 0.35, radius: 4, glowing: true });
        }
      }
    }
  }

  // Traps sitting on the tarmac.
  for (let i = G.hazards.length - 1; i >= 0; i--) {
    const trap = G.hazards[i];
    if (G.clock - trap.bornAt > 26) { G.hazards.splice(i, 1); continue; }
    for (const kart of G.karts) {
      if (G.clock - trap.bornAt < 0.7 && kart.id === trap.owner) continue; // dropper's grace
      const dx = kart.x - trap.x;
      const dy = kart.y - trap.y;
      if (dx * dx + dy * dy < (trap.radius + 15) ** 2) {
        const attacker = G.karts.find((k) => k.id === trap.owner);
        const spun = strikeKart(G, kart, attacker, trap.kind);
        const consumed = spun || (kart.shieldFor <= 0 && kart.ghostFor <= 0 && kart.hopFor <= 0.25);
        if (consumed) { G.hazards.splice(i, 1); break; }
      }
    }
  }

  // Projectiles: lobbed coconuts and homing rockets.
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const shot = G.projectiles[i];
    shot.fuseFor -= dt;
    if (shot.kind === 'rocket') {
      const target = G.karts.find((k) => k.id === shot.targetId);
      if (target && !target.finished) {
        const wanted = Math.atan2(target.y - shot.y, target.x - shot.x);
        shot.heading += clampTo(foldAngle(wanted - shot.heading), -2.6 * dt, 2.6 * dt);
      }
      const rocketPace = 560;
      shot.vx = Math.cos(shot.heading) * rocketPace;
      shot.vy = Math.sin(shot.heading) * rocketPace;
      emitSparks(G, shot.x, shot.y, { count: 1, tint: '#ffb02e', velocity: 24, life: 0.35, radius: 5, glowing: true });
    } else {
      shot.vx *= 1 - 0.55 * dt;
      shot.vy *= 1 - 0.55 * dt;
    }
    shot.x += shot.vx * dt;
    shot.y += shot.vy * dt;

    let detonated = shot.fuseFor <= 0;
    if (!detonated) {
      for (const kart of G.karts) {
        if (kart.id === shot.owner && G.clock - shot.bornAt < 0.45) continue;
        const dx = kart.x - shot.x;
        const dy = kart.y - shot.y;
        if (dx * dx + dy * dy < 30 * 30) { detonated = true; break; }
      }
    }
    if (detonated) {
      const attacker = G.karts.find((k) => k.id === shot.owner);
      const blastRadius = shot.kind === 'coconut' ? 86 : 64;
      emitSparks(G, shot.x, shot.y, { count: 30, tint: '#ff9a3e', velocity: 260, life: 0.6, radius: 7, glowing: true });
      emitSparks(G, shot.x, shot.y, { count: 16, tint: '#5a4632', velocity: 150, life: 0.8, radius: 6 });
      if (Math.hypot(G.player.x - shot.x, G.player.y - shot.y) < 520) {
        sounds.explosion();
        G.shake = Math.max(G.shake, 5);
      }
      for (const kart of G.karts) {
        if (kart.id === shot.owner && shot.kind === 'rocket') continue;
        const dx = kart.x - shot.x;
        const dy = kart.y - shot.y;
        if (dx * dx + dy * dy < blastRadius * blastRadius) {
          strikeKart(G, kart, attacker, shot.kind);
        }
      }
      G.projectiles.splice(i, 1);
    }
  }
}
