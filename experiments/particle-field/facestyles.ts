// Sixteen procedural styles for You (camera), drawn on the GPU: on the face
// (the tracker's 3D mesh, so they follow its shape and your expressions) and
// on the whole body (body3d.ts), from one shared shader function.
import { FACE_UV, FACE_TRIS } from './facemesh.ts';

export const STYLE_IDS: Record<string, number> = {
  kintsugi: 1, glass: 2, engrave: 3, wood: 4, stitch: 5, mosaic: 6, holo: 7, glitch: 8,
  type: 9, moire: 10, circuit: 11, mirror: 12, biolum: 13, xray: 14, ink: 15, brush: 16,
};
// Styles that move on their own (or show the live camera), so they redraw as time passes.
export const STYLE_MOVING = ['holo', 'glitch', 'circuit', 'mirror', 'biolum', 'ink'];
// Styles that read the camera picture.
export const STYLE_VIDEO = ['glitch', 'mirror'];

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
vec4 look(int id, vec2 uv, float dep, vec3 n, vec2 P, float S){
  vec3 L = normalize(vec3(-0.5, -0.6, 0.65));
  float diff = max(dot(n, L), 0.0);
  float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 30.0);
  float fres = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.0);
  vec3 c = uCol;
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
    // Glitch: your camera in bands that jump sideways and split, more when you talk.
    float t = floor(uTime * 9.0);
    float band = floor(uv.y * 22.0);
    float on = step(0.6 - 0.4 * uJaw, hash(vec2(band, t)));
    float dx = (hash(vec2(band, t + 1.0)) - 0.5) * (0.12 + 0.45 * uJaw) * on * S;
    vec2 q = P + vec2(dx, 0.0);
    float sp = 3.0 + 12.0 * uJaw + 6.0 * on;
    vec3 col = vec3(vid(q + vec2(sp, 0.0)).r, vid(q).g, vid(q - vec2(sp, 0.0)).b);
    col = mix(col, c * dot(col, vec3(0.33)), 0.25);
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
    // Broken mirror: shards, each showing your camera from a little off.
    vec3 ce = cellsId(uv * 3.5);
    vec2 off = (vec2(hash(ce.yz), hash(ce.yz + 5.0)) - 0.5) * 0.18 * S;
    vec3 col = mix(vid(P + off) * (0.8 + 0.35 * hash(ce.yz + 2.0)), c, 0.12);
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
