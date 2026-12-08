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
const INT_U = new Set(['uniformSz', 'fadeQ', 'lifeOn', 'lifeFade', 'colorBy', 'cyclic', 'ptrOn', 'shMode', 'shN', 'kinds', 'pitchMap']);
const VEC4_U = new Set(['shP', 'shB', 'shSec']);
// What the resident drawing shaders share: which particles show, how faded,
// their colour cell (shadeIndex) and where they're drawn (parallax, orbit, spin).
const RES_COMMON = `uniform sampler2D rS, rC, rA, rG;
uniform int side;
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
bool resPart(int i, out vec4 S, out vec4 C, out vec4 A, out vec4 G, out float a, out int k){
  ivec2 ip = ivec2(i % side, i / side);
  S = texelFetch(rS, ip, 0); C = texelFetch(rC, ip, 0); A = texelFetch(rA, ip, 0); G = texelFetch(rG, ip, 0);
  a = 0.; k = 0;
  if (G.z > .5) return false; // waiting to be born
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
  a = out_ * f;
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
const RVS = `#version 300 es
precision highp float;
precision highp int;
in vec2 corner;
${RES_COMMON}
uniform vec2 light;
uniform int part; // 0: the sharp layer (full, or the core of a big one), 1: halos (big ones only)
uniform int kind; // 0 stamped sprite, 1 twinkling sprite, 2 dots, 3 lit spheres
uniform vec2 cellF[${RES_SHADES}], cellC[${RES_SHADES}], cellH[${RES_SHADES}]; // full, core, halo
uniform float d0, alphaK, splitPx, coreF, haveCore, mb, mbS, tNow;
uniform int uniformSz;
uniform float sizeVar, lifeSz;
uniform vec3 bandSize;
// Show the instruments: 1 Sections (a crowd per instrument), 2 Size (round the notes, the bass band, the kick).
uniform int shMode, shN;
uniform vec4 shP[${SHOW_PTS}];
uniform vec4 shB; // Size: the bass band (y 0..1 up, half-width, strength). Sections: (w) the pad crowd's level.
uniform vec4 shSec; // Sections: the notes, drums and bass crowds' levels, (w) the strength. Size: (w) the whole field's swell.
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
  // updateSizes
  float z = 1.;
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
    if (shMode == 1) {
      float A = shSec.w;
      int c = i - (i / 4) * 4;
      z *= 1. - .5 * A + (c == 0 ? shSec.x : c == 1 ? shSec.y : c == 2 ? shSec.z : shB.w) * 2.5 * A;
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
  p = resPlace(p, A);
  float d = d0 * z;
  vec4 inst = vec4(p, d, d);
  float ang = 0., al = alphaK;
  vec2 cell = cellF[k];
  if (kind == 2) {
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
  tcol = vec3(1.);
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
uniform int zPass; // 1: the nearest depth in each cell
uniform vec3 shade[${RES_SHADES}];
flat out vec4 sw; // fraction across the cell (x, y), alpha, depth
flat out ivec2 sc; // the top left cell of the four
flat out vec3 scol;
void main(){
  int i = gl_VertexID;
  gl_Position = vec4(2., 2., 2., 1.);
  gl_PointSize = 1.;
  sw = vec4(0.); sc = ivec2(0); scol = vec3(0.);
  vec4 S, C, A, G;
  float a;
  int k;
  if (!resPart(i, S, C, A, G, a, k)) return;
  float A0 = a >= .99 ? 1. : (min(5., floor(a * 6.)) + .5) / 6.;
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
out vec4 o;
void main(){
  if (zPass == 1) { o = vec4(sw.w); return; }
  ivec2 q = ivec2(gl_FragCoord.xy);
  float k = (q.x == sc.x ? 1. - sw.x : sw.x) * (q.y == sc.y ? 1. - sw.y : sw.y) * sw.z;
  o = vec4(k, k * scol);
}`;

/** A surface's grid from the resident particles: density and colour, and the nearest depth. */
export type ResGrid = { gw: number; gh: number; c: number; d: Float32Array; z: Float32Array | null };

export class ResField {
  failed = false;
  private prog: WebGLProgram | null = null;
  private U = new Map<string, WebGLUniformLocation | null>();
  private vao: WebGLVertexArrayObject | null = null;
  private tex: (WebGLTexture | null)[] = [null, null];
  private fbo: (WebGLFramebuffer | null)[] = [null, null];
  private pbo: WebGLBuffer | null = null;
  private fmt = 0;
  private gw = 0;
  private gh = 0;
  private sync: WebGLSync | null = null;
  private at: { gw: number; gh: number; c: number; z: boolean } | null = null;
  private shadeU = new Float32Array(RES_SHADES * 3);
  private outD = new Float32Array(0);
  private outZ = new Float32Array(0);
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
    for (let k = 0; k < 2; k++) {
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
    gl.bufferData(gl.PIXEL_PACK_BUFFER, gw * gh * 32, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.gw = gw;
    this.gh = gh;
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

  /** Splat n resident particles into a gw × gh grid of c px cells; read back by take(). */
  splat(tex: { S: WebGLTexture; C: WebGLTexture; A: WebGLTexture; G: WebGLTexture; side: number }, n: number, gw: number, gh: number, c: number, zOn: boolean, shade: ArrayLike<number>[], f: Record<string, number | number[]>) {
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
    for (let pass = 0; pass < (zOn ? 2 : 1); pass++) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[pass]);
      gl.clearColor(pass ? -1 : 0, pass ? -1 : 0, pass ? -1 : 0, pass ? -1 : 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.blendEquation(pass ? gl.MAX : gl.FUNC_ADD);
      gl.uniform1i(U('zPass'), pass);
      gl.drawArrays(gl.POINTS, 0, n);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
      gl.readPixels(0, 0, gw, gh, gl.RGBA, gl.FLOAT, pass * gw * gh * 16);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    }
    this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.at = { gw, gh, c, z: zOn };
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
    }
    const d = this.outD.subarray(0, N);
    const z = at.z ? this.outZ.subarray(0, N) : null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, d);
    if (z) gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, N * 4, z);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.drop();
    return { gw: at.gw, gh: at.gh, c: at.c, d, z };
  }
}

/** One resident batch: drawn straight from the simulation's textures. */
export type ResJob = {
  tex: { S: WebGLTexture; C: WebGLTexture; A: WebGLTexture; G: WebGLTexture; side: number };
  n: number;
  part: 0 | 1;
  kind: 0 | 1 | 2 | 3;
  /** Cells by shade: full, core and halo sprites (core and halo may repeat full). */
  full: HTMLCanvasElement[];
  core: HTMLCanvasElement[];
  halo: HTMLCanvasElement[];
  f: Record<string, number | number[]>;
};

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

export type Blend = 'over' | 'add' | 'multiply' | 'copy';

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
    const nU = gl.getProgramParameter(this.rprog, gl.ACTIVE_UNIFORMS) as number;
    for (let k = 0; k < nU; k++) {
      const info = gl.getActiveUniform(this.rprog, k)!;
      this.ru.set(info.name.replace(/\[0\]$/, ''), gl.getUniformLocation(this.rprog, info.name));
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
    gl.useProgram(this.rprog);
    gl.bindVertexArray(this.quadVao);
    const U = (k: string) => this.ru.get(k) ?? null;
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
    resUniforms(gl, U, j.f);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, j.n);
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
