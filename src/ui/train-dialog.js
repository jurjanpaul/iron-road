// Buy a Train, or refit one: locomotive, consist and route.
import { esc, hex, money, byName, fillSheet, dialogNote } from './common.js';
import { buyTrain, refitTrain, replaceEngine, CAR_PRICE, availableLocos, MAX_CARS, MAX_STOPS, trainSpeed, callable, engineShopFor } from '../game.js';
import { CARGO, CARGO_TYPES } from '../economy.js';
import { T } from '../world.js';
import { locoArt } from '../render/locoart.js';

export function openTrainDialog({ game, openModal, closeModal, toast, select, setTool }, existing = null) {
  const LOCOS = game.scenario.locos;
  if (game.stations.filter(s => callable(game, s)).length < 2) return toast('You need at least two connected stations first', 'warn');
  const locos = availableLocos(game);
  // a refit keeps the engine unless a new one is fitted (which also sheds the old one's wear)
  const d = { newEngine: false, loco: existing?.loco.id ?? locos.at(-1).id, cars: existing ? [...existing.cars] : ['mail', 'passengers', 'passengers'], stops: existing ? [...existing.stops] : [] };
  const sheet = openModal('', 'buy');
  // a station the train may call at: numbered when chosen, in calling order
  const stopButton = s => {
    const n = d.stops.indexOf(s.id);
    return `<button class="stop ${n >= 0 ? 'on' : ''}" data-stop="${s.id}"><i>${n >= 0 ? n + 1 : ''}</i>${esc(s.name)}${s.owner !== 0 ? ' <small>· rate war</small>' : ''}</button>`;
  };
  const draw = () => {
    const loco = LOCOS.find(l => l.id === d.loco);
    // too little cash: say so, and don't offer the button
    const short = (existing ? refitCost() : loco.price + d.cars.length * CAR_PRICE) > game.cash;
    const ready = d.stops.length >= 2 && d.cars.length && (existing || shopFor()) && !short;
    const speed = Math.round(trainSpeed({ loco, cars: d.cars }, T.CLEAR) * 25);
    fillSheet(sheet, `<header><h1>${existing ? `Refit ${esc(existing.name)}` : 'Buy a Train'}</h1></header>
      <div class="cols">
        <section><h4>Locomotive${existing ? ` <small>${esc(existing.loco.name)}, ${game.date.year - existing.built} years old</small>` : ''}</h4>
          ${existing ? `<button class="chip new-engine ${d.newEngine ? 'on' : ''}" data-new-engine>${d.newEngine ? 'Keep the old engine' : 'Fit a new engine'}</button>` : ''}
          <div class="locos">${(existing && !d.newEngine ? [existing.loco] : locos).map(l => `<button class="loco-card ${l.id === d.loco ? 'on' : ''}" data-loco="${l.id}">
            <i class="art">${locoArt(l)}</i><b>${l.name}</b><small>${l.wheels} · ${l.mph} mph · pulls ${l.power} at speed</small><span>${money(l.price)}</span></button>`).join('')}</div></section>
        <section><h4>Consist <small>${d.cars.length}/${MAX_CARS} cars · ${speed} mph on the level</small></h4>
          <div class="consist big"><span class="loco"></span>${d.cars.map((c, k) => `<button class="car" data-del="${k}" title="Remove ${CARGO[c].name} car" style="--c:${hex(CARGO[c].color)}"></button>`).join('')}</div>
          <div class="add">${CARGO_TYPES.map(c => `<button class="chip add-car" data-add="${c}" style="--c:${hex(CARGO[c].color)}">+ ${CARGO[c].name}</button>`).join('')}</div>
          <h4>Route <small>pick 2–${MAX_STOPS} stops in order</small></h4>
          <div class="stops">${game.stations.filter(s => callable(game, s)).sort(byName).map(stopButton).join('')}</div>
          ${builtAt()}
        </section>
      </div>
      <footer><span>${existing ? refitNote() : `Price <b>${money(loco.price + d.cars.length * CAR_PRICE)}</b> <small>engine ${money(loco.price)} + ${d.cars.length} car${d.cars.length === 1 ? '' : 's'} at ${money(CAR_PRICE)}</small>`}
          ${short ? `<small class="warn-note">Not enough cash: you have ${money(game.cash)}</small>` : ''}</span>
        <span class="footer-btns"><button class="btn ghost" data-close>Close</button><button class="btn" data-buy ${ready ? '' : 'disabled'}>${existing ? 'Apply' : 'Buy train'}</button></span></footer>`);
  };
  // only cars added are paid for
  const refitCost = () => Math.max(0, d.cars.length - existing.cars.length) * CAR_PRICE + (d.newEngine ? LOCOS.find(l => l.id === d.loco).price : 0);
  function refitNote() {
    const added = Math.max(0, d.cars.length - existing.cars.length);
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
    else if (b.dataset.del) d.cars.splice(+b.dataset.del, 1);
    else if (b.dataset.stop) {
      const id = +b.dataset.stop, n = d.stops.indexOf(id);
      if (n >= 0) d.stops.splice(n, 1); else if (d.stops.length < MAX_STOPS) d.stops.push(id);
    } else if ('buy' in b.dataset) {
      if (existing) {
        if (game.cash < refitCost()) return dialogNote(`Not enough cash: this costs ${money(refitCost())}, you have ${money(game.cash)}`, 'warn');
        if (d.newEngine) { const e = replaceEngine(game, existing, d.loco); if (!e.ok) return dialogNote(e.error, 'warn'); }
        const r = refitTrain(game, existing, { cars: d.cars, stops: d.stops });
        if (!r.ok) return dialogNote(r.error, 'warn');
        closeModal(); toast(`${existing.name} refitted`);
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
