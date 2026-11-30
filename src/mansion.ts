import * as THREE from "three";
import { Builder, OUTDOOR_BIT, VILLA_LAMPS, VILLA_ROOMS, indoorUniforms, material, setNightGlow } from "./mansion-kit";
import type { Mat } from "./mansion-kit";
import {
  CEILING0, CEILING1, ESTATE, FLOOR1, FOOTPRINTS, GLAZING, MAIN, ROOF, PAVILION_ROOF, ROOMS, DOORS, STAIRS, SUNKEN, VILLA, VOIDS,
  circleTouchesRect, inRect, roomAt, stairAt, stairHeight, toFacade, walkable,
} from "./mansion-layout";
import type { Level, Rect, Room } from "./mansion-layout";
import { buildShell } from "./mansion-shell";
import type { MovingDoor } from "./mansion-shell";
import { buildGrounds } from "./mansion-grounds";
import { furnishRooms } from "./mansion-rooms";

/** A lamp position in the villa that the shared light pool can light. */
/** A rectangle, or the circle inscribed in it when `round`. */
interface Obstacle { level: Level; rect: Rect; round?: boolean }

function hits(o: Obstacle, x: number, z: number, radius: number): boolean {
  if (!o.round) return circleTouchesRect(o.rect, x, z, radius);
  const r = (o.rect.maxX - o.rect.minX) / 2;
  return Math.hypot(x - (o.rect.minX + r), z - (o.rect.minZ + o.rect.maxZ) / 2) < r + radius;
}

export interface Fixture { position: THREE.Vector3; color: THREE.Color; intensity: number; distance: number; level: Level }

/** Everything room and furniture builders need: the geometry builder plus collision and lamps. */
export class VillaContext {
  readonly b = new Builder();
  readonly obstacles: Obstacle[] = [];
  readonly fixtures: Fixture[] = [];
  readonly doors: MovingDoor[] = [];
  readonly animated: ((elapsed: number, dt: number) => void)[] = [];
  readonly group = new THREE.Group();

  /** Blocks walking over a rectangle given in the current builder frame (any rotation). */
  block(level: Level, x0: number, z0: number, x1: number, z1: number): void {
    const corners = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => this.b.point(x, 0, z));
    this.obstacles.push({
      level,
      rect: {
        minX: Math.min(...corners.map(c => c.x)), maxX: Math.max(...corners.map(c => c.x)),
        minZ: Math.min(...corners.map(c => c.z)), maxZ: Math.max(...corners.map(c => c.z)),
      },
    });
  }

  /** Blocks walking into a round basin or pit centred in the current builder frame. */
  blockRound(level: Level, x: number, z: number, r: number): void {
    const c = this.b.point(x, 0, z);
    this.obstacles.push({ level, rect: { minX: c.x - r, maxX: c.x + r, minZ: c.z - r, maxZ: c.z + r }, round: true });
  }

  /** A lamp the light pool may light, at a point in the current builder frame. */
  lamp(level: Level, x: number, y: number, z: number, intensity = 6, distance = 9, color: THREE.ColorRepresentation = 0xffd7a6): void {
    this.fixtures.push({ position: this.b.point(x, y, z), color: new THREE.Color(color), intensity, distance, level });
  }
}

const POOL = VILLA_LAMPS;
/** Rooms that share light: the double-height voids look onto the galleries above them. */
const LIGHT_LINKS: [string, string][] = [["hall", "landing"], ["hall", "stairtop"], ["library", "librarygallery"]];
const CELL = 0.5;
const BAKE = { minX: -47, maxX: 53, minZ: -19, maxZ: 17 };
/** Beds in the villa frame: centre, the direction the head lies in, half width. */
/** Reflection probes for the mirrors, in villa coordinates (y above the ground floor). */
const PROBES: { mat: Mat; at: [number, number, number] }[] = [
  { mat: "mirror", at: [-18, 2.2, 7.5] },
  { mat: "mirrorBar", at: [14.5, 1.6, -8.6] },
  { mat: "mirrorBath", at: [23.5, FLOOR1 + 1.6, -8.0] },
];

const BEDS = [
  { name: "mastersviten", level: 1 as Level, x: 14.5, z: -3.92, hx: 0, hz: 1, half: 1.05 },
  { name: "gästrummet Tallen", level: 1 as Level, x: -19.32, z: -8.6, hx: 1, hz: 0, half: 0.9 },
  { name: "gästrummet Björken", level: 1 as Level, x: -16.68, z: -8.6, hx: -1, hz: 0, half: 0.9 },
];

/**
 * Villa Granås: the house, its pavilions and grounds as one object in the world. It answers
 * collision and floor height queries (two floors joined by the hall stair), lights the rooms near
 * the player from a small pool of lamps evaluated only in its own materials, and opens its glass
 * doors as the player approaches.
 */
export class Mansion {
  readonly group = new THREE.Group();
  /** The floor the player is on (0 ground floor, 1 upper floor). */
  level: Level = 0;
  private readonly obstacles: Obstacle[];
  private readonly fixtures: Fixture[];
  private readonly doors: MovingDoor[];
  private readonly animated: ((elapsed: number, dt: number) => void)[];
  private readonly assigned: (Fixture | null)[] = Array(POOL).fill(null);
  /** Per fixture: the rooms (mask bits into the shader's room table) its light reaches. */
  private readonly lampMasks = new Map<Fixture, number>();
  private readonly zones = new Map<string, THREE.Group>();
  private readonly local = new THREE.Vector3();
  private readonly probes: { material: THREE.MeshStandardMaterial; camera: THREE.CubeCamera; target: THREE.WebGLCubeRenderTarget }[] = [];
  private probeNext = 0;
  private probeDay = -1;
  private probePending = 0;

  constructor() {
    this.group.name = "Villa Granås";
    this.group.position.set(VILLA.x, ESTATE.ground, VILLA.z);
    const ctx = new VillaContext();
    buildShell(ctx);
    buildGrounds(ctx);
    furnishRooms(ctx);
    for (const [name, zone] of ctx.b.build()) {
      this.zones.set(name, zone);
      this.group.add(zone);
    }
    this.group.add(ctx.group);
    this.obstacles = ctx.obstacles;
    this.fixtures = ctx.fixtures;
    this.doors = ctx.doors;
    this.animated = ctx.animated;
    this.setupLampRooms();
    this.bakeDaylight();
  }

  /** World → villa frame. */
  private toLocal(x: number, z: number): { x: number; z: number } {
    return { x: x - VILLA.x, z: z - VILLA.z };
  }

  /**
   * Follows the player's floor. It changes only on the stair, so a jump in the double-height hall
   * never lands on a floor that is not there, and leaving the house resets it to the ground floor.
   */
  track(x: number, z: number, y: number): void {
    const p = this.toLocal(x, z);
    const stair = STAIRS.find(s => inRect(s, p.x, p.z));
    if (stair) this.level = stairHeight(stair, p.z) > FLOOR1 / 2 ? 1 : 0;
    else if (!this.covers(x, z, 0.5)) this.level = 0;
    else if (y - ESTATE.ground < FLOOR1 * 0.5) this.level = 0;
  }

  /** Does the villa's own floor plan govern a body here (it touches the house or, upstairs, the balcony)? */
  covers(x: number, z: number, radius: number): boolean {
    const p = this.toLocal(x, z);
    if (FOOTPRINTS.some(f => circleTouchesRect(f, p.x, p.z, radius))) return true;
    return this.level === 1;
  }

  /** Is the world point inside the house itself (not on the terrace or balcony)? */
  inside(x: number, z: number, y: number): boolean {
    const room = this.roomFor(x, z, y);
    return room !== undefined && room.id !== "balcony";
  }

  /**
   * The room a body at this point is in. The whole stair belongs to the hall, and a body in a
   * doorway still counts as in the room it is passing through (the widest wall gap is 0.7 m).
   */
  private roomFor(x: number, z: number, y: number): Room | undefined {
    const p = this.toLocal(x, z);
    if (STAIRS.some(s => inRect(s, p.x, p.z))) return ROOMS.find(r => r.id === "hall");
    const level = this.levelAt(y);
    return roomAt(level, p.x, p.z) ?? ROOMS.find(r => r.level === level && inRect(r, p.x, p.z, 0.4));
  }

  levelAt(worldY: number): Level {
    return worldY - ESTATE.ground > FLOOR1 * 0.5 ? 1 : 0;
  }

  /** Floor height under a world point on the player's current floor. */
  heightAt(x: number, z: number, level: Level = this.level): number {
    const p = this.toLocal(x, z);
    const stair = stairAt(level, p.x, p.z);
    if (stair) return ESTATE.ground + stairHeight(stair, p.z);
    return ESTATE.ground + (level === 1 ? FLOOR1 : 0);
  }

  /** Walls, balustrades and furniture for the player on a floor (world coordinates). */
  blocked(x: number, z: number, radius: number, level: Level = this.level): boolean {
    const p = this.toLocal(x, z);
    const ok = walkable(level, p.x, p.z, radius);
    if (ok === false) return true;
    // The stair has its own rule: between the wall and the balustrade, whatever lies beside it.
    if (STAIRS.some(s => inRect(s, p.x, p.z))) return false;
    return this.obstacles.some(o => o.level === level && hits(o, p.x, p.z, radius));
  }

  /** The house as a solid block plus the garden's walls, pools and planting, for everyone outdoors. */
  outdoorBlocked(x: number, z: number, radius: number): boolean {
    const p = this.toLocal(x, z);
    if (Math.abs(p.x) > 80 || Math.abs(p.z) > 70) return false;
    if (FOOTPRINTS.some(f => circleTouchesRect(f, p.x, p.z, radius))) return true;
    return this.obstacles.some(o => o.level === 0 && hits(o, p.x, p.z, radius));
  }

  /** Solid parts of the building for cameras, arrows and aircraft (world coordinates). */
  solidAt(x: number, y: number, z: number, radius: number): boolean {
    const p = this.toLocal(x, z);
    const h = y - ESTATE.ground;
    if (h > ROOF + 0.3 + radius || h < -0.5) return false;
    const footprint = FOOTPRINTS.find(f => inRect(f, p.x, p.z, radius));
    if (!footprint) return false;
    const roof = footprint === MAIN ? ROOF : PAVILION_ROOF;
    if (h > roof + radius) return false;
    // Inside the rooms there is air between floor and ceiling; elsewhere the box is solid.
    const level: Level = h > FLOOR1 - 0.2 ? 1 : 0;
    const inRoom = ROOMS.some(r => r.level === level && inRect(r, p.x, p.z, -radius))
      || (level === 1 && VOIDS.some(v => inRect(v, p.x, p.z, -radius)))
      || DOORS.some(d => d.level === level && inRect(d, p.x, p.z, -Math.min(radius, 0.2)) && h - level * FLOOR1 < 2.7);
    if (!inRoom) return true;
    const floor = level === 1 ? FLOOR1 : 0;
    const ceiling = footprint !== MAIN ? PAVILION_ROOF - 0.45 : level === 1 || VOIDS.some(v => inRect(v, p.x, p.z)) ? ROOF - 0.45 : FLOOR1 - 0.4;
    return h < floor + radius - 0.05 || h > ceiling - radius;
  }

  roomName(x: number, z: number, y: number): string | undefined {
    return this.roomFor(x, z, y)?.name;
  }

  /** Is the world point within the estate walls? */
  onEstate(x: number, z: number, margin = 0): boolean {
    return Math.abs(x - ESTATE.x) <= ESTATE.halfX + margin && Math.abs(z - ESTATE.z) <= ESTATE.halfZ + margin;
  }

  /**
   * The bed beside a standing player (on the right floor), with where and how the sleeper lies:
   * on the duvet, head on the pillows, face up.
   */
  bedNear(position: THREE.Vector3): { name: string; position: THREE.Vector3; rotation: THREE.Quaternion } | null {
    const p = this.toLocal(position.x, position.z);
    const level = this.levelAt(position.y);
    for (const bed of BEDS) {
      if (bed.level !== level) continue;
      const along = (p.x - bed.x) * bed.hx + (p.z - bed.z) * bed.hz;
      const across = Math.abs((p.x - bed.x) * bed.hz - (p.z - bed.z) * bed.hx);
      if (Math.abs(along) > 1.3 || across > bed.half + 1.0) continue;
      const lying = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(bed.hx, bed.hz))
        .multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, Math.PI, 0)));
      return {
        name: bed.name,
        position: new THREE.Vector3(VILLA.x + bed.x - bed.hx * 0.72, ESTATE.ground + bed.level * FLOOR1 + 0.76, VILLA.z + bed.z - bed.hz * 0.72),
        rotation: lying,
      };
    }
    return null;
  }

  /** Parks a clone of the given car model in the forecourt, nose towards the gate. */
  parkCar(model: THREE.Object3D): void {
    const car = model.clone(true);
    const box = new THREE.Box3().setFromObject(car);
    const size = box.getSize(new THREE.Vector3());
    // The model's long axis is scaled to a 4.9 m saloon.
    const length = Math.max(size.x, size.z);
    car.scale.multiplyScalar(4.9 / length);
    const turned = size.x > size.z;
    car.rotation.y = (turned ? -Math.PI / 2 : 0) + 0.35;
    car.updateMatrixWorld(true);
    const fitted = new THREE.Box3().setFromObject(car);
    car.position.set(7.2, -fitted.min.y, 26.5);
    car.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.group.add(car);
    this.obstacles.push({ level: 0, rect: { minX: 5.6, maxX: 8.8, minZ: 24.0, maxZ: 29.0 } });
  }

  /** The estate on the forest map, in world coordinates. */
  drawMap(ctx: CanvasRenderingContext2D, large: boolean, scale: number): void {
    ctx.fillStyle = "#4f6b47";
    ctx.fillRect(ESTATE.x - ESTATE.halfX, ESTATE.z - ESTATE.halfZ, ESTATE.halfX * 2, ESTATE.halfZ * 2);
    ctx.strokeStyle = "#d9d2c0";
    ctx.lineWidth = 1.2 / Math.max(scale, 0.4);
    ctx.strokeRect(ESTATE.x - ESTATE.halfX, ESTATE.z - ESTATE.halfZ, ESTATE.halfX * 2, ESTATE.halfZ * 2);
    ctx.fillStyle = "#ece6d6";
    for (const f of FOOTPRINTS) ctx.fillRect(VILLA.x + f.minX, VILLA.z + f.minZ, f.maxX - f.minX, f.maxZ - f.minZ);
    ctx.fillStyle = "#5fa8c0";
    for (const s of SUNKEN) ctx.fillRect(VILLA.x + s.minX, VILLA.z + s.minZ, s.maxX - s.minX, s.maxZ - s.minZ);
    ctx.beginPath();
    ctx.arc(VILLA.x, VILLA.z + 31, 5.2, 0, Math.PI * 2);
    ctx.fill();
    if (large) {
      ctx.font = `${10 / scale}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff3ce";
      ctx.fillText("VILLA GRANÅS", ESTATE.x, ESTATE.z - ESTATE.halfZ - 8 / scale);
    }
  }

  /** Per-frame: lamps near the viewer, doors, night glow and animations. */
  update(dt: number, elapsed: number, daylight: number, player: THREE.Vector3, viewer: THREE.Vector3): void {
    const night = 1 - daylight;
    setNightGlow(night);
    indoorUniforms.uIndoorLamp.value.setRGB(1, 0.78, 0.55).multiplyScalar(0.05 + 0.32 * night);
    const p = this.local.set(player.x - VILLA.x, player.y - ESTATE.ground, player.z - VILLA.z);
    const near = FOOTPRINTS.some(f => inRect(f, p.x, p.z, 26));
    // Interiors stay hidden from far away, where only the facade reads.
    const view = this.toLocal(viewer.x, viewer.z);
    const close = FOOTPRINTS.some(f => inRect(f, view.x, view.z, 70));
    for (const [name, zone] of this.zones) if (name !== "shell" && name !== "grounds") zone.visible = close;
    for (const door of this.doors) door.update(dt, p);
    for (const step of this.animated) step(elapsed, dt);
    this.updateLights(p, near, night);
  }

  /**
   * Renders the reflection probes the mirrors see (ballroom, bar and bathroom), one probe per call so the
   * work spreads over frames, again whenever the daylight has changed noticeably since the last pass.
   */
  updateReflections(renderer: THREE.WebGLRenderer, scene: THREE.Scene, daylight: number, viewer: THREE.Vector3): void {
    const view = this.toLocal(viewer.x, viewer.z);
    if (!FOOTPRINTS.some(f => inRect(f, view.x, view.z, 70))) return;
    if (this.probeNext === 0 && this.probeDay >= 0 && Math.abs(daylight - this.probeDay) < 0.08) return;
    if (!this.probes.length) {
      for (const { mat, at } of PROBES) {
        const target = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false });
        const camera = new THREE.CubeCamera(0.05, 400, target);
        camera.position.set(VILLA.x + at[0], ESTATE.ground + at[1], VILLA.z + at[2]);
        this.probes.push({ material: material(mat), camera, target });
      }
    }
    if (this.probeNext === 0) this.probePending = daylight;
    const probe = this.probes[this.probeNext];
    // The mirror must not sample the cube it is being rendered into; the sun's shadow map is reused as is.
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    probe.material.visible = false;
    probe.camera.update(renderer, scene);
    probe.material.visible = true;
    renderer.shadowMap.autoUpdate = shadows;
    probe.target.texture.needsPMREMUpdate = true;
    if (probe.material.envMap !== probe.target.texture) {
      probe.material.envMap = probe.target.texture;
      probe.material.needsUpdate = true;
    }
    this.probeNext = (this.probeNext + 1) % this.probes.length;
    if (this.probeNext === 0) this.probeDay = this.probePending;
  }

  /**
   * Fills the shader's room table (upper-floor rooms first, so they win inside the double-height
   * voids) and works out which rooms each fixture lights: its own, those joined to it by an open
   * passage, and the galleries over a void. Everything outside the rooms shares the outdoor bit.
   */
  private setupLampRooms(): void {
    const table = ROOMS.filter(r => r.id !== "balcony").sort((a, b) => b.level - a.level);
    if (table.length > VILLA_ROOMS) throw new Error("För många rum för lampornas rumstabell");
    table.forEach((room, i) => {
      const r = toFacade(room);
      const inVoid = room.level === 0 && VOIDS.some(v => inRect(v, (room.minX + room.maxX) / 2, (room.minZ + room.maxZ) / 2));
      const pavilion = room.id === "spa" || room.id === "orangery";
      const y0 = room.level === 1 ? FLOOR1 - 0.1 : -0.2;
      const y1 = pavilion ? PAVILION_ROOF + 0.1 : inVoid ? ROOF + 0.1 : room.level === 1 ? CEILING1 + 0.1 : CEILING0 + 0.1;
      indoorUniforms.uRoomMin.value[i].set(VILLA.x + r.minX - 0.11, ESTATE.ground + y0, VILLA.z + r.minZ - 0.11);
      indoorUniforms.uRoomMax.value[i].set(VILLA.x + r.maxX + 0.11, ESTATE.ground + y1, VILLA.z + r.maxZ + 0.11);
    });
    const links = new Set(LIGHT_LINKS.flatMap(([a, b]) => [`${a}|${b}`, `${b}|${a}`]));
    for (const d of DOORS) {
      if (d.kind !== "open") continue;
      const cx = (d.minX + d.maxX) / 2, cz = (d.minZ + d.maxZ) / 2;
      const a = roomAt(d.level, cx - (d.axis === "x" ? 0.45 : 0), cz - (d.axis === "z" ? 0.45 : 0));
      const b = roomAt(d.level, cx + (d.axis === "x" ? 0.45 : 0), cz + (d.axis === "z" ? 0.45 : 0));
      if (a && b && a.id !== b.id) { links.add(`${a.id}|${b.id}`); links.add(`${b.id}|${a.id}`); }
    }
    for (const f of this.fixtures) {
      const own = roomAt(f.level, f.position.x, f.position.z);
      let mask = 0;
      if (!own) mask = 2 ** OUTDOOR_BIT;
      else table.forEach((room, i) => { if (room.id === own.id || links.has(`${own.id}|${room.id}`)) mask += 2 ** i; });
      this.lampMasks.set(f, mask);
    }
  }

  private updateLights(p: THREE.Vector3, near: boolean, night: number): void {
    const { uLampPos, uLampColor, uLampMask } = indoorUniforms;
    if (!near) {
      for (const lamp of uLampPos.value) lamp.w = 0;
      this.assigned.fill(null);
      return;
    }
    const level = this.levelAt(p.y + ESTATE.ground);
    const ranked = this.fixtures
      .map(f => ({ f, d: f.position.distanceTo(p) + (f.level === level ? 0 : 7) }))
      .sort((a, b) => a.d - b.d);
    const cutoff = ranked[POOL]?.d ?? Infinity;
    const chosen = new Map(ranked.slice(0, POOL).map(r => [r.f, r.d]));
    // Keep lamps on the fixtures they already light; hand freed lights to newcomers.
    for (let i = 0; i < POOL; i++) if (this.assigned[i] && !chosen.has(this.assigned[i]!)) this.assigned[i] = null;
    for (const f of chosen.keys()) {
      if (this.assigned.includes(f)) continue;
      const free = this.assigned.indexOf(null);
      if (free >= 0) this.assigned[free] = f;
    }
    const strength = 0.55 + 0.45 * night;
    for (let i = 0; i < POOL; i++) {
      const f = this.assigned[i];
      if (!f) { uLampPos.value[i].w = 0; continue; }
      // Lamps fade out before they are handed over, so nothing pops.
      const fade = Math.min(1, Math.max(0, (cutoff - chosen.get(f)!) / 3));
      uLampPos.value[i].set(VILLA.x + f.position.x, ESTATE.ground + f.position.y, VILLA.z + f.position.z, f.intensity * fade * strength);
      uLampColor.value[i].set(f.color.r, f.color.g, f.color.b, f.distance);
      uLampMask.value[i] = this.lampMasks.get(f) ?? 0;
    }
  }

  /**
   * Sky light reaching each spot indoors, from rays cast across the floor plan: rays that leave
   * through glass see the sky (more when the window is near, so it fills more of the view), rays
   * that hit walls see nothing. Stored per floor in a texture read by the indoor shader patch.
   */
  private bakeDaylight(): void {
    const w = Math.round((BAKE.maxX - BAKE.minX) / CELL), h = Math.round((BAKE.maxZ - BAKE.minZ) / CELL);
    const OUT = 3, WALL = 1, GLASS = 2, OPEN = 0;
    const data = new Uint8Array(w * h * 4);
    const levels: Float32Array[] = [];
    for (const level of [0, 1] as Level[]) {
      const grid = new Uint8Array(w * h).fill(OUT);
      const cell = (i: number, j: number) => ({ x: BAKE.minX + (i + 0.5) * CELL, z: BAKE.minZ + (j + 0.5) * CELL });
      const fill = (r: Rect, value: number) => {
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const c = cell(i, j);
          if (c.x >= r.minX && c.x <= r.maxX && c.z >= r.minZ && c.z <= r.maxZ) grid[j * w + i] = value;
        }
      };
      for (const f of level === 0 ? FOOTPRINTS : [MAIN]) fill(f, WALL);
      for (const r of ROOMS) if (r.level === level && r.id !== "balcony") fill(r, OPEN);
      if (level === 1) for (const v of VOIDS) fill(v, OPEN);
      for (const d of DOORS) if (d.level === level) fill(d, d.exterior ? GLASS : OPEN);
      for (const g of GLAZING) {
        if (g.level !== level) continue;
        const steps = Math.ceil(Math.hypot(g.x2 - g.x1, g.z2 - g.z1) / (CELL * 0.5));
        for (let k = 0; k <= steps; k++) {
          const x = g.x1 + (g.x2 - g.x1) * k / steps, z = g.z1 + (g.z2 - g.z1) * k / steps;
          for (const [dx, dz] of [[0, 0], [0.18, 0], [-0.18, 0], [0, 0.18], [0, -0.18]]) {
            const i = Math.floor((x + dx - BAKE.minX) / CELL), j = Math.floor((z + dz - BAKE.minZ) / CELL);
            if (i >= 0 && j >= 0 && i < w && j < h && grid[j * w + i] === WALL) grid[j * w + i] = GLASS;
          }
        }
      }
      const values = new Float32Array(w * h).fill(1);
      const RAYS = 40;
      const height = level === 0 ? 3.2 : 3;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        if (grid[j * w + i] !== OPEN) continue;
        let sum = 0;
        for (let r = 0; r < RAYS; r++) {
          const a = (r + 0.5) / RAYS * Math.PI * 2;
          const dx = Math.cos(a), dz = Math.sin(a);
          for (let d = 0.25; d < 32; d += 0.25) {
            const ci = Math.floor(i + 0.5 + dx * d / CELL), cj = Math.floor(j + 0.5 + dz * d / CELL);
            const g = ci < 0 || cj < 0 || ci >= w || cj >= h ? OUT : grid[cj * w + ci];
            if (g === WALL) break;
            if (g === GLASS || g === OUT) { sum += Math.atan(height / Math.max(d, 0.4)) / (Math.PI / 2); break; }
          }
        }
        values[j * w + i] = Math.min(1, 0.045 + 1.15 * sum / RAYS);
      }
      levels.push(values);
    }
    // A skylight over the hall lights the hall and the landing from above.
    const skylight: Rect = { minX: -5.5, maxX: 5.5, minZ: 5.5, maxZ: 12 };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = BAKE.minX + (i + 0.5) * CELL, z = BAKE.minZ + (j + 0.5) * CELL;
      const k = j * w + i;
      const inMain = inRect(MAIN, x, z);
      const pavilion = !inMain && FOOTPRINTS.some(f => inRect(f, x, z));
      const near = Math.max(0, 1 - Math.hypot(Math.max(skylight.minX - x, 0, x - skylight.maxX), Math.max(skylight.minZ - z, 0, z - skylight.maxZ)) / 6);
      const lower = Math.min(1, levels[0][k] + (inMain ? near * 0.25 : 0));
      const upper = pavilion ? lower : Math.min(1, levels[1][k] + (inMain ? near * 0.45 : 0));
      data[k * 4] = Math.round(lower * 255);
      data[k * 4 + 1] = Math.round(upper * 255);
      data[k * 4 + 2] = Math.round((inMain ? ROOF + 0.05 : pavilion ? PAVILION_ROOF + 0.05 : 0) / 10 * 255);
      data[k * 4 + 3] = 255;
    }
    const map = new THREE.DataTexture(data, w, h);
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    indoorUniforms.uIndoorMap.value = map;
    indoorUniforms.uIndoorRect.value.set(VILLA.x + BAKE.minX, VILLA.z + BAKE.minZ, 1 / (BAKE.maxX - BAKE.minX), 1 / (BAKE.maxZ - BAKE.minZ));
    indoorUniforms.uIndoorLevels.value.set(ESTATE.ground, ESTATE.ground + FLOOR1, ESTATE.ground + ROOF + 0.3, 1);
  }
}
