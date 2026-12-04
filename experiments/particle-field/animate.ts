// Animate values: a setting swings around its knob (a wave) or follows a
// loop of keyframes, timed in bars of the music's tempo (or the set tempo).
// Both are offsets from the knob, as a share of the setting's whole range,
// so turning the knob still moves the whole thing.
//
// Stored in settings.anim as JSON text: { key: Anim, ... } ('' for none).

export type Wave = 'sine' | 'tri' | 'ramp' | 'square' | 'steps' | 'drift';
export type Ease = 'smooth' | 'line' | 'step';
export type WaveAnim = { m: 'wave'; s: Wave; b: number; d: number; p?: number };
// k: points [where in the loop 0..1, offset −1..1].
export type KeysAnim = { m: 'keys'; b: number; e: Ease; k: [number, number][] };
export type Anim = WaveAnim | KeysAnim;
export type AnimMap = Record<string, Anim>;

export const WAVES: [Wave, string][] = [
  ['sine', 'Sine'], ['tri', 'Triangle'], ['ramp', 'Ramp'], ['square', 'Square'], ['steps', 'Random steps'], ['drift', 'Drift'],
];
export const EASES: [Ease, string][] = [['smooth', 'Smooth'], ['line', 'Straight'], ['step', 'Jump']];
export const CYCLES = [0.25, 0.5, 1, 2, 4, 8, 16];
export const cycleLabel = (b: number) => (b === 0.25 ? '¼ bar' : b === 0.5 ? '½ bar' : `${b} bar${b === 1 ? '' : 's'}`);

let cacheText = '';
let cacheMap: AnimMap = {};
export function parseAnim(text: string): AnimMap {
  if (text === cacheText) return cacheMap;
  let m: AnimMap = {};
  try {
    const raw = text ? JSON.parse(text) : {};
    if (raw && typeof raw === 'object') m = raw as AnimMap;
  } catch {
    m = {};
  }
  cacheText = text;
  cacheMap = m;
  return m;
}
export const formatAnim = (m: AnimMap) => (Object.keys(m).length ? JSON.stringify(m) : '');

const fract = (x: number) => x - Math.floor(x);
const hash = (i: number) => fract(Math.sin(i * 12.9898 + 78.233) * 43758.5453);
const smooth = (t: number) => t * t * (3 - 2 * t);

// −1..1 at a point in the cycle (x counts cycles).
export function waveAt(s: Wave, x: number): number {
  const f = fract(x);
  switch (s) {
    case 'sine': return Math.sin(2 * Math.PI * x);
    case 'tri': return 1 - 4 * Math.abs(fract(x + 0.25) - 0.5);
    case 'ramp': return 2 * f - 1;
    case 'square': return f < 0.5 ? 1 : -1;
    case 'steps': return hash(Math.floor(x * 4)) * 2 - 1;
    case 'drift': {
      const i = Math.floor(x * 2);
      return (hash(i) + (hash(i + 1) - hash(i)) * smooth(fract(x * 2))) * 2 - 1;
    }
  }
}

// The keyframe loop at x (0..1), wrapping from the last point to the first.
export function keysAt(a: KeysAnim, x: number): number {
  const k = [...a.k].sort((p, q) => p[0] - q[0]);
  if (!k.length) return 0;
  if (k.length === 1) return k[0][1];
  const n = k.length;
  const i = k.findIndex((p) => p[0] > x);
  const [t0, v0] = i === -1 ? k[n - 1] : i === 0 ? [k[n - 1][0] - 1, k[n - 1][1]] : k[i - 1];
  const [t1, v1] = i === -1 ? [k[0][0] + 1, k[0][1]] : k[i];
  if (a.e === 'step') return v0;
  const t = t1 - t0 > 1e-6 ? (x - t0) / (t1 - t0) : 0;
  return v0 + (v1 - v0) * (a.e === 'smooth' ? smooth(t) : t);
}

// Where in its loop an animation is (0..1) at a song position in beats.
export const animPhase = (a: Anim, beats: number) => fract(beats / (a.b * 4) + (a.m === 'wave' ? a.p ?? 0 : 0));
// The offset, as a share of the setting's range.
export function animOffset(a: Anim, beats: number): number {
  if (a.m === 'wave') return a.d * waveAt(a.s, beats / (a.b * 4) + (a.p ?? 0));
  return keysAt(a, animPhase(a, beats));
}

// A recorded move, sampled every frame, thinned to the points that matter.
export function thin(pts: [number, number][], tol = 0.02): [number, number][] {
  if (pts.length < 3) return pts;
  const keep = new Array(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const walk = (a: number, b: number) => {
    let far = -1;
    let best = tol;
    for (let i = a + 1; i < b; i++) {
      const t = (pts[i][0] - pts[a][0]) / Math.max(1e-6, pts[b][0] - pts[a][0]);
      const d = Math.abs(pts[i][1] - (pts[a][1] + (pts[b][1] - pts[a][1]) * t));
      if (d > best) {
        best = d;
        far = i;
      }
    }
    if (far < 0) return;
    keep[far] = true;
    walk(a, far);
    walk(far, b);
  };
  walk(0, pts.length - 1);
  return pts.filter((_, i) => keep[i]).map(([t, v]) => [+t.toFixed(4), +v.toFixed(4)] as [number, number]);
}

// Moves: ready-made motion that drives several settings at once. Each track
// names the settings it could move, best first; the first one the scene uses
// gets it. The macros (Energy, Order, Dream, Heat, Density) always count, so
// every move does something in any scene. Amount scales every track (1 is
// as written).
// scale: a per-setting multiplier, for a fallback setting with a much wider range.
export type MoveTrack = { keys: string[]; a: Anim; scale?: Record<string, number> };
export type MoveGroup = 'beat' | 'slow' | 'colour' | 'camera' | 'texture';
export const MOVE_GROUPS: [MoveGroup, string][] = [['beat', 'On the beat'], ['slow', 'Slow'], ['colour', 'Colour and light'], ['camera', 'Camera'], ['texture', 'Texture']];
export type MoveDef = { id: string; name: string; group: MoveGroup; about: string; tracks: MoveTrack[] };
const W = (s: Wave, b: number, d: number, p?: number): WaveAnim => (p ? { m: 'wave', s, b, d, p } : { m: 'wave', s, b, d });
const K = (b: number, e: Ease, k: [number, number][]): KeysAnim => ({ m: 'keys', b, e, k });
export const MOVES: MoveDef[] = [
  { id: 'breathe', group: 'slow', name: 'Breathe', about: 'Slow in and out: softer and bigger, then crisp again.', tracks: [
    { keys: ['mDream'], a: W('sine', 4, 0.22) },
    { keys: ['mEnergy'], a: W('sine', 4, 0.12, 0.5) },
    { keys: ['size'], a: W('sine', 4, 0.03) },
  ] },
  { id: 'pulse', group: 'beat', name: 'Pulse', about: 'A kick on every beat that falls away.', tracks: [
    { keys: ['mEnergy'], a: K(0.25, 'line', [[0, 0.35], [0.6, 0]]) },
    { keys: ['size'], a: K(0.25, 'line', [[0, 0.05], [0.5, 0]]) },
  ] },
  { id: 'heartbeat', group: 'beat', name: 'Heartbeat', about: 'Two quick beats, then rest, once a bar.', tracks: [
    { keys: ['size'], a: K(1, 'line', [[0, 0.06], [0.08, 0], [0.18, 0.045], [0.28, 0], [0.99, 0]]) },
    { keys: ['mHeat'], a: K(1, 'line', [[0, 0.25], [0.12, 0], [0.18, 0.2], [0.3, 0], [0.99, 0]]) },
  ] },
  { id: 'gather', group: 'slow', name: 'Gather', about: 'Pulls together into its shape, then lets go to chaos.', tracks: [
    { keys: ['mOrder'], a: K(8, 'smooth', [[0, -0.4], [0.4, 0.45], [0.6, 0.45], [0.9, -0.4]]) },
    { keys: ['mEnergy'], a: K(8, 'smooth', [[0, 0.25], [0.4, -0.2], [0.6, -0.2], [0.9, 0.25]]) },
  ] },
  { id: 'build', group: 'beat', name: 'Build and drop', about: 'Rises for most of the loop, peaks, and falls back at once.', tracks: [
    { keys: ['mEnergy'], a: K(8, 'smooth', [[0, -0.3], [0.85, 0.45], [0.875, -0.3]]) },
    { keys: ['mDensity'], a: K(8, 'smooth', [[0, -0.2], [0.85, 0.3], [0.875, -0.2]]) },
    { keys: ['mDream'], a: K(8, 'line', [[0, 0], [0.85, -0.25], [0.875, 0.35], [0.95, 0]]) },
  ] },
  { id: 'sweep', group: 'colour', name: 'Colour sweep', about: 'Colours roll round the wheel, warm then cool.', tracks: [
    { keys: ['hueShift'], a: W('ramp', 8, 0.5) },
    { keys: ['mHeat'], a: W('sine', 8, 0.3) },
  ] },
  { id: 'drift', group: 'slow', name: 'Drift', about: 'Wanders slowly, never quite repeating.', tracks: [
    { keys: ['windDir', 'flowSpeed'], a: W('drift', 8, 0.35) },
    { keys: ['wind', 'flow'], a: W('drift', 4, 0.2, 0.3) },
    { keys: ['mEnergy'], a: W('drift', 8, 0.15, 0.6) },
  ] },
  { id: 'stutter', group: 'beat', name: 'Stutter', about: 'Jumps between fast and slow on the off-beats.', tracks: [
    { keys: ['speed'], a: K(1, 'step', [[0, 0.3], [0.25, -0.3], [0.5, 0.3], [0.625, -0.3], [0.75, 0.3], [0.875, -0.3]]) },
    { keys: ['mOrder'], a: K(1, 'step', [[0, 0], [0.5, 0.3], [0.75, 0]]) },
  ] },
  { id: 'sway', group: 'camera', name: 'Sway', about: 'The shape rocks and turns (solids and shapes), otherwise the view turns.', tracks: [
    { keys: ['shapeTilt', 'viewRot'], a: W('sine', 4, 0.25), scale: { viewRot: 0.2 } },
    { keys: ['shapeFacing', 'shapeAngle'], a: W('sine', 8, 0.12, 0.25) },
  ] },
  { id: 'daynight', group: 'colour', name: 'Day and night', about: 'A long slow change from warm and clear to cool and hazy.', tracks: [
    { keys: ['mHeat'], a: W('sine', 16, 0.4) },
    { keys: ['mDream'], a: W('sine', 16, 0.3, 0.5) },
    { keys: ['palLight'], a: W('sine', 16, 0.12) },
  ] },

  // --- On the beat ---
  { id: 'bounce', group: 'beat', name: 'Bounce', about: 'The view punches in on every beat.', tracks: [
    { keys: ['viewZoom'], a: K(0.25, 'line', [[0, 0.03], [0.55, 0]]) },
    { keys: ['size'], a: K(0.25, 'line', [[0, 0.03], [0.5, 0]]) },
  ] },
  { id: 'offbeat', group: 'beat', name: 'Off-beat', about: 'Lifts on the "and" between the beats.', tracks: [
    { keys: ['mEnergy'], a: K(0.25, 'smooth', [[0, 0], [0.5, 0.35], [0.85, 0]]) },
    { keys: ['palLight'], a: K(0.25, 'smooth', [[0, 0], [0.5, 0.08], [0.85, 0]]) },
  ] },
  { id: 'strobe', group: 'beat', name: 'Strobe', about: 'A bright flash on every beat.', tracks: [
    { keys: ['palLight'], a: K(0.25, 'step', [[0, 0.3], [0.15, 0]]) },
    { keys: ['gfxBloom', 'mDream'], a: K(0.25, 'line', [[0, 0.2], [0.3, 0]]), scale: { mDream: 0.6 } },
  ] },
  { id: 'swing', group: 'beat', name: 'Swing groove', about: 'A long-short bounce, like a shuffle beat.', tracks: [
    { keys: ['size'], a: K(0.5, 'line', [[0, 0.05], [0.12, 0], [0.33, 0.035], [0.42, 0], [0.5, 0.05], [0.62, 0], [0.83, 0.035], [0.92, 0]]) },
    { keys: ['mEnergy'], a: K(0.5, 'line', [[0, 0.3], [0.15, 0], [0.33, 0.2], [0.45, 0], [0.5, 0.3], [0.65, 0], [0.83, 0.2], [0.95, 0]]) },
  ] },
  { id: 'halftime', group: 'beat', name: 'Half-time', about: 'One big slow swell every two bars.', tracks: [
    { keys: ['mEnergy'], a: K(2, 'smooth', [[0, 0.4], [0.5, -0.3]]) },
    { keys: ['size'], a: K(2, 'smooth', [[0, 0.05], [0.5, -0.02]]) },
    { keys: ['trail'], a: K(2, 'smooth', [[0, -0.15], [0.5, 0.2]]) },
  ] },
  { id: 'impact', group: 'beat', name: 'Impact', about: 'One huge hit at the top of every 4 bars, then it settles.', tracks: [
    { keys: ['mEnergy'], a: K(4, 'line', [[0, 0.5], [0.2, 0.05], [0.9, 0]]) },
    { keys: ['viewZoom'], a: K(4, 'line', [[0, 0.06], [0.15, 0], [0.99, 0]]) },
    { keys: ['palLight'], a: K(4, 'line', [[0, 0.25], [0.08, 0], [0.99, 0]]) },
  ] },
  { id: 'riser', group: 'beat', name: 'Riser', about: 'Climbs for 4 bars, then snaps back to start again.', tracks: [
    { keys: ['mEnergy'], a: K(4, 'line', [[0, -0.3], [0.96, 0.4], [0.985, -0.3]]) },
    { keys: ['mDensity'], a: K(4, 'line', [[0, -0.15], [0.96, 0.25], [0.985, -0.15]]) },
    { keys: ['hueShift'], a: K(4, 'line', [[0, 0], [0.96, 0.15], [0.985, 0]]) },
  ] },
  // --- Slow ---
  { id: 'float', group: 'slow', name: 'Float', about: 'Bobs gently up and down, like it is under water.', tracks: [
    { keys: ['viewY'], a: W('sine', 8, 0.05) },
    { keys: ['viewX'], a: W('sine', 16, 0.03, 0.25) },
    { keys: ['gravity'], a: W('sine', 8, 0.1, 0.5) },
  ] },
  { id: 'swirl', group: 'slow', name: 'Swirl', about: 'The currents turn and change size.', tracks: [
    { keys: ['flowSpeed'], a: W('sine', 4, 0.25) },
    { keys: ['flowScale'], a: W('sine', 16, 0.15, 0.25) },
    { keys: ['windDir'], a: W('ramp', 16, 0.5) },
    { keys: ['mEnergy'], a: W('sine', 8, 0.1) },
  ] },
  { id: 'gusts', group: 'slow', name: 'Gusts', about: 'Wind comes in gusts and turns.', tracks: [
    { keys: ['wind', 'flow'], a: K(2, 'smooth', [[0, 0], [0.12, 0.45], [0.45, 0.1], [0.6, 0]]) },
    { keys: ['windDir'], a: W('drift', 8, 0.2) },
    { keys: ['mEnergy'], a: K(2, 'smooth', [[0, 0], [0.12, 0.25], [0.6, 0]]) },
  ] },
  { id: 'melt', group: 'slow', name: 'Melt', about: 'Slowly comes apart into haze, then gathers again.', tracks: [
    { keys: ['mOrder'], a: W('sine', 16, 0.4) },
    { keys: ['mDream'], a: W('sine', 16, 0.3, 0.5) },
    { keys: ['trail'], a: W('sine', 16, 0.2, 0.5) },
  ] },
  { id: 'swarm', group: 'slow', name: 'Swarm', about: 'Clumps together and scatters, like birds.', tracks: [
    { keys: ['flockCohesion', 'flock'], a: W('sine', 4, 0.35) },
    { keys: ['flockSep', 'space'], a: W('sine', 4, 0.3, 0.5) },
    { keys: ['mOrder'], a: W('sine', 4, 0.2) },
  ] },
  { id: 'risefall', group: 'slow', name: 'Rise and fall', about: 'Gravity slowly turns over: falling, then floating up.', tracks: [
    { keys: ['gravity', 'viewY'], a: K(8, 'smooth', [[0, -0.35], [0.5, 0.35]]), scale: { viewY: 0.2 } },
    { keys: ['launchDir'], a: W('sine', 8, 0.1) },
    { keys: ['mEnergy'], a: K(8, 'smooth', [[0, 0.1], [0.25, -0.1], [0.5, 0.1], [0.75, -0.1]]) },
  ] },
  // --- Colour and light ---
  { id: 'flicker', group: 'colour', name: 'Flicker', about: 'An uneven flicker, like a failing neon sign.', tracks: [
    { keys: ['palLight'], a: K(2, 'step', [[0, 0], [0.31, -0.35], [0.34, 0], [0.37, -0.25], [0.4, 0], [0.81, -0.4], [0.83, 0]]) },
    { keys: ['palSat'], a: K(2, 'step', [[0, 0], [0.31, -0.2], [0.4, 0]]) },
  ] },
  { id: 'washout', group: 'colour', name: 'Wash out', about: 'Colour drains away to grey and floods back.', tracks: [
    { keys: ['palSat'], a: K(8, 'smooth', [[0, 0.1], [0.5, -0.35]]) },
    { keys: ['palLight'], a: K(8, 'smooth', [[0, 0], [0.5, 0.1]]) },
  ] },
  { id: 'steps', group: 'colour', name: 'Colour steps', about: 'Jumps to a new colour every beat of the bar.', tracks: [
    { keys: ['hueShift'], a: K(1, 'step', [[0, 0], [0.25, 0.25], [0.5, 0.5], [0.75, 0.75]]) },
  ] },
  { id: 'warmkick', group: 'colour', name: 'Warm kick', about: 'A warm glow on every beat that cools off.', tracks: [
    { keys: ['mHeat'], a: K(0.25, 'line', [[0, 0.35], [0.65, 0]]) },
    { keys: ['palLight'], a: K(0.25, 'line', [[0, 0.1], [0.5, 0]]) },
  ] },
  { id: 'glow', group: 'colour', name: 'Glow swell', about: 'The glow swells and fades over two bars.', tracks: [
    { keys: ['gfxBloom', 'lensGlow'], a: W('sine', 2, 0.25) },
    { keys: ['mDream'], a: W('sine', 2, 0.2) },
    { keys: ['palLight'], a: W('sine', 2, 0.06) },
  ] },
  // --- Camera ---
  { id: 'pushin', group: 'camera', name: 'Push in', about: 'Slowly zooms in, then back out.', tracks: [
    { keys: ['viewZoom'], a: K(8, 'smooth', [[0, 0], [0.5, 0.1]]) },
    { keys: ['depthFocus', 'mDream'], a: K(8, 'smooth', [[0, 0], [0.5, 0.15]]) },
  ] },
  { id: 'spin', group: 'camera', name: 'Slow spin', about: 'Turns all the way round over 16 bars.', tracks: [
    { keys: ['shapeFacing', 'viewRot'], a: W('ramp', 16, 0.5) },
  ] },
  { id: 'pan', group: 'camera', name: 'Pan', about: 'Glides from side to side.', tracks: [
    { keys: ['viewX'], a: W('sine', 8, 0.12) },
    { keys: ['shapeTilt', 'viewRot'], a: W('sine', 8, 0.06, 0.25), scale: { viewRot: 0.3 } },
  ] },
  { id: 'handheld', group: 'camera', name: 'Handheld', about: 'A small, restless wobble, like a hand-held camera.', tracks: [
    { keys: ['viewX'], a: W('drift', 1, 0.012) },
    { keys: ['viewY'], a: W('drift', 1, 0.012, 0.5) },
    { keys: ['viewRot'], a: W('drift', 2, 0.006) },
  ] },
  { id: 'focus', group: 'camera', name: 'Focus pull', about: 'Focus shifts between near and far (3D scenes), otherwise it goes soft and sharp.', tracks: [
    { keys: ['depthFocus', 'mDream'], a: W('sine', 4, 0.35), scale: { mDream: 0.6 } },
    { keys: ['depthSoft'], a: W('sine', 4, 0.2, 0.5) },
  ] },
  // --- Texture ---
  { id: 'glitch', group: 'texture', name: 'Glitch', about: 'Short bursts of glitch and shake.', tracks: [
    { keys: ['gfxGlitch', 'lensGlitch', 'jitter'], a: K(2, 'step', [[0, 0], [0.37, 0.6], [0.4, 0], [0.87, 0.8], [0.9, 0]]), scale: { jitter: 0.4 } },
    { keys: ['hueShift'], a: K(2, 'step', [[0, 0], [0.37, 0.3], [0.4, 0], [0.87, -0.3], [0.9, 0]]) },
  ] },
  { id: 'smear', group: 'texture', name: 'Smear', about: 'Trails stretch long and pull back in.', tracks: [
    { keys: ['trail'], a: W('sine', 4, 0.25) },
    { keys: ['motionBlur', 'ribbonLen'], a: W('sine', 4, 0.3) },
  ] },
  { id: 'shiver', group: 'texture', name: 'Shiver', about: 'A shudder on every beat.', tracks: [
    { keys: ['jitter'], a: K(0.25, 'line', [[0, 0.15], [0.35, 0]]) },
    { keys: ['mOrder'], a: K(0.25, 'line', [[0, -0.2], [0.4, 0]]) },
  ] },
  { id: 'twirl', group: 'texture', name: 'Twirl', about: 'Twists the picture one way and back (with a lens), otherwise the shape turns.', tracks: [
    { keys: ['lensTwirl', 'gfxSpin', 'shapeAngle', 'viewRot'], a: W('sine', 8, 0.35), scale: { viewRot: 0.15, shapeAngle: 0.3 } },
  ] },
];

// A move at an amount, as the animations to write.
export function moveAnims(def: MoveDef, amount: number, usable: (k: string) => boolean): AnimMap {
  const out: AnimMap = {};
  for (const t of def.tracks) {
    const k = t.keys.find((x) => usable(x) && !(x in out));
    if (!k) continue;
    const a = t.a;
    const f = amount * (t.scale?.[k] ?? 1);
    out[k] = a.m === 'wave' ? { ...a, d: +(a.d * f).toFixed(4) } : { ...a, k: a.k.map(([x, v]) => [x, +(v * f).toFixed(4)] as [number, number]) };
  }
  return out;
}

// Snapshots: whole-scene keyframes. Each snapshot is every setting's knob
// value; the ones that differ become keyframes, the first snapshot is the
// knob, and the loop visits them in turn, holding a while at each (hold 0..1
// of each step) and wrapping back to the first.
export function snapAnims(snaps: Record<string, number>[], span: (k: string) => number, bars: number, e: Ease, hold: number): { anims: AnimMap; base: Record<string, number> } {
  const anims: AnimMap = {};
  const base: Record<string, number> = {};
  const n = snaps.length;
  if (n < 2) return { anims, base };
  const step = 1 / n;
  for (const k of Object.keys(snaps[0])) {
    const vs = snaps.map((s) => s[k] ?? snaps[0][k]);
    if (vs.every((v) => Math.abs(v - vs[0]) < 1e-9)) continue;
    const sp = span(k);
    if (!(sp > 0)) continue;
    const pts: [number, number][] = [];
    vs.forEach((v, i) => {
      const off = +((v - vs[0]) / sp).toFixed(4);
      pts.push([+(i * step).toFixed(4), off]);
      if (hold > 0.01 && e !== 'step') pts.push([+((i + Math.min(0.95, hold)) * step).toFixed(4), off]);
    });
    anims[k] = { m: 'keys', b: bars, e, k: pts };
    base[k] = vs[0];
  }
  return { anims, base };
}
