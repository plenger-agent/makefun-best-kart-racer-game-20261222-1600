// Screen-space interface: title menu with paint picker and item legend,
// countdown lights, the race HUD (lap counter, position, item slot,
// speedometer, minimap, live standings), banners and toasts, pause overlay
// and the finish podium with full results. Button geometry is exported so
// main.js hit-tests clicks against exactly what was drawn.

import {
  GAME_TITLE,
  GAME_SUBTITLE,
  TOTAL_LAPS,
  PLAYER_PAINTS,
  clamp,
  formatRaceTime,
  ordinal,
} from './config.js';
import { font, drawItemIcon, drawKart } from './render.js';
import { ITEMS } from './items.js';
import { PHASE_TITLE, PHASE_COUNTDOWN, PHASE_RACE, PHASE_FINISHED } from './race.js';

const INK = '#26202e';
const PAPER = '#fff7e8';
const GOLD = '#ffd23f';

function panel(ctx, x, y, w, h, radius = 18, fill = 'rgba(38,32,46,0.78)') {
  ctx.save();
  ctx.fillStyle = 'rgba(30,18,36,0.35)';
  ctx.beginPath();
  ctx.roundRect(x + 4, y + 6, w, h, radius);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.strokeStyle = 'rgba(255,247,232,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function text(ctx, value, x, y, size, color = PAPER, align = 'left', weight = 900) {
  ctx.save();
  ctx.font = font(size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
  ctx.restore();
}

function outlinedText(ctx, value, x, y, size, fill, align = 'center') {
  ctx.save();
  ctx.font = font(size, 900);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(38,32,46,0.85)';
  ctx.lineWidth = Math.max(4, size / 7);
  ctx.strokeText(value, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(value, x, y);
  ctx.restore();
}

export function pointInRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

function drawButton(ctx, rect, label, mouse, primary = false) {
  const hover = mouse && pointInRect(mouse.x, mouse.y, rect);
  ctx.save();
  ctx.fillStyle = 'rgba(30,18,36,0.4)';
  ctx.beginPath();
  ctx.roundRect(rect.x + 3, rect.y + 5, rect.w, rect.h, rect.h / 2);
  ctx.fill();
  const gradient = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
  if (primary) {
    gradient.addColorStop(0, hover ? '#ffb62e' : '#ff9a3d');
    gradient.addColorStop(1, hover ? '#ff7a2e' : '#e85d26');
  } else {
    gradient.addColorStop(0, hover ? '#4a4258' : '#3a3348');
    gradient.addColorStop(1, hover ? '#3a3348' : '#2c2638');
  }
  ctx.fillStyle = gradient;
  ctx.strokeStyle = 'rgba(255,247,232,0.7)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(rect.x, rect.y, rect.w, rect.h, rect.h / 2);
  ctx.fill();
  ctx.stroke();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 21, primary ? '#fff7e8' : PAPER, 'center');
  ctx.restore();
  return hover;
}

// ---- layout geometry shared by drawing and click handling ----

export function titleLayout(w, h) {
  const startButton = { x: w / 2 - 170, y: h - 196, w: 340, h: 62 };
  const swatches = PLAYER_PAINTS.map((paint, i) => ({
    x: w / 2 - 264 + i * 92,
    y: h - 292,
    w: 76,
    h: 52,
    paint,
    index: i,
  }));
  return { startButton, swatches };
}

export function resultsLayout(w, h) {
  return {
    againButton: { x: w / 2 - 310, y: h - 104, w: 290, h: 58 },
    titleButton: { x: w / 2 + 20, y: h - 104, w: 290, h: 58 },
  };
}

export function pauseLayout(w, h) {
  const cx = w / 2 - 160;
  return {
    resumeButton: { x: cx, y: h / 2 - 40, w: 320, h: 56 },
    restartButton: { x: cx, y: h / 2 + 32, w: 320, h: 56 },
    quitButton: { x: cx, y: h / 2 + 104, w: 320, h: 56 },
  };
}

// ---- minimap ----

const MAP_BOUNDS = { minX: -1330, maxX: 1420, minY: -860, maxY: 900 };

export function drawMinimap(ctx, race, x, y, w, h, big = false) {
  panel(ctx, x, y, w, h, 16, 'rgba(20,52,74,0.72)');
  const pad = big ? 22 : 14;
  const scale = Math.min((w - pad * 2) / (MAP_BOUNDS.maxX - MAP_BOUNDS.minX), (h - pad * 2) / (MAP_BOUNDS.maxY - MAP_BOUNDS.minY));
  const ox = x + w / 2 - ((MAP_BOUNDS.minX + MAP_BOUNDS.maxX) / 2) * scale;
  const oy = y + h / 2 - ((MAP_BOUNDS.minY + MAP_BOUNDS.maxY) / 2) * scale;
  const mapX = (wx) => ox + wx * scale;
  const mapY = (wy) => oy + wy * scale;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, 13);
  ctx.clip();
  // Island silhouette.
  ctx.fillStyle = 'rgba(242,212,146,0.9)';
  ctx.beginPath();
  ctx.ellipse(mapX(0), mapY(-40), 1520 * scale, 1060 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(88,163,76,0.95)';
  ctx.beginPath();
  ctx.ellipse(mapX(-30), mapY(-60), 1300 * scale, 880 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  // Road ribbon.
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#f6f1e7';
  ctx.lineWidth = big ? 17 : 12;
  ctx.beginPath();
  race.track.samples.forEach((sample, i) => {
    if (i === 0) ctx.moveTo(mapX(sample.x), mapY(sample.y));
    else ctx.lineTo(mapX(sample.x), mapY(sample.y));
  });
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = '#4a4a55';
  ctx.lineWidth = big ? 12 : 8.5;
  ctx.stroke();
  // Start line tick.
  const line = race.track.startLine;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(mapX(line.x + line.nx * 110), mapY(line.y + line.ny * 110));
  ctx.lineTo(mapX(line.x - line.nx * 110), mapY(line.y - line.ny * 110));
  ctx.stroke();
  // Kart dots, player last and ringed.
  const ordered = [...race.karts].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const kart of ordered) {
    ctx.fillStyle = kart.color;
    ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(38,32,46,0.6)';
    ctx.lineWidth = kart.isPlayer ? 2.6 : 1.4;
    ctx.beginPath();
    ctx.arc(mapX(kart.x), mapY(kart.y), kart.isPlayer ? (big ? 8 : 6.5) : big ? 6 : 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

// ---- title screen ----

function drawTitle(ctx, race, w, h, ui) {
  const time = race.titleTime;
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(46,20,54,0.42)');
  shade.addColorStop(0.55, 'rgba(46,20,54,0.18)');
  shade.addColorStop(1, 'rgba(46,20,54,0.55)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  // Chequered ribbon across the top.
  const cell = 26;
  for (let x = 0, i = 0; x < w; x += cell, i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#26202e' : '#f8f4ea';
    ctx.fillRect(x, 0, cell, cell * 0.72);
    ctx.fillStyle = i % 2 === 0 ? '#f8f4ea' : '#26202e';
    ctx.fillRect(x, cell * 0.72, cell, cell * 0.72);
  }

  const bob = Math.sin(time * 1.6) * 4;
  outlinedText(ctx, 'MANGO COAST', w / 2, 108 + bob, Math.min(92, w / 11), '#ffb62e');
  outlinedText(ctx, 'GRAND PRIX', w / 2, 192 + bob, Math.min(92, w / 11), PAPER);
  text(ctx, GAME_SUBTITLE, w / 2, 252 + bob, 21, '#ffe9c4', 'center', 700);
  text(
    ctx,
    `3 laps · 8 karts · item boxes · drift for mini-turbo`,
    w / 2,
    282 + bob,
    17,
    'rgba(255,247,232,0.9)',
    'center',
    700,
  );

  // Item legend.
  const legendY = 314;
  const itemIds = Object.keys(ITEMS);
  const legendW = Math.min(w - 80, itemIds.length * 196);
  const legendX = w / 2 - legendW / 2;
  panel(ctx, legendX, legendY, legendW, 86, 16, 'rgba(38,32,46,0.62)');
  itemIds.forEach((id, i) => {
    const cx = legendX + (legendW / itemIds.length) * (i + 0.5);
    drawItemIcon(ctx, id, cx, legendY + 30, 21, time);
    text(ctx, ITEMS[id].name, cx, legendY + 64, 14.5, PAPER, 'center');
  });

  // Paint picker.
  const layout = titleLayout(w, h);
  text(ctx, 'CHOOSE YOUR PAINT', w / 2, layout.swatches[0].y - 24, 16, GOLD, 'center');
  for (const swatch of layout.swatches) {
    const selected = swatch.index === ui.paintIndex;
    const hover = ui.mouse && pointInRect(ui.mouse.x, ui.mouse.y, swatch);
    ctx.save();
    ctx.fillStyle = swatch.paint.color;
    ctx.strokeStyle = selected ? GOLD : hover ? '#ffffff' : 'rgba(255,247,232,0.45)';
    ctx.lineWidth = selected ? 4.5 : 2.2;
    ctx.beginPath();
    ctx.roundRect(swatch.x, swatch.y, swatch.w, swatch.h, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = swatch.paint.accent;
    ctx.beginPath();
    ctx.roundRect(swatch.x + 8, swatch.y + swatch.h - 17, swatch.w - 16, 9, 4);
    ctx.fill();
    if (selected) {
      ctx.fillStyle = GOLD;
      ctx.beginPath();
      ctx.moveTo(swatch.x + swatch.w / 2, swatch.y - 8);
      ctx.lineTo(swatch.x + swatch.w / 2 - 9, swatch.y - 22);
      ctx.lineTo(swatch.x + swatch.w / 2 + 9, swatch.y - 22);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  text(ctx, PLAYER_PAINTS[ui.paintIndex].name, w / 2, layout.swatches[0].y + 72, 15, PAPER, 'center', 700);

  drawButton(ctx, layout.startButton, '🏁  START RACE', ui.mouse, true);

  // Controls + best time footer.
  text(
    ctx,
    'Drive: WASD / Arrows    Drift: SHIFT (hold, release for mini-turbo)    Item: SPACE    Pause: P    Restart: R    Mute: M',
    w / 2,
    h - 96,
    15.5,
    'rgba(255,247,232,0.92)',
    'center',
    700,
  );
  if (ui.bestMs) {
    text(ctx, `Your best race: ${formatRaceTime(ui.bestMs)}`, w / 2, h - 66, 16, GOLD, 'center');
  }
  text(ctx, 'Click START or press ENTER', w / 2, h - 36, 14, 'rgba(255,247,232,0.75)', 'center', 700);
}

// ---- race HUD ----

function drawItemSlot(ctx, race, x, y, size) {
  const player = race.karts[0];
  const time = race.titleTime;
  panel(ctx, x, y, size, size, 18, 'rgba(38,32,46,0.8)');
  ctx.save();
  ctx.strokeStyle = player.item ? GOLD : 'rgba(255,247,232,0.3)';
  ctx.lineWidth = player.item ? 3.4 : 2;
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 5, size - 10, size - 10, 14);
  ctx.stroke();
  ctx.restore();
  if (player.itemRollTime > 0) {
    // Roulette: cycle icons fast until the item lands.
    const ids = Object.keys(ITEMS);
    const id = ids[Math.floor(time * 14) % ids.length];
    drawItemIcon(ctx, id, x + size / 2, y + size / 2 - 6, size * 0.34, time);
    text(ctx, '···', x + size / 2, y + size - 17, 18, PAPER, 'center');
  } else if (player.item) {
    const pulse = 1 + Math.sin(time * 5) * 0.05;
    drawItemIcon(ctx, player.item, x + size / 2, y + size / 2 - 8, size * 0.36 * pulse, time);
    text(ctx, ITEMS[player.item].short, x + size / 2, y + size - 17, 14.5, GOLD, 'center');
  } else {
    text(ctx, '?', x + size / 2, y + size / 2 - 4, 40, 'rgba(255,247,232,0.4)', 'center');
    text(ctx, 'NO ITEM', x + size / 2, y + size - 17, 13, 'rgba(255,247,232,0.55)', 'center');
  }
  text(ctx, 'SPACE', x + size / 2, y + size + 16, 12.5, 'rgba(255,247,232,0.8)', 'center', 700);
}

function drawSpeedometer(ctx, race, cx, cy, radius) {
  const player = race.karts[0];
  const speedKmh = Math.round(Math.abs(player.forwardSpeed) * 0.36);
  const ratio = clamp(Math.abs(player.forwardSpeed) / 620, 0, 1);
  ctx.save();
  ctx.fillStyle = 'rgba(38,32,46,0.78)';
  ctx.strokeStyle = 'rgba(255,247,232,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Arc gauge from 135° to 405°.
  const start = Math.PI * 0.75;
  const sweep = Math.PI * 1.5;
  ctx.strokeStyle = 'rgba(255,247,232,0.25)';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 13, start, start + sweep);
  ctx.stroke();
  const boosting = player.boostTime > 0 || player.starTime > 0;
  ctx.strokeStyle = boosting ? '#ff7a2e' : '#ffd23f';
  ctx.beginPath();
  ctx.arc(cx, cy, radius - 13, start, start + sweep * ratio);
  ctx.stroke();
  // Needle.
  const needleAngle = start + sweep * ratio;
  ctx.strokeStyle = '#fff7e8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(needleAngle) * (radius - 24), cy + Math.sin(needleAngle) * (radius - 24));
  ctx.stroke();
  ctx.fillStyle = '#e8433f';
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, String(speedKmh), cx, cy + radius * 0.42, 30, PAPER, 'center');
  text(ctx, 'km/h', cx, cy + radius * 0.42 + 24, 12.5, 'rgba(255,247,232,0.75)', 'center', 700);
  if (boosting) text(ctx, 'BOOST!', cx, cy - radius * 0.52, 15, '#ff9a3d', 'center');
  ctx.restore();
}

function drawStandings(ctx, race, x, y, compact = true) {
  const ranked = [...race.karts].sort((a, b) => a.position - b.position);
  const rowH = compact ? 25 : 34;
  const w = compact ? 168 : 430;
  panel(ctx, x, y, w, rowH * ranked.length + 14, 14, 'rgba(38,32,46,0.66)');
  ranked.forEach((kart, i) => {
    const ry = y + 7 + i * rowH + rowH / 2;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,210,63,0.22)';
      ctx.beginPath();
      ctx.roundRect(x + 5, ry - rowH / 2 + 1, w - 10, rowH - 2, 8);
      ctx.fill();
    }
    text(ctx, `${kart.position}`, x + 20, ry, compact ? 15 : 19, kart.position <= 3 ? GOLD : PAPER, 'center');
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.arc(x + 42, ry, compact ? 7 : 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,247,232,0.7)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    text(ctx, kart.name, x + 58, ry, compact ? 15 : 19, kart.isPlayer ? GOLD : PAPER, 'left');
    if (!compact) {
      const detail = kart.finished
        ? formatRaceTime(kart.finishTimeMs)
        : `Lap ${kart.lap} · ${kart.mangoCount} mangoes`;
      text(ctx, detail, x + w - 16, ry, 16, 'rgba(255,247,232,0.85)', 'right', 700);
    } else if (kart.finished) {
      text(ctx, 'FIN', x + w - 14, ry, 12, GOLD, 'right');
    }
  });
}

function drawRaceHud(ctx, race, w, h, ui) {
  const player = race.karts[0];
  const time = race.titleTime;

  // Lap counter + clocks, top-left.
  panel(ctx, 18, 16, 252, 108, 16);
  text(ctx, 'LAP', 40, 48, 19, GOLD, 'left');
  text(ctx, `${player.lap} / ${TOTAL_LAPS}`, 108, 50, 44, PAPER, 'left');
  text(ctx, formatRaceTime(race.time * 1000), 40, 92, 20, PAPER, 'left', 700);
  const best = player.bestLapMs === Infinity ? '--:--.---' : formatRaceTime(player.bestLapMs);
  text(ctx, `Best lap ${best}`, 158, 92, 14.5, 'rgba(255,247,232,0.8)', 'left', 700);

  // Position, top-right, huge.
  panel(ctx, w - 196, 16, 178, 108, 16);
  text(ctx, 'POSITION', w - 107, 36, 14, GOLD, 'center');
  const posColor = player.position === 1 ? GOLD : PAPER;
  text(ctx, ordinal(player.position), w - 107, 72, 50, posColor, 'center');
  text(ctx, `of ${race.karts.length}`, w - 107, 106, 14, 'rgba(255,247,232,0.8)', 'center', 700);

  // Live standings under the position plate.
  drawStandings(ctx, race, w - 186, 136, true);

  // Item slot bottom-left, mango tally above it.
  drawItemSlot(ctx, race, 22, h - 148, 104);
  panel(ctx, 22, h - 196, 104, 38, 12, 'rgba(38,32,46,0.7)');
  drawItemIcon(ctx, 'turbo', 46, h - 177, 14, time);
  text(ctx, `× ${player.mangoCount}`, 88, h - 176, 19, GOLD, 'center');

  // Minimap + speedometer bottom-right.
  drawMinimap(ctx, race, w - 246, h - 322, 228, 172);
  drawSpeedometer(ctx, race, w - 104, h - 92, 74);

  // Drift charge bar, bottom-centre.
  if (player.drift.active) {
    const charge = clamp(player.drift.charge / 0.85, 0, 1);
    const barW = 250;
    const barX = w / 2 - barW / 2;
    const barY = h - 64;
    panel(ctx, barX - 10, barY - 26, barW + 20, 52, 14, 'rgba(38,32,46,0.7)');
    text(ctx, charge >= 1 ? 'MINI-TURBO READY — RELEASE!' : 'DRIFTING…', w / 2, barY - 11, 14, charge >= 1 ? GOLD : PAPER, 'center');
    ctx.fillStyle = 'rgba(255,247,232,0.22)';
    ctx.beginPath();
    ctx.roundRect(barX, barY + 2, barW, 13, 6);
    ctx.fill();
    ctx.fillStyle = charge >= 1 ? GOLD : charge >= 0.55 ? '#ff9a3d' : '#7fd0ff';
    ctx.beginPath();
    ctx.roundRect(barX, barY + 2, barW * charge, 13, 6);
    ctx.fill();
  }

  // Wrong-way warning.
  if (player.wrongWay && race.phase === PHASE_RACE) {
    const flash = Math.sin(time * 8) > -0.2;
    if (flash) outlinedText(ctx, '⚠ WRONG WAY!', w / 2, h * 0.3, 44, '#ff5a4d');
  }

  // Off-road hint the first time it happens each race.
  if ((player.surface === 'sand' || player.surface === 'grass') && race.time < 40) {
    text(ctx, player.surface === 'sand' ? 'Sand slows you down!' : 'Grass slows you down!', w / 2, h - 110, 16, '#ffe9c4', 'center', 700);
  }

  if (ui.muted) text(ctx, 'MUTED (M)', w / 2, 30, 14, 'rgba(255,247,232,0.8)', 'center', 700);
}

function drawCountdown(ctx, race, w, h) {
  const remaining = race.countdown - 0.4;
  const shown = Math.ceil(remaining);
  // Three start lights.
  const cx = w / 2;
  const cy = h * 0.24;
  panel(ctx, cx - 128, cy - 46, 256, 92, 20, 'rgba(38,32,46,0.85)');
  for (let i = 0; i < 3; i += 1) {
    const lit = shown <= 3 - i && remaining > 0;
    ctx.fillStyle = lit ? '#e8433f' : 'rgba(255,247,232,0.18)';
    ctx.strokeStyle = 'rgba(255,247,232,0.5)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx - 72 + i * 72, cy, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (lit) {
      ctx.fillStyle = 'rgba(255,120,100,0.35)';
      ctx.beginPath();
      ctx.arc(cx - 72 + i * 72, cy, 38, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (shown >= 1 && shown <= 3) {
    const frac = remaining - Math.floor(remaining);
    const scale = 1 + (1 - frac) * 0.25;
    ctx.save();
    ctx.translate(w / 2, h * 0.405);
    ctx.scale(scale, scale);
    outlinedText(ctx, String(shown), 0, 0, 104, PAPER);
    ctx.restore();
  }
  text(ctx, 'Hold SHIFT in corners to drift · SPACE fires your item', w / 2, h - 44, 16, PAPER, 'center', 700);
}

function drawBannerAndToast(ctx, race, w, h) {
  const time = race.titleTime;
  if (race.banner && time < race.banner.until) {
    const age = time - race.banner.shownAt;
    const pop = age < 0.18 ? 0.7 + (age / 0.18) * 0.3 : 1;
    const fade = clamp((race.banner.until - time) / 0.35, 0, 1);
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(w / 2, h * 0.3);
    ctx.scale(pop, pop);
    outlinedText(ctx, race.banner.text, 0, 0, race.banner.text === 'GO!' ? 110 : 64, race.banner.text === 'GO!' ? '#7be382' : GOLD);
    if (race.banner.sub) text(ctx, race.banner.sub, 0, 52, 19, PAPER, 'center', 700);
    ctx.restore();
  }
  if (race.toast && time < race.toast.until) {
    const fade = clamp((race.toast.until - time) / 0.3, 0, 1);
    ctx.save();
    ctx.globalAlpha = fade;
    outlinedText(ctx, race.toast.text, w / 2, h * 0.42, 34, '#7be382');
    ctx.restore();
  }
}

// ---- results / podium ----

function drawResults(ctx, race, w, h, ui) {
  const player = race.karts[0];
  const time = race.titleTime;
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, 'rgba(46,20,54,0.35)');
  shade.addColorStop(1, 'rgba(46,20,54,0.62)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  const won = player.position === 1;
  outlinedText(
    ctx,
    won ? '🏆 YOU WIN!' : `FINISH — ${ordinal(player.position)}`,
    w / 2,
    74,
    62,
    won ? GOLD : PAPER,
  );
  text(
    ctx,
    `Race time ${formatRaceTime(player.finishTimeMs)} · Best lap ${formatRaceTime(player.bestLapMs)} · ${player.mangoCount} golden mangoes`,
    w / 2,
    122,
    18,
    '#ffe9c4',
    'center',
    700,
  );
  if (ui.newBest) text(ctx, '★ New personal best! ★', w / 2, 150, 18, GOLD, 'center');

  // Podium blocks with the top three karts parked on them.
  const ranked = [...race.karts].sort((a, b) => a.position - b.position);
  const podiumY = 356;
  const blocks = [
    { kart: ranked[1], x: w / 2 - 252, height: 74, label: '2' },
    { kart: ranked[0], x: w / 2 - 84, height: 112, label: '1' },
    { kart: ranked[2], x: w / 2 + 84, height: 52, label: '3' },
  ];
  for (const block of blocks) {
    if (!block.kart) continue;
    ctx.fillStyle = block.label === '1' ? '#ffb62e' : block.label === '2' ? '#c9ced9' : '#d98a4b';
    ctx.strokeStyle = 'rgba(38,32,46,0.45)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(block.x, podiumY - block.height, 168, block.height, 10);
    ctx.fill();
    ctx.stroke();
    outlinedText(ctx, block.label, block.x + 84, podiumY - block.height / 2, 44, PAPER);
    const parked = { ...block.kart, x: block.x + 84, y: podiumY - block.height - 34, heading: -Math.PI / 2, steerVisual: 0, shieldTime: 0, starTime: 0 };
    drawKart(ctx, parked, time, 1.25);
    text(ctx, block.kart.name, block.x + 84, podiumY - block.height - 86, 19, block.kart.isPlayer ? GOLD : PAPER, 'center');
  }

  // Full standings table.
  drawStandings(ctx, race, w / 2 - 215, podiumY + 26, false);

  const layout = resultsLayout(w, h);
  drawButton(ctx, layout.againButton, 'RACE AGAIN (R)', ui.mouse, true);
  drawButton(ctx, layout.titleButton, 'TITLE SCREEN', ui.mouse, false);
}

function drawPause(ctx, race, w, h, ui) {
  ctx.fillStyle = 'rgba(30,18,40,0.55)';
  ctx.fillRect(0, 0, w, h);
  panel(ctx, w / 2 - 230, h / 2 - 190, 460, 420, 22, 'rgba(38,32,46,0.92)');
  outlinedText(ctx, 'PAUSED', w / 2, h / 2 - 128, 48, PAPER);
  text(ctx, GAME_TITLE, w / 2, h / 2 - 88, 16, GOLD, 'center', 700);
  const layout = pauseLayout(w, h);
  drawButton(ctx, layout.resumeButton, 'RESUME (P)', ui.mouse, true);
  drawButton(ctx, layout.restartButton, 'RESTART RACE (R)', ui.mouse, false);
  drawButton(ctx, layout.quitButton, 'QUIT TO TITLE', ui.mouse, false);
  text(
    ctx,
    'WASD drive · SHIFT drift · SPACE item · M mute',
    w / 2,
    h / 2 + 196,
    14.5,
    'rgba(255,247,232,0.8)',
    'center',
    700,
  );
}

/**
 * Draw whichever interface the current phase needs.
 * ui: { mouse, paintIndex, bestMs, newBest, muted, paused }
 */
export function drawHud(ctx, race, w, h, ui) {
  if (race.phase === PHASE_TITLE) {
    drawTitle(ctx, race, w, h, ui);
    return;
  }
  if (race.phase === PHASE_COUNTDOWN || race.phase === PHASE_RACE) {
    drawRaceHud(ctx, race, w, h, ui);
    if (race.phase === PHASE_COUNTDOWN) drawCountdown(ctx, race, w, h);
    drawBannerAndToast(ctx, race, w, h);
  } else if (race.phase === PHASE_FINISHED) {
    drawResults(ctx, race, w, h, ui);
    drawBannerAndToast(ctx, race, w, h);
  }
  if (ui.paused) drawPause(ctx, race, w, h, ui);
}
