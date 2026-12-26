// Dragging in the route-and-wagons control (route-plan.js), by mouse, pen or touch: a stop by its dot or handle, to
// another place in the route or out of the list; a wagon, within its train, to another stop's or off. Each works on
// the dialog's state `dialog` (dialog.plan, the stops and their wagons) and redraws when let go.
import { MAX_CARS } from '../game.js';
import { say, sayHTML } from '../lang/index.js';

// Dragging a stop by its dot or handle (mouse, pen or touch): the row follows the pointer, the others make room, a dashed
// slot shows where it lands; let go, and the stop is there. Dragged out over any side of the list (OUT px beyond it),
// it turns red, "Release to remove", and is removed when let go. Near the top or bottom of a scrolling dialog, it
// scrolls.
export function dragStop(event, redraw, { d: dialog, removeStop }) {
  const handle = event.target.closest('[data-grip]');
  if (!handle) return false;
  event.preventDefault();
  const list = handle.closest('.plan-list'), rows = [...list.children], from = +handle.dataset.grip, el = rows[from];
  const scroller = scrollParent(list), sy = () => scroller?.scrollTop ?? 0;
  const tops = rows.map(row => row.getBoundingClientRect().top + sy()), hs = rows.map(row => row.offsetHeight);
  const gap = rows.length > 1 ? tops[1] - tops[0] - hs[0] : 6, step = hs[from] + gap, y0 = event.clientY + sy();
  const listTop = list.getBoundingClientRect().top + sy();
  let to = from, moved = false, out = false;
  const ghost = document.createElement('li'), x0 = event.clientX, release = document.createElement('span');
  ghost.className = 'plan-ghost'; ghost.style.height = `${hs[from]}px`;
  release.className = 'release'; release.textContent = say('route.releaseStop');
  handle.setPointerCapture?.(event.pointerId);
  const move = moveEvent => {
    const y = moveEvent.clientY + sy(), dy = y - y0, dx = moveEvent.clientX - x0;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    if (!moved) { moved = true; el.classList.add('dragging'); list.append(ghost); el.append(release); }
    el.style.transform = `translate(${dx}px, ${dy}px)`;
    const listRect = list.getBoundingClientRect();
    out = moveEvent.clientX < listRect.left - OUT || moveEvent.clientX > listRect.right + OUT || moveEvent.clientY < listRect.top - OUT || moveEvent.clientY > listRect.bottom + OUT;
    el.classList.toggle('drop-out', out);
    ghost.hidden = out;
    if (out) { rows.forEach((row, j) => { if (j !== from) row.style.transform = ''; }); return; }
    const mid = tops[from] + hs[from] / 2 + dy;
    to = rows.reduce((count, row, j) => count + (j !== from && tops[j] + hs[j] / 2 < mid ? 1 : 0), 0);
    rows.forEach((row, j) => { if (j !== from) row.style.transform = j > from && j <= to ? `translateY(${-step}px)` : j < from && j >= to ? `translateY(${step}px)` : ''; });
    const slot = to > from ? tops[to] + hs[to] - hs[from] : tops[to];
    ghost.style.top = `${slot - listTop}px`;
    if (scroller) {
      const rect = scroller.getBoundingClientRect();
      if (moveEvent.clientY < rect.top + 40) scroller.scrollTop -= 10; else if (moveEvent.clientY > rect.bottom - 40) scroller.scrollTop += 10;
    }
  };
  const up = () => {
    handle.removeEventListener('pointermove', move); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up);
    if (!moved) return;
    if (out) { removeStop(from); redraw(); return; }
    if (to !== from) {
      const was = dialog.plan, plan = [...was];
      plan.splice(to, 0, ...plan.splice(from, 1));
      dialog.plan = plan; dialog.undo = null;
    }
    dialog.pick = null;
    redraw();
  };
  handle.addEventListener('pointermove', move); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
  return true;
}
// Dragging a wagon (mouse or touch, at once, in any direction: a drag on a wagon is never a scroll of the dialog): a
// copy follows the pointer, a gold mark shows where it will go, in its own train or in that of the stop it is over
// (which turns gold; a stop with a full train takes none). Let go, and it is there. Beyond the edge of the whole
// list, its card turns red, "Release to take off", and it is taken off.
export function dragWagon(event, redraw, { d: dialog, hideName }) {
  const wagon = event.target.closest('.plan-wagons .train .w');
  if (!wagon || event.target.closest('.wagon-tag')) return false;
  const cardEl = wagon.closest('.plan-stop'), k = +cardEl.dataset.k, listEl = cardEl.closest('.plan-list');
  const shown = [...wagon.closest('.train').querySelectorAll('.w')], from = shown.indexOf(wagon), count = shown.length; // (from the left)
  const x0 = event.clientX, y0 = event.clientY;
  let started = false, at = from, out = false, target = k, copyEl = null, slot = null;
  event.preventDefault();
  const cards = () => [...listEl.querySelectorAll(':scope > .plan-stop')];
  function start() {
    if (started) return;
    started = true; dialog.dragging = true;
    wagon.classList.add('lifted');
    copyEl = document.createElement('div');
    copyEl.className = 'wagon-drag';
    copyEl.innerHTML = `${wagon.querySelector('svg').outerHTML}<span class="release">${sayHTML('route.releaseWagon')}</span>`;
    copyEl.style.width = `${wagon.getBoundingClientRect().width}px`;
    document.body.append(copyEl);
    slot = document.createElement('span');
    slot.className = 'wagon-slot';
  }
  function follow(moveEvent) {
    copyEl.style.left = `${moveEvent.clientX}px`; copyEl.style.top = `${moveEvent.clientY}px`;
    const listRect = listEl.getBoundingClientRect();
    out = moveEvent.clientX < listRect.left - 8 || moveEvent.clientX > listRect.right + 8 || moveEvent.clientY < listRect.top - 8 || moveEvent.clientY > listRect.bottom + 8;
    cardEl.classList.toggle('wagon-out', out); copyEl.classList.toggle('out', out);
    // the stop it is over: the card the pointer is in, or the nearest
    const all = cards(), dist = card => { const rect = card.getBoundingClientRect(); return moveEvent.clientY < rect.top ? rect.top - moveEvent.clientY : moveEvent.clientY > rect.bottom ? moveEvent.clientY - rect.bottom : 0; };
    const over = out ? null : all.reduce((nearest, card) => (dist(card) < dist(nearest) ? card : nearest), all[0]);
    target = over ? +over.dataset.k : k;
    const full = target !== k && dialog.plan[target].wagons.length >= MAX_CARS;
    all.forEach(card => { card.classList.toggle('wagon-target', card === over && target !== k && !full); card.classList.toggle('wagon-full', card === over && full); });
    if (!over || full) { slot.remove(); return; }
    // where in its train: among its wagons (bar this one), by the pointer
    const trainEl = over.querySelector('.train'), rect = element => element.getBoundingClientRect();
    const others = [...trainEl.querySelectorAll('.w')].filter(other => other !== wagon);
    at = others.filter(other => rect(other).left + rect(other).width / 2 < moveEvent.clientX).length;
    const trainRect = rect(trainEl), x = at < others.length ? rect(others[at]).left - 1 : others.length ? rect(others.at(-1)).right + 1 : trainRect.left;
    if (slot.parentElement !== trainEl) trainEl.append(slot);
    slot.style.left = `${x - trainRect.left}px`;
  }
  const move = moveEvent => {
    if (!started) { if (Math.hypot(moveEvent.clientX - x0, moveEvent.clientY - y0) < 4) return; start(); }
    moveEvent.preventDefault();
    follow(moveEvent);
  };
  const up = () => {
    const was = started, fullTarget = cardsFull();
    end();
    const own = dialog.plan[k].wagons, i = count - 1 - from; // (a set runs from the engine: the leftmost is the last)
    if (!was) { // (tapped or clicked, not dragged: its name, with a × to take it off; tapped again, gone)
      hideName();
      dialog.tapped = dialog.tapped?.k === k && dialog.tapped.i === i ? null : { k, i };
      return void redraw();
    }
    dialog.tapped = null;
    if (out) own.splice(i, 1);
    else if (target === k) {
      if (at === from) return void redraw();
      const order = own.slice().reverse(), [moved] = order.splice(from, 1); // (as shown, from the left)
      order.splice(at, 0, moved);
      dialog.plan[k].wagons = order.reverse();
    } else {
      if (fullTarget) return void redraw();
      const there = [...dialog.plan[target].wagons].reverse(); // (as shown)
      const [moved] = own.splice(i, 1);
      there.splice(at, 0, moved);
      dialog.plan[target].wagons = there.reverse();
    }
    dialog.undo = null;
    redraw();
  };
  const cardsFull = () => !!listEl.querySelector('.wagon-full');
  function end() {
    dialog.dragging = false;
    removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', cancel);
    copyEl?.remove(); slot?.remove();
    wagon.classList.remove('lifted');
    cards().forEach(card => card.classList.remove('wagon-out', 'wagon-target', 'wagon-full'));
  }
  const cancel = () => { if (!started) end(); else up(); };
  addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', cancel);
  return true;
}

const OUT = 24; // (px beyond the list to drag a stop out)

function scrollParent(el) {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && node.scrollHeight > node.clientHeight) return node;
  }
  return null;
}
