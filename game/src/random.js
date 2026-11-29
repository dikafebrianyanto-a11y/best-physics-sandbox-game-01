// random.js — deterministic seeded random numbers for Senja Yard.
//
// Every random choice in the simulation and in the screenshot scenes comes
// from one of these generators, so a scene built from a seed always plays
// back the same way. Nothing in the game calls Math.random during a run.
var SY = window.SY || (window.SY = {});

/** mulberry32: a small fast seeded PRNG. Returns a function yielding [0, 1). */
SY.mulberry32 = function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/**
 * A named random source with helpers. `seed` is any integer; two sources
 * built from the same seed produce the same sequence.
 */
SY.makeRng = function makeRng(seed) {
  const next = SY.mulberry32(seed);
  return {
    next,
    /** Uniform float in [min, max). */
    range(min, max) {
      return min + (max - min) * next();
    },
    /** Uniform integer in [min, max]. */
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    /** One element of `items`, uniformly. */
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    /** True with probability `p`. */
    chance(p) {
      return next() < p;
    },
    /** A small signed jitter in [-amount, amount]. */
    jitter(amount) {
      return (next() * 2 - 1) * amount;
    },
  };
};
