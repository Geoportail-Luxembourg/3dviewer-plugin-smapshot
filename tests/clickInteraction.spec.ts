import { describe, it, expect, vi } from 'vitest';
import { Feature } from 'ol';
import { Point } from 'ol/geom.js';
import {
  Cartesian3,
  Event as CesiumEvent,
  type PerspectiveFrustum,
  type Scene,
} from '@vcmap-cesium/engine';
import {
  CesiumMap,
  Projection,
  vcsLayerName,
  type InteractionEvent,
} from '@vcmap/core';
import PhotoClickInteraction from '../src/clickInteraction.js';
import { getDefaultConfig } from '../src/config.js';

vi.mock('@vcmap/ui', () => ({ getPluginAssetUrl: (): string => '' }));
// not provided by jsdom, used by Cesium's Material
vi.stubGlobal('OffscreenCanvas', HTMLCanvasElement);

const LAYER = 'photos';
const position: [number, number, number] = [
  6.423826380307274, 49.81599356602282, 331.61821273507576,
];

function createFeature(): Feature {
  const feature = new Feature({
    geometry: new Point([
      ...Projection.wgs84ToMercator([position[0], position[1]]),
      position[2],
    ]),
    title: 'Lycée',
    width: 1500,
    height: 1087,
    heading: 205.2,
    pitch: 321.4,
    roll: 349.5,
    focal: 1696,
    imageUrl: 'https://smapshot/1.jpg',
  });
  feature.setId(399927);
  (feature as unknown as Record<symbol, unknown>)[vcsLayerName] = LAYER;
  return feature;
}

function createFixture(): {
  interaction: PhotoClickInteraction;
  scene: Scene;
  map: CesiumMap;
  add: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  moveBackward: ReturnType<typeof vi.fn>;
  wheel: (deltaY: number) => void;
  moveCameraBy: (metres: number) => void;
} {
  const add = vi.fn((p: unknown) => p);
  const remove = vi.fn();
  const moveBackward = vi.fn();
  const canvas = document.createElement('canvas');
  const scene = {
    primitives: { add, remove },
    camera: {
      frustum: { fov: 1, aspectRatio: 1.5 },
      positionWC: Cartesian3.fromDegrees(...position),
      moveBackward,
    },
    canvas,
    screenSpaceCameraController: { enableZoom: true },
    postRender: new CesiumEvent(),
  } as unknown as Scene;
  const map = Object.assign(Object.create(CesiumMap.prototype) as CesiumMap, {
    getScene: (): Scene => scene,
    gotoViewpoint: (): Promise<void> => Promise.resolve(),
  });
  return {
    interaction: new PhotoClickInteraction(getDefaultConfig(), LAYER),
    scene,
    map,
    add,
    remove,
    moveBackward,
    wheel(deltaY): void {
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaY }));
    },
    moveCameraBy(metres): void {
      scene.camera.positionWC = Cartesian3.fromDegrees(
        position[0],
        position[1],
        position[2] + metres,
      );
      scene.postRender.raiseEvent(scene);
    },
  };
}

async function openPhoto(
  interaction: PhotoClickInteraction,
  map: CesiumMap,
): Promise<void> {
  const opened = new Promise((resolve) => {
    interaction.opened.addEventListener(resolve);
  });
  await interaction.pipe({
    map,
    feature: createFeature(),
  } as unknown as InteractionEvent);
  await opened;
}

describe('PhotoClickInteraction', () => {
  it('shows the photo and narrows the field of view', async () => {
    const { interaction, scene, map, add } = createFixture();
    await openPhoto(interaction, map);
    expect(add).toHaveBeenCalledOnce();
    expect((scene.camera.frustum as PerspectiveFrustum).fov).not.toBe(1);
  });

  it('keeps the photo while the camera stays near its position', async () => {
    const { interaction, map, remove, moveCameraBy } = createFixture();
    const closed = vi.fn();
    interaction.closed.addEventListener(closed);
    await openPhoto(interaction, map);
    moveCameraBy(15);
    expect(remove).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
  });

  it('closes the photo once the camera moves away from its position', async () => {
    const { interaction, scene, map, remove, moveCameraBy } = createFixture();
    const closed = vi.fn();
    interaction.closed.addEventListener(closed);
    await openPhoto(interaction, map);
    moveCameraBy(25);
    expect(remove).toHaveBeenCalledOnce();
    expect((scene.camera.frustum as PerspectiveFrustum).fov).toBe(1);
    expect(closed).toHaveBeenCalledOnce();
    expect(scene.postRender.numberOfListeners).toBe(0);
  });

  it('closes only once', async () => {
    const { interaction, map, remove } = createFixture();
    const closed = vi.fn();
    interaction.closed.addEventListener(closed);
    await openPhoto(interaction, map);
    interaction.close();
    interaction.close();
    expect(remove).toHaveBeenCalledOnce();
    expect(closed).toHaveBeenCalledOnce();
  });

  it('zooms along the view direction while the photo is shown', async () => {
    const { interaction, scene, map, moveBackward, wheel } = createFixture();
    await openPhoto(interaction, map);
    expect(scene.screenSpaceCameraController.enableZoom).toBe(false);
    wheel(100);
    wheel(-3);
    expect(moveBackward.mock.calls).toEqual([[2.5], [-2.5]]);
    interaction.close();
    expect(scene.screenSpaceCameraController.enableZoom).toBe(true);
    wheel(100);
    expect(moveBackward).toHaveBeenCalledTimes(2);
  });
});
