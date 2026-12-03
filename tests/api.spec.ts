import { describe, it, expect, vi, afterEach } from 'vitest';
import type { VcsUiApp } from '@vcmap/ui';
import { fetchLocationsWithAltitudes } from '../src/api.js';

vi.mock('@vcmap/ui', () => ({
  getPluginAssetUrl: (): string => 'https://plugin/locations.geojson',
}));

const app = null as unknown as VcsUiApp;

describe('fetchLocationsWithAltitudes', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns no locations if the collection has none', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('', { status: 404 }))),
    );
    await expect(fetchLocationsWithAltitudes(app, 8)).resolves.toEqual({
      type: 'FeatureCollection',
      features: [],
    });
  });

  it('fails on other errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('', { status: 500 }))),
    );
    await expect(fetchLocationsWithAltitudes(app, 67)).rejects.toThrow('500');
  });
});
