import { describe, it, expect } from 'vitest';
import { Cartesian3, Matrix4, Transforms } from '@vcmap-cesium/engine';
import {
  fitFov,
  normalizeAngle,
  photoPlaneMatrix,
  toPhotoPose,
  type PhotoPose,
} from '../src/pose.js';

function poseOf399927(): PhotoPose {
  return toPhotoPose(
    [6.423826380307274, 49.81599356602282, 331.61821273507576],
    {
      width: 1500,
      height: 1087,
      heading: 205.23793679418708,
      pitch: 321.4031242761697,
      roll: 349.53218731218396,
      focal: 1696.0078336220436,
      imageUrl: 'https://smapshot/1.jpg',
    },
  );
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

  it('places the photo plane where smapshot places it', () => {
    // corners of smapshot's glTF for image 399927 in ENU metres around the camera
    const smapshotCorners = {
      bottomLeft: [12.7, -72.9, -105.5],
      topRight: [-88.1, -87, -35.6],
      topLeft: [5.7, -118.7, -49.8],
      bottomRight: [-81, -41.2, -91.3],
    };
    const planeCorners = {
      bottomLeft: [-0.5, -0.5],
      topRight: [0.5, 0.5],
      topLeft: [-0.5, 0.5],
      bottomRight: [0.5, -0.5],
    };
    const pose = poseOf399927();
    const matrix = photoPlaneMatrix(pose, 10);
    const toEnu = Matrix4.inverse(
      Transforms.eastNorthUpToFixedFrame(
        Cartesian3.fromDegrees(...pose.position),
      ),
      new Matrix4(),
    );
    (Object.keys(planeCorners) as (keyof typeof planeCorners)[]).forEach(
      (corner) => {
        const [x, y] = planeCorners[corner];
        const world = Matrix4.multiplyByPoint(
          matrix,
          new Cartesian3(x, y, 0),
          new Cartesian3(),
        );
        const enu = Matrix4.multiplyByPoint(toEnu, world, new Cartesian3());
        const angle = Cartesian3.angleBetween(
          enu,
          Cartesian3.fromArray(smapshotCorners[corner]),
        );
        expect((angle * 180) / Math.PI).toBeLessThan(0.1);
      },
    );
  });

  it('fits the whole photo on 85 % of the screen', () => {
    const pose = poseOf399927();
    const [x, y] = [750 / 1696.0078336220436, 543.5 / 1696.0078336220436];
    const fitted = (sa: number): number =>
      Math.tan(fitFov(pose, sa) / 2) * 0.85;
    expect(fitted(2)).toBeCloseTo(Math.max(x, y * 2), 9);
    expect(fitted(1.2)).toBeCloseTo(x, 9);
    expect(fitted(0.5)).toBeCloseTo(x / 0.5, 9);
  });
});
