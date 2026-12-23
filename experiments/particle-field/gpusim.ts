// The particles' movement on the GPU. Each frame the CPU hands over every
// particle's place and speed (plus its home, depth and a few flags), one
// shader pass works out the same forces the CPU step does (flow, the finger,
// the music, waves, wells, shapes, gather, depth) and moves them, and the
// result comes back so every style can draw it as before. The CPU keeps the
// cheap per-particle bookkeeping (lifespans, births) and what happens after
// the move (edges, floors, obstacles), so nothing else has to change.

import { random } from './rng.ts';
import { SCOPE_PTS } from './showinst.ts';
import { FluidGL, type FluidInk } from './fluidgl.ts';
import type { FluidIn } from './fluid.ts';
import type { ModelGpu } from './media.ts';

/** One frame of forces, in the CPU step's units (CSS px, per 60 fps tick). */
export type SimForces = {
  fluid?: SimFluid | null;
  w: number;
  h: number;
  dt: number;
  t: number;
  jitter: number;
  /** Gravity plus sway, as the CPU adds them, and the wind. */
  gravX: number;
  gravY: number;
  windX: number;
  windY: number;
  /** Flow: type id, strength, scale, time × flow speed, wave numbers, the clock-hand turn. */
  flowType: number;
  /** Fractal flow: octaves, 1–6. */
  flowOct?: number;
  flow: number;
  flowScale: number;
  tt: number;
  fk: [number, number, number, number];
  tick: number;
  /** Shapes: spring, damping, word scale about the centre, letter hop and shiver, entrance. */
  homeK: number;
  homeDamp: number;
  wordScale: number;
  hop: number;
  hopMin: number;
  hopMax: number;
  hopLetters: number;
  hopIdx: number;
  shiver: number;
  ent: number;
  /** Wells: x, y, kind (1 attract, 2 repel, 3 vortex) each, up to 8. */
  wells: number[];
  wellF: number;
  wellReach: number;
  tension: number;
  kick: number;
  kickBand: [number, number, number];
  swirl: number;
  swirlBand: [number, number, number];
  /** The finger: x, y, radius, force, mode (0 off, 1 repel, 2 attract, 3 swirl). */
  ptr: [number, number, number, number, number];
  whirl: number;
  /** Gather: on, x, y, reach, min, core, held, implode, force. */
  gather: [number, number, number, number, number, number, number, number, number];
  /** Waves, 12 floats each: x, y, r, width, life, force, kind, soft, angle, dir, 0, 0. */
  waves: number[];
  damp: number;
  speed: number;
  /** 3D depth amount (0 off). */
  depth: number;
  /** A placed shape: centre, offset, cos and sin of the turn (on = 0 off). */
  place: [number, number, number, number, number, number, number];
  /** Camera: fingertips (x, y each), their reach, force and mode (1 attract, 2 repel, 3 swirl). */
  hands: number[];
  handR: number;
  handF: number;
  handMode: number;
  /** Pinches (x, y each). */
  pinches: number[];
  /** Body sweeps: x, y, vx, vy, r each, and their strength. */
  sweeps: number[];
  sweepK: number;
  /** Eye and gaze pulls: x, y, r, f each. */
  pulls: number[];
  /** Show the instruments: the scope figure's points (x, y each, SCOPE_PTS of them) and its pull; the Chladni plate (n, m, push). */
  scope?: Float32Array | null;
  scopeK?: number;
  chladni?: [number, number, number, number] | null;
  /** Show the instruments, experimental: plucks (x, force, phase, wavenumber; uExp.w their width), sparks (x, y, reach, force), the melody path's pull (x, y, reach, force), and the pitch lift, equaliser columns and their pull. */
  exp?: ExpForces | null;
  /** Resting particles (piles, sticking) stay put while the push on them is under this (0: never). */
  restHold: number;
  /** Resident only: lifespan in frames (for a swallowed one's new span), swallowing, coasting. */
  life?: number;
  swallow?: boolean;
  coast?: boolean;
  /** Flocking pushes are in B.xy. */
  swarm: boolean;
  /** Pitches: strength, map (0 mixed, 1 across, 2 rings), move (0 jump, 1 burst, 2 shiver), how hard each of the PITCH_N pitches is coming in, and for a jump off the floor the pull back down (0: no floor, push instead). */
  pitch?: { k: number; map: number; move: number; hit: Float32Array; jump: number } | null;
  /** B was filled this frame (flocking pushes, or a launched particle's own friction in B.z). */
  aux: boolean;
};

/** Show the instruments' experimental forces, at most this many plucks, sparks and equaliser columns. */
export const EXP_MAX = 8;
export type ExpForces = { pk: Float32Array; pkN: number; pkW: number; sp: Float32Array; spN: number; path: [number, number, number, number]; lift: number; eq: Float32Array; eqN: number; eqK: number };
export const SIM_FLOWS: Record<string, number> = { curl: 0, tide: 1, waves: 2, vortex: 3, wind: 4, cells: 5, rise: 6, spiral: 7, fluid: 8, fractal: 9 };
/** The Fluid flow's grid (fluid.ts): velocities per cell, cell size in px, wrapping or walled. */
export type SimFluid = { W: number; H: number; cell: number; wrap: boolean; u: Float32Array; v: Float32Array; gen: number; /** The grid is the GPU's (fluidStep()): read its texture, nothing to send. */ gl?: boolean };
export const SIM_WAVES: Record<string, number> = { shockwave: 0, ripple: 1, implode: 2, twist: 3, star: 4, sweep: 5 };
export const SIM_MAX_WAVES = 16;
export const SIM_MAX_WELLS = 8;
export const SIM_MAX_HANDS = 48;
export const SIM_MAX_PINCH = 8;
export const SIM_MAX_SWEEP = 8;
export const SIM_MAX_PULL = 8;
/** What a resident step needs besides the forces. */
export type ResStep = {
  edge: number;
  enter: boolean;
  lifeOn: boolean;
  renewP: number;
  fadeIn: number;
  fadeOut: number;
  launch: [number, number, number];
  /** Emitter: 0 none, 1 point, 2 pointer, 3 line, 4 circle, 5 ring, 6 edges. */
  emit: number;
  emitOut: boolean;
  emitXY: [number, number];
  emitR: number;
  emitAng: number;
  camA: number;
  ptrAt: [number, number, number];
  births: number;
  hitW: number;
  hitDo: number;
  floorY: number;
  bowlD: number;
  hitFric: number;
  hitBounce: number;
  /** Obstacles: a distance field (cells of `cell` px) with the edge's normal. */
  ob: { W: number; H: number; sd: Float32Array; nx: Float32Array; ny: Float32Array } | null;
  cell: number;
  /** Solid obstacles (bounce, slide or stick); else they push particles round. */
  hitOb: boolean;
  obMargin: number;
  obF: number;
  obIn: number;
  /** Round stones (the thumb and its wall): x, y, r each. */
  stones: { x: number; y: number; r: number }[];
  stoneM: number;
  /** Flocking and personal space (no hunters), worked out on the GPU. */
  swarm: ResSwarm | null;
  /** Which happenings to report (see events()): 1 hits, 2 ends of life, 4 sounds. */
  evOn?: number;
  /** The crowd's mean speed (see meanSpeed()), for how loud a brush is. */
  meanV?: number;
  /** A sound where they wrap round the edge. */
  sndEdge?: boolean;
  /** Face sparks' drift and jitter. */
  fx?: [number, number, number];
  /** Hunters: each one's prey (a particle's number) and how hard prey flee (1, or 8 on a catch). */
  hunt?: { prey: number[]; boom: number[]; see: number; cruise: number; eat: boolean } | null;
  /** Piles on the floor: each column's cell and a grain's height. */
  pile?: { cell: number; grain: number } | null;
  /** The looks that steer the crowd (fieldstyles.ts steer): their trails, a frame old. */
  steer?: ResSteer | null;
  /** Fireflies: each one's blink clock, nudged toward the crowd's (fireflyStep). */
  ff?: { dt: number; beat: boolean } | null;
  /** The moving shape's homes, worked out here (main.ts animateShape). */
  param?: ResParam | null;
};
/**
 * Steering looks: 1 slime, 2 rival slimes, 3 mycelium, 4 ants, 5 termites.
 * trail: the grid they smell (RGBA per cell: slime r; rivals the three species
 * in rgb; mycelium the threads in r; ants home and food scents in r, g;
 * termites the grains in r), gw × gh cells of c px.
 */
/**
 * The shape's homes worked out on the GPU each step (main.ts paramPoint): kind
 * 1 a curve (P: x, y at rest, and u, v), 2 a solid (P: its point, Q: its
 * normal, w 1 when there is one), 3 spectrum bars, 4 a spectrum ring (P: u, v).
 * F: where each home glides from. Those with A.w ≥ 16 (face sparks) keep theirs.
 */
export type ResParam = {
  kind: number;
  /** Curves that move by themselves: 1 rose, 2 Lissajous, 3 wave (else 0). */
  geoT: number;
  c: [number, number];
  R: number;
  spin: number;
  time: number;
  span: number;
  yaw: number;
  pitch: number;
  /** Light on a solid (0: none), and whether its facing is wanted. */
  light: number;
  facing: boolean;
  /** Glide: 0..1 of the way from F (1: there). */
  glide: number;
  /** Split into copies (Fractals), its level (0: one). */
  split: number;
  spec?: { n: number; lay: number; peaks: boolean; cap: number; gap: number; w: number; spin: number; lv: Float32Array; peak: Float32Array };
  /** An animated model posed here (modelSet, modelFrame): P.x is each particle's surface point. */
  model?: boolean;
  /** A fractal curve zooming into itself (fractals.ts fractalZoomSpec), or the Julia set (mode 4, c). */
  frac?: { mode: number; p: [number, number]; k: number; turn: number; L: number; zoom: number; c: [number, number] } | null;
  /** A strange attractor (attractors.ts): how far along its loop (pathSet) everyone has travelled; P is (u, width off the line). */
  path?: number;
};
/**
 * Colours worked out here from data the CPU sends only when it changes
 * (colours): 1 a grid of shades looked up at each home (camera, picture or
 * image colours; map: grid cell = home × (x, z) + (y, w)), 2 the spectrum
 * along a bars or ring shape (its u in the homes' P), 3 face features (each
 * particle's group, -1 none).
 */
export type ResColour = {
  mode: number;
  shades: number;
  grid?: { data: Float32Array; ver: number; gw: number; gh: number; map: [number, number, number, number] } | null;
  spec?: { n: number; ring: boolean; centre: boolean; lv: Float32Array } | null;
  face?: { grp: Int8Array; ver: number; faces: number; groups: number } | null;
};
export type ResSteer = { /** Slime and rivals: look-ahead angle (rad), reach (px) and turn (per frame, rad). */ look?: [number, number, number]; mode: number; trail: Float32Array | null; tex?: WebGLTexture | null; gw: number; gh: number; c: number; dt: number; food: number[]; nest: [number, number]; reach: number; every: number };
/** What a write sends: everything, or only gone (G.y), gl (G.x), tone (C.z), or place and speed (S). */
export type SimWrite = '' | 'gone' | 'gl' | 'tone' | 'move';
/** Something that happened to a particle (see ResStep.evOn). */
export type SimEvent = { i: number; kind: number; k: number; x: number; y: number; vx: number; vy: number; nx: number; ny: number };
/** The swarm's settings: as swarmForces() uses them. */
export type ResSwarm = { range: number; cols: number; rows: number; fl: number; sp: number; fr: number; sd: number; align: number; coh: number; sep: number; pair?: PairRules | null };
/** Particle life and water (main.ts pairRules()): life's strength, kinds, reach and 6 × 6 rules; water's strength, reach and thickness. */
export type PairRules = { life: number; kinds: number; reach: number; rules: Float32Array; water: number; wh: number; thick: number };
/** Pitches: how many pitches the spectrum is cut into. */
export const PITCH_N = 32;
/** Particle life and water: most neighbours each looks at, most kinds, the close-in push's share of the reach, and the water's resting crowd. */
export const PAIR_K = 32;
export const PLIFE_MAX = 6;
export const PLIFE_BETA = 0.3;
export const WATER_REST = 1.6;
/** Water: how stiffly it keeps its spacing, and how hard very close ones push apart. */
export const WATER_K = 0.2;
export const WATER_KN = 0.6;
/** Most stones a resident step can take. */
export const RES_MAX_STONES = 1024;
/** Most hunters (main.ts PRED_MAX). */
export const HUNT_MAX = 6;
/** A resting particle that stayed put comes back with this speed (it's really 0). */
export const SIM_STAYED = 1e30;

const VS = `#version 300 es
in vec2 p;
void main(){ gl_Position = vec4(p, 0., 1.); }`;

const FS = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) out vec4 o;
uniform sampler2D uS, uA, uB;
uniform int uOct;
uniform int uSide, uFlowT, uPtrMode, uNWl, uNWv, uSwarm, uAux;
uniform uint uFrame;
uniform vec2 uView, uGrav, uWind;
uniform float uDt, uT, uJit, uFlow, uFScale, uTT, uTick;
uniform vec4 uFk;
uniform float uHomeK, uHomeDamp, uWordScale, uHop, uShiver, uEnt;
uniform vec4 uHopR;
uniform vec3 uWl[${SIM_MAX_WELLS}];
uniform float uWellF, uWellR, uTension, uKick, uSwirl, uWhirl, uDamp, uSpeed, uDepth;
uniform vec3 uKickB, uSwirlB;
uniform vec4 uPtr;
uniform vec4 uGat, uGat2; uniform float uGatF; uniform int uGatOn;
uniform vec4 uWa[${SIM_MAX_WAVES}], uWb[${SIM_MAX_WAVES}], uWc[${SIM_MAX_WAVES}];
uniform int uPlace; uniform vec4 uPl; uniform vec2 uPlCS;
uniform vec2 uHand[${SIM_MAX_HANDS}]; uniform int uNHand, uHandMode; uniform float uHandR, uHandF;
uniform vec2 uPinch[${SIM_MAX_PINCH}]; uniform int uNPinch;
uniform vec4 uSw[${SIM_MAX_SWEEP}]; uniform float uSwR[${SIM_MAX_SWEEP}]; uniform int uNSw; uniform float uSwK;
uniform vec4 uPull[${SIM_MAX_PULL}]; uniform int uNPull;
uniform float uRestHold, uLife;
uniform int uSwallow, uCoast;
uniform int uHuntN; // hunters (resident): their pushes come in B too
uniform vec2 uScope[${SCOPE_PTS}]; uniform float uScopeK; uniform vec4 uCh;
// Show the instruments' experimental ones (see SimForces.exp).
uniform vec4 uPk[${EXP_MAX}], uSp[${EXP_MAX}], uPath, uExp; uniform int uPkN, uSpN; uniform float uEq[${EXP_MAX}];
// Pitches (see SimForces.pitch).
uniform float uPit[${PITCH_N}]; uniform float uPitK, uPitJ; uniform int uPitMap, uPitMove;
uniform int uHitW, uHitDo; // walls: 0 none, 1 floor, 2 box, 3 bowl; 0 bounce, 1 slide, 2 stick
uniform float uFloorY, uBowlD, uHitFric, uHitBounce;
float pitchPos(int i, vec2 p){
  if (uPitMap == 1) return clamp(p.x / uView.x, 0., 1.);
  if (uPitMap == 2) return min(1., length(p - uView * .5) / (length(uView) * .5));
  return fract(float(i) * .6180339887);
}
float pitchAt(float u){
  float f = clamp(u * ${PITCH_N - 1}., 0., ${PITCH_N - 2}.999);
  int k = int(f);
  return mix(uPit[k], uPit[k + 1], f - float(k));
}
vec2 placed(vec2 q){ vec2 d = q - uPl.xy; return uPl.xy + uPl.zw + vec2(d.x * uPlCS.x - d.y * uPlCS.y, d.x * uPlCS.y + d.y * uPlCS.x); }

uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(inout uint s){ s = pcg(s); return float(s >> 8u) / 16777216.; }

uniform sampler2D uFluid;
uniform float uFluidC;
uniform int uFluidWrap;
vec2 fluidAt(ivec2 c){
  ivec2 n = textureSize(uFluid, 0);
  c = uFluidWrap == 1 ? ((c % n) + n) % n : clamp(c, ivec2(0), n - 1);
  return texelFetch(uFluid, c, 0).xy;
}
vec2 flowAt(vec2 q){
  float x = q.x, y = q.y, tt = uTT;
  vec2 c = uView * .5, d = q - c; float r = length(d) + 1.; vec2 u = d / r;
  if (uFlowT == 2) {
    float a = sin(x * uFk.x + tt) * 1.7 + cos(y * uFk.y - tt * .8) * 1.7 + sin(x * uFk.z + y * uFk.w + tt * .5) * 1.2;
    return vec2(cos(a), sin(a));
  }
  if (uFlowT <= 1) {
    float c1 = cos(uFk.x * x + uFk.y * y + tt);
    float c2 = .9 * cos(uFk.z * x - uFk.w * y - tt * .7 + 1.3);
    float c3 = .5 * cos(uFk.z * 2. * x + uFk.y * y + tt * .6 + 2.1);
    float c4 = .5 * cos(-uFk.x * x + uFk.w * 2. * y - tt * .9 + 4.2);
    float gx = c1 * uFk.x + c2 * uFk.z + c3 * uFk.z * 2. - c4 * uFk.x;
    float gy = c1 * uFk.y - c2 * uFk.w + c3 * uFk.y + c4 * uFk.w * 2.;
    vec2 f = vec2(gy, -gx) / uFScale * .8;
    if (uFlowT == 1) { float b = sin(uT * 1.3); f = f * (.65 + .35 * b) + u * b * .25; }
    return f;
  }
  if (uFlowT == 3) {
    float sp = .7 + .5 / (1. + r * uFScale / 2.), wob = .15 * sin(r * uFScale * 3. - tt * 1.5);
    return vec2(-u.y * sp + u.x * (wob - .12), u.x * sp + u.y * (wob - .12));
  }
  if (uFlowT == 4) {
    float a = .35 * sin(tt * .3);
    float gust = .55 + .45 * sin(x * uFk.z - tt * 2. + 1.5 * sin(y * uFk.y + tt * .4));
    float side = .25 * sin(x * uFk.x * 1.7 + y * uFk.w + tt);
    return vec2(cos(a) * gust - sin(a) * side, sin(a) * gust + cos(a) * side);
  }
  if (uFlowT == 5) {
    float kx = uFk.x * 2.2, ky = uFk.y * 1.7;
    float X = x * kx + tt * .4 + .8 * sin(y * ky * .45 + tt * .2);
    float Y = y * ky - tt * .3 + .8 * sin(x * kx * .45 - tt * .25);
    return vec2(sin(X) * cos(Y), -cos(X) * sin(Y)) * 1.2;
  }
  if (uFlowT == 6) return vec2(.55 * sin(y * uFk.y * 2.5 + tt * 2. + sin(x * uFk.z * 2.)), -(.75 + .35 * sin(x * uFk.x * 1.6 + tt * .7)));
  if (uFlowT == 7) {
    float ang = atan(d.y, d.x);
    float ridge = sin(2. * ang - log(r) * 2.5 * (uFScale / .005) + tt * .6);
    return vec2(-u.y * .85 + u.x * ridge * .55, u.x * .85 + u.y * ridge * .55);
  }
  if (uFlowT == 9) {
    // Fractal: the same swirl at half the size, again and again (as flowShape).
    vec2 s = vec2(0.); float nrm = 0., f = uFScale * 1.2, a = 1.;
    for (int k = 0; k < 6; k++) {
      if (k >= uOct) break;
      float th = float(k) * .9, c = cos(th), sn = sin(th);
      float X = f * (x * c + y * sn) + tt * (.6 + .3 * float(k)), Y = f * (-x * sn + y * c) - tt * .5;
      float cX = cos(X), sX = sin(X), cY = cos(Y), sY = sin(Y);
      s += a * vec2(cX * cY * sn - sX * sY * c, -(cX * cY * c + sX * sY * sn));
      nrm += a; f *= 2.; a *= .55;
    }
    return s / nrm * 1.6;
  }
  if (uFlowT == 8) {
    // The fluid's grid, bilinear as Fluid.sample does it.
    vec2 g = q / uFluidC - .5, f = floor(g), s = g - f;
    ivec2 i0 = ivec2(f);
    vec2 a = fluidAt(i0), b = fluidAt(i0 + ivec2(1, 0)), c = fluidAt(i0 + ivec2(0, 1)), e = fluidAt(i0 + ivec2(1, 1));
    return (a + (b - a) * s.x) * (1. - s.y) + (c + (e - c) * s.x) * s.y;
  }
  return vec2(0.);
}

// The forces and the move for particle i, in the CPU step's order. False: a
// resting one stayed put. C (age, span, tone, rnd) changes only when an
// attractor swallows it (uSwallow), which starts it again at an edge.
bool simMove(int i, inout vec2 p, inout vec2 v, vec4 A, vec4 B, inout uint st, inout vec4 C){
  int band = i - (i / 3) * 3;
  float pz = A.z;
  bool resting = A.w > 3.5;
  bool homed = (resting ? A.w - 4. : A.w) < .5;

  vec2 a = (vec2(rnd(st), rnd(st)) - .5) * uJit + uGrav;
  if (uFlow > 0.) {
    vec2 f = flowAt(p);
    if (uTick != 0.) { float c = cos(uTick), s = sin(uTick); f = vec2(f.x * c - f.y * s, f.x * s + f.y * c); }
    if (uFlowT != 2) a += (f * uFlow * .9 - v) * .06; else a += f * uFlow * .05;
  }
  if (uSwarm == 1 || uHuntN > 0) a += B.xy;
  vec2 c = uView * .5;
  if (uPitK > 0.) {
    float e = pitchAt(pitchPos(i, p)) * uPitK;
    if (uPitJ > 0.) {
      // A launch off the floor as high as its pitch is loud (see cpuMove).
      float u = p.x / uView.x * 2. - 1., top = uFloorY - uBowlD * u * u;
      if (p.y < top - 6.) a.y += uPitJ * (11. / 12.);
      else if (e > .02 && v.y > -.5) {
        float up = sqrt(2. * uPitJ * min(1.2, e) * (.3 + .55 * C.w) * top / max(.05, uSpeed));
        if (v.y > -up) a.y += (-up - v.y) / uDt;
      }
    } else if (e > .003) {
      if (uPitMove == 0) a.y -= e * .4;
      else if (uPitMove == 1) { vec2 d = p - c; a += d / (length(d) + 1.) * e * .4; }
      else a += (vec2(rnd(st), rnd(st)) - .5) * e * 1.5;
    }
  }
  if (uHomeK > 0. && homed) {
    vec2 tg = uWordScale == 1. ? A.xy : c + (A.xy - c) * uWordScale;
    if (uPlace == 1) tg = placed(tg);
    a += (tg - p) * uHomeK - v * uHomeDamp;
    if (uHop > 0.) {
      float li = min(uHopR.z - 1., floor((A.x - uHopR.x) / (uHopR.y - uHopR.x + .01) * uHopR.z));
      if (li == uHopR.w) a.y -= uHop;
    }
    if (uShiver > 0.) a += (vec2(rnd(st), rnd(st)) - .5) * uShiver;
  }
  if (uEnt > 0.) { vec2 e = uPlace == 1 ? placed(A.xy) : A.xy; a += ((e - p) * .06 - v * .4) * uEnt; }
  a += uWind;
  for (int k = 0; k < ${SIM_MAX_HANDS}; k++) {
    if (k >= uNHand) break;
    vec2 d = p - uHand[k]; float d2 = dot(d, d);
    if (d2 > uHandR * uHandR) continue;
    float dl = sqrt(d2) + .001;
    float f = uHandF * (1. - dl / uHandR) * min(1., dl / 10.);
    vec2 nn = d / dl;
    if (uHandMode == 1) a -= nn * f; else if (uHandMode == 2) a += nn * f; else a += vec2(-nn.y - nn.x * .2, nn.x - nn.y * .2) * f;
  }
  for (int k = 0; k < ${SIM_MAX_SWEEP}; k++) {
    if (k >= uNSw) break;
    vec2 d = p - uSw[k].xy; float d2 = dot(d, d); float r = uSwR[k];
    if (d2 > r * r) continue;
    float kk = (1. - sqrt(d2) / r) * .12 * uSwK;
    a += (uSw[k].zw - v) * kk;
  }
  for (int k = 0; k < ${SIM_MAX_PULL}; k++) {
    if (k >= uNPull) break;
    vec2 d = uPull[k].xy - p; float dl = length(d) + .001;
    if (dl > uPull[k].z) continue;
    float f = uPull[k].w * min(1., dl / 12.) * (1. - dl / uPull[k].z * .5);
    a += d / dl * f;
  }
  if (uScopeK > 0.) {
    // To the nearest point on the figure's line, then along it, like a scope's trace.
    vec2 best = uScope[0], tg = vec2(1., 0.); float bd = 1e20;
    for (int k = 0; k < ${SCOPE_PTS}; k++) {
      vec2 a0 = uScope[k], sg = uScope[(k + 1) % ${SCOPE_PTS}] - a0;
      float u = clamp(dot(p - a0, sg) / (dot(sg, sg) + 1e-6), 0., 1.);
      vec2 q = a0 + sg * u; vec2 d = q - p; float dd = dot(d, d);
      if (dd < bd) { bd = dd; best = q; tg = sg / (length(sg) + 1e-6); }
    }
    vec2 d = best - p; float dl = sqrt(bd) + .001;
    a += d / dl * uScopeK * min(1., dl / 20.) + tg * uScopeK * .3;
  }
  if (uCh.z > 0. || uCh.w > 0.) {
    // Chladni: towards the plate's still lines; a kick (w) shakes them off, every way.
    float X = p.x / uView.x, Y = p.y / uView.y, P = 3.14159265, n = uCh.x, m = uCh.y;
    float sn = sin(n * P * X), sm = sin(m * P * X), tn = sin(n * P * Y), tm = sin(m * P * Y);
    float u = sn * tm - sm * tn;
    vec2 g = vec2(n * P * cos(n * P * X) * tm - m * P * cos(m * P * X) * tn, m * P * sn * cos(m * P * Y) - n * P * sm * cos(n * P * Y));
    a += -u * g / (length(g) + .001) * uCh.z;
    if (uCh.w > 0.) { float an = fract(sin(dot(p, vec2(12.9898, 78.233)) + uCh.w * 91.7) * 43758.5453) * 6.2831853; a += vec2(cos(an), sin(an)) * uCh.w; }
  }
  // Show the instruments, experimental. Pluck: the particles along a ringing string sway, a wave along it.
  for (int k = 0; k < ${EXP_MAX}; k++) {
    if (k >= uPkN) break;
    vec4 q = uPk[k]; float dx = (p.x - q.x) / uExp.w;
    a.x += sin(p.y * q.w + q.z) * q.y * exp(-dx * dx);
  }
  // Sparks: thrown out from where a note played.
  for (int k = 0; k < ${EXP_MAX}; k++) {
    if (k >= uSpN) break;
    vec4 q = uSp[k]; vec2 d = p - q.xy; float l = length(d);
    if (l < q.z && l > .5) a += d / l * q.w * (1. - l / q.z);
  }
  // Melody path: after the leader, to where the last note played.
  if (uPath.w > 0.) {
    vec2 d = uPath.xy - p; float l = length(d) + .001;
    if (l < uPath.z) a += d / l * uPath.w * min(1., l / 12.) * (1. - l / uPath.z * .5);
  }
  // Pitch lift: high notes up, low ones down.
  a.y += uExp.x;
  // Equaliser: a column per instrument, low to high, filled as high as it's loud.
  if (uExp.y > .5) {
    int N = int(uExp.y + .5);
    int c = i - (i / N) * N;
    float cw = uView.x / float(N);
    float tx = (float(c) + .5 + (fract(C.w * 7.13) - .5) * .7) * cw;
    float ty = uView.y * (1. - .03 - C.w * uEq[c] * .9);
    a += clamp((vec2(tx, ty) - p) * .02, -1., 1.) * uExp.z;
  }
  for (int k = 0; k < ${SIM_MAX_PINCH}; k++) {
    if (k >= uNPinch) break;
    vec2 d = uPinch[k] - p;
    if (dot(d, d) > uHandR * uHandR * 4.) continue;
    a += d * .02 - v * .15;
  }
  for (int k = 0; k < ${SIM_MAX_WELLS}; k++) {
    if (k >= uNWl) break;
    vec2 d = p - uWl[k].xy; float dl = length(d) + .001;
    if (dl > uWellR * 3.) continue;
    float f = uWellF * exp(-dl / uWellR) * min(1., dl / 18.); vec2 nn = d / dl;
    int kind = int(uWl[k].z);
    if (kind == 1) {
      a -= nn * f;
      if (uSwallow == 1 && dl < 28.) {
        // Swallowed at the core: back in from a random edge, as on the CPU.
        float e = rnd(st) * 4., u = rnd(st);
        p = vec2(e < 2. ? u * uView.x : e < 3. ? 1. : uView.x - 1., e < 1. ? 1. : e < 2. ? uView.y - 1. : u * uView.y);
        v = vec2(0.);
        C.x = 0.;
        C.w = rnd(st);
        C.y = uLife > 0. ? uLife * (.5 + rnd(st)) : 0.;
      }
    } else if (kind == 2) a += nn * f; else a += vec2(-nn.y - nn.x * .25, nn.x - nn.y * .25) * f;
  }
  if (uTension > 0.) a += (c - p) * .0009 * uTension + (vec2(rnd(st), rnd(st)) - .5) * .5 * uTension;
  vec2 dc = p - c; float dcl = length(dc) + 1.; vec2 uc = dc / dcl;
  float mn = min(uView.x, uView.y);
  if (uKick != 0.) a += uc * uKick * uKickB[band] * min(1., dcl / (mn * .5));
  if (uSwirl != 0.) a += vec2(-uc.y, uc.x) * uSwirl * uSwirlB[band] * min(1., dcl / (mn * .4));
  if (uPtrMode > 0) {
    vec2 d = p - uPtr.xy; float d2 = dot(d, d);
    if (d2 < uPtr.z * uPtr.z) {
      float dl = sqrt(d2) + .001;
      float f = (1. - dl / uPtr.z) * uPtr.w * (uDepth > 0. ? max(.1, 1. + (pz * 1.5 - .75) * uDepth) : 1.);
      vec2 nn = d / dl;
      if (uPtrMode == 1) a += nn * f;
      else if (uPtrMode == 2) a -= nn * f * .6;
      else a += vec2(-nn.y - nn.x * .25, nn.x - nn.y * .25) * f;
    }
  }
  if (uWhirl > 0.) a += vec2(-uc.y - uc.x * .2, uc.x - uc.y * .2) * uWhirl;
  if (uGatOn == 1) {
    // uGat: x, y, reach, min. uGat2: core, held, implode, force.
    vec2 d = p - uGat.xy; float dl = length(d) + .001;
    if (dl < uGat.z || uGat.w > 0.) {
      bool held = uGat2.y > .5;
      float f = max(uGat.w, 1. - dl / uGat.z) * uGat2.w * (uGat2.z > .5 ? .55 : 1.);
      vec2 nn = d / dl;
      // (i × 0.618034) mod 1, as the CPU spreads them, done in whole numbers so it stays exact.
      uint ui = uint(i);
      float g = float((((ui * 618u) % 1000u) * 1000u + ui * 34u) % 1000000u) / 1e6;
      float rest = held ? 0. : uGat2.x * sqrt(g);
      float pull = held ? min(1., dl / uGat2.x) : clamp((dl - rest) / 40., -1., 1.);
      float spin = held ? .3 : .25 * min(1., rest / uGat2.x + .2);
      float drag = held ? .08 : .12;
      a += (vec2(-nn.x * 1.2 * pull - nn.y * spin, -nn.y * 1.2 * pull + nn.x * spin)) * f - v * drag * f;
    }
  }
  for (int k = 0; k < ${SIM_MAX_WAVES}; k++) {
    if (k >= uNWv) break;
    vec4 W = uWa[k], W2 = uWb[k], W3 = uWc[k];
    int kind = int(W2.z);
    float band2 = W.w;
    if (kind == 5) {
      float along = W3.x == 0. ? p.x : p.y;
      float off = along - W.z;
      if (abs(off) < band2) {
        float prof = W2.w > .5 ? sin(off / band2 * 3.14159265) * .7 : 1. - abs(off) / band2;
        float f = prof * W2.x * 1.6 * W2.y * W3.y;
        if (W3.x == 0.) a.x += f; else a.y += f;
      }
      continue;
    }
    vec2 d = p - W.xy; float dl = length(d) + .001, off = dl - W.z;
    if (abs(off) >= band2) continue;
    vec2 nn = d / dl; float edge = 1. - abs(off) / band2;
    float wob = sin(off / band2 * 3.14159265);
    float f;
    if (W2.w > .5 && kind != 3) {
      float m = 1.;
      if (kind == 4) m = pow(max(0., cos(3. * (atan(d.y, d.x) - W3.x))), 6.) * 2.5;
      f = wob * W2.x * .7 * m * (kind == 2 ? -1. : 1.);
    } else if (kind == 1) f = wob * W2.x * .9;
    else if (kind == 2) f = -edge * W2.x * 1.4;
    else if (kind == 3) { float t2 = edge * W2.x * 1.6 * W2.y * W3.y; a += vec2(-nn.y, nn.x) * t2; continue; }
    else if (kind == 4) f = edge * W2.x * 3. * pow(max(0., cos(3. * (atan(d.y, d.x) - W3.x))), 6.);
    else f = edge * W2.x * 2.2;
    a += nn * f * W2.y;
  }
  if (resting && uRestHold > 0. && dot(vec2(a.x, a.y - uGrav.y), vec2(a.x, a.y - uGrav.y)) < uRestHold) return false;
  float dmp = uAux == 1 && B.z > 0. ? B.z : uDamp;
  // Launched particles coast (resident: worked out here from the age).
  if (uCoast == 1 && C.x < 62.) dmp = 1. - (1. - uDamp) * (.12 + .88 * max(0., (C.x - 32.) / 30.));
  v = (v + a * uDt) * pow(dmp, uDt);
  float zs = 1.;
  if (uDepth > 0.) { float base = .35 + pz; zs = uDepth <= 1. ? 1. + (base - 1.) * uDepth : pow(base, uDepth); }
  p += v * uSpeed * zs * uDt;
  return true;
}

#ifndef RESIDENT
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 S = texelFetch(uS, ip, 0);
  vec4 A = texelFetch(uA, ip, 0);
  if (abs(A.w - 2.) < .5) { o = S; return; } // waiting, fading out or held by the CPU this frame
  vec4 B = uAux == 1 ? texelFetch(uB, ip, 0) : vec4(0.);
  int i = ip.y * uSide + ip.x;
  uint st = pcg(uint(i)) ^ (uFrame * 2654435761u);
  vec2 p = S.xy, v = S.zw;
  vec4 C = vec4(0.);
  o = simMove(i, p, v, A, B, st, C) ? vec4(p, v) : vec4(p, 1e30, 0.); // 1e30: SIM_STAYED
}
#else
// Resident: the particles live here between frames. Births from the
// emitter, ageing, keep fresh and lifespans, the forces and the move, then
// the edges: the CPU step's per-particle work, in its order.
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
// What happened to it this step, for the CPU (sounds, bursts of children):
// kind (0 nothing, 1 hit a wall or obstacle, 2 end of life, 3 a child's end,
// 4 a child left the screen, 5 brushed an edge or obstacle), how hard, normal.
layout(location = 3) out vec4 o3;
uniform sampler2D uC, uG;
uniform int uEvOn; // 1 hits, 2 ends of life, 4 sounds
uniform float uMeanV; // the crowd's mean speed (for how loud a brush is)
uniform int uSndEdge; // a sound where they wrap round the edge
uniform vec2 uFxA; uniform float uFxJit; // face sparks' drift
// Hunters: the first uHuntN particles; each chases its prey (x: its number, y: on a catch, how hard prey flee).
uniform int uHuntEat;
uniform vec4 uHunt[${HUNT_MAX}];
uniform float uHuntSee, uHuntCruise;
// Piles: grains at rest per floor column (a frame old), each column's cell and a grain's height.
uniform int uPile, uPileN;
uniform sampler2D uPileT;
uniform float uPileCell, uPileGrain;
void ev(float kind, float k, vec2 nn){ if (o3.x == 0. || kind == 1. || kind > 1.5 && kind < 4.5) o3 = vec4(kind, k, nn); }
// Termites: what each did to the grains this frame (STEER_FS), told to the CPU as event 6.
uniform sampler2D uMem;
uniform int uMemEv;
uniform int uEdge, uLifeOn, uEmit, uEmitOut, uEnter;
uniform float uRenewP, uFadeIn, uFadeOut, uEmitR, uEmitAng, uCamA;
uniform vec2 uEmitP; // chance of being born: waiting, or (more births than waiting) alive
uniform vec2 uEmitXY;
uniform vec3 uLaunch; // speed, direction, spread (radians)
uniform vec3 uPtrAt; // x, y, on (for the pointer emitter)
float pileTop(int c){
  c = clamp(c, 0, uPileN - 1);
  float u = ((float(c) + .5) * uPileCell) / uView.x * 2. - 1.;
  return uFloorY - uBowlD * u * u - texelFetch(uPileT, ivec2(c, 0), 0).x * uPileGrain;
}
uniform sampler2D uOb, uSt; // obstacle field (distance, normal); stones (x, y, r)
uniform int uObOn, uHitOb, uNSt;
uniform float uObCell, uObM, uObF, uObIn, uStM;
// hitResp(): off a wall with normal nn. Returns how hard it hit.
float hitResp(inout vec2 v, vec2 nn, inout float rest){
  float vn = dot(v, nn);
  if (vn >= 0.) return 0.;
  if (uHitDo >= 2) { v = vec2(0.); rest = 1.; return -vn; } // stick, or a pile's floor
  vec2 tv = v - vn * nn;
  float keep = 1. - uHitFric * (uHitDo == 1 ? .3 : 1.);
  float b = uHitDo == 0 ? uHitBounce : 0.;
  v = tv * keep - vn * nn * b;
  return -vn;
}
// launch(): a gentle random drift, plus the Launch settings.
vec2 launchV(inout uint st){
  vec2 v = (vec2(rnd(st), rnd(st)) - .5) * .4;
  if (uLaunch.x <= 0.) return v;
  float a = uLaunch.y + (rnd(st) - .5) * uLaunch.z;
  float sp = uLaunch.x * (.6 + rnd(st) * .8);
  return v + vec2(cos(a), sin(a)) * sp;
}
vec4 G; // gl, gone, waiting (dead), stuck
// rebirth(): a new life.
void rebirth(inout vec4 C, inout uint st){
  G.w = 0.;
  C.x = 0.;
  C.w = rnd(st);
  C.y = uLife > 0. ? uLife * (.5 + rnd(st)) : 0.;
}
// emitOne(): where the emitter puts a newborn, and which way is out.
void emitAt(inout vec2 p, inout vec2 v, inout vec4 C, inout uint st){
  vec2 q = uEmitXY, nn = vec2(0.);
  float a = rnd(st) * 6.28318531;
  if (uEmit == 1) { nn = vec2(cos(a), sin(a)); q += nn * 2.; }
  else if (uEmit == 2) { q = uPtrAt.z > .5 ? uPtrAt.xy : uView * .5; nn = vec2(cos(a), sin(a)); }
  else if (uEmit == 3) {
    float u = (rnd(st) - .5) * 2. * uEmitR;
    q += vec2(cos(uEmitAng), sin(uEmitAng)) * u;
    float side = rnd(st) < .5 ? -1. : 1.;
    nn = vec2(-sin(uEmitAng), cos(uEmitAng)) * side;
  } else if (uEmit == 4 || uEmit == 5) {
    float rr = uEmit == 5 ? uEmitR : uEmitR * sqrt(rnd(st));
    nn = vec2(cos(a), sin(a));
    q += nn * rr;
  } else if (uEmit == 6) {
    for (int k = 0; k < 8; k++) {
      int side = int(rnd(st) * 4.);
      q = vec2(side == 0 ? 0. : side == 1 ? uView.x - .5 : rnd(st) * uView.x, side == 2 ? 0. : side == 3 ? uView.y - .5 : rnd(st) * uView.y);
      nn = vec2(side == 0 ? 1. : side == 1 ? -1. : 0., side == 2 ? 1. : side == 3 ? -1. : 0.);
      if (uCamA == 0.) break;
      // The screen's edge as you see it, turned back into the field.
      float c = cos(-uCamA), sn = sin(-uCamA);
      vec2 d = q - uView * .5;
      q = uView * .5 + vec2(d.x * c - d.y * sn, d.x * sn + d.y * c);
      nn = vec2(nn.x * c - nn.y * sn, nn.x * sn + nn.y * c);
      if (q.x >= 0. && q.y >= 0. && q.x < uView.x && q.y < uView.y) break;
    }
    q = clamp(q, vec2(0.), uView - .5);
  }
  p = q;
  rebirth(C, st);
  C.x = uFadeIn * .7; // born visible
  v = launchV(st);
  if (uEmitOut == 1) {
    float sp = (uLaunch.x > 0. ? uLaunch.x : 1.5) * (.6 + rnd(st) * .8);
    float spread = min(uLaunch.z, 6.28318531 * .5) * (rnd(st) - .5);
    float c = cos(spread), sn = sin(spread);
    v = vec2(nn.x * c - nn.y * sn, nn.x * sn + nn.y * c) * sp;
  }
}
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 S = texelFetch(uS, ip, 0);
  vec4 A = texelFetch(uA, ip, 0);
  vec4 C = texelFetch(uC, ip, 0);
  G = texelFetch(uG, ip, 0);
  o = S; o1 = C; o2 = G; o3 = vec4(0.);
  int i = ip.y * uSide + ip.x;
  uint st = pcg(uint(i)) ^ (uFrame * 2654435761u);
  vec2 p = S.xy, v = S.zw;
  bool dead = G.z > .5;
  if (uMemEv == 1 && !dead) { vec4 Mm = texelFetch(uMem, ip, 0); if (Mm.w > .5) o3 = vec4(6., Mm.w, Mm.z, 0.); }
  // Flags from the CPU (A.w): a child (1, 2; 3 an old one on its way out) or a face spark (16).
  int kid = int(A.w) & 15;
  bool spark = int(A.w) >= 16;
  if ((kid > 0 || spark) && !dead) {
    // Children and sparks: a short life, then they wait for the CPU to send them out again.
    C.x += uDt;
    if (C.x >= C.y) {
      G.z = 1.; G.w = 0.;
      if (kid > 0 && (uEvOn & 2) != 0) ev(3., float(kid), v);
      o = vec4(p, v); o1 = C; o2 = G;
      return;
    }
    if (spark) v += uFxA + (vec2(rnd(st), rnd(st)) - .5) * uFxJit;
  }
  // The emitter: waiting ones first, then (more births than waiting) the
  // living, by chance at the CPU's count.
  if (kid == 0 && !spark && uEmit > 0 && rnd(st) < (dead ? uEmitP.x : uEmitP.y)) { emitAt(p, v, C, st); dead = false; G.z = 0.; }
  if (dead) return;
  // Keep fresh: a trickle picked to fade out and start over (by chance, at
  // the CPU's rate).
  bool plain = kid == 0 && !spark;
  if (plain && uRenewP > 0. && C.y <= 0. && rnd(st) < uRenewP) C.y = C.x + uFadeOut;
  if (plain) C.x += uDt;
  if (!plain) {}
  else if (uLifeOn == 1 && (C.y <= 0. || C.x >= C.y)) {
    if (C.y > 0. && (uEvOn & 2) != 0) ev(2., 1., p); // where it ended (it starts again elsewhere)
    if (C.y > 0. && uEmit > 0) {
      // Wait for the emitter.
      G.z = 1.;
      o1 = C; o2 = G;
      o = vec4(p, v);
      return;
    } else if (C.y > 0.) {
      // End of life: start again somewhere new.
      p = vec2(rnd(st), rnd(st)) * uView;
      rebirth(C, st);
      v = launchV(st);
    } else {
      // Lifespan just switched on: stay visible, at a random point in life.
      rebirth(C, st);
      C.x = uFadeIn + rnd(st) * max(0., C.y - uFadeIn - uFadeOut);
    }
  } else if (uLifeOn == 0 && C.y > 0. && C.x >= C.y && plain) {
    // Faded out (keep fresh): starts again somewhere new and fades in.
    p = vec2(rnd(st), rnd(st)) * uView;
    rebirth(C, st);
    v = launchV(st);
  }
  // Stuck to a wall (G.w): stays unless pushed harder than it holds.
  A.w = (G.w > .5 ? 4. : 0.) + (plain ? 0. : 1.);
  vec4 B = uSwarm == 1 ? texelFetch(uB, ip, 0) : vec4(0.);
  vec2 hb = vec2(0.);
  if (uHuntN > 0) {
    // Hunters chase their prey; prey near a hunter flee (predatorForces()).
    if (i < uHuntN) {
      vec4 H = uHunt[i];
      vec2 q = texelFetch(uS, ivec2(int(H.x) % uSide, int(H.x) / uSide), 0).xy - p;
      float d = length(q) + 1e-6;
      hb = (q / d * uHuntCruise - v) * .08 - B.xy;
    } else {
      for (int k = 0; k < ${HUNT_MAX}; k++) {
        if (k >= uHuntN) break;
        vec4 H = uHunt[k];
        vec2 hp = texelFetch(uS, ivec2(k % uSide, k / uSide), 0).xy;
        vec2 e = p - hp;
        float e2 = dot(e, e);
        if (int(H.x) == i && e2 < 36. && uHuntEat == 1) {
          // Eaten: back somewhere else at random.
          p = vec2(rnd(st), rnd(st)) * uView; v = vec2(0.);
          e = p - hp; e2 = dot(e, e);
        }
        if (e2 >= uHuntSee * uHuntSee || e2 < .01) continue;
        float l = sqrt(e2);
        hb += e * (pow(1. - l / uHuntSee, 2.) * .45 * H.y) / l;
      }
    }
    B.xy += hb;
  }
  vec2 p0 = p;
  if (!simMove(i, p, v, A, (uSwarm == 1 || uHuntN > 0) ? B : vec4(0.), st, C)) { o = vec4(p, 0., 0.); o1 = C; o2 = G; return; }
  G.w = 0.;
  if (uHitW > 0) {
    // The floor (a bowl curves up to the sides), a ceiling, and walls for a box.
    float fy = uFloorY;
    vec2 hn = vec2(0., -1.);
    if (uHitW == 3) {
      float u = p.x / uView.x * 2. - 1.;
      fy = uFloorY - uBowlD * u * u;
      float sl = (-uBowlD * 2. * u * 2.) / uView.x;
      float l = length(vec2(sl, 1.));
      hn = vec2(sl / l, -1. / l);
    }
    float hit = 0.;
    vec2 hnn = hn;
    if (uPile == 1) {
      // A heap in each narrow column: land on its top, or roll down its side.
      int c = int(p.x / uPileCell);
      float top = pileTop(c);
      if (p.y >= top && p0.y <= top + uPileGrain * 2.) {
        float lo = c > 0 ? pileTop(c - 1) : -1e9, ro = c < uPileN - 1 ? pileTop(c + 1) : -1e9;
        bool right = ro > lo || (ro == lo && rnd(st) < .5);
        if (max(lo, ro) - top > uPileGrain * 1.5) {
          p.x += (right ? 1. : -1.) * uPileCell; p.y = top;
          v = vec2((right ? 1. : -1.) * .4, .3);
        } else {
          p.y = top;
          hit = max(0., v.y);
          v = vec2(0.);
          G.w = 2.;
        }
      } else if (p.y > fy) { p.y = fy; hit = hitResp(v, hn, G.w); }
    } else if (p.y > fy) { p.y = fy; hit = hitResp(v, hn, G.w); }
    if (p.y < 0. && uEmit == 0) { p.y = 0.; hit = max(hit, hitResp(v, vec2(0., 1.), G.w)); }
    if (uHitW == 2) {
      if (p.x < 0.) { p.x = 0.; hit = max(hit, hitResp(v, vec2(1., 0.), G.w)); hnn = vec2(1., 0.); }
      else if (p.x >= uView.x) { p.x = uView.x - .5; hit = max(hit, hitResp(v, vec2(-1., 0.), G.w)); hnn = vec2(-1., 0.); }
    }
    if (hit > 0. && (uEvOn & 1) != 0) ev(1., hit, hnn);
    if (G.w > .5) { o = vec4(p, v); o1 = C; o2 = G; return; }
  }
  if (p.x < 0. || p.x >= uView.x || p.y < 0. || p.y >= uView.y) {
    float sk = min(1., length(v) / (uMeanV * 2. + .5));
    if (kid > 0 && kid < 3) {
      // Children that leave the screen are done (no wrapping back in).
      G.z = 1.;
      if ((uEvOn & 2) != 0) ev(4., 0., vec2(0.));
      o = vec4(clamp(p, vec2(0.), uView - 1.), v); o1 = C; o2 = G;
      return;
    } else if (uEmit > 0) {
      // Emitted ones leave for good and wait to be emitted again.
      G.z = 1.;
      p = clamp(p, vec2(0.), uView - 1.);
    } else if (uEdge == 1) {
      if ((uEvOn & 4) != 0) ev(5., sk, vec2(0.));
      if (p.x < 0. || p.x >= uView.x) v.x = -v.x;
      if (p.y < 0. || p.y >= uView.y) v.y = -v.y;
      p = clamp(p, vec2(0.), uView - .5);
    } else if (uEnter == 1) {
      // Back in at an edge where the current flows inwards.
      bool found = false;
      for (int k = 0; k < 12; k++) {
        int side = int(rnd(st) * 4.);
        vec2 q = vec2(side == 0 ? .5 : side == 1 ? uView.x - .5 : rnd(st) * uView.x, side == 2 ? .5 : side == 3 ? uView.y - .5 : rnd(st) * uView.y);
        vec2 f = flowAt(q);
        float m = length(f);
        if (m == 0.) m = 1.;
        vec2 cs = f / m;
        float inward = side == 0 ? cs.x : side == 1 ? -cs.x : side == 2 ? cs.y : -cs.y;
        if (inward < .3) continue;
        p = q;
        v = cs * .5;
        rebirth(C, st);
        C.x = uFadeIn * .6;
        found = true;
        break;
      }
      if (!found) { p = vec2(rnd(st), rnd(st)) * uView; rebirth(C, st); }
    } else {
      if (uSndEdge == 1 && (uEvOn & 4) != 0) ev(5., sk, vec2(0.));
      p -= uView * floor(p / uView);
      p = mix(p, vec2(0.), vec2(greaterThanEqual(p, uView)));
    }
  }
  if (uObOn == 1) {
    ivec2 gc = ivec2(p / uObCell);
    ivec2 gs = textureSize(uOb, 0);
    if (p.x > -uObCell && p.y > -uObCell && gc.x < gs.x && gc.y < gs.y) {
      vec3 ob = texelFetch(uOb, gc, 0).xyz;
      float d = ob.x;
      vec2 nn = ob.yz;
      if (uHitOb == 1) {
        // Solid: bounce, slide or stick on the edge.
        if (d < 1.5) { p += nn * (1.5 - d); float hk = hitResp(v, nn, G.w); if (hk > 0. && (uEvOn & 1) != 0) ev(1., hk, nn); }
      } else if (d < uObM) {
        float near = 1. - max(0., d) / uObM;
        float vn = dot(v, nn);
        if (vn < -(uMeanV * .6 + .05) && (uEvOn & 4) != 0) ev(5., min(1., -vn / (uMeanV * 2. + .5)), nn);
        if (vn < 0.) v -= vn * nn * min(1., near * uObF) * uObIn;
        v += nn * near * near * .3 * uObF * uDt;
        if (d < 0.) p += nn * min(-d + 1., 6. * uDt);
      }
    }
  }
  // Stones: the particles part round them.
  for (int k = 0; k < uNSt; k++) {
    vec3 sn = texelFetch(uSt, ivec2(k, 0), 0).xyz;
    vec2 dd = p - sn.xy;
    float reach = sn.z + uStM;
    if (abs(dd.x) > reach || abs(dd.y) > reach) continue;
    float q = dot(dd, dd);
    if (q >= reach * reach) continue;
    float dist = sqrt(q);
    if (dist == 0.) dist = 1.;
    vec2 nn = dd / dist;
    float d = dist - sn.z;
    float near = 1. - max(0., d) / uStM;
    float vn = dot(v, nn);
    if (vn < -(uMeanV * .6 + .05) && (uEvOn & 4) != 0) ev(5., min(1., -vn / (uMeanV * 2. + .5)), nn);
    if (vn < 0.) v -= vn * nn * min(1., near);
    v += nn * near * near * .3 * uDt;
    if (d < 0.) p += nn * min(-d + 1., 10. * uDt);
  }
  o = vec4(p, v);
  o1 = C;
  o2 = G;
}
#endif
`;

// Flocking, as swarmForces() does it: the living sorted by grid cell (then
// highest number first, the order the CPU's cell lists keep), each cell's
// span found in the sorted list, then each particle looks through its own
// and the eight cells round it, at most 14 flockmates.
const FLOCK_HEAD = `#version 300 es
precision highp float;
precision highp int;
out vec4 o;
uniform sampler2D uS, uG, uK;
uniform int uSide, uKW, uN;
uniform float uRange;
uniform int uCols, uRows;
const float NONE = 1e9;
vec4 sAt(int i){ return texelFetch(uS, ivec2(i % uSide, i / uSide), 0); }
vec2 kAt(int s){ return texelFetch(uK, ivec2(s % uKW, s / uKW), 0).xy; }
`;
// The keys: (cell, number), the waiting ones last.
const KEY_FS = FLOCK_HEAD + `
uniform int uClip;
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int s = ip.y * uKW + ip.x;
  o = vec4(NONE, float(s), 0., 0.);
  if (s >= uN) return;
  ivec2 q = ivec2(s % uSide, s / uSide);
  if (texelFetch(uG, q, 0).z > .5) return;
  vec2 p = texelFetch(uS, q, 0).xy;
  // Drawing a grid of cells: those off the grid are left out, not put in its edge cells.
  if (uClip == 1 && (p.x < 0. || p.y < 0. || p.x >= float(uCols) * uRange || p.y >= float(uRows) * uRange)) return;
  int cx = min(uCols - 1, max(0, int(p.x / uRange)));
  int cy = min(uRows - 1, max(0, int(p.y / uRange)));
  o.x = float(cy * uCols + cx);
}`;
// One step of a bitonic sort.
const SORT_FS = FLOCK_HEAD + `
uniform int uKs, uJs;
bool before(vec2 a, vec2 b){ return a.x < b.x || (a.x == b.x && a.y > b.y); }
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int s = ip.y * uKW + ip.x;
  int l = s ^ uJs;
  vec2 a = kAt(s), b = kAt(l);
  bool up = (s & uKs) == 0;
  bool lo = l > s;
  bool take = lo == up ? before(b, a) : before(a, b);
  o = vec4(take ? b : a, 0., 0.);
}`;
// Each cell's span in the sorted list: [start, end).
const SPAN_FS = FLOCK_HEAD + `
uniform int uT, uSW;
int lower(float c){
  int lo = 0, hi = uT;
  while (lo < hi) { int m = (lo + hi) >> 1; if (kAt(m).x < c) lo = m + 1; else hi = m; }
  return lo;
}
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int c = ip.y * uSW + ip.x;
  o = vec4(float(lower(float(c))), float(lower(float(c + 1))), 0., 0.);
}`;
// Steering (fieldstyles.ts steer, steerRivals, steerMycelium, steerAnts,
// steerTermites) and the fireflies' clocks: run before the step, from the
// last one's state; a new heading (and, for mycelium, a jump) into S, and each
// particle's memory into M: x its blink phase, y what it carries (+ 2 × its
// wait), z the cell it stands on, w what it did there (termites: 1 picked a
// grain up, 2 + q dropped it in the q-th cell round).
const STEER_FS = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 oM;
uniform sampler2D uS, uC, uG, uM, uT;
uniform int uSide, uN, uMode, uFF, uEvery, uFoodN, uBeat;
uniform uint uFrame;
uniform float uTc, uTurn, uDtS, uPull, uToward, uReach;
uniform vec3 uLook;
uniform ivec2 uTn;
uniform vec2 uNest;
uniform vec2 uFood[8];
uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(inout uint st){ st = pcg(st); return float(st) / 4294967296.; }
// The trail grid, sampled smoothly between cell centres (fieldstyles.ts sample).
vec4 tr(vec2 q){
  vec2 g = q / uTc - .5;
  vec2 f = floor(g);
  ivec2 c = ivec2(f);
  vec2 t = g - f;
  ivec2 m = uTn - 1;
  vec4 a = texelFetch(uT, clamp(c, ivec2(0), m), 0), b = texelFetch(uT, clamp(c + ivec2(1, 0), ivec2(0), m), 0);
  vec4 d = texelFetch(uT, clamp(c + ivec2(0, 1), ivec2(0), m), 0), e = texelFetch(uT, clamp(c + ivec2(1, 1), ivec2(0), m), 0);
  return mix(mix(a, b, t.x), mix(d, e, t.x), t.y);
}
vec4 cellAt(ivec2 c){ return texelFetch(uT, clamp(c, ivec2(0), uTn - 1), 0); }
float smell(int i, vec2 q){
  vec4 t = tr(q);
  if (uMode == 2) { int s = i % 3; float own = s == 0 ? t.x : s == 1 ? t.y : t.z; return own - .9 * (t.x + t.y + t.z - own); }
  return t.x;
}
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int i = ip.y * uSide + ip.x;
  vec4 S = texelFetch(uS, ip, 0), M = texelFetch(uM, ip, 0);
  o = S; oM = vec4(M.xyz, 0.);
  if (i >= uN || texelFetch(uG, ip, 0).z > .5) return;
  uint st = pcg(uint(i) * 7u + 3u) ^ (uFrame * 2246822519u);
  vec4 C = texelFetch(uC, ip, 0);
  if (uFF == 1) {
    float ph = M.x + uDtS * (6.28318531 * (.55 + .3 * C.w) + 1.4 * uPull * sin(uToward - M.x));
    if (uBeat == 1) ph += .6 * sin(-ph);
    oM.x = mod(ph, 6.28318531);
  }
  if (uMode == 0) return;
  vec2 p = S.xy, v = S.zw;
  float sp = length(v);
  float a = sp > 1e-4 ? atan(v.y, v.x) : rnd(st) * 6.28318531;
  if (uMode <= 2) {
    // Slime (and rivals, by species): turn toward the strongest smell ahead.
    float SA = uLook.x, SD = uLook.y;
    float f = smell(i, p + vec2(cos(a), sin(a)) * SD);
    float l = smell(i, p + vec2(cos(a - SA), sin(a - SA)) * SD);
    float r = smell(i, p + vec2(cos(a + SA), sin(a + SA)) * SD);
    if (f >= l && f >= r) a += (rnd(st) - .5) * .1;
    else if (l > r) a -= uTurn * uLook.z;
    else if (r > l) a += uTurn * uLook.z;
    else a += (rnd(st) - .5) * uTurn * uLook.z * 2.;
    sp = max(sp, .9);
  } else if (uMode == 3) {
    // Mycelium: only every uEvery-th grows (a tip).
    if (i % uEvery != 0) return;
    float SD = max(6., uTc * 2.2);
    float f = smell(i, p + vec2(cos(a), sin(a)) * SD);
    int tips = max(1, uN / uEvery);
    if (f > .4 && rnd(st) < .5) {
      // Ran into a vein: grows on as a branch of another tip.
      int j = min(uN - 1, int(rnd(st) * float(tips)) * uEvery);
      vec4 Sj = texelFetch(uS, ivec2(j % uSide, j / uSide), 0);
      p = Sj.xy;
      a = atan(Sj.w, Sj.z) + (rnd(st) < .5 ? -1. : 1.) * (.5 + rnd(st) * .5);
    } else if (rnd(st) < .004) {
      // Now and then it forks off another tip, at an angle.
      int j = min(uN - 1, int(rnd(st) * float(tips)) * uEvery);
      vec4 Sj = texelFetch(uS, ivec2(j % uSide, j / uSide), 0);
      if (j != i) { p = Sj.xy; a = atan(Sj.w, Sj.z) + (rnd(st) < .5 ? -1. : 1.) * (.6 + rnd(st) * .4); }
    } else {
      float l = smell(i, p + vec2(cos(a - .7), sin(a - .7)) * SD);
      float r = smell(i, p + vec2(cos(a + .7), sin(a + .7)) * SD);
      a += (rnd(st) - .5) * .12 + (l > r ? uTurn * .18 : r > l ? -uTurn * .18 : 0.);
    }
    sp = min(2.2, max(sp, .8));
  } else if (uMode == 4) {
    // Ants: searchers follow the food scent (g), carriers the home scent (r).
    bool carry = mod(M.y, 2.) > .5;
    const float SA = .55, SD = 14.;
    vec4 t0 = tr(p + vec2(cos(a), sin(a)) * SD), tl = tr(p + vec2(cos(a - SA), sin(a - SA)) * SD), tq = tr(p + vec2(cos(a + SA), sin(a + SA)) * SD);
    float f = carry ? t0.x : t0.y, l = carry ? tl.x : tl.y, r = carry ? tq.x : tq.y;
    if (f >= l && f >= r && f > .02) a += (rnd(st) - .5) * .12;
    else if (l > r + .01) a -= uTurn * .3;
    else if (r > l + .01) a += uTurn * .3;
    else a += (rnd(st) - .5) * .5;
    vec2 goal = uNest;
    if (!carry) {
      float best = 1e9;
      for (int k = 0; k < 8; k++) {
        if (k >= uFoodN) break;
        float d = distance(uFood[k], p);
        if (d < best) { best = d; goal = uFood[k]; }
      }
    }
    float want = atan(goal.y - p.y, goal.x - p.x);
    a += sin(want - a) * .03;
    if (distance(goal, p) < uReach) { carry = !carry; a += 3.14159265; }
    oM.y = carry ? 1. : 0.;
    sp = min(3., max(sp, 1.1));
  } else {
    // Termites: wander; pick up a grain where there is one, drop it next to another.
    a += (rnd(st) - .5) * .9;
    float m = M.y;
    bool carry = mod(m, 2.) > .5;
    float wait = floor(m / 2.);
    ivec2 c = ivec2(p / uTc);
    if (wait > 0.) wait -= 1.;
    else if (c.x > 0 && c.y > 0 && c.x < uTn.x - 1 && c.y < uTn.y - 1 && cellAt(c).x > .5) {
      if (!carry) { carry = true; wait = 12.; oM.w = 1.; }
      else {
        int k0 = int(rnd(st) * 8.);
        for (int k = 0; k < 8; k++) {
          int q = (k0 + k) % 8;
          ivec2 d = ivec2(q == 0 || q == 1 || q == 7 ? 1 : q == 3 || q == 4 || q == 5 ? -1 : 0, q == 1 || q == 2 || q == 3 ? 1 : q == 5 || q == 6 || q == 7 ? -1 : 0);
          if (cellAt(c + d).x < .5) { carry = false; wait = 12.; oM.w = 2. + float(q); a += 3.14159265; break; }
        }
      }
    }
    oM.y = (carry ? 1. : 0.) + 2. * min(127., wait);
    oM.z = float(c.y * uTn.x + c.x);
    sp = min(2.5, max(sp, 1.));
  }
  o = vec4(p, cos(a) * sp, sin(a) * sp);
}`;
// The fireflies' phases added up, in 256 slots.
const FF_VS = `#version 300 es
precision highp float;
uniform sampler2D uM, uG;
uniform int uSide;
out vec4 c;
void main(){
  int i = gl_VertexID;
  ivec2 q = ivec2(i % uSide, i / uSide);
  gl_PointSize = 1.;
  float ph = texelFetch(uM, q, 0).x;
  c = texelFetch(uG, q, 0).z > .5 ? vec4(0.) : vec4(sin(ph), cos(ph), 1., 0.);
  gl_Position = vec4((float(i % 256) + .5) / 256. * 2. - 1., 0., 0., 1.);
}`;
const FF_FS = `#version 300 es
precision highp float;
in vec4 c;
out vec4 o;
void main(){ o = c; }`;
// The moving shapes' homes (main.ts paramPoint, splitPoint, the glide), into
// A (x, y, depth; its flags kept), and the light on each and how much it faces
// you into L.
const SPEC_N = 96;
const HOMES_FS = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) out vec4 o;
layout(location = 1) out vec4 oL;
uniform sampler2D uA, uP, uQ, uF;
uniform int uSide, uN, uKind, uGeoT, uFacing, uSpecN, uLay, uPeaks;
uniform float uR, uSpin, uTime, uSpan, uYaw, uPitch, uLight, uGlide, uSplit, uCap, uGap, uW, uRingSpin;
uniform vec2 uC;
uniform float uSpec[${SPEC_N}], uPeak[${SPEC_N}];
// An animated model (uModel): each point's triangle (uTri: corners, s; uTb: u)
// over the posed vertices (uPV), centred on uMid and scaled by uMk, y up.
uniform sampler2D uTri, uTb, uPV;
uniform int uModel, uTS, uVS;
uniform vec3 uMid;
uniform float uMk;
// Fractals (uFrac): 1 the Sierpiński triangle, 2 the carpet, 3 the fern
// zooming in on uFz.xy by uFz.z a level, turning uFz.w, within reach uFL;
// 4 the Julia set's points (uJ, by cloud index in P.x).
uniform int uFrac;
uniform vec4 uFz;
uniform float uFL, uZoom;
uniform sampler2D uJ;
// A strange attractor's loop (uPathN points, x y z), travelled uPathT of the way.
uniform sampler2D uPath;
uniform int uPathN;
uniform float uPathT;
const float TAU = 6.28318531;
bool inFrac(vec2 p){
  if (uFrac == 2) return abs(p.x) <= .9201 && abs(p.y) <= .9201;
  if (uFrac != 1) return true;
  for (int j = 0; j < 3; j++) {
    float a = -1.57079633 + float(j) * TAU / 3.;
    if (-(p.x * cos(a) + (p.y - .15) * sin(a)) > .5001) return false;
  }
  return true;
}
// fractals.ts zoomed(): k^(zoom − j) further out, j the fewest levels back that keep it in view.
vec2 fracZoom(vec2 p0){
  vec2 r = p0;
  vec2 d = p0 - uFz.xy;
  float dl = length(d);
  if (uZoom > 0. && dl > 1e-9) {
    float lk = log(uFz.z);
    float j = max(0., ceil(uZoom - log(uFL / dl) / lk));
    for (int it = 0; it < 64; it++) {
      float e = uZoom - j, sc = exp(e * lk), a = uFz.w * e;
      r = uFz.xy + vec2(d.x * cos(a) - d.y * sin(a), d.x * sin(a) + d.y * cos(a)) * sc;
      if (uFrac == 3 || e <= 0. || inFrac(r)) break;
      j += 1.;
    }
  }
  if (uFrac == 3) r = vec2((r.x - .25) / 5.2, -(r.y - 5.) / 5.2);
  return r;
}
vec3 pv(float k){ int q = int(k); return (texelFetch(uPV, ivec2(q % uVS, q / uVS), 0).xyz - uMid) * uMk * vec3(1., -1., 1.); }
vec3 home(int i, vec4 P, vec4 Q, out vec2 lit){
  if (uKind == 2 && uModel == 1) {
    int k = int(P.x);
    ivec2 t = ivec2(k % uTS, k / uTS);
    vec4 T = texelFetch(uTri, t, 0);
    float u = texelFetch(uTb, t, 0).x;
    vec3 a = pv(T.x), b = pv(T.y), c = pv(T.z);
    P.xyz = a + (b - a) * T.w + (c - a) * u;
    // Outward for glTF's turning order, once y is flipped.
    vec3 nn = cross(c - a, b - a);
    float l = length(nn);
    Q = l > 1e-9 ? vec4(nn / l, 1.) : vec4(0.);
  }
  lit = vec2(1.);
  vec2 q = vec2(0.);
  float z = -1.;
  if (uKind == 1) {
    q = P.xy;
    if (uFrac == 4) { int k = int(P.x); q = texelFetch(uJ, ivec2(k % uSide, k / uSide), 0).xy; }
    else if (uFrac > 0) q = fracZoom(P.xy);
    float u = P.z, wob = (P.w - .5) * .05;
    if (uGeoT == 1) { float a = u * TAU, r = cos(4. * a) * (.9 + .1 * sin(uTime * 1.3)) + wob; q = vec2(cos(a), sin(a)) * r; }
    else if (uGeoT == 2) { float t = u * TAU; q = vec2(sin(3. * t + uTime * .4), sin(2. * t) * .8) * (1. + wob); }
    else if (uGeoT == 3) q = vec2((u * 2. - 1.) * uSpan, sin(u * TAU * 2. + uTime * 2.) * .35 + wob * 2.);
    if (uSpin != 0.) { float c = cos(uSpin), s = sin(uSpin); q = vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
    q *= uR;
  } else if (uKind == 2) {
    if (uPathN > 0) {
      vec3 jt = P.yzw;
      float f = fract(P.x + uPathT) * float(uPathN);
      int a = int(f) % uPathN, b = (a + 1) % uPathN;
      P.xyz = mix(texelFetch(uPath, ivec2(a, 0), 0).xyz, texelFetch(uPath, ivec2(b, 0), 0).xyz, fract(f)) + jt;
      Q = vec4(0.);
    }
    float cy = cos(uYaw), sy = sin(uYaw), cp = cos(uPitch), sp = sin(uPitch);
    float x1 = P.x * cy + P.z * sy, z1 = -P.x * sy + P.z * cy;
    float y2 = P.y * cp - z1 * sp, z2 = P.y * sp + z1 * cp;
    float ps = 2.6 / (2.6 + z2);
    q = vec2(x1, y2) * uR * ps;
    z = clamp((1. - z2) / 2., 0., 1.);
    if (Q.w > .5) {
      // Shaded by its facing, against a light from the upper left front.
      float n1x = Q.x * cy + Q.z * sy, n1z = -Q.x * sy + Q.z * cy;
      float n2y = Q.y * cp - n1z * sp, n2z = Q.y * sp + n1z * cp;
      bool back = n2z > 0.;
      float d = (n1x * -.45 + n2y * -.55 + n2z * -.7) * (back ? -1. : 1.), lam = max(0., d);
      float l = (.04 + .96 * pow(lam, 1.4) + .6 * pow(lam, 24.)) * (back ? .15 : 1.);
      lit = vec2(1. + (l - 1.) * uLight, abs(n2z));
    } else lit = vec2(1. + (Q.w < -.5 ? 0. : 0.), 1.);
  } else {
    // The spectrum, as bars or a ring.
    int N = uSpecN;
    float u = P.x, v = P.y;
    bool cap = uPeaks == 1 && v >= uCap;
    float vv = cap ? (v - uCap) / (1. - uCap) : uPeaks == 1 ? v / uCap : v;
    if (uKind == 3) {
      float jit = fract(v * 7919.) - .5, fill = 1. - uGap;
      float W = min(uW * .92, uR * 3.2);
      if (uLay == 0) {
        float fb = min(float(N) - 1.001, max(0., u * float(N) - .5));
        int b0 = int(fb);
        float k = fb - float(b0);
        float lv = cap ? mix(uPeak[b0], uPeak[b0 + 1], k) : mix(uSpec[b0], uSpec[b0 + 1], k);
        float base = uR * .7;
        return vec3(uC + vec2(-W / 2. + u * W, base - (.02 + lv * .98) * uR * 1.5 + jit * (cap ? 2. : 3. + uGap * 6.) - (cap ? 10. : 0.)), -1.);
      }
      int b;
      float x;
      if (uLay == 1) {
        float side = u < .5 ? -1. : 1.;
        b = min(N - 1, int(abs(u - .5) * 2. * float(N)));
        float bw = min(uW * .46, uR * 1.6) / float(N);
        x = side * (float(b) + .5 + jit * fill) * bw;
      } else {
        b = min(N - 1, int(u * float(N)));
        x = -W / 2. + (float(b) + .5 + jit * fill) * (W / float(N));
      }
      float lv = cap ? uPeak[b] : uSpec[b];
      float y;
      if (uLay == 2) {
        float base = uR * .9, hgt = (.03 + lv * .97) * uR * 1.8;
        y = cap ? base - hgt - 6. - vv * 3. : base - vv * hgt;
      } else {
        float hgt = (.03 + lv * .97) * uR * .9;
        y = cap ? (vv < .5 ? -1. : 1.) * (hgt + 6. + mod(vv, .5) * 6.) : (vv * 2. - 1.) * hgt;
      }
      return vec3(uC + vec2(x, y), -1.);
    }
    int slots = N * 2;
    int slot = min(slots - 1, int(u * float(slots)));
    int b = slot < N ? N - 1 - slot : slot - N;
    float fr = u * float(slots) - float(slot);
    float a = ((float(slot) + .5 + (fr - .5) * (1. - uGap)) / float(slots)) * TAU + uRingSpin - 1.57079633;
    float r = cap ? uR * (.54 + uPeak[b] * .5) + 5. + vv * 3. : uR * (.5 + vv * (.04 + uSpec[b] * .5));
    return vec3(uC + vec2(cos(a), sin(a)) * r, -1.);
  }
  if (uSplit > .002) {
    // Split (Fractals): copies in a triangle's corners, a level at a time.
    int k = i;
    vec2 off = vec2(0.);
    float s = 1.;
    float whole = floor(uSplit), f = uSplit - whole;
    for (int d = 0; d < 12; d++) {
      if (float(d) > whole) break;
      int j = k % 3;
      k /= 3;
      float stp = float(d) < whole ? 1. : f;
      if (stp <= 0.) break;
      float an = -1.57079633 + float(j) * TAU / 3.;
      off += vec2(cos(an), sin(an)) * uR * s * .5 * stp;
      s *= 1. - .5 * stp;
    }
    q = off + q * s;
  }
  return vec3(uC + q, z);
}
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int i = ip.y * uSide + ip.x;
  vec4 A = texelFetch(uA, ip, 0);
  o = A; oL = vec4(1.);
  if (i >= uN || A.w >= 15.5) return;
  vec2 lit;
  vec3 h = home(i, texelFetch(uP, ip, 0), texelFetch(uQ, ip, 0), lit);
  vec2 f = texelFetch(uF, ip, 0).xy;
  if (uGlide < 1.) h.xy = f + (h.xy - f) * uGlide;
  o = vec4(h.xy, h.z >= 0. ? h.z : A.z, A.w);
  // As the drawing's extras (webgl.ts rK): no colour of its own, the light,
  // and 1 + how much it faces you when that is wanted.
  oL = vec4(-1., lit.x, 0., uFacing == 1 ? 1. + lit.y : 0.);
}`;
// An animated model's vertices posed: morph targets, then skinned by up to
// four matrices (or its node's), from the frame's table (uFr: 4 texels a
// matrix, then the morph weights, 4 a texel).
const VPOSE_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uVP, uVJ, uVW, uVT, uFr;
uniform int uVS, uV, uT, uNm, uFS;
out vec4 o;
vec4 fr(int i){ return texelFetch(uFr, ivec2(i % uFS, i / uFS), 0); }
mat4 mat(int k){ int b = k * 4; return mat4(fr(b), fr(b + 1), fr(b + 2), fr(b + 3)); }
float mw(int i){ vec4 t = fr(uNm * 4 + i / 4); int c = i % 4; return c == 0 ? t.x : c == 1 ? t.y : c == 2 ? t.z : t.w; }
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int v = ip.y * uVS + ip.x;
  o = vec4(0.);
  if (v >= uV) return;
  vec4 P = texelFetch(uVP, ip, 0);
  vec3 x = P.xyz;
  int pr = int(P.w);
  for (int m = 0; m < uT; m++) {
    int q = v * uT + m;
    float w = mw(pr * uT + m);
    if (w != 0.) x += texelFetch(uVT, ivec2(q % uVS, q / uVS), 0).xyz * w;
  }
  vec4 J = texelFetch(uVJ, ip, 0), W = texelFetch(uVW, ip, 0);
  vec3 s = vec3(0.);
  float ws = 0.;
  for (int i = 0; i < 4; i++) {
    if (W[i] <= 0. || J[i] < 0.) continue;
    s += (mat(int(J[i])) * vec4(x, 1.)).xyz * W[i];
    ws += W[i];
  }
  o = vec4(ws > 0. ? s / ws : x, 1.);
}`;
// The Julia set by running z → z² + c backwards, all at once: each point the
// root of the one before it (as last step had it), the root nearest its own
// last place, so the points slide as c changes (fractals.ts juliaCloud).
const JULIA_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uJ;
uniform int uSide, uN;
uniform vec2 uCc;
out vec4 o;
const float JS = 1.45;
vec2 at(int i){ return texelFetch(uJ, ivec2(i % uSide, i / uSide), 0).xy * JS; }
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int i = ip.y * uSide + ip.x;
  o = vec4(0.);
  if (i >= uN) return;
  vec2 a = at(i == 0 ? uN - 1 : i - 1) - uCc, me = at(i);
  float m = length(a);
  vec2 sq = vec2(sqrt(max(0., (m + a.x) / 2.)), sqrt(max(0., (m - a.x) / 2.)) * (a.y < 0. ? -1. : 1.));
  if (dot(me - sq, me - sq) > dot(me + sq, me + sq)) sq = -sq;
  o = vec4(sq / JS, 0., 1.);
}`;
// The drawing's extras (K) with colours worked out here (ResColour), and the
// light and facing when the homes pass has them (uLitOn).
const KCOL_FS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uA, uC, uL, uG, uP, uGrp;
uniform int uSide, uN, uMode, uLitOn, uShades, uSpecN, uRing, uCentre, uFaces, uGroups;
uniform vec4 uMap;
uniform ivec2 uGN;
uniform float uSpec[${SPEC_N}];
out vec4 o;
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int i = ip.y * uSide + ip.x;
  vec4 A = texelFetch(uA, ip, 0);
  float u = texelFetch(uC, ip, 0).z;
  if (uMode == 1) {
    ivec2 g = clamp(ivec2(floor(A.x * uMap.x + uMap.y), floor(A.y * uMap.z + uMap.w)), ivec2(0), uGN - 1);
    float r = texelFetch(uG, g, 0).x;
    if (r >= 0.) u = r;
  } else if (uMode == 2) {
    float pu = texelFetch(uP, ip, 0).x;
    float f = uRing == 1 ? abs(mod(pu * 2., 2.) - 1.) : uCentre == 1 ? abs(pu - .5) * 2. : pu;
    u = min(1., f * .85 + uSpec[min(uSpecN - 1, int(f * float(uSpecN)))] * .15);
  } else if (uMode == 3 && A.w < 15.5) {
    float g = texelFetch(uGrp, ip, 0).x;
    if (g >= 0.) {
      u = (g + .5) / float(uGroups);
      if (uFaces > 1 && i % uFaces == 1) u = fract(u + .5);
    }
  }
  float k = clamp(floor(u * float(uShades)), 0., float(uShades - 1));
  vec4 L = uLitOn == 1 ? texelFetch(uL, ip, 0) : vec4(-1., 1., 0., 0.);
  o = vec4((k + .5) / float(uShades), L.y, 0., L.w);
}`;
// The CPU's colours (K.x) with the light and facing worked out here.
const KMIX_FS = `#version 300 es
precision highp float;
uniform sampler2D uK, uL;
out vec4 o;
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 L = texelFetch(uL, ip, 0);
  o = vec4(texelFetch(uK, ip, 0).x, L.yzw);
}`;
// A copy of one texture into another's place.
const COPY_FS = `#version 300 es
precision highp float;
uniform sampler2D uS;
out vec4 o;
void main(){ o = texelFetch(uS, ivec2(gl_FragCoord.xy), 0); }`;
// A copy of the particles' places, into a layer of the ribbon history.
const HCOPY_FS = `#version 300 es
precision highp float;
uniform sampler2D uS;
out vec4 o;
void main(){ o = vec4(texelFetch(uS, ivec2(gl_FragCoord.xy), 0).xy, 0., 0.); }`;
// Lines between near neighbours (main.ts drawLinks and drawPairs): which
// ones each particle joins to, in the order the CPU's cell lists keep.
const PAIRS_FS = FLOCK_HEAD + `
uniform sampler2D uSpan;
uniform int uSW, uMode;
uniform float uSeed;
vec2 spanAt(int c){ return texelFetch(uSpan, ivec2(c % uSW, c / uSW), 0).xy; }
float hash(int a, int b){ return fract(sin(float(a) * 12.9898 + float(b) * 78.233 + uSeed * 37.719) * 43758.5453); }
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int i = ip.y * uSide + ip.x;
  o = vec4(-1.);
  if (i >= uN || texelFetch(uG, ip, 0).z > .5) return;
  vec2 p = sAt(i).xy;
  int cx = min(uCols - 1, max(0, int(p.x / uRange)));
  int cy = min(uRows - 1, max(0, int(p.y / uRange)));
  // Links: two of its own each (with those that join it, about the four the CPU allows).
  int per = uMode == 0 ? 2 : uMode == 1 ? 2 : 1;
  float minD = uMode == 0 ? 0. : 2.;
  // Links keep the nearest ones (a lattice joins its neighbours,
  // not whoever comes first); threads take the first, as the CPU does, and lightning the first that flickers on.
  float got[4] = float[4](-1., -1., -1., -1.);
  float gd[4] = float[4](1e9, 1e9, 1e9, 1e9);
  int made = 0;
  bool near = uMode == 0;
  for (int q = 0; q < 5 && (near || made < per); q++) {
    // Links: this cell, right, and the row below. Threads and lightning: this cell, below, then the next column.
    ivec2 off = uMode == 0 ? ivec2(q == 0 ? 0 : q == 1 ? 1 : q - 3, q < 2 ? 0 : 1) : ivec2(q < 2 ? 0 : 1, q == 0 ? 0 : q == 1 ? 1 : q - 3);
    int gx = cx + off.x, gy = cy + off.y;
    if (gx < 0 || gy < 0 || gx >= uCols || gy >= uRows) continue;
    vec2 sp = spanAt(gy * uCols + gx);
    int e = min(int(sp.y), int(sp.x) + 48);
    for (int s = int(sp.x); s < e && (near || made < per); s++) {
      int j = int(kAt(s).y);
      if (q == 0 && j <= i) continue;
      float d = distance(sAt(j).xy, p);
      if (d >= uRange || d < minD) continue;
      if (!near) {
        if (uMode == 2 && hash(i, j) < .45) continue;
        got[made] = float(j);
        made++;
        continue;
      }
      // Into the sorted list of the nearest per.
      if (d >= gd[per - 1]) continue;
      int at = per - 1;
      while (at > 0 && gd[at - 1] > d) { gd[at] = gd[at - 1]; got[at] = got[at - 1]; at--; }
      gd[at] = d;
      got[at] = float(j);
    }
  }
  o = vec4(got[0], got[1], got[2], got[3]);
}`;
// The push on each particle: flocking and personal space (at most 14
// flockmates), particle life and water (at most PAIR_K neighbours each), as
// main.ts's swarmForces() works them out.
const SWARM_FS = FLOCK_HEAD + `
uniform sampler2D uSpan;
uniform int uSW;
uniform float uFl, uSp, uFr2, uSd, uAlign, uCoh, uSep;
uniform float uLife, uReach, uWater, uWh, uThick;
uniform int uKinds;
uniform float uRules[${PLIFE_MAX * PLIFE_MAX}];
int ring9(int k){ return k == 0 ? 0 : k == 1 ? 1 : k == 2 ? 2 : k == 3 ? 5 : k == 4 ? 8 : k == 5 ? 7 : k == 6 ? 6 : 3; }
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int i = ip.y * uSide + ip.x;
  o = vec4(0.);
  if (i >= uN || texelFetch(uG, ip, 0).z > .5) return;
  vec4 P = texelFetch(uS, ip, 0);
  int cx = min(uCols - 1, max(0, int(P.x / uRange)));
  int cy = min(uRows - 1, max(0, int(P.y / uRange)));
  float sd2 = uSd * uSd, sepD2 = uFr2 * .12, R2 = uReach * uReach, wh2 = uWh * uWh;
  bool flOn = uFl > 0. || uSp > 0.;
  int cnt = 0, lc = 0, wc = 0, ki = i % uKinds;
  vec2 av = vec2(0.), m = vec2(0.), sp = vec2(0.), r = vec2(0.), lf = vec2(0.);
  float rho = 0., rhoN = 0.;
  // With particle life or water: own cell first, then round the ring from a different place each (see swarmForces()).
  int rot = uLife > 0. || uWater > 0. ? i % 8 : -1;
  for (int c9 = 0; c9 < 9; c9++) {
    int o9 = rot < 0 ? c9 : c9 == 0 ? 4 : ring9((c9 - 1 + rot) % 8);
    int yy = cy + o9 / 3 - 1;
    if (yy < 0 || yy >= uRows) continue;
    {
      int xx = cx + o9 % 3 - 1;
      if (xx < 0 || xx >= uCols) continue;
      int c = yy * uCols + xx;
      vec2 se = texelFetch(uSpan, ivec2(c % uSW, c / uSW), 0).xy;
      for (int k = int(se.x); k < int(se.y); k++) {
        bool flDone = !flOn || cnt >= 14;
        bool prDone = (uLife <= 0. || lc >= ${PAIR_K}) && (uWater <= 0. || wc >= ${PAIR_K});
        if (flDone && prDone) break;
        int j = int(kAt(k).y);
        if (j == i) continue;
        vec4 Q = sAt(j);
        vec2 d = Q.xy - P.xy;
        float d2 = d.x * d.x + d.y * d.y;
        if (cnt < 14) {
          if (uSp > 0. && d2 < sd2 && d2 > .01) {
            float dd = sqrt(d2);
            r -= d * ((1. - dd / uSd) / dd);
          }
          if (uFl > 0. && d2 < uFr2) {
            cnt++;
            av += Q.zw;
            m += d;
            if (d2 < sepD2 && d2 > .01) sp -= d / d2;
          }
        }
        if (uLife > 0. && lc < ${PAIR_K} && d2 < R2 && d2 > .01) {
          lc++;
          float dd = sqrt(d2), rr = dd / uReach;
          float f = rr < ${PLIFE_BETA} ? rr / ${PLIFE_BETA} - 1. : uRules[ki * ${PLIFE_MAX} + j % uKinds] * (1. - abs(2. * rr - 1. - ${PLIFE_BETA}) / (1. - ${PLIFE_BETA}));
          lf += d / dd * f;
        }
        if (uWater > 0. && wc < ${PAIR_K} && d2 < wh2 && d2 > .01) {
          wc++;
          float q = 1. - sqrt(d2) / uWh;
          rho += q * q;
          rhoN += q * q * q;
        }
      }
    }
  }
  vec2 a = r * uSp * .3;
  if (uFl > 0.) {
    if (cnt > 0) a += ((av / float(cnt) - P.zw) * .05 * uAlign + (m / float(cnt)) * .0015 * uCoh + sp * 1.5 * uSep) * uFl;
    // Boids keep cruising: ease every bird towards a steady speed.
    float v = length(P.zw) + 1e-6;
    a += P.zw * (((1.6 - v) / v) * .03 * uFl);
  }
  if (uLife > 0.) a += lf * uLife * .25;
  if (uWater > 0. && wc > 0) {
    // Push apart where crowded, pull in where sparse, drag the neighbours' speed: the same neighbours again.
    float Pr = (rho - ${WATER_REST}) * ${WATER_K}, PN = rhoN * ${WATER_KN};
    vec2 wv = vec2(0.);
    int k2 = 0;
    for (int c9 = 0; c9 < 9; c9++) {
      int o9 = c9 == 0 ? 4 : ring9((c9 - 1 + rot) % 8);
      int yy = cy + o9 / 3 - 1;
      if (yy < 0 || yy >= uRows) continue;
      {
        int xx = cx + o9 % 3 - 1;
        if (xx < 0 || xx >= uCols) continue;
        int c = yy * uCols + xx;
        vec2 se = texelFetch(uSpan, ivec2(c % uSW, c / uSW), 0).xy;
        for (int k = int(se.x); k < int(se.y) && k2 < wc; k++) {
          int j = int(kAt(k).y);
          if (j == i) continue;
          vec4 Q = sAt(j);
          vec2 d = Q.xy - P.xy;
          float d2 = dot(d, d);
          if (!(d2 < wh2 && d2 > .01)) continue;
          k2++;
          float dd = sqrt(d2), q = 1. - dd / uWh;
          a -= d / dd * ((Pr * q + PN * q * q) * uWh * .12 * uWater);
          wv += (Q.zw - P.zw) * q;
        }
      }
    }
    a += wv * (uThick * .25 / max(1., float(wc) * .25));
  }
  o = vec4(a, 0., 0.);
}`;

// Counting the waiting (dead) particles: each lands as a point on one of
// 1024 pixels and they add up there; the row is read back a frame later.
const CNT_W = 1024;
const CNT_VS = `#version 300 es
precision highp float;
uniform sampler2D uG, uA, uS;
uniform int uSide;
out vec4 c;
void main(){
  int i = gl_VertexID;
  vec4 G = texelFetch(uG, ivec2(i % uSide, i / uSide), 0);
  float fl = texelFetch(uA, ivec2(i % uSide, i / uSide), 0).w;
  vec4 S = texelFetch(uS, ivec2(i % uSide, i / uSide), 0);
  gl_PointSize = 1.;
  // Waiting ones count in x; the living add their speed in y and themselves in z.
  bool wait = G.z > .5;
  c = wait ? vec4(fl < .5 ? 1. : 0., 0., 0., 0.) : vec4(0., min(50., length(S.zw)), 1., 0.);
  gl_Position = true ? vec4((float(i % ${CNT_W}) + .5) / ${CNT_W}. * 2. - 1., 0., 0., 1.) : vec4(2., 2., 2., 1.);
}`;
const CNT_FS = `#version 300 es
precision highp float;
in vec4 c;
out vec4 o;
void main(){ o = c; }`;

// Gathering what happened (SimEvent): each particle with news lands on one of
// EV_N slots (picked by chance each frame; a clash keeps one), read back a frame later.
const EV_N = 512;
const EV_VS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uE, uS;
uniform int uSide;
uniform uint uFrame;
flat out vec4 e0, e1, e2;
uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
void main(){
  int i = gl_VertexID;
  ivec2 ip = ivec2(i % uSide, i / uSide);
  vec4 E = texelFetch(uE, ip, 0);
  gl_PointSize = 1.;
  if (E.x < .5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec4 S = texelFetch(uS, ip, 0);
  uint k = pcg(uint(i) ^ (uFrame * 2654435761u)) % ${EV_N}u;
  gl_Position = vec4((float(k) + .5) / ${EV_N}. * 2. - 1., 0., 0., 1.);
  e0 = vec4(float(i), E.x, E.y, 1.);
  e1 = S;
  e2 = vec4(E.zw, 0., 0.);
}`;
const EV_FS = `#version 300 es
precision highp float;
flat in vec4 e0, e1, e2;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
void main(){ o0 = e0; o1 = e1; o2 = e2; }`;

// Piles: the grains at rest on a heap (G.w 2), counted per floor column.
const PILE_VS = `#version 300 es
precision highp float;
uniform sampler2D uG, uS;
uniform int uSide, uN;
uniform float uCell;
void main(){
  int i = gl_VertexID;
  ivec2 ip = ivec2(i % uSide, i / uSide);
  vec4 G = texelFetch(uG, ip, 0);
  gl_PointSize = 1.;
  if (G.w < 1.5 || G.z > .5) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float c = clamp(floor(texelFetch(uS, ip, 0).x / uCell), 0., float(uN - 1));
  gl_Position = vec4((c + .5) / float(uN) * 2. - 1., 0., 0., 1.);
}`;
const ONE_FS = `#version 300 es
precision highp float;
out vec4 o;
void main(){ o = vec4(1.); }`;

// Hunters: the nearest prey each one can see (the depth test keeps the
// nearest), in row 0; row 1 holds each hunter's own place.
const HUNT_VS = `#version 300 es
precision highp float;
uniform sampler2D uS, uG;
uniform int uSide, uH;
uniform float uSee;
uniform float uPrey[${HUNT_MAX}];
flat out vec4 c;
void main(){
  int h = gl_InstanceID, j = gl_VertexID;
  gl_PointSize = 1.;
  vec4 P = texelFetch(uS, ivec2(h % uSide, h / uSide), 0);
  float x = (float(h) + .5) / ${HUNT_MAX}. * 2. - 1.;
  if (j < uH) {
    // Its own place, once (row 1).
    if (j != h) { gl_Position = vec4(2., 2., 2., 1.); return; }
    int t = int(uPrey[h]);
    c = vec4(P.xy, length(texelFetch(uS, ivec2(t % uSide, t / uSide), 0).xy - P.xy), 0.);
    gl_Position = vec4(x, .5, 0., 1.);
    return;
  }
  vec4 Q = texelFetch(uS, ivec2(j % uSide, j / uSide), 0);
  vec4 G = texelFetch(uG, ivec2(j % uSide, j / uSide), 0);
  float d = length(Q.xy - P.xy);
  if (G.z > .5 || d >= uSee || d < .1) { gl_Position = vec4(2., 2., 2., 1.); return; }
  c = vec4(float(j), d, 0., 1.);
  gl_Position = vec4(x, -.5, d / uSee * 2. - 1., 1.);
}`;
const HUNT_FS = `#version 300 es
precision highp float;
flat in vec4 c;
out vec4 o;
void main(){ o = c; }`;

// Small writes from the CPU (new or changed particles): each lands as a
// point on its own texel, with its whole state.
const PUT_VS = `#version 300 es
precision highp float;
in float idx;
in vec4 s, cc, g;
uniform int uSide;
flat out vec4 vs, vc, vg;
void main(){
  int i = int(idx);
  gl_PointSize = 1.;
  vec2 q = (vec2(float(i % uSide), float(i / uSide)) + .5) / float(uSide) * 2. - 1.;
  gl_Position = vec4(q, 0., 1.);
  vs = s; vc = cc; vg = g;
}`;
const PUT_FS = `#version 300 es
precision highp float;
flat in vec4 vs, vc, vg;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 o2;
void main(){ o0 = vs; o1 = vc; o2 = vg; }`;

export class GpuSim {
  /** True once the device has shown it can't do this (no float targets, a software renderer). */
  failed = false;
  /** Run even on a software renderer (testing). */
  force = false;
  /** The renderer's context, if there is one: resident particles are drawn from its textures. */
  shared: WebGL2RenderingContext | null = null;
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private rprog: WebGLProgram | null = null;
  private quad: WebGLVertexArrayObject | null = null;
  private u = new Map<string, WebGLUniformLocation | null>();
  private ru = new Map<string, WebGLUniformLocation | null>();
  private texS: WebGLTexture | null = null;
  private texA: WebGLTexture | null = null;
  private texB: WebGLTexture | null = null;
  private texO: WebGLTexture | null = null;
  private fbo: WebGLFramebuffer | null = null;
  private side = 0;
  private frame = 0;
  /** Staging: fill these (4 floats a particle), then send(). */
  S = new Float32Array(0);
  A = new Float32Array(0);
  B = new Float32Array(0);
  /** Where take() puts the moved place and speed (4 floats a particle). */
  R = new Float32Array(0);
  /** Resident staging: age, span, tone, rnd; and gl, gone (4 floats a particle). */
  C = new Float32Array(0);
  G = new Float32Array(0);
  // The result is copied into this buffer on the GPU and fetched later, so
  // the CPU doesn't wait for the GPU to finish what it's already busy with.
  private pbo: WebGLBuffer | null = null;
  private sync: WebGLSync | null = null;
  private outLen = 0;
  // Resident: place and speed, and age and the rest, each in two textures
  // that take turns being read and written; homes and gl stay put.
  private rS: (WebGLTexture | null)[] = [null, null];
  private rC: (WebGLTexture | null)[] = [null, null];
  private rG: (WebGLTexture | null)[] = [null, null];
  private cProg: WebGLProgram | null = null;
  private cTex: WebGLTexture | null = null;
  private cFbo: WebGLFramebuffer | null = null;
  private cPbo: WebGLBuffer | null = null;
  private cSync: WebGLSync | null = null;
  private cOut = new Float32Array(CNT_W * 4);
  /** Waiting (dead) particles, as last counted (a frame or two old). */
  waiting = 0;
  private rFbo: (WebGLFramebuffer | null)[] = [null, null];
  // What happened to each particle in the last step (see SimEvent).
  private rE: WebGLTexture | null = null;
  private obTex: WebGLTexture | null = null;
  private flTex: WebGLTexture | null = null;
  private flGen = -1;
  private flBuf = new Float32Array(0);
  private obSrc: object | null = null;
  private stTex: WebGLTexture | null = null;
  private stBuf = new Float32Array(RES_MAX_STONES * 4);
  private rCur = 0;
  private rSide = 0;
  // Flocking: programs, the sort keys (two, taking turns), the cells' spans and the pushes.
  private fProg: Record<string, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }> | null = null;
  private fKey: { t: WebGLTexture; f: WebGLFramebuffer }[] = [];
  private fKW = 0;
  private fKH = 0;
  private fSpan: { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number } | null = null;
  private fOut: { t: WebGLTexture; f: WebGLFramebuffer; side: number } | null = null;
  /** Resident particles are on the GPU (until pull()). */
  resident = false;

  private init() {
    if (this.gl || this.failed) return !!this.gl;
    try {
      let gl = this.shared;
      if (!gl) {
        const cv = document.createElement('canvas');
        cv.width = cv.height = 1;
        gl = cv.getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      }
      if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no float targets');
      // A software renderer runs shaders on the CPU, far slower than the JS step.
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const who = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      if (!this.force && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(who)) throw new Error('software renderer: ' + who);
      const sh = (type: number, src: string) => {
        const s = gl!.createShader(type)!;
        gl!.shaderSource(s, src);
        gl!.compileShader(s);
        if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(s) ?? 'shader');
        return s;
      };
      const link = (fs: string, um: Map<string, WebGLUniformLocation | null>) => {
        const pr = gl!.createProgram()!;
        gl!.attachShader(pr, sh(gl!.VERTEX_SHADER, VS));
        gl!.attachShader(pr, sh(gl!.FRAGMENT_SHADER, fs));
        gl!.bindAttribLocation(pr, 0, 'p');
        gl!.linkProgram(pr);
        if (!gl!.getProgramParameter(pr, gl!.LINK_STATUS)) throw new Error(gl!.getProgramInfoLog(pr) ?? 'link');
        const nU = gl!.getProgramParameter(pr, gl!.ACTIVE_UNIFORMS) as number;
        for (let k = 0; k < nU; k++) {
          const info = gl!.getActiveUniform(pr, k)!;
          um.set(info.name, gl!.getUniformLocation(pr, info.name));
        }
        return pr;
      };
      this.prog = link(FS, this.u);
      this.rprog = link(FS.replace('#version 300 es\n', '#version 300 es\n#define RESIDENT\n'), this.ru);
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      gl.canvas.addEventListener('webglcontextlost', () => {
        this.gl = null;
        this.failed = true;
        this.resident = false;
      });
      this.gl = gl;
      this.quad = vao;
      return true;
    } catch (e) {
      console.warn('gpusim: off', e);
      this.failed = true;
      return false;
    }
  }

  /** Can it run here? (Sets it up on first ask.) */
  ok() {
    return this.init();
  }

  private mkTex(side: number) {
    const gl = this.gl!;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, side, side);
    return t;
  }

  /** Make room for n particles; the staging arrays are then at least n × 4 long. */
  reserve(n: number) {
    if (!this.init()) return false;
    const gl = this.gl!;
    const side = Math.max(16, Math.ceil(Math.sqrt(n)));
    if (side <= this.side) return true;
    // Grow with headroom, so a count that glides doesn't rebuild every frame.
    const s = Math.ceil(side * 1.25);
    for (const t of [this.texS, this.texA, this.texB, this.texO]) if (t) gl.deleteTexture(t);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    this.texS = this.mkTex(s);
    this.texA = this.mkTex(s);
    this.texB = this.mkTex(s);
    this.texO = this.mkTex(s);
    this.fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texO, 0);
    const okFb = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!okFb) {
      this.failed = true;
      return false;
    }
    this.side = s;
    this.S = new Float32Array(s * s * 4);
    this.A = new Float32Array(s * s * 4);
    this.B = new Float32Array(s * s * 4);
    this.R = new Float32Array(s * s * 4);
    this.C = new Float32Array(s * s * 4);
    this.G = new Float32Array(s * s * 4);
    if (!this.pbo) this.pbo = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, s * s * 16, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    return true;
  }

  // The context may be the renderer's: leave it as the renderer expects.
  private state() {
    const gl = this.gl!;
    const blend = gl.isEnabled(gl.BLEND);
    const scissor = gl.isEnabled(gl.SCISSOR_TEST);
    const pre = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) as boolean;
    const flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean;
    const align = gl.getParameter(gl.UNPACK_ALIGNMENT) as number;
    const vp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    return () => {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, align);
      if (blend) gl.enable(gl.BLEND);
      if (scissor) gl.enable(gl.SCISSOR_TEST);
      gl.viewport(vp[0], vp[1], vp[2], vp[3]);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindVertexArray(null);
      gl.useProgram(null);
      gl.activeTexture(gl.TEXTURE0);
    };
  }

  private upload(t: WebGLTexture, a: Float32Array, unit: number, side: number, rows: number) {
    const gl = this.gl!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, side, rows, gl.RGBA, gl.FLOAT, a.subarray(0, rows * side * 4));
  }

  // The forces' settings, for either program.
  private forces(um: Map<string, WebGLUniformLocation | null>, F: SimForces, side: number) {
    const gl = this.gl!;
    const U = (k: string) => um.get(k) ?? null;
    gl.uniform1i(U('uS'), 0);
    gl.uniform1i(U('uA'), 1);
    gl.uniform1i(U('uB'), 2);
    const fgl = F.flowType === 8 && F.fluid?.gl && this.fgl?.tex ? this.fgl : null;
    if (fgl) {
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, fgl.tex);
    } else this.fluid(F.flowType === 8 ? F.fluid ?? null : null);
    gl.uniform1i(U('uFluid'), 7);
    if (F.fluid) {
      gl.uniform1f(U('uFluidC'), fgl ? fgl.cell : F.fluid.cell);
      gl.uniform1i(U('uFluidWrap'), F.fluid.wrap ? 1 : 0);
    }
    gl.uniform1i(U('uC'), 3);
    gl.uniform1i(U('uSide'), side);
    this.frame = (this.frame + 1) >>> 0;
    gl.uniform1ui(U('uFrame'), this.frame);
    gl.uniform2f(U('uView'), F.w, F.h);
    gl.uniform1f(U('uDt'), F.dt);
    gl.uniform1f(U('uT'), F.t);
    gl.uniform1f(U('uJit'), F.jitter);
    gl.uniform2f(U('uGrav'), F.gravX, F.gravY);
    gl.uniform2f(U('uWind'), F.windX, F.windY);
    gl.uniform1i(U('uFlowT'), F.flowType);
    gl.uniform1i(U('uOct'), F.flowOct ?? 4);
    gl.uniform1f(U('uFlow'), F.flow);
    gl.uniform1f(U('uFScale'), F.flowScale);
    gl.uniform1f(U('uTT'), F.tt);
    gl.uniform4f(U('uFk'), F.fk[0], F.fk[1], F.fk[2], F.fk[3]);
    gl.uniform1f(U('uTick'), F.tick);
    gl.uniform1f(U('uHomeK'), F.homeK);
    gl.uniform1f(U('uHomeDamp'), F.homeDamp);
    gl.uniform1f(U('uWordScale'), F.wordScale);
    gl.uniform1f(U('uHop'), F.hop);
    gl.uniform4f(U('uHopR'), F.hopMin, F.hopMax, F.hopLetters, F.hopIdx);
    gl.uniform1f(U('uShiver'), F.shiver);
    gl.uniform1f(U('uEnt'), F.ent);
    const nWl = Math.min(SIM_MAX_WELLS, F.wells.length / 3);
    const WL = new Float32Array(SIM_MAX_WELLS * 3);
    WL.set(F.wells.slice(0, nWl * 3));
    gl.uniform3fv(U('uWl[0]'), WL);
    gl.uniform1i(U('uNWl'), nWl);
    gl.uniform1f(U('uWellF'), F.wellF);
    gl.uniform1f(U('uWellR'), Math.max(1, F.wellReach));
    gl.uniform1f(U('uTension'), F.tension);
    gl.uniform1f(U('uKick'), F.kick);
    gl.uniform3f(U('uKickB'), F.kickBand[0], F.kickBand[1], F.kickBand[2]);
    gl.uniform1f(U('uSwirl'), F.swirl);
    gl.uniform3f(U('uSwirlB'), F.swirlBand[0], F.swirlBand[1], F.swirlBand[2]);
    gl.uniform4f(U('uPtr'), F.ptr[0], F.ptr[1], F.ptr[2], F.ptr[3]);
    gl.uniform1i(U('uPtrMode'), F.ptr[4]);
    gl.uniform1f(U('uWhirl'), F.whirl);
    const G = F.gather;
    gl.uniform1i(U('uGatOn'), G[0]);
    gl.uniform4f(U('uGat'), G[1], G[2], G[3], G[4]);
    gl.uniform4f(U('uGat2'), G[5], G[6], G[7], G[8]);
    const nWv = Math.min(SIM_MAX_WAVES, F.waves.length / 12);
    const Wa = new Float32Array(SIM_MAX_WAVES * 4), Wb = new Float32Array(SIM_MAX_WAVES * 4), Wc = new Float32Array(SIM_MAX_WAVES * 4);
    for (let k = 0; k < nWv; k++) {
      const s = k * 12;
      Wa.set(F.waves.slice(s, s + 4), k * 4);
      Wb.set(F.waves.slice(s + 4, s + 8), k * 4);
      Wc.set(F.waves.slice(s + 8, s + 12), k * 4);
    }
    gl.uniform4fv(U('uWa[0]'), Wa);
    gl.uniform4fv(U('uWb[0]'), Wb);
    gl.uniform4fv(U('uWc[0]'), Wc);
    gl.uniform1i(U('uNWv'), nWv);
    gl.uniform1f(U('uDamp'), F.damp);
    gl.uniform1f(U('uSpeed'), F.speed);
    gl.uniform1f(U('uDepth'), F.depth);
    gl.uniform1i(U('uSwarm'), F.swarm ? 1 : 0);
    const P = F.place;
    gl.uniform1i(U('uPlace'), P[0] ? 1 : 0);
    gl.uniform4f(U('uPl'), P[1], P[2], P[3], P[4]);
    gl.uniform2f(U('uPlCS'), P[5], P[6]);
    const arr = (src: number[], len: number) => {
      const a = new Float32Array(len);
      a.set(src.slice(0, len));
      return a;
    };
    const nH = Math.min(SIM_MAX_HANDS, F.hands.length / 2);
    gl.uniform2fv(U('uHand[0]'), arr(F.hands, SIM_MAX_HANDS * 2));
    gl.uniform1i(U('uNHand'), nH);
    gl.uniform1i(U('uHandMode'), F.handMode);
    gl.uniform1f(U('uHandR'), Math.max(1e-3, F.handR));
    gl.uniform1f(U('uHandF'), F.handF);
    gl.uniform2fv(U('uPinch[0]'), arr(F.pinches, SIM_MAX_PINCH * 2));
    gl.uniform1i(U('uNPinch'), Math.min(SIM_MAX_PINCH, F.pinches.length / 2));
    const nS = Math.min(SIM_MAX_SWEEP, F.sweeps.length / 5);
    const SW = new Float32Array(SIM_MAX_SWEEP * 4), SR = new Float32Array(SIM_MAX_SWEEP);
    for (let k = 0; k < nS; k++) {
      SW.set(F.sweeps.slice(k * 5, k * 5 + 4), k * 4);
      SR[k] = F.sweeps[k * 5 + 4];
    }
    gl.uniform4fv(U('uSw[0]'), SW);
    gl.uniform1fv(U('uSwR[0]'), SR);
    gl.uniform1i(U('uNSw'), nS);
    gl.uniform1f(U('uSwK'), F.sweepK);
    gl.uniform4fv(U('uPull[0]'), arr(F.pulls, SIM_MAX_PULL * 4));
    gl.uniform1i(U('uNPull'), Math.min(SIM_MAX_PULL, F.pulls.length / 4));
    gl.uniform1f(U('uScopeK'), F.scope && F.scopeK ? F.scopeK : 0);
    if (F.scope) gl.uniform2fv(U('uScope[0]'), F.scope);
    gl.uniform4f(U('uCh'), F.chladni?.[0] ?? 1, F.chladni?.[1] ?? 2, F.chladni?.[2] ?? 0, F.chladni?.[3] ?? 0);
    const E = F.exp;
    gl.uniform1i(U('uPkN'), E ? E.pkN : 0);
    gl.uniform1i(U('uSpN'), E ? E.spN : 0);
    if (E) {
      gl.uniform4fv(U('uPk[0]'), E.pk);
      gl.uniform4fv(U('uSp[0]'), E.sp);
      gl.uniform1fv(U('uEq[0]'), E.eq);
    }
    gl.uniform4fv(U('uPath'), E ? E.path : [0, 0, 0, 0]);
    gl.uniform4f(U('uExp'), E ? E.lift : 0, E ? E.eqN : 0, E ? E.eqK : 0, E ? E.pkW : 1);
    const Pt = F.pitch;
    gl.uniform1f(U('uPitK'), Pt ? Pt.k : 0);
    if (Pt) {
      gl.uniform1fv(U('uPit[0]'), Pt.hit);
      gl.uniform1i(U('uPitMap'), Pt.map);
      gl.uniform1i(U('uPitMove'), Pt.move);
      gl.uniform1f(U('uPitJ'), Pt.jump);
    }
    gl.uniform1f(U('uRestHold'), F.restHold);
    gl.uniform1i(U('uAux'), F.aux ? 1 : 0);
    gl.uniform1f(U('uLife'), F.life ?? 0);
    gl.uniform1i(U('uSwallow'), F.swallow ? 1 : 0);
    gl.uniform1i(U('uCoast'), F.coast ? 1 : 0);
  }

  /**
   * Start moving n particles one step (from S, A and B). The result is
   * fetched with take(), ideally a frame later when the GPU has long finished.
   */
  send(n: number, F: SimForces) {
    if (n <= 0 || !this.reserve(n)) return false;
    this.drop();
    const gl = this.gl!;
    const done = this.state();
    const side = this.side;
    const rows = Math.ceil(n / side);
    const len = rows * side * 4;
    this.upload(this.texS!, this.S, 0, side, rows);
    this.upload(this.texA!, this.A, 1, side, rows);
    if (F.aux) this.upload(this.texB!, this.B, 2, side, rows);
    else {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.texB);
    }
    gl.useProgram(this.prog);
    this.forces(this.u, F, side);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, side, rows);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.readPixels(0, 0, side, rows, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    done();
    gl.flush();
    this.outLen = len;
    return true;
  }

  /** The last send()'s result in R (waits for it if the GPU hasn't finished). */
  take() {
    const gl = this.gl;
    if (!gl || !this.sync) return false;
    gl.clientWaitSync(this.sync, 0, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.R, 0, this.outLen);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.drop();
    return true;
  }

  private drop() {
    if (this.sync) this.gl?.deleteSync(this.sync);
    this.sync = null;
  }

  // --- resident -------------------------------------------------------------

  /**
   * Hand n particles to the GPU to keep: S (place, speed), A (home, depth,
   * flags), C (age, span, tone, rnd), G (gl, gone). Only with the renderer's context.
   */
  enter(n: number) {
    if (!this.shared || n <= 0 || !this.reserve(n)) return false;
    const gl = this.gl!;
    if (this.rSide !== this.side) {
      for (const t of [...this.rS, ...this.rC, ...this.rG]) if (t) gl.deleteTexture(t);
      for (const f of this.rFbo) if (f) gl.deleteFramebuffer(f);
      const s = this.side;
      this.rS = [this.mkTex(s), this.mkTex(s)];
      this.rC = [this.mkTex(s), this.mkTex(s)];
      this.rG = [this.mkTex(s), this.mkTex(s)];
      if (this.rE) gl.deleteTexture(this.rE);
      this.rE = this.mkTex(s);
      this.rFbo = [0, 1].map((k) => {
        const f = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.rS[k], 0);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.rC[k], 0);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, this.rG[k], 0);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT3, gl.TEXTURE_2D, this.rE, 0);
        return f;
      });
      const okFb = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      if (!okFb) {
        this.failed = true;
        return false;
      }
      this.rSide = s;
    }
    const done = this.state();
    const side = this.side;
    const rows = Math.ceil(n / side);
    this.rCur = 0;
    this.upload(this.rS[0]!, this.S, 0, side, rows);
    this.upload(this.texA!, this.A, 1, side, rows);
    this.upload(this.rC[0]!, this.C, 3, side, rows);
    this.upload(this.rG[0]!, this.G, 4, side, rows);
    done();
    this.resident = true;
    this.waiting = 0;
    for (let q = 2; q < n * 4; q += 4) if (this.G[q] > 0.5) this.waiting++;
    if (this.cSync) gl.deleteSync(this.cSync);
    this.cSync = null;
    return true;
  }

  /** New homes or flags for resident particles (from A). */
  homes(n: number) {
    if (!this.resident) return;
    const done = this.state();
    this.upload(this.texA!, this.A, 1, this.side, Math.ceil(n / this.side));
    done();
  }

  /** One step for the resident particles, all on the GPU. */
  step(n: number, F: SimForces, R: ResStep) {
    if (!this.resident || n <= 0) return false;
    const gl = this.gl!;
    const done = this.state();
    const side = this.side;
    const rows = Math.ceil(n / side);
    if (R.steer || R.ff) this.steerPass(n, R);
    if (R.param) this.homesPass(n, R.param);
    else this.litOn = false;
    const a = this.rCur;
    const b = 1 - a;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.rS[a]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texA);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.texB);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.rC[a]);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.rG[a]);
    if (R.swarm && !this.flock(n, R.swarm, a)) R = { ...R, swarm: null };
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, R.swarm ? this.fOut!.t : this.texB);
    gl.useProgram(this.rprog);
    this.forces(this.ru, { ...F, swarm: !!R.swarm }, side);
    const U = (k: string) => this.ru.get(k) ?? null;
    gl.uniform1i(U('uEdge'), R.edge);
    gl.uniform1i(U('uLifeOn'), R.lifeOn ? 1 : 0);
    gl.uniform1f(U('uRenewP'), R.renewP);
    gl.uniform1f(U('uFadeIn'), R.fadeIn);
    gl.uniform1f(U('uFadeOut'), R.fadeOut);
    gl.uniform3f(U('uLaunch'), R.launch[0], R.launch[1], R.launch[2]);
    gl.uniform1i(U('uG'), 4);
    gl.uniform1i(U('uEnter'), R.enter ? 1 : 0);
    gl.uniform1i(U('uEmit'), R.emit);
    gl.uniform1i(U('uEmitOut'), R.emitOut ? 1 : 0);
    gl.uniform2f(U('uEmitXY'), R.emitXY[0], R.emitXY[1]);
    gl.uniform1f(U('uEmitR'), R.emitR);
    gl.uniform1f(U('uEmitAng'), R.emitAng);
    gl.uniform1f(U('uCamA'), R.camA);
    gl.uniform3f(U('uPtrAt'), R.ptrAt[0], R.ptrAt[1], R.ptrAt[2]);
    gl.uniform1i(U('uHitW'), R.hitW);
    gl.uniform1i(U('uHitDo'), R.hitDo);
    gl.uniform1f(U('uFloorY'), R.floorY);
    gl.uniform1f(U('uBowlD'), R.bowlD);
    gl.uniform1f(U('uHitFric'), R.hitFric);
    gl.uniform1f(U('uHitBounce'), R.hitBounce);
    this.obstacles(R);
    gl.uniform1i(U('uOb'), 5);
    gl.uniform1i(U('uSt'), 6);
    gl.uniform1i(U('uObOn'), R.ob ? 1 : 0);
    gl.uniform1i(U('uHitOb'), R.hitOb ? 1 : 0);
    gl.uniform1i(U('uNSt'), Math.min(RES_MAX_STONES, R.stones.length));
    gl.uniform1f(U('uObCell'), R.cell);
    gl.uniform1f(U('uObM'), R.obMargin);
    gl.uniform1f(U('uObF'), R.obF);
    gl.uniform1f(U('uObIn'), R.obIn);
    gl.uniform1f(U('uStM'), R.stoneM);
    // Births: the CPU's count this frame, spread by chance over the waiting
    // (then, if there are more births than waiting, over the living).
    const D = Math.min(this.waiting, n);
    const K = R.births;
    gl.uniform2f(U('uEmitP'), D > 0 ? Math.min(1, K / D) : 0, K > D && n > D ? Math.min(1, (K - D) / (n - D)) : 0);
    const memEv = R.steer?.mode === 5 && this.memTex() ? 1 : 0;
    const evOn = (R.evOn ?? 0) | (memEv ? 8 : 0);
    gl.uniform1i(U('uEvOn'), evOn);
    gl.uniform1i(U('uMemEv'), memEv);
    gl.activeTexture(gl.TEXTURE9);
    gl.bindTexture(gl.TEXTURE_2D, this.memTex() ?? this.texB);
    gl.uniform1i(U('uMem'), 9);
    gl.uniform1f(U('uMeanV'), R.meanV ?? this.meanV);
    gl.uniform1i(U('uSndEdge'), R.sndEdge ? 1 : 0);
    const fx = R.fx ?? [0, 0, 0];
    gl.uniform2f(U('uFxA'), fx[0], fx[1]);
    gl.uniform1f(U('uFxJit'), fx[2]);
    const H = R.hunt;
    const hn = H ? Math.min(HUNT_MAX, H.prey.length) : 0;
    gl.uniform1i(U('uHuntN'), hn);
    if (H && hn) {
      const hb = new Float32Array(HUNT_MAX * 4);
      for (let k = 0; k < hn; k++) {
        hb[k * 4] = Math.min(n - 1, Math.max(0, H.prey[k]));
        hb[k * 4 + 1] = H.boom[k] ?? 1;
      }
      gl.uniform4fv(U('uHunt[0]'), hb);
      gl.uniform1f(U('uHuntSee'), H.see);
      gl.uniform1f(U('uHuntCruise'), H.cruise);
      gl.uniform1i(U('uHuntEat'), H.eat ? 1 : 0);
    }
    const Pl = R.pile && R.hitW > 0 ? R.pile : null;
    gl.uniform1i(U('uPile'), Pl ? 1 : 0);
    gl.activeTexture(gl.TEXTURE8);
    const pileN = Pl ? Math.ceil(F.w / Pl.cell) + 1 : 1;
    gl.bindTexture(gl.TEXTURE_2D, this.pileTex(Pl ? pileN : 1, !Pl));
    gl.uniform1i(U('uPileT'), 8);
    gl.uniform1i(U('uPileN'), pileN);
    gl.uniform1f(U('uPileCell'), Pl ? Pl.cell : 1);
    gl.uniform1f(U('uPileGrain'), Pl ? Pl.grain : 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rFbo[b]);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2, gl.COLOR_ATTACHMENT3]);
    gl.viewport(0, 0, side, rows);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    this.rCur = b;
    this.count(n);
    if (evOn) this.gather(n);
    if (Pl) this.pileCount(n, pileN, Pl.cell);
    if (hn && H) this.huntLook(n, hn, H.see, H.prey);
    this.stepped = true;
    done();
    return true;
  }

  private fTarget(w: number, h: number, fmt: number) {
    const gl = this.gl!;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    const f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f };
  }

  // The grid of the resident particles (state a): their (cell, number) keys
  // sorted into fKey[cur], and each cell's span in fSpan. Units 0, 4, 5 are left bound.
  private grid(n: number, range: number, cols: number, rows: number, a: number, clip = false) {
    const gl = this.gl!;
    if (!this.fProg) {
      const sh = (type: number, src: string) => {
        const o = gl.createShader(type)!;
        gl.shaderSource(o, src);
        gl.compileShader(o);
        return o;
      };
      const P: Record<string, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }> = {};
      for (const [k, fs] of Object.entries({ key: KEY_FS, sort: SORT_FS, span: SPAN_FS, swarm: SWARM_FS, pairs: PAIRS_FS })) {
        const p = gl.createProgram()!;
        gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
        gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
        gl.bindAttribLocation(p, 0, 'p');
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
        const u = new Map<string, WebGLUniformLocation | null>();
        const nU = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
        for (let q = 0; q < nU; q++) {
          const nm = gl.getActiveUniform(p, q)!.name;
          u.set(nm, gl.getUniformLocation(p, nm));
        }
        P[k] = { p, u };
      }
      this.fProg = P;
    }
    // Sort slots: a power of two, laid out 2^a × 2^b.
    const m = Math.max(1, Math.ceil(Math.log2(Math.max(2, n))));
    const KW = 1 << Math.ceil(m / 2);
    const KH = (1 << m) / KW;
    if (KW !== this.fKW || KH !== this.fKH) {
      for (const k of this.fKey) (gl.deleteTexture(k.t), gl.deleteFramebuffer(k.f));
      this.fKey = [this.fTarget(KW, KH, gl.RG32F), this.fTarget(KW, KH, gl.RG32F)];
      this.fKW = KW;
      this.fKH = KH;
    }
    const NC = cols * rows;
    const SW = Math.min(NC, 2048);
    const SH = Math.ceil(NC / SW);
    if (!this.fSpan || this.fSpan.w !== SW || this.fSpan.h < SH) {
      if (this.fSpan) (gl.deleteTexture(this.fSpan.t), gl.deleteFramebuffer(this.fSpan.f));
      this.fSpan = { ...this.fTarget(SW, SH, gl.RG32F), w: SW, h: SH };
    }
    const T = 1 << m;
    const use = (k: string) => {
      const P = this.fProg![k];
      gl.useProgram(P.p);
      const U = (q: string) => P.u.get(q) ?? null;
      gl.uniform1i(U('uS'), 0);
      gl.uniform1i(U('uG'), 4);
      gl.uniform1i(U('uK'), 5);
      gl.uniform1i(U('uSide'), this.side);
      gl.uniform1i(U('uKW'), KW);
      gl.uniform1i(U('uN'), n);
      gl.uniform1f(U('uRange'), range);
      gl.uniform1i(U('uCols'), cols);
      gl.uniform1i(U('uRows'), rows);
      return U;
    };
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.rS[a]);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.rG[a]);
    gl.bindVertexArray(this.quad);
    const pass = (f: WebGLFramebuffer, w: number, h: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.viewport(0, 0, w, h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    const bindK = (k: number) => {
      gl.activeTexture(gl.TEXTURE5);
      gl.bindTexture(gl.TEXTURE_2D, this.fKey[k].t);
    };
    bindK(1);
    gl.uniform1i(use('key')('uClip'), clip ? 1 : 0);
    pass(this.fKey[0].f, KW, KH);
    let cur = 0;
    let U = use('sort');
    for (let ks = 2; ks <= T; ks <<= 1)
      for (let js = ks >> 1; js > 0; js >>= 1) {
        bindK(cur);
        gl.uniform1i(U('uKs'), ks);
        gl.uniform1i(U('uJs'), js);
        pass(this.fKey[1 - cur].f, KW, KH);
        cur = 1 - cur;
      }
    bindK(cur);
    U = use('span');
    gl.uniform1i(U('uT'), T);
    gl.uniform1i(U('uSW'), SW);
    pass(this.fSpan.f, SW, SH);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.fSpan.t);
    return { use, pass, SW, KW, key: this.fKey[cur].t };
  }

  // Flocking's pushes for the resident particles (state a), into fOut.
  private flock(n: number, W: ResSwarm, a: number) {
    const gl = this.gl!;
    const g = this.grid(n, W.range, W.cols, W.rows, a);
    if (!g) return false;
    if (!this.fOut || this.fOut.side !== this.side) {
      if (this.fOut) (gl.deleteTexture(this.fOut.t), gl.deleteFramebuffer(this.fOut.f));
      this.fOut = { ...this.fTarget(this.side, this.side, gl.RGBA32F), side: this.side };
    }
    const U = g.use('swarm');
    gl.uniform1i(U('uSpan'), 6);
    gl.uniform1i(U('uSW'), g.SW);
    gl.uniform1f(U('uFl'), W.fl);
    gl.uniform1f(U('uSp'), W.sp);
    gl.uniform1f(U('uFr2'), W.fr * W.fr);
    gl.uniform1f(U('uSd'), W.sd);
    gl.uniform1f(U('uAlign'), W.align);
    gl.uniform1f(U('uCoh'), W.coh);
    gl.uniform1f(U('uSep'), W.sep);
    const Pr = W.pair;
    gl.uniform1f(U('uLife'), Pr ? Pr.life : 0);
    gl.uniform1f(U('uWater'), Pr ? Pr.water : 0);
    gl.uniform1i(U('uKinds'), Pr ? Pr.kinds : 1);
    if (Pr) {
      gl.uniform1f(U('uReach'), Pr.reach);
      gl.uniform1fv(U('uRules[0]'), Pr.rules);
      gl.uniform1f(U('uWh'), Pr.wh);
      gl.uniform1f(U('uThick'), Pr.thick);
    }
    g.pass(this.fOut.f, this.side, Math.ceil(n / this.side));
    return true;
  }

  /**
   * Each resident particle's near neighbours, for drawing lines between them:
   * up to four numbers per particle (-1: none) in the texture returned.
   * mode 0 constellation links (half the cells round it, two of its own),
   * 1 threads (two), 2 lightning (one, each candidate kept 55% of frames).
   */
  pairs(n: number, mode: 0 | 1 | 2, range: number, cols: number, rows: number, seed: number) {
    if (!this.resident || !this.gl || n <= 0) return null;
    const gl = this.gl;
    const done = this.state();
    const g = this.grid(n, range, cols, rows, this.rCur);
    let out: WebGLTexture | null = null;
    if (g) {
      let T = this.pOut[mode];
      if (!T || T.side !== this.side) {
        if (T) (gl.deleteTexture(T.t), gl.deleteFramebuffer(T.f));
        T = this.pOut[mode] = { ...this.fTarget(this.side, this.side, gl.RGBA32F), side: this.side };
      }
      const U = g.use('pairs');
      gl.uniform1i(U('uSpan'), 6);
      gl.uniform1i(U('uSW'), g.SW);
      gl.uniform1i(U('uMode'), mode);
      gl.uniform1f(U('uSeed'), seed);
      g.pass(T.f, this.side, Math.ceil(n / this.side));
      out = T.t;
    }
    done();
    return out;
  }
  private pOut: ({ t: WebGLTexture; f: WebGLFramebuffer; side: number } | undefined)[] = [];

  /**
   * The resident particles sorted into a grid of cells (halftone, big pixels):
   * span holds each cell's [start, end) in key, whose y is a particle's number.
   * Good until the next step.
   */
  cells(n: number, cell: number, cols: number, rows: number) {
    if (!this.resident || !this.gl || n <= 0) return null;
    const done = this.state();
    const g = this.grid(n, cell, cols, rows, this.rCur, true);
    done();
    return g ? { key: g.key, keyW: g.KW, span: this.fSpan!.t, spanW: g.SW } : null;
  }

  // Ribbons: a ring of each particle's last L places (layer hHead the newest),
  // as main.ts recordHistory() keeps them for the CPU.
  private hTex: WebGLTexture | null = null;
  private hFbo: WebGLFramebuffer | null = null;
  private hL = 0;
  private hSide = 0;
  private hHead = 0;
  /** Add the resident particles' places to the ribbon history (L 0: drop it). */
  history(L: number) {
    const gl = this.gl;
    if (!gl || !this.resident || L < 2) {
      if (gl && this.hTex) (gl.deleteTexture(this.hTex), gl.deleteFramebuffer(this.hFbo));
      this.hTex = this.hFbo = null;
      this.hL = 0;
      return;
    }
    const done = this.state();
    const fresh = !this.hTex || this.hL !== L || this.hSide !== this.side;
    if (fresh) {
      if (this.hTex) (gl.deleteTexture(this.hTex), gl.deleteFramebuffer(this.hFbo));
      this.hTex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.hTex);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RG32F, this.side, this.side, L);
      this.hFbo = gl.createFramebuffer()!;
      this.hL = L;
      this.hSide = this.side;
      this.hHead = 0;
    } else this.hHead = (this.hHead + 1) % L;
    const U = this.use('hcopy', VS, HCOPY_FS);
    if (U) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.rS[this.rCur]);
      gl.uniform1i(U('uS'), 0);
      gl.bindVertexArray(this.quad);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.hFbo);
      gl.viewport(0, 0, this.side, this.side);
      for (let k = 0; k < L; k++) {
        if (!fresh && k !== this.hHead) continue;
        gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.hTex, 0, k);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
    done();
  }
  /** The ribbon history to draw from: its texture array, length and newest layer. */
  histTex() {
    return this.hTex ? { t: this.hTex, L: this.hL, head: this.hHead } : null;
  }

  // The Fluid flow's grid on unit 7 (sent again when it has moved on).
  private fluid(f: SimFluid | null) {
    const gl = this.gl!;
    gl.activeTexture(gl.TEXTURE7);
    if (!this.flTex) {
      this.flTex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this.flTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, 1, 1, 0, gl.RG, gl.FLOAT, new Float32Array(2));
    }
    gl.bindTexture(gl.TEXTURE_2D, this.flTex);
    if (!f || f.gen === this.flGen) return;
    this.flGen = f.gen;
    const N = f.W * f.H;
    if (this.flBuf.length < N * 2) this.flBuf = new Float32Array(N * 2);
    for (let o = 0; o < N; o++) {
      this.flBuf[o * 2] = f.u[o];
      this.flBuf[o * 2 + 1] = f.v[o];
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, f.W, f.H, 0, gl.RG, gl.FLOAT, this.flBuf.subarray(0, N * 2));
  }

  // The obstacle field (sent again only when it changes) and the stones, on units 5 and 6.
  private obstacles(R: ResStep) {
    const gl = this.gl!;
    const nTex = () => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      return t;
    };
    gl.activeTexture(gl.TEXTURE5);
    if (!this.obTex) this.obTex = nTex();
    gl.bindTexture(gl.TEXTURE_2D, this.obTex);
    const ob = R.ob;
    if (ob && ob !== this.obSrc) {
      const a = new Float32Array(ob.W * ob.H * 4);
      for (let k = 0; k < ob.W * ob.H; k++) {
        a[k * 4] = ob.sd[k];
        a[k * 4 + 1] = ob.nx[k];
        a[k * 4 + 2] = ob.ny[k];
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, ob.W, ob.H, 0, gl.RGBA, gl.FLOAT, a);
      this.obSrc = ob;
    } else if (!this.obSrc) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(4));
      this.obSrc = {};
    }
    gl.activeTexture(gl.TEXTURE6);
    if (!this.stTex) {
      this.stTex = nTex();
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, RES_MAX_STONES, 1);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.stTex);
    const ns = Math.min(RES_MAX_STONES, R.stones.length);
    if (ns) {
      for (let k = 0; k < ns; k++) {
        const t = R.stones[k];
        this.stBuf[k * 4] = t.x;
        this.stBuf[k * 4 + 1] = t.y;
        this.stBuf[k * 4 + 2] = t.r;
      }
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, ns, 1, gl.RGBA, gl.FLOAT, this.stBuf.subarray(0, ns * 4));
    }
  }

  // Count the waiting ones (for the emitter): the last count is read if the
  // GPU has finished it, and a new one started.
  private count(n: number) {
    const gl = this.gl!;
    if (this.cSync) {
      const st = gl.clientWaitSync(this.cSync, 0, 0);
      if (st !== gl.ALREADY_SIGNALED && st !== gl.CONDITION_SATISFIED) return;
      gl.deleteSync(this.cSync);
      this.cSync = null;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.cPbo);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.cOut);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      let D = 0, V = 0, L = 0;
      for (let k = 0; k < CNT_W; k++) {
        D += this.cOut[k * 4];
        V += this.cOut[k * 4 + 1];
        L += this.cOut[k * 4 + 2];
      }
      this.waiting = Math.round(D);
      this.alive = Math.round(L);
      if (L > 0) this.meanV = V / L;
    }
    if (!this.cProg) {
      const sh = (type: number, src: string) => {
        const o = gl.createShader(type)!;
        gl.shaderSource(o, src);
        gl.compileShader(o);
        return o;
      };
      const pr = gl.createProgram()!;
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, CNT_VS));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, CNT_FS));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
      this.cProg = pr;
      this.cTex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this.cTex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, CNT_W, 1);
      this.cFbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.cFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.cTex, 0);
      this.cPbo = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.cPbo);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, CNT_W * 16, gl.STREAM_READ);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.cFbo);
    gl.viewport(0, 0, CNT_W, 1);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.cProg);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.rG[this.rCur]);
    gl.uniform1i(gl.getUniformLocation(this.cProg, 'uG'), 4);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.rS[this.rCur]);
    gl.uniform1i(gl.getUniformLocation(this.cProg, 'uS'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texA);
    gl.uniform1i(gl.getUniformLocation(this.cProg, 'uA'), 1);
    gl.uniform1i(gl.getUniformLocation(this.cProg, 'uSide'), this.side);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.disable(gl.BLEND);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.cPbo);
    gl.readPixels(0, 0, CNT_W, 1, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.cSync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  }

  /** The living crowd's mean speed and how many are alive (a frame or two old). */
  meanV = 1;
  alive = 0;
  /** A step has run since the last mirror was started. */
  private stepped = false;

  private mkProg(vs: string, fs: string) {
    const gl = this.gl!;
    const sh = (type: number, src: string) => {
      const o = gl.createShader(type)!;
      gl.shaderSource(o, src);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn('gpusim:', gl.getShaderInfoLog(o));
      return o;
    };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      console.warn('gpusim:', gl.getProgramInfoLog(pr));
      return null;
    }
    const u = new Map<string, WebGLUniformLocation | null>();
    const nU = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS) as number;
    for (let k = 0; k < nU; k++) {
      const info = gl.getActiveUniform(pr, k)!;
      u.set(info.name, gl.getUniformLocation(pr, info.name));
    }
    return { p: pr, u };
  }
  private progs = new Map<string, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> } | null>();
  private use(name: string, vs: string, fs: string) {
    if (!this.progs.has(name)) this.progs.set(name, this.mkProg(vs, fs));
    const P = this.progs.get(name);
    if (!P) return null;
    this.gl!.useProgram(P.p);
    return (k: string) => P.u.get(k) ?? null;
  }
  private target(w: number, h: number, n: number, fmt: number, depth = false) {
    const gl = this.gl!;
    const ts: WebGLTexture[] = [];
    const f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    for (let k = 0; k < n; k++) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + k, gl.TEXTURE_2D, t, 0);
      ts.push(t);
    }
    if (depth) {
      const r = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, r);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r);
    }
    return { f, ts, w, h };
  }
  // An async read of a target's attachments: started now, taken when the GPU is done.
  private reads = new Map<string, { buf: WebGLBuffer; sync: WebGLSync | null; len: number; out: Float32Array }>();
  private readStart(name: string, fb: WebGLFramebuffer, atts: number, w: number, h: number) {
    const gl = this.gl!;
    let R = this.reads.get(name);
    const len = w * h * 4;
    if (R && R.sync) return; // the last one isn't taken yet
    if (!R || R.out.length < len * atts) {
      if (R) gl.deleteBuffer(R.buf);
      R = { buf: gl.createBuffer()!, sync: null, len, out: new Float32Array(len * atts) };
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, R.buf);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, len * atts * 4, gl.STREAM_READ);
      this.reads.set(name, R);
    }
    R.len = len;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, R.buf);
    for (let k = 0; k < atts; k++) {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + k);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, k * len * 4);
    }
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    R.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }
  /** The finished read (null while the GPU is still busy); wait: block for it. */
  private readTake(name: string, wait = false) {
    const gl = this.gl;
    const R = this.reads.get(name);
    if (!gl || !R || !R.sync) return null;
    const st = gl.clientWaitSync(R.sync, wait ? gl.SYNC_FLUSH_COMMANDS_BIT : 0, 0);
    if (!wait && st !== gl.ALREADY_SIGNALED && st !== gl.CONDITION_SATISFIED) return null;
    gl.deleteSync(R.sync);
    R.sync = null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, R.buf);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, R.out, 0, R.out.length);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    return R;
  }

  // --- events ---------------------------------------------------------------
  private evT: { f: WebGLFramebuffer; ts: WebGLTexture[]; w: number; h: number } | null = null;
  private gather(n: number) {
    const gl = this.gl!;
    if (!this.evT) this.evT = this.target(EV_N, 1, 3, gl.RGBA32F);
    if (this.reads.get('ev')?.sync) return; // last frame's not read yet: skip one
    const U = this.use('ev', EV_VS, EV_FS);
    if (!U) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.evT.f);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
    gl.viewport(0, 0, EV_N, 1);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.rE);
    gl.uniform1i(U('uE'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.rS[this.rCur]);
    gl.uniform1i(U('uS'), 1);
    gl.uniform1i(U('uSide'), this.side);
    gl.uniform1ui(U('uFrame'), this.frame);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    this.readStart('ev', this.evT.f, 3, EV_N, 1);
  }
  /** What happened in the steps the GPU has finished since the last call. */
  events(): SimEvent[] {
    const R = this.readTake('ev');
    if (!R) return [];
    const o = R.out;
    const E: SimEvent[] = [];
    const L = R.len;
    for (let k = 0; k < EV_N; k++) {
      const q = k * 4;
      if (o[q + 3] < 0.5) continue;
      E.push({ i: o[q], kind: Math.round(o[q + 1]), k: o[q + 2], x: o[L + q], y: o[L + q + 1], vx: o[L + q + 2], vy: o[L + q + 3], nx: o[2 * L + q], ny: o[2 * L + q + 1] });
    }
    return E;
  }

  // --- steering and the fireflies' clocks ------------------------------------
  private mT: WebGLTexture[] = [];
  private mFbo: WebGLFramebuffer[] = [];
  private mCur = 0;
  private mSide = 0;
  private tS: WebGLTexture | null = null;
  private tSFbo: WebGLFramebuffer | null = null;
  private trT: WebGLTexture | null = null;
  private trW = 0;
  private trH = 0;
  /** The fireflies' mean phase (sine, cosine), a frame or two old. */
  ffMean: [number, number] = [0, 0];
  /** Each resident particle's memory (STEER_FS): blink phase, what it carries. Null before any steering. */
  memTex() {
    return this.mT.length && this.mSide === this.side ? this.mT[this.mCur] : null;
  }
  private memInit() {
    const gl = this.gl!;
    if (this.mT.length && this.mSide === this.side) return;
    for (const t of this.mT) gl.deleteTexture(t);
    for (const f of this.mFbo) gl.deleteFramebuffer(f);
    if (this.tS) (gl.deleteTexture(this.tS), gl.deleteFramebuffer(this.tSFbo));
    const s = this.side;
    // Random blink phases to start, nothing carried.
    const init = new Float32Array(s * s * 4);
    for (let k = 0; k < s * s; k++) init[k * 4] = random() * Math.PI * 2;
    this.mT = [this.mkTex(s), this.mkTex(s)];
    this.upload(this.mT[0], init, 0, s, s);
    this.upload(this.mT[1], init, 0, s, s);
    this.tS = this.mkTex(s);
    this.mFbo = [0, 1].map((k) => {
      const f = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tS, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.mT[k], 0);
      return f;
    });
    this.tSFbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.tSFbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tS, 0);
    this.mSide = s;
    this.mCur = 0;
  }
  // Before the step: new headings (and jumps) into S, memories into M.
  private steerPass(n: number, R: ResStep) {
    const gl = this.gl!;
    const W = R.steer ?? null;
    const ff = R.ff ?? null;
    this.memInit();
    const U = this.use('steer', VS, STEER_FS);
    if (!U) return;
    const side = this.side;
    const rows = Math.ceil(n / side);
    const a = this.rCur;
    const binds: [string, WebGLTexture | null][] = [['uS', this.rS[a]], ['uC', this.rC[a]], ['uG', this.rG[a]], ['uM', this.mT[this.mCur]]];
    if (W && W.trail) {
      if (!this.trT || this.trW !== W.gw || this.trH !== W.gh) {
        if (this.trT) gl.deleteTexture(this.trT);
        this.trT = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, this.trT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, W.gw, W.gh);
        this.trW = W.gw;
        this.trH = W.gh;
      }
      gl.bindTexture(gl.TEXTURE_2D, this.trT);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, W.gw, W.gh, gl.RGBA, gl.FLOAT, W.trail.subarray(0, W.gw * W.gh * 4));
    }
    // A trail grown on the GPU (fieldsim.ts) is read where it is.
    binds.push(['uT', W ? (W.trail ? this.trT : W.tex ?? this.rS[a]) : this.rS[a]]);
    binds.forEach(([k, t], u) => {
      gl.activeTexture(gl.TEXTURE0 + u);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(U(k), u);
    });
    gl.uniform1i(U('uSide'), side);
    gl.uniform1i(U('uN'), n);
    gl.uniform1ui(U('uFrame'), (this.frameNo = (this.frameNo + 1) >>> 0));
    gl.uniform1i(U('uMode'), W ? W.mode : 0);
    gl.uniform1i(U('uFF'), ff ? 1 : 0);
    if (ff) {
      const [ms, mc] = this.ffMean;
      gl.uniform1f(U('uDtS'), ff.dt);
      gl.uniform1f(U('uPull'), Math.hypot(ms, mc));
      gl.uniform1f(U('uToward'), Math.atan2(ms, mc));
      gl.uniform1i(U('uBeat'), ff.beat ? 1 : 0);
    }
    if (W) {
      gl.uniform1f(U('uTc'), W.c);
      gl.uniform2i(U('uTn'), W.gw, W.gh);
      gl.uniform1f(U('uTurn'), Math.min(1, W.dt * 60));
      const lk = W.look ?? [0.6, 11, 0.35];
      gl.uniform3f(U('uLook'), lk[0], lk[1], lk[2]);
      gl.uniform1i(U('uEvery'), Math.max(1, W.every));
      gl.uniform2f(U('uNest'), W.nest[0], W.nest[1]);
      const fn = Math.min(8, W.food.length >> 1);
      gl.uniform1i(U('uFoodN'), fn);
      if (fn) gl.uniform2fv(U('uFood[0]'), new Float32Array(16).fill(0).map((_, k) => W.food[k] ?? 0));
      gl.uniform1f(U('uReach'), W.reach);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.mFbo[1 - this.mCur]);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, side, rows);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    this.mCur = 1 - this.mCur;
    // The new S back in place (only S: the step writes all four next).
    if (W) {
      const C = this.use('copy', VS, COPY_FS);
      if (C) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.tS);
        gl.uniform1i(C('uS'), 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.rFbo[a]);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE, gl.NONE, gl.NONE]);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
      }
    }
    if (ff) this.ffSum(n);
  }
  private frameNo = 0;
  /** Start the GPU's own random counters again (a replayed take: rng.ts reseed). */
  /** The fluid's ink to draw (null: none this step), its grid's cell and size. */
  fluidInk() {
    const f = this.fgl;
    const t = f?.inkTex;
    return f && t ? { tex: t, cell: f.cell, W: f.W, H: f.H } : null;
  }
  restartCounters() {
    this.frame = 0;
    this.frameNo = 0;
    if (this.fgl && this.gl) {
      const done = this.state();
      this.fgl.reset();
      done();
    }
  }
  // The fireflies' phases added up (sine, cosine, count), read back later.
  private ffT: { f: WebGLFramebuffer; ts: WebGLTexture[]; w: number; h: number } | null = null;
  private ffSum(n: number) {
    const gl = this.gl!;
    const R = this.readTake('ff');
    if (R) {
      let ss = 0, cc = 0, nn = 0;
      for (let k = 0; k < 256; k++) (ss += R.out[k * 4], cc += R.out[k * 4 + 1], nn += R.out[k * 4 + 2]);
      if (nn > 0) this.ffMean = [ss / nn, cc / nn];
    }
    if (this.reads.get('ff')?.sync) return;
    if (!this.ffT) this.ffT = this.target(256, 1, 1, gl.RGBA16F);
    const U = this.use('ffsum', FF_VS, FF_FS);
    if (!U) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ffT.f);
    gl.viewport(0, 0, 256, 1);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.mT[this.mCur]);
    gl.uniform1i(U('uM'), 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.rG[this.rCur]);
    gl.uniform1i(U('uG'), 1);
    gl.uniform1i(U('uSide'), this.side);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.disable(gl.BLEND);
    this.readStart('ff', this.ffT.f, 1, 256, 1);
  }

  // --- the moving shapes' homes --------------------------------------------
  private pT: WebGLTexture[] = [];
  private pSide = 0;
  private hA: WebGLTexture | null = null;
  private hAFbo: WebGLFramebuffer | null = null;
  private aFbo: WebGLFramebuffer | null = null;
  private litT: WebGLTexture | null = null;
  private litOn = false;
  /** The light on each particle and how much it faces you (x, y), when a shape works them out here. */
  litTex() {
    return this.litOn && this.litT ? this.litT : null;
  }
  /** The moving shape's data (ResParam): P, Q and F, n particles each; only those given are sent. */
  paramSet(n: number, P: Float32Array | null, Q: Float32Array | null, F: Float32Array | null) {
    if (!this.resident || !this.gl) return;
    const gl = this.gl;
    const done = this.state();
    const s = this.side;
    if (this.pSide !== s || !this.pT.length) {
      for (const t of this.pT) gl.deleteTexture(t);
      this.pT = [this.mkTex(s), this.mkTex(s), this.mkTex(s)];
      this.pSide = s;
    }
    const rows = Math.ceil(n / s);
    [P, Q, F].forEach((a, k) => {
      if (!a) return;
      const len = rows * s * 4;
      const buf = a.length >= len ? a : (() => { const b = new Float32Array(len); b.set(a.subarray(0, Math.min(a.length, len))); return b; })();
      this.upload(this.pT[k], buf, 0, s, rows);
    });
    done();
  }
  private homesPass(n: number, H: ResParam) {
    const gl = this.gl!;
    if (this.pSide !== this.side || !this.pT.length) return;
    const s = this.side;
    if (!this.hA || this.litOn === undefined || this.hASide !== s) {
      if (this.hA) (gl.deleteTexture(this.hA), gl.deleteTexture(this.litT), gl.deleteFramebuffer(this.hAFbo), gl.deleteFramebuffer(this.aFbo));
      this.hA = this.mkTex(s);
      this.litT = this.mkTex(s);
      this.hAFbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.hAFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.hA, 0);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.litT, 0);
      this.aFbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.aFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texA, 0);
      this.hASide = s;
    }
    const fr = H.kind === 1 && H.frac && H.frac.mode > 0 ? H.frac : null;
    if (fr?.mode === 4) this.juliaStep(n, fr.c);
    const U = this.use('homes', VS, HOMES_FS);
    if (!U) return;
    gl.uniform1i(U('uFrac'), fr ? fr.mode : 0);
    if (fr) {
      gl.uniform4f(U('uFz'), fr.p[0], fr.p[1], fr.k, fr.turn);
      gl.uniform1f(U('uFL'), fr.L);
      gl.uniform1f(U('uZoom'), fr.zoom);
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, this.jT ? this.jT[this.jCur] : null);
      gl.uniform1i(U('uJ'), 7);
    }
    [this.texA, this.pT[0], this.pT[1], this.pT[2]].forEach((t, u) => {
      gl.activeTexture(gl.TEXTURE0 + u);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    gl.uniform1i(U('uA'), 0);
    gl.uniform1i(U('uP'), 1);
    gl.uniform1i(U('uQ'), 2);
    gl.uniform1i(U('uF'), 3);
    const path = H.kind === 2 && H.path !== undefined && H.path >= 0 && this.pathT ? this.pathT : null;
    gl.uniform1i(U('uPathN'), path ? this.pathN : 0);
    if (path) {
      gl.activeTexture(gl.TEXTURE8);
      gl.bindTexture(gl.TEXTURE_2D, path);
      gl.uniform1i(U('uPath'), 8);
      gl.uniform1f(U('uPathT'), H.path!);
    }
    const md = H.model && this.mdl ? this.mdl : null;
    gl.uniform1i(U('uModel'), md ? 1 : 0);
    if (md) {
      [md.tri, md.tb, md.posed].forEach((t, k) => {
        gl.activeTexture(gl.TEXTURE4 + k);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.uniform1i(U('uTri'), 4);
      gl.uniform1i(U('uTb'), 5);
      gl.uniform1i(U('uPV'), 6);
      gl.uniform1i(U('uTS'), md.ts);
      gl.uniform1i(U('uVS'), md.vs);
      gl.uniform3f(U('uMid'), md.g.mid[0], md.g.mid[1], md.g.mid[2]);
      gl.uniform1f(U('uMk'), md.g.k);
    }
    gl.uniform1i(U('uSide'), s);
    gl.uniform1i(U('uN'), n);
    gl.uniform1i(U('uKind'), H.kind);
    gl.uniform1i(U('uGeoT'), H.geoT);
    gl.uniform2f(U('uC'), H.c[0], H.c[1]);
    gl.uniform1f(U('uR'), H.R);
    gl.uniform1f(U('uSpin'), H.spin);
    gl.uniform1f(U('uTime'), H.time);
    gl.uniform1f(U('uSpan'), H.span);
    gl.uniform1f(U('uYaw'), H.yaw);
    gl.uniform1f(U('uPitch'), H.pitch);
    gl.uniform1f(U('uLight'), H.light);
    gl.uniform1i(U('uFacing'), H.facing ? 1 : 0);
    gl.uniform1f(U('uGlide'), H.glide);
    gl.uniform1f(U('uSplit'), H.split);
    const sp = H.spec;
    if (sp) {
      gl.uniform1i(U('uSpecN'), Math.min(SPEC_N, sp.n));
      gl.uniform1i(U('uLay'), sp.lay);
      gl.uniform1i(U('uPeaks'), sp.peaks ? 1 : 0);
      gl.uniform1f(U('uCap'), sp.cap);
      gl.uniform1f(U('uGap'), sp.gap);
      gl.uniform1f(U('uW'), sp.w);
      gl.uniform1f(U('uRingSpin'), sp.spin);
      gl.uniform1fv(U('uSpec[0]'), sp.lv.subarray(0, SPEC_N));
      gl.uniform1fv(U('uPeak[0]'), sp.peak.subarray(0, SPEC_N));
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hAFbo);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, s, Math.ceil(n / s));
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    // Back into A (the CPU's own changes to it go on top, as before).
    const C = this.use('copy', VS, COPY_FS);
    if (C) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.hA);
      gl.uniform1i(C('uS'), 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.aFbo);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    this.litOn = H.kind === 2 && (H.light > 0 || H.facing);
  }
  private hASide = 0;
  // A strange attractor's loop (pathSet), one row of points.
  private pathT: WebGLTexture | null = null;
  private pathN = 0;
  private pathFor: Float32Array | null = null;
  /** The loop the homes travel along (x, y, z, 0 per point), sent when it changes. */
  pathSet(P: Float32Array, N: number) {
    if (!this.gl || this.pathFor === P) return;
    const gl = this.gl;
    const done = this.state();
    if (!this.pathT || this.pathN !== N) {
      if (this.pathT) gl.deleteTexture(this.pathT);
      this.pathT = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this.pathT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, N, 1);
      this.pathN = N;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.pathT);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, 1, gl.RGBA, gl.FLOAT, P);
    this.pathFor = P;
    done();
  }
  // The Julia set's points, ping-ponged (juliaSet, juliaStep).
  private jT: WebGLTexture[] | null = null;
  private jF: WebGLFramebuffer[] = [];
  private jCur = 0;
  private jSide = 0;
  /** Start the Julia set's points (count, x and y each, as fractals.ts juliaPoints has them). */
  juliaSet(pts: Float32Array, count: number) {
    if (!this.resident || !this.gl) return;
    const gl = this.gl;
    const s = this.side;
    const done = this.state();
    if (!this.jT || this.jSide !== s) {
      if (this.jT) (this.jT.forEach((t) => gl.deleteTexture(t)), this.jF.forEach((f) => gl.deleteFramebuffer(f)));
      this.jT = [this.mkTex(s), this.mkTex(s)];
      this.jF = this.jT.map((t) => {
        const f = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        return f;
      });
      this.jSide = s;
    }
    const b = new Float32Array(s * s * 4);
    for (let i = 0; i < Math.min(count, s * s); i++) (b[i * 4] = pts[i * 2]), (b[i * 4 + 1] = pts[i * 2 + 1]);
    this.jCur = 0;
    this.upload(this.jT[0], b, 0, s, s);
    done();
  }
  private juliaStep(n: number, c: [number, number]) {
    const gl = this.gl!;
    if (!this.jT || this.jSide !== this.side) return;
    const U = this.use('julia', VS, JULIA_FS);
    if (!U) return;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.jT[this.jCur]);
    gl.uniform1i(U('uJ'), 0);
    gl.uniform1i(U('uSide'), this.side);
    gl.uniform1i(U('uN'), n);
    gl.uniform2f(U('uCc'), c[0], c[1]);
    this.jCur ^= 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.jF[this.jCur]);
    gl.viewport(0, 0, this.side, Math.ceil(n / this.side));
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // --- animated models posed here -------------------------------------------
  private mdl: { g: ModelGpu; vs: number; ts: number; fs: number; vp: WebGLTexture; vj: WebGLTexture; vw: WebGLTexture; vt: WebGLTexture; tri: WebGLTexture; tb: WebGLTexture; fr: WebGLTexture; posed: WebGLTexture; f: WebGLFramebuffer; buf: Float32Array } | null = null;
  // A square texture holding len texels from a (padded to its side).
  private sqTex(a: Float32Array, len: number) {
    const side = Math.max(4, Math.ceil(Math.sqrt(Math.max(1, len))));
    const t = this.mkTex(side);
    const b = new Float32Array(side * side * 4);
    b.set(a.subarray(0, Math.min(a.length, b.length)));
    this.upload(t, b, 0, side, side);
    return { t, side };
  }
  /** The model the homes pass poses (ResParam.model): its vertices and surface points, sent once. */
  modelSet(g: ModelGpu) {
    if (!this.init() || this.mdl?.g === g) return !!this.mdl;
    const gl = this.gl!;
    const done = this.state();
    this.modelDrop();
    const vp = this.sqTex(g.vp, g.V);
    const vt = (() => {
      // The morph targets sit at v × T + m, in a texture of the vertices' side.
      const n = Math.max(1, g.V * g.T);
      const side = vp.side;
      const rows = Math.max(1, Math.ceil(n / side));
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, side, rows);
      const b = new Float32Array(side * rows * 4);
      b.set(g.vt.subarray(0, Math.min(g.vt.length, b.length)));
      this.upload(t, b, 0, side, rows);
      return t;
    })();
    const tri = this.sqTex(g.tri, g.count);
    const tb = this.sqTex(g.tb, g.count);
    const texels = Math.ceil(g.frameLen / 4);
    const fs = Math.max(4, Math.ceil(Math.sqrt(texels)));
    const posed = this.mkTex(vp.side);
    const f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, posed, 0);
    this.mdl = { g, vs: vp.side, ts: tri.side, fs, vp: vp.t, vj: this.sqTex(g.vj, g.V).t, vw: this.sqTex(g.vw, g.V).t, vt, tri: tri.t, tb: tb.t, fr: this.mkTex(fs), posed, f, buf: new Float32Array(fs * fs * 4) };
    done();
    return true;
  }
  private modelDrop() {
    const m = this.mdl;
    if (!m) return;
    const gl = this.gl!;
    for (const t of [m.vp, m.vj, m.vw, m.vt, m.tri, m.tb, m.fr, m.posed]) gl.deleteTexture(t);
    gl.deleteFramebuffer(m.f);
    this.mdl = null;
  }
  /** Pose the model for a clip at t (-1: at rest): its matrices go up, the vertices are posed here. */
  modelFrame(clip: number, t: number) {
    const m = this.mdl;
    if (!m || !this.gl) return;
    const gl = this.gl;
    const g = m.g;
    m.g.frame(clip, t, m.buf);
    const done = this.state();
    this.upload(m.fr, m.buf, 0, m.fs, Math.ceil(Math.ceil(g.frameLen / 4) / m.fs));
    const U = this.use('vpose', VS, VPOSE_FS);
    if (U) {
      [m.vp, m.vj, m.vw, m.vt, m.fr].forEach((tx, k) => {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, tx);
      });
      ['uVP', 'uVJ', 'uVW', 'uVT', 'uFr'].forEach((k, u) => gl.uniform1i(U(k), u));
      gl.uniform1i(U('uVS'), m.vs);
      gl.uniform1i(U('uV'), g.V);
      gl.uniform1i(U('uT'), g.T);
      gl.uniform1i(U('uNm'), g.nm);
      gl.uniform1i(U('uFS'), m.fs);
      gl.bindFramebuffer(gl.FRAMEBUFFER, m.f);
      gl.viewport(0, 0, m.vs, Math.ceil(g.V / m.vs));
      gl.bindVertexArray(this.quad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    done();
  }

  // --- piles ----------------------------------------------------------------
  private pileT: { f: WebGLFramebuffer; ts: WebGLTexture[]; w: number; h: number } | null = null;
  private pileTex(w: number, clear: boolean) {
    const gl = this.gl!;
    if (!this.pileT || this.pileT.w < w) {
      this.pileT = this.target(Math.max(w, 64), 1, 1, gl.RGBA16F);
      clear = true;
    }
    if (clear) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.pileT.f);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    return this.pileT.ts[0];
  }
  private pileCount(n: number, cols: number, cell: number) {
    const gl = this.gl!;
    this.pileTex(cols, true);
    const U = this.use('pile', PILE_VS, ONE_FS);
    if (!U) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pileT!.f);
    gl.viewport(0, 0, cols, 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.rS[this.rCur]);
    gl.uniform1i(U('uS'), 0);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.rG[this.rCur]);
    gl.uniform1i(U('uG'), 4);
    gl.uniform1i(U('uSide'), this.side);
    gl.uniform1i(U('uN'), cols);
    gl.uniform1f(U('uCell'), cell);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.disable(gl.BLEND);
  }

  // --- hunters --------------------------------------------------------------
  private huntT: { f: WebGLFramebuffer; ts: WebGLTexture[]; w: number; h: number } | null = null;
  private huntLook(n: number, hn: number, see: number, prey: number[]) {
    const gl = this.gl!;
    if (!this.huntT) this.huntT = this.target(HUNT_MAX, 2, 1, gl.RGBA32F, true);
    if (this.reads.get('hunt')?.sync) return;
    const U = this.use('hunt', HUNT_VS, HUNT_FS);
    if (!U) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.huntT.f);
    gl.viewport(0, 0, HUNT_MAX, 2);
    gl.clearColor(-1, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.rS[this.rCur]);
    gl.uniform1i(U('uS'), 0);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, this.rG[this.rCur]);
    gl.uniform1i(U('uG'), 4);
    gl.uniform1i(U('uSide'), this.side);
    gl.uniform1i(U('uH'), hn);
    gl.uniform1f(U('uSee'), see);
    const pr = new Float32Array(HUNT_MAX);
    for (let k = 0; k < hn; k++) pr[k] = Math.min(n - 1, Math.max(0, prey[k] ?? 0));
    gl.uniform1fv(U('uPrey[0]'), pr);
    gl.bindVertexArray(null);
    gl.drawArraysInstanced(gl.POINTS, 0, n, hn);
    gl.disable(gl.DEPTH_TEST);
    gl.clearColor(0, 0, 0, 0);
    this.readStart('hunt', this.huntT.f, 1, HUNT_MAX, 2);
  }
  /** Each hunter's place and the nearest prey it saw (-1: none), once the GPU has them. */
  hunters() {
    const R = this.readTake('hunt');
    if (!R) return null;
    const o = R.out;
    const out: { x: number; y: number; d: number; near: number }[] = [];
    for (let k = 0; k < HUNT_MAX; k++) out.push({ x: o[(HUNT_MAX + k) * 4], y: o[(HUNT_MAX + k) * 4 + 1], d: o[(HUNT_MAX + k) * 4 + 2], near: Math.round(o[k * 4]) });
    return out;
  }

  // --- writes from the CPU ----------------------------------------------------
  private putBuf: WebGLBuffer | null = null;
  private putVao: WebGLVertexArrayObject | null = null;
  private putData = new Float32Array(0);
  /** How many particles the resident textures hold. */
  get capacity() {
    return this.resident ? this.rSide * this.rSide : 0;
  }
  /** Send particles `list` (m of them) from the staging arrays S, C and G; or only G's gone (y), or C's tone (z). */
  write(list: ArrayLike<number>, m: number, only: SimWrite = '') {
    if (!this.resident || m <= 0) return;
    const gl = this.gl!;
    const done = this.state();
    const U = this.use('put', PUT_VS, PUT_FS);
    if (!U) return done();
    if (!this.putBuf) {
      this.putBuf = gl.createBuffer()!;
      this.putVao = gl.createVertexArray()!;
      gl.bindVertexArray(this.putVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.putBuf);
      const pr = this.progs.get('put')!.p;
      const at = (name: string, size: number, off: number) => {
        const loc = gl.getAttribLocation(pr, name);
        if (loc < 0) return;
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 13 * 4, off * 4);
      };
      at('idx', 1, 0);
      at('s', 4, 1);
      at('cc', 4, 5);
      at('g', 4, 9);
    }
    if (this.putData.length < m * 13) this.putData = new Float32Array(Math.max(m, 256) * 13 * 2);
    const D = this.putData;
    for (let k = 0; k < m; k++) {
      const i = list[k];
      const o = k * 13;
      const q = i * 4;
      D[o] = i;
      for (let c = 0; c < 4; c++) {
        D[o + 1 + c] = this.S[q + c];
        D[o + 5 + c] = this.C[q + c];
        D[o + 9 + c] = this.G[q + c];
      }
    }
    gl.bindVertexArray(this.putVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.putBuf);
    gl.bufferData(gl.ARRAY_BUFFER, D.subarray(0, m * 13), gl.STREAM_DRAW);
    gl.uniform1i(U('uSide'), this.side);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rFbo[this.rCur]);
    if (only === 'gone' || only === 'gl') {
      gl.drawBuffers([gl.NONE, gl.NONE, gl.COLOR_ATTACHMENT2]);
      gl.colorMask(only === 'gl', only === 'gone', false, false);
    } else if (only === 'tone') {
      gl.drawBuffers([gl.NONE, gl.COLOR_ATTACHMENT1]);
      gl.colorMask(false, false, true, false);
    } else if (only === 'move') gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    else gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
    gl.viewport(0, 0, this.side, this.side);
    gl.drawArrays(gl.POINTS, 0, m);
    gl.colorMask(true, true, true, true);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    done();
  }

  // --- a copy for the CPU -----------------------------------------------------
  private mirN = 0;
  /** Start copying the particles back for the CPU to read (S; with all: C and G too). */
  mirrorStart(n: number, all: boolean) {
    if (!this.resident || n <= 0 || !this.stepped) return false;
    const rows = Math.ceil(n / this.side);
    const name = all ? 'mirA' : 'mirS';
    if (this.reads.get(name)?.sync) return false;
    const done = this.state();
    this.readStart(name, this.rFbo[this.rCur]!, all ? 3 : 1, this.side, rows);
    this.mirN = n;
    this.stepped = false;
    done();
    return true;
  }
  /** The finished copy: S, then C and G (4 floats a particle each), or null while the GPU is busy. */
  mirrorTake(all: boolean, wait = false) {
    const R = this.readTake(all ? 'mirA' : 'mirS', wait);
    return R ? { out: R.out, len: R.len, n: this.mirN } : null;
  }

  // The Fluid flow on the GPU (fluidgl.ts), in this context.
  private fgl: FluidGL | null = null;
  /** The GPU fluid's grid (cell size, cells across and down), once it has stepped. */
  get fluidGrid() {
    return this.fgl && this.fgl.tex ? { W: this.fgl.W, H: this.fgl.H, cell: this.fgl.cell, gen: this.fgl.gen } : null;
  }
  /** Step the Fluid flow on the GPU; the particles (resident, or last sent) push it by `push` (0..1). False: it can't run here. */
  fluidStep(P: FluidIn, push: number, n: number, ink: FluidInk | null = null) {
    if (!this.init()) return false;
    const gl = this.gl!;
    if (!this.fgl) this.fgl = new FluidGL(gl);
    const done = this.state();
    const parts = n <= 0 ? null : this.resident ? { S: this.rS[this.rCur]!, G: this.rG[this.rCur]!, C: this.rC[this.rCur] ?? null, n, side: this.side } : this.texS && this.side * this.side >= n ? { S: this.texS, G: null, n, side: this.side } : null;
    const ok = this.fgl.step(P, parts, push, ink);
    done();
    return ok;
  }

  // The CPU's extras per particle for drawing (webgl.ts rK): K staging.
  K = new Float32Array(0);
  private texK: WebGLTexture | null = null;
  private kSide = 0;
  /** Send K (4 floats a particle) for n particles; the texture to draw with. */
  extras(n: number) {
    if (!this.resident || n <= 0) return null;
    const gl = this.gl!;
    const side = this.rSide;
    if (this.kSide !== side) {
      if (this.texK) gl.deleteTexture(this.texK);
      this.texK = this.mkTex(side);
      this.kSide = side;
    }
    if (this.K.length < side * side * 4) return null;
    const done = this.state();
    this.upload(this.texK!, this.K, 5, side, Math.ceil(n / side));
    done();
    return this.texK;
  }
  private kMix: { f: WebGLFramebuffer; t: WebGLTexture; side: number } | null = null;
  /**
   * The drawing's extras when a shape's light and facing come from the homes
   * pass: those alone (cpu false), or with the CPU's colours in K (sent here).
   */
  extrasLit(n: number, cpu: boolean) {
    if (!this.litOn || !this.litT) return cpu ? this.extras(n) : null;
    if (!cpu) return this.litT;
    const K = this.extras(n);
    if (!K) return this.litT;
    const gl = this.gl!;
    const s = this.side;
    if (!this.kMix || this.kMix.side !== s) {
      if (this.kMix) (gl.deleteTexture(this.kMix.t), gl.deleteFramebuffer(this.kMix.f));
      const t = this.mkTex(s);
      const f = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      this.kMix = { f, t, side: s };
    }
    const done = this.state();
    const U = this.use('kmix', VS, KMIX_FS);
    if (U) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, K);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.litT);
      gl.uniform1i(U('uK'), 0);
      gl.uniform1i(U('uL'), 1);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.kMix.f);
      gl.viewport(0, 0, s, Math.ceil(n / s));
      gl.bindVertexArray(this.quad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    done();
    return this.kMix.t;
  }
  // Colours worked out here (ResColour): the grid and groups as last sent.
  private kc: { f: WebGLFramebuffer; t: WebGLTexture; side: number } | null = null;
  private cg: { t: WebGLTexture; w: number; h: number; data: Float32Array | null; ver: number } | null = null;
  private grp: { t: WebGLTexture; side: number; data: Int8Array | null; ver: number } | null = null;
  /** The drawing's extras with colours worked out here, from what changed since last time. */
  colours(n: number, R: ResColour) {
    if (!this.resident || !this.gl || n <= 0) return null;
    const gl = this.gl;
    const s = this.side;
    const done = this.state();
    if (!this.kc || this.kc.side !== s) {
      if (this.kc) (gl.deleteTexture(this.kc.t), gl.deleteFramebuffer(this.kc.f));
      const t = this.mkTex(s);
      const f = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      this.kc = { f, t, side: s };
    }
    const G = R.mode === 1 ? R.grid : null;
    if (G) {
      if (!this.cg || this.cg.w !== G.gw || this.cg.h !== G.gh) {
        if (this.cg) gl.deleteTexture(this.cg.t);
        const t = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, G.gw, G.gh);
        this.cg = { t, w: G.gw, h: G.gh, data: null, ver: -1 };
      }
      if (this.cg.data !== G.data || this.cg.ver !== G.ver) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.cg.t);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, G.gw, G.gh, gl.RED, gl.FLOAT, G.data.subarray(0, G.gw * G.gh));
        this.cg.data = G.data;
        this.cg.ver = G.ver;
      }
    }
    const F = R.mode === 3 ? R.face : null;
    if (F) {
      if (!this.grp || this.grp.side !== s) {
        if (this.grp) gl.deleteTexture(this.grp.t);
        this.grp = { t: this.mkTex(s), side: s, data: null, ver: -1 };
      }
      if (this.grp.data !== F.grp || this.grp.ver !== F.ver) {
        const b = new Float32Array(s * s * 4);
        const m = Math.min(F.grp.length, s * s, n);
        for (let i = 0; i < m; i++) b[i * 4] = F.grp[i];
        for (let i = m; i < s * s; i++) b[i * 4] = -1;
        this.upload(this.grp.t, b, 0, s, s);
        this.grp.data = F.grp;
        this.grp.ver = F.ver;
      }
    }
    const U = this.use('kcol', VS, KCOL_FS);
    if (U) {
      const lit = this.litOn && this.litT ? this.litT : null;
      const T = [this.texA!, this.rC[this.rCur]!, lit ?? this.texA!, this.cg?.t ?? this.texA!, this.pT[0] ?? this.texA!, this.grp?.t ?? this.texA!];
      ['uA', 'uC', 'uL', 'uG', 'uP', 'uGrp'].forEach((k, u) => {
        gl.activeTexture(gl.TEXTURE0 + u);
        gl.bindTexture(gl.TEXTURE_2D, T[u]);
        gl.uniform1i(U(k), u);
      });
      const mode = R.mode === 1 && !G ? 0 : R.mode === 2 && (!R.spec || !this.pT[0]) ? 0 : R.mode === 3 && !F ? 0 : R.mode;
      gl.uniform1i(U('uSide'), s);
      gl.uniform1i(U('uN'), n);
      gl.uniform1i(U('uMode'), mode);
      gl.uniform1i(U('uLitOn'), lit ? 1 : 0);
      gl.uniform1i(U('uShades'), R.shades);
      if (G) {
        gl.uniform4f(U('uMap'), G.map[0], G.map[1], G.map[2], G.map[3]);
        gl.uniform2i(U('uGN'), G.gw, G.gh);
      }
      if (R.spec) {
        gl.uniform1i(U('uSpecN'), Math.min(SPEC_N, R.spec.n));
        gl.uniform1i(U('uRing'), R.spec.ring ? 1 : 0);
        gl.uniform1i(U('uCentre'), R.spec.centre ? 1 : 0);
        gl.uniform1fv(U('uSpec[0]'), R.spec.lv.subarray(0, SPEC_N));
      }
      if (F) {
        gl.uniform1i(U('uFaces'), F.faces);
        gl.uniform1i(U('uGroups'), F.groups);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.kc.f);
      gl.viewport(0, 0, s, Math.ceil(n / s));
      gl.bindVertexArray(this.quad);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    done();
    return this.kc.t;
  }
  /** Room in K for the resident textures. */
  kRoom() {
    const len = this.rSide * this.rSide * 4;
    if (this.K.length < len) this.K = new Float32Array(len);
    return this.K;
  }

  /** The resident particles' textures, to draw from. */
  tex() {
    return { S: this.rS[this.rCur]!, C: this.rC[this.rCur]!, A: this.texA!, G: this.rG[this.rCur]!, side: this.side };
  }

  /** Bring the resident particles back: S, C and G are filled (waits for the GPU). keep: they stay resident too. */
  pull(n: number, keep = false) {
    if (!this.resident) return false;
    if (!keep) this.resident = false;
    const gl = this.gl!;
    if (n <= 0) return true;
    const side = this.side;
    const rows = Math.ceil(n / side);
    const len = rows * side * 4;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rFbo[this.rCur]);
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.readPixels(0, 0, side, rows, gl.RGBA, gl.FLOAT, this.S.subarray(0, len));
    gl.readBuffer(gl.COLOR_ATTACHMENT1);
    gl.readPixels(0, 0, side, rows, gl.RGBA, gl.FLOAT, this.C.subarray(0, len));
    gl.readBuffer(gl.COLOR_ATTACHMENT2);
    gl.readPixels(0, 0, side, rows, gl.RGBA, gl.FLOAT, this.G.subarray(0, len));
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return true;
  }
}
