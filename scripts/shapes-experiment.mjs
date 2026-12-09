#!/usr/bin/env node
// Throwaway experiment: rebuild game artwork from simple shapes (an idea, see docs/IDEAS.md).
// Not part of the app.
//
//   npm i --no-save jpeg-js pngjs
//   node scripts/shapes-experiment.mjs <image file> <name> <outDir> [--width 200] [--shapes 300]
//     [--candidates 64] [--patience 120] [--snapshots 100,200,300] [--only mix-free,rect-free] [--tag x]
//
// Shape fitting: start from a flat background, then add one opaque shape at a time. For each
// shape, try many random candidates, keep the one that brings the picture closest to the
// artwork (squared error), then nudge it (position, size, angle) while that keeps helping.
// Big shapes land first, detail last. Shape sets: circles, rectangles, triangles, and a mix
// (circles, rectangles, triangles, semicircles, stars). Colours: free (each shape takes the
// best colour) or palette (each shape takes the closest of the artwork's 7 k-means colours,
// as the Converted hero uses). Snapshots at 100, 200 and 300 shapes come from one run.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const jpeg = require("jpeg-js");
const { PNG } = require("pngjs");

const args = process.argv.slice(2);
const flag = (name, def) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = Number(args[i + 1]);
  args.splice(i, 2);
  return v;
};
const text = (name, def) => {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return def;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const WIDTH = flag("width", 200);
const SHAPES = flag("shapes", 300);
const CANDIDATES = flag("candidates", 64); // random tries per shape
const PATIENCE = flag("patience", 120); // nudges without improvement before the shape is placed
const SNAPSHOT_LIST = text("snapshots", "100,200,300");
const ONLY = text("only", "");
const TAG = text("tag", "");
const [input, name, outDir] = args;
if (!input || !name || !outDir) {
  console.error("usage: node scripts/shapes-experiment.mjs <file> <name> <outDir> [--width 200] [--shapes 300]");
  process.exit(1);
}
const SNAPSHOTS = SNAPSHOT_LIST.split(",").map(Number).filter((n) => n <= SHAPES);

// ---------- image ----------
async function load(file) {
  const buf = await readFile(file);
  if (buf[0] === 0x89) {
    const p = PNG.sync.read(buf);
    return { width: p.width, height: p.height, data: p.data };
  }
  return jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 1024 });
}

/** Area-average downscale to `w` wide. Float32 RGB. */
function resize(img, w) {
  const scale = img.width / w;
  const h = Math.round(img.height / scale);
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * scale), y1 = Math.min(img.height, Math.max(y0 + 1, Math.floor((y + 1) * scale)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * scale), x1 = Math.min(img.width, Math.max(x0 + 1, Math.floor((x + 1) * scale)));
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
  return { w, h, px: out };
}

// ---------- seeded random ----------
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- palette (k-means in RGB, 7 colours, as the Converted hero) ----------
function kmeans(px, k, rand) {
  const n = px.length / 3;
  const pick = () => Math.floor(rand() * n) * 3;
  const c = [];
  let i0 = pick();
  c.push([px[i0], px[i0 + 1], px[i0 + 2]]);
  while (c.length < k) {
    // k-means++: far pixels are more likely
    const d = new Float32Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) {
      let best = Infinity;
      for (const q of c) {
        const e = (px[i * 3] - q[0]) ** 2 + (px[i * 3 + 1] - q[1]) ** 2 + (px[i * 3 + 2] - q[2]) ** 2;
        if (e < best) best = e;
      }
      d[i] = best; sum += best;
    }
    let r = rand() * sum, i = 0;
    while (i < n - 1 && (r -= d[i]) > 0) i++;
    c.push([px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]);
  }
  for (let it = 0; it < 12; it++) {
    const acc = c.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let best = 0, be = Infinity;
      c.forEach((q, j) => {
        const e = (px[i * 3] - q[0]) ** 2 + (px[i * 3 + 1] - q[1]) ** 2 + (px[i * 3 + 2] - q[2]) ** 2;
        if (e < be) { be = e; best = j; }
      });
      const a = acc[best];
      a[0] += px[i * 3]; a[1] += px[i * 3 + 1]; a[2] += px[i * 3 + 2]; a[3]++;
    }
    acc.forEach((a, j) => { if (a[3]) c[j] = [a[0] / a[3], a[1] / a[3], a[2] / a[3]]; });
  }
  return c.map((q) => q.map(Math.round));
}

// ---------- shapes as polygons ----------
const TYPES = { circle: ["circle"], rect: ["rect"], triangle: ["triangle"], mix: ["circle", "rect", "triangle", "semicircle", "star"] };

function randomShape(type, W, H, rand) {
  const x = rand() * W, y = rand() * H;
  const s = 2 + rand() * Math.min(W, H) * 0.35;
  const a = rand() * Math.PI * 2;
  switch (type) {
    case "triangle":
      return { type, p: [x, y, x + (rand() - 0.5) * 2 * s, y + (rand() - 0.5) * 2 * s, x + (rand() - 0.5) * 2 * s, y + (rand() - 0.5) * 2 * s] };
    case "rect":
      return { type, p: [x, y, s * (0.3 + rand()), s * (0.3 + rand()), a] };
    default:
      return { type, p: [x, y, s, a] }; // circle, semicircle, star
  }
}

function mutate(sh, W, H, rand) {
  const p = sh.p.slice();
  const i = Math.floor(rand() * p.length);
  const g = () => (rand() + rand() + rand() - 1.5) * 2; // rough gaussian, sd about 1
  const angleIndex = sh.type === "rect" ? 4 : sh.type === "triangle" ? -1 : 3;
  if (i === angleIndex) p[i] += g() * 0.35;
  else if (sh.type !== "triangle" && i >= 2) p[i] = Math.max(1, p[i] + g() * W * 0.04);
  else p[i] += g() * W * 0.05;
  // keep a point of the shape on the canvas
  p[0] = Math.min(W, Math.max(0, p[0]));
  p[1] = Math.min(H, Math.max(0, p[1]));
  return { type: sh.type, p };
}

function polygon(sh) {
  const p = sh.p;
  switch (sh.type) {
    case "triangle":
      return [[p[0], p[1]], [p[2], p[3]], [p[4], p[5]]];
    case "rect": {
      const [x, y, w, h, a] = p, c = Math.cos(a), s = Math.sin(a);
      return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([u, v]) => [x + (u * c - v * s) / 2, y + (u * s + v * c) / 2]);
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
        const t = p[3] + (k / 10) * Math.PI * 2, r = k % 2 ? p[2] * 0.42 : p[2];
        return [p[0] + r * Math.cos(t), p[1] + r * Math.sin(t)];
      });
  }
}

/** Scanline fill (even-odd), sampled at pixel centres: [y, x0, x1] spans, clipped to the canvas. */
function spans(poly, W, H) {
  let minY = Infinity, maxY = -Infinity;
  for (const [, y] of poly) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const out = [];
  const ya = Math.max(0, Math.ceil(minY - 0.5)), yb = Math.min(H - 1, Math.floor(maxY - 0.5));
  const xs = [];
  for (let y = ya; y <= yb; y++) {
    const cy = y + 0.5;
    xs.length = 0;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [x1, y1] = poly[i], [x2, y2] = poly[j];
      if (y1 <= cy !== y2 <= cy) xs.push(x1 + ((cy - y1) / (y2 - y1)) * (x2 - x1));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const x0 = Math.max(0, Math.ceil(xs[k] - 0.5)), x1 = Math.min(W - 1, Math.floor(xs[k + 1] - 0.5));
      if (x1 >= x0) out.push(y, x0, x1);
    }
  }
  return out;
}

// ---------- fitting ----------
function fit(img, { set, palette, shapes, seed }) {
  const { w: W, h: H, px: T } = img;
  const rand = rng(seed);
  const cur = new Float32Array(T.length);
  // background: the mean colour, or the closest palette colour to it
  let bg = [0, 0, 0];
  for (let i = 0; i < T.length; i += 3) { bg[0] += T[i]; bg[1] += T[i + 1]; bg[2] += T[i + 2]; }
  bg = bg.map((v) => v / (T.length / 3));
  if (palette) bg = nearest(palette, bg);
  bg = bg.map(Math.round);
  for (let i = 0; i < cur.length; i += 3) { cur[i] = bg[0]; cur[i + 1] = bg[1]; cur[i + 2] = bg[2]; }

  /** Change in squared error if the spans were filled with the best colour; and that colour. */
  function score(sp) {
    let n = 0, s0 = 0, s1 = 0, s2 = 0, q = 0, old = 0;
    for (let k = 0; k < sp.length; k += 3) {
      const row = sp[k] * W;
      for (let x = sp[k + 1]; x <= sp[k + 2]; x++) {
        const i = (row + x) * 3;
        const t0 = T[i], t1 = T[i + 1], t2 = T[i + 2];
        s0 += t0; s1 += t1; s2 += t2; q += t0 * t0 + t1 * t1 + t2 * t2;
        old += (t0 - cur[i]) ** 2 + (t1 - cur[i + 1]) ** 2 + (t2 - cur[i + 2]) ** 2;
        n++;
      }
    }
    if (!n) return { delta: 0, colour: null };
    const err = (c) => q - 2 * (c[0] * s0 + c[1] * s1 + c[2] * s2) + n * (c[0] ** 2 + c[1] ** 2 + c[2] ** 2);
    let colour;
    if (palette) {
      let be = Infinity;
      for (const c of palette) { const e = err(c); if (e < be) { be = e; colour = c; } }
    } else colour = [s0 / n, s1 / n, s2 / n].map((v) => Math.round(Math.min(255, Math.max(0, v))));
    return { delta: err(colour) - old, colour };
  }

  const placed = [];
  const snapshots = {};
  const types = TYPES[set];
  const t0 = performance.now();
  for (let s = 0; s < shapes; s++) {
    let best = null;
    for (let c = 0; c < CANDIDATES; c++) {
      const sh = randomShape(types[Math.floor(rand() * types.length)], W, H, rand);
      const r = score(spans(polygon(sh), W, H));
      if (r.colour && (!best || r.delta < best.delta)) best = { sh, ...r };
    }
    for (let age = 0; age < PATIENCE; age++) {
      const sh = mutate(best.sh, W, H, rand);
      const r = score(spans(polygon(sh), W, H));
      if (r.colour && r.delta < best.delta) { best = { sh, ...r }; age = 0; }
    }
    if (best.delta >= 0) continue; // nothing helps here
    const sp = spans(polygon(best.sh), W, H);
    for (let k = 0; k < sp.length; k += 3)
      for (let x = sp[k + 1]; x <= sp[k + 2]; x++) {
        const i = (sp[k] * W + x) * 3;
        cur[i] = best.colour[0]; cur[i + 1] = best.colour[1]; cur[i + 2] = best.colour[2];
      }
    placed.push({ sh: best.sh, colour: best.colour });
    if (SNAPSHOTS.includes(s + 1)) {
      let e = 0;
      for (let i = 0; i < T.length; i++) e += (T[i] - cur[i]) ** 2;
      snapshots[s + 1] = { ms: Math.round(performance.now() - t0), rmse: +Math.sqrt(e / T.length).toFixed(2), shapes: placed.slice() };
    }
  }
  return { W, H, bg, snapshots };
}

function nearest(palette, c) {
  let best = palette[0], be = Infinity;
  for (const p of palette) {
    const e = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
    if (e < be) { be = e; best = p; }
  }
  return best;
}

// ---------- SVG ----------
const hex = (c) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const num = (v) => String(Math.round(v * 10) / 10);
function svg({ W, H, bg }, shapes) {
  const body = shapes
    .map(({ sh, colour }) => {
      const f = hex(colour);
      if (sh.type === "circle") return `<circle cx="${num(sh.p[0])}" cy="${num(sh.p[1])}" r="${num(sh.p[2])}" fill="${f}"/>`;
      if (sh.type === "semicircle") {
        const [x, y, r, a] = sh.p;
        const p1 = [x + r * Math.cos(a), y + r * Math.sin(a)], p2 = [x - r * Math.cos(a), y - r * Math.sin(a)];
        return `<path d="M${num(p1[0])} ${num(p1[1])}A${num(r)} ${num(r)} 0 0 1 ${num(p2[0])} ${num(p2[1])}Z" fill="${f}"/>`;
      }
      return `<polygon points="${polygon(sh).map(([x, y]) => `${num(x)} ${num(y)}`).join(" ")}" fill="${f}"/>`;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><rect width="${W}" height="${H}" fill="${hex(bg)}"/>${body}</svg>`;
}

// ---------- run ----------
const img = resize(await load(input), WIDTH);
const palette = kmeans(img.px, 7, rng(7));
await mkdir(outDir, { recursive: true });
const report = { name, width: img.w, height: img.h, candidates: CANDIDATES, patience: PATIENCE, palette: palette.map(hex), runs: [] };
for (const set of Object.keys(TYPES))
  for (const colours of ["free", "palette"]) {
    if (ONLY && !ONLY.split(",").includes(`${set}-${colours}`)) continue;
    const r = fit(img, { set, palette: colours === "palette" ? palette : null, shapes: SHAPES, seed: 1 });
    for (const [n, snap] of Object.entries(r.snapshots)) {
      const s = svg(r, snap.shapes);
      const file = `${name}${TAG ? `-${TAG}` : ""}-${set}-${colours}-${n}.svg`;
      await writeFile(path.join(outDir, file), s);
      report.runs.push({ set, colours, shapes: Number(n), ms: snap.ms, rmse: snap.rmse, svg_bytes: Buffer.byteLength(s), file });
    }
    const last = report.runs.at(-1);
    console.log(`${name} ${set.padEnd(8)} ${colours.padEnd(7)} ${last.shapes} shapes  ${String(last.ms).padStart(6)} ms  rmse ${last.rmse}  ${(last.svg_bytes / 1024).toFixed(1)} KB`);
  }
await writeFile(path.join(outDir, `${name}${TAG ? `-${TAG}` : ""}.json`), JSON.stringify(report, null, 2) + "\n");
