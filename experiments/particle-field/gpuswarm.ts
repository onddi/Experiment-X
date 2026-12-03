// GPU swarm: hundreds of thousands to a million extra particles, moved and
// drawn entirely on the GPU. Their places and speeds live in two float
// textures that a shader steps each frame (ping-pong), with the same forces
// the CPU particles feel from the scene: the flow (every flow type), speed,
// friction and shake, wind and gravity, the finger, the music's kicks and
// swirls, waves and wells, and the screen edges. They never come back to the
// CPU; a second shader draws them as points straight from the texture.
// Shapes, obstacles, collisions and flocking stay with the CPU particles, so
// the swarm is an extra layer that thickens a scene rather than replacing it.

export const FLOW_IDS: Record<string, number> = { curl: 0, tide: 1, waves: 2, vortex: 3, wind: 4, cells: 5, rise: 6, spiral: 7 };

/** One frame of the scene's forces (CSS px, the CPU step's units). */
export type SwarmForces = {
  w: number;
  h: number;
  dt: number;
  /** Flow: type id (FLOW_IDS), strength, the scale, time × flow speed, the wave numbers and the clock-hand turn. */
  flowType: number;
  flow: number;
  flowScale: number;
  tt: number;
  fk: [number, number, number, number];
  tick: number;
  speed: number;
  damp: number;
  jitter: number;
  windX: number;
  windY: number;
  /** Gravity plus sway, already scaled as the CPU adds them. */
  gravX: number;
  gravY: number;
  /** The music: an outward shove (kick), a turn (swirl), a pull in (tension). */
  kick: number;
  swirl: number;
  tension: number;
  /** The finger: x, y, radius, force, mode (0 off, 1 repel, 2 attract, 3 vortex). */
  ptr: [number, number, number, number, number];
  /** Up to 8 rings: x, y, radius, then width, strength (life × force), kind (0 push, 1 ripple, 2 implode, 3 twist), dir. */
  waves: number[];
  /** Up to 4 wells: x, y, kind (1 attract, 2 repel, 3 vortex), then force and reach (shared). */
  wells: number[];
  wellF: number;
  wellReach: number;
  /** 0 wrap, 1 bounce, 2 come back in at a random edge. */
  edges: number;
  /** Share that starts over somewhere new this step (Keep fresh), so flows can't pull them all into a few lines. */
  renew: number;
};

export type SwarmLook = {
  /** Point size (CSS px) and how much each one shows. */
  size: number;
  alpha: number;
  /** Add light (glow on dark) or lay on top. */
  add: boolean;
  /** The palette (0..255) the particles pick their colour from. */
  pal: readonly (readonly number[])[];
  /** 0: each its own palette colour, 1: by speed. */
  colorBy: number;
};

const VS_QUAD = `#version 300 es
in vec2 p; out vec2 vUv;
void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FS_STEP = `#version 300 es
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 o;
uniform sampler2D uS;
uniform vec2 uView;
uniform float uDt, uT, uRenew;
uniform uint uFrame;
uniform int uFlowT, uEdges;
uniform float uFlow, uFScale, uTT, uTick, uSpeed, uDamp, uJit;
uniform vec4 uFk;
uniform vec2 uWind, uGrav;
uniform float uKick, uSwirl, uTension;
uniform vec4 uPtr; uniform int uPtrMode;
uniform vec4 uWv[8]; uniform vec4 uWv2[8]; uniform int uNWv;
uniform vec3 uWl[4]; uniform int uNWl; uniform float uWellF, uWellR;
// PCG integer hash: no stripes, unlike sin() hashes on whole-pixel inputs.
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
  vec4 S = texture(uS, vUv);
  vec2 p = S.xy, v = S.zw;
  vec2 id = gl_FragCoord.xy;
  uint st = pcg(uint(id.x) + uint(id.y) * 8192u) ^ (uFrame * 2654435761u);
  float rn = rnd(st), rn2 = rnd(st);
  vec2 a = (vec2(rn, rn2) - .5) * uJit + uGrav + uWind;
  if (uFlow > 0.) {
    vec2 f = flowAt(p);
    if (uTick != 0.) { float c = cos(uTick), s = sin(uTick); f = vec2(f.x * c - f.y * s, f.x * s + f.y * c); }
    if (uFlowT != 2) a += (f * uFlow * .9 - v) * .06; else a += f * uFlow * .05;
  }
  vec2 c = uView * .5, dc = p - c; float dcl = length(dc) + 1.; vec2 uc = dc / dcl;
  float mn = min(uView.x, uView.y);
  if (uKick != 0.) a += uc * uKick * min(1., dcl / (mn * .5));
  if (uSwirl != 0.) a += vec2(-uc.y, uc.x) * uSwirl * min(1., dcl / (mn * .4));
  if (uTension > 0.) a += (c - p) * .0009 * uTension + (vec2(rn2, rn) - .5) * .5 * uTension;
  if (uPtrMode > 0) {
    vec2 d = p - uPtr.xy; float dl = length(d) + .001;
    if (dl < uPtr.z) {
      float f = (1. - dl / uPtr.z) * uPtr.w; vec2 nn = d / dl;
      if (uPtrMode == 1) a += nn * f;
      else if (uPtrMode == 2) a -= nn * f * .6;
      else a += vec2(-nn.y - nn.x * .25, nn.x - nn.y * .25) * f;
    }
  }
  for (int k = 0; k < 4; k++) {
    if (k >= uNWl) break;
    vec2 d = p - uWl[k].xy; float dl = length(d) + .001;
    if (dl > uWellR * 3.) continue;
    float f = uWellF * exp(-dl / uWellR) * min(1., dl / 18.); vec2 nn = d / dl;
    int kind = int(uWl[k].z);
    if (kind == 1) a -= nn * f; else if (kind == 2) a += nn * f; else a += vec2(-nn.y - nn.x * .25, nn.x - nn.y * .25) * f;
  }
  for (int k = 0; k < 8; k++) {
    if (k >= uNWv) break;
    vec4 W = uWv[k], W2 = uWv2[k];
    vec2 d = p - W.xy; float dl = length(d) + .001, off = dl - W.z;
    if (abs(off) >= W.w) continue;
    vec2 nn = d / dl; float edge = 1. - abs(off) / W.w;
    int kind = int(W2.y);
    if (kind == 3) { a += vec2(-nn.y, nn.x) * edge * W2.x * 1.6 * W2.z; continue; }
    float f = kind == 1 ? sin(off / W.w * 3.14159) * .9 : kind == 2 ? -edge * 1.4 : edge * 2.2;
    a += nn * f * W2.x;
  }
  float dt = uDt;
  v = (v + a * dt) * pow(uDamp, dt);
  p += v * uSpeed * dt;
  if (p.x < 0. || p.x >= uView.x || p.y < 0. || p.y >= uView.y) {
    if (uEdges == 1) {
      if (p.x < 0. || p.x >= uView.x) v.x = -v.x;
      if (p.y < 0. || p.y >= uView.y) v.y = -v.y;
      p = clamp(p, vec2(0.), uView - .5);
    } else if (uEdges == 2) {
      float e = rnd(st) * 4., q = rnd(st);
      p = e < 1. ? vec2(q * uView.x, 1.) : e < 2. ? vec2(q * uView.x, uView.y - 1.) : e < 3. ? vec2(1., q * uView.y) : vec2(uView.x - 1., q * uView.y);
      v = vec2(0.);
    } else p = mod(p, uView);
  }
  if (rnd(st) < uRenew) { p = vec2(rnd(st), rnd(st)) * uView; v = vec2(0.); }
  o = vec4(p, v);
}`;

const VS_PTS = `#version 300 es
precision highp float;
uniform sampler2D uS, uPal;
uniform int uSide, uNPal, uColorBy;
uniform vec2 uView;
uniform float uSize, uDpr;
out vec3 vCol;
uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float hash(int i, uint salt){ return float(pcg(uint(i) ^ salt) >> 8u) / 16777216.; }
void main(){
  int i = gl_VertexID;
  vec4 S = texelFetch(uS, ivec2(i % uSide, i / uSide), 0);
  vec2 q = S.xy / uView * 2. - 1.;
  gl_Position = vec4(q.x, -q.y, 0., 1.);
  gl_PointSize = max(1., uSize * uDpr * (.6 + .8 * hash(i, 0x9e3779b9u)));
  float f = uColorBy == 1 ? clamp(length(S.zw) * .4, 0., 1.) : hash(i, 0u);
  vCol = texelFetch(uPal, ivec2(min(uNPal - 1, int(f * float(uNPal))), 0), 0).rgb;
}`;

const FS_PTS = `#version 300 es
precision highp float;
in vec3 vCol; out vec4 o;
uniform float uAlpha;
void main(){
  vec2 d = gl_PointCoord - .5;
  float a = smoothstep(.5, .15, length(d)) * uAlpha;
  o = vec4(vCol * a, a);
}`;

export class GpuSwarm {
  readonly canvas = document.createElement('canvas');
  private gl: WebGL2RenderingContext | null = null;
  private stepP: WebGLProgram | null = null;
  private drawP: WebGLProgram | null = null;
  private quad: WebGLVertexArrayObject | null = null;
  private pts: WebGLVertexArrayObject | null = null;
  private tex: WebGLTexture[] = [];
  private fbo: WebGLFramebuffer[] = [];
  private palT: WebGLTexture | null = null;
  private palFor: unknown = null;
  private cur = 0;
  private side = 0;
  private u = new Map<string, WebGLUniformLocation | null>();
  private seed = 0;
  private lastW = 0;
  private lastH = 0;
  /** Set when the GPU can't (no WebGL2, or no float targets). */
  failed = false;
  count = 0;

  private init() {
    if (this.gl || this.failed) return !!this.gl;
    const gl = this.canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false });
    if (!gl || !gl.getExtension('EXT_color_buffer_float')) {
      this.failed = true;
      return false;
    }
    const prog = (vs: string, fs: string) => {
      const p = gl.createProgram()!;
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
        const s = gl.createShader(type)!;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('gpuswarm', gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.bindAttribLocation(p, 0, 'p');
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
        console.warn('gpuswarm', gl.getProgramInfoLog(p));
        return null;
      }
      for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) {
        const info = gl.getActiveUniform(p, i)!;
        this.u.set((vs === VS_QUAD ? 'step.' : 'draw.') + info.name, gl.getUniformLocation(p, info.name));
      }
      return p;
    };
    this.stepP = prog(VS_QUAD, FS_STEP);
    this.drawP = prog(VS_PTS, FS_PTS);
    if (!this.stepP || !this.drawP) {
      this.failed = true;
      return false;
    }
    this.quad = gl.createVertexArray();
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    // Points need no attributes: each finds itself by gl_VertexID.
    this.pts = gl.createVertexArray();
    gl.bindVertexArray(null);
    this.palT = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.palT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.canvas.addEventListener('webglcontextlost', () => {
      this.gl = null;
      this.failed = true;
    });
    this.gl = gl;
    return true;
  }

  /** Make (or remake) room for count particles, scattered over w × h. */
  private alloc(count: number, w: number, h: number) {
    const gl = this.gl!;
    const side = Math.max(1, Math.ceil(Math.sqrt(count)));
    for (const t of this.tex) gl.deleteTexture(t);
    for (const f of this.fbo) gl.deleteFramebuffer(f);
    this.tex = [];
    this.fbo = [];
    const data = new Float32Array(side * side * 4);
    for (let i = 0; i < side * side; i++) {
      data[i * 4] = Math.random() * w;
      data[i * 4 + 1] = Math.random() * h;
    }
    for (let k = 0; k < 2; k++) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, side, side, 0, gl.RGBA, gl.FLOAT, data);
      const f = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        this.failed = true;
        return false;
      }
      this.tex.push(t);
      this.fbo.push(f);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.side = side;
    this.count = count;
    this.lastW = w;
    this.lastH = h;
    return true;
  }

  /** Move them one step with the scene's forces. */
  step(count: number, F: SwarmForces, t: number) {
    if (count <= 0 || !this.init()) return false;
    const gl = this.gl!;
    if (!this.tex.length || count > this.side * this.side) {
      // Room to grow, so a count that glides (a scene fading in) doesn't start them over each frame.
      if (!this.alloc(Math.max(count, Math.min(this.count * 1.5, 1 << 20)), F.w, F.h)) return false;
      this.count = count;
    } else if (Math.abs(F.w - this.lastW) > 1 || Math.abs(F.h - this.lastH) > 1) {
      // A resized screen: start them over on it.
      if (!this.alloc(this.side * this.side, F.w, F.h)) return false;
    }
    // A smaller count just draws fewer; the rest keep moving out of sight.
    this.count = count;
    const u = (n: string) => this.u.get('step.' + n) ?? null;
    const next = 1 - this.cur;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[next]);
    gl.viewport(0, 0, this.side, this.side);
    gl.disable(gl.BLEND);
    gl.useProgram(this.stepP);
    gl.bindVertexArray(this.quad);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.cur]);
    gl.uniform1i(u('uS'), 0);
    gl.uniform2f(u('uView'), F.w, F.h);
    gl.uniform1f(u('uDt'), F.dt);
    gl.uniform1f(u('uT'), t);
    this.seed = (this.seed + 1) >>> 0;
    gl.uniform1ui(u('uFrame'), this.seed);
    gl.uniform1f(u('uRenew'), F.renew);
    gl.uniform1i(u('uFlowT'), F.flowType);
    gl.uniform1i(u('uEdges'), F.edges);
    gl.uniform1f(u('uFlow'), F.flow);
    gl.uniform1f(u('uFScale'), F.flowScale);
    gl.uniform1f(u('uTT'), F.tt);
    gl.uniform1f(u('uTick'), F.tick);
    gl.uniform4f(u('uFk'), F.fk[0], F.fk[1], F.fk[2], F.fk[3]);
    gl.uniform1f(u('uSpeed'), F.speed);
    gl.uniform1f(u('uDamp'), F.damp);
    gl.uniform1f(u('uJit'), F.jitter);
    gl.uniform2f(u('uWind'), F.windX, F.windY);
    gl.uniform2f(u('uGrav'), F.gravX, F.gravY);
    gl.uniform1f(u('uKick'), F.kick);
    gl.uniform1f(u('uSwirl'), F.swirl);
    gl.uniform1f(u('uTension'), F.tension);
    gl.uniform4f(u('uPtr'), F.ptr[0], F.ptr[1], F.ptr[2], F.ptr[3]);
    gl.uniform1i(u('uPtrMode'), F.ptr[4]);
    const nW = Math.min(8, F.waves.length / 7);
    const W1 = new Float32Array(32), W2 = new Float32Array(32);
    for (let k = 0; k < nW; k++) {
      const s = k * 7;
      W1.set([F.waves[s], F.waves[s + 1], F.waves[s + 2], F.waves[s + 3]], k * 4);
      W2.set([F.waves[s + 4], F.waves[s + 5], F.waves[s + 6], 0], k * 4);
    }
    gl.uniform4fv(u('uWv[0]'), W1);
    gl.uniform4fv(u('uWv2[0]'), W2);
    gl.uniform1i(u('uNWv'), nW);
    const nL = Math.min(4, F.wells.length / 3);
    const L = new Float32Array(12);
    L.set(F.wells.slice(0, nL * 3));
    gl.uniform3fv(u('uWl[0]'), L);
    gl.uniform1i(u('uNWl'), nL);
    gl.uniform1f(u('uWellF'), F.wellF);
    gl.uniform1f(u('uWellR'), Math.max(1, F.wellReach));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.cur = next;
    return true;
  }

  /** Draw them (w × h CSS px at dpr) into this canvas; returns it, or null. */
  draw(w: number, h: number, dpr: number, look: SwarmLook) {
    if (!this.gl || !this.tex.length || this.count <= 0) return null;
    const gl = this.gl;
    const k = Math.min(dpr, 2);
    const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    const u = (n: string) => this.u.get('draw.' + n) ?? null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    if (look.add) gl.blendFunc(gl.ONE, gl.ONE);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.drawP);
    gl.bindVertexArray(this.pts);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex[this.cur]);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.palT);
    const pal = look.pal.length ? look.pal : [[255, 255, 255]];
    if (pal !== this.palFor) {
      this.palFor = pal;
      const px = new Uint8Array(pal.length * 4);
      pal.forEach((c, i) => px.set([c[0], c[1], c[2], 255], i * 4));
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, pal.length, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    }
    gl.uniform1i(u('uS'), 0);
    gl.uniform1i(u('uPal'), 1);
    gl.uniform1i(u('uNPal'), pal.length);
    gl.uniform1i(u('uSide'), this.side);
    gl.uniform1i(u('uColorBy'), look.colorBy);
    gl.uniform2f(u('uView'), w, h);
    gl.uniform1f(u('uSize'), look.size);
    gl.uniform1f(u('uDpr'), k);
    gl.uniform1f(u('uAlpha'), look.alpha);
    gl.drawArrays(gl.POINTS, 0, this.count);
    gl.activeTexture(gl.TEXTURE0);
    return this.canvas;
  }

  /** Let go of the GPU memory (swarm switched off). */
  free() {
    const gl = this.gl;
    if (!gl) return;
    for (const t of this.tex) gl.deleteTexture(t);
    for (const f of this.fbo) gl.deleteFramebuffer(f);
    this.tex = [];
    this.fbo = [];
    this.count = 0;
  }
}
