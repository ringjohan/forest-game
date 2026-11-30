import * as THREE from "three";
import { Builder, canvasTexture, compose, random, registerMaterial } from "./mansion-kit";
import type { Mat } from "./mansion-kit";

/**
 * Plants for Villa Granås. Trees and shrubs are built from crossed leaf cards painted on a canvas
 * atlas (alpha-tested, with alpha to coverage on the multisampled target so the edges stay soft);
 * indoor plants seen up close have modelled leaves with a midrib fold instead.
 */

/** Atlas cells: birch, olive, broadleaf, maple. */
type Cell = 0 | 1 | 2 | 3;
const CELLS: [number, number, number, number][] = [[0, 0.5, 0.5, 1], [0.5, 0.5, 1, 1], [0, 0, 0.5, 0.5], [0.5, 0, 1, 0.5]];

function paintLeaves(ctx: CanvasRenderingContext2D, ox: number, oy: number, size: number, rng: () => number, leaf: {
  count: number; length: [number, number]; width: number; colors: string[]; serrated?: boolean; twig?: string;
}, normal: boolean): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, size, size);
  ctx.clip();
  const cx = ox + size / 2, cy = oy + size / 2;
  // Twigs radiating from the centre carry the leaves, as on a real sprig.
  const twigs = Array.from({ length: 7 }, (_, i) => {
    const a = (i / 7) * Math.PI * 2 + rng() * 0.6;
    return { a, len: size * (0.3 + rng() * 0.16) };
  });
  ctx.lineCap = "round";
  for (const t of twigs) {
    ctx.strokeStyle = normal ? "rgb(128,128,255)" : leaf.twig ?? "#5b4a37";
    ctx.lineWidth = size * 0.008;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(cx + Math.cos(t.a + 0.3) * t.len * 0.5, cy + Math.sin(t.a + 0.3) * t.len * 0.5, cx + Math.cos(t.a) * t.len, cy + Math.sin(t.a) * t.len);
    ctx.stroke();
  }
  for (let i = 0; i < leaf.count; i++) {
    const t = twigs[i % twigs.length];
    const along = 0.25 + rng() * 0.8;
    const x = cx + Math.cos(t.a) * t.len * along + (rng() - 0.5) * size * 0.05;
    const y = cy + Math.sin(t.a) * t.len * along + (rng() - 0.5) * size * 0.05;
    // Keep leaves inside the cell so neighbouring cells never bleed in.
    const r = Math.hypot(x - cx, y - cy);
    if (r > size * 0.46) continue;
    const length = size * (leaf.length[0] + rng() * (leaf.length[1] - leaf.length[0]));
    const width = length * leaf.width;
    const angle = t.a + (rng() - 0.5) * 1.6;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    if (leaf.serrated) {
      for (let k = 0; k <= 10; k++) {
        const u = k / 10, w = Math.sin(Math.PI * u) * width / 2 * (k % 2 ? 1.1 : 0.92);
        ctx.lineTo(u * length, -w);
      }
      for (let k = 10; k >= 0; k--) {
        const u = k / 10, w = Math.sin(Math.PI * u) * width / 2 * (k % 2 ? 1.1 : 0.92);
        ctx.lineTo(u * length, w);
      }
    } else {
      ctx.quadraticCurveTo(length * 0.45, -width, length, 0);
      ctx.quadraticCurveTo(length * 0.45, width, 0, 0);
    }
    ctx.closePath();
    if (normal) {
      // Each leaf tilts a little differently, so light catches some and not others.
      const nx = Math.round(128 + (rng() - 0.5) * 120), ny = Math.round(128 + (rng() - 0.5) * 120);
      ctx.fillStyle = `rgb(${nx},${ny},235)`;
      ctx.fill();
      ctx.strokeStyle = "rgb(128,128,255)";
      ctx.lineWidth = size * 0.002;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(length * 0.92, 0);
      ctx.stroke();
    } else {
      const base = leaf.colors[Math.floor(rng() * leaf.colors.length)];
      const g = ctx.createLinearGradient(0, -width / 2, 0, width / 2);
      g.addColorStop(0, base);
      g.addColorStop(0.5, shade(base, 1.18));
      g.addColorStop(1, shade(base, 0.82));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = shade(base, 1.35);
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = size * 0.0018;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(length * 0.9, 0);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  ctx.restore();
}

function shade(hex: string, k: number): string {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return `#${c.getHexString()}`;
}

let foliageMat: Mat | null = null;
let hedgeMat: Mat | null = null;

/** Leaf-card atlas material (four species). */
export function foliage(): Mat {
  if (foliageMat) return foliageMat;
  const size = 1024, half = 512;
  const species = [
    { count: 260, length: [0.07, 0.11] as [number, number], width: 0.62, colors: ["#7c9a3f", "#8aa648", "#6d8d36", "#9db556"], serrated: true },
    { count: 420, length: [0.08, 0.13] as [number, number], width: 0.2, colors: ["#7f8c6b", "#919c7c", "#6d7a5c", "#a3ab8c"], twig: "#6a604f" },
    { count: 220, length: [0.1, 0.16] as [number, number], width: 0.5, colors: ["#3f6a2e", "#4b7a36", "#365f28", "#5a8a40"] },
    { count: 200, length: [0.08, 0.12] as [number, number], width: 0.9, colors: ["#9c2f22", "#b5432a", "#86281f", "#c4562f"], serrated: true },
  ];
  const draw = (normal: boolean) => (ctx: CanvasRenderingContext2D) => {
    if (normal) { ctx.fillStyle = "rgb(128,128,255)"; ctx.fillRect(0, 0, size, size); }
    species.forEach((leaf, i) => {
      const rng = random(1000 + i * 77);
      const [u0, , , v1] = CELLS[i];
      paintLeaves(ctx, u0 * size, (1 - v1) * size, half, rng, leaf, normal);
    });
  };
  const map = canvasTexture(size, size, draw(false));
  const normalMap = canvasTexture(size, size, draw(true));
  normalMap.colorSpace = THREE.NoColorSpace;
  map.generateMipmaps = normalMap.generateMipmaps = true;
  const m = new THREE.MeshPhysicalMaterial({
    map, normalMap, normalScale: new THREE.Vector2(0.8, 0.8), vertexColors: true, roughness: 0.68,
    alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide,
    sheen: 0.35, sheenColor: new THREE.Color(0xd8f0a0), sheenRoughness: 0.5,
  });
  foliageMat = registerMaterial("foliage", m);
  return foliageMat;
}

/** Densely clipped evergreen (box, yew) for hedges and topiary. */
export function hedge(): Mat {
  if (hedgeMat) return hedgeMat;
  const size = 512;
  const rngFor = () => random(4242);
  const draw = (normal: boolean) => (ctx: CanvasRenderingContext2D) => {
    const rng = rngFor();
    ctx.fillStyle = normal ? "rgb(128,128,255)" : "#203a1c";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 5200; i++) {
      const x = rng() * size, y = rng() * size, l = 5 + rng() * 7, a = rng() * Math.PI * 2;
      for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
        ctx.save();
        ctx.translate(x + dx, y + dy);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(0, 0, l, l * 0.45, 0, 0, Math.PI * 2);
        if (normal) {
          ctx.fillStyle = `rgb(${Math.round(128 + Math.cos(a) * 70)},${Math.round(128 + Math.sin(a) * 70)},225)`;
        } else {
          const g = 0.75 + rng() * 0.5;
          ctx.fillStyle = `rgb(${Math.round(48 * g)},${Math.round(88 * g)},${Math.round(40 * g)})`;
        }
        ctx.fill();
        ctx.restore();
      }
    }
  };
  const map = canvasTexture(size, size, draw(false), true);
  const normalMap = canvasTexture(size, size, draw(true), true);
  normalMap.colorSpace = THREE.NoColorSpace;
  const m = new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(1.2, 1.2), vertexColors: true, roughness: 0.9 });
  hedgeMat = registerMaterial("hedge", m, { meters: 0.9 });
  return hedgeMat;
}

const card = new THREE.PlaneGeometry(1, 1);

/** A clump of crossed leaf cards around a point. */
export function leafClump(b: Builder, cell: Cell, x: number, y: number, z: number, size: number, rng: () => number, tint?: THREE.Color): void {
  const m = foliage();
  for (let k = 0; k < 3; k++) {
    const ry = rng() * Math.PI, rx = (rng() - 0.5) * 1.2, rz = (rng() - 0.5) * 0.8;
    const s = size * (0.75 + rng() * 0.5);
    const t = tint ?? new THREE.Color(1, 1, 1);
    const k2 = 0.85 + rng() * 0.3;
    b.add(m, card, compose(x + (rng() - 0.5) * size * 0.4, y + (rng() - 0.5) * size * 0.3, z + (rng() - 0.5) * size * 0.4, s, s, s, rx + (k === 2 ? Math.PI / 2 : 0), ry, rz),
      { uv: "keep", uvRect: CELLS[cell], tint: t.clone().multiplyScalar(k2) });
  }
}

/** A white-stemmed birch, often in a multi-stem clump. */
export function birch(b: Builder, x: number, z: number, height: number, seed: number, stems = 1): void {
  const rng = random(seed);
  for (let s = 0; s < stems; s++) {
    const lean = stems > 1 ? 0.06 + rng() * 0.08 : rng() * 0.04;
    const dir = rng() * Math.PI * 2;
    const h = height * (0.8 + rng() * 0.25);
    const base = new THREE.Vector3(x + Math.cos(dir) * 0.15 * (stems > 1 ? 1 : 0), 0, z + Math.sin(dir) * 0.15 * (stems > 1 ? 1 : 0));
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      points.push(new THREE.Vector3(
        base.x + Math.cos(dir) * lean * h * t + Math.sin(t * 5 + seed) * 0.05,
        t * h * 0.82,
        base.z + Math.sin(dir) * lean * h * t + Math.cos(t * 4 + seed) * 0.05,
      ));
    }
    const radius = 0.085 * height / 9;
    b.tube(birchBark(), points, radius, { radial: 10, segments: 24 });
    // Taper: a thinner top section.
    b.tube(birchBark(), points.slice(3).map(p => p.clone()), radius * 0.6, { radial: 8, segments: 12 });
    const top = points[points.length - 1];
    // Branches with hanging leaf clumps, most in the upper two thirds.
    const branches = 9 + Math.floor(rng() * 4);
    for (let i = 0; i < branches; i++) {
      const t = 0.38 + (i / branches) * 0.58;
      const from = points[Math.min(6, Math.floor(t * 6))].clone().lerp(points[Math.min(6, Math.ceil(t * 6))], (t * 6) % 1);
      const a = rng() * Math.PI * 2;
      const reach = h * (0.13 + rng() * 0.12) * (1.1 - t * 0.5);
      const tip = from.clone().add(new THREE.Vector3(Math.cos(a) * reach, reach * (0.25 + rng() * 0.35), Math.sin(a) * reach));
      b.beam("bark", from, tip, radius * 0.28, { segments: 6, tint: 0x6d625a });
      for (let k = 0; k < 4; k++) {
        const p = from.clone().lerp(tip, 0.45 + k * 0.2);
        leafClump(b, 0, p.x, p.y - 0.15 - rng() * 0.25, p.z, 1.0 + rng() * 0.5, rng);
      }
    }
    for (let k = 0; k < 6; k++) leafClump(b, 0, top.x + (rng() - 0.5) * 1.4, top.y + rng() * 0.6, top.z + (rng() - 0.5) * 1.4, 1.2, rng);
  }
}

let barkMat: Mat | null = null;
function birchBark(): Mat {
  if (barkMat) return barkMat;
  const map = canvasTexture(256, 512, ctx => {
    const rng = random(77);
    ctx.fillStyle = "#e9e5dc";
    ctx.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(${170 + rng() * 60},${165 + rng() * 55},${150 + rng() * 50},0.25)`;
      ctx.fillRect(rng() * 256, rng() * 512, 2 + rng() * 30, 1 + rng() * 2);
    }
    // Dark lenticels and fissures, wider towards the base.
    for (let i = 0; i < 140; i++) {
      const y = rng() * 512, w = 6 + rng() * 60, h = 1.5 + rng() * 4;
      ctx.fillStyle = `rgba(30,26,22,${0.5 + rng() * 0.45})`;
      ctx.beginPath();
      ctx.ellipse(rng() * 256, y, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }, true);
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.82 });
  barkMat = registerMaterial("birchbark", m, { meters: 0.5 });
  return barkMat;
}

/** A gnarled olive with a silvery crown (in a pot when `pot` is set). */
export function olive(b: Builder, x: number, y: number, z: number, height: number, seed: number, pot?: { r: number; h: number; mat: Mat; tint?: THREE.ColorRepresentation }): void {
  const rng = random(seed);
  let base = y;
  if (pot) {
    b.lathe(pot.mat, [[0, 0], [pot.r * 0.82, 0], [pot.r * 0.9, pot.h * 0.15], [pot.r, pot.h * 0.95], [pot.r * 0.96, pot.h], [pot.r * 0.9, pot.h * 0.97], [0, pot.h * 0.97]], x, y, z, { segments: 36, tint: pot.tint });
    b.cyl("soil", x, y + pot.h * 0.95, z, pot.r * 0.88, 0.02, { segments: 24 });
    base = y + pot.h * 0.96;
  }
  const trunks = 2 + Math.floor(rng() * 2);
  for (let t = 0; t < trunks; t++) {
    const dir = rng() * Math.PI * 2;
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 5; i++) {
      const u = i / 5;
      pts.push(new THREE.Vector3(
        x + Math.cos(dir) * u * height * 0.16 + Math.sin(u * 7 + seed + t) * 0.05,
        base + u * height * 0.55,
        z + Math.sin(dir) * u * height * 0.16 + Math.cos(u * 6 + seed) * 0.05,
      ));
    }
    b.tube("bark", pts, 0.05 * height / 2.5, { radial: 8, segments: 16, tint: 0x8a7e70 });
    const top = pts[pts.length - 1];
    for (let k = 0; k < 4; k++) {
      const a = dir + (rng() - 0.5) * 2.2;
      const reach = height * (0.15 + rng() * 0.15);
      const tip = top.clone().add(new THREE.Vector3(Math.cos(a) * reach, height * (0.12 + rng() * 0.18), Math.sin(a) * reach));
      b.beam("bark", top, tip, 0.018 * height / 2.5, { segments: 6, tint: 0x8a7e70 });
      for (let n = 0; n < 5; n++) {
        const p = top.clone().lerp(tip, 0.4 + n * 0.17);
        leafClump(b, 1, p.x, p.y + 0.05, p.z, height * 0.16, rng);
      }
    }
  }
}

/** Clipped topiary ball, cone or block of box/yew. */
export function topiary(b: Builder, shape: "ball" | "cone" | "block", x: number, y: number, z: number, size: number, height = size): void {
  const m = hedge();
  if (shape === "ball") b.sphere(m, x, y + size / 2, z, size / 2, { segments: 20 });
  else if (shape === "cone") b.cyl(m, x, y + height / 2, z, size / 2, height, { top: 0.02, segments: 20 });
  else b.rbox(m, x, y + height / 2, z, size, height, size, 0.12);
}

/** A clipped hedge between two corners. */
export function hedgeRow(b: Builder, x0: number, z0: number, x1: number, z1: number, height: number, y = 0): void {
  b.rbox(hedge(), (x0 + x1) / 2, y + height / 2, (z0 + z1) / 2, Math.abs(x1 - x0), height, Math.abs(z1 - z0), 0.1);
}

/** Ornamental grass: a fountain of thin blades. */
export function grassTuft(b: Builder, x: number, y: number, z: number, height: number, seed: number, tint: THREE.ColorRepresentation = 0xb9b07a): void {
  const rng = random(seed);
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2, bend = 0.25 + rng() * 0.5, h = height * (0.65 + rng() * 0.45);
    const pts = [0, 0.5, 1].map(t => new THREE.Vector3(x + Math.cos(a) * bend * h * t * t * 0.6, y + h * t * (1 - 0.25 * t * bend), z + Math.sin(a) * bend * h * t * t * 0.6));
    b.tube("leaves", pts, 0.007, { radial: 3, segments: 3, tint: new THREE.Color(tint).multiplyScalar(0.8 + rng() * 0.35) });
  }
}

/** One modelled leaf with a folded midrib, base at the origin pointing along +Z. */
function leafGeometry(width: number, length: number, fold: number, curl: number, lobes = 0): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  const steps = 14;
  const outline: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    let w = Math.sin(Math.PI * Math.pow(t, 0.8)) * width / 2;
    if (lobes) w *= 0.75 + 0.25 * Math.abs(Math.sin(t * Math.PI * lobes));
    outline.push([w, t * length]);
  }
  for (const [w, l] of outline) shape.lineTo(w, l);
  for (const [w, l] of [...outline].reverse()) shape.lineTo(-w, l);
  const g = new THREE.ShapeGeometry(shape, 2);
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const sx = p.getX(i), sy = p.getY(i);
    const t = sy / length;
    // Fold up from the midrib and curl the tip down.
    const zUp = Math.abs(sx) * fold + t * t * curl * length;
    p.setXYZ(i, sx, -zUp, sy);
  }
  g.rotateX(0);
  g.computeVertexNormals();
  return g;
}

const leafCache = new Map<string, THREE.BufferGeometry>();
function cachedLeaf(width: number, length: number, fold: number, curl: number, lobes = 0): THREE.BufferGeometry {
  const key = [width, length, fold, curl, lobes].join(":");
  let g = leafCache.get(key);
  if (!g) leafCache.set(key, g = leafGeometry(width, length, fold, curl, lobes));
  return g;
}

/** A modelled leaf on a stem tip, pointing outwards at `angle` and drooping by `droop`. */
function placeLeaf(b: Builder, g: THREE.BufferGeometry, at: THREE.Vector3, angle: number, droop: number, tint: THREE.Color): void {
  const m = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(droop, angle, 0, "YXZ")), new THREE.Vector3(1, 1, 1));
  b.add("leaves", g, m, { tint });
}

/** Planter shapes for indoor plants. */
export function planter(b: Builder, kind: "bowl" | "cylinder" | "cone", x: number, y: number, z: number, r: number, h: number, mat: Mat, tint?: THREE.ColorRepresentation): number {
  if (kind === "cylinder") {
    b.cyl(mat, x, y + h / 2, z, r, h, { segments: 32, tint });
    b.cyl("soil", x, y + h - 0.02, z, r * 0.92, 0.01, { segments: 24 });
  } else if (kind === "cone") {
    b.cyl(mat, x, y + h / 2, z, r * 0.72, h, { top: r, segments: 32, tint });
    b.cyl("soil", x, y + h - 0.02, z, r * 0.92, 0.01, { segments: 24 });
  } else {
    b.lathe(mat, [[0, 0], [r * 0.55, 0], [r * 0.9, h * 0.35], [r, h * 0.75], [r * 0.96, h], [r * 0.88, h * 0.98], [0, h * 0.98]], x, y, z, { segments: 36, tint });
    b.cyl("soil", x, y + h * 0.96, z, r * 0.86, 0.01, { segments: 24 });
  }
  return y + h - 0.01;
}

/** Fiddle-leaf fig: a tall stem with large glossy leaves. */
export function fiddleLeaf(b: Builder, x: number, y: number, z: number, height: number, seed: number): void {
  const rng = random(seed);
  const leaf = cachedLeaf(0.26, 0.34, 0.25, -0.12, 1.5);
  for (let s = 0; s < 2; s++) {
    const lean = (rng() - 0.5) * 0.25;
    const a0 = rng() * Math.PI * 2;
    const top = new THREE.Vector3(x + Math.cos(a0) * lean, y + height * (0.85 + s * 0.15), z + Math.sin(a0) * lean);
    b.beam("bark", new THREE.Vector3(x, y, z), top, 0.018, { segments: 6, tint: 0x7a6650 });
    for (let i = 0; i < 26; i++) {
      const t = 0.3 + 0.7 * (i / 25);
      const p = new THREE.Vector3(x, y, z).lerp(top, t);
      placeLeaf(b, leaf, p, i * 2.4 + rng(), -0.2 - rng() * 0.6 + t * 0.4,
        new THREE.Color(0x3f6a2c).multiplyScalar(0.8 + rng() * 0.4));
    }
  }
}

/** Monstera: a mound of big split leaves on long petioles. */
export function monstera(b: Builder, x: number, y: number, z: number, size: number, seed: number): void {
  const rng = random(seed);
  const leaf = cachedLeaf(0.42 * size, 0.46 * size, 0.12, -0.15, 4);
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2, reach = size * (0.25 + rng() * 0.3), h = size * (0.35 + rng() * 0.5);
    const tip = new THREE.Vector3(x + Math.cos(a) * reach, y + h, z + Math.sin(a) * reach);
    b.tube("leaves", [new THREE.Vector3(x, y, z), new THREE.Vector3(x + Math.cos(a) * reach * 0.3, y + h * 0.8, z + Math.sin(a) * reach * 0.3), tip], 0.008, { radial: 4, segments: 6, tint: 0x4b6f2c });
    placeLeaf(b, leaf, tip, Math.atan2(Math.cos(a), Math.sin(a)), 0.5 + rng() * 0.5, new THREE.Color(0x2f5a24).multiplyScalar(0.8 + rng() * 0.35));
  }
}

/** Kentia palm: arching fronds of fine leaflets. */
export function palm(b: Builder, x: number, y: number, z: number, height: number, seed: number): void {
  const rng = random(seed);
  const leaflet = cachedLeaf(0.035, 0.42, 0.3, -0.25);
  for (let f = 0; f < 11; f++) {
    const a = (f / 11) * Math.PI * 2 + rng() * 0.4;
    const rise = height * (0.55 + rng() * 0.45);
    const reach = height * (0.35 + rng() * 0.25);
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(x, y, z),
      new THREE.Vector3(x + Math.cos(a) * reach * 0.3, y + rise * 1.1, z + Math.sin(a) * reach * 0.3),
      new THREE.Vector3(x + Math.cos(a) * reach, y + rise * 0.75, z + Math.sin(a) * reach),
    );
    const pts = curve.getPoints(10);
    b.tube("leaves", pts, 0.008, { radial: 4, segments: 10, tint: 0x5c7a3a });
    for (let i = 3; i < pts.length; i++) {
      const p = pts[i];
      const dir = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[i - 1]);
      const heading = Math.atan2(dir.x, dir.z);
      for (const side of [-1, 1]) {
        placeLeaf(b, leaflet, p, heading + side * 1.0, 0.4 + i * 0.05, new THREE.Color(0x3f6b2a).multiplyScalar(0.85 + rng() * 0.3));
      }
    }
  }
}

/** A potted citrus tree with fruit. */
export function citrus(b: Builder, x: number, y: number, z: number, height: number, seed: number, fruit: number): void {
  const rng = random(seed);
  const top = new THREE.Vector3(x, y + height * 0.45, z);
  b.beam("bark", new THREE.Vector3(x, y, z), top, 0.028, { segments: 8, tint: 0x6b5a48 });
  const crown = height * 0.32;
  for (let i = 0; i < 26; i++) {
    const u = rng() * 2 - 1, a = rng() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    leafClump(b, 2, x + Math.cos(a) * r * crown * 0.85, y + height * 0.68 + u * crown * 0.75, z + Math.sin(a) * r * crown * 0.85, crown * 0.75, rng);
  }
  for (let i = 0; i < 12; i++) {
    const u = rng() * 1.6 - 0.8, a = rng() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    b.sphere("paint", x + Math.cos(a) * r * crown * 0.92, y + height * 0.68 + u * crown * 0.8, z + Math.sin(a) * r * crown * 0.92, 0.045, { segments: 10, tint: fruit });
  }
}
