// The crowd's neighbours and hunters: a grid of who is near whom (swarm,
// particle life, water) and the predators that chase prey through it.
import { settings } from './state.ts';
import { random } from './rng.ts';
import { n, w, h, px, py, vx, vy, ox, oy, tone, dead } from './particles.ts';

// --- swarm: flocking and personal space -------------------------------------
// Neighbours come from a grid with cell size = the larger of the two ranges,
// checking at most SWARM_K neighbours each, so the cost stays linear.

export const SWARM_K = 14;
// The eight cells round a particle's own (cell 4 of 0..8, row by row), in a ring.
export const RING9 = [0, 1, 2, 5, 8, 7, 6, 3];
export let sHead = new Int32Array(0);
export let sNext = new Int32Array(0);
export let swx = new Float32Array(0); // swarm acceleration, worked out before the move
export let swy = new Float32Array(0);

/** Room for `parts` particles' accelerations and links, and `cells` grid cells. */
export function gridRoom(parts: number, cells: number) {
  if (parts > swx.length) {
    swx = new Float32Array(parts);
    swy = new Float32Array(parts);
    sNext = new Int32Array(parts);
  }
  if (cells > sHead.length) sHead = new Int32Array(cells);
}

// --- predators and prey ------------------------------------------------------
// The first few particles hunt: each picks a prey, chases it faster than the
// flock cruises, and picks again once it catches it or gives up. Prey close
// to a hunter flee, which makes the flock split and swirl around it.

export const PRED_MAX = 6;
export const huntersNow = () => Math.min(PRED_MAX, n >> 3, settings.predators | 0);
// How far prey notice a hunter: about a sixth of the screen.
export const predSee = () => Math.min(140, Math.max(50, Math.min(w, h) * 0.16)) * settings.predFear;
export const predPrey = new Int32Array(PRED_MAX).fill(-1);
export const predTime = new Float32Array(PRED_MAX);
export const predNear = new Int32Array(PRED_MAX).fill(-1); // the closest prey seen last frame

export function predatorForces(pred: number, range: number, cols: number, rows: number) {
  const S = settings;
  const see = predSee();
  const see2 = see * see;
  const reach = Math.ceil(see / range);
  for (let p = 0; p < pred; p++) {
    if (dead[p]) continue;
    // Hunters wear the palette's hottest colour (unless hidden in the crowd).
    if (S.predLook !== 'same') tone[p] = 0.98;
    let t = predPrey[p];
    const near = S.predChase === 'nearest' && predNear[p] >= pred && predNear[p] < n && !dead[predNear[p]];
    if (near) t = predPrey[p] = predNear[p];
    else if (t < pred || t >= n || dead[t] || --predTime[p] <= 0) {
      t = pred + ((random() * (n - pred)) | 0);
      predPrey[p] = t;
      predTime[p] = 90 + random() * 60;
    }
    predNear[p] = -1;
    const dx = px[t] - px[p];
    const dy = py[t] - py[p];
    const d = Math.hypot(dx, dy) + 1e-6;
    let boom = 1;
    if (d < 6) {
      // Caught: pick another, and the catch can mean something.
      predTime[p] = 0;
      predPrey[p] = -1;
      if (S.predCatch === 'eaten') {
        // Gone, and back somewhere else at random.
        px[t] = ox[t] = random() * w;
        py[t] = oy[t] = random() * h;
        vx[t] = vy[t] = 0;
      } else if (S.predCatch === 'burst') boom = 8;
    }
    const cruise = 2.6 * S.predSpeed;
    swx[p] = ((dx / d) * cruise - vx[p]) * 0.08;
    swy[p] = ((dy / d) * cruise - vy[p]) * 0.08;
    let best = see2;
    const cx = Math.min(cols - 1, Math.max(0, (px[p] / range) | 0));
    const cy = Math.min(rows - 1, Math.max(0, (py[p] / range) | 0));
    for (let yy = Math.max(0, cy - reach); yy <= Math.min(rows - 1, cy + reach); yy++) {
      for (let xx = Math.max(0, cx - reach); xx <= Math.min(cols - 1, cx + reach); xx++) {
        for (let j = sHead[yy * cols + xx]; j >= 0; j = sNext[j]) {
          if (j < pred) continue;
          const ex = px[j] - px[p];
          const ey = py[j] - py[p];
          const e2 = ex * ex + ey * ey;
          if (e2 >= see2 || e2 < 0.01) continue;
          if (e2 < best) (best = e2), (predNear[p] = j);
          const e = Math.sqrt(e2);
          const f = ((1 - e / see) ** 2 * 0.45 * boom) / e;
          swx[j] += ex * f;
          swy[j] += ey * f;
        }
      }
    }
  }
}

/** Forget who the hunters were chasing (a replayed take starts them fresh). */
export function resetHunters() {
  predPrey.fill(-1);
  predTime.fill(0);
  predNear.fill(-1);
}
