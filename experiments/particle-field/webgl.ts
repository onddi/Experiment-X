// WebGL renderer. Particles are collected during the frame as sprites (a
// cell of one atlas texture each: glow, circles, squares, triangles…) and
// drawn by the GPU in one instanced call, each with its own size, stretch and
// turn.
//
// Two ways to use it:
//   copy  the sprites are drawn into this (hidden) canvas and laid onto the
//         2D canvas with one drawImage; trails, lenses and the rest stay 2D.
//   only  the picture lives on the GPU: a texture that is faded for the
//         trails, the sprites land on it, and it is shown on this canvas
//         (put over the 2D one). Whatever is still drawn in 2D (some styles,
//         markers) is laid on top of it from the 2D canvas, only on frames
//         where something was drawn there.
//
// A new palette makes new sprite canvases; when the atlas is full it starts over.

import { SHOW_PTS } from './showinst.ts';

const CELL = 48;
// Each cell sits in a slot with a clear margin, so the smaller (mipmap)
// copies of one sprite don't pick up the edges of its neighbours.
const PAD = 8;
const SLOT = CELL + PAD * 2;
const ATLAS = 2048;
const PER_ROW = (ATLAS / SLOT) | 0;
const MAX_CELLS = PER_ROW * PER_ROW;
// Per instance: x, y, width, height, angle, alpha, cell u, cell v, tint (0xRRGGBB).
const STRIDE = 9;

const VS = `#version 300 es
in vec2 corner;
in vec4 inst; // x, y, width, height (CSS px)
in vec2 turn; // angle, alpha
in vec2 cell; // atlas cell origin, 0..1
in float tint; // 0xRRGGBB, multiplied in (white sprites take any colour)
uniform vec2 view; // canvas size in CSS px
uniform vec2 light; // the light's spot (CSS px), for lit spheres
out vec2 uv;
out float alpha;
out vec3 tcol;
out vec2 lc; // where in the sprite, -1..1
flat out vec3 ldir; // towards the light, from this particle
void main() {
  lc = corner * 2.0 - 1.0;
  ldir = normalize(vec3((light - inst.xy) * vec2(1.0, -1.0) / max(view.x, view.y) * 2.5, 0.7));
  vec2 l = (corner - 0.5) * inst.zw;
  float c = cos(turn.x);
  float s = sin(turn.x);
  vec2 p = inst.xy + vec2(l.x * c - l.y * s, l.x * s + l.y * c);
  gl_Position = vec4(p / view * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  uv = cell + corner * ${(CELL / ATLAS).toFixed(8)};
  alpha = turn.y;
  tcol = vec3(floor(tint / 65536.0), mod(floor(tint / 256.0), 256.0), mod(tint, 256.0)) / 255.0;
}`;
// Resident particles (gpusim.ts): each instance reads its particle from the
// simulation's textures and works out what the CPU draw would have pushed:
// its colour cell, size, fade, stretch and turn. Same outputs as VS.
export const RES_SHADES = 64;
const INT_U = new Set(['shOn', 'uniformSz', 'fadeQ', 'lifeOn', 'lifeFade', 'colorBy', 'cyclic', 'ptrOn', 'shMode', 'shN', 'kinds', 'pitchMap', 'useK', 'shp', 'mixN', 'mixSel', 'hunt', 'kidsOn', 'tintK', 'glyphPick', 'glyphN', 'glyphRot', 'frames', 'oneRow', 'pmode', 'per', 'seg', 'histL', 'histHead', 'stride', 'sub', 'keyW', 'spanW', 'gcols', 'xMode', 'every', 'useM', 'outW', 'outH']);
const VEC4_U = new Set(['shP', 'shB', 'shSec']);
// What the resident drawing shaders share: which particles show, how faded,
// their colour cell (shadeIndex) and where they're drawn (parallax, orbit, spin).
const RES_COMMON = `uniform sampler2D rS, rC, rA, rG, rK, rM, rL;
uniform int side;
// The GPU's memory per particle (gpusim.ts memTex, when useM): x a firefly's phase.
uniform int useM;
// The CPU's extras per particle (rK, when useK): x a colour of its own (0..1,
// or below 0 for none), y the light on a solid (1: none), z a firefly's phase.
uniform int useK;
uniform float meanV; // the crowd's mean speed (colour by speed)
// Mixed: each particle keeps one of mixN styles; this batch draws style mixSel.
uniform int mixN, mixSel;
float styleHash(int i){ return fract(sin(float(i) * 12.9898 + 78.233) * 43758.5453); }
uniform vec2 view; // canvas size in CSS px
uniform int fadeQ, lifeOn, lifeFade;
uniform float fadeIn, fadeOut, nowSec, outSec;
uniform int colorBy, cyclic, ptrOn;
uniform int kinds, pitchMap; // Particle life's kinds; Pitches' map (0 mixed, 1 across, 2 rings)
uniform vec3 ptr; // x, y, reach
uniform float tCol, level;
uniform vec3 bandL;
uniform float camA;
uniform float depth, fog, soft, focus, dof; // 3D depth: amount, fog, soft focus, its distance, real depth of field
uniform vec3 par; // parallax: camera x, y, amount
uniform vec3 orb; // orbit: cos and sin × reach of its angle, on
float depthK(float base, float d){ return d <= 1. ? 1. + (base - 1.) * d : pow(base, d); }
float loopU(float u){ return cyclic == 1 ? u : 1. - abs(u * 2. - 1.); }
// fadeOf and shadeIndex for particle i: false when it isn't drawn.
vec4 K;
bool resPart(int i, out vec4 S, out vec4 C, out vec4 A, out vec4 G, out float a, out int k){
  ivec2 ip = ivec2(i % side, i / side);
  S = texelFetch(rS, ip, 0); C = texelFetch(rC, ip, 0); A = texelFetch(rA, ip, 0); G = texelFetch(rG, ip, 0);
  K = useK == 1 ? texelFetch(rK, ip, 0) : vec4(-1., 1., 0., 0.);
  if (useM == 1) K.z = texelFetch(rM, ip, 0).x;
  a = 0.; k = 0;
  if (G.z > .5) return false; // waiting to be born
  if (mixN > 1 && min(mixN - 1, int(styleHash(i) * float(mixN))) != mixSel) return false;
  float age = C.x, span = C.y;
  // fadeOf: leaving (fewer particles) and the life fade.
  float out_ = G.y > 0. ? max(0., 1. - (nowSec - G.y) / outSec) : 1.;
  bool flash = span > 0. && lifeFade == 3;
  float f = age < fadeIn && !flash ? age / fadeIn : 1.;
  if (span > 0.) {
    f = min(f, (span - age) / fadeOut);
    if (lifeOn == 0) f = max(0., f);
    else {
      float lt = age / span;
      if (lifeFade == 1) f = min(f, 1. - lt);
      else if (lifeFade == 2) f = min(f, sin(3.14159265 * min(1., lt)));
      else if (lifeFade == 3) f = min(f, lt < .05 ? 1. : .3 + .7 * exp(-(lt - .05) * 8.));
    }
  }
  a = out_ * f * K.y;
  if (depth > 0.) {
    a *= depthK(.3 + A.z * .7, depth);
    if (fog > 0.) { float ff = clamp((1. - A.z - .2) / .55, 0., 1.); a *= 1. - fog * .95 * ff * ff * (3. - 2. * ff); }
    if (soft > 0. && dof < .5) a /= 1. + soft * max(0., abs(A.z - focus) - .15) * 5.;
  }
  if (!(a > 0.)) return false;
  vec2 p = S.xy, v = S.zw;
  float u = C.z;
  if (colorBy == 1) u = loopU((v.x == 0. && v.y == 0. ? 0. : atan(v.y, v.x)) / 6.28318531 + .5);
  else if (colorBy == 2) u = ptrOn == 1 ? pow(max(0., 1. - length(p - ptr.xy) / ptr.z), 2.) : 0.;
  else if (colorBy == 3) u = p.x / view.x;
  else if (colorBy == 4) u = 1. - p.y / view.y;
  else if (colorBy == 5) u = 1. - min(1., length(p - view * .5) / (length(view) / 2.));
  else if (colorBy == 6) u = loopU(mod(p.x / view.x * .9 + p.y / view.y * .4 + C.z * .08 + tCol * .06, 1.));
  else if (colorBy == 7) u = A.z;
  else if (colorBy == 8) u = span > 0. ? min(1., age / span) : C.z;
  else if (colorBy == 9) u = min(1., C.z * .3 + level * .85);
  else if (colorBy == 10) { int b = i - (i / 3) * 3; u = (b == 0 ? .08 + bandL.x * .2 : b == 1 ? .4 + bandL.y * .2 : .72 + bandL.z * .25) + C.z * .06; }
  else if (colorBy == 11) u = (float(i % max(1, kinds)) + .5) / float(max(1, kinds));
  else if (colorBy == 12) u = pitchMap == 1 ? clamp(p.x / view.x, 0., 1.) : pitchMap == 2 ? min(1., length(p - view * .5) / (length(view) * .5)) : fract(float(i) * .6180339887);
  else if (colorBy == 13) u = sqrt(min(1., length(v) / (meanV * 2.5 + 1e-3)));
  else if (colorBy == 14) u = K.x >= 0. ? K.x : C.z;
  k = clamp(int(floor(u * ${RES_SHADES}.)), 0, ${RES_SHADES - 1});
  return true;
}
// Parallax and orbit move each depth layer, and the camera spins, just for drawing.
vec2 resPlace(vec2 p, vec4 A){
  if (par.z != 0.) p -= par.xy * (A.z - .5) * par.z;
  if (orb.z > .5) p.x = view.x * .5 + (p.x - view.x * .5) * orb.x + (A.z - .5) * orb.y;
  if (camA != 0.) {
    vec2 c = view * .5, d = p - c; float cs = cos(camA), sn = sin(camA);
    p = c + vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
  }
  return p;
}
`;
// Each particle's size (main.ts updateSizes), for the marks and the strokes.
const RES_SIZE = `uniform int uniformSz;
uniform float sizeVar, lifeSz;
// Bigger hunters (the first few), children's size.
uniform int hunt, kidsOn;
uniform float kidSz, litK;
uniform vec3 bandSize;
// Show the instruments: 1 Sections (a crowd per instrument), 2 Size (round the notes, the bass band, the kick).
uniform int shMode, shN;
uniform vec4 shP[${SHOW_PTS}];
uniform vec4 shB; // Size: the bass band (y 0..1 up, half-width, strength). Sections: (w) the pad crowd's level.
uniform vec4 shSec; // Sections: the notes, drums and bass crowds' levels, (w) the strength. Size: (w) the whole field's swell.
float resZ(int i, vec4 S, vec4 C, vec4 A){
  float z = 1., age = C.x, span = C.y;
  vec2 p = S.xy;
  if (uniformSz == 0) {
    float uu = C.w * 2. - 1.;
    if (sizeVar > 0.) z = exp(uu * abs(uu) * sizeVar * 1.2);
    if (lifeSz > 0. && span > 0.) {
      float lt = min(1., age / span);
      z *= lifeSz == 1. ? .3 + lt * 1.4 : lifeSz == 2. ? 1.7 - lt * 1.4 : .3 + sin(3.14159265 * lt) * 1.4;
    }
    if (depth > 0.) {
      z *= depthK(.3 + A.z * 1.4, depth);
      if (soft > 0. && dof < .5) z *= 1. + soft * max(0., abs(A.z - focus) - .15) * 3.;
    }
    int b = i - (i / 3) * 3;
    z *= bandSize[b];
    int kd = int(A.w) & 15;
    if (kidsOn == 1 && kd > 0 && kd < 3 && span > 0.) {
      float lt = min(1., age / span);
      z *= kd == 2 ? kidSz * (1. + lt * 1.5) : kidSz * (1. - lt * .6);
    }
    if (useK == 1 && litK > 0.) z *= 1. + (min(1.3, K.y) * .9 - .55) * litK;
    if (i < hunt) z *= 2.4;
    if (shMode == 1) {
      float sa = shSec.w;
      int c = i - (i / 4) * 4;
      z *= 1. - .5 * sa + (c == 0 ? shSec.x : c == 1 ? shSec.y : c == 2 ? shSec.z : shB.w) * 2.5 * sa;
    } else if (shMode == 2) {
      float g = 0.;
      for (int k = 0; k < ${SHOW_PTS}; k++) {
        if (k >= shN) break;
        vec4 q = shP[k];
        if (q.w <= .001) continue;
        float r = q.z * view.y * 1.3;
        vec2 d = p - vec2(q.x * view.x, (1. - q.y) * view.y);
        float dd = dot(d, d) / (r * r);
        if (dd < 9.) g += exp(-dd) * q.w;
      }
      float bd = (p.y - (1. - shB.x) * view.y) / max(1., shB.y * view.y * 1.5);
      g += exp(-bd * bd) * shB.z * .6;
      z *= (1. + min(4., g * 1.5)) * shSec.w;
    }
  }
  return z;
}
`;
const RVS = `#version 300 es
precision highp float;
precision highp int;
in vec2 corner;
${RES_COMMON}
${RES_SIZE}
uniform vec2 light;
uniform int part; // 0: the sharp layer (full, or the core of a big one), 1: halos (big ones only)
uniform int kind; // 0 stamped sprite, 1 twinkling sprite, 2 dots, 3 lit spheres, 4 a shape (shp)
uniform vec2 cellF[${RES_SHADES}], cellC[${RES_SHADES}], cellH[${RES_SHADES}]; // full, core, halo
uniform float d0, alphaK, splitPx, coreF, haveCore, mb, mbS, tNow;
// Shapes (kind 4), as main.ts glShape() pushes them: 1 arrows, 2 streaks, 3 a
// comet's tail, 4 its head, 5 an ember's glow, 6 its core, 7 hair, 8 squares,
// 9 crosses, 10 shards, 11 petals, 12 fireflies, 13 glyphs, 14 your sprite,
// 15 bubbles that grow and pop.
uniform int shp;
uniform float sBase; // the size (s), before each particle's own
// Glyphs and your sprite: cells from rL (row 0), tinted by shade (row 1).
uniform int tintK, glyphPick, glyphN, glyphRot, frames, oneRow;
uniform float glyphSz, fps;
// Shadows inside the crowd (shadows.ts): the light's view, its nearest depths
// (shM) and how many sit in each of four slabs behind them (shO).
uniform int shOn;
uniform sampler2D shM, shO;
uniform vec3 shL, shU, shV, shC;
uniform float shR, shZ, shD, shK;
float shadowAt(vec2 p, float az){
  vec3 P = vec3(p, (az - .5) * shZ) - shC;
  vec2 q = vec2(dot(P, shU), dot(P, shV)) / (2. * shR) + .5;
  // A slab's bias: those in the same thin layer as this one don't shade it.
  float k = (texture(shM, q).r - (dot(P, shL) / (2. * shR) + .5)) / shD - 1.;
  vec4 o = texture(shO, q);
  float occ = o.x * clamp(k, 0., 1.) + o.y * clamp(k - 1., 0., 1.) + o.z * clamp(k - 2., 0., 1.) + o.w * clamp(k - 3., 0., 1.);
  return exp(-shK * occ);
}
out vec2 uv;
out float alpha;
out vec3 tcol;
out vec2 lc;
flat out vec3 ldir;
void main(){
  int i = gl_InstanceID;
  gl_Position = vec4(2., 2., 2., 1.);
  uv = vec2(0.); alpha = 0.; tcol = vec3(1.); lc = vec2(0.); ldir = vec3(0., 0., 1.);
  vec4 S, C, A, G;
  float a;
  int k;
  if (!resPart(i, S, C, A, G, a, k)) return;
  float age = C.x, span = C.y;
  // The CPU draws faders in six steps of alpha (sprites keep their own).
  float A0 = a >= .99 ? 1. : (min(5., floor(a * 6.)) + .5) / 6.;
  vec2 p = S.xy, v = S.zw;
  float z = resZ(i, S, C, A);
  p = resPlace(p, A);
  float d = d0 * z;
  vec4 inst = vec4(p, d, d);
  float ang = 0., al = alphaK;
  vec2 cell = cellF[k];
  if (kind == 4) {
    // Shapes: what glShape() pushes for each, from its place, speed and its own numbers.
    if (part != 0) return;
    float sz = sBase * z, sp = length(v);
    vec2 u = v / (sp + 1e-6);
    float rn = C.w, gg = G.x;
    al = A0;
    if (shp == 1) {
      float L = sBase * 2.2 * z;
      inst = vec4(p + u * L * .2, L * 1.6, L * 1.1); ang = atan(v.y, v.x);
    } else if (shp == 2 || shp == 3) {
      float back = shp == 2 ? 3. : 9., lw = shp == 2 ? sBase : max(.5, sBase * .5);
      inst = vec4(p - v * back * .5, sp * back + lw, lw); ang = atan(v.y, v.x);
      if (shp == 3) al = A0 * .55;
    } else if (shp == 4) {
      float dd = sBase * 3. * z; inst = vec4(p, dd, dd);
    } else if (shp == 5 || shp == 6) {
      float fl = .7 + .3 * sin(tNow * 9. + gg * 40.) * sin(tNow * 3.1 + rn * 20.);
      if (shp == 5) { float dd = sBase * 4.5 * z * fl; inst = vec4(p, dd, dd); al = A0 * (.55 + .45 * fl); }
      else {
        float lt = span > 0. ? min(1., age / span) : .2;
        if (lt > .5) return;
        float r = sBase * .9 * (1. - lt * 2.); inst = vec4(p, r, r);
      }
    } else if (shp == 7) {
      float L = sBase * 5. * z; inst = vec4(p, L * 1.1, L * .3); ang = atan(v.y, v.x);
    } else if (shp == 8) {
      ang = tNow * (1. + rn * 3.) * (gg < .5 ? -1. : 1.) + gg * 6.28;
      float h2 = sz * 2.6, sq = abs(cos(tNow * (.8 + rn) + gg * 9.));
      inst = vec4(p, h2, h2 * sq);
    } else if (shp == 9) {
      float dd = sz * 3.2; inst = vec4(p, dd, dd);
    } else if (shp == 10) {
      float L = sz * (2.4 + rn * 2.), W = sz * (.25 + gg * .4);
      inst = vec4(p + u * L * .1 + vec2(-u.y, u.x) * W * .3, L * 1.8, W * 1.4); ang = atan(u.y, u.x);
    } else if (shp == 11) {
      ang = tNow * .6 * (gg < .5 ? -1. : 1.) + gg * 6.28;
      float r = sz * 1.6; inst = vec4(p, r * 2., r * .9);
    } else if (shp == 12) {
      // Fireflies: a quick flash just after the phase (K.z) passes zero, then dark.
      float fl = exp(-K.z * 1.1);
      float dd = max(3., sBase) * 6. * z * (.3 + .9 * fl); inst = vec4(p, dd, dd);
      al = A0 * (.22 + .78 * fl);
    } else if (shp == 13) {
      // Glyphs: which one (glyphFor), turned (none, heading, spinning), in the shade's colour.
      int L = max(1, glyphN), g;
      if (glyphPick == 1) g = min(L - 1, int(min(1., sp / (meanV * 2.2 + 1e-3)) * float(L)));
      else if (glyphPick == 2) g = int(round(mod(atan(v.y, v.x) + 6.28318531, 6.28318531) / 6.28318531 * float(L))) % L;
      else if (glyphPick == 3) { float zz = uniformSz == 1 ? exp((rn * 2. - 1.) * .8) : z; g = clamp(int((log(zz) / log(3.) + 1.) / 2. * float(L)), 0, L - 1); }
      else if (glyphPick == 4) g = i % L;
      else g = min(L - 1, int(gg * float(L)));
      cell = texelFetch(rL, ivec2(g, 0), 0).xy;
      ang = glyphRot == 0 ? 0. : glyphRot == 1 ? atan(v.y, v.x) : tNow * (1. + C.z * 2.) * (C.z < .5 ? -1. : 1.) + gg * 6.28;
      float zz = uniformSz == 1 ? 1. : exp(clamp(round(log(z) / log(1.25)), -8., 8.) * log(1.25));
      inst = vec4(p, glyphSz * zz, glyphSz * zz);
    } else if (shp == 14) {
      // Your sprite: each particle plays one row (the chosen one, or its
      // own); its frames from rL row 2 (start, count), the cells in row 0.
      int R = max(1, frames);
      int row = oneRow >= 0 ? oneRow : R > 1 ? int((uint(i) * 2654435761u) % uint(R)) : 0;
      vec2 rw = texelFetch(rL, ivec2(row, 2), 0).xy;
      int F = max(1, int(rw.y)), f = 0;
      if (F > 1) {
        if (fps > 0.) f = int(floor(tNow * fps + rn * float(F))) % F;
        else f = span > 0. ? min(F - 1, int(floor(age / span * float(F)))) : int(floor(tNow * 8. + rn * float(F))) % F;
      }
      cell = texelFetch(rL, ivec2(int(rw.x) + f, 0), 0).xy;
      float dd = d0 * z; inst = vec4(p, dd, dd);
      ang = glyphRot == 1 ? atan(v.y, v.x) : glyphRot == 2 ? tNow * 1.5 * (gg < .5 ? -1. : 1.) + gg * 6.28 : 0.;
    } else if (shp == 15) {
      // Bubbles grow a little with age and pop (vanish) at the end.
      float lt = span > 0. ? min(1., age / span) : .5;
      if (lt > .97) return;
      float dd = d0 * z * (.7 + .5 * lt); inst = vec4(p, dd, dd);
      al = alphaK;
    }
  } else if (kind == 2) {
    // Dots (with motion blur).
    al = A0;
    float sp = mb > 0. ? length(v) : 0., len = sp * mb;
    if (len > d * .12) { inst = vec4(p - v / sp * len * .5, d + len, d); ang = atan(v.y, v.x); al = A0 * sqrt(d / (d + len)); }
    if (part != 0) return;
  } else if (kind == 3) {
    // Lit spheres (Marbles): the disc, shaded by the light in FS (alpha negative).
    if (part != 0) return;
    al = -alphaK;
  } else {
    if (kind == 1) d *= .6 + .5 * (.55 + .45 * sin(tNow * (2. + C.w * 4.) + G.x * 6.28));
    float sp = length(v), len = sp * mbS;
    if (kind == 0 && mbS > 0. && len >= d * .12) {
      // Motion blur: stretched back along its path, the whole sprite.
      if (part != 0) return;
      inst = vec4(p - v / sp * len * .5, d + len, d);
      ang = atan(v.y, v.x);
      al = alphaK * sqrt(d / (d + len));
    } else {
      inst = vec4(p, d, d);
      bool big = splitPx > 0. && d > splitPx;
      if (part == 1) { if (!big) return; cell = cellH[k]; }
      else if (big) { if (haveCore < .5) return; cell = cellC[k]; inst.zw *= coreF; }
    }
  }
  lc = corner * 2.0 - 1.0;
  ldir = normalize(vec3((light - inst.xy) * vec2(1.0, -1.0) / max(view.x, view.y) * 2.5, 0.7));
  vec2 l = (corner - 0.5) * inst.zw;
  float c = cos(ang);
  float s = sin(ang);
  vec2 q = inst.xy + vec2(l.x * c - l.y * s, l.x * s + l.y * c);
  gl_Position = vec4(q / view * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  uv = cell + corner * ${(CELL / ATLAS).toFixed(8)};
  alpha = al;
  tcol = tintK == 1 ? texelFetch(rL, ivec2(k, 1), 0).rgb : vec3(1.);
  if (shOn == 1) tcol *= .18 + .82 * shadowAt(S.xy, A.z);
}`;

// Lines between resident neighbours (gpusim.ts pairs: up to four numbers per
// particle in rN): constellation links (0), sagging threads (1), lightning's
// zig-zags (2), each curve or zig-zag in seg straight pieces, one instance each.
const LVS = `#version 300 es
precision highp float;
precision highp int;
in vec2 corner;
${RES_COMMON}
${RES_SIZE}
uniform sampler2D rN;
uniform highp sampler2DArray rH; // ribbons (pmode 3): each particle's last histL places, layer histHead the newest
uniform int pmode, per, seg, histL, histHead, stride, sub;
uniform float lineW, lineA, maxD, seed, sBase;
uniform vec3 linkCol;
out vec2 lp; // where in the mark, in px from its middle line (lines) or centre
flat out float halfW;
flat out vec4 lcol;
flat out int lk; // 0 a line, 1 a disc, 2 a square
// Halftone (pmode 4) and big pixels (5): a mark per grid cell (gpusim.ts cells):
// rN the cells' spans, rKey the sorted keys (y a particle's number).
uniform sampler2D rKey;
uniform int keyW, spanW, gcols;
uniform float cellPx;
void gridMark(int c){
  vec2 sp = texelFetch(rN, ivec2(c % spanW, c / spanW), 0).xy;
  float cnt = sp.y - sp.x;
  if (cnt < .5) return;
  int s0 = int(sp.x);
  // The cell's colour: one of its particles (the newest), so mostly its commonest colour.
  int j = int(texelFetch(rKey, ivec2(s0 % keyW, s0 / keyW), 0).y);
  vec4 S, C, A, G;
  float a;
  int k;
  if (!resPart(j, S, C, A, G, a, k)) return;
  vec2 ctr = (vec2(float(c % gcols), float(c / gcols)) + .5) * cellPx;
  float hw;
  if (pmode == 4) { hw = min(cellPx * .6, cellPx * .2 * sqrt(cnt) + cellPx * .08); lk = 1; }
  else { hw = (cellPx - 1.) * .5; lk = 2; }
  halfW = hw;
  lcol = vec4(texelFetch(rL, ivec2(k, 1), 0).rgb, 1.);
  lp = (corner * 2. - 1.) * (hw + 1.);
  gl_Position = vec4((ctr + lp) / view * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}
float hash(float a, float b){ return fract(sin(a * 12.9898 + b * 78.233 + seed * 37.719) * 43758.5453); }
vec2 histAt(int i, int q, vec4 A){
  int sl = (histHead - q + histL * 2) % histL;
  return resPlace(texelFetch(rH, ivec3(i % side, i / side, sl), 0).xy, A);
}
// Ribbons (main.ts drawRibbons): pass slot of the history, every stride-th
// place, a curve through the midpoints; piece sg / sub of it, part sg % sub.
bool ribbon(int i, int slot, int sg, vec4 A, out vec2 p0, out vec2 p1){
  int half_ = histL / 2;
  int from = slot * half_, to = min(histL - 1, from + half_);
  if (from >= to) return false;
  int pc = sg / sub, sb = sg % sub;
  int M = (to - from + stride - 1) / stride;
  if (pc >= M) return false;
  vec2 a = histAt(i, from, A), b = a, c = a;
  float jump = 2500. * float(stride * stride);
  for (int m = 1; m <= 40; m++) {
    if (m > pc + 1) break;
    vec2 nx = histAt(i, min(to, from + m * stride), A);
    // A big jump means a wrap or a respawn: the ribbon ends there.
    vec2 dd = nx - c;
    if (dot(dd, dd) > jump) return false;
    a = b; b = c; c = nx;
  }
  // Now b is place pc and c place pc + 1 (a the one before).
  float t0 = float(sb) / float(sub), t1 = float(sb + 1) / float(sub);
  if (pc == 0) {
    vec2 m1 = (b + c) * .5;
    p0 = mix(b, m1, t0); p1 = mix(b, m1, t1);
  } else {
    vec2 m0 = (a + b) * .5, m1 = (b + c) * .5;
    p0 = mix(mix(m0, b, t0), mix(b, m1, t0), t0);
    p1 = mix(mix(m0, b, t1), mix(b, m1, t1), t1);
  }
  return true;
}
// Pencil sketch (pmode 6, drawSketch): three hatching lines, and two across
// for some; brush strokes (7, drawBrush): a wide see-through stroke and two
// bristle lines, bent a little, along its heading. Stroke slot, piece sg.
bool stroke(int i, int slot, int sg, vec4 S, vec4 C, vec4 A, vec4 G, out vec2 p0, out vec2 p1, out float lw, out float al){
  vec2 p = resPlace(S.xy, A);
  float rn = C.w, z0 = resZ(i, S, C, A);
  if (pmode == 6) {
    bool two = slot >= 3;
    if (two && G.x <= .6) return false;
    int q = two ? slot - 3 : slot, m = two ? 2 : 3;
    float an = (two ? .75 : -.85) + (rn - .5) * .2;
    vec2 u = vec2(cos(an), sin(an));
    float z = max(2.2, sBase) * z0, L = z * 4.5;
    float off = (float(q) - float(m - 1) * .5) * z * .8;
    float jj = (styleHash(i * 7 + q) - .5) * L * .4;
    float len = L * (.7 + .5 * styleHash(i * 13 + q));
    vec2 c = p + vec2(-u.y, u.x) * off + u * jj;
    p0 = c - u * len * .5; p1 = c + u * len * .5;
    lw = max(.6, sBase * .25); al = .7;
    return true;
  }
  float z = max(2.5, sBase) * z0;
  vec2 v = S.zw;
  float an = length(v) > .05 ? atan(v.y, v.x) : G.x * 6.28;
  vec2 u = vec2(cos(an), sin(an)), nr = vec2(-u.y, u.x);
  float side = slot == 0 ? 0. : slot == 1 ? -1. : 1.;
  float L = z * 7. * (.7 + .5 * rn) * (slot == 0 ? 1. : slot == 1 ? .85 : .7);
  float bend = (rn - .5) * L * .45;
  vec2 X = p + nr * side * max(1.4, z * .5);
  vec2 a = X - u * L, c = X - u * L * .5 + nr * bend;
  float t0 = float(sg) / float(seg), t1 = float(sg + 1) / float(seg);
  p0 = mix(mix(a, c, t0), mix(c, X, t0), t0);
  p1 = mix(mix(a, c, t1), mix(c, X, t1), t1);
  lw = slot == 0 ? max(4., sBase * 2.2) : max(.8, sBase * .35);
  al = slot == 0 ? .4 : .85;
  return true;
}
void main(){
  int id = gl_InstanceID;
  int sg = id % seg, r = id / seg, slot = r % per, i = r / per;
  gl_Position = vec4(2., 2., 2., 1.);
  lp = vec2(0.); halfW = 0.; lcol = vec4(0.); lk = 0;
  if (pmode == 4 || pmode == 5) { gridMark(id); return; }
  vec4 S, C, A, G;
  float a;
  int k;
  if (!resPart(i, S, C, A, G, a, k)) return;
  float lw = lineW;
  vec2 p0, p1;
  float A0 = a >= .99 ? 1. : (min(5., floor(a * 6.)) + .5) / 6.;
  if (pmode == 3) {
    if (!ribbon(i, slot, sg, A, p0, p1)) return;
    // Thinner and fainter towards the tail; colours in groups of four, as the CPU merges them.
    lw = max(.5, lineW * (1. - float(slot) * .45));
    lcol = vec4(texelFetch(rL, ivec2(min(${RES_SHADES - 1}, k / 4 * 4 + 2), 1), 0).rgb, A0 * (1. - float(slot) * .45));
  } else if (pmode >= 6) {
    float al;
    if (!stroke(i, slot, sg, S, C, A, G, p0, p1, lw, al)) return;
    lcol = vec4(texelFetch(rL, ivec2(k, 1), 0).rgb, A0 * al);
  } else {
  vec4 nb = texelFetch(rN, ivec2(i % side, i / side), 0);
  float jf = slot == 0 ? nb.x : slot == 1 ? nb.y : slot == 2 ? nb.z : nb.w;
  if (jf < 0.) return;
  int j = int(jf);
  ivec2 qj = ivec2(j % side, j / side);
  vec2 pa = resPlace(S.xy, A), pb = resPlace(texelFetch(rS, qj, 0).xy, texelFetch(rA, qj, 0));
  vec2 e = pb - pa;
  float d = length(e);
  if (d < 1e-3) return;
  float t0 = float(sg) / float(seg), t1 = float(sg + 1) / float(seg);
  p0 = pa; p1 = pb;
  if (pmode == 1) {
    // Sags more the looser it is.
    vec2 c = pa + e * .5 + vec2(0., (1. - d / maxD) * d * .35);
    p0 = mix(mix(pa, c, t0), mix(c, pb, t0), t0);
    p1 = mix(mix(pa, c, t1), mix(c, pb, t1), t1);
  } else if (pmode == 2) {
    vec2 nn = vec2(-e.y, e.x) / d;
    float b = float(i * 7 + j);
    float j0 = sg == 0 ? 0. : (hash(b, float(sg)) - .5) * d * .35;
    float j1 = sg == seg - 1 ? 0. : (hash(b, float(sg + 1)) - .5) * d * .35;
    p0 = pa + e * t0 + nn * j0;
    p1 = pa + e * t1 + nn * j1;
  }
  if (pmode == 0) {
    float l = min(2., floor((1. - d / maxD) * 3.));
    lcol = vec4(linkCol, (l + 1.) / 3. * .4);
  } else lcol = vec4(texelFetch(rL, ivec2(k, 1), 0).rgb, A0 * lineA);
  }
  // Thinner than a pixel: a pixel wide and fainter, as a canvas line looks.
  float w = max(lw, 1.);
  lcol.a *= min(1., lw);
  halfW = w * .5;
  float hw = halfW + 1.;
  vec2 dir = p1 - p0;
  float L = length(dir);
  vec2 u = L > 1e-4 ? dir / L : vec2(1., 0.), nr = vec2(-u.y, u.x);
  // Round-ish caps at the ends only, so see-through joins don't double up.
  float ext = pmode == 3 || pmode == 7 ? (sg == 0 || (pmode == 7 && sg == seg - 1) ? halfW : 0.) : seg == 1 || sg == 0 || sg == seg - 1 ? halfW : 0.;
  float sy = corner.y * 2. - 1.;
  vec2 q = p0 + u * (corner.x * (L + ext * 2.) - ext) + nr * sy * hw;
  lp = vec2(0., sy * hw);
  gl_Position = vec4(q / view * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;
const LFS = `#version 300 es
precision mediump float;
in vec2 lp;
flat in float halfW;
flat in vec4 lcol;
flat in int lk;
out vec4 col;
void main(){
  vec2 e = halfW + .5 - abs(lp);
  float a = lcol.a * clamp(lk == 1 ? halfW + .5 - length(lp) : lk == 2 ? min(e.x, e.y) : e.y, 0., 1.);
  col = vec4(lcol.rgb * a, a);
}`;

function resUniforms(gl: WebGL2RenderingContext, U: (k: string) => WebGLUniformLocation | null, f: Record<string, number | number[]>) {
  for (const [k, v] of Object.entries(f)) {
    const loc = U(k);
    if (!loc) continue;
    if (typeof v !== 'number') {
      if (VEC4_U.has(k)) gl.uniform4fv(loc, v);
      else if (v.length === 2) gl.uniform2fv(loc, v);
      else if (v.length === 3) gl.uniform3fv(loc, v);
      else gl.uniform1fv(loc, v);
    } else if (INT_U.has(k)) gl.uniform1i(loc, v);
    else gl.uniform1f(loc, v);
  }
}

// Surfaces from resident particles: each one adds itself to the four nearest
// cells of the surface's grid (as FieldRender.add does), and the grid, small
// next to the particles, is what comes back to the CPU.
const SPLAT_VS = `#version 300 es
precision highp float;
precision highp int;
${RES_COMMON}
uniform float cellPx; // the grid's cell, in CSS px
uniform ivec2 grid;
uniform int zPass; // 1: the nearest depth in each cell, 2: the extras (xMode)
uniform vec3 shade[${RES_SHADES}];
// Extras a look needs per cell, weighted like the density (fieldstyles.ts add):
// 1 the speed (x, y, weight), 2 three species' trails (rivals), 3 the ants'
// scents (home, food) by what each carries (rM y), 4 growing tips (every
// every-th: weight, its colour along the palette).
uniform int xMode, every;
flat out vec4 sw; // fraction across the cell (x, y), alpha, depth
flat out ivec2 sc; // the top left cell of the four
flat out vec3 scol;
flat out vec4 sx;
void main(){
  int i = gl_VertexID;
  gl_Position = vec4(2., 2., 2., 1.);
  gl_PointSize = 1.;
  sw = vec4(0.); sc = ivec2(0); scol = vec3(0.); sx = vec4(0.);
  vec4 S, C, A, G;
  float a;
  int k;
  if (!resPart(i, S, C, A, G, a, k)) return;
  if (zPass == 2) {
    if (xMode == 1) sx = vec4(S.zw, 1., 0.);
    else if (xMode == 2) { int q = i % 3; sx = vec4(q == 0 ? .35 : 0., q == 1 ? .35 : 0., q == 2 ? .35 : 0., 0.); }
    else if (xMode == 3) sx = texelFetch(rM, ivec2(i % side, i / side), 0).y > .5 ? vec4(0., .6, 0., 0.) : vec4(.35, 0., 0., 0.);
    else if (xMode == 4) {
      if (i % max(1, every) != 0) return;
      sx = vec4(1., float((i / max(1, every)) % 7) / 6., 0., 0.);
    }
  }
  float A0 = a >= .99 ? 1. : (min(5., floor(a * 6.)) + .5) / 6.;
  // Seen edge-on, a surface packs its points tight: thin them back out (K.w: 1 + facing).
  if (K.w > .5) A0 *= max(.12, K.w - 1.);
  vec2 p = resPlace(S.xy, A);
  if (zPass == 1) {
    ivec2 c = ivec2(p / cellPx);
    if (c.x < 0 || c.y < 0 || c.x >= grid.x || c.y >= grid.y) return;
    sw = vec4(0., 0., 0., A.z);
    gl_Position = vec4((vec2(c) + .5) / vec2(grid) * 2. - 1., 0., 1.);
    return;
  }
  vec2 x = p / cellPx - .5;
  vec2 f = floor(x);
  ivec2 c = ivec2(f);
  if (c.x < 0 || c.y < 0 || c.x >= grid.x - 1 || c.y >= grid.y - 1) return;
  sw = vec4(x - f, A0, 0.);
  sc = c;
  scol = shade[k] / 255.;
  gl_PointSize = 2.;
  gl_Position = vec4((vec2(c) + 1.) / vec2(grid) * 2. - 1., 0., 1.);
}`;
const SPLAT_FS = `#version 300 es
precision highp float;
precision highp int;
uniform int zPass;
flat in vec4 sw;
flat in ivec2 sc;
flat in vec3 scol;
flat in vec4 sx;
out vec4 o;
void main(){
  if (zPass == 1) { o = vec4(sw.w); return; }
  ivec2 q = ivec2(gl_FragCoord.xy);
  float k = (q.x == sc.x ? 1. - sw.x : sw.x) * (q.y == sc.y ? 1. - sw.y : sw.y) * sw.z;
  if (zPass == 2) { o = k * sx; return; }
  o = vec4(k, k * scol);
}`;

/** A surface's grid from the resident particles: density and colour, and the nearest depth. */
export type ResGrid = { gw: number; gh: number; c: number; d: Float32Array; z: Float32Array | null; x: Float32Array | null };

export class ResField {
  failed = false;
  private prog: WebGLProgram | null = null;
  private U = new Map<string, WebGLUniformLocation | null>();
  private vao: WebGLVertexArrayObject | null = null;
  private tex: (WebGLTexture | null)[] = [null, null, null];
  private fbo: (WebGLFramebuffer | null)[] = [null, null, null];
  private pbo: WebGLBuffer | null = null;
  private fmt = 0;
  private gw = 0;
  private gh = 0;
  private sync: WebGLSync | null = null;
  private at: { gw: number; gh: number; c: number; z: boolean; x: boolean } | null = null;
  private shadeU = new Float32Array(RES_SHADES * 3);
  private outD = new Float32Array(0);
  private outZ = new Float32Array(0);
  private outX = new Float32Array(0);
  constructor(private gl: WebGL2RenderingContext) {}

  private init() {
    if (this.prog || this.failed) return !this.failed;
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const o = gl.createShader(type)!;
      gl.shaderSource(o, src);
      gl.compileShader(o);
      return o;
    };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, SPLAT_VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, SPLAT_FS));
    gl.linkProgram(pr);
    // Adding up floats needs float targets; full floats need float blending too.
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS) || !gl.getExtension('EXT_color_buffer_float')) {
      this.failed = true;
      return false;
    }
    this.fmt = gl.getExtension('EXT_float_blend') ? gl.RGBA32F : gl.RGBA16F;
    this.prog = pr;
    const nU = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS) as number;
    for (let k = 0; k < nU; k++) {
      const name = gl.getActiveUniform(pr, k)!.name;
      this.U.set(name, gl.getUniformLocation(pr, name));
    }
    this.vao = gl.createVertexArray();
    this.pbo = gl.createBuffer();
    return true;
  }

  private size(gw: number, gh: number) {
    if (gw === this.gw && gh === this.gh) return;
    const gl = this.gl;
    for (let k = 0; k < 3; k++) {
      if (this.tex[k]) gl.deleteTexture(this.tex[k]);
      if (this.fbo[k]) gl.deleteFramebuffer(this.fbo[k]);
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texStorage2D(gl.TEXTURE_2D, 1, this.fmt, gw, gh);
      const fb = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      this.tex[k] = t;
      this.fbo[k] = fb;
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, gw * gh * 48, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.gw = gw;
    this.gh = gh;
  }

  private on = { z: false, x: false };
  /** This frame's splat as it is on the GPU: density and colour, the nearest depth, the extras (null when not made). */
  grids() {
    if (!this.tex[0]) return null;
    return { D: this.tex[0], Z: this.on.z ? this.tex[1] : null, X: this.on.x ? this.tex[2] : null };
  }
  /** A splat is on its way. */
  has() {
    return !!this.at;
  }
  /** Forget a splat on its way. */
  drop() {
    if (this.sync) this.gl.deleteSync(this.sync);
    this.sync = null;
    this.at = null;
  }

  /** Splat n resident particles into a gw × gh grid of c px cells; read back by take(), or (read false) left on the GPU for grids(). */
  splat(tex: { S: WebGLTexture; C: WebGLTexture; A: WebGLTexture; G: WebGLTexture; side: number; K?: WebGLTexture | null; M?: WebGLTexture | null }, n: number, gw: number, gh: number, c: number, zOn: boolean, shade: ArrayLike<number>[], f: Record<string, number | number[]>, read = true) {
    if (!this.init()) return false;
    const gl = this.gl;
    this.drop();
    const vp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const blend = gl.isEnabled(gl.BLEND);
    const scissor = gl.isEnabled(gl.SCISSOR_TEST);
    const eq = gl.getParameter(gl.BLEND_EQUATION_RGB) as number;
    const eqA = gl.getParameter(gl.BLEND_EQUATION_ALPHA) as number;
    const bf = [gl.BLEND_SRC_RGB, gl.BLEND_DST_RGB, gl.BLEND_SRC_ALPHA, gl.BLEND_DST_ALPHA].map((k) => gl.getParameter(k) as number);
    const cc = gl.getParameter(gl.COLOR_CLEAR_VALUE) as Float32Array;
    const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const prog = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null;
    const vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null;
    const unit = gl.getParameter(gl.ACTIVE_TEXTURE) as number;
    this.size(gw, gh);
    gl.disable(gl.SCISSOR_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    const U = (k: string) => this.U.get(k) ?? null;
    const T = [tex.S, tex.C, tex.A, tex.G];
    ['rS', 'rC', 'rA', 'rG'].forEach((k, u) => {
      gl.activeTexture(gl.TEXTURE0 + u);
      gl.bindTexture(gl.TEXTURE_2D, T[u]);
      gl.uniform1i(U(k), u);
    });
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, tex.K ?? T[0]);
    gl.uniform1i(U('rK'), 4);
    gl.uniform1i(U('useK'), tex.K ? 1 : 0);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, tex.M ?? T[0]);
    gl.uniform1i(U('rM'), 5);
    gl.uniform1i(U('side'), tex.side);
    gl.uniform1f(U('cellPx'), c);
    gl.uniform2i(U('grid'), gw, gh);
    for (let k = 0; k < RES_SHADES; k++) {
      const q = shade[k] ?? [255, 255, 255];
      this.shadeU[k * 3] = q[0];
      this.shadeU[k * 3 + 1] = q[1];
      this.shadeU[k * 3 + 2] = q[2];
    }
    gl.uniform3fv(U('shade[0]'), this.shadeU);
    resUniforms(gl, U, f);
    gl.viewport(0, 0, gw, gh);
    const xOn = typeof f.xMode === 'number' && f.xMode > 0;
    for (let pass = 0; pass < 3; pass++) {
      if ((pass === 1 && !zOn) || (pass === 2 && !xOn)) continue;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[pass]);
      const zp = pass === 1 ? -1 : 0;
      gl.clearColor(zp, zp, zp, zp);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.blendEquation(pass === 1 ? gl.MAX : gl.FUNC_ADD);
      gl.uniform1i(U('zPass'), pass);
      gl.drawArrays(gl.POINTS, 0, n);
      if (!read) continue;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
      gl.readPixels(0, 0, gw, gh, gl.RGBA, gl.FLOAT, pass * gw * gh * 16);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    }
    if (read) {
      this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      this.at = { gw, gh, c, z: zOn, x: xOn };
    }
    this.on = { z: zOn, x: xOn };
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(vp[0], vp[1], vp[2], vp[3]);
    gl.blendEquationSeparate(eq, eqA);
    gl.blendFuncSeparate(bf[0], bf[1], bf[2], bf[3]);
    gl.clearColor(cc[0], cc[1], cc[2], cc[3]);
    if (!blend) gl.disable(gl.BLEND);
    if (scissor) gl.enable(gl.SCISSOR_TEST);
    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.activeTexture(unit);
    return true;
  }

  /** The last splat's grid (waiting for the GPU if it isn't done). */
  take(): ResGrid | null {
    const at = this.at;
    if (!at) return null;
    const gl = this.gl;
    const N = at.gw * at.gh * 4;
    if (this.outD.length < N) {
      this.outD = new Float32Array(N);
      this.outZ = new Float32Array(N);
      this.outX = new Float32Array(N);
    }
    const d = this.outD.subarray(0, N);
    const z = at.z ? this.outZ.subarray(0, N) : null;
    const x = at.x ? this.outX.subarray(0, N) : null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d);
    if (z) gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, N * 4, z);
    if (x) gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, N * 8, x);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.drop();
    return { gw: at.gw, gh: at.gh, c: at.c, d, z, x };
  }
}

// A few resident particles brought back to the CPU, every stride-th: where
// they're drawn and how fast (s0), their shade, fade and size (s1). For looks
// drawn from a handful (Cells' seeds, Glass drops, Low-poly, Field lines).
const SAMPLE_VS = `#version 300 es
precision highp float;
precision highp int;
${RES_COMMON}
${RES_SIZE}
uniform int stride, outW, outH;
flat out vec4 s0, s1;
void main(){
  int q = gl_VertexID, i = q * stride;
  gl_PointSize = 1.;
  gl_Position = vec4((float(q % outW) + .5) / float(outW) * 2. - 1., (float(q / outW) + .5) / float(outH) * 2. - 1., 0., 1.);
  s0 = vec4(0.); s1 = vec4(0.);
  vec4 S, C, A, G;
  float a;
  int k;
  if (!resPart(i, S, C, A, G, a, k)) return;
  s0 = vec4(resPlace(S.xy, A), S.zw);
  s1 = vec4(float(k), a, resZ(i, S, C, A), 1.);
}`;
const SAMPLE_FS = `#version 300 es
precision highp float;
flat in vec4 s0, s1;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
void main(){ o0 = s0; o1 = s1; }`;
const SAMPLE_W = 1024;

/** A sample of the resident particles: started each frame, taken the next. */
export class ResSample {
  private prog: WebGLProgram | null = null;
  private U = new Map<string, WebGLUniformLocation | null>();
  private failed = false;
  private fbo: WebGLFramebuffer | null = null;
  private tex: WebGLTexture[] = [];
  private h = 0;
  private pbo: WebGLBuffer | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private at: { m: number; stride: number } | null = null;
  private out = new Float32Array(0);
  constructor(private gl: WebGL2RenderingContext) {}

  private init() {
    if (this.prog || this.failed) return !this.failed;
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const o = gl.createShader(type)!;
      gl.shaderSource(o, src);
      gl.compileShader(o);
      return o;
    };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, SAMPLE_VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, SAMPLE_FS));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS) || !gl.getExtension('EXT_color_buffer_float')) {
      console.warn('ResSample:', gl.getProgramInfoLog(pr));
      this.failed = true;
      return false;
    }
    this.prog = pr;
    const nU = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS) as number;
    for (let k = 0; k < nU; k++) {
      const name = gl.getActiveUniform(pr, k)!.name;
      this.U.set(name.replace(/\[0\]$/, ''), gl.getUniformLocation(pr, name));
    }
    this.vao = gl.createVertexArray();
    this.pbo = gl.createBuffer();
    return true;
  }

  /** Start a sample of every stride-th of n particles (taken by take(), next frame). */
  start(tex: { S: WebGLTexture; C: WebGLTexture; A: WebGLTexture; G: WebGLTexture; side: number; K?: WebGLTexture | null }, n: number, stride: number, f: Record<string, number | number[]>) {
    if (!this.init()) return false;
    const gl = this.gl;
    const m = Math.ceil(n / stride);
    const H = Math.max(1, Math.ceil(m / SAMPLE_W));
    const vp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const blend = gl.isEnabled(gl.BLEND);
    const scissor = gl.isEnabled(gl.SCISSOR_TEST);
    const cc = gl.getParameter(gl.COLOR_CLEAR_VALUE) as Float32Array;
    const fb = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const prog = gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null;
    const vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null;
    const unit = gl.getParameter(gl.ACTIVE_TEXTURE) as number;
    if (H > this.h) {
      for (const t of this.tex) gl.deleteTexture(t);
      if (this.fbo) gl.deleteFramebuffer(this.fbo);
      this.fbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
      this.tex = [0, 1].map((k) => {
        const t = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, SAMPLE_W, H);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + k, gl.TEXTURE_2D, t, 0);
        return t;
      });
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, SAMPLE_W * H * 32, gl.STREAM_READ);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      this.h = H;
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    const U = (k: string) => this.U.get(k) ?? null;
    const T = [tex.S, tex.C, tex.A, tex.G];
    ['rS', 'rC', 'rA', 'rG'].forEach((k, u) => {
      gl.activeTexture(gl.TEXTURE0 + u);
      gl.bindTexture(gl.TEXTURE_2D, T[u]);
      gl.uniform1i(U(k), u);
    });
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, tex.K ?? T[0]);
    gl.uniform1i(U('rK'), 4);
    gl.uniform1i(U('rM'), 4);
    gl.uniform1i(U('useK'), tex.K ? 1 : 0);
    gl.uniform1i(U('side'), tex.side);
    resUniforms(gl, U, { ...f, stride, outW: SAMPLE_W, outH: this.h });
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    gl.viewport(0, 0, SAMPLE_W, this.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, m);
    const rows = Math.ceil(m / SAMPLE_W);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    for (let k = 0; k < 2; k++) {
      gl.readBuffer(gl.COLOR_ATTACHMENT0 + k);
      gl.readPixels(0, 0, SAMPLE_W, rows, gl.RGBA, gl.FLOAT, k * SAMPLE_W * rows * 16);
    }
    gl.readBuffer(gl.COLOR_ATTACHMENT0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
    this.at = { m, stride };
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.viewport(vp[0], vp[1], vp[2], vp[3]);
    gl.clearColor(cc[0], cc[1], cc[2], cc[3]);
    if (blend) gl.enable(gl.BLEND);
    if (scissor) gl.enable(gl.SCISSOR_TEST);
    gl.useProgram(prog);
    gl.bindVertexArray(vao);
    gl.activeTexture(unit);
    return true;
  }

  /** The last sample: m entries, every stride-th particle; s0 then s1, each m × 4 (rows of SAMPLE_W). */
  take() {
    const at = this.at;
    if (!at) return null;
    const gl = this.gl;
    const rows = Math.ceil(at.m / SAMPLE_W);
    const N = SAMPLE_W * rows * 4;
    if (this.out.length < N * 2) this.out = new Float32Array(N * 2);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.out, 0, N * 2);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.at = null;
    return { m: at.m, stride: at.stride, s0: this.out.subarray(0, N), s1: this.out.subarray(N, N * 2) };
  }
}

// Sand (fieldstyles.ts SandLayer) on the GPU: a layer kept between frames
// (colour × amount, amount; amount over 1 scaled back down), faded each frame,
// each particle adding a grain of its colour where it is, then laid on the picture.
const SAND_DEP_VS = `#version 300 es
precision highp float;
precision highp int;
${RES_COMMON}
uniform vec2 layer; // the layer's size in its pixels
uniform float layerK, dep0;
flat out vec4 g;
void main(){
  int i = gl_VertexID;
  gl_Position = vec4(2., 2., 2., 1.);
  gl_PointSize = 1.;
  g = vec4(0.);
  vec4 S, C, A, G;
  float a;
  int k;
  if (!resPart(i, S, C, A, G, a, k)) return;
  vec2 q = floor(resPlace(S.xy, A) * layerK) + .5;
  if (q.x < 0. || q.y < 0. || q.x >= layer.x || q.y >= layer.y) return;
  float d = dep0 * a;
  g = vec4(texelFetch(rL, ivec2(k, 1), 0).rgb * d, d);
  gl_Position = vec4(q / layer * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;
const SAND_DEP_FS = `#version 300 es
precision highp float;
flat in vec4 g;
out vec4 o;
void main(){ o = g; }`;
const SAND_FADE_FS = `#version 300 es
precision highp float;
uniform sampler2D tex;
uniform float keep;
out vec4 o;
void main(){
  vec4 c = texelFetch(tex, ivec2(gl_FragCoord.xy), 0);
  o = c * (c.a > 1. ? 1. / c.a : 1.) * keep;
}`;
const SAND_SHOW_FS = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D tex;
out vec4 o;
void main(){
  vec4 c = texture(tex, uv);
  float a = min(1., c.a);
  o = c.a > 1e-4 ? vec4(c.rgb / c.a * a, a) : vec4(0.);
}`;

/** One resident batch: drawn straight from the simulation's textures. */
export type ResJob = {
  tex: { S: WebGLTexture; C: WebGLTexture; A: WebGLTexture; G: WebGLTexture; side: number };
  n: number;
  part: 0 | 1;
  kind: 0 | 1 | 2 | 3 | 4;
  /** Cells by shade: full, core and halo sprites (core and halo may repeat full). */
  full: HTMLCanvasElement[];
  core: HTMLCanvasElement[];
  halo: HTMLCanvasElement[];
  f: Record<string, number | number[]>;
  /** The CPU's extras per particle (see RES_COMMON's rK). */
  K?: WebGLTexture | null;
  /** The GPU's memory per particle (RES_COMMON's rM): the fireflies' phases. */
  M?: WebGLTexture | null;
  /** Sand: the layer the grains build up on (its pixels per CSS px, the fade's dt and memory in seconds). */
  sand?: { k: number; dt: number; memory: number; clear: boolean };
  /** Glyphs and your sprite: their cells (rL row 0), the shades' colours 0..1 (row 1), sprite rows as start, count (row 2). */
  cells?: HTMLCanvasElement[];
  tints?: number[][];
  rows?: number[];
  /** Lines between neighbours instead of marks: their numbers (gpusim.ts pairs), the kind (pmode), lines per particle, pieces per line. */
  pairs?: { N: WebGLTexture | null; pmode: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7; per: number; seg: number; H?: WebGLTexture; key?: WebGLTexture };
};
const LUT_W = 512;

const FS = `#version 300 es
precision mediump float;
in vec2 uv;
in float alpha;
in vec3 tcol;
in vec2 lc;
flat in vec3 ldir;
uniform sampler2D atlas;
uniform vec3 lightC;
uniform int sphMat; // 0 gloss, 1 chrome, 2 glass, 3 pearl, 4 velvet, 5 ceramic, 6 ice, 7 matte, 8 soap film, 9 mixed by colour
uniform vec3 envTop, envBot; // what a mirror sphere reflects: the sky's top and bottom
out vec4 col;
void main() {
  vec4 t = texture(atlas, uv);
  if (alpha < 0.0) {
    // A lit sphere (alpha passed negative): a real rounded surface, shaded
    // from the light's spot, with a highlight and a darker far side.
    float r2 = dot(lc, lc);
    if (r2 > 1.0) discard;
    vec3 n = vec3(lc.x, -lc.y, sqrt(1.0 - r2));
    vec3 base = t.a > 0.01 ? t.rgb / t.a * tcol : tcol;
    float dif = max(dot(n, ldir), 0.0);
    float sp = pow(max(dot(reflect(-ldir, n), vec3(0.0, 0.0, 1.0)), 0.0), 36.0);
    float edge = smoothstep(1.0, 0.86, r2);
    float rim = pow(1.0 - n.z, 3.0);
    int m = sphMat;
    // Mixed by colour: each colour its own material, the same one every time.
    if (m == 9) { int q = int(floor(fract(dot(floor(base * 7.0), vec3(0.31, 0.53, 0.17))) * 6.0)); m = q == 0 ? 0 : q == 1 ? 1 : q == 2 ? 3 : q == 3 ? 4 : q == 4 ? 5 : 2; }
    vec3 c = (base * (0.12 + 0.95 * dif) + sp * 0.85) * lightC + base * rim * 0.25;
    float a = 1.0;
    if (m == 1 || m == 2 || m == 6) {
      // A mirror ball: the world above and below it, bent round the sphere,
      // with a crisp horizon line; glass shows it only at the rim.
      vec3 R = reflect(vec3(0.0, 0.0, -1.0), n);
      float y = R.y + 0.12 * R.x;
      // Above the horizon: from the sky's glow at the horizon up to its top.
      // Below: a dark ground that catches a little of the glow near the line.
      vec3 skyc = mix(envBot * 1.3, envTop * 1.1, pow(clamp(y, 0.0, 1.0), 0.6)) + smoothstep(0.6, 1.0, R.y) * 0.2;
      vec3 ground = mix(envBot, envTop, 0.4) * (0.28 + 0.45 * exp(y * 6.0)) + rim * envBot * 0.6;
      vec3 env = mix(ground, skyc, smoothstep(-0.03, 0.03, y));
      float fr = 0.04 + 0.96 * pow(1.0 - n.z, 4.0);
      if (m == 1) c = env * mix(base, vec3(1.0), 0.6) * (0.75 + 0.35 * dif) + pow(sp, 3.0) * 1.2 * lightC;
      else if (m == 2) {
        c = base * 0.25 + env * fr * 1.1 + pow(sp, 2.5) * 1.1 * lightC;
        a = clamp(0.35 + fr * 0.9 + sp * 0.5, 0.0, 1.0);
      } else {
        // Ice: frosted glass, pale blue in its body, a soft glint, frost at the rim.
        float frost = 0.5 + 0.5 * sin(lc.x * 23.0 + lc.y * 31.0) * sin(lc.x * 41.0 - lc.y * 17.0);
        c = mix(base, vec3(0.75, 0.9, 1.0), 0.55) * (0.3 + 0.5 * dif) + env * fr * 0.8 + pow(sp, 1.5) * 0.9 * lightC + rim * frost * 0.35;
        a = clamp(0.55 + fr * 0.6 + sp * 0.4, 0.0, 1.0);
      }
    } else if (m == 3 || m == 8) {
      // Pearl (soap film: stronger and thinner): a soft sheen whose colour turns with the angle.
      float th = (1.0 - n.z) * (m == 8 ? 9.0 : 4.0) + dot(n.xy, ldir.xy) * 2.0;
      vec3 irid = 0.5 + 0.5 * cos(6.2832 * (th + vec3(0.0, 0.33, 0.67)));
      vec3 body = m == 8 ? base * 0.15 : mix(base, vec3(0.95, 0.93, 0.9), 0.45) * (0.35 + 0.7 * dif);
      c = (body + irid * (m == 8 ? 0.8 : 0.35) * (0.3 + rim * 1.5) + pow(sp, 0.5) * 0.35) * lightC;
      if (m == 8) a = clamp(0.25 + rim * 1.2 + sp, 0.0, 1.0);
    } else if (m == 4) {
      // Velvet: dark where it faces you, a bright sheen round the edge, no hard shine.
      c = (base * (0.08 + 0.35 * dif) + base * pow(1.0 - n.z, 1.6) * 1.1 * (0.4 + 0.6 * dif)) * lightC;
    } else if (m == 5) {
      // Ceramic: a smooth glaze, bright and even, with a tight white shine and its soft halo.
      float sp2 = pow(max(dot(reflect(-ldir, n), vec3(0.0, 0.0, 1.0)), 0.0), 120.0);
      c = (base * (0.3 + 0.75 * dif) + sp2 * 1.4 + sp * 0.25) * lightC + rim * 0.12;
    } else if (m == 7) {
      // Matte: light and shade only.
      c = base * (0.1 + 0.95 * dif) * lightC;
    }
    col = vec4(c * a, a) * edge * -alpha;
    return;
  }
  col = vec4(t.rgb * tcol, t.a) * alpha;
}`;

// Full-screen quads: a flat colour (fades, flashes) or a texture (a layer).
const QUAD_VS = `#version 300 es
in vec2 corner;
uniform float flip;
uniform vec2 scale;
out vec2 uv;
void main() {
  uv = vec2(corner.x, flip > 0.5 ? 1.0 - corner.y : corner.y) * scale;
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;
const FILL_FS = `#version 300 es
precision mediump float;
uniform vec4 col;
out vec4 o;
void main() { o = col; }`;
const TEX_FS = `#version 300 es
precision mediump float;
in vec2 uv;
uniform sampler2D tex;
out vec4 o;
void main() { o = texture(tex, uv); }`;

// The fluid's ink: its colour where it's thick, see-through where it's thin.
const INK_SHOW_FS = `#version 300 es
precision mediump float;
in vec2 uv;
uniform sampler2D tex;
uniform float amt;
uniform int light;
out vec4 o;
void main() {
  vec4 k = texture(tex, uv);
  float a = min(.92, 1. - exp(-k.a * amt * 1.2));
  vec3 c = k.a > 1e-4 ? k.rgb / k.a : vec3(0.);
  // Over a dark background: the ink's colour laid on. Over a light one: it stains (multiply).
  o = light == 1 ? vec4(mix(vec3(1.), c * .85, a), 1.) : vec4(c * a, a);
}`;

export type Blend = 'over' | 'add' | 'multiply' | 'copy';


// Flat triangles (Low-poly): CSS px and a colour per corner.
const TRI_VS = `#version 300 es
in vec2 a0;
in vec3 a1;
uniform vec2 uView;
out vec3 vC;
void main(){ vC = a1; gl_Position = vec4(a0.x / uView.x * 2. - 1., 1. - a0.y / uView.y * 2., 0., 1.); }`;
const TRI_FS = `#version 300 es
precision mediump float;
in vec3 vC;
out vec4 o;
void main(){ o = vec4(vC, 1.); }`;
// Glass drops: one quad per drop (x, y, r in CSS px); the picture behind, upside down.
const DROP_VS = `#version 300 es
in vec2 a0;
in vec3 a1;
uniform vec2 uPx;
uniform float uDpr;
out vec2 vD;
flat out vec3 vDrop;
void main(){
  vD = a0;
  vDrop = a1;
  vec2 p = (a1.xy + a0 * a1.z) * uDpr;
  gl_Position = vec4(p.x / uPx.x * 2. - 1., 1. - p.y / uPx.y * 2., 0., 1.);
}`;
// As main.ts drew them on the 2D canvas: the lens clipped to the drop, then
// the rim sprite (a dark edge, a fine bright ring, the window's light top
// left and a faint glint opposite), worked out per pixel.
const DROP_FS = `#version 300 es
precision highp float;
uniform sampler2D uSnap;
uniform vec2 uPx;
uniform float uDpr;
in vec2 vD;
flat in vec3 vDrop;
out vec4 o;
vec4 over(vec4 top, vec4 under){ return top + under * (1. - top.a); }
void main(){
  float rho = length(vD);
  float rPx = vDrop.z * uDpr;
  float cover = clamp((1. - rho) * rPx + .5, 0., 1.);
  if (cover <= 0.) discard;
  // The lens: 2.6× as much as the drop covers, flipped, kept inside the picture.
  float R = min(vDrop.z * 2.6 * uDpr, min(uPx.x, uPx.y) * .5);
  vec2 c = clamp(vDrop.xy * uDpr - R, vec2(0.), uPx - 2. * R) + R;
  vec2 src = c - vD * R;
  vec4 col = texture(uSnap, vec2(src.x, uPx.y - src.y) / uPx);
  // The rim sprite, in its own 64 px (m = 32).
  float m = 32., q = rho * m;
  float t = clamp((rho - .55) / .45, 0., 1.);
  float edge = t < .75 ? t / .75 * .15 : .15 + (t - .75) / .25 * .5;
  col = over(vec4(0., 0., 0., edge), col);
  float ring = clamp(.75 - abs(q - (m - 1.)) + .5, 0., 1.) * .35;
  col = over(vec4(ring), col);
  vec2 e = vD * m + vec2(.38, .42) * m;
  float ca = cos(.75), sa = sin(.75);
  vec2 er = vec2(e.x * ca - e.y * sa, e.x * sa + e.y * ca) / (vec2(.2, .11) * m);
  float shine = clamp((1. - length(er)) * m * .11 + .5, 0., 1.) * .85;
  col = over(vec4(shine), col);
  float an = atan(vD.y, vD.x);
  float glint = an > .15 * 3.14159265 && an < .55 * 3.14159265 ? clamp(1. - abs(q - .78 * m) + .5, 0., 1.) * .3 : 0.;
  col = over(vec4(glint), col);
  o = col * cover;
}`;

export class GLSprites {
  readonly canvas = document.createElement('canvas');
  readonly gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private tex: WebGLTexture;
  private buf: WebGLBuffer;
  private vao: WebGLVertexArrayObject;
  private data = new Float32Array(4096 * STRIDE);
  private count = 0;
  // Soft halos (only mode): drawn on a half-size layer, laid on the picture
  // before the sharp parts. A blur costs a quarter of the pixels there.
  private hdata = new Float32Array(1024 * STRIDE);
  private hcount = 0;
  private halo: WebGLTexture | null = null;
  private haloFbo: WebGLFramebuffer | null = null;
  private haloW = 0;
  private haloH = 0;
  private cells = new Map<HTMLCanvasElement, number>();
  private rprog: WebGLProgram;
  private ru = new Map<string, WebGLUniformLocation | null>();
  private lprog: WebGLProgram;
  private lu = new Map<string, WebGLUniformLocation | null>();
  private rjobs: ResJob[] = [];
  private uView: WebGLUniformLocation;
  private fillProg: WebGLProgram;
  private uCol: WebGLUniformLocation;
  private uFlipFill: WebGLUniformLocation;
  private texProg: WebGLProgram;
  private uFlipTex: WebGLUniformLocation;
  private uTexScale: WebGLUniformLocation;
  private quadVao: WebGLVertexArrayObject;
  // The picture in "only" mode, and a texture for 2D layers laid onto it.
  private pic: WebGLTexture | null = null;
  private fbo: WebGLFramebuffer | null = null;
  private picW = 0;
  private picH = 0;
  private layerTex: WebGLTexture | null = null;
  /** Draw into the GPU picture (only mode) instead of this canvas (copy mode). */
  only = false;
  blend: Blend = 'over';

  static create(): GLSprites | null {
    try {
      return new GLSprites();
    } catch {
      return null;
    }
  }

  private constructor() {
    const gl = this.canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false });
    if (!gl) throw new Error('no webgl2');
    this.gl = gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    const link = (vs: string, fs: string) => {
      const p = gl.createProgram()!;
      gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, 'corner');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
      return p;
    };
    this.prog = link(VS, FS);
    this.fillProg = link(QUAD_VS, FILL_FS);
    this.texProg = link(QUAD_VS, TEX_FS);
    this.rprog = link(RVS, FS);
    this.lprog = link(LVS, LFS);
    for (const [pr, um] of [[this.rprog, this.ru], [this.lprog, this.lu]] as const) {
      const nU = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS) as number;
      for (let k = 0; k < nU; k++) {
        const info = gl.getActiveUniform(pr, k)!;
        um.set(info.name.replace(/\[0\]$/, ''), gl.getUniformLocation(pr, info.name));
      }
    }
    this.uCol = gl.getUniformLocation(this.fillProg, 'col')!;
    this.uFlipFill = gl.getUniformLocation(this.fillProg, 'flip')!;
    this.uFlipTex = gl.getUniformLocation(this.texProg, 'flip')!;
    this.uTexScale = gl.getUniformLocation(this.texProg, 'scale')!;
    gl.useProgram(this.texProg);
    gl.uniform2f(this.uTexScale, 1, 1);
    gl.useProgram(this.fillProg);
    gl.uniform2f(gl.getUniformLocation(this.fillProg, 'scale'), 1, 1);
    this.uView = gl.getUniformLocation(this.prog, 'view')!;
    this.uLight = gl.getUniformLocation(this.prog, 'light')!;
    this.uLightC = gl.getUniformLocation(this.prog, 'lightC')!;
    this.uSphMat = gl.getUniformLocation(this.prog, 'sphMat')!;
    this.uEnvTop = gl.getUniformLocation(this.prog, 'envTop')!;
    this.uEnvBot = gl.getUniformLocation(this.prog, 'envBot')!;
    const quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    this.quadVao = gl.createVertexArray()!;
    gl.bindVertexArray(this.quadVao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.vao = gl.createVertexArray()!;
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    const attr = (name: string, size: number, off: number) => {
      const a = gl.getAttribLocation(this.prog, name);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, size, gl.FLOAT, false, STRIDE * 4, off * 4);
      gl.vertexAttribDivisor(a, 1);
    };
    attr('inst', 4, 0);
    attr('turn', 2, 4);
    attr('cell', 2, 6);
    attr('tint', 1, 8);
    gl.bindVertexArray(null);
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, ATLAS, ATLAS, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // Down to 6 px copies: the 8 px margin is still a texel there.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }

  private cellOf(img: HTMLCanvasElement) {
    let c = this.cells.get(img);
    if (c !== undefined) return c;
    if (this.cells.size >= MAX_CELLS) this.cells.clear();
    c = this.cells.size;
    this.cells.set(img, c);
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    // Sprites are drawn into a 48px canvas with a little margin; scale to the cell.
    if (img.width === CELL && img.height === CELL) gl.texSubImage2D(gl.TEXTURE_2D, 0, (c % PER_ROW) * SLOT + PAD, ((c / PER_ROW) | 0) * SLOT + PAD, gl.RGBA, gl.UNSIGNED_BYTE, img);
    else {
      const t = document.createElement('canvas');
      t.width = t.height = CELL;
      t.getContext('2d')!.drawImage(img, 0, 0, CELL, CELL);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, (c % PER_ROW) * SLOT + PAD, ((c / PER_ROW) | 0) * SLOT + PAD, gl.RGBA, gl.UNSIGNED_BYTE, t);
    }
    this.mipsDirty = true;
    return c;
  }
  private mipsDirty = false;

  // Lit spheres' light: where it is (CSS px) and its colour.
  private uLight!: WebGLUniformLocation;
  private uLightC!: WebGLUniformLocation;
  private lightAt: [number, number, number, number, number] = [0, 0, 1, 1, 1];
  private uSphMat!: WebGLUniformLocation;
  private uEnvTop!: WebGLUniformLocation;
  private uEnvBot!: WebGLUniformLocation;
  private env: [number, number, number, number, number, number, number] = [0, 1, 1, 1, 0.1, 0.1, 0.1];
  /** Lit spheres' surface (0 gloss, 1 chrome, 2 glass, 3 pearl, 4 velvet, 5 ceramic, 6 ice, 7 matte, 8 soap film, 9 mixed by colour), and what they reflect (sky top, bottom; 0..1). */
  setSphere(mat: number, top: readonly number[], bot: readonly number[]) {
    this.env = [mat, top[0], top[1], top[2], bot[0], bot[1], bot[2]];
  }
  setLight(x: number, y: number, r = 1, g = 1, b = 1) {
    this.lightAt = [x, y, r, g, b];
  }

  /** Queue one sprite, centred on x, y (CSS px), d px across. */
  push(img: HTMLCanvasElement, x: number, y: number, d: number, alpha: number) {
    this.pushR(img, x, y, d, d, 0, alpha);
  }

  /** Queue one sprite, centred on x, y, sw × sh px, turned by angle (radians). */
  pushR(img: HTMLCanvasElement, x: number, y: number, sw: number, sh: number, angle: number, alpha: number, tint = 0xffffff, halo = false) {
    if (halo && !this.only) halo = false;
    const n = halo ? this.hcount : this.count;
    if ((n + 1) * STRIDE > (halo ? this.hdata : this.data).length) {
      const old = halo ? this.hdata : this.data;
      const next = new Float32Array(old.length * 2);
      next.set(old);
      if (halo) this.hdata = next;
      else this.data = next;
    }
    const c = this.cellOf(img);
    const o = n * STRIDE;
    if (halo) this.hcount++;
    else this.count++;
    const D = halo ? this.hdata : this.data;
    D[o] = x;
    D[o + 1] = y;
    D[o + 2] = sw;
    D[o + 3] = sh;
    D[o + 4] = angle;
    D[o + 5] = alpha;
    D[o + 6] = ((c % PER_ROW) * SLOT + PAD) / ATLAS;
    D[o + 7] = (((c / PER_ROW) | 0) * SLOT + PAD) / ATLAS;
    D[o + 8] = tint;
  }

  get pending() {
    return this.count + this.hcount + this.rjobs.length;
  }

  /** Queue a batch of resident particles (drawn with the rest at flush). */
  /** Shadows inside the crowd for this frame's resident marks (shadows.ts), or null. */
  shadow: { M: WebGLTexture; O: WebGLTexture; f: Record<string, number | number[]> } | null = null;

  pushResident(job: ResJob) {
    this.rjobs.push(job);
  }

  private cellUV(img: HTMLCanvasElement) {
    const c = this.cellOf(img);
    return [((c % PER_ROW) * SLOT + PAD) / ATLAS, (((c / PER_ROW) | 0) * SLOT + PAD) / ATLAS];
  }

  // A resident batch, into whatever is bound (the picture or the halo layer).
  private drawJob(j: ResJob, vw: number, vh: number) {
    const gl = this.gl;
    if (j.sand) return this.drawSand(j, vw, vh);
    const P = j.pairs;
    gl.useProgram(P ? this.lprog : this.rprog);
    gl.bindVertexArray(this.quadVao);
    const um = P ? this.lu : this.ru;
    const U = (k: string) => um.get(k) ?? null;
    const cells = (list: HTMLCanvasElement[]) => {
      const a = new Float32Array(RES_SHADES * 2);
      for (let k = 0; k < RES_SHADES; k++) a.set(this.cellUV(list[Math.min(k, list.length - 1)]), k * 2);
      return a;
    };
    gl.uniform2fv(U('cellF'), cells(j.full));
    gl.uniform2fv(U('cellC'), cells(j.core));
    gl.uniform2fv(U('cellH'), cells(j.halo));
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    if (this.mipsDirty) {
      gl.generateMipmap(gl.TEXTURE_2D);
      this.mipsDirty = false;
    }
    const T = j.tex;
    [T.S, T.C, T.A, T.G].forEach((t, k) => {
      gl.activeTexture(gl.TEXTURE1 + k);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(U('atlas'), 0);
    gl.uniform1i(U('rS'), 1);
    gl.uniform1i(U('rC'), 2);
    gl.uniform1i(U('rA'), 3);
    gl.uniform1i(U('rG'), 4);
    gl.uniform1i(U('side'), T.side);
    gl.uniform2f(U('view'), vw, vh);
    gl.uniform2f(U('light'), this.lightAt[0], this.lightAt[1]);
    gl.uniform3f(U('lightC'), this.lightAt[2], this.lightAt[3], this.lightAt[4]);
    gl.uniform1i(U('sphMat'), this.env[0]);
    gl.uniform3f(U('envTop'), this.env[1], this.env[2], this.env[3]);
    gl.uniform3f(U('envBot'), this.env[4], this.env[5], this.env[6]);
    gl.uniform1i(U('part'), j.part);
    gl.uniform1i(U('kind'), j.kind);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, j.K ?? this.lutTex());
    gl.uniform1i(U('rK'), 5);
    gl.uniform1i(U('useK'), j.K ? 1 : 0);
    gl.activeTexture(gl.TEXTURE10);
    gl.bindTexture(gl.TEXTURE_2D, j.M ?? this.lutTex());
    gl.uniform1i(U('rM'), 10);
    gl.uniform1i(U('useM'), j.M ? 1 : 0);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.lutTex());
    if (j.cells || j.tints || j.rows) {
      const L = this.lutBuf;
      L.fill(0);
      j.cells?.slice(0, LUT_W).forEach((c, k) => L.set(this.cellUV(c), k * 4));
      j.tints?.slice(0, LUT_W).forEach((c, k) => L.set(c, (LUT_W + k) * 4));
      if (j.rows) for (let k = 0; k * 2 < j.rows.length && k < LUT_W; k++) L.set([j.rows[k * 2], j.rows[k * 2 + 1]], (LUT_W * 2 + k) * 4);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LUT_W, 3, gl.RGBA, gl.FLOAT, L);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    }
    gl.uniform1i(U('rL'), 6);
    gl.uniform1i(U('tintK'), j.tints ? 1 : 0);
    const sh = P ? null : this.shadow;
    gl.uniform1i(U('shOn'), sh ? 1 : 0);
    if (sh) {
      gl.activeTexture(gl.TEXTURE11);
      gl.bindTexture(gl.TEXTURE_2D, sh.M);
      gl.activeTexture(gl.TEXTURE12);
      gl.bindTexture(gl.TEXTURE_2D, sh.O);
      gl.uniform1i(U('shM'), 11);
      gl.uniform1i(U('shO'), 12);
      resUniforms(gl, U, sh.f);
    } else {
      // Samplers must point somewhere harmless even when unused.
      gl.uniform1i(U('shM'), 6);
      gl.uniform1i(U('shO'), 6);
    }
    gl.activeTexture(gl.TEXTURE0);
    resUniforms(gl, U, j.f);
    if (P) {
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, P.N);
      gl.activeTexture(gl.TEXTURE8);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, P.H ?? null);
      gl.activeTexture(gl.TEXTURE9);
      gl.bindTexture(gl.TEXTURE_2D, P.key ?? null);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1i(U('rKey'), 9);
      gl.uniform1i(U('rN'), 7);
      gl.uniform1i(U('rH'), 8);
      gl.uniform1i(U('pmode'), P.pmode);
      gl.uniform1i(U('per'), P.per);
      gl.uniform1i(U('seg'), P.seg);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, j.n * P.per * P.seg);
      return;
    }
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, j.n);
  }

  // Sand: fade the layer, add this frame's grains, lay it on what's bound.
  private sandP: { dep: WebGLProgram; fade: WebGLProgram; show: WebGLProgram; du: Map<string, WebGLUniformLocation | null> } | null = null;
  private sandT: { t: WebGLTexture[]; f: WebGLFramebuffer[]; w: number; h: number; cur: number } | null = null;
  private drawSand(j: ResJob, vw: number, vh: number) {
    const gl = this.gl;
    const sd = j.sand!;
    if (!this.sandP) {
      const sh = (type: number, src: string) => {
        const o = gl.createShader(type)!;
        gl.shaderSource(o, src);
        gl.compileShader(o);
        return o;
      };
      const link = (vs: string, fs: string) => {
        const p = gl.createProgram()!;
        gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
        gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
        gl.bindAttribLocation(p, 0, 'corner');
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.warn('sand:', gl.getProgramInfoLog(p));
        return p;
      };
      const dep = link(SAND_DEP_VS, SAND_DEP_FS);
      const du = new Map<string, WebGLUniformLocation | null>();
      const nU = gl.getProgramParameter(dep, gl.ACTIVE_UNIFORMS) as number;
      for (let k = 0; k < nU; k++) {
        const info = gl.getActiveUniform(dep, k)!;
        du.set(info.name.replace(/\[0\]$/, ''), gl.getUniformLocation(dep, info.name));
      }
      this.sandP = { dep, fade: link(QUAD_VS, SAND_FADE_FS), show: link(QUAD_VS, SAND_SHOW_FS), du };
    }
    const P = this.sandP;
    const lw = Math.max(1, Math.round(vw * sd.k));
    const lh = Math.max(1, Math.round(vh * sd.k));
    let T = this.sandT;
    if (!T || T.w !== lw || T.h !== lh) {
      if (T) for (let k = 0; k < 2; k++) (gl.deleteTexture(T.t[k]), gl.deleteFramebuffer(T.f[k]));
      const t: WebGLTexture[] = [];
      const f: WebGLFramebuffer[] = [];
      for (let k = 0; k < 2; k++) {
        const tx = gl.createTexture()!;
        gl.bindTexture(gl.TEXTURE_2D, tx);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, lw, lh);
        const fb = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        t.push(tx);
        f.push(fb);
      }
      T = this.sandT = { t, f, w: lw, h: lh, cur: 0 };
    }
    const fb0 = gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null;
    const vp = gl.getParameter(gl.VIEWPORT) as Int32Array;
    const blend = gl.isEnabled(gl.BLEND);
    const bf = [gl.BLEND_SRC_RGB, gl.BLEND_DST_RGB, gl.BLEND_SRC_ALPHA, gl.BLEND_DST_ALPHA].map((k) => gl.getParameter(k) as number);
    const nx = 1 - T.cur;
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.f[nx]);
    gl.viewport(0, 0, lw, lh);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.quadVao);
    if (sd.clear) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    } else {
      gl.useProgram(P.fade);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, T.t[T.cur]);
      gl.uniform1i(gl.getUniformLocation(P.fade, 'tex'), 0);
      gl.uniform1f(gl.getUniformLocation(P.fade, 'keep'), Math.exp(-sd.dt / sd.memory));
      gl.uniform1f(gl.getUniformLocation(P.fade, 'flip'), 0);
      gl.uniform2f(gl.getUniformLocation(P.fade, 'scale'), 1, 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    // This frame's grains, added.
    gl.useProgram(P.dep);
    const U = (k: string) => P.du.get(k) ?? null;
    const Tx = j.tex;
    [Tx.S, Tx.C, Tx.A, Tx.G].forEach((t, k) => {
      gl.activeTexture(gl.TEXTURE1 + k);
      gl.bindTexture(gl.TEXTURE_2D, t);
    });
    gl.uniform1i(U('rS'), 1);
    gl.uniform1i(U('rC'), 2);
    gl.uniform1i(U('rA'), 3);
    gl.uniform1i(U('rG'), 4);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, j.K ?? this.lutTex());
    gl.uniform1i(U('rK'), 5);
    gl.uniform1i(U('useK'), j.K ? 1 : 0);
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, this.lutTex());
    const L = this.lutBuf;
    L.fill(0);
    j.tints?.slice(0, LUT_W).forEach((c, k) => L.set(c, (LUT_W + k) * 4));
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, LUT_W, 3, gl.RGBA, gl.FLOAT, L);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.uniform1i(U('rL'), 6);
    gl.uniform1i(U('rM'), 6);
    gl.uniform1i(U('side'), Tx.side);
    gl.uniform2f(U('view'), vw, vh);
    gl.uniform2f(U('layer'), lw, lh);
    gl.uniform1f(U('layerK'), lw / vw);
    gl.uniform1f(U('dep0'), 0.09);
    resUniforms(gl, U, j.f);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.bindVertexArray(null);
    gl.drawArrays(gl.POINTS, 0, j.n);
    T.cur = nx;
    // Onto the picture.
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb0);
    gl.viewport(vp[0], vp[1], vp[2], vp[3]);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(P.show);
    gl.bindVertexArray(this.quadVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, T.t[nx]);
    gl.uniform1i(gl.getUniformLocation(P.show, 'tex'), 0);
    gl.uniform1f(gl.getUniformLocation(P.show, 'flip'), 0);
    gl.uniform2f(gl.getUniformLocation(P.show, 'scale'), 1, 1);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.blendFuncSeparate(bf[0], bf[1], bf[2], bf[3]);
    if (!blend) gl.disable(gl.BLEND);
  }

  // A small float table for the resident shaders (glyph and sprite cells, tints).
  private lut: WebGLTexture | null = null;
  private lutBuf = new Float32Array(LUT_W * 3 * 4);
  private lutTex() {
    const gl = this.gl;
    if (!this.lut) {
      this.lut = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this.lut);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, LUT_W, 3);
    }
    return this.lut;
  }

  private fit(cw: number, ch: number) {
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
  }

  private setBlend(b: Blend) {
    const gl = this.gl;
    if (b === 'copy') return gl.disable(gl.BLEND);
    gl.enable(gl.BLEND);
    // Premultiplied colours throughout.
    if (b === 'add') gl.blendFunc(gl.ONE, gl.ONE);
    else if (b === 'multiply') gl.blendFunc(gl.DST_COLOR, gl.ONE_MINUS_SRC_ALPHA);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  // --- the GPU picture (only mode) --------------------------------------------

  /** Make sure the picture texture matches the canvas size; true if it was (re)made. */
  private ensurePic(cw: number, ch: number) {
    const gl = this.gl;
    this.fit(cw, ch);
    if (this.pic && this.picW === cw && this.picH === ch) return false;
    if (!this.pic) {
      this.pic = gl.createTexture()!;
      this.fbo = gl.createFramebuffer()!;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.pic);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    // Linear: lenses and feedback effects draw it scaled and turned.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.pic, 0);
    this.picW = cw;
    this.picH = ch;
    return true;
  }

  private toPic(cw: number, ch: number) {
    const fresh = this.ensurePic(cw, ch);
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, cw, ch);
    return fresh;
  }

  // A small program made on first use (the passes below).
  private extra = new Map<string, { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null } | null>();
  private use2(key: string, vs: string, fs: string) {
    if (this.extra.has(key)) return this.extra.get(key)!;
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const o = gl.createShader(type)!;
      gl.shaderSource(o, src);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn(key, gl.getShaderInfoLog(o));
      return o;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'a0');
    gl.bindAttribLocation(p, 1, 'a1');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.warn(key, gl.getProgramInfoLog(p));
      this.extra.set(key, null);
      return null;
    }
    const U = new Map<string, WebGLUniformLocation | null>();
    const P = { p, u: (n: string) => (U.has(n) ? U.get(n)! : (U.set(n, gl.getUniformLocation(p, n)), U.get(n)!)) };
    this.extra.set(key, P);
    return P;
  }
  private triVao: WebGLVertexArrayObject | null = null;
  private triBuf: WebGLBuffer | null = null;
  /** Flat triangles onto the picture (only mode): x, y (CSS px), r, g, b (0..1) per corner, nv corners. */
  triangles(cw: number, ch: number, w: number, h: number, data: Float32Array, nv: number) {
    const P = this.use2('tris', TRI_VS, TRI_FS);
    if (!P || nv < 3) return;
    const gl = this.gl;
    if (this.toPic(cw, ch)) this.clearPic(0, 0, 0);
    if (!this.triVao) {
      this.triVao = gl.createVertexArray();
      this.triBuf = gl.createBuffer();
      gl.bindVertexArray(this.triVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.triBuf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
    }
    gl.bindVertexArray(this.triVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.triBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, nv * 5), gl.STREAM_DRAW);
    gl.useProgram(P.p);
    gl.uniform2f(P.u('uView'), w, h);
    this.setBlend('over');
    gl.drawArrays(gl.TRIANGLES, 0, nv);
    gl.bindVertexArray(null);
  }
  private snap: WebGLTexture | null = null;
  private snapFbo: WebGLFramebuffer | null = null;
  private snapW = 0;
  private snapH = 0;
  private dropVao: WebGLVertexArrayObject | null = null;
  private dropBuf: WebGLBuffer | null = null;
  /**
   * Glass drops onto the picture (only mode): each a small lens showing what
   * is behind it, shrunk and upside down, with a dark edge and a shine.
   * drops: x, y, r (CSS px) each, n of them; dpr: device px per CSS px.
   */
  glass(cw: number, ch: number, dpr: number, drops: Float32Array, n: number) {
    const P = this.use2('glass', DROP_VS, DROP_FS);
    if (!P || !n) return;
    const gl = this.gl;
    if (this.toPic(cw, ch)) this.clearPic(0, 0, 0);
    // What's behind the drops, as it is before any of them.
    if (!this.snap || this.snapW !== cw || this.snapH !== ch) {
      if (this.snap) gl.deleteTexture(this.snap);
      if (this.snapFbo) gl.deleteFramebuffer(this.snapFbo);
      this.snap = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this.snap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, cw, ch);
      this.snapFbo = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.snapFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.snap, 0);
      this.snapW = cw;
      this.snapH = ch;
    }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.snapFbo);
    gl.blitFramebuffer(0, 0, cw, ch, 0, 0, cw, ch, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    if (!this.dropVao) {
      this.dropVao = gl.createVertexArray();
      gl.bindVertexArray(this.dropVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadCorners());
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      this.dropBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dropBuf);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 12, 0);
      gl.vertexAttribDivisor(1, 1);
    }
    gl.bindVertexArray(this.dropVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.dropBuf);
    gl.bufferData(gl.ARRAY_BUFFER, drops.subarray(0, n * 3), gl.STREAM_DRAW);
    gl.useProgram(P.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.snap);
    gl.uniform1i(P.u('uSnap'), 0);
    gl.uniform2f(P.u('uPx'), cw, ch);
    gl.uniform1f(P.u('uDpr'), dpr);
    this.setBlend('over');
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.bindVertexArray(null);
  }
  private cornerBuf: WebGLBuffer | null = null;
  private quadCorners() {
    const gl = this.gl;
    if (!this.cornerBuf) {
      this.cornerBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.cornerBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    }
    return this.cornerBuf;
  }

  /** Paint the whole picture with a colour at this opacity (trail fade, flash). */
  fill(cw: number, ch: number, r: number, g: number, b: number, a: number) {
    const gl = this.gl;
    if (this.toPic(cw, ch)) this.clearPic(r, g, b);
    gl.useProgram(this.fillProg);
    gl.bindVertexArray(this.quadVao);
    this.setBlend('over');
    gl.uniform1f(this.uFlipFill, 0);
    gl.uniform4f(this.uCol, (r / 255) * a, (g / 255) * a, (b / 255) * a, a);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Erase the picture by this much (see-through trails: fades to transparent, not to a colour). */
  erase(cw: number, ch: number, a: number) {
    const gl = this.gl;
    if (this.toPic(cw, ch)) this.clearPic(0, 0, 0);
    gl.useProgram(this.fillProg);
    gl.bindVertexArray(this.quadVao);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(this.uFlipFill, 0);
    gl.uniform4f(this.uCol, 0, 0, 0, a);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** 0 while the field is see-through (a layer): the picture starts empty, not on a colour. */
  clearAlpha = 1;

  private clearPic(r: number, g: number, b: number) {
    const gl = this.gl;
    const a = this.clearAlpha;
    gl.clearColor((r / 255) * a, (g / 255) * a, (b / 255) * a, a);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  /** Start the picture from a solid background. */
  reset(cw: number, ch: number, r: number, g: number, b: number) {
    this.toPic(cw, ch);
    this.clearPic(r, g, b);
  }

  /** Lay a 2D canvas onto the picture ('copy' replaces it: used to carry the 2D picture over). */
  layer(src: HTMLCanvasElement, blend: Blend) {
    const gl = this.gl;
    const cw = src.width;
    const ch = src.height;
    this.toPic(cw, ch);
    if (!this.layerTex) {
      this.layerTex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, this.layerTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.layerTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.useProgram(this.texProg);
    gl.bindVertexArray(this.quadVao);
    // Canvas rows run top-down; the picture's run bottom-up.
    gl.uniform1f(this.uFlipTex, 1);
    this.setBlend(blend);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private inkProg: WebGLProgram | null = null;
  /**
   * Lay the fluid's ink (fluidgl.ts: premultiplied colour, rows top-down,
   * sx, sy of it on screen) onto the picture, `amt` strong; on a light
   * background it darkens, like ink on paper.
   */
  ink(tex: WebGLTexture, cw: number, ch: number, sx: number, sy: number, amt: number, light: boolean) {
    const gl = this.gl;
    this.toPic(cw, ch);
    if (!this.inkProg) {
      const sh = (type: number, src: string) => {
        const o = gl.createShader(type)!;
        gl.shaderSource(o, src);
        gl.compileShader(o);
        return o;
      };
      const p = gl.createProgram()!;
      gl.attachShader(p, sh(gl.VERTEX_SHADER, QUAD_VS));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, INK_SHOW_FS));
      gl.bindAttribLocation(p, 0, 'corner');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return console.warn('ink:', gl.getProgramInfoLog(p));
      this.inkProg = p;
    }
    const p = this.inkProg;
    gl.useProgram(p);
    gl.bindVertexArray(this.quadVao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.uniform1i(gl.getUniformLocation(p, 'tex'), 0);
    gl.uniform1f(gl.getUniformLocation(p, 'flip'), 1);
    gl.uniform2f(gl.getUniformLocation(p, 'scale'), sx, sy);
    gl.uniform1f(gl.getUniformLocation(p, 'amt'), amt);
    gl.uniform1i(gl.getUniformLocation(p, 'light'), light ? 1 : 0);
    this.setBlend(light ? 'multiply' : 'over');
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  }

  /** Show the picture on this canvas. Also makes it readable (drawImage) until the task ends. */
  present() {
    if (!this.pic) return;
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.picW, this.picH);
    gl.useProgram(this.texProg);
    gl.bindVertexArray(this.quadVao);
    gl.bindTexture(gl.TEXTURE_2D, this.pic);
    gl.uniform1f(this.uFlipTex, 0);
    this.setBlend('copy');
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** The picture as a target for effects (only mode), sized to the canvas. */
  picture(cw: number, ch: number) {
    if (this.toPic(cw, ch)) this.clearPic(0, 0, 0);
    return { tex: this.pic!, fbo: this.fbo!, w: cw, h: ch };
  }

  /** Free the picture (leaving only mode). */
  drop() {
    const gl = this.gl;
    if (this.pic) gl.deleteTexture(this.pic);
    if (this.fbo) gl.deleteFramebuffer(this.fbo);
    if (this.layerTex) gl.deleteTexture(this.layerTex);
    if (this.halo) gl.deleteTexture(this.halo);
    if (this.haloFbo) gl.deleteFramebuffer(this.haloFbo);
    this.halo = this.haloFbo = null;
    this.haloW = this.haloH = 0;
    this.pic = this.fbo = this.layerTex = null;
    this.picW = this.picH = 0;
  }

  /**
   * Draw what was queued. Only mode: onto the GPU picture. Copy mode: into
   * this canvas, then laid onto ctx (in its current composite mode).
   */
  flush(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (!this.count && !this.hcount && !this.rjobs.length) return;
    const gl = this.gl;
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    // Resident batches only draw into the picture (only mode).
    const jobs = this.only ? this.rjobs : [];
    this.rjobs = [];
    const hj = jobs.filter((j) => j.part === 1);
    const mj = jobs.filter((j) => j.part === 0);
    if (this.hcount || hj.length) this.flushHalo(cw, ch, w, h, hj);
    if (!this.count && !mj.length) return;
    if (!this.count) {
      this.toPic(cw, ch);
      gl.disable(gl.SCISSOR_TEST);
      this.setBlend(this.blend);
      for (const j of mj) this.drawJob(j, w, h);
      return;
    }
    if (this.only) this.toPic(cw, ch);
    else {
      this.fit(cw, ch);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, cw, ch);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.uniform2f(this.uView, w, h);
    gl.uniform2f(this.uLight, this.lightAt[0], this.lightAt[1]);
    gl.uniform3f(this.uLightC, this.lightAt[2], this.lightAt[3], this.lightAt[4]);
    gl.uniform1i(this.uSphMat, this.env[0]);
    gl.uniform3f(this.uEnvTop, this.env[1], this.env[2], this.env[3]);
    gl.uniform3f(this.uEnvBot, this.env[4], this.env[5], this.env[6]);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    // Small particles sample the smaller copies, like the 2D canvas's smoothing.
    if (this.mipsDirty) {
      gl.generateMipmap(gl.TEXTURE_2D);
      this.mipsDirty = false;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.subarray(0, this.count * STRIDE), gl.STREAM_DRAW);
    gl.disable(gl.SCISSOR_TEST);
    // Copy mode draws onto a clear canvas; the composite happens in the drawImage.
    this.setBlend(this.only ? this.blend : this.blend === 'add' ? 'add' : 'over');
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    this.count = 0;
    for (const j of mj) this.drawJob(j, w, h);
    if (this.only) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.canvas, 0, 0, cw, ch);
    ctx.restore();
  }

  // The halos: onto a clear half-size layer, then that layer onto the picture.
  private flushHalo(cw: number, ch: number, w: number, h: number, jobs: ResJob[] = []) {
    const gl = this.gl;
    const hw = Math.max(1, Math.ceil(cw / 2));
    const hh = Math.max(1, Math.ceil(ch / 2));
    if (!this.halo || this.haloW !== hw || this.haloH !== hh) {
      if (!this.halo) {
        this.halo = gl.createTexture()!;
        this.haloFbo = gl.createFramebuffer()!;
      }
      gl.bindTexture(gl.TEXTURE_2D, this.halo);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, hw, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.haloFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.halo, 0);
      this.haloW = hw;
      this.haloH = hh;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.haloFbo);
    gl.viewport(0, 0, hw, hh);
    gl.disable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    // The layer is a touch bigger than half when the size is odd; keep CSS px lined up.
    gl.uniform2f(this.uView, (w * hw * 2) / cw, (h * hh * 2) / ch);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    if (this.mipsDirty) {
      gl.generateMipmap(gl.TEXTURE_2D);
      this.mipsDirty = false;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    gl.bufferData(gl.ARRAY_BUFFER, this.hdata.subarray(0, this.hcount * STRIDE), gl.STREAM_DRAW);
    this.setBlend(this.blend === 'add' ? 'add' : 'over');
    if (this.hcount) gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.hcount);
    this.hcount = 0;
    for (const j of jobs) this.drawJob(j, (w * hw * 2) / cw, (h * hh * 2) / ch);
    // Lay it on the picture, stretched back to full size.
    this.toPic(cw, ch);
    gl.useProgram(this.texProg);
    gl.bindVertexArray(this.quadVao);
    gl.bindTexture(gl.TEXTURE_2D, this.halo);
    gl.uniform1f(this.uFlipTex, 0);
    gl.uniform2f(this.uTexScale, (cw / 2) / hw, (ch / 2) / hh);
    this.setBlend(this.blend);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.uniform2f(this.uTexScale, 1, 1);
  }
}
