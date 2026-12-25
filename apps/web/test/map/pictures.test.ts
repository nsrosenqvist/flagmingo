import { afterEach, expect, it, vi } from 'vitest';
import { flagPicture, hatch } from '../../src/presentation/map/maplibre/pictures';

/** happy-dom has no canvas: one that remembers what was drawn. */
function fakeCanvas() {
  const context = {
    canvas: null as HTMLCanvasElement | null,
    drawImage: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    getImageData: (_x: number, _y: number, width: number, height: number) => ({ width, height }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (this: HTMLCanvasElement) {
    context.canvas = this;
    return context as never;
  });
  vi.spyOn(HTMLImageElement.prototype, 'decode').mockResolvedValue(undefined);
  return context;
}

afterEach(() => void vi.restoreAllMocks());

it.each([
  ['wide', 2, '#777', 1],
  ['tall, with no line where it isn’t a rectangle', 0.82, null, 0],
])('draws a flag in its own proportions: %s', async (_what, ratio, line, lines) => {
  const context = fakeCanvas();
  const { width, height } = await flagPicture('data:,', ratio, line);
  expect(width / height).toBeCloseTo(ratio, 1);
  expect(context.strokeRect).toHaveBeenCalledTimes(lines);
});

it('draws stripes that meet at the tile’s edges', () => {
  const context = fakeCanvas();
  const { width, height } = hatch('#000');
  expect(width).toBe(height);
  expect(context.stroke).toHaveBeenCalled();
});
