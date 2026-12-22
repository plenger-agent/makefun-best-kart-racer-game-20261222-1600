// World rendering: the sunset island, ocean, tarmac with kerbs, scenery
// (palms, grandstand, lighthouse, tents, boats), item boxes and mangoes,
// peels and coconuts, the eight karts, and the overhead gantry and bunting.
// Everything is procedural canvas drawing — no image assets at all.

import { PALETTE, TRACK, clamp, createRandom } from './config.js';
import { ISLAND, GRASS, outlinePoint } from './track.js';
import { drawSkidMarks, drawParticles, drawStarShape } from './particles.js';
import { ITEMS } from './items.js';

export const FONT_STACK = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';

export function font(size, weight = 800) {
  return `${weight} ${size}px ${FONT_STACK}`;
}

// Deterministic decoration fields generated once (grass patches, wave glints).
const grassPatches = (() => {
  const random = createRandom(9917);
  const patches = [];
  for (let i = 0; i < 90; i += 1) {
    patches.push({
      x: GRASS.cx + (random() * 2 - 1) * GRASS.rx * 0.94,
      y: GRASS.cy + (random() * 2 - 1) * GRASS.ry * 0.94,
      rx: 60 + random() * 170,
      ry: 34 + random() * 90,
      light: random() < 0.5,
    });
  }
  return patches;
})();

const clouds = (() => {
  const random = createRandom(4242);
  const list = [];
  for (let i = 0; i < 9; i += 1) {
    list.push({
      x: (random() * 2 - 1) * 1900,
      y: (random() * 2 - 1) * 1300,
      scale: 0.8 + random() * 1.5,
      speed: 9 + random() * 14,
      puffs: Array.from({ length: 5 }, () => ({
        dx: (random() * 2 - 1) * 90,
        dy: (random() * 2 - 1) * 26,
        r: 34 + random() * 44,
      })),
    });
  }
  return list;
})();

/** Trace a wobbled-ellipse blob path. */
function blobPath(ctx, blob, phase, scale = 1) {
  ctx.beginPath();
  const steps = 72;
  for (let i = 0; i <= steps; i += 1) {
    const angle = (i / steps) * Math.PI * 2;
    const point = outlinePoint(blob, angle, phase, scale);
    if (i === 0) ctx.moveTo(point.x, point.y);
    else ctx.lineTo(point.x, point.y);
  }
  ctx.closePath();
}

/** Cached Path2D strokes for the road surface and edges. */
function roadPaths(track) {
  if (track.renderCache) return track.renderCache;
  const centre = new Path2D();
  track.samples.forEach((sample, index) => {
    if (index === 0) centre.moveTo(sample.x, sample.y);
    else centre.lineTo(sample.x, sample.y);
  });
  centre.closePath();
  const leftEdge = new Path2D();
  const rightEdge = new Path2D();
  track.samples.forEach((sample, index) => {
    const lx = sample.x + sample.nx * (TRACK.halfWidth - 3);
    const ly = sample.y + sample.ny * (TRACK.halfWidth - 3);
    const rx = sample.x - sample.nx * (TRACK.halfWidth - 3);
    const ry = sample.y - sample.ny * (TRACK.halfWidth - 3);
    if (index === 0) {
      leftEdge.moveTo(lx, ly);
      rightEdge.moveTo(rx, ry);
    } else {
      leftEdge.lineTo(lx, ly);
      rightEdge.lineTo(rx, ry);
    }
  });
  leftEdge.closePath();
  rightEdge.closePath();
  track.renderCache = { centre, leftEdge, rightEdge };
  return track.renderCache;
}

function drawOcean(ctx, view, time) {
  const gradient = ctx.createLinearGradient(view.x, view.y, view.x, view.y + view.h);
  gradient.addColorStop(0, PALETTE.oceanShallow);
  gradient.addColorStop(0.55, PALETTE.oceanDeep);
  gradient.addColorStop(1, '#0d4a70');
  ctx.fillStyle = gradient;
  ctx.fillRect(view.x - 40, view.y - 40, view.w + 80, view.h + 80);

  // Sun glints: a deterministic jittered grid of short strokes that shimmer.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,214,150,0.5)';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  const cell = 150;
  const startX = Math.floor(view.x / cell) * cell;
  const startY = Math.floor(view.y / cell) * cell;
  for (let gx = startX; gx < view.x + view.w + cell; gx += cell) {
    for (let gy = startY; gy < view.y + view.h + cell; gy += cell) {
      const hash = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const wobble = Math.sin(time * 1.7 + frac * 20) * 7;
      const x = gx + frac * 90 + wobble;
      const y = gy + ((frac * 7) % 1) * 90;
      const length = 16 + frac * 30;
      ctx.globalAlpha = 0.16 + 0.3 * (0.5 + 0.5 * Math.sin(time * 2.2 + frac * 30));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + length, y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawIsland(ctx, time) {
  // Foam rings lapping the shore.
  for (let ring = 0; ring < 3; ring += 1) {
    const scale = 1.012 + ring * 0.02 + Math.sin(time * 1.3 - ring) * 0.004;
    blobPath(ctx, ISLAND, 1.7, scale);
    ctx.strokeStyle = `rgba(255,252,240,${0.5 - ring * 0.14})`;
    ctx.lineWidth = 7 - ring * 1.6;
    ctx.stroke();
  }
  // Sand, with a shaded wet band at the waterline.
  blobPath(ctx, ISLAND, 1.7, 1.0);
  ctx.fillStyle = PALETTE.sand;
  ctx.fill();
  blobPath(ctx, ISLAND, 1.7, 0.985);
  ctx.strokeStyle = PALETTE.sandShade;
  ctx.lineWidth = 26;
  ctx.stroke();
  // Grass infield with mown patches.
  blobPath(ctx, GRASS, 4.2, 1.0);
  ctx.fillStyle = PALETTE.grass;
  ctx.fill();
  ctx.save();
  blobPath(ctx, GRASS, 4.2, 1.0);
  ctx.clip();
  for (const patch of grassPatches) {
    ctx.fillStyle = patch.light ? 'rgba(140,210,110,0.20)' : 'rgba(46,110,52,0.18)';
    ctx.beginPath();
    ctx.ellipse(patch.x, patch.y, patch.rx, patch.ry, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRoad(ctx, track) {
  const paths = roadPaths(track);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Kerbs: white base, red dashes over it.
  ctx.strokeStyle = PALETTE.kerbWhite;
  ctx.lineWidth = (TRACK.halfWidth + TRACK.kerbWidth) * 2;
  ctx.stroke(paths.centre);
  ctx.strokeStyle = PALETTE.kerbRed;
  ctx.setLineDash([52, 52]);
  ctx.stroke(paths.centre);
  ctx.setLineDash([]);
  // Tarmac with a subtle two-tone: darker base, lighter running surface.
  ctx.strokeStyle = PALETTE.tarmacDark;
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke(paths.centre);
  ctx.strokeStyle = PALETTE.tarmac;
  ctx.lineWidth = TRACK.halfWidth * 2 - 14;
  ctx.stroke(paths.centre);
  // Edge lines and the dashed centre line.
  ctx.strokeStyle = PALETTE.tarmacLine;
  ctx.lineWidth = 4;
  ctx.stroke(paths.leftEdge);
  ctx.stroke(paths.rightEdge);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 5;
  ctx.setLineDash([30, 40]);
  ctx.stroke(paths.centre);
  ctx.setLineDash([]);
  ctx.restore();

  // Grid slot boxes behind the line.
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  for (const slot of track.gridSlots) {
    ctx.save();
    ctx.translate(slot.x, slot.y);
    ctx.rotate(slot.heading);
    ctx.strokeRect(-30, -22, 60, 44);
    ctx.restore();
  }
  ctx.restore();

  // Chequered start/finish line.
  const line = track.startLine;
  ctx.save();
  ctx.translate(line.x, line.y);
  ctx.rotate(line.heading);
  const rows = 2;
  const cols = 10;
  const cellW = 15;
  const cellH = (TRACK.halfWidth * 2) / cols;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8f4ea' : '#26202e';
      ctx.fillRect(-cellW + r * cellW, -TRACK.halfWidth + c * cellH, cellW, cellH);
    }
  }
  ctx.restore();
}

function inView(view, x, y, margin = 140) {
  return x > view.x - margin && x < view.x + view.w + margin && y > view.y - margin && y < view.y + view.h + margin;
}

function drawPalm(ctx, palm, time) {
  const sway = Math.sin(time * 1.1 + palm.phase) * 3;
  ctx.save();
  ctx.translate(palm.x, palm.y);
  ctx.scale(palm.size, palm.size);
  // Long sunset shadow.
  ctx.fillStyle = 'rgba(70,40,20,0.28)';
  ctx.beginPath();
  ctx.ellipse(26, 14, 40, 15, 0.5, 0, Math.PI * 2);
  ctx.fill();
  // Trunk leaning with the sea breeze.
  ctx.strokeStyle = PALETTE.palmTrunk;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(palm.lean * 22, -12, palm.lean * 40 + sway * 0.4, -26);
  ctx.stroke();
  const crownX = palm.lean * 40 + sway * 0.4;
  const crownY = -26;
  // Fronds.
  for (let i = 0; i < palm.fronds; i += 1) {
    const angle = (i / palm.fronds) * Math.PI * 2 + palm.phase;
    const reach = 40 + Math.sin(palm.phase + i * 2.3) * 7;
    const tipX = crownX + Math.cos(angle) * reach + sway;
    const tipY = crownY + Math.sin(angle) * reach * 0.72 + 12;
    ctx.strokeStyle = i % 2 === 0 ? PALETTE.palmLeaf : PALETTE.palmLeafLight;
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(crownX, crownY);
    ctx.quadraticCurveTo(
      crownX + Math.cos(angle) * reach * 0.6,
      crownY + Math.sin(angle) * reach * 0.45 - 9,
      tipX,
      tipY,
    );
    ctx.stroke();
  }
  // Coconuts at the crown.
  ctx.fillStyle = '#6b4423';
  for (const [dx, dy] of [[-5, 2], [5, 3], [0, 7]]) {
    ctx.beginPath();
    ctx.arc(crownX + dx, crownY + dy, 4.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGrandstand(ctx, stand, time) {
  ctx.save();
  ctx.translate(stand.x, stand.y);
  const w = stand.width;
  const d = stand.depth;
  // Base and tiers.
  ctx.fillStyle = 'rgba(70,40,20,0.25)';
  ctx.fillRect(-w / 2 + 14, -d / 2 + 18, w, d);
  ctx.fillStyle = '#e8ddc8';
  ctx.fillRect(-w / 2, -d / 2, w, d);
  const crowdColors = ['#e8433f', '#ffb62e', '#2b7fd4', '#2e9e5b', '#e563b8', '#fff3d6', '#7b5cd6'];
  const random = createRandom(stand.seed);
  for (let row = 0; row < stand.rows; row += 1) {
    const y = -d / 2 + 12 + row * ((d - 20) / stand.rows);
    ctx.fillStyle = row % 2 === 0 ? '#d9cbae' : '#cdbb96';
    ctx.fillRect(-w / 2 + 6, y - 6, w - 12, (d - 20) / stand.rows);
    for (let seat = 0; seat < 46; seat += 1) {
      const x = -w / 2 + 18 + seat * ((w - 36) / 45) + (random() - 0.5) * 5;
      const bob = Math.sin(time * 3.4 + seat * 1.3 + row * 2.1) * 1.8;
      ctx.fillStyle = crowdColors[Math.floor(random() * crowdColors.length)];
      ctx.beginPath();
      ctx.arc(x, y + bob, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f2c79b';
      ctx.beginPath();
      ctx.arc(x, y - 4.4 + bob, 2.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Roof and banner.
  ctx.fillStyle = '#c23b34';
  ctx.fillRect(-w / 2 - 10, d / 2 - 4, w + 20, 16);
  ctx.fillStyle = '#fff7e8';
  ctx.fillRect(-w / 2 - 10, d / 2 + 12, w + 20, 30);
  ctx.fillStyle = '#c23b34';
  ctx.font = font(21, 900);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('MANGO COAST GRAND PRIX', 0, d / 2 + 28);
  ctx.restore();
}

function drawLighthouse(ctx, lighthouse, time) {
  ctx.save();
  ctx.translate(lighthouse.x, lighthouse.y);
  ctx.fillStyle = 'rgba(70,40,20,0.25)';
  ctx.beginPath();
  ctx.ellipse(30, 18, 62, 24, 0.4, 0, Math.PI * 2);
  ctx.fill();
  // Rotating light beam over the water.
  const beamAngle = time * 0.5;
  const beam = ctx.createRadialGradient(0, 0, 10, 0, 0, 420);
  beam.addColorStop(0, 'rgba(255,240,180,0.4)');
  beam.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 420, beamAngle - 0.16, beamAngle + 0.16);
  ctx.closePath();
  ctx.fill();
  // Striped tower seen from above: concentric rings, lamp room on top.
  const rings = [
    [46, '#f6f1e7'],
    [40, '#d8443c'],
    [33, '#f6f1e7'],
    [26, '#d8443c'],
    [19, '#37404f'],
  ];
  for (const [radius, color] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  const glow = 0.65 + 0.35 * Math.sin(time * 2.4);
  ctx.fillStyle = `rgba(255,226,130,${glow})`;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawScenery(ctx, race, view, time) {
  const scenery = race.track.scenery;
  // Boats on the water.
  for (const boat of scenery.boats) {
    if (!inView(view, boat.x, boat.y, 220)) continue;
    ctx.save();
    ctx.translate(boat.x, boat.y + Math.sin(time * 1.4 + boat.phase) * 3);
    ctx.rotate(boat.heading + Math.sin(time * 0.7 + boat.phase) * 0.08);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-30, 0, 34, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = boat.color;
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.quadraticCurveTo(6, 13, -26, 10);
    ctx.lineTo(-26, -10);
    ctx.quadraticCurveTo(6, -13, 30, 0);
    ctx.fill();
    ctx.fillStyle = '#fff7e8';
    ctx.beginPath();
    ctx.moveTo(2, 0);
    ctx.lineTo(-16, 0);
    ctx.lineTo(-2, -30);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Rocks and umbrellas on the sand.
  for (const rock of scenery.rocks) {
    if (!inView(view, rock.x, rock.y)) continue;
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.fillStyle = 'rgba(70,40,20,0.22)';
    ctx.beginPath();
    ctx.ellipse(rock.size * 0.5, rock.size * 0.35, rock.size, rock.size * 0.5, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9a8f85';
    ctx.beginPath();
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2;
      const r = rock.size * (0.7 + 0.3 * Math.sin(rock.seed + i * 2.7));
      const x = Math.cos(angle) * r;
      const y = Math.sin(angle) * r * 0.78;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.ellipse(-rock.size * 0.25, -rock.size * 0.3, rock.size * 0.45, rock.size * 0.28, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const umbrella of scenery.umbrellas) {
    if (!inView(view, umbrella.x, umbrella.y)) continue;
    ctx.save();
    ctx.translate(umbrella.x, umbrella.y);
    ctx.fillStyle = 'rgba(70,40,20,0.25)';
    ctx.beginPath();
    ctx.ellipse(16, 10, 30, 13, 0.4, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? umbrella.color : '#fff7e8';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 27, umbrella.angle + (i / 8) * Math.PI * 2, umbrella.angle + ((i + 1) / 8) * Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#8a5a33';
    ctx.beginPath();
    ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Festival tents in the infield.
  for (const tent of scenery.tents) {
    if (!inView(view, tent.x, tent.y, 200)) continue;
    ctx.save();
    ctx.translate(tent.x, tent.y);
    ctx.fillStyle = 'rgba(40,60,30,0.3)';
    ctx.beginPath();
    ctx.ellipse(24, 16, 66, 30, 0.4, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? tent.color : '#fff7e8';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 58, (i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(38,32,46,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = tent.color;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(20, -7 + Math.sin(time * 5 + tent.x) * 2);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Bushes and flowers.
  for (const bush of scenery.bushes) {
    if (!inView(view, bush.x, bush.y)) continue;
    ctx.save();
    ctx.translate(bush.x, bush.y);
    ctx.fillStyle = 'rgba(40,60,30,0.28)';
    ctx.beginPath();
    ctx.ellipse(bush.size * 0.5, bush.size * 0.35, bush.size, bush.size * 0.5, 0.4, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i += 1) {
      const angle = bush.phase + (i / 5) * Math.PI * 2;
      ctx.fillStyle = i % 2 === 0 ? '#3f7d38' : '#4c9445';
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * bush.size * 0.45, Math.sin(angle) * bush.size * 0.36, bush.size * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const flower of scenery.flowers) {
    if (!inView(view, flower.x, flower.y, 40)) continue;
    ctx.fillStyle = flower.hue;
    ctx.beginPath();
    ctx.arc(flower.x, flower.y, flower.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff7e8';
    ctx.beginPath();
    ctx.arc(flower.x, flower.y, flower.size * 0.42, 0, Math.PI * 2);
    ctx.fill();
  }
  drawGrandstand(ctx, scenery.grandstand, time);
  drawLighthouse(ctx, scenery.lighthouse, time);
  for (const palm of scenery.palms) {
    if (inView(view, palm.x, palm.y, 200)) drawPalm(ctx, palm, time);
  }
}

/** Icon for an item, centred at (x, y) with the given radius. Shared with HUD. */
export function drawItemIcon(ctx, item, x, y, radius, time = 0) {
  ctx.save();
  ctx.translate(x, y);
  const s = radius / 20;
  ctx.scale(s, s);
  if (item === 'turbo') {
    // Mango with speed lines.
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const dy of [-8, 0, 8]) {
      ctx.beginPath();
      ctx.moveTo(-19, dy);
      ctx.lineTo(-9, dy);
      ctx.stroke();
    }
    ctx.fillStyle = '#ff9a3d';
    ctx.beginPath();
    ctx.ellipse(4, 2, 12, 10, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb62e';
    ctx.beginPath();
    ctx.ellipse(1, -2, 7, 5.5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2e9e5b';
    ctx.beginPath();
    ctx.ellipse(10, -9, 6, 3, -0.6, 0, Math.PI * 2);
    ctx.fill();
  } else if (item === 'shield') {
    ctx.fillStyle = 'rgba(127,208,255,0.4)';
    ctx.strokeStyle = '#bfe8ff';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath();
    ctx.arc(0, 2, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a2c12';
    for (const [dx, dy] of [[-3, -1], [3, -1], [0, 3]]) {
      ctx.beginPath();
      ctx.arc(dx, dy + 2, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 12.5, Math.PI * 1.05, Math.PI * 1.45);
    ctx.stroke();
  } else if (item === 'peel') {
    ctx.fillStyle = '#ffd23f';
    for (const angle of [-0.9, -0.3, 0.3, 0.9]) {
      ctx.save();
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.ellipse(0, -9, 4.6, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#f2b705';
    ctx.beginPath();
    ctx.arc(0, 3, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-1.6, -4, 3.2, 6);
  } else if (item === 'coconut') {
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath();
    ctx.arc(-2, 2, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#96622f';
    ctx.beginPath();
    ctx.ellipse(-6, -3, 6, 4.4, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a2c12';
    for (const [dx, dy] of [[-5, 0], [1, 0], [-2, 5]]) {
      ctx.beginPath();
      ctx.arc(dx, dy + 2, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const dy of [-7, 1, 9]) {
      ctx.beginPath();
      ctx.moveTo(11, dy);
      ctx.lineTo(19, dy);
      ctx.stroke();
    }
  } else if (item === 'star') {
    const pulse = 1 + Math.sin(time * 6) * 0.08;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = '#ffe45e';
    ctx.strokeStyle = '#e8a00c';
    ctx.lineWidth = 2.2;
    drawStarShape(ctx, 17);
    ctx.stroke();
    ctx.fillStyle = '#7a4a00';
    ctx.beginPath();
    ctx.arc(-4.5, -1.5, 1.9, 0, Math.PI * 2);
    ctx.arc(4.5, -1.5, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a4a00';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 1.5, 5, 0.25, Math.PI - 0.25);
    ctx.stroke();
  }
  ctx.restore();
}

function drawItemField(ctx, race, view, time) {
  const field = race.items;
  // Golden mangoes.
  for (const mango of field.mangoes) {
    if (!mango.active || !inView(view, mango.x, mango.y, 80)) continue;
    const bob = Math.sin(time * 3 + mango.phase) * 3;
    ctx.save();
    ctx.translate(mango.x, mango.y + bob);
    ctx.fillStyle = 'rgba(255,182,46,0.3)';
    ctx.beginPath();
    ctx.arc(0, 0, 19 + Math.sin(time * 4 + mango.phase) * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb62e';
    ctx.beginPath();
    ctx.ellipse(0, 1, 11, 9.5, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd23f';
    ctx.beginPath();
    ctx.ellipse(-3, -3, 6, 4.6, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2e9e5b';
    ctx.beginPath();
    ctx.ellipse(6, -8, 5.6, 2.8, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Item boxes: spinning rainbow cubes with a question mark.
  for (const box of field.boxes) {
    if (!box.active || !inView(view, box.x, box.y, 100)) continue;
    const bob = Math.sin(time * 2.6 + box.phase) * 4;
    const hue = (time * 90 + box.index * 47) % 360;
    ctx.save();
    ctx.translate(box.x, box.y + bob);
    ctx.fillStyle = 'rgba(38,32,46,0.3)';
    ctx.beginPath();
    ctx.ellipse(4, 24 - bob, 20, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `hsla(${hue}, 95%, 68%, 0.35)`;
    ctx.beginPath();
    ctx.arc(0, 0, 30 + Math.sin(time * 5 + box.phase) * 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(Math.sin(time * 2.2 + box.phase) * 0.16);
    const grad = ctx.createLinearGradient(-19, -19, 19, 19);
    grad.addColorStop(0, `hsl(${hue}, 95%, 72%)`);
    grad.addColorStop(0.5, `hsl(${(hue + 70) % 360}, 95%, 62%)`);
    grad.addColorStop(1, `hsl(${(hue + 150) % 360}, 95%, 66%)`);
    ctx.fillStyle = grad;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-19, -19, 38, 38, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = font(27, 900);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(38,32,46,0.45)';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 2;
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }
  // Peels waiting on the tarmac.
  for (const peel of field.peels) {
    if (!inView(view, peel.x, peel.y, 80)) continue;
    const fade = peel.age > 22 ? (Math.sin(time * 10) > 0 ? 1 : 0.35) : 1;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.translate(peel.x, peel.y);
    ctx.fillStyle = 'rgba(38,32,46,0.3)';
    ctx.beginPath();
    ctx.ellipse(3, 6, 17, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    drawItemIcon(ctx, 'peel', 0, 0, 21, time);
    ctx.restore();
  }
  // Coconuts in flight, with a motion streak.
  for (const coconut of field.coconuts) {
    ctx.save();
    const speed = Math.hypot(coconut.vx, coconut.vy) || 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(coconut.x - (coconut.vx / speed) * 52, coconut.y - (coconut.vy / speed) * 52);
    ctx.lineTo(coconut.x, coconut.y);
    ctx.stroke();
    ctx.translate(coconut.x, coconut.y);
    ctx.rotate(coconut.spin);
    ctx.fillStyle = '#7a4a21';
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#96622f';
    ctx.beginPath();
    ctx.ellipse(-4.5, -4.5, 6.5, 4.6, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4a2c12';
    for (const [dx, dy] of [[-4, -1], [3, -1], [0, 4.5]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** One kart, drawn pointing along +x in its local frame. */
export function drawKart(ctx, kart, time, scale = 1) {
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.scale(scale, scale);
  // Ground shadow, offset toward the sunset.
  ctx.fillStyle = 'rgba(50,30,18,0.34)';
  ctx.beginPath();
  ctx.ellipse(9, 11, 31, 19, kart.heading, 0, Math.PI * 2);
  ctx.fill();
  // Player marker ring.
  if (kart.isPlayer) {
    ctx.strokeStyle = 'rgba(255,210,63,0.9)';
    ctx.lineWidth = 3;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -time * 26;
    ctx.beginPath();
    ctx.arc(0, 0, 37, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.rotate(kart.heading);

  const star = kart.starTime > 0;
  const bodyColor = star
    ? `hsl(${(time * 420 + kart.index * 60) % 360}, 92%, 60%)`
    : kart.color;

  // Wheels (front pair steers).
  const wheel = (x, y, steerAngle) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steerAngle);
    ctx.fillStyle = '#26202e';
    ctx.beginPath();
    ctx.roundRect(-9, -5.5, 18, 11, 4);
    ctx.fill();
    ctx.fillStyle = '#8d93a5';
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  wheel(17, -17, kart.steerVisual * 0.5);
  wheel(17, 17, kart.steerVisual * 0.5);
  wheel(-17, -18, 0);
  wheel(-17, 18, 0);

  // Rear spoiler.
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.roundRect(-31, -19, 9, 38, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(38,32,46,0.35)';
  ctx.fillRect(-31, -3, 9, 6);

  // Body: tapered nose, wide rear haunches.
  ctx.fillStyle = bodyColor;
  ctx.strokeStyle = 'rgba(38,32,46,0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(29, -11, 16, -14);
  ctx.lineTo(-8, -17);
  ctx.quadraticCurveTo(-24, -18, -25, -9);
  ctx.lineTo(-25, 9);
  ctx.quadraticCurveTo(-24, 18, -8, 17);
  ctx.lineTo(16, 14);
  ctx.quadraticCurveTo(29, 11, 30, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Nose stripe and side pods.
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.quadraticCurveTo(24, -6, 12, -6.5);
  ctx.lineTo(12, 6.5);
  ctx.quadraticCurveTo(24, 6, 30, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-14, -19, 20, 6, 3);
  ctx.roundRect(-14, 13, 20, 6, 3);
  ctx.fill();
  // Number roundel on the nose.
  ctx.fillStyle = '#fff7e8';
  ctx.beginPath();
  ctx.arc(19, 0, 7.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#26202e';
  ctx.font = font(11, 900);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(kart.index + 1), 19, 0.5);
  // Seat and driver.
  ctx.fillStyle = '#33303f';
  ctx.beginPath();
  ctx.roundRect(-16, -10, 19, 20, 6);
  ctx.fill();
  ctx.fillStyle = kart.accent;
  ctx.beginPath();
  ctx.ellipse(-6, 0, 9.5, 10.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Arms to the wheel.
  ctx.strokeStyle = kart.accent;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(5, -6);
  ctx.moveTo(-4, 8);
  ctx.lineTo(5, 6);
  ctx.stroke();
  ctx.strokeStyle = '#26202e';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(7, 0, 6.4, 0, Math.PI * 2);
  ctx.stroke();
  // Helmet with a stripe and visor.
  ctx.fillStyle = kart.helmet;
  ctx.strokeStyle = 'rgba(38,32,46,0.35)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-6, 0, 9.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = bodyColor;
  ctx.beginPath();
  ctx.ellipse(-6, 0, 9.6, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d2733';
  ctx.beginPath();
  ctx.ellipse(0.5, 0, 4.6, 6.8, 0, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  // Exhausts.
  ctx.fillStyle = '#8d93a5';
  ctx.beginPath();
  ctx.arc(-26, -8, 3.4, 0, Math.PI * 2);
  ctx.arc(-26, 8, 3.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Shield bubble and star aura ride above the body.
  ctx.save();
  ctx.translate(kart.x, kart.y);
  ctx.scale(scale, scale);
  if (kart.shieldTime > 0) {
    const wobble = 1 + Math.sin(time * 5 + kart.index) * 0.04;
    const fade = kart.shieldTime < 2 ? (Math.sin(time * 12) > 0 ? 1 : 0.4) : 1;
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(127,208,255,0.24)';
    ctx.strokeStyle = 'rgba(191,232,255,0.95)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 40 * wobble, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 33 * wobble, Math.PI * 1.02, Math.PI * 1.42);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (star) {
    ctx.fillStyle = 'rgba(255,228,94,0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, 44 + Math.sin(time * 9) * 4, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 3; i += 1) {
      const angle = time * 4.4 + (i / 3) * Math.PI * 2;
      ctx.fillStyle = '#ffe45e';
      ctx.save();
      ctx.translate(Math.cos(angle) * 40, Math.sin(angle) * 40);
      drawStarShape(ctx, 7);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** Name plate and held-item bubble above a kart (screen-aligned). */
function drawKartLabels(ctx, race, time) {
  for (const kart of race.karts) {
    ctx.save();
    ctx.translate(kart.x, kart.y - 52);
    if (kart.isPlayer) {
      // Bouncing marker arrow.
      const bounce = Math.sin(time * 5) * 4;
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = 'rgba(38,32,46,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -2 + bounce);
      ctx.lineTo(-11, -20 + bounce);
      ctx.lineTo(11, -20 + bounce);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.font = font(14, 900);
      const width = ctx.measureText(kart.name).width + 18;
      ctx.fillStyle = 'rgba(38,32,46,0.62)';
      ctx.beginPath();
      ctx.roundRect(-width / 2, -13, width, 24, 12);
      ctx.fill();
      ctx.fillStyle = kart.color;
      ctx.beginPath();
      ctx.arc(-width / 2 + 11, -1, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff7e8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(kart.name, 5, 0);
    }
    // Held item bubble so rivals telegraph their threats.
    if (kart.item && !kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,247,232,0.92)';
      ctx.strokeStyle = 'rgba(38,32,46,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(30, -22, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawItemIcon(ctx, kart.item, 30, -22, 12.5, time);
    }
    ctx.restore();
  }
}

/** Start gantry: posts under the karts, banner over them. */
function drawGantryPosts(ctx, track) {
  const line = track.startLine;
  ctx.save();
  ctx.translate(line.x, line.y);
  ctx.rotate(line.heading);
  for (const side of [-1, 1]) {
    const y = side * (TRACK.halfWidth + 30);
    ctx.fillStyle = 'rgba(70,40,20,0.3)';
    ctx.beginPath();
    ctx.ellipse(10, y + 8, 20, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#37404f';
    ctx.beginPath();
    ctx.roundRect(-9, y - 9, 18, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#ffb62e';
    ctx.beginPath();
    ctx.arc(0, y, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGantryBanner(ctx, track, time) {
  const line = track.startLine;
  ctx.save();
  ctx.translate(line.x, line.y);
  ctx.rotate(line.heading);
  const half = TRACK.halfWidth + 34;
  // Banner cloth with a gentle wave, chequered trim top and bottom.
  ctx.fillStyle = 'rgba(50,30,18,0.3)';
  ctx.fillRect(-23 + 14, -half + 18, 46, half * 2);
  const gradient = ctx.createLinearGradient(0, -half, 0, half);
  gradient.addColorStop(0, '#e8433f');
  gradient.addColorStop(0.5, '#ff7a2e');
  gradient.addColorStop(1, '#e8433f');
  ctx.fillStyle = gradient;
  ctx.fillRect(-23, -half, 46, half * 2);
  for (let i = 0; i < 16; i += 1) {
    const y = -half + (i / 16) * half * 2;
    ctx.fillStyle = i % 2 === 0 ? '#26202e' : '#f8f4ea';
    ctx.fillRect(-23, y, 8, (half * 2) / 16);
    ctx.fillStyle = i % 2 === 0 ? '#f8f4ea' : '#26202e';
    ctx.fillRect(15, y, 8, (half * 2) / 16);
  }
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#fff7e8';
  ctx.font = font(27, 900);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(38,32,46,0.55)';
  ctx.shadowOffsetY = 2;
  ctx.fillText('★ MANGO COAST GRAND PRIX ★', 0, 1);
  ctx.restore();
  // Pennant flags fluttering off the posts.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i += 1) {
      const y = side * (half - 6 - i * 4);
      const flutter = Math.sin(time * 6 + i * 1.7 + side) * 5;
      ctx.fillStyle = ['#ffd23f', '#2e9e5b', '#2b7fd4'][i];
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(30 + flutter, y + side * 9);
      ctx.lineTo(0, y + side * 17);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Bunting strings across the start straight, above the karts. */
function drawBunting(ctx, race, time) {
  const poles = race.track.scenery.bunting;
  const colors = ['#e8433f', '#ffb62e', '#2e9e5b', '#2b7fd4', '#e563b8', '#ffd23f'];
  ctx.save();
  for (let i = 0; i + 1 < poles.length; i += 2) {
    const a = poles[i];
    const b = poles[i + 1];
    ctx.strokeStyle = 'rgba(38,32,46,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 + 16, b.x, b.y);
    ctx.stroke();
    const flags = 11;
    for (let f = 1; f < flags; f += 1) {
      const t = f / flags;
      const x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * ((a.x + b.x) / 2) + t * t * b.x;
      const y =
        (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * ((a.y + b.y) / 2 + 16) + t * t * b.y;
      const sway = Math.sin(time * 4 + f * 1.3 + i) * 3;
      ctx.fillStyle = colors[(f + i) % colors.length];
      ctx.beginPath();
      ctx.moveTo(x - 8, y);
      ctx.lineTo(x + 8, y);
      ctx.lineTo(x + sway, y + 17);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawClouds(ctx, view, time) {
  ctx.save();
  for (const cloud of clouds) {
    const driftX = ((cloud.x + time * cloud.speed + 2200) % 4400) - 2200;
    const x = driftX;
    const y = cloud.y;
    if (!inView(view, x, y, 420)) continue;
    // Cloud shadow on the ground, then the cloud itself offset up-sun.
    ctx.fillStyle = 'rgba(60,40,60,0.13)';
    for (const puff of cloud.puffs) {
      ctx.beginPath();
      ctx.ellipse(x + puff.dx * cloud.scale + 70, y + puff.dy * cloud.scale + 46, puff.r * cloud.scale, puff.r * 0.55 * cloud.scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,240,225,0.5)';
    for (const puff of cloud.puffs) {
      ctx.beginPath();
      ctx.ellipse(x + puff.dx * cloud.scale, y + puff.dy * cloud.scale, puff.r * cloud.scale, puff.r * 0.58 * cloud.scale, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Draw the whole world for the current camera. `width`/`height` are the
 * canvas pixel size; the camera transform is applied and undone inside.
 */
export function drawWorld(ctx, race, width, height) {
  const time = race.titleTime;
  const camera = race.camera;
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  const view = {
    x: camera.x - width / 2 / camera.zoom,
    y: camera.y - height / 2 / camera.zoom,
    w: width / camera.zoom,
    h: height / camera.zoom,
  };

  drawOcean(ctx, view, time);
  drawIsland(ctx, time);
  drawRoad(ctx, race.track);
  drawSkidMarks(ctx, race.particles.skids);
  drawScenery(ctx, race, view, time);
  drawItemField(ctx, race, view, time);
  drawGantryPosts(ctx, race.track);
  // Karts sorted by y so overlaps read naturally.
  const sorted = [...race.karts].sort((a, b) => a.y - b.y);
  for (const kart of sorted) drawKart(ctx, kart, time);
  drawParticles(ctx, race.particles.particles);
  drawKartLabels(ctx, race, time);
  drawBunting(ctx, race, time);
  drawGantryBanner(ctx, race.track, time);
  drawClouds(ctx, view, time);
  ctx.restore();

  // Sunset grade + vignette in screen space.
  const grade = ctx.createLinearGradient(0, 0, width * 0.4, height);
  grade.addColorStop(0, 'rgba(255,140,60,0.13)');
  grade.addColorStop(0.5, 'rgba(255,120,90,0.05)');
  grade.addColorStop(1, 'rgba(90,40,110,0.12)');
  ctx.fillStyle = grade;
  ctx.fillRect(0, 0, width, height);
  const vignette = ctx.createRadialGradient(
    width / 2, height / 2, Math.min(width, height) * 0.42,
    width / 2, height / 2, Math.max(width, height) * 0.78,
  );
  vignette.addColorStop(0, 'rgba(40,16,40,0)');
  vignette.addColorStop(1, 'rgba(40,16,40,0.3)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

export { ITEMS };
export const clampView = clamp;
