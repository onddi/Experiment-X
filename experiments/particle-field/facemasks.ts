// Face masks: textures painted in the face mesh's layout (see facemesh.ts),
// wrapped onto the tracked face by the Skin face style. Each is painted once,
// procedurally, the first time it's used.
import { FACE_UV } from './facemesh.ts';

export type MaskKind = 'demon' | 'angel' | 'skull' | 'gold' | 'lion' | 'eagle' | 'bull' | 'god';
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
  const r = rng({ demon: 7, angel: 11, skull: 13, gold: 17, lion: 19, eagle: 23, bull: 29, god: 31 }[kind]);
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
