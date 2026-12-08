// Dragging in the route-and-wagons control (route-plan.js), by mouse, pen or touch: a stop by its dot or handle, to
// another place in the route or out of the list; a wagon, within its train, to another stop's or off. Each works on
// the dialog's state `d` (d.plan, the stops and their wagons) and redraws when let go.
import { MAX_CARS } from '../game.js';

// Dragging a stop by its dot or handle (mouse, pen or touch): the row follows the pointer, the others make room, a dashed
// slot shows where it lands; let go, and the stop is there. Dragged out over any side of the list (OUT px beyond it),
// it turns red, "Release to remove", and is removed when let go. Near the top or bottom of a scrolling dialog, it
// scrolls.
export function dragStop(e, redraw, { d, removeStop }) {
  const handle = e.target.closest('[data-grip]');
  if (!handle) return false;
  e.preventDefault();
  const list = handle.closest('.plan-list'), rows = [...list.children], from = +handle.dataset.grip, el = rows[from];
  const scroller = scrollParent(list), sy = () => scroller?.scrollTop ?? 0;
  const tops = rows.map(r => r.getBoundingClientRect().top + sy()), hs = rows.map(r => r.offsetHeight);
  const gap = rows.length > 1 ? tops[1] - tops[0] - hs[0] : 6, step = hs[from] + gap, y0 = e.clientY + sy();
  const listTop = list.getBoundingClientRect().top + sy();
  let to = from, moved = false, out = false;
  const ghost = document.createElement('li'), x0 = e.clientX, release = document.createElement('span');
  ghost.className = 'plan-ghost'; ghost.style.height = `${hs[from]}px`;
  release.className = 'release'; release.textContent = 'Release to remove';
  handle.setPointerCapture?.(e.pointerId);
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
    handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up);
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
  handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
  return true;
}
// Dragging a wagon (mouse or touch, at once, in any direction: a drag on a wagon is never a scroll of the dialog): a
// copy follows the pointer, a gold mark shows where it will go, in its own train or in that of the stop it is over
// (which turns gold; a stop with a full train takes none). Let go, and it is there. Beyond the edge of the whole
// list, its card turns red, "Release to take off", and it is taken off.
export function dragWagon(e, redraw, { d, hideName }) {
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

const OUT = 24; // (px beyond the list to drag a stop out)

function scrollParent(el) {
  for (let n = el.parentElement; n; n = n.parentElement) {
    const o = getComputedStyle(n).overflowY;
    if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return null;
}
