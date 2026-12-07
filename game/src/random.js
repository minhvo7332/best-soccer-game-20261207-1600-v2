// Seeded random numbers (mulberry32). One job: deterministic randomness so a
// staged screenshot (?shot=peak) is the same frame every time it is taken.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick one item from an array with the seeded rng. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** A number in [min, max) from the seeded rng. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Clamp a value into [min, max]. */
export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/** Linear interpolation. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}
