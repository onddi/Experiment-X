// Whole body in a style, for You (camera), Show Whole body. The camera's cut-out
// becomes a rounded form (its height grows from the edge in: two blurs of the
// silhouette), lit from the upper left, then drawn in the picked style: a
// mesh, contour lines or halftone dots over the whole body, inked cartoon and
// anime shading, or a material with its own detail (ribs for Bone, feathers,
// fur, glowing cracks, folds of cloth…). Returns false without WebGL 2.
import { STYLE_GLSL, STYLE_IDS, styleUniforms, type StyleInputs } from './facestyles.ts';

// The face's centre, length and up, in output pixels; bones: the body's
// limbs and torso from body tracking, as capsules (x1, y1, x2, y2, radius).
export type BodyFrame = { cx: number; cy: number; S: number; ux: number; uy: number; bones?: number[][] };

export const BODY_MODES: Record<string, number> = {
  shaded: 0, mesh: 1, lines: 2, dots: 3, cartoon: 4, anime: 5, shonen: 6,
  gold: 10, god: 11, skull: 12, lion: 13, eagle: 14, bull: 15, demon: 16, angel: 17, oni: 18, ghibli: 19, monk: 20, light: 21, dark: 22,
  ...Object.fromEntries(Object.entries(STYLE_IDS).map(([k, v]) => [k, 29 + v])),
};
// Styles that move on their own.
export const BODY_MOVING = ['demon', 'light', 'dark'];

const VS = `attribute vec2 a; void main(){ gl_Position = vec4(a, 0.0, 1.0); }`;
const FS = `precision highp float;
uniform sampler2D uSm, uBg, uTex, uSk;
uniform int uHasSk;
uniform vec2 uRes, uC, uUp;
uniform float uS, uK;
uniform int uMode, uHasTex;
${STYLE_GLSL}
// Cell edges (Voronoi): 0 on an edge, larger inside a cell.
float cells(vec2 p){
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(float(x), float(y));
    vec2 o = vec2(hash(i + g), hash(i + g + 17.0));
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
  }
  return d2 - d1;
}
float A(vec2 uv){ return texture2D(uSm, uv).a; }
// The body's height: from the silhouette's edge in, or, with body tracking,
// round over each limb and the torso (kept inside the silhouette).
float H(vec2 uv){
  float sil = 0.55 * texture2D(uBg, uv).a + 0.45 * texture2D(uSm, uv).a;
  if (uHasSk == 0) return sil;
  float sk = texture2D(uSk, uv).r * smoothstep(0.25, 0.6, texture2D(uSm, uv).a);
  return max(sil * 0.35, sk * 0.95 + sil * 0.1);
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 uv = p / uRes;
  float a = A(uv);
  float bg = texture2D(uBg, uv).a;
  float inside = smoothstep(0.42, 0.58, a);
  float glowOut = 0.0;
  bool halo = uMode == 21 || uMode == 22 || uMode == 13 || uMode == 15;
  if (inside < 0.003 && !halo) { gl_FragColor = vec4(0.0); return; }
  float h = H(uv);
  vec2 e = 1.5 / uRes;
  float hx = (H(uv + vec2(e.x, 0.0)) - H(uv - vec2(e.x, 0.0))) / 3.0;
  float hy = (H(uv + vec2(0.0, e.y)) - H(uv - vec2(0.0, e.y))) / 3.0;
  float K = uS * 0.9;
  vec3 n = normalize(vec3(-hx * K, -hy * K, 1.0));
  vec3 L = normalize(vec3(-0.5, -0.6, 0.65));
  // Body coordinates, in face lengths: x across, y up from the face's centre.
  vec2 d = p - uC;
  vec2 rt = vec2(-uUp.y, uUp.x);
  float lx = dot(d, rt) / uS, ly = dot(d, uUp) / uS;
  float px = 1.0 / uS; // one pixel, in face lengths
  // The silhouette's edge band, for outlines.
  float edge = smoothstep(0.2, 0.42, a) * (1.0 - smoothstep(0.5, 0.75, a));
  vec3 col = uCol;
  float alpha = inside;
  float diff = max(dot(n, L), 0.0);
  float spec = pow(max(dot(reflect(-L, n), vec3(0.0, 0.0, 1.0)), 0.0), 24.0);
  float fres = pow(1.0 - n.z, 2.0);

  if (uMode >= 30) {
    // The shared styles, at the face's scale over the whole body.
    vec4 lk = look(uMode - 29, vec2(lx * 0.45 + 0.5, 0.45 - ly * 0.45), h, n, p / uK, uS / uK);
    gl_FragColor = lk * inside;
    return;
  }
  if (uMode == 0) {
    col = uCol * (0.25 + 0.85 * diff) + spec * 0.2;
  } else if (uMode == 1) {
    // Mesh: a triangle lattice bent over the body's form.
    vec2 q = (vec2(lx, ly) + n.xy * vec2(1.0, -1.0) * (0.25 + 0.35 * h)) * 5.0;
    float f1 = q.y, f2 = q.y * 0.5 + q.x * 0.866, f3 = q.y * 0.5 - q.x * 0.866;
    float dl = min(min(0.5 - abs(fract(f1) - 0.5), 0.5 - abs(fract(f2) - 0.5)), 0.5 - abs(fract(f3) - 0.5));
    float wpx = 5.0 * px;
    float line = 1.0 - smoothstep(wpx * 1.0, wpx * 2.2, dl);
    col = uCol * (0.6 + 0.7 * diff);
    alpha = max(line * inside, edge);
  } else if (uMode == 2) {
    // Contour lines: the form's heights, like a map's.
    float v = h * 16.0;
    float g = max(16.0 * length(vec2(hx, hy)) / 1.5, 0.0005);
    float dd = min(fract(v), 1.0 - fract(v)) / g;
    float line = 1.0 - smoothstep(0.6, 1.6, dd);
    // Cross-sections across the body too, bent by its roundness.
    float cv = (ly + n.y * 0.25) * 9.0;
    float cd = min(fract(cv), 1.0 - fract(cv)) / (9.0 * px);
    float cross = (1.0 - smoothstep(0.5, 1.4, cd)) * 0.55;
    col = uCol * (0.55 + 0.6 * diff);
    alpha = max(max(line, cross) * inside, edge);
  } else if (uMode == 3) {
    // Halftone: dots as big as the shade is bright.
    vec2 q = vec2(lx + ly, ly - lx) * 0.7071 * 13.0;
    vec2 f = fract(q) - 0.5;
    float b = 0.15 + 0.85 * diff;
    float r = 0.48 * sqrt(b);
    float dot = 1.0 - smoothstep(r - 13.0 * px, r + 13.0 * px, length(f));
    col = uCol;
    alpha = max(dot * inside, edge * 0.8);
  } else if (uMode == 4 || uMode == 5 || uMode == 6) {
    // Inked: an outline, flat colour and a hard shadow.
    float ink = uMode == 5 ? 0.6 : 1.0;
    float lit = diff > 0.45 ? 1.0 : (uMode == 5 ? 0.72 : 0.58);
    col = uCol * lit;
    if (uMode == 5) col = mix(col, col * vec3(0.8, 0.85, 1.15), lit < 1.0 ? 0.6 : 0.0);
    if (diff > 0.93) col = mix(col, vec3(1.0), 0.6);
    if (uMode == 5) col += vec3(1.0) * smoothstep(0.55, 0.8, fres) * step(n.x, -0.1) * 0.6;
    if (uMode == 6 && lit < 1.0) {
      // Action anime: hatching in the shadow.
      float hatch = abs(fract((lx - ly) * 26.0) - 0.5);
      col *= mix(1.0, 0.35, 1.0 - smoothstep(0.1, 0.22, hatch));
    }
    float outline = smoothstep(0.15, 0.35, a) * (1.0 - smoothstep(0.55 - 0.08 * ink, 0.7, a));
    col = mix(col, uCol * 0.08, outline * ink);
    alpha = max(inside, outline);
  } else {
    // Materials. The base: the mask's own material, tiled at the face's scale.
    vec2 tuv = vec2(lx, -ly) / 1.6 + n.xy * 0.04;
    vec3 base = uHasTex == 1 ? texture2D(uTex, tuv).rgb : uCol;
    float rough = 1.0;
    if (uMode == 10) {
      // Gold: hammered metal reflecting a studio.
      vec3 nn = normalize(n + 0.12 * vec3(noise(vec2(lx, ly) * 30.0) - 0.5, noise(vec2(ly, lx) * 30.0) - 0.5, 0.0));
      vec3 r = reflect(vec3(0.0, 0.0, -1.0), nn);
      float sky = smoothstep(0.35, -0.55, r.y);
      vec3 env = mix(vec3(0.12, 0.07, 0.02), vec3(1.0, 0.95, 0.85), sky) + vec3(1.0, 0.9, 0.7) * smoothstep(0.1, 0.0, abs(r.y - 0.05)) * 0.5;
      col = env * vec3(1.0, 0.76, 0.33) + pow(max(dot(reflect(-L, nn), vec3(0.0, 0.0, 1.0)), 0.0), 40.0) * 0.8;
      rough = 0.0;
    } else if (uMode == 11) {
      // Marble: veined stone, a toga's folds across the body.
      float vein = abs(sin(lx * 6.0 + fbm(vec2(lx, ly) * 3.0) * 6.0 + ly * 2.0));
      base = mix(vec3(0.93, 0.91, 0.87), vec3(0.6, 0.58, 0.56), smoothstep(0.06, 0.0, vein) * 0.55);
      if (ly < -0.8) {
        float fold = sin((lx * 0.8 + ly * 0.6) * 20.0 + fbm(vec2(lx, ly) * 2.0) * 4.0);
        n = normalize(n + vec3(fold * 0.25 * 0.8, fold * 0.25 * 0.6, 0.0));
      }
      diff = (dot(n, L) + 0.35) / 1.35;
      col = base * (0.35 + 0.7 * max(diff, 0.0));
    } else if (uMode == 12) {
      // Bone: collarbones, a ribcage and the breastbone over the chest.
      col = base * (0.3 + 0.8 * diff);
      float ax = abs(lx);
      float clav = abs(ly + 0.92 - 0.12 * ax);
      if (ly < -1.02 && ly > -3.4 && ax < 1.05) {
        float s = fract((ly + 1.02 + 0.22 * ax * ax) / 0.26);
        float rib = smoothstep(0.08, 0.18, s) * (1.0 - smoothstep(0.5, 0.6, s));
        float stern = 1.0 - smoothstep(0.07, 0.1, ax);
        float bone = max(rib, stern);
        col = mix(vec3(0.04, 0.03, 0.03), col * (0.8 + 0.4 * rib), bone);
      }
      if (clav < 0.06 && ax > 0.08 && ax < 1.3) col = base * (0.6 + 0.6 * diff);
    } else if (uMode == 13 || uMode == 15) {
      // Fur: strands running down, a mane round the lion's neck, a ragged edge.
      float lion = uMode == 13 ? 1.0 : 0.0;
      float r = length(vec2(lx, ly + 0.1));
      float an = atan(ly + 0.1, lx);
      float mane = lion * smoothstep(1.5, 1.1, r) * smoothstep(0.5, 0.7, r);
      vec2 sp = mix(vec2(lx * 40.0, ly * 5.0), vec2(an * 30.0, r * 4.0), mane);
      float str = noise(sp + noise(sp * 0.3) * 2.0);
      base = mix(base, base * vec3(0.75, 0.45, 0.2) * 1.2, mane * 0.6);
      col = base * (0.3 + 0.8 * diff) * (0.65 + 0.6 * str);
      float fringe = smoothstep(0.22 + 0.35 * noise(vec2(an * (20.0 + 30.0 * lion), 0.0)), 0.5, a);
      alpha = max(inside, fringe * (0.6 + 0.4 * mane));
      col *= mix(0.6, 1.0, inside);
    } else if (uMode == 14) {
      // Feathers: overlapping rows, each one rounded, its edge pale.
      vec2 q = vec2(lx * 4.5, ly * 6.0);
      float row = floor(q.y);
      q.x += mod(row, 2.0) * 0.5;
      vec2 f = fract(q) - vec2(0.5, 1.0);
      float fd = length(f * vec2(1.0, 0.9));
      float tip = smoothstep(0.85, 1.0, fd);
      vec3 fe = mix(base, vec3(0.95, 0.9, 0.8), smoothstep(0.7, 0.95, fd) * 0.6);
      float shaft = 1.0 - smoothstep(0.0, 0.03, abs(f.x));
      fe *= 1.0 - shaft * 0.3;
      n = normalize(n + vec3(f.x * 0.6, f.y * -0.4, 0.0));
      diff = max(dot(n, L), 0.0);
      col = fe * (0.3 + 0.8 * diff) * (1.0 - tip * 0.6);
    } else if (uMode == 16) {
      // Demon: dark red hide split by cracks that glow and breathe.
      float c = cells(vec2(lx, ly) * 2.6);
      float glow = (1.0 - smoothstep(0.0, 0.08, c)) * (0.65 + 0.35 * sin(uTime * 2.0 + lx * 3.0));
      col = base * (0.25 + 0.75 * diff) + vec3(1.0, 0.45, 0.08) * glow * 1.4;
    } else if (uMode == 17) {
      // Angel: a white robe in long folds, a gold hem at the edge, softly lit.
      float fold = sin(lx * 14.0 + fbm(vec2(lx, ly) * 1.5) * 3.0);
      n = normalize(n + vec3(fold * 0.22, 0.0, 0.0));
      diff = (max(dot(n, L), 0.0) + 0.4) / 1.4;
      col = vec3(0.97, 0.95, 0.9) * (0.45 + 0.6 * diff);
      col = mix(col, vec3(0.95, 0.75, 0.3), smoothstep(0.62, 0.55, a) * inside);
      col += vec3(1.0, 0.95, 0.8) * fres * 0.25;
    } else if (uMode == 18) {
      // Oni: red, strongly muscled, with black ink stripes.
      n = normalize(vec3(n.xy * 1.6, n.z));
      diff = max(dot(n, L), 0.0);
      col = base * (0.25 + 0.85 * diff);
      float st = sin(lx * 9.0 + sin(ly * 3.0) * 2.2 + fbm(vec2(lx, ly) * 2.0) * 2.0);
      col = mix(col, vec3(0.05, 0.02, 0.02), smoothstep(0.82, 0.9, st) * step(ly, -0.9));
    } else if (uMode == 19) {
      // Storybook: soft cel shading, a brush outline and paper grain.
      float lit = diff > 0.4 ? 1.0 : 0.78;
      col = base * lit * (0.92 + 0.1 * fbm(vec2(lx, ly) * 20.0));
      float outline = smoothstep(0.2, 0.38, a) * (1.0 - smoothstep(0.5, 0.66, a)) * (0.6 + 0.4 * noise(vec2(lx, ly) * 8.0));
      col = mix(col, vec3(0.2, 0.15, 0.12), outline * 0.8);
      alpha = max(inside, outline);
    } else if (uMode == 20) {
      // Monk: a saffron robe with folds, a deep red sash over one shoulder.
      float fold = sin((lx * 0.5 - ly) * 16.0 + fbm(vec2(lx, ly) * 2.0) * 3.0);
      n = normalize(n + vec3(fold * 0.12, fold * 0.18, 0.0));
      diff = max(dot(n, L), 0.0);
      vec3 cloth = vec3(0.92, 0.52, 0.12);
      float sash = 1.0 - smoothstep(0.22, 0.26, abs(lx * 0.75 + ly * 0.66 + 1.25));
      cloth = mix(cloth, vec3(0.5, 0.08, 0.06), sash * step(ly, -0.8));
      col = cloth * (0.3 + 0.8 * diff) * (0.92 + 0.12 * noise(vec2(lx * 60.0, ly * 60.0)));
    } else if (uMode == 21) {
      // Glowing light: white-gold light flowing up through you, a bright rim and a halo.
      float flow = fbm(vec2(lx * 2.0, ly * 1.5 - uTime * 0.6));
      col = mix(vec3(1.0, 0.85, 0.55), vec3(1.0, 0.98, 0.92), flow) * (0.75 + 0.35 * diff) + vec3(1.0, 0.8, 0.4) * fres;
      glowOut = smoothstep(0.0, 0.6, bg) * 0.75;
      col = mix(vec3(1.0, 0.8, 0.45), col, inside);
      alpha = max(inside, glowOut * (1.0 - inside));
    } else if (uMode == 22) {
      // Glowing darkness: a void with stars, a violet rim and haze.
      vec2 g = vec2(lx, ly) * 16.0;
      vec2 gi = floor(g);
      float star = step(0.93, hash(gi)) * (1.0 - smoothstep(0.0, 0.18, length(fract(g) - 0.5))) * (0.5 + 0.5 * sin(uTime * 3.0 + hash(gi + 3.0) * 6.28));
      col = vec3(0.02, 0.01, 0.04) + vec3(0.55, 0.25, 1.0) * (fres * 1.2 + edge * 0.8) + vec3(0.8, 0.7, 1.0) * star;
      glowOut = smoothstep(0.0, 0.6, bg) * 0.6;
      col = mix(vec3(0.35, 0.12, 0.7), col, inside);
      alpha = max(inside, glowOut * (1.0 - inside));
    } else {
      col = base * (0.3 + 0.8 * diff);
    }
    if (rough > 0.0 && uMode != 21 && uMode != 22) col += spec * 0.15;
  }
  gl_FragColor = vec4(col * alpha, alpha);
}`;

let gl: WebGL2RenderingContext | null | undefined;
let glc: HTMLCanvasElement;
let prog: WebGLProgram;
const U: Record<string, WebGLUniformLocation | null> = {};
const tx: WebGLTexture[] = [];
let texFor: unknown = null;
const sm = document.createElement('canvas');
const bgc = document.createElement('canvas');
const skc = document.createElement('canvas');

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
    console.warn('Styled body off:', e);
    gl = null;
    return false;
  }
  gl.useProgram(prog);
  for (const k of ['uSm', 'uBg', 'uTex', 'uRes', 'uC', 'uUp', 'uS', 'uK', 'uMode', 'uHasTex', 'uSk', 'uHasSk']) U[k] = gl.getUniformLocation(prog, k);
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  for (let k = 0; k < 4; k++) {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    const wrap = k === 2 ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    tx.push(t);
  }
  return true;
}

// mask: the silhouette (white, any size, covering the output); out is drawn
// at the scale given (0.5 = half the output's pixels); fr in output pixels.
export function renderBody(out: HTMLCanvasElement, mask: HTMLCanvasElement, W: number, H: number, mode: string, inp: StyleInputs, fr: BodyFrame, tex?: TexImageSource): boolean {
  if (!init() || !gl) return false;
  const id = BODY_MODES[mode];
  if (id === undefined) return false;
  const k = Math.min(1, 900 / Math.max(W, H));
  const RW = Math.max(1, Math.round(W * k)), RH = Math.max(1, Math.round(H * k));
  const S = fr.S * k;
  // The two blurs: a small one for the edge, a wide one for the body's roundness.
  for (const [c, r] of [[sm, Math.max(1.5, S * 0.05)], [bgc, Math.max(4, S * 0.4)]] as const) {
    // The wide blur on a quarter-size copy, which is far cheaper.
    const q = c === bgc ? 0.25 : 1;
    c.width = Math.max(1, Math.round(RW * q));
    c.height = Math.max(1, Math.round(RH * q));
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    g.filter = `blur(${(r * q).toFixed(1)}px)`;
    g.drawImage(mask, 0, 0, c.width, c.height);
    g.filter = 'none';
  }
  if (glc.width !== RW || glc.height !== RH) (glc.width = RW), (glc.height = RH);
  gl.viewport(0, 0, RW, RH);
  gl.useProgram(prog);
  const up = (t: number, src: TexImageSource, unit: number) => {
    gl!.activeTexture(gl!.TEXTURE0 + unit);
    gl!.bindTexture(gl!.TEXTURE_2D, tx[t]);
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, src);
  };
  up(0, sm, 0);
  up(1, bgc, 1);
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, tx[2]);
  if (tex && texFor !== tex) {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tex);
    texFor = tex;
  }
  // The bones as rounded capsules: rings of rising height, the highest kept.
  const bones = fr.bones;
  if (bones && bones.length) {
    const q = 0.5;
    skc.width = Math.max(1, Math.round(RW * q));
    skc.height = Math.max(1, Math.round(RH * q));
    const g = skc.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, skc.width, skc.height);
    g.globalCompositeOperation = 'lighten';
    g.lineCap = 'round';
    const LV = 18;
    for (let i = 1; i <= LV; i++) {
      const hgt = i / LV;
      const f = Math.sqrt(1 - (hgt - 0.5 / LV) ** 2);
      const v = Math.round(hgt * 255);
      g.strokeStyle = `rgb(${v},${v},${v})`;
      for (const [x1, y1, x2, y2, r] of bones) {
        g.lineWidth = Math.max(1, 2 * r * k * q * f);
        g.beginPath();
        g.moveTo(x1 * k * q, y1 * k * q);
        g.lineTo(x2 * k * q + 0.01, y2 * k * q);
        g.stroke();
      }
    }
    g.globalCompositeOperation = 'source-over';
    g.filter = `blur(${Math.max(1.5, S * q * 0.08).toFixed(1)}px)`;
    g.drawImage(skc, 0, 0);
    g.filter = 'none';
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, tx[3]);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, skc);
  }
  gl.uniform1i(U.uSk, 6);
  gl.uniform1i(U.uHasSk, bones && bones.length ? 1 : 0);
  gl.uniform1i(U.uSm, 0);
  gl.uniform1i(U.uBg, 1);
  gl.uniform1i(U.uTex, 2);
  gl.uniform1i(U.uHasTex, tex ? 1 : 0);
  gl.uniform2f(U.uRes, RW, RH);
  gl.uniform2f(U.uC, fr.cx * k, fr.cy * k);
  gl.uniform2f(U.uUp, fr.ux, fr.uy);
  gl.uniform1f(U.uS, S);
  gl.uniform1f(U.uK, k);
  gl.uniform1i(U.uMode, id);
  styleUniforms(gl, prog, 3, inp, false);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  out.width = RW;
  out.height = RH;
  const g = out.getContext('2d')!;
  g.clearRect(0, 0, RW, RH);
  g.drawImage(glc, 0, 0);
  return true;
}
