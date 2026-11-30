import * as THREE from "three";
import { segmentSphereHit } from "./combat";

const wood = new THREE.MeshStandardMaterial({ color: 0x936036, roughness: 0.8 });
const gold = new THREE.MeshStandardMaterial({ color: 0xe0b65f, metalness: 0.55, roughness: 0.3 });
const laminate = new THREE.MeshStandardMaterial({ color: 0x5e3b22, roughness: 0.42 });
const leather = new THREE.MeshStandardMaterial({ color: 0x2f2119, roughness: 0.7 });
const cord = new THREE.MeshStandardMaterial({ color: 0xd8ccb0, roughness: 0.9 });
const blank = new THREE.MeshStandardMaterial({ color: 0x1f2a22, roughness: 0.3, metalness: 0.2 });
const cork = new THREE.MeshStandardMaterial({ color: 0xa58456, roughness: 0.95 });
const alloy = new THREE.MeshStandardMaterial({ color: 0x8c9196, roughness: 0.32, metalness: 0.85 });
const steelTip = new THREE.MeshStandardMaterial({ color: 0xaeb4b8, roughness: 0.28, metalness: 0.9 });

function shaded(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** A flat-limbed bow swept along a curve, with a thicker riser and tips that curve forward. */
function limbGeometry(curve: THREE.Curve<THREE.Vector3>, width: (t: number) => number, thickness: (t: number) => number, steps = 48, sides = 8): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  const across = new THREE.Vector3(1, 0, 0);
  const normal = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const point = curve.getPoint(t);
    normal.crossVectors(curve.getTangent(t), across).normalize();
    for (let j = 0; j < sides; j++) {
      const a = j / sides * Math.PI * 2;
      positions.push(point.x + Math.cos(a) * width(t), point.y + normal.y * Math.sin(a) * thickness(t), point.z + normal.z * Math.sin(a) * thickness(t));
      if (i < steps) {
        const k = i * sides + j, next = i * sides + (j + 1) % sides;
        indices.push(k, next, k + sides, next, next + sides, k + sides);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Bow in its own frame: limbs along Y, string ends at y = ±0.7 and z = 0, grip at z = 0.39. */
export function makeBow(): THREE.Group {
  const group = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.77, 0.06), new THREE.Vector3(0, -0.7, 0), new THREE.Vector3(0, -0.45, 0.22),
    new THREE.Vector3(0, -0.13, 0.37), new THREE.Vector3(0, 0, 0.385), new THREE.Vector3(0, 0.13, 0.37),
    new THREE.Vector3(0, 0.45, 0.22), new THREE.Vector3(0, 0.7, 0), new THREE.Vector3(0, 0.77, 0.06),
  ]);
  const riser = (t: number) => 1 - THREE.MathUtils.smoothstep(Math.abs(t - 0.5), 0.05, 0.12);
  const taper = (t: number) => 1 - Math.abs(t - 0.5) * 1.3;
  group.add(shaded(limbGeometry(curve, t => 0.006 + 0.012 * taper(t) + 0.006 * riser(t), t => 0.004 + 0.006 * taper(t) + 0.012 * riser(t)), laminate));
  const grip = new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => new THREE.Vector2(0.021 + (i % 2) * 0.0015, -0.06 + i * 0.015)), 12);
  const gripMesh = shaded(grip, leather);
  gripMesh.position.z = 0.39;
  group.add(gripMesh);
  const rest = shaded(new THREE.BoxGeometry(0.012, 0.008, 0.02), leather);
  rest.position.set(0.018, 0.07, 0.392);
  group.add(rest);
  const string = shaded(new THREE.CylinderGeometry(0.0016, 0.0016, 1.4, 4), cord);
  group.add(string);
  for (const y of [-0.69, 0.69, 0]) {
    const serving = shaded(new THREE.CylinderGeometry(0.0028, 0.0028, y === 0 ? 0.1 : 0.03, 6), y === 0 ? leather : cord);
    serving.position.y = y;
    group.add(serving);
  }
  return group;
}

/** Spinning rod in its own frame: cork handle around the origin, the blank rising along +Y to 1.95. */
export function makeFishingRod(): THREE.Group {
  const group = new THREE.Group();
  const rod = shaded(new THREE.CylinderGeometry(0.0035, 0.012, 1.75, 8), blank);
  rod.position.y = 1.08;
  group.add(rod);
  const handle = new THREE.LatheGeometry([
    new THREE.Vector2(0.0, -0.3), new THREE.Vector2(0.013, -0.3), new THREE.Vector2(0.016, -0.26), new THREE.Vector2(0.015, -0.08),
    new THREE.Vector2(0.013, -0.05), new THREE.Vector2(0.013, 0.05), new THREE.Vector2(0.016, 0.08), new THREE.Vector2(0.015, 0.2), new THREE.Vector2(0.012, 0.22),
  ], 12);
  group.add(shaded(handle, cork));
  const seat = shaded(new THREE.CylinderGeometry(0.0145, 0.0145, 0.1, 12), alloy);
  group.add(seat);
  // Spinning reel hanging under the rod: foot, body, spool, bail and crank.
  const reel = new THREE.Group();
  reel.position.set(0, 0, 0.018);
  const foot = shaded(new THREE.BoxGeometry(0.008, 0.06, 0.03), alloy);
  foot.position.z = 0.015;
  const body = shaded(new THREE.SphereGeometry(0.03, 12, 8), alloy);
  body.scale.set(0.8, 1, 0.9);
  body.position.z = 0.05;
  const spool = shaded(new THREE.CylinderGeometry(0.024, 0.024, 0.03, 16), gold);
  spool.position.set(0, 0.04, 0.055);
  const bail = shaded(new THREE.TorusGeometry(0.03, 0.0025, 6, 16, Math.PI), alloy);
  bail.position.set(0, 0.055, 0.055);
  bail.rotation.x = Math.PI / 2;
  const crank = shaded(new THREE.BoxGeometry(0.05, 0.004, 0.006), alloy);
  crank.position.set(0.04, -0.005, 0.05);
  const knob = shaded(new THREE.CylinderGeometry(0.006, 0.006, 0.016, 8), cork);
  knob.position.set(0.065, -0.005, 0.05);
  knob.rotation.z = Math.PI / 2;
  reel.add(foot, body, spool, bail, crank, knob);
  group.add(reel);
  // Line guides shrinking towards the tip, and the line running from the spool through them.
  const guides: THREE.Vector3[] = [];
  for (let i = 0; i < 5; i++) {
    const y = 0.45 + i * 0.32;
    const r = 0.018 - i * 0.003;
    const ring = shaded(new THREE.TorusGeometry(r, 0.0014, 5, 12), alloy);
    ring.position.set(0, y, 0.01 + r);
    group.add(ring);
    guides.push(new THREE.Vector3(0, y, 0.01 + r));
  }
  const line = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.04, 0.08), ...guides, new THREE.Vector3(0, 1.95, 0.006), new THREE.Vector3(0, 1.4, 0.35), new THREE.Vector3(0, 0.25, 0.42)]);
  group.add(new THREE.Mesh(new THREE.TubeGeometry(line, 64, 0.0007, 3, false), new THREE.MeshBasicMaterial({ color: 0xe8e4da, transparent: true, opacity: 0.7 })));
  return group;
}

export interface ArrowTarget {
  center: THREE.Vector3;
  radius: number;
  hit: () => void;
}

type Arrow = { group: THREE.Group; direction: THREE.Vector3; age: number };
export const ARROW_SPEED = 48;
export const ARROW_COOLDOWN = 0.38;

export class Archery {
  private readonly arrows: Arrow[] = [];
  private cooldown = 0;
  private readonly shaft = new THREE.CylinderGeometry(0.0055, 0.0055, 1.15, 6);
  private readonly tip = new THREE.ConeGeometry(0.016, 0.075, 4).scale(1, 1, 0.3);
  private readonly feather = new THREE.BoxGeometry(0.002, 0.11, 0.028);
  private readonly fletching = new THREE.MeshStandardMaterial({ color: 0x8a2f24, roughness: 0.8, side: THREE.DoubleSide });
  private readonly glowShaft = new THREE.CylinderGeometry(0.018, 0.018, 1.15, 5);
  private readonly trail = new THREE.MeshBasicMaterial({ color: 0xbaffef, transparent: true, opacity: 0.65 });

  constructor(private readonly scene: THREE.Scene) {}

  get count(): number { return this.arrows.length; }

  shoot(origin: THREE.Vector3, direction: THREE.Vector3): boolean {
    if (this.cooldown > 0) return false;
    if (!Number.isFinite(origin.lengthSq()) || !Number.isFinite(direction.lengthSq()) || direction.lengthSq() < 0.001) {
      throw new Error("Pilen saknar en giltig position eller riktning.");
    }
    this.cooldown = ARROW_COOLDOWN;
    const group = new THREE.Group();
    const shaft = new THREE.Mesh(this.shaft, wood);
    shaft.position.y = -0.575;
    group.add(shaft);
    const tip = new THREE.Mesh(this.tip, steelTip);
    tip.position.y = -0.03;
    group.add(tip);
    // Three vanes around the nock end.
    for (let k = 0; k < 3; k++) {
      const vane = new THREE.Mesh(this.feather, this.fletching);
      // The wide side points away from the shaft, so each vane stands out as a fin.
      vane.position.set(Math.cos(k * 2.094) * 0.0195, -1.05, Math.sin(k * 2.094) * 0.0195);
      vane.rotation.y = Math.PI / 2 - k * 2.094;
      group.add(vane);
    }
    const glow = new THREE.Mesh(this.glowShaft, this.trail);
    glow.scale.set(1.8, 2.2, 1.8);
    glow.position.y = -2.1;
    group.add(glow);
    group.position.copy(origin);
    const heading = direction.clone().normalize();
    group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), heading);
    this.scene.add(group);
    this.arrows.push({ group, direction: heading, age: 0 });
    return true;
  }

  update(dt: number, targets: () => ArrowTarget[], blocked: (point: THREE.Vector3) => boolean): number {
    this.cooldown = Math.max(0, this.cooldown - dt);
    let hits = 0;
    for (let i = this.arrows.length - 1; i >= 0; i--) {
      const arrow = this.arrows[i];
      arrow.age += dt;
      const start = arrow.group.position.clone();
      const end = start.clone().addScaledVector(arrow.direction, ARROW_SPEED * dt);
      let nearest = 1;
      let target: ArrowTarget | undefined;
      for (const candidate of targets()) {
        const t = segmentSphereHit(start, end, candidate.center, candidate.radius);
        if (t !== null && t <= nearest) { nearest = t; target = candidate; }
      }
      // Substeps stop fast arrows at walls/terrain before applying any enemy hit.
      const steps = Math.max(1, Math.ceil(start.distanceTo(end) / 0.15));
      let stopped = false;
      for (let step = 0; step <= steps; step++) {
        const t = Math.min(step / steps, nearest);
        arrow.group.position.lerpVectors(start, end, t);
        if (blocked(arrow.group.position)) { stopped = true; break; }
        if (t === nearest) break;
      }
      if (!stopped && target) { target.hit(); hits++; stopped = true; }
      if (stopped || arrow.age >= 5) {
        this.scene.remove(arrow.group);
        this.arrows.splice(i, 1);
      } else arrow.group.position.copy(end);
    }
    return hits;
  }

  clear(): void {
    for (const arrow of this.arrows) this.scene.remove(arrow.group);
    this.arrows.length = 0;
    this.cooldown = 0;
  }
}
