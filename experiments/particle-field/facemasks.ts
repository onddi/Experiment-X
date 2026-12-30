// Face masks: textures painted in the face mesh's layout (see facemesh.ts),
// wrapped onto the tracked face by the Skin face style. Each is painted once,
// procedurally, the first time it's used.
import { FACE_UV } from './facemesh.ts';

export type MaskKind = 'demon' | 'angel' | 'skull' | 'gold' | 'lion' | 'eagle' | 'bull' | 'god' | 'oni' | 'ghibli' | 'monk' | 'light' | 'dark';
const SIZE = 512;
const made = new Map<MaskKind, HTMLCanvasElement>();

export function faceMask(kind: MaskKind): HTMLCanvasElement {
  let c = made.get(kind);
  if (!c) made.set(kind, (c = paint(kind)));
  return c;
}

// A landmark's place on the texture, in pixels.
const P = (k: number): [number, number] => [FACE_UV[k * 2] * SIZE, FACE_UV[k * 2 + 1] * SIZE];
const mid = (a: number, b: number): [number, number] => {
  const [x1, y1] = P(a), [x2, y2] = P(b);
  return [(x1 + x2) / 2, (y1 + y2) / 2];
};

// A small seeded random, so a mask looks the same every time.
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// Soft blotches of colour over the whole texture, for skin or stone.
function mottle(g: CanvasRenderingContext2D, r: () => number, cols: string[], n: number, size: [number, number], alpha: number) {
  for (let k = 0; k < n; k++) {
    const x = r() * SIZE, y = r() * SIZE, rad = size[0] + r() * (size[1] - size[0]);
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, cols[k % cols.length]);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = alpha;
    g.fillStyle = gr;
    g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.globalAlpha = 1;
}

// Branching cracks from a point: veins, fractures, gold seams.
function cracks(g: CanvasRenderingContext2D, r: () => number, x: number, y: number, ang: number, len: number, w: number, depth: number) {
  let a = ang;
  let px = x, py = y;
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(px, py);
  const steps = 6 + Math.floor(r() * 6);
  for (let k = 0; k < steps; k++) {
    a += (r() - 0.5) * 0.9;
    px += Math.cos(a) * (len / steps);
    py += Math.sin(a) * (len / steps);
    g.lineTo(px, py);
    if (depth > 0 && r() < 0.25) cracks(g, r, px, py, a + (r() < 0.5 ? -0.8 : 0.8), len * 0.5, w * 0.6, depth - 1);
  }
  g.stroke();
}

// A closed shape through landmarks.
function shape(g: CanvasRenderingContext2D, idx: number[]) {
  g.beginPath();
  idx.forEach((k, i) => (i ? g.lineTo(...P(k)) : g.moveTo(...P(k))));
  g.closePath();
}
const EYE_R = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const EYE_L = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const BROW_R = [70, 63, 105, 66, 107, 55, 65, 52, 53, 46];
const BROW_L = [300, 293, 334, 296, 336, 285, 295, 282, 283, 276];

function glowAt(g: CanvasRenderingContext2D, [x, y]: [number, number], r: number, inner: string, outer: string) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, inner);
  gr.addColorStop(0.35, outer);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}


// Short strokes of fur or hair, each leaning the way dir() says at its spot.
function fur(g: CanvasRenderingContext2D, r: () => number, n: number, cols: string[], len: number, w: number, dir: (x: number, y: number) => number) {
  g.lineWidth = w;
  for (let k = 0; k < n; k++) {
    const x = r() * SIZE, y = r() * SIZE;
    const a = dir(x, y) + (r() - 0.5) * 0.5;
    const l = len * (0.5 + r());
    g.strokeStyle = cols[Math.floor(r() * cols.length)];
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + (r() - 0.5) * 3, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
  }
}
// Away from the face's centre line and down: the way fur lies.
const furDir = (x: number) => Math.atan2(0.9, (x - SIZE / 2) / SIZE * 2.2);
// Feathers: rows of small scalloped arcs, overlapping downwards.
function feathers(g: CanvasRenderingContext2D, r: () => number, cols: string[], sz: number) {
  for (let y = 0; y < SIZE + sz; y += sz * 0.55)
    for (let x = ((y / (sz * 0.55)) % 2) * sz * 0.5 - sz; x < SIZE + sz; x += sz) {
      g.fillStyle = cols[Math.floor(r() * cols.length)];
      g.strokeStyle = 'rgba(0,0,0,0.12)';
      g.lineWidth = 1;
      g.beginPath();
      g.arc(x, y, sz * 0.55, 0.15 * Math.PI, 0.85 * Math.PI);
      g.closePath();
      g.fill();
      g.stroke();
    }
}

function paint(kind: MaskKind): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  const r = rng({ demon: 7, angel: 11, skull: 13, gold: 17, lion: 19, eagle: 23, bull: 29, god: 31, oni: 37, ghibli: 41, monk: 43, light: 47, dark: 53 }[kind]);
  const eyeR = mid(33, 133), eyeL = mid(263, 362);
  const S = SIZE;
  g.lineCap = g.lineJoin = 'round';
  if (kind === 'demon') {
    // Red skin, darker toward the edges, mottled.
    const base = g.createRadialGradient(S / 2, S * 0.5, S * 0.05, S / 2, S * 0.5, S * 0.6);
    base.addColorStop(0, '#b3261e');
    base.addColorStop(0.6, '#7a120e');
    base.addColorStop(1, '#2a0504');
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    mottle(g, r, ['#d8402a', '#4a0906', '#9c1a12'], 160, [6, 30], 0.35);
    // Veins and cracks, dark with a hot core.
    for (let k = 0; k < 14; k++) {
      const x = r() * S, y = S * 0.15 + r() * S * 0.75;
      g.strokeStyle = 'rgba(20,0,0,0.7)';
      cracks(g, r, x, y, r() * Math.PI * 2, 60 + r() * 80, 3, 2);
    }
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 6; k++) {
      g.strokeStyle = 'rgba(255,120,20,0.55)';
      cracks(g, r, S * (0.25 + r() * 0.5), S * (0.12 + r() * 0.15), Math.PI / 2 + (r() - 0.5), 50 + r() * 40, 1.2, 1);
    }
    g.globalCompositeOperation = 'source-over';
    // Forehead ridges.
    g.strokeStyle = 'rgba(30,0,0,0.6)';
    g.lineWidth = 4;
    for (let k = 0; k < 4; k++) {
      g.beginPath();
      g.moveTo(S * 0.3, S * (0.16 + k * 0.035));
      g.quadraticCurveTo(S * 0.5, S * (0.21 + k * 0.035), S * 0.7, S * (0.16 + k * 0.035));
      g.stroke();
    }
    // Sunken black eye sockets with burning eyes.
    for (const [eye, e] of [[EYE_R, eyeR], [EYE_L, eyeL]] as const) {
      g.fillStyle = 'rgba(10,0,0,0.85)';
      g.beginPath();
      g.ellipse(e[0], e[1], S * 0.1, S * 0.06, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#000';
      shape(g, [...eye]);
      g.fill();
      g.globalCompositeOperation = 'lighter';
      glowAt(g, e, S * 0.06, 'rgba(255,240,120,1)', 'rgba(255,90,0,0.8)');
      g.globalCompositeOperation = 'source-over';
    }
    // Heavy black brows sweeping up and out.
    g.fillStyle = '#120000';
    for (const [brow, side] of [[BROW_R, -1], [BROW_L, 1]] as const) {
      g.save();
      shape(g, [...brow]);
      g.fill();
      g.restore();
      const [ix, iy] = P(brow[4]);
      const [ox, oy] = P(brow[0]);
      g.beginPath();
      g.moveTo(ix, iy + 6);
      g.lineTo(ox + side * 18, oy - 26);
      g.lineTo(ox, oy + 6);
      g.closePath();
      g.fill();
    }
    // Dark nostrils and a black-lipped mouth with fangs.
    g.fillStyle = '#100000';
    for (const k of [98, 327]) {
      const [x, y] = P(k);
      g.beginPath();
      g.ellipse(x, y, 8, 5, 0, 0, Math.PI * 2);
      g.fill();
    }
    shape(g, LIPS);
    g.fill();
    g.fillStyle = '#f2e6d0';
    for (const k of [40, 270]) {
      const [x, y] = P(k);
      g.beginPath();
      g.moveTo(x - 5, y + 2);
      g.lineTo(x + 5, y + 2);
      g.lineTo(x, y + 26);
      g.closePath();
      g.fill();
    }
  } else if (kind === 'angel') {
    // Pale porcelain, softly warm in the middle.
    const base = g.createRadialGradient(S / 2, S * 0.48, S * 0.05, S / 2, S * 0.5, S * 0.62);
    base.addColorStop(0, '#fbf6ef');
    base.addColorStop(0.7, '#e9e1d6');
    base.addColorStop(1, '#bdb3a7');
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    mottle(g, r, ['#ffffff', '#efe3d8', '#f3d9d4'], 120, [10, 40], 0.25);
    // Blush.
    for (const k of [50, 280]) glowAt(g, P(k), S * 0.09, 'rgba(240,160,170,0.35)', 'rgba(240,160,170,0.15)');
    // Gold seams (mended cracks) and filigree curls on the brow and cheeks.
    g.strokeStyle = '#c9a23a';
    for (let k = 0; k < 5; k++) cracks(g, r, S * (0.2 + r() * 0.6), S * (0.15 + r() * 0.7), r() * Math.PI * 2, 70 + r() * 60, 2.2, 1);
    g.lineWidth = 2.5;
    const curl = (x: number, y: number, s: number, dir: number) => {
      g.beginPath();
      for (let t = 0; t < 4 * Math.PI; t += 0.15) {
        const rr = s * (1 - t / (4 * Math.PI));
        const px = x + Math.cos(t * dir) * rr, py = y + Math.sin(t * dir) * rr;
        t ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.stroke();
    };
    curl(S * 0.42, S * 0.17, 18, 1);
    curl(S * 0.58, S * 0.17, 18, -1);
    curl(S * 0.5, S * 0.12, 12, 1);
    g.beginPath();
    g.moveTo(S * 0.3, S * 0.2);
    g.quadraticCurveTo(S * 0.5, S * 0.26, S * 0.7, S * 0.2);
    g.stroke();
    for (const [k, d] of [[117, 1], [346, -1]] as const) curl(...P(k), 14, d);
    // Gold-leaf lids round soft blue eyes.
    for (const [eye, e] of [[EYE_R, eyeR], [EYE_L, eyeL]] as const) {
      glowAt(g, e, S * 0.08, 'rgba(230,190,90,0.7)', 'rgba(230,190,90,0.35)');
      g.fillStyle = '#f7f3ee';
      shape(g, [...eye]);
      g.fill();
      g.fillStyle = '#6f9fd8';
      g.beginPath();
      g.arc(e[0], e[1], 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#1b2a40';
      g.beginPath();
      g.arc(e[0], e[1], 4, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#8a6a1c';
      g.lineWidth = 2;
      shape(g, [...eye]);
      g.stroke();
    }
    // Fine pale-gold brows and rose lips.
    g.fillStyle = 'rgba(190,150,70,0.8)';
    for (const brow of [BROW_R, BROW_L]) {
      shape(g, brow);
      g.fill();
    }
    g.fillStyle = '#d98c95';
    shape(g, LIPS);
    g.fill();
  } else if (kind === 'skull') {
    // Bone, yellowed and stained.
    g.fillStyle = '#e6dcc4';
    g.fillRect(0, 0, S, S);
    mottle(g, r, ['#c9b98f', '#f4eedc', '#a8987a'], 200, [6, 30], 0.35);
    g.strokeStyle = 'rgba(70,55,35,0.6)';
    for (let k = 0; k < 8; k++) cracks(g, r, S * (0.25 + r() * 0.5), S * (0.1 + r() * 0.2), Math.PI / 2 + (r() - 0.5) * 2, 60 + r() * 60, 1.6, 2);
    // Cheekbone hollows.
    for (const k of [187, 411]) glowAt(g, P(k), S * 0.12, 'rgba(60,45,30,0.55)', 'rgba(60,45,30,0.3)');
    // Deep round sockets.
    for (const e of [eyeR, eyeL]) {
      const gr = g.createRadialGradient(e[0], e[1] + 4, 4, e[0], e[1] + 4, S * 0.1);
      gr.addColorStop(0, '#000');
      gr.addColorStop(0.7, '#0b0806');
      gr.addColorStop(1, 'rgba(40,30,20,0)');
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(e[0], e[1] + 4, S * 0.1, S * 0.085, 0, 0, Math.PI * 2);
      g.fill();
    }
    // The nose cavity.
    const [nx, ny] = P(4);
    g.fillStyle = '#0b0806';
    g.beginPath();
    g.moveTo(nx, ny - 14);
    g.quadraticCurveTo(nx - 22, ny + 22, nx - 4, ny + 26);
    g.lineTo(nx, ny + 20);
    g.lineTo(nx + 4, ny + 26);
    g.quadraticCurveTo(nx + 22, ny + 22, nx, ny - 14);
    g.fill();
    // Teeth across the mouth.
    const [lx, ly] = P(61), [rx] = P(291);
    const [, ty] = P(0), [, by] = P(17);
    g.fillStyle = '#1a140e';
    g.fillRect(lx - 6, ty - 4, rx - lx + 12, by - ty + 8);
    const n = 10;
    for (let k = 0; k < n; k++) {
      const x0 = lx + ((rx - lx) * k) / n, x1 = lx + ((rx - lx) * (k + 1)) / n;
      g.fillStyle = k % 2 ? '#efe6cf' : '#e2d6b8';
      g.beginPath();
      g.roundRect(x0 + 1, ty - 2, x1 - x0 - 2, (ly - ty) + 1, 3);
      g.roundRect(x0 + 1, ly + 1, x1 - x0 - 2, by - ly + 1, 3);
      g.fill();
    }
  } else if (kind === 'lion') {
    // Tawny fur, darker at the edges, lying out and down from the nose.
    const base = g.createRadialGradient(S / 2, S * 0.55, S * 0.05, S / 2, S * 0.5, S * 0.6);
    base.addColorStop(0, '#e2b56a');
    base.addColorStop(0.65, '#c08a3e');
    base.addColorStop(1, '#6e4518');
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    fur(g, r, 2600, ['rgba(120,75,25,0.5)', 'rgba(245,205,140,0.45)', 'rgba(90,55,15,0.4)'], 12, 1.4, furDir);
    // A pale muzzle and chin.
    for (const k of [205, 425, 18]) glowAt(g, P(k), S * 0.12, 'rgba(250,235,205,0.95)', 'rgba(245,225,190,0.6)');
    fur(g, r, 500, ['rgba(255,245,225,0.5)', 'rgba(200,170,120,0.35)'], 7, 1, furDir);
    // Whisker spots.
    g.fillStyle = 'rgba(60,35,15,0.8)';
    for (const k of [205, 425])
      for (let i = 0; i < 9; i++) {
        const [x, y] = P(k);
        g.beginPath();
        g.arc(x + (r() - 0.5) * 40, y + (r() - 0.3) * 26, 1.8, 0, Math.PI * 2);
        g.fill();
      }
    // Dark tear lines from the inner corners of the eyes.
    g.strokeStyle = 'rgba(70,40,15,0.75)';
    g.lineWidth = 5;
    for (const [e, n] of [[133, 98], [362, 327]] as const) {
      const [x1, y1] = P(e), [x2, y2] = P(n);
      g.beginPath();
      g.moveTo(x1, y1);
      g.quadraticCurveTo(x1 + (x2 - x1) * 0.2, (y1 + y2) / 2, x2, y2 - 6);
      g.stroke();
    }
    // A broad feline nose and a black lip line.
    const [nx, ny] = P(4);
    g.fillStyle = '#2a1a12';
    g.beginPath();
    g.moveTo(nx - 30, ny - 8);
    g.quadraticCurveTo(nx, ny - 18, nx + 30, ny - 8);
    g.quadraticCurveTo(nx + 24, ny + 14, nx, ny + 22);
    g.quadraticCurveTo(nx - 24, ny + 14, nx - 30, ny - 8);
    g.fill();
    g.strokeStyle = '#2a1a12';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(nx, ny + 22);
    g.lineTo(...P(0));
    g.stroke();
    shape(g, LIPS);
    g.fillStyle = '#3a2416';
    g.fill();
    // Amber eyes in dark rims, brows as raised fur.
    for (const [eye, e] of [[EYE_R, eyeR], [EYE_L, eyeL]] as const) {
      g.fillStyle = '#d99a1c';
      shape(g, [...eye]);
      g.fill();
      glowAt(g, e, 14, 'rgba(255,220,90,0.9)', 'rgba(220,140,20,0.4)');
      g.fillStyle = '#111';
      g.beginPath();
      g.ellipse(e[0], e[1], 4, 7, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#1a0f08';
      g.lineWidth = 4;
      shape(g, [...eye]);
      g.stroke();
    }
    fur(g, r, 300, ['rgba(80,50,20,0.55)'], 10, 2, () => -Math.PI / 2);
  } else if (kind === 'eagle') {
    // White head feathers, a little grey and gold toward the edges.
    g.fillStyle = '#f4f1ea';
    g.fillRect(0, 0, S, S);
    feathers(g, r, ['#ffffff', '#f2eee6', '#e6e0d4', '#ebe5da'], 22);
    const edge = g.createRadialGradient(S / 2, S * 0.5, S * 0.3, S / 2, S * 0.5, S * 0.62);
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(120,100,70,0.5)');
    g.fillStyle = edge;
    g.fillRect(0, 0, S, S);
    // Fierce yellow eyes under a heavy brow ridge.
    for (const [eye, e, side] of [[EYE_R, eyeR, -1], [EYE_L, eyeL, 1]] as const) {
      g.fillStyle = 'rgba(90,80,60,0.55)';
      g.beginPath();
      g.moveTo(e[0] - side * 45, e[1] - 6);
      g.quadraticCurveTo(e[0], e[1] - 40, e[0] + side * 55, e[1] - 22);
      g.lineTo(e[0] + side * 50, e[1] - 12);
      g.quadraticCurveTo(e[0], e[1] - 26, e[0] - side * 45, e[1] - 6);
      g.fill();
      g.fillStyle = '#f2c230';
      shape(g, [...eye]);
      g.fill();
      g.fillStyle = '#111';
      g.beginPath();
      g.arc(e[0], e[1], 6, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#2b2416';
      g.lineWidth = 3;
      shape(g, [...eye]);
      g.stroke();
    }
    // A yellow cere at the base of the beak (the beak itself stands out from the face).
    glowAt(g, P(6), 40, 'rgba(240,190,40,0.9)', 'rgba(240,190,40,0.5)');
  } else if (kind === 'bull') {
    // Dark brown hide with a white blaze down the forehead.
    g.fillStyle = '#3b2418';
    g.fillRect(0, 0, S, S);
    fur(g, r, 2600, ['rgba(20,10,5,0.5)', 'rgba(110,70,45,0.45)', 'rgba(70,40,25,0.5)'], 11, 1.5, furDir);
    g.fillStyle = 'rgba(240,232,220,0.95)';
    g.beginPath();
    g.moveTo(S * 0.44, S * 0.05);
    g.quadraticCurveTo(S * 0.5, S * 0.02, S * 0.56, S * 0.05);
    g.quadraticCurveTo(S * 0.53, S * 0.3, S * 0.52, S * 0.45);
    g.lineTo(S * 0.48, S * 0.45);
    g.quadraticCurveTo(S * 0.47, S * 0.3, S * 0.44, S * 0.05);
    g.fill();
    fur(g, r, 200, ['rgba(255,255,255,0.4)', 'rgba(180,170,160,0.4)'], 8, 1, () => Math.PI / 2);
    // A broad pale muzzle with big nostrils.
    const [nx, ny] = P(2);
    const mz = g.createRadialGradient(nx, ny + 30, 10, nx, ny + 30, S * 0.2);
    mz.addColorStop(0, '#a88e86');
    mz.addColorStop(0.6, '#8a6f66');
    mz.addColorStop(1, 'rgba(60,40,30,0)');
    g.fillStyle = mz;
    g.beginPath();
    g.ellipse(nx, ny + 28, S * 0.2, S * 0.15, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1a0e0a';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(nx + side * 26, ny + 2, 13, 8, side * 0.5, 0, Math.PI * 2);
      g.fill();
    }
    shape(g, LIPS);
    g.fillStyle = '#2a1712';
    g.fill();
    // Dark, wide-set eyes with a glint.
    for (const [eye, e] of [[EYE_R, eyeR], [EYE_L, eyeL]] as const) {
      glowAt(g, e, 30, 'rgba(10,5,3,0.9)', 'rgba(10,5,3,0.5)');
      g.fillStyle = '#0c0604';
      shape(g, [...eye]);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.beginPath();
      g.arc(e[0] + 4, e[1] - 3, 2.5, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'god') {
    // White marble with grey veins.
    const base = g.createRadialGradient(S / 2, S * 0.45, S * 0.05, S / 2, S * 0.5, S * 0.62);
    base.addColorStop(0, '#f6f3ee');
    base.addColorStop(1, '#cfc9c0');
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    mottle(g, r, ['#ffffff', '#ddd6cc', '#e8e3dc'], 160, [10, 40], 0.3);
    g.strokeStyle = 'rgba(120,115,110,0.35)';
    for (let k = 0; k < 10; k++) cracks(g, r, r() * S, r() * S, r() * Math.PI * 2, 120 + r() * 120, 1.2, 2);
    // Carved curls along the hairline and a full curled beard and moustache.
    const curl = (x: number, y: number, rad: number) => {
      const gr = g.createRadialGradient(x - rad * 0.3, y - rad * 0.3, 1, x, y, rad);
      gr.addColorStop(0, '#fbf9f5');
      gr.addColorStop(0.7, '#d9d2c7');
      gr.addColorStop(1, '#a59d92');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, rad, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(110,100,90,0.6)';
      g.lineWidth = 1.5;
      g.beginPath();
      for (let t = 0; t < 3 * Math.PI; t += 0.2) {
        const rr = rad * 0.8 * (1 - t / (3 * Math.PI));
        const px = x + Math.cos(t) * rr, py = y + Math.sin(t) * rr;
        t ? g.lineTo(px, py) : g.moveTo(px, py);
      }
      g.stroke();
    };
    for (let k = 0; k < 16; k++) curl(S * (0.12 + (k / 15) * 0.76), S * (0.1 + Math.abs(k - 7.5) * 0.012 + r() * 0.02), 14 + r() * 6);
    const [, mouthY] = P(13);
    for (let row = 0; row < 5; row++)
      for (let k = 0; k < 9 - row; k++) {
        const x = S * (0.5 + (k - (8 - row) / 2) * (0.075 - row * 0.004));
        const y = mouthY + 22 + row * 22 + (r() - 0.5) * 6;
        curl(x, y, 13 - row);
      }
    for (const side of [-1, 1]) for (let k = 0; k < 4; k++) curl(S * 0.5 + side * (18 + k * 16), mouthY - 12 + k * 6, 10);
    // Blank marble eyes, deep-set; a strong brow.
    for (const [eye, e] of [[EYE_R, eyeR], [EYE_L, eyeL]] as const) {
      glowAt(g, [e[0], e[1] - 6], 42, 'rgba(120,110,100,0.35)', 'rgba(120,110,100,0.2)');
      g.fillStyle = '#efebe4';
      shape(g, [...eye]);
      g.fill();
      g.strokeStyle = 'rgba(90,85,80,0.7)';
      g.lineWidth = 2;
      shape(g, [...eye]);
      g.stroke();
    }
    g.fillStyle = 'rgba(150,140,130,0.5)';
    for (const brow of [BROW_R, BROW_L]) {
      shape(g, brow);
      g.fill();
    }
    g.fillStyle = '#d6cdc2';
    shape(g, LIPS);
    g.fill();
  } else if (kind === 'oni') {
    // Red lacquer: deep red, glossy, with dark grooves.
    const base = g.createRadialGradient(S / 2, S * 0.45, S * 0.05, S / 2, S * 0.5, S * 0.62);
    base.addColorStop(0, '#d0281c');
    base.addColorStop(0.7, '#9c140c');
    base.addColorStop(1, '#4a0604');
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    mottle(g, r, ['#e0402a', '#7a0c06'], 90, [10, 40], 0.25);
    // Furrows on the brow and cheeks, dark with a gold edge.
    const groove = (pts: [number, number][], w: number) => {
      for (const [col, lw] of [['rgba(40,0,0,0.75)', w], ['rgba(230,180,60,0.6)', w * 0.3]] as const) {
        g.strokeStyle = col;
        g.lineWidth = lw;
        g.beginPath();
        g.moveTo(...pts[0]);
        for (let k = 1; k < pts.length - 1; k++) g.quadraticCurveTo(pts[k][0], pts[k][1], (pts[k][0] + pts[k + 1][0]) / 2, (pts[k][1] + pts[k + 1][1]) / 2);
        g.lineTo(...pts[pts.length - 1]);
        g.stroke();
      }
    };
    for (let k = 0; k < 3; k++) groove([[S * 0.3, S * (0.15 + k * 0.04)], [S * 0.42, S * (0.12 + k * 0.04)], [S * 0.5, S * (0.17 + k * 0.04)], [S * 0.58, S * (0.12 + k * 0.04)], [S * 0.7, S * (0.15 + k * 0.04)]], 6);
    for (const side of [-1, 1]) {
      groove([[S * (0.5 + side * 0.14), S * 0.5], [S * (0.5 + side * 0.22), S * 0.6], [S * (0.5 + side * 0.2), S * 0.74]], 7);
      groove([[S * (0.5 + side * 0.3), S * 0.45], [S * (0.5 + side * 0.36), S * 0.55]], 5);
    }
    // Bulging gold eyes with black pupils, rimmed in black.
    for (const [eye, e] of [[EYE_R, eyeR], [EYE_L, eyeL]] as const) {
      g.fillStyle = '#1a0000';
      g.beginPath();
      g.ellipse(e[0], e[1], S * 0.085, S * 0.06, 0, 0, Math.PI * 2);
      g.fill();
      const gr = g.createRadialGradient(e[0] - 6, e[1] - 6, 2, e[0], e[1], S * 0.07);
      gr.addColorStop(0, '#fff2a0');
      gr.addColorStop(0.5, '#e8b020');
      gr.addColorStop(1, '#8a5a08');
      g.fillStyle = gr;
      g.beginPath();
      g.ellipse(e[0], e[1], S * 0.07, S * 0.048, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#000';
      g.beginPath();
      g.arc(e[0], e[1], S * 0.02, 0, Math.PI * 2);
      g.fill();
      void eye;
    }
    // Wild black brows.
    g.fillStyle = '#0a0000';
    for (const [brow, side] of [[BROW_R, -1], [BROW_L, 1]] as const) {
      shape(g, [...brow]);
      g.fill();
      const [ix, iy] = P(brow[4]), [ox, oy] = P(brow[0]);
      for (let k = 0; k < 7; k++) {
        const t = k / 6;
        const x = ix + (ox - ix) * t, y = iy + (oy - iy) * t;
        g.beginPath();
        g.moveTo(x - 6, y + 4);
        g.lineTo(x + side * 10, y - 22 - r() * 12);
        g.lineTo(x + 6, y + 4);
        g.fill();
      }
    }
    // A broad flared nose.
    const [nx, ny] = P(4);
    g.fillStyle = 'rgba(60,0,0,0.6)';
    g.beginPath();
    g.ellipse(nx, ny + 4, S * 0.1, S * 0.05, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#0a0000';
    for (const side of [-1, 1]) {
      g.beginPath();
      g.ellipse(nx + side * S * 0.045, ny + 10, 12, 8, side * 0.4, 0, Math.PI * 2);
      g.fill();
    }
    // A wide snarling mouth: black, gold teeth, white tusks rising from the corners.
    const [lx, ly] = P(61), [rx2, ry2] = P(291), [, ty] = P(0), [, by] = P(17);
    const mx1 = lx - S * 0.06, mx2 = rx2 + S * 0.06;
    g.fillStyle = '#120000';
    g.beginPath();
    g.moveTo(mx1, ly - 8);
    g.quadraticCurveTo(S / 2, ty - 18, mx2, ry2 - 8);
    g.quadraticCurveTo(S / 2, by + 26, mx1, ly - 8);
    g.fill();
    g.fillStyle = '#f0d070';
    const n = 8;
    for (let k = 0; k < n; k++) {
      const x0 = lx + ((rx2 - lx) * k) / n, x1 = lx + ((rx2 - lx) * (k + 1)) / n;
      g.fillRect(x0 + 1.5, ty - 4, x1 - x0 - 3, 12);
    }
    g.fillStyle = '#fbf6e8';
    for (const x of [lx + 4, rx2 - 4]) {
      g.beginPath();
      g.moveTo(x - 9, by + 8);
      g.lineTo(x + 9, by + 8);
      g.lineTo(x + (x < S / 2 ? -6 : 6), ty - 30);
      g.closePath();
      g.fill();
    }
    // Gloss: a soft highlight down the brow and nose.
    g.globalCompositeOperation = 'lighter';
    glowAt(g, [S * 0.47, S * 0.3], S * 0.12, 'rgba(255,200,180,0.35)', 'rgba(255,160,140,0.12)');
    glowAt(g, P(4), S * 0.06, 'rgba(255,200,180,0.3)', 'rgba(255,160,140,0.1)');
    g.globalCompositeOperation = 'source-over';
  } else if (kind === 'monk') {
    // Warm skin, a shaved crown, eyes closed in calm.
    const base = g.createRadialGradient(S / 2, S * 0.5, S * 0.05, S / 2, S * 0.5, S * 0.62);
    base.addColorStop(0, '#d9a77c');
    base.addColorStop(0.7, '#c18a60');
    base.addColorStop(1, '#8a5a38');
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    mottle(g, r, ['#e4b48a', '#a87048', '#d29c70'], 140, [10, 40], 0.3);
    // Stubble on the crown.
    const st = g.createLinearGradient(0, 0, 0, S * 0.2);
    st.addColorStop(0, 'rgba(60,45,35,0.55)');
    st.addColorStop(1, 'rgba(60,45,35,0)');
    g.fillStyle = st;
    g.fillRect(0, 0, S, S * 0.2);
    g.fillStyle = 'rgba(40,30,22,0.35)';
    for (let k = 0; k < 900; k++) {
      const y = Math.pow(r(), 1.6) * S * 0.16;
      g.fillRect(r() * S, y, 1.2, 1.2);
    }
    // Closed eyes: lids the colour of the skin, a soft curve of lashes.
    for (const [eye, e] of [[EYE_R, eyeR], [EYE_L, eyeL]] as const) {
      glowAt(g, e, S * 0.07, 'rgba(120,70,45,0.35)', 'rgba(120,70,45,0.15)');
      g.fillStyle = '#c99368';
      shape(g, [...eye]);
      g.fill();
      g.strokeStyle = '#3a2216';
      g.lineWidth = 3;
      g.beginPath();
      const lo = eye.slice(8).concat(eye[0]);
      lo.forEach((k, i) => (i ? g.lineTo(...P(k)) : g.moveTo(...P(k))));
      g.stroke();
    }
    g.strokeStyle = 'rgba(70,45,30,0.7)';
    g.lineWidth = 3.5;
    for (const brow of [BROW_R, BROW_L]) {
      g.beginPath();
      brow.slice(0, 5).forEach((k, i) => (i ? g.lineTo(...P(k)) : g.moveTo(...P(k))));
      g.stroke();
    }
    g.fillStyle = '#a8644c';
    shape(g, LIPS);
    g.fill();
  } else if (kind === 'light' || kind === 'dark') {
    // Glowing light: a white-gold core. Glowing darkness: a void with violet light at the edges.
    const L = kind === 'light';
    const base = g.createRadialGradient(S / 2, S * 0.5, S * 0.02, S / 2, S * 0.5, S * 0.62);
    base.addColorStop(0, L ? '#ffffff' : '#000000');
    base.addColorStop(0.55, L ? '#fff6dc' : '#05020a');
    base.addColorStop(0.85, L ? '#ffd98a' : '#1c0836');
    base.addColorStop(1, L ? '#f0b040' : '#5a1aa0');
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    // Currents of light (or of shadow-light) running over the face.
    g.globalCompositeOperation = L ? 'source-over' : 'lighter';
    g.strokeStyle = L ? 'rgba(255,200,90,0.35)' : 'rgba(150,70,255,0.45)';
    for (let k = 0; k < 10; k++) cracks(g, r, r() * S, r() * S, r() * Math.PI * 2, 120 + r() * 120, 1.5, 2);
    g.globalCompositeOperation = 'source-over';
    // Features as faint lines; the eyes burn brightest.
    g.strokeStyle = L ? 'rgba(220,160,60,0.6)' : 'rgba(140,80,230,0.6)';
    g.lineWidth = 2.5;
    for (const brow of [BROW_R, BROW_L]) {
      g.beginPath();
      brow.slice(0, 5).forEach((k, i) => (i ? g.lineTo(...P(k)) : g.moveTo(...P(k))));
      g.stroke();
    }
    shape(g, LIPS);
    g.stroke();
    for (const [eye, e] of [[EYE_R, eyeR], [EYE_L, eyeL]] as const) {
      g.fillStyle = L ? '#ffffff' : '#000';
      shape(g, [...eye]);
      g.fill();
      g.globalCompositeOperation = 'lighter';
      glowAt(g, e, S * 0.07, L ? 'rgba(255,255,255,1)' : 'rgba(200,150,255,0.95)', L ? 'rgba(255,220,140,0.6)' : 'rgba(110,40,220,0.6)');
      g.globalCompositeOperation = 'source-over';
    }
  } else if (kind === 'ghibli') {
    // Soft painted skin: warm, light, a little uneven like watercolour.
    const base = g.createRadialGradient(S / 2, S * 0.5, S * 0.05, S / 2, S * 0.5, S * 0.62);
    base.addColorStop(0, '#fde6d2');
    base.addColorStop(0.75, '#f6d2b6');
    base.addColorStop(1, '#e3b493');
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    mottle(g, r, ['#fff1e4', '#f2c9a8', '#fbdcc4'], 90, [20, 70], 0.3);
    // Rosy cheeks.
    for (const k of [205, 425]) glowAt(g, P(k), S * 0.1, 'rgba(244,140,130,0.45)', 'rgba(244,150,140,0.2)');
    // Big gentle eyes: white, a large dark-brown iris with a light catch, a fine lash line.
    for (const [eye, e] of [[EYE_R, eyeR], [EYE_L, eyeL]] as const) {
      g.fillStyle = '#fffdf8';
      shape(g, [...eye]);
      g.fill();
      g.save();
      shape(g, [...eye]);
      g.clip();
      const ir = S * 0.032;
      const gr = g.createRadialGradient(e[0], e[1] + 2, 1, e[0], e[1], ir);
      gr.addColorStop(0, '#2a1608');
      gr.addColorStop(0.65, '#4a2a14');
      gr.addColorStop(1, '#1a0c04');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(e[0], e[1] + 1, ir, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(e[0] + ir * 0.35, e[1] - ir * 0.35, ir * 0.28, 0, Math.PI * 2);
      g.fill();
      g.restore();
      g.strokeStyle = '#3a2418';
      g.lineWidth = 4;
      g.beginPath();
      eye.slice(0, 9).forEach((k, i) => (i ? g.lineTo(...P(k)) : g.moveTo(...P(k))));
      g.stroke();
    }
    // Thin soft brows.
    g.strokeStyle = 'rgba(90,55,35,0.85)';
    g.lineWidth = 4;
    for (const brow of [BROW_R, BROW_L]) {
      g.beginPath();
      brow.slice(0, 5).forEach((k, i) => (i ? g.lineTo(...P(k)) : g.moveTo(...P(k))));
      g.stroke();
    }
    // A hint of a nose and a small rosy mouth.
    const [nx, ny] = P(4);
    g.strokeStyle = 'rgba(190,120,95,0.7)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(nx - 6, ny + 8);
    g.quadraticCurveTo(nx, ny + 12, nx + 6, ny + 8);
    g.stroke();
    g.fillStyle = '#e88e84';
    shape(g, LIPS);
    g.fill();
  } else {
    // Gold: a hammered metal mask with engraved lines.
    const base = g.createLinearGradient(0, 0, S, S);
    base.addColorStop(0, '#6b4a10');
    base.addColorStop(0.35, '#e8c25a');
    base.addColorStop(0.55, '#fff0b0');
    base.addColorStop(0.75, '#c8962c');
    base.addColorStop(1, '#5a3c0c');
    g.fillStyle = base;
    g.fillRect(0, 0, S, S);
    mottle(g, r, ['#fff2b8', '#8a5f18', '#d9aa3f'], 260, [3, 14], 0.4);
    g.strokeStyle = 'rgba(80,50,10,0.75)';
    g.lineWidth = 2;
    for (let k = 0; k < 7; k++) {
      g.beginPath();
      g.moveTo(S * 0.18, S * (0.32 + k * 0.012));
      g.quadraticCurveTo(S * 0.5, S * (0.06 + k * 0.025), S * 0.82, S * (0.32 + k * 0.012));
      g.stroke();
    }
    for (const e of [eyeR, eyeL]) {
      g.strokeStyle = 'rgba(80,50,10,0.8)';
      g.lineWidth = 3;
      g.beginPath();
      g.ellipse(e[0], e[1], S * 0.085, S * 0.05, 0, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = '#1a1006';
    for (const eye of [EYE_R, EYE_L]) {
      shape(g, eye);
      g.fill();
    }
    g.fillStyle = 'rgba(90,55,10,0.85)';
    for (const brow of [BROW_R, BROW_L]) {
      shape(g, brow);
      g.fill();
    }
    g.fillStyle = '#8a5a14';
    shape(g, LIPS);
    g.fill();
  }
  return c;
}

// Body materials: a repeating surface in each mask's own colours, so the
// body and the face read as one figure.
const mats = new Map<MaskKind, HTMLCanvasElement>();
export function bodyMaterial(kind: MaskKind): HTMLCanvasElement {
  let c = mats.get(kind);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d')!;
  const r = rng(100 + kind.length * 7 + kind.charCodeAt(0));
  const S = SIZE;
  g.lineCap = g.lineJoin = 'round';
  const fill = (col: string) => ((g.fillStyle = col), g.fillRect(0, 0, S, S));
  const down = () => Math.PI / 2;
  if (kind === 'demon') {
    fill('#8a1610');
    mottle(g, r, ['#d8402a', '#4a0906', '#a31c12'], 220, [8, 40], 0.4);
    g.strokeStyle = 'rgba(20,0,0,0.6)';
    for (let k = 0; k < 18; k++) cracks(g, r, r() * S, r() * S, r() * Math.PI * 2, 80 + r() * 90, 3, 2);
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = 'rgba(255,110,20,0.5)';
    for (let k = 0; k < 8; k++) cracks(g, r, r() * S, r() * S, r() * Math.PI * 2, 60 + r() * 60, 1.4, 1);
    g.globalCompositeOperation = 'source-over';
  } else if (kind === 'angel') {
    fill('#f1ebe2');
    mottle(g, r, ['#ffffff', '#e6ddd1', '#f6ede4'], 160, [10, 50], 0.35);
    g.strokeStyle = '#c9a23a';
    for (let k = 0; k < 7; k++) cracks(g, r, r() * S, r() * S, r() * Math.PI * 2, 90 + r() * 80, 2.2, 1);
  } else if (kind === 'skull') {
    fill('#ddd2b8');
    mottle(g, r, ['#c9b98f', '#f4eedc', '#a8987a'], 260, [6, 34], 0.4);
    g.strokeStyle = 'rgba(70,55,35,0.5)';
    for (let k = 0; k < 10; k++) cracks(g, r, r() * S, r() * S, r() * Math.PI * 2, 70 + r() * 60, 1.5, 2);
  } else if (kind === 'gold') {
    const gr = g.createLinearGradient(0, 0, S, S);
    gr.addColorStop(0, '#8a6214');
    gr.addColorStop(0.5, '#f3d16e');
    gr.addColorStop(1, '#8a6214');
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
    mottle(g, r, ['#fff2b8', '#8a5f18', '#d9aa3f'], 320, [3, 14], 0.45);
  } else if (kind === 'lion') {
    fill('#c08a3e');
    fur(g, r, 3200, ['rgba(120,75,25,0.5)', 'rgba(245,205,140,0.45)', 'rgba(90,55,15,0.4)'], 14, 1.5, down);
  } else if (kind === 'eagle') {
    fill('#5a3a1c');
    feathers(g, r, ['#6b4422', '#4e3016', '#7a5230', '#3e2510', '#8a6238'], 30);
  } else if (kind === 'bull') {
    fill('#3b2418');
    fur(g, r, 3200, ['rgba(20,10,5,0.5)', 'rgba(110,70,45,0.45)', 'rgba(70,40,25,0.5)'], 12, 1.6, down);
  } else if (kind === 'oni') {
    fill('#9c140c');
    mottle(g, r, ['#d0281c', '#5a0804', '#b81c10'], 200, [10, 50], 0.35);
    g.strokeStyle = 'rgba(230,180,60,0.5)';
    for (let k = 0; k < 6; k++) cracks(g, r, r() * S, r() * S, r() * Math.PI * 2, 100 + r() * 80, 2, 1);
  } else if (kind === 'monk') {
    // A saffron robe, in soft folds.
    fill('#d9741c');
    mottle(g, r, ['#f0902a', '#b85a10', '#e88420'], 160, [20, 70], 0.35);
    g.lineWidth = 6;
    for (let k = 0; k < 22; k++) {
      const x = r() * S;
      g.strokeStyle = k % 2 ? 'rgba(150,60,5,0.35)' : 'rgba(255,190,100,0.25)';
      g.beginPath();
      g.moveTo(x, 0);
      g.quadraticCurveTo(x + (r() - 0.5) * 120, S / 2, x + (r() - 0.5) * 80, S);
      g.stroke();
    }
  } else if (kind === 'light' || kind === 'dark') {
    const L = kind === 'light';
    fill(L ? '#fff4d8' : '#040108');
    mottle(g, r, L ? ['#ffffff', '#ffe2a0', '#fff8ea'] : ['#12052a', '#000000', '#2a0c50'], 200, [20, 70], 0.4);
    g.globalCompositeOperation = L ? 'source-over' : 'lighter';
    g.strokeStyle = L ? 'rgba(255,190,80,0.35)' : 'rgba(140,60,255,0.4)';
    for (let k = 0; k < 14; k++) cracks(g, r, r() * S, r() * S, r() * Math.PI * 2, 120 + r() * 100, 1.6, 2);
    g.globalCompositeOperation = 'source-over';
  } else if (kind === 'ghibli') {
    // A soft, painted tunic.
    fill('#5f7fa0');
    mottle(g, r, ['#7a9cbd', '#4a6888', '#8fb0cc'], 160, [20, 70], 0.35);
    g.strokeStyle = 'rgba(40,60,85,0.35)';
    g.lineWidth = 2;
    for (let k = 0; k < 20; k++) {
      const x = r() * S;
      g.beginPath();
      g.moveTo(x, 0);
      g.quadraticCurveTo(x + (r() - 0.5) * 60, S / 2, x + (r() - 0.5) * 40, S);
      g.stroke();
    }
  } else {
    fill('#ece7df');
    mottle(g, r, ['#ffffff', '#ddd6cc', '#e8e3dc'], 200, [10, 50], 0.35);
    g.strokeStyle = 'rgba(120,115,110,0.4)';
    for (let k = 0; k < 14; k++) cracks(g, r, r() * S, r() * S, r() * Math.PI * 2, 140 + r() * 140, 1.2, 2);
  }
  mats.set(kind, c);
  return c;
}

// Wings behind the figure: feathered for the angel and the eagle, leathery for
// the demon. sx, sy: between the shoulders; s: the face's height; right and
// up as unit vectors on screen. shape: only the outline, for the distance grid.
export function drawWings(g: CanvasRenderingContext2D, kind: MaskKind, sx: number, sy: number, s: number, rx: number, ry: number, ux: number, uy: number, shape: boolean) {
  const P = (x: number, y: number): [number, number] => [sx + (rx * x + ux * y) * s, sy + (ry * x + uy * y) * s];
  g.save();
  g.lineCap = g.lineJoin = 'round';
  for (const side of [-1, 1]) {
    const X = (x: number) => side * x;
    // The wing's outline: from the shoulder up over the top, out to the tip, down and back.
    const outline = () => {
      g.beginPath();
      g.moveTo(...P(X(0.4), 0.1));
      g.quadraticCurveTo(...P(X(1.0), 1.5), ...P(X(2.3), 1.3));
      g.quadraticCurveTo(...P(X(2.0), 0.4), ...P(X(2.4), -0.8));
      if (kind === 'demon') {
        // Scalloped membrane between the finger bones.
        g.quadraticCurveTo(...P(X(1.9), -0.4), ...P(X(1.7), -0.95));
        g.quadraticCurveTo(...P(X(1.35), -0.45), ...P(X(1.05), -0.85));
        g.quadraticCurveTo(...P(X(0.8), -0.35), ...P(X(0.45), -0.5));
      } else {
        g.quadraticCurveTo(...P(X(1.6), -1.1), ...P(X(0.9), -0.9));
        g.quadraticCurveTo(...P(X(0.55), -0.5), ...P(X(0.4), -0.2));
      }
      g.closePath();
    };
    outline();
    if (shape) {
      g.fill();
      continue;
    }
    if (kind === 'demon') {
      const gr = g.createLinearGradient(...P(X(0.4), 0), ...P(X(2.3), 0));
      gr.addColorStop(0, '#2a0504');
      gr.addColorStop(1, '#7a120e');
      g.fillStyle = gr;
      g.fill();
      g.strokeStyle = '#140100';
      g.lineWidth = s * 0.05;
      g.beginPath();
      g.moveTo(...P(X(0.4), 0.1));
      g.quadraticCurveTo(...P(X(1.0), 1.5), ...P(X(2.3), 1.3));
      g.stroke();
      g.lineWidth = s * 0.025;
      for (const [x, y] of [[2.4, -0.8], [1.7, -0.95], [1.05, -0.85]]) {
        g.beginPath();
        g.moveTo(...P(X(1.5), 1.1));
        g.lineTo(...P(X(x), y));
        g.stroke();
      }
    } else {
      // Rows of feathers: long flight feathers at the bottom edge, small coverts near the top.
      g.save();
      g.clip();
      const light = kind === 'angel' ? ['#ffffff', '#f2efe8', '#e4dfd6', '#d6d0c6'] : ['#6b4422', '#4e3016', '#7a5230', '#8a6238'];
      g.fillStyle = kind === 'angel' ? '#cfc8bd' : '#3e2510';
      g.fill();
      for (let row = 0; row < 7; row++) {
        const t = row / 6;
        const len = (0.85 - t * 0.6) * s;
        for (let k = 0; k < 14; k++) {
          const f = k / 13;
          const [bx, by] = P(X(0.45 + f * 1.9), 1.1 - t * 0.4 - f * 0.1 + t * f * 0.3);
          // Hanging down and fanning out toward the tip.
          const ang = Math.atan2(-uy + side * ry * (0.3 + f), -ux + side * rx * (0.3 + f));
          g.fillStyle = light[(k + row) % light.length];
          g.strokeStyle = 'rgba(0,0,0,0.18)';
          g.lineWidth = 1;
          g.beginPath();
          g.ellipse(bx + Math.cos(ang) * len * 0.5, by + Math.sin(ang) * len * 0.5, len * 0.5, len * 0.11, ang, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
      }
      g.restore();
      g.strokeStyle = kind === 'angel' ? 'rgba(150,140,125,0.7)' : 'rgba(30,18,8,0.8)';
      g.lineWidth = 2;
      outline();
      g.stroke();
    }
  }
  g.restore();
}
