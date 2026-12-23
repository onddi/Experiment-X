// The particles and the view they move in: state the simulation, the
// renderer and the inputs all read. The arrays are struct-of-arrays, which
// keeps thousands of particles cheap to update. Other modules read these
// live; only the setters below change which array or count is current.

export let cap = 0;
export let px = new Float32Array(0);
export let py = new Float32Array(0);
export let vx = new Float32Array(0);
export let vy = new Float32Array(0);
export let ox = new Float32Array(0); // previous position, for streaks
export let oy = new Float32Array(0);
export let tone = new Float32Array(0); // 0..1 position along the palette
export let gl = new Float32Array(0); // glyph choice, 0..1
export let age = new Float32Array(0); // frames since (re)spawn, for fading in and out
export let span = new Float32Array(0); // this particle's lifetime in frames (Lifespan setting)
export let rnd = new Float32Array(0); // a random 0..1 drawn at birth (size variety)
export let psz = new Float32Array(0); // per-particle size multiplier, worked out each frame
export let hx = new Float32Array(0); // home position (Shape section)
export let hy = new Float32Array(0);
export let pz = new Float32Array(0); // depth: 0 far, 1 near
export let dead = new Float32Array(0); // 1 while waiting for an emitter to (re)launch it
export let free = new Float32Array(0); // 1 for face-effect particles: no home, short life
export let gone = new Float32Array(0); // seconds when it started fading out (count going down), 0 = staying
export let kid = new Float32Array(0); // Spawning: 0 an ordinary particle, 1 a slot for children (a child while alive), 2 a grandchild, 3 a slot's old particle fading out
export let rest = new Float32Array(0); // Collisions: 1 while stuck or resting on a pile
// Particles fade in after a (re)spawn and fade out before the end of a lifespan,
// so they never pop in or out.
export const FADE_IN = 45;
export const FADE_OUT = 45;
/** How many particles are in use (the arrays hold `cap`). */
export let n = 0;

/** The view in CSS pixels, its pixel ratio, and the simulation clock in seconds. */
export let w = 0;
export let h = 0;
export let t = 0;
export let dpr = 1;

/** Room for `want` particles: every array grows, keeping the first `n`. */
export function growArrays(want: number) {
  if (want <= cap) return;
  const grow = (a: Float32Array) => {
    const b = new Float32Array(want);
    b.set(a.subarray(0, n));
    return b;
  };
  [px, py, vx, vy, ox, oy, tone, gl, age, span, rnd, psz, dead, hx, hy, pz, free, gone, kid, rest] = [px, py, vx, vy, ox, oy, tone, gl, age, span, rnd, psz, dead, hx, hy, pz, free, gone, kid, rest].map(grow);
  cap = want;
}
export function setN(v: number) {
  n = v;
}
export function setViewport(width: number, height: number, ratio: number) {
  w = width;
  h = height;
  dpr = ratio;
}
export function setT(v: number) {
  t = v;
}
