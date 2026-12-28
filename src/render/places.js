// Places on the map: your and the rivals' stations (the building, and its name on a plaque with a priority
// shipment's letter beside it), the towns' names, the industries' badges; what is in focus raised over every other
// label; all kept legible whatever the zoom.
import { Container, Graphics, Text } from 'pixi.js';
import { rivalOf } from '../game.js';
import { drawStation, drawBadge } from './buildings.js';
import { FONT_HEAD, FONT_BODY, plaque } from './text.js';
import { roomForNames } from './label-room.js';
import { S } from './units.js';
import { CARGO } from '../economy.js';
import { tileIndexOf } from '../grid.js';

const CITY_FONT = [0, 15, 19, 24];

export function createPlaces({ game, layers }) {
  // ---------- stations ----------
  const stationViews = new Map();
  let stationRedraws = 0; // (for tests)
  function redrawStations() {
    for (const station of game.stations) {
      if (station.gone) { // a dissolved railroad's: off the map
        const old = stationViews.get(station.id);
        if (old) { old.body.destroy({ children: true, context: true }); old.label.destroy({ children: true, context: true }); stationViews.delete(station.id); }
        continue;
      }
      const color = station.owner ? rivalOf(game, station.owner)?.color ?? null : null;
      const old = stationViews.get(station.id), sig = `${station.type}/${station.angle}/${station.improvements.join()}/${color}/${station.name}`;
      if (old?.sig === sig) continue; // unchanged: drawn already
      // destroy, not just remove, and with its drawing (context): only then is its memory, GPU too, freed
      if (old) old.body.destroy({ children: true, context: true });
      const body = drawStation(station, game.world, color);
      layers.stations.addChild(body);
      let label = old?.label;
      if (!label || old.color !== color || old.name !== station.name) { if (label) label.destroy({ children: true, context: true }); label = plaque(station.name, 13, color); layers.labels.addChild(label); }
      label.position.set((station.x + 0.5) * S, (station.y + 1.45) * S);
      stationViews.set(station.id, { body, label, color, name: station.name, sig, mark: old?.label === label ? old.mark : null }); // (a priority mark goes with its plaque)
      stationRedraws++;
    }
    raiseFocus();
  }

  // the industries' badges and names, under the towns' names (added before them)
  const markerLayer = new Container({ label: 'industry markers' });
  layers.labels.addChild(markerLayer);

  const cityLabels = game.world.cities.map(city => {
    const label = new Text({
      text: city.name,
      style: {
        fontFamily: FONT_HEAD, fontWeight: '700', fontSize: CITY_FONT[city.size], fill: 0xfdf6e3,
        stroke: { color: 0x2b2418, width: 4, join: 'round' }, letterSpacing: 0.5,
        dropShadow: { color: 0x000000, alpha: 0.35, blur: 3, distance: 2, angle: Math.PI / 3 },
      },
      resolution: 3,
    });
    label.anchor.set(0.5, 1);
    label.x = (city.x + 0.5) * S; // (its height: nameTowns)
    layers.labels.addChild(label);
    return label;
  });

  // The names of towns close together would run through each other: the one in focus is shown, then the larger town's,
  // then the first in the map's list (its main towns come first); far out, the others only when there is room for them,
  // and close by (at their smallest on the map) all, if need be a line higher.
  const NAME_FOOT = -0.35, SMALLEST_NAME = 0.9;
  let namedAt = null; // (the zoom it was worked out for; null: something changed)
  function nameTowns(zoom) {
    if (zoom === namedAt) return;
    namedAt = zoom;
    const scale = Math.max(SMALLEST_NAME, Math.min(2.6, 0.95 / zoom)), { cities } = game.world, inFocus = id => +(focused?.obj === cityLabels[id]);
    cityLabels.forEach(label => label.scale.set(scale));
    const ranked = cities.map((_, id) => id).sort((a, b) => inFocus(b) - inFocus(a) || cities[b].size - cities[a].size || a - b);
    const names = ranked.map(id => ({ x: cityLabels[id].x, y: (cities[id].y + NAME_FOOT) * S, width: cityLabels[id].width, size: CITY_FONT[cities[id].size] * scale }));
    roomForNames(names, { stack: scale === SMALLEST_NAME }).forEach((up, k) => {
      const label = cityLabels[ranked[k]];
      label.visible = up !== null;
      label.y = names[k].y - (up ?? 0);
    });
  }

  // ---------- industry markers: a badge each, and its name while it is in focus ----------
  const markers = game.world.industries.map(ind => {
    const container = new Container();
    const badge = new Graphics();
    drawBadge(badge, ind);
    const name = new Text({ text: ind.name, style: { fontFamily: FONT_BODY, fontStyle: 'italic', fontWeight: '600', fontSize: 12, fill: 0xfdf6e3, stroke: { color: 0x1c1710, width: 3 } }, resolution: 3 });
    name.anchor.set(0, 0.5); name.position.set(14, 0);
    container.addChild(badge, name);
    container.position.set((ind.x + 0.5) * S, (ind.y - 0.15) * S);
    markerLayer.addChild(container);
    return { container, badge, name, ind, level: ind.level };
  });

  // ---------- a priority shipment: P beside the name of each station where it waits, D beside its destination's ----------
  function priorityLetters() {
    const shipment = game.priority, out = {};
    if (!shipment) return out;
    for (const id of shipment.stocked) out[id] = 'P';
    out[shipment.to] = 'D';
    return out;
  }
  function markPriority() {
    const want = priorityLetters(), color = game.priority ? CARGO[game.priority.cargo].color : 0;
    for (const [id, view] of stationViews) {
      const letter = want[id] ?? null;
      if (view.mark?.letter === letter && view.mark?.parent === view.label && view.mark?.color === color) continue;
      if (view.mark) { view.mark.obj.destroy({ children: true, context: true }); view.mark = null; }
      if (!letter) continue;
      const obj = new Container(), gfx = new Graphics(), letterText = new Text({ text: letter, style: { fontFamily: FONT_BODY, fontWeight: '700', fontSize: 12, fill: 0xffffff }, resolution: 3 });
      gfx.circle(0, 0, 9).fill(color).stroke({ width: 1.5, color: 0x1c1710 });
      letterText.anchor.set(0.5);
      obj.addChild(gfx, letterText);
      obj.position.set(-view.label.width / 2 - 11, 0);
      view.label.addChild(obj);
      view.mark = { letter, obj, parent: view.label, color };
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
      const i = tileIndexOf(world, sel);
      if (world.stationAt[i] >= 0) obj = stationViews.get(world.stationAt[i])?.label;
      else if (world.industryAt[i] >= 0) obj = markers.find(marker => marker.ind.id === world.industryAt[i])?.container;
      else if (world.cityAt[i] >= 0) obj = cityLabels[world.cityAt[i]];
    }
    if (obj) { focused = { obj, home: obj.parent }; focusLayer.addChild(obj); }
    raiseFocus(); namedAt = null;
  }

  // the names, after the language changed (then setFocus again: a station's plaque is a new one)
  function rename() {
    cityLabels.forEach((label, id) => (label.text = game.world.cities[id].name));
    for (const marker of markers) marker.name.text = marker.ind.name;
    redrawStations(); namedAt = null;
  }

  // an industry opened (oil, in 1859: see openIndustries): its badge where it is (it may have moved to a free square)
  function openIndustry(ind) {
    const marker = markers.find(marker => marker.ind === ind);
    if (marker) marker.container.position.set((ind.x + 0.5) * S, (ind.y - 0.15) * S);
  }
  // a town grown: its name as big as it now is
  const growCity = cityId => { cityLabels[cityId].style.fontSize = CITY_FONT[game.world.cities[cityId].size]; namedAt = null; };

  // each frame: labels stay legible when zoomed out, and clear of each other
  function step(zoom) {
    nameTowns(zoom);
    const markerScale = Math.max(0.75, Math.min(2.2, 0.8 / zoom));
    for (const marker of markers) {
      if (marker.level !== marker.ind.level) { marker.level = marker.ind.level; drawBadge(marker.badge, marker.ind); }
      marker.container.visible = game.world.industryAt[tileIndexOf(game.world, marker.ind)] === marker.ind.id; // (not yet open: see openIndustries)
      marker.container.scale.set(markerScale);
      marker.name.visible = focused?.obj === marker.container; // (only the one in focus is named: in a big town they would stack)
    }
    for (const { label } of stationViews.values()) { label.scale.set(Math.max(0.8, Math.min(2, 0.85 / zoom))); label.visible = zoom > 0.45; }
    markPriority();
  }

  return {
    redrawStations, rename, setFocus, openIndustry, growCity, step,
    stationRedraws: () => stationRedraws, // (for tests)
    priorityMarks: () => Object.fromEntries([...stationViews].filter(([, view]) => view.mark).map(([id, view]) => [id, view.mark.letter])), // (for tests)
  };
}
