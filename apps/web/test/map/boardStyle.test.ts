// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { packagedCatalog as catalog } from '../../src/infrastructure/countries/packagedCatalog';
import { boardLayers, flagPointsAt, ringPointsAt } from '../../src/presentation/map/maplibre/boardStyle';
import type { Palette } from '../../src/presentation/map/palette';
import { placesOf } from '../../src/presentation/map/shapes';
import { FLAG_BOX, flagWidth, ZOOM } from '../../src/presentation/map/sizes';

const { countryOf, loadShapes } = catalog;

const places = placesOf(await loadShapes(), (code) => countryOf(code).center);
const placeOf = (code: string) => places.find((place) => place.code === code)!;

describe('a found country’s flag on the map', () => {
  it('shows for every found country, the smaller country’s on top where two overlap', () => {
    const flags = boardLayers(new Proxy({}, { get: () => '#000' }) as Palette).find((layer) => layer.id === 'flags');
    expect(flags).toMatchObject({ layout: { 'icon-allow-overlap': true, 'symbol-sort-key': ['-', 0, ['get', 'landSide']] } });
  });

  it('stands over or under its country’s middle where it is planted, and on top where its country was just pressed', () => {
    const layers = boardLayers(new Proxy({}, { get: () => '#000' }) as Palette);
    const { features } = flagPointsAt(
      ['IT', 'AL', 'XK'].map(placeOf),
      places,
      (code) => countryOf(code).center,
      new Map([
        ['XK', 'over'],
        ['AL', 'under'],
      ]),
      'AL',
    );
    expect([...features].map(({ properties }) => [properties!.code, properties!.side, properties!.pressed])).toEqual([
      ['IT', '', false],
      ['AL', 'under', true],
      ['XK', 'over', false],
    ]);
    expect(layers.slice(-6).map(({ id }) => id)).toEqual(['flags', 'flags-over', 'flags-under', 'pressed', 'pressed-over', 'pressed-under']);
    expect(layers.at(-1)).toMatchObject({ layout: { 'icon-anchor': 'top' }, paint: { 'icon-translate': [0, 11.5] } });
  });

  it('is drawn at each zoom’s size, by the map, kept clear of every other country', () => {
    const [sweden] = flagPointsAt([placeOf('SE')], places, (code) => countryOf(code).center).features;
    expect(sweden!.properties).toMatchObject({ code: 'SE', landSide: placeOf('SE').landSide, flag2: flagWidth(placeOf('SE'), 2, places) / FLAG_BOX.width });
    expect(Object.keys(sweden!.properties!)).toEqual(expect.arrayContaining([`flag${ZOOM.min}`, `flag${ZOOM.max}`]));
    const [greece] = flagPointsAt([placeOf('GR')], places, (code) => countryOf(code).center).features;
    expect(greece!.properties!.flag3).toBeLessThan(flagWidth(placeOf('GR'), 3, []) / FLAG_BOX.width);
  });
});

describe('the edge of a country lit up or pointed out', () => {
  it('lies under the country’s own land, so that it swallows no small island and fills no inlet', () => {
    const layers = boardLayers(new Proxy({}, { get: (_, role) => String(role) }) as Palette);
    const at = (id: string) => layers.findIndex((layer) => layer.id === id);
    expect(at('borders')).toBeLessThan(at('strong-borders'));
    expect(at('edged-land')).toBe(at('strong-borders') + 1);
    // Its land is the color it was, and no other country's is drawn a second time.
    const land = (id: string) => layers[at(id)]!.paint as Record<string, unknown>;
    expect(land('edged-land')['fill-color']).toEqual(land('land')['fill-color']);
    expect(land('edged-land')['fill-opacity']).toEqual(['match', ['string', ['feature-state', 'look'], 'none'], 'lit', 1, 'hint', 1, 0]);
  });
});

describe('the ring round a lit country on the map', () => {
  it('shows by each zoom, at the country’s middle', () => {
    const [luxembourg] = ringPointsAt([placeOf('LU')], (code) => countryOf(code).center).features;
    expect(luxembourg!.properties).toMatchObject({ code: 'LU', ring1: 1, [`ring${ZOOM.max}`]: 0 });
    expect(luxembourg!.geometry).toEqual({ type: 'Point', coordinates: [...countryOf('LU').center] });
  });
});
