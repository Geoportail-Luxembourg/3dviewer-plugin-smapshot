import { LayerState, VcsModule, type VectorLayer } from '@vcmap/core';
import type { VcsPlugin, VcsUiApp } from '@vcmap/ui';
import { name, version, mapVersion } from '../package.json';
import { fetchImages, fetchLocationsWithAltitudes } from './api.js';
import { getDefaultConfig, type PluginConfig } from './config.js';
import PhotoClickInteraction from './clickInteraction.js';
import PhotoHoverInteraction from './hoverInteraction.js';
import { buildFeatures, LAYER_NAME, layerConfig } from './pointLayer.js';

type SmapshotPlugin = VcsPlugin<Partial<PluginConfig>, object>;

const MODULE_ID = 'smapshotModule';

const i18n = {
  en: { lux3dviewerPluginSmapshot: { title: 'Historical photos (smapshot)' } },
  de: { lux3dviewerPluginSmapshot: { title: 'Historische Fotos (smapshot)' } },
  fr: { lux3dviewerPluginSmapshot: { title: 'Photos historiques (smapshot)' } },
  lb: { lux3dviewerPluginSmapshot: { title: 'Historesch Fotoen (smapshot)' } },
};

async function loadFeatures(
  app: VcsUiApp,
  config: PluginConfig,
  layer: VectorLayer,
): Promise<void> {
  const [locations, rows] = await Promise.all([
    fetchLocationsWithAltitudes(app, config.collectionId),
    fetchImages(config),
  ]);
  layer.addFeatures(buildFeatures(locations, rows));
}

export default function plugin(
  options: Partial<PluginConfig> = {},
): SmapshotPlugin {
  const config: PluginConfig = { ...getDefaultConfig(), ...options };
  let app: VcsUiApp | undefined;
  let removeStateListener = (): void => {};
  const clickInteraction = new PhotoClickInteraction(config, LAYER_NAME);
  const interactions = [
    new PhotoHoverInteraction(config, LAYER_NAME),
    clickInteraction,
  ];
  let removeInteractions: (() => void)[] = [];

  return {
    get name(): string {
      return name;
    },
    get version(): string {
      return version;
    },
    get mapVersion(): string {
      return mapVersion;
    },
    i18n,
    async initialize(vcsUiApp: VcsUiApp): Promise<void> {
      app = vcsUiApp;
      const moduleConfig = {
        _id: MODULE_ID,
        layers: [layerConfig],
        contentTree: [
          {
            name: LAYER_NAME,
            type: 'LayerContentTreeItem',
            layerName: LAYER_NAME,
            title: 'lux3dviewerPluginSmapshot.title',
          },
        ],
      };
      await app.addModule(new VcsModule(moduleConfig));
      removeInteractions = interactions.map((interaction) =>
        vcsUiApp.maps.eventHandler.addPersistentInteraction(interaction),
      );
      const layer = app.layers.getByKey(LAYER_NAME) as VectorLayer;
      let loaded = false;
      removeStateListener = layer.stateChanged.addEventListener((state) => {
        if (state === LayerState.INACTIVE) {
          clickInteraction.close();
        } else if (state === LayerState.ACTIVE && !loaded) {
          loaded = true;
          loadFeatures(vcsUiApp, config, layer).catch((e: unknown) => {
            // eslint-disable-next-line no-console
            console.error('smapshot: loading photo locations failed', e);
          });
        }
      });
    },
    getDefaultOptions(): Partial<PluginConfig> {
      return getDefaultConfig();
    },
    toJSON(): Partial<PluginConfig> {
      const defaults = getDefaultConfig();
      return Object.fromEntries(
        Object.entries(config).filter(
          ([key, value]) =>
            JSON.stringify(value) !==
            JSON.stringify(defaults[key as keyof PluginConfig]),
        ),
      );
    },
    destroy(): void {
      removeStateListener();
      removeInteractions.forEach((remove) => {
        remove();
      });
      interactions.forEach((interaction) => {
        interaction.destroy();
      });
      app?.removeModule(MODULE_ID).catch((e: unknown) => {
        // eslint-disable-next-line no-console
        console.error('smapshot: removing module failed', e);
      });
    },
  };
}
