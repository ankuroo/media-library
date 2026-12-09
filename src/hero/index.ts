// Main-thread entry for the Converted hero. One worker, requests answered in turn.
import type { GamePalette } from "../data/types";
import { paletteFromClusters } from "../domain/palette";
import type { Converted, ConvertOptions } from "./convert";
import type { ShapeStyle } from "./shapes";
import HeroWorker from "./hero.worker?worker";

let worker: Worker | undefined;
let next = 0;
const waiting = new Map<number, { resolve: (c: Converted) => void; reject: (e: Error) => void }>();

function getWorker(): Worker {
  if (!worker) {
    worker = new HeroWorker();
    worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; result?: Converted; error?: string }>) => {
      const w = waiting.get(e.data.id);
      if (!w) return;
      waiting.delete(e.data.id);
      if (e.data.ok && e.data.result) w.resolve(e.data.result);
      else w.reject(new Error(e.data.error ?? "Could not convert the image."));
    };
  }
  return worker;
}

/** Converts an image URL or your own image file. Rejects if the image cannot be read. */
export function convertImage(source: string | Blob, options: ConvertOptions): Promise<Converted> {
  const id = ++next;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    getWorker().postMessage({ id, source, options });
  });
}

/** The Shapes or Poster hero for an artwork URL: an SVG of simple shapes. Takes a few seconds. */
export function drawShapeHero(source: string | Blob, style: ShapeStyle): Promise<string> {
  const id = ++next;
  return new Promise<Converted>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    getWorker().postMessage({ id, source, style });
  }).then((r) => r.svg);
}

/** The hero SVG and the palette from one pass over an artwork URL. */
export async function readArtwork(url: string, options: ConvertOptions): Promise<{ svg: string; palette: GamePalette }> {
  const c = await convertImage(url, options);
  return { svg: c.svg, palette: paletteFromClusters(c.clusters, url) };
}
