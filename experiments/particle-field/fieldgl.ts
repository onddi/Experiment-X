// Field surfaces on the GPU: Liquid, Lava, Ferrofluid and Smoke shaded per
// screen pixel. The CPU still builds the coarse density grid (that's the
// physics); this reads it with a smooth cubic filter and finds the surface,
// its edge, its light and its fine detail at full resolution, so edges are
// crisp, shines are pinpoints and nothing looks like a stretched-up grid.

export type GpuFieldStyle = 'liquid' | 'lava' | 'ferro' | 'smoke';
const MODE: Record<GpuFieldStyle, number> = { liquid: 0, lava: 1, ferro: 2, smoke: 3 };

export type FieldGLParams = {
  t: number;
  /** Particle size (CSS px). */
  s: number;
  /** A light background. */
  light: boolean;
  soft: number;
  bass: number;
  /** Liquid: dancing light patterns inside it, 0..1. */
  caustics: number;
  /** Light & material's light (CSS px) and colour, or null for a lamp at the top left. */
  lamp: [number, number, number, number, number] | null;
};

const VS = `#version 300 es
in vec2 p; out vec2 vUv;
void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uF, uRamp;
uniform int uMode, uLampOn, uLight;
uniform vec2 uView, uGrid, uLamp;
uniform vec3 uLampC;
uniform float uCell, uT, uS, uSoft, uBass, uCaus;

// Cubic B-spline read in four bilinear taps: smooth, with smooth slopes, so
// lit surfaces don't show the grid.
vec4 cubic(float v){ vec4 n = vec4(1., 2., 3., 4.) - v; vec4 s = n * n * n;
  float x = s.x, y = s.y - 4. * s.x, z = s.z - 4. * s.y + 6. * s.x; return vec4(x, y, z, 6. - x - y - z) / 6.; }
vec4 field(vec2 css){
  vec2 uv = css / uCell - .5;
  vec2 f = fract(uv); uv -= f;
  vec4 xc = cubic(f.x), yc = cubic(f.y);
  vec4 c = uv.xxyy + vec2(-.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 off = (c + vec4(xc.yw, yc.yw) / s) / uGrid.xxyy;
  vec4 s0 = texture(uF, off.xz), s1 = texture(uF, off.yz), s2 = texture(uF, off.xw), s3 = texture(uF, off.yw);
  float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
  return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
}
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += vn(p) * a; p = p * 2.03 + vec2(1.7, 9.2); a *= .5; } return s; }
float wob(vec2 p, float t){ return (sin(p.x * .21 + t * 1.3 + sin(p.y * .13 - t * .7) * 2.) + sin(p.y * .17 - t * 1.1 + sin(p.x * .09 + t * .5) * 2.)) * .5; }

// Light focused by a rippling surface: the bright web on a pool floor.
float caustic(vec2 p, float t){
  // Two layers of bright ridges in drifting, warped noise: a web that wobbles.
  p += vec2(vn(p * .6 + t * .25), vn(p * .6 + vec2(5.2, 1.3) - t * .2)) * 1.6;
  float a = 1. - abs(vn(p + t * .18) * 2. - 1.);
  float b = 1. - abs(vn(p * 1.8 - t * .13 + 3.1) * 2. - 1.);
  return pow(a, 10.) + pow(b, 12.) * .6;
}
// Towards the light from here (x right, y down, z to the eye), and the shine's half vector.
vec3 lightDir(vec2 css){
  if (uLampOn == 0) return normalize(vec3(-.45, -.6, .66));
  float span = max(uView.x, uView.y) * .45;
  return normalize(vec3((uLamp - css) / span, .7));
}
// The edge: a pixel wide, softer with Softness.
float edge(float D, float th){ float w = max(fwidth(D), 1e-4) * (.7 + uSoft * 2.); return clamp((D - th) / w + .5, 0., 1.); }
vec3 tint(){ return uLampOn == 1 ? uLampC : vec3(1.); }

// Ferrofluid's height: the pool, plus a lattice of spikes where it's deep.
float ferroH(vec2 css, float D){
  float lam = max(9., uS * 6.), kf = 6.2831853 / lam, rot = uT * .03;
  float h = 0.;
  for (int i = 0; i < 3; i++) { float a = rot + float(i) * 2.0943951; h += cos(dot(css, vec2(cos(a), sin(a)) * kf)); }
  float sp = pow(max(0., h / 3.), 3.);
  return D + sp * (.55 + 1.6 * uBass) * clamp((D - .55) * 1.2, 0., 1.);
}

void main(){
  vec2 css = vec2(vUv.x, 1. - vUv.y) * uView;
  vec4 F = field(css);
  float D = F.r;
  vec3 col = F.gba / max(D, 1e-4);
  float e = uCell;
  if (uMode == 0) {
    // Liquid: a surface where the field passes a level, lit with a soft shine.
    float a = edge(D, .5);
    if (a <= 0.) { o = vec4(0.); return; }
    float cap = 1.6;
    float gx = (min(cap, field(css + vec2(e, 0.)).r) - min(cap, field(css - vec2(e, 0.)).r)) * .5;
    float gy = (min(cap, field(css + vec2(0., e)).r) - min(cap, field(css - vec2(0., e)).r)) * .5;
    vec3 n = normalize(vec3(-gx * 3.2, -gy * 3.2, 1.));
    vec3 L = lightDir(css), H = normalize(L + vec3(0., 0., 1.));
    float on = float(uLampOn);
    float diff = mix(.42, .22, on) + mix(.68, .95, on) * max(0., dot(n, L));
    float spec = pow(max(0., dot(n, H)), 60.) * (uLight == 1 ? .6 : 1.) + pow(max(0., dot(n, H)), 12.) * .08;
    vec3 c = (col * diff + spec) * tint();
    if (uCaus > 0.) {
      // Caustics: brighter where the liquid is deep, carried along with it.
      vec2 cp = css / max(40., uS * 18.) + vec2(gx, gy) * 2.;
      float k = caustic(cp, uT * .6 + 23.);
      c += mix(col, vec3(1.), .6) * k * uCaus * 1.4 * smoothstep(.5, 1.3, D) * tint();
    }
    o = vec4(min(c, 1.) * a, a);
  } else if (uMode == 1) {
    // Lava: dark crust, cracked, the heat showing through the cracks and round the hot edges.
    float th = .3;
    float a = edge(D, th);
    if (a <= 0.) { o = vec4(0.); return; }
    vec2 g = css / uCell;
    float inner = 1. - exp(-(D - th) * .8);
    float t = uT;
    float cr1 = 1. - abs(wob(g * .9, t * .25)), cr2 = 1. - abs(wob(vec2(g.y * 1.7 + 40., g.x * 1.7), t * .3));
    // Fine cracks too, now there are pixels to draw them with.
    float cr3 = 1. - abs(vn(css * .09 + t * .05) * 2. - 1.);
    float crack = max(max(pow(cr1, 14.), pow(cr2, 18.) * .8), pow(cr3, 24.) * .45 * inner);
    float ed = exp(-max(0., D - th) * 2.5);
    float heat = max(max(.08 + .1 * inner, crack * (.55 + .45 * inner)), ed * .72);
    vec3 c = texture(uRamp, vec2(clamp(heat, 0., 1.) * (255. / 256.) + .5 / 256., .5)).rgb;
    // The crust is rock: it takes the light where the glow doesn't drown it.
    float gx = (field(css + vec2(e, 0.)).r - field(css - vec2(e, 0.)).r) * .5;
    float gy = (field(css + vec2(0., e)).r - field(css - vec2(0., e)).r) * .5;
    vec3 n = normalize(vec3(-gx * 2.5 + (vn(css * .3) - .5) * .25, -gy * 2.5 + (vn(css * .3 + 5.) - .5) * .25, 1.));
    vec3 L = lightDir(css), H = normalize(L + vec3(0., 0., 1.));
    float cool = 1. - clamp(heat * 1.6, 0., 1.);
    if (uLampOn == 1) c += (max(0., dot(n, L)) * .1 + pow(max(0., dot(n, H)), 24.) * .45) * cool * uLampC;
    o = vec4(min(c, 1.) * a, a);
  } else if (uMode == 2) {
    // Ferrofluid: black and glossy; the spikes and their glints at full resolution.
    float th = .35;
    float a = edge(D, th);
    if (a <= 0.) { o = vec4(0.); return; }
    float q = max(1., uCell * .35);
    float h0x = ferroH(css - vec2(q, 0.), min(2., field(css - vec2(q, 0.)).r));
    float h1x = ferroH(css + vec2(q, 0.), min(2., field(css + vec2(q, 0.)).r));
    float h0y = ferroH(css - vec2(0., q), min(2., field(css - vec2(0., q)).r));
    float h1y = ferroH(css + vec2(0., q), min(2., field(css + vec2(0., q)).r));
    // Slopes per grid cell, as the old look measured them.
    float k = uCell / q * .5;
    vec3 n = normalize(vec3(-(h1x - h0x) * k * 4., -(h1y - h0y) * k * 4., 1.));
    vec3 L = lightDir(css), H = normalize(L + vec3(0., 0., 1.));
    float diff = max(0., dot(n, L));
    float nh = max(0., dot(n, H));
    float spec = pow(nh, 90.) * 1.2 + pow(nh, 10.) * .12;
    float rimK = pow(1. - n.z, 1.5) * .9;
    float base = uLight == 1 ? 22. / 255. : 8. / 255.;
    vec3 c = vec3(base) + diff * vec3(14., 14., 16.) / 255. * tint() + col * rimK + spec * tint();
    o = vec4(min(c, 1.) * a, a);
  } else {
    // Smoke: the drifting field, with fine wisps carried up with it.
    float lift = uLight == 1 ? .85 : 1.15;
    vec2 p = css / max(6., uS * 5.) + vec2(0., uT * 22. / max(6., uS * 5.));
    float w = fbm(p * .35 + vec2(fbm(p * .2 + uT * .05) * 2.5, 0.));
    float thin = exp(-D * 2.);
    float Dd = D * mix(1., pow(w * 1.6, 2.2), .45 + .5 * thin);
    float a = (1. - exp(-Dd * 1.1)) * (235. / 255.);
    if (D < .002) { o = vec4(0.); return; }
    vec3 c = min(col * lift * (.85 + .3 * w), 1.);
    o = vec4(c * a, a);
  }
}`;

export class FieldGL {
  readonly canvas = document.createElement('canvas');
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private tex: WebGLTexture | null = null;
  private ramp: WebGLTexture | null = null;
  private u = new Map<string, WebGLUniformLocation | null>();
  private tw = 0;
  private th = 0;
  private rampFor: unknown = null;
  failed = false;

  private init() {
    if (this.gl || this.failed) return !!this.gl;
    const gl = this.canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false });
    if (!gl) {
      this.failed = true;
      return false;
    }
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('fieldgl', gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.warn('fieldgl', gl.getProgramInfoLog(p));
      this.failed = true;
      return false;
    }
    this.gl = gl;
    this.prog = p;
    for (const n of ['uF', 'uRamp', 'uMode', 'uLampOn', 'uLight', 'uView', 'uGrid', 'uLamp', 'uLampC', 'uCell', 'uT', 'uS', 'uSoft', 'uBass', 'uCaus']) this.u.set(n, gl.getUniformLocation(p, n));
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const mk = () => {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return t;
    };
    this.tex = mk();
    this.ramp = mk();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    this.canvas.addEventListener('webglcontextlost', () => {
      this.gl = null;
      this.failed = true;
    });
    return true;
  }

  /** Lava's heat colours, 256 steps (only re-sent when they change). */
  setRamp(key: unknown, rgb: (v: number) => number[]) {
    if (!this.init() || key === this.rampFor) return;
    this.rampFor = key;
    const gl = this.gl!;
    const px = new Uint8Array(256 * 4);
    for (let i = 0; i < 256; i++) {
      const c = rgb(i / 255);
      px[i * 4] = c[0];
      px[i * 4 + 1] = c[1];
      px[i * 4 + 2] = c[2];
      px[i * 4 + 3] = 255;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.ramp);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
  }

  /**
   * Shade one frame. data: the grid, 4 floats a cell (the field's level, then
   * its colour 0..1 times that level). Returns the canvas to lay on the
   * picture, w × h CSS px, or null when the GPU can't.
   */
  draw(style: GpuFieldStyle, data: Float32Array, gw: number, gh: number, cell: number, w: number, h: number, dpr: number, P: FieldGLParams) {
    if (!this.init()) return null;
    const gl = this.gl!;
    // Very big screens: shade at up to 2× CSS px, it's sharp enough and keeps the cost sane.
    const k = Math.min(dpr, 2);
    const cw = Math.max(1, Math.round(w * k));
    const ch = Math.max(1, Math.round(h * k));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    gl.viewport(0, 0, cw, ch);
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    if (gw !== this.tw || gh !== this.th) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gw, gh, 0, gl.RGBA, gl.FLOAT, data.subarray(0, gw * gh * 4));
      this.tw = gw;
      this.th = gh;
    } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gw, gh, gl.RGBA, gl.FLOAT, data.subarray(0, gw * gh * 4));
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.ramp);
    const u = (n: string) => this.u.get(n) ?? null;
    gl.uniform1i(u('uF'), 0);
    gl.uniform1i(u('uRamp'), 1);
    gl.uniform1i(u('uMode'), MODE[style]);
    gl.uniform1i(u('uLampOn'), P.lamp ? 1 : 0);
    gl.uniform1i(u('uLight'), P.light ? 1 : 0);
    gl.uniform2f(u('uView'), w, h);
    gl.uniform2f(u('uGrid'), gw, gh);
    gl.uniform2f(u('uLamp'), P.lamp ? P.lamp[0] : 0, P.lamp ? P.lamp[1] : 0);
    gl.uniform3f(u('uLampC'), P.lamp ? P.lamp[2] : 1, P.lamp ? P.lamp[3] : 1, P.lamp ? P.lamp[4] : 1);
    gl.uniform1f(u('uCell'), cell);
    gl.uniform1f(u('uT'), P.t);
    gl.uniform1f(u('uS'), P.s);
    gl.uniform1f(u('uSoft'), P.soft);
    gl.uniform1f(u('uBass'), P.bass);
    gl.uniform1f(u('uCaus'), P.caustics);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return this.canvas;
  }
}
