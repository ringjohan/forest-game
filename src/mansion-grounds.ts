import * as THREE from "three";
import { canvasTexture, compose, random, registerMaterial } from "./mansion-kit";
import type { Builder, Mat } from "./mansion-kit";
import { CANOPY, ESTATE, MAIN, ORANGERY, OUTDOOR_POOL, SPA, VILLA, subtractRects } from "./mansion-layout";
import type { VillaContext } from "./mansion";
import { birch, grassTuft, hedgeRow, olive, topiary } from "./mansion-plants";
import { lounger, parasol, outdoorSofa, outdoorDiningSet, bollard } from "./mansion-furniture";

/** The estate in the villa frame. */
export const LOT = {
  minX: ESTATE.x - ESTATE.halfX - VILLA.x, maxX: ESTATE.x + ESTATE.halfX - VILLA.x,
  minZ: ESTATE.z - ESTATE.halfZ - VILLA.z, maxZ: ESTATE.z + ESTATE.halfZ - VILLA.z,
};
/** The round reflecting pool in the forecourt. */
export const FORECOURT = { x: 0, z: 31, pool: 5.2, ring: 11.5 } as const;

let waterMat: Mat | null = null;
let waterNormal: THREE.CanvasTexture | null = null;

/** Animated water: a glossy surface over a dark or tiled basin, with drifting ripples. */
export function water(): Mat {
  if (waterMat) return waterMat;
  const size = 256;
  waterNormal = canvasTexture(size, size, ctx => {
    const img = ctx.createImageData(size, size);
    const rng = random(5);
    const waves = Array.from({ length: 9 }, () => ({ kx: Math.round((rng() - 0.5) * 12), ky: Math.round((rng() - 0.5) * 12), p: rng() * 6.28, a: 0.4 + rng() * 0.6 }));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let dx = 0, dy = 0;
      for (const w of waves) {
        const phase = (w.kx * x + w.ky * y) / size * Math.PI * 2 + w.p;
        const c = Math.cos(phase) * w.a;
        dx += c * w.kx; dy += c * w.ky;
      }
      const k = (y * size + x) * 4;
      img.data[k] = 128 + dx * 2.2; img.data[k + 1] = 128 + dy * 2.2; img.data[k + 2] = 255; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, true);
  waterNormal.colorSpace = THREE.NoColorSpace;
  const m = new THREE.MeshPhysicalMaterial({
    color: 0x2b5560, roughness: 0.03, metalness: 0, transparent: true, opacity: 0.72, depthWrite: false,
    normalMap: waterNormal, normalScale: new THREE.Vector2(0.18, 0.18), envMapIntensity: 1.6, vertexColors: true,
    clearcoat: 1, clearcoatRoughness: 0.02,
  });
  waterMat = registerMaterial("water", m, { shadow: false, meters: 3 });
  return waterMat;
}

/** Ripples drift slowly across every water surface. */
export function animateWater(elapsed: number): void {
  if (waterNormal) waterNormal.offset.set(elapsed * 0.012, elapsed * 0.007);
}

/** A ring slab (or a disc when r0 is 0) lying flat at height y0..y1. */
export function ring(b: Builder, mat: Mat, x: number, z: number, r0: number, r1: number, y0: number, y1: number, o: { tint?: THREE.ColorRepresentation; segments?: number } = {}): void {
  const shape = new THREE.Shape().absarc(0, 0, r1, 0, Math.PI * 2, false);
  if (r0 > 0) shape.holes.push(new THREE.Path().absarc(0, 0, r0, 0, Math.PI * 2, true));
  b.extrude(mat, shape, y1 - y0, compose(x, y0, z, 1, 1, 1, -Math.PI / 2), { curveSegments: o.segments ?? 64, tint: o.tint });
}

export function buildGrounds(ctx: VillaContext): void {
  const b = ctx.b;
  b.zone = "grounds";
  const rng = random(311);
  ctx.animated.push(elapsed => animateWater(elapsed));
  // A manicured lawn over the plateau, cut out around the house so it never shows through its floors.
  const lot = { minX: LOT.minX + 0.3, maxX: LOT.maxX - 0.3, minZ: LOT.minZ + 0.3, maxZ: LOT.maxZ - 0.3 };
  for (const r of subtractRects(lot, [MAIN, SPA, ORANGERY, OUTDOOR_POOL])) b.span("lawn", r.minX, -0.03, r.minZ, r.maxX, -0.004, r.maxZ, { tint: 0xd9dcc8 });
  buildBoundary(ctx);
  buildForecourt(ctx, rng);
  buildPoolTerrace(ctx, rng);
  buildBackTerrace(ctx, rng);
  buildParterre(ctx, rng);
  buildPlanting(ctx, rng);
}

function buildBoundary(ctx: VillaContext): void {
  const b = ctx.b;
  const h = 2.3, t = 0.32, gate = 4.5;
  const { minX, maxX, minZ, maxZ } = LOT;
  const wall = (x0: number, z0: number, x1: number, z1: number) => {
    b.span("concrete", x0, -0.3, z0, x1, h, z1, { tint: 0xe8e4dc });
    b.span("steel", x0 - 0.01, h, z0 - 0.01, x1 + 0.01, h + 0.025, z1 + 0.01);
    ctx.block(0, x0, z0, x1, z1);
  };
  wall(minX, minZ, maxX, minZ + t);
  wall(minX, minZ, minX + t, maxZ);
  wall(maxX - t, minZ, maxX, maxZ);
  wall(minX, maxZ - t, -gate - 0.6, maxZ);
  wall(gate + 0.6, maxZ - t, maxX, maxZ);
  // Gate piers with lanterns.
  for (const side of [-1, 1]) {
    const x = side * (gate + 0.3);
    b.span("concrete", x - 0.45, -0.3, maxZ - 0.55, x + 0.45, 3.1, maxZ + 0.15, { tint: 0xe1ddd5 });
    b.span("steel", x - 0.47, 3.1, maxZ - 0.57, x + 0.47, 3.14, maxZ + 0.17);
    b.box("blackMetal", x, 2.55, maxZ + 0.2, 0.22, 0.5, 0.1);
    b.box("light", x, 2.55, maxZ + 0.255, 0.14, 0.38, 0.01);
    ctx.block(0, x - 0.45, maxZ - 0.55, x + 0.45, maxZ + 0.15);
  }
  // A bronze name plate on the west pier.
  const plate = canvasTexture(1024, 256, c => {
    c.fillStyle = "#3a2c1f";
    c.fillRect(0, 0, 1024, 256);
    c.strokeStyle = "#b8955a";
    c.lineWidth = 6;
    c.strokeRect(18, 18, 988, 220);
    c.fillStyle = "#e0c180";
    c.font = "300 104px Georgia, 'Times New Roman', serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("VILLA GRANÅS", 512, 132);
  });
  const name = registerMaterial("nameplate", new THREE.MeshStandardMaterial({ map: plate, metalness: 0.75, roughness: 0.35 }));
  b.plane(name, compose(-(gate + 0.3), 1.7, maxZ + 0.155, 0.84, 0.21, 1), { uv: "keep" });
  // The gate leaves stand open against the inside of the wall: steel bars on a frame.
  for (const side of [-1, 1]) {
    const x0 = side * (gate + 0.1), z = maxZ - 0.45;
    b.within(new THREE.Matrix4().makeRotationY(side * -1.45).setPosition(x0, 0, z), () => {
      const w = gate - 0.15, dir = -side;
      b.span("blackMetal", Math.min(0, dir * w), 0.08, -0.03, Math.max(0, dir * w), 0.16, 0.03);
      b.span("blackMetal", Math.min(0, dir * w), 2.0, -0.03, Math.max(0, dir * w), 2.08, 0.03);
      for (let k = 0; k <= 22; k++) b.span("blackMetal", dir * k * w / 22 - 0.015, 0.08, -0.015, dir * k * w / 22 + 0.015, 2.08, 0.015);
    });
  }
}

function buildForecourt(ctx: VillaContext, rng: () => number): void {
  const b = ctx.b;
  const { x, z, pool, ring: r } = FORECOURT;
  // Driveway from the gate to the ring: pale gravel between steel edges.
  b.span("gravel", -3.6, 0.0, z + r - 1, 3.6, 0.03, LOT.maxZ - 0.2, { tint: 0xe2ddd2 });
  for (const side of [-1, 1]) b.span("steel", side * 3.6 - 0.01, 0, z + r - 1, side * 3.6 + 0.01, 0.06, LOT.maxZ - 0.2);
  ring(b, "gravel", x, z, pool + 1.4, r, 0.0, 0.03, { tint: 0xe2ddd2 });
  ring(b, "steel", x, z, r - 0.01, r + 0.01, 0, 0.06);
  // Under the canopy: large travertine slabs up to the door.
  const slabs = { minX: CANOPY.minX, maxX: CANOPY.maxX, minZ: MAIN.maxZ + 0.3, maxZ: CANOPY.maxZ + 1.5 };
  for (let sz = slabs.minZ; sz < slabs.maxZ - 0.01; sz += 0.9) for (let sx = slabs.minX; sx < slabs.maxX - 0.01; sx += 1.8) {
    b.span("travertine", sx + 0.005, 0, sz + 0.005, Math.min(slabs.maxX, sx + 1.8) - 0.005, 0.04, Math.min(slabs.maxZ, sz + 0.9) - 0.005, { uvOffset: [rng() * 5, rng() * 5] });
  }
  // Reflecting pool: a black stone basin brim-full of still water.
  ring(b, "marbleBlack", x, z, pool, pool + 1.4, 0, 0.45);
  ring(b, "marbleBlack", x, z, 0, pool, -0.04, 0.0);
  ring(b, "marbleBlack", x, z, pool - 0.05, pool, 0, 0.4);
  ring(b, water(), x, z, 0, pool, 0.36, 0.385, { tint: 0x0d1d20 });
  ctx.blockRound(0, x, z, pool + 1.4);
  // A bronze sculpture rising from the water.
  const knot = new THREE.TorusKnotGeometry(0.9, 0.11, 220, 18, 2, 3);
  b.add("bronze", knot, compose(x, 1.85, z, 1, 1.25, 1, 0, 0.4, 0));
  knot.dispose();
  b.cyl("bronze", x, 0.75, z, 0.07, 0.8, { segments: 12 });
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    b.cyl("light", x + Math.cos(a) * (pool + 0.35), 0.452, z + Math.sin(a) * (pool + 0.35), 0.05, 0.006, { segments: 12 });
  }
  // Clipped balls in black planters flank the door.
  for (const side of [-1, 1]) {
    const px = side * 2.6, pz = 15.9;
    b.rbox("blackMetal", px, 0.35, pz, 0.9, 0.7, 0.9, 0.02);
    b.span("soil", px - 0.42, 0.69, pz - 0.42, px + 0.42, 0.7, pz + 0.42);
    topiary(b, "ball", px, 0.68, pz, 0.85);
    ctx.block(0, px - 0.45, pz - 0.45, px + 0.45, pz + 0.45);
  }
  // Bollards around the ring and along the drive.
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * Math.PI * 2;
    const bx = x + Math.cos(a) * (r + 0.6), bz = z + Math.sin(a) * (r + 0.6);
    if (bz < CANOPY.maxZ + 1.6 && Math.abs(bx) < CANOPY.maxX + 0.5) continue;
    if (bz > z + r - 1 && Math.abs(bx) < 4.2) continue;
    bollard(b, bx, bz);
    ctx.block(0, bx - 0.12, bz - 0.12, bx + 0.12, bz + 0.12);
  }
  for (let zz = z + r + 2; zz < LOT.maxZ - 2; zz += 4) for (const side of [-1, 1]) {
    bollard(b, side * 4.3, zz);
    ctx.block(0, side * 4.3 - 0.12, zz - 0.12, side * 4.3 + 0.12, zz + 0.12);
  }
}

/** Travertine slabs in a running bond, skipping a hole. */
function deck(b: Builder, r: { minX: number; maxX: number; minZ: number; maxZ: number }, rng: () => number, hole?: { minX: number; maxX: number; minZ: number; maxZ: number }): void {
  for (let sz = r.minZ; sz < r.maxZ - 0.01; sz += 0.6) {
    const offset = Math.round((sz - r.minZ) / 0.6) % 2 ? 0.6 : 0;
    for (let sx = r.minX - offset; sx < r.maxX - 0.01; sx += 1.2) {
      const x0 = Math.max(r.minX, sx), x1 = Math.min(r.maxX, sx + 1.2), z1 = Math.min(r.maxZ, sz + 0.6);
      if (x1 - x0 < 0.02) continue;
      if (hole && x0 >= hole.minX - 0.01 && x1 <= hole.maxX + 0.01 && sz >= hole.minZ - 0.01 && z1 <= hole.maxZ + 0.01) continue;
      if (hole && x1 > hole.minX && x0 < hole.maxX && z1 > hole.minZ && sz < hole.maxZ) {
        // Trim slabs that overlap the hole edge.
        for (const [a0, a1, c0, c1] of [[x0, Math.min(x1, hole.minX), sz, z1], [Math.max(x0, hole.maxX), x1, sz, z1], [Math.max(x0, hole.minX), Math.min(x1, hole.maxX), sz, Math.min(z1, hole.minZ)], [Math.max(x0, hole.minX), Math.min(x1, hole.maxX), Math.max(sz, hole.maxZ), z1]]) {
          if (a1 - a0 > 0.02 && c1 - c0 > 0.02) b.span("travertine", a0 + 0.004, 0, c0 + 0.004, a1 - 0.004, 0.035, c1 - 0.004, { uvOffset: [rng() * 5, rng() * 5] });
        }
        continue;
      }
      b.span("travertine", x0 + 0.004, 0, sz + 0.004, x1 - 0.004, 0.035, z1 - 0.004, { uvOffset: [rng() * 5, rng() * 5] });
    }
  }
}

function buildPoolTerrace(ctx: VillaContext, rng: () => number): void {
  const b = ctx.b;
  const p = OUTDOOR_POOL;
  deck(b, { minX: SPA.minX, maxX: LOT.maxX - 3, minZ: SPA.maxZ + 0.1, maxZ: p.maxZ + 3.5 }, rng, p);
  // The pool: blue tiles, a dark coping on the overflow side, steps and lights.
  b.span("poolTile", p.minX, -1.5, p.minZ, p.maxX, -1.45, p.maxZ);
  for (const [x0, z0, x1, z1] of [[p.minX, p.minZ, p.maxX, p.minZ + 0.05], [p.minX, p.maxZ - 0.05, p.maxX, p.maxZ], [p.minX, p.minZ, p.minX + 0.05, p.maxZ], [p.maxX - 0.05, p.minZ, p.maxX, p.maxZ]]) {
    b.span("poolTile", x0, -1.5, z0, x1, 0, z1);
  }
  b.span(water(), p.minX, -0.07, p.minZ, p.maxX, -0.05, p.maxZ, { tint: 0x7fc8d6 });
  b.span("marbleBlack", p.minX - 0.3, 0.0, p.maxZ, p.maxX + 0.3, 0.04, p.maxZ + 0.35);
  for (let i = 0; i < 4; i++) b.span("poolTile", p.minX + 0.05, -1.45 + i * 0.35, p.minZ + 0.05, p.minX + 1.6 - i * 0.4, -1.45 + (i + 1) * 0.35 - 0.05, p.maxZ - 0.05);
  for (let x = p.minX + 3; x < p.maxX - 1; x += 4) b.box("light", x, -0.6, p.minZ + 0.06, 0.25, 0.12, 0.01);
  ctx.block(0, p.minX, p.minZ, p.maxX, p.maxZ + 0.35);
  // Loungers with towels, two parasols, an outdoor shower.
  for (let i = 0; i < 6; i++) {
    const lx = p.minX + 1.6 + i * 3.3, lz = p.minZ - 1.75;
    if (i === 1 || i === 4) continue;
    lounger(b, lx, lz, Math.PI, i % 2 === 0);
    ctx.block(0, lx - 0.4, lz - 1.05, lx + 0.4, lz + 1.05);
  }
  for (const px of [p.minX + 4.9, p.minX + 14.8]) {
    parasol(b, px, p.minZ - 1.75, 1.7);
    ctx.block(0, px - 0.25, p.minZ - 2, px + 0.25, p.minZ - 1.5);
  }
  const sx = p.maxX + 1.6, sz = p.minZ - 1.5;
  b.cyl("steel", sx, 1.15, sz, 0.035, 2.3, { segments: 12 });
  b.cyl("steel", sx - 0.25, 2.3, sz, 0.12, 0.02, { segments: 18 });
  b.beam("steel", new THREE.Vector3(sx, 2.3, sz), new THREE.Vector3(sx - 0.25, 2.3, sz), 0.02);
  ctx.block(0, sx - 0.1, sz - 0.1, sx + 0.1, sz + 0.1);
  // A fire-pit lounge beyond the pool.
  const fx = 44, fz = 26;
  ring(b, "travertine", fx, fz, 0, 4.4, 0, 0.035);
  ring(b, "concrete", fx, fz, 0.55, 0.75, 0, 0.42, { tint: 0xd8d3ca });
  ring(b, "matte", fx, fz, 0, 0.55, 0.3, 0.33, { tint: 0x2b2a28 });
  for (let i = 0; i < 18; i++) {
    const a = rng() * Math.PI * 2, rr = rng() * 0.42;
    b.sphere("matte", fx + Math.cos(a) * rr, 0.35, fz + Math.sin(a) * rr, 0.05 + rng() * 0.04, { sy: 0.6, segments: 8, tint: 0x3d3b38 });
  }
  for (let i = 0; i < 6; i++) b.box("light", fx + Math.cos(i) * 0.25, 0.37, fz + Math.sin(i) * 0.25, 0.08, 0.02, 0.08, { tint: 0xff9a40 });
  ctx.lamp(0, fx, 0.6, fz, 3, 6, 0xff9b4a);
  ctx.blockRound(0, fx, fz, 0.8);
  for (const a of [Math.PI * 0.5, Math.PI * 1.15, Math.PI * 1.85]) {
    const ox = fx + Math.cos(a) * 2.6, oz = fz + Math.sin(a) * 2.6;
    outdoorSofa(b, ox, oz, Math.atan2(fx - ox, fz - oz), 2.6);
    ctx.block(0, ox - 1.1, oz - 1.1, ox + 1.1, oz + 1.1);
  }
}

function buildBackTerrace(ctx: VillaContext, rng: () => number): void {
  const b = ctx.b;
  deck(b, { minX: MAIN.minX, maxX: MAIN.maxX, minZ: -21.5, maxZ: MAIN.minZ - 0.3 }, rng);
  // Outdoor dining for ten under the overhang, a lounge by the salon, an outdoor kitchen to the east.
  outdoorDiningSet(b, ctx, -16, -17.4, 10);
  for (const [x, z, ry, w] of [[1.8, -19.3, 0, 3.2], [-0.8, -17.6, Math.PI / 2, 2.2], [4.4, -17.6, -Math.PI / 2, 2.2]] as const) {
    outdoorSofa(b, x, z, ry, w);
    const half = ry === 0 ? [w / 2, 0.5] : [0.5, w / 2];
    ctx.block(0, x - half[0], z - half[1], x + half[0], z + half[1]);
  }
  b.rbox("concrete", 1.8, 0.2, -17.6, 1.6, 0.4, 0.9, 0.02, { tint: 0xd6d1c8 });
  b.cyl("glass", 1.5, 0.48, -17.6, 0.07, 0.16, { segments: 16 });
  b.lathe("ceramic", [[0, 0], [0.18, 0], [0.22, 0.06], [0.24, 0.08], [0, 0.07]], 2.1, 0.4, -17.6, { segments: 32 });
  ctx.block(0, 1.0, -18.05, 2.6, -17.15);
  const kx = 18, kz = -20.4;
  b.span("concrete", kx - 4, 0, kz - 0.35, kx + 4, 0.88, kz + 0.35, { tint: 0x8f8b85 });
  b.span("marbleBlack", kx - 4.03, 0.88, kz - 0.38, kx + 4.03, 0.92, kz + 0.38);
  b.span("steel", kx - 1.5, 0.92, kz - 0.28, kx + 0.3, 0.95, kz + 0.28);
  for (let i = 0; i < 9; i++) b.span("blackMetal", kx - 1.45 + i * 0.2, 0.95, kz - 0.25, kx - 1.42 + i * 0.2, 0.96, kz + 0.25);
  b.span("steel", kx - 1.55, 0.95, kz - 0.3, kx + 0.35, 1.45, kz - 0.27);
  b.span("steel", kx + 1.5, 0.89, kz - 0.2, kx + 2.3, 0.92, kz + 0.2);
  b.beam("chrome", new THREE.Vector3(kx + 1.9, 0.92, kz - 0.28), new THREE.Vector3(kx + 1.9, 1.2, kz - 0.28), 0.012);
  b.beam("chrome", new THREE.Vector3(kx + 1.9, 1.2, kz - 0.28), new THREE.Vector3(kx + 1.9, 1.2, kz - 0.1), 0.012);
  for (let i = 0; i < 4; i++) b.span("matte", kx - 3.9 + i * 0.7, 0.1, kz + 0.351, kx - 3.25 + i * 0.7, 0.8, kz + 0.355, { tint: 0x6f6b65 });
  ctx.block(0, kx - 4, kz - 0.4, kx + 4, kz + 0.4);
  for (const [x, z] of [[-26, -20.5], [26, -20.5], [-8.2, -20.5], [8.2, -20.5]]) {
    b.rbox("concrete", x, 0.45, z, 1.5, 0.9, 1.5, 0.02, { tint: 0xcfcac1 });
    olive(b, x, 0.88, z, 2.6, Math.round(x * 13 + 70));
    ctx.block(0, x - 0.75, z - 0.75, x + 0.75, z + 0.75);
  }
}

function buildParterre(ctx: VillaContext, rng: () => number): void {
  const b = ctx.b;
  const cx = -55, cz = -1;
  ring(b, "gravel", cx, cz, 0, 7.6, 0, 0.025, { tint: 0xe2ddd2 });
  b.span("gravel", ORANGERY.minX - 0.1, 0, cz - 1.3, cx + 7, 0.025, cz + 1.3, { tint: 0xe2ddd2 });
  // Fountain: a round basin with a two-tier bowl.
  ring(b, "travertine", cx, cz, 2.1, 2.45, 0, 0.55);
  ring(b, "travertine", cx, cz, 0, 2.1, 0, 0.1);
  ring(b, water(), cx, cz, 0, 2.1, 0.42, 0.44, { tint: 0x5ea6b0 });
  b.lathe("travertine", [[0, 0], [0.32, 0], [0.24, 0.5], [0.18, 0.9], [0.9, 1.05], [1.0, 1.15], [0.95, 1.2], [0.2, 1.12], [0.14, 1.5], [0.5, 1.62], [0.55, 1.7], [0.1, 1.68], [0.08, 2.05], [0.13, 2.12], [0, 2.18]], cx, 0, cz, { segments: 40 });
  ring(b, water(), cx, cz, 0, 0.92, 1.12, 1.14, { tint: 0x5ea6b0 });
  ring(b, water(), cx, cz, 0, 0.5, 1.64, 1.66, { tint: 0x5ea6b0 });
  ctx.blockRound(0, cx, cz, 2.45);
  // Four beds edged in box with lavender inside and a cone at each outer corner.
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x0 = cx + sx * 3.2, x1 = cx + sx * 6.6, z0 = cz + sz * 1.9, z1 = cz + sz * 6.2;
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minZ = Math.min(z0, z1), maxZ = Math.max(z0, z1);
    hedgeRow(b, minX, minZ, maxX, minZ + 0.35, 0.45);
    hedgeRow(b, minX, maxZ - 0.35, maxX, maxZ, 0.45);
    hedgeRow(b, minX, minZ + 0.35, minX + 0.35, maxZ - 0.35, 0.45);
    hedgeRow(b, maxX - 0.35, minZ + 0.35, maxX, maxZ - 0.35, 0.45);
    b.span("soil", minX + 0.35, 0, minZ + 0.35, maxX - 0.35, 0.05, maxZ - 0.35);
    for (let lx = minX + 0.65; lx < maxX - 0.4; lx += 0.55) for (let lz = minZ + 0.65; lz < maxZ - 0.4; lz += 0.55) {
      lavender(b, lx + (rng() - 0.5) * 0.1, lz + (rng() - 0.5) * 0.1, rng);
    }
    topiary(b, "cone", sx > 0 ? maxX - 0.4 : minX + 0.4, 0, sz > 0 ? maxZ - 0.4 : minZ + 0.4, 0.75, 1.9);
    ctx.block(0, minX, minZ, maxX, maxZ);
  }
  for (const [bx, bz, ry] of [[cx, cz - 6.9, 0], [cx, cz + 6.9, Math.PI]] as const) {
    b.at(bx, 0, bz, ry, () => {
      b.span("travertine", -1, 0, -0.22, -0.8, 0.42, 0.22);
      b.span("travertine", 0.8, 0, -0.22, 1, 0.42, 0.22);
      for (let i = 0; i < 6; i++) b.span("oak", -1.05, 0.42, -0.24 + i * 0.08, 1.05, 0.47, -0.18 + i * 0.08);
    });
    ctx.block(0, bx - 1.05, bz - 0.3, bx + 1.05, bz + 0.3);
  }
}

function lavender(b: Builder, x: number, z: number, rng: () => number): void {
  b.sphere("leaves", x, 0.12, z, 0.17, { sy: 0.7, segments: 8, tint: 0x7e8f6d });
  for (let i = 0; i < 7; i++) {
    const a = rng() * Math.PI * 2, lean = rng() * 0.12, h = 0.38 + rng() * 0.18;
    const top = new THREE.Vector3(x + Math.cos(a) * lean, h, z + Math.sin(a) * lean);
    b.beam("leaves", new THREE.Vector3(x, 0.1, z), top, 0.005, { segments: 3, tint: 0x8a9a74 });
    b.sphere("paint", top.x, top.y, top.z, 0.02, { sy: 2.8, segments: 4, tint: 0x7d5fb0 });
  }
}

function buildPlanting(ctx: VillaContext, rng: () => number): void {
  const b = ctx.b;
  // Birch groves frame the house without hiding it.
  const groves: [number, number, number][] = [
    [-24, 30, 3], [-31, 39, 2], [-15, 41, 1], [24, 33, 3], [31, 40, 2], [16, 42, 1],
    [-50, 30, 3], [-58, 19, 2], [58, 33, 2], [-58, -18, 3], [-38, -19, 2], [40, -18, 3], [57, -15, 2], [58, 4, 1],
  ];
  for (const [x, z, stems] of groves) {
    birch(b, x, z, 10 + rng() * 3, Math.round(x * 31 + z * 7 + 1000), stems);
    ctx.block(0, x - 0.5, z - 0.5, x + 0.5, z + 0.5);
    for (let i = 0; i < 5; i++) {
      const a = rng() * Math.PI * 2, r = 1 + rng() * 1.6;
      grassTuft(b, x + Math.cos(a) * r, 0, z + Math.sin(a) * r, 0.7 + rng() * 0.4, Math.round(rng() * 1e5));
    }
  }
  hedgeRow(b, LOT.minX + 0.6, LOT.maxZ - 1.7, -6.2, LOT.maxZ - 0.5, 1.4);
  hedgeRow(b, 6.2, LOT.maxZ - 1.7, LOT.maxX - 0.6, LOT.maxZ - 0.5, 1.4);
  ctx.block(0, LOT.minX + 0.6, LOT.maxZ - 1.7, -6.2, LOT.maxZ - 0.5);
  ctx.block(0, 6.2, LOT.maxZ - 1.7, LOT.maxX - 0.6, LOT.maxZ - 0.5);
  // Ornamental grass drifts along the house front.
  for (let x = -27; x < 27; x += 1.1) {
    if (Math.abs(x) < 10) continue;
    grassTuft(b, x + (rng() - 0.5) * 0.3, 0, 16.2 + rng() * 0.6, 0.8 + rng() * 0.3, Math.round(x * 100 + 5000));
  }
  ctx.block(0, -27.5, 15.6, -10, 17.1);
  ctx.block(0, 10, 15.6, 27.5, 17.1);
}
