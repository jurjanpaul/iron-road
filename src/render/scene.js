// The map on screen: the landscape, track, stations, town and industry labels, overlays for the tool in hand, and
// the parts in ./ (camera, input, trains, effects, sharp pieces), drawn each frame.
import { Application, Container, Graphics, Text } from 'pixi.js';
import { cash } from '../format.js';
import { rivalOf } from '../game.js';
import { tilePieces } from '../trackshape.js';
import { drawStation, drawBadge } from './buildings.js';
import { samplePiece, routePolyline } from './geometry.js';
import { walk, offsetLine, strokePaths } from './paths.js';
import { miniTown } from './terrain.js';
import { createLandscape } from './landscape.js';
import { createTowns } from './towns.js';
import { FONT_HEAD, FONT_BODY, plaque } from './text.js';
import { S } from './units.js';
import { createCamera } from './camera.js';
import { wireInput } from './input.js';
import { createSharpLayer } from './sharp-layer.js';
import { createEffects } from './effects.js';
import { createTrainSprites } from './train-sprites.js';
import { YOU } from '../world.js';
import { CARGO } from '../economy.js';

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
    app.destroy = (...a) => { watch.disconnect(); destroy(...a); };
  }
  const W = game.world.w * S, H = game.world.h * S;

  const cam = new Container();
  app.stage.addChild(cam);
  const layers = {};
  for (const name of ['terrain', 'towns', 'track', 'overlay', 'stations', 'trains', 'smoke', 'shadows', 'labels', 'fx', 'clouds', 'ui'])
    cam.addChild((layers[name] = new Container({ label: name })));

  const frameG = new Graphics();
  for (let k = 1; k <= 6; k++) frameG.rect(-k * 6, -k * 6, W + k * 12, H + k * 12).stroke({ width: 6, color: 0x000000, alpha: 0.09 });
  frameG.rect(-10, -10, W + 20, H + 20).stroke({ width: 3, color: 0xc9a24a, alpha: 0.8 });
  frameG.rect(-16, -16, W + 32, H + 32).stroke({ width: 1, color: 0xc9a24a, alpha: 0.45 });
  layers.terrain.addChild(frameG);
  const landscape = createLandscape({ app, terrain, layer: layers.terrain });
  const coarseSprite = new Map(terrain.chunks.map((c, i) => [c, landscape.sprites[i]]));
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

  // ---------- track ----------
  // Drawn in blocks of the map, each redrawn only when the track in it changes: one drawing of the whole network
  // grew to tens of megabytes of graphics memory on a crowded map, all of it drawn again for every change (and on a
  // phone not always given back). Three layers, so no block's ballast covers its neighbour's rails.
  const TRACK_BLOCK = 16;
  const trackLayers = [new Container(), new Container(), new Container()]; // ballast and bridges; sleepers; rails
  layers.track.addChild(...trackLayers);
  const trackBlocks = new Map(); // block → { sig, parts: [Graphics ×3] }
  function blockSig(world, bx, by) {
    let sig = '';
    for (let y = by; y < Math.min(world.h, by + TRACK_BLOCK); y++) for (let x = bx; x < Math.min(world.w, bx + TRACK_BLOCK); x++) {
      const i = y * world.w + x, bits = world.track[i];
      if (bits) { const o = world.trackOwner[i]; sig += `${i}:${bits}:${o}:${o === YOU ? '' : rivalOf(game, o)?.color ?? ''};`; }
    }
    return sig;
  }
  function drawBlock(world, bx, by) {
    const ballast = [], bridges = [], rails = [], railsBy = new Map();
    for (let y = by; y < Math.min(world.h, by + TRACK_BLOCK); y++) for (let x = bx; x < Math.min(world.w, bx + TRACK_BLOCK); x++) {
      const i = y * world.w + x, bits = world.track[i];
      if (!bits) continue;
      const owner = world.trackOwner[i];
      if (!railsBy.has(owner)) railsBy.set(owner, []);
      for (const piece of tilePieces(bits)) {
        const pts = samplePiece(piece, x, y, S);
        (world.river[i] ? bridges : ballast).push(pts);
        rails.push(pts);
        railsBy.get(owner).push(pts);
      }
    }
    const [base, ties, top] = [new Graphics(), new Graphics(), new Graphics()];
    strokePaths(base, ballast, { width: S * 0.42, color: 0x8f846f, alpha: 0.55 });
    strokePaths(base, ballast, { width: S * 0.32, color: 0xb3a68c, alpha: 0.9 });
    strokePaths(base, bridges, { width: S * 0.5, color: 0x3a2a1a, alpha: 0.6 });
    strokePaths(base, bridges, { width: S * 0.4, color: 0x7a5a3a });
    strokePaths(base, bridges.flatMap(p => [offsetLine(p, S * 0.2), offsetLine(p, -S * 0.2)]), { width: 1.4, color: 0x3a2a1a });
    for (const pts of rails) walk(pts, 4.2, (x, y, a) => {
      const dx = -Math.sin(a) * S * 0.15, dy = Math.cos(a) * S * 0.15;
      ties.moveTo(x - dx, y - dy).lineTo(x + dx, y + dy);
    });
    if (rails.length) ties.stroke({ width: 2, color: 0x5a3f2a });
    // your rails are steel-grey; a rival's are painted in its company colour
    for (const [owner, list] of railsBy) {
      const railLines = list.flatMap(p => [offsetLine(p, S * 0.075), offsetLine(p, -S * 0.075)]);
      const color = owner === YOU ? 0x34373c : rivalOf(game, owner)?.color ?? 0x34373c;
      strokePaths(top, railLines, { width: owner === YOU ? 1.7 : 2.2, color });
      strokePaths(top, railLines, { width: 0.6, color: 0xdfe2e6, alpha: owner === YOU ? 0.8 : 0.5 });
    }
    [base, ties, top].forEach((g, k) => trackLayers[k].addChild(g));
    return [base, ties, top];
  }
  let trackRedraws = 0; // blocks drawn (for tests)
  function redrawTrack() {
    const { world } = game;
    for (let by = 0; by < world.h; by += TRACK_BLOCK) for (let bx = 0; bx < world.w; bx += TRACK_BLOCK) {
      const key = by * world.w + bx, sig = blockSig(world, bx, by), old = trackBlocks.get(key);
      if ((old?.sig ?? '') === sig) continue;
      // destroyed with their drawings (context), so their memory, GPU too, is freed at once
      old?.parts.forEach(g => g.destroy({ context: true }));
      if (!sig) { trackBlocks.delete(key); continue; }
      trackBlocks.set(key, { sig, parts: drawBlock(world, bx, by) });
      trackRedraws++;
    }
  }

  // ---------- stations & labels ----------
  const stationViews = new Map();
  let stationRedraws = 0; // (for tests)
  function redrawStations() {
    for (const s of game.stations) {
      if (s.gone) { // a dissolved railroad's: off the map
        const old = stationViews.get(s.id);
        if (old) { old.body.destroy({ children: true, context: true }); old.label.destroy({ children: true, context: true }); stationViews.delete(s.id); }
        continue;
      }
      const color = s.owner ? rivalOf(game, s.owner)?.color ?? null : null;
      const old = stationViews.get(s.id), sig = `${s.type}/${s.angle}/${s.improvements.join()}/${color}`;
      if (old?.sig === sig) continue; // unchanged: drawn already
      // destroy, not just remove, and with its drawing (context): only then is its memory, GPU too, freed
      if (old) old.body.destroy({ children: true, context: true });
      const body = drawStation(s, game.world, color);
      layers.stations.addChild(body);
      let label = old?.label;
      if (!label || old.color !== color) { if (label) label.destroy({ children: true, context: true }); label = plaque(s.name, 13, color); layers.labels.addChild(label); }
      label.position.set((s.x + 0.5) * S, (s.y + 1.45) * S);
      stationViews.set(s.id, { body, label, color, sig, mark: old?.label === label ? old.mark : null }); // (a priority mark goes with its plaque)
      stationRedraws++;
    }
    raiseFocus();
  }

  // the industries' badges and names, under the towns' names (added before them)
  const markerLayer = new Container({ label: 'industry markers' });
  layers.labels.addChild(markerLayer);

  const cityLabels = game.world.cities.map(city => {
    const t = new Text({
      text: city.name,
      style: {
        fontFamily: FONT_HEAD, fontWeight: '700', fontSize: [0, 15, 19, 24][city.size], fill: 0xfdf6e3,
        stroke: { color: 0x2b2418, width: 4, join: 'round' }, letterSpacing: 0.5,
        dropShadow: { color: 0x000000, alpha: 0.35, blur: 3, distance: 2, angle: Math.PI / 3 },
      },
      resolution: 3,
    });
    t.anchor.set(0.5, 1);
    t.position.set((city.x + 0.5) * S, (city.y - 0.35) * S);
    layers.labels.addChild(t);
    return t;
  });

  // ---------- industry markers: a badge each, and its name while it is in focus ----------
  const markers = game.world.industries.map(ind => {
    const c = new Container();
    const badge = new Graphics();
    drawBadge(badge, ind);
    const name = new Text({ text: ind.name, style: { fontFamily: FONT_BODY, fontStyle: 'italic', fontWeight: '600', fontSize: 12, fill: 0xfdf6e3, stroke: { color: 0x1c1710, width: 3 } }, resolution: 3 });
    name.anchor.set(0, 0.5); name.position.set(14, 0);
    c.addChild(badge, name);
    c.position.set((ind.x + 0.5) * S, (ind.y - 0.15) * S);
    markerLayer.addChild(c);
    return { c, badge, name, ind, level: ind.level };
  });

  // ---------- a priority shipment: P beside the name of each station where it waits, D beside its destination's ----------
  function priorityLetters() {
    const p = game.priority, out = {};
    if (!p) return out;
    for (const id of p.stocked) out[id] = 'P';
    out[p.to] = 'D';
    return out;
  }
  function markPriority() {
    const want = priorityLetters(), color = game.priority ? CARGO[game.priority.cargo].color : 0;
    for (const [id, v] of stationViews) {
      const letter = want[id] ?? null;
      if (v.mark?.letter === letter && v.mark?.parent === v.label && v.mark?.color === color) continue;
      if (v.mark) { v.mark.obj.destroy({ children: true, context: true }); v.mark = null; }
      if (!letter) continue;
      const obj = new Container(), g = new Graphics(), t = new Text({ text: letter, style: { fontFamily: FONT_BODY, fontWeight: '700', fontSize: 12, fill: 0xffffff }, resolution: 3 });
      g.circle(0, 0, 9).fill(color).stroke({ width: 1.5, color: 0x1c1710 });
      t.anchor.set(0.5);
      obj.addChild(g, t);
      obj.position.set(-v.label.width / 2 - 11, 0);
      v.label.addChild(obj);
      v.mark = { letter, obj, parent: v.label, color };
    }
  }

  // ---------- in focus: its badge and name over every other label ----------
  // (moved into a layer of its own, always the last of the labels, and back to its place when the focus moves on)
  const focusLayer = new Container({ label: 'in focus' });
  let focused = null; // { obj, home }
  function raiseFocus() {
    layers.labels.addChild(focusLayer); // (to the end: station names added since come before it)
  }
  // sel: what is in focus (a station, or a map square: an industry or town on it)
  function setFocus(sel) {
    if (focused && !focused.obj.destroyed) focused.home.addChild(focused.obj); // (a station's name, redrawn since: gone)
    focused = null;
    const { world } = game;
    let obj = null;
    if (sel?.kind === 'station') obj = stationViews.get(sel.id)?.label;
    else if (sel?.kind === 'tile') {
      const i = sel.y * world.w + sel.x;
      if (world.stationAt[i] >= 0) obj = stationViews.get(world.stationAt[i])?.label;
      else if (world.industryAt[i] >= 0) obj = markers.find(m => m.ind.id === world.industryAt[i])?.c;
      else if (world.cityAt[i] >= 0) obj = cityLabels[world.cityAt[i]];
    }
    if (obj) { focused = { obj, home: obj.parent }; focusLayer.addChild(obj); }
    raiseFocus();
  }

  // ---------- industries opening (oil, in 1859: see openIndustries) ----------
  function openIndustry(ind) {
    landscape.repaintAt(ind.x, ind.y);
    sharpLayer.forget(ind.x, ind.y);
    const m = markers.find(m => m.ind === ind);
    if (m) m.c.position.set((ind.x + 0.5) * S, (ind.y - 0.15) * S); // (it may have moved to a free square)
    effects.reopen();
  }

  // ---------- towns growing ----------
  const CITY_FONT = [0, 15, 19, 24];
  function growCity(cityId, tiles) {
    const city = game.world.cities[cityId];
    towns.grow(city, tiles);
    miniTown(terrain, tiles);
    cityLabels[cityId].style.fontSize = CITY_FONT[city.size];
  }

  // ---------- overlays ----------
  const overlay = new Graphics();
  layers.overlay.addChild(overlay);
  const previewG = new Graphics();
  layers.fx.addChild(previewG);
  const costTag = new Text({ text: '', style: { fontFamily: FONT_BODY, fontWeight: '600', fontSize: 15, fill: 0xfdf6e3, stroke: { color: 0x1c1710, width: 4 } }, resolution: 3 });
  costTag.anchor.set(0, 1);
  layers.fx.addChild(costTag);
  const railhead = new Graphics();
  layers.fx.addChild(railhead);

  let hoverTile = null, catchmentFor = null, preview = null, railheadTile = null, selectedStation = null;

  function redrawOverlay() {
    overlay.clear();
    const box = (x, y, r, color, alpha) => {
      overlay.roundRect((x - r) * S, (y - r) * S, (2 * r + 1) * S, (2 * r + 1) * S, 10).fill({ color, alpha }).stroke({ width: 2, color, alpha: Math.min(1, alpha * 5) });
    };
    if (selectedStation) box(selectedStation.x, selectedStation.y, selectedStation.radius, 0xf0c75e, 0.12);
    if (catchmentFor) box(catchmentFor.x, catchmentFor.y, catchmentFor.r, catchmentFor.ok ? 0xf0c75e : 0xd9534f, 0.16);
    if (hoverTile) overlay.roundRect(hoverTile.x * S + 1, hoverTile.y * S + 1, S - 2, S - 2, 5).stroke({ width: 1.5, color: 0xffffff, alpha: 0.7 });
  }

  function redrawPreview() {
    previewG.clear(); costTag.text = '';
    if (!preview) return;
    const col = preview.affordable ? 0xf0c75e : 0xd9534f;
    // runs along existing track are shown faintly; the new track to build boldly
    const { tiles } = preview.path, fresh = preview.fresh ?? tiles.map(() => true);
    let from = 0;
    for (let i = 1; i <= fresh.length; i++) {
      if (i < fresh.length && fresh[i] === fresh[from]) continue;
      const pts = routePolyline(tiles.slice(from, i + 1), S).pts;
      if (fresh[from]) {
        strokePaths(previewG, [pts], { width: 9, color: 0x1c1710, alpha: 0.45 });
        walk(pts, 9, (x, y, a) => { previewG.moveTo(x - Math.cos(a) * 2.5, y - Math.sin(a) * 2.5).lineTo(x + Math.cos(a) * 2.5, y + Math.sin(a) * 2.5); });
        previewG.stroke({ width: 5, color: col, cap: 'round' });
      } else strokePaths(previewG, [pts], { width: 4, color: col, alpha: 0.45 });
      from = i;
    }
    // squares the route was steered through (waypoints): a ring each
    for (const v of preview.via ?? []) previewG.circle((v.x + 0.5) * S, (v.y + 0.5) * S, S * 0.32).stroke({ width: 3, color: col });
    const [ex, ey] = preview.path.tiles.at(-1);
    costTag.text = preview.path.cost ? cash(game, preview.cost ?? preview.path.cost) : 'existing line';
    costTag.style.fill = preview.affordable ? 0xfdf6e3 : 0xffb0a8;
    costTag.position.set((ex + 0.8) * S, (ey + 0.1) * S);
  }

  let pulse = 0;
  function frame(dtReal, speedMul) {
    sharpLayer.step(performance.now());
    camera.updateVisible();
    trainSprites.step(dtReal, speedMul);
    effects.step(dtReal, view.z);
    // labels stay legible when zoomed out
    const ls = Math.max(0.9, Math.min(2.6, 0.95 / view.z));
    cityLabels.forEach(l => l.scale.set(ls));
    const ms = Math.max(0.75, Math.min(2.2, 0.8 / view.z));
    for (const m of markers) {
      if (m.level !== m.ind.level) { m.level = m.ind.level; drawBadge(m.badge, m.ind); }
      m.c.visible = game.world.industryAt[m.ind.y * game.world.w + m.ind.x] === m.ind.id; // (not yet open: see openIndustries)
      m.c.scale.set(ms);
      m.name.visible = focused?.obj === m.c; // (only the one in focus is named: in a big town they would stack)
    }
    for (const { label } of stationViews.values()) { label.scale.set(Math.max(0.8, Math.min(2, 0.85 / view.z))); label.visible = view.z > 0.45; }
    markPriority();
    pulse += dtReal;
    railhead.clear();
    if (railheadTile) {
      const r = S * (0.42 + 0.08 * Math.sin(pulse * 5));
      railhead.circle((railheadTile.x + 0.5) * S, (railheadTile.y + 0.5) * S, r).stroke({ width: 3, color: 0xf0c75e, alpha: 0.95 });
      railhead.circle((railheadTile.x + 0.5) * S, (railheadTile.y + 0.5) * S, r + 4).stroke({ width: 1.5, color: 0x1c1710, alpha: 0.5 });
    }
  }

  redrawTrack(); redrawStations();
  return {
    app, view, W, H,
    on(name, fn) { handlers[name] = fn; },
    redrawTrack, redrawStations, frame, centerOn, floatText, growCity, openIndustry,
    redraws: () => ({ track: trackRedraws, trackBlocks: trackBlocks.size, stations: stationRedraws }), // (for tests)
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
    vehicles: id => { const v = trainSprites.views.get(id); return v ? v.parts.map(p => ({ x: p.g.x, y: p.g.y, visible: v.root.visible && p.g.visible })) : []; },
    setHover(t) { hoverTile = t; redrawOverlay(); },
    setCatchment(c) { catchmentFor = c; redrawOverlay(); },
    setSelectedStation(s) { selectedStation = s; redrawOverlay(); },
    setFocus,
    setPreview(p) { preview = p; redrawPreview(); },
    preview: () => preview, // (for tests)
    catchment: () => catchmentFor,
    setRailhead(t) { railheadTile = t; },
    railhead: () => railheadTile, hover: () => hoverTile, // (for tests)
    priorityMarks: () => Object.fromEntries([...stationViews].filter(([, v]) => v.mark).map(([id, v]) => [id, v.mark.letter])), // (for tests)
    viewport: camera.viewport,
  };
}
