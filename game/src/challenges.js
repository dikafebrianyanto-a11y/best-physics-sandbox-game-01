// challenges.js — the four goals that turn the sandbox into a game.
//
// Each challenge has a setup (built by scenes.js), a live check that runs
// every frame, and a star rating based on how few parts the player used.
// Completing a challenge banks its stars; the sandbox stays open for free
// play once a challenge is done or abandoned.
var SY = window.SY || (window.SY = {});

SY.CHALLENGES = [
  { id: 'sandbox', name: 'Free Sandbox', desc: 'Build anything. No goal, no timer.' },
  { id: 'bridge', name: 'Bridge the Gap', desc: 'Bridge the gap so the crate reaches the flag.' },
  { id: 'tower', name: 'Topple the Tower', desc: 'Knock down 9 of 12 crates with 3 heavy balls.' },
  { id: 'roll', name: 'Roll Home', desc: 'Guide the ball into the glowing ring.' },
  { id: 'launch', name: 'Launch the Crate', desc: 'Get the crate over the wall.' },
];

/** Stars from parts used: fewer parts, more stars. */
SY.starsForParts = function starsForParts(partsUsed) {
  if (partsUsed <= 6) return 3;
  if (partsUsed <= 12) return 2;
  return 1;
};

/**
 * One live challenge run. `check(world, setup, ctx)` returns
 * {done, progress, message} — progress is 0..1 for the HUD bar.
 */
SY.ChallengeRun = class ChallengeRun {
  constructor(id, world, rng) {
    this.id = id;
    this.rng = rng;
    const setupFn = SY.CHALLENGE_SCENES[id];
    this.setup = setupFn ? setupFn(world, rng) : null;
    this.state = 'playing'; // playing | testing | won | lost
    this.partsUsed = 0;
    this.startTime = world.time;
    this.message = this.setup ? this.setup.hint : '';
    this.progress = 0;
    this.testTimer = 0;
  }

  /** Count a player-built part toward the star rating. */
  notePartBuilt() {
    this.partsUsed++;
  }

  /** Start a timed test (bridge cart roll / tower balls / launch). */
  startTest(world) {
    if (this.state !== 'playing') return;
    this.state = 'testing';
    this.testTimer = 0;
    if (this.id === 'bridge' && this.setup) {
      // A motor cart drives under the waiting crate and carries it across:
      // the cart, not a shove, is what crosses the player's bridge.
      const crate = this.setup.crate;
      const cc = SY.shapeCenter(crate);
      const dy = 469 - cc.y;
      for (const p of crate.particles) {
        p.y += dy;
        p.py = p.y;
        p.px = p.x;
      }
      const w1 = SY.makeWheel(world, cc.x - 46, 500, 20, 1);
      const w2 = SY.makeWheel(world, cc.x + 46, 500, 20, 1);
      SY.makeBeamBetween(world, w1.particles[0], w2.particles[0], 'steel', 1.6);
      SY.strapCrateToCart(world, crate, w1, w2);
    }
  }

  /** Drop one heavy ball from the sky (tower challenge). */
  dropBall(world, x) {
    if (this.id !== 'tower' || !this.setup) return false;
    if (this.setup.ballsLeft <= 0) return false;
    this.setup.ballsLeft--;
    const ball = SY.makeBall(world, x, 90, 24);
    for (const p of ball.particles) p.px = p.x;
    return true;
  }

  /** Advance the run one frame; returns the current status. */
  update(world, dt) {
    if (!this.setup) return { done: false, progress: 0, message: this.message };
    if (this.state === 'won' || this.state === 'lost') {
      return { done: this.state === 'won', progress: this.progress, message: this.message };
    }
    const check = SY.CHALLENGE_CHECKS[this.id];
    if (!check) return { done: false, progress: 0, message: this.message };
    const result = check(this, world, dt);
    this.progress = result.progress;
    if (result.done) {
      this.state = 'won';
      const stars = SY.starsForParts(this.partsUsed);
      this.stars = stars;
      this.message = result.message + ' — ' + stars + (stars === 1 ? ' star!' : ' stars!');
    } else if (result.failed) {
      this.state = 'lost';
      this.message = result.message;
    } else if (result.message) {
      this.message = result.message;
    }
    return { done: this.state === 'won', progress: this.progress, message: this.message };
  }
};

/** Per-challenge win and fail conditions. */
SY.CHALLENGE_CHECKS = {
  bridge(run, world, dt) {
    const crate = SY.shapeCenter(run.setup.crate);
    const goal = run.setup.goal;
    if (run.state === 'testing') {
      run.testTimer += dt;
      // The crate made it onto the right cliff.
      if (crate.x > 880 && crate.y < 560) {
        return { done: true, progress: 1, message: 'The crate crossed the bridge!' };
      }
      // It fell in the pit or the test ran out of time.
      if (crate.y > 600 || run.testTimer > 14) {
        return {
          done: false,
          failed: true,
          progress: 0,
          message: 'The crate fell. Strengthen the bridge and test again.',
        };
      }
      return { done: false, progress: Math.min(1, (crate.x - 180) / 700), message: 'Testing the bridge…' };
    }
    return { done: false, progress: 0, message: 'Build a bridge, then press Test.' };
  },

  tower(run, world, dt) {
    let toppled = 0;
    for (let i = 0; i < run.setup.tower.length; i++) {
      const c = SY.shapeCenter(run.setup.tower[i]);
      const s = run.setup.starts[i];
      if (Math.hypot(c.x - s.x, c.y - s.y) > 70) toppled++;
    }
    if (toppled >= 9) {
      return { done: true, progress: 1, message: 'Tower toppled! ' + toppled + ' crates down.' };
    }
    if (run.setup.ballsLeft === 0 && world.time - run.startTime > 6 && toppled < 9) {
      // Only fail once the last ball has had time to settle.
      const moving = world.particles.some((p) => Math.hypot(p.x - p.px, p.y - p.py) > 0.6);
      if (!moving) {
        return {
          done: false,
          failed: true,
          progress: toppled / 12,
          message: 'Only ' + toppled + ' crates down. Reset and try again.',
        };
      }
    }
    return {
      done: false,
      progress: toppled / 12,
      message: 'Toppled ' + toppled + ' / 9 — ' + run.setup.ballsLeft + ' balls left.',
    };
  },

  roll(run, world, dt) {
    const ball = SY.shapeCenter(run.setup.ball);
    const goal = run.setup.goal;
    const d = Math.hypot(ball.x - goal.x, ball.y - goal.y);
    if (d < goal.r) {
      return { done: true, progress: 1, message: 'The ball rolled home!' };
    }
    if (ball.y > SY.GROUND_Y - 4 && ball.x > 900 && d > goal.r + 40) {
      return { done: false, progress: 0.6, message: 'The ball is on the ground — guide it lower, not further.' };
    }
    return { done: false, progress: Math.max(0, 1 - d / 1100), message: 'Guide the ball into the ring.' };
  },

  launch(run, world, dt) {
    const crate = SY.shapeCenter(run.setup.crate);
    if (crate.x > 980) {
      return { done: true, progress: 1, message: 'The crate flew over the wall!' };
    }
    return { done: false, progress: Math.max(0, (crate.x - 300) / 680), message: 'Get the crate past x 980.' };
  },
};
