# @geoportallux/lux-3dviewer-plugin-smapshot

> Part of the [VC Map Project](https://github.com/virtualcitySYSTEMS/map-ui)

Shows georeferenced historical photos from [smapshot](https://smapshot.heig-vd.ch/) in the 3D viewer.

The plugin adds the layer "Historical photos (smapshot)" to the layer tree. When it is switched on for the first time, the images of the configured collection are listed from the smapshot API and shown as points at their camera position, taken from the locations with altitudes below. Listed images missing from the locations with altitudes are clamped to the ground and a console warning asks to update them.

## Configuration

| Option         | Default                              | Description                                                                                 |
| -------------- | ------------------------------------ | ------------------------------------------------------------------------------------------- |
| `apiUrl`       | `https://smapshot.heig-vd.ch/api/v1` | smapshot API                                                                                |
| `collectionId` | `67`                                 | smapshot collection to show                                                                 |
| `states`       | `["validated"]`                      | Image states to show: `validated` and/or `waiting_validation` (pose computed, not reviewed) |

## Locations with altitudes

The smapshot API lists images with their 2D position only; the camera altitude is part of each image's pose, which is only available per image. The plugin therefore ships the poses of a collection as a plugin asset, `plugin-assets/locations-with-altitudes-<collectionId>.geojson`: one 3D point per image at the camera position, with heading, pitch, roll, focal length, image size and image URL as properties.

Update it with:

```bash
npm run update-locations-with-altitudes [collectionId]  # default 67
```

The script lists all `validated` and `waiting_validation` images of the collection and fetches the pose only for images that are new or whose state changed, so after the first run (~700 requests for collection 67) it only makes a few requests. It sends at most 2 requests at a time with a short pause, retries on 429/5xx with backoff and aborts without writing after repeated failures.
