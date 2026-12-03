// When the notebook is re-evaluated as the student types (D039). Every evaluation is still a full replay
// (D001); a notebook that takes 50 ms or more (a heavy plot) is evaluated 150 ms after typing pauses,
// so keys are never held up by it. A fast notebook is evaluated at once, as before.

const SLOW_MS = 50;
const PAUSE_MS = 150;

export class EvalScheduler {
  private lastMs = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  private readonly run: () => void;
  private readonly now: () => number;

  constructor(run: () => void, now: () => number = () => performance.now()) {
    this.run = run;
    this.now = now;
  }

  request(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    if (this.lastMs < SLOW_MS) this.runNow();
    else this.timer = setTimeout(() => this.runNow(), PAUSE_MS);
  }

  // Runs a pending request now (before saving, so the file matches what is shown).
  flush(): void {
    if (this.timer !== null) this.runNow();
  }

  // Runs now, dropping any pending request (a change other than typing).
  runNow(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    const start = this.now();
    this.run();
    this.lastMs = this.now() - start;
  }
}
