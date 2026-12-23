// paint.js — the world painter. Everything is procedural canvas art: themed
// ground, a kerbed ribbon road, scattered props with long shadows, the
// glowing DRIFTLINE grooves, item boxes, hazards and big readable karts with
// drivers, spoilers and boost flames. Camera rides close behind the player
// so the pack fills the frame.

import { clamp, TAU } from './circuits.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function groundPattern(ctx, G, view) {
  const def = G.track.def;
  ctx.fillStyle = def.ground;
  ctx.fillRect(view.x, view.y, view.w, view.h);
  // Deterministic checker mow / tile / ash patches from world coordinates.
  const cell = 150;
  const x0 = Math.floor(view.x / cell), x1 = Math.ceil((view.x + view.w) / cell);
  const y0 = Math.floor(view.y / cell), y1 = Math.ceil((view.y + view.h) / cell);
  ctx.fillStyle = def.groundAlt;
  for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
    if (((gx + gy) & 1) === 0) ctx.fillRect(gx * cell, gy * cell, cell, cell);
  }
  // Speckle: sand grains / neon reflections / embers, hashed per cell.
  for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) {
    let h = (gx * 374761393 + gy * 668265263) >>> 0;
    for (let i = 0; i < 5; i++) {
      h = (h ^ (h << 13)) >>> 0; h = (h ^ (h >> 17)) >>> 0; h = (h ^ (h << 5)) >>> 0;
      const px = gx * cell + (h % cell), py = gy * cell + ((h >> 8) % cell);
      ctx.globalAlpha = def.id === 'neon' ? 0.5 : 0.35;
      ctx.fillStyle = def.id === 'coast' ? '#fff3d6' : def.id === 'neon' ? (i % 2 ? '#ff2e88' : '#22e6ff') : '#ff7a45';
      ctx.beginPath(); ctx.arc(px, py, def.id === 'coast' ? 2.2 : 2.8, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Water / lava moat glow far beyond the circuit bounds.
  const b = G.track.bounds, pad = 560;
  ctx.strokeStyle = def.water; ctx.lineWidth = 90; ctx.globalAlpha = def.id === 'coast' ? 0.85 : 0.55;
  rr(ctx, b.minX - pad, b.minY - pad, (b.maxX - b.minX) + pad * 2, (b.maxY - b.minY) + pad * 2, 420);
  ctx.stroke(); ctx.globalAlpha = 1;
}

function roadRibbon(ctx, G) {
  const { samples, count } = G.track, def = G.track.def, w = def.width;
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let i = 2; i < count; i += 2) ctx.lineTo(samples[i].x, samples[i].y);
    ctx.closePath();
  };
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // Drop shadow under the whole circuit, then kerbs, then asphalt.
  ctx.save(); ctx.translate(14, 20);
  path(); ctx.strokeStyle = 'rgba(0,0,0,0.28)'; ctx.lineWidth = w + 26; ctx.stroke(); ctx.restore();
  path(); ctx.strokeStyle = def.kerbA; ctx.lineWidth = w + 24; ctx.stroke();
  path(); ctx.strokeStyle = def.kerbB; ctx.lineWidth = w + 24;
  ctx.setLineDash([46, 46]); ctx.lineDashOffset = 23; ctx.stroke(); ctx.setLineDash([]);
  path(); ctx.strokeStyle = def.road; ctx.lineWidth = w; ctx.stroke();
  // Asphalt wear bands.
  path(); ctx.strokeStyle = def.roadAlt; ctx.lineWidth = w * 0.62; ctx.globalAlpha = 0.55; ctx.stroke(); ctx.globalAlpha = 1;
  // Edge lines + centre dashes.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= count; i += 3) {
      const p = samples[i % count];
      const x = p.x - p.ty * side * (w / 2 - 7), y = p.y + p.tx * side * (w / 2 - 7);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = def.line; ctx.lineWidth = 4; ctx.globalAlpha = 0.85; ctx.stroke(); ctx.globalAlpha = 1;
  }
  path(); ctx.strokeStyle = def.line; ctx.lineWidth = 5; ctx.globalAlpha = 0.5;
  ctx.setLineDash([34, 42]); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
  // Start / finish checker band + gantry posts.
  const s0 = samples[0];
  ctx.save(); ctx.translate(s0.x, s0.y); ctx.rotate(s0.ang);
  const cols = 8, rows = 3, cw = w / cols, ch = 13;
  for (let c = 0; c < cols; c++) for (let rI = 0; rI < rows; rI++) {
    ctx.fillStyle = (c + rI) % 2 ? '#14141f' : '#ffffff';
    ctx.fillRect(-ch * rows / 2 + rI * ch, -w / 2 + c * cw, ch, cw);
  }
  ctx.restore();
}

function drawProp(ctx, def, p, time) {
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
  const r = p.r;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(r * 0.35, r * 0.42, r * 0.95, r * 0.5, 0, 0, TAU); ctx.fill();
  switch (p.kind) {
    case 'palm': {
      ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(r * 0.3, -r * 0.5, r * 0.55, -r * 0.95); ctx.stroke();
      ctx.translate(r * 0.55, -r * 0.95);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + Math.sin(time * 1.3 + p.tone * 9) * 0.05;
        ctx.strokeStyle = i % 2 ? '#1f9d63' : '#27b873'; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7 - 6, Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25 + 12);
        ctx.stroke();
      }
      ctx.fillStyle = '#6b4423'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill();
      break;
    }
    case 'umbrella': {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : def.accent;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, (i / 8) * TAU, ((i + 1) / 8) * TAU); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#5a4632'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, TAU); ctx.fill();
      break;
    }
    case 'rock': case 'basalt': {
      ctx.fillStyle = p.kind === 'rock' ? '#9b8f83' : '#33222a';
      ctx.beginPath();
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; const d = r * (0.7 + ((i * 37 + p.tone * 50) % 10) / 22); i ? ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d) : ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d); }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = p.kind === 'rock' ? '#b3a696' : '#4a3038';
      ctx.beginPath(); ctx.arc(-r * 0.2, -r * 0.2, r * 0.42, 0, TAU); ctx.fill();
      break;
    }
    case 'shell': {
      ctx.fillStyle = p.tone > 0.5 ? '#ffb3c7' : '#ffe3ec';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.55, Math.PI, 0); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e58aa5'; ctx.lineWidth = 2.5;
      for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(i * r * 0.24, -r * 0.5); ctx.stroke(); }
      break;
    }
    case 'lantern': {
      ctx.strokeStyle = '#2c2f55'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, r); ctx.lineTo(0, -r * 0.7); ctx.stroke();
      const glow = ctx.createRadialGradient(0, -r * 0.85, 2, 0, -r * 0.85, r * 1.5);
      const col = p.tone > 0.5 ? '255,46,136' : '34,230,255';
      glow.addColorStop(0, `rgba(${col},0.85)`); glow.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, -r * 0.85, r * 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = p.tone > 0.5 ? '#ff2e88' : '#22e6ff';
      ctx.beginPath(); ctx.ellipse(0, -r * 0.85, r * 0.42, r * 0.55, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.ellipse(-r * 0.13, -r, r * 0.13, r * 0.22, 0, 0, TAU); ctx.fill();
      break;
    }
    case 'stall': {
      ctx.fillStyle = '#3a2c50'; rr(ctx, -r, -r * 0.6, r * 2, r * 1.2, 6); ctx.fill();
      for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#ff2e88' : '#ffe9f4'; ctx.fillRect(-r + i * (r * 2 / 6), -r * 0.85, r * 2 / 6, r * 0.5); }
      ctx.fillStyle = '#ffd23e';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(-r * 0.6 + i * r * 0.4, r * 0.25, 5, 0, TAU); ctx.fill(); }
      break;
    }
    case 'sign': {
      ctx.fillStyle = '#141736'; rr(ctx, -r * 1.15, -r * 0.55, r * 2.3, r * 1.1, 8); ctx.fill();
      ctx.strokeStyle = p.tone > 0.5 ? '#22e6ff' : '#ff2e88'; ctx.lineWidth = 3.5;
      ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 14;
      rr(ctx, -r * 1.15, -r * 0.55, r * 2.3, r * 1.1, 8); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff'; ctx.font = `900 ${Math.round(r * 0.62)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(['RAMEN', 'GP!', '夜市', 'DRIFT', 'BAR', '麺'][Math.floor(p.tone * 6) % 6], 0, 2);
      break;
    }
    case 'crate': {
      ctx.fillStyle = '#4a3a63'; rr(ctx, -r * 0.7, -r * 0.7, r * 1.4, r * 1.4, 4); ctx.fill();
      ctx.strokeStyle = '#6a5590'; ctx.lineWidth = 3; rr(ctx, -r * 0.7, -r * 0.7, r * 1.4, r * 1.4, 4); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.7); ctx.lineTo(r * 0.7, r * 0.7); ctx.moveTo(r * 0.7, -r * 0.7); ctx.lineTo(-r * 0.7, r * 0.7); ctx.stroke();
      break;
    }
    case 'ember': case 'vent': {
      const pulse = 0.7 + Math.sin(time * 3 + p.tone * 20) * 0.3;
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.6);
      glow.addColorStop(0, `rgba(255,122,45,${0.8 * pulse})`); glow.addColorStop(1, 'rgba(255,90,31,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, r * 1.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2b1a20'; ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffb02e'; ctx.beginPath(); ctx.arc(0, 0, r * 0.3 * pulse, 0, TAU); ctx.fill();
      break;
    }
    case 'crystal': {
      ctx.fillStyle = '#ff8c5a';
      for (const [ox, s] of [[-0.4, 0.8], [0.1, 1.15], [0.55, 0.65]]) {
        ctx.beginPath(); ctx.moveTo(ox * r, r * 0.5); ctx.lineTo((ox + 0.18) * r, -r * s); ctx.lineTo((ox + 0.4) * r, r * 0.5); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.moveTo(0.1 * r, r * 0.5); ctx.lineTo(0.28 * r, -r * 1.15); ctx.lineTo(0.34 * r, r * 0.5); ctx.closePath(); ctx.fill();
      break;
    }
  }
  ctx.restore();
}

function drawGrooves(ctx, G, view) {
  // The signature: glowing ribbons with a hot white core, fading over ~6s.
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of G.grooves) {
    const age = G.time - s.born;
    if (age > s.life) continue;
    if (s.x < view.x - 60 || s.x > view.x + view.w + 60 || s.y < view.y - 60 || s.y > view.y + view.h + 60) continue;
    const fade = clamp(1 - age / s.life, 0, 1);
    const pulse = 0.82 + Math.sin(G.time * 7 + s.id) * 0.18;
    ctx.globalAlpha = 0.34 * fade * pulse;
    ctx.strokeStyle = s.color; ctx.lineWidth = 21;
    ctx.shadowColor = s.color; ctx.shadowBlur = 16;
    ctx.beginPath(); ctx.moveTo(s.px, s.py); ctx.lineTo(s.x, s.y); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.95 * fade;
    ctx.lineWidth = 7.5;
    ctx.beginPath(); ctx.moveTo(s.px, s.py); ctx.lineTo(s.x, s.y); ctx.stroke();
    ctx.globalAlpha = 0.95 * fade;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(s.px, s.py); ctx.lineTo(s.x, s.y); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawBox(ctx, box, time) {
  const bob = Math.sin(time * 3.2 + box.spin) * 4;
  ctx.save(); ctx.translate(box.x, box.y + bob); ctx.rotate(Math.sin(time * 2 + box.spin) * 0.22);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(3, 20 - bob, 17, 6, 0, 0, TAU); ctx.fill();
  const grad = ctx.createLinearGradient(-18, -18, 18, 18);
  grad.addColorStop(0, '#7df3ff'); grad.addColorStop(0.5, '#3ec6ff'); grad.addColorStop(1, '#c86bff');
  ctx.shadowColor = '#3ec6ff'; ctx.shadowBlur = 16;
  ctx.fillStyle = grad; rr(ctx, -18, -18, 36, 36, 9); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5; rr(ctx, -18, -18, 36, 36, 9); ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('?', 0, 1);
  ctx.restore();
}

function drawHazard(ctx, h, time) {
  ctx.save(); ctx.translate(h.x, h.y);
  if (h.kind === 'banana') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(2, 6, 15, 5, 0, 0, TAU); ctx.fill();
    ctx.rotate(Math.sin(h.born * 7) * 0.6);
    ctx.fillStyle = '#ffd23e';
    for (const a of [-0.9, -0.3, 0.3, 0.9]) {
      ctx.save(); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(7, -13, 15, -17); ctx.quadraticCurveTo(8, -6, 3, 2); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#8a5a33'; ctx.fillRect(-2.5, -3, 5, 7);
  } else { // oil
    const wob = 1 + Math.sin(time * 4 + h.born * 9) * 0.05;
    ctx.fillStyle = 'rgba(18,18,34,0.88)';
    ctx.beginPath(); ctx.ellipse(0, 0, 36 * wob, 27 * wob, h.born, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(120,160,255,0.35)';
    ctx.beginPath(); ctx.ellipse(-11, -8, 15, 7, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,120,220,0.28)';
    ctx.beginPath(); ctx.ellipse(13, 8, 12, 6, 0.4, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawShot(ctx, s) {
  ctx.save(); ctx.translate(s.x, s.y);
  if (s.kind === 'coconut') {
    const h = Math.sin(clamp((s.fuse / 1.05), 0, 1) * Math.PI) * 46;
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(0, 8, 13, 5, 0, 0, TAU); ctx.fill();
    ctx.translate(0, -h);
    ctx.fillStyle = '#6b4423'; ctx.beginPath(); ctx.arc(0, 0, 14, 0, TAU); ctx.fill();
    ctx.fillStyle = '#8a5a33'; ctx.beginPath(); ctx.arc(-4, -4, 8, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ffb02e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.quadraticCurveTo(6, -20, 11, -18); ctx.stroke();
    ctx.fillStyle = '#ffd23e'; ctx.beginPath(); ctx.arc(12, -18, 4, 0, TAU); ctx.fill();
  } else {
    ctx.rotate(s.ang);
    ctx.shadowColor = '#ff9a3e'; ctx.shadowBlur = 14;
    ctx.fillStyle = '#e63b2e'; rr(ctx, -16, -8, 34, 16, 8); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff'; rr(ctx, 4, -8, 8, 16, 3); ctx.fill();
    ctx.fillStyle = '#2b2d5c';
    ctx.beginPath(); ctx.moveTo(-14, -8); ctx.lineTo(-24, -16); ctx.lineTo(-20, -4); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-14, 8); ctx.lineTo(-24, 16); ctx.lineTo(-20, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.moveTo(-16, -5); ctx.lineTo(-30 - Math.random() * 12, 0); ctx.lineTo(-16, 5); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function drawKart(ctx, kart, time, opts = {}) {
  const hop = kart.hopT > 0 ? Math.sin((0.62 - kart.hopT) / 0.62 * Math.PI) : 0;
  const shrink = kart.shrinkT > 0 ? 0.62 : 1;
  const scale = (opts.scale ?? 1) * shrink * (1 + hop * 0.22);
  ctx.save(); ctx.translate(kart.x, kart.y);
  // Ground shadow (stays put while the kart hops).
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath(); ctx.ellipse(7, 11, 30 * shrink * (1 - hop * 0.35), 17 * shrink * (1 - hop * 0.35), kart.ang, 0, TAU); ctx.fill();
  ctx.rotate(kart.ang); ctx.scale(scale, scale);
  if (kart.ghostT > 0) ctx.globalAlpha = 0.45 + Math.sin(time * 9) * 0.12;
  // Boost flames.
  if (kart.boostT > 0 || kart.grooveBoostT > 0) {
    const fl = 30 + Math.random() * 22 + (kart.boostPower || 0.6) * 16;
    for (const oy of [-9, 9]) {
      const grad = ctx.createLinearGradient(-24, oy, -24 - fl, oy);
      grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.35, kart.grooveBoostT > 0 ? kart.paint : '#ffb02e'); grad.addColorStop(1, 'rgba(255,90,31,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.moveTo(-24, oy - 6); ctx.lineTo(-24 - fl, oy); ctx.lineTo(-24, oy + 6); ctx.closePath(); ctx.fill();
    }
  }
  // Wheels with steering on the fronts.
  const wheel = (x, y, steer) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(steer);
    ctx.fillStyle = '#17171f'; rr(ctx, -9, -5.5, 18, 11, 4); ctx.fill();
    ctx.fillStyle = '#3a3f55'; rr(ctx, -9, -5.5, 18, 4, 3); ctx.fill();
    ctx.fillStyle = '#cfd6ee'; ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, TAU); ctx.fill();
    ctx.restore();
  };
  wheel(17, -17, kart.steerVis * 0.5); wheel(17, 17, kart.steerVis * 0.5);
  wheel(-16, -18, 0); wheel(-16, 18, 0);
  // Body: nose cone, side pods, cockpit, spoiler.
  const body = ctx.createLinearGradient(0, -19, 0, 19);
  body.addColorStop(0, kart.paint); body.addColorStop(0.55, kart.paint); body.addColorStop(1, shade(kart.paint, -38));
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(30, 0); ctx.quadraticCurveTo(26, -13, 12, -15); ctx.lineTo(-14, -17);
  ctx.quadraticCurveTo(-26, -15, -26, -6); ctx.lineTo(-26, 6); ctx.quadraticCurveTo(-26, 15, -14, 17);
  ctx.lineTo(12, 15); ctx.quadraticCurveTo(26, 13, 30, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = kart.accent; // racing stripe
  ctx.beginPath(); ctx.moveTo(29, -4.5); ctx.lineTo(-6, -4.5); ctx.lineTo(-6, 4.5); ctx.lineTo(29, 4.5);
  ctx.quadraticCurveTo(31, 0, 29, -4.5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(kart.paint, -55); // side pods
  rr(ctx, -12, -20, 22, 7, 3.5); ctx.fill(); rr(ctx, -12, 13, 22, 7, 3.5); ctx.fill();
  ctx.fillStyle = '#23233a'; // cockpit tub
  ctx.beginPath(); ctx.ellipse(-4, 0, 13, 10.5, 0, 0, TAU); ctx.fill();
  // Driver: suit shoulders + helmet with visor, leaning into the drift.
  ctx.save(); ctx.translate(-4, kart.drifting ? kart.driftDir * 3 : 0);
  ctx.fillStyle = kart.accent; ctx.beginPath(); ctx.ellipse(-2, 0, 8.5, 9.5, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = kart.paint; ctx.beginPath(); ctx.arc(2, 0, 8.6, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.fillStyle = kart.accent; ctx.fillRect(-6, -2.6, 15, 5.2); // helmet stripe
  ctx.fillStyle = '#141c33'; // visor
  ctx.beginPath(); ctx.ellipse(7.5, 0, 4.2, 6.4, 0, -1.25, 1.25); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.ellipse(9, -2.6, 1.6, 2.6, 0.4, 0, TAU); ctx.fill();
  ctx.restore();
  // Spoiler + exhausts.
  ctx.fillStyle = shade(kart.paint, -30); rr(ctx, -31, -19, 7, 38, 3); ctx.fill();
  ctx.fillStyle = kart.accent; rr(ctx, -31, -19, 7, 38, 3); ctx.globalAlpha *= 0.35; ctx.fill(); ctx.globalAlpha = kart.ghostT > 0 ? 0.5 : 1;
  ctx.fillStyle = '#9aa3c0';
  ctx.beginPath(); ctx.arc(-27, -9, 3.6, 0, TAU); ctx.arc(-27, 9, 3.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2b2d3a';
  ctx.beginPath(); ctx.arc(-27, -9, 2, 0, TAU); ctx.arc(-27, 9, 2, 0, TAU); ctx.fill();
  // Drift sparks at the rear wheels, tier-coloured.
  if (kart.drifting && kart.driftTier > 0) {
    ctx.fillStyle = ['#fff', '#3ec6ff', '#ffb02e', '#c86bff'][kart.driftTier];
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10;
    for (const oy of [-18, 18]) { ctx.beginPath(); ctx.arc(-20 + Math.random() * 6, oy, 3.6, 0, TAU); ctx.fill(); }
    ctx.shadowBlur = 0;
  }
  ctx.restore();
  // Shield bubble + magnet ring (unrotated).
  if (kart.shieldT > 0) {
    ctx.save(); ctx.translate(kart.x, kart.y);
    ctx.strokeStyle = 'rgba(255,224,102,0.9)'; ctx.lineWidth = 3;
    ctx.shadowColor = '#ffe066'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(0, 0, 40 + Math.sin(time * 6) * 2.5, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,224,102,0.13)'; ctx.fill();
    ctx.restore();
  }
  if (kart.magnetT > 0) {
    ctx.save(); ctx.translate(kart.x, kart.y); ctx.rotate(time * 2.4);
    ctx.strokeStyle = 'rgba(200,107,255,0.8)'; ctx.lineWidth = 3; ctx.setLineDash([10, 9]);
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    ctx.restore();
  }
  if (kart.inkT > 0 && !kart.isPlayer) {
    ctx.save(); ctx.translate(kart.x, kart.y - 34);
    ctx.fillStyle = '#23233a'; ctx.beginPath(); ctx.ellipse(0, 0, 15, 10, 0.3, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(9, 5, 7, 5, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
}

export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

export function paintWorld(ctx, G, W, H) {
  const def = G.track.def;
  const cam = G.camera;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  const view = { x: cam.x - W / 2 / cam.zoom - 80, y: cam.y - H / 2 / cam.zoom - 80, w: W / cam.zoom + 160, h: H / cam.zoom + 160 };
  groundPattern(ctx, G, view);
  for (const p of G.props) {
    if (p.x < view.x - 90 || p.x > view.x + view.w + 90 || p.y < view.y - 90 || p.y > view.y + view.h + 90) continue;
    drawProp(ctx, def, p, G.time);
  }
  roadRibbon(ctx, G);
  drawGrooves(ctx, G, view);
  for (const box of G.boxes) if (box.taken <= 0) drawBox(ctx, box, G.time);
  for (const h of G.hazards) drawHazard(ctx, h, G.time);
  const sorted = [...G.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, G.time);
  for (const s of G.shots) drawShot(ctx, s);
  // Particles.
  for (const p of G.particles) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = a * 0.9;
    ctx.fillStyle = p.color;
    if (p.glow) { ctx.shadowColor = p.color; ctx.shadowBlur = 9; }
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, TAU); ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;
  // Name plates for rivals near the camera (race only — grid/results stay clean).
  ctx.font = '800 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  for (const kart of G.phase === 'race' ? G.karts : []) {
    if (kart.isPlayer) continue;
    if (Math.hypot(kart.x - cam.x, kart.y - cam.y) > 560) continue;
    const label = `${kart.place}. ${kart.name}`;
    const w = ctx.measureText(label).width + 16;
    ctx.fillStyle = 'rgba(10,12,28,0.62)'; rr(ctx, kart.x - w / 2, kart.y - 58, w, 20, 10); ctx.fill();
    ctx.fillStyle = kart.paint; ctx.beginPath(); ctx.arc(kart.x - w / 2 + 11, kart.y - 48, 4.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'middle';
    ctx.fillText(label, kart.x + 5, kart.y - 47.5);
  }
  // Player marker chevron.
  const pl = G.player;
  if (pl && G.phase === 'race') {
    const bob = Math.sin(G.time * 5) * 3;
    ctx.fillStyle = '#ffd23e'; ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pl.x - 11, pl.y - 66 + bob); ctx.lineTo(pl.x + 11, pl.y - 66 + bob); ctx.lineTo(pl.x, pl.y - 50 + bob);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  // Theme lighting: dusk/night grade + vignette, screen space.
  const grade = ctx.createLinearGradient(0, 0, 0, H);
  if (def.id === 'neon') { grade.addColorStop(0, 'rgba(20,16,64,0.20)'); grade.addColorStop(1, 'rgba(255,46,136,0.08)'); }
  else if (def.id === 'volcano') { grade.addColorStop(0, 'rgba(59,29,78,0.22)'); grade.addColorStop(1, 'rgba(255,122,45,0.14)'); }
  else { grade.addColorStop(0, 'rgba(255,246,200,0.10)'); grade.addColorStop(1, 'rgba(47,179,201,0.08)'); }
  ctx.fillStyle = grade; ctx.fillRect(0, 0, W, H);
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(4,6,18,0.42)');
  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
  if (G.flash > 0) { ctx.fillStyle = `rgba(190,230,255,${clamp(G.flash, 0, 0.5)})`; ctx.fillRect(0, 0, W, H); }
}
