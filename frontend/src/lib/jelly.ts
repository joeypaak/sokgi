/**
 * Moves something as if it were made of jelly.
 *
 * Two points do the work. The `center` goes where it should: under the pointer
 * while dragging, or to a target after that. The `tail` hangs on the center by
 * a loose spring. So it falls behind when things move and swings past when they
 * stop, and the distance between the two is how far the jelly stretches.
 */
const CENTER = { pull: 20, damping: 0.9 }; // arrives without swinging past
const TAIL = { pull: 26, damping: 0.3 }; // swings back and forth a few times

const STEP = 1 / 240; // seconds; small steps keep the springs stable

/** One step of a spring that pulls `at` toward `to`. Returns the new speed. */
function spring(kind: typeof CENTER, at: number, speed: number, to: number): number {
  const force = kind.pull ** 2 * (to - at) - 2 * kind.damping * kind.pull * speed;
  return speed + force * STEP;
}

export class Jelly {
  private center = 0;
  private speed = 0;
  private tail = 0;
  private tailSpeed = 0;
  private goal = 0;
  private held = false;
  private limit = 0; // px; the stretch gets close to this but never past it
  private frame = 0; // id of the scheduled frame; 0 = standing still
  private lastTime = 0;

  constructor(
    /** Called for every frame. `stretch` is positive when moving right. */
    private readonly draw: (center: number, stretch: number) => void,
    /** Called when it has arrived and stopped wobbling. */
    private readonly onRest: () => void,
  ) {}

  /** Whether it is held or still on its way. */
  get busy(): boolean {
    return this.held || this.frame !== 0;
  }

  /** Puts it somewhere without any movement. */
  reset(center: number) {
    this.stop();
    this.center = this.tail = this.goal = center;
    this.speed = this.tailSpeed = 0;
  }

  /** The pointer has it, and is here now. */
  hold(center: number, limit: number) {
    this.held = true;
    this.goal = center;
    this.limit = limit;
    this.start();
  }

  /** Lets it glide to `goal`, starting with the speed it has. */
  glideTo(goal: number, limit: number) {
    this.held = false;
    this.goal = goal;
    this.limit = limit;
    this.start();
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.held = false;
  }

  private start() {
    if (this.frame) return;
    this.lastTime = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    // At most 1/30 s, so nothing leaps after the app was busy or hidden.
    const seconds = Math.min(1 / 30, Math.max(STEP, (now - this.lastTime) / 1000));
    this.lastTime = now;
    const steps = Math.round(seconds / STEP);

    if (this.held) {
      // Remember the pointer's speed (smoothed) for when it lets go.
      const pointerSpeed = (this.goal - this.center) / seconds;
      this.speed += (pointerSpeed - this.speed) * 0.5;
    }
    const from = this.center;
    for (let i = 1; i <= steps; i++) {
      if (this.held) {
        this.center = from + ((this.goal - from) * i) / steps;
      } else {
        this.speed = spring(CENTER, this.center, this.speed, this.goal);
        this.center += this.speed * STEP;
      }
      this.tailSpeed = spring(TAIL, this.tail, this.tailSpeed, this.center);
      this.tail += this.tailSpeed * STEP;
    }

    const lag = this.center - this.tail;
    // tanh: small lags count fully, big ones level off at the limit.
    this.draw(this.center, this.limit * Math.tanh(lag / this.limit));

    const still =
      Math.abs(this.goal - this.center) < 0.1 &&
      Math.abs(lag) < 0.1 &&
      Math.abs(this.tailSpeed) < 4;
    if (!still) {
      this.frame = requestAnimationFrame(this.tick);
      return;
    }
    this.frame = 0; // held but not moving: the next hold() starts it again
    if (!this.held) {
      this.reset(this.goal);
      this.onRest();
    }
  };
}

/**
 * The shape of a stretched piece of jelly inside walls. It gets flatter when it
 * is long. Where a wall is in the way, it is squeezed: shorter and taller.
 */
export function jellyShape(
  left: number,
  width: number,
  stretch: number,
  walls: { min: number; max: number },
) {
  // Moving right (positive), the left side trails behind, and the other way round.
  let l = left - Math.max(0, stretch);
  let r = left + width + Math.max(0, -stretch);
  const blockedLeft = Math.max(0, walls.min - l);
  const blockedRight = Math.max(0, r - walls.max);
  l = Math.max(l, walls.min) + blockedRight * 0.6;
  r = Math.min(r, walls.max) - blockedLeft * 0.6;
  const height = Math.min(1.08, 1 - 0.45 * ((r - l) / width - 1));
  return { left: l, width: r - l, height };
}
