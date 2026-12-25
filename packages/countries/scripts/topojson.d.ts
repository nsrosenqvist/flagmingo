/** The parts of the TopoJSON tools the build uses; the packages ship no types. */
declare module 'topojson-server' {
  export function topology(objects: Record<string, unknown>, quantization?: number): unknown;
}
