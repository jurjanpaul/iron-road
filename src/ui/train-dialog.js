// Buy a Train, or refit one: locomotive, and route with the wagons for each stop (route-plan.js).
import { esc, money, fillSheet, dialogNote } from './common.js';
import { buyTrain, refitTrain, replaceEngine, renameTrain, TRAIN_NAME_MAX, CAR_PRICE, availableLocos, MAX_STOPS, callable, engineShopFor, planProblem, openStations, ownedCars } from '../game.js';
import { routePlan, longestSet } from './route-plan.js';
import { locoArt } from '../render/locoart.js';
import { YOU } from '../world.js';

// A new train starts at `first` (a station of yours in focus), if it may call there.
export function openTrainDialog({ game, openModal, closeModal, toast, select, setTool }, existing = null, { first = null } = {}) {
  const LOCOS = game.scenario.locos;
  if (openStations(game).filter(s => callable(game, s)).length < 2) return toast('You need at least two connected stations first', 'warn');
  const locos = availableLocos(game);
  // a refit keeps the engine unless a new one is fitted (which also sheds the old one's wear)
  const firstWagons = ['mail', 'passengers', 'passengers'], start = first != null && game.stations[first]?.owner === YOU && callable(game, game.stations[first]) ? first : null;
  const plan = existing ? existing.route.map(s => ({ station: s.station, wagons: s.wagons && [...s.wagons] }))
    : start != null ? [{ station: start, wagons: [...firstWagons] }] : [];
  const d = { newEngine: false, loco: existing?.loco.id ?? locos.at(-1).id, plan, firstWagons, pick: null, undo: null, name: existing?.name ?? '' };
  const sheet = openModal('', 'buy', { help: existing ? 'trains/refitting' : 'trains/buying' });
  const route = routePlan(game, d);
  const draw = () => {
    const loco = LOCOS.find(l => l.id === d.loco);
    fillSheet(sheet, `<header><h1>${existing ? 'Refit' : 'Buy a Train'}</h1></header>
      ${existing ? `<label class="train-name-field"><span>Name</span><input name="train-name" type="text" maxlength="${TRAIN_NAME_MAX}" value="${esc(d.name)}" autocomplete="off" spellcheck="false"></label>
        <p class="retire-row"><button class="btn danger" data-retire="${existing.id}">Retire this train</button></p>` : ''}
      <div class="cols">
        <section class="engine-sec"><h4>Locomotive</h4>
          <div class="engine-line"><button class="engine-pick" data-pick-engine>${esc(loco.name)}<span class="caret">▾</span></button><b class="price">${!existing || d.newEngine ? money(loco.price) : ''}</b></div>
          <div class="engine-figs">${figures(loco)}${existing && !d.newEngine ? ` · ${age()}` : ''}</div>
          ${d.pick?.kind === 'engine' ? engineBox() : ''}</section>
        <section><h4>Route and wagons <small>2–${MAX_STOPS} stops · the wagons it leaves each stop with</small></h4>
          ${route.html(loco, { owned: existing ? ownedCars(existing) : null })}
          ${builtAt()}
        </section>
      </div>
      ${(shown = footer())}`);
  };
  // an engine's figures; the old engine's age; the list of engines (over the dialog, as the station list): those to be
  // had, with pictures; in a refit first "Keep the old engine"
  const figures = l => `${l.wheels} · ${l.mph} mph · pulls ${l.power} at speed`;
  const age = () => { const n = game.date.year - existing.built; return `${n} year${n === 1 ? '' : 's'} old`; };
  function engineBox() {
    const keep = existing ? `<li><button data-keep-engine class="keep${d.newEngine ? '' : ' hl'}"><span class="pic">${locoArt(existing.loco)}</span><span><span class="name">Keep the old engine</span><small>${esc(existing.loco.name)}, ${age()}</small></span></button></li>` : '';
    const item = l => `<li><button data-loco="${l.id}" class="${(!existing || d.newEngine) && l.id === d.loco ? 'hl' : ''}"><span class="pic">${locoArt(l)}</span><span><span class="name">${esc(l.name)}</span><small>${figures(l)}</small></span><b class="eprice">${money(l.price)}</b></button></li>`;
    return `<div class="pick-backdrop"></div><div class="pick-pop engines-pop" data-for="[data-pick-engine]" data-under=".engine-figs">
      <div class="pick-title">${existing ? 'Fit a new engine' : 'Locomotive'}<button class="pick-x" data-pick-close aria-label="Close">×</button></div>
      <div class="choices"><ul>${keep}${locos.map(item).join('')}</ul></div><div class="shade up" hidden></div><div class="shade down" hidden></div></div>`;
  }
  // the price, and the button (or why not): redrawn by itself when the cash changes
  const footer = () => {
    const loco = LOCOS.find(l => l.id === d.loco);
    // too little cash: say so, and don't offer the button (a refit that costs nothing is fine, even in the red)
    const cars = longestSet(d.plan), cost = existing ? refitCost() : loco.price + cars * CAR_PRICE;
    const short = cost > 0 && cost > game.cash;
    const ready = d.plan.length >= 2 && !planProblem(game, d.plan) && (existing || shopFor()) && !short // (no wagons is fine: an engine alone)
      && (!existing || d.name.trim()); // (and a refitted train keeps a name)
    return `<footer><span>${existing ? refitNote() : `Price <b>${money(cost)}</b> <small>engine ${money(loco.price)} + ${cars} car${cars === 1 ? '' : 's'} at ${money(CAR_PRICE)}</small>`}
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
  // only cars beyond the most the train owns are paid for
  const added = () => Math.max(0, longestSet(d.plan) - ownedCars(existing));
  const refitCost = () => added() * CAR_PRICE + (d.newEngine ? LOCOS.find(l => l.id === d.loco).price : 0);
  function refitNote() {
    const n = added();
    const parts = [d.newEngine && `a new ${esc(LOCOS.find(l => l.id === d.loco).name)}`, n && `${n} new car${n === 1 ? '' : 's'}`].filter(Boolean);
    return parts.length ? `${parts.join(' and ')}: <b>${money(refitCost())}</b>` : 'No new engine or cars: the refit is free';
  }
  // a new train is built at the engine shop nearest its first stop
  function shopFor() { return d.plan.length ? engineShopFor(game, game.stations[d.plan[0].station]) : null; }
  function builtAt() {
    if (existing || !d.plan.length) return '';
    const first = game.stations[d.plan[0].station], shop = shopFor();
    if (!shop) return `<p class="built-at warn">No engine shop is connected to ${esc(first.name)}: build one on its line.</p>`;
    return `<p class="built-at">Built at the engine shop in <b>${esc(shop.name)}</b>${shop === first ? '' : `, then runs to ${esc(first.name)}`}.</p>`;
  }
  sheet.onclick = e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) {
      // a tap beside an open box closes it; a tap beside a wagon showing its name hides that
      if (d.pick && !e.target.closest('.pick-pop')) { d.pick = null; redraw(); }
      else if (e.target.closest('.plan-wagons .train .engine')) { // (the engine tapped: its name and speed; again, gone)
        const k = +e.target.closest('.plan-stop').dataset.k;
        d.tapped = d.tapped?.k === k && d.tapped.i === 'engine' ? null : { k, i: 'engine' };
        route.hideName(); redraw();
      } else if (d.tapped && !e.target.closest('.train .w')) { d.tapped = null; redraw(); }
      return;
    }
    // with a list open, a button behind it only closes the list (the backdrop catches taps; this, keys)
    if (d.pick && !b.closest('.pick-pop') && !b.matches('[data-pick-station], [data-pick-wagon], [data-add-stop], [data-pick-engine]')) { d.pick = null; redraw(); return; }
    const card = b.closest('.plan-stop')?.dataset.k;
    if ('pickEngine' in b.dataset) { d.pick = d.pick?.kind === 'engine' ? null : { kind: 'engine' }; d.tapped = null; }
    else if ('keepEngine' in b.dataset) { d.newEngine = false; d.loco = existing.loco.id; d.pick = null; }
    else if (b.dataset.loco) { d.loco = b.dataset.loco; d.newEngine = !!existing; d.pick = null; }
    else if (route.click(b)) { /* (drawn again below) */ }
    else if ('buy' in b.dataset) {
      if (existing) {
        if (refitCost() > 0 && game.cash < refitCost()) return dialogNote(`Not enough cash: this costs ${money(refitCost())}, you have ${money(game.cash)}`, 'warn');
        if (d.newEngine) { const e = replaceEngine(game, existing, d.loco); if (!e.ok) return dialogNote(e.error, 'warn'); }
        const was = existing.name;
        const r = refitTrain(game, existing, { route: d.plan });
        if (!r.ok) return dialogNote(r.error, 'warn');
        renameTrain(game, existing, d.name);
        closeModal(); toast(existing.name === was ? `${was} refitted` : `${was} refitted, now ${existing.name}`);
        return;
      }
      const r = buyTrain(game, d.loco, null, d.plan);
      if (!r.ok) return dialogNote(r.error, 'warn');
      closeModal();
      select({ kind: 'train', id: r.train.id });
      setTool('inspect');
      toast(`${r.train.name} enters service`);
      return;
    } else return;
    redraw(card);
    focusSearch();
  };
  // Drawn again after each change, without moving what is on the screen: the dialog stays scrolled where it was, and
  // the stop just changed stays where it was on the screen (a list closing above it, a wagon taken off).
  function redraw(k) {
    const m = sheet.closest('#modal'), at = m?.scrollTop, card = () => (k != null ? sheet.querySelector(`.plan-stop[data-k="${k}"]`) : null);
    const was = card()?.getBoundingClientRect().top;
    draw();
    if (m) {
      m.scrollTop = at;
      const now = card()?.getBoundingClientRect().top;
      if (was != null && now != null) m.scrollTop += now - was;
    }
    route.place(sheet);
  }
  // the open list stays beside its button as the dialog scrolls or the window changes
  // (and above the keyboard: on an iPhone it shrinks only what the screen shows, the visual viewport)
  const vv = window.visualViewport;
  const follow = () => {
    if (!sheet.isConnected) { removeEventListener('resize', follow); vv?.removeEventListener('resize', follow); vv?.removeEventListener('scroll', follow); }
    else if (d.pick) route.place(sheet);
  };
  sheet.closest('#modal')?.addEventListener('scroll', follow, { passive: true });
  addEventListener('resize', follow);
  vv?.addEventListener('resize', follow);
  vv?.addEventListener('scroll', follow);
  // typing in a box's search field; Escape closes the box (not the dialog); a stop dragged by its grip
  sheet.addEventListener('input', e => route.input(e));
  sheet.addEventListener('keydown', e => { if (route.key(e)) redraw(); });
  sheet.addEventListener('pointerdown', e => route.drag(e, () => redraw()));
  // (a wagon held and dragged by touch: the dialog doesn't scroll meanwhile, nor does a long press bring up a menu)
  sheet.addEventListener('touchmove', e => { if (d.dragging) e.preventDefault(); }, { passive: false });
  sheet.addEventListener('contextmenu', e => { if (e.target.closest('.train')) e.preventDefault(); });
  // a wagon's name while the mouse is over it
  sheet.addEventListener('pointerover', e => { const w = e.pointerType === 'mouse' && !d.dragging && e.target.closest('.train .w, .train .engine'); if (w) route.showName(w); });
  sheet.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && e.target.closest('.train .w, .train .engine') && !e.relatedTarget?.closest?.('.train .w, .train .engine')) route.hideName(); });
  d.redraw = () => { if (sheet.isConnected) redraw(); };
  // the station box's search field, ready to type in (with a keyboard: on a touch screen it would bring up the keys)
  function focusSearch() {
    if (matchMedia('(pointer: fine)').matches) sheet.querySelector('.pick-pop input[name="find-station"]')?.focus();
  }
  draw();
}
