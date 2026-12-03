import { describe, it, expect } from 'vitest';
import { normalizeAngle, toPhotoPose, type PhotoPose } from '../src/pose.js';

function poseOf399927(): PhotoPose {
  return toPhotoPose([6.4, 49.8, 331.6], {
    width: 1500,
    height: 1087,
    heading: 205.23793679418708,
    pitch: 321.4031242761697,
    roll: 349.53218731218396,
    focal: 1696.0078336220436,
    imageUrl: 'https://smapshot/1.jpg',
  });
}

describe('pose', () => {
  it('normalizes angles to (-180, 180]', () => {
    [
      [321.4031242761697, -38.5968757238303],
      [364.67, 4.67],
      [-35.91, -35.91],
      [180, 180],
      [-180, 180],
      [0, 0],
    ].forEach(([input, expected]) => {
      expect(normalizeAngle(input)).toBeCloseTo(expected, 9);
    });
  });

  it('maps smapshot angles to Cesium heading, pitch and roll', () => {
    const pose = poseOf399927();
    expect(pose.heading).toBeCloseTo(-154.76206320581292, 9);
    expect(pose.pitch).toBeCloseTo(-38.5968757238303, 9);
    expect(pose.roll).toBeCloseTo(-10.46781268781604, 9);
  });

  it('derives the field of view of the larger dimension from the focal length', () => {
    const pose = poseOf399927();
    expect((pose.fov * 180) / Math.PI).toBeCloseTo(47.71, 2);
    expect(pose.aspectRatio).toBeCloseTo(1500 / 1087, 9);
    const portrait = toPhotoPose([0, 0, 0], {
      width: 1087,
      height: 1500,
      heading: 0,
      pitch: 0,
      roll: 0,
      focal: 1696.0078336220436,
      imageUrl: '',
    });
    expect((portrait.fov * 180) / Math.PI).toBeCloseTo(47.71, 2);
  });
});
