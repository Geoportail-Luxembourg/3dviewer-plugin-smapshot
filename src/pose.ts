import type { LocationProperties } from './smapshotData.js';

export type PhotoPose = {
  position: [number, number, number];
  heading: number;
  pitch: number;
  roll: number;
  /** radians, of the larger image dimension, as Cesium's PerspectiveFrustum.fov */
  fov: number;
  aspectRatio: number;
  imageUrl: string;
};

export function normalizeAngle(degrees: number): number {
  const angle = (((degrees % 360) + 360) % 360) - 360;
  return angle <= -180 ? angle + 360 : angle;
}

export function toPhotoPose(
  position: [number, number, number],
  {
    width,
    height,
    heading,
    pitch,
    roll,
    focal,
    imageUrl,
  }: Pick<
    LocationProperties,
    'width' | 'height' | 'heading' | 'pitch' | 'roll' | 'focal' | 'imageUrl'
  >,
): PhotoPose {
  return {
    position,
    heading: normalizeAngle(heading),
    pitch: normalizeAngle(pitch),
    roll: normalizeAngle(roll),
    fov: 2 * Math.atan(Math.max(width, height) / 2 / focal),
    aspectRatio: width / height,
    imageUrl,
  };
}
