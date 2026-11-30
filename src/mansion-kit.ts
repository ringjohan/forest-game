import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * Shared building blocks for Villa Granås: photo-scanned CC0 materials (ambientCG), a builder that
 * merges thousands of parts into one mesh per material and zone with texture coordinates projected
 * in metres, and the "indoor" shader patch that dims sky light inside the house according to a
 * baked daylight map, so rooms are lit by their windows and lamps instead of the open sky.
 */

const BASE = new URL("assets/mansion/", typeof document === "undefined" ? "http://localhost/" : document.baseURI).href;

type MapSet = { color?: boolean; normal?: boolean; rough?: boolean };
interface Spec {
  /** Texture file prefix in public/assets/mansion. */
  tex?: string;
  maps?: MapSet;
  /** Size of one texture tile in metres. */
  meters?: number;
  color?: THREE.ColorRepresentation;
  roughness?: number;
  metalness?: number;
  normalScale?: number;
  physical?: THREE.MeshPhysicalMaterialParameters;
  standard?: THREE.MeshStandardMaterialParameters;
  /** Casts shadows (default true). */
  shadow?: boolean;
  /** Dimmed by the indoor daylight map (default true). */
  indoor?: boolean;
}

const SPECS = {
  marble: { tex: "marble-white", maps: { color: true, rough: true }, meters: 1.8, color: new THREE.Color(1.18, 1.17, 1.15), roughness: 0.5, physical: { clearcoat: 0.55, clearcoatRoughness: 0.08 } },
  marbleBlack: { tex: "marble-black", maps: { color: true, rough: true }, meters: 1.6, roughness: 0.45, physical: { clearcoat: 0.7, clearcoatRoughness: 0.06 } },
  travertine: { tex: "travertine", maps: { color: true, rough: true }, meters: 1.4, roughness: 0.85 },
  oakFloor: { tex: "oak-planks", maps: { color: true, normal: true, rough: true }, meters: 2.2, roughness: 0.9, normalScale: 0.6, physical: { clearcoat: 0.18, clearcoatRoughness: 0.35 } },
  herringbone: { tex: "herringbone", maps: { color: true, normal: true, rough: true }, meters: 1.6, roughness: 0.85, normalScale: 0.6, physical: { clearcoat: 0.22, clearcoatRoughness: 0.3 } },
  walnut: { tex: "walnut", maps: { color: true, normal: true, rough: true }, meters: 1.1, roughness: 0.75, normalScale: 0.5, physical: { clearcoat: 0.35, clearcoatRoughness: 0.25 } },
  oak: { tex: "oak", maps: { color: true, normal: true, rough: true }, meters: 1.1, color: new THREE.Color(1.12, 1.08, 1.0), roughness: 0.85, normalScale: 0.7 },
  concrete: { tex: "concrete", maps: { color: true, normal: true, rough: true }, meters: 3, color: new THREE.Color(1.08, 1.08, 1.06), roughness: 1, normalScale: 0.6 },
  plaster: { tex: "plaster", maps: { color: true, normal: true }, meters: 2.4, roughness: 0.93, normalScale: 0.22 },
  fabric: { tex: "fabric-grey", maps: { color: true, normal: true }, meters: 0.32, roughness: 0.96, physical: { sheen: 0.5, sheenRoughness: 0.6, sheenColor: 0xbcbcbc } },
  linen: { tex: "fabric-light", maps: { color: true, normal: true }, meters: 0.3, roughness: 0.95, physical: { sheen: 0.45, sheenRoughness: 0.55, sheenColor: 0xffffff } },
  velvet: { tex: "fabric-grey", maps: { normal: true }, meters: 0.2, roughness: 0.92, normalScale: 0.4, physical: { sheen: 1, sheenRoughness: 0.32, sheenColor: 0xffffff } },
  leather: { tex: "leather", maps: { normal: true, rough: true }, meters: 0.45, roughness: 0.62, normalScale: 0.9, physical: { clearcoat: 0.15, clearcoatRoughness: 0.4 } },
  felt: { tex: "fabric-grey", maps: { normal: true }, meters: 0.25, roughness: 1, normalScale: 0.5, physical: { sheen: 0.8, sheenRoughness: 0.5, sheenColor: 0xffffff } },
  carpet: { tex: "carpet", maps: { color: true, normal: true }, meters: 0.9, roughness: 1, normalScale: 0.8 },
  poolTile: { tex: "pool-tiles", maps: { color: true, normal: true, rough: true }, meters: 1.2, roughness: 0.5 },
  gravel: { tex: "gravel", maps: { color: true, normal: true }, meters: 1.3, roughness: 1, shadow: false },
  lawn: { tex: "lawn", maps: { color: true, normal: true }, meters: 2.2, roughness: 1, shadow: false },
  paint: { roughness: 0.55, physical: { clearcoat: 0.1, clearcoatRoughness: 0.5 } },
  matte: { roughness: 0.9 },
  lacquer: { roughness: 0.22, physical: { clearcoat: 1, clearcoatRoughness: 0.03 } },
  ceramic: { color: 0xf3f1ec, roughness: 0.15, physical: { clearcoat: 0.8, clearcoatRoughness: 0.05 } },
  brass: { color: 0xd0a764, roughness: 0.27, metalness: 1 },
  bronze: { color: 0x8c6c4c, roughness: 0.42, metalness: 1 },
  steel: { color: 0xc9ccd0, roughness: 0.3, metalness: 1 },
  chrome: { color: 0xf3f3f3, roughness: 0.05, metalness: 1 },
  blackMetal: { color: 0x1c1d1f, roughness: 0.42, metalness: 0.55 },
  // Mirrors reflect their room through a reflection probe (Mansion.updateReflections), not the sky.
  mirror: { color: 0xf4f6f6, roughness: 0.015, metalness: 1, shadow: false, indoor: false },
  mirrorBar: { color: 0xd9d2c4, roughness: 0.02, metalness: 1, shadow: false, indoor: false },
  mirrorBath: { color: 0xf4f6f6, roughness: 0.015, metalness: 1, shadow: false, indoor: false },
  glass: { color: 0xe3eeef, roughness: 0.03, standard: { transparent: true, opacity: 0.14, depthWrite: false, envMapIntensity: 1.7 }, shadow: false },
  facadeGlass: { color: 0x9fb0ad, roughness: 0.02, metalness: 0.15, standard: { transparent: true, opacity: 0.32, depthWrite: false, envMapIntensity: 2.2 }, shadow: false },
  frosted: { color: 0xf1f4f3, roughness: 0.45, standard: { transparent: true, opacity: 0.62, depthWrite: false }, shadow: false },
  crystal: { color: 0xffffff, roughness: 0.02, metalness: 0.1, standard: { transparent: true, opacity: 0.45, depthWrite: false, envMapIntensity: 2.6 }, shadow: false },
  light: { color: 0x000000, roughness: 1, standard: { emissive: 0xfff0d8, emissiveIntensity: 3 }, shadow: false, indoor: false },
  shade: { color: 0xf1e7d6, roughness: 0.9, standard: { emissive: 0xffcf8a, emissiveIntensity: 0, side: THREE.DoubleSide }, shadow: true },
  leaves: { roughness: 0.7, physical: { sheen: 0.4, sheenRoughness: 0.5, sheenColor: 0xb8d48a, side: THREE.DoubleSide } },
  terracotta: { tex: "plaster", maps: { normal: true }, meters: 0.8, color: 0x9c6450, roughness: 0.9, normalScale: 0.6 },
  soil: { color: 0x3a2a1e, roughness: 1, shadow: false },
  bark: { tex: "walnut", maps: { normal: true }, meters: 0.4, color: 0x5d4b3a, roughness: 0.95, normalScale: 1.4 },
  bottle: { color: 0x22311f, roughness: 0.06, physical: { clearcoat: 1, clearcoatRoughness: 0.03 }, shadow: false },
  books: { roughness: 0.85, shadow: false },
  gold: { color: 0xd9b46c, roughness: 0.3, metalness: 1 },
  smokedGlass: { color: 0x3a3c3c, roughness: 0.04, standard: { transparent: true, opacity: 0.55, depthWrite: false, envMapIntensity: 1.6 }, shadow: false },
  screen: { color: 0x050607, roughness: 0.08, physical: { clearcoat: 1, clearcoatRoughness: 0.02 } },
  rope: { tex: "fabric-light", maps: { normal: true }, meters: 0.15, color: 0xcbb994, roughness: 0.95 },
} satisfies Record<string, Spec>;

export type Mat = keyof typeof SPECS | (string & { readonly custom?: true });

/** Lamps lit at once by the villa's own light pool, and room volumes the lamps are confined to. */
export const VILLA_LAMPS = 12;
export const VILLA_ROOMS = 23;
/** The mask bit for surfaces outside every room. */
export const OUTDOOR_BIT = 23;

/** Uniforms of the indoor daylight patch, shared by every patched material. */
export const indoorUniforms = {
  uIndoorMap: { value: new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1) as THREE.Texture },
  uIndoorRect: { value: new THREE.Vector4(0, 0, 1, 1) },
  uIndoorLevels: { value: new THREE.Vector4(0, 4, 8, 0) },
  /** Soft warm fill from the many lamps the light pool does not cover (strongest at night). */
  uIndoorLamp: { value: new THREE.Color(0, 0, 0) },
  /** The lamp pool: world position and intensity (0 = off), colour and range, and the rooms each lamp lights. */
  uLampPos: { value: Array.from({ length: VILLA_LAMPS }, () => new THREE.Vector4()) },
  uLampColor: { value: Array.from({ length: VILLA_LAMPS }, () => new THREE.Vector4(1, 1, 1, 1)) },
  uLampMask: { value: new Float32Array(VILLA_LAMPS) },
  /** Room volumes in world space; a face belongs to the first room its normal points into. */
  uRoomMin: { value: Array.from({ length: VILLA_ROOMS }, () => new THREE.Vector3(1, 1, 1)) },
  uRoomMax: { value: Array.from({ length: VILLA_ROOMS }, () => new THREE.Vector3(0, 0, 0)) },
};
indoorUniforms.uIndoorMap.value.needsUpdate = true;

const INDOOR_GLSL = /* glsl */`
  #define VILLA_LAMPS ${VILLA_LAMPS}
  #define VILLA_ROOMS ${VILLA_ROOMS}
  uniform vec4 uLampPos[VILLA_LAMPS];
  uniform vec4 uLampColor[VILLA_LAMPS];
  uniform float uLampMask[VILLA_LAMPS];
  uniform vec3 uRoomMin[VILLA_ROOMS];
  uniform vec3 uRoomMax[VILLA_ROOMS];
  varying vec3 vIndoorWorld;
  varying vec3 vIndoorNormal;
  // The room this face looks into, so lamps light their own room and never the one behind a wall.
  int indoorRoom() {
    vec3 p = vIndoorWorld + normalize(vIndoorNormal) * 0.3;
    for (int i = 0; i < VILLA_ROOMS; i++) {
      if (all(greaterThanEqual(p, uRoomMin[i])) && all(lessThanEqual(p, uRoomMax[i]))) return i;
    }
    return ${OUTDOOR_BIT};
  }
  uniform sampler2D uIndoorMap;
  uniform vec4 uIndoorRect;
  uniform vec4 uIndoorLevels;
  uniform vec3 uIndoorLamp;
  // x: sky light reaching this surface (1 outdoors, lower deep inside rooms); y: 1 indoors. The lookup
  // is pushed out along the normal so each face reads the room (or the outdoors) it faces.
  vec2 indoorFactor() {
    if (uIndoorLevels.w < 0.5) return vec2(1.0, 0.0);
    vec3 p = vIndoorWorld + normalize(vIndoorNormal) * 0.62;
    vec2 uv = (p.xz - uIndoorRect.xy) * uIndoorRect.zw;
    if (uv.x <= 0.0 || uv.y <= 0.0 || uv.x >= 1.0 || uv.y >= 1.0 || p.y < uIndoorLevels.x - 1.0) return vec2(1.0, 0.0);
    vec4 m = texture2D(uIndoorMap, uv);
    float roof = uIndoorLevels.x + m.b * 10.0;
    float inside = (1.0 - smoothstep(roof - 0.15, roof + 0.15, p.y)) * step(0.01, m.b);
    float upper = smoothstep(uIndoorLevels.y - 0.25, uIndoorLevels.y + 0.25, p.y);
    return vec2(mix(1.0, mix(m.r, m.g, upper), inside), inside);
  }
`;

function patchIndoor(material: THREE.Material): void {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, indoorUniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vIndoorWorld;\nvarying vec3 vIndoorNormal;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vIndoorWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vIndoorNormal = normalize(mat3(modelMatrix) * objectNormal);`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${INDOOR_GLSL}`)
      .replace("#include <lights_fragment_end>", `
        #if defined( RE_Direct )
        {
          int room = indoorRoom();
          for (int i = 0; i < VILLA_LAMPS; i++) {
            vec4 lamp = uLampPos[i];
            if (lamp.w <= 0.0 || ((int(uLampMask[i] + 0.5) >> room) & 1) == 0) continue;
            vec3 toLamp = lamp.xyz - vIndoorWorld;
            float d2 = dot(toLamp, toLamp);
            float window = pow2(saturate(1.0 - pow4(sqrt(d2) / uLampColor[i].w)));
            if (window <= 0.0) continue;
            IncidentLight light;
            light.direction = normalize((viewMatrix * vec4(toLamp, 0.0)).xyz);
            light.color = uLampColor[i].rgb * (lamp.w * window / max(d2, 0.01));
            light.visible = true;
            RE_Direct(light, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          }
        }
        #endif
        vec2 indoor = indoorFactor();
        irradiance = irradiance * indoor.x + uIndoorLamp * indoor.y * PI;
        #if defined( RE_IndirectSpecular )
          iblIrradiance *= indoor.x;
          radiance *= mix(indoor.x, 1.0, 0.3);
          clearcoatRadiance *= mix(indoor.x, 1.0, 0.3);
        #endif
        #include <lights_fragment_end>`);
  };
  material.customProgramCacheKey = () => "mansion-indoor";
}

const textureCache = new Map<string, THREE.Texture>();
function texture(name: string, color: boolean): THREE.Texture {
  let tex = textureCache.get(name);
  if (!tex) {
    tex = new THREE.TextureLoader().load(`${BASE}${name}.jpg`);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    if (color) tex.colorSpace = THREE.SRGBColorSpace;
    textureCache.set(name, tex);
  }
  return tex;
}

const materials = new Map<string, THREE.MeshStandardMaterial>();
const customShadow = new Map<string, boolean>();
const customMeters = new Map<string, number>();

/** The shared material for a kind; created on first use. */
export function material(mat: Mat): THREE.MeshStandardMaterial {
  let m = materials.get(mat);
  if (m) return m;
  const spec = (SPECS as Record<string, Spec>)[mat];
  if (!spec) throw new Error(`Okänt material i herrgården: ${mat}`);
  const params: THREE.MeshPhysicalMaterialParameters = {
    color: spec.color ?? 0xffffff,
    roughness: spec.roughness ?? 0.8,
    metalness: spec.metalness ?? 0,
    vertexColors: true,
    ...spec.standard,
  };
  if (spec.tex) {
    const maps = spec.maps ?? {};
    if (maps.color) params.map = texture(`${spec.tex}-color`, true);
    if (maps.normal) {
      params.normalMap = texture(`${spec.tex}-normal`, false);
      params.normalScale = new THREE.Vector2(spec.normalScale ?? 1, spec.normalScale ?? 1);
    }
    if (maps.rough) params.roughnessMap = texture(`${spec.tex}-rough`, false);
  }
  m = spec.physical ? new THREE.MeshPhysicalMaterial({ ...params, ...spec.physical }) : new THREE.MeshStandardMaterial(params);
  m.name = `villa-${mat}`;
  if (spec.indoor !== false) patchIndoor(m);
  if (mat === "light") tintEmissive(m);
  materials.set(mat, m);
  return m;
}

/** Lets a part's tint colour its glow too (flames, candles and LED strips share one material). */
function tintEmissive(m: THREE.MeshStandardMaterial): void {
  m.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n#ifdef USE_COLOR\n  totalEmissiveRadiance *= vColor.rgb;\n#endif");
  };
  m.customProgramCacheKey = () => "mansion-glow";
}

/** Registers a one-off material (paintings, screens, rugs) under a name the builder can use. */
export function registerMaterial(name: string, m: THREE.MeshStandardMaterial, options: { shadow?: boolean; indoor?: boolean; meters?: number } = {}): Mat {
  if (!materials.has(name)) {
    if (options.indoor !== false) patchIndoor(m);
    m.name = `villa-${name}`;
    materials.set(name, m);
    customShadow.set(name, options.shadow ?? true);
    if (options.meters) customMeters.set(name, options.meters);
  }
  return name as Mat;
}

function castsShadow(mat: Mat): boolean {
  const spec = (SPECS as Record<string, Spec>)[mat];
  return spec ? spec.shadow !== false : customShadow.get(mat) ?? true;
}

function metersOf(mat: Mat): number {
  return (SPECS as Record<string, Spec>)[mat]?.meters ?? customMeters.get(mat) ?? 1;
}

export interface PartOptions {
  /** Multiplies the material colour (values above 1 brighten). */
  tint?: THREE.ColorRepresentation | THREE.Color;
  /** "box": planar projection in metres along the dominant normal axis; "keep": the geometry's own UVs. */
  uv?: "box" | "keep";
  /** Turns the projected texture a quarter turn (grain or planks along the other axis). */
  turn?: boolean;
  uvOffset?: [number, number];
  /** With uv "keep": maps the geometry's 0..1 UVs into this atlas cell [u0, v0, u1, v1]. */
  uvRect?: [number, number, number, number];
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const cylinders = new Map<string, THREE.BufferGeometry>();
const spheres = new Map<number, THREE.BufferGeometry>();
const rounded = new Map<string, THREE.BufferGeometry>();

function cylinderGeometry(top: number, segments: number, open: boolean): THREE.BufferGeometry {
  const key = `${top.toFixed(3)}:${segments}:${open}`;
  let g = cylinders.get(key);
  if (!g) cylinders.set(key, g = new THREE.CylinderGeometry(top, 1, 1, segments, 1, open));
  return g;
}

const e = new THREE.Euler();
const q = new THREE.Quaternion();
const v = new THREE.Vector3();
const s = new THREE.Vector3();
const color = new THREE.Color();

export function compose(x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0): THREE.Matrix4 {
  return new THREE.Matrix4().compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s.set(sx, sy, sz));
}

/**
 * Collects parts in local frames (furniture, rooms) and merges them per zone and material.
 * Texture coordinates are projected in the frame active when a part is added, so a sofa's fabric
 * turns with the sofa while floors and walls tile continuously across the whole house.
 */
export class Builder {
  zone = "main";
  private readonly buckets = new Map<string, { mat: Mat; zone: string; parts: THREE.BufferGeometry[] }>();
  private readonly stack: THREE.Matrix4[] = [new THREE.Matrix4()];
  vertices = 0;

  get frame(): THREE.Matrix4 { return this.stack[this.stack.length - 1]; }

  /** Runs `draw` in a local frame translated by (x, y, z) and turned by ry around the vertical axis. */
  at(x: number, y: number, z: number, ry: number, draw: () => void, scale = 1): void {
    this.stack.push(this.frame.clone().multiply(compose(x, y, z, scale, scale, scale, 0, ry, 0)));
    try { draw(); } finally { this.stack.pop(); }
  }

  /** Runs `draw` in an arbitrary local frame. */
  within(matrix: THREE.Matrix4, draw: () => void): void {
    this.stack.push(this.frame.clone().multiply(matrix));
    try { draw(); } finally { this.stack.pop(); }
  }

  /** Converts a point in the current frame to builder (house) space. */
  point(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.frame);
  }

  add(mat: Mat, geometry: THREE.BufferGeometry, local?: THREE.Matrix4 | null, options: PartOptions = {}): this {
    const g = new THREE.BufferGeometry();
    const position = geometry.getAttribute("position").clone();
    g.setAttribute("position", position);
    const normalAttribute = geometry.getAttribute("normal");
    if (normalAttribute) g.setAttribute("normal", normalAttribute.clone());
    const uvAttribute = geometry.getAttribute("uv");
    if (uvAttribute) g.setAttribute("uv", uvAttribute.clone());
    if (geometry.index) g.setIndex(geometry.index.clone());
    else g.setIndex([...Array(position.count).keys()]);
    if (local) g.applyMatrix4(local);
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const count = position.count;
    if (options.uv !== "keep" || !g.getAttribute("uv")) {
      const uv = new Float32Array(count * 2);
      const p = g.getAttribute("position"), n = g.getAttribute("normal");
      const m = metersOf(mat);
      const [ou, ov] = options.uvOffset ?? [0, 0];
      for (let i = 0; i < count; i++) {
        const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i)), nz = Math.abs(n.getZ(i));
        let a: number, b: number;
        if (ny >= nx && ny >= nz) { a = p.getX(i); b = p.getZ(i); }
        else if (nx >= nz) { a = p.getZ(i); b = p.getY(i); }
        else { a = p.getX(i); b = p.getY(i); }
        if (options.turn) [a, b] = [b, a];
        uv[i * 2] = a / m + ou;
        uv[i * 2 + 1] = b / m + ov;
      }
      g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    } else if (options.uvRect) {
      const [u0, v0, u1, v1] = options.uvRect;
      const uv = g.getAttribute("uv");
      for (let i = 0; i < count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    }
    g.applyMatrix4(this.frame);
    const colors = new Float32Array(count * 3);
    color.set(options.tint ?? 0xffffff);
    for (let i = 0; i < count; i++) { colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b; }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    const key = `${this.zone}|${mat}`;
    let bucket = this.buckets.get(key);
    if (!bucket) this.buckets.set(key, bucket = { mat, zone: this.zone, parts: [] });
    bucket.parts.push(g);
    this.vertices += count;
    return this;
  }

  /** Axis-aligned (in the current frame) box by centre and size, optionally rotated. */
  box(mat: Mat, x: number, y: number, z: number, sx: number, sy: number, sz: number, o: PartOptions & { rx?: number; ry?: number; rz?: number } = {}): this {
    return this.add(mat, unitBox, compose(x, y, z, sx, sy, sz, o.rx ?? 0, o.ry ?? 0, o.rz ?? 0), o);
  }

  /** Box from min/max corners. */
  span(mat: Mat, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, o: PartOptions = {}): this {
    return this.box(mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), o);
  }

  /** Box with rounded edges of the given radius (not scaled, so the edges stay round). */
  rbox(mat: Mat, x: number, y: number, z: number, sx: number, sy: number, sz: number, radius: number, o: PartOptions & { rx?: number; ry?: number; rz?: number; segments?: number } = {}): this {
    const r = Math.min(radius, sx / 2 - 1e-4, sy / 2 - 1e-4, sz / 2 - 1e-4);
    const key = [sx, sy, sz, r, o.segments ?? 3].map(n => n.toFixed(4)).join(":");
    let g = rounded.get(key);
    if (!g) rounded.set(key, g = new RoundedBoxGeometry(sx, sy, sz, o.segments ?? 3, Math.max(r, 1e-4)));
    return this.add(mat, g, compose(x, y, z, 1, 1, 1, o.rx ?? 0, o.ry ?? 0, o.rz ?? 0), o);
  }

  /** Vertical cylinder (or frustum when radiusTop is given) centred at (x, y, z). */
  cyl(mat: Mat, x: number, y: number, z: number, radius: number, height: number, o: PartOptions & { top?: number; segments?: number; open?: boolean; rx?: number; ry?: number; rz?: number; sz?: number } = {}): this {
    const g = cylinderGeometry((o.top ?? radius) / Math.max(radius, 1e-6), o.segments ?? 24, o.open ?? false);
    return this.add(mat, g, compose(x, y, z, radius, height, radius * (o.sz ?? 1), o.rx ?? 0, o.ry ?? 0, o.rz ?? 0), o);
  }

  sphere(mat: Mat, x: number, y: number, z: number, radius: number, o: PartOptions & { sx?: number; sy?: number; sz?: number; segments?: number } = {}): this {
    const segments = o.segments ?? 16;
    let g = spheres.get(segments);
    if (!g) spheres.set(segments, g = new THREE.SphereGeometry(1, segments, Math.max(6, Math.round(segments * 0.7))));
    return this.add(mat, g, compose(x, y, z, radius * (o.sx ?? 1), radius * (o.sy ?? 1), radius * (o.sz ?? 1)), o);
  }

  /** Surface of revolution around the local vertical axis through (x, y, z); points are [radius, height]. */
  lathe(mat: Mat, points: [number, number][], x: number, y: number, z: number, o: PartOptions & { segments?: number; sx?: number; sz?: number } = {}): this {
    const g = new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), o.segments ?? 28);
    this.add(mat, g, compose(x, y, z, o.sx ?? 1, 1, o.sz ?? 1), o);
    g.dispose();
    return this;
  }

  /** Round bar between two points. */
  beam(mat: Mat, a: THREE.Vector3, b: THREE.Vector3, radius: number, o: PartOptions & { segments?: number; square?: boolean } = {}): this {
    const d = new THREE.Vector3().subVectors(b, a);
    const length = d.length();
    if (length < 1e-5) return this;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(length)),
      new THREE.Vector3(radius * (o.square ? 2 : 1), length, radius * (o.square ? 2 : 1)));
    return this.add(mat, o.square ? unitBox : cylinderGeometry(1, o.segments ?? 10, false), m, o);
  }

  /** Smooth tube along a curve through the points. */
  tube(mat: Mat, points: THREE.Vector3[], radius: number, o: PartOptions & { segments?: number; radial?: number; closed?: boolean } = {}): this {
    const curve = new THREE.CatmullRomCurve3(points, o.closed ?? false, "centripetal");
    const g = new THREE.TubeGeometry(curve, o.segments ?? Math.max(8, points.length * 6), radius, o.radial ?? 8, o.closed ?? false);
    this.add(mat, g, null, o);
    g.dispose();
    return this;
  }

  /** Extruded 2D shape (in the local XY plane, extruded along +Z), placed by a matrix. */
  extrude(mat: Mat, shape: THREE.Shape, depth: number, matrix: THREE.Matrix4, o: PartOptions & { bevel?: number; curveSegments?: number } = {}): this {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth, bevelEnabled: (o.bevel ?? 0) > 0, bevelSize: o.bevel ?? 0, bevelThickness: o.bevel ?? 0,
      bevelSegments: 2, curveSegments: o.curveSegments ?? 16,
    });
    this.add(mat, g, matrix, o);
    g.dispose();
    return this;
  }

  /** Flat rectangle facing +Z in the local frame (use a matrix to orient it). */
  plane(mat: Mat, matrix: THREE.Matrix4, o: PartOptions & { w?: number; h?: number } = {}): this {
    const g = new THREE.PlaneGeometry(o.w ?? 1, o.h ?? 1);
    this.add(mat, g, matrix, o);
    g.dispose();
    return this;
  }

  /** Merges everything into one group per zone, one mesh per material. */
  build(): Map<string, THREE.Group> {
    const zones = new Map<string, THREE.Group>();
    for (const { mat, zone, parts } of this.buckets.values()) {
      const merged = mergeGeometries(parts, false);
      for (const part of parts) part.dispose();
      if (!merged) throw new Error(`Kunde inte slå ihop herrgårdens ${mat}-delar.`);
      merged.computeBoundingSphere();
      const mesh = new THREE.Mesh(merged, material(mat));
      mesh.name = `villa-${zone}-${mat}`;
      mesh.castShadow = castsShadow(mat);
      mesh.receiveShadow = true;
      // Transparent glass sorts after everything opaque in its zone.
      if (mesh.material.transparent) mesh.renderOrder = 2;
      let group = zones.get(zone);
      if (!group) { zones.set(zone, group = new THREE.Group()); group.name = `villa-${zone}`; }
      group.add(mesh);
    }
    this.buckets.clear();
    return zones;
  }
}

/** Deterministic pseudo-random sequence for repeatable decoration. */
export function random(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** A canvas texture with sRGB colours. */
export function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, repeat = false): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Herrgården kräver en 2D-canvas.");
  draw(ctx);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** Emissive materials whose glow follows the time of day (lamps at night, LED strips, screens). */
export function setNightGlow(night: number): void {
  material("light").emissiveIntensity = 1.6 + 2.2 * night;
  material("shade").emissiveIntensity = 0.12 + 0.9 * night;
}
