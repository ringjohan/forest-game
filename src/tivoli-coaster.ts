import * as THREE from "three";
import { PARK } from "./tivoli-layout";
import { Builder, addRider, signMesh, signTexture, SEATED_EYE, SEATED_HIP } from "./tivoli-kit";
import type { Bulbs, Ride, RideHud, RideInput, RideSound } from "./tivoli-kit";
import { CARS, CoasterTrack, TrainSim, TRACK_STEP, makeFrame } from "./tivoli-track";
import type { TrackFrame } from "./tivoli-track";

const BASE = PARK.ground;
const HALF_GAUGE = 0.55;
const SPINE_DROP = 0.5;
const SEAT_HEIGHT = 0.72;
const ROWS = [0.42, -0.58];
// Car frames are (left, up, forward), so +x is the rider's left.
const PLAYER_SEAT = new THREE.Vector3(0.36, SEAT_HEIGHT, ROWS[0]);
const TRACK_RED = 0xc8322b;
const SUPPORT = 0xebe5d3;
const DRAGON = 0x2f8a4a;
const GOLD = 0xe2b33c;
const NPC_LOAD_SECONDS = 7;
const PLAYER_LOAD_SECONDS = 4;

type Profile = { x: number; y: number; nx: number; ny: number }[];

function circle(radius: number, sides: number, rotate = 0): Profile {
  return Array.from({ length: sides }, (_, i) => {
    const a = rotate + i / sides * Math.PI * 2;
    return { x: Math.cos(a) * radius, y: Math.sin(a) * radius, nx: Math.cos(a), ny: Math.sin(a) };
  });
}

/** Sweeps a cross-section along the track frames. Closed profiles wrap around; open ones (arches) do not. */
function sweep(track: CoasterTrack, profile: Profile, from: number, to: number, step: number, options: { x?: number; y?: number; closedProfile?: boolean; uScale?: number; flip?: boolean } = {}): THREE.BufferGeometry {
  const fullLoop = to - from >= track.length - 1e-6;
  const rings = fullLoop ? Math.round(track.length / step) : Math.max(2, Math.round((to - from) / step) + 1);
  const spacing = fullLoop ? track.length / rings : (to - from) / (rings - 1);
  const n = profile.length;
  const closedProfile = options.closedProfile ?? true;
  const positions = new Float32Array(rings * n * 3), normals = new Float32Array(rings * n * 3), uvs = new Float32Array(rings * n * 2);
  const frame = makeFrame();
  const ox = options.x ?? 0, oy = options.y ?? 0, flip = options.flip ? -1 : 1;
  for (let r = 0; r < rings; r++) {
    const s = from + r * spacing;
    track.frame(s, frame);
    for (let k = 0; k < n; k++) {
      const p = profile[k], o = (r * n + k) * 3;
      const px = ox + p.x, py = oy + p.y;
      positions[o] = frame.position.x + frame.right.x * px + frame.up.x * py;
      positions[o + 1] = frame.position.y + frame.right.y * px + frame.up.y * py;
      positions[o + 2] = frame.position.z + frame.right.z * px + frame.up.z * py;
      normals[o] = (frame.right.x * p.nx + frame.up.x * p.ny) * flip;
      normals[o + 1] = (frame.right.y * p.nx + frame.up.y * p.ny) * flip;
      normals[o + 2] = (frame.right.z * p.nx + frame.up.z * p.ny) * flip;
      uvs[(r * n + k) * 2] = s * (options.uScale ?? 1);
      uvs[(r * n + k) * 2 + 1] = k / (n - 1);
    }
  }
  const indices: number[] = [];
  const ringPairs = fullLoop ? rings : rings - 1;
  for (let r = 0; r < ringPairs; r++) {
    const r2 = (r + 1) % rings;
    for (let k = 0; k < (closedProfile ? n : n - 1); k++) {
      const k2 = (k + 1) % n;
      const a = r * n + k, b = r2 * n + k, c = r2 * n + k2, d = r * n + k2;
      if (flip > 0) indices.push(a, b, d, b, c, d);
      else indices.push(a, d, b, b, d, c);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

function chainTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 16;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#1d1d1f";
  ctx.fillRect(0, 0, 64, 16);
  ctx.fillStyle = "#8d9196";
  for (let x = 0; x < 64; x += 16) { ctx.fillRect(x + 2, 3, 10, 10); ctx.fillStyle = "#5b5f63"; ctx.fillRect(x + 5, 6, 4, 4); ctx.fillStyle = "#8d9196"; }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** "Draken": a 38 m steel coaster with a dive hold, twisted drop, tunnel, loop and helix. */
export class Coaster implements Ride {
  readonly id = "coaster";
  readonly name = "Draken";
  readonly tagline = "Berg- och dalbana · 38 m fall · loop · 93 km/h";
  readonly group = new THREE.Group();
  readonly track = new CoasterTrack();
  readonly sim: TrainSim;
  readonly entrance = new THREE.Vector3(140, BASE, 119.2);
  readonly exit = new THREE.Vector3(147, BASE, 121.5);
  readonly exitHeading = 0;
  readonly vibration = 0.006;
  readonly fovBoost = 1;
  readonly hud: RideHud = { status: "", speed: 0, height: 0 };
  readonly sound: RideSound = { wind: 0, rumble: 0, clicks: 0, scream: false };
  riding = false;
  finished = false;
  private readonly cars: THREE.Group[] = [];
  private readonly carMatrices: THREE.Matrix4[] = [];
  private readonly chain: THREE.CanvasTexture;
  private loadTimer = NPC_LOAD_SECONDS;
  private arrivedTimer = 0;
  private lastPhase = "loading";
  private readonly zones: { loop: [number, number]; helix: [number, number]; turn: number; crest: number };
  private readonly frameScratch = makeFrame();
  private readonly frameA = makeFrame();
  private readonly frameB = makeFrame();
  private readonly cells = new Map<string, number[]>();
  private readonly chaseTarget = new THREE.Vector3();
  private readonly chaseForward = new THREE.Vector3(-1, 0, 0);

  constructor(bulbs: Bulbs) {
    this.group.name = "Draken · berg- och dalbana";
    this.group.position.y = BASE;
    this.sim = new TrainSim(this.track);
    const t = this.track;
    this.zones = {
      loop: [t.nearest(127, 1.6, 58.8) * TRACK_STEP, t.nearest(150, 1.6, 67.2) * TRACK_STEP],
      helix: [t.nearest(168, 3, 67.4) * TRACK_STEP, t.nearest(183.2, 11.8, 90.5) * TRACK_STEP],
      turn: t.nearest(65.5, 2, 75) * TRACK_STEP,
      crest: t.nearest(96, 15.4, 54.5) * TRACK_STEP,
    };
    this.chain = chainTexture();
    this.buildTrack(bulbs);
    this.buildStation(bulbs);
    for (let i = 0; i < CARS; i++) {
      const car = this.buildCar(i);
      this.cars.push(car);
      this.carMatrices.push(new THREE.Matrix4());
      this.group.add(car);
    }
    for (let i = 0; i < t.count; i += 4) {
      const key = `${Math.floor(t.position[i * 3] / 6)},${Math.floor(t.position[i * 3 + 2] / 6)}`;
      let cell = this.cells.get(key);
      if (!cell) this.cells.set(key, cell = []);
      cell.push(i);
    }
    this.placeCars();
  }

  get canLeave(): boolean { return this.riding && (this.sim.phase === "loading" || this.sim.phase === "arrived"); }

  /** World position of the front car, for sound. */
  get trainPosition(): THREE.Vector3 { return new THREE.Vector3().setFromMatrixPosition(this.carMatrices[2]); }

  board(): void {
    this.riding = true;
    this.finished = false;
    this.sim.reset();
    this.loadTimer = PLAYER_LOAD_SECONDS;
    this.arrivedTimer = 0;
    this.cars[0].userData.playerSeat.visible = false;
    this.placeCars();
  }

  leave(): void {
    this.riding = false;
    this.finished = false;
    this.cars[0].userData.playerSeat.visible = true;
    if (this.sim.phase === "arrived" || this.sim.phase === "loading") {
      this.sim.reset();
      this.loadTimer = NPC_LOAD_SECONDS;
    }
  }

  update(dt: number, elapsed: number, _input: RideInput | null): void {
    void _input;
    const sim = this.sim;
    this.sound.scream = false;
    this.sound.cue = undefined;
    if (sim.phase === "loading") {
      this.loadTimer -= dt;
      if (this.loadTimer <= 0) { sim.dispatch(); this.sound.cue = "bell"; }
    } else if (sim.phase === "arrived") {
      if (this.riding) {
        this.arrivedTimer += dt;
        if (this.arrivedTimer > 1.6) this.finished = true;
      } else {
        sim.reset();
        this.loadTimer = NPC_LOAD_SECONDS;
      }
    } else sim.update(dt);
    if (this.lastPhase === "hold" && sim.phase === "run") { this.sound.scream = true; this.sound.cue = "release"; }
    if (this.lastPhase === "run" && sim.phase === "brake") this.sound.cue = "brake";
    if (sim.phase === "run" && this.sLast < this.zones.loop[0] + 6 && sim.s >= this.zones.loop[0] + 6) this.sound.scream = true;
    this.sLast = sim.s;
    this.lastPhase = sim.phase;
    // The lift chain always runs while the park is open.
    this.chain.offset.x = -elapsed * 5 / 0.42;
    this.placeCars();
    this.updateHud();
  }
  private sLast = 0;

  private placeCars(): void {
    const t = this.track;
    for (let i = 0; i < CARS; i++) {
      const s = this.sim.carS(i);
      // Orient each car by its two bogies so it follows the rails smoothly.
      t.frame(s + 0.7, this.frameA);
      t.frame(s - 0.7, this.frameB);
      const frame = t.frame(s, this.frameScratch);
      const forward = new THREE.Vector3().subVectors(this.frameA.position, this.frameB.position).normalize();
      const upVector = frame.up.clone().addScaledVector(forward, -frame.up.dot(forward)).normalize();
      const left = new THREE.Vector3().crossVectors(upVector, forward);
      const matrix = this.carMatrices[i].makeBasis(left, upVector, forward).setPosition(frame.position.x, frame.position.y + BASE, frame.position.z);
      const car = this.cars[i];
      car.position.set(frame.position.x, frame.position.y, frame.position.z);
      car.quaternion.setFromRotationMatrix(matrix);
    }
  }

  private updateHud(): void {
    const sim = this.sim, z = this.zones;
    const front = this.track.frame(sim.s, this.frameScratch);
    this.hud.speed = sim.speed;
    this.hud.height = front.position.y;
    const speed = sim.speed;
    this.sound.wind = THREE.MathUtils.clamp((speed - 2) / 24, 0, 1);
    this.sound.rumble = THREE.MathUtils.clamp(speed / 22, 0, 1) * (sim.phase === "loading" || sim.phase === "arrived" ? 0 : 1);
    this.sound.clicks = sim.phase === "lift" ? speed / 0.42 : 0;
    let status: string;
    switch (sim.phase) {
      case "loading": status = this.riding ? `Säkerhetsbygeln fälls ner · Avgång om ${Math.max(1, Math.ceil(this.loadTimer))} s` : "Lastar"; break;
      case "dispatch": status = "Tåget rullar ut mot kedjelyften"; break;
      case "lift": status = front.position.y > 28 ? "Nästan uppe … titta ut över Grönved!" : `Kedjelyften · klick, klick, klick · ${Math.round(front.position.y)} m`; break;
      case "hold": status = `Vid kanten! Rakt ner … ${Math.max(1, Math.ceil(sim.holdRemaining))}`; break;
      case "brake": status = "Bromsarna tar tag · Välkommen tillbaka!"; break;
      case "arrived": status = "Tåget står still · Bygeln fälls upp"; break;
      default:
        status = sim.s < this.track.tunnel[0] ? "FRITT FALL!"
          : sim.s < this.track.tunnel[1] + 4 ? "In i drakens grotta!"
          : sim.s < z.crest - 6 ? "Doserad kurva uppåt"
          : sim.s < z.loop[0] ? "Svävande krön · pirr i magen!"
          : sim.s < z.loop[1] ? "LOOPEN · upp och ner!"
          : sim.s < z.helix[1] ? "Spiralen"
          : "Sista kurvan";
    }
    this.hud.status = status;
  }

  eye(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    position.set(PLAYER_SEAT.x, PLAYER_SEAT.y + SEATED_EYE, PLAYER_SEAT.z - 0.12).applyMatrix4(this.carMatrices[0]);
    orientation.setFromRotationMatrix(this.carMatrices[0]);
  }

  seat(position: THREE.Vector3, orientation: THREE.Quaternion): void {
    orientation.setFromRotationMatrix(this.carMatrices[0]);
    position.set(PLAYER_SEAT.x, PLAYER_SEAT.y - SEATED_HIP, PLAYER_SEAT.z - 0.05).applyMatrix4(this.carMatrices[0]);
  }

  chase(camera: THREE.PerspectiveCamera, dt: number): void {
    const center = new THREE.Vector3().setFromMatrixPosition(this.carMatrices[2]);
    const tangent = new THREE.Vector3().setFromMatrixColumn(this.carMatrices[2], 2);
    tangent.y = 0;
    if (tangent.lengthSq() > 0.05) this.chaseForward.lerp(tangent.normalize(), 1 - Math.exp(-dt * 2)).normalize();
    const goal = center.clone().addScaledVector(this.chaseForward, -12).add(new THREE.Vector3(0, 6, 0));
    goal.y = Math.max(goal.y, BASE + 2);
    camera.position.lerp(goal, dt > 0 ? 1 - Math.exp(-dt * 3) : 1);
    this.chaseTarget.lerp(new THREE.Vector3().setFromMatrixPosition(this.carMatrices[0]).add(new THREE.Vector3(0, 1, 0)), dt > 0 ? 1 - Math.exp(-dt * 8) : 1);
    camera.up.set(0, 1, 0);
    camera.lookAt(this.chaseTarget);
  }

  solidAt(x: number, y: number, z: number, radius: number): boolean {
    if (x < 56 - radius || x > 190 + radius || z < 48 - radius || z > 120 + radius || y > BASE + 44 + radius) return false;
    const t = this.track;
    const cx = Math.floor(x / 6), cz = Math.floor(z / 6);
    for (let i = cx - 1; i <= cx + 1; i++) for (let k = cz - 1; k <= cz + 1; k++) {
      const cell = this.cells.get(`${i},${k}`);
      if (!cell) continue;
      for (const index of cell) {
        const dx = t.position[index * 3] - x, dy = t.position[index * 3 + 1] + BASE - 0.1 - y, dz = t.position[index * 3 + 2] - z;
        if (dx * dx + dy * dy + dz * dz < (0.95 + radius) ** 2) return true;
      }
    }
    // Station roof and platform.
    return x > 126.5 - radius && x < 155.5 + radius && z > 109.5 - radius && z < 117.8 + radius && y < BASE + 5 + radius;
  }

  private buildTrack(bulbs: Bulbs): void {
    const t = this.track, L = t.length;
    const rails = new Builder();
    rails.add(sweep(t, circle(0.075, 8), 0, L, 0.5, { x: -HALF_GAUGE }), TRACK_RED, "metal");
    rails.add(sweep(t, circle(0.075, 8), 0, L, 0.5, { x: HALF_GAUGE }), TRACK_RED, "metal");
    rails.add(sweep(t, circle(0.24, 10), 0, L, 0.5, { y: -SPINE_DROP }), TRACK_RED, "metal");
    const frame = makeFrame();
    const basis = new THREE.Matrix4();
    const left = new THREE.Vector3();
    const local = (f: TrackFrame, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, rz = 0) => {
      basis.makeBasis(left.copy(f.right).negate(), f.up, f.tangent).setPosition(f.position);
      return basis.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(sx, sy, sz)));
    };
    const box = new THREE.BoxGeometry(1, 1, 1);
    for (let s = 0; s < L; s += 1.1) {
      t.frame(s, frame);
      rails.add(box, TRACK_RED, "metal", local(frame, 0, -0.2, 0, HALF_GAUGE * 2 + 0.1, 0.09, 0.16));
      for (const side of [-1, 1]) rails.add(box, TRACK_RED, "metal", local(frame, side * 0.3, -0.34, 0, 0.09, 0.36, 0.12, 0, side * 0.55));
    }
    // Lift chain, anti-rollback strip and catwalk with handrail.
    const liftEnd = t.holdAt - 9;
    const chainMesh = new THREE.Mesh(sweep(t, [
      { x: -0.07, y: 0, nx: 0, ny: 1 }, { x: 0.07, y: 0, nx: 0, ny: 1 },
    ], t.liftStart - 2, liftEnd, 0.25, { y: -0.08, closedProfile: false, uScale: 1 / 0.42 }),
    new THREE.MeshStandardMaterial({ map: this.chain, roughness: 0.5, metalness: 0.7 }));
    this.group.add(chainMesh);
    for (let s = t.liftStart + 1; s < liftEnd; s += 0.5) {
      t.frame(s, frame);
      rails.add(box, 0x6c7176, "metal", local(frame, HALF_GAUGE + 0.75, -0.42, 0, 0.75, 0.05, 0.46));
    }
    rails.add(sweep(t, circle(0.035, 6), t.liftStart + 1, liftEnd, 1, { x: -(HALF_GAUGE + 1.12), y: 0.5 }), 0xd9d9d9, "metal");
    for (let s = t.liftStart + 1; s < liftEnd; s += 2) {
      t.frame(s, frame);
      rails.add(box, 0xd9d9d9, "metal", local(frame, HALF_GAUGE + 1.12, 0.05, 0, 0.05, 0.95, 0.05));
      rails.add(box, 0x6c7176, "metal", local(frame, HALF_GAUGE + 0.55, -0.42, 0, 0.5, 0.06, 0.08));
    }
    // Magnetic brake fins on the final run.
    for (let s = t.brakeStart; s < L - 3; s += 0.7) {
      t.frame(s, frame);
      for (const side of [-1, 1]) rails.add(box, 0xb8bcc0, "metal", local(frame, side * 0.12, -0.1, 0, 0.04, 0.32, 0.55));
    }
    this.group.add(rails.build("draken-bana"));
    this.buildSupports(frame);
    this.buildTunnel();
    // Bulbs trace the lift hill and the loop for the night skyline.
    const positions: THREE.Vector3[][] = [[], []];
    for (let s = t.liftStart; s < t.holdAt + 2; s += 1.4) {
      t.frame(s, frame);
      for (const [i, side] of [[0, -1], [1, 1]] as const) {
        positions[i].push(frame.position.clone().addScaledVector(frame.right, side * (HALF_GAUGE + 0.12)).addScaledVector(frame.up, -0.05).add(new THREE.Vector3(0, BASE, 0)));
      }
    }
    for (const line of positions) line.forEach((p, i) => bulbs.add(p, i % 2 ? 1 : 0, i));
    for (let s = this.zones.loop[0]; s < this.zones.loop[1]; s += 1.2) {
      t.frame(s, frame);
      for (const side of [-1, 1]) bulbs.add(frame.position.clone().addScaledVector(frame.right, side * (HALF_GAUGE + 0.12)).add(new THREE.Vector3(0, BASE, 0)), 3, Math.round(s / 1.2));
    }
  }

  private buildSupports(frame: TrackFrame): void {
    const t = this.track, L = t.length;
    const steel = new Builder();
    const obstructed = (x: number, z: number, top: number, s: number, clearance = 1.5) => {
      for (let i = 0; i < t.count; i += 3) {
        const other = i * TRACK_STEP;
        const ds = Math.abs(other - s);
        if (Math.min(ds, L - ds) < 7) continue;
        if (t.position[i * 3 + 1] < top && Math.hypot(t.position[i * 3] - x, t.position[i * 3 + 2] - z) < clearance) return true;
      }
      return false;
    };
    const column = (base: THREE.Vector3, top: THREE.Vector3, radius: number) => {
      steel.beam(base, top, radius, SUPPORT, "paint", 12);
      steel.box(base.x, 0.2, base.z, radius * 4.2, 0.4, radius * 4.2, 0xa29d92, "rough");
    };
    for (let s = 3; s < L; s += 5) {
      t.frame(s, frame);
      const spine = frame.position.clone().addScaledVector(frame.up, -SPINE_DROP - 0.2);
      // Tall sections get fewer, sturdier A-frames.
      if (spine.y > 13 && Math.round(s / 5) % 3 === 1) continue;
      if (frame.up.y > 0.4) {
        const height = spine.y;
        if (height < 0.35) continue;
        if (!obstructed(spine.x, spine.z, spine.y, s)) {
          if (height > 13) {
            // Tall A-frame with horizontal braces.
            const side = new THREE.Vector3(frame.right.x, 0, frame.right.z).normalize();
            const spread = 1 + height * 0.07;
            const legs = [-1, 1].map(k => spine.clone().addScaledVector(side, k * spread).setY(0));
            for (const leg of legs) column(leg, spine, 0.2);
            for (let y = 6; y < height - 2; y += 6) {
              const f = 1 - y / height;
              steel.beam(spine.clone().addScaledVector(side, -spread * f).setY(y), spine.clone().addScaledVector(side, spread * f).setY(y), 0.08, SUPPORT, "paint");
            }
          } else column(spine.clone().setY(0), spine, height > 6 ? 0.26 : 0.2);
          continue;
        }
        // Cantilever from beside the track when another section runs underneath (helix levels).
        for (const k of [1, -1]) {
          const side = new THREE.Vector3(frame.right.x, 0, frame.right.z).normalize().multiplyScalar(k * 2.6);
          const foot = spine.clone().add(side);
          if (obstructed(foot.x, foot.z, spine.y, s, 1.2)) continue;
          column(foot.clone().setY(0), foot, 0.22);
          steel.beam(foot, spine, 0.14, SUPPORT, "paint");
          break;
        }
      } else if (Math.abs(frame.up.y) <= 0.4 && frame.position.y > 3 && frame.position.y < 22) {
        // Loop and drop: brace the vertical sides to posts outside the element.
        const outward = frame.up.clone().negate();
        outward.y = 0;
        if (outward.lengthSq() < 0.1) continue;
        const post = frame.position.clone().addScaledVector(outward.normalize(), 1.9);
        if (obstructed(post.x, post.z, post.y, s, 1.1)) continue;
        column(post.clone().setY(0), post, 0.22);
        steel.beam(post, frame.position.clone().addScaledVector(frame.up, -SPINE_DROP), 0.13, SUPPORT, "paint");
      }
    }
    // Station track sits on low concrete piers.
    for (let s = 0; s < 14; s += 3) {
      t.frame(s, frame);
      steel.box(frame.position.x, 0.25, frame.position.z, 0.7, 0.5, 0.7, 0x8f8a80, "rough");
    }
    for (let s = L - 24; s < L; s += 3) {
      t.frame(s, frame);
      if (frame.position.y < 1.6) steel.box(frame.position.x, 0.25, frame.position.z, 0.7, 0.5, 0.7, 0x8f8a80, "rough");
    }
    this.group.add(steel.build("draken-stod"));
  }

  private buildTunnel(): void {
    const t = this.track;
    const [a, b] = [t.tunnel[0] - 3, t.tunnel[1] + 3];
    const outer: Profile = [], inner: Profile = [];
    for (let i = 0; i <= 14; i++) {
      const angle = i / 14 * Math.PI;
      const c = Math.cos(angle), s = Math.sin(angle);
      outer.push({ x: c * 3.6, y: -1.6 + s * 4.6, nx: c, ny: s });
      inner.push({ x: c * 2.5, y: -1.6 + s * 3.7, nx: c, ny: s });
    }
    const builder = new Builder();
    builder.add(sweep(t, outer, a, b, 0.75, { closedProfile: false }), 0x55703c, "rough");
    builder.add(sweep(t, inner, a, b, 0.75, { closedProfile: false, flip: true }), 0x2f2a27, "rough");
    // Stone portals at both ends.
    const frame = makeFrame();
    for (const s of [a, b]) {
      t.frame(s, frame);
      const shape = new THREE.Shape();
      shape.moveTo(-4.4, -1.7); shape.lineTo(4.4, -1.7); shape.lineTo(4.4, 3.8); shape.lineTo(-4.4, 3.8); shape.lineTo(-4.4, -1.7);
      const hole = new THREE.Path();
      hole.moveTo(-2.5, -1.7);
      hole.absellipse(0, -1.6, 2.5, 3.7, Math.PI, 0, true);
      hole.lineTo(2.5, -1.7);
      shape.holes.push(hole);
      const portal = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false });
      portal.translate(0, 0, -0.3);
      const m = new THREE.Matrix4().makeBasis(frame.right.clone().negate(), frame.up, frame.tangent).setPosition(frame.position);
      builder.add(portal, 0x77716a, "rough", m);
    }
    this.group.add(builder.build("draken-grotta"));
  }

  private buildStation(bulbs: Bulbs): void {
    const b = new Builder();
    const platform = 0x9c968c, wood = 0x8a5a3a, roof = 0x9b2230, trim = 0xf4e3b5;
    // Loading platform beside the train, stairs and the queue gate from the park.
    b.box(141, 0.5, 115.1, 27, 1, 4.3, platform, "rough");
    b.box(141, 1.02, 113.25, 27, 0.06, 0.25, 0xf1c232, "paint");
    for (let i = 0; i < 3; i++) {
      const top = 0.75 - i * 0.25;
      b.box(140, top / 2, 117.45 + i * 0.36, 3, top, 0.36, platform, "rough");
    }
    // Air gates for each row.
    for (let i = 0; i < CARS; i++) for (const row of ROWS) {
      const x = 136 + i * 2.6 - row;
      b.box(x, 1.55, 113.7, 0.06, 1.1, 0.06, 0xd8d8d8, "metal");
      b.box(x, 2.05, 113.7, 0.06, 0.06, 0.06, 0xd8d8d8, "metal");
    }
    // Roof on posts with a scalloped valance.
    for (const x of [128, 134, 140, 146, 152]) for (const z of [110.2, 117.2]) b.box(x, 2.6, z, 0.28, 5.2, 0.28, wood, "wood");
    b.box(141, 5.3, 113.7, 29, 0.35, 8.4, roof, "paint");
    b.box(141, 5.75, 113.7, 27, 0.6, 6.4, 0x7d1a24, "paint", 0);
    for (let x = 127; x <= 155; x += 1) b.sphere(x, 5.05, 117.95, 0.34, x % 2 ? roof : trim, "cloth", 0.7);
    b.box(141, 3.3, 109.95, 28, 1.6, 0.15, 0x6e4a33, "wood");
    // Operator booth.
    b.box(152.5, 1.9, 116, 1.8, 1.8, 1.6, 0x2f5b44, "paint");
    b.box(152.5, 2.2, 116.82, 1.4, 0.8, 0.05, 0x9fd0e0, "glass");
    b.box(152.5, 2.9, 116, 2, 0.15, 1.8, roof, "paint");
    this.group.add(b.build("draken-station"));
    const sign = signMesh(signTexture(["DRAKEN", "BERG- OCH DALBANA · 38 METER FRITT FALL"], { background: "#1f5e36", ink: "#ffd35a", outline: "#0d2416" }), 12, 3);
    sign.position.set(141, 7.3, 117.95);
    this.group.add(sign);
    const back = sign.clone();
    back.position.z = 109.6;
    back.rotation.y = Math.PI;
    this.group.add(back);
    const edge: THREE.Vector3[] = [new THREE.Vector3(127, BASE + 5.5, 118), new THREE.Vector3(155, BASE + 5.5, 118)];
    bulbs.line(edge, 0.7, [1, 0, 2]);
    bulbs.line([new THREE.Vector3(135, BASE + 8.9, 118), new THREE.Vector3(147, BASE + 8.9, 118)], 0.6, [0, 1]);
  }

  private buildCar(index: number): THREE.Group {
    const b = new Builder();
    const dark = 0x2b2d30, seat = 0x26262b, bar = 0xf1c232;
    for (const z of [-0.72, 0.72]) {
      b.box(0, -0.02, z, 1.25, 0.2, 0.42, dark, "metal");
      for (const side of [-1, 1]) {
        b.cylinder(side * HALF_GAUGE, 0.08, z - 0.12, 0.13, 0.1, 0x111111, "metal", 0, 0, Math.PI / 2);
        b.cylinder(side * HALF_GAUGE, 0.08, z + 0.12, 0.13, 0.1, 0x111111, "metal", 0, 0, Math.PI / 2);
        b.cylinder(side * (HALF_GAUGE - 0.12), -0.12, z, 0.08, 0.08, 0x111111, "metal", 0, 0, Math.PI / 2);
      }
    }
    b.box(0, 0.22, 0, 0.5, 0.14, 2.2, dark, "metal");
    // Hollow tub with rounded sides and the dragon's scales in gold trim.
    b.box(0, 0.32, -0.05, 1.5, 0.1, 2.1, DRAGON, "paint");
    for (const side of [-1, 1]) {
      b.box(side * 0.77, 0.58, -0.05, 0.08, 0.56, 2.15, DRAGON, "paint");
      b.box(side * 0.77, 0.87, -0.05, 0.12, 0.05, 2.2, GOLD, "metal");
      b.box(side * 0.82, 0.52, -0.05, 0.05, 0.36, 1.9, 0x24703a, "paint");
      for (let k = 0; k < 4; k++) b.sphere(side * 0.83, 0.6, -0.8 + k * 0.5, 0.12, GOLD, "metal", 0.6);
    }
    for (const z of [1.02, -1.12]) {
      b.box(0, 0.58, z, 1.5, 0.56, 0.08, DRAGON, "paint");
      b.box(0, 0.87, z, 1.6, 0.05, 0.12, GOLD, "metal");
    }
    b.box(0, 0.52, -0.08, 1.46, 0.36, 0.08, 0x1d5a31, "paint");
    for (const row of ROWS) {
      for (const side of [-1, 1]) {
        b.box(side * 0.36, SEAT_HEIGHT - 0.05, row, 0.58, 0.1, 0.52, seat, "cloth");
        b.box(side * 0.36, SEAT_HEIGHT + 0.36, row - 0.3, 0.58, 0.72, 0.1, seat, "cloth");
        b.box(side * 0.36, SEAT_HEIGHT + 0.84, row - 0.32, 0.36, 0.26, 0.12, seat, "cloth");
      }
      b.cylinder(0, SEAT_HEIGHT + 0.28, row + 0.26, 0.04, 1.3, bar, "metal", 0, 0, Math.PI / 2);
      for (const side of [-1, 1]) b.beam(new THREE.Vector3(side * 0.62, SEAT_HEIGHT + 0.28, row + 0.26), new THREE.Vector3(side * 0.62, SEAT_HEIGHT - 0.05, row - 0.05), 0.035, bar);
    }
    // Spikes along the dragon's back.
    b.add(new THREE.ConeGeometry(0.12, 0.38, 6), GOLD, "metal", new THREE.Matrix4().makeTranslation(0, 1.0, -1.15));
    if (index === 0) this.dragonHead(b);
    if (index === CARS - 1) {
      const tail = new THREE.ConeGeometry(0.28, 1.8, 10);
      tail.rotateX(-Math.PI / 2 - 0.25);
      b.add(tail, DRAGON, "paint", new THREE.Matrix4().makeTranslation(0, 0.72, -1.95));
      b.add(new THREE.ConeGeometry(0.2, 0.45, 4), GOLD, "metal", new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.98, -2.6));
    }
    const riders = new Builder();
    let seed = index * 7 + 3;
    let standIn: THREE.Group | null = null;
    for (const row of ROWS) for (const side of [-1, 1]) {
      seed++;
      const matrix = new THREE.Matrix4().makeTranslation(side * 0.36, SEAT_HEIGHT, row - 0.04);
      if (index === 0 && row === ROWS[0] && side === 1) {
        // A stand-in rider that hides while the player sits here.
        const own = new Builder();
        addRider(own, matrix, seed, "bar");
        standIn = own.build("draken-reservplats");
      } else addRider(riders, matrix, seed, seed % 3 === 0 ? "bar" : seed % 3 === 1 ? "up" : "rail", seed % 4 === 0);
    }
    const group = b.build(`draken-vagn-${index + 1}`);
    group.add(riders.build(`draken-vagn-${index + 1}-åkare`, true));
    if (standIn) { group.add(standIn); group.userData.playerSeat = standIn; }
    return group;
  }

  private dragonHead(b: Builder): void {
    const scale = 0x26773f;
    b.box(0, 0.6, 1.2, 1.0, 0.44, 0.4, DRAGON, "paint");
    const neck = new THREE.CylinderGeometry(0.2, 0.3, 0.7, 12);
    b.add(neck, DRAGON, "paint", new THREE.Matrix4().compose(new THREE.Vector3(0, 0.82, 1.5), new THREE.Quaternion().setFromEuler(new THREE.Euler(1.0, 0, 0)), new THREE.Vector3(1, 1, 1)));
    b.sphere(0, 0.98, 1.86, 0.26, DRAGON, "paint", 0.85);
    b.box(0, 0.9, 2.18, 0.34, 0.22, 0.52, DRAGON, "paint");
    b.box(0, 0.76, 2.14, 0.3, 0.09, 0.46, scale, "paint");
    for (const side of [-1, 1]) {
      b.sphere(side * 0.15, 1.06, 2.03, 0.062, 0xffd23a, "glow");
      b.sphere(side * 0.15, 1.06, 2.07, 0.03, 0x111111, "rough");
      b.sphere(side * 0.08, 0.95, 2.44, 0.03, 0x16301f, "rough");
      const horn = new THREE.ConeGeometry(0.05, 0.3, 7);
      b.add(horn, 0xf4ead2, "paint", new THREE.Matrix4().compose(new THREE.Vector3(side * 0.13, 1.22, 1.74), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.9, 0, side * -0.35)), new THREE.Vector3(1, 1, 1)));
      for (let k = 0; k < 3; k++) {
        const tooth = new THREE.ConeGeometry(0.022, 0.07, 4);
        tooth.rotateX(Math.PI);
        b.add(tooth, 0xffffff, "paint", new THREE.Matrix4().makeTranslation(side * 0.13, 0.79, 2.02 + k * 0.13));
      }
      // Small folded wings on the sides of the front car.
      const wing = new THREE.BufferGeometry();
      wing.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.6, 0, 0, -0.7, side * 0.75, 0.45, -0.2, 0, 0, -0.7, 0, 0, 0.6, side * 0.75, 0.45, -0.2], 3));
      wing.computeVertexNormals();
      b.add(wing, 0x1f5e36, "cloth", new THREE.Matrix4().makeTranslation(side * 0.8, 0.8, 0));
    }
  }
}
