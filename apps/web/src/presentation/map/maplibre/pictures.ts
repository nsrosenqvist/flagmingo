import { FLAG_BOX } from '../sizes';

/** Drawn at twice its size, for sharp edges on a phone's screen. */
export const PIXEL_RATIO = 2;

function canvasOf(width: number, height: number): CanvasRenderingContext2D {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return canvas.getContext('2d', { willReadFrequently: true })!;
}

const pixelsOf = (context: CanvasRenderingContext2D): ImageData => context.getImageData(0, 0, context.canvas.width, context.canvas.height);

/** The stripes over a country that was tapped and wasn't it: told by shape, not by color alone. */
export function hatch(color: string): ImageData {
  const size = 8 * PIXEL_RATIO;
  const context = canvasOf(size, size);
  context.strokeStyle = color;
  context.globalAlpha = 0.45;
  context.lineWidth = 1.5 * PIXEL_RATIO;
  for (const from of [-size, 0, size]) {
    context.beginPath();
    context.moveTo(from - 2, size + 2);
    context.lineTo(from + size + 2, -2);
    context.stroke();
  }
  return pixelsOf(context);
}

/** A flag as large as `FLAG_BOX` allows, in its true proportions, with the thin line that shows its white edges (Nepal's has none). */
export async function flagPicture(url: string, ratio: number, outline: string | null): Promise<ImageData> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const width = Math.min(FLAG_BOX.width, FLAG_BOX.height * ratio) * PIXEL_RATIO;
  const context = canvasOf(width, width / ratio);
  const { width: w, height: h } = context.canvas;
  context.drawImage(image, 0, 0, w, h);
  if (outline !== null) {
    context.strokeStyle = outline;
    context.lineWidth = PIXEL_RATIO;
    context.strokeRect(PIXEL_RATIO / 2, PIXEL_RATIO / 2, w - PIXEL_RATIO, h - PIXEL_RATIO);
  }
  return pixelsOf(context);
}
