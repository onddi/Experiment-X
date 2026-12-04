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
    return this.count + this.hcount;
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
    if (!this.count && !this.hcount) return;
    const gl = this.gl;
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    if (this.hcount) this.flushHalo(cw, ch, w, h);
    if (!this.count) return;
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
    if (this.only) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.canvas, 0, 0, cw, ch);
    ctx.restore();
  }

  // The halos: onto a clear half-size layer, then that layer onto the picture.
  private flushHalo(cw: number, ch: number, w: number, h: number) {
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
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.hcount);
    this.hcount = 0;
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
