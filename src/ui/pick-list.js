// The lists that open over a dialog (the train dialog's stations, wagons and engines): a backdrop, then a box with a
// title and its ×, the choices, and shading at the top and foot while some of them are out of sight that way.
// Opening and closing one never changes the dialog's length. The button that opens one says so (`data-opens-list`):
// with a list open, a tap on any other button behind it only closes the list.
import { homeScreenCutHere } from './home-screen.js';
import { sayHTML } from '../lang/index.js';

// a list's markup. `opener`: a selector for the button it belongs to (a wide screen places it beside that); `under`:
// one for the line it hangs from instead, on a phone too, when there is room under it.
export function pickList({ cls, opener, under = null, title, body }) {
  return `<div class="pick-backdrop"></div><div class="pick-pop ${cls}" data-for="${opener}"${under ? ` data-under="${under}"` : ''}>
    <div class="pick-title">${title}<button class="pick-x" data-pick-close aria-label="${sayHTML('common.close')}">×</button></div>
    ${body}<div class="shade up" hidden></div><div class="shade down" hidden></div></div>`;
}

// The open list, over the dialog: on a phone (narrow), a card a little above the bottom of what the screen shows (the
// page may reach further down: in an app that frames it), so its own bottom edge is in sight, at most 72% of it high;
// while you type in its search field, a card at the top of the screen instead, growing down, so the matches left sit
// near the top, clear of the keyboard (also where the browser does not report the keyboard, or not its bar of
// suggestions: then it takes the upper half). Wider, a box under the button it belongs to, or over it when there is
// more room above.
const GAP = 12; // (px between a phone's list card and the bottom of the screen)
export function placeList(root) {
  const pop = root.querySelector('.pick-pop');
  if (!pop) return;
  try { place(pop, root); } finally { shades(pop); }
}
function place(pop, root) {
  const under = pop.dataset.under && root.querySelector(pop.dataset.under);
  // (the top it may reach: a dialog's lists stop at the clock bar above it, which stays in reach; see style.css)
  const ceiling = Math.max(0, pop.closest('#modal')?.getBoundingClientRect().top ?? 0);
  if (matchMedia('(max-width: 600px)').matches) {
    // (what the screen shows: the page less what lies below it, out of sight or under the keyboard, which on an iPhone
    // covers the page without shortening it; with the keyboard up, the list may take nearly all that is left)
    const visualViewport = window.visualViewport, below = visualViewport ? innerHeight - visualViewport.height - visualViewport.offsetTop : 0;
    const hidden = Math.max(0, Math.round(below), homeScreenCutHere()), keyboard = below > homeScreenCutHere() + 80;
    const shown = innerHeight - hidden - (visualViewport?.offsetTop ?? 0);
    pop.style.left = pop.style.top = '';
    if (pop.contains(document.activeElement) && document.activeElement.matches('input')) {
      const from = Math.max(visualViewport?.offsetTop ?? 0, ceiling), lost = from - (visualViewport?.offsetTop ?? 0); // (under the bar)
      const room = (keyboard ? shown - 2 * GAP : Math.min(shown, innerHeight / 2) - 2 * GAP) - lost;
      pop.style.top = ceiling ? `${from + GAP}px` : `calc(${from + GAP}px + env(safe-area-inset-top))`; pop.style.bottom = 'auto';
      pop.style.maxHeight = `${Math.round(room)}px`;
      return;
    }
    if (under) {
      const top = under.getBoundingClientRect().bottom + 6, room = (visualViewport?.offsetTop ?? 0) + shown - GAP - top;
      if (room >= 180) { pop.style.top = `${top}px`; pop.style.bottom = 'auto'; pop.style.maxHeight = `${Math.round(room)}px`; return; }
    }
    pop.style.bottom = `calc(${hidden + GAP}px + ${keyboard ? '0px' : 'env(safe-area-inset-bottom)'})`;
    pop.style.maxHeight = `${Math.round(keyboard ? shown - 2 * GAP : (shown - GAP) * 0.72)}px`;
    return;
  }
  pop.style.bottom = pop.style.maxHeight = '';
  const openerRect = (under || root.querySelector(pop.dataset.for))?.getBoundingClientRect();
  if (!openerRect) return;
  const width = pop.offsetWidth, below = innerHeight - openerRect.bottom, above = openerRect.top - ceiling;
  // (no room for all of it on either side: as much as fits on the roomier side, the rest scrolls)
  if (pop.offsetHeight > Math.max(below, above) - 12) pop.style.maxHeight = `${Math.max(below, above) - 12}px`;
  const height = pop.offsetHeight;
  const top = below >= height + 8 || below >= above ? openerRect.bottom + 4 : openerRect.top - height - 4;
  // hanging from its opener's left edge; or, where that would run past the dialog's right, from its right edge
  const right = Math.min(innerWidth, pop.closest('.sheet')?.getBoundingClientRect().right ?? innerWidth) - 8;
  const left = openerRect.left + width > right ? openerRect.right - width : openerRect.left;
  pop.style.left = `${Math.max(8, Math.min(left, innerWidth - width - 8))}px`;
  pop.style.top = `${Math.max(ceiling + 8, top)}px`;
}

// The open list stays placed as the dialog scrolls or the window changes (and above the keyboard: on an iPhone it
// shrinks only what the screen shows, the visual viewport), and as its search field gains or loses focus; until
// `root` is gone. Not while a press (mouse or finger) is held in the dialog, though: pressing the list's × takes the
// focus from its search field, and the list moving then (on a phone, from the top of the screen back down) would take
// the × from under the finger, the tap landing on whatever was beneath. It is placed again once the press ends.
export function keepPlaced(root, isOpen) {
  const visualViewport = window.visualViewport;
  let pressed = false;
  const follow = () => {
    if (!root.isConnected) {
      removeEventListener('resize', follow); visualViewport?.removeEventListener('resize', follow); visualViewport?.removeEventListener('scroll', follow);
      removeEventListener('pointerup', released, true); removeEventListener('pointercancel', released, true);
    } else if (isOpen() && !pressed) placeList(root);
  };
  // (after the press: once its click has been handled, which comes in the same turn as its release)
  const released = () => { if (pressed) { pressed = false; requestAnimationFrame(follow); } };
  root.addEventListener('pointerdown', () => { pressed = true; }, true);
  addEventListener('pointerup', released, true);
  addEventListener('pointercancel', released, true);
  root.closest('#modal')?.addEventListener('scroll', follow, { passive: true });
  root.addEventListener('focusin', follow);
  root.addEventListener('focusout', () => requestAnimationFrame(follow)); // (once the focus has gone)
  addEventListener('resize', follow);
  visualViewport?.addEventListener('resize', follow);
  visualViewport?.addEventListener('scroll', follow);
}

// A list is shaded at its top while some of its choices are above what shows, and at its foot while some are below
// (again after its choices are filtered).
export function shades(pop) {
  const list = pop.querySelector('.choices'), up = pop.querySelector('.shade.up'), down = pop.querySelector('.shade.down');
  if (!list || !up || !down) return;
  const update = () => {
    const listRect = list.getBoundingClientRect(), popRect = pop.getBoundingClientRect();
    up.hidden = list.scrollTop <= 1; up.style.top = `${listRect.top - popRect.top}px`;
    down.hidden = list.scrollTop + list.clientHeight >= list.scrollHeight - 1; down.style.bottom = `${popRect.bottom - listRect.bottom}px`;
  };
  list.onscroll = update;
  update();
}
