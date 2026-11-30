import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Rig } from "./character-model";
import { heroTexture } from "./hero-textures";

/** Weapons and gear carried on the body: the sword, and the hero's shield and scabbard. */
const steel = new THREE.MeshStandardMaterial({ color: 0xc3cacd, metalness: 0.95, roughness: 0.2 });
const darkSteel = new THREE.MeshStandardMaterial({ color: 0x80878b, metalness: 0.9, roughness: 0.34 });
const brass = new THREE.MeshStandardMaterial({ color: 0xb48a4e, metalness: 0.88, roughness: 0.34 });
const gripLeather = new THREE.MeshStandardMaterial({ color: 0x3a2619, roughness: 0.62 });

function merged(parts: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const list = parts.map(({ geometry, matrix }) => {
    const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(matrix);
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    if (!g.getAttribute("uv")) g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute("position").count * 2), 2));
    return g;
  });
  const result = mergeGeometries(list, false);
  if (!result) throw new Error("Kunde inte bygga utrustningen.");
  for (const g of list) g.dispose();
  return result;
}

export const compose = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

function shaded(geometry: THREE.BufferGeometry, material: THREE.Material | THREE.Material[]): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

let swordGeometry: Record<"steel" | "fuller" | "brass" | "grip", THREE.BufferGeometry> | null = null;

/**
 * Arming sword along +Z from the fist: a tapering blade with a darker fuller down both faces, a curved
 * brass guard with flared tips, a leather-wrapped grip between brass ferrules and a wheel pommel.
 */
export function makeSword(): THREE.Group {
  if (!swordGeometry) {
    const taper = (t: number) => 1 - 0.5 * Math.max(0, t) ** 1.8;
    // Flattened hexagon with sharp edges at ±x and a flat centre on both faces.
    const blade = new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 8, false, Math.PI / 2);
    const p = blade.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const k = taper(p.getY(i) + 0.5);
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    blade.computeVertexNormals();
    // The fuller: a darker strip standing a hair proud of both flat faces, tapering with the blade.
    const fuller = new THREE.BoxGeometry(0.011, 0.0117, 0.49, 1, 1, 10).translate(0, 0, 0.375);
    const fp = fuller.getAttribute("position");
    for (let i = 0; i < fp.count; i++) fp.setY(i, fp.getY(i) * taper((fp.getZ(i) - 0.11) / 0.8));
    fuller.computeVertexNormals();
    const guard = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.1, 0, 0.12), new THREE.Vector3(0, 0, 0.085), new THREE.Vector3(0.1, 0, 0.12)), 16, 0.009, 8, false);
    swordGeometry = {
      steel: merged([
        { geometry: blade, matrix: compose(0, 0, 0.51, 0.054, 0.8, 0.013, Math.PI / 2) },
        { geometry: new THREE.ConeGeometry(0.5, 1, 6, 1, false, Math.PI / 2), matrix: compose(0, 0, 0.96, 0.027, 0.1, 0.0065, Math.PI / 2) },
      ]),
      fuller,
      brass: merged([
        { geometry: guard, matrix: new THREE.Matrix4() },
        ...[-1, 1].map(side => ({ geometry: new THREE.SphereGeometry(0.014, 10, 8), matrix: compose(side * 0.1, 0, 0.12, 1, 0.8, 1) })),
        { geometry: new THREE.BoxGeometry(1, 1, 1), matrix: compose(0, 0, 0.1, 0.05, 0.022, 0.03) },
        { geometry: new THREE.CylinderGeometry(0.03, 0.03, 0.016, 20), matrix: compose(0, 0, -0.088, 1, 1, 1, 0, 0, Math.PI / 2) },
        { geometry: new THREE.SphereGeometry(0.011, 10, 8), matrix: compose(0, 0, -0.088, 2.0, 1, 1) },
        ...[-0.07, 0.075].map(z => ({ geometry: new THREE.CylinderGeometry(0.017, 0.017, 0.012, 12), matrix: compose(0, 0, z, 1, 1, 1, Math.PI / 2) })),
      ]),
      grip: (() => {
        const grip = new THREE.LatheGeometry(Array.from({ length: 15 }, (_, i) => new THREE.Vector2(0.0148 + (i % 2) * 0.0019, -0.068 + i * 0.0098)), 12);
        return merged([{ geometry: grip, matrix: compose(0, 0, 0.003, 1, 1, 1, Math.PI / 2) }]);
      })(),
    };
  }
  const group = new THREE.Group();
  for (const [key, material] of [["steel", steel], ["fuller", darkSteel], ["brass", brass], ["grip", gripLeather]] as const) {
    group.add(shaded(swordGeometry[key], material));
  }
  return group;
}

const SHIELD_W = 0.4, SHIELD_TOP = 0.25, SHIELD_BOTTOM = -0.31, SHIELD_DEPTH = 0.022, SHIELD_BEND = 0.5;

/** Heater shield outline in its own plane: arched top, straight sides, curving down to a point. */
function shieldShape(scale = 1): THREE.Shape {
  const w = SHIELD_W / 2 * scale, top = SHIELD_TOP * scale, bottom = SHIELD_BOTTOM * scale, shoulder = 0.02 * scale;
  const shape = new THREE.Shape();
  shape.moveTo(-w, top);
  shape.quadraticCurveTo(0, top + 0.03 * scale, w, top);
  shape.lineTo(w, shoulder);
  shape.quadraticCurveTo(w, bottom * 0.55, 0, bottom);
  shape.quadraticCurveTo(-w, bottom * 0.55, -w, shoulder);
  shape.closePath();
  return shape;
}

/** Curves the flat shield around a vertical axis so its face bulges outwards. */
function bend(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const p = geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - p.getX(i) ** 2 / (2 * SHIELD_BEND));
  geometry.computeVertexNormals();
  return geometry;
}

function makeShield(): THREE.Group {
  const group = new THREE.Group();
  const { map, normalMap } = heroTexture("shield");
  const face = new THREE.MeshPhysicalMaterial({ map, normalMap, roughness: 0.62, clearcoat: 0.18, clearcoatRoughness: 0.5 });
  const wood = new THREE.MeshStandardMaterial({ color: 0x5a3f28, roughness: 0.82 });
  const body = new THREE.ExtrudeGeometry(shieldShape(), { depth: SHIELD_DEPTH, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 24 });
  // Map the painted face over the whole outline.
  const uv = body.getAttribute("uv"), position = body.getAttribute("position");
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, position.getX(i) / (SHIELD_W + 0.02) + 0.5, (position.getY(i) - SHIELD_BOTTOM) / (SHIELD_TOP + 0.04 - SHIELD_BOTTOM));
  }
  group.add(shaded(bend(body), [face, wood]));
  // Steel rim and rivets.
  const outline = shieldShape(1.012).getPoints(40).map(p => new THREE.Vector3(p.x, p.y, SHIELD_DEPTH / 2 + 0.002 - p.x ** 2 / (2 * SHIELD_BEND)));
  const rim = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, true), 160, 0.0095, 6, true);
  group.add(shaded(rim, darkSteel));
  const rivets = shieldShape(0.9).getSpacedPoints(26).map(p =>
    ({ geometry: new THREE.SphereGeometry(0.0065, 8, 6), matrix: compose(p.x, p.y, SHIELD_DEPTH + 0.004 - p.x ** 2 / (2 * SHIELD_BEND), 1, 1, 0.6) }));
  group.add(shaded(merged(rivets), darkSteel));
  return group;
}

/** Scabbard hanging from its throat at the origin, pointing down -Y, with its edges to the front and back. */
function makeScabbard(): { group: THREE.Group; sword: THREE.Group } {
  const group = new THREE.Group();
  const inner = new THREE.Group();
  inner.rotation.y = Math.PI / 2;
  group.add(inner);
  const { map, normalMap } = heroTexture("leather");
  const leather = new THREE.MeshStandardMaterial({ color: 0x3b2618, map, normalMap, roughness: 0.55 });
  const body = new THREE.CylinderGeometry(0.023, 0.016, 0.84, 14, 6);
  inner.add(shaded(merged([{ geometry: body, matrix: compose(0, -0.42, 0, 1, 1, 0.48) }]), leather));
  inner.add(shaded(merged([
    { geometry: new THREE.CylinderGeometry(0.026, 0.025, 0.06, 14), matrix: compose(0, -0.03, 0, 1, 1, 0.55) },
    { geometry: new THREE.CylinderGeometry(0.024, 0.024, 0.02, 14), matrix: compose(0, -0.32, 0, 1, 1, 0.55) },
    { geometry: new THREE.ConeGeometry(0.019, 0.1, 14), matrix: compose(0, -0.86, 0, 1, 1, 0.55, Math.PI) },
    { geometry: new THREE.TorusGeometry(0.012, 0.003, 6, 12), matrix: compose(0.026, -0.04, 0, 1, 1, 1, 0, Math.PI / 2) },
  ]), brass));
  // The sword rests in the scabbard with its guard on the throat. Only the hilt shows; the blade is hidden,
  // as it is wider than the leather around it.
  const sword = makeSword();
  sword.children[0].visible = sword.children[1].visible = false;
  sword.rotation.x = Math.PI / 2;
  sword.position.y = 0.1;
  inner.add(sword);
  return { group, sword };
}

/**
 * The hero's gear in body-bone space (origin at the hip joint): a painted heater shield on the back,
 * hung from the baldric, and the scabbard on the left hip, angled back so it clears the stride.
 */
export function makeHeroGear(rig: Rig): { group: THREE.Group; sheathed: THREE.Group } {
  const group = new THREE.Group();
  group.name = "hjältens-utrustning";
  const shield = makeShield();
  shield.rotation.set(-0.06, Math.PI, 0.05);
  shield.position.set(0.01, 1.16 - rig.hipY, -0.238);
  group.add(shield);
  const scabbard = makeScabbard();
  scabbard.group.position.set(-0.2, 0.975 - rig.hipY, 0.08);
  scabbard.group.rotation.set(0.75, 0, -0.14);
  group.add(scabbard.group);
  return { group, sheathed: scabbard.sword };
}
