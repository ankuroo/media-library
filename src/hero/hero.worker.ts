/// <reference lib="webworker" />
// Runs the hero passes off the main thread. Takes an image URL (read with CORS) or a Blob
// (your own image). The Converted pass posts back the SVG and the colour clusters; the Shapes
// and Poster passes post back their SVG.
import { convert, type ConvertOptions } from "./convert";
import { centreCrop, drawShapes, SHAPES_ASPECT, SHAPES_WIDTH, type ShapeStyle } from "./shapes";

export type HeroRequest =
  | { id: number; source: string | Blob; options: ConvertOptions; style?: undefined }
  | { id: number; source: string | Blob; style: ShapeStyle; options?: undefined };

self.onmessage = async (e: MessageEvent<HeroRequest>) => {
  const { id, source } = e.data;
  try {
    const blob = typeof source === "string" ? await (await fetch(source, { mode: "cors" })).blob() : source;
    const bitmap = await createImageBitmap(blob);
    // Decode at most twice the working width: enough for the area average, light on memory.
    const width = e.data.style ? SHAPES_WIDTH : (e.data.options.width ?? 480);
    // Shapes and Poster spend every shape on what the hero shows: wide art is cropped to its centre first.
    const crop = e.data.style ? centreCrop(bitmap.width, bitmap.height, SHAPES_ASPECT) : { sx: 0, sy: 0, sw: bitmap.width, sh: bitmap.height };
    const scale = Math.min(1, (width * 2) / crop.sw);
    const w = Math.max(1, Math.round(crop.sw * scale));
    const h = Math.max(1, Math.round(crop.sh * scale));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, w, h);
    bitmap.close();
    const pixels = ctx.getImageData(0, 0, w, h);
    const img = { width: w, height: h, data: pixels.data };
    const result = e.data.style ? { svg: drawShapes(img, e.data.style) } : convert(img, e.data.options);
    (self as unknown as Worker).postMessage({ id, ok: true, result });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: String(err) });
  }
};
