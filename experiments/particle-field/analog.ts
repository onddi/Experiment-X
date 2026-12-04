// The Analog engine (Sound › Mix › Engine): oscillators and a filter that
// behave like analog circuits instead of Web Audio's perfect ones. Two
// AudioWorklet processors:
// - pf-vco: a saw, square or triangle, band-limited (PolyBLEP), whose pitch
//   wanders a little (a slow random walk plus a touch of jitter), whose square
//   breathes around 50%, and which starts at a random point in its cycle.
// - pf-ladder: a four-pole transistor-ladder low-pass (the Moog shape), with
//   saturation in every stage, so it thickens when driven and sings near
//   self-oscillation instead of whistling cleanly like a biquad.
// Both are drop-ins: Vco looks enough like an OscillatorNode, Ladder like a
// low-pass BiquadFilterNode, for the voices in sound.ts to use either.

const SRC = `
const TAU = Math.PI * 2;
function blep(t, dt) {
  if (t < dt) { t /= dt; return t + t - t * t - 1; }
  if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
  return 0;
}
class Vco extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'frequency', defaultValue: 440, minValue: 0, maxValue: 20000, automationRate: 'a-rate' },
      { name: 'detune', defaultValue: 0, minValue: -4800, maxValue: 4800, automationRate: 'a-rate' },
    ];
  }
  constructor(o) {
    super();
    const p = (o && o.processorOptions) || {};
    this.shape = p.shape || 0; // 0 saw, 1 square, 2 triangle
    this.drift = p.drift ?? 3; // cents
    this.ph = Math.random();
    this.tri = 0;
    this.walk = (Math.random() * 2 - 1) * 0.5;
    this.walkV = 0;
    this.pw = 0.5;
    this.on = 0;
    this.off = Infinity;
    this.port.onmessage = (e) => {
      const d = e.data;
      if (d.on !== undefined) this.on = d.on;
      if (d.off !== undefined) this.off = d.off;
      if (d.shape !== undefined) this.shape = d.shape;
    };
  }
  process(_in, outs, P) {
    const out = outs[0][0];
    if (!out) return true;
    const n = out.length;
    const t0 = currentTime, sr = sampleRate;
    if (t0 >= this.off) {
      this.port.postMessage('ended');
      return false;
    }
    const F = P.frequency, D = P.detune;
    // The drift: a slow random walk, nudged once a block.
    this.walkV = this.walkV * 0.995 + (Math.random() * 2 - 1) * 0.0025;
    this.walk = Math.max(-1, Math.min(1, this.walk + this.walkV));
    const wob = this.walk * this.drift;
    this.pw = 0.5 + 0.03 * Math.sin(t0 * 0.7 + this.walk * 3);
    for (let i = 0; i < n; i++) {
      const t = t0 + i / sr;
      if (t < this.on) { out[i] = 0; continue; }
      const f = F.length > 1 ? F[i] : F[0];
      const dc = (D.length > 1 ? D[i] : D[0]) + wob;
      const dt = Math.min(0.5, (f * Math.pow(2, dc / 1200)) / sr);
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
      out[i] = v;
      this.ph += dt;
      if (this.ph >= 1) this.ph -= 1;
    }
    for (let c = 1; c < outs[0].length; c++) outs[0][c].set(out);
    return true;
  }
}
registerProcessor('pf-vco', Vco);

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
export function loadAnalog(ctx: BaseAudioContext): Promise<boolean> {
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

const SHAPES: Partial<Record<OscillatorType, number>> = { sawtooth: 0, square: 1, triangle: 2 };
/** Which oscillator types the Analog engine plays (sine stays a plain sine). */
export const analogShape = (t: OscillatorType) => SHAPES[t] !== undefined;

/** An analog oscillator, shaped enough like an OscillatorNode for the voices. */
export class Vco {
  readonly node: AudioWorkletNode;
  readonly frequency: AudioParam;
  readonly detune: AudioParam;
  onended: (() => void) | null = null;
  constructor(ctx: BaseAudioContext, type: OscillatorType, drift = 3) {
    this.node = new AudioWorkletNode(ctx, 'pf-vco', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1], processorOptions: { shape: SHAPES[type] ?? 0, drift } });
    this.frequency = this.node.parameters.get('frequency')!;
    this.detune = this.node.parameters.get('detune')!;
    this.node.port.onmessage = () => this.onended?.();
  }
  set type(t: OscillatorType) {
    this.node.port.postMessage({ shape: SHAPES[t] ?? 0 });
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
