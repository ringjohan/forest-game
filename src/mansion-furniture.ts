import * as THREE from "three";
import { compose, random } from "./mansion-kit";
import type { Builder, Mat } from "./mansion-kit";
import type { VillaContext } from "./mansion";

/**
 * Furniture for Villa Granås, drawn at real sizes in a local frame: x across, z towards the front
 * (the side a person sits or stands on), y up from the floor. Callers position pieces with b.at().
 */

type Tint = THREE.ColorRepresentation;

/** Upholstered sofa with a recessed plinth, cushions and scatter pillows. */
export function sofa(b: Builder, x: number, y: number, z: number, ry: number, o: {
  w?: number; d?: number; fabric?: Mat; tint?: Tint; pillows?: Tint[]; legs?: Mat; chaise?: -1 | 1; seats?: number; back?: number;
} = {}): void {
  const w = o.w ?? 2.6, d = o.d ?? 1.0, fabric = o.fabric ?? "fabric", tint = o.tint ?? 0xd9d3c8;
  const seats = o.seats ?? Math.max(2, Math.round(w / 0.95)), backH = o.back ?? 0.78;
  b.at(x, y, z, ry, () => {
    const arm = 0.2;
    // Low recessed plinth gives the sofa a floating shadow line.
    b.span(o.legs ?? "blackMetal", -w / 2 + 0.08, 0, -d / 2 + 0.08, w / 2 - 0.08, 0.06, d / 2 - 0.1, { tint: 0x5a544c });
    b.rbox(fabric, 0, 0.21, 0, w, 0.3, d, 0.04, { tint });
    // Back and arms.
    b.rbox(fabric, 0, (0.36 + backH) / 2, -d / 2 + 0.11, w, backH - 0.36 + 0.02, 0.22, 0.06, { tint });
    for (const s of [-1, 1]) b.rbox(fabric, s * (w / 2 - arm / 2), 0.43, 0.02, arm, 0.36, d - 0.04, 0.06, { tint });
    // Seat cushions.
    const inner = w - arm * 2, cw = inner / seats;
    for (let i = 0; i < seats; i++) {
      const cx = -inner / 2 + cw * (i + 0.5);
      b.rbox(fabric, cx, 0.42, 0.06, cw - 0.012, 0.15, d - 0.24, 0.06, { tint });
      b.rbox(fabric, cx, 0.66, -d / 2 + 0.3, cw - 0.02, 0.42, 0.2, 0.08, { tint, rx: -0.14 });
    }
    if (o.chaise) {
      const cx = o.chaise * (w / 2 - 0.45);
      b.rbox(fabric, cx, 0.21, d / 2 + 0.38, 0.9, 0.3, 0.76, 0.04, { tint });
      b.rbox(fabric, cx, 0.42, d / 2 + 0.36, 0.86, 0.15, 0.78, 0.06, { tint });
    }
    // Pillows lean into the back corners.
    (o.pillows ?? [0x6f7c74, 0xc8b79a]).forEach((p, i) => {
      for (const s of [-1, 1]) {
        if (i > 0 && s > 0) continue;
        b.rbox("velvet", s * (inner / 2 - 0.25 - i * 0.18), 0.68 - i * 0.04, -d / 2 + 0.43 + i * 0.05, 0.46 - i * 0.06, 0.44 - i * 0.06, 0.13, 0.06, { tint: p, rz: s * (0.14 + i * 0.1), rx: -0.2 });
      }
    });
  });
}

/** A deep lounge armchair. */
export function armchair(b: Builder, x: number, y: number, z: number, ry: number, o: { fabric?: Mat; tint?: Tint; legs?: Mat; legTint?: Tint; w?: number } = {}): void {
  const fabric = o.fabric ?? "fabric", tint = o.tint ?? 0xcfc6b8, w = o.w ?? 0.88;
  b.at(x, y, z, ry, () => {
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      b.cyl(o.legs ?? "walnut", lx * (w / 2 - 0.08), 0.07, lz * 0.33, 0.022, 0.14, { top: 0.028, segments: 10, tint: o.legTint });
    }
    b.rbox(fabric, 0, 0.26, 0.02, w, 0.22, 0.84, 0.05, { tint });
    b.rbox(fabric, 0, 0.42, 0.06, w - 0.3, 0.13, 0.68, 0.05, { tint });
    b.rbox(fabric, 0, 0.6, -0.33, w, 0.56, 0.2, 0.07, { tint, rx: -0.12 });
    for (const s of [-1, 1]) b.rbox(fabric, s * (w / 2 - 0.08), 0.48, 0.02, 0.16, 0.3, 0.8, 0.06, { tint });
  });
}

/** A moulded lounge chair in walnut and leather with its ottoman. */
export function loungeChair(b: Builder, x: number, y: number, z: number, ry: number, leather: Tint = 0x2a1f18): void {
  b.at(x, y, z, ry, () => {
    // Five-star swivel base.
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      b.beam("blackMetal", new THREE.Vector3(0, 0.16, 0), new THREE.Vector3(Math.sin(a) * 0.36, 0.02, Math.cos(a) * 0.36), 0.018, { segments: 6 });
    }
    b.cyl("blackMetal", 0, 0.24, 0, 0.03, 0.18, { segments: 12 });
    // Seat shell and cushion.
    b.rbox("walnut", 0, 0.34, 0.03, 0.8, 0.06, 0.78, 0.03, { rx: -0.08 });
    b.rbox("leather", 0, 0.42, 0.05, 0.7, 0.12, 0.72, 0.05, { rx: -0.08, tint: leather });
    // Back: two shells.
    b.rbox("walnut", 0, 0.68, -0.4, 0.8, 0.5, 0.06, 0.03, { rx: -0.32 });
    b.rbox("leather", 0, 0.7, -0.34, 0.7, 0.46, 0.13, 0.06, { rx: -0.32, tint: leather });
    b.rbox("walnut", 0, 1.03, -0.52, 0.72, 0.3, 0.05, 0.03, { rx: -0.32 });
    b.rbox("leather", 0, 1.02, -0.46, 0.64, 0.26, 0.11, 0.05, { rx: -0.32, tint: leather });
    for (const s of [-1, 1]) {
      b.rbox("walnut", s * 0.41, 0.58, -0.05, 0.05, 0.05, 0.62, 0.02, { rx: 0.1 });
      b.rbox("leather", s * 0.38, 0.62, -0.03, 0.11, 0.08, 0.58, 0.035, { rx: 0.1, tint: leather });
    }
    // Ottoman.
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + Math.PI / 4;
      b.beam("blackMetal", new THREE.Vector3(0, 0.14, 0.95), new THREE.Vector3(Math.sin(a) * 0.28, 0.02, 0.95 + Math.cos(a) * 0.28), 0.016, { segments: 6 });
    }
    b.rbox("walnut", 0, 0.2, 0.95, 0.66, 0.05, 0.52, 0.025);
    b.rbox("leather", 0, 0.28, 0.95, 0.6, 0.12, 0.48, 0.05, { tint: leather });
  });
}

/** Upholstered dining chair with a curved back on slim legs. */
export function diningChair(b: Builder, x: number, y: number, z: number, ry: number, o: { fabric?: Mat; tint?: Tint; legs?: Mat; legTint?: Tint } = {}): void {
  b.at(x, y, z, ry, () => {
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      b.box(o.legs ?? "walnut", lx * 0.2, 0.22, lz * 0.2 + (lz < 0 ? -0.02 : 0), 0.035, 0.44, 0.035, { rx: lz < 0 ? 0.06 : 0, tint: o.legTint });
    }
    b.rbox(o.fabric ?? "velvet", 0, 0.47, 0.01, 0.48, 0.08, 0.48, 0.035, { tint: o.tint ?? 0x8a8070 });
    b.rbox(o.fabric ?? "velvet", 0, 0.78, -0.24, 0.46, 0.5, 0.07, 0.035, { tint: o.tint ?? 0x8a8070, rx: -0.1 });
  });
}

/** Counter-height stool. */
export function barStool(b: Builder, x: number, y: number, z: number, ry: number, seat: Tint = 0x6b4a32): void {
  b.at(x, y, z, ry, () => {
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      b.beam("brass", new THREE.Vector3(lx * 0.15, 0, lz * 0.15), new THREE.Vector3(lx * 0.12, 0.66, lz * 0.12), 0.012, { segments: 8 });
    }
    b.span("brass", -0.15, 0.25, 0.14, 0.15, 0.27, 0.16);
    b.rbox("leather", 0, 0.7, 0, 0.42, 0.07, 0.4, 0.03, { tint: seat });
    b.rbox("leather", 0, 0.86, -0.18, 0.4, 0.22, 0.05, 0.025, { tint: seat, rx: -0.12 });
  });
}

/** A coffee table: a stone slab on a sculpted base. */
export function coffeeTable(b: Builder, x: number, y: number, z: number, ry: number, o: { w?: number; d?: number; round?: boolean; top?: Mat; base?: Mat } = {}): void {
  const w = o.w ?? 1.4, d = o.d ?? 0.8;
  b.at(x, y, z, ry, () => {
    if (o.round) {
      b.cyl(o.base ?? "bronze", 0, 0.17, 0, w * 0.25, 0.3, { top: w * 0.18, segments: 32 });
      b.cyl(o.top ?? "marble", 0, 0.355, 0, w / 2, 0.05, { segments: 48 });
    } else {
      for (const s of [-1, 1]) b.rbox(o.base ?? "bronze", s * (w / 2 - 0.25), 0.16, 0, 0.18, 0.32, d - 0.2, 0.02);
      b.rbox(o.top ?? "marble", 0, 0.355, 0, w, 0.05, d, 0.012);
    }
    // Styling: books, a bowl and a tray.
    b.rbox("matte", -w * 0.15, 0.4, 0.02, 0.28, 0.04, 0.22, 0.004, { tint: 0x2e3a3f });
    b.rbox("matte", -w * 0.15, 0.435, 0.02, 0.25, 0.03, 0.19, 0.004, { tint: 0xc8b48e, ry: 0.2 });
    b.lathe("ceramic", [[0, 0], [0.06, 0], [0.11, 0.035], [0.13, 0.07], [0.125, 0.072], [0, 0.03]], w * 0.18, 0.38, -0.05, { segments: 28, tint: 0x6e5a48 });
  });
}

export function sideTable(b: Builder, x: number, y: number, z: number, o: { top?: Mat; h?: number; r?: number } = {}): void {
  const h = o.h ?? 0.52, r = o.r ?? 0.24;
  b.cyl("brass", x, y + h / 2, z, 0.02, h - 0.02, { segments: 10 });
  b.cyl("brass", x, y + 0.01, z, r * 0.7, 0.02, { segments: 28 });
  b.cyl(o.top ?? "marble", x, y + h - 0.015, z, r, 0.03, { segments: 36 });
}

/** A long dining table: walnut top on two sculpted pedestals. */
export function diningTable(b: Builder, x: number, y: number, z: number, ry: number, length: number, width = 1.15, top: Mat = "walnut"): void {
  b.at(x, y, z, ry, () => {
    b.rbox(top, 0, 0.745, 0, width, 0.05, length, 0.012, { turn: true });
    for (const s of [-1, 1]) {
      const pz = s * (length / 2 - 0.7);
      b.rbox("bronze", 0, 0.36, pz, 0.12, 0.7, 0.55, 0.02);
      b.rbox("bronze", 0, 0.02, pz, 0.8, 0.04, 0.6, 0.01);
      b.rbox("bronze", 0, 0.7, pz, 0.9, 0.04, 0.5, 0.01);
    }
  });
}

/** Grand piano in black lacquer, lid raised on its prop, with a bench. */
export function grandPiano(b: Builder, x: number, y: number, z: number, ry: number): void {
  b.at(x, y, z, ry, () => {
    // Body outline: straight bass side, curved treble side, keyboard at +Z.
    const shape = new THREE.Shape();
    shape.moveTo(-0.78, 0.75);
    shape.lineTo(0.78, 0.75);
    shape.lineTo(0.78, 0.2);
    shape.bezierCurveTo(0.78, -0.35, 0.25, -0.4, 0.15, -0.85);
    shape.bezierCurveTo(0.05, -1.3, -0.1, -1.45, -0.45, -1.45);
    shape.lineTo(-0.78, -1.45);
    shape.lineTo(-0.78, 0.75);
    const body = compose(0, 0.62, 0, 1, 1, 1, -Math.PI / 2);
    b.extrude("lacquer", shape, 0.32, body, { bevel: 0.01, curveSegments: 24, tint: 0x0b0b0c });
    // Inside: brass frame and strings, visible under the open lid.
    const inner = new THREE.Shape(shape.getPoints(30).map(p => new THREE.Vector2(p.x * 0.93, p.y * 0.95 - 0.02)));
    b.extrude("gold", inner, 0.01, compose(0, 0.9, 0, 1, 1, 1, -Math.PI / 2), { curveSegments: 18 });
    for (let i = 0; i < 18; i++) {
      const sx = -0.7 + i * 0.075;
      b.span("chrome", sx, 0.915, -1.3 + Math.max(0, sx + 0.3) * 0.6, sx + 0.004, 0.918, 0.55);
    }
    // Lid on its prop stick, raised along the straight side.
    b.within(new THREE.Matrix4().makeRotationZ(0.62).setPosition(-0.78, 0.94, 0), () => {
      b.extrude("lacquer", new THREE.Shape(shape.getPoints(40).map(p => new THREE.Vector2(p.x + 0.78, p.y))), 0.02, compose(0, 0, 0, 1, 1, 1, -Math.PI / 2), { curveSegments: 24, tint: 0x0b0b0c });
    });
    b.beam("lacquer", new THREE.Vector3(0.55, 0.94, -0.5), new THREE.Vector3(0.45, 1.88, -0.5), 0.012, { tint: 0x0b0b0c });
    // Keyboard: 52 white keys with black keys between.
    b.span("lacquer", -0.8, 0.6, 0.75, 0.8, 0.69, 1.02, { tint: 0x0b0b0c });
    const keys = 52, kw = 1.48 / keys;
    for (let i = 0; i < keys; i++) b.span("ceramic", -0.74 + i * kw + 0.001, 0.69, 0.77, -0.74 + (i + 1) * kw - 0.001, 0.71, 0.99);
    for (let i = 0; i < keys - 1; i++) {
      if ([2, 6].includes(i % 7)) continue;
      b.span("lacquer", -0.74 + (i + 1) * kw - kw * 0.3, 0.71, 0.78, -0.74 + (i + 1) * kw + kw * 0.3, 0.725, 0.9, { tint: 0x080808 });
    }
    b.span("lacquer", -0.8, 0.71, 0.75, 0.8, 0.82, 0.78, { tint: 0x0b0b0c });
    b.span("lacquer", -0.78, 0.82, 0.68, 0.78, 0.88, 0.78, { tint: 0x0b0b0c });
    b.box("lacquer", 0, 0.96, 0.7, 0.6, 0.22, 0.015, { rx: -0.25, tint: 0x0b0b0c });
    b.box("ceramic", 0, 0.98, 0.69, 0.42, 0.28, 0.003, { rx: -0.25, tint: 0xf3ecda });
    // Legs with brass castors, and the pedal lyre.
    for (const [lx, lz] of [[-0.68, 0.72], [0.68, 0.72], [-0.55, -1.3]]) {
      b.rbox("lacquer", lx, 0.32, lz, 0.12, 0.6, 0.12, 0.03, { tint: 0x0b0b0c });
      b.sphere("brass", lx, 0.03, lz, 0.035, { segments: 10 });
    }
    b.span("lacquer", -0.06, 0.1, 0.32, 0.06, 0.62, 0.36, { tint: 0x0b0b0c });
    for (const px of [-0.06, 0, 0.06]) b.box("brass", px, 0.08, 0.42, 0.03, 0.012, 0.12);
    // Bench.
    b.rbox("lacquer", 0, 0.47, 1.45, 0.85, 0.06, 0.35, 0.012, { tint: 0x0b0b0c });
    b.rbox("leather", 0, 0.51, 1.45, 0.8, 0.05, 0.31, 0.02, { tint: 0x111111 });
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.box("lacquer", lx * 0.36, 0.22, 1.45 + lz * 0.12, 0.04, 0.46, 0.04, { tint: 0x0b0b0c });
  });
}

/** A billiard table in walnut with green cloth, pockets and a racked set of balls. */
export function billiardTable(b: Builder, x: number, y: number, z: number, ry: number): void {
  const W = 1.42, L = 2.74;
  b.at(x, y, z, ry, () => {
    b.rbox("walnut", 0, 0.55, 0, W + 0.32, 0.26, L + 0.32, 0.03, { turn: true });
    b.span("felt", -W / 2, 0.68, -L / 2, W / 2, 0.71, L / 2, { tint: 0x1f5a3a });
    // Rails: cushions in cloth, the wooden rail top with mother-of-pearl sights.
    for (const s of [-1, 1]) {
      b.span("felt", s * W / 2 - (s > 0 ? 0 : 0.05), 0.71, -L / 2, s * W / 2 + (s > 0 ? 0.05 : 0), 0.75, L / 2, { tint: 0x1d5236 });
      b.span("felt", -W / 2, 0.71, s * L / 2 - (s > 0 ? 0 : 0.05), W / 2, 0.75, s * L / 2 + (s > 0 ? 0.05 : 0), { tint: 0x1d5236 });
      b.span("walnut", s > 0 ? W / 2 + 0.05 : -W / 2 - 0.16, 0.68, -L / 2 - 0.16, s > 0 ? W / 2 + 0.16 : -W / 2 - 0.05, 0.78, L / 2 + 0.16, { turn: true });
      b.span("walnut", -W / 2 - 0.05, 0.68, s > 0 ? L / 2 + 0.05 : -L / 2 - 0.16, W / 2 + 0.05, 0.78, s > 0 ? L / 2 + 0.16 : -L / 2 - 0.05);
      for (let i = 1; i < 8; i++) if (i !== 4) b.cyl("ceramic", s * (W / 2 + 0.105), 0.782, -L / 2 + i * L / 8, 0.008, 0.004, { segments: 8 });
      for (let i = 1; i < 4; i++) b.cyl("ceramic", -W / 2 + i * W / 4, 0.782, s * (L / 2 + 0.105), 0.008, 0.004, { segments: 8 });
    }
    for (const [px, pz] of [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]) {
      b.cyl("blackMetal", px * (W / 2 + 0.03), 0.765, pz * (L / 2 + (pz ? 0.03 : 0)), 0.065, 0.035, { segments: 16, tint: 0x111111 });
      b.cyl("leather", px * (W / 2 + 0.03), 0.6, pz * (L / 2 + (pz ? 0.03 : 0)), 0.07, 0.15, { top: 0.06, segments: 12, tint: 0x2a1c12 });
    }
    // Legs.
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]]) {
      b.rbox("walnut", lx * (W / 2 + 0.02), 0.22, lz * (L / 2 - 0.1), 0.16, 0.44, 0.16, 0.02);
    }
    // Balls in the triangle, the cue ball at the head spot.
    const colors = [0xf2c230, 0x1b4fa8, 0xc4302b, 0x5b2a86, 0xe36d1f, 0x1f7a3f, 0x7a1f22, 0x111111, 0xf2c230, 0x1b4fa8, 0xc4302b, 0x5b2a86, 0xe36d1f, 0x1f7a3f, 0x7a1f22];
    let k = 0;
    for (let row = 0; row < 5; row++) for (let i = 0; i <= row; i++) {
      b.sphere("lacquer", (i - row / 2) * 0.058, 0.739, -L / 4 - row * 0.05, 0.0285, { segments: 14, tint: colors[k++] });
    }
    b.sphere("lacquer", 0, 0.739, L / 4, 0.0285, { segments: 14, tint: 0xf4f0e4 });
    // A cue resting on the table.
    b.beam("oak", new THREE.Vector3(0.3, 0.75, 0.9), new THREE.Vector3(-0.35, 0.77, -0.45), 0.011, { segments: 8 });
  });
}

/** Freestanding stone bathtub. */
export function bathtub(b: Builder, x: number, y: number, z: number, ry: number): void {
  b.at(x, y, z, ry, () => {
    const outer = new THREE.Shape();
    const rect = (s: THREE.Shape | THREE.Path, w: number, l: number, r: number) => {
      s.moveTo(-w / 2 + r, -l / 2);
      s.lineTo(w / 2 - r, -l / 2); s.quadraticCurveTo(w / 2, -l / 2, w / 2, -l / 2 + r);
      s.lineTo(w / 2, l / 2 - r); s.quadraticCurveTo(w / 2, l / 2, w / 2 - r, l / 2);
      s.lineTo(-w / 2 + r, l / 2); s.quadraticCurveTo(-w / 2, l / 2, -w / 2, l / 2 - r);
      s.lineTo(-w / 2, -l / 2 + r); s.quadraticCurveTo(-w / 2, -l / 2, -w / 2 + r, -l / 2);
    };
    rect(outer, 0.85, 1.8, 0.4);
    const hole = new THREE.Path();
    rect(hole, 0.7, 1.64, 0.33);
    outer.holes.push(hole);
    b.extrude("ceramic", outer, 0.56, compose(0, 0, 0, 1, 1, 1, -Math.PI / 2), { curveSegments: 16, bevel: 0.01 });
    const inner = new THREE.Shape();
    rect(inner, 0.72, 1.66, 0.34);
    b.extrude("ceramic", inner, 0.12, compose(0, 0, 0, 1, 1, 1, -Math.PI / 2), { curveSegments: 16 });
    b.extrude("water", inner, 0.01, compose(0, 0.42, 0, 1, 1, 1, -Math.PI / 2), { curveSegments: 16, tint: 0xa8d8de });
    // Floor-standing tap.
    b.cyl("chrome", 0, 0.5, -1.06, 0.022, 1.0, { segments: 14 });
    b.beam("chrome", new THREE.Vector3(0, 1.0, -1.06), new THREE.Vector3(0, 1.0, -0.86), 0.018, { segments: 12 });
    b.cyl("chrome", 0, 0.98, -0.86, 0.02, 0.04, { segments: 12 });
    b.cyl("chrome", 0.045, 0.9, -1.06, 0.012, 0.06, { rz: Math.PI / 2, segments: 10 });
    // A folded towel on a teak stool.
    b.rbox("oak", 0.75, 0.22, 0.2, 0.42, 0.44, 0.32, 0.02);
    b.rbox("linen", 0.75, 0.47, 0.2, 0.36, 0.06, 0.26, 0.025, { tint: 0xf4f1ea });
    b.rbox("linen", 0.75, 0.52, 0.2, 0.34, 0.05, 0.24, 0.022, { tint: 0xd9cdbb });
  });
}

/** A double vanity with vessel basins, wall taps and a long mirror above. */
export function vanity(b: Builder, x: number, y: number, z: number, ry: number, w = 2.4): void {
  b.at(x, y, z, ry, () => {
    b.span("walnut", -w / 2, 0.38, -0.55, w / 2, 0.82, 0, { turn: true });
    b.span("blackMetal", -w / 2 + 0.01, 0.6, 0.0, w / 2 - 0.01, 0.605, 0.003);
    b.span("marble", -w / 2 - 0.02, 0.82, -0.56, w / 2 + 0.02, 0.86, 0.02);
    for (const s of [-1, 1]) {
      b.lathe("ceramic", [[0, 0], [0.14, 0], [0.2, 0.05], [0.21, 0.14], [0.2, 0.145], [0.18, 0.06], [0, 0.03]], s * w / 4, 0.86, -0.28, { segments: 36 });
      b.beam("chrome", new THREE.Vector3(s * w / 4, 1.12, -0.6), new THREE.Vector3(s * w / 4, 1.12, -0.42), 0.012, { segments: 10 });
      b.cyl("chrome", s * w / 4 + 0.1, 1.12, -0.58, 0.016, 0.06, { rx: Math.PI / 2, segments: 10 });
      // Wall sconce either side of the mirror.
      b.cyl("brass", s * (w / 2 - 0.05), 1.65, -0.55, 0.035, 0.45, { segments: 16 });
      b.cyl("frosted", s * (w / 2 - 0.05), 1.65, -0.53, 0.03, 0.38, { segments: 16 });
    }
    b.span("mirrorBath", -w / 2 + 0.15, 1.2, -0.585, w / 2 - 0.15, 2.3, -0.575);
    b.span("bronze", -w / 2 + 0.13, 1.18, -0.59, w / 2 - 0.13, 1.2, -0.57);
    // Soap, a vase with a sprig, rolled towels on a tray.
    b.cyl("ceramic", -0.12, 0.92, -0.45, 0.035, 0.12, { segments: 16, tint: 0x3f3a36 });
    b.cyl("glass", 0.15, 0.95, -0.45, 0.04, 0.18, { segments: 16 });
    b.beam("leaves", new THREE.Vector3(0.15, 0.9, -0.45), new THREE.Vector3(0.18, 1.22, -0.43), 0.004, { tint: 0x5c7a3a });
    for (let i = 0; i < 3; i++) b.cyl("linen", -0.4 + i * 0.12, 0.92, -0.4, 0.05, 0.22, { rz: Math.PI / 2, segments: 12, tint: 0xf1eee6 });
  });
}

/** A walk-in rain shower behind a frameless glass screen. */
export function shower(b: Builder, x: number, y: number, z: number, ry: number, w = 1.8, d = 1.2): void {
  b.at(x, y, z, ry, () => {
    b.span("marbleBlack", -w / 2, 0, -d / 2, w / 2, 0.01, d / 2);
    b.span("steel", -0.4, 0.011, -0.05, 0.4, 0.013, 0.05);
    b.span("glass", -w / 2, 0.01, d / 2 - 0.01, w / 2 - 0.7, 2.1, d / 2 + 0.01);
    b.span("brass", -w / 2, 2.09, d / 2 - 0.02, w / 2 - 0.7, 2.11, d / 2 + 0.02);
    b.cyl("chrome", 0, 2.42, -d / 2 + 0.5, 0.15, 0.01, { segments: 32 });
    b.beam("chrome", new THREE.Vector3(0, 2.43, -d / 2), new THREE.Vector3(0, 2.43, -d / 2 + 0.5), 0.012, { segments: 8 });
    b.cyl("chrome", 0.3, 1.15, -d / 2 + 0.03, 0.035, 0.02, { rx: Math.PI / 2, segments: 16 });
    b.span("walnut", -w / 2 + 0.05, 0.45, -d / 2 + 0.01, -w / 2 + 0.6, 0.5, -d / 2 + 0.4);
  });
}

export function toilet(b: Builder, x: number, y: number, z: number, ry: number): void {
  b.at(x, y, z, ry, () => {
    b.rbox("ceramic", 0, 0.4, -0.05, 0.38, 0.32, 0.55, 0.1);
    b.rbox("ceramic", 0, 0.575, -0.05, 0.38, 0.03, 0.55, 0.014);
    b.span("ceramic", -0.4, 0.95, -0.35, 0.4, 1.15, -0.3);
    b.box("chrome", 0, 1.05, -0.29, 0.2, 0.12, 0.008);
  });
}

/** A king bed with an upholstered headboard, layered linen and a throw. */
export function bed(b: Builder, x: number, y: number, z: number, ry: number, o: { w?: number; headboard?: Tint; throwTint?: Tint; linen?: Tint } = {}): void {
  const w = o.w ?? 2.0, l = 2.2;
  b.at(x, y, z, ry, () => {
    b.span("matte", -w / 2 + 0.1, 0, -l / 2 + 0.1, w / 2 - 0.1, 0.08, l / 2 - 0.1, { tint: 0x2a2724 });
    b.rbox("fabric", 0, 0.24, 0.02, w + 0.1, 0.26, l, 0.04, { tint: o.headboard ?? 0xb7ab98 });
    b.rbox("linen", 0, 0.47, 0.03, w, 0.22, l - 0.08, 0.07, { tint: o.linen ?? 0xf6f3ec });
    // Duvet folded back, a throw across the foot.
    b.rbox("linen", 0, 0.6, 0.25, w + 0.06, 0.06, l - 0.6, 0.03, { tint: o.linen ?? 0xf2eee5 });
    b.rbox("linen", 0, 0.61, -0.18, w + 0.06, 0.07, 0.16, 0.035, { tint: o.linen ?? 0xf2eee5 });
    b.rbox("velvet", 0, 0.645, l / 2 - 0.42, w + 0.12, 0.035, 0.55, 0.017, { tint: o.throwTint ?? 0x6b7d6e });
    // Pillows: two sleeping, two euro and a bolster.
    for (const s of [-1, 1]) {
      b.rbox("linen", s * w / 4, 0.72, -l / 2 + 0.25, w / 2 - 0.08, 0.5, 0.17, 0.08, { rx: -0.35, tint: 0xf8f6f0 });
      b.rbox("linen", s * w / 4, 0.68, -l / 2 + 0.43, w / 2 - 0.14, 0.32, 0.15, 0.07, { rx: -0.2, tint: 0xeee9df });
    }
    b.cyl("velvet", 0, 0.66, -l / 2 + 0.6, 0.09, w * 0.55, { rz: Math.PI / 2, segments: 18, tint: o.throwTint ?? 0x6b7d6e });
    // Tall upholstered headboard in vertical channels.
    const channels = Math.round((w + 0.6) / 0.22);
    for (let i = 0; i < channels; i++) {
      const cx = -(w + 0.6) / 2 + (i + 0.5) * (w + 0.6) / channels;
      b.rbox("velvet", cx, 0.75, -l / 2 - 0.04, (w + 0.6) / channels - 0.01, 1.3, 0.12, 0.05, { tint: o.headboard ?? 0xb7ab98 });
    }
  });
}

export function nightstand(b: Builder, x: number, y: number, z: number, ry: number, lampOn = true): void {
  b.at(x, y, z, ry, () => {
    b.rbox("walnut", 0, 0.28, 0, 0.55, 0.5, 0.42, 0.01);
    b.span("brass", -0.12, 0.35, 0.211, 0.12, 0.36, 0.214);
    b.span("walnut", -0.27, 0, -0.2, 0.27, 0.03, 0.2);
    if (lampOn) tableLamp(b, -0.08, 0.53, -0.05, 0.55);
    b.rbox("matte", 0.13, 0.55, 0.02, 0.18, 0.04, 0.24, 0.004, { tint: 0x7b2f2a });
  });
}

/** A table lamp: a ceramic or brass base with a pleated linen shade. */
export function tableLamp(b: Builder, x: number, y: number, z: number, h = 0.6): void {
  b.lathe("ceramic", [[0, 0], [0.08, 0], [0.1, 0.06], [0.11, 0.2], [0.07, 0.32], [0.025, 0.36], [0.02, 0.38], [0, 0.38]], x, y, z, { segments: 28, tint: 0xd7cfbf });
  b.cyl("brass", x, y + 0.42, z, 0.008, 0.1, { segments: 8 });
  b.cyl("shade", x, y + h - 0.1, z, 0.19, 0.24, { top: 0.15, open: true, segments: 32 });
  b.cyl("light", x, y + h - 0.16, z, 0.04, 0.06, { segments: 12 });
}

/** An arc floor lamp reaching over a seat. */
export function arcLamp(b: Builder, x: number, y: number, z: number, ry: number): void {
  b.at(x, y, z, ry, () => {
    b.cyl("marble", 0, 0.12, 0, 0.18, 0.24, { segments: 36 });
    const pts = Array.from({ length: 14 }, (_, i) => {
      const t = i / 13;
      return new THREE.Vector3(0, 0.24 + Math.sin(t * Math.PI * 0.62) * 1.9, Math.pow(t, 1.4) * 1.7);
    });
    b.tube("steel", pts, 0.012, { radial: 8, segments: 30 });
    const tip = pts[pts.length - 1];
    b.sphere("steel", tip.x, tip.y - 0.08, tip.z, 0.2, { sy: 0.55, segments: 24 });
    b.cyl("light", tip.x, tip.y - 0.17, tip.z, 0.08, 0.01, { segments: 16 });
  });
}

/** A wall-mounted brass picture light. */
export function pictureLight(b: Builder, x: number, y: number, z: number, ry: number, w = 0.6): void {
  b.at(x, y, z, ry, () => {
    b.cyl("brass", 0, 0, 0.02, 0.02, 0.04, { rx: Math.PI / 2, segments: 10 });
    b.beam("brass", new THREE.Vector3(0, 0, 0.02), new THREE.Vector3(0, 0.07, 0.18), 0.008);
    b.cyl("brass", 0, 0.07, 0.19, 0.03, w, { rz: Math.PI / 2, segments: 16 });
    b.span("light", -w / 2 + 0.03, 0.045, 0.18, w / 2 - 0.03, 0.05, 0.2);
  });
}

/** A crystal chandelier: rings of faceted drops around a glowing core, hung from the ceiling. */
export function chandelier(b: Builder, x: number, ceiling: number, z: number, o: { drop?: number; r?: number; tiers?: number; seed?: number } = {}): void {
  const drop = o.drop ?? 1.6, r = o.r ?? 0.8, tiers = o.tiers ?? 3;
  const rng = random(o.seed ?? 7);
  const crystal = new THREE.OctahedronGeometry(1, 0);
  b.cyl("gold", x, ceiling - 0.03, z, 0.18, 0.06, { segments: 24 });
  const top = ceiling - drop;
  for (let t = 0; t < tiers; t++) {
    const rr = r * (1 - t * 0.22), yy = top - t * 0.28;
    b.tube("gold", Array.from({ length: 33 }, (_, i) => new THREE.Vector3(x + Math.cos(i / 32 * Math.PI * 2) * rr, yy, z + Math.sin(i / 32 * Math.PI * 2) * rr)), 0.012, { closed: true, segments: 64, radial: 6 });
    const n = Math.round(rr * 44);
    for (let i = 0; i < n; i++) {
      const a = (i + t * 0.5) / n * Math.PI * 2;
      const len = 0.25 + rng() * 0.35 + (tiers - t) * 0.08;
      for (let k = 0; k < 4; k++) {
        const s = 0.016 + (k === 3 ? 0.012 : 0);
        b.add("crystal", crystal, compose(x + Math.cos(a) * rr, yy - 0.05 - k * len / 4, z + Math.sin(a) * rr, s, s * 1.8, s));
      }
    }
    // Candle-like bulbs on the ring.
    for (let i = 0; i < Math.round(rr * 9); i++) {
      const a = i / Math.round(rr * 9) * Math.PI * 2;
      b.cyl("ceramic", x + Math.cos(a) * rr, yy + 0.06, z + Math.sin(a) * rr, 0.012, 0.1, { segments: 8 });
      b.sphere("light", x + Math.cos(a) * rr, yy + 0.14, z + Math.sin(a) * rr, 0.018, { sy: 1.6, segments: 8 });
    }
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2;
      b.beam("gold", new THREE.Vector3(x, top + 0.2, z), new THREE.Vector3(x + Math.cos(a) * rr, yy, z + Math.sin(a) * rr), 0.006, { segments: 6 });
    }
  }
  b.beam("gold", new THREE.Vector3(x, ceiling, z), new THREE.Vector3(x, top - (tiers - 1) * 0.28, z), 0.018, { segments: 10 });
  b.sphere("crystal", x, top - tiers * 0.28 - 0.1, z, 0.07, { segments: 10 });
  crystal.dispose();
}

/** A linear pendant over a table or island. */
export function linearPendant(b: Builder, x: number, ceiling: number, z: number, ry: number, length: number, height = 1.0): void {
  b.at(x, 0, z, ry, () => {
    const y = ceiling - height;
    b.rbox("blackMetal", 0, y, 0, 0.08, 0.06, length, 0.01);
    b.span("light", -0.03, y - 0.031, -length / 2 + 0.04, 0.03, y - 0.029, length / 2 - 0.04);
    b.span("brass", -0.042, y + 0.02, -length / 2, 0.042, y + 0.032, length / 2);
    for (const s of [-1, 1]) b.beam("steel", new THREE.Vector3(0, y, s * (length / 2 - 0.1)), new THREE.Vector3(0, ceiling, s * (length / 2 - 0.1)), 0.002, { segments: 4 });
  });
}

/** Glass globe pendants on brass stems. */
export function globePendant(b: Builder, x: number, ceiling: number, z: number, drop: number, r = 0.16): void {
  b.cyl("brass", x, ceiling - 0.01, z, 0.05, 0.02, { segments: 16 });
  b.beam("brass", new THREE.Vector3(x, ceiling, z), new THREE.Vector3(x, ceiling - drop + r, z), 0.006);
  b.sphere("frosted", x, ceiling - drop, z, r, { segments: 24 });
  b.sphere("light", x, ceiling - drop, z, r * 0.4, { segments: 12 });
}

/** A rug with its own texture cell, lying on the floor. */
export function rug(b: Builder, mat: Mat, x: number, y: number, z: number, w: number, d: number, ry = 0, cell?: [number, number, number, number]): void {
  b.within(compose(x, y + 0.012, z, 1, 1, 1, 0, ry, 0), () => {
    b.rbox(mat, 0, 0, 0, w, 0.018, d, 0.008, { uv: "keep", uvRect: cell, segments: 1 });
  });
}

/** Wall of shelves filled with books and objects; front faces +Z. */
export function bookcase(b: Builder, x: number, y: number, z: number, ry: number, w: number, h: number, seed: number, o: { d?: number; shelf?: number; carcass?: Mat; carcassTint?: Tint; lit?: boolean } = {}): void {
  const d = o.d ?? 0.38, step = o.shelf ?? 0.36;
  const rng = random(seed);
  const spines = [0x7b2f2a, 0x2f3d4b, 0x3f5a46, 0xc8b48e, 0x5e4430, 0xe7dfcf, 0x262626, 0x8a6a3f, 0x4c3b5e, 0xa8432f, 0x9aa3a0, 0x3b3a36];
  b.at(x, y, z, ry, () => {
    const carcass = o.carcass ?? "walnut";
    b.span(carcass, -w / 2, 0, -d / 2, w / 2, h, -d / 2 + 0.02, { tint: o.carcassTint });
    const cols = Math.max(1, Math.round(w / 0.9));
    const cw = w / cols;
    for (let c = 0; c <= cols; c++) b.span(carcass, -w / 2 + c * cw - 0.015, 0, -d / 2, -w / 2 + c * cw + 0.015, h, d / 2, { tint: o.carcassTint });
    b.span(carcass, -w / 2, 0, -d / 2, w / 2, 0.1, d / 2, { tint: o.carcassTint });
    for (let sy = 0.1; sy < h - 0.05; sy += step) {
      b.span(carcass, -w / 2, sy - 0.025, -d / 2, w / 2, sy, d / 2, { tint: o.carcassTint });
      if (o.lit) b.span("light", -w / 2 + 0.02, sy + step - 0.03, d / 2 - 0.04, w / 2 - 0.02, sy + step - 0.027, d / 2 - 0.03);
      if (sy + step > h) break;
      for (let c = 0; c < cols; c++) {
        let bx = -w / 2 + c * cw + 0.03;
        const end = -w / 2 + (c + 1) * cw - 0.03;
        const object = rng() < 0.22;
        if (object) {
          // A vase, a stack of books lying flat or a small sculpture.
          const kind = Math.floor(rng() * 3);
          const ox = bx + cw * (0.25 + rng() * 0.5);
          if (kind === 0) b.lathe("ceramic", [[0, 0], [0.05, 0], [0.07, 0.08], [0.045, 0.18], [0.03, 0.22], [0, 0.22]], ox, sy, 0, { segments: 20, tint: [0x2f3a3a, 0xd4c7b0, 0x6e4a33][Math.floor(rng() * 3)] });
          else if (kind === 1) for (let k = 0; k < 4; k++) b.box("matte", ox, sy + 0.02 + k * 0.035, 0, 0.24 - k * 0.02, 0.032, 0.17 - k * 0.01, { tint: spines[Math.floor(rng() * spines.length)], ry: (rng() - 0.5) * 0.3 });
          else b.sphere("bronze", ox, sy + 0.08, 0, 0.07, { segments: 14 });
        }
        while (bx < end - 0.02) {
          const bw = 0.022 + rng() * 0.035;
          const bh = Math.min(step - 0.05, 0.2 + rng() * 0.12);
          if (object && bx > -w / 2 + c * cw + cw * 0.15 && bx < -w / 2 + c * cw + cw * 0.85) { bx += bw; continue; }
          const lean = rng() < 0.04 ? 0.25 : 0;
          const depth = 0.16 + rng() * 0.08;
          b.box("books", bx + bw / 2, sy + bh / 2 + (lean ? -0.02 : 0), d / 2 - 0.02 - depth / 2 - rng() * 0.02, bw - 0.002, bh, depth, { tint: spines[Math.floor(rng() * spines.length)], rz: lean });
          if (rng() < 0.15) b.box("gold", bx + bw / 2, sy + bh * 0.75, d / 2 - 0.025 - (rng() * 0.02), bw - 0.004, 0.006, 0.004);
          bx += bw + (lean ? 0.05 : 0);
        }
      }
    }
    b.span(carcass, -w / 2, h - 0.03, -d / 2, w / 2, h, d / 2, { tint: o.carcassTint });
  });
}

/** Floor-to-ceiling wine wall: diamond cubbies of bottles behind an oak frame. */
export function wineWall(b: Builder, x: number, y: number, z: number, ry: number, w: number, h: number, seed: number): void {
  const rng = random(seed);
  // Only the shoulder, neck and capsule show in the cubby, so that is all that is modelled.
  const bottle = new THREE.LatheGeometry([[0, 0.12], [0.038, 0.12], [0.038, 0.2], [0.014, 0.27], [0.014, 0.325], [0, 0.325]].map(([r, hh]) => new THREE.Vector2(r, hh)), 8);
  const capsule = new THREE.CylinderGeometry(0.0155, 0.0155, 0.06, 6, 1, true);
  b.at(x, y, z, ry, () => {
    // A warm backlit panel silhouettes the bottles, with a dark oak frame and plinth around the racks.
    b.span("light", -w / 2, 0.05, -0.3, w / 2, h - 0.05, -0.29, { tint: new THREE.Color(0.32, 0.17, 0.07) });
    b.span("oak", -w / 2 - 0.06, 0, -0.32, w / 2 + 0.06, h, -0.3, { tint: 0x5a4028 });
    for (const s of [-1, 1]) b.span("oak", s * (w / 2 + 0.03) - 0.03, 0, -0.32, s * (w / 2 + 0.03) + 0.03, h, 0.07, { tint: 0x5a4028 });
    b.span("blackMetal", -w / 2, 0, -0.28, w / 2, 0.05, 0.06);
    const cell = 0.105;
    const cols = Math.floor(w / cell);
    for (let col = 0; col <= cols; col++) b.span("oak", -w / 2 + col * cell, 0, -0.28, -w / 2 + col * cell + 0.012, h, 0.05, { tint: 0x7a5a3c });
    for (let row = 0; row * cell < h - 0.05; row++) {
      const yy = row * cell + 0.05;
      b.span("oak", -w / 2, yy - 0.012, -0.28, w / 2, yy, 0.05, { tint: 0x7a5a3c });
      for (let col = 0; col < cols; col++) {
        if (rng() < 0.1) continue;
        const bx = -w / 2 + col * cell + cell / 2 + 0.006;
        b.add("bottle", bottle, compose(bx, yy + 0.045, -0.27, 1, 1, 1, Math.PI / 2, 0, 0), { tint: rng() < 0.3 ? 0x5a3a22 : rng() < 0.5 ? 0x1c2a1a : 0x2b2320 });
        b.add("paint", capsule, compose(bx, yy + 0.045, 0.025, 1, 1, 1, Math.PI / 2, 0, 0), { tint: [0x8a1f1f, 0xc9a24d, 0x1d1d1d, 0xe8e2d4][Math.floor(rng() * 4)] });
      }
    }
    b.span("light", -w / 2, h - 0.02, 0.03, w / 2, h, 0.05);
  });
  bottle.dispose();
  capsule.dispose();
}

/** A modern fireplace: a long gas fire in a stone wall. */
export function fireplace(b: Builder, ctx: VillaContext, level: 0 | 1, x: number, y: number, z: number, ry: number, w: number, h: number, stone: Mat = "marbleBlack"): void {
  b.at(x, y, z, ry, () => {
    b.span(stone, -w / 2, 0, -0.3, w / 2, h, 0.05);
    const fw = Math.min(2.2, w - 0.8);
    b.span("blackMetal", -fw / 2, 0.42, -0.25, fw / 2, 0.92, 0.051, { tint: 0x161514 });
    b.span("glass", -fw / 2, 0.42, 0.04, fw / 2, 0.92, 0.055);
    const rng = random(Math.round(x * 100));
    for (let i = 0; i < 26; i++) {
      const fx = -fw / 2 + 0.1 + rng() * (fw - 0.2);
      b.sphere("light", fx, 0.5 + rng() * 0.05, -0.08, 0.04 + rng() * 0.05, { sy: 2 + rng() * 2.4, segments: 8, tint: rng() < 0.5 ? 0xff9a3a : 0xffc265 });
    }
    for (let i = 0; i < 16; i++) b.sphere("matte", -fw / 2 + 0.1 + rng() * (fw - 0.2), 0.45, -0.08 + (rng() - 0.5) * 0.15, 0.035, { sy: 0.6, segments: 8, tint: 0x2a2827 });
    b.span(stone, -w / 2 - 0.05, 0, 0.05, w / 2 + 0.05, 0.3, 0.45);
    ctx.lamp(level, 0, 0.75, 0.45, 2.5, 5, 0xff9b4a);
  });
}

/** A large wall-mounted TV with a soundbar. */
export function television(b: Builder, x: number, y: number, z: number, ry: number, w = 1.9): void {
  b.at(x, y, z, ry, () => {
    b.rbox("blackMetal", 0, 0, 0, w, w * 0.5625, 0.03, 0.005);
    b.span("screen", -w / 2 + 0.01, -w * 0.28 + 0.01, 0.0151, w / 2 - 0.01, w * 0.28 - 0.01, 0.016);
  });
}

/** Low media console in walnut. */
export function mediaConsole(b: Builder, x: number, y: number, z: number, ry: number, w = 2.6): void {
  b.at(x, y, z, ry, () => {
    b.rbox("walnut", 0, 0.32, 0, w, 0.42, 0.45, 0.008);
    for (let i = 0; i < 4; i++) b.span("walnut", -w / 2 + i * w / 4 + 0.01, 0.13, 0.226, -w / 2 + (i + 1) * w / 4 - 0.01, 0.51, 0.23, { turn: true, tint: new THREE.Color().setScalar(0.92 + (i % 2) * 0.06) });
    b.span("blackMetal", -w / 2 + 0.08, 0, -0.18, w / 2 - 0.08, 0.11, 0.18);
  });
}

// ---------------------------------------------------------------- Outdoors

/** A teak sun lounger with a cushion; `towel` adds a folded towel. */
export function lounger(b: Builder, x: number, z: number, ry: number, towel: boolean): void {
  b.at(x, 0, z, ry, () => {
    b.span("oak", -0.36, 0.22, -0.95, 0.36, 0.28, 0.6, { tint: 0x9a7a55 });
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.span("oak", lx * 0.33 - 0.025, 0, lz * 0.85 - 0.025, lx * 0.33 + 0.025, 0.25, lz * 0.85 + 0.025, { tint: 0x9a7a55 });
    b.box("oak", 0, 0.5, 0.85, 0.72, 0.06, 0.7, { rx: -0.85, tint: 0x9a7a55 });
    b.rbox("linen", 0, 0.32, -0.2, 0.68, 0.07, 1.48, 0.03, { tint: 0xeeeae0 });
    b.rbox("linen", 0, 0.58, 0.82, 0.66, 0.07, 0.66, 0.03, { rx: -0.85, tint: 0xeeeae0 });
    if (towel) {
      b.rbox("linen", 0, 0.37, -0.65, 0.5, 0.04, 0.3, 0.015, { tint: 0x3b5b74 });
      b.rbox("linen", 0, 0.41, -0.65, 0.48, 0.035, 0.28, 0.014, { tint: 0xf2efe6 });
    }
  });
}

/** A square cantilever parasol. */
export function parasol(b: Builder, x: number, z: number, size: number): void {
  b.span("concrete", x - 0.3, 0, z - 0.3, x + 0.3, 0.12, z + 0.3, { tint: 0xd8d3ca });
  b.cyl("oak", x, 1.3, z, 0.03, 2.5, { segments: 12, tint: 0x9a7a55 });
  const cloth = new THREE.ConeGeometry(size * 1.414, 0.45, 4, 1, true);
  b.add("linen", cloth, compose(x, 2.5, z, 1, 1, 1, 0, Math.PI / 4, 0), { tint: 0xf1ede2 });
  b.add("linen", cloth, compose(x, 2.495, z, 1, -1, 1, Math.PI, Math.PI / 4, 0), { tint: 0xe5e0d4 });
  cloth.dispose();
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * Math.PI * 2;
    b.beam("oak", new THREE.Vector3(x, 2.68, z), new THREE.Vector3(x + Math.cos(a) * size, 2.3, z + Math.sin(a) * size), 0.01, { tint: 0x9a7a55 });
  }
}

/** A low outdoor sofa in teak with thick cushions; front faces +Z. */
export function outdoorSofa(b: Builder, x: number, z: number, ry: number, w: number): void {
  b.at(x, 0, z, ry, () => {
    b.span("oak", -w / 2, 0.08, -0.45, w / 2, 0.2, 0.45, { tint: 0x9a7a55 });
    for (const lx of [-1, 1]) for (const lz of [-1, 1]) b.span("oak", lx * (w / 2 - 0.05) - 0.04, 0, lz * 0.4 - 0.04, lx * (w / 2 - 0.05) + 0.04, 0.1, lz * 0.4 + 0.04, { tint: 0x9a7a55 });
    b.rbox("linen", 0, 0.29, 0.03, w - 0.02, 0.18, 0.84, 0.05, { tint: 0xe9e4d8 });
    b.rbox("linen", 0, 0.56, -0.36, w - 0.02, 0.42, 0.2, 0.07, { tint: 0xe9e4d8, rx: -0.12 });
    b.rbox("velvet", -w / 2 + 0.35, 0.56, -0.18, 0.42, 0.38, 0.12, 0.05, { tint: 0x6a7d73, rx: -0.2, rz: 0.15 });
  });
}

/** Outdoor dining table with chairs on both long sides. */
export function outdoorDiningSet(b: Builder, ctx: VillaContext, x: number, z: number, seats: number): void {
  const length = seats / 2 * 0.75 + 0.3;
  b.at(x, 0, z, 0, () => {
    b.span("oak", -length / 2, 0.72, -0.5, length / 2, 0.76, 0.5, { tint: 0x9a7a55 });
    for (const s of [-1, 1]) {
      b.span("blackMetal", s * (length / 2 - 0.25) - 0.03, 0, -0.42, s * (length / 2 - 0.25) + 0.03, 0.72, 0.42);
      b.span("blackMetal", s * (length / 2 - 0.25) - 0.3, 0, -0.03, s * (length / 2 - 0.25) + 0.3, 0.04, 0.03);
    }
    for (let i = 0; i < seats / 2; i++) {
      const cx = -length / 2 + 0.15 + 0.375 + i * 0.75;
      for (const s of [-1, 1]) {
        b.at(cx, 0, s * 0.82, s > 0 ? Math.PI : 0, () => {
          for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.span("blackMetal", lx * 0.22 - 0.012, 0, lz * 0.22 - 0.012, lx * 0.22 + 0.012, 0.45, lz * 0.22 + 0.012);
          b.span("oak", -0.25, 0.43, -0.25, 0.25, 0.46, 0.25, { tint: 0x9a7a55 });
          b.span("oak", -0.25, 0.6, 0.2, 0.25, 0.85, 0.24, { tint: 0x9a7a55 });
          b.rbox("linen", 0, 0.485, 0, 0.46, 0.05, 0.46, 0.02, { tint: 0xe9e4d8 });
        });
        void s;
      }
      b.lathe("ceramic", [[0, 0], [0.12, 0], [0.13, 0.02], [0, 0.015]], cx, 0.76, 0.25, { segments: 24 });
      b.lathe("ceramic", [[0, 0], [0.12, 0], [0.13, 0.02], [0, 0.015]], cx, 0.76, -0.25, { segments: 24 });
    }
    // Hurricane candles down the middle.
    for (let i = 0; i < 3; i++) {
      const cx = -length / 3 + i * length / 3;
      b.cyl("glass", cx, 0.88, 0, 0.07, 0.24, { segments: 18, open: true });
      b.cyl("ceramic", cx, 0.81, 0, 0.035, 0.1, { segments: 12, tint: 0xf4ecd8 });
      b.sphere("light", cx, 0.88, 0, 0.01, { sy: 2, segments: 6, tint: 0xffa040 });
    }
  });
  ctx.block(0, x - length / 2 - 0.1, z - 1.15, x + length / 2 + 0.1, z + 1.15);
}

/** A low steel bollard light for paths. */
export function bollard(b: Builder, x: number, z: number): void {
  b.cyl("blackMetal", x, 0.4, z, 0.07, 0.8, { segments: 16 });
  b.cyl("light", x, 0.72, z, 0.072, 0.06, { segments: 16 });
  b.cyl("blackMetal", x, 0.81, z, 0.085, 0.02, { segments: 16 });
}

/** A clean-lined desk with a monitor, lamp and accessories. */
export function desk(b: Builder, x: number, y: number, z: number, ry: number, w = 2.2): void {
  b.at(x, y, z, ry, () => {
    b.rbox("walnut", 0, 0.745, 0, w, 0.05, 0.9, 0.012);
    b.span("walnut", -w / 2 + 0.05, 0, -0.4, -w / 2 + 0.1, 0.72, 0.4);
    b.rbox("walnut", w / 2 - 0.3, 0.37, 0, 0.55, 0.72, 0.82, 0.01);
    for (let i = 0; i < 3; i++) b.span("brass", w / 2 - 0.42, 0.18 + i * 0.22, 0.41, w / 2 - 0.18, 0.19 + i * 0.22, 0.415);
    b.rbox("leather", -0.1, 0.775, 0.12, 0.9, 0.006, 0.5, 0.003, { tint: 0x2a1f18 });
    // Monitor, keyboard, a reading lamp and a pen tray.
    b.rbox("steel", -0.1, 1.05, -0.28, 0.72, 0.42, 0.02, 0.01);
    b.span("screen", -0.44, 0.86, -0.269, 0.24, 1.24, -0.268);
    b.span("steel", -0.13, 0.77, -0.32, -0.07, 0.86, -0.3);
    b.span("steel", -0.22, 0.77, -0.36, 0.02, 0.776, -0.22);
    b.rbox("steel", -0.1, 0.778, 0.08, 0.42, 0.01, 0.13, 0.004);
    b.cyl("brass", w / 2 - 0.35, 0.78, -0.25, 0.08, 0.02, { segments: 24 });
    b.beam("brass", new THREE.Vector3(w / 2 - 0.35, 0.78, -0.25), new THREE.Vector3(w / 2 - 0.45, 1.25, -0.2), 0.008);
    b.beam("brass", new THREE.Vector3(w / 2 - 0.45, 1.25, -0.2), new THREE.Vector3(w / 2 - 0.6, 1.22, 0.05), 0.008);
    b.cyl("brass", w / 2 - 0.6, 1.17, 0.05, 0.09, 0.12, { top: 0.04, segments: 20 });
    b.cyl("light", w / 2 - 0.6, 1.11, 0.05, 0.05, 0.005, { segments: 12 });
  });
}

export function officeChair(b: Builder, x: number, y: number, z: number, ry: number): void {
  b.at(x, y, z, ry, () => {
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      b.beam("steel", new THREE.Vector3(0, 0.08, 0), new THREE.Vector3(Math.sin(a) * 0.32, 0.05, Math.cos(a) * 0.32), 0.016);
      b.sphere("blackMetal", Math.sin(a) * 0.32, 0.03, Math.cos(a) * 0.32, 0.03, { segments: 8 });
    }
    b.cyl("steel", 0, 0.25, 0, 0.025, 0.36, { segments: 12 });
    b.rbox("leather", 0, 0.47, 0.02, 0.52, 0.08, 0.5, 0.035, { tint: 0x1c1714 });
    b.rbox("leather", 0, 0.82, -0.25, 0.5, 0.6, 0.08, 0.035, { tint: 0x1c1714, rx: -0.12 });
    for (const s of [-1, 1]) {
      b.beam("steel", new THREE.Vector3(s * 0.27, 0.45, -0.1), new THREE.Vector3(s * 0.27, 0.66, -0.05), 0.01);
      b.rbox("leather", s * 0.27, 0.67, 0.02, 0.06, 0.03, 0.3, 0.012, { tint: 0x1c1714 });
    }
  });
}

/** A power recliner in leather for the cinema. */
export function recliner(b: Builder, x: number, y: number, z: number, ry: number, tint: Tint = 0x3b2a22): void {
  b.at(x, y, z, ry, () => {
    b.rbox("leather", 0, 0.22, 0.02, 0.62, 0.38, 0.82, 0.05, { tint });
    b.rbox("leather", 0, 0.46, 0.08, 0.5, 0.14, 0.68, 0.06, { tint });
    b.rbox("leather", 0, 0.75, -0.32, 0.62, 0.75, 0.22, 0.08, { tint, rx: -0.2 });
    b.rbox("leather", 0, 1.08, -0.38, 0.5, 0.2, 0.18, 0.07, { tint, rx: -0.2 });
    for (const s of [-1, 1]) {
      b.rbox("leather", s * 0.38, 0.38, -0.02, 0.15, 0.56, 0.86, 0.06, { tint });
      b.cyl("steel", s * 0.38, 0.665, 0.25, 0.04, 0.01, { segments: 14 });
      b.cyl("glass", s * 0.38, 0.62, 0.25, 0.035, 0.09, { segments: 14, open: true });
    }
  });
}
