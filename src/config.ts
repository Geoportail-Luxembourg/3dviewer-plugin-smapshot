export const SMAPSHOT_DATA_URL = 'https://smapshot.heig-vd.ch/api/v1/data';

export type PluginConfig = {
  apiUrl: string;
  dataUrl: string;
  collectionId: number;
  states: string[];
};

export function getDefaultConfig(): PluginConfig {
  return {
    apiUrl: 'https://smapshot.heig-vd.ch/api/v1',
    dataUrl: SMAPSHOT_DATA_URL,
    collectionId: 67,
    states: ['validated'],
  };
}
