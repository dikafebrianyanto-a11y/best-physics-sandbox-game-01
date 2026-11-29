// scenes.js — the places Senja Yard is played in.
//
// Each scene builds the static scenery (ground, cliffs, platforms) and the
// starting parts for one mode: the free sandbox, the four challenges, and
// the four fixed screenshot scenes. Every scene is a pure function of the
// world and a seeded rng, so a screenshot scene replays identically.
var SY = window.SY || (window.SY = {});

SY.WORLD_W = 1280;
SY.WORLD_H = 720;
SY.GROUND_Y = 640;

/** Empty the world and lay the floor and the side walls. */
SY.resetWorld = function resetWorld(world) {
  world.clearDynamic();
  world.statics = [];
  world.addStatic(-40, SY.GROUND_Y, SY.WORLD_W + 40, SY.GROUND_Y, 'ground');
  world.addStatic(0, -20, 0, SY.GROUND_Y, 'wall');
  world.addStatic(SY.WORLD_W, -20, SY.WORLD_W, SY.GROUND_Y, 'wall');
};

/**
 * A motor cart: two driven wheels, a steel chassis beam between their
 * centres (shared joints, tough enough to survive a ramp lip), and a crate
 * riding on the chassis.
 */
SY.buildCart = function buildCart(world, x, y, dir) {
  const w1 = SY.makeWheel(world, x - 40, y, 20, dir);
  const w2 = SY.makeWheel(world, x + 40, y, 20, dir);
  const chassis = SY.makeBeamBetween(
    world,
    w1.particles[0],
    w2.particles[0],
    'steel',
    1.6,
  );
  const crate = SY.makeCrate(world, x, y - 42, 40, 'crate');
  SY.strapCrateToCart(world, crate, w1, w2);
  return { wheels: [w1, w2], chassis, crate };
};

/** A crate tower: rows of crates stacked in a pyramid. Returns the crates. */
SY.buildCrateTower = function buildCrateTower(world, baseX, baseY, rows, size) {
  const crates = [];
  for (let row = 0; row < rows; row++) {
    const count = rows - row;
    for (let i = 0; i < count; i++) {
      const cx = baseX + (i - (count - 1) / 2) * (size + 4);
      const cy = baseY - row * (size + 4) - size / 2;
      crates.push(SY.makeCrate(world, cx, cy, size, 'crate'));
    }
  }
  return crates;
};

/** A rope swing hanging from a sky pin, with a ball tied to its end. */
SY.buildRopeSwing = function buildRopeSwing(world, x, yTop, yBottom) {
  const rope = SY.makeRope(world, x, yTop, x, yBottom);
  const end = rope.particles[rope.particles.length - 1];
  SY.makePin(world, rope.particles[0]);
  const ball = SY.makeBall(world, x, yBottom + 26, 18);
  const tie = new SY.Constraint(end, ball.particles[0], 'stick', 26, 1, 0);
  tie.group = ball.id;
  tie.material = 'rope';
  world.addConstraint(tie);
  ball.constraints.push(tie);
  return { rope, ball };
};

/** The free sandbox: a yard full of things to knock over, drive and swing. */
SY.buildYardScene = function buildYardScene(world, rng) {
  SY.resetWorld(world);
  // A diving-board plank, pinned at one end, held by a spring tied to the
  // board's own free end and to a pin in the sky.
  const board = SY.makeBeam(world, 420, 500, 580, 500, 'wood');
  SY.makePin(world, board.particles[0]);
  const springTop = SY.spawnParticle(world, 580, 372, 0, 0, world.nextGroup, 'steel');
  SY.makePin(world, springTop);
  SY.makeSpringBetween(world, board.particles[1], springTop, 128);
  // Crate tower on the right.
  const tower = SY.buildCrateTower(world, 990, SY.GROUND_Y, 4, 44);
  // Motor cart on the left, facing the tower.
  const cart = SY.buildCart(world, 210, SY.GROUND_Y - 20, 1);
  // Rope swing in the middle sky.
  SY.buildRopeSwing(world, 700, 96, 250);
  // Loose balls and a leaning stack of planks, clear of the cart's path.
  SY.makeBall(world, 760, 580, 22);
  SY.makeBall(world, 880, 580, 16);
  const lean1 = SY.makeBeam(world, 1150, SY.GROUND_Y, 1230, 520, 'wood');
  const lean2 = SY.makeBeam(world, 1230, 520, 1270, SY.GROUND_Y, 'wood');
  void lean1;
  void lean2;
  return { tower, cart, label: 'Sandbox yard' };
};

/** Challenge 1: bridge a 420px gap so a crate can roll across. */
SY.buildBridgeChallenge = function buildBridgeChallenge(world, rng) {
  SY.resetWorld(world);
  world.addStatic(0, 520, 430, 520, 'cliff');
  world.addStatic(430, 520, 430, SY.GROUND_Y, 'cliff');
  world.addStatic(850, 520, SY.WORLD_W, 520, 'cliff');
  world.addStatic(850, 520, 850, SY.GROUND_Y, 'cliff');
  // A crate waiting on the left cliff, and the goal flag on the right.
  const crate = SY.makeCrate(world, 180, 480, 44, 'crate');
  return {
    crate,
    goal: { x: 1060, y: 470, r: 52 },
    label: 'Bridge the gap',
    hint: 'Build a bridge from beams across the gap, then press Test. A motor cart carries the crate across — the bridge must hold it.',
  };
};

/** Challenge 2: topple the crate tower with three heavy balls. */
SY.buildTowerChallenge = function buildTowerChallenge(world, rng) {
  SY.resetWorld(world);
  // A rectangular tower, 3 wide and 4 tall: unlike a pyramid it actually
  // topples when the heavy balls land on it — a pyramid absorbs the hits
  // and three balls could not move a single crate.
  const tower = [];
  const size = 42;
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 3; i++) {
      const cx = 940 + (i - 1) * (size + 4);
      const cy = SY.GROUND_Y - row * (size + 4) - size / 2;
      tower.push(SY.makeCrate(world, cx, cy, size, 'crate'));
    }
  }
  const starts = tower.map((s) => SY.shapeCenter(s));
  return {
    tower,
    starts,
    ballsLeft: 3,
    label: 'Topple the tower',
    hint: 'Click above the tower to drop a heavy ball. Topple 9 of 12 crates with 3 balls.',
  };
};

/** Challenge 3: guide a ball down into the goal ring. */
SY.buildRollChallenge = function buildRollChallenge(world, rng) {
  SY.resetWorld(world);
  world.addStatic(60, 220, 320, 220, 'platform');
  world.addStatic(60, 220, 60, 300, 'platform');
  world.addStatic(520, 430, 780, 430, 'platform');
  world.addStatic(780, 430, 780, 520, 'platform');
  const ball = SY.makeBall(world, 190, 190, 18);
  return {
    ball,
    goal: { x: 1080, y: 592, r: 48 },
    label: 'Roll home',
    hint: 'Build ramps and guides from beams so the ball rolls into the glowing ring.',
  };
};

/** Challenge 4: launch a crate over the wall. */
SY.buildLaunchChallenge = function buildLaunchChallenge(world, rng) {
  SY.resetWorld(world);
  world.addStatic(900, SY.GROUND_Y, 900, 430, 'wall');
  world.addStatic(900, 430, 940, 430, 'wall');
  const crate = SY.makeCrate(world, 300, SY.GROUND_Y - 24, 44, 'crate');
  return {
    crate,
    goal: { x: 1100, y: 600, r: 60 },
    label: 'Launch the crate',
    hint: 'Build a catapult, a springboard or a vehicle. Get the crate over the wall.',
  };
};

/** The four challenge setups, keyed by challenge id. */
SY.CHALLENGE_SCENES = {
  bridge: SY.buildBridgeChallenge,
  tower: SY.buildTowerChallenge,
  roll: SY.buildRollChallenge,
  launch: SY.buildLaunchChallenge,
};

/**
 * Fixed screenshot scenes. Each builds a world, runs a fixed number of
 * steps and freezes, so the screenshot is a real render of the game's code
 * and identical every time it is taken with the same seed.
 */
SY.SHOT_SCENES = {
  /** Cover: the full yard in motion — cart, tower, swing, diving board. */
  yard: {
    // 130 steps: the cart is mid-yard, upright and driving, before it
    // reaches the loose balls and the tower.
    steps: 130,
    build(world, rng) {
      SY.buildYardScene(world, rng);
      // A ball dropped from the sky for mid-air action.
      const ball = SY.makeBall(world, 760, 120, 20);
      ball.particles[0].py -= 4;
    },
  },
  /** A bridge the player built, a motor cart carrying the crate across it. */
  bridge: {
    // 240 steps at the motor's cruise speed puts the cart by the flag.
    steps: 240,
    build(world, rng) {
      const setup = SY.buildBridgeChallenge(world, rng);
      // The player's bridge: three beams sharing joint particles, pinned
      // at both cliffs, with rope stays from the joints to pins above.
      const j0 = SY.spawnParticle(world, 430, 516, 0, 3, world.nextGroup, 'wood');
      SY.makePin(world, j0);
      const j1 = SY.spawnParticle(world, 570, 524, SY.massFor('wood', 140), 3, world.nextGroup, 'wood');
      const j2 = SY.spawnParticle(world, 710, 528, SY.massFor('wood', 140), 3, world.nextGroup, 'wood');
      const j3 = SY.spawnParticle(world, 850, 532, 0, 3, world.nextGroup, 'wood');
      SY.makePin(world, j3);
      SY.makeBeamBetween(world, j0, j1, 'wood');
      SY.makeBeamBetween(world, j1, j2, 'wood');
      SY.makeBeamBetween(world, j2, j3, 'wood');
      // Truss diagonals below the deck, pinned to the cliff faces. Rope
      // stays hung through the cart's lane and the wheels shredded them,
      // so the bridge is braced from underneath instead.
      const t1 = SY.spawnParticle(world, 445, 625, 0, 3, world.nextGroup, 'wood');
      SY.makePin(world, t1);
      const t2 = SY.spawnParticle(world, 835, 625, 0, 3, world.nextGroup, 'wood');
      SY.makePin(world, t2);
      SY.makeBeamBetween(world, j1, t1, 'wood');
      SY.makeBeamBetween(world, j2, t2, 'wood');
      // The test cart: motor wheels under the waiting crate, driving right.
      // The crate is seated on the chassis beam so it rides, not floats.
      const crate = setup.crate;
      const cx = SY.shapeCenter(crate).x;
      const cc = SY.shapeCenter(crate);
      const dy = 469 - cc.y;
      for (const p of crate.particles) {
        p.y += dy;
        p.py = p.y;
        p.px = p.x;
      }
      const w1 = SY.makeWheel(world, cx - 46, 500, 20, 1);
      const w2 = SY.makeWheel(world, cx + 46, 500, 20, 1);
      SY.makeBeamBetween(world, w1.particles[0], w2.particles[0], 'steel', 1.6);
      SY.strapCrateToCart(world, crate, w1, w2);
    },
  },
  /** A tower mid-collapse after a bomb goes off inside it. */
  demolition: {
    // 85 steps: the first heavy ball has just smashed into the tower,
    // the crates are starting to topple.
    steps: 85,
    build(world, rng) {
      const setup = SY.buildTowerChallenge(world, rng);
      SY.makeBall(world, 920, 90, 24);
      SY.makeBall(world, 990, 40, 24);
      void setup;
    },
  },
  /** A motor cart launched off a ramp, mid-flight over a gap. */
  vehicle: {
    // 112 steps: the lead cart is just past the ramp lip, airborne and
    // near-level — a few steps later it pitches up into a tumble.
    steps: 112,
    build(world, rng) {
      SY.resetWorld(world);
      world.addStatic(60, SY.GROUND_Y, 480, 500, 'ramp');
      world.addStatic(480, 500, 480, SY.GROUND_Y, 'ramp');
      world.addStatic(900, SY.GROUND_Y, SY.WORLD_W, SY.GROUND_Y, 'ground');
      // The lead cart, placed on the ramp properly: the ramp rises 1px per
      // 3px of run, so the front wheel rides 27px higher than the rear.
      // Both wheels sit on the surface (radius 20 along the slope normal)
      // or the embedded front wheel gets ejected and the cart tumbles.
      const rampN = { x: 0.316, y: -0.949 };
      const wheelOnRamp = (x) => {
        const surfY = 660 - x / 3;
        return { x: x + rampN.x * 20, y: surfY + rampN.y * 20 };
      };
      const w1p = wheelOnRamp(130);
      const w2p = wheelOnRamp(210);
      const w1 = SY.makeWheel(world, w1p.x, w1p.y, 20, 1);
      const w2 = SY.makeWheel(world, w2p.x, w2p.y, 20, 1);
      SY.makeBeamBetween(world, w1.particles[0], w2.particles[0], 'steel', 1.6);
      const crate = SY.makeCrate(world, 170, 562, 40, 'crate');
      SY.strapCrateToCart(world, crate, w1, w2);
      // Running start, 3.5 px/step up the slope: without momentum the cart
      // teeters on the lip — the front wheel hangs, the rear wheel stalls,
      // and the whole cart balances there instead of launching.
      const dir = { x: 0.949, y: -0.316 };
      for (const shape of [w1, w2, crate]) {
        for (const p of shape.particles) {
          p.px = p.x - dir.x * 3.5;
          p.py = p.y - dir.y * 3.5;
        }
      }
      // A second cart driving right into the wall, out of the flight path,
      // and a ball dropped high, clear of it.
      SY.buildCart(world, 1060, SY.GROUND_Y - 20, 1);
      SY.makeBall(world, 950, 180, 20);
    },
  },
};
