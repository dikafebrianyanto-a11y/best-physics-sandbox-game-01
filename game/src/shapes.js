// shapes.js — the parts a player (or a scene) builds from.
//
// Every builder adds particles and constraints to the world and registers
// one shape, so the eraser removes a whole part and the renderer draws it
// as one piece. Lengths are in pixels; masses come from materials.js.
var SY = window.SY || (window.SY = {});

/** Make one particle, tagged with its shape group and material. */
SY.spawnParticle = function spawnParticle(world, x, y, invMass, radius, group, material) {
  const p = new SY.Particle(x, y, invMass, radius);
  p.group = group;
  p.material = material;
  return world.addParticle(p);
};

/** A beam between two points: two particles, one stiff stick. */
SY.makeBeam = function makeBeam(world, x1, y1, x2, y2, materialName, breakMul) {
  const mat = SY.MATERIALS[materialName] || SY.MATERIALS.wood;
  const len = Math.max(12, Math.hypot(x2 - x1, y2 - y1));
  const invMass = SY.massFor(materialName, len);
  const group = world.nextGroup;
  const a = SY.spawnParticle(world, x1, y1, invMass, 3, group, materialName);
  const b = SY.spawnParticle(world, x2, y2, invMass, 3, group, materialName);
  return SY.makeBeamBetween(world, a, b, materialName, breakMul);
};

/** A beam between two particles that already exist (shared joints). */
SY.makeBeamBetween = function makeBeamBetween(world, a, b, materialName, breakMul) {
  const mat = SY.MATERIALS[materialName] || SY.MATERIALS.wood;
  const len = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
  const group = world.nextGroup;
  const c = new SY.Constraint(a, b, 'stick', len, 1, len * mat.breakStretch * (breakMul || 1));
  c.group = group;
  c.material = materialName;
  c.deck = true; // a beam is a solid deck: things rest and roll on it
  world.addConstraint(c);
  const shape = world.registerShape('beam', [a, b], [c], mat.label + ' beam');
  shape.thickness = materialName === 'steel' ? 7 : 9;
  shape.length = len;
  return shape;
};

/** A spring between two particles that already exist. */
SY.makeSpringBetween = function makeSpringBetween(world, a, b, rest) {
  const group = world.nextGroup;
  const c = new SY.Constraint(a, b, 'spring', rest || Math.hypot(b.x - a.x, b.y - a.y), 0.9, 0);
  c.group = group;
  c.material = 'steel';
  world.addConstraint(c);
  const shape = world.registerShape('spring', [a, b], [c], 'Spring');
  shape.rest = c.rest;
  return shape;
};

/** A rope chain between two particles that already exist (shared joints). */
SY.makeRopeBetween = function makeRopeBetween(world, a, b) {
  const len = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
  const links = Math.max(2, Math.min(14, Math.round(len / 22)));
  const group = world.nextGroup;
  const particles = [a];
  const constraints = [];
  let prev = a;
  for (let i = 1; i < links; i++) {
    const t = i / links;
    const p = SY.spawnParticle(
      world,
      a.x + (b.x - a.x) * t,
      a.y + (b.y - a.y) * t,
      SY.massFor('rope', len / links),
      2,
      group,
      'rope',
    );
    particles.push(p);
    const c = new SY.Constraint(prev, p, 'rope', len / links, 1, (len / links) * 1.6);
    c.group = group;
    c.material = 'rope';
    world.addConstraint(c);
    constraints.push(c);
    prev = p;
  }
  const c = new SY.Constraint(prev, b, 'rope', len / links, 1, (len / links) * 2.5);
  c.group = group;
  c.material = 'rope';
  world.addConstraint(c);
  constraints.push(c);
  particles.push(b);
  return world.registerShape('rope', particles, constraints, 'Rope');
};

/** A rope between two points: a chain of small links that only resists pull. */
SY.makeRope = function makeRope(world, x1, y1, x2, y2) {
  const len = Math.max(12, Math.hypot(x2 - x1, y2 - y1));
  const links = Math.max(2, Math.min(14, Math.round(len / 22)));
  const group = world.nextGroup;
  const particles = [];
  const constraints = [];
  for (let i = 0; i <= links; i++) {
    const t = i / links;
    const p = SY.spawnParticle(
      world,
      x1 + (x2 - x1) * t,
      y1 + (y2 - y1) * t,
      SY.massFor('rope', len / links),
      2,
      group,
      'rope',
    );
    particles.push(p);
    if (i > 0) {
      const c = new SY.Constraint(particles[i - 1], p, 'rope', len / links, 1, (len / links) * 2.5);
      c.group = group;
      c.material = 'rope';
      world.addConstraint(c);
      constraints.push(c);
    }
  }
  return world.registerShape('rope', particles, constraints, 'Rope');
};

/** A spring between two points: soft, bouncy, stretches and pulls back. */
SY.makeSpring = function makeSpring(world, x1, y1, x2, y2) {
  const len = Math.max(16, Math.hypot(x2 - x1, y2 - y1));
  const group = world.nextGroup;
  const a = SY.spawnParticle(world, x1, y1, SY.massFor('wood', 30), 3, group, 'steel');
  const b = SY.spawnParticle(world, x2, y2, SY.massFor('wood', 30), 3, group, 'steel');
  const c = new SY.Constraint(a, b, 'spring', len, 0.9, 0);
  c.group = group;
  c.material = 'steel';
  world.addConstraint(c);
  const shape = world.registerShape('spring', [a, b], [c], 'Spring');
  shape.rest = len;
  return shape;
};

/** A solid crate: four corners, edges and diagonals so it keeps its shape. */
SY.makeCrate = function makeCrate(world, cx, cy, size, materialName) {
  const mat = SY.MATERIALS[materialName] || SY.MATERIALS.crate;
  const half = size / 2;
  const group = world.nextGroup;
  const invMass = SY.massFor(materialName, size);
  const corners = [
    SY.spawnParticle(world, cx - half, cy - half, invMass, 1, group, materialName),
    SY.spawnParticle(world, cx + half, cy - half, invMass, 1, group, materialName),
    SY.spawnParticle(world, cx + half, cy + half, invMass, 1, group, materialName),
    SY.spawnParticle(world, cx - half, cy + half, invMass, 1, group, materialName),
  ];
  const edges = [
    [0, 1, size],
    [1, 2, size],
    [2, 3, size],
    [3, 0, size],
    [0, 2, size * Math.SQRT2],
    [1, 3, size * Math.SQRT2],
  ];
  const constraints = [];
  for (const [i, j, rest] of edges) {
    const c = new SY.Constraint(corners[i], corners[j], 'stick', rest, 1, rest * mat.breakStretch);
    c.group = group;
    c.material = materialName;
    world.addConstraint(c);
    constraints.push(c);
  }
  const shape = world.registerShape('crate', corners, constraints, mat.label + ' crate');
  shape.size = size;
  shape.cx = cx;
  shape.cy = cy;
  return shape;
};

/** A ball: one heavy round particle that rolls and bounces. */
SY.makeBall = function makeBall(world, x, y, radius) {
  const group = world.nextGroup;
  const p = SY.spawnParticle(world, x, y, SY.massFor('rubber', radius * 2), radius, group, 'rubber');
  const shape = world.registerShape('ball', [p], [], 'Ball');
  shape.radius = radius;
  return shape;
};

/**
 * A wheel: one round particle. `motor` 1 or -1 drives it along the ground;
 * 0 leaves it free-rolling. The renderer draws spokes from its angle.
 */
SY.makeWheel = function makeWheel(world, x, y, radius, motor) {
  const group = world.nextGroup;
  const p = SY.spawnParticle(world, x, y, SY.massFor('rubber', radius * 2), radius, group, 'rubber');
  p.motorDir = motor || 0;
  p.motorSpeed = motor ? 220 : 0;
  const shape = world.registerShape('wheel', [p], [], motor ? 'Motor wheel' : 'Wheel');
  shape.radius = radius;
  shape.motor = motor || 0;
  return shape;
};

/** A pin: fixes one particle to the sky so structures can hang from it. */
SY.makePin = function makePin(world, p) {
  p.pinned = true;
  p.invMass = 0;
  return p;
};

/** The centre of a shape, from the average of its particles. */
SY.shapeCenter = function shapeCenter(shape) {
  let x = 0;
  let y = 0;
  for (const p of shape.particles) {
    x += p.x;
    y += p.y;
  }
  return { x: x / shape.particles.length, y: y / shape.particles.length };
};

/**
 * Strap a crate to a cart: each of the crate's bottom corners is tied to
 * both wheel centres, so the crate rides as one rigid vehicle instead of
 * swinging under the chassis on a jump or a landing. The ties belong to
 * the crate's group.
 */
SY.strapCrateToCart = function strapCrateToCart(world, crate, wheelA, wheelB) {
  const corners = [crate.particles[3], crate.particles[2]];
  const hubs = [wheelA.particles[0], wheelB.particles[0]];
  const straps = [];
  for (const from of corners) {
    for (const to of hubs) {
      const rest = Math.hypot(to.x - from.x, to.y - from.y);
      const c = new SY.Constraint(from, to, 'stick', rest, 1, rest * 1.8);
      c.group = crate.id;
      c.material = 'rope';
      world.addConstraint(c);
      straps.push(c);
    }
  }
  crate.constraints.push(...straps);
  return straps;
};
