import * as THREE from "three";
import { ARM, B, BOX, LEG, ROUND_BOX, SPHERE, TORSO, addHand, at, blend, gauss, hash, profile, segs, smooth, tmpColor, tube } from "./character-kit";
import type { Mesher, Ring, Slot, Weights } from "./character-kit";
import type { Rig } from "./character-model";
import { heroTexture } from "./hero-textures";
import type { HeroTexture } from "./hero-textures";

/**
 * The player's own outfit, built in layers with real thickness: a linen shirt with a laced collar, a
 * woven tunic with a fringed hem, a tooled leather jerkin with lacing and a shoulder guard, a baldric and
 * a belt with brass buckles, tooled bracers over fingerless gloves, wool leggings and tall boots with a
 * fur cuff. The hair is built from individual swept clumps. Everything is skinned to the shared rig.
 */
export interface HeroContext {
  mesh: Mesher;
  rig: Rig;
  fine: boolean;
  skinTint: (p: THREE.Vector3) => THREE.Color;
}

const DENSITY = 12;
const ROD = new THREE.CylinderGeometry(1, 1, 1, 6, 1);
const UP = new THREE.Vector3(0, 1, 0);

// Vertex tints multiplied into the tooled-leather texture, so one material gives every leather piece its own dye.
const JERKIN = new THREE.Color(0.5, 0.84, 0.64);
const BELT = new THREE.Color(1.32, 0.6, 0.48);
const STRAP = new THREE.Color(1.02, 0.8, 0.66);
const BOOT = new THREE.Color(0.86, 0.74, 0.62);
const BRACER = new THREE.Color(0.96, 0.84, 0.72);
const DARK_LEATHER = new THREE.Color(0.28, 0.2, 0.15);
const CORD = new THREE.Color(0.42, 0.3, 0.2);
const BRASS = new THREE.Color(0.86, 0.66, 0.36);
const FUR_BASE = new THREE.Color(0.55, 0.44, 0.27);
const tint = (c: THREE.Color) => () => tmpColor.copy(c);

interface Section { y: number; w: number; f: number; b: number; x?: number; z?: number; p?: number; gap?: number }

function ringPoint(s: Section, a: number, inset: number, out = new THREE.Vector3()): THREE.Vector3 {
  const e = 2 / (s.p ?? 2.15);
  const c = Math.cos(a), sn = Math.sin(a);
  const px = Math.sign(c) * Math.abs(c) ** e, pz = Math.sign(sn) * Math.abs(sn) ** e;
  return out.set((s.x ?? 0) + px * (s.w - inset), s.y, (s.z ?? 0) + pz * ((pz > 0 ? s.f : s.b) - inset));
}

function geometry(positions: number[], uvs: number[], indices: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

/** Flips a strip so its first triangle faces `expected`. */
function orient(g: THREE.BufferGeometry, expected: THREE.Vector3): THREE.BufferGeometry {
  const p = g.getAttribute("position"), index = g.index!;
  const a = new THREE.Vector3().fromBufferAttribute(p, index.getX(0));
  const b = new THREE.Vector3().fromBufferAttribute(p, index.getX(1));
  const c = new THREE.Vector3().fromBufferAttribute(p, index.getX(2));
  const n = b.sub(a).cross(c.sub(a));
  if (n.dot(expected) < 0) {
    const array = index.array;
    for (let i = 0; i < array.length; i += 3) [array[i + 1], array[i + 2]] = [array[i + 2], array[i + 1]];
    index.needsUpdate = true;
    g.computeVertexNormals();
  }
  return g;
}

/**
 * A garment layer with real thickness: outer and inner surface through horizontal sections (ascending y),
 * with rims at the hem, the top and the edges of a front opening (`gap` is its half angle).
 */
function layer(sections: Section[], thickness: number, segments: number, rims: { top?: boolean; bottom?: boolean } = {}): THREE.BufferGeometry[] {
  segments = segs(segments);
  const rows = sections.length, cols = segments + 1;
  const open = sections.some(s => (s.gap ?? 0) > 1e-3);
  const grid = (inset: number) => {
    const points: THREE.Vector3[] = [];
    for (const s of sections) {
      const g = s.gap ?? 0;
      for (let j = 0; j < cols; j++) points.push(ringPoint(s, Math.PI / 2 + g + (Math.PI * 2 - 2 * g) * j / segments, inset));
    }
    return points;
  };
  const outer = grid(0), inner = grid(thickness);
  const surface = (points: THREE.Vector3[], flip: boolean) => {
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    for (let i = 0; i < rows; i++) {
      let arc = 0;
      for (let j = 0; j < cols; j++) {
        const p = points[i * cols + j];
        if (j > 0) arc += p.distanceTo(points[i * cols + j - 1]);
        positions.push(p.x, p.y, p.z);
        uvs.push(arc * DENSITY, p.y * DENSITY);
      }
    }
    for (let i = 0; i < rows - 1; i++) for (let j = 0; j < segments; j++) {
      const a = i * cols + j, b = a + cols, c = a + 1, d = b + 1;
      if (flip) indices.push(a, c, b, c, d, b);
      else indices.push(a, b, c, c, b, d);
    }
    const g = geometry(positions, uvs, indices);
    if (!open) {
      // Weld the shading across the seam column of a closed ring.
      const n = g.getAttribute("normal");
      const v = new THREE.Vector3(), w = new THREE.Vector3();
      for (let i = 0; i < rows; i++) {
        const a = i * cols, b = a + segments;
        v.fromBufferAttribute(n, a).add(w.fromBufferAttribute(n, b)).normalize();
        n.setXYZ(a, v.x, v.y, v.z);
        n.setXYZ(b, v.x, v.y, v.z);
      }
    }
    return g;
  };
  const strip = (from: (i: number) => THREE.Vector3, to: (i: number) => THREE.Vector3, count: number, expected: THREE.Vector3) => {
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    let arc = 0;
    for (let i = 0; i < count; i++) {
      const a = from(i), b = to(i);
      if (i > 0) arc += a.distanceTo(from(i - 1));
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
      uvs.push(arc * DENSITY, 0, arc * DENSITY, thickness * DENSITY);
      if (i < count - 1) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    return orient(geometry(positions, uvs, indices), expected);
  };
  const parts = [surface(outer, false), surface(inner, true)];
  if (rims.bottom) parts.push(strip(j => outer[j], j => inner[j], cols, new THREE.Vector3(0, -1, 0)));
  const top = (rows - 1) * cols;
  if (rims.top) parts.push(strip(j => outer[top + j], j => inner[top + j], cols, UP));
  if (open) {
    const startAway = outer[0].clone().sub(outer[1]);
    const endAway = outer[segments].clone().sub(outer[segments - 1]);
    parts.push(strip(i => outer[i * cols], i => inner[i * cols], rows, startAway));
    parts.push(strip(i => outer[i * cols + segments], i => inner[i * cols + segments], rows, endAway));
  }
  return parts;
}

/**
 * A flat strap with thickness along a path lying on a surface. `normal` gives the outward direction
 * at each point; the strap's width runs across the path within the surface.
 */
function ribbon(points: THREE.Vector3[], normals: THREE.Vector3[], width: number, thickness: number, closed: boolean): THREE.BufferGeometry[] {
  const n = points.length;
  const frames = points.map((p, i) => {
    const prev = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
    const next = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const t = next.clone().sub(prev).normalize();
    const w = t.clone().cross(normals[i]).normalize();
    return { p, w, out: normals[i] };
  });
  const count = closed ? n + 1 : n;
  const at = (i: number) => frames[i % n];
  const face = (side: number, flip: boolean) => {
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    let arc = 0;
    for (let i = 0; i < count; i++) {
      const f = at(i);
      if (i > 0) arc += f.p.distanceTo(at(i - 1).p);
      for (const s of [-1, 1]) {
        const v = f.p.clone().addScaledVector(f.w, s * width / 2).addScaledVector(f.out, side * thickness / 2);
        positions.push(v.x, v.y, v.z);
        uvs.push(arc * DENSITY, (s + 1) / 2 * width * DENSITY);
      }
      if (i < count - 1) {
        const a = i * 2;
        if (flip) indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        else indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
      }
    }
    return orient(geometry(positions, uvs, indices), at(0).out.clone().multiplyScalar(side));
  };
  const edge = (s: number) => {
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    for (let i = 0; i < count; i++) {
      const f = at(i);
      for (const side of [-1, 1]) {
        const v = f.p.clone().addScaledVector(f.w, s * width / 2).addScaledVector(f.out, side * thickness / 2);
        positions.push(v.x, v.y, v.z);
        uvs.push(i / count, (side + 1) / 2);
      }
      if (i < count - 1) indices.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    }
    return orient(geometry(positions, uvs, indices), at(0).w.clone().multiplyScalar(s));
  };
  return [face(1, false), face(-1, true), edge(-1), edge(1)];
}

/** Matrix for a unit cylinder spanning from a to b with radius r. */
function rod(a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.Matrix4 {
  const d = b.clone().sub(a);
  return new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, d.clone().normalize()), new THREE.Vector3(r, d.length(), r));
}

/** Matrix placing a unit box with its x along `along`, z along `out`, centred at `center`. */
function oriented(center: THREE.Vector3, along: THREE.Vector3, out: THREE.Vector3, sx: number, sy: number, sz: number): THREE.Matrix4 {
  const z = out.clone().normalize();
  const y = z.clone().cross(along).normalize();
  const x = y.clone().cross(z).normalize();
  return new THREE.Matrix4().makeBasis(x, y, z).scale(new THREE.Vector3(sx, sy, sz)).setPosition(center);
}

/** A rectangular buckle frame with its prong, as unit boxes in a strap's frame. */
function buckle(mesh: Mesher, center: THREE.Vector3, along: THREE.Vector3, out: THREE.Vector3, length: number, width: number, weights: Weights): void {
  const z = out.clone().normalize();
  const y = z.clone().cross(along).normalize();
  const x = y.clone().cross(z).normalize();
  const bar = Math.min(length, width) * 0.16;
  const put = (dx: number, dy: number, sx: number, sy: number, sz = 0.006) =>
    mesh.add("metal", ROUND_BOX, oriented(center.clone().addScaledVector(x, dx).addScaledVector(y, dy).addScaledVector(z, 0.003), x, z, sx, sy, sz), weights, tint(BRASS));
  put(-length / 2 + bar / 2, 0, bar, width);
  put(length / 2 - bar / 2, 0, bar, width);
  put(0, -width / 2 + bar / 2, length, bar);
  put(0, width / 2 - bar / 2, length, bar);
  put(0, 0, length * 0.9, bar * 0.45, 0.004);
}

export function buildHeroBody(ctx: HeroContext): void {
  const { mesh, rig, fine, skinTint } = ctx;
  const k = rig.hipY / 0.93;
  const torso = TORSO[k < 1 ? "female" : "male"];
  const bodyW: Weights = B.body;
  const sides = [-1, 1] as const;
  const section = (yu: number, ease: number, gap = 0): Section => {
    const [w, f, b] = profile(torso, yu);
    return { y: yu * k, w: w + ease, f: f + ease, b: b + ease, gap };
  };
  const span = (from: number, to: number, step: number) => {
    const list: number[] = [];
    for (let y = from; y < to - 1e-4; y += step) list.push(y);
    list.push(to);
    return list;
  };

  // The tunic skirt follows the legs part of the way so striding legs do not push through it.
  const skirt = (p: THREE.Vector3): [number, number, number] => {
    const t = smooth(0.92 * k, 0.7 * k, p.y);
    if (t <= 0) return [B.body, B.body, 1];
    const leg = p.x > 0 ? B.legR : B.legL;
    return [leg, B.body, t * (0.22 + 0.48 * Math.min(1, Math.abs(p.x) / 0.12))];
  };

  // ---------- Linen shirt: chest in the V of the tunic, open laced collar, sleeves ----------
  const linenTint = () => tmpColor.setRGB(1, 1, 1);
  const slit = (yu: number) => 0.14 * smooth(1.42, 1.52, yu);
  const shirt = span(1.34, 1.53, 0.025).map(yu => section(yu, 0.006, slit(yu)));
  for (const g of layer(shirt, 0.003, 32, { top: true })) mesh.add("accent", g, null, bodyW, linenTint);
  const collarRings: Section[] = [1.52, 1.552, 1.584].map((y, i) => ({ y: y * k, w: 0.077 - i * 0.0035, f: 0.076 - i * 0.0045, b: 0.079 - i * 0.0035, z: -0.004, p: 2, gap: 0.5 + i * 0.08 }));
  for (const g of layer(collarRings, 0.003, 26, { top: true })) mesh.add("accent", g, null, p => blend(p.y, 1.58 * k, 0.03, B.body, B.head), linenTint);
  // Bare chest showing in the shirt's slit.
  for (const g of layer(span(1.4, 1.53, 0.03).map(yu => section(yu, -0.002)), 0.002, 24).slice(0, 1)) mesh.add("skin", g, null, bodyW, skinTint);
  if (fine) {
    const edge = (yu: number, s: number) => ringPoint(section(yu, 0.0075, 0), Math.PI / 2 + s * slit(yu), 0);
    for (const [y0, y1] of [[1.44, 1.47], [1.47, 1.5], [1.5, 1.525]]) {
      for (const s of [-1, 1]) mesh.add("leather", ROD, rod(edge(y0, s), edge(y1, -s), 0.0014), bodyW, tint(CORD));
    }
  }

  // ---------- Tunic ----------
  const hem = 0.7;
  const tunicSections = span(hem, 1.535, 0.03).map(yu => {
    const flare = 0.052 * smooth(0.93, hem, yu);
    const cinch = 0.004 * gauss(yu - 1.0, 0.03);
    const s = section(yu, 0.013 - cinch + flare, 0.55 * smooth(1.37, 1.535, yu));
    s.f -= flare * 0.12;
    return s;
  });
  const tunicTint = (p: THREE.Vector3) => {
    const c = tmpColor.setRGB(1, 1, 1);
    c.multiplyScalar(1 - 0.25 * gauss(p.y - hem * k, 0.01));
    // Shade under the belt and the jerkin's hem, where little light reaches.
    c.multiplyScalar(1 - 0.22 * gauss(p.y - 0.955 * k, 0.018));
    c.multiplyScalar(1 - 0.18 * gauss(Math.abs(p.x) - 0.2, 0.006) * smooth(1.1, 0.8, p.y / k));
    return c;
  };
  for (const g of layer(tunicSections, 0.005, 44, { top: true, bottom: true })) mesh.add("coat", g, null, skirt, tunicTint);
  if (fine) {
    // Frayed fringe along the hem.
    const hemSection = tunicSections[0];
    const count = 70;
    for (let j = 0; j < count; j++) {
      const a = (j + hash(j * 3.1) * 0.4) / count * Math.PI * 2;
      const p = ringPoint(hemSection, a, 0.002);
      const length = 0.026 + hash(j * 7.7) * 0.016;
      mesh.add("coat", BOX, at(p.x, p.y - length / 2 + 0.003, p.z, 0.007, length, 0.0035, (hash(j) - 0.5) * 0.3, -a - Math.PI / 2, 0), skirt, tunicTint);
    }
  }

  // ---------- Arms: tunic sleeves, linen sleeves, tooled bracers and gloves ----------
  for (const side of sides) {
    const arm = side < 0 ? B.armL : B.armR;
    const elbow = side < 0 ? B.elbowL : B.elbowR;
    const hand = side < 0 ? B.handL : B.handR;
    const sx = side * rig.shoulderX, sy = rig.shoulderY;
    const elbowY = sy - rig.upperArm, wristY = elbowY - rig.forearm;
    const armWeights = (p: THREE.Vector3): [number, number, number] => {
      if (p.y < wristY + 0.02) return blend(p.y, wristY, 0.012, hand, elbow);
      if (p.y > sy - 0.02) return [arm, B.body, 1 - 0.5 * smooth(sy - 0.02, sy + 0.04, p.y)];
      return blend(p.y, elbowY, 0.035, elbow, arm);
    };
    const armSections = (from: number, to: number, ease: (d: number) => number, step = 0.03): Section[] => span(from, to, step).reverse().map(d => {
      const r = profile(ARM, d / k)[0] + ease(d);
      return { y: sy - d * k, w: r, f: r * 1.04, b: r * 1.04, x: sx, p: 2 };
    });
    const sleeve = armSections(-0.03, 0.17, d => 0.02 + 0.014 * smooth(0.04, 0.17, d));
    for (const g of layer(sleeve, 0.004, 22, { bottom: true })) mesh.add("coat", g, null, armWeights, tunicTint);
    mesh.add("coat", SPHERE, at(sx - side * 0.004, sy - 0.006, 0, 0.068, 0.05, 0.07), arm, tunicTint);
    if (fine) {
      const s = sleeve[0];
      for (let j = 0; j < 26; j++) {
        const a = j / 26 * Math.PI * 2;
        const p = ringPoint(s, a, 0.001);
        const length = 0.014 + hash(j * 5.3 + side) * 0.01;
        mesh.add("coat", BOX, at(p.x, p.y - length / 2 + 0.002, p.z, 0.006, length, 0.003, 0, -a - Math.PI / 2, 0), armWeights, tunicTint);
      }
    }
    // Loose linen sleeve, gathered into the bracer.
    const linen = armSections(0.13, 0.35, d => 0.013 + 0.007 * gauss(d - 0.27, 0.05), 0.025);
    mesh.add("accent", tube(linen.map(s => ({ y: s.y, w: s.w, f: s.f, x: s.x })), 18), null, armWeights, linenTint);
    // Tooled bracer flaring at the elbow, with two straps and buckles on the outside.
    const bracer = armSections(0.3, 0.552, d => 0.012 + 0.012 * smooth(0.36, 0.3, d), 0.025);
    for (const g of layer(bracer, 0.005, 22, { top: true, bottom: true })) mesh.add("tooled", g, null, armWeights, tint(BRACER));
    for (const d of [0.37, 0.47]) {
      const strap = armSections(d - 0.009, d + 0.009, dd => 0.019 + 0.012 * smooth(0.36, 0.3, dd), 0.009);
      for (const g of layer(strap, 0.003, 22, { top: true, bottom: true })) mesh.add("leather", g, null, armWeights, tint(DARK_LEATHER));
      if (fine) {
        const r = profile(ARM, d / k)[0] + 0.024;
        buckle(mesh, new THREE.Vector3(sx + side * r, sy - d * k, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(side, 0, 0), 0.02, 0.022, armWeights);
      }
    }
    // Fingerless gloves: leather palm and first joints, bare fingertips.
    const glove = tint(DARK_LEATHER);
    addHand(mesh, { side, x: sx, wristY, scale: 1, fine, tiny: false, slot: "skin", tint: skinTint, glove: { slot: "leather", tint: glove } });
    const cuff = armSections(0.535, 0.585, () => 0.006, 0.025);
    mesh.add("leather", tube(cuff.map(s => ({ y: s.y, w: s.w, f: s.f, x: s.x })), 16), null, armWeights, glove);
  }

  // ---------- Leather jerkin with front lacing and a shoulder guard ----------
  const jerkinGap = (yu: number) => 0.2 + 0.34 * smooth(1.3, 1.5, yu);
  const jerkin = span(0.985, 1.5, 0.03).map(yu => section(yu, 0.031, jerkinGap(yu)));
  const jerkinTint = (p: THREE.Vector3) => {
    const c = tmpColor.copy(JERKIN);
    // Darker seam down the back and worn, lighter edges at the opening.
    if (p.z < 0) c.multiplyScalar(1 - 0.3 * gauss(p.x, 0.005));
    return c;
  };
  const jerkinParts = layer(jerkin, 0.006, 48, { top: true, bottom: true });
  jerkinParts.forEach((g, i) => mesh.add("tooled", g, null, bodyW, i < 2 ? jerkinTint : () => tmpColor.copy(JERKIN).multiplyScalar(1.35)));
  if (fine) {
    const edge = (yu: number, s: number) => ringPoint(section(yu, 0.034, 0), Math.PI / 2 + s * (jerkinGap(yu) - 0.03), 0);
    const ys = [1.05, 1.11, 1.17, 1.23, 1.29, 1.35];
    for (let i = 0; i < ys.length; i++) {
      for (const s of [-1, 1]) {
        mesh.add("metal", SPHERE, at(...edge(ys[i], s).toArray() as [number, number, number], 0.005, 0.005, 0.003), bodyW, tint(BRASS));
        if (i < ys.length - 1) mesh.add("leather", ROD, rod(edge(ys[i], s), edge(ys[i + 1], -s), 0.0022), bodyW, tint(CORD));
      }
    }
    // Stitching along both front edges.
    for (const s of [-1, 1]) for (let yu = 1.0; yu < 1.48; yu += 0.016) {
      const a = edge(yu, s), b = edge(yu + 0.008, s);
      mesh.add("leather", ROD, rod(a, b, 0.0011), bodyW, () => tmpColor.setRGB(0.78, 0.7, 0.55));
    }
  }
  // Two overlapping guard plates on the left shoulder.
  {
    const sx = -rig.shoulderX, sy = rig.shoulderY;
    const plate = (radius: number, height: number, drop: number) => {
      const sections: Section[] = span(0, height, height / 5).map(t => {
        const r = radius * Math.sqrt(Math.max(0.02, 1 - (t / height) ** 2));
        return { y: t, w: r, f: r * 1.05, b: r, p: 2 };
      });
      const parts = layer(sections, 0.005, 24, { bottom: true });
      const m = new THREE.Matrix4().makeRotationZ(0.9).premultiply(new THREE.Matrix4().makeTranslation(sx - 0.012, sy + 0.012 - drop, 0));
      for (const g of parts) {
        g.applyMatrix4(m);
        mesh.add("tooled", g, null, p => [B.armL, B.body, 0.55 + 0.25 * smooth(sy, sy - 0.08, p.y)], () => tmpColor.copy(JERKIN).multiplyScalar(0.95));
      }
      if (fine) for (let i = 0; i < 5; i++) {
        const a = Math.PI * (0.2 + i * 0.15);
        const v = new THREE.Vector3(Math.cos(a) * radius * 0.82, 0.004, Math.sin(a) * radius * 0.82 - radius * 0.1).applyMatrix4(m);
        mesh.add("metal", SPHERE, at(v.x, v.y, v.z, 0.0045, 0.0045, 0.0045), B.armL, tint(BRASS));
      }
    };
    plate(0.092, 0.05, 0);
    plate(0.084, 0.045, 0.045);
  }

  // ---------- Baldric over the right shoulder to the left hip, with a brass buckle ----------
  {
    const stations = fine ? 120 : 60;
    const surface = (a: number, yu: number) => ringPoint(section(Math.min(yu, 1.52), 0.043), a, 0);
    const points: THREE.Vector3[] = [], normals: THREE.Vector3[] = [];
    for (let i = 0; i < stations; i++) {
      const a = i / stations * Math.PI * 2;
      const yu = 1.235 + 0.268 * Math.cos(a);
      const p = surface(a, yu);
      const da = surface(a + 0.01, yu).sub(surface(a - 0.01, yu));
      const dy = surface(a, yu + 0.01).sub(surface(a, yu - 0.01));
      const n = da.cross(dy).normalize();
      if (n.dot(new THREE.Vector3(p.x, 0, p.z)) < 0) n.negate();
      // Over the top of the shoulder the strap lies on the trapezius rather than standing off it.
      n.lerp(UP, 0.5 * smooth(1.42, 1.5, yu)).normalize();
      points.push(p.addScaledVector(n, 0.003));
      normals.push(n);
    }
    for (const g of ribbon(points, normals, 0.046, 0.005, true)) mesh.add("tooled", g, null, bodyW, tint(STRAP));
    if (fine) {
      const i = Math.round(stations * 0.16);
      const along = points[i + 1].clone().sub(points[i - 1]).normalize();
      buckle(mesh, points[i], along, normals[i], 0.042, 0.06, bodyW);
      for (let j = 0; j < stations; j += 5) {
        const p = points[j];
        if (p.z < 0.02 || Math.abs(j - i) < 6) continue;
        const v = p.clone().addScaledVector(normals[j], 0.004);
        mesh.add("metal", SPHERE, at(v.x, v.y, v.z, 0.005, 0.005, 0.003), bodyW, tint(BRASS));
      }
    }
  }

  // ---------- Belt with a big brass buckle, hanging tongue and a pouch ----------
  {
    const rows = [0.972, 1.006, 1.04].map(yu => section(yu, 0.041));
    for (const g of layer(rows, 0.007, 52, { top: true, bottom: true })) mesh.add("tooled", g, null, bodyW, tint(BELT));
    const front = ringPoint(rows[1], Math.PI / 2, 0).add(new THREE.Vector3(0, 0, 0.007));
    buckle(mesh, front, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0.05, 1), 0.062, 0.07, bodyW);
    // Tongue through the buckle and its end hanging down on the wearer's left.
    const tongueTop = ringPoint(rows[1], Math.PI / 2 + 0.38, 0).add(new THREE.Vector3(0, 0, 0.009));
    mesh.add("tooled", ROUND_BOX, at(tongueTop.x * 0.5, tongueTop.y, (tongueTop.z + front.z) / 2, Math.abs(tongueTop.x) + 0.01, 0.046, 0.006, 0, -0.18, 0), bodyW, tint(BELT));
    const hang = new THREE.Vector3(tongueTop.x - 0.004, tongueTop.y - 0.07, tongueTop.z - 0.004);
    mesh.add("tooled", ROUND_BOX, at(hang.x, hang.y, hang.z, 0.042, 0.13, 0.006, 0.08, -0.4, 0.04), skirt, tint(BELT));
    if (fine) mesh.add("metal", ROUND_BOX, at(hang.x, hang.y - 0.058, hang.z + 0.004, 0.044, 0.012, 0.007, 0.08, -0.4, 0.04), skirt, tint(BRASS));
    // Pouch on the right hip.
    const a = 0.32;
    const out = ringPoint(rows[1], a + 0.01, 0).sub(ringPoint(rows[1], a - 0.01, 0)).cross(UP).normalize().negate();
    const at0 = ringPoint(rows[0], a, 0);
    const ry = Math.atan2(out.x, out.z);
    const pouch = at0.clone().addScaledVector(out, 0.024).add(new THREE.Vector3(0, -0.045, 0));
    mesh.add("tooled", ROUND_BOX, at(pouch.x, pouch.y, pouch.z, 0.095, 0.11, 0.045, 0, ry, 0), skirt, tint(STRAP));
    const flap = pouch.clone().addScaledVector(out, 0.012).add(new THREE.Vector3(0, 0.028, 0));
    mesh.add("tooled", ROUND_BOX, at(flap.x, flap.y, flap.z, 0.1, 0.06, 0.03, -0.12, ry, 0), skirt, tint(BRACER));
    if (fine) {
      const stud = flap.clone().addScaledVector(out, 0.016).add(new THREE.Vector3(0, -0.02, 0));
      mesh.add("metal", SPHERE, at(stud.x, stud.y, stud.z, 0.008, 0.008, 0.005), skirt, tint(BRASS));
    }
    // Frog that carries the scabbard at the front of the left hip.
    const frog = ringPoint(rows[0], Math.PI - 0.56, 0);
    mesh.add("leather", ROUND_BOX, at(frog.x - 0.006, frog.y - 0.03, frog.z, 0.02, 0.075, 0.04, 0, 0.56, 0), skirt, tint(DARK_LEATHER));
  }

  // ---------- Wool leggings ----------
  const wool = () => tmpColor.setRGB(1, 1, 1);
  const hipRings: Ring[] = span(0.82, 1.06, 0.04).map(yu => {
    const [w, f, b] = profile(torso, yu);
    return { y: yu * k, w: w + 0.006, f: f + 0.006, b: b + 0.006, p: 2.15 };
  });
  mesh.add("trousers", tube(hipRings, 22, { bottom: true }), null, bodyW, wool);
  for (const side of sides) {
    const leg = side < 0 ? B.legL : B.legR;
    const knee = side < 0 ? B.kneeL : B.kneeR;
    const hx = side * rig.hipX;
    const kneeY = rig.hipY - rig.thigh;
    const legWeights = (p: THREE.Vector3): [number, number, number] => {
      if (p.y > rig.hipY - 0.02) return blend(p.y, rig.hipY + 0.03, 0.05, leg, B.body);
      return blend(p.y, kneeY, 0.04, knee, leg);
    };
    const rings: Ring[] = [];
    for (let d = 0.8; d > -0.08 - 1e-4; d -= 0.04) {
      const [front, back] = profile(LEG, d);
      const y = rig.hipY - d * k;
      let fr = front + 0.005, br = back + 0.005;
      if (y < 0.43) { fr = Math.min(fr, 0.05); br = Math.min(br, 0.052); }
      rings.push({ y, w: (fr + br) / 2, f: fr, b: br, x: hx - side * (0.004 * smooth(0, 0.4, d) + 0.012 * smooth(0.04, -0.08, d)) });
    }
    mesh.add("trousers", tube(rings, 18), null, legWeights, wool);

    // ---------- Tall boots with a folded fur cuff, ankle strap and buckle ----------
    const legAt = (y: number) => profile(LEG, (rig.hipY - y) / k);
    const shaftTop = 0.405;
    const shaft: Section[] = span(0.06, shaftTop, 0.03).map(y => {
      const [fr, br] = legAt(y);
      const fold = 0.0035 * Math.sin(y * 110) * smooth(0.24, 0.1, y);
      const ease = 0.015 + 0.007 * smooth(0.3, shaftTop, y) + fold;
      return { y, w: (fr + br) / 2 + ease, f: fr + ease, b: br + ease, x: hx, z: 0.004 * smooth(0.2, 0.08, y), p: 2 };
    });
    for (const g of layer(shaft, 0.005, 24, { top: true })) mesh.add("tooled", g, null, knee, tint(BOOT));
    const length = 0.275;
    const top = (t: number) => THREE.MathUtils.lerp(0.13, 0.055, smooth(0.25, 0.85, t));
    const foot = new THREE.SphereGeometry(1, segs(22), segs(16, 6));
    const v = new THREE.Vector3();
    const fp = foot.getAttribute("position");
    for (let i = 0; i < fp.count; i++) {
      v.fromBufferAttribute(fp, i);
      const t = (v.z + 1) / 2;
      const width = 0.046 + 0.013 * smooth(0, 0.55, t) - 0.012 * smooth(0.72, 1, t);
      const y = v.y > 0 ? 0.026 + v.y * (top(t) - 0.026) : 0.026 + v.y * 0.006;
      fp.setXYZ(i, hx + v.x * width, y, -0.058 + t * length);
    }
    foot.computeVertexNormals();
    // Metric UVs so the tooling has the same scale as on the shaft.
    const fuv = foot.getAttribute("uv");
    for (let i = 0; i < fuv.count; i++) { v.fromBufferAttribute(fp, i); fuv.setXY(i, (v.x + v.z) * DENSITY, v.y * DENSITY); }
    mesh.add("tooled", foot, null, knee, tint(BOOT));
    const sole = new THREE.SphereGeometry(1, segs(20), 6);
    const sp = sole.getAttribute("position");
    for (let i = 0; i < sp.count; i++) {
      v.fromBufferAttribute(sp, i);
      const t = (v.z + 1) / 2;
      const width = 0.051 + 0.013 * smooth(0, 0.55, t) - 0.013 * smooth(0.72, 1, t);
      sp.setXYZ(i, hx + v.x * width, 0.014 + v.y * 0.014, -0.063 + t * (length + 0.012));
    }
    sole.computeVertexNormals();
    mesh.add("leather", sole, null, knee, tint(DARK_LEATHER));
    mesh.add("leather", ROUND_BOX, at(hx, 0.02, -0.032, 0.074, 0.04, 0.06), knee, tint(DARK_LEATHER));
    // Fur cuff: a soft roll of hide with fur shells over it.
    const [fr, br] = legAt(shaftTop);
    const roll = (grow: number): Ring[] => span(0.37, 0.465, 0.0125).map(y => {
      const bulge = 0.026 + 0.012 * Math.sin(Math.PI * (y - 0.37) / 0.095) + grow;
      return { y, w: (fr + br) / 2 + bulge, f: fr + bulge, b: br + bulge, x: hx };
    });
    mesh.add("leather", tube(roll(0), 24, { top: true }, 6), null, knee, tint(FUR_BASE));
    if (fine) for (let i = 1; i <= 5; i++) mesh.add("fur", tube(roll(i * 0.0028), 24, {}, 6), null, knee, () => tmpColor.setScalar(0.8 + i * 0.06));
    // Ankle strap running over the instep, with a buckle on the outside.
    const strapPoints: THREE.Vector3[] = [], strapNormals: THREE.Vector3[] = [];
    for (let i = 0; i < 40; i++) {
      const a = i / 40 * Math.PI * 2;
      const y = 0.098 + 0.026 * Math.sin(a);
      const [f2, b2] = legAt(y);
      const r = (Math.sin(a) > 0 ? f2 : b2) + 0.022;
      const n = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
      strapPoints.push(new THREE.Vector3(hx + Math.cos(a) * ((f2 + b2) / 2 + 0.022), y, Math.sin(a) * r + 0.004));
      strapNormals.push(n);
    }
    for (const g of ribbon(strapPoints, strapNormals, 0.02, 0.004, true)) mesh.add("leather", g, null, knee, tint(DARK_LEATHER));
    if (fine) {
      const i = side > 0 ? 0 : 20;
      buckle(mesh, strapPoints[i].clone().addScaledVector(strapNormals[i], 0.002), strapPoints[(i + 1) % 40].clone().sub(strapPoints[(i + 39) % 40]).normalize(), strapNormals[i], 0.02, 0.024, knee);
    }
  }
}

/**
 * Hair swept from a parting on the left: clumps of strands follow the skull, fall to the sides and back,
 * and a loose fringe sweeps across the forehead. Built over a short base layer that fills the scalp.
 */
export function addSweptHair(mesh: Mesher, head: {
  sculpt: (d: THREE.Vector3, out?: THREE.Vector3) => THREE.Vector3;
  center: THREE.Vector3; size: THREE.Vector3; hairline: (d: THREE.Vector3) => number; weights: Weights;
}): void {
  const { sculpt, center, size, hairline } = head;
  const normalAt = (d: THREE.Vector3) => sculpt(d).sub(center).divide(size).divide(size).normalize();
  const project = (p: THREE.Vector3, lift: number) => {
    const d = p.clone().sub(center).divide(size).normalize();
    return { point: sculpt(d).addScaledVector(normalAt(d), lift), d };
  };
  const count = 1100;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const part = -0.3;
  for (let i = 0; i < count; i++) {
    const y = 1 - (i + 0.5) / count * 2;
    const r = Math.sqrt(1 - y * y);
    const d = new THREE.Vector3(Math.cos(golden * i) * r, y, Math.sin(golden * i) * r);
    if (d.y < hairline(d) + 0.05 || d.y < -0.7) continue;
    const rnd = (salt: number) => hash(i * 13.37 + salt);
    const s = d.z > -0.25 ? (d.x > part ? 1 : -1) : Math.sign(d.x || 1);
    const front = smooth(0.15, 0.55, d.z) * smooth(0.05, 0.45, d.y);
    const back = smooth(-0.05, -0.5, d.z);
    const lateral = smooth(0.45, 0.85, Math.abs(d.x));
    const crown = smooth(0.5, 0.9, d.y);
    // Swept sideways from the parting over the crown, the fringe tumbling forward across the forehead,
    // the sides falling over the temples and the back down to the nape.
    const flow = new THREE.Vector3(0.55 * s, -0.25, -0.55)
      .lerp(new THREE.Vector3(0.55 * s, -0.65, 0.5), front)
      .lerp(new THREE.Vector3(0.2 * Math.sign(d.x), -1, -0.1), lateral * (1 - front * 0.6))
      .lerp(new THREE.Vector3(0.12 * Math.sign(d.x), -1, -0.35), back * 0.85);
    // Hair crossing the parting would hide it, so roots right at it lean away a little more.
    flow.x += s * 0.35 * gauss(d.x - part, 0.08) * (1 - back);
    const length = (0.075 + 0.045 * rnd(1)) * (1 + 0.35 * front) * (1 - 0.1 * lateral) * (1 + 0.35 * back);
    const steps = 9;
    const layerLift = 0.0015 + rnd(2) * 0.0045 + 0.004 * crown;
    const root = sculpt(d);
    const points: THREE.Vector3[] = [root.clone().addScaledVector(normalAt(d), 0.001)];
    const normals: THREE.Vector3[] = [normalAt(d)];
    let p = root.clone();
    let dir = flow.clone().normalize();
    for (let k = 1; k <= steps; k++) {
      const n = normalAt(p.clone().sub(center).divide(size).normalize());
      dir.addScaledVector(UP, -0.18 * k / steps).addScaledVector(n, -dir.dot(n)).normalize();
      // Clumps rise off the scalp, most over the crown, and settle back onto the layer below at their tips;
      // fringe tips stay a little proud of the forehead.
      const lift = layerLift + (0.0045 + 0.003 * crown) * Math.sin(Math.PI * k / steps) + 0.0025 * front * k / steps;
      const next = project(p.clone().addScaledVector(dir, length / steps), lift);
      if (next.d.y < -0.72) break;
      // The fringe stops above the brows, and the locks over the temples above the cheekbones.
      if (next.d.z > 0.45 && next.d.y < 0.27 && Math.abs(next.d.x) < 0.6) break;
      if (next.d.z > 0.15 && next.d.y < -0.12) break;
      p = next.point;
      points.push(p.clone());
      normals.push(normalAt(next.d));
    }
    if (points.length < 3) continue;
    // Flattened, tapering clump: an elliptical cross-section lying on the head.
    const width = 0.014 + rnd(3) * 0.009, thick = 0.0026;
    const around = 5;
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    for (let j = 0; j < points.length; j++) {
      const t = j / (points.length - 1);
      const along = points[Math.min(points.length - 1, j + 1)].clone().sub(points[Math.max(0, j - 1)]).normalize();
      const n = normals[j];
      const w = along.clone().cross(n).normalize();
      const taper = (1 - t ** 2.2) * 0.9 + 0.1;
      for (let q = 0; q <= around; q++) {
        const a = q / around * Math.PI * 2;
        const v = points[j].clone().addScaledVector(w, Math.cos(a) * width * taper / 2).addScaledVector(n, Math.sin(a) * thick * taper / 2);
        positions.push(v.x, v.y, v.z);
        uvs.push(q / around * 0.3 + rnd(4), t * 1.5);
      }
      if (j < points.length - 1) for (let q = 0; q < around; q++) {
        const a = j * (around + 1) + q, b = a + around + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const clump = orient(geometry(positions, uvs, indices), normals[0]);
    const shade = 0.8 + rnd(5) * 0.3;
    mesh.add("hair", clump, null, head.weights, (q) => {
      // Darker at the roots, sun-lightened at the tips.
      const t = q.distanceTo(root) / Math.max(length, 1e-3);
      return tmpColor.setScalar(shade * (0.72 + 0.42 * Math.min(1, t)));
    });
  }
}

const heroMaterials = new Map<string, THREE.MeshStandardMaterial>();

function textured(kind: HeroTexture, params: THREE.MeshPhysicalMaterialParameters, normalScale: number): THREE.MeshPhysicalMaterial {
  const { map, normalMap } = heroTexture(kind);
  return new THREE.MeshPhysicalMaterial({ map, normalMap, normalScale: new THREE.Vector2(normalScale, normalScale), vertexColors: true, ...params });
}

/** Textured materials for the hero's slots; null for slots that use the shared people materials. */
export function heroMaterial(slot: Slot, color: number): THREE.MeshStandardMaterial | null {
  const key = `${slot}:${slot === "hair" || slot === "skin" ? color : 0}`;
  const cached = heroMaterials.get(key);
  if (cached) return cached;
  let material: THREE.MeshStandardMaterial;
  switch (slot) {
    case "coat":
      material = textured("tunic", { roughness: 0.94, sheen: 0.7, sheenRoughness: 0.55, sheenColor: new THREE.Color(0x86a46a) }, 1);
      break;
    case "accent":
      material = textured("linen", { roughness: 0.9, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xf2ead8) }, 0.7);
      break;
    case "trousers":
      material = textured("wool", { roughness: 0.96, sheen: 0.8, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x9c8f78) }, 0.9);
      break;
    case "tooled":
      material = textured("tooled", { roughness: 0.5, clearcoat: 0.22, clearcoatRoughness: 0.42 }, 1);
      break;
    case "leather":
      material = textured("leather", { roughness: 0.58, clearcoat: 0.12, clearcoatRoughness: 0.5 }, 0.8);
      break;
    case "fur": {
      const { map, normalMap } = heroTexture("fur");
      // The scene renders into a multisampled target, so alpha to coverage gives soft fur edges.
      material = new THREE.MeshStandardMaterial({ map, normalMap, vertexColors: true, roughness: 1, alphaTest: 0.35, alphaToCoverage: true });
      break;
    }
    case "skin":
      // A soft, warm sheen at grazing angles stands in for light scattering under the skin.
      material = new THREE.MeshPhysicalMaterial({ color, vertexColors: true, roughness: 0.52, sheen: 0.35, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xd07a5a) });
      break;
    case "hair":
      material = textured("hair", { color, roughness: 0.42, sheen: 0.35, sheenRoughness: 0.35, sheenColor: new THREE.Color(color).multiplyScalar(1.8) }, 0.9);
      break;
    default:
      return null;
  }
  material.name = `hero-${slot}`;
  heroMaterials.set(key, material);
  return material;
}
