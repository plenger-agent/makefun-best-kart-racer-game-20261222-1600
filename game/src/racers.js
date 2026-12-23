// racers.js — the eight-driver field, kart handling, rival brains, and
// the signature groove system.
//
// THE HOOK, mechanically: while a kart drifts it drops a glowing groove
// segment onto the road every few metres. A segment stays live for
// roughly six seconds. Any kart whose wheels cross a live segment —
// the painter's own line or a rival's — keeps a boost fed and grows a
// GROOVE xN chain; crossing a rival's segment is a STEAL and pays the
// same chain with a banner on top. Rival brains deliberately steer
// onto your freshest line to rob it, so the fastest way round is also
// an invitation. Drift wide to bait, drift tight to feed yourself, or
// tail a rival and surf their paint past them.

import { clampTo, mix, foldAngle, closestSample, pointOnTrack } from './tracks.js';
import { sounds } from './audio.js';

// Roster: display name, livery + trim colours, and speed / grip / boost
// ratings around 1.0, plus a `craft` figure for rival corner judgement.
export const LINEUP = [
  { name: 'YOU',         livery: '#ffcf3e', trim: '#e63b2e', speed: 1.00, grip: 1.00, boost: 1.00, craft: 1.00 },
  { name: 'MIRA VOLT',   livery: '#ff2e88', trim: '#22e6ff', speed: 1.04, grip: 0.94, boost: 1.08, craft: 0.97 },
  { name: 'CAPT. COCO',  livery: '#2ec4b6', trim: '#fff3d6', speed: 0.97, grip: 1.08, boost: 0.96, craft: 0.93 },
  { name: 'BARON VEX',   livery: '#5b2ee5', trim: '#ffd23e', speed: 1.06, grip: 0.90, boost: 1.04, craft: 0.95 },
  { name: 'PIPPA JET',   livery: '#ff7a45', trim: '#2b2d5c', speed: 1.01, grip: 1.02, boost: 1.10, craft: 0.92 },
  { name: 'OLD SALT',    livery: '#4a90d9', trim: '#ffffff', speed: 0.95, grip: 1.10, boost: 0.92, craft: 0.90 },
  { name: 'NOVA-9',      livery: '#c0c8e8', trim: '#ff2e88', speed: 1.03, grip: 0.97, boost: 1.02, craft: 0.94 },
  { name: 'DUCHESS RUE', livery: '#37b24d', trim: '#ffe066', speed: 0.99, grip: 1.04, boost: 1.06, craft: 0.91 },
];

export const GROOVE_TTL = 6.0;               // seconds a groove stays rideable
export const DRIFT_TIER_AT = [0.45, 1.0, 1.7]; // charge seconds: blue, orange, violet

/** Place a kart on the staggered two-column grid behind the start line. */
export function spawnKart(lineupIndex, gridSlot, track) {
  const entry = LINEUP[lineupIndex];
  const row = Math.floor(gridSlot / 2);
  const column = gridSlot % 2;
  const backOff = 46 + row * 62;
  const lane = (column === 0 ? -0.24 : 0.24) * track.definition.roadWidth;
  const seg = track.sampleCount - Math.round(backOff / track.spacing);
  const spot = pointOnTrack(track, seg, lane);
  const wrappedSeg = ((seg % track.sampleCount) + track.sampleCount) % track.sampleCount;
  return {
    id: lineupIndex,
    name: entry.name,
    livery: entry.livery,
    trim: entry.trim,
    stats: entry,
    human: lineupIndex === 0,
    x: spot.x, y: spot.y, heading: spot.heading, vx: 0, vy: 0,
    seg: wrappedSeg, prevSeg: wrappedSeg, sideways: lane, offRoad: false, pace: 0,
    lap: 1, raceDist: -backOff / track.spacing,
    finished: false, finishClock: 0, place: gridSlot + 1,
    item: null, rouletteFor: 0, rouletteFace: null,
    drifting: false, driftSide: 0, driftCharge: 0, driftTier: 0, grooveMeter: 0,
    boostFor: 0, boostStrength: 0, spinFor: 0, shrinkFor: 0, shieldFor: 0,
    ghostFor: 0, inkFor: 0, hopFor: 0, magnetFor: 0, slipCharge: 0, slipFor: 0,
    chain: 0, chainIdle: 0, chainSeen: new Set(), grooveBoostFor: 0,
    stealCount: 0, paintedCount: 0,
    lapStartedAt: 0, bestLap: 0, lastLap: 0, wheelAngle: 0, steerShown: 0,
    brain: { lane, laneGoal: lane, moodFor: Math.random() * 9, itemWait: 2 + Math.random() * 3, driftRest: 0 },
    controls: { gas: 0, brake: 0, steer: 0, drift: false, fire: false },
    lastGrooveX: null, lastGrooveY: null,
  };
}

// ---- spark particles (simulated here, drawn by render.js) ------------------
export function emitSparks(G, x, y, opts = {}) {
  const {
    count = 6, tint = '#ffffff', velocity = 90, life = 0.6, radius = 5,
    direction = null, spread = Math.PI * 2, gravity = 0, glowing = false,
  } = opts;
  for (let i = 0; i < count; i++) {
    const angle = direction == null
      ? Math.random() * Math.PI * 2
      : direction + (Math.random() - 0.5) * spread;
    const speed = velocity * (0.35 + Math.random() * 0.85);
    G.sparks.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: life * (0.6 + Math.random() * 0.7),
      maxLife: life,
      radius: radius * (0.6 + Math.random() * 0.9),
      tint, gravity, glowing,
    });
  }
  if (G.sparks.length > 900) G.sparks.splice(0, G.sparks.length - 900);
}

export function updateSparks(G, dt) {
  for (let i = G.sparks.length - 1; i >= 0; i--) {
    const p = G.sparks[i];
    p.life -= dt;
    if (p.life <= 0) { G.sparks.splice(i, 1); continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    const drag = 1 - 1.6 * dt;
    p.vx *= drag;
    p.vy *= drag;
  }
}

// ---- grooves: painting, riding, stealing -----------------------------------
/** Drop one ribbon segment behind a drifting kart. */
export function dropGroove(G, kart) {
  const tailX = kart.x - Math.cos(kart.heading) * 16;
  const tailY = kart.y - Math.sin(kart.heading) * 16;
  const freshStroke = kart.lastGrooveX == null
    || Math.hypot(tailX - kart.lastGrooveX, tailY - kart.lastGrooveY) > 90;
  G.grooves.push({
    seq: ++G.grooveCounter,
    x: tailX, y: tailY,
    fromX: freshStroke ? tailX : kart.lastGrooveX,
    fromY: freshStroke ? tailY : kart.lastGrooveY,
    owner: kart.id,
    tint: kart.livery,
    bornAt: G.clock,
    ttl: GROOVE_TTL,
  });
  kart.lastGrooveX = tailX;
  kart.lastGrooveY = tailY;
  kart.paintedCount += 1;
  if (G.grooves.length > 1100) G.grooves.splice(0, G.grooves.length - 1100);
}

function rideGrooves(G, kart, dt) {
  kart.chainIdle += dt;
  if (kart.chainIdle > 1.1 && kart.chain > 0) {
    kart.chain = 0;
    kart.chainSeen.clear();
  }
  if (kart.pace < 120 || kart.spinFor > 0) return;

  // Freshest paint is likeliest under the wheels, so scan newest-first
  // with a hard cap on how many segments one step may inspect.
  let touching = false;
  for (let i = G.grooves.length - 1, scanned = 0; i >= 0 && scanned < 420; i--, scanned++) {
    const seg = G.grooves[i];
    if (G.clock - seg.bornAt > seg.ttl) continue;
    const dx = kart.x - seg.x;
    const dy = kart.y - seg.y;
    if (dx * dx + dy * dy > 36 * 36) continue;
    touching = true;
    if (!kart.chainSeen.has(seg.seq)) {
      kart.chainSeen.add(seg.seq);
      kart.chain += 1;
      kart.chainIdle = 0;
      const stolen = seg.owner !== kart.id;
      if (stolen) kart.stealCount += 1;
      if (kart.human) {
        if (stolen) sounds.grooveStolen();
        else sounds.grooveNote(kart.chain);
      }
      if (kart.chain % 8 === 0) {
        G.banner = {
          text: stolen ? `GROOVE STOLEN x${kart.chain}!` : `GROOVE x${kart.chain}`,
          until: G.clock + 1.5,
          tint: kart.livery,
        };
      }
      emitSparks(G, kart.x, kart.y, { count: 3, tint: seg.tint, velocity: 60, life: 0.4, radius: 4, glowing: true });
    }
    break; // a single segment per step keeps the boost topped up
  }
  if (touching) {
    kart.grooveBoostFor = 0.35;
    kart.chainIdle = 0;
  }
}

export function cullGrooves(G) {
  while (G.grooves.length && G.clock - G.grooves[0].bornAt > G.grooves[0].ttl + 0.4) {
    G.grooves.shift();
  }
}

// ---- rival brains ------------------------------------------------------------
function driveRival(G, kart, dt) {
  const track = G.track;
  const controls = kart.controls;
  const craft = kart.stats.craft;
  const brain = kart.brain;

  // Wander between lanes so the pack never runs in single file.
  brain.moodFor -= dt;
  if (brain.moodFor <= 0) {
    brain.moodFor = 1.6 + Math.random() * 2.4;
    brain.laneGoal = (Math.random() * 2 - 1) * track.definition.roadWidth * 0.3;
  }
  brain.lane = mix(brain.lane, brain.laneGoal, Math.min(1, dt * 0.8));

  // Groove theft: a live rival line just ahead becomes the target lane.
  let targetLane = brain.lane;
  if (kart.pace > 170) {
    for (let i = G.grooves.length - 1, scanned = 0; i >= 0 && scanned < 300; i--, scanned++) {
      const seg = G.grooves[i];
      if (seg.owner === kart.id || G.clock - seg.bornAt > seg.ttl) continue;
      const dx = seg.x - kart.x;
      const dy = seg.y - kart.y;
      const ahead = dx * Math.cos(kart.heading) + dy * Math.sin(kart.heading);
      const side = -dx * Math.sin(kart.heading) + dy * Math.cos(kart.heading);
      if (ahead > 40 && ahead < 235 && Math.abs(side) < 92) {
        targetLane = clampTo(kart.sideways + side, -track.definition.roadWidth * 0.42, track.definition.roadWidth * 0.42);
        break;
      }
    }
  }

  const lookAhead = Math.round((120 + kart.pace * 0.55) / track.spacing);
  const aim = pointOnTrack(track, kart.seg + lookAhead, targetLane);
  const headingError = foldAngle(Math.atan2(aim.y - kart.y, aim.x - kart.x) - kart.heading);
  controls.steer = clampTo(headingError * 2.4, -1, 1);

  // Corner judgement from the baked curvature a little way ahead.
  const bendAhead = Math.abs(pointOnTrack(track, kart.seg + Math.round(190 / track.spacing)).bend);
  const cornerPace = clampTo(1.12 - bendAhead * (1.55 - craft * 0.5), 0.42, 1);
  const ceiling = paceCeiling(G, kart);
  controls.gas = kart.pace < ceiling * cornerPace ? 1 : 0;
  controls.brake = kart.pace > ceiling * (cornerPace + 0.22) ? 1 : 0;

  // Commit to a drift on real bends — that is what paints stealable paint.
  brain.driftRest -= dt;
  const bendSoon = pointOnTrack(track, kart.seg + Math.round(150 / track.spacing)).bend;
  controls.drift = Math.abs(bendSoon) > 0.34 && kart.pace > 250
    && brain.driftRest <= 0 && Math.abs(headingError) > 0.12;
  if (!controls.drift && kart.drifting) brain.driftRest = 1.2 + Math.random();

  // Items: hold for a beat, then use whatever is in hand.
  controls.fire = false;
  if (kart.item && kart.rouletteFor <= 0) {
    brain.itemWait -= dt;
    if (brain.itemWait <= 0) {
      controls.fire = true;
      brain.itemWait = 2.5 + Math.random() * 4;
    }
  }

  // Traffic sense: veer away from a kart sitting dead ahead.
  for (const other of G.karts) {
    if (other === kart) continue;
    const dx = other.x - kart.x;
    const dy = other.y - kart.y;
    const ahead = dx * Math.cos(kart.heading) + dy * Math.sin(kart.heading);
    const side = -dx * Math.sin(kart.heading) + dy * Math.cos(kart.heading);
    if (ahead > 0 && ahead < 74 && Math.abs(side) < 30) {
      controls.steer += side > 0 ? -0.55 : 0.55;
    }
  }
  controls.steer = clampTo(controls.steer, -1, 1);
}

/** Current top speed after boosts, groove feed, status effects, banding. */
export function paceCeiling(G, kart) {
  let ceiling = 438 * kart.stats.speed;
  if (kart.boostFor > 0) ceiling += 190 * kart.boostStrength * kart.stats.boost;
  if (kart.grooveBoostFor > 0) ceiling += 78 + Math.min(70, kart.chain * 4);
  if (kart.slipFor > 0) ceiling += 120;
  if (kart.shrinkFor > 0) ceiling *= 0.62;
  if (kart.offRoad && kart.hopFor <= 0) ceiling *= 0.46;
  if (!kart.human && G.player) {
    // Gentle rubber-banding keeps the race honest but winnable.
    const gapPixels = (G.player.raceDist - kart.raceDist) * G.track.spacing;
    ceiling *= clampTo(1 + gapPixels * 0.000045, 0.94, 1.09);
  }
  return ceiling;
}

// ---- one physics step ---------------------------------------------------------
export function updateKart(G, kart, dt) {
  const track = G.track;
  if (!kart.human && G.phase === 'race') driveRival(G, kart, dt);
  const controls = kart.controls;

  const noseX = Math.cos(kart.heading);
  const noseY = Math.sin(kart.heading);
  let forward = kart.vx * noseX + kart.vy * noseY;
  let sidewaysVelocity = -kart.vx * noseY + kart.vy * noseX;
  kart.pace = forward;

  for (const timer of ['boostFor', 'spinFor', 'shrinkFor', 'shieldFor', 'ghostFor', 'inkFor', 'magnetFor', 'slipFor', 'grooveBoostFor', 'hopFor']) {
    if (kart[timer] > 0) kart[timer] = Math.max(0, kart[timer] - dt);
  }

  const locked = G.phase !== 'race' || kart.spinFor > 0;

  // Steering authority scales with speed and sharpens mid-drift.
  const steerPower = clampTo(Math.abs(forward) / 190, 0, 1) * (kart.drifting ? 1.5 : 1);
  if (!locked) {
    kart.heading += controls.steer * 2.55 * steerPower * dt
      * (forward < 0 ? -1 : 1) * (0.9 + kart.stats.grip * 0.1);
    kart.steerShown = mix(kart.steerShown, controls.steer, Math.min(1, dt * 10));
  }
  if (kart.spinFor > 0) kart.heading += 11 * dt;

  // Drift state machine: hold + steer + pace starts it; letting go (or
  // slowing right down) cashes the charge in as a tiered mini-turbo.
  const wantsDrift = !locked && controls.drift && Math.abs(controls.steer) > 0.25
    && forward > 185 && kart.hopFor <= 0;
  if (wantsDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftSide = Math.sign(controls.steer);
    kart.driftCharge = 0;
    kart.lastGrooveX = null;
    kart.lastGrooveY = null;
  }
  if (kart.drifting) {
    if (!controls.drift || forward < 130) {
      kart.drifting = false;
      const tier = kart.driftTier;
      if (tier > 0 && kart.spinFor <= 0) {
        kart.boostFor = [0, 0.55, 0.95, 1.45][tier];
        kart.boostStrength = [0, 0.75, 1.0, 1.3][tier];
        if (kart.human) sounds.boostFired(tier);
        emitSparks(G, kart.x, kart.y, {
          count: 14,
          tint: ['#ffffff', '#3ec6ff', '#ffb02e', '#c86bff'][tier],
          velocity: 130, life: 0.5, radius: 5, glowing: true,
        });
      }
      kart.driftCharge = 0;
      kart.driftTier = 0;
    } else {
      kart.driftCharge += dt * (0.8 + Math.abs(controls.steer) * 0.45);
      kart.driftTier = kart.driftCharge >= DRIFT_TIER_AT[2] ? 3
        : kart.driftCharge >= DRIFT_TIER_AT[1] ? 2
        : kart.driftCharge >= DRIFT_TIER_AT[0] ? 1 : 0;
      kart.grooveMeter -= Math.abs(forward) * dt;
      if (kart.grooveMeter <= 0) {
        kart.grooveMeter = 30;
        dropGroove(G, kart);
      }
      if (Math.random() < 0.75) {
        emitSparks(G, kart.x - noseX * 18, kart.y - noseY * 18, {
          count: 2,
          tint: kart.driftTier >= 2 ? '#ffb02e' : kart.driftTier === 1 ? '#3ec6ff' : '#e8e8f0',
          velocity: 55, life: 0.45, radius: 4.5, glowing: kart.driftTier > 0,
        });
      }
    }
  }

  // Longitudinal forces.
  const ceiling = paceCeiling(G, kart);
  if (!locked && controls.gas > 0) {
    const thrust = 355 * (kart.boostFor > 0 ? 1.5 : 1) * (kart.grooveBoostFor > 0 ? 1.28 : 1);
    forward += thrust * controls.gas * dt * clampTo(1 - forward / (ceiling * 1.06), 0, 1.4);
  }
  if (!locked && controls.brake > 0) forward -= (forward > 12 ? 520 : 210) * dt;
  forward -= forward * (kart.offRoad ? 0.85 : 0.22) * dt;
  if (forward > ceiling) forward = Math.max(ceiling, forward - 300 * dt);
  forward = clampTo(forward, -150, 760);

  // Tyre grip bleeds off sideways slide — far less while drifting, since
  // that slide is the whole point.
  const gripRate = (kart.drifting ? 2.1 : 8.5) * kart.stats.grip * (kart.offRoad ? 0.6 : 1);
  sidewaysVelocity *= Math.exp(-gripRate * dt);
  if (kart.drifting) sidewaysVelocity += kart.driftSide * 46 * dt;

  const newNoseX = Math.cos(kart.heading);
  const newNoseY = Math.sin(kart.heading);
  kart.vx = newNoseX * forward - newNoseY * sidewaysVelocity;
  kart.vy = newNoseY * forward + newNoseX * sidewaysVelocity;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.wheelAngle += forward * dt * 0.09;
  kart.pace = forward;

  // Where are we on the circuit? Unwrap segment jumps into race distance.
  const near = closestSample(track, kart.x, kart.y, kart.seg);
  kart.seg = near.index;
  kart.sideways = near.sideways;
  kart.offRoad = near.distance > track.definition.roadWidth / 2 + 6;
  let segDelta = near.index - kart.prevSeg;
  if (segDelta > track.sampleCount / 2) segDelta -= track.sampleCount;
  if (segDelta < -track.sampleCount / 2) segDelta += track.sampleCount;
  kart.raceDist += segDelta;
  kart.prevSeg = near.index;

  const lapNow = Math.floor(kart.raceDist / track.sampleCount) + 1;
  if (lapNow > kart.lap && G.phase === 'race' && !kart.finished) {
    kart.lastLap = G.raceClock - kart.lapStartedAt;
    if (kart.lap >= 1 && kart.lastLap > 5) {
      kart.bestLap = kart.bestLap ? Math.min(kart.bestLap, kart.lastLap) : kart.lastLap;
    }
    kart.lapStartedAt = G.raceClock;
    kart.lap = lapNow;
    if (kart.human) {
      if (lapNow === track.definition.laps) {
        G.banner = { text: 'FINAL LAP!', until: G.clock + 2, tint: '#ffd23e' };
        sounds.finalLap();
      } else if (lapNow <= track.definition.laps) {
        G.banner = { text: `LAP ${lapNow} / ${track.definition.laps}`, until: G.clock + 1.6, tint: '#ffffff' };
        sounds.lapDone();
      }
    }
    if (lapNow > track.definition.laps) {
      kart.finished = true;
      kart.finishClock = G.raceClock;
      if (kart.human && G.onPlayerFinish) G.onPlayerFinish();
    }
  }

  rideGrooves(G, kart, dt);

  // Slipstream: tuck into a rival's wake, charge up, burst past.
  kart.slipCharge = Math.max(0, kart.slipCharge - dt * 0.7);
  if (forward > 240 && kart.spinFor <= 0) {
    for (const other of G.karts) {
      if (other === kart || other.finished) continue;
      const dx = other.x - kart.x;
      const dy = other.y - kart.y;
      const ahead = dx * noseX + dy * noseY;
      const side = Math.abs(-dx * noseY + dy * noseX);
      if (ahead > 34 && ahead < 118 && side < 26) {
        kart.slipCharge += dt;
        if (kart.slipCharge > 0.85 && kart.slipFor <= 0) {
          kart.slipFor = 1.1;
          kart.slipCharge = 0;
          if (kart.human) {
            sounds.slipstreamBurst();
            G.banner = { text: 'SLIPSTREAM!', until: G.clock + 1.1, tint: '#aef4ff' };
          }
        }
        break;
      }
    }
  }

  // Exhaust flames while any boost is burning; dust when off the road.
  if ((kart.boostFor > 0 || kart.grooveBoostFor > 0) && Math.random() < 0.9) {
    emitSparks(G, kart.x - newNoseX * 24, kart.y - newNoseY * 24, {
      count: 2,
      tint: kart.grooveBoostFor > 0 ? kart.livery : '#ff9a3e',
      velocity: 40, life: 0.32, radius: 6,
      direction: kart.heading + Math.PI, spread: 0.5, glowing: true,
    });
  }
  if (kart.offRoad && Math.abs(forward) > 90 && Math.random() < 0.5) {
    emitSparks(G, kart.x, kart.y, {
      count: 2, tint: track.definition.groundCheck, velocity: 70, life: 0.55, radius: 6,
    });
  }
}

/** Soft circle shove between karts; ghosted karts pass straight through. */
export function separateKarts(G) {
  const field = G.karts;
  for (let i = 0; i < field.length; i++) {
    for (let j = i + 1; j < field.length; j++) {
      const a = field[i];
      const b = field[j];
      if (a.ghostFor > 0 || b.ghostFor > 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq > 46 * 46 || distSq === 0) continue;
      const dist = Math.sqrt(distSq);
      const push = (46 - dist) / 2;
      const ux = dx / dist;
      const uy = dy / dist;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const closing = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
      if (closing < 0) {
        a.vx += ux * closing * 0.55; a.vy += uy * closing * 0.55;
        b.vx -= ux * closing * 0.55; b.vy -= uy * closing * 0.55;
        if ((a.human || b.human) && Math.abs(closing) > 90) {
          emitSparks(G, (a.x + b.x) / 2, (a.y + b.y) / 2, {
            count: 8, tint: '#ffe9a8', velocity: 110, life: 0.35, radius: 3.5, glowing: true,
          });
        }
      }
    }
  }
}

/** Sort the field into running order and stamp each kart's place. */
export function computeOrder(G) {
  const sorted = [...G.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishClock - b.finishClock;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceDist - a.raceDist;
  });
  sorted.forEach((kart, i) => { kart.place = i + 1; });
  return sorted;
}
