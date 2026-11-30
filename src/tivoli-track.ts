import * as THREE from "three";

/**
 * Pure track geometry and train physics for the roller coaster "Draken".
 * No rendering here, so the ride can be simulated and tested headlessly.
 */
export const GRAVITY = 9.81;
export const CARS = 5;
export const CAR_SPACING = 2.6;
export const TRACK_STEP = 0.25;
const SUBSTEP = 1 / 240;
const LIFT_SPEED = 5;
const DISPATCH_SPEED = 3;
const HOLD_SECONDS = 2.6;
const ROLLING = 0.014;
const AIR_DRAG = 0.00042;

type Point = readonly [number, number, number];

/**
 * Control polygon of a closed uniform cubic B-spline, in travel order.
 * World x / z, height above the park ground. Collinear runs give exact straights.
 */
const CONTROL: readonly Point[] = [
  // Station, heading west.
  [148, 1, 112], [142, 1, 112], [136, 1, 112], [130, 1, 112],
  // 45° chain lift.
  [124, 1.9, 112], [118, 6.5, 112], [112, 12.5, 112], [106, 18.5, 112], [100, 24.5, 112], [94, 30.5, 112], [89, 34.6, 112],
  // Flat crest where the front car hangs over the edge.
  [84.5, 37, 112], [80, 37.6, 112], [75.5, 37.6, 112], [71.5, 36.8, 112],
  // Near-vertical drop that twists from west to north, then a 22 m pull-out.
  [68.6, 32.6, 111.8], [66.6, 27.5, 111.5],
  ...verticalArc(65.5, 89, 23.9, 22.4, 0, 90, 18),
  // Tunnel, then a climbing banked turn east along the forest edge.
  [65.5, 1.5, 82],
  ...helix(86, 75, 20.5, 270, 360, 22.5, 2, 15),
  // Straight floating crest and a long descent into the loop.
  [93, 15.6, 54.5], [99, 15, 54.5], [104, 13, 54.7], [109, 9.6, 55.4], [113.5, 6.2, 56.4], [118, 3.4, 57.4], [122.5, 1.9, 58.3],
  // Teardrop loop: wide 16 m entry and exit, 7.5 m top, shifted sideways.
  ...loop(),
  // Rising helix around (168, 82); it climbs fastest at the start to take speed out of the first turn.
  ...helix(168, 82, 14.6, 0, 450, 45, 3, 12.5, true),
  // Down the east side and the final turn into the brake run.
  [183.2, 11.8, 90.5], [183, 11, 97.5], [181.4, 9.6, 103.4], [177.6, 7.6, 108.2], [172, 5.2, 111], [165.5, 2.8, 112],
  [159, 1.4, 112], [153.5, 1, 112],
];

/** Pull-out arc in the vertical plane, heading north, from straight down (0°) to level (90°). */
function verticalArc(x: number, cz: number, cy: number, radius: number, from: number, to: number, stepDegrees: number): Point[] {
  const points: Point[] = [];
  for (let angle = from + stepDegrees; angle <= to + 0.001; angle += stepDegrees) {
    const a = THREE.MathUtils.degToRad(angle);
    points.push([x, cy - Math.sin(a) * radius, cz + Math.cos(a) * radius]);
  }
  return points;
}

function helix(cx: number, cz: number, radius: number, from: number, to: number, stepDegrees: number, y0: number, y1: number, easeOut = false): Point[] {
  const points: Point[] = [];
  for (let angle = from; angle <= to + 0.001; angle += stepDegrees) {
    let t = (angle - from) / (to - from);
    if (easeOut) t = 1 - (1 - t) * (1 - t);
    const a = THREE.MathUtils.degToRad(angle);
    points.push([cx + Math.sin(a) * radius, y0 + (y1 - y0) * t, cz - Math.cos(a) * radius]);
  }
  return points;
}

function loop(): Point[] {
  const x = 127, bottom = 1.6, entry = 16, top = 7.5;
  const outline: [number, number][] = [[x, bottom]];
  const arc = (cx: number, cy: number, r: number, from: number, to: number, step: number) => {
    for (let a = from; a <= to + 0.001; a += step) {
      const rad = THREE.MathUtils.degToRad(a);
      outline.push([cx + Math.cos(rad) * r, cy + Math.sin(rad) * r]);
    }
  };
  const side = bottom + entry;
  arc(x, side, entry, -67.5, -22.5, 22.5);
  arc(x + entry - top, side, top, 0, 180, 45);
  const exit = x + entry - 2 * top + entry;
  arc(exit, side, entry, 202.5, 247.5, 22.5);
  outline.push([exit, bottom], [exit + 6, bottom]);
  return outline.map(([px, py], i) => [px, py, 58.8 + 8.4 * i / (outline.length - 1)]);
}

/** Where the front car stops in the station. */
export const LOAD_POINT = { x: 136, y: 1, z: 112 } as const;

export interface TrackFrame {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  up: THREE.Vector3;
  right: THREE.Vector3;
}

export function makeFrame(): TrackFrame {
  return { position: new THREE.Vector3(), tangent: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3() };
}

export class CoasterTrack {
  readonly count: number;
  readonly length: number;
  readonly position: Float32Array;
  readonly tangent: Float32Array;
  readonly up: Float32Array;
  readonly curvature: Float32Array;
  /** Train speed (m/s) recorded when the train centre passed each sample. */
  readonly designSpeed: Float32Array;
  readonly liftStart: number;
  readonly holdAt: number;
  readonly brakeStart: number;
  readonly tunnel: readonly [number, number];

  constructor() {
    const raw = this.evaluate();
    this.count = raw.length / 3;
    this.length = this.count * TRACK_STEP;
    this.position = raw;
    this.tangent = new Float32Array(raw.length);
    this.curvature = new Float32Array(raw.length);
    this.up = new Float32Array(raw.length);
    this.designSpeed = new Float32Array(this.count);
    const n = this.count;
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      const tx = raw[b * 3] - raw[a * 3], ty = raw[b * 3 + 1] - raw[a * 3 + 1], tz = raw[b * 3 + 2] - raw[a * 3 + 2];
      const l = Math.hypot(tx, ty, tz);
      this.tangent[i * 3] = tx / l; this.tangent[i * 3 + 1] = ty / l; this.tangent[i * 3 + 2] = tz / l;
    }
    for (let i = 0; i < n; i++) {
      const a = (i + n - 1) % n, b = (i + 1) % n;
      for (let k = 0; k < 3; k++) this.curvature[i * 3 + k] = (this.tangent[b * 3 + k] - this.tangent[a * 3 + k]) / (2 * TRACK_STEP);
    }
    this.liftStart = this.nearest(123, 2.4, 112);
    let crest = this.liftStart;
    for (let i = this.liftStart; i < this.liftStart + 400; i++) if (raw[(i % n) * 3 + 1] > raw[crest * 3 + 1]) crest = i % n;
    let hold = crest;
    while (this.tangent[hold * 3 + 1] > -0.42) hold = (hold + 1) % n;
    this.holdAt = hold * TRACK_STEP;
    this.liftStart *= TRACK_STEP;
    this.brakeStart = this.nearest(160, 2, 112) * TRACK_STEP;
    this.tunnel = [this.nearest(65.5, 1.5, 92) * TRACK_STEP, this.nearest(65.5, 1.6, 77) * TRACK_STEP];
    this.recordDesignSpeed();
    this.computeUp();
  }

  /** Dense closed B-spline, resampled at a uniform arc length, starting at the station stop. */
  private evaluate(): Float32Array {
    const dense: number[] = [];
    const m = CONTROL.length;
    const per = 120;
    for (let i = 0; i < m; i++) {
      const p0 = CONTROL[(i + m - 1) % m], p1 = CONTROL[i], p2 = CONTROL[(i + 1) % m], p3 = CONTROL[(i + 2) % m];
      for (let j = 0; j < per; j++) {
        const t = j / per, t2 = t * t, t3 = t2 * t;
        const b0 = (1 - t) ** 3 / 6, b1 = (3 * t3 - 6 * t2 + 4) / 6, b2 = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6, b3 = t3 / 6;
        for (let k = 0; k < 3; k++) dense.push(b0 * p0[k] + b1 * p1[k] + b2 * p2[k] + b3 * p3[k]);
      }
    }
    const denseCount = dense.length / 3;
    const cumulative = new Float64Array(denseCount + 1);
    for (let i = 1; i <= denseCount; i++) {
      const a = (i - 1) * 3, b = (i % denseCount) * 3;
      cumulative[i] = cumulative[i - 1] + Math.hypot(dense[b] - dense[a], dense[b + 1] - dense[a + 1], dense[b + 2] - dense[a + 2]);
    }
    const total = cumulative[denseCount];
    const count = Math.round(total / TRACK_STEP);
    const out = new Float32Array(count * 3);
    let j = 0;
    for (let i = 0; i < count; i++) {
      const target = i / count * total;
      while (cumulative[j + 1] < target) j++;
      const f = (target - cumulative[j]) / (cumulative[j + 1] - cumulative[j]);
      const a = j * 3, b = ((j + 1) % denseCount) * 3;
      for (let k = 0; k < 3; k++) out[i * 3 + k] = dense[a + k] + (dense[b + k] - dense[a + k]) * f;
    }
    // Start the arrays at the station stop so s = 0 is the loading position.
    let start = 0, best = Infinity;
    for (let i = 0; i < count; i++) {
      const d = Math.hypot(out[i * 3] - LOAD_POINT.x, out[i * 3 + 1] - LOAD_POINT.y, out[i * 3 + 2] - LOAD_POINT.z);
      if (d < best) { best = d; start = i; }
    }
    const rotated = new Float32Array(out.length);
    for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) rotated[i * 3 + k] = out[((i + start) % count) * 3 + k];
    return rotated;
  }

  nearest(x: number, y: number, z: number): number {
    let best = 0, distance = Infinity;
    for (let i = 0; i < this.count; i++) {
      const d = Math.hypot(this.position[i * 3] - x, this.position[i * 3 + 1] - y, this.position[i * 3 + 2] - z);
      if (d < distance) { distance = d; best = i; }
    }
    return best;
  }

  wrap(s: number): number {
    return ((s % this.length) + this.length) % this.length;
  }

  /** Interpolated frame at arc length s. */
  frame(s: number, out: TrackFrame): TrackFrame {
    const u = this.wrap(s) / TRACK_STEP;
    const i = Math.floor(u) % this.count, j = (i + 1) % this.count, f = u - Math.floor(u);
    const lerp = (array: Float32Array, target: THREE.Vector3) => target.set(
      array[i * 3] + (array[j * 3] - array[i * 3]) * f,
      array[i * 3 + 1] + (array[j * 3 + 1] - array[i * 3 + 1]) * f,
      array[i * 3 + 2] + (array[j * 3 + 2] - array[i * 3 + 2]) * f,
    );
    lerp(this.position, out.position);
    lerp(this.tangent, out.tangent).normalize();
    lerp(this.up, out.up);
    out.up.addScaledVector(out.tangent, -out.up.dot(out.tangent)).normalize();
    out.right.crossVectors(out.tangent, out.up).normalize();
    return out;
  }

  tangentY(s: number): number {
    const u = this.wrap(s) / TRACK_STEP;
    const i = Math.floor(u) % this.count, j = (i + 1) % this.count, f = u - Math.floor(u);
    return this.tangent[i * 3 + 1] + (this.tangent[j * 3 + 1] - this.tangent[i * 3 + 1]) * f;
  }

  curvatureAt(s: number, out: THREE.Vector3): THREE.Vector3 {
    const u = this.wrap(s) / TRACK_STEP;
    const i = Math.floor(u) % this.count, j = (i + 1) % this.count, f = u - Math.floor(u);
    return out.set(
      this.curvature[i * 3] + (this.curvature[j * 3] - this.curvature[i * 3]) * f,
      this.curvature[i * 3 + 1] + (this.curvature[j * 3 + 1] - this.curvature[i * 3 + 1]) * f,
      this.curvature[i * 3 + 2] + (this.curvature[j * 3 + 2] - this.curvature[i * 3 + 2]) * f,
    );
  }

  private recordDesignSpeed(): void {
    const sim = new TrainSim(this);
    sim.dispatch();
    const seen = new Uint8Array(this.count);
    for (let step = 0; step < 240 * 400 && sim.phase !== "arrived"; step++) {
      sim.step(SUBSTEP);
      const i = Math.floor(this.wrap(sim.carS(2)) / TRACK_STEP) % this.count;
      this.designSpeed[i] = sim.speed;
      seen[i] = 1;
    }
    // Fill samples the centre car never reached (it stops behind the front car).
    for (let i = 0; i < this.count; i++) {
      if (seen[i]) continue;
      let k = i;
      while (!seen[k]) k = (k + this.count - 1) % this.count;
      this.designSpeed[i] = this.designSpeed[k];
    }
  }

  /** Banks every section so the net force points through the seat, like a real heartline-designed track. */
  private computeUp(): void {
    const n = this.count;
    const t = new THREE.Vector3(), nominal = new THREE.Vector3(0, 1, 0), world = new THREE.Vector3();
    const nominals = new Float32Array(n * 3);
    // Two passes so the relaxed frame is continuous where the closed track meets itself.
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) {
        t.fromArray(this.tangent, i * 3);
        nominal.addScaledVector(t, -nominal.dot(t)).normalize();
        world.set(0, 1, 0).addScaledVector(t, -t.y);
        if (world.length() > 0.22) {
          world.normalize();
          if (world.dot(nominal) < 0) world.negate();
          nominal.lerp(world, 0.04).addScaledVector(t, -nominal.dot(t)).normalize();
        }
        nominal.toArray(nominals, i * 3);
      }
    }
    const banks = new Float32Array(n);
    const kappa = new THREE.Vector3(), force = new THREE.Vector3(), right = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      t.fromArray(this.tangent, i * 3);
      nominal.fromArray(nominals, i * 3);
      right.crossVectors(t, nominal);
      kappa.fromArray(this.curvature, i * 3);
      const v = this.designSpeed[i];
      force.copy(kappa).multiplyScalar(v * v).y += GRAVITY;
      const lateral = force.dot(right);
      const normal = force.dot(nominal);
      banks[i] = THREE.MathUtils.clamp(Math.atan2(lateral, Math.max(Math.abs(normal), 0.45 * GRAVITY)), -1.75, 1.75);
    }
    // Smooth the roll so it never snaps; three box passes approximate a Gaussian.
    const radius = 10;
    let source = banks, target = new Float32Array(n);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let k = -radius; k <= radius; k++) sum += source[(i + k + n) % n];
        target[i] = sum / (radius * 2 + 1);
      }
      [source, target] = [target, source];
    }
    for (let i = 0; i < n; i++) {
      t.fromArray(this.tangent, i * 3);
      nominal.fromArray(nominals, i * 3);
      nominal.applyAxisAngle(t, source[i]).toArray(this.up, i * 3);
    }
  }
}

export type TrainPhase = "loading" | "dispatch" | "lift" | "hold" | "run" | "brake" | "arrived";

export interface CarForces {
  vertical: number;
  lateral: number;
  longitudinal: number;
}

/** Rigid-train physics along the track at a fixed internal time step. */
export class TrainSim {
  phase: TrainPhase = "loading";
  /** Arc length of the front car's centre. */
  s = 0;
  speed = 0;
  acceleration = 0;
  holdRemaining = 0;
  /** Seconds the train needed help from the safety tyres outside stations (should stay 0). */
  stalled = 0;
  private accumulator = 0;
  private readonly kappa = new THREE.Vector3();
  private readonly frameScratch = makeFrame();

  constructor(private readonly track: CoasterTrack) {}

  carS(index: number): number {
    return this.track.wrap(this.s - index * CAR_SPACING);
  }

  dispatch(): void {
    this.phase = "dispatch";
    this.s = 0;
    this.speed = 0;
    this.stalled = 0;
  }

  reset(): void {
    this.phase = "loading";
    this.s = 0;
    this.speed = 0;
    this.acceleration = 0;
    this.accumulator = 0;
  }

  update(dt: number): void {
    this.accumulator += Math.min(dt, 0.1);
    while (this.accumulator >= SUBSTEP) {
      this.accumulator -= SUBSTEP;
      this.step(SUBSTEP);
    }
  }

  step(h: number): void {
    const before = this.speed;
    const track = this.track;
    switch (this.phase) {
      case "loading":
      case "arrived":
        this.speed = 0;
        break;
      case "dispatch":
        this.speed = Math.min(DISPATCH_SPEED, this.speed + 1.6 * h);
        if (this.s >= track.liftStart) this.phase = "lift";
        break;
      case "lift": {
        // The chain eases the train over the crest so it creeps to the edge.
        const ease = THREE.MathUtils.smoothstep(this.s, track.holdAt - 9, track.holdAt);
        const target = THREE.MathUtils.lerp(LIFT_SPEED, 0.6, ease);
        this.speed += THREE.MathUtils.clamp(target - this.speed, -2 * h, 2 * h);
        if (this.s >= track.holdAt) {
          this.phase = "hold";
          this.holdRemaining = HOLD_SECONDS;
        }
        break;
      }
      case "hold":
        // The holding brake stops the front row hanging over the drop, then lets go.
        this.speed = Math.max(0, this.speed - 1.5 * h);
        this.holdRemaining -= h;
        if (this.holdRemaining <= 0) this.phase = "run";
        break;
      default: {
        let grade = 0;
        for (let i = 0; i < CARS; i++) grade += track.tangentY(this.carS(i));
        grade /= CARS;
        const v = this.speed;
        this.speed += (-GRAVITY * grade - ROLLING * GRAVITY - AIR_DRAG * v * v) * h;
        // Release tyres nudge the train until gravity takes over below the crest.
        if (this.phase === "run" && this.s < track.holdAt + 8 && this.speed < 1.2) this.speed = Math.max(this.speed, v + 0.8 * h);
        if (this.phase === "run" && this.s >= track.brakeStart && this.s < track.brakeStart + 30) this.phase = "brake";
        if (this.phase === "brake") {
          const remaining = Math.max(0, track.length - this.s);
          const target = Math.min(7, Math.max(0.35, Math.sqrt(2 * 1.6 * remaining)));
          if (this.speed > target) this.speed = Math.max(target, this.speed - 9 * h);
          if (this.speed < 0.35 && remaining > 0.05) this.speed = 0.35;
          if (remaining < 0.02 || this.s + this.speed * h >= track.length) {
            this.s = 0;
            this.speed = 0;
            this.phase = "arrived";
            this.acceleration = 0;
            return;
          }
        } else if (this.speed < 1 && this.s > track.holdAt + 8) {
          this.stalled += h;
          this.speed = 1;
        }
      }
    }
    this.s += this.speed * h;
    if (this.phase !== "brake" && this.phase !== "arrived") this.s = Math.min(this.s, track.length - 0.01);
    this.acceleration = (this.speed - before) / h;
  }

  /** Specific force felt by riders in a car, in g, along the car's own axes. */
  forces(car: number, out: CarForces): CarForces {
    const frame = this.track.frame(this.carS(car), this.frameScratch);
    this.track.curvatureAt(this.carS(car), this.kappa);
    const v2 = this.speed * this.speed;
    const fx = this.acceleration * frame.tangent.x + v2 * this.kappa.x;
    const fy = this.acceleration * frame.tangent.y + v2 * this.kappa.y + GRAVITY;
    const fz = this.acceleration * frame.tangent.z + v2 * this.kappa.z;
    out.vertical = (fx * frame.up.x + fy * frame.up.y + fz * frame.up.z) / GRAVITY;
    out.lateral = (fx * frame.right.x + fy * frame.right.y + fz * frame.right.z) / GRAVITY;
    out.longitudinal = (fx * frame.tangent.x + fy * frame.tangent.y + fz * frame.tangent.z) / GRAVITY;
    return out;
  }
}
