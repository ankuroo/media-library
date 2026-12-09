import { toIsbn13 } from "../metadata/isbn";

export interface IsbnDetector {
  /** "native" is the browser's own reader; "fallback" is the bundled library. */
  kind: "native" | "fallback";
  detect(source: HTMLVideoElement): Promise<string[]>;
}

interface NativeDetector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
interface NativeDetectorClass {
  new (opts: { formats: string[] }): NativeDetector;
  getSupportedFormats(): Promise<string[]>;
}

/** ISBNs from barcode values: book barcodes are EAN-13 starting 978 or 979. */
export function isbnsFrom(values: string[]): string[] {
  return values.map((v) => (/^97[89]\d{10}$/.test(v) ? toIsbn13(v) : undefined)).filter((v): v is string => !!v);
}

let cached: Promise<IsbnDetector> | undefined;

export function getDetector(): Promise<IsbnDetector> {
  cached ??= make().catch((e) => {
    cached = undefined;
    throw e;
  });
  return cached;
}

async function make(): Promise<IsbnDetector> {
  const Native = (globalThis as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector;
  if (Native) {
    try {
      if ((await Native.getSupportedFormats()).includes("ean_13")) {
        const d = new Native({ formats: ["ean_13"] });
        return { kind: "native", detect: async (v) => isbnsFrom((await d.detect(v)).map((b) => b.rawValue)) };
      }
    } catch {
      // fall through to the bundled reader
    }
  }
  const { createZxingDetector } = await import("./zxing");
  const d = createZxingDetector();
  return { kind: "fallback", detect: async (v) => isbnsFrom((await d.detect(v)).map((b) => b.rawValue)) };
}
