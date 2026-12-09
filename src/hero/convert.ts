// The Converted hero (spec 2.5): smooth while keeping edges, reduce to a few flat colours,
// clean speckle, trace each region as a simplified polygon. The same pass supplies the
// palette. Pure functions on RGBA pixels, so they run in a worker and in tests.
// Tried on real RAWG art first: see docs/experiments/hero/README.md.
import ImageTracer from "imagetracerjs";
import { labToRgb, rgbToHex, rgbToLab, type Lab, type Rgb } from "../domain/colour";
import type { Cluster } from "../domain/palette";

export interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array; // RGBA
}

export interface ConvertOptions {
  /** Flat colours, 5 to 9. */
  colours: number;
  /** 1 keeps more detail, 3 is simpler. */
  simplify: number;
  /** Working width in pixels; 480 keeps the SVG inside 15 to 30 KB. */
  width?: number;
}

export interface Converted {
  svg: string;
  clusters: Cluster[];
}

const SIMPLIFY: Record<number, { ltres: number; pathomit: number; merge: number }> = {
  1: { ltres: 1, pathomit: 6, merge: 0.0002 },
  2: { ltres: 1.5, pathomit: 10, merge: 0.0004 },
  3: { ltres: 2.5, pathomit: 16, merge: 0.0008 },
};

/** Area-average downscale to `w` wide, as Lab. */
export function resizeToLab(img: Pixels, w: number): { w: number; h: number; lab: Float32Array } {
  w = Math.max(1, Math.min(w, img.width));
  const scale = img.width / w;
  const h = Math.max(1, Math.round(img.height / scale));
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const y0 = Math.min(img.height - 1, Math.floor(y * scale));
    const y1 = Math.min(img.height, Math.max(y0 + 1, Math.floor((y + 1) * scale)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.min(img.width - 1, Math.floor(x * scale));
      const x1 = Math.min(img.width, Math.max(x0 + 1, Math.floor((x + 1) * scale)));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * img.width + xx) * 4;
          r += img.data[i];
          g += img.data[i + 1];
          b += img.data[i + 2];
          n++;
        }
      out.set(rgbToLab([r / n, g / n, b / n]), (y * w + x) * 3);
    }
  }
  return { w, h, lab: out };
}

/** Bilateral filter in Lab: smooths texture, keeps edges. */
export function bilateral(lab: Float32Array, w: number, h: number, radius = 4, sigmaS = 3, sigmaR = 12): Float32Array {
  const out = new Float32Array(lab.length);
  const taps: [number, number, number][] = [];
  for (let dy = -radius; dy <= radius; dy++)
    for (let dx = -radius; dx <= radius; dx++) taps.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / (2 * sigmaS * sigmaS))]);
  const k = -1 / (2 * sigmaR * sigmaR);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const L = lab[i], A = lab[i + 1], B = lab[i + 2];
      let sL = 0, sA = 0, sB = 0, sw = 0;
      for (const [dx, dy, gs] of taps) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = (yy * w + xx) * 3;
        const d = (lab[j] - L) ** 2 + (lab[j + 1] - A) ** 2 + (lab[j + 2] - B) ** 2;
        const wt = gs * Math.exp(d * k);
        sL += wt * lab[j];
        sA += wt * lab[j + 1];
        sB += wt * lab[j + 2];
        sw += wt;
      }
      out[i] = sL / sw;
      out[i + 1] = sA / sw;
      out[i + 2] = sB / sw;
    }
  return out;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

/** k-means++ in Lab, seeded so the same image always gives the same result. */
export function kmeans(lab: Float32Array, n: number, k: number, seed = 7): { labels: Uint8Array; centres: Lab[] } {
  const rand = rng(seed);
  const dist = (i: number, c: Lab) => (lab[i * 3] - c[0]) ** 2 + (lab[i * 3 + 1] - c[1]) ** 2 + (lab[i * 3 + 2] - c[2]) ** 2;
  const at = (i: number): Lab => [lab[i * 3], lab[i * 3 + 1], lab[i * 3 + 2]];
  const sample = Array.from({ length: Math.min(n, 20000) }, () => Math.floor(rand() * n));
  const centres: Lab[] = [at(sample[0])];
  while (centres.length < k) {
    const d = sample.map((i) => Math.min(...centres.map((c) => dist(i, c))));
    const total = d.reduce((a, b) => a + b, 0);
    if (total === 0) break; // fewer distinct colours than k
    let r = rand() * total;
    let pick = sample[0];
    for (let j = 0; j < sample.length; j++)
      if ((r -= d[j]) <= 0) {
        pick = sample[j];
        break;
      }
    centres.push(at(pick));
  }
  const labels = new Uint8Array(n);
  for (let iter = 0; iter < 20; iter++) {
    const sum = centres.map(() => [0, 0, 0, 0]);
    let moved = 0;
    for (let i = 0; i < n; i++) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < centres.length; c++) {
        const d = dist(i, centres[c]);
        if (d < bd) {
          bd = d;
          best = c;
        }
      }
      if (labels[i] !== best) moved++;
      labels[i] = best;
      const s = sum[best];
      s[0] += lab[i * 3];
      s[1] += lab[i * 3 + 1];
      s[2] += lab[i * 3 + 2];
      s[3]++;
    }
    sum.forEach((s, c) => {
      if (s[3]) centres[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]];
    });
    if (moved < n * 0.001) break;
  }
  return { labels, centres };
}

/** Majority (mode) filter: the categorical form of a median filter. Removes speckle. */
export function majority(labels: Uint8Array, w: number, h: number, k: number, radius = 2): Uint8Array {
  const out = new Uint8Array(labels.length);
  const count = new Uint16Array(k);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      count.fill(0);
      for (let dy = -radius; dy <= radius; dy++)
        for (let dx = -radius; dx <= radius; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx)), yy = Math.min(h - 1, Math.max(0, y + dy));
          count[labels[yy * w + xx]]++;
        }
      let best = labels[y * w + x];
      for (let c = 0; c < k; c++) if (count[c] > count[best]) best = c;
      out[y * w + x] = best;
    }
  return out;
}

/** Merges connected regions smaller than `minArea` pixels into their most common neighbour. */
export function mergeSmall(labels: Uint8Array, w: number, h: number, minArea: number): Uint8Array {
  const comp = new Int32Array(labels.length).fill(-1);
  const stack: number[] = [];
  const near = (p: number): number[] => {
    const x = p % w, y = (p / w) | 0, out: number[] = [];
    if (x + 1 < w) out.push(p + 1);
    if (x > 0) out.push(p - 1);
    if (y + 1 < h) out.push(p + w);
    if (y > 0) out.push(p - w);
    return out;
  };
  let id = 0;
  for (let s = 0; s < labels.length; s++) {
    if (comp[s] >= 0) continue;
    const px: number[] = [];
    stack.push(s);
    comp[s] = id;
    while (stack.length) {
      const p = stack.pop()!;
      px.push(p);
      for (const q of near(p))
        if (comp[q] < 0 && labels[q] === labels[s]) {
          comp[q] = id;
          stack.push(q);
        }
    }
    if (px.length < minArea) {
      const votes = new Map<number, number>();
      for (const p of px) for (const q of near(p)) if (labels[q] !== labels[s]) votes.set(labels[q], (votes.get(labels[q]) ?? 0) + 1);
      const to = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (to !== undefined) for (const p of px) labels[p] = to;
    }
    id++;
  }
  return labels;
}

/** Same SVG, smaller: no strokes or opacity attributes, hex fills, compact path data. */
function minify(svg: string): string {
  return svg
    .replace(/ stroke="[^"]*"| stroke-width="[^"]*"| opacity="[^"]*"| fill-opacity="[^"]*"/g, "")
    .replace(/fill="rgb\((\d+),(\d+),(\d+)\)"/g, (_, r, g, b) => `fill="${rgbToHex([+r, +g, +b])}"`)
    .replace(/<svg ([^>]*)>/, (_m, a: string) => `<svg ${a.replace(/version="[^"]*" ?/, "").replace(/ ?desc="[^"]*"/, "")} preserveAspectRatio="xMidYMid slice">`)
    .replace(/ d="([^"]*)"/g, (_, d: string) => ` d="${d.replace(/([A-Z]) /g, "$1").replace(/ ([A-Z])/g, "$1").replace(/ Z/g, "Z").trim()}"`)
    .replace(/\s+\/>/g, "/>")
    .replace(/>\s+</g, "><");
}

/** Traces each colour region as straight-line polygons, over the most common colour. */
export function trace(labels: Uint8Array, w: number, h: number, colours: Rgb[], simplify: number): string {
  const s = SIMPLIFY[simplify] ?? SIMPLIFY[2];
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < labels.length; i++) {
    const [r, g, b] = colours[labels[i]];
    data[i * 4] = r;
    data[i * 4 + 1] = g;
    data[i * 4 + 2] = b;
    data[i * 4 + 3] = 255;
  }
  const svg = ImageTracer.imagedataToSVG(
    { width: w, height: h, data },
    {
      pal: colours.map(([r, g, b]) => ({ r, g, b, a: 255 })),
      colorsampling: 0,
      numberofcolors: colours.length,
      colorquantcycles: 1,
      blurradius: 0,
      ltres: s.ltres,
      qtres: 1e6, // straight lines only, so every region is a polygon
      pathomit: s.pathomit,
      rightangleenhance: false,
      linefilter: true,
      roundcoords: 0,
      viewbox: true,
      desc: false,
      strokewidth: 0,
    },
  );
  const area = colours.map(() => 0);
  for (const l of labels) area[l]++;
  const bg = rgbToHex(colours[area.indexOf(Math.max(...area))]);
  return minify(svg).replace(/(<svg[^>]*>)/, `$1<rect width="${w}" height="${h}" fill="${bg}"/>`);
}

/** The whole pass: one SVG and the colour clusters the palette is chosen from. */
export function convert(img: Pixels, opts: ConvertOptions): Converted {
  const k = Math.max(2, Math.min(9, Math.round(opts.colours)));
  const { w, h, lab: raw } = resizeToLab(img, opts.width ?? 480);
  const lab = bilateral(bilateral(raw, w, h), w, h);
  const { labels, centres } = kmeans(lab, w * h, k);
  const s = SIMPLIFY[opts.simplify] ?? SIMPLIFY[2];
  const clean = mergeSmall(majority(labels, w, h, centres.length, 2), w, h, Math.round(w * h * s.merge));
  const colours = centres.map(labToRgb);
  const area = centres.map(() => 0);
  for (const l of clean) area[l]++;
  return {
    svg: trace(clean, w, h, colours, opts.simplify),
    clusters: centres.map((c, i) => ({ lab: c, share: area[i] / clean.length })),
  };
}
