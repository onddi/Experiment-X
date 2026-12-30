// A real fluid under the particles (Flow type Fluid): a coarse grid of
// velocities that a gentle stir keeps moving, that the finger drags and the
// beat kicks, kept swirling (vorticity confinement) and incompressible (a
// pressure solve), so it carries momentum: pushed, it keeps going and curls.
// Its cost is the grid's, not the particles': the CPU runs it, and the GPU
// paths sample a copy of the grid.

import { random } from './rng.ts';

export type FluidIn = {
  w: number;
  h: number;
  dt: number;
  t: number;
  /** How lively the stir is (Turning). */
  stir: number;
  /** Size of the stirred swirls (Scale): the stir's wave numbers, as for Smoke. */
  k: [number, number, number, number];
  wrap: boolean;
  /** The finger (and hands): where, how far it moved this frame, its reach and strength. */
  ptr: { x: number; y: number; dx: number; dy: number; r: number; k?: number }[];
  /** A beat landed: kick in swirls this strong (0 for none). */
  kick: number;
  /** The particles push back this hard (k, 0..1): each cell is drawn towards the average speed of the particles in it. */
  push?: { k: number; n: number; px: Float32Array; py: Float32Array; vx: Float32Array; vy: Float32Array; dead: Float32Array } | null;
};

const ITER = 20;

export class Fluid {
  W = 0;
  H = 0;
  cell = 8;
  u = new Float32Array(0);
  v = new Float32Array(0);
  private u0 = new Float32Array(0);
  private v0 = new Float32Array(0);
  private p = new Float32Array(0);
  private div = new Float32Array(0);
  private curl = new Float32Array(0);
  private cnt = new Float32Array(0);
  private wrap = false;
  /** Bumped each step, so a copy elsewhere knows to refresh. */
  gen = 0;
  /** The last sample (flow units: about 1 is a steady current). */
  fx = 0;
  fy = 0;

  /** Still water again (a replayed take). */
  reset() {
    for (const k of ['u', 'v', 'u0', 'v0', 'p', 'div', 'curl', 'cnt'] as const) this[k].fill(0);
  }

  private size(w: number, h: number) {
    // About 12k cells, whatever the screen.
    const c = Math.max(6, Math.sqrt((w * h) / 12000));
    const W = Math.max(8, Math.ceil(w / c));
    const H = Math.max(8, Math.ceil(h / c));
    if (W === this.W && H === this.H && Math.abs(c - this.cell) < 0.01) return;
    this.W = W;
    this.H = H;
    this.cell = c;
    const N = W * H;
    for (const k of ['u', 'v', 'u0', 'v0', 'p', 'div', 'curl', 'cnt'] as const) this[k] = new Float32Array(N);
  }

  private at(x: number, y: number) {
    const { W, H } = this;
    if (this.wrap) {
      x = ((x % W) + W) % W;
      y = ((y % H) + H) % H;
    } else {
      x = x < 0 ? 0 : x >= W ? W - 1 : x;
      y = y < 0 ? 0 : y >= H ? H - 1 : y;
    }
    return y * W + x;
  }

  // Bilinear, in cell units (cell centres at whole numbers).
  private lerp(f: Float32Array, x: number, y: number) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const sx = x - ix;
    const sy = y - iy;
    const a = f[this.at(ix, iy)];
    const b = f[this.at(ix + 1, iy)];
    const c = f[this.at(ix, iy + 1)];
    const d = f[this.at(ix + 1, iy + 1)];
    return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy;
  }

  /** The flow at a point in px (into fx, fy). */
  sample(x: number, y: number) {
    const gx = x / this.cell - 0.5;
    const gy = y / this.cell - 0.5;
    this.fx = this.lerp(this.u, gx, gy);
    this.fy = this.lerp(this.v, gx, gy);
  }

  step(P: FluidIn) {
    this.size(P.w, P.h);
    this.wrap = P.wrap;
    const { W, H, u, v, u0, v0, cell } = this;
    const dt = Math.min(3, P.dt);
    // The stir: a slowly turning divergence-free current, as Smoke's, that
    // the fluid then carries, bends and folds.
    const tt = P.t * P.stir;
    const [k1x, k1y, k2x, k2y] = P.k;
    const st = 0.012 * dt;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const x = (i + 0.5) * cell;
        const y = (j + 0.5) * cell;
        const c1 = Math.cos(k1x * x + k1y * y + tt);
        const c2 = 0.9 * Math.cos(k2x * x - k2y * y - tt * 0.7 + 1.3);
        const gx = c1 * k1x + c2 * k2x;
        const gy = c1 * k1y - c2 * k2y;
        const s = Math.hypot(k1x, k1y) + 1e-9;
        const o = j * W + i;
        u[o] += (gy / s) * st;
        v[o] -= (gx / s) * st;
      }
    // The finger drags the fluid along with it.
    for (const F of P.ptr) {
      if (!F.dx && !F.dy) continue;
      const r = Math.max(cell * 2, F.r) / cell;
      const cx = F.x / cell - 0.5;
      const cy = F.y / cell - 0.5;
      const R = Math.ceil(r * 2);
      const k = 0.35 * (F.k ?? 1);
      for (let j = Math.floor(cy - R); j <= Math.ceil(cy + R); j++)
        for (let i = Math.floor(cx - R); i <= Math.ceil(cx + R); i++) {
          if (!this.wrap && (i < 0 || j < 0 || i >= W || j >= H)) continue;
          const e = Math.exp(-((i - cx) ** 2 + (j - cy) ** 2) / (r * r));
          if (e < 0.01) continue;
          const o = this.at(i, j);
          u[o] += F.dx * k * e;
          v[o] += F.dy * k * e;
        }
    }
    // A beat: a pair of swirls, turning opposite ways, somewhere new.
    if (P.kick > 0) {
      for (let q = 0; q < 2; q++) {
        const cx = random() * W;
        const cy = random() * H;
        const r = Math.max(3, Math.min(W, H) * 0.12);
        const turn = (q ? -1 : 1) * P.kick * 2.5;
        for (let j = Math.floor(cy - r * 2); j <= Math.ceil(cy + r * 2); j++)
          for (let i = Math.floor(cx - r * 2); i <= Math.ceil(cx + r * 2); i++) {
            if (!this.wrap && (i < 0 || j < 0 || i >= W || j >= H)) continue;
            const dx = i - cx;
            const dy = j - cy;
            const e = Math.exp(-(dx * dx + dy * dy) / (r * r));
            const o = this.at(i, j);
            u[o] += (-dy / r) * turn * e;
            v[o] += (dx / r) * turn * e;
          }
      }
    }
    // The particles push back (as fluidgl.ts): add up each cell's speeds, then draw the cell towards their average.
    const Q = P.push;
    if (Q && Q.k > 0) {
      const { u0, v0, cnt } = this;
      u0.fill(0);
      v0.fill(0);
      cnt.fill(0);
      for (let i = 0; i < Q.n; i++) {
        if (Q.dead[i]) continue;
        const ci = Math.floor(Q.px[i] / cell);
        const cj = Math.floor(Q.py[i] / cell);
        if (ci < 0 || cj < 0 || ci >= W || cj >= H) continue;
        const o = cj * W + ci;
        u0[o] += Q.vx[i];
        v0[o] += Q.vy[i];
        cnt[o]++;
      }
      const k = Q.k * 0.15;
      for (let o = 0; o < W * H; o++) {
        const c = cnt[o];
        if (c <= 0) continue;
        const f = Math.min(1, c * k);
        u[o] += (u0[o] / c - u[o]) * f;
        v[o] += (v0[o] / c - v[o]) * f;
      }
    }
    this.confine(0.25 * dt);
    // Carried along by itself (in cells a frame: px a frame / cell).
    u0.set(u);
    v0.set(v);
    const back = dt / cell;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const o = j * W + i;
        const x = i - u0[o] * back;
        const y = j - v0[o] * back;
        u[o] = this.lerp(u0, x, y);
        v[o] = this.lerp(v0, x, y);
      }
    this.project();
    // A little viscosity, so a push dies away over a few seconds.
    const keep = Math.pow(0.992, dt);
    for (let o = 0; o < W * H; o++) {
      u[o] *= keep;
      v[o] *= keep;
    }
    this.gen++;
  }

  // Vorticity confinement: feeds the small swirls the grid would smear out.
  private confine(eps: number) {
    const { W, H, u, v, curl } = this;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++)
        curl[j * W + i] = (v[this.at(i + 1, j)] - v[this.at(i - 1, j)] - u[this.at(i, j + 1)] + u[this.at(i, j - 1)]) * 0.5;
    for (let j = 1; j < H - 1; j++)
      for (let i = 1; i < W - 1; i++) {
        const o = j * W + i;
        const nx = (Math.abs(curl[o + 1]) - Math.abs(curl[o - 1])) * 0.5;
        const ny = (Math.abs(curl[o + W]) - Math.abs(curl[o - W])) * 0.5;
        const l = Math.hypot(nx, ny) + 1e-5;
        u[o] += (ny / l) * curl[o] * eps;
        v[o] -= (nx / l) * curl[o] * eps;
      }
  }

  // Make it incompressible: what flows into a cell flows out.
  private project() {
    const { W, H, u, v, p, div } = this;
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const o = j * W + i;
        // Walls: no flow through the screen's edges.
        if (!this.wrap && (i === 0 || j === 0 || i === W - 1 || j === H - 1)) {
          if (i === 0 || i === W - 1) u[o] = 0;
          if (j === 0 || j === H - 1) v[o] = 0;
        }
      }
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const o = j * W + i;
        div[o] = -0.5 * (u[this.at(i + 1, j)] - u[this.at(i - 1, j)] + v[this.at(i, j + 1)] - v[this.at(i, j - 1)]);
        p[o] = 0;
      }
    for (let k = 0; k < ITER; k++)
      for (let j = 0; j < H; j++)
        for (let i = 0; i < W; i++) {
          const o = j * W + i;
          p[o] = (div[o] + p[this.at(i - 1, j)] + p[this.at(i + 1, j)] + p[this.at(i, j - 1)] + p[this.at(i, j + 1)]) / 4;
        }
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++) {
        const o = j * W + i;
        u[o] -= 0.5 * (p[this.at(i + 1, j)] - p[this.at(i - 1, j)]);
        v[o] -= 0.5 * (p[this.at(i, j + 1)] - p[this.at(i, j - 1)]);
      }
  }
}
