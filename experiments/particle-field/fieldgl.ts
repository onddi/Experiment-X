// Field surfaces on the GPU: Liquid, Lava, Ferrofluid and Smoke shaded per
// screen pixel. The CPU still builds the coarse density grid (that's the
// physics); this reads it with a smooth cubic filter and finds the surface,
// its edge, its light and its fine detail at full resolution, so edges are
// crisp, shines are pinpoints and nothing looks like a stretched-up grid.

export type GpuFieldStyle = 'liquid' | 'lava' | 'ferro' | 'smoke' | 'terrain' | 'caustics' | 'dye' | 'rain' | 'contours' | 'cells';
const MODE: Record<GpuFieldStyle, number> = { liquid: 0, lava: 1, ferro: 2, smoke: 3, terrain: 4, caustics: 5, dye: 6, rain: 7, contours: 8, cells: 9 };

/**
 * The other styles' extras. g: a second grid like the first (Rain's drop
 * colours; Cells' nearest two seeds per cell). seeds: x, y, colour, 0 per
 * seed. fl, k, k2: Dye's look (see the shader). mid: the palette's middle
 * colour (0..1); pal: the palette (0..255).
 */
export type FieldGLExtra = {
  g?: Float32Array | null;
  /** g already on the GPU (this context's), instead. */
  gTex?: WebGLTexture | null;
  seeds?: Float32Array | null;
  nSeed?: number;
  fl?: number;
  k?: readonly number[];
  k2?: readonly number[];
  mid?: readonly number[];
  pal?: readonly (readonly number[])[];
};

export type FieldGLParams = {
  t: number;
  /** 3D depth: how much each grid cell dims (1 stays as it is), or null. */
  dim?: Float32Array | null;
  /** The same already on the GPU (this context's; its first channel), instead. */
  dimTex?: WebGLTexture | null;
  /** Rings from the finger: x, y (CSS px), age (s), 0 each; nRip of them (up to 8). */
  rip?: Float32Array;
  nRip?: number;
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
  /** Light & material: the material (its index, 0 none), how raised, the second light and contact shade. */
  mat: number;
  relief: number;
  rim: number;
  rimC: readonly number[];
  ao: number;
  /** What mirrors reflect: 1 with a sky (its top and bottom colours), else 0 for a studio sky. */
  sky: number;
  skyA: readonly number[];
  skyB: readonly number[];
} & FieldGLExtra;

const VS = `#version 300 es
in vec2 p; out vec2 vUv;
void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform float uOut; // drawn straight onto a shared picture: its opacity
uniform sampler2D uF, uRamp, uZ;
uniform int uDim;
uniform int uMode, uLampOn, uLight;
uniform vec2 uView, uGrid, uLamp;
uniform vec3 uLampC;
uniform float uCell, uT, uS, uSoft, uBass, uCaus;
uniform int uMat, uSky;
uniform float uRelief, uRim, uAO;
uniform vec3 uRimC, uSkyA, uSkyB;
uniform vec4 uRip[8];
uniform int uNRip;
// Rings spreading out from the finger: the surface's slope (x, y) and height (z).
vec3 ripple(vec2 css){
  vec3 g = vec3(0.);
  for (int i = 0; i < 8; i++) {
    if (i >= uNRip) break;
    vec2 d = css - uRip[i].xy;
    float r = length(d), age = uRip[i].z, front = age * 210.;
    float x = (r - front) / 38.;
    float w = exp(-age * 1.5) * exp(-x * x) * smoothstep(0., 30., r + 10.);
    float ph = (r - front) * .16;
    g += vec3(d / max(r, 1e-3) * cos(ph), sin(ph)) * w;
  }
  return g;
}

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
vec3 hueTurn(vec3 c, float a){ const vec3 k = vec3(.57735); float co = cos(a); return c * co + cross(k, c) * sin(a) + k * dot(k, c) * (1. - co); }
// What a mirror facing R sees (y down, as on screen): the sky when one is on,
// else a pale studio sky over a dark floor, split by a crisp horizon.
vec3 envAt(vec3 R){
  float y = -R.y + .12 * R.x;
  if (uSky == 1) {
    vec3 skyc = mix(uSkyB * 1.3, uSkyA * 1.1, pow(clamp(y, 0., 1.), .6)) + smoothstep(.6, 1., y) * .2;
    vec3 ground = mix(uSkyB, uSkyA, .4) * (.28 + .45 * exp(y * 6.));
    return mix(ground, skyc, smoothstep(-.03, .03, y));
  }
  vec3 skyc = mix(vec3(.55, .62, .72), vec3(1.), smoothstep(.1, .8, y));
  vec3 ground = vec3(.06, .055, .05) + vec3(.1) * smoothstep(-.6, -.05, y);
  return mix(ground, skyc, smoothstep(-.02, .02, y));
}
// Light & material on a field surface: the chosen material, lit from the
// light, with the second light and contact shade. rgb, and how solid it is
// (glass, soap and ice let what's behind show through).
vec4 matShade(vec3 col, vec3 n, vec3 L, vec2 css, float thick){
  vec3 H = normalize(L + vec3(0., 0., 1.));
  float dif = max(dot(n, L), 0.), nh = max(dot(n, H), 0.);
  float rim = pow(clamp(1. - n.z, 0., 1.), 1.5);
  vec3 env = envAt(reflect(vec3(0., 0., -1.), n));
  float fr = .04 + .96 * pow(1. - n.z, 4.);
  float lum = max(col.r, max(col.g, col.b));
  int mt = uMat;
  if (mt == 10) {
    // Mixed: each colour picks its own material.
    vec3 q = col / max(lum, .02);
    float hu = fract(atan(1.732 * (q.g - q.b), 2. * q.r - q.g - q.b) / 6.2832 + 1.);
    mt = int[5](2, 3, 6, 7, 1)[int(hu * 5.) % 5];
  }
  vec3 s; float a = 1.;
  if (mt == 1) s = mix(col, vec3(lum), .3) * (.45 + .65 * dif);
  else if (mt == 2) s = col * (.12 + 1.05 * dif) + pow(nh, 80.) * 1.2 + rim * col * .4 + env * fr * .3;
  else if (mt == 3) s = env * mix(col, vec3(1.), .55) * (.75 + .35 * dif) + pow(nh, 120.) * 1.3;
  else if (mt == 4) {
    s = col * .2 + env * fr * 1.1 + pow(nh, 90.) * 1.2 + max(hueTurn(vec3(1., .35, .35), n.x * 6. + n.y * 4.), 0.) * rim * .35;
    a = clamp(.25 + fr * .9 + .25 * (1. - exp(-thick)), 0., 1.);
  }
  else if (mt == 5) { s = max(hueTurn(col, n.x * 5. + n.y * 4. + uT * .3), 0.) * (.5 + .7 * dif) + pow(nh, 60.) * .8; a = .8; }
  else if (mt == 6) s = mix(col, vec3(1.), .12) * (.3 + .5 * dif) + max(hueTurn(vec3(.9, .6, .75), (n.x + n.y) * 3.5), 0.) * (.05 + .45 * rim) + pow(nh, 40.) * .35;
  else if (mt == 7) s = col * (.1 + .18 * dif) + col * rim * 1.7 + mix(col, vec3(1.), .4) * pow(rim, 3.) * .5;
  else if (mt == 8) s = col * (.5 + .6 * dif) * (1. - .45 * rim) + pow(nh, 200.) * 1.5 + pow(nh, 30.) * .12;
  else {
    s = mix(col, vec3(.6, .8, 1.), .5) * (.12 + .25 * dif) + rim * vec3(.6, .85, 1.) * .55 + env * fr * .6 + pow(nh, 90.) * .8;
    a = clamp(.35 + fr + rim * .5, 0., 1.);
  }
  s *= uLampOn == 1 ? uLampC : vec3(1.);
  if (uRim > 0.) {
    // The second light, from behind: it outlines the edges facing away from the first.
    vec2 away = normalize(css - (uLampOn == 1 ? uLamp : vec2(0.)) + 1e-4);
    s += uRimC * pow(rim, .9) * max(dot(normalize(n.xy + 1e-4), away), 0.) * uRim * 3.;
  }
  // Contact shade: deep, packed places are darker.
  if (uAO > 0.) s *= 1. - uAO * .6 * smoothstep(.8, 2.5, thick);
  return vec4(s, a);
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

void shade(){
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
    if (uNRip > 0) { vec2 rg = ripple(css).xy * .16; gx += rg.x; gy += rg.y; }
    float bump = uMat > 0 ? 3.2 * (.5 + uRelief) : 3.2;
    vec3 n = normalize(vec3(-gx * bump, -gy * bump, 1.));
    vec3 L = lightDir(css), H = normalize(L + vec3(0., 0., 1.));
    vec3 c;
    if (uMat > 0) {
      vec4 m = matShade(col, n, L, css, D);
      c = m.rgb;
      a *= m.a;
    } else {
      float on = float(uLampOn);
      float diff = mix(.42, .22, on) + mix(.68, .95, on) * max(0., dot(n, L));
      float spec = pow(max(0., dot(n, H)), 60.) * (uLight == 1 ? .6 : 1.) + pow(max(0., dot(n, H)), 12.) * .08;
      c = (col * diff + spec) * tint();
    }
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
    if (uMat > 0) {
      // The cooled crust takes the material; the heat still glows through it.
      vec3 crust = texture(uRamp, vec2(.3, .5)).rgb * 1.6 + .04;
      vec3 sh = matShade(crust, n, L, css, D).rgb;
      c = mix(sh, c, clamp((heat - .12) * 3., 0., 1.));
    } else if (uLampOn == 1) c += (max(0., dot(n, L)) * .1 + pow(max(0., dot(n, H)), 24.) * .45) * cool * uLampC;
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
    if (uMat > 0) {
      // A material on ferrofluid: its dark body takes on the palette a little.
      vec4 m = matShade(mix(vec3(base * 2.), col, .35), n, L, css, D);
      c = m.rgb;
      a *= m.a;
    }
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
    if (uLampOn == 1) {
      // Lit smoke: light comes through it from the lamp, so the side towards
      // the light is bright and the far side sits in its own shade; edges
      // with the light behind them glow (a silver lining), in the light's colour.
      vec2 toL = normalize(uLamp - css + 1e-4);
      float stp = max(10., uS * 5.), occ = 0.;
      for (int i = 1; i <= 5; i++) occ += field(css + toL * stp * float(i)).r;
      float T = exp(-occ * .3);
      vec2 g = vec2(field(css + vec2(e, 0.)).r - field(css - vec2(e, 0.)).r, field(css + vec2(0., e)).r - field(css - vec2(0., e)).r);
      float lining = pow(clamp(dot(normalize(g + 1e-5), -toL), 0., 1.), 2.) * (1. - exp(-D * 3.)) * thin;
      vec3 lc = uLampC;
      c = col * lift * (.3 + .95 * T) * lc + lc * lining * .9 * T + lc * T * .08;
      // Each material gives the smoke its own character.
      // A wider gradient for the material, so thin gaps read as soft folds, not grooves.
      float e3 = e * 3.;
      vec2 gw = vec2(field(css + vec2(e3, 0.)).r - field(css - vec2(e3, 0.)).r, field(css + vec2(0., e3)).r - field(css - vec2(0., e3)).r) / 3.;
      vec3 n = normalize(vec3(-gw * 1.5, 1.));
      float rimN = pow(clamp(1. - n.z, 0., 1.), 1.2);
      float lum = max(col.r, max(col.g, col.b));
      int mt = uMat;
      if (mt == 10) {
        vec3 q = col / max(lum, .02);
        float hu = fract(atan(1.732 * (q.g - q.b), 2. * q.r - q.g - q.b) / 6.2832 + 1.);
        mt = int[5](2, 3, 6, 7, 1)[int(hu * 5.) % 5];
      }
      if (mt == 1) { c = mix(c, vec3(dot(c, vec3(.33))), .4) * (.8 + .25 * T); a = min(1., a * 1.15); }
      else if (mt == 2) { c = c * 1.08 + lc * T * (pow(lining, .5) * .35 + pow(max(dot(n, normalize(lightDir(css) + vec3(0., 0., 1.))), 0.), 40.) * .9); }
      else if (mt == 3) c = mix(c, envAt(reflect(vec3(0., 0., -1.), n)) * mix(col, vec3(1.), .6) * (.9 + .8 * T) * lc + lc * (rimN * .6 + T * .25), .65);
      else if (mt == 4) { a *= .55; c += max(hueTurn(vec3(1., .4, .4), n.x * 5. + n.y * 4. + uT * .2), 0.) * rimN * .7 + envAt(reflect(vec3(0., 0., -1.), n)) * rimN * .3; }
      else if (mt == 5) c = max(hueTurn(c * 1.1, w * 4. + D * 2. + uT * .3), 0.);
      else if (mt == 6) c = mix(c, vec3(lum) * lc, .35) + max(hueTurn(vec3(.9, .6, .75), w * 3. + D * 2. + uT * .15), 0.) * (.25 * T + .45 * rimN);
      else if (mt == 7) c = c * .5 + mix(col, lc, .3) * (lining * 2.6 + thin * .9 + rimN * 1.2) * (.3 + T);
      else if (mt == 8) { c = mix(c, vec3(.92, .9, .86) * (.4 + .7 * T) * lc, .45); a = min(1., a * 1.35); }
      else if (mt == 9) { c = mix(c, vec3(.7, .88, 1.) * (.35 + .8 * T), .5) + vec3(.8, .95, 1.) * rimN * .3; a *= .8; }
      // The second light, from behind: it outlines the edges facing away from the first.
      if (uRim > 0.) c += uRimC * pow(clamp(dot(normalize(g + 1e-5), toL), 0., 1.), 2.) * (1. - exp(-D * 3.)) * uRim * 1.2;
      if (uAO > 0.) c *= 1. - uAO * .5 * smoothstep(.5, 2., D);
      c = min(c, 1.);
      a = min(1., a * (1. + .3 * T));
    }
    o = vec4(c * a, a);
  }
}

// ---- The other field styles, drawn from their grids at full resolution ----
uniform sampler2D uG, uSeeds;
uniform int uFl, uNPal, uNSeed;
uniform vec4 uK, uK2;
uniform vec3 uMid;
uniform sampler2D uPalT;
vec3 palAt(int i){ return texelFetch(uPalT, ivec2(clamp(i, 0, max(uNPal, 1) - 1), 0), 0).rgb; }
vec3 pal(float f){ int n = max(uNPal, 1); return palAt(int(floor(clamp(f, 0., 1.) * float(n - 1) + .5))); }
vec4 field2(vec2 css){
  vec2 uv = css / uCell - .5;
  vec2 f = fract(uv); uv -= f;
  vec4 xc = cubic(f.x), yc = cubic(f.y);
  vec4 c = uv.xxyy + vec2(-.5, 1.5).xyxy;
  vec4 s = vec4(xc.xz + xc.yw, yc.xz + yc.yw);
  vec4 off = (c + vec4(xc.yw, yc.yw) / s) / uGrid.xxyy;
  vec4 s0 = texture(uG, off.xz), s1 = texture(uG, off.yz), s2 = texture(uG, off.xw), s3 = texture(uG, off.yw);
  float sx = s.x / (s.x + s.y), sy = s.z / (s.z + s.w);
  return mix(mix(s3, s2, sx), mix(s1, s0, sx), sy);
}
void shade2(vec2 css){
  float e = uCell;
  if (uMode == 4) {
    // Terrain: sea, sand, grass, forest, rock and snow by height, lit from
    // the top left, with a fine contour line every tenth of the height.
    float D = field(css).r;
    float h = 1. - exp(-D * .55);
    if (h < .08) {
      float k = h / .08, sh = .04 * wob(css / e * .5, uT * .8);
      o = vec4(vec3(18. + 30. * k, 40. + 60. * k + 20. * sh, 80. + 70. * k + 30. * sh) / 255., 1.);
      // The shore: a pixel-sharp line of surf where sand starts.
      return;
    }
    float hx = (1. - exp(-field(css + vec2(e, 0.)).r * .55)) - (1. - exp(-field(css - vec2(e, 0.)).r * .55));
    float hy = (1. - exp(-field(css + vec2(0., e)).r * .55)) - (1. - exp(-field(css - vec2(0., e)).r * .55));
    vec3 n = normalize(vec3(-hx * 7., -hy * 7., 1.));
    float shade = clamp(.45 + .75 * dot(n, vec3(-.5, -.6, .62)), 0., 1.);
    vec3 C = h < .12 ? vec3(214., 200., 150.) : h < .32 ? vec3(88., 150., 70.) : h < .52 ? vec3(44., 104., 52.) : h < .72 ? vec3(128., 112., 96.) : vec3(240., 242., 248.);
    float f = h * 10.;
    // (none on flat tops, where the level barely changes)
    float gl = length(vec2(hx, hy)) * .5;
    float line = clamp(1. - abs(f - floor(f + .5)) / max(gl * 10. / e * 1.1, 1e-4), 0., 1.) * .25 * smoothstep(.001, .006, gl);
    o = vec4(C / 255. * shade * (1. - line), 1.);
    return;
  }
  if (uMode == 5) {
    // Caustics: a net of bright lines on a pool floor, tighter where it's busy.
    vec4 F = field(css);
    float D = F.r;
    float pres = 1. - exp(-D * 1.2);
    vec2 P = css / 3.;
    float ph = (uNRip > 0 ? ripple(css).z * 1.4 : 0.) + pres * 2.4 + 1.1 * sin(P.x * .11 + uT * .9 + cos(P.y * .07 - uT * .4)) + 1.1 * cos(P.y * .1 - uT * .7 + sin(P.x * .05 + uT * .3));
    float l1 = pow(1. - abs(sin(ph * 2.2)), 9.), l2 = pow(1. - abs(sin(ph * 3.1 + 1.7 + uT * .2)), 9.);
    float bright = min(1.4, (l1 + l2 * .7) * (.45 + .9 * pres));
    vec3 lc = D > .01 ? F.gba / D : uMid;
    o = vec4(min(uMid * .16 + lc * .12 * pres + (lc * .5 + .5) * bright, 1.), 1.);
    return;
  }
  if (uMode == 7) {
    // Rain on water: rings lit from the top left, in the colour of their drops.
    float hx = field(css + vec2(e, 0.)).r - field(css - vec2(e, 0.)).r;
    float hy = field(css + vec2(0., e)).r - field(css - vec2(0., e)).r;
    vec3 n = normalize(vec3(-hx * .9, -hy * .9, 1.));
    float lit = dot(n, vec3(-.45, -.55, .7));
    float spec = max(0., lit - .7) * 3.3, dark = max(0., .7 - lit) * 1.6;
    vec4 G = field2(css);
    float tn = G.r > .02 ? min(1., G.r) : 0.;
    vec3 dc = G.r > .02 ? G.gba / G.r : vec3(1.);
    vec3 base = uLight == 1 ? uMid * .35 + vec3(150., 160., 170.) / 255. : uMid * .12 + vec3(6., 12., 22.) / 255.;
    float sh = .04 * wob(css / e * .3, uT * .4);
    o = vec4(min(base * (1. + sh - dark) + (dc * tn + (1. - tn)) * spec * .8, 1.), 1.);
    return;
  }
  if (uMode == 8) {
    // Contours: lines of equal density, each level the next palette colour,
    // a pixel-sharp line whatever the grid.
    float D = field(css).r, step = uK.x;
    float f = D / step, j = floor(f + .5);
    if (D < step * .5 || j < 1.) { o = vec4(0.); return; }
    float lj = min(8., j);
    float g = max(length(vec2(dFdx(f), dFdy(f))), 1e-4);
    float dist = abs(f - j) / g;
    float wpx = (mod(lj, 4.) == 0. ? .62 : .42) * e * .8 + .45;
    float a = clamp(wpx - dist + .5, 0., 1.);
    // Rings closer than a few pixels blend to their average, not moiré.
    a = mix(clamp(2. * wpx * g, 0., 1.), a, smoothstep(2.5, 6., 1. / g));
    a *= (uLight == 1 ? .6 : .5) + .5 * (lj - 1.) / 7.;
    o = vec4(pal((lj - 1.) / 7.) * a, a);
    return;
  }
  if (uMode == 9) {
    // Cells and stained glass: the nearest two seeds, found per pixel among
    // the ones the grid around it named, so walls and lead are crisp lines.
    vec2 gc = floor(css / e);
    float d1 = 1e9, d2 = 1e9; int j1 = -1, j2 = -1;
    for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) {
      ivec2 q = clamp(ivec2(gc) + ivec2(xx, yy), ivec2(0), ivec2(uGrid) - 1);
      vec4 J = texelFetch(uF, q, 0);
      for (int k = 0; k < 2; k++) {
        int j = int(k == 0 ? J.r : J.g);
        if (j < 0 || j == j1 || j == j2) continue;
        vec4 S = texelFetch(uSeeds, ivec2(j % 1024, j / 1024), 0);
        float q2 = dot(S.xy - css, S.xy - css);
        if (q2 < d1) { d2 = d1; j2 = j1; d1 = q2; j1 = j; } else if (q2 < d2) { d2 = q2; j2 = j; }
      }
    }
    if (j1 < 0) { o = vec4(0.); return; }
    vec4 S1 = texelFetch(uSeeds, ivec2(j1 % 1024, j1 / 1024), 0);
    vec3 col = palAt(int(S1.z));
    float B = uK.x, s = uS;
    float ew = j2 >= 0 ? (d2 - d1) / max(1e-3, distance(texelFetch(uSeeds, ivec2(j2 % 1024, j2 / 1024), 0).xy, S1.xy)) : B;
    float r1 = sqrt(d1);
    if (uFl == 1) {
      float lead = max(1.6, s * .9);
      float inLead = clamp(1. - (ew * .5 - lead), 0., 1.);
      float sun = .55 + .45 * clamp(1. - css.x / uView.x * .6 - css.y / uView.y * .6 + .3, 0., 1.);
      float ripple = .86 + .14 * wob(vec2(css.x * .11 + S1.z * 7., css.y * .11 + float(j1)), uT * .15);
      float rim = 1. - .35 * clamp(1. - (ew * .5 - lead) / (e * 4. + lead * 2.), 0., 1.);
      vec3 lc = (uLight == 1 ? vec3(40., 38., 36.) : vec3(18., 16., 14.)) / 255.;
      o = vec4(mix(min(col * sun * ripple * rim * (uLight == 1 ? 1. : 1.12), 1.), lc, inLead), 1.);
      return;
    }
    float nuc = max(2., s * 1.6);
    float glow = .28 + .4 * pow(clamp(1. - r1 / (B * .75), 0., 1.), 2.);
    float core = clamp(nuc - r1 + .5, 0., 1.);
    float wall = clamp(1. - (ew - 2.2) / 1.2, 0., 1.);
    vec3 c = col * (glow + core * (1. - glow));
    if (uLight == 1) {
      c = 1. - (1. - col) * (.35 + .4 * core);
      c = mix(c, col * .45, wall);
    } else c = mix(c, min(col * .6 + 110. / 255., 1.), wall);
    o = vec4(c * .92, .92);
    return;
  }
  // Dye (mode 6): a level and its colour, for the trails, washes, glows and
  // growths. The look is set by a few numbers (see FieldDye).
  vec2 p = css;
  if ((uFl & 8) != 0) p.x += sin(css.y / e * .035 + uT * .7 + css.x / e * .012) * 2.5 * e;
  vec4 F = field(p);
  float v = F.r;
  if (v < uK.w) { o = vec4(0.); return; }
  vec3 col = (uFl & 16) != 0 ? uMid : F.gba / max(v, 1e-4);
  float a;
  if ((uFl & 1) != 0) {
    // Flames: hotter is brighter, along the heat ramp.
    float w = 1. - exp(-v * uK.x);
    col = texture(uRamp, vec2(clamp(.1 + w * .9, 0., 1.) * (255. / 256.) + .5 / 256., .5)).rgb;
    a = clamp(w * 1.8, 0., 1.);
  } else if (uK.z > 0.) a = clamp((v - uK.z) * uK.x, 0., 1.);
  else a = 1. - exp(-v * uK.x);
  a *= uK.y;
  if ((uFl & 2) != 0) col = pal(v);
  if ((uFl & 4) != 0) {
    // Lit like a relief: ridges catch the light from the top left.
    float gx = field(p + vec2(e, 0.)).r - field(p - vec2(e, 0.)).r;
    float gy = field(p + vec2(0., e)).r - field(p - vec2(0., e)).r;
    col = min(col * (uK2.z + clamp(.75 - (gx + gy) * 3., 0., 1.) * .55), 1.);
  }
  if (uK2.y > 0.) col += (1. - col) * clamp((v - uK2.x) * uK2.y, 0., 1.);
  if (uK2.w > 0.) col *= uK2.w;
  if ((uFl & 8) != 0) a *= .55 + .45 * sin(css.x * .25 + 3. * sin(uT * .35 + css.x * .02));
  o = vec4(min(col, 1.) * a, a);
}

// 3D depth: each spot dims by how far back its particles are, as the
// particle styles do.
void main(){
  vec2 css = vec2(vUv.x, 1. - vUv.y) * uView;
  if (uMode >= 4) shade2(css);
  else shade();
  if (uLampOn == 1 && (uMode == 0 || uMode == 2) && o.a < .999) {
    // Under Light & material's light, Liquid and Ferrofluid cast a soft
    // shadow on what's behind them, away from the light.
    vec3 L = lightDir(css);
    vec2 dir = normalize(L.xy + 1e-4);
    float dist = (8. + 16. * uRelief) * (1.4 - L.z);
    float th = uMode == 0 ? .5 : .35;
    float sh = 0.;
    for (int i = 0; i < 3; i++) sh += smoothstep(th - .3, th + .25, field(css + dir * dist * (.7 + .3 * float(i))).r);
    sh = sh / 3. * (uLight == 1 ? .32 : .5);
    o += vec4(0., 0., 0., sh) * (1. - o.a);
  }
  if (uDim == 1) o *= texture(uZ, vec2(vUv.x, 1. - vUv.y) * uView / uCell / uGrid).r;
  o *= uOut;
}`;

/** Where to draw when the GPU picture is shared (FieldGL with a context): its framebuffer, size, blend and opacity. */
export type FieldInto = { fbo: WebGLFramebuffer; w: number; h: number; add: boolean; alpha: number };

export class FieldGL {
  /** shared: draw in this context, straight onto its picture (draw's into), not a canvas of its own. */
  constructor(private shared: WebGL2RenderingContext | null = null) {}
  private vao: WebGLVertexArrayObject | null = null;
  readonly canvas = document.createElement('canvas');
  private gl: WebGL2RenderingContext | null = null;
  private prog: WebGLProgram | null = null;
  private tex: WebGLTexture | null = null;
  private ramp: WebGLTexture | null = null;
  private ztex: WebGLTexture | null = null;
  private gtex: WebGLTexture | null = null;
  private stex: WebGLTexture | null = null;
  private gw2 = 0;
  private gh2 = 0;
  private sw2 = 0;
  private sh2 = 0;
  private ptex: WebGLTexture | null = null;
  private palFor: unknown = null;
  private zw = 0;
  private zh = 0;
  private u = new Map<string, WebGLUniformLocation | null>();
  private tw = 0;
  private th = 0;
  private rampFor: unknown = null;
  failed = false;

  private init() {
    if (this.gl || this.failed) return !!this.gl;
    const gl = this.shared ?? this.canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false });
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
    for (const n of ['uOut', 'uRip[0]', 'uNRip', 'uPalT', 'uG', 'uSeeds', 'uFl', 'uNPal', 'uNSeed', 'uK', 'uK2', 'uMid', 'uF', 'uRamp', 'uZ', 'uDim', 'uMode', 'uLampOn', 'uLight', 'uView', 'uGrid', 'uLamp', 'uLampC', 'uCell', 'uT', 'uS', 'uSoft', 'uBass', 'uCaus', 'uMat', 'uSky', 'uRelief', 'uRim', 'uAO', 'uRimC', 'uSkyA', 'uSkyB']) this.u.set(n, gl.getUniformLocation(p, n));
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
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
    this.ztex = mk();
    this.gtex = mk();
    this.ptex = mk();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    this.stex = mk();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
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
  draw(style: GpuFieldStyle, data: Float32Array | WebGLTexture, gw: number, gh: number, cell: number, w: number, h: number, dpr: number, P: FieldGLParams, into: FieldInto | null = null): HTMLCanvasElement | true | null {
    if (!this.init()) return null;
    const gl = this.gl!;
    if (into && !this.shared) into = null;
    // Shared: the context is the renderer's, so put back what it expects.
    const fb0 = into ? (gl.getParameter(gl.FRAMEBUFFER_BINDING) as WebGLFramebuffer | null) : null;
    const flip0 = into ? (gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL) as boolean) : false;
    const pre0 = into ? (gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) as boolean) : false;
    if (into) {
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.bindFramebuffer(gl.FRAMEBUFFER, into.fbo);
      gl.viewport(0, 0, into.w, into.h);
    } else {
      // Very big screens: shade at up to 2× CSS px, it's sharp enough and keeps the cost sane.
      const k = Math.min(dpr, 2);
      const cw = Math.max(1, Math.round(w * k));
      const ch = Math.max(1, Math.round(h * k));
      if (this.canvas.width !== cw || this.canvas.height !== ch) {
        this.canvas.width = cw;
        this.canvas.height = ch;
      }
      gl.viewport(0, 0, cw, ch);
    }
    gl.useProgram(this.prog);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    // A grid made on the GPU (FieldSim) is shaded as it is.
    if (!(data instanceof Float32Array)) gl.bindTexture(gl.TEXTURE_2D, data);
    else {
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      if (gw !== this.tw || gh !== this.th) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gw, gh, 0, gl.RGBA, gl.FLOAT, data.subarray(0, gw * gh * 4));
        this.tw = gw;
        this.th = gh;
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gw, gh, gl.RGBA, gl.FLOAT, data.subarray(0, gw * gh * 4));
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.ramp);
    const u = (n: string) => this.u.get(n) ?? null;
    if (P.dimTex) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, P.dimTex);
    } else if (P.dim) {
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.ztex);
      const zd = P.dim.subarray(0, gw * gh);
      if (gw !== this.zw || gh !== this.zh) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, gw, gh, 0, gl.RED, gl.FLOAT, zd);
        this.zw = gw;
        this.zh = gh;
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gw, gh, gl.RED, gl.FLOAT, zd);
    }
    gl.uniform1i(u('uZ'), 2);
    if (P.gTex) {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, P.gTex);
    } else if (P.g) {
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.gtex);
      const gd = P.g.subarray(0, gw * gh * 4);
      if (gw !== this.gw2 || gh !== this.gh2) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gw, gh, 0, gl.RGBA, gl.FLOAT, gd);
        this.gw2 = gw;
        this.gh2 = gh;
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gw, gh, gl.RGBA, gl.FLOAT, gd);
    }
    if (P.seeds && P.nSeed) {
      // One row of up to 1024 seeds a row, as exact floats.
      gl.activeTexture(gl.TEXTURE4);
      gl.bindTexture(gl.TEXTURE_2D, this.stex);
      const sw = Math.min(1024, P.nSeed), sh = Math.ceil(P.nSeed / 1024);
      const sd = P.seeds.subarray(0, sw * sh * 4);
      if (sw !== this.sw2 || sh !== this.sh2) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, sw, sh, 0, gl.RGBA, gl.FLOAT, sd);
        this.sw2 = sw;
        this.sh2 = sh;
      } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, sw, sh, gl.RGBA, gl.FLOAT, sd);
    }
    gl.uniform1i(u('uG'), 3);
    gl.uniform1i(u('uSeeds'), 4);
    gl.uniform1i(u('uNSeed'), P.nSeed ?? 0);
    gl.uniform1i(u('uFl'), P.fl ?? 0);
    const kk = P.k ?? [0, 0, 0, 0], k2 = P.k2 ?? [0, 0, 0, 0];
    gl.uniform4f(u('uK'), kk[0], kk[1], kk[2], kk[3]);
    gl.uniform4f(u('uK2'), k2[0], k2[1], k2[2], k2[3]);
    const mid = P.mid ?? [1, 1, 1];
    gl.uniform3f(u('uMid'), mid[0], mid[1], mid[2]);
    const pal = P.pal ?? [];
    const np = Math.max(1, Math.min(1024, pal.length));
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, this.ptex);
    if (pal !== this.palFor) {
      // The palette (0..255), as a row of exact colours.
      this.palFor = pal;
      const px = new Uint8Array(np * 4);
      for (let i = 0; i < np; i++) {
        const c = pal[i] ?? [255, 255, 255];
        px[i * 4] = c[0];
        px[i * 4 + 1] = c[1];
        px[i * 4 + 2] = c[2];
        px[i * 4 + 3] = 255;
      }
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, np, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    }
    gl.uniform1i(u('uPalT'), 5);
    gl.uniform1i(u('uNRip'), P.nRip ?? 0);
    if (P.nRip && P.rip) gl.uniform4fv(u('uRip[0]'), P.rip);
    gl.uniform1i(u('uNPal'), np);
    gl.uniform1i(u('uDim'), P.dim || P.dimTex ? 1 : 0);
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
    gl.uniform1i(u('uMat'), P.mat);
    gl.uniform1i(u('uSky'), P.sky);
    gl.uniform1f(u('uRelief'), P.relief);
    gl.uniform1f(u('uRim'), P.rim);
    gl.uniform1f(u('uAO'), P.ao);
    gl.uniform3f(u('uRimC'), P.rimC[0], P.rimC[1], P.rimC[2]);
    gl.uniform3f(u('uSkyA'), P.skyA[0], P.skyA[1], P.skyA[2]);
    gl.uniform3f(u('uSkyB'), P.skyB[0], P.skyB[1], P.skyB[2]);
    gl.uniform1f(u('uOut'), into ? into.alpha : 1);
    if (into) {
      gl.enable(gl.BLEND);
      gl.blendEquation(gl.FUNC_ADD);
      if (into.add) gl.blendFunc(gl.ONE, gl.ONE);
      else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.bindVertexArray(null);
      gl.useProgram(null);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb0);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip0);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre0);
      return true;
    }
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    return this.canvas;
  }
}
