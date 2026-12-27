// The map on screen: the landscape and its frame, with the parts in ./ over it (track, places, the tool's overlay,
// trains, effects; camera and input; sharp pieces on a phone), each in its layer, drawn each frame.
import { Application, Container, Graphics } from 'pixi.js';
import { miniTown } from './terrain.js';
import { createLandscape } from './landscape.js';
import { createTowns } from './towns.js';
import { S } from './units.js';
import { createCamera } from './camera.js';
import { wireInput } from './input.js';
import { createSharpLayer } from './sharp-layer.js';
import { createEffects } from './effects.js';
import { createTrainSprites } from './train-sprites.js';
import { createTrackLayer } from './track-layer.js';
import { createPlaces } from './places.js';
import { createOverlay } from './overlay.js';

export { S }; // the map's scale (also used from here)

// (antialias: smooth edges; not on a phone, where it costs a second copy of the screen four times the size)
export async function createScene(host, game, terrain, { antialias = true } = {}) {
  const app = new Application();
  await app.init({
    resizeTo: host, antialias, backgroundColor: 0x10171a, autoDensity: true,
    resolution: Math.min(2, window.devicePixelRatio || 1), preference: 'webgl',
  });
  host.appendChild(app.canvas);
  // the map takes the size of its place whenever that changes, not only on the window's resize: on an iPhone turned
  // round, that event can come before the page has its new layout (the map stayed as wide as in landscape)
  if (typeof ResizeObserver === 'function') {
    const watch = new ResizeObserver(() => app.queueResize?.() ?? app.resize?.());
    watch.observe(host);
    const destroy = app.destroy.bind(app);
    app.destroy = (...args) => { watch.disconnect(); destroy(...args); };
  }
  const W = game.world.w * S, H = game.world.h * S;

  const cam = new Container();
  app.stage.addChild(cam);
  const layers = {};
  for (const name of ['terrain', 'towns', 'track', 'overlay', 'stations', 'trains', 'smoke', 'shadows', 'labels', 'fx', 'clouds', 'ui'])
    cam.addChild((layers[name] = new Container({ label: name })));

  const frameGfx = new Graphics();
  for (let k = 1; k <= 6; k++) frameGfx.rect(-k * 6, -k * 6, W + k * 12, H + k * 12).stroke({ width: 6, color: 0x000000, alpha: 0.09 });
  frameGfx.rect(-10, -10, W + 20, H + 20).stroke({ width: 3, color: 0xc9a24a, alpha: 0.8 });
  frameGfx.rect(-16, -16, W + 32, H + 32).stroke({ width: 1, color: 0xc9a24a, alpha: 0.45 });
  layers.terrain.addChild(frameGfx);
  const landscape = createLandscape({ app, terrain, layer: layers.terrain });
  const coarseSprite = new Map(terrain.chunks.map((chunk, i) => [chunk, landscape.sprites[i]]));
  const towns = createTowns({ game, terrain, layer: layers.towns });

  // ---------- the parts ----------
  const camera = createCamera({ app, cam, game, W, H });
  const { view, zoomAt, panBy, centerOn, onScreen } = camera;
  const handlers = { click: () => {}, hover: () => {}, rightClick: () => {} };
  wireInput({ app, camera, handlers });
  const sharpLayer = createSharpLayer({ app, cam, view, game, terrain, layers, coarseSprite });
  const effects = createEffects({ game, layers, W, H, onScreen });
  const { emitSmoke, floatText } = effects;
  const trainSprites = createTrainSprites({ app, game, layers, onScreen, emitSmoke });

  const track = createTrackLayer({ game, layer: layers.track });
  const places = createPlaces({ game, layers });
  const overlay = createOverlay({ game, layers });

  // an industry opened (oil, in 1859: see openIndustries)
  function openIndustry(ind) {
    landscape.repaintAt(ind.x, ind.y);
    sharpLayer.forget(ind.x, ind.y);
    places.openIndustry(ind);
    effects.reopen();
  }
  // a town grown
  function growCity(cityId, tiles) {
    towns.grow(game.world.cities[cityId], tiles);
    miniTown(terrain, tiles);
    places.growCity(cityId);
  }

  function frame(dtReal, speedMul) {
    sharpLayer.step(performance.now());
    camera.updateVisible();
    trainSprites.step(dtReal, speedMul);
    effects.step(dtReal, view.z);
    places.step(view.z);
    overlay.step(dtReal);
  }

  track.redraw(); places.redrawStations();
  return {
    app, view, W, H,
    on(name, fn) { handlers[name] = fn; },
    redrawTrack: track.redraw, redrawStations: places.redrawStations, renamePlaces: places.rename, frame, centerOn, floatText, growCity, openIndustry,
    redraws: () => ({ ...track.redraws(), stations: places.stationRedraws() }), // (for tests)
    sharpPieces: sharpLayer.pieces, // (for tests)
    townStats: towns.stats,
    landscapeBusy: landscape.busy,
    landscapeRepaints: landscape.repaints,
    sharpFrames: sharpLayer.frames,
    zoomBy: f => zoomAt(app.screen.width / 2, app.screen.height / 2, f),
    pan: panBy,
    trainHead: id => trainSprites.views.get(id)?.head,
    _view: id => trainSprites.views.get(id),
    // for tests: where each vehicle of a train is drawn
    vehicles: id => { const view = trainSprites.views.get(id); return view ? view.parts.map(part => ({ x: part.sprite.x, y: part.sprite.y, visible: view.root.visible && part.sprite.visible })) : []; },
    setHover: overlay.setHover, setCatchment: overlay.setCatchment, setSelectedStation: overlay.setSelectedStation,
    setFocus: places.setFocus,
    setPreview: overlay.setPreview,
    preview: overlay.preview, // (for tests)
    catchment: overlay.catchment,
    setRailhead: overlay.setRailhead,
    railhead: overlay.railhead, hover: overlay.hover, // (for tests)
    priorityMarks: places.priorityMarks, // (for tests)
    viewport: camera.viewport,
  };
}
