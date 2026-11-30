/** Grönveds Tivoli: shared layout constants, also used by the forest generator. */
export const PARK = {
  minX: 46, maxX: 192, minZ: 52, maxZ: 190,
  /** Flat ground level of the whole park. */
  ground: 2.6,
  /** The coaster area north of this fence line is closed to visitors. */
  coasterFence: 118,
  gate: { x: 46, z: 150, half: 4.5 },
  /** Terrain blends from the park level back to the forest over this distance. */
  blend: 12,
} as const;

/** Path from the city trail to the park gate. */
export const PARK_PATH = [{ x: 0, z: PARK.gate.z }, { x: PARK.gate.x - 1, z: PARK.gate.z }] as const;

export function insidePark(x: number, z: number, margin = 0): boolean {
  return x > PARK.minX - margin && x < PARK.maxX + margin && z > PARK.minZ - margin && z < PARK.maxZ + margin;
}

/** 1 on the park plateau, fading to 0 at the forest edge of the blend band. */
export function parkWeight(x: number, z: number): number {
  const dx = Math.max(PARK.minX - x, 0, x - PARK.maxX);
  const dz = Math.max(PARK.minZ - z, 0, z - PARK.maxZ);
  const t = Math.min(1, Math.hypot(dx, dz) / PARK.blend);
  return 1 - t * t * (3 - 2 * t);
}

/** The visitor area: everything south of the coaster fence inside the park walls. */
export function inVisitorArea(x: number, z: number, margin = 0): boolean {
  return x > PARK.minX - margin && x < PARK.maxX + margin && z > PARK.coasterFence - margin && z < PARK.maxZ + margin;
}
