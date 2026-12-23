// Shadows inside the crowd (Light & material › In the crowd): particles nearer
// the light shade the ones behind them, so a cloud or a 3D shape is lit on
// one side and falls into shadow on the other. A deep opacity map (Yuksel
// and Keyser): seen from the light, each texel keeps the nearest particle's
// depth (a max pass), then how many particles sit in each of four slabs
// behind it (an additive pass, RGBA). A particle being drawn finds its texel
// and adds up the slabs in front of it: the more in front, the darker
// (webgl.ts RVS shadowAt). Two point passes over the resident particles, in
// the renderer's context; off (no passes) unless a scene turns it on.

const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D rS, rA, rG;
uniform int side;
uniform vec3 shL, shU, shV, shC;
uniform float shR, shZ, shPt;
// In the light's view: where (0..1) and how near the light (1 nearest).
bool lightPos(int i, out vec2 uv, out float dn){
  ivec2 ip = ivec2(i % side, i / side);
  if (texelFetch(rG, ip, 0).z > .5) return false;
  vec4 S = texelFetch(rS, ip, 0);
  if (S.z > 1e20) return false;
  vec3 P = vec3(S.xy, (texelFetch(rA, ip, 0).z - .5) * shZ) - shC;
  uv = vec2(dot(P, shU), dot(P, shV)) / (2. * shR) + .5;
  dn = dot(P, shL) / (2. * shR) + .5;
  return true;
}
`;
const NEAR_VS = HEAD + `
out float vD;
void main(){
  vec2 uv; float dn;
  gl_PointSize = shPt;
  if (!lightPos(gl_VertexID, uv, dn)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vD = dn;
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`;
const NEAR_FS = `#version 300 es
precision highp float;
in float vD;
out vec4 o;
void main(){ o = vec4(vD, 0., 0., 1.); }`;
const SLAB_VS = HEAD + `
uniform sampler2D shM;
uniform float shD, shW;
out vec4 vW;
void main(){
  vec2 uv; float dn;
  gl_PointSize = shPt;
  if (!lightPos(gl_VertexID, uv, dn)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float k = (texture(shM, uv).r - dn) / shD;
  int s = clamp(int(k), 0, 3);
  vW = vec4(s == 0 ? 1. : 0., s == 1 ? 1. : 0., s == 2 ? 1. : 0., s == 3 ? 1. : 0.) * shW;
  gl_Position = vec4(uv * 2. - 1., 0., 1.);
}`;
const SLAB_FS = `#version 300 es
precision highp float;
in vec4 vW;
out vec4 o;
void main(){ o = vW; }`;

/** What the draw needs: the two maps and the uniforms (webgl.ts RVS sh*). */
export type ShadowMaps = { M: WebGLTexture; O: WebGLTexture; f: Record<string, number | number[]> };
/** The light (towards it, x right, y down, z out of the screen), the crowd's depth in px, map size, softness 0..1, strength 0..1. */
export type ShadowIn = { L: [number, number, number]; depthPx: number; size: number; soft: number; amt: number; w: number; h: number };

type Tgt = { t: WebGLTexture; f: WebGLFramebuffer; s: number };

export class CrowdShadow {
  private progs: { near: WebGLProgram; slab: WebGLProgram; u: Map<WebGLProgram, Map<string, WebGLUniformLocation | null>> } | null = null;
  private failed = false;
  private M: Tgt | null = null;
  private O: Tgt | null = null;
  private none: WebGLVertexArrayObject | null = null;

  constructor(private readonly gl: WebGL2RenderingContext) {}

  private init() {
    if (this.progs) return true;
    if (this.failed) return false;
    const gl = this.gl;
    if (!gl.getExtension('EXT_color_buffer_float')) return !(this.failed = true);
    const sh = (type: number, src: string) => {
      const o = gl.createShader(type)!;
      gl.shaderSource(o, src);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.warn('shadows:', gl.getShaderInfoLog(o));
      return o;
    };
    const u = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
    const link = (vs: string, fs: string) => {
      const p = gl.createProgram()!;
      gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? 'link');
      const m = new Map<string, WebGLUniformLocation | null>();
      const nU = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
      for (let k = 0; k < nU; k++) {
        const nm = gl.getActiveUniform(p, k)!.name;
        m.set(nm, gl.getUniformLocation(p, nm));
      }
      u.set(p, m);
      return p;
    };
    try {
      this.progs = { near: link(NEAR_VS, NEAR_FS), slab: link(SLAB_VS, SLAB_FS), u };
    } catch (e) {
      console.warn('shadows: off', e);
      return !(this.failed = true);
    }
    this.none = gl.createVertexArray();
    return true;
  }

  private target(s: number): Tgt {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, s, s);
    const f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, s };
  }

  /**
   * The maps for this frame from the resident particles (tex, n), or null
   * (can't here). Leaves blending off and no framebuffer bound.
   */
  build(tex: { S: WebGLTexture; A: WebGLTexture; G: WebGLTexture; side: number }, n: number, P: ShadowIn): ShadowMaps | null {
    if (n <= 0 || !this.init()) return null;
    const gl = this.gl;
    const s = P.size;
    if (!this.M || this.M.s !== s) {
      for (const T of [this.M, this.O]) if (T) (gl.deleteTexture(T.t), gl.deleteFramebuffer(T.f));
      this.M = this.target(s);
      this.O = this.target(s);
    }
    // The light's frame: L towards it, U and V across its view.
    const [lx, ly, lz] = P.L;
    const ll = Math.hypot(lx, ly, lz) || 1;
    const L = [lx / ll, ly / ll, lz / ll];
    const a = Math.abs(L[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let U = [a[1] * L[2] - a[2] * L[1], a[2] * L[0] - a[0] * L[2], a[0] * L[1] - a[1] * L[0]];
    const ul = Math.hypot(U[0], U[1], U[2]) || 1;
    U = U.map((v) => v / ul);
    const V = [L[1] * U[2] - L[2] * U[1], L[2] * U[0] - L[0] * U[2], L[0] * U[1] - L[1] * U[0]];
    const R = 0.5 * Math.hypot(P.w, P.h, P.depthPx);
    // A particle's mark in the map: wider when soft.
    const pt = 1.5 + P.soft * 3.5;
    // Slabs about a few particles deep, deeper when soft.
    const slab = (0.03 + 0.07 * P.soft) * (P.depthPx / Math.max(1, 2 * R) + 0.15);
    // Each particle's share of the dark: fewer, darker marks in a thin crowd.
    // About one unit of dark for every few particles a texel sees, however many there are.
    const per = 0.3 * Math.min(1, (s * s) / Math.max(1, n * pt * pt * 0.5)) + 0.02;
    const f: Record<string, number | number[]> = { shL: L, shU: U, shV: V, shC: [P.w / 2, P.h / 2, 0], shR: R, shZ: P.depthPx, shPt: pt, shD: slab, shW: per };
    const { near, slab: sp, u } = this.progs!;
    const set = (p: WebGLProgram) => {
      const m = u.get(p)!;
      gl.useProgram(p);
      for (const [k, v] of Object.entries(f)) {
        const loc = m.get(k);
        if (!loc) continue;
        if (Array.isArray(v)) gl.uniform3f(loc, v[0], v[1], v[2]);
        else gl.uniform1f(loc, v);
      }
      [tex.S, tex.A, tex.G].forEach((t, k) => {
        gl.activeTexture(gl.TEXTURE0 + k);
        gl.bindTexture(gl.TEXTURE_2D, t);
      });
      gl.uniform1i(m.get('rS')!, 0);
      gl.uniform1i(m.get('rA')!, 1);
      gl.uniform1i(m.get('rG')!, 2);
      gl.uniform1i(m.get('side')!, tex.side);
      return m;
    };
    gl.bindVertexArray(this.none);
    gl.viewport(0, 0, s, s);
    gl.enable(gl.BLEND);
    // Nearest to the light.
    set(near);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.M!.f);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendEquation(gl.MAX);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.blendEquation(gl.FUNC_ADD);
    // How many in each slab behind it.
    const m = set(sp);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.M!.t);
    gl.uniform1i(m.get('shM')!, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.O!.f);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, n);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    gl.activeTexture(gl.TEXTURE0);
    return { M: this.M!.t, O: this.O!.t, f: { ...f, shK: P.amt * 0.9, shOn: 1 } };
  }
}
