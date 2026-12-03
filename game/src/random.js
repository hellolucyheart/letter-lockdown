// Seeded random numbers, so a game (and a screenshot) can be replayed
// exactly: the same seed always deals the same board. Mulberry32 is a
// tiny generator with good-enough spread for shuffling letters.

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

/** A random integer in [0, n) from `rand`. */
export function intBelow(rand, n) {
  return Math.floor(rand() * n);
}

/** Shuffle a copy of `items` in place order using `rand` (Fisher-Yates). */
export function shuffle(rand, items) {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = intBelow(rand, i + 1);
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/** Pick one element of `items` at random. */
export function pick(rand, items) {
  return items[intBelow(rand, items.length)];
}
