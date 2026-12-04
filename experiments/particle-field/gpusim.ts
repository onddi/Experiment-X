// The particles' movement on the GPU. Each frame the CPU hands over every
// particle's place and speed (plus its home, depth and a few flags), one
// shader pass works out the same forces the CPU step does (flow, the finger,
// the music, waves, wells, shapes, gather, depth) and moves them, and the
// result comes back so every style can draw it as before. The CPU keeps the
// cheap per-particle bookkeeping (lifespans, births) and what happens after
// the move (edges, floors, obstacles), so nothing else has to change.

/** One frame of forces, in the CPU step's units (CSS px, per 60 fps tick). */
export type SimForces = {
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
  /** Resting particles (piles, sticking) stay put while the push on them is under this (0: never). */
  restHold: number;
  /** Flocking pushes are in B.xy. */
  swarm: boolean;
  /** B was filled this frame (flocking pushes, or a launched particle's own friction in B.z). */
  aux: boolean;
};

export const SIM_FLOWS: Record<string, number> = { curl: 0, tide: 1, waves: 2, vortex: 3, wind: 4, cells: 5, rise: 6, spiral: 7 };
export const SIM_WAVES: Record<string, number> = { shockwave: 0, ripple: 1, implode: 2, twist: 3, star: 4, sweep: 5 };
export const SIM_MAX_WAVES = 16;
export const SIM_MAX_WELLS = 8;
export const SIM_MAX_HANDS = 48;
export const SIM_MAX_PINCH = 8;
export const SIM_MAX_SWEEP = 8;
export const SIM_MAX_PULL = 8;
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
uniform float uRestHold;
vec2 placed(vec2 q){ vec2 d = q - uPl.xy; return uPl.xy + uPl.zw + vec2(d.x * uPlCS.x - d.y * uPlCS.y, d.x * uPlCS.y + d.y * uPlCS.x); }

uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(inout uint s){ s = pcg(s); return float(s >> 8u) / 16777216.; }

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
  return vec2(0.);
}

void main(){
  ivec2 ip = ivec2(gl_FragCoord.xy);
  vec4 S = texelFetch(uS, ip, 0);
  vec4 A = texelFetch(uA, ip, 0);
  if (abs(A.w - 2.) < .5) { o = S; return; } // waiting, fading out or held by the CPU this frame
  vec4 B = uAux == 1 ? texelFetch(uB, ip, 0) : vec4(0.);
  int i = ip.y * uSide + ip.x;
  int band = i - (i / 3) * 3;
  vec2 p = S.xy, v = S.zw;
  float pz = A.z;
  bool resting = A.w > 3.5;
  bool homed = (resting ? A.w - 4. : A.w) < .5;
  uint st = pcg(uint(i)) ^ (uFrame * 2654435761u);

  vec2 a = (vec2(rnd(st), rnd(st)) - .5) * uJit + uGrav;
  if (uFlow > 0.) {
    vec2 f = flowAt(p);
    if (uTick != 0.) { float c = cos(uTick), s = sin(uTick); f = vec2(f.x * c - f.y * s, f.x * s + f.y * c); }
    if (uFlowT != 2) a += (f * uFlow * .9 - v) * .06; else a += f * uFlow * .05;
  }
  if (uSwarm == 1) a += B.xy;
  vec2 c = uView * .5;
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
    if (kind == 1) a -= nn * f; else if (kind == 2) a += nn * f; else a += vec2(-nn.y - nn.x * .25, nn.x - nn.y * .25) * f;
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
  if (resting && uRestHold > 0. && dot(vec2(a.x, a.y - uGrav.y), vec2(a.x, a.y - uGrav.y)) < uRestHold) { o = vec4(p, 1e30, 0.); return; } // SIM_STAYED
  float dmp = uAux == 1 && B.z > 0. ? B.z : uDamp;
  v = (v + a * uDt) * pow(dmp, uDt);
  float zs = 1.;
  if (uDepth > 0.) { float base = .35 + pz; zs = uDepth <= 1. ? 1. + (base - 1.) * uDepth : pow(base, uDepth); }
  p += v * uSpeed * zs * uDt;
  o = vec4(p, v);
}`;

export class GpuSim {
  /** True once the device has shown it can't do this (no float targets, a software renderer). */
  failed = false;
  /** Run even on a software renderer (testing). */
  force = false;
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private quad: WebGLVertexArrayObject | null = null;
  private u = new Map<string, WebGLUniformLocation | null>();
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
  // The result is copied into this buffer on the GPU and fetched later, so
  // the CPU doesn't wait for the GPU to finish what it's already busy with.
  private pbo: WebGLBuffer | null = null;
  private sync: WebGLSync | null = null;
  private outLen = 0;

  private init() {
    if (this.gl || this.failed) return !!this.gl;
    try {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 1;
      const gl = cv.getContext('webgl2', { antialias: false, depth: false, stencil: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      if (!gl || !gl.getExtension('EXT_color_buffer_float')) throw new Error('no float targets');
      // A software renderer runs shaders on the CPU, far slower than the JS step.
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const who = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      if (!this.force && /swiftshader|llvmpipe|softpipe|software|basic render/i.test(who)) throw new Error('software renderer: ' + who);
      const sh = (type: number, src: string) => {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
        return s;
      };
      const pr = gl.createProgram()!;
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
      gl.bindAttribLocation(pr, 0, 'p');
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr) ?? 'link');
      const nU = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS) as number;
      for (let k = 0; k < nU; k++) {
        const info = gl.getActiveUniform(pr, k)!;
        this.u.set(info.name, gl.getUniformLocation(pr, info.name));
      }
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      cv.addEventListener('webglcontextlost', () => {
        this.gl = null;
        this.failed = true;
      });
      this.gl = gl;
      this.prog = pr;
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
    const mk = () => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, s, s);
      return t;
    };
    this.texS = mk();
    this.texA = mk();
    this.texB = mk();
    this.texO = mk();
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
    if (!this.pbo) this.pbo = gl.createBuffer();
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.bufferData(gl.PIXEL_PACK_BUFFER, s * s * 16, gl.STREAM_READ);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    return true;
  }

  /**
   * Start moving n particles one step (from S, A and B). The result is
   * fetched with take(), ideally a frame later when the GPU has long finished.
   */
  send(n: number, F: SimForces) {
    if (n <= 0 || !this.reserve(n)) return false;
    this.drop();
    const gl = this.gl!;
    const side = this.side;
    const rows = Math.ceil(n / side);
    const len = rows * side * 4;
    const up = (t: WebGLTexture, a: Float32Array, unit: number) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, side, rows, gl.RGBA, gl.FLOAT, a.subarray(0, len));
    };
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    up(this.texS!, this.S, 0);
    up(this.texA!, this.A, 1);
    if (F.aux) up(this.texB!, this.B, 2);
    else {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.texB);
    }
    gl.useProgram(this.prog);
    const U = (k: string) => this.u.get(k) ?? null;
    gl.uniform1i(U('uS'), 0);
    gl.uniform1i(U('uA'), 1);
    gl.uniform1i(U('uB'), 2);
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
    gl.uniform1f(U('uRestHold'), F.restHold);
    gl.uniform1i(U('uAux'), F.aux ? 1 : 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, side, rows);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.quad);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo);
    gl.readPixels(0, 0, side, rows, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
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
}
