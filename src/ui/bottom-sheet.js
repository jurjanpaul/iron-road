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
  const probes = ['100svh', '-webkit-fill-available'].map(h => {
    const el = document.createElement('div');
    el.style.cssText = `position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:${h}`;
    if (el.style.height) { document.body.append(el); sig.addEventListener('abort', () => el.remove()); return el; }
    return null;
  }).filter(Boolean);
  const hidden = () => {
    const vv = window.visualViewport;
    const seen = [window.innerHeight];
    if (vv && Math.abs(vv.scale - 1) < 0.01) seen.push(vv.offsetTop + vv.height); // (not while zoomed in)
    for (const el of probes) if (el.offsetHeight > 0) seen.push(el.offsetHeight);
    // (and what an iPhone's Home Screen page hides without saying: see home-screen.js)
    return Math.max(0, Math.round(window.innerHeight - Math.min(...seen)), homeScreenCutHere());
  };
  const min = () => tab.offsetTop + tab.offsetHeight + 8 + (parseFloat(getComputedStyle(side).paddingBottom) || 0) + hidden(); // (and a strip of the folder)
  const max = () => Math.max(min(), window.innerHeight - document.querySelector('.clock').getBoundingClientRect().bottom - 8);
  let h = null; // null: collapsed
  let lastOpen = null;
  const apply = () => {
    if (!phone()) { document.documentElement.style.removeProperty('--sheet-h'); return; }
    const lo = min(), hi = max();
    const v = h == null ? lo : Math.min(hi, Math.max(lo, h));
    if (v <= lo + 1) h = null;
    document.documentElement.style.setProperty('--sheet-h', `${Math.round(v)}px`);
    document.body.classList.toggle('drawer-open', h != null);
  };
  const set = v => { h = v; if (h != null) lastOpen = h; apply(); };
  const api = {
    open() { if (h == null) set(lastOpen ?? Math.max(window.innerHeight * 0.58, min() + 120)); },
    close() { h = null; apply(); },
    toggle() { h == null ? api.open() : api.close(); },
  };
  // drag by its top strip (the handle, the room around it, the three buttons) or by the tab and the cash; a drag is
  // never also a tap
  let drag = null;
  const startZone = e => e.target === side || e.target.closest('#drawer-toggle, .ledger-links, .ledger');
  side.addEventListener('pointerdown', e => {
    if (!phone() || !e.isPrimary || !startZone(e)) return;
    drag = { id: e.pointerId, y: e.clientY, h0: side.getBoundingClientRect().height, moved: false };
  }, { signal: sig });
  side.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.abs(dy) < 6) return;
    if (!drag.moved) { drag.moved = true; side.classList.add('dragging'); try { side.setPointerCapture(e.pointerId); } catch {} }
    set(drag.h0 - dy);
  }, { signal: sig });
  const end = e => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved) { side.classList.remove('dragging'); quietUntil = performance.now() + 400; }
    drag = null;
  };
  // a click right after a drag is the end of that drag, not a tap
  let quietUntil = 0;
  side.addEventListener('click', c => { if (performance.now() < quietUntil) { c.stopPropagation(); c.preventDefault(); } }, { capture: true, signal: sig });
  side.addEventListener('pointerup', end, { signal: sig });
  side.addEventListener('pointercancel', end, { signal: sig });
  // (moving the capture to the panel makes the touched child lose it: that is not the end of the drag)
  side.addEventListener('lostpointercapture', e => { if (e.target === side) end(e); }, { signal: sig });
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
