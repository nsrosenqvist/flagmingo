import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

// The icons brand/build.sh writes: each at the size its place asks for, and the themed icon inside the circle every launcher keeps.
const web = join(import.meta.dirname, '../public');
const res = join(import.meta.dirname, '../android/app/src/main/res');

/** A PNG's size and color type, from its IHDR chunk. */
function header(file: Buffer) {
  expect(file.subarray(12, 16).toString('latin1')).toBe('IHDR');
  return { width: file.readUInt32BE(16), height: file.readUInt32BE(20), depth: file[24], colorType: file[25], interlace: file[28] };
}

/** The opacity of each pixel of an 8-bit PNG (gray, RGB, gray and alpha, or RGBA): with no alpha channel, every pixel is opaque. */
function opacities(file: Buffer): { width: number; height: number; alpha: (x: number, y: number) => number } {
  const { width, height, depth, colorType, interlace } = header(file);
  expect({ depth, interlace }).toEqual({ depth: 8, interlace: 0 });
  const channels = { 0: 1, 2: 3, 4: 2, 6: 4 }[colorType!];
  if (!channels) throw new Error(`color type ${colorType} isn't read here`);
  const hasAlpha = colorType === 4 || colorType === 6;
  const chunks: Buffer[] = [];
  for (let at = 8; at < file.length;) {
    const length = file.readUInt32BE(at);
    if (file.subarray(at + 4, at + 8).toString('latin1') === 'IDAT') chunks.push(file.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  // Each row starts with its filter (PNG's spec, 9.2): it adds the byte to the left (a), above (b) or above-left (c) to each byte.
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? pixels[y * stride + x - channels]! : 0;
      const b = y > 0 ? pixels[(y - 1) * stride + x]! : 0;
      const c = x >= channels && y > 0 ? pixels[(y - 1) * stride + x - channels]! : 0;
      const paeth = () => {
        const p = a + b - c;
        const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
        return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      };
      const predicted = [0, a, b, (a + b) >> 1, paeth()][filter!]!;
      pixels[y * stride + x] = (raw[y * (stride + 1) + 1 + x]! + predicted) & 0xff;
    }
  }
  return { width, height, alpha: (x, y) => (hasAlpha ? pixels[y * stride + x * channels + channels - 1]! : 255) };
}

const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

describe.each(Object.entries(densities))('the launcher icon at %s', (density, scale) => {
  const png = (name: string) => readFileSync(join(res, `mipmap-${density}`, `${name}.png`));

  it.each(['ic_launcher_foreground', 'ic_launcher_monochrome'])('has its %s layer at 108 dp, with alpha', (name) => {
    const { width, height, colorType } = header(png(name));
    expect({ width, height }).toEqual({ width: 108 * scale, height: 108 * scale });
    expect([4, 6]).toContain(colorType);
  });

  it.each(['ic_launcher', 'ic_launcher_round'])('has its legacy %s at 48 dp', (name) => {
    expect(header(png(name))).toMatchObject({ width: 48 * scale, height: 48 * scale });
  });
});

it('draws the themed icon inside the 66 dp circle every launcher mask keeps', () => {
  const { width, height, alpha } = opacities(readFileSync(join(res, 'mipmap-xxxhdpi/ic_launcher_monochrome.png')));
  const radius = (66 / 2 / 108) * width;
  const outside: string[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha(x, y) > 0 && Math.hypot(x + 0.5 - width / 2, y + 0.5 - height / 2) > radius) outside.push(`${x},${y}`);
    }
  }
  expect(outside).toEqual([]);
});

it('has the web icons at the sizes the manifest and the page name', () => {
  const manifest = JSON.parse(readFileSync(join(web, 'manifest.webmanifest'), 'utf8')) as { icons: { src: string; sizes: string }[] };
  for (const { src, sizes } of manifest.icons) {
    const { width, height } = header(readFileSync(join(web, src)));
    expect(`${width}x${height}`, src).toBe(sizes);
  }
  expect(header(readFileSync(join(web, 'apple-touch-icon.png')))).toMatchObject({ width: 180, height: 180 });
  // An ICO's directory: the count at byte 4, then 16 bytes an image, its width first (0 for 256).
  const ico = readFileSync(join(web, 'favicon.ico'));
  const html = readFileSync(join(import.meta.dirname, '../index.html'), 'utf8');
  const named = /rel="icon" href="\/favicon.ico" sizes="([^"]+)"/.exec(html)?.[1];
  const widths = Array.from({ length: ico.readUInt16LE(4) }, (_, index) => ico[6 + 16 * index] || 256);
  expect(widths.toSorted((a, b) => a - b).map((size) => `${size}x${size}`)).toEqual(named?.split(' '));
});

it('fills the maskable icon to its edges, where a mask may cut, and leaves the others their rounded corners', () => {
  const corner = (name: string) => opacities(readFileSync(join(web, name))).alpha(0, 0);
  expect(corner('icon-maskable-512.png')).toBe(255);
  expect([corner('icon-192.png'), corner('icon-512.png')]).toEqual([0, 0]);
});
