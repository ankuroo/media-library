#!/usr/bin/env node
// Throwaway experiment for the game hero "Converted" look (Spec 2.5, section 10). Not part of the app.
//
//   npm i --no-save jpeg-js pngjs imagetracerjs
//   node scripts/hero-experiment.mjs <image URL or file> <name> [outDir] [--width 480]
//
// Steps: edge-preserving smooth (bilateral) -> k-means in Lab at 5, 7 and 9 colours ->
// speckle clean-up (majority filter, the categorical form of a median, plus small-region merge) ->
// each colour region traced as a simplified polygon -> one SVG per setting, and a PNG of the
// palette swatches (base plus three accents) taken from the 7-colour pass.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const jpeg = require("jpeg-js");
const { PNG } = require("pngjs");
const tracer = require("imagetracerjs");

const args = process.argv.slice(2);
const flag = (name, def) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = args[i + 1];
  args.splice(i, 2);
  return Number(v);
};
const WIDTH = flag("width", 480);
const [input, name = "image", outDir = "docs/experiments/hero"] = args;
if (!input) {
  console.error("usage: node scripts/hero-experiment.mjs <url|file> <name> [outDir] [--width 480]");
  process.exit(1);
}

// ---------- load and resize ----------
async function load(src) {
  const buf = /^https?:/.test(src) ? Buffer.from(await (await fetch(src)).arrayBuffer()) : await readFile(src);
  if (buf[0] === 0x89) {
    const p = PNG.sync.read(buf);
    return { width: p.width, height: p.height, data: p.data };
  }
  return jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 1024 });
}

/** Area-average downscale to `w` pixels wide. Returns Float32 RGB. */
function resize(img, w) {
  const scale = img.width / w;
  const h = Math.round(img.height / scale);
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const y0 = Math.min(img.height - 1, Math.floor(y * scale)), y1 = Math.min(img.height, Math.max(y0 + 1, Math.floor((y + 1) * scale)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.min(img.width - 1, Math.floor(x * scale)), x1 = Math.min(img.width, Math.max(x0 + 1, Math.floor((x + 1) * scale)));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          const i = (yy * img.width + xx) * 4;
          r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; n++;
        }
      const o = (y * w + x) * 3;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
    }
  }
  return { w, h, rgb: out };
}

// ---------- colour ----------
const lin = (c) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const unlin = (c) => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
const finv = (t) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
function rgbToLab(r, g, b) {
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const Y = 0.2126 * R + 0.7152 * G + 0.0722 * B;
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const fx = f(X), fy = f(Y), fz = f(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function labToRgb(L, a, bb) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - bb / 200;
  const X = finv(fx) * 0.95047, Y = finv(fy), Z = finv(fz) * 1.08883;
  const R = 3.2406 * X - 1.5372 * Y - 0.4986 * Z;
  const G = -0.9689 * X + 1.8758 * Y + 0.0415 * Z;
  const B = 0.0557 * X - 0.204 * Y + 1.057 * Z;
  return [R, G, B].map((c) => Math.max(0, Math.min(255, Math.round(unlin(Math.max(0, c))))));
}
const hex = ([r, g, b]) => "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");

// ---------- 1. edge-preserving smooth ----------
/** Bilateral filter in Lab: spatial sigma in px, range sigma in Lab units (delta E). */
function bilateral(lab, w, h, radius = 4, sigmaS = 3, sigmaR = 12) {
  const out = new Float32Array(lab.length);
  const ws = [];
  for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) ws.push([dx, dy, Math.exp(-(dx * dx + dy * dy) / (2 * sigmaS * sigmaS))]);
  const k = -1 / (2 * sigmaR * sigmaR);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const L = lab[i], A = lab[i + 1], B = lab[i + 2];
      let sL = 0, sA = 0, sB = 0, sw = 0;
      for (const [dx, dy, gs] of ws) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = (yy * w + xx) * 3;
        const d = (lab[j] - L) ** 2 + (lab[j + 1] - A) ** 2 + (lab[j + 2] - B) ** 2;
        const wt = gs * Math.exp(d * k);
        sL += wt * lab[j]; sA += wt * lab[j + 1]; sB += wt * lab[j + 2]; sw += wt;
      }
      out[i] = sL / sw; out[i + 1] = sA / sw; out[i + 2] = sB / sw;
    }
  return out;
}

// ---------- 2. k-means in Lab ----------
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
function kmeans(lab, n, k, seed = 7) {
  const rand = rng(seed);
  const dist = (i, c) => (lab[i * 3] - c[0]) ** 2 + (lab[i * 3 + 1] - c[1]) ** 2 + (lab[i * 3 + 2] - c[2]) ** 2;
  // k-means++ on a sample
  const sample = Array.from({ length: Math.min(n, 20000) }, () => Math.floor(rand() * n));
  const centres = [[...lab.subarray(sample[0] * 3, sample[0] * 3 + 3)]];
  while (centres.length < k) {
    const d = sample.map((i) => Math.min(...centres.map((c) => dist(i, c))));
    let r = rand() * d.reduce((a, b) => a + b, 0);
    let pick = sample[0];
    for (let j = 0; j < sample.length; j++) if ((r -= d[j]) <= 0) { pick = sample[j]; break; }
    centres.push([...lab.subarray(pick * 3, pick * 3 + 3)]);
  }
  const labels = new Uint8Array(n);
  for (let iter = 0; iter < 20; iter++) {
    const sum = centres.map(() => [0, 0, 0, 0]);
    let moved = 0;
    for (let i = 0; i < n; i++) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < k; c++) { const d = dist(i, centres[c]); if (d < bd) { bd = d; best = c; } }
      if (labels[i] !== best) moved++;
      labels[i] = best;
      const s = sum[best]; s[0] += lab[i * 3]; s[1] += lab[i * 3 + 1]; s[2] += lab[i * 3 + 2]; s[3]++;
    }
    sum.forEach((s, c) => { if (s[3]) centres[c] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
    if (moved < n * 0.001) break;
  }
  return { labels, centres };
}

// ---------- 3. speckle clean-up ----------
/** Majority (mode) filter on the label map: the categorical equivalent of a median filter. */
function majority(labels, w, h, k, radius = 2) {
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
/** Merges connected regions smaller than `minArea` px into their most common neighbour. */
function mergeSmall(labels, w, h, minArea) {
  const comp = new Int32Array(labels.length).fill(-1);
  const stack = [];
  let id = 0;
  for (let s = 0; s < labels.length; s++) {
    if (comp[s] >= 0) continue;
    const px = [];
    stack.push(s); comp[s] = id;
    while (stack.length) {
      const p = stack.pop(); px.push(p);
      const x = p % w, y = (p / w) | 0;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (comp[q] < 0 && labels[q] === labels[s]) { comp[q] = id; stack.push(q); }
      }
    }
    if (px.length < minArea) {
      const votes = new Map();
      for (const p of px) {
        const x = p % w, y = (p / w) | 0;
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const l = labels[ny * w + nx];
          if (l !== labels[s]) votes.set(l, (votes.get(l) ?? 0) + 1);
        }
      }
      const to = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (to !== undefined) for (const p of px) labels[p] = to;
    }
    id++;
  }
  return labels;
}

// ---------- 4. trace ----------
function trace(labels, w, h, colours, { ltres = 1.5, pathomit = 10 } = {}) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < labels.length; i++) {
    const [r, g, b] = colours[labels[i]];
    data[i * 4] = r; data[i * 4 + 1] = g; data[i * 4 + 2] = b; data[i * 4 + 3] = 255;
  }
  const svg = tracer.imagedataToSVG(
    { width: w, height: h, data },
    {
      pal: colours.map(([r, g, b]) => ({ r, g, b, a: 255 })),
      colorsampling: 0,
      numberofcolors: colours.length,
      colorquantcycles: 1,
      blurradius: 0,
      ltres, // straight-line tolerance in px: higher = simpler polygons
      qtres: 1e6, // never fit curves: straight segments only, so every region is a polygon
      pathomit, // drop paths shorter than this many points
      rightangleenhance: false,
      linefilter: true,
      roundcoords: 0,
      viewbox: true,
      desc: false,
      strokewidth: 0,
    },
  );
  // Paint the most common colour underneath, so regions dropped as too small never show the page through.
  const area = colours.map(() => 0);
  for (const l of labels) area[l]++;
  const bg = hex(colours[area.indexOf(Math.max(...area))]);
  return minifySvg(svg).replace(/(<svg[^>]*>)/, `$1<rect width="${w}" height="${h}" fill="${bg}"/>`);
}
/** Same SVG, smaller: no strokes or opacity attributes, compact path data. */
function minifySvg(svg) {
  return svg
    .replace(/ stroke="[^"]*"| stroke-width="[^"]*"| opacity="[^"]*"| fill-opacity="[^"]*"/g, "")
    .replace(/fill="rgb\((\d+),(\d+),(\d+)\)"/g, (_, r, g, b) => `fill="${hex([+r, +g, +b])}"`)
    .replace(/<svg ([^>]*)>/, (m, a) => `<svg ${a.replace(/version="[^"]*" ?/, "")} preserveAspectRatio="xMidYMid slice">`)
    .replace(/ d="([^"]*)"/g, (_, d) => ` d="${d.replace(/([A-Z]) /g, "$1").replace(/ ([A-Z])/g, "$1").replace(/ Z/g, "Z").trim()}"`)
    .replace(/\s+\/>/g, "/>")
    .replace(/>\s+</g, "><");
}

// ---------- 5. palette: base plus three accents ----------
/** Base = the largest region's colour. Accents = the most colourful remaining clusters, weighted by area, kept apart from each other. */
function palette(centres, labels) {
  const area = centres.map(() => 0);
  for (const l of labels) area[l]++;
  const n = labels.length;
  const items = centres.map((c, i) => ({ lab: c, share: area[i] / n, chroma: Math.hypot(c[1], c[2]) }));
  const base = [...items].sort((a, b) => b.share - a.share)[0];
  const de = (a, b) => Math.hypot(a.lab[0] - b.lab[0], a.lab[1] - b.lab[1], a.lab[2] - b.lab[2]);
  const ranked = items.filter((i) => i !== base && i.share > 0.01).sort((a, b) => b.chroma * Math.sqrt(b.share) - a.chroma * Math.sqrt(a.share));
  const accents = [];
  for (const it of ranked) if (accents.length < 3 && de(it, base) > 15 && accents.every((a) => de(a, it) > 15)) accents.push(it);
  for (const it of ranked) if (accents.length < 3 && !accents.includes(it)) accents.push(it);
  return [base, ...accents].map((i) => ({ hex: hex(labToRgb(...i.lab)), share: +(i.share * 100).toFixed(1) }));
}
function swatchPng(cols) {
  const S = 96, gap = 8, png = new PNG({ width: cols.length * S + (cols.length - 1) * gap, height: S });
  png.data.fill(0);
  cols.forEach((c, i) => {
    const [r, g, b] = [1, 3, 5].map((o) => parseInt(c.hex.slice(o, o + 2), 16));
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const p = (y * png.width + i * (S + gap) + x) * 4;
        png.data[p] = r; png.data[p + 1] = g; png.data[p + 2] = b; png.data[p + 3] = 255;
      }
  });
  return PNG.sync.write(png);
}

// ---------- run ----------
const t0 = Date.now();
const img = await load(input);
const { w, h, rgb } = resize(img, Math.min(WIDTH, img.width));
let lab = new Float32Array(rgb.length);
for (let i = 0; i < w * h; i++) lab.set(rgbToLab(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]), i * 3);
lab = bilateral(bilateral(lab, w, h), w, h); // two passes flatten texture while keeping edges
await mkdir(outDir, { recursive: true });

const report = { name, source: input, original: `${img.width}x${img.height}`, working: `${w}x${h}`, settings: {} };
for (const k of [5, 7, 9]) {
  const { labels, centres } = kmeans(lab, w * h, k);
  let clean = majority(labels, w, h, k, 2);
  clean = mergeSmall(clean, w, h, Math.round(w * h * 0.0004));
  const colours = centres.map((c) => labToRgb(...c));
  const svg = trace(clean, w, h, colours);
  const file = `${name}-k${k}.svg`;
  await writeFile(path.join(outDir, file), svg);
  report.settings[`k${k}`] = { file, bytes: Buffer.byteLength(svg), gzip: (await import("node:zlib")).gzipSync(svg).length, paths: (svg.match(/<path/g) ?? []).length };
  if (k === 7) {
    report.palette = palette(centres, clean);
    await writeFile(path.join(outDir, `${name}-palette.png`), swatchPng(report.palette));
  }
}
report.ms = Date.now() - t0;
await writeFile(path.join(outDir, `${name}.json`), JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report));
