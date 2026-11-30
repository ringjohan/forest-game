import * as THREE from "three";
import { random } from "./mansion-kit";
import type { Builder } from "./mansion-kit";
import { CEILING0, CEILING1, FLOOR1, PAVILION_ROOF, ROOF, ROOMS, SPA_POOL } from "./mansion-layout";
import type { Level } from "./mansion-layout";
import type { VillaContext } from "./mansion";
import { zoneOf } from "./mansion-shell";
import {
  arcLamp, armchair, barStool, bathtub, bed, billiardTable, bookcase, chandelier, coffeeTable, desk, diningChair,
  diningTable, fireplace, globePendant, grandPiano, linearPendant, loungeChair, lounger, nightstand,
  officeChair, outdoorSofa, pictureLight, recliner, rug, shower, sideTable, sofa, tableLamp, television, toilet,
  vanity, wineWall,
} from "./mansion-furniture";
import { clad, painting, rugCell, rugs, sculpture, slatWall } from "./mansion-decor";
import { citrus, fiddleLeaf, monstera, olive, palm, planter } from "./mansion-plants";
import { water } from "./mansion-grounds";

/** Furniture, art and lamps for every room of Villa Granås. */
export function furnishRooms(ctx: VillaContext): void {
  hall(ctx);
  gallery(ctx);
  ballroom(ctx);
  library(ctx);
  kitchen(ctx);
  wineRoom(ctx);
  dining(ctx);
  salon(ctx);
  billiard(ctx);
  office(ctx);
  spa(ctx);
  orangery(ctx);
  landing(ctx);
  guestRoom(ctx, -1);
  guestRoom(ctx, 1);
  cinema(ctx);
  master(ctx);
  bathroom(ctx);
  ceilings(ctx);
}

const Y1 = FLOOR1;

/** Puts the builder in the zone of a room. */
function enter(ctx: VillaContext, level: Level, x: number, id = ""): Builder {
  ctx.b.zone = zoneOf(level, x, id);
  return ctx.b;
}

/** Block a centred rectangle on a level. */
function blockAt(ctx: VillaContext, level: Level, x: number, z: number, hw: number, hd: number): void {
  ctx.obstacles.push({ level, rect: { minX: x - hw, maxX: x + hw, minZ: z - hd, maxZ: z + hd } });
}

function hall(ctx: VillaContext): void {
  const b = enter(ctx, 0, 0);
  // An olive tree where the treads are high enough, and a monstera lower down beneath the floating stair.
  olive(b, -6.9, 0.44, 5.75, 2.0, 501);
  monstera(b, -6.9, 0.44, 8.3, 1.0, 502);
  // Round centre table with an arrangement of flowering branches under the chandelier.
  const cx = 1.2, cz = 8.8;
  b.cyl("bronze", cx, 0.37, cz, 0.42, 0.74, { top: 0.36, segments: 48 });
  b.cyl("travertine", cx, 0.76, cz, 0.95, 0.05, { segments: 64 });
  b.lathe("ceramic", [[0, 0], [0.12, 0], [0.2, 0.15], [0.21, 0.32], [0.13, 0.48], [0.1, 0.56], [0, 0.56]], cx, 0.785, cz, { segments: 32, tint: 0x2c3538 });
  const rng = random(17);
  for (let i = 0; i < 14; i++) {
    const a = rng() * Math.PI * 2, lean = 0.25 + rng() * 0.45, h = 1.0 + rng() * 0.7;
    const top = new THREE.Vector3(cx + Math.cos(a) * lean, 1.3 + h, cz + Math.sin(a) * lean);
    b.beam("bark", new THREE.Vector3(cx, 1.3, cz), top, 0.008, { segments: 5 });
    for (let k = 0; k < 7; k++) {
      const p = new THREE.Vector3(cx, 1.3, cz).lerp(top, 0.45 + k * 0.08);
      b.sphere("linen", p.x + (rng() - 0.5) * 0.12, p.y, p.z + (rng() - 0.5) * 0.12, 0.03 + rng() * 0.02, { segments: 8, tint: 0xfaf2ee });
    }
  }
  ctx.blockRound(0, cx, cz, 0.98);
  rug(b, rugs(), cx, 0, cz, 5.6, 4.2, 0, rugCell(3));
  chandelier(b, cx, ROOF + 0.3, cz, { drop: 3.2, r: 1.15, tiers: 4, seed: 3 });
  ctx.lamp(0, cx, 4.2, cz, 30, 15);
  // A console and a large painting on the east wall, a second work above the stair.
  b.at(7.6, 0, 5.3, -Math.PI / 2, () => {
    b.rbox("marbleBlack", 0, 0.82, 0, 2.6, 0.05, 0.45, 0.01);
    for (const s of [-1, 1]) b.rbox("bronze", s * 1.15, 0.4, 0, 0.06, 0.8, 0.4, 0.01);
    tableLamp(b, -0.9, 0.845, -0.05, 0.75);
    b.lathe("ceramic", [[0, 0], [0.09, 0], [0.12, 0.12], [0.07, 0.3], [0.04, 0.34], [0, 0.34]], 0.6, 0.845, 0, { segments: 28, tint: 0xc8b9a0 });
    b.rbox("matte", 0.1, 0.87, 0.02, 0.32, 0.05, 0.24, 0.004, { tint: 0x253038 });
  });
  blockAt(ctx, 0, 7.6, 5.3, 0.3, 1.35);
  painting(b, 7.89, 2.6, 5.3, -Math.PI / 2, 2.4, 1.7, 5, "float");
  pictureLight(b, 7.85, 3.55, 5.3, -Math.PI / 2, 1.2);
  painting(b, 7.89, 2.3, 12.9, -Math.PI / 2, 1.3, 1.7, 15, "float");
  painting(b, -7.89, 5.9, 8.4, Math.PI / 2, 3.4, 2.1, 12, "float");
  // A pair of chairs by the window with a small table.
  armchair(b, 5.0, 0, 13.4, Math.PI - 0.5, { tint: 0xd7cfc1, legs: "brass" });
  armchair(b, 6.8, 0, 12.0, -Math.PI / 2 - 0.4, { tint: 0xd7cfc1, legs: "brass" });
  sideTable(b, 6.4, 0, 13.6);
  blockAt(ctx, 0, 5.9, 12.8, 1.5, 1.0);
  fiddleLeaf(b, -4.6, planter(b, "cylinder", -4.6, 0, 13.6, 0.32, 0.55, "concrete", 0xcfc9bf), 13.6, 1.9, 77);
  blockAt(ctx, 0, -4.6, 13.6, 0.35, 0.35);
}

function gallery(ctx: VillaContext): void {
  const segments: [number, number, number, number][] = [
    // [x, z, ry, art] on the north and south walls between doors.
    [-25.8, -2.39, 0, 0], [-16.8, -2.39, 0, 1], [-4.3, -2.39, 0, 2], [8.8, -2.39, 0, 3], [18.9, -2.39, 0, 4], [26.1, -2.39, 0, 6],
    [-24.3, 2.39, Math.PI, 7], [-12.0, 2.39, Math.PI, 8], [12.0, 2.39, Math.PI, 9], [23.6, 2.39, Math.PI, 10],
  ];
  const widths = [1.6, 3.2, 2.4, 3.0, 3.0, 1.3, 2.6, 3.0, 3.0, 2.6];
  segments.forEach(([x, z, ry, art], i) => {
    const b = enter(ctx, 0, x);
    const w = widths[i], h = Math.min(1.9, w * 0.72);
    painting(b, x, 1.75, z, ry, w, h, art, i % 3 === 0 ? "gold" : "float");
    pictureLight(b, x, 1.75 + h / 2 + 0.22, z, ry, Math.min(1.2, w * 0.5));
  });
  for (const [x, z, kind] of [[-26.6, -1.7, 0], [-26.6, 1.7, 1], [26.6, -1.7, 2], [26.6, 1.7, 3], [-21, 0, 2], [21, 0, 0]] as const) {
    const b = enter(ctx, 0, x);
    sculpture(b, kind, x, 0, z);
    blockAt(ctx, 0, x, z, 0.25, 0.25);
  }
  // Long leather benches for looking at the art.
  for (const x of [-13.5, 13.5]) {
    const b = enter(ctx, 0, x);
    b.rbox("walnut", x, 0.2, 0, 2.4, 0.4, 0.55, 0.01, { turn: true });
    b.rbox("leather", x, 0.44, 0, 2.3, 0.08, 0.5, 0.03, { tint: 0x2a1f18 });
    blockAt(ctx, 0, x, 0, 1.2, 0.28);
  }
  for (const x of [-20, -8, 8, 20]) ctx.lamp(0, x, 3.2, 0, 8, 10, 0xfff0dc);
}

function ballroom(ctx: VillaContext): void {
  const b = enter(ctx, 0, -18);
  // Mirrored north wall between gilded pilasters.
  for (let x = -27.3; x < -8.4; x += 1.9) {
    if (x > -20.1 && x < -15.9) continue;
    b.span("gold", x - 0.06, 0.3, 2.6, x + 0.06, 6.2, 2.68);
    if (x + 1.9 < -8.2 && !(x + 1.9 > -20.1 && x < -15.9)) {
      b.span("mirror", x + 0.08, 0.5, 2.6, x + 1.82, 6.0, 2.62);
      b.span("gold", x + 0.06, 0.45, 2.6, x + 1.84, 0.5, 2.66);
      b.span("gold", x + 0.06, 6.0, 2.6, x + 1.84, 6.05, 2.66);
    }
  }
  b.span("gold", -27.65, 6.3, 2.6, -8.1, 6.4, 2.72);
  for (const [x, i] of [[-22.6, 0], [-17.9, 1], [-13.2, 2]] as const) {
    chandelier(b, x, CEILING1, 8.6, { drop: 2.0, r: 1.0, tiers: 3, seed: 20 + i });
    ctx.lamp(0, x, 5.0, 8.6, 18, 14);
  }
  grandPiano(b, -23.8, 0, 11.7, Math.PI + 0.45);
  blockAt(ctx, 0, -23.8, 11.4, 1.3, 1.4);
  // Gilded chairs along the walls.
  for (let z = 3.6; z < 8.4; z += 0.85) diningChair(b, -27.2, 0, z, Math.PI / 2, { tint: 0x93a7b5, legs: "gold" });
  blockAt(ctx, 0, -27.25, 6.0, 0.35, 2.6);
  for (let z = 3.6; z < 11.4; z += 0.85) diningChair(b, -8.55, 0, z, -Math.PI / 2, { tint: 0x93a7b5, legs: "gold" });
  blockAt(ctx, 0, -8.5, 7.5, 0.35, 4.3);
  painting(b, -8.11, 4.4, 7.3, -Math.PI / 2, 4.2, 2.6, 13, "gold");
  // A champagne table with a bucket and glasses.
  b.at(-11.5, 0, 3.4, 0, () => {
    b.rbox("marble", 0, 0.95, 0, 2.2, 0.05, 0.6, 0.01);
    for (const s of [-1, 1]) b.rbox("gold", s * 0.95, 0.47, 0, 0.06, 0.94, 0.5, 0.01);
    b.cyl("steel", -0.5, 1.1, 0, 0.12, 0.26, { top: 0.14, segments: 24 });
    b.beam("bottle", new THREE.Vector3(-0.5, 1.05, 0), new THREE.Vector3(-0.45, 1.42, 0.04), 0.035, { segments: 10 });
    for (let i = 0; i < 8; i++) {
      const gx = -0.1 + (i % 4) * 0.16, gz = -0.1 + Math.floor(i / 4) * 0.18;
      b.lathe("glass", [[0, 0], [0.035, 0], [0.004, 0.01], [0.004, 0.11], [0.022, 0.15], [0.026, 0.25], [0, 0.24]], gx, 0.975, gz, { segments: 14 });
    }
  });
  blockAt(ctx, 0, -11.5, 3.4, 1.15, 0.35);
}

function library(ctx: VillaContext): void {
  const b = enter(ctx, 0, 18);
  // Below the gallery: bookcases along the north and east walls.
  bookcase(b, 12.25, 0, 2.79, 0, 8.3, 3.5, 11, { lit: true });
  bookcase(b, 23.6, 0, 2.79, 0, 8.1, 3.5, 12, { lit: true });
  bookcase(b, 27.46, 0, 9.0, -Math.PI / 2, 10.6, 3.5, 13, { lit: true });
  blockAt(ctx, 0, 12.25, 2.79, 4.15, 0.2);
  blockAt(ctx, 0, 23.6, 2.79, 4.05, 0.2);
  blockAt(ctx, 0, 27.46, 9.0, 0.2, 5.3);
  // Double-height cases between the tall slot windows, with a rolling ladder.
  for (const x of [12, 16, 20, 24]) {
    bookcase(b, x, 0, 14.46, Math.PI, 2.5, 7.2, 30 + x, { shelf: 0.42 });
    blockAt(ctx, 0, x, 14.46, 1.25, 0.2);
  }
  b.span("brass", 10.6, 6.3, 14.2, 25.4, 6.33, 14.23);
  b.at(16.9, 0, 14.0, 0, () => {
    for (const s of [-1, 1]) b.beam("oak", new THREE.Vector3(s * 0.22, 0.02, -0.35), new THREE.Vector3(s * 0.22, 6.3, 0.2), 0.022, { square: true });
    for (let i = 1; i < 21; i++) {
      const t = i / 21;
      b.span("oak", -0.22, t * 6.28 - 0.015, -0.35 + t * 0.55 - 0.02, 0.22, t * 6.28 + 0.015, -0.35 + t * 0.55 + 0.03);
    }
    b.cyl("brass", 0, 6.3, 0.22, 0.025, 0.5, { rz: Math.PI / 2, segments: 10 });
  });
  blockAt(ctx, 0, 16.9, 13.8, 0.3, 0.4);
  // Reading lounge: two leather sofas facing across a low table on an old rug.
  rug(b, rugs(), 16.8, 0, 9.2, 6.4, 4.4, 0, rugCell(0));
  for (const s of [-1, 1]) {
    sofa(b, 16.8, 0, 9.2 + s * 1.55, s > 0 ? Math.PI : 0, { w: 2.6, fabric: "leather", tint: 0x4a2c1c, pillows: [0x6f5a3c], legs: "walnut" });
    blockAt(ctx, 0, 16.8, 9.2 + s * 1.6, 1.3, 0.5);
  }
  coffeeTable(b, 16.8, 0, 9.2, 0, { w: 1.6, d: 0.8, top: "walnut" });
  blockAt(ctx, 0, 16.8, 9.2, 0.8, 0.4);
  loungeChair(b, 13.0, 0, 9.4, Math.PI / 2 - 0.3);
  blockAt(ctx, 0, 13.4, 9.4, 0.6, 0.8);
  arcLamp(b, 11.9, 0, 10.6, Math.PI / 2 - 0.3);
  // A long reading table with green-shaded lamps.
  b.at(23.2, 0, 9.0, 0, () => {
    b.rbox("walnut", 0, 0.75, 0, 1.2, 0.06, 3.2, 0.01, { turn: true });
    for (const lx of [-0.48, 0.48]) for (const lz of [-1.45, 1.45]) b.rbox("walnut", lx, 0.37, lz, 0.08, 0.72, 0.08, 0.01);
    for (const lz of [-0.8, 0.8]) {
      b.cyl("brass", 0, 0.79, lz, 0.07, 0.02, { segments: 20 });
      b.beam("brass", new THREE.Vector3(0, 0.79, lz), new THREE.Vector3(0, 1.15, lz), 0.01);
      b.cyl("paint", 0, 1.18, lz, 0.09, 0.32, { rz: Math.PI / 2, segments: 18, sz: 0.6, tint: 0x1f5a3a, top: 0.07 });
      b.cyl("light", 0, 1.14, lz, 0.03, 0.26, { rz: Math.PI / 2, segments: 10 });
    }
    for (const s of [-1, 1]) for (const lz of [-0.9, 0.9]) diningChair(b, s * 0.85, 0, lz, s > 0 ? -Math.PI / 2 : Math.PI / 2, { tint: 0x3f2a1d, fabric: "leather" });
    b.rbox("matte", 0.1, 0.8, 0.2, 0.34, 0.06, 0.26, 0.005, { tint: 0x7b2f2a, ry: 0.3 });
  });
  blockAt(ctx, 0, 23.2, 9.0, 1.2, 1.7);
  // A globe on a stand.
  b.sphere("paint", 20.5, 1.05, 12.8, 0.32, { segments: 28, tint: 0xbfa77d });
  b.tube("brass", Array.from({ length: 25 }, (_, i) => new THREE.Vector3(20.5 + Math.cos(i / 24 * Math.PI * 2) * 0.36, 1.05 + Math.sin(i / 24 * Math.PI * 2) * 0.36, 12.8)), 0.012, { closed: true, segments: 48 });
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    b.beam("walnut", new THREE.Vector3(20.5, 0.7, 12.8), new THREE.Vector3(20.5 + Math.cos(a) * 0.3, 0, 12.8 + Math.sin(a) * 0.3), 0.02);
  }
  blockAt(ctx, 0, 20.5, 12.8, 0.4, 0.4);
  // A ring chandelier in brass over the lounge.
  b.tube("brass", Array.from({ length: 49 }, (_, i) => new THREE.Vector3(17 + Math.cos(i / 48 * Math.PI * 2) * 1.6, 5.2, 9.2 + Math.sin(i / 48 * Math.PI * 2) * 1.6)), 0.03, { closed: true, segments: 96 });
  b.tube("light", Array.from({ length: 49 }, (_, i) => new THREE.Vector3(17 + Math.cos(i / 48 * Math.PI * 2) * 1.6, 5.16, 9.2 + Math.sin(i / 48 * Math.PI * 2) * 1.6)), 0.012, { closed: true, segments: 96 });
  for (let i = 0; i < 3; i++) {
    const a = i / 3 * Math.PI * 2;
    b.beam("steel", new THREE.Vector3(17 + Math.cos(a) * 1.6, 5.2, 9.2 + Math.sin(a) * 1.6), new THREE.Vector3(17, CEILING1, 9.2), 0.003, { segments: 4 });
  }
  ctx.lamp(0, 17, 4.8, 9.2, 18, 14);
  ctx.lamp(0, 23.2, 2.4, 9, 8, 9);
  // Upstairs on the gallery: more books along the walls.
  const u = enter(ctx, 1, 18);
  bookcase(u, 10.55, Y1, 2.79, 0, 4.9, 3.2, 41, {});
  bookcase(u, 21.3, Y1, 2.79, 0, 12.6, 3.2, 42, {});
  bookcase(u, 27.46, Y1, 9.5, -Math.PI / 2, 10.3, 3.2, 43, {});
  blockAt(ctx, 1, 10.55, 2.79, 2.45, 0.2);
  blockAt(ctx, 1, 21.3, 2.79, 6.3, 0.2);
  blockAt(ctx, 1, 27.46, 9.5, 0.2, 5.15);
  ctx.lamp(1, 20, Y1 + 2.6, 3.4, 6, 8);
}

function kitchen(ctx: VillaContext): void {
  const b = enter(ctx, 0, -23);
  const lacquer = { tint: 0xe9e4dc };
  // Tall wall of handleless cabinets with integrated ovens and a fridge.
  b.at(-27.34, 0, -6.45, Math.PI / 2, () => {
    const w = 7.7;
    b.span("lacquer", -w / 2, 0, -0.3, w / 2, 2.9, 0.3, lacquer);
    for (let i = 0; i <= 10; i++) b.span("matte", -w / 2 + i * w / 10 - 0.004, 0.08, 0.3, -w / 2 + i * w / 10 + 0.004, 2.88, 0.302, { tint: 0x2b2926 });
    b.span("matte", -w / 2, 0, 0.27, w / 2, 0.08, 0.3, { tint: 0x1d1c1b });
    // Ovens in a steel and glass column.
    for (const y of [0.9, 1.55]) {
      b.span("steel", -1.15, y, 0.3, -0.39, y + 0.6, 0.32);
      b.span("smokedGlass", -1.08, y + 0.08, 0.32, -0.46, y + 0.5, 0.33);
      b.span("steel", -1.08, y + 0.52, 0.32, -0.46, y + 0.54, 0.36);
    }
    // A coffee niche lit from above.
    b.span("walnut", 0.4, 0.95, 0.0, 1.9, 1.75, 0.3);
    b.span("light", 0.42, 1.73, 0.15, 1.88, 1.745, 0.28);
    b.rbox("steel", 0.85, 1.15, 0.12, 0.32, 0.4, 0.3, 0.02);
    b.span("marble", 0.4, 0.93, 0.0, 1.9, 0.96, 0.3);
    for (let i = 0; i < 3; i++) b.lathe("ceramic", [[0, 0], [0.035, 0], [0.045, 0.08], [0, 0.07]], 1.35 + i * 0.12, 0.96, 0.15, { segments: 16 });
  });
  blockAt(ctx, 0, -27.34, -6.45, 0.32, 3.85);
  // Sink run under the window.
  b.at(-27.34, 0, -12.45, Math.PI / 2, () => {
    b.span("lacquer", -1.95, 0.08, -0.3, 1.95, 0.88, 0.3, lacquer);
    b.span("matte", -1.95, 0, -0.28, 1.95, 0.08, 0.28, { tint: 0x1d1c1b });
    b.span("marble", -2.0, 0.88, -0.32, 2.0, 0.9, 0.32);
    b.span("steel", -0.45, 0.72, -0.2, 0.45, 0.885, 0.2);
    b.beam("chrome", new THREE.Vector3(0, 0.9, -0.26), new THREE.Vector3(0, 1.32, -0.26), 0.016, { segments: 12 });
    b.tube("chrome", [new THREE.Vector3(0, 1.32, -0.26), new THREE.Vector3(0, 1.4, -0.15), new THREE.Vector3(0, 1.3, -0.04)], 0.014, { segments: 10 });
    for (let i = 0; i < 6; i++) b.span("matte", -1.95 + i * 0.65 - 0.003, 0.12, 0.3, -1.95 + i * 0.65 + 0.003, 0.84, 0.302, { tint: 0x2b2926 });
    b.lathe("ceramic", [[0, 0], [0.06, 0], [0.09, 0.12], [0.05, 0.25], [0, 0.25]], 1.2, 0.9, 0.05, { segments: 20, tint: 0x5b6a5e });
    b.beam("leaves", new THREE.Vector3(1.2, 1.1, 0.05), new THREE.Vector3(1.25, 1.5, 0.02), 0.006, { tint: 0x6c8a46 });
  });
  blockAt(ctx, 0, -27.34, -12.45, 0.32, 2.0);
  // South wall: base units and open oak shelves with ceramics.
  for (const [x0, x1] of [[-27.65, -24.15], [-21.85, -18.1]] as const) {
    const cx = (x0 + x1) / 2, w = x1 - x0;
    b.span("lacquer", x0, 0.08, -2.9, x1, 0.88, -2.6, lacquer);
    b.span("marble", x0, 0.88, -2.95, x1, 0.9, -2.6);
    for (const y of [1.55, 2.1]) {
      b.span("oak", x0 + 0.1, y, -2.85, x1 - 0.1, y + 0.04, -2.6);
      const rng = random(Math.round(x0 * y * 10));
      for (let x = x0 + 0.3; x < x1 - 0.3; x += 0.28 + rng() * 0.2) {
        if (rng() < 0.5) b.lathe("ceramic", [[0, 0], [0.09, 0], [0.11, 0.06], [0, 0.05]], x, y + 0.04, -2.72, { segments: 20, tint: rng() < 0.5 ? 0xe8e2d6 : 0x9a8f80 });
        else b.cyl("ceramic", x, y + 0.14, -2.72, 0.05, 0.2, { segments: 16, tint: 0xd8d0c2 });
      }
    }
    blockAt(ctx, 0, cx, -2.75, w / 2, 0.2);
  }
  // Island: a marble waterfall slab with a flush cooktop and stools.
  const ix = -22.7, iz = -8.4;
  b.span("lacquer", ix - 0.6, 0.08, iz - 2.05, ix + 0.6, 0.88, iz + 2.05, { tint: 0x2f3437 });
  b.span("marble", ix - 0.7, 0.88, iz - 2.2, ix + 0.7, 0.94, iz + 2.2);
  for (const s of [-1, 1]) b.span("marble", ix - 0.7, 0, iz + s * 2.2 - 0.03, ix + 0.7, 0.88, iz + s * 2.2 + 0.03);
  b.span("screen", ix - 0.35, 0.941, iz - 1.6, ix + 0.25, 0.943, iz - 0.6);
  for (const [dz, r] of [[-1.35, 0.1], [-0.85, 0.12], [-1.1, 0.07]] as const) b.cyl("steel", ix - 0.05, 0.944, iz + dz, r, 0.002, { segments: 24, open: true });
  for (let i = 0; i < 4; i++) barStool(b, ix + 1.15, 0, iz - 0.3 + i * 0.62, -Math.PI / 2);
  b.lathe("ceramic", [[0, 0], [0.16, 0], [0.22, 0.06], [0.23, 0.09], [0, 0.08]], ix, 0.94, iz + 1.3, { segments: 28, tint: 0x3a3632 });
  for (let i = 0; i < 5; i++) b.sphere("paint", ix + (i % 3 - 1) * 0.07, 1.0, iz + 1.3 + (i > 2 ? 0.06 : -0.04), 0.04, { segments: 10, tint: i % 2 ? 0xd9a43a : 0x8fb04a });
  blockAt(ctx, 0, ix + 0.2, iz, 1.3, 2.25);
  linearPendant(b, ix, CEILING0, iz, 0, 3.6, 1.0);
  // Extractor hood hanging over the cooktop.
  b.rbox("steel", ix - 0.05, 2.75, iz - 1.1, 0.9, 0.25, 1.2, 0.02);
  b.beam("steel", new THREE.Vector3(ix - 0.05, 2.87, iz - 1.1), new THREE.Vector3(ix - 0.05, CEILING0, iz - 1.1), 0.08, { segments: 16 });
  ctx.lamp(0, ix, 2.6, iz, 12, 10);
  // Breakfast table by the glass.
  b.cyl("bronze", -21.0, 0.36, -12.8, 0.22, 0.72, { top: 0.12, segments: 24 });
  b.cyl("oak", -21.0, 0.745, -12.8, 0.65, 0.04, { segments: 48 });
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2 + Math.PI / 4;
    diningChair(b, -21.0 + Math.sin(a) * 0.9, 0, -12.8 + Math.cos(a) * 0.9, a + Math.PI, { tint: 0xb9ad98, fabric: "linen", legs: "oak" });
  }
  globePendant(b, -21.0, CEILING0, -12.8, 1.4, 0.2);
  blockAt(ctx, 0, -21.0, -12.8, 1.2, 1.2);
  ctx.lamp(0, -21.0, 2.3, -12.8, 6, 7);
}

function wineRoom(ctx: VillaContext): void {
  const b = enter(ctx, 0, -16, "wine");
  wineWall(b, -16, 0, -14.32, 0, 3.8, CEILING0 - 0.05, 9);
  wineWall(b, -16, 0, -2.88, Math.PI, 3.8, CEILING0 - 0.05, 10);
  blockAt(ctx, 0, -16, -14.45, 1.9, 0.3);
  blockAt(ctx, 0, -16, -2.8, 1.9, 0.3);
  // Oak barrels and a tasting table with a decanter.
  for (const z of [-12.6, -11.5]) {
    b.lathe("oak", [[0, 0], [0.28, 0], [0.33, 0.25], [0.34, 0.45], [0.33, 0.65], [0.28, 0.9], [0, 0.9]], -17.3, 0, z, { segments: 24, tint: 0x8a6440 });
    for (const y of [0.08, 0.3, 0.6, 0.82]) b.cyl("blackMetal", -17.3, y, z, 0.29 + (y > 0.2 && y < 0.7 ? 0.045 : 0), 0.03, { segments: 24, open: true });
  }
  blockAt(ctx, 0, -17.3, -12.05, 0.4, 0.95);
  b.at(-16, 0, -5.2, 0, () => {
    b.rbox("marbleBlack", 0, 1.02, 0, 0.9, 0.06, 1.8, 0.01);
    b.rbox("bronze", 0, 0.5, 0, 0.3, 1.0, 1.4, 0.01);
    b.lathe("glass", [[0, 0], [0.1, 0], [0.14, 0.05], [0.1, 0.12], [0.03, 0.22], [0.035, 0.34], [0, 0.34]], 0, 1.05, 0.3, { segments: 24 });
    b.lathe("bottle", [[0, 0], [0.09, 0], [0.13, 0.04], [0.08, 0.09], [0, 0.09]], 0, 1.055, 0.3, { segments: 24, tint: 0x4a0c14 });
    for (let i = 0; i < 4; i++) b.lathe("glass", [[0, 0], [0.04, 0], [0.004, 0.012], [0.004, 0.12], [0.045, 0.17], [0.05, 0.24], [0, 0.22]], (i % 2 - 0.5) * 0.4, 1.05, -0.4 + Math.floor(i / 2) * 0.35, { segments: 14 });
    for (const lz of [-0.6, 0.6]) for (const s of [-1, 1]) barStool(b, s * 0.75, 0, lz, s > 0 ? -Math.PI / 2 : Math.PI / 2, 0x4a3324);
  });
  blockAt(ctx, 0, -16, -5.2, 1.1, 1.0);
  // A low climate-controlled cabinet along the glass wall opposite the barrels, with bottles on top for tasting.
  const rngW = random(31);
  for (const [x, z0, z1] of [[-14.38, -14.0, -9.6]] as const) {
    b.at(x, 0, (z0 + z1) / 2, -Math.PI / 2, () => {
      const half = (z1 - z0) / 2;
      b.rbox("walnut", 0, 0.45, 0, half * 2, 0.9, 0.5, 0.01);
      b.span("smokedGlass", -half + 0.06, 0.08, 0.251, half - 0.06, 0.84, 0.256);
      b.span("light", -half + 0.08, 0.82, 0.2, half - 0.08, 0.83, 0.24, { tint: new THREE.Color(0.5, 0.3, 0.14) });
      b.rbox("marbleBlack", 0, 0.92, 0.02, half * 2 + 0.04, 0.04, 0.56, 0.006);
      for (let i = 0; i < Math.floor(half * 2 / 0.6); i++) {
        if (rngW() < 0.35) continue;
        const bx = -half + 0.3 + i * 0.6;
        b.lathe("bottle", [[0, 0], [0.038, 0], [0.038, 0.2], [0.014, 0.27], [0.014, 0.33], [0, 0.33]], bx, 0.94, 0.05, { segments: 12, tint: rngW() < 0.5 ? 0x4a0c14 : 0x1c2a1a });
      }
    });
    blockAt(ctx, 0, x, (z0 + z1) / 2, 0.28, (z1 - z0) / 2);
  }
  ctx.lamp(0, -16, 3.0, -8.4, 7, 9, 0xffcf9a);
}

function dining(ctx: VillaContext): void {
  const b = enter(ctx, 0, -9.5);
  const cx = -9.5, cz = -8.6;
  rug(b, rugs(), cx, 0, cz, 4.0, 7.2, 0, rugCell(1));
  diningTable(b, cx, 0, cz, 0, 5.4, 1.2);
  for (let i = 0; i < 6; i++) {
    const z = cz - 2.2 + i * 0.88;
    diningChair(b, cx - 0.9, 0, z, Math.PI / 2, { tint: 0x7a8a86 });
    diningChair(b, cx + 0.9, 0, z, -Math.PI / 2, { tint: 0x7a8a86 });
  }
  diningChair(b, cx, 0, cz - 3.1, 0, { tint: 0x5a4a3c, fabric: "leather" });
  diningChair(b, cx, 0, cz + 3.1, Math.PI, { tint: 0x5a4a3c, fabric: "leather" });
  blockAt(ctx, 0, cx, cz, 1.15, 3.35);
  // Place settings and candles down the table.
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
    const z = cz - 2.2 + i * 0.88, x = cx + s * 0.38;
    b.cyl("ceramic", x, 0.775, z, 0.14, 0.012, { segments: 28 });
    b.cyl("ceramic", x, 0.785, z, 0.1, 0.01, { segments: 24, tint: 0xe9e1d0 });
    b.lathe("glass", [[0, 0], [0.035, 0], [0.004, 0.01], [0.004, 0.09], [0.04, 0.13], [0.045, 0.2], [0, 0.19]], x - s * 0.17, 0.77, z - 0.18, { segments: 12 });
    b.span("steel", x - 0.17, 0.772, z - 0.06, x - 0.155, 0.776, z + 0.12);
    b.span("steel", x + 0.155, 0.772, z - 0.06, x + 0.17, 0.776, z + 0.12);
  }
  for (let i = 0; i < 5; i++) {
    const z = cz - 1.8 + i * 0.9;
    b.cyl("brass", cx, 0.79, z, 0.05, 0.03, { segments: 16 });
    b.cyl("ceramic", cx, 0.92, z, 0.012, 0.24 + (i % 2) * 0.06, { segments: 8, tint: 0xf4ecd8 });
    b.sphere("light", cx, 1.06 + (i % 2) * 0.06, z, 0.008, { sy: 2, segments: 6, tint: 0xffa040 });
  }
  for (const dz of [-1.5, 1.5]) {
    chandelier(b, cx, CEILING0, cz + dz, { drop: 1.3, r: 0.55, tiers: 2, seed: 40 + dz });
    ctx.lamp(0, cx, 2.4, cz + dz, 10, 9);
  }
  painting(b, -12.75, 1.9, -2.61, Math.PI, 1.8, 1.3, 9, "gold");
  painting(b, -6.35, 1.9, -2.61, Math.PI, 1.9, 1.3, 1, "gold");
  for (const [x, z] of [[-13.3, -13.9], [-5.8, -13.9]]) {
    monstera(b, x, planter(b, "bowl", x, 0, z, 0.38, 0.45, "ceramic", 0x3a3734), z, 1.1, Math.round(x * 7));
    blockAt(ctx, 0, x, z, 0.45, 0.45);
  }
}

function salon(ctx: VillaContext): void {
  const b = enter(ctx, 0, 2);
  // Fireplace lounge.
  fireplace(b, ctx, 0, 8.65, 0, -6.2, -Math.PI / 2, 3.8, CEILING0, "marbleBlack");
  blockAt(ctx, 0, 8.55, -6.2, 0.5, 1.95);
  painting(b, 8.58, 2.35, -6.2, -Math.PI / 2, 2.0, 1.1, 2, "float");
  rug(b, rugs(), 5.4, 0, -6.2, 4.6, 4.0, 0, rugCell(3));
  sofa(b, 3.1, 0, -6.2, Math.PI / 2, { w: 3.1, tint: 0xddd6ca, pillows: [0x6d7f78, 0xb79d7d] });
  blockAt(ctx, 0, 3.1, -6.2, 0.55, 1.55);
  coffeeTable(b, 5.3, 0, -6.2, Math.PI / 2, { w: 1.5, d: 0.9 });
  blockAt(ctx, 0, 5.3, -6.2, 0.45, 0.75);
  armchair(b, 5.4, 0, -4.05, Math.PI, { tint: 0x8e7f6a, fabric: "velvet", legs: "brass" });
  armchair(b, 5.4, 0, -8.4, 0, { tint: 0x8e7f6a, fabric: "velvet", legs: "brass" });
  blockAt(ctx, 0, 5.4, -4.05, 0.45, 0.45);
  blockAt(ctx, 0, 5.4, -8.4, 0.45, 0.45);
  sideTable(b, 2.9, 0, -4.2);
  tableLamp(b, 2.9, 0.52, -4.2, 0.7);
  blockAt(ctx, 0, 2.9, -4.2, 0.25, 0.25);
  ctx.lamp(0, 5.2, 2.6, -6.2, 10, 9);
  // Window lounge with a chaise, facing the terrace.
  rug(b, rugs(), -2.0, 0, -10.6, 4.4, 3.6, 0, rugCell(1));
  sofa(b, -2.0, 0, -9.4, Math.PI, { w: 2.9, chaise: 1, tint: 0xc9c2b4, pillows: [0x405058] });
  blockAt(ctx, 0, -2.0, -9.6, 1.45, 0.55);
  blockAt(ctx, 0, -3.0, -10.6, 0.45, 0.6);
  coffeeTable(b, -1.7, 0, -11.5, 0, { round: true, w: 1.1, top: "travertine" });
  blockAt(ctx, 0, -1.7, -11.5, 0.55, 0.55);
  loungeChair(b, 0.8, 0, -12.2, Math.PI + 0.6, 0x3d2a1f);
  blockAt(ctx, 0, 0.8, -12.5, 0.6, 0.9);
  arcLamp(b, -3.9, 0, -8.6, Math.PI - 0.2);
  ctx.lamp(0, -1.8, 2.6, -10.6, 8, 8);
  grandPiano(b, 6.5, 0, -12.4, -Math.PI / 2 + 0.5);
  blockAt(ctx, 0, 6.6, -12.4, 1.45, 1.35);
  ctx.lamp(0, 6.5, 2.8, -12.2, 6, 7);
  fiddleLeaf(b, -4.2, planter(b, "cone", -4.2, 0, -3.3, 0.34, 0.6, "concrete", 0xd3cdc2), -3.3, 1.9, 61);
  blockAt(ctx, 0, -4.2, -3.3, 0.38, 0.38);
  painting(b, 2.0, 1.9, -2.61, Math.PI, 2.6, 1.5, 14, "float");
}

function billiard(ctx: VillaContext): void {
  const b = enter(ctx, 0, 14);
  // Dark walnut slats on every solid wall.
  slatWall(b, 18.9, -14.6, 18.9, -2.6, 0, CEILING0, -1, 0);
  slatWall(b, 9.1, -2.6, 12.55, -2.6, 0, CEILING0, 0, -1);
  slatWall(b, 15.45, -2.6, 18.9, -2.6, 0, CEILING0, 0, -1);
  billiardTable(b, 13.4, 0, -8.6, 0);
  blockAt(ctx, 0, 13.4, -8.6, 0.9, 1.55);
  // A rectangular pendant with three shades over the table.
  b.rbox("blackMetal", 13.4, 2.6, -8.6, 0.3, 0.08, 2.2, 0.02);
  for (const dz of [-0.7, 0, 0.7]) {
    b.cyl("brass", 13.4, 2.5, -8.6 + dz, 0.22, 0.18, { top: 0.08, segments: 24, open: true });
    b.cyl("light", 13.4, 2.42, -8.6 + dz, 0.12, 0.01, { segments: 18 });
  }
  for (const s of [-1, 1]) b.beam("steel", new THREE.Vector3(13.4, 2.64, -8.6 + s), new THREE.Vector3(13.4, CEILING0, -8.6 + s), 0.003);
  ctx.lamp(0, 13.4, 2.2, -8.6, 12, 8);
  // Bar along the east wall: back shelves lined with bottles, a counter and stools.
  b.at(18.55, 0, -8.6, -Math.PI / 2, () => {
    b.span("walnut", -2.6, 0, -0.32, 2.6, 0.9, 0.3);
    b.span("mirrorBar", -2.4, 1.0, -0.33, 2.4, 2.6, -0.32);
    for (const y of [1.25, 1.75, 2.25]) {
      b.span("smokedGlass", -2.4, y, -0.33, 2.4, y + 0.02, -0.05);
      const rng = random(Math.round(y * 100));
      for (let x = -2.25; x < 2.3; x += 0.13 + rng() * 0.06) {
        const h = 0.24 + rng() * 0.12;
        b.lathe("bottle", [[0, 0], [0.04, 0], [0.042, h * 0.65], [0.015, h * 0.85], [0.014, h], [0, h]], x, y + 0.02, -0.18, { segments: 12, tint: [0x5b3a1a, 0x22311f, 0x6c5a3a, 0x2a1a12, 0x8a6a3a][Math.floor(rng() * 5)] });
      }
      b.span("light", -2.4, y + 0.42, -0.31, 2.4, y + 0.43, -0.3);
    }
    b.span("marbleBlack", -2.65, 0.9, -0.35, 2.65, 0.94, 0.32);
  });
  b.at(17.0, 0, -8.6, -Math.PI / 2, () => {
    b.span("walnut", -2.2, 0, -0.3, 2.2, 1.05, 0.3);
    b.span("brass", -2.2, 0.15, 0.3, 2.2, 0.17, 0.36);
    b.span("marbleBlack", -2.25, 1.05, -0.35, 2.25, 1.1, 0.35);
    for (let i = 0; i < 4; i++) b.lathe("glass", [[0, 0], [0.04, 0], [0.042, 0.09], [0, 0.085]], -1.2 + i * 0.7, 1.1, 0.05, { segments: 14 });
  });
  for (let i = 0; i < 4; i++) barStool(b, 16.3, 0, -10.0 + i * 0.95, Math.PI / 2, 0x2a1f18);
  blockAt(ctx, 0, 17.8, -8.6, 1.1, 2.65);
  blockAt(ctx, 0, 16.3, -8.6, 0.3, 1.8);
  ctx.lamp(0, 17.4, 2.6, -8.6, 7, 7, 0xffc88a);
  // Leather chesterfield facing the table, a cue rack and a humidor.
  sofa(b, 13.4, 0, -13.5, 0, { w: 2.6, fabric: "leather", tint: 0x5a2a1a, pillows: [0x2f3a2f], legs: "walnut" });
  blockAt(ctx, 0, 13.4, -13.5, 1.3, 0.55);
  b.at(10.4, 0, -2.75, Math.PI, () => {
    b.span("walnut", -0.5, 0.2, 0, 0.5, 1.7, 0.08);
    for (let i = 0; i < 6; i++) b.beam("oak", new THREE.Vector3(-0.4 + i * 0.16, 0.25, -0.06), new THREE.Vector3(-0.4 + i * 0.16, 1.68, -0.06), 0.012, { tint: 0xc49a6c });
  });
  blockAt(ctx, 0, 10.4, -2.85, 0.5, 0.15);
  painting(b, 17.2, 1.9, -2.61, Math.PI, 2.2, 1.2, 10, "gold");
}

function office(ctx: VillaContext): void {
  const b = enter(ctx, 0, 23.4);
  bookcase(b, 27.46, 0, -8.0, -Math.PI / 2, 9.0, 3.5, 70, { lit: true, carcass: "walnut" });
  blockAt(ctx, 0, 27.46, -8.0, 0.2, 4.5);
  rug(b, rugs(), 23.6, 0, -8.0, 4.4, 5.6, Math.PI / 2, rugCell(0));
  desk(b, 24.9, 0, -8.0, Math.PI / 2, 2.4);
  officeChair(b, 25.7, 0, -8.0, -Math.PI / 2);
  blockAt(ctx, 0, 25.2, -8.0, 0.75, 1.25);
  armchair(b, 23.0, 0, -8.6, Math.PI / 2, { tint: 0x5a4632, fabric: "leather", legs: "walnut" });
  armchair(b, 23.0, 0, -7.2, Math.PI / 2, { tint: 0x5a4632, fabric: "leather", legs: "walnut" });
  blockAt(ctx, 0, 23.0, -7.9, 0.45, 1.15);
  loungeChair(b, 21.0, 0, -12.6, Math.PI * 0.75);
  blockAt(ctx, 0, 21.0, -12.7, 0.8, 0.8);
  sideTable(b, 22.2, 0, -13.5);
  b.lathe("ceramic", [[0, 0], [0.05, 0], [0.06, 0.1], [0, 0.1]], 22.2, 0.52, -13.5, { segments: 16, tint: 0x6e5a48 });
  blockAt(ctx, 0, 22.2, -13.5, 0.25, 0.25);
  painting(b, 23.0, 1.9, -2.61, Math.PI, 2.6, 1.6, 11, "oak");
  monstera(b, 20.0, planter(b, "bowl", 20.0, 0, -3.4, 0.38, 0.42, "ceramic", 0xcfc6b6), -3.4, 1.0, 91);
  blockAt(ctx, 0, 20.0, -3.4, 0.45, 0.45);
  ctx.lamp(0, 24.6, 2.6, -8.0, 9, 9);
  ctx.lamp(0, 21.2, 2.5, -12.4, 5, 6);
}

function spa(ctx: VillaContext): void {
  const b = enter(ctx, 0, 40, "spa");
  const ceiling = PAVILION_ROOF - 0.45;
  // Indoor pool under the skylight.
  const p = SPA_POOL;
  b.span("poolTile", p.minX, -1.45, p.minZ, p.maxX, -1.4, p.maxZ);
  for (const [x0, z0, x1, z1] of [[p.minX, p.minZ, p.maxX, p.minZ + 0.05], [p.minX, p.maxZ - 0.05, p.maxX, p.maxZ], [p.minX, p.minZ, p.minX + 0.05, p.maxZ], [p.maxX - 0.05, p.minZ, p.maxX, p.maxZ]]) {
    b.span("poolTile", x0, -1.45, z0, x1, -0.03, z1);
  }
  // Lit turquoise water: the tint lifts the shared dark-teal water colour.
  b.span(water(), p.minX, -0.12, p.minZ, p.maxX, -0.1, p.maxZ, { tint: new THREE.Color(2.1, 2.7, 2.5) });
  for (const [x0, z0, x1, z1] of [[p.minX - 0.3, p.minZ - 0.3, p.maxX + 0.3, p.minZ], [p.minX - 0.3, p.maxZ, p.maxX + 0.3, p.maxZ + 0.3], [p.minX - 0.3, p.minZ, p.minX, p.maxZ], [p.maxX, p.minZ, p.maxX + 0.3, p.maxZ]]) {
    b.span("marbleBlack", x0, -0.03, z0, x1, 0.012, z1);
  }
  for (let i = 0; i < 4; i++) b.span("poolTile", p.maxX - 1.6 + i * 0.35, -1.4 + i * 0.34, p.minZ + 0.05, p.maxX - 0.05, -1.4 + (i + 1) * 0.34 - 0.05, p.minZ + 1.4);
  for (let x = p.minX + 2; x < p.maxX - 1; x += 3) for (const z of [p.minZ + 0.06, p.maxZ - 0.06]) b.box("light", x, -0.7, z, 0.25, 0.12, 0.01);
  b.beam("chrome", new THREE.Vector3(p.minX + 0.4, 0, p.minZ + 0.2), new THREE.Vector3(p.minX + 0.4, 0.9, p.minZ + 0.2), 0.02);
  ctx.block(0, p.minX - 0.3, p.minZ - 0.3, p.maxX + 0.3, p.maxZ + 0.3);
  // Hot tub raised in stone.
  b.cyl("marbleBlack", 49.4, 0.26, -9.6, 1.35, 0.52, { segments: 48 });
  b.cyl(water(), 49.4, 0.47, -9.6, 1.18, 0.02, { segments: 48, tint: new THREE.Color(2.1, 2.7, 2.5) });
  b.cyl("poolTile", 49.4, 0.24, -9.6, 1.18, 0.46, { segments: 48, open: true });
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 2;
    b.sphere("ceramic", 49.4 + Math.cos(a) * 0.7, 0.49, -9.6 + Math.sin(a) * 0.7, 0.02, { segments: 6, tint: 0xffffff });
  }
  blockAt(ctx, 0, 49.4, -9.6, 1.35, 1.35);
  // A cedar sauna with a glass front.
  b.at(49.4, 0, 3.8, Math.PI, () => {
    b.span("oak", -2.1, 0, -2.6, 2.1, 2.4, -2.5, { tint: 0xc28e5a });
    for (const s of [-1, 1]) b.span("oak", s * 2.1 - 0.05, 0, -2.6, s * 2.1 + 0.05, 2.4, 0.15, { tint: 0xc28e5a });
    b.span("oak", -2.1, 2.35, -2.6, 2.1, 2.45, 0.15, { tint: 0xc28e5a });
    b.span("glass", -2.05, 0, 0.12, 2.05, 2.35, 0.14);
    b.span("blackMetal", 0.6, 0, 0.11, 0.65, 2.35, 0.16);
    for (const [y, d] of [[0.45, 1.1], [0.9, 0.7]] as const) for (let k = 0; k < 6; k++) b.span("oak", -2.0, y, -2.45 + k * d / 6, 2.0, y + 0.04, -2.45 + (k + 0.85) * d / 6, { tint: 0xd7a46e });
    b.span("blackMetal", 1.2, 0, -0.9, 1.8, 0.7, -0.4);
    for (let i = 0; i < 14; i++) b.sphere("matte", 1.25 + (i % 4) * 0.15, 0.75, -0.85 + Math.floor(i / 4) * 0.13, 0.06, { segments: 8, tint: 0x4a4744 });
    b.span("light", -2.0, 0.42, -2.45, 2.0, 0.43, -2.43, { tint: 0xffb060 });
    // Vertical cedar battens over the outer walls, with a dark shadow gap behind.
    for (const s of [-1, 1]) for (let t = -2.55; t < 0.1; t += 0.095) b.span("oak", s * 2.15 - 0.02, 0.04, t, s * 2.15 + 0.02, 2.4, t + 0.06, { tint: 0xf0c898, uvOffset: [t * 3, s] });
    for (let t = -2.12; t < 2.12; t += 0.095) b.span("oak", t, 0.04, -2.65, t + 0.06, 2.4, -2.6, { tint: 0xf0c898, uvOffset: [t * 3, 0] });
    b.span("matte", -2.16, 0, -2.66, 2.16, 0.04, 0.16, { tint: 0x1a1918 });
  });
  blockAt(ctx, 0, 49.4, 2.65, 2.15, 1.4);
  // Loungers facing the pool and the garden, palms in the corners.
  for (const x of [30.2, 31.4, 32.6, 33.8, 44.4, 45.6]) {
    lounger(b, x, 1.6, 0, x < 34);
    blockAt(ctx, 0, x, 1.6, 0.4, 1.05);
  }
  for (const [x, z] of [[29.4, -11.7], [44, -11.7], [29.4, 5.7]]) {
    palm(b, x, planter(b, "cylinder", x, 0, z, 0.45, 0.6, "concrete", 0xd6d0c4), z, 2.2, Math.round(x * 10 + z));
    blockAt(ctx, 0, x, z, 0.5, 0.5);
  }
  // A stack of towels on a teak shelf.
  b.at(46.3, 0, -12.3, 0, () => {
    b.span("oak", -0.6, 0, -0.2, 0.6, 1.4, 0.2, { tint: 0x9a7a55 });
    for (let s = 0; s < 3; s++) for (let i = 0; i < 4; i++) b.rbox("linen", -0.4 + i * 0.27, 0.12 + s * 0.45, 0.02, 0.24, 0.08, 0.3, 0.03, { tint: 0xf3f0e8 });
  });
  blockAt(ctx, 0, 46.3, -12.3, 0.6, 0.25);
  ctx.lamp(0, 39, ceiling - 0.6, -6.5, 12, 14, 0xfff2e0);
  ctx.lamp(0, 49.4, 2.8, -9.6, 6, 7);
  ctx.lamp(0, 34, 3.0, 2, 7, 9);
}

function orangery(ctx: VillaContext): void {
  const b = enter(ctx, 0, -37, "orangery");
  for (const z of [-8.6, 6.6]) for (const x of [-43.5, -39.5, -35.5, -31.5]) {
    const top = planter(b, "cylinder", x, 0, z, 0.5, 0.7, "terracotta", 0xf2e4da);
    citrus(b, x, top, z, 2.4, Math.round(x * 3 + z), z > 0 ? 0xf2a12e : 0xe8d24a);
    blockAt(ctx, 0, x, z, 0.55, 0.55);
  }
  for (const [x, z] of [[-44.6, -3], [-44.6, 3], [-29.4, -3.2], [-29.4, 3.2]]) {
    palm(b, x, planter(b, "bowl", x, 0, z, 0.42, 0.5, "terracotta", 0xe8d6c8), z, 2.0, Math.round(x * 5 + z));
    blockAt(ctx, 0, x, z, 0.45, 0.45);
  }
  // A lounge group under the glass and a garden table set for eight.
  for (const [x, z, ry] of [[-37.5, -6.4, 0], [-37.5, -3.0, Math.PI]] as const) {
    outdoorSofa(b, x, z, ry, 2.6);
    blockAt(ctx, 0, x, z, 1.3, 0.5);
  }
  coffeeTable(b, -37.5, 0, -4.7, 0, { w: 1.4, d: 0.7, top: "travertine", base: "blackMetal" });
  blockAt(ctx, 0, -37.5, -4.7, 0.7, 0.35);
  b.at(-37.5, 0, 4.0, Math.PI / 2, () => {
    b.span("oak", -0.55, 0.72, -1.7, 0.55, 0.77, 1.7, { tint: 0x9a7a55 });
    for (const s of [-1, 1]) b.span("blackMetal", -0.45, 0, s * 1.4 - 0.03, 0.45, 0.72, s * 1.4 + 0.03);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      diningChair(b, s * 0.85, 0, -1.2 + i * 0.8, s > 0 ? -Math.PI / 2 : Math.PI / 2, { tint: 0xe9e4d8, fabric: "linen", legs: "blackMetal" });
    }
    for (let i = 0; i < 3; i++) {
      const z = -0.9 + i * 0.9;
      b.lathe("ceramic", [[0, 0], [0.12, 0], [0.16, 0.1], [0.12, 0.22], [0, 0.22]], 0, 0.77, z, { segments: 24, tint: 0xe8e2d6 });
      for (let k = 0; k < 5; k++) b.sphere("paint", (k % 3 - 1) * 0.07, 1.02 + Math.floor(k / 3) * 0.06, z + (k % 2 - 0.5) * 0.06, 0.045, { segments: 10, tint: 0xf2a12e });
    }
  });
  blockAt(ctx, 0, -37.5, 4.0, 2.0, 1.2);
  ctx.lamp(0, -37.5, 3.4, -4.7, 6, 9);
  ctx.lamp(0, -37.5, 3.4, 4.0, 8, 9);
  for (let i = 0; i < 4; i++) globePendant(b, -39 + i, 4.2, 4.0, 1.4, 0.13);
}

function landing(ctx: VillaContext): void {
  for (const [x0, x1] of [[-26.5, -9], [9, 26.5]] as const) {
    const b = enter(ctx, 1, (x0 + x1) / 2);
    rug(b, rugs(), (x0 + x1) / 2, Y1, 0, x1 - x0, 1.8, 0, rugCell(2));
  }
  const works: [number, number, number, number, number][] = [
    [-20, -2.39, 0, 2.6, 0], [-5.5, -2.39, 0, 2.2, 3], [6.6, -2.39, 0, 1.6, 4], [16.0, -2.39, 0, 2.6, 7], [25.9, -2.39, 0, 1.4, 12],
    [-17, 2.39, Math.PI, 3.2, 6], [21, 2.39, Math.PI, 3.2, 8],
  ];
  works.forEach(([x, z, ry, w, art]) => {
    const b = enter(ctx, 1, x);
    painting(b, x, Y1 + 1.7, z, ry, w, w * 0.62, art, "float");
    pictureLight(b, x, Y1 + 1.7 + w * 0.31 + 0.22, z, ry, Math.min(1.2, w * 0.5));
  });
  // Console with a lamp at each end, and a sculpture overlooking the hall.
  for (const x of [-26.2, 26.2]) {
    const b = enter(ctx, 1, x);
    b.at(x, Y1, 0, x < 0 ? Math.PI / 2 : -Math.PI / 2, () => {
      b.rbox("walnut", 0, 0.8, 0, 1.6, 0.05, 0.4, 0.01);
      for (const s of [-1, 1]) b.rbox("bronze", s * 0.7, 0.39, 0, 0.05, 0.78, 0.36, 0.01);
      tableLamp(b, 0.4, 0.825, 0, 0.65);
    });
    blockAt(ctx, 1, x + (x < 0 ? -0.95 : 0.95) * 0.3, 0, 0.3, 0.8);
  }
  const b = enter(ctx, 1, 0);
  sculpture(b, 1, 6.7, Y1, 1.85, 0.9);
  blockAt(ctx, 1, 6.7, 1.85, 0.25, 0.25);
  for (const x of [-20, -8, 8, 20]) ctx.lamp(1, x, Y1 + 2.8, 0, 6, 9, 0xfff0dc);
}

function guestRoom(ctx: VillaContext, side: -1 | 1): void {
  // side -1: "Tallen" (west), +1: "Björken" (east). They mirror each other.
  const room = ROOMS.find(r => r.id === (side < 0 ? "guest1" : "guest2"))!;
  const cx = (room.minX + room.maxX) / 2;
  const b = enter(ctx, 1, cx);
  const headX = side < 0 ? room.maxX : room.minX;
  const inward = side < 0 ? -1 : 1;
  const bedX = headX + inward * 1.22;
  const bz = -8.6;
  const ry = side < 0 ? -Math.PI / 2 : Math.PI / 2;
  rug(b, rugs(), bedX + inward * 0.7, Y1, bz, 3.4, 4.0, 0, rugCell(side < 0 ? 3 : 1));
  bed(b, bedX, Y1, bz, ry, { w: 1.8, headboard: side < 0 ? 0x7d8b84 : 0xb7a68f, throwTint: side < 0 ? 0x3f4f4a : 0x7d6b55 });
  blockAt(ctx, 1, bedX, bz, 1.15, 1.0);
  for (const s of [-1, 1]) {
    nightstand(b, headX + inward * 0.3, Y1, bz + s * 1.35, ry);
    blockAt(ctx, 1, headX + inward * 0.3, bz + s * 1.35, 0.3, 0.3);
  }
  painting(b, headX + inward * 0.01, Y1 + 2.3, bz, ry, 1.8, 0.9, side < 0 ? 12 : 15, "oak");
  // Wardrobe along the south wall beside the door.
  const door = side < 0 ? [-24, -22] : [-14, -12];
  const [w0, w1] = side < 0 ? [door[1] + 0.2, room.maxX] : [room.minX, door[0] - 0.2];
  b.span("oak", w0, Y1, -3.25, w1, Y1 + 2.75, -2.6, { turn: true, tint: 0xb59a78 });
  for (let x = w0 + 0.6; x < w1 - 0.1; x += 0.6) b.span("matte", x - 0.003, Y1 + 0.05, -3.252, x + 0.003, Y1 + 2.7, -3.25, { tint: 0x3a2e22 });
  ctx.obstacles.push({ level: 1, rect: { minX: w0, maxX: w1, minZ: -3.3, maxZ: -2.6 } });
  // Desk and an armchair by the glass.
  const dx = side < 0 ? room.minX + 1.6 : room.maxX - 1.6;
  desk(b, dx, Y1, -13.6, 0, 1.8);
  officeChair(b, dx, Y1, -12.9, Math.PI);
  blockAt(ctx, 1, dx, -13.4, 0.95, 0.75);
  armchair(b, side < 0 ? room.minX + 1.0 : room.maxX - 1.0, Y1, -5.0, side < 0 ? Math.PI / 2 + 0.4 : -Math.PI / 2 - 0.4, { tint: 0xc8bba8 });
  blockAt(ctx, 1, side < 0 ? room.minX + 1.0 : room.maxX - 1.0, -5.0, 0.5, 0.5);
  arcLamp(b, side < 0 ? room.minX + 0.4 : room.maxX - 0.4, Y1, -6.2, side < 0 ? Math.PI * 0.75 : -Math.PI * 0.75);
  // An upholstered bench at the foot of the bed.
  const benchX = bedX + inward * 1.5;
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box("walnut", benchX + lx * 0.19, Y1 + 0.17, bz + lz * 0.68, 0.04, 0.34, 0.04);
  b.rbox("fabric", benchX, Y1 + 0.42, bz, 0.5, 0.12, 1.56, 0.04, { tint: side < 0 ? 0x5d6b64 : 0x9c8a72 });
  b.rbox("linen", benchX, Y1 + 0.49, bz + 0.35, 0.36, 0.03, 0.46, 0.012, { tint: 0xe9e3d8 });
  blockAt(ctx, 1, benchX, bz, 0.28, 0.8);
  // A sitting group facing the glass: sofa, two armchairs and a low table on a rug.
  const sx = headX + inward * 5.0, sz = -11.6;
  rug(b, rugs(), sx, Y1, sz + 0.1, 4.6, 3.3, 0, rugCell(side < 0 ? 1 : 3));
  sofa(b, sx, Y1, sz + 1.25, Math.PI, { w: 2.4, tint: side < 0 ? 0xc9c1b3 : 0xb9ae9c, pillows: [side < 0 ? 0x3f4f4a : 0x7d6b55, 0xd8cfbf] });
  blockAt(ctx, 1, sx, sz + 1.25, 1.2, 0.5);
  for (const s of [-1, 1]) {
    armchair(b, sx + s * 1.75, Y1, sz, -s * Math.PI / 2, { tint: side < 0 ? 0x8c8474 : 0x6d6658, legs: "walnut" });
    blockAt(ctx, 1, sx + s * 1.75, sz, 0.45, 0.45);
  }
  coffeeTable(b, sx, Y1, sz, 0, { w: 1.3, d: 0.7, top: "travertine", base: "blackMetal" });
  blockAt(ctx, 1, sx, sz, 0.65, 0.35);
  b.rbox("paint", sx - 0.25, Y1 + 0.44, sz + 0.05, 0.3, 0.05, 0.22, 0.004, { tint: 0x3a4a52 });
  b.rbox("paint", sx - 0.24, Y1 + 0.485, sz + 0.04, 0.26, 0.04, 0.19, 0.004, { tint: 0xc9b48e });
  b.lathe("ceramic", [[0, 0], [0.07, 0], [0.11, 0.06], [0.12, 0.1], [0, 0.1]], sx + 0.3, Y1 + 0.415, sz, { segments: 24, tint: 0x2e2c2a });
  // A fiddle-leaf fig in the window corner.
  const fx = side < 0 ? room.maxX - 0.6 : room.minX + 0.6;
  fiddleLeaf(b, fx, planter(b, "cylinder", fx, Y1, -14.0, 0.3, 0.5, "ceramic", 0xd8d0c2), -14.0, 1.8, side < 0 ? 141 : 142);
  blockAt(ctx, 1, fx, -14.0, 0.35, 0.35);
  ctx.lamp(1, cx, Y1 + 2.7, bz, 8, 9);
}

function cinema(ctx: VillaContext): void {
  const b = enter(ctx, 1, -1.5);
  const room = ROOMS.find(r => r.id === "cinema")!;
  // Fabric acoustic panels and a deep velvet curtain around the screen.
  for (const z of [room.minZ, room.maxZ]) {
    const inward = z < 0 ? 1 : -1;
    for (let x = room.minX + 0.6; x < room.maxX - 0.5; x += 1.25) {
      if (z > 0 && x > 1.3 && x < 3.9) continue;
      b.rbox("velvet", x + 0.55, Y1 + 1.9, z + inward * 0.05, 1.18, 3.0, 0.08, 0.03, { tint: 0x3a2e33 });
    }
  }
  b.span("screen", room.minX + 0.02, Y1 + 0.9, -10.9, room.minX + 0.04, Y1 + 3.4, -6.3);
  b.span("blackMetal", room.minX, Y1 + 0.85, -11.0, room.minX + 0.03, Y1 + 3.45, -6.2, { tint: 0x111111 });
  const rng = random(808);
  for (const [z0, z1] of [[-14.5, -10.95], [-6.25, -2.7]] as const) {
    for (let z = z0; z < z1; z += 0.18) {
      b.box("velvet", room.minX + 0.12 + Math.sin(z * 9) * 0.04, Y1 + 1.6, z, 0.14, 3.2, 0.2, { tint: new THREE.Color(0x5a1620).multiplyScalar(0.8 + rng() * 0.3) });
    }
  }
  // The picture on the screen: the mountain painting.
  painting(b, room.minX + 0.05, Y1 + 2.15, -8.6, Math.PI / 2, 4.4, 2.4, 12, "float");
  // Two rows of recliners on the dark carpet.
  for (const [x, n] of [[-3.6, 4], [-0.6, 4]] as const) {
    for (let i = 0; i < n; i++) {
      recliner(b, x, Y1, -10.2 + i * 1.05, -Math.PI / 2, 0x3b2a22);
    }
    blockAt(ctx, 1, x, -8.6, 0.5, 2.25);
  }
  // Star ceiling and step lights.
  for (let i = 0; i < 380; i++) {
    b.sphere("light", room.minX + 0.2 + rng() * (room.maxX - room.minX - 0.4), CEILING1 - 0.005, room.minZ + 0.2 + rng() * (room.maxZ - room.minZ - 0.4), 0.006 + rng() * 0.008, { segments: 4, tint: 0xfff4e0 });
  }
  // A popcorn and candy bar at the back.
  b.at(room.maxX - 0.35, Y1, -8.6, -Math.PI / 2, () => {
    b.span("walnut", -1.6, 0, -0.3, 1.6, 1.0, 0.3);
    b.span("marbleBlack", -1.65, 1.0, -0.33, 1.65, 1.04, 0.33);
    b.span("paint", -1.4, 1.04, -0.25, -0.8, 1.7, 0.2, { tint: 0x8a1f22 });
    b.span("glass", -1.35, 1.1, -0.2, -0.85, 1.6, 0.18);
    for (let i = 0; i < 40; i++) b.sphere("ceramic", -1.1 + (rng() - 0.5) * 0.4, 1.12 + rng() * 0.2, (rng() - 0.5) * 0.3, 0.025, { segments: 6, tint: 0xf3e2b8 });
    for (let i = 0; i < 4; i++) b.cyl("glass", 0.0 + i * 0.35, 1.18, 0, 0.1, 0.28, { segments: 16 });
  });
  blockAt(ctx, 1, room.maxX - 0.35, -8.6, 0.35, 1.65);
  ctx.lamp(1, -1.5, Y1 + 2.6, -8.6, 2.5, 8, 0xffb880);
  ctx.lamp(1, room.maxX - 0.6, Y1 + 2.0, -8.6, 3, 5, 0xffc890);
}

function master(ctx: VillaContext): void {
  const b = enter(ctx, 1, 12);
  // Bed against the south wall, facing the view across the balcony.
  rug(b, rugs(), 14.5, Y1, -5.4, 4.0, 4.2, 0, rugCell(3));
  slatWall(b, 11.6, -2.6, 17.4, -2.6, Y1, CEILING1, 0, -1);
  bed(b, 14.5, Y1, -3.92, Math.PI, { w: 2.1, headboard: 0x9e8f7c, throwTint: 0x354642 });
  blockAt(ctx, 1, 14.5, -3.9, 1.2, 1.15);
  for (const s of [-1, 1]) {
    nightstand(b, 14.5 + s * 1.5, Y1, -2.95, Math.PI);
    blockAt(ctx, 1, 14.5 + s * 1.5, -2.95, 0.3, 0.25);
    globePendant(b, 14.5 + s * 1.5, CEILING1, -2.95, 2.6, 0.12);
  }
  b.rbox("velvet", 14.5, Y1 + 0.25, -5.4, 1.6, 0.42, 0.45, 0.04, { tint: 0x354642 });
  blockAt(ctx, 1, 14.5, -5.4, 0.8, 0.25);
  // Fireplace lounge on the west wall with a TV above.
  fireplace(b, ctx, 1, 5.35, Y1, -8.8, Math.PI / 2, 3.4, 3.2, "marble");
  blockAt(ctx, 1, 5.45, -8.8, 0.5, 1.75);
  television(b, 5.47, Y1 + 2.2, -8.8, Math.PI / 2, 1.8);
  sofa(b, 8.7, Y1, -8.8, -Math.PI / 2, { w: 2.6, tint: 0xd8d0c3, pillows: [0x354642, 0xb09a7c] });
  blockAt(ctx, 1, 8.7, -8.8, 0.55, 1.3);
  coffeeTable(b, 7.1, Y1, -8.8, Math.PI / 2, { round: true, w: 0.9, top: "travertine" });
  blockAt(ctx, 1, 7.1, -8.8, 0.45, 0.45);
  // Dressing area: oak wardrobes along the south wall.
  b.span("oak", 5.1, Y1, -3.25, 8.0, Y1 + 2.9, -2.6, { turn: true, tint: 0xb59a78 });
  for (let x = 5.7; x < 8.0; x += 0.58) b.span("matte", x - 0.003, Y1 + 0.05, -3.252, x + 0.003, Y1 + 2.85, -3.25, { tint: 0x3a2e22 });
  ctx.obstacles.push({ level: 1, rect: { minX: 5.1, maxX: 8.0, minZ: -3.3, maxZ: -2.6 } });
  // A fluted walnut sideboard under a large canvas on the east wall, lamps at each end.
  b.at(18.62, Y1, -9.6, -Math.PI / 2, () => {
    b.rbox("walnut", 0, 0.43, 0, 3.0, 0.6, 0.48, 0.01, { turn: true });
    for (let x = -1.44; x <= 1.44; x += 0.06) b.span("matte", x - 0.005, 0.16, 0.239, x + 0.005, 0.7, 0.243, { tint: 0x241a12 });
    b.rbox("marbleBlack", 0, 0.745, 0, 3.04, 0.03, 0.5, 0.005);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) b.box("bronze", sx * 1.38, 0.065, sz * 0.18, 0.04, 0.13, 0.04);
    for (const sx of [-1, 1]) tableLamp(b, sx * 1.12, 0.76, -0.02, 0.62);
    b.lathe("ceramic", [[0, 0], [0.07, 0], [0.13, 0.1], [0.14, 0.22], [0.08, 0.36], [0.05, 0.42], [0, 0.42]], 0.35, 0.76, 0, { segments: 28, tint: 0x9aa39c });
    b.rbox("paint", -0.35, 0.785, 0.02, 0.34, 0.05, 0.26, 0.004, { tint: 0x2f3a40 });
    b.rbox("paint", -0.34, 0.83, 0.01, 0.3, 0.04, 0.22, 0.004, { tint: 0xb9a079 });
  });
  blockAt(ctx, 1, 18.6, -9.6, 0.28, 1.52);
  painting(b, 18.89, Y1 + 2.15, -9.6, -Math.PI / 2, 2.6, 1.5, 13, "float");
  pictureLight(b, 18.85, Y1 + 3.05, -9.6, -Math.PI / 2, 1.2);
  // Reading chair by the glass.
  loungeChair(b, 17.5, Y1, -12.8, Math.PI + 0.7);
  blockAt(ctx, 1, 17.5, -12.9, 0.8, 0.8);
  fiddleLeaf(b, 6.0, planter(b, "cylinder", 6.0, Y1, -13.8, 0.3, 0.5, "ceramic", 0xd0c8ba), -13.8, 1.8, 66);
  blockAt(ctx, 1, 6.0, -13.8, 0.35, 0.35);
  ctx.lamp(1, 14.5, Y1 + 2.7, -5.2, 9, 9);
  ctx.lamp(1, 7.4, Y1 + 2.6, -8.8, 7, 8);
  ctx.lamp(1, 16, Y1 + 2.6, -12, 5, 8);
  // On the balcony: two loungers and planters.
  b.zone = "shell";
  for (const x of [7.5, 9.2]) {
    b.within(new THREE.Matrix4().makeTranslation(0, Y1, 0), () => lounger(b, x, -16.45, Math.PI / 2, false));
  }
  blockAt(ctx, 1, 8.35, -16.45, 1.6, 0.6);
  for (const x of [16.6, 17.8]) {
    b.within(new THREE.Matrix4().makeTranslation(0, Y1, 0), () => {
      b.rbox("concrete", x, 0.35, -16.6, 0.7, 0.7, 0.7, 0.02, { tint: 0xcfc9bf });
      olive(b, x, 0.68, -16.6, 1.5, Math.round(x * 17));
    });
    blockAt(ctx, 1, x, -16.6, 0.35, 0.35);
  }
}

function bathroom(ctx: VillaContext): void {
  const b = enter(ctx, 1, 23.4);
  const room = ROOMS.find(r => r.id === "bath")!;
  // Book-matched marble on the walls.
  clad(b, "marble", room.maxX, room.minZ, room.maxX, room.maxZ, Y1, CEILING1, -1, 0, 0.03);
  clad(b, "marble", room.minX, room.maxZ, room.maxX, room.maxZ, Y1, CEILING1, 0, -1, 0.03);
  bathtub(b, 23.4, Y1, -12.6, Math.PI / 2);
  blockAt(ctx, 1, 23.4, -12.6, 1.15, 0.6);
  globePendant(b, 23.4, CEILING1, -12.6, 1.7, 0.2);
  vanity(b, 27.62, Y1, -7.6, -Math.PI / 2, 2.6);
  blockAt(ctx, 1, 27.35, -7.6, 0.3, 1.3);
  shower(b, 26.95, Y1, -3.55, -Math.PI / 2, 1.8, 1.3);
  blockAt(ctx, 1, 26.3, -3.55, 0.06, 0.5);
  toilet(b, 19.5, Y1, -9.6, Math.PI / 2);
  blockAt(ctx, 1, 19.5, -9.6, 0.35, 0.25);
  // A teak towel ladder and a plant in the corner.
  b.at(19.4, Y1, -12.2, Math.PI / 2, () => {
    for (const s of [-1, 1]) b.beam("oak", new THREE.Vector3(s * 0.22, 0, 0.1), new THREE.Vector3(s * 0.22, 1.7, -0.05), 0.018, { square: true, tint: 0x9a7a55 });
    for (let i = 1; i < 5; i++) b.cyl("oak", 0, i * 0.36, 0.1 - i * 0.035, 0.015, 0.44, { rz: Math.PI / 2, segments: 8, tint: 0x9a7a55 });
    b.rbox("linen", 0, 1.08, 0.08, 0.4, 0.5, 0.05, 0.02, { tint: 0xf1eee6 });
  });
  blockAt(ctx, 1, 19.4, -12.2, 0.25, 0.3);
  monstera(b, 20.0, planter(b, "bowl", 20.0, Y1, -14.0, 0.3, 0.36, "ceramic", 0xece7de), -14.0, 0.8, 51);
  blockAt(ctx, 1, 20.0, -14.0, 0.35, 0.35);
  // A teak bath mat by the tub, and a teak stool with towels and candles at its end.
  for (let i = 0; i < 9; i++) b.rbox("oak", 23.4 - 0.48 + i * 0.12, Y1 + 0.02, -11.62, 0.09, 0.025, 0.56, 0.006, { tint: 0x9a7a55 });
  b.cyl("oak", 25.05, Y1 + 0.22, -12.6, 0.2, 0.44, { segments: 28, tint: 0x9a7a55 });
  for (let i = 0; i < 3; i++) b.rbox("linen", 25.05, Y1 + 0.47 + i * 0.05, -12.6, 0.3, 0.045, 0.22, 0.02, { tint: 0xf1eee6 });
  // A teak caddy across the tub with two candles.
  b.rbox("oak", 22.95, Y1 + 0.59, -12.6, 0.22, 0.025, 1.0, 0.006, { tint: 0x9a7a55 });
  for (const [cz, h] of [[-12.72, 0.12], [-12.55, 0.08]] as const) {
    b.cyl("ceramic", 22.95, Y1 + 0.6 + h / 2, cz, 0.035, h, { segments: 16, tint: 0xf3eee4 });
    b.sphere("light", 22.95, Y1 + 0.6 + h + 0.015, cz, 0.008, { sy: 2, segments: 6, tint: 0xffa040 });
  }
  blockAt(ctx, 1, 25.05, -12.6, 0.22, 0.22);
  ctx.lamp(1, 23.4, Y1 + 2.6, -11, 8, 9);
  ctx.lamp(1, 25.8, Y1 + 2.6, -6, 8, 9);
}

/** Recessed downlights in every ceiling, and a lit shadow gap along the gallery. */
function ceilings(ctx: VillaContext): void {
  const b = ctx.b;
  for (const room of ROOMS) {
    if (room.id === "balcony" || room.id === "stairtop" || room.id === "spa" || room.id === "orangery" || room.id === "cinema") continue;
    const y = room.level === 0
      ? (["hall", "ballroom", "library"].includes(room.id) ? CEILING1 : CEILING0)
      : CEILING1;
    b.zone = zoneOf(room.level, (room.minX + room.maxX) / 2, room.id);
    const step = 2.2;
    for (let x = room.minX + 1.1; x < room.maxX - 0.6; x += step) for (let z = room.minZ + 1.1; z < room.maxZ - 0.6; z += step) {
      if (room.id === "hall" && x > -5.6 && x < 5.6 && z > 5.4 && z < 12.1) continue;
      b.cyl("light", x, y - 0.002, z, 0.04, 0.004, { segments: 12 });
      b.cyl("blackMetal", x, y - 0.001, z, 0.055, 0.002, { segments: 16, tint: 0xd8d8d8 });
    }
  }
  for (const z of [-1.7, 1.7]) {
    b.zone = "gf-c";
    b.span("light", -27.4, CEILING0 - 0.004, z - 0.015, 27.4, CEILING0 - 0.001, z + 0.015);
    b.zone = "uf-c";
    b.span("light", -27.4, CEILING1 - 0.004, z - 0.015, 27.4, CEILING1 - 0.001, z + 0.015);
  }
}
