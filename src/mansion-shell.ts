import * as THREE from "three";
import { Builder, random } from "./mansion-kit";
import type { Mat, PartOptions } from "./mansion-kit";
import {
  BALCONY, CANOPY, CEILING0, CEILING1, DOORS, EXTERIOR_WALL, FLOOR1, GLAZING, INTERIOR_WALL, MAIN, ORANGERY,
  PAVILION_ROOF, ROOF, ROOMS, SPA, STAIRS, SUNKEN, VOIDS, inRect, roomAt, subtractRects, toFacade,
} from "./mansion-layout";
import type { Door, Level, Rect } from "./mansion-layout";
import type { VillaContext } from "./mansion";

/** A door that opens by itself when the player comes near. */
export interface MovingDoor { update(dt: number, player: THREE.Vector3): void }

/** Warm white for interior plaster. */
export const WALL_TINT = new THREE.Color(1.03, 1.01, 0.975);
const CONCRETE_TINT = new THREE.Color(1.02, 1.02, 1.0);
const SLAT_GAP = 0.074;

interface Gap { a: number; b: number; top: number; bottom?: number }

/** A straight wall from `from` to `to` along `axis`, centred on the line `at`, with openings. */
function run(b: Builder, mat: Mat, axis: "x" | "z", at: number, from: number, to: number, y0: number, y1: number, t: number, gaps: Gap[] = [], o: PartOptions = {}): void {
  const piece = (a: number, c: number, ya: number, yb: number) => {
    if (c - a < 1e-3 || yb - ya < 1e-3) return;
    if (axis === "x") b.span(mat, a, ya, at - t / 2, c, yb, at + t / 2, o);
    else b.span(mat, at - t / 2, ya, a, at + t / 2, yb, c, o);
  };
  let cursor = from;
  for (const g of gaps.filter(g => g.b > from && g.a < to).sort((p, q) => p.a - q.a)) {
    const a = Math.max(g.a, from), c = Math.min(g.b, to);
    piece(cursor, a, y0, y1);
    piece(a, c, Math.max(y0, g.top), y1);
    if (g.bottom !== undefined && g.bottom > y0) piece(a, c, y0, Math.min(g.bottom, y1));
    cursor = Math.max(cursor, c);
  }
  piece(cursor, to, y0, y1);
}

function doorTop(d: Door): number {
  const base = d.level === 1 ? FLOOR1 : 0;
  if (d.kind === "open") return base + (d.level === 0 ? CEILING0 : CEILING1 - FLOOR1);
  return base + (d.kind === "glass" ? 3.0 : d.level === 1 ? 2.6 : 2.9) - (d.level === 1 && d.kind === "glass" ? 0.4 : 0);
}

/** Door openings on a wall line (a wall along x at z = at is crossed by doors walked along z). */
function doorGaps(level: Level, axis: "x" | "z", at: number, interiorOnly = true): Gap[] {
  return DOORS.filter(d => d.level === level && (!interiorOnly || !d.exterior) && (axis === "x"
    ? d.axis === "z" && d.minZ < at && d.maxZ > at
    : d.axis === "x" && d.minX < at && d.maxX > at))
    .map(d => axis === "x" ? { a: d.minX, b: d.maxX, top: doorTop(d) } : { a: d.minZ, b: d.maxZ, top: doorTop(d) });
}

/** Large-format stone laid in a running bond on a grid shared by the whole house. */
function stoneFloor(b: Builder, mat: Mat, r: Rect, y: number, long: number, short: number, rng: () => number, bond = true): void {
  b.span("matte", r.minX, y - 0.035, r.minZ, r.maxX, y - 0.006, r.maxZ, { tint: 0x4a4744 });
  const joint = 0.003;
  const rows = Math.floor(r.minZ / short);
  for (let row = rows; row * short < r.maxZ; row++) {
    const z0 = Math.max(r.minZ, row * short), z1 = Math.min(r.maxZ, (row + 1) * short);
    if (z1 - z0 < 0.01) continue;
    const offset = bond && row % 2 ? long / 2 : 0;
    for (let col = Math.floor((r.minX - offset) / long); col * long + offset < r.maxX; col++) {
      const x0 = Math.max(r.minX, col * long + offset), x1 = Math.min(r.maxX, (col + 1) * long + offset);
      if (x1 - x0 < 0.01) continue;
      const tone = 0.95 + rng() * 0.08;
      b.span(mat, x0 + joint / 2, y - 0.022, z0 + joint / 2, x1 - joint / 2, y, z1 - joint / 2,
        { uvOffset: [rng() * 7, rng() * 7], turn: rng() < 0.5, tint: new THREE.Color(tone, tone, tone * 0.995) });
    }
  }
}

function floorFor(b: Builder, kind: string, r: Rect, y: number, rng: () => number): void {
  if (kind === "marble") stoneFloor(b, "marble", r, y, 1.2, 1.2, rng, false);
  else if (kind === "marbleBlack") stoneFloor(b, "marbleBlack", r, y, 0.9, 0.9, rng, false);
  else if (kind === "travertine") stoneFloor(b, "travertine", r, y, 1.2, 0.6, rng);
  else b.span(kind as Mat, r.minX, y - 0.025, r.minZ, r.maxX, y, r.maxZ, kind === "oakFloor" ? { turn: true } : {});
}

/** Dark recessed skirting along the solid walls of a room. */
function skirting(b: Builder, r: Rect, y: number, level: Level): void {
  const edges: { axis: "x" | "z"; at: number; from: number; to: number; inward: number }[] = [
    { axis: "x", at: r.minZ, from: r.minX, to: r.maxX, inward: 1 },
    { axis: "x", at: r.maxZ, from: r.minX, to: r.maxX, inward: -1 },
    { axis: "z", at: r.minX, from: r.minZ, to: r.maxZ, inward: 1 },
    { axis: "z", at: r.maxX, from: r.minZ, to: r.maxZ, inward: -1 },
  ];
  for (const edge of edges) {
    const glazed = GLAZING.some(g => g.level === level && (edge.axis === "x"
      ? Math.abs(g.z1 - edge.at) < 0.5 && Math.abs(g.z2 - edge.at) < 0.5 && Math.min(g.x1, g.x2) < edge.to && Math.max(g.x1, g.x2) > edge.from
      : Math.abs(g.x1 - edge.at) < 0.5 && Math.abs(g.x2 - edge.at) < 0.5 && Math.min(g.z1, g.z2) < edge.to && Math.max(g.z1, g.z2) > edge.from));
    if (glazed) continue;
    const gaps = DOORS.filter(d => d.level === level && (edge.axis === "x"
      ? d.axis === "z" && d.minZ - 0.1 < edge.at && d.maxZ + 0.1 > edge.at
      : d.axis === "x" && d.minX - 0.1 < edge.at && d.maxX + 0.1 > edge.at))
      .map(d => edge.axis === "x" ? { a: d.minX, b: d.maxX, top: 0 } : { a: d.minZ, b: d.maxZ, top: 0 });
    run(b, "blackMetal", edge.axis, edge.at + edge.inward * 0.004, edge.from, edge.to, y, y + 0.055, 0.012, gaps, { tint: 0x8a8580 });
  }
}

/** Steel-framed glass panes between two points of a facade line, with fins, frames and transoms. */
function curtain(b: Builder, axis: "x" | "z", at: number, from: number, to: number, y0: number, y1: number, opts: {
  pane?: number; fin?: number; outward?: number; transoms?: number[]; skip?: [number, number][]; mat?: Mat; frosted?: number;
} = {}): void {
  const pane = opts.pane ?? 1.6;
  const count = Math.max(1, Math.round((to - from) / pane));
  const step = (to - from) / count;
  const out = opts.outward ?? 1;
  const fin = opts.fin ?? 0.22;
  const skipped = (a: number, c: number) => (opts.skip ?? []).some(([s0, s1]) => a < s1 - 1e-3 && c > s0 + 1e-3);
  const box = (p0: number, p1: number, ya: number, yb: number, d0: number, d1: number, mat: Mat) => axis === "x"
    ? b.span(mat, p0, ya, at + d0, p1, yb, at + d1)
    : b.span(mat, at + d0, ya, p0, at + d1, yb, p1);
  const ys = [y0, ...(opts.transoms ?? []), y1];
  for (let i = 0; i < count; i++) {
    const a = from + i * step, c = a + step;
    if (skipped(a, c)) continue;
    for (let k = 0; k < ys.length - 1; k++) {
      const frosted = opts.frosted !== undefined && ys[k + 1] <= opts.frosted + 1e-3;
      box(a + 0.02, c - 0.02, ys[k] + 0.02, ys[k + 1] - 0.02, -0.012, 0.012, frosted ? "frosted" : opts.mat ?? "facadeGlass");
    }
  }
  for (let i = 0; i <= count; i++) {
    const p = from + i * step;
    if (skipped(p - 0.01, p + 0.01) && skipped(p - step + 0.01, p - 0.01) && skipped(p + 0.01, p + step - 0.01)) continue;
    // Slim mullion inside, a deeper fin outside.
    box(p - 0.03, p + 0.03, y0, y1, -0.05, 0.05, "blackMetal");
    if (fin > 0) box(p - 0.022, p + 0.022, y0, y1, out > 0 ? 0.05 : -0.05 - fin, out > 0 ? 0.05 + fin : -0.05, "blackMetal");
  }
  for (const y of ys) {
    for (let i = 0; i < count; i++) {
      const a = from + i * step, c = a + step;
      if (skipped(a, c)) continue;
      box(a, c, y - (y === y0 ? 0 : 0.03), y + (y === y1 ? 0 : 0.03), -0.045, 0.045, "blackMetal");
    }
  }
}

/** Vertical oak slats over a dark backing, as rainscreen cladding. */
function slats(b: Builder, axis: "x" | "z", at: number, from: number, to: number, y0: number, y1: number, outward: number, skip: [number, number][] = []): void {
  const backing = (a: number, c: number) => axis === "x"
    ? b.span("matte", a, y0, at, c, y1, at + outward * 0.012, { tint: 0x1d1b19 })
    : b.span("matte", at, y0, a, at + outward * 0.012, y1, c, { tint: 0x1d1b19 });
  let cursor = from;
  for (const [s0, s1] of [...skip].sort((p, q) => p[0] - q[0])) { backing(cursor, s0); cursor = s1; }
  backing(cursor, to);
  const rng = random(Math.round(at * 100 + from * 7));
  for (let p = from + SLAT_GAP / 2; p < to; p += SLAT_GAP) {
    if (skip.some(([s0, s1]) => p > s0 - 0.03 && p < s1 + 0.03)) continue;
    const tone = 0.86 + rng() * 0.22;
    const tint = new THREE.Color(tone, tone * 0.98, tone * 0.95);
    const d0 = outward * 0.012, d1 = outward * 0.052;
    if (axis === "x") b.span("oak", p - 0.024, y0, at + Math.min(d0, d1), p + 0.024, y1, at + Math.max(d0, d1), { turn: true, tint, uvOffset: [rng() * 9, rng() * 9] });
    else b.span("oak", at + Math.min(d0, d1), y0, p - 0.024, at + Math.max(d0, d1), y1, p + 0.024, { turn: true, tint, uvOffset: [rng() * 9, rng() * 9] });
  }
}

/** Opens a door group by `apply(t)` (t from 0 closed to 1 open) as the player approaches. */
function moving(ctx: VillaContext, center: THREE.Vector3, level: Level, radius: number, apply: (t: number) => void): void {
  let open = 0;
  apply(0);
  ctx.doors.push({
    update(dt, p) {
      const want = (p.y > FLOOR1 * 0.5 ? 1 : 0) === level && Math.hypot(p.x - center.x, p.z - center.z) < radius ? 1 : 0;
      const next = THREE.MathUtils.damp(open, want, 3.2, dt);
      if (Math.abs(next - open) < 1e-4 && open === want) return;
      open = Math.abs(next - want) < 1e-3 ? want : next;
      const t = open * open * (3 - 2 * open);
      apply(t);
    },
  });
}

/** A separately drawn, movable part built with its own builder. */
function part(ctx: VillaContext, draw: (b: Builder) => void): THREE.Group {
  const b = new Builder();
  draw(b);
  const group = new THREE.Group();
  for (const zone of b.build().values()) group.add(...zone.children);
  ctx.group.add(group);
  return group;
}

export function buildShell(ctx: VillaContext): void {
  const b = ctx.b;
  const rng = random(81);
  b.zone = "shell";

  // ---------- Foundation and plinth ----------
  for (const f of [MAIN, SPA, ORANGERY]) {
    // The slab stops at the pool basins, which are dug below it.
    const holes = SUNKEN.filter(s => s.minX < f.maxX && s.maxX > f.minX && s.minZ < f.maxZ && s.maxZ > f.minZ);
    for (const r of holes.length ? subtractRects(f, holes) : [f]) b.span("concrete", r.minX, -0.7, r.minZ, r.maxX, -0.035, r.maxZ, { tint: 0x8d8a85 });
    // A crisp travertine band where the house meets the ground.
    run(b, "travertine", "x", f.minZ - 0.15, f.minX - 0.3, f.maxX + 0.3, -0.04, 0.012, 0.3);
    run(b, "travertine", "x", f.maxZ + 0.15, f.minX - 0.3, f.maxX + 0.3, -0.04, 0.012, 0.3);
    run(b, "travertine", "z", f.minX - 0.15, f.minZ, f.maxZ, -0.04, 0.012, 0.3);
    run(b, "travertine", "z", f.maxX + 0.15, f.minZ, f.maxZ, -0.04, 0.012, 0.3);
  }

  // ---------- Floors, thresholds and skirting ----------
  for (const room of ROOMS) {
    if (room.id === "balcony") continue;
    const y = room.level === 1 ? FLOOR1 : 0;
    b.zone = zoneOf(room.level, (room.minX + room.maxX) / 2, room.id);
    const holes = room.level === 0 ? SUNKEN.filter(s => s.minX < room.maxX && s.maxX > room.minX && s.minZ < room.maxZ && s.maxZ > room.minZ) : [];
    const area = toFacade(room);
    for (const piece of holes.length ? subtractRects(area, holes) : [area]) floorFor(b, room.floor, piece, y, rng);
    if (room.id !== "stairtop" && room.id !== "landing" && room.id !== "gallery") skirting(b, room, y, room.level);
  }
  b.zone = "gf-c";
  // The hall opens onto the gallery without a wall.
  stoneFloor(b, "marble", { minX: -7.9, maxX: 7.9, minZ: 2.4, maxZ: 2.6 }, 0, 1.2, 1.2, rng, false);
  skirting(b, { minX: -27.65, maxX: -7.9, minZ: -2.4, maxZ: 2.4 }, 0, 0);
  skirting(b, { minX: 7.9, maxX: 27.65, minZ: -2.4, maxZ: 2.4 }, 0, 0);
  b.zone = "uf-c";
  skirting(b, { minX: -27.65, maxX: -7.9, minZ: -2.4, maxZ: 2.4 }, FLOOR1, 1);
  skirting(b, { minX: 7.9, maxX: 27.65, minZ: -2.4, maxZ: 2.4 }, FLOOR1, 1);
  b.zone = "shell";
  for (const d of DOORS) {
    const y = d.level === 1 ? FLOOR1 : 0;
    if (d.kind === "open") {
      // Wide openings between rooms: the floor continues across the wall line, or a dark band marks a change of floor.
      const at = d.axis === "z" ? (d.minZ + d.maxZ) / 2 : (d.minX + d.maxX) / 2;
      const strip = d.axis === "z"
        ? { minX: d.minX, maxX: d.maxX, minZ: at - INTERIOR_WALL / 2, maxZ: at + INTERIOR_WALL / 2 }
        : { minX: at - INTERIOR_WALL / 2, maxX: at + INTERIOR_WALL / 2, minZ: d.minZ, maxZ: d.maxZ };
      const mid = d.axis === "z" ? (d.minX + d.maxX) / 2 : at, midZ = d.axis === "z" ? at : (d.minZ + d.maxZ) / 2;
      const a = roomAt(d.level, mid - (d.axis === "x" ? 0.3 : 0), midZ - (d.axis === "z" ? 0.3 : 0));
      const c = roomAt(d.level, mid + (d.axis === "x" ? 0.3 : 0), midZ + (d.axis === "z" ? 0.3 : 0));
      if (!a || !c || a.id === "stairtop" || c.id === "stairtop" || (a.id === "hall" || c.id === "hall") && d.axis === "z") continue;
      b.zone = zoneOf(d.level, mid);
      if (a.floor === c.floor) floorFor(b, a.floor, strip, y, rng);
      else b.span("marbleBlack", strip.minX, y - 0.02, strip.minZ, strip.maxX, y + 0.002, strip.maxZ);
      b.zone = "shell";
      continue;
    }
    const t = d.exterior ? EXTERIOR_WALL : INTERIOR_WALL;
    const at = d.axis === "z" ? (d.minZ + d.maxZ) / 2 : (d.minX + d.maxX) / 2;
    if (d.axis === "z") b.span("marbleBlack", d.minX, y - 0.02, at - t / 2 - 0.01, d.maxX, y + 0.002, at + t / 2 + 0.01);
    else b.span("marbleBlack", at - t / 2 - 0.01, y - 0.02, d.minZ, at + t / 2 + 0.01, y + 0.002, d.maxZ);
  }

  buildSlabs(ctx);
  buildInteriorWalls(ctx);
  buildFacades(ctx);
  buildStair(ctx);
  buildRoof(ctx);
  buildSpaPavilion(ctx);
  buildOrangery(ctx);
  buildExteriorDoors(ctx);
  buildInteriorDoors(ctx);
}

/** Zones group geometry for culling: ground/upper floor and west/centre/east wings. */
export function zoneOf(level: Level, x: number, id = ""): string {
  if (id === "spa") return "spa";
  if (id === "orangery") return "orangery";
  return `${level === 0 ? "gf" : "uf"}-${x < -9 ? "w" : x > 9 ? "e" : "c"}`;
}

function buildSlabs(ctx: VillaContext): void {
  const b = ctx.b;
  b.zone = "shell";
  const plaster = { tint: WALL_TINT };
  // Ground-floor ceiling and upper-floor structure over the back half, with the terrace roof to the north.
  b.span("plaster", MAIN.minX, CEILING0, -17.6, MAIN.maxX, FLOOR1 - 0.025, 2.5, plaster);
  // Exposed slab edge facing the garden.
  b.span("concrete", MAIN.minX - 0.02, CEILING0 - 0.02, -17.62, MAIN.maxX + 0.02, FLOOR1 + 0.05, -17.58, { tint: CONCRETE_TINT });
  b.span("concrete", MAIN.minX - 0.02, CEILING0 - 0.02, -17.62, MAIN.minX + 0.02, FLOOR1 + 0.05, -15, { tint: CONCRETE_TINT });
  b.span("concrete", MAIN.maxX - 0.02, CEILING0 - 0.02, -17.62, MAIN.maxX + 0.02, FLOOR1 + 0.05, -15, { tint: CONCRETE_TINT });
  // The terrace roof outside the balcony carries a planted sedum mat behind the slab edge.
  for (const [x0, x1] of [[MAIN.minX + 0.05, BALCONY.minX], [BALCONY.maxX, MAIN.maxX - 0.05]] as const) {
    b.span("lawn", x0, FLOOR1 - 0.025, -17.55, x1, FLOOR1 + 0.03, -15.02, { tint: new THREE.Color(0.75, 0.68, 0.5) });
  }
  b.span("travertine", BALCONY.minX, FLOOR1 - 0.025, BALCONY.minZ + 0.03, BALCONY.maxX, FLOOR1, -15.02);
  // Recessed downlights in the terrace soffit.
  for (let x = -26; x <= 26; x += 3.25) {
    b.cyl("light", x, CEILING0 - 0.004, -16.3, 0.045, 0.01, { segments: 16 });
    b.cyl("blackMetal", x, CEILING0 - 0.002, -16.3, 0.06, 0.006, { segments: 16 });
  }
  // Stair landing and library gallery floors.
  b.span("plaster", -7.9, CEILING0, 2.5, -5.7, FLOOR1 - 0.025, 4.05, plaster);
  b.span("plaster", 8.0, CEILING0, 2.5, 27.65, FLOOR1 - 0.025, 4.3, plaster);
  b.span("plaster", 25.95, CEILING0, 4.3, 27.65, FLOOR1 - 0.025, 14.65, plaster);
  // Glass balustrades with a brass rail on every void edge.
  const balustrade = (axis: "x" | "z", at: number, from: number, to: number) => {
    const y = FLOOR1;
    if (axis === "x") {
      b.span("glass", from, y, at - 0.012, to, y + 1.05, at + 0.012);
      b.span("steel", from, y - 0.02, at - 0.03, to, y + 0.06, at + 0.03);
      b.box("brass", (from + to) / 2, y + 1.08, at, to - from, 0.05, 0.06);
    } else {
      b.span("glass", at - 0.012, y, from, at + 0.012, y + 1.05, to);
      b.span("steel", at - 0.03, y - 0.02, from, at + 0.03, y + 0.06, to);
      b.box("brass", at, y + 1.08, (from + to) / 2, 0.06, 0.05, to - from);
    }
  };
  balustrade("x", 2.5, -5.7, 7.9);
  balustrade("z", -5.7, 2.5, 4.05);
  balustrade("x", 4.3, 8.1, 25.95);
  balustrade("z", 25.95, 4.3, 14.65);
  // Balcony: glass on three sides.
  balustrade("x", BALCONY.minZ + 0.06, BALCONY.minX, BALCONY.maxX);
  balustrade("z", BALCONY.minX + 0.06, BALCONY.minZ, -15);
  balustrade("z", BALCONY.maxX - 0.06, BALCONY.minZ, -15);
  ctx.block(1, -5.75, 2.4, -5.65, 4.1);
  for (const [axis, at, from, to] of [["x", 4.3, 8.1, 25.95], ["z", 25.95, 4.3, 14.65]] as const) {
    if (axis === "x") ctx.block(1, from, at - 0.05, to, at + 0.05); else ctx.block(1, at - 0.05, from, at + 0.05, to);
  }
}

function buildInteriorWalls(ctx: VillaContext): void {
  const b = ctx.b;
  const t = INTERIOR_WALL;
  const o = { tint: WALL_TINT };
  const wall = (axis: "x" | "z", at: number, from: number, to: number, y0: number, y1: number, gaps: Gap[], zone: string) => {
    b.zone = zone;
    run(b, "plaster", axis, at, from, to, y0, y1, t, gaps, o);
  };
  // Full-height walls around the double-height ballroom, hall and library.
  wall("x", 2.5, -27.65, -8, 0, CEILING1, [...doorGaps(0, "x", 2.5).filter(g => g.b < -8)], "gf-w");
  wall("x", 2.5, 8, 27.65, 0, CEILING1, [...doorGaps(0, "x", 2.5), ...doorGaps(1, "x", 2.5)].filter(g => g.a > 8), "gf-e");
  wall("z", -8, 2.5, 14.65, 0, CEILING1, doorGaps(0, "z", -8).filter(g => g.a > 2.5), "gf-c");
  wall("z", 8, 2.5, 14.65, 0, CEILING1, doorGaps(0, "z", 8).filter(g => g.a > 2.5), "gf-c");
  // Spine to back rooms, both floors.
  wall("x", -2.5, -27.65, 27.65, 0, FLOOR1, doorGaps(0, "x", -2.5), "gf-c");
  wall("x", -2.5, -27.65, 27.65, FLOOR1, CEILING1, doorGaps(1, "x", -2.5), "uf-c");
  // Back-room partitions on the ground floor.
  wall("z", -5, -14.65, -2.5, 0, FLOOR1, doorGaps(0, "z", -5), "gf-c");
  wall("z", 9, -14.65, -2.5, 0, FLOOR1, doorGaps(0, "z", 9), "gf-e");
  wall("z", 19, -14.65, -2.5, 0, FLOOR1, [], "gf-e");
  // Upper floor partitions.
  wall("z", -18, -14.65, -2.5, FLOOR1 - 0.4, CEILING1, [], "uf-w");
  wall("z", -8, -14.65, -2.5, FLOOR1 - 0.4, CEILING1, [], "uf-w");
  wall("z", 5, -14.65, -2.5, FLOOR1 - 0.4, CEILING1, [], "uf-c");
  wall("z", 19, -14.65, -2.5, FLOOR1 - 0.4, CEILING1, doorGaps(1, "z", 19), "uf-e");
  // Between the main house and the pavilions.
  wall("z", 28 - EXTERIOR_WALL / 2, SPA.minZ, SPA.maxZ, 0, PAVILION_ROOF - 0.45, doorGaps(0, "z", 28), "spa");
  wall("z", -28 + EXTERIOR_WALL / 2, ORANGERY.minZ, ORANGERY.maxZ, 0, 4.2, doorGaps(0, "z", -28), "orangery");
  // The wine room is a glass box between kitchen and dining room.
  b.zone = "gf-w";
  for (const x of [-18, -14]) {
    const door = DOORS.find(d => d.level === 0 && d.axis === "x" && Math.abs((d.minX + d.maxX) / 2 - x) < 0.01)!;
    curtain(b, "z", x, -14.65, -2.5, 0, CEILING0, { pane: 1.2, fin: 0, mat: "glass", skip: [[door.minZ, door.maxZ]], transoms: [3.0] });
    b.span("glass", x - 0.012, 3.0, door.minZ, x + 0.012, CEILING0, door.maxZ);
    ctx.block(0, x - 0.1, -14.65, x + 0.1, door.minZ);
    ctx.block(0, x - 0.1, door.maxZ, x + 0.1, -2.5);
  }
  b.span("plaster", -18, 0, -2.6, -14, CEILING0, -2.4, o);
}

function buildFacades(ctx: VillaContext): void {
  const b = ctx.b;
  b.zone = "shell";
  const T = EXTERIOR_WALL;
  const skin = (axis: "x" | "z", at: number, out: number, from: number, to: number, y0: number, y1: number, gaps: Gap[] = []) => {
    // Plaster inside, a concrete skin outside.
    run(b, "plaster", axis, at - out * 0.03, from, to, y0, y1, T - 0.06, gaps, { tint: WALL_TINT });
    run(b, "concrete", axis, at + out * (T / 2 - 0.03), from, to, y0, y1, 0.06, gaps, { tint: CONCRETE_TINT });
  };
  const front = 15 - T / 2, back = -15 + T / 2, east = 28 - T / 2, west = -28 + T / 2;

  // ---------- South: glass ballroom and hall, oak-clad library with tall slot windows ----------
  curtain(b, "x", 15 - 0.05, -27.8, -8.2, 0, CEILING1, { pane: 1.63, transoms: [CEILING0 + 0.2], fin: 0.3 });
  curtain(b, "x", 15 - 0.05, -7.8, 7.8, 0, CEILING1, { pane: 1.56, transoms: [3.4, CEILING0 + 0.2], fin: 0.3, skip: [[-1.4, 1.4]] });
  // Glass above the pivot door.
  b.span("facadeGlass", -1.36, 3.46, 15 - 0.062, 1.36, CEILING0 + 0.17, 15 - 0.038);
  // Travertine blades between the three front rooms rise to the underside of the overhanging roof.
  for (const x of [-8, 8]) {
    b.span("travertine", x - 0.3, 0, 14.6, x + 0.3, ROOF - 0.12, 16.2);
    b.span("blackMetal", x - 0.31, 0, 16.2, x + 0.31, 0.02, 16.22);
  }
  b.span("travertine", -28.3, 0, 14.6, -27.75, ROOF - 0.12, 16.2);
  const slots = [10, 14, 18, 22, 26].map(x => [x - 0.6, x + 0.6] as [number, number]);
  run(b, "plaster", "x", front - 0.03, 8.25, 28, 0, CEILING1, T - 0.06, slots.map(([a, c]) => ({ a, b: c, top: 6.9, bottom: 0.45 })), { tint: WALL_TINT });
  slats(b, "x", 15 - 0.03, 8.25, 28.05, 0, CEILING1, 1, slots.map(([a, c]) => [a - 0.08, c + 0.08]));
  for (const [a, c] of slots) {
    b.span("facadeGlass", a, 0.45, 14.8, c, 6.9, 14.83);
    // Deep bronze window reveals.
    b.span("bronze", a - 0.08, 0.37, 14.62, c + 0.08, 0.45, 15.08);
    b.span("bronze", a - 0.08, 6.9, 14.62, c + 0.08, 6.98, 15.08);
    b.span("bronze", a - 0.08, 0.37, 14.62, a, 6.98, 15.08);
    b.span("bronze", c, 0.37, 14.62, c + 0.08, 6.98, 15.08);
  }

  // ---------- Entrance canopy ----------
  b.span("concrete", CANOPY.minX, 4.1, 15, CANOPY.maxX, 4.42, CANOPY.maxZ, { tint: CONCRETE_TINT });
  b.span("plaster", CANOPY.minX + 0.02, 4.09, 15.02, CANOPY.maxX - 0.02, 4.1, CANOPY.maxZ - 0.02, { tint: WALL_TINT });
  for (const x of [CANOPY.minX + 0.45, CANOPY.maxX - 0.45]) {
    b.cyl("blackMetal", x, 2.05, CANOPY.maxZ - 0.45, 0.09, 4.1, { segments: 20 });
    ctx.block(0, x - 0.2, CANOPY.maxZ - 0.65, x + 0.2, CANOPY.maxZ - 0.25);
  }
  for (let x = -7.5; x <= 7.5; x += 2.5) for (const z of [16.6, 19.4]) {
    b.cyl("light", x, 4.085, z, 0.05, 0.01, { segments: 16 });
    b.cyl("blackMetal", x, 4.088, z, 0.07, 0.006, { segments: 16 });
  }

  // ---------- North: glass to the terrace, upstairs bedrooms behind oak fins, a solid cinema ----------
  const columns = [-28, -18, -14, -5, 9, 19, 28];
  for (const x of columns) {
    const c = Math.max(-27.83, Math.min(27.83, x));
    b.span("concrete", c - 0.17, 0, -15.12, c + 0.17, CEILING0, -14.7, { tint: CONCRETE_TINT });
  }
  for (let i = 0; i < columns.length - 1; i++) {
    const a = Math.max(-27.66, columns[i] + 0.17), c = Math.min(27.66, columns[i + 1] - 0.17);
    const slide = DOORS.find(d => d.level === 0 && d.exterior && d.axis === "z" && Math.abs(d.minZ + 15) < 1.5 && d.minX < c && d.maxX > a);
    curtain(b, "x", -15 + 0.05, a, c, 0, CEILING0, { pane: 2.3, fin: 0, outward: -1, skip: slide ? [[slide.minX, slide.maxX]] : [] });
  }
  // Upstairs.
  curtain(b, "x", -15 + 0.05, -27.8, -8.2, FLOOR1, CEILING1, { pane: 2.4, fin: 0, outward: -1 });
  for (let x = -27.5; x < -8.4; x += 0.6) b.span("oak", x - 0.03, FLOOR1, -15.42, x + 0.03, CEILING1, -15.1, { turn: true, uvOffset: [x, 0] });
  b.span("blackMetal", -27.8, CEILING1 - 0.08, -15.45, -8.2, CEILING1, -15.05);
  skin("x", back, -1, -8.2, 5.2, FLOOR1 - 0.4, CEILING1);
  slats(b, "x", -15.03, -8.2, 5.2, FLOOR1, CEILING1, -1);
  curtain(b, "x", -15 + 0.05, 5.2, 19, FLOOR1, CEILING1, { pane: 2.3, fin: 0, outward: -1, skip: [[9, 15]] });
  curtain(b, "x", -15 + 0.05, 19, 27.8, FLOOR1, CEILING1, { pane: 2.2, fin: 0, outward: -1, transoms: [FLOOR1 + 1.6], frosted: FLOOR1 + 1.6 });

  // ---------- Gables ----------
  // East: library end, office end and the upper floor above the spa roof.
  skin("z", east, 1, 7, 15, 0, CEILING1);
  skin("z", east, 1, -15, -13, 0, CEILING1);
  skin("z", east, 1, -13, 7, PAVILION_ROOF - 0.45, CEILING1, [{ a: -12, b: -4, bottom: 5.2, top: 7.0 }]);
  b.span("facadeGlass", 27.98, 5.2, -12, 28.01, 7.0, -4);
  // West: ballroom window, kitchen window, guest room window above the orangery.
  skin("z", west, -1, 8, 15, 0, CEILING1, [{ a: 9, b: 13, top: 7.0, bottom: 0 }]);
  curtain(b, "z", -28 + 0.03, 9, 13, 0, 7.0, { pane: 1.33, fin: 0.25, outward: -1, transoms: [CEILING0 + 0.2] });
  skin("z", west, -1, -15, -10, 0, CEILING1, [{ a: -14.2, b: -10.6, top: 2.9, bottom: 0.9 }]);
  b.span("facadeGlass", -28.01, 0.9, -14.2, -27.98, 2.9, -10.6);
  skin("z", west, -1, -10, 8, 4.2, CEILING1, [{ a: -12, b: -4, bottom: 4.9, top: 7.0 }]);
  skin("z", west, -1, -15, -10, 0, 0.01);
  b.span("facadeGlass", -28.01, 4.9, -9.99, -27.98, 7.0, -4);

  // ---------- Roof edge: a thin cantilevered roof plane with an oak soffit ----------
  const coping = (x0: number, z0: number, x1: number, z1: number) => {
    b.span("concrete", x0, CEILING1, z0, x1, ROOF + 0.2, z1, { tint: CONCRETE_TINT });
  };
  coping(-28.12, 14.62, 28.12, 15.12);
  coping(-28.12, -15.12, 28.12, -14.62);
  coping(-28.12, -14.62, -27.62, 14.62);
  coping(27.62, -14.62, 28.12, 14.62);
  const eave = { minX: -28.9, maxX: 28.9, minZ: -16.3, maxZ: 16.9 };
  for (const [x0, z0, x1, z1] of [
    [eave.minX, 15.12, eave.maxX, eave.maxZ], [eave.minX, eave.minZ, eave.maxX, -15.12],
    [eave.minX, -15.12, -28.12, 15.12], [28.12, -15.12, eave.maxX, 15.12],
  ]) {
    b.span("concrete", x0, ROOF - 0.1, z0, x1, ROOF + 0.2, z1, { tint: CONCRETE_TINT });
    b.span("oak", x0 + 0.01, ROOF - 0.13, z0 + 0.01, x1 - 0.01, ROOF - 0.1, z1 - 0.01, { tint: 0xb08a62 });
  }
  b.span("steel", eave.minX - 0.01, ROOF + 0.2, eave.minZ - 0.01, eave.maxX + 0.01, ROOF + 0.225, eave.minZ + 0.06);
  b.span("steel", eave.minX - 0.01, ROOF + 0.2, eave.maxZ - 0.06, eave.maxX + 0.01, ROOF + 0.225, eave.maxZ + 0.01);
  for (let x = -27; x <= 27; x += 2.7) {
    b.cyl("light", x, ROOF - 0.132, 16.1, 0.04, 0.004, { segments: 12 });
    b.cyl("light", x, ROOF - 0.132, -15.8, 0.04, 0.004, { segments: 12 });
  }
}

function buildStair(ctx: VillaContext): void {
  const b = ctx.b;
  b.zone = "gf-c";
  for (const s of STAIRS) {
    const steps = 22;
    const run = (s.bottom - s.top) / steps;
    for (let i = 0; i < steps; i++) {
      const y = (i + 1) * FLOOR1 / steps;
      const z = s.bottom - (i + 0.5) * run;
      // Thick oak treads cantilevered from the wall, each lit from beneath.
      b.span("oak", s.minX, y - 0.08, z - run / 2 - 0.015, s.maxX - 0.02, y, z + run / 2 + 0.015, { uvOffset: [i * 0.37, i * 0.21] });
      b.span("light", s.minX + 0.1, y - 0.082, z - 0.02, s.maxX - 0.15, y - 0.078, z + 0.02);
    }
    // The stringer hidden in the wall shows as a bronze line.
    for (let i = 0; i < steps; i++) {
      const y0 = i * FLOOR1 / steps;
      b.span("bronze", s.minX - 0.005, y0 - 0.02, s.bottom - (i + 1) * run, s.minX + 0.01, y0 + 0.2, s.bottom - i * run);
    }
    // Glass balustrade following the pitch, with a brass handrail.
    const pitch = Math.atan2(FLOOR1, s.bottom - s.top);
    const length = Math.hypot(FLOOR1, s.bottom - s.top);
    const mid = new THREE.Vector3(s.maxX - 0.02, FLOOR1 / 2 + 0.55, (s.top + s.bottom) / 2);
    b.box("glass", mid.x, mid.y, mid.z, 0.02, 1.0, length, { rx: pitch });
    b.box("brass", mid.x, mid.y + 0.53, mid.z, 0.055, 0.05, length + 0.1, { rx: pitch });
    b.box("steel", mid.x, mid.y - 0.5, mid.z, 0.05, 0.05, length, { rx: pitch });
    b.box("brass", s.minX + 0.04, mid.y + 0.38, mid.z, 0.04, 0.04, length, { rx: pitch });
    // Under the stair: a planted bed with a sculptural olive tree; the treads block walking beside them.
    b.span("marbleBlack", s.minX, 0, 5.4, s.maxX, 0.42, 9.6);
    b.span("soil", s.minX + 0.05, 0.42, 5.45, s.maxX - 0.05, 0.44, 9.55);
    ctx.block(0, s.minX, s.top, s.maxX + 0.05, s.bottom - 0.6);
    ctx.block(1, s.maxX - 0.03, s.top, s.maxX + 0.1, s.bottom);
  }
}

function buildRoof(ctx: VillaContext): void {
  const b = ctx.b;
  b.zone = "shell";
  const sky: Rect = { minX: -5.5, maxX: 5.5, minZ: 5.5, maxZ: 12 };
  const o = { tint: WALL_TINT };
  // Roof slab around the hall skylight.
  b.span("plaster", MAIN.minX + 0.35, CEILING1, MAIN.minZ + 0.35, MAIN.maxX - 0.35, ROOF, sky.minZ, o);
  b.span("plaster", MAIN.minX + 0.35, CEILING1, sky.maxZ, MAIN.maxX - 0.35, ROOF, MAIN.maxZ - 0.35, o);
  b.span("plaster", MAIN.minX + 0.35, CEILING1, sky.minZ, sky.minX, ROOF, sky.maxZ, o);
  b.span("plaster", sky.maxX, CEILING1, sky.minZ, MAIN.maxX - 0.35, ROOF, sky.maxZ, o);
  // Pale gravel ballast on top, held back from the parapet.
  for (const r of [
    { minX: -27.4, maxX: 27.4, minZ: -14.4, maxZ: sky.minZ - 0.4 }, { minX: -27.4, maxX: 27.4, minZ: sky.maxZ + 0.4, maxZ: 14.4 },
    { minX: -27.4, maxX: sky.minX - 0.4, minZ: sky.minZ - 0.4, maxZ: sky.maxZ + 0.4 }, { minX: sky.maxX + 0.4, maxX: 27.4, minZ: sky.minZ - 0.4, maxZ: sky.maxZ + 0.4 },
  ]) b.span("gravel", r.minX, ROOF, r.minZ, r.maxX, ROOF + 0.04, r.maxZ, { tint: 0xc9c5bd });
  // Skylight: a raised steel-framed glass lantern.
  const kerb = 0.35;
  for (const [x0, z0, x1, z1] of [[sky.minX - 0.3, sky.minZ - 0.3, sky.maxX + 0.3, sky.minZ], [sky.minX - 0.3, sky.maxZ, sky.maxX + 0.3, sky.maxZ + 0.3],
    [sky.minX - 0.3, sky.minZ, sky.minX, sky.maxZ], [sky.maxX, sky.minZ, sky.maxX + 0.3, sky.maxZ]]) {
    b.span("concrete", x0, ROOF, z0, x1, ROOF + kerb, z1, { tint: CONCRETE_TINT });
  }
  b.span("facadeGlass", sky.minX, ROOF + kerb, sky.minZ, sky.maxX, ROOF + kerb + 0.03, sky.maxZ);
  for (let x = sky.minX; x <= sky.maxX + 1e-3; x += (sky.maxX - sky.minX) / 5) b.span("blackMetal", x - 0.03, ROOF + kerb, sky.minZ, x + 0.03, ROOF + kerb + 0.08, sky.maxZ);
  // Light-well lining.
  for (const [x0, z0, x1, z1] of [[sky.minX, sky.minZ - 0.02, sky.maxX, sky.minZ], [sky.minX, sky.maxZ, sky.maxX, sky.maxZ + 0.02], [sky.minX - 0.02, sky.minZ, sky.minX, sky.maxZ], [sky.maxX, sky.minZ, sky.maxX + 0.02, sky.maxZ]]) {
    b.span("plaster", x0, CEILING1, z0, x1, ROOF + kerb, z1, o);
  }
  // Slim stainless flues from the fireplaces, and roof plant behind a screen.
  for (const [x, z] of [[8.5, -6], [-26, -8]]) {
    b.cyl("steel", x, ROOF + 0.9, z, 0.16, 1.8, { segments: 20 });
    b.cyl("steel", x, ROOF + 1.86, z, 0.24, 0.1, { segments: 20 });
  }
  b.span("blackMetal", 14, ROOF, -12, 22, ROOF + 1.3, -11.95);
  for (let x = 14.05; x < 22; x += 0.12) b.span("concrete", x, ROOF, -11.95, x + 0.05, ROOF + 1.3, -11.85, { tint: CONCRETE_TINT });
  // Solar panels, angled south.
  for (let i = 0; i < 6; i++) {
    const x = -24 + i * 2.2;
    b.box("blackMetal", x, ROOF + 0.45, -9, 2, 0.04, 1.6, { rx: -0.35 });
    b.box("facadeGlass", x, ROOF + 0.475, -9, 1.94, 0.01, 1.54, { rx: -0.35 });
  }
}

function buildSpaPavilion(ctx: VillaContext): void {
  const b = ctx.b;
  b.zone = "spa";
  const f = SPA, top = PAVILION_ROOF - 0.45;
  // Roof slab with a deep overhang and an oak-slatted ceiling.
  b.span("concrete", f.minX, top, f.minZ - 1.2, f.maxX + 1.2, PAVILION_ROOF, f.maxZ + 1.2, { tint: CONCRETE_TINT });
  b.span("steel", f.minX, PAVILION_ROOF, f.minZ - 1.22, f.maxX + 1.22, PAVILION_ROOF + 0.03, f.maxZ + 1.22);
  b.span("gravel", f.minX + 0.3, PAVILION_ROOF, f.minZ - 0.9, f.maxX + 0.9, PAVILION_ROOF + 0.035, f.maxZ + 0.9, { tint: 0xc9c5bd });
  for (let x = f.minX + 0.4; x < f.maxX + 1.1; x += 0.11) {
    b.span("oak", x, top - 0.06, f.minZ - 1.1, x + 0.06, top - 0.005, f.maxZ + 1.1, { uvOffset: [x * 3, 0] });
  }
  b.span("matte", f.minX, top - 0.004, f.minZ - 1.15, f.maxX + 1.15, top, f.maxZ + 1.15, { tint: 0x1c1a18 });
  // Glass walls between slim columns; the sliding wall opens south onto the pool terrace.
  const door = DOORS.find(d => d.exterior && d.minX > 30 && d.level === 0)!;
  curtain(b, "x", f.minZ + 0.05, f.minX + 0.2, f.maxX - 0.1, 0, top - 0.06, { pane: 2.9, fin: 0, outward: -1 });
  curtain(b, "x", f.maxZ - 0.05, f.minX + 0.2, f.maxX - 0.1, 0, top - 0.06, { pane: 2.9, fin: 0, skip: [[door.minX, door.maxX]] });
  curtain(b, "z", f.maxX - 0.05, f.minZ + 0.1, f.maxZ - 0.1, 0, top - 0.06, { pane: 2.5, fin: 0 });
  for (const [x, z] of [[f.maxX - 0.12, f.minZ + 0.12], [f.maxX - 0.12, f.maxZ - 0.12]]) {
    b.span("blackMetal", x - 0.12, 0, z - 0.12, x + 0.12, top, z + 0.12);
  }
  // Skylight strip over the pool.
  b.span("facadeGlass", 31.5, PAVILION_ROOF + 0.03, -7.6, 46.5, PAVILION_ROOF + 0.06, -5.4);
}

function buildOrangery(ctx: VillaContext): void {
  const b = ctx.b;
  b.zone = "orangery";
  const f = ORANGERY, eave = 4.2, lantern = 5.5;
  const door = DOORS.find(d => d.exterior && d.maxX < -40)!;
  const frame = (axis: "x" | "z", at: number, from: number, to: number, skip: [number, number][] = []) =>
    curtain(b, axis, at, from, to, 0, eave, { pane: 1.2, fin: 0.06, transoms: [0.6, 2.6, 3.4], mat: "glass", skip, outward: axis === "z" ? -1 : at > 0 ? 1 : -1 });
  frame("x", f.maxZ - 0.05, f.minX + 0.05, f.maxX);
  frame("x", f.minZ + 0.05, f.minX + 0.05, f.maxX);
  frame("z", f.minX + 0.05, f.minZ + 0.05, f.maxZ - 0.05, [[door.minZ, door.maxZ]]);
  // Low stone plinth wall under the glass, as in a classic orangery.
  for (const [x0, z0, x1, z1] of [[f.minX, f.maxZ - 0.25, f.maxX, f.maxZ], [f.minX, f.minZ, f.maxX, f.minZ + 0.25]]) b.span("travertine", x0, 0, z0, x1, 0.55, z1);
  b.span("travertine", f.minX, 0, f.minZ, f.minX + 0.25, 0.55, door.minZ);
  b.span("travertine", f.minX, 0, door.maxZ, f.minX + 0.25, 0.55, f.maxZ);
  // Flat glass roof with a raised lantern, all on black steel rafters.
  b.span("blackMetal", f.minX, eave, f.minZ, f.maxX, eave + 0.25, f.minZ + 0.2);
  b.span("blackMetal", f.minX, eave, f.maxZ - 0.2, f.maxX, eave + 0.25, f.maxZ);
  b.span("blackMetal", f.minX, eave, f.minZ, f.minX + 0.2, eave + 0.25, f.maxZ);
  const inner: Rect = { minX: f.minX + 3.2, maxX: f.maxX - 3.2, minZ: f.minZ + 3.6, maxZ: f.maxZ - 3.6 };
  for (let x = f.minX + 1.2; x < f.maxX; x += 1.2) b.span("blackMetal", x - 0.03, eave + 0.05, f.minZ, x + 0.03, eave + 0.2, f.maxZ);
  b.span("glass", f.minX, eave + 0.2, f.minZ, f.maxX, eave + 0.22, inner.minZ);
  b.span("glass", f.minX, eave + 0.2, inner.maxZ, f.maxX, eave + 0.22, f.maxZ);
  b.span("glass", f.minX, eave + 0.2, inner.minZ, inner.minX, eave + 0.22, inner.maxZ);
  b.span("glass", inner.maxX, eave + 0.2, inner.minZ, f.maxX, eave + 0.22, inner.maxZ);
  // Lantern: upright glass clerestory and a shallow hipped glass top.
  curtain(b, "x", inner.minZ, inner.minX, inner.maxX, eave + 0.22, lantern - 0.4, { pane: 1.2, fin: 0, mat: "glass" });
  curtain(b, "x", inner.maxZ, inner.minX, inner.maxX, eave + 0.22, lantern - 0.4, { pane: 1.2, fin: 0, mat: "glass" });
  curtain(b, "z", inner.minX, inner.minZ, inner.maxZ, eave + 0.22, lantern - 0.4, { pane: 1.2, fin: 0, mat: "glass" });
  curtain(b, "z", inner.maxX, inner.minZ, inner.maxZ, eave + 0.22, lantern - 0.4, { pane: 1.2, fin: 0, mat: "glass" });
  const cx = (inner.minX + inner.maxX) / 2, cz = (inner.minZ + inner.maxZ) / 2;
  const peak = new THREE.Vector3(cx, lantern + 0.6, cz);
  const ridge = (inner.maxX - inner.minX) / 2 - (inner.maxZ - inner.minZ) / 2;
  const ends = [new THREE.Vector3(cx - ridge, lantern + 0.6, cz), new THREE.Vector3(cx + ridge, lantern + 0.6, cz)];
  b.beam("blackMetal", ends[0], ends[1], 0.05, { square: true });
  for (const [x, z] of [[inner.minX, inner.minZ], [inner.maxX, inner.minZ], [inner.minX, inner.maxZ], [inner.maxX, inner.maxZ]]) {
    b.beam("blackMetal", new THREE.Vector3(x, lantern - 0.4, z), x < cx ? ends[0] : ends[1], 0.04, { square: true });
  }
  void peak;
  const roofGlass = new THREE.BufferGeometry();
  const y0 = lantern - 0.4, y1 = lantern + 0.6;
  const [a, c] = ends;
  roofGlass.setAttribute("position", new THREE.Float32BufferAttribute([
    inner.minX, y0, inner.maxZ, inner.maxX, y0, inner.maxZ, c.x, y1, c.z, inner.minX, y0, inner.maxZ, c.x, y1, c.z, a.x, y1, a.z,
    inner.maxX, y0, inner.minZ, inner.minX, y0, inner.minZ, a.x, y1, a.z, inner.maxX, y0, inner.minZ, a.x, y1, a.z, c.x, y1, c.z,
    inner.minX, y0, inner.minZ, inner.minX, y0, inner.maxZ, a.x, y1, a.z,
    inner.maxX, y0, inner.maxZ, inner.maxX, y0, inner.minZ, c.x, y1, c.z,
  ], 3));
  roofGlass.computeVertexNormals();
  b.add("glass", roofGlass);
  b.span("blackMetal", inner.minX - 0.05, lantern - 0.42, inner.minZ - 0.05, inner.maxX + 0.05, lantern - 0.38, inner.maxZ + 0.05);
}

function buildExteriorDoors(ctx: VillaContext): void {
  // Front: a 3.4 m oak pivot door with a long brass pull.
  const front = part(ctx, b => {
    const w = 2.42, h = 3.4, t = 0.11, pivot = 0.62;
    b.span("oak", -pivot, 0.01, -t / 2, w - pivot, h, t / 2, { turn: true });
    for (let x = -pivot + 0.18; x < w - pivot - 0.1; x += 0.18) b.span("matte", x - 0.006, 0.05, t / 2, x + 0.006, h - 0.05, t / 2 + 0.004, { tint: 0x3a2a1c });
    for (const side of [-1, 1]) {
      const z = side * (t / 2 + 0.07);
      b.cyl("brass", w - pivot - 0.32, 1.2, z, 0.018, 1.7, { segments: 16 });
      for (const y of [0.45, 1.95]) b.beam("brass", new THREE.Vector3(w - pivot - 0.32, y, side * t / 2), new THREE.Vector3(w - pivot - 0.32, y, z), 0.012);
    }
  });
  front.position.set(-1.21 + 0.62, 0, 15 - EXTERIOR_WALL / 2 - 0.05);
  moving(ctx, new THREE.Vector3(0, 0, 15), 0, 4.2, t => { front.rotation.y = -t * 1.35; });
  ctx.b.zone = "shell";
  ctx.b.span("blackMetal", -1.3, 0, 14.78, -1.21, 3.46, 14.9);
  ctx.b.span("blackMetal", 1.21, 0, 14.78, 1.3, 3.46, 14.9);
  ctx.b.span("blackMetal", -1.3, 3.4, 14.78, 1.3, 3.46, 14.9);

  // Sliding glass walls: panels glide behind their neighbours.
  const slide = (d: Door, y0: number, height: number, zPlane: number, panels: number) => {
    const width = (d.maxX - d.minX) / panels;
    const groups: THREE.Group[] = [];
    for (let i = 0; i < panels; i++) {
      groups.push(part(ctx, b => {
        b.span("glass", -width / 2 + 0.03, 0.03, -0.012, width / 2 - 0.03, height - 0.03, 0.012);
        b.span("blackMetal", -width / 2, 0, -0.03, width / 2, 0.05, 0.03);
        b.span("blackMetal", -width / 2, height - 0.05, -0.03, width / 2, height, 0.03);
        b.span("blackMetal", -width / 2, 0, -0.03, -width / 2 + 0.05, height, 0.03);
        b.span("blackMetal", width / 2 - 0.05, 0, -0.03, width / 2, height, 0.03);
        b.span("steel", width / 2 - 0.12, 0.9, 0.03, width / 2 - 0.1, 1.5, 0.06);
      }));
    }
    const center = new THREE.Vector3((d.minX + d.maxX) / 2, y0, zPlane);
    ctx.b.zone = "shell";
    ctx.b.span("steel", d.minX - width, y0 - 0.005, zPlane - 0.05, d.maxX + width, y0 + 0.008, zPlane + 0.05);
    moving(ctx, center, d.level, 4.5, t => {
      groups.forEach((g, i) => {
        const home = d.minX + (i + 0.5) * width;
        const dir = home < center.x ? -1 : 1;
        g.position.set(home + dir * t * width * 0.96, y0, zPlane + (i % 2 ? 0.07 : -0.07) * -1);
      });
    });
  };
  const salon = DOORS.find(d => d.exterior && d.level === 0 && d.axis === "z" && d.minZ < -14)!;
  slide(salon, 0, CEILING0 - 0.02, -15 + 0.12, 2);
  const spa = DOORS.find(d => d.exterior && d.level === 0 && d.minX > 30)!;
  slide(spa, 0, PAVILION_ROOF - 0.55, SPA.maxZ - 0.12, 2);
  const balcony = DOORS.find(d => d.exterior && d.level === 1)!;
  slide(balcony, FLOOR1, CEILING1 - FLOOR1 - 0.02, -15 + 0.12, 2);

  // Orangery: glazed double doors swinging out to the garden.
  const o = DOORS.find(d => d.exterior && d.maxX < -40)!;
  const leaves = [-1, 1].map(side => {
    const g = part(ctx, b => {
      const w = (o.maxZ - o.minZ) / 2;
      b.span("glass", -0.012, 0.05, side > 0 ? -w + 0.05 : 0.05, 0.012, 2.95, side > 0 ? -0.05 : w - 0.05);
      for (const [y0, y1] of [[0, 0.06], [2.94, 3.0], [1.45, 1.5]]) b.span("blackMetal", -0.03, y0, side > 0 ? -w : 0, 0.03, y1, side > 0 ? 0 : w);
      for (const z of side > 0 ? [-w, -w / 2, -0.05] : [0, w / 2, w - 0.05]) b.span("blackMetal", -0.03, 0, z, 0.03, 3.0, z + 0.05);
      b.cyl("brass", 0.06, 1.1, side > 0 ? -0.12 : 0.12, 0.012, 0.3, { segments: 10 });
    });
    g.position.set(ORANGERY.minX + 0.05, 0, side > 0 ? o.maxZ : o.minZ);
    return { g, side };
  });
  moving(ctx, new THREE.Vector3(ORANGERY.minX, 0, 0), 0, 3.6, t => {
    for (const { g, side } of leaves) g.rotation.y = side * t * 1.4;
  });
}

/** Interior doors stand open; leaves rest against the wall beside each opening. */
function buildInteriorDoors(ctx: VillaContext): void {
  const b = ctx.b;
  for (const d of DOORS) {
    if (d.exterior || d.kind === "open") continue;
    const y = d.level === 1 ? FLOOR1 : 0;
    const top = doorTop(d);
    const along = d.axis === "z" ? "x" : "z";
    const a = along === "x" ? d.minX : d.minZ, c = along === "x" ? d.maxX : d.maxZ;
    const at = d.axis === "z" ? (d.minZ + d.maxZ) / 2 : (d.minX + d.maxX) / 2;
    b.zone = zoneOf(d.level, along === "x" ? (a + c) / 2 : at);
    const t = INTERIOR_WALL;
    // Bronze-lined reveal.
    const lining = (p0: number, p1: number, y0: number, y1: number, d0: number, d1: number) => along === "x"
      ? b.span("bronze", p0, y0, at + d0, p1, y1, at + d1)
      : b.span("bronze", at + d0, y0, p0, at + d1, y1, p1);
    lining(a, a + 0.012, y, top, -t / 2 - 0.004, t / 2 + 0.004);
    lining(c - 0.012, c, y, top, -t / 2 - 0.004, t / 2 + 0.004);
    lining(a, c, top - 0.012, top, -t / 2 - 0.004, t / 2 + 0.004);
    const leaves = d.kind === "glass" || c - a > 1.4 ? 2 : 1;
    const w = (c - a) / leaves;
    for (let i = 0; i < leaves; i++) {
      const hinge = i === 0 ? a : c;
      const dir = i === 0 ? 1 : -1;
      // Opened about 95 degrees into the side the door swings to.
      const side = d.axis === "z" ? (at > 0 ? -1 : 1) : (at > 0 ? 1 : -1);
      const angle = dir * side * 1.66;
      const m = new THREE.Matrix4();
      const hx = along === "x" ? hinge : at, hz = along === "x" ? at : hinge;
      const baseAngle = along === "x" ? 0 : -Math.PI / 2;
      m.makeRotationY(baseAngle + angle).setPosition(hx, y, hz);
      b.within(m, () => {
        const x0 = dir > 0 ? 0.02 : -w + 0.02, x1 = dir > 0 ? w - 0.02 : -0.02;
        if (d.kind === "glass") {
          b.span("glass", x0 + 0.05, 0.06, -0.01, x1 - 0.05, top - y - 0.06, 0.01);
          for (const [p0, p1] of [[x0, x0 + 0.05], [x1 - 0.05, x1]]) b.span("blackMetal", p0, 0, -0.025, p1, top - y - 0.01, 0.025);
          for (const yy of [0, (top - y) / 2 - 0.02, top - y - 0.06]) b.span("blackMetal", x0, yy, -0.025, x1, yy + 0.05, 0.025);
        } else {
          b.span("oak", x0, 0.008, -0.022, x1, top - y - 0.008, 0.022, { turn: true, uvOffset: [d.minX, d.minZ] });
          const hx2 = dir > 0 ? x1 - 0.09 : x0 + 0.09;
          for (const s of [-1, 1]) {
            b.span("brass", hx2 - 0.01, 1.02, s * 0.022, hx2 + 0.01, 1.06, s * 0.07);
            b.span("brass", hx2 - (dir > 0 ? 0.14 : -0.002), 1.03, s * 0.06, hx2 + (dir > 0 ? 0.002 : 0.14), 1.05, s * 0.072);
          }
        }
      });
    }
  }
}

/** Does a room or a void cover this point (used by builders that must stay clear of walls)? */
export function roomRect(id: string): Rect {
  const r = ROOMS.find(room => room.id === id);
  if (!r) throw new Error(`Inget rum heter ${id}.`);
  return r;
}

export function inVoid(x: number, z: number): boolean {
  return VOIDS.some(v => inRect(v, x, z));
}
