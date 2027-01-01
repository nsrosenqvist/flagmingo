// @vitest-environment node
import { toPlane } from '@flags/domain';
import { describe, expect, it } from 'vitest';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { middleOf } from '../../src/presentation/map/oneWorld';
import { placesOf, type Place } from '../../src/presentation/map/shapes';
import {
  canBeSeen,
  drawnExtent,
  FLAG_BOX,
  flagWidth,
  plantedSide,
  plantedWidth,
  ringOpacity,
  SMALLEST_FLAG,
  worldSize,
} from '../../src/presentation/map/sizes';

const { countryOf, loadShapes } = catalog;

const places = placesOf(await loadShapes(), (code) => countryOf(code).center);
const placeOf = (code: string) => places.find((place) => place.code === code)!;
/** The zoom a phone opens the Nordics at. */
const NORDICS = 3.6;

/** The zoom a map opens a region at in a frame: the whole region, 12 px in from the edges, as MapLibre's `cameraForBounds` fits it. */
function openingZoom(bounds: readonly [number, number, number, number], frame: { width: number; height: number }): number {
  const [west, south, east, north] = bounds;
  const middle = middleOf(bounds);
  const [from, to] = [toPlane(west - middle, north), toPlane(east - middle, south)];
  return Math.log2(Math.min((frame.width - 24) / ((to.x - from.x) * 512), (frame.height - 24) / ((to.y - from.y) * 512)));
}

/** The countries of `among` whose middle lies under a flag drawn on `flag`'s middle at a zoom. */
function hiddenUnder(flag: Place, zoom: number, among: readonly Place[]): string[] {
  const [width, size] = [flagWidth(flag, zoom, places), worldSize(zoom)];
  const across = (a: number, b: number) => Math.abs(a - b - Math.round(a - b));
  return among
    .filter(
      ({ code, center }) =>
        code !== flag.code &&
        across(center.x, flag.center.x) * size < width / 2 &&
        Math.abs(center.y - flag.center.y) * size < (width * FLAG_BOX.height) / FLAG_BOX.width / 2,
    )
    .map(({ code }) => code);
}

describe('a found country’s flag', () => {
  it('is as large as its neighbor’s where the land a player sees is as large, Svalbard and a long coast aside', () => {
    const [norway, sweden] = [flagWidth(placeOf('NO'), NORDICS, places), flagWidth(placeOf('SE'), NORDICS, places)];
    expect(norway / sweden).toBeGreaterThan(0.8);
    expect(norway / sweden).toBeLessThan(1.2);
    expect(flagWidth(placeOf('DK'), NORDICS, places)).toBeLessThan(sweden);
  });

  it('is never smaller than can be told apart, nor larger than its box', () => {
    expect(flagWidth(placeOf('VA'), 0, places)).toBeGreaterThan(10);
    expect(flagWidth(placeOf('RU'), 8, places)).toBe(FLAG_BOX.width);
    expect(flagWidth(placeOf('US'), 1, places)).toBeLessThanOrEqual(FLAG_BOX.width);
  });

  it('leaves the middle of every country that can be seen in sight where flags crowd, unless it would be too small to tell apart', () => {
    const crowded = [
      'BE',
      'NL',
      'LU',
      'DE',
      'FR',
      'CH',
      'LI',
      'AT',
      'MC',
      'AD',
      'SM',
      'VA',
      'IT',
      'GR',
      'AL',
      'AG',
      'KN',
      'DM',
      'LC',
      'VC',
      'GD',
      'BB',
      'TT',
    ].map(placeOf);
    for (const zoom of [2, 3, 4, 5]) {
      const seen = places.filter((place) => canBeSeen(place, zoom));
      for (const flag of crowded) {
        if (flagWidth(flag, zoom, places) > SMALLEST_FLAG)
          expect({ flag: flag.code, zoom, hidden: hiddenUnder(flag, zoom, seen) }).toEqual({ flag: flag.code, zoom, hidden: [] });
      }
    }
    expect(flagWidth(placeOf('GR'), 3, places)).toBeLessThan(flagWidth(placeOf('GR'), 3, []));
    expect(flagWidth(placeOf('UA'), 2, places)).toBeLessThan(flagWidth(placeOf('UA'), 2, []));
    expect(flagWidth(placeOf('SE'), NORDICS, places)).toBe(flagWidth(placeOf('SE'), NORDICS, []));
  });

  it('isn’t narrowed by a country too small to see, so Italy’s is as large as its land says beside San Marino and Vatican City', () => {
    const europe = openingZoom(catalog.regions.find(({ id }) => id === 'europe')!.bounds, { width: 1180, height: 540 });
    const italy = placeOf('IT');
    expect(canBeSeen(placeOf('SM'), europe)).toBe(false);
    expect(flagWidth(italy, europe, places)).toBe(flagWidth(italy, europe, []));
    expect(flagWidth(italy, europe, places)).toBeGreaterThan(flagWidth(placeOf('FR'), europe, places) / 2);
    // San Marino's size, beside Italy's middle: once it can be seen, the flag keeps clear of it.
    const beside = { ...placeOf('SM'), center: { x: italy.center.x + 4 / worldSize(6), y: italy.center.y } };
    expect(flagWidth(italy, europe, [beside])).toBe(flagWidth(italy, europe, []));
    expect(canBeSeen(beside, 6)).toBe(true);
    expect(flagWidth(italy, 6, [beside])).toBeLessThan(flagWidth(italy, 6, []));
  });

  it('covers no other country’s middle on a small region’s map as it opens, on a phone, at 360 px, or sideways', () => {
    const small = catalog.regions.filter(({ kind }) => kind === 'small');
    expect(small.length).toBeGreaterThan(5);
    for (const region of small) {
      const own = region.countries.map(placeOf);
      for (const frame of [
        { width: 380, height: 703 },
        { width: 328, height: 530 },
        { width: 883, height: 279 },
      ]) {
        const zoom = openingZoom(region.bounds, frame);
        for (const flag of own) expect({ region: region.id, frame, flag: flag.code, hidden: hiddenUnder(flag, zoom, own) }).toMatchObject({ hidden: [] });
      }
    }
  });

  it('keeps clear of a country across 180°', () => {
    const fiji = placeOf('FJ');
    const across = { code: 'XX', center: { x: fiji.center.x - 1 + 2 / worldSize(4), y: fiji.center.y }, width: fiji.width, height: fiji.height };
    expect(flagWidth(fiji, 4, [across])).toBe(SMALLEST_FLAG);
  });

  it('leaves land round it on a country drawn larger than its smallest flag', () => {
    const france = placeOf('FR');
    expect(flagWidth(france, 2, places)).toBeLessThan(france.landSide * worldSize(2));
  });
});

describe('the ring round a lit country', () => {
  it('shows where it is too small to see, and fades once it is seen as itself', () => {
    const luxembourg = placeOf('LU');
    expect(ringOpacity(luxembourg, 1)).toBe(1);
    expect(ringOpacity(luxembourg, 8)).toBe(0);
    const between = [3, 4, 5].map((zoom) => ringOpacity(luxembourg, zoom));
    expect(between).toEqual([...between].sort((a, b) => b - a));
  });

  it('goes by how far the country reaches as drawn', () => {
    expect(drawnExtent({ width: 1 / 512, height: 0 }, 0)).toBeCloseTo(1);
    expect(drawnExtent({ width: 0, height: 1 / 512 }, 3)).toBeCloseTo(8);
  });
});

describe('a flag planted where a traveler stands', () => {
  const at = (x: number, y: number) => ({ code: `${x}${y}`, center: { x, y }, width: 0.02, height: 0.02, landSide: 0.02 });
  const here = at(0.5, 0.5);
  /** A pixel, at zoom 2. */
  const PIXEL = 1 / worldSize(2);

  it('is wide enough to tell, however small its country', () => {
    expect(plantedWidth({ ...here, landSide: 0 }, 2, [])).toBe(30);
    expect(plantedWidth(here, 8, [])).toBe(FLAG_BOX.width);
  });

  it('stands over the dot, and under it where it would cover a country to press', () => {
    const side = (...others: ReturnType<typeof at>[]) => plantedSide(here, 2, [], others);
    expect(side()).toBe('over');
    const [north, south, west] = [at(0.5, 0.5 - 20 * PIXEL), at(0.5, 0.5 + 20 * PIXEL), at(0.5 - 60 * PIXEL, 0.5 - 20 * PIXEL)];
    expect([side(north), side(south), side(west), side(north, south)]).toEqual(['under', 'over', 'over', 'over']);
  });
});
