// Loaded only when the browser has no barcode reader of its own. The wasm file is
// self-hosted (bundled by Vite), not fetched from a CDN.
import { BarcodeDetector, setZXingModuleOverrides } from "barcode-detector/ponyfill";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";

setZXingModuleOverrides({
  locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl : prefix + path),
});

export function createZxingDetector() {
  return new BarcodeDetector({ formats: ["ean_13"] });
}
