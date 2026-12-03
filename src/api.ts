import { getPluginAssetUrl, type VcsUiApp } from '@vcmap/ui';
import { name } from '../package.json';
import type { PluginConfig } from './config.js';
import {
  fetchImageRows,
  type ImageRow,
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

export function fetchImages(config: PluginConfig): Promise<ImageRow[]> {
  return fetchImageRows(
    fetchJson,
    config.apiUrl,
    config.collectionId,
    config.states,
  );
}
