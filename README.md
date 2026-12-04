# @geoportallux/lux-3dviewer-plugin-smapshot

> Part of the [VC Map Project](https://github.com/virtualcitySYSTEMS/map-ui)

Shows georeferenced historical photos from [smapshot](https://smapshot.heig-vd.ch/) in the 3D viewer.

The plugin adds the layer "Historical photos" to the layer tree. When it is switched on for the first time, the images of the configured collection are listed from the smapshot API and shown as points at their camera position, taken from the locations with altitudes below. Listed images missing from the locations with altitudes are clamped to the ground and a console warning asks to update them.

Hovering a point shows the camera's field of view as a frustum. Clicking it flies the camera to the camera pose of the photo, narrows the field of view to the photo, leaving a margin around it, and shows the photo, slightly transparent, in front of the camera, so it overlays the 3D scene it was taken in. A window shows the photo's title and year. While the photo is shown, the mouse wheel moves the camera straight forward or backward along the view direction instead of towards the cursor. Closing that window, clicking anywhere else, moving the camera more than 20 m away from the photo's camera position or switching the layer off removes the photo and restores the field of view, moving the camera back or forward so the scene at the screen centre keeps its apparent size.

## Configuration

| Option         | Default                                   | Description                                                                                 |
| -------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------- |
| `apiUrl`       | `https://smapshot.heig-vd.ch/api/v1`      | smapshot API                                                                                |
| `dataUrl`      | `https://smapshot.heig-vd.ch/api/v1/data` | smapshot data files (images), see CORS below                                                |
| `collectionId` | `67`                                      | smapshot collection to show                                                                 |
| `states`       | `["validated"]`                           | Image states to show: `validated` and/or `waiting_validation` (pose computed, not reviewed) |

## Locations with altitudes

The smapshot API lists images with their 2D position only; the camera altitude is part of each image's pose, which is only available per image. The plugin therefore ships the poses of a collection as a plugin asset, `plugin-assets/locations-with-altitudes-<collectionId>.geojson`: one 3D point per image at the camera position, with heading, pitch, roll, focal length, image size and image URL as properties.

Update it with:

```bash
npm run update-locations-with-altitudes [collectionId]  # default 67
```

The script lists all `validated` and `waiting_validation` images of the collection and fetches the pose only for images that are new or whose state changed, so after the first run (~700 requests for collection 67) it only makes a few requests. It sends at most 2 requests at a time with a short pause, retries on 429/5xx with backoff and aborts without writing after repeated failures.

## CORS

The smapshot API allows any origin, but its data files (images) only send `Access-Control-Allow-Origin` to whitelisted origins, and WebGL can only use an image as a texture with it. Until the viewer's origin is whitelisted by smapshot, the images have to go through a proxy: `dataUrl` replaces the `https://smapshot.heig-vd.ch/api/v1/data` prefix of the image URLs.

For development, `vcm.config.js` proxies `/smapshot-data` to smapshot and `config.json` sets `dataUrl` to it.
