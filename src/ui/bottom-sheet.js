// ---------- phone: the bottom panel ----------
// Collapsed it shows exactly the buttons, the whole toolbar and the folder's tab with the cash beside it
// (measured, as their height varies by phone); it can be dragged by its top strip or its tab to any height up to just below
// the date bar and stays where it is let go; a tap on the handle opens or closes it.
import { homeScreenCutHere } from './home-screen.js';

export function bottomSheet(sig) {
  const side = document.getElementById('side'), tab = side.querySelector('.ledger');
  const phone = () => matchMedia('(max-width: 820px)').matches;
  // the page may reach further down than the screen shows (an app that frames it, a bar over it): measure the visible
  // bottom every way the browser offers and take the highest, so the tab and the cash are never under it
  const probes = ['100svh', '-webkit-fill-available'].map(cssHeight => {
    const el = document.createElement('div');
    el.style.cssText = `position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:${cssHeight}`;
    if (el.style.height) { document.body.append(el); sig.addEventListener('abort', () => el.remove()); return el; }
    return null;
  }).filter(Boolean);
  const hidden = () => {
    const visualViewport = window.visualViewport;
    const seen = [window.innerHeight];
    if (visualViewport && Math.abs(visualViewport.scale - 1) < 0.01) seen.push(visualViewport.offsetTop + visualViewport.height); // (not while zoomed in)
    for (const probe of probes) if (probe.offsetHeight > 0) seen.push(probe.offsetHeight);
    // (and what an iPhone's Home Screen page hides without saying: see home-screen.js)
    return Math.max(0, Math.round(window.innerHeight - Math.min(...seen)), homeScreenCutHere());
  };
  const min = () => tab.offsetTop + tab.offsetHeight + 8 + (parseFloat(getComputedStyle(side).paddingBottom) || 0) + hidden(); // (and a strip of the folder)
  const max = () => Math.max(min(), window.innerHeight - document.querySelector('.clock').getBoundingClientRect().bottom - 8);
  let height = null; // null: collapsed
  let lastOpen = null;
  const apply = () => {
    if (!phone()) { document.documentElement.style.removeProperty('--sheet-h'); return; }
    const low = min(), high = max();
    const value = height == null ? low : Math.min(high, Math.max(low, height));
    if (value <= low + 1) height = null;
    document.documentElement.style.setProperty('--sheet-h', `${Math.round(value)}px`);
    document.body.classList.toggle('drawer-open', height != null);
  };
  const set = value => { height = value; if (height != null) lastOpen = height; apply(); };
  const api = {
    open() { if (height == null) set(lastOpen ?? Math.max(window.innerHeight * 0.58, min() + 120)); },
    close() { height = null; apply(); },
    toggle() { height == null ? api.open() : api.close(); },
  };
  // drag by its top strip (the handle, the room around it, the three buttons) or by the tab and the cash; a drag is
  // never also a tap
  let drag = null;
  const startZone = event => event.target === side || event.target.closest('#drawer-toggle, .ledger-links, .ledger');
  side.addEventListener('pointerdown', event => {
    if (!phone() || !event.isPrimary || !startZone(event)) return;
    drag = { id: event.pointerId, y: event.clientY, h0: side.getBoundingClientRect().height, moved: false };
  }, { signal: sig });
  side.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dy = event.clientY - drag.y;
    if (!drag.moved && Math.abs(dy) < 6) return;
    if (!drag.moved) { drag.moved = true; side.classList.add('dragging'); try { side.setPointerCapture(event.pointerId); } catch {} }
    set(drag.h0 - dy);
  }, { signal: sig });
  const end = event => {
    if (!drag || event.pointerId !== drag.id) return;
    if (drag.moved) { side.classList.remove('dragging'); quietUntil = performance.now() + 400; }
    drag = null;
  };
  // a click right after a drag is the end of that drag, not a tap
  let quietUntil = 0;
  side.addEventListener('click', click => { if (performance.now() < quietUntil) { click.stopPropagation(); click.preventDefault(); } }, { capture: true, signal: sig });
  side.addEventListener('pointerup', end, { signal: sig });
  side.addEventListener('pointercancel', end, { signal: sig });
  // (moving the capture to the panel makes the touched child lose it: that is not the end of the drag)
  side.addEventListener('lostpointercapture', event => { if (event.target === side) end(event); }, { signal: sig });
  window.addEventListener('resize', apply, { signal: sig });
  window.visualViewport?.addEventListener('resize', apply, { signal: sig });
  // the tab's height changes with what is in focus: keep it in view
  if (typeof ResizeObserver === 'function') {
    const watch = new ResizeObserver(() => apply());
    watch.observe(side.querySelector('.ledger'));
    sig.addEventListener('abort', () => watch.disconnect()); // (or the game before keeps setting the panel's height)
  }
  apply();
  return api;
}
