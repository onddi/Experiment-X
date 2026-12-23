// Hair & cloth for the Character: strands (long hair, a ponytail, pigtails,
// ribbons, tassel earrings) and cloth sheets (a cape, a veil) that hang from
// your head and shoulders and swing as you move. Verlet points on the CPU, in
// screen pixels, a few hundred in all: well under a millisecond a frame.
// Pieces hang behind you (drawn under what's already there) except the
// earrings, so they never cut through your face or body on screen.

export const HAIR_PIECES: [string, string][] = [
  ['hair', 'Flowing hair'],
  ['ponytail', 'Ponytail'],
  ['pigtails', 'Pigtails'],
  ['ribbons', 'Ribbons'],
  ['tassels', 'Tassel earrings'],
  ['cape', 'Cape'],
  ['veil', 'Flowing veil'],
];

// Where the head is on screen: its centre, the unit vector up the face
// (chin to forehead, screen y down) and the face's length in pixels. The
// head's own frame has x across, y up, in face lengths, the face at y -0.5..0.5.
export type HairFrame = { cx: number; cy: number; ux: number; uy: number; L: number; sh?: [[number, number], [number, number]] };
export type HairOpts = { pieces: string[]; length: number; stiff: number; gravity: number; wind: number };

type Strand = {
  kind: string;
  root: [number, number]; // in the head's frame
  dir: [number, number]; // its rest direction at the root, in the head's frame
  n: number; // points, root included
  seg: number; // segment length, face lengths
  width: number; // at the root, face lengths
  front: boolean;
  phase: number;
};
type Cloth = { kind: 'cape' | 'veil'; cols: number; rows: number; seg: number; flare: number };

// Strand points and cloth points live in flat arrays: x, y now and before.
class Points {
  x: Float32Array;
  y: Float32Array;
  px: Float32Array;
  py: Float32Array;
  constructor(n: number) {
    this.x = new Float32Array(n);
    this.y = new Float32Array(n);
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
  }
}

// How much of a constraint's correction is taken out of a point's speed.
const KEEP = 0.7;
const SKULL_C: [number, number] = [0, 0.1];
const SKULL_R: [number, number] = [0.58, 0.74];

function strandsFor(kind: string, length: number): Strand[] {
  const out: Strand[] = [];
  const add = (s: Omit<Strand, 'phase'>) => out.push({ ...s, phase: out.length * 1.7 + kind.length });
  if (kind === 'hair') {
    // A curtain from temple to temple over the crown, parted at the middle:
    // each strand starts along the scalp, down toward its side.
    const N = 24;
    for (let k = 0; k < N; k++) {
      const t = Math.PI * (0.04 + (0.92 * k) / (N - 1));
      const c = Math.cos(t), s = Math.sin(t);
      const side = k < N / 2 ? 1 : -1;
      const tan: [number, number] = [side * s * 0.9 + c * 0.25, -side * c * 0.9 + s * 0.25];
      add({ kind, root: [SKULL_C[0] + c * SKULL_R[0], SKULL_C[1] + s * SKULL_R[1]], dir: tan, n: 10, seg: (2.2 * length) / 9, width: 0.15, front: true });
    }
  } else if (kind === 'ponytail') {
    add({ kind, root: [0, 0.8], dir: [0.3, 1], n: 10, seg: (1.3 * length) / 9, width: 0.26, front: true });
  } else if (kind === 'pigtails') {
    for (const s of [-1, 1]) add({ kind, root: [s * 0.5, 0.45], dir: [s, 0.35], n: 8, seg: (1.0 * length) / 7, width: 0.2, front: true });
  } else if (kind === 'ribbons') {
    for (const [x, y] of [[-0.42, 0.6], [-0.3, 0.7], [0.3, 0.7], [0.42, 0.6]]) add({ kind, root: [x, y], dir: [Math.sign(x) * 0.8, -0.2], n: 12, seg: (1.9 * length) / 11, width: 0.07, front: true });
  } else if (kind === 'tassels') {
    for (const s of [-1, 1]) add({ kind, root: [s * 0.47, -0.2], dir: [0, -1], n: 5, seg: (0.42 * Math.sqrt(length)) / 4, width: 0.03, front: true });
  }
  return out;
}

export class HairRig {
  private strands: Strand[] = [];
  private sp = new Points(0); // strand points, strand by strand
  private starts: number[] = [];
  private cloths: Cloth[] = [];
  private cp: Points[] = [];
  private sig = '';
  private live = false;
  private lastL = 0;
  private gust = 0;
  private gustDir = 1;
  private prev: HairFrame | null = null;
  moved = 0; // how far the fastest point moved last step, pixels

  // Builds (or rebuilds) the pieces when the choice or length changes.
  private build(o: HairOpts) {
    const sig = `${o.pieces.join(',')}|${o.length.toFixed(2)}`;
    if (sig === this.sig) return;
    this.sig = sig;
    this.live = false;
    this.strands = o.pieces.flatMap((k) => strandsFor(k, o.length));
    this.starts = [];
    let n = 0;
    for (const s of this.strands) this.starts.push(n), (n += s.n);
    this.sp = new Points(n);
    this.cloths = [];
    if (o.pieces.includes('cape')) this.cloths.push({ kind: 'cape', cols: 11, rows: 12, seg: (2.4 * o.length) / 11, flare: 1.9 });
    if (o.pieces.includes('veil')) this.cloths.push({ kind: 'veil', cols: 13, rows: 12, seg: (2.4 * o.length) / 11, flare: 1.7 });
    this.cp = this.cloths.map((c) => new Points(c.cols * c.rows));
  }

  // A beat: a gust of wind, from a side that flips now and then.
  gustNow(strength: number) {
    this.gust = Math.max(this.gust, strength);
    if (Math.random() < 0.3) this.gustDir = -this.gustDir;
  }

  // Head frame → screen.
  private at(f: HairFrame, x: number, y: number): [number, number] {
    const rx = -f.uy, ry = f.ux;
    return [f.cx + (rx * x + f.ux * y) * f.L, f.cy + (ry * x + f.uy * y) * f.L];
  }
  private vec(f: HairFrame, x: number, y: number): [number, number] {
    return [-f.uy * x + f.ux * y, f.ux * x + f.uy * y];
  }
  // Where the cloth's top row is pinned, column c of cols.
  private clothPin(f: HairFrame, c: Cloth, k: number): [number, number] {
    const t = k / (c.cols - 1);
    if (c.kind === 'veil') {
      // Over the crown, from below one ear to below the other.
      const a = Math.PI * (-0.12 + 1.24 * t);
      return this.at(f, SKULL_C[0] + Math.cos(a) * SKULL_R[0] * 1.06, SKULL_C[1] + Math.sin(a) * SKULL_R[1] * 1.06);
    }
    // Shoulder to shoulder, rising to the back of the neck between them.
    const [a, b] = this.shoulders(f);
    const u = -0.08 + t * 1.16; // a little past each shoulder
    const x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u;
    const lift = Math.sin(Math.PI * t) * 0.35 * f.L;
    return [x + f.ux * lift, y + f.uy * lift];
  }
  private shoulders(f: HairFrame): [[number, number], [number, number]] {
    if (f.sh) return f.sh[0][0] < f.sh[1][0] ? [f.sh[0], f.sh[1]] : [f.sh[1], f.sh[0]];
    const a = this.at(f, -1.0, -1.3), b = this.at(f, 1.0, -1.3);
    return a[0] < b[0] ? [a, b] : [b, a];
  }

  // Lays every piece out at rest round the head.
  private place(f: HairFrame) {
    const P = this.sp;
    this.strands.forEach((s, i) => {
      const o = this.starts[i];
      const r = this.at(f, s.root[0], s.root[1]);
      const d = this.vec(f, s.dir[0], s.dir[1]);
      const dl = Math.hypot(d[0], d[1]) || 1;
      for (let k = 0; k < s.n; k++) {
        // Out from the root, then down.
        const out = Math.min(k, 2) * s.seg * f.L, down = Math.max(0, k - 2) * s.seg * f.L;
        P.x[o + k] = P.px[o + k] = r[0] + (d[0] / dl) * out;
        P.y[o + k] = P.py[o + k] = r[1] + (d[1] / dl) * out + down;
      }
    });
    this.cloths.forEach((c, ci) => {
      const Q = this.cp[ci];
      for (let k = 0; k < c.cols; k++) {
        const [x, y] = this.clothPin(f, c, k);
        for (let r = 0; r < c.rows; r++) {
          const i = r * c.cols + k;
          Q.x[i] = Q.px[i] = x;
          Q.y[i] = Q.py[i] = y + r * c.seg * f.L;
        }
      }
    });
    this.live = true;
    this.lastL = f.L;
    this.prev = f;
  }

  // Advances the pieces by dt seconds (steps of about 1/120 s, at most 4) with
  // the head where f says. Returns true when anything visibly moved.
  step(f: HairFrame, o: HairOpts, dt: number, time: number): boolean {
    this.build(o);
    if (!this.strands.length && !this.cloths.length) return false;
    // Lost and found again, or jumped across the screen: start at rest.
    if (!this.live || Math.abs(f.L - this.lastL) > this.lastL * 0.5) this.place(f);
    else if (this.strands.length) {
      const r0 = this.at(f, this.strands[0].root[0], this.strands[0].root[1]);
      if (Math.hypot(r0[0] - this.sp.x[0], r0[1] - this.sp.y[0]) > f.L * 2) this.place(f);
    }
    this.lastL = f.L;
    // Steps of about 1/120 s; the head's move since last frame is spread over
    // them, so a slow frame doesn't yank the roots in one jump.
    const T = Math.min(0.1, Math.max(0, dt));
    const n = Math.max(1, Math.min(4, Math.ceil(T * 120)));
    const f0 = this.prev ?? f;
    let moved = 0;
    for (let i = 1; i <= n; i++) {
      moved = Math.max(moved, this.sub(lerpFrame(f0, f, i / n), o, T / n, time));
      this.gust *= Math.exp((-T / n) * 3);
    }
    this.prev = f;
    this.moved = moved;
    return moved > 0.15;
  }

  private sub(f: HairFrame, o: HairOpts, h: number, time: number): number {
    const L = f.L;
    const grav = o.gravity * 38 * L;
    const windBase = o.wind * 16 * L;
    const gust = this.gust * 28 * L * this.gustDir;
    const damp = Math.pow(0.985, h * 120);
    let moved = 0;
    // Wind across the screen, its strength wandering, a little different per point.
    const wind = (ph: number, drag: number) => (windBase * (0.55 + 0.45 * Math.sin(time * 1.3 + ph) * Math.sin(time * 0.37 + ph * 0.5)) + gust) * drag;
    const P = this.sp;
    const verlet = (Q: Points, i: number, ax: number, ay: number) => {
      const vx = (Q.x[i] - Q.px[i]) * damp, vy = (Q.y[i] - Q.py[i]) * damp;
      Q.px[i] = Q.x[i];
      Q.py[i] = Q.y[i];
      Q.x[i] += vx + ax * h * h;
      Q.y[i] += vy + ay * h * h;
      moved = Math.max(moved, Math.abs(vx) + Math.abs(vy));
    };
    // Strands.
    const down = this.vec(f, 0, -1);
    this.strands.forEach((s, si) => {
      const o0 = this.starts[si];
      const drag = s.kind === 'ribbons' ? 1.6 : s.kind === 'tassels' ? 0.5 : 1;
      for (let k = 1; k < s.n; k++) verlet(P, o0 + k, wind(s.phase + k * 0.4, drag), grav);
      const r = this.at(f, s.root[0], s.root[1]);
      P.x[o0] = P.px[o0] = r[0];
      P.y[o0] = P.py[o0] = r[1];
      const d0 = this.vec(f, s.dir[0], s.dir[1]);
      const dl = Math.hypot(d0[0], d0[1]) || 1;
      const seg = s.seg * L;
      // Stiffness: each segment pulled toward the strand's styled shape (out
      // from the root, curving down the head), stronger near the root.
      const stiff = o.stiff * (s.kind === 'ribbons' ? 0.4 : s.kind === 'tassels' ? 0.15 : 1);
      for (let k = 1; k < s.n; k++) {
          const a = o0 + k - 1, b = o0 + k;
          const bendTo = Math.min(1, (k - 1) / 3);
          let tx = (d0[0] / dl) * (1 - bendTo) + down[0] * bendTo, ty = (d0[1] / dl) * (1 - bendTo) + down[1] * bendTo;
          const tl = Math.hypot(tx, ty) || 1;
          tx /= tl;
          ty /= tl;
          const w = stiff * (0.35 / (1 + k * 0.3));
          const bx0 = P.x[b], by0 = P.y[b];
          P.x[b] += (P.x[a] + tx * seg - P.x[b]) * w;
          P.y[b] += (P.y[a] + ty * seg - P.y[b]) * w;
          // Keep the length.
          const dx = P.x[b] - P.x[a], dy = P.y[b] - P.y[a];
          const l = Math.hypot(dx, dy) || 1e-6;
          P.x[b] = P.x[a] + (dx / l) * seg;
          P.y[b] = P.y[a] + (dy / l) * seg;
          if (s.kind !== 'tassels') this.offSkull(f, P, b);
          // Most of the correction isn't kept as speed, so strands don't whip into zigzags.
          P.px[b] += (P.x[b] - bx0) * KEEP;
          P.py[b] += (P.y[b] - by0) * KEEP;
      }
    });
    // Cloth.
    this.cloths.forEach((c, ci) => {
      const Q = this.cp[ci];
      const seg = c.seg * L;
      for (let r = 1; r < c.rows; r++) for (let k = 0; k < c.cols; k++) verlet(Q, r * c.cols + k, wind(k * 0.5 + r * 0.3, 0.8 + (r / c.rows) * 0.6), grav);
      for (let k = 0; k < c.cols; k++) {
        const [x, y] = this.clothPin(f, c, k);
        Q.x[k] = Q.px[k] = x;
        Q.y[k] = Q.py[k] = y;
      }
      // Across: each row as wide as the pinned top, flaring wider as it falls.
      const top = clothTop(Q, c);
      const sx = Q.x.slice(), sy = Q.y.slice();
      for (let it = 0; it < 4; it++) {
        for (let r = 1; r < c.rows; r++) {
          const across = top * (1 + ((c.flare - 1) * r) / (c.rows - 1));
          for (let k = 0; k < c.cols; k++) {
            const i = r * c.cols + k;
            const pin = r === 1;
            stick(Q, i - c.cols, i, seg, 1, false, pin);
            if (k > 0) stick(Q, i - 1, i, across, 1, false, false);
            if (k > 0) stick(Q, i - c.cols - 1, i, Math.hypot(across, seg), 0.3, true, pin);
            if (k < c.cols - 1) stick(Q, i - c.cols + 1, i, Math.hypot(across, seg), 0.3, true, pin);
          }
        }
      }
      for (let i = c.cols; i < Q.x.length; i++) (Q.px[i] += (Q.x[i] - sx[i]) * KEEP), (Q.py[i] += (Q.y[i] - sy[i]) * KEEP);
    });
    return moved;
  }

  // Out of the skull's outline (an ellipse in the head's frame).
  private offSkull(f: HairFrame, Q: Points, i: number) {
    const rx = -f.uy, ry = f.ux;
    const dx = Q.x[i] - f.cx, dy = Q.y[i] - f.cy;
    const x = (dx * rx + dy * ry) / f.L - SKULL_C[0], y = (dx * f.ux + dy * f.uy) / f.L - SKULL_C[1];
    if (y < -0.2) return; // below the ears hair may fall in front of the jaw line's back
    const e = (x / SKULL_R[0]) ** 2 + (y / SKULL_R[1]) ** 2;
    if (e >= 1) return;
    const s = 1 / Math.sqrt(e || 1e-6);
    const nx = SKULL_C[0] + x * s, ny = SKULL_C[1] + y * s;
    Q.x[i] = f.cx + (rx * nx + f.ux * ny) * f.L;
    Q.y[i] = f.cy + (ry * nx + f.uy * ny) * f.L;
  }

  // Draws the pieces: layer 'back' under what's on g already, 'front' over it.
  // solid: one flat colour (the obstacle grid); else shaded and textured.
  draw(g: CanvasRenderingContext2D, f: HairFrame, layer: 'back' | 'front', solid: boolean) {
    if (!this.live) return;
    const L = f.L;
    g.save();
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = g.fillStyle;
    if (layer === 'back') g.globalCompositeOperation = 'destination-over';
    const P = this.sp;
    // destination-over paints under, so the last drawn ends up lowest: shade first, then the colour.
    const pts = (si: number) => {
      const o = this.starts[si], s = this.strands[si];
      const out: [number, number][] = [];
      for (let k = 0; k < s.n; k++) out.push([P.x[o + k], P.y[o + k]]);
      return out;
    };
    const smooth = (p: [number, number][]) => {
      g.beginPath();
      g.moveTo(p[0][0], p[0][1]);
      for (let k = 1; k < p.length - 1; k++) g.quadraticCurveTo(p[k][0], p[k][1], (p[k][0] + p[k + 1][0]) / 2, (p[k][1] + p[k + 1][1]) / 2);
      g.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
    };
    // A strand as a band that tapers from w0 to w1.
    const band = (p: [number, number][], w0: number, w1: number, twist = 0) => {
      const left: [number, number][] = [], right: [number, number][] = [];
      for (let k = 0; k < p.length; k++) {
        const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)];
        let nx = -(b[1] - a[1]), ny = b[0] - a[0];
        const l = Math.hypot(nx, ny) || 1;
        nx /= l;
        ny /= l;
        const t = k / (p.length - 1);
        let wd = (w0 + (w1 - w0) * t) / 2;
        if (twist) wd *= 0.25 + 0.75 * Math.abs(Math.cos(t * twist));
        left.push([p[k][0] + nx * wd, p[k][1] + ny * wd]);
        right.push([p[k][0] - nx * wd, p[k][1] - ny * wd]);
      }
      g.beginPath();
      g.moveTo(left[0][0], left[0][1]);
      for (const q of left) g.lineTo(q[0], q[1]);
      for (let k = right.length - 1; k >= 0; k--) g.lineTo(right[k][0], right[k][1]);
      g.closePath();
      g.fill();
    };
    const mine = this.strands.map((s, i) => [s, i] as const).filter(([s]) => s.front === (layer === 'front'));
    // Hair is the Character's colour a shade darker, with a dark edge and
    // light strands along it, so it reads over a body of the same colour.
    const hairShade = (p: [number, number][], s: Strand) => {
      if (solid) return;
      const fill = g.fillStyle;
      g.fillStyle = 'rgba(0,0,0,0.38)';
      g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.5)';
      g.lineWidth = Math.max(1, L * 0.007);
      g.stroke();
      if (s.kind !== 'ribbons') {
        g.strokeStyle = 'rgba(255,255,255,0.28)';
        for (const off of [-0.25, 0.15]) {
          const q = p.map(([x, y], k) => {
            const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)];
            const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            const wd = s.width * L * (1 - 0.65 * (k / (p.length - 1))) * off;
            return [x - ((b[1] - a[1]) / l) * wd, y + ((b[0] - a[0]) / l) * wd] as [number, number];
          });
          smooth(q.slice(0, -1));
          g.stroke();
        }
      }
      g.fillStyle = fill;
      g.strokeStyle = fill;
    };
    for (const [s, i] of mine) {
      const p = pts(i);
      if (s.kind === 'tassels') {
        // A chain, a bead and a fan of threads.
        g.lineWidth = Math.max(1.5, L * 0.018);
        smooth(p);
        g.stroke();
        const e = p[p.length - 1], q = p[p.length - 2];
        const ang = Math.atan2(e[1] - q[1], e[0] - q[0]);
        g.beginPath();
        g.arc(e[0], e[1], L * 0.045, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = Math.max(1, L * 0.012);
        g.beginPath();
        for (let k = -3; k <= 3; k++) {
          const a = ang + k * 0.09;
          g.moveTo(e[0], e[1]);
          g.lineTo(e[0] + Math.cos(a) * L * 0.2, e[1] + Math.sin(a) * L * 0.2);
        }
        g.stroke();
        if (!solid) {
          // A dark rim, so the bead shows over hair of the same colour.
          g.strokeStyle = 'rgba(0,0,0,0.4)';
          g.lineWidth = Math.max(1, L * 0.008);
          g.beginPath();
          g.arc(e[0], e[1], L * 0.045, 0, Math.PI * 2);
          g.stroke();
          g.strokeStyle = g.fillStyle;
          g.fillStyle = 'rgba(255,255,255,0.45)';
          g.beginPath();
          g.arc(e[0] - L * 0.012, e[1] - L * 0.012, L * 0.014, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = g.strokeStyle;
        }
        continue;
      }
      const w0 = s.width * L, w1 = s.kind === 'ribbons' ? s.width * L : s.width * L * 0.35;
      band(p, w0, w1, s.kind === 'ribbons' ? 5 + Math.sin(s.phase) * 2 : 0);
      hairShade(p, s);
    }
    // Cloth: every cell as a quad, folds shaded where a row is pushed narrower than it hangs.
    this.cloths.forEach((c, ci) => {
      // The cape hangs behind you; the sheer veil drapes over (round your face).
      if ((c.kind === 'cape') !== (layer === 'back')) return;
      const Q = this.cp[ci];
      const top = clothTop(Q, c);
      g.save();
      if (!solid && c.kind === 'veil') g.globalAlpha *= 0.72;
      const quad = (i: number) => {
        g.moveTo(Q.x[i], Q.y[i]);
        g.lineTo(Q.x[i + 1], Q.y[i + 1]);
        g.lineTo(Q.x[i + c.cols + 1], Q.y[i + c.cols + 1]);
        g.lineTo(Q.x[i + c.cols], Q.y[i + c.cols]);
        g.closePath();
      };
      // The sheer veil folds over itself, where shading would pile up dark: it stays one tone.
      if (!solid && c.kind === 'cape') {
        // Shading first (destination-over: it ends up over the colour only where both are).
        g.save();
        for (let r = 0; r < c.rows - 1; r++) {
          const across = top * (1 + ((c.flare - 1) * r) / (c.rows - 1));
          for (let k = 0; k < c.cols - 1; k++) {
            const i = r * c.cols + k;
            const wdt = (Math.hypot(Q.x[i + 1] - Q.x[i], Q.y[i + 1] - Q.y[i]) + Math.hypot(Q.x[i + c.cols + 1] - Q.x[i + c.cols], Q.y[i + c.cols + 1] - Q.y[i + c.cols])) / 2;
            const squeeze = 1 - wdt / across;
            const shade = Math.max(-0.15, Math.min(0.35, squeeze * 1.2 + (k % 2 ? 0.06 : -0.03)));
            g.fillStyle = shade > 0 ? `rgba(0,0,0,${shade.toFixed(3)})` : `rgba(255,255,255,${(-shade).toFixed(3)})`;
            g.beginPath();
            quad(i);
            g.fill();
          }
        }
        g.restore();
      }
      g.beginPath();
      for (let r = 0; r < c.rows - 1; r++) for (let k = 0; k < c.cols - 1; k++) quad(r * c.cols + k);
      g.fill();
      // Seal the cracks between quads (not on the sheer veil, where the seams would show).
      if (c.kind !== 'veil' || solid) {
        g.lineWidth = 1;
        g.stroke();
      }
      g.restore();
    });
    g.restore();
  }
}

// One distance constraint between points a and b. pinA: a is on the pinned
// top row, so b takes all of the correction. soft: pushes back only weakly,
// so cloth bunches into folds instead of staying flat.
function stick(Q: Points, a: number, b: number, len: number, k: number, soft: boolean, pinA: boolean) {
  const dx = Q.x[b] - Q.x[a], dy = Q.y[b] - Q.y[a];
  const l = Math.hypot(dx, dy) || 1e-6;
  const d = l - len;
  const m = (d / l) * k * (soft && d < 0 ? 0.15 : 1);
  const sa = pinA ? 0 : 0.5, sb = pinA ? 1 : 0.5;
  Q.x[a] += dx * m * sa;
  Q.y[a] += dy * m * sa;
  Q.x[b] -= dx * m * sb;
  Q.y[b] -= dy * m * sb;
}

// How wide a gap between columns is at the top: along the shoulders for a
// cape; for a veil, the straight span from ear to ear (it hangs as a curtain
// behind the head, not round it).
function clothTop(Q: Points, c: Cloth) {
  const n = c.cols;
  if (c.kind === 'veil') return Math.hypot(Q.x[n - 1] - Q.x[0], Q.y[n - 1] - Q.y[0]) / (n - 1);
  let l = 0;
  for (let k = 1; k < n; k++) l += Math.hypot(Q.x[k] - Q.x[k - 1], Q.y[k] - Q.y[k - 1]);
  return l / (n - 1);
}

function lerpFrame(a: HairFrame, b: HairFrame, t: number): HairFrame {
  if (t >= 1) return b;
  const m = (x: number, y: number) => x + (y - x) * t;
  let ux = m(a.ux, b.ux), uy = m(a.uy, b.uy);
  const l = Math.hypot(ux, uy) || 1;
  ux /= l;
  uy /= l;
  const f: HairFrame = { cx: m(a.cx, b.cx), cy: m(a.cy, b.cy), ux, uy, L: m(a.L, b.L) };
  if (a.sh && b.sh) f.sh = [[m(a.sh[0][0], b.sh[0][0]), m(a.sh[0][1], b.sh[0][1])], [m(a.sh[1][0], b.sh[1][0]), m(a.sh[1][1], b.sh[1][1])]];
  else if (b.sh) f.sh = b.sh;
  return f;
}
