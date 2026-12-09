// The Shapes and Poster heroes: a game's art rebuilt from simple opaque shapes by shape
// fitting. Each new shape is the best of many random tries, then nudged while that brings the
// picture closer to the art. Pure functions on RGBA pixels, so they run in a worker and in tests.
// Tried on real art first: see docs/experiments/shapes/README.md.
import type { Pixels } from "./convert";

export type ShapeStyle = "shapes" | "poster";
type ShapeType = "circle" | "rect" | "triangle" | "semicircle" | "star";

interface Settings {
  types: ShapeType[];
  shapes: number;
  /** Random tries per shape. */
  candidates: number;
  /** Nudges without improvement before a shape is placed. */
  patience: number;
}

/** Approved 9 December 2026: rectangles at 300 shapes, and a mix at about 50 with a deep search. Free colours for both. */
export const STYLES: Record<ShapeStyle, Settings> = {
  shapes: { types: ["rect"], shapes: 300, candidates: 64, patience: 120 },
  poster: { types: ["circle", "rect", "triangle", "semicircle", "star"], shapes: 50, candidates: 512, patience: 500 },
};

/** Working width: small, since shapes do not need fine pixels; the SVG scales up. */
export const SHAPES_WIDTH = 200;

/** The widest the art is used at. The hero is about 1.4:1 on a phone, so wider art (Steam's key art is about 3:1) is cropped to its centre. */
export const SHAPES_ASPECT = 1.6;

/** The centre of an image, no wider than `aspect`. */
export function centreCrop(width: number, height: number, aspect: number): { sx: number; sy: number; sw: number; sh: number } {
  const sw = Math.min(width, Math.round(height * aspect));
  return { sx: Math.round((width - sw) / 2), sy: 0, sw, sh: height };
}

interface Shape {
  type: ShapeType;
  p: number[];
}

/** Seeded random, so the same art always gives the same picture. */
export function rng(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Area-average downscale to `w` wide, as RGB floats. */
export function resizeRgb(img: Pixels, w: number): { w: number; h: number; px: Float32Array } {
  const width = Math.min(w, img.width);
  const scale = img.width / width;
  const h = Math.max(1, Math.round(img.height / scale));
  const px = new Float32Array(width * h * 3);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * scale);
    const y1 = Math.min(img.height, Math.max(y0 + 1, Math.floor((y + 1) * scale)));
    for (let x = 0; x < width; x++) {
      const x0 = Math.floor(x * scale);
      const x1 = Math.min(img.width, Math.max(x0 + 1, Math.floor((x + 1) * scale)));
      let r = 0,
        g = 0,
        b = 0,
        n = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * img.width + xx) * 4;
          r += img.data[i];
          g += img.data[i + 1];
          b += img.data[i + 2];
          n++;
        }
      const o = (y * width + x) * 3;
      px[o] = r / n;
      px[o + 1] = g / n;
      px[o + 2] = b / n;
    }
  }
  return { w: width, h, px };
}

function randomShape(type: ShapeType, W: number, H: number, rand: () => number): Shape {
  const x = rand() * W,
    y = rand() * H;
  const s = 2 + rand() * Math.min(W, H) * 0.35;
  const a = rand() * Math.PI * 2;
  if (type === "triangle")
    return { type, p: [x, y, x + (rand() - 0.5) * 2 * s, y + (rand() - 0.5) * 2 * s, x + (rand() - 0.5) * 2 * s, y + (rand() - 0.5) * 2 * s] };
  if (type === "rect") return { type, p: [x, y, s * (0.3 + rand()), s * (0.3 + rand()), a] };
  return { type, p: [x, y, s, a] };
}

function mutate(sh: Shape, W: number, H: number, rand: () => number): Shape {
  const p = sh.p.slice();
  const i = Math.floor(rand() * p.length);
  const g = () => (rand() + rand() + rand() - 1.5) * 2;
  const angle = sh.type === "rect" ? 4 : sh.type === "triangle" ? -1 : 3;
  if (i === angle) p[i] += g() * 0.35;
  else if (sh.type !== "triangle" && i >= 2) p[i] = Math.max(1, p[i] + g() * W * 0.04);
  else p[i] += g() * W * 0.05;
  p[0] = Math.min(W, Math.max(0, p[0]));
  p[1] = Math.min(H, Math.max(0, p[1]));
  return { type: sh.type, p };
}

export function polygon(sh: Shape): [number, number][] {
  const p = sh.p;
  switch (sh.type) {
    case "triangle":
      return [
        [p[0], p[1]],
        [p[2], p[3]],
        [p[4], p[5]],
      ];
    case "rect": {
      const [x, y, w, h, a] = p;
      const c = Math.cos(a),
        s = Math.sin(a);
      return [
        [-w, -h],
        [w, -h],
        [w, h],
        [-w, h],
      ].map(([u, v]) => [x + (u * c - v * s) / 2, y + (u * s + v * c) / 2]);
    }
    case "circle":
      return Array.from({ length: 20 }, (_, k) => [p[0] + p[2] * Math.cos((k / 20) * Math.PI * 2), p[1] + p[2] * Math.sin((k / 20) * Math.PI * 2)]);
    case "semicircle":
      return Array.from({ length: 12 }, (_, k) => {
        const t = p[3] + (k / 11) * Math.PI;
        return [p[0] + p[2] * Math.cos(t), p[1] + p[2] * Math.sin(t)];
      });
    case "star":
      return Array.from({ length: 10 }, (_, k) => {
        const t = p[3] + (k / 10) * Math.PI * 2;
        const r = k % 2 ? p[2] * 0.42 : p[2];
        return [p[0] + r * Math.cos(t), p[1] + r * Math.sin(t)];
      });
  }
}

/** Scanline fill sampled at pixel centres: flat [y, x0, x1, ...] spans, clipped to the canvas. */
export function spans(poly: [number, number][], W: number, H: number): number[] {
  let minY = Infinity,
    maxY = -Infinity;
  for (const [, y] of poly) {
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const out: number[] = [];
  const xs: number[] = [];
  const ya = Math.max(0, Math.ceil(minY - 0.5)),
    yb = Math.min(H - 1, Math.floor(maxY - 0.5));
  for (let y = ya; y <= yb; y++) {
    const cy = y + 0.5;
    xs.length = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [x1, y1] = poly[i],
        [x2, y2] = poly[j];
      if (y1 <= cy !== y2 <= cy) xs.push(x1 + ((cy - y1) / (y2 - y1)) * (x2 - x1));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.max(0, Math.ceil(xs[k] - 0.5)),
        x1 = Math.min(W - 1, Math.floor(xs[k + 1] - 0.5));
      if (x1 >= x0) out.push(y, x0, x1);
    }
  }
  return out;
}

export interface Placed {
  shape: Shape;
  colour: [number, number, number];
}

/** Fits shapes to the art. Returns the background, the shapes in order, and the working size. */
export function fitShapes(img: Pixels, style: ShapeStyle, seed = 1): { W: number; H: number; bg: [number, number, number]; shapes: Placed[] } {
  const set = STYLES[style];
  const { w: W, h: H, px: T } = resizeRgb(img, SHAPES_WIDTH);
  const rand = rng(seed);
  const cur = new Float32Array(T.length);
  const n = T.length / 3;
  const mean = [0, 0, 0];
  for (let i = 0; i < T.length; i += 3) {
    mean[0] += T[i];
    mean[1] += T[i + 1];
    mean[2] += T[i + 2];
  }
  const bg = mean.map((v) => Math.round(v / n)) as [number, number, number];
  for (let i = 0; i < cur.length; i += 3) {
    cur[i] = bg[0];
    cur[i + 1] = bg[1];
    cur[i + 2] = bg[2];
  }

  // Change in squared error if the spans took their best (mean) colour, and that colour.
  const score = (sp: number[]): { delta: number; colour: [number, number, number] } | null => {
    let c = 0,
      s0 = 0,
      s1 = 0,
      s2 = 0,
      q = 0,
      old = 0;
    for (let k = 0; k < sp.length; k += 3) {
      const row = sp[k] * W;
      for (let x = sp[k + 1]; x <= sp[k + 2]; x++) {
        const i = (row + x) * 3;
        const t0 = T[i],
          t1 = T[i + 1],
          t2 = T[i + 2];
        s0 += t0;
        s1 += t1;
        s2 += t2;
        q += t0 * t0 + t1 * t1 + t2 * t2;
        old += (t0 - cur[i]) ** 2 + (t1 - cur[i + 1]) ** 2 + (t2 - cur[i + 2]) ** 2;
        c++;
      }
    }
    if (!c) return null;
    const colour = [s0 / c, s1 / c, s2 / c].map((v) => Math.round(Math.min(255, Math.max(0, v)))) as [number, number, number];
    const err = q - 2 * (colour[0] * s0 + colour[1] * s1 + colour[2] * s2) + c * (colour[0] ** 2 + colour[1] ** 2 + colour[2] ** 2);
    return { delta: err - old, colour };
  };

  const placed: Placed[] = [];
  for (let s = 0; s < set.shapes; s++) {
    let best: { shape: Shape; delta: number; colour: [number, number, number] } | null = null;
    for (let c = 0; c < set.candidates; c++) {
      const shape = randomShape(set.types[Math.floor(rand() * set.types.length)], W, H, rand);
      const r = score(spans(polygon(shape), W, H));
      if (r && (!best || r.delta < best.delta)) best = { shape, ...r };
    }
    if (!best) continue;
    for (let age = 0; age < set.patience; age++) {
      const shape = mutate(best.shape, W, H, rand);
      const r = score(spans(polygon(shape), W, H));
      if (r && r.delta < best.delta) {
        best = { shape, ...r };
        age = 0;
      }
    }
    if (best.delta >= 0) continue; // nothing helps any more
    const sp = spans(polygon(best.shape), W, H);
    for (let k = 0; k < sp.length; k += 3)
      for (let x = sp[k + 1]; x <= sp[k + 2]; x++) {
        const i = (sp[k] * W + x) * 3;
        cur[i] = best.colour[0];
        cur[i + 1] = best.colour[1];
        cur[i + 2] = best.colour[2];
      }
    placed.push({ shape: best.shape, colour: best.colour });
  }
  return { W, H, bg, shapes: placed };
}

const hex = (c: number[]) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const num = (v: number) => String(Math.round(v * 10) / 10);

/** The fitted shapes as a small SVG: circles and semicircles as arcs, the rest as polygons. */
export function shapesSvg({ W, H, bg, shapes }: ReturnType<typeof fitShapes>): string {
  const body = shapes
    .map(({ shape: sh, colour }) => {
      const f = hex(colour);
      if (sh.type === "circle") return `<circle cx="${num(sh.p[0])}" cy="${num(sh.p[1])}" r="${num(sh.p[2])}" fill="${f}"/>`;
      if (sh.type === "semicircle") {
        const [x, y, r, a] = sh.p;
        const x1 = x + r * Math.cos(a),
          y1 = y + r * Math.sin(a),
          x2 = x - r * Math.cos(a),
          y2 = y - r * Math.sin(a);
        return `<path d="M${num(x1)} ${num(y1)}A${num(r)} ${num(r)} 0 0 1 ${num(x2)} ${num(y2)}Z" fill="${f}"/>`;
      }
      return `<polygon points="${polygon(sh)
        .map(([x, y]) => `${num(x)} ${num(y)}`)
        .join(" ")}" fill="${f}"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><rect width="${W}" height="${H}" fill="${hex(bg)}"/>${body}</svg>`;
}

export function drawShapes(img: Pixels, style: ShapeStyle): string {
  return shapesSvg(fitShapes(img, style));
}
