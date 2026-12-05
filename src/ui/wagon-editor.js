// Editing a train's wagons (in the train dialog): the train as it will run, and every kind of wagon with how many.
// Works on `d.cars` (wagon types, in order) and reads `d.stops` (which wagons suit the route); click() takes the
// editor's buttons and says if it took one.
import { esc } from './common.js';
import { MAX_CARS, trainSpeed } from '../game.js';
import { routeCargo } from '../trains.js';
import { CARGO, economyOf } from '../economy.js';
import { T } from '../world.js';
import { carArt, locoBackArt, cropArt } from '../render/carart.js';

// The train's picture: the band of the wagons' height where they are drawn (an engine's chimney rises above it), at
// most TRAIN_SCALE pixels to a unit; narrower when the dialog is (the × over the wagons stay their size)
const TRAIN_BAND = [20, 76], TRAIN_SCALE = 0.9;
// a wagon in the list: the band where wagons are drawn, LIST_H pixels high
const LIST_BAND = [22, 76], LIST_H = 34;
const listPicture = c => { const a = cropArt(carArt(c, true), ...LIST_BAND); return a.replace('<svg ', `<svg width="${Math.round(a.w * LIST_H / (LIST_BAND[1] - LIST_BAND[0]))}" height="${LIST_H}" `); };

export function wagonEditor(game, d) {
  // The train as it will run, heading right: the last wagon added on the left. Each kind has one × (over its last-added
  // wagon) taking one of that kind off. On one line: the wagons and the engine share the width as their pictures are
  // wide, never wider than TRAIN_SCALE allows.
  function consistPicture(loco) {
    const seen = new Set(), parts = [];
    for (const c of [...d.cars].reverse()) {
      const art = cropArt(carArt(c, false), ...TRAIN_BAND), label = CARGO[c].name.toLowerCase();
      const x = seen.has(c) ? '' : `<button class="wagon-x" data-less="${c}" title="Take off a ${label} wagon" aria-label="Take off a ${label} wagon">×</button>`;
      seen.add(c);
      parts.push({ w: art.w, html: `<span class="wagon" data-kind="${c}" style="flex: ${art.w} 1 0">${x}${art}</span>` });
    }
    const engine = cropArt(locoBackArt(loco), ...TRAIN_BAND);
    parts.push({ w: engine.w, html: `<span class="engine" style="flex: ${engine.w} 1 0">${engine}</span>` });
    const width = Math.round(parts.reduce((n, p) => n + p.w, 0) * TRAIN_SCALE);
    return `<div class="consist-pic" style="max-width: ${width}px">${parts.map(p => p.html).join('')}</div>`
      + (d.cars.length ? '' : '<p class="muted">No wagons: the engine runs on its own.</p>');
  }
  // Every kind of wagon the map has, A to Z, with how many the train has (− and + to change it). Those that suit
  // the route are marked, saying where they load and unload; the others say why not.
  function wagonTypes() {
    const fit = routeCargo(game, d.stops), name = id => esc(game.stations[id].name);
    const stops = [...new Set(d.stops)];
    const why = c => {
      const pairs = fit[c];
      if (pairs) {
        if (stops.length > 1 && pairs.length === stops.length * (stops.length - 1)) return 'every stop';
        return `${name(pairs[0].from)} → ${name(pairs[0].to)}${pairs.length > 1 ? ` and ${pairs.length - 1} more` : ''}`;
      }
      if (stops.length < 2) return '';
      const at = stops.find(id => game.stations[id].supply[c] > 0);
      return at !== undefined ? `loaded at ${name(at)}, but no stop on the route takes it` : 'not loaded anywhere on this route';
    };
    const cars = economyOf(game.world).cars.slice().sort((a, b) => CARGO[a].name.localeCompare(CARGO[b].name));
    return `<ul class="wagon-types">${cars.map(c => {
      const n = d.cars.filter(k => k === c).length, label = CARGO[c].name.toLowerCase();
      return `<li class="${fit[c] ? 'fits' : ''}"><span class="pic">${listPicture(c)}</span>
        <span class="what"><b>${CARGO[c].name}</b>${why(c) ? `<small>${why(c)}</small>` : ''}</span>
        <span class="stepper"><button class="step" data-less="${c}" aria-label="One ${label} wagon fewer"${n ? '' : ' disabled'}>−</button><b>${n}</b><button class="step" data-add="${c}" aria-label="One ${label} wagon more"${d.cars.length < MAX_CARS ? '' : ' disabled'}>+</button></span></li>`;
    }).join('')}</ul>`;
  }
  const html = loco => {
    const speed = Math.round(trainSpeed({ loco, wagons: d.cars }, T.CLEAR) * 25);
    return `<h4>Consist <small>${d.cars.length}/${MAX_CARS} cars · ${speed} mph on the level</small></h4>
          ${consistPicture(loco)}
          ${wagonTypes()}`;
  };
  function click(b) {
    if (b.dataset.add && d.cars.length < MAX_CARS) d.cars.push(b.dataset.add);
    else if (b.dataset.less) d.cars.splice(d.cars.lastIndexOf(b.dataset.less), 1); // (the last one of its kind added)
    else return false;
    return true;
  }
  return { html, click };
}
