import {
  Camera,
  Cartesian3,
  Color,
  HeadingPitchRoll,
  PerspectiveFrustum,
  type Scene,
} from '@vcmap-cesium/engine';
import type { Feature } from 'ol';
import {
  AbstractInteraction,
  CesiumMap,
  EventType,
  getFeatureFromPickObject,
  VcsCameraPrimitive,
  vcsLayerName,
  type InteractionEvent,
} from '@vcmap/core';
import { getPhotoPose } from './api.js';
import type { PluginConfig } from './config.js';
import type { PhotoPose } from './pose.js';

const THROTTLE_MS = 50;
const PICK_SIZE_PX = 10;
const FRUSTUM_LENGTH_M = 100;

function createFrustumPrimitive(
  scene: Scene,
  pose: PhotoPose,
): VcsCameraPrimitive {
  const camera = new Camera(scene);
  camera.frustum = new PerspectiveFrustum({
    fov: pose.fov,
    aspectRatio: pose.aspectRatio,
    near: 1,
    far: FRUSTUM_LENGTH_M,
  });
  camera.setView({
    destination: Cartesian3.fromDegrees(...pose.position),
    orientation: HeadingPitchRoll.fromDegrees(
      pose.heading,
      pose.pitch,
      pose.roll,
    ),
  });
  return new VcsCameraPrimitive({
    camera,
    allowPicking: false,
    color: Color.GRAY,
  });
}

export default class PhotoHoverInteraction extends AbstractInteraction {
  private _lastPickTime = 0;

  private _featureId: string | number | undefined;

  private _frustum: { scene: Scene; primitive: VcsCameraPrimitive } | undefined;

  constructor(
    private _config: PluginConfig,
    private _layerName: string,
  ) {
    super(EventType.MOVE);
  }

  private _clear(): void {
    this._featureId = undefined;
    if (this._frustum) {
      this._frustum.scene.primitives.remove(this._frustum.primitive);
      this._frustum = undefined;
    }
  }

  pipe(event: InteractionEvent): Promise<InteractionEvent> {
    const now = Date.now();
    if (now - this._lastPickTime < THROTTLE_MS) {
      return Promise.resolve(event);
    }
    this._lastPickTime = now;
    const scene =
      event.map instanceof CesiumMap ? event.map.getScene() : undefined;
    const picked = scene?.pick(
      event.windowPosition,
      PICK_SIZE_PX,
      PICK_SIZE_PX,
    ) as object | undefined;
    const feature = picked
      ? (getFeatureFromPickObject(picked) as Feature | undefined)
      : undefined;
    if (
      !scene ||
      !feature ||
      (feature as unknown as Record<symbol, unknown>)[vcsLayerName] !==
        this._layerName
    ) {
      this._clear();
      return Promise.resolve(event);
    }
    const id = feature.getId();
    if (id !== this._featureId) {
      this._clear();
      this._featureId = id;
      getPhotoPose(this._config, feature)
        .then((pose) => {
          if (this._featureId === id) {
            this._frustum = {
              scene,
              primitive: scene.primitives.add(
                createFrustumPrimitive(scene, pose),
              ) as VcsCameraPrimitive,
            };
          }
        })
        .catch((e: unknown) => {
          // eslint-disable-next-line no-console
          console.error('smapshot: loading photo pose failed', e);
        });
    }
    return Promise.resolve(event);
  }

  destroy(): void {
    this._clear();
    super.destroy();
  }
}
