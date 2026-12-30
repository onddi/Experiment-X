// The Fluid flow on the GPU: fluid.ts's solver (stir, drags, beat swirls,
// vorticity confinement, self-advection, a pressure solve) run as shader
// passes on a grid about five times finer, in the particle simulation's own
// context. The particles read its velocity texture directly, and push back:
// each one adds its speed to its cell, and the fluid there is drawn towards
// the particles' average speed, so a crowd thrown by the finger or the beat
// sets the fluid moving too.

import { random } from './rng.ts';
import type { FluidIn } from './fluid.ts';

/** The particles to push with: place and speed (and their flags, resident only) in textures of `side` × `side`; C their palette place (for ink). */
export type FluidParts = { S: WebGLTexture; G: WebGLTexture | null; C?: WebGLTexture | null; n: number; side: number };
/**
 * Ink and heat (Flow › Fluid): the particles leave their colour in the water
 * (amt), it's carried by the flow and clears over `fade` (0..1, longer
 * higher); rise lifts the water where the ink (its warmth) is, so it climbs
 * in plumes. pal: the palette's colours (r, g, b 0..1 each).
 */
export type FluidInk = { amt: number; fade: number; rise: number; pal: number[] };
const PAL_MAX = 16;

const VS = `#version 300 es
in vec2 p;
void main(){ gl_Position = vec4(p, 0., 1.); }`;

const HEAD = `#version 300 es
precision highp float;
precision highp int;
out vec4 o;
uniform ivec2 uN;
uniform int uWrap;
ivec2 cl(ivec2 c){ return uWrap == 1 ? ((c % uN) + uN) % uN : clamp(c, ivec2(0), uN - 1); }
vec4 at(sampler2D t, ivec2 c){ return texelFetch(t, cl(c), 0); }
vec2 lerp2(sampler2D t, vec2 g){
  vec2 f = floor(g), s = g - f; ivec2 i = ivec2(f);
  vec2 a = at(t, i).xy, b = at(t, i + ivec2(1, 0)).xy, c = at(t, i + ivec2(0, 1)).xy, d = at(t, i + ivec2(1, 1)).xy;
  return (a + (b - a) * s.x) * (1. - s.y) + (c + (d - c) * s.x) * s.y;
}
`;

// Stir, the finger and hands, the beat's swirls and the particles' push.
const FORCE_FS = HEAD + `
uniform sampler2D uVel, uPush, uInk;
uniform float uRise;
uniform float uCell, uTT, uSt, uPushK;
uniform vec4 uK;
uniform vec4 uPtr[4]; uniform float uPtrR[4]; uniform int uNPtr;
uniform vec4 uKick[2]; uniform int uNKick;
void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec2 v = texelFetch(uVel, ip, 0).xy;
  vec2 q = (vec2(ip) + .5) * uCell;
  float c1 = cos(uK.x * q.x + uK.y * q.y + uTT);
  float c2 = .9 * cos(uK.z * q.x - uK.w * q.y - uTT * .7 + 1.3);
  float gx = c1 * uK.x + c2 * uK.z, gy = c1 * uK.y - c2 * uK.w;
  float s = length(uK.xy) + 1e-9;
  v += vec2(gy, -gx) / s * uSt;
  vec2 g = vec2(ip);
  for (int k = 0; k < 4; k++) {
    if (k >= uNPtr) break;
    vec2 d = g - uPtr[k].xy;
    if (uWrap == 1) d -= vec2(uN) * round(d / vec2(uN));
    float e = exp(-dot(d, d) / (uPtrR[k] * uPtrR[k]));
    if (e > .01) v += uPtr[k].zw * e;
  }
  for (int k = 0; k < 2; k++) {
    if (k >= uNKick) break;
    vec2 d = g - uKick[k].xy;
    float r = uKick[k].z;
    if (abs(d.x) > r * 2. || abs(d.y) > r * 2.) continue;
    float e = exp(-dot(d, d) / (r * r));
    v += vec2(-d.y, d.x) / r * uKick[k].w * e;
  }
  // Heat rises: warm water (where the ink is) lifts, up the screen.
  if (uRise > 0.) v.y -= uRise * min(2., texelFetch(uInk, ip, 0).a);
  if (uPushK > 0.) {
    vec4 P = texelFetch(uPush, ip, 0);
    if (P.z > .01) v += (P.xy / P.z - v) * min(1., P.z * uPushK);
  }
  o = vec4(v, 0., 0.);
}`;

const CURL_FS = HEAD + `
uniform sampler2D uVel;
void main(){
  ivec2 i = ivec2(gl_FragCoord.xy);
  o = vec4((at(uVel, i + ivec2(1, 0)).y - at(uVel, i - ivec2(1, 0)).y - at(uVel, i + ivec2(0, 1)).x + at(uVel, i - ivec2(0, 1)).x) * .5, 0., 0., 0.);
}`;

// Vorticity confinement: feeds the small swirls the grid would smear out.
const CONFINE_FS = HEAD + `
uniform sampler2D uVel, uCurl;
uniform float uEps;
void main(){
  ivec2 i = ivec2(gl_FragCoord.xy);
  vec2 v = texelFetch(uVel, i, 0).xy;
  if (i.x > 0 && i.y > 0 && i.x < uN.x - 1 && i.y < uN.y - 1) {
    float nx = (abs(texelFetch(uCurl, i + ivec2(1, 0), 0).x) - abs(texelFetch(uCurl, i - ivec2(1, 0), 0).x)) * .5;
    float ny = (abs(texelFetch(uCurl, i + ivec2(0, 1), 0).x) - abs(texelFetch(uCurl, i - ivec2(0, 1), 0).x)) * .5;
    float l = length(vec2(nx, ny)) + 1e-5, cu = texelFetch(uCurl, i, 0).x;
    v += vec2(ny, -nx) / l * cu * uEps;
  }
  o = vec4(v, 0., 0.);
}`;

// Carried along by itself; then no flow through the walls (when walled).
const ADVECT_FS = HEAD + `
uniform sampler2D uVel;
uniform float uBack;
void main(){
  ivec2 i = ivec2(gl_FragCoord.xy);
  vec2 v = lerp2(uVel, vec2(i) - texelFetch(uVel, i, 0).xy * uBack);
  if (uWrap == 0) {
    if (i.x == 0 || i.x == uN.x - 1) v.x = 0.;
    if (i.y == 0 || i.y == uN.y - 1) v.y = 0.;
  }
  o = vec4(v, 0., 0.);
}`;

const DIV_FS = HEAD + `
uniform sampler2D uVel;
void main(){
  ivec2 i = ivec2(gl_FragCoord.xy);
  o = vec4(-.5 * (at(uVel, i + ivec2(1, 0)).x - at(uVel, i - ivec2(1, 0)).x + at(uVel, i + ivec2(0, 1)).y - at(uVel, i - ivec2(0, 1)).y), 0., 0., 0.);
}`;

const JACOBI_FS = HEAD + `
uniform sampler2D uP, uDiv;
void main(){
  ivec2 i = ivec2(gl_FragCoord.xy);
  o = vec4((texelFetch(uDiv, i, 0).x + at(uP, i - ivec2(1, 0)).x + at(uP, i + ivec2(1, 0)).x + at(uP, i - ivec2(0, 1)).x + at(uP, i + ivec2(0, 1)).x) * .25, 0., 0., 0.);
}`;

// What flows into a cell flows out; and a little viscosity, so a push dies away.
const GRAD_FS = HEAD + `
uniform sampler2D uVel, uP;
uniform float uKeep;
void main(){
  ivec2 i = ivec2(gl_FragCoord.xy);
  vec2 v = texelFetch(uVel, i, 0).xy;
  v -= .5 * vec2(at(uP, i + ivec2(1, 0)).x - at(uP, i - ivec2(1, 0)).x, at(uP, i + ivec2(0, 1)).x - at(uP, i - ivec2(0, 1)).x);
  o = vec4(v * uKeep, 0., 0.);
}`;

// The push: each particle lands as a point on its cell, adding its speed and a count.
const PUSH_VS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uS, uG;
uniform int uSide, uHasG;
uniform ivec2 uN;
uniform float uCell;
out vec3 vV;
void main(){
  int i = gl_VertexID;
  ivec2 ip = ivec2(i % uSide, i / uSide);
  vec4 S = texelFetch(uS, ip, 0);
  gl_PointSize = 1.;
  vV = vec3(S.zw, 1.);
  bool dead = uHasG == 1 && texelFetch(uG, ip, 0).z > .5;
  vec2 c = floor(S.xy / uCell) + .5;
  if (dead || S.z > 1e20 || c.x < 0. || c.y < 0. || c.x >= float(uN.x) || c.y >= float(uN.y)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  gl_Position = vec4(c / vec2(uN) * 2. - 1., 0., 1.);
}`;
const PUSH_FS = `#version 300 es
precision highp float;
in vec3 vV;
out vec4 o;
void main(){ o = vec4(vV, 0.); }`;

// Ink: each particle lands as a point on its cell with its palette colour.
const INK_VS = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uS, uG, uC;
uniform int uSide, uHasG, uHasC, uNPal;
uniform ivec2 uN;
uniform float uCell;
uniform vec3 uPal[${PAL_MAX}];
out vec3 vC;
void main(){
  int i = gl_VertexID;
  ivec2 ip = ivec2(i % uSide, i / uSide);
  vec4 S = texelFetch(uS, ip, 0);
  gl_PointSize = 1.;
  float u = uHasC == 1 ? clamp(texelFetch(uC, ip, 0).z, 0., 1.) : fract(float(i) * .618034);
  float f = u * float(uNPal - 1);
  int a = int(f);
  vC = mix(uPal[a], uPal[min(uNPal - 1, a + 1)], f - float(a));
  bool dead = uHasG == 1 && texelFetch(uG, ip, 0).z > .5;
  vec2 c = floor(S.xy / uCell) + .5;
  if (dead || S.z > 1e20 || c.x < 0. || c.y < 0. || c.x >= float(uN.x) || c.y >= float(uN.y)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  gl_Position = vec4(c / vec2(uN) * 2. - 1., 0., 1.);
}`;
const INK_FS = `#version 300 es
precision highp float;
in vec3 vC;
out vec4 o;
void main(){ o = vec4(vC, 1.); }`;
// The ink carried by the flow (back along it, smoothly), fading, plus this frame's.
const INK_ADV_FS = HEAD + `
uniform sampler2D uVel, uInk, uAdd;
uniform float uBack, uKeep, uAmt;
vec4 lerp4(sampler2D t, vec2 g){
  vec2 f = floor(g), s = g - f; ivec2 i = ivec2(f);
  return mix(mix(at(t, i), at(t, i + ivec2(1, 0)), s.x), mix(at(t, i + ivec2(0, 1)), at(t, i + ivec2(1, 1)), s.x), s.y);
}
void main(){
  ivec2 i = ivec2(gl_FragCoord.xy);
  vec4 c = lerp4(uInk, vec2(i) - texelFetch(uVel, i, 0).xy * uBack) * uKeep;
  vec4 A = texelFetch(uAdd, i, 0);
  // At most one coat a frame, whatever the crowd: a cell's colour is its particles' average.
  if (A.a > 0.) c += vec4(A.rgb / A.a, 1.) * uAmt * min(1., A.a * .5);
  o = min(c, vec4(4.));
}`;

type Prog = { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> };
type Target = { t: WebGLTexture; f: WebGLFramebuffer };

const ITER = 30;

export class FluidGL {
  W = 0;
  H = 0;
  cell = 4;
  private gl: WebGL2RenderingContext;
  private progs: Record<string, Prog> | null = null;
  private failed = false;
  private vel: Target[] = [];
  private pr: Target[] = [];
  private curl: Target | null = null;
  private div: Target | null = null;
  private push: Target | null = null;
  // Ink: two grids taking turns (RGBA half floats, filterable to draw), and this frame's drops.
  private ink: Target[] = [];
  private inkAdd: Target | null = null;
  private inkCur = 0;
  /** Ink was laid this step (draw it: inkTex). */
  inkOn = false;
  private pushFmt = 0;
  private cur = 0;
  private quad: WebGLVertexArrayObject | null = null;
  private none: WebGLVertexArrayObject | null = null;
  private wrap = false;
  /** Bumped each step. */
  gen = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
  }

  private init() {
    if (this.progs) return true;
    if (this.failed) return false;
    const gl = this.gl;
    if (!gl.getExtension('EXT_color_buffer_float')) return !(this.failed = true);
    this.pushFmt = gl.getExtension('EXT_float_blend') ? gl.RGBA32F : gl.RGBA16F;
    const sh = (type: number, src: string) => {
      const o = gl.createShader(type)!;
      gl.shaderSource(o, src);
      gl.compileShader(o);
      return o;
    };
    const P: Record<string, Prog> = {};
    const all: [string, string, string][] = [
      ['force', VS, FORCE_FS],
      ['curl', VS, CURL_FS],
      ['confine', VS, CONFINE_FS],
      ['advect', VS, ADVECT_FS],
      ['div', VS, DIV_FS],
      ['jacobi', VS, JACOBI_FS],
      ['grad', VS, GRAD_FS],
      ['push', PUSH_VS, PUSH_FS],
      ['ink', INK_VS, INK_FS],
      ['inkAdv', VS, INK_ADV_FS],
    ];
    for (const [k, vs, fs] of all) {
      const p = gl.createProgram()!;
      gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(p, 0, 'p');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return !(this.failed = true);
      const u = new Map<string, WebGLUniformLocation | null>();
      const nU = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
      for (let q = 0; q < nU; q++) {
        const nm = gl.getActiveUniform(p, q)!.name;
        u.set(nm, gl.getUniformLocation(p, nm));
      }
      P[k] = { p, u };
    }
    this.quad = gl.createVertexArray();
    gl.bindVertexArray(this.quad);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.none = gl.createVertexArray();
    this.progs = P;
    return true;
  }

  private target(fmt: number, W: number, H: number): Target {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, W, H);
    const f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { t, f };
  }

  private size(w: number, h: number) {
    // About 60k cells, whatever the screen (fluid.ts keeps about 12k).
    const c = Math.max(3, Math.sqrt((w * h) / 60000));
    const W = Math.max(8, Math.ceil(w / c));
    const H = Math.max(8, Math.ceil(h / c));
    if (W === this.W && H === this.H && this.vel.length) {
      this.cell = c;
      return;
    }
    const gl = this.gl;
    for (const T of [...this.vel, ...this.pr, ...this.ink, this.curl, this.div, this.push, this.inkAdd]) if (T) (gl.deleteTexture(T.t), gl.deleteFramebuffer(T.f));
    this.ink = [];
    this.inkAdd = null;
    this.W = W;
    this.H = H;
    this.cell = c;
    this.vel = [this.target(gl.RG32F, W, H), this.target(gl.RG32F, W, H)];
    this.pr = [this.target(gl.R32F, W, H), this.target(gl.R32F, W, H)];
    this.curl = this.target(gl.R32F, W, H);
    this.div = this.target(gl.R32F, W, H);
    this.push = this.target(this.pushFmt, W, H);
    this.cur = 0;
  }

  /** The ink (premultiplied colour, a: how much), cells of `cell` px, rows top-down; null before any. */
  get inkTex() {
    return this.inkOn ? this.ink[this.inkCur]?.t ?? null : null;
  }

  /** Still water again (a replayed take): every grid cleared. */
  reset() {
    const gl = this.gl;
    for (const T of [...this.vel, ...this.pr, ...this.ink, this.curl, this.div]) {
      if (!T) continue;
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.f);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** The velocity texture (RG, flow units, cells of `cell` px), for the particles to read. */
  get tex() {
    return this.vel[this.cur]?.t ?? null;
  }

  /**
   * One step. P as Fluid.step takes it; parts and push: the particles that
   * push back and how hard (0: they only ride it). Leaves the context as the
   * caller's restore expects: blending off, the quad's buffers unbound.
   */
  step(P: FluidIn, parts: FluidParts | null, push: number, ink: FluidInk | null = null) {
    if (!this.init()) return false;
    const gl = this.gl;
    this.size(P.w, P.h);
    this.wrap = P.wrap;
    const { W, H, cell } = this;
    const dt = Math.min(3, P.dt);
    const Pg = this.progs!;
    const use = (k: string) => {
      const p = Pg[k];
      gl.useProgram(p.p);
      const U = (q: string) => p.u.get(q) ?? null;
      gl.uniform2i(U('uN'), W, H);
      gl.uniform1i(U('uWrap'), this.wrap ? 1 : 0);
      return U;
    };
    const bind = (unit: number, t: WebGLTexture) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
    };
    const pass = (T: Target) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.f);
      gl.viewport(0, 0, W, H);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    gl.disable(gl.BLEND);
    // The particles' push, added up per cell.
    const pushK = parts && push > 0 ? push * 0.15 : 0;
    if (pushK > 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.push!.f);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const U = use('push');
      bind(0, parts!.S);
      gl.uniform1i(U('uS'), 0);
      if (parts!.G) bind(1, parts!.G);
      gl.uniform1i(U('uG'), 1);
      gl.uniform1i(U('uHasG'), parts!.G ? 1 : 0);
      gl.uniform1i(U('uSide'), parts!.side);
      gl.uniform1f(U('uCell'), cell);
      gl.bindVertexArray(this.none);
      gl.drawArrays(gl.POINTS, 0, parts!.n);
      gl.disable(gl.BLEND);
    }
    // Ink: this frame's drops, each particle its colour on its cell.
    const inkOn = !!ink && !!parts && (ink.amt > 0 || ink.rise > 0);
    if (inkOn) {
      if (!this.ink.length) {
        this.ink = [this.target(gl.RGBA16F, W, H), this.target(gl.RGBA16F, W, H)];
        this.inkAdd = this.target(this.pushFmt, W, H);
        this.inkCur = 0;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.inkAdd!.f);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      const U = use('ink');
      bind(0, parts!.S);
      gl.uniform1i(U('uS'), 0);
      if (parts!.G) bind(1, parts!.G);
      gl.uniform1i(U('uG'), 1);
      gl.uniform1i(U('uHasG'), parts!.G ? 1 : 0);
      if (parts!.C) bind(2, parts!.C);
      gl.uniform1i(U('uC'), 2);
      gl.uniform1i(U('uHasC'), parts!.C ? 1 : 0);
      gl.uniform1i(U('uSide'), parts!.side);
      gl.uniform1f(U('uCell'), cell);
      const np = Math.max(1, Math.min(PAL_MAX, (ink!.pal.length / 3) | 0));
      const pal = new Float32Array(PAL_MAX * 3);
      pal.set(ink!.pal.slice(0, np * 3));
      if (!ink!.pal.length) pal.fill(1, 0, 3);
      gl.uniform3fv(U('uPal[0]'), pal);
      gl.uniform1i(U('uNPal'), np);
      gl.bindVertexArray(this.none);
      gl.drawArrays(gl.POINTS, 0, parts!.n);
      gl.disable(gl.BLEND);
    }
    this.inkOn = inkOn;
    gl.bindVertexArray(this.quad);
    const a = this.cur;
    const b = 1 - a;
    // Forces: into b.
    let U = use('force');
    bind(0, this.vel[a].t);
    bind(1, this.push!.t);
    gl.uniform1i(U('uVel'), 0);
    gl.uniform1i(U('uPush'), 1);
    gl.uniform1f(U('uCell'), cell);
    gl.uniform1f(U('uTT'), P.t * P.stir);
    gl.uniform1f(U('uSt'), 0.012 * dt);
    gl.uniform4f(U('uK'), P.k[0], P.k[1], P.k[2], P.k[3]);
    gl.uniform1f(U('uPushK'), pushK);
    bind(2, inkOn ? this.ink[this.inkCur].t : this.push!.t);
    gl.uniform1i(U('uInk'), 2);
    gl.uniform1f(U('uRise'), inkOn ? ink!.rise * 0.08 * dt : 0);
    const ptr = new Float32Array(16);
    const ptrR = new Float32Array(4);
    let nP = 0;
    for (const F of P.ptr) {
      if (nP >= 4 || (!F.dx && !F.dy)) continue;
      const k = 0.35 * (F.k ?? 1);
      ptr.set([F.x / cell - 0.5, F.y / cell - 0.5, F.dx * k, F.dy * k], nP * 4);
      ptrR[nP++] = Math.max(cell * 2, F.r) / cell;
    }
    gl.uniform4fv(U('uPtr[0]'), ptr);
    gl.uniform1fv(U('uPtrR[0]'), ptrR);
    gl.uniform1i(U('uNPtr'), nP);
    const kick = new Float32Array(8);
    if (P.kick > 0)
      for (let q = 0; q < 2; q++) kick.set([random() * W, random() * H, Math.max(3, Math.min(W, H) * 0.12), (q ? -1 : 1) * P.kick * 2.5], q * 4);
    gl.uniform4fv(U('uKick[0]'), kick);
    gl.uniform1i(U('uNKick'), P.kick > 0 ? 2 : 0);
    pass(this.vel[b]);
    // Confinement: curl of b, then b into a.
    U = use('curl');
    bind(0, this.vel[b].t);
    gl.uniform1i(U('uVel'), 0);
    pass(this.curl!);
    U = use('confine');
    bind(0, this.vel[b].t);
    bind(1, this.curl!.t);
    gl.uniform1i(U('uVel'), 0);
    gl.uniform1i(U('uCurl'), 1);
    gl.uniform1f(U('uEps'), 0.25 * dt);
    pass(this.vel[a]);
    // Advection: a into b (in cells a frame: px a frame / cell).
    U = use('advect');
    bind(0, this.vel[a].t);
    gl.uniform1i(U('uVel'), 0);
    gl.uniform1f(U('uBack'), dt / cell);
    pass(this.vel[b]);
    // The pressure solve, from b.
    U = use('div');
    bind(0, this.vel[b].t);
    gl.uniform1i(U('uVel'), 0);
    pass(this.div!);
    for (const T of this.pr) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, T.f);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    U = use('jacobi');
    bind(1, this.div!.t);
    gl.uniform1i(U('uP'), 0);
    gl.uniform1i(U('uDiv'), 1);
    let pc = 0;
    for (let k = 0; k < ITER; k++) {
      bind(0, this.pr[pc].t);
      pass(this.pr[1 - pc]);
      pc = 1 - pc;
    }
    U = use('grad');
    bind(0, this.vel[b].t);
    bind(1, this.pr[pc].t);
    gl.uniform1i(U('uVel'), 0);
    gl.uniform1i(U('uP'), 1);
    gl.uniform1f(U('uKeep'), Math.pow(0.992, dt));
    pass(this.vel[a]);
    if (inkOn) {
      // The ink rides the new flow.
      U = use('inkAdv');
      bind(0, this.vel[a].t);
      bind(1, this.ink[this.inkCur].t);
      bind(2, this.inkAdd!.t);
      gl.uniform1i(U('uVel'), 0);
      gl.uniform1i(U('uInk'), 1);
      gl.uniform1i(U('uAdd'), 2);
      gl.uniform1f(U('uBack'), dt / cell);
      // Fade 0: about half a second; 1: about twenty.
      const life = 0.5 * Math.pow(40, ink!.fade);
      gl.uniform1f(U('uKeep'), Math.exp(-dt / 60 / life));
      gl.uniform1f(U('uAmt'), (0.02 + 0.08 * Math.max(ink!.amt, ink!.rise * 0.5)) * dt);
      this.inkCur = 1 - this.inkCur;
      pass(this.ink[this.inkCur]);
    }
    gl.bindVertexArray(null);
    this.cur = a;
    this.gen++;
    return true;
  }
}
