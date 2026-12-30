// Procedural styles and masks for You (camera), drawn on the GPU: on the face
// (the tracker's 3D mesh, so they follow its shape and your expressions) and
// on the whole body (body3d.ts), from one shared shader function.
import { FACE_UV, FACE_TRIS } from './facemesh.ts';

export const STYLE_IDS: Record<string, number> = {
  kintsugi: 1, glass: 2, engrave: 3, wood: 4, stitch: 5, mosaic: 6, holo: 7, glitch: 8,
  type: 9, moire: 10, circuit: 11, mirror: 12, biolum: 13, xray: 14, ink: 15, brush: 16,
  tribal: 17, venetian: 18, noh: 19, plague: 20, kabuki: 21, aztec: 22, gasmask: 23, calavera: 24, doll: 25, wireskull: 26,
  domino: 27, masquerade: 28, butterfly: 29, opera: 30, shades: 31, monocle: 32, goggles: 33, bandana: 34, jaw: 35, chains: 36,
  marble: 37, porcelain: 38, chrome: 39, wax: 40, lava: 41, clay: 42,
  sketch: 43, popart: 44, watercolour: 45, cubist: 46, pixel: 47, blueprint: 48, chalk: 49,
  reptile: 50, insect: 51, treespirit: 52, android: 53, galaxy: 54,
  luchador: 55, warpaint: 56, jewels: 57, mummy: 58,
};
// Styles that move on their own (or show the live camera), so they redraw as time passes.
export const STYLE_MOVING = ['holo', 'glitch', 'circuit', 'mirror', 'biolum', 'ink', 'wireskull', 'masquerade', 'chains', 'chrome', 'wax', 'lava', 'treespirit', 'android', 'galaxy', 'jewels'];
// Styles that read the camera picture (none now: only Your camera, drawn elsewhere).
export const STYLE_VIDEO: string[] = [];
// Masks that stand on their own: worn on their own, with no face or head under them.
export const STYLE_FLOAT = ['venetian', 'noh', 'tribal', 'wireskull', 'domino', 'masquerade', 'butterfly', 'opera', 'shades', 'monocle', 'goggles', 'bandana', 'jaw', 'chains', 'jewels'];

// The shared GLSL (ES 1.00): uniforms, helpers and look(), which returns a
// premultiplied colour for a point of you. uv: face coordinates (0..1 across
// the face; the body uses the same scale); dep: how near (0..1); n: the
// surface normal (screen x, y down, z toward you); P: screen pixels; S: the
// face's length in pixels.
export const STYLE_GLSL = `
uniform vec3 uCol;
uniform float uTime, uJaw, uBlink, uSmile, uBrow;
uniform sampler2D uVid, uGlyph, uSkull;
uniform vec4 uVidMap; uniform vec2 uVidSize; uniform int uIsFace;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){ return noise(p) * 0.5 + noise(p * 2.03) * 0.3 + noise(p * 4.1) * 0.2; }
vec2 rot(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
// Voronoi: x = distance to the nearest edge (0 on it), yz = the cell's id.
vec3 cellsId(vec2 p){
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0; vec2 id = vec2(0.0);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = vec2(hash(i + g), hash(i + g + 17.0));
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = i + g; } else if (d < d2) d2 = d;
  }
  return vec3(d2 - d1, id);
}
vec3 vid(vec2 P){ return texture2D(uVid, (P - uVidMap.xy) / uVidMap.zw / uVidSize).rgb; }
// --- Masks (17..26), painted on your face; on the body, just their material. ---
// F: face coordinates folded at the middle (x from the centre line), y down.
float ell(vec2 p, vec2 c, vec2 r){ return length((p - c) / r); }
float bnd(float d, float w, float aa){ return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
const vec2 EYE = vec2(0.19, 0.405);
// Raised parts, for the masks that aren't flat: 0 is the face, more stands out.
float maskH(int id, vec2 uv){
  vec2 F = vec2(abs(uv.x - 0.5), uv.y);
  if (id == 17) {
    // Tribal: a heavy brow, a long nose ridge.
    float brow = max(0.0, 1.0 - abs(F.y - 0.33 + 0.25 * F.x) / 0.05) * step(F.x, 0.36);
    float nose = max(0.0, 1.0 - F.x / 0.05) * smoothstep(0.25, 0.4, F.y) * smoothstep(0.64, 0.56, F.y);
    return 0.25 * brow + 0.3 * nose;
  }
  if (id == 18) {
    // Venetian: the half mask stands off the skin.
    float top = 0.22 - 0.9 * F.x * F.x, bot = 0.5 + 0.12 * F.x;
    return 0.12 * smoothstep(top - 0.02, top + 0.02, F.y) * smoothstep(bot + 0.02, bot - 0.02, F.y);
  }
  if (id == 20) {
    // Plague doctor: the beak, from the brow to past the chin, and the goggles' rims.
    float t = clamp((F.y - 0.44) / 0.5, 0.0, 1.0);
    float w = mix(0.13, 0.025, t);
    float beak = F.y > 0.44 ? max(0.0, 1.0 - (F.x / w) * (F.x / w)) * (1.0 - 0.5 * t) * smoothstep(0.44, 0.5, F.y) : 0.0;
    float rim = max(0.0, 1.0 - abs(ell(F, EYE, vec2(0.1, 0.085)) - 1.0) * 7.0);
    return 0.6 * sqrt(beak) + 0.18 * rim;
  }
  if (id == 23) {
    // Gas mask: a snout, a round filter on it, rims round the lenses.
    float sn = max(0.0, 1.0 - ell(uv, vec2(0.5, 0.74), vec2(0.27, 0.25)));
    float fl = ell(uv, vec2(0.5, 0.78), vec2(0.13, 0.11));
    float can = fl < 1.0 ? 0.25 + 0.03 * cos(fl * 28.0) : 0.0;
    float rim = max(0.0, 1.0 - abs(ell(F, EYE, vec2(0.11, 0.095)) - 1.0) * 6.0);
    return 0.35 * sqrt(sn) + can + 0.15 * rim;
  }
  return 0.0;
}
vec3 bump(int id, vec2 uv, vec3 n, float k){
  float e = 0.004, h0 = maskH(id, uv);
  vec2 g = vec2(maskH(id, uv + vec2(e, 0.0)) - h0, maskH(id, uv + vec2(0.0, e)) - h0) / e;
  return normalize(n + vec3(-g.x, -g.y, 0.0) * k);
}
vec4 mask(int id, vec2 uv, float dep, vec3 n0, vec2 P, vec3 c, vec3 L){
  vec2 F = vec2(abs(uv.x - 0.5), uv.y);
  float fc = uIsFace == 1 ? 1.0 : 0.0; // features only on the face
  vec3 n = bump(id, uv, n0, 0.9 * fc);
  float diff = max(dot(n, L), 0.0);
  float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 30.0);
  float eye = ell(F, EYE, vec2(0.085, 0.042)); // under 1: your eye
  // Eye holes are dark hollows, not your camera: the mask reads as a mask.
  vec3 cam = c * 0.04 + vec3(0.01) * (0.5 + 0.5 * diff);
  float inEye = fc * (1.0 - smoothstep(0.9, 1.0, eye));
  // ---- Accessories: worn on their own, nothing of a face under them. ----
  // a: how much of the accessory is here (0 where there is none).
  vec2 Fe = F - EYE;
  float sideR = step(0.5, uv.x); // one side only (opera mask, monocle)
  float eyeHole = fc * (1.0 - smoothstep(0.9, 1.0, ell(F, EYE, vec2(0.075, 0.04))));
  if (id == 27) {
    // Lace domino: a black lace band across the eyes, solid at its edges.
    float d = ell(F, vec2(0.16, 0.4 - 0.04 * F.x), vec2(0.3, 0.085));
    float band = 1.0 - smoothstep(0.96, 1.0, d);
    float edge = bnd(d - 0.93, 0.05, 0.02);
    vec2 q = uv * vec2(70.0, 70.0);
    float lace = max(bnd(sin(q.x + sin(q.y * 0.5) * 2.0), 0.25, 0.15), bnd(sin(length(fract(uv * 18.0) - 0.5) * 30.0), 0.3, 0.2));
    float a = fc > 0.5 ? band * (1.0 - eyeHole) * max(edge, 0.25 + 0.7 * lace) : 0.25 + 0.7 * lace;
    vec3 col = mix(vec3(0.03), c, 0.25) * (0.4 + 0.8 * diff) + spec * 0.4 * max(edge, lace);
    return vec4(col * a, a);
  }
  if (id == 28) {
    // Feathered masquerade: cat-eye corners swept up, feathers off one side, glitter.
    float top = 0.33 - 0.55 * F.x * F.x - 0.35 * max(0.0, F.x - 0.25);
    float bot = 0.48 - 0.1 * F.x - 0.6 * max(0.0, F.x - 0.3);
    float m = smoothstep(top - 0.006, top + 0.006, F.y) * smoothstep(bot + 0.006, bot - 0.006, F.y) * step(F.x, 0.47);
    float fea = 0.0;
    vec3 fcol = vec3(0.0);
    if (fc > 0.5 && uv.x > 0.5) {
      for (int k = 0; k < 5; k++) {
        float fk = float(k);
        float an = 0.5 + fk * 0.2;
        vec2 o = vec2(0.42, 0.25);
        vec2 dv = vec2(cos(an), -sin(an));
        vec2 q = vec2(F.x, F.y) - o;
        float along = dot(q, dv), across = dot(q, vec2(-dv.y, dv.x));
        float len = 0.32 - 0.03 * abs(fk - 2.0);
        float wdt = 0.045 * sin(clamp(along / len, 0.0, 1.0) * 3.14159);
        float f1 = step(0.0, along) * step(along, len) * (1.0 - smoothstep(wdt * 0.8, wdt, abs(across)));
        float barb = 0.75 + 0.25 * sin(along * 300.0 + sign(across) * 20.0);
        fea = max(fea, f1);
        fcol = mix(fcol, mix(c, vec3(0.1, 0.05, 0.2), 0.3 + 0.1 * fk) * barb, f1);
      }
    }
    float sparkle = step(0.97, hash(floor(uv * 120.0))) * (0.5 + 0.5 * sin(uTime * 6.0 + hash(floor(uv * 120.0)) * 30.0));
    vec3 col = mix(c * 0.55, vec3(0.08, 0.04, 0.12), 0.35) * (0.35 + 0.8 * diff) + spec * 0.6 + sparkle * 0.8;
    float rim = (bnd(F.y - top, 0.006, 0.003) + bnd(F.y - bot, 0.006, 0.003)) * step(F.x, 0.47) * fc;
    col = mix(col, vec3(1.0, 0.82, 0.4) * (0.5 + 0.7 * diff), min(1.0, rim));
    float a = fc > 0.5 ? max(m * (1.0 - eyeHole), fea) : 1.0;
    col = mix(col, fcol * (0.5 + 0.6 * diff), fea * (1.0 - m));
    return vec4(col * a, a);
  }
  if (id == 29) {
    // Butterfly: wings out from the bridge of the nose, flapping when you blink.
    float fl = 1.0 - 0.4 * uBlink;
    vec2 q = vec2(F.x / fl, F.y);
    float up = ell(q, vec2(0.24, 0.31), vec2(0.21, 0.15));
    float lo = ell(q, vec2(0.17, 0.5), vec2(0.13, 0.1));
    float w = 1.0 - smoothstep(0.96, 1.0, min(up, lo));
    float body = (1.0 - smoothstep(0.012, 0.018, F.x)) * step(0.24, F.y) * step(F.y, 0.58);
    float vein = bnd(sin(atan(q.y - 0.42, q.x) * 9.0), 0.08, 0.05) * 0.6 + bnd(min(up, lo) - 0.92, 0.05, 0.02);
    float spot = 1.0 - smoothstep(0.035, 0.045, length(q - vec2(0.33, 0.28)));
    vec3 wc = mix(c, vec3(1.0, 0.55, 0.15), 0.35) * (0.4 + 0.8 * diff);
    vec3 col = mix(wc, vec3(0.05), max(vein, spot * 0.9));
    col = mix(col, vec3(1.0), (1.0 - smoothstep(0.012, 0.02, length(q - vec2(0.33, 0.28)))) * 0.8);
    col = mix(col, vec3(0.06) * (0.5 + diff), body);
    float a = fc > 0.5 ? max(w * (1.0 - eyeHole), body) : 1.0;
    return vec4(col * a, a);
  }
  if (id == 30) {
    // Opera half mask: smooth porcelain over one side of your face.
    float sx = uv.x - 0.5;
    float m = smoothstep(-0.005, 0.005, sx) * smoothstep(0.06, 0.1, uv.y) * smoothstep(0.8, 0.74 - 0.15 * sx, uv.y) * (1.0 - smoothstep(0.43, 0.47, sx));
    vec3 col = mix(vec3(0.95, 0.94, 0.9), c, 0.12) * (0.4 + 0.7 * diff) + spec * 0.6;
    float a = fc > 0.5 ? m * (1.0 - eyeHole) : 1.0;
    col = mix(col, vec3(0.6), bnd(sx, 0.004, 0.003) * fc * 0.6);
    return vec4(col * a, a);
  }
  if (id == 31) {
    // Shades: two dark lenses catching the light, a bridge and arms.
    float le = ell(F, vec2(0.19, 0.41), vec2(0.12, 0.075));
    float lens = 1.0 - smoothstep(0.95, 1.0, le);
    float rim = bnd(le - 1.0, 0.07, 0.03);
    float bridge = bnd(F.y - 0.385 + 0.15 * F.x, 0.008, 0.004) * step(F.x, 0.08);
    float arm = bnd(F.y - 0.38, 0.008, 0.004) * step(0.3, F.x) * step(F.x, 0.5);
    float frame = max(rim, max(bridge, arm));
    vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
    vec3 sky = mix(vec3(0.02, 0.02, 0.04), mix(c, vec3(0.7, 0.85, 1.0), 0.6), smoothstep(-0.1, 0.5, -r.y + (uv.x - 0.5) * 0.3));
    vec3 col = mix(sky + spec, mix(vec3(0.05), c, 0.3) * (0.4 + 0.8 * diff) + spec * 0.5, frame);
    float a = fc > 0.5 ? max(lens * 0.95, frame) : 1.0;
    return vec4(col * a, a);
  }
  if (id == 32) {
    // Monocle and moustache: a gold ring on a chain over one eye, a waxed moustache.
    float le = ell(F, EYE, vec2(0.09, 0.09 * 1.1));
    float ring = bnd(le - 1.0, 0.09, 0.04) * sideR;
    float glass = (1.0 - smoothstep(0.95, 1.0, le)) * sideR;
    float cy = clamp(F.y, 0.49, 0.98);
    float chain = bnd(F.x - (0.2 + 0.25 * (cy - 0.49) - 0.15 * (cy - 0.49) * (cy - 0.49) * 4.0), 0.004, 0.003) * step(0.49, F.y) * step(F.y, 0.98) * sideR * step(0.5, fract(F.y * 120.0) + 0.3);
    float yc = 0.645 + 0.03 * F.x - 3.0 * max(0.0, F.x - 0.14) * max(0.0, F.x - 0.14);
    float th = 0.045 * (1.0 - smoothstep(0.1, 0.28, F.x)) + 0.009;
    float mo = (1.0 - smoothstep(th * 0.85, th, abs(F.y - yc))) * step(F.x, 0.27);
    vec3 gold = vec3(1.0, 0.8, 0.38) * (0.45 + 0.7 * diff) + spec;
    vec3 hair = mix(vec3(0.5, 0.32, 0.16), c, 0.4) * (0.65 + 0.6 * diff) * (0.8 + 0.2 * sin(F.x * 400.0 + F.y * 60.0));
    vec3 col = mix(mix(c, vec3(1.0), 0.6) * 0.3 + spec, gold, max(ring, chain));
    col = mix(col, hair, mo);
    float a = fc > 0.5 ? max(max(ring, chain), max(mo, glass * 0.22)) : 1.0;
    return vec4(col * a, a);
  }
  if (id == 33) {
    // Ski goggles: one wide mirrored lens, a padded rim, a strap.
    float le = ell(F, vec2(0.0, 0.4), vec2(0.43, 0.11));
    float lens = 1.0 - smoothstep(0.95, 1.0, le);
    float rim = bnd(le - 1.0, 0.1, 0.04);
    float strap = bnd(F.y - 0.4, 0.045, 0.01) * step(0.42, F.x);
    vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
    float t = -r.y + uv.x * 0.6;
    vec3 mir = mix(mix(vec3(1.0, 0.35, 0.1), c, 0.3), mix(vec3(0.2, 0.4, 1.0), c, 0.3), smoothstep(-0.3, 0.6, t)) * (0.6 + 0.5 * diff) + spec;
    vec3 pad = mix(vec3(0.05), c, 0.2) * (0.4 + 0.6 * diff);
    vec3 col = mix(mir, pad, max(rim, strap));
    float a = fc > 0.5 ? max(lens, max(rim, strap)) : 1.0;
    return vec4(col * a, a);
  }
  if (id == 34) {
    // Bandana: a cloth over your nose and mouth, a point at the chin, moving as you talk.
    float top = 0.53 + 0.08 * F.x;
    float bot = 1.02 + 0.1 * uJaw - 0.55 * F.x;
    float m = smoothstep(top - 0.008, top + 0.008, F.y) * smoothstep(bot + 0.008, bot - 0.008, F.y) * step(F.x, 0.5);
    vec2 q = uv * vec2(1.0, 1.0) + vec2(0.0, -0.08 * uJaw * smoothstep(0.65, 0.85, uv.y));
    float fold = 0.85 + 0.15 * sin(q.y * 45.0 + F.x * 20.0) * smoothstep(0.6, 0.9, F.y);
    vec3 ce = cellsId(q * 9.0);
    float dots = (1.0 - smoothstep(0.1, 0.16, length(fract(q * 9.0) - 0.5))) * step(0.4, hash(ce.yz));
    vec3 cloth = mix(vec3(0.7, 0.08, 0.08), c, 0.5);
    vec3 col = mix(cloth, vec3(0.95), dots * 0.8) * (0.35 + 0.75 * diff) * fold;
    float a = fc > 0.5 ? m : 1.0;
    return vec4(col * a, a);
  }
  if (id == 35) {
    // Skull jaw: just the bony lower face, the jaw dropping as yours does.
    float drop = 0.1 * uJaw;
    float outl = ell(F, vec2(0.0, 0.58), vec2(0.42, 0.4 + drop));
    float inF = 1.0 - smoothstep(0.96, 1.0, outl);
    float upper = step(0.6, F.y) * step(F.y, 0.715);
    float lower = step(0.735 + drop, F.y);
    float gap = step(0.715, F.y) * step(F.y, 0.735 + drop);
    float teethU = step(0.67, F.y) * step(F.y, 0.715) * step(F.x, 0.2);
    float teethL = step(0.735 + drop, F.y) * step(F.y, 0.78 + drop) * step(F.x, 0.19);
    float tl = max(teethU, teethL);
    float seams = bnd(fract(F.x * 26.0) - 0.5, 0.08, 0.04) * tl + bnd(F.y - 0.715, 0.002, 0.002) * step(F.x, 0.2);
    vec3 bone = mix(vec3(0.92, 0.88, 0.78), c, 0.12) * (0.4 + 0.7 * diff) + spec * 0.3;
    // Shading under the cheekbone and round the chin.
    bone *= 1.0 - 0.4 * smoothstep(0.85, 1.0, outl) - 0.25 * bnd(F.x - 0.3, 0.05, 0.05) * step(F.y, 0.8);
    vec3 col = mix(bone, vec3(0.15, 0.12, 0.1), seams);
    float a = fc > 0.5 ? inF * max(upper, lower) * (1.0 - gap) : 1.0;
    return vec4(col * a, a);
  }
  if (id == 36) {
    // Face chains: beaded gold chains from temple to temple, a jewel on the brow and a drop below it.
    float a = 0.0;
    float hot = 0.0;
    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float y0 = 0.18 + 0.15 * fk, sag = 0.1 + 0.04 * fk, span = 0.44;
      float yc = y0 + sag * (1.0 - (F.x / span) * (F.x / span));
      float bx = (floor(F.x / 0.022) + 0.5) * 0.022;
      float byc = y0 + sag * (1.0 - (bx / span) * (bx / span));
      float bead = (1.0 - smoothstep(0.006, 0.009, length(vec2(F.x - bx, F.y - byc)))) * step(F.x, span);
      a = max(a, bead);
      hot = max(hot, bead * step(0.9, hash(vec2(bx * 50.0, fk))));
    }
    float jewel = 1.0 - smoothstep(0.02, 0.026, abs(F.x) + abs(F.y - 0.24) * 0.8);
    float drop = 1.0 - smoothstep(0.014, 0.02, length(vec2(F.x, (F.y - 0.3) * (F.y > 0.3 ? 0.6 : 1.4))));
    vec3 gold = vec3(1.0, 0.8, 0.38) * (0.5 + 0.7 * diff) + spec;
    vec3 gem = mix(c, vec3(0.9, 0.1, 0.3), 0.3) * (0.6 + 0.6 * diff) + spec * 1.5;
    vec3 col = mix(gold, gem, max(max(jewel, drop), hot * 0.7));
    col += vec3(1.0) * pow(max(0.0, sin(uTime * 3.0 + F.x * 40.0)), 30.0) * a;
    a = fc > 0.5 ? max(a, max(jewel, drop)) : 1.0;
    return vec4(col * a, a);
  }
  if (id == 17) {
    // Tribal mask: dark carved wood, painted bands, almond eye slits.
    vec3 wood = mix(vec3(0.26, 0.14, 0.07), c * 0.45, 0.25) * (0.75 + 0.25 * noise(uv * vec2(4.0, 40.0)));
    vec3 col = wood * (0.3 + 0.9 * diff) + spec * 0.15;
    float chev = bnd(fract((F.y + F.x * 0.8) * 14.0) - 0.5, 0.16, 0.04) * step(0.06, F.y) * step(F.y, 0.27);
    float zig = bnd(F.x - 0.27 - 0.06 * abs(fract(F.y * 10.0) - 0.5), 0.012, 0.004) * step(0.52, F.y) * step(F.y, 0.88);
    float dots = (1.0 - smoothstep(0.25, 0.33, length(vec2(fract(F.x * 26.0) - 0.5, (F.y - 0.51) * 26.0)))) * step(0.07, F.x) * step(F.x, 0.3);
    float white = max(max(chev, zig), max(dots, bnd(eye - 1.3, 0.13, 0.05))) * fc;
    float red = max(bnd(F.x, 0.014, 0.004) * step(0.08, F.y) * step(F.y, 0.3), bnd(F.y - 0.3 - 0.5 * F.x * F.x, 0.012, 0.004) * step(F.x, 0.38)) * fc;
    red = max(red, bnd(F.y - 0.9 + 0.4 * F.x * F.x, 0.014, 0.004) * fc);
    col = mix(col, vec3(0.93, 0.9, 0.82) * (0.45 + 0.6 * diff), white);
    col = mix(col, mix(vec3(0.72, 0.18, 0.08), c, 0.3) * (0.45 + 0.6 * diff), red);
    return vec4(col * (1.0 - inEye), 1.0 - inEye);
  }
  if (id == 18) {
    // Venetian mask: a lacquered half mask with gilt filigree, on its own.
    float top = 0.22 - 0.9 * F.x * F.x, bot = 0.5 + 0.12 * F.x;
    float m = smoothstep(top - 0.006, top + 0.006, F.y) * smoothstep(bot + 0.006, bot - 0.006, F.y);
    if (fc < 0.5) m = 1.0;
    vec3 lac = mix(c, vec3(0.05), 0.35) * (0.35 + 0.8 * diff) + spec * 0.7;
    vec2 q = F - vec2(0.3, 0.34);
    float sw = sin(atan(q.y, q.x) * 3.0 + length(q) * 55.0);
    float fil = bnd(sw, 0.12, 0.08) * step(0.12, length(q));
    vec3 gold = vec3(1.0, 0.8, 0.38) * (0.45 + 0.7 * diff) + spec;
    vec3 col = mix(lac, gold, fil * 0.85);
    float edge = max(bnd(F.y - top, 0.008, 0.004), bnd(F.y - bot, 0.008, 0.004)) * fc;
    float rim = bnd(ell(F, EYE, vec2(0.1, 0.055)) - 1.0, 0.12, 0.05) * fc;
    col = mix(col, gold, max(edge, rim));
    float gem = (1.0 - smoothstep(0.016, 0.02, length(F - vec2(0.36, 0.28)))) * fc;
    col = mix(col, mix(c, vec3(1.0), 0.4) + spec, gem);
    float hole = fc * (1.0 - smoothstep(0.9, 1.0, ell(F, EYE, vec2(0.1, 0.055))));
    // Just the mask: open eyes and nothing below it.
    float a = m * (1.0 - hole);
    return vec4(col * a, a);
  }
  if (id == 19) {
    // Noh: smooth ivory, high painted brows, narrow eyes, small red lips, a parted hairline.
    vec3 iv = mix(vec3(0.96, 0.93, 0.86), c, 0.1);
    vec3 col = iv * (0.5 + 0.55 * diff) + spec * 0.25;
    float brow = (1.0 - smoothstep(0.6, 1.0, ell(F, vec2(0.14, 0.17), vec2(0.05, 0.022)))) * fc;
    col = mix(col, vec3(0.12, 0.1, 0.1), brow * 0.85);
    float hair = smoothstep(0.075 + 0.12 * F.x + 0.01, 0.075 + 0.12 * F.x - 0.01, F.y) * smoothstep(0.004, 0.02, F.x) * fc;
    col = mix(col, vec3(0.03) + 0.05 * noise(uv * vec2(140.0, 6.0)), hair);
    float lips = (1.0 - smoothstep(0.75, 1.0, ell(uv, vec2(0.5, 0.715), vec2(0.075, 0.03)))) * fc;
    col = mix(col, mix(vec3(0.75, 0.08, 0.1), c, 0.2) * (0.5 + 0.5 * diff), lips);
    float slit = fc * (1.0 - smoothstep(0.85, 1.0, ell(F, EYE + vec2(0.0, 0.004), vec2(0.075, 0.022))));
    // Open eye slits: the mask on its own.
    return vec4(col * (1.0 - slit), 1.0 - slit);
  }
  if (id == 20) {
    // Plague doctor: stitched leather, a long beak, round brass goggles.
    vec3 lea = mix(vec3(0.22, 0.15, 0.1), c * 0.5, 0.25) * (0.85 + 0.15 * noise(uv * 60.0));
    float beakZone = fc * step(0.44, F.y) * step(F.x, mix(0.13, 0.025, clamp((F.y - 0.44) / 0.5, 0.0, 1.0)));
    float bw = mix(0.13, 0.025, clamp((F.y - 0.44) / 0.5, 0.0, 1.0));
    lea = mix(lea, mix(vec3(0.62, 0.5, 0.36), c, 0.25) * (0.9 + 0.1 * noise(uv * 80.0)), beakZone);
    vec3 col = lea * (0.25 + 0.95 * diff) + spec * 0.35;
    // The beak's edge, in shadow, and its centre ridge catching the light.
    col *= 1.0 - 0.7 * fc * step(0.44, F.y) * bnd(F.x - bw, 0.012, 0.006);
    col += fc * beakZone * bnd(F.x, 0.006, 0.004) * 0.35;
    float seam = bnd(F.x, 0.003, 0.002) * step(fract(F.y * 40.0), 0.5) * fc;
    col = mix(col, vec3(0.75, 0.68, 0.55) * (0.4 + 0.6 * diff), seam);
    float g = ell(F, EYE, vec2(0.1, 0.085));
    float rim = bnd(g - 1.0, 0.13, 0.04) * fc;
    vec3 brass = vec3(0.8, 0.6, 0.3) * (0.4 + 0.7 * diff) + spec;
    float lens = fc * (1.0 - smoothstep(0.85, 0.9, g));
    vec3 glass = cam * mix(vec3(1.0, 0.75, 0.4), c, 0.3) * 0.7 + vec3(1.0) * smoothstep(0.92, 1.0, sin((F.x - F.y) * 60.0)) * 0.25 * step(F.y, EYE.y);
    col = mix(col, glass, lens);
    return vec4(mix(col, brass, rim), 1.0);
  }
  if (id == 21) {
    // Kabuki paint: white face, bold red sweeps rising from brows, eyes and cheeks.
    vec3 col = mix(vec3(0.98, 0.97, 0.95), c, 0.05) * (0.6 + 0.45 * diff) + spec * 0.2;
    float w = 1.0 + 0.6 * uBrow;
    float brow = bnd(F.y - (0.32 - 1.1 * (F.x - 0.06)), 0.02 * w * (1.0 - F.x), 0.005) * step(0.06, F.x) * step(F.x, 0.37);
    float flick = bnd(F.y - (0.4 - 1.5 * (F.x - 0.26)), 0.012 * w, 0.004) * step(0.26, F.x) * step(F.x, 0.38);
    float cheek = bnd(F.y - (0.6 - 0.45 * (F.x - 0.1) - 0.9 * (F.x - 0.1) * (F.x - 0.1)), 0.016 * w, 0.005) * step(0.1, F.x) * step(F.x, 0.4);
    float chin = bnd(F.y - (0.9 - 0.6 * F.x * F.x), 0.012, 0.004) * step(F.x, 0.2);
    float red = max(max(brow, flick), max(cheek, chin)) * fc;
    col = mix(col, mix(vec3(0.82, 0.05, 0.06), c, 0.25) * (0.6 + 0.45 * diff), red);
    float liner = bnd(eye - 1.15, 0.15, 0.05) * fc;
    col = mix(col, vec3(0.05), liner);
    float lips = (1.0 - smoothstep(0.75, 1.0, ell(uv, vec2(0.5, 0.715), vec2(0.1, 0.035)))) * fc;
    col = mix(col, vec3(0.6, 0.03, 0.05), lips);
    return vec4(mix(col, cam, inEye), 1.0);
  }
  if (id == 22) {
    // Aztec mosaic: turquoise tiles, a jet band across the eyes, shell round them, a red brow band.
    vec3 ce = cellsId(uv * 30.0);
    float h = hash(ce.yz);
    vec2 tc = (ce.yz + 0.5) / 30.0;
    vec2 TF = vec2(abs(tc.x - 0.5), tc.y);
    vec3 t = mix(vec3(0.1, 0.6, 0.58), c, 0.3) * (0.7 + 0.5 * h);
    if (fc > 0.5) {
      float te = ell(TF, EYE, vec2(0.085, 0.042));
      if (TF.y > 0.33 && TF.y < 0.48) t = vec3(0.06, 0.06, 0.07) + 0.08 * h;
      if (te < 1.6) t = vec3(0.95, 0.92, 0.84) * (0.85 + 0.15 * h);
      if (TF.y > 0.13 && TF.y < 0.19) t = vec3(0.75, 0.25, 0.1) * (0.8 + 0.3 * h);
      if (TF.x < 0.12 && TF.y > 0.66 && TF.y < 0.79) t = vec3(0.95, 0.92, 0.84) * (0.85 + 0.15 * h);
    }
    vec3 tn = normalize(n + vec3(hash(ce.yz + 1.0) - 0.5, hash(ce.yz + 2.0) - 0.5, 0.0) * 0.5);
    float td = max(dot(tn, L), 0.0);
    float ts = pow(max(dot(reflect(-L, tn), vec3(0.0, 0.0, 1.0)), 0.0), 40.0);
    vec3 col = t * (0.35 + 0.8 * td) + ts * 0.5;
    col = mix(vec3(0.1, 0.09, 0.08), col, smoothstep(0.03, 0.07, ce.x));
    return vec4(mix(col, cam, inEye), 1.0);
  }
  if (id == 23) {
    // Gas mask: matte rubber, round glass lenses, a filter on the snout, straps at the sides.
    vec3 rub = mix(vec3(0.07, 0.075, 0.07), c * 0.35, 0.3);
    vec3 col = rub * (0.4 + 1.1 * diff) + spec * 0.12;
    float fl = ell(uv, vec2(0.5, 0.78), vec2(0.13, 0.11)) / fc;
    if (fl < 1.0) {
      vec3 met = mix(vec3(0.42, 0.44, 0.38), c, 0.25) * (0.35 + 0.8 * diff) + spec * 0.6;
      vec2 hq = fract((uv - vec2(0.5, 0.78)) * vec2(60.0, 70.0)) - 0.5;
      float holes = (1.0 - smoothstep(0.18, 0.26, length(hq))) * step(fl, 0.62);
      col = mix(met, vec3(0.02), holes);
    }
    float g = ell(F, EYE, vec2(0.11, 0.095));
    float lens = fc * (1.0 - smoothstep(0.86, 0.9, g));
    vec3 glass = cam * 0.45 + vec3(0.8) * pow(max(0.0, sin((uv.x - uv.y) * 22.0)), 20.0) * 0.4 + spec;
    col = mix(col, glass, lens);
    col = mix(col, vec3(0.5, 0.5, 0.48) * (0.4 + 0.6 * diff) + spec, bnd(g - 1.0, 0.1, 0.03) * fc);
    float strap = smoothstep(0.42, 0.44, F.x) * bnd(F.y - 0.42, 0.06, 0.01) * fc;
    col = mix(col, rub * 0.6 * (0.5 + 0.6 * diff), strap);
    return vec4(col, 1.0);
  }
  if (id == 24) {
    // Day of the Dead: white face, black sockets ringed with marigold petals, a stitched smile.
    vec3 col = vec3(0.96, 0.96, 0.98) * (0.55 + 0.5 * diff) + spec * 0.2;
    if (fc > 0.5) {
      vec2 q = (F - vec2(0.19, 0.41)) / vec2(0.12, 0.1);
      float r = length(q), an = atan(q.y, q.x);
      float petal = r - (1.0 + 0.35 * abs(cos(an * 5.0)));
      vec3 mari = mix(vec3(1.0, 0.55, 0.05), c, 0.35) * (0.55 + 0.5 * diff);
      col = mix(col, mari, 1.0 - smoothstep(-0.03, 0.03, petal));
      col = mix(col, vec3(0.03), 1.0 - smoothstep(0.93, 1.0, r));
      float nose = step(0.52, F.y) * step(F.y, 0.62) * step(F.x, 0.055 * (F.y - 0.52) / 0.1 + 0.01);
      col = mix(col, vec3(0.03), nose);
      float st = bnd(F.y - 0.72 - 0.25 * F.x * F.x, 0.004, 0.002) * step(F.x, 0.3);
      st = max(st, bnd(fract(F.x * 34.0) - 0.5, 0.06, 0.03) * bnd(F.y - 0.72 - 0.25 * F.x * F.x, 0.028, 0.004) * step(F.x, 0.3));
      col = mix(col, vec3(0.04), st);
      vec2 fq = uv - vec2(0.5, 0.17);
      float fl = length(fq) - (0.035 + 0.02 * abs(cos(atan(fq.y, fq.x) * 2.5)));
      col = mix(col, mix(c, vec3(0.9, 0.1, 0.4), 0.4) * (0.6 + 0.5 * diff), 1.0 - smoothstep(-0.004, 0.004, fl));
      col = mix(col, vec3(1.0, 0.8, 0.1), 1.0 - smoothstep(0.008, 0.012, length(fq)));
      float chd = (1.0 - smoothstep(0.2, 0.3, length(vec2(fract(F.x * 20.0) - 0.5, (F.y - 0.88) * 20.0)))) * step(F.x, 0.22);
      col = mix(col, mix(vec3(0.1, 0.5, 0.9), c, 0.3), chd);
      col = mix(col, cam * 0.8, inEye);
    } else {
      float d = 1.0 - smoothstep(0.2, 0.3, length(fract(uv * 9.0) - 0.5));
      col = mix(col, mix(vec3(1.0, 0.55, 0.05), c, 0.35) * (0.55 + 0.5 * diff), d);
    }
    return vec4(col, 1.0);
  }
  if (id == 25) {
    // Porcelain doll: glazed and glossy, rosy cheeks, painted lashes and lips, one hairline crack.
    vec3 por = mix(vec3(0.98, 0.95, 0.93), c, 0.08);
    vec3 col = por * (0.55 + 0.5 * diff) + spec * 0.9 + pow(1.0 - clamp(n.z, 0.0, 1.0), 3.0) * 0.15;
    float cheek = (1.0 - smoothstep(0.0, 1.0, ell(F, vec2(0.27, 0.6), vec2(0.09, 0.07)))) * fc;
    col = mix(col, mix(vec3(0.95, 0.45, 0.5), c, 0.2), cheek * 0.55);
    vec2 q = (F - EYE) / vec2(0.09, 0.05);
    float lash = step(q.y, -0.6) * step(-1.6, q.y) * step(abs(q.x), 1.1) * bnd(fract(atan(q.y + 0.2, q.x) * 3.2) - 0.5, 0.12, 0.05) * fc;
    col = mix(col, vec3(0.08, 0.05, 0.05), lash * step(length(q), 1.7));
    float lips = (1.0 - smoothstep(0.7, 1.0, ell(vec2(F.x * (1.0 + 2.0 * step(uv.y, 0.715) * (0.02 - F.x) / 0.02), uv.y), vec2(0.0, 0.715), vec2(0.055, 0.028)))) * fc;
    col = mix(col, mix(vec3(0.8, 0.12, 0.2), c, 0.2) * (0.6 + 0.5 * diff) + spec, lips);
    float crack = bnd(uv.x - 0.63 - 0.04 * sin(uv.y * 23.0) - 0.03 * noise(uv * 25.0), 0.0016, 0.001) * step(uv.y, 0.3) * step(0.03, uv.y);
    col = mix(col, vec3(0.3, 0.27, 0.25), crack);
    return vec4(mix(col, cam, inEye), 1.0);
  }
  if (id == 26) {
    // Wireframe skull: a skull traced in glowing lines over a faint grid, a scan running down it.
    float line = 0.0;
    if (fc > 0.5) {
      line = max(line, bnd(ell(F, vec2(0.19, 0.41), vec2(0.12, 0.1)) - 1.0, 0.05, 0.02));
      line = max(line, bnd(ell(F, vec2(0.19, 0.41), vec2(0.12, 0.1)) - 0.6, 0.04, 0.02) * 0.5);
      line = max(line, bnd(F.x - 0.06 * (F.y - 0.5) / 0.1, 0.004, 0.002) * step(0.5, F.y) * step(F.y, 0.62));
      line = max(line, bnd(F.y - 0.62, 0.003, 0.002) * step(F.x, 0.07));
      line = max(line, bnd(ell(F, vec2(0.12, 0.56), vec2(0.3, 0.1)) - 1.0, 0.03, 0.015) * step(F.y, 0.56) * step(0.15, F.x));
      float tr = step(0.66, F.y) * step(F.y, 0.8) * step(F.x, 0.2);
      line = max(line, tr * max(bnd(fract(uv.x * 28.0) - 0.5, 0.05, 0.03) * 0.8, bnd(F.y - 0.73, 0.003, 0.002)));
      line = max(line, bnd(F.y - 0.66, 0.003, 0.002) * step(F.x, 0.2));
      line = max(line, bnd(F.y - 0.8, 0.003, 0.002) * step(F.x, 0.2));
    }
    float grid = max(bnd(fract(uv.y * 14.0) - 0.5, 0.03, 0.02), bnd(fract((uv.x - 0.5) * 12.0 * (1.2 - 0.4 * dep)) - 0.5, 0.03, 0.02)) * 0.3;
    float scan = smoothstep(0.04, 0.0, abs(uv.y - fract(uTime * 0.35) * 1.2 + 0.1));
    float a = clamp(max(line, grid) * (0.8 + 0.6 * scan) + scan * 0.12, 0.0, 1.0);
    vec3 col = mix(c, vec3(1.0), 0.35 * line + 0.4 * scan);
    return vec4(col * a, a);
  }
  return vec4(c * (0.3 + 0.8 * diff), 1.0);
}
// --- Styles 37..60: materials, drawn styles, creatures, masks and paint. ---
// F: face coordinates folded at the middle; fc: 1 on the face (features), 0 on the body.
vec3 hue3(float h){ return 0.5 + 0.5 * cos(6.28318 * (h + vec3(0.0, 0.33, 0.67))); }
vec4 look2(int id, vec2 uv, float dep, vec3 n, vec2 P, float S, float diff, float spec, float fres, vec3 c, vec3 L){
  vec2 F = vec2(abs(uv.x - 0.5), uv.y);
  float fc = uIsFace == 1 ? 1.0 : 0.0;
  float eye = ell(F, EYE, vec2(0.085, 0.045));
  float inEye = fc * (1.0 - smoothstep(0.9, 1.0, eye));
  if (id == 37) {
    // Marble statue: white veined stone, blank eyes, a soft glow through it.
    float t = uv.x * 2.2 + uv.y * 1.3 + fbm(uv * 3.5) * 2.4 + dep * 0.6;
    float vein = 1.0 - smoothstep(0.0, 0.06, abs(sin(t * 5.0)));
    float vein2 = (1.0 - smoothstep(0.0, 0.03, abs(sin(t * 13.0 + fbm(uv * 9.0) * 3.0)))) * 0.5;
    vec3 st = mix(vec3(0.93, 0.92, 0.89), c, 0.06);
    vec3 col = st * (0.5 + 0.55 * diff) + spec * 0.3 + vec3(1.0, 0.95, 0.9) * (1.0 - fres) * 0.06;
    col = mix(col, vec3(0.42, 0.42, 0.46) * (0.55 + 0.5 * diff), max(vein * 0.65, vein2 * 0.4));
    return vec4(col, 1.0);
  }
  if (id == 38) {
    // Porcelain: glossy china painted in blue; hairline cracks spread when you talk or smile.
    vec3 por = vec3(0.96, 0.97, 1.0) * (0.55 + 0.5 * diff) + spec * 1.1 + fres * 0.12;
    vec3 blue = mix(vec3(0.1, 0.22, 0.62), c, 0.25);
    float pat;
    if (fc > 0.5) {
      vec2 q = F - vec2(0.27, 0.6);
      float r = length(q), a = atan(q.y, q.x);
      float flower = 1.0 - smoothstep(0.0, 0.008, r - 0.05 - 0.025 * abs(cos(a * 3.0)));
      float ring = bnd(r - 0.1, 0.006, 0.003);
      float vine = bnd(F.y - 0.22 - 0.03 * sin(F.x * 40.0), 0.006, 0.003) * step(F.x, 0.32);
      float leaf = bnd(fract(F.x * 12.0) - 0.5, 0.18, 0.05) * bnd(F.y - 0.22 - 0.03 * sin(F.x * 40.0) + 0.018, 0.012, 0.004) * step(F.x, 0.32);
      float rim = bnd(eye - 1.25, 0.06, 0.03);
      pat = max(max(flower * (1.0 - step(r, 0.015)), ring), max(max(vine, leaf), rim));
    } else {
      vec2 q = fract(uv * 6.0) - 0.5;
      pat = max(bnd(length(q) - 0.25, 0.03, 0.015), 1.0 - smoothstep(0.05, 0.07, length(q)));
    }
    vec3 col = mix(por, blue * (0.6 + 0.5 * diff) + spec * 0.8, pat);
    float w = 0.003 + 0.02 * clamp(uJaw + uSmile, 0.0, 1.0);
    float cr = cellsId(uv * 6.0 + 2.3).x;
    float crack = (1.0 - smoothstep(w * 0.4, w, cr)) * smoothstep(0.62 - 0.5 * clamp(uJaw + uSmile, 0.0, 1.0), 0.75, noise(uv * 3.0 + 1.7));
    col = mix(col, vec3(0.25, 0.24, 0.26), crack);
    return vec4(mix(col, c * 0.04, inEye * 0.9), 1.0);
  }
  if (id == 39) {
    // Liquid chrome: a mirror-metal skin reflecting a studio sky; ripples run over it.
    vec2 rp = vec2(sin(uv.y * 26.0 - uTime * 2.4 + sin(uv.x * 9.0)), cos(uv.x * 22.0 + uTime * 1.9)) * 0.045;
    vec3 nn = normalize(n + vec3(rp, 0.0));
    vec3 r = reflect(vec3(0.0, 0.0, -1.0), nn);
    float y = -r.y;
    vec3 sky = mix(vec3(0.75, 0.82, 0.92), vec3(0.12, 0.16, 0.24), smoothstep(0.0, 0.9, y));
    vec3 ground = mix(vec3(0.35, 0.3, 0.28), vec3(0.04), smoothstep(0.0, -0.8, y));
    vec3 env = mix(ground, sky, smoothstep(-0.12, 0.12, y));
    env += vec3(1.0) * (1.0 - smoothstep(0.0, 0.04, abs(y - 0.08))) * 0.6;
    env += vec3(1.0) * smoothstep(0.86, 0.98, dot(r, normalize(vec3(-0.5, -0.6, 0.6))));
    env = mix(env, vec3(0.45, 0.48, 0.55), 0.2);
    vec3 col = env * mix(vec3(1.0), c * 1.3, 0.25) + vec3(pow(max(dot(reflect(-L, nn), vec3(0.0, 0.0, 1.0)), 0.0), 60.0));
    return vec4(col, 1.0);
  }
  if (id == 40) {
    // Wax: a candle face; drips slide down from the brow, faster when you open your mouth.
    vec3 wx = mix(vec3(0.96, 0.9, 0.78), c, 0.2);
    vec3 col = wx * (0.5 + 0.5 * diff) + vec3(1.0, 0.55, 0.2) * (1.0 - fres) * 0.12 * (0.6 + 0.4 * dep) + spec * 0.35;
    float k = floor(uv.x * 13.0), fx = fract(uv.x * 13.0) - 0.5;
    float len = 0.12 + fract(uTime * 0.03 * (1.0 + 4.0 * uJaw) + hash(vec2(k, 3.0))) * 0.75 * hash(vec2(k, 7.0));
    float top = 0.06 + 0.06 * hash(vec2(k, 1.0));
    float wd = 0.16 + 0.12 * hash(vec2(k, 2.0));
    float yy = (uv.y - top) / max(len, 0.01);
    float drip = step(0.0, yy) * (1.0 - smoothstep(wd * 0.85, wd, abs(fx) + max(0.0, yy - 0.92) * 2.0)) * step(yy, 1.05);
    float bead = 1.0 - smoothstep(wd * 1.1, wd * 1.4, length(vec2(fx, (yy - 1.0) * len * 13.0)));
    float d = max(drip, bead) * step(0.35, hash(vec2(k, 5.0)));
    float rimD = smoothstep(wd * 0.55, wd, abs(fx)) * drip;
    vec3 dc = mix(wx, vec3(1.0), 0.25) * (0.7 + 0.5 * diff) + vec3(0.5) * smoothstep(0.08, 0.0, abs(fx + wd * 0.35));
    col = mix(col, dc * (1.0 - rimD * 0.35), d);
    return vec4(mix(col, c * 0.05, inEye * 0.6), 1.0);
  }
  if (id == 41) {
    // Lava rock: a cooled black crust, cracks glowing beneath; they flare as you talk.
    vec3 ce = cellsId(uv * 5.5 + vec2(0.0, uTime * 0.02));
    float heat = 0.6 + 0.4 * sin(uTime * 1.7 + hash(ce.yz) * 6.28) + uJaw * 0.8;
    float crack = 1.0 - smoothstep(0.0, 0.05 + 0.05 * heat, ce.x);
    float glow = 1.0 - smoothstep(0.0, 0.25, ce.x);
    vec3 crust = vec3(0.09, 0.07, 0.07) * (0.5 + 0.6 * noise(uv * 30.0)) * (0.35 + 0.9 * diff) + spec * 0.15;
    vec3 hot = mix(vec3(1.0, 0.3, 0.02), vec3(1.0, 0.85, 0.3), crack) * heat;
    hot = mix(hot, c * heat, 0.2);
    vec3 col = crust + hot * (crack * 1.2 + glow * 0.3);
    col += hot * inEye * 0.9;
    return vec4(col, 1.0);
  }
  if (id == 42) {
    // Clay: soft plasticine, lumpy, with thumbprints pressed in.
    vec2 e = vec2(0.01, 0.0);
    float h0 = fbm(uv * 7.0);
    vec3 nn = normalize(n + vec3(fbm(uv * 7.0 + e.xy) - h0, fbm(uv * 7.0 + e.yx) - h0, 0.0) * 6.0);
    vec3 ce = cellsId(uv * 3.0 + 4.0);
    vec2 cp = (fract(uv * 3.0 + 4.0) - 0.5);
    float pr = length(cp) < 0.3 && hash(ce.yz) > 0.55 ? sin(length(cp) * 120.0 + atan(cp.y, cp.x) * 0.5) * 0.12 * (1.0 - length(cp) / 0.3) : 0.0;
    nn = normalize(nn + vec3(cp * pr, 0.0));
    float d = max(dot(nn, L), 0.0);
    vec3 cl = mix(vec3(0.85, 0.5, 0.38), c, 0.55);
    vec3 col = cl * (0.42 + 0.62 * d) + pow(max(dot(reflect(-L, nn), vec3(0.0, 0.0, 1.0)), 0.0), 12.0) * 0.08;
    return vec4(mix(col, cl * 0.15, inEye), 1.0);
  }
  if (id == 43) {
    // Pencil sketch: hatching that thickens in shadow, construction lines on the face.
    vec2 q = P / S;
    float g = noise(P * 0.6) * 0.25;
    float h1 = abs(fract((q.x + q.y) * 70.0 + noise(q * 8.0)) - 0.5) * 2.0;
    float h2 = abs(fract((q.x - q.y) * 70.0 + noise(q * 9.0)) - 0.5) * 2.0;
    float dk = 1.0 - diff;
    float ink = (1.0 - smoothstep(0.0, 0.35, h1 - (1.0 - dk * 1.2))) * step(0.3, dk);
    ink = max(ink, (1.0 - smoothstep(0.0, 0.35, h2 - (1.0 - (dk - 0.35) * 1.6))) * step(0.55, dk));
    ink = max(ink, smoothstep(0.45, 0.75, fres));
    float guide = 0.0;
    if (fc > 0.5) {
      guide = max(bnd(uv.x - 0.5, 0.0015, 0.001), bnd(uv.y - 0.405, 0.0015, 0.001));
      guide = max(guide, max(bnd(uv.y - 0.6, 0.0015, 0.001), bnd(uv.y - 0.72, 0.0015, 0.001)) * step(F.x, 0.25));
      guide = max(guide, bnd(eye - 1.0, 0.05, 0.03) * 1.4);
    }
    vec3 paper = vec3(0.95, 0.93, 0.88) - g * 0.1;
    vec3 col = mix(paper, mix(vec3(0.2, 0.2, 0.22), c * 0.4, 0.2), clamp(ink * (0.7 + g), 0.0, 1.0));
    col = mix(col, vec3(0.45, 0.55, 0.75), clamp(guide, 0.0, 1.0) * 0.6);
    return vec4(col, 1.0);
  }
  if (id == 44) {
    // Pop art: flat bright colour, Ben-Day dots in the shade, thick black outlines.
    vec2 q = rot(P / S, 0.785) * 55.0;
    float dr = length(fract(q) - 0.5);
    float dots = 1.0 - smoothstep(0.0, 0.05, dr - 0.55 * (1.0 - diff));
    vec3 base = mix(vec3(1.0, 0.82, 0.6), c, 0.5);
    vec3 col = mix(base, mix(vec3(0.9, 0.15, 0.35), c.zxy, 0.3), dots * step(diff, 0.75));
    if (fc > 0.5) {
      float lips = 1.0 - smoothstep(0.9, 1.0, ell(F, vec2(0.0, 0.72), vec2(0.1, 0.04)));
      col = mix(col, vec3(0.95, 0.1, 0.15), lips);
      col = mix(col, vec3(0.05), bnd(ell(F, vec2(0.0, 0.72), vec2(0.1, 0.04)) - 1.0, 0.12, 0.04));
      col = mix(col, vec3(1.0), inEye);
      col = mix(col, vec3(0.05), max(bnd(eye - 1.0, 0.12, 0.05), (1.0 - smoothstep(0.35, 0.45, eye))));
    }
    col = mix(col, vec3(1.0), smoothstep(0.35, 0.6, spec));
    col = mix(col, vec3(0.03), smoothstep(0.5, 0.62, fres));
    return vec4(col, 1.0);
  }
  if (id == 45) {
    // Watercolour: soft washes that bleed, darker at their edges, on grainy paper.
    float w = fbm(uv * 2.5 + vec2(0.0, dep));
    float amt = clamp((1.0 - diff) * 0.75 + w * 0.35, 0.0, 1.0);
    float lv = floor(amt * 3.0 + 0.5) / 3.0;
    float edge = smoothstep(0.1, 0.0, abs(fract(amt * 3.0 + 0.5) - 0.5) - 0.38) * 0.0 + (1.0 - smoothstep(0.0, 0.06, abs(fract(amt * 3.0) - 0.5) * 2.0 - 0.9)) * 0.25;
    vec3 pig = mix(c, mix(c.zxy, vec3(0.9, 0.5, 0.4), 0.5), smoothstep(0.3, 0.7, fbm(uv * 1.5 + 5.0)));
    vec3 paper = vec3(0.97, 0.95, 0.9) * (0.94 + 0.06 * noise(P * 0.8));
    vec3 col = mix(paper, pig * (0.95 - 0.35 * lv), clamp(lv * 0.85 + edge, 0.0, 1.0));
    float a = 1.0 - smoothstep(0.55, 0.9, fres + (w - 0.5) * 0.4) * 0.85;
    return vec4(col * a, a);
  }
  if (id == 46) {
    // Cubist: angular planes, each lit from its own side, flat colours, an eye seen twice.
    vec2 q = rot(uv - 0.5, 0.3) * 3.2;
    vec3 ce = cellsId(q);
    float h = hash(ce.yz);
    vec3 pal = h < 0.25 ? vec3(0.78, 0.6, 0.35) : h < 0.5 ? vec3(0.3, 0.38, 0.5) : h < 0.75 ? vec3(0.55, 0.32, 0.22) : vec3(0.85, 0.8, 0.68);
    pal = mix(pal, c, 0.25);
    vec3 tn = normalize(n + vec3(h - 0.5, hash(ce.yz + 3.0) - 0.5, 0.0) * 1.2);
    float d = floor(max(dot(tn, L), 0.0) * 3.0 + 0.5) / 3.0;
    vec3 col = pal * (0.4 + 0.7 * d);
    col = mix(col, vec3(0.08), 1.0 - smoothstep(0.02, 0.045, ce.x));
    if (fc > 0.5) {
      vec2 off = vec2(0.03, -0.02) * (hash(ce.yz + 9.0) - 0.5) * 2.0;
      float e2 = ell(F + off, EYE, vec2(0.09, 0.04));
      col = mix(col, vec3(0.95, 0.92, 0.85), 1.0 - smoothstep(0.85, 1.0, e2));
      col = mix(col, vec3(0.08), max(bnd(e2 - 1.0, 0.1, 0.04), 1.0 - smoothstep(0.3, 0.42, e2)));
      float nose = bnd(uv.x - 0.5 - 0.06 * (uv.y - 0.45) * step(0.45, uv.y), 0.004, 0.002) * step(0.4, uv.y) * step(uv.y, 0.63);
      col = mix(col, vec3(0.08), nose);
    }
    return vec4(col, 1.0);
  }
  if (id == 47) {
    // Pixel art: chunky pixels, four shades, a dark outline.
    float bs = S * 0.035;
    vec2 cell = floor(P / bs);
    float lv = clamp(floor((0.15 + 0.95 * diff) * 4.0 + (hash(cell) - 0.5) * 0.6), 0.0, 3.0) / 3.0;
    vec3 col = mix(c * 0.25, mix(c, vec3(1.0), 0.35), lv);
    if (fc > 0.5) {
      float ex = max(abs(F.x - 0.19) / 0.06, abs(F.y - 0.405) / 0.03);
      col = mix(col, vec3(0.05), step(ex, 1.0));
      col = mix(col, vec3(1.0), step(max(abs(F.x - 0.17) / 0.015, abs(F.y - 0.395) / 0.012), 1.0));
      float m = max(abs(F.x) / 0.09, abs(F.y - 0.72) / 0.018);
      col = mix(col, vec3(0.45, 0.08, 0.1), step(m, 1.0));
    }
    col = mix(col, vec3(0.04), step(0.6, fres));
    vec2 f = fract(P / bs);
    col *= 0.92 + 0.08 * step(0.08, min(f.x, f.y));
    return vec4(col, 1.0);
  }
  if (id == 48) {
    // Blueprint: white technical lines on blue: a grid, contours, measured features.
    vec3 bg = mix(vec3(0.05, 0.22, 0.52), c * 0.4, 0.15) * (0.85 + 0.15 * diff);
    vec2 g = abs(fract(uv * 24.0) - 0.5);
    float grid = (1.0 - smoothstep(0.46, 0.5, max(g.x, g.y))) * 0.0 + (smoothstep(0.47, 0.5, max(g.x, g.y))) * 0.25;
    float cont = (1.0 - smoothstep(0.0, 0.06, abs(fract(dep * 10.0) - 0.5) * 2.0 - 0.9)) * 0.0 + smoothstep(0.92, 0.98, abs(fract(dep * 10.0) - 0.5) * 2.0) * 0.6;
    float line = max(grid, cont);
    line = max(line, smoothstep(0.55, 0.7, fres));
    if (fc > 0.5) {
      line = max(line, bnd(eye - 1.0, 0.05, 0.03));
      line = max(line, bnd(ell(F, EYE, vec2(0.14, 0.09)) - 1.0, 0.03, 0.02) * step(0.5, fract(atan(F.y - EYE.y, F.x - EYE.x) * 6.0)));
      line = max(line, bnd(uv.x - 0.5, 0.0015, 0.001) * step(0.5, fract(uv.y * 30.0)));
      line = max(line, bnd(uv.y - 0.405, 0.0015, 0.001) * step(F.x, 0.32));
      line = max(line, bnd(F.x - 0.32, 0.0015, 0.001) * step(0.38, uv.y) * step(uv.y, 0.43));
      line = max(line, bnd(ell(F, vec2(0.0, 0.72), vec2(0.1, 0.035)) - 1.0, 0.06, 0.03));
    }
    vec3 col = mix(bg, vec3(0.92, 0.96, 1.0), clamp(line, 0.0, 1.0));
    return vec4(col, 1.0);
  }
  if (id == 49) {
    // Chalk: smudgy strokes on a blackboard, denser where the light falls.
    vec3 board = vec3(0.12, 0.17, 0.15) * (0.85 + 0.15 * noise(P * 0.05));
    vec2 q = rot(P / S, 0.5 + 0.4 * noise(uv * 3.0)) * vec2(14.0, 90.0);
    float st = noise(vec2(q.x, floor(q.y))) * noise(P * 0.9);
    float amt = smoothstep(0.85 - diff * 0.9, 1.0 - diff * 0.6, st + diff * 0.45);
    amt = max(amt, smoothstep(0.55, 0.7, fres) * noise(P * 0.7) * 1.3);
    vec3 chalk = mix(vec3(0.95), c, 0.35);
    vec3 col = mix(board, chalk, clamp(amt, 0.0, 1.0) * 0.9);
    if (fc > 0.5) col = mix(col, chalk, bnd(eye - 1.0, 0.1, 0.04) * noise(P * 0.8) * 1.2);
    return vec4(col, 1.0);
  }
  if (id == 50) {
    // Reptile: scales, a ridge down the nose, golden eyes with slit pupils.
    float sc = fc > 0.5 ? (F.x < 0.05 ? 13.0 : 26.0) : 22.0;
    vec3 ce = cellsId(uv * sc);
    float scale = smoothstep(0.0, 0.25, ce.x);
    vec3 green = mix(vec3(0.22, 0.42, 0.14), c, 0.4);
    vec3 belly = vec3(0.75, 0.7, 0.4);
    vec3 skin = mix(green, belly, smoothstep(0.55, 0.95, uv.y) * fc * smoothstep(0.2, 0.0, F.x)) * (0.7 + 0.35 * hash(ce.yz));
    vec3 col = skin * (0.3 + 0.8 * diff) * (0.45 + 0.55 * scale) + spec * 0.5 * scale;
    if (fc > 0.5) {
      vec2 q = (F - EYE) / vec2(0.075, 0.05);
      float r = length(q);
      vec3 iris = mix(vec3(0.95, 0.7, 0.1), vec3(0.6, 0.35, 0.0), r) * (0.7 + 0.3 * noise(q * 8.0));
      iris = mix(iris, vec3(0.02), 1.0 - smoothstep(0.08, 0.14, abs(q.x) / max(0.15, 1.0 - q.y * q.y)));
      col = mix(col, iris + spec, 1.0 - smoothstep(0.92, 1.0, r));
      col = mix(col, vec3(0.03), bnd(r - 1.0, 0.08, 0.04));
    }
    return vec4(col, 1.0);
  }
  if (id == 51) {
    // Insect: glossy chitin plates with an oily sheen, big compound eyes.
    float band = fract(uv.y * 7.0 + 0.15 * sin(uv.x * 6.0));
    float seam = 1.0 - smoothstep(0.0, 0.06, min(band, 1.0 - band));
    vec3 sheen = hue3(fres * 1.4 + uv.y * 0.4 + 0.55) * 0.45;
    vec3 shell = mix(vec3(0.05, 0.06, 0.05), c * 0.35, 0.5) * (0.35 + 0.9 * diff);
    vec3 col = shell + sheen * (0.3 + fres) + vec3(spec * 1.3);
    col *= 1.0 - seam * 0.75;
    if (fc > 0.5) {
      float ce = ell(F, vec2(0.21, 0.4), vec2(0.15, 0.12));
      vec2 hq = (F - vec2(0.21, 0.4)) * 70.0;
      hq.x += mod(floor(hq.y), 2.0) * 0.5;
      float facet = 1.0 - smoothstep(0.25, 0.45, length(fract(hq) - 0.5));
      vec3 ec = mix(vec3(0.5, 0.02, 0.04), vec3(0.95, 0.2, 0.1), facet) * (0.4 + 0.8 * diff) + spec;
      col = mix(col, ec, 1.0 - smoothstep(0.95, 1.0, ce));
      col = mix(col, vec3(0.02), bnd(ce - 1.0, 0.05, 0.03));
    }
    return vec4(col, 1.0);
  }
  if (id == 52) {
    // Tree spirit: bark in deep grooves, moss in the hollows, glowing eyes.
    float gr = noise(vec2(uv.x * 16.0 + noise(uv * vec2(3.0, 1.0)) * 4.0, uv.y * 1.5));
    float groove = smoothstep(0.35, 0.65, gr);
    vec3 bark = mix(vec3(0.16, 0.1, 0.06), vec3(0.42, 0.3, 0.2), groove) * (0.3 + 0.85 * diff) * (0.85 + 0.3 * noise(uv * vec2(40.0, 6.0)));
    float moss = smoothstep(0.55, 0.75, fbm(uv * 5.0 + 3.0) + (1.0 - groove) * 0.2 - n.y * 0.2);
    vec3 col = mix(bark, mix(vec3(0.25, 0.45, 0.12), c, 0.3) * (0.4 + 0.7 * diff), moss * 0.85);
    vec3 lc = cellsId(uv * 9.0);
    float leaf = step(0.62, fres + hash(lc.yz) * 0.15) * smoothstep(0.05, 0.2, lc.x);
    col = mix(col, mix(vec3(0.35, 0.6, 0.15), vec3(0.75, 0.6, 0.1), hash(lc.yz + 2.0)) * (0.5 + 0.6 * diff), leaf);
    if (fc > 0.5) {
      float hol = 1.0 - smoothstep(0.8, 1.1, eye);
      col = mix(col, vec3(0.02, 0.02, 0.01), hol);
      col += mix(vec3(0.7, 1.0, 0.3), c, 0.3) * (1.0 - smoothstep(0.0, 0.6, eye)) * (0.8 + 0.2 * sin(uTime * 2.0));
    }
    return vec4(col, 1.0);
  }
  if (id == 53) {
    // Android: white panels and seams, an LED band across the brow, machinery at the jaw.
    vec3 shell = vec3(0.9, 0.91, 0.93) * (0.45 + 0.6 * diff) + spec * 0.9;
    float seam = 0.0;
    if (fc > 0.5) {
      seam = max(bnd(uv.x - 0.5, 0.002, 0.001) * step(uv.y, 0.32), bnd(ell(F, EYE, vec2(0.13, 0.09)) - 1.0, 0.03, 0.015));
      seam = max(seam, bnd(F.y - 0.78 + 0.4 * F.x * F.x - 0.0, 0.003, 0.0015) * step(0.12, F.x));
      seam = max(seam, bnd(F.x - 0.31 + 0.05 * F.y, 0.0025, 0.0015) * step(0.45, F.y));
      float led = step(0.2, uv.y) * step(uv.y, 0.245) * step(F.x, 0.3);
      float dotx = fract(uTime * 0.6) * 0.6 + 0.2;
      vec3 ledc = mix(vec3(0.1, 0.9, 1.0), c, 0.3);
      shell = mix(shell, vec3(0.03, 0.05, 0.07) + ledc * (0.25 + 1.2 * (1.0 - smoothstep(0.0, 0.05, abs(uv.x - dotx)))), led);
      float mech = step(0.78 - 0.4 * F.x * F.x, F.y) * step(0.14, F.x);
      vec3 mc = vec3(0.12, 0.12, 0.13) * (0.5 + 0.8 * diff) + vec3(0.5) * bnd(fract(uv.y * 40.0) - 0.5, 0.06, 0.03) + spec * 0.6;
      shell = mix(shell, mc, mech);
      shell = mix(shell, c * 0.05 + ledc * (1.0 - smoothstep(0.0, 0.9, eye)) * 1.2, inEye);
    } else {
      vec2 g = abs(fract(uv * vec2(3.0, 5.0)) - 0.5);
      seam = smoothstep(0.485, 0.5, max(g.x, g.y));
    }
    return vec4(mix(shell, vec3(0.15, 0.16, 0.18), seam), 1.0);
  }
  if (id == 54) {
    // Galaxy: a starfield skin, nebulae swirling through it, your eyes bright cores.
    vec2 q = uv * 3.0;
    vec2 sw = vec2(fbm(q + uTime * 0.03), fbm(q + 7.0 - uTime * 0.025));
    float neb = fbm(q * 1.3 + sw * 2.0);
    vec3 col = vec3(0.02, 0.015, 0.05) + mix(mix(vec3(0.6, 0.15, 0.8), vec3(0.15, 0.45, 1.0), sw.x), c, 0.3) * smoothstep(0.25, 0.75, neb) * (0.7 + 0.6 * diff) * 1.3;
    vec2 sc = floor(P / 3.0);
    float st = step(0.985, hash(sc)) * (0.5 + 0.5 * sin(uTime * 3.0 + hash(sc + 1.0) * 30.0));
    col += vec3(st);
    col += vec3(0.8, 0.9, 1.0) * fres * fres * 0.6;
    if (fc > 0.5) {
      float core = 1.0 - smoothstep(0.0, 1.2, eye);
      col += mix(vec3(1.0, 0.9, 0.7), c, 0.3) * core * core * 1.4;
    }
    return vec4(col, 1.0);
  }
  if (id == 55) {
    // Wrestling mask: shiny fabric over the whole head, flame trims round the eyes, a centre stripe.
    vec3 fab = mix(vec3(0.85, 0.1, 0.15), c, 0.6);
    vec3 col = fab * (0.35 + 0.75 * diff) + spec * 0.6 + fres * fab * 0.3;
    col *= 0.92 + 0.08 * bnd(fract(P.x * 0.5) - 0.5, 0.25, 0.2);
    vec3 trim = vec3(1.0, 0.85, 0.2);
    if (fc > 0.5) {
      vec2 q = (F - EYE) / vec2(0.11, 0.075);
      float a = atan(q.y, q.x), r = length(q);
      float fl = r - (1.0 + 0.5 * max(0.0, -sin(a)) * (0.5 + 0.5 * abs(sin(a * 4.0))));
      col = mix(col, trim * (0.45 + 0.7 * diff) + spec, 1.0 - smoothstep(-0.03, 0.03, fl));
      col = mix(col, vec3(0.97) * (0.5 + 0.6 * diff), 1.0 - smoothstep(0.92, 1.0, r * 1.25));
      col = mix(col, c * 0.04, inEye);
      float stripe = (1.0 - smoothstep(0.03, 0.04, F.x)) * step(uv.y, 0.34);
      col = mix(col, trim * (0.45 + 0.7 * diff), stripe);
      float mo = 1.0 - smoothstep(0.9, 1.0, ell(F, vec2(0.0, 0.72), vec2(0.13, 0.065)));
      col = mix(col, trim * (0.45 + 0.7 * diff), bnd(ell(F, vec2(0.0, 0.72), vec2(0.13, 0.065)) - 1.0, 0.1, 0.04));
      col = mix(col, vec3(0.75, 0.55, 0.45) * (0.4 + 0.7 * diff), mo);
    }
    return vec4(col, 1.0);
  }
  if (id == 56) {
    // War paint: stripes under the eyes and a handprint across the face, on shaded skin.
    vec3 skin = vec3(0.78, 0.6, 0.5) * (0.4 + 0.65 * diff) + spec * 0.25;
    vec3 paint = mix(vec3(0.75, 0.1, 0.08), c, 0.5) * (0.45 + 0.6 * diff);
    vec3 dark = vec3(0.06) * (0.6 + 0.4 * diff);
    vec3 col = skin;
    if (fc > 0.5) {
      float sm = noise(uv * 30.0) * 0.012;
      float st = 0.0;
      for (int i = 0; i < 3; i++) {
        float x = 0.14 + float(i) * 0.06;
        st = max(st, bnd(F.x - x - (F.y - 0.48) * 0.15 + sm, 0.012, 0.004) * step(0.46, F.y) * step(F.y, 0.62 + 0.03 * float(i)));
      }
      col = mix(col, dark, st);
      float band = bnd(F.y - 0.405 - sm * 2.0, 0.045, 0.01) * step(F.x, 0.38);
      col = mix(col, paint, band * step(0.5, uv.x));
      vec2 h = (uv - vec2(0.33, 0.6)) / 0.11;
      float palm = 1.0 - smoothstep(0.9, 1.0, length(h * vec2(1.0, 1.15)));
      float fing = 0.0;
      for (int i = 0; i < 4; i++) {
        float fx = -0.6 + float(i) * 0.4;
        fing = max(fing, (1.0 - smoothstep(0.17, 0.22, abs(h.x - fx - (h.y + 1.0) * 0.1))) * step(h.y, -0.6) * step(-1.9 + abs(fx) * 0.4, h.y));
      }
      col = mix(col, paint, max(palm, fing) * step(uv.x, 0.5) * (0.85 + 0.15 * noise(uv * 50.0)));
    } else {
      col = mix(col, paint, bnd(fract(uv.y * 4.0 + uv.x * 0.6) - 0.5, 0.06, 0.02));
    }
    return vec4(mix(col, c * 0.04, inEye * 0.0), 1.0);
  }
  if (id == 57) {
    // Face jewels: gems and fine gold lines across brow and cheeks, worn on their own.
    float a = 0.0; vec3 col = vec3(0.0);
    vec3 gold = vec3(1.0, 0.8, 0.38) * (0.5 + 0.7 * diff) + spec;
    if (fc > 0.5) {
      float arc = bnd(F.y - 0.3 + 0.5 * F.x * F.x, 0.004, 0.002) * step(F.x, 0.3);
      float arc2 = bnd(F.y - 0.47 - 0.3 * F.x * F.x + 0.0, 0.003, 0.002) * step(0.17, F.x) * step(F.x, 0.32);
      a = max(arc, arc2);
      col = gold * a;
      float best = 9.0; vec2 gc = vec2(0.0); float gi = 0.0;
      for (int i = 0; i < 6; i++) {
        float fi = float(i);
        vec2 p = i == 0 ? vec2(0.0, 0.26) : i < 4 ? vec2(fi * 0.09, 0.3 - 0.5 * fi * fi * 0.0081) : vec2(0.17 + (fi - 4.0) * 0.12, 0.47 + 0.3 * (0.17 + (fi - 4.0) * 0.12) * (0.17 + (fi - 4.0) * 0.12));
        float r = i == 0 ? 0.03 : 0.016;
        float d = length(F - p) / r;
        if (d < best) { best = d; gc = p; gi = fi; }
      }
      float gem = 1.0 - smoothstep(0.85, 1.0, best);
      vec3 gcol = hue3(gi * 0.17 + 0.55) * mix(vec3(1.0), c, 0.3);
      vec2 gl = (F - gc);
      vec3 gemc = gcol * (0.4 + 0.9 * diff) + vec3(1.0) * pow(max(0.0, 1.0 - length(gl * 60.0 - vec2(-0.3, -0.3))), 4.0) + vec3(1.0) * pow(max(0.0, sin(uTime * 2.5 + gi * 2.0)), 40.0) * 0.6;
      col = mix(col, gemc, gem);
      col = mix(col, gold, bnd(best - 1.0, 0.12, 0.05));
      a = max(a, max(gem, bnd(best - 1.0, 0.12, 0.05)));
      float dots = (1.0 - smoothstep(0.004, 0.007, length(vec2(fract(F.x * 30.0) - 0.5, 0.0) / 30.0 + vec2(0.0, F.y - 0.5 - 0.3 * F.x * F.x - 0.025)))) * step(0.2, F.x) * step(F.x, 0.31);
      col = mix(col, gold, dots); a = max(a, dots);
    } else {
      a = 0.0;
    }
    return vec4(col * (a > 0.0 ? 1.0 : 0.0), a);
  }
  if (id == 58) {
    // Mummy: linen bandages wound at angles, dark gaps between, eyes in the shadows.
    float ang = 0.25 * sin(floor(uv.y * 9.0) * 2.3);
    float v = (uv.y + uv.x * ang) * 9.0;
    float k = floor(v), f = fract(v);
    float gap = 1.0 - smoothstep(0.0, 0.08, min(f, 1.0 - f));
    float over = step(0.75, hash(vec2(k, 2.0)));
    vec3 lin = mix(vec3(0.86, 0.8, 0.66), vec3(0.65, 0.56, 0.42), hash(vec2(k, 1.0)) * 0.7 + noise(uv * vec2(80.0, 9.0)) * 0.3);
    lin = mix(lin, c, 0.12) * (0.4 + 0.7 * diff) * (0.85 + 0.15 * bnd(fract(P.x * 0.7) - 0.5, 0.25, 0.2));
    vec3 col = mix(lin, vec3(0.08, 0.06, 0.05), gap * 0.85);
    col = mix(col, lin * 1.08, over * smoothstep(0.3, 0.5, f) * smoothstep(0.9, 0.7, f) * 0.3);
    if (fc > 0.5) {
      float slit = 1.0 - smoothstep(0.85, 1.0, ell(F, vec2(0.18, 0.405), vec2(0.13, 0.05)));
      col = mix(col, vec3(0.02), slit);
      col += mix(vec3(0.3, 0.9, 0.4), c, 0.4) * (1.0 - smoothstep(0.0, 0.6, eye)) * 0.6;
    }
    return vec4(col, 1.0);
  }
  return vec4(c * (0.3 + 0.8 * diff), 1.0);
}
vec4 look(int id, vec2 uv, float dep, vec3 n, vec2 P, float S){
  vec3 L = normalize(vec3(-0.5, -0.6, 0.65));
  float diff = max(dot(n, L), 0.0);
  float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 30.0);
  float fres = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.0);
  vec3 c = uCol;
  if (id >= 37) return look2(id, uv, dep, n, P, S, diff, spec, fres, c, L);
  if (id >= 17) return mask(id, uv, dep, n, P, c, L);
  if (id == 1) {
    // Kintsugi: porcelain, cracked, the cracks mended in gold; they widen with expression.
    vec3 por = vec3(0.95, 0.94, 0.92) * (0.45 + 0.65 * diff) + spec * 0.6;
    float w = 0.03 + 0.07 * clamp(uSmile + uBrow + uJaw, 0.0, 1.0);
    float cr = cellsId(uv * 5.0 + vec2(3.1, 1.7)).x;
    float cr2 = cellsId(uv * 11.0 + 7.0).x;
    float gold = max(1.0 - smoothstep(w * 0.5, w, cr), (1.0 - smoothstep(w * 0.25, w * 0.5, cr2)) * step(0.55, noise(uv * 4.0)));
    vec3 g = mix(vec3(1.0, 0.78, 0.3), c, 0.2) * (0.5 + 0.7 * diff) + spec;
    return vec4(mix(por, g, gold), 1.0);
  }
  if (id == 2) {
    // Stained glass: coloured panes in lead, light coming through.
    vec3 ce = cellsId(uv * 6.0);
    float hsh = hash(ce.yz);
    vec3 pane = hsh < 0.2 ? vec3(0.7, 0.08, 0.1) : hsh < 0.4 ? vec3(0.1, 0.2, 0.75) : hsh < 0.6 ? vec3(0.1, 0.55, 0.25) : hsh < 0.8 ? vec3(0.9, 0.6, 0.1) : vec3(0.45, 0.15, 0.6);
    pane = mix(pane, c, 0.25) * (0.6 + 0.55 * fbm(uv * 9.0 + ce.yz)) * (0.7 + 0.45 * diff);
    float lead = 1.0 - smoothstep(0.03, 0.07, ce.x);
    vec3 col = mix(pane + spec * 0.4, vec3(0.04, 0.04, 0.05) + spec * 0.3, lead);
    return vec4(col * 0.95, 0.95);
  }
  if (id == 3) {
    // Engraving: fine parallel lines over the form, thicker in shadow.
    float v = (uv.y + n.y * 0.06 + uv.x * 0.12 + dep * 0.05) * 80.0;
    float f = abs(fract(v) - 0.5) * 2.0;
    float th = clamp(1.05 - diff * 1.1, 0.04, 0.95);
    float ink = 1.0 - smoothstep(th - 0.12, th + 0.12, f);
    vec3 paper = mix(vec3(0.94, 0.91, 0.84), c, 0.12);
    return vec4(mix(paper, mix(vec3(0.07, 0.06, 0.08), c * 0.3, 0.4), ink), 1.0);
  }
  if (id == 4) {
    // Woodcarving: grain rings by depth, carved and lit.
    float rings = fract(dep * 9.0 + fbm(uv * vec2(3.0, 9.0)) * 1.3);
    vec3 w1 = mix(vec3(0.66, 0.45, 0.26), c, 0.15), w2 = vec3(0.4, 0.24, 0.12);
    vec3 wc = mix(w1, w2, smoothstep(0.35, 0.75, rings)) * (0.85 + 0.15 * noise(uv * vec2(5.0, 90.0)));
    return vec4(wc * (0.3 + 0.85 * diff) + spec * 0.12, 1.0);
  }
  if (id == 5) {
    // Embroidery: satin stitches laid along the form.
    float ang = atan(n.y, n.x) + 1.57;
    vec2 q = rot(uv - 0.5, ang) * 55.0;
    q.x += hash(vec2(floor(q.y), 3.0)) * 0.7;
    vec2 f = fract(q) - 0.5, sid = floor(q);
    float st = (1.0 - smoothstep(0.3, 0.42, abs(f.y))) * (1.0 - smoothstep(0.4, 0.5, abs(f.x)));
    vec3 th = mix(c, c * 0.55, hash(sid) * 0.6) * (0.35 + 0.8 * diff) * (0.8 + 0.4 * (1.0 - abs(f.y) * 2.0));
    return vec4(mix(vec3(0.1, 0.09, 0.08), th, st), 1.0);
  }
  if (id == 6) {
    // Mosaic: tiles in rows that follow the face, gold in the highlights.
    vec2 q = (uv + n.xy * 0.03) * 32.0;
    q.x += mod(floor(q.y), 2.0) * 0.5;
    vec2 tid = floor(q), f = fract(q);
    float grout = smoothstep(0.0, 0.09, f.x) * smoothstep(0.0, 0.09, f.y) * smoothstep(1.0, 0.91, f.x) * smoothstep(1.0, 0.91, f.y);
    vec3 t = c * (0.7 + 0.4 * hash(tid));
    if (diff > 0.78 && hash(tid + 3.0) > 0.5) t = vec3(1.0, 0.8, 0.35);
    t *= 0.45 + 0.7 * diff;
    return vec4(mix(vec3(0.14, 0.13, 0.12), t + spec * 0.25, grout), 1.0);
  }
  if (id == 7) {
    // Hologram: see-through cyan, scanlines, flicker, split colour at the edges.
    vec3 hc = mix(vec3(0.3, 0.9, 1.0), c, 0.3);
    float scan = 0.62 + 0.38 * sin(P.y * 1.6 + uTime * 10.0);
    float flick = 0.85 + 0.15 * sin(uTime * 37.0) * noise(vec2(uTime * 5.0, 0.0));
    float band = smoothstep(0.47, 0.5, abs(fract(uv.y * 1.5 - uTime * 0.35) - 0.5));
    vec3 col = hc * (0.55 + 0.6 * diff) + (vec3(1.0, 0.2, 0.5) * max(n.x, 0.0) + vec3(0.2, 0.4, 1.0) * max(-n.x, 0.0)) * fres * 0.6;
    float a = clamp((0.3 + 0.6 * fres + 0.25 * diff) * scan * flick + band * 0.4, 0.0, 1.0);
    return vec4((col + hc * band * 0.6) * a, a);
  }
  if (id == 8) {
    // Glitch: your shaded form in bands that jump sideways and split, more when you talk.
    float t = floor(uTime * 9.0);
    float band = floor(uv.y * 22.0);
    float on = step(0.6 - 0.4 * uJaw, hash(vec2(band, t)));
    float dx = (hash(vec2(band, t + 1.0)) - 0.5) * (0.12 + 0.45 * uJaw) * on * S;
    vec2 q = (P + vec2(dx, 0.0)) / S;
    float sp = (3.0 + 12.0 * uJaw + 6.0 * on) / S;
    // A scanned surface: the light on you, with fine scan lines and noise.
    float sh = 0.3 + 0.8 * diff;
    float r = sh * (0.75 + 0.4 * noise((q + vec2(sp, 0.0)) * 40.0)) * (0.8 + 0.2 * step(0.5, fract((q.y + sp) * 90.0)));
    float g = sh * (0.75 + 0.4 * noise(q * 40.0)) * (0.8 + 0.2 * step(0.5, fract(q.y * 90.0)));
    float b = sh * (0.75 + 0.4 * noise((q - vec2(sp, 0.0)) * 40.0)) * (0.8 + 0.2 * step(0.5, fract((q.y - sp) * 90.0)));
    vec3 col = mix(vec3(r, g, b), c * g, 0.35) + spec * 0.3;
    if (on > 0.5 && hash(vec2(band, t + 5.0)) > 0.85) col = c;
    return vec4(col, 1.0);
  }
  if (id == 9) {
    // Type: letters, each as heavy as the shade there.
    vec2 q = uv * 26.0;
    vec2 f = fract(q);
    float b = clamp(0.08 + 0.95 * diff * (0.55 + 0.45 * dep), 0.0, 1.0);
    float gi = floor(b * 15.99);
    float g = texture2D(uGlyph, vec2((gi + f.x) / 16.0, f.y)).a;
    return vec4(c * g, g);
  }
  if (id == 10) {
    // Op-art: two sets of rings, bent by depth, so they shimmer as you turn.
    vec2 d = uv - vec2(0.5, 0.45);
    float r1 = length(d) * 60.0 + dep * 18.0;
    float r2 = length(d - vec2(0.05, 0.0) - n.xy * 0.06) * 60.0;
    float m = max(smoothstep(0.3, 0.45, abs(fract(r1) - 0.5)), smoothstep(0.3, 0.45, abs(fract(r2) - 0.5)));
    return vec4(c * m, m);
  }
  if (id == 11) {
    // Circuit: copper traces and pads; signals run faster when you blink or talk.
    vec2 q = uv * 18.0; vec2 cid = floor(q), f = fract(q);
    bool hz = hash(cid) > 0.5;
    float tr = hz ? abs(f.y - 0.5) : abs(f.x - 0.5);
    float trace = (1.0 - smoothstep(0.06, 0.1, tr)) * step(0.35, hash(cid + 9.0));
    float pad = (1.0 - smoothstep(0.14, 0.2, length(f - 0.5))) * step(0.72, hash(cid + 4.0));
    float along = hz ? f.x : f.y;
    float pulse = smoothstep(0.82, 1.0, fract(along - uTime * (0.7 + 3.0 * (uBlink + uJaw)) + hash(cid) * 3.0));
    vec3 pcb = vec3(0.02, 0.1, 0.06) * (0.5 + 0.7 * diff);
    vec3 cu = mix(vec3(0.85, 0.55, 0.25), c, 0.3) * (0.5 + 0.7 * diff) + spec * 0.4;
    vec3 col = mix(pcb, cu, max(trace, pad)) + mix(vec3(0.4, 1.0, 0.8), c, 0.3) * pulse * trace * 1.5;
    return vec4(col, 1.0);
  }
  if (id == 12) {
    // Broken mirror: shards, each tilted a little, catching the light its own way.
    vec3 ce = cellsId(uv * 3.5);
    vec3 tn = normalize(n + vec3(hash(ce.yz) - 0.5, hash(ce.yz + 5.0) - 0.5, 0.0) * 0.7);
    float td = max(dot(tn, L), 0.0), ts = pow(max(dot(reflect(-L, tn), vec3(0.0, 0.0, 1.0)), 0.0), 40.0);
    // A cool mirror sky reflected in each, tinted by the colour.
    vec3 sky = mix(vec3(0.08, 0.09, 0.12), vec3(0.85, 0.9, 1.0), smoothstep(-0.4, 0.6, -reflect(vec3(0.0, 0.0, -1.0), tn).y));
    vec3 col = mix(sky, c, 0.35) * (0.35 + 0.75 * td) * (0.8 + 0.35 * hash(ce.yz + 2.0)) + ts;
    float edge = 1.0 - smoothstep(0.0, 0.035, ce.x);
    return vec4(mix(col, vec3(1.0), edge * 0.85) + spec * 0.5, 1.0);
  }
  if (id == 13) {
    // Bioluminescent: dark skin, glowing spots and lines that pulse slowly.
    vec3 skin = vec3(0.02, 0.04, 0.07) * (0.4 + 0.8 * diff);
    vec3 gc = mix(vec3(0.2, 1.0, 0.85), c, 0.35);
    vec2 q = uv * 14.0; vec2 sid = floor(q);
    vec2 f = fract(q) - 0.5 - (vec2(hash(sid), hash(sid + 1.0)) - 0.5) * 0.5;
    float spot = (1.0 - smoothstep(0.05, 0.18, length(f))) * step(0.55, hash(sid + 2.0));
    float ph = 0.5 + 0.5 * sin(uTime * 1.6 + hash(sid) * 6.28);
    float lines = smoothstep(0.44, 0.49, abs(fract(dep * 7.0 + uv.x * 0.3) - 0.5));
    vec3 col = skin + gc * (spot * (0.4 + 0.9 * ph) + lines * 0.3 * (0.5 + 0.5 * sin(uTime * 0.8 + uv.y * 6.0)));
    return vec4(col, 1.0);
  }
  if (id == 14) {
    // X-ray: see-through, the bone beneath glowing.
    float bone;
    if (uIsFace == 1) bone = smoothstep(0.4, 0.85, dot(texture2D(uSkull, uv).rgb, vec3(0.333)));
    else {
      float lx = (uv.x - 0.5) / 0.45, ly = -(uv.y - 0.45) / 0.45, ax = abs(lx);
      float s = fract((ly + 1.02 + 0.22 * ax * ax) / 0.26);
      float rib = (ly < -1.02 && ly > -3.4 && ax < 1.05) ? smoothstep(0.08, 0.18, s) * (1.0 - smoothstep(0.5, 0.6, s)) : 0.0;
      float spine = (ly < -0.6 ? 1.0 - smoothstep(0.06, 0.09, ax) : 0.0);
      float skull = ly > -0.6 ? smoothstep(0.75, 0.55, length(vec2(lx, ly) / vec2(0.85, 1.05))) : 0.0;
      bone = max(max(rib, spine), skull * 0.8);
    }
    vec3 col = vec3(0.04, 0.1, 0.22) + mix(vec3(0.6, 0.85, 1.0), c, 0.25) * (bone * 0.95 + fres * 0.5);
    float a = clamp(0.4 + bone * 0.55 + fres * 0.3, 0.0, 1.0);
    return vec4(col * a, a);
  }
  if (id == 15) {
    // Ink in water: plumes drifting, always settling back into your features.
    vec2 q = uv * 3.0;
    vec2 wv = vec2(fbm(q + vec2(0.0, uTime * 0.15)), fbm(q + vec2(5.2, -uTime * 0.12)));
    float dens = fbm(q * 1.6 + wv * 2.2 + vec2(0.0, -uTime * 0.25));
    float ink = smoothstep(0.32, 0.7, dens * 0.75 + (1.0 - diff) * 0.45 + 0.05);
    vec3 col = mix(c, vec3(1.0), 0.15) * (0.55 + 0.6 * dens);
    return vec4(col * ink, ink);
  }
  if (id == 16) {
    // Brushstrokes: thick dabs of paint laid along the form.
    float ang = atan(n.y, n.x) + 1.57 + noise(uv * 3.0) * 0.6;
    vec2 q = rot(uv, ang) * vec2(9.0, 30.0);
    q.x += hash(vec2(floor(q.y), 1.0)) * 2.0;
    vec2 bid = floor(q), f = fract(q);
    float lit = floor((0.2 + 0.85 * diff) * 4.0 + hash(bid) * 0.8) / 4.0;
    vec3 paint = c * (0.35 + 0.8 * lit) * (0.9 + 0.2 * hash(bid + 1.0));
    paint = mix(paint, paint.zxy, 0.1 * hash(bid + 2.0));
    float ridge = smoothstep(0.0, 0.15, f.y) * smoothstep(1.0, 0.85, f.y);
    return vec4(paint * (0.75 + 0.25 * ridge) + spec * 0.3 * ridge, 1.0);
  }
  return vec4(c * (0.3 + 0.8 * diff), 1.0);
}
`;

// The letters for Type, lightest to heaviest, drawn once.
let glyphs: HTMLCanvasElement | null = null;
export function glyphAtlas(): HTMLCanvasElement {
  if (glyphs) return glyphs;
  const chars = ' .,:-=+il1rtcoxeaszXYUOQ8%#MW@'.split('');
  const G = 48;
  const t = document.createElement('canvas');
  t.width = G;
  t.height = G;
  const tg = t.getContext('2d', { willReadFrequently: true })!;
  tg.font = `bold ${G * 0.85}px ui-monospace, Menlo, monospace`;
  tg.textAlign = 'center';
  tg.textBaseline = 'middle';
  // Order by how much ink each letter has, then take 16 evenly.
  const ink = chars.map((ch) => {
    tg.clearRect(0, 0, G, G);
    tg.fillStyle = '#fff';
    tg.fillText(ch, G / 2, G / 2);
    const d = tg.getImageData(0, 0, G, G).data;
    let s = 0;
    for (let k = 3; k < d.length; k += 4) s += d[k];
    return { ch, s };
  });
  ink.sort((a, b) => a.s - b.s);
  const pick = Array.from({ length: 16 }, (_, k) => ink[Math.round((k / 15) * (ink.length - 1))].ch);
  glyphs = document.createElement('canvas');
  glyphs.width = G * 16;
  glyphs.height = G;
  const g = glyphs.getContext('2d')!;
  g.font = tg.font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#fff';
  pick.forEach((ch, k) => g.fillText(ch, k * G + G / 2, G / 2));
  return glyphs;
}

export type StyleInputs = {
  col: [number, number, number];
  time: number;
  jaw: number;
  blink: number;
  smile: number;
  brow: number;
  video?: HTMLVideoElement;
  vid?: [number, number, number, number]; // screen → video pixels: (P - [0,1]) / [2,3]
  skull?: TexImageSource; // the Bone mask, for X-ray
};

// Per GL context: the three textures the styles read (camera, letters, skull).
const texs = new WeakMap<WebGL2RenderingContext, { t: WebGLTexture[]; glyph: boolean; skull: unknown }>();
export function styleUniforms(gl: WebGL2RenderingContext, prog: WebGLProgram, firstUnit: number, inp: StyleInputs, isFace: boolean) {
  let e = texs.get(gl);
  if (!e) {
    const t = [0, 1, 2].map(() => {
      const x = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, x);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
      return x;
    });
    e = { t, glyph: false, skull: null };
    texs.set(gl, e);
  }
  const u = (n: string) => gl.getUniformLocation(prog, n);
  gl.activeTexture(gl.TEXTURE0 + firstUnit);
  gl.bindTexture(gl.TEXTURE_2D, e.t[0]);
  if (inp.video && inp.video.videoWidth) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, inp.video);
    gl.uniform2f(u('uVidSize'), inp.video.videoWidth, inp.video.videoHeight);
  } else gl.uniform2f(u('uVidSize'), 1, 1);
  gl.uniform4fv(u('uVidMap'), inp.vid ?? [0, 0, 1, 1]);
  gl.activeTexture(gl.TEXTURE0 + firstUnit + 1);
  gl.bindTexture(gl.TEXTURE_2D, e.t[1]);
  if (!e.glyph) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, glyphAtlas());
    e.glyph = true;
  }
  gl.activeTexture(gl.TEXTURE0 + firstUnit + 2);
  gl.bindTexture(gl.TEXTURE_2D, e.t[2]);
  if (inp.skull && e.skull !== inp.skull) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, inp.skull);
    e.skull = inp.skull;
  }
  gl.uniform1i(u('uVid'), firstUnit);
  gl.uniform1i(u('uGlyph'), firstUnit + 1);
  gl.uniform1i(u('uSkull'), firstUnit + 2);
  gl.uniform3fv(u('uCol'), inp.col);
  gl.uniform1f(u('uTime'), inp.time);
  gl.uniform1f(u('uJaw'), inp.jaw);
  gl.uniform1f(u('uBlink'), inp.blink);
  gl.uniform1f(u('uSmile'), inp.smile);
  gl.uniform1f(u('uBrow'), inp.brow);
  gl.uniform1i(u('uIsFace'), isFace ? 1 : 0);
}

// --- The face, on the tracker's mesh -----------------------------------------------
const FVS = `attribute vec2 aPos; attribute vec2 aUv; attribute float aDep; attribute vec3 aN;
uniform vec2 uOrig, uSize;
varying vec2 vUv, vP; varying float vDep; varying vec3 vN;
void main(){
  vUv = aUv; vDep = aDep; vN = aN; vP = aPos;
  vec2 c = (aPos - uOrig) / uSize;
  gl_Position = vec4(c.x * 2.0 - 1.0, 1.0 - c.y * 2.0, 0.0, 1.0);
}`;
const FFS = `precision highp float;
varying vec2 vUv, vP; varying float vDep; varying vec3 vN;
uniform int uId; uniform float uS;
${STYLE_GLSL}
void main(){ gl_FragColor = look(uId, vUv, vDep, normalize(vN), vP, uS); }`;

let fgl: WebGL2RenderingContext | null | undefined;
let fc: HTMLCanvasElement;
let fprog: WebGLProgram;
const fbuf: Record<string, WebGLBuffer> = {};
const NV = FACE_UV.length / 2;
const posA = new Float32Array(NV * 2), depA = new Float32Array(NV), nA = new Float32Array(NV * 3);

function finit(): boolean {
  if (fgl !== undefined) return !!fgl;
  fc = document.createElement('canvas');
  fgl = fc.getContext('webgl2', { premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: true });
  if (!fgl) return false;
  const gl = fgl;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  try {
    fprog = gl.createProgram()!;
    gl.attachShader(fprog, sh(gl.VERTEX_SHADER, FVS));
    gl.attachShader(fprog, sh(gl.FRAGMENT_SHADER, FFS));
    gl.linkProgram(fprog);
    if (!gl.getProgramParameter(fprog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(fprog) ?? 'link');
  } catch (err) {
    console.warn('Face styles off:', err);
    fgl = null;
    return false;
  }
  for (const k of ['pos', 'uv', 'dep', 'n', 'idx']) fbuf[k] = gl.createBuffer()!;
  gl.bindBuffer(gl.ARRAY_BUFFER, fbuf.uv);
  gl.bufferData(gl.ARRAY_BUFFER, FACE_UV, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, fbuf.idx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, FACE_TRIS, gl.STATIC_DRAW);
  return true;
}

// pt(q): landmark q on screen; z(q): its depth (screen pixels, larger = farther).
// Draws the face into out (sized to its box) and returns the box.
export function renderFace(out: HTMLCanvasElement, id: string, pt: (q: number) => [number, number], z: (q: number) => number, S: number, inp: StyleInputs): { x: number; y: number; w: number; h: number } | null {
  const sid = STYLE_IDS[id];
  if (!sid || !finit() || !fgl) return null;
  const gl = fgl;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, zLo = 1e9, zHi = -1e9;
  for (let q = 0; q < NV; q++) {
    const [x, y] = pt(q);
    posA[q * 2] = x;
    posA[q * 2 + 1] = y;
    const d = z(q);
    depA[q] = d;
    x0 = Math.min(x0, x), x1 = Math.max(x1, x), y0 = Math.min(y0, y), y1 = Math.max(y1, y);
    zLo = Math.min(zLo, d), zHi = Math.max(zHi, d);
  }
  // Normals: each triangle's, turned toward you, summed at its corners.
  nA.fill(0);
  for (let t = 0; t < FACE_TRIS.length; t += 3) {
    const a = FACE_TRIS[t], b = FACE_TRIS[t + 1], c = FACE_TRIS[t + 2];
    const ax = posA[b * 2] - posA[a * 2], ay = posA[b * 2 + 1] - posA[a * 2 + 1], az = depA[b] - depA[a];
    const bx = posA[c * 2] - posA[a * 2], by = posA[c * 2 + 1] - posA[a * 2 + 1], bz = depA[c] - depA[a];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    if (nz > 0) (nx = -nx), (ny = -ny), (nz = -nz);
    for (const v of [a, b, c]) (nA[v * 3] += nx), (nA[v * 3 + 1] += ny), (nA[v * 3 + 2] -= nz);
  }
  for (let q = 0; q < NV; q++) {
    const l = Math.hypot(nA[q * 3], nA[q * 3 + 1], nA[q * 3 + 2]) || 1;
    nA[q * 3] /= l;
    nA[q * 3 + 1] /= l;
    nA[q * 3 + 2] /= l;
    depA[q] = zHi > zLo ? (zHi - depA[q]) / (zHi - zLo) : 0.5;
  }
  const pad = 2;
  x0 = Math.floor(x0 - pad);
  y0 = Math.floor(y0 - pad);
  const W = Math.max(1, Math.ceil(x1 - x0 + pad)), H = Math.max(1, Math.ceil(y1 - y0 + pad));
  const k = Math.min(1, 700 / Math.max(W, H));
  const RW = Math.max(1, Math.round(W * k)), RH = Math.max(1, Math.round(H * k));
  if (fc.width !== RW || fc.height !== RH) (fc.width = RW), (fc.height = RH);
  gl.viewport(0, 0, RW, RH);
  gl.useProgram(fprog);
  const attr = (name: string, buf: WebGLBuffer, data: Float32Array | null, size: number) => {
    const loc = gl.getAttribLocation(fprog, name);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  attr('aPos', fbuf.pos, posA, 2);
  attr('aUv', fbuf.uv, null, 2);
  attr('aDep', fbuf.dep, depA, 1);
  attr('aN', fbuf.n, nA, 3);
  gl.uniform2f(gl.getUniformLocation(fprog, 'uOrig'), x0, y0);
  gl.uniform2f(gl.getUniformLocation(fprog, 'uSize'), W, H);
  gl.uniform1i(gl.getUniformLocation(fprog, 'uId'), sid);
  gl.uniform1f(gl.getUniformLocation(fprog, 'uS'), S);
  styleUniforms(gl, fprog, 0, inp, true);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, fbuf.idx);
  gl.drawElements(gl.TRIANGLES, FACE_TRIS.length, gl.UNSIGNED_SHORT, 0);
  if (out.width !== RW || out.height !== RH) (out.width = RW), (out.height = RH);
  const g = out.getContext('2d')!;
  g.clearRect(0, 0, RW, RH);
  g.drawImage(fc, 0, 0);
  return { x: x0, y: y0, w: W, h: H };
}
