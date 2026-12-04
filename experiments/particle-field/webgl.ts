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
const INT_U = new Set(['uniformSz', 'fadeQ', 'lifeOn', 'lifeFade', 'colorBy', 'cyclic', 'ptrOn']);
const RVS = `#version 300 es
precision highp float;
precision highp int;
in vec2 corner;
uniform sampler2D rS, rC, rA, rG;
uniform int side;
uniform vec2 view; // canvas size in CSS px
uniform vec2 light;
uniform int part; // 0: the sharp layer (full, or the core of a big one), 1: halos (big ones only)
uniform int kind; // 0 stamped sprite, 1 twinkling sprite, 2 dots
uniform vec2 cellF[${RES_SHADES}], cellC[${RES_SHADES}], cellH[${RES_SHADES}]; // full, core, halo
uniform float d0, alphaK, splitPx, coreF, haveCore, mb, mbS, tNow;
uniform int uniformSz;
uniform float sizeVar, lifeSz;
uniform vec3 bandSize;
uniform int fadeQ, lifeOn, lifeFade;
uniform float fadeIn, fadeOut, nowSec, outSec;
uniform int colorBy, cyclic, ptrOn;
uniform vec3 ptr; // x, y, reach
uniform float tCol, level;
uniform vec3 bandL;
uniform float camA;
uniform float depth, fog, soft, focus, dof; // 3D depth: amount, fog, soft focus, its distance, real depth of field
uniform vec3 par; // parallax: camera x, y, amount
uniform vec4 orb; // orbit: on, angle, reach
out vec2 uv;
out float alpha;
out vec3 tcol;
out vec2 lc;
flat out vec3 ldir;
float depthK(float base, float d){ return d <= 1. ? 1. + (base - 1.) * d : pow(base, d); }
float loopU(float u){ return cyclic == 1 ? u : 1. - abs(u * 2. - 1.); }
void main(){
  int i = gl_InstanceID;
  ivec2 ip = ivec2(i % side, i / side);
  vec4 S = texelFetch(rS, ip, 0), C = texelFetch(rC, ip, 0), A = texelFetch(rA, ip, 0), G = texelFetch(rG, ip, 0);
  gl_Position = vec4(2., 2., 2., 1.);
  uv = vec2(0.); alpha = 0.; tcol = vec3(1.); lc = vec2(0.); ldir = vec3(0., 0., 1.);
  if (G.z > .5) return; // waiting to be born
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
  float a = out_ * f;
  if (depth > 0.) {
    a *= depthK(.3 + A.z * .7, depth);
    if (fog > 0.) { float ff = clamp((1. - A.z - .2) / .55, 0., 1.); a *= 1. - fog * .95 * ff * ff * (3. - 2. * ff); }
    if (soft > 0. && dof < .5) a /= 1. + soft * max(0., abs(A.z - focus) - .15) * 5.;
  }
  if (!(a > 0.)) return;
  // The CPU draws faders in six steps of alpha (sprites keep their own).
  float A0 = a >= .99 ? 1. : (min(5., floor(a * 6.)) + .5) / 6.;
  vec2 p = S.xy, v = S.zw;
  // shadeIndex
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
  int k = clamp(int(floor(u * ${RES_SHADES}.)), 0, ${RES_SHADES - 1});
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
  }
  // Parallax and orbit move each depth layer, just for drawing.
  if (par.z != 0.) p -= par.xy * (A.z - .5) * par.z;
  if (orb.x > .5) p.x = view.x * .5 + (p.x - view.x * .5) * cos(orb.y) + (A.z - .5) * orb.z * sin(orb.y);
  if (camA != 0.) {
    vec2 c = view * .5, d = p - c; float cs = cos(camA), sn = sin(camA);
    p = c + vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
  }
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

/** One resident batch: drawn straight from the simulation's textures. */
export type ResJob = {
  tex: { S: WebGLTexture; C: WebGLTexture; A: WebGLTexture; G: WebGLTexture; side: number };
  n: number;
  part: 0 | 1;
  kind: 0 | 1 | 2;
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
uniform int sphMat; // 0 plain, 1 chrome, 2 glass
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
    vec3 c = (base * (0.12 + 0.95 * dif) + sp * 0.85) * lightC + base * pow(1.0 - n.z, 3.0) * 0.25;
    float a = 1.0;
    if (sphMat > 0) {
      // A mirror ball: the world above and below it, bent round the sphere,
      // with a crisp horizon line; glass shows it only at the rim.
      vec3 R = reflect(vec3(0.0, 0.0, -1.0), n);
      float y = R.y + 0.12 * R.x;
      // Above the horizon: from the sky's glow at the horizon up to its top.
      // Below: a dark ground that catches a little of the glow near the line.
      vec3 skyc = mix(envBot * 1.3, envTop * 1.1, pow(clamp(y, 0.0, 1.0), 0.6)) + smoothstep(0.6, 1.0, R.y) * 0.2;
      vec3 ground = mix(envBot, envTop, 0.4) * (0.28 + 0.45 * exp(y * 6.0)) + pow(1.0 - n.z, 3.0) * envBot * 0.6;
      vec3 env = mix(ground, skyc, smoothstep(-0.03, 0.03, y));
      float fr = 0.04 + 0.96 * pow(1.0 - n.z, 4.0);
      if (sphMat == 1) c = env * mix(base, vec3(1.0), 0.6) * (0.75 + 0.35 * dif) + pow(sp, 3.0) * 1.2 * lightC;
      else {
        c = base * 0.25 + env * fr * 1.1 + pow(sp, 2.5) * 1.1 * lightC;
        a = clamp(0.35 + fr * 0.9 + sp * 0.5, 0.0, 1.0);
      }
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
  /** Lit spheres' surface: 0 plain, 1 chrome, 2 glass; and what they reflect (sky top, bottom; 0..1). */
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
    gl.uniform1i(U('part'), j.part);
    gl.uniform1i(U('kind'), j.kind);
    for (const [k, v] of Object.entries(j.f)) {
      const loc = U(k);
      if (!loc) continue;
      const info = typeof v === 'number' ? null : v;
      if (info) {
        if (info.length === 2) gl.uniform2fv(loc, info);
        else if (info.length === 3) gl.uniform3fv(loc, info);
        else gl.uniform1fv(loc, info);
      } else if (INT_U.has(k)) gl.uniform1i(loc, v as number);
      else gl.uniform1f(loc, v as number);
    }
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
