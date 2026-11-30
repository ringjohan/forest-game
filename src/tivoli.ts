import * as THREE from "three";
import { PARK, insidePark } from "./tivoli-layout";
import { Builder, Bulbs, RideFeel, seatOrientation, setFairNight, signMesh, signTexture, updateSigns } from "./tivoli-kit";
import type { Ride, RideInput, RideLook } from "./tivoli-kit";
import { Coaster } from "./tivoli-coaster";
import { BumperCars, Carousel, DropTower, FerrisWheel, StarFlyer } from "./tivoli-rides";
import { GhostHouse } from "./tivoli-ghost";

/** Grönveds Tivoli: the park around the rides, its people and the player's ride session. */
const BASE = PARK.ground;
const TAU = Math.PI * 2;

type Box = { minX: number; maxX: number; minZ: number; maxZ: number; top: number };
type Circle = { x: number; z: number; r: number; top: number };

export type StandKind = "food" | "wheel" | "throw" | "balloon";
export interface Stand {
  id: string;
  name: string;
  kind: StandKind;
  front: THREE.Vector3;
  label: string;
  heal: number;
  messages: string[];
  vendor: string;
}

export interface Visitor {
  name: string;
  role: string;
  line: string;
  position: THREE.Vector3;
}

/** A ride placed in the park, with its scene group. */
export type ParkRide = Ride & { group: THREE.Group; night?: number };

export type TivoliAction =
  | { kind: "ride"; ride: ParkRide; label: string }
  | { kind: "ghost"; label: string }
  | { kind: "stand"; stand: Stand; label: string }
  | { kind: "talk"; visitor: Visitor; label: string };

const NAMES = ["Elsa", "Oskar", "Maja", "Liam", "Wilma", "Hugo", "Saga", "Noah", "Alma", "Leo", "Ella", "Viggo", "Astrid", "Melker", "Freja", "Ture", "Selma", "Sixten", "Stina", "Ebbe"];
const LINES = [
  "Har du åkt Draken? Jag skrek hela vägen ner från toppen!",
  "Spökhuset är läskigt, men spöket Sigge vid utgången är snäll.",
  "Fritt fall tippar stolarna framåt innan det släpper. Mitt hjärta stannade nästan!",
  "Åk Himlahjulet när det har blivit mörkt. Alla lampor syns från toppen.",
  "Jag vann en nalle på Lyckohjulet!",
  "Karusellen är bäst. Jag rider alltid den vita hästen.",
  "I virveltunneln i spökhuset snurrar allt. Jag blev alldeles yr!",
  "Radiobilarna! Jag krockade med pappa sju gånger.",
  "Sockervadd först, sen berg- och dalbana. Eller tvärtom?",
  "Stjärnflygaren går 55 meter upp. Man ser ända bort till Norrhamn!",
  "Längst fram i Draken sitter man på drakens nacke. Då ser man rakt ner i fallet.",
  "Varulvarna vågar inte komma hit. Det är för mycket ljus och musik.",
];
const SHIRTS = [0xd94f45, 0x3f7fc4, 0xf2c14e, 0x4fa36b, 0x9a5bc1, 0xf08a4b, 0x2f9fa6, 0xeeeeee, 0xe85aa8, 0x6d8b3a];
const TROUSERS = [0x2d3b55, 0x4a4036, 0x5d6b7a, 0x2a2a2a, 0x6b4a3a];
const SKINS = [0xe0b48e, 0xc58d63, 0x8d5b3d, 0xf1caa5];
const HAIRS = [0x3b2c22, 0x7a4b25, 0xd8b26a, 0x1d1712, 0xa63c22, 0x9a9a9a];
const BALLOONS = [0xff3b3b, 0xffd23a, 0x3fa9ff, 0x5fd16b, 0xff7ad9, 0xffffff];

function paving(base: string, brick: boolean): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
  if (brick) {
    // Herringbone bricks.
    for (let y = -64; y < 576; y += 32) for (let x = -64; x < 576; x += 64) {
      for (const [dx, dy, w, h] of [[0, 0, 60, 28], [32, 16, 28, 60]] as const) {
        const tone = 0.82 + Math.random() * 0.3;
        ctx.fillStyle = `rgb(${Math.round(150 * tone)},${Math.round(72 * tone)},${Math.round(58 * tone)})`;
        ctx.fillRect(x + dx + (y / 32 % 2) * 32 + 2, y + dy + 2, w - 2, h - 2);
      }
    }
  } else {
    for (let y = 0; y < 512; y += 24) for (let x = (y / 24 % 2) * 14; x < 512; x += 28) {
      const tone = 0.85 + Math.random() * 0.25;
      ctx.fillStyle = `rgb(${Math.round(176 * tone)},${Math.round(168 * tone)},${Math.round(152 * tone)})`;
      ctx.beginPath();
      ctx.roundRect(x + 2, y + 2, 24, 20, 6);
      ctx.fill();
    }
  }
  for (let i = 0; i < 3000; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
    ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/**
 * Park visitors drawn with a handful of instanced meshes: every body part of every person
 * is one instance, so dozens of walking people cost only a few draw calls.
 */
class Crowd {
  readonly group = new THREE.Group();
  readonly people: Person[] = [];
  private readonly parts: { mesh: THREE.InstancedMesh; place: (p: Person, i: number, m: THREE.Matrix4) => void; count: number; per: number }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly v = new THREE.Vector3();

  constructor(people: Person[]) {
    this.group.name = "tivoli-besökare";
    this.people.push(...people);
    const material = (roughness: number) => new THREE.MeshStandardMaterial({ roughness, color: 0xffffff });
    const sphere = new THREE.SphereGeometry(1, 12, 8);
    const limb = new THREE.CylinderGeometry(1, 1, 1, 8);
    limb.translate(0, -0.5, 0);
    const torso = sphere.clone();
    const local = (person: Person, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, rz = 0) => {
      const k = person.scale;
      this.q.setFromEuler(new THREE.Euler(rx, 0, rz));
      return this.m.compose(this.v.set(x * k, y * k, z * k), this.q, this.s.set(sx * k, sy * k, sz * k)).premultiply(person.matrix);
    };
    const add = (geometry: THREE.BufferGeometry, roughness: number, per: number, color: (p: Person) => number, place: (p: Person, i: number, m: THREE.Matrix4) => void) => {
      const mesh = new THREE.InstancedMesh(geometry, material(roughness), this.people.length * per);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      const c = new THREE.Color();
      let index = 0;
      for (const p of this.people) for (let i = 0; i < per; i++) mesh.setColorAt(index++, c.set(color(p)));
      this.group.add(mesh);
      this.parts.push({ mesh, place, count: this.people.length * per, per });
    };
    add(torso, 0.9, 1, p => p.shirt, (p, _i, m) => m.copy(local(p, 0, 1.25, 0, 0.24, 0.36, 0.17)));
    add(sphere, 0.85, 1, p => p.skin, (p, _i, m) => m.copy(local(p, 0, 1.78, 0.01, 0.15, 0.17, 0.15)));
    add(sphere, 1, 1, p => p.hair, (p, _i, m) => m.copy(local(p, 0, 1.84, -0.03, 0.155, 0.13, 0.155)));
    add(limb, 0.9, 2, p => p.shirt, (p, i, m) => {
      const side = i ? 1 : -1;
      const swing = p.wave && side > 0 ? -2.6 + Math.sin(p.phase * 2) * 0.3 : Math.sin(p.phase) * 0.55 * side * p.stride;
      m.copy(local(p, side * 0.27, 1.52, 0, 0.065, 0.58, 0.065, swing, side * 0.08));
    });
    add(sphere, 0.85, 2, p => p.skin, (p, i, m) => {
      const side = i ? 1 : -1;
      const swing = p.wave && side > 0 ? -2.6 + Math.sin(p.phase * 2) * 0.3 : Math.sin(p.phase) * 0.55 * side * p.stride;
      m.copy(local(p, side * 0.28 + Math.sin(side * 0.08) * 0.6, 1.52 - Math.cos(swing) * 0.62, -Math.sin(swing) * 0.62, 0.065, 0.065, 0.065));
    });
    add(limb, 1, 2, p => p.trousers, (p, i, m) => {
      const side = i ? 1 : -1;
      m.copy(local(p, side * 0.11, 0.92, 0, 0.085, 0.86, 0.085, -Math.sin(p.phase) * 0.5 * side * p.stride));
    });
    add(sphere, 1, 2, () => 0x2a2420, (p, i, m) => {
      const side = i ? 1 : -1;
      const swing = -Math.sin(p.phase) * 0.5 * side * p.stride;
      m.copy(local(p, side * 0.11, 0.92 - Math.cos(swing) * 0.88, -Math.sin(swing) * 0.88 + 0.06, 0.09, 0.06, 0.15));
    });
    add(sphere, 0.35, 1, p => p.balloon ?? 0xffffff, (p, _i, m) => {
      if (p.balloon === undefined) { m.makeScale(0, 0, 0); return; }
      m.copy(local(p, 0.45, 2.75 + Math.sin(p.phase * 0.5) * 0.05, 0.05, 0.28, 0.34, 0.28));
    });
    add(limb, 1, 1, () => 0xdddddd, (p, _i, m) => {
      if (p.balloon === undefined) { m.makeScale(0, 0, 0); return; }
      m.copy(local(p, 0.42, 2.42, 0.05, 0.006, 1.42, 0.006, 0, -0.06));
    });
  }

  update(): void {
    for (const p of this.people) p.matrix.compose(p.position, this.q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.heading), this.s.set(1, 1, 1));
    for (const part of this.parts) {
      let index = 0;
      for (const p of this.people) for (let i = 0; i < part.per; i++) {
        part.place(p, i, this.m);
        part.mesh.setMatrixAt(index++, this.m);
      }
      part.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}

type Person = {
  name: string;
  role: string;
  line: string;
  position: THREE.Vector3;
  heading: number;
  scale: number;
  shirt: number;
  trousers: number;
  skin: number;
  hair: number;
  balloon?: number;
  matrix: THREE.Matrix4;
  phase: number;
  stride: number;
  wave: boolean;
  speed: number;
  route: THREE.Vector3[];
  pause: number;
  lane: number;
  walker: boolean;
};

export class Tivoli {
  readonly group = new THREE.Group();
  readonly coaster: Coaster;
  readonly wheel: FerrisWheel;
  readonly carousel: Carousel;
  readonly flyer: StarFlyer;
  readonly drop: DropTower;
  readonly bumper: BumperCars;
  readonly rides: ParkRide[];
  readonly ghost = new GhostHouse();
  readonly ghostEntrance = new THREE.Vector3(98, BASE, 158.9);
  readonly ghostExit = new THREE.Vector3(110, BASE, 158.9);
  readonly stands: Stand[] = [];
  readonly feel = new RideFeel();
  readonly look: RideLook = { yaw: 0, pitch: 0 };
  /** First person on the seat, or the ride's own outside camera. */
  view: "first" | "chase" = "first";
  current: ParkRide | null = null;
  /** Messages for the player (prizes, announcements), drained by the game each frame. */
  readonly messages: string[] = [];
  private readonly bulbs = new Bulbs(9000);
  private readonly boxes: Box[] = [];
  private readonly circles: Circle[] = [];
  private readonly crowd: Crowd;
  private readonly fortune = new THREE.Group();
  private fortuneSpin: { velocity: number; prize: string } | null = null;
  private readonly towerGhost: THREE.Object3D;
  private readonly lights: THREE.PointLight[] = [];
  private readonly glowPools: THREE.Mesh[] = [];
  private night = 0;
  private balloon: THREE.Group | null = null;
  private readonly eye = new THREE.Vector3();
  private readonly seatQ = new THREE.Quaternion();
  private readonly viewQ = new THREE.Quaternion();

  constructor() {
    this.group.name = "Grönveds Tivoli";
    this.coaster = new Coaster(this.bulbs);
    this.wheel = new FerrisWheel();
    this.carousel = new Carousel();
    this.flyer = new StarFlyer(this.bulbs);
    this.drop = new DropTower(this.bulbs);
    this.bumper = new BumperCars();
    this.rides = [this.coaster, this.wheel, this.carousel, this.flyer, this.drop, this.bumper];
    for (const ride of this.rides) this.group.add(ride.group);
    this.buildGround();
    this.buildFences();
    this.buildGate();
    this.buildPromenade();
    this.buildStands();
    this.towerGhost = this.buildGhostHouse();
    this.registerRideFootprints();
    this.crowd = new Crowd(this.makePeople());
    this.group.add(this.crowd.group);
    this.bulbs.finish();
    this.group.add(this.bulbs.mesh);
    for (const [x, z] of [[95, 150], [150, 150]]) {
      const light = new THREE.PointLight(0xffd59a, 0, 46, 1.4);
      light.position.set(x, BASE + 7, z);
      this.lights.push(light);
      this.group.add(light);
    }
    this.crowd.update();
  }

  /** Inside the park walls (visitor area or coaster grounds). */
  contains(x: number, z: number, margin = 0): boolean { return insidePark(x, z, margin); }

  rideById(id: string): Ride | undefined { return this.rides.find(ride => ride.id === id); }

  /** Name of the nearest attraction for the location panel. */
  describe(x: number, z: number): string {
    const places: [string, THREE.Vector3][] = [
      ...this.rides.map(r => [r.name, r.entrance] as [string, THREE.Vector3]),
      ["Spökhuset", this.ghostEntrance], ["Huvudentrén", new THREE.Vector3(PARK.gate.x, BASE, PARK.gate.z)],
      ...this.stands.map(s => [s.name, s.front] as [string, THREE.Vector3]),
    ];
    let best = "Promenaden", distance = 16;
    for (const [name, p] of places) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < distance) { distance = d; best = name; }
    }
    return best;
  }

  blocked(x: number, z: number, radius: number): boolean {
    if (!insidePark(x, z, radius + 6)) return false;
    const fence = 0.15 + radius;
    const alongX = x > PARK.minX - fence && x < PARK.maxX + fence;
    const alongZ = z > PARK.minZ - fence && z < PARK.maxZ + fence;
    // Outer wall with the main gate on the west side.
    if (alongZ && Math.abs(x - PARK.minX) < fence && Math.abs(z - PARK.gate.z) > PARK.gate.half - radius) return true;
    if (alongZ && Math.abs(x - PARK.maxX) < fence) return true;
    if (alongX && (Math.abs(z - PARK.maxZ) < fence || Math.abs(z - PARK.minZ) < fence)) return true;
    // The coaster grounds are fenced off; the station is reached through the queue gate.
    if (alongX && z > PARK.minZ && z < PARK.coasterFence + fence) return true;
    for (const b of this.boxes) if (x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ) return true;
    for (const c of this.circles) if (Math.hypot(x - c.x, z - c.z) < c.r + radius) return true;
    if (this.crowd.group.visible) for (const p of this.crowd.people) if (Math.hypot(x - p.position.x, z - p.position.z) < 0.32 + radius) return true;
    return false;
  }

  solidAt(x: number, y: number, z: number, radius: number): boolean {
    if (!insidePark(x, z, radius + 12) || y > BASE + 82 + radius) return false;
    for (const ride of this.rides) if (ride.solidAt(x, y, z, radius)) return true;
    for (const b of this.boxes) if (y < BASE + b.top + radius && x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ) return true;
    for (const c of this.circles) if (y < BASE + c.top + radius && Math.hypot(x - c.x, z - c.z) < c.r + radius) return true;
    return false;
  }

  /** What E does here, if anything. */
  interaction(position: THREE.Vector3): TivoliAction | null {
    if (!insidePark(position.x, position.z, 3)) return null;
    for (const ride of this.rides) {
      if (Math.hypot(position.x - ride.entrance.x, position.z - ride.entrance.z) < 2.6) return { kind: "ride", ride, label: `Åk ${ride.name} · ${ride.tagline}` };
    }
    if (Math.hypot(position.x - this.ghostEntrance.x, position.z - this.ghostEntrance.z) < 2.4) return { kind: "ghost", label: "Gå in i Spökhuset · om du vågar …" };
    for (const stand of this.stands) {
      if (Math.hypot(position.x - stand.front.x, position.z - stand.front.z) < 2.4) return { kind: "stand", stand, label: stand.label };
    }
    let nearest: Person | null = null, distance = 2.3;
    for (const p of this.crowd.people) {
      const d = Math.hypot(position.x - p.position.x, position.z - p.position.z);
      if (d < distance) { distance = d; nearest = p; }
    }
    return nearest ? { kind: "talk", visitor: nearest, label: `Prata med ${nearest.name}` } : null;
  }

  /** Buys or plays at a stand. Returns the message for the player and how much health it restores. */
  useStand(stand: Stand, playerGroup: THREE.Object3D): { message: string; heal: number } {
    if (stand.kind === "wheel") {
      if (this.fortuneSpin) return { message: "Hjulet snurrar redan … vänta och se var det stannar!", heal: 0 };
      const prizes = ["en jättestor nalle", "en liten grön drake", "en klubba", "en glittrig krona", "en enhörning i plysch", "nitlott – försök igen!"];
      this.fortuneSpin = { velocity: 9 + Math.random() * 4, prize: prizes[Math.floor(Math.random() * prizes.length)] };
      return { message: "Lyckohjulet snurrar … klick, klick, klick …", heal: 0 };
    }
    if (stand.kind === "balloon") {
      this.giveBalloon(playerGroup);
      return { message: "Du fick en röd ballong! Den följer med dig överallt.", heal: 0 };
    }
    const message = stand.messages[Math.floor(Math.random() * stand.messages.length)];
    return { message, heal: stand.heal };
  }

  private giveBalloon(playerGroup: THREE.Object3D): void {
    if (this.balloon) return;
    const balloon = new THREE.Group();
    const skin = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshStandardMaterial({ color: 0xff2f2f, roughness: 0.25, metalness: 0.1 }));
    skin.scale.y = 1.2;
    skin.position.y = 1.45;
    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.08, 6), skin.material);
    knot.position.y = 1.07;
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.1, 4), new THREE.MeshBasicMaterial({ color: 0xeeeeee }));
    string.position.y = 0.53;
    skin.castShadow = true;
    balloon.add(skin, knot, string);
    balloon.position.set(0.34, 1.0, 0.08);
    balloon.name = "ballong";
    playerGroup.add(balloon);
    this.balloon = balloon;
  }

  /** The visitor's own balloon, hidden while seated on rides. */
  setBalloonVisible(visible: boolean): void { if (this.balloon) this.balloon.visible = visible; }

  board(ride: ParkRide): void {
    this.current = ride;
    ride.board();
    this.feel.reset();
    this.look.yaw = 0;
    this.look.pitch = ride.id === "drop" || ride.id === "flyer" ? -0.25 : ride.id === "wheel" ? -0.12 : -0.05;
    this.view = ride.driven ? "chase" : "first";
  }

  /** Steps off; returns where to put the player. */
  leaveRide(): { position: THREE.Vector3; heading: number } | null {
    const ride = this.current;
    if (!ride) return null;
    ride.leave();
    if (ride.firstPerson) ride.firstPerson.visible = false;
    this.current = null;
    return { position: ride.exit.clone(), heading: ride.exitHeading };
  }

  toggleView(): void { this.view = this.view === "first" ? "chase" : "first"; }

  update(dt: number, elapsed: number, daylight: number, player: THREE.Vector3, input: RideInput | null): void {
    this.night = THREE.MathUtils.clamp(1 - daylight * 1.4, 0, 1);
    setFairNight(this.night);
    updateSigns(this.night);
    for (const ride of this.rides) {
      ride.night = this.night;
      ride.update(dt, elapsed, ride === this.current ? input : null);
    }
    this.bulbs.update(elapsed, this.night);
    const near = insidePark(player.x, player.z, 120);
    for (const light of this.lights) light.intensity = near ? this.night * 70 : 0;
    for (const pool of this.glowPools) (pool.material as THREE.MeshBasicMaterial).opacity = this.night * 0.5;
    this.crowd.group.visible = insidePark(player.x, player.z, 220);
    if (this.crowd.group.visible) this.updateCrowd(dt, elapsed, player);
    if (this.fortuneSpin) {
      this.fortune.rotation.z += this.fortuneSpin.velocity * dt;
      this.fortuneSpin.velocity = Math.max(0, this.fortuneSpin.velocity - dt * 2.6);
      if (this.fortuneSpin.velocity === 0) {
        const prize = this.fortuneSpin.prize;
        this.messages.push(prize.startsWith("nitlott") ? "Lyckohjulet stannade på … nitlott! Försök igen." : `Lyckohjulet stannade! Du vann ${prize}!`);
        this.fortuneSpin = null;
      }
    }
    this.towerGhost.position.y = BASE + 12.2 + Math.sin(elapsed * 1.3) * 0.25;
    this.towerGhost.visible = this.night > 0.2 || Math.sin(elapsed * 0.4) > 0.6;
    if (this.balloon) {
      this.balloon.rotation.z = Math.sin(elapsed * 1.7) * 0.12;
      this.balloon.rotation.x = Math.sin(elapsed * 1.3) * 0.1;
    }
  }

  /** First-person or chase camera for the current ride, with the rider's head responding to G-forces. */
  rideCamera(camera: THREE.PerspectiveCamera, dt: number): void {
    const ride = this.current;
    if (!ride) return;
    if (ride.firstPerson) ride.firstPerson.visible = this.view === "first";
    if (this.view === "chase") {
      ride.chase(camera, dt);
      // Keep measuring forces so switching back is smooth.
      ride.eye(this.eye, this.seatQ);
      if (Math.abs(camera.fov - 55) > 0.05) { camera.fov = 55; camera.updateProjectionMatrix(); }
      return;
    }
    ride.eye(this.eye, this.seatQ);
    seatOrientation(this.seatQ, this.look, this.viewQ);
    this.feel.apply(camera, this.eye, this.viewQ, dt, ride.vibration, ride.fovBoost, ride.driven ? 66 : 72);
  }

  /** Fraction of full speed blur and darkened edges (0..1) for the screen overlay. */
  get rideBlur(): number {
    if (!this.current || this.view !== "first") return 0;
    const speed = this.feel.speed;
    return THREE.MathUtils.clamp((speed - 9) / 20, 0, 1) * 0.9 + THREE.MathUtils.clamp((this.feel.g.y - 3) * 0.2, 0, 0.3);
  }

  drawMap(ctx: CanvasRenderingContext2D, large: boolean, scale: number): void {
    ctx.fillStyle = "#3f5a3a";
    ctx.fillRect(PARK.minX, PARK.minZ, PARK.maxX - PARK.minX, PARK.maxZ - PARK.minZ);
    ctx.fillStyle = "#b8ad97";
    ctx.fillRect(PARK.minX, PARK.coasterFence, PARK.maxX - PARK.minX, PARK.maxZ - PARK.coasterFence);
    ctx.fillStyle = "#a45a4a";
    ctx.fillRect(PARK.minX, 145, PARK.maxX - PARK.minX, 10);
    ctx.strokeStyle = "#d23a2a";
    ctx.lineWidth = 1.6 / Math.max(scale, 0.4);
    ctx.beginPath();
    const t = this.coaster.track;
    for (let i = 0; i <= t.count; i += 8) {
      const k = i % t.count;
      if (i === 0) ctx.moveTo(t.position[k * 3], t.position[k * 3 + 2]);
      else ctx.lineTo(t.position[k * 3], t.position[k * 3 + 2]);
    }
    ctx.stroke();
    const dot = (x: number, z: number, r: number, color: string) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, z, r, 0, TAU); ctx.fill(); };
    dot(FerrisWheel.CENTER.x, FerrisWheel.CENTER.z, 7, "#5aa0e8");
    dot(Carousel.CENTER.x, Carousel.CENTER.z, 8, "#e8c24a");
    dot(StarFlyer.CENTER.x, StarFlyer.CENTER.z, 9, "#7f8fe8");
    dot(DropTower.CENTER.x, DropTower.CENTER.z, 6, "#e85a5a");
    ctx.fillStyle = "#5a4a6a";
    ctx.fillRect(88, 160.5, 28, 25.5);
    ctx.fillStyle = "#3d8fb0";
    ctx.fillRect(125, 163, 30, 18);
    if (large) {
      ctx.font = `${10 / scale}px sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff3ce";
      ctx.fillText("GRÖNVEDS TIVOLI", 119, 200);
      ctx.font = `${8 / scale}px sans-serif`;
      for (const [name, x, z] of [["Draken", 120, 84], ["Himlahjulet", 72, 124], ["Karusellen", 70, 182], ["Spökhuset", 102, 174], ["Radiobilar", 140, 173], ["Fritt fall", 176, 186], ["Stjärnflygaren", 172, 122]] as const) {
        ctx.fillText(name, x, z);
      }
    }
  }

  // ---------------------------------------------------------------------------------------

  private box(minX: number, maxX: number, minZ: number, maxZ: number, top: number): void {
    this.boxes.push({ minX, maxX, minZ, maxZ, top });
  }

  private circle(x: number, z: number, r: number, top: number): void {
    this.circles.push({ x, z, r, top });
  }

  private registerRideFootprints(): void {
    this.box(61, 83, 127.5, 136.6, 34);
    this.box(70, 74, 136.6, 137.5, 1);
    for (const x of [69.2, 74.8]) this.circle(x, 136.9, 0.12, 2.9);
    this.circle(Carousel.CENTER.x, Carousel.CENTER.z, 9.3, 9);
    this.circle(StarFlyer.CENTER.x, StarFlyer.CENTER.z, 10.5, 2);
    this.circle(DropTower.CENTER.x, DropTower.CENTER.z, 7.7, 2);
    this.box(125.6, 154.4, 163.6, 180.4, 6);
    this.box(88, 116, 160.4, 186, 16);
  }

  private buildGround(): void {
    const plain = paving("#a89f8c", false), brick = paving("#8a4a3a", true);
    const width = PARK.maxX - PARK.minX, depth = PARK.maxZ - PARK.coasterFence;
    const plaza = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshStandardMaterial({ map: plain, roughness: 0.92 }));
    plain.repeat.set(width / 7, depth / 7);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set((PARK.minX + PARK.maxX) / 2, BASE + 0.03, (PARK.coasterFence + PARK.maxZ) / 2);
    plaza.receiveShadow = true;
    this.group.add(plaza);
    const walk = new THREE.Mesh(new THREE.PlaneGeometry(width, 10), new THREE.MeshStandardMaterial({ map: brick, roughness: 0.85 }));
    brick.repeat.set(width / 6, 10 / 6);
    walk.rotation.x = -Math.PI / 2;
    walk.position.set((PARK.minX + PARK.maxX) / 2, BASE + 0.045, 150);
    walk.receiveShadow = true;
    this.group.add(walk);
    // Approach from the forest trail.
    const path = new THREE.Mesh(new THREE.PlaneGeometry(14, 9), new THREE.MeshStandardMaterial({ map: brick, roughness: 0.85 }));
    path.rotation.x = -Math.PI / 2;
    path.position.set(PARK.minX - 6, BASE + 0.035, PARK.gate.z);
    this.group.add(path);
  }

  private buildFences(): void {
    const b = new Builder();
    const iron = 0x1f2421, gold = 0xd9b44a;
    const run = (x1: number, z1: number, x2: number, z2: number) => {
      const length = Math.hypot(x2 - x1, z2 - z1);
      const steps = Math.max(1, Math.round(length / 2));
      const angle = Math.atan2(z2 - z1, x2 - x1);
      for (let i = 0; i <= steps; i++) {
        const x = x1 + (x2 - x1) * i / steps, z = z1 + (z2 - z1) * i / steps;
        b.box(x, BASE + 0.9, z, 0.1, 1.8, 0.1, iron, "metal");
        b.sphere(x, BASE + 1.86, z, 0.07, gold, "metal");
      }
      for (const y of [0.35, 1.55]) b.box((x1 + x2) / 2, BASE + y, (z1 + z2) / 2, length, 0.06, 0.06, iron, "metal", -angle);
      for (let d = 0.25; d < length; d += 0.25) {
        const x = x1 + Math.cos(angle) * d, z = z1 + Math.sin(angle) * d;
        b.box(x, BASE + 0.95, z, 0.025, 1.2, 0.025, iron, "metal");
      }
    };
    const g = PARK.gate;
    run(PARK.minX, PARK.minZ, PARK.minX, g.z - g.half);
    run(PARK.minX, g.z + g.half, PARK.minX, PARK.maxZ);
    run(PARK.minX, PARK.maxZ, PARK.maxX, PARK.maxZ);
    run(PARK.maxX, PARK.maxZ, PARK.maxX, PARK.minZ);
    run(PARK.maxX, PARK.minZ, PARK.minX, PARK.minZ);
    run(PARK.minX, PARK.coasterFence, 138.4, PARK.coasterFence);
    run(141.6, PARK.coasterFence, PARK.maxX, PARK.coasterFence);
    // Hedges inside the outer wall soften the edge.
    for (const [x1, z1, x2, z2] of [[47, 120, 47, g.z - g.half - 0.8], [47, g.z + g.half + 0.8, 47, 189], [48, 189, 191, 189], [191, 189, 191, 120]] as const) {
      const length = Math.hypot(x2 - x1, z2 - z1);
      b.box((x1 + x2) / 2, BASE + 0.55, (z1 + z2) / 2, x1 === x2 ? 1 : length, 1.1, x1 === x2 ? length : 1, 0x3f6b35, "rough");
    }
    this.group.add(b.build("tivoli-staket"));
  }

  private buildGate(): void {
    const b = new Builder();
    const g = PARK.gate;
    const red = 0xb8232f, cream = 0xf6ecd2, gold = 0xd9b44a;
    for (const side of [-1, 1]) {
      const z = g.z + side * (g.half + 1);
      for (let k = 0; k < 6; k++) b.box(g.x, BASE + 0.9 + k * 1.6, z, 2, 1.6, 2, k % 2 ? red : cream, "paint");
      b.box(g.x, BASE + 9.8, z, 2.4, 0.3, 2.4, gold, "metal");
      b.sphere(g.x, BASE + 10.9, z, 1.1, red, "paint", 1.3);
      b.add(new THREE.ConeGeometry(0.35, 1.4, 8), gold, "metal", new THREE.Matrix4().makeTranslation(g.x, BASE + 12.6, z));
      b.cylinder(g.x, BASE + 14.2, z, 0.04, 2.2, 0x444444, "metal");
      b.add(new THREE.PlaneGeometry(1.2, 0.7), side > 0 ? 0x3f8fd8 : 0xf2c14e, "cloth", new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(g.x, BASE + 14.9, z + 0.62));
      // Ticket booths beside the towers.
      b.box(g.x - 3.2, BASE + 1.3, z + side * 3.4, 2.4, 2.6, 2.4, 0x2f6b4f, "paint");
      b.box(g.x - 3.2, BASE + 2.8, z + side * 3.4, 2.8, 0.3, 2.8, red, "paint");
      b.box(g.x - 4.42, BASE + 1.6, z + side * 3.4, 0.05, 0.9, 1.4, 0xaee0f0, "glass");
      this.box(g.x - 4.4, g.x - 2, z + side * 3.4 - 1.2, z + side * 3.4 + 1.2, 3);
      this.box(g.x - 1.1, g.x + 1.1, z - 1.1, z + 1.1, 12);
    }
    // The arch with a big double-sided sign.
    b.box(g.x, BASE + 8.6, g.z, 1.4, 2.4, g.half * 2 + 2.4, red, "paint");
    b.box(g.x, BASE + 7.3, g.z, 1.6, 0.25, g.half * 2 + 2.6, gold, "metal");
    this.group.add(b.build("tivoli-entré"));
    const texture = signTexture(["GRÖNVEDS TIVOLI", "VÄLKOMMEN · ÖPPET ALLA DAGAR"], { width: 1024, height: 256, background: "#b8232f", ink: "#ffe08a" });
    for (const side of [-1, 1]) {
      const sign = signMesh(texture, 9, 2.25);
      sign.position.set(g.x + side * 0.75, BASE + 8.6, g.z);
      sign.rotation.y = side * -Math.PI / 2;
      this.group.add(sign);
    }
    for (const side of [-1, 1]) {
      const points: THREE.Vector3[] = [];
      for (let k = 0; k <= 30; k++) {
        const t = k / 30;
        points.push(new THREE.Vector3(g.x + side * 0.75, BASE + 9.95 + Math.sin(t * Math.PI) * 1.2, g.z - g.half - 1 + t * (g.half * 2 + 2)));
      }
      this.bulbs.line(points, 0.4, [1, 0, 2]);
      this.bulbs.line([new THREE.Vector3(g.x + side * 0.75, BASE + 7.35, g.z - g.half - 1), new THREE.Vector3(g.x + side * 0.75, BASE + 7.35, g.z + g.half + 1)], 0.35, [0, 1]);
      for (const tower of [-1, 1]) {
        const z = g.z + tower * (g.half + 1);
        this.bulbs.line([new THREE.Vector3(g.x + side * 1.05, BASE + 0.5, z), new THREE.Vector3(g.x + side * 1.05, BASE + 9.6, z)], 0.45, [1, 2]);
      }
    }
  }

  private buildPromenade(): void {
    const b = new Builder();
    const iron = 0x22302a, gold = 0xd9b44a;
    const postsNorth: THREE.Vector3[] = [], postsSouth: THREE.Vector3[] = [];
    // Lamp posts step aside from ride gates, doors and stall counters.
    const fronts = {
      north: [72, 140, 172, 97, 106.5, 116, 125.5, 151.5],
      south: [70, 98, 110, 140, 176, 84, 120.5, 161.5],
    };
    const clear = (x: number, list: number[]) => {
      for (let d = 0; d <= 6; d += 0.5) for (const sign of [1, -1]) if (list.every(f => Math.abs(x + sign * d - f) >= 2.4)) return x + sign * d;
      return x;
    };
    for (let base = 54; base <= 188; base += 11) {
      for (const [z, list, side] of [[144.5, postsNorth, fronts.north], [155.5, postsSouth, fronts.south]] as const) {
        const x = clear(base, side);
        b.cylinder(x, BASE + 2.1, z, 0.09, 4.2, iron, "metal");
        b.cylinder(x, BASE + 0.15, z, 0.22, 0.3, iron, "metal");
        b.sphere(x, BASE + 4.45, z, 0.28, 0xfff1c4, "glow");
        b.cylinder(x, BASE + 4.15, z, 0.2, 0.08, gold, "metal");
        this.circle(x, z, 0.25, 4.6);
        list.push(new THREE.Vector3(x, BASE + 4.2, z));
        const pool = new THREE.Mesh(new THREE.CircleGeometry(3.2, 20), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffd59a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(x, BASE + 0.06, z);
        this.glowPools.push(pool);
        this.group.add(pool);
      }
    }
    // Sagging strings of lights along both sides and festoons across the promenade.
    const sag = (a: THREE.Vector3, c: THREE.Vector3, drop: number) => Array.from({ length: 13 }, (_, k) => {
      const t = k / 12;
      return new THREE.Vector3().lerpVectors(a, c, t).add(new THREE.Vector3(0, -Math.sin(t * Math.PI) * drop, 0));
    });
    for (const list of [postsNorth, postsSouth]) for (let i = 1; i < list.length; i++) {
      const points = sag(list[i - 1], list[i], 0.8);
      this.bulbs.line(points, 0.9, [0, 1, 2, 3, 4], false);
      for (let k = 1; k < points.length; k++) b.beam(points[k - 1], points[k], 0.012, 0x1a1a1a, "rough", 4);
    }
    for (let i = 0; i < postsNorth.length; i += 2) {
      const festoon = sag(postsNorth[i], postsSouth[i], 1.2);
      this.bulbs.line(festoon, 0.8, [1, 0, 5], false);
      for (let k = 1; k < festoon.length; k++) b.beam(festoon[k - 1], festoon[k], 0.012, 0x1a1a1a, "rough", 4);
      // Bunting flags.
      const points = sag(postsNorth[i].clone().add(new THREE.Vector3(0, -0.2, 0)), postsSouth[i].clone().add(new THREE.Vector3(0, -0.2, 0)), 1.4);
      for (let k = 1; k < points.length - 1; k++) {
        const flag = new THREE.BufferGeometry();
        flag.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.15, 0, 0, 0.15, 0, -0.34, 0], 3));
        flag.computeVertexNormals();
        b.add(flag, [0xe23b3b, 0xf4d03f, 0x3f8fd8, 0x4cb860, 0xe85aa8][k % 5], "cloth", new THREE.Matrix4().makeTranslation(points[k].x + 0.02, points[k].y, points[k].z));
      }
    }
    // Benches, bins and flower beds between the lamps.
    // Keep benches and bins clear of ride gates and stall counters so nobody gets wedged in a corner.
    const northStalls = [97, 106.5, 116, 125.5, 151.5], southStalls = [84, 120.5, 161.5];
    for (let x = 59.5; x < 186; x += 22) {
      for (const [z, face] of [[143.9, 0], [156.1, Math.PI]] as const) {
        if (Math.abs(x - 140) < 4 || Math.abs(x - 172) < 3 || (z > 150 && Math.abs(x - 70) < 4)) continue;
        if ((z < 150 ? northStalls : southStalls).some(stall => Math.abs(stall - x) < 5.5 || Math.abs(stall - (x + 2.2)) < 3.4)) continue;
        if (z > 150 && x > 86 && x < 118) continue;
        const dir = face ? -1 : 1;
        b.box(x, BASE + 0.45, z, 1.8, 0.08, 0.5, 0x8a5a3a, "wood", 0);
        b.box(x, BASE + 0.8, z - dir * 0.24, 1.8, 0.5, 0.06, 0x8a5a3a, "wood", 0);
        for (const dx of [-0.75, 0.75]) b.box(x + dx, BASE + 0.22, z, 0.08, 0.44, 0.5, iron, "metal");
        this.box(x - 0.95, x + 0.95, z - 0.3, z + 0.3, 1);
        b.cylinder(x + 2.2, BASE + 0.45, z, 0.28, 0.9, 0x2f5b44, "paint");
        this.circle(x + 2.2, z, 0.3, 1);
      }
    }
    for (const [x, z, w, d] of [[52, 140.5, 6, 4], [52, 159.5, 6, 4], [186, 140.5, 6, 4], [186, 159.5, 6, 4]] as const) {
      b.box(x, BASE + 0.25, z, w, 0.5, d, 0x6b5a4a, "rough");
      for (let i = 0; i < 18; i++) b.sphere(x - w / 2 + 0.4 + (i * 37 % 10) / 10 * (w - 0.8), BASE + 0.6, z - d / 2 + 0.4 + (i * 53 % 10) / 10 * (d - 0.8), 0.22, [0xe23b3b, 0xf4d03f, 0xe85aa8, 0xffffff, 0x9a5bc1][i % 5], "cloth", 0.7);
      b.sphere(x, BASE + 3.2, z, 1.9, 0x4f7f3f, "rough", 0.9);
      b.cylinder(x, BASE + 1.3, z, 0.18, 2.2, 0x5a4030, "wood");
      this.box(x - w / 2, x + w / 2, z - d / 2, z + d / 2, 5);
    }
    this.group.add(b.build("tivoli-promenad"));
  }

  private buildStands(): void {
    const specs: { id: string; name: string; kind: StandKind; x: number; north: boolean; color: number; label: string; heal: number; messages: string[]; vendor: string }[] = [
      { id: "sockervadd", name: "Sockervadd", kind: "food", x: 97, north: true, color: 0xff8fc8, label: "Köp sockervadd", heal: 15, vendor: "Lisa", messages: ["Mmm! Rosa sockervadd som smälter på tungan.", "Sockervadden är större än ditt huvud! Mums."] },
      { id: "popcorn", name: "Popcorn", kind: "food", x: 106.5, north: true, color: 0xf2c14e, label: "Köp popcorn", heal: 10, vendor: "Kalle", messages: ["Nypoppade, varma popcorn med salt. Knaster, knaster!"] },
      { id: "lyckohjulet", name: "Lyckohjulet", kind: "wheel", x: 116, north: true, color: 0x3f8fd8, label: "Snurra Lyckohjulet · Vinn en nalle!", heal: 0, vendor: "Doris", messages: [] },
      { id: "korv", name: "Korv med bröd", kind: "food", x: 125.5, north: true, color: 0xd94f45, label: "Köp korv med bröd", heal: 25, vendor: "Bosse", messages: ["Grillad korv med senap och ketchup. Precis vad du behövde!"] },
      { id: "glass", name: "Glasskiosken", kind: "food", x: 151.5, north: true, color: 0x7ad7c4, label: "Köp en glass", heal: 15, vendor: "Ingrid", messages: ["En jordgubbsglass med strössel. Den kyler skönt!", "Två kulor choklad i strut. Snabbt, innan den smälter!"] },
      { id: "ballonger", name: "Ballonger", kind: "balloon", x: 84, north: false, color: 0xffffff, label: "Ta en ballong", heal: 0, vendor: "Gösta", messages: [] },
      { id: "kasta", name: "Kasta boll", kind: "throw", x: 120.5, north: false, color: 0x9a5bc1, label: "Kasta boll på burkarna", heal: 0, vendor: "Ronja", messages: ["Pang! Alla burkar ramlade. Du vann en liten drake i plysch!", "Två av tre burkar … så nära! Försök igen.", "Rakt i mitten! Du vann en glittrig krona."] },
      { id: "godis", name: "Godisbutiken", kind: "food", x: 161.5, north: false, color: 0xe85aa8, label: "Köp godis", heal: 10, vendor: "Majken", messages: ["En påse med polkagrisar och lakritsbåtar. Sött!"] },
    ];
    const b = new Builder();
    for (const spec of specs) {
      const z = spec.north ? 141.4 : 158.6;
      const dir = spec.north ? 1 : -1;
      const front = new THREE.Vector3(spec.x, BASE, z + dir * 2.7);
      this.stands.push({ id: spec.id, name: spec.name, kind: spec.kind, front, label: spec.label, heal: spec.heal, messages: spec.messages, vendor: spec.vendor });
      if (spec.kind === "balloon") {
        // An open cart with a bunch of balloons.
        b.box(spec.x, BASE + 0.6, z, 1.6, 0.8, 1, 0xf6ecd2, "paint");
        for (const dx of [-0.6, 0.6]) b.cylinder(spec.x + dx, BASE + 0.25, z + 0.5 * dir, 0.25, 0.08, 0x333333, "metal", 0, 0, Math.PI / 2);
        for (let k = 0; k < 14; k++) {
          const a = k * 2.4, r = 0.3 + (k % 3) * 0.25;
          const top = new THREE.Vector3(spec.x + Math.cos(a) * r, BASE + 2.8 + (k % 4) * 0.3, z + Math.sin(a) * r);
          b.beam(new THREE.Vector3(spec.x, BASE + 1.1, z), top, 0.006, 0xdddddd, "rough", 4);
          b.sphere(top.x, top.y + 0.3, top.z, 0.26, BALLOONS[k % BALLOONS.length], "paint", 1.2);
        }
        this.box(spec.x - 0.9, spec.x + 0.9, z - 0.6, z + 0.6, 4);
        continue;
      }
      // Booth with counter, striped awning and a lit sign.
      b.box(spec.x, BASE + 1.4, z - dir * 0.3, 4.4, 2.8, 2.6, 0xf6ecd2, "paint");
      b.box(spec.x, BASE + 0.55, z + dir * 1.15, 4.6, 1.1, 0.5, spec.color, "paint");
      b.box(spec.x, BASE + 1.13, z + dir * 1.15, 4.7, 0.06, 0.6, 0x8a5a3a, "wood");
      b.box(spec.x, BASE + 1.75, z + dir * 0.96, 4.2, 1.2, 0.04, 0x1a1a1a, "rough");
      for (let k = 0; k < 8; k++) {
        b.box(spec.x - 2.2 + 0.275 + k * 0.55, BASE + 3.05, z + dir * 1.15, 0.55, 0.06, 1.6, k % 2 ? spec.color : 0xffffff, "cloth", 0, dir * 0.35);
        b.sphere(spec.x - 2.2 + 0.275 + k * 0.55, BASE + 2.72, z + dir * 1.92, 0.2, k % 2 ? spec.color : 0xffffff, "cloth", 0.6);
      }
      for (const dx of [-2.15, 2.15]) b.box(spec.x + dx, BASE + 1.5, z + dir * 1.15, 0.12, 3, 0.12, 0xd9b44a, "metal");
      b.box(spec.x, BASE + 3.4, z - dir * 0.3, 4.6, 0.25, 2.8, spec.color, "paint");
      this.box(spec.x - 2.35, spec.x + 2.35, Math.min(z - dir * 1.6, z + dir * 1.45), Math.max(z - dir * 1.6, z + dir * 1.45), 4.2);
      const sign = signMesh(signTexture([spec.name.toUpperCase()], { width: 512, height: 128, background: "#2b1d1a", ink: "#ffe08a" }), 3.6, 0.9);
      sign.position.set(spec.x, BASE + 4.05, z + dir * 1.0);
      sign.rotation.y = spec.north ? 0 : Math.PI;
      this.group.add(sign);
      this.bulbs.line([new THREE.Vector3(spec.x - 2.2, BASE + 3.3, z + dir * 1.95), new THREE.Vector3(spec.x + 2.2, BASE + 3.3, z + dir * 1.95)], 0.36, [1, 0], true);
      // Merchandise on the counter.
      if (spec.id === "sockervadd") for (let k = 0; k < 5; k++) { b.cylinder(spec.x - 1.4 + k * 0.7, BASE + 1.32, z + dir * 1.15, 0.015, 0.35, 0xf6ecd2, "paint"); b.sphere(spec.x - 1.4 + k * 0.7, BASE + 1.6, z + dir * 1.15, 0.2, 0xffa8d8, "cloth"); }
      if (spec.id === "popcorn") for (let k = 0; k < 6; k++) { b.cylinder(spec.x - 1.5 + k * 0.6, BASE + 1.3, z + dir * 1.15, 0.12, 0.3, k % 2 ? 0xd94f45 : 0xffffff, "paint"); b.sphere(spec.x - 1.5 + k * 0.6, BASE + 1.48, z + dir * 1.15, 0.12, 0xfff3c4, "rough"); }
      if (spec.id === "glass") for (let k = 0; k < 6; k++) b.sphere(spec.x - 1.5 + k * 0.6, BASE + 1.25, z + dir * 1.15, 0.12, [0xffb3c6, 0x8a5a3a, 0xfff3c4, 0x9be3a5][k % 4], "rough");
      if (spec.id === "kasta") for (let row = 0; row < 3; row++) for (let k = 0; k <= row; k++) b.cylinder(spec.x - 0.5 * row / 2 + k * 0.5 - 0.25 * (2 - row) + 0.25, BASE + 1.3 + (2 - row) * 0.25, z - dir * 0.6, 0.1, 0.24, 0xc8ccd0, "metal");
      if (spec.id === "kasta" || spec.id === "lyckohjulet") for (let k = 0; k < 6; k++) b.sphere(spec.x - 1.8 + k * 0.72, BASE + 2.4, z - dir * 1.5, 0.22, [0x8a5a3a, 0xff8fc8, 0x3f8fd8, 0x4cb860][k % 4], "cloth");
      if (spec.id === "lyckohjulet") {
        const wheel = new Builder();
        for (let k = 0; k < 12; k++) wheel.add(new THREE.CircleGeometry(0.95, 4, k / 12 * TAU, TAU / 12), [0xe23b3b, 0xf4d03f, 0x3f8fd8, 0x4cb860][k % 4], "paint");
        wheel.cylinder(0, 0, -0.02, 1.0, 0.04, 0xd9b44a, "metal", Math.PI / 2);
        wheel.sphere(0, 0, 0.05, 0.1, 0xd9b44a, "metal");
        this.fortune.add(wheel.build("lyckohjul"));
        this.fortune.position.set(spec.x, BASE + 1.9, z + dir * 0.97);
        if (!spec.north) this.fortune.rotation.y = Math.PI;
        this.group.add(this.fortune);
        b.add(new THREE.ConeGeometry(0.1, 0.25, 3), 0xffffff, "paint", new THREE.Matrix4().makeRotationZ(Math.PI).setPosition(spec.x, BASE + 2.95, z + dir * 1.0));
      }
    }
    this.group.add(b.build("tivoli-stånd"));
  }

  private buildGhostHouse(): THREE.Object3D {
    const b = new Builder();
    const siding = 0x4a3f55, trim = 0x2a2230, roof = 0x23202a, glow = 0x9dff8a;
    const x0 = 88, x1 = 116, z0 = 160.5, z1 = 186;
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    b.box(cx, BASE + 5, cz, x1 - x0, 10, z1 - z0, siding, "wood");
    for (let y = 0.6; y < 10; y += 0.6) b.box(cx, BASE + y, z0 - 0.02, x1 - x0, 0.05, 0.06, trim, "wood");
    // Steep roof with dormers.
    const roofShape = new THREE.Shape([new THREE.Vector2(-(x1 - x0) / 2 - 0.6, 0), new THREE.Vector2((x1 - x0) / 2 + 0.6, 0), new THREE.Vector2(0, 7)]);
    const roofGeometry = new THREE.ExtrudeGeometry(roofShape, { depth: z1 - z0 + 1.2, bevelEnabled: false });
    b.add(roofGeometry, roof, "rough", new THREE.Matrix4().makeTranslation(cx, BASE + 10, z0 - 0.6));
    for (const dx of [-7, 0, 7]) {
      b.box(cx + dx, BASE + 11.6, z0 + 2.4, 2.4, 2.6, 2.4, siding, "wood");
      b.add(new THREE.ConeGeometry(1.9, 1.6, 4), roof, "rough", new THREE.Matrix4().makeRotationY(Math.PI / 4).setPosition(cx + dx, BASE + 13.7, z0 + 2.4));
      b.box(cx + dx, BASE + 11.6, z0 + 1.18, 1.1, 1.4, 0.05, glow, "glow");
    }
    // Round tower at the corner with a pointed roof.
    const tower = new THREE.Vector3(x1 - 2, 0, z0 + 2.5);
    b.cylinder(tower.x, BASE + 8, tower.z, 2.8, 16, siding, "wood");
    b.add(new THREE.ConeGeometry(3.4, 7, 12), roof, "rough", new THREE.Matrix4().makeTranslation(tower.x, BASE + 19.5, tower.z));
    b.box(tower.x, BASE + 12.2, tower.z - 2.78, 1.4, 2, 0.05, 0xfff2a0, "glow");
    // Windows: boarded up and glowing faintly green.
    for (const wx of [91, 95, 103.5, 108, 113]) for (const wy of [3.4, 7.2]) {
      if (wy < 5 && (Math.abs(wx - 98) < 3 || Math.abs(wx - 110) < 3)) continue;
      b.box(wx, BASE + wy, z0 - 0.04, 1.3, 1.8, 0.05, glow, "glow");
      b.box(wx, BASE + wy, z0 - 0.1, 1.6, 0.2, 0.06, 0x3b2a20, "wood", 0, 0, 0.4);
      b.box(wx, BASE + wy - 0.5, z0 - 0.11, 1.6, 0.18, 0.06, 0x3b2a20, "wood", 0, 0, -0.25);
      b.box(wx - 1, BASE + wy, z0 - 0.1, 0.3, 2, 0.06, trim, "wood", 0, 0, 0.12);
    }
    // Low porch with columns and two doors.
    b.box(cx - 2, BASE + 0.06, z0 - 1.6, 22, 0.12, 3.2, 0x3b2a20, "wood");
    b.box(cx - 2, BASE + 4.1, z0 - 1.7, 22.4, 0.25, 3.5, roof, "rough");
    for (const px of [89.2, 94, 102.4, 106, 111]) {
      b.cylinder(px, BASE + 2.05, z0 - 3, 0.16, 4, 0xe6dccb, "paint");
      this.circle(px, z0 - 3, 0.18, 4);
    }
    for (const dx of [98, 110]) {
      b.box(dx, BASE + 1.6, z0 - 0.05, 1.8, 2.7, 0.12, 0x2a1810, "wood");
      b.box(dx, BASE + 3.05, z0 - 0.08, 2.1, 0.2, 0.15, trim, "wood");
      b.sphere(dx + 0.55, BASE + 1.5, z0 - 0.15, 0.06, 0xd9b44a, "metal");
    }
    b.box(110, BASE + 3.5, z0 - 0.2, 1.4, 0.3, 0.05, 0x2bd96b, "glow");
    // Front yard: spiky fence, tombstones and a dead tree.
    for (let px = 86.5; px <= 117.5; px += 0.5) {
      if (Math.abs(px - 98) < 1.4 || Math.abs(px - 110) < 1.4) continue;
      b.box(px, BASE + 0.6, 156.8, 0.05, 1.2, 0.05, 0x111111, "metal");
      b.add(new THREE.ConeGeometry(0.05, 0.16, 4), 0x111111, "metal", new THREE.Matrix4().makeTranslation(px, BASE + 1.28, 156.8));
    }
    b.box(102, BASE + 1.0, 156.8, 31, 0.05, 0.05, 0x111111, "metal");
    for (const [from, to] of [[86.5, 96.6], [99.4, 108.6], [111.4, 117.5]]) this.box(from, to, 156.65, 156.95, 1.3);
    for (const [tx, tz, tilt] of [[91, 158.6, 0.15], [93.5, 158.2, -0.1], [104, 158.5, 0.2], [106, 158.1, -0.15], [114.5, 158.6, 0.1]] as const) {
      b.box(tx, BASE + 0.5, tz, 0.7, 1, 0.16, 0x7a7e84, "rough", 0, 0, tilt);
      this.circle(tx, tz, 0.4, 1.3);
      b.cylinder(tx, BASE + 1.0, tz, 0.35, 0.16, 0x7a7e84, "rough", Math.PI / 2, 0, tilt);
    }
    this.circle(86.8, 158.4, 0.35, 6);
    const trunk = [new THREE.Vector3(86.8, BASE, 158.4), new THREE.Vector3(86.6, BASE + 3, 158.3), new THREE.Vector3(87.2, BASE + 5.2, 158.6)];
    b.beam(trunk[0], trunk[1], 0.25, 0x2a2018, "wood");
    b.beam(trunk[1], trunk[2], 0.16, 0x2a2018, "wood");
    for (const [dx, dy, dz] of [[-1.6, 1.4, 0.3], [1.4, 1.8, -0.4], [0.4, 2.2, 0.8]] as const) b.beam(trunk[1], trunk[1].clone().add(new THREE.Vector3(dx, dy, dz)), 0.08, 0x2a2018, "wood");
    this.group.add(b.build("spökhuset-fasad"));
    const sign = signMesh(signTexture(["SPÖKHUSET", "OM DU VÅGAR …"], { width: 1024, height: 256, background: "#0d0a10", ink: "#9dff8a", outline: "#1b3a12", border: "#6b5f8f", font: '"Chiller", "Papyrus", "Trebuchet MS", serif' }), 9, 2.25);
    sign.position.set(cx - 2, BASE + 5.2, z0 - 3.5);
    this.group.add(sign);
    for (const dx of [-4.6, 4.6]) {
      const post = new Builder().box(cx - 2 + dx, BASE + 2.2, z0 - 3.55, 0.12, 4.4, 0.12, 0x111111, "metal").build("spökskylt-stolpe");
      this.group.add(post);
    }
    // A ghost drifts behind the tower window.
    const ghost = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 10), new THREE.MeshBasicMaterial({ color: 0xf4f6ff, transparent: true, opacity: 0.85 }));
    ghost.scale.set(1, 1.5, 0.3);
    ghost.position.set(tower.x, BASE + 12.2, tower.z - 2.68);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.1, 0.05), new THREE.MeshBasicMaterial({ color: 0x111111 }));
    eyes.position.set(0, 0.2, -0.95);
    eyes.scale.set(1, 0.7, 1);
    ghost.add(eyes);
    this.group.add(ghost);
    return ghost;
  }

  private makePeople(): Person[] {
    const people: Person[] = [];
    let seed = 7;
    const random = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
    const person = (x: number, z: number, heading: number, role: string, walker: boolean, child = false): Person => ({
      name: pick(NAMES), role, line: pick(LINES), position: new THREE.Vector3(x, BASE, z), heading,
      scale: child ? 0.68 + random() * 0.12 : 0.94 + random() * 0.12, shirt: pick(SHIRTS), trousers: pick(TROUSERS), skin: pick(SKINS), hair: pick(HAIRS),
      balloon: child && random() < 0.5 ? pick(BALLOONS) : undefined, matrix: new THREE.Matrix4(), phase: random() * TAU, stride: 0, wave: false,
      speed: child ? 1.5 + random() * 0.4 : 1.15 + random() * 0.35, route: [], pause: random() * 3, lane: random() < 0.5 ? 147.6 : 152.4, walker,
    });
    for (let i = 0; i < 30; i++) {
      const child = i % 3 === 0;
      people.push(person(56 + random() * 128, 147 + random() * 6, random() * TAU, child ? "Tivolibesökare · barn" : "Tivolibesökare", true, child));
    }
    // Vendors behind their counters.
    for (const stand of this.stands) {
      const north = stand.front.z < 150;
      const p = person(stand.front.x + (stand.kind === "balloon" ? -1.4 : 0), stand.front.z + (north ? -2.3 : 2.3) + (stand.kind === "balloon" ? (north ? 1.2 : -1.2) : 0), north ? 0 : Math.PI, `Säljare · ${stand.name}`, false);
      p.name = stand.vendor;
      p.line = `Välkommen till ${stand.name}! Tryck E vid disken.`;
      p.shirt = 0xf6ecd2;
      people.push(p);
    }
    // Ride hosts and short queues.
    for (const ride of this.rides) {
      const host = person(ride.entrance.x + 1.6, ride.entrance.z, 0, `Åkvärd · ${ride.name}`, false);
      host.shirt = 0x2f6b4f;
      host.line = `Välkommen till ${ride.name}! Ställ dig vid ingången och tryck E för att åka.`;
      host.heading = host.position.z < 150 ? 0 : Math.PI;
      people.push(host);
    }
    for (let k = 0; k < 4; k++) {
      const q = person(136.8 - k * 0.9, 121.6 + k * 0.6, Math.PI * 0.85, "Köar till Draken", false, k === 2);
      q.line = "Kön till Draken är lång, men det är värt det!";
      people.push(q);
    }
    for (let k = 0; k < 3; k++) people.push(person(179.5 + k * 0.8, 163.6 - k * 0.4, Math.PI, "Köar till Fritt fall", false, k === 1));
    for (const p of people) if (!p.walker && random() < 0.25 && !p.role.startsWith("Säljare") && !p.role.startsWith("Åkvärd")) p.wave = true;
    return people;
  }

  private updateCrowd(dt: number, elapsed: number, player: THREE.Vector3): void {
    const destinations = [
      ...this.rides.map(r => r.entrance), this.ghostEntrance, ...this.stands.map(s => s.front),
      new THREE.Vector3(55, BASE, 150), new THREE.Vector3(186, BASE, 150),
    ];
    for (const p of this.crowd.people) {
      if (!p.walker) {
        p.stride = 0;
        p.phase += dt * 2;
        if (Math.hypot(player.x - p.position.x, player.z - p.position.z) < 6) {
          const want = Math.atan2(player.x - p.position.x, player.z - p.position.z);
          p.heading += Math.atan2(Math.sin(want - p.heading), Math.cos(want - p.heading)) * Math.min(1, dt * 3);
        }
        continue;
      }
      if (p.pause > 0) {
        p.pause -= dt;
        p.stride = THREE.MathUtils.damp(p.stride, 0, 8, dt);
        p.phase += dt * 2;
        if (p.pause <= 0 && p.route.length === 0) {
          const target = destinations[Math.floor(Math.random() * destinations.length)];
          const lane = p.lane;
          const approach = target.z < 150 ? Math.max(target.z + 1.2, 144.8) : Math.min(target.z - 1.2, 155.2);
          p.route = [new THREE.Vector3(p.position.x, BASE, lane), new THREE.Vector3(target.x + (Math.random() - 0.5) * 2, BASE, lane),
            new THREE.Vector3(target.x + (Math.random() - 0.5) * 2, BASE, approach)];
        }
        continue;
      }
      const next = p.route[0];
      if (!next) { p.pause = 2 + Math.random() * 5; continue; }
      const dx = next.x - p.position.x, dz = next.z - p.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance < 0.3) {
        p.route.shift();
        if (!p.route.length) p.pause = 2.5 + Math.random() * 6;
        continue;
      }
      const want = Math.atan2(dx, dz);
      p.heading += Math.atan2(Math.sin(want - p.heading), Math.cos(want - p.heading)) * Math.min(1, dt * 5);
      // Polite: stop for the player instead of walking through them.
      const ahead = new THREE.Vector3(Math.sin(p.heading), 0, Math.cos(p.heading));
      const toPlayer = new THREE.Vector3(player.x - p.position.x, 0, player.z - p.position.z);
      const blocked = toPlayer.length() < 1.3 && toPlayer.dot(ahead) > 0;
      const speed = blocked ? 0 : p.speed;
      p.stride = THREE.MathUtils.damp(p.stride, speed > 0 ? 1 : 0, 6, dt);
      p.position.x += Math.sin(p.heading) * speed * dt * Math.max(0, Math.cos(want - p.heading));
      p.position.z += Math.cos(p.heading) * speed * dt * Math.max(0, Math.cos(want - p.heading));
      p.phase += dt * speed * 4.2;
    }
    void elapsed;
    this.crowd.update();
  }
}

let glow: THREE.CanvasTexture | null = null;
function glowTexture(): THREE.CanvasTexture {
  if (glow) return glow;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glow = new THREE.CanvasTexture(canvas);
  return glow;
}
