// One random source for the engine (the simulation, the looks' grids, the
// fluid and the GPU's seeds), in place of Math.random. It starts from a
// random seed, so nothing changes until you lock one: then reseed() starts
// the same sequence again, and the same scene, seed and steps play out the
// same way (Play › Replay a take). IDs and other things that must stay
// unique keep Math.random.

// sfc32: small, fast, and a full 2^128 state.
let a = 0;
let b = 0;
let c = 0;
let d = 0;
let seedNow = 0;
/** Draws since the last reseed (the replay's position in the sequence, for checks). */
export let draws = 0;

export function reseed(seed: number) {
  seedNow = seed >>> 0;
  // splitmix32 spreads a small seed over the whole state.
  let s = seedNow;
  const mix = () => {
    s = (s + 0x9e3779b9) | 0;
    let z = s;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
  a = mix();
  b = mix();
  c = mix();
  d = mix();
  draws = 0;
  for (let i = 0; i < 12; i++) random();
}

/** 0 ≤ x < 1, like Math.random. */
export function random() {
  a >>>= 0;
  b >>>= 0;
  c >>>= 0;
  d >>>= 0;
  const t = (a + b) | 0;
  a = b ^ (b >>> 9);
  b = (c + (c << 3)) | 0;
  c = (c << 21) | (c >>> 11);
  d = (d + 1) | 0;
  const r = (t + d) | 0;
  c = (c + r) | 0;
  draws++;
  return (r >>> 0) / 4294967296;
}

/** The seed the sequence started from. */
export const seedOf = () => seedNow;

/** A fresh seed to show and type (five digits). */
export const freshSeed = () => 1 + Math.floor(Math.random() * 99998);

// A second sequence for the picture: what drawing picks at random (a glyph
// that flickers, a sparkle) comes from here, so however many frames are
// drawn between steps, the simulation's own sequence stays the same.
const look = [0x9e3779b9, 0x243f6a88, 0xb7e15162, 1];
let lookDepth = 0;
/** Run fn with random() drawing from the picture's sequence. */
export function aside<T>(fn: () => T): T {
  if (lookDepth++) {
    try {
      return fn();
    } finally {
      lookDepth--;
    }
  }
  const was = [a, b, c, d, draws];
  [a, b, c, d] = look;
  try {
    return fn();
  } finally {
    look[0] = a;
    look[1] = b;
    look[2] = c;
    look[3] = d;
    [a, b, c, d, draws] = was;
    lookDepth--;
  }
}

reseed(freshSeed());
