import { describe, it, expect, vi, afterEach } from 'vitest';
import { Feature } from 'ol';
import { Point } from 'ol/geom.js';
import { Projection } from '@vcmap/core';
import type { VcsUiApp } from '@vcmap/ui';
import {
  fetchLocationsWithAltitudes,
  getPhotoPose,
  toDataUrl,
} from '../src/api.js';
import { getDefaultConfig } from '../src/config.js';

vi.mock('@vcmap/ui', () => ({
  getPluginAssetUrl: (): string => 'https://plugin/locations.geojson',
}));

const app = null as unknown as VcsUiApp;

function respondWith(status: number, body = ''): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(body, { status }))),
  );
}

describe('api', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('fetchLocationsWithAltitudes', () => {
    it('returns no locations if the collection has none', async () => {
      respondWith(404);
      await expect(fetchLocationsWithAltitudes(app, 8)).resolves.toEqual({
        type: 'FeatureCollection',
        features: [],
      });
    });

    it('fails on other errors', async () => {
      respondWith(500);
      await expect(fetchLocationsWithAltitudes(app, 67)).rejects.toThrow('500');
    });
  });

  describe('getPhotoPose', () => {
    it('reads the pose of a location with altitude without fetching', async () => {
      respondWith(500);
      const feature = new Feature({
        geometry: new Point([
          ...Projection.wgs84ToMercator([6.4, 49.8]),
          331.6,
        ]),
        width: 1500,
        height: 1087,
        heading: 205.2,
        pitch: 321.4,
        roll: 0,
        focal: 1696,
        imageUrl: 'https://smapshot/1.jpg',
      });
      const pose = await getPhotoPose(getDefaultConfig(), feature);
      expect(fetch).not.toHaveBeenCalled();
      expect(pose.position[0]).toBeCloseTo(6.4, 9);
      expect(pose.position[2]).toBe(331.6);
      expect(pose.heading).toBeCloseTo(-154.8, 9);
    });

    it('fetches the pose of a clamped image once', async () => {
      respondWith(
        200,
        JSON.stringify({
          pose: {
            longitude: 6.4,
            latitude: 49.8,
            altitude: 331.6,
            azimuth: 205.2,
            tilt: 321.4,
            roll: 0,
            focal: 1696,
          },
          // eslint-disable-next-line @typescript-eslint/naming-convention
          media: { image_url: 'https://smapshot/2.jpg' },
        }),
      );
      const feature = new Feature({
        geometry: new Point(Projection.wgs84ToMercator([6.4, 49.8])),
        width: 1500,
        height: 1087,
      });
      feature.setId(2);
      const config = getDefaultConfig();
      const [pose] = await Promise.all([
        getPhotoPose(config, feature),
        getPhotoPose(config, feature),
      ]);
      expect(fetch).toHaveBeenCalledOnce();
      expect(fetch).toHaveBeenCalledWith(
        'https://smapshot.heig-vd.ch/api/v1/images/2/attributes/?image_width=1024',
      );
      expect(pose.position).toEqual([6.4, 49.8, 331.6]);
      expect(pose.pitch).toBeCloseTo(-38.6, 9);
      expect(pose.imageUrl).toBe('https://smapshot/2.jpg');
    });
  });

  describe('toDataUrl', () => {
    it('loads smapshot data through the configured data url', () => {
      const config = { ...getDefaultConfig(), dataUrl: '/smapshot-data' };
      expect(
        toDataUrl(
          config,
          'https://smapshot.heig-vd.ch/api/v1/data/collections/67/images/1024/399927.jpg',
        ),
      ).toBe('/smapshot-data/collections/67/images/1024/399927.jpg');
      expect(toDataUrl(config, 'https://iiif/1.jpg')).toBe(
        'https://iiif/1.jpg',
      );
    });
  });
});
