// Field styles' grids on the GPU: what fieldstyles.ts FieldRender does per
// cell on the CPU (blur, smoke and flames rising, rain rings, slime trails,
// reaction-diffusion, Lenia, …), done here in the renderer's context from the
// resident particles' splat (webgl.ts ResField), so no grid comes back to
// the CPU. Each look ends in the same grids FieldGL shades (its pack, and
// for some a second grid), as the CPU path packs them.

type T = { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number };
type Prog = { p: WebGLProgram; u: Map<string, { l: WebGLUniformLocation | null; t: number }> };
/** Uniforms: numbers and float arrays as floats, ints under i. */
export type SimU = { f?: Record<string, number | readonly number[] | Float32Array>; i?: Record<string, number | readonly number[]> };

const VS = `#version 300 es
in vec2 p;
void main(){ gl_Position = vec4(p, 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float;
precision highp int;
uniform ivec2 uGN;
layout(location = 0) out vec4 o;
ivec2 cell(){ return ivec2(gl_FragCoord.xy); }
bool inside(ivec2 p){ return p.x >= 0 && p.y >= 0 && p.x < uGN.x && p.y < uGN.y; }
vec4 at(sampler2D t, ivec2 p){ return inside(p) ? texelFetch(t, p, 0) : vec4(0.); }
// fieldstyles.ts sample(): bilinear, outside reads as empty.
vec4 bil(sampler2D t, vec2 q){
  vec2 i = floor(q), f = q - i;
  ivec2 b = ivec2(i);
  return mix(mix(at(t, b), at(t, b + ivec2(1, 0)), f.x), mix(at(t, b + ivec2(0, 1)), at(t, b + ivec2(1, 1)), f.x), f.y);
}
// fieldstyles.ts wob(): a cheap smooth noise, -1..1.
float wob(float x, float y, float t){ return (sin(x * .21 + t * 1.3 + sin(y * .13 - t * .7) * 2.) + sin(y * .17 - t * 1.1 + sin(x * .09 + t * .5) * 2.)) * .5; }
// An even 0..1 from three numbers (pcg3d on their bits: no rows or bands).
float hash3(vec3 p){
  uvec3 v = floatBitsToUint(p) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return float(v.x >> 8u) / 16777216.;
}
`;

// Box blur along uDir, radius uR, outside as empty (fieldstyles.ts boxBlur), times uK.
const BLUR = HEAD + `
uniform sampler2D uIn;
uniform ivec2 uDir;
uniform int uR;
uniform float uK;
void main(){
  ivec2 p = cell();
  vec4 s = vec4(0.);
  for (int k = -uR; k <= uR; k++) s += at(uIn, p + uDir * k);
  o = s / float(2 * uR + 1) * uK;
}`;
// The largest value along uDir within uR (depthDim's max filter).
const MAXF = HEAD + `
uniform sampler2D uIn;
uniform ivec2 uDir;
uniform int uR;
void main(){
  ivec2 p = cell();
  float m = -1.;
  for (int k = -uR; k <= uR; k++) { ivec2 q = p + uDir * k; if (inside(q)) m = max(m, texelFetch(uIn, q, 0).x); }
  o = vec4(m);
}`;
// Halve a grid, keeping the largest (uOp 0) or the sum (1) of channel uCh.
const REDUCE = HEAD + `
uniform sampler2D uIn;
uniform ivec2 uSrc;
uniform int uOp, uCh;
void main(){
  ivec2 p = cell() * 2;
  float r = uOp == 0 ? -1e30 : 0.;
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    ivec2 q = p + ivec2(x, y);
    if (q.x >= uSrc.x || q.y >= uSrc.y) continue;
    vec4 v = texelFetch(uIn, q, 0);
    float c = uCh == 0 ? v.x : uCh == 1 ? v.y : uCh == 2 ? v.z : v.w;
    r = uOp == 0 ? max(r, c) : r + c;
  }
  o = vec4(r);
}`;
// a × uA + b × uB (each four channels), with uAdd added.
const MIX = HEAD + `
uniform sampler2D uA, uB;
uniform vec4 uKa, uKb, uAdd;
void main(){ ivec2 p = cell(); o = texelFetch(uA, p, 0) * uKa + texelFetch(uB, p, 0) * uKb + uAdd; }`;
// A pack for FieldGL: the level and colour (D: dens, colour × dens 0..1) × uNorm.
const PACK = HEAD + `
uniform sampler2D uIn;
uniform vec4 uK;
void main(){ o = texelFetch(uIn, cell(), 0) * uK; }`;
// Smoke (and marbling, and flames): each cell's stuff came from a little way
// back along the flow, fading, and the fresh splat is added.
const ADVECT = HEAD + `
uniform sampler2D uS, uD, uV;
uniform int uMode; // 0 smoke, 1 marbling, 2 flames
uniform float uT, uF, uRise, uKeep, uAdd, uNorm, uC;
uniform vec3 uTouch; // x, y (cells), r (cells), or r 0
void main(){
  ivec2 p = cell();
  float x = float(p.x), y = float(p.y), f = uF;
  vec2 src;
  vec4 D = texelFetch(uD, p, 0);
  if (uMode == 0) {
    float ux = (sin(y * .11 + uT * .6) * .5 + sin(x * .05 + y * .031 - uT * .35) * .4) * f;
    float uy = -uRise + cos(x * .09 + uT * .5) * .15 * f;
    src = vec2(x - ux, y - uy);
    o = bil(uS, src) * uKeep + vec4(D.x, D.yzw * 255.) * uNorm * uAdd;
    if (uTouch.z > 0.) {
      float q = dot(vec2(x, y) - uTouch.xy, vec2(x, y) - uTouch.xy) / (uTouch.z * uTouch.z);
      if (q < 1.) o *= 1. - .3 * min(1., f) * (1. - q) * (1. - q);
    }
  } else if (uMode == 1) {
    vec4 V = texelFetch(uV, p, 0);
    float w = V.z;
    vec2 u = w > 1e-4 ? V.xy / w * min(1., w * 4.) : vec2(0.);
    src = vec2(x, y) - u * f * 1.2 / uC;
    o = bil(uS, src) * uKeep + vec4(D.x, D.yzw * 255.) * uNorm * uAdd;
  } else {
    float w1 = wob(x * .55, y * .45 + uT * 6., uT * 2.2);
    float ux = w1 * .7 * f;
    float uy = -uRise * (1. + .35 * wob(x * .3 + 9., y * .3, uT * 1.7));
    float cool = .035 + .05 * max(0., wob(x * .35 - 4., y * .25 + uT * 4., uT));
    o = vec4(bil(uS, vec2(x - ux, y - uy)).x * pow(1. - cool, f) + min(1.5, D.x * uNorm) * .07 * f, 0., 0., 0.);
  }
}`;
// Aurora: curtains hang down from the crowd (each cell the sum of the fresh
// light above it, fading by uHang a cell), blended into what was there.
const AURORA = HEAD + `
uniform sampler2D uS, uD;
uniform float uHang, uKeep, uNorm;
uniform int uReach;
void main(){
  ivec2 p = cell();
  vec4 a = vec4(0.);
  float k = 1.;
  for (int d = 0; d <= uReach; d++) {
    ivec2 q = p - ivec2(0, d);
    if (q.y < 0) break;
    vec4 D = texelFetch(uD, q, 0);
    a += vec4(D.x, D.yzw * 255.) * uNorm * .25 * k;
    k *= uHang;
  }
  o = texelFetch(uS, p, 0) * uKeep + a * (1. - uKeep);
}`;
// Rain on water. Drops: where the crowd is, now and then, a dent and a
// splash of its colour (fieldstyles.ts drop()); uOut 0 the surface (h, the
// last h), 1 the colour (r, g, b 0..255, weight).
const RAIN_DROP = HEAD + `
uniform sampler2D uH, uW, uD;
uniform float uP, uSeed;
uniform int uOut;
bool dropAt(ivec2 q, out vec3 col){
  if (q.x < 2 || q.y < 2 || q.x >= uGN.x - 2 || q.y >= uGN.y - 2) return false;
  vec4 D = texelFetch(uD, q, 0);
  if (D.x <= 0. || hash3(vec3(vec2(q), uSeed)) >= D.x * uP) return false;
  col = D.yzw * 255. / D.x;
  return true;
}
void main(){
  ivec2 p = cell();
  vec3 col;
  if (uOut == 0) {
    vec4 H = texelFetch(uH, p, 0);
    for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++)
      if (dropAt(p - ivec2(dx, dy), col)) H.x -= 2.2 * (dx != 0 || dy != 0 ? .5 : 1.);
    o = H;
    return;
  }
  vec4 W = texelFetch(uW, p, 0);
  for (int dy = -4; dy <= 4; dy++) for (int dx = -4; dx <= 4; dx++) {
    float f = max(0., 1. - length(vec2(dx, dy)) / 4.5);
    if (f > 0. && dropAt(p - ivec2(dx, dy), col)) W += vec4(col * f, f);
  }
  o = W;
}`;
// One step of the rings: h' from its neighbours and the h before (interior).
const RAIN_WAVE = HEAD + `
uniform sampler2D uH;
void main(){
  ivec2 p = cell();
  vec4 H = texelFetch(uH, p, 0);
  if (p.x < 1 || p.y < 1 || p.x >= uGN.x - 1 || p.y >= uGN.y - 1) { o = vec4(H.y, H.x, 0., 0.); return; }
  float s = texelFetch(uH, p + ivec2(1, 0), 0).x + texelFetch(uH, p - ivec2(1, 0), 0).x + texelFetch(uH, p + ivec2(0, 1), 0).x + texelFetch(uH, p - ivec2(0, 1), 0).x;
  o = vec4((s * .5 - H.y) * .984, H.x, 0., 0.);
}`;
// The rings' colour as FieldGL's second grid: weight, colour (0..1) × weight.
const RAIN_PACK = HEAD + `
uniform sampler2D uW;
void main(){ vec4 W = texelFetch(uW, cell(), 0); o = vec4(W.w, W.rgb / 255.); }`;
// Reaction-diffusion (Gray-Scott): life (L) feeds it; uSeedP: fresh seeds' chance.
const TURING_FEED = HEAD + `
uniform sampler2D uL, uD, uRD;
uniform float uKeep, uNorm, uF, uSeed;
uniform int uOut;
void main(){
  ivec2 p = cell();
  vec4 D = texelFetch(uD, p, 0);
  float d = D.x * uNorm;
  if (uOut == 0) { o = texelFetch(uL, p, 0) * uKeep + vec4(d, D.yzw * 255. * uNorm) * .05 * uF; return; }
  vec4 R = texelFetch(uRD, p, 0);
  if (d > .4 && R.y < .2 && hash3(vec3(vec2(p), uSeed)) < .004 * uF) R.y = .6;
  o = R;
}`;
// The edge is bare (no food, no life), as the CPU's spare buffer leaves it every other step.
const TURING_STEP = HEAD + `
uniform sampler2D uRD, uL;
uniform float uFeed, uKill;
uniform vec2 uRenew; // a band that sweeps across and clears cells: strength, where it is (0..1)
void main(){
  ivec2 p = cell();
  vec4 R = texelFetch(uRD, p, 0);
  if (p.x < 1 || p.y < 1 || p.x >= uGN.x - 1 || p.y >= uGN.y - 1) { o = vec4(0.); return; }
  vec2 n4 = texelFetch(uRD, p + ivec2(1, 0), 0).xy + texelFetch(uRD, p - ivec2(1, 0), 0).xy + texelFetch(uRD, p + ivec2(0, 1), 0).xy + texelFetch(uRD, p - ivec2(0, 1), 0).xy;
  vec2 n8 = texelFetch(uRD, p + ivec2(1, 1), 0).xy + texelFetch(uRD, p + ivec2(-1, 1), 0).xy + texelFetch(uRD, p + ivec2(1, -1), 0).xy + texelFetch(uRD, p + ivec2(-1, -1), 0).xy;
  vec2 lap = n4 * .2 + n8 * .05 - R.xy;
  float u = R.x, v = R.y, F = uFeed;
  float K = uKill + .012 * clamp(1. - texelFetch(uL, p, 0).x * 3., 0., 1.);
  if (uRenew.x > 0.) {
    float s = fract(.75 * float(p.x) / float(uGN.x) + .25 * float(p.y) / float(uGN.y) - uRenew.y);
    K += uRenew.x * .05 * (1. - smoothstep(0., .07, s));
  }
  float uvv = u * v * v;
  o = vec4(u + (lap.x - uvv + F * (1. - u)), v + (.5 * lap.y + uvv - (K + F) * v), 0., 0.);
}`;
const TURING_PACK = HEAD + `
uniform sampler2D uRD, uL;
uniform vec3 uMid;
void main(){
  ivec2 p = cell();
  float v = texelFetch(uRD, p, 0).y;
  vec4 L = texelFetch(uL, p, 0);
  float inv = L.x > .002 ? v / (L.x * 255.) : 0.;
  o = vec4(v, inv > 0. ? L.yzw * inv : uMid * v);
}`;
// Lenia: the habitat (blurred crowd, scaled by its peak), a fresh patch when
// life runs low, then the ring kernel's look and the growth.
const LENIA_PICK = HEAD + `
uniform sampler2D uHb, uMass;
uniform float uSeed, uN;
void main(){
  float mass = texelFetch(uMass, ivec2(0), 0).x;
  o = vec4(-1.);
  if (mass >= uN * .03 || hash3(vec3(uSeed, 1., 2.)) >= .1) return;
  int N = uGN.x * uGN.y;
  int best = int(hash3(vec3(uSeed, 3., 4.)) * float(N));
  float bh = texelFetch(uHb, ivec2(best % uGN.x, best / uGN.x), 0).x;
  for (int k = 0; k < 60; k++) {
    int j = int(hash3(vec3(uSeed, float(k), 5.)) * float(N));
    float h = texelFetch(uHb, ivec2(j % uGN.x, j / uGN.x), 0).x;
    if (h > bh) { bh = h; best = j; }
  }
  o = vec4(float(best % uGN.x), float(best / uGN.x), 0., 0.);
}`;
// The ring kernel (fieldstyles.ts lenia: radius uR, weights over uSum), worked out per tap.
const LENIA_STEP = HEAD + `
uniform sampler2D uA, uHb, uMax, uPick;
uniform float uT, uSeed, uSum;
uniform int uR;
float life(ivec2 q, ivec2 c, bool fresh){
  if (fresh && abs(q.x - c.x) <= 2 * uR && abs(q.y - c.y) <= 2 * uR) return hash3(vec3(vec2(q), uSeed));
  return texelFetch(uA, q, 0).x;
}
void main(){
  ivec2 p = cell();
  vec4 pk = texelFetch(uPick, ivec2(0), 0);
  ivec2 c = ivec2(pk.xy);
  // A fresh patch is laid before the step reads it.
  bool fresh = pk.x >= 0.;
  float u = 0.;
  for (int y = -uR; y <= uR; y++) for (int x = -uR; x <= uR; x++) {
    float r = length(vec2(x, y)) / float(uR);
    if (r <= 0. || r >= 1.) continue;
    float k = exp(4. - 1. / (r * (1. - r)));
    if (k < 1e-3) continue;
    ivec2 q = p + ivec2(x, y);
    if (!inside(q)) continue;
    u += life(q, c, fresh) * k;
  }
  u /= uSum;
  float A = life(p, c, fresh);
  float hm = texelFetch(uMax, ivec2(0), 0).x;
  float hb = hm > 0. ? min(1., texelFetch(uHb, p, 0).x * 4. / hm) : 0.;
  float g = u - .15;
  o = vec4(clamp(A + uT * ((2. * exp(-(g * g) / (2. * .03 * .03)) - 1.) * hb - (1. - hb)), 0., 1.), 0., 0., 0.);
}`;
// Trails that fade, then take what the crowd lays (uMode: 1 slime, 2 rivals,
// 3 mycelium, 4 ants); X: the splat's extras.
const TRAIL = HEAD + `
uniform sampler2D uS, uD, uX;
uniform int uMode, uNPal;
uniform float uKeep;
uniform vec3 uPal[64];
uniform vec4 uSpots[9]; // ants: x, y (cells), r (cells), 0
uniform int uNSpots;
vec3 pick(float f){ return uPal[int(floor(clamp(f, 0., 1.) * float(uNPal - 1) + .5))]; }
void main(){
  ivec2 p = cell();
  vec4 S = texelFetch(uS, p, 0);
  if (uMode == 1) { vec4 D = texelFetch(uD, p, 0); o = S * uKeep + vec4(D.x, D.yzw * 255.) * .35; return; }
  vec4 X = texelFetch(uX, p, 0);
  if (uMode == 2) { o = (S + vec4(X.xyz, 0.)) * uKeep; return; }
  if (uMode == 3) {
    float v = X.x;
    if (v >= .05 && S.x < 1.2) S += vec4(.6, pick(X.y / v) * .6);
    o = S * uKeep;
    return;
  }
  // Ants: each lays the other scent where it stands; food and nest smell of themselves.
  S.xy = min(vec2(4.), S.xy + X.xy) * uKeep;
  for (int k = 0; k < uNSpots; k++) {
    vec4 q = uSpots[k];
    vec2 d = vec2(p) - q.xy;
    if (abs(d.x) <= q.z && abs(d.y) <= q.z && dot(d, d) <= q.z * q.z) {
      if (k == 0) S.x = max(S.x, 3.); else S.y = max(S.y, 3.);
    }
  }
  o = S;
}`;
// The trails as FieldGL dye packs.
const TRAIL_PACK = HEAD + `
uniform sampler2D uS;
uniform int uMode, uNPal;
uniform vec3 uPal[64];
uniform vec3 uCa, uCb, uCc;
void main(){
  ivec2 p = cell();
  vec4 S = texelFetch(uS, p, 0);
  if (uMode == 2) {
    float m = max(S.x, max(S.y, S.z));
    if (m < .003) { o = vec4(m, 0., 0., 0.); return; }
    vec3 w = pow(S.xyz / m, vec3(4.));
    o = vec4(m, (uCa * w.x + uCb * w.y + uCc * w.z) * m / ((w.x + w.y + w.z) * 255.));
    return;
  }
  if (uMode == 4) {
    float hv = S.x * .15, fv = S.y, m = hv + fv;
    if (m < .01) { o = vec4(m, 0., 0., 0.); return; }
    float hot = clamp((fv - 1.5) * .4, 0., 1.);
    vec3 v = (uCa * hv + uCb * fv) / m;
    o = vec4(m, (v + (255. - v) * hot) / 255. * m);
    return;
  }
  if (uMode == 5) {
    // Termites: the grains, coloured by how crowded their mound is.
    float g = S.x;
    if (g < .5) { o = vec4(0.); return; }
    float f = clamp((S.y - .08) * 2., 0., 1.);
    o = vec4(1., uPal[int(floor(f * float(uNPal - 1) + .5))] / 255.);
    return;
  }
  o = vec4(S.x, S.yzw / 255.);
}`;
// Cells: the nearest two seeds to each cell, by looking at them all.
const SEEDS = HEAD + `
uniform sampler2D uSeeds;
uniform int uNS;
uniform float uC;
void main(){
  vec2 X = (vec2(cell()) + .5) * uC;
  float d1 = 1e30, d2 = 1e30;
  int j1 = -1, j2 = -1;
  for (int j = 0; j < uNS; j++) {
    vec4 S = texelFetch(uSeeds, ivec2(j % 1024, j / 1024), 0);
    if (S.w < .5) continue;
    vec2 d = S.xy - X;
    float q = dot(d, d);
    if (q < d1) { d2 = d1; j2 = j1; d1 = q; j1 = j; } else if (q < d2) { d2 = q; j2 = j; }
  }
  o = vec4(float(j1), float(j2), 0., 0.);
}`;
// 3D depth: how much each cell dims by its nearest particle around it (uIn: the max-filtered depth).
const DIM = HEAD + `
uniform sampler2D uIn;
uniform float uDepth, uFog;
void main(){
  float m = texelFetch(uIn, cell(), 0).x;
  float f = 1.;
  if (m >= 0.) {
    f = uDepth <= 1. ? 1. + (.3 + m * .7 - 1.) * uDepth : pow(.3 + m * .7, uDepth);
    if (uFog > 0.) { float g = clamp((1. - m - .2) / .55, 0., 1.); f *= 1. - uFog * .95 * g * g * (3. - 2. * g); }
  }
  o = vec4(f);
}`;
// Contours: the level over the ring spacing (kept on the GPU, uStep, eased toward the busiest spot's).
const STEP = HEAD + `
uniform sampler2D uMax, uStep;
uniform int uInit;
void main(){
  float want = max(.22, texelFetch(uMax, ivec2(0), 0).x / 8.5);
  float s = uInit == 1 ? .3 : texelFetch(uStep, ivec2(0), 0).x;
  o = vec4(s + (want - s) * .08);
}`;
const CONT_PACK = HEAD + `
uniform sampler2D uIn, uStep;
uniform float uNorm;
void main(){ o = vec4(texelFetch(uIn, cell(), 0).x * uNorm / texelFetch(uStep, ivec2(0), 0).x, 0., 0., 0.); }`;
// Frost: where the crystals are and a few random cells, sampled for the CPU's crystals.
const PROBE = HEAD + `
uniform sampler2D uM, uV, uD;
uniform sampler2D uAt;
uniform int uN;
uniform float uC, uNorm;
layout(location = 1) out vec4 o2;
void main(){
  int k = int(gl_FragCoord.x);
  o = vec4(0.); o2 = vec4(0.);
  if (k >= uN) return;
  vec2 q = texelFetch(uAt, ivec2(k, 0), 0).xy / uC - .5;
  vec4 V = bil(uV, q);
  o = vec4(bil(uM, q).x, V.xyz);
  vec4 D = texelFetch(uD, ivec2(floor(q + .5)), 0);
  o2 = vec4(D.x * uNorm, D.yzw * 255. / max(1e-6, D.x));
}`;

export class FieldSim {
  failed = false;
  gw = 0;
  gh = 0;
  private progs = new Map<string, Prog | null>();
  private vao: WebGLVertexArrayObject | null = null;
  private pool = new Map<string, T>();
  /** Bumped when the grids are made again (a new size): the looks start over. */
  gen = 0;
  constructor(readonly gl: WebGL2RenderingContext) {}

  private init() {
    if (this.vao || this.failed) return !this.failed;
    const gl = this.gl;
    if (!gl.getExtension('EXT_color_buffer_float')) {
      this.failed = true;
      return false;
    }
    gl.getExtension('OES_texture_float_linear');
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return true;
  }
  private prog(fs: string) {
    if (this.progs.has(fs)) return this.progs.get(fs)!;
    const gl = this.gl;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn('fieldsim', gl.getShaderInfoLog(s));
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, 'p');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      console.warn('fieldsim', gl.getProgramInfoLog(p));
      this.progs.set(fs, null);
      return null;
    }
    const u = new Map<string, { l: WebGLUniformLocation | null; t: number }>();
    const nU = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let k = 0; k < nU; k++) {
      const info = gl.getActiveUniform(p, k)!;
      const e = { l: gl.getUniformLocation(p, info.name), t: info.type };
      u.set(info.name, e);
      if (info.name.endsWith('[0]')) u.set(info.name.slice(0, -3), e);
    }
    const P = { p, u };
    this.progs.set(fs, P);
    return P;
  }

  /** Size the grids; false if the GPU can't. Changing the size starts every look over. */
  size(gw: number, gh: number) {
    if (!this.init()) return false;
    if (gw === this.gw && gh === this.gh) return true;
    const gl = this.gl;
    for (const t of this.pool.values()) (gl.deleteTexture(t.t), gl.deleteFramebuffer(t.f));
    for (const f of this.mrt.values()) gl.deleteFramebuffer(f);
    this.pool.clear();
    this.mrt.clear();
    this.gw = gw;
    this.gh = gh;
    this.gen++;
    return true;
  }
  /** Forget every grid (a new look): they start over, cleared. */
  reset() {
    const gl = this.gl;
    for (const t of this.pool.values()) (gl.deleteTexture(t.t), gl.deleteFramebuffer(t.f));
    for (const f of this.mrt.values()) gl.deleteFramebuffer(f);
    this.pool.clear();
    this.mrt.clear();
    this.gen++;
  }
  /** A grid by name (made the first time, cleared), RGBA floats; half floats when it's to be shaded (filterable). */
  tex(name: string, half = false, w = this.gw, h = this.gh): T {
    const key = `${name}|${w}x${h}`;
    let t = this.pool.get(key);
    if (t) return t;
    const gl = this.gl;
    const tx = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tx);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, half ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, half ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texStorage2D(gl.TEXTURE_2D, 1, half ? gl.RGBA16F : gl.RGBA32F, w, h);
    const f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    t = { t: tx, f, w, h };
    this.pool.set(key, t);
    return t;
  }
  /** Swap two named grids (a ping-pong pair). */
  swap(a: string, b: string, half = false) {
    const ka = `${a}|${this.gw}x${this.gh}`, kb = `${b}|${this.gw}x${this.gh}`;
    const A = this.tex(a, half), B = this.tex(b, half);
    this.pool.set(ka, B);
    this.pool.set(kb, A);
  }
  /** Fill a grid with one value. */
  fill(name: string, v: [number, number, number, number], half = false) {
    const t = this.tex(name, half);
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.f);
    gl.clearColor(v[0], v[1], v[2], v[3]);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }
  /** Send a grid from the CPU (4 floats a cell). */
  put(name: string, data: Float32Array) {
    const t = this.tex(name);
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, t.t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, t.w, t.h, gl.RGBA, gl.FLOAT, data.subarray(0, t.w * t.h * 4));
  }

  /** Run a pass into out (one grid, or several for MRT), reading tex; gn: the grid inside() means (out's size by default). */
  run(fs: string, out: T | T[], tex: Record<string, WebGLTexture>, U: SimU = {}, gn?: [number, number]) {
    const P = this.prog(HEAD_CHECK(fs));
    if (!P) return false;
    const gl = this.gl;
    const outs = Array.isArray(out) ? out : [out];
    gl.useProgram(P.p);
    let unit = 0;
    for (const [k, t] of Object.entries(tex)) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(P.u.get(k)?.l ?? null, unit);
      unit++;
    }
    gl.uniform2i(P.u.get('uGN')?.l ?? null, gn ? gn[0] : outs[0].w, gn ? gn[1] : outs[0].h);
    // Set by the uniform's own type, so arrays and vectors go as they are declared.
    const set = (k: string, v: number | readonly number[] | Float32Array) => {
      const e = P.u.get(k);
      if (!e || !e.l) return;
      const a = typeof v === 'number' ? [v] : (v as number[]);
      const f = a instanceof Float32Array ? a : new Float32Array(a);
      switch (e.t) {
        case gl.FLOAT: return gl.uniform1fv(e.l, f);
        case gl.FLOAT_VEC2: return gl.uniform2fv(e.l, f);
        case gl.FLOAT_VEC3: return gl.uniform3fv(e.l, f);
        case gl.FLOAT_VEC4: return gl.uniform4fv(e.l, f);
        case gl.INT: case gl.BOOL: return gl.uniform1iv(e.l, Int32Array.from(a));
        case gl.INT_VEC2: return gl.uniform2iv(e.l, Int32Array.from(a));
        case gl.INT_VEC3: return gl.uniform3iv(e.l, Int32Array.from(a));
        case gl.INT_VEC4: return gl.uniform4iv(e.l, Int32Array.from(a));
      }
    };
    for (const [k, v] of Object.entries(U.f ?? {})) set(k, v);
    for (const [k, v] of Object.entries(U.i ?? {})) set(k, v);
    if (outs.length === 1) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, outs[0].f);
    } else {
      // Several outputs: one framebuffer with them all.
      const key = outs.map((o) => this.idOf(o)).join(',');
      let f = this.mrt.get(key);
      if (!f) {
        f = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, f);
        outs.forEach((o, k) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + k, gl.TEXTURE_2D, o.t, 0));
        gl.drawBuffers(outs.map((_, k) => gl.COLOR_ATTACHMENT0 + k));
        this.mrt.set(key, f);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    }
    gl.viewport(0, 0, outs[0].w, outs[0].h);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    return true;
  }
  private mrt = new Map<string, WebGLFramebuffer>();
  private ids = new WeakMap<object, number>();
  private nextId = 1;
  private idOf(o: object) {
    let k = this.ids.get(o);
    if (!k) this.ids.set(o, (k = this.nextId++));
    return k;
  }

  /** Box blur src into dst (r cells, passes times), as fieldstyles.ts blur does, times k at the end. */
  blur(src: WebGLTexture, dst: string, r: number, passes: number, k = 1) {
    const a = this.tex('_bA'), b = this.tex('_bB');
    let from = src;
    for (let p = 0; p < passes; p++) {
      this.run(BLUR, a, { uIn: from }, { i: { uDir: [1, 0], uR: r }, f: { uK: 1 } });
      const last = p === passes - 1;
      const to = last ? this.tex(dst) : b;
      this.run(BLUR, to, { uIn: a.t }, { i: { uDir: [0, 1], uR: r }, f: { uK: last ? k : 1 } });
      from = b.t;
    }
    return this.tex(dst);
  }
  /** The largest (op 0) or sum (op 1) of a channel over a grid, as a 1 × 1 grid. */
  reduce(src: WebGLTexture, ch: number, op: number, name: string) {
    let w = this.gw, h = this.gh, from = src, k = 0;
    while (w > 1 || h > 1) {
      const nw = Math.max(1, Math.ceil(w / 2)), nh = Math.max(1, Math.ceil(h / 2));
      const to = this.tex(`${name}_r${k++}`, false, nw, nh);
      this.run(REDUCE, to, { uIn: from }, { i: { uSrc: [w, h], uOp: op, uCh: k === 1 ? ch : 0 } });
      from = to.t;
      w = nw;
      h = nh;
    }
    return from;
  }
  /** A pack: grid × k (4 channels), into a half-float grid FieldGL can shade. */
  pack(src: WebGLTexture, k: [number, number, number, number], name = '_pack') {
    const t = this.tex(name, true);
    this.run(PACK, t, { uIn: src }, { f: { uK: k } });
    return t;
  }
  mix(a: WebGLTexture, ka: number[], b: WebGLTexture, kb: number[], add: number[], out: T) {
    this.run(MIX, out, { uA: a, uB: b }, { f: { uKa: ka, uKb: kb, uAdd: add } });
  }

  /** 3D depth's dimming per cell from the nearest depth (z), r cells around. */
  dim(z: WebGLTexture, r: number, depth: number, fog: number) {
    const a = this.tex('_zA'), b = this.tex('_zB');
    this.run(MAXF, a, { uIn: z }, { i: { uDir: [1, 0], uR: r } });
    this.run(MAXF, b, { uIn: a.t }, { i: { uDir: [0, 1], uR: r } });
    const d = this.tex('_dimRaw');
    this.run(DIM, d, { uIn: b.t }, { f: { uDepth: depth, uFog: fog } });
    const out = this.blur(d.t, '_dim', Math.max(1, r >> 1), 1);
    const h = this.tex('_dimH', true);
    this.run(PACK, h, { uIn: out.t }, { f: { uK: [1, 1, 1, 1] } });
    return h;
  }

  // The looks' own passes (see fieldstyles.ts for each).
  advect(state: string, next: string, D: WebGLTexture, V: WebGLTexture | null, U: SimU) {
    this.run(ADVECT, this.tex(next), { uS: this.tex(state).t, uD: D, uV: V ?? D }, U);
    this.swap(state, next);
  }
  aurora(state: string, next: string, D: WebGLTexture, U: SimU) {
    this.run(AURORA, this.tex(next), { uS: this.tex(state).t, uD: D }, U);
    this.swap(state, next);
  }
  rainDrops(D: WebGLTexture, p: number, seed: number) {
    this.run(RAIN_DROP, this.tex('rainH2'), { uH: this.tex('rainH').t, uW: this.tex('rainW').t, uD: D }, { f: { uP: p, uSeed: seed }, i: { uOut: 0 } });
    this.run(RAIN_DROP, this.tex('rainW2'), { uH: this.tex('rainH').t, uW: this.tex('rainW').t, uD: D }, { f: { uP: p, uSeed: seed }, i: { uOut: 1 } });
    this.swap('rainH', 'rainH2');
    this.swap('rainW', 'rainW2');
  }
  /** The rings' colour fades (k), and comes out as FieldGL's second grid. */
  rainFade(k: number) {
    this.mix(this.tex('rainW').t, [k, k, k, k], this.tex('rainW').t, [0, 0, 0, 0], [0, 0, 0, 0], this.tex('rainW2'));
    this.swap('rainW', 'rainW2');
    const g = this.tex('_g', true);
    this.run(RAIN_PACK, g, { uW: this.tex('rainW').t });
    return g;
  }
  rainWave() {
    this.run(RAIN_WAVE, this.tex('rainH2'), { uH: this.tex('rainH').t });
    this.swap('rainH', 'rainH2');
  }
  /** fk: the pattern's feed and kill (fieldstyles.ts RD_PATTERNS). */
  turing(D: WebGLTexture, U: SimU, steps: number, fk: [number, number] = [0.0545, 0.062], renew: [number, number] = [0, 0]) {
    this.run(TURING_FEED, this.tex('tuL2'), { uL: this.tex('tuL').t, uD: D, uRD: this.tex('tuRD').t }, { ...U, i: { uOut: 0 } });
    this.run(TURING_FEED, this.tex('tuRD2'), { uL: this.tex('tuL').t, uD: D, uRD: this.tex('tuRD').t }, { ...U, i: { uOut: 1 } });
    this.swap('tuL', 'tuL2');
    this.swap('tuRD', 'tuRD2');
    for (let k = 0; k < steps; k++) {
      this.run(TURING_STEP, this.tex('tuRD2'), { uRD: this.tex('tuRD').t, uL: this.tex('tuL').t }, { f: { uFeed: fk[0], uKill: fk[1], uRenew: renew } });
      this.swap('tuRD', 'tuRD2');
    }
  }
  turingPack(mid: number[]) {
    const t = this.tex('_pack', true);
    this.run(TURING_PACK, t, { uRD: this.tex('tuRD').t, uL: this.tex('tuL').t }, { f: { uMid: mid } });
    return t;
  }
  /** One Lenia step: hb the habitat (blurred crowd), the life's sum (mass) and the habitat's peak as 1 × 1 grids. */
  lenia(hb: WebGLTexture, hmax: WebGLTexture, mass: WebGLTexture, seed: number, dtK: number) {
    const R = 7;
    if (!this.leSum) for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const r = Math.hypot(x, y) / R;
      if (r <= 0 || r >= 1) continue;
      const k = Math.exp(4 - 1 / (r * (1 - r)));
      if (k >= 1e-3) this.leSum += k;
    }
    const pick = this.tex('_lpick', false, 1, 1);
    this.run(LENIA_PICK, pick, { uHb: hb, uMass: mass }, { f: { uSeed: seed, uN: this.gw * this.gh } }, [this.gw, this.gh]);
    this.run(LENIA_STEP, this.tex('leA2'), { uA: this.tex('leA').t, uHb: hb, uMax: hmax, uPick: pick.t }, { f: { uT: dtK, uSeed: seed, uSum: this.leSum }, i: { uR: R } });
    this.swap('leA', 'leA2');
  }
  private leSum = 0;
  trail(state: string, next: string, D: WebGLTexture, X: WebGLTexture, mode: number, keep: number, pal: Float32Array, nPal: number, spots: Float32Array | null, nSpots: number) {
    this.run(TRAIL, this.tex(next), { uS: this.tex(state).t, uD: D, uX: X }, { f: { uKeep: keep, uPal: pal, ...(spots ? { uSpots: spots } : {}) }, i: { uMode: mode, uNPal: nPal, uNSpots: nSpots } });
    this.swap(state, next);
  }
  trailPack(src: WebGLTexture, mode: number, pal: Float32Array, nPal: number, ca: number[], cb: number[], cc: number[]) {
    const t = this.tex('_pack', true);
    this.run(TRAIL_PACK, t, { uS: src }, { f: { uPal: pal, uCa: ca, uCb: cb, uCc: cc }, i: { uMode: mode, uNPal: nPal } });
    return t;
  }
  private seedBuf = new Float32Array(1024 * 4);
  /** Up to 1024 seeds (x, y CSS px, colour, 1 to count) as a row for seeds(). */
  seedTex(data: Float32Array, ns: number) {
    ns = Math.min(1024, ns);
    this.seedBuf.fill(0);
    this.seedBuf.set(data.subarray(0, ns * 4));
    const t = this.tex('_seedRow', false, 1024, 1);
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, t.t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1024, 1, gl.RGBA, gl.FLOAT, this.seedBuf);
    return t.t;
  }
  /** Cells: the nearest two of ns seeds (a texture of x, y, colour, 1) to each cell. */
  seeds(seeds: WebGLTexture, ns: number, c: number) {
    const t = this.tex('_cells', true);
    this.run(SEEDS, t, { uSeeds: seeds }, { i: { uNS: ns }, f: { uC: c } });
    return t;
  }
  contours(blurred: WebGLTexture, norm: number, init: boolean) {
    const mx = this.reduce(blurred, 0, 0, 'ctMax');
    // The busiest spot, scaled (the blur's own sums are norm × these).
    const sc = this.tex('_ctMaxS', false, 1, 1);
    this.run(PACK, sc, { uIn: mx }, { f: { uK: [norm, norm, norm, norm] } });
    this.run(STEP, this.tex('ctStep2', false, 1, 1), { uMax: sc.t, uStep: this.tex('ctStep', false, 1, 1).t }, { i: { uInit: init ? 1 : 0 } });
    this.swap1('ctStep', 'ctStep2');
    const t = this.tex('_pack', true);
    this.run(CONT_PACK, t, { uIn: blurred, uStep: this.tex('ctStep', false, 1, 1).t }, { f: { uNorm: norm } });
    return t;
  }
  private swap1(a: string, b: string) {
    const ka = `${a}|1x1`, kb = `${b}|1x1`;
    const A = this.tex(a, false, 1, 1), B = this.tex(b, false, 1, 1);
    this.pool.set(ka, B);
    this.pool.set(kb, A);
  }
  // Frost's probes: read back a frame later (probeTake).
  private probePbo: WebGLBuffer | null = null;
  private probeSync: WebGLSync | null = null;
  private probeN = 0;
  private probeOut = new Float32Array(0);
  /** Sample M, the motion and the splat at up to 128 spots (x, y CSS px each). */
  probe(at: Float32Array, n: number, M: WebGLTexture, V: WebGLTexture, D: WebGLTexture, c: number, norm: number) {
    const gl = this.gl;
    n = Math.min(128, n);
    if (!n) return;
    const pos = this.tex('_probeAt', false, 128, 1);
    const buf = new Float32Array(128 * 4);
    for (let k = 0; k < n; k++) (buf[k * 4] = at[k * 2]), (buf[k * 4 + 1] = at[k * 2 + 1]);
    gl.bindTexture(gl.TEXTURE_2D, pos.t);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 128, 1, gl.RGBA, gl.FLOAT, buf);
    const o1 = this.tex('_probe1', false, 128, 1), o2 = this.tex('_probe2', false, 128, 1);
    this.run(PROBE, [o1, o2], { uM: M, uV: V, uD: D, uAt: pos.t }, { i: { uN: n }, f: { uC: c, uNorm: norm } }, [this.gw, this.gh]);
    if (!this.probePbo) {
      this.probePbo = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.probePbo);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, 128 * 4 * 4 * 2, gl.STREAM_READ);
    }
    if (this.probeSync) gl.deleteSync(this.probeSync);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.probePbo);
    gl.bindFramebuffer(gl.FRAMEBUFFER, o1.f);
    gl.readPixels(0, 0, 128, 1, gl.RGBA, gl.FLOAT, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, o2.f);
    gl.readPixels(0, 0, 128, 1, gl.RGBA, gl.FLOAT, 128 * 16);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.probeSync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    this.probeN = n;
  }
  /** Last frame's probes: per spot M, motion (u, v, weight) then level and colour (0..255); null until there are some. */
  probeTake() {
    const gl = this.gl;
    if (!this.probeSync || !this.probePbo) return null;
    if (this.probeOut.length < 128 * 8) this.probeOut = new Float32Array(128 * 8);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.probePbo);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, this.probeOut);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.deleteSync(this.probeSync);
    this.probeSync = null;
    return { n: this.probeN, a: this.probeOut.subarray(0, 512), b: this.probeOut.subarray(512, 1024) };
  }

  // The context is the renderer's: keep what it expects.
  save() {
    const gl = this.gl;
    const st = {
      fb: gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null,
      vp: gl.getParameter(gl.VIEWPORT) as Int32Array,
      blend: gl.isEnabled(gl.BLEND),
      scissor: gl.isEnabled(gl.SCISSOR_TEST),
      prog: gl.getParameter(gl.CURRENT_PROGRAM) as WebGLProgram | null,
      vao: gl.getParameter(gl.VERTEX_ARRAY_BINDING) as WebGLVertexArrayObject | null,
      unit: gl.getParameter(gl.ACTIVE_TEXTURE) as number,
      cc: gl.getParameter(gl.COLOR_CLEAR_VALUE) as Float32Array,
    };
    gl.disable(gl.BLEND);
    gl.disable(gl.SCISSOR_TEST);
    return () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, st.fb);
      gl.viewport(st.vp[0], st.vp[1], st.vp[2], st.vp[3]);
      if (st.blend) gl.enable(gl.BLEND);
      if (st.scissor) gl.enable(gl.SCISSOR_TEST);
      gl.useProgram(st.prog);
      gl.bindVertexArray(st.vao);
      gl.activeTexture(st.unit);
      gl.clearColor(st.cc[0], st.cc[1], st.cc[2], st.cc[3]);
    };
  }
}
// Every pass starts with the shared head (most do already).
const HEAD_CHECK = (fs: string) => (fs.startsWith('#version') ? fs : HEAD + fs);
