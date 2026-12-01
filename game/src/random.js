// Emberfall — small seeded random helpers.
// The world is generated from one seed so a screenshot run can replay the
// exact same island: same trees, rocks, bushes and ponds every time.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Pick an integer in [min, max] from a seeded rng.
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// Pick a float in [min, max) from a seeded rng.
export function randFloat(rng, min, max) {
  return min + rng() * (max - min);
}

// Choose one element of an array with a seeded rng.
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
