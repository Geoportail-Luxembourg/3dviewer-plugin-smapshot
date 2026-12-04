import {
  Cartesian2,
  Cartesian3,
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
  VcsEvent,
  Viewpoint,
  vcsLayerName,
  type InteractionEvent,
} from '@vcmap/core';
import { getPhotoPose, toDataUrl } from './api.js';
import type { PluginConfig } from './config.js';
import { fitFov, photoPlaneMatrix, type PhotoPose } from './pose.js';

const PLANE_DISTANCE_M = 10;
const PHOTO_OPACITY = 0.8;
const CLOSE_DISTANCE_M = 20;
const WHEEL_STEP_M = 2.5;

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

/**
 * Replaces Cesium's zoom, which follows the ray through the cursor and drifts sideways
 * with the wide fields of view of some photos.
 */
function zoomAlongViewDirection(scene: Scene): () => void {
  const controller = scene.screenSpaceCameraController;
  const previousEnableZoom = controller.enableZoom;
  controller.enableZoom = false;
  const onWheel = ({ deltaY }: WheelEvent): void => {
    scene.camera.moveBackward(Math.sign(deltaY) * WHEEL_STEP_M);
  };
  scene.canvas.addEventListener('wheel', onWheel);
  return () => {
    scene.canvas.removeEventListener('wheel', onWheel);
    controller.enableZoom = previousEnableZoom;
  };
}

/**
 * Restores the field of view, moving the camera back (or forward) so the scene at the screen centre
 * keeps its apparent size and closing does not look like a jump.
 */
function restoreFov(scene: Scene, fov: number): void {
  const { camera, canvas } = scene;
  const frustum = camera.frustum as PerspectiveFrustum;
  const centre = scene.pickPosition(
    new Cartesian2(canvas.clientWidth / 2, canvas.clientHeight / 2),
  ) as Cartesian3 | undefined;
  if (centre) {
    const distance = Cartesian3.distance(camera.positionWC, centre);
    camera.moveBackward(
      distance * (Math.tan(frustum.fov / 2) / Math.tan(fov / 2) - 1),
    );
  }
  frustum.fov = fov;
}

export default class PhotoClickInteraction extends AbstractInteraction {
  readonly opened = new VcsEvent<Feature>();

  readonly closed = new VcsEvent<void>();

  private _photo:
    | {
        scene: Scene;
        primitive: Primitive;
        previousFov: number;
        removeListeners: () => void;
      }
    | undefined;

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
      const { scene, primitive, previousFov, removeListeners } = this._photo;
      removeListeners();
      scene.primitives.remove(primitive);
      restoreFov(scene, previousFov);
      this._photo = undefined;
      this.closed.raiseEvent();
    }
  }

  private async _open(map: CesiumMap, feature: Feature): Promise<void> {
    this.close();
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
    const frustum = scene.camera.frustum as PerspectiveFrustum;
    const previousFov = frustum.fov;
    frustum.fov = fitFov(pose, frustum.aspectRatio);
    const position = Cartesian3.fromDegrees(...pose.position);
    const removePostRenderListener = scene.postRender.addEventListener(() => {
      if (
        Cartesian3.distance(scene.camera.positionWC, position) >
        CLOSE_DISTANCE_M
      ) {
        this.close();
      }
    });
    const restoreZoom = zoomAlongViewDirection(scene);
    this._photo = {
      scene,
      primitive: scene.primitives.add(
        createPhotoPrimitive(pose, toDataUrl(this._config, pose.imageUrl)),
      ) as Primitive,
      previousFov,
      removeListeners: (): void => {
        removePostRenderListener();
        restoreZoom();
      },
    };
    this.opened.raiseEvent(feature);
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
    this.opened.destroy();
    this.closed.destroy();
    super.destroy();
  }
}
