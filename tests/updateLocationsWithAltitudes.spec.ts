/* eslint-disable @typescript-eslint/naming-convention -- smapshot API and HTTP header names */
import { describe, it, expect, vi } from 'vitest';
import {
  fetchImageRows,
  toLocationFeature,
  type ImageAttributes,
  type ImageRow,
  type LocationFeature,
} from '../src/smapshotData.js';
import {
  createFetchJson,
  selectRowsToFetch,
  updateLocationsWithAltitudes,
} from '../scripts/updateLocationsWithAltitudes.js';

const row: ImageRow = {
  id: 399927,
  title: 'Echternach',
  state: 'validated',
  longitude: 6.42383,
  latitude: 49.81599,
  width: 1500,
  height: 1087,
  date_shot_min: '1963-01-01',
  date_shot_max: '1963-12-31',
};

const attributes: ImageAttributes = {
  pose: {
    longitude: 6.423826380307274,
    latitude: 49.81599356602282,
    altitude: 331.61821273507576,
    azimuth: 205.23793679418708,
    tilt: 321.4031242761697,
    roll: 349.53218731218396,
    focal: 1696.0078336220436,
  },
  media: {
    image_url:
      'https://smapshot.heig-vd.ch/api/v1/data/collections/67/images/1024/399927.jpg',
  },
};

function rowWith(id: number, state = 'validated'): ImageRow {
  return { ...row, id, state };
}

function featureWith(id: number, state = 'validated'): LocationFeature {
  return toLocationFeature(rowWith(id, state), attributes);
}

const noWait = (): Promise<void> => Promise.resolve();

describe('updateLocationsWithAltitudes script', () => {
  describe('toLocationFeature', () => {
    it('places the point at the camera position and keeps the pose', () => {
      const feature = toLocationFeature(row, attributes);
      expect(feature.id).toBe(399927);
      expect(feature.geometry.coordinates).toEqual([
        6.423826380307274, 49.81599356602282, 331.61821273507576,
      ]);
      expect(feature.properties).toMatchObject({
        state: 'validated',
        width: 1500,
        height: 1087,
        heading: 205.23793679418708,
        pitch: 321.4031242761697,
        roll: 349.53218731218396,
        focal: 1696.0078336220436,
        imageUrl: attributes.media.image_url,
      });
    });
  });

  describe('fetchImageRows', () => {
    it('pages until count rows are loaded', async () => {
      const urls: string[] = [];
      const fetchJson = vi.fn((url: string) => {
        urls.push(url);
        const offset = Number(new URL(url).searchParams.get('offset'));
        return Promise.resolve({
          count: 3,
          rows: [rowWith(offset), rowWith(offset + 1)].slice(0, 3 - offset),
        });
      });
      const rows = await fetchImageRows(fetchJson as never, 'https://api', 67, [
        'validated',
        'waiting_validation',
      ]);
      expect(rows.map(({ id }) => id)).toEqual([0, 1, 2]);
      expect(urls).toHaveLength(2);
      const params = new URL(urls[1]).searchParams;
      expect(params.get('collection_id')).toBe('67');
      expect(params.get('offset')).toBe('2');
      expect(params.getAll('state[]')).toEqual([
        'validated',
        'waiting_validation',
      ]);
    });
  });

  describe('selectRowsToFetch', () => {
    it('selects new images and images whose state changed', () => {
      const rows = [rowWith(1), rowWith(2), rowWith(3)];
      const existing = [featureWith(1), featureWith(2, 'waiting_validation')];
      expect(selectRowsToFetch(rows, existing).map(({ id }) => id)).toEqual([
        2, 3,
      ]);
    });
  });

  describe('updateLocationsWithAltitudes', () => {
    it('fetches only missing poses and drops images no longer listed', async () => {
      const fetchJson = vi.fn((url: string) => {
        if (url.includes('/attributes/')) {
          return Promise.resolve(attributes);
        }
        return Promise.resolve({ count: 2, rows: [rowWith(1), rowWith(2)] });
      });
      const { locations, fetched } = await updateLocationsWithAltitudes(
        67,
        [featureWith(1), featureWith(9)],
        fetchJson as never,
        noWait,
      );
      expect(fetched).toBe(1);
      expect(fetchJson).toHaveBeenCalledWith(
        'https://smapshot.heig-vd.ch/api/v1/images/2/attributes/?image_width=1024',
      );
      expect(locations.features.map(({ id }) => id)).toEqual([1, 2]);
    });
  });

  describe('createFetchJson', () => {
    it('retries on 429, honouring Retry-After', async () => {
      const fetchFn = vi
        .fn()
        .mockResolvedValueOnce(
          new Response('', { status: 429, headers: { 'Retry-After': '3' } }),
        )
        .mockResolvedValueOnce(new Response('{"ok":true}'));
      const wait = vi.fn(noWait);
      const fetchJson = createFetchJson({ fetchFn, wait });
      await expect(fetchJson('https://api/x')).resolves.toEqual({ ok: true });
      expect(wait).toHaveBeenCalledWith(3000);
    });

    it('aborts after repeated failures', async () => {
      const fetchFn = vi.fn(() =>
        Promise.resolve(new Response('', { status: 503 })),
      );
      const fetchJson = createFetchJson({ fetchFn, wait: noWait, retries: 2 });
      await expect(fetchJson('https://api/x')).rejects.toThrow('503');
      expect(fetchFn).toHaveBeenCalledTimes(3);
    });

    it('does not retry client errors', async () => {
      const fetchFn = vi.fn(() =>
        Promise.resolve(new Response('', { status: 404 })),
      );
      const fetchJson = createFetchJson({ fetchFn, wait: noWait });
      await expect(fetchJson('https://api/x')).rejects.toThrow('404');
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });
  });
});
