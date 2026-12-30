// Replay a take: with the seed locked, the simulation runs in steady steps
// (one 60th of a second each, however fast the screen draws), so the same
// scene, seed and steps always end in the same place. The take counts its
// steps; replay starts it again from the seed, and seeking runs it forward
// without drawing (back means: replay, then run forward to there).

/** A step is a 60th of a second. */
export const STEP_HZ = 60;

export class Take {
  /** Steps since the take started. */
  steps = 0;
  private acc = 0;
  /** Running forward to this step (seeking), or -1. */
  private target = -1;

  constructor(
    private readonly stepFn: (dt: number) => void,
    private readonly restartFn: () => void,
  ) {}

  /** Seconds into the take. */
  get sec() {
    return this.steps / STEP_HZ;
  }
  /** Running forward to a point (show a progress, skip the drawing). */
  get seeking() {
    return this.target > this.steps;
  }
  /** How far a seek has got, 0..1. */
  get seekDone() {
    return this.target > 0 ? Math.min(1, this.steps / this.target) : 1;
  }

  /** From the seed again. */
  restart() {
    this.restartFn();
    this.steps = 0;
    this.acc = 0;
    this.target = -1;
  }

  /** To `sec` seconds into the take: forward from here, or from the start when it's behind. */
  seek(sec: number) {
    const want = Math.max(0, Math.round(sec * STEP_HZ));
    if (want < this.steps) this.restart();
    this.target = want;
    this.acc = 0;
  }

  /**
   * One frame (dt in 60fps frames). Steady steps: whole steps for the time
   * that passed (at most four, so a stall doesn't run away), or while seeking,
   * as many as fit in `budgetMs`. Returns the steps run.
   */
  frame(dt: number, budgetMs = 12) {
    if (this.seeking) {
      const end = performance.now() + budgetMs;
      let k = 0;
      while (this.steps < this.target && performance.now() < end) {
        this.stepFn(1);
        this.steps++;
        k++;
      }
      if (this.steps >= this.target) this.target = -1;
      return k;
    }
    this.acc = Math.min(4, this.acc + dt);
    let k = 0;
    while (this.acc >= 1) {
      this.stepFn(1);
      this.steps++;
      this.acc -= 1;
      k++;
    }
    return k;
  }
}
