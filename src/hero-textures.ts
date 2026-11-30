import * as THREE from "three";

/**
 * Procedural textures for the hero's outfit. Each kind is drawn twice with the same random sequence:
 * once as an sRGB colour map and once as a height field that becomes a tangent-space normal map.
 * Tiling textures repeat every 1/12 m to match the metric UVs of the character tubes.
 */
export type HeroTexture = "tunic" | "linen" | "wool" | "tooled" | "leather" | "fur" | "hair" | "shield";

type Painter = (ctx: CanvasRenderingContext2D, size: number, height: boolean, random: () => number) => void;

function generator(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

/** Draws `paint` at the nine tile offsets so shapes crossing an edge continue on the opposite side. */
function wrapped(ctx: CanvasRenderingContext2D, size: number, paint: () => void): void {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
    ctx.save();
    ctx.translate(dx, dy);
    paint();
    ctx.restore();
  }
}

/** Plain weave: each cell shows the warp or the weft thread on top, with fibre fuzz and per-thread hue. */
function weave(threads: number, base: [number, number, number], variation: number): Painter {
  return (ctx, size, height, random) => {
    const cell = size / threads;
    const tone = Array.from({ length: threads * 2 }, () => 1 + (random() - 0.5) * variation);
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = Math.floor(x / cell), j = Math.floor(y / cell);
      const fx = (x % cell) / cell, fy = (y % cell) / cell;
      const warpOnTop = (i + j) % 2 === 0;
      // Thread cross-section: round across the thread, dipping where it passes under the other.
      const across = warpOnTop ? fx : fy;
      const along = warpOnTop ? fy : fx;
      const profile = Math.sin(across * Math.PI) ** 0.6 * (0.75 + 0.25 * Math.sin(along * Math.PI));
      const fuzz = random();
      const k = (y * size + x) * 4;
      if (height) {
        const v = 40 + profile * 190 + (fuzz - 0.5) * 30;
        image.data[k] = image.data[k + 1] = image.data[k + 2] = v;
      } else {
        const shade = (0.55 + 0.5 * profile) * tone[warpOnTop ? i : threads + j] * (0.94 + fuzz * 0.12);
        image.data[k] = base[0] * shade; image.data[k + 1] = base[1] * shade; image.data[k + 2] = base[2] * shade;
      }
      image.data[k + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  };
}

/** Knitted rib running along the leg, for the wool leggings. */
const wool: Painter = (ctx, size, height, random) => {
  const image = ctx.createImageData(size, size);
  const ribs = 22;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * ribs, v = y / size * ribs * 2;
    const rib = Math.abs(Math.sin(u * Math.PI));
    const loop = 0.65 + 0.35 * Math.abs(Math.sin(v * Math.PI + (Math.floor(u) % 2) * 1.2));
    const fuzz = random();
    const h = rib * loop;
    const k = (y * size + x) * 4;
    if (height) image.data[k] = image.data[k + 1] = image.data[k + 2] = 30 + h * 200 + (fuzz - 0.5) * 25;
    else {
      const s = 0.72 + 0.32 * h + (fuzz - 0.5) * 0.08;
      image.data[k] = 104 * s; image.data[k + 1] = 90 * s; image.data[k + 2] = 72 * s;
    }
    image.data[k + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
};

/** Mottled hide with pores and creases; also the base of the tooled leather. */
function hide(ctx: CanvasRenderingContext2D, size: number, height: boolean, random: () => number, base: string): void {
  ctx.fillStyle = height ? "#8a8a8a" : base;
  ctx.fillRect(0, 0, size, size);
  // Both passes must draw the same random numbers so colour and relief line up.
  for (let i = 0; i < 2600; i++) {
    const x = random() * size, y = random() * size, r = 2 + random() * 26;
    const dark = random() < 0.5, alpha = 0.025 + random() * 0.04;
    ctx.fillStyle = height ? `rgba(${dark ? "60,60,60" : "170,170,170"},0.05)` : `rgba(${dark ? "20,10,4" : "255,230,200"},${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Pores.
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = height ? "rgba(40,40,40,0.5)" : "rgba(30,16,8,0.22)";
    ctx.fillRect(random() * size, random() * size, 1.4, 1.4);
  }
  // Creases from use.
  ctx.lineCap = "round";
  for (let i = 0; i < 70; i++) {
    const x = random() * size, y = random() * size;
    ctx.strokeStyle = height ? "rgba(50,50,50,0.5)" : "rgba(25,12,6,0.25)";
    ctx.lineWidth = 0.8 + random() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + (random() - 0.5) * 40, y + (random() - 0.5) * 20, x + (random() - 0.5) * 70, y + (random() - 0.5) * 30);
    ctx.stroke();
  }
}

/**
 * Hand-tooled leather: a raised vine of scrolls and leaves, cut outlines, and a stippled
 * (matted) background, darker in the recesses where dye and dirt collect.
 */
const tooled: Painter = (ctx, size, height, random) => {
  hide(ctx, size, height, random, "#6b4a31");
  const scrolls: { x: number; y: number; r: number; dir: number }[] = [];
  const leaves: { x: number; y: number; a: number; l: number }[] = [];
  const wave = (x: number, row: number) => row * size / 2 + size / 4 + Math.sin(x / size * Math.PI * 2 + row * Math.PI) * size * 0.11;
  for (let row = 0; row < 2; row++) {
    for (let c = 0; c < 4; c++) {
      const x = (c + 0.5) * size / 4;
      const up = (c + row) % 2 === 0 ? -1 : 1;
      scrolls.push({ x: x + size * 0.03, y: wave(x, row) + up * size * 0.085, r: size * (0.05 + random() * 0.012), dir: up });
      for (let l = 0; l < 2; l++) leaves.push({ x: x - size * 0.06 + l * size * 0.11, y: wave(x, row) - up * size * (0.05 + l * 0.01), a: -up * (0.7 + l * 0.6) + (random() - 0.5) * 0.3, l: size * (0.045 + random() * 0.015) });
    }
  }
  const stem = (row: number) => {
    ctx.beginPath();
    for (let x = -8; x <= size + 8; x += 4) {
      const y = wave(x, row);
      if (x === -8) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  };
  const spiral = (s: typeof scrolls[number]) => {
    ctx.beginPath();
    for (let t = 0; t <= 1; t += 0.02) {
      const a = t * Math.PI * 3.2 * s.dir;
      const r = s.r * (1 - t * 0.8);
      const x = s.x + Math.cos(a) * r, y = s.y + Math.sin(a) * r;
      if (t === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
  };
  const leaf = (l: typeof leaves[number]) => {
    ctx.beginPath();
    ctx.ellipse(l.x, l.y, l.l, l.l * 0.38, l.a, 0, Math.PI * 2);
  };
  // Matted background: dense stippling everywhere first, then the raised motif covers it.
  for (let i = 0; i < 16000; i++) {
    ctx.fillStyle = height ? "rgba(30,30,30,0.35)" : "rgba(28,14,6,0.16)";
    ctx.fillRect(random() * size, random() * size, 1.6, 1.6);
  }
  const raised = height ? "#d0d0d0" : "rgba(156,110,70,0.55)";
  const cut = height ? "#101010" : "rgba(26,12,5,0.85)";
  wrapped(ctx, size, () => {
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const pass of ["band", "cut"] as const) {
      ctx.strokeStyle = pass === "band" ? raised : cut;
      for (let row = 0; row < 2; row++) {
        stem(row);
        ctx.lineWidth = pass === "band" ? size * 0.034 : size * 0.006;
        ctx.stroke();
      }
      for (const s of scrolls) {
        spiral(s);
        ctx.lineWidth = pass === "band" ? size * 0.026 : size * 0.005;
        ctx.stroke();
      }
      for (const l of leaves) {
        leaf(l);
        if (pass === "band") { ctx.fillStyle = raised; ctx.fill(); }
        ctx.lineWidth = size * 0.005;
        if (pass === "cut") {
          ctx.stroke();
          // Centre vein.
          ctx.beginPath();
          ctx.moveTo(l.x - Math.cos(l.a) * l.l * 0.8, l.y - Math.sin(l.a) * l.l * 0.8);
          ctx.lineTo(l.x + Math.cos(l.a) * l.l * 0.8, l.y + Math.sin(l.a) * l.l * 0.8);
          ctx.lineWidth = size * 0.003;
          ctx.stroke();
        }
      }
    }
  });
  if (!height) {
    // Burnished highlights on the high points and a little scuffing.
    for (let i = 0; i < 300; i++) {
      ctx.strokeStyle = `rgba(210,170,120,${0.04 + random() * 0.06})`;
      ctx.lineWidth = 0.6 + random();
      const x = random() * size, y = random() * size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - 0.5) * 18, y + (random() - 0.5) * 6);
      ctx.stroke();
    }
  }
};

const leather: Painter = (ctx, size, height, random) => hide(ctx, size, height, random, "#ffffff");

/** Short, dense strands for alpha-tested fur shells. */
const fur: Painter = (ctx, size, height, random) => {
  ctx.clearRect(0, 0, size, size);
  if (height) { ctx.fillStyle = "#808080"; ctx.fillRect(0, 0, size, size); }
  ctx.lineCap = "round";
  for (let i = 0; i < 5200; i++) {
    const x = random() * size, y = random() * size, l = 6 + random() * 12, a = Math.PI / 2 + (random() - 0.5) * 0.9;
    const tone = 0.7 + random() * 0.5;
    ctx.strokeStyle = height ? `rgba(${200 * tone},${200 * tone},${200 * tone},0.9)` : `rgba(${168 * tone},${138 * tone},${86 * tone},1)`;
    ctx.lineWidth = 1.2 + random() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
};

/** Fine strands along v for hair clumps. */
const hair: Painter = (ctx, size, height, random) => {
  const image = ctx.createImageData(size, size);
  const phase = Array.from({ length: size }, () => random());
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const strand = 0.5 + 0.5 * Math.sin(x / size * Math.PI * 2 * 48 + phase[x] * 2);
    const v = 0.55 + 0.45 * strand * (0.8 + 0.2 * Math.sin(y / size * Math.PI * 6 + phase[x] * 6));
    const k = (y * size + x) * 4;
    const g = height ? 40 + v * 180 : 255 * (0.72 + 0.28 * v);
    image.data[k] = image.data[k + 1] = image.data[k + 2] = g;
    image.data[k + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
};

/**
 * The shield face (not tiling): four planks under painted linen, a deep green field with a
 * worn ochre border and a fir tree, the same emblem as the game's own badge.
 */
const shield: Painter = (ctx, size, height, random) => {
  const w = size, h = size;
  // Planks with grain.
  for (let p = 0; p < 4; p++) {
    const x0 = p * w / 4;
    ctx.fillStyle = height ? "#9a9a9a" : ["#7b5a3a", "#715234", "#80603e", "#6e4f33"][p];
    ctx.fillRect(x0, 0, w / 4, h);
    for (let i = 0; i < 60; i++) {
      const x = x0 + random() * w / 4;
      ctx.strokeStyle = height ? "rgba(60,60,60,0.35)" : `rgba(40,24,12,${0.1 + random() * 0.2})`;
      ctx.lineWidth = 0.6 + random() * 1.6;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + (random() - 0.5) * 10, h * 0.33, x + (random() - 0.5) * 10, h * 0.66, x + (random() - 0.5) * 6, h);
      ctx.stroke();
    }
    ctx.fillStyle = height ? "#202020" : "rgba(20,12,6,0.8)";
    ctx.fillRect(x0 - 1.5, 0, 3, h);
  }
  // Paint.
  const paint = (style: string) => { ctx.fillStyle = height ? "#c4c4c4" : style; };
  paint("#2c4430");
  ctx.fillRect(w * 0.03, h * 0.02, w * 0.94, h * 0.96);
  ctx.strokeStyle = height ? "#d8d8d8" : "#b48d47";
  ctx.lineWidth = w * 0.05;
  ctx.strokeRect(w * 0.1, h * 0.08, w * 0.8, h * 0.84);
  // Fir tree emblem with a trunk, outlined.
  const tree = () => {
    ctx.beginPath();
    const cx = w / 2;
    const tiers = [[0.2, 0.36, 0.12], [0.3, 0.5, 0.17], [0.42, 0.66, 0.22]];
    for (const [top, bottom, half] of tiers) {
      ctx.moveTo(cx, h * top);
      ctx.lineTo(cx + w * half, h * bottom);
      ctx.lineTo(cx - w * half, h * bottom);
      ctx.closePath();
    }
    ctx.rect(cx - w * 0.035, h * 0.66, w * 0.07, h * 0.12);
  };
  tree();
  ctx.fillStyle = height ? "#e0e0e0" : "#c9a457";
  ctx.fill();
  ctx.strokeStyle = height ? "#6a6a6a" : "#1d2a1d";
  ctx.lineWidth = w * 0.012;
  tree();
  ctx.stroke();
  // Wear: chips and scratches through the paint to the wood.
  for (let i = 0; i < 140; i++) {
    const x = random() * w, y = random() * h;
    const edge = Math.min(x, w - x, y, h - y) < w * 0.12 || random() < 0.35;
    if (!edge) continue;
    ctx.fillStyle = height ? "rgba(110,110,110,0.9)" : "rgba(112,80,50,0.85)";
    ctx.beginPath();
    ctx.ellipse(x, y, 2 + random() * 9, 1 + random() * 4, random() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 40; i++) {
    const x = random() * w, y = random() * h;
    ctx.strokeStyle = height ? "rgba(80,80,80,0.8)" : "rgba(150,120,85,0.6)";
    ctx.lineWidth = 0.8 + random();
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (random() - 0.5) * 60, y + (random() - 0.5) * 25);
    ctx.stroke();
  }
};

const PAINTERS: Record<HeroTexture, { size: number; paint: Painter; strength: number }> = {
  tunic: { size: 512, paint: weave(26, [64, 92, 50], 0.22), strength: 2.4 },
  linen: { size: 256, paint: weave(24, [200, 186, 158], 0.08), strength: 1.2 },
  wool: { size: 256, paint: wool, strength: 1.6 },
  tooled: { size: 512, paint: tooled, strength: 3.2 },
  leather: { size: 256, paint: leather, strength: 1.8 },
  fur: { size: 256, paint: fur, strength: 1.4 },
  hair: { size: 128, paint: hair, strength: 2.2 },
  shield: { size: 512, paint: shield, strength: 2.6 },
};

const cache = new Map<HeroTexture, { map: THREE.Texture; normalMap: THREE.Texture }>();

export function heroTexture(kind: HeroTexture): { map: THREE.Texture; normalMap: THREE.Texture } {
  const cached = cache.get(kind);
  if (cached) return cached;
  const { size, paint, strength } = PAINTERS[kind];
  const draw = (height: boolean) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext("2d", { willReadFrequently: height });
    if (!ctx) throw new Error("Hjältens texturer kräver en 2D-canvas.");
    paint(ctx, size, height, generator(97 + kind.length * 131));
    return { canvas, ctx };
  };
  const color = draw(false);
  const relief = draw(true).ctx.getImageData(0, 0, size, size).data;
  const data = new Uint8Array(size * size * 4);
  const h = (x: number, y: number) => relief[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255;
  const n = new THREE.Vector3();
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
    const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
    n.set(-dx, dy, 1).normalize();
    // Canvas row 0 is the top of the image (v = 1), data row 0 is v = 0.
    const i = ((size - 1 - y) * size + x) * 4;
    data[i] = (n.x * 0.5 + 0.5) * 255;
    data[i + 1] = (n.y * 0.5 + 0.5) * 255;
    data[i + 2] = (n.z * 0.5 + 0.5) * 255;
    data[i + 3] = 255;
  }
  const map = new THREE.CanvasTexture(color.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const normalMap = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  for (const texture of [map, normalMap]) {
    texture.wrapS = texture.wrapT = kind === "shield" ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    texture.anisotropy = 8;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
  }
  const result = { map, normalMap };
  cache.set(kind, result);
  return result;
}
