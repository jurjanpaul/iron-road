// The route-and-wagons control (in the train dialog), drawn as a route: a gold line down the left through each stop's
// numbered dot (drag the dot to move the stop); beside it the station's name as large text (tap it: the stations to
// choose from, with a search field; "— no station —" removes the stop; a long one wraps), the stop's × and its handle;
// under it the train the stop is left with, heading right, a ghost wagon at its back to add a wagon (a list with
// pictures). A wagon tapped shows its name, with a × that takes it off; the engine tapped, its name and the train's
// speed. At the end of the line Add stop (an open dot), then back to the first stop. Every stop has wagons of its own:
// a new one starts with (a copy of) those of the stop before it. The lists open over the dialog (pick-list.js).
// Works on `dialog.plan` ([{ station, wagons }]); the open list is `dialog.pick` ({ kind: 'station' | 'wagon', k }), a stop
// just removed `dialog.undo`, what is tapped `dialog.tapped` ({ k, i }: i a wagon's place in its set, or 'engine').
// click() takes the control's buttons and says if it took one; tap() a tap beside them; drag() starts a drag at a
// stop's dot or handle, or at a wagon; hover() and unhover() show a name under the mouse.
import { esc } from './common.js';
import { MAX_STOPS, MAX_CARS, planProblem, trainSpeed, carsNeeded, wagonsNeeded, simplifyPlan } from '../game.js';
import { stopCargo } from '../plans.js';
import { CARGO, economyOf } from '../economy.js';
import { T } from '../world.js';
import { carArt, locoBackArt, cropArt } from '../render/carart.js';
import { pickList } from './pick-list.js';
import { stationChoices, findStation, firstStation } from './station-list.js';
import { dragStop, dragWagon } from './route-drag.js';
import { say, sayHTML } from '../lang/index.js';

// The pictures: the band where wagons are drawn (an engine's chimney rises above it); in a row at most ROW_H pixels
// high (smaller when the row is narrow), in the picker PICK_H.
const BAND = [22, 76], ROW_H = 48, PICK_H = 30, K = ROW_H / (BAND[1] - BAND[0]);
// a stop's handle, last on its line (drag it, or the stop's dot, to move the stop): three bars, as reorderable lists
// have them; and the arrow at the end of the line, back to the first stop: down from the line, round and up, in the
// line's gold (drawn: as a character it is an emoji on an iPhone)
const HANDLE = '<svg viewBox="0 0 18 10" width="18" height="10" aria-hidden="true"><path d="M1 1h16M1 5h16M1 9h16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const back = (stem = 0) => `<svg viewBox="0 0 29 ${33 + stem}" width="29" height="${33 + stem}" aria-hidden="true"><path d="M14.5 0V${19 + stem}a6.5 6.5 0 0 0 13 0V${7 + stem}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M22.5 ${12 + stem}L27.5 ${6 + stem}l5 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// A refit: where the train heads next. A ring round that stop's dot (CSS: .marked), and a triangle on the line into it,
// midway (in the row of the stop before; for the first stop, halfway down the arrow back, made STEM longer for it):
// its flat point as wide as the line, placed from the line's own left, so the two meet pixel for pixel.
const TRIANGLE = '<svg class="heading-tri" viewBox="0 0 15 10" width="15" height="10" aria-hidden="true"><path d="M0 0H15L9 10H6Z"/></svg>', STEM = 16;
const art = cargo => cropArt(carArt(cargo, false), ...BAND);
const pickPicture = cargo => { const picture = cropArt(carArt(cargo, true), ...BAND); return picture.replace('<svg ', `<svg width="${Math.round((picture.w * PICK_H) / (BAND[1] - BAND[0]))}" height="${PICK_H}" `); };
// a name over a wagon or the engine (and the train's speed for the engine): tapped, with a × for a wagon (`off`); under
// the mouse, `hover`
const nameTag = ({ name, speed = null, off = null, goods = null, cls = '' }) => `<span class="name-tag ${cls}">${esc(name)}${speed ? ` <i>${speed}</i>` : ''}${off ? `<button class="wagon-x" data-off="${off}" title="${sayHTML('route.takeOff', { goods })}" aria-label="${sayHTML('route.takeOff', { goods })}">×</button>` : ''}</span>`;
const part = (measure, inner, cls, attrs = '', tag = 'span') => `<${tag} class="${cls}"${attrs} style="flex: ${measure.w} 1 0; max-width: ${(measure.w * K).toFixed(1)}px">${inner}</${tag}>`;

export function routePlan(game, dialog) {
  const plainName = id => game.stations[id].name, name = id => esc(plainName(id));
  const stops = () => dialog.plan.map(stop => stop.station);
  // the train as it leaves stop k: heading right, the last wagon added on the left. Every stop's train at the same
  // scale, that of the longest, and their engines in one column at the right: a shorter one starts after room as long
  // as it falls short. A wagon tapped: its name over it, with a × to take it off. (Under its engine, Add wagon: addWagon.)
  const length = (k, loco) => dialog.plan[k].wagons.reduce((sum, cargo) => sum + art(cargo).w, cropArt(locoBackArt(loco), ...BAND).w);
  function train(k, loco) {
    const own = dialog.plan[k].wagons;
    const parts = own.map((cargo, i) => [cargo, i]).reverse().map(([cargo, i]) => {
      const wagonArt = art(cargo), name = CARGO[cargo].name, tapped = dialog.tapped?.k === k && dialog.tapped.i === i;
      const tag = tapped ? nameTag({ name, off: `${k}:${i}`, goods: cargo, cls: 'wagon-tag' }) : '';
      return part(wagonArt, `${wagonArt}${tag}`, `w${tapped ? ' tapped' : ''}`, ` data-name="${esc(name)}" data-i="${i}"`);
    });
    const engineArt = cropArt(locoBackArt(loco), ...BAND), room = Math.max(...dialog.plan.map((_, j) => length(j, loco))) - length(k, loco);
    // the engine: tapped (or under the mouse), its name and the train's speed as it leaves this stop
    const fast = say('engine.mph', { mph: speed(own, loco) }), onEngine = dialog.tapped?.k === k && dialog.tapped.i === 'engine';
    const engine = part(engineArt, `${engineArt}${onEngine ? nameTag({ name: loco.name, speed: fast, cls: 'engine-tag' }) : ''}`, `engine${onEngine ? ' tapped' : ''}`, ` data-name="${esc(loco.name)}" data-speed="${fast}"`);
    return `<div class="train">${room > 0 ? part({ w: room }, '', 'room') : ''}${parts.join('')}${engine}</div>`;
  }
  // a small button under the train's engine, for a wagon from a list (none when the train is full)
  const addWagon = k => (dialog.plan[k].wagons.length >= MAX_CARS ? ''
    : `<button class="btn ghost small add-wagon" data-pick-wagon="${k}" data-opens-list aria-label="${sayHTML('route.addWagonAt', { no: k + 1 })}">${sayHTML('route.addWagon')}<span class="caret">▾</span></button>`);
  const speed = (cars, loco) => Math.round(trainSpeed({ loco, wagons: cars }, T.CLEAR) * 25);
  function row(stop, k, loco, heading) {
    const open = dialog.pick && dialog.pick.k === k;
    return `<li class="plan-stop${open ? ' open' : ''}${k === heading ? ' marked' : ''}" data-k="${k}" data-station="${stop.station}" data-wagons="${stop.wagons.join(',')}">${heading > 0 && k === heading - 1 ? TRIANGLE : ''}
      <span class="num dot" data-grip="${k}" title="${sayHTML('route.dragHint')}" aria-label="${sayHTML('route.dragStop', { no: k + 1 })}">${k + 1}</span>
      <div class="plan-head"><button class="station-pick" data-pick-station="${k}" data-opens-list>${name(stop.station)}<span class="caret">▾</span></button>
        <button class="unstop" data-unstop="${k}" title="${sayHTML('route.removeHint')}" aria-label="${sayHTML('route.removeStop', { no: k + 1, station: plainName(stop.station) })}">×</button>
        <span class="handle" data-grip="${k}" title="${sayHTML('route.dragHint')}" aria-label="${sayHTML('route.dragHandle', { no: k + 1 })}">${HANDLE}</span></div>
      ${open && dialog.pick.kind === 'station' ? stationBox(k) : ''}
      <div class="plan-wagons">${train(k, loco)}${stop.wagons.length ? '' : `<p class="alone">${sayHTML('route.alone')}</p>`}${addWagon(k)}</div>
      ${dialog.pick?.kind === 'wagon' && dialog.pick.k === k ? wagonBox(k) : ''}</li>`;
  }
  // the stations to choose from for stop k (k = the number of stops: a new one), A to Z; each says where it already
  // is on the route. Any may follow any, the same one too (the route is simplified when saved: simplifyPlan). For a
  // stop already there, first "— no station —": removes it.
  function stationBox(k) {
    const ids = stops();
    const tag = station => { const at = ids.flatMap((id, j) => (id === station.id ? [j + 1] : [])); return at.length ? `<span class="tag">${sayHTML('route.isStop', { stops: at })}</span>` : ''; };
    return pickList({
      cls: 'stations-pop', opener: k < ids.length ? `[data-pick-station='${k}']` : '[data-add-stop]',
      title: sayHTML(k < ids.length ? 'route.chooseStation' : 'route.addStation', { no: k + 1 }),
      body: stationChoices(game, { chosen: ids[k], tag, first: k < ids.length ? `<li><button class="no-station" data-unstop="${k}">${sayHTML('route.noStation')}</button></li>` : '' }),
    });
  }
  // the kinds of wagon, with pictures, in one list A to Z; those that suit this stop's wagons (stopCargo: what the
  // train can load while it runs with them, for another stop) marked, saying where they go
  function wagonBox(k) {
    const fit = stopCargo(game, dialog.plan, k);
    const why = cargo => { const pairs = fit[cargo]; return sayHTML('route.fits', { ways: pairs.slice(0, 2).map(pair => `${plainName(pair.from)} → ${plainName(pair.to)}`), more: Math.max(0, pairs.length - 2) }); };
    const full = dialog.plan[k].wagons.length >= MAX_CARS;
    const kinds = economyOf(game.world).cars.slice().sort((a, b) => CARGO[a].name.localeCompare(CARGO[b].name));
    const item = cargo => `<li class="${fit[cargo] ? 'fits' : ''}"><button data-wagon-choice="${cargo}" ${full ? 'disabled' : ''}><span class="pic">${pickPicture(cargo)}</span><span><span class="name">${CARGO[cargo].name}</span>${fit[cargo] ? `<small>${why(cargo)}</small>` : ''}</span></button></li>`;
    return pickList({
      cls: 'wagons-pop', opener: `[data-pick-wagon='${k}']`, title: sayHTML('route.chooseWagon', { no: k + 1, station: plainName(dialog.plan[k].station) }),
      body: `<div class="choices">${full ? `<p class="full">${sayHTML('route.full', { most: MAX_CARS })}</p>` : ''}<ul>${kinds.map(item).join('')}</ul></div>`,
    });
  }
  // owned: a refit's train's wagons; heading: the number of the stop it heads for (a refit), or -1
  function html(loco, { owned = null, heading = -1 } = {}) {
    // (judged, and its wagons counted, as it will be saved: simplified)
    const count = dialog.plan.length, saved = simplifyPlan(dialog.plan), problem = count >= 2 && planProblem(game, saved);
    // the end of the line: Add stop (an open dot), then back to the first stop (or what is wrong, or what to do)
    const toFirst = heading === 0;
    const backRow = count >= 2 && !problem ? `<div class="route-back${toFirst ? ' marked' : ''}">${toFirst ? TRIANGLE : ''}<span class="dot back-dot" aria-hidden="true">${back(toFirst ? STEM : 0)}</span>${sayHTML('route.backTo', { station: plainName(dialog.plan[0].station) })}</div>` : '';
    const note = problem ? `<p class="route-note warn-note">${esc(problem)}</p>`
      : count < 2 ? `<p class="muted">${sayHTML(count ? 'route.addNext' : 'route.addFirst')}</p>` : '';
    // what the train owns (new: will own): of each kind of wagon the most any stop's set has (said by kind when there
    // are more kinds than one); a refit buys only those it lacks
    const need = wagonsNeeded(saved), most = carsNeeded(saved), more = owned == null ? 0 : Math.max(0, most - owned);
    const kinds = Object.entries(need).sort(([typeA, countA], [typeB, countB]) => countB - countA || CARGO[typeA].name.localeCompare(CARGO[typeB].name)).map(([goods, count]) => ({ goods, count }));
    const summary = !count ? '' : owned == null ? `<p class="summary">${sayHTML('route.needs', { count: most, kinds })}</p>`
      : `<p class="summary">${sayHTML('route.owns', { count: owned, more, kinds })}</p>`;
    return `<div class="plan"><div class="route-line${count ? '' : ' empty'}"><ol class="plan-list">${dialog.plan.map((stop, k) => row(stop, k, loco, heading)).join('')}</ol>
      <div class="route-end">${count < MAX_STOPS ? `<div class="add-stop-row"><span class="dot open" aria-hidden="true"></span><button class="btn ghost add-stop" data-add-stop data-opens-list>${sayHTML('route.addStop')}<span class="caret">▾</span></button></div>` : ''}${backRow}</div></div>
      ${dialog.pick?.kind === 'station' && dialog.pick.k === count ? stationBox(count) : ''}
      ${note}${summary}
      ${dialog.undo ? `<div class="undo-toast">${esc(dialog.undo.text)} <button data-undo>${sayHTML('route.undo')}</button></div>` : ''}</div>`;
  }

  const copy = plan => plan.map(stop => ({ station: stop.station, wagons: stop.wagons && [...stop.wagons] }));
  // a stop removed (Undo brings it back, for a while)
  function removeStop(k) {
    const was = dialog.plan;
    dialog.undo = { plan: copy(was), text: say('route.removed', { no: k + 1, station: plainName(was[k].station) }) };
    dialog.plan = was.filter((stop, j) => j !== k);
    dialog.pick = null;
    clearTimeout(dialog.undoTimer);
    dialog.undoTimer = setTimeout(() => { dialog.undo = null; dialog.redraw?.(); }, 8000);
  }
  function click(button) {
    const dataset = button.dataset, tapped = dialog.tapped;
    dialog.tapped = null; // (any other button: the wagon's name goes)
    if ('pickClose' in dataset) dialog.pick = null;
    else if (dataset.pickStation != null || 'addStop' in dataset) {
      const k = 'addStop' in dataset ? dialog.plan.length : +dataset.pickStation;
      dialog.pick = dialog.pick?.kind === 'station' && dialog.pick.k === k ? null : { kind: 'station', k };
    } else if (dataset.pickWagon != null) {
      const k = +dataset.pickWagon;
      dialog.pick = dialog.pick?.kind === 'wagon' && dialog.pick.k === k ? null : { kind: 'wagon', k };
    } else if (dataset.stationChoice != null) {
      const k = dialog.pick.k, id = +dataset.stationChoice;
      if (k === dialog.plan.length) dialog.plan.push({ station: id, wagons: [...(k === 0 ? dialog.firstWagons ?? [] : dialog.plan[k - 1].wagons)] }); // (a new stop: the wagons of the stop before it)
      else dialog.plan[k].station = id;
      dialog.pick = null;
    } else if (dataset.unstop != null) {
      removeStop(+dataset.unstop);
      return true;
    } else if ('undo' in dataset) {
      if (dialog.undo) dialog.plan = dialog.undo.plan;
      dialog.undo = null; clearTimeout(dialog.undoTimer);
    } else if (dataset.wagonChoice != null) {
      const set = dialog.plan[dialog.pick.k].wagons;
      if (set.length < MAX_CARS) set.push(dataset.wagonChoice);
      dialog.pick = null;
    } else if (dataset.off != null) {
      const [k, i] = dataset.off.split(':').map(Number);
      dialog.plan[k].wagons.splice(i, 1);
    } else { dialog.tapped = tapped; return false; }
    if (!dialog.pick) dialog.undo = null; // (an edit: Undo would undo it too)
    return true;
  }
  // The search field narrows the list of stations as you type; Enter takes the first left.
  function input(event) {
    return findStation(event);
  }
  function key(event) {
    if (event.key === 'Escape' && dialog.pick) { dialog.pick = null; event.stopPropagation(); return true; }
    firstStation(event);
    return false;
  }

  // A tap beside the buttons: on the engine, its name and speed (tapped again, gone); anywhere else, what was tapped
  // goes. (A wagon tapped: dragWagon, which has the pointer.) Says if there is something to redraw.
  function tap(event) {
    const engine = event.target.closest('.plan-wagons .train .engine');
    if (engine) {
      const k = +engine.closest('.plan-stop').dataset.k;
      dialog.tapped = dialog.tapped?.k === k && dialog.tapped.i === 'engine' ? null : { k, i: 'engine' };
      hideName();
      return true;
    }
    if (dialog.tapped && !event.target.closest('.train .w')) { dialog.tapped = null; return true; }
    return false;
  }
  // a name under the mouse (not while dragging, nor over what is tapped: its name shows already)
  const NAMED = '.train .w, .train .engine';
  function hover(event) {
    const wagon = event.pointerType === 'mouse' && !dialog.dragging && event.target.closest(NAMED);
    if (wagon && !wagon.classList.contains('tapped')) showName(wagon);
  }
  function unhover(event) {
    if (event.pointerType === 'mouse' && event.target.closest(NAMED) && !event.relatedTarget?.closest?.(NAMED)) hideName();
  }

  // dragging a wagon, or a stop by its dot or handle: route-drag.js
  const drag = (event, redraw) => dragWagon(event, redraw, { d: dialog, hideName }) || dragStop(event, redraw, { d: dialog, removeStop });
  return { html, click, tap, input, key, drag, hover, unhover };
}

// A wagon's (or the engine's) name over its train while the mouse is over it; one at a time. (Over the train's top,
// not the wagon's: all at one height. The engine's ends at its front.)
function showName(wagon) {
  hideName();
  const train = wagon.closest('.train'), rect = wagon.getBoundingClientRect(), trainRect = train.getBoundingClientRect();
  train.insertAdjacentHTML('beforeend', nameTag({ name: wagon.dataset.name, speed: wagon.dataset.speed, cls: `wagon-name${wagon.dataset.speed ? ' of-engine' : ''}` }));
  train.lastElementChild.style.left = `${(wagon.dataset.speed ? rect.right : rect.left + rect.width / 2) - trainRect.left}px`;
}
function hideName() { document.querySelectorAll('.wagon-name').forEach(node => node.remove()); }
