import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * A hunched, digitigrade werewolf about 2.5 m tall. The body is one organic surface: muscles are
 * smooth-blended primitives of a signed distance field, polygonised with surface nets. Shaggy fur is
 * drawn as stacked shells whose strands droop with gravity, plus longer guard-hair tufts on the mane.
 * Geometry is built once and shared by every werewolf; legs and arms are separate so they can swing.
 */
type Sdf = (p: THREE.Vector3) => number;
type Primitive = { d: Sdf; k: number };

const tmp = new THREE.Vector3();
const tmp2 = new THREE.Vector3();

function ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, k = 0.09): Primitive {
  const c = new THREE.Vector3(cx, cy, cz), r = new THREE.Vector3(rx, ry, rz);
  const m = Math.min(rx, ry, rz);
  return { k, d: p => (tmp.subVectors(p, c).divide(r).length() - 1) * m };
}

/** Capsule whose radius tapers from ra at a to rb at b. */
function limb(a: [number, number, number], b: [number, number, number], ra: number, rb: number, k = 0.09): Primitive {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b);
  const ab = Bv.clone().sub(A);
  const len2 = ab.lengthSq();
  return {
    k, d: p => {
      const t = THREE.MathUtils.clamp(tmp.subVectors(p, A).dot(ab) / len2, 0, 1);
      return tmp2.copy(A).addScaledVector(ab, t).distanceTo(p) - THREE.MathUtils.lerp(ra, rb, t);
    },
  };
}

function field(primitives: Primitive[]): Sdf {
  return p => {
    let d = primitives[0].d(p);
    for (let i = 1; i < primitives.length; i++) {
      const { d: f, k } = primitives[i];
      const e = f(p);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  };
}

/** Naive surface nets: one vertex per surface cell, one quad per sign-changing grid edge. */
function surfaceNets(sdf: Sdf, min: THREE.Vector3, max: THREE.Vector3, step: number): THREE.BufferGeometry {
  const nx = Math.ceil((max.x - min.x) / step) + 1, ny = Math.ceil((max.y - min.y) / step) + 1, nz = Math.ceil((max.z - min.z) / step) + 1;
  const values = new Float32Array(nx * ny * nz);
  const p = new THREE.Vector3();
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    values[at(i, j, k)] = sdf(p.set(min.x + i * step, min.y + j * step, min.z + k * step));
  }
  const cells = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cell = (i: number, j: number, k: number) => i + (nx - 1) * (j + (ny - 1) * k);
  const positions: number[] = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) {
      v[c] = values[at(i + corners[c][0], j + corners[c][1], k + corners[c][2])];
      if (v[c] < 0) inside++;
    }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      sx += corners[a][0] + t * (corners[b][0] - corners[a][0]);
      sy += corners[a][1] + t * (corners[b][1] - corners[a][1]);
      sz += corners[a][2] + t * (corners[b][2] - corners[a][2]);
      n++;
    }
    cells[cell(i, j, k)] = positions.length / 3;
    positions.push(min.x + (i + sx / n) * step, min.y + (j + sy / n) * step, min.z + (k + sz / n) * step);
  }
  const indices: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) indices.push(a, c, b, a, d, c);
    else indices.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = values[at(i, j, k)] < 0;
    if (i < nx - 1 && v0 !== (values[at(i + 1, j, k)] < 0)) {
      quad(cells[cell(i, j - 1, k - 1)], cells[cell(i, j, k - 1)], cells[cell(i, j, k)], cells[cell(i, j - 1, k)], v0);
    }
    if (j < ny - 1 && v0 !== (values[at(i, j + 1, k)] < 0)) {
      quad(cells[cell(i - 1, j, k - 1)], cells[cell(i - 1, j, k)], cells[cell(i, j, k)], cells[cell(i, j, k - 1)], v0);
    }
    if (k < nz - 1 && v0 !== (values[at(i, j, k + 1)] < 0)) {
      quad(cells[cell(i - 1, j - 1, k)], cells[cell(i, j - 1, k)], cells[cell(i, j, k)], cells[cell(i - 1, j, k)], v0);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  // Smooth normals straight from the field gradient.
  const normals = new Float32Array(positions.length);
  const e = step * 0.5;
  // The primitives use tmp / tmp2 internally, so the probe point needs its own vector.
  const q = new THREE.Vector3();
  for (let i = 0; i < positions.length; i += 3) {
    p.set(positions[i], positions[i + 1], positions[i + 2]);
    const gx = sdf(q.set(p.x + e, p.y, p.z)) - sdf(q.set(p.x - e, p.y, p.z));
    const gy = sdf(q.set(p.x, p.y + e, p.z)) - sdf(q.set(p.x, p.y - e, p.z));
    const gz = sdf(q.set(p.x, p.y, p.z + e)) - sdf(q.set(p.x, p.y, p.z - e));
    const l = Math.hypot(gx, gy, gz) || 1;
    normals[i] = gx / l; normals[i + 1] = gy / l; normals[i + 2] = gz / l;
  }
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  // Orient every triangle to face along the field gradient.
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
    const ux = positions[b] - positions[a], uy = positions[b + 1] - positions[a + 1], uz = positions[b + 2] - positions[a + 2];
    const vx = positions[c] - positions[a], vy = positions[c + 1] - positions[a + 1], vz = positions[c + 2] - positions[a + 2];
    const facing = (uy * vz - uz * vy) * (normals[a] + normals[b] + normals[c])
      + (uz * vx - ux * vz) * (normals[a + 1] + normals[b + 1] + normals[c + 1])
      + (ux * vy - uy * vx) * (normals[a + 2] + normals[b + 2] + normals[c + 2]);
    if (facing < 0) [indices[t + 1], indices[t + 2]] = [indices[t + 2], indices[t + 1]];
  }
  geometry.setIndex(indices);
  return geometry;
}

/** Fur colour and length per vertex, from where it sits on the body. */
function paint(geometry: THREE.BufferGeometry, region: (p: THREE.Vector3) => { length: number; shade: THREE.Color }): void {
  const position = geometry.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const lengths = new Float32Array(position.count);
  const p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    const { length, shade } = region(p);
    colors.set([shade.r, shade.g, shade.b], i * 3);
    lengths[i] = length;
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("furLength", new THREE.Float32BufferAttribute(lengths, 1));
}

const FUR = new THREE.Color(0x5c5248);
const DARK = new THREE.Color(0x2e2924);
const PALE = new THREE.Color(0x8f877c);
/** Hermite fade from a to b that, unlike THREE.MathUtils.smoothstep, also runs downwards when a > b. */
const smooth = (x: number, a: number, b: number) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const EYES = [-1, 1].map(s => new THREE.Vector3(s * 0.094, 2.252, 0.632));

function bodyRegion(p: THREE.Vector3): { length: number; shade: THREE.Color } {
  const head = smooth(p.y, 2.0, 2.12) * smooth(p.z, 0.3, 0.42);
  const eyes = Math.min(...EYES.map(e => e.distanceTo(p)));
  const snout = smooth(p.z, 0.62, 0.72) * head;
  const mane = smooth(p.y, 1.62, 1.82) * (1 - head) * (1 - smooth(p.z, 0.25, 0.45) * 0.4);
  const chest = smooth(p.z, 0.1, 0.35) * smooth(p.y, 1.95, 1.5) * (1 - mane);
  const tail = smooth(p.z, -0.3, -0.45) * smooth(p.y, 1.1, 0.9);
  const shade = FUR.clone().lerp(DARK, 0.45 * smooth(p.z, 0.05, -0.3) + 0.25 * mane).lerp(PALE, 0.45 * chest + 0.5 * snout);
  const length = THREE.MathUtils.lerp(1, 2.3, Math.max(mane, tail)) * (1 - 0.75 * snout) * (1 - 0.3 * head) * smooth(eyes, 0.025, 0.07);
  return { length, shade };
}

function limbRegion(p: THREE.Vector3): { length: number; shade: THREE.Color } {
  const paw = smooth(p.y, -0.85, -1.0);
  return { length: THREE.MathUtils.lerp(1.1, 0.25, paw), shade: FUR.clone().lerp(DARK, 0.25 + 0.4 * paw) };
}

const BODY: Primitive[] = [
  ellipsoid(0, 1.12, -0.05, 0.26, 0.2, 0.2),
  limb([0, 1.15, -0.02], [0, 1.5, 0.08], 0.2, 0.24, 0.12),
  ellipsoid(0, 1.72, 0.18, 0.36, 0.3, 0.27, 0.12),
  ellipsoid(0, 1.9, -0.02, 0.4, 0.22, 0.26, 0.12),
  ellipsoid(0, 1.6, 0.34, 0.24, 0.16, 0.08, 0.06),
  ...[-1, 1].map(s => ellipsoid(s * 0.42, 1.92, 0.14, 0.15, 0.14, 0.15, 0.1)),
  ...[-1, 1].map(s => ellipsoid(s * 0.18, 1.06, 0, 0.15, 0.17, 0.15, 0.1)),
  limb([0, 1.92, 0.12], [0, 2.1, 0.42], 0.2, 0.15, 0.12),
  ellipsoid(0, 2.2, 0.5, 0.15, 0.14, 0.17, 0.08),
  limb([0, 2.21, 0.58], [0, 2.17, 0.86], 0.095, 0.048, 0.05),
  limb([0, 2.11, 0.55], [0, 2.065, 0.79], 0.07, 0.033, 0.04),
  ...[-1, 1].map(s => ellipsoid(s * 0.07, 2.275, 0.6, 0.05, 0.028, 0.055, 0.04)),
  ...[-1, 1].map(s => ellipsoid(s * 0.13, 2.14, 0.45, 0.085, 0.1, 0.1, 0.06)),
  ...[-1, 1].map(s => limb([s * 0.1, 2.3, 0.44], [s * 0.16, 2.53, 0.37], 0.055, 0.008, 0.05)),
  limb([0, 1.05, -0.22], [0, 0.78, -0.52], 0.08, 0.055, 0.08),
  limb([0, 0.78, -0.52], [0, 0.55, -0.6], 0.055, 0.02, 0.05),
];

const LEG: Primitive[] = [
  limb([0, 0, 0], [0, -0.4, 0.16], 0.15, 0.1, 0.1),
  limb([0, -0.4, 0.16], [0, -0.82, -0.08], 0.09, 0.06, 0.08),
  limb([0, -0.82, -0.08], [0, -1.04, 0.06], 0.058, 0.05, 0.06),
  ellipsoid(0, -1.07, 0.13, 0.085, 0.04, 0.12, 0.05),
  ...[-1.5, -0.5, 0.5, 1.5].map(i => ellipsoid(i * 0.038, -1.085, 0.23, 0.026, 0.025, 0.04, 0.03)),
];

const ARM: Primitive[] = [
  limb([0, 0, 0], [0, -0.42, 0.08], 0.13, 0.09, 0.1),
  limb([0, -0.42, 0.08], [0, -0.82, 0.2], 0.095, 0.062, 0.08),
  ellipsoid(0, -0.92, 0.25, 0.055, 0.09, 0.07, 0.05),
  ...[-1.5, -0.5, 0.5, 1.5].map(i => limb([0, -0.96, 0.25 + i * 0.03], [i * 0.004, -1.06, 0.29 + i * 0.04], 0.022, 0.015, 0.025)),
];

const FUR_SHELLS = 7;
const FUR_LENGTH = 0.042;
const shellMaterials: THREE.MeshStandardMaterial[] = [];
const skinMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
const noseMaterial = new THREE.MeshStandardMaterial({ color: 0x141110, roughness: 0.28 });
const boneMaterial = new THREE.MeshStandardMaterial({ color: 0xcbbd9e, roughness: 0.36 });
const eyeMaterial = new THREE.MeshStandardMaterial({ color: 0xffc46a, emissive: 0xff8a1c, emissiveIntensity: 2.6, roughness: 0.2 });

for (let layer = 0; layer < FUR_SHELLS; layer++) {
  const t = (layer + 1) / FUR_SHELLS;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  material.onBeforeCompile = shader => {
    shader.uniforms.furOffset = { value: FUR_LENGTH * t };
    shader.uniforms.furLayer = { value: t };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float furLength;\nuniform float furOffset;\nvarying vec3 vFurPosition;\nvarying vec3 vFurNormal;\nvarying float vFurLength;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        vFurPosition = position;
        vFurNormal = objectNormal;
        vFurLength = furLength;
        // Strands lean out along the normal and droop down and back under their own weight.
        transformed += objectNormal * furOffset * furLength + vec3(0.0, -1.0, -0.35) * furOffset * furOffset * furLength * 14.0;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float furLayer;\nvarying vec3 vFurPosition;\nvarying vec3 vFurNormal;\nvarying float vFurLength;")
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        vec3 furCell = vFurPosition * 170.0;
        float strand = fract(sin(dot(floor(furCell), vec3(127.1, 311.7, 74.7))) * 43758.5453);
        // Measure the strand radius in the skin's tangent plane, so cells cut at a slant do not form rings.
        vec3 offset = fract(furCell) - 0.5;
        vec3 n = normalize(vFurNormal);
        float radius = length(offset - dot(offset, n) * n);
        if (strand < furLayer * 0.8 || radius > 0.55 * (1.0 - furLayer * 0.75) || vFurLength < furLayer * 0.45) discard;`)
      .replace("#include <color_fragment>", "#include <color_fragment>\n        diffuseColor.rgb *= mix(0.62, 1.18, furLayer);");
  };
  material.customProgramCacheKey = () => "werewolf-fur";
  shellMaterials.push(material);
}

function partMeshes(target: THREE.Object3D, surface: THREE.BufferGeometry, details: Map<THREE.Material, THREE.BufferGeometry>): void {
  const skin = new THREE.Mesh(surface, skinMaterial);
  skin.castShadow = skin.receiveShadow = true;
  target.add(skin);
  for (const material of shellMaterials) {
    const shell = new THREE.Mesh(surface, material);
    shell.receiveShadow = true;
    target.add(shell);
  }
  for (const [material, geometry] of details) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = material !== eyeMaterial;
    mesh.receiveShadow = true;
    target.add(mesh);
  }
}

const cone = new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0);
const ball = new THREE.SphereGeometry(1, 12, 8);
const up = new THREE.Vector3(0, 1, 0);
function spike(base: [number, number, number], tip: [number, number, number], radius: number): THREE.BufferGeometry {
  const a = new THREE.Vector3(...base), direction = new THREE.Vector3(...tip).sub(a);
  const length = direction.length();
  return cone.clone().applyMatrix4(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(up, direction.normalize()), new THREE.Vector3(radius, length, radius)));
}
function blob(x: number, y: number, z: number, rx: number, ry: number, rz: number): THREE.BufferGeometry {
  return ball.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(rx, ry, rz)));
}

type Details = Map<THREE.Material, THREE.BufferGeometry>;
type Shared = { body: THREE.BufferGeometry; leg: THREE.BufferGeometry; arm: THREE.BufferGeometry; bodyDetails: Details; legDetails: Details; armDetails: Details };

/** Merges the small parts once, so every werewolf shares the same GPU buffers. */
function mergeDetails(parts: [THREE.Material, THREE.BufferGeometry[]][]): Details {
  const result: Details = new Map();
  for (const [material, list] of parts) {
    const merged = mergeGeometries(list.map(g => g.index ? g.toNonIndexed() : g), false);
    if (!merged) throw new Error("Kunde inte bygga varulvens detaljer.");
    for (const g of list) g.dispose();
    result.set(material, merged);
  }
  return result;
}
let shared: Shared | null = null;

/** Builds the shared werewolf geometry; call during loading so the first night does not stall. */
export function prepareWerewolf(): void {
  if (shared) return;
  const body = surfaceNets(field(BODY), new THREE.Vector3(-0.66, 0.4, -0.75), new THREE.Vector3(0.66, 2.62, 0.98), 0.026);
  paint(body, bodyRegion);
  const leg = surfaceNets(field(LEG), new THREE.Vector3(-0.2, -1.16, -0.22), new THREE.Vector3(0.2, 0.2, 0.42), 0.018);
  paint(leg, limbRegion);
  const arm = surfaceNets(field(ARM), new THREE.Vector3(-0.18, -1.14, -0.16), new THREE.Vector3(0.18, 0.16, 0.42), 0.018);
  paint(arm, limbRegion);
  const bodyDetails = mergeDetails([
    [noseMaterial, [blob(0, 2.19, 0.875, 0.04, 0.03, 0.03)]],
    [eyeMaterial, EYES.map(e => blob(e.x, e.y, e.z, 0.021, 0.014, 0.014))],
    [boneMaterial, [-1, 1].flatMap(s => [
      spike([s * 0.042, 2.13, 0.8], [s * 0.047, 2.06, 0.81], 0.011),
      spike([s * 0.036, 2.07, 0.74], [s * 0.038, 2.125, 0.75], 0.009),
      ...[0, 1, 2, 3].map(i => spike([s * (0.056 - i * 0.003), 2.135, 0.74 - i * 0.04], [s * (0.056 - i * 0.003), 2.105, 0.74 - i * 0.04], 0.006)),
    ])],
  ]);
  const legDetails = mergeDetails([
    [boneMaterial, [-1.5, -0.5, 0.5, 1.5].map(i => spike([i * 0.038, -1.08, 0.26], [i * 0.045, -1.1, 0.32], 0.012))],
  ]);
  const armDetails = mergeDetails([
    [boneMaterial, [-1.5, -0.5, 0.5, 1.5].map(i => spike([i * 0.004, -1.05, 0.29 + i * 0.04], [i * 0.006, -1.16, 0.35 + i * 0.05], 0.012))],
  ]);
  shared = { body, leg, arm, bodyDetails, legDetails, armDetails };
}

export function makeWerewolf(): { group: THREE.Group; legs: THREE.Object3D[]; arms: THREE.Object3D[] } {
  prepareWerewolf();
  const s = shared!;
  const group = new THREE.Group();
  group.name = "varulv";
  partMeshes(group, s.body, s.bodyDetails);
  const legs: THREE.Object3D[] = [];
  const arms: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.2, 1.1, -0.02);
    partMeshes(leg, s.leg, s.legDetails);
    group.add(leg);
    legs.push(leg);
    const arm = new THREE.Group();
    arm.position.set(side * 0.44, 1.95, 0.16);
    arm.rotation.z = side * 0.12;
    partMeshes(arm, s.arm, s.armDetails);
    group.add(arm);
    arms.push(arm);
  }
  return { group, legs, arms };
}
