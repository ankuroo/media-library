import { describe, expect, it } from "vitest";
import { convert, majority, mergeSmall, type Pixels } from "./convert";

/** A red field with an orange disc, a black band, and a few stray pixels of blue. */
function poster(w = 240, h = 135): Pixels {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let c = [186, 13, 23];
      if ((x - 150) ** 2 + (y - 60) ** 2 < 40 ** 2) c = [251, 163, 4];
      if (y > 110) c = [18, 12, 12];
      if ((x * 7 + y * 13) % 997 === 0) c = [20, 60, 220]; // speckle
      data.set([...c, 255], i);
    }
  return { width: w, height: h, data };
}

describe("converted hero", () => {
  it("traces flat regions into a small SVG and reports the colours with their shares", () => {
    const { svg, clusters } = convert(poster(), { colours: 5, simplify: 2, width: 240 });
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain('preserveAspectRatio="xMidYMid slice"');
    expect(svg).toMatch(/<rect width="240" height="135" fill="#[0-9a-f]{6}"\/>/);
    expect(svg).not.toContain("stroke");
    expect(svg.length).toBeLessThan(30_000);
    const total = clusters.reduce((n, c) => n + c.share, 0);
    expect(total).toBeCloseTo(1, 5);
    const biggest = [...clusters].sort((a, b) => b.share - a.share)[0];
    expect(biggest.lab[0]).toBeGreaterThan(30); // the red field, not the black band
    expect(biggest.lab[1]).toBeGreaterThan(40);
  });

  it("is deterministic", () => {
    const a = convert(poster(), { colours: 7, simplify: 2, width: 160 });
    const b = convert(poster(), { colours: 7, simplify: 2, width: 160 });
    expect(a).toEqual(b);
  });

  it("copes with an image of one colour", () => {
    const flat: Pixels = { width: 50, height: 30, data: new Uint8ClampedArray(50 * 30 * 4).fill(200) };
    const { svg, clusters } = convert(flat, { colours: 7, simplify: 2 });
    expect(svg).toContain("<rect");
    expect(clusters.filter((c) => c.share > 0)).toHaveLength(1);
  });

  it("removes speckle", () => {
    const w = 20, h = 20;
    const labels = new Uint8Array(w * h);
    labels[5 * w + 5] = 1; // one stray pixel
    expect(majority(labels, w, h, 2).includes(1)).toBe(false);
    const block = new Uint8Array(w * h);
    for (let y = 2; y < 4; y++) for (let x = 2; x < 4; x++) block[y * w + x] = 1; // 4 px region
    expect(mergeSmall(new Uint8Array(block), w, h, 3).includes(1)).toBe(true); // big enough to keep
    expect(mergeSmall(block, w, h, 5).includes(1)).toBe(false);
  });
});
