// Buy a Train, or refit one: locomotive, and route with the wagons for each stop (route-plan.js).
import { esc, money, fillSheet, dialogNote } from './common.js';
import { buyTrain, refitTrain, replaceEngine, renameTrain, TRAIN_NAME_MAX, CAR_PRICE, availableLocos, MAX_STOPS, callable, engineShopFor, planProblem, openStations, ownedCars, carsNeeded, simplifyPlan, stopNext } from '../game.js';
import { routePlan } from './route-plan.js';
import { pickList, placeList, keepPlaced } from './pick-list.js';
import { locoArt } from '../render/locoart.js';
import { YOU } from '../world.js';

// A new train starts at `first` (a station of yours in focus), if it may call there.
export function openTrainDialog({ game, openModal, closeModal, toast, select, setTool }, existing = null, { first = null } = {}) {
  const LOCOS = game.scenario.locos;
  if (openStations(game).filter(station => callable(game, station)).length < 2) return toast('You need at least two connected stations first', 'warn');
  const locos = availableLocos(game);
  // a refit keeps the engine unless a new one is fitted (which also sheds the old one's wear)
  const firstWagons = ['mail', 'passengers', 'passengers'], start = first != null && game.stations[first]?.owner === YOU && callable(game, game.stations[first]) ? first : null;
  const plan = existing ? existing.route.map(stop => ({ station: stop.station, wagons: stop.wagons && [...stop.wagons] }))
    : start != null ? [{ station: start, wagons: [...firstWagons] }] : [];
  const dialog = { newEngine: false, loco: existing?.loco.id ?? locos.at(-1).id, plan, firstWagons, pick: null, undo: null, name: existing?.name ?? '' };
  // a refit: the stop the train heads for (the stop itself, so it is followed as stops move), and whether you chose it
  const k0 = existing ? stopNext(existing) : null;
  dialog.next = k0 != null ? plan[k0] ?? null : null; dialog.nextChosen = false;
  const sheet = openModal('', 'buy', { help: existing ? 'trains/refitting' : 'trains/buying' });
  const route = routePlan(game, dialog);
  const draw = () => {
    const loco = LOCOS.find(loco => loco.id === dialog.loco);
    fillSheet(sheet, `<header><h1>${existing ? 'Refit' : 'Buy a Train'}</h1></header>
      ${existing ? `<label class="train-name-field"><span>Name</span><input name="train-name" type="text" maxlength="${TRAIN_NAME_MAX}" value="${esc(dialog.name)}" autocomplete="off" spellcheck="false"></label>
        <p class="retire-row"><button class="btn danger" data-retire="${existing.id}">Retire this train</button></p>` : ''}
      <div class="cols">
        <section class="engine-sec"><h4>Locomotive</h4>
          <div class="engine-line"><button class="engine-pick" data-pick-engine data-opens-list>${esc(loco.name)}<span class="caret">▾</span></button><b class="price">${!existing || dialog.newEngine ? money(loco.price) : ''}</b></div>
          <div class="engine-figs">${figures(loco)}${existing && !dialog.newEngine ? ` · ${age()}` : ''}</div>
          ${dialog.pick?.kind === 'engine' ? engineBox() : ''}</section>
        <section><h4>Route and wagons <small>2–${MAX_STOPS} stops · the wagons it leaves each stop with</small></h4>
          ${route.html(loco, { owned: existing ? ownedCars(existing) : null, heading: dialog.plan.indexOf(dialog.next) })}
          ${existing ? nextLine() : ''}
          ${builtAt()}
        </section>
      </div>
      ${(shown = footer())}`);
  };
  // an engine's figures; the old engine's age; the list of engines (over the dialog, as the station list): those to be
  // had, with pictures; in a refit first "Keep the old engine"
  const figures = loco => `${loco.wheels} · ${loco.mph} mph · pulls ${loco.power} at speed`;
  const age = () => { const years = game.date.year - existing.built; return `${years} year${years === 1 ? '' : 's'} old`; };
  function engineBox() {
    const keep = existing ? `<li><button data-keep-engine class="keep${dialog.newEngine ? '' : ' hl'}"><span class="pic">${locoArt(existing.loco)}</span><span><span class="name">Keep the old engine</span><small>${esc(existing.loco.name)}, ${age()}</small></span></button></li>` : '';
    const item = loco => `<li><button data-loco="${loco.id}" class="${(!existing || dialog.newEngine) && loco.id === dialog.loco ? 'hl' : ''}"><span class="pic">${locoArt(loco)}</span><span><span class="name">${esc(loco.name)}</span><small>${figures(loco)}</small></span><b class="eprice">${money(loco.price)}</b></button></li>`;
    return pickList({ cls: 'engines-pop', opener: '[data-pick-engine]', under: '.engine-figs', title: existing ? 'Fit a new engine' : 'Locomotive',
      body: `<div class="choices"><ul>${keep}${locos.map(item).join('')}</ul></div>` });
  }
  // a refit: where the train heads next ("Heading for Birch ▾", under the route), and the list of its stops to send it to instead
  function nextLine() {
    const k = dialog.plan.indexOf(dialog.next), label = k >= 0 ? esc(game.stations[dialog.next.station].name) : 'the nearest stop';
    const item = (stop, j) => `<li><button data-next-choice="${j}" class="${j === k ? 'hl' : ''}"><span class="stop-no">${j + 1}</span> ${esc(game.stations[stop.station].name)}</button></li>`;
    return `<div class="next-line">Heading for <button class="next-pick" data-pick-next data-opens-list>${label}<span class="caret">▾</span></button></div>
      ${dialog.pick?.kind === 'next' ? pickList({ cls: 'next-pop', opener: '[data-pick-next]', title: 'Head for', body: `<div class="choices"><ul>${dialog.plan.map(item).join('')}</ul></div>` }) : ''}`;
  }
  // the price, and the button (or why not): redrawn by itself when the cash changes
  const footer = () => {
    const loco = LOCOS.find(loco => loco.id === dialog.loco);
    // too little cash: say so, and don't offer the button (a refit that costs nothing is fine, even in the red)
    const cars = carsNeeded(simplifyPlan(dialog.plan)), cost = existing ? refitCost() : loco.price + cars * CAR_PRICE;
    const short = cost > 0 && cost > game.cash;
    const ready = dialog.plan.length >= 2 && !planProblem(game, simplifyPlan(dialog.plan)) && (existing || shopFor()) && !short // (no wagons is fine: an engine alone)
      && (!existing || dialog.name.trim()); // (and a refitted train keeps a name)
    return `<footer><span>${existing ? refitNote() : `Price <b>${money(cost)}</b> <small>engine ${money(loco.price)} + ${cars} car${cars === 1 ? '' : 's'} at ${money(CAR_PRICE)}</small>`}
          ${short ? `<small class="warn-note">Not enough cash: you have ${money(game.cash)}</small>` : ''}</span>
        <span class="footer-btns"><button class="btn ghost" data-close>Close</button><button class="btn" data-buy ${ready ? '' : 'disabled'}>${existing ? 'Apply' : 'Buy train'}</button></span></footer>`;
  };
  let shown = '';
  // typing a name: kept for the next redraw, and Apply offered only with a name
  sheet.addEventListener('input', event => { if (event.target.name === 'train-name') { dialog.name = event.target.value; sheet.live(); } });
  sheet.live = () => {
    const html = footer(), now = sheet.querySelector('footer');
    if (now && html !== shown) { now.outerHTML = html; shown = html; }
    followHeading();
  };
  // a refit: where the train heads, kept up to date as it goes on (unless you chose a stop); not while a list is open
  // or something is dragged (it would go from under you), but as soon as that is done
  function followHeading() {
    if (!existing || dialog.nextChosen || dialog.pick || dialog.dragging) return;
    const k = stopNext(existing), station = k != null ? existing.route[k]?.station : null;
    const next = station == null ? null : dialog.plan[k]?.station === station ? dialog.plan[k] : dialog.plan.find(stop => stop.station === station) ?? null;
    if (next !== dialog.next) { dialog.next = next; redraw(); }
  }
  // only cars beyond those the train owns are paid for
  const added = () => Math.max(0, carsNeeded(simplifyPlan(dialog.plan)) - ownedCars(existing)); // (as it will be saved)
  const refitCost = () => added() * CAR_PRICE + (dialog.newEngine ? LOCOS.find(loco => loco.id === dialog.loco).price : 0);
  function refitNote() {
    const count = added();
    const parts = [dialog.newEngine && `a new ${esc(LOCOS.find(loco => loco.id === dialog.loco).name)}`, count && `${count} new car${count === 1 ? '' : 's'}`].filter(Boolean);
    return parts.length ? `${parts.join(' and ')}: <b>${money(refitCost())}</b>` : 'No new engine or cars: the refit is free';
  }
  // a new train is built at the engine shop nearest its first stop
  function shopFor() { return dialog.plan.length ? engineShopFor(game, game.stations[dialog.plan[0].station]) : null; }
  function builtAt() {
    if (existing || !dialog.plan.length) return '';
    const first = game.stations[dialog.plan[0].station], shop = shopFor();
    if (!shop) return `<p class="built-at warn">No engine shop is connected to ${esc(first.name)}: build one on its line.</p>`;
    return `<p class="built-at">Built at the engine shop in <b>${esc(shop.name)}</b>${shop === first ? '' : `, then runs to ${esc(first.name)}`}.</p>`;
  }
  sheet.onclick = event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) {
      // a tap beside an open list closes it; beside the buttons, the route's (an engine's name, or what was tapped gone)
      if (dialog.pick && !event.target.closest('.pick-pop')) { dialog.pick = null; redraw(); }
      else if (route.tap(event)) redraw();
      return;
    }
    // with a list open, a button behind it only closes the list (the backdrop catches taps; this, keys)
    if (dialog.pick && !button.closest('.pick-pop') && !('opensList' in button.dataset)) { dialog.pick = null; redraw(); return; }
    const card = button.closest('.plan-stop')?.dataset.k;
    if ('pickNext' in button.dataset) { dialog.pick = dialog.pick?.kind === 'next' ? null : { kind: 'next' }; dialog.tapped = null; }
    else if (button.dataset.nextChoice != null) { dialog.next = dialog.plan[+button.dataset.nextChoice]; dialog.nextChosen = true; dialog.pick = null; }
    else if ('pickEngine' in button.dataset) { dialog.pick = dialog.pick?.kind === 'engine' ? null : { kind: 'engine' }; dialog.tapped = null; }
    else if ('keepEngine' in button.dataset) { dialog.newEngine = false; dialog.loco = existing.loco.id; dialog.pick = null; }
    else if (button.dataset.loco) { dialog.loco = button.dataset.loco; dialog.newEngine = !!existing; dialog.pick = null; }
    else if (route.click(button)) { /* (drawn again below) */ }
    else if ('buy' in button.dataset) {
      if (existing) {
        if (refitCost() > 0 && game.cash < refitCost()) return dialogNote(`Not enough cash: this costs ${money(refitCost())}, you have ${money(game.cash)}`, 'warn');
        if (dialog.newEngine) { const engineResult = replaceEngine(game, existing, dialog.loco); if (!engineResult.ok) return dialogNote(engineResult.error, 'warn'); }
        const was = existing.name;
        // (where it heads: only if you chose it; as the route is saved, simplified)
        const k = dialog.nextChosen ? simplifyPlan(dialog.plan).indexOf(dialog.next) : -1;
        const result = refitTrain(game, existing, { route: dialog.plan, next: k >= 0 ? k : null });
        if (!result.ok) return dialogNote(result.error, 'warn');
        renameTrain(game, existing, dialog.name);
        closeModal(); toast(existing.name === was ? `${was} refitted` : `${was} refitted, now ${existing.name}`);
        return;
      }
      const result = buyTrain(game, dialog.loco, null, dialog.plan);
      if (!result.ok) return dialogNote(result.error, 'warn');
      closeModal();
      select({ kind: 'train', id: result.train.id });
      setTool('inspect');
      toast(`${result.train.name} enters service`);
      return;
    } else return;
    redraw(card);
    focusSearch();
  };
  // Drawn again after each change, without moving what is on the screen: the dialog stays scrolled where it was, and
  // the stop just changed stays where it was on the screen (a list closing above it, a wagon taken off).
  function redraw(k) {
    const modal = sheet.closest('#modal'), at = modal?.scrollTop, card = () => (k != null ? sheet.querySelector(`.plan-stop[data-k="${k}"]`) : null);
    const was = card()?.getBoundingClientRect().top;
    draw();
    if (modal) {
      modal.scrollTop = at;
      const now = card()?.getBoundingClientRect().top;
      if (was != null && now != null) modal.scrollTop += now - was;
    }
    placeList(sheet);
  }
  keepPlaced(sheet, () => dialog.pick);
  // typing in a list's search field; Escape closes the list (not the dialog); a stop or a wagon dragged
  sheet.addEventListener('input', event => route.input(event));
  sheet.addEventListener('keydown', event => { if (route.key(event)) redraw(); });
  sheet.addEventListener('pointerdown', event => route.drag(event, () => redraw()));
  // (a wagon held and dragged by touch: the dialog doesn't scroll meanwhile, nor does a long press bring up a menu)
  sheet.addEventListener('touchmove', event => { if (dialog.dragging) event.preventDefault(); }, { passive: false });
  sheet.addEventListener('contextmenu', event => { if (event.target.closest('.train')) event.preventDefault(); });
  // a wagon's (or the engine's) name while the mouse is over it
  sheet.addEventListener('pointerover', route.hover);
  sheet.addEventListener('pointerout', route.unhover);
  dialog.redraw = () => { if (sheet.isConnected) redraw(); };
  // the station box's search field, ready to type in (with a keyboard: on a touch screen it would bring up the keys)
  function focusSearch() {
    if (matchMedia('(pointer: fine)').matches) sheet.querySelector('.pick-pop input[name="find-station"]')?.focus();
  }
  draw();
}
