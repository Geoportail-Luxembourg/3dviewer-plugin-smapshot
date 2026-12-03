import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import {
  fetchImageRows,
  toLocationFeature,
  type FetchJson,
  type ImageAttributes,
  type ImageRow,
  type LocationFeature,
  type LocationsWithAltitudes,
} from '../src/smapshotData.ts';

const API_URL = 'https://smapshot.heig-vd.ch/api/v1';
const STATES = ['validated', 'waiting_validation'];
const USER_AGENT =
  'lux-3dviewer-plugin-smapshot/update-locations-with-altitudes';
const CONCURRENCY = 2;
const PAUSE_MS = 250;

type Sleep = (ms: number) => Promise<void>;

const sleep: Sleep = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

export function selectRowsToFetch(
  rows: ImageRow[],
  existing: LocationFeature[],
): ImageRow[] {
  const existingStates = new Map(
    existing.map((feature) => [feature.id, feature.properties.state]),
  );
  return rows.filter((row) => existingStates.get(row.id) !== row.state);
}

export function createFetchJson({
  fetchFn = fetch,
  wait = sleep,
  retries = 4,
  baseDelayMs = 1000,
}: {
  fetchFn?: typeof fetch;
  wait?: Sleep;
  retries?: number;
  baseDelayMs?: number;
} = {}): FetchJson {
  return async function fetchJson<T>(url: string): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      let retryAfterMs = baseDelayMs * 2 ** attempt;
      let error: Error;
      try {
        // eslint-disable-next-line no-await-in-loop
        const response = await fetchFn(url, {
          // eslint-disable-next-line @typescript-eslint/naming-convention
          headers: { 'User-Agent': USER_AGENT },
        });
        if (response.ok) {
          // eslint-disable-next-line no-await-in-loop
          return (await response.json()) as T;
        }
        error = new Error(`${response.status} for ${url}`);
        if (response.status !== 429 && response.status < 500) {
          throw error;
        }
        const retryAfter = Number(response.headers.get('Retry-After'));
        if (retryAfter > 0) {
          retryAfterMs = retryAfter * 1000;
        }
      } catch (e) {
        if (!(e instanceof TypeError)) {
          throw e;
        }
        error = e;
      }
      if (attempt >= retries) {
        throw error;
      }
      // eslint-disable-next-line no-await-in-loop
      await wait(retryAfterMs);
    }
  };
}

async function mapWithConcurrency<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  wait: Sleep,
): Promise<R[]> {
  const results: R[] = new Array<R>(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const index = next;
      next += 1;
      // eslint-disable-next-line no-await-in-loop
      results[index] = await fn(items[index]);
      // eslint-disable-next-line no-await-in-loop
      await wait(PAUSE_MS);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return results;
}

export async function updateLocationsWithAltitudes(
  collectionId: number,
  existing: LocationFeature[],
  fetchJson: FetchJson,
  wait: Sleep = sleep,
): Promise<{ locations: LocationsWithAltitudes; fetched: number }> {
  const rows = await fetchImageRows(fetchJson, API_URL, collectionId, STATES);
  const toFetch = selectRowsToFetch(rows, existing);
  const fetched = await mapWithConcurrency(
    toFetch,
    async (row) =>
      toLocationFeature(
        row,
        await fetchJson<ImageAttributes>(
          `${API_URL}/images/${row.id}/attributes/?image_width=1024`,
        ),
      ),
    wait,
  );
  const byId = new Map(existing.map((feature) => [feature.id, feature]));
  fetched.forEach((feature) => byId.set(feature.id, feature));
  const features = rows
    .map((row) => byId.get(row.id))
    .filter((feature): feature is LocationFeature => !!feature)
    .sort((a, b) => a.id - b.id);
  return {
    locations: { type: 'FeatureCollection', features },
    fetched: fetched.length,
  };
}

export function serialize(locations: LocationsWithAltitudes): string {
  const features = locations.features
    .map((feature) => JSON.stringify(feature))
    .join(',\n');
  return `{"type":"FeatureCollection","features":[\n${features}\n]}\n`;
}

async function main(): Promise<void> {
  const collectionId = Number(process.argv[2] ?? 67);
  const file = `plugin-assets/locations-with-altitudes-${collectionId}.geojson`;
  const existing = await readFile(file, 'utf8')
    .then((text) => (JSON.parse(text) as LocationsWithAltitudes).features)
    .catch((e: unknown) => {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
        return [];
      }
      throw e;
    });
  const { locations, fetched } = await updateLocationsWithAltitudes(
    collectionId,
    existing,
    createFetchJson(),
  );
  await writeFile(file, serialize(locations));
  // eslint-disable-next-line no-console
  console.log(
    `${file}: ${locations.features.length} locations, ${fetched} poses fetched`,
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: unknown) => {
    // eslint-disable-next-line no-console
    console.error(e);
    process.exit(1);
  });
}
