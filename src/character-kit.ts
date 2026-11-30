import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Shared building blocks for procedural, skinned people (see character-model.ts and hero-model.ts). */
export type Build = "male" | "female";

/** Material slots; "tooled" (embossed leather) and "fur" are only used by the hero. */
export type Slot = "skin" | "coat" | "trousers" | "accent" | "leather" | "hair" | "eye" | "metal" | "tooled" | "fur";
export const SLOTS: Slot[] = ["skin", "coat", "trousers", "accent", "leather", "hair", "eye", "metal", "tooled", "fur"];

/** Bone indices in the skeleton. */
export const B = {
  root: 0, body: 1, head: 2,
  armL: 3, elbowL: 4, handL: 5, armR: 6, elbowR: 7, handR: 8,
  legL: 9, kneeL: 10, legR: 11, kneeR: 12,
} as const;
export const BONE_COUNT = 13;

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
export const gauss = (d: number, s: number) => Math.exp(-(d * d) / (2 * s * s));
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export type Weights = number | ((p: THREE.Vector3) => [number, number, number]);
export type Tint = THREE.ColorRepresentation | ((p: THREE.Vector3, n: THREE.Vector3) => THREE.Color);

const KEEP = new Set(["position", "normal", "uv"]);
export const white = new THREE.Color(1, 1, 1);
export const tmpColor = new THREE.Color();
const tmpP = new THREE.Vector3();
const tmpN = new THREE.Vector3();

/** Collects skinned parts per material slot. */
export class Mesher {
  readonly parts = new Map<Slot, THREE.BufferGeometry[]>();

  /** In `coarse` mode small trims (pockets, buckles, eyes, ears) are left out entirely. */
  constructor(private readonly coarse = false) {}

  add(slot: Slot, source: THREE.BufferGeometry, matrix: THREE.Matrix4 | null, weights: Weights, tint: Tint = white): void {
    if (!source.index) throw new Error("Karaktärsdelar måste vara indexerade.");
    if (this.coarse && (slot === "eye" || slot === "metal" || source === ROUND_BOX || source === SMALL_SPHERE || source === BOX || source === DISC)) return;
    if (this.coarse && source === SPHERE && matrix && new THREE.Vector3().setFromMatrixScale(matrix).length() < 0.06) return;
    const g = source.clone();
    if (matrix) g.applyMatrix4(matrix);
    for (const name of Object.keys(g.attributes)) if (!KEEP.has(name)) g.deleteAttribute(name);
    const position = g.getAttribute("position");
    const count = position.count;
    if (!g.getAttribute("uv")) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(count * 2), 2));
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const normal = g.getAttribute("normal");
    const colors = new Float32Array(count * 3);
    const index = new Uint16Array(count * 4);
    const weight = new Float32Array(count * 4);
    const fixed = typeof tint === "function" ? null : tmpColor.set(tint).clone();
    for (let i = 0; i < count; i++) {
      tmpP.fromBufferAttribute(position, i);
      tmpN.fromBufferAttribute(normal, i);
      const c = fixed ?? (tint as (p: THREE.Vector3, n: THREE.Vector3) => THREE.Color)(tmpP, tmpN);
      colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
      if (typeof weights === "number") {
        index[i * 4] = weights;
        weight[i * 4] = 1;
      } else {
        const [a, b, w] = weights(tmpP);
        index[i * 4] = a; index[i * 4 + 1] = b;
        weight[i * 4] = w; weight[i * 4 + 1] = 1 - w;
      }
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(index, 4));
    g.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weight, 4));
    let list = this.parts.get(slot);
    if (!list) this.parts.set(slot, list = []);
    list.push(g);
  }

  build(): Map<Slot, THREE.BufferGeometry> {
    const result = new Map<Slot, THREE.BufferGeometry>();
    for (const [slot, list] of this.parts) {
      const merged = mergeGeometries(list, false);
      if (!merged) throw new Error(`Kunde inte bygga karaktärens ${slot}.`);
      for (const part of list) part.dispose();
      merged.computeBoundingSphere();
      result.set(slot, merged);
    }
    return result;
  }
}

export interface Ring { y: number; w: number; f: number; b?: number; x?: number; z?: number; p?: number }

/**
 * A smooth tube through horizontal superelliptic rings (ascending y). w is the half width,
 * f / b the depth in front of and behind the centre, p > 2 gives a boxier tailored section.
 */
export function tube(rings: Ring[], segments = 20, caps: { top?: boolean; bottom?: boolean } = {}, density = 12): THREE.BufferGeometry {
  segments = segs(segments);
  for (let i = 1; i < rings.length; i++) if (rings[i].y <= rings[i - 1].y) throw new Error("Ringarna måste stiga.");
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const stride = segments + 1;
  for (const ring of rings) {
    const e = 2 / (ring.p ?? 2);
    let perimeter = 0;
    let last: [number, number] | null = null;
    for (let j = 0; j <= segments; j++) {
      const a = j / segments * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const px = Math.sign(c) * Math.abs(c) ** e;
      const pz = Math.sign(s) * Math.abs(s) ** e;
      const x = (ring.x ?? 0) + px * ring.w;
      const z = (ring.z ?? 0) + pz * (pz > 0 ? ring.f : ring.b ?? ring.f);
      if (last) perimeter += Math.hypot(x - last[0], z - last[1]);
      last = [x, z];
      positions.push(x, ring.y, z);
    }
    for (let j = 0; j <= segments; j++) uvs.push(j / segments * perimeter * density, ring.y * density);
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * stride + j, b = (i + 1) * stride + j, c = a + 1, d = b + 1;
      indices.push(a, b, c, c, b, d);
    }
  }
  const cap = (ringIndex: number, top: boolean) => {
    const ring = rings[ringIndex];
    const center = positions.length / 3;
    positions.push(ring.x ?? 0, ring.y, ring.z ?? 0);
    uvs.push(0, ring.y * density);
    for (let j = 0; j < segments; j++) {
      const a = ringIndex * stride + j;
      if (top) indices.push(center, a + 1, a);
      else indices.push(center, a, a + 1);
    }
  };
  if (caps.bottom) cap(0, false);
  if (caps.top) cap(rings.length - 1, true);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Weld the shading across the seam column.
  const normal = geometry.getAttribute("normal");
  for (let i = 0; i < rings.length; i++) {
    const a = i * stride, b = i * stride + segments;
    tmpN.fromBufferAttribute(normal, a).add(new THREE.Vector3().fromBufferAttribute(normal, b)).normalize();
    normal.setXYZ(a, tmpN.x, tmpN.y, tmpN.z);
    normal.setXYZ(b, tmpN.x, tmpN.y, tmpN.z);
  }
  return geometry;
}

/** Catmull-Rom through a profile table: rows of [y, ...values]. */
export function profile(table: number[][], y: number): number[] {
  const n = table.length;
  if (y <= table[0][0]) return table[0].slice(1);
  if (y >= table[n - 1][0]) return table[n - 1].slice(1);
  let i = 0;
  while (table[i + 1][0] < y) i++;
  const p0 = table[Math.max(0, i - 1)], p1 = table[i], p2 = table[i + 1], p3 = table[Math.min(n - 1, i + 2)];
  const t = (y - p1[0]) / (p2[0] - p1[0]);
  const out: number[] = [];
  for (let k = 1; k < p1.length; k++) {
    const a = p0[k], b = p1[k], c = p2[k], d = p3[k];
    out.push(0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t));
  }
  return out;
}

// Body surface under the clothes: y, half width, front depth, back depth (male, at height scale 1).
export const TORSO: Record<Build, number[][]> = {
  male: [
    [0.82, 0.152, 0.086, 0.1], [0.87, 0.173, 0.094, 0.112], [0.95, 0.161, 0.094, 0.106],
    [1.04, 0.146, 0.094, 0.091], [1.12, 0.151, 0.104, 0.092], [1.2, 0.161, 0.117, 0.098],
    [1.28, 0.169, 0.124, 0.105], [1.37, 0.174, 0.118, 0.11], [1.44, 0.18, 0.1, 0.105],
    [1.48, 0.172, 0.086, 0.093], [1.51, 0.132, 0.072, 0.08], [1.535, 0.09, 0.066, 0.072],
  ],
  female: [
    [0.82, 0.16, 0.084, 0.106], [0.87, 0.182, 0.09, 0.118], [0.95, 0.161, 0.088, 0.106],
    [1.04, 0.128, 0.082, 0.086], [1.12, 0.134, 0.09, 0.088], [1.2, 0.143, 0.104, 0.09],
    [1.28, 0.149, 0.106, 0.095], [1.37, 0.155, 0.098, 0.098], [1.44, 0.161, 0.085, 0.095],
    [1.48, 0.154, 0.074, 0.084], [1.51, 0.118, 0.064, 0.07], [1.535, 0.08, 0.06, 0.064],
  ],
};
// Arm radius by distance below the shoulder joint, and leg radius (front, back) below the hip joint.
export const ARM = [[-0.035, 0.036], [0, 0.05], [0.06, 0.051], [0.14, 0.047], [0.24, 0.043], [0.29, 0.04], [0.34, 0.042], [0.41, 0.039], [0.49, 0.032], [0.55, 0.029]];
export const LEG = [[-0.08, 0.05, 0.05], [0.0, 0.074, 0.078], [0.06, 0.079, 0.083], [0.12, 0.077, 0.08], [0.24, 0.069, 0.07], [0.36, 0.06, 0.06], [0.43, 0.057, 0.054], [0.5, 0.053, 0.056], [0.58, 0.054, 0.064], [0.68, 0.047, 0.052], [0.78, 0.04, 0.042], [0.86, 0.035, 0.036]];

/** Tessellation factor while a shape is being built. */
let detailScale = 1;
export function setDetailScale(scale: number): void { detailScale = scale; }
export const segs = (n: number, min = 8) => Math.max(detailScale < 0.4 ? Math.min(min, 6) : min, Math.round(n * detailScale));

const m4 = new THREE.Matrix4();
const q4 = new THREE.Quaternion();
const e4 = new THREE.Euler();
export function at(x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  return m4.compose(new THREE.Vector3(x, y, z), q4.setFromEuler(e4.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
}

export const SPHERE = new THREE.SphereGeometry(1, 14, 10);
export const SMALL_SPHERE = new THREE.SphereGeometry(1, 8, 6);
export const HAND = new THREE.SphereGeometry(1, 8, 6);
export const BOX = new THREE.BoxGeometry(1, 1, 1);
export const ROUND_BOX = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
  const p = g.getAttribute("position");
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const sphere = v.clone().normalize().multiplyScalar(0.5 * Math.sqrt(3) * 0.62);
    v.lerp(sphere, 0.35).clampScalar(-0.5, 0.5);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
})();
export const DISC = new THREE.CylinderGeometry(1, 1, 1, 10, 1);

export function blend(y: number, joint: number, width: number, below: number, above: number): [number, number, number] {
  const t = smooth(joint - width, joint + width, y);
  return [below, above, 1 - t];
}


/**
 * A hand hanging from the wrist: palm, four curled fingers and a thumb, palm facing the thigh.
 * With a glove, the palm, thumb and first finger joints use the glove slot and the fingertips stay bare.
 */
export function addHand(mesh: Mesher, o: {
  side: -1 | 1; x: number; wristY: number; scale: number; fine: boolean; tiny: boolean;
  slot: Slot; tint: Tint; glove?: { slot: Slot; tint: Tint };
}): void {
  const { side, x: sx, wristY: hy, fine, tiny } = o;
  const hand = side < 0 ? B.handL : B.handR;
  const h = (v: number) => v * o.scale;
  const palm = o.glove ?? { slot: o.slot, tint: o.tint };
  if (tiny) mesh.add(palm.slot, HAND, at(sx - side * h(0.004), hy - h(0.075), h(0.006), h(0.02), h(0.075), h(0.042)), hand, palm.tint);
  else mesh.add(palm.slot, ROUND_BOX, at(sx, hy - h(0.048), h(0.004), h(0.026), h(0.09), h(0.078)), hand, palm.tint);
  // Distant people get a mitten: the four fingers as one curled block.
  if (!fine) mesh.add(palm.slot, ROUND_BOX, at(sx - side * h(0.008), hy - h(0.118), h(0.002), h(0.024), h(0.06), h(0.07), 0, 0, -side * 0.35), hand, palm.tint);
  const fingers = fine ? [[0.026, 0.068], [0.009, 0.076], [-0.009, 0.071], [-0.026, 0.058]] : [];
  for (const [fz, length] of fingers) {
    const baseY = hy - h(0.09);
    const curl1 = -side * 0.28, curl2 = -side * 0.75;
    const l1 = h(length * 0.55), l2 = h(length * 0.5);
    const bx = sx + side * h(0.002);
    const capsule1 = new THREE.CapsuleGeometry(h(0.0085), l1, 2, 6);
    mesh.add(palm.slot, capsule1, at(bx + Math.sin(curl1) * l1 / 2, baseY - Math.cos(curl1) * l1 / 2, h(fz), 1, 1, 1, 0, 0, curl1), hand, palm.tint);
    const ex = bx + Math.sin(curl1) * l1, ey = baseY - Math.cos(curl1) * l1;
    const capsule2 = new THREE.CapsuleGeometry(h(0.0078), l2, 2, 6);
    mesh.add(o.slot, capsule2, at(ex + Math.sin(curl2) * l2 / 2, ey - Math.cos(curl2) * l2 / 2, h(fz), 1, 1, 1, 0, 0, curl2), hand, o.tint);
  }
  const thumb = new THREE.CapsuleGeometry(h(0.0095), h(0.045), 2, 6);
  if (!tiny) mesh.add(palm.slot, thumb, at(sx - side * h(0.012), hy - h(0.055), h(0.04), 1, 1, 1, 0.45, 0, -side * 0.5), hand, palm.tint);
}
