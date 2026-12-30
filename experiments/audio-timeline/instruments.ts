// The instrument kit for the synthesised demos: punchy drums through a driven
// drum bus, a sub, a rolling filter bass, a detuned "reese" bass, a 303-style
// acid line, chord stabs into a dub delay, a dark pad, the techno kick rumble,
// and for lo-fi an FM electric piano with tape wobble, a soft lead and vinyl
// crackle, all with a shared reverb. Rendered offline.

export const midi = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export interface Studio {
  ctx: OfflineAudioContext;
  /** `rumble` sends the kick into a dark, low-passed reverb (the techno low end). */
  kick(t: number, amp?: number, rumble?: number): void;
  snare(t: number, amp?: number): void;
  clap(t: number, amp?: number): void;
  hat(t: number, amp?: number, open?: boolean, pan?: number): void;
  sub(t: number, m: number, len: number, amp?: number): void;
  /** Short filtered saw notes for a rolling bassline; `cutoff` is the filter peak. */
  bass(t: number, m: number, len: number, amp?: number, cutoff?: number): void;
  /** Two detuned saws with a moving filter: from `from` Hz to `to` Hz over the note. */
  reese(t: number, m: number, len: number, amp?: number, from?: number, to?: number): void;
  stab(t: number, notes: number[], amp?: number, cutoff?: number): void;
  pad(t: number, notes: number[], len: number, amp?: number, cutoff?: number): void;
  /** A noise sweep that rises over `len` seconds. */
  riser(t: number, len: number, amp?: number): void;
  /**
   * One 303-style acid note: a saw through a screaming resonant filter into
   * some drive. `cutoff` is the filter's resting point; the envelope (bigger on
   * an accent) opens it from there. With `slideTo` the pitch glides into that
   * note at the end, for legato slides.
   */
  acid(t: number, m: number, len: number, o: { cutoff: number; accent?: boolean; slideTo?: number; amp?: number }): void;
  /** FM electric piano chord, with a little strum and tape wobble. */
  keys(t: number, notes: number[], len: number, amp?: number, strum?: number): void;
  /** A soft, flute-like lead with vibrato on held notes. */
  lead(t: number, m: number, len: number, amp?: number): void;
  /** Vinyl crackle and hiss from `t` for `len` seconds. */
  crackle(t: number, len: number, amp?: number): void;
  /**
   * Dubstep wobble: detuned saws and a square through a resonant filter that
   * opens and closes `rate` times a second (starting closed), over a sub.
   */
  wobble(t: number, m: number, len: number, rate: number, amp?: number, lo?: number, hi?: number): void;
  /** A driven 808: a sine with a pitch punch, held for `len`, optionally gliding to `slideTo` at `slideAt` seconds in. */
  boom(t: number, m: number, len: number, o?: { amp?: number; slideTo?: number; slideAt?: number; drive?: number }): void;
  /** An FM bell. */
  bell(t: number, m: number, len: number, amp?: number): void;
  /** Organ bass: a few sine harmonics, low-passed, like a drawbar organ. */
  organ(t: number, m: number, len: number, amp?: number): void;
  /** A short rimshot click. */
  rim(t: number, amp?: number, pan?: number): void;
  /** Growl bass: driven saw and square through two moving formant filters ("oh" to "ah"), over a sub. */
  growl(t: number, m: number, len: number, o?: { amp?: number; from?: [number, number]; to?: [number, number] }): void;
}

export interface RenderOptions {
  /** Echo time of the stab delay, in seconds (default: a dotted 8th). */
  delayTime?: number;
  /** Dull the top end and narrow the low end, like a worn tape. */
  lofi?: boolean;
  /** Feedback of the stab delay (default 0.45); higher for dub. */
  delayFeedback?: number;
}

/**
 * The drum part of a rendered song, hit by hit: when each one plays (seconds
 * into the track), what it is and how hard. Another experiment can fire its
 * reactions from this instead of guessing hits from the sound.
 * Kinds: 0 kick, 1 snare / clap / rim, 2 hat, 3 cymbal (an open hat hit hard),
 * 4 bass note (sub, bass, reese, wobble, 808, organ, growl), 5 lead note
 * (lead, acid, stab, keys, bell), 6 pad chord. Notes carry their MIDI pitch
 * (the top note of a chord, the lowest of a pad) and how long they ring.
 */
export interface DrumScore {
  bpm: number;
  /** Seconds per bar (4/4). */
  bar: number;
  /** How long the score runs before it repeats (the loop or the song). */
  length: number;
  times: Float32Array;
  kinds: Uint8Array;
  amps: Float32Array;
  /** MIDI pitch, 0 for drums. */
  pitches: Uint8Array;
  /** Seconds the note is held, 0 for drums. */
  lens: Float32Array;
}

const scores = new WeakMap<AudioBuffer, DrumScore>();
/** The drum score a demo buffer was rendered from, if it was. */
export const scoreOf = (buf: AudioBuffer) => scores.get(buf);
/** Carries a score over to a buffer made from another one (e.g. a loop cut from a longer render). */
export function keepScore(from: AudioBuffer, to: AudioBuffer, length?: number) {
  const s = scores.get(from);
  if (s) scores.set(to, length ? { ...s, length } : s);
}

/**
 * Renders a song bar by bar. `build` sets up the instruments and returns a
 * function that schedules one bar; each bar's voices are created just before
 * it plays, since a graph holding every note at once renders many times slower.
 */
export async function renderBars(
  bars: number,
  barLen: number,
  tail: number,
  build: (s: Studio) => (bar: number) => void,
  opts: RenderOptions = {},
): Promise<AudioBuffer> {
  const sr = 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil((bars * barLen + tail) * sr), sr);
  // Every drum hit and note is written down as it is scheduled, for the score.
  const hits: [t: number, kind: number, amp: number, pitch: number, len: number][] = [];
  const studio = makeStudio(ctx, opts.delayTime ?? (barLen * 3) / 16, !!opts.lofi, opts.delayFeedback ?? 0.45);
  const note = (kind: number, t: number, amp: number, pitch = 0, len = 0) => hits.push([t, kind, amp, pitch, len]);
  const { kick, snare, clap, hat, rim } = studio;
  studio.kick = (t, amp = 1, rumble) => (note(0, t, amp), kick(t, amp, rumble));
  studio.snare = (t, amp = 0.8) => (note(1, t, amp), snare(t, amp));
  studio.clap = (t, amp = 0.6) => (note(1, t, amp), clap(t, amp));
  studio.rim = (t, amp = 0.25, pan) => (note(1, t, amp * 0.5), rim(t, amp, pan));
  studio.hat = (t, amp = 0.12, open = false, pan) => (note(open && amp >= 0.25 ? 3 : 2, t, amp), hat(t, amp, open, pan));
  // Notes: (t, m, len, ...) for single notes, (t, notes, ...) for chords.
  for (const k of ['sub', 'bass', 'reese', 'wobble', 'boom', 'organ', 'growl', 'lead', 'acid', 'bell'] as const) {
    const play = studio[k] as (t: number, m: number, len: number, ...rest: never[]) => void;
    const kind = ['lead', 'acid', 'bell'].includes(k) ? 5 : 4;
    (studio[k] as typeof play) = (t, m, len, ...rest) => (note(kind, t, 1, m, len), play.call(studio, t, m, len, ...rest));
  }
  const { stab, keys, pad } = studio;
  studio.stab = (t, notes, ...rest) => (note(5, t, 1, Math.max(...notes), 0.2), stab(t, notes, ...rest));
  studio.keys = (t, notes, len, ...rest) => (note(5, t, 1, Math.max(...notes), len), keys(t, notes, len, ...rest));
  studio.pad = (t, notes, len, ...rest) => (note(6, t, 1, Math.min(...notes), len), pad(t, notes, len, ...rest));
  const scheduleBar = build(studio);
  scheduleBar(0);
  for (let bar = 1; bar < bars; bar++) {
    void ctx.suspend(bar * barLen - 0.25).then(() => {
      scheduleBar(bar);
      void ctx.resume();
    });
  }
  const buf = await ctx.startRendering();
  hits.sort((a, b) => a[0] - b[0]);
  scores.set(buf, {
    bpm: 240 / barLen,
    bar: barLen,
    length: bars * barLen,
    times: Float32Array.from(hits, (h) => h[0]),
    kinds: Uint8Array.from(hits, (h) => h[1]),
    amps: Float32Array.from(hits, (h) => h[2]),
    pitches: Uint8Array.from(hits, (h) => h[3]),
    lens: Float32Array.from(hits, (h) => h[4]),
  });
  return buf;
}

/** Scales the first `length` samples (default: all) so the loudest sits at -1 dBFS. */
export function normalise(buf: AudioBuffer, length = buf.length) {
  let top = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < length; i++) top = Math.max(top, Math.abs(d[i]));
  }
  const gain = top > 0 ? 0.89 / top : 1;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < length; i++) d[i] *= gain;
  }
}

function makeStudio(ctx: OfflineAudioContext, delayTime: number, lofi: boolean, feedback: number): Studio {
  const sr = ctx.sampleRate;

  const master = ctx.createGain();
  master.gain.value = 0.6;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  comp.attack.value = 0.005;
  comp.release.value = 0.12;
  if (lofi) {
    const top = ctx.createBiquadFilter();
    top.type = 'lowpass';
    top.frequency.value = 5200;
    top.Q.value = -3;
    const low = ctx.createBiquadFilter();
    low.type = 'highpass';
    low.frequency.value = 38;
    master.connect(top).connect(low).connect(comp).connect(ctx.destination);
  } else master.connect(comp).connect(ctx.destination);

  // Grit for the acid line: a harder clipper than the drum bus.
  const acidCurve = new Float32Array(1024);
  for (let i = 0; i < acidCurve.length; i++) {
    const x = (i / (acidCurve.length - 1)) * 2 - 1;
    acidCurve[i] = Math.tanh(x * 4) / Math.tanh(4);
  }

  // Drums go through a soft clipper for weight.
  const drums = ctx.createGain();
  const drive = ctx.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2);
  }
  drive.curve = curve;
  drive.oversample = 'none';
  drums.connect(drive).connect(master);

  // Reverb: a small feedback-comb network (Schroeder style) with damping in
  // the loops, spread across the stereo field. Much cheaper to render than a
  // ConvolverNode, which made the demos take seconds to build.
  const reverb = (decay: number, damp: number, out: AudioNode) => {
    const input = ctx.createGain();
    const diffuse = [0.0051, 0.0127].reduce<AudioNode>((node, f) => {
      const ap = ctx.createBiquadFilter();
      ap.type = 'allpass';
      ap.frequency.value = 1 / f;
      return node.connect(ap);
    }, input);
    [0.0297, 0.0371, 0.0411, 0.0437, 0.0313, 0.0389].forEach((d, i) => {
      const delay = ctx.createDelay(0.1);
      delay.delayTime.value = d;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = damp;
      lp.Q.value = -12; // dB: no resonant peak, so the loop gain stays under 1
      const fbk = ctx.createGain();
      fbk.gain.value = Math.pow(10, (-3 * d) / decay);
      diffuse.connect(delay).connect(lp).connect(fbk).connect(delay);
      const p = ctx.createStereoPanner();
      p.pan.value = i % 2 ? 0.7 : -0.7;
      const lvl = ctx.createGain();
      lvl.gain.value = 0.18;
      lp.connect(lvl).connect(p).connect(out);
    });
    return input;
  };
  const verbOut = ctx.createGain();
  verbOut.gain.value = 0.45;
  verbOut.connect(master);
  const verbIn = reverb(1.6, 4500, verbOut);

  // The rumble: kick into a long dark room, kept only below ~150 Hz.
  const rumbleLp = ctx.createBiquadFilter();
  rumbleLp.type = 'lowpass';
  rumbleLp.frequency.value = 150;
  rumbleLp.Q.value = 0.9;
  const rumbleHp = ctx.createBiquadFilter();
  rumbleHp.type = 'highpass';
  rumbleHp.frequency.value = 35;
  const rumbleOut = ctx.createGain();
  rumbleOut.gain.value = 1.4;
  rumbleLp.connect(rumbleHp).connect(rumbleOut).connect(master);
  const rumbleIn = reverb(2, 600, rumbleLp);

  // Dub delay for stabs: filtered feedback, panned slightly off-centre.
  const delayIn = ctx.createGain();
  const delay = ctx.createDelay(2);
  delay.delayTime.value = delayTime;
  const fb = ctx.createGain();
  fb.gain.value = feedback;
  const dTone = ctx.createBiquadFilter();
  dTone.type = 'bandpass';
  dTone.frequency.value = 1400;
  dTone.Q.value = 0.5;
  const dPan = ctx.createStereoPanner();
  dPan.pan.value = 0.35;
  delayIn.connect(delay).connect(dTone).connect(fb).connect(delay);
  dTone.connect(dPan).connect(master);
  dTone.connect(verbIn);

  const pans = new Map<number, StereoPannerNode>();
  const bus = (p: number) => {
    let n = pans.get(p);
    if (!n) {
      n = ctx.createStereoPanner();
      n.pan.value = p;
      n.connect(master);
      pans.set(p, n);
    }
    return n;
  };
  // Route a voice to its destination plus optional sends; clean up when it ends.
  const out = (g: AudioNode, dest: AudioNode, src: AudioScheduledSourceNode, sends: [AudioNode, number][] = [], extra: AudioNode[] = []) => {
    g.connect(dest);
    const sendGains = sends
      .filter(([, amt]) => amt > 0)
      .map(([to, amt]) => {
        const s = ctx.createGain();
        s.gain.value = amt;
        g.connect(s).connect(to);
        return s;
      });
    src.onended = () => {
      g.disconnect();
      for (const n of [...sendGains, ...extra]) n.disconnect();
    };
  };

  const noise = ctx.createBuffer(1, 2 * sr, sr);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const noiseHit = (t: number, filters: [BiquadFilterType, number, number][], amp: number, len: number, dest: AudioNode, wet = 0) => {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    let node: AudioNode = s;
    const fs: AudioNode[] = [];
    for (const [type, freq, q] of filters) {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      node = node.connect(f);
      fs.push(f);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    node.connect(g);
    out(g, dest, s, [[verbIn, wet]], fs);
    s.start(t, Math.random() * 1.5);
    s.stop(t + len + 0.02);
  };

  // Tape wobble: one slow LFO, in cents, shared by every keys note.
  const wobble = ctx.createGain();
  wobble.gain.value = lofi ? 9 : 0;
  {
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.45;
    lfo.connect(wobble);
    lfo.start(0);
  }

  // Keys: FM electric piano, a sine whose brightness fades after the hit.
  const keyNote = (t: number, m: number, len: number, amp: number, pan: number) => {
    const f = midi(m);
    const a = amp * Math.pow(2, -(m - 60) / 24);
    const car = ctx.createOscillator();
    car.frequency.value = f;
    const mod = ctx.createOscillator();
    mod.frequency.value = f;
    wobble.connect(car.detune);
    wobble.connect(mod.detune);
    const idx = ctx.createGain();
    idx.gain.setValueAtTime(f * 1.5, t);
    idx.gain.exponentialRampToValueAtTime(f * 0.12, t + 0.7);
    mod.connect(idx).connect(car.frequency);
    const hold = Math.max(0.7, len);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(a, t + 0.005);
    g.gain.exponentialRampToValueAtTime(a * 0.4, t + 0.6);
    g.gain.exponentialRampToValueAtTime(a * 0.15, t + hold);
    g.gain.setTargetAtTime(0.0001, t + hold, 0.09);
    car.connect(g);
    out(g, bus(pan), car, [[verbIn, 0.3]], [idx]);
    const end = t + hold + 0.6;
    car.start(t);
    mod.start(t);
    car.stop(end);
    mod.stop(end);
    mod.onended = () => mod.disconnect();
  };

  // Crackle: sparse clicks over a quiet hiss, two seconds that loop.
  const dust = ctx.createBuffer(2, 2 * sr, sr);
  for (let c = 0; c < 2; c++) {
    const d = dust.getChannelData(c);
    let hiss = 0;
    for (let i = 0; i < d.length; i++) {
      hiss += (Math.random() * 2 - 1 - hiss) * 0.3;
      d[i] = hiss * 0.08;
      if (Math.random() < 0.0004) {
        const amp = 0.3 + Math.random() * 0.7;
        for (let k = 0; k < 30 && i + k < d.length; k++) d[i + k] += (Math.random() * 2 - 1) * amp * Math.exp(-k / 6);
      }
    }
  }

  const saws = (t: number, m: number, end: number, detunes: number[], into: AudioNode) => {
    for (const det of detunes) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midi(m);
      o.detune.value = det;
      o.connect(into);
      o.start(t);
      o.stop(end);
      o.onended = () => o.disconnect();
    }
  };

  return {
    ctx,

    kick(t, amp = 1, rumble = 0) {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(190, t);
      o.frequency.exponentialRampToValueAtTime(52, t + 0.06);
      o.frequency.exponentialRampToValueAtTime(44, t + 0.3);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.002);
      g.gain.setValueAtTime(amp, t + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      o.connect(g);
      out(g, drums, o, [[rumbleIn, rumble]]);
      o.start(t);
      o.stop(t + 0.45);
      noiseHit(t, [['highpass', 2500, 0.7]], amp * 0.18, 0.012, drums);
    },

    snare(t, amp = 0.8) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(240, t);
      o.frequency.exponentialRampToValueAtTime(175, t + 0.05);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp * 0.7, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
      o.connect(g);
      out(g, drums, o);
      o.start(t);
      o.stop(t + 0.15);
      noiseHit(t, [['highpass', 1200, 0.7], ['peaking', 4500, 1]], amp * 0.65, 0.2, drums, 0.18);
    },

    clap(t, amp = 0.6) {
      for (const d of [0, 0.011, 0.022]) noiseHit(t + d, [['bandpass', 1250, 1.3]], amp, 0.025, drums);
      noiseHit(t + 0.03, [['bandpass', 1250, 1]], amp * 0.8, 0.22, drums, 0.3);
    },

    hat(t, amp = 0.12, open = false, pan = 0) {
      noiseHit(t, [['highpass', 7500, 0.6]], amp * 2.5, open ? 0.22 : 0.04, bus(pan), open ? 0.1 : 0);
    },

    sub(t, m, len, amp = 0.5) {
      const o = ctx.createOscillator();
      o.frequency.value = midi(m);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.01);
      g.gain.setValueAtTime(amp, t + len);
      g.gain.setTargetAtTime(0.0001, t + len, 0.025);
      o.connect(g);
      out(g, master, o);
      o.start(t);
      o.stop(t + len + 0.15);
    },

    bass(t, m, len, amp = 0.35, cutoff = 900) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 7;
      f.frequency.setValueAtTime(cutoff, t);
      f.frequency.exponentialRampToValueAtTime(120, t + len);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      f.connect(g);
      const end = t + len + 0.03;
      saws(t, m, end, [0], f);
      const sub = ctx.createOscillator();
      sub.frequency.value = midi(m);
      sub.connect(g);
      sub.start(t);
      sub.stop(end);
      out(g, master, sub, [], [f]);
    },

    reese(t, m, len, amp = 0.22, from = 300, to = 900) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 3;
      f.frequency.setValueAtTime(from, t);
      f.frequency.linearRampToValueAtTime(to, t + len * 0.6);
      f.frequency.linearRampToValueAtTime(from, t + len);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 70; // the sub lives below this
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.01);
      g.gain.setValueAtTime(amp, t + len);
      g.gain.setTargetAtTime(0.0001, t + len, 0.03);
      f.connect(hp).connect(g);
      const end = t + len + 0.2;
      const l = ctx.createStereoPanner();
      const r = ctx.createStereoPanner();
      l.pan.value = -0.5;
      r.pan.value = 0.5;
      // Two wide detuned pairs: the slow beating is what makes it growl.
      saws(t, m, end, [-14, 9], l);
      saws(t, m + 12, end, [-7, 16], r);
      l.connect(f);
      r.connect(f);
      const probe = ctx.createConstantSource();
      probe.offset.value = 0;
      probe.connect(g);
      probe.start(t);
      probe.stop(end);
      out(g, master, probe, [[verbIn, 0.06]], [f, hp, l, r]);
    },

    stab(t, notes, amp = 0.06, cutoff = 2200) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 4;
      f.frequency.setValueAtTime(cutoff, t);
      f.frequency.exponentialRampToValueAtTime(Math.min(cutoff, 350), t + 0.2);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      f.connect(g);
      const end = t + 0.3;
      for (const m of notes) saws(t, m, end, [-8, 8], f);
      const probe = ctx.createConstantSource();
      probe.offset.value = 0;
      probe.connect(g);
      probe.start(t);
      probe.stop(end);
      out(g, bus(-0.15), probe, [[delayIn, 0.8], [verbIn, 0.25]], [f]);
    },

    pad(t, notes, len, amp = 0.025, cutoff = 900) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 1;
      f.frequency.setValueAtTime(cutoff * 0.6, t);
      f.frequency.linearRampToValueAtTime(cutoff, t + len * 0.5);
      f.frequency.linearRampToValueAtTime(cutoff * 0.6, t + len);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + len * 0.3);
      g.gain.setValueAtTime(amp, t + len);
      g.gain.linearRampToValueAtTime(0.0001, t + len + 0.8);
      f.connect(g);
      const end = t + len + 0.9;
      const l = ctx.createStereoPanner();
      const r = ctx.createStereoPanner();
      l.pan.value = -0.6;
      r.pan.value = 0.6;
      notes.forEach((m, i) => saws(t, m, end, [i % 2 ? -10 : 10], i % 2 ? l : r));
      l.connect(f);
      r.connect(f);
      const probe = ctx.createConstantSource();
      probe.offset.value = 0;
      probe.connect(g);
      probe.start(t);
      probe.stop(end);
      out(g, master, probe, [[verbIn, 0.6]], [f, l, r]);
    },

    riser(t, len, amp = 0.25) {
      const s = ctx.createBufferSource();
      s.buffer = noise;
      s.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 2.5;
      f.frequency.setValueAtTime(250, t);
      f.frequency.exponentialRampToValueAtTime(8000, t + len);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(amp, t + len);
      g.gain.setValueAtTime(0.0001, t + len);
      s.connect(f).connect(g);
      out(g, master, s, [[verbIn, 0.4]], [f]);
      s.start(t);
      s.stop(t + len);
    },

    acid(t, m, len, { cutoff, accent = false, slideTo, amp = 0.3 }) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(midi(m), t);
      if (slideTo !== undefined) {
        o.frequency.setValueAtTime(midi(m), t + len * 0.75);
        o.frequency.exponentialRampToValueAtTime(midi(slideTo), t + len);
      }
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = accent ? 19 : 15;
      const peak = Math.min(9000, cutoff * (accent ? 5 : 3));
      f.frequency.setValueAtTime(peak, t);
      f.frequency.exponentialRampToValueAtTime(cutoff, t + (accent ? 0.22 : 0.15));
      // Keep the scream from pinning the clipper: tame low-cutoff boom too.
      const pre = ctx.createGain();
      pre.gain.value = 0.35;
      const shaper = ctx.createWaveShaper();
      shaper.curve = acidCurve;
      const a = amp * (accent ? 1.35 : 1);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(a, t + 0.003);
      if (slideTo !== undefined) g.gain.setValueAtTime(a, t + len + 0.01);
      else g.gain.setTargetAtTime(a * 0.5, t + 0.05, 0.08);
      g.gain.setTargetAtTime(0.0001, t + len + (slideTo !== undefined ? 0.01 : 0), 0.012);
      o.connect(f).connect(pre).connect(shaper).connect(g);
      out(g, bus(0), o, [[delayIn, 0.22], [verbIn, 0.12]], [f, pre, shaper]);
      o.start(t);
      o.stop(t + len + 0.12);
    },

    keys(t, notes, len, amp = 0.09, strum = 0.014) {
      notes.forEach((m, i) => keyNote(t + i * strum, m, len, amp, i % 2 ? 0.25 : -0.25));
    },

    lead(t, m, len, amp = 0.07) {
      const f = midi(m);
      const o = ctx.createOscillator();
      o.frequency.value = f;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(0, t + 0.25);
      depth.gain.linearRampToValueAtTime(f * 0.004, t + 0.6);
      lfo.connect(depth).connect(o.frequency);
      wobble.connect(o.detune);
      const h = ctx.createOscillator();
      h.frequency.value = f * 2;
      const hl = ctx.createGain();
      hl.gain.value = 0.12;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.035);
      g.gain.setValueAtTime(amp, t + len);
      g.gain.setTargetAtTime(0.0001, t + len, 0.07);
      o.connect(g);
      h.connect(hl).connect(g);
      out(g, bus(0.15), o, [[verbIn, 0.5]], [depth, hl]);
      const end = t + len + 0.45;
      for (const n of [o, lfo, h]) {
        n.start(t);
        n.stop(end);
      }
      lfo.onended = () => lfo.disconnect();
      h.onended = () => h.disconnect();
    },

    crackle(t, len, amp = 0.5) {
      const s = ctx.createBufferSource();
      s.buffer = dust;
      s.loop = true;
      const g = ctx.createGain();
      g.gain.value = amp;
      s.connect(g);
      out(g, master, s);
      s.start(t, Math.random() * 2);
      s.stop(t + len);
    },

    wobble(t, m, len, rate, amp = 0.28, lo = 140, hi = 2600) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 10;
      // Drawn cycle by cycle so every wobble starts closed, locked to the beat.
      const period = 1 / rate;
      f.frequency.setValueAtTime(lo, t);
      for (let k = 0; k * period < len; k++) {
        const c = t + k * period;
        f.frequency.setValueAtTime(lo, c);
        f.frequency.exponentialRampToValueAtTime(hi, c + period * 0.5);
        f.frequency.exponentialRampToValueAtTime(lo, c + period);
      }
      const pre = ctx.createGain();
      pre.gain.value = 0.5;
      const shaper = ctx.createWaveShaper();
      shaper.curve = acidCurve;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.005);
      g.gain.setValueAtTime(amp, t + len);
      g.gain.setTargetAtTime(0.0001, t + len, 0.015);
      f.connect(pre).connect(shaper).connect(g);
      const end = t + len + 0.1;
      saws(t, m, end, [-12, 12], f);
      const sq = ctx.createOscillator();
      sq.type = 'square';
      sq.frequency.value = midi(m - 12);
      sq.connect(f);
      sq.start(t);
      sq.stop(end);
      out(g, master, sq, [[verbIn, 0.05]], [f, pre, shaper]);
      this.sub(t, m - 12, len, amp * 1.4);
    },

    boom(t, m, len, { amp = 0.6, slideTo, slideAt = len * 0.6, drive = 2 } = {}) {
      const f = midi(m);
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(f * 2.5, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      if (slideTo !== undefined) {
        o.frequency.setValueAtTime(f, t + slideAt);
        o.frequency.exponentialRampToValueAtTime(midi(slideTo), t + slideAt + 0.09);
      }
      const pre = ctx.createGain();
      pre.gain.value = drive;
      const shaper = ctx.createWaveShaper();
      shaper.curve = curve;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.002);
      g.gain.setTargetAtTime(amp * 0.6, t + 0.05, len * 0.6);
      g.gain.setTargetAtTime(0.0001, t + len, 0.06);
      o.connect(pre).connect(shaper).connect(g);
      out(g, master, o, [], [pre, shaper]);
      o.start(t);
      o.stop(t + len + 0.35);
    },

    bell(t, m, len, amp = 0.08) {
      const f = midi(m);
      const car = ctx.createOscillator();
      car.frequency.value = f;
      const mod = ctx.createOscillator();
      mod.frequency.value = f * 3.5;
      const idx = ctx.createGain();
      idx.gain.setValueAtTime(f * 2, t);
      idx.gain.exponentialRampToValueAtTime(f * 0.2, t + 1);
      mod.connect(idx).connect(car.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      car.connect(g);
      out(g, bus(0.2), car, [[verbIn, 0.4], [delayIn, 0.2]], [idx]);
      car.start(t);
      mod.start(t);
      car.stop(t + len + 0.05);
      mod.stop(t + len + 0.05);
      mod.onended = () => mod.disconnect();
    },

    organ(t, m, len, amp = 0.3) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1100;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.004);
      g.gain.setValueAtTime(amp * 0.85, t + len);
      g.gain.setTargetAtTime(0.0001, t + len, 0.02);
      f.connect(g);
      const end = t + len + 0.1;
      const oscs = [
        [1, 1],
        [2, 0.55],
        [3, 0.35],
        [4, 0.15],
      ].map(([h, lvl]) => {
        const o = ctx.createOscillator();
        o.frequency.value = midi(m) * h;
        const l = ctx.createGain();
        l.gain.value = lvl;
        o.connect(l).connect(f);
        o.start(t);
        o.stop(end);
        o.onended = () => l.disconnect();
        return o;
      });
      out(g, master, oscs[0], [], [f]);
    },

    rim(t, amp = 0.25, pan = 0.1) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = 1750;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.001);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
      o.connect(g);
      out(g, bus(pan), o, [[verbIn, 0.15]]);
      o.start(t);
      o.stop(t + 0.05);
      noiseHit(t, [['bandpass', 3200, 1.5]], amp * 0.6, 0.025, bus(pan));
    },

    growl(t, m, len, { amp = 0.3, from = [420, 900], to = [750, 1250] } = {}) {
      const src = ctx.createGain();
      const pre = ctx.createGain();
      pre.gain.value = 2.5;
      const shaper = ctx.createWaveShaper();
      shaper.curve = acidCurve;
      src.connect(pre).connect(shaper);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(amp, t + 0.004);
      g.gain.setValueAtTime(amp, t + len);
      g.gain.setTargetAtTime(0.0001, t + len, 0.015);
      const formants = [0, 1].map((i) => {
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.value = 5;
        bp.frequency.setValueAtTime(from[i], t);
        bp.frequency.exponentialRampToValueAtTime(to[i], t + len * 0.7);
        const lvl = ctx.createGain();
        lvl.gain.value = i ? 0.7 : 1;
        shaper.connect(bp).connect(lvl).connect(g);
        return [bp, lvl];
      });
      const end = t + len + 0.08;
      saws(t, m, end, [-6, 6], src);
      const sq = ctx.createOscillator();
      sq.type = 'square';
      sq.frequency.value = midi(m - 12);
      sq.connect(src);
      sq.start(t);
      sq.stop(end);
      out(g, master, sq, [[verbIn, 0.05]], [src, pre, shaper, ...formants.flat()]);
      this.sub(t, m - 12, len, amp * 1.2);
    },
  };
}
