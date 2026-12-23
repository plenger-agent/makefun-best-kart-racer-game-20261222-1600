// render.js — all of the artwork is procedural canvas drawing: themed
// ground with a checker mow, a kerbed ribbon of road, scattered props
// with soft shadows, the glowing groove ribbons, item boxes, traps and
// big readable karts complete with drivers, spoilers and boost flames.
// The camera rides close behind the player so the pack fills the frame
// and the groove line reads at thumbnail size.

import { clampTo, FULL_TURN } from './tracks.js';

export function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Lighten (positive amount) or darken a #rrggbb colour. */
export function tintShift(hex, amount) {
  const packed = parseInt(hex.slice(1), 16);
  const r = clampTo((packed >> 16) + amount, 0, 255);
  const g = clampTo(((packed >> 8) & 255) + amount, 0, 255);
  const b = clampTo((packed & 255) + amount, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function paintGround(ctx, G, view) {
  const def = G.track.definition;
  ctx.fillStyle = def.ground;
  ctx.fillRect(view.x, view.y, view.w, view.h);

  // Checker patches keyed to world coordinates, so they stay put while
  // the camera moves.
  const cell = 150;
  const colFrom = Math.floor(view.x / cell);
  const colTo = Math.ceil((view.x + view.w) / cell);
  const rowFrom = Math.floor(view.y / cell);
  const rowTo = Math.ceil((view.y + view.h) / cell);
  ctx.fillStyle = def.groundCheck;
  for (let gx = colFrom; gx <= colTo; gx++) {
    for (let gy = rowFrom; gy <= rowTo; gy++) {
      if (((gx + gy) & 1) === 0) ctx.fillRect(gx * cell, gy * cell, cell, cell);
    }
  }

  // Speckle: sand grains on the coast, neon reflections in the market,
  // drifting embers on the volcano. Hashed per cell, so it never swims.
  for (let gx = colFrom; gx <= colTo; gx++) {
    for (let gy = rowFrom; gy <= rowTo; gy++) {
      let hash = (gx * 374761393 + gy * 668265263) >>> 0;
      for (let i = 0; i < 5; i++) {
        hash = (hash ^ (hash << 13)) >>> 0;
        hash = (hash ^ (hash >> 17)) >>> 0;
        hash = (hash ^ (hash << 5)) >>> 0;
        const px = gx * cell + (hash % cell);
        const py = gy * cell + ((hash >> 8) % cell);
        ctx.globalAlpha = def.id === 'neon' ? 0.5 : 0.35;
        ctx.fillStyle = def.id === 'coast' ? '#fff3d6'
          : def.id === 'neon' ? (i % 2 ? '#ff2e88' : '#22e6ff')
          : '#ff7a45';
        ctx.beginPath();
        ctx.arc(px, py, def.id === 'coast' ? 2.2 : 2.8, 0, FULL_TURN);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;

  // A glowing moat ring far outside the circuit: sea, city dark, lava.
  const b = G.track.bounds;
  const pad = 560;
  ctx.strokeStyle = def.moat;
  ctx.lineWidth = 90;
  ctx.globalAlpha = def.id === 'coast' ? 0.85 : 0.55;
  roundedRect(ctx, b.minX - pad, b.minY - pad, (b.maxX - b.minX) + pad * 2, (b.maxY - b.minY) + pad * 2, 420);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function paintRoad(ctx, G) {
  const { samples, sampleCount } = G.track;
  const def = G.track.definition;
  const width = def.roadWidth;
  const centreline = () => {
    ctx.beginPath();
    ctx.moveTo(samples[0].x, samples[0].y);
    for (let i = 2; i < sampleCount; i += 2) ctx.lineTo(samples[i].x, samples[i].y);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Cast shadow, then kerbs (alternating via dash), then tarmac.
  ctx.save();
  ctx.translate(14, 20);
  centreline();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = width + 26;
  ctx.stroke();
  ctx.restore();

  centreline();
  ctx.strokeStyle = def.kerbA;
  ctx.lineWidth = width + 24;
  ctx.stroke();
  centreline();
  ctx.strokeStyle = def.kerbB;
  ctx.lineWidth = width + 24;
  ctx.setLineDash([46, 46]);
  ctx.lineDashOffset = 23;
  ctx.stroke();
  ctx.setLineDash([]);

  centreline();
  ctx.strokeStyle = def.tarmac;
  ctx.lineWidth = width;
  ctx.stroke();
  centreline();
  ctx.strokeStyle = def.tarmacWorn;
  ctx.lineWidth = width * 0.62;
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Edge lines hugging both kerbs.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= sampleCount; i += 3) {
      const p = samples[i % sampleCount];
      const x = p.x - p.dirY * side * (width / 2 - 7);
      const y = p.y + p.dirX * side * (width / 2 - 7);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = def.paintLine;
    ctx.lineWidth = 4;
    ctx.globalAlpha = 0.85;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Dashed centre line.
  centreline();
  ctx.strokeStyle = def.paintLine;
  ctx.lineWidth = 5;
  ctx.globalAlpha = 0.5;
  ctx.setLineDash([34, 42]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // Chequered start band.
  const start = samples[0];
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.heading);
  const columns = 8;
  const rows = 3;
  const cellW = width / columns;
  const cellH = 13;
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = (c + r) % 2 ? '#14141f' : '#ffffff';
      ctx.fillRect(-cellH * rows / 2 + r * cellH, -width / 2 + c * cellW, cellH, cellW);
    }
  }
  ctx.restore();
}

function paintProp(ctx, def, prop, clock) {
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.rotate(prop.rotation);
  const r = prop.radius;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(r * 0.35, r * 0.42, r * 0.95, r * 0.5, 0, 0, FULL_TURN);
  ctx.fill();

  switch (prop.kind) {
    case 'palm': {
      ctx.strokeStyle = '#8a5a33';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(r * 0.3, -r * 0.5, r * 0.55, -r * 0.95);
      ctx.stroke();
      ctx.translate(r * 0.55, -r * 0.95);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * FULL_TURN + Math.sin(clock * 1.3 + prop.variant * 9) * 0.05;
        ctx.strokeStyle = i % 2 ? '#1f9d63' : '#27b873';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(
          Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7 - 6,
          Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25 + 12,
        );
        ctx.stroke();
      }
      ctx.fillStyle = '#6b4423';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    case 'parasol': {
      for (let i = 0; i < 8; i++) {
        ctx.fillStyle = i % 2 ? '#ffffff' : def.accent;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, (i / 8) * FULL_TURN, ((i + 1) / 8) * FULL_TURN);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = '#5a4632';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    case 'boulder':
    case 'basalt': {
      ctx.fillStyle = prop.kind === 'boulder' ? '#9b8f83' : '#33222a';
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * FULL_TURN;
        const d = r * (0.7 + ((i * 37 + prop.variant * 50) % 10) / 22);
        if (i) ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
        else ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = prop.kind === 'boulder' ? '#b3a696' : '#4a3038';
      ctx.beginPath();
      ctx.arc(-r * 0.2, -r * 0.2, r * 0.42, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    case 'shell': {
      ctx.fillStyle = prop.variant > 0.5 ? '#ffb3c7' : '#ffe3ec';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.55, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e58aa5';
      ctx.lineWidth = 2.5;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(i * r * 0.24, -r * 0.5);
        ctx.stroke();
      }
      break;
    }
    case 'lantern': {
      ctx.strokeStyle = '#2c2f55';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, r);
      ctx.lineTo(0, -r * 0.7);
      ctx.stroke();
      const rgb = prop.variant > 0.5 ? '255,46,136' : '34,230,255';
      const halo = ctx.createRadialGradient(0, -r * 0.85, 2, 0, -r * 0.85, r * 1.5);
      halo.addColorStop(0, `rgba(${rgb},0.85)`);
      halo.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, -r * 0.85, r * 1.5, 0, FULL_TURN);
      ctx.fill();
      ctx.fillStyle = prop.variant > 0.5 ? '#ff2e88' : '#22e6ff';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.85, r * 0.42, r * 0.55, 0, 0, FULL_TURN);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.13, -r, r * 0.13, r * 0.22, 0, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    case 'stall': {
      ctx.fillStyle = '#3a2c50';
      roundedRect(ctx, -r, -r * 0.6, r * 2, r * 1.2, 6);
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        ctx.fillStyle = i % 2 ? '#ff2e88' : '#ffe9f4';
        ctx.fillRect(-r + i * (r * 2 / 6), -r * 0.85, r * 2 / 6, r * 0.5);
      }
      ctx.fillStyle = '#ffd23e';
      for (let i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.arc(-r * 0.6 + i * r * 0.4, r * 0.25, 5, 0, FULL_TURN);
        ctx.fill();
      }
      break;
    }
    case 'neonsign': {
      ctx.fillStyle = '#141736';
      roundedRect(ctx, -r * 1.15, -r * 0.55, r * 2.3, r * 1.1, 8);
      ctx.fill();
      ctx.strokeStyle = prop.variant > 0.5 ? '#22e6ff' : '#ff2e88';
      ctx.lineWidth = 3.5;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 14;
      roundedRect(ctx, -r * 1.15, -r * 0.55, r * 2.3, r * 1.1, 8);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 ${Math.round(r * 0.62)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const words = ['RAMEN', 'GP!', '夜市', 'DRIFT', 'BAR', '麺'];
      ctx.fillText(words[Math.floor(prop.variant * 6) % 6], 0, 2);
      break;
    }
    case 'crate': {
      ctx.fillStyle = '#4a3a63';
      roundedRect(ctx, -r * 0.7, -r * 0.7, r * 1.4, r * 1.4, 4);
      ctx.fill();
      ctx.strokeStyle = '#6a5590';
      ctx.lineWidth = 3;
      roundedRect(ctx, -r * 0.7, -r * 0.7, r * 1.4, r * 1.4, 4);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, -r * 0.7);
      ctx.lineTo(r * 0.7, r * 0.7);
      ctx.moveTo(r * 0.7, -r * 0.7);
      ctx.lineTo(-r * 0.7, r * 0.7);
      ctx.stroke();
      break;
    }
    case 'embervent': {
      const pulse = 0.7 + Math.sin(clock * 3 + prop.variant * 20) * 0.3;
      const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.6);
      halo.addColorStop(0, `rgba(255,122,45,${0.8 * pulse})`);
      halo.addColorStop(1, 'rgba(255,90,31,0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.6, 0, FULL_TURN);
      ctx.fill();
      ctx.fillStyle = '#2b1a20';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.6, 0, FULL_TURN);
      ctx.fill();
      ctx.fillStyle = '#ffb02e';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.3 * pulse, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    case 'crystal': {
      ctx.fillStyle = '#ff8c5a';
      for (const [offsetX, height] of [[-0.4, 0.8], [0.1, 1.15], [0.55, 0.65]]) {
        ctx.beginPath();
        ctx.moveTo(offsetX * r, r * 0.5);
        ctx.lineTo((offsetX + 0.18) * r, -r * height);
        ctx.lineTo((offsetX + 0.4) * r, r * 0.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath();
      ctx.moveTo(0.1 * r, r * 0.5);
      ctx.lineTo(0.28 * r, -r * 1.15);
      ctx.lineTo(0.34 * r, r * 0.5);
      ctx.closePath();
      ctx.fill();
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

/**
 * The signature visual: each groove segment is a fat glowing ribbon in
 * the painter's livery with a white-hot core, pulsing gently and
 * fading out across its six-second life.
 */
function paintGrooves(ctx, G, view) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const seg of G.grooves) {
    const age = G.clock - seg.bornAt;
    if (age > seg.ttl) continue;
    if (seg.x < view.x - 70 || seg.x > view.x + view.w + 70
      || seg.y < view.y - 70 || seg.y > view.y + view.h + 70) continue;
    const remaining = clampTo(1 - age / seg.ttl, 0, 1);
    const pulse = 0.85 + Math.sin(G.clock * 7 + seg.seq) * 0.15;

    // Outer halo.
    ctx.globalAlpha = 0.38 * remaining * pulse;
    ctx.strokeStyle = seg.tint;
    ctx.lineWidth = 27;
    ctx.shadowColor = seg.tint;
    ctx.shadowBlur = 20;
    ctx.beginPath();
    ctx.moveTo(seg.fromX, seg.fromY);
    ctx.lineTo(seg.x, seg.y);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Saturated body.
    ctx.globalAlpha = 0.97 * remaining;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(seg.fromX, seg.fromY);
    ctx.lineTo(seg.x, seg.y);
    ctx.stroke();

    // White-hot core.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(seg.fromX, seg.fromY);
    ctx.lineTo(seg.x, seg.y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function paintItemBox(ctx, box, clock) {
  const bob = Math.sin(clock * 3.2 + box.phase) * 4;
  ctx.save();
  ctx.translate(box.x, box.y + bob);
  ctx.rotate(Math.sin(clock * 2 + box.phase) * 0.22);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(3, 20 - bob, 17, 6, 0, 0, FULL_TURN);
  ctx.fill();
  const sheen = ctx.createLinearGradient(-18, -18, 18, 18);
  sheen.addColorStop(0, '#7df3ff');
  sheen.addColorStop(0.5, '#3ec6ff');
  sheen.addColorStop(1, '#c86bff');
  ctx.shadowColor = '#3ec6ff';
  ctx.shadowBlur = 16;
  ctx.fillStyle = sheen;
  roundedRect(ctx, -18, -18, 36, 36, 9);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2.5;
  roundedRect(ctx, -18, -18, 36, 36, 9);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, 1);
  ctx.restore();
}

function paintTrap(ctx, trap, clock) {
  ctx.save();
  ctx.translate(trap.x, trap.y);
  if (trap.kind === 'banana') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(2, 6, 15, 5, 0, 0, FULL_TURN);
    ctx.fill();
    ctx.rotate(Math.sin(trap.bornAt * 7) * 0.6);
    ctx.fillStyle = '#ffd23e';
    for (const tilt of [-0.9, -0.3, 0.3, 0.9]) {
      ctx.save();
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(7, -13, 15, -17);
      ctx.quadraticCurveTo(8, -6, 3, 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-2.5, -3, 5, 7);
  } else {
    const wobble = 1 + Math.sin(clock * 4 + trap.bornAt * 9) * 0.05;
    ctx.fillStyle = 'rgba(18,18,34,0.88)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 36 * wobble, 27 * wobble, trap.bornAt, 0, FULL_TURN);
    ctx.fill();
    ctx.fillStyle = 'rgba(120,160,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-11, -8, 15, 7, -0.5, 0, FULL_TURN);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,120,220,0.28)';
    ctx.beginPath();
    ctx.ellipse(13, 8, 12, 6, 0.4, 0, FULL_TURN);
    ctx.fill();
  }
  ctx.restore();
}

function paintProjectile(ctx, shot) {
  ctx.save();
  ctx.translate(shot.x, shot.y);
  if (shot.kind === 'coconut') {
    const arcHeight = Math.sin(clampTo(shot.fuseFor / 1.05, 0, 1) * Math.PI) * 46;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 13, 5, 0, 0, FULL_TURN);
    ctx.fill();
    ctx.translate(0, -arcHeight);
    ctx.fillStyle = '#6b4423';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, FULL_TURN);
    ctx.fill();
    ctx.fillStyle = '#8a5a33';
    ctx.beginPath();
    ctx.arc(-4, -4, 8, 0, FULL_TURN);
    ctx.fill();
    ctx.strokeStyle = '#ffb02e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.quadraticCurveTo(6, -20, 11, -18);
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.arc(12, -18, 4, 0, FULL_TURN);
    ctx.fill();
  } else {
    ctx.rotate(shot.heading);
    ctx.shadowColor = '#ff9a3e';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#e63b2e';
    roundedRect(ctx, -16, -8, 34, 16, 8);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    roundedRect(ctx, 4, -8, 8, 16, 3);
    ctx.fill();
    ctx.fillStyle = '#2b2d5c';
    ctx.beginPath();
    ctx.moveTo(-14, -8); ctx.lineTo(-24, -16); ctx.lineTo(-20, -4);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-14, 8); ctx.lineTo(-24, 16); ctx.lineTo(-20, 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath();
    ctx.moveTo(-16, -5);
    ctx.lineTo(-30 - Math.random() * 12, 0);
    ctx.lineTo(-16, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function paintKart(ctx, kart, clock, opts = {}) {
  const hopLift = kart.hopFor > 0 ? Math.sin((0.62 - kart.hopFor) / 0.62 * Math.PI) : 0;
  const shrinkScale = kart.shrinkFor > 0 ? 0.62 : 1;
  const scale = (opts.scale ?? 1) * shrinkScale * (1 + hopLift * 0.22);

  ctx.save();
  ctx.translate(kart.x, kart.y);
  // Ground shadow stays planted while the kart hops.
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(7, 11, 30 * shrinkScale * (1 - hopLift * 0.35), 17 * shrinkScale * (1 - hopLift * 0.35), kart.heading, 0, FULL_TURN);
  ctx.fill();

  ctx.rotate(kart.heading);
  ctx.scale(scale, scale);
  if (kart.ghostFor > 0) ctx.globalAlpha = 0.45 + Math.sin(clock * 9) * 0.12;

  // Boost flames from both exhausts; groove boost burns in livery colour.
  if (kart.boostFor > 0 || kart.grooveBoostFor > 0) {
    const flameLength = 32 + Math.random() * 24 + (kart.boostStrength || 0.6) * 16;
    for (const offsetY of [-9, 9]) {
      const flame = ctx.createLinearGradient(-24, offsetY, -24 - flameLength, offsetY);
      flame.addColorStop(0, '#ffffff');
      flame.addColorStop(0.35, kart.grooveBoostFor > 0 ? kart.livery : '#ffb02e');
      flame.addColorStop(1, 'rgba(255,90,31,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-24, offsetY - 6);
      ctx.lineTo(-24 - flameLength, offsetY);
      ctx.lineTo(-24, offsetY + 6);
      ctx.closePath();
      ctx.fill();
    }
  }

  const paintWheel = (x, y, steerAngle) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steerAngle);
    ctx.fillStyle = '#17171f';
    roundedRect(ctx, -9, -5.5, 18, 11, 4);
    ctx.fill();
    ctx.fillStyle = '#3a3f55';
    roundedRect(ctx, -9, -5.5, 18, 4, 3);
    ctx.fill();
    ctx.fillStyle = '#cfd6ee';
    ctx.beginPath();
    ctx.arc(0, 0, 3.4, 0, FULL_TURN);
    ctx.fill();
    ctx.restore();
  };
  paintWheel(17, -17, kart.steerShown * 0.5);
  paintWheel(17, 17, kart.steerShown * 0.5);
  paintWheel(-16, -18, 0);
  paintWheel(-16, 18, 0);

  // Body shell with a shaded lower flank.
  const shell = ctx.createLinearGradient(0, -19, 0, 19);
  shell.addColorStop(0, kart.livery);
  shell.addColorStop(0.55, kart.livery);
  shell.addColorStop(1, tintShift(kart.livery, -38));
  ctx.fillStyle = shell;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(26, -13, 12, -15);
  ctx.lineTo(-14, -17);
  ctx.quadraticCurveTo(-26, -15, -26, -6);
  ctx.lineTo(-26, 6);
  ctx.quadraticCurveTo(-26, 15, -14, 17);
  ctx.lineTo(12, 15);
  ctx.quadraticCurveTo(26, 13, 30, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Centre racing stripe in the trim colour.
  ctx.fillStyle = kart.trim;
  ctx.beginPath();
  ctx.moveTo(29, -4.5);
  ctx.lineTo(-6, -4.5);
  ctx.lineTo(-6, 4.5);
  ctx.lineTo(29, 4.5);
  ctx.quadraticCurveTo(31, 0, 29, -4.5);
  ctx.closePath();
  ctx.fill();

  // Side pods and cockpit tub.
  ctx.fillStyle = tintShift(kart.livery, -55);
  roundedRect(ctx, -12, -20, 22, 7, 3.5);
  ctx.fill();
  roundedRect(ctx, -12, 13, 22, 7, 3.5);
  ctx.fill();
  ctx.fillStyle = '#23233a';
  ctx.beginPath();
  ctx.ellipse(-4, 0, 13, 10.5, 0, 0, FULL_TURN);
  ctx.fill();

  // Driver: shoulders, helmet with stripe and visor, leaning in drifts.
  ctx.save();
  ctx.translate(-4, kart.drifting ? kart.driftSide * 3 : 0);
  ctx.fillStyle = kart.trim;
  ctx.beginPath();
  ctx.ellipse(-2, 0, 8.5, 9.5, 0, 0, FULL_TURN);
  ctx.fill();
  ctx.fillStyle = kart.livery;
  ctx.beginPath();
  ctx.arc(2, 0, 8.6, 0, FULL_TURN);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = kart.trim;
  ctx.fillRect(-6, -2.6, 15, 5.2);
  ctx.fillStyle = '#141c33';
  ctx.beginPath();
  ctx.ellipse(7.5, 0, 4.2, 6.4, 0, -1.25, 1.25);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(9, -2.6, 1.6, 2.6, 0.4, 0, FULL_TURN);
  ctx.fill();
  ctx.restore();

  // Rear wing and exhaust tips.
  ctx.fillStyle = tintShift(kart.livery, -30);
  roundedRect(ctx, -31, -19, 7, 38, 3);
  ctx.fill();
  ctx.fillStyle = kart.trim;
  ctx.globalAlpha *= 0.35;
  roundedRect(ctx, -31, -19, 7, 38, 3);
  ctx.fill();
  ctx.globalAlpha = kart.ghostFor > 0 ? 0.5 : 1;
  ctx.fillStyle = '#9aa3c0';
  ctx.beginPath();
  ctx.arc(-27, -9, 3.6, 0, FULL_TURN);
  ctx.arc(-27, 9, 3.6, 0, FULL_TURN);
  ctx.fill();
  ctx.fillStyle = '#2b2d3a';
  ctx.beginPath();
  ctx.arc(-27, -9, 2, 0, FULL_TURN);
  ctx.arc(-27, 9, 2, 0, FULL_TURN);
  ctx.fill();

  // Tier-coloured sparks at the rear tyres while a drift charges.
  if (kart.drifting && kart.driftTier > 0) {
    ctx.fillStyle = ['#ffffff', '#3ec6ff', '#ffb02e', '#c86bff'][kart.driftTier];
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = 10;
    for (const offsetY of [-18, 18]) {
      ctx.beginPath();
      ctx.arc(-20 + Math.random() * 6, offsetY, 3.6, 0, FULL_TURN);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
  }
  ctx.restore();

  // Status rings, drawn unrotated around the kart.
  if (kart.shieldFor > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.strokeStyle = 'rgba(255,224,102,0.9)';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#ffe066';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(0, 0, 40 + Math.sin(clock * 6) * 2.5, 0, FULL_TURN);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,224,102,0.13)';
    ctx.fill();
    ctx.restore();
  }
  if (kart.magnetFor > 0) {
    ctx.save();
    ctx.translate(kart.x, kart.y);
    ctx.rotate(clock * 2.4);
    ctx.strokeStyle = 'rgba(200,107,255,0.8)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 9]);
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, FULL_TURN);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
  if (kart.inkFor > 0 && !kart.human) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 34);
    ctx.fillStyle = '#23233a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 10, 0.3, 0, FULL_TURN);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(9, 5, 7, 5, 0, 0, FULL_TURN);
    ctx.fill();
    ctx.restore();
  }
}

export function paintScene(ctx, G, W, H) {
  const def = G.track.definition;
  const cam = G.camera;
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);
  const view = {
    x: cam.x - W / 2 / cam.zoom - 80,
    y: cam.y - H / 2 / cam.zoom - 80,
    w: W / cam.zoom + 160,
    h: H / cam.zoom + 160,
  };

  paintGround(ctx, G, view);
  for (const prop of G.props) {
    if (prop.x < view.x - 90 || prop.x > view.x + view.w + 90
      || prop.y < view.y - 90 || prop.y > view.y + view.h + 90) continue;
    paintProp(ctx, def, prop, G.clock);
  }
  paintRoad(ctx, G);
  paintGrooves(ctx, G, view);
  for (const box of G.boxes) {
    if (box.respawnIn <= 0) paintItemBox(ctx, box, G.clock);
  }
  for (const trap of G.hazards) paintTrap(ctx, trap, G.clock);

  const byDepth = [...G.karts].sort((a, b) => a.y - b.y);
  for (const kart of byDepth) paintKart(ctx, kart, G.clock);
  for (const shot of G.projectiles) paintProjectile(ctx, shot);

  for (const p of G.sparks) {
    const fade = clampTo(p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = fade * 0.9;
    ctx.fillStyle = p.tint;
    if (p.glowing) {
      ctx.shadowColor = p.tint;
      ctx.shadowBlur = 9;
    }
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius * (1.6 - fade * 0.6), 0, FULL_TURN);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.globalAlpha = 1;

  // Rival name plates during the race (the grid and podium stay clean).
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  if (G.phase === 'race') {
    for (const kart of G.karts) {
      if (kart.human) continue;
      if (Math.hypot(kart.x - cam.x, kart.y - cam.y) > 560) continue;
      const label = `${kart.place}. ${kart.name}`;
      const plateWidth = ctx.measureText(label).width + 16;
      ctx.fillStyle = 'rgba(10,12,28,0.62)';
      roundedRect(ctx, kart.x - plateWidth / 2, kart.y - 58, plateWidth, 20, 10);
      ctx.fill();
      ctx.fillStyle = kart.livery;
      ctx.beginPath();
      ctx.arc(kart.x - plateWidth / 2 + 11, kart.y - 48, 4.5, 0, FULL_TURN);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, kart.x + 5, kart.y - 47.5);
    }
  }

  // Bobbing chevron over the player's kart.
  const player = G.player;
  if (player && G.phase === 'race') {
    const bob = Math.sin(G.clock * 5) * 3;
    ctx.fillStyle = '#ffd23e';
    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(player.x - 11, player.y - 66 + bob);
    ctx.lineTo(player.x + 11, player.y - 66 + bob);
    ctx.lineTo(player.x, player.y - 50 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();

  // Screen-space grade per circuit, then a vignette and lightning flash.
  const grade = ctx.createLinearGradient(0, 0, 0, H);
  if (def.id === 'neon') {
    grade.addColorStop(0, 'rgba(20,16,64,0.20)');
    grade.addColorStop(1, 'rgba(255,46,136,0.08)');
  } else if (def.id === 'volcano') {
    grade.addColorStop(0, 'rgba(59,29,78,0.22)');
    grade.addColorStop(1, 'rgba(255,122,45,0.14)');
  } else {
    grade.addColorStop(0, 'rgba(255,246,200,0.10)');
    grade.addColorStop(1, 'rgba(47,179,201,0.08)');
  }
  ctx.fillStyle = grade;
  ctx.fillRect(0, 0, W, H);

  const vignette = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(4,6,18,0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  if (G.flash > 0) {
    ctx.fillStyle = `rgba(190,230,255,${clampTo(G.flash, 0, 0.5)})`;
    ctx.fillRect(0, 0, W, H);
  }
}
