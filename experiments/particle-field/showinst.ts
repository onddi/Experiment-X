// Show the instruments (Sound › Reactions › Show the instruments): the
// particles themselves show what plays, nothing is drawn over the field.
// In the particles: the picture's lit parts (the particles) brighten where a
// sound played, in the GPU looks pass (gpufx.ts).
// - Notes: each note lights the particles where it played, in its note's colour.
// - Kick: a ring ripples out from the crowd that played it (a snare, a smaller one).
// - Bass: a band low on the screen glows while a bass note rings, higher for higher notes.
// - Pad: the whole field breathes with the pad, tinted by the chord.
// Paint: the same sounds leave their colours on the particles, fading over a
//   few seconds, so the field becomes a picture of what played where.
// Size: the same sounds make the particles grow instead (main.ts updateSizes,
//   webgl.ts): round a note, along the bass band, all of them on a kick.
// Sections: the particles are split into a crowd per instrument (notes, drums,
//   bass, pad), and each crowd swells while its instrument plays.
// Shapes: the field is held in the chord's figure (main.ts and gpusim.ts):
// - Plate: a Chladni pattern, as sand on a ringing plate gathers on the still
//   lines; each chord rings another pattern, the pad rings it harder.
// - Scope: the figure an oscilloscope draws with two notes against each other;
//   its shape is the chord's interval.
// Experimental, Scan trace: the scanline's notes stay lit a while, so the screen builds a score.
import type { SoundEvent } from './sound.ts';

export const SHOW_PTS = 40;
export const SHOW_RINGS = 4;
export const SCOPE_PTS = 32;

export type ShowMode = 'light' | 'paint' | 'size' | 'sections';
export type ShowOpts = { mode: ShowMode; amt: number; notes: boolean; kick: boolean; bass: boolean; pad: boolean; trace: boolean };
/** What the looks pass draws this frame (uv: 0..1, y up; sizes as a share of the height). */
export type ShowFx = {
  /** How the looks pass shows it: 0 light, 1 paint. */
  mode: number;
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
  /** Sections: how loud each crowd's instrument is now (notes, drums, bass, pad). */
  sec: [number, number, number, number];
  /** Size: the kick's swell, 0..1. */
  pulse: number;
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
  private padSwell = 0;
  private chord = -1;
  private padC: [number, number, number] = [1, 1, 1];
  private sec: [number, number, number, number] = [0, 0, 0, 0];
  private pulse = 0;
  private out: ShowFx = { mode: 0, sec: [0, 0, 0, 0], pulse: 0, n: 0, pts: new Float32Array(SHOW_PTS * 4), cols: new Float32Array(SHOW_PTS * 3), ringN: 0, rings: new Float32Array(SHOW_RINGS * 4), band: [0, 0, 0], bandC: [1, 1, 1], pad: [1, 1, 1, 0] };

  /** Forget everything lit (the style changed, the sound stopped). */
  clear() {
    this.spots.length = 0;
    this.rings.length = 0;
    this.bandS = this.padA = this.pulse = 0;
    this.sec = [0, 0, 0, 0];
  }

  /** Is anything still showing? */
  get busy() {
    return this.spots.length > 0 || this.rings.length > 0 || this.bandS > 0.01 || this.padA > 0.01 || this.pulse > 0.01 || this.sec.some((v) => v > 0.01);
  }

  frame(dt: number, ev: readonly SoundEvent[], o: ShowOpts, padLevel: number, chordPc: number) {
    const A = o.amt;
    const paint = o.mode === 'paint';
    const sec = this.sec;
    for (let i = 0; i < 4; i++) sec[i] *= Math.exp(-dt * 5);
    this.pulse *= Math.exp(-dt * 7);
    for (const e of ev) {
      // Every sound shows; a harder one, more.
      const k = 0.55 + 0.45 * Math.min(1, e.k * 1.5);
      if (e.kind === 'note' && e.x !== undefined && e.y !== undefined) {
        const trace = o.trace && e.layer === 'scan';
        if (o.notes) sec[0] = Math.max(sec[0], k);
        if (!o.notes && !trace) continue;
        if (this.spots.length >= SHOW_PTS) this.spots.shift();
        const len = Math.min(1, e.len ?? 0.3);
        // Paint stays on for a few seconds, a swell a little under a second, a light flash is quick.
        const life = trace ? 2.5 : paint ? 2.5 + len * 2 : o.mode === 'size' ? 0.5 + len * 0.8 : 0.3 + len * 0.45;
        this.spots.push({ x: e.x, y: e.y, r: trace ? 0.05 : paint ? 0.07 + 0.06 * k : 0.06 + 0.07 * k, s: k, age: 0, life, c: pcColour(e.pc ?? 0) });
      } else if ((e.kind === 'kick' || e.kind === 'snare') && o.kick) {
        if (this.rings.length >= SHOW_RINGS) this.rings.shift();
        const kick = e.kind === 'kick';
        sec[1] = Math.max(sec[1], k * (kick ? 1 : 0.7));
        if (kick) this.pulse = Math.max(this.pulse, k);
        this.rings.push({ x: e.x ?? 0.5, y: e.y ?? 0.5, s: k * (kick ? 1 : 0.55), age: 0, life: kick ? 0.8 : 0.45, speed: kick ? 0.75 : 0.9 });
      } else if (e.kind === 'bass' && o.bass) {
        this.bandY = 0.1 + 0.3 * (e.p ?? 0.5);
        this.bandS = Math.max(this.bandS, k);
        this.bandHold = Math.min(0.8, (e.len ?? 0.25) * 0.8);
      } else if (e.kind === 'hat' && o.kick) sec[1] = Math.max(sec[1], k * 0.35);
    }
    if (o.bass) sec[2] = Math.max(sec[2], this.bandS);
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
    // The pad: a swell on each new chord (the pad plays it), easing back to a glow while it holds.
    this.padSwell *= Math.exp(-dt * 0.9);
    if (chordPc !== this.chord) {
      if (this.chord >= 0) this.padSwell = 1;
      this.chord = chordPc;
    }
    const padOn = o.pad && padLevel > 0.01;
    const padTo = padOn ? 0.3 + 0.7 * this.padSwell : 0;
    this.padA += (padTo - this.padA) * Math.min(1, dt * (padTo > this.padA ? 8 : 3));
    if (o.pad) sec[3] = Math.max(sec[3], padOn ? this.padA : 0);

    const F = this.out;
    F.n = this.spots.length;
    this.spots.forEach((s, i) => {
      const t = s.age / s.life;
      // A quick bloom, then a fade (paint fades evenly, and spreads a little as it dries).
      const env = paint ? Math.min(1, t / 0.04) * (1 - t) : (t < 0.08 ? t / 0.08 : 1) * (1 - t) * (1 - t);
      F.pts.set([s.x, 1 - s.y, s.r * (1 + t * (paint ? 0.6 : 0.4)), s.s * env * A * (paint ? 1.8 : 3)], i * 4);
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
    F.mode = paint ? 1 : 0;
    F.sec = [sec[0], sec[1], sec[2], sec[3]];
    F.pulse = this.pulse;
    return F;
  }
}

// Scope: two notes against each other draw a Lissajous figure, its ratio the
// interval between them (a fifth is 3:2, a fourth 4:3…). Chladni: the plate's
// pattern (n, m), one per chord.
const RATIOS: [number, number][] = [[1, 1], [6, 5], [5, 4], [6, 5], [5, 4], [4, 3], [5, 3], [3, 2], [5, 3], [5, 3], [2, 1], [2, 1]];
const PLATES: [number, number][] = [[1, 2], [1, 3], [2, 3], [1, 4], [2, 5], [3, 4], [3, 5]];

/** The scope's ratio for two pitch classes (the interval between them, in semitones). */
export function scopeRatio(pcA: number, pcB: number): [number, number] {
  return RATIOS[(((pcB - pcA) % 12) + 12) % 12];
}

/** The scope figure: SCOPE_PTS points (CSS px, x then y) round it, at phase ph, its size a share of the screen. */
export function scopeFigure(out: Float32Array, w: number, h: number, ph: number, ratio: [number, number], size: number) {
  const [a, b] = ratio;
  const R = Math.min(w, h) * size;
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
