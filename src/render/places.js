// Places on the map: your and the rivals' stations (the building, and its name on a plaque with a priority
// shipment's letter beside it), the towns' names, the industries' badges; what is in focus raised over every other
// label; all kept legible whatever the zoom.
import { Container, Graphics, Text } from 'pixi.js';
import { rivalOf } from '../game.js';
import { drawStation, drawBadge } from './buildings.js';
import { FONT_HEAD, FONT_BODY, plaque } from './text.js';
import { S } from './units.js';
import { CARGO } from '../economy.js';
import { tileIndexOf } from '../grid.js';

const CITY_FONT = [0, 15, 19, 24];

export function createPlaces({ game, layers }) {
  // ---------- stations ----------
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
        fontFamily: FONT_HEAD, fontWeight: '700', fontSize: CITY_FONT[city.size], fill: 0xfdf6e3,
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
      const i = tileIndexOf(world, sel);
      if (world.stationAt[i] >= 0) obj = stationViews.get(world.stationAt[i])?.label;
      else if (world.industryAt[i] >= 0) obj = markers.find(m => m.ind.id === world.industryAt[i])?.c;
      else if (world.cityAt[i] >= 0) obj = cityLabels[world.cityAt[i]];
    }
    if (obj) { focused = { obj, home: obj.parent }; focusLayer.addChild(obj); }
    raiseFocus();
  }

  // an industry opened (oil, in 1859: see openIndustries): its badge where it is (it may have moved to a free square)
  function openIndustry(ind) {
    const m = markers.find(m => m.ind === ind);
    if (m) m.c.position.set((ind.x + 0.5) * S, (ind.y - 0.15) * S);
  }
  // a town grown: its name as big as it now is
  const growCity = cityId => { cityLabels[cityId].style.fontSize = CITY_FONT[game.world.cities[cityId].size]; };

  // each frame: labels stay legible when zoomed out
  function step(z) {
    const ls = Math.max(0.9, Math.min(2.6, 0.95 / z));
    cityLabels.forEach(l => l.scale.set(ls));
    const ms = Math.max(0.75, Math.min(2.2, 0.8 / z));
    for (const m of markers) {
      if (m.level !== m.ind.level) { m.level = m.ind.level; drawBadge(m.badge, m.ind); }
      m.c.visible = game.world.industryAt[tileIndexOf(game.world, m.ind)] === m.ind.id; // (not yet open: see openIndustries)
      m.c.scale.set(ms);
      m.name.visible = focused?.obj === m.c; // (only the one in focus is named: in a big town they would stack)
    }
    for (const { label } of stationViews.values()) { label.scale.set(Math.max(0.8, Math.min(2, 0.85 / z))); label.visible = z > 0.45; }
    markPriority();
  }

  return {
    redrawStations, setFocus, openIndustry, growCity, step,
    stationRedraws: () => stationRedraws, // (for tests)
    priorityMarks: () => Object.fromEntries([...stationViews].filter(([, v]) => v.mark).map(([id, v]) => [id, v.mark.letter])), // (for tests)
  };
}
