// Field styles: the particles drawn as one substance instead of one mark each.
// The particles are splatted onto a coarse grid and blurred into a smooth
// density field, then the field is drawn: as a liquid with a lit surface,
// as contour lines, as drifting smoke, or (Cells) as the patch of screen
// nearest each particle. The grid is drawn scaled up with smoothing, so
// edges stay soft at a fraction of the cost of full resolution.

import { random } from './rng.ts';
import type { FieldSim } from './fieldsim.ts';
import type { FieldGL, FieldGLExtra, FieldGLParams, FieldInto, GpuFieldStyle } from './fieldgl.ts';
type Crystal = { x: number; y: number; a: number; L: number; r: number; col: number[]; seed: number };
type Rgb = readonly [number, number, number] | number[];
/** What Frost draws its crystals with: the 2D context, or the GPU pen that acts like one. */
export type FieldPen = Pick<CanvasRenderingContext2D, 'beginPath' | 'moveTo' | 'lineTo' | 'arc' | 'stroke' | 'fill'> & {
  strokeStyle: string | CanvasGradient | CanvasPattern;
  fillStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  globalAlpha: number;
  lineCap: CanvasLineCap;
};
export type FieldStyle = 'liquid' | 'cells' | 'contours' | 'smoke' | 'wash' | 'lava' | 'terrain' | 'caustics' | 'aurora' | 'marbling' | 'rain' | 'slime' | 'turing' | 'ferro' | 'frost' | 'flames' | 'stained' | 'rivals' | 'mycelium' | 'ants' | 'termites' | 'colonise' | 'lenia';
export const FIELD_STYLES = new Set<string>(['liquid', 'cells', 'contours', 'smoke', 'lava', 'terrain', 'caustics', 'aurora', 'marbling', 'rain', 'slime', 'turing', 'ferro', 'frost', 'flames', 'stained', 'rivals', 'mycelium', 'ants', 'termites', 'colonise', 'lenia']);
// How many grid cells each look gets on a phone (sharp edges need more).
// Reaction-diffusion runs many steps a frame, and its pattern is a few cells
// wide, so it gets a coarser grid (which also makes the pattern bigger).
const CELLS: Partial<Record<FieldStyle, number>> = { liquid: 130000, contours: 130000, lava: 130000, cells: 90000, caustics: 90000, marbling: 90000, slime: 90000, terrain: 70000, turing: 26000, ferro: 130000, stained: 90000, rivals: 90000, mycelium: 90000, ants: 70000, termites: 22000, lenia: 14000 };
// Glowing looks add light on a dark background.
const ADDS = new Set<FieldStyle>(['aurora', 'slime', 'flames', 'rivals', 'mycelium', 'ants']);
/** Styles whose particles steer by what the field holds (FieldRender.steer). */
/** Reaction-diffusion's patterns: feed and kill (Gray-Scott), from Pearson's map of the space. */
export const RD_PATTERNS: Record<string, [number, number]> = {
  coral: [0.0545, 0.062], spots: [0.035, 0.065], stripes: [0.037, 0.06], maze: [0.029, 0.057],
  worms: [0.078, 0.061], bubbles: [0.039, 0.058], mitosis: [0.0367, 0.0649], waves: [0.014, 0.045],
};
// smoothstep(0, 1, x)
const smooth01 = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
export const STEER_STYLES = new Set<string>(['slime', 'rivals', 'mycelium', 'ants', 'termites']);
// A cheap smooth noise, -1..1.
const wob = (x: number, y: number, t: number) => (Math.sin(x * 0.21 + t * 1.3 + Math.sin(y * 0.13 - t * 0.7) * 2) + Math.sin(y * 0.17 - t * 1.1 + Math.sin(x * 0.09 + t * 0.5) * 2)) * 0.5;
// A colour ramp: stops at even steps along 0..1.
function ramp(stops: number[][], v: number, out: number[]) {
  const f = clamp01(v) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(f));
  const u = f - i;
  const a = stops[i];
  const b = stops[i + 1];
  out[0] = a[0] + (b[0] - a[0]) * u;
  out[1] = a[1] + (b[1] - a[1]) * u;
  out[2] = a[2] + (b[2] - a[2]) * u;
  return out;
}
// Lava's heat: the palette from dark to bright, starting from a near-black
// crust and ending near white hot.
function lavaStops(rgb: Rgb[]): number[][] {
  const lum = (c: Rgb) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const cols = (rgb.length ? [...rgb] : [[215, 60, 8] as Rgb]).sort((a, b) => lum(a) - lum(b));
  const pick = cols.length <= 4 ? cols : [0, 1, 2, 3].map((k) => cols[Math.round((k * (cols.length - 1)) / 3)]);
  const lo = pick[0];
  const hi = pick[pick.length - 1];
  return [[lo[0] * 0.08, lo[1] * 0.08, lo[2] * 0.08], [lo[0] * 0.5, lo[1] * 0.5, lo[2] * 0.5], ...pick.map((c) => [c[0], c[1], c[2]]), [hi[0] + (255 - hi[0]) * 0.75, hi[1] + (255 - hi[1]) * 0.75, hi[2] + (255 - hi[2]) * 0.75]];
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// Box blur, horizontal then vertical, treating outside the grid as empty.
function boxBlur(a: Float32Array, tmp: Float32Array, gw: number, gh: number, r: number) {
  const inv = 1 / (2 * r + 1);
  for (let y = 0; y < gh; y++) {
    const o = y * gw;
    let sum = 0;
    for (let x = 0; x <= r && x < gw; x++) sum += a[o + x];
    for (let x = 0; x < gw; x++) {
      tmp[o + x] = sum * inv;
      const add = x + r + 1;
      const sub = x - r;
      if (add < gw) sum += a[o + add];
      if (sub >= 0) sum -= a[o + sub];
    }
  }
  for (let x = 0; x < gw; x++) {
    let sum = 0;
    for (let y = 0; y <= r && y < gh; y++) sum += tmp[y * gw + x];
    for (let y = 0; y < gh; y++) {
      a[y * gw + x] = sum * inv;
      const add = y + r + 1;
      const sub = y - r;
      if (add < gh) sum += tmp[add * gw + x];
      if (sub >= 0) sum -= tmp[sub * gw + x];
    }
  }
}

// Bilinear sample of a grid (outside reads as empty).
function sample(a: Float32Array, gw: number, gh: number, x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const at = (xx: number, yy: number) => (xx < 0 || yy < 0 || xx >= gw || yy >= gh ? 0 : a[yy * gw + xx]);
  return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
}

const GPU_STYLES = new Set<string>(['liquid', 'lava', 'ferro', 'smoke']);
// The rest the GPU draws from their grids (the CPU still runs how they grow).
const GPU_MORE = new Set<string>(['terrain', 'caustics', 'aurora', 'marbling', 'rain', 'slime', 'wash', 'contours', 'cells', 'stained', 'flames', 'turing', 'lenia', 'rivals', 'mycelium', 'ants']);

export class FieldRender {
  c = 3;
  /** Shades Liquid, Lava, Ferrofluid and Smoke per screen pixel when set. */
  gpu: FieldGL | null = null;
  /** The GPU picture to shade straight onto (gpu shares its context), or null for gpu's own canvas. */
  into: Omit<FieldInto, 'add' | 'alpha'> | null = null;
  // This frame's blend and opacity, for into.
  private intoNow: FieldInto | null = null;
  dpr = 1;
  /** Liquid's caustics, 0..1 (GPU only). */
  causticAmt = 0;
  /** Light & material for the GPU surfaces (see FieldGLParams). */
  look: Pick<FieldGLParams, 'mat' | 'relief' | 'rim' | 'rimC' | 'ao' | 'sky' | 'skyA' | 'skyB'> = { mat: 0, relief: 0.5, rim: 0, rimC: [1, 1, 1], ao: 0, sky: 0, skyA: [0, 0, 0], skyB: [0, 0, 0] };
  private pack = new Float32Array(0);
  // While the GPU draws: the style writes its grid here instead of pixels,
  // and says how to draw it in gx.
  private gp: Float32Array | null = null;
  /** Where a finger (or the mouse) is, CSS px, or null. */
  touch: [number, number] | null = null;
  // Rings spreading from where the finger went: x, y, start (s).
  private rips: number[][] = [];
  private ripBuf = new Float32Array(32);
  private ripT = 0;
  /** The live rings (up to 8) as x, y, age, 0. */
  private ripples(t: number) {
    const tc = this.touch;
    const last = this.rips[this.rips.length - 1];
    if (tc && (!last || Math.hypot(tc[0] - last[0], tc[1] - last[1]) > 28 || t - last[2] > 0.45)) {
      this.rips.push([tc[0], tc[1], t]);
      if (this.rips.length > 8) this.rips.shift();
    }
    // A new clock (a restart) drops the old rings.
    if (t < this.ripT) this.rips.length = 0;
    this.ripT = t;
    this.rips = this.rips.filter((r) => t - r[2] < 2.5);
    const B = this.ripBuf;
    this.rips.forEach((r, i) => {
      B[i * 4] = r[0];
      B[i * 4 + 1] = r[1];
      B[i * 4 + 2] = t - r[2];
    });
    return this.rips.length;
  }
  private gp2 = new Float32Array(0);
  private seedBuf = new Float32Array(0);
  private gx: (FieldGLExtra & { mode: GpuFieldStyle }) | null = null;
  private mid01() {
    const m = this.rgb[(this.rgb.length / 2) | 0] ?? [80, 140, 200];
    return [m[0] / 255, m[1] / 255, m[2] / 255];
  }
  /** Light & material's light (CSS px, and its colour), or null for the usual lamp at the top left. */
  lamp: [number, number, number, number, number] | null = null;
  // This pixel's light and shine directions: lx, ly, lz, hx, hy, hz.
  private L = new Float64Array(6);
  // The usual lamp: top left, a little in front.
  private L0: ArrayLike<number> = (() => {
    const lx = -0.45, ly = -0.6, lz = 0.66;
    const hl = Math.hypot(lx, ly, lz + 1);
    return [lx, ly, lz, lx / hl, ly / hl, (lz + 1) / hl];
  })();
  private lampAt(X: number, Y: number) {
    const L = this.L;
    let lx = -0.45, ly = -0.6, lz = 0.66;
    const lp = this.lamp;
    if (lp) {
      const span = Math.max(this.gw, this.gh) * this.c * 0.45;
      lx = (lp[0] - X) / span;
      ly = (lp[1] - Y) / span;
      lz = 0.7;
      const l = Math.hypot(lx, ly, lz);
      lx /= l; ly /= l; lz /= l;
    }
    let hx = lx, hy = ly, hz = lz + 1;
    const hl = Math.hypot(hx, hy, hz);
    L[0] = lx; L[1] = ly; L[2] = lz; L[3] = hx / hl; L[4] = hy / hl; L[5] = hz / hl;
    return L;
  }
  gw = 0;
  gh = 0;
  private dens = new Float32Array(0);
  private cr = new Float32Array(0);
  private cg = new Float32Array(0);
  private cb = new Float32Array(0);
  private tmp = new Float32Array(0);
  // Smoke keeps its field from frame to frame (density and colour).
  private sm: Float32Array[] = [];
  private smNext: Float32Array[] = [];
  // Cells: the particles that own a cell this frame.
  private sx: number[] = [];
  private sy: number[] = [];
  private sk: number[] = [];
  private stride = 1;
  private maxSeeds = 300;
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private img: ImageData | null = null;
  private w = 0;
  private h = 0;
  private style: FieldStyle = 'liquid';
  private rgb: Rgb[] = [];
  private any = false;
  // Marbling: the particles' motion, splatted like their density.
  private vu = new Float32Array(0);
  private vv = new Float32Array(0);
  private vw = new Float32Array(0);
  // Rain on water: the surface now and a frame ago, and the colour the drops leave.
  private rain: Float32Array[] = [];
  // Reaction-diffusion: the two chemicals (now and next), and whether they're set up.
  private rd: Float32Array[] = [];
  private rdReady = false;
  /** 3D depth: each particle's nearness (0 far, 1 near), how much far ones dim, and fog. */
  pz: Float32Array | null = null;
  /** On a 3D solid: how squarely each particle faces you; edge-on ones count for less. */
  facing: Float32Array | null = null;
  depth = 0;
  fog = 0;
  // The nearest particle in each cell this frame (-1: none), and a spare.
  private zn = new Float32Array(0);
  private zw = new Float32Array(0);
  private dropP = 0;
  private c3 = [0, 0, 0];
  /** Softness, 0..1 (0.5 is the default look). */
  soft = 0.5;
  /** The music's low end, 0..1 (Ferrofluid's spikes rise with it). */
  bass = 0;
  /** Ant trails: where the food is (wells), in CSS px. */
  targets: [number, number][] = [];
  // Per particle: carrying (ants, termites) and a short wait (termites).
  private mem = new Uint8Array(0);
  private grainReady = false;
  // Space colonisation: the tree (node positions, parent, generation), and the attractors this frame.
  private tx = new Float32Array(4000);
  private ty = new Float32Array(4000);
  private tp = new Int32Array(4000);
  private tg = new Uint16Array(4000);
  private tn = 0;
  private tWait = 0;
  private tIdle = 0;
  private tFade = 1;
  // Lenia: the ring-shaped neighbourhood (offsets and weights) for this grid.
  private lk: { o: Int32Array; dx: Int8Array; dy: Int8Array; w: Float32Array } | null = null;
  private lkFor = '';
  private lavaFor: Rgb[] | null = null;
  private lavaRamp: number[][] = [];

  /** Start a frame: size the grid for the screen and clear what was added. */
  begin(style: FieldStyle, w: number, h: number, total: number, rgb: Rgb[]) {
    this.style = style;
    this.rgb = rgb;
    this.w = w;
    this.h = h;
    this.any = false;
    // About 40k cells on a phone, a few more on a big screen.
    // Sharp-edged looks (Liquid, Cells, Contours) get a finer grid; soft ones
    // (Smoke, the wash) don't need it.
    const want = CELLS[style] ?? 40000;
    const fine = want > 40000;
    // Softness: low is a finer grid and less blur, high the other way.
    const sf = this.soft;
    // Down to 0 the soft looks get up to 3× the cells (the already fine ones
    // 1.8×), and the cells can shrink to about
    // a screen pixel, so the soft looks (Flames, Smoke, Aurora…) can go crisp.
    const more = sf < 0.5 ? 1 + (0.5 - sf) * (want > 40000 ? 1.6 : 4) : 1 - (sf - 0.5) * 0.8;
    const cells = (w * h > 600000 ? want * 1.6 : want) * more;
    const c = Math.max((fine ? 1.5 : 2.5) * (sf < 0.5 ? 0.5 + sf : 1), Math.sqrt((w * h) / cells));
    const gw = Math.ceil(w / c) + 1;
    const gh = Math.ceil(h / c) + 1;
    if (gw !== this.gw || gh !== this.gh || Math.abs(c - this.c) > 0.01) {
      this.c = c;
      this.gw = gw;
      this.gh = gh;
      const N = gw * gh;
      this.dens = new Float32Array(N);
      this.cr = new Float32Array(N);
      this.cg = new Float32Array(N);
      this.cb = new Float32Array(N);
      this.tmp = new Float32Array(N);
      this.zn = new Float32Array(N);
      this.zw = new Float32Array(N);
      this.sm = [0, 1, 2, 3].map(() => new Float32Array(N));
      this.smNext = [0, 1, 2, 3].map(() => new Float32Array(N));
      this.vu = new Float32Array(N);
      this.vv = new Float32Array(N);
      this.vw = new Float32Array(N);
      this.rain = [0, 1, 2, 3, 4, 5].map(() => new Float32Array(N));
      this.rd = [0, 1, 2, 3].map(() => new Float32Array(N));
      this.rdReady = false;
      this.grainReady = false;
      this.canvas.width = gw;
      this.canvas.height = gh;
      this.img = this.g.createImageData(gw, gh);
    } else {
      this.dens.fill(0);
      this.cr.fill(0);
      this.cg.fill(0);
      this.cb.fill(0);
      if (style === 'marbling' || style === 'frost') {
        this.vu.fill(0);
        this.vv.fill(0);
        this.vw.fill(0);
      }
    }
    if (this.depth > 0) this.zn.fill(-1);
    this.total = total;
    this.dropP = Math.min(0.5, 0.7 / Math.max(1, total));
    this.sx.length = this.sy.length = this.sk.length = 0;
    this.maxSeeds = FieldRender.maxSeeds(style, w, h);
    this.stride = Math.max(1, Math.ceil(total / this.maxSeeds));
  }
  // A cell about 40 px across on a phone; fewer, bigger cells for a crowd.
  static maxSeeds(style: string, w: number, h: number) {
    return style === 'colonise' ? 500 : Math.round(Math.min(700, Math.max(120, (w * h) / 1500)) * (style === 'stained' ? 0.45 : 1));
  }
  /** Which particles are seeds (every stride-th), for a crowd of total. */
  static seedStride(style: string, w: number, h: number, total: number) {
    return Math.max(1, Math.ceil(total / FieldRender.maxSeeds(style, w, h)));
  }

  /**
   * Take a splat made elsewhere (resident particles, on the GPU): per cell,
   * density and colour × density (colour 0..1), and the nearest depth.
   */
  addGrid(d: Float32Array, z: Float32Array | null, x: Float32Array | null = null) {
    const { dens, cr, cg, cb, zn } = this;
    const N = this.gw * this.gh;
    let any = false;
    const st = this.style;
    if (st === 'rain') {
      // The drops: as many as add() would let fall from the particles in each cell.
      for (let o = 0, q = 0; o < N; o++, q += 4) {
        const v = d[q];
        if (v <= 0) continue;
        any = true;
        if (random() >= v * this.dropP) continue;
        const iv = 255 / v;
        this.drop(o % this.gw, (o / this.gw) | 0, [d[q + 1] * iv, d[q + 2] * iv, d[q + 3] * iv], 1);
      }
      this.any = any;
      return;
    }
    for (let o = 0, q = 0; o < N; o++, q += 4) {
      const v = d[q];
      dens[o] = v;
      cr[o] = d[q + 1] * 255;
      cg[o] = d[q + 2] * 255;
      cb[o] = d[q + 3] * 255;
      if (v > 0) any = true;
    }
    if (z && this.depth > 0) for (let o = 0; o < N; o++) zn[o] = z[o * 4];
    this.any = any;
    if (!x) return;
    if (st === 'marbling' || st === 'frost') {
      const { vu, vv, vw } = this;
      for (let o = 0, q = 0; o < N; o++, q += 4) {
        vu[o] = x[q];
        vv[o] = x[q + 1];
        vw[o] = x[q + 2];
      }
    } else if (st === 'rivals') {
      const [A, B, C] = this.rd;
      if (A) for (let o = 0, q = 0; o < N; o++, q += 4) (A[o] += x[q], B[o] += x[q + 1], C[o] += x[q + 2]);
    } else if (st === 'ants') {
      // Each lays the other scent where it stands (steered on the GPU).
      const [H, F] = this.sm;
      if (H) for (let o = 0, q = 0; o < N; o++, q += 4) (H[o] = Math.min(4, H[o] + x[q]), F[o] = Math.min(4, F[o] + x[q + 1]));
    } else if (st === 'mycelium') {
      // The tips' threads, in each tip's colour (steered on the GPU).
      const [M, R, G, B] = this.sm;
      if (M)
        for (let o = 0, q = 0; o < N; o++, q += 4) {
          const v = x[q];
          if (v < 0.05 || M[o] >= 1.2) continue;
          const col = this.pick(x[q + 1] / v);
          M[o] += 0.6;
          R[o] += col[0] * 0.6;
          G[o] += col[1] * 0.6;
          B[o] += col[2] * 0.6;
        }
    }
  }

  // A drop on the rain's surface at cell (x, y): a dent, and its colour spread round.
  private drop(x: number, y: number, col: ArrayLike<number>, a: number) {
    if (x < 2 || y < 2 || x >= this.gw - 2 || y >= this.gh - 2) return;
    const [h, , R, G, B, W] = this.rain;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const o = (y + dy) * this.gw + x + dx;
        const f = dx || dy ? 0.5 : 1;
        h[o] -= 2.2 * f * a;
      }
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const o = (y + dy) * this.gw + x + dx;
        if (o < 0 || o >= W.length) continue;
        const f = Math.max(0, 1 - Math.hypot(dx, dy) / 4.5);
        R[o] += col[0] * f;
        G[o] += col[1] * f;
        B[o] += col[2] * f;
        W[o] += f;
      }
  }

  /** Add one colour's particles, at strength a (fading ones count less). */
  add(px: Float32Array, py: Float32Array, list: number[], k: number, a: number, vx?: Float32Array, vy?: Float32Array) {
    if (!list.length || a <= 0) return;
    this.any = true;
    const pz = this.depth > 0 ? this.pz : null;
    if (pz) {
      const { c, gw, gh, zn } = this;
      for (const i of list) {
        const x = (px[i] / c) | 0;
        const y = (py[i] / c) | 0;
        if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
        const o = y * gw + x;
        if (pz[i] > zn[o]) zn[o] = pz[i];
      }
    }
    if (this.style === 'rain') {
      // A few particles a frame fall as drops: a dent in the surface, in their colour.
      const col = this.rgb[k] ?? [255, 255, 255];
      for (const i of list) {
        if (random() > this.dropP) continue;
        this.drop(Math.round(px[i] / this.c - 0.5), Math.round(py[i] / this.c - 0.5), col, a);
      }
      return;
    }
    if (this.style === 'cells' || this.style === 'stained' || this.style === 'colonise') {
      for (const i of list) {
        if (i % this.stride || this.sx.length >= this.maxSeeds) continue;
        this.sx.push(px[i]);
        this.sy.push(py[i]);
        this.sk.push(k);
      }
      return;
    }
    const { c, gw, gh, dens, cr, cg, cb } = this;
    const col = this.rgb[k] ?? [255, 255, 255];
    const [r, g, b] = col;
    const fc = this.facing;
    for (const i of list) {
      const x = px[i] / c - 0.5;
      const y = py[i] / c - 0.5;
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      if (ix < 0 || iy < 0 || ix >= gw - 1 || iy >= gh - 1) continue;
      const fx = x - ix;
      const fy = y - iy;
      const o = iy * gw + ix;
      // Seen edge-on, a surface packs its points tight: thin them back out.
      const ai = fc ? a * Math.max(0.12, fc[i]) : a;
      const w00 = (1 - fx) * (1 - fy) * ai;
      const w10 = fx * (1 - fy) * ai;
      const w01 = (1 - fx) * fy * ai;
      const w11 = fx * fy * ai;
      dens[o] += w00;
      dens[o + 1] += w10;
      dens[o + gw] += w01;
      dens[o + gw + 1] += w11;
      cr[o] += w00 * r; cr[o + 1] += w10 * r; cr[o + gw] += w01 * r; cr[o + gw + 1] += w11 * r;
      cg[o] += w00 * g; cg[o + 1] += w10 * g; cg[o + gw] += w01 * g; cg[o + gw + 1] += w11 * g;
      cb[o] += w00 * b; cb[o + 1] += w10 * b; cb[o + gw] += w01 * b; cb[o + gw + 1] += w11 * b;
      if (this.style === 'rivals') {
        // Each of three species lays its own trail.
        const T = this.rd[i % 3];
        T[o] += w00 * 0.35; T[o + 1] += w10 * 0.35; T[o + gw] += w01 * 0.35; T[o + gw + 1] += w11 * 0.35;
      }
      if (vx && vy && (this.style === 'marbling' || this.style === 'frost')) {
        const { vu, vv, vw } = this;
        const u = vx[i];
        const v = vy[i];
        vu[o] += w00 * u; vu[o + 1] += w10 * u; vu[o + gw] += w01 * u; vu[o + gw + 1] += w11 * u;
        vv[o] += w00 * v; vv[o + 1] += w10 * v; vv[o + gw] += w01 * v; vv[o + gw + 1] += w11 * v;
        vw[o] += w00; vw[o + 1] += w10; vw[o + gw] += w01; vw[o + gw + 1] += w11;
      }
    }
  }

  /**
   * Slime mould: each particle smells the trail just ahead, a little left and
   * right, and turns toward the strongest, so they gather into veins. Keeps
   * them moving, too (a mould never stops).
   */
  /** Slime mould and rival slimes: how far to each side they smell (rad), how far ahead (px), how hard they turn. */
  slimeLook = { sa: 0.6, sd: 11, turn: 0.35 };
  /** Reaction-diffusion: feed and kill (RD_PATTERNS), and how many steps a frame against the usual. */
  rdLook = { f: 0.0545, k: 0.062, speed: 1, renew: 0, at: 0 };

  steer(px: Float32Array, py: Float32Array, vx: Float32Array, vy: Float32Array, n: number, dt: number) {
    if (this.mem.length < n) {
      const m = new Uint8Array(n + 256);
      m.set(this.mem);
      this.mem = m;
    }
    const st = this.style;
    if (st === 'rivals') return this.steerRivals(px, py, vx, vy, n, dt);
    if (st === 'mycelium') return this.steerMycelium(px, py, vx, vy, n, dt);
    if (st === 'ants') return this.steerAnts(px, py, vx, vy, n, dt);
    if (st === 'termites') return this.steerTermites(px, py, vx, vy, n);
    const T = this.sm[0];
    if (!T || !T.length) return;
    const { c, gw, gh } = this;
    const at = (x: number, y: number) => sample(T, gw, gh, x / c - 0.5, y / c - 0.5);
    const { sa: SA, sd: SD } = this.slimeLook;
    const turn = Math.min(1, dt * 60) * this.slimeLook.turn;
    for (let i = 0; i < n; i++) {
      let u = vx[i];
      let v = vy[i];
      let sp = Math.hypot(u, v);
      let a = sp > 1e-4 ? Math.atan2(v, u) : random() * Math.PI * 2;
      const x = px[i];
      const y = py[i];
      const f = at(x + Math.cos(a) * SD, y + Math.sin(a) * SD);
      const l = at(x + Math.cos(a - SA) * SD, y + Math.sin(a - SA) * SD);
      const r = at(x + Math.cos(a + SA) * SD, y + Math.sin(a + SA) * SD);
      if (f >= l && f >= r) a += (random() - 0.5) * 0.1;
      else if (l > r) a -= turn;
      else if (r > l) a += turn;
      else a += (random() - 0.5) * turn * 2;
      sp = Math.max(sp, 0.9);
      vx[i] = Math.cos(a) * sp;
      vy[i] = Math.sin(a) * sp;
    }
  }

  // A heading and speed from a velocity (a random heading when still).
  private static head(u: number, v: number) {
    const sp = Math.hypot(u, v);
    return [sp > 1e-4 ? Math.atan2(v, u) : random() * Math.PI * 2, sp];
  }

  /** Rival slimes: like the mould, but each species follows its own trail and shies from the others'. */
  private steerRivals(px: Float32Array, py: Float32Array, vx: Float32Array, vy: Float32Array, n: number, dt: number) {
    const [A, B, C] = this.rd;
    if (!A || !A.length) return;
    const { c, gw, gh } = this;
    const { sa: SA, sd: SD } = this.slimeLook;
    const turn = Math.min(1, dt * 60) * this.slimeLook.turn;
    const L = [A, B, C];
    for (let i = 0; i < n; i++) {
      const own = L[i % 3];
      const o1 = L[(i + 1) % 3];
      const o2 = L[(i + 2) % 3];
      const smell = (x: number, y: number) => {
        const gx = x / c - 0.5;
        const gy = y / c - 0.5;
        return sample(own, gw, gh, gx, gy) - 0.9 * (sample(o1, gw, gh, gx, gy) + sample(o2, gw, gh, gx, gy));
      };
      let [a, sp] = FieldRender.head(vx[i], vy[i]);
      const x = px[i];
      const y = py[i];
      const f = smell(x + Math.cos(a) * SD, y + Math.sin(a) * SD);
      const l = smell(x + Math.cos(a - SA) * SD, y + Math.sin(a - SA) * SD);
      const r = smell(x + Math.cos(a + SA) * SD, y + Math.sin(a + SA) * SD);
      if (f >= l && f >= r) a += (random() - 0.5) * 0.1;
      else if (l > r) a -= turn;
      else if (r > l) a += turn;
      else a += (random() - 0.5) * turn * 2;
      sp = Math.max(sp, 0.9);
      vx[i] = Math.cos(a) * sp;
      vy[i] = Math.sin(a) * sp;
    }
  }

  /** Mycelium: growing tips wander, leave a lasting thread, and branch off another tip when they run into a vein. */
  private steerMycelium(px: Float32Array, py: Float32Array, vx: Float32Array, vy: Float32Array, n: number, dt: number) {
    const M = this.sm[0];
    if (!M || !M.length || n < 2) return;
    const { c, gw, gh } = this;
    const at = (x: number, y: number) => sample(M, gw, gh, x / c - 0.5, y / c - 0.5);
    const SD = Math.max(6, c * 2.2);
    const turn = Math.min(1, dt * 60) * 0.18;
    // A few hundred growing tips; the rest of the crowd moves as the scene says.
    const every = Math.max(1, Math.round(n / 140));
    const [, R, G, B] = this.sm;
    for (let i = 0; i < n; i += every) {
      let [a, sp] = FieldRender.head(vx[i], vy[i]);
      const x = px[i];
      const y = py[i];
      const f = at(x + Math.cos(a) * SD, y + Math.sin(a) * SD);
      if (f > 0.4 && random() < 0.5) {
        // Ran into a vein: this tip stops, and grows on as a branch of another tip.
        const j = ((random() * (n / every)) | 0) * every;
        px[i] = px[j];
        py[i] = py[j];
        a = Math.atan2(vy[j], vx[j]) + (random() < 0.5 ? -1 : 1) * (0.5 + random() * 0.5);
      } else if (random() < 0.004) {
        // Now and then a tip forks: another tip jumps here and grows off at an angle.
        const j = ((random() * (n / every)) | 0) * every;
        if (j !== i) {
          px[j] = x;
          py[j] = y;
          const b = a + (random() < 0.5 ? -1 : 1) * (0.6 + random() * 0.4);
          const sj = Math.max(0.8, Math.hypot(vx[j], vy[j]));
          vx[j] = Math.cos(b) * sj;
          vy[j] = Math.sin(b) * sj;
        }
      } else {
        // Wander, and lean away from the denser side, so the threads spread out.
        const l = at(x + Math.cos(a - 0.7) * SD, y + Math.sin(a - 0.7) * SD);
        const r = at(x + Math.cos(a + 0.7) * SD, y + Math.sin(a + 0.7) * SD);
        a += (random() - 0.5) * 0.12 + (l > r ? turn : r > l ? -turn : 0);
      }
      // The thread: a line of cells along this step, in this tip's colour.
      const col = this.pick(((i / every) % 7) / 6);
      const steps = Math.max(1, Math.ceil(sp / c));
      for (let k = 0; k < steps; k++) {
        const ix = ((px[i] + (vx[i] * k) / steps) / c) | 0;
        const iy = ((py[i] + (vy[i] * k) / steps) / c) | 0;
        if (ix < 0 || iy < 0 || ix >= gw || iy >= gh) continue;
        const o = iy * gw + ix;
        if (M[o] < 1.2) {
          M[o] += 0.6;
          R[o] += col[0] * 0.6;
          G[o] += col[1] * 0.6;
          B[o] += col[2] * 0.6;
        }
      }
      sp = Math.min(2.2, Math.max(sp, 0.8));
      vx[i] = Math.cos(a) * sp;
      vy[i] = Math.sin(a) * sp;
    }
  }

  /**
   * For steering on the GPU (gpusim.ts ResSteer): the trail each look smells,
   * packed four to a cell, and its mode there. Null until the look has a grid.
   */
  private trailBuf = new Float32Array(0);
  steerTrail() {
    const st = this.style;
    const mode = st === 'slime' ? 1 : st === 'rivals' ? 2 : st === 'mycelium' ? 3 : st === 'ants' ? 4 : st === 'termites' ? 5 : 0;
    if (!mode) return null;
    const N = this.gw * this.gh;
    const spots = { food: this.antSpots().flat(), nest: [this.w / 2, this.h / 2] as [number, number], reach: Math.max(18, Math.min(this.w, this.h) * 0.04) };
    // Grown on the GPU: smelt straight from there.
    if (this.simTrail) return { mode, trail: null, tex: this.simTrail, gw: this.gw, gh: this.gh, c: this.c, ...spots };
    const L = mode === 2 ? this.rd : this.sm;
    if (!L[0] || L[0].length < N || (mode === 5 && !this.grainReady)) return null;
    if (this.trailBuf.length < N * 4) this.trailBuf = new Float32Array(N * 4);
    const T = this.trailBuf;
    const a = L[0];
    const b = mode === 2 || mode === 4 ? L[1] : null;
    const c = mode === 2 ? L[2] : null;
    for (let o = 0, q = 0; o < N; o++, q += 4) {
      T[q] = a[o];
      T[q + 1] = b ? b[o] : 0;
      T[q + 2] = c ? c[o] : 0;
    }
    return { mode, trail: T, tex: null, gw: this.gw, gh: this.gh, c: this.c, ...spots };
  }
  /** A termite on the GPU picked a grain up (act 1) or dropped one (2 + q: the q-th cell round) at cell o. */
  private carried = 0;
  termite(act: number, o: number) {
    const G = this.sm[0];
    if (!G || !this.grainReady || o < 0 || o >= G.length) return;
    this.termDirty = true;
    if (act === 1) {
      if (G[o] > 0.5) (G[o] = 0, this.carried++);
      return;
    }
    const q = act - 2;
    const o2 = o + [0, 1, 1, 1, 0, -1, -1, -1][q] * this.gw + [1, 1, 0, -1, -1, -1, 0, 1][q];
    // Only as many grains go down as were picked up (two may take the same one).
    if (this.carried > 0 && o2 >= 0 && o2 < G.length && G[o2] < 0.5) (G[o2] = 1, this.carried--);
  }

  // Ant trails: the food (wells, or three spots) and the nest (the middle).
  private antSpots(): [number, number][] {
    const { w, h } = this;
    return this.targets.length ? this.targets : [[w * 0.18, h * 0.25], [w * 0.82, h * 0.3], [w * 0.5, h * 0.85]];
  }

  /** Ant trails: searchers follow the food scent and lay a home scent; carriers do the opposite. */
  private steerAnts(px: Float32Array, py: Float32Array, vx: Float32Array, vy: Float32Array, n: number, dt: number) {
    const [H, F] = this.sm;
    if (!H || !H.length) return;
    const { c, gw, gh, mem, w, h } = this;
    const food = this.antSpots();
    const nx = w / 2;
    const ny = h / 2;
    const SA = 0.55;
    const SD = 14;
    const turn = Math.min(1, dt * 60) * 0.3;
    const R = Math.max(18, Math.min(w, h) * 0.04);
    for (let i = 0; i < n; i++) {
      let [a, sp] = FieldRender.head(vx[i], vy[i]);
      const x = px[i];
      const y = py[i];
      const carry = mem[i] & 1;
      const T = carry ? H : F;
      const at = (xx: number, yy: number) => sample(T, gw, gh, xx / c - 0.5, yy / c - 0.5);
      const f = at(x + Math.cos(a) * SD, y + Math.sin(a) * SD);
      const l = at(x + Math.cos(a - SA) * SD, y + Math.sin(a - SA) * SD);
      const r = at(x + Math.cos(a + SA) * SD, y + Math.sin(a + SA) * SD);
      if (f >= l && f >= r && f > 0.02) a += (random() - 0.5) * 0.12;
      else if (l > r + 0.01) a -= turn;
      else if (r > l + 0.01) a += turn;
      else a += (random() - 0.5) * 0.5;
      // A faint sense of direction toward the goal, so the first trails form.
      let gx = nx;
      let gy = ny;
      if (!carry) {
        let best = Infinity;
        for (const [fx, fy] of food) {
          const d = Math.hypot(fx - x, fy - y);
          if (d < best) {
            best = d;
            gx = fx;
            gy = fy;
          }
        }
      }
      const want = Math.atan2(gy - y, gx - x);
      a += Math.sin(want - a) * 0.03;
      if (Math.hypot(gx - x, gy - y) < R) {
        mem[i] = carry ? 0 : 1;
        a += Math.PI;
      }
      // Lay the other scent where it stands.
      const ix = (x / c) | 0;
      const iy = (y / c) | 0;
      if (ix >= 0 && iy >= 0 && ix < gw && iy < gh) {
        const L = carry ? F : H;
        const o = iy * gw + ix;
        L[o] = Math.min(4, L[o] + (carry ? 0.6 : 0.35));
      }
      sp = Math.min(3, Math.max(sp, 1.1));
      vx[i] = Math.cos(a) * sp;
      vy[i] = Math.sin(a) * sp;
    }
  }

  /** Termites: wander; pick up a grain where there is one, drop it next to another. */
  private steerTermites(px: Float32Array, py: Float32Array, vx: Float32Array, vy: Float32Array, n: number) {
    const G = this.sm[0];
    if (!G || !G.length || !this.grainReady) return;
    const { c, gw, gh, mem } = this;
    for (let i = 0; i < n; i++) {
      let [a, sp] = FieldRender.head(vx[i], vy[i]);
      a += (random() - 0.5) * 0.9;
      const ix = (px[i] / c) | 0;
      const iy = (py[i] / c) | 0;
      let m = mem[i];
      const carry = m & 1;
      let wait = m >> 1;
      if (wait > 0) wait--;
      else if (ix > 0 && iy > 0 && ix < gw - 1 && iy < gh - 1) {
        const o = iy * gw + ix;
        if (!carry && G[o] > 0.5) {
          G[o] = 0;
          m = 1;
          wait = 12;
        } else if (carry && G[o] > 0.5) {
          // Drop it in an empty spot beside this grain.
          const k0 = (random() * 8) | 0;
          for (let k = 0; k < 8; k++) {
            const q = (k0 + k) % 8;
            const dx = [1, 1, 0, -1, -1, -1, 0, 1][q];
            const dy = [0, 1, 1, 1, 0, -1, -1, -1][q];
            const o2 = o + dy * gw + dx;
            if (G[o2] < 0.5) {
              G[o2] = 1;
              m = 0;
              wait = 12;
              a += Math.PI;
              break;
            }
          }
        }
      }
      mem[i] = ((m & 1) | (Math.min(127, wait) << 1)) & 255;
      sp = Math.min(2.5, Math.max(sp, 1));
      vx[i] = Math.cos(a) * sp;
      vy[i] = Math.sin(a) * sp;
    }
  }

  /**
   * Space colonisation (how leaves grow veins and trees grow branches): the
   * particles are the light the tree reaches for. Each one pulls on the
   * nearest twig within reach; every pulled twig grows a step toward the
   * average pull. When it stops growing, the tree fades and a new one starts.
   */
  private colonise(pen: FieldPen, s: number, dt: number, light: boolean, alpha: number) {
    const { w, h, sx, sy } = this;
    const m = Math.min(w, h);
    const D = Math.max(36, m * 0.11);
    const kill = Math.max(6, m * 0.014);
    const step = Math.max(3, m * 0.009);
    const MAX = this.tx.length;
    if (this.tn === 0) {
      // Let the crowd settle into its shape first (a word flies in), then root.
      if (sx.length < 8 || ++this.tWait < 100) return;
      this.tWait = 0;
      // Seedlings at the foot of the crowd: the lowest particle in each wide
      // column, so a word or a shape grows from its own base, letter by letter,
      // and a full screen of particles from the bottom edge.
      const cw = D * 1.6;
      const nc = Math.max(1, Math.ceil(w / cw));
      const low = new Int32Array(nc).fill(-1);
      for (let a = 0; a < sx.length; a++) {
        const c = Math.min(nc - 1, (sx[a] / cw) | 0);
        if (c < 0) continue;
        if (low[c] < 0 || sy[a] > sy[low[c]]) low[c] = a;
      }
      let k = 0;
      for (let c = 0; c < nc && k < 12; c++) {
        const a = low[c];
        if (a < 0) continue;
        // A crowd reaching the bottom edge roots on the edge itself.
        this.tx[k] = sx[a];
        this.ty[k] = sy[a] > h - D ? h - 2 : sy[a];
        this.tp[k] = -1;
        this.tg[k] = 0;
        k++;
      }
      if (!k) return;
      this.tn = k;
      this.tIdle = 0;
      this.tFade = 1;
    }
    const { tx, ty, tp, tg } = this;
    const n0 = this.tn;
    // Twigs in a grid, so each particle finds its nearest quickly.
    const cols = Math.ceil(w / D) + 1;
    const rows = Math.ceil(h / D) + 1;
    const head = new Int32Array(cols * rows).fill(-1);
    const next = new Int32Array(n0);
    for (let j = 0; j < n0; j++) {
      const k = Math.min(rows - 1, Math.max(0, (ty[j] / D) | 0)) * cols + Math.min(cols - 1, Math.max(0, (tx[j] / D) | 0));
      next[j] = head[k];
      head[k] = j;
    }
    const gx = new Float32Array(n0);
    const gy = new Float32Array(n0);
    const gc = new Uint16Array(n0);
    let lost = -1; // a particle no twig can reach yet
    for (let a = 0; a < sx.length; a++) {
      const x = sx[a];
      const y = sy[a];
      const cx = (x / D) | 0;
      const cy = (y / D) | 0;
      let best = -1;
      let bd = D * D;
      for (let oy = -1; oy <= 1; oy++)
        for (let ox = -1; ox <= 1; ox++) {
          const X = cx + ox;
          const Y = cy + oy;
          if (X < 0 || Y < 0 || X >= cols || Y >= rows) continue;
          for (let j = head[Y * cols + X]; j >= 0; j = next[j]) {
            const d2 = (tx[j] - x) ** 2 + (ty[j] - y) ** 2;
            if (d2 < bd) {
              bd = d2;
              best = j;
            }
          }
        }
      if (best < 0 && (lost < 0 || random() < 0.02)) lost = a;
      if (best < 0 || bd < kill * kill) continue;
      const d = Math.sqrt(bd);
      gx[best] += (x - tx[best]) / d;
      gy[best] += (y - ty[best]) / d;
      gc[best]++;
    }
    // Grow: each pulled twig a step toward its pull (a few dozen a frame).
    let grew = 0;
    const budget = Math.max(8, Math.round(40 * Math.min(3, dt * 60)));
    if (this.tFade >= 1)
      for (let j = 0; j < n0 && grew < budget && this.tn < MAX; j++) {
        if (!gc[j]) continue;
        const L = Math.hypot(gx[j], gy[j]);
        if (L < 0.2) continue;
        const k = this.tn++;
        tx[k] = tx[j] + (gx[j] / L) * step + (random() - 0.5) * step * 0.2;
        ty[k] = ty[j] + (gy[j] / L) * step + (random() - 0.5) * step * 0.2;
        tp[k] = j;
        tg[k] = Math.min(65535, tg[j] + 1);
        grew++;
      }
    // Stuck, but part of the crowd is out of reach (a second line of text,
    // an island): a new seedling sprouts there.
    if (!grew && lost >= 0 && this.tFade >= 1 && this.tIdle > 15 && this.tn < MAX) {
      const k = this.tn++;
      tx[k] = sx[lost];
      ty[k] = sy[lost];
      tp[k] = -1;
      tg[k] = 0;
      grew = 1;
    }
    this.tIdle = grew ? 0 : this.tIdle + 1;
    // Done (full, or nothing left to reach for a while): fade out, then start over.
    if (this.tFade < 1 || this.tn >= MAX || this.tIdle > 90) {
      this.tFade -= Math.min(0.1, dt * 0.5);
      if (this.tFade <= 0) {
        this.tn = 0;
        return;
      }
    }
    // Draw: older twigs thicker, colour along the palette by how far out they are.
    let maxG = 1;
    for (let j = 0; j < this.tn; j++) if (tg[j] > maxG) maxG = tg[j];
    const base = Math.max(0.8, s * 0.22);
    pen.lineCap = 'round';
    const CB = 6;
    const WB = 3;
    for (let cbk = 0; cbk < CB; cbk++)
      for (let wb = 0; wb < WB; wb++) {
        let any = false;
        for (let j = 0; j < this.tn; j++) {
          const p = tp[j];
          if (p < 0) continue;
          const f = tg[j] / maxG;
          if (Math.min(CB - 1, (f * CB) | 0) !== cbk) continue;
          const age = 1 - j / this.tn;
          if (Math.min(WB - 1, (age * age * WB) | 0) !== wb) continue;
          if (!any) {
            const col = this.pick(f);
            pen.strokeStyle = light ? `rgb(${(col[0] * 0.6) | 0} ${(col[1] * 0.6) | 0} ${(col[2] * 0.6) | 0})` : `rgb(${col[0] | 0} ${col[1] | 0} ${col[2] | 0})`;
            pen.lineWidth = base * (1 + wb * 1.6);
            pen.globalAlpha = alpha * this.tFade;
            pen.beginPath();
            any = true;
          }
          pen.moveTo(tx[p], ty[p]);
          pen.lineTo(tx[j], ty[j]);
        }
        if (any) pen.stroke();
      }
    pen.globalAlpha = alpha;
  }

  /**
   * Lenia: a smooth "game of life". Each spot looks at a ring around it; a
   * ring that's just full enough makes it grow, too empty or too full makes
   * it fade. Blobs form that move, wobble and split. The particles feed it.
   */
  private lenia(dt: number, light: boolean) {
    const { gw, gh, dens } = this;
    const N = gw * gh;
    const [A, U] = this.rd;
    const R = 7;
    const key = `${gw}x${gh}`;
    if (!this.lk || this.lkFor !== key) {
      const o: number[] = [];
      const dx: number[] = [];
      const dy: number[] = [];
      const wt: number[] = [];
      for (let y = -R; y <= R; y++)
        for (let x = -R; x <= R; x++) {
          const r = Math.hypot(x, y) / R;
          if (r <= 0 || r >= 1) continue;
          const k = Math.exp(4 - 1 / (r * (1 - r)));
          if (k < 1e-3) continue;
          o.push(y * gw + x);
          dx.push(x);
          dy.push(y);
          wt.push(k);
        }
      const sum = wt.reduce((a, b) => a + b, 0);
      this.lk = { o: Int32Array.from(o), dx: Int8Array.from(dx), dy: Int8Array.from(dy), w: Float32Array.from(wt.map((v) => v / sum)) };
      this.lkFor = key;
      this.rdReady = false;
    }
    if (!this.rdReady) {
      A.fill(0);
      this.rdReady = true;
    }
    // The crowd is the habitat: life grows only where the particles are
    // (blurred), and fades away where they've left.
    const Hb = this.rd[2];
    Hb.set(dens);
    boxBlur(Hb, this.tmp, gw, gh, 3);
    boxBlur(Hb, this.tmp, gw, gh, 3);
    let hmax = 0;
    for (let i = 0; i < N; i++) if (Hb[i] > hmax) hmax = Hb[i];
    const hk = hmax > 0 ? 4 / hmax : 0;
    for (let i = 0; i < N; i++) Hb[i] = Math.min(1, Hb[i] * hk);
    // When there's little life left, drop a fresh random patch where the
    // crowd is densest.
    let mass = 0;
    for (let i = 0; i < N; i++) mass += A[i];
    if (mass < N * 0.03 && random() < 0.1) {
      let best = (random() * N) | 0;
      for (let k = 0; k < 60; k++) {
        const j = (random() * N) | 0;
        if (Hb[j] > Hb[best]) best = j;
      }
      const cx = best % gw;
      const cy = (best / gw) | 0;
      for (let y = -R * 2; y <= R * 2; y++)
        for (let x = -R * 2; x <= R * 2; x++) {
          const X = cx + x;
          const Y = cy + y;
          if (X < 0 || Y < 0 || X >= gw || Y >= gh) continue;
          A[Y * gw + X] = random();
        }
    }
    const { o, dx, dy, w } = this.lk;
    const K = o.length;
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        let u = 0;
        if (x >= R && y >= R && x < gw - R && y < gh - R) for (let k = 0; k < K; k++) u += A[i + o[k]] * w[k];
        else
          for (let k = 0; k < K; k++) {
            const X = x + dx[k];
            const Y = y + dy[k];
            if (X >= 0 && Y >= 0 && X < gw && Y < gh) u += A[Y * gw + X] * w[k];
          }
        U[i] = u;
      }
    const T = 0.1 * Math.min(2, dt * 60);
    for (let i = 0; i < N; i++) {
      const g = U[i] - 0.15;
      const hb = Hb[i];
      const v = A[i] + T * ((2 * Math.exp(-(g * g) / (2 * 0.03 * 0.03)) - 1) * hb - (1 - hb));
      A[i] = v < 0 ? 0 : v > 1 ? 1 : v;
    }
    if (this.gp) {
      const P = this.gp;
      for (let i = 0; i < N; i++) P[i * 4] = A[i];
      return this.dye(2, 4, light ? 230 / 255 : 1, 0.03, 0.03);
    }
    const d = this.img!.data;
    for (let i = 0; i < N; i++) {
      const o4 = i * 4;
      const v = A[i];
      if (v < 0.03) {
        d[o4 + 3] = 0;
        continue;
      }
      const col = this.pick(v);
      d[o4] = col[0];
      d[o4 + 1] = col[1];
      d[o4 + 2] = col[2];
      d[o4 + 3] = clamp01((v - 0.03) * 4) * (light ? 230 : 255);
    }
  }

  // A palette colour by position along it (0 the first, 1 the last).
  private pick(f: number): Rgb {
    const r = this.rgb;
    return r[Math.round(clamp01(f) * (r.length - 1))] ?? [255, 255, 255];
  }

  private rivals(dt: number, light: boolean) {
    const { gw, gh } = this;
    const N = gw * gh;
    const keep = Math.pow(0.92, Math.min(3, dt * 60));
    const [A, B, C] = this.rd;
    for (const T of [A, B, C]) {
      for (let i = 0; i < N; i++) T[i] *= keep;
      boxBlur(T, this.tmp, gw, gh, 1);
    }
    const ca = this.pick(0.1);
    const cb2 = this.pick(0.55);
    const cc = this.pick(1);
    if (this.gp) {
      const P = this.gp;
      for (let i = 0, o = 0; i < N; i++, o += 4) {
        const a = A[i], b = B[i], e = C[i];
        const m = Math.max(a, b, e);
        P[o] = m;
        if (m < 0.003) {
          P[o + 1] = P[o + 2] = P[o + 3] = 0;
          continue;
        }
        const wa = (a / m) ** 4, wb = (b / m) ** 4, we = (e / m) ** 4;
        const q = m / ((wa + wb + we) * 255);
        P[o + 1] = (ca[0] * wa + cb2[0] * wb + cc[0] * we) * q;
        P[o + 2] = (ca[1] * wa + cb2[1] * wb + cc[1] * we) * q;
        P[o + 3] = (ca[2] * wa + cb2[2] * wb + cc[2] * we) * q;
      }
      return this.dye(0, 1.4, light ? 230 / 255 : 1, 0, 0.003, 0.6, 0.5);
    }
    const d = this.img!.data;
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      const a = A[i];
      const b = B[i];
      const e = C[i];
      const m = Math.max(a, b, e);
      if (m < 0.003) {
        d[o + 3] = 0;
        continue;
      }
      // The strongest species wins the colour; borders blend a little.
      const wa = (a / m) ** 4;
      const wb = (b / m) ** 4;
      const we = (e / m) ** 4;
      const ws = wa + wb + we;
      const hot = clamp01((m - 0.6) * 0.5);
      for (let k = 0; k < 3; k++) {
        const v = (ca[k] * wa + cb2[k] * wb + cc[k] * we) / ws;
        d[o + k] = v + (255 - v) * hot;
      }
      d[o + 3] = (1 - Math.exp(-m * 1.4)) * (light ? 230 : 255);
    }
  }

  private mycelium(dt: number, light: boolean) {
    const { gw, gh } = this;
    const [M, R, G, B] = this.sm;
    const N = gw * gh;
    // Threads last: they dim over several seconds while new ones grow.
    const keep = Math.pow(0.997, Math.min(3, dt * 60));
    for (let i = 0; i < N; i++) {
      M[i] *= keep;
      R[i] *= keep;
      G[i] *= keep;
      B[i] *= keep;
    }
    if (this.gp) {
      const P = this.gp;
      for (let i = 0, o = 0; i < N; i++, o += 4) {
        P[o] = M[i];
        P[o + 1] = R[i] / 255;
        P[o + 2] = G[i] / 255;
        P[o + 3] = B[i] / 255;
      }
      return this.dye(0, 2.2, light ? 230 / 255 : 1, 0, 0.01, 1.2, 0.4);
    }
    const d = this.img!.data;
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      const v = M[i];
      if (v < 0.01) {
        d[o + 3] = 0;
        continue;
      }
      const inv = 1 / v;
      const hot = clamp01((v - 1.2) * 0.4);
      d[o] = Math.min(255, R[i] * inv + (255 - R[i] * inv) * hot);
      d[o + 1] = Math.min(255, G[i] * inv + (255 - G[i] * inv) * hot);
      d[o + 2] = Math.min(255, B[i] * inv + (255 - B[i] * inv) * hot);
      d[o + 3] = (1 - Math.exp(-v * 2.2)) * (light ? 230 : 255);
    }
  }

  private antTrails(dt: number, light: boolean) {
    const { gw, gh, c } = this;
    const [H, F] = this.sm;
    const N = gw * gh;
    const keep = Math.pow(0.985, Math.min(3, dt * 60));
    for (let i = 0; i < N; i++) {
      H[i] *= keep;
      F[i] *= keep;
    }
    // The food and the nest smell of themselves.
    const spot = (T: Float32Array, x: number, y: number, v: number) => {
      const r = Math.max(2, Math.round(Math.min(this.w, this.h) * 0.03 / c));
      const cx = (x / c) | 0;
      const cy = (y / c) | 0;
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const X = cx + dx;
          const Y = cy + dy;
          if (X < 0 || Y < 0 || X >= gw || Y >= gh || dx * dx + dy * dy > r * r) continue;
          T[Y * gw + X] = Math.max(T[Y * gw + X], v);
        }
    };
    for (const [x, y] of this.antSpots()) spot(F, x, y, 3);
    spot(H, this.w / 2, this.h / 2, 3);
    boxBlur(H, this.tmp, gw, gh, 1);
    boxBlur(F, this.tmp, gw, gh, 1);
    const ch = this.pick(0.15);
    const cf = this.pick(0.95);
    if (this.gp) {
      const P = this.gp;
      for (let i = 0, o = 0; i < N; i++, o += 4) {
        const hv = H[i] * 0.15, fv = F[i], m = hv + fv;
        P[o] = m;
        if (m < 0.01) {
          P[o + 1] = P[o + 2] = P[o + 3] = 0;
          continue;
        }
        const hot = clamp01((fv - 1.5) * 0.4);
        for (let k = 0; k < 3; k++) {
          const v = (ch[k] * hv + cf[k] * fv) / m;
          P[o + 1 + k] = ((v + (255 - v) * hot) / 255) * m;
        }
      }
      return this.dye(0, 1.3, light ? 230 / 255 : 1, 0, 0.01);
    }
    const d = this.img!.data;
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      const hv = H[i] * 0.15;
      const fv = F[i];
      const m = hv + fv;
      if (m < 0.01) {
        d[o + 3] = 0;
        continue;
      }
      const hot = clamp01((fv - 1.5) * 0.4);
      for (let k = 0; k < 3; k++) {
        const v = (ch[k] * hv + cf[k] * fv) / m;
        d[o + k] = v + (255 - v) * hot;
      }
      d[o + 3] = (1 - Math.exp(-m * 1.3)) * (light ? 230 : 255);
    }
  }

  // Scatter the grains once.
  private grainInit() {
    const G = this.sm[0];
    const N = this.gw * this.gh;
    // Several grains for every termite, so most lie about rather than being carried.
    const fill = Math.min(0.35, Math.max(0.08, (3 * this.total) / N));
    for (let i = 0; i < N; i++) G[i] = random() < fill ? 1 : 0;
    this.grainReady = true;
    this.carried = 0;
    this.termDirty = true;
  }
  private termites() {
    const { gw, gh } = this;
    const [G, S] = this.sm;
    const N = gw * gh;
    if (!this.grainReady) this.grainInit();
    // Mounds: how crowded each grain's neighbourhood is picks its colour.
    S.set(G);
    boxBlur(S, this.tmp, gw, gh, 2);
    const d = this.img!.data;
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      if (G[i] < 0.5) {
        d[o + 3] = 0;
        continue;
      }
      const col = this.pick(clamp01((S[i] - 0.08) * 2));
      d[o] = col[0];
      d[o + 1] = col[1];
      d[o + 2] = col[2];
      d[o + 3] = 255;
    }
  }

  // 3D depth and fog, as the particle styles have them: each spot dims by how
  // far back the nearest particle around it is (spots with none stay as they are).
  private depthDim(s: number): Float32Array | null {
    const { gw, gh, zn, zw, tmp } = this;
    const N = gw * gh;
    if (tmp.length !== N) return null;
    // The nearest particle within reach (a max filter, across then down)…
    // (as far as the crowd's spacing, so a sparse near side still covers the far one)…
    const r = Math.max(1, Math.round(Math.max(10, s * 5, 1.7 * Math.sqrt((this.w * this.h) / Math.max(1, this.total))) / this.c));
    for (let y = 0; y < gh; y++)
      for (let x = 0; x < gw; x++) {
        let m = -1;
        for (let q = Math.max(0, x - r), e = Math.min(gw - 1, x + r); q <= e; q++) m = Math.max(m, zn[y * gw + q]);
        tmp[y * gw + x] = m;
      }
    const k = this.zsum(N);
    const dp = this.depth;
    const fog = this.fog;
    for (let x = 0; x < gw; x++)
      for (let y = 0; y < gh; y++) {
        let m = -1;
        for (let q = Math.max(0, y - r), e = Math.min(gh - 1, y + r); q <= e; q++) m = Math.max(m, tmp[q * gw + x]);
        // …sets how much this spot dims, as a particle that far back would.
        let f = 1;
        if (m >= 0) {
          f = dp <= 1 ? 1 + (0.3 + m * 0.7 - 1) * dp : Math.pow(0.3 + m * 0.7, dp);
          if (fog > 0) {
            const g = clamp01((1 - m - 0.2) / 0.55);
            f *= 1 - fog * 0.95 * g * g * (3 - 2 * g);
          }
        }
        k[y * gw + x] = f;
      }
    // Smoothed, so the dimming has no seams.
    boxBlur(k, zw, gw, gh, Math.max(1, r >> 1));
    return k;
  }
  private depthFade(s: number) {
    const k = this.depthDim(s);
    if (!k) return;
    const d = this.img!.data;
    for (let i = 0, N = this.gw * this.gh; i < N; i++) if (k[i] < 0.999) d[i * 4 + 3] *= k[i];
  }
  private zbuf = new Float32Array(0);
  private total = 1;
  private zsum(N: number) {
    if (this.zbuf.length !== N) this.zbuf = new Float32Array(N);
    return this.zbuf;
  }

  /** Smoke left over from earlier frames still drifts after the particles go. */
  forget() {
    this.simTrail = null;
    this.sim?.reset();
    for (const a of this.sm) a.fill(0);
    for (const a of this.rain) a.fill(0);
    this.rdReady = false;
    this.frosts.length = 0;
    for (const a of this.rd) a.fill(0);
    this.grainReady = false;
    this.mem.fill(0);
    this.tn = 0;
    this.tFade = 1;
  }

  /**
   * Draw the frame onto ctx (in CSS pixels). s: the particle size; t: seconds;
   * dt: this frame's seconds; light: a light background.
   */
  draw(ctx: CanvasRenderingContext2D, s: number, t: number, dt: number, light: boolean, alpha = 1, pen: FieldPen = ctx) {
    const st = this.style;
    // The grid looks run on the GPU from the splat there, and shade straight onto the picture.
    if (this.simOk(st)) {
      this.intoNow = { ...this.into!, add: ADDS.has(st) && !light, alpha };
      if (st === 'frost') return this.frost(pen, s, t, dt, light, alpha);
      const out = this.simFrame(st, s, t, dt, light);
      if (out === 'none' || out === true) return;
    } else this.simTrail = null;
    // The GPU shades the surface at full resolution (3D depth's per-cell dimming goes along as a second grid).
    if (this.gpu && !this.gpu.failed && (GPU_STYLES.has(st) || GPU_MORE.has(st))) {
      this.intoNow = this.into ? { ...this.into, add: ADDS.has(st) && !light, alpha } : null;
      const out = GPU_STYLES.has(st) ? this.gpuFrame(st as GpuFieldStyle, s, t, dt, light) : this.gpuMore(st, s, t, dt, light);
      if (out === 'none' || out === true) return;
      if (out) {
        ctx.save();
        ctx.globalCompositeOperation = ADDS.has(st) && !light ? 'lighter' : 'source-over';
        ctx.globalAlpha = alpha;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(out, 0, 0, this.w, this.h);
        ctx.restore();
        return;
      }
    }
    if (st === 'contours') {
      if (!this.any) return;
      this.contours(s, light);
    } else if (st === 'cells' || st === 'stained') {
      if (!this.sx.length) return;
      this.cells(s, light, st === 'stained', t);
    } else if (st === 'turing') this.turing(s, dt, light);
    else if (st === 'ferro') {
      if (!this.any) return;
      this.ferro(s, t, light);
    } else if (st === 'frost') return this.frost(pen, s, t, dt, light, alpha);
    else if (st === 'colonise') return this.colonise(pen, s, dt, light, alpha);
    else if (st === 'lenia') this.lenia(dt, light);
    else if (st === 'flames') this.flames(s, t, dt);
    else if (st === 'smoke') this.smoke(s, t, dt, light);
    else if (st === 'lava') {
      if (!this.any) return;
      this.lava(s, t);
    } else if (st === 'terrain') this.terrain(s, t);
    else if (st === 'caustics') this.caustics(s, t);
    else if (st === 'aurora') this.aurora(s, t, dt, light);
    else if (st === 'marbling') this.marbling(s, dt);
    else if (st === 'rain') this.rainSurface(t, dt, light);
    else if (st === 'slime') this.slime(dt, light);
    else if (st === 'rivals') this.rivals(dt, light);
    else if (st === 'mycelium') this.mycelium(dt, light);
    else if (st === 'ants') this.antTrails(dt, light);
    else if (st === 'termites') this.termites();
    else if (st === 'wash') {
      if (!this.any) return;
      this.wash(s);
    } else {
      if (!this.any) return;
      this.liquid(s, light);
    }
    if (this.depth > 0 && this.pz) this.depthFade(s);
    this.g.putImageData(this.img!, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = ADDS.has(st) && !light ? 'lighter' : 'source-over';
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.canvas, 0, 0, this.gw, this.gh, 0, 0, this.gw * this.c, this.gh * this.c);
    ctx.restore();
  }

  // Blur the splatted field into blobs about rad CSS px across. Returns the
  // scale that puts a lone particle's peak near 1.
  private blur(rad: number, colour: boolean, passes = 2) {
    const r = Math.max(1, Math.round((rad * (0.6 + 0.8 * this.soft)) / this.c));
    for (let p = 0; p < passes; p++) {
      boxBlur(this.dens, this.tmp, this.gw, this.gh, r);
      if (colour) {
        boxBlur(this.cr, this.tmp, this.gw, this.gh, r);
        boxBlur(this.cg, this.tmp, this.gw, this.gh, r);
        boxBlur(this.cb, this.tmp, this.gw, this.gh, r);
      }
    }
    const m = 2 * r + 1;
    return passes === 1 ? m * m : m * m * 0.75;
  }

  /** The grid looks' own GPU (FieldSim, sharing gpu's context), and this frame's splat there: set both and the grids never come to the CPU. */
  sim: FieldSim | null = null;
  simIn: { D: WebGLTexture; Z: WebGLTexture | null; X: WebGLTexture | null } | null = null;
  private simGen = -1;
  private simReady = new Set<string>();
  // The trail the steering looks smell, on the GPU (a frame old by the time they read it).
  private simTrail: WebGLTexture | null = null;
  private termDirty = true;
  // CPU blur's radius in cells and the scale for a lone particle's peak (see blur()).
  private blurR(rad: number) {
    return Math.max(1, Math.round((rad * (0.6 + 0.8 * this.soft)) / this.c));
  }
  private blurNorm(r: number, passes: number) {
    const m = 2 * r + 1;
    return passes === 1 ? m * m : m * m * 0.75;
  }
  /** Can this look run on the GPU from the splat as it is there? */
  simOk(st: string) {
    return !!(this.sim && !this.sim.failed && this.simIn && this.gpu && !this.gpu.failed && this.into && st !== 'colonise');
  }
  // Every grid look on the GPU: the same steps as the CPU methods below, as
  // passes over textures, ending in FieldGL's pack (and second grid).
  private simFrame(st: FieldStyle, s: number, t: number, dt: number, light: boolean): true | null | 'none' {
    const S = this.sim!, In = this.simIn!;
    const { gw, gh, c } = this;
    if (!S.size(gw, gh)) return null;
    if (S.gen !== this.simGen) {
      this.simGen = S.gen;
      this.simReady.clear();
      this.termDirty = true;
    }
    const once = (k: string) => (this.simReady.has(k) ? false : (this.simReady.add(k), true));
    const saved = S.save();
    let back = false;
    const restore = () => {
      if (!back) (back = true), saved();
    };
    const f = Math.min(3, dt * 60);
    const D = In.D;
    let pack: WebGLTexture | null = null;
    let gTex: WebGLTexture | null = null;
    let mode: GpuFieldStyle = 'dye';
    this.gx = null;
    this.simTrail = null;
    const blurred = (rad: number, passes: number, name = '_blur') => {
      const r = this.blurR(rad);
      return { t: S.blur(D, name, r, passes).t, n: this.blurNorm(r, passes) };
    };
    const asIs = (src: WebGLTexture) => S.pack(src, [1, 1 / 255, 1 / 255, 1 / 255]).t;
    const heatRamp = () => {
      if (this.lavaFor !== this.rgb) {
        this.lavaFor = this.rgb;
        this.lavaRamp = lavaStops(this.rgb);
      }
      const stops = this.lavaRamp;
      this.gpu!.setRamp(stops, (v) => ramp(stops, v, [0, 0, 0]));
    };
    let ripOn = false;
    try {
      if (st === 'liquid' || st === 'lava' || st === 'ferro' || st === 'caustics' || st === 'terrain' || st === 'wash') {
        const b = st === 'liquid' ? blurred(s * 3.2, 2) : st === 'lava' ? blurred(s * 5, 2) : st === 'ferro' ? blurred(Math.max(7, s * 5), 2) : st === 'caustics' ? blurred(Math.max(8, s * 6), 2) : st === 'terrain' ? blurred(Math.max(10, s * 7), 3) : blurred(Math.max(11, s * 7), 3);
        const colour = st !== 'lava' && st !== 'terrain';
        pack = S.pack(b.t, [b.n, colour ? b.n : 0, colour ? b.n : 0, colour ? b.n : 0]).t;
        mode = st === 'wash' ? 'dye' : st;
        if (st === 'lava') heatRamp();
        if (st === 'wash') this.dye(0, 0.3, 85 / 255, 0, 0.01, 0, 0, 0, 0.8);
        ripOn = st === 'liquid' || st === 'caustics';
      } else if (st === 'smoke') {
        const b = blurred(s * 3, 1);
        const tc = this.touch;
        const Rr = Math.max(36, s * 12);
        S.advect('smS', 'smS2', b.t, null, { f: { uT: t, uF: f, uRise: (22 * dt) / c, uKeep: Math.pow(0.972, f), uAdd: 0.07 * f, uNorm: b.n, uC: c, uTouch: tc ? [Math.round(tc[0] / c), Math.round(tc[1] / c), Rr / c] : [0, 0, 0] }, i: { uMode: 0 } });
        // It spreads a little as it goes.
        S.blur(S.tex('smS').t, 'smS', 1, 1);
        pack = asIs(S.tex('smS').t);
        mode = 'smoke';
      } else if (st === 'flames') {
        const b = blurred(Math.max(3, s * 2), 1);
        S.advect('flS', 'flS2', b.t, null, { f: { uT: t, uF: f, uRise: (95 * dt) / c, uNorm: b.n }, i: { uMode: 2 } });
        pack = S.pack(S.tex('flS').t, [1, 0, 0, 0]).t;
        heatRamp();
        this.dye(1, 0.9, 1, 0, 0.01);
      } else if (st === 'aurora') {
        const b = blurred(Math.max(3, s * 2.5), 1);
        const hang = Math.exp(-c / 70);
        S.aurora('auS', 'auS2', b.t, { f: { uHang: hang, uKeep: Math.pow(0.86, f), uNorm: b.n }, i: { uReach: Math.min(gh, Math.ceil(Math.log(1e-3) / Math.log(hang))) } });
        pack = asIs(S.tex('auS').t);
        this.dye(8, 2.2, (light ? 200 : 235) / 255, 0, 0.004, 0, 0, 0, 1.1);
      } else if (st === 'marbling') {
        const b = blurred(Math.max(2, s * 1.5), 1);
        const V = In.X ? S.blur(In.X, '_vel', Math.max(1, Math.round(Math.max(6, s * 5) / c)), 1).t : null;
        S.advect('maS', 'maS2', b.t, V, { f: { uF: f, uKeep: Math.pow(0.9985, f), uAdd: 0.05 * f, uNorm: b.n, uC: c }, i: { uMode: V ? 1 : 0 } });
        pack = asIs(S.tex('maS').t);
        this.dye(0, 1.6, 1);
      } else if (st === 'rain') {
        S.rainDrops(D, this.dropP, random() * 1000);
        const steps = dt > 0.024 ? 2 : 1;
        for (let k = 0; k < steps; k++) S.rainWave();
        gTex = S.rainFade(Math.pow(0.985, f)).t;
        pack = S.pack(S.tex('rainH').t, [1, 0, 0, 0]).t;
        mode = 'rain';
      } else if (st === 'slime' || st === 'rivals' || st === 'mycelium' || st === 'ants') {
        const mode0 = st === 'slime' ? 1 : st === 'rivals' ? 2 : st === 'mycelium' ? 3 : 4;
        const keep = Math.pow(st === 'slime' ? 0.93 : st === 'rivals' ? 0.92 : st === 'mycelium' ? 0.997 : 0.985, f);
        const pal = this.palBuf();
        let spots: Float32Array | null = null;
        let nSpots = 0;
        if (st === 'ants') {
          const r = Math.max(2, Math.round((Math.min(this.w, this.h) * 0.03) / c));
          const at: [number, number][] = [[this.w / 2, this.h / 2] as [number, number], ...this.antSpots()].slice(0, 9);
          spots = new Float32Array(36);
          at.forEach(([x, y], k) => spots!.set([(x / c) | 0, (y / c) | 0, r, 0], k * 4));
          nSpots = at.length;
        }
        S.trail('trS', 'trS2', D, In.X ?? D, mode0, keep, pal, Math.min(64, this.rgb.length), spots, nSpots);
        if (st !== 'mycelium') S.blur(S.tex('trS').t, 'trS', 1, 1);
        const T = S.tex('trS').t;
        this.simTrail = T;
        const P = (f: number) => this.pick(f) as number[];
        if (st === 'slime') (pack = asIs(T)), this.dye(0, 1.4, light ? 230 / 255 : 1, 0, 0.003, 0.6, 0.5);
        else if (st === 'mycelium') (pack = asIs(T)), this.dye(0, 2.2, light ? 230 / 255 : 1, 0, 0.01, 1.2, 0.4);
        else if (st === 'rivals') (pack = S.trailPack(T, 2, pal, 1, P(0.1), P(0.55), P(1)).t), this.dye(0, 1.4, light ? 230 / 255 : 1, 0, 0.003, 0.6, 0.5);
        else (pack = S.trailPack(T, 4, pal, 1, P(0.15), P(0.95), [0, 0, 0]).t), this.dye(0, 1.3, light ? 230 / 255 : 1, 0, 0.01);
      } else if (st === 'termites') {
        // The grains are moved by events (termite()), so they come up when they change.
        const G = this.sm[0];
        if (!this.grainReady || !G) this.grainInit();
        if (this.termDirty || once('teG')) {
          const N = gw * gh;
          if (this.gp2.length < N * 4) this.gp2 = new Float32Array(N * 4);
          const Q = this.gp2;
          for (let i = 0, o = 0; i < N; i++, o += 4) Q[o] = Q[o + 1] = this.sm[0][i];
          S.put('teG', Q);
          this.termDirty = false;
        }
        const B = S.blur(S.tex('teG').t, '_teB', 2, 1);
        const M = S.tex('_teM');
        S.mix(S.tex('teG').t, [1, 0, 0, 0], B.t, [0, 1, 0, 0], [0, 0, 0, 0], M);
        this.simTrail = S.tex('teG').t;
        pack = S.trailPack(M.t, 5, this.palBuf(), Math.min(64, this.rgb.length), [0, 0, 0], [0, 0, 0], [0, 0, 0]).t;
        // A lone grain peaks under half once FieldGL smooths it: a low threshold keeps it a whole cell.
        this.dye(0, 3, 1, 0.08, 0.05);
      } else if (st === 'turing') {
        if (once('tu')) S.fill('tuRD', [1, 0, 0, 0]);
        const b = blurred(Math.max(4, s * 3), 1);
        S.turing(b.t, { f: { uKeep: Math.pow(0.992, f), uNorm: b.n, uF: f, uSeed: random() * 1000 } }, Math.max(1, Math.round(6 * Math.min(1.5, f) * this.rdLook.speed)), [this.rdLook.f, this.rdLook.k], [this.rdLook.renew, this.rdLook.at]);
        pack = S.turingPack(this.mid01()).t;
        this.dye(4, 7, 1, 0.12, 0.05, 0, 0, light ? 0.75 : 0.65);
      } else if (st === 'lenia') {
        const Hb = S.blur(D, '_leHb', 3, 2);
        const hmax = S.reduce(Hb.t, 0, 0, 'leMax');
        const mass = S.reduce(S.tex('leA').t, 0, 1, 'leMass');
        S.lenia(Hb.t, hmax, mass, random() * 1000, 0.1 * Math.min(2, dt * 60));
        pack = S.pack(S.tex('leA').t, [1, 0, 0, 0]).t;
        this.dye(2, 4, light ? 230 / 255 : 1, 0.03, 0.03);
      } else if (st === 'contours') {
        const r = this.blurR(Math.max(8, s * 6));
        const b = S.blur(D, '_blur', r, 2);
        pack = S.contours(b.t, this.blurNorm(r, 2), once('ct')).t;
        mode = 'contours';
        this.gx = { mode, k: [1, 0, 0, 0] };
      } else if (st === 'cells' || st === 'stained') {
        if (!this.sx.length) return 'none';
        const { seeds, ns, B } = this.seedsKept();
        pack = S.seeds(S.seedTex(seeds, ns), ns, c).t;
        mode = 'cells';
        this.gx = { mode, fl: st === 'stained' ? 1 : 0, k: [B, 0, 0, 0], seeds, nSeed: ns };
      } else return null;
      if (!this.gx) this.gx = { mode };
      // 3D depth's dimming, made from the nearest depths there too.
      let dimTex: WebGLTexture | null = null;
      if (this.depth > 0 && In.Z) {
        const r = Math.max(1, Math.round(Math.max(10, s * 5, 1.7 * Math.sqrt((this.w * this.h) / Math.max(1, this.total))) / c));
        dimTex = S.dim(In.Z, r, this.depth, this.fog).t;
      }
      restore();
      const x = this.gx as FieldGLExtra & { mode: GpuFieldStyle };
      const nRip = ripOn ? this.ripples(t) : 0;
      const isMore = x.mode !== 'liquid' && x.mode !== 'lava' && x.mode !== 'ferro' && x.mode !== 'smoke';
      const out = this.gpu!.draw(x.mode, pack!, gw, gh, c, this.w, this.h, this.dpr, { dimTex, t, s, light, soft: this.soft, bass: this.bass, caustics: isMore ? 0 : this.causticAmt, lamp: this.lamp, ...this.look, ...(isMore ? { mat: 0, pal: this.rgb, mid: this.mid01() } : {}), rip: this.ripBuf, nRip, ...x, gTex }, this.intoNow);
      return out === true ? true : null;
    } finally {
      restore();
    }
  }
  private palF = new Float32Array(64 * 3);
  private palFor: Rgb[] | null = null;
  // The palette (0..255) as up to 64 colours for the passes.
  private palBuf() {
    if (this.palFor !== this.rgb) {
      this.palFor = this.rgb;
      this.palF.fill(0);
      this.rgb.slice(0, 64).forEach((q, k) => this.palF.set([q[0], q[1], q[2]], k * 3));
    }
    return this.palF;
  }
  // Cells: the seeds as x, y, colour, and 1 for the ones that own a cell
  // (of two almost on top of each other only one does, so no sliver of a
  // cell is all wall), and the bucket size.
  private seedsKept() {
    const { sx, sy, sk } = this;
    const ns = sx.length;
    const B = Math.max(8, Math.sqrt((this.w * this.h) / ns));
    const bw = Math.ceil(this.w / B) + 1;
    const bh = Math.ceil(this.h / B) + 1;
    const head = new Int32Array(bw * bh).fill(-1);
    const next = new Int32Array(ns);
    const near = (B * 0.4) ** 2;
    if (this.seedBuf.length < ns * 4) this.seedBuf = new Float32Array(Math.max(ns, 64) * 8);
    const out = this.seedBuf;
    for (let j = 0; j < ns; j++) {
      const bx = Math.min(bw - 1, Math.max(0, Math.floor(sx[j] / B)));
      const by = Math.min(bh - 1, Math.max(0, Math.floor(sy[j] / B)));
      let clash = false;
      for (let yy = Math.max(0, by - 1); yy <= Math.min(bh - 1, by + 1) && !clash; yy++)
        for (let xx = Math.max(0, bx - 1); xx <= Math.min(bw - 1, bx + 1) && !clash; xx++)
          for (let q = head[yy * bw + xx]; q >= 0; q = next[q])
            if ((sx[q] - sx[j]) ** 2 + (sy[q] - sy[j]) ** 2 < near) {
              clash = true;
              break;
            }
      out[j * 4] = sx[j];
      out[j * 4 + 1] = sy[j];
      out[j * 4 + 2] = sk[j];
      out[j * 4 + 3] = clash ? 0 : 1;
      if (clash) continue;
      next[j] = head[by * bw + bx];
      head[by * bw + bx] = j;
    }
    return { seeds: out, ns, B };
  }

  // The GPU path: build the field as usual, pack it (level, colour × level)
  // and let the GPU shade it. 'none' when there's nothing to draw.
  private gpuMore(st: FieldStyle, s: number, t: number, dt: number, light: boolean): HTMLCanvasElement | true | null | 'none' {
    const N = this.gw * this.gh;
    if (this.pack.length < N * 4) this.pack = new Float32Array(N * 4);
    this.gp = this.pack;
    this.gx = null;
    try {
      if (st === 'contours') this.any && this.contours(s, light);
      else if (st === 'cells' || st === 'stained') this.sx.length && this.cells(s, light, st === 'stained', t);
      else if (st === 'turing') this.turing(s, dt, light);
      else if (st === 'lenia') this.lenia(dt, light);
      else if (st === 'flames') this.flames(s, t, dt);
      else if (st === 'terrain') this.terrain(s, t);
      else if (st === 'caustics') this.caustics(s, t);
      else if (st === 'aurora') this.aurora(s, t, dt, light);
      else if (st === 'marbling') this.marbling(s, dt);
      else if (st === 'rain') this.rainSurface(t, dt, light);
      else if (st === 'slime') this.slime(dt, light);
      else if (st === 'rivals') this.rivals(dt, light);
      else if (st === 'mycelium') this.mycelium(dt, light);
      else if (st === 'ants') this.antTrails(dt, light);
      else if (st === 'wash') this.any && this.wash(s);
    } finally {
      this.gp = null;
    }
    const x = this.gx as (FieldGLExtra & { mode: GpuFieldStyle }) | null;
    if (!x) return 'none';
    const dim = this.depth > 0 && this.pz ? this.depthDim(s) : null;
    const nRip = st === 'caustics' ? this.ripples(t) : 0;
    return this.gpu!.draw(x.mode, this.pack, this.gw, this.gh, this.c, this.w, this.h, this.dpr, { dim, t, s, light, soft: this.soft, bass: this.bass, caustics: 0, lamp: this.lamp, ...this.look, mat: 0, pal: this.rgb, mid: this.mid01(), rip: this.ripBuf, nRip, ...x }, this.intoNow);
  }
  /** A Dye look: alpha 1 − e^(−k·v) (or, with th, (v − th)·k), up to amax; whiter past hot0 by hotK. */
  private dye(fl: number, k: number, amax: number, th = 0, min = 0.003, hot0 = 0, hotK = 0, base = 0, mul = 0) {
    this.gx = { mode: 'dye', fl, k: [k, amax, th, min], k2: [hot0, hotK, base, mul] };
  }

  private gpuFrame(st: GpuFieldStyle, s: number, t: number, dt: number, light: boolean): HTMLCanvasElement | true | null | 'none' {
    const { gw, gh } = this;
    const N = gw * gh;
    if (this.pack.length < N * 4) this.pack = new Float32Array(N * 4);
    const P = this.pack;
    if (st === 'smoke') {
      this.smoke(s, t, dt, light, false);
      const [S, R, G, B] = this.sm;
      for (let i = 0, o = 0; i < N; i++, o += 4) {
        P[o] = S[i];
        P[o + 1] = R[i] / 255;
        P[o + 2] = G[i] / 255;
        P[o + 3] = B[i] / 255;
      }
    } else {
      if (!this.any) return 'none';
      const colour = st !== 'lava';
      const norm = st === 'liquid' ? this.blur(s * 3.2, true) : st === 'lava' ? this.blur(s * 5, false) : this.blur(Math.max(7, s * 5), true);
      const { dens, cr, cg, cb } = this;
      const k = norm / 255;
      for (let i = 0, o = 0; i < N; i++, o += 4) {
        P[o] = dens[i] * norm;
        P[o + 1] = colour ? cr[i] * k : 0;
        P[o + 2] = colour ? cg[i] * k : 0;
        P[o + 3] = colour ? cb[i] * k : 0;
      }
      if (st === 'lava') {
        if (this.lavaFor !== this.rgb) {
          this.lavaFor = this.rgb;
          this.lavaRamp = lavaStops(this.rgb);
        }
        const stops = this.lavaRamp;
        this.gpu!.setRamp(stops, (v) => ramp(stops, v, [0, 0, 0]));
      }
    }
    const dim = this.depth > 0 && this.pz ? this.depthDim(s) : null;
    const nRip = st === 'liquid' ? this.ripples(t) : 0;
    return this.gpu!.draw(st, P, gw, gh, this.c, this.w, this.h, this.dpr, { dim, rip: this.ripBuf, nRip, t, s, light, soft: this.soft, bass: this.bass, caustics: this.causticAmt, lamp: this.lamp, ...this.look }, this.intoNow);
  }

  // Liquid: where the field passes a level it's a surface, lit from the top
  // left with a soft shine, so neighbours melt together like mercury.
  private liquid(s: number, light: boolean) {
    const norm = this.blur(s * 3.2, true);
    const { gw, gh, dens, cr, cg, cb } = this;
    const d = this.img!.data;
    const th = 0.5;
    const cap = 1.6;
    // Lit from the top left, a little in front (or from Light & material's
    // light, in its colour); the shine halfway to the eye.
    const lp = this.lamp;
    const tr = lp ? lp[2] : 1, tg = lp ? lp[3] : 1, tb = lp ? lp[4] : 1;
    const H = (i: number) => Math.min(cap, dens[i] * norm);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const o = i * 4;
        const D = dens[i] * norm;
        if (D < th * 0.5 || x === 0 || y === 0 || x === gw - 1 || y === gh - 1) {
          d[o + 3] = 0;
          continue;
        }
        const gx = (H(i + 1) - H(i - 1)) * 0.5;
        const gy = (H(i + gw) - H(i - gw)) * 0.5;
        const gm = Math.hypot(gx, gy);
        const a = clamp01((D - th) / Math.max(gm, 0.04) + 0.5);
        if (a <= 0) {
          d[o + 3] = 0;
          continue;
        }
        // Surface normal: steep at the rim, flat on top.
        let nx = -gx * 3.2, ny = -gy * 3.2, nz = 1;
        const nl = Math.hypot(nx, ny, nz);
        nx /= nl; ny /= nl; nz /= nl;
        const Lv = lp ? this.lampAt(x * this.c, y * this.c) : this.L0;
        const lx = Lv[0], ly = Lv[1], lz = Lv[2], hx = Lv[3], hy = Lv[4], hz = Lv[5];
        const diff = (lp ? 0.22 : 0.42) + (lp ? 0.95 : 0.68) * Math.max(0, nx * lx + ny * ly + nz * lz);
        const sp = Math.max(0, nx * hx + ny * hy + nz * hz);
        const spec = sp ** 40 * (light ? 0.6 : 0.95);
        const inv = 1 / Math.max(1e-6, dens[i]);
        d[o] = Math.min(255, (cr[i] * inv * diff + 255 * spec) * tr);
        d[o + 1] = Math.min(255, (cg[i] * inv * diff + 255 * spec) * tg);
        d[o + 2] = Math.min(255, (cb[i] * inv * diff + 255 * spec) * tb);
        d[o + 3] = a * 255;
      }
    }
  }

  // Lava: the crowd glows by how hot it is, from a dark crust at the edge
  // through red and orange to white where it's packed, and it seethes.
  private lava(s: number, t: number) {
    const norm = this.blur(s * 5, false);
    const { gw, gh, dens } = this;
    const d = this.img!.data;
    const th = 0.3;
    const out = this.c3;
    if (this.lavaFor !== this.rgb) {
      this.lavaFor = this.rgb;
      this.lavaRamp = lavaStops(this.rgb);
    }
    const stops = this.lavaRamp;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const o = i * 4;
        const D = dens[i] * norm;
        if (D < th * 0.5 || x === 0 || y === 0 || x === gw - 1 || y === gh - 1) {
          d[o + 3] = 0;
          continue;
        }
        const gx = (dens[i + 1] - dens[i - 1]) * 0.5 * norm;
        const gy = (dens[i + gw] - dens[i - gw]) * 0.5 * norm;
        const a = clamp01((D - th) / Math.max(Math.hypot(gx, gy), 0.04) + 0.5);
        if (a <= 0) {
          d[o + 3] = 0;
          continue;
        }
        // A dark crust on top, cracked, with the heat showing through the
        // cracks and round the hot edges of each flow.
        const inner = 1 - Math.exp(-(D - th) * 0.8);
        const cr1 = 1 - Math.abs(wob(x * 0.9, y * 0.9, t * 0.25));
        const cr2 = 1 - Math.abs(wob(y * 1.7 + 40, x * 1.7, t * 0.3));
        const crack = Math.max(cr1 ** 14, cr2 ** 18 * 0.8);
        const edge = Math.exp(-Math.max(0, D - th) * 2.5);
        let heat = 0.08 + 0.1 * inner;
        heat = Math.max(heat, crack * (0.55 + 0.45 * inner), edge * 0.72);
        ramp(stops, heat, out);
        const lp = this.lamp;
        if (lp) {
          // Light & material: the cooled crust is a rock surface, so it takes
          // the light (a dull sheen) where the glow doesn't drown it.
          let nx = -gx * 2.5, ny = -gy * 2.5, nz = 1;
          const nl = Math.hypot(nx, ny, nz);
          nx /= nl; ny /= nl; nz /= nl;
          const Lv = this.lampAt(x * this.c, y * this.c);
          const lx = Lv[0], ly = Lv[1], lz = Lv[2], hx = Lv[3], hy = Lv[4], hz = Lv[5];
          const cool = 1 - clamp01(heat * 1.6);
          const lit = (Math.max(0, nx * lx + ny * ly + nz * lz) * 40 + Math.max(0, nx * hx + ny * hy + nz * hz) ** 24 * 150) * cool;
          out[0] = Math.min(255, out[0] + lit * lp[2]);
          out[1] = Math.min(255, out[1] + lit * lp[3]);
          out[2] = Math.min(255, out[2] + lit * lp[4]);
        }
        d[o] = out[0];
        d[o + 1] = out[1];
        d[o + 2] = out[2];
        d[o + 3] = a * 255;
      }
    }
  }

  // Terrain: the crowd is high ground. Sea where it's empty, then beach,
  // grass, forest, rock and snow, lit from the top left with a line every 10 m.
  private terrain(s: number, t: number) {
    const norm = this.any ? this.blur(Math.max(10, s * 7), false, 3) : 0;
    const { gw, gh, dens } = this;
    const d = this.img!.data;
    const H = (i: number) => 1 - Math.exp(-dens[i] * norm * 0.55);
    if (this.gp) {
      const P = this.gp;
      for (let i = 0, N = gw * gh; i < N; i++) P[i * 4] = dens[i] * norm;
      this.gx = { mode: 'terrain' };
      return;
    }
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const o = i * 4;
        const h = H(i);
        let r: number, g: number, b: number;
        if (h < 0.08) {
          // Sea: deeper further out, with a slow shimmer.
          const k = h / 0.08;
          const sh = 0.04 * wob(x * 0.5, y * 0.5, t * 0.8);
          r = 18 + 30 * k;
          g = 40 + 60 * k + 20 * sh;
          b = 80 + 70 * k + 30 * sh;
        } else {
          const gx = x > 0 && x < gw - 1 ? (H(i + 1) - H(i - 1)) * 0.5 : 0;
          const gy = y > 0 && y < gh - 1 ? (H(i + gw) - H(i - gw)) * 0.5 : 0;
          let nx = -gx * 14, ny = -gy * 14, nz = 1;
          const nl = Math.hypot(nx, ny, nz);
          nx /= nl; ny /= nl; nz /= nl;
          const shade = clamp01(0.45 + 0.75 * (nx * -0.5 + ny * -0.6 + nz * 0.62));
          const C = h < 0.12 ? [214, 200, 150] : h < 0.32 ? [88, 150, 70] : h < 0.52 ? [44, 104, 52] : h < 0.72 ? [128, 112, 96] : [240, 242, 248];
          // A thin contour line every tenth of the height.
          const f = h * 10;
          const gm = Math.max(1e-4, Math.hypot(gx, gy) * 10);
          const line = clamp01(1 - Math.abs(f - Math.round(f)) / gm + 0.3) * 0.25;
          const k = shade * (1 - line);
          r = C[0] * k;
          g = C[1] * k;
          b = C[2] * k;
        }
        d[o] = r;
        d[o + 1] = g;
        d[o + 2] = b;
        d[o + 3] = 255;
      }
    }
  }

  // Caustics: light on the floor of a pool. A net of bright lines that wavers
  // on its own and tightens and brightens where the particles crowd.
  private caustics(s: number, t: number) {
    const norm = this.any ? this.blur(Math.max(8, s * 6), true) : 0;
    const { gw, gh, dens, cr, cg, cb, c } = this;
    const d = this.img!.data;
    // The water's own colour: the palette's middle, dark.
    const mid = this.rgb[(this.rgb.length / 2) | 0] ?? [80, 140, 200];
    const k = 3 / c;
    if (this.gp) {
      const P = this.gp, q = norm / 255;
      for (let i = 0, o = 0, N = gw * gh; i < N; i++, o += 4) {
        P[o] = dens[i] * norm;
        P[o + 1] = cr[i] * q;
        P[o + 2] = cg[i] * q;
        P[o + 3] = cb[i] * q;
      }
      this.gx = { mode: 'caustics' };
      return;
    }
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const o = i * 4;
        const D = dens[i] * norm;
        const pres = 1 - Math.exp(-D * 1.2);
        const X = x / k;
        const Y = y / k;
        const ph = pres * 2.4 + 1.1 * Math.sin(X * 0.11 + t * 0.9 + Math.cos(Y * 0.07 - t * 0.4)) + 1.1 * Math.cos(Y * 0.1 - t * 0.7 + Math.sin(X * 0.05 + t * 0.3));
        const l1 = (1 - Math.abs(Math.sin(ph * 2.2))) ** 9;
        const l2 = (1 - Math.abs(Math.sin(ph * 3.1 + 1.7 + t * 0.2))) ** 9;
        const bright = Math.min(1.4, (l1 + l2 * 0.7) * (0.45 + 0.9 * pres));
        const inv = D > 0.01 ? 1 / dens[i] : 0;
        const lr = inv ? cr[i] * inv : mid[0];
        const lg = inv ? cg[i] * inv : mid[1];
        const lb = inv ? cb[i] * inv : mid[2];
        // Base: deep water; lines: the local colour turned to light.
        d[o] = Math.min(255, mid[0] * 0.16 + lr * 0.12 * pres + (lr * 0.5 + 128) * bright);
        d[o + 1] = Math.min(255, mid[1] * 0.16 + lg * 0.12 * pres + (lg * 0.5 + 128) * bright);
        d[o + 2] = Math.min(255, mid[2] * 0.16 + lb * 0.12 * pres + (lb * 0.5 + 128) * bright);
        d[o + 3] = 255;
      }
    }
  }

  // Aurora: glowing curtains that hang down from the particles, swaying,
  // streaked with fine rays, and slow to fade.
  private aurora(s: number, t: number, dt: number, light: boolean) {
    const { gw, gh, c } = this;
    const norm = this.any ? this.blur(Math.max(3, s * 2.5), true, 1) : 0;
    const [S, R, G, B] = this.sm;
    const { dens, cr, cg, cb } = this;
    const f = Math.min(3, dt * 60);
    const keep = Math.pow(0.86, f);
    const hang = Math.exp(-c / 70);
    for (let x = 0; x < gw; x++) {
      let a = 0, r = 0, g = 0, b = 0;
      for (let y = 0; y < gh; y++) {
        const i = y * gw + x;
        const fresh = dens[i] * norm;
        a = a * hang + fresh * 0.25;
        r = r * hang + cr[i] * norm * 0.25;
        g = g * hang + cg[i] * norm * 0.25;
        b = b * hang + cb[i] * norm * 0.25;
        S[i] = S[i] * keep + a * (1 - keep);
        R[i] = R[i] * keep + r * (1 - keep);
        G[i] = G[i] * keep + g * (1 - keep);
        B[i] = B[i] * keep + b * (1 - keep);
      }
    }
    if (this.gp) {
      const P = this.gp;
      for (let i = 0, o = 0, N = gw * gh; i < N; i++, o += 4) {
        P[o] = S[i];
        P[o + 1] = R[i] / 255;
        P[o + 2] = G[i] / 255;
        P[o + 3] = B[i] / 255;
      }
      return this.dye(8, 2.2, (light ? 200 : 235) / 255, 0, 0.004, 0, 0, 0, 1.1);
    }
    const d = this.img!.data;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const o = (y * gw + x) * 4;
        // Sway: read from a little to the side, more further down.
        const sx = x + Math.sin(y * 0.035 + t * 0.7 + x * 0.012) * 2.5;
        const A = sample(S, gw, gh, sx, y);
        if (A < 0.004) {
          d[o + 3] = 0;
          continue;
        }
        const inv = 1 / A;
        const ray = 0.55 + 0.45 * Math.sin(x * c * 0.25 + 3 * Math.sin(t * 0.35 + x * c * 0.02));
        const rr = sample(R, gw, gh, sx, y) * inv;
        const gg = sample(G, gw, gh, sx, y) * inv;
        const bb = sample(B, gw, gh, sx, y) * inv;
        d[o] = Math.min(255, rr * 1.1);
        d[o + 1] = Math.min(255, gg * 1.1);
        d[o + 2] = Math.min(255, bb * 1.1);
        d[o + 3] = (1 - Math.exp(-A * 2.2)) * ray * (light ? 200 : 235);
      }
    }
  }

  // Marbling: dye the particles drag through as they move. It follows their
  // motion, never blurs, and fades over minutes, so swirls build up like
  // marbled paper.
  private marbling(s: number, dt: number) {
    const { gw, gh, c } = this;
    const norm = this.any ? this.blur(Math.max(2, s * 1.5), true, 1) : 0;
    // The motion field: smoothed, and only where particles are.
    const { vu, vv, vw, tmp } = this;
    const r = Math.max(1, Math.round(Math.max(6, s * 5) / c));
    boxBlur(vu, tmp, gw, gh, r);
    boxBlur(vv, tmp, gw, gh, r);
    boxBlur(vw, tmp, gw, gh, r);
    const [S, R, G, B] = this.sm;
    const [S2, R2, G2, B2] = this.smNext;
    const f = Math.min(3, dt * 60);
    const keep = Math.pow(0.9985, f);
    const add = 0.05 * f;
    const { dens, cr, cg, cb } = this;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const w = vw[i];
        const u = w > 1e-4 ? (vu[i] / w) * Math.min(1, w * 4) : 0;
        const v = w > 1e-4 ? (vv[i] / w) * Math.min(1, w * 4) : 0;
        const sx = x - (u * f * 1.2) / c;
        const sy = y - (v * f * 1.2) / c;
        S2[i] = sample(S, gw, gh, sx, sy) * keep + dens[i] * norm * add;
        R2[i] = sample(R, gw, gh, sx, sy) * keep + cr[i] * norm * add;
        G2[i] = sample(G, gw, gh, sx, sy) * keep + cg[i] * norm * add;
        B2[i] = sample(B, gw, gh, sx, sy) * keep + cb[i] * norm * add;
      }
    }
    this.sm = this.smNext;
    this.smNext = [S, R, G, B];
    const [S3, R3, G3, B3] = this.sm;
    if (this.gp) {
      const P = this.gp;
      for (let i = 0, o = 0, N = gw * gh; i < N; i++, o += 4) {
        P[o] = S3[i];
        P[o + 1] = R3[i] / 255;
        P[o + 2] = G3[i] / 255;
        P[o + 3] = B3[i] / 255;
      }
      return this.dye(0, 1.6, 1);
    }
    const d = this.img!.data;
    for (let i = 0, N = gw * gh; i < N; i++) {
      const o = i * 4;
      const D = S3[i];
      if (D < 0.003) {
        d[o + 3] = 0;
        continue;
      }
      const inv = 1 / D;
      d[o] = R3[i] * inv;
      d[o + 1] = G3[i] * inv;
      d[o + 2] = B3[i] * inv;
      d[o + 3] = (1 - Math.exp(-D * 1.6)) * 255;
    }
  }

  // Rain on water: a surface that carries rings from each drop, lit from the
  // top left; the rings take the colour of the drops that made them.
  private rainSurface(t: number, dt: number, light: boolean) {
    const { gw, gh } = this;
    const [, , R, G, B, W] = this.rain;
    const steps = dt > 0.024 ? 2 : 1;
    for (let k = 0; k < steps; k++) {
      const h = this.rain[0], hp = this.rain[1];
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const i = y * gw + x;
          hp[i] = ((h[i - 1] + h[i + 1] + h[i - gw] + h[i + gw]) * 0.5 - hp[i]) * 0.984;
        }
      }
      // The new surface is in hp: swap.
      this.rain[0] = hp;
      this.rain[1] = h;
    }
    const H = this.rain[0];
    const fade = Math.pow(0.985, Math.min(3, dt * 60));
    for (let i = 0, N = gw * gh; i < N; i++) {
      R[i] *= fade;
      G[i] *= fade;
      B[i] *= fade;
      W[i] *= fade;
    }
    if (this.gp) {
      const P = this.gp;
      const N = gw * gh;
      if (this.gp2.length < N * 4) this.gp2 = new Float32Array(N * 4);
      const Q = this.gp2;
      for (let i = 0, o = 0; i < N; i++, o += 4) {
        P[o] = H[i];
        Q[o] = W[i];
        Q[o + 1] = R[i] / 255;
        Q[o + 2] = G[i] / 255;
        Q[o + 3] = B[i] / 255;
      }
      this.gx = { mode: 'rain', g: Q };
      return;
    }
    const d = this.img!.data;
    const mid = this.rgb[(this.rgb.length / 2) | 0] ?? [80, 140, 200];
    const base = light ? [mid[0] * 0.35 + 150, mid[1] * 0.35 + 160, mid[2] * 0.35 + 170] : [mid[0] * 0.12 + 6, mid[1] * 0.12 + 12, mid[2] * 0.12 + 22];
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const o = i * 4;
        const gx = x > 0 && x < gw - 1 ? H[i + 1] - H[i - 1] : 0;
        const gy = y > 0 && y < gh - 1 ? H[i + gw] - H[i - gw] : 0;
        let nx = -gx * 0.9, ny = -gy * 0.9, nz = 1;
        const nl = Math.hypot(nx, ny, nz);
        nx /= nl; ny /= nl; nz /= nl;
        const lit = nx * -0.45 + ny * -0.55 + nz * 0.7;
        const spec = Math.max(0, lit - 0.7) * 3.3;
        const dark = Math.max(0, 0.7 - lit) * 1.6;
        const w = W[i];
        const tint = w > 0.02 ? Math.min(1, w) : 0;
        const cr = w > 0.02 ? R[i] / w : 255;
        const cg = w > 0.02 ? G[i] / w : 255;
        const cb = w > 0.02 ? B[i] / w : 255;
        const sh = 0.04 * wob(x * 0.3, y * 0.3, t * 0.4);
        d[o] = Math.min(255, base[0] * (1 + sh - dark) + (cr * tint + 255 * (1 - tint)) * spec * 0.8);
        d[o + 1] = Math.min(255, base[1] * (1 + sh - dark) + (cg * tint + 255 * (1 - tint)) * spec * 0.8);
        d[o + 2] = Math.min(255, base[2] * (1 + sh - dark) + (cb * tint + 255 * (1 - tint)) * spec * 0.8);
        d[o + 3] = 255;
      }
    }
  }

  // Slime mould: every particle lays a trail that spreads and evaporates;
  // they follow it (see steer), so veins form, branch and join.
  private slime(dt: number, light: boolean) {
    const { gw, gh } = this;
    const [T, R, G, B] = this.sm;
    const { dens, cr, cg, cb } = this;
    const f = Math.min(3, dt * 60);
    const keep = Math.pow(0.93, f);
    for (let i = 0, N = gw * gh; i < N; i++) {
      T[i] = T[i] * keep + dens[i] * 0.35;
      R[i] = R[i] * keep + cr[i] * 0.35;
      G[i] = G[i] * keep + cg[i] * 0.35;
      B[i] = B[i] * keep + cb[i] * 0.35;
    }
    for (const a of this.sm) boxBlur(a, this.tmp, gw, gh, 1);
    if (this.gp) {
      const P = this.gp;
      for (let i = 0, o = 0, N = gw * gh; i < N; i++, o += 4) {
        P[o] = T[i];
        P[o + 1] = R[i] / 255;
        P[o + 2] = G[i] / 255;
        P[o + 3] = B[i] / 255;
      }
      return this.dye(0, 1.4, light ? 230 / 255 : 1, 0, 0.003, 0.6, 0.5);
    }
    const d = this.img!.data;
    for (let i = 0, N = gw * gh; i < N; i++) {
      const o = i * 4;
      const v = T[i];
      if (v < 0.003) {
        d[o + 3] = 0;
        continue;
      }
      const inv = 1 / v;
      const hot = clamp01((v - 0.6) * 0.5);
      d[o] = Math.min(255, R[i] * inv + (255 - R[i] * inv) * hot);
      d[o + 1] = Math.min(255, G[i] * inv + (255 - G[i] * inv) * hot);
      d[o + 2] = Math.min(255, B[i] * inv + (255 - B[i] * inv) * hot);
      d[o + 3] = (1 - Math.exp(-v * 1.4)) * (light ? 230 : 255);
    }
  }

  // Wash: a soft out-of-focus haze of the colours (behind Glass drops).
  private wash(s: number) {
    // Three passes so the haze is round, not square.
    const norm = this.blur(Math.max(11, s * 7), true, 3);
    const { gw, gh, dens, cr, cg, cb } = this;
    if (this.gp) {
      const P = this.gp, q = norm / 255;
      for (let i = 0, o = 0, N = gw * gh; i < N; i++, o += 4) {
        P[o] = dens[i] * norm;
        P[o + 1] = cr[i] * q;
        P[o + 2] = cg[i] * q;
        P[o + 3] = cb[i] * q;
      }
      return this.dye(0, 0.3, 85 / 255, 0, 0.01, 0, 0, 0, 0.8);
    }
    const d = this.img!.data;
    for (let i = 0, N = gw * gh; i < N; i++) {
      const o = i * 4;
      const D = dens[i] * norm;
      if (D < 0.01) {
        d[o + 3] = 0;
        continue;
      }
      const inv = 1 / dens[i];
      d[o] = cr[i] * inv * 0.8;
      d[o + 1] = cg[i] * inv * 0.8;
      d[o + 2] = cb[i] * inv * 0.8;
      d[o + 3] = (1 - Math.exp(-D * 0.3)) * 85;
    }
  }

  // Smoke: each frame's particles thicken a field that rises, curls and thins.
  private smoke(s: number, t: number, dt: number, light: boolean, shade = true) {
    const { gw, gh, c } = this;
    const norm = this.any ? this.blur(s * 3, true, 1) : 0;
    const [S, R, G, B] = this.sm;
    const [S2, R2, G2, B2] = this.smNext;
    const f = Math.min(3, dt * 60);
    const rise = (22 * dt) / c;
    const keep = Math.pow(0.972, f);
    const add = 0.07 * f;
    const { dens, cr, cg, cb } = this;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        // Where this cell's smoke came from: below it, curling side to side.
        const ux = (Math.sin(y * 0.11 + t * 0.6) * 0.5 + Math.sin(x * 0.05 + y * 0.031 - t * 0.35) * 0.4) * f;
        const uy = -rise + Math.cos(x * 0.09 + t * 0.5) * 0.15 * f;
        const sx = x - ux;
        const sy = y - uy;
        S2[i] = sample(S, gw, gh, sx, sy) * keep + dens[i] * norm * add;
        R2[i] = sample(R, gw, gh, sx, sy) * keep + cr[i] * norm * add;
        G2[i] = sample(G, gw, gh, sx, sy) * keep + cg[i] * norm * add;
        B2[i] = sample(B, gw, gh, sx, sy) * keep + cb[i] * norm * add;
      }
    }
    // A finger through the smoke parts it.
    const tc = this.touch;
    if (tc) {
      const Rr = Math.max(36, s * 12), rc = Math.ceil(Rr / c);
      const cx = Math.round(tc[0] / c), cy = Math.round(tc[1] / c);
      for (let y = Math.max(0, cy - rc); y <= Math.min(gh - 1, cy + rc); y++)
        for (let x = Math.max(0, cx - rc); x <= Math.min(gw - 1, cx + rc); x++) {
          const q = ((x - cx) ** 2 + (y - cy) ** 2) * (c * c) / (Rr * Rr);
          if (q >= 1) continue;
          const k = 1 - 0.3 * Math.min(1, f) * (1 - q) * (1 - q);
          const i = y * gw + x;
          S2[i] *= k;
          R2[i] *= k;
          G2[i] *= k;
          B2[i] *= k;
        }
    }
    // It spreads a little as it goes.
    for (const a of this.smNext) boxBlur(a, this.tmp, gw, gh, 1);
    this.sm = this.smNext;
    this.smNext = [S, R, G, B];
    if (!shade) return;
    const [S3, R3, G3, B3] = this.sm;
    const d = this.img!.data;
    const lift = light ? 0.85 : 1.15;
    for (let i = 0, N = gw * gh; i < N; i++) {
      const o = i * 4;
      const D = S3[i];
      if (D < 0.004) {
        d[o + 3] = 0;
        continue;
      }
      const inv = lift / D;
      d[o] = Math.min(255, R3[i] * inv);
      d[o + 1] = Math.min(255, G3[i] * inv);
      d[o + 2] = Math.min(255, B3[i] * inv);
      d[o + 3] = (1 - Math.exp(-D * 1.1)) * 235;
    }
  }

  // Cells: each pixel belongs to its nearest particle. A thin bright wall
  // where two meet; inside, a glow round the particle like a nucleus.
  private cells(s: number, light: boolean, glass = false, t = 0) {
    const { gw, gh, c, sx, sy, sk } = this;
    const ns = sx.length;
    const B = Math.max(8, Math.sqrt((this.w * this.h) / ns));
    const bw = Math.ceil(this.w / B) + 1;
    const bh = Math.ceil(this.h / B) + 1;
    const head = new Int32Array(bw * bh).fill(-1);
    const next = new Int32Array(ns);
    // Two particles almost on top of each other would make a sliver of a
    // cell that is all wall, so only one of them owns a cell.
    const near = (B * 0.4) ** 2;
    for (let j = 0; j < ns; j++) {
      const bx = Math.min(bw - 1, Math.max(0, Math.floor(sx[j] / B)));
      const by = Math.min(bh - 1, Math.max(0, Math.floor(sy[j] / B)));
      const h0 = by * bw + bx;
      let clash = false;
      for (let yy = Math.max(0, by - 1); yy <= Math.min(bh - 1, by + 1) && !clash; yy++)
        for (let xx = Math.max(0, bx - 1); xx <= Math.min(bw - 1, bx + 1) && !clash; xx++)
          for (let q = head[yy * bw + xx]; q >= 0; q = next[q])
            if ((sx[q] - sx[j]) ** 2 + (sy[q] - sy[j]) ** 2 < near) {
              clash = true;
              break;
            }
      if (clash) continue;
      next[j] = head[h0];
      head[h0] = j;
    }
    const gpuP = this.gp;
    if (gpuP && this.seedBuf.length < ns * 4) this.seedBuf = new Float32Array(Math.max(ns, 64) * 8);
    const d = this.img!.data;
    const nuc = Math.max(2, s * 1.6);
    const wallW = 1.1;
    for (let y = 0; y < gh; y++) {
      const Y = (y + 0.5) * c;
      for (let x = 0; x < gw; x++) {
        const X = (x + 0.5) * c;
        const bx = Math.floor(X / B);
        const by = Math.floor(Y / B);
        let d1 = Infinity, d2 = Infinity, j1 = -1, j2 = -1;
        for (let rad = 1, rmax = Math.max(bw, bh); rad <= rmax; rad++) {
          for (let yy = by - rad; yy <= by + rad; yy++) {
            if (yy < 0 || yy >= bh) continue;
            for (let xx = bx - rad; xx <= bx + rad; xx++) {
              if (xx < 0 || xx >= bw) continue;
              // Only the new ring on wider searches.
              if (rad > 1 && yy > by - rad && yy < by + rad && xx > bx - rad && xx < bx + rad) continue;
              for (let j = head[yy * bw + xx]; j >= 0; j = next[j]) {
                const dx = sx[j] - X;
                const dy = sy[j] - Y;
                const q = dx * dx + dy * dy;
                if (q < d1) {
                  d2 = d1;
                  j2 = j1;
                  d1 = q;
                  j1 = j;
                } else if (q < d2) {
                  d2 = q;
                  j2 = j;
                }
              }
            }
          }
          if (d2 < Infinity && Math.sqrt(d2) < rad * B) break;
        }
        const o = (y * gw + x) * 4;
        if (gpuP) {
          gpuP[o] = j1;
          gpuP[o + 1] = j2;
          continue;
        }
        if (j1 < 0) {
          d[o + 3] = 0;
          continue;
        }
        const r1 = Math.sqrt(d1);
        // Distance to the wall: to the line halfway between the two nearest.
        const e = j2 >= 0 ? (d2 - d1) / Math.max(1e-3, Math.hypot(sx[j2] - sx[j1], sy[j2] - sy[j1])) : B;
        const col = this.rgb[sk[j1]] ?? [255, 255, 255];
        if (glass) {
          // Stained glass: lead between the panes; each pane lit from behind,
          // brightest toward the top left, with the glass's own ripples.
          const lead = Math.max(1.6, s * 0.9);
          const inLead = clamp01(1 - (e * 0.5 - lead) / c);
          const sun = 0.55 + 0.45 * clamp01(1 - (X / this.w) * 0.6 - (Y / this.h) * 0.6 + 0.3);
          const ripple = 0.86 + 0.14 * wob(X * 0.11 + sk[j1] * 7, Y * 0.11 + j1, t * 0.15);
          // A little shade along the lead, as the glass sits in its frame.
          const rim = 1 - 0.35 * clamp01(1 - (e * 0.5 - lead) / (c * 4 + lead * 2));
          const k = sun * ripple * rim * (light ? 1 : 1.12);
          const lr = light ? 40 : 18, lg = light ? 38 : 16, lb = light ? 36 : 14;
          d[o] = Math.min(255, col[0] * k) * (1 - inLead) + lr * inLead;
          d[o + 1] = Math.min(255, col[1] * k) * (1 - inLead) + lg * inLead;
          d[o + 2] = Math.min(255, col[2] * k) * (1 - inLead) + lb * inLead;
          d[o + 3] = 255;
          continue;
        }
        // Inside: dim colour, brighter toward the middle, and the nucleus itself.
        const glow = 0.28 + 0.4 * clamp01(1 - r1 / (B * 0.75)) ** 2;
        const core = clamp01((nuc - r1) / c + 0.5);
        const wall = clamp01(1 - (e - wallW * 2) / (c * 1.2));
        let k = glow + core * (1 - glow);
        let r = col[0] * k, g = col[1] * k, b = col[2] * k;
        if (light) {
          // On a light page the walls are dark ink; the cells a pale tint.
          const tint = 0.35 + 0.4 * core;
          r = 255 - (255 - col[0]) * tint;
          g = 255 - (255 - col[1]) * tint;
          b = 255 - (255 - col[2]) * tint;
          k = 0.45;
          r += (col[0] * k - r) * wall;
          g += (col[1] * k - g) * wall;
          b += (col[2] * k - b) * wall;
        } else {
          r += (Math.min(255, col[0] * 0.6 + 110) - r) * wall;
          g += (Math.min(255, col[1] * 0.6 + 110) - g) * wall;
          b += (Math.min(255, col[2] * 0.6 + 110) - b) * wall;
        }
        d[o] = r;
        d[o + 1] = g;
        d[o + 2] = b;
        d[o + 3] = 235;
      }
    }
    if (gpuP) {
      const S = this.seedBuf;
      for (let j = 0; j < ns; j++) {
        S[j * 4] = sx[j];
        S[j * 4 + 1] = sy[j];
        S[j * 4 + 2] = sk[j];
      }
      this.gx = { mode: 'cells', fl: glass ? 1 : 0, k: [B, 0, 0, 0], seeds: S, nSeed: ns };
    }
  }

  // Reaction-diffusion (Gray-Scott): two chemicals, one feeding on the other,
  // grow coral and spots wherever the particles have been. Particles seed it
  // and keep it alive; where they leave, it starves and shrinks back.
  private turing(s: number, dt: number, light: boolean) {
    const { gw, gh } = this;
    const N = gw * gh;
    let [U, V, U2, V2] = this.rd;
    if (!this.rdReady) {
      U.fill(1);
      V.fill(0);
      this.rdReady = true;
    }
    const norm = this.any ? this.blur(Math.max(4, s * 3), true, 1) : 0;
    const [L, R, G, B] = this.sm;
    const { dens, cr, cg, cb } = this;
    const f = Math.min(3, dt * 60);
    const keep = Math.pow(0.992, f);
    for (let i = 0; i < N; i++) {
      const D = dens[i] * norm;
      L[i] = L[i] * keep + D * 0.05 * f;
      R[i] = R[i] * keep + cr[i] * norm * 0.05 * f;
      G[i] = G[i] * keep + cg[i] * norm * 0.05 * f;
      B[i] = B[i] * keep + cb[i] * norm * 0.05 * f;
      // A few fresh seeds where the crowd is.
      if (D > 0.4 && V[i] < 0.2 && random() < 0.004 * f) V[i] = 0.6;
    }
    // Coral: feed 0.055, kill 0.062. Kill rises where nothing lives, so the
    // pattern dies back there.
    const F = this.rdLook.f;
    const { renew, at } = this.rdLook;
    const steps = Math.max(1, Math.round(6 * Math.min(1.5, f) * this.rdLook.speed));
    for (let k = 0; k < steps; k++) {
      for (let y = 1; y < gh - 1; y++) {
        for (let x = 1; x < gw - 1; x++) {
          const i = y * gw + x;
          const u = U[i];
          const v = V[i];
          const lu = (U[i - 1] + U[i + 1] + U[i - gw] + U[i + gw]) * 0.2 + (U[i - gw - 1] + U[i - gw + 1] + U[i + gw - 1] + U[i + gw + 1]) * 0.05 - u;
          const lv = (V[i - 1] + V[i + 1] + V[i - gw] + V[i + gw]) * 0.2 + (V[i - gw - 1] + V[i - gw + 1] + V[i + gw - 1] + V[i + gw + 1]) * 0.05 - v;
          const life = L[i];
          let K = this.rdLook.k + 0.012 * clamp01(1 - life * 3);
          if (renew > 0) {
            const sw = (((0.75 * x) / gw + (0.25 * y) / gh - at) % 1 + 1) % 1;
            K += renew * 0.05 * (1 - smooth01(sw / 0.07));
          }
          const uvv = u * v * v;
          U2[i] = u + (lu - uvv + F * (1 - u));
          V2[i] = v + (0.5 * lv + uvv - (K + F) * v);
        }
      }
      [U, U2] = [U2, U];
      [V, V2] = [V2, V];
    }
    this.rd = [U, V, U2, V2];
    const mid = this.rgb[(this.rgb.length / 2) | 0] ?? [255, 255, 255];
    if (this.gp) {
      const P = this.gp;
      for (let i = 0, o = 0; i < N; i++, o += 4) {
        const v = V[i];
        const w = L[i];
        const inv = w > 0.002 ? v / (w * 255) : 0;
        P[o] = v;
        P[o + 1] = inv ? R[i] * inv : (mid[0] / 255) * v;
        P[o + 2] = inv ? G[i] * inv : (mid[1] / 255) * v;
        P[o + 3] = inv ? B[i] * inv : (mid[2] / 255) * v;
      }
      return this.dye(4, 7, 1, 0.12, 0.05, 0, 0, light ? 0.75 : 0.65);
    }
    const d = this.img!.data;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const o = i * 4;
        const v = V[i];
        const a = clamp01((v - 0.12) * 7);
        if (a <= 0 || x === 0 || y === 0 || x === gw - 1 || y === gh - 1) {
          d[o + 3] = 0;
          continue;
        }
        // Lit like a relief: the ridges catch the light from the top left.
        const sh = clamp01(0.75 + (V[i - 1] - V[i + 1] + V[i - gw] - V[i + gw]) * 3);
        const w = L[i];
        const inv = w > 0.002 ? 1 / w : 0;
        const r = inv ? R[i] * inv : mid[0];
        const g = inv ? G[i] * inv : mid[1];
        const b = inv ? B[i] * inv : mid[2];
        const k = (light ? 0.75 : 0.65) + sh * 0.55;
        d[o] = Math.min(255, r * k);
        d[o + 1] = Math.min(255, g * k);
        d[o + 2] = Math.min(255, b * k);
        d[o + 3] = a * 255;
      }
    }
  }

  // Ferrofluid: a black, glossy liquid. Where it's deep it stands up in a
  // lattice of spikes, taller with the bass; the rims catch the palette.
  private ferro(s: number, t: number, light: boolean) {
    const norm = this.blur(Math.max(7, s * 5), true);
    const { gw, gh, c, dens, cr, cg, cb, tmp } = this;
    const d = this.img!.data;
    const th = 0.35;
    const lam = Math.max(9, s * 6);
    const kf = (Math.PI * 2) / lam;
    const amp = 0.55 + 1.6 * this.bass;
    const rot = t * 0.03;
    const a1x = Math.cos(rot) * kf, a1y = Math.sin(rot) * kf;
    const a2x = Math.cos(rot + 2.094) * kf, a2y = Math.sin(rot + 2.094) * kf;
    const a3x = Math.cos(rot + 4.189) * kf, a3y = Math.sin(rot + 4.189) * kf;
    // The height: the pool, plus spikes where it's deep enough.
    for (let y = 0; y < gh; y++) {
      const Y = y * c;
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const D = Math.min(2, dens[i] * norm);
        if (D < th * 0.5) {
          tmp[i] = D;
          continue;
        }
        const X = x * c;
        const hex = (Math.cos(a1x * X + a1y * Y) + Math.cos(a2x * X + a2y * Y) + Math.cos(a3x * X + a3y * Y)) / 3;
        const sp = Math.max(0, hex) ** 3;
        tmp[i] = D + sp * amp * clamp01((D - 0.55) * 1.2);
      }
    }
    const lp = this.lamp;
    const tr = lp ? lp[2] : 1, tg = lp ? lp[3] : 1, tb = lp ? lp[4] : 1;
    const base = light ? 22 : 8;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const o = i * 4;
        const D = dens[i] * norm;
        if (D < th * 0.5 || x === 0 || y === 0 || x === gw - 1 || y === gh - 1) {
          d[o + 3] = 0;
          continue;
        }
        const gx = (tmp[i + 1] - tmp[i - 1]) * 0.5;
        const gy = (tmp[i + gw] - tmp[i - gw]) * 0.5;
        const bx = (dens[i + 1] - dens[i - 1]) * 0.5 * norm;
        const by = (dens[i + gw] - dens[i - gw]) * 0.5 * norm;
        const a = clamp01((D - th) / Math.max(Math.hypot(bx, by), 0.04) + 0.5);
        if (a <= 0) {
          d[o + 3] = 0;
          continue;
        }
        let nx = -gx * 4, ny = -gy * 4, nz = 1;
        const nl = Math.hypot(nx, ny, nz);
        nx /= nl; ny /= nl; nz /= nl;
        const Lv = lp ? this.lampAt(x * c, y * c) : this.L0;
        const lx = Lv[0], ly = Lv[1], lz = Lv[2], hx = Lv[3], hy = Lv[4], hz = Lv[5];
        const diff = Math.max(0, nx * lx + ny * ly + nz * lz);
        const spec = Math.max(0, nx * hx + ny * hy + nz * hz) ** 60 * 1.1 + Math.max(0, nx * hx + ny * hy + nz * hz) ** 8 * 0.12;
        // The palette shows on the steep sides, like a reflection.
        const rimK = (1 - nz) ** 1.5 * 0.9;
        const inv = 1 / Math.max(1e-6, dens[i]);
        d[o] = Math.min(255, base + diff * 14 * tr + cr[i] * inv * rimK + 255 * spec * tr);
        d[o + 1] = Math.min(255, base + diff * 14 * tg + cg[i] * inv * rimK + 255 * spec * tg);
        d[o + 2] = Math.min(255, base + 2 + diff * 16 * tb + cb[i] * inv * rimK + 255 * spec * tb);
        d[o + 3] = a * 255;
      }
    }
  }

  // Frost: ice crystals grow where the particles are, six arms each with
  // feathered side branches, in the colour of the crowd that started them.
  // Where the particles leave, the crystals melt back.
  private frosts: Crystal[] = [];
  // Frost on the GPU: what was looked up a frame ago, per crystal and at a few random spots.
  private frostSpot = new Float32Array(0);
  private frostAsk: { C: Crystal | null }[] = [];
  private frost(ctx: FieldPen, s: number, t: number, dt: number, light: boolean, alpha: number) {
    const { gw, gh, c } = this;
    const N = gw * gh;
    const f = Math.min(3, dt * 60);
    const keep = Math.pow(0.985, f);
    const fr = this.frosts;
    const big = Math.sqrt(this.w * this.h);
    const maxN = Math.round(Math.min(90, Math.max(25, (this.w * this.h) / 9000)));
    // Each crystal's damp (M) and the crowd's motion there: u, v, weight.
    const at = new Map<Crystal, [number, number, number, number]>();
    const fresh = (x: number, y: number, D: number, col: number[]) => {
      if (D < 0.5) return;
      const L = big * (0.035 + 0.05 * random()) + s * 4;
      if (fr.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < ((q.L + L) * 0.75) ** 2)) return;
      fr.push({ x, y, a: random() * Math.PI, L, r: 0, col, seed: random() * 1000 });
    };
    if (this.simOk('frost')) {
      // The damp and the motion stay on the GPU; only the crystals' spots come back, a frame late.
      const S = this.sim!, In = this.simIn!;
      if (!S.size(gw, gh)) return;
      const restore = S.save();
      try {
        const got = S.probeTake();
        if (got) {
          this.frostAsk.forEach((q, k) => {
            if (k >= got.n) return;
            const a = got.a, b = got.b;
            if (q.C) at.set(q.C, [a[k * 4], a[k * 4 + 1], a[k * 4 + 2], a[k * 4 + 3]]);
            else if (fr.length < maxN && random() <= 0.35 * f) fresh(this.frostSpot[k * 2], this.frostSpot[k * 2 + 1], b[k * 4], [b[k * 4 + 1], b[k * 4 + 2], b[k * 4 + 3]]);
          });
        }
        const r = this.blurR(Math.max(6, s * 4));
        const norm = this.blurNorm(r, 1);
        const Db = S.blur(In.D, '_blur', r, 1);
        S.mix(S.tex('frM').t, [keep, keep, keep, keep], Db.t, [norm * 0.06 * f, 0, 0, 0], [0, 0, 0, 0], S.tex('frM2'));
        S.swap('frM', 'frM2');
        const V = In.X ? S.blur(In.X, '_vel', Math.max(1, Math.round(Math.max(10, s * 6) / c)), 1).t : S.tex('_zero').t;
        // This frame's: the crystals, then four random spots for new ones.
        this.frostAsk = fr.slice(0, 124).map((C) => ({ C }));
        const pts: number[] = [];
        for (const q of this.frostAsk) pts.push(q.C!.x, q.C!.y);
        for (let k = 0; k < 4; k++) {
          const i = (random() * N) | 0;
          pts.push(((i % gw) + 0.5) * c, (((i / gw) | 0) + 0.5) * c);
          this.frostAsk.push({ C: null });
        }
        this.frostSpot = Float32Array.from(pts);
        S.probe(this.frostSpot, this.frostAsk.length, S.tex('frM').t, V, Db.t, c, norm);
      } finally {
        restore();
      }
    } else {
      const norm = this.any ? this.blur(Math.max(6, s * 4), true, 1) : 0;
      const [M] = this.sm;
      const { dens, cr, cg, cb } = this;
      for (let i = 0; i < N; i++) M[i] = M[i] * keep + dens[i] * norm * 0.06 * f;
      // The particles' motion, smoothed: crystals ride it, and a fast push breaks them.
      const { vu, vv, vw, tmp } = this;
      const vr = Math.max(1, Math.round(Math.max(10, s * 6) / c));
      boxBlur(vu, tmp, gw, gh, vr);
      boxBlur(vv, tmp, gw, gh, vr);
      boxBlur(vw, tmp, gw, gh, vr);
      // New crystals: a few tries a frame at random spots in the crowd.
      for (let k = 0; k < 4 && fr.length < maxN; k++) {
        if (random() > 0.35 * f) continue;
        const i = (random() * N) | 0;
        const inv = 1 / Math.max(1e-6, dens[i]);
        fresh(((i % gw) + 0.5) * c, (((i / gw) | 0) + 0.5) * c, dens[i] * norm, [cr[i] * inv, cg[i] * inv, cb[i] * inv]);
      }
      for (const C of fr) {
        const gx = C.x / c - 0.5, gy = C.y / c - 0.5;
        at.set(C, [sample(M, gw, gh, gx, gy), sample(vu, gw, gh, gx, gy), sample(vv, gw, gh, gx, gy), sample(vw, gw, gh, gx, gy)]);
      }
    }
    ctx.lineCap = 'round';
    for (let q = fr.length - 1; q >= 0; q--) {
      const C = fr[q];
      const A = at.get(C);
      // (A new one, not looked up yet, just shows.)
      if (A) {
        const [m, su, sv, w] = A;
        const u = w > 0.01 ? su / w : 0;
        const v = w > 0.01 ? sv / w : 0;
        const sp = Math.hypot(u, v);
        C.x += u * f * 0.8;
        C.y += v * f * 0.8;
        C.a += (u * 0.002 - v * 0.002) * f;
        // Grows while it's damp and calm here; melts where it's dry, shatters
        // where the particles are thrown about (a touch, a burst).
        if (sp > 3.5) C.r -= C.L * 0.06 * f;
        else if (m > 0.05) C.r = Math.min(C.L, C.r + C.L * 0.012 * f);
        else C.r -= C.L * 0.02 * f;
      }
      if (C.r <= 0 && A) {
        fr.splice(q, 1);
        continue;
      }
      const [r0, g0, b0] = C.col;
      const col = light ? `rgb(${(r0 * 0.45 + 30) | 0} ${(g0 * 0.45 + 55) | 0} ${(b0 * 0.45 + 85) | 0})` : `rgb(${Math.min(255, r0 * 0.4 + 150) | 0} ${Math.min(255, g0 * 0.4 + 165) | 0} ${Math.min(255, b0 * 0.4 + 185) | 0})`;
      ctx.strokeStyle = col;
      ctx.globalAlpha = alpha * 0.9 * Math.min(1, C.r / (C.L * 0.15));
      const lw = Math.max(1.1, s * 0.3);
      ctx.lineWidth = lw * 1.4;
      ctx.beginPath();
      const step = Math.max(5, C.L * 0.14);
      const branches: number[] = [];
      for (let k = 0; k < 6; k++) {
        // Each arm a little different in length.
        const h = Math.sin(C.seed + k * 7.1) * 0.5 + 0.5;
        const len = C.r * (0.75 + 0.25 * h);
        const an = C.a + (k * Math.PI) / 3;
        const ux = Math.cos(an), uy = Math.sin(an);
        ctx.moveTo(C.x, C.y);
        ctx.lineTo(C.x + ux * len, C.y + uy * len);
        // Side branches at 60°, longest near the middle of the arm.
        for (let p = step; p < len - 2; p += step) {
          const bl = Math.min(len - p, C.L * (0.75 + 0.25 * h) - p) * 0.42 * (0.8 + 0.4 * Math.sin(C.seed * 3 + p));
          if (bl < 1.5) continue;
          const bx = C.x + ux * p, by = C.y + uy * p;
          for (const sd of [-1, 1]) {
            const ba = an + sd * (Math.PI / 3);
            branches.push(bx, by, bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl);
          }
        }
      }
      ctx.stroke();
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let j = 0; j < branches.length; j += 4) {
        ctx.moveTo(branches[j], branches[j + 1]);
        ctx.lineTo(branches[j + 2], branches[j + 3]);
      }
      ctx.stroke();
      // A glint at the heart, twinkling.
      const tw = 0.5 + 0.5 * Math.sin(t * 2.3 + C.seed);
      ctx.fillStyle = light ? col : '#fff';
      ctx.globalAlpha = alpha * (0.4 + 0.6 * tw) * Math.min(1, C.r / (C.L * 0.3));
      ctx.beginPath();
      ctx.arc(C.x, C.y, Math.max(1, s * 0.5) * (1 + tw * 0.6), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // Flames: heat rises off the crowds, flickering, and cools as it goes, in
  // the palette's colours from dark to white hot.
  private flames(s: number, t: number, dt: number) {
    const { gw, gh, c } = this;
    const norm = this.any ? this.blur(Math.max(3, s * 2), false, 1) : 0;
    const [S] = this.sm;
    const [S2] = this.smNext;
    const f = Math.min(3, dt * 60);
    const rise = (95 * dt) / c;
    const { dens } = this;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        // Where this cell's heat came from: below, licking side to side.
        const w1 = wob(x * 0.55, y * 0.45 + t * 6, t * 2.2);
        const ux = w1 * 0.7 * f;
        const uy = -rise * (1 + 0.35 * wob(x * 0.3 + 9, y * 0.3, t * 1.7));
        // Tongues: it cools faster in some places than others.
        const cool = 0.035 + 0.05 * Math.max(0, wob(x * 0.35 - 4, y * 0.25 + t * 4, t));
        S2[i] = sample(S, gw, gh, x - ux, y - uy) * Math.pow(1 - cool, f) + Math.min(1.5, dens[i] * norm) * 0.07 * f;
      }
    }
    this.sm[0] = S2;
    this.smNext[0] = S;
    if (this.lavaFor !== this.rgb) {
      this.lavaFor = this.rgb;
      this.lavaRamp = lavaStops(this.rgb);
    }
    const stops = this.lavaRamp;
    if (this.gp) {
      const P = this.gp;
      for (let i = 0, N = gw * gh; i < N; i++) P[i * 4] = S2[i];
      this.gpu!.setRamp(stops, (v) => ramp(stops, v, [0, 0, 0]));
      return this.dye(1, 0.9, 1, 0, 0.01);
    }
    const out = this.c3;
    const d = this.img!.data;
    for (let i = 0, N = gw * gh; i < N; i++) {
      const o = i * 4;
      const h = S2[i];
      if (h < 0.01) {
        d[o + 3] = 0;
        continue;
      }
      const v = 1 - Math.exp(-h * 0.9);
      ramp(stops, 0.1 + v * 0.9, out);
      d[o] = out[0];
      d[o + 1] = out[1];
      d[o + 2] = out[2];
      d[o + 3] = clamp01(v * 1.8) * 255;
    }
  }

  private stepNow = 0.3;
  // Contours: lines of equal density, like a height map. Each level takes
  // the next colour of the palette; crowds stack up rings. Drawn per cell:
  // how far (in pixels) this cell is from the nearest level line.
  private contours(s: number, light: boolean) {
    const norm = this.blur(Math.max(8, s * 6), false);
    const { gw, gh, c, dens } = this;
    const N = gw * gh;
    let max = 0;
    for (let i = 0; i < N; i++) {
      const v = dens[i] * norm;
      dens[i] = v;
      if (v > max) max = v;
    }
    const K = 8;
    // The spacing follows the busiest spot slowly, so the rings don't jump.
    const want = Math.max(0.22, max / (K + 0.5));
    this.stepNow += (want - this.stepNow) * 0.08;
    const step = this.stepNow;
    if (this.gp) {
      const P = this.gp;
      for (let i = 0; i < N; i++) P[i * 4] = dens[i];
      this.gx = { mode: 'contours', k: [step, 0, 0, 0] };
      return;
    }
    const d = this.img!.data;
    const nc = this.rgb.length;
    const half = 0.55 / c;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const o = i * 4;
        const D = dens[i];
        if (D < step * 0.5 || x === 0 || y === 0 || x === gw - 1 || y === gh - 1) {
          d[o + 3] = 0;
          continue;
        }
        const f = D / step;
        const j = Math.round(f);
        if (j < 1) {
          d[o + 3] = 0;
          continue;
        }
        const gx = (dens[i + 1] - dens[i - 1]) * 0.5;
        const gy = (dens[i + gw] - dens[i - gw]) * 0.5;
        const gm = Math.max(1e-4, Math.hypot(gx, gy));
        // Distance to the line in cells; every fourth line a little bolder.
        const dist = (Math.abs(f - j) * step) / gm;
        const lj = Math.min(K, j);
        const wdt = (lj % 4 === 0 ? 0.62 : 0.42) + half;
        const a = clamp01(wdt - dist + 0.5);
        if (a <= 0) {
          d[o + 3] = 0;
          continue;
        }
        const col = this.rgb[Math.round(((lj - 1) / (K - 1)) * (nc - 1))] ?? [255, 255, 255];
        d[o] = col[0];
        d[o + 1] = col[1];
        d[o + 2] = col[2];
        d[o + 3] = a * 255 * ((light ? 0.6 : 0.5) + (0.5 * (lj - 1)) / (K - 1));
      }
    }
  }
}

// Sand: every particle leaves a grain of its colour where it is, so the paths
// build up into a picture like a long exposure, fading over a few minutes.
// Kept as pixels (one per CSS pixel; half that on a big screen), with the
// moving grains laid on top, so it costs one image upload a frame.
export class SandLayer {
  private canvas = document.createElement('canvas');
  private g = this.canvas.getContext('2d')!;
  private img: ImageData | null = null;
  private rgb = new Uint8ClampedArray(0);
  private al = new Float32Array(0);
  private sw = 0;
  private sh = 0;
  private k = 1;

  clear() {
    this.al.fill(0);
  }

  /**
   * memory: seconds the settled sand takes to fade (a 3D shape turning would
   * otherwise paint its whole outline flat); fade: a grain's strength (depth, fog).
   */
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, px: Float32Array, py: Float32Array, lists: number[][], cols: Rgb[], dt: number, memory = 90, fade?: (i: number) => number) {
    const k = w * h > 800000 ? 0.5 : 1;
    const sw = Math.max(1, Math.round(w * k));
    const sh = Math.max(1, Math.round(h * k));
    if (sw !== this.sw || sh !== this.sh) {
      this.sw = sw;
      this.sh = sh;
      this.k = k;
      this.canvas.width = sw;
      this.canvas.height = sh;
      this.img = this.g.createImageData(sw, sh);
      this.rgb = new Uint8ClampedArray(sw * sh * 3);
      this.al = new Float32Array(sw * sh);
    }
    const { rgb, al } = this;
    const keep = Math.exp(-dt / memory);
    const dep0 = 0.09;
    for (let k2 = 0; k2 < lists.length; k2++) {
      const list = lists[k2];
      if (!list.length) continue;
      const col = cols[k2] ?? [255, 255, 255];
      for (const i of list) {
        const x = (px[i] * k) | 0;
        const y = (py[i] * k) | 0;
        if (x < 0 || y < 0 || x >= sw || y >= sh) continue;
        const p = y * sw + x;
        const q = p * 3;
        const dep = fade ? dep0 * fade(i) : dep0;
        if (dep <= 0) continue;
        // The new grain tints what's there more the thinner it is.
        const t = dep / Math.max(dep, al[p] + dep);
        rgb[q] += (col[0] - rgb[q]) * t;
        rgb[q + 1] += (col[1] - rgb[q + 1]) * t;
        rgb[q + 2] += (col[2] - rgb[q + 2]) * t;
        al[p] = Math.min(1, al[p] + dep);
      }
    }
    const d = this.img!.data;
    for (let p = 0, N = sw * sh; p < N; p++) {
      const a = (al[p] *= keep);
      const o = p * 4;
      const q = p * 3;
      d[o] = rgb[q];
      d[o + 1] = rgb[q + 1];
      d[o + 2] = rgb[q + 2];
      d[o + 3] = a * 255;
    }
    // The grains still moving, full strength.
    for (let k2 = 0; k2 < lists.length; k2++) {
      const col = cols[k2] ?? [255, 255, 255];
      for (const i of lists[k2]) {
        const x = (px[i] * k) | 0;
        const y = (py[i] * k) | 0;
        if (x < 0 || y < 0 || x >= sw || y >= sh) continue;
        const o = (y * sw + x) * 4;
        const f = fade ? fade(i) : 1;
        if (f < 0.02) continue;
        // Over what's settled there, in proportion.
        d[o] += (col[0] - d[o]) * f;
        d[o + 1] += (col[1] - d[o + 1]) * f;
        d[o + 2] += (col[2] - d[o + 2]) * f;
        d[o + 3] = Math.max(d[o + 3], 255 * f);
      }
    }
    this.g.putImageData(this.img!, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.canvas, 0, 0, sw / this.k, sh / this.k);
    ctx.restore();
  }
}
