import { STYLE_GLSL, styleUniforms, type StyleInputs } from './facestyles.ts';
// 3D head shapes for You (camera), Show Head: each shape is a distance field
// (skull, horns, a crown…) ray-marched on the GPU in the head's own frame, so
// it turns and tilts with your head and is lit from the upper left.
// Returns null where WebGL 2 isn't available; the caller then draws flat.

export type HeadPose = {
  R: [number, number, number]; // the head's right, up and forward (toward you) axes, in screen space (y down, z into the screen)
  U: [number, number, number];
  F: [number, number, number];
  cx: number; // the face's centre on screen, and its length (chin to forehead) in pixels
  cy: number;
  L: number;
  time?: number; // seconds, for the moving shapes
  move?: number; // how fast the head moves, 0..1
  still?: number; // seconds held still
  voice?: number; // how open the mouth is, 0..1
  smile?: number; // 0..1
  brow?: number; // brows raised, 0..1
  sh?: [number, number][]; // your shoulders on screen, when the pose is tracked
};
export type HeadPaint = {
  col: [number, number, number]; // 0..1
  fill: 'colour' | 'texture' | 'camera';
  tex?: TexImageSource; // a material, tiled over the surface
  texKey?: string;
  video?: HTMLVideoElement;
  vid?: [number, number, number, number]; // screen → video pixels: (P - [0,1]) / [2,3]
  glow: 0 | 1 | 2; // none, glowing light, glowing darkness
  word?: string; // for the orbiting word
  style?: { id: number; inp: StyleInputs }; // painted in a shared style
};
export const HEAD_3D_SHAPES = ['round', 'egg', 'block', 'horns', 'ears', 'crown', 'spikes', 'shatter', 'melt', 'antlers', 'orbits', 'sliced', 'crystals', 'metal', 'thorns', 'lattice', 'halo', 'laurel', 'circlet', 'veil', 'visor', 'plumes', 'shards', 'ribbon', 'stars', 'petals', 'smoke', 'atom', 'helm', 'flowers', 'phones', 'thornhalo', 'jelly', 'cloud', 'saturn', 'cranes', 'gears', 'candles', 'fireflies', 'word', 'perk', 'sun', 'antennae', 'hair', 'mohawk', 'braids', 'beard', 'collar', 'scarf', 'ruff', 'pauldrons', 'mantle', 'wings', 'hood', 'wizard', 'tophat', 'turban', 'beanie', 'catears', 'tv', 'lantern', 'fishbowl', 'snowglobe', 'pumpkin', 'disco', 'lowpoly', 'voxel', 'paper', 'balloon', 'knit', 'mushroom', 'coral', 'ivy', 'nest', 'bonsai', 'tentacles', 'unicorn', 'frills', 'crest', 'flame', 'waterhalo', 'storm', 'icespikes', 'eclipse', 'blackhole', 'planets', 'brain', 'cage'];
// Shapes that move on their own, so they redraw as time passes.
export const HEAD_3D_MOVING = ['shatter', 'melt', 'orbits', 'metal', 'shards', 'ribbon', 'stars', 'petals', 'smoke', 'atom', 'phones', 'jelly', 'cloud', 'saturn', 'cranes', 'gears', 'candles', 'fireflies', 'word', 'sun', 'antennae', 'hair', 'mohawk', 'braids', 'scarf', 'wings', 'fishbowl', 'snowglobe', 'lantern', 'disco', 'tentacles', 'frills', 'crest', 'flame', 'waterhalo', 'storm', 'eclipse', 'blackhole', 'planets', 'brain'];
// Shapes framed lower and wider: they reach your neck and shoulders.
export const HEAD_3D_LOW = ['hair', 'braids', 'collar', 'scarf', 'ruff', 'pauldrons', 'mantle', 'wings'];
// Shapes placed by your shoulders (pose tracking).
export const HEAD_3D_SHOULDERS = ['pauldrons', 'mantle', 'wings'];
// Each shape's number in the shader, by name.
const DEFS = HEAD_3D_SHAPES.map((s, i) => `#define S_${s.toUpperCase()} ${i + 1}\n`).join('');

const VS = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;
const FS = DEFS + `precision highp float;
${STYLE_GLSL}
uniform int uStyle; // a shared style (facestyles.ts) painting the shape, 0 none
uniform vec2 uOrig; uniform float uSide; uniform vec2 uRes;
uniform vec3 uR, uU, uF; uniform vec2 uC; uniform float uL;
uniform int uShape; uniform int uFill; uniform int uGlow;
uniform sampler2D uTex; uniform vec4 uCamMap; uniform vec2 uCamSize;
uniform float uMove, uStill, uVoice, uFan;
uniform vec3 uShL, uShR; uniform sampler2D uWord;
uniform int uLayer; // -1 all, 0 what's behind your face, 1 what's in front of it
const vec3 HC = vec3(0.0, 0.1, -0.4);
float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }

float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float sdEll(vec3 p, vec3 r){ float k0 = length(p / r); float k1 = length(p / (r * r)); return k0 * (k0 - 1.0) / k1; }
float sdRBox(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
float sdRCone(vec3 p, vec3 a, vec3 b, float r1, float r2){
  vec3 ba = b - a; float l2 = dot(ba, ba); float rr = r1 - r2; float a2 = l2 - rr * rr; float il2 = 1.0 / l2;
  vec3 pa = p - a; float y = dot(pa, ba); float z = y - l2;
  vec3 xv = pa * l2 - ba * y; float x2 = dot(xv, xv); float y2 = y * y * l2; float z2 = z * z * l2;
  float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - r2;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - r1;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
// A head: the skull and a jaw under it.
float skull(vec3 p){
  return smin(sdEll(p - vec3(0.0, 0.1, -0.4), vec3(0.5, 0.66, 0.6)), sdEll(p - vec3(0.0, -0.2, -0.25), vec3(0.4, 0.38, 0.42)), 0.15);
}
// Shattered: the skull cut by four planes into shards, which drift apart as you move.
float shatter(vec3 p){
  float e = 0.025 + uMove * 0.4;
  vec3 n1 = normalize(vec3(1.0, 0.2, 0.1)), n2 = normalize(vec3(-0.15, 1.0, 0.3)), n3 = normalize(vec3(0.2, -0.3, 1.0)), n4 = normalize(vec3(0.7, 0.7, -0.4));
  float d = 1e9;
  for (int k = 0; k < 16; k++) {
    float fk = float(k);
    vec4 s = vec4(mod(fk, 2.0), mod(floor(fk / 2.0), 2.0), mod(floor(fk / 4.0), 2.0), floor(fk / 8.0)) * 2.0 - 1.0;
    vec3 dir = normalize(s.x * n1 + s.y * n2 + s.z * n3 + s.w * n4 * 0.6);
    vec3 q = p - dir * e * (0.6 + 0.8 * hash(fk));
    vec3 r = q - HC;
    float cell = max(max(-s.x * dot(r, n1), -s.y * dot(r, n2)), max(-s.z * dot(r, n3), -s.w * dot(r - n4 * 0.05, n4))) + 0.012;
    d = min(d, max(skull(q), cell));
  }
  return d;
}
// Melting: a molten rim along your jaw, dripping, longer the longer you hold still.
float melt(vec3 p){
  float m = clamp(uStill / 6.0, 0.0, 1.0);
  float d = 1e9;
  vec3 prev = vec3(0.0);
  for (int i = 0; i <= 10; i++) {
    float fi = float(i);
    float a = 3.14159 * (1.18 + fi / 10.0 * 0.64);
    float s = sin(a);
    vec3 b = vec3(0.47 * cos(a), 0.6 * s + 0.02, -0.32 + 0.4 * (-s));
    if (i > 0) d = smin(d, sdRCone(p, prev, b, 0.03, 0.03), 0.04);
    if (i > 0 && i < 10) {
      float len = 0.08 + (0.14 + 0.5 * m) * (0.3 + 0.7 * hash(fi + 7.0));
      d = smin(d, sdRCone(p, b, b - vec3(0.0, len, 0.0), 0.035, 0.022 + 0.02 * hash(fi + 11.0)), 0.06);
    }
    prev = b;
  }
  return d;
}
// Antlers: a beam that forks into tines, with a rough burr.
float antlers(vec3 p){
  vec3 q = vec3(abs(p.x), p.yz);
  vec3 b0 = vec3(0.26, 0.5, -0.38), b1 = vec3(0.5, 0.8, -0.48), b2 = vec3(0.68, 1.08, -0.45), b3 = vec3(0.8, 1.36, -0.36);
  float a = min(min(sdRCone(q, b0, b1, 0.06, 0.048), sdRCone(q, b1, b2, 0.048, 0.036)), sdRCone(q, b2, b3, 0.036, 0.02));
  a = min(a, sdRCone(q, b1, vec3(0.42, 1.04, -0.22), 0.04, 0.007));
  a = min(a, sdRCone(q, b2, vec3(0.56, 1.36, -0.2), 0.032, 0.006));
  a = min(a, sdRCone(q, b2, vec3(0.98, 1.22, -0.55), 0.03, 0.006));
  a = min(a, sdRCone(q, b3, vec3(0.7, 1.56, -0.25), 0.02, 0.004));
  a = min(a, sdRCone(q, b3, vec3(1.0, 1.5, -0.4), 0.02, 0.004));
  a = min(a, sdRCone(q, mix(b0, b1, 0.5), vec3(0.46, 0.72, -0.12), 0.035, 0.006));
  a += 0.004 * sin(q.y * 90.0) * sin(q.x * 70.0);
  return a;
}
// Orbits: three thin rings round the head, slowly precessing, a bead on each.
float orbits(vec3 p){
  float d = 1e9;
  vec3 c = p - HC;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec3 q = c;
    q.xz = rot(q.xz, uTime * (0.25 + 0.15 * fi) + fi * 2.1);
    q.yz = rot(q.yz, 0.5 + fi * 0.55);
    float R = 0.78 + fi * 0.1;
    d = min(d, length(vec2(length(q.xz) - R, q.y)) - 0.014);
    float t = uTime * (1.2 - 0.3 * fi) + fi;
    d = min(d, length(q - vec3(R * cos(t), 0.0, R * sin(t))) - 0.04);
  }
  return d;
}
// Sliced: thin slabs, fanned further apart the more you turn.
float sliced(vec3 p){
  float hgt = 0.11;
  float id = floor((p.y - HC.y) / hgt + 0.5);
  float d = 1e9;
  for (int j = -1; j <= 1; j++) {
    float k = id + float(j);
    vec3 q = p - HC;
    q.xz = rot(q.xz, k * uFan);
    d = min(d, max(skull(q + HC), abs(p.y - HC.y - k * hgt) - hgt * 0.5 + 0.012));
  }
  return d;
}
// A six-sided crystal from a along dir, coming to a point.
float sdCrystal(vec3 p, vec3 a, vec3 dir, float len, float r){
  vec3 x = normalize(cross(dir, vec3(0.3, 0.1, 1.0))); vec3 z = cross(x, dir);
  vec3 q = p - a; q = vec3(dot(q, x), dot(q, dir), dot(q, z));
  float re = r * clamp((len - q.y) / (r * 1.8), 0.0, 1.0);
  vec2 h = abs(q.xz);
  return max(max(h.x * 0.866 + h.y * 0.5, h.y) - re, max(-q.y, q.y - len)) * 0.7;
}
float crystals(vec3 p){
  float d = 1e9;
  for (int i = 0; i < 9; i++) {
    float fi = float(i);
    float th = 0.25 + fi * 0.33 + hash(fi) * 0.15;
    vec3 dir = normalize(vec3(cos(th), sin(th) + 0.2, -0.4 - hash(fi + 5.0) * 0.8));
    d = min(d, sdCrystal(p, HC + dir * 0.4, dir, 0.3 + 0.45 * hash(fi + 9.0), 0.06 + 0.06 * hash(fi + 13.0)));
  }
  return d;
}
// Liquid metal: a smooth blob that ripples, more when you talk or move.
float metal(vec3 p){
  vec3 c = p - HC;
  float amp = 0.02 + 0.06 * uVoice + 0.03 * uMove;
  float w = sin(c.x * 9.0 + uTime * 2.6) * sin(c.y * 8.0 - uTime * 2.1) * sin(c.z * 9.0 + uTime * 1.7);
  return (sdEll(c, vec3(0.54, 0.68, 0.6)) + amp * w) * 0.8;
}
// Thorns: three twisted vines round the brow, thorns all along them.
float thorns(vec3 p){
  vec3 q = p - vec3(0.0, 0.42, -0.4);
  float an = atan(q.z, q.x), rr = length(q.xz);
  float v = 1e9;
  for (int s = 0; s < 3; s++) {
    float fs = float(s) * 2.094;
    v = min(v, length(vec2(rr - 0.48 - 0.025 * sin(an * 5.0 + fs), q.y - 0.035 * cos(an * 5.0 + fs))) - 0.02);
  }
  float seg = 6.2831853 / 26.0;
  float id = floor(an / seg + 0.5);
  float aa = an - id * seg;
  vec3 lq = vec3(rr * cos(aa), q.y, rr * sin(aa));
  float hs = hash(id + 40.0);
  vec3 b = vec3(0.48, 0.0, 0.0);
  float th = sdRCone(lq, b, b + vec3(0.1 * cos(hs * 3.0 - 0.8), 0.1 * sin(hs * 3.0 - 0.8), 0.04 * (hs - 0.5)), 0.02, 0.002);
  return min(v, th);
}
// Lattice: the skull as a see-through frame of struts.
float lattice(vec3 p){
  vec3 c = p - HC;
  float s = 0.17, l = 1e9;
  l = min(l, abs(fract(dot(c, vec3(0.577, 0.577, 0.577)) / s + 0.5) - 0.5) * s);
  l = min(l, abs(fract(dot(c, vec3(0.577, -0.577, -0.577)) / s + 0.5) - 0.5) * s);
  l = min(l, abs(fract(dot(c, vec3(-0.577, 0.577, -0.577)) / s + 0.5) - 0.5) * s);
  l = min(l, abs(fract(dot(c, vec3(-0.577, -0.577, 0.577)) / s + 0.5) - 0.5) * s);
  return max(abs(skull(p)) - 0.012, l - 0.013);
}
// Halo: a ring of light behind your head, tipped back a little, with a faint outer ring.
float halo(vec3 p){
  vec3 c = p - vec3(0.0, 0.56, -0.78);
  c.yz = rot(c.yz, 0.3);
  float r = length(c.xy);
  return min(length(vec2(r - 0.36, c.z)) - 0.022, length(vec2(r - 0.45, c.z)) - 0.006);
}
// Laurel wreath: two leafy branches round the brow, meeting at the back, open over the forehead.
float laurel(vec3 p){
  // Sits above the brow and stays clear of the face at the front, so it never cuts across the forehead.
  vec3 q = p - vec3(0.0, 0.47, -0.38);
  q.yz = rot(q.yz, -0.12);
  float an = atan(q.z, q.x), rr = length(q.xz);
  float gap = abs(an - 1.5708);
  float stem = max(length(vec2(rr - 0.48, q.y)) - 0.009, 0.5 - gap);
  float seg = 6.2831853 / 20.0;
  float d = stem;
  for (int k = 0; k < 2; k++) {
    float id = floor(an / seg) - float(k);
    float ac = (id + 0.5) * seg;
    if (abs(mod(ac - 1.5708 + 3.14159, 6.2831853) - 3.14159) < 0.58) continue;
    float aa = an - ac;
    // Leaves point toward the gap: the two branches grow toward the front.
    float dirn = sin(ac - 1.5708) > 0.0 ? 1.0 : -1.0;
    vec3 l = vec3(rr * cos(aa) - 0.48, q.y, rr * sin(aa) * dirn);
    for (int j = 0; j < 2; j++) {
      vec3 m = l;
      m.yz = rot(m.yz, j == 0 ? 0.55 : -0.55);
      d = min(d, sdEll(m - vec3(0.0, 0.0, 0.065), vec3(0.01, 0.034, 0.075)) * 0.6);
    }
  }
  return d;
}
// Circlet: a fine band round the brow, a gem at its front and a drop under it.
float circlet(vec3 p){
  vec3 q = p - vec3(0.0, 0.24, -0.33);
  float e = (length(q.xz / vec2(0.47, 0.42)) - 1.0) * 0.42;
  float band = max(abs(e) - 0.006, abs(q.y) - 0.018);
  vec3 g = p - vec3(0.0, 0.25, 0.1);
  float gem = (abs(g.x) * 1.0 + abs(g.y) * 0.75 + abs(g.z) * 1.6 - 0.055) * 0.55;
  vec3 dr = p - vec3(0.0, 0.14, 0.1);
  dr.y *= 1.0 + 1.5 * smoothstep(-0.02, 0.04, dr.y);
  float drop = length(dr) - 0.024;
  float chain = max(length(p.xz - vec2(0.0, 0.1)) - 0.004, abs(p.y - 0.18) - 0.03);
  return min(min(band, gem), min(drop, chain));
}
// Veil: sheer cloth over your nose and mouth, folds falling past your chin, coins along its top.
float veilTop(float x){ return 0.03 - 0.12 * x * x; }
float veilZ(vec3 p){ return 0.16 - 1.7 * p.x * p.x + 0.014 * sin(p.x * 30.0) * clamp(veilTop(p.x) - p.y, 0.0, 1.0) * 2.0; }
float veilCloth(vec3 p){
  float hem = -0.7 + 0.9 * p.x * p.x + 0.03 * sin(p.x * 14.0);
  return max(abs(p.z - veilZ(p)) * 0.5 - 0.004, max(max(p.y - veilTop(p.x), hem - p.y), abs(p.x) - 0.42 + 0.12 * clamp(veilTop(p.x) - p.y, 0.0, 1.0)));
}
float veilCoins(vec3 p){
  float x = clamp(floor(p.x / 0.09 + 0.5), -4.0, 4.0) * 0.09;
  vec3 c = p - vec3(x, veilTop(x) - 0.03, veilZ(vec3(x, veilTop(x), 0.0)) + 0.008);
  return max(length(c.xy) - 0.026, abs(c.z) - 0.004);
}
// Visor: a wraparound band of tinted glass across your eyes, a light scanning it.
float visor(vec3 p){
  vec3 q = p - vec3(0.0, 0.12, -0.3);
  float e = (length(q.xz / vec2(0.53, 0.47)) - 1.0) * 0.47;
  return max(max(abs(e) - 0.012, abs(q.y) - 0.13 + 0.25 * q.x * q.x), -q.z - 0.02);
}
// Plumes: a fan of long feathers rising behind your head.
float plumes(vec3 p){
  vec3 q = p - vec3(0.0, 0.05, -0.8);
  float d = 1e9;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float a = (fi - 3.0) * 0.33;
    vec3 dir = normalize(vec3(sin(a), cos(a), -0.2));
    vec3 sd = normalize(cross(vec3(0.0, 0.0, 1.0), dir));
    vec3 nw = cross(dir, sd);
    float len = 0.85 - 0.07 * abs(fi - 3.0) + 0.05 * hash(fi);
    vec3 l = vec3(dot(q, sd), dot(q, dir), dot(q, nw));
    l.x -= 0.06 * l.y * l.y * (fi - 3.0) / 3.0;
    l.z -= 0.08 * l.y * l.y;
    float blade = sdEll(l - vec3(0.0, len * 0.58, 0.0), vec3(0.075, len * 0.44, 0.008)) * 0.5;
    blade += 0.003 * abs(sin(abs(l.x) * 40.0 - l.y * 50.0));
    float quill = sdRCone(l, vec3(0.0), vec3(0.0, len, 0.0), 0.012, 0.003);
    d = min(d, min(blade, quill));
  }
  return d;
}
// Shards: glassy fragments drifting round your head, each slowly turning.
float shards(vec3 p){
  float d = 1e9;
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    float th = fi * 0.449 * 6.2831853 / 2.8 + uTime * (0.18 + 0.12 * hash(fi + 3.0));
    float y = (hash(fi + 1.0) - 0.5) * 1.25;
    float R = 0.72 + 0.12 * hash(fi + 2.0);
    vec3 c = p - HC - vec3(R * cos(th), y, R * sin(th));
    c.xy = rot(c.xy, uTime * (0.4 + hash(fi + 4.0)) + fi);
    c.yz = rot(c.yz, uTime * 0.3 + fi * 1.7);
    float s = 0.05 + 0.05 * hash(fi + 5.0);
    // A thin triangle-ish plate: a box cut by a slanted plane.
    float b = sdRBox(c, vec3(s, s * 1.4, 0.006), 0.002);
    d = min(d, max(b, dot(c.xy, normalize(vec2(1.0, 0.7))) - s * 0.5));
  }
  return d;
}
// Ribbon: a long band spiralling round you from chin to crown, slowly turning.
float ribbon(vec3 p){
  vec3 q = p - vec3(0.0, 0.0, -0.35);
  float an = atan(q.z, q.x) + uTime * 0.5;
  float r = length(q.xz);
  float P = 0.46, y0 = -0.75;
  float u = (q.y - y0) / P - an / 6.2831853;
  float k = floor(u + 0.5);
  float dy = (u - k) * P;
  float R = 0.64 + 0.04 * sin(an * 3.0 + q.y * 4.0);
  float d = max(abs(r - R) - 0.006, abs(dy) - 0.045);
  return max(d * 0.5, abs(q.y - 0.1) - 0.88);
}
// Stars: a constellation round your head, points of light joined by fine lines.
vec3 starAt(float i){
  float th = i / 13.0 * 6.2831853 + (hash(i + 1.0) - 0.5) * 0.3 + uTime * 0.08;
  return HC + vec3(0.8 * cos(th), (hash(i + 2.0) - 0.5) * 1.1, 0.8 * sin(th));
}
float stars(vec3 p){
  float d = 1e9;
  vec3 prev = starAt(12.0);
  for (int i = 0; i < 13; i++) {
    vec3 s = starAt(float(i));
    d = min(d, length(p - s) - 0.022 - 0.012 * hash(float(i) + 7.0));
    if (mod(float(i), 4.0) != 3.0) d = min(d, sdRCone(p, prev, s, 0.006, 0.006));
    prev = s;
  }
  return d;
}
// Petals: falling round you in a slow spiral, tumbling as they go.
float petals(vec3 p){
  float d = 1e9;
  for (int i = 0; i < 11; i++) {
    float fi = float(i);
    float fall = mod(hash(fi) * 1.8 + uTime * (0.1 + 0.05 * hash(fi + 1.0)), 1.8);
    float th = fi * 2.4 + fall * 2.5;
    float R = 0.7 + 0.12 * hash(fi + 2.0);
    vec3 c = p - HC - vec3(R * cos(th), 0.95 - fall, R * sin(th));
    c.xy = rot(c.xy, fall * 4.0 + fi);
    c.yz = rot(c.yz, fall * 3.0 + fi * 0.7);
    c.y += 3.0 * c.x * c.x; // cupped
    d = min(d, sdEll(c, vec3(0.075, 0.01, 0.05)) * 0.5);
  }
  return d;
}
// Smoke ring: a soft, churning ring round your head, slowly wobbling.
float smoke(vec3 p){
  vec3 q = p - vec3(0.0, 0.5, -0.42);
  q.xy = rot(q.xy, 0.2 * sin(uTime * 0.5));
  q.yz = rot(q.yz, -0.15 + 0.12 * sin(uTime * 0.37));
  float an = atan(q.z, q.x);
  float tw = 0.035 * sin(an * 5.0 + uTime * 1.3) + 0.025 * sin(an * 11.0 - uTime * 2.1 + q.y * 20.0);
  return (length(vec2(length(q.xz) - 0.6, q.y)) - 0.08 - tw) * 0.7;
}
// Atom: three orbits through and round your head, an electron racing along each.
float atom(vec3 p){
  vec3 q = p - vec3(0.0, 0.05, -0.38);
  float d = 1e9;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float a = 1.5708 + fi * 2.0944;
    vec3 m = vec3(cos(a), sin(a), 0.0), z = vec3(0.0, 0.0, 1.0), c = cross(m, z);
    vec3 l = vec3(dot(q, m), dot(q, z), dot(q, c));
    float e = (length(l.xy / vec2(0.95, 0.62)) - 1.0) * 0.62;
    d = min(d, length(vec2(e, l.z)) - 0.008);
    float t = uTime * (2.2 + 0.4 * fi) + fi * 2.0;
    d = min(d, length(q - m * 0.95 * cos(t) - z * 0.62 * sin(t)) - 0.04);
  }
  return d;
}
// ---- Worn and round the head, second set ----
// Gravity in the head's frame (screen down), and a sway that grows as you move.
vec3 grav(){ return normalize(vec3(uR.y, uU.y, uF.y) + vec3(0.0, -0.001, 0.0)); }
vec3 swayV(float k){ return vec3(sin(uTime * 1.7 + k), 0.0, cos(uTime * 1.3 + k * 1.3)) * (0.025 + 0.12 * uMove); }
// A strand from a hanging the way gravity pulls, bent through its middle.
float strand(vec3 p, vec3 a, vec3 ov, float len, float r0, float r1, float k){
  vec3 G = grav();
  vec3 m = a + ov * len * 0.25 + G * len * 0.45 + swayV(k) * 0.5;
  vec3 b = m + ov * len * 0.05 + G * len * 0.5 + swayV(k + 0.7);
  float rm = mix(r0, r1, 0.5);
  return min(sdRCone(p, a, m, r0, rm), sdRCone(p, m, b, rm, r1));
}
// Horned helm: a dome down to the brow, a nose guard, and two swept horns.
float helm(vec3 p){
  vec3 e = p - vec3(0.0, 0.12, -0.4);
  float dome = max(abs(sdEll(e, vec3(0.56, 0.72, 0.66))) - 0.025, 0.22 - p.y);
  float rim = max(abs(sdEll(e, vec3(0.585, 0.74, 0.685))) - 0.012, abs(p.y - 0.26) - 0.035);
  float nose = sdRBox(p - vec3(0.0, 0.1, 0.25), vec3(0.03, 0.16, 0.018), 0.01);
  vec3 q = vec3(abs(p.x), p.yz);
  vec3 a0 = vec3(0.46, 0.42, -0.38), a1 = vec3(0.8, 0.52, -0.34), a2 = vec3(0.98, 0.82, -0.26), a3 = vec3(0.92, 1.12, -0.12);
  float h = min(min(sdRCone(q, a0, a1, 0.1, 0.075), sdRCone(q, a1, a2, 0.075, 0.045)), sdRCone(q, a2, a3, 0.045, 0.008));
  return min(min(dome, rim), min(nose, h));
}
// Flower crown: a ring of small five-petalled blossoms over the brow.
float flowers(vec3 p){
  vec3 q = p - vec3(0.0, 0.47, -0.38);
  q.yz = rot(q.yz, -0.12);
  float an = atan(q.z, q.x);
  float d = length(vec2(length(q.xz) - 0.5, q.y)) - 0.012;
  float seg = 6.2831853 / 14.0;
  float id = floor(an / seg + 0.5);
  float ac = id * seg;
  vec3 o = vec3(cos(ac), 0.0, sin(ac)), tg = vec3(-o.z, 0.0, o.x);
  vec3 l = q - o * 0.5;
  vec3 b = vec3(dot(l, tg), l.y, dot(l, o));
  float sz = 0.8 + 0.4 * hash(id + 9.0);
  b /= sz;
  b.xy = rot(b.xy, id * 1.3);
  float ph = atan(b.y, b.x);
  float pr = mod(ph + 0.6283, 1.2566) - 0.6283;
  float rr = length(b.xy);
  vec3 pe = vec3(rr * cos(pr) - 0.05, rr * sin(pr), b.z - 0.012 * rr * 10.0 * rr);
  float pet = sdEll(pe, vec3(0.05, 0.032, 0.01)) * 0.6;
  float mid = length(b - vec3(0.0, 0.0, 0.012)) - 0.024;
  return min(d, min(pet, mid) * sz);
}
// Headphones: a band over the top and cups that swell as you talk.
float phones(vec3 p){
  vec3 q = p - vec3(0.0, 0.08, -0.4);
  float band = max(max(abs(length(q.xy / vec2(1.0, 1.15)) - 0.64) - 0.022, abs(q.z) - 0.06), -q.y - 0.02);
  vec3 c = vec3(abs(q.x) - 0.62, q.y + 0.08, q.z);
  float r = 0.19 + 0.035 * uVoice;
  float cup = max(length(c.yz) - r, abs(c.x) - 0.065) - 0.02;
  float pad = length(vec2(length(c.yz) - r * 0.8, c.x + 0.07)) - 0.045;
  return min(band, min(cup, pad));
}
// Thorn halo: a dark ring of thorns behind your head.
float thornhalo(vec3 p){
  vec3 c = p - vec3(0.0, 0.45, -0.88);
  c.yz = rot(c.yz, 0.25);
  float an = atan(c.y, c.x);
  float d = length(vec2(length(c.xy) - 0.52, c.z)) - 0.03 - 0.01 * sin(an * 30.0);
  float seg = 6.2831853 / 18.0;
  float id = floor(an / seg + 0.5);
  vec2 cc = rot(c.xy, -id * seg);
  bool inw = mod(id, 3.0) == 1.0;
  float len = 0.1 + 0.14 * hash(id);
  vec3 s = vec3(cc, c.z);
  d = min(d, inw ? sdRCone(s, vec3(0.5, 0.0, 0.0), vec3(0.5 - len * 0.6, 0.02, 0.0), 0.028, 0.003) : sdRCone(s, vec3(0.53, 0.0, 0.0), vec3(0.53 + len, 0.03 * sin(id), 0.0), 0.03, 0.003));
  return d;
}
// Jellyfish: a sheer bell over your head, tendrils trailing down past your face.
float jellyBell(vec3 p){
  vec3 q = p - vec3(0.0, 0.5, -0.4) - swayV(0.0) * 0.3;
  float an = atan(q.z, q.x);
  float b = abs(sdEll(q - vec3(0.0, 0.04 * sin(uTime * 1.6), 0.0), vec3(0.64, 0.5, 0.64))) - 0.014;
  return max(b, -(q.y + 0.02 - 0.04 * sin(an * 8.0)));
}
float jelly(vec3 p){
  float d = jellyBell(p);
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    float a = fi / 8.0 * 6.2831853 + 0.4;
    vec3 base = vec3(0.0, 0.5, -0.4) + vec3(cos(a) * 0.58, -0.02, sin(a) * 0.58);
    vec3 ov = vec3(cos(a), 0.0, sin(a)) * 0.15;
    vec3 w = vec3(sin(uTime * 1.4 + fi * 1.7), 0.0, cos(uTime * 1.1 + fi)) * 0.07;
    d = min(d, strand(p, base, ov + w, 1.25 + 0.25 * hash(fi), 0.016, 0.004, fi));
  }
  return d;
}
// Rain cloud: a small cloud over your head, raining past you.
float cloudPuff(vec3 p){
  vec3 q = p - vec3(0.0, 0.98, -0.4);
  q.x += 0.03 * sin(uTime * 0.5);
  float d = sdEll(q, vec3(0.5, 0.14, 0.32));
  d = smin(d, length(q - vec3(-0.2, 0.08, 0.0)) - 0.17, 0.1);
  d = smin(d, length(q - vec3(0.06, 0.14, 0.02)) - 0.2, 0.1);
  d = smin(d, length(q - vec3(0.27, 0.06, -0.03)) - 0.14, 0.1);
  return d + 0.01 * sin(q.x * 30.0 + uTime) * sin(q.z * 25.0);
}
float cloud(vec3 p){
  float d = cloudPuff(p);
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float fall = fract(hash(fi) + uTime * (0.55 + 0.2 * hash(fi + 1.0)));
    vec3 c = vec3((hash(fi + 2.0) - 0.5) * 0.85, 0.95 - fall * 2.3, -0.4 + (hash(fi + 3.0) - 0.5) * 0.6);
    d = min(d, sdEll(p - c, vec3(0.012, 0.035, 0.012)));
  }
  return d;
}
// Saturn rings: two tilted rings round your head, turning.
float saturn(vec3 p){
  vec3 q = p - HC;
  float d = 1e9;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec3 l = q;
    l.xy = rot(l.xy, fi == 0.0 ? 0.35 : -0.5);
    l.yz = rot(l.yz, fi == 0.0 ? 0.25 : -0.3);
    float an = atan(l.z, l.x) + uTime * (fi == 0.0 ? 0.6 : -0.45);
    float r = length(l.xz);
    float R = fi == 0.0 ? 0.82 : 0.98, wd = (fi == 0.0 ? 0.11 : 0.05) * (0.85 + 0.15 * sin(an * 5.0));
    float ring = max(abs(r - R) - wd, abs(l.y) - 0.006) + 0.003 * sin(r * 140.0);
    d = min(d, ring * 0.8);
  }
  return d;
}
// Paper cranes: folded birds circling your head, flapping.
float crane(vec3 l, float flap){
  float body = sdEll(l, vec3(0.07, 0.018, 0.022));
  float neck = sdRCone(l, vec3(0.05, 0.0, 0.0), vec3(0.13, 0.07, 0.0), 0.012, 0.004);
  float head = sdRCone(l, vec3(0.13, 0.07, 0.0), vec3(0.16, 0.05, 0.0), 0.006, 0.002);
  float tail = sdRCone(l, vec3(-0.05, 0.0, 0.0), vec3(-0.13, 0.07, 0.0), 0.012, 0.003);
  vec3 w = vec3(l.x, l.y, abs(l.z));
  w.yz = rot(w.yz, -flap);
  float wing = max(abs(w.y) - 0.003, max(-w.z, max(abs(w.x) * 1.2 + w.z * 0.55 - 0.085, w.z - 0.15)));
  return min(min(body, wing), min(min(neck, head), tail));
}
float cranes(vec3 p){
  float d = 1e9;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float th = fi / 6.0 * 6.2831853 + uTime * 0.35;
    float R = 0.78 + 0.08 * hash(fi);
    vec3 c = HC + vec3(R * cos(th), (hash(fi + 1.0) - 0.5) * 0.9 + 0.06 * sin(uTime * 1.3 + fi), R * sin(th));
    vec3 l = p - c;
    // Flying along the circle: forward is the tangent.
    vec3 fw = vec3(-sin(th), 0.0, cos(th)), up = vec3(0.0, 1.0, 0.0), sd = cross(fw, up);
    l = vec3(dot(l, fw), dot(l, up), dot(l, sd));
    d = min(d, crane(l, 0.5 * sin(uTime * 6.0 + fi * 1.9)));
  }
  return d;
}
// Clockwork: meshing gears turning at your temples.
float gear(vec3 l, float R, float a){
  float r = length(l.yz);
  float an = atan(l.z, l.y) + a;
  float n = floor(R * 80.0);
  float ro = R + 0.02 * smoothstep(-0.3, 0.3, sin(an * n));
  float g = max(r - ro, -(r - R * 0.32));
  float spokes = max(abs(r - R * 0.62) - R * 0.22, -abs(sin(an * 3.0)) + 0.35) ;
  g = max(g, -spokes);
  return max(g * 0.7, abs(l.x) - 0.022);
}
float gears(vec3 p){
  vec3 q = vec3(abs(p.x), p.yz);
  // Turned toward the front, so you see their faces.
  q -= vec3(0.56, 0.3, -0.36);
  q.xz = rot(q.xz, 0.85);
  q += vec3(0.56, 0.3, -0.36);
  float t = uTime * 0.8;
  float d = gear(q - vec3(0.56, 0.3, -0.36), 0.16, t);
  d = min(d, gear(q - vec3(0.6, 0.13, -0.18), 0.09, -t * 0.16 / 0.09 + 0.3));
  d = min(d, gear(q - vec3(0.58, 0.47, -0.51), 0.07, -t * 0.16 / 0.07 + 0.2));
  return d;
}
// Candle crown: a ring of candles, each with a flickering flame.
float candleFlame(vec3 p){
  vec3 q = p - vec3(0.0, 0.58, -0.4);
  float an = atan(q.z, q.x);
  float seg = 6.2831853 / 7.0;
  float id = floor(an / seg + 0.5);
  float ac = id * seg;
  float h = 0.12 + 0.07 * hash(id);
  vec3 c = vec3(cos(ac) * 0.42, h + 0.065, sin(ac) * 0.42);
  vec3 f = q - c;
  float fl = sin(uTime * 13.0 + id * 2.1) * 0.5 + sin(uTime * 23.0 + id) * 0.5;
  f.x -= 0.012 * fl * (f.y + 0.03) * 10.0;
  f.y *= 1.0 + 0.6 * smoothstep(0.0, 0.05, f.y);
  return length(f) - 0.03 - 0.004 * fl;
}
float candles(vec3 p){
  vec3 q = p - vec3(0.0, 0.58, -0.4);
  float an = atan(q.z, q.x);
  float ring = max(abs(length(q.xz) - 0.42) - 0.03, abs(q.y) - 0.035);
  float seg = 6.2831853 / 7.0;
  float id = floor(an / seg + 0.5);
  float ac = id * seg;
  float h = 0.12 + 0.07 * hash(id);
  vec3 c = q - vec3(cos(ac) * 0.42, 0.0, sin(ac) * 0.42);
  float wax = max(length(c.xz) - 0.032, max(-c.y, c.y - h)) - 0.004;
  wax = min(wax, length(c - vec3(0.0, h + 0.02, 0.0)) - 0.005);
  return min(min(ring, wax), candleFlame(p));
}
// Fireflies: drift in close while you hold still, scatter when you move.
vec3 flyAt(float i){
  float R = mix(1.05, 0.62, smoothstep(0.5, 3.0, uStill)) + 0.45 * uMove;
  float th = i * 2.399 + uTime * (0.25 + 0.2 * hash(i));
  float y = (hash(i + 1.0) - 0.5) * 1.3 + 0.08 * sin(uTime * 1.2 + i);
  return HC + vec3(R * cos(th), y, R * sin(th)) * (0.85 + 0.3 * hash(i + 2.0));
}
float fireflies(vec3 p){
  float d = 1e9;
  for (int i = 0; i < 16; i++) d = min(d, length(p - flyAt(float(i))) - 0.016 - 0.008 * hash(float(i) + 5.0));
  return d;
}
// Orbiting word: a band of letters circling your head.
float wordBand(vec3 p){
  vec3 q = p - vec3(0.0, 0.5, -0.4);
  q.yz = rot(q.yz, 0.18);
  return max(abs(length(q.xz) - 0.74) - 0.003, abs(q.y) - 0.1);
}
float wordInk(vec3 p){
  vec3 q = p - vec3(0.0, 0.5, -0.4);
  q.yz = rot(q.yz, 0.18);
  if (q.z < -0.05) return 0.0; // only the near side: the far side would read backwards
  float u = fract(atan(q.z, q.x) / 6.2831853 - uTime * 0.05);
  return texture2D(uWord, vec2(u, 0.5 - q.y / 0.2)).a;
}
// ---- Shapes that react to you ----
// Perky ears: droop when you're neutral, prick up when you smile.
float perk(vec3 p){
  vec3 q = vec3(abs(p.x), p.yz);
  vec3 b = vec3(0.3, 0.62, -0.4);
  float s = smoothstep(0.05, 0.5, uSmile);
  vec3 dir = normalize(mix(vec3(0.95, -0.25, 0.25), vec3(0.3, 1.0, 0.05), s) + vec3(0.0, 0.25 * uBrow, 0.0));
  vec3 sd = normalize(cross(dir, vec3(0.0, 0.0, 1.0)));
  vec3 nz = cross(sd, dir);
  vec3 l = q - b;
  l = vec3(dot(l, sd), dot(l, dir), dot(l, nz) * 2.6);
  float ear = sdRCone(l, vec3(0.0), vec3(0.0, 0.34, 0.0), 0.13, 0.02) / 2.6;
  float inner = sdRCone(l - vec3(0.0, 0.0, 0.1), vec3(0.0, 0.05, 0.0), vec3(0.0, 0.3, 0.0), 0.085, 0.01) / 2.6;
  return max(ear, -inner);
}
// Sunburst: a disc of rays behind your head that flare as you open your mouth.
float sun(vec3 p){
  vec3 c = p - vec3(0.0, 0.15, -0.95);
  float an = atan(c.y, c.x);
  float r = length(c.xy);
  float ring = max(abs(r - 0.62) - 0.04, abs(c.z) - 0.02);
  float seg = 6.2831853 / 16.0;
  float id = floor(an / seg + 0.5);
  vec2 cc = rot(c.xy, -id * seg);
  float len = 0.14 + 0.08 * mod(id, 2.0) + 0.5 * uVoice + 0.03 * sin(uTime * 3.0 + id);
  float ray = max(max(abs(cc.y) - 0.045 * (1.0 - (cc.x - 0.66) / len), 0.66 - cc.x), max(cc.x - 0.66 - len, abs(c.z) - 0.012));
  return min(ring, ray * 0.8);
}
// Antennae: two stalks that bob as you move, their tips lighting up when you smile.
vec3 antTip(float s){
  vec3 G = grav();
  return vec3(s * 0.34, 1.12, -0.28) + G * 0.06 + swayV(s) * 1.5 + vec3(0.0, 0.03 * sin(uTime * 3.0 + s), 0.0) * (1.0 + 3.0 * uMove);
}
float antennae(vec3 p){
  float d = 1e9;
  for (int i = 0; i < 2; i++) {
    float s = float(i) * 2.0 - 1.0;
    vec3 a = vec3(s * 0.14, 0.68, -0.36), t = antTip(s);
    vec3 m = mix(a, t, 0.5) + vec3(s * 0.08, -0.02, 0.0);
    d = min(d, min(sdRCone(p, a, m, 0.016, 0.011), sdRCone(p, m, t, 0.011, 0.008)));
    d = min(d, length(p - t) - 0.06 * (1.0 + 0.35 * uSmile));
  }
  return d;
}
// ---- Hair ----
// Long hair: a cap over the crown, a fringe, and strands that hang the way gravity pulls.
float hairCap(vec3 p){
  float e = sdEll(p - vec3(0.0, 0.13, -0.43), vec3(0.55, 0.72, 0.64));
  return max(e, min(0.36 - p.y + 0.12 * p.x * p.x, p.z + 0.2));
}
float hair(vec3 p){
  float d = hairCap(p);
  for (int i = 0; i < 12; i++) {
    float fi = float(i);
    float a = mix(-0.25, 3.39, fi / 11.0);
    vec3 o = vec3(cos(a), 0.0, -sin(a) * 0.9);
    vec3 base = vec3(0.0, 0.32, -0.45) + vec3(o.x * 0.5, 0.0, o.z * 0.55);
    d = smin(d, strand(p, base, o * 0.35, 1.25 + 0.15 * hash(fi), 0.11, 0.05, fi), 0.09);
  }
  return d + 0.004 * sin(atan(p.z + 0.4, p.x) * 90.0);
}
// Mohawk: a crest of tufts from brow to nape, flopping with your movement.
float mohawk(vec3 p){
  float d = 1e9;
  vec3 G = grav();
  for (int i = 0; i < 11; i++) {
    float fi = float(i);
    float ph = 0.9 + fi * 0.24;
    vec3 n = vec3(0.0, sin(ph), cos(ph));
    vec3 b = HC + vec3(0.0, n.y * 0.62, n.z * 0.56);
    float len = 0.26 + 0.14 * sin(ph * 0.95);
    vec3 t = b + n * len + G * len * 0.25 + swayV(fi * 0.3) * 0.8;
    vec3 l = p;
    l.x *= 2.4;
    d = min(d, sdRCone(l, vec3(b.x * 2.4, b.yz), vec3(t.x * 2.4, t.yz), 0.15, 0.01) / 2.4);
  }
  return d;
}
// Topknot and braids: a bun on top and two braids swinging behind your ears.
float braids(vec3 p){
  float d = length(p - vec3(0.0, 0.86, -0.48)) - 0.16;
  d = min(d, length(vec2(length((p - vec3(0.0, 0.74, -0.47)).xz) - 0.1, p.y - 0.74)) - 0.025);
  d = min(d, hairCap(p) + 0.01);
  vec3 G = grav();
  for (int s = 0; s < 2; s++) {
    float sg = float(s) * 2.0 - 1.0;
    vec3 a = vec3(sg * 0.42, 0.05, -0.6);
    for (int k = 0; k < 8; k++) {
      float fk = float(k);
      float u = fk / 7.0;
      vec3 c = a + G * (0.13 * fk) + swayV(sg) * u * u * 2.0 + vec3(sg * 0.04 * u, 0.0, -0.03 * u);
      c.x += 0.022 * (mod(fk, 2.0) * 2.0 - 1.0);
      d = smin(d, sdEll(p - c, vec3(0.058, 0.075, 0.058) * (1.0 - 0.25 * u)), 0.03);
    }
  }
  return d;
}
// ---- Lower face and neck ----
// Beard: a full beard that follows the jaw, from the sideburns down to a
// tapered point, combed into strands, with a curled moustache and the mouth
// left open; it drops with your jaw and sways a little.
float beardMass(vec3 p){
  float ax = abs(p.x);
  // The jaw's shell: hugging the lower face, a little in front of it.
  float b = sdEll(p - vec3(0.0, -0.42, -0.16), vec3(0.47, 0.46, 0.4));
  // The point: a cone hanging from the chin.
  float sw = sin(uTime * 1.3) * 0.02;
  b = smin(b, sdRCone(p, vec3(0.0, -0.62, 0.02), vec3(sw, -1.02, 0.1), 0.27, 0.05), 0.12);
  // Its top edge: low under the cheeks, rising at the sides into sideburns.
  float top = -0.2 + 0.26 * smoothstep(0.2, 0.42, ax) - 0.05 * smoothstep(0.12, 0.0, ax);
  b = max(b, (p.y - top) * 0.7);
  // Hollow behind the face, so it's a shell and not a ball.
  b = max(b, -(sdEll(p - vec3(0.0, -0.3, -0.3), vec3(0.4, 0.48, 0.38))));
  return b;
}
float beard(vec3 p){
  vec3 q = p;
  q.y += uVoice * 0.12 * smoothstep(-0.32, -0.6, p.y);
  float b = beardMass(q);
  // The mouth, open as you talk.
  vec2 m = (p.xy - vec2(0.0, -0.3 - uVoice * 0.05)) / vec2(0.13, 0.04 + 0.1 * uVoice);
  b = max(b, -(length(m) - 1.0) * 0.06);
  // Combed strands running down, wavy.
  float strands = sin(q.x * 70.0 + sin(q.y * 9.0) * 2.0) * 0.5 + 0.5;
  b += 0.006 * strands * smoothstep(-0.2, -0.5, q.y);
  // The moustache: two tapered sweeps from under the nose, curling up at the ends.
  vec3 mo = vec3(abs(p.x), p.yz);
  float must = 1e9;
  for (int i = 0; i < 6; i++) {
    float f = float(i) / 5.0;
    vec3 c = vec3(0.03 + f * 0.2, -0.22 - 0.05 * sin(f * 3.0) + 0.06 * f * f * f, 0.16 - f * 0.05);
    must = smin(must, length(mo - c) - mix(0.05, 0.015, f), 0.04);
  }
  return min(b, must);
}
// High collar: a stiff stand-up collar round the back of your neck, open at the front.
float collar(vec3 p){
  vec3 q = p - vec3(0.0, -0.85, -0.42);
  float an = atan(q.x, q.z);
  float fa = abs(an);
  float r = 0.36 + 0.28 * smoothstep(-0.3, 0.55, q.y);
  float shell = abs(length(q.xz / vec2(1.0, 0.85)) - r) - 0.014;
  float top = 0.55 - 0.35 * smoothstep(2.2, 0.7, fa);
  return max(shell, max(max(q.y - top, -q.y - 0.3), 0.55 - fa)) * 0.8;
}
// Scarf: two loops round your neck, its end hanging down your front.
float scarf(vec3 p){
  vec3 q = p - vec3(0.0, -0.86, -0.4);
  float d = 1e9;
  for (int i = 0; i < 2; i++) {
    float fi = float(i);
    vec3 l = q - vec3(0.0, -fi * 0.13, 0.0);
    l.xy = rot(l.xy, 0.12 - fi * 0.22);
    float an = atan(l.z, l.x);
    d = smin(d, length(vec2(length(l.xz / vec2(1.0, 0.88)) - 0.42, l.y)) - 0.1 - 0.01 * sin(an * 26.0) * sin(l.y * 60.0), 0.04);
  }
  vec3 a = vec3(0.18, -0.95, 0.0), G = grav();
  vec3 b = a + G * 0.62 + swayV(2.0) * 1.2 + vec3(0.0, 0.0, 0.06);
  vec3 ba = b - a;
  float bl = length(ba);
  float hu = dot(p - a, ba) / (bl * bl);
  vec3 c = p - a - ba * clamp(hu, 0.0, 1.0);
  vec3 wv = normalize(cross(ba, vec3(0.0, 0.0, 1.0)));
  vec3 tv = normalize(cross(wv, ba));
  float tail = max(max(abs(dot(c, wv)) - 0.09, abs(dot(c, tv)) - 0.025), (abs(hu - 0.5) - 0.5) * bl) - 0.006;
  return min(d, tail);
}
// Ruff: a pleated collar round your neck.
float ruff(vec3 p){
  vec3 q = p - vec3(0.0, -0.8, -0.4);
  q.yz = rot(q.yz, -0.12);
  float an = atan(q.z, q.x);
  float r = length(q.xz / vec2(1.0, 0.9));
  float y = q.y - 0.065 * sin(an * 26.0) * smoothstep(0.3, 0.62, r);
  return max(abs(y) - 0.03, max(r - 0.7, 0.3 - r)) * 0.55;
}
// ---- Shoulders (where your shoulders are, from pose tracking) ----
float pauldrons(vec3 p){
  float d = 1e9;
  float sw = length(uShR - uShL);
  for (int i = 0; i < 2; i++) {
    vec3 sh = i == 0 ? uShL : uShR;
    float sg = i == 0 ? -1.0 : 1.0;
    float k = sw * 0.24;
    for (int j = 0; j < 3; j++) {
      float fj = float(j);
      vec3 c = sh + vec3(sg * k * 0.22 * fj, k * (0.25 - 0.38 * fj), 0.0);
      vec3 e = (p - c) / k;
      e.xy = rot(e.xy, -sg * 0.35);
      float plate = max(abs(sdEll(e, vec3(1.0 - 0.1 * fj, 0.62, 0.9 - 0.08 * fj))) - 0.07, -e.y - 0.1);
      d = min(d, plate * k);
    }
  }
  return d;
}
float mantle(vec3 p){
  vec3 m = (uShL + uShR) * 0.5;
  float hw = length(uShR - uShL) * 0.5;
  vec3 q = p - m - vec3(0.0, 0.08, 0.0);
  float an = atan(q.x, q.z);
  float shell = abs(sdEll(q, vec3(hw * 1.18, hw * 0.62, hw * 0.75))) - 0.022 - 0.012 * sin(an * 14.0);
  float neck = length((p - vec3(0.0, 0.0, -0.4)).xz) - 0.3;
  float cut = max(-q.y - hw * 0.32 + 0.03 * sin(an * 9.0), -neck);
  return max(shell * 0.8, cut);
}
float wings(vec3 p){
  float d = 1e9;
  for (int i = 0; i < 2; i++) {
    vec3 sh = i == 0 ? uShL : uShR;
    float sg = i == 0 ? -1.0 : 1.0;
    vec3 q = p - sh - vec3(-sg * 0.12, 0.18, -0.42);
    q.x *= sg;
    q.xy = rot(q.xy, -(0.2 + 0.25 * sin(uTime * 2.4) * (0.4 + uMove)));
    for (int k = 0; k < 5; k++) {
      float fk = float(k);
      float a = 0.25 + fk * 0.26;
      vec3 dir = normalize(vec3(sin(a), cos(a), -0.15));
      vec3 sd = normalize(cross(vec3(0.0, 0.0, 1.0), dir));
      vec3 l = vec3(dot(q, sd), dot(q, dir), dot(q, cross(dir, sd)));
      float len = 0.62 - 0.08 * fk;
      l.z -= 0.1 * l.y * l.y;
      float blade = sdEll(l - vec3(0.0, len * 0.55, 0.0), vec3(0.08, len * 0.46, 0.01)) * 0.5;
      d = min(d, blade);
    }
    d = min(d, length(q) - 0.06);
  }
  return d;
}
// ---- Third set: hats, whole-head swaps, materials, nature, creatures, elements, cosmic, insides ----
vec3 hash3(float n){ return vec3(hash(n), hash(n + 17.3), hash(n + 41.9)); }
// Face cut: the oval where your face shows through a hat, a hood or a swap.
float faceHole(vec3 p, float z0){ return max((length((p.xy - vec2(0.0, 0.02)) / vec2(0.44, 0.58)) - 1.0) * 0.44, z0 - p.z); }
// Hood: a cloth hood round the head, open where your face is, down to the neck.
float hood(vec3 p){
  vec3 e = p - vec3(0.0, 0.08, -0.44);
  e.y -= 0.08 * smoothstep(0.2, -0.6, e.z) * smoothstep(0.2, 0.8, e.y);
  float shell = abs(sdEll(e, vec3(0.7, 0.88, 0.76))) - 0.03;
  float fold = 0.008 * sin(atan(e.z, e.x) * 9.0 + e.y * 6.0);
  return max(max(shell + fold, -faceHole(p, -0.3)), -p.y - 0.85) * 0.85;
}
// Wizard hat: a wide brim and a tall, bent cone with a band.
float wizard(vec3 p){
  vec3 q = p - vec3(0.0, 0.52, -0.42);
  q.yz = rot(q.yz, -0.12);
  float brim = max(length(q.xz) - 0.88, abs(q.y - 0.02 * length(q.xz)) - 0.014);
  float cone = min(sdRCone(q, vec3(0.0), vec3(0.03, 0.55, -0.04), 0.48, 0.2), sdRCone(q, vec3(0.03, 0.55, -0.04), vec3(0.34, 0.98, -0.22), 0.2, 0.012));
  float band = max(abs(length(q.xz) - 0.47) - 0.012, abs(q.y - 0.07) - 0.05);
  return min(min(brim, cone), band);
}
// Top hat: a stiff brim, a tall crown and a band.
float tophat(vec3 p){
  vec3 q = p - vec3(0.0, 0.5, -0.42);
  q.yz = rot(q.yz, -0.08);
  vec2 o = q.xz / vec2(1.0, 0.9);
  float brim = max(length(o) - 0.74, abs(q.y - 0.05 * o.x * o.x) - 0.014);
  float crown = max(length(o) - 0.45 - 0.03 * smoothstep(0.0, 0.8, q.y), abs(q.y - 0.4) - 0.4);
  float band = max(abs(length(o) - 0.465) - 0.01, abs(q.y - 0.1) - 0.065);
  return min(min(brim, crown), band);
}
// Turban: cloth wound round the head in tilted layers, a jewel at the front.
float turban(vec3 p){
  vec3 q = p - vec3(0.0, 0.3, -0.42);
  float d = 1e9;
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    vec3 l = q - vec3(0.0, fi * 0.1, 0.0);
    l.xy = rot(l.xy, (mod(fi, 2.0) - 0.5) * 0.22);
    float R = 0.56 - fi * 0.075 - 0.025 * fi * fi * 0.2;
    d = smin(d, length(vec2(length(l.xz / vec2(1.0, 1.1)) - R, l.y)) - 0.085, 0.05);
  }
  d = smin(d, sdEll(q - vec3(0.0, 0.42, 0.0), vec3(0.3, 0.12, 0.32)), 0.06);
  d = min(d, length(q - vec3(0.0, 0.12, 0.6)) - 0.045);
  return d;
}
// Beanie: a ribbed knit cap with a turned-up cuff and a pompom.
float beanie(vec3 p){
  vec3 e = p - vec3(0.0, 0.15, -0.42);
  float an = atan(e.z, e.x);
  float cap = max(abs(sdEll(e, vec3(0.6, 0.74, 0.68))) - 0.03 + 0.007 * sin(an * 44.0), 0.3 - p.y);
  float cuff = max(abs(sdEll(e, vec3(0.63, 0.77, 0.71))) - 0.04 + 0.006 * sin(an * 44.0), abs(p.y - 0.36) - 0.07);
  vec3 pp = p - vec3(0.0, 0.92, -0.42);
  float pom = length(pp) - 0.14 - 0.015 * sin(pp.x * 60.0) * sin(pp.y * 55.0) * sin(pp.z * 50.0);
  return min(min(cap, cuff), pom * 0.8);
}
// Cat ears: two pointed ears on top, a soft inner hollow.
float catears(vec3 p){
  vec3 q = vec3(abs(p.x), p.yz) - vec3(0.34, 0.58, -0.45);
  q.xy = rot(q.xy, 0.28);
  q.z *= 2.6;
  float ear = sdRCone(q, vec3(0.0), vec3(0.0, 0.5, 0.0), 0.24, 0.015) / 2.6;
  float inner = sdRCone(q - vec3(0.0, 0.04, 0.08), vec3(0.0), vec3(0.0, 0.42, 0.0), 0.17, 0.01) / 2.6;
  return max(ear, -inner);
}
// TV head: an old set round your head, your face on its screen, two antennas.
float tv(vec3 p){
  vec3 b = p - vec3(0.0, 0.05, -0.42);
  float box = sdRBox(b, vec3(0.8, 0.68, 0.56), 0.08);
  float screen = sdRBox(b - vec3(0.0, 0.0, 0.5), vec3(0.6, 0.5, 0.4), 0.1);
  float inside = sdRBox(b, vec3(0.72, 0.6, 0.48), 0.05);
  float d = max(box, -min(screen, inside));
  vec3 q = vec3(abs(p.x), p.yz);
  d = min(d, sdRCone(q, vec3(0.1, 0.72, -0.45), vec3(0.42, 1.22, -0.55), 0.02, 0.01));
  d = min(d, length(q - vec3(0.42, 1.22, -0.55)) - 0.035);
  d = min(d, length(p - vec3(0.7, -0.2, 0.15)) - 0.045);
  return d;
}
// Lantern: a lit cage round your head, a cap and a ring to hang it by.
float lantern(vec3 p){
  vec3 q = p - vec3(0.0, 0.05, -0.42);
  float an = atan(q.z, q.x);
  float seg = 6.2831853 / 8.0;
  float a = an - seg * floor(an / seg + 0.5);
  vec2 rr = vec2(cos(a), sin(a)) * length(q.xz);
  float bars = max(length(vec2(rr.x - 0.7, rr.y)) - 0.02, abs(q.y) - 0.72);
  float rings = min(length(vec2(length(q.xz) - 0.7, q.y - 0.72)) - 0.03, length(vec2(length(q.xz) - 0.7, q.y + 0.72)) - 0.03);
  float cap = max(sdRCone(q, vec3(0.0, 0.72, 0.0), vec3(0.0, 1.0, 0.0), 0.74, 0.12), -(q.y - 0.73));
  float hook = length(vec2(length(q.xy - vec2(0.0, 1.12)) - 0.1, q.z)) - 0.018;
  return min(min(bars, rings), min(cap, hook));
}
// Fishbowl: a glass bowl over your head, a little fish swimming round inside.
float bowlGlass(vec3 p){ vec3 q = p - vec3(0.0, 0.06, -0.38); return max(abs(length(q) - 0.84) - 0.012, -(q.y + 0.66)); }
float bowlFish(vec3 p){
  vec3 q = p - vec3(0.0, 0.2 + 0.1 * sin(uTime * 0.9), -0.38);
  float t = uTime * 0.7;
  q.xz = rot(q.xz, t);
  q -= vec3(0.66, 0.0, 0.0);
  float body = sdEll(q, vec3(0.05, 0.045, 0.1));
  vec3 tl = q - vec3(0.0, 0.0, -0.12);
  tl.y += 0.02 * sin(uTime * 9.0);
  float tail = sdEll(tl, vec3(0.008, 0.05, 0.035));
  return min(body, tail);
}
float fishbowl(vec3 p){ return min(bowlGlass(p), bowlFish(p)); }
// Snow globe: a glass globe over your head on a wooden base, snow falling inside.
float globeGlass(vec3 p){ return abs(length(p - vec3(0.0, 0.08, -0.38)) - 0.86) - 0.012; }
float globeSnow(vec3 p){
  float d = 1e9;
  for (int i = 0; i < 22; i++) {
    float fi = float(i);
    float fall = mod(hash(fi) * 1.5 + uTime * (0.05 + 0.04 * hash(fi + 3.0)), 1.5);
    vec3 s = vec3((hash(fi + 1.0) - 0.5) * 1.3, 0.8 - fall, -0.38 + (hash(fi + 2.0) - 0.5) * 1.2);
    s.x += 0.05 * sin(uTime + fi);
    if (length(s - vec3(0.0, 0.08, -0.38)) < 0.8) d = min(d, length(p - s) - 0.018);
  }
  return d;
}
float globeBase(vec3 p){ return max(length((p - vec3(0.0, -0.88, -0.38)).xz) - 0.62, abs(p.y + 0.88) - 0.1); }
float snowglobe(vec3 p){ return min(min(globeGlass(p), globeSnow(p)), globeBase(p)); }
// Pumpkin: a ribbed pumpkin as your head, your face in the carved front.
float pumpkin(vec3 p){
  vec3 e = p - vec3(0.0, 0.06, -0.46);
  float an = atan(e.z, e.x);
  float rib = 0.035 * abs(sin(an * 4.0));
  float d = sdEll(e, vec3(0.8, 0.66, 0.74)) + rib;
  d = min(d * 0.8, sdRCone(p, vec3(0.0, 0.66, -0.46), vec3(0.06, 0.88, -0.52), 0.07, 0.045));
  return d;
}
// Disco ball: a mirrored ball as your head, each tile catching the light.
float disco(vec3 p){ return length(p - vec3(0.0, 0.08, -0.46)) - 0.78; }
// Low-poly: your head as a faceted solid.
float lowpoly(vec3 p){
  vec3 e = (p - vec3(0.0, 0.1, -0.46)) / vec3(0.66, 0.8, 0.72);
  float d = -1e9;
  for (int i = 0; i < 22; i++) {
    vec3 n = normalize(hash3(float(i) * 3.1 + 1.0) * 2.0 - 1.0);
    d = max(d, dot(e, n) - 0.92 - 0.06 * hash(float(i) + 5.0));
  }
  return d * 0.66;
}
// Voxels: your head built from little cubes.
float voxel(vec3 p){
  float s = 0.11;
  vec3 c = (floor(p / s) + 0.5) * s;
  float inside = sdEll(c - vec3(0.0, 0.1, -0.46), vec3(0.68, 0.8, 0.72));
  float box = sdRBox(p - c, vec3(s * 0.5 - 0.004), 0.006);
  float far = sdEll(p - vec3(0.0, 0.1, -0.46), vec3(0.68, 0.8, 0.72)) - s;
  if (far > 0.0) return max(far, s * 0.3);
  return inside < 0.0 ? box : s * 0.3;
}
// Folded paper: an origami head, mirrored folds with sharp creases.
float paper(vec3 p){
  vec3 e = p - vec3(0.0, 0.1, -0.46);
  e.x = abs(e.x);
  float d = -1e9;
  d = max(d, dot(e, normalize(vec3(0.9, 0.25, 0.3))) - 0.58);
  d = max(d, dot(e, normalize(vec3(0.55, 0.8, 0.2))) - 0.62);
  d = max(d, dot(e, normalize(vec3(0.0, 1.0, -0.2))) - 0.72);
  d = max(d, dot(e, normalize(vec3(0.6, 0.2, -0.8))) - 0.6);
  d = max(d, dot(e, normalize(vec3(0.0, 0.3, -1.0))) - 0.66);
  d = max(d, dot(e, normalize(vec3(0.7, -0.6, -0.2))) - 0.6);
  d = max(d, dot(e, normalize(vec3(0.0, -1.0, 0.1))) - 0.7);
  d = max(d, dot(e, normalize(vec3(0.5, 0.4, 0.8))) - 0.56);
  d = max(d, dot(e, normalize(vec3(0.3, -0.5, 0.8))) - 0.56);
  // Two folded points on top, like ears of paper.
  vec3 t = e - vec3(0.3, 0.62, -0.05);
  float ear = max(max(dot(t, normalize(vec3(1.0, 0.35, 0.0))), dot(t, normalize(vec3(-1.0, 0.35, 0.0)))), max(abs(t.z) - 0.03, -t.y - 0.05)) - 0.0;
  ear = max(ear, t.y - 0.3);
  return min(d, ear);
}
// Balloon twist: balloon loops round your head, pinched into segments.
float balloon(vec3 p){
  vec3 c = vec3(0.0, 0.32, -0.42);
  float d = 1e9;
  vec3 prev = c + vec3(0.6, 0.0, 0.0);
  for (int i = 1; i <= 10; i++) {
    float a = float(i) / 10.0 * 6.2831853;
    vec3 nx = c + vec3(0.6 * cos(a), 0.0, 0.62 * sin(a));
    vec3 m = (prev + nx) * 0.5; vec3 ax = nx - prev; float L = length(ax);
    vec3 u = ax / L; vec3 q = p - m; float al = dot(q, u);
    d = min(d, sdEll(vec3(length(q - u * al), al, 0.0), vec3(0.075, L * 0.55, 0.075)));
    prev = nx;
  }
  for (int k = 0; k < 2; k++) {
    vec3 pv = c + (k == 0 ? vec3(-0.6, 0.0, 0.0) : vec3(0.0, 0.0, -0.62));
    for (int i = 1; i <= 6; i++) {
      float a = float(i) / 6.0 * 3.14159265;
      vec3 nx = k == 0 ? c + vec3(-0.6 * cos(a), 0.62 * sin(a), 0.0) : c + vec3(0.0, 0.62 * sin(a), -0.62 * cos(a));
      vec3 m = (pv + nx) * 0.5; vec3 ax = nx - pv; float L = length(ax);
      vec3 u = ax / L; vec3 q = p - m; float al = dot(q, u);
      d = min(d, sdEll(vec3(length(q - u * al), al, 0.0), vec3(0.075, L * 0.55, 0.075)));
      pv = nx;
    }
  }
  return d * 0.8;
}
// Knitted: your head in chunky knit, rows of V stitches.
float knit(vec3 p){
  vec3 e = p - vec3(0.0, 0.1, -0.46);
  float an = atan(e.z, e.x);
  float u = an * 9.0;
  float v = e.y * 16.0;
  float st = abs(fract(u) - 0.5) * 2.0;
  float vv = fract(v + st * 0.5);
  float bump = 0.02 * (1.0 - abs(vv - 0.5) * 2.0);
  return (sdEll(e, vec3(0.66, 0.8, 0.72)) - bump) * 0.8;
}
// Mushroom cap: a wide spotted cap over your head, gills underneath.
float mushCap(vec3 p){
  vec3 q = p - vec3(0.0, 0.5, -0.42);
  float cap = sdEll(q, vec3(0.95, 0.5, 0.95));
  float an = atan(q.z, q.x);
  float under = q.y + 0.04 - 0.08 * length(q.xz) - 0.012 * sin(an * 60.0);
  return max(cap, -under) * 0.85;
}
float mushroom(vec3 p){ return mushCap(p); }
// Coral: branching coral growing up from your head.
float coral(vec3 p){
  vec3 b = vec3(0.0, 0.62, -0.46);
  float d = sdEll(p - b, vec3(0.42, 0.12, 0.42));
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float a = fi * 1.257 + 0.3;
    vec3 r0 = b + vec3(0.25 * cos(a), 0.02, 0.25 * sin(a));
    vec3 r1 = r0 + vec3(0.15 * cos(a), 0.36 + 0.1 * hash(fi), 0.15 * sin(a));
    d = smin(d, sdRCone(p, r0, r1, 0.07, 0.045), 0.05);
    for (int k = 0; k < 2; k++) {
      float s = k == 0 ? -1.0 : 1.0;
      vec3 t = r1 + vec3(0.14 * cos(a + s * 0.9), 0.2 + 0.08 * hash(fi + float(k)), 0.14 * sin(a + s * 0.9));
      d = smin(d, sdRCone(p, r1, t, 0.045, 0.03), 0.04);
      d = min(d, length(p - t) - 0.045);
    }
  }
  return d - 0.006 * sin(p.x * 70.0) * sin(p.y * 70.0) * sin(p.z * 70.0);
}
// Ivy: two vines winding round your head, leaves along them.
float ivy(vec3 p){
  float d = 1e9;
  for (int v = 0; v < 2; v++) {
    vec3 prev = vec3(0.0);
    for (int i = 0; i <= 16; i++) {
      float t = float(i) / 16.0;
      float a = t * 7.0 + float(v) * 3.14159 + 0.4;
      vec3 s = vec3(0.64 * cos(a), 0.85 - t * 1.2, -0.44 + 0.7 * sin(a));
      if (i > 0) d = min(d, sdRCone(p, prev, s, 0.016, 0.016));
      if (mod(float(i), 2.0) == 1.0) {
        vec3 l = p - s - vec3(cos(a), 0.15, sin(a)) * 0.05;
        l.xy = rot(l.xy, a + float(v));
        d = min(d, sdEll(l, vec3(0.07, 0.045, 0.01)) * 0.6);
      }
      prev = s;
    }
  }
  return d;
}
// Bird's nest: a nest of twigs on your head, three eggs in it.
float nest(vec3 p){
  vec3 q = p - vec3(0.0, 0.74, -0.44);
  float an = atan(q.z, q.x);
  float tw = 0.02 * sin(an * 23.0 + q.y * 40.0) + 0.015 * sin(an * 37.0 - q.y * 60.0);
  float bowl = max(length(vec2(length(q.xz) - 0.3, q.y + 0.02)) - 0.1 - tw, -(length(q - vec3(0.0, 0.12, 0.0)) - 0.27));
  float eggs = 1e9;
  for (int i = 0; i < 3; i++) {
    float a = float(i) * 2.0944 + 0.5;
    vec3 c = q - vec3(0.11 * cos(a), 0.03, 0.11 * sin(a));
    c.xy = rot(c.xy, 0.4 * cos(a));
    eggs = min(eggs, sdEll(c, vec3(0.06, 0.08, 0.06)));
  }
  return min(bowl * 0.8, eggs);
}
// Bonsai: a little windswept tree growing from the top of your head.
float bonsaiLeaves(vec3 p){
  vec3 b = vec3(0.0, 0.62, -0.46);
  vec3 a1 = b + vec3(0.12, 0.25, 0.0), a2 = a1 + vec3(-0.18, 0.2, 0.05), a3 = a2 + vec3(0.25, 0.15, -0.05);
  float leaf = 1e9;
  for (int i = 0; i < 4; i++) {
    vec3 o = i == 0 ? a3 + vec3(0.05, 0.05, 0.0) : i == 1 ? a1 + vec3(0.38, 0.08, 0.04) : i == 2 ? a2 + vec3(-0.12, 0.04, 0.02) : a2 + vec3(0.1, 0.12, -0.1);
    vec3 c = p - o;
    leaf = min(leaf, sdEll(c, vec3(0.2, 0.08, 0.16)) - 0.02 * sin(c.x * 40.0) * sin(c.z * 40.0));
  }
  return leaf * 0.8;
}
float bonsai(vec3 p){
  vec3 b = vec3(0.0, 0.62, -0.46);
  vec3 a1 = b + vec3(0.12, 0.25, 0.0), a2 = a1 + vec3(-0.18, 0.2, 0.05), a3 = a2 + vec3(0.25, 0.15, -0.05);
  float d = min(min(sdRCone(p, b, a1, 0.07, 0.05), sdRCone(p, a1, a2, 0.05, 0.035)), sdRCone(p, a2, a3, 0.035, 0.02));
  d = min(d, sdRCone(p, a1, a1 + vec3(0.32, 0.06, 0.04), 0.035, 0.015));
  return min(min(d, bonsaiLeaves(p)), sdEll(p - b, vec3(0.18, 0.05, 0.18)));
}
// Tentacles: from the back of your head, curling and writhing.
float tentacles(vec3 p){
  float d = 1e9;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    float a = -1.2 + fi * 0.48;
    vec3 prev = vec3(0.45 * sin(a), 0.35 + 0.2 * cos(a), -0.7);
    vec3 dir = normalize(vec3(sin(a) * 1.2, cos(a) * 0.8 + 0.3, -0.4));
    float r = 0.075;
    for (int k = 0; k < 7; k++) {
      float fk = float(k);
      dir.xy = rot(dir.xy, (0.18 + 0.12 * sin(uTime * 1.3 + fi * 1.7 + fk * 0.6)) * (mod(fi, 2.0) * 2.0 - 1.0));
      vec3 nx = prev + dir * 0.13;
      float r2 = r * 0.8;
      d = min(d, sdRCone(p, prev, nx, r, r2));
      prev = nx; r = r2;
    }
  }
  return d;
}
// Unicorn horn: one spiralled horn from your forehead.
float unicorn(vec3 p){
  vec3 a = vec3(0.0, 0.42, -0.06), b = vec3(0.0, 1.12, 0.2);
  vec3 ax = normalize(b - a);
  vec3 q = p - a;
  float h = dot(q, ax);
  vec3 r = q - ax * h;
  float an = atan(r.x, dot(r, normalize(cross(ax, vec3(1.0, 0.0, 0.0)))));
  float d = sdRCone(p, a, b, 0.075, 0.004);
  return d + 0.01 * sin(an + h * 55.0) * smoothstep(0.75, 0.0, h);
}
// Dragon frills: fans of webbing either side of your head, spreading as you talk.
float frills(vec3 p){
  vec3 q = vec3(abs(p.x), p.yz) - vec3(0.28, 0.0, -0.62);
  q.xz = rot(q.xz, 0.5);
  float spread = 0.75 + 0.35 * uVoice;
  float an = atan(q.y, q.x);
  float r = length(q.xy);
  float edge = 0.5 + 0.35 * spread - 0.06 * abs(sin(an * 6.0));
  float web = max(max(r - edge, 0.12 - r), max(abs(q.z) - 0.008, abs(an) - 1.25 * spread));
  float seg = 0.42 * spread;
  float sa = an - seg * floor(an / seg + 0.5);
  vec2 sp = vec2(cos(sa), sin(sa)) * r;
  float spine = max(length(vec2(sp.y, q.z)) - 0.014, max(r - edge - 0.04, max(0.1 - r, abs(an) - 1.3 * spread)));
  return min(web, spine);
}
// Feather crest: a fan of long feathers from the back of your head.
float crest(vec3 p){
  float d = 1e9;
  for (int i = 0; i < 7; i++) {
    float fi = float(i);
    float a = -0.75 + fi * 0.25;
    vec3 q = p - vec3(0.0, 0.62, -0.62);
    q.xy = rot(q.xy, a * 0.9);
    q.yz = rot(q.yz, 0.5 + 0.06 * sin(uTime * 1.5 + fi));
    q.y -= 0.32;
    q.z += 0.25 * q.y * q.y;
    d = min(d, sdEll(q, vec3(0.055, 0.34, 0.012)) * 0.5);
  }
  return d;
}
// Flame crown: tongues of fire flickering up round the top of your head.
float flame(vec3 p){
  vec3 q = p - vec3(0.0, 0.5, -0.42);
  float d = 1e9;
  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    float a = fi * 0.6283 + 0.2;
    float h = 0.22 + 0.12 * hash(fi) + 0.06 * sin(uTime * (5.0 + hash(fi + 2.0) * 4.0) + fi);
    vec3 c = q - vec3(0.44 * cos(a), h * 0.6, 0.44 * sin(a));
    c.x += 0.03 * sin(uTime * 7.0 + c.y * 12.0 + fi);
    float w = 0.09 * smoothstep(h * 1.1, -h * 0.4, c.y);
    d = smin(d, sdEll(c, vec3(w + 0.01, h, w + 0.01)) * 0.7, 0.06);
  }
  return d;
}
// Water halo: a ring of rippling water round your head, drops circling it.
float waterhalo(vec3 p){
  vec3 q = p - vec3(0.0, 0.4, -0.42);
  q.yz = rot(q.yz, 0.3);
  float an = atan(q.z, q.x);
  float ring = length(vec2(length(q.xz) - 0.72, q.y)) - 0.06 - 0.02 * sin(an * 7.0 + uTime * 3.0);
  float drops = 1e9;
  for (int i = 0; i < 7; i++) {
    float a = float(i) * 0.8976 + uTime * 0.8;
    drops = min(drops, length(q - vec3(0.86 * cos(a), 0.08 * sin(uTime * 2.0 + float(i)), 0.86 * sin(a))) - 0.035);
  }
  return min(ring * 0.8, drops);
}
// Storm cloud: a dark cloud over your head, lightning flashing down past you.
float stormCloud(vec3 p){
  vec3 q = p - vec3(0.0, 1.0, -0.42);
  float d = length(q) - 0.25;
  for (int i = 0; i < 6; i++) { float a = float(i) * 1.047; d = smin(d, length(q - vec3(0.34 * cos(a), 0.04 * sin(a * 2.0), 0.24 * sin(a))) - 0.17, 0.12); }
  return d;
}
float stormBolt(vec3 p){
  float d = 1e9;
  for (int k = 0; k < 2; k++) {
    float fk = float(k);
    float cyc = floor(uTime * 0.7 + fk * 0.5);
    if (fract(uTime * 0.7 + fk * 0.5) > 0.22) continue;
    float sx = (fk * 2.0 - 1.0) * (0.55 + 0.15 * hash(cyc + fk));
    vec3 prev = vec3(sx * 0.6, 0.85, -0.42);
    for (int i = 1; i <= 6; i++) {
      float fi = float(i);
      vec3 nx = vec3(sx + 0.12 * (hash(cyc * 7.0 + fi + fk) - 0.5) * 2.0, 0.85 - fi * 0.26, -0.42 + 0.1 * (hash(cyc + fi * 3.0) - 0.5));
      d = min(d, sdRCone(p, prev, nx, 0.016, 0.012));
      prev = nx;
    }
  }
  return d;
}
float storm(vec3 p){ return min(stormCloud(p), stormBolt(p)); }
// Ice spikes: a crown of jagged ice, clear at the tips.
float icespikes(vec3 p){
  vec3 q = p - vec3(0.0, 0.42, -0.42);
  float d = abs(length(vec2(length(q.xz) - 0.5, q.y))) - 0.05;
  for (int i = 0; i < 13; i++) {
    float fi = float(i);
    float a = fi * 0.4833 + 0.2 * hash(fi);
    vec3 o = vec3(0.5 * cos(a), 0.0, 0.5 * sin(a));
    vec3 tip = o + vec3(0.15 * cos(a) * hash(fi + 1.0), 0.22 + 0.32 * hash(fi + 2.0), 0.15 * sin(a) * hash(fi + 1.0));
    d = min(d, sdRCone(q, o, tip, 0.06, 0.004));
  }
  return d;
}
// Eclipse: a black disc behind your head, the sun's corona flaring round it.
float eclipse(vec3 p){
  vec3 c = p - vec3(0.0, 0.22, -1.1);
  float disc = max(length(c.xy) - 0.78, abs(c.z) - 0.01);
  float an = atan(c.y, c.x);
  float ray = 0.08 + 0.1 * pow(abs(sin(an * 7.0 + uTime * 0.3)), 6.0) + 0.04 * sin(an * 23.0 - uTime);
  float corona = max(max(length(c.xy) - 0.8 - ray, 0.77 - length(c.xy)), abs(c.z + 0.02) - 0.006);
  return min(disc, corona);
}
// Black hole: a dark sphere behind your head, a glowing disc swirling round it.
float bhCore(vec3 p){ return length(p - vec3(0.0, 0.3, -1.2)) - 0.42; }
float bhDisc(vec3 p){
  vec3 q = p - vec3(0.0, 0.3, -1.2);
  q.yz = rot(q.yz, 0.35);
  q.xy = rot(q.xy, -0.25);
  float r = length(q.xz);
  return max(max(r - 1.25, 0.5 - r), abs(q.y) - 0.008 - 0.01 * (1.0 - smoothstep(0.5, 1.2, r)));
}
float blackhole(vec3 p){ return min(bhCore(p), bhDisc(p)); }
// Planets: four small worlds orbiting you, one with rings.
float planets(vec3 p){
  vec3 q = p - vec3(0.0, 0.15, -0.42);
  float d = 1e9;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float R = 0.72 + fi * 0.16;
    float t = uTime * (0.6 - fi * 0.1) + fi * 1.7;
    vec3 o = vec3(R * cos(t), 0.0, R * sin(t));
    o.yz = rot(o.yz, 0.25 + fi * 0.12);
    o.xy = rot(o.xy, (fi - 1.5) * 0.15);
    float rr = 0.08 + 0.05 * hash(fi + 4.0);
    vec3 l = q - o;
    d = min(d, length(l) - rr);
    if (i == 2) { l.yz = rot(l.yz, 0.5); d = min(d, max(abs(length(l.xz) - rr * 1.9) - rr * 0.45, abs(l.y) - 0.004)); }
  }
  return d;
}
// Glowing brain: your brain showing at the top of your head, pulsing.
float brain(vec3 p){
  vec3 q = p - vec3(0.0, 0.5, -0.48);
  float b = sdEll(q, vec3(0.52, 0.36, 0.62));
  float gy = 0.025 * sin(q.x * 26.0 + 3.0 * sin(q.z * 14.0)) * sin(q.z * 22.0 + 2.0 * sin(q.y * 20.0));
  b = max(b + gy, 0.012 - abs(q.x));
  return max(b * 0.75, 0.25 - p.y);
}
// Wire cage: a hollow cage of wire round your head.
float cage(vec3 p){
  vec3 e = p - vec3(0.0, 0.08, -0.44);
  float shell = abs(sdEll(e, vec3(0.72, 0.84, 0.76))) - 0.012;
  float an = atan(e.z, e.x);
  float seg = 6.2831853 / 14.0;
  float mer = abs(an - seg * floor(an / seg + 0.5)) * length(e.xz) - 0.012;
  float lat = abs(e.y - 0.16 * floor(e.y / 0.16 + 0.5)) - 0.012;
  return max(shell, min(mer, lat)) * 0.8;
}
float map(vec3 p){
  if (uShape == S_HOOD) return hood(p);
  if (uShape == S_WIZARD) return wizard(p);
  if (uShape == S_TOPHAT) return tophat(p);
  if (uShape == S_TURBAN) return turban(p);
  if (uShape == S_BEANIE) return beanie(p);
  if (uShape == S_CATEARS) return catears(p);
  if (uShape == S_TV) return tv(p);
  if (uShape == S_LANTERN) return lantern(p);
  if (uShape == S_FISHBOWL) return fishbowl(p);
  if (uShape == S_SNOWGLOBE) return snowglobe(p);
  if (uShape == S_PUMPKIN) return pumpkin(p);
  if (uShape == S_DISCO) return disco(p);
  if (uShape == S_LOWPOLY) return lowpoly(p);
  if (uShape == S_VOXEL) return voxel(p);
  if (uShape == S_PAPER) return paper(p);
  if (uShape == S_BALLOON) return balloon(p);
  if (uShape == S_KNIT) return knit(p);
  if (uShape == S_MUSHROOM) return mushroom(p);
  if (uShape == S_CORAL) return coral(p);
  if (uShape == S_IVY) return ivy(p);
  if (uShape == S_NEST) return nest(p);
  if (uShape == S_BONSAI) return bonsai(p);
  if (uShape == S_TENTACLES) return tentacles(p);
  if (uShape == S_UNICORN) return unicorn(p);
  if (uShape == S_FRILLS) return frills(p);
  if (uShape == S_CREST) return crest(p);
  if (uShape == S_FLAME) return flame(p);
  if (uShape == S_WATERHALO) return waterhalo(p);
  if (uShape == S_STORM) return storm(p);
  if (uShape == S_ICESPIKES) return icespikes(p);
  if (uShape == S_ECLIPSE) return eclipse(p);
  if (uShape == S_BLACKHOLE) return blackhole(p);
  if (uShape == S_PLANETS) return planets(p);
  if (uShape == S_BRAIN) return brain(p);
  if (uShape == S_CAGE) return cage(p);
  if (uShape == S_SHATTER) return shatter(p);
  if (uShape == S_MELT) return melt(p);
  if (uShape == S_ANTLERS) return antlers(p);
  if (uShape == S_ORBITS) return orbits(p);
  if (uShape == S_SLICED) return sliced(p);
  if (uShape == S_CRYSTALS) return crystals(p);
  if (uShape == S_METAL) return metal(p);
  if (uShape == S_THORNS) return thorns(p);
  if (uShape == S_LATTICE) return lattice(p);
  if (uShape == S_HALO) return halo(p);
  if (uShape == S_LAUREL) return laurel(p);
  if (uShape == S_CIRCLET) return circlet(p);
  if (uShape == S_VEIL) return min(veilCloth(p), veilCoins(p));
  if (uShape == S_VISOR) return visor(p);
  if (uShape == S_PLUMES) return plumes(p);
  if (uShape == S_SHARDS) return shards(p);
  if (uShape == S_RIBBON) return ribbon(p);
  if (uShape == S_STARS) return stars(p);
  if (uShape == S_PETALS) return petals(p);
  if (uShape == S_SMOKE) return smoke(p);
  if (uShape == S_ATOM) return atom(p);
  if (uShape == S_HELM) return helm(p);
  if (uShape == S_FLOWERS) return flowers(p);
  if (uShape == S_PHONES) return phones(p);
  if (uShape == S_THORNHALO) return thornhalo(p);
  if (uShape == S_JELLY) return jelly(p);
  if (uShape == S_CLOUD) return cloud(p);
  if (uShape == S_SATURN) return saturn(p);
  if (uShape == S_CRANES) return cranes(p);
  if (uShape == S_GEARS) return gears(p);
  if (uShape == S_CANDLES) return candles(p);
  if (uShape == S_FIREFLIES) return fireflies(p);
  if (uShape == S_PERK) return perk(p);
  if (uShape == S_SUN) return sun(p);
  if (uShape == S_ANTENNAE) return antennae(p);
  if (uShape == S_HAIR) return hair(p);
  if (uShape == S_MOHAWK) return mohawk(p);
  if (uShape == S_BRAIDS) return braids(p);
  if (uShape == S_BEARD) return beard(p);
  if (uShape == S_COLLAR) return collar(p);
  if (uShape == S_SCARF) return scarf(p);
  if (uShape == S_RUFF) return ruff(p);
  if (uShape == S_PAULDRONS) return pauldrons(p);
  if (uShape == S_MANTLE) return mantle(p);
  if (uShape == S_WINGS) return wings(p);
  if (uShape == S_WORD) return wordBand(p);
  vec3 q = vec3(abs(p.x), p.yz);
  // Bubble: a glass sphere round the whole head.
  if (uShape == 1) return abs(length(p - vec3(0.0, 0.04, -0.3)) - 0.7) - 0.01;
  if (uShape == 2) {
    // Egg: you hatching from a cracked shell, its broken rim round your jaw.
    vec3 e = p - vec3(0.0, -0.25, -0.38);
    e.x /= 1.0 + 0.2 * e.y;
    float shell = abs(sdEll(e, vec3(0.62, 0.82, 0.66))) - 0.018;
    float an = atan(e.z, e.x);
    float rim = -0.02 + 0.09 * abs(fract(an * 1.6) - 0.5) * 2.0 + 0.04 * sin(an * 5.0);
    return max(shell, e.y - rim) * 0.85;
  }
  // Block: a cube, edges just softened.
  if (uShape == 3) return sdRBox(p - vec3(0.0, 0.08, -0.42), vec3(0.62), 0.035);
  // Horns, ears, a crown, spikes: on their own round the face, no head under them.
  float d = 1e9;
  if (uShape == 4) {
    vec3 a0 = vec3(0.3, 0.44, -0.25), a1 = vec3(0.62, 0.62, -0.3), a2 = vec3(0.76, 0.94, -0.2), a3 = vec3(0.6, 1.2, -0.02);
    float h = min(min(sdRCone(q, a0, a1, 0.13, 0.1), sdRCone(q, a1, a2, 0.1, 0.06)), sdRCone(q, a2, a3, 0.06, 0.012));
    // Growth rings along the horn.
    h += 0.006 * sin(length(q - a0) * 70.0) * smoothstep(0.9, 0.2, length(q - a0));
    return smin(d, h, 0.08);
  }
  if (uShape == 5) {
    // Ears: long and pointed, at the sides of the face, sweeping up and back.
    vec3 e = q - vec3(0.47, 0.0, -0.4); e.x *= 2.4;
    float ear = sdRCone(e, vec3(0.0, -0.12, 0.0), vec3(0.3, 0.5, -0.24), 0.16, 0.012) / 2.4;
    float inner = sdRCone(e - vec3(0.13, 0.0, 0.0), vec3(0.0, -0.06, 0.02), vec3(0.27, 0.4, -0.18), 0.1, 0.008) / 2.4;
    return max(ear, -inner);
  }
  if (uShape == 6) {
    vec3 c = p - vec3(0.0, 0.58, -0.4);
    float r = length(c.xz); float an = atan(c.z, c.x);
    float top = 0.12 + 0.2 * pow(abs(cos(an * 3.5)), 6.0);
    float ring = abs(r - 0.42) - 0.035;
    float crown = max(ring, max(-c.y - 0.04, c.y - top)) * 0.8;
    // A ball on each point, and a band of stones round the base.
    float seg = 3.14159265 / 3.5;
    float a = an - seg * floor(an / seg + 0.5);
    vec2 rc = vec2(cos(a), sin(a)) * 0.42;
    float ball = length(vec3(rc.x, c.y - 0.335, rc.y)) - 0.035;
    float a2 = an - seg * (floor(an / seg) + 0.5);
    vec2 rs = vec2(cos(a2), sin(a2)) * 0.455;
    float stone = length(vec3(rs.x, c.y - 0.05, rs.y)) - 0.028;
    return min(d, min(crown, min(ball, stone)));
  }
  if (uShape == 7) {
    // Spikes: a crest from the brow over the crown, longest on top.
    for (int i = 0; i < 9; i++) {
      float ph = 1.0 + float(i) * 0.26;
      float side = mod(float(i), 2.0) * 2.0 - 1.0;
      vec3 n = normalize(vec3(side * 0.45, sin(ph), cos(ph)));
      vec3 b = HC + vec3(side * 0.08, n.y * 0.62, n.z * 0.55);
      d = min(d, sdRCone(p, b, b + n * (0.16 + 0.22 * sin(ph * 0.9)), 0.075, 0.004));
    }
    return d;
  }
  return d;
}
vec3 nrm(vec3 p){
  vec2 e = vec2(0.002, -0.002);
  return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) + e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}
vec3 tri(vec3 p, vec3 n){
  vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z;
  p /= 0.9;
  return texture2D(uTex, p.yz).rgb * w.x + texture2D(uTex, p.xz).rgb * w.y + texture2D(uTex, p.xy).rgb * w.z;
}
void main(){
  vec2 P = uOrig + vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y) * uSide;
  vec3 rel = vec3(P - uC, -4.0 * uL);
  vec3 ro = vec3(dot(rel, uR), dot(rel, uU), dot(rel, uF)) / uL;
  vec3 rd = vec3(uR.z, uU.z, uF.z);
  float t = 0.0, dm = 1e9; bool hit = false;
  for (int i = 0; i < 90; i++) {
    float d = map(ro + rd * t);
    dm = min(dm, d);
    if (d < 0.0015) {
      if (uShape == S_WORD && wordInk(ro + rd * t) < 0.5) { t += 0.012; continue; }
      hit = true; break;
    }
    t += d;
    if (t > 9.0) break;
  }
  float px = uSide / uRes.x / uL;
  if (!hit) {
    if (uLayer == 1) { gl_FragColor = vec4(0.0); return; }
    float a = uShape == S_WORD ? 0.0 : 1.0 - smoothstep(0.0, px, dm); gl_FragColor = vec4(uCol * 0.15 * a, a); return;
  }
  vec3 p = ro + rd * t;
  if (uLayer >= 0) {
    // In front of your face: over the face's oval, nearer than its surface.
    // A real depth test against your face (an ellipsoid the face's size):
    // nearer along this ray than the face, or beside it, and it's in front.
    vec3 fr = vec3(0.45, 0.58, 0.4);
    vec3 oo = (ro - vec3(0.0, 0.0, -0.32)) / fr, dd = rd / fr;
    float qa = dot(dd, dd), qb = dot(oo, dd), qc = dot(oo, oo) - 1.0;
    float disc = qb * qb - qa * qc;
    bool front = disc < 0.0 || t < (-qb - sqrt(disc)) / qa;
    if (front != (uLayer == 1)) { gl_FragColor = vec4(0.0); return; }
  }
  vec3 n = nrm(p);
  vec3 ns = normalize(uR * n.x + uU * n.y + uF * n.z);
  vec3 L = normalize(vec3(-0.45, -0.65, -0.6));
  vec3 V = vec3(0.0, 0.0, -1.0);
  float diff = max(dot(ns, L), 0.0);
  float spec = pow(max(dot(reflect(-L, ns), V), 0.0), 30.0);
  float fres = pow(1.0 - max(dot(ns, V), 0.0), 3.0);
  float ao = 0.55 + 0.45 * clamp(map(p + n * 0.08) / 0.08, 0.0, 1.0);
  vec3 base = uCol;
  float shine = 0.35;
  if (uShape == S_CRYSTALS || uShape == S_METAL || uShape == S_CIRCLET || uShape == S_SHARDS || uShape == S_GEARS || uShape == S_HELM || uShape == S_PAULDRONS || uShape == S_PHONES || uShape == S_TV || uShape == S_LANTERN || uShape == S_DISCO || uShape == S_BALLOON || uShape == S_CAGE || uShape == S_UNICORN || uShape == S_TOPHAT) shine = 0.9;
  if (uFill == 1) base = tri(p, n);
  if (uFill == 2) base = texture2D(uTex, (P - uCamMap.xy) / uCamMap.zw / uCamSize).rgb;
  vec3 col = base * (0.22 + 0.9 * diff) * ao + vec3(spec * shine) + base * fres * 0.25;
  if (uShape == S_METAL && uFill == 0) {
    // Chrome: a studio sky reflected, tinted by the colour.
    vec3 r = reflect(vec3(0.0, 0.0, 1.0), ns);
    float sky = smoothstep(0.2, -0.6, r.y);
    vec3 env = mix(vec3(0.06, 0.06, 0.08), vec3(0.95), sky) + vec3(1.0) * smoothstep(0.08, 0.0, abs(r.y + 0.1)) * 0.6;
    col = env * mix(vec3(1.0), uCol, 0.45) * ao + vec3(spec);
  }
  if (uStyle > 0) {
    // The style, over the shape: face-sized coordinates from its own frame.
    vec4 lk = look(uStyle, vec2(p.x * 0.45 + 0.5, 0.45 - p.y * 0.45), clamp(p.z + 0.6, 0.0, 1.0), vec3(ns.x, ns.y, -ns.z), P, uL);
    col = lk.rgb + col * (1.0 - lk.a);
  }
  if (uGlow == 1) col = mix(col, vec3(1.0, 0.86, 0.6), 0.3) + vec3(1.0, 0.75, 0.35) * fres * 0.9;
  if (uGlow == 2) col = col * 0.22 + vec3(0.55, 0.22, 1.0) * fres * 0.9;
  // Lights: the halo, stars and electrons shine on their own.
  if (uFill == 0 && (uShape == S_HALO || uShape == S_STARS || uShape == S_ATOM)) {
    float tw = uShape == S_STARS ? 0.75 + 0.25 * sin(uTime * 3.0 + dot(p, vec3(40.0, 31.0, 23.0))) : 1.0;
    col = (mix(uCol, vec3(1.0), 0.55) * (0.8 + 0.35 * diff) + vec3(1.0) * fres * 0.5) * tw;
  }
  // Lights of the second set: fireflies, candle flames, the sunburst as you
  // open your mouth, the antennae's tips as you smile.
  if (uShape == S_FIREFLIES || (uShape == S_CANDLES && candleFlame(p) < 0.01)) {
    vec3 hot = uShape == S_CANDLES ? vec3(1.0, 0.72, 0.3) : mix(uCol, vec3(1.0, 1.0, 0.7), 0.6);
    col = mix(hot, vec3(1.0), 0.45 * (1.0 - fres)) * (1.1 + 0.2 * sin(uTime * 9.0 + p.x * 40.0));
  }
  if (uShape == S_SUN) col = mix(col, mix(uCol, vec3(1.0, 0.95, 0.75), 0.6) * 1.2, 0.3 + 0.7 * uVoice);
  if (uShape == S_ANTENNAE && min(length(p - antTip(-1.0)), length(p - antTip(1.0))) < 0.1) col = mix(col, mix(uCol, vec3(1.0), 0.6) * 1.3, smoothstep(0.05, 0.5, uSmile) * 0.9 + 0.1);
  if (uShape == S_THORNHALO) col *= 0.45;
  if (uShape == S_CLOUD && cloudPuff(p) < 0.01) col = mix(uCol, vec3(0.92), 0.65) * (0.55 + 0.5 * diff) + vec3(0.1) * fres;
  if (uFill == 0 && uShape == S_PETALS) col = mix(uCol, vec3(1.0), 0.2) * (0.6 + 0.55 * diff) + vec3(spec * 0.3);
  // Third set: natural colours, lights and glass.
  if (uFill == 0) {
    if (uShape == S_BEARD) {
      float st = 0.82 + 0.18 * sin(p.x * 220.0 + sin(p.y * 13.0) * 3.0 + sin(p.x * 37.0) * 2.0);
      col = mix(vec3(0.33, 0.2, 0.11), uCol, 0.2) * (0.3 + 0.8 * diff) * ao * st + vec3(spec * 0.15);
    }
    if (uShape == S_PUMPKIN) col = mix(col, mix(vec3(1.0, 0.45, 0.08), uCol, 0.25) * (0.3 + 0.85 * diff) * ao + vec3(spec * 0.3), p.y > 0.66 ? 0.0 : 0.85);
    if (uShape == S_PUMPKIN && p.y > 0.66) col = vec3(0.25, 0.45, 0.15) * (0.4 + 0.7 * diff);
    if (uShape == S_MUSHROOM) {
      vec3 q = p - vec3(0.0, 0.5, -0.42);
      vec3 s = floor(q * 4.5);
      float spot = smoothstep(0.32, 0.28, length(fract(q * 4.5) - 0.5)) * step(0.45, hash(dot(s, vec3(7.0, 13.0, 29.0))));
      vec3 capc = mix(vec3(0.85, 0.12, 0.1), uCol, 0.3);
      col = q.y < 0.0 ? vec3(0.9, 0.82, 0.7) * (0.35 + 0.5 * diff) : mix(capc, vec3(0.97), spot) * (0.3 + 0.85 * diff) * ao + vec3(spec * 0.4);
    }
    if (uShape == S_BONSAI || uShape == S_IVY) {
      bool green = uShape == S_IVY || bonsaiLeaves(p) < 0.01;
      vec3 leafc = mix(vec3(0.2, 0.55, 0.2), uCol, 0.25);
      col = (green ? leafc : vec3(0.42, 0.28, 0.16)) * (0.3 + 0.85 * diff) * ao + vec3(spec * 0.15);
    }
    if (uShape == S_NEST) col = (p.y > 0.7 && length(p.xz - vec2(0.0, -0.44)) < 0.2 ? vec3(0.62, 0.8, 0.88) : vec3(0.5, 0.35, 0.2)) * (0.3 + 0.85 * diff) * ao + vec3(spec * 0.2);
    if (uShape == S_CORAL) col = mix(vec3(1.0, 0.45, 0.45), uCol, 0.35) * (0.35 + 0.8 * diff) * ao;
    if (uShape == S_DISCO) {
      // Mirror tiles: each tile tilts a little and catches the light on its own.
      vec3 q = normalize(p - vec3(0.0, 0.08, -0.46));
      vec2 uv = vec2(atan(q.z, q.x) * 9.0, asin(q.y) * 9.0);
      vec2 id = floor(uv);
      float h = hash(dot(id, vec2(17.0, 59.0)));
      float grout = smoothstep(0.06, 0.1, min(min(fract(uv.x), 1.0 - fract(uv.x)), min(fract(uv.y), 1.0 - fract(uv.y))));
      float flash = pow(0.5 + 0.5 * sin(uTime * 2.0 + h * 40.0), 12.0);
      col = (mix(uCol, vec3(1.0), 0.5) * (0.15 + 0.9 * h * diff) + vec3(1.0) * flash) * grout;
    }
    if (uShape == S_BALLOON) col = uCol * (0.3 + 0.8 * diff) + vec3(spec * spec * 2.0) + vec3(fres * 0.3);
    if (uShape == S_FISHBOWL && bowlFish(p) < bowlGlass(p)) col = vec3(1.0, 0.5, 0.1) * (0.5 + 0.6 * diff) + vec3(spec);
  }
  // Lights of the third set.
  if (uShape == S_FLAME) {
    float h = clamp((p.y - 0.5) / 0.5, 0.0, 1.0);
    col = mix(mix(vec3(1.0, 0.95, 0.7), vec3(1.0, 0.5, 0.1), h), mix(uCol, vec3(1.0, 0.2, 0.05), 0.4), h * h) * (1.1 - 0.4 * fres);
  }
  if (uShape == S_ECLIPSE) col = length((p - vec3(0.0, 0.22, -1.1)).xy) < 0.785 ? vec3(0.01) + vec3(0.3) * fres : mix(uCol, vec3(1.0, 0.95, 0.85), 0.6) * 1.3;
  if (uShape == S_BLACKHOLE) {
    if (bhCore(p) < bhDisc(p)) col = vec3(0.0);
    else {
      vec3 q = p - vec3(0.0, 0.3, -1.2);
      float r = length(q);
      float sw = 0.6 + 0.4 * sin(atan(q.z, q.x) * 3.0 - uTime * 2.0 + r * 12.0);
      col = mix(vec3(1.0, 0.9, 0.7), mix(uCol, vec3(1.0, 0.4, 0.1), 0.5), smoothstep(0.5, 1.2, r)) * sw * 1.3;
    }
  }
  if (uShape == S_STORM) {
    if (stormBolt(p) < stormCloud(p)) col = vec3(0.85, 0.9, 1.0) * 1.5;
    else col = mix(vec3(0.18, 0.2, 0.26), uCol * 0.3, 0.3) * (0.5 + 0.7 * diff) + vec3(0.7, 0.8, 1.0) * step(0.0, 0.22 - fract(uTime * 0.7)) * 0.5;
  }
  if (uShape == S_BRAIN) col = mix(col, mix(uCol, vec3(1.0, 0.6, 0.9), 0.4) * 1.3, 0.35 + 0.3 * sin(uTime * 3.0 - p.z * 8.0) + 0.3 * uVoice);
  if (uShape == S_LANTERN) col += mix(uCol, vec3(1.0, 0.8, 0.4), 0.6) * 0.35 * (0.8 + 0.2 * sin(uTime * 6.0));
  if (uShape == S_UNICORN && uFill == 0) col = mix(col, vec3(1.0, 0.9, 1.0) * (0.6 + 0.5 * diff), 0.35) + vec3(0.6, 0.4, 1.0) * fres * 0.6;
  if (uShape == S_TV && uFill == 0) col = mix(col, vec3(0.45, 0.3, 0.18) * (0.3 + 0.85 * diff) + vec3(spec * 0.6), 0.5);
  if (uShape == S_ROUND) {
    // Glass: clear face-on, bright at the rim, with the light's highlight;
    // filled or styled, it's tinted glass, never a ball over your face.
    float a = clamp(0.03 + 0.7 * fres * fres + spec * spec, 0.0, 1.0);
    vec3 g = mix(uFill == 0 && uStyle == 0 ? uCol : col, vec3(1.0), 0.5) * (0.5 + 0.5 * diff) + vec3(spec * spec);
    gl_FragColor = vec4(g * a, a);
    return;
  }
  // Sheer: the veil's cloth, the visor's glass and smoke let your face show through.
  float sheer = 1.0;
  if (uShape == S_VEIL && veilCloth(p) < veilCoins(p)) {
    float weave = 0.5 + 0.5 * sin(p.x * 260.0) * sin(p.y * 260.0);
    sheer = 0.3 + 0.3 * fres + 0.08 * weave;
    col = mix(uCol, vec3(1.0), 0.25) * (0.55 + 0.5 * diff) + vec3(spec * 0.3);
  }
  if (uShape == S_VISOR) {
    vec3 q = p - vec3(0.0, 0.12, -0.3);
    if (abs(q.y) < 0.105) {
      float scan = smoothstep(0.012, 0.0, abs(q.y - 0.09 * sin(uTime * 1.6)));
      sheer = 0.55 + 0.35 * fres + 0.4 * spec;
      col = mix(uCol * 0.25, vec3(1.0), 0.6 * spec + 0.5 * fres) + mix(uCol, vec3(1.0), 0.5) * scan * 1.2;
      sheer = max(sheer, scan);
    } else shine = 0.9;
  }
  if (uShape == S_SMOKE) {
    sheer = 0.75 * (1.0 - 0.75 * fres);
    col = mix(uCol, vec3(0.85), 0.55) * (0.5 + 0.6 * diff);
  }
  if (uShape == S_JELLY) {
    sheer = 0.35 + 0.45 * fres + 0.3 * spec;
    col = mix(uCol, vec3(1.0), 0.35 + 0.3 * fres) * (0.6 + 0.5 * diff) + vec3(spec) + uCol * 0.3 * (0.5 + 0.5 * sin(uTime * 2.0 - p.y * 8.0));
  }
  // Glass of the third set: the fishbowl, the snow globe, the water halo and the ice.
  if ((uShape == S_FISHBOWL && bowlGlass(p) <= bowlFish(p)) || (uShape == S_SNOWGLOBE && globeGlass(p) < min(globeSnow(p), globeBase(p)))) {
    sheer = clamp(0.04 + 0.7 * fres * fres + spec * spec, 0.0, 1.0);
    col = mix(uCol, vec3(1.0), 0.6) * (0.5 + 0.5 * diff) + vec3(spec * spec);
  }
  if (uShape == S_SNOWGLOBE && globeSnow(p) < globeBase(p) && globeSnow(p) < globeGlass(p)) col = vec3(1.0);
  if (uShape == S_SNOWGLOBE && globeBase(p) < 0.01 && uFill == 0) col = vec3(0.4, 0.25, 0.14) * (0.35 + 0.8 * diff) + vec3(spec * 0.4);
  if (uShape == S_WATERHALO) {
    sheer = 0.35 + 0.5 * fres + 0.4 * spec;
    col = mix(uCol, vec3(0.6, 0.85, 1.0), 0.5) * (0.5 + 0.6 * diff) + vec3(spec) + vec3(0.3) * fres;
  }
  if (uShape == S_ICESPIKES) {
    sheer = 0.5 + 0.4 * fres + 0.3 * spec + 0.2 * smoothstep(0.75, 0.5, p.y);
    col = mix(uCol, vec3(0.8, 0.95, 1.0), 0.6) * (0.5 + 0.6 * diff) + vec3(spec * 1.2) + vec3(0.4) * fres;
  }
  if (sheer < 1.0) { gl_FragColor = vec4(col * sheer, sheer); return; }
  gl_FragColor = vec4(col, 1.0);
}`;

let gl: WebGL2RenderingContext | null | undefined;
// The orbiting word, repeated round a strip, on texture unit 1.
let wTex: WebGLTexture | null = null;
let wFor: string | null = null;
function wordTex(word: string) {
  if (!gl) return;
  gl.activeTexture(gl.TEXTURE1);
  if (!wTex) wTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, wTex);
  gl.uniform1i(U.uWord, 1);
  const w = (word.trim() || 'PARTICLES').toUpperCase();
  if (wFor !== w) {
    wFor = w;
    const c = document.createElement('canvas');
    c.width = 2048;
    c.height = 128;
    const g = c.getContext('2d')!;
    g.font = '700 96px system-ui, sans-serif';
    g.textBaseline = 'middle';
    const unit = `${w}  ·  `;
    const uw = g.measureText(unit).width;
    const n = Math.max(1, Math.round(2048 / uw));
    g.setTransform(2048 / (uw * n), 0, 0, 1, 0, 0);
    for (let k = 0; k < n; k++) g.fillText(unit, k * uw, 66);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  gl.activeTexture(gl.TEXTURE0);
}
let glc: HTMLCanvasElement;
let prog: WebGLProgram;
const U: Record<string, WebGLUniformLocation | null> = {};
let tex: WebGLTexture;
let texFor = '';

function init(): boolean {
  if (gl !== undefined) return !!gl;
  glc = document.createElement('canvas');
  gl = glc.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true });
  if (!gl) return false;
  const sh = (type: number, src: string) => {
    const s = gl!.createShader(type)!;
    gl!.shaderSource(s, src);
    gl!.compileShader(s);
    if (!gl!.getShaderParameter(s, gl!.COMPILE_STATUS)) throw new Error(gl!.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  try {
    prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
  } catch (e) {
    console.warn('3D heads off:', e);
    gl = null;
    return false;
  }
  gl.useProgram(prog);
  for (const k of ['uOrig', 'uSide', 'uRes', 'uR', 'uU', 'uF', 'uC', 'uL', 'uShape', 'uCol', 'uFill', 'uGlow', 'uTex', 'uCamMap', 'uCamSize', 'uTime', 'uMove', 'uStill', 'uVoice', 'uFan', 'uLayer', 'uSmile', 'uBrow', 'uShL', 'uShR', 'uWord', 'uStyle']) U[k] = gl.getUniformLocation(prog, k);
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  return true;
}

// Draws the head into out (resized to fit) and returns where it goes on screen.
// With front, draws what's behind your face into out and what's in front into front.
export function renderHead3D(out: HTMLCanvasElement, shape: string, pose: HeadPose, paint: HeadPaint, front?: HTMLCanvasElement): { x: number; y: number; s: number } | null {
  if (!init() || !gl) return null;
  const id = HEAD_3D_SHAPES.indexOf(shape) + 1;
  if (id < 1) return null;
  const low = HEAD_3D_LOW.includes(shape);
  const side = pose.L * (low ? 4.4 : 3);
  // Centred a little above the face: the skull, horns and crown rise over it.
  // Hair, collars and shoulders reach down, so those are framed lower.
  const up = low ? -0.45 : 0.2;
  const ox = pose.cx - pose.U[0] * pose.L * up - side / 2;
  const oy = pose.cy - pose.U[1] * pose.L * up - side / 2;
  const N = Math.max(64, Math.min(low ? 560 : 420, Math.round(side)));
  if (glc.width !== N) (glc.width = N), (glc.height = N);
  gl.viewport(0, 0, N, N);
  gl.useProgram(prog);
  gl.uniform2f(U.uOrig, ox, oy);
  gl.uniform1f(U.uSide, side);
  gl.uniform2f(U.uRes, N, N);
  gl.uniform3fv(U.uR, pose.R);
  gl.uniform3fv(U.uU, pose.U);
  gl.uniform3fv(U.uF, pose.F);
  gl.uniform2f(U.uC, pose.cx, pose.cy);
  gl.uniform1f(U.uL, pose.L);
  gl.uniform1i(U.uShape, id);
  gl.uniform1f(U.uTime, pose.time ?? 0);
  gl.uniform1f(U.uMove, pose.move ?? 0);
  gl.uniform1f(U.uStill, pose.still ?? 0);
  gl.uniform1f(U.uVoice, pose.voice ?? 0);
  gl.uniform1f(U.uSmile, pose.smile ?? 0);
  gl.uniform1f(U.uBrow, pose.brow ?? 0);
  // Your shoulders in the head's frame (a guess below the jaw when untracked).
  let shL: number[] = [-1.0, -1.35, -0.45], shR: number[] = [1.0, -1.35, -0.45];
  if (pose.sh) {
    const loc = ([x, y]: [number, number]) => {
      const r = [x - pose.cx, y - pose.cy, 0];
      return [(r[0] * pose.R[0] + r[1] * pose.R[1]) / pose.L, (r[0] * pose.U[0] + r[1] * pose.U[1]) / pose.L, -0.45];
    };
    const a = loc(pose.sh[0]), b = loc(pose.sh[1]);
    [shL, shR] = a[0] < b[0] ? [a, b] : [b, a];
  }
  gl.uniform3fv(U.uShL, shL);
  gl.uniform3fv(U.uShR, shR);
  wordTex(paint.word ?? '');
  gl.uniform1i(U.uStyle, paint.style?.id ?? 0);
  if (paint.style) styleUniforms(gl, prog, 2, { ...paint.style.inp, col: paint.col, time: pose.time ?? paint.style.inp.time }, false);
  gl.activeTexture(gl.TEXTURE0);
  // Sliced fans out as you turn away from the camera.
  gl.uniform1f(U.uFan, 0.1 + Math.min(0.6, Math.abs(pose.F[0]) * 1.5));
  gl.uniform3fv(U.uCol, paint.col);
  gl.uniform1i(U.uGlow, paint.glow);
  let fill = 0;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.uniform1i(U.uTex, 0);
  if (paint.fill === 'texture' && paint.tex) {
    if (texFor !== paint.texKey) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paint.tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
      texFor = paint.texKey ?? '';
    }
    fill = 1;
  } else if (paint.fill === 'camera' && paint.video && paint.vid && paint.video.videoWidth) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paint.video);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    texFor = '';
    gl.uniform4fv(U.uCamMap, paint.vid);
    gl.uniform2f(U.uCamSize, paint.video.videoWidth, paint.video.videoHeight);
    fill = 2;
  }
  gl.uniform1i(U.uFill, fill);
  const pass = (to: HTMLCanvasElement, layer: number) => {
    gl!.uniform1i(U.uLayer, layer);
    gl!.clearColor(0, 0, 0, 0);
    gl!.clear(gl!.COLOR_BUFFER_BIT);
    gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);
    if (to.width !== N) (to.width = N), (to.height = N);
    const g = to.getContext('2d')!;
    g.clearRect(0, 0, N, N);
    g.drawImage(glc, 0, 0);
  };
  pass(out, front ? 0 : -1);
  if (front) pass(front, 1);
  return { x: ox, y: oy, s: side };
}
