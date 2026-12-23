// Strange attractors: chaotic systems whose paths never repeat yet stay on one
// tangled shape (Lorenz's butterfly, Aizawa's apple, Thomas's knot…). Each is
// followed once, long enough to fill its shape, and kept as a loop of points;
// a particle sits at a place along it and travels on (Flow along), so the
// crowd streams along the attractor the way the equations do. The shapes are
// solids (shapes.ts solidPoint): they turn, tilt and stand in depth like the
// others, and on the GPU the loop is a texture (gpusim.ts HOMES_FS, uPath).

type Deriv = (x: number, y: number, z: number, o: number[]) => void;
type Def = { label: string; f: Deriv; start: [number, number, number]; dt: number; every: number; burn: number };

/** Points along each loop. */
export const PATH_N = 4096;

const DEFS: Record<string, Def> = {
  lorenz: {
    label: 'Lorenz attractor',
    f: (x, y, z, o) => ((o[0] = 10 * (y - x)), (o[1] = x * (28 - z) - y), (o[2] = x * y - (8 / 3) * z)),
    start: [0.1, 0, 0], dt: 0.005, every: 4, burn: 2000,
  },
  aizawa: {
    label: 'Aizawa attractor',
    f: (x, y, z, o) => {
      const a = 0.95, b = 0.7, c = 0.6, d = 3.5, e = 0.25, f = 0.1;
      o[0] = (z - b) * x - d * y;
      o[1] = d * x + (z - b) * y;
      o[2] = c + a * z - (z * z * z) / 3 - (x * x + y * y) * (1 + e * z) + f * z * x * x * x;
    },
    start: [0.1, 0, 0], dt: 0.01, every: 4, burn: 3000,
  },
  thomas: {
    label: 'Thomas attractor',
    f: (x, y, z, o) => ((o[0] = Math.sin(y) - 0.18 * x), (o[1] = Math.sin(z) - 0.18 * y), (o[2] = Math.sin(x) - 0.18 * z)),
    start: [1.1, 1.1, -0.01], dt: 0.05, every: 6, burn: 3000,
  },
  halvorsen: {
    label: 'Halvorsen attractor',
    f: (x, y, z, o) => {
      const a = 1.4;
      o[0] = -a * x - 4 * y - 4 * z - y * y;
      o[1] = -a * y - 4 * z - 4 * x - z * z;
      o[2] = -a * z - 4 * x - 4 * y - x * x;
    },
    start: [-1.48, -1.51, 2.04], dt: 0.004, every: 4, burn: 2000,
  },
  dadras: {
    label: 'Dadras attractor',
    f: (x, y, z, o) => ((o[0] = y - 3 * x + 2.7 * y * z), (o[1] = 1.7 * y - x * z + z), (o[2] = 2 * x * y - 9 * z)),
    start: [1.1, 2.1, -2], dt: 0.005, every: 5, burn: 3000,
  },
  rossler: {
    label: 'Rössler attractor',
    f: (x, y, z, o) => ((o[0] = -y - z), (o[1] = x + 0.2 * y), (o[2] = 0.2 + z * (x - 5.7))),
    start: [0.1, 0, 0], dt: 0.02, every: 4, burn: 3000,
  },
  nose: {
    label: 'Nosé–Hoover attractor',
    f: (x, y, z, o) => ((o[0] = y), (o[1] = -x + y * z), (o[2] = 1.5 - y * y)),
    start: [0, 5, 0], dt: 0.01, every: 6, burn: 3000,
  },
  sprott: {
    label: 'Sprott attractor',
    f: (x, y, z, o) => ((o[0] = y + 2.07 * x * y + x * z), (o[1] = 1 - 1.79 * x * x + y * z), (o[2] = x - x * x - y * y)),
    start: [0.63, 0.47, -0.54], dt: 0.006, every: 4, burn: 2000,
  },
};

/** The attractors as solid shapes: [id, label]. */
export const ATTRACTOR_SOLIDS: [string, string][] = Object.entries(DEFS).map(([k, d]) => [k, d.label]);
export const isAttractor = (s: string) => s in DEFS;

const paths = new Map<string, Float32Array>();

/** The loop of PATH_N points (x, y, z, 0 each), centred and scaled to fit a radius of 1. */
export function attractorPath(name: string): Float32Array {
  let P = paths.get(name);
  if (P) return P;
  const D = DEFS[name] ?? DEFS.lorenz;
  const k1 = [0, 0, 0], k2 = [0, 0, 0], k3 = [0, 0, 0], k4 = [0, 0, 0];
  let [x, y, z] = D.start;
  const h = D.dt;
  const rk = () => {
    D.f(x, y, z, k1);
    D.f(x + (h / 2) * k1[0], y + (h / 2) * k1[1], z + (h / 2) * k1[2], k2);
    D.f(x + (h / 2) * k2[0], y + (h / 2) * k2[1], z + (h / 2) * k2[2], k3);
    D.f(x + h * k3[0], y + h * k3[1], z + h * k3[2], k4);
    x += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    y += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    z += (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
  };
  for (let i = 0; i < D.burn; i++) rk();
  // A quarter more than needed, then cut where the path comes back closest to
  // its start, so the loop's seam is a short hop rather than a leap across.
  const M = Math.round(PATH_N * 1.25);
  const raw = new Float32Array(M * 3);
  for (let i = 0; i < M; i++) {
    for (let s = 0; s < D.every; s++) rk();
    raw[i * 3] = x;
    raw[i * 3 + 1] = y;
    raw[i * 3 + 2] = z;
  }
  let m = M - 1, best = Infinity;
  for (let i = Math.round(M * 0.75); i < M; i++) {
    const d = (raw[i * 3] - raw[0]) ** 2 + (raw[i * 3 + 1] - raw[1]) ** 2 + (raw[i * 3 + 2] - raw[2]) ** 2;
    if (d < best) (best = d), (m = i);
  }
  P = new Float32Array(PATH_N * 4);
  for (let i = 0; i < PATH_N; i++) {
    const f = (i / PATH_N) * m, a = Math.floor(f), b = Math.min(m, a + 1), s = f - a;
    for (let c = 0; c < 3; c++) P[i * 4 + c] = raw[a * 3 + c] + (raw[b * 3 + c] - raw[a * 3 + c]) * s;
  }
  // Centre on its bounds (a few rare far swings left out, so they don't shrink
  // the rest) and fit the longest side into -1..1; z up becomes y up on screen.
  const lo = [0, 0, 0], hi = [0, 0, 0];
  for (let a = 0; a < 3; a++) {
    const col = Float32Array.from({ length: PATH_N }, (_, i) => P![i * 4 + a]).sort();
    lo[a] = col[Math.floor(PATH_N * 0.005)];
    hi[a] = col[Math.ceil(PATH_N * 0.995) - 1];
  }
  const mid = [0, 1, 2].map((a) => (lo[a] + hi[a]) / 2);
  const k = 2 / Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-9);
  for (let i = 0; i < PATH_N; i++) {
    const X = (P[i * 4] - mid[0]) * k, Y = (P[i * 4 + 1] - mid[1]) * k, Z = (P[i * 4 + 2] - mid[2]) * k;
    P[i * 4] = X;
    P[i * 4 + 1] = -Z;
    P[i * 4 + 2] = Y;
  }
  paths.set(name, P);
  return P;
}

/** How far along the loops everyone has travelled (0..1, wraps): main.ts moves it with Flow along. */
let shift = 0;
export function attractorFlow(by: number) {
  shift = (shift + by) % 1;
  if (shift < 0) shift += 1;
}
export const attractorShift = () => shift;

/** A particle's width off the line (a thin tube, so the crowd reads as a ribbon, not a thread). */
export function attractorJitter(v: number): [number, number, number] {
  const a = Math.sin(v * 12.9898) * 43758.5453, b = Math.sin(v * 78.233) * 12345.6789, c = Math.sin(v * 39.425) * 24634.6345;
  const r = 0.022;
  return [(a - Math.floor(a) - 0.5) * r, (b - Math.floor(b) - 0.5) * r, (c - Math.floor(c) - 0.5) * r];
}

/** The point at u (0..1 along the loop, before the travel) with v's width off the line. */
export function attractorPoint(name: string, u: number, v: number): [number, number, number] {
  const P = attractorPath(name);
  const f = (((u + shift) % 1) + 1) % 1 * PATH_N;
  const i = Math.floor(f) % PATH_N, j = (i + 1) % PATH_N, s = f - Math.floor(f);
  const [jx, jy, jz] = attractorJitter(v);
  return [
    P[i * 4] + (P[j * 4] - P[i * 4]) * s + jx,
    P[i * 4 + 1] + (P[j * 4 + 1] - P[i * 4 + 1]) * s + jy,
    P[i * 4 + 2] + (P[j * 4 + 2] - P[i * 4 + 2]) * s + jz,
  ];
}
