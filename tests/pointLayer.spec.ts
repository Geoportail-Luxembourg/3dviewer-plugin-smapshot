import { describe, it, expect, vi, afterEach } from 'vitest';
import { Projection } from '@vcmap/core';
import type { Point } from 'ol/geom.js';
import { buildFeatures } from '../src/pointLayer.js';
import {
  toLocationFeature,
  type ImageAttributes,
  type ImageRow,
  type LocationsWithAltitudes,
} from '../src/smapshotData.js';

function rowWith(id: number): ImageRow {
  return {
    id,
    title: `image ${id}`,
    state: 'validated',
    longitude: 6.42383,
    latitude: 49.81599,
    width: 1500,
    height: 1087,
    // eslint-disable-next-line @typescript-eslint/naming-convention
    date_shot_min: '1948-01-01',
    // eslint-disable-next-line @typescript-eslint/naming-convention
    date_shot_max: '1948-12-31',
  };
}

const attributes: ImageAttributes = {
  pose: {
    longitude: 6.423826,
    latitude: 49.815994,
    altitude: 331.6,
    azimuth: 205.2,
    tilt: 321.4,
    roll: 349.5,
    focal: 1696,
  },
  // eslint-disable-next-line @typescript-eslint/naming-convention
  media: { image_url: 'https://smapshot/1.jpg' },
};

function locationsWith(...ids: number[]): LocationsWithAltitudes {
  return {
    type: 'FeatureCollection',
    features: ids.map((id) => toLocationFeature(rowWith(id), attributes)),
  };
}

describe('buildFeatures', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('places listed images at their camera altitude', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const [feature] = buildFeatures(locationsWith(1), [rowWith(1)]);
    expect(feature.getId()).toBe(1);
    expect(feature.get('olcs_altitudeMode')).toBeUndefined();
    const [x, y, z] = (feature.getGeometry() as Point).getCoordinates();
    expect(Projection.mercatorToWgs84([x, y])[0]).toBeCloseTo(6.423826, 6);
    expect(z).toBeCloseTo(331.6, 6);
    expect(warn).not.toHaveBeenCalled();
  });

  it('clamps listed images without altitude to the ground and warns', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const features = buildFeatures(locationsWith(1), [rowWith(1), rowWith(2)]);
    expect(features.map((f) => f.getId())).toEqual([1, 2]);
    expect(features[1].get('olcs_altitudeMode')).toBe('clampToGround');
    expect(features[1].get('title')).toBe('image 2');
    expect(features[1].get('dateShotMin')).toBe('1948-01-01');
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0][0]).toContain('1 new images');
  });

  it('only shows listed images', () => {
    const features = buildFeatures(locationsWith(1, 2), [rowWith(2)]);
    expect(features.map((f) => f.getId())).toEqual([2]);
  });
});
