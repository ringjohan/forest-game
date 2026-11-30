/**
 * Villa Granås: a modern luxury villa on its own walled estate on the hillside north of Björkby.
 * Everything here is plain data in the villa's local frame (metres, x east, z south, y up from the
 * ground floor), shared by the terrain generator, the renderer, collision and the tests.
 */

/** The walled estate in world coordinates: a level plateau blended into the hillside. */
export const ESTATE = { x: 0, z: -139, halfX: 64, halfZ: 35, ground: 2, blend: 16 } as const;
/** World position of the villa's origin (centre of the main house, ground floor level). */
export const VILLA = { x: 0, z: -150 } as const;
/** Gate in the south wall, where the avenue from Björkby arrives. */
export const ESTATE_GATE = { x: 0, z: ESTATE.z + ESTATE.halfZ, half: 4 } as const;
/** The avenue: branches off the Sjögläntan path just north-east of Björkby. */
export const ESTATE_AVENUE = [{ x: 10, z: -23 }, { x: 8, z: -50 }, { x: 3, z: -78 }, { x: 0, z: ESTATE_GATE.z + 2 }] as const;

export const FLOOR1 = 4.0;
export const CEILING0 = 3.6;
export const CEILING1 = 7.3;
export const ROOF = 7.75;
export const PAVILION_ROOF = 4.95;
export const EXTERIOR_WALL = 0.35;
export const INTERIOR_WALL = 0.2;

export type Level = 0 | 1;
export interface Rect { minX: number; maxX: number; minZ: number; maxZ: number }
export interface Room extends Rect { id: string; name: string; level: Level; floor: string }
/** A doorway: a narrow walkable passage through a wall, walked through along `axis`. */
export interface Door extends Rect { level: Level; axis: "x" | "z"; kind: "open" | "swing" | "slide" | "pivot" | "glass"; exterior?: boolean }
export interface Stair extends Rect { level: Level; bottom: number; top: number }

const rect = (minX: number, maxX: number, minZ: number, maxZ: number): Rect => ({ minX, maxX, minZ, maxZ });

/** Outer walls of the main house and the two single-storey pavilions. */
export const MAIN = rect(-28, 28, -15, 15);
export const SPA = rect(28, 52, -13, 7);
export const ORANGERY = rect(-46, -28, -10, 8);
export const FOOTPRINTS: readonly Rect[] = [MAIN, SPA, ORANGERY];
/** The indoor pool in the spa and the outdoor pool on the terrace south of it. */
export const SPA_POOL = rect(31, 47, -9, -4);
export const OUTDOOR_POOL = rect(33, 55, 11, 17);
/** Basins dug into the ground: the terrain drops away beneath them (with a margin hidden under decks). */
export const SUNKEN: readonly Rect[] = [SPA_POOL, OUTDOOR_POOL];
/** The cantilevered balcony in front of the master bedroom. */
export const BALCONY = rect(5.3, 18.7, -17.6, -15);
/** Entrance canopy over the forecourt. */
export const CANOPY = rect(-9, 9, 15, 21);

const IN = 27.65;
const FRONT = 14.65;
const BACK = -14.65;
const SPINE = 2.4;

export const ROOMS: readonly Room[] = [
  { id: "hall", name: "Entréhallen", level: 0, floor: "marble", ...rect(-7.9, 7.9, 2.6, FRONT) },
  { id: "gallery", name: "Konstgalleriet", level: 0, floor: "marble", ...rect(-IN, IN, -SPINE, SPINE) },
  { id: "ballroom", name: "Balsalen", level: 0, floor: "herringbone", ...rect(-IN, -8.1, 2.6, FRONT) },
  { id: "library", name: "Biblioteket", level: 0, floor: "oakFloor", ...rect(8.1, IN, 2.6, FRONT) },
  { id: "kitchen", name: "Köket", level: 0, floor: "travertine", ...rect(-IN, -18.1, BACK, -2.6) },
  { id: "wine", name: "Vinkällaren", level: 0, floor: "marbleBlack", ...rect(-17.9, -14.1, BACK, -2.6) },
  { id: "dining", name: "Matsalen", level: 0, floor: "herringbone", ...rect(-13.9, -5.1, BACK, -2.6) },
  { id: "salon", name: "Salongen", level: 0, floor: "herringbone", ...rect(-4.9, 8.9, BACK, -2.6) },
  { id: "billiard", name: "Biljard- och cigarrummet", level: 0, floor: "oakFloor", ...rect(9.1, 18.9, BACK, -2.6) },
  { id: "office", name: "Arbetsrummet", level: 0, floor: "oakFloor", ...rect(19.1, IN, BACK, -2.6) },
  { id: "spa", name: "Poolen och spat", level: 0, floor: "travertine", ...rect(28.35, 51.65, -12.65, 6.65) },
  { id: "orangery", name: "Orangeriet", level: 0, floor: "travertine", ...rect(-45.65, -28.35, -9.65, 7.65) },
  { id: "landing", name: "Övre hallen", level: 1, floor: "marble", ...rect(-IN, IN, -SPINE, SPINE) },
  { id: "stairtop", name: "Övre hallen", level: 1, floor: "marble", ...rect(-7.9, -5.7, 2.4, 4.05) },
  { id: "guest1", name: "Gästrummet Tallen", level: 1, floor: "oakFloor", ...rect(-IN, -18.1, BACK, -2.6) },
  { id: "guest2", name: "Gästrummet Björken", level: 1, floor: "oakFloor", ...rect(-17.9, -8.1, BACK, -2.6) },
  { id: "cinema", name: "Biografen", level: 1, floor: "carpet", ...rect(-7.9, 4.9, BACK, -2.6) },
  { id: "master", name: "Mastersviten", level: 1, floor: "oakFloor", ...rect(5.1, 18.9, BACK, -2.6) },
  { id: "bath", name: "Marmorbadrummet", level: 1, floor: "marble", ...rect(19.1, IN, BACK, -2.6) },
  { id: "librarygallery", name: "Biblioteksgalleriet", level: 1, floor: "oakFloor", ...rect(8.1, IN, 2.6, 4.3) },
  { id: "librarygallery", name: "Biblioteksgalleriet", level: 1, floor: "oakFloor", ...rect(25.95, IN, 2.6, FRONT) },
  { id: "balcony", name: "Balkongen", level: 1, floor: "travertine", ...rect(BALCONY.minX, BALCONY.maxX, BALCONY.minZ, -15.3) },
];

const door = (level: Level, axis: "x" | "z", at: number, from: number, to: number, kind: Door["kind"], exterior = false, depth = 0.55): Door => axis === "z"
  ? { level, axis, kind, exterior, minX: from, maxX: to, minZ: at - depth, maxZ: at + depth }
  : { level, axis, kind, exterior, minX: at - depth, maxX: at + depth, minZ: from, maxZ: to };

export const DOORS: readonly Door[] = [
  // Ground floor.
  door(0, "z", 15 - EXTERIOR_WALL / 2, -1.25, 1.25, "pivot", true, 0.9),
  door(0, "z", 2.5, -7.9, 7.9, "open"),
  door(0, "z", 2.5, -19.6, -16.4, "swing"),
  door(0, "x", -8, 12, 14.2, "open"),
  door(0, "z", 2.5, 16.4, 19.6, "glass"),
  door(0, "x", 8, 8, 11, "glass"),
  door(0, "z", -2.5, -24, -22, "swing"),
  door(0, "x", -18, -9.2, -7.2, "glass"),
  door(0, "x", -14, -9.2, -7.2, "glass"),
  door(0, "z", -2.5, -11.6, -7.6, "open"),
  door(0, "x", -5, -12.5, -5, "open"),
  door(0, "z", -2.5, -1, 5, "open"),
  door(0, "z", -2.5, 12.6, 15.4, "swing"),
  door(0, "x", 9, -10.4, -8.4, "swing"),
  door(0, "z", -2.5, 22.4, 24.4, "swing"),
  door(0, "x", 28, -1.3, 1.3, "glass", false, 0.7),
  door(0, "x", -28, -1.3, 1.3, "glass", false, 0.7),
  door(0, "z", -15 + EXTERIOR_WALL / 2, -1.5, 5.5, "slide", true, 0.9),
  door(0, "z", 7 - EXTERIOR_WALL / 2, 36, 42, "slide", true, 0.9),
  door(0, "x", -46 + EXTERIOR_WALL / 2, -1.4, 1.4, "glass", true, 0.9),
  // Upper floor.
  door(1, "z", 2.4, -7.9, -5.7, "open", false, 0.45),
  door(1, "z", -2.5, -24, -22, "swing"),
  door(1, "z", -2.5, -14, -12, "swing"),
  door(1, "z", -2.5, 1.6, 3.8, "swing"),
  door(1, "z", -2.5, 8.2, 10.8, "swing"),
  door(1, "x", 19, -5.4, -3.2, "swing"),
  door(1, "z", 2.5, 13, 15, "glass"),
  door(1, "z", -15 + EXTERIOR_WALL / 2, 9, 15, "slide", true, 0.9),
];

/** The floating stair along the hall's west wall: treads rise from z = bottom to z = top. */
export const STAIRS: readonly Stair[] = [
  { level: 0, minX: -7.9, maxX: -5.9, minZ: 4.0, maxZ: 11.2, bottom: 11.2, top: 4.0 },
];

/** Double-height spaces: no upper floor slab here. */
export const VOIDS: readonly Rect[] = [rect(-IN, -8.1, 2.6, FRONT), rect(-7.9, 7.9, 2.6, FRONT), rect(8.1, 25.95, 4.3, FRONT)];

/** Glazed stretches of the outer walls per level (light sources for the daylight bake). */
export interface Glazing { level: Level; x1: number; z1: number; x2: number; z2: number }
const glaze = (level: Level, x1: number, z1: number, x2: number, z2: number): Glazing => ({ level, x1, z1, x2, z2 });
export const GLAZING: readonly Glazing[] = [
  // Front: the ballroom and hall are glazed full height; the library has tall slot windows.
  glaze(0, -27.6, 15, -8.4, 15), glaze(1, -27.6, 15, -8.4, 15),
  glaze(0, -7.6, 15, 7.6, 15), glaze(1, -7.6, 15, 7.6, 15),
  ...[10, 14, 18, 22, 26].flatMap(x => [glaze(0, x - 0.6, 15, x + 0.6, 15), glaze(1, x - 0.6, 15, x + 0.6, 15)]),
  // Back: the garden rooms open onto the terrace; upstairs, guest rooms and the master suite.
  glaze(0, -27.4, -15, 27.4, -15),
  glaze(1, -27.4, -15, -8.6, -15), glaze(1, 5.6, -15, 27.4, -15),
  // Gable windows.
  glaze(0, -28, -14.2, -28, -10.6), glaze(1, -28, -12, -28, -4), glaze(1, 28, -12, 28, -4),
  glaze(0, -28, 9, -28, 13), glaze(1, -28, 9, -28, 13),
  // The pavilions are glass boxes.
  glaze(0, 28.4, 7, 51.6, 7), glaze(0, 52, -12.6, 52, 6.6), glaze(0, 28.4, -13, 51.6, -13),
  glaze(0, -45.6, 8, -28.4, 8), glaze(0, -46, -9.6, -46, 7.6), glaze(0, -45.6, -10, -28.4, -10),
];

/** A room's floor area carried out to its building's outer wall line where it meets the facade. */
export function toFacade(room: Rect): Rect {
  const f = FOOTPRINTS.find(f => room.minX >= f.minX - 0.01 && room.maxX <= f.maxX + 0.01 && room.minZ >= f.minZ - 0.01 && room.maxZ <= f.maxZ + 0.01);
  if (!f) return room;
  const reach = (edge: number, wall: number) => Math.abs(edge - wall) < 0.4 ? wall - Math.sign(wall - edge) * 0.01 : edge;
  return { minX: reach(room.minX, f.minX), maxX: reach(room.maxX, f.maxX), minZ: reach(room.minZ, f.minZ), maxZ: reach(room.maxZ, f.maxZ) };
}

export function inRect(r: Rect, x: number, z: number, margin = 0): boolean {
  return x >= r.minX - margin && x <= r.maxX + margin && z >= r.minZ - margin && z <= r.maxZ + margin;
}

/** A rectangle minus holes, as a few rectangles (split on every hole edge, merged along x). */
export function subtractRects(r: Rect, holes: readonly Rect[]): Rect[] {
  const xs = [...new Set([r.minX, r.maxX, ...holes.flatMap(h => [h.minX, h.maxX])].filter(x => x >= r.minX && x <= r.maxX))].sort((a, b) => a - b);
  const zs = [...new Set([r.minZ, r.maxZ, ...holes.flatMap(h => [h.minZ, h.maxZ])].filter(z => z >= r.minZ && z <= r.maxZ))].sort((a, b) => a - b);
  const out: Rect[] = [];
  for (let j = 0; j < zs.length - 1; j++) {
    let start: number | null = null;
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
      const hole = holes.some(h => cx > h.minX && cx < h.maxX && cz > h.minZ && cz < h.maxZ);
      if (!hole && start === null) start = xs[i];
      if ((hole || i === xs.length - 2) && start !== null) {
        out.push({ minX: start, maxX: hole ? xs[i] : xs[i + 1], minZ: zs[j], maxZ: zs[j + 1] });
        start = null;
      }
    }
  }
  return out;
}

/** Height of the estate's terrain relative to its ground level at a world point (for the forest's height field). */
export function estateTerrain(x: number, z: number): { weight: number; depth: number } {
  const dx = Math.max(ESTATE.x - ESTATE.halfX - x, 0, x - ESTATE.x - ESTATE.halfX);
  const dz = Math.max(ESTATE.z - ESTATE.halfZ - z, 0, z - ESTATE.z - ESTATE.halfZ);
  const t = Math.min(1, Math.hypot(dx, dz) / ESTATE.blend);
  const weight = 1 - t * t * (3 - 2 * t);
  const lx = x - VILLA.x, lz = z - VILLA.z;
  // A few centimetres below the floors and lawns, and deep under the pools.
  const depth = SUNKEN.some(s => inRect(s, lx, lz, 1.6)) ? -1.9 : -0.08;
  return { weight, depth };
}

/** Is the whole circle inside the rectangle? */
export function containsCircle(r: Rect, x: number, z: number, radius: number): boolean {
  return x - radius >= r.minX && x + radius <= r.maxX && z - radius >= r.minZ && z + radius <= r.maxZ;
}

export function circleTouchesRect(r: Rect, x: number, z: number, radius: number): boolean {
  const dx = Math.max(r.minX - x, 0, x - r.maxX);
  const dz = Math.max(r.minZ - z, 0, z - r.maxZ);
  return dx * dx + dz * dz < radius * radius;
}

export function stairAt(level: Level, x: number, z: number): Stair | undefined {
  return STAIRS.find(s => inRect(s, x, z) && (level === s.level || level === s.level + 1));
}

/** Height of a stair tread line at z (0 at the bottom, FLOOR1 at the top). */
export function stairHeight(stair: Stair, z: number): number {
  const t = Math.min(1, Math.max(0, (z - stair.bottom) / (stair.top - stair.bottom)));
  return t * FLOOR1;
}

export function roomAt(level: Level, x: number, z: number): Room | undefined {
  return ROOMS.find(r => r.level === level && inRect(r, x, z, 0.25));
}

/**
 * Can a body of this radius stand here on this level (local frame)? Ground-floor points clear of
 * every footprint are outdoors and left to the caller; inside, the body must fit within a room or
 * through a doorway, which is how walls are solid without a list of wall boxes.
 */
export function walkable(level: Level, x: number, z: number, radius: number): boolean | "outside" {
  if (level === 0 && !FOOTPRINTS.some(f => circleTouchesRect(f, x, z, radius))) return "outside";
  const between = (s: Rect) => x - radius >= s.minX && x + radius <= s.maxX;
  // On the treads the body stays between the wall and the balustrade; it leaves only at the ends.
  const stair = STAIRS.find(s => inRect(s, x, z));
  if (stair) return between(stair);
  if (ROOMS.some(r => r.level === level && containsCircle(r, x, z, radius))) return true;
  if (DOORS.some(d => d.level === level && (d.axis === "z"
    ? x - radius >= d.minX - 0.02 && x + radius <= d.maxX + 0.02 && z >= d.minZ && z <= d.maxZ
    : z - radius >= d.minZ - 0.02 && z + radius <= d.maxZ + 0.02 && x >= d.minX && x <= d.maxX))) return true;
  // Stepping off either end of the stair while the body still overlaps the treads.
  return STAIRS.some(s => between(s) && (level === s.level
    ? Math.abs(z - s.bottom) <= radius + 0.1
    : Math.abs(z - s.top) <= radius + 0.1));
}
