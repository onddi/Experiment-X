// The flow field: the current that carries the particles. One of several
// types (curl, waves, vortex, wind, cells, rise, fractal, spiral, tide) or a
// real fluid (fluid.ts). flowVec(x, y) writes the flow there to fvx, fvy.
import { settings } from './state.ts';
import { Fluid } from './fluid.ts';
import { w, h, t } from './particles.ts';

// A cheap smooth flow field: layered sines read as a gently turning current.
// Spatial frequencies of the flow field. In wrap mode each one is rounded to
// a whole number of waves across the screen, so the field tiles seamlessly.
export const fk = { x1: 0, y1: 0, x2: 0, y2: 0 };
export function updateFlowFreqs() {
  const s = settings.flowScale;
  const tile = settings.edges === 'wrap';
  const q = (k: number, len: number) => (tile ? (Math.max(1, Math.round((k * len) / (Math.PI * 2))) * Math.PI * 2) / len : k);
  fk.x1 = q(s, w);
  fk.y1 = q(s * 1.3, h);
  fk.x2 = q(s * 0.6, w);
  fk.y2 = q(s * 0.6, h);
}

// Flow as a vector, written to fvx/fvy. 'curl' is the curl of a smooth
// potential made of sine waves: divergence-free, so particles swirl like smoke
// and never pile up into streams. Its waves also tile in wrap mode.
export let fvx = 0;
export let fvy = 0;
/** Turn the last flow vector by an angle (its cosine and sine). */
export function turnFlow(c: number, sn: number) {
  const fx = fvx;
  fvx = fx * c - fvy * sn;
  fvy = fx * sn + fvy * c;
}
// Flow type Fluid: a real fluid underneath (fluid.ts), stepped once a frame.
export const fluid = new Fluid();

export function flowVec(x: number, y: number) {
  const type = settings.flowType;
  if (type === 'fluid') {
    fluid.sample(x, y);
    fvx = fluid.fx;
    fvy = fluid.fy;
    return;
  }
  if (type === 'waves') {
    const a = flowAngle(x, y);
    fvx = Math.cos(a);
    fvy = Math.sin(a);
    return;
  }
  if (type !== 'curl' && type !== 'tide') return flowShape(type, x, y);
  const tt = t * settings.flowSpeed;
  const inv = 1 / settings.flowScale;
  // Gradient of the potential: sum of amp * sin(kx*x + ky*y + phase).
  const c1 = Math.cos(fk.x1 * x + fk.y1 * y + tt);
  const c2 = 0.9 * Math.cos(fk.x2 * x - fk.y2 * y - tt * 0.7 + 1.3);
  const c3 = 0.5 * Math.cos(fk.x2 * 2 * x + fk.y1 * y + tt * 0.6 + 2.1);
  const c4 = 0.5 * Math.cos(-fk.x1 * x + fk.y2 * 2 * y - tt * 0.9 + 4.2);
  const gx = c1 * fk.x1 + c2 * fk.x2 + c3 * fk.x2 * 2 - c4 * fk.x1;
  const gy = c1 * fk.y1 - c2 * fk.y2 + c3 * fk.y1 + c4 * fk.y2 * 2;
  fvx = gy * inv * 0.8;
  fvy = -gx * inv * 0.8;
  if (type === 'tide') {
    // Smoke that breathes: the whole field swells out and draws back in.
    const dx = x - w / 2;
    const dy = y - h / 2;
    const r = Math.sqrt(dx * dx + dy * dy) + 1;
    const b = Math.sin(t * 1.3);
    const k = 0.65 + 0.35 * b;
    fvx = fvx * k + (dx / r) * b * 0.25;
    fvy = fvy * k + (dy / r) * b * 0.25;
  }
}

// The other flow types, each a velocity of about 1 that particles are steered along.
export function flowShape(type: string, x: number, y: number) {
  const tt = t * settings.flowSpeed;
  const dx = x - w / 2;
  const dy = y - h / 2;
  const r = Math.sqrt(dx * dx + dy * dy) + 1;
  const ux = dx / r; // outward
  const uy = dy / r;
  switch (type) {
    case 'vortex': {
      // Orbit the centre, a touch faster near it, with a slow inward pull.
      const sp = 0.7 + 0.5 / (1 + (r * settings.flowScale) / 2);
      const wob = 0.15 * Math.sin(r * settings.flowScale * 3 - tt * 1.5);
      fvx = -uy * sp + ux * (wob - 0.12);
      fvy = ux * sp + uy * (wob - 0.12);
      return;
    }
    case 'wind': {
      // One way, slowly veering, in gusts that roll along.
      const a = 0.35 * Math.sin(tt * 0.3);
      const gust = 0.55 + 0.45 * Math.sin(x * fk.x2 - tt * 2 + 1.5 * Math.sin(y * fk.y1 + tt * 0.4));
      const side = 0.25 * Math.sin(x * fk.x1 * 1.7 + y * fk.y2 + tt);
      fvx = Math.cos(a) * gust - Math.sin(a) * side;
      fvy = Math.sin(a) * gust + Math.cos(a) * side;
      return;
    }
    case 'cells': {
      // A grid of eddies, neighbours spinning opposite ways, slowly drifting.
      const kx = fk.x1 * 2.2;
      const ky = fk.y1 * 1.7;
      // Warped a little so it reads as eddies, not a grid.
      const X = x * kx + tt * 0.4 + 0.8 * Math.sin(y * ky * 0.45 + tt * 0.2);
      const Y = y * ky - tt * 0.3 + 0.8 * Math.sin(x * kx * 0.45 - tt * 0.25);
      fvx = Math.sin(X) * Math.cos(Y) * 1.2;
      fvy = -Math.cos(X) * Math.sin(Y) * 1.2;
      return;
    }
    case 'rise': {
      // Heat: up, wavering side to side, some columns rising faster.
      fvx = 0.55 * Math.sin(y * fk.y1 * 2.5 + tt * 2 + Math.sin(x * fk.x2 * 2));
      fvy = -(0.75 + 0.35 * Math.sin(x * fk.x1 * 1.6 + tt * 0.7));
      return;
    }
    case 'fractal': {
      // Fractal: the same swirl at half the size and a bit over half the
      // strength, again and again (Octaves), each turned a little; the curl
      // of it, so particles stay spread.
      const oct = Math.max(1, Math.min(6, Math.round(settings.flowOctaves)));
      let sx = 0;
      let sy = 0;
      let norm = 0;
      let f = settings.flowScale * 1.2;
      let a = 1;
      for (let k = 0; k < oct; k++) {
        const th = k * 0.9;
        const c = Math.cos(th);
        const sn = Math.sin(th);
        const X = f * (x * c + y * sn) + tt * (0.6 + 0.3 * k);
        const Y = f * (-x * sn + y * c) - tt * 0.5;
        const cX = Math.cos(X);
        const sX = Math.sin(X);
        const cY = Math.cos(Y);
        const sY = Math.sin(Y);
        sx += a * (cX * cY * sn - sX * sY * c);
        sy -= a * (cX * cY * c + sX * sY * sn);
        norm += a;
        f *= 2;
        a *= 0.55;
      }
      fvx = (sx / norm) * 1.6;
      fvy = (sy / norm) * 1.6;
      return;
    }
    case 'spiral': {
      // Galaxy arms: orbit, drawn towards two winding ridges.
      const ang = Math.atan2(dy, dx);
      const ridge = Math.sin(2 * ang - Math.log(r) * 2.5 * (settings.flowScale / 0.005) + tt * 0.6);
      fvx = -uy * 0.85 + ux * ridge * 0.55;
      fvy = ux * 0.85 + uy * ridge * 0.55;
      return;
    }
  }
  fvx = fvy = 0;
}

function flowAngle(x: number, y: number) {
  const tt = t * settings.flowSpeed;
  return (
    Math.sin(x * fk.x1 + tt) * 1.7 +
    Math.cos(y * fk.y1 - tt * 0.8) * 1.7 +
    Math.sin(x * fk.x2 + y * fk.y2 + tt * 0.5) * 1.2
  );
}
