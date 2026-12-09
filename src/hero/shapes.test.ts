import { describe, expect, it } from "vitest";
import { centreCrop, drawShapes, fitShapes, polygon, spans, STYLES } from "./shapes";

/** A 120 x 68 test picture: dark left half, a bright square on the right. */
function picture() {
  const width = 120,
    height = 68;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const square = x > 75 && x < 105 && y > 15 && y < 50;
      const c = square ? [230, 200, 90] : x < 60 ? [20, 24, 40] : [120, 60, 60];
      data.set([...c, 255], i);
    }
  return { width, height, data };
}

const error = (img: ReturnType<typeof picture>, svgShapes: ReturnType<typeof fitShapes>) => {
  // Re-render the fitted shapes onto a canvas of the working size and compare with the art.
  const { W, H, bg, shapes } = svgShapes;
  const cur = new Float32Array(W * H * 3);
  for (let i = 0; i < cur.length; i += 3) cur.set(bg, i);
  for (const { shape, colour } of shapes) {
    const sp = spans(polygon(shape), W, H);
    for (let k = 0; k < sp.length; k += 3) for (let x = sp[k + 1]; x <= sp[k + 2]; x++) cur.set(colour, (sp[k] * W + x) * 3);
  }
  let e = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++) e += (img.data[(y * img.width + x) * 4 + c] - cur[(y * W + x) * 3 + c]) ** 2;
  return Math.sqrt(e / (W * H * 3));
};

describe("shapes and poster heroes", () => {
  it("crops wide art to its centre, and leaves narrower art alone", () => {
    expect(centreCrop(3840, 1240, 1.6)).toEqual({ sx: 928, sy: 0, sw: 1984, sh: 1240 });
    expect(centreCrop(1280, 720, 1.6)).toEqual({ sx: 64, sy: 0, sw: 1152, sh: 720 });
    expect(centreCrop(600, 900, 1.6)).toEqual({ sx: 0, sy: 0, sw: 600, sh: 900 });
  });

  it("fills a rectangle's pixel centres exactly", () => {
    const sp = spans(polygon({ type: "rect", p: [5, 5, 4, 2, 0] }), 20, 20);
    expect(sp).toEqual([4, 3, 6, 5, 3, 6]); // rows 4 and 5, columns 3 to 6
  });

  it("gets close to the picture, and the same art always gives the same result", () => {
    const img = picture();
    const flat = { ...fitShapes(img, "shapes"), shapes: [] };
    const fitted = fitShapes(img, "shapes");
    expect(fitted.W).toBe(120); // never upscaled
    expect(error(img, fitted)).toBeLessThan(error(img, flat) / 3);
    expect(fitted.shapes.length).toBeLessThanOrEqual(STYLES.shapes.shapes);
    expect(drawShapes(img, "poster")).toBe(drawShapes(img, "poster"));
  });

  it("writes a small SVG of rectangles for Shapes and mixed shapes for Poster", () => {
    const img = picture();
    const shapes = drawShapes(img, "shapes");
    expect(shapes).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 120 68"/);
    expect(shapes).not.toMatch(/<circle|<path/);
    expect(fitShapes(img, "poster").shapes.length).toBeLessThanOrEqual(50);
    expect(shapes.length).toBeLessThan(30_000);
  });
});
