import type { ShapeCollection } from '@flags/countries';
import type { ExpressionSpecification, GeoJSONSourceSpecification, LayerSpecification, StyleSpecification, SymbolLayerSpecification } from 'maplibre-gl';
import type { Palette } from '../palette';
import { PLANTED_FOOT, plantedWidth, type Side } from '../planted';
import type { Place } from '../shapes';
import { FLAG_BOX, flagWidth, ringOpacity, ZOOM } from '../sizes';

type GeoJsonData = Extract<GeoJSONSourceSpecification['data'], { type: 'FeatureCollection' }>;
export type CenterOf = (code: string) => readonly [longitude: number, latitude: number];

/** The whole zooms of the map's range; it is drawn in a straight line between them. */
const ZOOMS = Array.from({ length: ZOOM.max - ZOOM.min + 1 }, (_, i) => ZOOM.min + i);
/** The ring round a lit country too small to see, in pixels: inside it, round it, and the line on both sides. */
const RING = { radius: 14, width: 4, line: 1.5 } as const;

/**
 * How wide the edge of a country lit up or pointed out shows, in pixels, all of it outside its coast: the line is drawn twice as wide,
 * and the country's own land over its inner half (`edged-land`). So the line fills no inlet and swallows no small island.
 */
const EDGE = { lit: 1.25, hint: 2.5 } as const;
/** The looks that have an edge, as an opacity: only theirs shows. */
const EDGED = { lit: 1, hint: 1 } as const;

/** `value` at each whole zoom, in a straight line between them. */
const byZoom = (value: (zoom: number) => unknown): ExpressionSpecification =>
  ['interpolate', ['linear'], ['zoom'], ...ZOOMS.flatMap((zoom) => [zoom, value(zoom)])] as unknown as ExpressionSpecification;

/** By the look the country was given (`setFeatureState`). */
const byLook = (looks: Readonly<Record<string, unknown>>, otherwise: unknown): ExpressionSpecification =>
  ['match', ['string', ['feature-state', 'look'], 'none'], ...Object.entries(looks).flat(), otherwise] as unknown as ExpressionSpecification;

const fillOf = (p: Palette): ExpressionSpecification => byLook({ open: p.open, hint: p.open, lit: p.lit, found: p.found, wrong: p.wrong }, p.scenery);

/** A lit country's ring, where the country is too small to see: computed for each place at each zoom (`ringPointsAt`). */
const ringShown = byZoom((zoom) => ['*', ['get', `ring${zoom}`], byLook({ lit: 1 }, 0)]);

/** A flag on the map, sized for its country at each zoom (`flagPointsAt`). */
const FLAGS = {
  type: 'symbol',
  source: 'flags',
  layout: {
    'icon-image': ['get', 'code'],
    'icon-size': byZoom((zoom) => ['get', `flag${zoom}`]),
    // Every found country keeps its flag, the smaller country's on top where two overlap. MapLibre would otherwise hide
    // one of two flags that don't touch: it sizes their collision boxes a whole zoom level larger than they're drawn.
    'icon-allow-overlap': true,
    'symbol-sort-key': ['-', 0, ['get', 'landSide']],
  },
  // One may lie there before it is to be seen (`MapLibreBoard.showFlags`).
  paint: { 'icon-opacity': ['case', ['boolean', ['feature-state', 'shown'], false], 1, 0] },
} as const satisfies Omit<SymbolLayerSpecification, 'id'>;

/** The flags on their country's middle, and those that stand beside it, clear of the dot there (`planted.ts`): a layer for each side. */
const flagLayers = (id: string, isPressed: boolean): SymbolLayerSpecification[] =>
  ([null, 'over', 'under'] as const).map((side) => ({
    id: side === null ? id : `${id}-${side}`,
    filter: ['all', ['==', ['get', 'side'], side ?? ''], ['==', ['get', 'pressed'], isPressed]] satisfies ExpressionSpecification,
    ...FLAGS,
    ...(side !== null && {
      layout: { ...FLAGS.layout, 'icon-anchor': side === 'over' ? 'bottom' : 'top' },
      paint: { ...FLAGS.paint, 'icon-translate': [0, side === 'over' ? -PLANTED_FOOT : PLANTED_FOOT] },
    }),
  }));

/** The layers, bottom up. Nothing here needs a font or a request. */
export function boardLayers(p: Palette): LayerSpecification[] {
  return [
    { id: 'sea', type: 'background', paint: { 'background-color': p.sea } },
    { id: 'land', type: 'fill', source: 'countries', paint: { 'fill-color': fillOf(p), 'fill-antialias': false } },
    { id: 'wrong', type: 'fill', source: 'countries', paint: { 'fill-pattern': 'hatch', 'fill-opacity': byLook({ wrong: 1 }, 0) } },
    {
      id: 'borders',
      type: 'line',
      source: 'countries',
      layout: { 'line-join': 'round' },
      paint: { 'line-color': p.border, 'line-width': byZoom((z) => Math.max(0.5, 0.5 + z * 0.15)) },
    },
    {
      id: 'strong-borders',
      type: 'line',
      source: 'countries',
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': byLook({ lit: p['lit-line'] }, p.strong),
        'line-width': byLook({ lit: 2 * EDGE.lit, hint: 2 * EDGE.hint }, 0),
        'line-opacity': byLook(EDGED, 0),
      },
    },
    // Smoothed (`fill-antialias`), unlike the land below: its rim shows, on the edge's line, where the land's own is under the borders.
    { id: 'edged-land', type: 'fill', source: 'countries', paint: { 'fill-color': fillOf(p), 'fill-opacity': byLook(EDGED, 0) } },
    // Two neighbors lit up cover each other's edge where they meet: their border is drawn over them, or they would look like one country.
    {
      id: 'lit-borders',
      type: 'line',
      source: 'countries',
      layout: { 'line-join': 'round' },
      paint: { 'line-color': p['lit-line'], 'line-width': EDGE.lit, 'line-opacity': byLook({ lit: 1 }, 0) },
    },
    {
      id: 'ring-lines',
      type: 'circle',
      source: 'places',
      paint: {
        'circle-radius': RING.radius,
        'circle-opacity': 0,
        'circle-stroke-color': p['lit-line'],
        'circle-stroke-width': RING.width + 2 * RING.line,
        'circle-stroke-opacity': ringShown,
      },
    },
    {
      id: 'rings',
      type: 'circle',
      source: 'places',
      paint: {
        'circle-radius': RING.radius + RING.line,
        'circle-opacity': 0,
        'circle-stroke-color': p.lit,
        'circle-stroke-width': RING.width,
        'circle-stroke-opacity': ringShown,
      },
    },
    ...flagLayers('flags', false),
    // The country just pressed by mistake: its flag is to be seen.
    ...flagLayers('pressed', true),
  ];
}

/** The countries as points, with how much of a lit one's ring shows at each zoom. */
export const ringPointsAt = (places: readonly Place[], centerOf: CenterOf): GeoJsonData => ({
  type: 'FeatureCollection',
  features: places.map((place) => ({
    type: 'Feature',
    properties: { code: place.code, ...Object.fromEntries(ZOOMS.map((zoom) => [`ring${zoom}`, ringOpacity(place, zoom)])) },
    geometry: { type: 'Point', coordinates: [...centerOf(place.code)] },
  })),
});

/**
 * The found countries as points, with their flags' sizes at each zoom, kept clear of every other country's middle (`flagWidth`); those of
 * `planted` beside it, on their side. `pressed` is the country just pressed by mistake: its flag lies on top.
 */
export const flagPointsAt = (
  found: readonly Place[],
  places: readonly Place[],
  centerOf: CenterOf,
  planted: ReadonlyMap<string, Side> = new Map(),
  pressed?: string,
): GeoJsonData => ({
  type: 'FeatureCollection',
  features: found.map((place) => ({
    type: 'Feature',
    properties: {
      code: place.code,
      landSide: place.landSide,
      side: planted.get(place.code) ?? '',
      pressed: place.code === pressed,
      ...Object.fromEntries(ZOOMS.map((zoom) => [`flag${zoom}`, (planted.has(place.code) ? plantedWidth : flagWidth)(place, zoom, places) / FLAG_BOX.width])),
    },
    geometry: { type: 'Point', coordinates: [...centerOf(place.code)] },
  })),
});

export function boardStyle(p: Palette, shapes: ShapeCollection, places: readonly Place[], centerOf: CenterOf): StyleSpecification {
  return {
    version: 8,
    sources: {
      countries: { type: 'geojson', data: shapes as never, promoteId: 'code', tolerance: 0.2 },
      places: { type: 'geojson', data: ringPointsAt(places, centerOf), promoteId: 'code' },
      flags: { type: 'geojson', data: flagPointsAt([], places, centerOf), promoteId: 'code' },
    },
    layers: boardLayers(p),
  };
}
