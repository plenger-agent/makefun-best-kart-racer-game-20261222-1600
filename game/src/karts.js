// Karts: the arcade driving model (grip, drift with a chargeable mini-turbo,
// off-road drag, boost/star/shield/spin states), kart-to-kart bumps, and the
// rival AI — racing-line following with per-driver personality, peel and
// traffic avoidance, corner speed judgement and gentle rubber-banding so the
// pack stays a race instead of a parade.

import { KART, clamp, wrapAngle } from './config.js';
import { hitKart } from './items.js';

/** A fresh kart placed on its grid slot. */
export function createKart(rosterEntry, slot, index, isPlayer) {
  return {
    index,
    isPlayer,
    name: rosterEntry.name,
    color: rosterEntry.color,
    accent: rosterEntry.accent,
    helmet: rosterEntry.helmet,
    skill: rosterEntry.skill,
    aggression: rosterEntry.aggression,

    x: slot.x,
    y: slot.y,
    vx: 0,
    vy: 0,
    heading: slot.heading,
    forwardSpeed: 0,
    lateralSpeed: 0,
    steerVisual: 0, // smoothed steering for the front wheels
    wheelSpin: 0,

    // race progress, in centreline samples (unwrapped across laps)
    progress: slot.progress,
    sampleIndex: 0,
    lateral: 0,
    surface: 'tarmac',
    lap: 1,
    lapStartedAt: 0,
    lapTimes: [],
    bestLapMs: Infinity,
    finished: false,
    finishTimeMs: Infinity,
    position: index + 1,
    wrongWay: false,

    drift: { active: false, direction: 0, charge: 0 },
    boostTime: 0,
    starTime: 0,
    shieldTime: 0,
    spinTime: 0,
    spinDirection: 1,
    item: null,
    pendingItem: null,
    itemRollTime: 0,
    itemHeldTime: 0,
    mangoCount: 0,
    bumpCooldown: 0,

    ai: {
      lane: 0, // preferred lateral offset from the centreline
      laneTarget: 0,
      laneTimer: 0,
      wanderPhase: index * 1.7,
      mistakeTimer: 3 + index * 1.3,
      mistake: 0, // brief target-speed multiplier dip
      launchDelay: 0, // reaction time off the grid
    },
  };
}

/** Current top speed given surface and power-up state. */
export function kartTopSpeed(kart) {
  let top = KART.topSpeed;
  if (kart.starTime > 0) top = KART.starTopSpeed;
  else if (kart.boostTime > 0) top = KART.boostTopSpeed;
  if (kart.surface === 'sand' || kart.surface === 'grass') {
    top = Math.min(top, kart.boostTime > 0 || kart.starTime > 0 ? 330 : KART.offRoadTopSpeed);
  }
  return top;
}

/**
 * Advance one kart by dt under `control` ({steer, throttle, drift}).
 * `canDrive` is false on the grid during the countdown (revs allowed, no go).
 * Events (mini-turbo release) are appended for sound and particles.
 */
export function stepKartPhysics(kart, control, dt, track, canDrive, events) {
  kart.boostTime = Math.max(0, kart.boostTime - dt);
  kart.starTime = Math.max(0, kart.starTime - dt);
  kart.shieldTime = Math.max(0, kart.shieldTime - dt);
  kart.bumpCooldown = Math.max(0, kart.bumpCooldown - dt);

  const forwardX = Math.cos(kart.heading);
  const forwardY = Math.sin(kart.heading);
  const rightX = -forwardY;
  const rightY = forwardX;
  let forwardSpeed = kart.vx * forwardX + kart.vy * forwardY;
  let lateralSpeed = kart.vx * rightX + kart.vy * rightY;

  const spinning = kart.spinTime > 0;
  if (spinning) {
    kart.spinTime -= dt;
    kart.heading += kart.spinDirection * 8.5 * Math.min(1, kart.spinTime + 0.25) * dt;
    forwardSpeed *= Math.exp(-2.6 * dt);
    lateralSpeed *= Math.exp(-2.6 * dt);
  }

  const steer = spinning || !canDrive ? 0 : clamp(control.steer, -1, 1);
  const throttle = spinning || !canDrive ? 0 : clamp(control.throttle, -1, 1);
  kart.steerVisual += (steer - kart.steerVisual) * Math.min(1, dt * 11);

  // ---- drift state ----
  const wantDrift =
    canDrive && !spinning && control.drift && Math.abs(forwardSpeed) > KART.driftMinSpeed;
  if (wantDrift && !kart.drift.active && steer !== 0) {
    kart.drift.active = true;
    kart.drift.direction = Math.sign(steer);
    kart.drift.charge = 0;
  }
  if (kart.drift.active) {
    kart.drift.charge += dt;
    const stillDrifting = wantDrift && Math.abs(forwardSpeed) > 150;
    if (!stillDrifting) {
      // Release: a charged drift pays out as a mini-turbo.
      if (kart.drift.charge >= KART.miniTurboChargeTime && canDrive && !spinning) {
        kart.boostTime = Math.max(kart.boostTime, KART.miniTurboBoostTime);
        events.push({ type: 'miniTurbo', kart, charge: kart.drift.charge });
      }
      kart.drift.active = false;
      kart.drift.charge = 0;
      kart.drift.direction = 0;
    }
  }

  // ---- steering ----
  const speedRatio = clamp(Math.abs(forwardSpeed) / KART.topSpeed, 0, 1.25);
  const steerAuthority = clamp(Math.abs(forwardSpeed) / 150, 0, 1) * (1 - 0.22 * speedRatio);
  if (!spinning) {
    if (kart.drift.active) {
      const adjust = steer * 0.55; // counter-steer widens or tightens the slide
      kart.heading +=
        (kart.drift.direction * KART.driftSteerRate + adjust) * steerAuthority * dt;
    } else {
      const direction = forwardSpeed < -4 ? -1 : 1;
      kart.heading += steer * KART.steerRate * steerAuthority * direction * dt;
    }
  }

  // ---- engine, brake, drag ----
  const topSpeed = kartTopSpeed(kart);
  if (throttle > 0) {
    const headroom = clamp(1 - Math.max(0, forwardSpeed) / (topSpeed * 1.12), 0, 1);
    const boostPush = kart.boostTime > 0 || kart.starTime > 0 ? 620 : 0;
    forwardSpeed += (KART.engineAccel * headroom + boostPush) * throttle * dt;
  } else if (throttle < 0) {
    if (forwardSpeed > 12) {
      forwardSpeed -= KART.brakeAccel * dt;
    } else {
      forwardSpeed = Math.max(-KART.reverseMaxSpeed, forwardSpeed - KART.engineAccel * 0.55 * dt);
    }
  }
  // Quadratic drag plus rolling resistance; off-road surfaces bite harder.
  const offRoad = kart.surface === 'sand' || kart.surface === 'grass';
  forwardSpeed -= forwardSpeed * Math.abs(forwardSpeed) * 0.00135 * dt;
  forwardSpeed -= Math.sign(forwardSpeed) * Math.min(Math.abs(forwardSpeed), KART.rollingDrag * dt);
  if (offRoad && forwardSpeed > topSpeed) {
    forwardSpeed -= (forwardSpeed - topSpeed) * 2.4 * dt;
  } else if (forwardSpeed > topSpeed + 30) {
    forwardSpeed -= (forwardSpeed - topSpeed) * 0.9 * dt;
  }

  // ---- grip: kill lateral slide, less so while drifting ----
  const grip = kart.drift.active ? KART.driftGrip : offRoad ? KART.grip * 0.62 : KART.grip;
  lateralSpeed *= Math.exp(-grip * dt);

  // Recompose velocity in the (possibly new) heading frame and integrate.
  const newForwardX = Math.cos(kart.heading);
  const newForwardY = Math.sin(kart.heading);
  kart.vx = newForwardX * forwardSpeed - newForwardY * lateralSpeed;
  kart.vy = newForwardY * forwardSpeed + newForwardX * lateralSpeed;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  kart.forwardSpeed = forwardSpeed;
  kart.lateralSpeed = lateralSpeed;
  kart.wheelSpin += (forwardSpeed / 13) * dt;

  // ---- track-relative state: progress, lateral offset, surface ----
  const near = track.nearestSample(kart.x, kart.y, kart.sampleIndex);
  let delta = near.index - kart.sampleIndex;
  if (delta > track.sampleCount / 2) delta -= track.sampleCount;
  if (delta < -track.sampleCount / 2) delta += track.sampleCount;
  // Only trust plausible per-step movement; anything else is a respawn snap.
  if (Math.abs(delta) < 60) kart.progress += delta;
  kart.sampleIndex = near.index;
  kart.lateral = track.lateralOffset(kart.x, kart.y, near.index);
  kart.surface = track.surfaceAt(kart.x, kart.y, near.index);
  const sample = track.samples[near.index];
  const facing = Math.cos(kart.heading) * sample.tx + Math.sin(kart.heading) * sample.ty;
  kart.wrongWay = facing < -0.35 && Math.abs(forwardSpeed) > 90;
}

/**
 * Kart-to-kart contact: soft body bumps that trade momentum, and the rude
 * exception — a starfruit kart spins whoever it touches.
 */
export function resolveKartCollisions(karts, events) {
  const minDistance = KART.radius * 2;
  for (let i = 0; i < karts.length; i += 1) {
    for (let j = i + 1; j < karts.length; j += 1) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq >= minDistance * minDistance || distSq === 0) continue;
      const dist = Math.sqrt(distSq);
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDistance - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;

      if (a.starTime > 0 && b.starTime <= 0) hitKart(b, a, events);
      else if (b.starTime > 0 && a.starTime <= 0) hitKart(a, b, events);

      const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relative < 0) {
        const impulse = -relative * 0.62;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
        if ((a.isPlayer || b.isPlayer) && Math.abs(relative) > 130) {
          const player = a.isPlayer ? a : b;
          if (player.bumpCooldown <= 0) {
            player.bumpCooldown = 0.35;
            events.push({ type: 'bump', kart: player, strength: Math.abs(relative) });
          }
        }
      }
    }
  }
}

/**
 * Steering/throttle/drift for a rival kart. `race` provides the field (for
 * traffic and rubber-banding) and the item field (for peel avoidance).
 */
export function aiControl(kart, race, dt, random) {
  const track = race.track;
  const ai = kart.ai;
  if (ai.launchDelay > 0) {
    ai.launchDelay -= dt;
    return { steer: 0, throttle: 0, drift: false };
  }

  // Pick a lane, hold it a while, wander gently around it.
  ai.laneTimer -= dt;
  if (ai.laneTimer <= 0) {
    ai.laneTimer = 2.2 + random() * 3.4;
    ai.laneTarget = (random() * 2 - 1) * 52 * (1.15 - kart.aggression * 0.4);
  }
  ai.lane += (ai.laneTarget - ai.lane) * Math.min(1, dt * 0.7);
  let lane = ai.lane + Math.sin(race.time * 0.35 + ai.wanderPhase) * 13;

  // Dodge peels sitting on the line ahead.
  for (const peel of race.items.peels) {
    const dx = peel.x - kart.x;
    const dy = peel.y - kart.y;
    const ahead = dx * Math.cos(kart.heading) + dy * Math.sin(kart.heading);
    if (ahead > 30 && ahead < 230) {
      const peelLateral = track.lateralOffset(peel.x, peel.y, kart.sampleIndex);
      if (Math.abs(peelLateral - lane) < 52) {
        lane = peelLateral + (lane >= peelLateral ? 68 : -68);
      }
    }
  }
  // Overtake: shift lane away from a slower kart directly ahead.
  for (const other of race.karts) {
    if (other === kart || other.finished) continue;
    const gap = other.progress - kart.progress;
    if (gap > 1 && gap < 11 && Math.abs(other.lateral - lane) < 40) {
      lane = other.lateral + (lane >= other.lateral ? 56 : -56);
    }
  }
  lane = track.clampLateral(lane, 30);

  // Aim at a point up the road; further ahead the faster we go.
  const lookahead = 7 + Math.abs(kart.forwardSpeed) / 26;
  const target = track.pointAt(kart.progress + lookahead);
  const targetX = target.x + target.nx * lane;
  const targetY = target.y + target.ny * lane;
  const desiredHeading = Math.atan2(targetY - kart.y, targetX - kart.x);
  const headingError = wrapAngle(desiredHeading - kart.heading);
  const steer = clamp(headingError * 2.35, -1, 1);

  // Corner speed from how much the road bends over the next stretch.
  const bend = track.bendAhead(kart.progress + 4, 30);
  let targetSpeed = KART.topSpeed * kart.skill * clamp(1.18 - bend * 0.5, 0.5, 1.02);

  // Rubber-banding: the pack breathes around the player's progress.
  const player = race.karts[0];
  if (!kart.isPlayer && race.phase === 'race') {
    const gapSamples = player.progress - kart.progress;
    targetSpeed *= clamp(1 + gapSamples * 0.0015, 0.925, 1.085);
  }
  // Occasional human-ish mistakes: a lifted throttle into a corner.
  ai.mistakeTimer -= dt;
  if (ai.mistakeTimer <= 0) {
    ai.mistakeTimer = 5 + random() * 9;
    ai.mistake = random() < 0.4 ? 0.82 + random() * 0.1 : 0;
  }
  if (ai.mistake > 0) {
    targetSpeed *= ai.mistake;
    ai.mistake = Math.min(1, ai.mistake + dt * 0.24);
    if (ai.mistake >= 1) ai.mistake = 0;
  }
  if (kart.boostTime > 0 || kart.starTime > 0) targetSpeed = kartTopSpeed(kart);
  if (kart.surface === 'sand' || kart.surface === 'grass') {
    targetSpeed = Math.min(targetSpeed, KART.offRoadTopSpeed + 40);
  }

  let throttle = 1;
  if (kart.forwardSpeed > targetSpeed + 46) throttle = -0.75;
  else if (kart.forwardSpeed > targetSpeed + 8) throttle = 0.15;

  // Drift the tight ones when carrying speed, like a show-off.
  const drift =
    bend > 0.85 &&
    kart.forwardSpeed > KART.driftMinSpeed + 30 &&
    Math.abs(steer) > 0.62 &&
    kart.aggression > 0.42;

  return { steer, throttle, drift };
}
