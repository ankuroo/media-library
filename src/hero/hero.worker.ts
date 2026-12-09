/// <reference lib="webworker" />
// Runs the Converted pass off the main thread. Takes an image URL (read with CORS) or a
// Blob (your own image), and posts back the SVG and the colour clusters.
import { convert, type ConvertOptions } from "./convert";

export interface HeroRequest {
  id: number;
  source: string | Blob;
  options: ConvertOptions;
}

self.onmessage = async (e: MessageEvent<HeroRequest>) => {
  const { id, source, options } = e.data;
  try {
    const blob = typeof source === "string" ? await (await fetch(source, { mode: "cors" })).blob() : source;
    const bitmap = await createImageBitmap(blob);
    // Decode at most twice the working width: enough for the area average, light on memory.
    const scale = Math.min(1, ((options.width ?? 480) * 2) / bitmap.width);
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const pixels = ctx.getImageData(0, 0, w, h);
    const result = convert({ width: w, height: h, data: pixels.data }, options);
    (self as unknown as Worker).postMessage({ id, ok: true, result });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: String(err) });
  }
};
