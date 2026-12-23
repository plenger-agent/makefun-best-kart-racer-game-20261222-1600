// hud.js — every screen that is not the world itself: the menu with
// circuit cards and cup mode, countdown lights over the grid, the race
// HUD (position tower, minimap, item slot, groove chain meter, drift
// charge bar, speedometer), the podium with cup points, and pause.
// Clickable regions register into G.buttons each frame for the mouse.

import { clampTo, FULL_TURN, TRACKS } from './tracks.js';
import { catalogEntry } from './items.js';
import { LINEUP, DRIFT_TIER_AT } from './racers.js';
import { paintKart, roundedRect, tintShift } from './render.js';

export const CUP_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

const ordinal = (n) =>
  n + (['th', 'st', 'nd', 'rd'][n % 10 > 3 || (n % 100 >= 11 && n % 100 <= 13) ? 0 : n % 10]);

export function formatClock(seconds) {
  if (!seconds || !isFinite(seconds)) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, alpha = 0.66) {
  ctx.fillStyle = `rgba(10,13,32,${alpha})`;
  roundedRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,190,255,0.35)';
  ctx.lineWidth = 1.5;
  roundedRect(ctx, x, y, w, h, 14);
  ctx.stroke();
}

function write(ctx, str, x, y, { size = 16, weight = 800, tint = '#ffffff', align = 'left' } = {}) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = tint;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function clickableButton(ctx, G, x, y, w, h, label, action, { fill = '#ffcf3e', ink = '#23160a', size = 19 } = {}) {
  const hovering = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = hovering && fill.startsWith('#') ? tintShift(fill, 26) : fill;
  roundedRect(ctx, x, y, w, h, 13);
  ctx.fill();
  ctx.restore();
  write(ctx, label, x + w / 2, y + h / 2 + 1, { size, weight: 900, tint: ink, align: 'center' });
  G.buttons.push({ x, y, w, h, action });
}

// ---- item glyphs, one per catalog entry -------------------------------------
export function paintItemGlyph(ctx, id, x, y, size) {
  const entry = catalogEntry(id);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 44, size / 44);
  ctx.fillStyle = entry.tint;
  ctx.strokeStyle = entry.tint;
  ctx.lineCap = 'round';
  switch (id) {
    case 'turbo': {
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.quadraticCurveTo(2, -14, -6, -6);
      ctx.quadraticCurveTo(-16, -16, -13, 0);
      ctx.quadraticCurveTo(-16, 16, -6, 6);
      ctx.quadraticCurveTo(2, 14, 16, 0);
      ctx.fill();
      ctx.fillStyle = '#fff3d6';
      ctx.beginPath();
      ctx.arc(2, 0, 6, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    case 'coconut': {
      ctx.beginPath();
      ctx.arc(0, 3, 15, 0, FULL_TURN);
      ctx.fill();
      ctx.fillStyle = '#5a3a1e';
      ctx.beginPath();
      ctx.arc(-5, -2, 8, 0, FULL_TURN);
      ctx.fill();
      ctx.strokeStyle = '#ffb02e';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(2, -11);
      ctx.quadraticCurveTo(10, -19, 16, -16);
      ctx.stroke();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.arc(17, -16, 4.5, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    case 'banana': {
      for (const tilt of [-0.85, -0.28, 0.28, 0.85]) {
        ctx.save();
        ctx.rotate(tilt);
        ctx.beginPath();
        ctx.moveTo(0, 6);
        ctx.quadraticCurveTo(8, -10, 17, -15);
        ctx.quadraticCurveTo(9, -3, 4, 8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#8a5a33';
      ctx.fillRect(-3, 4, 6, 9);
      break;
    }
    case 'shield': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5;
        const r = i % 2 ? 8 : 18;
        if (i) ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fff8dc';
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    case 'magnet': {
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(0, -2, 11, Math.PI, 0);
      ctx.stroke();
      ctx.fillRect(-16, -2, 10, 16);
      ctx.fillRect(6, -2, 10, 16);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-16, 8, 10, 6);
      ctx.fillRect(6, 8, 10, 6);
      break;
    }
    case 'lightning': {
      ctx.beginPath();
      ctx.moveTo(5, -19);
      ctx.lineTo(-10, 3);
      ctx.lineTo(-1, 3);
      ctx.lineTo(-6, 19);
      ctx.lineTo(11, -4);
      ctx.lineTo(1, -4);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'ink': {
      ctx.beginPath();
      ctx.ellipse(0, 2, 14, 11, 0.3, 0, FULL_TURN);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(11, 10, 7, 5, 0, 0, FULL_TURN);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-12, -7, 6, 4.5, 0, 0, FULL_TURN);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(-4, -2, 3.4, 0, FULL_TURN);
      ctx.arc(6, -2, 3.4, 0, FULL_TURN);
      ctx.fill();
      ctx.fillStyle = '#14141f';
      ctx.beginPath();
      ctx.arc(-4, -2, 1.7, 0, FULL_TURN);
      ctx.arc(6, -2, 1.7, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    case 'rocket': {
      ctx.rotate(-0.6);
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 8.5, 0, 0, FULL_TURN);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(2, -8.5, 6, 17);
      ctx.fillStyle = '#2b2d5c';
      ctx.beginPath();
      ctx.moveTo(-12, -7); ctx.lineTo(-20, -15); ctx.lineTo(-16, -3);
      ctx.closePath(); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-12, 7); ctx.lineTo(-20, 15); ctx.lineTo(-16, 3);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath();
      ctx.moveTo(-16, -4); ctx.lineTo(-26, 0); ctx.lineTo(-16, 4);
      ctx.closePath(); ctx.fill();
      break;
    }
    case 'ghost': {
      ctx.beginPath();
      ctx.arc(0, -3, 13, Math.PI, 0);
      ctx.lineTo(13, 14);
      ctx.lineTo(6.5, 8);
      ctx.lineTo(0, 14);
      ctx.lineTo(-6.5, 8);
      ctx.lineTo(-13, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2b2d5c';
      ctx.beginPath();
      ctx.arc(-5, -3, 2.6, 0, FULL_TURN);
      ctx.arc(5, -3, 2.6, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    case 'spring': {
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-13, 14);
      for (let i = 0; i < 4; i++) {
        ctx.lineTo(13, 14 - i * 7 - 3.5);
        ctx.lineTo(-13, 14 - (i + 1) * 7);
      }
      ctx.stroke();
      ctx.fillStyle = '#2b2d5c';
      roundedRect(ctx, -16, -19, 32, 6, 3);
      ctx.fill();
      break;
    }
    case 'oil': {
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.quadraticCurveTo(14, 2, 12, 9);
      ctx.quadraticCurveTo(9, 18, 0, 18);
      ctx.quadraticCurveTo(-9, 18, -12, 9);
      ctx.quadraticCurveTo(-14, 2, 0, -18);
      ctx.fill();
      ctx.fillStyle = 'rgba(140,180,255,0.7)';
      ctx.beginPath();
      ctx.ellipse(-4, 6, 3.6, 6, 0.4, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    case 'crown': {
      ctx.beginPath();
      ctx.moveTo(-17, 12);
      ctx.lineTo(-17, -8);
      ctx.lineTo(-8, 2);
      ctx.lineTo(0, -15);
      ctx.lineTo(8, 2);
      ctx.lineTo(17, -8);
      ctx.lineTo(17, 12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#e63b2e';
      ctx.beginPath();
      ctx.arc(0, 5, 4, 0, FULL_TURN);
      ctx.fill();
      ctx.fillStyle = '#3ec6ff';
      ctx.beginPath();
      ctx.arc(-10, 6, 3, 0, FULL_TURN);
      ctx.arc(10, 6, 3, 0, FULL_TURN);
      ctx.fill();
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

// ---- race HUD -----------------------------------------------------------------
export function paintHud(ctx, G, W, H) {
  const player = G.player;
  const def = G.track.definition;

  // Position and lap, top-left.
  panel(ctx, 18, 16, 196, 86);
  write(ctx, ordinal(player.place), 36, 50, {
    size: 46, weight: 900, tint: player.place === 1 ? '#ffd23e' : '#ffffff',
  });
  write(ctx, '/ 8', 118, 58, { size: 20, tint: '#aebadd' });
  write(ctx, `LAP ${Math.min(player.lap, def.laps)} / ${def.laps}`, 36, 86, { size: 17, tint: '#aef4ff' });

  // Live position tower under it.
  const towerTop = 116;
  panel(ctx, 18, towerTop, 196, 8 * 27 + 14, 0.55);
  G.order.forEach((kart, i) => {
    const y = towerTop + 21 + i * 27;
    if (kart.human) {
      ctx.fillStyle = 'rgba(255,207,62,0.22)';
      roundedRect(ctx, 24, y - 12, 184, 24, 7);
      ctx.fill();
    }
    write(ctx, `${i + 1}`, 38, y, { size: 15, weight: 900, tint: i === 0 ? '#ffd23e' : '#aebadd', align: 'center' });
    ctx.fillStyle = kart.livery;
    ctx.beginPath();
    ctx.arc(58, y, 6, 0, FULL_TURN);
    ctx.fill();
    write(ctx, kart.name, 72, y, { size: 14, tint: kart.human ? '#ffd23e' : '#e8ecff' });
    if (kart.finished) write(ctx, 'FIN', 202, y, { size: 12, tint: '#7dff9a', align: 'right' });
    else if (kart.chain >= 6) write(ctx, `x${kart.chain}`, 202, y, { size: 12, tint: kart.livery, align: 'right' });
  });

  // Minimap, race clock and best lap, top-right.
  const mapW = 208;
  const mapH = 158;
  const mapX = W - mapW - 18;
  const mapY = 16;
  panel(ctx, mapX, mapY, mapW, mapH + 52);
  const bounds = G.track.bounds;
  const pad = 130;
  const scale = Math.min(
    (mapW - 24) / (bounds.maxX - bounds.minX + pad * 2),
    (mapH - 20) / (bounds.maxY - bounds.minY + pad * 2),
  );
  const toMapX = (x) => mapX + mapW / 2 + (x - (bounds.minX + bounds.maxX) / 2) * scale;
  const toMapY = (y) => mapY + mapH / 2 + (y - (bounds.minY + bounds.maxY) / 2) * scale;
  ctx.beginPath();
  G.track.samples.forEach((p, i) => {
    if (i) ctx.lineTo(toMapX(p.x), toMapY(p.y));
    else ctx.moveTo(toMapX(p.x), toMapY(p.y));
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = def.accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const kart of G.karts) {
    ctx.fillStyle = kart.livery;
    ctx.strokeStyle = kart.human ? '#ffffff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.human ? 2.5 : 1.2;
    ctx.beginPath();
    ctx.arc(toMapX(kart.x), toMapY(kart.y), kart.human ? 6 : 4.6, 0, FULL_TURN);
    ctx.fill();
    ctx.stroke();
  }
  write(ctx, formatClock(G.raceClock), mapX + 16, mapY + mapH + 20, { size: 21, weight: 900 });
  write(ctx, `BEST ${formatClock(player.bestLap)}`, mapX + mapW - 14, mapY + mapH + 20, {
    size: 14, tint: '#aebadd', align: 'right',
  });
  write(ctx, `${def.title.toUpperCase()} · ${G.cup ? `CUP RACE ${G.cup.raceIndex + 1} / 3` : 'SINGLE RACE'}`,
    mapX + 16, mapY + mapH + 42, { size: 11.5, tint: '#8fa0cc' });
  if (G.cup) {
    write(ctx, `PTS ${G.cup.points[0]}`, mapX + mapW - 14, mapY + mapH + 42, {
      size: 12, tint: '#ffd23e', align: 'right',
    });
  }

  // Item slot with roulette face, bottom-left.
  const slotX = 18;
  const slotY = H - 128;
  panel(ctx, slotX, slotY, 240, 110);
  write(ctx, 'ITEM  [SPACE]', slotX + 16, slotY + 20, { size: 12, tint: '#8fa0cc' });
  const shownId = player.rouletteFor > 0 ? player.rouletteFace : player.item;
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  roundedRect(ctx, slotX + 16, slotY + 34, 62, 62, 12);
  ctx.fill();
  ctx.strokeStyle = shownId ? catalogEntry(shownId).tint : 'rgba(160,190,255,0.3)';
  ctx.lineWidth = 2.5;
  roundedRect(ctx, slotX + 16, slotY + 34, 62, 62, 12);
  ctx.stroke();
  if (shownId) {
    paintItemGlyph(ctx, shownId, slotX + 47, slotY + 65, 52);
    write(ctx, catalogEntry(shownId).title, slotX + 90, slotY + 52, {
      size: 16, weight: 900, tint: catalogEntry(shownId).tint,
    });
    write(ctx, player.rouletteFor > 0 ? 'rolling…' : catalogEntry(shownId).blurb, slotX + 90, slotY + 74, {
      size: 11.5, weight: 600, tint: '#c6cfee',
    });
  } else {
    write(ctx, '— empty —', slotX + 90, slotY + 58, { size: 15, tint: '#8fa0cc' });
    write(ctx, 'grab a ? box', slotX + 90, slotY + 78, { size: 11.5, weight: 600, tint: '#8fa0cc' });
  }

  // Groove chain meter + drift charge, bottom-centre: the hook, huge.
  const meterW = 420;
  const meterX = W / 2 - meterW / 2;
  const meterY = H - 110;
  panel(ctx, meterX, meterY, meterW, 92, 0.62);
  const chain = player.chain;
  const chainTint = chain >= 16 ? '#c86bff' : chain >= 8 ? '#ffb02e' : chain > 0 ? '#3ec6ff' : '#5a6a96';
  write(ctx, 'GROOVE', meterX + 22, meterY + 28, { size: 17, weight: 900, tint: '#aebadd' });
  ctx.save();
  ctx.shadowColor = chainTint;
  ctx.shadowBlur = chain > 0 ? 16 : 0;
  write(ctx, `x${chain}`, meterX + 122, meterY + 28, { size: 38, weight: 900, tint: chainTint });
  ctx.restore();
  const chainNote = chain > 0
    ? (player.grooveBoostFor > 0 ? 'RIDING THE LINE — BOOSTING!' : 'find a glowing line!')
    : 'drift = paint · ride = boost';
  write(ctx, chainNote, meterX + meterW - 20, meterY + 28, {
    size: 13, weight: 700, tint: '#c6cfee', align: 'right',
  });

  const barX = meterX + 22;
  const barY = meterY + 58;
  const barW = meterW - 44;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundedRect(ctx, barX, barY, barW, 14, 7);
  ctx.fill();
  const chargeFrac = clampTo(player.driftCharge / DRIFT_TIER_AT[2], 0, 1);
  if (chargeFrac > 0) {
    const chargeGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    chargeGrad.addColorStop(0, '#3ec6ff');
    chargeGrad.addColorStop(0.59, '#ffb02e');
    chargeGrad.addColorStop(1, '#c86bff');
    ctx.fillStyle = chargeGrad;
    roundedRect(ctx, barX, barY, Math.max(14, barW * chargeFrac), 14, 7);
    ctx.fill();
  }
  for (const threshold of DRIFT_TIER_AT) {
    const notchX = barX + barW * (threshold / DRIFT_TIER_AT[2]);
    ctx.fillStyle = 'rgba(10,13,32,0.85)';
    ctx.fillRect(notchX - 1.5, barY - 2, 3, 18);
  }
  write(ctx,
    player.drifting
      ? ['DRIFTING…', 'BLUE BOOST READY', 'ORANGE BOOST READY', 'VIOLET BOOST! RELEASE!'][player.driftTier]
      : 'HOLD SHIFT + STEER TO DRIFT',
    W / 2, meterY + 84, {
      size: 11, weight: 800, tint: player.driftTier ? chainTint : '#8fa0cc', align: 'center',
    });

  // Speedometer, bottom-right.
  const dialX = W - 118;
  const dialY = H - 104;
  panel(ctx, W - 226, H - 128, 208, 110);
  const kmh = Math.round(Math.abs(player.pace) * 0.42);
  const paceFrac = clampTo(Math.abs(player.pace) / 720, 0, 1);
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.arc(dialX, dialY + 26, 58, Math.PI * 0.85, Math.PI * 2.15);
  ctx.stroke();
  ctx.strokeStyle = player.boostFor > 0 || player.grooveBoostFor > 0 ? '#ffb02e' : '#3ec6ff';
  ctx.shadowColor = ctx.strokeStyle;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.arc(dialX, dialY + 26, 58, Math.PI * 0.85, Math.PI * (0.85 + 1.3 * paceFrac));
  ctx.stroke();
  ctx.shadowBlur = 0;
  write(ctx, `${kmh}`, dialX, dialY + 18, { size: 38, weight: 900, align: 'center' });
  write(ctx, 'km/h', dialX, dialY + 46, { size: 13, tint: '#8fa0cc', align: 'center' });
  if (player.slipCharge > 0.15 && player.slipFor <= 0) {
    write(ctx, 'SLIPSTREAM…', dialX, H - 140, { size: 13, weight: 900, tint: '#aef4ff', align: 'center' });
  }

  // Announcement banner, big enough to read in a thumbnail.
  if (G.banner && G.clock < G.banner.until) {
    const fade = clampTo((G.banner.until - G.clock) / 0.35, 0, 1);
    ctx.globalAlpha = fade;
    ctx.font = '900 46px system-ui, sans-serif';
    const bannerW = ctx.measureText(G.banner.text).width + 64;
    panel(ctx, W / 2 - bannerW / 2, 84, bannerW, 70, 0.74);
    ctx.save();
    ctx.shadowColor = G.banner.tint;
    ctx.shadowBlur = 18;
    write(ctx, G.banner.text, W / 2, 120, { size: 43, weight: 900, tint: G.banner.tint, align: 'center' });
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // Ink across the player's visor.
  if (player.inkFor > 0) {
    ctx.fillStyle = 'rgba(20,20,38,0.82)';
    const blobs = [[0.22, 0.3, 150], [0.72, 0.24, 180], [0.5, 0.62, 130], [0.86, 0.68, 140], [0.14, 0.78, 120]];
    for (const [fx, fy, r] of blobs) {
      ctx.beginPath();
      ctx.ellipse(W * fx, H * fy, r, r * 0.72, fx * 3, 0, FULL_TURN);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(W * fx + r * 0.5, H * fy + r * 0.3, r * 0.4, r * 0.3, 0, 0, FULL_TURN);
      ctx.fill();
    }
    write(ctx, 'INKED!', W / 2, 196, { size: 30, weight: 900, tint: '#aab4ff', align: 'center' });
  }

  // Radial speed lines while boosting.
  if ((player.boostFor > 0 || player.slipFor > 0) && G.phase === 'race') {
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * FULL_TURN + G.clock * 2.2;
      const r0 = 440 + ((i * 67 + G.clock * 900) % 150);
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0 * 0.62);
      ctx.lineTo(W / 2 + Math.cos(a) * (r0 + 64), H / 2 + Math.sin(a) * (r0 + 64) * 0.62);
      ctx.stroke();
    }
  }
}

export function paintCountdown(ctx, G, W, H) {
  const remaining = G.countdownFor;
  panel(ctx, W / 2 - 200, 78, 400, 128, 0.72);
  write(ctx, G.track.definition.title.toUpperCase(), W / 2, 106, { size: 24, weight: 900, align: 'center' });
  write(ctx, `${G.track.definition.laps} LAPS · 8 KARTS · DRIFT = PAINT A BOOST LINE`, W / 2, 134, {
    size: 13, tint: '#aef4ff', align: 'center',
  });
  for (let i = 0; i < 3; i++) {
    const lit = remaining <= 3 - i && remaining > 0;
    ctx.fillStyle = lit ? '#ff3b30' : 'rgba(255,255,255,0.16)';
    ctx.shadowColor = lit ? '#ff3b30' : 'transparent';
    ctx.shadowBlur = lit ? 22 : 0;
    ctx.beginPath();
    ctx.arc(W / 2 - 62 + i * 62, 174, 24, 0, FULL_TURN);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  if (remaining > 0 && remaining <= 3.05) {
    write(ctx, `${Math.ceil(remaining)}`, W / 2, 262, { size: 84, weight: 900, align: 'center' });
  }
  if (G.goFlashFor > 0) {
    write(ctx, 'GO!', W / 2, 262, { size: 100, weight: 900, tint: '#7dff9a', align: 'center' });
  }
}

// ---- menu ---------------------------------------------------------------------
function paintTrackOutline(ctx, track, x, y, w, h, tint) {
  const bounds = track.bounds;
  const pad = 150;
  const scale = Math.min(
    w / (bounds.maxX - bounds.minX + pad * 2),
    h / (bounds.maxY - bounds.minY + pad * 2),
  );
  const toX = (px) => x + w / 2 + (px - (bounds.minX + bounds.maxX) / 2) * scale;
  const toY = (py) => y + h / 2 + (py - (bounds.minY + bounds.maxY) / 2) * scale;
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    if (i) ctx.lineTo(toX(p.x), toY(p.y));
    else ctx.moveTo(toX(p.x), toY(p.y));
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 11;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = tint;
  ctx.lineWidth = 6;
  ctx.stroke();
  const start = track.samples[0];
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(toX(start.x), toY(start.y), 4.5, 0, FULL_TURN);
  ctx.fill();
}

function wrapWords(ctx, str, x, y, maxWidth, lineHeight, opts) {
  let line = '';
  let cursorY = y;
  for (const word of str.split(' ')) {
    const trial = line ? `${line} ${word}` : word;
    ctx.font = `${opts.weight} ${opts.size}px system-ui, sans-serif`;
    if (ctx.measureText(trial).width > maxWidth && line) {
      write(ctx, line, x, cursorY, opts);
      line = word;
      cursorY += lineHeight;
    } else {
      line = trial;
    }
  }
  if (line) write(ctx, line, x, cursorY, opts);
}

export function paintMenu(ctx, G, W, H) {
  const backdrop = ctx.createLinearGradient(0, 0, 0, H);
  backdrop.addColorStop(0, 'rgba(8,10,28,0.88)');
  backdrop.addColorStop(0.55, 'rgba(8,10,28,0.72)');
  backdrop.addColorStop(1, 'rgba(8,10,28,0.9)');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, W, H);

  write(ctx, 'DRIFTLINE GP', W / 2, 74, { size: 76, weight: 900, align: 'center' });
  ctx.lineCap = 'round';
  const swoosh = ctx.createLinearGradient(W / 2 - 330, 0, W / 2 + 330, 0);
  swoosh.addColorStop(0, '#3ec6ff');
  swoosh.addColorStop(0.5, '#ffb02e');
  swoosh.addColorStop(1, '#ff2e88');
  ctx.strokeStyle = swoosh;
  ctx.lineWidth = 9;
  ctx.shadowColor = '#ffb02e';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 330, 118);
  ctx.quadraticCurveTo(W / 2, 142, W / 2 + 330, 112);
  ctx.stroke();
  ctx.shadowBlur = 0;
  write(ctx, 'Every drift paints a glowing boost line — rivals can steal it. So can you.',
    W / 2, 152, { size: 20, weight: 700, tint: '#aef4ff', align: 'center' });
  write(ctx, '3 TRACKS · 8 KARTS · 12 ITEMS · 3-RACE CUP', W / 2, 182, {
    size: 14, weight: 900, tint: '#ffd23e', align: 'center',
  });

  const cardW = 372;
  const cardH = 252;
  const gap = 26;
  const cardsX = W / 2 - (cardW * 3 + gap * 2) / 2;
  const cardsY = 208;
  TRACKS.forEach((def, i) => {
    const x = cardsX + i * (cardW + gap);
    const selected = G.menuChoice === i;
    const hovering = G.mouse.x >= x && G.mouse.x <= x + cardW
      && G.mouse.y >= cardsY && G.mouse.y <= cardsY + cardH;
    ctx.fillStyle = selected ? 'rgba(38,44,92,0.95)' : 'rgba(16,20,48,0.9)';
    roundedRect(ctx, x, cardsY, cardW, cardH, 18);
    ctx.fill();
    ctx.strokeStyle = selected ? def.accent : hovering ? 'rgba(200,220,255,0.7)' : 'rgba(140,165,230,0.35)';
    ctx.lineWidth = selected ? 4 : 2;
    roundedRect(ctx, x, cardsY, cardW, cardH, 18);
    ctx.stroke();

    const skyGrad = ctx.createLinearGradient(x, cardsY, x, cardsY + 128);
    skyGrad.addColorStop(0, def.skyStops[0]);
    skyGrad.addColorStop(1, def.skyStops[1]);
    ctx.save();
    roundedRect(ctx, x + 10, cardsY + 10, cardW - 20, 118, 12);
    ctx.clip();
    ctx.fillStyle = skyGrad;
    ctx.fillRect(x + 10, cardsY + 10, cardW - 20, 118);
    paintTrackOutline(ctx, G.menuTracks[i], x + 10, cardsY + 10, cardW - 20, 118, def.grooveTint);
    ctx.restore();

    write(ctx, `${i + 1}. ${def.title}`, x + 20, cardsY + 150, { size: 22, weight: 900 });
    write(ctx, def.strapline, x + 20, cardsY + 174, { size: 12, weight: 900, tint: def.accent });
    wrapWords(ctx, def.blurb, x + 20, cardsY + 198, cardW - 40, 16, {
      size: 13, weight: 600, tint: '#c6cfee',
    });
    if (selected) {
      write(ctx, '● SELECTED', x + 20, cardsY + cardH - 20, { size: 13, weight: 900, tint: def.accent });
    }
    G.buttons.push({ x, y: cardsY, w: cardW, h: cardH, action: `track:${i}` });
  });

  clickableButton(ctx, G, W / 2 - 356, 486, 344, 58, '▶  SINGLE RACE', 'single', { fill: '#ffcf3e', size: 21 });
  clickableButton(ctx, G, W / 2 + 12, 486, 344, 58, '🏆  3-RACE CUP', 'cup', {
    fill: '#ff2e88', ink: '#ffffff', size: 21,
  });

  // Field strip with speed / grip / boost bars.
  const stripY = 566;
  panel(ctx, 60, stripY, W - 120, 92, 0.6);
  write(ctx, 'THE FIELD — SPEED / GRIP / BOOST', 84, stripY + 20, { size: 12, weight: 900, tint: '#8fa0cc' });
  LINEUP.forEach((entry, i) => {
    const x = 84 + i * ((W - 168) / 8);
    ctx.fillStyle = entry.livery;
    ctx.beginPath();
    ctx.arc(x + 9, stripY + 44, 8, 0, FULL_TURN);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    write(ctx, entry.name, x + 22, stripY + 44, {
      size: 12.5, weight: 900, tint: i === 0 ? '#ffd23e' : '#e8ecff',
    });
    [['S', entry.speed], ['G', entry.grip], ['B', entry.boost]].forEach(([label, value], j) => {
      const barX = x + j * 38;
      const barY = stripY + 62;
      write(ctx, label, barX + 4, barY + 5, { size: 9, weight: 900, tint: '#8fa0cc', align: 'center' });
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      roundedRect(ctx, barX + 10, barY, 26, 9, 4);
      ctx.fill();
      ctx.fillStyle = entry.livery;
      roundedRect(ctx, barX + 10, barY, 26 * clampTo((value - 0.82) / 0.36, 0.08, 1), 9, 4);
      ctx.fill();
    });
  });

  write(ctx, 'W/↑ drive · A D steer · SHIFT drift (paints your groove) · SPACE item · P pause · R restart · M mute · mouse menus',
    W / 2, H - 24, { size: 14, weight: 700, tint: '#aebadd', align: 'center' });
}

// ---- results / podium -----------------------------------------------------------
export function paintResults(ctx, G, W, H) {
  const backdrop = ctx.createLinearGradient(0, 0, 0, H);
  backdrop.addColorStop(0, 'rgba(8,10,28,0.82)');
  backdrop.addColorStop(1, 'rgba(8,10,28,0.92)');
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, W, H);

  const player = G.player;
  const cupDecided = G.cup && G.cup.raceIndex >= 2;
  const headline = cupDecided
    ? (G.cupPlace === 1 ? '🏆 CUP CHAMPION!' : `CUP FINISH: ${ordinal(G.cupPlace)}`)
    : player.place === 1 ? '🏁 YOU WIN!' : `FINISHED ${ordinal(player.place)}`;
  write(ctx, headline, W / 2, 58, {
    size: 52, weight: 900,
    tint: player.place === 1 || G.cupPlace === 1 ? '#ffd23e' : '#ffffff',
    align: 'center',
  });
  write(ctx,
    `${G.track.definition.title} · ${formatClock(player.finishClock || G.raceClock)} · best lap ${formatClock(player.bestLap)} · grooves painted ${player.paintedCount} · stolen ${player.stealCount}`,
    W / 2, 96, { size: 16, weight: 700, tint: '#aef4ff', align: 'center' });

  const order = G.order;
  const podiumBase = 392;
  const blocks = [
    { kart: order[1], x: W / 2 - 300, height: 92, label: '2', top: '#c0c8e8', bottom: '#7d88ad' },
    { kart: order[0], x: W / 2 - 110, height: 140, label: '1', top: '#ffcf3e', bottom: '#c98f14' },
    { kart: order[2], x: W / 2 + 80, height: 62, label: '3', top: '#e08a4e', bottom: '#9c5a2e' },
  ];
  for (const block of blocks) {
    if (!block.kart) continue;
    const blockW = 190;
    const blockGrad = ctx.createLinearGradient(block.x, podiumBase - block.height, block.x, podiumBase);
    blockGrad.addColorStop(0, block.top);
    blockGrad.addColorStop(1, block.bottom);
    ctx.fillStyle = blockGrad;
    roundedRect(ctx, block.x, podiumBase - block.height, blockW, block.height, 10);
    ctx.fill();
    write(ctx, block.label, block.x + blockW / 2, podiumBase - block.height / 2, {
      size: 54, weight: 900, tint: 'rgba(20,16,8,0.75)', align: 'center',
    });
    const posed = {
      ...block.kart,
      x: block.x + blockW / 2,
      y: podiumBase - block.height - 34,
      heading: -0.32,
      steerShown: 0.4,
      drifting: false,
      boostFor: block.label === '1' ? 1 : 0,
      grooveBoostFor: 0,
      boostStrength: 1,
      shieldFor: 0, ghostFor: 0, magnetFor: 0, inkFor: 0, shrinkFor: 0, hopFor: 0,
    };
    paintKart(ctx, posed, G.clock, { scale: 1.25 });
    write(ctx, block.kart.name, block.x + blockW / 2, podiumBase - block.height - 86, {
      size: 19, weight: 900, tint: block.kart.human ? '#ffd23e' : '#ffffff', align: 'center',
    });
  }

  for (const piece of G.confetti) {
    ctx.save();
    ctx.translate(piece.x, piece.y);
    ctx.rotate(piece.rotation);
    ctx.fillStyle = piece.tint;
    ctx.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
    ctx.restore();
  }

  const tableX = W / 2 - 430;
  const tableY = 404;
  const tableW = 860;
  panel(ctx, tableX, tableY, tableW, 8 * 26 + 44, 0.72);
  write(ctx, 'RESULTS', tableX + 22, tableY + 22, { size: 14, weight: 900, tint: '#8fa0cc' });
  write(ctx, 'TIME', tableX + 470, tableY + 22, { size: 14, weight: 900, tint: '#8fa0cc', align: 'right' });
  if (G.cup) {
    write(ctx, 'RACE PTS', tableX + 590, tableY + 22, { size: 14, weight: 900, tint: '#8fa0cc', align: 'right' });
    write(ctx, 'CUP TOTAL', tableX + tableW - 22, tableY + 22, { size: 14, weight: 900, tint: '#ffd23e', align: 'right' });
  } else {
    write(ctx, 'GROOVES STOLEN', tableX + tableW - 22, tableY + 22, {
      size: 14, weight: 900, tint: '#8fa0cc', align: 'right',
    });
  }
  order.forEach((kart, i) => {
    const y = tableY + 52 + i * 26;
    if (kart.human) {
      ctx.fillStyle = 'rgba(255,207,62,0.2)';
      roundedRect(ctx, tableX + 10, y - 12, tableW - 20, 24, 7);
      ctx.fill();
    }
    write(ctx, `${i + 1}`, tableX + 34, y, {
      size: 16, weight: 900, tint: i === 0 ? '#ffd23e' : '#aebadd', align: 'center',
    });
    ctx.fillStyle = kart.livery;
    ctx.beginPath();
    ctx.arc(tableX + 62, y, 7, 0, FULL_TURN);
    ctx.fill();
    write(ctx, kart.name, tableX + 80, y, { size: 16, tint: kart.human ? '#ffd23e' : '#e8ecff' });
    write(ctx, kart.finished ? formatClock(kart.finishClock) : 'DNF', tableX + 470, y, {
      size: 15, tint: '#c6cfee', align: 'right',
    });
    if (G.cup) {
      write(ctx, `+${CUP_POINTS[i]}`, tableX + 590, y, { size: 15, tint: '#aef4ff', align: 'right' });
      write(ctx, `${G.cup.points[kart.id]}`, tableX + tableW - 22, y, {
        size: 16, weight: 900, tint: '#ffd23e', align: 'right',
      });
    } else {
      write(ctx, `${kart.stealCount}`, tableX + tableW - 22, y, { size: 15, tint: '#c6cfee', align: 'right' });
    }
  });

  const buttonsY = tableY + 8 * 26 + 48;
  if (G.cup && !cupDecided) {
    const nextTitle = TRACKS[(G.cup.firstTrack + G.cup.raceIndex + 1) % 3].title.toUpperCase();
    clickableButton(ctx, G, W / 2 - 356, buttonsY, 344, 50,
      `▶  CUP RACE ${G.cup.raceIndex + 2}: ${nextTitle}`, 'next', { size: 17 });
  } else {
    clickableButton(ctx, G, W / 2 - 356, buttonsY, 344, 50, '▶  RACE AGAIN', 'again', { size: 19 });
  }
  clickableButton(ctx, G, W / 2 + 12, buttonsY, 344, 50, 'MENU', 'menu', {
    fill: '#3a4470', ink: '#ffffff', size: 19,
  });
}

export function paintPause(ctx, G, W, H) {
  ctx.fillStyle = 'rgba(8,10,28,0.72)';
  ctx.fillRect(0, 0, W, H);
  write(ctx, 'PAUSED', W / 2, 220, { size: 56, weight: 900, align: 'center' });
  write(ctx, 'Drift paints your groove. Ride any groove to boost. Steal theirs.',
    W / 2, 268, { size: 17, weight: 700, tint: '#aef4ff', align: 'center' });
  clickableButton(ctx, G, W / 2 - 170, 310, 340, 56, '▶  RESUME', 'resume');
  clickableButton(ctx, G, W / 2 - 170, 382, 340, 56, '↻  RESTART RACE', 'restart', {
    fill: '#3a4470', ink: '#ffffff',
  });
  clickableButton(ctx, G, W / 2 - 170, 454, 340, 56, 'MENU', 'menu', {
    fill: '#3a4470', ink: '#ffffff',
  });
  write(ctx, 'W/↑ drive · A D steer · SHIFT drift · SPACE item · P pause · R restart · M mute',
    W / 2, 560, { size: 14, weight: 700, tint: '#aebadd', align: 'center' });
}
