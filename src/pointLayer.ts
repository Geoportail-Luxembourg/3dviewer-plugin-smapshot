import { Feature } from 'ol';
import { Point } from 'ol/geom.js';
import { parseGeoJSON, Projection } from '@vcmap/core';
import type { ImageRow, LocationsWithAltitudes } from './smapshotData.js';

export const LAYER_NAME = 'smapshotPhotos';

export const layerConfig = {
  name: LAYER_NAME,
  type: 'VectorLayer',
  properties: { title: 'lux3dviewerPluginSmapshot.title' },
  allowPicking: true,
  vectorProperties: { altitudeMode: 'absolute' },
  style: {
    type: 'VectorStyleItem',
    image: {
      radius: 6,
      fill: { color: '#ff8c00' },
      stroke: { color: '#ffffff', width: 2 },
    },
  },
};

export function buildFeatures(
  locations: LocationsWithAltitudes,
  rows: ImageRow[],
): Feature[] {
  const locationsById = new Map(
    parseGeoJSON(locations).features.map((feature) => [
      feature.getId(),
      feature,
    ]),
  );
  const missing = rows.filter((row) => !locationsById.has(row.id));
  if (missing.length > 0) {
    // eslint-disable-next-line no-console
    console.warn(
      `smapshot: ${missing.length} new images are missing from the locations with altitudes and are clamped to the ground. Update them with "npm run update-locations-with-altitudes" in the smapshot plugin.`,
    );
  }
  return rows.map((row) => {
    const location = locationsById.get(row.id);
    if (location) {
      return location;
    }
    const feature = new Feature({
      geometry: new Point(
        Projection.wgs84ToMercator([row.longitude, row.latitude]),
      ),
      title: row.title,
      state: row.state,
      dateShotMin: row.date_shot_min,
      dateShotMax: row.date_shot_max,
      width: row.width,
      height: row.height,
      olcs_altitudeMode: 'clampToGround',
    });
    feature.setId(row.id);
    return feature;
  });
}
