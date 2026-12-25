import { feature } from '#topojson-client';

/** A country (`code`), or land that is only scenery (`code: null`): Greenland, Antarctica, Western Sahara… */
export interface ShapeFeature {
  readonly type: 'Feature';
  /** The country's code, for a map's feature state; scenery has none. */
  readonly id?: string;
  readonly properties: { readonly code: string | null };
  readonly geometry:
    | { readonly type: 'Polygon'; readonly coordinates: [number, number][][] }
    | { readonly type: 'MultiPolygon'; readonly coordinates: [number, number][][][] };
}

export interface ShapeCollection {
  readonly type: 'FeatureCollection';
  readonly features: ShapeFeature[];
}

/**
 * The land shapes as GeoJSON, from what `@flags/countries/shapes` holds (TopoJSON). A shape that crosses the antimeridian
 * (Russia, Fiji) goes on past 180 degrees east rather than being cut there, so no seam is drawn through it.
 */
export function shapesToGeoJson(shapes: { readonly objects: { readonly shapes: object } }): ShapeCollection {
  return feature(shapes, shapes.objects.shapes) as ShapeCollection;
}
