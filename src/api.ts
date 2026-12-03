import type { Feature } from 'ol';
import type { Point } from 'ol/geom.js';
import { Projection } from '@vcmap/core';
import { getPluginAssetUrl, type VcsUiApp } from '@vcmap/ui';
import { name } from '../package.json';
import { SMAPSHOT_DATA_URL, type PluginConfig } from './config.js';
import { toPhotoPose, type PhotoPose } from './pose.js';
import {
  fetchImageRows,
  type ImageAttributes,
  type ImageRow,
  type LocationProperties,
  type LocationsWithAltitudes,
} from './smapshotData.js';

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${response.status} for ${url}`);
  }
  return (await response.json()) as T;
}

export async function fetchLocationsWithAltitudes(
  app: VcsUiApp,
  collectionId: number,
): Promise<LocationsWithAltitudes> {
  const url = getPluginAssetUrl(
    app,
    name,
    `plugin-assets/locations-with-altitudes-${collectionId}.geojson`,
  );
  const response = await fetch(url!);
  if (response.status === 404) {
    return { type: 'FeatureCollection', features: [] };
  }
  if (!response.ok) {
    throw new Error(`${response.status} for ${url}`);
  }
  return (await response.json()) as LocationsWithAltitudes;
}

const fetchedPoses = new Map<number, Promise<PhotoPose>>();

export function getPhotoPose(
  config: PluginConfig,
  feature: Feature,
): Promise<PhotoPose> {
  const properties = feature.getProperties() as LocationProperties;
  if (properties.heading !== undefined) {
    const [x, y, z] = (feature.getGeometry() as Point).getCoordinates();
    const [lon, lat] = Projection.mercatorToWgs84([x, y]);
    return Promise.resolve(toPhotoPose([lon, lat, z], properties));
  }
  const id = feature.getId() as number;
  if (!fetchedPoses.has(id)) {
    fetchedPoses.set(
      id,
      fetchJson<ImageAttributes>(
        `${config.apiUrl}/images/${id}/attributes/?image_width=1024`,
      ).then(({ pose, media }) =>
        toPhotoPose([pose.longitude, pose.latitude, pose.altitude], {
          width: properties.width,
          height: properties.height,
          heading: pose.azimuth,
          pitch: pose.tilt,
          roll: pose.roll,
          focal: pose.focal,
          imageUrl: media.image_url,
        }),
      ),
    );
  }
  return fetchedPoses.get(id)!;
}

export function fetchImages(config: PluginConfig): Promise<ImageRow[]> {
  return fetchImageRows(
    fetchJson,
    config.apiUrl,
    config.collectionId,
    config.states,
  );
}

export function toDataUrl(config: PluginConfig, url: string): string {
  return url.startsWith(SMAPSHOT_DATA_URL)
    ? `${config.dataUrl}${url.slice(SMAPSHOT_DATA_URL.length)}`
    : url;
}
