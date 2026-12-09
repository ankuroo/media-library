declare module "imagetracerjs" {
  interface TracerImageData {
    width: number;
    height: number;
    data: Uint8ClampedArray;
  }
  const ImageTracer: {
    imagedataToSVG(img: TracerImageData, options: Record<string, unknown>): string;
  };
  export default ImageTracer;
}
