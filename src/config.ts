export type PluginConfig = {
  apiUrl: string;
  collectionId: number;
  states: string[];
};

export function getDefaultConfig(): PluginConfig {
  return {
    apiUrl: 'https://smapshot.heig-vd.ch/api/v1',
    collectionId: 67,
    states: ['validated'],
  };
}
