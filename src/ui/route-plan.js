// The route-and-wagons control (in the train dialog): one card per stop, in calling order. A card: its grip (drag it
// to move the stop), its number and its station box (the stations to choose from, with a search field; removing the
// stop at the top); under that, the wagons the train leaves the stop with, as a train heading right across the card
// with a × under each wagon; then "Add wagon" (a list with pictures) and the speed with those wagons. Or, at any stop
// but the first, "Same wagons as it came". The lists open over the dialog (on a phone, as a panel from the bottom of
// the screen), so opening and closing them never changes its length. Works on `d.plan` ([{ station, wagons }]: wagons null for "Same wagons"); the
// open box is `d.pick` ({ kind: 'station' | 'wagon', k }), a stop just removed `d.undo`.
// click() takes the control's buttons and says if it took one; drag() starts a drag at a grip.
import { esc, byName } from './common.js';
import { MAX_STOPS, MAX_CARS, callable, planProblem, openStations, trainSpeed, leavesWith } from '../game.js';
import { routeCargo } from '../trains.js';
import { CARGO, economyOf } from '../economy.js';
import { T, YOU } from '../world.js';
import { carArt, locoBackArt, cropArt } from '../render/carart.js';
import { homeScreenCutHere } from './home-screen.js';

// The pictures: the band where wagons are drawn (an engine's chimney rises above it); in a row at most ROW_H pixels
// high (smaller when the row is narrow), in the picker PICK_H.
const BAND = [22, 76], ROW_H = 48, PICK_H = 30, K = ROW_H / (BAND[1] - BAND[0]);
// at the top and foot of an open list, while some of it is out of sight that way: how many more (tap: on that way)
const MORE = '<div class="more-cue up" hidden><button data-more>▴ <b></b> more</button></div><div class="more-cue down" hidden><button data-more>▾ <b></b> more</button></div>';
const WAGON_ICON = '<svg class="icon" viewBox="0 0 24 16" width="22" height="15" aria-hidden="true"><rect x="2" y="3" width="20" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="7" cy="13" r="2" fill="currentColor"/><circle cx="17" cy="13" r="2" fill="currentColor"/></svg>';
const art = c => cropArt(carArt(c, false), ...BAND);
const pickPicture = c => { const a = cropArt(carArt(c, true), ...BAND); return a.replace('<svg ', `<svg width="${Math.round((a.w * PICK_H) / (BAND[1] - BAND[0]))}" height="${PICK_H}" `); };
const part = (a, inner, cls) => `<span class="${cls}" style="flex: ${a.w} 1 0; max-width: ${(a.w * K).toFixed(1)}px">${inner}</span>`;
export const longestSet = plan => Math.max(0, ...plan.map(s => s.wagons?.length ?? 0));

export function routePlan(game, d) {
  const name = id => esc(game.stations[id].name);
  const stops = () => d.plan.map(s => s.station);
  // the train as it leaves stop k: heading right, the last wagon added on the left; × under each of the stop's own
  function train(k, loco) {
    const own = d.plan[k].wagons, cars = own ?? leavesWith(d.plan, k);
    const parts = cars.map((c, i) => [c, i]).reverse().map(([c, i]) => {
      const a = art(c), label = CARGO[c].name.toLowerCase();
      return part(a, `${a}${own ? `<button class="wagon-x" data-off="${k}:${i}" title="Take off this ${label} wagon" aria-label="Take off this ${label} wagon">×</button>` : ''}`, 'w');
    });
    const e = cropArt(locoBackArt(loco), ...BAND);
    return `<div class="train">${parts.join('')}${part(e, e, 'engine')}</div>`;
  }
  const speed = (cars, loco) => Math.round(trainSpeed({ loco, wagons: cars }, T.CLEAR) * 25);
  function wagonsRow(k, loco) {
    const own = d.plan[k].wagons;
    if (!own) return `<div class="plan-wagons same">${train(k, loco)}<div class="plan-actions"><span class="same-label">Same wagons as it came</span><button class="change-here" data-change="${k}">Change here</button></div></div>`;
    return `<div class="plan-wagons">${own.length ? train(k, loco) : '<p class="alone">No wagons: the engine runs on its own</p>'}
      <div class="plan-actions"><button class="add-wagon" data-pick-wagon="${k}">+ ${WAGON_ICON} Add wagon</button><span class="speed">${speed(own, loco)} mph</span></div></div>
      ${d.pick?.kind === 'wagon' && d.pick.k === k ? wagonBox(k) : ''}`;
  }
  function row(s, k, loco) {
    const open = d.pick && d.pick.k === k;
    return `<li class="plan-stop${open ? ' open' : ''}" data-k="${k}" data-station="${s.station}" data-wagons="${s.wagons ? s.wagons.join(',') : 'same'}">
      <div class="plan-head"><span class="grip" data-grip="${k}" title="Drag to move this stop" aria-label="Drag to move this stop">⠿</span><i class="num">${k + 1}</i>
        <button class="station-pick" data-pick-station="${k}">${name(s.station)}<span class="caret">▾</span></button></div>
      ${open && d.pick.kind === 'station' ? stationBox(k) : ''}
      ${wagonsRow(k, loco)}</li>`;
  }
  // the stations to choose from for stop k (k = the number of stops: a new one), A to Z; each says where it already
  // is on the route; not the station of a stop next to it (the last stop's next is the first)
  function stationBox(k) {
    const ids = stops(), n = ids.length + (k === ids.length ? 1 : 0);
    const neighbours = n < 2 ? [] : [ids[(k - 1 + n) % n], k + 1 < n ? ids[k + 1] : ids[0]];
    const choice = s => {
      const at = ids.flatMap((id, j) => (id === s.id ? [j + 1] : []));
      const no = s.id !== ids[k] && neighbours.includes(s.id);
      return `<li><button data-station-choice="${s.id}" data-name="${esc(s.name.toLowerCase())}" class="${s.id === ids[k] ? 'hl' : ''}" ${no ? 'disabled' : ''}>${esc(s.name)}${s.owner !== YOU ? ' <small>rate war</small>' : ''}${at.length ? `<span class="tag">stop ${at.join(', ')}</span>` : ''}</button></li>`;
    };
    const all = openStations(game).filter(s => callable(game, s)).sort(byName);
    return `<div class="pick-backdrop"></div><div class="pick-pop stations-pop" data-for="${k < ids.length ? `[data-pick-station='${k}']` : '[data-add-stop]'}">
      <div class="pick-title">${k < ids.length ? `Stop ${k + 1}: a station` : `Stop ${k + 1}: add a station`}<button class="pick-x" data-pick-close aria-label="Close">×</button></div>
      ${k < ids.length ? `<button class="remove-stop" data-unstop="${k}">× Remove stop ${k + 1}</button>` : ''}
      <input name="find-station" type="search" placeholder="Find a station…" autocomplete="off" spellcheck="false">
      <ul class="choices">${all.map(choice).join('')}<li class="list-end" data-of="station"></li></ul>${MORE}</div>`;
  }
  // the kinds of wagon, with pictures: those that suit the route first, saying where they load and unload; then the
  // others, saying why not. At any stop but the first, "Same wagons" at the top.
  function wagonBox(k) {
    const fit = routeCargo(game, stops()), ids = [...new Set(stops())];
    const why = c => {
      const pairs = fit[c];
      if (pairs) {
        if (ids.length > 1 && pairs.length === ids.length * (ids.length - 1)) return 'every stop';
        return `${name(pairs[0].from)} → ${name(pairs[0].to)}${pairs.length > 1 ? ` and ${pairs.length - 1} more` : ''}`;
      }
      if (ids.length < 2) return '';
      const at = ids.find(id => game.stations[id].supply[c] > 0);
      return at !== undefined ? `loaded at ${name(at)}, but no stop on the route takes it` : 'not loaded anywhere on this route';
    };
    const full = d.plan[k].wagons.length >= MAX_CARS;
    const kinds = economyOf(game.world).cars.slice().sort((a, b) => CARGO[a].name.localeCompare(CARGO[b].name));
    const item = c => `<li class="${fit[c] ? '' : 'off'}"><button data-wagon-choice="${c}" ${full ? 'disabled' : ''}><span class="pic">${pickPicture(c)}</span><span>${CARGO[c].name}${why(c) ? `<small>${why(c)}</small>` : ''}</span></button></li>`;
    const on = kinds.filter(c => fit[c]), off = kinds.filter(c => !fit[c]);
    return `<div class="pick-backdrop"></div><div class="pick-pop wagons-pop" data-for="[data-pick-wagon='${k}']">
      <div class="pick-title">Stop ${k + 1}, ${name(d.plan[k].station)}: add a wagon<button class="pick-x" data-pick-close aria-label="Close">×</button></div>
      <div class="choices">${k > 0 ? `<button class="same-choice" data-same="${k}">Same wagons as it came</button>` : ''}
      ${full ? `<p class="full">A train pulls at most ${MAX_CARS} wagons</p>` : ''}
      ${on.length ? `<div class="group">Suit this route</div><ul>${on.map(item).join('')}</ul>` : ''}
      ${off.length ? `<div class="group">${on.length ? 'Others' : 'Wagons'}</div><ul>${off.map(item).join('')}</ul>` : ''}
      <p class="list-end" data-of="kind of wagon">${kinds.length} kind${kinds.length === 1 ? '' : 's'} of wagon</p></div>${MORE}</div>`;
  }
  function html(loco, { owned = null } = {}) {
    const n = d.plan.length, problem = n >= 2 && planProblem(game, d.plan);
    const after = problem ? `<p class="route-note warn-note">${esc(problem)}</p>`
      : n >= 2 ? `<p class="route-back muted">then back to ${name(d.plan[0].station)}</p>`
      : `<p class="muted">${n ? 'Add the next stop.' : 'Add the stations in the order the train should call; a station may come more than once.'}</p>`;
    const most = longestSet(d.plan), more = owned == null ? 0 : Math.max(0, most - owned), many = k => `<b>${k} wagon${k === 1 ? '' : 's'}</b>`;
    // what the train owns (new: will own): as many wagons as its longest set; a refit buys only those it lacks
    const summary = !n ? '' : owned == null ? `<p class="summary">The train needs ${many(most)}: its longest set</p>`
      : `<p class="summary">The train owns ${many(owned)}${more ? ` · its longest set needs ${more} more` : ''}</p>`;
    return `<div class="plan"><ol class="plan-list">${d.plan.map((s, k) => row(s, k, loco)).join('')}</ol>
      ${n < MAX_STOPS ? `<div class="add-stop-row"><button class="add-stop" data-add-stop>+ Add a stop</button>${d.pick?.kind === 'station' && d.pick.k === n ? stationBox(n) : ''}</div>` : ''}
      ${after}${summary}
      ${d.undo ? `<div class="undo-toast">${esc(d.undo.text)} <button data-undo>Undo</button></div>` : ''}</div>`;
  }

  // After an edit: the first stop always names its wagons: those it left with before, wherever it was.
  function keepFirst(was) {
    const first = d.plan[0];
    if (first && !first.wagons) first.wagons = [...leavesWith(was, was.indexOf(first))];
  }
  const copy = plan => plan.map(s => ({ station: s.station, wagons: s.wagons && [...s.wagons] }));
  function click(b) {
    const ds = b.dataset;
    if ('pickClose' in ds) d.pick = null;
    else if (ds.pickStation != null || 'addStop' in ds) {
      const k = 'addStop' in ds ? d.plan.length : +ds.pickStation;
      d.pick = d.pick?.kind === 'station' && d.pick.k === k ? null : { kind: 'station', k };
    } else if (ds.pickWagon != null) {
      const k = +ds.pickWagon;
      d.pick = d.pick?.kind === 'wagon' && d.pick.k === k ? null : { kind: 'wagon', k };
    } else if (ds.stationChoice != null) {
      const k = d.pick.k, id = +ds.stationChoice;
      if (k === d.plan.length) d.plan.push({ station: id, wagons: k === 0 ? [...(d.firstWagons ?? [])] : null });
      else d.plan[k].station = id;
      d.pick = null;
    } else if (ds.unstop != null) {
      const k = +ds.unstop, was = d.plan;
      d.undo = { plan: copy(was), text: `Stop ${k + 1}, ${game.stations[was[k].station].name}, removed` };
      d.plan = was.filter((s, j) => j !== k);
      keepFirst(was);
      d.pick = null;
      clearTimeout(d.undoTimer);
      d.undoTimer = setTimeout(() => { d.undo = null; d.redraw?.(); }, 8000);
      return true;
    } else if ('undo' in ds) {
      if (d.undo) d.plan = d.undo.plan;
      d.undo = null; clearTimeout(d.undoTimer);
    } else if (ds.wagonChoice != null) {
      const set = d.plan[d.pick.k].wagons;
      if (set.length < MAX_CARS) set.push(ds.wagonChoice);
      d.pick = null;
    } else if (ds.same != null) {
      d.plan[+ds.same].wagons = null; d.pick = null;
    } else if (ds.change != null) {
      const k = +ds.change;
      d.plan[k].wagons = [...leavesWith(d.plan, k)];
    } else if (ds.off != null) {
      const [k, i] = ds.off.split(':').map(Number);
      d.plan[k].wagons.splice(i, 1);
    } else return false;
    if (!d.pick) d.undo = null; // (an edit: Undo would undo it too)
    return true;
  }
  // The search field narrows the list of stations as you type; Enter takes the first left.
  function input(e) {
    if (e.target.name !== 'find-station') return false;
    const q = e.target.value.trim().toLowerCase();
    for (const bt of e.target.closest('.pick-pop').querySelectorAll('[data-station-choice]')) bt.parentElement.hidden = q && !bt.dataset.name.includes(q);
    showMore(e.target.closest('.pick-pop'));
    return true;
  }
  function key(e) {
    if (e.key === 'Escape' && d.pick) { d.pick = null; e.stopPropagation(); return true; }
    if (e.key === 'Enter' && e.target.name === 'find-station') {
      const first = [...e.target.closest('.pick-pop').querySelectorAll('[data-station-choice]:not(:disabled)')].find(bt => !bt.parentElement.hidden);
      first?.click();
      return false;
    }
    return false;
  }

  // Dragging a stop by its grip (mouse, pen or touch): the row follows the pointer, the others make room, a dashed
  // slot shows where it lands; let go, and the stop is there. Near the top or bottom of a scrolling dialog, it scrolls.
  function drag(e, redraw) {
    const gripEl = e.target.closest('[data-grip]');
    if (!gripEl) return false;
    e.preventDefault();
    const list = gripEl.closest('.plan-list'), rows = [...list.children], from = +gripEl.dataset.grip, el = rows[from];
    const scroller = scrollParent(list), sy = () => scroller?.scrollTop ?? 0;
    const tops = rows.map(r => r.getBoundingClientRect().top + sy()), hs = rows.map(r => r.offsetHeight);
    const gap = rows.length > 1 ? tops[1] - tops[0] - hs[0] : 6, step = hs[from] + gap, y0 = e.clientY + sy();
    const listTop = list.getBoundingClientRect().top + sy();
    let to = from, moved = false;
    const ghost = document.createElement('li');
    ghost.className = 'plan-ghost'; ghost.style.height = `${hs[from]}px`;
    gripEl.setPointerCapture?.(e.pointerId);
    const move = ev => {
      const y = ev.clientY + sy(), dy = y - y0;
      if (!moved && Math.abs(dy) < 4) return;
      if (!moved) { moved = true; el.classList.add('dragging'); list.append(ghost); }
      el.style.transform = `translateY(${dy}px)`;
      const mid = tops[from] + hs[from] / 2 + dy;
      to = rows.reduce((n, r, j) => n + (j !== from && tops[j] + hs[j] / 2 < mid ? 1 : 0), 0);
      rows.forEach((r, j) => { if (j !== from) r.style.transform = j > from && j <= to ? `translateY(${-step}px)` : j < from && j >= to ? `translateY(${step}px)` : ''; });
      const slot = to > from ? tops[to] + hs[to] - hs[from] : tops[to];
      ghost.style.top = `${slot - listTop}px`;
      if (scroller) {
        const r = scroller.getBoundingClientRect();
        if (ev.clientY < r.top + 40) scroller.scrollTop -= 10; else if (ev.clientY > r.bottom - 40) scroller.scrollTop += 10;
      }
    };
    const up = () => {
      gripEl.removeEventListener('pointermove', move); gripEl.removeEventListener('pointerup', up); gripEl.removeEventListener('pointercancel', up);
      if (!moved) return;
      if (to !== from) {
        const was = d.plan, plan = [...was];
        plan.splice(to, 0, ...plan.splice(from, 1));
        d.plan = plan; keepFirst(was); d.undo = null;
      }
      d.pick = null;
      redraw();
    };
    gripEl.addEventListener('pointermove', move); gripEl.addEventListener('pointerup', up); gripEl.addEventListener('pointercancel', up);
    return true;
  }
  return { html, click, input, key, drag, place };
}

// The open list, over the dialog: on a phone (narrow), a card a little above the bottom of what the screen shows (the
// page may reach further down: in an app that frames it), so its own bottom edge is in sight, at most 72% of it high; wider, a box under the button it belongs to,
// or over it when there is more room above; kept beside it as the dialog scrolls.
const GAP = 12; // (px between a phone's list card and the bottom of the screen)
export function place(root) {
  const pop = root.querySelector('.pick-pop');
  if (!pop) return;
  try { placeList(pop, root); } finally { showMore(pop); }
}
function placeList(pop, root) {
  if (matchMedia('(max-width: 600px)').matches) {
    const vv = window.visualViewport, below = vv ? innerHeight - vv.height - vv.offsetTop : 0;
    const hidden = Math.max(0, Math.round(below), homeScreenCutHere());
    pop.style.left = pop.style.top = '';
    pop.style.bottom = `calc(${hidden + GAP}px + env(safe-area-inset-bottom))`;
    pop.style.maxHeight = `${Math.round((innerHeight - hidden - GAP) * 0.72)}px`;
    return;
  }
  pop.style.bottom = pop.style.maxHeight = '';
  const a = root.querySelector(pop.dataset.for)?.getBoundingClientRect();
  if (!a) return;
  const w = pop.offsetWidth, below = innerHeight - a.bottom, above = a.top;
  // (no room for all of it on either side: as much as fits on the roomier side, the rest scrolls)
  if (pop.offsetHeight > Math.max(below, above) - 12) pop.style.maxHeight = `${Math.max(below, above) - 12}px`;
  const h = pop.offsetHeight;
  const top = below >= h + 8 || below >= above ? a.bottom + 4 : a.top - h - 4;
  pop.style.left = `${Math.max(8, Math.min(a.left, innerWidth - w - 8))}px`;
  pop.style.top = `${Math.max(8, top)}px`;
}

function scrollParent(el) {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return null;
}

// An open list says what is out of sight: "▴ n more" at its top while some of its choices are above what shows,
// "▾ n more" at its foot while some are below (a tap scrolls that way); at the end, a line says how many stations there
// are (those found, when searching).
function showMore(pop) {
  const list = pop.querySelector('.choices'), up = pop.querySelector('.more-cue.up'), down = pop.querySelector('.more-cue.down');
  if (!list || !up || !down) return;
  const items = () => [...list.querySelectorAll('li:not([hidden]) > button')];
  const end = list.querySelector('.list-end[data-of="station"]');
  const update = () => {
    const l = list.getBoundingClientRect(), p = pop.getBoundingClientRect(), all = items();
    const above = all.filter(b => b.getBoundingClientRect().top < l.top - 1).length, below = all.filter(b => b.getBoundingClientRect().bottom > l.bottom + 1).length;
    up.hidden = above === 0; up.querySelector('b').textContent = above; up.style.top = `${l.top - p.top}px`;
    down.hidden = below === 0; down.querySelector('b').textContent = below; down.style.bottom = `${p.bottom - l.bottom}px`;
    if (end) end.textContent = `${all.length} station${all.length === 1 ? '' : 's'}`;
  };
  list.onscroll = update;
  for (const [cue, way] of [[up, -1], [down, 1]]) cue.querySelector('button').onclick = e => { e.stopPropagation(); list.scrollBy({ top: way * list.clientHeight * 0.8, behavior: 'smooth' }); };
  update();
}
