import * as THREE from "three";
import { Builder } from "./tivoli-kit";

/** Walk-through haunted house: dark rooms, a flashlight and friendly-scary surprises. */
export type GhostCue = "slam" | "clock" | "knock" | "whoosh" | "shh" | "rattle" | "spider" | "creak" | "laugh" | "thunder" | "bats" | "boo";
export interface GhostEvent { cue: GhostCue; message?: string; shake?: number }

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
type Door = Rect & { axis: "x" | "z" };
type Room = Rect & { name: string; wall: string; floor: "boards" | "stone" | "carpet" | "none" };

const HEIGHT = 3.4;
const WALL = 0.3;

const ROOMS: Room[] = [
  { name: "Entréhallen", minX: -5, maxX: 5, minZ: 4.3, maxZ: 12, wall: "#3a1f3f", floor: "boards" },
  { name: "Den knackande korridoren", minX: -1.2, maxX: 1.2, minZ: -7.7, maxZ: 3.7, wall: "#25314a", floor: "carpet" },
  { name: "Biblioteket", minX: -7, maxX: 7, minZ: -18, maxZ: -8.3, wall: "#1f3a2c", floor: "boards" },
  { name: "Virveltunneln", minX: 7.6, maxX: 18.4, minZ: -14.8, maxZ: -13.2, wall: "", floor: "none" },
  { name: "Spökmiddagen", minX: 19, maxX: 31, minZ: -20, maxZ: -6.3, wall: "#4a1f24", floor: "carpet" },
  { name: "Spindelgången", minX: 27.2, maxX: 29.8, minZ: -5.7, maxZ: 3.7, wall: "#2b2b30", floor: "stone" },
  { name: "Kryptan", minX: 17, maxX: 31, minZ: 4.3, maxZ: 14, wall: "#262c36", floor: "stone" },
];

/** Doorway connectors: narrow passages that overlap both rooms, walked through along `axis`. */
const DOORS: Door[] = [
  { minX: -1, maxX: 1, minZ: 3, maxZ: 5, axis: "z" },
  { minX: -1, maxX: 1, minZ: -9, maxZ: -7, axis: "z" },
  { minX: 6.3, maxX: 8.3, minZ: -14.8, maxZ: -13.2, axis: "x" },
  { minX: 17.7, maxX: 19.7, minZ: -14.8, maxZ: -13.2, axis: "x" },
  { minX: 27.5, maxX: 29.5, minZ: -7, maxZ: -5, axis: "z" },
  { minX: 27.5, maxX: 29.5, minZ: 3, maxZ: 5, axis: "z" },
];
/** Gaps in outer walls for the two doors to the park. */
const OUTER_DOORS: Rect[] = [
  { minX: -0.9, maxX: 0.9, minZ: 11.5, maxZ: 12.6 },
  { minX: 22.1, maxX: 23.9, minZ: 13.5, maxZ: 14.6 },
];

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void, repeat = true): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Spökhuset kräver en 2D-canvas.");
  draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function wallpaper(base: string): THREE.CanvasTexture {
  return canvasTexture(256, 256, ctx => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(255,230,190,0.13)";
    ctx.fillStyle = "rgba(255,230,190,0.09)";
    ctx.lineWidth = 3;
    for (const [cx, cy] of [[64, 64], [192, 192], [192, 64], [64, 192]]) {
      const small = (cx + cy) % 256 === 0 ? 1 : 0.6;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(small, small);
      for (const flip of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, -46);
        ctx.bezierCurveTo(flip * 40, -40, flip * 30, 0, flip * 8, 10);
        ctx.bezierCurveTo(flip * 34, 18, flip * 30, 46, 0, 46);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0, 0, 8, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.1})`;
      ctx.beginPath();
      ctx.ellipse(Math.random() * 256, Math.random() * 256, 6 + Math.random() * 30, 4 + Math.random() * 20, Math.random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function boards(tone: string): THREE.CanvasTexture {
  return canvasTexture(256, 256, ctx => {
    ctx.fillStyle = tone;
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      const y = row * 32;
      ctx.fillStyle = `rgba(0,0,0,${0.08 + (row % 3) * 0.05})`;
      ctx.fillRect(0, y, 256, 32);
      ctx.fillStyle = "rgba(0,0,0,0.55)";
      ctx.fillRect(0, y, 256, 2);
      ctx.fillRect(((row * 97) % 256), y, 2, 32);
      ctx.strokeStyle = "rgba(255,220,170,0.06)";
      for (let k = 0; k < 6; k++) {
        ctx.beginPath();
        ctx.moveTo(0, y + 5 + k * 4);
        ctx.bezierCurveTo(80, y + 3 + k * 4 + Math.random() * 4, 170, y + 7 + k * 4, 256, y + 5 + k * 4);
        ctx.stroke();
      }
    }
  });
}

function stones(): THREE.CanvasTexture {
  return canvasTexture(256, 256, ctx => {
    ctx.fillStyle = "#3b3c40";
    ctx.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 6; row++) for (let col = 0; col < 5; col++) {
      const x = col * 52 + (row % 2) * 26, y = row * 43;
      const g = 52 + Math.floor(Math.random() * 30);
      ctx.fillStyle = `rgb(${g},${g},${g + 6})`;
      ctx.fillRect(x + 2, y + 2, 48, 39);
      ctx.fillStyle = "rgba(90,120,70,0.18)";
      if (Math.random() < 0.4) ctx.fillRect(x + 2, y + 30, 48, 11);
    }
  });
}

function vortexTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 512, ctx => {
    ctx.fillStyle = "#0a0420";
    ctx.fillRect(0, 0, 1024, 512);
    // Diagonal bands become a spiral when wrapped around the spinning cylinder.
    for (let k = -8; k < 16; k++) {
      ctx.fillStyle = k % 2 ? "#3c1a7a" : "#13306e";
      ctx.beginPath();
      ctx.moveTo(k * 128, 0);
      ctx.lineTo(k * 128 + 64, 0);
      ctx.lineTo(k * 128 + 64 + 512, 512);
      ctx.lineTo(k * 128 + 512, 512);
      ctx.fill();
    }
    for (let i = 0; i < 420; i++) {
      const r = Math.random() * 3 + 0.8;
      ctx.fillStyle = ["#fff6c8", "#a8f0ff", "#ffb8f2", "#c6ff9e"][i % 4];
      ctx.beginPath();
      ctx.arc(Math.random() * 1024, Math.random() * 512, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffe48a";
    for (let i = 0; i < 14; i++) {
      const x = Math.random() * 1024, y = Math.random() * 512;
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0a0420";
      ctx.beginPath();
      ctx.arc(x + 7, y - 4, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#ffe48a";
    }
  });
}

function cobweb(): THREE.CanvasTexture {
  return canvasTexture(256, 256, ctx => {
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(235,235,245,0.75)";
    ctx.lineWidth = 1.4;
    for (let k = 0; k < 9; k++) {
      const a = k / 8 * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 256, Math.sin(a) * 256);
      ctx.stroke();
    }
    for (let r = 24; r < 256; r += 26) {
      ctx.beginPath();
      for (let k = 0; k <= 8; k++) {
        const a = k / 8 * Math.PI / 2;
        const rr = r + Math.sin(k * 3.1 + r) * 4;
        if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.quadraticCurveTo(Math.cos(a - 0.1) * (rr - 8), Math.sin(a - 0.1) * (rr - 8), Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.stroke();
    }
  }, false);
}

function portrait(kind: number): THREE.CanvasTexture {
  return canvasTexture(256, 320, ctx => {
    const bg = ["#2d3b2a", "#3b2a2d", "#2a2d3b", "#3b352a"][kind];
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 256, 320);
    const g = ctx.createRadialGradient(128, 140, 20, 128, 160, 200);
    g.addColorStop(0, "rgba(255,230,180,0.25)");
    g.addColorStop(1, "rgba(0,0,0,0.5)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 320);
    ctx.fillStyle = ["#1d1d1d", "#5a1830", "#20304a", "#6b6b6b"][kind];
    ctx.beginPath();
    ctx.ellipse(128, 300, 100, 90, 0, Math.PI, 0);
    ctx.fill();
    if (kind === 3) {
      // A grumpy cat.
      ctx.fillStyle = "#8a8a8a";
      ctx.beginPath(); ctx.ellipse(128, 150, 70, 62, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.moveTo(70, 120); ctx.lineTo(80, 60); ctx.lineTo(112, 100); ctx.fill();
      ctx.beginPath(); ctx.moveTo(186, 120); ctx.lineTo(176, 60); ctx.lineTo(144, 100); ctx.fill();
      ctx.strokeStyle = "#333"; ctx.lineWidth = 2;
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.moveTo(128 + s * 20, 170 + k * 6); ctx.lineTo(128 + s * 80, 160 + k * 12); ctx.stroke(); }
    } else {
      ctx.fillStyle = ["#d8b48e", "#e8c8a8", "#c89a7a"][kind];
      ctx.beginPath(); ctx.ellipse(128, 140, 52, 66, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ["#e9e9e9", "#3a1d14", "#1d1d1d"][kind];
      if (kind === 0) { ctx.fillRect(84, 80, 88, 18); ctx.beginPath(); ctx.ellipse(128, 196, 34, 24, 0, 0, Math.PI); ctx.fill(); }
      if (kind === 1) { ctx.beginPath(); ctx.ellipse(128, 92, 80, 30, 0, Math.PI, 0); ctx.fill(); ctx.fillRect(60, 86, 136, 10); }
      if (kind === 2) { ctx.fillRect(80, 64, 96, 34); ctx.fillStyle = "#b08a3c"; ctx.fillRect(80, 92, 96, 8); }
      ctx.fillStyle = "#5a2020";
      ctx.beginPath(); ctx.ellipse(128, 178, 16, 5, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Eyes are painted out; real glowing eyes sit in front of the canvas and follow the visitor.
    ctx.fillStyle = "#000";
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(128 + s * 22, 134, 11, 8, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.strokeStyle = "#b08a3c";
    ctx.lineWidth = 16;
    ctx.strokeRect(8, 8, 240, 304);
  }, false);
}

function makeGhost(scale = 1, opacity = 0.82): THREE.Group {
  const group = new THREE.Group();
  const profile: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = i / 10 * Math.PI / 2;
    profile.push(new THREE.Vector2(Math.sin(a) * 0.42, 1.7 + Math.cos(a) * 0.42));
  }
  profile.push(new THREE.Vector2(0.46, 1.1), new THREE.Vector2(0.55, 0.6), new THREE.Vector2(0.64, 0.25), new THREE.Vector2(0.6, 0.2));
  const body = new THREE.LatheGeometry(profile, 24);
  // A wavy hem.
  const position = body.getAttribute("position");
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    if (y < 0.3) {
      const a = Math.atan2(position.getZ(i), position.getX(i));
      position.setY(i, y + Math.sin(a * 6) * 0.08);
    }
  }
  body.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({ color: 0xf4f6ff, emissive: 0x9fb8ff, emissiveIntensity: 0.55, transparent: true, opacity, roughness: 0.6, side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(body, material);
  group.add(mesh);
  const dark = new THREE.MeshBasicMaterial({ color: 0x0b0b12 });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), dark);
    eye.scale.set(0.8, 1.3, 0.4);
    eye.position.set(side * 0.14, 1.78, 0.39);
    group.add(eye);
    const arm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), material);
    arm.scale.set(1, 0.7, 1.6);
    arm.position.set(side * 0.5, 1.25, 0.15);
    arm.rotation.z = side * 0.5;
    group.add(arm);
  }
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), dark);
  mouth.scale.set(1, 1.3, 0.4);
  mouth.position.set(0, 1.56, 0.4);
  group.add(mouth);
  group.scale.setScalar(scale);
  group.userData.material = material;
  return group;
}

function makeSkeleton(): THREE.Group {
  const group = new THREE.Group();
  const bone = new THREE.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.7 });
  const dark = new THREE.MeshBasicMaterial({ color: 0x050505 });
  const glow = new THREE.MeshBasicMaterial({ color: 0x7dff6a });
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), bone);
  skull.position.set(0, 0.95, 0);
  skull.scale.set(1, 1.05, 1.1);
  group.add(skull);
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.16), bone);
  jaw.position.set(0, 0.76, 0.06);
  group.add(jaw);
  for (const side of [-1, 1]) {
    const socket = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), dark);
    socket.position.set(side * 0.08, 0.97, 0.17);
    group.add(socket);
    const light = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), glow);
    light.position.set(side * 0.08, 0.97, 0.22);
    group.add(light);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.6, 6), bone);
    arm.position.set(side * 0.25, 0.4, 0.15);
    arm.rotation.x = -1.1;
    arm.rotation.z = side * 0.3;
    group.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), bone);
    hand.position.set(side * 0.32, 0.55, 0.42);
    group.add(hand);
  }
  for (let k = 0; k < 5; k++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.17 - k * 0.012, 0.018, 5, 14, Math.PI * 1.6), bone);
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = Math.PI * 0.7;
    rib.position.set(0, 0.6 - k * 0.08, 0.02);
    group.add(rib);
  }
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.6, 6), bone);
  spine.position.set(0, 0.4, -0.08);
  group.add(spine);
  return group;
}

function makeSpider(): THREE.Group {
  const group = new THREE.Group();
  const fur = new THREE.MeshStandardMaterial({ color: 0x1b1414, roughness: 1 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), fur);
  body.scale.set(1, 0.85, 1.2);
  body.position.y = 0.1;
  group.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8), fur);
  head.position.set(0, 0, 0.5);
  group.add(head);
  const eyes = new THREE.MeshBasicMaterial({ color: 0xff3020 });
  for (const [x, y] of [[-0.1, 0.08], [0.1, 0.08], [-0.05, 0.16], [0.05, 0.16]]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), eyes);
    eye.position.set(x, y, 0.71);
    group.add(eye);
  }
  const legGeometry = new THREE.CylinderGeometry(0.035, 0.025, 0.7, 6);
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
    const upper = new THREE.Mesh(legGeometry, fur);
    upper.position.set(side * 0.45, 0.25, 0.3 - i * 0.22);
    upper.rotation.z = side * -1.1;
    upper.rotation.y = side * (i - 1.5) * 0.35;
    group.add(upper);
    const lower = new THREE.Mesh(legGeometry, fur);
    lower.position.set(side * 0.82, -0.12, 0.3 - i * 0.26);
    lower.rotation.z = side * 0.35;
    group.add(lower);
  }
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 4), new THREE.MeshBasicMaterial({ color: 0xdedede }));
  thread.name = "thread";
  group.add(thread);
  return group;
}

function makeBat(): THREE.Group {
  const bat = new THREE.Group();
  const wing = new THREE.BufferGeometry();
  wing.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0.45, 0.05, -0.12, 0.2, 0, 0.18, 0.45, 0.05, -0.12, 0.62, -0.08, 0.05, 0.2, 0, 0.18], 3));
  wing.computeVertexNormals();
  const material = new THREE.MeshBasicMaterial({ color: 0x120c14, side: THREE.DoubleSide });
  const left = new THREE.Mesh(wing, material), right = new THREE.Mesh(wing, material);
  right.scale.x = -1;
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), material);
  bat.add(left, right, body);
  return bat;
}

type Scare = { done: boolean; time: number };

export class GhostHouse {
  readonly scene = new THREE.Scene();
  readonly spawn = new THREE.Vector3(0, 0, 10.6);
  readonly entranceDoor = new THREE.Vector3(0, 0, 11.9);
  readonly exitDoor = new THREE.Vector3(23, 0, 13.9);
  readonly sigge: THREE.Group;
  private readonly flashlight = new THREE.SpotLight(0xfff1d6, 30, 26, 0.52, 0.6, 1.15);
  private readonly obstacles: Rect[] = [];
  private readonly flicker: { light: THREE.PointLight; base: number; speed: number }[] = [];
  private readonly portraitEyes: { eye: THREE.Mesh; home: THREE.Vector3; normal: THREE.Vector3 }[] = [];
  private readonly rattlingDoors: THREE.Object3D[] = [];
  private readonly books: THREE.Object3D[] = [];
  private readonly guests: THREE.Group[] = [];
  private readonly plates: THREE.Object3D[] = [];
  private readonly bats: THREE.Group[] = [];
  private readonly scares = new Map<string, Scare>();
  private readonly vortex: THREE.Mesh;
  private readonly pendulum = new THREE.Group();
  private readonly armorHead = new THREE.Group();
  private readonly chandelier = new THREE.Group();
  private readonly rocker = new THREE.Group();
  private readonly candelabra = new THREE.Group();
  private readonly butler: THREE.Group;
  private readonly flyer: THREE.Group;
  private readonly reader: THREE.Group;
  private readonly spider: THREE.Group;
  private readonly coffinLid = new THREE.Group();
  private readonly skeleton: THREE.Group;
  private readonly entranceLeaf = new THREE.Group();
  private readonly moon = new THREE.DirectionalLight(0x9fb8ff, 0.5);
  private readonly ambient = new THREE.HemisphereLight(0x6b5f8f, 0x1a1410, 0.32);
  private lightning = 0;
  private nextLightning = 6;
  private lastRoom = "";

  constructor() {
    this.scene.name = "Spökhuset";
    this.scene.background = new THREE.Color(0x07050a);
    this.scene.fog = new THREE.FogExp2(0x0b0710, 0.075);
    this.scene.add(this.ambient);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.set(1024, 1024);
    this.flashlight.shadow.bias = -0.0004;
    this.scene.add(this.flashlight, this.flashlight.target);
    this.buildRooms();
    this.buildFoyer();
    this.buildCorridor();
    this.buildLibrary();
    this.vortex = this.buildVortex();
    this.buildDining();
    this.butler = makeGhost(0.9);
    this.butler.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.03, 16), new THREE.MeshStandardMaterial({ color: 0xc0c0c8, metalness: 0.8, roughness: 0.3 })).translateY(1.32).translateZ(0.5));
    this.scene.add(this.butler);
    this.flyer = makeGhost(1.1, 0.7);
    this.flyer.visible = false;
    this.scene.add(this.flyer);
    this.reader = makeGhost(0.85);
    this.reader.position.set(-4.6, 0.2, -16);
    this.reader.rotation.y = 0.6;
    this.scene.add(this.reader);
    this.spider = makeSpider();
    this.spider.position.set(28.5, HEIGHT + 1, -1.5);
    this.scene.add(this.spider);
    this.skeleton = makeSkeleton();
    this.buildCrypt();
    this.sigge = makeGhost(0.75, 0.9);
    this.sigge.position.set(26.5, 0, 12.2);
    this.sigge.rotation.y = -2.4;
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.04, 6, 12), new THREE.MeshStandardMaterial({ color: 0xe23b3b, emissive: 0x501010 }));
    bow.position.set(0, 1.42, 0.42);
    bow.scale.set(1.6, 1, 1);
    this.sigge.add(bow);
    this.scene.add(this.sigge);
    this.reset();
  }

  /** Called every time a visitor walks in. */
  reset(): void {
    this.scares.clear();
    this.entranceLeaf.rotation.y = -1.3;
    this.coffinLid.position.set(0, 0, 0);
    this.coffinLid.rotation.set(0, 0, 0);
    this.skeleton.rotation.set(0, Math.PI / 2, Math.PI / 2, "ZYX");
    this.skeleton.visible = false;
    this.spider.position.y = HEIGHT + 1;
    this.flyer.visible = false;
    for (const bat of this.bats) bat.visible = false;
    this.lastRoom = "";
  }

  heightAt(_x: number, _z: number): number { return 0; }

  blocked(x: number, z: number, radius = 0.45): boolean {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return true;
    const inside = (r: Rect) => x - radius >= r.minX && x + radius <= r.maxX && z - radius >= r.minZ && z + radius <= r.maxZ;
    // Door connectors are as wide as the opening: the body must fit between the frames.
    const walkable = ROOMS.some(inside) || DOORS.some(door => door.axis === "z"
      ? x - radius >= door.minX - 0.05 && x + radius <= door.maxX + 0.05 && z >= door.minZ && z <= door.maxZ
      : z - radius >= door.minZ - 0.05 && z + radius <= door.maxZ + 0.05 && x >= door.minX && x <= door.maxX);
    if (!walkable) return true;
    return this.obstacles.some(o => x + radius > o.minX && x - radius < o.maxX && z + radius > o.minZ && z - radius < o.maxZ);
  }

  roomAt(x: number, z: number): string {
    return ROOMS.find(r => x >= r.minX - 0.4 && x <= r.maxX + 0.4 && z >= r.minZ - 0.4 && z <= r.maxZ + 0.4)?.name ?? "Spökhuset";
  }

  nearDoor(position: THREE.Vector3): "entrance" | "exit" | null {
    if (Math.hypot(position.x - this.entranceDoor.x, position.z - this.entranceDoor.z) < 1.8) return "entrance";
    if (Math.hypot(position.x - this.exitDoor.x, position.z - this.exitDoor.z) < 1.8) return "exit";
    return null;
  }

  nearSigge(position: THREE.Vector3): boolean {
    return Math.hypot(position.x - this.sigge.position.x, position.z - this.sigge.position.z) < 2.6;
  }

  private scare(id: string): Scare {
    let scare = this.scares.get(id);
    if (!scare) this.scares.set(id, scare = { done: false, time: -1 });
    return scare;
  }

  /** Animates the house; returns sound cues and short messages for the visitor. */
  update(dt: number, elapsed: number, player: THREE.Vector3, eye: THREE.Vector3, look: THREE.Vector3): GhostEvent[] {
    const events: GhostEvent[] = [];
    // The visitor carries a flashlight. The bulb sits a little behind the eye (still inside the room, since the
    // body keeps 0.45 m from walls) so a wall right in front never blows out white.
    this.flashlight.position.copy(eye).addScaledVector(look, -0.35).add(new THREE.Vector3(0, -0.1, 0));
    this.flashlight.target.position.copy(eye).addScaledVector(look, 6);
    this.flashlight.intensity = 30 * (0.94 + Math.sin(elapsed * 23) * 0.02 + (Math.sin(elapsed * 3.1) > 0.995 ? -0.5 : 0));
    for (const f of this.flicker) f.light.intensity = f.base * (0.75 + Math.sin(elapsed * f.speed) * 0.12 + Math.sin(elapsed * f.speed * 2.7 + 1) * 0.1 + (Math.random() < 0.02 ? -0.4 : 0));
    const room = this.roomAt(player.x, player.z);
    if (room !== this.lastRoom) {
      if (this.lastRoom) events.push({ cue: "creak", message: room });
      this.lastRoom = room;
    }
    // Foyer: the door swings shut behind you, the clock strikes, the knight watches.
    const slam = this.scare("slam");
    if (!slam.done && player.z < 9.6) { slam.done = true; slam.time = 0; events.push({ cue: "slam", message: "PANG! Dörren slog igen bakom dig …", shake: 0.6 }); }
    if (slam.time >= 0) slam.time += dt;
    this.entranceLeaf.rotation.y = slam.done ? THREE.MathUtils.damp(this.entranceLeaf.rotation.y, 0, 18, dt) : -1.3;
    const clock = this.scare("clock");
    if (!clock.done && slam.time > 2.2) { clock.done = true; events.push({ cue: "clock" }); }
    this.pendulum.rotation.z = Math.sin(elapsed * 2.2) * 0.32;
    this.chandelier.rotation.z = Math.sin(elapsed * 0.9) * 0.05;
    this.chandelier.rotation.x = Math.sin(elapsed * 0.7) * 0.04;
    const toPlayer = new THREE.Vector3();
    this.armorHead.getWorldPosition(toPlayer);
    const gaze = Math.atan2(player.x - toPlayer.x, player.z - toPlayer.z) - Math.PI / 2;
    this.armorHead.rotation.y = THREE.MathUtils.damp(this.armorHead.rotation.y,
      Math.PI / 2 + THREE.MathUtils.clamp(Math.atan2(Math.sin(gaze), Math.cos(gaze)), -1.2, 1.2), 3, dt);
    for (const p of this.portraitEyes) {
      const direction = toPlayer.copy(eye).sub(p.home).normalize();
      direction.addScaledVector(p.normal, -direction.dot(p.normal));
      p.eye.position.copy(p.home).addScaledVector(direction, 0.028);
    }
    // Corridor: doors rattle as you pass; a ghost flies through the wall in front of you.
    for (const door of this.rattlingDoors) {
      const near = Math.abs(player.z - door.position.z) < 1.4 && player.x > -2 && player.x < 2;
      door.rotation.y = near ? Math.sin(elapsed * 38 + door.position.z) * 0.06 : THREE.MathUtils.damp(door.rotation.y, 0, 8, dt);
      const id = `knock-${door.position.z.toFixed(1)}`;
      if (near && !this.scare(id).done) { this.scare(id).done = true; events.push({ cue: "knock" }); }
    }
    const flyby = this.scare("flyby");
    if (!flyby.done && player.z < -1.5 && player.z > -8 && Math.abs(player.x) < 2) { flyby.done = true; flyby.time = 0; events.push({ cue: "whoosh", message: "Ett spöke flög rakt genom väggen!", shake: 0.4 }); }
    if (flyby.time >= 0 && flyby.time < 2.2) {
      flyby.time += dt;
      const f = flyby.time / 2.2;
      this.flyer.visible = true;
      this.flyer.position.set(THREE.MathUtils.lerp(-3.5, 3.5, f), 0.4 + Math.sin(f * Math.PI) * 0.5, -5.4);
      this.flyer.rotation.set(0, Math.PI / 2, -0.3);
      (this.flyer.userData.material as THREE.MeshStandardMaterial).opacity = 0.75 * Math.sin(f * Math.PI);
    } else this.flyer.visible = false;
    // Library: flying books, rocking chair, a ghost reading by the green fire.
    const libraryCenter = Math.hypot(player.x, player.z + 13);
    const shh = this.scare("shh");
    if (!shh.done && libraryCenter < 3.5) { shh.done = true; shh.time = 0; events.push({ cue: "shh", message: "\"Schhh! Det här är ett bibliotek!\"" }); }
    const bookSpeed = shh.time >= 0 && shh.time < 4 ? 2.4 : 0.8;
    if (shh.time >= 0) shh.time += dt;
    this.books.forEach((book, i) => {
      const a = elapsed * bookSpeed * 0.5 + i / this.books.length * Math.PI * 2;
      book.position.set(Math.cos(a) * 3.2, 1.7 + Math.sin(a * 2 + i) * 0.4, -13 + Math.sin(a) * 3.2);
      book.rotation.set(Math.sin(elapsed * 6 + i) * 0.4, -a, 0);
      book.children[1].rotation.z = 0.5 + Math.sin(elapsed * 9 + i) * 0.45;
      book.children[2].rotation.z = -0.5 - Math.sin(elapsed * 9 + i) * 0.45;
    });
    this.rocker.rotation.x = Math.sin(elapsed * 1.6) * 0.18;
    this.reader.position.y = 0.2 + Math.sin(elapsed * 1.4) * 0.08;
    // Vortex: the tunnel spins around the bridge.
    this.vortex.rotation.x = elapsed * 1.25;
    // Dining hall: guests bob and turn to look, the candelabra floats, plates hop near you.
    this.guests.forEach((guest, i) => {
      guest.position.y = guest.userData.y + Math.sin(elapsed * 1.6 + i) * 0.07;
      const want = Math.atan2(player.x - guest.position.x, player.z - guest.position.z);
      const near = Math.hypot(player.x - guest.position.x, player.z - guest.position.z) < 5;
      guest.rotation.y = THREE.MathUtils.damp(guest.rotation.y, near ? want : guest.userData.facing, 2.5, dt);
    });
    const ca = elapsed * 0.45;
    this.candelabra.position.set(25 + Math.cos(ca) * 2.6, 2.3 + Math.sin(elapsed * 1.3) * 0.15, -13 + Math.sin(ca) * 1.2);
    const plateNear = player.x > 20 && player.x < 30 && player.z > -17 && player.z < -9;
    this.plates.forEach((plate, i) => {
      plate.position.y = plate.userData.y + (plateNear ? Math.max(0, Math.sin(elapsed * 14 + i * 1.7)) * 0.06 : 0);
    });
    const dinner = this.scare("dinner");
    if (!dinner.done && plateNear) { dinner.done = true; events.push({ cue: "rattle", message: "Spökgästerna vänder sig om … \"Välkommen till middagen!\"" }); }
    const ba = elapsed * 0.35;
    this.butler.position.set(25 + Math.cos(ba) * 4.8, 0.15 + Math.sin(elapsed * 1.2) * 0.06, -13 + Math.sin(ba) * 5.2);
    this.butler.rotation.y = -ba;
    // Spider corridor: a giant spider drops down in front of you.
    const spider = this.scare("spider");
    if (!spider.done && player.z < 1.8 && player.z > -4 && player.x > 26.5) { spider.done = true; spider.time = 0; events.push({ cue: "spider", message: "AAAH! En jättespindel!", shake: 0.7 }); }
    let spiderY = HEIGHT + 1;
    if (spider.time >= 0) {
      spider.time += dt;
      const s = spider.time;
      spiderY = s < 0.35 ? THREE.MathUtils.lerp(HEIGHT + 1, 1.45, s / 0.35) + Math.sin(s * 30) * 0.1
        : s < 4 ? 1.45 + Math.sin(s * 5) * 0.18 * Math.exp(-(s - 0.35))
        : THREE.MathUtils.lerp(1.45, HEIGHT + 1, Math.min(1, (s - 4) / 1.5));
    }
    this.spider.position.y = spiderY;
    this.spider.rotation.y = Math.sin(elapsed * 0.8) * 0.4 + Math.PI;
    const thread = this.spider.getObjectByName("thread");
    if (thread) { thread.scale.y = Math.max(0.01, HEIGHT - spiderY); thread.position.y = (HEIGHT - spiderY) / 2 + 0.3; }
    // Crypt: lightning, bats and the skeleton in the coffin.
    this.nextLightning -= dt;
    if (room === "Kryptan" && this.nextLightning <= 0) {
      this.nextLightning = 6 + Math.random() * 6;
      this.lightning = 0.35;
      events.push({ cue: "thunder" });
    }
    this.lightning = Math.max(0, this.lightning - dt);
    this.moon.intensity = 0.5 + (this.lightning > 0 ? (Math.sin(this.lightning * 60) > 0 ? 7 : 1.5) : 0);
    this.ambient.intensity = 0.32 + (this.lightning > 0 ? 0.8 : 0);
    const coffin = this.scare("coffin");
    if (!coffin.done && Math.hypot(player.x - 21, player.z - 9) < 3.4) { coffin.done = true; coffin.time = 0; events.push({ cue: "laugh", message: "Kistlocket glider upp … ett skelett sätter sig upp och skrattar!", shake: 0.5 }); }
    if (coffin.time >= 0) {
      coffin.time += dt;
      const c = coffin.time;
      this.coffinLid.position.x = Math.min(1, c / 0.6) * 0.9;
      this.coffinLid.rotation.z = Math.min(1, c / 0.6) * -0.35;
      this.skeleton.visible = true;
      const up = Math.min(1, Math.max(0, (c - 0.4) / 0.5));
      this.skeleton.rotation.set(0, Math.PI / 2 + Math.sin(c * 3) * 0.25 * up, Math.PI / 2 * (1 - up), "ZYX");
    }
    const bats = this.scare("bats");
    if (!bats.done && player.z > 6 && player.x > 17 && player.x < 24) { bats.done = true; bats.time = 0; events.push({ cue: "bats", message: "Fladdermöss!" }); }
    if (bats.time >= 0) {
      bats.time += dt;
      this.bats.forEach((bat, i) => {
        bat.visible = bats.time < 9;
        const a = bats.time * 1.6 + i * 0.8;
        const r = 2 + i * 0.35;
        bat.position.set(23 + Math.cos(a) * r, 1.8 + Math.sin(a * 2.3) * 0.5 + Math.min(1, bats.time) * 0.6, 9 + Math.sin(a) * r * 0.6);
        bat.rotation.y = -a;
        bat.children[0].rotation.z = Math.sin(elapsed * 22 + i) * 0.7;
        bat.children[1].rotation.z = -Math.sin(elapsed * 22 + i) * 0.7;
      });
    }
    this.sigge.position.y = 0.15 + Math.sin(elapsed * 1.8) * 0.1;
    this.sigge.rotation.z = Math.sin(elapsed * 2.4) * 0.08;
    return events;
  }

  private material(texture: THREE.Texture | null, color: THREE.ColorRepresentation, repeatX = 1, repeatY = 1, roughness = 0.9): THREE.MeshStandardMaterial {
    const map = texture?.clone() ?? null;
    if (map) { map.needsUpdate = true; map.repeat.set(repeatX, repeatY); }
    return new THREE.MeshStandardMaterial({ map, color, roughness });
  }

  private add(mesh: THREE.Mesh | THREE.Group, x: number, y: number, z: number, ry = 0): THREE.Object3D {
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.traverse(o => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
    this.scene.add(mesh);
    return mesh;
  }

  private obstacle(x: number, z: number, halfX: number, halfZ: number): void {
    this.obstacles.push({ minX: x - halfX, maxX: x + halfX, minZ: z - halfZ, maxZ: z + halfZ });
  }

  private pointLight(color: number, intensity: number, distance: number, x: number, y: number, z: number, flicker = 0): THREE.PointLight {
    const light = new THREE.PointLight(color, intensity, distance, 1.6);
    light.position.set(x, y, z);
    this.scene.add(light);
    if (flicker) this.flicker.push({ light, base: intensity, speed: flicker });
    return light;
  }

  private buildRooms(): void {
    const boardTexture = boards("#5a3e2b"), stoneTexture = stones(), carpet = boards("#4a1520");
    const wainscot = new THREE.MeshStandardMaterial({ color: 0x2a1a12, roughness: 0.8 });
    const ceiling = new THREE.MeshStandardMaterial({ color: 0x15100f, roughness: 1 });
    const box = new THREE.BoxGeometry(1, 1, 1);
    for (const room of ROOMS) {
      const w = room.maxX - room.minX, d = room.maxZ - room.minZ;
      const cx = (room.minX + room.maxX) / 2, cz = (room.minZ + room.maxZ) / 2;
      if (room.floor !== "none") {
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(w + WALL * 2, d + WALL * 2),
          this.material(room.floor === "stone" ? stoneTexture : room.floor === "carpet" ? carpet : boardTexture, 0xffffff, w / 3, d / 3));
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(cx, 0, cz);
        floor.receiveShadow = true;
        this.scene.add(floor);
        const top = new THREE.Mesh(new THREE.PlaneGeometry(w + WALL * 2, d + WALL * 2), ceiling);
        top.rotation.x = Math.PI / 2;
        top.position.set(cx, HEIGHT, cz);
        this.scene.add(top);
      }
      if (!room.wall) continue;
      const paper = this.material(wallpaper(room.wall), 0xffffff, 1, 1, 0.95);
      const sides: { horizontal: boolean; at: number; from: number; to: number }[] = [
        { horizontal: true, at: room.minZ - WALL / 2, from: room.minX - WALL, to: room.maxX + WALL },
        { horizontal: true, at: room.maxZ + WALL / 2, from: room.minX - WALL, to: room.maxX + WALL },
        { horizontal: false, at: room.minX - WALL / 2, from: room.minZ, to: room.maxZ },
        { horizontal: false, at: room.maxX + WALL / 2, from: room.minZ, to: room.maxZ },
      ];
      for (const side of sides) {
        const gaps = [...DOORS, ...OUTER_DOORS]
          .filter(door => side.horizontal
            ? side.at > door.minZ && side.at < door.maxZ && door.maxX > side.from && door.minX < side.to
            : side.at > door.minX && side.at < door.maxX && door.maxZ > side.from && door.minZ < side.to)
          .map(door => side.horizontal ? [door.minX, door.maxX] : [door.minZ, door.maxZ])
          .sort((a, b) => a[0] - b[0]);
        let cursor = side.from;
        const segments: [number, number][] = [];
        for (const [a, b] of gaps) { if (a > cursor) segments.push([cursor, a]); cursor = Math.max(cursor, b); }
        if (cursor < side.to) segments.push([cursor, side.to]);
        for (const [a, b] of segments) {
          const length = b - a, mid = (a + b) / 2;
          const wall = new THREE.Mesh(box, paper.clone());
          (wall.material as THREE.MeshStandardMaterial).map!.repeat.set(length / 2, HEIGHT / 2);
          wall.scale.set(side.horizontal ? length : WALL, HEIGHT, side.horizontal ? WALL : length);
          wall.position.set(side.horizontal ? mid : side.at, HEIGHT / 2, side.horizontal ? side.at : mid);
          wall.receiveShadow = true;
          this.scene.add(wall);
          const panel = new THREE.Mesh(box, wainscot);
          panel.scale.set(side.horizontal ? length : WALL + 0.06, 1, side.horizontal ? WALL + 0.06 : length);
          panel.position.set(wall.position.x, 0.5, wall.position.z);
          panel.receiveShadow = true;
          this.scene.add(panel);
        }
        // Door frames for every gap.
        for (const [a, b] of gaps) {
          for (const edge of [a, b]) {
            const post = new THREE.Mesh(box, wainscot);
            post.scale.set(side.horizontal ? 0.16 : WALL + 0.1, 2.5, side.horizontal ? WALL + 0.1 : 0.16);
            post.position.set(side.horizontal ? edge : side.at, 1.25, side.horizontal ? side.at : edge);
            this.scene.add(post);
          }
          const lintel = new THREE.Mesh(box, wainscot);
          lintel.scale.set(side.horizontal ? b - a + 0.3 : WALL + 0.1, HEIGHT - 2.5, side.horizontal ? WALL + 0.1 : b - a + 0.3);
          lintel.position.set(side.horizontal ? (a + b) / 2 : side.at, 2.5 + (HEIGHT - 2.5) / 2, side.horizontal ? side.at : (a + b) / 2);
          this.scene.add(lintel);
        }
      }
      // Cobwebs in the corners.
      const web = new THREE.MeshBasicMaterial({ map: cobweb(), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.55 });
      for (const [x, z, ry] of [[room.minX, room.minZ, 0], [room.maxX, room.minZ, -Math.PI / 2], [room.maxX, room.maxZ, Math.PI], [room.minX, room.maxZ, Math.PI / 2]] as const) {
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), web);
        plane.position.set(x, HEIGHT - 0.5, z);
        plane.rotation.set(0, ry + Math.PI / 4, 0);
        plane.translateZ(0.5);
        plane.rotation.x = -0.6;
        this.scene.add(plane);
      }
    }
  }

  private buildFoyer(): void {
    // Entrance door leaf (it slams shut once you are inside) and a green exit-to-park hint.
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.45, 0.08), new THREE.MeshStandardMaterial({ color: 0x3b2418, roughness: 0.8 }));
    leaf.position.set(0.9, 1.25, 0);
    this.entranceLeaf.add(leaf);
    this.entranceLeaf.position.set(-0.9, 0, 12.05);
    this.scene.add(this.entranceLeaf);
    const b = new Builder();
    // Grandfather clock.
    b.box(4.4, 1.2, 5.4, 0.7, 2.4, 0.5, 0x3b2418, "wood");
    b.cylinder(4.4, 2.05, 5.67, 0.24, 0.04, 0xf1e3c0, "paint", Math.PI / 2);
    this.obstacle(4.4, 5.4, 0.45, 0.35);
    // Suit of armour on a plinth.
    b.box(-4.3, 0.15, 7.5, 0.8, 0.3, 0.8, 0x2a1a12, "wood");
    b.cylinder(-4.3, 0.9, 7.5, 0.25, 1.1, 0x9aa3a8, "metal");
    b.cylinder(-4.3, 1.55, 7.5, 0.3, 0.4, 0x9aa3a8, "metal");
    for (const side of [-1, 1]) b.cylinder(-4.3 + side * 0.12, 0.45, 7.5, 0.08, 0.6, 0x9aa3a8, "metal");
    b.beam(new THREE.Vector3(-4.0, 1.2, 7.7), new THREE.Vector3(-4.0, 2.9, 7.8), 0.025, 0x9aa3a8);
    this.obstacle(-4.3, 7.5, 0.5, 0.5);
    // Side tables with candles.
    for (const x of [-4.4, 4.4]) {
      b.box(x, 0.45, 10.5, 0.8, 0.9, 1.4, 0x2a1a12, "wood");
      for (const dz of [-0.4, 0, 0.4]) {
        b.cylinder(x, 1.05, 10.5 + dz, 0.04, 0.3, 0xf1e3c0, "paint");
        b.sphere(x, 1.24, 10.5 + dz, 0.035, 0xffc46b, "glow", 1.6);
      }
      this.obstacle(x, 10.5, 0.5, 0.75);
    }
    const group = b.build("entréhallen");
    this.add(group, 0, 0, 0);
    this.pendulum.position.set(4.4, 1.85, 5.67);
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 12), new THREE.MeshStandardMaterial({ color: 0xd9b44a, metalness: 0.8, roughness: 0.3 }));
    bob.rotation.x = Math.PI / 2;
    bob.position.y = -0.9;
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.9, 0.02), bob.material);
    rod.position.y = -0.45;
    this.pendulum.add(bob, rod);
    this.scene.add(this.pendulum);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), new THREE.MeshStandardMaterial({ color: 0x9aa3a8, metalness: 0.85, roughness: 0.3 }));
    helmet.scale.set(1, 1.15, 1.05);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.05), new THREE.MeshBasicMaterial({ color: 0x050505 }));
    visor.position.set(0, 0.02, 0.19);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
    glint.position.set(0.05, 0.02, 0.2);
    this.armorHead.add(helmet, visor, glint, glint.clone().translateX(-0.1));
    this.armorHead.position.set(-4.3, 2.0, 7.5);
    this.armorHead.rotation.y = Math.PI / 2;
    this.scene.add(this.armorHead);
    // Portraits whose eyes follow you.
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xfff2a0 });
    [[-4.98, 5.8, Math.PI / 2, 0], [-4.98, 9.4, Math.PI / 2, 1], [4.98, 7.4, -Math.PI / 2, 2], [4.98, 9.2, -Math.PI / 2, 3]].forEach(([x, z, ry, kind]) => {
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.38), new THREE.MeshStandardMaterial({ map: portrait(kind), roughness: 0.7 }));
      frame.position.set(x, 2, z);
      frame.rotation.y = ry;
      this.scene.add(frame);
      const normal = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
      const right = new THREE.Vector3(Math.cos(ry), 0, -Math.sin(ry));
      for (const side of [-1, 1]) {
        // Over the painted eye holes (canvas x 128 ± 22, y 134 of 256 × 320).
        const home = new THREE.Vector3(x, 2 + (160 - 134) / 320 * 1.38, z)
          .addScaledVector(right, side * 22 / 256 * 1.1)
          .addScaledVector(normal, 0.02);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), eyeMaterial);
        eye.position.copy(home);
        this.scene.add(eye);
        this.portraitEyes.push({ eye, home, normal });
      }
    });
    // Chandelier.
    const iron = new THREE.MeshStandardMaterial({ color: 0x1c1a18, metalness: 0.6, roughness: 0.5 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.04, 6, 24), iron);
    ring.rotation.x = Math.PI / 2;
    this.chandelier.add(ring);
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 4), iron);
    chain.position.y = 0.45;
    this.chandelier.add(chain);
    const flame = new THREE.MeshBasicMaterial({ color: 0xffc46b });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2;
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.2, 6), new THREE.MeshStandardMaterial({ color: 0xf1e3c0 }));
      candle.position.set(Math.cos(a) * 0.8, 0.12, Math.sin(a) * 0.8);
      const fire = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), flame);
      fire.scale.y = 1.7;
      fire.position.set(Math.cos(a) * 0.8, 0.27, Math.sin(a) * 0.8);
      this.chandelier.add(candle, fire);
    }
    this.chandelier.position.set(0, HEIGHT - 0.95, 8);
    this.scene.add(this.chandelier);
    this.pointLight(0xffb45a, 7, 10, 0, 2.3, 8.6, 7);
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 6), new THREE.MeshStandardMaterial({ color: 0x5a1a24, roughness: 1 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.01, 8);
    this.scene.add(rug);
  }

  private buildCorridor(): void {
    const wood = new THREE.MeshStandardMaterial({ color: 0x3b2418, roughness: 0.8 });
    const knob = new THREE.MeshStandardMaterial({ color: 0xd9b44a, metalness: 0.8, roughness: 0.3 });
    for (const z of [1.8, -1.4, -4.6]) for (const side of [-1, 1]) {
      const door = new THREE.Group();
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.2, 1.1), wood);
      leaf.position.y = 1.1;
      const handle = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), knob);
      handle.position.set(-side * 0.05, 1.05, 0.38);
      door.add(leaf, handle);
      door.position.set(side * 1.22, 0, z + side * 0.4);
      this.scene.add(door);
      this.rattlingDoors.push(door);
    }
    for (const z of [0.2, -6.2]) for (const side of [-1, 1]) {
      const sconce = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.22, 6), new THREE.MeshStandardMaterial({ color: 0xf1e3c0 }));
      sconce.position.set(side * 1.12, 1.9, z);
      const fire = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffc46b }));
      fire.scale.y = 1.6;
      fire.position.set(side * 1.12, 2.06, z);
      this.scene.add(sconce, fire);
    }
    this.pointLight(0xff9a40, 2.2, 6, 0, 2.1, 0.2, 9);
    this.pointLight(0xff9a40, 1.8, 6, 0, 2.1, -6.2, 12);
  }

  private buildLibrary(): void {
    const b = new Builder();
    const spines = [0x7a2a2a, 0x2a4a7a, 0x2a6a3a, 0x8a6a2a, 0x5a2a6a, 0x3a3a3a];
    const shelf = (x: number, z: number, length: number, alongX: boolean) => {
      const sx = alongX ? length : 0.5, sz = alongX ? 0.5 : length;
      b.box(x, 1.4, z, sx, 2.8, sz, 0x2a1a12, "wood");
      for (let row = 0; row < 4; row++) {
        for (let k = 0; k < length / 0.14 - 1; k++) {
          const offset = -length / 2 + 0.12 + k * 0.14;
          const h = 0.42 + (k * 7 % 5) * 0.04;
          const px = alongX ? x + offset : x + (x > 0 ? -0.26 : 0.26);
          const pz = alongX ? z + (z > -13 ? -0.26 : 0.26) : z + offset;
          b.box(px, 0.25 + row * 0.66 + h / 2, pz, alongX ? 0.11 : 0.06, h, alongX ? 0.06 : 0.11, spines[(k + row * 3) % spines.length], "paint");
        }
      }
      this.obstacle(x, z, sx / 2 + 0.05, sz / 2 + 0.05);
    };
    shelf(-6.7, -13, 8, false);
    shelf(6.7, -10.3, 3.2, false);
    shelf(6.7, -16.6, 2.4, false);
    shelf(-3.5, -17.7, 5, true);
    shelf(3.5, -17.7, 5, true);
    // Fireplace with green ghost fire.
    b.box(0, 1.2, -17.75, 2.6, 2.4, 0.5, 0x4a4a50, "rough");
    b.box(0, 0.6, -17.5, 1.5, 1.2, 0.2, 0x0c0c0c, "rough");
    b.sphere(0, 0.4, -17.4, 0.35, 0x6bff8a, "glow", 1.6);
    this.obstacle(0, -17.7, 1.35, 0.45);
    // Reading table in the middle.
    b.box(0, 0.75, -13, 1.6, 0.08, 1, 0x3b2418, "wood");
    for (const x of [-0.7, 0.7]) for (const z of [-13.4, -12.6]) b.box(x, 0.37, z, 0.08, 0.74, 0.08, 0x3b2418, "wood");
    b.cylinder(0.3, 0.92, -13, 0.04, 0.26, 0xf1e3c0, "paint");
    b.sphere(0.3, 1.1, -13, 0.035, 0xffc46b, "glow", 1.6);
    this.obstacle(0, -13, 0.85, 0.55);
    this.add(b.build("biblioteket"), 0, 0, 0);
    const chair = new Builder();
    chair.box(0, 0.45, 0, 0.7, 0.1, 0.7, 0x5a1a24, "cloth");
    chair.box(0, 1.0, -0.32, 0.7, 1.0, 0.1, 0x5a1a24, "cloth");
    for (const x of [-0.33, 0.33]) chair.add(new THREE.TorusGeometry(0.6, 0.03, 4, 16, Math.PI * 0.5), 0x2a1a12, "wood",
      new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeRotationZ(Math.PI * 1.25)).setPosition(x, 0.62, 0));
    for (const x of [-0.3, 0.3]) for (const z of [-0.3, 0.3]) chair.box(x, 0.25, z, 0.05, 0.4, 0.05, 0x2a1a12, "wood");
    this.rocker.add(chair.build("gungstol"));
    this.rocker.position.set(-3.6, 0, -15.6);
    this.rocker.rotation.y = 0.5;
    this.scene.add(this.rocker);
    this.obstacle(-3.6, -15.6, 0.5, 0.5);
    const cover = new THREE.MeshStandardMaterial({ color: 0x7a2a2a, roughness: 0.8 });
    const pages = new THREE.MeshStandardMaterial({ color: 0xf1e8d0, roughness: 0.9 });
    for (let i = 0; i < 10; i++) {
      const book = new THREE.Group();
      const spine = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), cover);
      const left = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.03), i % 2 ? cover : pages);
      left.geometry.translate(0.11, 0, 0);
      const right = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.3, 0.03), i % 3 ? pages : cover);
      right.geometry.translate(-0.11, 0, 0);
      book.add(spine, left, right);
      this.books.push(book);
      this.scene.add(book);
    }
    this.pointLight(0x6bff8a, 4, 9, 0, 1, -16.8, 6);
    this.pointLight(0xffb45a, 1.6, 5, 0.3, 1.3, -13, 10);
  }

  private buildVortex(): THREE.Mesh {
    const room = ROOMS[3];
    const length = room.maxX - room.minX + 0.4;
    const texture = vortexTexture();
    texture.repeat.set(2, 1);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, length, 40, 1, true), new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide }));
    tube.geometry.rotateZ(Math.PI / 2);
    tube.position.set((room.minX + room.maxX) / 2, 1.5, -14);
    this.scene.add(tube);
    // The bridge stays still while the world spins around it.
    const bridge = new Builder();
    bridge.box((room.minX + room.maxX) / 2, -0.04, -14, length, 0.08, room.maxZ - room.minZ + 0.2, 0x3a2a22, "wood");
    for (const z of [room.minZ - 0.08, room.maxZ + 0.08]) {
      bridge.box((room.minX + room.maxX) / 2, 0.95, z, length, 0.06, 0.06, 0xd9b44a, "metal");
      for (let x = room.minX; x <= room.maxX + 0.01; x += 1.35) bridge.box(x, 0.48, z, 0.05, 0.95, 0.05, 0xd9b44a, "metal");
    }
    this.add(bridge.build("virvelbron"), 0, 0, 0);
    // End walls around the openings.
    const wall = new THREE.MeshStandardMaterial({ color: 0x15101a, roughness: 1 });
    for (const x of [room.minX - 0.35, room.maxX + 0.35]) {
      for (const [z, w] of [[-16.2, 2.4], [-11.8, 2.4]] as const) {
        const block = new THREE.Mesh(new THREE.BoxGeometry(0.4, HEIGHT + 1.2, w), wall);
        block.position.set(x, HEIGHT / 2 - 0.3, z);
        this.scene.add(block);
      }
      const above = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.4, 2.2), wall);
      above.position.set(x, 3.5, -14);
      this.scene.add(above);
      const below = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1, 2.2), wall);
      below.position.set(x, -0.6, -14);
      this.scene.add(below);
    }
    this.pointLight(0xb06bff, 3, 8, room.minX + 1, 2, -14);
    this.pointLight(0x6bc8ff, 3, 8, room.maxX - 1, 2, -14);
    return tube;
  }

  private buildDining(): void {
    const b = new Builder();
    b.box(25, 0.78, -13, 7, 0.1, 2.4, 0x3b2418, "wood");
    b.box(25, 0.8, -13, 7.2, 0.02, 2.6, 0xe8e0d0, "cloth");
    for (const x of [21.8, 28.2]) for (const z of [-13.9, -12.1]) b.box(x, 0.39, z, 0.12, 0.78, 0.12, 0x3b2418, "wood");
    this.obstacle(25, -13, 3.7, 1.4);
    // Cake, goblets and chairs.
    b.cylinder(25, 0.98, -13, 0.35, 0.3, 0xf4d8e8, "paint");
    b.cylinder(25, 1.2, -13, 0.25, 0.15, 0xf4d8e8, "paint");
    b.sphere(25, 1.35, -13, 0.06, 0xe23b3b, "paint");
    for (let k = 0; k < 6; k++) {
      const x = 22.3 + k * 1.08;
      for (const side of [-1, 1]) {
        b.cylinder(x, 0.95, -13 + side * 0.75, 0.035, 0.2, 0xd9b44a, "metal");
        b.box(x, 0.48, -13 + side * 1.55, 0.6, 0.08, 0.6, 0x4a1f24, "cloth");
        b.box(x, 1.0, -13 + side * 1.85, 0.6, 1.1, 0.08, 0x3b2418, "wood");
      }
    }
    // Huge portrait of the host at the end wall.
    this.add(b.build("matsalen"), 0, 0, 0);
    const host = new THREE.Mesh(new THREE.PlaneGeometry(2, 2.5), new THREE.MeshStandardMaterial({ map: portrait(0), roughness: 0.7 }));
    host.position.set(30.97, 1.9, -13);
    host.rotation.y = -Math.PI / 2;
    this.scene.add(host);
    const plateMaterial = new THREE.MeshStandardMaterial({ color: 0xf4f1e8, roughness: 0.4 });
    for (let k = 0; k < 6; k++) for (const side of [-1, 1]) {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.03, 16), plateMaterial);
      plate.position.set(22.3 + k * 1.08, 0.83, -13 + side * 0.6);
      plate.userData.y = 0.83;
      this.plates.push(plate);
      this.scene.add(plate);
    }
    // Ghost guests in some of the chairs.
    for (const [k, side] of [[0, -1], [1, 1], [3, -1], [4, 1], [5, -1]] as const) {
      const guest = makeGhost(0.72, 0.6);
      guest.position.set(22.3 + k * 1.08, 0.1, -13 + side * 1.5);
      const facing = side > 0 ? Math.PI : 0;
      guest.rotation.y = facing;
      guest.userData.y = 0.1;
      guest.userData.facing = facing;
      this.guests.push(guest);
      this.scene.add(guest);
    }
    // Floating candelabra with its own warm light.
    const brass = new THREE.MeshStandardMaterial({ color: 0xd9b44a, metalness: 0.8, roughness: 0.3 });
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.08, 0.6, 8), brass);
    this.candelabra.add(stem);
    for (const x of [-0.25, 0, 0.25]) {
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.25, 6), new THREE.MeshStandardMaterial({ color: 0xf1e3c0 }));
      candle.position.set(x, 0.42, 0);
      const fire = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffc46b }));
      fire.scale.y = 1.7;
      fire.position.set(x, 0.6, 0);
      this.candelabra.add(candle, fire);
    }
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.04, 0.04), brass);
    arm.position.y = 0.28;
    this.candelabra.add(arm);
    const light = new THREE.PointLight(0xffb45a, 5, 9, 1.6);
    light.position.y = 0.7;
    this.candelabra.add(light);
    this.flicker.push({ light, base: 5, speed: 8 });
    this.scene.add(this.candelabra);
  }

  private buildCrypt(): void {
    const b = new Builder();
    // Tombstones.
    const stones: [number, number, number][] = [[18.6, 6, 0.2], [18.8, 9.2, -0.15], [19.2, 12.4, 0.1], [29.4, 6.4, -0.2], [29.2, 9.8, 0.15], [25.4, 6.2, 0.05]];
    for (const [x, z, tilt] of stones) {
      b.box(x, 0.55, z, 0.8, 1.1, 0.2, 0x6a6e74, "rough", Math.PI / 2, 0, tilt);
      b.cylinder(x, 1.1, z, 0.4, 0.2, 0x6a6e74, "rough", 0, 0, Math.PI / 2);
      b.box(x + 0.4, 0.1, z, 0.9, 0.2, 0.5, 0x4a5a3a, "rough");
      this.obstacle(x, z, 0.35, 0.55);
    }
    // Coffin on a stone bier.
    b.box(21, 0.3, 9, 2.4, 0.6, 1.2, 0x55575c, "rough");
    b.box(21, 0.85, 9, 2.1, 0.5, 0.8, 0x3b2418, "wood");
    this.obstacle(21, 9, 1.25, 0.65);
    // Moonlit window with bars on the south wall.
    b.box(26.5, 2.1, 14.12, 1.6, 1.4, 0.05, 0x9fb8ff, "glow");
    for (let k = -2; k <= 2; k++) b.box(26.5 + k * 0.32, 2.1, 14.06, 0.05, 1.4, 0.06, 0x111111, "metal");
    // Exit sign.
    b.box(23, 2.75, 13.95, 1.2, 0.35, 0.06, 0x2bd96b, "glow");
    this.add(b.build("kryptan"), 0, 0, 0);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 0.86), new THREE.MeshStandardMaterial({ color: 0x4a2c1c, roughness: 0.8 }));
    lid.castShadow = true;
    this.coffinLid.add(lid);
    const lidHolder = new THREE.Group();
    lidHolder.position.set(21, 1.16, 9);
    lidHolder.add(this.coffinLid);
    this.scene.add(lidHolder);
    // Lies on its back, head west; sits up facing east toward the visitors.
    this.skeleton.position.set(21.6, 0.95, 9);
    this.skeleton.rotation.set(0, Math.PI / 2, Math.PI / 2, "ZYX");
    this.scene.add(this.skeleton);
    // Low ground fog.
    const fogTexture = canvasTexture(256, 256, ctx => {
      const g = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
      g.addColorStop(0, "rgba(200,210,230,0.5)");
      g.addColorStop(1, "rgba(200,210,230,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
    }, false);
    for (let i = 0; i < 14; i++) {
      const puff = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 3.5), new THREE.MeshBasicMaterial({ map: fogTexture, transparent: true, depthWrite: false, opacity: 0.45 }));
      puff.rotation.x = -Math.PI / 2;
      puff.position.set(18 + (i * 37 % 13), 0.18 + (i % 3) * 0.06, 5 + (i * 23 % 9));
      this.scene.add(puff);
    }
    for (let i = 0; i < 8; i++) {
      const bat = makeBat();
      bat.visible = false;
      this.bats.push(bat);
      this.scene.add(bat);
    }
    this.moon.position.set(26.5, 6, 20);
    this.moon.target.position.set(24, 0, 8);
    this.scene.add(this.moon, this.moon.target);
    this.pointLight(0x7dff6a, 2.2, 6, 21, 1.6, 9, 5);
    this.pointLight(0x9fb8ff, 2.5, 9, 26.5, 2.3, 12.8);
    this.pointLight(0xff3020, 1.4, 6, 28.5, 2.6, -1.5, 4);
  }
}
