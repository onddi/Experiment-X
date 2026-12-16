// Fractals: shapes that repeat inside themselves. As curves the particles
// hold (Geometric shape), as filled icons (Shape › Icon and obstacles), and the
// small pieces of maths the field, the zoom and the transitions share.
//
// Curves are worked out once per type and depth as line segments, then a
// particle's u (0–1) picks a spot along them by length, so every particle has
// a fixed place and a change of depth or zoom is a glide, not a reshuffle.

export const FRACTAL_GEOS: [string, string][] = [
  ['koch', 'Koch snowflake'], ['dragon', 'Dragon curve'], ['hilbert', 'Hilbert curve'], ['fern', 'Fern'],
  ['ftree', 'Branching tree'], ['carpet', 'Sierpiński carpet'], ['julia', 'Julia set'],
];
const FRACTAL_SET = new Set(['sierpinski', ...FRACTAL_GEOS.map(([k]) => k)]);
export const isFractalGeo = (t: string) => FRACTAL_SET.has(t);
/** Fractals with a Depth (the fern and the Julia set are points, as deep as they go). */
export const fractalHasDepth = (t: string) => isFractalGeo(t) && t !== 'fern' && t !== 'julia';
/** Fractals that zoom into themselves without end (a copy of the whole sits in a corner). */
export const fractalZooms = (t: string) => t === 'sierpinski' || t === 'carpet' || t === 'fern';

/** Filled fractals for icons and obstacles. */
export const FRACTAL_ICONS: [string, string][] = [
  ['f-koch', 'Koch snowflake'], ['f-sierpinski', 'Sierpiński triangle'], ['f-carpet', 'Sierpiński carpet'], ['f-tree', 'Branching tree'], ['f-dragon', 'Dragon curve'],
];

// What the main loop sets each frame: depth (1–7, whole levels), zoom (in
// levels, counts up without end) and the Julia set's c.
const F = { depth: 3, zoom: 0, cRe: -0.8, cIm: 0.156 };
export function setFractal(depth: number, zoom: number, cRe: number, cIm: number) {
  F.depth = Math.max(1, Math.min(7, Math.round(depth)));
  F.zoom = zoom;
  F.cRe = cRe;
  F.cIm = cIm;
}
/** The Julia set's c for a Shape value (0–1): round the classic circle of connected sets. */
export function juliaC(shape: number): [number, number] {
  const a = shape * Math.PI * 2;
  return [0.7885 * Math.cos(a), 0.7885 * Math.sin(a)];
}

// --- segments ------------------------------------------------------------------

type Segs = { xy: Float32Array; cum: Float32Array; total: number };
function segs(list: number[]): Segs {
  const m = list.length / 4;
  const xy = Float32Array.from(list);
  const cum = new Float32Array(m);
  let total = 0;
  for (let j = 0; j < m; j++) {
    total += Math.hypot(xy[j * 4 + 2] - xy[j * 4], xy[j * 4 + 3] - xy[j * 4 + 1]);
    cum[j] = total;
  }
  return { xy, cum, total };
}
function onSegs(s: Segs, u: number): [number, number] {
  const d = u * s.total;
  let lo = 0;
  let hi = s.cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (s.cum[mid] < d) lo = mid + 1;
    else hi = mid;
  }
  const start = lo ? s.cum[lo - 1] : 0;
  const f = Math.max(0, Math.min(1, (d - start) / Math.max(1e-9, s.cum[lo] - start)));
  const k = lo * 4;
  return [s.xy[k] + (s.xy[k + 2] - s.xy[k]) * f, s.xy[k + 1] + (s.xy[k + 3] - s.xy[k + 1]) * f];
}
// A polyline as segments, fitted to radius 1 about the centre.
function fit(pts: number[][], closed: boolean, r = 0.95): number[] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) (x0 = Math.min(x0, x)), (y0 = Math.min(y0, y)), (x1 = Math.max(x1, x)), (y1 = Math.max(y1, y));
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const k = (2 * r) / Math.max(x1 - x0, y1 - y0, 1e-9);
  const out: number[] = [];
  const m = pts.length - (closed ? 0 : 1);
  for (let j = 0; j < m; j++) {
    const [ax, ay] = pts[j];
    const [bx, by] = pts[(j + 1) % pts.length];
    out.push((ax - cx) * k, (ay - cy) * k, (bx - cx) * k, (by - cy) * k);
  }
  return out;
}

const tri = () => [0, 1, 2].map((j) => [Math.cos(-Math.PI / 2 + (j * 2 * Math.PI) / 3), Math.sin(-Math.PI / 2 + (j * 2 * Math.PI) / 3)]);

/** The Koch snowflake's outline at a depth (each side's middle third pushed out). */
export function kochPts(depth: number): number[][] {
  let pts = tri();
  for (let d = 0; d < depth; d++) {
    const next: number[][] = [];
    for (let j = 0; j < pts.length; j++) {
      const [ax, ay] = pts[j];
      const [bx, by] = pts[(j + 1) % pts.length];
      const dx = (bx - ax) / 3;
      const dy = (by - ay) / 3;
      // The triangle runs clockwise on screen (y down), so outward is to the left.
      const px = ax + dx * 1.5 + dy * 0.866;
      const py = ay + dy * 1.5 - dx * 0.866;
      next.push([ax, ay], [ax + dx, ay + dy], [px, py], [ax + 2 * dx, ay + 2 * dy]);
    }
    pts = next;
  }
  return pts;
}
/** The dragon curve: fold a strip in half again and again, open it at right angles. */
export function dragonPts(iter: number): number[][] {
  const turns: number[] = [];
  for (let i = 0; i < iter; i++) {
    const back = turns.slice().reverse().map((t) => -t);
    turns.push(1, ...back);
  }
  const pts = [[0, 0]];
  let x = 0, y = 0, dx = 1, dy = 0;
  x += dx;
  pts.push([x, y]);
  for (const t of turns) {
    [dx, dy] = t > 0 ? [-dy, dx] : [dy, -dx];
    x += dx;
    y += dy;
    pts.push([x, y]);
  }
  return pts;
}
/** Cell (x, y) of the d-th step along a Hilbert curve on a side × side grid. */
export function hilbertXY(side: number, d: number): [number, number] {
  let x = 0, y = 0, t = d;
  for (let s = 1; s < side; s *= 2) {
    const rx = 1 & (t >> 1);
    const ry = 1 & (t ^ rx);
    if (ry === 0) {
      if (rx === 1) {
        x = s - 1 - x;
        y = s - 1 - y;
      }
      [x, y] = [y, x];
    }
    x += s * rx;
    y += s * ry;
    t >>= 2;
  }
  return [x, y];
}
function hilbertPts(order: number): number[][] {
  const side = 1 << order;
  return Array.from({ length: side * side }, (_, d) => hilbertXY(side, d)).map(([x, y]) => [x, side - 1 - y]);
}
// Branches: a trunk, then two smaller branches from each tip.
function treeSegs(levels: number, out: number[] | null = null, x = 0, y = 1, a = -Math.PI / 2, len = 0.62, lv = 0): number[] {
  const o = out ?? [];
  const ex = x + Math.cos(a) * len;
  const ey = y + Math.sin(a) * len;
  o.push(x, y, ex, ey);
  if (lv + 1 < levels) {
    treeSegs(levels, o, ex, ey, a - 0.45, len * 0.7, lv + 1);
    treeSegs(levels, o, ex, ey, a + 0.45, len * 0.7, lv + 1);
  }
  return o;
}
// The carpet: the outer square and every hole's edges.
function carpetSegs(depth: number): number[] {
  const o: number[] = [];
  const sq = (x: number, y: number, s: number) => o.push(x, y, x + s, y, x + s, y, x + s, y + s, x + s, y + s, x, y + s, x, y + s, x, y);
  sq(-1, -1, 2);
  const go = (x: number, y: number, s: number, d: number) => {
    const t = s / 3;
    sq(x + t, y + t, t);
    if (d <= 1) return;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) go(x + i * t, y + j * t, t, d - 1);
  };
  go(-1, -1, 2, depth);
  return o.map((v) => v * 0.92);
}
// The triangle: the edges of each of the 3^depth small triangles.
function sierpSegs(depth: number): number[] {
  const o: number[] = [];
  const c = tri();
  const go = (ox: number, oy: number, s: number, d: number) => {
    if (d === 0) {
      for (let j = 0; j < 3; j++) {
        const [ax, ay] = c[j];
        const [bx, by] = c[(j + 1) % 3];
        o.push(ox + ax * s, oy + ay * s + 0.15, ox + bx * s, oy + by * s + 0.15);
      }
      return;
    }
    for (const [cx, cy] of c) go(ox + cx * s * 0.5, oy + cy * s * 0.5, s * 0.5, d - 1);
  };
  go(0, 0, 1, depth);
  return o;
}

const DEPTH_CAP: Record<string, number> = { koch: 6, dragon: 7, hilbert: 6, ftree: 7, carpet: 4, sierpinski: 6 };
const segCache = new Map<string, Segs>();
function segsFor(type: string, depth: number): Segs {
  const d = Math.min(DEPTH_CAP[type] ?? 6, depth);
  const key = `${type}|${d}`;
  let s = segCache.get(key);
  if (s) return s;
  switch (type) {
    case 'koch': s = segs(fit(kochPts(d), true)); break;
    case 'dragon': s = segs(fit(dragonPts(d * 2 + 2), false)); break;
    case 'hilbert': s = segs(fit(hilbertPts(d), false, 0.9)); break;
    case 'ftree': s = segs(treeSegs(d + 3).map((v, j) => (j % 2 ? v - 0.08 : v) * 1.05)); break;
    case 'carpet': s = segs(carpetSegs(d)); break;
    default: s = segs(sierpSegs(d)); break;
  }
  segCache.set(key, s);
  return s;
}

// --- point clouds: the fern and the Julia set ----------------------------------

// A small seeded random, so each particle keeps its own spot.
const rnd = (i: number) => {
  let s = (i * 2654435761) >>> 0;
  s ^= s >>> 15;
  s = Math.imul(s, 2246822519) >>> 0;
  s ^= s >>> 13;
  return (s >>> 0) / 4294967296;
};
// Barnsley's fern: four maps; points from the chaos game, in fern units (x −2.2…2.7, y 0…10).
const FERN = [
  [0, 0, 0, 0.16, 0, 0, 0.01],
  [0.85, 0.04, -0.04, 0.85, 0, 1.6, 0.86],
  [0.2, -0.26, 0.23, 0.22, 0, 1.6, 0.93],
  [-0.15, 0.28, 0.26, 0.24, 0, 0.44, 1],
];
let fernPts: Float32Array | null = null;
function fernCloud(count: number): Float32Array {
  if (fernPts && fernPts.length === count * 2) return fernPts;
  const out = new Float32Array(count * 2);
  let x = 0, y = 0;
  for (let i = -20; i < count; i++) {
    const r = rnd(i + 99);
    const m = FERN.find((f) => r < f[6])!;
    [x, y] = [m[0] * x + m[1] * y + m[4], m[2] * x + m[3] * y + m[5]];
    if (i >= 0) (out[i * 2] = x), (out[i * 2 + 1] = y);
  }
  return (fernPts = out);
}
// The main map's fixed point (the tip all the fronds curl towards), its scale and turn.
const FERN_FIX = (() => {
  // x = .85x + .04y, y = −.04x + .85y + 1.6
  const a = 0.85, b = 0.04, c = -0.04, d = 0.85, f = 1.6;
  const det = (1 - a) * (1 - d) - b * c;
  return [(b * f) / det, ((1 - a) * f) / det];
})();
const FERN_K = Math.hypot(0.85, 0.04);
const FERN_A = Math.atan2(-0.04, 0.85);

// The Julia set by running z → z² + c backwards: each point is ±√(previous − c),
// the sign kept the same as last frame's so points slide as c changes.
const JS = 1.45; // the set's reach, fitted to radius 1
let julia: Float32Array | null = null;
let juliaKey = '';
function juliaCloud(count: number): Float32Array {
  const key = `${count}|${F.cRe.toFixed(5)}|${F.cIm.toFixed(5)}`;
  if (julia && key === juliaKey) return julia;
  const prev = julia && julia.length === count * 2 ? julia : null;
  const out = new Float32Array(count * 2);
  let x = 1, y = 0;
  for (let i = -24; i < count; i++) {
    // √(z − c), principal branch.
    const ax = x - F.cRe;
    const ay = y - F.cIm;
    const m = Math.hypot(ax, ay);
    let sx = Math.sqrt(Math.max(0, (m + ax) / 2));
    let sy = Math.sqrt(Math.max(0, (m - ax) / 2)) * (ay < 0 ? -1 : 1);
    let flip = rnd(i + 7) < 0.5;
    if (prev && i >= 0) {
      const px = prev[i * 2] * JS;
      const py = prev[i * 2 + 1] * JS;
      flip = (px - sx) ** 2 + (py - sy) ** 2 > (px + sx) ** 2 + (py + sy) ** 2;
    }
    if (flip) (sx = -sx), (sy = -sy);
    x = sx;
    y = sy;
    if (i >= 0) (out[i * 2] = x / JS), (out[i * 2 + 1] = y / JS);
  }
  juliaKey = key;
  return (julia = out);
}

// --- zoom ----------------------------------------------------------------------

// Zooming in on a fixed point p by k per level: a point d away is drawn
// k^(zoom − j) times further out, j the fewest whole levels back that keep it
// in view (within reach L, and inside the shape's own outline when given). So
// points stream out of the corner and, once out of view, come back in a level
// smaller: the same picture, forever.
function zoomed(x: number, y: number, px: number, py: number, k: number, turn: number, L: number, inside?: (x: number, y: number) => boolean): [number, number] {
  const z = F.zoom;
  if (z <= 0) return [x, y];
  const dx = x - px;
  const dy = y - py;
  const d = Math.hypot(dx, dy);
  if (d < 1e-9) return [x, y];
  const lk = Math.log(k);
  let j = Math.max(0, Math.ceil(z - Math.log(L / d) / lk));
  for (;;) {
    const e = z - j;
    const s = Math.exp(e * lk);
    const a = turn * e;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const qx = px + (dx * c - dy * sn) * s;
    const qy = py + (dx * sn + dy * c) * s;
    if (!inside || e <= 0 || inside(qx, qy)) return [qx, qy];
    j++;
  }
}
const TRI = tri();
const inTri = (x: number, y: number) => TRI.every(([cx, cy]) => -(x * cx + (y - 0.15) * cy) <= 0.5 + 1e-4);
const inSquare = (x: number, y: number) => Math.abs(x) <= 0.92 + 1e-4 && Math.abs(y) <= 0.92 + 1e-4;

/** A point on a fractal, radius about 1 (y down). */
/**
 * For the GPU (gpusim.ts HOMES_FS): a point before the zoom (the fern in fern
 * units, the Julia set's cloud index in x), the zoom's fixed point, scale per
 * level, turn per level and reach, and the outline that keeps a point
 * (1 the triangle, 2 the square, 3 none and the fern's fit, 4 the Julia set).
 */
export function fractalBase(type: string, u: number, v: number, count: number): [number, number] {
  const N = Math.max(1, count);
  const k = Math.min(N - 1, Math.floor(u * N));
  if (type === 'fern') {
    const P = fernCloud(N);
    return [P[k * 2], P[k * 2 + 1]];
  }
  if (type === 'julia') return [k, 0];
  const s = segsFor(type, F.depth);
  return onSegs(s, type === 'sierpinski' ? (u + v * 0.001) % 1 : u);
}
export function fractalZoomSpec(type: string): { mode: number; p: [number, number]; k: number; turn: number; L: number } {
  if (type === 'sierpinski') return { mode: 1, p: [0, -0.85], k: 2, turn: 0, L: 1.9 };
  if (type === 'carpet') return { mode: 2, p: [-0.92, -0.92], k: 3, turn: 0, L: 2.7 };
  if (type === 'fern') return { mode: 3, p: [FERN_FIX[0], FERN_FIX[1]], k: 1 / FERN_K, turn: -FERN_A, L: 10 };
  if (type === 'julia') return { mode: 4, p: [0, 0], k: 1, turn: 0, L: 1 };
  return { mode: 0, p: [0, 0], k: 1, turn: 0, L: 1 };
}
/** The Julia set's points for c now (count of them, x and y), as the GPU starts from. */
export const juliaPoints = (count: number) => juliaCloud(Math.max(1, count));
/** The depth the curves are drawn to now. */
export const fractalDepthNow = () => F.depth;
export function fractalPoint(type: string, u: number, v: number, count: number): [number, number] {
  const N = Math.max(1, count);
  if (type === 'fern') {
    const P = fernCloud(N);
    const k = Math.min(N - 1, Math.floor(u * N));
    // Zoom in fern units towards the tip, turning with the frond.
    const [x, y] = zoomed(P[k * 2], P[k * 2 + 1], FERN_FIX[0], FERN_FIX[1], 1 / FERN_K, -FERN_A, 10);
    return [(x - 0.25) / 5.2, -(y - 5) / 5.2];
  }
  if (type === 'julia') {
    const P = juliaCloud(N);
    const k = Math.min(N - 1, Math.floor(u * N));
    return [P[k * 2], P[k * 2 + 1]];
  }
  const s = segsFor(type, F.depth);
  // The triangle's line gets a hair of width from v, as before.
  let [x, y] = onSegs(s, type === 'sierpinski' ? (u + v * 0.001) % 1 : u);
  if (type === 'sierpinski') [x, y] = zoomed(x, y, 0, -0.85, 2, 0, 1.9, inTri);
  else if (type === 'carpet') [x, y] = zoomed(x, y, -0.92, -0.92, 3, 0, 2.7, inSquare);
  return [x, y];
}

// --- filled icons ----------------------------------------------------------------

/** Draw a filled fractal in the current fill colour, centred on (cx, cy), about 2·s across. False if id isn't one. */
export function drawFractalIcon(g: CanvasRenderingContext2D, id: string, cx: number, cy: number, s: number, depth = 4): boolean {
  switch (id) {
    case 'f-koch': {
      const pts = kochPts(Math.min(5, depth));
      g.beginPath();
      pts.forEach(([x, y], k) => (k ? g.lineTo(cx + x * s * 0.92, cy + y * s * 0.92 + s * 0.04) : g.moveTo(cx + x * s * 0.92, cy + y * s * 0.92 + s * 0.04)));
      g.closePath();
      g.fill();
      return true;
    }
    case 'f-sierpinski': {
      const c = tri();
      const go = (ox: number, oy: number, r: number, d: number) => {
        if (d === 0) {
          g.moveTo(ox + c[0][0] * r, oy + c[0][1] * r);
          g.lineTo(ox + c[1][0] * r, oy + c[1][1] * r);
          g.lineTo(ox + c[2][0] * r, oy + c[2][1] * r);
          g.closePath();
          return;
        }
        for (const [x, y] of c) go(ox + x * r * 0.5, oy + y * r * 0.5, r * 0.5, d - 1);
      };
      g.beginPath();
      go(cx, cy + s * 0.15, s, Math.min(6, depth));
      g.fill();
      return true;
    }
    case 'f-carpet': {
      const side = s * 1.8;
      g.fillRect(cx - side / 2, cy - side / 2, side, side);
      const op = g.globalCompositeOperation;
      g.globalCompositeOperation = 'destination-out';
      const go = (x: number, y: number, w: number, d: number) => {
        const t = w / 3;
        g.fillRect(x + t, y + t, t, t);
        if (d <= 1) return;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) go(x + i * t, y + j * t, t, d - 1);
      };
      go(cx - side / 2, cy - side / 2, side, Math.min(4, depth));
      g.globalCompositeOperation = op;
      return true;
    }
    case 'f-tree': {
      const st = g.strokeStyle;
      g.strokeStyle = g.fillStyle;
      g.lineCap = 'round';
      const levels = Math.min(9, depth + 4);
      const go = (x: number, y: number, a: number, len: number, lv: number) => {
        const ex = x + Math.cos(a) * len;
        const ey = y + Math.sin(a) * len;
        g.lineWidth = Math.max(1.5, s * 0.13 * 0.68 ** lv);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(ex, ey);
        g.stroke();
        if (lv + 1 < levels) {
          go(ex, ey, a - 0.45, len * 0.7, lv + 1);
          go(ex, ey, a + 0.45, len * 0.7, lv + 1);
        }
      };
      go(cx, cy + s * 0.98, -Math.PI / 2, s * 0.62, 0);
      g.strokeStyle = st;
      return true;
    }
    case 'f-dragon': {
      const pts = fit(dragonPts(Math.min(12, depth * 2 + 2)), false, 0.95);
      const st = g.strokeStyle;
      g.strokeStyle = g.fillStyle;
      g.lineWidth = Math.max(2, s * 0.05);
      g.lineCap = 'round';
      g.lineJoin = 'round';
      g.beginPath();
      for (let j = 0; j < pts.length; j += 4) {
        if (!j) g.moveTo(cx + pts[0] * s, cy + pts[1] * s);
        g.lineTo(cx + pts[j + 2] * s, cy + pts[j + 3] * s);
      }
      g.stroke();
      g.strokeStyle = st;
      return true;
    }
  }
  return false;
}

// --- split: copies of the shape in the triangle's corners -------------------------

/**
 * Where a shape's point goes when the shape splits: at level 1 each particle
 * joins one of three half-size copies in a triangle's corners (by its index),
 * at level 2 one of nine, and so on. lv may be fractional while it glides.
 * x, y are relative to the shape's centre; R its radius.
 */
export function splitPoint(i: number, x: number, y: number, R: number, lv: number, out: number[]) {
  const c = SPLIT_C;
  let k = i;
  let ox = 0, oy = 0, s = 1;
  const whole = Math.floor(lv);
  const f = lv - whole;
  for (let d = 0; d < whole + 1; d++) {
    const j = k % 3;
    k = (k - j) / 3;
    const step = d < whole ? 1 : f;
    if (step <= 0) break;
    // Each level halves the copy and moves it half way to its corner.
    const ns = s * (1 - 0.5 * step);
    ox += c[j][0] * R * s * 0.5 * step;
    oy += c[j][1] * R * s * 0.5 * step;
    s = ns;
  }
  out[0] = ox + x * s;
  out[1] = oy + y * s;
}
const SPLIT_C = tri();
