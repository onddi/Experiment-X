// Show the instruments, in the particles (Sound › Reactions › Show the
// instruments › In the particles). Nothing is drawn over the field: the
// picture's lit parts (the particles) brighten and tint where a sound played,
// in the GPU looks pass (gpufx.ts).
// - Notes: each note lights the particles where it played, in its note's colour.
// - Kick: a ring ripples out from the crowd that played it (a snare, a smaller one).
// - Bass: a band low on the screen glows while a bass note rings, higher for higher notes.
// - Pad: the whole field breathes with the pad, tinted by the chord.
// The experimental ones move the particles (in main.ts and gpusim.ts):
// - Scope: they're drawn into a figure, the way an oscilloscope draws two
//   notes against each other; its shape is the chord's interval.
// - Chladni: the pad sets them into a resonance pattern, as sand on a ringing
//   plate gathers on the still lines; each chord rings another pattern.
// - Scan trace: the scanline's notes stay lit a while, so the screen builds a score.
import type { SoundEvent } from './sound.ts';

export const SHOW_PTS = 24;
export const SHOW_RINGS = 4;
export const SCOPE_PTS = 32;

export type ShowOpts = { amt: number; notes: boolean; kick: boolean; bass: boolean; pad: boolean; trace: boolean };
/** What the looks pass draws this frame (uv: 0..1, y up; sizes as a share of the height). */
export type ShowFx = {
  /** Spots: x, y, radius, strength each; and their colours (r, g, b). */
  n: number;
  pts: Float32Array;
  cols: Float32Array;
  /** Rings: x, y, radius, strength each. */
  ringN: number;
  rings: Float32Array;
  /** The bass band: y, half-width, strength; its colour. */
  band: [number, number, number];
  bandC: [number, number, number];
  /** The pad's tint: r, g, b, amount. */
  pad: [number, number, number, number];
};

/** A colour wheel by pitch class: C red, round the fifths so neighbouring keys sit close. */
export function pcColour(pc: number): [number, number, number] {
  const h = (((pc * 7) % 12) + 12) % 12 / 12;
  const f = (n: number) => {
    const k = (n + h * 6) % 6;
    return 1 - Math.max(0, Math.min(1, Math.min(k, 4 - k)));
  };
  // Pastel enough to read as light on any palette.
  return [0.35 + 0.65 * f(5), 0.35 + 0.65 * f(3), 0.35 + 0.65 * f(1)];
}

type Spot = { x: number; y: number; r: number; s: number; age: number; life: number; c: [number, number, number] };
type Ring = { x: number; y: number; s: number; age: number; life: number; speed: number };

export class InstShow {
  private spots: Spot[] = [];
  private rings: Ring[] = [];
  private bandY = 0.15;
  private bandS = 0;
  private bandHold = 0;
  private bandC: [number, number, number] = [1, 1, 1];
  private padA = 0;
  private padC: [number, number, number] = [1, 1, 1];
  private out: ShowFx = { n: 0, pts: new Float32Array(SHOW_PTS * 4), cols: new Float32Array(SHOW_PTS * 3), ringN: 0, rings: new Float32Array(SHOW_RINGS * 4), band: [0, 0, 0], bandC: [1, 1, 1], pad: [1, 1, 1, 0] };

  /** Forget everything lit (the style changed, the sound stopped). */
  clear() {
    this.spots.length = 0;
    this.rings.length = 0;
    this.bandS = this.padA = 0;
  }

  /** Is anything still showing? */
  get busy() {
    return this.spots.length > 0 || this.rings.length > 0 || this.bandS > 0.01 || this.padA > 0.01;
  }

  frame(dt: number, ev: readonly SoundEvent[], o: ShowOpts, padLevel: number, chordPc: number) {
    const A = o.amt;
    for (const e of ev) {
      // Every sound shows; a harder one, more.
      const k = 0.55 + 0.45 * Math.min(1, e.k * 1.5);
      if (e.kind === 'note' && e.x !== undefined && e.y !== undefined) {
        const trace = o.trace && e.layer === 'scan';
        if (!o.notes && !trace) continue;
        if (this.spots.length >= SHOW_PTS) this.spots.shift();
        this.spots.push({ x: e.x, y: e.y, r: trace ? 0.03 : 0.06 + 0.07 * k, s: k * (trace ? 0.8 : 1), age: 0, life: trace ? 2.5 : 0.3 + Math.min(1, e.len ?? 0.3) * 0.45, c: pcColour(e.pc ?? 0) });
      } else if ((e.kind === 'kick' || e.kind === 'snare') && o.kick) {
        if (this.rings.length >= SHOW_RINGS) this.rings.shift();
        const kick = e.kind === 'kick';
        this.rings.push({ x: e.x ?? 0.5, y: e.y ?? 0.5, s: k * (kick ? 1 : 0.55), age: 0, life: kick ? 0.8 : 0.45, speed: kick ? 0.75 : 0.9 });
      } else if (e.kind === 'bass' && o.bass) {
        this.bandY = 0.1 + 0.3 * (e.p ?? 0.5);
        this.bandS = Math.max(this.bandS, k);
        this.bandHold = Math.min(0.8, (e.len ?? 0.25) * 0.8);
      }
    }
    const chordC = pcColour(chordPc);
    for (const s of this.spots) s.age += dt;
    this.spots = this.spots.filter((s) => s.age < s.life);
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < r.life);
    this.bandHold -= dt;
    if (!o.bass) this.bandS = 0;
    else if (this.bandHold <= 0) this.bandS *= Math.exp(-dt * 6);
    // The band and the pad take the chord's colour, easing to it.
    const ease = Math.min(1, dt * 2);
    for (let i = 0; i < 3; i++) {
      this.bandC[i] += (chordC[i] - this.bandC[i]) * ease;
      this.padC[i] += (chordC[i] - this.padC[i]) * ease;
    }
    const padTo = o.pad ? Math.min(1, padLevel * 1.6) : 0;
    this.padA += (padTo - this.padA) * Math.min(1, dt * 3);

    const F = this.out;
    F.n = this.spots.length;
    this.spots.forEach((s, i) => {
      const t = s.age / s.life;
      // A quick bloom, then a fade.
      const env = (t < 0.08 ? t / 0.08 : 1) * (1 - t) * (1 - t);
      F.pts.set([s.x, 1 - s.y, s.r * (1 + t * 0.4), s.s * env * A * 3], i * 4);
      F.cols.set(s.c, i * 3);
    });
    F.ringN = this.rings.length;
    this.rings.forEach((r, i) => {
      const t = r.age / r.life;
      F.rings.set([r.x, 1 - r.y, 0.02 + r.age * r.speed, r.s * (1 - t) * (1 - t) * A * 2.5], i * 4);
    });
    F.band = [this.bandY, 0.035 + this.bandS * 0.03, this.bandS * A * 1.5];
    F.bandC = [...this.bandC];
    F.pad = [this.padC[0], this.padC[1], this.padC[2], this.padA * A];
    return F;
  }
}

// Scope: two notes against each other draw a Lissajous figure; the chord's
// interval sets which (a fifth is 3:2, a fourth 4:3…). Chladni: the plate's
// pattern (n, m), one per chord.
const RATIOS: [number, number][] = [[1, 1], [3, 2], [4, 3], [5, 4], [5, 3], [2, 1], [6, 5]];
const PLATES: [number, number][] = [[1, 2], [1, 3], [2, 3], [1, 4], [2, 5], [3, 4], [3, 5]];

/** The scope figure this frame: SCOPE_PTS points (CSS px, x then y) round it. */
export function scopeFigure(out: Float32Array, w: number, h: number, t: number, deg: number, level: number) {
  const [a, b] = RATIOS[((deg % 7) + 7) % 7];
  const R = Math.min(w, h) * (0.26 + 0.12 * Math.min(1, level));
  // It turns slowly, like two notes a hair out of tune.
  const ph = t * 0.35;
  for (let i = 0; i < SCOPE_PTS; i++) {
    const u = (i / SCOPE_PTS) * Math.PI * 2;
    out[i * 2] = w / 2 + Math.sin(a * u + ph) * R * (w > h ? 1.25 : 1);
    out[i * 2 + 1] = h / 2 + Math.sin(b * u) * R;
  }
  return out;
}

/** The Chladni plate for this chord. */
export function plateOf(deg: number): [number, number] {
  return PLATES[((deg % 7) + 7) % 7];
}

/** Chladni: the push towards the plate's still lines, for a particle at x, y (as a share of the screen). */
export function chladniPush(X: number, Y: number, n: number, m: number): [number, number] {
  const P = Math.PI;
  const sn = Math.sin(n * P * X), sm = Math.sin(m * P * X), tn = Math.sin(n * P * Y), tm = Math.sin(m * P * Y);
  const u = sn * tm - sm * tn;
  const gx = n * P * Math.cos(n * P * X) * tm - m * P * Math.cos(m * P * X) * tn;
  const gy = m * P * sn * Math.cos(m * P * Y) - n * P * sm * Math.cos(n * P * Y);
  const g = Math.hypot(gx, gy) + 1e-3;
  return [(-u * gx) / g, (-u * gy) / g];
}
