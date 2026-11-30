import * as THREE from "three";
import {
  ARM, B, BONE_COUNT, BOX, DISC, LEG, Mesher, ROUND_BOX, SMALL_SPHERE, SPHERE, TORSO,
  addHand, at, blend, clamp01, gauss, hash, profile, segs, setDetailScale, smooth, tmpColor, tube,
} from "./character-kit";
import type { Build, Ring, Slot, Tint, Weights } from "./character-kit";
import { addSweptHair, buildHeroBody, heroMaterial } from "./hero-model";

export { B, SLOTS } from "./character-kit";
export type { Build, Slot } from "./character-kit";

/**
 * Procedural, skinned people. Every body part is authored in character space at rest pose, weighted to
 * one or two bones (elbows, knees, neck and hips blend smoothly) and merged into one mesh per material, so a
 * detailed person costs about eight draw calls. Geometry is shared between people with the same shape.
 */
/** "hero" is the player's own, fully layered outfit (see hero-model.ts). */
export type Outfit = "traveller" | "casual" | "police" | "thief" | "cook" | "hero";
export type HairStyle = "short" | "crop" | "long" | "bun" | "bald" | "swept";
export type Beard = "none" | "stubble" | "full";

export interface CharacterLook {
  build?: Build;
  outfit?: Outfit;
  hairStyle?: HairStyle;
  beard?: Beard;
  skin?: number;
  hair?: number;
  trousers?: number;
  accent?: number;
  /** Selects collar, top and shoe details for everyday clothes. */
  variant?: number;
}

/** Joint positions in character space at rest; the person faces +Z. */
export interface Rig {
  hipY: number; hipX: number; thigh: number; shin: number;
  shoulderY: number; shoulderX: number; upperArm: number; forearm: number;
  headPivot: number; headCenter: THREE.Vector3; headSize: THREE.Vector3;
}

export function rigFor(build: Build): Rig {
  const k = build === "female" ? 0.955 : 1;
  const headCenter = new THREE.Vector3(0, 1.716 * k, 0.012);
  const headSize = build === "female" ? new THREE.Vector3(0.077, 0.118, 0.099) : new THREE.Vector3(0.081, 0.124, 0.102);
  return {
    hipY: 0.93 * k, hipX: build === "female" ? 0.094 : 0.092, thigh: 0.43 * k, shin: 0.42 * k,
    shoulderY: 1.445 * k, shoulderX: build === "female" ? 0.166 : 0.182, upperArm: 0.3 * k, forearm: 0.26 * k,
    headPivot: 1.6 * k, headCenter, headSize,
  };
}

export interface CharacterShape {
  key: string;
  /**
   * "low" drops fingers, lids, laces and buttons and halves the tessellation for distant people;
   * "tiny" is for the hundreds of seated riders merged into ride meshes.
   */
  detail: "high" | "low" | "tiny";
  build: Build;
  outfit: Outfit;
  hairStyle: HairStyle;
  beard: Beard;
  variant: number;
}

const SKIN_TONES = [0xd9ab88, 0xc99572, 0xa8714e, 0x7e5038, 0xe7c3a4, 0xb98463];
const HAIR_TONES = [0x2b2119, 0x3b2a1e, 0x5a3c24, 0x8a6a45, 0x1a1512, 0x6e5a4a, 0x9b948c];
const TROUSER_TONES = [0x2c3442, 0x3a3631, 0x4b4a43, 0x23262b, 0x5a5444, 0x3d4a52];
const IRIS = [new THREE.Color(0x5a3a22), new THREE.Color(0x3e5f7a), new THREE.Color(0x4f5a3a), new THREE.Color(0x2b1d14)];
/** Depth of the hero's sculpted mouth line below the head centre, in head radii. */
const MOUTH = 0.61;
const EAR_RIM = new THREE.TorusGeometry(0.9, 0.14, 5, 16, Math.PI * 1.3).rotateZ(-Math.PI / 2).rotateY(Math.PI / 2);

/** Fills in a believable, adult look from a seed; explicit fields win. */
export function resolveLook(look: CharacterLook, seed: number, outfitDefault: Outfit): Required<CharacterLook> {
  const r = (salt: number) => hash(seed * 7.13 + salt);
  const build = look.build ?? (r(1) < 0.5 ? "female" : "male");
  const outfit = look.outfit ?? outfitDefault;
  const hairStyle = look.hairStyle ?? (build === "female"
    ? (["long", "bun", "long", "short"] as HairStyle[])[Math.floor(r(2) * 4)]
    : (["short", "crop", "short", "bald", "crop"] as HairStyle[])[Math.floor(r(2) * 5)]);
  const beard = look.beard ?? (build === "female" ? "none" : (["none", "stubble", "full", "stubble", "none"] as Beard[])[Math.floor(r(3) * 5)]);
  const pick = <T,>(list: T[], salt: number) => list[Math.floor(r(salt) * list.length)];
  const trousers = { police: 0x1e2430, thief: 0x232326, cook: 0x2e2e30, hero: 0x685a48, traveller: pick(TROUSER_TONES, 6), casual: pick(TROUSER_TONES, 6) }[outfit];
  // Sneakers and knit collars in muted, everyday colours.
  const accent = { police: 0x1c2636, thief: 0x1d1c1f, cook: 0x34495f, traveller: 0x5a4a3c, hero: 0xc4b698, casual: pick([0x8a8478, 0x3a4250, 0xb8b2a6, 0x5b4c40, 0x2e2e32], 8) }[outfit];
  return {
    build, outfit, hairStyle, beard,
    skin: look.skin ?? SKIN_TONES[Math.floor(r(4) * SKIN_TONES.length)],
    hair: look.hair ?? HAIR_TONES[Math.floor(r(5) * HAIR_TONES.length)],
    trousers: look.trousers ?? trousers,
    accent: look.accent ?? accent,
    variant: look.variant ?? Math.floor(r(7) * 3),
  };
}

export function shapeOf(look: Required<CharacterLook>): CharacterShape {
  // Hoods and caps sit on short hair; long hair would poke through them.
  const hairStyle = look.outfit === "thief" ? "bald" : look.outfit === "police" || look.outfit === "cook" ? "crop" : look.hairStyle;
  const variant = look.outfit === "casual" ? look.variant % 3 : 0;
  return {
    key: `${look.build}|${look.outfit}|${hairStyle}|${look.beard}|${variant}`,
    detail: "high",
    build: look.build, outfit: look.outfit, hairStyle, beard: look.beard, variant,
  };
}

const shapes = new Map<string, Map<Slot, THREE.BufferGeometry>>();

export function shapeGeometry(shape: CharacterShape): Map<Slot, THREE.BufferGeometry> {
  const key = `${shape.key}|${shape.detail}`;
  let geometry = shapes.get(key);
  if (!geometry) {
    setDetailScale(shape.detail === "high" ? 1 : shape.detail === "low" ? 0.5 : 0.3);
    try {
      geometry = buildShape(shape);
    } finally {
      setDetailScale(1);
    }
    shapes.set(key, geometry);
  }
  return geometry;
}

function buildShape(shape: CharacterShape): Map<Slot, THREE.BufferGeometry> {
  const { build, outfit } = shape;
  const rig = rigFor(build);
  const k = build === "female" ? 0.955 : 1;
  const female = build === "female";
  const fine = shape.detail === "high";
  const tiny = shape.detail === "tiny";
  const mesh = new Mesher(tiny);
  const seed = [...shape.key].reduce((sum, ch) => sum * 31 + ch.charCodeAt(0), 7) % 9973;
  // Leather, rubber and laces carry their real colour in the vertex colours of one white material.
  const sneakers = outfit === "casual" && shape.variant !== 1;
  const L = {
    traveller: { boot: 0x4a3324, belt: 0x35261b, sole: 0x2b2622, lace: 0x6e5c48, trim: 0x5b4130 },
    hero: { boot: 0x4a3324, belt: 0x35261b, sole: 0x2b2622, lace: 0x6e5c48, trim: 0x5b4130 },
    police: { boot: 0x18181a, belt: 0x1d1d1f, sole: 0x141414, lace: 0x101010, trim: 0x1a1a1c },
    thief: { boot: 0x272523, belt: 0x2a2724, sole: 0x1c1b1a, lace: 0x1c1b1a, trim: 0x2b2a28 },
    cook: { boot: 0x1e1e1e, belt: 0x222222, sole: 0x2a2a2a, lace: 0x111111, trim: 0x222222 },
    casual: { boot: 0x3e2a1d, belt: 0x2a2018, sole: sneakers ? 0xd9d5cc : 0x2a2420, lace: sneakers ? 0xe8e4dc : 0x2a2018, trim: 0x3e2a1d },
  }[outfit];
  const col = (hex: number) => () => tmpColor.set(hex);

  // ---------- Head ----------
  const hero = outfit === "hero";
  // The hero's nose, lips and mouth are sculpted into a dense head surface instead of added as parts.
  const sculptFace = hero && fine;
  const hc = rig.headCenter, hs = rig.headSize;
  const sculpt = (d: THREE.Vector3, out = new THREE.Vector3()) => {
    let { x, y, z } = d;
    const low = smooth(-0.1, -0.95, y);
    // The hero has a broader, squarer jaw: less taper towards the chin and a marked jaw angle.
    x *= 1 - (female ? 0.33 : sculptFace ? 0.2 : 0.27) * low;
    if (sculptFace) x *= 1 + 0.1 * gauss(y + 0.62, 0.14) * smooth(-0.5, -0.1, z) * smooth(0.75, 0.35, z);
    if (z > 0) z *= 1 - 0.08 * low;
    y += 0.08 * low * smooth(0.2, -0.6, z);
    if (z < 0) z *= 1 + 0.09 * smooth(-0.7, 0.3, y);
    x *= 1 - 0.05 * smooth(0, 0.8, y);
    if (sculptFace) {
      // An ellipsoid falls away below the nose; bring the mouth and a firm chin forward to a near-upright profile
      // with a long jaw underneath, and square the chin off so it does not come to a point.
      const zr = d.z / Math.max(Math.hypot(d.x, d.z), 1e-4);
      const target = 0.95 - 0.11 * smooth(-0.3, -0.9, d.y) - 0.6 * smooth(-0.92, -1.02, d.y);
      const centre = Math.sqrt(Math.max(1 - d.y * d.y, 0)) * (1 - 0.08 * low);
      const w = smooth(-0.2, -0.5, d.y) * smooth(-0.1, 0.4, zr);
      if (z > 0) z *= THREE.MathUtils.lerp(1, target / Math.max(centre, 0.05), w);
      x *= 1 + 0.7 * smooth(-0.6, -0.95, d.y) * smooth(0.2, 0.95, zr);
    }
    const front = smooth(0.55, 0.95, z);
    z += (sculptFace ? 0.07 : 0.045) * gauss(y - 0.13, sculptFace ? 0.07 : 0.08) * front * (female ? 0.6 : 1);
    for (const side of [-1, 1]) {
      z -= (sculptFace ? 0.075 : 0.05) * gauss(x - side * 0.37, 0.12) * gauss(y + 0.01, 0.085) * front;
      const cheek = gauss(Math.abs(x) - 0.6, 0.16) * gauss(y + 0.22, 0.13) * smooth(0.3, 0.7, z);
      if (Math.sign(x) === side) { x += side * (sculptFace ? 0.05 : 0.035) * cheek; z += (sculptFace ? 0.035 : 0.025) * cheek; }
      // A lean hollow under each cheekbone.
      if (sculptFace && Math.sign(x) === side) x -= side * 0.03 * gauss(Math.abs(x) - 0.62, 0.14) * gauss(y + 0.48, 0.1) * smooth(0.05, 0.55, z);
    }
    z += 0.04 * gauss(x, 0.3) * gauss(y + 0.62, 0.14) * front;
    z += (female ? 0.02 : 0.05) * gauss(x, sculptFace ? 0.3 : 0.22) * gauss(y + 0.9, 0.09) * front;
    if (sculptFace) {
      const face = smooth(0.45, 0.9, z);
      // Nose: a ridge from between the eyes to a rounded tip, with flared wings and a shadowed underside.
      const along = clamp01((0.06 - y) / 0.41);
      const ridge = (0.03 + 0.15 * along ** 1.5) * smooth(-0.49, -0.37, y) * smooth(0.12, 0.02, y);
      z += ridge * gauss(x, 0.055 + 0.06 * along) * face;
      z += 0.045 * gauss(x, 0.085) * gauss(y + 0.34, 0.05) * face;
      for (const s of [-1, 1]) z += 0.055 * gauss(x - s * 0.115, 0.045) * gauss(y + 0.39, 0.04) * face;
      z -= 0.035 * gauss(x, 0.12) * gauss(y + 0.445, 0.02) * face;
      // Philtrum, lips, the line between them and the fold under the lower lip.
      for (const s of [-1, 1]) z += 0.014 * gauss(x - s * 0.05, 0.025) * gauss(y + 0.5, 0.04) * face;
      z += 0.05 * gauss(x, 0.2) * gauss(y + MOUTH - 0.05, 0.032) * face;
      z += 0.058 * gauss(x, 0.17) * gauss(y + MOUTH + 0.05, 0.038) * face;
      z -= 0.042 * gauss(x, 0.21) * gauss(y + MOUTH, 0.016) * face;
      z -= 0.034 * gauss(x, 0.2) * gauss(y + MOUTH + 0.145, 0.03) * face;
      // Faint folds from the nose wings to the corners of the mouth.
      for (const s of [-1, 1]) z -= 0.014 * gauss(x - s * (0.19 + (-y - 0.42) * 0.45), 0.03) * smooth(-0.39, -0.47, y) * smooth(-0.69, -0.61, y) * face;
    }
    return out.set(hc.x + x * hs.x, hc.y + y * hs.y, hc.z + z * hs.z);
  };
  const dir = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
  const surface = (x: number, y: number, z: number) => sculpt(dir(x, y, z));
  const headWeights: Weights = B.head;

  const shell = (offset: (d: THREE.Vector3) => number, widthSegments = 36, heightSegments = 26) => {
    const g = new THREE.SphereGeometry(1, segs(widthSegments, 12), segs(heightSegments, 8));
    const p = g.getAttribute("position");
    const d = new THREE.Vector3(), out = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      d.fromBufferAttribute(p, i).normalize();
      sculpt(d, out);
      const t = offset(d);
      n.copy(out).sub(hc).divide(hs).divide(hs).normalize();
      out.addScaledVector(n, t);
      p.setXYZ(i, out.x, out.y, out.z);
    }
    g.computeVertexNormals();
    return g;
  };

  const stubble = shape.beard === "stubble";
  const skinTint = (p: THREE.Vector3) => {
    const d = new THREE.Vector3().subVectors(p, hc).divide(hs);
    const c = tmpColor.setRGB(1, 1, 1);
    if (d.length() < 1.6) {
      const lips = gauss(d.x, 0.17) * gauss(d.y + (sculptFace ? MOUTH : 0.64), 0.06) * smooth(0.6, 0.9, d.z);
      c.lerp(sculptFace ? new THREE.Color(0.84, 0.56, 0.52) : new THREE.Color(0.93, 0.66, 0.62), lips * (sculptFace ? 0.95 : 0.85));
      const cheeks = gauss(Math.abs(d.x) - 0.55, 0.18) * gauss(d.y + 0.25, 0.16) * smooth(0.2, 0.7, d.z);
      c.lerp(new THREE.Color(1, 0.86, 0.82), cheeks * 0.35);
      const sockets = gauss(Math.abs(d.x) - 0.37, 0.13) * gauss(d.y + 0.02, 0.09) * smooth(0.6, 0.9, d.z);
      c.lerp(new THREE.Color(0.8, 0.7, 0.68), sockets * 0.5);
      if (sculptFace) {
        // Warmer nose, ears and cheeks, a darker mouth line and weathered, sun-touched skin.
        c.lerp(new THREE.Color(1, 0.78, 0.72), gauss(d.x, 0.12) * gauss(d.y + 0.33, 0.08) * smooth(0.7, 0.95, d.z) * 0.45);
        c.lerp(new THREE.Color(1, 0.8, 0.74), gauss(Math.abs(d.x) - 0.95, 0.12) * 0.35);
        c.lerp(new THREE.Color(0.42, 0.27, 0.25), gauss(d.x, 0.2) * gauss(d.y + MOUTH, 0.022) * smooth(0.7, 0.92, d.z) * 0.8);
        // Lid creases and soft shadow under the eyes.
        c.lerp(new THREE.Color(0.7, 0.55, 0.52), gauss(Math.abs(d.x) - 0.38, 0.11) * gauss(d.y - 0.085, 0.025) * smooth(0.6, 0.9, d.z) * 0.45);
        c.lerp(new THREE.Color(0.78, 0.64, 0.64), gauss(Math.abs(d.x) - 0.4, 0.1) * gauss(d.y + 0.13, 0.03) * smooth(0.6, 0.9, d.z) * 0.3);
        c.multiplyScalar(0.97 + 0.03 * Math.sin(d.x * 19 + d.y * 13) * Math.sin(d.y * 17 - d.z * 11));
      }
      // Riders far away have no eyeballs; painted eyes and brows read the same at that size.
      if (tiny) {
        c.lerp(new THREE.Color(0.12, 0.1, 0.09), smooth(0.45, 0.8, sockets) * 0.8);
        c.lerp(new THREE.Color(0.25, 0.2, 0.17), gauss(Math.abs(d.x) - 0.37, 0.12) * gauss(d.y - 0.16, 0.04) * smooth(0.6, 0.9, d.z) * 0.7);
      }
      if (stubble || shape.beard === "full") {
        const jaw = smooth(-0.3, -0.5, d.y) * smooth(-0.4, 0.1, d.z) * (1 - lips * 1.4);
        const upperLip = gauss(d.x, 0.2) * gauss(d.y + 0.53, 0.05) * smooth(0.7, 0.9, d.z);
        if (sculptFace) {
          // Short dark-brown stubble, densest on the chin and upper lip.
          const beardLine = smooth(-0.24, -0.42, d.y + 0.25 * smooth(0.5, 0.95, d.z) * (1 - Math.abs(d.x)));
          const amount = clamp01(Math.max(beardLine * smooth(-0.45, 0.05, d.z) * smooth(-1.3, -1.05, d.y), gauss(d.x, 0.2) * gauss(d.y + 0.47, 0.035) * smooth(0.7, 0.9, d.z) * 1.1) * (1 - lips * 1.6));
          c.lerp(new THREE.Color(0.5, 0.4, 0.35), amount * (0.5 + 0.12 * smooth(-0.6, -0.95, d.y)));
        } else c.lerp(new THREE.Color(0.66, 0.62, 0.6), clamp01(Math.max(jaw, upperLip)) * 0.6);
      }
    }
    return c;
  };

  mesh.add("skin", sculptFace ? shell(() => 0, 128, 112) : shell(() => 0, 40, 30), null, headWeights, skinTint);
  // Neck, blending from the shoulders into the head.
  const thick = hero ? 0.011 : 0;
  const neck = tube([
    { y: 1.49 * k, w: 0.06 + thick, f: 0.057 + thick, b: 0.058 + thick, z: -0.004 },
    { y: 1.54 * k, w: 0.055 + thick, f: 0.052 + thick, b: 0.056 + thick, z: 0 },
    { y: 1.6 * k, w: 0.053 + thick, f: 0.051 + thick * 0.5, b: 0.056 + thick, z: 0.004 },
    { y: 1.66 * k, w: 0.05 + thick * 0.5, f: 0.046, b: 0.056 + thick * 0.5, z: -0.004 },
  ], sculptFace ? 32 : 16);
  mesh.add("skin", neck, null, p => blend(p.y, 1.57 * k, 0.03, B.body, B.head), skinTint);

  // Eyes: forward-facing eyeballs painted with iris and pupil, half hidden by lids.
  const iris = hero ? new THREE.Color(0x5e6b45) : IRIS[seed % IRIS.length];
  const eyeR = female ? 0.0112 : hero ? 0.0121 : 0.0114;
  for (const side of [-1, 1]) {
    const s = surface(side * 0.37, -0.02, 0.92);
    const center = new THREE.Vector3(s.x, s.y, s.z - eyeR + 0.0035);
    const eye = new THREE.SphereGeometry(eyeR, segs(18), segs(14, 6));
    eye.rotateX(Math.PI / 2);
    mesh.add("eye", eye, at(center.x, center.y, center.z), headWeights, (p) => {
      const a = new THREE.Vector3().subVectors(p, center).normalize().z;
      const c = tmpColor.setRGB(0.93, 0.9, 0.86);
      // Iris with a darker limbal ring and a lighter band around the pupil.
      if (a > 0.86) c.copy(iris).multiplyScalar(0.55 + 0.6 * smooth(0.86, 0.93, a)).lerp(new THREE.Color(0.02, 0.02, 0.02), smooth(0.955, 0.975, a));
      else c.lerp(new THREE.Color(0.72, 0.62, 0.58), smooth(0.2, -0.4, a));
      return c;
    });
    if (fine) {
      // The hero's lids sit higher, for an open, alert look, and are drawn out sideways into an almond shape.
      const lidTilt = hero ? 0.36 : 0.5;
      const almond = hero ? 1.2 : 1;
      const lid = new THREE.SphereGeometry(eyeR * 1.1, 16, 8, 0, Math.PI * 2, 0, 1.0);
      mesh.add("skin", lid, at(center.x, center.y + 0.0006, center.z, almond, 1, 1, lidTilt, 0, 0), headWeights, skinTint);
      const lower = new THREE.SphereGeometry(eyeR * 1.06, 16, 5, 0, Math.PI * 2, Math.PI - 0.6, 0.6);
      mesh.add("skin", lower, at(center.x, center.y, center.z, almond, 1, 1, hero ? -0.62 : -0.55, 0, 0), headWeights, skinTint);
      // Lash line along the rim of the upper lid.
      const lash = new THREE.SphereGeometry(eyeR * 1.13, 16, 1, Math.PI * 0.08, Math.PI * 0.84, 0.86, 0.16);
      mesh.add("eye", lash, at(center.x, center.y + 0.0006, center.z, almond, 1, 1, lidTilt, 0, 0), headWeights, () => tmpColor.setRGB(0.05, 0.035, 0.03));
    }
    if (sculptFace) {
      // Straight, tapered brows that follow the brow ridge: full and set low at the inner end, thinning towards the temple.
      const browAt = (t: number) => surface(side * (0.15 + 0.44 * t), 0.135 + 0.07 * t - 0.075 * t * t, 0.9);
      for (let j = 0; j < 7; j++) {
        const t = (j + 0.5) / 7;
        const p = browAt(t);
        const normal = p.clone().sub(hc).divide(hs).divide(hs).normalize();
        const along = browAt(t + 0.02).sub(browAt(t - 0.02));
        along.addScaledVector(normal, -along.dot(normal)).normalize();
        const up = normal.clone().cross(along);
        const m = new THREE.Matrix4().makeBasis(along, up, normal).scale(new THREE.Vector3(0.012, 0.0068 * (1 - 0.5 * t), 0.004));
        m.setPosition(p.addScaledVector(normal, -0.0009));
        mesh.add("hair", ROUND_BOX, m, headWeights);
      }
    } else {
      // Brows follow the brow ridge, lower at the outer end.
      const brow = surface(side * 0.37, 0.16, 0.9);
      mesh.add("hair", ROUND_BOX, at(brow.x, brow.y, brow.z - 0.001, female ? 0.026 : 0.03, female ? 0.0042 : 0.0062, 0.008, 0.15, side * 0.38, side * 0.05), headWeights);
    }
    // Ears.
    const ear = surface(side, -0.18, -0.06);
    mesh.add("skin", SPHERE, at(ear.x + side * 0.004, ear.y, ear.z, 0.011, female ? 0.026 : 0.03, 0.019, 0, side * -0.35, side * 0.12), headWeights, skinTint);
    if (fine) mesh.add("skin", SMALL_SPHERE, at(ear.x + side * 0.008, ear.y - 0.002, ear.z + 0.002, 0.006, 0.019, 0.011, 0, side * -0.35, 0), headWeights, () => tmpColor.setRGB(0.8, 0.62, 0.58));
    // The rolled rim of the outer ear, from above the ear canal over the top and down to the lobe.
    if (sculptFace) mesh.add("skin", EAR_RIM, at(ear.x + side * 0.004, ear.y, ear.z, 0.011, 0.03, 0.019, 0, side * -0.35, side * 0.12).multiply(new THREE.Matrix4().makeTranslation(side * 0.45, 0, 0)), headWeights, skinTint);
  }
  // Nose: bridge, tip and wings.
  if (!sculptFace) {
  const bridge = surface(0, -0.18, 1);
  mesh.add("skin", SPHERE, at(bridge.x, bridge.y, bridge.z - 0.003, female ? 0.009 : 0.0105, 0.024, 0.012, -0.3, 0, 0), headWeights, skinTint);
  const tip = surface(0, -0.38, 1);
  mesh.add("skin", SPHERE, at(tip.x, tip.y, tip.z + (female ? 0.009 : 0.011), female ? 0.009 : 0.0105, 0.009, 0.0098), headWeights, skinTint);
  for (const side of fine ? [-1, 1] : []) {
    const wing = surface(side * 0.14, -0.42, 0.99);
    mesh.add("skin", SPHERE, at(wing.x, wing.y, wing.z + 0.005, 0.0085, 0.0075, 0.009), headWeights, skinTint);
  }
  // Lips.
  const mouth = surface(0, -0.64, 1);
  mesh.add("skin", SPHERE, at(mouth.x, mouth.y + 0.0045, mouth.z - 0.002, female ? 0.02 : 0.022, female ? 0.0055 : 0.0045, 0.008), headWeights, () => tmpColor.setRGB(0.86, 0.6, 0.56));
  mesh.add("skin", SPHERE, at(mouth.x, mouth.y - 0.004, mouth.z - 0.002, female ? 0.019 : 0.02, female ? 0.0065 : 0.0055, 0.0085), headWeights, () => tmpColor.setRGB(0.88, 0.63, 0.59));
  if (fine) mesh.add("skin", BOX, at(mouth.x, mouth.y, mouth.z + 0.001, 0.034, 0.0012, 0.006), headWeights, () => tmpColor.setRGB(0.32, 0.2, 0.18));
  }

  // ---------- Hair and beard ----------
  const style = shape.hairStyle;
  if (style !== "bald") {
    const thickness = style === "crop" ? 0.006 : style === "long" ? 0.014 : style === "swept" ? 0.007 : 0.011;
    const hairline = (d: THREE.Vector3) => {
      const az = Math.atan2(d.x, d.z);
      const a = Math.abs(az);
      let h = a < 0.5 ? 0.58 : a < 1.0 ? THREE.MathUtils.lerp(0.58, 0.46, (a - 0.5) / 0.5) : a < 1.6 ? THREE.MathUtils.lerp(0.46, 0.18, (a - 1) / 0.6) : THREE.MathUtils.lerp(0.18, -0.52, smooth(1.6, 2.6, a));
      if (style === "long") h = a < 0.55 ? 0.56 : a < 1.4 ? THREE.MathUtils.lerp(0.56, -0.2, smooth(0.55, 1.4, a)) : -0.75;
      // A fuller, lower hairline for the hero's swept hair.
      if (style === "swept") h -= 0.07 * smooth(1.2, 0.3, a);
      // Sideburns just in front of the ears.
      if (style !== "long") h -= 0.36 * gauss(a - 1.4, 0.07);
      return h;
    };
    const hairShell = shell(d => {
      const coverage = smooth(-0.08, 0.08, d.y - hairline(d));
      const clump = 0.0016 * Math.sin(d.x * 23 + d.y * 17) * Math.sin(d.z * 19 - d.y * 11);
      const az = Math.abs(Math.atan2(d.x, d.z));
      const volume = style === "long" ? 0.006 * smooth(0, 0.8, d.y) + 0.01 * gauss(az - 1.57, 0.45) * smooth(-0.6, 0.1, d.y)
        : style === "bun" ? -0.002 : 0.004 * smooth(0.3, 0.9, d.y) - 0.004 * smooth(0.4, -0.2, d.y);
      // Blending through the skin surface gives a smooth, natural hairline.
      return THREE.MathUtils.lerp(-0.004, thickness + volume + clump, coverage);
    }, 64, 48);
    mesh.add("hair", hairShell, null, headWeights);
    if (style === "swept" && fine) addSweptHair(mesh, { sculpt, center: hc, size: hs, hairline, weights: headWeights });
    if (style === "bun") {
      const bun = surface(0, 0.55, -0.85);
      mesh.add("hair", SPHERE, at(bun.x, bun.y + 0.01, bun.z - 0.02, 0.042, 0.038, 0.04), headWeights);
    }
    if (style === "long") {
      // Shoulder-length hair hanging behind the neck.
      const back = tube([
        { y: 1.495 * k, w: 0.094, f: 0.028, b: 0.034, z: -0.07 },
        { y: 1.56 * k, w: 0.092, f: 0.034, b: 0.04, z: -0.06 },
        { y: 1.63 * k, w: 0.088, f: 0.045, b: 0.05, z: -0.045 },
        { y: 1.72 * k, w: 0.084, f: 0.06, b: 0.064, z: -0.025 },
      ], 18, { bottom: true });
      mesh.add("hair", back, null, p => blend(p.y, 1.55 * k, 0.05, B.body, B.head));
    }
  }
  if (shape.beard === "full") {
    const beard = shell(d => {
      const az = Math.abs(Math.atan2(d.x, d.z));
      const reach = az < 0.6 ? -0.46 : az < 1.38 ? THREE.MathUtils.lerp(-0.46, -0.14, smooth(0.6, 1.38, az)) : -1;
      const lips = gauss(d.x, 0.2) * gauss(d.y + 0.64, 0.055);
      const coverage = smooth(0.03, -0.03, d.y - reach) * smooth(-0.55, -0.2, d.z) * (1 - smooth(0.25, 0.5, lips));
      return THREE.MathUtils.lerp(-0.003, 0.011 + 0.004 * smooth(-0.6, -1, d.y), coverage);
    }, 36, 26);
    mesh.add("hair", beard, null, headWeights);
  }

  if (hero) {
    buildHeroBody({ mesh, rig, fine, skinTint });
    return mesh.build();
  }

  // ---------- Torso ----------
  const torso = TORSO[build];
  const garment = (from: number, to: number, ease: number, hemFlare: number, step = 0.04, p = 2.15) => {
    const rings: Ring[] = [];
    const ys: number[] = [];
    for (let y = from; y < to - 1e-3; y += step) ys.push(y);
    ys.push(to);
    for (const y of ys) {
      const [w, f, b] = profile(torso, y);
      const flare = hemFlare * smooth(from + 0.08, from, y);
      rings.push({ y: y * k, w: w + ease + flare, f: f + ease + flare * 0.8, b: b + ease + flare, p });
    }
    return rings;
  };
  const bodyW: Weights = B.body;
  const coatEase = outfit === "traveller" ? 0.014 : outfit === "thief" ? 0.016 : outfit === "cook" ? 0.012 : 0.007;
  const hem = outfit === "traveller" ? 0.84 : outfit === "police" ? 0.98 : outfit === "cook" ? 0.84 : outfit === "thief" ? 0.85 : shape.variant === 2 ? 0.86 : 0.9;
  // Seams and plackets are darker in the vertex colour so the cloth reads as tailored.
  const coatTint = (p: THREE.Vector3) => {
    const c = tmpColor.setRGB(1, 1, 1);
    const yk = p.y / k;
    if (outfit === "traveller" || outfit === "police" || (outfit === "casual" && shape.variant !== 0)) {
      c.multiplyScalar(1 - 0.18 * gauss(p.x, 0.004) * smooth(0.0, 0.08, p.z));
    }
    c.multiplyScalar(1 - 0.12 * gauss(yk - hem, 0.012));
    const shoulderSeam = gauss(Math.abs(p.x) - (female ? 0.15 : 0.165), 0.004) * smooth(1.36, 1.42, yk);
    c.multiplyScalar(1 - 0.15 * shoulderSeam);
    return c;
  };
  mesh.add("trousers", tube(garment(0.82, 1.07, 0.006, 0), 22, { bottom: true }), null, bodyW);
  const top = tube(garment(hem, 1.53, coatEase, outfit === "traveller" || outfit === "thief" ? 0.01 : 0.004), 24, { top: true });
  if (female) {
    // A soft bust sculpted into the garment itself, so no seam or crease shows.
    const p = top.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      if (z <= 0) continue;
      const x = p.getX(i), y = p.getY(i);
      const lift = 0.024 * Math.max(gauss(x - 0.06, 0.042), gauss(x + 0.06, 0.042)) * gauss(y - 1.255 * k, 0.05);
      p.setZ(i, z + lift * smooth(0.02, 0.08, z));
    }
    top.computeVertexNormals();
  }
  mesh.add("coat", top, null, bodyW, coatTint);

  // ---------- Arms and hands ----------
  const sleeveEase = outfit === "traveller" || outfit === "thief" ? 0.01 : 0.006;
  // Police wear the short-sleeved summer uniform shirt.
  const sleeveEnd = outfit === "police" ? 0.2 : 0.525;
  const sideList = [-1, 1] as const;
  for (const side of sideList) {
    const arm = side < 0 ? B.armL : B.armR;
    const elbow = side < 0 ? B.elbowL : B.elbowR;
    const hand = side < 0 ? B.handL : B.handR;
    const sx = side * rig.shoulderX;
    const sy = rig.shoulderY;
    const r = female ? 0.9 : 1;
    const elbowY = sy - rig.upperArm;
    const wristY = elbowY - rig.forearm;
    const armWeights = (p: THREE.Vector3): [number, number, number] => {
      if (p.y < wristY + 0.02) return blend(p.y, wristY, 0.012, hand, elbow);
      // The top of the sleeve shares half its motion with the shoulder so the seam does not lift off the torso.
      if (p.y > sy - 0.02) return [arm, B.body, 1 - 0.5 * smooth(sy - 0.02, sy + 0.04, p.y)];
      return blend(p.y, elbowY, 0.035, elbow, arm);
    };
    const rings = (from: number, to: number, ease: number) => {
      const list: Ring[] = [];
      for (let d = to; d > from - 1e-4; d -= 0.035) {
        const [radius] = profile(ARM, d / k);
        list.push({ y: sy - d, w: radius * r + ease, f: radius * r * 1.04 + ease, x: sx });
      }
      if (list[list.length - 1].y < sy - from - 1e-4) list.push({ y: sy - from, w: profile(ARM, from / k)[0] * r + ease, f: profile(ARM, from / k)[0] * r * 1.04 + ease, x: sx });
      return list;
    };
    const sleeve = rings(-0.015, sleeveEnd * k, sleeveEase);
    // Cuffs flare a little at the opening.
    sleeve[0].w += 0.004; sleeve[0].f += 0.004;
    mesh.add("coat", tube(sleeve, 16, { top: true }), null, armWeights, coatTint);
    mesh.add("coat", SPHERE, at(sx - side * 0.006, sy - 0.012, 0, 0.049 * r + sleeveEase * 0.5, 0.036 * r + sleeveEase * 0.5, 0.05 * r + sleeveEase * 0.5), arm);
    if (sleeveEnd < 0.5) {
      mesh.add("skin", tube(rings(sleeveEnd * k - 0.02, 0.55 * k, 0), 14), null, armWeights, skinTint);
    } else {
      mesh.add("skin", tube(rings(0.5 * k, 0.57 * k, -0.002), 12), null, armWeights, skinTint);
    }
    if (outfit === "traveller") {
      mesh.add("leather", SPHERE, at(sx, elbowY - 0.01, -0.038 * r - sleeveEase + 0.004, 0.034, 0.05, 0.012), p => blend(p.y, elbowY, 0.035, elbow, arm), col(L.trim));
    }
    const handSlot: Slot = outfit === "thief" ? "leather" : "skin";
    addHand(mesh, {
      side, x: sx, wristY, scale: female ? 0.9 : 1, fine, tiny,
      slot: handSlot, tint: handSlot === "skin" ? skinTint : col(L.trim),
    });
    if (sleeveEnd > 0.5 && (outfit === "traveller" || outfit === "cook")) {
      // Cuff band.
      const leatherCuff = outfit === "traveller";
      mesh.add(leatherCuff ? "leather" : "coat", tube([
        { y: sy - sleeveEnd * k - 0.002, w: 0.036 * r + sleeveEase, f: 0.037 * r + sleeveEase, x: sx },
        { y: sy - sleeveEnd * k + 0.03, w: 0.037 * r + sleeveEase, f: 0.038 * r + sleeveEase, x: sx },
      ], 16), null, armWeights, leatherCuff ? col(L.trim) : () => tmpColor.setRGB(0.82, 0.82, 0.82));
    }
  }

  // ---------- Legs and footwear ----------
  const boots = outfit === "traveller" || outfit === "police" || outfit === "thief";
  for (const side of sideList) {
    const leg = side < 0 ? B.legL : B.legR;
    const knee = side < 0 ? B.kneeL : B.kneeR;
    const hx = side * rig.hipX;
    const kneeY = rig.hipY - rig.thigh;
    const legWeights = (p: THREE.Vector3): [number, number, number] => {
      if (p.y > rig.hipY - 0.02) return blend(p.y, rig.hipY + 0.03, 0.05, leg, B.body);
      return blend(p.y, kneeY, 0.04, knee, leg);
    };
    const rings: Ring[] = [];
    const ease = outfit === "police" ? 0.01 : 0.008;
    const bottom = boots ? 0.8 : 0.835;
    for (let d = bottom; d > -0.08 - 1e-4; d -= 0.04) {
      const [front, back] = profile(LEG, d);
      const y = rig.hipY - d * k;
      const loose = d > 0.45 && !boots;
      let fr = (female ? 0.96 : 1) * (loose ? Math.max(front, 0.052) : front) + ease;
      let br = (female ? 0.96 : 1) * (loose ? Math.max(back, 0.054) : back) + ease;
      // Tucked into the boot shaft; the ring just above stays full so the cloth bunches over the rim.
      if (boots && y < 0.27) { fr = Math.min(fr, 0.046); br = Math.min(br, 0.048); }
      // The top of the thigh tucks in under the pelvis instead of bulging out at the hips.
      rings.push({ y, w: (fr + br) / 2, f: fr, b: br, x: hx - side * (0.004 * smooth(0, 0.4, d) + 0.012 * smooth(0.04, -0.08, d)) });
    }
    const trouserTint = (p: THREE.Vector3) => {
      const outer = Math.atan2(p.z, (p.x - hx) * side);
      return tmpColor.setRGB(1, 1, 1).multiplyScalar(1 - 0.16 * gauss(outer, 0.05));
    };
    mesh.add("trousers", tube(rings, 18), null, legWeights, trouserTint);
    if (outfit === "traveller") {
      // Cargo pocket on the outer thigh.
      mesh.add("trousers", ROUND_BOX, at(hx + side * 0.083, rig.hipY - 0.27, 0.01, 0.018, 0.11, 0.09), leg, () => tmpColor.setRGB(0.88, 0.88, 0.88));
      mesh.add("trousers", ROUND_BOX, at(hx + side * 0.088, rig.hipY - 0.22, 0.01, 0.014, 0.025, 0.095), leg, () => tmpColor.setRGB(0.8, 0.8, 0.8));
    }
    // Footwear: the upper is a sculpted sphere with a flat sole slab underneath.
    const fx = hx;
    const length = female && !boots ? 0.245 : 0.265;
    const upperTop = (t: number) => boots ? THREE.MathUtils.lerp(0.13, 0.05, smooth(0.25, 0.85, t)) : THREE.MathUtils.lerp(0.085, 0.045, smooth(0.25, 0.85, t));
    const foot = new THREE.SphereGeometry(1, segs(20), segs(14, 6));
    const pos = foot.getAttribute("position");
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const t = (v.z + 1) / 2;
      const width = (0.042 + 0.012 * smooth(0, 0.55, t) - 0.01 * smooth(0.7, 1, t)) * (female ? 0.92 : 1);
      const top = upperTop(t);
      const y = v.y > 0 ? 0.022 + v.y * (top - 0.022) : 0.022 + v.y * 0.006;
      pos.setXYZ(i, fx + v.x * width, y, -0.055 + t * length);
    }
    foot.computeVertexNormals();
    if (sneakers) mesh.add("accent", foot, null, knee);
    else mesh.add("leather", foot, null, knee, col(L.boot));
    const sole = new THREE.SphereGeometry(1, segs(18), 6);
    const sp = sole.getAttribute("position");
    for (let i = 0; i < sp.count; i++) {
      v.fromBufferAttribute(sp, i);
      const t = (v.z + 1) / 2;
      const width = (0.047 + 0.012 * smooth(0, 0.55, t) - 0.012 * smooth(0.72, 1, t)) * (female ? 0.92 : 1);
      sp.setXYZ(i, fx + v.x * width, 0.012 + v.y * (boots ? 0.013 : 0.011), -0.06 + t * (length + 0.01));
    }
    sole.computeVertexNormals();
    mesh.add("leather", sole, null, knee, col(L.sole));
    if (boots) {
      mesh.add("leather", tube([
        { y: 0.07, w: 0.048, f: 0.05, b: 0.047, x: fx, z: 0.004 },
        { y: 0.15, w: 0.051, f: 0.053, b: 0.051, x: fx, z: 0.002 },
        { y: 0.235, w: 0.055, f: 0.057, b: 0.057, x: fx },
        { y: 0.258, w: 0.058, f: 0.06, b: 0.06, x: fx },
      ], 16, { top: true }), null, knee, col(L.boot));
      mesh.add("leather", BOX, at(fx, 0.018, -0.035, 0.07, 0.03, 0.055), knee, col(L.sole));
    }
    // Laces across the instep, crossing up the shaft on boots.
    for (let i = 0; i < (fine ? boots ? 5 : 3 : 0); i++) {
      const shaft = boots && i < 2;
      const z = boots ? 0.03 + i * 0.026 : 0.06 + i * 0.022;
      const y = shaft ? 0.13 + (1 - i) * 0.045 : upperTop((z + 0.055) / length) + 0.001;
      mesh.add("leather", BOX, at(fx, y, shaft ? 0.055 : z, 0.03, 0.003, 0.006, shaft ? 0 : -0.5), knee, col(L.lace));
    }
  }

  // ---------- Outfit details ----------
  const chest = (y: number, x = 0) => {
    const [w, f] = profile(torso, y / k);
    const across = Math.min(0.95, Math.abs(x) / (w + coatEase));
    return (f + coatEase) * Math.sqrt(1 - across * across);
  };
  const belt = (y: number, height: number, ease: number, slot: Slot, tint: Tint) => {
    const [w, f, b] = profile(torso, y / k);
    mesh.add(slot, tube([
      { y: y - height / 2, w: w + ease, f: f + ease, b: b + ease, p: 2.15 },
      { y: y + height / 2, w: w + ease, f: f + ease, b: b + ease, p: 2.15 },
    ], 24), null, bodyW, tint);
    return f + ease;
  };
  const brass = () => tmpColor.setRGB(0.78, 0.62, 0.36);
  const steel = () => tmpColor.setRGB(0.74, 0.76, 0.78);
  if (outfit === "traveller") {
    const front = belt(1.045 * k, 0.045, coatEase + 0.006, "leather", col(L.belt));
    mesh.add("metal", ROUND_BOX, at(0, 1.045 * k, front + 0.003, 0.05, 0.05, 0.008), bodyW, brass);
    mesh.add("leather", ROUND_BOX, at(0.15, 1.0 * k, 0.05, 0.035, 0.08, 0.07, 0, 0.9), bodyW, col(L.trim));
    // Placket buttons and chest pockets with flaps.
    for (let i = 0; i < 4; i++) {
      const y = (1.13 + i * 0.09) * k;
      if (fine) mesh.add("metal", DISC, at(0, y, chest(y) + 0.002, 0.008, 0.004, 0.008, Math.PI / 2), bodyW, () => tmpColor.setRGB(0.3, 0.26, 0.22));
    }
    for (const side of sideList) {
      const y = 1.29 * k, x = side * 0.085;
      const z = chest(y, x);
      mesh.add("coat", ROUND_BOX, at(x, y - 0.01, z, 0.075, 0.085, 0.014, -0.08, side * 0.35), bodyW, () => tmpColor.setRGB(0.93, 0.93, 0.93));
      mesh.add("coat", ROUND_BOX, at(x, y + 0.03, z + 0.005, 0.082, 0.028, 0.012, -0.12, side * 0.35), bodyW, () => tmpColor.setRGB(0.82, 0.82, 0.82));
      if (fine) mesh.add("metal", DISC, at(x, y + 0.026, z + 0.012, 0.006, 0.004, 0.006, Math.PI / 2 - 0.1), bodyW, () => tmpColor.setRGB(0.3, 0.26, 0.22));
    }
    // Knitted scarf wound around the neck with one end tucked under the jacket.
    mesh.add("accent", tube([
      { y: 1.495 * k, w: 0.085, f: 0.083, b: 0.078, z: 0.004 },
      { y: 1.525 * k, w: 0.081, f: 0.08, b: 0.074, z: 0.006 },
      { y: 1.565 * k, w: 0.072, f: 0.072, b: 0.07, z: 0.006 },
      { y: 1.59 * k, w: 0.066, f: 0.066, b: 0.068, z: 0.004 },
    ], 20, { top: true }), null, p => blend(p.y, 1.575 * k, 0.04, B.body, B.head));
    mesh.add("accent", ROUND_BOX, at(0.03, 1.4 * k, chest(1.4 * k, 0.03) + 0.004, 0.05, 0.13, 0.016, -0.12, 0.05, 0.1), bodyW);
  } else if (outfit === "police") {
    const front = belt(1.0 * k, 0.055, 0.016, "leather", col(L.belt));
    mesh.add("metal", ROUND_BOX, at(0, 1.0 * k, front + 0.004, 0.05, 0.042, 0.01), bodyW, steel);
    for (const [x, w] of [[0.12, 0.045], [-0.12, 0.05], [0.165, 0.035], [-0.165, 0.04]]) {
      const [tw, tf] = profile(torso, 1.0);
      const across = Math.min(0.9, Math.abs(x) / (tw + 0.016));
      mesh.add("leather", ROUND_BOX, at(x, 0.985 * k, (tf + 0.016) * Math.sqrt(1 - across * across) + 0.012, w, 0.07, 0.035, 0, Math.sign(x) * 0.6), bodyW, col(L.belt));
    }
    for (let i = 0; i < 5; i++) {
      const y = (1.07 + i * 0.085) * k;
      if (fine) mesh.add("metal", DISC, at(0, y, chest(y) + 0.002, 0.0065, 0.003, 0.0065, Math.PI / 2), bodyW, () => tmpColor.setRGB(0.15, 0.17, 0.22));
    }
    for (const side of sideList) {
      const y = 1.29 * k, x = side * 0.085;
      mesh.add("coat", ROUND_BOX, at(x, y, chest(y, x) + 0.002, 0.07, 0.08, 0.012, -0.08, side * 0.35), bodyW, () => tmpColor.setRGB(0.9, 0.9, 0.9));
      mesh.add("coat", ROUND_BOX, at(side * 0.13, 1.5 * k, 0, 0.03, 0.008, 0.11), bodyW, () => tmpColor.setRGB(0.85, 0.85, 0.85));
    }
    // The character faces +Z, so its left side is +X: badge on the left chest, radio on the right.
    mesh.add("metal", ROUND_BOX, at(0.085, 1.355 * k, chest(1.355 * k, 0.085) + 0.008, 0.035, 0.042, 0.006, -0.08, 0.3), bodyW, brass);
    mesh.add("leather", ROUND_BOX, at(-0.095, 1.36 * k, chest(1.36 * k, -0.095) + 0.016, 0.035, 0.07, 0.025, -0.08, -0.3), bodyW, col(0x141416));
    mesh.add("accent", tube([
      { y: 1.505 * k, w: 0.072, f: 0.072, b: 0.07 }, { y: 1.555 * k, w: 0.066, f: 0.066, b: 0.067 },
    ], 18), null, bodyW, () => tmpColor.setRGB(1, 1, 1));
    // Peaked uniform cap with band, visor and badge.
    const crownY = rig.headCenter.y + rig.headSize.y * 0.52;
    mesh.add("coat", tube([
      { y: crownY - 0.01, w: 0.096, f: 0.112, b: 0.104, z: 0.006 },
      { y: crownY + 0.035, w: 0.098, f: 0.114, b: 0.106, z: 0.006 },
      { y: crownY + 0.078, w: 0.109, f: 0.132, b: 0.11, z: 0.014 },
      { y: crownY + 0.088, w: 0.105, f: 0.126, b: 0.106, z: 0.014 },
    ], 24, { top: true }), null, headWeights, () => tmpColor.setRGB(0.82, 0.82, 0.82));
    mesh.add("leather", tube([
      { y: crownY - 0.012, w: 0.0975, f: 0.1135, b: 0.1055, z: 0.006 },
      { y: crownY + 0.02, w: 0.099, f: 0.115, b: 0.107, z: 0.006 },
    ], 24), null, headWeights, col(0x1f2430));
    mesh.add("leather", SPHERE, at(0, crownY - 0.008, 0.112, 0.09, 0.008, 0.06, 0.25), headWeights, col(0x0c0c0d));
    mesh.add("metal", ROUND_BOX, at(0, crownY + 0.035, 0.123, 0.026, 0.03, 0.006, -0.1), headWeights, brass);
  } else if (outfit === "thief") {
    // Hood framing the face, a bandana over nose and mouth and a pouch pocket.
    const hood = shell(d => {
      const face = smooth(0.35, 0.7, d.z) * smooth(0.62, 0.4, d.y) * smooth(-0.85, -0.55, d.y);
      return face > 0.5 ? -0.01 : 0.028 + 0.012 * smooth(0, -0.8, d.z);
    }, 32, 22);
    mesh.add("coat", hood, null, headWeights, (p) => tmpColor.setRGB(1, 1, 1).multiplyScalar(0.92 + 0.08 * smooth(hc.y - 0.1, hc.y + 0.1, p.y)));
    mesh.add("accent", shell(d => {
      const cover = smooth(0.12, 0.0, d.y + 0.1) * smooth(-0.3, 0.1, d.z);
      // Draped over the nose, so the cloth stands off the face below it.
      const nose = 0.022 * gauss(d.x, 0.22) * smooth(-0.1, -0.3, d.y) * smooth(0.6, 0.95, d.z);
      return THREE.MathUtils.lerp(-0.008, 0.016 + nose, cover);
    }, 40, 30), null, headWeights);
    mesh.add("coat", ROUND_BOX, at(0, 0.98 * k, chest(0.98 * k) + 0.008, 0.2, 0.1, 0.02, -0.04), bodyW, () => tmpColor.setRGB(0.85, 0.85, 0.85));
    belt(1.0 * k, 0.03, 0.006, "leather", col(L.belt));
    mesh.add("accent", tube([
      { y: 1.49 * k, w: 0.068, f: 0.066, b: 0.066 }, { y: 1.62 * k, w: 0.058, f: 0.06, b: 0.062 },
    ], 18), null, p => blend(p.y, 1.575 * k, 0.04, B.body, B.head));
  } else if (outfit === "cook") {
    for (const side of sideList) for (let i = 0; i < 3; i++) {
      const y = (1.12 + i * 0.1) * k, x = side * 0.05;
      if (fine) mesh.add("metal", DISC, at(x, y, chest(y, x) + 0.002, 0.008, 0.005, 0.008, Math.PI / 2), bodyW, () => tmpColor.setRGB(0.9, 0.9, 0.86));
    }
    mesh.add("accent", tube([
      { y: 1.495 * k, w: 0.08, f: 0.08, b: 0.075 }, { y: 1.555 * k, w: 0.07, f: 0.07, b: 0.068 },
    ], 18), null, bodyW);
    const crownY = rig.headCenter.y + rig.headSize.y * 0.45;
    mesh.add("coat", tube([
      { y: crownY - 0.01, w: 0.09, f: 0.104, b: 0.096, z: 0.008 },
      { y: crownY + 0.05, w: 0.091, f: 0.105, b: 0.097, z: 0.008 },
      { y: crownY + 0.12, w: 0.105, f: 0.118, b: 0.11, z: 0.008 },
      { y: crownY + 0.2, w: 0.116, f: 0.126, b: 0.12, z: 0.008 },
      { y: crownY + 0.235, w: 0.104, f: 0.112, b: 0.108, z: 0.008 },
      { y: crownY + 0.25, w: 0.072, f: 0.077, b: 0.074, z: 0.008 },
    ], 24, { top: true }), null, headWeights, (p) => tmpColor.setRGB(1, 1, 1).multiplyScalar(0.94 + 0.06 * Math.sin(Math.atan2(p.x, p.z - 0.008) * 8)));
  } else {
    // Everyday clothes: 0 knit sweater with ribbed collar, 1 shirt with collar and buttons, 2 zip jacket.
    if (shape.variant === 0) {
      mesh.add("coat", tube([
        { y: 1.495 * k, w: 0.08, f: 0.078, b: 0.077 }, { y: 1.545 * k, w: 0.07, f: 0.07, b: 0.068 },
      ], 18), null, bodyW, () => tmpColor.setRGB(0.86, 0.86, 0.86));
      belt(0.905 * k, 0.03, coatEase + 0.003, "coat", () => tmpColor.setRGB(0.88, 0.88, 0.88));
    } else if (shape.variant === 1) {
      for (let i = 0; i < 5; i++) {
        const y = (0.98 + i * 0.1) * k;
        if (fine) mesh.add("metal", DISC, at(0, y, chest(y) + 0.002, 0.0055, 0.003, 0.0055, Math.PI / 2), bodyW, () => tmpColor.setRGB(0.86, 0.84, 0.8));
      }
      for (const side of sideList) {
        mesh.add("coat", ROUND_BOX, at(side * 0.045, 1.49 * k, 0.055, 0.06, 0.012, 0.05, 0.5, side * 0.5, side * 0.25), bodyW, () => tmpColor.setRGB(0.9, 0.9, 0.9));
      }
      const front = belt(0.985 * k, 0.035, 0.012, "leather", col(L.belt));
      mesh.add("metal", ROUND_BOX, at(0, 0.985 * k, front + 0.003, 0.038, 0.032, 0.006), bodyW, steel);
    } else {
      mesh.add("metal", BOX, at(0, 1.18 * k, chest(1.18 * k) + 0.002, 0.008, 0.6 * k, 0.004), bodyW, steel);
      mesh.add("coat", tube([
        { y: 1.495 * k, w: 0.088, f: 0.086, b: 0.082 }, { y: 1.585 * k, w: 0.078, f: 0.078, b: 0.076 },
      ], 18), null, p => blend(p.y, 1.575 * k, 0.04, B.body, B.head), () => tmpColor.setRGB(0.9, 0.9, 0.9));
    }
  }
  return mesh.build();
}

// ---------- Materials ----------

type TextureKind = "weave" | "denim" | "knit" | "leather" | "hair" | "skin";
const textures = new Map<TextureKind, THREE.Texture>();

/** Tileable tangent-space normal map generated from a procedural height field. */
function normalTexture(kind: TextureKind): THREE.Texture {
  const cached = textures.get(kind);
  if (cached) return cached;
  const size = 128;
  const height = new Float32Array(size * size);
  let seed = 17 + kind.length * 31;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const noise = new Float32Array(size * size).map(() => rand());
  const sample = (x: number, y: number) => noise[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let h = 0;
    const u = x / size, v = y / size;
    if (kind === "weave") h = 0.5 + 0.5 * Math.sin((u * 16 + Math.floor(v * 32) % 2 * 0.5) * Math.PI * 2) * Math.sin(v * 32 * Math.PI);
    else if (kind === "denim") h = 0.5 + 0.5 * Math.sin((u + v) * 24 * Math.PI * 2) + (sample(x, y) - 0.5) * 0.4;
    else if (kind === "knit") h = Math.abs(Math.sin(u * 12 * Math.PI)) * (0.6 + 0.4 * Math.sin(v * 24 * Math.PI + Math.sin(u * 12 * Math.PI) * 2));
    else if (kind === "leather") h = (sample(x, y) + sample(x + 1, y) + sample(x, y + 1) + sample(x - 1, y) + sample(x, y - 1)) / 5;
    else if (kind === "hair") h = 0.5 + 0.35 * Math.sin(u * 40 * Math.PI * 2 + sample(x, 0) * 4) + (sample(x, y) - 0.5) * 0.3;
    else h = sample(x, y) * 0.5 + 0.5 * sample(x >> 1, y >> 1);
    height[y * size + x] = h;
  }
  const strength = kind === "skin" ? 0.6 : kind === "leather" ? 2.2 : kind === "hair" ? 2.6 : 1.8;
  const data = new Uint8Array(size * size * 4);
  const h = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
    const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
    const n = new THREE.Vector3(-dx, -dy, 1).normalize();
    const i = (y * size + x) * 4;
    data[i] = (n.x * 0.5 + 0.5) * 255;
    data[i + 1] = (n.y * 0.5 + 0.5) * 255;
    data[i + 2] = (n.z * 0.5 + 0.5) * 255;
    data[i + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  textures.set(kind, texture);
  return texture;
}

const materials = new Map<string, THREE.MeshStandardMaterial>();

export function slotMaterial(slot: Slot, color: number, outfit: Outfit): THREE.MeshStandardMaterial {
  if (outfit === "hero") {
    const material = heroMaterial(slot, color);
    if (material) return material;
  }
  const texture: TextureKind | null = slot === "coat" ? (outfit === "thief" || outfit === "casual" ? "knit" : "weave")
    : slot === "trousers" ? "denim" : slot === "accent" ? "knit" : slot === "leather" ? "leather" : slot === "hair" ? "hair" : slot === "skin" ? "skin" : null;
  const key = `${slot}:${color}:${texture}`;
  let material = materials.get(key);
  if (material) return material;
  const roughness: Record<Slot, number> = { skin: 0.56, coat: 0.9, trousers: 0.86, accent: 0.95, leather: 0.52, hair: 0.48, eye: 0.08, metal: 0.32, tooled: 0.5, fur: 1 };
  material = new THREE.MeshStandardMaterial({
    color, roughness: roughness[slot], metalness: slot === "metal" ? 0.88 : 0, vertexColors: true,
    normalMap: texture ? normalTexture(texture) : null,
    normalScale: new THREE.Vector2(slot === "skin" ? 0.2 : slot === "leather" || slot === "hair" ? 0.5 : 0.32, slot === "skin" ? 0.2 : slot === "leather" || slot === "hair" ? 0.5 : 0.32),
  });
  material.name = `person-${slot}`;
  materials.set(key, material);
  return material;
}

/** The skeleton in rest pose: hips, spine and head, arms with elbows and wrists, legs with knees. */
export function makeBones(rig: Rig): THREE.Bone[] {
  const bones = Array.from({ length: BONE_COUNT }, () => new THREE.Bone());
  const place = (index: number, parent: number, x: number, y: number, z: number) => {
    bones[index].position.set(x, y, z);
    if (parent >= 0) bones[parent].add(bones[index]);
  };
  place(B.root, -1, 0, 0, 0);
  place(B.body, B.root, 0, rig.hipY, 0);
  place(B.head, B.body, 0, rig.headPivot - rig.hipY, 0);
  for (const [arm, elbow, hand, side] of [[B.armL, B.elbowL, B.handL, -1], [B.armR, B.elbowR, B.handR, 1]] as const) {
    place(arm, B.body, side * rig.shoulderX, rig.shoulderY - rig.hipY, 0);
    place(elbow, arm, 0, -rig.upperArm, 0);
    place(hand, elbow, 0, -rig.forearm, 0);
  }
  for (const [leg, knee, side] of [[B.legL, B.kneeL, -1], [B.legR, B.kneeR, 1]] as const) {
    place(leg, B.root, side * rig.hipX, rig.hipY, 0);
    place(knee, leg, 0, -rig.thigh, 0);
  }
  return bones;
}

/** Seat surface and hip joint height above the character origin when seated (see SEATED_HIP). */
const SEAT_SURFACE = 0.62;
export const SEATED_HIP_JOINT = 0.71;

type SeatPose = "up" | "bar" | "rail" | "horse" | "legs";

/**
 * A static, posed copy of a seated person for merged ride meshes: origin on the seat surface,
 * facing +Z. "legs" keeps only the legs, for the rider's own view down on floorless seats.
 * Vertex colours carry the shading detail; `color` is the garment colour to multiply in.
 */
export function bakeSeated(coat: number, look: CharacterLook, seed: number, pose: SeatPose, child = false): { slot: Slot; geometry: THREE.BufferGeometry; color: number }[] {
  const resolved = resolveLook(look, seed, "casual");
  const shape: CharacterShape = { ...shapeOf(resolved), detail: pose === "legs" ? "low" : "tiny" };
  const rig = rigFor(shape.build);
  const bones = makeBones(rig);
  bones[B.root].updateMatrixWorld(true);
  const inverses = bones.map(b => b.matrixWorld.clone().invert());
  const r = (salt: number) => hash(seed * 3.7 + salt) - 0.5;
  bones[B.body].position.y = SEATED_HIP_JOINT;
  bones[B.body].rotation.x = -0.08;
  bones[B.head].rotation.set(0.05 + r(1) * 0.2, r(2) * 0.6, r(3) * 0.1);
  if (child) bones[B.head].scale.setScalar(1.16);
  for (const [leg, knee, side] of [[B.legL, B.kneeL, -1], [B.legR, B.kneeR, 1]] as const) {
    bones[leg].position.y = SEATED_HIP_JOINT;
    if (pose === "horse") {
      bones[leg].rotation.set(-1.05, 0, side * 0.55);
      bones[knee].rotation.x = 1.2;
    } else {
      bones[leg].rotation.set(-Math.PI / 2 + 0.05, 0, side * 0.06);
      bones[knee].rotation.x = Math.PI / 2 - 0.15 + r(4 + side) * 0.3;
    }
  }
  for (const [arm, elbow, side] of [[B.armL, B.elbowL, -1], [B.armR, B.elbowR, 1]] as const) {
    if (pose === "up") { bones[arm].rotation.set(-2.75 + r(6 + side) * 0.3, 0, side * 0.35); bones[elbow].rotation.x = -0.25; }
    else if (pose === "bar") { bones[arm].rotation.set(-0.75, 0, side * 0.08); bones[elbow].rotation.x = -0.75; }
    else if (pose === "horse") { bones[arm].rotation.set(-0.85, 0, -side * 0.12); bones[elbow].rotation.x = -0.9; }
    else { bones[arm].rotation.set(-0.15, 0, side * 0.32); bones[elbow].rotation.x = -0.7; }
  }
  bones[B.root].updateMatrixWorld(true);
  const matrices = bones.map((b, i) => b.matrixWorld.clone().multiply(inverses[i]));
  const normals = matrices.map(m => new THREE.Matrix3().getNormalMatrix(m));
  const scale = child ? 0.74 : 1;
  const legBones = new Set<number>([B.legL, B.kneeL, B.legR, B.kneeR]);
  const colors: Record<Slot, number> = {
    skin: resolved.skin, coat, trousers: resolved.trousers, accent: resolved.accent,
    leather: 0xffffff, hair: resolved.hair, eye: 0xffffff, metal: 0xffffff,
    // Without the hero's textures, baked copies carry the leather and fur colours in the slot colour.
    tooled: 0x5f4029, fur: 0x9a7d4a,
  };
  const result: { slot: Slot; geometry: THREE.BufferGeometry; color: number }[] = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const [slot, source] of shapeGeometry(shape)) {
    const g = source.clone();
    const position = g.getAttribute("position"), normal = g.getAttribute("normal");
    const index = g.getAttribute("skinIndex"), weight = g.getAttribute("skinWeight");
    for (let i = 0; i < position.count; i++) {
      const ia = index.getX(i), ib = index.getY(i), wa = weight.getX(i);
      p.fromBufferAttribute(position, i);
      a.copy(p).applyMatrix4(matrices[ia]).multiplyScalar(wa);
      b.copy(p).applyMatrix4(matrices[ib]).multiplyScalar(1 - wa);
      a.add(b);
      position.setXYZ(i, a.x * scale, (a.y - SEAT_SURFACE) * scale, a.z * scale);
      n.fromBufferAttribute(normal, i);
      a.copy(n).applyMatrix3(normals[ia]).multiplyScalar(wa);
      b.copy(n).applyMatrix3(normals[ib]).multiplyScalar(1 - wa);
      a.add(b).normalize();
      normal.setXYZ(i, a.x, a.y, a.z);
    }
    if (pose === "legs") {
      const kept: number[] = [];
      const source = g.index!.array;
      const dominant = (v: number) => weight.getX(v) >= 0.5 ? index.getX(v) : index.getY(v);
      for (let t = 0; t < source.length; t += 3) {
        if ([source[t], source[t + 1], source[t + 2]].every(v => legBones.has(dominant(v)))) kept.push(source[t], source[t + 1], source[t + 2]);
      }
      if (!kept.length) continue;
      g.setIndex(kept);
    }
    g.deleteAttribute("skinIndex");
    g.deleteAttribute("skinWeight");
    result.push({ slot, geometry: g, color: colors[slot] });
  }
  return result;
}
