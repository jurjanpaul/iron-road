// Buy a Train, or refit one: locomotive, route and consist.
import { esc, money, byName, fillSheet, dialogNote } from './common.js';
import { buyTrain, refitTrain, replaceEngine, renameTrain, TRAIN_NAME_MAX, CAR_PRICE, availableLocos, MAX_CARS, MAX_STOPS, trainSpeed, callable, engineShopFor, routeProblem, openStations, carsToCome, routeOf } from '../game.js';
import { routeCargo } from '../trains.js';
import { carArt, locoBackArt, cropArt } from '../render/carart.js';
// The train's picture: the band of the wagons' height where they are drawn (an engine's chimney rises above it), at
// most TRAIN_SCALE pixels to a unit; narrower when the dialog is (the × over the wagons stay their size)
const TRAIN_BAND = [20, 76], TRAIN_SCALE = 0.9;
// a wagon in the list: the band where wagons are drawn, LIST_H pixels high
const LIST_BAND = [22, 76], LIST_H = 34;
const listPicture = c => { const a = cropArt(carArt(c, true), ...LIST_BAND); return a.replace('<svg ', `<svg width="${Math.round(a.w * LIST_H / (LIST_BAND[1] - LIST_BAND[0]))}" height="${LIST_H}" `); };
import { CARGO, economyOf } from '../economy.js';
import { T, YOU } from '../world.js';
import { locoArt } from '../render/locoart.js';

export function openTrainDialog({ game, openModal, closeModal, toast, select, setTool }, existing = null) {
  const LOCOS = game.scenario.locos;
  if (openStations(game).filter(s => callable(game, s)).length < 2) return toast('You need at least two connected stations first', 'warn');
  const locos = availableLocos(game);
  // a refit keeps the engine unless a new one is fitted (which also sheds the old one's wear)
  const d = { newEngine: false, loco: existing?.loco.id ?? locos.at(-1).id, cars: existing ? [...carsToCome(existing)] : ['mail', 'passengers', 'passengers'], stops: existing ? routeOf(existing) : [], name: existing?.name ?? '' };
  const sheet = openModal('', 'buy', { help: existing ? 'trains/refitting' : 'trains/buying' });
  // a station the train may call at: a tap adds it to the route (again, if it is there already); marked with its
  // places on the route; not straight after itself, nor once the route is full
  const stopButton = s => {
    const at = d.stops.flatMap((id, k) => (id === s.id ? [k + 1] : []));
    const no = d.stops.at(-1) === s.id || d.stops.length >= MAX_STOPS;
    return `<button class="stop ${at.length ? 'on' : ''}" data-stop="${s.id}" ${no ? 'disabled' : ''}><i>${at.join(' · ')}</i>${esc(s.name)}${s.owner !== YOU ? ' <small>· rate war</small>' : ''}</button>`;
  };
  // the route so far, in calling order, each stop removable; then back to the first (or why not yet)
  const routeList = () => {
    if (!d.stops.length) return '<p class="muted">Tap stations in the order the train should call; a station may come more than once.</p>';
    const items = d.stops.map((id, k) => `<li data-station="${id}"><i>${k + 1}</i>${esc(game.stations[id].name)}<button class="unstop" data-unstop="${k}" title="Remove this stop" aria-label="Remove this stop">×</button></li>`).join('');
    const problem = d.stops.length >= 2 && routeProblem(game, d.stops);
    const after = problem ? `<p class="route-note warn-note">${esc(problem)}</p>`
      : d.stops.length >= 2 ? `<p class="route-back muted">then back to ${esc(game.stations[d.stops[0]].name)}</p>` : '';
    return `<ol class="route-list">${items}</ol>${after}`;
  };
  const draw = () => {
    const loco = LOCOS.find(l => l.id === d.loco);
    const speed = Math.round(trainSpeed({ loco, wagons: d.cars }, T.CLEAR) * 25);
    fillSheet(sheet, `<header><h1>${existing ? 'Refit' : 'Buy a Train'}</h1></header>
      ${existing ? `<label class="train-name-field"><span>Name</span><input name="train-name" type="text" maxlength="${TRAIN_NAME_MAX}" value="${esc(d.name)}" autocomplete="off" spellcheck="false"></label>
        <p class="retire-row"><button class="btn danger" data-retire="${existing.id}">Retire this train</button></p>` : ''}
      <div class="cols">
        <section><h4>Locomotive${existing ? ` <small>${esc(existing.loco.name)}, ${game.date.year - existing.built} years old</small>` : ''}</h4>
          ${existing ? `<button class="chip new-engine ${d.newEngine ? 'on' : ''}" data-new-engine>${d.newEngine ? 'Keep the old engine' : 'Fit a new engine'}</button>` : ''}
          <div class="locos">${(existing && !d.newEngine ? [existing.loco] : locos).map(l => `<button class="loco-card ${l.id === d.loco ? 'on' : ''}" data-loco="${l.id}">
            <i class="art">${locoArt(l)}</i><b>${l.name}</b><small>${l.wheels} · ${l.mph} mph · pulls ${l.power} at speed</small><span>${money(l.price)}</span></button>`).join('')}</div></section>
        <section><h4>Route <small>2–${MAX_STOPS} stops, in calling order</small></h4>
          ${routeList()}
          <div class="stops">${openStations(game).filter(s => callable(game, s)).sort(byName).map(stopButton).join('')}</div>
          ${builtAt()}
          <h4>Consist <small>${d.cars.length}/${MAX_CARS} cars · ${speed} mph on the level</small></h4>
          ${consistPicture(loco)}
          ${wagonTypes()}
        </section>
      </div>
      ${(shown = footer())}`);
  };
  // the price, and the button (or why not): redrawn by itself when the cash changes
  const footer = () => {
    const loco = LOCOS.find(l => l.id === d.loco);
    // too little cash: say so, and don't offer the button (a refit that costs nothing is fine, even in the red)
    const cost = existing ? refitCost() : loco.price + d.cars.length * CAR_PRICE;
    const short = cost > 0 && cost > game.cash;
    const ready = !routeProblem(game, d.stops) && (existing || shopFor()) && !short // (no wagons is fine: an engine alone)
      && (!existing || d.name.trim()); // (and a refitted train keeps a name)
    return `<footer><span>${existing ? refitNote() : `Price <b>${money(loco.price + d.cars.length * CAR_PRICE)}</b> <small>engine ${money(loco.price)} + ${d.cars.length} car${d.cars.length === 1 ? '' : 's'} at ${money(CAR_PRICE)}</small>`}
          ${short ? `<small class="warn-note">Not enough cash: you have ${money(game.cash)}</small>` : ''}</span>
        <span class="footer-btns"><button class="btn ghost" data-close>Close</button><button class="btn" data-buy ${ready ? '' : 'disabled'}>${existing ? 'Apply' : 'Buy train'}</button></span></footer>`;
  };
  let shown = '';
  // typing a name: kept for the next redraw, and Apply offered only with a name
  sheet.addEventListener('input', e => { if (e.target.name === 'train-name') { d.name = e.target.value; sheet.live(); } });
  sheet.live = () => {
    const html = footer(), now = sheet.querySelector('footer');
    if (now && html !== shown) { now.outerHTML = html; shown = html; }
  };
  // only cars added are paid for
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

  const refitCost = () => Math.max(0, d.cars.length - carsToCome(existing).length) * CAR_PRICE + (d.newEngine ? LOCOS.find(l => l.id === d.loco).price : 0);
  function refitNote() {
    const added = Math.max(0, d.cars.length - carsToCome(existing).length);
    const parts = [d.newEngine && `a new ${esc(LOCOS.find(l => l.id === d.loco).name)}`, added && `${added} new car${added === 1 ? '' : 's'}`].filter(Boolean);
    return parts.length ? `${parts.join(' and ')}: <b>${money(refitCost())}</b>` : 'No new engine or cars: the refit is free';
  }
  // a new train is built at the engine shop nearest its first stop
  function shopFor() { return d.stops.length ? engineShopFor(game, game.stations[d.stops[0]]) : null; }
  function builtAt() {
    if (existing || !d.stops.length) return '';
    const first = game.stations[d.stops[0]], shop = shopFor();
    if (!shop) return `<p class="built-at warn">No engine shop is connected to ${esc(first.name)}: build one on its line.</p>`;
    return `<p class="built-at">Built at the engine shop in <b>${esc(shop.name)}</b>${shop === first ? '' : `, then runs to ${esc(first.name)}`}.</p>`;
  }
  sheet.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('newEngine' in b.dataset) { d.newEngine = !d.newEngine; if (!d.newEngine) d.loco = existing.loco.id; }
    else if (b.dataset.loco) d.loco = b.dataset.loco;
    else if (b.dataset.add && d.cars.length < MAX_CARS) d.cars.push(b.dataset.add);
    else if (b.dataset.less) d.cars.splice(d.cars.lastIndexOf(b.dataset.less), 1); // (the last one of its kind added)
    else if (b.dataset.stop) {
      const id = +b.dataset.stop;
      if (d.stops.at(-1) !== id && d.stops.length < MAX_STOPS) d.stops.push(id);
    } else if (b.dataset.unstop) {
      d.stops.splice(+b.dataset.unstop, 1);
      d.stops = d.stops.filter((id, k) => k === 0 || id !== d.stops[k - 1]); // the same station left side by side: once
    } else if ('buy' in b.dataset) {
      if (existing) {
        if (refitCost() > 0 && game.cash < refitCost()) return dialogNote(`Not enough cash: this costs ${money(refitCost())}, you have ${money(game.cash)}`, 'warn');
        if (d.newEngine) { const e = replaceEngine(game, existing, d.loco); if (!e.ok) return dialogNote(e.error, 'warn'); }
        const was = existing.name;
        const r = refitTrain(game, existing, { cars: d.cars, stops: d.stops });
        if (!r.ok) return dialogNote(r.error, 'warn');
        renameTrain(game, existing, d.name);
        closeModal(); toast(existing.name === was ? `${was} refitted` : `${was} refitted, now ${existing.name}`);
        return;
      }
      const r = buyTrain(game, d.loco, d.cars, d.stops);
      if (!r.ok) return dialogNote(r.error, 'warn');
      closeModal();
      select({ kind: 'train', id: r.train.id });
      setTool('inspect');
      toast(`${r.train.name} enters service`);
      return;
    } else return;
    draw();
  };
  draw();
}
