// Particle effects and skid marks: drift sparks, boost flames, sand spray,
// item sparkles, star trails, finish-line confetti and the dark rubber lines
// drifting karts paint on the tarmac. All pooled arrays with a hard cap so a
// long race never allocates without bound.

const MAX_PARTICLES = 900;
const MAX_SKIDS = 1400;

export function createParticles() {
  const particles = [];
  const skids = [];

  function spawn(particle) {
    if (particles.length >= MAX_PARTICLES) particles.shift();
    particles.push(particle);
  }

  return {
    particles,
    skids,

    clear() {
      particles.length = 0;
      skids.length = 0;
    },

    /** Blue-to-gold sparks thrown sideways while a kart drifts. */
    driftSparks(x, y, heading, charge, random) {
      const tier = charge >= 1 ? '#ffd23f' : charge >= 0.55 ? '#ff9a3d' : '#7fd0ff';
      for (let i = 0; i < 3; i += 1) {
        const spread = (random() - 0.5) * 1.5;
        const speed = 90 + random() * 190;
        spawn({
          kind: 'spark',
          x,
          y,
          vx: Math.cos(heading + Math.PI + spread) * speed,
          vy: Math.sin(heading + Math.PI + spread) * speed,
          life: 0.32 + random() * 0.25,
          age: 0,
          size: 2.2 + random() * 2.6,
          color: tier,
          gravity: 0,
          drag: 2.2,
        });
      }
    },

    /** Twin exhaust flames while a turbo or mini-turbo is burning. */
    boostFlames(x, y, heading, random, starPowered) {
      for (const side of [-9, 9]) {
        const px = x - Math.cos(heading) * 26 - Math.sin(heading) * side;
        const py = y - Math.sin(heading) * 26 + Math.cos(heading) * side;
        spawn({
          kind: 'flame',
          x: px,
          y: py,
          vx: -Math.cos(heading) * (260 + random() * 160) + (random() - 0.5) * 60,
          vy: -Math.sin(heading) * (260 + random() * 160) + (random() - 0.5) * 60,
          life: 0.22 + random() * 0.16,
          age: 0,
          size: 7 + random() * 7,
          color: starPowered
            ? ['#ffd23f', '#ff6b9d', '#7fd0ff', '#b6ff5e'][Math.floor(random() * 4)]
            : ['#ffb62e', '#ff7a2e', '#ffe45e'][Math.floor(random() * 3)],
          gravity: 0,
          drag: 1.4,
        });
      }
    },

    /** Sand or grass kicked up by wheels off the tarmac. */
    surfaceSpray(x, y, heading, surface, random) {
      const color = surface === 'sand' ? '#e8c987' : '#4c8a42';
      for (let i = 0; i < 2; i += 1) {
        const spread = (random() - 0.5) * 0.9;
        const speed = 60 + random() * 130;
        spawn({
          kind: 'puff',
          x,
          y,
          vx: Math.cos(heading + Math.PI + spread) * speed,
          vy: Math.sin(heading + Math.PI + spread) * speed,
          life: 0.45 + random() * 0.4,
          age: 0,
          size: 4 + random() * 6,
          color,
          gravity: 0,
          drag: 2.6,
        });
      }
    },

    /** A ring of sparkles when an item box or golden mango is collected. */
    pickupBurst(x, y, color, random) {
      for (let i = 0; i < 16; i += 1) {
        const angle = (i / 16) * Math.PI * 2 + random() * 0.3;
        const speed = 70 + random() * 130;
        spawn({
          kind: 'spark',
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.5 + random() * 0.35,
          age: 0,
          size: 2.6 + random() * 3,
          color,
          gravity: 0,
          drag: 2.4,
        });
      }
    },

    /** Stars circling a kart that just spun out. */
    dizzyStars(x, y, random) {
      spawn({
        kind: 'star',
        x: x + (random() - 0.5) * 44,
        y: y - 18 - random() * 16,
        vx: (random() - 0.5) * 40,
        vy: -26 - random() * 30,
        life: 0.7,
        age: 0,
        size: 5 + random() * 4,
        color: '#ffd23f',
        gravity: 0,
        drag: 0.6,
        spin: (random() - 0.5) * 9,
      });
    },

    /** Coconut shell shards when a coconut cannon shot connects. */
    coconutShards(x, y, random) {
      for (let i = 0; i < 14; i += 1) {
        const angle = random() * Math.PI * 2;
        const speed = 90 + random() * 220;
        spawn({
          kind: 'shard',
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0.55 + random() * 0.4,
          age: 0,
          size: 3 + random() * 5,
          color: i % 3 === 0 ? '#f6f1e7' : '#7a4a21',
          gravity: 0,
          drag: 2.0,
          spin: (random() - 0.5) * 14,
        });
      }
    },

    /** Confetti cannon over the finish line. */
    confettiBurst(x, y, random, count = 130) {
      const colors = ['#e8433f', '#ffb62e', '#2e9e5b', '#2b7fd4', '#e563b8', '#ffd23f', '#ffffff'];
      for (let i = 0; i < count; i += 1) {
        const angle = -Math.PI / 2 + (random() - 0.5) * 1.9;
        const speed = 260 + random() * 430;
        spawn({
          kind: 'confetti',
          x: x + (random() - 0.5) * 120,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 2.4 + random() * 1.8,
          age: 0,
          size: 4 + random() * 5,
          color: colors[Math.floor(random() * colors.length)],
          gravity: 330,
          drag: 0.55,
          spin: (random() - 0.5) * 16,
          phase: random() * Math.PI * 2,
        });
      }
    },

    /** A short-lived expanding ring (shield pop, item use). */
    shockRing(x, y, color) {
      spawn({
        kind: 'ring',
        x,
        y,
        vx: 0,
        vy: 0,
        life: 0.45,
        age: 0,
        size: 12,
        color,
        gravity: 0,
        drag: 0,
      });
    },

    /** Record one skid segment between two wheel positions. */
    addSkid(x1, y1, x2, y2, strength) {
      if (skids.length >= MAX_SKIDS) skids.shift();
      skids.push({ x1, y1, x2, y2, alpha: 0.16 + strength * 0.3, age: 0 });
    },

    update(dt) {
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.age += dt;
        if (p.age >= p.life) {
          particles.splice(i, 1);
          continue;
        }
        const dragFactor = Math.max(0, 1 - p.drag * dt);
        p.vx *= dragFactor;
        p.vy = p.vy * dragFactor + p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind === 'confetti') {
          p.x += Math.sin(p.age * 7 + p.phase) * 46 * dt;
        }
      }
      for (let i = skids.length - 1; i >= 0; i -= 1) {
        skids[i].age += dt;
        if (skids[i].age > 14) skids.splice(i, 1);
      }
    },
  };
}

/** Draw every live particle (world space; the camera transform is applied). */
export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const t = 1 - p.age / p.life;
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 1.6);
    ctx.translate(p.x, p.y);
    if (p.kind === 'spark') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (0.5 + t * 0.7), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'flame') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * t, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(0, 0, p.size * t * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'puff') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (1.6 - t * 0.6), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'star') {
      ctx.rotate(p.age * (p.spin || 4));
      ctx.fillStyle = p.color;
      drawStarShape(ctx, p.size);
    } else if (p.kind === 'shard' || p.kind === 'confetti') {
      ctx.rotate(p.age * (p.spin || 6) + (p.phase || 0));
      ctx.fillStyle = p.color;
      const squash = Math.abs(Math.cos(p.age * 9 + (p.phase || 0)));
      ctx.fillRect(-p.size / 2, (-p.size / 2) * squash - 0.5, p.size, p.size * squash + 1);
    } else if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 4 * t + 1;
      ctx.beginPath();
      ctx.arc(0, 0, p.size + (1 - t) * 74, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** A five-pointed star centred on the origin. */
export function drawStarShape(ctx, radius) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

/** Draw skid marks under the karts (world space). */
export function drawSkidMarks(ctx, skids) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const skid of skids) {
    const fade = Math.max(0, 1 - skid.age / 14);
    ctx.strokeStyle = `rgba(24,20,28,${(skid.alpha * fade).toFixed(3)})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(skid.x1, skid.y1);
    ctx.lineTo(skid.x2, skid.y2);
    ctx.stroke();
  }
  ctx.restore();
}
