// interface.js — HUD and screens: menu with track select + cup mode, the
// countdown grid lights, position tower, minimap, speedometer, item roulette
// slot, GROOVE chain meter, drift tier bar, and the podium / cup-points
// results. Buttons register into G.buttons each frame for the mouse handler.

import { clamp, TAU, CIRCUITS } from './circuits.js';
import { ITEMS, itemById } from './arsenal.js';
import { ROSTER, DRIFT_TIERS } from './field.js';
import { drawKart, shade } from './paint.js';

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10]);
export const fmtTime = (t) => {
  if (!t || !isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};
function panel(ctx, x, y, w, h, alpha = 0.66) {
  ctx.fillStyle = `rgba(10,13,32,${alpha})`; rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(160,190,255,0.35)'; ctx.lineWidth = 1.5; rr(ctx, x, y, w, h, 14); ctx.stroke();
}
function text(ctx, str, x, y, { size = 16, weight = 800, color = '#ffffff', align = 'left', font = 'system-ui, sans-serif' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`; ctx.fillStyle = color;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}
function button(ctx, G, x, y, w, h, label, action, { fill = '#ffcf3e', ink = '#23160a', size = 19 } = {}) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
  ctx.fillStyle = hover ? shade(fill.startsWith('#') ? fill : '#ffcf3e', 26) : fill;
  rr(ctx, x, y, w, h, 13); ctx.fill();
  ctx.restore();
  text(ctx, label, x + w / 2, y + h / 2 + 1, { size, weight: 900, color: ink, align: 'center' });
  G.buttons.push({ x, y, w, h, action });
}

// ---- item icons: one little glyph per arsenal entry ------------------------
export function drawItemIcon(ctx, id, x, y, s) {
  const it = itemById(id);
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 44, s / 44);
  ctx.fillStyle = it.color; ctx.strokeStyle = it.color; ctx.lineCap = 'round';
  switch (id) {
    case 'turbo':
      ctx.beginPath(); ctx.moveTo(16, 0); ctx.quadraticCurveTo(2, -14, -6, -6); ctx.quadraticCurveTo(-16, -16, -13, 0);
      ctx.quadraticCurveTo(-16, 16, -6, 6); ctx.quadraticCurveTo(2, 14, 16, 0); ctx.fill();
      ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(2, 0, 6, 0, TAU); ctx.fill(); break;
    case 'coconut':
      ctx.beginPath(); ctx.arc(0, 3, 15, 0, TAU); ctx.fill();
      ctx.fillStyle = '#5a3a1e'; ctx.beginPath(); ctx.arc(-5, -2, 8, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(2, -11); ctx.quadraticCurveTo(10, -19, 16, -16); ctx.stroke();
      ctx.fillStyle = '#ffd23e'; ctx.beginPath(); ctx.arc(17, -16, 4.5, 0, TAU); ctx.fill(); break;
    case 'banana':
      for (const a of [-0.85, -0.28, 0.28, 0.85]) {
        ctx.save(); ctx.rotate(a);
        ctx.beginPath(); ctx.moveTo(0, 6); ctx.quadraticCurveTo(8, -10, 17, -15); ctx.quadraticCurveTo(9, -3, 4, 8); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#8a5a33'; ctx.fillRect(-3, 4, 6, 9); break;
    case 'shield':
      ctx.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 8 : 18; i ? ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r) : ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff8dc'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill(); break;
    case 'magnet':
      ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(0, -2, 11, Math.PI, 0); ctx.stroke();
      ctx.fillRect(-16, -2, 10, 16); ctx.fillRect(6, -2, 10, 16);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(-16, 8, 10, 6); ctx.fillRect(6, 8, 10, 6); break;
    case 'lightning':
      ctx.beginPath(); ctx.moveTo(5, -19); ctx.lineTo(-10, 3); ctx.lineTo(-1, 3); ctx.lineTo(-6, 19); ctx.lineTo(11, -4); ctx.lineTo(1, -4); ctx.closePath(); ctx.fill(); break;
    case 'ink':
      ctx.beginPath(); ctx.ellipse(0, 2, 14, 11, 0.3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(11, 10, 7, 5, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(-12, -7, 6, 4.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(-4, -2, 3.4, 0, TAU); ctx.arc(6, -2, 3.4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#14141f'; ctx.beginPath(); ctx.arc(-4, -2, 1.7, 0, TAU); ctx.arc(6, -2, 1.7, 0, TAU); ctx.fill(); break;
    case 'rocket':
      ctx.rotate(-0.6);
      ctx.beginPath(); ctx.ellipse(0, 0, 17, 8.5, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.fillRect(2, -8.5, 6, 17);
      ctx.fillStyle = '#2b2d5c';
      ctx.beginPath(); ctx.moveTo(-12, -7); ctx.lineTo(-20, -15); ctx.lineTo(-16, -3); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-12, 7); ctx.lineTo(-20, 15); ctx.lineTo(-16, 3); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd23e'; ctx.beginPath(); ctx.moveTo(-16, -4); ctx.lineTo(-26, 0); ctx.lineTo(-16, 4); ctx.closePath(); ctx.fill(); break;
    case 'ghost':
      ctx.beginPath(); ctx.arc(0, -3, 13, Math.PI, 0);
      ctx.lineTo(13, 14); ctx.lineTo(6.5, 8); ctx.lineTo(0, 14); ctx.lineTo(-6.5, 8); ctx.lineTo(-13, 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2b2d5c'; ctx.beginPath(); ctx.arc(-5, -3, 2.6, 0, TAU); ctx.arc(5, -3, 2.6, 0, TAU); ctx.fill(); break;
    case 'spring':
      ctx.lineWidth = 5; ctx.beginPath();
      ctx.moveTo(-13, 14);
      for (let i = 0; i < 4; i++) { ctx.lineTo(13, 14 - i * 7 - 3.5); ctx.lineTo(-13, 14 - (i + 1) * 7); }
      ctx.stroke();
      ctx.fillStyle = '#2b2d5c'; rr(ctx, -16, -19, 32, 6, 3); ctx.fill(); break;
    case 'oil':
      ctx.beginPath(); ctx.moveTo(0, -18); ctx.quadraticCurveTo(14, 2, 12, 9); ctx.quadraticCurveTo(9, 18, 0, 18);
      ctx.quadraticCurveTo(-9, 18, -12, 9); ctx.quadraticCurveTo(-14, 2, 0, -18); ctx.fill();
      ctx.fillStyle = 'rgba(140,180,255,0.7)'; ctx.beginPath(); ctx.ellipse(-4, 6, 3.6, 6, 0.4, 0, TAU); ctx.fill(); break;
    case 'crown':
      ctx.beginPath(); ctx.moveTo(-17, 12); ctx.lineTo(-17, -8); ctx.lineTo(-8, 2); ctx.lineTo(0, -15); ctx.lineTo(8, 2); ctx.lineTo(17, -8); ctx.lineTo(17, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e63b2e'; ctx.beginPath(); ctx.arc(0, 5, 4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#3ec6ff'; ctx.beginPath(); ctx.arc(-10, 6, 3, 0, TAU); ctx.arc(10, 6, 3, 0, TAU); ctx.fill(); break;
  }
  ctx.restore();
}

// ---- HUD --------------------------------------------------------------------
export function drawHUD(ctx, G, W, H) {
  const pl = G.player, def = G.track.def;
  // Position + lap, top-left.
  panel(ctx, 18, 16, 196, 86);
  text(ctx, ordinal(pl.place), 36, 50, { size: 46, weight: 900, color: pl.place === 1 ? '#ffd23e' : '#ffffff' });
  text(ctx, '/ 8', 118, 58, { size: 20, color: '#aebadd' });
  text(ctx, `LAP ${Math.min(pl.lap, def.laps)} / ${def.laps}`, 36, 86, { size: 17, color: '#aef4ff' });
  // Position tower.
  const towerY = 116;
  panel(ctx, 18, towerY, 196, 8 * 27 + 14, 0.55);
  G.standings.forEach((kart, i) => {
    const y = towerY + 21 + i * 27;
    if (kart.isPlayer) { ctx.fillStyle = 'rgba(255,207,62,0.22)'; rr(ctx, 24, y - 12, 184, 24, 7); ctx.fill(); }
    text(ctx, `${i + 1}`, 38, y, { size: 15, weight: 900, color: i === 0 ? '#ffd23e' : '#aebadd', align: 'center' });
    ctx.fillStyle = kart.paint; ctx.beginPath(); ctx.arc(58, y, 6, 0, TAU); ctx.fill();
    text(ctx, kart.name, 72, y, { size: 14, color: kart.isPlayer ? '#ffd23e' : '#e8ecff' });
    if (kart.finished) text(ctx, 'FIN', 202, y, { size: 12, color: '#7dff9a', align: 'right' });
    else if (kart.grooveChain >= 6) text(ctx, `x${kart.grooveChain}`, 202, y, { size: 12, color: kart.paint, align: 'right' });
  });
  // Minimap + clock, top-right.
  const mmW = 208, mmH = 158, mmX = W - mmW - 18, mmY = 16;
  panel(ctx, mmX, mmY, mmW, mmH + 52);
  const b = G.track.bounds, pad = 130;
  const sx = (mmW - 24) / (b.maxX - b.minX + pad * 2), sy = (mmH - 20) / (b.maxY - b.minY + pad * 2);
  const sc = Math.min(sx, sy);
  const mx = (x) => mmX + mmW / 2 + (x - (b.minX + b.maxX) / 2) * sc;
  const my = (y) => mmY + mmH / 2 + (y - (b.minY + b.maxY) / 2) * sc;
  ctx.beginPath();
  G.track.samples.forEach((p, i) => { i ? ctx.lineTo(mx(p.x), my(p.y)) : ctx.moveTo(mx(p.x), my(p.y)); });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = def.accent; ctx.lineWidth = 2; ctx.stroke();
  for (const kart of G.karts) {
    ctx.fillStyle = kart.paint;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)'; ctx.lineWidth = kart.isPlayer ? 2.5 : 1.2;
    ctx.beginPath(); ctx.arc(mx(kart.x), my(kart.y), kart.isPlayer ? 6 : 4.6, 0, TAU); ctx.fill(); ctx.stroke();
  }
  text(ctx, fmtTime(G.raceTime), mmX + 16, mmY + mmH + 20, { size: 21, weight: 900 });
  text(ctx, `BEST ${fmtTime(pl.bestLap)}`, mmX + mmW - 14, mmY + mmH + 20, { size: 14, color: '#aebadd', align: 'right' });
  text(ctx, `${def.name.toUpperCase()} · ${G.cup ? `CUP RACE ${G.cup.race + 1} / 3` : 'SINGLE RACE'}`, mmX + 16, mmY + mmH + 42, { size: 11.5, color: '#8fa0cc' });
  if (G.cup) text(ctx, `PTS ${G.cup.points[0]}`, mmX + mmW - 14, mmY + mmH + 42, { size: 12, color: '#ffd23e', align: 'right' });

  // Item slot, bottom-left.
  const slotX = 18, slotY = H - 128;
  panel(ctx, slotX, slotY, 240, 110);
  text(ctx, 'ITEM  [SPACE]', slotX + 16, slotY + 20, { size: 12, color: '#8fa0cc' });
  const shownId = pl.roulette > 0 ? pl.rouletteShown : pl.item;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; rr(ctx, slotX + 16, slotY + 34, 62, 62, 12); ctx.fill();
  ctx.strokeStyle = shownId ? itemById(shownId).color : 'rgba(160,190,255,0.3)'; ctx.lineWidth = 2.5;
  rr(ctx, slotX + 16, slotY + 34, 62, 62, 12); ctx.stroke();
  ctx.restore();
  if (shownId) {
    drawItemIcon(ctx, shownId, slotX + 47, slotY + 65, 52);
    text(ctx, itemById(shownId).name, slotX + 90, slotY + 52, { size: 16, weight: 900, color: itemById(shownId).color });
    text(ctx, pl.roulette > 0 ? 'rolling…' : itemById(shownId).desc, slotX + 90, slotY + 74, { size: 11.5, weight: 600, color: '#c6cfee' });
  } else {
    text(ctx, '— empty —', slotX + 90, slotY + 58, { size: 15, color: '#8fa0cc' });
    text(ctx, 'grab a ? box', slotX + 90, slotY + 78, { size: 11.5, weight: 600, color: '#8fa0cc' });
  }

  // Groove chain + drift tier, bottom-centre: the hook, always on screen.
  const gcW = 380, gcX = W / 2 - gcW / 2, gcY = H - 104;
  panel(ctx, gcX, gcY, gcW, 86, 0.6);
  const chain = pl.grooveChain;
  const chainCol = chain >= 16 ? '#c86bff' : chain >= 8 ? '#ffb02e' : chain > 0 ? '#3ec6ff' : '#5a6a96';
  text(ctx, 'GROOVE', gcX + 20, gcY + 26, { size: 15, weight: 900, color: '#aebadd' });
  text(ctx, `x${chain}`, gcX + 108, gcY + 26, { size: 30, weight: 900, color: chainCol });
  text(ctx, chain > 0 ? (pl.grooveBoostT > 0 ? 'RIDING THE LINE — BOOSTING!' : 'find a glowing line!') : 'drift = paint · ride = boost',
       gcX + gcW - 18, gcY + 26, { size: 12.5, weight: 700, color: '#c6cfee', align: 'right' });
  // Drift charge bar with tier notches.
  const barX = gcX + 20, barY = gcY + 56, barW = gcW - 40;
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(ctx, barX, barY, barW, 14, 7); ctx.fill();
  const frac = clamp(pl.driftCharge / DRIFT_TIERS[2], 0, 1);
  if (frac > 0) {
    const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    grad.addColorStop(0, '#3ec6ff'); grad.addColorStop(0.59, '#ffb02e'); grad.addColorStop(1, '#c86bff');
    ctx.fillStyle = grad; rr(ctx, barX, barY, Math.max(14, barW * frac), 14, 7); ctx.fill();
  }
  for (const t of DRIFT_TIERS) {
    const nx = barX + barW * (t / DRIFT_TIERS[2]);
    ctx.fillStyle = 'rgba(10,13,32,0.85)'; ctx.fillRect(nx - 1.5, barY - 2, 3, 18);
  }
  text(ctx, pl.drifting ? ['DRIFTING…', 'BLUE BOOST READY', 'ORANGE BOOST READY', 'VIOLET BOOST! RELEASE!'][pl.driftTier]
                        : 'HOLD SHIFT + STEER TO DRIFT',
       W / 2, gcY + 80 - 6, { size: 11, weight: 800, color: pl.driftTier ? chainCol : '#8fa0cc', align: 'center' });

  // Speedometer, bottom-right.
  const spX = W - 118, spY = H - 104;
  panel(ctx, W - 226, H - 128, 208, 110);
  const kmh = Math.round(Math.abs(pl.speed) * 0.42);
  const sFrac = clamp(Math.abs(pl.speed) / 720, 0, 1);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.arc(spX, spY + 26, 58, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
  ctx.strokeStyle = pl.boostT > 0 || pl.grooveBoostT > 0 ? '#ffb02e' : '#3ec6ff';
  ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.arc(spX, spY + 26, 58, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * sFrac)); ctx.stroke();
  ctx.shadowBlur = 0;
  text(ctx, `${kmh}`, spX, spY + 18, { size: 38, weight: 900, align: 'center', color: '#ffffff' });
  text(ctx, 'km/h', spX, spY + 46, { size: 13, color: '#8fa0cc', align: 'center' });
  if (pl.slipCharge > 0.15 && pl.slipT <= 0) text(ctx, 'SLIPSTREAM…', spX, H - 140, { size: 13, weight: 900, color: '#aef4ff', align: 'center' });

  // Banner announcements.
  if (G.banner && G.time < G.banner.until) {
    const left = G.banner.until - G.time;
    ctx.globalAlpha = clamp(left / 0.35, 0, 1);
    ctx.font = '900 44px system-ui, sans-serif';
    const w = ctx.measureText(G.banner.text).width + 56;
    panel(ctx, W / 2 - w / 2, 88, w, 64, 0.72);
    text(ctx, G.banner.text, W / 2, 121, { size: 40, weight: 900, color: G.banner.color, align: 'center' });
    ctx.globalAlpha = 1;
  }
  // Ink on the player's visor.
  if (pl.inkT > 0) {
    ctx.fillStyle = 'rgba(20,20,38,0.82)';
    const blobs = [[0.22, 0.3, 150], [0.72, 0.24, 180], [0.5, 0.62, 130], [0.86, 0.68, 140], [0.14, 0.78, 120]];
    for (const [fx, fy, r] of blobs) {
      ctx.beginPath(); ctx.ellipse(W * fx, H * fy, r, r * 0.72, fx * 3, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(W * fx + r * 0.5, H * fy + r * 0.3, r * 0.4, r * 0.3, 0, 0, TAU); ctx.fill();
    }
    text(ctx, 'INKED!', W / 2, 196, { size: 30, weight: 900, color: '#aab4ff', align: 'center' });
  }
  // Speed lines while boosting.
  if ((pl.boostT > 0 || pl.slipT > 0) && G.phase === 'race') {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + G.time * 2.2;
      const r0 = 440 + ((i * 67 + G.time * 900) % 150);
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.62);
      ctx.lineTo(W / 2 + Math.cos(a) * (r0 + 64), H / 2 + Math.sin(a) * (r0 + 64) * 0.62);
      ctx.stroke();
    }
  }
}

export function drawCountdown(ctx, G, W, H) {
  const t = G.countdown; // 3.6 → 0, GO flash after
  panel(ctx, W / 2 - 190, 78, 380, 128, 0.72);
  text(ctx, G.track.def.name.toUpperCase(), W / 2, 106, { size: 24, weight: 900, color: '#ffffff', align: 'center' });
  text(ctx, `${G.track.def.laps} LAPS · 8 KARTS · DRIFT = PAINT A BOOST LINE`, W / 2, 134, { size: 13, color: '#aef4ff', align: 'center' });
  for (let i = 0; i < 3; i++) {
    const lit = t <= 3 - i && t > 0;
    ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.16)';
    ctx.shadowColor = lit ? '#ff3b30' : 'transparent'; ctx.shadowBlur = lit ? 22 : 0;
    ctx.beginPath(); ctx.arc(W / 2 - 62 + i * 62, 174, 24, 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 2.5; ctx.stroke();
  }
  if (t > 0 && t <= 3.05) text(ctx, `${Math.ceil(t)}`, W / 2, 262, { size: 84, weight: 900, color: '#ffffff', align: 'center' });
  if (G.goFlash > 0) text(ctx, 'GO!', W / 2, 262, { size: 100, weight: 900, color: '#7dff9a', align: 'center' });
}

// ---- menu -------------------------------------------------------------------
function trackOutline(ctx, track, x, y, w, h, color) {
  const b = track.bounds, pad = 150;
  const sc = Math.min(w / (b.maxX - b.minX + pad * 2), h / (b.maxY - b.minY + pad * 2));
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const px = x + w / 2 + (p.x - (b.minX + b.maxX) / 2) * sc;
    const py = y + h / 2 + (p.y - (b.minY + b.maxY) / 2) * sc;
    i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 11; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.stroke();
  const s0 = track.samples[0];
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(x + w / 2 + (s0.x - (b.minX + b.maxX) / 2) * sc, y + h / 2 + (s0.y - (b.minY + b.maxY) / 2) * sc, 4.5, 0, TAU); ctx.fill();
}

export function drawMenu(ctx, G, W, H) {
  // Backdrop: the selected circuit's world is already painted behind us;
  // lay a deep gradient so type stays readable.
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(8,10,28,0.88)'); grad.addColorStop(0.55, 'rgba(8,10,28,0.72)'); grad.addColorStop(1, 'rgba(8,10,28,0.9)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Title with a groove swoosh under it.
  text(ctx, 'DRIFTLINE GP', W / 2, 74, { size: 76, weight: 900, color: '#ffffff', align: 'center' });
  ctx.lineCap = 'round';
  const swoosh = ctx.createLinearGradient(W / 2 - 330, 0, W / 2 + 330, 0);
  swoosh.addColorStop(0, '#3ec6ff'); swoosh.addColorStop(0.5, '#ffb02e'); swoosh.addColorStop(1, '#ff2e88');
  ctx.strokeStyle = swoosh; ctx.lineWidth = 9; ctx.shadowColor = '#ffb02e'; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.moveTo(W / 2 - 330, 118); ctx.quadraticCurveTo(W / 2, 142, W / 2 + 330, 112); ctx.stroke();
  ctx.shadowBlur = 0;
  text(ctx, 'Every drift paints a glowing boost line — rivals can steal it. So can you.',
       W / 2, 152, { size: 20, weight: 700, color: '#aef4ff', align: 'center' });
  text(ctx, '3 TRACKS · 8 KARTS · 12 ITEMS · 3-RACE CUP', W / 2, 182, { size: 14, weight: 900, color: '#ffd23e', align: 'center' });

  // Track cards.
  const cardW = 372, cardH = 252, gap = 26, x0 = W / 2 - (cardW * 3 + gap * 2) / 2, y0 = 208;
  CIRCUITS.forEach((def, i) => {
    const x = x0 + i * (cardW + gap);
    const selected = G.menuTrack === i;
    const hover = G.mouse.x >= x && G.mouse.x <= x + cardW && G.mouse.y >= y0 && G.mouse.y <= y0 + cardH;
    ctx.fillStyle = selected ? 'rgba(38,44,92,0.95)' : 'rgba(16,20,48,0.9)';
    rr(ctx, x, y0, cardW, cardH, 18); ctx.fill();
    ctx.strokeStyle = selected ? def.accent : hover ? 'rgba(200,220,255,0.7)' : 'rgba(140,165,230,0.35)';
    ctx.lineWidth = selected ? 4 : 2; rr(ctx, x, y0, cardW, cardH, 18); ctx.stroke();
    const cardGrad = ctx.createLinearGradient(x, y0, x, y0 + 128);
    cardGrad.addColorStop(0, def.sky[0]); cardGrad.addColorStop(1, def.sky[1]);
    ctx.save(); rr(ctx, x + 10, y0 + 10, cardW - 20, 118, 12); ctx.clip();
    ctx.fillStyle = cardGrad; ctx.fillRect(x + 10, y0 + 10, cardW - 20, 118);
    trackOutline(ctx, G.menuTracks[i], x + 10, y0 + 10, cardW - 20, 118, def.groove);
    ctx.restore();
    text(ctx, `${i + 1}. ${def.name}`, x + 20, y0 + 150, { size: 22, weight: 900 });
    text(ctx, def.tag, x + 20, y0 + 174, { size: 12, weight: 900, color: def.accent });
    wrapText(ctx, def.blurb, x + 20, y0 + 198, cardW - 40, 16, { size: 13, weight: 600, color: '#c6cfee' });
    if (selected) text(ctx, '● SELECTED', x + 20, y0 + cardH - 20, { size: 13, weight: 900, color: def.accent });
    G.buttons.push({ x, y: y0, w: cardW, h: cardH, action: `track:${i}` });
  });

  button(ctx, G, W / 2 - 356, 486, 344, 58, '▶  SINGLE RACE', 'single', { fill: '#ffcf3e', size: 21 });
  button(ctx, G, W / 2 + 12, 486, 344, 58, '🏆  3-RACE CUP', 'cup', { fill: '#ff2e88', ink: '#ffffff', size: 21 });

  // Roster strip with stat bars.
  const ry = 566;
  panel(ctx, 60, ry, W - 120, 92, 0.6);
  text(ctx, 'THE FIELD — SPEED / GRIP / BOOST', 84, ry + 20, { size: 12, weight: 900, color: '#8fa0cc' });
  ROSTER.forEach((r, i) => {
    const x = 84 + i * ((W - 168) / 8);
    ctx.fillStyle = r.paint; ctx.beginPath(); ctx.arc(x + 9, ry + 44, 8, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    text(ctx, r.name, x + 22, ry + 44, { size: 12.5, weight: 900, color: i === 0 ? '#ffd23e' : '#e8ecff' });
    [['S', r.speed], ['G', r.grip], ['B', r.boost]].forEach(([lab, v], j) => {
      const bx = x + j * 38, by = ry + 62;
      text(ctx, lab, bx + 4, by + 5, { size: 9, weight: 900, color: '#8fa0cc', align: 'center' });
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(ctx, bx + 10, by, 26, 9, 4); ctx.fill();
      ctx.fillStyle = r.paint; rr(ctx, bx + 10, by, 26 * clamp((v - 0.82) / 0.36, 0.08, 1), 9, 4); ctx.fill();
    });
  });
  text(ctx, 'W/↑ drive · A D steer · SHIFT drift (paints your groove) · SPACE item · P pause · R restart · M mute · mouse menus',
       W / 2, H - 24, { size: 14, weight: 700, color: '#aebadd', align: 'center' });
}

function wrapText(ctx, str, x, y, maxW, lineH, opts) {
  const words = str.split(' ');
  let line = '', ly = y;
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    ctx.font = `${opts.weight} ${opts.size}px system-ui, sans-serif`;
    if (ctx.measureText(trial).width > maxW && line) { text(ctx, line, x, ly, opts); line = word; ly += lineH; }
    else line = trial;
  }
  if (line) text(ctx, line, x, ly, opts);
}

// ---- results / podium ---------------------------------------------------------
export const CUP_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

export function drawResults(ctx, G, W, H) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(8,10,28,0.82)'); grad.addColorStop(1, 'rgba(8,10,28,0.92)');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  const pl = G.player;
  const cupDone = G.cup && G.cup.race >= 2;
  const headline = cupDone
    ? (G.cupRank === 1 ? '🏆 CUP CHAMPION!' : `CUP FINISH: ${ordinal(G.cupRank)}`)
    : pl.place === 1 ? '🏁 YOU WIN!' : `FINISHED ${ordinal(pl.place)}`;
  text(ctx, headline, W / 2, 58, { size: 52, weight: 900, color: pl.place === 1 || G.cupRank === 1 ? '#ffd23e' : '#ffffff', align: 'center' });
  text(ctx, `${G.track.def.name} · ${fmtTime(pl.finishTime || G.raceTime)} · best lap ${fmtTime(pl.bestLap)} · grooves painted ${pl.painted} · stolen ${pl.steals}`,
       W / 2, 96, { size: 16, weight: 700, color: '#aef4ff', align: 'center' });

  // Podium blocks with the top three karts parked on them.
  const order = G.standings;
  const blocks = [
    { kart: order[1], x: W / 2 - 300, h: 92, label: '2' },
    { kart: order[0], x: W / 2 - 110, h: 140, label: '1' },
    { kart: order[2], x: W / 2 + 80, h: 62, label: '3' },
  ];
  const baseY = 392;
  for (const b of blocks) {
    if (!b.kart) continue;
    const bw = 190;
    const g2 = ctx.createLinearGradient(b.x, baseY - b.h, b.x, baseY);
    g2.addColorStop(0, b.label === '1' ? '#ffcf3e' : b.label === '2' ? '#c0c8e8' : '#e08a4e');
    g2.addColorStop(1, b.label === '1' ? '#c98f14' : b.label === '2' ? '#7d88ad' : '#9c5a2e');
    ctx.fillStyle = g2; rr(ctx, b.x, baseY - b.h, bw, b.h, 10); ctx.fill();
    text(ctx, b.label, b.x + bw / 2, baseY - b.h / 2, { size: 54, weight: 900, color: 'rgba(20,16,8,0.75)', align: 'center' });
    const ghost = { ...b.kart, x: b.x + bw / 2, y: baseY - b.h - 34, ang: -0.32, steerVis: 0.4, drifting: false,
                    boostT: b.label === '1' ? 1 : 0, grooveBoostT: 0, boostPower: 1, shieldT: 0, ghostT: 0, magnetT: 0,
                    inkT: 0, shrinkT: 0, hopT: 0, isPlayer: b.kart.isPlayer };
    drawKart(ctx, ghost, G.time, { scale: 1.25 });
    text(ctx, b.kart.name, b.x + bw / 2, baseY - b.h - 86, { size: 19, weight: 900, color: b.kart.isPlayer ? '#ffd23e' : '#ffffff', align: 'center' });
  }
  // Confetti rain.
  for (const c of G.confetti) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.fillStyle = c.color; ctx.fillRect(-c.s / 2, -c.s / 4, c.s, c.s / 2);
    ctx.restore();
  }
  // Results table (+ cup points).
  const tx = W / 2 - 430, ty = 404, tw = 860;
  panel(ctx, tx, ty, tw, 8 * 26 + 44, 0.72);
  text(ctx, 'RESULTS', tx + 22, ty + 22, { size: 14, weight: 900, color: '#8fa0cc' });
  text(ctx, 'TIME', tx + 470, ty + 22, { size: 14, weight: 900, color: '#8fa0cc', align: 'right' });
  if (G.cup) {
    text(ctx, 'RACE PTS', tx + 590, ty + 22, { size: 14, weight: 900, color: '#8fa0cc', align: 'right' });
    text(ctx, 'CUP TOTAL', tx + tw - 22, ty + 22, { size: 14, weight: 900, color: '#ffd23e', align: 'right' });
  } else {
    text(ctx, 'GROOVES STOLEN', tx + tw - 22, ty + 22, { size: 14, weight: 900, color: '#8fa0cc', align: 'right' });
  }
  order.forEach((kart, i) => {
    const y = ty + 52 + i * 26;
    if (kart.isPlayer) { ctx.fillStyle = 'rgba(255,207,62,0.2)'; rr(ctx, tx + 10, y - 12, tw - 20, 24, 7); ctx.fill(); }
    text(ctx, `${i + 1}`, tx + 34, y, { size: 16, weight: 900, color: i === 0 ? '#ffd23e' : '#aebadd', align: 'center' });
    ctx.fillStyle = kart.paint; ctx.beginPath(); ctx.arc(tx + 62, y, 7, 0, TAU); ctx.fill();
    text(ctx, kart.name, tx + 80, y, { size: 16, color: kart.isPlayer ? '#ffd23e' : '#e8ecff' });
    text(ctx, kart.finished ? fmtTime(kart.finishTime) : 'DNF', tx + 470, y, { size: 15, color: '#c6cfee', align: 'right' });
    if (G.cup) {
      text(ctx, `+${CUP_POINTS[i]}`, tx + 590, y, { size: 15, color: '#aef4ff', align: 'right' });
      text(ctx, `${G.cup.points[kart.id]}`, tx + tw - 22, y, { size: 16, weight: 900, color: '#ffd23e', align: 'right' });
    } else {
      text(ctx, `${kart.steals}`, tx + tw - 22, y, { size: 15, color: '#c6cfee', align: 'right' });
    }
  });
  const by = ty + 8 * 26 + 48;
  if (G.cup && !cupDone) button(ctx, G, W / 2 - 356, by, 344, 50, `▶  CUP RACE ${G.cup.race + 2}: ${CIRCUITS[(G.cup.startTrack + G.cup.race + 1) % 3].name.toUpperCase()}`, 'next', { size: 17 });
  else button(ctx, G, W / 2 - 356, by, 344, 50, '▶  RACE AGAIN', 'again', { size: 19 });
  button(ctx, G, W / 2 + 12, by, 344, 50, 'MENU', 'menu', { fill: '#3a4470', ink: '#ffffff', size: 19 });
}

export function drawPause(ctx, G, W, H) {
  ctx.fillStyle = 'rgba(8,10,28,0.72)'; ctx.fillRect(0, 0, W, H);
  text(ctx, 'PAUSED', W / 2, 220, { size: 56, weight: 900, align: 'center' });
  text(ctx, 'Drift paints your groove. Ride any groove to boost. Steal theirs.', W / 2, 268, { size: 17, weight: 700, color: '#aef4ff', align: 'center' });
  button(ctx, G, W / 2 - 170, 310, 340, 56, '▶  RESUME', 'resume');
  button(ctx, G, W / 2 - 170, 382, 340, 56, '↻  RESTART RACE', 'restart', { fill: '#3a4470', ink: '#ffffff' });
  button(ctx, G, W / 2 - 170, 454, 340, 56, 'MENU', 'menu', { fill: '#3a4470', ink: '#ffffff' });
  text(ctx, 'W/↑ drive · A D steer · SHIFT drift · SPACE item · P pause · R restart · M mute', W / 2, 560, { size: 14, weight: 700, color: '#aebadd', align: 'center' });
}

export { ITEMS };
