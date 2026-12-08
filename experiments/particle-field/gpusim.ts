// The particles' movement on the GPU. Each frame the CPU hands over every
// particle's place and speed (plus its home, depth and a few flags), one
// shader pass works out the same forces the CPU step does (flow, the finger,
// the music, waves, wells, shapes, gather, depth) and moves them, and the
// result comes back so every style can draw it as before. The CPU keeps the
// cheap per-particle bookkeeping (lifespans, births) and what happens after
// the move (edges, floors, obstacles), so nothing else has to change.

import { SCOPE_PTS } from './showinst.ts';
import { FluidGL } from './fluidgl.ts';
import type { FluidIn } from './fluid.ts';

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
  /** Pitches: strength, map (0 mixed, 1 across, 2 rings), move (0 jump, 1 burst, 2 shiver), and how hard each of the PITCH_N pitches is coming in. */
  pitch?: { k: number; map: number; move: number; hit: Float32Array } | null;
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
};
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
export const RES_MAX_STONES = 128;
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
uniform vec2 uScope[${SCOPE_PTS}]; uniform float uScopeK; uniform vec4 uCh;
// Show the instruments' experimental ones (see SimForces.exp).
uniform vec4 uPk[${EXP_MAX}], uSp[${EXP_MAX}], uPath, uExp; uniform int uPkN, uSpN; uniform float uEq[${EXP_MAX}];
// Pitches (see SimForces.pitch).
uniform float uPit[${PITCH_N}]; uniform float uPitK; uniform int uPitMap, uPitMove;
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
  if (uSwarm == 1) a += B.xy;
  vec2 c = uView * .5;
  if (uPitK > 0.) {
    float e = pitchAt(pitchPos(i, p)) * uPitK;
    if (e > .003) {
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
uniform sampler2D uC, uG;
uniform int uEdge, uLifeOn, uEmit, uEmitOut, uEnter;
uniform float uRenewP, uFadeIn, uFadeOut, uEmitR, uEmitAng, uCamA;
uniform vec2 uEmitP; // chance of being born: waiting, or (more births than waiting) alive
uniform vec2 uEmitXY;
uniform vec3 uLaunch; // speed, direction, spread (radians)
uniform vec3 uPtrAt; // x, y, on (for the pointer emitter)
uniform int uHitW, uHitDo; // walls: 0 none, 1 floor, 2 box, 3 bowl; 0 bounce, 1 slide, 2 stick
uniform float uFloorY, uBowlD, uHitFric, uHitBounce;
uniform sampler2D uOb, uSt; // obstacle field (distance, normal); stones (x, y, r)
uniform int uObOn, uHitOb, uNSt;
uniform float uObCell, uObM, uObF, uObIn, uStM;
// hitResp(): off a wall with normal nn. Returns how hard it hit.
float hitResp(inout vec2 v, vec2 nn, inout float rest){
  float vn = dot(v, nn);
  if (vn >= 0.) return 0.;
  if (uHitDo == 2) { v = vec2(0.); rest = 1.; return -vn; }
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
  o = S; o1 = C; o2 = G;
  int i = ip.y * uSide + ip.x;
  uint st = pcg(uint(i)) ^ (uFrame * 2654435761u);
  vec2 p = S.xy, v = S.zw;
  bool dead = G.z > .5;
  // The emitter: waiting ones first, then (more births than waiting) the
  // living, by chance at the CPU's count.
  if (uEmit > 0 && rnd(st) < (dead ? uEmitP.x : uEmitP.y)) { emitAt(p, v, C, st); dead = false; G.z = 0.; }
  if (dead) return;
  // Keep fresh: a trickle picked to fade out and start over (by chance, at
  // the CPU's rate).
  if (uRenewP > 0. && C.y <= 0. && rnd(st) < uRenewP) C.y = C.x + uFadeOut;
  C.x += uDt;
  if (uLifeOn == 1 && (C.y <= 0. || C.x >= C.y)) {
    if (C.y > 0. && uEmit > 0) {
      // Wait for the emitter.
      G.z = 1.;
      o1 = C; o2 = G;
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
  } else if (uLifeOn == 0 && C.y > 0. && C.x >= C.y) {
    // Faded out (keep fresh): starts again somewhere new and fades in.
    p = vec2(rnd(st), rnd(st)) * uView;
    rebirth(C, st);
    v = launchV(st);
  }
  // Stuck to a wall (G.w): stays unless pushed harder than it holds.
  A.w = G.w > .5 ? 4. : 0.;
  if (!simMove(i, p, v, A, uSwarm == 1 ? texelFetch(uB, ip, 0) : vec4(0.), st, C)) { o = vec4(p, 0., 0.); o1 = C; o2 = G; return; }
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
    if (p.y > fy) { p.y = fy; hitResp(v, hn, G.w); }
    if (p.y < 0. && uEmit == 0) { p.y = 0.; hitResp(v, vec2(0., 1.), G.w); }
    if (uHitW == 2) {
      if (p.x < 0.) { p.x = 0.; hitResp(v, vec2(1., 0.), G.w); }
      else if (p.x >= uView.x) { p.x = uView.x - .5; hitResp(v, vec2(-1., 0.), G.w); }
    }
    if (G.w > .5) { o = vec4(p, v); o1 = C; o2 = G; return; }
  }
  if (p.x < 0. || p.x >= uView.x || p.y < 0. || p.y >= uView.y) {
    if (uEmit > 0) {
      // Emitted ones leave for good and wait to be emitted again.
      G.z = 1.;
      p = clamp(p, vec2(0.), uView - 1.);
    } else if (uEdge == 1) {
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
        if (d < 1.5) { p += nn * (1.5 - d); hitResp(v, nn, G.w); }
      } else if (d < uObM) {
        float near = 1. - max(0., d) / uObM;
        float vn = dot(v, nn);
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
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  int s = ip.y * uKW + ip.x;
  o = vec4(NONE, float(s), 0., 0.);
  if (s >= uN) return;
  ivec2 q = ivec2(s % uSide, s / uSide);
  if (texelFetch(uG, q, 0).z > .5) return;
  vec2 p = texelFetch(uS, q, 0).xy;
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
uniform sampler2D uG;
uniform int uSide;
void main(){
  int i = gl_VertexID;
  vec4 G = texelFetch(uG, ivec2(i % uSide, i / uSide), 0);
  gl_PointSize = 1.;
  gl_Position = G.z > .5 ? vec4((float(i % ${CNT_W}) + .5) / ${CNT_W}. * 2. - 1., 0., 0., 1.) : vec4(2., 2., 2., 1.);
}`;
const CNT_FS = `#version 300 es
precision highp float;
out vec4 o;
void main(){ o = vec4(1.); }`;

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
      this.rFbo = [0, 1].map((k) => {
        const f = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.rS[k], 0);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, this.rC[k], 0);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, this.rG[k], 0);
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
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rFbo[b]);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
    gl.viewport(0, 0, side, rows);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.rCur = b;
    if (R.emit) this.count(n);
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

  // Flocking's pushes for the resident particles (state a), into fOut.
  private flock(n: number, W: ResSwarm, a: number) {
    const gl = this.gl!;
    if (!this.fProg) {
      const sh = (type: number, src: string) => {
        const o = gl.createShader(type)!;
        gl.shaderSource(o, src);
        gl.compileShader(o);
        return o;
      };
      const P: Record<string, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }> = {};
      for (const [k, fs] of Object.entries({ key: KEY_FS, sort: SORT_FS, span: SPAN_FS, swarm: SWARM_FS })) {
        const p = gl.createProgram()!;
        gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
        gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
        gl.bindAttribLocation(p, 0, 'p');
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return false;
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
    const NC = W.cols * W.rows;
    const SW = Math.min(NC, 2048);
    const SH = Math.ceil(NC / SW);
    if (!this.fSpan || this.fSpan.w !== SW || this.fSpan.h < SH) {
      if (this.fSpan) (gl.deleteTexture(this.fSpan.t), gl.deleteFramebuffer(this.fSpan.f));
      this.fSpan = { ...this.fTarget(SW, SH, gl.RG32F), w: SW, h: SH };
    }
    if (!this.fOut || this.fOut.side !== this.side) {
      if (this.fOut) (gl.deleteTexture(this.fOut.t), gl.deleteFramebuffer(this.fOut.f));
      this.fOut = { ...this.fTarget(this.side, this.side, gl.RGBA32F), side: this.side };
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
      gl.uniform1f(U('uRange'), W.range);
      gl.uniform1i(U('uCols'), W.cols);
      gl.uniform1i(U('uRows'), W.rows);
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
    use('key');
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
    U = use('swarm');
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.fSpan.t);
    gl.uniform1i(U('uSpan'), 6);
    gl.uniform1i(U('uSW'), SW);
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
    pass(this.fOut.f, this.side, Math.ceil(n / this.side));
    return true;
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
      let D = 0;
      for (let k = 0; k < CNT_W; k++) D += this.cOut[k * 4];
      this.waiting = Math.round(D);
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

  // The Fluid flow on the GPU (fluidgl.ts), in this context.
  private fgl: FluidGL | null = null;
  /** The GPU fluid's grid (cell size, cells across and down), once it has stepped. */
  get fluidGrid() {
    return this.fgl && this.fgl.tex ? { W: this.fgl.W, H: this.fgl.H, cell: this.fgl.cell, gen: this.fgl.gen } : null;
  }
  /** Step the Fluid flow on the GPU; the particles (resident, or last sent) push it by `push` (0..1). False: it can't run here. */
  fluidStep(P: FluidIn, push: number, n: number) {
    if (!this.init()) return false;
    const gl = this.gl!;
    if (!this.fgl) this.fgl = new FluidGL(gl);
    const done = this.state();
    const parts = n <= 0 ? null : this.resident ? { S: this.rS[this.rCur]!, G: this.rG[this.rCur]!, n, side: this.side } : this.texS && this.side * this.side >= n ? { S: this.texS, G: null, n, side: this.side } : null;
    const ok = this.fgl.step(P, parts, push);
    done();
    return ok;
  }

  /** The resident particles' textures, to draw from. */
  tex() {
    return { S: this.rS[this.rCur]!, C: this.rC[this.rCur]!, A: this.texA!, G: this.rG[this.rCur]!, side: this.side };
  }

  /** Bring the resident particles back: S and C are filled (waits for the GPU). */
  pull(n: number) {
    if (!this.resident) return false;
    this.resident = false;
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
