// The sound engines (Sound › Mix › Quality › Engine): what the basses and
// leads are made of. Classic is Web Audio's own oscillators; each other engine
// swaps in its own source, shaped enough like an OscillatorNode (frequency,
// detune, start, stop, onended) for the voices in sound.ts to use either.
// - Analog: pf-vco, a band-limited (PolyBLEP) saw, square or triangle whose
//   pitch wanders a few cents, whose square breathes around 50%, and which
//   starts anywhere in its cycle; with pf-ladder, a four-pole transistor-ladder
//   low-pass saturating in every stage, for the bass filter and lead sweeps.
// - FM: two sine operators, the modulator's depth bright at the strike and
//   settling (glassy keys, bells, slap basses). Native nodes.
// - Wavetable: two waves made in code, the note morphing from one to the
//   other and swaying between them. Native nodes.
// - Acoustic: pf-string, a modelled string plucked or bowed (a waveguide) or a
//   struck bar (four inharmonic modes), as the voice suits.
// - Chip: pf-chip, raw pulse waves and a 4-bit triangle, the 8-bit console
//   sound (and the drum bus is crushed to match, in sound.ts).
// - Granular: pf-grain, each note a cloud of tiny overlapping grains, sparser
//   or denser with the field.
// - Sampler: pf-smp, one 12-bit cycle stepped through the way an old sampler
//   pitched a sound, so low notes step coarsely and grit up (and the drum bus
//   gets a light squash, in sound.ts).
// - Tape: pf-tape, oscillators through tape: a wow and flutter shared by every
//   note (it's the tape moving), saturation, and the highs rolled off.
// - Drive: two oscillators into an overdrive and a speaker cabinet's roll-off;
//   the bass gets less of it than the leads. Native nodes.
// - Vocal: a buzz through three formant filters, each note gliding from one
//   vowel to another. Native nodes.

export type Engine = 'classic' | 'analog' | 'fm' | 'wavetable' | 'acoustic' | 'chip' | 'granular' | 'sampler' | 'tape' | 'drive' | 'vocal';
/** The engines that run in an AudioWorklet (they need it loaded, and cost more). */
export const WORKLET_ENGINES: ReadonlySet<Engine> = new Set<Engine>(['analog', 'acoustic', 'chip', 'granular', 'sampler', 'tape']);

const SRC = `
const TAU = Math.PI * 2;
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
const FD = [
  { name: 'frequency', defaultValue: 440, minValue: 0, maxValue: 20000, automationRate: 'a-rate' },
  { name: 'detune', defaultValue: 0, minValue: -4800, maxValue: 4800, automationRate: 'a-rate' },
];
// A source with a start and a stop, like an OscillatorNode.
class Src extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.opt = (o && o.processorOptions) || {};
    this.level = this.opt.level ?? 1;
    this.on = 0;
    this.off = Infinity;
    this.port.onmessage = (e) => {
      const d = e.data;
      if (d.on !== undefined) this.on = d.on;
      if (d.off !== undefined) this.off = d.off;
      if (d.shape !== undefined) this.shape = d.shape;
    };
  }
  // false once stopped (and says so); otherwise renders mono into the output.
  run(outs, P, fill) {
    const out = outs[0][0];
    if (!out) return true;
    if (currentTime >= this.off) {
      this.port.postMessage('ended');
      return false;
    }
    const n = out.length, sr = sampleRate, t0 = currentTime;
    const F = P.frequency, D = P.detune;
    let i = 0;
    // Silent until its start.
    while (i < n && t0 + i / sr < this.on) out[i++] = 0;
    for (; i < n; i++) {
      const f = F.length > 1 ? F[i] : F[0];
      const dc = D.length > 1 ? D[i] : D[0];
      out[i] = fill(f * Math.pow(2, dc / 1200), sr) * this.level;
    }
    for (let c = 1; c < outs[0].length; c++) outs[0][c].set(out);
    return true;
  }
}

class Vco extends Src {
  static get parameterDescriptors() { return FD; }
  constructor(o) {
    super(o);
    this.shape = this.opt.shape || 0; // 0 saw, 1 square, 2 triangle
    this.drift = this.opt.drift ?? 3; // cents
    this.ph = Math.random();
    this.tri = 0;
    this.walk = (Math.random() * 2 - 1) * 0.5;
    this.walkV = 0;
    this.pw = 0.5;
  }
  process(_in, outs, P) {
    // The drift: a slow random walk, nudged once a block.
    this.walkV = this.walkV * 0.995 + (Math.random() * 2 - 1) * 0.0025;
    this.walk = Math.max(-1, Math.min(1, this.walk + this.walkV));
    const wob = Math.pow(2, (this.walk * this.drift) / 1200);
    this.pw = 0.5 + 0.03 * Math.sin(currentTime * 0.7 + this.walk * 3);
    return this.run(outs, P, (f, sr) => {
      const dt = Math.min(0.5, (f * wob) / sr);
      let v;
      if (this.shape === 0) v = 2 * this.ph - 1 - blep(this.ph, dt);
      else {
        let q = this.ph < this.pw ? 1 : -1;
        q += blep(this.ph, dt);
        q -= blep((this.ph + 1 - this.pw) % 1, dt);
        if (this.shape === 1) v = q;
        else {
          // Triangle: the square integrated, leaking so it never drifts off.
          this.tri = this.tri * 0.9995 + q * dt * 4;
          v = this.tri;
        }
      }
      this.ph += dt;
      if (this.ph >= 1) this.ph -= 1;
      return v;
    });
  }
}
registerProcessor('pf-vco', Vco);

// 8-bit: raw (aliasing) pulses at a console's duty cycles, and its 4-bit triangle.
const NES_TRI = [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
class Chip extends Src {
  static get parameterDescriptors() { return FD; }
  constructor(o) {
    super(o);
    this.shape = this.opt.shape || 0; // 0 12.5%, 1 25%, 2 50%, 3 triangle
    this.ph = Math.random();
  }
  process(_in, outs, P) {
    const duty = [0.125, 0.25, 0.5][this.shape] ?? 0.5;
    return this.run(outs, P, (f, sr) => {
      this.ph += f / sr;
      if (this.ph >= 1) this.ph -= 1;
      if (this.shape === 3) return NES_TRI[Math.floor(this.ph * 32) & 31] / 7.5 - 1;
      return this.ph < duty ? 0.6 : -0.6;
    });
  }
}
registerProcessor('pf-chip', Chip);

// Sampler: one cycle stored as 64 samples of 12 bits and stepped through, each
// sample held until the next (an old sampler's pitching): a step rate of 64 ×
// the note, so low notes alias into grit and high ones stay clean.
class Smp extends Src {
  static get parameterDescriptors() { return FD; }
  constructor(o) {
    super(o);
    const N = 64, sh = this.opt.shape || 0; // 0 saw, 1 square, 2 soft
    const t = new Float32Array(N);
    let pk = 0;
    for (let i = 0; i < N; i++) {
      let v = 0;
      for (let k = 1; k <= 20; k++) {
        const a = sh === 0 ? 1 / k : sh === 1 ? (k % 2 ? 1 / k : 0) : k === 1 ? 1 : k === 2 ? 0.3 : k === 3 ? 0.12 : 0;
        v += a * (1 - k / 24) * Math.sin((TAU * k * i) / N);
      }
      t[i] = v;
      pk = Math.max(pk, Math.abs(v));
    }
    for (let i = 0; i < N; i++) t[i] = Math.round((t[i] / pk) * 2047) / 2047;
    this.t = t;
    this.ph = Math.random();
    this.lp = 0;
  }
  process(_in, outs, P) {
    return this.run(outs, P, (f, sr) => {
      this.ph += f / sr;
      if (this.ph >= 1) this.ph -= 1;
      // The held sample, through the output filter's gentle edge.
      this.lp += (this.t[Math.floor(this.ph * 64)] - this.lp) * 0.5;
      return this.lp * 0.75;
    });
  }
}
registerProcessor('pf-smp', Smp);

// Tape: a band-limited wave played off tape. The wow (slow) and flutter (fast)
// are read off the clock, so every note bends together, as on a real machine;
// then the tape's saturation and its rolled-off highs.
class Tape extends Src {
  static get parameterDescriptors() { return FD; }
  constructor(o) {
    super(o);
    this.shape = this.opt.shape || 0; // 0 saw, 1 square, 2 triangle, 3 sine
    this.ph = Math.random();
    this.a = 0;
    this.b = 0;
    this.k = 1 - Math.exp((-TAU * (this.opt.cut || 6000)) / sampleRate);
  }
  process(_in, outs, P) {
    const t = currentTime;
    const wob = 1 + 0.003 * Math.sin(TAU * 0.5 * t) + 0.0012 * Math.sin(TAU * 0.17 * t + 2) + 0.0008 * Math.sin(TAU * 6.3 * t + 1);
    return this.run(outs, P, (f, sr) => {
      const dt = Math.min(0.5, (f * wob) / sr);
      const p = this.ph;
      let v;
      if (this.shape === 0) v = 2 * p - 1 - blep(p, dt);
      else if (this.shape === 1) v = (p < 0.5 ? 1 : -1) + blep(p, dt) - blep((p + 0.5) % 1, dt);
      else if (this.shape === 2) v = 1 - 4 * Math.abs(p - 0.5);
      else v = Math.sin(TAU * p);
      this.ph += dt;
      if (this.ph >= 1) this.ph -= 1;
      v = Math.tanh(v * 1.8) * 0.75;
      this.a += (v - this.a) * this.k;
      this.b += (this.a - this.b) * this.k;
      return this.b;
    });
  }
}
registerProcessor('pf-tape', Tape);

// A cloud: grains of a wave at the note's pitch, each a few cents off (now and
// then an octave up), windowed, overlapping at the density asked.
const TABLES = (() => {
  const N = 2048, mk = (h) => {
    const t = new Float32Array(N + 1);
    for (let i = 0; i <= N; i++) { let v = 0; for (const [k, a] of h) v += a * Math.sin((TAU * k * i) / N); t[i] = v; }
    return t;
  };
  return [mk([[1, 1], [2, 0.5], [3, 0.33], [4, 0.25], [5, 0.2]]), mk([[1, 1], [3, 0.33], [5, 0.2]]), mk([[1, 1]])];
})();
class Grain extends Src {
  static get parameterDescriptors() {
    return [...FD, { name: 'density', defaultValue: 40, minValue: 1, maxValue: 200, automationRate: 'k-rate' }];
  }
  constructor(o) {
    super(o);
    this.tab = TABLES[this.opt.shape ?? 0] || TABLES[0];
    this.len = this.opt.len ?? 0.07;
    this.spread = this.opt.spread ?? 12;
    this.g = [];
  }
  process(_in, outs, P) {
    const dens = P.density[0];
    const sr = sampleRate;
    const norm = 1 / Math.sqrt(Math.max(1, dens * this.len));
    const tab = this.tab, N = 2048, G = this.g;
    return this.run(outs, P, (f) => {
      if (G.length < 24 && Math.random() < dens / sr) {
        const k = Math.pow(2, ((Math.random() * 2 - 1) * this.spread) / 1200) * (Math.random() < 0.12 ? 2 : 1);
        G.push({ ph: Math.random(), k, age: 0, n: Math.max(64, this.len * sr * (0.6 + 0.8 * Math.random())), a: 0.6 + 0.4 * Math.random() });
      }
      const inc = f / sr;
      let v = 0;
      for (let j = G.length - 1; j >= 0; j--) {
        const g = G[j];
        const w = 0.5 - 0.5 * Math.cos((TAU * g.age) / g.n);
        const x = g.ph * N, i0 = x | 0;
        v += (tab[i0] + (tab[i0 + 1] - tab[i0]) * (x - i0)) * w * g.a;
        g.ph += inc * g.k;
        if (g.ph >= 1) g.ph -= Math.floor(g.ph);
        if (++g.age >= g.n) G.splice(j, 1);
      }
      return v * norm;
    });
  }
}
registerProcessor('pf-grain', Grain);

// A modelled instrument. Pluck: a burst of noise in a loop one period long,
// darkened each pass. Bow (or breath): the loop kept going by a little noise,
// held in by a soft limit. Bar: four inharmonic modes, the high ones dying first.
class Str extends Src {
  static get parameterDescriptors() { return FD; }
  constructor(o) {
    super(o);
    this.mode = this.opt.mode || 0;
    this.a = 0.2 + 0.75 * (this.opt.bright ?? 0.5);
    this.ring = this.opt.ring ?? 1.5;
    this.buf = new Float32Array(8192);
    this.w = 0;
    this.s = 0;
    this.burst = -1;
    this.gf = 0;
    this.g = 0.99;
    this.nl = 0;
    this.t = 0;
    this.ph = [Math.random(), Math.random(), Math.random(), Math.random()];
  }
  process(_in, outs, P) {
    const B = this.buf, M = 8191;
    return this.run(outs, P, (f, sr) => {
      f = Math.max(12, f);
      if (this.mode === 2) {
        const R = [1, 2.756, 5.404, 8.933], A = [1, 0.5, 0.25, 0.12];
        const tt = this.t++ / sr;
        let v = 0;
        for (let k = 0; k < 4; k++) {
          const fk = f * R[k];
          if (fk > sr * 0.45) continue;
          v += Math.sin(TAU * this.ph[k]) * A[k] * Math.exp((-tt * (1 + k * 2.5)) / this.ring);
          this.ph[k] += fk / sr;
          if (this.ph[k] >= 1) this.ph[k] -= 1;
        }
        return v * 0.6;
      }
      const L = sr / f;
      if (this.burst < 0) this.burst = Math.round(L);
      // The loop: the darkening filter's delay comes off it, so it stays in tune.
      const D = Math.max(2, Math.min(M - 2, L - (1 - this.a) / this.a));
      let r = this.w - D;
      if (r < 0) r += M + 1;
      const i0 = Math.floor(r), fr = r - i0;
      const y = B[i0 & M] + (B[(i0 + 1) & M] - B[i0 & M]) * fr;
      this.s += this.a * (y - this.s);
      const n = Math.random() * 2 - 1;
      // Loop gain: the fundamental dies away over ring (the darkening filter's
      // own loss at the note made up), the overtones faster.
      if (f !== this.gf) {
        const w = (TAU * f) / sr, b = 1 - this.a;
        this.gf = f;
        this.g = Math.pow(10, -3 / (f * this.ring)) * Math.sqrt(1 - 2 * b * Math.cos(w) + b * b) / this.a;
      }
      let x;
      if (this.mode === 1) {
        this.nl += (n - this.nl) * 0.35;
        x = Math.tanh(this.s * Math.min(0.998, this.g) + this.nl * 0.04);
      } else {
        x = this.s * Math.min(0.9999, this.g);
        if (this.burst > 0) {
          this.nl += (n - this.nl) * this.a;
          x += this.nl;
          this.burst--;
        }
      }
      B[this.w] = x;
      this.w = (this.w + 1) & M;
      return this.mode === 1 ? y * 3 : y;
    });
  }
}
registerProcessor('pf-string', Str);

class Ladder extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'frequency', defaultValue: 1000, minValue: 10, maxValue: 20000, automationRate: 'a-rate' },
      { name: 'Q', defaultValue: 0.7, minValue: 0, maxValue: 40, automationRate: 'k-rate' },
    ];
  }
  constructor(o) {
    super();
    const p = (o && o.processorOptions) || {};
    this.poles = p.poles || 4;
    this.drive = p.drive || 1;
    this.gain = p.gain ?? 1;
    this.s = [new Float64Array(4), new Float64Array(4)];
    this.off = Infinity;
    this.port.onmessage = (e) => {
      if (e.data.off !== undefined) this.off = e.data.off;
    };
  }
  process(ins, outs, P) {
    if (currentTime >= this.off) return false;
    const inp = ins[0], out = outs[0];
    if (!out.length) return true;
    const n = out[0].length, sr = sampleRate;
    const Fq = P.frequency;
    // Biquad Q to ladder feedback: 0.7 is flat, ~20 sings.
    const k = Math.min(3.9, Math.max(0, (P.Q[0] - 0.6) * 0.32));
    const tail = this.poles === 2 ? 1 : 3;
    for (let c = 0; c < out.length; c++) {
      const x = inp && inp.length ? inp[Math.min(c, inp.length - 1)] : null;
      const s = this.s[Math.min(c, 1)];
      const y = out[c];
      for (let i = 0; i < n; i++) {
        const fc = Fq.length > 1 ? Fq[i] : Fq[0];
        const g = 1 - Math.exp(-TAU * Math.min(fc, sr * 0.45) / sr);
        const xin = (x ? x[i] : 0) * this.drive;
        // Feedback from the last stage, with gain made up so the passband
        // doesn't fall away as the resonance rises.
        let u = Math.tanh(xin - k * s[tail]) * (1 + k * 0.25);
        s[0] += g * (u - Math.tanh(s[0]));
        s[1] += g * (Math.tanh(s[0]) - Math.tanh(s[1]));
        s[2] += g * (Math.tanh(s[1]) - Math.tanh(s[2]));
        s[3] += g * (Math.tanh(s[2]) - Math.tanh(s[3]));
        y[i] = (s[tail] / this.drive) * this.gain;
      }
    }
    return true;
  }
}
registerProcessor('pf-ladder', Ladder);
`;

const ready = new WeakMap<BaseAudioContext, Promise<boolean>>();
/** Load the processors once per context. Resolves false where AudioWorklet isn't available. */
export function loadEngines(ctx: BaseAudioContext): Promise<boolean> {
  let p = ready.get(ctx);
  if (!p) {
    p = (async () => {
      try {
        if (!ctx.audioWorklet) return false;
        const url = URL.createObjectURL(new Blob([SRC], { type: 'application/javascript' }));
        await ctx.audioWorklet.addModule(url);
        URL.revokeObjectURL(url);
        return true;
      } catch {
        return false;
      }
    })();
    ready.set(ctx, p);
  }
  return p;
}

/** What a voice hands its engine: when, how long, how hard, and what it is. */
export type VoiceHint = { role: 'lead' | 'bass'; t: number; dur: number; vel: number; drift?: number; sustained?: boolean; density?: number };

/** A source shaped enough like an OscillatorNode for the voices. */
export interface Osc {
  readonly frequency: AudioParam;
  readonly detune: AudioParam;
  onended: (() => void) | null;
  start(t?: number): void;
  stop(t?: number): void;
  connect<T extends AudioNode>(d: T): T;
  disconnect(): void;
}

/** A worklet source: start, stop and its end go over the port. */
export class WOsc implements Osc {
  readonly node: AudioWorkletNode;
  readonly frequency: AudioParam;
  readonly detune: AudioParam;
  onended: (() => void) | null = null;
  constructor(ctx: BaseAudioContext, name: string, opts: Record<string, number>) {
    this.node = new AudioWorkletNode(ctx, name, { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: opts });
    this.frequency = this.node.parameters.get('frequency')!;
    this.detune = this.node.parameters.get('detune')!;
    this.node.port.onmessage = () => this.onended?.();
  }
  param(name: string) {
    return this.node.parameters.get(name);
  }
  start(t = 0) {
    this.node.port.postMessage({ on: t });
  }
  stop(t = 0) {
    this.node.port.postMessage({ off: t });
  }
  connect<T extends AudioNode>(d: T): T {
    this.node.connect(d);
    return d;
  }
  disconnect() {
    this.node.disconnect();
  }
}

/** A source built from native nodes: one frequency and one detune feed them all. */
abstract class NativeOsc implements Osc {
  protected f: ConstantSourceNode;
  protected d: ConstantSourceNode;
  protected out: GainNode;
  protected srcs: AudioScheduledSourceNode[] = [];
  onended: (() => void) | null = null;
  constructor(protected ctx: BaseAudioContext, level: number) {
    this.f = ctx.createConstantSource();
    this.d = ctx.createConstantSource();
    this.d.offset.value = 0;
    this.out = ctx.createGain();
    this.out.gain.value = level;
  }
  get frequency() {
    return this.f.offset;
  }
  get detune() {
    return this.d.offset;
  }
  /** An oscillator pitched by this source (times ratio), into its own output. */
  protected osc(ratio = 1) {
    const o = this.ctx.createOscillator();
    o.frequency.value = 0;
    if (ratio === 1) this.f.connect(o.frequency);
    else {
      const r = this.ctx.createGain();
      r.gain.value = ratio;
      this.f.connect(r).connect(o.frequency);
    }
    this.d.connect(o.detune);
    this.srcs.push(o);
    return o;
  }
  start(t = 0) {
    this.f.start(t);
    this.d.start(t);
    for (const s of this.srcs) s.start(t);
    const last = this.srcs[0];
    if (last) last.onended = () => this.onended?.();
  }
  stop(t = 0) {
    this.f.stop(t);
    this.d.stop(t);
    for (const s of this.srcs) s.stop(t);
  }
  connect<T extends AudioNode>(d: T): T {
    this.out.connect(d);
    return d;
  }
  disconnect() {
    this.out.disconnect();
  }
}

// FM: [modulator ratio, index at the strike, index it settles to] per wave.
const FM: Record<string, [number, number, number]> = { sawtooth: [1, 3.5, 1.1], square: [2, 3, 0.9], triangle: [1, 1.6, 0.4], sine: [3.5, 2.2, 0.08] };
/** Two sine operators; the modulator's depth (the brightness) falls from the strike. */
export class FmOsc extends NativeOsc {
  constructor(ctx: BaseAudioContext, type: OscillatorType, h: VoiceHint) {
    super(ctx, 0.9);
    const [ratio, i0, i1] = h.role === 'bass' ? [1, 5, 1.2] : FM[type] ?? FM.sine;
    const car = this.osc();
    const mod = this.osc(ratio);
    // The modulator's depth in Hz follows the note: its frequency × ratio × index.
    const dev = ctx.createGain();
    dev.gain.value = 0;
    const ix = ctx.createGain();
    const k = ratio * (0.45 + 0.55 * Math.min(1.3, h.vel));
    const fall = h.role === 'bass' ? 0.06 : Math.max(0.05, h.dur * 0.3);
    ix.gain.setValueAtTime(i0 * k, h.t);
    ix.gain.setTargetAtTime(i1 * k, h.t + 0.005, fall);
    this.f.connect(ix).connect(dev.gain);
    mod.connect(dev).connect(car.frequency);
    car.connect(this.out);
  }
}

/** Waves made in code, per family: [the strike's, the one it morphs into]. */
const wtCache = new WeakMap<BaseAudioContext, Record<string, [PeriodicWave, PeriodicWave]>>();
function wtTables(ctx: BaseAudioContext) {
  let T = wtCache.get(ctx);
  if (!T) {
    const N = 64;
    const wave = (amp: (k: number) => number) => {
      const re = new Float32Array(N), im = new Float32Array(N);
      for (let k = 1; k < N; k++) im[k] = amp(k);
      return ctx.createPeriodicWave(re, im);
    };
    // A saw with a vowel in it, a saw combed hollow, a square's odd ones
    // pushed up, an "oo", a digital bell and a pure-ish tone.
    const vowel = (c: number, w: number) => (k: number) => (1 / k) * (1 + 3 * Math.exp(-(((k - c) / w) ** 2)));
    T = {
      sawtooth: [wave(vowel(6, 2.5)), wave((k) => (1 / k) * Math.abs(Math.sin((k * Math.PI) / 3.3)) * 1.6)],
      square: [wave((k) => (k % 2 ? (1 / k) * (1 + 2 * Math.exp(-(((k - 9) / 3) ** 2))) : 0)), wave(vowel(2, 1.2))],
      sine: [wave((k) => (k === 1 ? 1 : k === 2 ? 0.35 : k === 5 ? 0.25 : k === 9 ? 0.12 : 0)), wave((k) => (k === 1 ? 1 : k === 3 ? 0.08 : 0))],
    };
    T.triangle = T.sine;
    wtCache.set(ctx, T);
  }
  return T;
}
/** Two waves made in code; the note morphs from one into the other and sways between them. */
export class WtOsc extends NativeOsc {
  constructor(ctx: BaseAudioContext, type: OscillatorType, h: VoiceHint) {
    super(ctx, h.role === 'bass' ? 0.8 : 1);
    const [wa, wb] = wtTables(ctx)[type] ?? wtTables(ctx).sawtooth;
    const a = this.osc(), b = this.osc();
    a.setPeriodicWave(wa);
    b.setPeriodicWave(wb);
    const ga = ctx.createGain(), gb = ctx.createGain();
    const morph = Math.max(0.04, h.dur * (h.role === 'bass' ? 0.25 : 0.4));
    ga.gain.setValueAtTime(1, h.t);
    ga.gain.setTargetAtTime(0.25, h.t + 0.01, morph);
    gb.gain.setValueAtTime(0, h.t);
    gb.gain.setTargetAtTime(0.85, h.t + 0.01, morph);
    // The sway: a slow wobble back and forth between the two.
    const l = ctx.createOscillator();
    l.frequency.value = 0.4 + Math.random() * 1.6;
    const la = ctx.createGain(), lb = ctx.createGain();
    la.gain.value = -0.22;
    lb.gain.value = 0.22;
    l.connect(la).connect(ga.gain);
    l.connect(lb).connect(gb.gain);
    this.srcs.push(l);
    a.connect(ga).connect(this.out);
    b.connect(gb).connect(this.out);
  }
}

const curves = new WeakMap<BaseAudioContext, Float32Array<ArrayBuffer>>();
/** The overdrive: a soft clip, never past ±1. */
function driveCurve(ctx: BaseAudioContext) {
  let c = curves.get(ctx);
  if (!c) {
    c = new Float32Array(2049);
    for (let i = 0; i < c.length; i++) {
      const x = (i / 1024 - 1) * 3;
      c[i] = Math.tanh(x) / Math.tanh(3);
    }
    curves.set(ctx, c);
  }
  return c;
}
/** Two oscillators a few cents apart, into an overdrive and a speaker cabinet's roll-off. */
export class DriveOsc extends NativeOsc {
  constructor(ctx: BaseAudioContext, type: OscillatorType, h: VoiceHint) {
    const bass = h.role === 'bass';
    super(ctx, bass ? 0.5 : 0.45);
    const w: OscillatorType = type === 'sine' ? 'triangle' : type === 'custom' ? 'sawtooth' : type;
    const a = this.osc(), b = this.osc();
    a.type = w;
    b.type = w;
    b.detune.value = bass ? 5 : 9;
    const pre = ctx.createGain();
    // Harder notes push harder; the bass stays driven, not broken up.
    pre.gain.value = (bass ? 0.9 : 1.6) * (0.6 + 0.4 * Math.min(1.3, h.vel));
    const ws = ctx.createWaveShaper();
    ws.curve = driveCurve(ctx);
    ws.oversample = '2x';
    const cab = ctx.createBiquadFilter();
    cab.type = 'lowpass';
    cab.frequency.value = bass ? 1400 : 3400;
    cab.Q.value = 0.9;
    const cab2 = ctx.createBiquadFilter();
    cab2.type = 'lowpass';
    cab2.frequency.value = bass ? 2600 : 5500;
    cab2.Q.value = 0.5;
    a.connect(pre);
    b.connect(pre);
    pre.connect(ws).connect(cab).connect(cab2).connect(this.out);
  }
}

// Vowels: the first three formants (Hz).
const VOWEL: [number, number, number][] = [
  [800, 1150, 2900], // a
  [400, 1700, 2600], // e
  [300, 2200, 3000], // i
  [450, 800, 2830], // o
  [325, 700, 2530], // u
];
/** A buzz (a saw, and one a few cents off) through three formant filters, gliding from one vowel to another over the note. */
export class VoxOsc extends NativeOsc {
  constructor(ctx: BaseAudioContext, h: VoiceHint) {
    const bass = h.role === 'bass';
    super(ctx, bass ? 1.4 : 1.2);
    const a = this.osc(), b = this.osc();
    a.type = 'sawtooth';
    b.type = 'sawtooth';
    b.detune.value = 6;
    const src = ctx.createGain();
    src.gain.value = 0.5;
    a.connect(src);
    b.connect(src);
    // A bass sings only the dark vowels (o, u), and keeps its body underneath.
    const pick = () => (bass ? 3 + Math.floor(Math.random() * 2) : Math.floor(Math.random() * 5));
    const v0 = pick();
    let v1 = pick();
    if (v1 === v0) v1 = (v0 + (bass ? 1 : 2)) % 5 || (bass ? 3 : 0);
    const glide = Math.max(0.15, h.dur * 0.8);
    const G = [1, 0.6, 0.3];
    for (let k = 0; k < 3; k++) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 4 + k * 2;
      bp.frequency.setValueAtTime(VOWEL[v0][k], h.t);
      bp.frequency.linearRampToValueAtTime(VOWEL[v1][k], h.t + glide);
      const g = ctx.createGain();
      g.gain.value = G[k] * 1.5;
      src.connect(bp).connect(g).connect(this.out);
    }
    if (bass) {
      const body = ctx.createBiquadFilter();
      body.type = 'lowpass';
      body.frequency.value = 300;
      const bg = ctx.createGain();
      bg.gain.value = 0.6;
      src.connect(body).connect(bg).connect(this.out);
    }
  }
}

const VCO: Partial<Record<OscillatorType, number>> = { sawtooth: 0, square: 1, triangle: 2 };
const CHIP: Record<OscillatorType, number> = { sawtooth: 1, square: 2, triangle: 3, sine: 3, custom: 2 };

/** The engine's source for one oscillator of a voice, or null for Web Audio's own (Classic, or a wave the engine leaves alone). */
export function engineOsc(ctx: BaseAudioContext, e: Engine, type: OscillatorType, h: VoiceHint): Osc | null {
  switch (e) {
    case 'analog':
      return VCO[type] === undefined ? null : new WOsc(ctx, 'pf-vco', { shape: VCO[type]!, drift: h.drift ?? 3 });
    case 'fm':
      return new FmOsc(ctx, type, h);
    case 'wavetable':
      return new WtOsc(ctx, type, h);
    case 'chip':
      return new WOsc(ctx, 'pf-chip', { shape: h.role === 'bass' ? 3 : (CHIP[type] ?? 2), level: h.role === 'bass' ? 0.8 : 1 });
    case 'granular': {
      const g = new WOsc(ctx, 'pf-grain', { shape: type === 'sine' || type === 'triangle' ? 2 : type === 'square' ? 1 : 0, len: h.role === 'bass' ? 0.09 : 0.06, spread: h.role === 'bass' ? 8 : 18, level: type === 'sine' || type === 'triangle' ? 2 : type === 'square' ? 1.7 : 1.1 });
      g.param('density')!.value = h.density ?? 40;
      return g;
    }
    case 'sampler':
      return new WOsc(ctx, 'pf-smp', { shape: type === 'square' ? 1 : type === 'sine' || type === 'triangle' ? 2 : 0, level: h.role === 'bass' ? 0.9 : 1 });
    case 'tape':
      return new WOsc(ctx, 'pf-tape', { shape: type === 'square' ? 1 : type === 'triangle' ? 2 : type === 'sine' ? 3 : 0, cut: h.role === 'bass' ? 3500 : 6000, level: 1 });
    case 'drive':
      return new DriveOsc(ctx, type, h);
    case 'vocal':
      return new VoxOsc(ctx, h);
    case 'acoustic': {
      // Sine and triangle voices are struck bars; long, swelling ones bowed; the rest plucked.
      const mode = h.role === 'bass' ? 0 : type === 'sine' || type === 'triangle' ? 2 : h.sustained ? 1 : 0;
      const ring = h.role === 'bass' ? Math.max(0.8, h.dur * 1.5) : Math.max(0.4, h.dur * 1.2);
      return new WOsc(ctx, 'pf-string', { mode, ring, bright: type === 'square' ? 0.75 : type === 'sawtooth' ? 0.6 : 0.4, level: h.role === 'bass' ? 2.2 : mode === 1 ? 3 : mode === 2 ? 1.5 : type === 'square' ? 4 : 1.6 });
    }
    default:
      return null;
  }
}

/** A four- (or two-) pole ladder low-pass, shaped enough like a BiquadFilterNode. */
export class Ladder {
  readonly node: AudioWorkletNode;
  readonly frequency: AudioParam;
  readonly Q: AudioParam;
  type: BiquadFilterType = 'lowpass';
  /** gain: make-up, so a patch sits at the level it has on the Classic engine. */
  constructor(ctx: BaseAudioContext, poles: 2 | 4 = 4, drive = 1, gain = 1) {
    this.node = new AudioWorkletNode(ctx, 'pf-ladder', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { poles, drive, gain } });
    this.frequency = this.node.parameters.get('frequency')!;
    this.Q = this.node.parameters.get('Q')!;
  }
  /** Stop working (and let go of the CPU) from this time on. */
  stop(t: number) {
    this.node.port.postMessage({ off: t });
  }
  connect<T extends AudioNode>(d: T): T {
    this.node.connect(d);
    return d;
  }
  disconnect() {
    this.node.disconnect();
  }
}
