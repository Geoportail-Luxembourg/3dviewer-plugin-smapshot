import {
  Cartesian3,
  HeadingPitchRoll,
  Math as CesiumMath,
  Matrix3,
  Matrix4,
  Quaternion,
  Transforms,
} from '@vcmap-cesium/engine';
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

function halfTangents({ fov, aspectRatio }: PhotoPose): [number, number] {
  const larger = Math.tan(fov / 2);
  return aspectRatio >= 1
    ? [larger, larger / aspectRatio]
    : [larger * aspectRatio, larger];
}

const PHOTO_VIEW_FRACTION = 0.85;

/** Cesium PerspectiveFrustum.fov showing the whole photo, with a margin, on a screen of the given aspect ratio */
export function fitFov(pose: PhotoPose, screenAspectRatio: number): number {
  const [x, y] = halfTangents(pose);
  const halfTangent =
    screenAspectRatio >= 1
      ? Math.max(x, y * screenAspectRatio)
      : Math.max(y, x / screenAspectRatio);
  return 2 * Math.atan(halfTangent / PHOTO_VIEW_FRACTION);
}

/**
 * Model matrix placing a unit plane (Cesium PlaneGeometry) at the given distance in front of the camera,
 * filling its field of view. Same camera orientation as Camera.setView.
 */
export function photoPlaneMatrix(pose: PhotoPose, distance: number): Matrix4 {
  const hpr = HeadingPitchRoll.fromDegrees(pose.heading, pose.pitch, pose.roll);
  hpr.heading -= CesiumMath.PI_OVER_TWO;
  const rotation = Matrix3.fromQuaternion(Quaternion.fromHeadingPitchRoll(hpr));
  const direction = Matrix3.getColumn(rotation, 0, new Cartesian3());
  const up = Matrix3.getColumn(rotation, 2, new Cartesian3());
  const right = Cartesian3.cross(direction, up, new Cartesian3());
  const [x, y] = halfTangents(pose);
  const local = new Matrix4(
    right.x * 2 * distance * x,
    up.x * 2 * distance * y,
    -direction.x,
    direction.x * distance,
    right.y * 2 * distance * x,
    up.y * 2 * distance * y,
    -direction.y,
    direction.y * distance,
    right.z * 2 * distance * x,
    up.z * 2 * distance * y,
    -direction.z,
    direction.z * distance,
    0,
    0,
    0,
    1,
  );
  const enu = Transforms.eastNorthUpToFixedFrame(
    Cartesian3.fromDegrees(...pose.position),
  );
  return Matrix4.multiply(enu, local, new Matrix4());
}
