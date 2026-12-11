// The camera on the map: zoom (between the whole map and close up), pan, centring on a point, the tile under a point
// of the screen, and what is in view (with a margin), refreshed each frame.
import { S } from './units.js';

export function createCamera({ app, cam, game, W, H }) {
  // ---------- camera ----------
  const view = { z: 1 };
  const minZoom = () => Math.min(app.screen.width / W, app.screen.height / H) * 0.95;
  // the map can be scrolled until any of its edges reaches the middle of the screen, at any zoom,
  // so nothing near an edge stays hidden under the top bar or the bottom panel
  function clampCam() {
    const z = view.z, sw = app.screen.width, sh = app.screen.height;
    cam.x = Math.min(sw / 2, Math.max(sw / 2 - W * z, cam.x));
    cam.y = Math.min(sh / 2, Math.max(sh / 2 - H * z, cam.y));
  }
  function zoomAt(sx, sy, factor) {
    const z = Math.max(minZoom(), Math.min(2.2, view.z * factor));
    const wx = (sx - cam.x) / view.z, wy = (sy - cam.y) / view.z;
    view.z = z; cam.scale.set(z);
    cam.x = sx - wx * z; cam.y = sy - wy * z;
    clampCam();
  }
  function panBy(dx, dy) { cam.x += dx; cam.y += dy; clampCam(); }
  function centerOn(wx, wy, z = view.z) {
    view.z = Math.max(minZoom(), Math.min(2.2, z)); cam.scale.set(view.z);
    cam.x = app.screen.width / 2 - wx * view.z; cam.y = app.screen.height / 2 - wy * view.z;
    clampCam();
  }
  const toTile = (sx, sy) => {
    const x = Math.floor((sx - cam.x) / view.z / S), y = Math.floor((sy - cam.y) / view.z / S);
    return x >= 0 && y >= 0 && x < game.world.w && y < game.world.h ? { x, y } : null;
  };

  // to begin with: the whole map
  view.z = minZoom(); cam.scale.set(view.z); clampCam();
  app.renderer.on('resize', () => { if (view.z < minZoom()) view.z = minZoom(); cam.scale.set(view.z); clampCam(); });


  // what's on screen, with a margin, in world pixels
  let vis = { x0: 0, y0: 0, x1: 0, y1: 0 };
  const onScreen = (x, y) => x > vis.x0 && x < vis.x1 && y > vis.y0 && y < vis.y1;
  function updateVisible() {
    const margin = 80 / view.z;
    vis = { x0: -cam.x / view.z - margin, y0: -cam.y / view.z - margin, x1: (app.screen.width - cam.x) / view.z + margin, y1: (app.screen.height - cam.y) / view.z + margin };
  }
  const viewport = () => ({ x: -cam.x / view.z, y: -cam.y / view.z, w: app.screen.width / view.z, h: app.screen.height / view.z });

  return { view, zoomAt, panBy, centerOn, toTile, onScreen, updateVisible, viewport };
}
