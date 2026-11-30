import * as THREE from "three";
import { PARK } from "./tivoli-layout";
import { Builder, Bulbs, addLegs, addRider, signMesh, signTexture, SEATED_EYE, SEATED_HIP } from "./tivoli-kit";
import type { Ride, RideHud, RideInput, RideSound } from "./tivoli-kit";

const BASE = PARK.ground;
const TAU = Math.PI * 2;
const GRAVITY = 9.81;
const smooth = (x: number) => THREE.MathUtils.smoothstep(x, 0, 1);
const smoother = (x: number) => THREE.MathUtils.smootherstep(x, 0, 1);
const RAINBOW = [0xe23b3b, 0xf29b30, 0xf4d03f, 0x4cb860, 0x3f8fd8, 0x8e5bd0, 0xe85aa8, 0x2fb3b3];
/** Himlahjulet's revolution: half a turn up, a pause at the top, half a turn down (about 9 km/h at the rim). */
const WHEEL_HALF = 28;
const WHEEL_TOP = 3 + WHEEL_HALF;
const WHEEL_DOWN = WHEEL_TOP + 8;

/** Shared cycle: rides wait, run a program, and stop. NPC riders loop forever. */
abstract class TimedRide {
  riding = false;
  finished = false;
  readonly hud: RideHud = { status: "", speed: 0, height: 0 };
  readonly sound: RideSound = { wind: 0, rumble: 0, clicks: 0, scream: false };
  protected running = false;
  /** Seconds into the current program. */
  protected t = 0;
  private wait = 2;
  private doneTimer = 0;
  private done = false;
  protected abstract readonly npcWait: number;

  get canLeave(): boolean { return this.riding && !this.running; }

  board(): void {
    this.riding = true;
    this.finished = false;
    this.running = false;
    this.done = false;
    this.t = 0;
    this.wait = 3;
    this.doneTimer = 0;
    this.prepare();
  }

  leave(): void {
    this.riding = false;
    this.finished = false;
    if (!this.running) { this.wait = this.npcWait; this.done = false; }
    this.prepare();
  }

  protected prepare(): void {}

  /** Ends the program; the player's ride is over shortly after. */
  protected complete(): void {
    this.running = false;
    this.done = true;
    this.doneTimer = 0;
    if (!this.riding) { this.wait = this.npcWait; this.done = false; }
  }

  protected tick(dt: number): void {
    this.sound.scream = false;
    this.sound.cue = undefined;
    if (this.running) this.t += dt;
    else if (this.done) {
      this.doneTimer += dt;
      if (this.doneTimer > 1.3) this.finished = true;
    } else {
      this.wait -= dt;
      if (this.wait <= 0) {
        this.running = true;
        this.t = 0;
        this.sound.cue = "bell";
      }
    }
  }
}

function worldPoint(object: THREE.Object3D, x: number, y: number, z: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(x, y, z).applyMatrix4(object.matrixWorld);
}

function worldQuaternion(object: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion {
  return object.getWorldQuaternion(out);
}

// ---------------------------------------------------------------------------------------------

/** "Himlahjulet": a 34 m Ferris wheel with 16 swinging open gondolas. */
export class FerrisWheel extends TimedRide implements Ride {
  readonly id = "wheel";
  readonly name = "Himlahjulet";
  readonly tagline = "Pariserhjul · 34 meter · utsikt över hela Grönved";
  readonly group = new THREE.Group();
  readonly entrance = new THREE.Vector3(72, BASE, 140.6);
  readonly exit = new THREE.Vector3(79, BASE, 141.6);
  readonly exitHeading = 0;
  readonly vibration = 0.0012;
  readonly fovBoost = 0.15;
  protected readonly npcWait = 0;
  static readonly CENTER = new THREE.Vector3(72, BASE + 19, 132);
  static readonly RADIUS = 15;
  private readonly wheel = new THREE.Group();
  private readonly gondolas: THREE.Group[] = [];
  private readonly swing: { angle: number; velocity: number }[] = [];
  private readonly bulbs = new Bulbs(900, 0.08);
  private angle = 0;
  private omega = 0.07;
  private player = 0;
  private start = 0;
  private readonly count = 16;
  private readonly seatLocal = new THREE.Vector3(0.35, -2.52, -0.5);

  constructor() {
    super();
    this.group.name = "Himlahjulet";
    this.buildStructure();
    this.wheel.position.copy(FerrisWheel.CENTER);
    this.group.add(this.wheel);
    this.buildWheel();
    for (let i = 0; i < this.count; i++) {
      const gondola = this.buildGondola(i);
      this.gondolas.push(gondola);
      this.swing.push({ angle: 0, velocity: 0 });
      this.group.add(gondola);
    }
    this.place(0);
  }

  protected prepare(): void {
    if (!this.riding) return;
    // The gondola nearest the platform becomes the player's; turn the wheel so it is exactly at the bottom.
    let best = 0, distance = Infinity;
    for (let i = 0; i < this.count; i++) {
      const a = this.angle + i * TAU / this.count;
      const d = Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2)));
      if (d < distance) { distance = d; best = i; }
    }
    this.player = best;
    this.angle = this.start = -Math.PI / 2 - best * TAU / this.count;
    this.omega = 0;
    for (const s of this.swing) s.angle = s.velocity = 0;
    this.place(0);
  }

  update(dt: number, elapsed: number, _input: RideInput | null): void {
    void _input;
    this.tick(dt);
    const before = this.angle;
    if (this.riding) {
      const t = this.t;
      if (this.running) {
        const target = t < 3 ? 0 : t < WHEEL_TOP ? Math.PI * smooth((t - 3) / WHEEL_HALF)
          : t < WHEEL_DOWN ? Math.PI : Math.PI + Math.PI * smooth((t - WHEEL_DOWN) / WHEEL_HALF);
        this.angle = this.start + target;
        if (t >= WHEEL_DOWN + WHEEL_HALF) { this.angle = this.start + TAU; this.complete(); }
      }
    } else this.angle += 0.07 * dt;
    const omega = dt > 0 ? (this.angle - before) / dt : this.omega;
    const alpha = dt > 0 ? (omega - this.omega) / dt : 0;
    this.omega = omega;
    this.place(dt, alpha, elapsed);
    this.bulbs.update(elapsed, this.night);
    const pivot = this.pivotAngle(this.player);
    const height = FerrisWheel.CENTER.y - BASE + Math.sin(pivot) * FerrisWheel.RADIUS - 2.5;
    this.hud.height = height;
    this.hud.speed = Math.abs(omega) * FerrisWheel.RADIUS;
    const t = this.t;
    this.hud.status = !this.running ? (this.finished || t > 0 ? "Framme · Gondolen öppnas" : "Gondolen stängs · Snart börjar vi")
      : t < 3 ? "Gondolen stängs · Snart börjar vi"
      : t < WHEEL_TOP ? `Uppåt … ${Math.round(height)} meter`
      : t < WHEEL_DOWN ? "Högst upp! Utsikt över hela Grönved och Norrhamn"
      : `Nedåt … ${Math.round(height)} meter`;
    this.sound.wind = THREE.MathUtils.clamp((height - 12) / 30, 0, 0.35);
    this.sound.rumble = Math.abs(omega) > 0.01 ? 0.08 : 0;
    this.sound.clicks = 0;
  }
  night = 0;

  private pivotAngle(i: number): number { return this.angle + i * TAU / this.count; }

  private place(dt: number, alpha = 0, elapsed = 0): void {
    this.wheel.rotation.z = this.angle;
    for (let i = 0; i < this.count; i++) {
      const a = this.pivotAngle(i);
      const gondola = this.gondolas[i];
      gondola.position.set(FerrisWheel.CENTER.x + Math.cos(a) * FerrisWheel.RADIUS, FerrisWheel.CENTER.y + Math.sin(a) * FerrisWheel.RADIUS, FerrisWheel.CENTER.z);
      // Gondolas swing against the wheel's tangential acceleration and sway gently in the wind.
      const ax = -Math.sin(a) * alpha * FerrisWheel.RADIUS;
      const s = this.swing[i];
      if (dt > 0) {
        const target = -Math.atan(ax / GRAVITY) + Math.sin(elapsed * 0.7 + i * 1.7) * 0.025;
        s.velocity += ((target - s.angle) * 9 - s.velocity * 1.2) * dt;
        s.angle += s.velocity * dt;
      }
      gondola.rotation.z = s.angle;
    }
    this.group.updateMatrixWorld(true);
  }

  eye(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    const g = this.gondolas[this.player];
    worldPoint(g, this.seatLocal.x, this.seatLocal.y + SEATED_EYE, this.seatLocal.z + 0.06, position);
    worldQuaternion(g, orientation);
  }

  seat(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    const g = this.gondolas[this.player];
    worldPoint(g, this.seatLocal.x, this.seatLocal.y - SEATED_HIP, this.seatLocal.z, position);
    worldQuaternion(g, orientation);
  }

  chase(camera: THREE.PerspectiveCamera, dt: number): void {
    const goal = new THREE.Vector3(72, BASE + 9, 168);
    camera.position.lerp(goal, dt > 0 ? 1 - Math.exp(-dt * 2) : 1);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.gondolas[this.player].position.clone().add(new THREE.Vector3(0, -2, 0)));
  }

  solidAt(x: number, y: number, z: number, radius: number): boolean {
    const c = FerrisWheel.CENTER;
    if (Math.abs(z - c.z) > 2.4 + radius) return false;
    return Math.hypot(x - c.x, y - c.y) < FerrisWheel.RADIUS + 3.2 + radius;
  }

  private buildStructure(): void {
    const b = new Builder();
    const c = FerrisWheel.CENTER;
    const white = 0xf1ede2, steel = 0x6f8fa8;
    for (const side of [-1, 1]) {
      const hub = new THREE.Vector3(c.x, c.y, c.z + side * 2.1);
      for (const leg of [-1, 1]) b.beam(hub, new THREE.Vector3(c.x + leg * 9.6, BASE, c.z + side * 3.4), 0.36, white, "paint", 12);
      for (let k = 1; k < 4; k++) {
        const f = k / 4;
        const left = hub.clone().lerp(new THREE.Vector3(c.x - 9.6, BASE, c.z + side * 3.4), f);
        const right = hub.clone().lerp(new THREE.Vector3(c.x + 9.6, BASE, c.z + side * 3.4), f);
        b.beam(left, right, 0.12, white, "paint");
      }
    }
    b.beam(new THREE.Vector3(c.x, c.y, c.z - 2.4), new THREE.Vector3(c.x, c.y, c.z + 2.4), 0.45, steel, "metal", 14);
    // Boarding platform with stairs, railing and ticket booth.
    const deck = 0x9c7b58;
    b.box(c.x, BASE + 0.42, c.z, 22, 0.84, 9, deck, "wood");
    for (let i = 0; i < 3; i++) b.box(c.x, BASE + 0.14 * (i + 1), c.z + 5.3 - i * 0.4, 4, 0.28 * (i + 1), 0.4, deck, "wood");
    for (const x of [c.x - 11, c.x + 11]) b.box(x, BASE + 1.35, c.z, 0.08, 1, 9, 0xe9d8a6, "metal");
    b.box(c.x - 5.5, BASE + 1.35, c.z + 4.5, 11 - 4, 0.08, 0.08, 0xe9d8a6, "metal");
    b.box(c.x + 7, BASE + 1.35, c.z + 4.5, 8, 0.08, 0.08, 0xe9d8a6, "metal");
    b.box(c.x + 8.5, BASE + 1.94, c.z + 2.6, 2.2, 2.2, 1.8, 0x3f6fa8, "paint");
    b.box(c.x + 8.5, BASE + 3.14, c.z + 2.6, 2.6, 0.2, 2.2, 0xf4d03f, "paint");
    for (const side of [-1, 1]) b.box(c.x + side * 2.8, BASE + 1.45, c.z + 4.9, 0.14, 2.9, 0.14, 0xe9d8a6, "metal");
    this.group.add(b.build("himlahjulet-stativ"));
    const sign = signMesh(signTexture(["HIMLAHJULET", "PARISERHJUL · 34 METER"], { background: "#234f8f", ink: "#ffe08a" }), 6, 1.5);
    sign.position.set(c.x, BASE + 3.6, c.z + 4.9);
    this.group.add(sign);
  }

  private buildWheel(): void {
    const b = new Builder();
    const R = FerrisWheel.RADIUS;
    const white = 0xf4f1e8, blue = 0x3f8fd8;
    for (const z of [-1.1, 1.1]) {
      b.add(new THREE.TorusGeometry(R, 0.14, 8, 120), white, "paint", new THREE.Matrix4().makeTranslation(0, 0, z));
      b.add(new THREE.TorusGeometry(R * 0.55, 0.1, 6, 90), blue, "paint", new THREE.Matrix4().makeTranslation(0, 0, z));
      for (let i = 0; i < this.count; i++) {
        const a = i * TAU / this.count;
        const tip = new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, z);
        b.beam(new THREE.Vector3(Math.cos(a) * 1.3, Math.sin(a) * 1.3, z * 0.6), tip, 0.08, white, "paint");
        const a2 = a + TAU / this.count / 2;
        b.beam(new THREE.Vector3(Math.cos(a) * R * 0.55, Math.sin(a) * R * 0.55, z), new THREE.Vector3(Math.cos(a2) * R, Math.sin(a2) * R, z), 0.05, blue, "paint");
        b.beam(new THREE.Vector3(Math.cos(a2) * R * 0.55, Math.sin(a2) * R * 0.55, z), new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, z), 0.05, blue, "paint");
      }
    }
    for (let i = 0; i < this.count; i++) {
      const a = i * TAU / this.count;
      b.beam(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, -1.25), new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 1.25), 0.09, 0x9aa3a8, "metal");
    }
    b.cylinder(0, 0, 0, 1.3, 2.6, 0xd9b44a, "metal", Math.PI / 2);
    b.cylinder(0, 0, 0, 0.6, 3.4, 0x9aa3a8, "metal", Math.PI / 2);
    this.wheel.add(b.build("himlahjulet-hjul"));
    // Light bulbs along every spoke and both rims, chasing outwards at night.
    for (const z of [-1.3, 1.3]) {
      for (let i = 0; i < this.count; i++) {
        const a = i * TAU / this.count;
        for (let r = 2; r < R; r += 1) this.bulbs.add(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, z), i % 2 ? 3 : 1, Math.round(r));
      }
      for (let k = 0; k < 140; k++) {
        const a = k / 140 * TAU;
        this.bulbs.add(new THREE.Vector3(Math.cos(a) * (R + 0.25), Math.sin(a) * (R + 0.25), z), k % 3 === 0 ? 2 : 0, k);
      }
    }
    this.bulbs.finish();
    this.wheel.add(this.bulbs.mesh);
  }

  private buildGondola(i: number): THREE.Group {
    const b = new Builder();
    const color = RAINBOW[i % RAINBOW.length];
    b.box(0, 0, 0, 0.14, 0.14, 2.5, 0x9aa3a8, "metal");
    b.beam(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, -0.6, 0), 0.06, 0x9aa3a8, "metal");
    b.add(new THREE.ConeGeometry(1.25, 0.55, 8), color, "paint", new THREE.Matrix4().makeTranslation(0, -0.78, 0));
    b.cylinder(0, -1.06, 0, 1.18, 0.1, 0xf4f1e8, "paint");
    // The cabin hangs low enough below the canopy for seated riders to see out under it.
    for (const x of [-0.74, 0.74]) for (const z of [-0.84, 0.84]) b.box(x, -2.0, z, 0.06, 1.9, 0.06, 0xd9b44a, "metal");
    b.box(0, -2.98, 0, 1.6, 0.1, 1.8, 0x6b5a4a, "wood");
    for (const z of [-0.88, 0.88]) {
      b.box(0, -2.6, z, 1.6, 0.7, 0.06, color, "paint");
      b.box(0, -2.22, z, 1.66, 0.06, 0.1, 0xf4f1e8, "paint");
    }
    for (const x of [-0.78, 0.78]) {
      b.box(x, -2.6, 0, 0.06, 0.7, 1.8, color, "paint");
      b.box(x, -2.22, 0, 0.1, 0.06, 1.86, 0xf4f1e8, "paint");
    }
    for (const side of [-1, 1]) {
      b.box(0, -2.62, side * 0.5, 1.4, 0.08, 0.42, 0x8a5a3a, "wood");
      b.box(0, -2.35, side * 0.74, 1.4, 0.5, 0.06, 0x8a5a3a, "wood");
    }
    // Riders, leaving the left seat of the inward bench free for the player.
    let seed = i * 5 + 1;
    for (const [x, z, facing] of [[-0.35, -0.5, 0], [0.35, 0.5, Math.PI], [-0.35, 0.5, Math.PI]] as const) {
      seed++;
      if ((seed + i) % 3 === 0) continue;
      addRider(b, new THREE.Matrix4().makeRotationY(facing).setPosition(x, -2.52, z), seed, "rail", seed % 2 === 0);
    }
    const group = b.build(`gondol-${i + 1}`);
    return group;
  }
}

// ---------------------------------------------------------------------------------------------

type HorseColors = { body: number; mane: number; saddle: number };
const HORSES: HorseColors[] = [
  { body: 0xf4f1e8, mane: 0xd9b44a, saddle: 0xc0392b },
  { body: 0x3b2c22, mane: 0x1a1410, saddle: 0x2e86c1 },
  { body: 0xa0673d, mane: 0xf1e3c0, saddle: 0x27ae60 },
  { body: 0xd8d2c4, mane: 0x6b6b6b, saddle: 0x8e44ad },
  { body: 0x7a4b2a, mane: 0x2a1d14, saddle: 0xf39c12 },
];

function addHorse(b: Builder, matrix: THREE.Matrix4, colors: HorseColors): void {
  const m = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => matrix.clone().multiply(
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  const sphere = new THREE.SphereGeometry(1, 14, 10);
  const leg = new THREE.CylinderGeometry(0.06, 0.05, 1, 8);
  b.add(sphere, colors.body, "paint", m(0, 1.15, 0, 0, 0, 0, 0.3, 0.33, 0.72));
  b.add(sphere, colors.body, "paint", m(0, 1.28, 0.48, 0, 0, 0, 0.27, 0.3, 0.32));
  const neck = new THREE.CylinderGeometry(0.13, 0.19, 0.62, 10);
  b.add(neck, colors.body, "paint", m(0, 1.62, 0.66, 0.55));
  b.add(new THREE.BoxGeometry(0.22, 0.25, 0.52), colors.body, "paint", m(0, 1.86, 0.98, 0.6));
  b.add(new THREE.BoxGeometry(0.06, 0.32, 0.5), colors.mane, "paint", m(0, 1.78, 0.6, 0.55));
  for (const side of [-1, 1]) {
    b.add(new THREE.ConeGeometry(0.04, 0.14, 5), colors.body, "paint", m(side * 0.07, 2.08, 0.84, -0.2));
    b.add(sphere, 0x111111, "rough", m(side * 0.1, 1.95, 1.04, 0, 0, 0, 0.03, 0.03, 0.03));
    // Galloping legs: front pair lifted, back pair stretched.
    b.add(leg, colors.body, "paint", m(side * 0.14, 0.95, 0.62, -0.9, 0, 0, 1, 0.5, 1));
    b.add(leg, colors.body, "paint", m(side * 0.14, 0.82, 0.86, 0.5, 0, 0, 1, 0.38, 1));
    b.add(leg, colors.body, "paint", m(side * 0.14, 0.8, -0.58, 0.75, 0, 0, 1, 0.62, 1));
    b.add(leg, colors.body, "paint", m(side * 0.14, 0.5, -0.86, 0.25, 0, 0, 1, 0.35, 1));
    b.add(new THREE.BoxGeometry(0.03, 0.22, 0.05), 0xd9b44a, "metal", m(side * 0.24, 1.25, 0.02));
  }
  b.add(new THREE.ConeGeometry(0.09, 0.7, 8), colors.mane, "paint", m(0, 1.02, -0.86, -2.5));
  b.add(new THREE.BoxGeometry(0.46, 0.09, 0.5), colors.saddle, "cloth", m(0, 1.47, 0.02));
  b.add(new THREE.BoxGeometry(0.5, 0.03, 0.54), 0xd9b44a, "metal", m(0, 1.43, 0.02));
}

/** Classic carousel with galloping horses, mirrors, a striped canopy and organ music. */
export class Carousel extends TimedRide implements Ride {
  readonly id = "carousel";
  readonly name = "Karusellen";
  readonly tagline = "Hästkarusell med orgelmusik";
  readonly group = new THREE.Group();
  readonly entrance = new THREE.Vector3(70, BASE, 159.9);
  readonly exit = new THREE.Vector3(63.5, BASE, 159.4);
  readonly exitHeading = Math.PI;
  readonly vibration = 0.0008;
  readonly fovBoost = 0.25;
  protected readonly npcWait = 6;
  static readonly CENTER = new THREE.Vector3(70, BASE, 170);
  private readonly platform = new THREE.Group();
  private readonly phases: THREE.Group[] = [];
  private readonly bulbs = new Bulbs(700, 0.07);
  private readonly slots: { radius: number; angle: number; phase: number }[] = [];
  private angle = 0;
  private omega = 0;
  night = 0;

  constructor() {
    super();
    this.group.name = "Karusellen";
    this.platform.position.copy(Carousel.CENTER);
    this.group.add(this.platform);
    this.build();
  }

  /** The carousel's angular speed, used for the organ music. */
  get spinning(): number { return this.omega; }

  update(dt: number, elapsed: number, _input: RideInput | null): void {
    void _input;
    this.tick(dt);
    const t = this.t;
    let target = 0;
    if (this.running) {
      target = t < 3 ? 0 : t < 8 ? 0.55 * smooth((t - 3) / 5) : t < 34 ? 0.55 : 0.55 * (1 - smooth((t - 34) / 6));
      if (t >= 40) this.complete();
    }
    this.omega = target;
    this.angle += this.omega * dt;
    this.platform.rotation.y = this.angle;
    for (let k = 0; k < this.phases.length; k++) this.phases[k].position.y = 0.26 * Math.sin(this.angle * 3 + k * TAU / this.phases.length);
    this.group.updateMatrixWorld(true);
    this.bulbs.update(elapsed, this.night);
    this.hud.speed = this.omega * this.slots[0].radius;
    this.hud.height = 1.9;
    this.hud.status = !this.running ? (this.finished || this.t > 0 ? "Karusellen stannar · Tack för åkturen!" : "Sitt upp på hästen · Musiken börjar snart")
      : t < 3 ? "Håll i stången · Nu börjar det!" : t < 34 ? "Rundor till orgelmusik · upp och ner" : "Karusellen saktar in";
    this.sound.wind = 0;
    this.sound.rumble = this.omega > 0.05 ? 0.06 : 0;
    this.sound.clicks = 0;
  }

  private seatMatrix(lift: number): THREE.Matrix4 {
    const slot = this.slots[0];
    const local = new THREE.Matrix4().makeRotationY(slot.angle + Math.PI / 2)
      .setPosition(Math.sin(slot.angle) * slot.radius, 0.45 + lift + this.phases[0].position.y, Math.cos(slot.angle) * slot.radius);
    return this.platform.matrixWorld.clone().multiply(local);
  }

  eye(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    const m = this.seatMatrix(1.47);
    position.set(0, SEATED_EYE + 0.05, 0.05).applyMatrix4(m);
    orientation.setFromRotationMatrix(m);
  }

  seat(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    const m = this.seatMatrix(1.47);
    position.set(0, -SEATED_HIP, 0).applyMatrix4(m);
    orientation.setFromRotationMatrix(m);
  }

  chase(camera: THREE.PerspectiveCamera, dt: number): void {
    camera.position.lerp(new THREE.Vector3(70, BASE + 6.5, 152), dt > 0 ? 1 - Math.exp(-dt * 2) : 1);
    camera.up.set(0, 1, 0);
    camera.lookAt(new THREE.Vector3(0, 0, 0).applyMatrix4(this.seatMatrix(1.4)));
  }

  solidAt(x: number, y: number, z: number, radius: number): boolean {
    return y < BASE + 8.6 + radius && Math.hypot(x - Carousel.CENTER.x, z - Carousel.CENTER.z) < 8.4 + radius;
  }

  private build(): void {
    const fixed = new Builder();
    const spin = new Builder();
    const gold = 0xd9b44a, red = 0xc0392b, cream = 0xf6ecd2;
    spin.cylinder(0, 0.22, 0, 7.8, 0.44, 0x8a5a3a, "wood");
    spin.cylinder(0, 0.22, 0, 7.9, 0.3, red, "paint");
    fixed.cylinder(0, 0.08, 0, 8.6, 0.16, 0x9c968c, "rough");
    // Centre column with mirror panels.
    spin.cylinder(0, 2.7, 0, 1.25, 4.5, cream, "paint");
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      spin.box(Math.sin(a) * 1.27, 2.7, Math.cos(a) * 1.27, 0.5, 1.6, 0.04, 0xbfe3f0, "glass", a);
      spin.box(Math.sin(a) * 1.29, 3.75, Math.cos(a) * 1.29, 0.62, 0.12, 0.06, gold, "metal", a);
    }
    // Striped canopy, valance and crown.
    for (let i = 0; i < 16; i++) {
      const cone = new THREE.ConeGeometry(8.4, 2.7, 4, 1, true, i / 16 * TAU, TAU / 16);
      spin.add(cone, i % 2 ? red : cream, "cloth", new THREE.Matrix4().makeTranslation(0, 6.35, 0));
      const a = (i + 0.5) / 16 * TAU;
      spin.add(new THREE.CircleGeometry(0.55, 10, 0, Math.PI), i % 2 ? cream : red, "cloth",
        new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeRotationZ(Math.PI)).setPosition(Math.sin(a) * 8.2, 5.05, Math.cos(a) * 8.2));
    }
    spin.cylinder(0, 5, 0, 8.3, 0.24, gold, "metal");
    spin.cylinder(0, 7.9, 0, 0.35, 0.8, gold, "metal");
    spin.sphere(0, 8.45, 0, 0.32, gold, "metal");
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * TAU;
      this.bulbs.line([new THREE.Vector3(Math.sin(a) * 1.6, 7.6, Math.cos(a) * 1.6), new THREE.Vector3(Math.sin(a) * 8.1, 5.1, Math.cos(a) * 8.1)], 0.7, [0, 1]);
    }
    for (let k = 0; k < 96; k++) {
      const a = k / 96 * TAU;
      this.bulbs.add(new THREE.Vector3(Math.sin(a) * 8.45, 4.75, Math.cos(a) * 8.45), k % 2 ? 0 : 1, k);
    }
    this.bulbs.finish();
    this.platform.add(this.bulbs.mesh);
    // Horses on two rings in four crank phases, plus two benches.
    const phaseBuilders = [new Builder(), new Builder(), new Builder(), new Builder()];
    const rings: [number, number][] = [[6.3, 10], [4.5, 6]];
    let index = 0;
    for (const [radius, count] of rings) {
      for (let i = 0; i < count; i++) {
        const angle = i / count * TAU + (radius < 5 ? 0.3 : 0);
        const phase = index % 4;
        this.slots.push({ radius, angle, phase });
        const local = new THREE.Matrix4().makeRotationY(angle + Math.PI / 2).setPosition(Math.sin(angle) * radius, 0.45, Math.cos(angle) * radius);
        addHorse(phaseBuilders[phase], local, HORSES[index % HORSES.length]);
        spin.beam(new THREE.Vector3(Math.sin(angle) * radius, 0.44, Math.cos(angle) * radius).addScaledVector(new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle)), 0.02),
          new THREE.Vector3(Math.sin(angle) * radius, 5, Math.cos(angle) * radius), 0.04, gold, "metal");
        if (index !== 0 && index % 3 !== 1) addRider(phaseBuilders[phase], local.clone().multiply(new THREE.Matrix4().makeTranslation(0, 1.47, 0)), index * 3 + 2, "horse", index % 2 === 0);
        index++;
      }
    }
    for (const angle of [TAU * 0.25, TAU * 0.75]) {
      const local = new THREE.Matrix4().makeRotationY(angle + Math.PI / 2).setPosition(Math.sin(angle) * 3.4, 0.45, Math.cos(angle) * 3.4);
      const bench = (x: number, y: number, z: number, sx: number, sy: number, sz: number, color: number) =>
        spin.add(new THREE.BoxGeometry(sx, sy, sz), color, "paint", local.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)));
      bench(0, 0.45, 0, 1.5, 0.12, 0.6, red);
      bench(0, 0.8, -0.32, 1.6, 0.8, 0.1, gold);
      bench(0, 0.25, 0, 1.5, 0.4, 0.5, cream);
      addRider(spin, local.clone().multiply(new THREE.Matrix4().makeTranslation(0.35, 0.51, 0)), angle * 9, "rail", true);
    }
    for (let k = 0; k < 4; k++) {
      const group = phaseBuilders[k].build(`karusell-fas-${k}`);
      this.phases.push(group);
      this.platform.add(group);
    }
    this.platform.add(spin.build("karusell-snurr"));
    // Low fence with a gate toward the promenade.
    for (let i = 0; i < 40; i++) {
      const a = i / 40 * TAU;
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.22) continue;
      fixed.box(Math.sin(a) * 9.2, 0.5, Math.cos(a) * 9.2, 0.08, 1, 0.08, gold, "metal");
      fixed.box(Math.sin(a + TAU / 80) * 9.2, 0.95, Math.cos(a + TAU / 80) * 9.2, 1.45, 0.06, 0.06, gold, "metal", a + TAU / 80);
    }
    const base = fixed.build("karusell-staket");
    base.position.copy(Carousel.CENTER);
    this.group.add(base);
    const sign = signMesh(signTexture(["KARUSELLEN"], { background: "#8e1b2b", ink: "#ffe08a" }), 4.4, 1.1);
    sign.position.set(Carousel.CENTER.x, BASE + 2.2, Carousel.CENTER.z - 9.35);
    sign.rotation.y = Math.PI;
    this.group.add(sign);
    for (const x of [-2.6, 2.6]) {
      const post = new Builder().box(x, 1.1, -9.3, 0.14, 2.2, 0.14, gold, "metal").build("karusell-skyltstolpe");
      post.position.copy(Carousel.CENTER);
      this.group.add(post);
    }
  }
}

// ---------------------------------------------------------------------------------------------

/** "Stjärnflygaren": a chain-swing carousel that climbs a 62 m tower while it spins. */
export class StarFlyer extends TimedRide implements Ride {
  readonly id = "flyer";
  readonly name = "Stjärnflygaren";
  readonly tagline = "Kättingflygare · 55 meter upp i luften";
  readonly group = new THREE.Group();
  readonly entrance = new THREE.Vector3(172, BASE, 143.4);
  readonly exit = new THREE.Vector3(166, BASE, 143.6);
  readonly exitHeading = 0;
  readonly vibration = 0.0015;
  readonly fovBoost = 0.45;
  protected readonly npcWait = 7;
  static readonly CENTER = new THREE.Vector3(172, BASE, 132);
  private readonly carriage = new THREE.Group();
  private readonly swings: THREE.Group[] = [];
  private readonly seats: THREE.Group[] = [];
  private readonly bulbs = new Bulbs(400, 0.08);
  private readonly arm = 4.3;
  private readonly chain = 5.2;
  private height = 6.6;
  private theta = 0;
  private omega = 0;
  private phi = 0;
  private phiVelocity = 0;
  private psi = 0;
  private psiVelocity = 0;
  night = 0;

  constructor(bulbs: Bulbs) {
    super();
    this.group.name = "Stjärnflygaren";
    this.build(bulbs);
    this.carriage.position.set(StarFlyer.CENTER.x, BASE + this.height, StarFlyer.CENTER.z);
    this.group.add(this.carriage);
    this.pose();
  }

  protected prepare(): void {
    if (!this.riding) return;
    this.height = 6.6;
    this.omega = this.phi = this.phiVelocity = this.psi = this.psiVelocity = 0;
    this.pose();
  }

  update(dt: number, elapsed: number, _input: RideInput | null): void {
    void _input;
    this.tick(dt);
    const t = this.t;
    let omega = 0, height = 6.6;
    if (this.running) {
      omega = t < 3 ? 0 : t < 9 ? 0.85 * smooth((t - 3) / 6) : t < 41 ? 0.85 + 0.17 * smooth((t - 9) / 12) * (1 - smooth((t - 29) / 12)) : 0.85 * (1 - smooth((t - 41) / 8));
      height = t < 9 ? 6.6 : t < 21 ? 6.6 + 48.4 * smoother((t - 9) / 12) : t < 29 ? 55 : t < 41 ? 55 - 48.4 * smoother((t - 29) / 12) : 6.6;
      if (t >= 49) this.complete();
    }
    const alpha = dt > 0 ? (omega - this.omega) / dt : 0;
    this.omega = omega;
    this.height = height;
    this.theta += omega * dt;
    // Conical pendulum: the seats swing out until gravity balances the centripetal pull.
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const radius = this.arm + this.chain * Math.sin(this.phi);
      const phiAcc = (omega * omega * radius * Math.cos(this.phi) - GRAVITY * Math.sin(this.phi)) / this.chain - 1.1 * this.phiVelocity;
      this.phiVelocity += phiAcc * h;
      this.phi += this.phiVelocity * h;
      const psiAcc = (-GRAVITY * Math.sin(this.psi) - alpha * radius * Math.cos(this.psi)) / this.chain - 1.6 * this.psiVelocity;
      this.psiVelocity += psiAcc * h;
      this.psi += this.psiVelocity * h;
    }
    this.pose(elapsed);
    this.bulbs.update(elapsed, this.night);
    const radius = this.arm + this.chain * Math.sin(this.phi);
    const seatHeight = this.height - this.chain * Math.cos(this.phi) - 0.55;
    this.hud.speed = omega * radius;
    this.hud.height = seatHeight;
    this.hud.status = !this.running ? (this.finished || this.t > 0 ? "Landat · Tack för flygturen!" : "Spänn fast kedjan · Snart lyfter vi")
      : t < 9 ? "Gungorna svänger ut …" : t < 21 ? `Uppåt mot himlen · ${Math.round(seatHeight)} meter`
      : t < 29 ? "55 meter upp! Titta ner om du vågar" : t < 41 ? "Nedåt i spiral" : "Snurren saktar in";
    this.sound.wind = THREE.MathUtils.clamp(this.hud.speed / 9, 0, 1) * 0.75 + THREE.MathUtils.clamp(seatHeight / 60, 0, 0.25);
    this.sound.rumble = this.running ? 0.12 : 0;
    this.sound.clicks = 0;
  }

  private pose(elapsed = 0): void {
    this.carriage.position.y = BASE + this.height;
    this.carriage.rotation.y = this.theta;
    for (let i = 0; i < this.swings.length; i++) {
      const wobble = Math.sin(elapsed * 1.3 + i * 2.1) * 0.02 * Math.min(1, this.omega);
      this.swings[i].quaternion.setFromEuler(new THREE.Euler(this.psi + wobble, 0, this.phi, "ZXY"));
    }
    this.group.updateMatrixWorld(true);
  }

  eye(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    worldPoint(this.seats[0], 0, SEATED_EYE, 0.06, position);
    worldQuaternion(this.seats[0], orientation);
  }

  seat(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    worldPoint(this.seats[0], 0, -SEATED_HIP, 0, position);
    worldQuaternion(this.seats[0], orientation);
  }

  chase(camera: THREE.PerspectiveCamera, dt: number): void {
    const target = new THREE.Vector3();
    worldPoint(this.seats[0], 0, 0, 0, target);
    const goal = new THREE.Vector3(StarFlyer.CENTER.x, Math.max(BASE + 8, target.y + 4), StarFlyer.CENTER.z + 30);
    camera.position.lerp(goal, dt > 0 ? 1 - Math.exp(-dt * 2) : 1);
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
  }

  solidAt(x: number, y: number, z: number, radius: number): boolean {
    const d = Math.hypot(x - StarFlyer.CENTER.x, z - StarFlyer.CENTER.z);
    if (d < 1.4 + radius && y < BASE + 64 + radius) return true;
    return d < 10 + radius && Math.abs(y - (BASE + this.height - 2.5)) < 3.5 + radius;
  }

  private build(bulbs: Bulbs): void {
    const c = StarFlyer.CENTER;
    const b = new Builder();
    const white = 0xf4f1e8, blue = 0x2c4f9e, gold = 0xf2c14e;
    b.cylinder(c.x, BASE + 31, c.z, 0.85, 62, white, "paint");
    b.cylinder(c.x, BASE + 1.6, c.z, 2.7, 3.2, blue, "paint");
    b.cylinder(c.x, BASE + 3.3, c.z, 2.9, 0.2, gold, "metal");
    b.cylinder(c.x, BASE + 0.06, c.z, 10.4, 0.12, 0x9c968c, "rough");
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU;
      b.add(new THREE.ConeGeometry(0.5, 2.4, 4), gold, "metal", new THREE.Matrix4().makeRotationZ(Math.PI / 2).premultiply(new THREE.Matrix4().makeRotationY(-a)).setPosition(c.x + Math.cos(a) * 1.4, BASE + 63.2, c.z + Math.sin(a) * 1.4));
    }
    b.sphere(c.x, BASE + 63.2, c.z, 1.1, gold, "metal");
    b.sphere(c.x, BASE + 64.6, c.z, 0.35, 0xff3b30, "glow");
    // Fence around the swing circle with a gate to the south.
    for (let i = 0; i < 64; i++) {
      const a = i / 64 * TAU;
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.12) continue;
      const x = c.x + Math.sin(a) * 10.4, z = c.z + Math.cos(a) * 10.4;
      b.box(x, BASE + 0.55, z, 0.08, 1.1, 0.08, 0x2c4f9e, "metal");
      b.box(c.x + Math.sin(a + TAU / 128) * 10.4, BASE + 1.05, c.z + Math.cos(a + TAU / 128) * 10.4, 1.05, 0.06, 0.06, 0x2c4f9e, "metal", a + TAU / 128);
    }
    this.group.add(b.build("stjärnflygaren-torn"));
    for (let y = 4; y < 61; y += 0.45) {
      const a = y * 0.9;
      bulbs.add(new THREE.Vector3(c.x + Math.sin(a) * 0.92, BASE + y, c.z + Math.cos(a) * 0.92), Math.floor(y) % 2 ? 3 : 0, Math.round(y / 0.45));
    }
    const sign = signMesh(signTexture(["STJÄRNFLYGAREN", "55 METER · KÄTTINGFLYGARE"], { background: "#1f3a7a", ink: "#ffe08a" }), 5, 1.25);
    sign.position.set(c.x, BASE + 2.2, c.z + 2.75);
    this.group.add(sign);
    // Spinning crown with arms.
    const crown = new Builder();
    crown.cylinder(0, 0, 0, 4.7, 0.6, blue, "paint");
    crown.cylinder(0, 0.4, 0, 1.25, 1.4, white, "paint");
    crown.add(new THREE.ConeGeometry(4.9, 1.4, 24), gold, "paint", new THREE.Matrix4().makeTranslation(0, 1, 0));
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      crown.beam(new THREE.Vector3(Math.cos(a) * 1.2, -0.2, Math.sin(a) * 1.2), new THREE.Vector3(Math.cos(a) * this.arm, -0.25, Math.sin(a) * this.arm), 0.1, white, "paint");
      crown.add(new THREE.ConeGeometry(0.35, 0.5, 5), gold, "metal", new THREE.Matrix4().makeRotationZ(Math.PI).setPosition(Math.cos(a) * 4.7, -0.5, Math.sin(a) * 4.7));
    }
    this.carriage.add(crown.build("stjärnflygaren-krona"));
    for (let k = 0; k < 72; k++) {
      const a = k / 72 * TAU;
      this.bulbs.add(new THREE.Vector3(Math.cos(a) * 4.78, 0.05, Math.sin(a) * 4.78), k % 2 ? 1 : 5, k);
    }
    this.bulbs.finish();
    this.carriage.add(this.bulbs.mesh);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      const pivot = new THREE.Group();
      pivot.position.set(Math.cos(a) * this.arm, -0.25, Math.sin(a) * this.arm);
      pivot.rotation.y = -a;
      const swing = new THREE.Group();
      pivot.add(swing);
      const seat = new THREE.Group();
      // Seats hang at the chain's end and face the direction of travel (local -z).
      seat.position.set(0, -this.chain - 0.06, 0);
      seat.rotation.y = Math.PI;
      swing.add(seat);
      const s = new Builder();
      for (const z of [-0.28, 0.28]) s.beam(new THREE.Vector3(0, 0, z), new THREE.Vector3(0, -this.chain, z), 0.018, 0xc8ccd0, "metal", 6);
      s.box(0, -this.chain - 0.12, 0, 0.62, 0.08, 0.66, RAINBOW[i % RAINBOW.length], "paint");
      s.box(0, -this.chain + 0.2, 0.3, 0.62, 0.7, 0.07, RAINBOW[i % RAINBOW.length], "paint");
      s.beam(new THREE.Vector3(-0.3, -this.chain - 0.12, -0.32), new THREE.Vector3(0.3, -this.chain - 0.12, -0.32), 0.03, 0xd9d9d9, "metal");
      s.beam(new THREE.Vector3(0, -this.chain + 0.25, 0.3), new THREE.Vector3(0, -this.chain + 0.25, -0.25), 0.025, 0xd9d9d9, "metal");
      if (i !== 0 && i % 4 !== 2) addRider(s, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, -this.chain - 0.06, 0), i * 7 + 1, i % 2 ? "up" : "rail", i % 3 === 0);
      swing.add(s.build(`gunga-${i + 1}`));
      if (i === 0) {
        const legs = new Builder();
        addLegs(legs, new THREE.Matrix4().makeTranslation(0, 0.02, 0.02));
        const mesh = legs.build("egna-ben");
        mesh.visible = false;
        seat.add(mesh);
        this.firstPersonLegs = mesh;
      }
      this.swings.push(swing);
      this.seats.push(seat);
      this.carriage.add(pivot);
    }
  }
  private firstPersonLegs: THREE.Object3D | null = null;
  get firstPerson(): THREE.Object3D | undefined { return this.firstPersonLegs ?? undefined; }
}

// ---------------------------------------------------------------------------------------------

/** "Fritt fall": a 72 m drop tower whose seats tilt forward before the drop. */
export class DropTower extends TimedRide implements Ride {
  readonly id = "drop";
  readonly name = "Fritt fall";
  readonly tagline = "Frittfallstorn · 64 meter · stolarna tippar framåt";
  readonly group = new THREE.Group();
  readonly entrance = new THREE.Vector3(176, BASE, 165.6);
  readonly exit = new THREE.Vector3(170.5, BASE, 165.2);
  readonly exitHeading = Math.PI;
  readonly vibration = 0.004;
  readonly fovBoost = 1;
  protected readonly npcWait = 8;
  static readonly CENTER = new THREE.Vector3(176, BASE, 174);
  private readonly ring = new THREE.Group();
  private readonly tilts: THREE.Group[] = [];
  private readonly bulbs = new Bulbs(160, 0.08);
  private y = 1.1;
  private velocity = 0;
  private tilt = 0;
  private stage: "board" | "up" | "top" | "tilt" | "wait" | "fall" | "brake" | "lower" = "board";
  private stageTime = 0;
  private suspense = 2;
  night = 0;
  private firstPersonLegs: THREE.Object3D | null = null;
  get firstPerson(): THREE.Object3D | undefined { return this.firstPersonLegs ?? undefined; }

  constructor(bulbs: Bulbs) {
    super();
    this.group.name = "Fritt fall";
    this.build(bulbs);
    this.group.add(this.ring);
    this.pose();
  }

  protected prepare(): void {
    if (!this.riding) return;
    this.y = 1.1;
    this.velocity = 0;
    this.tilt = 0;
    this.stage = "board";
    this.stageTime = 0;
    this.pose();
  }

  private next(stage: DropTower["stage"]): void {
    this.stage = stage;
    this.stageTime = 0;
  }

  update(dt: number, elapsed: number, _input: RideInput | null): void {
    void _input;
    this.tick(dt);
    if (!this.running) {
      if (this.stage !== "board" && !this.riding) this.prepareIdle();
    } else {
      this.stageTime += dt;
      const s = this.stageTime;
      switch (this.stage) {
        case "board": if (s > 3) this.next("up"); break;
        case "up":
          this.y = 1.1 + 62.9 * smoother(s / 14);
          if (s >= 14) this.next("top");
          break;
        case "top": if (s > 2) this.next("tilt"); break;
        case "tilt":
          this.tilt = 0.46 * smooth(s / 1.2);
          if (s >= 1.2) { this.next("wait"); this.suspense = 1.2 + Math.random() * 2.4; }
          break;
        case "wait":
          if (s >= this.suspense) { this.next("fall"); this.sound.scream = true; this.sound.cue = "release"; }
          break;
        case "fall": {
          // Free fall with a touch of air drag, then magnetic brakes.
          this.velocity += (-GRAVITY + 0.002 * this.velocity * this.velocity) * dt;
          this.y += this.velocity * dt;
          if (this.y <= 33) { this.next("brake"); this.sound.cue = "brake"; }
          break;
        }
        case "brake":
          this.velocity = Math.min(-2.6, this.velocity + 13 * dt);
          this.y += this.velocity * dt;
          this.tilt = Math.max(0, this.tilt - dt * 0.6);
          if (this.velocity >= -2.6) this.next("lower");
          break;
        case "lower": {
          const remaining = this.y - 1.1;
          this.velocity = -Math.max(0.25, Math.min(2.6, remaining * 0.6));
          this.y = Math.max(1.1, this.y + this.velocity * dt);
          this.tilt = Math.max(0, this.tilt - dt * 0.6);
          if (this.y <= 1.11) { this.y = 1.1; this.velocity = 0; this.tilt = 0; this.stage = "board"; this.complete(); }
          break;
        }
      }
    }
    this.pose();
    this.bulbs.update(elapsed, this.night);
    const speed = this.stage === "up" ? 62.9 / 14 * 1.875 * Math.sin(Math.PI * Math.min(1, this.stageTime / 14)) : Math.abs(this.velocity);
    this.hud.speed = speed;
    this.hud.height = this.y;
    this.hud.status = !this.running ? (this.finished || this.t > 0 ? "Nere igen! Bygeln öppnas" : "Bygeln låses · Benen dinglar fritt")
      : this.stage === "board" ? "Bygeln låses · Benen dinglar fritt"
      : this.stage === "up" ? `Uppåt … ${Math.round(this.y)} meter`
      : this.stage === "top" ? "64 meter upp · Utsikt över skogen och staden"
      : this.stage === "tilt" ? "Stolarna tippar framåt …"
      : this.stage === "wait" ? "… när som helst …"
      : this.stage === "fall" ? "FRITT FALL!"
      : this.stage === "brake" ? "Magnetbromsarna tar emot!" : "Sakta ner till marken";
    this.sound.wind = this.stage === "fall" || this.stage === "brake" ? THREE.MathUtils.clamp(speed / 24, 0, 1) : THREE.MathUtils.clamp((this.y - 20) / 80, 0, 0.3);
    this.sound.rumble = this.stage === "up" ? 0.18 : this.stage === "brake" ? 0.5 : 0;
    this.sound.clicks = this.stage === "up" ? 6 : 0;
  }

  private prepareIdle(): void {
    this.y = 1.1;
    this.velocity = 0;
    this.tilt = 0;
    this.stage = "board";
    this.stageTime = 0;
  }

  private pose(): void {
    this.ring.position.set(DropTower.CENTER.x, BASE + this.y, DropTower.CENTER.z);
    for (const tilt of this.tilts) tilt.rotation.x = this.tilt;
    this.group.updateMatrixWorld(true);
  }

  eye(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    worldPoint(this.tilts[0], 0, SEATED_EYE, 0.08, position);
    worldQuaternion(this.tilts[0], orientation);
  }

  seat(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    worldPoint(this.tilts[0], 0, -SEATED_HIP, 0, position);
    worldQuaternion(this.tilts[0], orientation);
  }

  chase(camera: THREE.PerspectiveCamera, dt: number): void {
    const target = new THREE.Vector3();
    worldPoint(this.tilts[0], 0, 0.5, 0, target);
    const goal = new THREE.Vector3(DropTower.CENTER.x - 8, Math.max(BASE + 3, target.y - 2), DropTower.CENTER.z + 22);
    camera.position.lerp(goal, dt > 0 ? 1 - Math.exp(-dt * 3) : 1);
    camera.up.set(0, 1, 0);
    camera.lookAt(target);
  }

  solidAt(x: number, y: number, z: number, radius: number): boolean {
    const d = Math.hypot(x - DropTower.CENTER.x, z - DropTower.CENTER.z);
    if (d < 1.8 + radius && y < BASE + 76 + radius) return true;
    return d < 4.2 + radius && Math.abs(y - (BASE + this.y + 0.5)) < 1.4 + radius;
  }

  private build(bulbs: Bulbs): void {
    const c = DropTower.CENTER;
    const b = new Builder();
    const red = 0xc0392b, white = 0xf4f1e8, steel = 0x8a949c;
    const top = 72, half = 1.2;
    for (const [x, z] of [[-half, -half], [half, -half], [half, half], [-half, half]]) {
      b.box(c.x + x, BASE + top / 2, c.z + z, 0.32, top, 0.32, white, "paint");
      for (let y = 2; y < top; y += 4) bulbs.add(new THREE.Vector3(c.x + x * 1.16, BASE + y, c.z + z * 1.16), y % 8 ? 2 : 0, Math.round(y / 4));
    }
    for (let y = 3; y < top; y += 3) {
      b.box(c.x, BASE + y, c.z - half, half * 2, 0.14, 0.14, y % 6 ? white : red, "paint");
      b.box(c.x, BASE + y, c.z + half, half * 2, 0.14, 0.14, y % 6 ? white : red, "paint");
      b.box(c.x - half, BASE + y, c.z, 0.14, 0.14, half * 2, y % 6 ? white : red, "paint");
      b.box(c.x + half, BASE + y, c.z, 0.14, 0.14, half * 2, y % 6 ? white : red, "paint");
    }
    // Magnetic brake fins on the lower half of each face.
    for (const [x, z, ry] of [[0, -half - 0.12, 0], [0, half + 0.12, 0], [-half - 0.12, 0, Math.PI / 2], [half + 0.12, 0, Math.PI / 2]] as const) {
      b.box(c.x + x, BASE + 22, c.z + z, 0.8, 26, 0.06, 0xd8dde2, "metal", ry);
    }
    b.box(c.x, BASE + top + 1.8, c.z, 3.8, 3.6, 3.8, red, "paint");
    b.box(c.x, BASE + top + 3.75, c.z, 4.2, 0.3, 4.2, white, "paint");
    b.cylinder(c.x, BASE + top + 5, c.z, 0.06, 2.4, steel, "metal");
    b.sphere(c.x, BASE + top + 6.3, c.z, 0.3, 0xff3b30, "glow");
    b.cylinder(c.x, BASE + 0.06, c.z, 7.8, 0.12, 0x9c968c, "rough");
    for (let i = 0; i < 48; i++) {
      const a = i / 48 * TAU;
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI))) < 0.16) continue;
      b.box(c.x + Math.sin(a) * 7.6, BASE + 0.55, c.z + Math.cos(a) * 7.6, 0.08, 1.1, 0.08, red, "metal");
      b.box(c.x + Math.sin(a + TAU / 96) * 7.6, BASE + 1.05, c.z + Math.cos(a + TAU / 96) * 7.6, 1.0, 0.06, 0.06, red, "metal", a + TAU / 96);
    }
    this.group.add(b.build("fritt-fall-torn"));
    const texture = signTexture(["FRITT FALL", "64 METER"], { background: "#8e1b2b", ink: "#ffffff" });
    for (let i = 0; i < 4; i++) {
      const sign = signMesh(texture, 3.6, 0.9);
      const a = i * Math.PI / 2;
      sign.position.set(c.x + Math.sin(a) * 1.92, BASE + top + 1.8, c.z + Math.cos(a) * 1.92);
      sign.rotation.y = a;
      this.group.add(sign);
    }
    const low = signMesh(texture, 3.2, 0.8);
    low.position.set(c.x, BASE + 2.2, c.z - 7.7);
    low.rotation.y = Math.PI;
    this.group.add(low);
    // Gondola ring with outward-facing seats; seat 0 faces south toward the city.
    const ring = new Builder();
    ring.add(new THREE.CylinderGeometry(2.6, 2.6, 0.9, 24, 1, true), 0x2c3e50, "metal", new THREE.Matrix4().makeTranslation(0, 0.65, 0));
    ring.cylinder(0, 1.1, 0, 2.75, 0.12, 0xf2c14e, "metal");
    this.ring.add(ring.build("fritt-fall-ring"));
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * TAU;
      this.bulbs.add(new THREE.Vector3(Math.sin(a) * 2.8, 1.18, Math.cos(a) * 2.8), k % 2 ? 2 : 0, k);
    }
    this.bulbs.finish();
    this.ring.add(this.bulbs.mesh);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * TAU;
      const mount = new THREE.Group();
      mount.rotation.y = a;
      mount.position.set(Math.sin(a) * 3.1, 0, Math.cos(a) * 3.1);
      const tilt = new THREE.Group();
      mount.add(tilt);
      const s = new Builder();
      s.box(0, -0.05, -0.05, 0.56, 0.1, 0.52, 0x1f1f24, "cloth");
      s.box(0, 0.42, -0.3, 0.56, 0.95, 0.1, 0x1f1f24, "cloth");
      for (const side of [-1, 1]) {
        s.beam(new THREE.Vector3(side * 0.18, 0.95, -0.25), new THREE.Vector3(side * 0.16, 0.55, 0.12), 0.05, 0xf2c14e, "metal");
        s.beam(new THREE.Vector3(side * 0.16, 0.55, 0.12), new THREE.Vector3(side * 0.08, 0.05, 0.2), 0.04, 0xf2c14e, "metal");
      }
      if (i !== 0 && i % 5 !== 3) addRider(s, new THREE.Matrix4(), i * 11 + 4, i % 3 === 0 ? "up" : "rail", i % 4 === 1);
      tilt.add(s.build(`fritt-fall-stol-${i + 1}`));
      if (i === 0) {
        const legs = new Builder();
        addLegs(legs, new THREE.Matrix4());
        const mesh = legs.build("egna-ben");
        mesh.visible = false;
        tilt.add(mesh);
        this.firstPersonLegs = mesh;
      }
      this.tilts.push(tilt);
      this.ring.add(mount);
    }
  }
}

// ---------------------------------------------------------------------------------------------

type BumperCar = {
  group: THREE.Group;
  spark: THREE.Mesh;
  x: number;
  z: number;
  heading: number;
  vx: number;
  vz: number;
  target: { x: number; z: number };
  /** Index of the car being chased, or -1 when cruising to a free spot. */
  prey: number;
  retarget: number;
  reverse: number;
  stuck: number;
  driver: boolean;
};

/** "Radiobilarna": drivable bumper cars with elastic collisions and cheeky computer drivers. */
export class BumperCars implements Ride {
  readonly id = "bumper";
  readonly name = "Radiobilarna";
  readonly tagline = "Krocka så mycket du vill!";
  readonly group = new THREE.Group();
  readonly entrance = new THREE.Vector3(140, BASE, 161.8);
  readonly exit = new THREE.Vector3(133.5, BASE, 161.6);
  readonly exitHeading = Math.PI;
  readonly vibration = 0.003;
  readonly fovBoost = 0.3;
  readonly driven = true;
  readonly hud: RideHud = { status: "", speed: 0, height: 0 };
  readonly sound: RideSound = { wind: 0, rumble: 0, clicks: 0, scream: false };
  riding = false;
  finished = false;
  bumps = 0;
  static readonly ARENA = { minX: 127.5, maxX: 152.5, minZ: 165.5, maxZ: 178.5 };
  private readonly cars: BumperCar[] = [];
  private session = 0;
  private countdown = 0;
  private poweredOff = 0;
  private readonly radius = 0.95;
  private readonly chaseGoal = new THREE.Vector3();
  night = 0;

  constructor() {
    this.group.name = "Radiobilarna";
    this.buildPavilion();
    const colors = [0xe23b3b, 0x3f8fd8, 0xf4d03f, 0x4cb860, 0xe85aa8, 0xf29b30, 0x8e5bd0, 0x2fb3b3, 0xf4f1e8, 0x222222];
    for (let i = 0; i < 10; i++) {
      const car = this.buildCar(colors[i], i !== 0, i);
      const a = BumperCars.ARENA;
      this.cars.push({
        ...car, x: a.minX + 3 + (i % 5) * 4.8, z: a.minZ + 3 + Math.floor(i / 5) * 6.5, heading: i * 1.3, vx: 0, vz: 0,
        target: { x: 140, z: 172 }, prey: -1, retarget: 0, reverse: 0, stuck: 0, driver: i !== 0,
      });
      this.group.add(car.group);
    }
    this.parkPlayerCar();
    this.place(0);
  }

  get canLeave(): boolean { return this.riding; }

  private parkPlayerCar(): void {
    const car = this.cars[0];
    car.x = 140;
    car.z = BumperCars.ARENA.minZ + 1.3;
    car.heading = 0;
    car.vx = car.vz = 0;
  }

  board(): void {
    this.riding = true;
    this.finished = false;
    this.bumps = 0;
    this.countdown = 3;
    this.session = 60;
    this.poweredOff = 0;
    this.parkPlayerCar();
    for (const other of this.cars.slice(1)) if (Math.hypot(other.x - this.cars[0].x, other.z - this.cars[0].z) < 3) other.z += 3;
    this.place(0);
  }

  leave(): void {
    this.riding = false;
    this.finished = false;
    this.parkPlayerCar();
  }

  update(dt: number, elapsed: number, input: RideInput | null): void {
    this.sound.scream = false;
    this.sound.cue = undefined;
    let power = true;
    if (this.riding) {
      if (this.countdown > 0) { this.countdown -= dt; power = false; }
      else if (this.session > 0) this.session -= dt;
      else { power = false; this.poweredOff += dt; if (this.poweredOff > 2.5) this.finished = true; }
    }
    const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / steps;
    for (let step = 0; step < steps; step++) this.physics(h, power, input);
    this.place(elapsed);
    const player = this.cars[0];
    const speed = Math.hypot(player.vx, player.vz);
    this.hud.speed = speed;
    this.hud.height = 0;
    this.hud.status = !this.riding ? "" : this.countdown > 0 ? `Strömmen slås på om ${Math.ceil(this.countdown)} …`
      : this.session > 0 ? `Kör! Krockar: ${this.bumps} · ${Math.ceil(this.session)} s kvar` : `Strömmen bryts · ${this.bumps} krockar. Bra kört!`;
    this.sound.rumble = this.riding ? THREE.MathUtils.clamp(speed / 4, 0.1, 0.5) : 0;
    this.sound.wind = 0;
    this.sound.clicks = 0;
  }

  private physics(h: number, power: boolean, input: RideInput | null): void {
    const a = BumperCars.ARENA, r = this.radius;
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      let throttle = 0, steer = 0;
      if (i === 0) {
        if (this.riding && power && input) { throttle = input.throttle; steer = input.steer; }
      } else if (power || !this.riding) {
        car.retarget -= h;
        if (car.retarget <= 0) {
          car.retarget = 2.5 + Math.random() * 3;
          // Like real drivers, a few go after the visitor and the rest pick on each other or cruise.
          const hunters = this.cars.filter(c => c.prey === 0).length;
          const prey = Math.random() >= (this.riding ? 0.45 : 0.3) ? -1
            : this.riding && hunters < 2 && Math.random() < 0.6 ? 0 : 1 + Math.floor(Math.random() * 9);
          if (prey >= 0 && prey !== i) car.prey = prey;
          else this.cruise(car);
        }
        if (car.prey >= 0) car.target = { x: this.cars[car.prey].x, z: this.cars[car.prey].z };
        const desired = Math.atan2(car.target.x - car.x, car.target.z - car.z);
        const diff = Math.atan2(Math.sin(desired - car.heading), Math.cos(desired - car.heading));
        steer = THREE.MathUtils.clamp(-diff * 2, -1, 1);
        throttle = 0.55 + 0.4 * Math.max(0, Math.cos(diff));
        const speed = Math.hypot(car.vx, car.vz);
        car.stuck = speed < 0.4 ? car.stuck + h : 0;
        if (car.stuck > 1.5) { car.reverse = 0.9; car.stuck = 0; }
        if (car.reverse > 0) { car.reverse -= h; throttle = -0.8; steer = 0.6; }
      }
      car.heading -= steer * 2.1 * h;
      const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
      car.vx += fx * throttle * 3.4 * h;
      car.vz += fz * throttle * 3.4 * h;
      const forward = car.vx * fx + car.vz * fz;
      const lateralX = car.vx - fx * forward, lateralZ = car.vz - fz * forward;
      const keep = Math.exp(-0.9 * h), grip = Math.exp(-5 * h);
      car.vx = fx * forward * keep + lateralX * grip;
      car.vz = fz * forward * keep + lateralZ * grip;
      const speed = Math.hypot(car.vx, car.vz);
      if (speed > 4.2) { car.vx *= 4.2 / speed; car.vz *= 4.2 / speed; }
      car.x += car.vx * h;
      car.z += car.vz * h;
      const bounce = (hit: number) => { if (i === 0 && this.riding && hit > 0.7) this.bump(hit); };
      if (car.x < a.minX + r) { car.x = a.minX + r; bounce(Math.abs(car.vx)); car.vx = Math.abs(car.vx) * 0.55; }
      if (car.x > a.maxX - r) { car.x = a.maxX - r; bounce(Math.abs(car.vx)); car.vx = -Math.abs(car.vx) * 0.55; }
      if (car.z < a.minZ + r) { car.z = a.minZ + r; bounce(Math.abs(car.vz)); car.vz = Math.abs(car.vz) * 0.55; }
      if (car.z > a.maxZ - r) { car.z = a.maxZ - r; bounce(Math.abs(car.vz)); car.vz = -Math.abs(car.vz) * 0.55; }
    }
    // Rubber bumpers: equal-mass elastic-ish collisions.
    for (let i = 0; i < this.cars.length; i++) {
      for (let j = i + 1; j < this.cars.length; j++) {
        const p = this.cars[i], q = this.cars[j];
        const dx = q.x - p.x, dz = q.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d >= r * 2 || d < 1e-6) continue;
        const nx = dx / d, nz = dz / d;
        const push = (r * 2 - d) / 2;
        p.x -= nx * push; p.z -= nz * push;
        q.x += nx * push; q.z += nz * push;
        const closing = (q.vx - p.vx) * nx + (q.vz - p.vz) * nz;
        if (closing >= 0) continue;
        const impulse = -(1 + 0.7) * closing / 2;
        p.vx -= impulse * nx; p.vz -= impulse * nz;
        q.vx += impulse * nx; q.vz += impulse * nz;
        if ((i === 0 || j === 0) && this.riding && -closing > 0.6) this.bump(-closing);
        // After a hit, computer drivers steer off somewhere else instead of pinning their victim.
        if (-closing > 0.3) for (const k of [i, j]) if (k !== 0 && this.cars[k].prey >= 0) this.cruise(this.cars[k]);
      }
    }
  }

  private cruise(car: BumperCar): void {
    const a = BumperCars.ARENA;
    car.prey = -1;
    car.target = { x: a.minX + 2 + Math.random() * (a.maxX - a.minX - 4), z: a.minZ + 2 + Math.random() * (a.maxZ - a.minZ - 4) };
    car.retarget = Math.max(car.retarget, 2 + Math.random() * 2);
  }

  private bump(strength: number): void {
    this.bumps++;
    this.sound.cue = "bump";
    if (strength > 2.2) this.sound.scream = true;
  }

  private place(elapsed: number): void {
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      car.group.position.set(car.x, BASE + 0.12, car.z);
      car.group.rotation.y = car.heading;
      const moving = Math.hypot(car.vx, car.vz) > 0.5;
      car.spark.visible = moving && Math.sin(elapsed * 37 + i * 5.1) > 0.55;
    }
    this.group.updateMatrixWorld(true);
  }

  eye(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    worldPoint(this.cars[0].group, 0, 0.62 + SEATED_EYE, -0.1, position);
    worldQuaternion(this.cars[0].group, orientation);
  }

  seat(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    worldPoint(this.cars[0].group, 0, 0.62 - SEATED_HIP, -0.18, position);
    worldQuaternion(this.cars[0].group, orientation);
  }

  chase(camera: THREE.PerspectiveCamera, dt: number): void {
    const car = this.cars[0];
    const forward = new THREE.Vector3(Math.sin(car.heading), 0, Math.cos(car.heading));
    this.chaseGoal.set(car.x, BASE + 3.1, car.z).addScaledVector(forward, -4.8);
    const a = BumperCars.ARENA;
    this.chaseGoal.x = THREE.MathUtils.clamp(this.chaseGoal.x, a.minX - 1.5, a.maxX + 1.5);
    this.chaseGoal.z = THREE.MathUtils.clamp(this.chaseGoal.z, a.minZ - 1.5, a.maxZ + 1.5);
    camera.position.lerp(this.chaseGoal, dt > 0 ? 1 - Math.exp(-dt * 5) : 1);
    camera.up.set(0, 1, 0);
    camera.lookAt(car.x, BASE + 0.9, car.z);
  }

  solidAt(x: number, y: number, z: number, radius: number): boolean {
    return x > 125 - radius && x < 155 + radius && z > 163 - radius && z < 181 + radius && y > BASE + 4 - radius && y < BASE + 5.6 + radius;
  }

  private buildPavilion(): void {
    const b = new Builder();
    const a = BumperCars.ARENA;
    const cx = (a.minX + a.maxX) / 2, cz = (a.minZ + a.maxZ) / 2;
    const w = a.maxX - a.minX, d = a.maxZ - a.minZ;
    b.box(cx, BASE + 0.06, cz, w + 3, 0.12, d + 3, 0x3d4146, "rough");
    for (let x = a.minX; x <= a.maxX; x += 2.5) b.box(x, BASE + 0.125, cz, 0.04, 0.01, d, 0x6b7076, "rough");
    // Rubber barrier with a gap toward the promenade.
    const rubber = 0x1e1e1e;
    b.box(cx, BASE + 0.35, a.maxZ + 0.2, w + 0.4, 0.5, 0.4, rubber, "rough");
    for (const x of [a.minX - 0.2, a.maxX + 0.2]) b.box(x, BASE + 0.35, cz, 0.4, 0.5, d + 0.8, rubber, "rough");
    for (const [from, to] of [[a.minX - 0.4, cx - 1.6], [cx + 1.6, a.maxX + 0.4]]) b.box((from + to) / 2, BASE + 0.35, a.minZ - 0.2, to - from, 0.5, 0.4, rubber, "rough");
    for (const [from, to] of [[a.minX - 0.4, cx - 1.6], [cx + 1.6, a.maxX + 0.4]]) b.box((from + to) / 2, BASE + 0.95, a.minZ - 1.4, to - from, 0.08, 0.08, 0xf2c14e, "metal");
    // Roof on posts with an electrified mesh ceiling.
    const posts = [a.minX - 1.4, cx - 6.5, cx + 6.5, a.maxX + 1.4];
    for (const x of posts) for (const z of [a.minZ - 1.4, a.maxZ + 1.4]) b.box(x, BASE + 2.4, z, 0.3, 4.8, 0.3, 0xf2c14e, "paint");
    b.box(cx, BASE + 4.9, cz, w + 4, 0.25, d + 4, 0x7d1a24, "paint");
    b.box(cx, BASE + 5.4, cz, w + 2, 0.8, d + 2, 0x9b2230, "paint");
    for (let x = a.minX; x <= a.maxX; x += 1) b.box(x, BASE + 4.2, cz, 0.02, 0.02, d, 0x8a8f94, "metal");
    for (let z = a.minZ; z <= a.maxZ; z += 1) b.box(cx, BASE + 4.2, z, w, 0.02, 0.02, 0x8a8f94, "metal");
    for (let x = a.minX - 2; x <= a.maxX + 2; x += 1) for (const z of [a.minZ - 2, a.maxZ + 2]) b.sphere(x, BASE + 4.6, z, 0.36, Math.round(x) % 2 ? 0xf4f1e8 : 0xe23b3b, "cloth", 0.6);
    this.group.add(b.build("radiobilar-paviljong"));
    const sign = signMesh(signTexture(["RADIOBILARNA", "KROCKA SÅ MYCKET DU VILL"], { background: "#1d6b8f", ink: "#ffe08a" }), 9, 2.25);
    sign.position.set(cx, BASE + 6.8, a.minZ - 2.1);
    sign.rotation.y = Math.PI;
    this.group.add(sign);
  }

  private buildCar(color: number, driver: boolean, seed: number): { group: THREE.Group; spark: THREE.Mesh } {
    const b = new Builder();
    b.add(new THREE.TorusGeometry(0.82, 0.16, 8, 28), 0x161616, "rough", new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, 0.24, 0).multiply(new THREE.Matrix4().makeScale(0.88, 1.12, 1)));
    b.box(0, 0.32, 0, 1.3, 0.3, 1.7, color, "paint");
    b.box(0, 0.6, 0.55, 1.15, 0.35, 0.55, color, "paint");
    b.box(0, 0.56, -0.2, 0.7, 0.1, 0.6, 0x26262b, "cloth");
    b.box(0, 0.86, -0.52, 0.8, 0.6, 0.12, color, "paint");
    b.add(new THREE.TorusGeometry(0.17, 0.025, 6, 16), 0x222222, "rough", new THREE.Matrix4().makeRotationX(-0.6).setPosition(0, 0.95, 0.28));
    b.cylinder(0, 0.9, 0.38, 0.025, 0.25, 0x222222, "metal", -0.6);
    b.beam(new THREE.Vector3(0, 0.7, -0.7), new THREE.Vector3(0, 3.98, -0.7), 0.035, 0xc8ccd0, "metal", 6);
    b.box(0, 4.0, -0.7, 0.3, 0.06, 0.12, 0xc8ccd0, "metal");
    b.box(0, 0.66, 0.84, 0.5, 0.16, 0.04, 0xf4f1e8, "paint");
    if (driver) addRider(b, new THREE.Matrix4().makeTranslation(0, 0.62, -0.18), seed * 13 + 5, seed % 2 ? "bar" : "up", seed % 3 === 0);
    const group = b.build(`radiobil-${seed + 1}`);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 4), new THREE.MeshBasicMaterial({ color: 0xbfe6ff }));
    spark.position.set(0, 4.05, -0.7);
    group.add(spark);
    return { group, spark };
  }
}
