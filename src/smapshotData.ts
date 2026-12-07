/* eslint-disable @typescript-eslint/naming-convention -- smapshot API field names */
export type ImageRow = {
  id: number;
  title: string;
  state: string;
  longitude: number;
  latitude: number;
  width: number;
  height: number;
  date_shot_min: string | null;
  date_shot_max: string | null;
};

export type ImageAttributes = {
  pose: {
    longitude: number;
    latitude: number;
    altitude: number;
    azimuth: number;
    tilt: number;
    roll: number;
    focal: number;
  };
  media: { image_url: string };
};

export type LocationProperties = {
  title: string;
  state: string;
  dateShotMin: string | null;
  dateShotMax: string | null;
  width: number;
  height: number;
  heading: number;
  pitch: number;
  roll: number;
  focal: number;
  imageUrl: string;
};

export type LocationFeature = {
  type: 'Feature';
  id: number;
  geometry: { type: 'Point'; coordinates: [number, number, number] };
  properties: LocationProperties;
};

export type LocationsWithAltitudes = {
  type: 'FeatureCollection';
  features: LocationFeature[];
};

export type FetchJson = <T>(url: string) => Promise<T>;

export const PAGE_SIZE = 500;

export async function fetchImageRows(
  fetchJson: FetchJson,
  apiUrl: string,
  collectionId: number,
  states: string[],
): Promise<ImageRow[]> {
  const rows: ImageRow[] = [];
  let count = Infinity;
  while (rows.length < count) {
    const params = new URLSearchParams({
      collection_id: String(collectionId),
      limit: String(PAGE_SIZE),
      offset: String(rows.length),
    });
    states.forEach((state) => {
      params.append('state[]', state);
    });
    // eslint-disable-next-line no-await-in-loop
    const page = await fetchJson<{ count: number; rows: ImageRow[] }>(
      `${apiUrl}/images?${params}`,
    );
    count = page.count;
    rows.push(...page.rows);
    if (page.rows.length === 0) {
      break;
    }
  }
  return rows;
}

export function toLocationFeature(
  row: ImageRow,
  { pose, media }: ImageAttributes,
): LocationFeature {
  return {
    type: 'Feature',
    id: row.id,
    geometry: {
      type: 'Point',
      coordinates: [pose.longitude, pose.latitude, pose.altitude],
    },
    properties: {
      title: row.title,
      state: row.state,
      dateShotMin: row.date_shot_min,
      dateShotMax: row.date_shot_max,
      width: row.width,
      height: row.height,
      heading: pose.azimuth,
      pitch: pose.tilt,
      roll: pose.roll,
      focal: pose.focal,
      imageUrl: media.image_url,
    },
  };
}
