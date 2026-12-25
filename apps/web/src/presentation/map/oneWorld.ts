import type { ShapeCollection } from '@flags/countries';

/**
 * The map draws the world once. Drawn as it is, it would be cut at 180 degrees, through Oceania; so the world is turned until the
 * region's middle is the map's. "Turned" is a longitude on that map, from -180 to 180 with the region's middle at 0.
 */
export const middleOf = ([west, , east]: readonly [number, number, number, number]): number => (west + east) / 2;

const halfTurns = (longitude: number): number => Math.floor((longitude + 180) / 360);

/** A longitude, turned. */
export const turned = (longitude: number, middle: number): number => longitude - middle - 360 * halfTurns(longitude - middle);

type Polygon = [number, number][][];

/** Each polygon in one piece: what goes on past the map's edge is drawn at the other one by MapLibre. */
function turnedPolygon(polygon: Polygon, middle: number): Polygon {
  const longitudes = polygon[0]!.map(([longitude]) => longitude);
  const [west, east] = longitudes.reduce(([least, most], longitude) => [Math.min(least, longitude), Math.max(most, longitude)], [Infinity, -Infinity]);
  const shift = middle + 360 * halfTurns((west + east) / 2 - middle);
  return polygon.map((ring) => ring.map(([longitude, latitude]) => [longitude - shift, latitude]));
}

export const turnedShapes = ({ type, features }: ShapeCollection, middle: number): ShapeCollection => ({
  type,
  features: features.map((feature) => ({
    ...feature,
    geometry:
      feature.geometry.type === 'Polygon'
        ? { type: 'Polygon', coordinates: turnedPolygon(feature.geometry.coordinates, middle) }
        : { type: 'MultiPolygon', coordinates: feature.geometry.coordinates.map((polygon) => turnedPolygon(polygon, middle)) },
  })),
});
