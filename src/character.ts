import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SWORD_SWING_SECONDS } from "./combat";
import { makeBow, makeFishingRod } from "./archery";
import { compose, makeHeroGear, makeSword } from "./gear";
import { B, SEATED_HIP_JOINT, SLOTS, makeBones, resolveLook, rigFor, shapeGeometry, shapeOf, slotMaterial } from "./character-model";
import type { CharacterLook, Rig, Slot } from "./character-model";

export type { CharacterLook } from "./character-model";

/** The player's own look, shared with the rider legs seen in first person on rides. */
export const PLAYER_COAT = 0x405c32;
export const PLAYER_LOOK: CharacterLook = {
  build: "male", outfit: "hero", hairStyle: "swept", beard: "stubble", skin: 0xc8946f, hair: 0x5a3c22,
};

/** Camera distance beyond which people switch to their lighter mesh. */
const LOW_DETAIL_DISTANCE = 16;
/** Minimum outward angle of the hero's left arm, which hangs beside the sword at the hip. */
const HIP_SWORD_ARM_SPREAD = 0.19;
let created = 0;

const brass = new THREE.MeshStandardMaterial({ color: 0xb48a4e, metalness: 0.85, roughness: 0.38 });
const canvas = new THREE.MeshStandardMaterial({ color: 0x6f6858, roughness: 0.96 });
const packLeather = new THREE.MeshStandardMaterial({ color: 0x4a3324, roughness: 0.58 });

function merged(parts: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const list = parts.map(({ geometry, matrix }) => {
    const g = (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(matrix);
    for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
    return g;
  });
  const result = mergeGeometries(list, false);
  if (!result) throw new Error("Kunde inte bygga utrustningen.");
  for (const g of list) g.dispose();
  return result;
}

/** Rucksack with a bedroll, side pockets and shoulder straps, in body-bone space (origin at the hip joint). */
function makeBackpack(rig: Rig): THREE.Group {
  const y = (v: number) => v - rig.hipY;
  const rounded = new THREE.BoxGeometry(1, 1, 1, 3, 3, 2);
  const rp = rounded.getAttribute("position");
  const v = new THREE.Vector3();
  for (let i = 0; i < rp.count; i++) {
    v.fromBufferAttribute(rp, i);
    v.lerp(v.clone().normalize().multiplyScalar(0.62), 0.3).clampScalar(-0.5, 0.5);
    rp.setXYZ(i, v.x, v.y, v.z);
  }
  rounded.computeVertexNormals();
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 14);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const group = new THREE.Group();
  const add = (material: THREE.Material, parts: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[]) => {
    const mesh = new THREE.Mesh(merged(parts), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const back = -0.205;
  add(canvas, [
    { geometry: rounded, matrix: compose(0, y(1.22), back, 0.32, 0.42, 0.16, -0.05) },
    { geometry: rounded, matrix: compose(0, y(1.1), back - 0.09, 0.22, 0.17, 0.05, -0.05) },
    ...[-1, 1].map(side => ({ geometry: rounded, matrix: compose(side * 0.17, y(1.15), back, 0.05, 0.2, 0.11) })),
    { geometry: cylinder, matrix: compose(0, y(1.52), back + 0.01, 0.068, 0.4, 0.068, 0, 0, Math.PI / 2) },
  ]);
  const straps: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[] = [
    { geometry: rounded, matrix: compose(0, y(1.36), back - 0.075, 0.3, 0.12, 0.03, -0.12) },
    ...[-1, 1].map(side => ({ geometry: box, matrix: compose(side * 0.13, y(1.52), back + 0.01, 0.022, 0.012, 0.15, 0, 0, Math.PI / 2) })),
    ...[-1, 1].map(side => ({ geometry: box, matrix: compose(side * 0.095, y(1.2), back - 0.084, 0.03, 0.2, 0.008, -0.05) })),
  ];
  // Shoulder straps: over the trapezius and down the chest to the lower corners of the pack.
  const strapPath = (side: number) => [
    new THREE.Vector3(side * 0.08, y(1.44), -0.13), new THREE.Vector3(side * 0.1, y(1.53), -0.035),
    new THREE.Vector3(side * 0.105, y(1.485), 0.1), new THREE.Vector3(side * 0.11, y(1.31), 0.15),
    new THREE.Vector3(side * 0.13, y(1.12), 0.125), new THREE.Vector3(side * 0.165, y(1.04), -0.08),
  ];
  for (const side of [-1, 1]) {
    const points = strapPath(side);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      const direction = b.clone().sub(a);
      const length = direction.length();
      const matrix = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5),
        new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize()), new THREE.Vector3(0.045, length + 0.012, 0.008));
      straps.push({ geometry: box, matrix });
    }
  }
  add(packLeather, straps);
  add(brass, [
    ...[-1, 1].map(side => ({ geometry: box, matrix: compose(side * 0.11, y(1.28), 0.155, 0.05, 0.035, 0.012, -0.1) })),
    ...[-1, 1].map(side => ({ geometry: box, matrix: compose(side * 0.095, y(1.12), back - 0.09, 0.034, 0.03, 0.008) })),
  ]);
  return group;
}

export class Character {
  readonly group = new THREE.Group();
  /** The head bone, pivoting at the top of the neck. */
  readonly head: THREE.Bone;
  private readonly rig: Rig;
  private readonly body: THREE.Bone;
  private readonly leftLeg: THREE.Bone;
  private readonly rightLeg: THREE.Bone;
  private readonly leftKnee: THREE.Bone;
  private readonly rightKnee: THREE.Bone;
  private readonly leftArm: THREE.Bone;
  private readonly rightArm: THREE.Bone;
  private readonly leftElbow: THREE.Bone;
  private readonly rightElbow: THREE.Bone;
  private readonly sword = makeSword();
  private readonly backpack: THREE.Group | null;
  /** The hero's sword resting in its scabbard, hidden while the sword is drawn. */
  private readonly sheathed: THREE.Group | null = null;
  /** A shield on the back limits how far the arms swing backwards. */
  private readonly shieldOnBack: boolean;
  private readonly bow = makeBow();
  private readonly fishingRod = makeFishingRod();
  private sleeping = false;
  private seated = false;
  private equipped = false;
  private swingTime = 0;
  private swingSide = 1;
  private jumpPreparation = 0;
  private landingTime = 0;
  private readonly slashMaterial = new THREE.MeshBasicMaterial({
    color: 0xd7ecdf, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false,
  });
  private readonly slash = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.6, 28, 1, 0, Math.PI * 0.45), this.slashMaterial);
  private phase = 0;
  private readonly idleOffset: number;
  /** Raises the +X arm and waves the hand, for greeting visitors. */
  waving = false;

  constructor(coatColor = 0x647151, backpack = true, look: CharacterLook = {}) {
    const seed = created++;
    this.idleOffset = seed * 1.7;
    const resolved = resolveLook(look, seed, backpack ? "traveller" : "casual");
    const shape = shapeOf(resolved);
    const rig = this.rig = rigFor(shape.build);
    const bones = makeBones(rig);
    this.group.add(bones[B.root]);
    this.group.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    const colors: Record<Slot, number> = {
      skin: resolved.skin, coat: coatColor, trousers: resolved.trousers, accent: resolved.accent,
      leather: 0xffffff, hair: resolved.hair, eye: 0xffffff, metal: 0xffffff, tooled: 0xffffff, fur: 0xffffff,
    };
    // Full detail up close, a lighter mesh on the same skeleton further away.
    const lod = new THREE.LOD();
    for (const [detail, distance] of [["high", 0], ["low", LOW_DETAIL_DISTANCE]] as const) {
      const level = new THREE.Group();
      const geometry = shapeGeometry({ ...shape, detail });
      for (const slot of SLOTS) {
        const part = geometry.get(slot);
        if (!part) continue;
        const mesh = new THREE.SkinnedMesh(part, slotMaterial(slot, colors[slot], shape.outfit));
        mesh.name = `person-${slot}`;
        mesh.castShadow = slot !== "eye";
        mesh.receiveShadow = true;
        // Generous bounds that also cover raised arms while climbing.
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.35);
        level.add(mesh);
        level.updateMatrixWorld(true);
        mesh.bind(skeleton);
      }
      lod.addLevel(level, distance, 0.1);
    }
    this.group.add(lod);
    this.head = bones[B.head];
    this.body = bones[B.body];
    this.leftLeg = bones[B.legL];
    this.rightLeg = bones[B.legR];
    this.leftKnee = bones[B.kneeL];
    this.rightKnee = bones[B.kneeR];
    this.leftArm = bones[B.armL];
    this.rightArm = bones[B.armR];
    this.leftElbow = bones[B.elbowL];
    this.rightElbow = bones[B.elbowR];
    this.leftArm.rotation.z = -0.06;
    this.rightArm.rotation.z = 0.06;

    // The fist closes around the grip about 8.5 cm below the wrist.
    this.sword.position.set(0.004, -0.085, 0.01);
    bones[B.handR].add(this.sword);
    this.sword.visible = false;
    // Grip (bow-local z = 0.39) in the fist, tilted so the lower limb clears the ground behind the heel.
    const tilt = 0.75;
    this.bow.rotation.x = tilt;
    this.bow.position.set(0.012, -0.085 + 0.39 * Math.sin(tilt), -0.39 * Math.cos(tilt));
    this.fishingRod.position.set(0, -0.085, 0.01);
    this.fishingRod.rotation.x = 0.5;
    bones[B.handL].add(this.bow);
    bones[B.handR].add(this.fishingRod);
    this.bow.visible = this.fishingRod.visible = false;
    this.slash.rotation.x = -Math.PI / 2;
    this.slash.position.set(0, 1.1, 0.3);
    this.slash.visible = false;
    this.group.add(this.slash);
    const hero = shape.outfit === "hero";
    if (backpack && hero) {
      const gear = makeHeroGear(rig);
      this.backpack = gear.group;
      this.sheathed = gear.sheathed;
    } else this.backpack = backpack ? makeBackpack(rig) : null;
    this.shieldOnBack = backpack && hero;
    if (this.backpack) this.body.add(this.backpack);
  }

  equipSword(equipped: boolean): void {
    this.equipped = equipped;
    this.sword.visible = equipped && !this.sleeping;
    if (this.sheathed) this.sheathed.visible = !equipped;
    if (!equipped) {
      this.swingTime = 0;
      this.slash.visible = false;
    }
  }

  equipTool(tool: "bow" | "rod" | null): void {
    this.bow.visible = tool === "bow";
    this.fishingRod.visible = tool === "rod";
  }

  climb(elapsed: number): void {
    const s = Math.sin(elapsed * 7);
    this.leftArm.rotation.x = -2.6 + s * 0.35;
    this.rightArm.rotation.x = -2.6 - s * 0.35;
    this.leftElbow.rotation.x = -0.35 - Math.max(0, s) * 0.5;
    this.rightElbow.rotation.x = -0.35 - Math.max(0, -s) * 0.5;
    this.leftLeg.rotation.x = -0.35 + s * 0.45;
    this.rightLeg.rotation.x = -0.35 - s * 0.45;
    this.leftKnee.rotation.x = 0.55 + Math.max(0, -s) * 0.5;
    this.rightKnee.rotation.x = 0.55 + Math.max(0, s) * 0.5;
    this.head.rotation.x = -0.25;
  }

  setSleeping(sleeping: boolean): void {
    this.sleeping = sleeping;
    if (this.backpack) this.backpack.visible = !sleeping;
    this.sword.visible = this.equipped && !sleeping;
    this.swingTime = this.jumpPreparation = this.landingTime = 0;
    this.slash.visible = false;
    this.resetPose();
    if (sleeping) {
      // On the back with the head on the pillow and arms relaxed along the body.
      this.head.rotation.x = 0.12;
      this.leftElbow.rotation.x = this.rightElbow.rotation.x = -0.25;
      this.leftKnee.rotation.x = this.rightKnee.rotation.x = 0.08;
    }
  }

  attack(): void {
    this.swingTime = SWORD_SWING_SECONDS;
    this.swingSide *= -1;
  }

  setSeated(seated: boolean): void {
    this.seated = seated;
    if (!seated) this.resetPose();
  }

  prepareJump(): void {
    this.jumpPreparation = 0.1;
  }

  land(): void {
    this.landingTime = 0.2;
  }

  private resetPose(): void {
    const rig = this.rig;
    this.body.position.set(0, rig.hipY, 0);
    this.body.rotation.set(0, 0, 0);
    this.head.rotation.set(0, 0, 0);
    this.leftLeg.position.y = this.rightLeg.position.y = rig.hipY;
    this.leftLeg.rotation.set(0, 0, 0);
    this.rightLeg.rotation.set(0, 0, 0);
    this.leftKnee.rotation.x = this.rightKnee.rotation.x = 0;
    this.leftArm.rotation.set(0, 0, -0.06);
    this.rightArm.rotation.set(0, 0, 0.06);
    this.leftElbow.rotation.x = this.rightElbow.rotation.x = -0.12;
  }

  update(dt: number, speed: number, elapsed: number, airborne = false, verticalVelocity = 0): void {
    const rig = this.rig;
    const idle = elapsed + this.idleOffset;
    if (this.sleeping) {
      this.body.position.z = Math.sin(elapsed * 1.6) * 0.004;
      return;
    }
    if (this.seated) {
      const hip = SEATED_HIP_JOINT;
      this.body.position.set(0, hip + Math.sin(idle * 1.5) * 0.003, -0.01);
      this.body.rotation.set(-0.06, 0, 0);
      this.leftLeg.position.y = this.rightLeg.position.y = hip;
      this.leftLeg.rotation.set(-Math.PI / 2 + 0.04, 0, -0.05);
      this.rightLeg.rotation.set(-Math.PI / 2 + 0.04, 0, 0.05);
      this.leftKnee.rotation.x = this.rightKnee.rotation.x = Math.PI / 2 - 0.12;
      this.leftArm.rotation.set(-0.12, 0, -0.08);
      this.rightArm.rotation.set(-0.16 + Math.sin(idle * 0.8) * 0.06, 0, 0.08);
      this.leftElbow.rotation.x = -1.05;
      this.rightElbow.rotation.x = -1.1 - Math.sin(idle * 0.8) * 0.08;
      this.head.rotation.set(0.04 + Math.sin(idle * 0.4) * 0.03, Math.sin(idle * 0.23) * 0.18, 0);
      return;
    }
    this.swingTime = Math.max(0, this.swingTime - dt);
    this.jumpPreparation = Math.max(0, this.jumpPreparation - dt);
    this.landingTime = Math.max(0, this.landingTime - dt);
    // Cadence rises with speed, so a stroll is unhurried and a sprint has quick, long steps.
    if (speed > 0.05) this.phase += dt * Math.PI * 2 * (0.55 + 0.17 * Math.min(speed, 10));
    const stride = Math.min(speed / 1.4, 1);
    const run = THREE.MathUtils.smoothstep(speed, 3, 9);
    const legSwing = Math.sin(this.phase) * (0.38 * stride + 0.3 * run);
    const armSwing = Math.sin(this.phase) * (0.26 * stride + 0.42 * run);
    const smoothing = 1 - Math.exp(-dt * 14);
    const lerp = THREE.MathUtils.lerp;
    this.leftLeg.rotation.x = lerp(this.leftLeg.rotation.x, legSwing, smoothing);
    this.rightLeg.rotation.x = lerp(this.rightLeg.rotation.x, -legSwing, smoothing);
    const kneeLift = 0.55 * stride + 0.75 * run;
    this.leftKnee.rotation.x = lerp(this.leftKnee.rotation.x, 0.06 * stride + Math.max(0, -Math.cos(this.phase)) * kneeLift, smoothing);
    this.rightKnee.rotation.x = lerp(this.rightKnee.rotation.x, 0.06 * stride + Math.max(0, Math.cos(this.phase)) * kneeLift, smoothing);
    this.leftArm.rotation.x = lerp(this.leftArm.rotation.x, -armSwing, smoothing);
    this.rightArm.rotation.x = lerp(this.rightArm.rotation.x, armSwing, smoothing);
    const elbowBase = 0.12 + 0.12 * stride + 1.05 * run;
    this.leftElbow.rotation.x = lerp(this.leftElbow.rotation.x, -(elbowBase + Math.max(0, armSwing) * 0.5), smoothing);
    this.rightElbow.rotation.x = lerp(this.rightElbow.rotation.x, -(elbowBase + Math.max(0, -armSwing) * 0.5), smoothing);
    this.leftArm.rotation.y = this.rightArm.rotation.y = 0;
    this.leftArm.rotation.z = -0.06 - 0.04 * run;
    this.rightArm.rotation.z = 0.06 + 0.04 * run;
    const breathe = Math.sin(idle * 1.6) * 0.004 * (1 - stride);
    this.body.position.set(0, rig.hipY + Math.abs(Math.cos(this.phase)) * (0.016 * stride + 0.035 * run) + breathe, 0);
    this.body.rotation.set(0.03 * stride + 0.1 * run, Math.sin(this.phase) * (0.05 * stride + 0.05 * run), Math.sin(this.phase) * stride * 0.018);
    // The head stays level and steady; when standing it looks around now and then.
    const look = (1 - stride) * (Math.sin(idle * 0.31) * 0.22 + Math.sin(idle * 0.13) * 0.12);
    this.head.rotation.set(-this.body.rotation.x * 0.7 + Math.sin(idle * 0.5) * 0.02 * (1 - stride), -this.body.rotation.y * 0.8 + look, -this.body.rotation.z);
    this.leftLeg.position.y = this.rightLeg.position.y = rig.hipY;
    if (this.waving && this.swingTime === 0) {
      this.rightArm.rotation.set(-2.55, 0, 0.32);
      this.rightElbow.rotation.x = -0.55 + Math.sin(idle * 7) * 0.35;
    }
    this.slash.visible = this.swingTime > 0 && this.sword.visible;
    if (this.swingTime > 0) {
      const progress = 1 - this.swingTime / SWORD_SWING_SECONDS;
      const sweep = 1 - (1 - Math.min(progress / 0.65, 1)) ** 3;
      const recovery = 1 - THREE.MathUtils.smoothstep(progress, 0.65, 1);
      this.rightArm.rotation.y = this.swingSide * THREE.MathUtils.lerp(-1.3, 1.5, sweep) * recovery;
      this.rightArm.rotation.x = -0.8 * recovery;
      this.rightElbow.rotation.x = -0.25 * recovery;
      this.body.rotation.y = this.swingSide * Math.sin(progress * Math.PI) * 0.35;
      this.slash.rotation.z = -2.8 + sweep * 1.1;
      this.slash.scale.x = this.swingSide;
      this.slashMaterial.opacity = Math.sin(progress * Math.PI) * 0.45;
    }
    if (airborne || this.jumpPreparation > 0 || this.landingTime > 0) {
      const bend = airborne
        ? THREE.MathUtils.lerp(0.55, 1.25, THREE.MathUtils.clamp((verticalVelocity + 5) / 13, 0, 1))
        : this.jumpPreparation > 0 ? (1 - this.jumpPreparation / 0.1) * 1.1 : this.landingTime / 0.2;
      const drop = (rig.thigh + rig.shin) * (1 - Math.cos(bend / 2));
      this.leftLeg.rotation.x = this.rightLeg.rotation.x = -bend / 2;
      this.leftKnee.rotation.x = this.rightKnee.rotation.x = bend;
      this.leftLeg.position.y = this.rightLeg.position.y = rig.hipY - drop;
      this.body.position.y = rig.hipY - drop;
      this.body.rotation.x = bend * 0.12;
      this.leftArm.rotation.x = airborne ? -0.5 : bend * 0.4;
      this.leftElbow.rotation.x = -0.5;
      if (this.swingTime === 0) {
        this.rightArm.rotation.x = this.leftArm.rotation.x;
        this.rightElbow.rotation.x = -0.5;
      }
    }
    if (this.shieldOnBack) {
      // Positive x swings the arm backwards; beyond this the elbow would pass through the shield.
      this.leftArm.rotation.x = Math.min(this.leftArm.rotation.x, 0.38);
      this.rightArm.rotation.x = Math.min(this.rightArm.rotation.x, 0.38);
      // The left arm hangs a little wider, more so at a run, so it swings clear of the sword hilt and scabbard at the hip.
      this.leftArm.rotation.z = Math.min(this.leftArm.rotation.z, -HIP_SWORD_ARM_SPREAD - 0.08 * run);
    }
  }
}
