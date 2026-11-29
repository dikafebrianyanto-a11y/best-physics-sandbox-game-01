// physics.js — the verlet physics engine of Senja Yard.
//
// A small, deterministic, fixed-step engine written for this game:
// particles connected by distance constraints (sticks, ropes, springs),
// circles that roll and collide, and static segments that form the ground,
// cliffs and platforms. No external physics library is used.
//
// Determinism contract: `step(dt)` with a fixed dt and no wall-clock or
// Math.random input always produces the same world. The screenshot scenes
// rely on this.
var SY = window.SY || (window.SY = {});

/** One simulated point. `invMass` 0 pins it in place. */
SY.Particle = class Particle {
  constructor(x, y, invMass, radius) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.invMass = invMass;
    this.radius = radius || 0;
    this.pinned = invMass === 0;
    /** Set during collision; motors read it on the next step. */
    this.grounded = false;
    /** -1, 0 or 1: a motor wheel drives along the ground it touches. */
    this.motorDir = 0;
    this.motorSpeed = 0;
    /** Visual spin angle for wheels, advanced from horizontal travel. */
    this.angle = 0;
    /** Group id of the shape this particle belongs to (for the eraser). */
    this.group = 0;
    /** Material name, used by the renderer. */
    this.material = 'wood';
  }
};

/** A link between two particles. */
SY.Constraint = class Constraint {
  /**
   * kind: 'stick' holds a fixed distance, 'rope' only stops stretching,
   * 'spring' pulls toward the rest length with a soft stiffness.
   * breakAt: if set, the constraint snaps when stretched past this length.
   */
  constructor(a, b, kind, rest, stiffness, breakAt) {
    this.a = a;
    this.b = b;
    this.kind = kind || 'stick';
    this.rest = rest;
    this.stiffness = stiffness === undefined ? 1 : stiffness;
    this.breakAt = breakAt || 0;
    this.broken = false;
    this.group = 0;
    this.material = 'wood';
  }
};

/** One immovable line segment: ground, cliff edge, wall or platform. */
SY.StaticSegment = class StaticSegment {
  constructor(x1, y1, x2, y2, material) {
    this.x1 = x1;
    this.y1 = y1;
    this.x2 = x2;
    this.y2 = y2;
    this.material = material || 'ground';
  }
};

/** A short-lived visual effect particle (dust, sparks, smoke). Not simulated. */
SY.EffectParticle = class EffectParticle {
  constructor(x, y, vx, vy, life, size, color) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life;
    this.maxLife = life;
    this.size = size;
    this.color = color;
  }
};

/** The world: particles, constraints, static geometry and effects. */
SY.World = class World {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.gravity = 900; // px per second squared, downward
    this.particles = [];
    this.constraints = [];
    this.statics = [];
    this.effects = [];
    this.shapes = []; // {id, kind, particles, constraints, label}
    this.nextGroup = 1;
    this.iterations = 6;
    this.damping = 0.999;
    this.shake = 0; // screen shake magnitude, decays each step
    this.time = 0;
    this.events = []; // impact events this step: {x, y, strength}
  }

  addParticle(p) {
    this.particles.push(p);
    return p;
  }

  addConstraint(c) {
    this.constraints.push(c);
    return c;
  }

  addStatic(x1, y1, x2, y2, material) {
    const s = new SY.StaticSegment(x1, y1, x2, y2, material);
    this.statics.push(s);
    return s;
  }

  /** Register a shape so the eraser and the renderer can treat it as one. */
  registerShape(kind, particles, constraints, label) {
    const shape = { id: this.nextGroup++, kind, particles, constraints, label: label || kind };
    this.shapes.push(shape);
    return shape;
  }

  /** Remove every particle, constraint and shape of one group id. */
  removeGroup(groupId) {
    this.particles = this.particles.filter((p) => p.group !== groupId);
    this.constraints = this.constraints.filter((c) => c.group !== groupId);
    this.shapes = this.shapes.filter((s) => s.id !== groupId);
  }

  /** Drop everything the player built, keeping the static scenery. */
  clearDynamic() {
    this.particles = [];
    this.constraints = [];
    this.shapes = [];
    this.effects = [];
    this.nextGroup = 1;
    this.shake = 0;
  }

  /** One fixed step. `dt` is always 1/60 in the game. Runs two half-steps:
   * finer resolution keeps fast bodies from tunnelling and stacked crates
   * from jittering apart, at the cost of twice the solver work. */
  step(dt) {
    this.time += dt;
    const sub = 2;
    const h = dt / sub;
    for (let i = 0; i < sub; i++) {
      this.events = [];
      this.integrate(h);
      for (let j = 0; j < this.iterations; j++) this.satisfyConstraints();
      this.collide(h);
    }
    this.updateEffects(dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);
  }

  integrate(dt) {
    const g = this.gravity * dt * dt;
    for (const p of this.particles) {
      if (p.pinned) continue;
      const vx = (p.x - p.px) * this.damping;
      const vy = (p.y - p.py) * this.damping;
      p.px = p.x;
      p.py = p.y;
      // Motor wheels push themselves along the ground they touched, up to
      // a cruise speed. The motor only accelerates toward cruise and never
      // brakes: an unconditional push gains speed every substep and
      // catapults the cart off any lip, while a hard clamp kills a running
      // start and any downhill momentum.
      if (p.motorDir !== 0 && p.grounded) {
        const cruise = p.motorSpeed * dt;
        const along = vx * p.motorDir;
        if (along < cruise) {
          const add = Math.min(cruise - along, p.motorSpeed * dt * 0.5);
          p.x += vx + p.motorDir * add;
        } else {
          p.x += vx;
        }
      } else {
        p.x += vx;
      }
      p.y += vy + g;
      p.grounded = false;
    }
  }

  satisfyConstraints() {
    for (const c of this.constraints) {
      if (c.broken) continue;
      const a = c.a;
      const b = c.b;
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dist = Math.sqrt(dx * dx + dy * dy);
      if (dist === 0) continue;
      if (c.kind === 'rope' && dist <= c.rest) continue;
      if (c.breakAt > 0 && dist > c.breakAt) {
        c.broken = true;
        this.spawnBreakSparks((a.x + b.x) / 2, (a.y + b.y) / 2, c.material);
        continue;
      }
      const diff = (dist - c.rest) / dist;
      // Springs correct only part of the error each iteration: soft and bouncy.
      const k = c.kind === 'spring' ? c.stiffness * 0.35 : c.stiffness;
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const fA = (a.invMass / wSum) * diff * k;
      const fB = (b.invMass / wSum) * diff * k;
      a.x += dx * fA;
      a.y += dy * fA;
      b.x -= dx * fB;
      b.y -= dy * fB;
    }
  }

  collide(dt) {
    // Static segments first, then the beams and edges, then circles.
    // A second static pass re-grounds anything a beam or a circle pushed
    // below the floor during this substep: without it a corner a deck
    // contact shoved under the ground line stays there and the body sinks.
    this.collideStatics();
    for (const p of this.particles) {
      if (p.pinned) continue;
      for (const c of this.constraints) {
        if (c.broken || c.kind !== 'stick') continue;
        if (c.a === p || c.b === p || c.group === p.group) continue;
        this.collideParticleConstraint(p, c);
      }
    }
    // Circles against each other (balls, wheels, crate corners).
    const solids = this.particles.filter((p) => p.radius > 0 && !p.pinned);
    for (let i = 0; i < solids.length; i++) {
      for (let j = i + 1; j < solids.length; j++) {
        this.collideCircles(solids[i], solids[j]);
      }
    }
    this.collideStatics();
    // Keep everything inside the world bounds.
    for (const p of this.particles) {
      if (p.pinned) continue;
      if (p.x < p.radius) {
        p.x = p.radius;
      } else if (p.x > this.width - p.radius) {
        p.x = this.width - p.radius;
      }
      if (p.y > this.height - p.radius) {
        p.y = this.height - p.radius;
        p.grounded = true;
      }
    }
  }

  /** Particles against static segments (ground, cliffs, walls, ramps). */
  collideStatics() {
    for (const p of this.particles) {
      if (p.pinned) continue;
      for (const s of this.statics) this.collideParticleSegment(p, s);
    }
  }

  /**
   * Resolve contact between a particle and one line segment, static or a
   * beam. A swept test catches fast particles that would tunnel through the
   * segment in a single step; a distance test handles resting contact.
   * `radius` is the particle's radius plus the segment's half-thickness.
   */
  collideParticleWithSegment(p, x1, y1, x2, y2, radius, material) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return;
    const len = Math.sqrt(lenSq);
    const nx = -dy / len;
    const ny = dx / len;
    // Swept test: did the particle cross the segment's line this step?
    // (A particle spawned exactly on the line counts as crossing when it
    // moves off it, so the test includes dPrev == 0.)
    const dPrev = (p.px - x1) * nx + (p.py - y1) * ny;
    const dNow = (p.x - x1) * nx + (p.y - y1) * ny;
    if ((dPrev >= 0 && dNow < 0) || (dPrev <= 0 && dNow > 0)) {
      const side = dPrev > 0 ? 1 : -1;
      const t = dPrev / (dPrev - dNow);
      const cx = p.px + (p.x - p.px) * t;
      const cy = p.py + (p.y - p.py) * t;
      const u = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
      if (u >= -0.02 && u <= 1.02) {
        p.x = cx + nx * side * radius;
        p.y = cy + ny * side * radius;
        this.applyContact(p, nx * side, ny * side, material, true);
        return;
      }
    }
    // Distance test for resting and slow contact. For the middle of the
    // segment the push follows the line normal toward the side the
    // particle came from — a particle that dipped just below the ground is
    // pushed back up, never deeper. Near an endpoint the push is radial.
    let t = ((p.x - x1) * dx + (p.y - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + dx * t;
    const cy = y1 + dy * t;
    const ox = p.x - cx;
    const oy = p.y - cy;
    const dist = Math.sqrt(ox * ox + oy * oy);
    if (dist >= radius) return;
    let nnx;
    let nny;
    if (t > 0 && t < 1) {
      const side = dPrev > 0 ? 1 : -1;
      nnx = nx * side;
      nny = ny * side;
    } else {
      let rx = ox;
      let ry = oy;
      let rd = dist;
      if (rd === 0) {
        rx = 0;
        ry = -1;
        rd = 1;
      }
      nnx = rx / rd;
      nny = ry / rd;
    }
    const push = radius - dist;
    p.x += nnx * push;
    p.y += nny * push;
    this.applyContact(p, nnx, nny, material, false);
  }

  /**
   * After a positional correction, scrub a little tangential speed (real
   * friction is a steady deceleration, not a percentage of the velocity),
   * mark the particle grounded when it rests on top of something, and
   * record hard impacts. A swept hit also drops the normal velocity.
   */
  applyContact(p, nx, ny, material, hard) {
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    const vn = vx * nx + vy * ny;
    const tx = -ny;
    const ty = nx;
    const vt = vx * tx + vy * ty;
    const mu = material === 'ice' ? 0.03 : material === 'wall' ? 0.15 : 0.3;
    const scrub = Math.min(Math.abs(vt), mu * 0.25) * Math.sign(vt);
    const vt2 = vt - scrub;
    if (hard) {
      p.px = p.x - vt2 * tx;
      p.py = p.y - vt2 * ty;
    } else {
      p.px = p.x - (vn * nx + vt2 * tx);
      p.py = p.y - (vn * ny + vt2 * ty);
    }
    if (ny < -0.5) p.grounded = true;
    const impact = Math.abs(vn);
    if (impact > 4.5) {
      this.events.push({ x: p.x, y: p.y, strength: Math.min(1, impact / 14) });
    }
    // Wheels spin from how far they travel along the ground.
    if (p.radius > 0) p.angle += (vt / p.radius) * 0.016;
  }

  collideParticleSegment(p, s) {
    this.collideParticleWithSegment(p, s.x1, s.y1, s.x2, s.y2, p.radius, s.material);
  }

  /**
   * A stick is a solid edge: a particle rests on it like on the ground.
   * Beams are thick (their drawn width); crate edges are thin, just enough
   * to catch a corner resting on them without grabbing it from a distance.
   */
  collideParticleConstraint(p, c) {
    const half = c.deck ? 4 : 1.0;
    this.collideParticleWithSegment(p, c.a.x, c.a.y, c.b.x, c.b.y, p.radius + half, c.material);
  }

  collideCircles(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const minDist = a.radius + b.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq >= minDist * minDist || distSq === 0) return;
    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const ny = dy / dist;
    const overlap = minDist - dist;
    const wSum = a.invMass + b.invMass;
    if (wSum === 0) return;
    const fA = (a.invMass / wSum) * overlap;
    const fB = (b.invMass / wSum) * overlap;
    a.x -= nx * fA;
    a.y -= ny * fA;
    b.x += nx * fB;
    b.y += ny * fB;
    const impact = Math.abs((a.x - a.px) * nx + (a.y - a.py) * ny);
    if (impact > 5) {
      this.events.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: Math.min(1, impact / 16) });
    }
  }

  /**
   * Detonate a bomb at (x, y). Particles are thrown outward, nearby
   * constraints snap, and the blast shakes the screen.
   */
  explode(x, y, radius, power, rng) {
    this.shake = Math.min(14, this.shake + 9);
    for (const p of this.particles) {
      if (p.pinned) continue;
      const dx = p.x - x;
      const dy = p.y - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > radius || d === 0) continue;
      const f = power * (1 - d / radius);
      p.px -= (dx / d) * f;
      p.py -= (dy / d) * f;
    }
    for (const c of this.constraints) {
      if (c.broken) continue;
      const mx = (c.a.x + c.b.x) / 2;
      const my = (c.a.y + c.b.y) / 2;
      const d = Math.hypot(mx - x, my - y);
      if (d < radius * 0.75) {
        c.broken = true;
        this.spawnBreakSparks(mx, my, c.material);
      }
    }
    // Fireball and smoke, seeded so a screenshot blast is reproducible.
    for (let i = 0; i < 26; i++) {
      const a = rng.next() * Math.PI * 2;
      const sp = rng.range(40, 260);
      const life = rng.range(0.3, 0.8);
      const colors = ['#ffd166', '#ff8c42', '#ef476f', '#8d99ae'];
      this.effects.push(
        new SY.EffectParticle(
          x + Math.cos(a) * 6,
          y + Math.sin(a) * 6,
          Math.cos(a) * sp,
          Math.sin(a) * sp - 60,
          life,
          rng.range(3, 9),
          colors[i % colors.length],
        ),
      );
    }
  }

  spawnBreakSparks(x, y, material) {
    const color = material === 'steel' ? '#c9d1d9' : '#d9a066';
    for (let i = 0; i < 5; i++) {
      this.effects.push(
        new SY.EffectParticle(x, y, (i - 2) * 22, -40 - i * 8, 0.4, 2.5, color),
      );
    }
  }

  spawnDust(x, y, strength) {
    const n = Math.min(6, 1 + Math.floor(strength * 5));
    for (let i = 0; i < n; i++) {
      this.effects.push(
        new SY.EffectParticle(
          x + (i - n / 2) * 4,
          y - 2,
          (i - n / 2) * 14,
          -30 - strength * 40,
          0.5,
          3 + strength * 3,
          'rgba(214, 196, 168, 0.8)',
        ),
      );
    }
  }

  updateEffects(dt) {
    for (const e of this.effects) {
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      e.vy += 260 * dt;
      e.life -= dt;
    }
    this.effects = this.effects.filter((e) => e.life > 0);
  }
};
