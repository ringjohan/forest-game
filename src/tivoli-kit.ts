import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Shared building blocks for the amusement park: merged meshes, signs, bulbs, riders and ride feel. */
export type Kind = "paint" | "metal" | "wood" | "cloth" | "glass" | "glow" | "rough";

const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: true });
const materials: Record<Kind, THREE.Material> = {
  paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.08 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.82 }),
  wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86 }),
  cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, side: THREE.DoubleSide }),
  glass: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.25, transparent: true, opacity: 0.38, depthWrite: false }),
  glow: glowMaterial,
  rough: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
};

export function fairMaterial(kind: Kind): THREE.Material { return materials[kind]; }

/** Bulbs and neon glow softly by day and blaze at night. */
export function setFairNight(night: number): void {
  glowMaterial.color.setScalar(THREE.MathUtils.lerp(0.95, 2.1, night));
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitCylinder = new THREE.CylinderGeometry(1, 1, 1, 14, 1);
const unitSphere = new THREE.SphereGeometry(1, 14, 10);
const color = new THREE.Color();
const up = new THREE.Vector3(0, 1, 0);

/** Collects transformed, vertex-coloured parts and merges them into one mesh per material. */
export class Builder {
  private readonly parts = new Map<Kind, THREE.BufferGeometry[]>();
  private readonly matrix = new THREE.Matrix4();
  private readonly quaternion = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private readonly position = new THREE.Vector3();
  private readonly scale = new THREE.Vector3();

  add(geometry: THREE.BufferGeometry, tint: THREE.ColorRepresentation, kind: Kind, matrix?: THREE.Matrix4): this {
    const part = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    if (matrix) part.applyMatrix4(matrix);
    for (const name of Object.keys(part.attributes)) if (!["position", "normal", "uv"].includes(name)) part.deleteAttribute(name);
    if (!part.getAttribute("uv")) part.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(part.getAttribute("position").count * 2), 2));
    if (!part.getAttribute("normal")) part.computeVertexNormals();
    color.set(tint);
    const count = part.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b; }
    part.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    let list = this.parts.get(kind);
    if (!list) this.parts.set(kind, list = []);
    list.push(part);
    return this;
  }

  private compose(x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
    this.quaternion.setFromEuler(this.euler.set(rx, ry, rz));
    return this.matrix.compose(this.position.set(x, y, z), this.quaternion, this.scale.set(sx, sy, sz));
  }

  box(x: number, y: number, z: number, sx: number, sy: number, sz: number, tint: THREE.ColorRepresentation, kind: Kind = "paint", ry = 0, rx = 0, rz = 0): this {
    return this.add(unitBox, tint, kind, this.compose(x, y, z, sx, sy, sz, rx, ry, rz));
  }

  cylinder(x: number, y: number, z: number, radius: number, height: number, tint: THREE.ColorRepresentation, kind: Kind = "paint", rx = 0, ry = 0, rz = 0): this {
    return this.add(unitCylinder, tint, kind, this.compose(x, y, z, radius, height, radius, rx, ry, rz));
  }

  sphere(x: number, y: number, z: number, radius: number, tint: THREE.ColorRepresentation, kind: Kind = "paint", sy = 1): this {
    return this.add(unitSphere, tint, kind, this.compose(x, y, z, radius, radius * sy, radius));
  }

  /** A round bar between two points. */
  beam(a: THREE.Vector3, b: THREE.Vector3, radius: number, tint: THREE.ColorRepresentation, kind: Kind = "metal", sides = 8): this {
    const direction = new THREE.Vector3().subVectors(b, a);
    const length = direction.length();
    if (length < 1e-4) return this;
    const geometry = sides === 14 ? unitCylinder : cylinderOf(sides);
    this.quaternion.setFromUnitVectors(up, direction.divideScalar(length));
    this.matrix.compose(this.position.addVectors(a, b).multiplyScalar(0.5), this.quaternion, this.scale.set(radius, length, radius));
    return this.add(geometry, tint, kind, this.matrix);
  }

  get empty(): boolean { return this.parts.size === 0; }

  build(name: string, shadows = true): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    for (const [kind, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      if (!merged) throw new Error(`Kunde inte slå ihop delarna i ${name}.`);
      for (const part of list) part.dispose();
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, materials[kind]);
      mesh.name = `${name}-${kind}`;
      mesh.castShadow = shadows && kind !== "glass" && kind !== "glow";
      mesh.receiveShadow = kind !== "glow";
      group.add(mesh);
    }
    this.parts.clear();
    return group;
  }
}

const cylinders = new Map<number, THREE.CylinderGeometry>();
function cylinderOf(sides: number): THREE.CylinderGeometry {
  let geometry = cylinders.get(sides);
  if (!geometry) cylinders.set(sides, geometry = new THREE.CylinderGeometry(1, 1, 1, sides, 1));
  return geometry;
}

/** Hand-painted carnival sign: lettering with outline and a dotted bulb border. */
export function signTexture(lines: string[], options: { width?: number; height?: number; background?: string; ink?: string; outline?: string; border?: string; font?: string } = {}): THREE.CanvasTexture {
  const width = options.width ?? 1024, height = options.height ?? 256;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Tivolit kräver en 2D-canvas för skyltarna.");
  const background = options.background ?? "#9b1b30";
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, "#ffffff22");
  gradient.addColorStop(1, "#00000033");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  const border = options.border ?? "#ffd76a";
  ctx.strokeStyle = border;
  ctx.lineWidth = height * 0.035;
  ctx.strokeRect(height * 0.06, height * 0.06, width - height * 0.12, height - height * 0.12);
  ctx.fillStyle = "#fff3c4";
  const step = height * 0.12;
  for (let x = step; x < width; x += step) for (const y of [height * 0.06, height * 0.94]) { ctx.beginPath(); ctx.arc(x, y, height * 0.022, 0, Math.PI * 2); ctx.fill(); }
  for (let y = step; y < height - step / 2; y += step) for (const x of [height * 0.06, width - height * 0.06]) { ctx.beginPath(); ctx.arc(x, y, height * 0.022, 0, Math.PI * 2); ctx.fill(); }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((line, i) => {
    const main = i === 0;
    const size = main ? height * (lines.length > 1 ? 0.42 : 0.56) : height * 0.17;
    ctx.font = `${main ? 900 : 600} ${Math.round(size)}px ${options.font ?? '"Trebuchet MS", "Arial Black", Arial, sans-serif'}`;
    const y = lines.length === 1 ? height / 2 : main ? height * 0.42 : height * (0.74 + (i - 1) * 0.18);
    ctx.lineJoin = "round";
    ctx.lineWidth = size * 0.16;
    ctx.strokeStyle = options.outline ?? "#3a0d12";
    ctx.strokeText(line, width / 2, y, width * 0.88);
    ctx.fillStyle = options.ink ?? "#ffe08a";
    ctx.fillText(line, width / 2, y, width * 0.88);
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A sign board that lights up at night, with a plain painted back. */
export function signMesh(texture: THREE.Texture, width: number, height: number): THREE.Group {
  const material = new THREE.MeshStandardMaterial({ map: texture, emissiveMap: texture, emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.6 });
  signs.push(material);
  const group = new THREE.Group();
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  face.position.z = 0.03;
  const back = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, height + 0.12, 0.05), signBack);
  back.castShadow = true;
  group.add(face, back);
  return group;
}
const signBack = new THREE.MeshStandardMaterial({ color: 0x3b2f2a, roughness: 0.8 });
const signs: THREE.MeshStandardMaterial[] = [];
export function updateSigns(night: number): void {
  for (const sign of signs) sign.emissiveIntensity = 0.22 + night * 0.85;
}

const BULB_COLORS = [0xfff1c4, 0xffd25a, 0xff5a4a, 0x7ad7ff, 0x8dff9a, 0xff8bd8].map(c => new THREE.Color(c));

/** Thousands of light bulbs in one draw call, with a marquee chase. */
export class Bulbs {
  readonly mesh: THREE.InstancedMesh;
  private readonly palette: number[] = [];
  private readonly chase: number[] = [];
  private count = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly tint = new THREE.Color();

  constructor(capacity: number, radius = 0.09) {
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(radius, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: true }), capacity);
    this.mesh.name = "tivoli-bulbs";
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
  }

  add(position: THREE.Vector3, palette = 0, chase = -1): void {
    if (this.count >= this.mesh.instanceMatrix.count) return;
    this.dummy.position.copy(position);
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(this.count, this.dummy.matrix);
    this.mesh.setColorAt(this.count, BULB_COLORS[palette % BULB_COLORS.length]);
    this.palette.push(palette % BULB_COLORS.length);
    this.chase.push(chase);
    this.count++;
    this.mesh.count = this.count;
  }

  /** Bulbs along a line or arc, alternating colours, chasing in sequence. */
  line(points: THREE.Vector3[], spacing: number, palettes: number[], chase = true): void {
    let order = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      const steps = Math.max(1, Math.round(a.distanceTo(b) / spacing));
      for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
        this.add(new THREE.Vector3().lerpVectors(a, b, k / steps), palettes[order % palettes.length], chase ? order : -1);
        order++;
      }
    }
  }

  finish(): void {
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.computeBoundingSphere();
  }

  update(elapsed: number, night: number): void {
    const bright = THREE.MathUtils.lerp(1, 2.4, night);
    const dim = THREE.MathUtils.lerp(0.5, 0.42, night);
    const phase = Math.floor(elapsed * 7);
    for (let i = 0; i < this.count; i++) {
      const chase = this.chase[i];
      const on = chase < 0 ? 1 : (chase + phase) % 3 === 0 ? 1 : 0.35;
      this.tint.copy(BULB_COLORS[this.palette[i]]).multiplyScalar(chase < 0 ? bright * 0.85 : THREE.MathUtils.lerp(dim, bright, on));
      this.mesh.setColorAt(i, this.tint);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

const SKIN = [0xe0b48e, 0xc58d63, 0x8d5b3d, 0xf1caa5];
const HAIR = [0x3b2c22, 0x7a4b25, 0xd8b26a, 0x1d1712, 0xa63c22];
const SHIRTS = [0xd94f45, 0x3f7fc4, 0xf2c14e, 0x4fa36b, 0x9a5bc1, 0xf08a4b, 0x2f9fa6, 0xeeeeee];
const TROUSERS = [0x2d3b55, 0x4a4036, 0x5d6b7a, 0x2a2a2a];

/** The rider's own legs, shown in first person on floorless seats so the drop below the feet is visible. */
export function addLegs(builder: Builder, matrix: THREE.Matrix4): void {
  const m = new THREE.Matrix4();
  const local = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0) =>
    m.copy(matrix).multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(sx, sy, sz)));
  for (const side of [-1, 1]) {
    builder.add(unitCylinder, 0x5d6b7a, "cloth", local(side * 0.11, 0.06, 0.22, 0.08, 0.46, 0.08, Math.PI / 2));
    builder.add(unitCylinder, 0x5d6b7a, "cloth", local(side * 0.11, -0.2, 0.45, 0.07, 0.46, 0.07, 0.12));
    builder.add(unitBox, 0x3a2c22, "rough", local(side * 0.11, -0.45, 0.52, 0.12, 0.1, 0.27));
  }
}

/**
 * A cheap seated rider: one merged mesh, origin on the seat, facing +Z.
 * Pose "up" raises the arms, "bar" holds the lap bar, "rail" grips the sides, "horse" straddles a saddle.
 */
export function addRider(builder: Builder, matrix: THREE.Matrix4, seed: number, pose: "up" | "bar" | "rail" | "horse" = "bar", child = false): void {
  const s = child ? 0.74 : 1;
  const pick = <T,>(list: T[], salt: number) => list[Math.abs(Math.floor(Math.sin(seed * 12.9898 + salt * 78.233) * 43758.5453)) % list.length];
  const skin = pick(SKIN, 1), hair = pick(HAIR, 2), shirt = pick(SHIRTS, 3), trousers = pick(TROUSERS, 4);
  const m = new THREE.Matrix4();
  const local = (x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0) =>
    m.copy(matrix).multiply(new THREE.Matrix4().compose(
      new THREE.Vector3(x * s, y * s, z * s), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx * s, sy * s, sz * s)));
  builder.add(unitSphere, shirt, "cloth", local(0, 0.36, -0.02, 0.21, 0.32, 0.16));
  builder.add(unitSphere, skin, "rough", local(0, 0.82, 0, 0.13, 0.15, 0.13));
  builder.add(unitSphere, hair, "rough", local(0, 0.88, -0.03, 0.135, 0.11, 0.135));
  for (const side of [-1, 1]) {
    if (pose === "horse") {
      builder.add(unitCylinder, trousers, "cloth", local(side * 0.17, -0.08, 0.06, 0.075, 0.42, 0.075, 0.25, 0, side * 0.35));
      builder.add(unitCylinder, trousers, "cloth", local(side * 0.26, -0.42, 0.1, 0.065, 0.38, 0.065, -0.15));
    } else {
      builder.add(unitCylinder, trousers, "cloth", local(side * 0.1, 0.07, 0.2, 0.075, 0.42, 0.075, Math.PI / 2));
      builder.add(unitCylinder, trousers, "cloth", local(side * 0.1, -0.14, 0.42, 0.065, 0.42, 0.065));
    }
    if (pose === "up") {
      builder.add(unitCylinder, shirt, "cloth", local(side * 0.24, 0.78, 0.02, 0.055, 0.6, 0.055, 0, 0, -side * 0.25));
      builder.add(unitSphere, skin, "rough", local(side * 0.32, 1.1, 0.04, 0.06, 0.06, 0.06));
    } else if (pose === "bar") {
      builder.add(unitCylinder, shirt, "cloth", local(side * 0.2, 0.36, 0.17, 0.055, 0.44, 0.055, 1.1, 0, 0));
      builder.add(unitSphere, skin, "rough", local(side * 0.17, 0.27, 0.36, 0.06, 0.06, 0.06));
    } else {
      builder.add(unitCylinder, shirt, "cloth", local(side * 0.27, 0.35, 0.03, 0.055, 0.42, 0.055, 0.3, 0, side * 0.35));
      builder.add(unitSphere, skin, "rough", local(side * 0.35, 0.16, 0.08, 0.06, 0.06, 0.06));
    }
  }
}

/**
 * Head-and-body response to the forces of a ride, measured from the seat's path.
 * Produces G-forces, a lagging head, vibration and a speed-dependent field of view.
 */
export class RideFeel {
  /** Specific force in the rider's frame, in g: x right, y up through the seat, z backwards. */
  readonly g = new THREE.Vector3(0, 1, 0);
  speed = 0;
  private readonly lastPosition = new THREE.Vector3();
  private readonly lastVelocity = new THREE.Vector3();
  private readonly acceleration = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly offsetVelocity = new THREE.Vector3();
  private readonly roll = { value: 0, velocity: 0 };
  private readonly pitch = { value: 0, velocity: 0 };
  private samples = 0;
  private time = 0;
  private readonly scratch = new THREE.Vector3();
  private readonly inverse = new THREE.Quaternion();

  reset(): void {
    this.samples = 0;
    this.g.set(0, 1, 0);
    this.offset.set(0, 0, 0);
    this.offsetVelocity.set(0, 0, 0);
    this.roll.value = this.roll.velocity = this.pitch.value = this.pitch.velocity = 0;
    this.acceleration.set(0, 0, 0);
    this.speed = 0;
  }

  /**
   * Applies the rider's head response to a camera placed at the seat's eye.
   * `vibration` is metres of track rumble at full speed; `fovBoost` scales speed widening.
   */
  apply(camera: THREE.PerspectiveCamera, eye: THREE.Vector3, orientation: THREE.Quaternion, dt: number, vibration: number, fovBoost: number, baseFov = 70): void {
    if (dt > 0) {
      this.time += dt;
      if (this.samples > 0) {
        const velocity = this.scratch.subVectors(eye, this.lastPosition).divideScalar(dt);
        if (velocity.length() > 120) velocity.copy(this.lastVelocity); // teleport after a reset
        if (this.samples > 1) {
          const raw = velocity.clone().sub(this.lastVelocity).divideScalar(dt);
          if (raw.length() > 120) raw.setLength(120);
          this.acceleration.lerp(raw, 1 - Math.exp(-dt / 0.07));
        }
        this.lastVelocity.copy(velocity);
        this.speed = velocity.length();
      }
      this.samples++;
      this.lastPosition.copy(eye);
      this.inverse.copy(orientation).invert();
      const force = this.scratch.copy(this.acceleration);
      force.y += 9.81;
      force.applyQuaternion(this.inverse).divideScalar(9.81);
      if (this.samples > 2) this.g.lerp(force, 1 - Math.exp(-dt / 0.05));
      // A damped spring: the head lags behind the seat and settles back.
      const steps = Math.ceil(dt / 0.008);
      const h = dt / steps;
      const target = new THREE.Vector3(
        THREE.MathUtils.clamp(-this.g.x * 0.06, -0.12, 0.12),
        THREE.MathUtils.clamp(-(this.g.y - 1) * 0.035, -0.14, 0.09),
        THREE.MathUtils.clamp(-this.g.z * 0.05, -0.1, 0.1),
      );
      for (let i = 0; i < steps; i++) {
        this.offsetVelocity.addScaledVector(this.scratch.subVectors(target, this.offset), 150 * h).multiplyScalar(1 - 14 * h);
        this.offset.addScaledVector(this.offsetVelocity, h);
        spring(this.roll, THREE.MathUtils.clamp(this.g.x * 0.09, -0.16, 0.16), h);
        spring(this.pitch, THREE.MathUtils.clamp(-this.g.z * 0.06 - (this.g.y - 1) * 0.018, -0.12, 0.12), h);
      }
    }
    const rumble = vibration * Math.min(1, this.speed / 25);
    const t = this.time;
    const shake = new THREE.Vector3(
      (Math.sin(t * 71.3) + Math.sin(t * 43.1 + 1.3)) * rumble,
      (Math.sin(t * 89.7 + 0.4) + Math.sin(t * 53.9)) * rumble,
      0,
    );
    camera.position.copy(eye).add(this.offset.clone().add(shake).applyQuaternion(orientation));
    camera.quaternion.copy(orientation)
      .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch.value + shake.y * 0.6, 0, this.roll.value + shake.x * 0.5)));
    const airtime = Math.max(0, 0.35 - this.g.y) * 6;
    const fov = baseFov + Math.min(18, this.speed * 0.55) * fovBoost + airtime;
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = THREE.MathUtils.lerp(camera.fov, fov, dt > 0 ? 1 - Math.exp(-dt * 6) : 1);
      camera.updateProjectionMatrix();
    }
  }
}

function spring(state: { value: number; velocity: number }, target: number, h: number): void {
  state.velocity += (target - state.value) * 120 * h;
  state.velocity *= 1 - 13 * h;
  state.value += state.velocity * h;
}

/** Look direction relative to a seat, steered by mouse or arrow keys. */
export interface RideLook { yaw: number; pitch: number }

export interface RideHud {
  status: string;
  /** m/s */
  speed: number;
  /** metres above the park ground */
  height: number;
  detail?: string;
}

/** What the ride sounds like right now; read by the fair audio. */
export interface RideSound {
  /** Air rushing past, 0..1. */
  wind: number;
  /** Wheels and structure, 0..1. */
  rumble: number;
  /** Chain lift ratchet clicks per second (0 = silent). */
  clicks: number;
  /** Set for one frame when riders should scream. */
  scream: boolean;
  /** One-shot mechanical sound cue. */
  cue?: "bump" | "brake" | "release" | "bell";
}

export interface RideInput { throttle: number; steer: number; brake: boolean }

/** A ride the player can board. Seat frames face +Z with +Y up through the seat. */
export interface Ride {
  readonly id: string;
  readonly name: string;
  readonly tagline: string;
  /** Where the boarding prompt appears (world). */
  readonly entrance: THREE.Vector3;
  /** Where the player steps off (world) and which way they face. */
  readonly exit: THREE.Vector3;
  readonly exitHeading: number;
  readonly riding: boolean;
  /** The player's ride is over and the ride stands still. */
  readonly finished: boolean;
  /** The ride stands still, so E may step off early. */
  readonly canLeave: boolean;
  /** Metres of rumble at speed and how much speed widens the view. */
  readonly vibration: number;
  readonly fovBoost: number;
  /** Rides the player drives (bumper cars) use a chase camera by default. */
  readonly driven?: boolean;
  /** Extra parts shown only in first person, like the rider's own dangling legs. */
  readonly firstPerson?: THREE.Object3D;
  readonly hud: RideHud;
  readonly sound: RideSound;
  board(): void;
  leave(): void;
  update(dt: number, elapsed: number, input: RideInput | null): void;
  /** Eye position and seat orientation for the first-person camera. */
  eye(position: THREE.Vector3, orientation: THREE.Quaternion): void;
  /** Transform for the player's seated character group. */
  seat(position: THREE.Vector3, orientation: THREE.Quaternion): void;
  /** Third-person camera that follows the ride. */
  chase(camera: THREE.PerspectiveCamera, dt: number): void;
  /** Solid parts for aircraft, arrows and the camera. */
  solidAt(x: number, y: number, z: number, radius: number): boolean;
}

/** Character groups put the seat surface this far above their origin when seated. */
export const SEATED_HIP = 0.62;
/** Seated eye height above the seat surface. */
export const SEATED_EYE = 0.8;

/** Builds a camera orientation that looks along +Z of a seat frame (with the seat's up), turned by the rider's head. */
export function seatOrientation(seat: THREE.Quaternion, look: RideLook, out = new THREE.Quaternion()): THREE.Quaternion {
  // Seat frames face +Z; cameras look down -Z, so turn around first.
  return out.copy(seat)
    .multiply(new THREE.Quaternion().setFromAxisAngle(up, Math.PI + look.yaw))
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), look.pitch));
}
