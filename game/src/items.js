// Items: glowing item boxes strung across the tarmac, golden mangoes on the
// racing line, and the five things a box can hand you —
//   Mango Turbo      a burst of boost flame
//   Coconut Shield   a bubble that eats one hit
//   Mango Peel       a slippery peel dropped behind you
//   Coconut Cannon   a coconut fired straight ahead
//   Golden Starfruit brief invincibility at boost speed
// Boxes respawn, peels and coconuts live in the world until they connect or
// expire, and the roll is weighted by race position so the back of the field
// gets the comeback tools.

import {
  ITEM_BOX_RESPAWN_SECONDS,
  PEEL_LIFETIME_SECONDS,
  COCONUT_SPEED,
  COCONUT_LIFETIME_SECONDS,
  SHIELD_SECONDS,
  STAR_SECONDS,
  TURBO_SECONDS,
  clamp,
} from './config.js';

export const ITEM_TURBO = 'turbo';
export const ITEM_SHIELD = 'shield';
export const ITEM_PEEL = 'peel';
export const ITEM_COCONUT = 'coconut';
export const ITEM_STAR = 'star';

export const ITEMS = {
  [ITEM_TURBO]: {
    name: 'Mango Turbo',
    short: 'TURBO',
    color: '#ff9a3d',
    description: 'A burst of mango-flavoured boost.',
  },
  [ITEM_SHIELD]: {
    name: 'Coconut Shield',
    short: 'SHIELD',
    color: '#7fd0ff',
    description: 'A bubble that absorbs one hit.',
  },
  [ITEM_PEEL]: {
    name: 'Mango Peel',
    short: 'PEEL',
    color: '#ffd23f',
    description: 'Drop it behind you. Someone will slip.',
  },
  [ITEM_COCONUT]: {
    name: 'Coconut Cannon',
    short: 'COCONUT',
    color: '#b07a45',
    description: 'Fire a coconut straight ahead.',
  },
  [ITEM_STAR]: {
    name: 'Golden Starfruit',
    short: 'STARFRUIT',
    color: '#ffe45e',
    description: 'Invincible, faster, and rude to touch.',
  },
};

/**
 * Roll an item for a kart in `position` (1 = leading) of `fieldSize`.
 * Leaders mostly get defence; the tail of the field gets starfruit chances.
 */
export function rollItem(position, fieldSize, random) {
  const behind = fieldSize <= 1 ? 0 : (position - 1) / (fieldSize - 1); // 0 front, 1 back
  const weights = [
    [ITEM_TURBO, 26 + behind * 10],
    [ITEM_SHIELD, 30 - behind * 14],
    [ITEM_PEEL, 26 - behind * 12],
    [ITEM_COCONUT, 14 + behind * 12],
    [ITEM_STAR, behind * behind * 16],
  ];
  let total = 0;
  for (const [, weight] of weights) total += weight;
  let pick = random() * total;
  for (const [item, weight] of weights) {
    pick -= weight;
    if (pick <= 0) return item;
  }
  return ITEM_TURBO;
}

/** Fresh item-field state for a race: boxes, mangoes, peels, coconuts. */
export function createItemField(track) {
  return {
    boxes: track.itemBoxSpots.map((spot, index) => ({
      x: spot.x,
      y: spot.y,
      index,
      active: true,
      respawnIn: 0,
      phase: index * 0.7,
    })),
    mangoes: track.mangoSpots.map((spot, index) => ({
      x: spot.x,
      y: spot.y,
      index,
      active: true,
      respawnIn: 0,
      phase: index * 0.45,
    })),
    peels: [],
    coconuts: [],
  };
}

export function resetItemField(field) {
  for (const box of field.boxes) {
    box.active = true;
    box.respawnIn = 0;
  }
  for (const mango of field.mangoes) {
    mango.active = true;
    mango.respawnIn = 0;
  }
  field.peels.length = 0;
  field.coconuts.length = 0;
}

/**
 * Apply a kart's held item. Pushes events ({type, kart, ...}) for the race
 * layer to turn into sound and particles. Returns true if an item was used.
 */
export function useItem(kart, field, events) {
  const item = kart.item;
  if (!item || kart.spinTime > 0 || kart.finished) return false;
  kart.item = null;
  switch (item) {
    case ITEM_TURBO:
      kart.boostTime = Math.max(kart.boostTime, TURBO_SECONDS);
      events.push({ type: 'turbo', kart });
      break;
    case ITEM_SHIELD:
      kart.shieldTime = SHIELD_SECONDS;
      events.push({ type: 'shieldUp', kart });
      break;
    case ITEM_STAR:
      kart.starTime = STAR_SECONDS;
      kart.boostTime = Math.max(kart.boostTime, 1.2);
      events.push({ type: 'starPower', kart });
      break;
    case ITEM_PEEL: {
      const back = 40;
      field.peels.push({
        x: kart.x - Math.cos(kart.heading) * back,
        y: kart.y - Math.sin(kart.heading) * back,
        age: 0,
        owner: kart,
        armIn: 0.8, // the dropper gets a grace moment to drive away
      });
      events.push({ type: 'peelDrop', kart });
      break;
    }
    case ITEM_COCONUT: {
      const ahead = 44;
      field.coconuts.push({
        x: kart.x + Math.cos(kart.heading) * ahead,
        y: kart.y + Math.sin(kart.heading) * ahead,
        vx: Math.cos(kart.heading) * (COCONUT_SPEED + Math.max(0, kart.forwardSpeed) * 0.35),
        vy: Math.sin(kart.heading) * (COCONUT_SPEED + Math.max(0, kart.forwardSpeed) * 0.35),
        age: 0,
        owner: kart,
        spin: 0,
      });
      events.push({ type: 'coconutFire', kart });
      break;
    }
    default:
      break;
  }
  return true;
}

/**
 * Spin a kart out unless a shield or starfruit saves it.
 * Returns 'spun' | 'shielded' | 'immune'.
 */
export function hitKart(kart, source, events) {
  if (kart.starTime > 0 || kart.spinTime > 0 || kart.finished) return 'immune';
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    events.push({ type: 'shieldPop', kart, source });
    return 'shielded';
  }
  kart.spinTime = 1.15;
  kart.spinDirection = kart.x + kart.y > source.x + source.y ? 1 : -1;
  kart.boostTime = 0;
  kart.drift.active = false;
  kart.drift.charge = 0;
  events.push({ type: 'spinOut', kart, source });
  return 'spun';
}

/**
 * Advance boxes, mangoes, peels and coconuts by dt and resolve every pickup
 * and hit against the karts. Events are appended for sound/particles/HUD.
 */
export function updateItemField(field, karts, dt, random, events) {
  for (const box of field.boxes) {
    if (!box.active) {
      box.respawnIn -= dt;
      if (box.respawnIn <= 0) box.active = true;
    }
  }
  for (const mango of field.mangoes) {
    if (!mango.active) {
      mango.respawnIn -= dt;
      if (mango.respawnIn <= 0) mango.active = true;
    }
  }

  for (const kart of karts) {
    if (kart.finished) continue;
    // Item boxes: only when the kart's slot is empty and not mid-roulette.
    if (!kart.item && kart.itemRollTime <= 0) {
      for (const box of field.boxes) {
        if (!box.active) continue;
        const dx = kart.x - box.x;
        const dy = kart.y - box.y;
        if (dx * dx + dy * dy < 34 * 34) {
          box.active = false;
          box.respawnIn = ITEM_BOX_RESPAWN_SECONDS;
          kart.itemRollTime = 0.85; // roulette spin before the item lands
          kart.pendingItem = rollItem(kart.position, karts.length, random);
          events.push({ type: 'boxPickup', kart, x: box.x, y: box.y });
          break;
        }
      }
    }
    // Golden mangoes: a nibble of speed and a tally for the results screen.
    for (const mango of field.mangoes) {
      if (!mango.active) continue;
      const dx = kart.x - mango.x;
      const dy = kart.y - mango.y;
      if (dx * dx + dy * dy < 30 * 30) {
        mango.active = false;
        mango.respawnIn = 14;
        kart.mangoCount += 1;
        kart.boostTime = Math.max(kart.boostTime, 0.45);
        events.push({ type: 'mangoPickup', kart, x: mango.x, y: mango.y });
      }
    }
    // Item roulette finishing.
    if (kart.itemRollTime > 0) {
      kart.itemRollTime -= dt;
      if (kart.itemRollTime <= 0 && kart.pendingItem) {
        kart.item = kart.pendingItem;
        kart.pendingItem = null;
        kart.itemHeldTime = 0;
        events.push({ type: 'itemReady', kart, item: kart.item });
      }
    } else if (kart.item) {
      kart.itemHeldTime += dt;
    }
  }

  // Peels wait on the tarmac.
  for (let i = field.peels.length - 1; i >= 0; i -= 1) {
    const peel = field.peels[i];
    peel.age += dt;
    peel.armIn = Math.max(0, peel.armIn - dt);
    if (peel.age > PEEL_LIFETIME_SECONDS) {
      field.peels.splice(i, 1);
      continue;
    }
    for (const kart of karts) {
      if (kart.finished || kart.spinTime > 0) continue;
      if (kart === peel.owner && peel.armIn > 0) continue;
      const dx = kart.x - peel.x;
      const dy = kart.y - peel.y;
      if (dx * dx + dy * dy < 30 * 30) {
        const result = hitKart(kart, peel, events);
        if (result !== 'immune') {
          events.push({ type: 'peelHit', kart, x: peel.x, y: peel.y, result });
          field.peels.splice(i, 1);
        }
        break;
      }
    }
  }

  // Coconuts fly straight and crack on the first kart they meet.
  for (let i = field.coconuts.length - 1; i >= 0; i -= 1) {
    const coconut = field.coconuts[i];
    coconut.age += dt;
    coconut.spin += dt * 11;
    coconut.x += coconut.vx * dt;
    coconut.y += coconut.vy * dt;
    if (coconut.age > COCONUT_LIFETIME_SECONDS) {
      field.coconuts.splice(i, 1);
      continue;
    }
    for (const kart of karts) {
      if (kart === coconut.owner || kart.finished) continue;
      const dx = kart.x - coconut.x;
      const dy = kart.y - coconut.y;
      if (dx * dx + dy * dy < 36 * 36) {
        const result = hitKart(kart, coconut, events);
        events.push({ type: 'coconutHit', kart, x: coconut.x, y: coconut.y, result });
        field.coconuts.splice(i, 1);
        break;
      }
    }
  }
}

/** How much an AI kart wants to fire its held item right now (0..1). */
export function aiItemUrgency(kart, karts) {
  if (!kart.item) return 0;
  const held = kart.itemHeldTime;
  switch (kart.item) {
    case ITEM_SHIELD:
    case ITEM_STAR:
      return held > 0.4 ? 1 : 0;
    case ITEM_TURBO:
      // Save it briefly for a straight, then just go.
      return held > 2.6 || Math.abs(kart.steerVisual) < 0.25 ? 1 : 0.15;
    case ITEM_PEEL: {
      // Drop it when someone is close behind, or after a while regardless.
      for (const other of karts) {
        if (other === kart) continue;
        const gap = kart.progress - other.progress;
        if (gap > 0 && gap < 9) return 1;
      }
      return held > 7 ? 0.8 : 0;
    }
    case ITEM_COCONUT: {
      for (const other of karts) {
        if (other === kart) continue;
        const gap = other.progress - kart.progress;
        if (gap > 2 && gap < 22) {
          const dx = other.x - kart.x;
          const dy = other.y - kart.y;
          const ahead = dx * Math.cos(kart.heading) + dy * Math.sin(kart.heading);
          const side = Math.abs(-dx * Math.sin(kart.heading) + dy * Math.cos(kart.heading));
          if (ahead > 40 && side < 46) return 1;
        }
      }
      return held > 9 ? 0.5 : 0;
    }
    default:
      return clamp(held / 6, 0, 1);
  }
}
