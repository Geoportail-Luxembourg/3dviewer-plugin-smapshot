import {
  Color,
  GeometryInstance,
  Material,
  MaterialAppearance,
  type PerspectiveFrustum,
  PlaneGeometry,
  Primitive,
  VertexFormat,
  type Scene,
} from '@vcmap-cesium/engine';
import type { Feature } from 'ol';
import {
  AbstractInteraction,
  CesiumMap,
  EventType,
  Viewpoint,
  vcsLayerName,
  type InteractionEvent,
} from '@vcmap/core';
import { getPhotoPose, toDataUrl } from './api.js';
import type { PluginConfig } from './config.js';
import { fitFov, photoPlaneMatrix, type PhotoPose } from './pose.js';

const PLANE_DISTANCE_M = 10;
const PHOTO_OPACITY = 0.8;

function createPhotoPrimitive(pose: PhotoPose, imageUrl: string): Primitive {
  return new Primitive({
    geometryInstances: new GeometryInstance({
      // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- Cesium typings
      geometry: new PlaneGeometry({
        vertexFormat: VertexFormat.POSITION_AND_ST,
      }),
      modelMatrix: photoPlaneMatrix(pose, PLANE_DISTANCE_M),
    }),
    // eslint-disable-next-line @typescript-eslint/no-unsafe-class-instance-assignment -- Cesium typings
    appearance: new MaterialAppearance({
      material: Material.fromType('Image', {
        image: imageUrl,
        color: new Color(1, 1, 1, PHOTO_OPACITY),
      }),
      translucent: true,
      closed: false,
    }),
    asynchronous: false,
  });
}

export default class PhotoClickInteraction extends AbstractInteraction {
  private _photo:
    { scene: Scene; primitive: Primitive; previousFov: number } | undefined;

  private _openingId: string | number | undefined;

  constructor(
    private _config: PluginConfig,
    private _layerName: string,
  ) {
    super(EventType.CLICK);
  }

  close(): void {
    this._openingId = undefined;
    if (this._photo) {
      const { scene, primitive, previousFov } = this._photo;
      scene.primitives.remove(primitive);
      (scene.camera.frustum as PerspectiveFrustum).fov = previousFov;
      this._photo = undefined;
    }
  }

  private async _open(map: CesiumMap, feature: Feature): Promise<void> {
    const id = feature.getId();
    this._openingId = id;
    const pose = await getPhotoPose(this._config, feature);
    const scene = map.getScene();
    if (this._openingId !== id || !scene) {
      return;
    }
    await map.gotoViewpoint(
      new Viewpoint({
        cameraPosition: pose.position,
        heading: pose.heading,
        pitch: pose.pitch,
        roll: pose.roll,
        animate: true,
      }),
    );
    if (this._openingId !== id) {
      return;
    }
    this.close();
    const frustum = scene.camera.frustum as PerspectiveFrustum;
    const previousFov = frustum.fov;
    frustum.fov = fitFov(pose, frustum.aspectRatio);
    this._photo = {
      scene,
      primitive: scene.primitives.add(
        createPhotoPrimitive(pose, toDataUrl(this._config, pose.imageUrl)),
      ) as Primitive,
      previousFov,
    };
  }

  pipe(event: InteractionEvent): Promise<InteractionEvent> {
    const feature = event.feature as Feature | undefined;
    if (
      event.map instanceof CesiumMap &&
      feature &&
      (feature as unknown as Record<symbol, unknown>)[vcsLayerName] ===
        this._layerName
    ) {
      event.stopPropagation = true;
      this._open(event.map, feature).catch((e: unknown) => {
        // eslint-disable-next-line no-console
        console.error('smapshot: opening photo failed', e);
      });
    } else {
      this.close();
    }
    return Promise.resolve(event);
  }

  destroy(): void {
    this.close();
    super.destroy();
  }
}
