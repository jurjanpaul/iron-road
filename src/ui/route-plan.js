// The route-and-wagons control (in the train dialog), drawn as a route: a gold line down the left through each stop's
// numbered dot (drag the dot to move the stop); beside it the station's name as large text (tap it: the stations to
// choose from, with a search field; "— no station —" removes the stop; a long one wraps), the stop's × and its handle;
// under it the train
// the stop is left with, heading right, a ghost wagon at its back to add a wagon (a list with pictures). A wagon tapped
// shows its name, with a × that takes it off. At the end of the line Add stop (an open dot), then back to the first
// stop. Every stop has wagons of its own: a new one starts with (a copy of) those of the stop before it. The lists
// open over the dialog (on a phone, as a card near the bottom of the screen), so opening and closing them never
// changes its length. Works on `d.plan` ([{ station, wagons }]); the open list is `d.pick` ({ kind: 'station' |
// 'wagon', k }), a stop just removed `d.undo`, a wagon tapped `d.tapped` ({ k, i }).
// click() takes the control's buttons and says if it took one; drag() starts a drag at a dot or a wagon.
import { esc, byName } from './common.js';
import { MAX_STOPS, MAX_CARS, callable, planProblem, openStations, trainSpeed, carsNeeded, wagonsNeeded } from '../game.js';
import { stopCargo } from '../trains.js';
import { CARGO, economyOf } from '../economy.js';
import { T, YOU } from '../world.js';
import { carArt, locoBackArt, cropArt } from '../render/carart.js';
import { homeScreenCutHere } from './home-screen.js';

// The pictures: the band where wagons are drawn (an engine's chimney rises above it); in a row at most ROW_H pixels
// high (smaller when the row is narrow), in the picker PICK_H.
const BAND = [22, 76], ROW_H = 48, PICK_H = 30, K = ROW_H / (BAND[1] - BAND[0]);
// at the top and foot of an open list: shading, while some of it is out of sight that way
const MORE = '<div class="shade up" hidden></div><div class="shade down" hidden></div>';
// a stop's handle, last on its line (drag it, or the stop's dot, to move the stop): three bars, as reorderable lists
// have them; and the arrow at the end of the line, back to the first stop: down from the line, round and up, in the
// line's gold (drawn: as a character it is an emoji on an iPhone)
const HANDLE = '<svg viewBox="0 0 18 10" width="18" height="10" aria-hidden="true"><path d="M1 1h16M1 5h16M1 9h16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
const BACK = '<svg viewBox="0 0 29 33" width="29" height="33" aria-hidden="true"><path d="M14.5 0V19a6.5 6.5 0 0 0 13 0V7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M22.5 12L27.5 6l5 6" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// The ghost wagon, at the back of a train, to add a wagon: drawn as the wagons are (carart.js: the same rail, roof, body
// with its band, frame with buffers, wheels with their hubs), only in pale gold outline, with a + in its body.
const GW = 64, GL = 'rgba(236,208,138,0.75)', GF = 'rgba(201,162,74,0.08)';
const GHOST = `<svg viewBox="0 ${BAND[0]} ${GW} ${BAND[1] - BAND[0]}" overflow="visible" aria-hidden="true">`
  + `<rect x="0" y="70" width="${GW}" height="2.4" fill="#8b8f93"/><rect x="0" y="72.4" width="${GW}" height="2" fill="#3a3430" opacity="0.6"/>`
  + `<g fill="none" stroke="${GL}" stroke-width="1.3" stroke-linejoin="round">`
  + `<path d="M3 35 Q${GW / 2} 27 ${GW - 3} 35"/>`
  + `<rect x="3" y="35" width="${GW - 6}" height="21" rx="2" fill="${GF}"/><path d="M3 51.5H${GW - 3}" stroke-width="0.9"/>`
  + `<rect x="2" y="57" width="${GW - 4}" height="3" fill="${GF}"/><rect x="-0.5" y="56.6" width="3" height="3.8" rx="1"/><rect x="${GW - 2.5}" y="56.6" width="3" height="3.8" rx="1"/>`
  + `<circle cx="10" cy="64.5" r="5.5" fill="${GF}"/><circle cx="${GW - 10}" cy="64.5" r="5.5" fill="${GF}"/></g>`
  + `<circle cx="10" cy="64.5" r="1.6" fill="${GL}"/><circle cx="${GW - 10}" cy="64.5" r="1.6" fill="${GL}"/>`
  + `<path d="M${GW / 2} 37.5v11M${GW / 2 - 5.5} 43h11" stroke="#ecd08a" stroke-width="2.2" stroke-linecap="round"/></svg>`;
const art = c => cropArt(carArt(c, false), ...BAND);
const pickPicture = c => { const a = cropArt(carArt(c, true), ...BAND); return a.replace('<svg ', `<svg width="${Math.round((a.w * PICK_H) / (BAND[1] - BAND[0]))}" height="${PICK_H}" `); };
const part = (a, inner, cls, attrs = '', tag = 'span') => `<${tag} class="${cls}"${attrs} style="flex: ${a.w} 1 0; max-width: ${(a.w * K).toFixed(1)}px">${inner}</${tag}>`;

export function routePlan(game, d) {
  const name = id => esc(game.stations[id].name);
  const stops = () => d.plan.map(s => s.station);
  // the train as it leaves stop k: heading right, the last wagon added on the left, the ghost wagon behind it (none
  // when the train is full). Every stop's train at the same scale, that of the longest (with its ghost wagon): a
  // shorter one followed by room as long as it falls short. A wagon tapped: its name over it, with a × to take it off.
  const length = (k, loco) => d.plan[k].wagons.reduce((n, c) => n + art(c).w, cropArt(locoBackArt(loco), ...BAND).w + GW);
  function train(k, loco) {
    const own = d.plan[k].wagons, full = own.length >= MAX_CARS;
    const parts = own.map((c, i) => [c, i]).reverse().map(([c, i]) => {
      const a = art(c), name = CARGO[c].name, label = name.toLowerCase(), tapped = d.tapped?.k === k && d.tapped.i === i;
      const tag = tapped ? `<span class="wagon-tag">${esc(name)}<button class="wagon-x" data-off="${k}:${i}" title="Take off this ${label} wagon" aria-label="Take off this ${label} wagon">×</button></span>` : '';
      return part(a, `${a}${tag}`, `w${tapped ? ' tapped' : ''}`, ` data-name="${esc(name)}" data-i="${i}"`);
    });
    const ghost = full ? '' : part({ w: GW }, GHOST, 'ghost-wagon', ` data-pick-wagon="${k}" title="Add a wagon" aria-label="Add a wagon at stop ${k + 1}"`, 'button');
    const e = cropArt(locoBackArt(loco), ...BAND), room = Math.max(...d.plan.map((_, j) => length(j, loco))) - length(k, loco) + (full ? GW : 0);
    // the engine: tapped (or under the mouse), its name and the train's speed as it leaves this stop
    const fast = `${speed(own, loco)} mph`, onE = d.tapped?.k === k && d.tapped.i === 'engine';
    const engine = part(e, `${e}${onE ? `<span class="engine-tag">${esc(loco.name)} <i>${fast}</i></span>` : ''}`, `engine${onE ? ' tapped' : ''}`, ` data-name="${esc(loco.name)}" data-speed="${fast}"`);
    return `<div class="train">${ghost}${parts.join('')}${engine}${room > 0 ? part({ w: room }, '', 'room') : ''}</div>`;
  }
  const speed = (cars, loco) => Math.round(trainSpeed({ loco, wagons: cars }, T.CLEAR) * 25);
  function row(s, k, loco) {
    const open = d.pick && d.pick.k === k;
    return `<li class="plan-stop${open ? ' open' : ''}" data-k="${k}" data-station="${s.station}" data-wagons="${s.wagons.join(',')}">
      <span class="num dot" data-grip="${k}" title="Drag to move this stop" aria-label="Stop ${k + 1}: drag to move it">${k + 1}</span>
      <div class="plan-head"><button class="station-pick" data-pick-station="${k}">${name(s.station)}<span class="caret">▾</span></button>
        <button class="unstop" data-unstop="${k}" title="Remove this stop" aria-label="Remove stop ${k + 1}, ${name(s.station)}">×</button>
        <span class="handle" data-grip="${k}" title="Drag to move this stop" aria-label="Drag to move stop ${k + 1}">${HANDLE}</span></div>
      ${open && d.pick.kind === 'station' ? stationBox(k) : ''}
      <div class="plan-wagons">${train(k, loco)}${s.wagons.length ? '' : '<p class="alone">No wagons: the engine runs on its own</p>'}</div>
      ${d.pick?.kind === 'wagon' && d.pick.k === k ? wagonBox(k) : ''}</li>`;
  }
  // the stations to choose from for stop k (k = the number of stops: a new one), A to Z; each says where it already
  // is on the route; not the station of a stop next to it (the last stop's next is the first). For a stop already
  // there, first "— no station —": removes it.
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
      <input name="find-station" type="search" placeholder="Find a station…" autocomplete="off" spellcheck="false">
      <ul class="choices">${k < ids.length ? `<li><button class="no-station" data-unstop="${k}">— no station —</button></li>` : ''}${all.map(choice).join('')}</ul>${MORE}</div>`;
  }
  // the kinds of wagon, with pictures, in one list A to Z; those that suit this stop's wagons (stopCargo: what the
  // train can load while it runs with them, for another stop) marked, saying where they go. At any stop but the
  function wagonBox(k) {
    const fit = stopCargo(game, d.plan, k);
    const why = c => { const p = fit[c]; return p.slice(0, 2).map(q => `${name(q.from)} → ${name(q.to)}`).join(', ') + (p.length > 2 ? ` and ${p.length - 2} more` : ''); };
    const full = d.plan[k].wagons.length >= MAX_CARS;
    const kinds = economyOf(game.world).cars.slice().sort((a, b) => CARGO[a].name.localeCompare(CARGO[b].name));
    const item = c => `<li class="${fit[c] ? 'fits' : ''}"><button data-wagon-choice="${c}" ${full ? 'disabled' : ''}><span class="pic">${pickPicture(c)}</span><span><span class="name">${CARGO[c].name}</span>${fit[c] ? `<small>${why(c)}</small>` : ''}</span></button></li>`;
    return `<div class="pick-backdrop"></div><div class="pick-pop wagons-pop" data-for="[data-pick-wagon='${k}']">
      <div class="pick-title">Stop ${k + 1}, ${name(d.plan[k].station)}: add a wagon<button class="pick-x" data-pick-close aria-label="Close">×</button></div>
      <div class="choices">
      ${full ? `<p class="full">A train pulls at most ${MAX_CARS} wagons</p>` : ''}
      <ul>${kinds.map(item).join('')}</ul></div>${MORE}</div>`;
  }
  function html(loco, { owned = null } = {}) {
    const n = d.plan.length, problem = n >= 2 && planProblem(game, d.plan);
    // the end of the line: Add stop (an open dot), then back to the first stop (or what is wrong, or what to do)
    const back = n >= 2 && !problem ? `<div class="route-back"><span class="dot back-dot" aria-hidden="true">${BACK}</span>back to ${name(d.plan[0].station)}</div>` : '';
    const note = problem ? `<p class="route-note warn-note">${esc(problem)}</p>`
      : n < 2 ? `<p class="muted">${n ? 'Add the next stop.' : 'Add the stations in the order the train should call; a station may come more than once.'}</p>` : '';
    // what the train owns (new: will own): of each kind of wagon the most any stop's set has (said by kind when there
    // are more kinds than one); a refit buys only those it lacks
    const need = wagonsNeeded(d.plan), most = carsNeeded(d.plan), more = owned == null ? 0 : Math.max(0, most - owned);
    const many = k => `<b>${k} wagon${k === 1 ? '' : 's'}</b>`;
    const kinds = Object.entries(need).sort(([a, x], [b, y]) => y - x || CARGO[a].name.localeCompare(CARGO[b].name)).map(([c, k]) => `${k} ${CARGO[c].name.toLowerCase()}`);
    const byKind = kinds.length > 1 ? `: ${kinds.join(', ')}` : '';
    const summary = !n ? '' : owned == null ? `<p class="summary">The train needs ${many(most)}${byKind}</p>`
      : `<p class="summary">The train owns ${many(owned)}${more ? ` · its stops need ${more} more${byKind}` : ''}</p>`;
    return `<div class="plan"><div class="route-line${n ? '' : ' empty'}"><ol class="plan-list">${d.plan.map((s, k) => row(s, k, loco)).join('')}</ol>
      <div class="route-end">${n < MAX_STOPS ? `<div class="add-stop-row"><span class="dot open" aria-hidden="true"></span><button class="add-stop" data-add-stop>Add stop</button></div>` : ''}${back}</div></div>
      ${d.pick?.kind === 'station' && d.pick.k === n ? stationBox(n) : ''}
      ${note}${summary}
      ${d.undo ? `<div class="undo-toast">${esc(d.undo.text)} <button data-undo>Undo</button></div>` : ''}</div>`;
  }

  const copy = plan => plan.map(s => ({ station: s.station, wagons: s.wagons && [...s.wagons] }));
  // a stop removed (Undo brings it back, for a while)
  function removeStop(k) {
    const was = d.plan;
    d.undo = { plan: copy(was), text: `Stop ${k + 1}, ${game.stations[was[k].station].name}, removed` };
    d.plan = was.filter((s, j) => j !== k);
    d.pick = null;
    clearTimeout(d.undoTimer);
    d.undoTimer = setTimeout(() => { d.undo = null; d.redraw?.(); }, 8000);
  }
  function click(b) {
    const ds = b.dataset, tapped = d.tapped;
    d.tapped = null; // (any other button: the wagon's name goes)
    if ('pickClose' in ds) d.pick = null;
    else if (ds.pickStation != null || 'addStop' in ds) {
      const k = 'addStop' in ds ? d.plan.length : +ds.pickStation;
      d.pick = d.pick?.kind === 'station' && d.pick.k === k ? null : { kind: 'station', k };
    } else if (ds.pickWagon != null) {
      const k = +ds.pickWagon;
      d.pick = d.pick?.kind === 'wagon' && d.pick.k === k ? null : { kind: 'wagon', k };
    } else if (ds.stationChoice != null) {
      const k = d.pick.k, id = +ds.stationChoice;
      if (k === d.plan.length) d.plan.push({ station: id, wagons: [...(k === 0 ? d.firstWagons ?? [] : d.plan[k - 1].wagons)] }); // (a new stop: the wagons of the stop before it)
      else d.plan[k].station = id;
      d.pick = null;
    } else if (ds.unstop != null) {
      removeStop(+ds.unstop);
      return true;
    } else if ('undo' in ds) {
      if (d.undo) d.plan = d.undo.plan;
      d.undo = null; clearTimeout(d.undoTimer);
    } else if (ds.wagonChoice != null) {
      const set = d.plan[d.pick.k].wagons;
      if (set.length < MAX_CARS) set.push(ds.wagonChoice);
      d.pick = null;
    } else if (ds.off != null) {
      const [k, i] = ds.off.split(':').map(Number);
      d.plan[k].wagons.splice(i, 1);
    } else { d.tapped = tapped; return false; }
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
  // slot shows where it lands; let go, and the stop is there. Dragged out over any side of the list (OUT px beyond it),
  // it turns red, "Release to remove", and is removed when let go. Near the top or bottom of a scrolling dialog, it
  // scrolls. (A wagon: dragWagon.)
  function drag(e, redraw) {
    if (dragWagon(e, redraw)) return true;
    const gripEl = e.target.closest('[data-grip]');
    if (!gripEl) return false;
    e.preventDefault();
    const list = gripEl.closest('.plan-list'), rows = [...list.children], from = +gripEl.dataset.grip, el = rows[from];
    const scroller = scrollParent(list), sy = () => scroller?.scrollTop ?? 0;
    const tops = rows.map(r => r.getBoundingClientRect().top + sy()), hs = rows.map(r => r.offsetHeight);
    const gap = rows.length > 1 ? tops[1] - tops[0] - hs[0] : 6, step = hs[from] + gap, y0 = e.clientY + sy();
    const listTop = list.getBoundingClientRect().top + sy();
    let to = from, moved = false, out = false;
    const ghost = document.createElement('li'), x0 = e.clientX, release = document.createElement('span');
    ghost.className = 'plan-ghost'; ghost.style.height = `${hs[from]}px`;
    release.className = 'release'; release.textContent = 'Release to remove';
    gripEl.setPointerCapture?.(e.pointerId);
    const move = ev => {
      const y = ev.clientY + sy(), dy = y - y0, dx = ev.clientX - x0;
      if (!moved && Math.hypot(dx, dy) < 4) return;
      if (!moved) { moved = true; el.classList.add('dragging'); list.append(ghost); el.append(release); }
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      const l = list.getBoundingClientRect();
      out = ev.clientX < l.left - OUT || ev.clientX > l.right + OUT || ev.clientY < l.top - OUT || ev.clientY > l.bottom + OUT;
      el.classList.toggle('drop-out', out);
      ghost.hidden = out;
      if (out) { rows.forEach((r, j) => { if (j !== from) r.style.transform = ''; }); return; }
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
      if (out) { removeStop(from); redraw(); return; }
      if (to !== from) {
        const was = d.plan, plan = [...was];
        plan.splice(to, 0, ...plan.splice(from, 1));
        d.plan = plan; d.undo = null;
      }
      d.pick = null;
      redraw();
    };
    gripEl.addEventListener('pointermove', move); gripEl.addEventListener('pointerup', up); gripEl.addEventListener('pointercancel', up);
    return true;
  }
  // Dragging a wagon (mouse or touch, at once, in any direction: a drag on a wagon is never a scroll of the dialog): a
  // copy follows the pointer, a gold mark shows where it will go, in its own train or in that of the stop it is over
  // (which turns gold; a stop with a full train takes none). Let go, and it is there. Beyond the edge of the whole
  // list, its card turns red, "Release to take off", and it is taken off.
  function dragWagon(e, redraw) {
    const w = e.target.closest('.plan-wagons .train .w');
    if (!w || e.target.closest('.wagon-tag')) return false;
    const cardEl = w.closest('.plan-stop'), k = +cardEl.dataset.k, listEl = cardEl.closest('.plan-list');
    const shown = [...w.closest('.train').querySelectorAll('.w')], from = shown.indexOf(w), n = shown.length; // (from the left)
    const x0 = e.clientX, y0 = e.clientY;
    let started = false, at = from, out = false, target = k, copyEl = null, slot = null;
    e.preventDefault();
    const cards = () => [...listEl.querySelectorAll(':scope > .plan-stop')];
    function start() {
      if (started) return;
      started = true; d.dragging = true;
      w.classList.add('lifted');
      copyEl = document.createElement('div');
      copyEl.className = 'wagon-drag';
      copyEl.innerHTML = `${w.querySelector('svg').outerHTML}<span class="release">Release to take off</span>`;
      copyEl.style.width = `${w.getBoundingClientRect().width}px`;
      document.body.append(copyEl);
      slot = document.createElement('span');
      slot.className = 'wagon-slot';
    }
    function follow(ev) {
      copyEl.style.left = `${ev.clientX}px`; copyEl.style.top = `${ev.clientY}px`;
      const l = listEl.getBoundingClientRect();
      out = ev.clientX < l.left - 8 || ev.clientX > l.right + 8 || ev.clientY < l.top - 8 || ev.clientY > l.bottom + 8;
      cardEl.classList.toggle('wagon-out', out); copyEl.classList.toggle('out', out);
      // the stop it is over: the card the pointer is in, or the nearest
      const all = cards(), dist = c => { const r = c.getBoundingClientRect(); return ev.clientY < r.top ? r.top - ev.clientY : ev.clientY > r.bottom ? ev.clientY - r.bottom : 0; };
      const over = out ? null : all.reduce((a, c) => (dist(c) < dist(a) ? c : a), all[0]);
      target = over ? +over.dataset.k : k;
      const full = target !== k && d.plan[target].wagons.length >= MAX_CARS;
      all.forEach(c => { c.classList.toggle('wagon-target', c === over && target !== k && !full); c.classList.toggle('wagon-full', c === over && full); });
      if (!over || full) { slot.remove(); return; }
      // where in its train: among its wagons (bar this one), by the pointer
      const trainEl = over.querySelector('.train'), r = o => o.getBoundingClientRect();
      const others = [...trainEl.querySelectorAll('.w')].filter(o => o !== w);
      at = others.filter(o => r(o).left + r(o).width / 2 < ev.clientX).length;
      const t = r(trainEl), x = at < others.length ? r(others[at]).left - 1 : others.length ? r(others.at(-1)).right + 1 : t.left;
      if (slot.parentElement !== trainEl) trainEl.append(slot);
      slot.style.left = `${x - t.left}px`;
    }
    const move = ev => {
      if (!started) { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) < 4) return; start(); }
      ev.preventDefault();
      follow(ev);
    };
    const up = () => {
      const was = started, fullTarget = cardsFull();
      end();
      const own = d.plan[k].wagons, i = n - 1 - from; // (a set runs from the engine: the leftmost is the last)
      if (!was) { // (tapped or clicked, not dragged: its name, with a × to take it off; tapped again, gone)
        hideName();
        d.tapped = d.tapped?.k === k && d.tapped.i === i ? null : { k, i };
        return void redraw();
      }
      d.tapped = null;
      if (out) own.splice(i, 1);
      else if (target === k) {
        if (at === from) return void redraw();
        const order = own.slice().reverse(), [it] = order.splice(from, 1); // (as shown, from the left)
        order.splice(at, 0, it);
        d.plan[k].wagons = order.reverse();
      } else {
        if (fullTarget) return void redraw();
        const there = [...d.plan[target].wagons].reverse(); // (as shown)
        const [it] = own.splice(i, 1);
        there.splice(at, 0, it);
        d.plan[target].wagons = there.reverse();
      }
      d.undo = null;
      redraw();
    };
    const cardsFull = () => !!listEl.querySelector('.wagon-full');
    function end() {
      d.dragging = false;
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel);
      copyEl?.remove(); slot?.remove();
      w.classList.remove('lifted');
      cards().forEach(c => c.classList.remove('wagon-out', 'wagon-target', 'wagon-full'));
    }
    const cancel = () => { if (!started) end(); else up(); };
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
    return true;
  }
  return { html, click, input, key, drag, place, showName, hideName };
}

// A wagon's name, over it: while the mouse is over it, or for a while after a tap. One at a time.
let nameTimer = null;
export function showName(w, ms = 0) {
  hideName();
  if (w.classList.contains('tapped')) return; // (its name shows already)
  const n = document.createElement('span');
  n.className = 'wagon-name'; n.textContent = w.dataset.name;
  if (w.dataset.speed) { const i = document.createElement('i'); i.textContent = w.dataset.speed; n.append(' ', i); n.classList.add('of-engine'); }
  const t = w.closest('.train'), r = w.getBoundingClientRect(), tr = t.getBoundingClientRect();
  n.style.left = `${(w.dataset.speed ? r.right : r.left + r.width / 2) - tr.left}px`; // (the engine's: ending at its front)
  t.append(n);
  if (ms) nameTimer = setTimeout(hideName, ms);
}
export function hideName() {
  clearTimeout(nameTimer);
  document.querySelectorAll('.wagon-name').forEach(n => n.remove());
}
const OUT = 24; // (px beyond the list to drag a stop out)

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
  // (a list with data-under hangs under that, the line it belongs to: on a phone too, when there is room under it)
  const under = pop.dataset.under && root.querySelector(pop.dataset.under);
  if (matchMedia('(max-width: 600px)').matches) {
    // (what the screen shows: the page less what lies below it, out of sight or under the keyboard, which on an iPhone
    // covers the page without shortening it; with the keyboard up, the list may take nearly all that is left)
    const vv = window.visualViewport, below = vv ? innerHeight - vv.height - vv.offsetTop : 0;
    const hidden = Math.max(0, Math.round(below), homeScreenCutHere()), keyboard = below > homeScreenCutHere() + 80;
    const shown = innerHeight - hidden - (vv?.offsetTop ?? 0);
    pop.style.left = pop.style.top = '';
    if (under) {
      const top = under.getBoundingClientRect().bottom + 6, room = (vv?.offsetTop ?? 0) + shown - GAP - top;
      if (room >= 180) { pop.style.top = `${top}px`; pop.style.bottom = 'auto'; pop.style.maxHeight = `${Math.round(room)}px`; return; }
    }
    pop.style.bottom = `calc(${hidden + GAP}px + ${keyboard ? '0px' : 'env(safe-area-inset-bottom)'})`;
    pop.style.maxHeight = `${Math.round(keyboard ? shown - 2 * GAP : (shown - GAP) * 0.72)}px`;
    return;
  }
  pop.style.bottom = pop.style.maxHeight = '';
  const a = (under || root.querySelector(pop.dataset.for))?.getBoundingClientRect();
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

// An open list is shaded at its top while some of its choices are above what shows, and at its foot while some are
// below.
function showMore(pop) {
  const list = pop.querySelector('.choices'), up = pop.querySelector('.shade.up'), down = pop.querySelector('.shade.down');
  if (!list || !up || !down) return;
  const update = () => {
    const l = list.getBoundingClientRect(), p = pop.getBoundingClientRect();
    up.hidden = list.scrollTop <= 1; up.style.top = `${l.top - p.top}px`;
    down.hidden = list.scrollTop + list.clientHeight >= list.scrollHeight - 1; down.style.bottom = `${p.bottom - l.bottom}px`;
  };
  list.onscroll = update;
  update();
}
