import * as THREE from "three";
import { canvasTexture, compose, random, registerMaterial } from "./mansion-kit";
import type { Builder, Mat } from "./mansion-kit";

/**
 * Art and textiles for Villa Granås, painted once on canvas atlases: sixteen original abstract and
 * landscape paintings, and four rugs. Every piece samples its own cell of the atlas.
 */

const ART_CELLS = 4;
let artMat: Mat | null = null;
let rugMat: Mat | null = null;

type Paint = (c: CanvasRenderingContext2D, s: number, rng: () => number) => void;

function canvasWeave(c: CanvasRenderingContext2D, s: number, rng: () => number): void {
  // Linen canvas texture shows faintly through the paint.
  c.globalAlpha = 0.06;
  for (let i = 0; i < s; i += 2) {
    c.fillStyle = rng() < 0.5 ? "#000" : "#fff";
    c.fillRect(i, 0, 1, s);
    c.fillRect(0, i, s, 1);
  }
  c.globalAlpha = 1;
}

function brush(c: CanvasRenderingContext2D, x: number, y: number, len: number, width: number, angle: number, color: string, rng: () => number): void {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  for (let k = 0; k < 14; k++) {
    c.globalAlpha = 0.08 + rng() * 0.18;
    c.fillStyle = color;
    c.fillRect(-len / 2 + rng() * 6, -width / 2 + (k / 14) * width, len - rng() * 12, width / 14 + 1);
  }
  c.restore();
  c.globalAlpha = 1;
}

const PAINTINGS: Paint[] = [
  // Colour fields with soft edges.
  (c, s, rng) => {
    c.fillStyle = "#6e2a22"; c.fillRect(0, 0, s, s);
    for (const [y, h, col] of [[0.08, 0.42, "#c9772f"], [0.56, 0.36, "#3b1714"]] as const) {
      for (let i = 0; i < 40; i++) brush(c, s / 2, s * (y + h / 2), s * 0.84, s * h, (rng() - 0.5) * 0.01, col, rng);
    }
  },
  (c, s, rng) => {
    c.fillStyle = "#1d2b3a"; c.fillRect(0, 0, s, s);
    for (const [y, h, col] of [[0.1, 0.25, "#4f6d86"], [0.4, 0.5, "#162231"]] as const) {
      for (let i = 0; i < 40; i++) brush(c, s / 2, s * (y + h / 2), s * 0.8, s * h, (rng() - 0.5) * 0.01, col, rng);
    }
  },
  // Minimal landscape: a horizon over still water.
  (c, s, rng) => {
    const g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, "#c9cfd0"); g.addColorStop(0.55, "#e8dcc6"); g.addColorStop(0.56, "#8b9590"); g.addColorStop(1, "#4e5a58");
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    c.fillStyle = "#59645f";
    c.beginPath(); c.moveTo(0, s * 0.56);
    for (let x = 0; x <= s; x += 8) c.lineTo(x, s * (0.5 - 0.06 * Math.sin(x / s * 5 + 1) * Math.sin(x / s * 13) - rng() * 0.004));
    c.lineTo(s, s * 0.56); c.fill();
    for (let i = 0; i < 60; i++) { c.fillStyle = `rgba(255,255,255,${rng() * 0.08})`; c.fillRect(rng() * s, s * (0.58 + rng() * 0.4), rng() * s * 0.3, 1); }
  },
  // Gestural black strokes on cream.
  (c, s, rng) => {
    c.fillStyle = "#ece4d4"; c.fillRect(0, 0, s, s);
    c.strokeStyle = "#141414"; c.lineCap = "round";
    for (let i = 0; i < 7; i++) {
      c.lineWidth = 6 + rng() * 26;
      c.globalAlpha = 0.85;
      c.beginPath();
      c.moveTo(rng() * s, rng() * s);
      c.bezierCurveTo(rng() * s, rng() * s, rng() * s, rng() * s, rng() * s, rng() * s);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.fillStyle = "#b8382a"; c.beginPath(); c.arc(s * 0.68, s * 0.32, s * 0.07, 0, Math.PI * 2); c.fill();
  },
  // Geometric: circles and a bar.
  (c, s) => {
    c.fillStyle = "#e4ddd0"; c.fillRect(0, 0, s, s);
    c.fillStyle = "#d58b3a"; c.beginPath(); c.arc(s * 0.38, s * 0.42, s * 0.24, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#24333f"; c.beginPath(); c.arc(s * 0.62, s * 0.58, s * 0.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#8f3328"; c.fillRect(s * 0.1, s * 0.82, s * 0.8, s * 0.04);
  },
  // Forest at dusk.
  (c, s, rng) => {
    const g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, "#2a3545"); g.addColorStop(0.6, "#b87a52"); g.addColorStop(1, "#2a2420");
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 70; i++) {
      const x = rng() * s, h = s * (0.25 + rng() * 0.45), w = s * (0.02 + rng() * 0.04);
      c.fillStyle = `rgba(20,24,20,${0.6 + rng() * 0.4})`;
      c.beginPath(); c.moveTo(x, s * 0.95 - h); c.lineTo(x - w, s * 0.95); c.lineTo(x + w, s * 0.95); c.fill();
    }
    c.fillStyle = "#16140f"; c.fillRect(0, s * 0.93, s, s * 0.07);
  },
  // Blue abstract with gold leaf.
  (c, s, rng) => {
    c.fillStyle = "#183a5a"; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 90; i++) brush(c, rng() * s, rng() * s, s * (0.2 + rng() * 0.5), s * (0.03 + rng() * 0.08), rng() * Math.PI, ["#2e5f8a", "#0f2740", "#5e8db3"][Math.floor(rng() * 3)], rng);
    for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(214,175,95,${0.5 + rng() * 0.5})`; c.fillRect(s * (0.55 + rng() * 0.25), s * (0.1 + rng() * 0.8), s * 0.04, s * 0.04); }
  },
  // Pale grid study.
  (c, s, rng) => {
    c.fillStyle = "#f0ebe1"; c.fillRect(0, 0, s, s);
    c.strokeStyle = "rgba(90,80,70,0.35)"; c.lineWidth = 1.5;
    for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo(s * i / 12 + (rng() - 0.5) * 2, s * 0.06); c.lineTo(s * i / 12, s * 0.94); c.stroke(); c.beginPath(); c.moveTo(s * 0.06, s * i / 12); c.lineTo(s * 0.94, s * i / 12 + (rng() - 0.5) * 2); c.stroke(); }
    for (let i = 0; i < 9; i++) { c.fillStyle = ["#c9b18a", "#9fb1b4", "#d6a58c"][i % 3]; c.fillRect(s * (Math.floor(rng() * 11) + 0.5) / 12, s * (Math.floor(rng() * 11) + 0.5) / 12, s / 12, s / 12); }
  },
  // Sea and sky in broad bands.
  (c, s, rng) => {
    for (const [y, h, col] of [[0, 0.45, "#a9b9c0"], [0.45, 0.12, "#5d7684"], [0.57, 0.43, "#26394a"]] as const) {
      c.fillStyle = col; c.fillRect(0, s * y, s, s * h + 1);
      for (let i = 0; i < 30; i++) brush(c, s / 2, s * (y + h * rng()), s * 1.1, s * 0.02, (rng() - 0.5) * 0.02, i % 2 ? "#ffffff" : "#1a2530", rng);
    }
  },
  // Ochre and charcoal arcs.
  (c, s) => {
    c.fillStyle = "#c79a4a"; c.fillRect(0, 0, s, s);
    c.strokeStyle = "#2b2622";
    for (let i = 0; i < 6; i++) { c.lineWidth = s * 0.025; c.beginPath(); c.arc(s * 0.5, s * 1.05, s * (0.25 + i * 0.1), Math.PI, Math.PI * 2); c.stroke(); }
  },
  // Green field with a white mark.
  (c, s, rng) => {
    c.fillStyle = "#3d5a45"; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 60; i++) brush(c, rng() * s, rng() * s, s * 0.6, s * 0.06, (rng() - 0.5) * 0.4, rng() < 0.5 ? "#2c4434" : "#5d7a5e", rng);
    brush(c, s * 0.5, s * 0.5, s * 0.5, s * 0.06, -0.6, "#f2ede2", rng);
    brush(c, s * 0.5, s * 0.5, s * 0.5, s * 0.06, -0.6, "#f2ede2", rng);
  },
  // Rose and grey diptych.
  (c, s, rng) => {
    c.fillStyle = "#c99a92"; c.fillRect(0, 0, s / 2, s);
    c.fillStyle = "#7d8288"; c.fillRect(s / 2, 0, s / 2, s);
    for (let i = 0; i < 40; i++) brush(c, rng() * s, rng() * s, s * 0.3, s * 0.02, rng() * Math.PI, "#ffffff", rng);
    c.fillStyle = "#e9e1d4"; c.fillRect(s / 2 - 3, 0, 6, s);
  },
  // Mountain at dawn.
  (c, s, rng) => {
    const g = c.createLinearGradient(0, 0, 0, s);
    g.addColorStop(0, "#f2c7a5"); g.addColorStop(0.7, "#9fa9c0"); g.addColorStop(1, "#5c657d");
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    for (const [base, col, amp] of [[0.62, "#8a90a6", 0.2], [0.74, "#5e6580", 0.12], [0.86, "#3a3f55", 0.08]] as const) {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, s);
      for (let x = 0; x <= s; x += 6) c.lineTo(x, s * (base - amp * Math.abs(Math.sin(x / s * 3.1 + base * 7)) * (0.6 + 0.4 * Math.sin(x / s * 11)) - rng() * 0.004));
      c.lineTo(s, s); c.fill();
    }
  },
  // Monochrome texture study.
  (c, s, rng) => {
    c.fillStyle = "#e6e2db"; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(40,38,36,${rng() * 0.12})`; const r = rng() * 6; c.beginPath(); c.arc(rng() * s, rng() * s, r, 0, Math.PI * 2); c.fill(); }
    c.fillStyle = "#1d1c1b"; c.fillRect(s * 0.18, s * 0.2, s * 0.08, s * 0.6);
  },
  // Red square on deep blue.
  (c, s, rng) => {
    c.fillStyle = "#13213a"; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 30; i++) brush(c, s * 0.52, s * 0.48, s * 0.48, s * 0.48, (rng() - 0.5) * 0.02, "#a52a23", rng);
  },
  // Birch trunks.
  (c, s, rng) => {
    c.fillStyle = "#d9d6cb"; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 9; i++) {
      const x = rng() * s, w = s * (0.02 + rng() * 0.04);
      c.fillStyle = "#f6f4ee"; c.fillRect(x, 0, w, s);
      for (let k = 0; k < 18; k++) { c.fillStyle = "#26231f"; c.fillRect(x, rng() * s, w * (0.3 + rng() * 0.7), 2 + rng() * 5); }
    }
    c.fillStyle = "rgba(120,140,90,0.35)"; c.fillRect(0, s * 0.85, s, s * 0.15);
  },
];

/** The shared painting atlas material. */
export function art(): Mat {
  if (artMat) return artMat;
  const cell = 512, size = cell * ART_CELLS;
  const map = canvasTexture(size, size, c => {
    PAINTINGS.forEach((paint, i) => {
      const x = (i % ART_CELLS) * cell, y = Math.floor(i / ART_CELLS) * cell;
      c.save();
      c.translate(x, y);
      c.beginPath(); c.rect(0, 0, cell, cell); c.clip();
      paint(c, cell, random(900 + i * 31));
      canvasWeave(c, cell, random(i));
      c.restore();
    });
  });
  artMat = registerMaterial("art", new THREE.MeshStandardMaterial({ map, roughness: 0.78, vertexColors: true }));
  return artMat;
}

function artCell(index: number): [number, number, number, number] {
  const i = index % PAINTINGS.length;
  const u0 = (i % ART_CELLS) / ART_CELLS, v1 = 1 - Math.floor(i / ART_CELLS) / ART_CELLS;
  return [u0 + 0.004, v1 - 1 / ART_CELLS + 0.004, u0 + 1 / ART_CELLS - 0.004, v1 - 0.004];
}

/** A framed painting hung on a wall; the canvas faces +Z in the given frame. */
export function painting(b: Builder, x: number, y: number, z: number, ry: number, w: number, h: number, index: number, frame: "gold" | "black" | "oak" | "float" = "float"): void {
  b.at(x, y, z, ry, () => {
    if (frame === "float") {
      // A shadow-gap float frame in black.
      b.span("blackMetal", -w / 2 - 0.03, -h / 2 - 0.03, 0, w / 2 + 0.03, h / 2 + 0.03, 0.045, { tint: 0x222222 });
      b.span("matte", -w / 2, -h / 2, 0.01, w / 2, h / 2, 0.05, { tint: 0xe9e3d6 });
    } else {
      const m: Mat = frame === "gold" ? "gold" : frame === "oak" ? "oak" : "blackMetal";
      const f = frame === "gold" ? 0.09 : 0.045;
      b.span(m, -w / 2 - f, h / 2, 0, w / 2 + f, h / 2 + f, 0.06);
      b.span(m, -w / 2 - f, -h / 2 - f, 0, w / 2 + f, -h / 2, 0.06);
      b.span(m, -w / 2 - f, -h / 2, 0, -w / 2, h / 2, 0.06);
      b.span(m, w / 2, -h / 2, 0, w / 2 + f, h / 2, 0.06);
      if (frame === "gold") {
        const shadow = new THREE.Color().setScalar(0.85);
        b.span(m, -w / 2 - 0.02, h / 2 - 0.02, 0.05, w / 2 + 0.02, h / 2, 0.075, { tint: shadow });
        b.span(m, -w / 2 - 0.02, -h / 2, 0.05, w / 2 + 0.02, -h / 2 + 0.02, 0.075, { tint: shadow });
      }
      b.span("matte", -w / 2, -h / 2, 0.005, w / 2, h / 2, 0.03, { tint: 0x30302c });
    }
    b.plane(art(), compose(0, 0, frame === "float" ? 0.0505 : 0.031, w, h, 1), { uv: "keep", uvRect: artCell(index) });
  });
}

/** Rug atlas material: medallion, abstract, banded and bordered. */
export function rugs(): Mat {
  if (rugMat) return rugMat;
  const s = 1024;
  const map = canvasTexture(s * 2, s * 2, c => {
    const cells: ((x: number, y: number, rng: () => number) => void)[] = [
      // Antique medallion rug in faded madder and indigo.
      (ox, oy, rng) => {
        c.fillStyle = "#7a2f2a"; c.fillRect(ox, oy, s, s);
        c.strokeStyle = "#e3d2b3"; c.lineWidth = 18; c.strokeRect(ox + 60, oy + 60, s - 120, s - 120);
        c.fillStyle = "#1f2c48"; c.fillRect(ox + 90, oy + 90, s - 180, s - 180);
        c.fillStyle = "#8d3b31"; c.fillRect(ox + 140, oy + 140, s - 280, s - 280);
        c.save(); c.translate(ox + s / 2, oy + s / 2);
        for (let k = 0; k < 6; k++) {
          c.rotate(Math.PI / 3);
          c.fillStyle = k % 2 ? "#d8c39a" : "#2a3a5a";
          c.beginPath(); c.ellipse(0, 110, 60, 160, 0, 0, Math.PI * 2); c.fill();
        }
        c.fillStyle = "#e9dcc0"; c.beginPath(); c.arc(0, 0, 90, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#7a2f2a"; c.beginPath(); c.arc(0, 0, 50, 0, Math.PI * 2); c.fill();
        c.restore();
        for (let i = 0; i < 400; i++) { c.fillStyle = ["#d8c39a", "#2a3a5a", "#5b6f4a"][i % 3]; c.globalAlpha = 0.7; c.fillRect(ox + 150 + rng() * (s - 300), oy + 150 + rng() * (s - 300), 8, 8); }
        c.globalAlpha = 1;
      },
      // Tone-on-tone wool rug: a carved topographic contour pattern in sand with a charcoal border.
      (ox, oy, rng) => {
        c.save();
        c.beginPath(); c.rect(ox, oy, s, s); c.clip();
        c.fillStyle = "#dcd3c3"; c.fillRect(ox, oy, s, s);
        const peaks = [0, 1, 2].map(() => ({ x: ox + s * (0.2 + rng() * 0.6), y: oy + s * (0.2 + rng() * 0.6), a: rng() * 6, b: rng() * 6 }));
        c.lineWidth = 4;
        for (const [i, p] of peaks.entries()) {
          for (let r = 24 + i * 9; r < s * 0.9; r += 30) {
            c.strokeStyle = r % 90 < 30 ? "#a89c88" : "#c3b8a5";
            c.beginPath();
            for (let k = 0; k <= 96; k++) {
              const t = k / 96 * Math.PI * 2;
              const rr = r * (1 + 0.16 * Math.sin(3 * t + p.a) + 0.07 * Math.sin(5 * t + p.b));
              const px = p.x + Math.cos(t) * rr, py = p.y + Math.sin(t) * rr * 0.8;
              if (k) c.lineTo(px, py); else c.moveTo(px, py);
            }
            c.stroke();
          }
        }
        c.strokeStyle = "#3c3a37"; c.lineWidth = 26; c.strokeRect(ox + 13, oy + 13, s - 26, s - 26);
        c.restore();
      },
      // Flat-weave bands.
      (ox, oy) => {
        const cols = ["#e8e1d4", "#5c6b6e", "#e8e1d4", "#b57b4e", "#e8e1d4", "#2e3436"];
        for (let i = 0; i < 24; i++) { c.fillStyle = cols[i % cols.length]; c.fillRect(ox, oy + i * s / 24, s, s / 24 + 1); }
      },
      // Plain wool with a fine border.
      (ox, oy) => {
        c.fillStyle = "#cfc4b2"; c.fillRect(ox, oy, s, s);
        c.strokeStyle = "#6d5a45"; c.lineWidth = 12; c.strokeRect(ox + 40, oy + 40, s - 80, s - 80);
        c.lineWidth = 3; c.strokeRect(ox + 66, oy + 66, s - 132, s - 132);
      },
    ];
    cells.forEach((draw, i) => {
      const ox = (i % 2) * s, oy = Math.floor(i / 2) * s;
      const rng = random(77 + i);
      draw(ox, oy, rng);
      // Pile: fine noise over everything.
      const img = c.getImageData(ox, oy, s, s);
      for (let k = 0; k < img.data.length; k += 4) {
        const n = (rng() - 0.5) * 22;
        img.data[k] += n; img.data[k + 1] += n; img.data[k + 2] += n;
      }
      c.putImageData(img, ox, oy);
    });
  });
  const normalMap = new THREE.TextureLoader().load(new URL("assets/mansion/carpet-normal.jpg", document.baseURI).href);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  rugMat = registerMaterial("rugs", new THREE.MeshStandardMaterial({ map, normalMap, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 1, vertexColors: true }));
  return rugMat;
}

export function rugCell(i: 0 | 1 | 2 | 3): [number, number, number, number] {
  const u0 = (i % 2) * 0.5, v1 = 1 - Math.floor(i / 2) * 0.5;
  return [u0, v1 - 0.5, u0 + 0.5, v1];
}

/** Sculpture on a plinth. */
export function sculpture(b: Builder, kind: number, x: number, y: number, z: number, scale = 1): void {
  const plinth = 1.0;
  // A recessed dark foot lifts the marble block off the floor.
  b.box("blackMetal", x, y + 0.025, z, 0.41 * scale, 0.05, 0.41 * scale);
  b.rbox("marble", x, y + 0.05 + (plinth - 0.05) / 2, z, 0.45 * scale, plinth - 0.05, 0.45 * scale, 0.01, { tint: 0xf4f1ec });
  const top = y + plinth;
  if (kind % 4 === 0) {
    const g = new THREE.TorusKnotGeometry(0.16 * scale, 0.035 * scale, 160, 14, 3, 5);
    b.add("bronze", g, compose(x, top + 0.24 * scale, z));
    g.dispose();
  } else if (kind % 4 === 1) {
    // Stacked river stones.
    const rng = random(kind * 13);
    let yy = top;
    for (let i = 0; i < 5; i++) {
      const r = (0.14 - i * 0.02) * scale;
      b.sphere("marbleBlack", x + (rng() - 0.5) * 0.02, yy + r * 0.45, z, r, { sy: 0.45, segments: 20 });
      yy += r * 0.9;
    }
  } else if (kind % 4 === 2) {
    b.lathe("ceramic", [[0, 0], [0.08, 0], [0.16, 0.12], [0.18, 0.28], [0.1, 0.46], [0.06, 0.52], [0.07, 0.56], [0, 0.56]].map(([r, h]) => [r * scale, h * scale] as [number, number]), x, top, z, { segments: 40, tint: 0x2f3b3d });
  } else {
    // An open bronze ring on edge.
    const g = new THREE.TorusGeometry(0.22 * scale, 0.04 * scale, 18, 48, Math.PI * 1.7);
    b.add("bronze", g, compose(x, top + 0.28 * scale, z, 1, 1, 1, 0, 0.5, 0.6));
    g.dispose();
  }
}

/** Vertical walnut slat panelling on a wall from (x0, z0) to (x1, z1), facing `nx, nz`. */
export function slatWall(b: Builder, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, nx: number, nz: number, mat: Mat = "walnut", gap = 0.06): void {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const ux = (x1 - x0) / length, uz = (z1 - z0) / length;
  b.box("matte", (x0 + x1) / 2 + nx * 0.005, (y0 + y1) / 2, (z0 + z1) / 2 + nz * 0.005, Math.abs(ux) * length + Math.abs(nx) * 0.01, y1 - y0, Math.abs(uz) * length + Math.abs(nz) * 0.01, { tint: 0x141210 });
  for (let t = gap / 2; t < length; t += gap) {
    const cx = x0 + ux * t + nx * 0.03, cz = z0 + uz * t + nz * 0.03;
    b.box(mat, cx, (y0 + y1) / 2, cz, Math.abs(ux) * (gap * 0.62) + Math.abs(nx) * 0.04, y1 - y0, Math.abs(uz) * (gap * 0.62) + Math.abs(nz) * 0.04, { turn: true, uvOffset: [t * 0.37, 0] });
  }
}

/** A stone or wood cladding slab on a wall face. */
export function clad(b: Builder, mat: Mat, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, nx: number, nz: number, depth = 0.03, tint?: THREE.ColorRepresentation): void {
  const length = Math.hypot(x1 - x0, z1 - z0);
  const ux = (x1 - x0) / length, uz = (z1 - z0) / length;
  b.box(mat, (x0 + x1) / 2 + nx * depth / 2, (y0 + y1) / 2, (z0 + z1) / 2 + nz * depth / 2, Math.abs(ux) * length + Math.abs(nx) * depth, y1 - y0, Math.abs(uz) * length + Math.abs(nz) * depth, { tint });
}
