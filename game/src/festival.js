// festival.js — badges, rival chatter, circuit
const TAU = Math.PI * 2;
const FONT = 'px system-ui,sans-serif';
export const BADGES = [
 { id: 'first-steal', glyph: '✦',
  name: 'LINE THIEF', hint: 'Ride a rival groove' },
 { id: 'steal-five', glyph: '✧',
  name: 'GROOVE BANDIT', hint: 'Steal 5 segments' },
 { id: 'chain-ten', glyph: 'x10',
  name: 'CHAIN x10', hint: 'Chain of ten' },
 { id: 'chain-twenty', glyph: 'x20',
  name: 'CHAIN x20', hint: 'Chain of twenty' },
 { id: 'chain-thirty', glyph: 'x30',
  name: 'CHAIN x30', hint: 'Chain of thirty' },
 { id: 'painter', glyph: '≈',
  name: 'ROAD PAINTER', hint: 'Paint 120 segments' },
 { id: 'violet-drift', glyph: '◆',
  name: 'VIOLET DRIFT', hint: 'Tier-3 drift' },
 { id: 'clean-lap', glyph: '○',
  name: 'CLEAN LAP', hint: 'Lap, no spin' },
 { id: 'comeback', glyph: '↗',
  name: 'COMEBACK KID', hint: 'Last to top 3' },
 { id: 'podium', glyph: '3',
  name: 'PODIUM', hint: 'Finish top 3' },
 { id: 'winner', glyph: '1',
  name: 'RACE WINNER', hint: 'Win a race' },
 { id: 'cup-champ', glyph: '♛',
  name: 'CUP CHAMPION', hint: 'Win the cup' },
 { id: 'photo', glyph: '◐',
  name: 'PHOTO FINISH', hint: 'Within 0.5s' },
 { id: 'survivor', glyph: '♥',
  name: 'STILL ROLLING', hint: '3 spins, finish' },
];
const MOUTHS = {
 steal: ['HEY. MY LINE!', 'thief!',
  'that groove was MINE', 'pay rent, thief'],
 passed: ['where did YOU come from?',
  'not today', 'my mirrors lied',
  'okay, that was slick'],
 hit: ['who threw that?!', 'sky falling!',
  'my paint!!', 'meant to do that'],
 taunt: ['catch me if you can',
  'lovely weather back there',
  'eat groove dust', 'crown fits nicely'],
 podium: ['gg, everyone', 'rematch. NOW.',
  'crowd loves me', 'next cup is mine'],
};
const SKIES = {
 coast: { kind: 'petal', fall: 26, sway: 34,
  tints: ['#ffb7d5', '#fff3d6', '#ffd9a0'] },
 neon: { kind: 'spark', fall: -12, sway: 16,
  tints: ['#22e6ff', '#ff2e88', '#ffe066'] },
 volcano: { kind: 'ember', fall: -30, sway: 22,
  tints: ['#ff7a45', '#ffb02e', '#ff4d4d'] },
};
const FLAGS = ['#ff2e88', '#ffd23e', '#22e6ff',
 '#7dff9a', '#c86bff', '#ff7a45'];
function clamp(v, lo, hi) {
 return v < lo ? lo : v > hi ? hi : v;
}
function pick(list) {
 return list[(Math.random() * list.length) | 0];
}
function card(c, x, y, w, h, r) {
 c.beginPath();
 c.moveTo(x + r, y);
 c.lineTo(x + w - r, y);
 c.arcTo(x + w, y, x + w, y + r, r);
 c.lineTo(x + w, y + h - r);
 c.arcTo(x + w, y + h, x + w - r, y + h, r);
 c.lineTo(x + r, y + h);
 c.arcTo(x, y + h, x, y + h - r, r);
 c.lineTo(x, y + r);
 c.arcTo(x, y, x + r, y, r);
 c.closePath();
}
export function createFestival() {
 return {
  earned: new Set(),
  toasts: [],
  bubbles: [],
  motes: [],
  moteClock: 0,
  prev: new Map(),
  worstPlace: 8,
  spins: 0,
  spunLap: false,
  ghostOn: true,
  trail: [],
  ghostLap: [],
  ghostClock: 0,
  lapSeen: 1,
  tauntClock: 6,
  shelfFlash: 0,
 };
}
function award(f, id) {
 if (f.earned.has(id)) return;
 const badge = BADGES.find((b) => b.id === id);
 if (!badge) return;
 f.earned.add(id);
 f.toasts.push({ badge, age: 0 });
 f.shelfFlash = 1;
}
export function rivalSays(f, kart, mood) {
 if (!kart || kart.human) return;
 const now = performance.now() / 1000;
 if (now - (kart.mouthAt || 0) < 7) return;
 if (f.bubbles.length > 2) return;
 kart.mouthAt = now;
 f.bubbles.push({
  kart,
  text: pick(MOUTHS[mood] || MOUTHS.taunt),
  age: 0,
  life: 2.6,
 });
}
export function noteRaceEvent(f, ev) {
 if (!f || !ev) return;
 if (ev.kind === 'race-start') {
  f.worstPlace = 8;
  f.spins = 0;
  f.spunLap = false;
  f.bubbles.length = 0;
  f.trail = [];
  f.ghostLap = [];
  f.lapSeen = 1;
  f.prev.clear();
 }
 if (ev.kind === 'finish') {
  if (ev.place <= 3) award(f, 'podium');
  if (ev.place === 1) award(f, 'winner');
  if (f.worstPlace >= 8 && ev.place <= 3) {
   award(f, 'comeback');
  }
  if (ev.gap != null && ev.gap < 0.5) {
   award(f, 'photo');
  }
  if (f.spins >= 3) award(f, 'survivor');
 }
 if (ev.kind === 'cup' && ev.place === 1) {
  award(f, 'cup-champ');
 }
 if (ev.kind === 'podium-talk') {
  rivalSays(f, ev.kart, 'podium');
 }
}
export function toggleGhost(f) {
 f.ghostOn = !f.ghostOn;
 return f.ghostOn;
}
function watchKarts(G, f) {
 for (const k of G.karts) {
  const was = f.prev.get(k.id) || {};
  if (k.human && G.phase === 'race') {
   if (k.chain >= 10) award(f, 'chain-ten');
   if (k.chain >= 20) award(f, 'chain-twenty');
   if (k.chain >= 30) award(f, 'chain-thirty');
   if (k.stealCount >= 1) award(f, 'first-steal');
   if (k.stealCount >= 5) award(f, 'steal-five');
   if (k.paintedCount >= 120) award(f, 'painter');
   if (k.driftTier >= 3) award(f, 'violet-drift');
   if (k.place > f.worstPlace) {
    f.worstPlace = k.place;
   }
   if (was.place && k.place < was.place) {
    const passed = G.karts.find(
     (r) => !r.human && r.place === k.place + 1);
    if (passed && Math.random() < 0.5) {
     rivalSays(f, passed, 'passed');
    }
   }
   if (k.spinFor > 0 && !was.spinning) {
    f.spins += 1;
    f.spunLap = true;
   }
   if (k.lap > f.lapSeen) {
    if (!f.spunLap) award(f, 'clean-lap');
    f.spunLap = false;
    f.lapSeen = k.lap;
    keepGhostLap(f, k);
   }
  }
  if (!k.human) {
   if (k.spinFor > 0 && !was.spinning) {
    rivalSays(f, k, 'hit');
   }
   if (k.stealCount > (was.steals || 0)) {
    rivalSays(f, k, 'steal');
   }
  }
  f.prev.set(k.id, {
   place: k.place,
   spinning: k.spinFor > 0,
   steals: k.stealCount,
  });
 }
 if (G.phase === 'race') {
  f.tauntClock -= 1 / 60;
  if (f.tauntClock <= 0) {
   f.tauntClock = 9 + Math.random() * 8;
   const leader = G.order && G.order[0];
   if (leader && !leader.human) {
    rivalSays(f, leader, 'taunt');
   }
  }
 }
}
function recordGhost(G, f, dt) {
 const me = G.player;
 if (!me || G.phase !== 'race') return;
 f.ghostClock += dt;
 if (f.ghostClock < 0.1) return;
 f.ghostClock = 0;
 f.trail.push({
  t: G.raceClock - me.lapStartedAt,
  x: me.x,
  y: me.y,
  h: me.heading,
 });
 if (f.trail.length > 900) {
  f.trail.splice(0, 100);
 }
}
function keepGhostLap(f, me) {
 const best = me.bestLap > 0
  && Math.abs(me.lastLap - me.bestLap) < 0.01;
 if (best && f.trail.length > 20) {
  f.ghostLap = f.trail;
 }
 f.trail = [];
}
function ghostSpot(G, f) {
 const me = G.player;
 if (!f.ghostOn || !me) return null;
 if (f.ghostLap.length < 2) return null;
 if (G.phase !== 'race') return null;
 const t = G.raceClock - me.lapStartedAt;
 const lap = f.ghostLap;
 if (t < 0 || t > lap[lap.length - 1].t) {
  return null;
 }
 let lo = 0;
 let hi = lap.length - 1;
 while (hi - lo > 1) {
  const mid = (lo + hi) >> 1;
  if (lap[mid].t <= t) lo = mid;
  else hi = mid;
 }
 const a = lap[lo];
 const b = lap[hi];
 const span = Math.max(0.001, b.t - a.t);
 const m = clamp((t - a.t) / span, 0, 1);
 return {
  x: a.x + (b.x - a.x) * m,
  y: a.y + (b.y - a.y) * m,
  h: a.h + (b.h - a.h) * m,
 };
}
function stirAir(G, f, dt) {
 const def = G.track && G.track.definition;
 const sky = SKIES[def ? def.id : 'coast']
  || SKIES.coast;
 const cam = G.camera;
 f.moteClock -= dt;
 if (f.moteClock <= 0 && f.motes.length < 70) {
  f.moteClock = 0.12;
  f.motes.push({
   x: cam.x + (Math.random() - 0.5) * 1500,
   y: cam.y + (Math.random() - 0.5) * 950,
   vx: (Math.random() - 0.5) * sky.sway,
   vy: sky.fall * (0.6 + Math.random() * 0.8),
   size: 2 + Math.random() * 3.4,
   tint: pick(sky.tints),
   phase: Math.random() * TAU,
   kind: sky.kind,
  });
 }
 for (const m of f.motes) {
  m.phase += dt * 2.4;
  m.x += (m.vx + Math.sin(m.phase) * 18) * dt;
  m.y += m.vy * dt;
  if (m.x < cam.x - 820) m.x += 1640;
  if (m.x > cam.x + 820) m.x -= 1640;
  if (m.y < cam.y - 540) m.y += 1080;
  if (m.y > cam.y + 540) m.y -= 1080;
 }
}
export function updateFestival(G, dt) {
 const f = G.festival;
 if (!f) return;
 watchKarts(G, f);
 recordGhost(G, f, dt);
 stirAir(G, f, dt);
 for (const t of f.toasts) t.age += dt;
 f.toasts = f.toasts.filter((t) => t.age < 4.2);
 for (const b of f.bubbles) b.age += dt;
 f.bubbles = f.bubbles.filter(
  (b) => b.age < b.life);
 if (f.shelfFlash > 0) {
  f.shelfFlash = Math.max(0, f.shelfFlash - dt);
 }
}
function paintGhost(c, spot, clock) {
 c.save();
 c.translate(spot.x, spot.y);
 c.rotate(spot.h);
 c.globalAlpha = 0.34 + Math.sin(clock * 6) * 0.07;
 c.fillStyle = '#bffcff';
 c.strokeStyle = '#22e6ff';
 c.lineWidth = 2;
 card(c, -24, -14, 48, 28, 9);
 c.fill();
 c.stroke();
 card(c, -8, -10, 20, 20, 6);
 c.fill();
 c.fillStyle = '#e8feff';
 const wheels = [[-16, -17], [14, -17],
  [-16, 11], [14, 11]];
 for (const [wx, wy] of wheels) {
  card(c, wx, wy, 13, 7, 3);
  c.fill();
 }
 c.restore();
 c.globalAlpha = 1;
}
function paintBubble(c, bubble, clock) {
 const k = bubble.kart;
 const fade = clamp(Math.min(
  bubble.age * 5,
  (bubble.life - bubble.age) * 2.5), 0, 1);
 const bob = Math.sin(clock * 4 + k.id) * 2;
 c.save();
 c.globalAlpha = fade;
 c.font = '700 14' + FONT;
 const w = c.measureText(bubble.text).width + 22;
 const x = k.x - w / 2;
 const y = k.y - 104 + bob;
 c.fillStyle = 'rgba(255,252,240,0.95)';
 c.strokeStyle = k.livery;
 c.lineWidth = 2.5;
 card(c, x, y, w, 30, 10);
 c.fill();
 c.stroke();
 c.beginPath();
 c.moveTo(k.x - 7, y + 29);
 c.lineTo(k.x + 7, y + 29);
 c.lineTo(k.x, y + 42);
 c.closePath();
 c.fill();
 c.fillStyle = '#23233d';
 c.textAlign = 'center';
 c.textBaseline = 'middle';
 c.fillText(bubble.text, k.x, y + 16);
 c.restore();
 c.globalAlpha = 1;
}
export function drawFestivalLayer(c, G, W, H) {
 const f = G.festival;
 if (!f || !G.track) return;
 const cam = G.camera;
 c.save();
 c.translate(W / 2, H / 2);
 c.scale(cam.zoom, cam.zoom);
 c.translate(-cam.x, -cam.y);
 const spot = ghostSpot(G, f);
 if (spot) paintGhost(c, spot, G.clock);
 for (const m of f.motes) {
  c.save();
  c.translate(m.x, m.y);
  c.rotate(m.phase);
  c.globalAlpha = m.kind === 'petal' ? 0.75 : 0.9;
  c.fillStyle = m.tint;
  if (m.kind !== 'petal') {
   c.shadowColor = m.tint;
   c.shadowBlur = 8;
  }
  c.beginPath();
  c.ellipse(0, 0, m.size, m.size * 0.55,
   0, 0, TAU);
  c.fill();
  c.restore();
 }
 c.globalAlpha = 1;
 c.shadowBlur = 0;
 for (const b of f.bubbles) {
  paintBubble(c, b, G.clock);
 }
 c.restore();
 paintBunting(c, G, W);
}
function paintBunting(c, G, W) {
 if (G.phase === 'results') return;
 c.save();
 for (const side of [0, 1]) {
  const x0 = side ? W : 0;
  const x1 = side ? W - 430 : 430;
  c.strokeStyle = 'rgba(20,20,40,0.55)';
  c.lineWidth = 2;
  c.beginPath();
  for (let i = 0; i <= 24; i++) {
   const u = i / 24;
   const x = x0 + (x1 - x0) * u;
   const y = 6 + Math.sin(u * Math.PI) * 34
    + Math.sin(G.clock * 1.6 + u * 5) * 2;
   if (i === 0) c.moveTo(x, y);
   else c.lineTo(x, y);
  }
  c.stroke();
  for (let i = 0; i < 11; i++) {
   const u = (i + 0.5) / 11;
   const x = x0 + (x1 - x0) * u;
   const y = 6 + Math.sin(u * Math.PI) * 34
    + Math.sin(G.clock * 1.6 + u * 5) * 2;
   const sway = Math.sin(G.clock * 2.2 + i) * 3;
   c.fillStyle = FLAGS[i % FLAGS.length];
   c.beginPath();
   c.moveTo(x - 13, y);
   c.lineTo(x + 13, y);
   c.lineTo(x + sway, y + 30);
   c.closePath();
   c.fill();
  }
 }
 c.restore();
}
export function drawBadgeToasts(c, G, W) {
 const f = G.festival;
 if (!f) return;
 c.save();
 f.toasts.slice(0, 3).forEach((toast, i) => {
  const slide = clamp(toast.age * 3.2, 0, 1);
  const leave = clamp((toast.age - 3.6) * 2.4,
   0, 1);
  const w = 330;
  const x = W / 2 - w / 2;
  const y = 54 + i * 76 - (1 - slide) * 46
   - leave * 30;
  c.globalAlpha = slide * (1 - leave);
  c.fillStyle = 'rgba(16,16,38,0.88)';
  c.strokeStyle = '#ffd23e';
  c.lineWidth = 2;
  card(c, x, y, w, 64, 14);
  c.fill();
  c.stroke();
  c.fillStyle = '#ffd23e';
  c.beginPath();
  c.arc(x + 36, y + 32, 22, 0, TAU);
  c.fill();
  c.fillStyle = '#23233d';
  c.font = '900 17' + FONT;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(toast.badge.glyph, x + 36, y + 33);
  c.textAlign = 'left';
  c.fillStyle = '#ffe9a8';
  c.font = '800 11' + FONT;
  c.fillText('BADGE UNLOCKED', x + 70, y + 18);
  c.fillStyle = '#ffffff';
  c.font = '900 19' + FONT;
  c.fillText(toast.badge.name, x + 70, y + 40);
 });
 c.restore();
 c.globalAlpha = 1;
}
export function drawBadgeShelf(c, G, cx, y, small) {
 const f = G.festival;
 if (!f) return;
 const cell = small ? 30 : 54;
 const x0 = cx - BADGES.length * cell / 2;
 c.save();
 c.textAlign = 'center';
 c.textBaseline = 'middle';
 c.font = '800 12' + FONT;
 c.fillStyle = 'rgba(255,255,255,0.85)';
 if (!small) {
  c.fillText('BADGES ' + f.earned.size
   + '/' + BADGES.length, cx, y - 16);
 }
 BADGES.forEach((badge, i) => {
  const x = x0 + i * cell + cell / 2;
  const got = f.earned.has(badge.id);
  const pulse = got && f.shelfFlash > 0
   ? 1 + f.shelfFlash * 0.18 : 1;
  c.save();
  c.translate(x, small ? y : y + 16);
  c.scale(pulse, pulse);
  c.globalAlpha = got ? 1 : 0.34;
  c.fillStyle = got ? '#ffd23e' : '#3a3f5e';
  c.strokeStyle = got ? '#fff3d6' : '#8b93b8';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, small ? 11 : 19, 0, TAU);
  c.fill();
  c.stroke();
  c.fillStyle = got ? '#23233d' : '#c9cee8';
  c.font = '900 ' + (small ? 9 : 14) + FONT;
  c.fillText(badge.glyph, 0, 1);
  c.restore();
 });
 const next = BADGES.find(
  (b) => !f.earned.has(b.id));
 if (next && !small) {
  c.font = '700 12' + FONT;
  c.fillStyle = 'rgba(255,233,168,0.9)';
  c.fillText('NEXT: ' + next.name
   + ' — ' + next.hint, cx, y + 48);
 }
 c.restore();
 c.globalAlpha = 1;
}
// ---- rivalry meter + ceremony ----
// Head-to-head grudges: every steal and pass
// between you and a rival heats the feud.
const TRACK_TRIVIA = [
 'NEON NIGHT MARKET: grooves glow longest under the lanterns',
 'VOLCANO SUNSET: embers mark the fastest racing line',
 'COASTAL BREEZE: petals drift toward the inside of corners',
 'TIP: a stolen groove boosts exactly like your own paint',
 'TIP: chain x8 banners mean somebody is feeding on a line',
 'CUP RULE: points bank after every race, pride banks forever',
 'TIP: drift early, paint wide, let rivals do the stealing',
 'THE FIELD: eight karts, seven grudges waiting to happen',
];
function grudgeState(f) {
 if (!f.grudges) {
  f.grudges = new Map();
  f.prevSteal = new Map();
  f.prevAhead = new Set();
  f.nemesisAt = 0;
  f.cannonBits = [];
  f.cannonClock = 0;
 }
 return f;
}
function grudgeRow(f, kart) {
 let row = f.grudges.get(kart.id);
 if (!row) {
  row = { kart, tookMine: 0, iTook: 0,
   passes: 0, passedBy: 0, heat: 0 };
  f.grudges.set(kart.id, row);
 }
 row.kart = kart;
 return row;
}
function grooveOwnerNear(G, kart, want) {
 const list = G.grooves || [];
 for (let i = list.length - 1, n = 0;
  i >= 0 && n < 260; i--, n++) {
  const seg = list[i];
  if (seg.owner === kart.id) continue;
  if (want != null && seg.owner !== want) {
   continue;
  }
  const dx = kart.x - seg.x;
  const dy = kart.y - seg.y;
  if (dx * dx + dy * dy < 48 * 48) {
   return seg.owner;
  }
 }
 return null;
}
export function tickRivalries(G, dt) {
 const f = grudgeState(G.festival);
 for (const bit of f.cannonBits) {
  bit.x += bit.vx * dt;
  bit.y += bit.vy * dt;
  bit.vy += 300 * dt;
  bit.spin += bit.twirl * dt;
  bit.age += dt;
 }
 f.cannonBits = f.cannonBits.filter(
  (bit) => bit.age < 2.6 && bit.y < 760);
 if (G.phase === 'results') {
  f.cannonClock -= dt;
  if (f.cannonClock <= 0) {
   f.cannonClock = 0.9;
   fireCannon(f, 70, 1);
   fireCannon(f, 1210, -1);
  }
 }
 if (G.phase !== 'race' || !G.player) {
  f.grudgeSeeded = false;
  f.prevAhead.clear();
  return;
 }
 const me = G.player;
 if (!f.grudgeSeeded) {
  f.grudgeSeeded = true;
  for (const kart of G.karts) {
   f.prevSteal.set(kart.id, kart.stealCount);
   if (!kart.human && kart.place < me.place) {
    f.prevAhead.add(kart.id);
   }
  }
  return;
 }
 for (const kart of G.karts) {
  const before = f.prevSteal.get(kart.id);
  const delta = before == null ? 0
   : kart.stealCount - before;
  f.prevSteal.set(kart.id, kart.stealCount);
  if (delta <= 0) continue;
  if (kart.human) {
   const owner = grooveOwnerNear(G, me, null);
   const victim = G.karts.find(
    (k) => k.id === owner);
   if (victim && !victim.human) {
    const row = grudgeRow(f, victim);
    row.iTook += delta;
    row.heat = Math.min(10, row.heat + delta);
   }
  } else if (grooveOwnerNear(G, kart, me.id)
   === me.id) {
   const row = grudgeRow(f, kart);
   row.tookMine += delta;
   row.heat = Math.min(10, row.heat + delta);
   const crossed = row.tookMine >= 2
    && row.tookMine % 2 === 0;
   if (crossed && G.clock - f.nemesisAt > 6) {
    f.nemesisAt = G.clock;
    G.banner = {
     text: 'NEMESIS: ' + kart.name
      + ' KEEPS STEALING YOUR LINE!',
     until: G.clock + 2.2,
     tint: kart.livery,
    };
    rivalSays(f, kart, 'taunt');
   }
  }
 }
 for (const kart of G.karts) {
  if (kart.human) continue;
  const gap = kart.raceDist - me.raceDist;
  if (Math.abs(gap) < 1.6) continue;
  const ahead = gap > 0;
  const was = f.prevAhead.has(kart.id);
  if (was && !ahead) {
   const row = grudgeRow(f, kart);
   row.passes += 1;
   row.heat = Math.min(10, row.heat + 1);
  }
  if (!was && ahead) {
   const row = grudgeRow(f, kart);
   row.passedBy += 1;
   row.heat = Math.min(10, row.heat + 1);
  }
  if (ahead) f.prevAhead.add(kart.id);
  else f.prevAhead.delete(kart.id);
 }
 for (const row of f.grudges.values()) {
  row.heat = Math.max(0, row.heat - dt * 0.03);
 }
}
function fireCannon(f, x, dir) {
 for (let i = 0; i < 26; i++) {
  f.cannonBits.push({
   x, y: 706,
   vx: dir * (90 + Math.random() * 230),
   vy: -(330 + Math.random() * 260),
   spin: Math.random() * TAU,
   twirl: (Math.random() - 0.5) * 14,
   size: 5 + Math.random() * 7,
   tint: FLAGS[(Math.random()
    * FLAGS.length) | 0],
   age: 0,
  });
 }
}
function hottestGrudge(f) {
 let best = null;
 for (const row of f.grudges.values()) {
  if (!best || row.heat > best.heat) best = row;
 }
 return best && best.heat > 0.4 ? best : null;
}
export function drawRivalryMeter(c, G, W, H) {
 const f = grudgeState(G.festival);
 const row = hottestGrudge(f);
 if (!row) return;
 const x = 18;
 const y = H - 240;
 c.save();
 c.fillStyle = 'rgba(10,13,32,0.78)';
 c.strokeStyle = row.kart.livery;
 c.lineWidth = 2;
 card(c, x, y, 238, 104, 12);
 c.fill();
 c.stroke();
 c.textAlign = 'left';
 c.textBaseline = 'middle';
 c.font = '900 13' + FONT;
 c.fillStyle = '#ffd23e';
 c.fillText('RIVALRY — ' + row.kart.name,
  x + 14, y + 18);
 const lines = [
  ['stole your line', row.tookMine, '#ff2e88'],
  ['you stole theirs', row.iTook, '#22e6ff'],
  ['passes / passed', row.passes
   + ' / ' + row.passedBy, '#7dff9a'],
 ];
 lines.forEach(([label, value, tint], i) => {
  const ly = y + 42 + i * 20;
  c.font = '700 12' + FONT;
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.fillText(label, x + 14, ly);
  c.textAlign = 'right';
  c.font = '900 14' + FONT;
  c.fillStyle = tint;
  c.fillText(String(value), x + 224, ly);
  c.textAlign = 'left';
 });
 c.fillStyle = 'rgba(255,255,255,0.16)';
 card(c, x + 14, y + 94, 210, 5, 3);
 c.fill();
 c.fillStyle = row.heat >= 6 ? '#ff2e88'
  : row.heat >= 3 ? '#ffb02e' : '#22e6ff';
 card(c, x + 14, y + 94,
  210 * clamp(row.heat / 10, 0, 1), 5, 3);
 c.fill();
 c.restore();
}
export function drawCeremony(c, G, W, H) {
 const f = grudgeState(G.festival);
 c.save();
 for (let side = 0; side < 2; side++) {
  const sway = Math.sin(G.clock * 0.9
   + side * 2.4) * 0.34;
  const baseX = side ? W - 90 : 90;
  const tipX = W / 2 + Math.sin(sway) * 430
   * (side ? -1 : 1);
  const beam = c.createLinearGradient(
   baseX, H, tipX, 90);
  beam.addColorStop(0, side
   ? 'rgba(34,230,255,0.20)'
   : 'rgba(255,46,136,0.20)');
  beam.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = beam;
  c.beginPath();
  c.moveTo(baseX - 16, H);
  c.lineTo(baseX + 16, H);
  c.lineTo(tipX + 95, 84);
  c.lineTo(tipX - 95, 84);
  c.closePath();
  c.fill();
  c.fillStyle = side ? '#22e6ff' : '#ff2e88';
  c.beginPath();
  c.arc(baseX, H - 12, 11, 0, TAU);
  c.fill();
 }
 for (const bit of f.cannonBits) {
  c.save();
  c.translate(bit.x, bit.y);
  c.rotate(bit.spin);
  c.globalAlpha = clamp(2.6 - bit.age, 0, 1);
  c.fillStyle = bit.tint;
  c.fillRect(-bit.size / 2, -bit.size / 4,
   bit.size, bit.size / 2);
  c.restore();
 }
 c.globalAlpha = 1;
 c.restore();
}
export function drawTriviaTicker(c, G, W, H) {
 const joined = TRACK_TRIVIA.join('   ✦   ')
  + '   ✦   ';
 c.save();
 c.fillStyle = 'rgba(8,10,28,0.88)';
 c.fillRect(0, 0, W, 24);
 c.fillStyle = '#ffd23e';
 c.fillRect(0, 24, W, 2);
 c.font = '800 13' + FONT;
 c.textAlign = 'left';
 c.textBaseline = 'middle';
 const span = c.measureText(joined).width;
 const shift = span > 0
  ? (G.clock * 62) % span : 0;
 c.fillStyle = '#c9f6ff';
 for (let x = -shift; x < W; x += span) {
  c.fillText(joined, x, 13);
 }
 c.restore();
}
