// Particle sound: the field plays back. Loaded only when Sound is switched on,
// so with it off there is no audio context, no nodes and no per-frame work.
//
// Everything follows one slowly moving chord progression, so the layers
// harmonise and the sound goes somewhere instead of sitting on one chord:
//   strings  invisible vertical strings that ring when particles cross them
//   pad      soft chord voices that swell with the field's energy, silent when calm
//   steps    the screen as a step sequencer: each column plays where particles crowd
//   chimes   a note when a particle bounces off an edge or obstacle
//   grains   tiny noise grains from random particles: rain, wind, crackle
//   scan     a line sweeps across and plays the particles it crosses
//   touch    your finger plays a gliding tone; bursts add a drum hit
//   accents  a strum on scene change, a whoosh when a shape forms, sparkles on births
// Notes come in phrases with rests between them (busier field, longer
// phrases), each particle's colour can pick its instrument, and the number of
// notes is capped so thousands of particles can't turn into noise.

export type SndScale = 'pentatonic' | 'major' | 'minor' | 'dorian' | 'blues' | 'japanese' | 'whole';
export type Voice = 'marimba' | 'bell' | 'pluck' | 'glass' | 'kalimba' | 'epiano' | 'vibes' | 'musicbox' | 'harp' | 'steel' | 'flute' | 'synth' | 'koto' | 'guitar' | 'nylon' | 'sitar' | 'mandolin' | 'banjo' | 'pizz' | 'violin' | 'cello' | 'piano' | 'clav' | 'xylo' | 'chip' | 'acid' | 'organ' | 'bubble' | 'wind' | 'celesta' | 'tubular' | 'crystal' | 'tri' | 'gong' | 'wood' | 'drop' | 'bird' | 'frog' | 'talkdrum' | 'bowl' | 'rave' | 'trance' | 'hoover' | 'darkpiano' | 'square' | 'vox' | 'synbrass' | 'eguitar' | 'sax' | 'trumpet' | 'harpsi' | 'accordion' | 'oud' | 'shaku' | 'hang' | 'duduk' | 'glock' | 'church' | 'belltree' | 'laser' | 'revcym' | 'crotale' | 'templeblock' | 'cowbell' | 'ice' | 'rainstick' | 'ridebell';
// The chimes' own sound, or 'same' to play whatever the strings play.
export type HitSound = 'same' | Voice;
// Accent effects: one-shots instead of the strummed chord.
export type AccFx = 'horn' | 'scratch' | 'siren' | 'riser' | 'boom';
const ACC_FX = new Set<string>(['horn', 'scratch', 'siren', 'riser', 'boom']);
// What each grain is: dust (filtered noise), notes, rain, bubbles, vinyl or wood.
/** The Lo-fi filter's kind: tape (soft top, a little hiss), vinyl (crackle),
 * radio (thin, mid-only), crush (fewer bits, no noise) or muffle (deep low-pass). */
export type LofiMode = 'tape' | 'vinyl' | 'radio' | 'crush' | 'muffle';
export type GrainSound = 'dust' | 'notes' | 'rain' | 'bubbles' | 'vinyl' | 'wood' | 'sand' | 'crickets' | 'sparks' | 'glass' | 'keys' | 'static' | 'geiger' | 'fire' | 'ice' | 'cicadas' | 'data' | 'hum';
/** Which particles make the grains: any at random, the fast movers, or the ones that bounce. */
export type GrainFrom = 'any' | 'fast' | 'bounce';
export type HitFrom = 'any' | 'bounce' | 'edge' | 'fast';
export type GrainGrid = 'auto' | 'free' | '16' | '8';
export type Band = 'colour' | 'lounge' | 'world' | 'fairy' | 'temple' | 'woods' | 'rain' | 'retro' | 'breeze' | 'strings';
export type SndTimbre = Band | Voice;
export type SndMusic = 'free' | 'room' | 'along';
export type SndProg = 'still' | 'calm' | 'pop' | 'drift' | 'mystic' | 'custom';
export type BassSound = 'synth' | 'sub' | 'round' | 'upright' | 'fingered' | 'picked' | 'slap' | 'fm' | 'moog' | 'pulse' | 'acid' | 'reese' | 'wobble' | 'fuzz' | 'house' | '808' | 'dist808' | 'growl' | 'rubber' | 'deep' | 'fretless' | 'brass' | 'psy' | 'chip' | 'hoover' | 'donk' | 'neuro' | 'square' | 'juno' | 'ebm' | 'metal' | 'siren';
import { loadEngines, engineOsc, WORKLET_ENGINES, Ladder, type Engine, type Osc, type VoiceHint } from './engines.ts';
import { bandsOf } from './audio.ts';
import { KITS, GENRES, genreById, stepHit, DRUM_ROWS, type DrumKit, type DrumRow, type Body } from './drums.ts';
export type { DrumKit };
export type PadSound = 'soft' | 'strings' | 'organ' | 'choir' | 'shimmer' | 'warm' | 'tape' | 'glass' | 'bowed' | 'dark' | 'air' | 'brass' | 'reed' | 'hollow' | 'ooh' | 'cello' | 'ice' | 'pwm' | 'velvet' | 'analog' | 'vox' | 'drone' | 'mist' | 'supersaw' | 'harmonium' | 'cosmic' | 'gated' | 'reverse' | 'sweep' | 'bells' | 'ocean' | 'whisper' | 'throat' | 'frozen' | 'wind' | 'rain' | 'whale' | 'crickets' | 'storm' | 'horror' | 'chant' | 'factory' | 'juno' | 'epic' | 'vocoder' | 'shepard' | 'granular';
export type SndChordMove = 'bars' | 'energy' | 'burst' | 'song';
/** Held sounds sing while the finger is down; the rest are the struck voices, played as you land and cross notes. */
export type TouchSound = 'theremin' | 'lead' | 'pad' | 'organ' | 'hoover-h' | 'vocoder' | 'cello-h' | 'sax-h' | Voice;
export type TouchMode = 'glide' | 'notes' | 'chord';
const HELD: Record<string, { a: OscillatorType; b: OscillatorType; ratio: number; mix: number; q: number; attack: number; gain: number }> = {
  theremin: { a: 'sine', b: 'triangle', ratio: 2, mix: 0.3, q: 0.7, attack: 0.03, gain: 1 },
  lead: { a: 'sawtooth', b: 'square', ratio: 1.005, mix: 0.45, q: 5, attack: 0.02, gain: 0.55 },
  pad: { a: 'triangle', b: 'sawtooth', ratio: 1.008, mix: 0.35, q: 1, attack: 0.25, gain: 0.8 },
  organ: { a: 'sine', b: 'sine', ratio: 2, mix: 0.6, q: 0.7, attack: 0.015, gain: 0.85 },
  'hoover-h': { a: 'sawtooth', b: 'sawtooth', ratio: 0.503, mix: 0.6, q: 2, attack: 0.05, gain: 0.5 },
  vocoder: { a: 'sawtooth', b: 'square', ratio: 1.003, mix: 0.5, q: 8, attack: 0.03, gain: 0.6 },
  'cello-h': { a: 'sawtooth', b: 'sawtooth', ratio: 1.004, mix: 0.5, q: 1.5, attack: 0.18, gain: 0.6 },
  'sax-h': { a: 'sawtooth', b: 'square', ratio: 2, mix: 0.25, q: 3, attack: 0.05, gain: 0.6 },
};
export const isHeldTouch = (s: string) => s in HELD;
interface TouchVoice {
  osc: OscillatorNode;
  osc2: OscillatorNode;
  mix: GainNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  pan: StereoPannerNode;
  lfo: OscillatorNode;
  vib: GainNode;
  sound: string;
  id: number;
  x: number;
  y: number;
  speed: number;
  deg: number;
  on: boolean;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SCALES: Record<SndScale, number[]> = {
  pentatonic: [0, 2, 4, 7, 9],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  blues: [0, 3, 5, 6, 7, 10],
  japanese: [0, 1, 5, 7, 8],
  whole: [0, 2, 4, 6, 8, 10],
};
// Chord roots as scale steps; each chord stacks every other step on its root.
const PROGS: Record<Exclude<SndProg, 'custom'>, number[]> = {
  still: [0],
  calm: [0, 3],
  pop: [0, 4, 5, 3],
  drift: [0, 5, 3, 4],
  mystic: [0, 1, 0, 6],
};
// By colour: the palette's colours are split between the four instruments of a band.
const BANDS: Record<Band, Voice[]> = {
  colour: ['marimba', 'bell', 'pluck', 'glass'],
  lounge: ['epiano', 'vibes', 'harp', 'flute'],
  world: ['kalimba', 'steel', 'koto', 'musicbox'],
  fairy: ['celesta', 'musicbox', 'crystal', 'glass'],
  temple: ['gong', 'tubular', 'koto', 'bell'],
  woods: ['wood', 'marimba', 'kalimba', 'pluck'],
  rain: ['drop', 'pluck', 'glass', 'celesta'],
  retro: ['synth', 'tri', 'epiano', 'crystal'],
  breeze: ['wind', 'flute', 'harp', 'vibes'],
  strings: ['cello', 'guitar', 'mandolin', 'violin'],
};
// Each instrument is two oscillators, sometimes with FM, a filter sweep or a
// wobble: cheap enough to play dozens at once.
interface VoiceDef {
  type: OscillatorType; // the body
  ratio: number; // the second partial (a multiple of the note)
  level: number; // how loud that partial starts
  fade: number; // how soon it fades, as a share of the decay
  decay: number; // seconds, for a middle note
  attack?: number;
  octave?: number; // play this many octaves up
  fm?: [number, number]; // modulator ratio, depth (× the note), fading fast
  sweep?: [number, number]; // low-pass from, to (Hz)
  wobble?: [number, number]; // tremolo rate (Hz), depth
  vibrato?: number; // cents
  bend?: number; // starts this many cents sharp and drops into tune
  gain?: number;
  /** A plucked string (Karplus-Strong): pick brightness 0…1, and how much each pass keeps (ring). */
  ks?: { bright: number; keep: number };
  thick?: number; // two more saws this many cents either side (a supersaw)
  drive?: number; // saturation (an amp)
  formant?: [hz: number, q: number]; // a vowel or a horn's body
  noise?: number; // breath on top (winds)
  tone?: number; // the oscillators' level (0: only the noise)
  glide?: number; // seconds the bend takes
  rev?: boolean; // played backwards: swells up, then stops
}
const VOICES: Record<Voice, VoiceDef> = {
  marimba: { type: 'sine', ratio: 3.9, level: 0.5, fade: 0.08, decay: 0.7 },
  bell: { type: 'sine', ratio: 2.76, level: 0.35, fade: 0.3, decay: 1.5 },
  pluck: { type: 'triangle', ratio: 2, level: 0.15, fade: 0.3, decay: 0.55 },
  glass: { type: 'sine', ratio: 4.07, level: 0.35, fade: 0.3, decay: 2, attack: 0.02 },
  kalimba: { type: 'sine', ratio: 6.2, level: 0.45, fade: 0.05, decay: 0.9, fm: [1, 0.4] },
  epiano: { type: 'sine', ratio: 14, level: 0.06, fade: 0.05, decay: 1.7, fm: [1, 1.6] },
  vibes: { type: 'sine', ratio: 4, level: 0.15, fade: 0.2, decay: 2.2, wobble: [5.5, 0.35] },
  musicbox: { type: 'sine', ratio: 3, level: 0.3, fade: 0.25, decay: 1.2, octave: 1, gain: 0.8 },
  harp: { type: 'triangle', ratio: 2, level: 0.3, fade: 0.2, decay: 1.4, sweep: [5000, 600] },
  steel: { type: 'sine', ratio: 1.99, level: 0.55, fade: 0.4, decay: 0.9, fm: [3, 0.5] },
  flute: { type: 'sine', ratio: 2, level: 0.12, fade: 1, decay: 0.9, attack: 0.07, vibrato: 12, octave: 1, gain: 0.8 },
  synth: { type: 'sawtooth', ratio: 1.006, level: 0.6, fade: 1, decay: 0.6, sweep: [3200, 350], gain: 0.95 },
  koto: { type: 'sawtooth', ratio: 2, level: 0.2, fade: 0.15, decay: 1.1, sweep: [2600, 500], bend: 40, gain: 1 },
  // Strings: plucked ones are a modelled string; bowed ones a swelling saw.
  guitar: { type: 'triangle', ratio: 2, level: 0, fade: 0.2, decay: 2.2, ks: { bright: 0.7, keep: 0.996 }, gain: 1.5 },
  nylon: { type: 'triangle', ratio: 2, level: 0, fade: 0.2, decay: 1.8, ks: { bright: 0.35, keep: 0.995 }, gain: 1.7 },
  sitar: { type: 'triangle', ratio: 2, level: 0, fade: 0.2, decay: 2.6, ks: { bright: 0.95, keep: 0.998 }, bend: 30, wobble: [0.7, 0.12], gain: 1.3 },
  mandolin: { type: 'triangle', ratio: 2, level: 0, fade: 0.2, decay: 1, ks: { bright: 0.8, keep: 0.993 }, wobble: [13, 0.55], octave: 1, gain: 1.4 },
  banjo: { type: 'triangle', ratio: 2, level: 0, fade: 0.2, decay: 0.7, ks: { bright: 1, keep: 0.988 }, gain: 1.4 },
  pizz: { type: 'triangle', ratio: 2, level: 0, fade: 0.2, decay: 0.45, ks: { bright: 0.3, keep: 0.985 }, gain: 1.9 },
  violin: { type: 'sawtooth', ratio: 1.004, level: 0.5, fade: 1, decay: 1.6, attack: 0.12, vibrato: 14, sweep: [3800, 2000], gain: 0.6 },
  cello: { type: 'sawtooth', ratio: 1.003, level: 0.5, fade: 1, decay: 2, attack: 0.15, vibrato: 10, octave: -1, sweep: [1900, 900], gain: 0.75 },
  // Keys and blips (Steps and Strings).
  piano: { type: 'triangle', ratio: 2, level: 0.35, fade: 0.25, decay: 1.6, fm: [2, 0.2], sweep: [5200, 900], gain: 1.15 },
  clav: { type: 'square', ratio: 3, level: 0.3, fade: 0.2, decay: 0.35, sweep: [4200, 700], gain: 0.7 },
  xylo: { type: 'sine', ratio: 3, level: 0.7, fade: 0.05, decay: 0.35, octave: 1, gain: 1.2 },
  chip: { type: 'square', ratio: 2, level: 0, fade: 0.1, decay: 0.22, gain: 0.5 },
  acid: { type: 'sawtooth', ratio: 1.01, level: 0.4, fade: 1, decay: 0.3, sweep: [5200, 220], gain: 0.9 },
  organ: { type: 'square', ratio: 2, level: 0.5, fade: 1, decay: 0.7, attack: 0.008, gain: 0.5 },
  bubble: { type: 'sine', ratio: 2, level: 0.05, fade: 0.2, decay: 0.18, octave: 1, bend: 900, gain: 1.8 },
  // Chime sounds: bright, ringing, a little inharmonic.
  wind: { type: 'sine', ratio: 5.4, level: 0.3, fade: 0.35, decay: 2.8, octave: 1, wobble: [3, 0.12], gain: 1.1 },
  celesta: { type: 'sine', ratio: 4, level: 0.22, fade: 0.12, decay: 1.1, octave: 1, fm: [1, 0.25], gain: 1.1 },
  tubular: { type: 'sine', ratio: 2.0, level: 0.4, fade: 0.45, decay: 3.2, fm: [3.5, 0.3], gain: 1.1 },
  crystal: { type: 'sine', ratio: 5.4, level: 0.4, fade: 0.5, decay: 2.5, octave: 1, wobble: [7, 0.15], gain: 0.95 },
  tri: { type: 'sine', ratio: 5.1, level: 0.5, fade: 0.6, decay: 2.2, octave: 2, fm: [7.3, 0.3], gain: 0.8 },
  gong: { type: 'sine', ratio: 1.48, level: 0.5, fade: 0.8, decay: 3.5, octave: -1, fm: [1.41, 0.8], wobble: [0.8, 0.25], gain: 1.3 },
  wood: { type: 'triangle', ratio: 2.7, level: 0.6, fade: 0.1, decay: 0.18, gain: 2.6 },
  drop: { type: 'sine', ratio: 2, level: 0.1, fade: 0.2, decay: 0.3, octave: 1, bend: -700, gain: 2 },
  // Living sounds: like Bubbles, the pitch moves inside every note.
  bird: { type: 'sine', ratio: 2, level: 0.06, fade: 0.2, decay: 0.2, octave: 2, bend: -1200, vibrato: 45, gain: 1.1 },
  frog: { type: 'triangle', ratio: 2, level: 0.35, fade: 0.4, decay: 0.3, octave: -1, bend: -250, wobble: [26, 0.85], sweep: [1600, 500], gain: 2 },
  talkdrum: { type: 'sine', ratio: 1.5, level: 0.25, fade: 0.15, decay: 0.55, bend: 600, fm: [1.6, 0.5], gain: 2.2 },
  bowl: { type: 'sine', ratio: 2.76, level: 0.35, fade: 0.8, decay: 3.6, attack: 0.02, wobble: [1.4, 0.35], fm: [5.4, 0.04], gain: 1.1 },
  // Club leads.
  rave: { type: 'sawtooth', ratio: 1.498, level: 0.7, fade: 1, decay: 0.35, sweep: [6000, 700], gain: 0.8 },
  trance: { type: 'sawtooth', ratio: 1.007, level: 0.8, fade: 1, decay: 0.9, thick: 22, sweep: [7000, 1800], gain: 0.55 },
  hoover: { type: 'sawtooth', ratio: 0.5, level: 0.6, fade: 1, decay: 0.8, bend: -500, thick: 30, sweep: [3000, 1200], gain: 0.55 },
  square: { type: 'square', ratio: 1.005, level: 0.5, fade: 1, decay: 0.6, vibrato: 8, sweep: [4500, 1500], gain: 0.55 },
  vox: { type: 'sawtooth', ratio: 2, level: 0.2, fade: 0.5, decay: 0.3, formant: [850, 5], bend: -150, gain: 2 },
  synbrass: { type: 'sawtooth', ratio: 1.004, level: 0.6, fade: 1, decay: 0.9, attack: 0.04, sweep: [600, 2800], gain: 0.75 },
  darkpiano: { type: 'triangle', ratio: 2, level: 0.3, fade: 0.25, decay: 2.4, octave: -1, fm: [2, 0.3], sweep: [2500, 450], gain: 1.3 },
  // Bands and the world.
  eguitar: { type: 'triangle', ratio: 2, level: 0, fade: 0.2, decay: 2.4, ks: { bright: 0.85, keep: 0.997 }, drive: 3, gain: 0.8 },
  sax: { type: 'sawtooth', ratio: 2, level: 0.3, fade: 1, decay: 1, attack: 0.05, vibrato: 14, formant: [1100, 2.5], noise: 0.3, sweep: [2500, 1400], gain: 1.2 },
  trumpet: { type: 'sawtooth', ratio: 1.002, level: 0.4, fade: 1, decay: 0.9, attack: 0.03, vibrato: 8, sweep: [1200, 4000], formant: [1400, 1.5], gain: 0.85 },
  harpsi: { type: 'square', ratio: 2, level: 0.5, fade: 0.3, decay: 1, sweep: [8000, 2000], gain: 0.6 },
  accordion: { type: 'square', ratio: 1.006, level: 0.6, fade: 1, decay: 1, attack: 0.04, wobble: [6, 0.15], formant: [1500, 1.2], gain: 0.8 },
  oud: { type: 'triangle', ratio: 2, level: 0, fade: 0.2, decay: 1.3, ks: { bright: 0.6, keep: 0.993 }, bend: 40, gain: 1.5 },
  shaku: { type: 'sine', ratio: 2, level: 0.15, fade: 1, decay: 1.2, attack: 0.12, vibrato: 18, bend: -80, noise: 0.6, gain: 0.9 },
  hang: { type: 'sine', ratio: 2, level: 0.4, fade: 0.3, decay: 1.8, fm: [2, 0.15], gain: 1.2 },
  // More chimes.
  glock: { type: 'sine', ratio: 2.76, level: 0.5, fade: 0.2, decay: 1.6, octave: 2, gain: 0.9 },
  church: { type: 'sine', ratio: 1.19, level: 0.5, fade: 0.7, decay: 4.5, octave: -1, fm: [2, 0.5], wobble: [0.9, 0.2], gain: 1.3 },
  belltree: { type: 'sine', ratio: 5.4, level: 0.4, fade: 0.5, decay: 1.6, octave: 2, bend: 1200, glide: 0.5, wobble: [18, 0.5], gain: 0.9 },
  laser: { type: 'sawtooth', ratio: 1.5, level: 0.3, fade: 0.5, decay: 0.3, octave: 1, bend: 2400, glide: 0.22, sweep: [6000, 1500], gain: 0.6 },
  revcym: { type: 'sine', ratio: 2, level: 0, fade: 1, decay: 1.4, octave: 2, tone: 0, noise: 4, rev: true, gain: 1 },
  duduk: { type: 'sawtooth', ratio: 1.003, level: 0.4, fade: 1, decay: 1.4, attack: 0.1, vibrato: 10, bend: -60, formant: [700, 3], noise: 0.15, sweep: [1800, 900], gain: 1.3 },
  // Percussion that rings on bounces (Chimes).
  crotale: { type: 'sine', ratio: 2.92, level: 0.45, fade: 0.7, decay: 3, octave: 2, wobble: [4, 0.08], gain: 0.75 },
  templeblock: { type: 'triangle', ratio: 1.5, level: 0.7, fade: 0.1, decay: 0.16, sweep: [3200, 800], gain: 2.6 },
  cowbell: { type: 'square', ratio: 1.48, level: 0.9, fade: 0.6, decay: 0.35, sweep: [2600, 1300], gain: 0.8 },
  ice: { type: 'sine', ratio: 5.9, level: 0.6, fade: 0.25, decay: 0.25, octave: 2, fm: [3.1, 0.2], gain: 1 },
  // Rainstick: a grain of sand per bounce, so the trickle swells with how many bounce.
  rainstick: { type: 'sine', ratio: 2, level: 0, fade: 1, decay: 0.22, octave: 2, tone: 0, noise: 3, gain: 0.9 },
  ridebell: { type: 'sine', ratio: 2.4, level: 0.5, fade: 0.5, decay: 1.8, octave: 1, fm: [3.7, 0.6], noise: 0.15, gain: 0.8 },
};

// Bass sounds, built like a synth patch: a few oscillators (detuned for
// width, an octave down for weight), optional FM, saturation before a
// 2- or 4-pole low-pass whose envelope snaps open and closes, an amp
// envelope, and a clean mono sine underneath so the low end stays solid.
type BassOsc = [type: OscillatorType, ratio: number, cents: number, gain: number, pan?: number];
interface BassDef {
  osc: BassOsc[];
  sub: number; // clean sine underneath (mono)
  subOct?: number; // the sine's octave (-1 = an octave down)
  cut: number; // filter resting point, Hz (at A1, tracks the note)
  env: number; // filter starts this many times higher…
  fdec: number; // …and falls back in about this many seconds
  q: number;
  poles: 2 | 4;
  open: number; // the field's energy opens the filter this much
  drive?: number; // saturation before the filter (harmonics phones can play)
  fuzz?: number; // saturation after it
  fm?: [ratio: number, index: number, decay: number]; // a sine modulator: the FM growl or slap
  wob?: number; // filter wobble, cycles per beat
  drift?: number; // random cents per note, like an old analog synth
  attack: number;
  decay: number;
  sustain: number; // 0..1 of the peak
  release: number;
  ring?: number; // the longest a note rings (plucked strings die away)
  click?: number; // pick or finger noise, band Hz
  drop?: number; // cents the note starts sharp
  punch?: number; // starts this many times higher and falls fast (an 808's thump)
  scoop?: number; // cents the note starts flat and rises from (a hoover's swoop)
  vib?: [perBeat: number, cents: number]; // pitch swings in time with the beat (a dub siren)
  sweep?: number; // filter drifts slowly up and down, Hz (a neuro reese moving)
  cab?: number; // a speaker cabinet's tone after the dirt (set by Drive)
  ks?: { bright: number; keep: number; pos: number; damp: number }; // a modelled string instead of the oscillators (pick brightness, how much each pass keeps, where it's plucked, how fast its highs die)
  gain: number;
}
const BASSES: Record<BassSound, BassDef> = {
  synth: { osc: [['sawtooth', 1, -7, 0.5], ['sawtooth', 1, 7, 0.5]], sub: 0.7, cut: 260, env: 6, fdec: 0.12, q: 2.5, poles: 4, open: 2.5, drive: 1.5, attack: 0.005, decay: 0.3, sustain: 0.6, release: 0.08, gain: 1.25 },
  sub: { osc: [['sine', 1, 0, 1]], sub: 0, cut: 1200, env: 1, fdec: 0.1, q: 0.5, poles: 2, open: 0, drive: 1.8, attack: 0.01, decay: 0.4, sustain: 0.9, release: 0.1, gain: 0.9 },
  round: { osc: [['triangle', 1, 0, 0.7], ['sine', 2, 0, 0.15]], sub: 0.6, cut: 600, env: 2, fdec: 0.2, q: 0.7, poles: 2, open: 1, attack: 0.015, decay: 0.5, sustain: 0.75, release: 0.12, gain: 1 },
  upright: { ks: { bright: 0.12, keep: 0.995, pos: 0.27, damp: 0.9 }, osc: [['triangle', 1, 0, 0.6], ['sine', 2, 3, 0.2], ['sine', 3, -4, 0.06]], sub: 0.5, cut: 900, env: 3, fdec: 0.07, q: 1.2, poles: 2, open: 0.5, attack: 0.004, decay: 0.35, sustain: 0.35, release: 0.15, ring: 0.9, click: 900, drop: 30, gain: 1.7 },
  fingered: { ks: { bright: 0.25, keep: 0.997, pos: 0.2, damp: 0.85 }, osc: [['triangle', 1, 0, 0.7], ['sawtooth', 1, 0, 0.12]], sub: 0.5, cut: 500, env: 2.5, fdec: 0.06, q: 0.9, poles: 2, open: 0.6, drive: 1.3, attack: 0.006, decay: 0.5, sustain: 0.4, release: 0.2, ring: 1.2, click: 700, drop: 15, gain: 1.7 },
  picked: { ks: { bright: 0.7, keep: 0.997, pos: 0.11, damp: 0.6 }, osc: [['sawtooth', 1, 0, 0.45], ['triangle', 1, 3, 0.35]], sub: 0.5, cut: 700, env: 4, fdec: 0.08, q: 2, poles: 2, open: 1.5, drive: 1.5, attack: 0.002, decay: 0.25, sustain: 0.4, release: 0.1, ring: 1.4, click: 2500, gain: 1.6 },
  slap: { ks: { bright: 0.95, keep: 0.995, pos: 0.07, damp: 0.35 }, osc: [['sine', 1, 0, 1]], fm: [2, 5, 0.03], sub: 0.3, cut: 5000, env: 1, fdec: 0.1, q: 0.5, poles: 2, open: 0, attack: 0.001, decay: 0.18, sustain: 0.3, release: 0.08, ring: 0.8, click: 3200, drop: 40, gain: 1.9 },
  fm: { osc: [['sine', 1, 0, 1]], fm: [1, 3.5, 0.08], sub: 0.4, cut: 4000, env: 1, fdec: 0.1, q: 0.5, poles: 2, open: 0, drive: 1.2, attack: 0.002, decay: 0.3, sustain: 0.45, release: 0.1, gain: 1.2 },
  moog: { osc: [['sawtooth', 1, -5, 0.45], ['sawtooth', 1, 5, 0.45], ['square', 0.5, 0, 0.3]], sub: 0.4, cut: 220, env: 8, fdec: 0.25, q: 4, poles: 4, open: 2, drive: 2.2, drift: 6, attack: 0.004, decay: 0.4, sustain: 0.55, release: 0.1, gain: 1.1 },
  pulse: { osc: [['square', 1, -4, 0.5], ['square', 1, 4, 0.4]], sub: 0.6, cut: 400, env: 5, fdec: 0.15, q: 3, poles: 4, open: 2, drift: 4, drive: 1.5, attack: 0.004, decay: 0.35, sustain: 0.6, release: 0.08, gain: 1.1 },
  acid: { osc: [['sawtooth', 1, 0, 1]], sub: 0.3, cut: 200, env: 14, fdec: 0.16, q: 12, poles: 4, open: 4, drive: 2, fuzz: 1.5, attack: 0.003, decay: 0.2, sustain: 0.7, release: 0.05, gain: 1.1 },
  reese: { osc: [['sawtooth', 1, -18, 0.35, -0.5], ['sawtooth', 1, 0, 0.35], ['sawtooth', 1, 19, 0.35, 0.5]], sub: 0.9, cut: 700, env: 1.5, fdec: 0.4, q: 1.5, poles: 4, open: 1.5, drive: 2.5, attack: 0.01, decay: 0.6, sustain: 0.85, release: 0.12, gain: 1 },
  wobble: { osc: [['sawtooth', 1, -9, 0.5], ['square', 1, 9, 0.4]], sub: 0.9, cut: 300, env: 1, fdec: 0.1, q: 8, poles: 2, open: 1, wob: 2, drive: 2, fuzz: 2, attack: 0.005, decay: 0.4, sustain: 0.9, release: 0.08, gain: 1 },
  fuzz: { osc: [['sawtooth', 1, 0, 0.6], ['square', 0.5, 0, 0.4]], sub: 0.7, cut: 900, env: 3, fdec: 0.1, q: 1, poles: 2, open: 1, drive: 6, fuzz: 3, attack: 0.003, decay: 0.3, sustain: 0.8, release: 0.06, gain: 0.8 },
  house: { osc: [['sine', 1, 0, 0.7], ['sine', 2, 0, 0.35], ['sine', 3, 0, 0.12]], sub: 0.5, cut: 2500, env: 1, fdec: 0.1, q: 0.5, poles: 2, open: 0, attack: 0.006, decay: 0.2, sustain: 0.7, release: 0.06, click: 1500, gain: 1.1 },
  dist808: { osc: [['sine', 1, 0, 1]], sub: 0.3, cut: 1800, env: 1, fdec: 0.1, q: 0.6, poles: 2, open: 0, drive: 8, fuzz: 2, punch: 2.5, attack: 0.002, decay: 1.2, sustain: 0.6, release: 0.2, gain: 0.75 },
  growl: { osc: [['sawtooth', 1, 0, 0.8]], fm: [1.5, 4, 0.4], sub: 0.8, cut: 900, env: 2, fdec: 0.2, q: 6, poles: 4, open: 2, drive: 3, fuzz: 2, attack: 0.005, decay: 0.5, sustain: 0.8, release: 0.08, gain: 0.8 },
  rubber: { osc: [['square', 1, 0, 0.8]], sub: 0.6, cut: 300, env: 10, fdec: 0.06, q: 3, poles: 4, open: 1.5, drive: 1.4, attack: 0.002, decay: 0.15, sustain: 0.2, release: 0.06, gain: 1.35 },
  deep: { osc: [['sawtooth', 1, -4, 0.5], ['sawtooth', 1, 4, 0.5]], sub: 0.9, cut: 170, env: 2, fdec: 0.3, q: 1, poles: 4, open: 0.6, drive: 1.3, attack: 0.008, decay: 0.5, sustain: 0.8, release: 0.12, gain: 1.25 },
  fretless: { ks: { bright: 0.15, keep: 0.998, pos: 0.24, damp: 0.88 }, osc: [['triangle', 1, 0, 0.7], ['sine', 2, 4, 0.25]], sub: 0.5, cut: 800, env: 2, fdec: 0.15, q: 1.4, poles: 2, open: 0.5, drive: 1.2, attack: 0.03, decay: 0.8, sustain: 0.6, release: 0.25, ring: 2, drop: 60, gain: 1.6 },
  brass: { osc: [['sawtooth', 1, -3, 0.5], ['sawtooth', 1, 3, 0.4]], sub: 0.4, cut: 380, env: 3, fdec: 0.12, q: 1.2, poles: 2, open: 1, drive: 1.4, attack: 0.025, decay: 0.4, sustain: 0.8, release: 0.1, gain: 1.1 },
  psy: { osc: [['sawtooth', 1, 0, 0.9]], sub: 0.6, cut: 350, env: 8, fdec: 0.05, q: 2, poles: 4, open: 1.5, drive: 1.6, attack: 0.001, decay: 0.12, sustain: 0.3, release: 0.03, click: 3000, gain: 1.3 },
  chip: { osc: [['square', 1, 0, 0.8]], sub: 0.3, cut: 5000, env: 1, fdec: 0.1, q: 0.5, poles: 2, open: 0, attack: 0.001, decay: 0.2, sustain: 0.7, release: 0.04, gain: 0.7 },
  hoover: { osc: [['sawtooth', 1, -25, 0.3, -0.6], ['sawtooth', 1, 0, 0.3], ['sawtooth', 1, 25, 0.3, 0.6], ['sawtooth', 0.5, 12, 0.25]], sub: 0.7, cut: 900, env: 2, fdec: 0.3, q: 1.5, poles: 2, open: 1.5, drive: 2, scoop: 700, attack: 0.01, decay: 0.5, sustain: 0.85, release: 0.15, gain: 0.85 },
  donk: { osc: [['square', 1, 0, 0.5], ['sine', 2, 0, 0.3]], sub: 0.4, cut: 1100, env: 3, fdec: 0.04, q: 7, poles: 2, open: 1, drive: 1.5, punch: 1.6, attack: 0.001, decay: 0.12, sustain: 0.1, release: 0.04, ring: 0.3, gain: 1.4 },
  neuro: { osc: [['sawtooth', 1, -22, 0.35, -0.5], ['sawtooth', 1, 0, 0.35], ['sawtooth', 1, 21, 0.35, 0.5]], sub: 0.9, cut: 450, env: 1.2, fdec: 0.4, q: 5, poles: 4, open: 1.5, sweep: 0.35, drive: 3, fuzz: 1.8, attack: 0.01, decay: 0.6, sustain: 0.9, release: 0.1, gain: 0.85 },
  square: { osc: [['square', 1, 0, 0.8]], sub: 0.7, cut: 1600, env: 1.5, fdec: 0.1, q: 0.7, poles: 2, open: 0.5, drive: 1.3, attack: 0.002, decay: 0.3, sustain: 0.75, release: 0.05, gain: 0.95 },
  juno: { osc: [['sawtooth', 1, -6, 0.4, -0.3], ['square', 1, 6, 0.35, 0.3], ['square', 0.5, 0, 0.3]], sub: 0.5, cut: 320, env: 4, fdec: 0.18, q: 2.5, poles: 4, open: 1.5, drift: 3, drive: 1.2, attack: 0.004, decay: 0.4, sustain: 0.6, release: 0.12, gain: 1.15 },
  ebm: { osc: [['sawtooth', 1, 0, 0.9]], sub: 0.5, cut: 380, env: 6, fdec: 0.07, q: 3, poles: 4, open: 1.5, drive: 2.2, attack: 0.001, decay: 0.15, sustain: 0.35, release: 0.03, gain: 1.25 },
  metal: { osc: [['sine', 1, 0, 1]], fm: [1.41, 6, 0.15], sub: 0.6, cut: 2500, env: 1.5, fdec: 0.1, q: 1, poles: 2, open: 0.5, drive: 2, attack: 0.002, decay: 0.35, sustain: 0.5, release: 0.08, gain: 0.9 },
  siren: { osc: [['sawtooth', 1, 0, 0.5], ['sine', 1, 0, 0.5]], sub: 0.7, cut: 700, env: 2, fdec: 0.2, q: 3, poles: 2, open: 1, vib: [2, 120], drive: 1.6, attack: 0.02, decay: 0.6, sustain: 0.85, release: 0.2, gain: 1 },
  '808': { osc: [['sine', 1, 0, 1]], sub: 0, cut: 2000, env: 1, fdec: 0.1, q: 0.5, poles: 2, open: 0, drive: 3, punch: 2.2, attack: 0.002, decay: 1.2, sustain: 0.6, release: 0.2, gain: 1.0 },
};

// Analog-style waves for the bass (Wavetable motion). 128 overtones, so even
// a low note keeps its top; rolled off softly (bright) or early (warm); each
// overtone's phase a fixed touch off, which rounds the wave's sharp corners
// the way a real oscillator's are; the square a hair off 50% (a few evens).
type AnalogWave = 'asaw' | 'asq' | 'asawW' | 'asqW';
function analogWaves(ctx: BaseAudioContext): Record<AnalogWave, PeriodicWave> {
  const n = 128;
  const make = (amp: (h: number) => number, roll: number) => {
    const re = new Float32Array(n + 1), im = new Float32Array(n + 1);
    for (let h = 1; h <= n; h++) {
      const a = amp(h) / (1 + (h / roll) ** 2);
      const ph = 0.35 * Math.sin(h * 2.39996); // the golden angle: spread, never random
      re[h] = a * Math.sin(ph);
      im[h] = a * Math.cos(ph);
    }
    return ctx.createPeriodicWave(re, im);
  };
  const saw = (h: number) => 1 / h;
  const sq = (h: number) => (h % 2 ? 1 : 0.07) / h;
  return { asaw: make(saw, 60), asq: make(sq, 60), asawW: make(saw, 7), asqW: make(sq, 7) };
}

// Bass shape (Snap, Resonance, Drive, Decay, Width): the sound's own patch,
// pushed either way. All 0 is the patch exactly as it comes.
const shaped = new Map<string, BassDef>();
function shapeBass(B: BassDef, S?: [number, number, number, number, number]): BassDef {
  if (!S || S.every((v) => !v)) return B;
  const key = `${Object.keys(BASSES).find((k) => BASSES[k as BassSound] === B)}:${S.join(',')}`;
  let o = shaped.get(key);
  if (o) return o;
  const [snap, res, grit, dec, wide] = S;
  o = { ...B };
  // Snap: the filter opens wider and closes faster on each note (or hardly moves).
  o.env = Math.max(1, 1 + (B.env - 1) * 2 ** (snap * 1.5));
  if (snap > 0) o.env = Math.max(o.env, 1 + 9 * snap);
  o.fdec = B.fdec * 2 ** (-snap * 0.9);
  // A filter that barely closes can't be heard to snap: pull its resting point down.
  if (snap > 0 && B.cut > 1500) o.cut = B.cut * 2 ** (-snap * 2);
  // Resonance: the filter's peak.
  o.q = Math.min(20, Math.max(0.3, B.q * 2 ** (res * 2), res > 0 ? 1 + 10 * res : 0));
  if (res > 0 && B.cut > 1500) o.cut = Math.min(o.cut, B.cut * 2 ** (-res * 1.5));
  // Drive: dirt before the filter (and after it, when the patch has fuzz), a
  // speaker cabinet with it; cleaner the other way. Louder dirt is evened out.
  const d0 = B.drive ?? 1;
  if (grit >= 0) {
    o.drive = Math.max(1, d0) * 2 ** (grit * 2.5);
    if (B.fuzz || grit > 0.5) o.fuzz = Math.max(1, B.fuzz ?? 1) * 2 ** (Math.max(0, grit - 0.3) * 1.5);
    o.cab = grit;
    o.gain = B.gain * (1 - grit * 0.3);
  } else {
    o.drive = d0 > 1 ? 1 + (d0 - 1) * (1 + grit) : undefined;
    o.fuzz = B.fuzz ? 1 + (B.fuzz - 1) * (1 + grit) : undefined;
  }
  // Decay: how long a held note rings, and how much of it stays.
  o.decay = B.decay * 2 ** (dec * 1.8);
  o.sustain = dec > 0 ? B.sustain + (1 - B.sustain) * dec * 0.6 : B.sustain * (1 + dec * 0.8);
  o.release = B.release * 2 ** (dec * 1.2);
  if (B.ring) o.ring = B.ring * 2 ** (dec * 1.5);
  // Width: the voices further apart in pitch and spread across the stereo
  // field. A lone voice stays in the middle and gets a detuned pair either
  // side (an octave up for a sine or triangle, so the deep note doesn't beat).
  if (wide > 0 && B.osc.length === 1) {
    const [type, r, c, gn] = B.osc[0];
    const smooth = type === 'sine' || type === 'triangle';
    const r2 = smooth ? r * 2 : r;
    const g2 = gn * wide * (smooth ? 0.3 : 0.5);
    o.osc = [B.osc[0], [type, r2, c - wide * 12, g2, -wide * 0.7], [type, r2, c + wide * 12, g2, wide * 0.7]];
  } else {
    const k = wide > 0 ? 1 + wide * 1.5 : 1 + wide;
    o.osc = B.osc.map(([type, r, c, gn, pan]) => [type, r, c * k, gn, pan !== undefined ? Math.max(-1, Math.min(1, pan * k)) : wide > 0 && c ? Math.sign(c) * wide * 0.6 : undefined] as BassOsc);
  }
  // Rounded, so the saturation curves (cached per amount) stay few.
  if (o.drive) o.drive = Math.round(o.drive * 10) / 10;
  if (o.fuzz) o.fuzz = Math.round(o.fuzz * 10) / 10;
  shaped.set(key, o);
  if (shaped.size > 64) shaped.delete(shaped.keys().next().value!);
  return o;
}

// The safety soft clip (after a ×0.5 gain): straight up to 0.7, then rounds
// off towards 0.89 (about -1 dB); inputs up to twice full scale stay smooth.
let softClip: Float32Array<ArrayBuffer> | null = null;
function softClipCurve() {
  if (softClip) return softClip;
  const n = 4096;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * 2;
    const a = Math.abs(x);
    c[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.19 * Math.tanh((a - 0.7) / 0.19));
  }
  return (softClip = c);
}
const satCurves = new Map<number, Float32Array<ArrayBuffer>>();
function satCurve(k: number) {
  let c = satCurves.get(k);
  if (!c) {
    c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) c[i] = Math.tanh((i / 511.5 - 1) * k) / Math.tanh(k);
    satCurves.set(k, c);
  }
  return c;
}

// A pad sound: each chord note is a pair of oscillators (w), detuned apart by
// `spread` cents and panned `width` apart, through one filter (`cut` × the
// field's cutoff; `band`: a band-pass formant instead of a low-pass).
// `color`: the note added to the triad (7th, 9th, 4 = sus, 0 = the root doubled).
// `drift`: cents each oscillator wanders; `air`: breathy noise on top;
// `up`: semitones up or down; `sub`: a sine an octave under the root;
// `swell`: how much a new chord blooms.
interface PadDef {
  w: [OscillatorType, OscillatorType]; spread: number; width: number; cut: number; q: number; band?: number; color: 0 | 4 | 7 | 9; drift: number; air: number; gain: number; up?: number; sub: number; swell: number;
  // Movement in the level: chopped in time (gate), sucked in backwards each
  // few beats (reverse), slow waves, random flicker (grains, rain), or a
  // tremolo. Rate: per beat (gate), beats per swell (reverse), else Hz.
  move?: 'gate' | 'reverse' | 'waves' | 'flicker' | 'trem'; mRate?: number; mDepth?: number;
  sweepAmt?: number; sweepHz?: number; // the filter sweeping slowly, in octaves
  airAt?: number; airQ?: number; airSweep?: number; // the noise: its own pitch (Hz), how narrow, and a slow sweep (octaves)
  rise?: number; // beats per octave of an endless rise (a Shepard tone: each pair an octave apart, crossfading)
}
const PADS: Record<PadSound, PadDef> = {
  soft: { w: ['sine', 'triangle'], spread: 6, width: 0.5, cut: 1, q: 0.3, color: 0, drift: 3, air: 0, gain: 1, sub: 0.25, swell: 0.6 },
  strings: { w: ['sawtooth', 'sawtooth'], spread: 12, width: 0.8, cut: 1.3, q: 0.8, color: 7, drift: 5, air: 0.15, gain: 1.14, sub: 0.2, swell: 1 },
  organ: { w: ['square', 'sine'], spread: 1.5, width: 0.3, cut: 2.2, q: 0.3, color: 0, drift: 0.5, air: 0, gain: 0.8, sub: 0.4, swell: 0.3 },
  choir: { w: ['sawtooth', 'triangle'], spread: 9, width: 0.7, cut: 1, q: 2.2, band: 650, color: 0, drift: 6, air: 0.35, gain: 3.4, sub: 0, swell: 0.8 },
  shimmer: { w: ['triangle', 'sine'], spread: 16, width: 0.9, cut: 3, q: 0.3, color: 9, drift: 4, air: 0.2, gain: 0.85, up: 12, sub: 0, swell: 1 },
  warm: { w: ['sawtooth', 'triangle'], spread: 10, width: 0.7, cut: 0.75, q: 0.6, color: 7, drift: 6, air: 0.05, gain: 1, sub: 0.3, swell: 1.2 },
  tape: { w: ['triangle', 'sawtooth'], spread: 7, width: 0.5, cut: 0.85, q: 0.4, color: 7, drift: 22, air: 0.12, gain: 1.05, sub: 0.2, swell: 0.7 },
  glass: { w: ['sine', 'sine'], spread: 5, width: 0.9, cut: 3.5, q: 0.3, color: 9, drift: 2, air: 0.1, gain: 0.92, up: 12, sub: 0, swell: 0.5 },
  bowed: { w: ['sawtooth', 'sawtooth'], spread: 6, width: 0.6, cut: 1, q: 1.6, band: 1100, color: 0, drift: 7, air: 0.25, gain: 2.8, sub: 0.15, swell: 1.6 },
  dark: { w: ['triangle', 'sine'], spread: 8, width: 0.6, cut: 0.5, q: 0.7, color: 4, drift: 5, air: 0.08, gain: 0.84, up: -12, sub: 0.35, swell: 0.8 },
  air: { w: ['sine', 'triangle'], spread: 10, width: 1, cut: 2.4, q: 1.2, band: 2400, color: 9, drift: 4, air: 0.9, gain: 5.6, sub: 0, swell: 1 },
  brass: { w: ['sawtooth', 'sawtooth'], spread: 5, width: 0.5, cut: 1.9, q: 1.4, color: 0, drift: 2, air: 0, gain: 0.95, sub: 0.2, swell: 1.4 },
  reed: { w: ['square', 'square'], spread: 7, width: 0.6, cut: 1, q: 1.4, band: 1400, color: 7, drift: 3, air: 0.05, gain: 2.6, sub: 0, swell: 0.4 },
  hollow: { w: ['square', 'triangle'], spread: 4, width: 0.5, cut: 0.7, q: 3, color: 9, drift: 2, air: 0, gain: 0.9, sub: 0.2, swell: 0.6 },
  ooh: { w: ['triangle', 'sawtooth'], spread: 8, width: 0.8, cut: 1, q: 2.6, band: 420, color: 0, drift: 5, air: 0.2, gain: 4.4, up: -12, sub: 0, swell: 0.9 },
  cello: { w: ['sawtooth', 'sawtooth'], spread: 5, width: 0.5, cut: 0.9, q: 1.8, band: 700, color: 0, drift: 8, air: 0.15, gain: 3, up: -12, sub: 0.2, swell: 1.8 },
  ice: { w: ['sine', 'triangle'], spread: 14, width: 1, cut: 4, q: 0.5, color: 9, drift: 2, air: 0.35, gain: 0.8, up: 24, sub: 0, swell: 0.4 },
  pwm: { w: ['square', 'sawtooth'], spread: 18, width: 0.9, cut: 1.2, q: 0.9, color: 7, drift: 9, air: 0, gain: 0.85, sub: 0.25, swell: 1 },
  velvet: { w: ['triangle', 'triangle'], spread: 11, width: 0.8, cut: 0.6, q: 0.5, color: 9, drift: 5, air: 0.1, gain: 1.1, sub: 0.3, swell: 1.3 },
  analog: { w: ['sawtooth', 'square'], spread: 14, width: 0.9, cut: 1.6, q: 1.2, color: 7, drift: 7, air: 0.05, gain: 0.9, sub: 0.25, swell: 1 },
  vox: { w: ['sawtooth', 'triangle'], spread: 9, width: 0.8, cut: 1, q: 2.4, band: 950, color: 0, drift: 6, air: 0.3, gain: 3.6, sub: 0, swell: 0.9 },
  drone: { w: ['sawtooth', 'sawtooth'], spread: 3, width: 0.4, cut: 0.8, q: 2, band: 520, color: 7, drift: 1, air: 0, gain: 2.4, up: -12, sub: 0.4, swell: 2 },
  mist: { w: ['sine', 'sine'], spread: 20, width: 1, cut: 1.5, q: 0.3, color: 9, drift: 12, air: 0.6, gain: 1.2, sub: 0, swell: 1.8 },
  supersaw: { w: ['sawtooth', 'sawtooth'], spread: 24, width: 1, cut: 2.8, q: 0.6, color: 4, drift: 4, air: 0.1, gain: 0.75, sub: 0.15, swell: 0.8 },
  harmonium: { w: ['square', 'sawtooth'], spread: 3, width: 0.4, cut: 1.4, q: 1, band: 1600, color: 7, drift: 1.5, air: 0.05, gain: 2.2, sub: 0.1, swell: 0.5 },
  cosmic: { w: ['triangle', 'sawtooth'], spread: 12, width: 1, cut: 2, q: 4, color: 4, drift: 3, air: 0.4, gain: 0.8, up: 12, sub: 0.2, swell: 1.5 },
  // Pads that move.
  gated: { w: ['sawtooth', 'sawtooth'], spread: 16, width: 0.9, cut: 2, q: 0.8, color: 4, drift: 3, air: 0.05, gain: 0.85, sub: 0.15, swell: 0.6, move: 'gate', mRate: 4, mDepth: 0.9 },
  reverse: { w: ['sawtooth', 'triangle'], spread: 10, width: 0.8, cut: 1.4, q: 0.6, color: 7, drift: 4, air: 0.15, gain: 1, sub: 0.2, swell: 0.5, move: 'reverse', mRate: 2, mDepth: 0.95 },
  sweep: { w: ['sawtooth', 'square'], spread: 12, width: 0.8, cut: 1, q: 6, color: 7, drift: 4, air: 0, gain: 0.75, sub: 0.2, swell: 0.8, sweepAmt: 2, sweepHz: 0.07 },
  bells: { w: ['sine', 'sine'], spread: 7, width: 0.9, cut: 4, q: 0.3, color: 9, drift: 2, air: 0.1, gain: 0.9, up: 12, sub: 0, swell: 0.5, move: 'trem', mRate: 5.5, mDepth: 0.35 },
  whisper: { w: ['triangle', 'sawtooth'], spread: 9, width: 0.9, cut: 1, q: 3, band: 800, color: 0, drift: 6, air: 2, airAt: 3200, airQ: 1.5, gain: 3, sub: 0, swell: 1 },
  throat: { w: ['sawtooth', 'sawtooth'], spread: 2, width: 0.3, cut: 1, q: 8, band: 400, color: 7, drift: 1, air: 0, gain: 2.2, up: -24, sub: 0.5, swell: 2, sweepAmt: 1.2, sweepHz: 0.25 },
  frozen: { w: ['triangle', 'sine'], spread: 22, width: 1, cut: 3, q: 0.3, color: 9, drift: 6, air: 0.3, airAt: 6000, gain: 0.9, up: 12, sub: 0, swell: 1.2, move: 'flicker', mRate: 18, mDepth: 0.6 },
  // Nature: mostly tuned noise, breathing.
  ocean: { w: ['sine', 'sine'], spread: 10, width: 1, cut: 0.6, q: 0.3, color: 9, drift: 4, air: 7, airAt: 700, airQ: 0.4, gain: 0.9, sub: 0.15, swell: 1, move: 'waves', mRate: 0.09, mDepth: 0.75 },
  wind: { w: ['sine', 'sine'], spread: 14, width: 1, cut: 0.8, q: 0.3, color: 9, drift: 8, air: 8, airAt: 900, airQ: 6, airSweep: 1.5, gain: 0.7, sub: 0, swell: 1, move: 'waves', mRate: 0.05, mDepth: 0.5 },
  rain: { w: ['sine', 'triangle'], spread: 8, width: 1, cut: 0.9, q: 0.3, color: 9, drift: 3, air: 5, airAt: 5000, airQ: 0.6, gain: 0.8, sub: 0.1, swell: 0.8, move: 'flicker', mRate: 30, mDepth: 0.35 },
  whale: { w: ['sine', 'triangle'], spread: 4, width: 0.8, cut: 0.5, q: 1, color: 4, drift: 70, air: 0.3, airAt: 400, gain: 1, up: -12, sub: 0.3, swell: 2, sweepAmt: 0.8, sweepHz: 0.04 },
  crickets: { w: ['sine', 'sine'], spread: 3, width: 1, cut: 3, q: 0.3, color: 9, drift: 2, air: 1, airAt: 4500, airQ: 8, gain: 0.6, up: 24, sub: 0, swell: 0.4, move: 'trem', mRate: 16, mDepth: 0.9 },
  // Dark and cinematic.
  horror: { w: ['sawtooth', 'sawtooth'], spread: 34, width: 1, cut: 1.1, q: 1.4, color: 4, drift: 45, air: 0.2, gain: 1, sub: 0.25, swell: 1.4, move: 'trem', mRate: 7, mDepth: 0.35 },
  chant: { w: ['sawtooth', 'triangle'], spread: 6, width: 0.6, cut: 1, q: 3, band: 480, color: 0, drift: 4, air: 0.25, gain: 4.4, up: -12, sub: 0.15, swell: 1.2 },
  factory: { w: ['square', 'sawtooth'], spread: 8, width: 0.8, cut: 0.5, q: 5, color: 4, drift: 3, air: 3, airAt: 320, airQ: 2, airSweep: 1, gain: 0.9, up: -12, sub: 0.4, swell: 0.8, move: 'flicker', mRate: 12, mDepth: 0.3 },
  juno: { w: ['square', 'sawtooth'], spread: 9, width: 1, cut: 1.3, q: 1, color: 7, drift: 14, air: 0.05, gain: 0.9, sub: 0.25, swell: 1, sweepAmt: 0.3, sweepHz: 0.4 },
  epic: { w: ['sawtooth', 'sawtooth'], spread: 14, width: 1, cut: 1.6, q: 0.9, color: 9, drift: 6, air: 0.2, gain: 1.1, sub: 0.35, swell: 2.2 },
  vocoder: { w: ['sawtooth', 'square'], spread: 5, width: 0.8, cut: 1, q: 6, band: 1100, color: 7, drift: 2, air: 0.5, airAt: 3500, airQ: 3, gain: 3.2, sub: 0.1, swell: 0.9, sweepAmt: 1.2, sweepHz: 0.35 },
  shepard: { w: ['sawtooth', 'sawtooth'], spread: 0, width: 0.6, cut: 1.4, q: 0.8, color: 7, drift: 2, air: 0.1, gain: 1, sub: 0, swell: 0.6, rise: 8 },
  granular: { w: ['triangle', 'sine'], spread: 30, width: 1, cut: 1.4, q: 0.4, color: 9, drift: 25, air: 0.15, airAt: 5000, gain: 1, up: 12, sub: 0.1, swell: 1, move: 'flicker', mRate: 22, mDepth: 0.7 },
  storm: { w: ['triangle', 'sawtooth'], spread: 6, width: 1, cut: 0.4, q: 0.5, color: 4, drift: 6, air: 6, airAt: 220, airQ: 0.5, gain: 1, up: -12, sub: 0.4, swell: 1.6, move: 'waves', mRate: 0.03, mDepth: 0.6 },
};

// One pad layer: four chord notes, each a detuned pair spread across the
// stereo field, through one filter; a sub under the root and breathy air on
// top. Notes move to the nearest note of the next chord (voice leading), each
// oscillator drifts a little, and a new chord swells. Then its own movement
// (gated, reverse, waves …) into `out`, the pad's shared Pump.
class PadLayer {
  kind = '';
  osc: OscillatorNode[] = [];
  oscG: GainNode[] = [];
  pan: StereoPannerNode[] = [];
  filter: BiquadFilterNode;
  gain: GainNode;
  sub: OscillatorNode;
  subGain: GainNode;
  air: AudioBufferSourceNode;
  airF: BiquadFilterNode;
  airGain: GainNode;
  move: GainNode;
  trem: OscillatorNode;
  tremAmt: GainNode;
  /** Chop: cut in time, scheduled a little ahead. */
  chop: GainNode;
  private chopAt = -1;
  private chopKey = '';
  /** Pump: dipped on each kick (or beat). */
  duck: GainNode;
  pumpAt = 0;
  chord = '';
  /** Each chord note's pitch now (MIDI; NaN while unset). */
  midi = [NaN, NaN, NaN, NaN];
  hz = [220, 277, 330, 415];
  drift = new Float32Array(8);
  rise = 0;
  tick = 0;
  /** Where its breath is, against the other layers'. */
  phase = 0;
  constructor(ctx: AudioContext, noise: AudioBuffer, out: AudioNode) {
    this.filter = ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = 900;
    this.filter.Q.value = 0.3;
    this.gain = ctx.createGain();
    this.gain.gain.value = 0;
    this.filter.connect(this.gain);
    this.move = ctx.createGain();
    // Tremolo (bells, crickets): a real LFO on the level, too fast for frames.
    this.trem = ctx.createOscillator();
    this.tremAmt = ctx.createGain();
    this.tremAmt.gain.value = 0;
    this.trem.connect(this.tremAmt).connect(this.move.gain);
    this.trem.start();
    this.duck = ctx.createGain();
    this.chop = ctx.createGain();
    this.gain.connect(this.move).connect(this.chop).connect(this.duck).connect(out);
    for (let k = 0; k < 8; k++) {
      const o = ctx.createOscillator();
      o.type = k % 2 ? 'triangle' : 'sine';
      const pan = ctx.createStereoPanner();
      const g = ctx.createGain();
      g.gain.value = (k < 2 ? 0.26 : 0.18) * 0.62;
      o.connect(g).connect(pan).connect(this.filter);
      o.start();
      this.osc.push(o);
      this.oscG.push(g);
      this.pan.push(pan);
    }
    this.sub = ctx.createOscillator();
    this.subGain = ctx.createGain();
    this.subGain.gain.value = 0;
    this.sub.connect(this.subGain).connect(this.gain);
    this.sub.start();
    this.air = ctx.createBufferSource();
    this.air.buffer = noise;
    this.air.loop = true;
    this.airF = ctx.createBiquadFilter();
    this.airF.type = 'bandpass';
    this.airF.frequency.value = 4000;
    this.airF.Q.value = 0.7;
    this.airGain = ctx.createGain();
    this.airGain.gain.value = 0;
    this.air.connect(this.airF).connect(this.airGain).connect(this.gain);
    this.air.start();
  }

  // Its sound: the four chord voices' waves, detune and filter.
  setKind(kind: PadSound, now: number) {
    if (kind === this.kind) return;
    this.kind = kind;
    const d = PADS[kind] ?? PADS.soft;
    this.osc.forEach((o, k) => (o.type = d.w[k % 2]));
    this.filter.type = d.band ? 'bandpass' : 'lowpass';
    this.filter.Q.value = d.q;
    this.airF.Q.value = d.airQ ?? 0.7;
    if (!d.move) this.move.gain.setTargetAtTime(1, now, 0.05);
    const trem = d.move === 'trem' ? (d.mDepth ?? 0.5) / 2 : 0;
    this.tremAmt.gain.setTargetAtTime(trem, now, 0.05);
    if (trem) this.trem.frequency.setValueAtTime(d.mRate ?? 5, now);
    if (!d.rise) this.oscG.forEach((g, k) => g.gain.setTargetAtTime((k < 2 ? 0.26 : 0.18) * 0.62, now, 0.05));
    this.chord = '';
  }

  // Its own movement, a frame at a time.
  moveTick(pd: PadDef, t: number, beat: number) {
    const depth = pd.mDepth ?? 0.5;
    const rate = pd.mRate ?? 1;
    const fr = (x: number) => x - Math.floor(x);
    let v = 1;
    let tc = 0.05;
    if (pd.move === 'gate') {
      v = fr(beat * rate) < 0.55 ? 1 : 1 - depth;
      tc = 0.006;
    } else if (pd.move === 'reverse') {
      const ph = fr(beat / rate);
      v = 1 - depth + depth * ph * ph;
      tc = ph < 0.04 ? 0.004 : 0.02;
    } else if (pd.move === 'waves') {
      // Two slow swells against each other, so no two waves are the same.
      const a = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * rate);
      const b = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * rate * 1.618 + 1);
      v = 1 - depth * (1 - a * (0.6 + 0.4 * b));
      tc = 0.3;
    } else if (pd.move === 'flicker') {
      v = 1 - depth * Math.random();
      tc = 1 / Math.max(4, rate);
    } else if (pd.move === 'trem') {
      v = 1 - depth / 2; // the LFO swings it either side
      tc = 0.1;
    }
    this.move.gain.setTargetAtTime(v, t, tc);
  }

  // Chop: each step's open and close, set on the clock for the next fifth
  // of a second (frames alone would wobble).
  chopTick(kind: PadChop, depth: number, beat: number, bpm: number, t: number) {
    const g = this.chop.gain;
    const c = kind === 'off' ? undefined : CHOPS[kind];
    const key = c ? `${kind}${depth}` : '';
    if (key !== this.chopKey) {
      this.chopKey = key;
      this.chopAt = -1;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(1, t, 0.01);
    }
    if (!c || depth <= 0) return;
    const spb = 60 / Math.max(30, bpm);
    const ahead = beat + 0.2 / spb;
    let i = Math.floor(beat / c.len) + 1;
    // Carry on from the last step set, unless the clock jumped.
    if (this.chopAt >= i && this.chopAt * c.len < ahead + 1) i = this.chopAt;
    const low = 1 - depth;
    for (; i * c.len < ahead; i++) {
      const when = t + (i * c.len - beat) * spb;
      const n = c.pat?.length ?? 1;
      const on = !c.pat || c.pat[((i % n) + n) % n];
      if (on) {
        g.setTargetAtTime(1, when, 0.003);
        g.setTargetAtTime(low, when + c.len * c.open * spb, 0.008);
      } else g.setTargetAtTime(low, when, 0.008);
    }
    this.chopAt = i;
  }

  /** Taken away: stop its oscillators and let it go. */
  stop() {
    const t = this.gain.context.currentTime;
    this.gain.gain.cancelScheduledValues(t);
    this.gain.gain.setTargetAtTime(0, t, 0.08);
    for (const o of [...this.osc, this.sub, this.trem, this.air]) o.stop(t + 0.5);
    window.setTimeout(() => this.duck.disconnect(), 600);
  }
}

// Chop: the pad's level cut in time with the beat (a trance gate). `len`:
// beats a step; `open`: how much of the step it's open; `pat`: which steps
// open (one per step, repeating), else every one.
export type PadChop = 'off' | 'quarter' | 'eighth' | 'sixteenth' | 'triplet' | 'offbeat' | 'trance' | 'stutter' | 'dotted';
const CHOPS: Record<Exclude<PadChop, 'off'>, { len: number; open: number; pat?: number[] }> = {
  quarter: { len: 1, open: 0.5 },
  eighth: { len: 0.5, open: 0.55 },
  sixteenth: { len: 0.25, open: 0.55 },
  triplet: { len: 1 / 3, open: 0.55 },
  offbeat: { len: 0.5, open: 0.7, pat: [0, 1] },
  dotted: { len: 0.25, open: 0.8, pat: [1, 0, 0, 1, 0, 0, 1, 0] },
  trance: { len: 0.25, open: 0.8, pat: [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1] },
  stutter: { len: 0.125, open: 0.5, pat: [1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
};

/** One pad: its sound and its own shaping, as the first pad has them (see SoundParams' pad* fields). */
export interface PadLayerParams { sound: PadSound; level: number; tone?: number; oct?: number; hold?: boolean; width?: number; breath?: number; glide?: number; pump?: number; chop?: PadChop; chopDepth?: number }

export interface SoundParams {
  vol: number;
  scale: SndScale;
  root: number; // 0 = C … 11 = B
  timbre: SndTimbre;
  prog: SndProg;
  tempo: number;
  strings: number;
  stringCount: number;
  octave: number; // shifts every note by octaves
  stringOct?: number; // shifts only the Strings
  seqOct?: number; // shifts only the Steps
  range: number; // how many octaves the notes spread over
  pad: number;
  seq: number;
  hits: number;
  hitSound: HitSound;
  hitFrom?: HitFrom; // what rings the chimes: bounces (else fast movers), only bounces, edges (wrapping too), fast movers
  grain: number;
  grainSound: GrainSound;
  grainRate: number; // 0 … 1, 0.5 = as before
  grainLen: number; // 0 … 1, 0.5 = as before
  grainFrom?: GrainFrom;
  grainGrid?: GrainGrid; // on the beat: auto (when drums play), free, 16ths, 8ths
  seqSound?: HitSound; // Steps' own instrument ('same' = the main one)
  seqRate?: number; // play every 1, 2 or 4 sixteenths
  seqNotes?: number; // most notes a step, 0 = by how busy the music is
  seqSens?: number; // 0 … 1: how small a crowd still plays (0.5 = as before)
  seqStyle?: 'chord' | 'strum' | 'up' | 'down' | 'bounce' | 'random'; // how a step's notes play
  seqVary?: number; // 0 … 1: accents, skips, octave jumps and quick repeats
  seqTick?: string; // the pulse tick's sound ('off': none)
  tick?: number; // the Pulse's own level (0 = off), apart from the Steps
  tickPattern?: string; // where it ticks: eighths, offbeat, clave …
  tickMove?: number; // 0 … 1: how much the field pushes it around
  scan: number;
  scanSecs: number;
  scanDir?: 'across' | 'down' | 'bounce' | 'radar';
  scanSound?: HitSound; // its own instrument ('same' = the main one)
  scanNotes?: number; // most notes per frame of the sweep (4 = as before)
  touch: number;
  touchSound: TouchSound;
  touchMode: TouchMode;
  touchGlide: number; // 0 snaps … 1 slow slides
  touchVib: number; // vibrato that grows while a finger holds still
  touchAxis: 'up' | 'across'; // which way pitch runs
  touchOctave: number;
  accents: number;
  accScene?: boolean; // a strum when the scene changes
  accShape?: boolean; // a whoosh when a shape forms
  accBirth?: boolean; // a sparkle when many are born at once
  accBurst?: boolean; // a low boom on an explosion
  accVoice?: Voice | AccFx; // what the strum and sparkle play
  reverb: number;
  music: SndMusic;
  // Steering the chords.
  progList: number[]; // Your chords, as scale degrees (0 = the key's chord)
  chordMove: SndChordMove;
  chordBars: number;
  // Expression.
  length: number; // note length multiplier
  dyn: number; // loudness from particle speed
  bend: number; // pitch bends in from the particle's motion
  swing: number;
  arp: number; // strings sometimes roll the chord
  // Effects.
  echo: number;
  sweep: number; // a low-pass that opens with the energy
  field: number; // Field drive: how much count, speed and clumping lead (0 = none)
  lead?: number; // Field leads the song: the field arranges it (beat, bass, key, tempo, chords, surges; 0 = none)
  fieldSong?: boolean; // the Field style: no genre, the picture sets the tempo too
  chorus: number;
  depth: number; // near particles louder and wider, far ones quieter and roomier
  // Rhythm section.
  bass: number;
  bassSound: BassSound;
  bassTone: number; // -1 dark … 1 bright
  bassShape?: [snap: number, res: number, grit: number, decay: number, width: number]; // each -1 … 1, 0 = the sound as it comes
  kitShape?: [kickTune: number, kickLen: number, snareTune: number, snap: number, hats: number, room: number]; // each -1 … 1, 0 = the kit as it comes
  crunch?: number; // 0 … 1: the drums squashed and saturated together
  engine?: Engine; // the synth core (engines.ts): Web Audio's own oscillators, or another engine's
  bassMove?: number; // 0 root only … 1 octave jumps, fifths and passing notes
  bassPattern?: 'beat' | 'hold' | 'pump' | 'walk' | 'arp' | 'offbeat';
  bassWalk?: number; // how often it steps into the next chord
  bassOct?: number; // -1 sub, 0 low, 1 mid
  bassGlide?: number; // how often notes slide into each other
  bassLen?: number; // note length, ×
  bassGhost?: number; // soft extra notes between the main ones
  drums: number;
  kit: DrumKit;
  padSound: PadSound;
  padPump: number; // 0 … 1: the pad ducks on each kick (or each beat without drums)
  padTone?: number; // -1 … 1: darker … brighter
  padWidth?: number; // 0 … 1 (0.5 = as the sound has it)
  padBreath?: number; // 0 … 1: how much it swells and fades on its own (0.35 = as before)
  padGlide?: number; // 0 … 1: how slowly it slides to the next chord
  padHold?: boolean; // keeps playing when the field is still
  padOct?: number; // -1, 0, 1
  padLevel?: number; // 0 … 1: the first pad's own level (the Pad level moves every layer)
  padChop?: PadChop; // the first pad cut in time with the beat
  padChopDepth?: number; // 0 … 1: how far it dips between the cuts
  /** More pads on top of the first, each with its own sound and shaping (the Pad level moves them all). */
  padLayers?: PadLayerParams[];
  // Sound quality (each 0 = off, exactly as before).
  polish?: number; // Mix polish: a better reverb, ducking under the kick, EQ, tape warmth, glue, width and a limiter
  verb?: 'classic' | 'room' | 'hall' | 'plate' | 'spring'; // the reverb's kind (classic = the original)
  unison?: number; // pads and leads (Steps, Strings) as a stack of detuned voices
  wave?: number; // wavetable motion: pads and leads morph between waveforms
  human?: number; // humanise: timing, accents, ghost notes, chord inversions
  attack: number; // 0 struck … 1 bowed
  bright: number; // -1 dark … 1 bright, over everything
  drive: number; // warm saturation over everything
  lofi: number; // fewer bits, less top, tape hiss and crackle
  lofiMode?: LofiMode; // which kind of old: tape, vinyl, radio, crushed or muffled
  ping?: boolean; // the echo bounces left and right
  phaser?: number; // a slow swirl over everything
  trem?: number; // volume or stereo pulsing in time
  tremMode?: 'volume' | 'pan';
  shimmer?: number; // a reverb tail an octave up
  glue?: number; // a master compressor: tighter and louder
  lowEnd?: number; // 0 … 1: weight in the lows, a fuller kick, bass and pad duck under it
  kickPunch?: number; // 0 … 1: a deeper, longer, slightly driven thump under the kick
  sub?: number; // 0 … 1: a clean sine an octave under the bass
  tape?: number; // bursts drag the pitch down like a tape stopping
  // Beats from the library: a genre and one of its beats ('' = the field plays the drums).
  genre: string;
  beat: number;
  vary: number; // 0 as written … 1 ghost notes, dropped hits and rolls
  fills: number; // a fill every this many bars (0 = none)
  follow: number; // a calm field thins the beat, a busy one adds hats
  beatChange: number; // a new beat in the genre every this many bars (0 = stay)
  /** Live drums: a groove played by a real drummer, instead of the genre's beat. */
  groove?: import('./grooves.ts').Groove | null;
  grooveTight?: number; // 0 = timing as played … 1 = on the grid
  grooveDyn?: number; // 1 = loudness as played … 0 = all even
  grid: string; // Beat grid edits: 64 chars, 4 rows (kick, snare, hat, bass) × 16 steps; '+' forces a hit, '-' silences one
}

export interface SoundFrame {
  dt: number; // seconds
  n: number;
  w: number;
  h: number;
  px: Float32Array;
  py: Float32Array;
  ox: Float32Array; // where each particle was a frame ago
  oy: Float32Array;
  tone: Float32Array; // 0..1 along the palette
  dead: ArrayLike<number> | null;
  speed: number; // 0..1, how busy the field is
  spread: number; // 0..1, how spread out
  // Bounces since last frame: x, y, impact (0..1), tone triples.
  hits: number[];
  touch: { x: number; y: number; down: boolean };
  fingers?: { id: number; x: number; y: number }[]; // every finger down (touch screens); else touch is used
  thump: number; // a burst happened (0..1 strength)
  born: number; // particles spawned since last frame
  scene: boolean; // a new scene started
  shape: boolean; // a shape just formed
  pulse: number; // the music's kick envelope (0 without music)
  bpm: number;
  musicOn: boolean;
  pz: Float32Array; // depth, 0 far … 1 near
  depthOn: boolean;
  drop: boolean; // the music just dropped
  chroma: Float32Array | null; // which notes the song plays now (for following its chords)
  hue?: number; // the palette's main colour, 0..1 round the wheel (-1: grey)
}

interface NoteOpts {
  bend?: number; // cents to slide in from
  z?: number; // depth, 0 far … 1 near
  x?: number; // where on screen it played, 0..1 (for Show the instruments)
  y?: number;
}

/** A sound as it's heard, for the field to move with and to show: drums, the bass, notes. */
export type SoundEvent = {
  kind: 'kick' | 'snare' | 'hat' | 'crash' | 'bass' | 'note';
  k: number;
  at: number;
  /** The step column (0..15) that played. */
  col: number;
  len?: number;
  /** A note's pitch class. */
  pc?: number;
  /** How high it is, 0 (low) … 1 (high). */
  p?: number;
  /** Where on screen it played (0..1), when one place did. */
  x?: number;
  y?: number;
  /** A note's layer. */
  layer?: Layer;
};

/** The layers, in the order the sound studio lists them. */
export const LAYERS = ['chords', 'bass', 'drums', 'strings', 'steps', 'pad', 'chimes', 'scan', 'grains', 'touch', 'accents'] as const;
export type Layer = (typeof LAYERS)[number];
// Where each layer stands in a modelled room (see ParticleSound.zones).
type Zone = 'near' | 'mid' | 'far';
const ZONE_OF: Partial<Record<Layer, Zone>> = { strings: 'mid', steps: 'mid', touch: 'mid', chimes: 'far', grains: 'far', scan: 'far', accents: 'far' };
// The modelled spaces: length (s), RT60 (s) and each band's share of it (low,
// mid, high), how bright the tail is, how fast it swells in, and for a room or
// hall its size (m), how much each wall gives back and how loud the early
// reflections are against the tail.
const SPACES: Record<string, { sec: number; rt: number; bands: [number, number, number]; air: number; build: number; dims?: [number, number, number]; wall: number; er: number }> = {
  room: { sec: 1.2, rt: 0.55, bands: [1, 1, 0.6], air: 0.35, build: 0.004, dims: [6, 4.5, 3], wall: 0.75, er: 2.2 },
  hall: { sec: 3.4, rt: 2.4, bands: [1.35, 1, 0.5], air: 0.3, build: 0.02, dims: [30, 20, 12], wall: 0.8, er: 1.6 },
  plate: { sec: 2.6, rt: 1.9, bands: [0.7, 1, 0.9], air: 0.6, build: 0.001, wall: 0, er: 0 },
  spring: { sec: 2.4, rt: 1.6, bands: [1, 1, 1], air: 1, build: 0, wall: 0, er: 0 },
};
/** A second-order Butterworth low- or high-pass over a whole buffer (RBJ), into a new one. */
function biquad(x: Float32Array, type: 'lp' | 'hp', fc: number, sr: number) {
  const w = (2 * Math.PI * fc) / sr, cs = Math.cos(w), al = Math.sin(w) / Math.SQRT2;
  const b1 = type === 'lp' ? 1 - cs : -(1 + cs), b0 = type === 'lp' ? b1 / 2 : -b1 / 2, a0 = 1 + al;
  const B0 = b0 / a0, B1 = b1 / a0, B2 = b0 / a0, A1 = (-2 * cs) / a0, A2 = (1 - al) / a0;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = B0 * x[i] + B1 * x1 + B2 * x2 - A1 * y1 - A2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}
/** A spring tank: a click round a loop of all-passes (the spring's dispersion: highs arrive first, a chirp), dulled and fed back. */
function springIr(d: Float32Array, sr: number, c: number) {
  const D = Math.round(sr * (c ? 0.0371 : 0.0333));
  const line = new Float32Array(D);
  const N = 36, a = c ? 0.62 : 0.58;
  const ap = new Float32Array(N), apx = new Float32Array(N);
  const lpA = 1 - Math.exp((-2 * Math.PI * 4200) / sr), hpA = 1 - Math.exp((-2 * Math.PI * 140) / sr);
  let lp = 0, hp = 0, w = 0;
  for (let i = 0; i < d.length; i++) {
    let v = (i === 0 ? 1 : 0) + line[w] * 0.8;
    for (let k = 0; k < N; k++) {
      // First-order all-pass: y = -a·x + x[n-1] + a·y[n-1].
      const y = -a * v + apx[k] + a * ap[k];
      apx[k] = v;
      ap[k] = y;
      v = y;
    }
    lp += lpA * (v - lp);
    line[w] = lp;
    w = (w + 1) % D;
    hp += hpA * (lp - hp);
    d[i] = lp - hp;
  }
}
const LI = Object.fromEntries(LAYERS.map((l, i) => [l, i])) as Record<Layer, number>;
const LOG = 1024;

const MAX_VOICES = 32;
// Token bucket: at most this many melodic notes a second.
const NOTE_RATE = 22;
const STEPS = 16;
// The Pulse's patterns: how loud it ticks on each sixteenth (0 = rest).
const TICK_AT = (hits: number[]) => (s: number) => (hits.includes(s) ? (s === hits[0] ? 1 : 0.8) : 0);
const TICK_PATS: Record<string, (s: number, dens: number) => number> = {
  eighths: (s) => (s % 4 === 0 ? 1 : s % 2 === 0 ? 0.55 : 0),
  quarters: (s) => (s % 4 === 0 ? 1 : 0),
  offbeat: (s) => (s % 4 === 2 ? 1 : 0),
  sixteenths: (s) => (s % 4 === 0 ? 1 : s % 2 === 0 ? 0.6 : 0.35),
  gallop: (s) => (s % 4 === 0 ? 1 : s % 4 >= 2 ? 0.55 : 0),
  clave: TICK_AT([0, 3, 6, 10, 12]),
  tresillo: TICK_AT([0, 3, 6, 8, 11, 14]),
  bossa: TICK_AT([0, 3, 6, 10, 13]),
  // Where the particles crowd: the busier the column, the louder.
  field: (_s, d) => (d > 1.15 ? Math.min(1, 0.35 + (d - 1.15) * 0.8) : 0),
};
const tickLevel = (p: string, s: number, dens: number) => (TICK_PATS[p] ?? TICK_PATS.eighths)(s, dens);
// How loud each drum of a beat sits.
const KIT_FLAT = [0, 0, 0, 0, 0, 0] as const;
const ROW_GAIN: Record<DrumRow, number> = { k: 1, s: 0.85, c: 0.85, h: 0.5, o: 0.5, r: 0.7, p: 0.7, t: 0.8, y: 0.6 };
const ROWS = 8;

type SongMix = { drums: number; bass: number; seq: number; pad: number; strings: number };
type SongSection = { name: 'Intro' | 'Verse' | 'Build' | 'Drop' | 'Chorus' | 'Breakdown' | 'Bridge' | 'Outro'; bars: number; mix: SongMix; hard?: boolean };
const ALL: SongMix = { drums: 1, bass: 1, seq: 1, pad: 1, strings: 1 };
const VERSE: SongMix = { drums: 0.7, bass: 0.85, seq: 0.8, pad: 0.8, strings: 0.8 };
const INTRO: SongMix = { drums: 0, bass: 0, seq: 0.5, pad: 1, strings: 0.5 };
const BREAK: SongMix = { drums: 0, bass: 0.5, seq: 0.5, pad: 1, strings: 1 };
const OUTRO: SongMix = { drums: 0.45, bass: 0.6, seq: 0.4, pad: 1, strings: 0.5 };
const HALF: SongMix = { drums: 0.45, bass: 0.6, seq: 1, pad: 0.9, strings: 1 };
const sec = (name: SongSection['name'], bars: number, mix: SongMix, hard = false): SongSection => ({ name, bars, mix, hard });
/** Song mode's arrangements: sections played in turn, on a loop. */
export const SONGS: Record<string, { name: string; form: SongSection[] }> = {
  classic: { name: 'Classic', form: [sec('Intro', 8, INTRO), sec('Verse', 16, VERSE), sec('Build', 4, VERSE), sec('Drop', 16, ALL, true), sec('Breakdown', 8, BREAK, true), sec('Build', 4, VERSE), sec('Drop', 16, ALL, true), sec('Outro', 8, OUTRO)] },
  club: { name: 'Club (long builds)', form: [sec('Intro', 16, { ...INTRO, drums: 0.6 }), sec('Build', 8, VERSE), sec('Drop', 32, ALL, true), sec('Breakdown', 16, BREAK, true), sec('Build', 8, VERSE), sec('Drop', 32, ALL, true), sec('Outro', 16, { ...OUTRO, drums: 0.8 })] },
  short: { name: 'Short (quick drops)', form: [sec('Intro', 4, INTRO), sec('Build', 2, VERSE), sec('Drop', 8, ALL, true), sec('Breakdown', 4, BREAK, true), sec('Build', 2, VERSE), sec('Drop', 8, ALL, true)] },
  pop: { name: 'Verse and chorus', form: [sec('Intro', 4, INTRO), sec('Verse', 8, HALF), sec('Build', 2, VERSE), sec('Chorus', 8, ALL, true), sec('Verse', 8, HALF, true), sec('Build', 2, VERSE), sec('Chorus', 8, ALL, true), sec('Bridge', 8, BREAK, true), sec('Build', 4, VERSE), sec('Chorus', 16, ALL, true), sec('Outro', 4, OUTRO)] },
  chill: { name: 'Chill (no drops)', form: [sec('Intro', 8, INTRO), sec('Verse', 16, HALF), sec('Breakdown', 8, BREAK), sec('Verse', 16, VERSE), sec('Outro', 8, OUTRO)] },
  shuffle: { name: 'Different every time', form: [] },
};
/** A fresh arrangement: an intro, then verses, builds and drops in some order, an outro. */
function randomForm(): SongSection[] {
  const pick = <T,>(xs: T[]) => xs[(Math.random() * xs.length) | 0];
  const f: SongSection[] = [sec('Intro', pick([4, 8, 8, 16]), INTRO)];
  const parts = 2 + ((Math.random() * 2) | 0);
  for (let k = 0; k < parts; k++) {
    if (Math.random() < 0.7) f.push(sec('Verse', pick([8, 16]), pick([VERSE, HALF]), k > 0));
    if (Math.random() < 0.85) {
      f.push(sec('Build', pick([2, 4, 4, 8]), VERSE));
      f.push(sec(pick(['Drop', 'Chorus'] as const), pick([8, 16, 16]), ALL, true));
    }
    if (k < parts - 1 && Math.random() < 0.6) f.push(sec(pick(['Breakdown', 'Bridge'] as const), pick([4, 8]), BREAK, true));
  }
  f.push(sec('Outro', pick([4, 8]), OUTRO));
  return f;
}

// Song variation: each section rolls a move for the beat and one for the
// picture when it starts, from the moves that suit its part of the song. No
// fixed rules: the roll never repeats last loop's pick for that section, a
// calm field leans sparse and a wild one busy, and a drop has to feel at
// least as big as what came before it.
export type BeatMove = 'full' | 'half' | 'sparse' | 'hats' | 'busy' | 'swap';
export type PicMove = 'same' | 'hue' | 'calm' | 'mono' | 'vivid' | 'lean';
// How full each move sounds (the contrast rule compares these).
const BEAT_FULL: Record<BeatMove, number> = { hats: 0.2, sparse: 0.35, half: 0.5, full: 0.7, swap: 0.7, busy: 0.95 };
const PIC_FULL: Record<PicMove, number> = { mono: 0.2, calm: 0.3, same: 0.5, hue: 0.6, lean: 0.7, vivid: 0.9 };
type Role = 'start' | 'verse' | 'build' | 'peak' | 'break' | 'end';
// Builds and drops, by genre. A build can open a low-pass (house, techno),
// thin out from the bass (EDM), climb a noise riser, roll on the snare,
// hats, kicks or toms, take the kick and bass out near the end, or stop
// dead for a beat; the drop lands with a crash, a boom, a reverse swell, or
// just the beat coming back.
interface BuildStyle {
  riser: number; // the noise riser's level (0: none)
  hp: number; // high-pass the mix climbs to, Hz (0: none)
  lp: number; // low-pass it opens up from, Hz (0: none)
  roll: 'snare' | 'hat' | 'kick' | 'tom' | 'none';
  rollFrom: number; // how far into the build the roll starts (0 … 1)
  fast: 1 | 2 | 4; // the roll's fastest: quarters, eighths, sixteenths
  out: number; // kick and bass drop out from here (1: never)
  gap: number; // beats of silence before the drop
  crash: boolean;
  boom: number; // the deep boom on the drop (0: none)
  rev: boolean; // a reverse cymbal swelling into it
  bars: number; // a Build section's length in Song mode
}
const BUILD_STYLES: Record<string, BuildStyle> = {
  edm: { riser: 1, hp: 900, lp: 0, roll: 'snare', rollFrom: 0, fast: 4, out: 0.5, gap: 0, crash: true, boom: 1, rev: false, bars: 4 },
  dubstep: { riser: 0.8, hp: 700, lp: 0, roll: 'snare', rollFrom: 0.25, fast: 4, out: 0.5, gap: 1, crash: true, boom: 1, rev: false, bars: 4 },
  techno: { riser: 0.3, hp: 0, lp: 400, roll: 'none', rollFrom: 1, fast: 4, out: 0.75, gap: 0, crash: false, boom: 0, rev: true, bars: 8 },
  house: { riser: 0.25, hp: 0, lp: 600, roll: 'snare', rollFrom: 0.5, fast: 2, out: 0.875, gap: 0, crash: true, boom: 0, rev: false, bars: 8 },
  rap: { riser: 0, hp: 0, lp: 0, roll: 'hat', rollFrom: 0.5, fast: 4, out: 0.75, gap: 0, crash: false, boom: 0, rev: false, bars: 1 },
  boombap: { riser: 0, hp: 0, lp: 900, roll: 'none', rollFrom: 1, fast: 4, out: 0.75, gap: 0.5, crash: false, boom: 0, rev: false, bars: 1 },
  dnb: { riser: 0.5, hp: 600, lp: 0, roll: 'snare', rollFrom: 0.5, fast: 4, out: 0.875, gap: 0, crash: true, boom: 0.5, rev: false, bars: 4 },
  liquid: { riser: 0.25, hp: 0, lp: 700, roll: 'snare', rollFrom: 0.75, fast: 4, out: 0.875, gap: 0, crash: true, boom: 0, rev: true, bars: 4 },
  psy: { riser: 0.5, hp: 0, lp: 350, roll: 'snare', rollFrom: 0.75, fast: 4, out: 0.875, gap: 0, crash: false, boom: 0, rev: true, bars: 8 },
  hard: { riser: 0.8, hp: 600, lp: 0, roll: 'kick', rollFrom: 0, fast: 4, out: 2, gap: 0.5, crash: true, boom: 0.8, rev: false, bars: 4 },
  synth: { riser: 0.3, hp: 0, lp: 700, roll: 'tom', rollFrom: 0.75, fast: 4, out: 1, gap: 0, crash: true, boom: 0, rev: false, bars: 2 },
  soft: { riser: 0, hp: 0, lp: 500, roll: 'none', rollFrom: 1, fast: 4, out: 1, gap: 0, crash: false, boom: 0, rev: true, bars: 4 },
};
const BUILD_OF: Record<string, string> = {
  trance: 'edm', hyperpop: 'edm', jersey: 'edm', baile: 'edm',
  dubstep: 'dubstep', halftime: 'dubstep', darkstep: 'dubstep',
  techno: 'techno', hardtechno: 'techno', hypnotic: 'techno', industrial: 'techno', ebm: 'techno', gqom: 'techno', dub: 'techno', deepdub: 'techno',
  house: 'house', garage: 'house', disco: 'house', afro: 'house', dancehall: 'house',
  trap: 'rap', detroit: 'rap', drill: 'rap', phonk: 'rap', crunk: 'rap', hyphy: 'rap', grime: 'rap', cloud: 'rap', memphis: 'rap', screwed: 'rap',
  rap: 'boombap', beattape: 'boombap', lofirap: 'boombap', triphop: 'boombap',
  dnb: 'dnb', neuro: 'dnb', breaks: 'dnb', breakcore: 'dnb', idm: 'dnb',
  liquid: 'liquid',
  psy: 'psy', darkpsy: 'psy', hitech: 'psy', psydub: 'psy',
  gabber: 'hard',
  synthwave: 'synth', darksynth: 'synth', darkwave: 'synth', witch: 'synth',
  lofi: 'soft', jazz: 'soft', folktronica: 'soft',
  deephouse: 'house', lofihouse: 'house', acidhouse: 'house', proghouse: 'house', frenchhouse: 'house', afrohouse: 'house', ukfunky: 'house', nudisco: 'house', italo: 'house',
  melodictechno: 'techno', detroittechno: 'techno', melodicdub: 'dubstep', jungle: 'dnb', bigbeat: 'dnb', atmosdnb: 'liquid', futuregarage: 'liquid',
  goa: 'psy', progpsy: 'psy', suomi: 'psy', glitchhop: 'rap', wave: 'rap', moombahton: 'edm', futurebass: 'edm',
  synthpop: 'synth', dreamwave: 'synth', motorik: 'synth', dreampop: 'soft',
};
// Each build varies a little too, so two in a row don't sound the same.
function buildStyleFor(genre: string, drums: boolean): BuildStyle {
  const base = BUILD_STYLES[BUILD_OF[genre] ?? (drums ? 'house' : 'soft')];
  const s = { ...base };
  const r = Math.random;
  if (s.riser > 0) s.riser *= 0.6 + r() * 0.6;
  if (s.roll !== 'none' && r() < 0.3) s.rollFrom = Math.min(0.875, s.rollFrom + 0.25);
  if (s.roll === 'snare' && r() < 0.25) s.fast = 2;
  if (s.gap === 0 && s.out < 1 && r() < 0.2) s.gap = 0.5;
  if (!s.rev && s.boom === 0 && r() < 0.3) s.rev = true;
  if (s.crash && r() < 0.2) s.crash = false;
  return s;
}
/** Song mode: a Build section takes the genre's build length. */
function fitBuilds(form: SongSection[], genre: string, drums: boolean): SongSection[] {
  const st = BUILD_STYLES[BUILD_OF[genre] ?? (drums ? 'house' : 'soft')];
  return form.map((x) => (x.name === 'Build' ? { ...x, bars: st.bars * (Math.random() < 0.25 && st.bars < 8 ? 2 : 1) } : x));
}
const ROLE: Record<SongSection['name'], Role> = { Intro: 'start', Verse: 'verse', Build: 'build', Drop: 'peak', Chorus: 'peak', Breakdown: 'break', Bridge: 'break', Outro: 'end' };
const BEAT_MOVES: Record<Role, BeatMove[]> = {
  start: ['hats', 'sparse', 'full'],
  verse: ['half', 'sparse', 'full', 'swap', 'hats'],
  build: ['full', 'sparse', 'half'],
  peak: ['full', 'busy', 'swap'],
  break: ['hats', 'sparse', 'half'],
  end: ['half', 'sparse', 'hats', 'full'],
};
const PIC_MOVES: Record<Role, PicMove[]> = {
  start: ['same', 'calm', 'mono'],
  verse: ['same', 'hue', 'calm'],
  build: ['same', 'mono', 'lean'],
  peak: ['vivid', 'hue', 'lean', 'same'],
  break: ['calm', 'mono', 'hue'],
  end: ['calm', 'same', 'mono'],
};
// The bold moves only come in as Variation goes up.
const BOLD = new Set<string>(['hats', 'busy', 'swap', 'mono', 'vivid']);
function rollMove<M extends string>(moves: M[], plain: M, full: Record<M, number>, vary: number, lean: number, last: M | undefined, atLeast: number): M {
  if (vary <= 0) return plain;
  let opts = moves.filter((m) => full[m] >= atLeast - 0.001);
  if (!opts.length) opts = moves.filter((m) => full[m] === Math.max(...moves.map((x) => full[x])));
  if (opts.length > 1 && last !== undefined) opts = opts.filter((m) => m !== last) as M[];
  const weight = (m: M) => {
    let wt = Math.max(0.15, 1 + lean * (full[m] - 0.5) * 3);
    if (BOLD.has(m)) wt *= Math.min(1, vary * 1.6);
    // Low Variation mostly keeps things as they are.
    if (m === plain) wt *= 1 + (1 - vary) * 4;
    return wt;
  };
  const sum = opts.reduce((a, m) => a + weight(m), 0);
  let r = Math.random() * sum;
  for (const m of opts) if ((r -= weight(m)) <= 0) return m;
  return opts[opts.length - 1];
}

export class ParticleSound {
  private ctx: AudioContext;
  private master: GainNode;
  private dry: GainNode;
  // The drums' own bus (Crunch): straight into dry until Crunch is up.
  private drumBus: GainNode;
  private crunchAt = -1;
  private crunchNodes: AudioNode[] = [];
  // While a drum hit is being made: its row, and how hard it's hit (0 … ~1.2).
  private hitRow: DrumRow | null = null;
  private hitVel = 1;
  // The worklet engines (engines.ts): null until first asked for, then whether they loaded.
  private analogOk: boolean | null = null;
  /** Set when the engine couldn't keep up and the sound fell back to Classic. */
  engineFellBack = false;
  /** Called once when the engine falls back to Classic. */
  onFellBack: (() => void) | null = null;
  // The load watch: audio time against the wall clock (and the browser's own
  // underrun count where it has one), over two-second windows.
  private loadAt: [number, number, number] | null = null;
  private loadStrikes = 0;
  /** The engine playing now: the one picked, unless it couldn't load or keep up. */
  private get engine(): Engine {
    const e = this.p.engine ?? 'classic';
    if (e === 'classic' || this.engineFellBack) return 'classic';
    return WORKLET_ENGINES.has(e) && this.analogOk !== true ? 'classic' : e;
  }
  private get analog() {
    return this.engine === 'analog';
  }
  /** This engine's source for one oscillator of a voice, or Web Audio's own. */
  private osc(type: OscillatorType, h: VoiceHint): OscillatorNode | Osc {
    const o = engineOsc(this.ctx, this.engine, type, { density: this.grainDensity, ...h });
    if (o) return o;
    const n = this.ctx.createOscillator();
    n.type = type;
    return n;
  }
  // Granular: grains a second, from the field (more particles, faster, denser).
  private grainDensity = 40;
  private engineWas: Engine = 'classic';
  private drumK = 1; // a full-strength hit's level right now (Drums, and quieter under music)
  // The open hat still ringing, so a closed one can choke it.
  private openHat: { g: GainNode; t: number; end: number } | null = null;
  private wet: GainNode;
  // Staging (with a modelled Reverb type): each instrument's place in the room.
  // Its reverb send goes through its zone: near (drums, bass) with a long gap
  // before the reflections and less of them; far (pad, chimes, grains) with
  // almost no gap, more of them and duller. Classic: all three neutral.
  private zones!: Record<Zone, { in: GainNode; pre: DelayNode; lp: BiquadFilterNode; out: GainNode }>;
  private noise: AudioBuffer;
  // Struck and bass voices still sounding, by the time each one ends. Counted from
  // the clock, not from onended: a source that isn't wired to the output (the
  // silent oscillators under a modelled string) may never fire onended, and a
  // count that leaks fills up and refuses every bass and string note.
  private voiceEnds: number[] = [];
  private get voices() {
    const now = this.ctx.currentTime;
    if (this.voiceEnds.length && this.voiceEnds[0] <= now) this.voiceEnds = this.voiceEnds.filter((e) => e > now);
    return this.voiceEnds.length;
  }
  private addVoice(end: number) {
    this.voiceEnds.push(end);
    this.voiceEnds.sort((a, b) => a - b);
  }
  private tokens = NOTE_RATE;
  private grainDebt = 0;
  private lastThump = 0;
  private lastBoom = 0;
  private p: SoundParams;
  // Harmony and phrasing.
  private beat = 0; // beats since start, fractional
  private chord = 0; // index into the progression
  private energy = 0; // smoothed field speed
  private phraseOn = true;
  private phraseLeft = 8; // beats left in this phrase or rest
  private chordPos = 0; // progress to the next chord (With the energy)
  private lastChange = 0; // beat of the last chord change
  private eSlow = 0; // energy, slower: a jump above it is a surge
  private songRoot = -1; // the chord heard in the song (Follow the song)
  private songLive = false;
  private moveAvg = 1; // how far a crossing particle usually moves a frame
  private depthOn = false;
  // Effects, built the first time they're turned up.
  private tone: BiquadFilterNode;
  private comp: DynamicsCompressorNode;
  private echoIn: GainNode | null = null;
  private echoDelay: DelayNode | null = null;
  private echoFb: GainNode | null = null;
  private echoFb2: GainNode | null = null;
  private echoPans: StereoPannerNode[] = [];
  private echoDelay2: DelayNode | null = null;
  private phaserWet: GainNode | null = null;
  private phaserDry: GainNode | null = null;
  private tremGain: GainNode | null = null;
  private tremPan: StereoPannerNode | null = null;
  private tremLfo: OscillatorNode | null = null;
  private tremVol: GainNode | null = null;
  private tremSide: GainNode | null = null;
  private shimGain: GainNode | null = null;
  private makeup: GainNode;
  private ana: AnalyserNode | null = null;
  private anaBins: Uint8Array<ArrayBuffer> | null = null;
  /** The sound's own spectrum in `out.length` bands (as AudioInput.spectrum). */
  private peakBuf: Float32Array<ArrayBuffer> | null = null;
  /** How hard the safety limiter at the end is working, in dB (0: not at all). */
  limiting(): number {
    return this.running ? Math.max(0, -(this.safeIn as DynamicsCompressorNode).reduction) : 0;
  }
  /** The loudest sample of the output in the last ~45 ms: 1 is full scale, above it clips. */
  outPeak(): number {
    const a = this.ana;
    if (!a || !this.running) return 0;
    const b = (this.peakBuf ??= new Float32Array(a.fftSize));
    a.getFloatTimeDomainData(b);
    let m = 0;
    for (let i = 0; i < b.length; i++) m = Math.max(m, Math.abs(b[i]));
    return m;
  }
  spectrum(out: Float32Array) {
    const a = this.ana;
    if (!a || !this.running) return out.fill(0);
    const F = (this.anaBins ??= new Uint8Array(a.frequencyBinCount));
    a.getByteFrequencyData(F);
    return bandsOf(F, this.ctx.sampleRate / a.fftSize, out);
  }
  private tapeDelay: DelayNode | null = null;
  private tapeGain: GainNode | null = null;
  private lastTape = 0;
  // Field drive state.
  private voicing = 0; // 1 tense, -1 open
  private spreadS = 0.6;
  // The field's song (Field drive): energy over the last bars, a slower one for
  // surges, where the crowd sits (0 bottom … 1 top), the beat move it asks for,
  // the key the scene's colour sets and the tempo it nudges to. All of it moves
  // only at bar lines, from smoothed readings, so the sound can't chase itself.
  private eBar = 0;
  private eBarSlow = 0;
  private hiS = 0.5;
  private fieldMv: BeatMove | null = null;
  private keyShift = 0;
  private keyWant = 0;
  private keyBars = 0;
  private tempoNow = 0;
  private lastSurge = -999;
  private fieldBarN = -1;
  private tempoBase = 0;
  private lenK = 1;
  private swept = false;
  private echoFbNow = 0;
  private chorusOut: GainNode | null = null;
  // The end of the effects chain (feeds the compressor); Drive and Lo-fi are
  // spliced in here the first time they're turned up.
  private shelf: BiquadFilterNode;
  private chainEnd: AudioNode;
  private lowShelf: BiquadFilterNode;
  private bassDuck: GainNode;
  private thumpShaper: WaveShaperNode | null = null;
  private driveShaper: WaveShaperNode | null = null;
  private driveK = -1;
  private lofiShaper: WaveShaperNode | null = null;
  private lofiLp: BiquadFilterNode | null = null;
  private lofiHiss: GainNode | null = null;
  private lofiHp: BiquadFilterNode | null = null;
  private lofiCrackle: GainNode | null = null;
  private lofiBits = -1;
  private verb: ConvolverNode;
  private scBass: GainNode;
  private scPad: GainNode;
  // --- For the sound studio (only filled while it is open) ---
  /** Mute and solo, for listening (not saved). */
  muted = new Set<Layer>();
  solo: Layer | null = null;
  /** Note log: a ring of the last notes (layer, beat, loudness, pitch 0..1, length in beats). */
  logOn = false;
  logN = 0;
  evL = new Uint8Array(LOG);
  evB = new Float64Array(LOG);
  evV = new Float32Array(LOG);
  evP = new Float32Array(LOG);
  evD = new Float32Array(LOG);
  /** Level per layer, jumping with each note and falling back. */
  levels = new Float32Array(LAYERS.length);
  /** Beat grid: what played this bar and last (kick, snare, hat, bass × 16 steps). */
  gridNow = new Uint8Array(64);
  gridLast = new Uint8Array(64);
  /** Beats since start and the tempo, for drawing. */
  /** The chord playing now: its scale degree, and its root's pitch class. */
  get chordDeg() {
    return this.chordRoot();
  }
  get chordPc() {
    return ((Math.round(69 + 12 * Math.log2(this.freq(this.chordRoot()) / 440)) % 12) + 12) % 12;
  }
  get beatNow() {
    return this.beat;
  }
  bpmNow = 90;
  private cur: Layer = 'strings';
  private lastRootLogged = -999;
  // Pad: the first layer, and any layered on top of it (padLayers).
  private pad0!: PadLayer;
  private padMore: PadLayer[] = [];
  private padLfo = 0;
  private padSwell = 0;
  private padDuck!: GainNode;
  private padBeat = -1;
  private padBeatNew = false;
  // Strings: when each last rang (ms).
  /** When each string last rang (ms), for drawing them. */
  stringAt: number[] = [];
  // How many crossings each string usually gets a frame, so a sudden crowd rings it.
  private stringAvg: number[] = [];
  // Step sequencer.
  /** The step column playing now (0-15), for drawing it. */
  step = -1;
  private grid = new Float32Array(ROWS);
  private gridMean = 1;
  // Touch.
  private touchVoices: TouchVoice[] = [];
  private lastSparkle = 0;
  /** Where the scanline is in its sweep, 0..1 (scanPos: where it is drawn, 0..1). */
  scanX = 0;
  scanPos = 0;
  private scanSlot = -1;
  private scanBeat = -1;

  constructor(p: SoundParams) {
    this.p = p;
    // iOS mutes Web Audio with the ring switch unless the page says it plays media.
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    // Not while the mic listens: that needs play-and-record (audio.ts), which plays through the switch too.
    if (nav.audioSession && nav.audioSession.type !== 'play-and-record') nav.audioSession.type = 'playback';
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    // Make-up gain after the compressor: Glue squeezes harder and lifts it back.
    this.makeup = ctx.createGain();
    // Safety at the very end, always on: a fast limiter, then a soft clip that
    // rounds off what slips past, so peaks never pass about -1 dB.
    const safeLim = ctx.createDynamicsCompressor();
    safeLim.threshold.value = -2.5;
    safeLim.knee.value = 0;
    safeLim.ratio.value = 20;
    safeLim.attack.value = 0;
    safeLim.release.value = 0.1;
    const half = ctx.createGain();
    half.gain.value = 0.5;
    const clip = ctx.createWaveShaper();
    clip.curve = softClipCurve();
    clip.oversample = '4x';
    safeLim.connect(half).connect(clip).connect(ctx.destination);
    this.safeIn = safeLim;
    this.safeOut = clip;
    comp.connect(this.makeup).connect(safeLim);
    // A tap on the final mix, for the spectrum shapes to show this sound.
    this.ana = ctx.createAnalyser();
    this.ana.fftSize = 2048;
    this.ana.smoothingTimeConstant = 0.6;
    clip.connect(this.ana);
    this.comp = comp;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    // Filter sweep: a low-pass over everything, wide open unless Sweep is up.
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 20000;
    // Brightness: a high shelf over everything (flat at 0).
    this.shelf = ctx.createBiquadFilter();
    this.shelf.type = 'highshelf';
    this.shelf.frequency.value = 3000;
    this.shelf.gain.value = 0;
    // Low end: a low shelf over everything (flat at 0).
    this.lowShelf = ctx.createBiquadFilter();
    this.lowShelf.type = 'lowshelf';
    this.lowShelf.frequency.value = 90;
    this.lowShelf.gain.value = 0;
    this.master.connect(this.tone).connect(this.shelf).connect(this.lowShelf).connect(comp);
    this.chainEnd = this.lowShelf;
    this.dry = ctx.createGain();
    this.dry.connect(this.master);
    this.drumBus = ctx.createGain();
    this.drumBus.connect(this.dry);
    const verb = (this.verb = ctx.createConvolver());
    verb.buffer = this.impulse(2.8);
    this.wet = ctx.createGain();
    this.wet.connect(verb);
    verb.connect(this.master);
    const zone = () => {
      const z = { in: ctx.createGain(), pre: ctx.createDelay(0.1), lp: ctx.createBiquadFilter(), out: ctx.createGain() };
      z.pre.delayTime.value = 0;
      z.lp.type = 'lowpass';
      z.lp.frequency.value = ctx.sampleRate / 2;
      z.lp.Q.value = 0.5;
      z.in.connect(z.pre).connect(z.lp).connect(z.out).connect(this.wet);
      return z;
    };
    this.zones = { near: zone(), mid: zone(), far: zone() };
    // The bass goes through one gain, so the kick can duck it (Low end), then
    // Mix polish's sidechain (a plain 1 unless that's on).
    this.bassDuck = ctx.createGain();
    this.scBass = ctx.createGain();
    this.bassDuck.connect(this.scBass).connect(this.dry);
    const bw = ctx.createGain();
    bw.gain.value = 0.12;
    this.scBass.connect(bw).connect(this.zones.near.in);

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = this.noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

    // Pad: four chord notes, each a detuned pair spread across the stereo
    // field, through one filter; a sub under the root and breathy air on top.
    // Notes move to the nearest note of the next chord (voice leading), each
    // oscillator drifts a little, and a new chord swells.
    this.padDuck = ctx.createGain();
    // Mix polish's sidechain (a plain 1 unless that's on).
    this.scPad = ctx.createGain();
    this.padDuck.connect(this.scPad);
    this.send(this.scPad, 0.9, true, 'far');
    this.pad0 = new PadLayer(ctx, this.noise, this.padDuck);

    this.set(p);
  }

  /** Browsers start audio suspended until a tap; call from a user gesture. */
  resume() {
    if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
  }
  /** iOS can come back from another app saying it runs while nothing is
   *  heard: stop and start the audio again (call from a tap). */
  restart() {
    const c = this.ctx;
    void c.suspend().then(() => c.resume()).catch(() => this.resume());
  }
  /** False while the browser holds the audio (iOS after another app), until a tap. */
  get running() {
    return this.ctx.state === 'running';
  }

  set(p: SoundParams) {
    // Picking an engine again after a fallback gives it another try.
    if ((p.engine ?? 'classic') !== this.engineWas) {
      this.engineWas = p.engine ?? 'classic';
      this.engineFellBack = false;
    }
    this.p = p;
    const t = this.ctx.currentTime;
    if (p.engine && WORKLET_ENGINES.has(p.engine) && this.analogOk === null) {
      this.analogOk = false;
      void loadEngines(this.ctx).then((ok) => (this.analogOk = ok));
    }
    this.crunchSet(p.crunch ?? 0, p.engine);
    this.master.gain.setTargetAtTime(p.vol * 0.9 * this.lev, t, 0.08);
    this.wet.gain.setTargetAtTime(p.reverb * 0.8, t, 0.1);
    this.dry.gain.setTargetAtTime(1 - p.reverb * 0.35, t, 0.1);
    if (p.echo > 0) this.ensureEcho();
    if (this.echoIn && this.echoFb) {
      this.echoIn.gain.setTargetAtTime(p.echo * 0.55, t, 0.1);
      this.echoFb.gain.setTargetAtTime(0.25 + p.echo * 0.35, t, 0.1);
      this.echoFb2?.gain.setTargetAtTime(0.25 + p.echo * 0.35, t, 0.1);
      this.echoFbNow = 0;
      this.echoPans.forEach((pn, k) => pn.pan.setTargetAtTime(p.ping ? (k ? 0.85 : -0.85) : 0, t, 0.1));
    }
    if ((p.phaser ?? 0) > 0) this.ensurePhaser();
    if (this.phaserWet && this.phaserDry) {
      this.phaserWet.gain.setTargetAtTime((p.phaser ?? 0) * 0.85, t, 0.1);
      this.phaserDry.gain.setTargetAtTime(1 - (p.phaser ?? 0) * 0.25, t, 0.1);
    }
    if ((p.trem ?? 0) > 0) this.ensureTrem();
    if (this.tremGain && this.tremVol && this.tremSide) {
      const k = p.trem ?? 0;
      const vol = p.tremMode !== 'pan';
      this.tremGain.gain.setTargetAtTime(vol ? 1 - k * 0.45 : 1, t, 0.05);
      this.tremVol.gain.setTargetAtTime(vol ? k * 0.45 : 0, t, 0.05);
      this.tremSide.gain.setTargetAtTime(vol ? 0 : k * 0.85, t, 0.05);
    }
    if ((p.shimmer ?? 0) > 0) this.ensureShimmer();
    this.shimGain?.gain.setTargetAtTime((p.shimmer ?? 0) * 0.9, t, 0.2);
    // Glue: the master compressor squeezes harder, and the make-up lifts it.
    const glue = p.glue ?? 0;
    this.comp.threshold.setTargetAtTime(-14 - glue * 16, t, 0.1);
    this.comp.ratio.setTargetAtTime(4 + glue * 4, t, 0.1);
    this.comp.attack.setTargetAtTime(0.003 + glue * 0.012, t, 0.1);
    this.comp.release.setTargetAtTime(0.25 - glue * 0.1, t, 0.1);
    // Make-up: up to +4 dB, but only as much as the compressor takes off (see captureTick).
    this.glueLift = 20 * Math.log10(1 + glue * 0.6);
    this.setVerb(p.verb ?? 'classic');
    this.setPolish(p.polish ?? 0);
    if ((p.tape ?? 0) > 0) this.ensureTape();
    if (p.chorus > 0) this.ensureChorus();
    if (this.chorusOut) this.chorusOut.gain.setTargetAtTime(p.chorus * 0.8, t, 0.1);
    this.shelf.gain.setTargetAtTime(p.bright * 9, t, 0.1);
    this.lowShelf.gain.setTargetAtTime((p.lowEnd ?? 0) * 8, t, 0.1);
    if (p.drive > 0) this.ensureDrive();
    if (this.driveShaper) {
      const k = Math.round(p.drive * 20) / 20;
      if (k !== this.driveK) {
        this.driveK = k;
        if (k === 0) this.driveShaper.curve = null;
        else {
          // tanh saturation, scaled back so a hotter drive is warmer, not louder.
          const a = 1 + k * 9, c = new Float32Array(1024);
          for (let i = 0; i < 1024; i++) c[i] = (Math.tanh(a * ((i / 1023) * 2 - 1)) / a) * (1 + k * 1.2);
          this.driveShaper.curve = c;
        }
      }
    }
    if (p.lofi > 0) this.ensureLofi();
    if (this.lofiShaper && this.lofiLp && this.lofiHp && this.lofiHiss && this.lofiCrackle) {
      const a = p.lofi, mode = p.lofiMode ?? 'tape';
      // Fewer bits: crush from the start, tape only near the top, the rest never.
      const bits = !a ? 0 : mode === 'crush' ? Math.max(4, Math.round(12 - a * 8)) : mode === 'tape' && a > 0.75 ? Math.round(12 - (a - 0.75) * 12) : 0;
      if (bits !== this.lofiBits) {
        this.lofiBits = bits;
        if (!bits) this.lofiShaper.curve = null;
        else {
          const st = 2 ** bits / 2, c = new Float32Array(4096);
          for (let i = 0; i < 4096; i++) c[i] = Math.round(((i / 4095) * 2 - 1) * st) / st;
          this.lofiShaper.curve = c;
        }
      }
      // [low-pass Hz, its Q, high-pass Hz, hiss, crackle]
      const [lp, q, hp, hiss, crackle] = !a ? [20000, 0.7, 10, 0, 0]
        : mode === 'vinyl' ? [12000 - a * 6000, 0.7, 20 + a * 60, a * 0.0006, a * 0.5]
        : mode === 'radio' ? [6000 - a * 3000, 1.4, 200 + a * 500, 0, 0]
        : mode === 'crush' ? [20000 - a * 9000, 0.7, 10, 0, 0]
        : mode === 'muffle' ? [6000 - a * 5000, 1, 10, 0, 0]
        : [9000 - a * 5500, 0.7, 10, a * 0.0025, 0];
      this.lofiLp.frequency.setTargetAtTime(lp, t, 0.1);
      this.lofiLp.Q.setTargetAtTime(q, t, 0.1);
      this.lofiHp.frequency.setTargetAtTime(hp, t, 0.1);
      this.lofiHiss.gain.setTargetAtTime(hiss, t, 0.2);
      this.lofiCrackle.gain.setTargetAtTime(crackle, t, 0.2);
    }
    this.pad0.setKind(p.padSound, t);
    this.setPadLayers(p.pad > 0 ? p.padLayers ?? [] : []);
    if (p.sweep === 0) {
      this.tone.frequency.setTargetAtTime(20000, t, 0.2);
      this.tone.Q.value = 0.7;
    }
  }

  // Drum hits as they're scheduled, for the field to move with (see takeDrumHits).
  // Melodic notes go in too (kind 'note', with the pitch class), so they can light the picture.
  private drumQ: SoundEvent[] = [];
  // How high the crowd sits in the column playing now (0 top … 1 bottom).
  private colY = 0.5;
  private stepNow = 0;
  private hitBeat = -99;
  private grainT = -1;
  private grainStep = -1;
  private grainN = 0;
  private chimeStep = -1;
  private drumEv(kind: 'kick' | 'snare' | 'hat' | 'crash', k: number, when: number) {
    if (!this.audible('drums') || this.drumQ.length > 128) return;
    this.drumQ.push({ kind, k, at: this.ctx.currentTime + when, col: this.stepNow, x: (this.stepNow + 0.5) / 16, y: this.colY });
  }
  /**
   * The sounds heard by now (drums, bass, notes): kind, strength and the column (0..15) that played.
   * A hit is due once it has reached the speakers: its scheduled time plus the
   * output latency the browser reports, plus `delay` seconds more (Delay reactions).
   */
  takeDrumHits(delay = 0): SoundEvent[] {
    const c = this.ctx;
    const now = c.currentTime - (c.outputLatency ?? 0) - (c.baseLatency ?? 0) - delay;
    const due = this.drumQ.filter((e) => e.at <= now);
    if (due.length) this.drumQ = this.drumQ.filter((e) => e.at > now);
    return due;
  }

  /** How loud a layer has just played, 0..1 (falls back between notes). */
  levelOf(l: Layer) {
    return this.levels[LI[l]];
  }

  audible(l: Layer) {
    return this.solo ? this.solo === l : !this.muted.has(l);
  }

  private log(l: Layer, v: number, pitch: number, dur: number, when = 0) {
    this.levels[LI[l]] = Math.min(1, Math.max(this.levels[LI[l]], v * 1.4));
    if (!this.logOn) return;
    const k = this.logN++ % LOG;
    this.evL[k] = LI[l];
    this.evB[k] = this.beat + when * (this.bpmNow / 60);
    this.evV[k] = v;
    this.evP[k] = pitch;
    this.evD[k] = dur;
  }

  /** The progression as scale degrees (Follow the song: just the chord heard). */
  progression(): number[] {
    if (this.p.chordMove === 'song' && this.songLive && this.songRoot >= 0) return [this.songRoot];
    return this.p.prog === 'custom' ? (this.p.progList.length ? this.p.progList : [0]) : PROGS[this.p.prog];
  }
  /** Which entry of the progression plays now. */
  progIndex() {
    return this.chord % this.progression().length;
  }
  /** A chord's name from its scale degree: "Am", "F", "B°". */
  chordName(deg: number) {
    const sc = SCALES[this.p.scale];
    const L = sc.length;
    const at = (j: number) => sc[(((deg + j) % L) + L) % L] + 12 * Math.floor((deg + j) / L);
    const root = (this.root + at(0) + 120) % 12;
    const third = at(2) - at(0), fifth = at(4) - at(0);
    const q = fifth === 6 ? '°' : fifth === 8 ? '+' : third === 3 ? 'm' : third === 4 ? '' : 'sus';
    return NOTE_NAMES[root] + q;
  }
  chordNow() {
    return this.chordName(this.chordRoot());
  }
  /** The next chord, or '' when it can't be known (following the song). */
  chordNext() {
    if (this.p.chordMove === 'song' && this.songLive) return '';
    const pr = this.progression();
    return this.chordName(pr[(this.chord + 1) % pr.length]);
  }
  /** Beats until the chord changes, when that is known. */
  beatsToChange() {
    if (this.p.chordMove !== 'bars') return -1;
    const per = 4 * Math.max(1, this.p.chordBars);
    return per - (this.beat % per);
  }
  /** Jump straight to entry i of the progression (a chord pad). */
  jumpChord(i: number) {
    const n = this.progression().length;
    this.chord = this.chord - (this.chord % n) + (((i % n) + n) % n);
    this.lastChange = this.beat;
    this.chordPos = 0;
  }

  /** Jump to the next chord now (the Next chord button). */
  nextChord() {
    this.chord++;
    this.lastChange = this.beat;
    this.chordPos = 0;
    this.songRoot = -1;
  }

  // Echo: a delay in time with the beat (a dotted eighth), each repeat darker.
  private ensureEcho() {
    if (this.echoIn) return;
    const ctx = this.ctx;
    this.echoIn = ctx.createGain();
    this.echoIn.gain.value = 0;
    const d = (this.echoDelay = ctx.createDelay(2));
    d.delayTime.value = 0.5;
    const fb = (this.echoFb = ctx.createGain());
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 220;
    // Two delays take turns: repeats alternate between them, so with
    // Ping-pong each side gets every other repeat.
    const d2 = (this.echoDelay2 = ctx.createDelay(2));
    d2.delayTime.value = 0.5;
    const fb2 = (this.echoFb2 = ctx.createGain());
    const pA = ctx.createStereoPanner();
    const pB = ctx.createStereoPanner();
    this.echoPans = [pA, pB];
    this.echoIn.connect(d).connect(lp).connect(hp);
    hp.connect(fb2).connect(d2);
    d2.connect(fb).connect(d);
    hp.connect(pA).connect(this.master);
    d2.connect(pB).connect(this.master);
    const w = ctx.createGain();
    w.gain.value = 0.4;
    hp.connect(w).connect(this.wet);
    d2.connect(w);
  }

  // Phaser: four all-pass filters swept slowly, mixed back with the dry sound.
  private ensurePhaser() {
    if (this.phaserWet) return;
    const ctx = this.ctx;
    const inp = ctx.createGain();
    const out = ctx.createGain();
    this.phaserDry = ctx.createGain();
    this.phaserWet = ctx.createGain();
    this.phaserWet.gain.value = 0;
    inp.connect(this.phaserDry).connect(out);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.18;
    let last: AudioNode = inp;
    for (let k = 0; k < 4; k++) {
      const ap = ctx.createBiquadFilter();
      ap.type = 'allpass';
      ap.frequency.value = 500 + k * 350;
      ap.Q.value = 0.6;
      const lg = ctx.createGain();
      lg.gain.value = 300 + k * 260;
      lfo.connect(lg).connect(ap.frequency);
      last.connect(ap);
      last = ap;
    }
    last.connect(this.phaserWet).connect(out);
    lfo.start();
    this.splice(inp, out);
  }

  // Tremolo / auto-pan: one wave in time with the tempo moves the volume, or
  // the sound between left and right.
  private ensureTrem() {
    if (this.tremGain) return;
    const ctx = this.ctx;
    this.tremGain = ctx.createGain();
    this.tremPan = ctx.createStereoPanner();
    this.tremLfo = ctx.createOscillator();
    this.tremLfo.frequency.value = 3;
    this.tremVol = ctx.createGain();
    this.tremVol.gain.value = 0;
    this.tremSide = ctx.createGain();
    this.tremSide.gain.value = 0;
    this.tremLfo.connect(this.tremVol).connect(this.tremGain.gain);
    this.tremLfo.connect(this.tremSide).connect(this.tremPan.pan);
    this.tremLfo.start();
    this.tremGain.connect(this.tremPan);
    this.splice(this.tremGain, this.tremPan);
  }

  // Shimmer: the reverb send, folded an octave up (a full-wave rectifier
  // doubles the pitch), cleaned up and fed to a long, bright tail.
  private ensureShimmer() {
    if (this.shimGain) return;
    const ctx = this.ctx;
    const rect = ctx.createWaveShaper();
    const c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) c[i] = Math.abs((i / 1023) * 2 - 1) * 1.6;
    rect.curve = c;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 600;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 7000;
    this.shimGain = ctx.createGain();
    this.shimGain.gain.value = 0;
    const verb = ctx.createConvolver();
    verb.buffer = this.impulse(5.5);
    this.wet.connect(rect).connect(hp).connect(lp).connect(this.shimGain).connect(verb).connect(this.master);
  }

  // Tape stop: a delay whose time is swept up drags the pitch down; swept
  // back, it springs up again.
  private ensureTape() {
    if (this.tapeDelay) return;
    this.tapeDelay = this.ctx.createDelay(1);
    this.tapeDelay.delayTime.value = 0;
    this.tapeGain = this.ctx.createGain();
    this.tapeDelay.connect(this.tapeGain);
    this.splice(this.tapeDelay, this.tapeGain);
  }
  private tapeStop(k: number, t: number) {
    const d = this.tapeDelay?.delayTime;
    const g = this.tapeGain?.gain;
    if (!d || !g) return;
    const depth = 0.12 + 0.22 * k;
    d.cancelScheduledValues(t);
    d.setValueAtTime(d.value, t);
    d.linearRampToValueAtTime(depth, t + 0.45);
    d.linearRampToValueAtTime(0, t + 0.8);
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(1 - k * 0.45, t + 0.45);
    g.linearRampToValueAtTime(1, t + 0.8);
  }

  private splice(a: AudioNode, b: AudioNode) {
    this.chainEnd.disconnect(this.comp);
    this.chainEnd.connect(a);
    b.connect(this.comp);
    this.chainEnd = b;
  }

  // Drive: a soft-clipping waveshaper, warm at low settings, fuzzy at the top.
  private ensureDrive() {
    if (this.driveShaper) return;
    this.driveShaper = this.ctx.createWaveShaper();
    this.driveShaper.oversample = '2x';
    this.splice(this.driveShaper, this.driveShaper);
  }

  // Lo-fi: fewer bits (a staircase waveshaper), a band of what's left (a
  // low-pass and a high-pass), and tape hiss or vinyl crackle underneath.
  private ensureLofi() {
    if (this.lofiShaper) return;
    const ctx = this.ctx;
    this.lofiShaper = ctx.createWaveShaper();
    this.lofiLp = ctx.createBiquadFilter();
    this.lofiLp.type = 'lowpass';
    this.lofiLp.frequency.value = 20000;
    this.lofiHp = ctx.createBiquadFilter();
    this.lofiHp.type = 'highpass';
    this.lofiHp.frequency.value = 10;
    this.lofiShaper.connect(this.lofiLp).connect(this.lofiHp);
    this.splice(this.lofiShaper, this.lofiHp);
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 4000;
    bp.Q.value = 0.5;
    this.lofiHiss = ctx.createGain();
    this.lofiHiss.gain.value = 0;
    src.connect(bp).connect(this.lofiHiss).connect(this.comp);
    src.start();
    // Crackle: a few seconds of sparse clicks, each a different size.
    const n = ctx.sampleRate * 3, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < 40; i++) {
      const at = (Math.random() * (n - 64)) | 0, amp = (0.02 + Math.random() ** 3 * 0.1) * (Math.random() < 0.5 ? -1 : 1);
      for (let j = 0; j < 24; j++) d[at + j] += amp * Math.exp(-j / 4);
    }
    const cs = ctx.createBufferSource();
    cs.buffer = buf;
    cs.loop = true;
    const chp = ctx.createBiquadFilter();
    chp.type = 'highpass';
    chp.frequency.value = 1500;
    this.lofiCrackle = ctx.createGain();
    this.lofiCrackle.gain.value = 0;
    cs.connect(chp).connect(this.lofiCrackle).connect(this.comp);
    cs.start();
  }

  // Pad layers on top of the first: made and dropped as they're added and taken away.
  private setPadLayers(list: PadLayerParams[]) {
    while (this.padMore.length > list.length) this.padMore.pop()!.stop();
    while (this.padMore.length < list.length) this.padMore.push(new PadLayer(this.ctx, this.noise, this.padDuck));
    this.padMore.forEach((L, i) => (L.phase = (i + 1) * 1.7));
    this.padMore.forEach((L, i) => L.setKind(list[i].sound, this.ctx.currentTime));
  }

  // One pad layer, a frame at a time: its chord (voice-led from its own last
  // one), its level and filter, its own movement, and the drift and sway.
  private padLayerTick(L: PadLayer, d: PadLayerParams, base: number, on: boolean, F: SoundFrame, t: number) {
    const P = this.p;
    const { sound, level } = d;
    const tone = d.tone ?? 0, oct = d.oct ?? 0;
    const pd = PADS[sound] ?? PADS.soft;
    const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
    const chordKey = `${P.scale}${this.root}${P.octave}${this.chordRoot()}${this.voicing}${sound}${oct}`;
    if (chordKey !== L.chord && P.pad > 0 && level > 0) {
      const first = !L.chord;
      L.chord = chordKey;
      const v = this.padVoice(pd, L.midi);
      const glide = first ? 0.01 : Math.max(0.02, 0.35 * Math.pow((d.glide ?? 0.5) * 2, 1.8));
      const oc = 2 ** oct;
      const X = L === this.pad0 ? this.padX : null;
      v.notes.forEach((m, slot) => {
        L.osc[slot * 2].frequency.setTargetAtTime(hz(m) * oc, t, glide);
        L.osc[slot * 2 + 1].frequency.setTargetAtTime(hz(m) * oc, t, glide);
        L.hz[slot] = hz(m) * oc;
        if (X) for (const o of [...X.uni.slice(slot * 4, slot * 4 + 4), X.wA[slot], X.wB[slot]]) o.frequency.setTargetAtTime(hz(m) * oc, t, glide);
      });
      L.sub.frequency.setTargetAtTime(hz(v.sub) * Math.min(1, oc), t, glide);
      if (!pd.airAt) L.airF.frequency.setTargetAtTime(Math.min(9000, hz(v.notes[3]) * oc * 8), t, 0.6);
      if (!first && L === this.pad0) this.padSwell = 1;
    }
    // Its own breath (one slow swell, each layer a little out of step) and Hold.
    const bd = d.breath ?? 0.35;
    const breath = 1 - bd + bd * Math.sin(this.padLfo + L.phase);
    const lively = Math.max(d.hold ? 0.55 : 0, Math.min(1, (this.energy - 0.04) * 3));
    // Pump without drums: on every beat of the clock.
    const pump = d.pump ?? 0;
    if (pump <= 0) L.duck.gain.setTargetAtTime(1, t, 0.1);
    else if (this.padBeatNew && t - L.pumpAt > 0.25 && !(P.drums > 0 && this.audible('drums'))) this.pumpLayer(L, pump, t);
    const swell = this.padSwell * pd.swell;
    const lvl = base * level * lively * breath * (1 + 0.35 * swell);
    this.levels[LI.pad] = Math.max(this.levels[LI.pad], lvl * 0.8);
    L.gain.gain.setTargetAtTime(on ? lvl * 0.3 * pd.gain : 0, t, 0.4);
    if (!(P.pad > 0 && level > 0)) return;
    const sweep = 1 + 0.25 * Math.sin(this.padLfo * 0.21);
    const bloom = 1 + swell * 0.8;
    const f = pd.band
      ? (pd.band + this.energy * pd.band * 0.8 + Math.sin(this.padLfo * 0.37) * pd.band * 0.28) * bloom
      : (400 + this.energy * 1800 + F.spread * 400) * pd.cut * sweep * bloom * (0.75 + 0.6 * F.speed);
    const sw = pd.sweepAmt ? pd.sweepAmt * Math.sin(t * Math.PI * 2 * (pd.sweepHz ?? 0.1)) : 0;
    L.filter.frequency.setTargetAtTime(Math.min(16000, f * 2 ** (tone * 1.6 + sw)), t, 0.5);
    if (pd.airAt) L.airF.frequency.setTargetAtTime(Math.min(12000, pd.airAt * 2 ** ((pd.airSweep ?? 0) * Math.sin(t * Math.PI * 2 * 0.06) + tone)), t, 0.4);
    if (pd.move) L.moveTick(pd, t, this.beat);
    L.chopTick(d.chop ?? 'off', d.chopDepth ?? 0.9, this.beat, this.bpmNow, t);
    L.subGain.gain.setTargetAtTime(pd.sub * 0.22, t, 0.5);
    L.airGain.gain.setTargetAtTime(pd.air * 0.05 * (0.6 + this.energy) * (1 + swell), t, 0.5);
    // Drift and sway, a few times a second (cheap): each oscillator wanders
    // a few cents, each pair leans left and right slowly.
    L.tick += F.dt;
    if (L.tick <= 0.12) return;
    const dt = L.tick;
    L.tick = 0;
    // Shepard: each pair an octave apart, rising; the top one fades out as
    // the bottom one fades in, and they swap places at the octave.
    const ph = pd.rise ? this.beat / pd.rise - Math.floor(this.beat / pd.rise) : 0;
    const wrap = pd.rise ? ph < L.rise : false;
    L.rise = ph;
    for (let k = 0; k < 8; k++) {
      if (pd.rise) {
        const hi = k % 2 === 0;
        const dt2 = (hi ? ph : ph - 1) * 1200;
        const lv = (k < 2 ? 0.26 : 0.18) * 0.62 * (hi ? Math.cos((ph * Math.PI) / 2) : Math.sin((ph * Math.PI) / 2));
        if (wrap) {
          L.osc[k].detune.cancelScheduledValues(t);
          L.osc[k].detune.setValueAtTime(dt2, t);
          L.oscG[k].gain.cancelScheduledValues(t);
          L.oscG[k].gain.setValueAtTime(lv, t);
        } else {
          L.osc[k].detune.setTargetAtTime(dt2, t, 0.08);
          L.oscG[k].gain.setTargetAtTime(lv, t, 0.08);
        }
        continue;
      }
      let dr = L.drift[k] + (Math.random() - 0.5) * pd.drift * dt * 2.2;
      dr *= 1 - Math.min(0.5, dt * 0.35);
      dr = Math.max(-pd.drift, Math.min(pd.drift, dr));
      L.drift[k] = dr;
      const side = k % 2 ? 1 : -1;
      L.osc[k].detune.setTargetAtTime(side * pd.spread * 0.5 + dr, t, 0.25);
      const slot = k >> 1;
      const sway = 0.75 + 0.25 * Math.sin(this.padLfo * 0.13 + slot * 1.7);
      const centre = (slot - 1.5) * 0.18;
      // A spread-out crowd opens the pad wide; a huddle narrows it.
      const wide = pd.width * (0.55 + 0.9 * F.spread) * (d.width ?? 0.5) * 2 * (1 + 0.4 * this.polAmt);
      L.pan[k].pan.setTargetAtTime(Math.max(-1, Math.min(1, centre + side * wide * 0.5 * sway)), t, 0.4);
    }
  }

  // Pump: duck the pad at `when`, back up over most of a beat.
  // Each layer by its own Pump, or by at least `floor` (Low end ducks them all).
  private pump(when: number, k = 1, floor = 0) {
    if (this.p.pad <= 0) return;
    this.padSpecs().forEach(([L, d]) => this.pumpLayer(L, Math.max(d.pump ?? 0, floor) * Math.min(1, k), when));
  }
  private pumpLayer(L: PadLayer, amt: number, when: number) {
    if (amt <= 0) return;
    const g = L.duck.gain;
    const beat = 60 / Math.max(40, this.bpmNow);
    g.cancelScheduledValues(when);
    g.setValueAtTime(g.value, when);
    g.linearRampToValueAtTime(1 - amt * 0.85, when + 0.012);
    g.setTargetAtTime(1, when + 0.03, beat * 0.22);
    L.pumpAt = when;
  }
  // Every pad playing, with its settings: the first, then the ones layered on it.
  private padSpecs(): [PadLayer, PadLayerParams][] {
    const P = this.p;
    const first: PadLayerParams = { sound: P.padSound, level: P.padLevel ?? 1, tone: P.padTone, oct: P.padOct, hold: P.padHold, width: P.padWidth, breath: P.padBreath, glide: P.padGlide, pump: P.padPump, chop: P.padChop, chopDepth: P.padChopDepth };
    const more = P.padLayers ?? [];
    return [[this.pad0, first], ...this.padMore.flatMap((L, i): [PadLayer, PadLayerParams][] => (more[i] ? [[L, more[i]]] : []))];
  }

  // The pad's next chord: root, third (or the fourth for sus), fifth and a
  // colour note, each placed in the octave nearest the note it moves from,
  // so the voices glide a step or two instead of jumping (voice leading).
  private padVoice(d: PadDef, now: number[]) {
    const L = this.L;
    const r = this.chordRoot();
    const color = this.voicing > 0 ? 6 : d.color === 7 ? 6 : d.color === 9 ? 8 : d.color === 4 ? 3 : L;
    const third = d.color === 4 ? 3 : this.voicing < 0 ? 2 + L : 2;
    const classes = [r, r + third, r + 4, r + color];
    const sc = SCALES[this.p.scale];
    const midi = (deg: number) => {
      const o = Math.floor(deg / L);
      return 48 + 12 * this.p.octave + this.root + (d.up ?? 0) + sc[((deg % L) + L) % L] + 12 * o;
    };
    const lo = 52 + 12 * this.p.octave + this.root + (d.up ?? 0);
    const hi = lo + 19;
    const cand = classes.map((c) => {
      const out: number[] = [];
      for (let o = -3; o <= 3; o++) {
        const m = midi(c + o * L);
        if (m >= lo && m <= hi) out.push(m);
      }
      return out.length ? out : [midi(c)];
    });
    const cur = now.map((m, k) => (Number.isFinite(m) ? m : lo + 2 + k * 5));
    let best: number[] = [], bc = 1e9;
    const perms = [[0, 1, 2, 3], [0, 1, 3, 2], [0, 2, 1, 3], [0, 2, 3, 1], [0, 3, 1, 2], [0, 3, 2, 1], [1, 0, 2, 3], [1, 0, 3, 2], [1, 2, 0, 3], [1, 2, 3, 0], [1, 3, 0, 2], [1, 3, 2, 0], [2, 0, 1, 3], [2, 0, 3, 1], [2, 1, 0, 3], [2, 1, 3, 0], [2, 3, 0, 1], [2, 3, 1, 0], [3, 0, 1, 2], [3, 0, 2, 1], [3, 1, 0, 2], [3, 1, 2, 0], [3, 2, 0, 1], [3, 2, 1, 0]];
    for (const pm of perms) {
      const pick = pm.map((ci, slot) => cand[ci].reduce((a, b) => (Math.abs(b - cur[slot]) < Math.abs(a - cur[slot]) ? b : a)));
      let cost = pick.reduce((a, m, slot) => a + Math.abs(m - cur[slot]), 0);
      // Two voices on one note, or a crunch of seconds, sound thin or muddy.
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
        const gap = Math.abs(pick[i] - pick[j]);
        if (gap === 0) cost += 12;
        else if (gap <= 2 && Math.min(pick[i], pick[j]) < lo + 7) cost += 4;
      }
      if (cost < bc) (bc = cost), (best = pick);
    }
    for (let k = 0; k < 4; k++) now[k] = best[k];
    const low = Math.min(...best.filter((_, slot) => classes.length > 0 && slot >= 0));
    let root = midi(r);
    while (root > low) root -= 12;
    return { notes: best, sub: root - 12 };
  }

  // Chorus: two slowly wobbling copies, a few milliseconds late, left and right.
  private ensureChorus() {
    if (this.chorusOut) return;
    const ctx = this.ctx;
    this.chorusOut = ctx.createGain();
    this.chorusOut.gain.value = 0;
    this.chorusOut.connect(this.comp);
    for (const side of [-1, 1]) {
      const d = ctx.createDelay(0.05);
      d.delayTime.value = side < 0 ? 0.017 : 0.023;
      const l = ctx.createOscillator();
      l.frequency.value = side < 0 ? 0.6 : 0.77;
      const lg = ctx.createGain();
      lg.gain.value = 0.0035;
      l.connect(lg).connect(d.delayTime);
      const pn = ctx.createStereoPanner();
      pn.pan.value = side * 0.85;
      this.tone.connect(d).connect(pn).connect(this.chorusOut);
      l.start();
    }
  }

  /** Fade out and stop using the CPU (Pause, a hidden tab, Sound off). */
  sleep() {
    this.dozing = true;
    this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    // Suspend once the fade is done (unless woken meanwhile). Not gated on the
    // gain's value: in a hidden tab that can lag, and the pad kept humming.
    window.setTimeout(() => {
      if (this.dozing) void this.ctx.suspend().catch(() => {});
    }, 300);
  }
  private dozing = false;

  // Leveller: a slow gain riding the whole mix, so a hot genre (an 808 under a
  // dense beat, square-wave leads) comes down to the others' loudness instead
  // of slamming the limiter and the speaker. It only ever turns down (at most
  // 8 dB), follows the Volume setting, and moves over seconds, not beats.
  private lev = 1;
  private levMs = 0;
  private levBuf: Float32Array<ArrayBuffer> | null = null;
  private levelTick(dt: number, t: number) {
    const a = this.ana;
    if (!a || this.dozing) return;
    const b = (this.levBuf ??= new Float32Array(a.fftSize));
    a.getFloatTimeDomainData(b);
    let ss = 0;
    for (let i = 0; i < b.length; i++) ss += b[i] * b[i];
    this.levMs += (ss / b.length - this.levMs) * Math.min(1, dt / 1.5);
    const r = Math.sqrt(this.levMs);
    const target = 0.1 * (Math.max(0.05, this.p.vol) / 0.7);
    const want = r > 1e-4 ? Math.max(0.4, Math.min(1, (this.lev * target) / r)) : 1;
    const before = this.lev;
    this.lev += (want - this.lev) * Math.min(1, dt / (want < this.lev ? 1.2 : 4));
    if (Math.abs(this.lev - before) > 0.002) this.master.gain.setTargetAtTime(this.p.vol * 0.9 * this.lev, t, 0.2);
  }

  wake() {
    this.dozing = false;
    this.resume();
    this.set(this.p);
  }

  // A held voice for one finger: two oscillators through a low-pass, with a
  // vibrato LFO on their pitch.
  private touchVoice(id: number): TouchVoice {
    const free = this.touchVoices.find((v) => !v.on && v.id === id) ?? this.touchVoices.find((v) => !v.on);
    if (free) return free;
    const ctx = this.ctx;
    const v: TouchVoice = {
      osc: ctx.createOscillator(), osc2: ctx.createOscillator(), mix: ctx.createGain(), filter: ctx.createBiquadFilter(),
      gain: ctx.createGain(), pan: ctx.createStereoPanner(), lfo: ctx.createOscillator(), vib: ctx.createGain(),
      sound: '', id, x: 0, y: 0, speed: 0, deg: -999, on: false,
    };
    v.filter.type = 'lowpass';
    v.gain.gain.value = 0;
    v.osc.connect(v.filter);
    v.osc2.connect(v.mix).connect(v.filter);
    v.filter.connect(v.gain).connect(v.pan);
    v.lfo.frequency.value = 5.5;
    v.vib.gain.value = 0;
    v.lfo.connect(v.vib);
    v.vib.connect(v.osc.detune);
    v.vib.connect(v.osc2.detune);
    this.send(v.pan, 0.5);
    v.osc.start();
    v.osc2.start();
    v.lfo.start();
    this.touchVoices.push(v);
    return v;
  }
  private touchRelease(v: TouchVoice, t: number) {
    if (!v.on) return;
    v.on = false;
    const H = HELD[v.sound];
    v.gain.gain.setTargetAtTime(0, t, H ? Math.max(0.08, H.attack) : 0.08);
    v.vib.gain.setTargetAtTime(0, t, 0.1);
  }
  // Fingers to voices. Up/down (or across) picks the scale note, the other
  // way is tone and stereo; moving faster plays louder; holding still lets a
  // vibrato bloom. Held sounds sing; struck ones play as you land and as
  // you cross into each new note (a strum).
  private touchFrame(F: SoundFrame, t: number, w: number, h: number) {
    const P = this.p;
    const fingers = F.fingers && F.fingers.length ? F.fingers.slice(0, 5) : F.touch.down ? [{ id: -1, x: F.touch.x, y: F.touch.y }] : [];
    const live = new Set(fingers.map((f) => f.id));
    for (const v of this.touchVoices) if (v.on && !live.has(v.id)) this.touchRelease(v, t);
    const held = HELD[P.touchSound];
    const across = P.touchAxis === 'across';
    const base = 48 + 12 * P.touchOctave;
    for (const f of fingers) {
      let v = this.touchVoices.find((x) => x.on && x.id === f.id);
      const fresh = !v;
      if (!v) {
        v = this.touchVoice(f.id);
        v.on = true;
        v.id = f.id;
        v.x = f.x;
        v.y = f.y;
        v.speed = 0;
        v.deg = -999;
      }
      const mv = Math.hypot(f.x - v.x, f.y - v.y) / Math.max(1e-3, F.dt);
      v.speed += (Math.min(1, mv / 900) - v.speed) * 0.15;
      v.x = f.x;
      v.y = f.y;
      const pos = across ? Math.min(1, Math.max(0, f.x / w)) : 1 - Math.min(1, Math.max(0, f.y / h));
      const tone = across ? 1 - Math.min(1, Math.max(0, f.y / h)) : Math.min(1, Math.max(0, f.x / w));
      let deg = Math.round(pos * (this.L * P.range - 1));
      if (P.touchMode === 'chord') deg = this.toChord(deg);
      const pan = tone * 1.2 - 0.6;
      const lvl = P.touch * (0.4 + v.speed * 0.6);
      this.levels[LI.touch] = Math.max(this.levels[LI.touch], lvl);
      if (held) {
        if (v.sound !== P.touchSound) {
          v.sound = P.touchSound;
          v.osc.type = held.a;
          v.osc2.type = held.b;
          v.mix.gain.value = held.mix;
          v.filter.Q.value = held.q;
        }
        const fr = this.freq(deg, base);
        // Glide: from a snap to a long slide; Notes steps cleanly.
        const tau = fresh ? 0.001 : P.touchMode === 'notes' ? 0.004 : 0.008 + P.touchGlide * 0.25;
        v.osc.frequency.setTargetAtTime(fr, t, tau);
        v.osc2.frequency.setTargetAtTime(fr * held.ratio, t, tau);
        // Chord: the second oscillator sings the chord tone above instead.
        if (P.touchMode === 'chord') v.osc2.frequency.setTargetAtTime(this.freq(this.toChord(deg + 2), base), t, tau);
        v.filter.frequency.setTargetAtTime(400 + tone * tone * 6000 + v.speed * 1500, t, 0.05);
        v.pan.pan.setTargetAtTime(pan, t, 0.05);
        v.vib.gain.setTargetAtTime(P.touchVib * 40 * (1 - v.speed) ** 2, t, 0.4);
        const audible = this.audible('touch');
        v.gain.gain.setTargetAtTime(audible ? lvl * 0.3 * held.gain : 0, t, fresh ? held.attack : 0.03);
        if (P.touchMode === 'notes' && v.deg !== deg && !fresh && audible) {
          // A small re-accent on each new note.
          v.gain.gain.setValueAtTime(lvl * 0.18 * held.gain, t);
          v.gain.gain.setTargetAtTime(lvl * 0.3 * held.gain, t + 0.01, 0.04);
        }
        v.deg = deg;
      } else {
        if (v.sound !== P.touchSound) v.sound = P.touchSound;
        v.gain.gain.setTargetAtTime(0, t, 0.05);
        if (v.deg === deg) continue;
        v.deg = deg;
        this.cur = 'touch';
        const vel = Math.min(1, P.touch * (fresh ? 0.75 : 0.45 + v.speed * 0.5));
        const voice = P.touchSound as Voice;
        const up = P.touchOctave * this.L;
        // Chord: landing strums the chord from the finger's note up.
        const wh = { x: f.x / w, y: f.y / h };
        if (P.touchMode === 'chord' && fresh) [0, 2, 4].forEach((k, i) => this.note(this.toChord(deg + k) + up, vel * (1 - i * 0.15), pan, voice, i * 0.03, wh));
        else this.note(deg + up, vel, pan, voice, 0, wh);
      }
    }
  }

  private recDest: MediaStreamAudioDestinationNode | null = null;
  private recMix: MediaStreamAudioSourceNode | null = null;
  /** A live track of what the particles play, with `mixIn` (the music source) mixed under it, for recording. */
  tap(mixIn: MediaStreamTrack | null): MediaStreamTrack | null {
    const ctx = this.ctx;
    if (!this.recDest) {
      this.recDest = ctx.createMediaStreamDestination();
      this.safeOut.connect(this.recDest);
    }
    this.recMix?.disconnect();
    this.recMix = null;
    if (mixIn) {
      this.recMix = ctx.createMediaStreamSource(new MediaStream([mixIn]));
      this.recMix.connect(this.recDest);
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    return this.recDest.stream.getAudioTracks()[0]?.clone() ?? null;
  }
  close() {
    void this.ctx.close().catch(() => {});
  }

  // --- Export: the mix recorded as it plays, sample for sample ---
  // A worklet copies the output; recording starts on the next bar line and
  // runs a set number of bars (an exact loop) or seconds.
  private safeIn!: AudioNode;
  private safeOut!: AudioNode;
  private glueLift = 0;
  private redSm = 0;
  private mkDb = -1;
  private capReady = false;
  private cap: {
    node: AudioWorkletNode; L: Float32Array[]; R: Float32Array[]; first: number; bars: number; secs: number;
    startT: number; endT: number; done: (r: { sr: number; L: Float32Array; R: Float32Array } | null) => void;
  } | null = null;
  private get outNode(): AudioNode {
    return this.safeOut;
  }
  /** Record the mix: `bars` bars from the next bar line, or `secs` seconds from now. Resolves with the samples (null if stopped early). */
  async capture(bars: number, secs: number): Promise<{ sr: number; L: Float32Array; R: Float32Array } | null> {
    const ctx = this.ctx;
    this.captureStop();
    if (!this.capReady) {
      const src = `registerProcessor('pf-capture', class extends AudioWorkletProcessor {
        constructor() { super(); this.L = new Float32Array(4096); this.R = new Float32Array(4096); this.n = 0; this.f = 0; }
        process(ins) {
          const c = ins[0];
          const a = c && c[0] ? c[0] : new Float32Array(128), b = c && c[1] ? c[1] : a;
          if (this.n === 0) this.f = currentFrame;
          this.L.set(a, this.n); this.R.set(b, this.n); this.n += a.length;
          if (this.n >= 4096) { this.port.postMessage({ f: this.f, L: this.L, R: this.R }, [this.L.buffer, this.R.buffer]); this.L = new Float32Array(4096); this.R = new Float32Array(4096); this.n = 0; }
          return true;
        }
      });`;
      const url = URL.createObjectURL(new Blob([src], { type: 'application/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      this.capReady = true;
    }
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    const node = new AudioWorkletNode(ctx, 'pf-capture', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 2, channelCountMode: 'explicit' });
    // Kept running by a silent path to the speakers.
    const mute = ctx.createGain();
    mute.gain.value = 0;
    node.connect(mute).connect(ctx.destination);
    this.outNode.connect(node);
    return new Promise((done) => {
      const c = (this.cap = { node, L: [] as Float32Array[], R: [] as Float32Array[], first: -1, bars, secs, startT: secs > 0 ? ctx.currentTime : -1, endT: secs > 0 ? ctx.currentTime + secs : -1, done });
      node.port.onmessage = (e: MessageEvent<{ f: number; L: Float32Array; R: Float32Array }>) => {
        if (c.first < 0) c.first = e.data.f;
        c.L.push(e.data.L);
        c.R.push(e.data.R);
      };
    });
  }
  /** How far the export is: 0..1, or -1 while it waits for the bar line (null: none). */
  captureProgress(): number | null {
    const c = this.cap;
    if (!c) return null;
    if (c.startT < 0) return -1;
    return Math.min(1, (this.ctx.currentTime - c.startT) / Math.max(0.01, c.endT - c.startT));
  }
  /** Stop an export early: nothing is saved. */
  captureStop() {
    const c = this.cap;
    if (!c) return;
    this.cap = null;
    try { this.outNode.disconnect(c.node); } catch {}
    c.node.disconnect();
    c.done(null);
  }
  private captureTick(before: number) {
    // Glue's make-up gives back what the compressor takes, never more than
    // its lift, so turning Glue up doesn't push a hot mix into the ceiling.
    this.redSm = this.redSm * 0.9 + Math.max(0, -this.comp.reduction) * 0.1;
    const mk = Math.min(this.glueLift, this.redSm * 0.8);
    if (Math.abs(mk - this.mkDb) > 0.05) {
      this.mkDb = mk;
      this.makeup.gain.setTargetAtTime(Math.pow(10, mk / 20), this.ctx.currentTime, 0.15);
    }
    const c = this.cap;
    if (!c) return;
    const t = this.ctx.currentTime;
    if (c.startT < 0) {
      // Bars: start on the next bar line, so the file loops cleanly.
      if (Math.floor(this.beat / 4) !== Math.floor(before / 4)) {
        c.startT = t;
        c.endT = t + (c.bars * 4 * 60) / Math.max(40, this.bpmNow);
      }
      return;
    }
    // Done once the worklet has handed over everything up to the end.
    const sr = this.ctx.sampleRate;
    const have = c.first < 0 ? 0 : c.first + c.L.length * 4096;
    if (t < c.endT || have < c.endT * sr) return;
    this.cap = null;
    try { this.outNode.disconnect(c.node); } catch {}
    c.node.disconnect();
    const a = Math.max(0, Math.round(c.startT * sr) - c.first);
    const n = Math.round((c.endT - c.startT) * sr);
    const L = new Float32Array(n), R = new Float32Array(n);
    for (let k = 0; k < c.L.length; k++) {
      const at = k * 4096 - a;
      const from = Math.max(0, -at), to = Math.min(4096, n - at);
      if (to <= from) continue;
      L.set(c.L[k].subarray(from, to), at + from);
      R.set(c.R[k].subarray(from, to), at + from);
    }
    c.done({ sr, L, R });
  }

  // --- Sound quality --------------------------------------------------------
  // Reverb type: a generated reverb (room, hall or plate) with pre-delay,
  // early reflections and damping, in place of the classic one.
  private verb2: { pre: DelayNode; verb: ConvolverNode; kind: string } | null = null;
  private setVerb(kind: string) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const cur = this.verb2?.kind ?? 'classic';
    if (kind === cur) return;
    this.stage(kind !== 'classic', t);
    if (!this.verb2) {
      const pre = ctx.createDelay(0.2);
      const verb = ctx.createConvolver();
      pre.connect(verb).connect(this.master);
      this.verb2 = { pre, verb, kind: 'classic' };
    }
    const V = this.verb2;
    if (cur === 'classic') this.wet.disconnect(this.verb);
    else this.wet.disconnect(V.pre);
    V.kind = kind;
    if (kind === 'classic') return void this.wet.connect(this.verb);
    V.verb.buffer = this.impulse2(kind);
    // The modelled spaces carry their own early reflections; the pre-delay is
    // the gap before them (a plate and a spring have none of their own).
    V.pre.delayTime.setTargetAtTime(kind === 'plate' ? 0.012 : kind === 'spring' ? 0.006 : 0.002, t, 0.05);
    this.wet.connect(V.pre);
  }
  // Mix polish: pad, bass and the leads duck under the kick; low cuts on the pad
  // and leads; a gentle dip in the harsh highs, tape warmth, a slow glue
  // compressor and a limiter at the end; the bass stays in the middle and the
  // pad and hats spread wider. Off: it's all wired out, exactly as before.
  private pol: {
    on: boolean; amt: number;
    padHp: BiquadFilterNode; lead: GainNode; leadHp: BiquadFilterNode; leadWet: GainNode;
    eq: BiquadFilterNode; satDry: GainNode; sat: WaveShaperNode; satWet: GainNode; glue: DynamicsCompressorNode; lift: GainNode; lim: DynamicsCompressorNode;
  } | null = null;
  private hatSide = 1;
  private get polAmt() {
    return this.pol?.on ? this.pol.amt : 0;
  }
  private setPolish(amt: number) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const on = amt > 0;
    if (!on && !this.pol?.on) return;
    if (!this.pol) {
      const padHp = ctx.createBiquadFilter();
      padHp.type = 'highpass';
      padHp.frequency.value = 170;
      padHp.Q.value = 0.6;
      padHp.connect(this.scPad);
      // The leads (Steps, Strings): a low cut, and their own duck.
      const lead = ctx.createGain();
      const leadHp = ctx.createBiquadFilter();
      leadHp.type = 'highpass';
      leadHp.frequency.value = 140;
      leadHp.Q.value = 0.6;
      const leadWet = ctx.createGain();
      lead.connect(leadHp).connect(this.dry);
      leadHp.connect(leadWet).connect(this.zones.mid.in);
      const eq = ctx.createBiquadFilter();
      eq.type = 'peaking';
      eq.frequency.value = 3400;
      eq.Q.value = 0.9;
      const satDry = ctx.createGain();
      const sat = ctx.createWaveShaper();
      sat.oversample = '2x';
      const satWet = ctx.createGain();
      const glue = ctx.createDynamicsCompressor();
      glue.knee.value = 10;
      glue.attack.value = 0.02;
      glue.release.value = 0.25;
      const lift = ctx.createGain();
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -2;
      lim.knee.value = 0;
      lim.ratio.value = 20;
      lim.attack.value = 0.001;
      lim.release.value = 0.08;
      eq.connect(satDry).connect(glue);
      eq.connect(sat).connect(satWet).connect(glue);
      glue.connect(lift).connect(lim);
      this.pol = { on: false, amt: 0, padHp, lead, leadHp, leadWet, eq, satDry, sat, satWet, glue, lift, lim };
    }
    const P = this.pol;
    if (on !== P.on) {
      P.on = on;
      // Into the safety limiter; the taps (meter, recording, export) hang after it.
      const out = this.safeIn;
      const taps: AudioNode[] = [];
      if (on) {
        this.padDuck.disconnect(this.scPad);
        this.padDuck.connect(P.padHp);
        this.makeup.disconnect(out);
        for (const n of taps) this.makeup.disconnect(n);
        this.makeup.connect(P.eq);
        P.lim.connect(out);
        for (const n of taps) P.lim.connect(n);
      } else {
        this.padDuck.disconnect(P.padHp);
        this.padDuck.connect(this.scPad);
        this.makeup.disconnect(P.eq);
        P.lim.disconnect();
        this.makeup.connect(out);
        for (const n of taps) this.makeup.connect(n);
        for (const g of [this.scPad, this.scBass, P.lead]) g.gain.cancelScheduledValues(t), g.gain.setValueAtTime(1, t);
      }
    }
    if (!on) return;
    if (Math.abs(amt - P.amt) > 0.001) {
      P.amt = amt;
      P.eq.gain.setTargetAtTime(-3.5 * amt, t, 0.1);
      P.sat.curve = satCurve(1 + amt * 2);
      P.satWet.gain.setTargetAtTime(amt * 0.45, t, 0.1);
      P.satDry.gain.setTargetAtTime(1 - amt * 0.45, t, 0.1);
      P.glue.threshold.setTargetAtTime(-16 - amt * 6, t, 0.1);
      P.glue.ratio.setTargetAtTime(1.5 + amt * 1.5, t, 0.1);
      P.lift.gain.setTargetAtTime(1 + amt * 0.35, t, 0.1);
    }
  }
  /** Mix polish: the pad, bass and leads dip under each kick. */
  private sidechain(when: number, k: number) {
    const a = this.polAmt;
    if (!a || !this.pol) return;
    const t = this.ctx.currentTime + when;
    const beat = 60 / Math.max(40, this.bpmNow);
    const duck = (g: GainNode, by: number) => {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(1 - by * Math.min(1, k), t, 0.004);
      g.gain.setTargetAtTime(1, t + 0.03, beat * 0.16);
    };
    duck(this.scPad, 0.4 * a);
    duck(this.scBass, 0.55 * a);
    duck(this.pol.lead, 0.3 * a);
  }
  /** Staging on or off: each zone's gap before the reflections, its share and its dullness. */
  private stage(on: boolean, t: number) {
    const S: Record<Zone, [number, number, number]> = on
      ? { near: [0.024, 0.6, 9000], mid: [0.012, 1, 7000], far: [0.002, 1.45, 4200] }
      : { near: [0, 1, this.ctx.sampleRate / 2], mid: [0, 1, this.ctx.sampleRate / 2], far: [0, 1, this.ctx.sampleRate / 2] };
    for (const k of ['near', 'mid', 'far'] as Zone[]) {
      const z = this.zones[k], [pre, g, lp] = S[k];
      z.pre.delayTime.setTargetAtTime(pre, t, 0.03);
      z.out.gain.setTargetAtTime(g, t, 0.05);
      z.lp.frequency.setTargetAtTime(lp, t, 0.05);
    }
  }
  /**
   * A modelled space. Room and hall: a shoebox's early reflections (image
   * sources, both ears), then a tail whose lows, mids and highs die away at
   * their own rates. Plate: no walls, dense and bright from the start. Spring:
   * a click sent round a dispersive loop, so each echo comes back as a chirp.
   */
  private impulse2(kind: string) {
    const sr = this.ctx.sampleRate;
    const K = SPACES[kind] ?? SPACES.hall;
    const len = Math.floor(sr * K.sec);
    const b = this.ctx.createBuffer(2, len, sr);
    // Match the loudness of the plain reverb, so the Reverb amount means the same.
    const ref = this.verb.buffer?.getChannelData(0);
    let refE = 0;
    if (ref) for (let i = 0; i < ref.length; i++) refE += ref[i] * ref[i];
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      if (kind === 'spring') springIr(d, sr, c);
      else {
        // The tail: three bands of noise (split steeply), each dying at its own rate.
        const n = new Float32Array(len);
        for (let i = 0; i < len; i++) n[i] = Math.random() * 2 - 1;
        const lo = biquad(biquad(n, 'lp', 450, sr), 'lp', 450, sr);
        const hi = biquad(biquad(n, 'hp', 4000, sr), 'hp', 4000, sr);
        const mid = biquad(biquad(biquad(biquad(n, 'hp', 450, sr), 'hp', 450, sr), 'lp', 4000, sr), 'lp', 4000, sr);
        const start = K.dims ? (0.6 * Math.cbrt(K.dims[0] * K.dims[1] * K.dims[2])) / 343 : 0;
        const kL = -6.9 / (K.rt * K.bands[0]), kM = -6.9 / (K.rt * K.bands[1]), kH = -6.9 / (K.rt * K.bands[2]);
        for (let i = 0; i < len; i++) {
          const x = i / sr;
          const v = lo[i] * Math.exp(kL * x) + mid[i] * Math.exp(kM * x) + hi[i] * K.air * Math.exp(kH * x);
          // It swells in as the reflections thicken.
          d[i] = v * Math.min(1, Math.max(0, (x - start * 0.5) / (start * 0.5 + K.build)));
        }
        if (K.dims) {
          // Early reflections: the walls, floor and ceiling (and their second
          // bounces), each ear hearing them at its own time.
          const [X, Y, Z] = K.dims;
          const src = [X * 0.5, Y * 0.35, 1.5], ear = [X * 0.5 + (c ? 0.09 : -0.09), Y * 0.7, 1.4];
          const direct = Math.hypot(src[0] - ear[0], src[1] - ear[1], src[2] - ear[2]);
          for (let nx = -2; nx <= 2; nx++) for (let ny = -2; ny <= 2; ny++) for (let nz = -1; nz <= 1; nz++) {
            const ord = Math.abs(nx) + Math.abs(ny) + Math.abs(nz);
            if (ord === 0 || ord > 3) continue;
            const ix = nx % 2 ? (nx + 1) * X - src[0] : nx * X + src[0];
            const iy = ny % 2 ? (ny + 1) * Y - src[1] : ny * Y + src[1];
            const iz = nz % 2 ? (nz + 1) * Z - src[2] : nz * Z + src[2];
            const dist = Math.hypot(ix - ear[0], iy - ear[1], iz - ear[2]);
            const at = Math.floor(((dist - direct) / 343) * sr);
            if (at <= 0 || at + 8 >= len) continue;
            const g = (Math.pow(K.wall, ord) * direct) / dist * (Math.random() < 0.5 ? -1 : 1);
            // Each bounce a little duller: a short smear, wider for later ones.
            const w = 1 + ord * 2;
            for (let k = 0; k < w; k++) d[at + k] += (g * K.er) / w;
          }
        }
      }
      let e = 0;
      for (let i = 0; i < len; i++) e += d[i] * d[i];
      const k = refE > 0 && e > 0 ? Math.sqrt(refE / e) : 1;
      for (let i = 0; i < len; i++) d[i] *= k;
    }
    return b;
  }
  // Single-cycle waves made in code, for Unison and Wavetable motion.
  private tbl: Record<'saw' | 'bright' | 'warm' | 'vocal' | AnalogWave, PeriodicWave> | null = null;
  private get tables() {
    if (this.tbl) return this.tbl;
    const make = (n: number, amp: (h: number) => number) => {
      const re = new Float32Array(n + 1), im = new Float32Array(n + 1);
      for (let h = 1; h <= n; h++) im[h] = amp(h);
      return this.ctx.createPeriodicWave(re, im);
    };
    const bump = (h: number, at: number, w: number) => Math.exp(-((h - at) ** 2) / w);
    this.tbl = {
      saw: make(24, (h) => 1 / h),
      bright: make(32, (h) => (h % 2 ? 1 : 0.6) / Math.pow(h, 0.65)),
      warm: make(10, (h) => 1 / (h * h)),
      vocal: make(24, (h) => 0.35 / h + bump(h, 4, 2.5) + 0.6 * bump(h, 11, 6)),
      // Analog-style bass waves (Wavetable motion): the top softly rolled off
      // and each overtone a little out of line, as a real oscillator's are; a
      // bright and a warm one for each, crossfaded through the note.
      ...analogWaves(this.ctx),
    };
    return this.tbl;
  }
  // Pad extras: a stack of detuned saws (Unison) and a pair of waves that
  // crossfade with the breath and the field (Wavetable motion). Made when
  // first needed and dropped again when both are off.
  private padX: { uni: OscillatorNode[]; uniG: GainNode; wA: OscillatorNode[]; wB: OscillatorNode[]; aG: GainNode; bG: GainNode; uniAmt: number } | null = null;
  private padXSet(uni: number, wave: number, t: number) {
    const ctx = this.ctx;
    if (!(uni > 0 || wave > 0) || this.p.pad <= 0) {
      if (this.padX) {
        const X = this.padX;
        this.padX = null;
        for (const o of [...X.uni, ...X.wA, ...X.wB]) o.stop();
        X.uniG.disconnect();
        X.aG.disconnect();
        X.bG.disconnect();
      }
      return;
    }
    if (!this.padX) {
      const T = this.tables;
      const uniG = ctx.createGain(), aG = ctx.createGain(), bG = ctx.createGain();
      for (const g of [uniG, aG, bG]) (g.gain.value = 0), g.connect(this.pad0.filter);
      const uni: OscillatorNode[] = [], wA: OscillatorNode[] = [], wB: OscillatorNode[] = [];
      for (let slot = 0; slot < 4; slot++) {
        for (let j = 0; j < 4; j++) {
          const o = ctx.createOscillator();
          o.setPeriodicWave(T.saw);
          o.frequency.value = this.pad0.hz[slot];
          const pn = ctx.createStereoPanner();
          pn.pan.value = (j % 2 ? 1 : -1) * (j < 2 ? 0.45 : 0.9);
          o.connect(pn).connect(uniG);
          o.start();
          uni.push(o);
        }
        for (const [list, w, g] of [[wA, T.vocal, aG], [wB, T.warm, bG]] as const) {
          const o = ctx.createOscillator();
          o.setPeriodicWave(w);
          o.frequency.value = this.pad0.hz[slot];
          o.connect(g);
          o.start();
          list.push(o);
        }
      }
      this.padX = { uni, uniG, wA, wB, aG, bG, uniAmt: -1 };
    }
    const X = this.padX;
    if (Math.abs(uni - X.uniAmt) > 0.02) {
      X.uniAmt = uni;
      X.uni.forEach((o, k) => {
        const j = k % 4;
        o.detune.setTargetAtTime((j % 2 ? 1 : -1) * (j < 2 ? 0.5 : 1) * (6 + uni * 22), t, 0.2);
      });
    }
    X.uniG.gain.setTargetAtTime(uni * 0.05, t, 0.4);
    // The morph: the breath sways it, a lively field leans to the brighter wave.
    const x = Math.max(0, Math.min(1, 0.5 + 0.3 * Math.sin(this.padLfo * 0.3) + (this.energy - 0.25) * 1.2));
    X.aG.gain.setTargetAtTime(wave * 0.09 * x, t, 0.5);
    X.bG.gain.setTargetAtTime(wave * 0.09 * (1 - x), t, 0.5);
  }

  private impulse(sec: number) {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * sec);
    const b = this.ctx.createBuffer(2, len, sr);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }
    return b;
  }

  // Crunch: the drums together through a fast compressor and saturation, the
  // way a sampler or a hot drum bus squashes them. Rebuilt when it changes.
  private crunchSet(c: number, e: Engine = 'classic') {
    c = Math.round(c * 20) / 20;
    // The Chip engine crushes the drums too: a console's few bits, and some
    // crunch. The Sampler squashes them a little, as a sampler's bus does.
    const chip = e === 'chip';
    if (chip) c = Math.max(c, 0.4);
    // (Trimmed back down: the squash alone makes them louder.)
    const smp = e === 'sampler' && c < 0.15;
    if (smp) c = 0.15;
    const at = c + (chip ? 10 : 0) + (smp ? 20 : 0);
    if (at === this.crunchAt) return;
    this.crunchAt = at;
    const ctx = this.ctx;
    this.drumBus.disconnect();
    for (const n of this.crunchNodes) n.disconnect();
    this.crunchNodes = [];
    if (c <= 0) {
      this.drumBus.connect(this.dry);
      return;
    }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10 - c * 22;
    comp.ratio.value = 3 + c * 9;
    comp.attack.value = 0.003 + (1 - c) * 0.01;
    comp.release.value = 0.08;
    comp.knee.value = 6;
    const ws = ctx.createWaveShaper();
    ws.curve = satCurve(1 + Math.round(c * 30) / 10);
    ws.oversample = '2x';
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 16000 - c * 7000;
    const mk = ctx.createGain();
    mk.gain.value = smp ? 0.55 : 1 + c * 0.35;
    let into: AudioNode = this.drumBus.connect(comp).connect(ws);
    this.crunchNodes = [comp, ws, lp, mk];
    if (chip) {
      const steps = 24;
      const bits = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) bits[i] = Math.round(((i / 512 - 1) * steps) / 2) / (steps / 2);
      const cr = ctx.createWaveShaper();
      cr.curve = bits;
      into = into.connect(cr);
      this.crunchNodes.push(cr);
    }
    into.connect(lp).connect(mk).connect(this.dry);
  }

  private send(node: AudioNode, wet = 1, echo = true, zone?: Zone) {
    node.connect(this.hitRow ? this.drumBus : this.dry);
    if (echo && this.echoIn && this.p.echo > 0) node.connect(this.echoIn);
    const into = this.zones[zone ?? (this.hitRow ? 'near' : ZONE_OF[this.cur] ?? 'mid')].in;
    if (wet === 1) node.connect(into);
    else {
      const g = this.ctx.createGain();
      g.gain.value = wet;
      node.connect(g).connect(into);
    }
  }

  /** The key: the setting's root, moved by the scene's colour (Field drive). */
  private get root() {
    return this.p.root + this.keyShift;
  }

  private get L() {
    return SCALES[this.p.scale].length;
  }

  // Scale degree (any integer) to frequency, from C3 + root.
  private freq(deg: number, base = 48) {
    const sc = SCALES[this.p.scale];
    const L = sc.length;
    const oct = Math.floor(deg / L);
    const semi = sc[((deg % L) + L) % L] + 12 * oct;
    return Math.min(20000, 440 * Math.pow(2, (base + 12 * this.p.octave + this.root + semi - 69) / 12));
  }

  // The current chord's root as a scale degree.
  private chordRoot() {
    if (this.p.chordMove === 'song' && this.songLive && this.songRoot >= 0) return this.songRoot;
    const prog = this.p.prog === 'custom' ? (this.p.progList.length ? this.p.progList : [0]) : PROGS[this.p.prog];
    return prog[this.chord % prog.length];
  }

  // The k-th chord tone, counting up across octaves (0 = root, 1 = third, 2 = fifth, 3 = root an octave up…).
  private chordTone(k: number) {
    // Stack every other step of the scale on the root: root, third, fifth.
    const oct = Math.floor(k / 3);
    const r = k - oct * 3;
    // Field drive voicings: a tight crowd swaps the octave root for the
    // seventh (tense); a spread-out field lifts the third an octave (open).
    if (this.voicing > 0 && r === 0 && oct > 0) return this.chordRoot() + 6 + (oct - 1) * this.L;
    if (this.voicing < 0 && r === 1) return this.chordRoot() + 2 + (oct + 1) * this.L;
    return this.chordRoot() + r * 2 + oct * this.L;
  }

  // Snap a degree to the nearest chord tone.
  private toChord(deg: number) {
    let best = deg, bd = 99;
    for (let k = -3; k < 12; k++) {
      const c = this.chordTone(k);
      const d = Math.abs(c - deg);
      if (d < bd) (bd = d), (best = c);
    }
    return best;
  }

  // Height on screen to a degree across three octaves (top = high).
  private degAt(y: number, h: number) {
    return Math.round((1 - Math.min(1, Math.max(0, y / h))) * (this.L * this.p.range - 1));
  }

  private voiceFor(tone: number): Voice {
    const tb = this.p.timbre;
    if (tb in BANDS) return BANDS[tb as Band][Math.min(3, Math.floor(tone * 4))];
    return tb as Voice;
  }

  private note(deg: number, vel: number, pan: number, voice: Voice, when = 0, o?: NoteOpts) {
    const P = this.p;
    // Depth: near particles louder and wider, far ones quieter and further into the room.
    let wetMore = 0;
    if (o?.z !== undefined && this.depthOn && P.depth > 0) {
      const z = o.z;
      vel *= 1 + P.depth * (0.4 + 0.8 * z - 1);
      pan *= 1 + P.depth * (0.35 + 0.9 * z - 1);
      wetMore = P.depth * (1 - z) * 0.9;
    }
    if (this.voices >= MAX_VOICES || this.tokens < 1 || vel < 0.02) return;
    this.tokens--;
    const Vd = VOICES[voice];
    const so = this.cur === 'strings' ? (P.stringOct ?? 0) : this.cur === 'steps' ? (P.seqOct ?? 0) : 0;
    const fl = this.freq(deg) * 2 ** ((Vd.octave ?? 0) + so);
    this.log(this.cur, vel, Math.log2(fl / 55) / 6, Vd.decay * P.length * this.lenK * (this.bpmNow / 60), when);
    if (!this.audible(this.cur)) return;
    if (this.drumQ.length <= 128) this.drumQ.push({ kind: 'note', k: vel, at: this.ctx.currentTime + when, col: this.stepNow, len: Vd.decay * P.length * this.lenK, pc: ((Math.round(69 + 12 * Math.log2(fl / 440)) % 12) + 12) % 12, p: Math.min(1, Math.max(0, Math.log2(fl / 110) / 4)), x: o?.x, y: o?.y, layer: this.cur });
    const V = VOICES[voice];
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    // Humanise: each note a little different, as a player's are: a touch
    // louder or softer, a few cents off, brighter when played harder.
    const hum = P.human ?? 0;
    if (hum > 0) vel *= 1 + (Math.random() - 0.5) * 0.2 * hum;
    const f = this.freq(deg) * 2 ** ((V.octave ?? 0) + so + ((1.5 + hum * 5) * (Math.random() * 2 - 1)) / 1200);
    // Low notes ring longer, like real bars and strings.
    const decay = V.decay * (1.3 - Math.min(1, f / 1600) * 0.6) * P.length * this.lenK;
    const end = t + decay + 0.05;
    this.addVoice(end);
    // The engine's own sources (engines.ts) for the body and its overtone; a
    // modelled string keeps its silent pair. The heavier engines (a modelled
    // instrument, a grain cloud, a singing voice) make only the body: the
    // overtone stays plain.
    const t2: OscillatorType = V.type === 'sawtooth' ? 'square' : 'sine';
    const hint: VoiceHint = { role: 'lead', t, dur: decay, vel, sustained: (V.attack ?? 0) >= 0.02 || (V.fade >= 1 && V.decay >= 0.9) };
    const own = !V.ks;
    const light = this.engine !== 'acoustic' && this.engine !== 'granular' && this.engine !== 'vocal';
    const o1 = (own ? this.osc(V.type, hint) : ctx.createOscillator()) as OscillatorNode;
    const o2 = (own && light ? this.osc(t2, hint) : ctx.createOscillator()) as OscillatorNode;
    if (!own) o1.type = V.type;
    if (!(own && light)) o2.type = t2;
    const an = own && this.analog && !(o1 instanceof OscillatorNode);
    o1.frequency.value = f;
    o2.frequency.value = f * V.ratio;
    const bend = (V.bend ?? 0) + (o?.bend ?? 0);
    if (bend) {
      // Slide into the note: a koto's pluck, or the particle's motion.
      const glide = V.glide ?? (o?.bend ? 0.16 : 0.08);
      for (const os of [o1, o2]) {
        os.detune.setValueAtTime(bend, t);
        os.detune.linearRampToValueAtTime(0, t + glide);
      }
    }
    const g = ctx.createGain();
    g.gain.value = 0;
    const g2 = ctx.createGain();
    const peak = vel * 0.22 * (V.gain ?? 1);
    // Attack: from struck to bowed, notes swelling in.
    const atk = Math.max(V.attack ?? 0.004, P.attack * Math.min(0.35, decay * 0.4));
    if (V.rev) {
      // Backwards: a slow swell that stops dead.
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + decay * 0.96);
      g.gain.linearRampToValueAtTime(0, t + decay);
    } else {
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + atk);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    }
    // The overtone dies first, so the strike is bright and the tail pure.
    // Played harder, the overtone rings out more (always; Humanise exaggerates it).
    const lv = V.level * Math.max(0.3, 1 + (0.5 + 0.5 * hum) * (vel - 0.6));
    g2.gain.setValueAtTime(lv, t);
    if (lv > 0.001) g2.gain.exponentialRampToValueAtTime(0.001, t + Math.max(0.02, decay * V.fade));
    const nodes: AudioScheduledSourceNode[] = [o1, o2];
    let fmDepth: GainNode | null = null;
    let ksSrc: [AudioBuffer, number] | null = null;
    if (V.fm) {
      // FM: a modulator bends the body's pitch; its depth falls fast, so the
      // strike is metallic and the tail clean (electric piano, kalimba, steel).
      const m = ctx.createOscillator();
      m.frequency.value = f * V.fm[0];
      const mg = ctx.createGain();
      // Struck harder, the metal in the strike bites more (an e-piano's bark).
      const ix = V.fm[1] * (0.4 + 0.6 * Math.min(1.3, vel));
      mg.gain.setValueAtTime(f * ix, t);
      mg.gain.exponentialRampToValueAtTime(f * ix * 0.05 + 0.01, t + decay * 0.35);
      m.connect(mg).connect(o1.frequency);
      fmDepth = mg;
      nodes.push(m);
    }
    if (V.vibrato) {
      const l = ctx.createOscillator();
      l.frequency.value = 5;
      const lg = ctx.createGain();
      lg.gain.value = V.vibrato;
      l.connect(lg).connect(o1.detune);
      nodes.push(l);
    }
    let out: AudioNode = g;
    if (V.thick && !V.ks) {
      // Supersaw: two more saws, either side.
      for (const c of [-V.thick, V.thick]) {
        const ox = ctx.createOscillator();
        ox.type = 'sawtooth';
        ox.frequency.value = f;
        ox.detune.setValueAtTime(c + bend, t);
        if (bend) ox.detune.linearRampToValueAtTime(c, t + 0.08);
        const gx = ctx.createGain();
        gx.gain.value = 0.7;
        ox.connect(gx).connect(g);
        nodes.push(ox);
      }
    }
    if (V.noise) {
      // Breath: noise around the note, riding the same envelope.
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(9000, f * 3);
      bp.Q.value = 1.2;
      const ng = ctx.createGain();
      ng.gain.value = V.noise * 0.6;
      src.connect(bp).connect(ng).connect(g);
      src.start(t, Math.random() * 0.8);
      src.stop(end);
    }
    if (V.drive) {
      const ws = ctx.createWaveShaper();
      ws.curve = satCurve(V.drive);
      ws.oversample = '2x';
      out = out.connect(ws);
    }
    if (V.sweep) {
      const ld = an ? new Ladder(ctx, 2, 1, 0.75) : null;
      const lp = ld ?? ctx.createBiquadFilter();
      if (!ld) (lp as BiquadFilterNode).type = 'lowpass';
      lp.Q.value = 1.2;
      lp.frequency.setValueAtTime(V.sweep[0], t);
      lp.frequency.exponentialRampToValueAtTime(V.sweep[1], t + decay * 0.6);
      ld?.stop(end + 0.1);
      const node = ld ? ld.node : (lp as BiquadFilterNode);
      out.connect(node);
      out = node;
    }
    if (V.formant) {
      // A body: some of the sound through a resonant band (a vowel, a horn).
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = V.formant[0];
      bp.Q.value = V.formant[1];
      const wet = ctx.createGain();
      wet.gain.value = 0.6 + V.formant[1] * 0.4;
      const dry = ctx.createGain();
      dry.gain.value = 0.35;
      const sum = ctx.createGain();
      out.connect(bp).connect(wet).connect(sum);
      out.connect(dry).connect(sum);
      out = sum;
    }
    if (V.wobble) {
      const tr = ctx.createGain();
      tr.gain.value = 1 - V.wobble[1];
      const l = ctx.createOscillator();
      l.frequency.value = V.wobble[0];
      const lg = ctx.createGain();
      lg.gain.value = V.wobble[1];
      l.connect(lg).connect(tr.gain);
      out.connect(tr);
      out = tr;
      nodes.push(l);
    }
    const pn = ctx.createStereoPanner();
    pn.pan.value = Math.max(-1, Math.min(1, pan));
    if (V.ks) {
      // A modelled string instead of the two oscillators (they run silent, for the voice count).
      const ks = ctx.createBufferSource();
      const [buf, rate] = this.ksBuf(f, V.ks, decay);
      ksSrc = [buf, rate];
      ks.buffer = buf;
      ks.playbackRate.value = rate;
      if (bend) {
        ks.detune.setValueAtTime(bend, t);
        ks.detune.linearRampToValueAtTime(0, t + (o?.bend ? 0.16 : 0.08));
      }
      ks.connect(g);
      nodes.push(ks);
    } else if (V.tone === undefined) {
      o1.connect(g);
      o2.connect(g2).connect(g);
    } else if (V.tone > 0) {
      const tg = ctx.createGain();
      tg.gain.value = V.tone;
      o1.connect(tg).connect(g);
      o2.connect(g2).connect(tg);
    }
    // The leads: Steps and Strings get Mix polish's low cut and duck, and Unison and Wavetable motion.
    const lead = this.cur === 'steps' || this.cur === 'strings';
    // Wavetable motion: the instrument's own tone moves, bright at the strike
    // and melting warm (a resonant filter closing), and in a lively field
    // through a vowel. A busy field holds the brightness longer.
    const wv = lead ? P.wave ?? 0 : 0;
    const hold = decay * (0.2 + 0.5 * Math.min(1, this.energy * 1.5)) + 0.01;
    const vocal = this.energy > 0.45;
    const motion = (src: AudioNode): AudioNode => {
      if (wv <= 0) return src;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 1 + wv * 7;
      lp.frequency.setValueAtTime(Math.min(16000, f * (10 + wv * 14)), t);
      lp.frequency.exponentialRampToValueAtTime(Math.max(120, f * (1.6 + (1 - wv) * 3)), t + hold);
      src.connect(lp);
      if (!vocal) return lp;
      const pk = ctx.createBiquadFilter();
      pk.type = 'peaking';
      pk.Q.value = 4;
      pk.gain.value = 4 + wv * 8;
      pk.frequency.setValueAtTime(650, t);
      pk.frequency.exponentialRampToValueAtTime(1900, t + hold);
      lp.connect(pk);
      return pk;
    };
    if (vel < 0.8 && !V.rev) {
      // A soft note is darker as well as quieter, as on any real instrument.
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = 0.5;
      lp.frequency.value = Math.min(18000, f * (1.5 + 30 * vel * vel));
      out = out.connect(lp);
    }
    motion(out).connect(pn);
    const pol = lead && this.pol?.on && !wetMore ? this.pol : null;
    const route = (nd: AudioNode) => {
      if (!pol) return this.send(nd, 1 + wetMore);
      nd.connect(pol.lead);
      if (this.echoIn && P.echo > 0) nd.connect(this.echoIn);
    };
    route(pn);
    const extra: AudioNode[] = [];
    const uni = lead ? P.unison ?? 0 : 0;
    if (uni > 0) {
      // Unison: more copies of the note, detuned and spread across the stereo field.
      const n = this.voices > 18 ? 2 : this.voices > 10 ? 4 : 6;
      const gu = ctx.createGain();
      gu.gain.value = 0;
      gu.gain.setValueAtTime(0, t);
      gu.gain.linearRampToValueAtTime((peak * uni * 1.1) / Math.sqrt(n), t + atk);
      gu.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      // The copies are the instrument itself: a modelled string plucks more
      // strings, an FM voice shares its strike, and a filter sweep closes on
      // them too, so a guitar stays a guitar, only wider.
      let into: AudioNode = gu;
      if (V.sweep) {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = 1.2;
        lp.frequency.setValueAtTime(V.sweep[0], t);
        lp.frequency.exponentialRampToValueAtTime(V.sweep[1], t + decay * 0.6);
        lp.connect(gu);
        into = lp;
      }
      if (wv > 0) {
        const mh = ctx.createGain();
        motion(mh).connect(into);
        into = mh;
      }
      for (let j = 0; j < n; j++) {
        const side = j % 2 ? 1 : -1;
        const pos = ((j >> 1) + 1) / Math.ceil(n / 2);
        const cents = side * pos * (6 + uni * 22);
        const up = ctx.createStereoPanner();
        up.pan.value = Math.max(-1, Math.min(1, pan + side * pos * 0.85 * uni));
        up.connect(into);
        if (ksSrc) {
          const b = ctx.createBufferSource();
          b.buffer = ksSrc[0];
          b.playbackRate.value = ksSrc[1] * 2 ** (cents / 1200);
          b.connect(up);
          nodes.push(b);
          continue;
        }
        const uo = ctx.createOscillator();
        uo.type = V.type;
        uo.frequency.value = f;
        uo.detune.value = cents;
        if (bend) {
          uo.detune.setValueAtTime(cents + bend, t);
          uo.detune.linearRampToValueAtTime(cents, t + (o?.bend ? 0.16 : 0.08));
        }
        fmDepth?.connect(uo.frequency);
        uo.connect(up);
        nodes.push(uo);
      }
      route(gu);
      extra.push(gu);
    }
    for (const nd of nodes) {
      // Oscillators start somewhere in their cycle, not always at zero.
      nd.start(nd instanceof OscillatorNode ? t - Math.random() / f : t);
      nd.stop(end);
    }
    o1.onended = () => {
      pn.disconnect();
      for (const x of extra) x.disconnect();
    };
  }

  // A plucked string, Karplus-Strong: a burst of noise (brighter for a pick,
  // softer for a thumb) in a loop one period long, smoothed a little each
  // pass. Kept per pitch; played back at the exact rate for the note.
  private ksCache = new Map<string, AudioBuffer>();
  private ksBuf(f: number, ks: { bright: number; keep: number; pos?: number; damp?: number }, dur: number, take = 0): [AudioBuffer, number] {
    const sr = this.ctx.sampleRate;
    // Averaging with the next sample shortens the loop by half a sample. Damp:
    // a low-pass in the loop too, so the highs die fast even on a low string
    // (it passes the loop only ~50 times a second); its delay at the note is
    // taken off the loop so it stays in tune.
    const c = 1 - (ks.damp ?? 0) * 0.97;
    const w = (2 * Math.PI * f) / sr;
    const D = 0.5 + (c < 1 ? Math.atan2((1 - c) * Math.sin(w), 1 - (1 - c) * Math.cos(w)) / w : 0);
    const N = Math.max(2, Math.round(sr / f + D));
    const rate = (f * (N - D)) / sr;
    const secs = Math.min(4, Math.max(0.3, Math.ceil(dur * 2) / 2));
    const key = `${ks.bright}|${ks.keep}|${ks.pos ?? 0}|${ks.damp ?? 0}|${N}|${secs}|${take}`;
    let b = this.ksCache.get(key);
    if (!b) {
      if (this.ksCache.size > 160) this.ksCache.clear();
      const len = Math.ceil(sr * secs);
      b = this.ctx.createBuffer(1, len, sr);
      const out = b.getChannelData(0);
      const line = new Float32Array(N);
      const a = 0.12 + 0.88 * ks.bright;
      let lp = 0, mean = 0;
      for (let i = 0; i < N; i++) {
        lp += (Math.random() * 2 - 1 - lp) * a;
        line[i] = lp;
        mean += lp;
      }
      if (ks.pos) {
        // Where it's plucked: the string can't move at that point's mirror, so
        // those overtones drop out (near the bridge thin and bright, further in round).
        const d = Math.max(1, Math.round(N * ks.pos));
        const src = line.slice();
        for (let i = 0; i < N; i++) line[i] = src[i] - src[(i + N - d) % N];
        mean = 0;
        for (let i = 0; i < N; i++) mean += line[i];
      }
      mean /= N;
      // Higher notes pass the loop more often, so they keep a little more each pass.
      const keep = 1 - (1 - ks.keep) * Math.min(1, 220 / f);
      let peak = 0;
      let st = mean;
      for (let i = 0, j = 0; i < len; i++) {
        const v = line[j] - mean;
        out[i] = v;
        if (Math.abs(v) > peak) peak = Math.abs(v);
        const n = j + 1 === N ? 0 : j + 1;
        let a = 0.5 * (line[j] + line[n]);
        if (c < 1) a = st += (a - st) * c;
        line[j] = keep * a + (1 - keep) * mean;
        j = n;
      }
      const k = peak > 0 ? 0.9 / peak : 1;
      for (let i = 0; i < len; i++) out[i] *= k;
      this.ksCache.set(key, b);
    }
    return [b, rate];
  }

  private grain(x: number, y: number, w: number, h: number, amt: number, speed: number, len = 0.006 + (1 - speed) * 0.03, wet = 0.4) {
    const ctx = this.ctx;
    const t = this.grainT >= 0 ? this.grainT : ctx.currentTime + Math.random() * 0.016;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 250 + Math.pow(1 - y / h, 2) * 6000;
    bp.Q.value = 3 + speed * 6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(amt * (0.25 + Math.random() * 0.5), t + len * 0.3);
    g.gain.linearRampToValueAtTime(0, t + len);
    const pn = ctx.createStereoPanner();
    pn.pan.value = (x / w) * 1.6 - 0.8;
    src.connect(bp).connect(g).connect(pn);
    this.send(pn, wet);
    src.start(t, Math.random() * 0.9, len + 0.01);
    src.onended = () => pn.disconnect();
  }

  // The Steps' pulse tick, on the eighth notes (k: louder on the beat).
  // pm: a pitch nudge (Move), acc: on an accent, tone: which chord tone a tuned tick plays.
  private pulseTick(kind: string, k: number, pan: number, pm = 1, acc = false, tone = 0) {
    const inKey = () => this.freq(this.chordTone(Math.max(0, Math.min(5, tone)))) * 4;
    switch (kind) {
      case 'metro': return this.body(0, (acc ? 1650 : 1250) * pm, (acc ? 1650 : 1250) * pm, 0.005, 0.03, 0.15 * k, 'sine', 0.05);
      case 'clap':
        this.hiss(0, 'bandpass', 1400 * pm, 1.3, 0.001, 0.025, 0.16 * k, pan * 0.5, 0.2);
        return this.hiss(0.011, 'bandpass', 1300 * pm, 1.1, 0.001, 0.09, 0.22 * k, pan * 0.5, 0.3);
      case 'snap':
        this.body(0, 2600 * pm, 1900 * pm, 0.005, 0.02, 0.1 * k, 'triangle', 0.2);
        return this.hiss(0, 'bandpass', 3300 * pm, 2, 0.001, 0.03, 0.12 * k, pan * 0.5, 0.2);
      case 'tamb':
        this.hiss(0, 'highpass', 7200 * pm, 0.7, 0.002, acc ? 0.14 : 0.08, 0.13 * k, pan * 0.5, 0.15);
        return this.hiss(0.004, 'bandpass', 9800 * pm, 3, 0.001, 0.06, 0.08 * k, -pan * 0.3, 0.15);
      case 'blip': {
        const f = inKey();
        return this.body(0, f * 1.02, f, 0.008, acc ? 0.09 : 0.06, 0.08 * k, 'sine', 0.3);
      }
      case 'glass': {
        const f = inKey() * 2;
        return this.body(0, f, f, 0.01, 0.35, 0.045 * k, 'sine', 0.45);
      }
      case 'shuffle': return this.hiss(0, 'bandpass', 5200 * pm, 1.6, acc ? 0.002 : 0.012, acc ? 0.05 : 0.08, 0.13 * k, pan * 0.6, 0.15);
      case 'click': return this.body(0, 1800 * pm, 1700 * pm, 0.01, 0.03, 0.16 * k, 'sine', 0.05);
      case 'wood': return this.body(0, 1100 * pm, 950 * pm, 0.02, 0.07, 0.22 * k, 'triangle', 0.15);
      case 'rim': return this.body(0, 1750 * pm, 1680 * pm, 0.01, 0.045, 0.2 * k, 'triangle', 0.12);
      case 'shaker': return this.hiss(0, 'highpass', 6500 * pm, 0.8, 0.012, 0.05, 0.12 * k, pan * 0.6, 0.15);
      case 'cowbell':
        this.body(0, 560, 555, 0.01, 0.12, 0.07 * k, 'square', 0.1);
        return this.body(0, 845, 840, 0.01, 0.12, 0.05 * k, 'square', 0.1);
      case 'hat':
        // A closed hat: a bright band you can hear on small speakers too, and a fizz on top.
        this.hiss(0, 'bandpass', 7800 * pm, 1.2, 0.001, acc ? 0.07 : 0.045, 0.3 * k, pan * 0.4, 0.1);
        return this.hiss(0, 'highpass', 10500 * pm, 0.7, 0.001, 0.03, 0.14 * k, pan * 0.4, 0.1);
      case 'ride':
        this.body(0, 3300 * pm, 3280 * pm, 0.01, acc ? 0.6 : 0.4, 0.025 * k, 'sine', 0.2);
        return this.hiss(0, 'bandpass', 5600 * pm, 1.2, 0.001, acc ? 0.4 : 0.25, 0.08 * k, pan * 0.4, 0.2);
      case 'rimshot':
        this.body(0, 1750 * pm, 1650 * pm, 0.008, 0.05, 0.2 * k, 'triangle', 0.15);
        return this.hiss(0, 'bandpass', 2300 * pm, 2, 0.001, 0.035, 0.2 * k, pan * 0.4, 0.2);
      case 'clank':
        // Metal on metal: two clashing squares and a ring of noise.
        this.body(0, 430 * pm, 410 * pm, 0.01, 0.09, 0.06 * k, 'square', 0.2);
        this.body(0, 1130 * pm, 1100 * pm, 0.01, 0.07, 0.04 * k, 'square', 0.2);
        return this.hiss(0, 'bandpass', 3100 * pm, 6, 0.001, 0.06, 0.18 * k, pan * 0.5, 0.3);
      case 'zap': {
        // Psy zap: a tuned saw diving two octaves.
        const f = inKey() * 2;
        return this.body(0, f, f / 4, 0.06, acc ? 0.1 : 0.07, 0.05 * k, 'sawtooth', 0.25);
      }
      case 'conga':
        // Open tone off the beat, a higher slap on it.
        return acc ? this.body(0, 470 * pm, 420 * pm, 0.01, 0.12, 0.22 * k, 'sine', 0.15) : this.body(0, 340 * pm, 300 * pm, 0.02, 0.2, 0.22 * k, 'sine', 0.15);
      case 'agogo': {
        const f = (acc ? 1180 : 880) * pm;
        this.body(0, f, f, 0.005, 0.18, 0.08 * k, 'sine', 0.2);
        return this.body(0, f * 2.7, f * 2.7, 0.005, 0.08, 0.025 * k, 'sine', 0.2);
      }
      // Soft: a breath of noise, as before (on time now, without the grains' jitter).
      default: {
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 4600 * pm;
        bp.Q.value = 4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.32 * k, t + 0.004);
        g.gain.linearRampToValueAtTime(0, t + 0.018);
        const pn = ctx.createStereoPanner();
        pn.pan.value = pan;
        src.connect(bp).connect(g).connect(pn);
        this.send(pn, 0.1);
        src.start(t, Math.random() * 0.9, 0.03);
        src.onended = () => pn.disconnect();
      }
    }
  }

  // One grain in the chosen sound. Height sets the pitch or brightness, x the pan.
  private grainOf(x: number, y: number, w: number, h: number, amt: number, speed: number) {
    const P = this.p;
    // On the beat: each grain waits for the next 16th (or 8th), a few per
    // step, louder on the beat, so they play with the drums instead of across them.
    const gm = P.grainGrid ?? 'auto';
    const per = gm === '16' ? 4 : gm === '8' ? 2 : gm === 'auto' && P.drums > 0 && this.audible('drums') ? 4 : 0;
    this.grainT = -1;
    if (per && this.bpmNow > 0) {
      const pos = this.beat * per;
      const next = Math.ceil(pos + 1e-4);
      if (next !== this.grainStep) (this.grainStep = next), (this.grainN = 0);
      const onBeat = next % per === 0;
      if (this.grainN >= (onBeat ? 3 : 2)) return;
      this.grainN++;
      this.grainT = this.ctx.currentTime + ((next - pos) / per) * (60 / this.bpmNow);
      amt *= onBeat ? 1.05 : 0.7;
    }
    const lenK = Math.pow(8, (P.grainLen ?? 0.5) - 0.5);
    const kind = P.grainSound ?? 'dust';
    if (kind === 'dust') return this.grain(x, y, w, h, amt, speed, (0.006 + (1 - speed) * 0.03) * lenK);
    const ctx = this.ctx;
    const t = this.grainT >= 0 ? this.grainT : ctx.currentTime + Math.random() * 0.016;
    const pn = ctx.createStereoPanner();
    pn.pan.value = (x / w) * 1.6 - 0.8;
    const g = ctx.createGain();
    g.connect(pn);
    const hi = 1 - Math.min(1, Math.max(0, y / h));
    let stop = t;
    if (kind === 'vinyl') {
      // A dusty record: a sharp click, sometimes a pop.
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const lp = ctx.createBiquadFilter();
      lp.type = Math.random() < 0.3 ? 'lowpass' : 'highpass';
      lp.frequency.value = lp.type === 'lowpass' ? 900 : 2500;
      const len = 0.0025 * lenK;
      g.gain.setValueAtTime(amt * (0.2 + Math.random() * 0.45), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      src.connect(lp).connect(g);
      src.start(t, Math.random() * 0.9, len + 0.01);
      stop = t + len;
      src.onended = () => pn.disconnect();
    } else if (kind === 'rain') {
      // A drop: a bright tick that falls a little in pitch.
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const f0 = 1800 + hi * 5500;
      bp.frequency.setValueAtTime(f0, t);
      bp.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + 0.02 * lenK);
      bp.Q.value = 9;
      const len = 0.02 * lenK;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amt * 1.2, t + 0.001);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      src.connect(bp).connect(g);
      src.start(t, Math.random() * 0.9, len + 0.01);
      stop = t + len;
      src.onended = () => pn.disconnect();
    } else if (kind === 'wood') {
      // A knock: noise through a ringing filter, tuned to the scale.
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(5000, this.freq(Math.round(hi * (this.L * 2)), 60));
      bp.Q.value = 28;
      const len = 0.06 * lenK;
      g.gain.setValueAtTime(amt * 4, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      src.connect(bp).connect(g);
      src.start(t, Math.random() * 0.9, 0.012);
      stop = t + len;
      src.onended = () => setTimeout(() => pn.disconnect(), len * 1000 + 50);
    } else if (kind === 'sand') {
      // Sand: a soft, dull hiss, a little longer, like grains sliding.
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1200 + hi * 2600;
      lp.Q.value = 0.5;
      const len = 0.035 * lenK;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amt * 0.5 * (0.5 + Math.random() * 0.5), t + len * 0.4);
      g.gain.linearRampToValueAtTime(0, t + len);
      src.connect(lp).connect(g);
      src.start(t, Math.random() * 0.9, len + 0.01);
      src.onended = () => pn.disconnect();
    } else if (kind === 'crickets') {
      // A cricket: a high tone in three quick pulses.
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 3800 + hi * 1600 + Math.random() * 200;
      const pulse = 0.009 * lenK;
      const a = amt * 0.09;
      g.gain.setValueAtTime(0, t);
      for (let p = 0; p < 3; p++) {
        const t0 = t + p * pulse * 1.7;
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(a, t0 + pulse * 0.3);
        g.gain.linearRampToValueAtTime(0, t0 + pulse);
      }
      o.connect(g);
      o.start(t);
      o.stop(t + pulse * 5.2);
      o.onended = () => pn.disconnect();
    } else if (kind === 'sparks') {
      // A spark: a crack of bright noise and a tiny high blip that falls.
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5000;
      const len = 0.008 * lenK;
      g.gain.setValueAtTime(amt * 0.7, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      src.connect(hp).connect(g);
      src.start(t, Math.random() * 0.9, len + 0.01);
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.frequency.setValueAtTime(6000 + hi * 3000, t);
      o.frequency.exponentialRampToValueAtTime(2500, t + 0.03 * lenK);
      og.gain.setValueAtTime(amt * 0.05, t);
      og.gain.exponentialRampToValueAtTime(0.0005, t + 0.03 * lenK);
      o.connect(og).connect(pn);
      o.start(t);
      o.stop(t + 0.03 * lenK + 0.01);
      src.onended = () => setTimeout(() => pn.disconnect(), 60);
    } else if (kind === 'glass') {
      // Glass: a small chime on the scale, with a bell's out-of-tune overtone.
      const f = Math.min(5000, this.freq(Math.round(hi * (this.L * 2)), 79));
      const len = 0.18 * lenK;
      for (const [r, a] of [[1, 0.09], [2.76, 0.04]] as const) {
        const o = ctx.createOscillator();
        o.frequency.value = f * r;
        const og = ctx.createGain();
        og.gain.setValueAtTime(0, t);
        og.gain.linearRampToValueAtTime(amt * a * (0.5 + Math.random() * 0.5), t + 0.002);
        og.gain.exponentialRampToValueAtTime(0.0005, t + len / r);
        o.connect(og).connect(g);
        o.start(t);
        o.stop(t + len + 0.01);
      }
      g.gain.value = 1;
      setTimeout(() => pn.disconnect(), (len + 0.1) * 1000 + 16);
    } else if (kind === 'keys') {
      // Typewriter keys: a hard click and a low thunk under it.
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2800 + hi * 1800;
      bp.Q.value = 2;
      const len = 0.012 * lenK;
      g.gain.setValueAtTime(amt * 1.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      src.connect(bp).connect(g);
      src.start(t, Math.random() * 0.9, len + 0.01);
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(180, t);
      o.frequency.exponentialRampToValueAtTime(90, t + 0.03);
      og.gain.setValueAtTime(amt * 0.12, t);
      og.gain.exponentialRampToValueAtTime(0.0005, t + 0.04);
      o.connect(og).connect(pn);
      o.start(t);
      o.stop(t + 0.05);
      o.onended = () => pn.disconnect();
    } else if (kind === 'static' || kind === 'geiger' || kind === 'fire' || kind === 'ice') {
      // Noise bursts: radio static, a Geiger counter's tick, fire's crackle, ice cracking.
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const bf = ctx.createBiquadFilter();
      const [type, fq, q, len0, a] = (
        kind === 'static' ? ['bandpass', 1200 + hi * 3000, 1.5, 0.05, 0.35]
        : kind === 'geiger' ? ['highpass', 3000, 0.7, 0.0015, 0.6]
        : kind === 'fire' ? (Math.random() < 0.25 ? ['lowpass', 500, 1, 0.012, 1.2] : ['bandpass', 2500 + Math.random() * 3000, 2, 0.003, 0.9])
        : ['bandpass', 4000 + hi * 4000, 12, 0.02, 1]
      ) as [BiquadFilterType, number, number, number, number];
      bf.type = type;
      bf.frequency.value = fq;
      bf.Q.value = q;
      const len = len0 * lenK;
      g.gain.setValueAtTime(amt * a * (0.5 + Math.random() * 0.5), t);
      g.gain.exponentialRampToValueAtTime(0.001, t + len);
      src.connect(bf).connect(g);
      src.start(t, Math.random() * 0.9, len + 0.01);
      if (kind === 'ice') {
        // The crack rings down in pitch.
        const o = ctx.createOscillator();
        const og = ctx.createGain();
        o.frequency.setValueAtTime(fq * 0.8, t);
        o.frequency.exponentialRampToValueAtTime(fq * 0.3, t + 0.06 * lenK);
        og.gain.setValueAtTime(amt * 0.04, t);
        og.gain.exponentialRampToValueAtTime(0.0005, t + 0.06 * lenK);
        o.connect(og).connect(g);
        o.start(t);
        o.stop(t + 0.06 * lenK + 0.01);
        g.gain.setValueAtTime(1, t + len);
      }
      setTimeout(() => pn.disconnect(), (Math.max(len, 0.07 * lenK) + 0.1) * 1000);
    } else if (kind === 'cicadas') {
      // A cicada: a high buzz, chopped fast.
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = 4200 + hi * 1500;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = o.frequency.value;
      bp.Q.value = 4;
      const am = ctx.createOscillator();
      am.type = 'square';
      am.frequency.value = 90 + Math.random() * 40;
      const amg = ctx.createGain();
      amg.gain.value = 0.5;
      const ch = ctx.createGain();
      ch.gain.value = 0.5;
      am.connect(amg).connect(ch.gain);
      const len = 0.12 * lenK;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amt * 0.06, t + len * 0.3);
      g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(bp).connect(ch).connect(g);
      for (const n of [o, am]) {
        n.start(t);
        n.stop(t + len + 0.01);
      }
      o.onended = () => pn.disconnect();
    } else if (kind === 'data' || kind === 'hum') {
      // Data: a square blip at a random computer pitch. Hum: a low mains buzz swelling past.
      const o = ctx.createOscillator();
      const data = kind === 'data';
      o.type = data ? 'square' : 'sawtooth';
      o.frequency.value = data ? 800 * 2 ** Math.floor(hi * 4 + Math.random() * 2) : Math.random() < 0.5 ? 50 : 100;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = data ? 6000 : 400;
      const len = (data ? 0.03 : 0.25) * lenK;
      const a = amt * (data ? 0.05 : 0.12) * (0.5 + Math.random() * 0.5);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(a, t + (data ? 0.002 : len * 0.4));
      g.gain.linearRampToValueAtTime(0, t + len);
      o.connect(lp).connect(g);
      o.start(t);
      o.stop(t + len + 0.01);
      o.onended = () => pn.disconnect();
    } else {
      // Notes: a tiny tone on the scale (granular glitter); bubbles rise in pitch.
      const o = ctx.createOscillator();
      o.type = 'sine';
      const f = Math.min(6000, this.freq(Math.round(hi * (this.L * 2.5)), 72));
      const len = (kind === 'bubbles' ? 0.05 : 0.04) * lenK;
      o.frequency.setValueAtTime(f, t);
      if (kind === 'bubbles') o.frequency.exponentialRampToValueAtTime(f * 2.4, t + len);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amt * (kind === 'bubbles' ? 0.15 : 0.13) * (0.5 + Math.random() * 0.5), t + Math.min(0.006, len * 0.2));
      g.gain.exponentialRampToValueAtTime(0.0005, t + len);
      o.connect(g);
      o.start(t);
      o.stop(t + len + 0.01);
      stop = t + len;
      o.onended = () => pn.disconnect();
    }
    void stop;
    this.send(pn, 0.4);
  }

  private thump(k: number) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.7 * k, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
    o.connect(g);
    this.send(g, 0.25);
    o.start(t);
    o.stop(t + 0.5);
    o.onended = () => g.disconnect();
  }

  // A rising filtered-noise sweep, for a shape forming.
  private whoosh(k: number) {
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 2.5;
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(3500, t + 0.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18 * k, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    src.connect(bp).connect(g);
    this.send(g, 1);
    src.start(t);
    src.stop(t + 1.25);
    src.onended = () => g.disconnect();
  }

  // The chord, rolled upwards like a harp.
  private strum(k: number) {
    this.cur = 'accents';
    const save = this.tokens;
    this.tokens = 99;
    const av = this.p.accVoice ?? 'bell';
    if (ACC_FX.has(av)) this.accFx(av as AccFx, k);
    else for (let j = 0; j < 5; j++) this.note(this.chordTone(j + 1), 0.55 * k, -0.6 + j * 0.3, av as Voice, j * 0.07);
    this.tokens = save;
  }

  // The accent effects: air horn, vinyl scratch, rave siren, riser, impact.
  private accFx(kind: AccFx, k: number) {
    if (!this.audible('accents')) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.01;
    const beat = 60 / Math.max(40, this.bpmNow);
    const out = ctx.createGain();
    this.send(out, kind === 'boom' ? 0.8 : 0.4);
    const nodes: AudioScheduledSourceNode[] = [];
    const osc = (type: OscillatorType, f: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      nodes.push(o);
      return o;
    };
    const noise = () => {
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      n.loop = true;
      nodes.push(n);
      return n;
    };
    const filt = (type: BiquadFilterType, f: number, q = 1) => {
      const b = ctx.createBiquadFilter();
      b.type = type;
      b.frequency.value = f;
      b.Q.value = q;
      return b;
    };
    let end = t + 1;
    if (kind === 'horn') {
      // Three short blasts and a long one: two detuned saws through a horn's band.
      const f = this.freq(this.chordTone(0), 60) * 2;
      const g = ctx.createGain();
      g.gain.value = 0;
      const bp = filt('bandpass', 1400, 1.2);
      for (const c of [0, 1.26]) osc('sawtooth', f * c || f * 0.997).connect(bp);
      bp.connect(g).connect(out);
      const at = [0, 0.16, 0.32, 0.5];
      at.forEach((d, i) => {
        const len = i === 3 ? 0.55 : 0.1;
        g.gain.setValueAtTime(0, t + d);
        g.gain.linearRampToValueAtTime(0.12 * k, t + d + 0.01);
        g.gain.setValueAtTime(0.12 * k, t + d + len);
        g.gain.linearRampToValueAtTime(0, t + d + len + 0.03);
      });
      end = t + 1.1;
    } else if (kind === 'scratch') {
      // A record pushed back and forth: noise and a saw through a sliding band.
      const bp = filt('bandpass', 1500, 4);
      const s = osc('sawtooth', 220);
      const n = noise();
      const g = ctx.createGain();
      n.connect(bp);
      s.connect(bp);
      bp.connect(g).connect(out);
      const moves = [0, 0.09, 0.15, 0.24, 0.3];
      moves.forEach((d, i) => {
        const up = i % 2 === 0;
        bp.frequency.setValueAtTime(up ? 500 : 3200, t + d);
        bp.frequency.exponentialRampToValueAtTime(up ? 3200 : 500, t + d + 0.07);
        s.frequency.setValueAtTime(up ? 120 : 600, t + d);
        s.frequency.exponentialRampToValueAtTime(up ? 600 : 120, t + d + 0.07);
      });
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.22 * k, t + 0.01);
      g.gain.setValueAtTime(0.22 * k, t + 0.36);
      g.gain.linearRampToValueAtTime(0, t + 0.4);
      end = t + 0.45;
    } else if (kind === 'siren') {
      // Rave siren: a wailing saw, rising as it wails.
      const s = osc('sawtooth', this.freq(this.chordTone(0), 60) * 2);
      const lfo = osc('sine', 6);
      const lg = ctx.createGain();
      lg.gain.value = 350;
      lfo.connect(lg).connect(s.detune);
      s.detune.setValueAtTime(0, t);
      s.detune.linearRampToValueAtTime(700, t + beat * 4);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.09 * k, t + 0.1);
      g.gain.setValueAtTime(0.09 * k, t + beat * 4 - 0.2);
      g.gain.linearRampToValueAtTime(0, t + beat * 4);
      s.connect(filt('lowpass', 3500)).connect(g).connect(out);
      end = t + beat * 4 + 0.05;
    } else if (kind === 'riser') {
      // Riser: noise opening up and a saw climbing two octaves over a bar.
      const len = beat * 4;
      const hp = filt('bandpass', 300, 2);
      hp.frequency.setValueAtTime(300, t);
      hp.frequency.exponentialRampToValueAtTime(8000, t + len);
      noise().connect(hp);
      const s = osc('sawtooth', this.freq(this.chordTone(0), 48));
      s.frequency.exponentialRampToValueAtTime(s.frequency.value * 4, t + len);
      const sg = ctx.createGain();
      sg.gain.value = 0.25;
      s.connect(sg).connect(hp);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.2 * k, t + len);
      g.gain.linearRampToValueAtTime(0, t + len + 0.02);
      hp.connect(g).connect(out);
      end = t + len + 0.05;
    } else {
      // Impact: a deep drop and a burst of dark noise, into the reverb.
      const s = osc('sine', 90);
      s.frequency.setValueAtTime(90, t);
      s.frequency.exponentialRampToValueAtTime(28, t + 0.8);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.5 * k, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
      s.connect(g).connect(out);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.25 * k, t);
      ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
      noise().connect(filt('lowpass', 700)).connect(ng).connect(out);
      end = t + 1.7;
    }
    this.addVoice(end);
    for (const n of nodes) {
      n.start(t);
      n.stop(end);
    }
    nodes[0].onended = () => out.disconnect();
  }

  // Velocity from speed: a fast particle plays louder than a drifting one.
  private dynOf(vrel: number) {
    return 1 + this.p.dyn * (Math.min(1.5, 0.3 + 0.7 * vrel) - 1);
  }

  // Pitch bend from motion: fast movers slide into the note, from above when
  // moving right, from below when moving left (up to a whole tone).
  private bendOf(vrel: number, dir: number) {
    return this.p.bend > 0 ? this.p.bend * dir * Math.min(1, vrel * 0.5) * 200 : 0;
  }

  // How the chords move on (Chord change).
  private steerChords(F: SoundFrame, before: number, beats: number) {
    const P = this.p;
    const per = 4 * Math.max(1, P.chordBars);
    const since = this.beat - this.lastChange;
    this.eSlow += (this.energy - this.eSlow) * Math.min(1, F.dt * 0.25);
    let move = false;
    if (P.chordMove === 'song' && F.musicOn) {
      // Follow the song: once a beat, the scale chord that best matches the notes heard.
      if (F.chroma && Math.floor(this.beat) !== Math.floor(before)) {
        const sc = SCALES[P.scale];
        const L = sc.length;
        let tot = 0;
        for (let k = 0; k < 12; k++) tot += F.chroma[k];
        let best = -1, bv = 0;
        for (let d = 0; d < L; d++) {
          const pc = (j: number) => (P.root + sc[(d + j) % L]) % 12;
          const v = F.chroma[pc(0)] + F.chroma[pc(2)] * 0.7 + F.chroma[pc(4)] * 0.8;
          if (v > bv) (bv = v), (best = d);
        }
        if (tot > 0.5 && best >= 0 && bv / tot > 0.35) this.songRoot = best;
      }
      return;
    }
    if (P.chordMove === 'energy') {
      // Faster when busy, slower when calm; a sudden surge moves on at once.
      this.chordPos += (beats / per) * (0.35 + this.energy * 2.5);
      if (this.chordPos >= 1) (this.chordPos -= 1), (move = true);
      if (this.energy - this.eSlow > 0.12 && since > 2) move = true;
    } else if (P.chordMove === 'burst') {
      // On a burst, a puff of new particles or a drop in the music (or after a long wait).
      if ((F.thump > 0.3 || F.drop || F.scene || F.born > Math.max(40, F.n * 0.04)) && since > 1) move = true;
      else if (since >= per * 2) move = true;
    } else if (Math.floor(this.beat / per) !== Math.floor(before / per)) move = true;
    // Above half Field drive, a new scene, a shape forming or a burst can move the chord on too.
    else if ((P.lead ?? 0) > 0.5 && since > 2 && (F.scene || F.shape || F.thump > 0.5) && Math.random() < ((P.lead ?? 0) - 0.5) * 2) move = true;
    if (move) {
      this.chord++;
      this.lastChange = this.beat;
    }
  }

  // The bass line, shaped. `n` is the note the beat (or the field) asked for.
  private bassShape(n: { deg: number; vel: number; len: number; slide: boolean; up: number } | null, pat: string, s: number, e: number, stepDur: number, ed: (row: number, nat: boolean) => boolean) {
    const P = this.p;
    const R = this.chordRoot();
    const live = e > 0.03;
    // A pattern of its own instead of the beat's line.
    if (pat !== 'beat') {
      n = null;
      let deg = -999, len = stepDur * 1.8, vel = 0.85, up = 0;
      if (pat === 'hold') {
        if (s === 0) (deg = R), (len = stepDur * 15), (vel = 1);
        else if (s === 8 && e > 0.3) (deg = R), (len = stepDur * 7);
      } else if (pat === 'pump') {
        if (s % 2 === 0) (deg = R), (up = s % 4 === 2 ? 1 : 0), (len = stepDur * 1.4), (vel = s % 4 === 0 ? 1 : 0.75);
      } else if (pat === 'walk') {
        if (s % 4 === 0) (deg = R + [0, 2, 4, 5][s / 4]), (len = stepDur * 3.6), (vel = s === 0 ? 1 : 0.8);
      } else if (pat === 'arp') {
        if (s % 2 === 0) (deg = this.chordTone([0, 1, 2, 3, 2, 1, 2, 1][s / 2])), (len = stepDur * 1.7), (vel = s % 4 === 0 ? 0.95 : 0.75);
      } else if (pat === 'offbeat') {
        if (s % 4 === 2) (deg = R), (len = stepDur * 1.2), (vel = 0.9);
      }
      if (!live && s !== 0) deg = -999;
      const play = ed(3, deg > -999);
      if (play && deg === -999) (deg = R), (len = stepDur * 1.5);
      if (play) n = { deg, vel, len, slide: false, up };
    }
    const move = P.bassMove ?? 0;
    // Movement: some notes jump an octave or go to the fifth, and empty
    // eighths fill with chord tones, more as the field gets busier.
    if (n && s !== 0 && move > 0 && Math.random() < move * 0.55) {
      const r = Math.random();
      if (r < 0.45) n.up = Math.min(1, n.up + 1);
      else if (r < 0.8) n.deg = this.chordTone(2);
      else n.deg = this.chordTone(1);
    }
    if (!n && live && s % 2 === 0 && s !== 0 && move > 0 && Math.random() < move * (0.15 + e * 0.35)) {
      n = { deg: this.chordTone([0, 1, 2][(Math.random() * 3) | 0]), vel: 0.7, len: stepDur * 1.3, slide: false, up: Math.random() < move * 0.4 ? 1 : 0 };
    }
    // Walk in: the last beat before the chord changes steps into the new root.
    const walk = P.bassWalk ?? 0;
    const left = this.beatsToChange();
    if (walk > 0 && live && left > 0 && left <= 1 && (s === 12 || s === 14) && Math.random() < walk) {
      const pr = this.progression();
      const next = pr[(this.chord + 1) % pr.length];
      if (next !== R) {
        const lo = next - 1, hi = next + 1;
        const deg = s === 12 ? (Math.abs(lo - R) < Math.abs(hi - R) ? lo - 1 : hi + 1) : Math.abs(lo - R) < Math.abs(hi - R) ? lo : hi;
        n = { deg, vel: 0.8, len: stepDur * 1.7, slide: false, up: 0 };
      }
    }
    // Ghost notes: soft, short, on the sixteenths in between.
    const ghost = P.bassGhost ?? 0;
    if (!n && live && s % 2 === 1 && ghost > 0 && Math.random() < ghost * 0.4) n = { deg: R, vel: 0.32, len: stepDur * 0.6, slide: false, up: 0 };
    // Glide: some notes slide in from the last one.
    if (n && !n.slide && (P.bassGlide ?? 0) > 0 && Math.random() < (P.bassGlide ?? 0) * 0.7) n.slide = true;
    return n;
  }

  // Bass: one body oscillator through a low-pass (its sweep makes the
  // character) with a sine underneath for weight.
  private bassF = 0; // the last bass note's pitch, for slides
  private bassNote(deg: number, vel: number, len: number, when: number, slide = false, up = 0) {
    if (this.voices >= MAX_VOICES || this.buildU > Math.max(0.75, this.bs.out)) return;
    // Octave: the setting, plus the line's own jumps.
    const oct = 2 ** Math.max(-1, Math.min(2, (this.p.bassOct ?? 0) + up));
    let bp = 0.5;
    {
      let f0 = this.freq(deg, 36);
      while (f0 < 38) f0 *= 2;
      while (f0 > 200) f0 /= 2;
      f0 *= oct;
      this.log('bass', vel, Math.log2(f0 / 55) / 6, len * (this.bpmNow / 60), when);
      bp = Math.min(1, Math.max(0, Math.log2(f0 / 38) / 3));
    }
    if (!this.audible('bass')) return;
    // The bass note too, for the field's bass reactions (Bass moves the field).
    if (this.drumQ.length <= 128) this.drumQ.push({ kind: 'bass', k: vel, at: this.ctx.currentTime + when, col: this.stepNow, len, p: bp });
    const B0 = shapeBass(BASSES[this.p.bassSound] ?? BASSES.synth, this.p.bassShape);
    // Chip: the console's triangle is the bass, played clean. Its 4-bit steps
    // through a bass patch's drive and fuzz broke up into a harsh buzz; the
    // crunch stays on the drums and leads.
    const B = this.engine === 'chip' ? { ...B0, drive: B0.drive ? Math.min(B0.drive, 1.3) : undefined, fuzz: undefined, cab: undefined } : B0;
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    // Humanise: each note a little different, as a player's are: a touch
    // louder or softer, slightly off pitch, brighter when played harder.
    const hum = this.p.human ?? 0;
    if (hum > 0) vel *= 1 + (Math.random() - 0.5) * 0.2 * hum;
    let f = this.freq(deg, 36);
    while (f < 38) f *= 2;
    while (f > 200) f /= 2;
    f *= oct;
    if (B.ring) len = Math.min(len, B.ring);
    const end = t + len + B.release * 3 + 0.1;
    this.addVoice(end);
    const from = this.bassF;
    this.bassF = f;
    // Pitch: slide in from the last note, or an 808's thump, or straight on.
    const pitch = (p: AudioParam, k: number) => {
      if (slide && from > 0 && from !== f) {
        p.setValueAtTime(from * k, t);
        p.exponentialRampToValueAtTime(f * k, t + Math.min(0.08 + (this.p.bassGlide ?? 0) * 0.14, len * 0.6));
      } else if (B.punch) {
        p.setValueAtTime(f * k * B.punch, t);
        p.exponentialRampToValueAtTime(f * k, t + 0.03);
      } else p.setValueAtTime(f * k, t);
    };
    const nodes: AudioScheduledSourceNode[] = [];
    const mix = ctx.createGain();
    const drift = ((B.drift ?? 0) + 1.5 + hum * 4) * (Math.random() * 2 - 1);
    const voices: (OscillatorNode | AudioBufferSourceNode)[] = [];
    const wire = (o: OscillatorNode | AudioBufferSourceNode, cents: number, gain: number, pan?: number) => {
      o.detune.setValueAtTime(cents + drift + (B.drop ?? 0) - (B.scoop ?? 0), t);
      if (B.drop) o.detune.linearRampToValueAtTime(cents + drift, t + 0.05);
      if (B.scoop) o.detune.setTargetAtTime(cents + drift, t, 0.05);
      const og = ctx.createGain();
      og.gain.value = gain;
      o.connect(og);
      if (pan) {
        const pn = ctx.createStereoPanner();
        // Mix polish keeps the bass in the middle.
        pn.pan.value = pan * (1 - this.polAmt);
        og.connect(pn).connect(mix);
      } else og.connect(mix);
      voices.push(o);
      nodes.push(o);
      return og;
    };
    if (B.ks) {
      // A modelled string: one plucked string (a different take each note when
      // humanised), and with Width a pair either side, detuned and panned.
      const w = Math.max(0, this.p.bassShape?.[4] ?? 0);
      const take = hum > 0 ? Math.floor(Math.random() * 3) : 0;
      const strings: [number, number, number?][] = [[0, 2.2], ...(w > 0 ? ([[-w * 8, 1.3 * w, -w * 0.6], [w * 8, 1.3 * w, w * 0.6]] as [number, number, number][]) : [])];
      strings.forEach(([c, gn, pn], k) => {
        const [buf, rate] = this.ksBuf(f, B.ks!, len + B.release * 3, (take + k) % 3);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        pitch(src.playbackRate, rate / f);
        wire(src, c, gn, pn);
      });
    } else
      for (const [type, ratio, cents, gain, pan] of B.osc) {
        const eo = this.engine === 'classic' ? null : this.osc(type, { role: 'bass', t, dur: len, vel, drift: 2 + (B.drift ?? 0) * 0.5 });
        if (eo && !(eo instanceof OscillatorNode)) {
          // Another engine's source (engines.ts) instead.
          pitch(eo.frequency, ratio);
          wire(eo as unknown as OscillatorNode, cents, gain, pan);
          continue;
        }
        const o = ctx.createOscillator();
        o.type = type;
        pitch(o.frequency, ratio);
        const og = wire(o, cents, gain, pan);
        const wv = this.p.wave ?? 0;
        if (wv > 0 && (type === 'sawtooth' || type === 'square')) {
          // Wavetable motion: an analog-style wave, bright at the strike and
          // melting into its warm twin through the note.
          const T = this.tables;
          const sq = type === 'square';
          o.setPeriodicWave(sq ? T.asq : T.asaw);
          const o2 = ctx.createOscillator();
          o2.setPeriodicWave(sq ? T.asqW : T.asawW);
          pitch(o2.frequency, ratio);
          const og2 = wire(o2, cents, 0, pan);
          const melt = Math.max(0.05, B.decay * (1.6 - wv)) / 3;
          // The rounder waves are fuller at the same peak: evened out.
          const gk = gain * (1 - wv * 0.2);
          og.gain.setValueAtTime(gk, t);
          og.gain.setTargetAtTime(gk * (1 - wv * 0.85), t + 0.02, melt);
          og2.gain.setValueAtTime(0, t);
          og2.gain.setTargetAtTime(gk * wv * 1.1, t + 0.02, melt);
        }
      }
    if (B.vib) {
      // Siren: the pitch swings up and down with the beat.
      const lfo = ctx.createOscillator();
      lfo.type = 'triangle';
      lfo.frequency.value = (this.bpmNow / 60) * B.vib[0];
      const lg = ctx.createGain();
      lg.gain.value = B.vib[1];
      lfo.connect(lg);
      for (const o of voices) lg.connect(o.detune);
      nodes.push(lfo);
    }
    if (B.fm) {
      // A sine modulator on every oscillator's pitch, its depth dying away.
      const [r, idx, dec] = B.fm;
      const m = ctx.createOscillator();
      pitch(m.frequency, r);
      const mg = ctx.createGain();
      mg.gain.setValueAtTime(f * idx * (0.6 + vel * 0.6), t);
      mg.gain.setTargetAtTime(f * idx * 0.12, t, dec);
      m.connect(mg);
      for (const o of voices) if (!(o instanceof AudioBufferSourceNode)) mg.connect((o as OscillatorNode).frequency);
      nodes.push(m);
    }
    let pre: AudioNode = mix;
    if (B.drive) {
      const ws = ctx.createWaveShaper();
      ws.curve = satCurve(B.drive);
      ws.oversample = '2x';
      pre = mix.connect(ws);
    }
    // The filter: snaps open with the note (harder when played harder) and closes.
    const cut = Math.min(12000, B.cut * Math.sqrt(f / 55) * (1 + this.energy * B.open) * 2 ** (this.p.bassTone * 1.5) * (1 + (0.4 + 0.4 * hum) * (vel - 0.7)));
    const top = Math.min(16000, cut * (1 + (B.env - 1) * (0.5 + vel * 0.6)));
    const filters: { frequency: AudioParam }[] = [];
    let out: AudioNode = pre;
    if (this.analog) {
      // Analog engine: one transistor ladder, saturating as it's pushed.
      const ld = new Ladder(ctx, B.poles, 1 + Math.max(0, (B.drive ?? 1) - 1) * 0.3, 1.9);
      ld.Q.value = B.q;
      ld.frequency.setValueAtTime(top, t);
      ld.frequency.setTargetAtTime(cut, t + 0.003, B.fdec);
      ld.stop(end + 0.2);
      out = out.connect(ld.node);
      filters.push(ld);
    } else for (let k = 0; k < (B.poles === 4 ? 2 : 1); k++) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.value = k === 0 ? B.q : 0.7;
      lp.frequency.setValueAtTime(top, t);
      lp.frequency.setTargetAtTime(cut, t + 0.003, B.fdec);
      out = out.connect(lp);
      filters.push(lp);
    }
    if (B.wob) {
      // Wobble: the filter swings in time with the beat.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = (this.bpmNow / 60) * B.wob;
      const lg = ctx.createGain();
      lg.gain.value = cut * 2.5;
      lfo.connect(lg);
      for (const lp of filters) lg.connect(lp.frequency);
      nodes.push(lfo);
    }
    if (B.sweep) {
      // A slow, free-running sweep: the reese keeps moving under held notes.
      const lfo = ctx.createOscillator();
      lfo.frequency.value = B.sweep;
      const lg = ctx.createGain();
      lg.gain.value = cut * 1.8;
      lfo.connect(lg);
      for (const lp of filters) lg.connect(lp.frequency);
      lfo.start(t - Math.random() / B.sweep);
      lfo.stop(end);
    }
    if (B.fuzz) {
      const ws = ctx.createWaveShaper();
      ws.curve = satCurve(B.fuzz);
      out = out.connect(ws);
    }
    if (B.cab) {
      // Drive's speaker cabinet: a growl in the low mids, the fizz rolled off.
      const pk = ctx.createBiquadFilter();
      pk.type = 'peaking';
      pk.frequency.value = 750;
      pk.Q.value = 1;
      pk.gain.value = B.cab * 5;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 5500 - B.cab * 2000;
      lp.Q.value = 0.5;
      out = out.connect(pk).connect(lp);
    }
    const g = ctx.createGain();
    const lvl = vel * B.gain * 0.24;
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(lvl, t + B.attack);
    // A modelled string dies away by itself: the envelope only shapes it a little.
    g.gain.setTargetAtTime(lvl * (B.ks ? Math.min(1, B.sustain + 0.45) : B.sustain), t + B.attack, B.decay / 3);
    g.gain.setTargetAtTime(0.0001, t + len, B.release / 3);
    out.connect(g);
    if (B.sub > 0) {
      // Clean, mono weight underneath.
      const s = ctx.createOscillator();
      pitch(s.frequency, 2 ** (B.subOct ?? 0));
      const sg = ctx.createGain();
      sg.gain.value = B.sub * 0.6;
      s.connect(sg).connect(g);
      nodes.push(s);
    }
    if (B.click) {
      // A finger or pick on the string: a tiny burst of filtered noise.
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = B.click;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(lvl * 1.2, t);
      cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      src.connect(bp).connect(cg);
      this.send(cg, 0.12, false);
      src.start(t, Math.random() * 0.8, 0.04);
    }
    if ((this.p.sub ?? 0) > 0) {
      // Sub: a clean sine an octave down (at the note itself when it's already deep).
      const s = ctx.createOscillator();
      pitch(s.frequency, f > 70 ? 0.5 : 1);
      const sg = ctx.createGain();
      sg.gain.value = (this.p.sub ?? 0) * 0.9;
      s.connect(sg).connect(g);
      nodes.push(s);
    }
    g.connect(this.bassDuck);
    for (const nd of nodes) {
      // Each oscillator starts somewhere in its cycle, not always at zero.
      nd.start(nd instanceof OscillatorNode ? t - Math.random() / f : t);
      nd.stop(end);
    }
    nodes[0].onended = () => {
      g.disconnect();
      mix.disconnect();
    };
  }

  // A pitched body that drops and dies away: kicks and toms.
  private body(when: number, f0: number, f1: number, drop: number, decay: number, amp: number, type: OscillatorType = 'sine', wet = 0.1) {
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    // Humanise: no two hits quite alike (pitch, length).
    const hum = this.p.human ?? 0;
    if (hum > 0) {
      const p = 1 + (Math.random() - 0.5) * 0.05 * hum;
      f0 *= p;
      f1 *= p;
      decay *= 1 + (Math.random() - 0.5) * 0.2 * hum;
    }
    const r = this.hitRow;
    if (r) {
      // A harder hit starts higher and rings a little longer; a ghost note is duller.
      const v = this.hitVel;
      f0 *= 1 + 0.1 * (v - 1);
      decay *= 1 + 0.15 * (v - 1);
      // Kit shape.
      const [kt, kl, st, , hl, room] = this.p.kitShape ?? KIT_FLAT;
      if (r === 'k') {
        const p = 2 ** (kt * 0.5);
        f0 *= p;
        f1 *= p;
        decay *= 2 ** (kl * 1.3);
        drop *= 2 ** (kl * 0.5);
      } else if (r === 's' || r === 'c') {
        const p = 2 ** (st * 0.5);
        f0 *= p;
        f1 *= p;
      } else if (r === 'h' || r === 'o') decay *= 2 ** (hl * 1.2);
      wet = Math.min(1.5, wet * 2 ** (room * 1.6) + Math.max(0, room) * 0.05);
    }
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + drop);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g);
    this.send(g, wet, false);
    o.start(t);
    o.stop(t + decay + 0.05);
    o.onended = () => g.disconnect();
  }

  // Filtered noise with an envelope: snares, claps, hats, brushes, shakers.
  private hiss(when: number, type: BiquadFilterType, f: number, q: number, attack: number, decay: number, amp: number, pan = 0, wet = 0.2) {
    const ctx = this.ctx;
    const t = ctx.currentTime + when;
    // Humanise: no two hits quite alike (colour, length, level).
    const hum = this.p.human ?? 0;
    if (hum > 0) {
      f *= 1 + (Math.random() - 0.5) * 0.16 * hum;
      decay *= 1 + (Math.random() - 0.5) * 0.25 * hum;
      amp *= 1 + (Math.random() - 0.5) * 0.2 * hum;
    }
    const r = this.hitRow;
    if (r) {
      // A harder hit is brighter and fuller and rings longer; a ghost note is a soft, dull tap.
      const v = this.hitVel;
      f *= 1 + (type === 'highpass' ? 0.3 : 0.4) * (v - 1);
      decay *= 1 + 0.2 * (v - 1);
      // Kit shape.
      const [, , st, snap, hl, room] = this.p.kitShape ?? KIT_FLAT;
      if (r === 's' || r === 'c') {
        f *= 2 ** (st * 0.3);
        amp *= 2 ** (snap * 0.8);
        decay *= 2 ** (snap * 0.6);
      } else if (r === 'h' || r === 'o') {
        decay *= 2 ** (hl * 1.2);
        f *= 2 ** (hl * 0.4);
      }
      wet = Math.min(1.5, wet * 2 ** (room * 1.6) + Math.max(0, room) * 0.05);
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const fl = ctx.createBiquadFilter();
    fl.type = type;
    fl.frequency.value = f;
    fl.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    const pn = ctx.createStereoPanner();
    pn.pan.value = pan;
    // A soft hit loses its top: a stick barely touching the head or the hats.
    const soft = r && this.hitVel < 0.95 ? ctx.createBiquadFilter() : null;
    if (soft) {
      soft.type = 'lowpass';
      soft.frequency.value = 2500 + 17500 * this.hitVel ** 1.5;
      soft.Q.value = 0.5;
      src.connect(fl).connect(soft).connect(g).connect(pn);
    } else src.connect(fl).connect(g).connect(pn);
    this.send(pn, wet, false);
    // Hat choke: a closed hat stops an open one, as on a real pair of hats.
    if (r === 'o') this.openHat = { g, t, end: t + attack + decay };
    else if (r === 'h' && this.openHat) {
      const o = this.openHat;
      if (t > o.t && t < o.end && 'cancelAndHoldAtTime' in o.g.gain) {
        o.g.gain.cancelAndHoldAtTime(t);
        o.g.gain.setTargetAtTime(0.0001, t, 0.012);
      }
      if (t > o.t) this.openHat = null;
    }
    src.start(t, Math.random() * 0.7, attack + decay + 0.02);
    src.onended = () => pn.disconnect();
  }

  // Kits from drums.ts: one pitched body, with the kit's pitch jitter.
  private kitBody(b: Body, k: number, when: number, wet: number, tune = 1) {
    const K = KITS[this.p.kit] ?? KITS.soft;
    const j = tune * (K.jit ? 1 + (Math.random() - 0.5) * K.jit : 1);
    this.body(when, b[0] * j, b[1] * j, b[2], b[3], b[4] * k, b[5] ?? 'sine', wet);
  }

  private kick(k: number, when: number) {
    // Late in a build the kick drops out, so the drop hits harder.
    if (this.buildU > this.bs.out && !this.rolling) return;
    this.log('drums', k, 0.02, 0.25, when);
    this.drumEv('kick', k, when);
    if (!this.audible('drums')) return;
    this.pump(when, k);
    this.sidechain(when, k);
    this.lowKick(when, k);
    const K = KITS[this.p.kit];
    if (K?.kick) {
      this.kitBody(K.kick.body, k, when, K.wet * 0.3);
      if (K.kick.sub) this.kitBody(K.kick.sub, k, when, 0);
      if (K.kick.click) this.hiss(when, 'highpass', 3000, 0.7, 0.001, 0.01, K.kick.click * k, 0, 0);
      return;
    }
    switch (this.p.kit) {
      case '808': return this.body(when, 120, 46, 0.06, 0.9, 0.8 * k);
      case 'punchy':
        this.hiss(when, 'highpass', 3000, 0.7, 0.001, 0.012, 0.3 * k, 0, 0);
        return this.body(when, 190, 50, 0.05, 0.28, 0.8 * k);
      case 'brush': return this.body(when, 95, 55, 0.08, 0.3, 0.6 * k);
      case 'hand': return this.body(when, 120, 92, 0.1, 0.42, 0.6 * k, 'sine', 0.25); // low tom
      default: return this.body(when, 150, 45, 0.12, 0.35, 0.75 * k);
    }
  }

  // Low end and Kick punch: a deep sine thump under the kit's own kick, a little
  // driven so phone speakers carry it, and the bass and pad duck out of its way.
  private lowKick(when: number, k: number) {
    const low = this.p.lowEnd ?? 0;
    const x = Math.min(1, (this.p.kickPunch ?? 0) + low * 0.6);
    if (x > 0) {
      const ctx = this.ctx;
      const t = ctx.currentTime + when;
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(46, t + 0.06 + x * 0.04);
      const g = ctx.createGain();
      const dec = 0.22 + x * 0.35;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.55 * x * k, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dec);
      if (!this.thumpShaper) {
        this.thumpShaper = ctx.createWaveShaper();
        this.thumpShaper.curve = satCurve(2.5);
        this.thumpShaper.connect(this.dry);
      }
      o.connect(g).connect(this.thumpShaper);
      o.start(t);
      o.stop(t + dec + 0.05);
      o.onended = () => g.disconnect();
    }
    if (low > 0) {
      // Duck the bass, and the pad unless Pump already does.
      const beat = 60 / Math.max(40, this.bpmNow);
      const t = this.ctx.currentTime + when;
      const g = this.bassDuck.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(1 - low * 0.55 * Math.min(1, k), t + 0.01);
      g.setTargetAtTime(1, t + 0.03, beat * 0.18);
      this.pump(when, k, low * 0.5);
    }
  }

  private snare(k: number, when: number) {
    this.log('drums', k, 0.12, 0.25, when);
    this.drumEv('snare', k, when);
    if (!this.audible('drums')) return;
    const K = KITS[this.p.kit];
    if (K?.snare) {
      if (K.snare.body) this.kitBody(K.snare.body, k, when, K.wet * 0.8);
      const [ty, f, q, a, d, amp] = K.snare.noise;
      return this.hiss(when, ty, f, q, a, d, amp * k, 0, K.wet);
    }
    switch (this.p.kit) {
      case '808': // a clap: three quick bursts and a tail
        for (let j = 0; j < 3; j++) this.hiss(when + j * 0.011, 'bandpass', 1400, 1.2, 0.001, 0.02, 0.4 * k, 0, 0.3);
        return this.hiss(when + 0.03, 'bandpass', 1300, 1, 0.002, 0.18, 0.3 * k, 0, 0.4);
      case 'punchy':
        this.body(when, 260, 190, 0.05, 0.12, 0.35 * k, 'triangle', 0.2);
        return this.hiss(when, 'highpass', 1800, 0.7, 0.001, 0.16, 0.45 * k, 0, 0.3);
      case 'brush': return this.hiss(when, 'bandpass', 3200, 0.6, 0.035, 0.22, 0.4 * k, -0.2, 0.3); // a swish
      case 'hand': // rim / clave
        this.body(when, 1800, 1700, 0.02, 0.06, 0.25 * k, 'sine', 0.3);
        return this.hiss(when, 'highpass', 4000, 0.7, 0.001, 0.01, 0.15 * k, 0, 0.1);
      default:
        this.body(when, 220, 160, 0.08, 0.1, 0.3 * k, 'triangle', 0.35);
        return this.hiss(when, 'highpass', 1200, 0.7, 0.003, 0.2, 0.35 * k, 0, 0.35);
    }
  }

  private hat(k: number, when: number, open: boolean) {
    this.log('drums', k * 0.6, open ? 0.24 : 0.22, 0.1, when);
    this.drumEv('hat', k, when);
    if (!this.audible('drums')) return;
    const K = KITS[this.p.kit];
    if (K?.hat) {
      const H = K.hat;
      const d = open ? H.open : H.closed;
      const j = K.jit ? 1 + (Math.random() - 0.5) * K.jit : 1;
      const pa = this.polAmt;
      if (pa) this.hatSide = -this.hatSide;
      this.hiss(when, H.type, H.f * j, H.q, 0.001, d, H.amp * k, pa ? this.hatSide * (0.3 + 0.4 * pa) : 0.3, K.wet * 0.4);
      if (H.ping) {
        // Metal: two square tones that don't agree.
        this.body(when, 3310, 3300, 0.01, d * 0.8, 0.025 * H.ping * k, 'square', 0.05);
        this.body(when, 5170, 5160, 0.01, d * 0.6, 0.02 * H.ping * k, 'square', 0.05);
      }
      return;
    }
    switch (this.p.kit) {
      case '808': return this.hiss(when, 'highpass', 8500, 0.7, 0.001, open ? 0.35 : 0.035, 0.22 * k, 0.3, 0.1);
      case 'punchy': return this.hiss(when, 'bandpass', 10000, 1.5, 0.001, open ? 0.25 : 0.03, 0.3 * k, 0.3, 0.1);
      case 'brush': // a ride cymbal ping
        this.body(when, 3150, 3100, 0.1, open ? 0.9 : 0.5, 0.05 * k, 'sine', 0.4);
        return this.hiss(when, 'highpass', 7000, 0.7, 0.001, 0.25, 0.06 * k, 0.4, 0.3);
      case 'hand': return this.hiss(when, 'bandpass', 6500, 1, 0.012, open ? 0.15 : 0.06, 0.18 * k, 0.35, 0.1); // shaker
      default: return this.hiss(when, 'highpass', 7000, 0.7, 0.002, open ? 0.22 : 0.045, 0.22 * k, 0.3, 0.15);
    }
  }

  // The drums a beat adds: clap, rim, percussion, toms and a crash.
  private clap(k: number, when: number) {
    this.log('drums', k, 0.14, 0.2, when);
    this.drumEv('snare', k, when);
    if (!this.audible('drums')) return;
    const K = KITS[this.p.kit] ?? KITS.soft;
    const C = K.clap;
    for (let j = 0; j < C.n; j++) this.hiss(when + j * 0.011, 'bandpass', C.f, 1.2, 0.001, 0.018, C.amp * k * 1.1, 0, K.wet);
    this.hiss(when + C.n * 0.011, 'bandpass', C.f * 0.95, 1, 0.002, C.decay, C.amp * k * 0.85, 0, K.wet * 1.3);
  }

  private rim(k: number, when: number) {
    this.log('drums', k * 0.8, 0.16, 0.1, when);
    if (!this.audible('drums')) return;
    const K = KITS[this.p.kit] ?? KITS.soft;
    this.kitBody(K.rim, k, when, K.wet);
    this.hiss(when, 'highpass', 4000, 0.7, 0.001, 0.008, 0.12 * k, -0.15, K.wet * 0.5);
  }

  private perc(k: number, when: number) {
    this.log('drums', k * 0.8, 0.18, 0.15, when);
    if (!this.audible('drums')) return;
    const K = KITS[this.p.kit] ?? KITS.soft;
    for (const b of K.perc) this.kitBody(b, k, when, K.wet);
  }

  private tom(k: number, when: number, down = 0) {
    this.log('drums', k, 0.08 - down * 0.015, 0.25, when);
    if (!this.audible('drums')) return;
    const K = KITS[this.p.kit] ?? KITS.soft;
    this.kitBody(K.tom, k, when, K.wet, Math.pow(0.84, down));
  }

  private crash(k: number, when: number) {
    this.log('drums', k * 0.7, 0.3, 1, when);
    this.drumEv('crash', k, when);
    if (!this.audible('drums')) return;
    const K = KITS[this.p.kit] ?? KITS.soft;
    const [ty, f, q, a, d, amp] = K.crash;
    this.hiss(when, ty, f, q, a, d, amp * k, -0.25, K.wet + 0.2);
    this.hiss(when, 'bandpass', f * 0.7, 1.5, a, d * 0.5, amp * k * 0.5, 0.25, K.wet + 0.2);
  }

  // --- Beats from the library ---
  private beatIdx = 0;
  private arpI = 0;
  private beatSet = -1;
  private beatGenre = '';
  private beatBar = -1;
  /** A drop in the music asks for a new beat at the next bar. */
  private beatSwap = false;
  /** Which of the genre's beats is playing (it can move on by itself). */
  get beatPlaying() {
    return this.beatIdx;
  }
  /** This bar's beat move: the song section's, else the one the field asks for. */
  private beatMove(): BeatMove {
    const m = this.secMove?.beat ?? 'full';
    return m === 'full' && this.fieldMv ? this.fieldMv : m;
  }

  /** Once a bar, Field leads the song reads the field: a calm stretch thins the beat, a
   *  wild one fills it, a surge builds and drops; the scene's colour sets the
   *  key and its pace nudges the tempo. */
  private fieldBar(F: SoundFrame, D: number) {
    const e = this.energy;
    this.eBar += (e - this.eBar) * 0.4;
    this.eBarSlow += (this.eBar - this.eBarSlow) * 0.12;
    // Thin or fill, with room between the two so it doesn't flicker.
    const m = this.fieldMv;
    if (D < 0.25) this.fieldMv = null;
    else if (m === 'sparse') this.fieldMv = this.eBar > 0.12 ? null : m;
    else if (m === 'busy') this.fieldMv = this.eBar < 0.45 ? null : m;
    else this.fieldMv = this.eBar < 0.06 ? 'sparse' : this.eBar > 0.6 && D >= 0.5 ? 'busy' : null;
    // A surge (the field suddenly much busier than it has been): a short build
    // and a drop. Not within 16 bars of the last, nor while a song plays its form.
    if (D >= 0.7 && this.dropAt < 0 && this.songFrom < 0 && this.p.drums > 0 && this.beat - this.lastSurge > 64 && this.eBar - this.eBarSlow > 0.22) {
      this.lastSurge = this.beat;
      this.buildDrop(2);
    }
    // The key: the scene's colour round the circle of fifths. A new colour
    // has to hold for two bars before the key moves.
    const hue = F.hue ?? -1;
    const want = D >= 0.5 && hue >= 0 && this.p.chordMove !== 'song' ? (((Math.round(hue * 12) % 12) * 7) % 12 + 5) % 12 - 5 : 0;
    if (want !== this.keyWant) (this.keyWant = want), (this.keyBars = 0);
    else if (want !== this.keyShift && ++this.keyBars >= 2) this.keyShift = want;
  }

  /** The tempo: the setting, nudged by the field's pace above half Field leads the song
   *  (the Field style follows it outright), a few BPM a bar at most. */
  private fieldTempo(base: number, D: number) {
    const pace = Math.min(1, this.eBar * 1.8);
    const want = this.p.fieldSong ? 70 + 70 * pace : base * (1 + 0.12 * Math.max(0, D - 0.5) * (pace - 0.5));
    // A new Tempo setting (a new song) starts from it.
    if (!this.tempoNow || base !== this.tempoBase) this.tempoNow = this.tempoBase = base;
    const step = this.p.fieldSong ? 4 : 2;
    this.tempoNow = Math.round(this.tempoNow + Math.max(-step, Math.min(step, want - this.tempoNow)));
    if (!this.p.fieldSong && D <= 0.5) this.tempoNow = base;
  }

  private beatOf(P: SoundParams, tick: number, s: number) {
    if (P.groove) return { g: genreById(P.genre) ?? GENRES[0], beat: P.groove.beat, bar: Math.floor(tick / 16) };
    const g = P.genre ? genreById(P.genre) : undefined;
    if (!g) return null;
    if (P.genre !== this.beatGenre || P.beat !== this.beatSet) {
      this.beatGenre = P.genre;
      this.beatSet = P.beat;
      this.beatIdx = Math.max(0, Math.round(P.beat) || 0) % g.beats.length;
    }
    const bar = Math.floor(tick / 16);
    if (s === 0 && bar !== this.beatBar) {
      this.beatBar = bar;
      if (P.beatChange > 0 && g.beats.length > 1 && ((bar > 0 && bar % P.beatChange === 0) || this.beatSwap)) {
        this.beatIdx = (this.beatIdx + 1 + Math.floor(Math.random() * (g.beats.length - 1))) % g.beats.length;
      }
      this.beatSwap = false;
    }
    return { g, beat: g.beats[this.beatIdx] ?? g.beats[0], bar };
  }

  private beatDrums(P: SoundParams, B: NonNullable<ReturnType<ParticleSound['beatOf']>>, tick: number, s: number, sw: number, stepDur: number, k: number, e: number, onKick: boolean, ed: (row: number, nat: boolean) => boolean) {
    const V = P.vary;
    const hits = new Map<DrumRow, { v: number; n: number }>();
    const calm = P.follow * Math.max(0, 0.7 - e * 1.6);
    const lead = (P.lead ?? 0) > 0 ? Math.max(0, (P.follow - 0.5) * 2) : 0;
    const m2 = Math.max(1, this.gridMean * 2);
    const G = this.grid;
    const crowd = (r: DrumRow) => (r === 'k' ? G[6] + G[7] : r === 's' || r === 'c' || r === 'r' ? G[3] + G[4] : r === 'h' || r === 'o' ? G[0] + G[1] : (G[2] + G[5]) * 1) / m2;
    // Song mode: this section's beat move. Half-time reads the beat at half speed.
    const mv = this.beatMove();
    const half = mv === 'half';
    for (const r of DRUM_ROWS) {
      const row = B.beat[r];
      if (!row) continue;
      const i = (half ? tick >> 1 : tick) % row.length;
      let h = half && tick % 2 ? null : stepHit(row[i]);
      const anchor = (r === 'k' && i === 0) || ((r === 's' || r === 'c') && row[i] === 'X');
      // Variation: drop ghost notes and the odd hit, add ghosts and rolls.
      if (h) {
        if (h.v < 0.45 && Math.random() < V * 0.6) h = null;
        else if (!anchor && Math.random() < V * 0.12) h = null;
        else if ((r === 'h' || r === 's') && h.n === 1 && Math.random() < V * 0.1) h = { v: 0.55, n: Math.random() < 0.5 ? 2 : 3 };
      } else if (V > 0) {
        const q = Math.random();
        if (r === 'h' && q < V * 0.15) h = { v: 0.35, n: 1 };
        else if (r === 's' && q < V * 0.06) h = { v: 0.3, n: 1 };
        else if (r === 'k' && s % 2 === 0 && q < V * 0.05) h = { v: 0.6, n: 1 };
      }
      // Follow the field: calm thins out the soft hits, busy adds hats.
      if (h && !anchor && h.v < calm) h = null;
      if (!h && r === 'h' && P.follow > 0 && e > 0.5 && Math.random() < P.follow * (e - 0.5) * 0.8) h = { v: 0.4, n: 1 };
      // Past half, the field plays the drummer's hands too: the crowd in this
      // step's column sets how hard each drum lands (low: kick, middle: snare,
      // high: hats), an empty column drops the soft hits, a thick one adds some.
      if (lead > 0) {
        const c = crowd(r);
        if (h) {
          if (!anchor && c < 0.2 && Math.random() < lead * 0.7) h = null;
          else h = { v: h.v * (1 + lead * 0.7 * (Math.min(2, c) - 1)), n: h.n };
        } else if ((r === 'h' || r === 'p' || r === 'r') && c > 1.8 && s % 2 === 0 && Math.random() < lead * 0.3) h = { v: 0.35, n: 1 };
      }
      if (h) hits.set(r, h);
    }
    this.moveHits(mv, hits, s);
    // A fill at the end of every few bars, in the genre's way.
    let down = 0;
    const from = V > 0.6 ? 8 : 12;
    if (P.fills > 0 && B.bar % P.fills === P.fills - 1 && s >= from) {
      const f = (s - from) / (16 - from);
      switch (B.g.fill) {
        case 'roll':
          hits.delete('h');
          hits.delete('o');
          hits.set('s', { v: 0.35 + 0.6 * f, n: s === 15 ? 2 : 1 });
          break;
        case 'toms':
          hits.delete('h');
          down = Math.min(3, Math.floor(f * 4));
          if (s % 2 === 0 || V > 0.4) hits.set('t', { v: 0.7 + 0.3 * f, n: 1 });
          if (s === 15) hits.set('s', { v: 0.9, n: 1 });
          break;
        case 'hats':
          hits.set('h', { v: 0.5 + 0.3 * f, n: [2, 3, 4, 3][s % 4] });
          break;
        case 'glitch':
          for (const r of ['k', 's', 'h'] as DrumRow[]) if (Math.random() < 0.45) hits.set(r, { v: 0.5 + Math.random() * 0.4, n: 2 + ((Math.random() * 3) | 0) });
          break;
        case 'drop':
          if (s >= 14) {
            hits.clear();
            if (s === 15) hits.set('s', { v: 0.9, n: 1 });
          }
          break;
      }
    }
    if (s === 0 && P.fills > 0 && B.bar > 0 && B.bar % P.fills === 0) hits.set('y', { v: 0.7, n: 1 });
    // Humanise: soft ghost snares between the beats, accents on the beat, and
    // everything but the kick a touch late now and then.
    const hum = P.human ?? 0;
    const loose = hum * Math.min(1, 0.45 + e * 1.1);
    if (loose > 0 && s % 2 === 1 && !hits.has('s') && !hits.has('c') && Math.random() < loose * 0.08) hits.set('s', { v: 0.22, n: 1 });
    const accent = hum > 0 ? 1 - hum * 0.9 * (s % 4 === 0 ? 0 : s % 2 === 0 ? 0.12 : 0.26) : 1;
    // Beat grid edits still win: '+' adds, '-' silences (kick, snare or clap, hats).
    const edit = (row: number, rs: DrumRow[]) => {
      const has = rs.some((r) => hits.has(r));
      const on = ed(row, has);
      if (!on) for (const r of rs) hits.delete(r);
      else if (!has) hits.set(rs[0], { v: 0.8, n: 1 });
    };
    edit(0, ['k']);
    edit(1, ['s', 'c']);
    edit(2, ['h', 'o']);
    if (onKick) hits.delete('k');
    for (const [r, h] of hits) {
      if (r === 'k') this.gridNow[s] = 1;
      else if (r === 's' || r === 'c') this.gridNow[16 + s] = 1;
      else if (r === 'h' || r === 'o') this.gridNow[32 + s] = 1;
      const gap = stepDur / h.n;
      const late = loose > 0 && r !== 'k' ? Math.random() * 0.012 * loose : 0;
      for (let j = 0; j < h.n; j++) this.hit(r, k * accent * ROW_GAIN[r] * h.v * (h.n > 1 ? 0.55 + (0.45 * (j + 1)) / h.n : 1), sw + j * gap + late, down);
    }
  }

  /** Live drums: the groove's hits that fall in this sixteenth, at their own
   *  time and loudness (pulled toward the grid and evened out as asked). */
  private liveDrums(P: SoundParams, Gr: import('./grooves.ts').Groove, tick: number, s: number, stepDur: number, k: number, ed: (row: number, nat: boolean) => boolean) {
    // Fills: every so many bars, the last bar is one of the drummers' fills
    // (a different one each time), and the next bar opens with a crash.
    const bar = Math.floor(tick / 16);
    const fl = P.fills > 0 && Gr.fills.length ? P.fills : 0;
    const inFill = fl > 0 && bar % fl === fl - 1;
    const G = inFill ? Gr.fills[Math.floor(bar / fl) % Gr.fills.length] : Gr;
    if (fl > 0 && s === 0 && bar > 0 && bar % fl === 0) this.hit('y', k * ROW_GAIN.y * 0.7, 0);
    const loop = inFill ? 16 : Gr.bars * 16;
    const i0 = tick % loop;
    const from = i0 / 4, to = (i0 + 1) / 4;
    const tight = P.grooveTight ?? 0, dyn = P.grooveDyn ?? 1;
    // First hit at or after this step (the hits are sorted by time).
    let lo = 0, hi = G.pos.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (G.pos[m] < from) lo = m + 1;
      else hi = m;
    }
    const rowOf = (r: DrumRow) => (r === 'k' ? 0 : r === 's' || r === 'c' || r === 'r' ? 1 : r === 'h' || r === 'o' ? 2 : -1);
    const has = [false, false, false];
    for (let i = lo; i < G.pos.length && G.pos[i] < to; i++) {
      const r = G.row[i];
      const gr = rowOf(r);
      if (gr >= 0) has[gr] = true;
      if (gr >= 0 && !ed(gr, true)) continue;
      // Onto the grid: the drummer's pocket taken out (see grooves.ts).
      const p = G.pos[i] - G.lead;
      const q = Math.round(p * 4) / 4;
      const at = Math.max(0, (p + (q - p) * tight - from) * 4 * stepDur);
      const v = G.vel[i] * dyn + 0.7 * (1 - dyn);
      if (gr >= 0) this.gridNow[gr * 16 + s] = 1;
      this.hit(r, k * ROW_GAIN[r] * (0.2 + v * 0.95), at, G.down[i]);
    }
    // Beat grid edits: '+' adds a hit where the drummer played none.
    (['k', 's', 'h'] as DrumRow[]).forEach((r, gr) => {
      if (!has[gr] && ed(gr, false)) {
        this.gridNow[gr * 16 + s] = 1;
        this.hit(r, k * ROW_GAIN[r] * 0.8, 0);
      }
    });
  }

  /** A section's beat move on this step's hits: thinner, hats only, or busier. */
  private moveHits(mv: BeatMove, hits: Map<DrumRow, { v: number; n: number }>, s: number) {
    if (mv === 'sparse') {
      for (const r of [...hits.keys()]) {
        const keep = (r === 'k' && s % 8 === 0) || ((r === 's' || r === 'c') && s % 8 === 4) || (r === 'h' && s % 4 === 2) || r === 'y';
        if (!keep) hits.delete(r);
      }
    } else if (mv === 'hats') {
      for (const r of ['k', 's', 'c', 't'] as DrumRow[]) hits.delete(r);
      if (s % 4 === 2 && !hits.has('h') && !hits.has('o')) hits.set('h', { v: 0.45, n: 1 });
    } else if (mv === 'busy') {
      if (!hits.has('h') && !hits.has('o')) hits.set(s % 4 === 2 && Math.random() < 0.4 ? 'o' : 'h', { v: s % 2 ? 0.3 : 0.45, n: 1 });
      if (s === 14 && !hits.has('k') && Math.random() < 0.5) hits.set('k', { v: 0.6, n: 1 });
      if (s % 4 === 3 && !hits.has('s') && Math.random() < 0.2) hits.set('s', { v: 0.3, n: 1 });
    }
  }

  private hit(r: DrumRow, k: number, when: number, down = 0) {
    // How hard, against a full-strength hit on this row at this level (1: as
    // before; a full hit sounds exactly as the kit always did).
    this.hitVel = Math.max(0.2, Math.min(1.3, k / Math.max(0.02, this.drumK * ROW_GAIN[r])));
    this.hitRow = r;
    try {
      this.hitNow(r, k, when, down);
    } finally {
      this.hitRow = null;
    }
  }
  private hitNow(r: DrumRow, k: number, when: number, down: number) {
    switch (r) {
      case 'k': return this.kick(k, when);
      case 's': return this.snare(k, when);
      case 'c': return this.clap(k, when);
      case 'h': return this.hat(k, when, false);
      case 'o': return this.hat(k, when, true);
      case 'r': return this.rim(k, when);
      case 'p': return this.perc(k, when);
      case 't': return this.tom(k, when, down);
      case 'y': return this.crash(k, when);
    }
  }

  // --- Build and drop, and Song mode ---------------------------------------------
  // A build: the next few bars filter up from the bass, a noise riser climbs,
  // the snare rolls faster and faster, the kick and bass drop out; then on the
  // downbeat the drop lands (crash, a deep boom, everything back at once).
  private buildFrom = -1; // beat the build started (-1: none)
  private dropAt = -1; // the downbeat it lands on
  private dropNow = false;
  private buildHp: BiquadFilterNode | null = null;
  private buildLp: BiquadFilterNode | null = null;
  private buildGate: GainNode | null = null;
  private bs: BuildStyle = BUILD_STYLES.edm;
  private rollTom = 0;
  private rolling = false;
  private riser: { src: AudioBufferSourceNode; g: GainNode } | null = null;
  /** Start a build that drops after `bars` whole bars. */
  buildDrop(bars = 4, at = -1) {
    if (this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    this.buildFrom = this.beat;
    this.dropAt = at >= 0 ? at : (Math.floor(this.beat / 4) + 1 + Math.max(1, bars - 1)) * 4;
    const secs = Math.max(0.5, ((this.dropAt - this.beat) * 60) / Math.max(40, this.bpmNow));
    const beat = 60 / Math.max(40, this.bpmNow);
    const bs = (this.bs = buildStyleFor(this.p.genre, this.p.drums > 0));
    this.rollTom = 0;
    if (!this.buildHp) {
      this.buildHp = ctx.createBiquadFilter();
      this.buildHp.type = 'highpass';
      this.buildHp.frequency.value = 20;
      this.buildLp = ctx.createBiquadFilter();
      this.buildLp.type = 'lowpass';
      this.buildLp.frequency.value = 20000;
      this.buildGate = ctx.createGain();
      this.buildHp.connect(this.buildLp).connect(this.buildGate);
      this.splice(this.buildHp, this.buildGate);
    }
    const f = this.buildHp.frequency;
    f.cancelScheduledValues(t);
    f.setValueAtTime(Math.max(20, f.value), t);
    if (bs.hp) f.exponentialRampToValueAtTime(bs.hp, t + secs);
    // Low-pass: muffle over a beat, then open up to the drop.
    const lf = this.buildLp!.frequency;
    lf.cancelScheduledValues(t);
    lf.setValueAtTime(Math.max(30, lf.value), t);
    if (bs.lp) {
      lf.exponentialRampToValueAtTime(bs.lp, t + Math.min(beat, secs * 0.3));
      lf.exponentialRampToValueAtTime(16000, t + secs);
    }
    // The gap: silence for the last beat (or half) before the drop.
    const gg = this.buildGate!.gain;
    gg.cancelScheduledValues(t);
    gg.setValueAtTime(1, t);
    if (bs.gap) {
      gg.setValueAtTime(1, t + secs - bs.gap * beat);
      gg.linearRampToValueAtTime(0, t + secs - bs.gap * beat + 0.02);
      gg.setValueAtTime(0, t + secs - 0.005);
      gg.linearRampToValueAtTime(1, t + secs);
    }
    if (bs.rev) {
      // A reverse cymbal: bright noise swelling over the last beat, cut dead on the drop.
      const n = ctx.createBufferSource();
      n.buffer = this.noise;
      n.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5000;
      const rg = ctx.createGain();
      const from = t + Math.max(0, secs - beat * 2);
      rg.gain.setValueAtTime(0.0001, from);
      rg.gain.exponentialRampToValueAtTime(0.16, t + secs - 0.01);
      rg.gain.linearRampToValueAtTime(0, t + secs);
      n.connect(hp).connect(rg);
      this.send(rg, 0.5);
      n.start(from);
      n.stop(t + secs + 0.02);
      n.onended = () => rg.disconnect();
    }
    this.riser?.src.stop();
    this.riser = null;
    if (!bs.riser) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 3;
    bp.frequency.setValueAtTime(250, t);
    bp.frequency.exponentialRampToValueAtTime(7000, t + secs);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22 * bs.riser, t + secs);
    src.connect(bp).connect(g);
    // Straight to the compressor: the build's high-pass doesn't thin the riser.
    g.connect(this.comp);
    src.start(t);
    this.riser = { src, g };
  }
  /** 0 … 1 through a build, -1 when none is on. */
  get buildU() {
    if (this.dropAt < 0) return -1;
    return Math.max(0, Math.min(1, (this.beat - this.buildFrom) / Math.max(0.01, this.dropAt - this.buildFrom)));
  }
  /** True once, on the frame a drop lands. */
  takeDrop() {
    const d = this.dropNow;
    this.dropNow = false;
    return d;
  }
  cancelBuild() {
    if (this.dropAt < 0) return;
    this.dropAt = -1;
    this.buildFrom = -1;
    this.endBuild(this.ctx.currentTime);
  }
  private endBuild(t: number) {
    if (this.buildHp) {
      this.buildHp.frequency.cancelScheduledValues(t);
      this.buildHp.frequency.setTargetAtTime(20, t, 0.03);
      this.buildLp!.frequency.cancelScheduledValues(t);
      this.buildLp!.frequency.setTargetAtTime(20000, t, 0.03);
      this.buildGate!.gain.cancelScheduledValues(t);
      this.buildGate!.gain.setTargetAtTime(1, t, 0.005);
    }
    if (this.riser) {
      const r = this.riser;
      r.g.gain.cancelScheduledValues(t);
      r.g.gain.setTargetAtTime(0.0001, t, 0.05);
      r.src.stop(t + 0.4);
      r.src.onended = () => r.g.disconnect();
      this.riser = null;
    }
  }
  private drop(t: number) {
    this.dropAt = -1;
    this.buildFrom = -1;
    this.endBuild(t);
    this.dropNow = true;
    this.cur = 'drums';
    const bs = this.bs;
    if (this.p.drums > 0) {
      if (bs.crash) this.crash(1, 0);
      this.hit('k', 1, 0);
    }
    this.padSwell = 1;
    this.beatSwap = true;
    if (!bs.boom) return;
    // The boom: a deep sine falling away under everything.
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(32, t + 1.4);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.85 * bs.boom, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
    o.connect(g).connect(this.comp);
    o.start(t);
    o.stop(t + 1.9);
    o.onended = () => g.disconnect();
  }

  // Song mode: the sound plays a whole song in sections, on a loop. Each
  // section sets how loud the layers are; Build sections end in a drop.
  private songFrom = -1;
  private songIdx = -1;
  private form: SongSection[] = SONGS.classic.form;
  private formId = 'classic';
  private loopN = 0;
  /** The arrangement playing (the strip on the Song card draws it). */
  get songForm() {
    return this.form;
  }
  /** Pick the arrangement. While a song plays, the new one starts from its top on the next bar. */
  setForm(id: string) {
    if (id === this.formId && this.form.length) return;
    this.formId = id;
    this.form = this.fit(id === 'shuffle' ? randomForm() : (SONGS[id] ?? SONGS.classic).form);
    this.nextForm = null;
    if (this.songFrom >= 0) {
      // Back to the song's own beat and no build, then the new form from the top.
      if (this.swapFrom >= 0) this.beatIdx = this.swapFrom;
      this.swapFrom = -1;
      this.secMove = null;
      this.cancelBuild();
      this.songFrom = (Math.floor(this.beat / 4) + 1) * 4;
      this.songIdx = -1;
      this.loopN = 0;
    }
  }
  private nextForm: SongSection[] | null = null;
  /** Song variation, 0 to 1: 0 keeps every section's beat and look as set. */
  songVary = 0.5;
  /** This section's moves (null before the song has entered one). */
  secMove: { beat: BeatMove; pic: PicMove } | null = null;
  // Last loop's picks, by section, and the sections kept as they are.
  private lastMoves: ({ beat: BeatMove; pic: PicMove } | undefined)[] = [];
  private locked = new Set<number>();
  private movesOf: SongSection[] | null = null;
  private swapFrom = -1;
  /** Keep the playing section's moves on later loops (or let them roll again). */
  lockSection(i: number, on: boolean) {
    if (on) this.locked.add(i);
    else this.locked.delete(i);
  }
  sectionLocked(i: number) {
    return this.locked.has(i);
  }
  private enterSection(i: number) {
    if (this.movesOf !== this.form) {
      this.movesOf = this.form;
      this.lastMoves = [];
      this.locked.clear();
    }
    const S = this.form[i];
    const role = ROLE[S.name];
    const last = this.lastMoves[i];
    const prev = this.secMove;
    let mv: { beat: BeatMove; pic: PicMove };
    if (last && this.locked.has(i)) mv = last;
    else {
      // A calm field leans sparse, a wild one busy.
      const lean = Math.max(-1, Math.min(1, (this.energy - 0.3) * 2.5));
      // A drop is at least as full as what came before; when the beat can't
      // get any bigger, the picture has to.
      const peak = role === 'peak' && prev;
      const beat = rollMove(BEAT_MOVES[role], 'full', BEAT_FULL, this.songVary, lean, last?.beat, peak ? BEAT_FULL[prev.beat] : 0);
      const beatUp = peak && BEAT_FULL[beat] > BEAT_FULL[prev.beat] + 0.01;
      const pic = rollMove(PIC_MOVES[role], 'same', PIC_FULL, this.songVary, lean, last?.pic, peak && !beatUp ? Math.min(0.9, PIC_FULL[prev.pic] + 0.1) : 0);
      mv = { beat, pic };
    }
    this.lastMoves[i] = mv;
    this.secMove = mv;
    // A new beat from the genre for this section; the old one comes back after.
    const g = this.beatGenre ? genreById(this.beatGenre) : undefined;
    if (mv.beat === 'swap' && g && g.beats.length > 1) {
      if (this.swapFrom < 0) this.swapFrom = this.beatIdx;
      this.beatIdx = (this.swapFrom + 1 + Math.floor(Math.random() * (g.beats.length - 1))) % g.beats.length;
    } else if (this.swapFrom >= 0) {
      if (g) this.beatIdx = this.swapFrom % g.beats.length;
      this.swapFrom = -1;
    }
  }
  song(on: boolean) {
    if (on && this.nextForm) (this.form = this.fit(this.nextForm)), (this.nextForm = null);
    if (!on) {
      if (this.swapFrom >= 0) this.beatIdx = this.swapFrom;
      this.swapFrom = -1;
      this.secMove = null;
      this.songFrom = -1;
      this.songIdx = -1;
      this.cancelBuild();
      return;
    }
    // Starts on the next bar.
    this.songFrom = (Math.floor(this.beat / 4) + 1) * 4;
    this.songIdx = -1;
    this.loopN = 0;
    this.form = this.fit(this.formId === 'shuffle' ? randomForm() : (SONGS[this.formId] ?? SONGS.classic).form);
  }
  private fit(f: SongSection[]) {
    return fitBuilds(f, this.p.genre, this.p.drums > 0);
  }
  get songOn() {
    return this.songFrom >= 0;
  }
  /** Where the song is: the section, and the bar in it. */
  songNow() {
    if (this.songFrom < 0) return null;
    const F = this.form;
    const total = F.reduce((a, x) => a + x.bars, 0);
    const all = Math.max(0, (this.beat - this.songFrom) / 4);
    let bar = Math.floor(all) % total;
    const at = (all % total) / total;
    for (let i = 0; i < F.length; i++) {
      if (bar < F[i].bars) return { i, name: F[i].name, bar, bars: F[i].bars, drop: F[i].name === 'Drop' || F[i].name === 'Chorus', at, loop: Math.floor(all / total) };
      bar -= F[i].bars;
    }
    return null;
  }
  private songMix(P: SoundParams): SoundParams {
    const now = this.songNow();
    if (!now) return P;
    const sec = this.form[now.i];
    // Fade in from the section before over its first bar.
    const prev = this.form[(now.i + this.form.length - 1) % this.form.length].mix;
    const into = (((this.beat - this.songFrom) / 4) % 1 + 1) % 1;
    const k = (key: keyof SongMix) => (now.bar === 0 && !sec.hard ? prev[key] + (sec.mix[key] - prev[key]) * into : sec.mix[key]);
    return { ...P, drums: P.drums * k('drums'), bass: P.bass * k('bass'), seq: P.seq * k('seq'), pad: P.pad * k('pad'), strings: P.strings * k('strings') };
  }

  /** The engines cost more than Classic: if the audio keeps falling behind, go back to Classic. */
  private watchLoad(t: number, now: number) {
    const under = (this.ctx as unknown as { playbackStats?: { underrunDuration?: number } }).playbackStats?.underrunDuration ?? 0;
    const a = this.loadAt;
    if (!a) {
      this.loadAt = [t, now, under];
      return;
    }
    const wall = (now - a[1]) / 1000;
    if (wall < 2) return;
    this.loadAt = [t, now, under];
    // A long gap is a hidden tab or a paused page, not load.
    if (wall > 4) return;
    const behind = (t - a[0]) / wall < 0.9 || under - a[2] > 0.04;
    this.loadStrikes = behind ? this.loadStrikes + 1 : Math.max(0, this.loadStrikes - 1);
    if (this.loadStrikes >= 3) {
      this.engineFellBack = true;
      this.loadAt = null;
      this.loadStrikes = 0;
      this.onFellBack?.();
    }
  }

  frame(F: SoundFrame) {
    // Song mode: this section's mix of the layers.
    const P = this.songFrom >= 0 ? this.songMix(this.p) : this.p;
    if (this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime;
    const now = performance.now();
    this.levelTick(Math.min(0.1, F.dt), t);
    if (this.engine !== 'classic') this.watchLoad(t, now);
    else this.loadAt = null;
    this.tokens = Math.min(NOTE_RATE, this.tokens + F.dt * NOTE_RATE);
    const { w, h } = F;
    // With music: leave room for the kick (notes duck under it).
    const fit = F.musicOn && P.music !== 'free';
    const room = fit ? 1 - Math.min(1, F.pulse * 1.3) : 1;
    const onKick = fit && F.pulse > 0.55;
    this.energy += (F.speed - this.energy) * Math.min(1, F.dt * 1.5);
    // Granular: sparse grains in a calm, thin field; a dense swarm in a busy one.
    this.grainDensity = Math.round(15 + 70 * Math.min(1, this.energy * 1.4) + 25 * Math.min(1, F.n / 6000));
    // Field drive: count sets density, speed pushes the filter, hats and
    // echo, clumping moves the voicing. At 0 none of it; speed only pushes
    // past the middle (0.5).
    const D = P.field;
    this.spreadS += (F.spread - this.spreadS) * Math.min(1, F.dt);
    const dens = Math.max(-1, Math.min(1, Math.log2(Math.max(1, F.n) / 1500) / 3));
    this.lenK = Math.pow(2, 0.8 * D * dens);
    const busyK = Math.pow(2, 1.4 * D * dens);
    const tilt = D * ((1 - this.spreadS) * 2.4 - 1.2);
    if (this.voicing === 0) this.voicing = tilt > 0.3 ? 1 : tilt < -0.3 ? -1 : 0;
    else if (this.voicing > 0 ? tilt < 0.12 : tilt > -0.12) this.voicing = 0;
    const drumE = (e: number) => Math.min(1, e * Math.max(0.4, 1 + 1.6 * (D - 0.5)));

    // Clock: the song's tempo when playing along, else the Tempo setting.
    const along = P.music === 'along' && F.musicOn && F.bpm > 40;
    // Field leads the song: once a bar the field arranges it (fieldBar, fieldTempo).
    const Ld = P.lead ?? 0;
    const bpm = along ? F.bpm : this.tempoNow && (P.fieldSong || Ld > 0.5) ? this.tempoNow : P.tempo;
    if (along) this.keyShift = 0;
    else if (Math.floor(this.beat / 4) !== this.fieldBarN) {
      this.fieldBarN = Math.floor(this.beat / 4);
      this.fieldBar(F, Ld);
      this.fieldTempo(P.tempo, Ld);
    }
    // Where the crowd sits, top to bottom (a small sample, smoothed).
    if (F.n > 0) {
      let hy = 0, hn = 0;
      for (let k = 0; k < 24; k++) {
        const i = (Math.random() * F.n) | 0;
        if (F.dead && F.dead[i]) continue;
        hy += 1 - F.py[i] / h;
        hn++;
      }
      if (hn) this.hiS += (hy / hn - this.hiS) * Math.min(1, F.dt * 0.8);
    }
    this.bpmNow = bpm;
    // Levels fall back between notes.
    const fall = Math.exp(-F.dt * 5);
    for (let k = 0; k < this.levels.length; k++) this.levels[k] *= fall;
    if (F.drop) this.beatSwap = true;
    const beats = F.dt * (bpm / 60);
    const before = this.beat;
    this.beat += beats;
    this.captureTick(before);
    // Song: entering a Build section starts the build that drops at its end.
    let sn = this.songNow();
    // A new loop: the next arrangement (a fresh one when it's Different every time).
    if (sn && sn.loop !== this.loopN) {
      this.loopN = sn.loop;
      // Every loop refits the builds (their length varies), Different every time a whole new form.
      this.nextForm ??= this.formId === 'shuffle' ? randomForm() : (SONGS[this.formId] ?? SONGS.classic).form;
      if (this.nextForm) {
        this.form = this.fit(this.nextForm);
        this.nextForm = null;
        this.songFrom = Math.round(this.beat / 4) * 4;
        this.loopN = 0;
        sn = this.songNow();
      }
    }
    if (sn && sn.i !== this.songIdx) {
      this.songIdx = sn.i;
      const S = this.form[sn.i];
      this.enterSection(sn.i);
      if (S.name === 'Build' && this.dropAt < 0) this.buildDrop(S.bars - sn.bar, this.beat + (S.bars - sn.bar) * 4 - ((this.beat - this.songFrom) % 4));
    }
    if (this.dropAt >= 0 && this.beat >= this.dropAt) this.drop(t);
    this.songLive = F.musicOn;
    this.depthOn = F.depthOn;
    this.steerChords(F, before, beats);
    const rootNow = this.chordRoot();
    if (rootNow !== this.lastRootLogged) {
      this.lastRootLogged = rootNow;
      this.cur = 'chords';
      this.log('chords', 1, rootNow, 0);
    }
    // Echo in time: a dotted eighth.
    if (this.echoDelay && P.echo > 0) {
      const d = Math.min(1.9, (60 / bpm) * 0.75);
      if (Math.abs(this.echoDelay.delayTime.value - d) > 0.002) {
        this.echoDelay.delayTime.setTargetAtTime(d, t, 0.2);
        this.echoDelay2?.delayTime.setTargetAtTime(d, t, 0.2);
      }
    }
    // Tremolo in time: eighth notes for the volume, one sway a bar for the pan.
    if (this.tremLfo && (P.trem ?? 0) > 0) {
      const f = P.tremMode === 'pan' ? bpm / 240 : bpm / 30;
      if (Math.abs(this.tremLfo.frequency.value - f) > 0.01) this.tremLfo.frequency.setTargetAtTime(f, t, 0.3);
    }
    // Tape stop on a burst, at most every couple of seconds.
    if ((P.tape ?? 0) > 0 && F.thump > 0.45 && t - this.lastTape > 2) {
      this.lastTape = t;
      this.tapeStop(Math.min(1, F.thump) * (P.tape ?? 0), t);
    }
    // Filter sweep: closed and dark when calm, opening as the field speeds up.
    const sweep = Math.max(P.sweep, (D - 0.5) * 0.9);
    if (sweep > 0) {
      const fE = 280 * Math.pow(45, Math.min(1, this.energy * 2.2 + (fit ? F.pulse * 0.25 : 0)));
      this.tone.frequency.setTargetAtTime(Math.exp(Math.log(20000) * (1 - sweep) + Math.log(fE) * sweep), t, 0.25);
      this.tone.Q.value = 0.7 + sweep * 3.5;
      this.swept = true;
    } else if (this.swept) {
      this.swept = false;
      this.tone.frequency.setTargetAtTime(20000, t, 0.25);
      this.tone.Q.value = 0.7;
    }
    // A fast field feeds the echo back longer.
    if (this.echoFb && P.echo > 0) {
      const fb = Math.min(0.85, 0.25 + P.echo * 0.35 + Math.max(0, D - 0.5) * this.energy * 0.6);
      if (Math.abs(fb - this.echoFbNow) > 0.01) {
        this.echoFbNow = fb;
        this.echoFb.gain.setTargetAtTime(fb, t, 0.2);
        this.echoFb2?.gain.setTargetAtTime(fb, t, 0.2);
      }
    }
    // Phrases and rests: a busier field plays longer and rests less.
    this.phraseLeft -= beats;
    if (this.phraseLeft <= 0) {
      this.phraseOn = !this.phraseOn;
      const e = this.energy;
      this.phraseLeft = this.phraseOn ? 4 + Math.round(e * 3) * 4 : Math.max(1, Math.round((1 - e) * 3)) * 2;
    }
    // Inside a rest, only the odd note gets through.
    const gate = () => !onKick && (this.phraseOn || Math.random() < 0.03);

    // Accents.
    if (P.accents > 0) {
      if (F.scene && P.accScene !== false) this.strum(P.accents);
      if (F.shape && P.accShape !== false) this.whoosh(P.accents);
      if (P.accBurst && F.thump > 0.45 && now - this.lastBoom > 400) {
        this.lastBoom = now;
        this.cur = 'accents';
        this.log('accents', Math.min(1, F.thump), 0.02, 0.5);
        if (this.audible('accents')) this.thump(Math.min(1, F.thump) * P.accents);
      }
      if (P.accBirth !== false && F.born > Math.max(24, F.n * 0.02) && now - this.lastSparkle > 250) {
        this.lastSparkle = now;
        this.cur = 'accents';
        const save = this.tokens;
        this.tokens = 99;
        for (let j = 0; j < 3; j++) this.note(this.chordTone(6 + ((Math.random() * 4) | 0)), 0.35 * P.accents, Math.random() * 1.6 - 0.8, P.accVoice === 'bell' || !P.accVoice || ACC_FX.has(P.accVoice) ? 'glass' : (P.accVoice as Voice), j * 0.05);
        this.tokens = save;
      }
    }

    // Pad: the chord, swelling with energy and a slow breath, silent when still.
    // Voices glide to the next chord, drift a little in pitch and stereo,
    // and a new chord blooms (brighter and louder) before settling.
    // Shared by every layer: the swell, the pump, the breath and how lively the field is.
    // A burst in the field (births, a drop) blooms the pad too.
    if (F.thump > 0.3) this.padSwell = Math.max(this.padSwell, Math.min(1, F.thump));
    this.padSwell *= Math.exp(-F.dt / 2.5);
    const pb = Math.floor(this.beat);
    this.padBeatNew = pb !== this.padBeat;
    this.padBeat = pb;
    this.padLfo += F.dt * 0.6;
    const padBase = P.pad * (0.4 + 0.6 * room) * Math.min(1.8, Math.sqrt(busyK));
    const padOn = this.audible('pad');
    for (const [L, d] of this.padSpecs()) this.padLayerTick(L, d, padBase, padOn, F, t);
    this.padXSet(P.unison ?? 0, P.wave ?? 0, t);

    // Lo-fi crackle: the odd dusty click.
    if (P.lofi > 0 && Math.random() < F.dt * P.lofi * 2.5) this.grain(Math.random() * w, h * 0.05, w, h, P.lofi * 0.25, 1, 0.002, 0.05);

    // Strings: vertical lines across the screen; a particle crossing one
    // plucks it (a chord tone, higher in the upper half of the screen).
    this.cur = 'strings';
    if (P.strings > 0 && F.n > 0) {
      const N = Math.max(2, Math.round(P.stringCount));
      const count = new Uint16Array(N);
      const where = new Float32Array(N * 5);
      let mvSum = 0, mvN = 0;
      const stride = Math.max(1, Math.floor(F.n / 2500));
      for (let i = (Math.random() * stride) | 0; i < F.n; i += stride) {
        if (F.dead && F.dead[i]) continue;
        const a = F.ox[i], b = F.px[i];
        if (Math.abs(b - a) > w * 0.5) continue; // wrapped round the screen
        const sa = Math.floor((a / w) * N + 0.5), sb = Math.floor((b / w) * N + 0.5);
        if (sa === sb) continue;
        const s = Math.min(sa, sb);
        if (s < 1 || s > N) continue;
        const k = s - 1;
        if (count[k]++ === 0) {
          where[k * 5] = F.py[i];
          where[k * 5 + 1] = F.tone[i] ?? 0.5;
          where[k * 5 + 2] = Math.abs(b - a);
          where[k * 5 + 3] = b > a ? 1 : -1;
          where[k * 5 + 4] = F.pz[i] ?? 0.5;
          mvSum += Math.abs(b - a);
          mvN++;
        }
      }
      // Each string rings about rate times a second (more when the field is
      // busy), and more often while more particles than usual cross it.
      const rate = (0.6 + this.energy * 2) * busyK;
      if (mvN) this.moveAvg = this.moveAvg * 0.95 + (mvSum / mvN) * 0.05;
      for (let k = 0; k < N; k++) {
        const c = count[k] * stride;
        const avg = (this.stringAvg[k] = (this.stringAvg[k] ?? c) * 0.97 + c * 0.03);
        if (!count[k] || now - (this.stringAt[k] ?? 0) < 160) continue;
        if (Math.random() > rate * F.dt * Math.min(4, c / Math.max(0.5, avg)) || !gate()) continue;
        this.stringAt[k] = now;
        // Left to right climbs the chord across the Range; the top half of the screen sits higher.
        const span = Math.max(2, this.p.range * 3 - 1);
        const idx = Math.round(((k / Math.max(1, N - 1)) * 0.75 + (where[k * 5] < h * 0.5 ? 0.25 : 0)) * span);
        const vrel = where[k * 5 + 2] / Math.max(1e-3, this.moveAvg);
        const vel = P.strings * Math.min(1, 0.35 + Math.log2(1 + count[k] * stride) * 0.12) * room * this.dynOf(vrel);
        const pan = ((k + 1) / (N + 1)) * 1.6 - 0.8;
        const opts: NoteOpts = { z: where[k * 5 + 4], bend: this.bendOf(vrel, where[k * 5 + 3]), x: (k + 0.5) / N, y: where[k * 5] / h };
        const voice = this.voiceFor(where[k * 5 + 1]);
        if (P.arp > 0 && Math.random() < P.arp) {
          // Arpeggio: roll up (or down) the chord from this string, in sixteenths.
          const dir = Math.random() < 0.6 ? 1 : -1;
          const gap = (60 / bpm) / (P.arp > 0.6 ? 8 : 4);
          const save = this.tokens;
          this.tokens = Math.max(this.tokens, 4);
          for (let j = 0; j < 4; j++) this.note(this.chordTone(idx + j * dir), vel * (1 - j * 0.15), pan, voice, j * gap, j ? { z: opts.z } : opts);
          this.tokens = Math.min(save, this.tokens);
        } else this.note(this.chordTone(idx), vel, pan, voice, 0, opts);
      }
    }

    // The sixteenth-note clock: Steps, bass and drums play on it. Swing
    // pushes every second sixteenth late.
    const s16 = Math.floor(this.beat * 4) % STEPS;
    if (s16 !== this.step && F.n > 0 && (P.seq > 0 || P.bass > 0 || P.drums > 0 || (P.tick ?? 0) > 0)) {
      const s = (this.step = s16);
      // The build's snare roll: quarters, then eighths, sixteenths, and a
      // last flurry of thirty-seconds, rising in loudness.
      const bu = this.buildU;
      const bs = this.bs;
      if (bu >= bs.rollFrom && bs.roll !== 'none' && P.drums > 0 && this.audible('drums')) {
        // How far into the roll: it speeds up from quarters to the style's fastest.
        const ru = (bu - bs.rollFrom) / Math.max(0.01, 1 - bs.rollFrom);
        const every = Math.max(4 / bs.fast, ru < 0.33 ? 4 : ru < 0.66 ? 2 : 1);
        if (s % every === 0) {
          const sd = 60 / bpm / 4;
          const v = (0.25 + 0.6 * bu) * P.drums;
          this.cur = 'drums';
          if (bs.roll === 'snare') {
            this.hit('s', v, 0);
            if (bu > 0.85 && bs.fast === 4) this.hit('s', v * 0.8, sd / 2);
          } else if (bs.roll === 'hat') {
            // A trap hat roll: sixteenths, then triplets at the end.
            this.hit('h', v * 0.7, 0);
            if (ru > 0.66) (this.hit('h', v * 0.5, sd / 3), this.hit('h', v * 0.55, (sd * 2) / 3));
          } else if (bs.roll === 'kick') {
            this.rolling = true;
            this.hit('k', v * 1.1, 0);
            this.rolling = false;
          } else this.tom(v * 1.2, 0, Math.min(5, this.rollTom++ >> 1));
        }
      }
      const stepDur = 60 / bpm / 4;
      const sw = s % 2 ? P.swing * 0.5 * stepDur : 0;
      // Humanise: how loose it plays (a lively field loosens it), a little
      // late now and then, and stronger on the beat than off it.
      const hum = P.human ?? 0;
      const loose = hum * Math.min(1, 0.45 + this.energy * 1.1);
      const late = (most: number) => (loose > 0 ? Math.random() * most * loose : 0);
      const accent = hum > 0 ? 1 - hum * 0.9 * (s % 4 === 0 ? 0 : s % 2 === 0 ? 0.12 : 0.26) : 1;
      const x0 = (s / STEPS) * w, x1 = ((s + 1) / STEPS) * w;
      this.grid.fill(0);
      let tot = 0;
      const stride = Math.max(1, Math.floor(F.n / 3000));
      for (let i = 0; i < F.n; i += stride) {
        if (F.dead && F.dead[i]) continue;
        const x = F.px[i];
        if (x < x0 || x >= x1) continue;
        this.grid[Math.min(ROWS - 1, Math.max(0, Math.floor((F.py[i] / h) * ROWS)))]++;
        tot++;
      }
      const mean = (this.gridMean = (F.n / stride / STEPS) / ROWS);
      {
        let ws = 0, ys = 0;
        for (let r = 0; r < ROWS; r++) (ws += this.grid[r]), (ys += this.grid[r] * ((r + 0.5) / ROWS));
        this.colY = ws > 0 ? ys / ws : 0.5;
      }

      // Steps: where particles crowd in this column, that row plays (a chord
      // tone), with a soft tick for the pulse.
      // Pulse: a tick that keeps time, with its own level and pattern.
      if ((P.tick ?? 0) > 0 && (P.seqTick ?? 'soft') !== 'off' && this.audible('steps')) {
        this.cur = 'steps';
        // How crowded this column is (1 = average) and how high its crowd sits.
        const avg = F.n / Math.max(1, Math.floor(F.n / 3000)) / STEPS;
        const dens = tot / Math.max(1, avg);
        let hiSum = 0;
        for (let r = 0; r < ROWS; r++) hiSum += this.grid[r] * (1 - (r + 0.5) / ROWS);
        const hi = tot ? hiSum / tot : 0.5;
        const mv = P.tickMove ?? 0;
        let lvl = tickLevel(P.tickPattern ?? 'eighths', s, dens);
        // Move: ghost ticks on empty steps, louder where the field crowds.
        if (!lvl && mv > 0 && Math.random() < mv * 0.22 * Math.min(2, dens)) lvl = 0.3;
        if (lvl > 0 && mv > 0) lvl *= Math.max(0.2, 1 + mv * (0.6 * (Math.min(2, dens) - 1) - 0.35 * Math.random()));
        if (lvl > 0 && !(onKick && s % 4 === 0)) {
          const pm = 1 + mv * ((hi - 0.5) * 0.5 + (Math.random() - 0.5) * 0.12);
          this.pulseTick(P.seqTick ?? 'soft', P.tick! * Math.min(1.3, lvl), (x0 / w) * 1.6 - 0.8, pm, lvl >= 0.95, mv > 0 ? Math.floor(hi * 4) : s % 8 === 0 ? 0 : 2);
        }
      }
      if (P.seq > 0) {
        this.cur = 'steps';
        let played = 0;
        const every = P.seqRate ?? 1;
        if (tot && s % every === 0 && gate()) {
          const dyn = 1 + P.dyn * (0.4 + this.energy * 1.4 - 1);
          const most = P.seqNotes || (busyK > 1.7 ? 3 : busyK < 0.6 ? 1 : 2);
          // Sensitivity: up, a thinner crowd still plays; down, only the thickest.
          const thr = ((mean * 1.8) / Math.sqrt(busyK)) * Math.pow(4, 0.5 - (P.seqSens ?? 0.5));
          const voice = P.seqSound && P.seqSound !== 'same' ? P.seqSound : this.voiceFor(0);
          // The crowded rows, low notes first (row 0 is the top, the highest note).
          const rows: number[] = [];
          for (let r = ROWS - 1; r >= 0; r--) if (this.grid[r] >= thr && this.grid[r] >= 2) rows.push(r);
          const style = P.seqStyle ?? 'chord';
          const V = P.seqVary ?? 0;
          // Chord and strum: the thickest crowds; arpeggios: one row a step, in turn.
          let pickRows: number[];
          if (style === 'chord' || style === 'strum') pickRows = [...rows].sort((a, b) => this.grid[b] - this.grid[a]).slice(0, most).sort((a, b) => b - a);
          else if (!rows.length) pickRows = [];
          else if (style === 'random') pickRows = [rows[(Math.random() * rows.length) | 0]];
          else {
            const n = rows.length;
            let i = this.arpI++;
            if (style === 'down') i = n - 1 - (i % n);
            else if (style === 'bounce' && n > 1) {
              const p = i % (2 * n - 2);
              i = p < n ? p : 2 * n - 2 - p;
            } else i %= n;
            pickRows = [rows[i]];
          }
          // Vary: now and then a step rests, a note jumps an octave, or repeats quickly.
          if (V > 0 && s % 4 !== 0 && Math.random() < V * 0.18) pickRows = [];
          // Humanise: now and then the chord is inverted (its lowest note goes up an octave).
          const inv = loose > 0 && (style === 'chord' || style === 'strum') && pickRows.length > 1 && Math.random() < loose * 0.5;
          pickRows.forEach((r, k) => {
            let deg = this.toChord(Math.round((1 - (r + 0.5) / ROWS) * (this.L * this.p.range * 0.85)));
            if (V > 0 && Math.random() < V * 0.2) deg += Math.random() < 0.6 ? this.L : -this.L;
            if (inv && k === 0) deg += this.L;
            let vel = P.seq * Math.min(1, this.grid[r] / (mean * 4)) * (s % 4 === 0 ? 1 : 0.7) * room * dyn;
            if (V > 0) vel *= 1 + (Math.random() - 0.5) * V * 0.9;
            vel *= accent;
            const at = sw + (style === 'strum' ? k * 0.035 : 0) + late(0.016);
            const pan = (s / STEPS) * 1.6 - 0.8;
            const wh = { x: (s + 0.5) / STEPS, y: (r + 0.5) / ROWS };
            this.note(deg, vel, pan, voice, at, wh);
            if (V > 0 && Math.random() < V * 0.15) this.note(deg, vel * 0.6, pan, voice, at + (stepDur * every) / 2, wh);
            played++;
          });
        }
      }

      const e = this.energy;
      // The bar starts over: this bar's hits become last bar's.
      if (s === 0) {
        this.gridLast.set(this.gridNow);
        this.gridNow.fill(0);
      }
      // Beat grid edits: '+' forces a hit on that step, '-' silences it.
      const ed = (row: number, nat: boolean) => {
        const c = P.grid.charCodeAt(row * 16 + s);
        // At high Field drive the particles can break a written silence.
        return c === 43 ? true : c === 45 ? nat && D > 0.6 && Math.random() < ((D - 0.6) / 0.4) * 0.7 : nat;
      };
      // A beat from the library, when one is picked.
      const tick = Math.floor(this.beat * 4);
      const B = this.beatOf(P, tick, s);
      // Bass: the beat's own line (or the field's), then shaped by the Bass
      // settings: a pattern, movement, a walk into the next chord, ghosts.
      let bq: { deg: number; vel: number; len: number; slide: boolean; up: number } | null = null;
      const pat = P.bassPattern ?? 'beat';
      if (pat === 'beat') {
        // Bass: the beat's bass row, when it has one.
        if (P.bass > 0 && B?.beat.b) {
          const row = B.beat.b;
          const i = tick % row.length;
          let deg = -999, vel = 0.8, slide = false;
          switch (row[i]) {
            case 'B': (deg = this.chordRoot()), (vel = 1); break;
            case 'b': deg = this.chordRoot(); break;
            case 'o': (deg = this.chordRoot()), (vel = 0.45); break;
            case 'f': deg = this.chordTone(2); break;
            case 't': deg = this.chordTone(1); break;
            case 'u': deg = this.chordTone(3); break;
            case '~': (deg = this.chordRoot()), (vel = 0.85), (slide = true); break;
            case '?': if (Math.random() < 0.5) (deg = this.chordRoot()), (vel = 0.6); break;
          }
          if (deg > -999 && i > 0 && (vel < 0.5 && Math.random() < P.vary * 0.6 || vel < P.follow * Math.max(0, 0.7 - e * 1.6))) deg = -999;
          let gap = 1;
          while (gap < row.length && row[(i + gap) % row.length] === '.') gap++;
          let len = stepDur * Math.min(gap, P.bassSound === '808' ? 12 : 8) * 0.92;
          const play = ed(3, deg > -999);
          if (play && deg === -999) (deg = this.chordRoot()), (vel = 0.7), (len = stepDur * 1.5);
          if (play) bq = { deg, vel, len: len * P.length, slide, up: 0 };
        } else if (P.bass > 0) {
          // Bass: the chord's root, low. Calm fields hold one long note a bar;
          // busier ones walk root and fifth, then eighths with pickups.
          let deg = -999, len = stepDur * 2;
          if (e > 0.03) {
            if (s === 0) (deg = this.chordRoot()), (len = e < 0.15 ? stepDur * 14 : stepDur * 3.5);
            else if (e >= 0.15 && s === 8) (deg = e < 0.4 ? this.chordTone(2) : this.chordRoot()), (len = stepDur * 3);
            else if (e >= 0.4 && (s === 4 || s === 12)) (deg = s === 12 ? this.chordTone(3) : this.chordRoot()), (len = stepDur * 1.6);
            else if (e >= 0.65 && s % 4 === 2) (deg = this.chordTone(s === 14 ? 1 : 0)), (len = stepDur * 0.9);
          }
          const play = ed(3, deg > -999);
          if (play && deg === -999) (deg = this.chordRoot()), (len = stepDur * 1.5);
          if (play) bq = { deg, vel: s % 8 === 0 ? 1 : 0.8, len: len * P.length * this.lenK, slide: false, up: 0 };
        }
      }
      // Field leads the song: a crowd high on the screen lifts the bass an
      // octave, the odd soft note moves to the fifth, and a spread-out field
      // holds notes longer.
      const Lb = P.lead ?? 0;
      if (bq && Lb > 0.25 && pat === 'beat') {
        const lift = (Lb - 0.25) / 0.75;
        if (this.hiS > 0.6 && Math.random() < lift * 0.5) bq.deg += this.L;
        else if (bq.vel < 1 && Math.random() < lift * 0.2) bq.deg = this.chordTone(2);
        bq.len *= 1 + lift * (this.spreadS - 0.5) * 0.8;
      }
      if (P.bass > 0) bq = this.bassShape(bq, pat, s, e, stepDur, ed);
      if (bq) {
        this.gridNow[48 + s] = 1;
        this.bassNote(bq.deg, P.bass * (fit ? 0.5 : 1) * bq.vel * accent, bq.len * (P.bassLen ?? 1), sw + late(0.008), bq.slide, bq.up);
      }

      this.stepNow = s;
      this.drumK = P.drums * (fit ? 0.4 : 1);
      if (P.drums > 0 && P.groove) this.liveDrums(P, P.groove, tick, s, stepDur, P.drums * (fit ? 0.4 : 1), ed);
      else if (P.drums > 0 && B) this.beatDrums(P, B, tick, s, sw, stepDur, P.drums * (fit ? 0.4 : 1), e, onKick, ed);
      // Drums: the beat comes from the field. Particles low in this column
      // add kicks, in the middle snares, high up hi-hats; busier plays more.
      else if (P.drums > 0) {
        const k = P.drums * (fit ? 0.4 : 1);
        const m2 = Math.max(1, mean * 2);
        const low = this.grid[6] + this.grid[7], mid = this.grid[3] + this.grid[4], top = this.grid[0] + this.grid[1];
        const live = e > 0.03;
        const de = drumE(e);
        // Song mode: the section's beat move (half-time plays every other step at half speed).
        const mv = this.beatMove();
        const odd = mv === 'half' && tick % 2 === 1;
        const q = mv === 'half' ? (tick >> 1) % 16 : s;
        let kick = ed(0, live && !onKick && !odd && (q === 0 || (q === 8 && de > 0.12) || (q % 2 === 0 && de > 0.25 && low > m2 * 1.6)));
        let snare = ed(1, live && !odd && (q === 4 || q === 12) && (de > 0.18 || mid > m2 * 1.2));
        let hat = ed(2, live && !odd && (q % 2 === 0 ? de > 0.08 || top > m2 : de > 0.45 && top > m2 * 0.8));
        if (mv === 'sparse') (kick &&= s % 8 === 0), (snare &&= s === 12), (hat &&= s % 4 === 2);
        else if (mv === 'hats') (kick = snare = false), (hat ||= live && s % 4 === 2);
        else if (mv === 'busy') (hat ||= live), (kick ||= live && s === 14 && Math.random() < 0.5);
        if (kick) (this.gridNow[s] = 1), this.hit('k', k * (s === 0 ? 1 : 0.8), sw);
        if (snare) (this.gridNow[16 + s] = 1), this.hit('s', k * (0.6 + Math.min(0.4, mid / (m2 * 4))), sw + late(0.012));
        if (hat) (this.gridNow[32 + s] = 1), this.hit(s === 14 && e > 0.5 ? 'o' : 'h', k * accent * (s % 4 === 0 ? 0.5 : 0.32) * (0.6 + e * 0.6), sw + late(0.012));
      }
    }

    // Chimes: the hardest few bounces of this frame.
    this.cur = 'chimes';
    const hFrom = P.hitFrom ?? 'any';
    if (F.hits.length) this.hitBeat = this.beat;
    // Without bounces for a while (wrapping edges, no obstacles), the fast movers ring them instead.
    const byFast = hFrom === 'fast' || (hFrom === 'any' && this.beat - this.hitBeat > 2);
    if (P.hits > 0 && byFast && F.n > 0) {
      const e8 = Math.floor(this.beat * 2);
      if (e8 !== this.chimeStep) {
        this.chimeStep = e8;
        if (gate() && Math.random() < 0.2 + this.energy * 0.6) {
          // The quickest of a few, on the eighth notes; quicker plays louder.
          const fast = (w * F.dt) / 2.5;
          let best = -1, v = 0;
          for (let k = 0; k < 12; k++) {
            const j = (Math.random() * F.n) | 0;
            if (F.dead && F.dead[j]) continue;
            const d = Math.hypot(F.px[j] - F.ox[j], F.py[j] - F.oy[j]);
            if (d > v) (v = d), (best = j);
          }
          if (best >= 0 && v > fast * 0.15) {
            const sp = Math.min(1, v / fast);
            this.note(this.degAt(F.py[best], h), P.hits * (0.4 + 0.5 * sp) * room, (F.px[best] / w) * 1.6 - 0.8, P.hitSound && P.hitSound !== 'same' ? P.hitSound : this.voiceFor(F.tone[best]), 0, { x: F.px[best] / w, y: F.py[best] / h });
          }
        }
      }
    } else if (P.hits > 0 && F.hits.length && gate()) {
      const H = F.hits;
      const m = H.length / 4;
      let budget = 3;
      for (let k = 0; k < m && budget > 0; k += Math.max(1, Math.floor(m / 3))) {
        const x = H[k * 4], y = H[k * 4 + 1], v = H[k * 4 + 2], tn = H[k * 4 + 3];
        this.note(this.degAt(y, h), P.hits * (0.45 + 0.55 * v) * room, (x / w) * 1.6 - 0.8, P.hitSound && P.hitSound !== 'same' ? P.hitSound : this.voiceFor(tn), 0, { x: x / w, y: y / h });
        budget--;
      }
    }

    // Grains: a rate that grows with how busy the field is, capped.
    if (P.grain > 0 && F.n > 0) {
      const rateK = Math.pow(16, (P.grainRate ?? 0.5) - 0.5);
      this.grainDebt += F.dt * P.grain * (15 + F.speed * 140) * room * rateK;
      let g = Math.min(rateK > 1.5 ? 16 : 8, Math.floor(this.grainDebt));
      this.grainDebt -= g;
      const from = P.grainFrom ?? 'any';
      if (from === 'bounce') {
        // Bounces: a grain where each particle hits (as hard as it hit), and a
        // spray of them when the field bursts.
        g = 0;
        this.grainDebt = 0;
        const H = F.hits;
        const m = H.length / 4;
        const step = Math.max(1, Math.floor(m / (rateK > 1.5 ? 16 : 10)));
        for (let k = 0; k < m; k += step) {
          this.levels[LI.grains] = Math.max(this.levels[LI.grains], P.grain * 0.6);
          if (this.audible('grains')) this.grainOf(H[k * 4], H[k * 4 + 1], w, h, P.grain * (0.35 + 0.9 * H[k * 4 + 2]), 0.4 + 0.6 * H[k * 4 + 2]);
        }
        if (F.thump > 0.2) g = Math.round(4 + F.thump * 8);
      }
      // A screen's width a second, about: the pace that counts as fast.
      const fast = (w * F.dt) / 2.5;
      while (g-- > 0) {
        let i = (Math.random() * F.n) | 0;
        let v = 0;
        if (from === 'fast') {
          // Fast movers: the quickest of a few picked at random, if it's quick enough.
          let best = -1;
          for (let t = 0; t < 6; t++) {
            const j = (Math.random() * F.n) | 0;
            if (F.dead && F.dead[j]) continue;
            const d = Math.hypot(F.px[j] - F.ox[j], F.py[j] - F.oy[j]);
            if (d > v) (v = d), (best = j);
          }
          if (best < 0 || v < fast * 0.35) continue;
          i = best;
        } else if (F.dead && F.dead[i]) continue;
        this.levels[LI.grains] = Math.max(this.levels[LI.grains], P.grain * 0.6);
        const amt = from === 'fast' ? P.grain * Math.min(1.4, 0.4 + v / fast) : P.grain;
        if (this.audible('grains')) this.grainOf(F.px[i], F.py[i], w, h, amt, from === 'fast' ? Math.min(1, v / fast) : F.speed);
      }
    } else this.grainDebt = 0;

    // Scanline: one sweep per bar (or every Sweep time seconds), playing the
    // crowds it passes, a slice at a time.
    this.cur = 'scan';
    if (P.scan > 0 && F.n > 0) {
      const secs = P.music === 'along' && F.musicOn && F.bpm > 40 ? (4 * 60) / F.bpm : P.scanSecs;
      const dir = P.scanDir ?? 'across';
      // Back and forth takes two sweeps' time for the round trip.
      const posOf = (ph: number) => (dir === 'bounce' ? (ph < 0.5 ? ph * 2 : 2 - ph * 2) : ph);
      // With the music's own beat running, the sweep locks to it: a whole
      // number of bars (the nearest to Sweep time), starting on a bar.
      const going = this.beat !== this.scanBeat;
      this.scanBeat = this.beat;
      const tempo = this.p.tempo || 0;
      if (going && tempo > 40) {
        const bars = Math.max(1, Math.round(secs / ((4 * 60) / tempo)));
        const span = bars * 4 * (dir === 'bounce' ? 2 : 1);
        this.scanX = (this.beat % span) / span;
      } else {
        this.scanX += F.dt / (dir === 'bounce' ? secs * 2 : secs);
        if (this.scanX >= 1) this.scanX -= 1;
      }
      const b = (this.scanPos = posOf(this.scanX));
      // Where each particle is along the sweep, 0..1, and the note it gets.
      const cx = w / 2, cy = h / 2, far = Math.hypot(cx, cy);
      const along = (i: number) => (dir === 'down' ? F.py[i] / h : dir === 'radar' ? (Math.atan2(F.py[i] - cy, F.px[i] - cx) / (Math.PI * 2) + 1.25) % 1 : F.px[i] / w);
      // Across: height sets the note. Down: left low, right high. Radar: nearer the middle, higher.
      const pitchY = (i: number) => (dir === 'down' ? h - (F.px[i] / w) * h : dir === 'radar' ? (Math.hypot(F.px[i] - cx, F.py[i] - cy) / far) * h : F.py[i]);
      const voiceOf = (i: number) => (P.scanSound && P.scanSound !== 'same' ? P.scanSound : this.voiceFor(F.tone[i] ?? 0.5));
      // In steps: the sweep is 16 slices (16th notes when it's a bar long).
      // Entering a slice plays its crowds at once, the thickest few, like
      // Steps; so it keeps time instead of firing at every particle it passes.
      const SL = 16;
      const slot = Math.min(SL - 1, Math.floor(b * SL));
      if (slot !== this.scanSlot) {
        this.scanSlot = slot;
        const lo = slot / SL, hi = (slot + 1) / SL;
        const most = Math.max(1, Math.ceil((P.scanNotes ?? 4) / 2));
        const R = 24;
        const cnt = new Float32Array(R);
        const who = new Int32Array(R).fill(-1);
        let tot = 0;
        const step = Math.max(1, Math.floor(F.n / 4000));
        for (let i = (Math.random() * step) | 0; i < F.n; i += step) {
          if (F.dead && F.dead[i]) continue;
          const u = along(i);
          if (u < lo || u >= hi) continue;
          const r = Math.min(R - 1, Math.max(0, Math.floor((pitchY(i) / h) * R)));
          cnt[r]++;
          tot++;
          if (who[r] < 0 || Math.random() < 1 / cnt[r]) who[r] = i;
        }
        if (tot && gate()) {
          const mean = (F.n / step / SL) / R;
          const rows = [...cnt.keys()].filter((r) => cnt[r] > mean * 0.8).sort((x, y) => cnt[y] - cnt[x]).slice(0, most);
          const seen = new Set<number>();
          for (const r of rows) {
            const i = who[r];
            const d = this.degAt(pitchY(i), h);
            if (seen.has(d)) continue;
            seen.add(d);
            const mv = F.px[i] - F.ox[i];
            const vrel = Math.abs(mv) / Math.max(1e-3, this.moveAvg);
            const thick = Math.min(1.3, 0.55 + cnt[r] / (mean * 6));
            this.note(d, P.scan * 0.42 * thick * this.dynOf(vrel) * Math.min(1, Math.sqrt(3 / rows.length)), (F.px[i] / w) * 1.6 - 0.8, voiceOf(i), 0, { z: F.pz[i], bend: this.bendOf(vrel, mv >= 0 ? 1 : -1), x: F.px[i] / w, y: F.py[i] / h });
          }
        }
      }
    }

    // Touch: every finger its own voice (see touchFrame).
    if (P.touch > 0) {
      this.touchFrame(F, t, w, h);
      if (F.thump > 0 && now - this.lastThump > 90) {
        this.lastThump = now;
        this.thump(Math.min(1, F.thump) * P.touch);
      }
    } else for (const v of this.touchVoices) this.touchRelease(v, t);
  }
}
