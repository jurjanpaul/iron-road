// Pointer gestures for the map: tap, drag-to-pan, two-finger pinch, mouse hover.
// Built to recover from browsers (notably iOS) that sometimes never report a
// finger lifting: the first finger of a new gesture always starts from a clean slate.
const TAP_SLOP = 6; // pixels a press may wander and still count as a tap
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createGestures(handlers) {
  const h = handlers;
  const points = new Map(); // pointerId -> {x, y}
  let mode = null; // { kind: 'press', ... } | { kind: 'pinch', ... } | null

  const reset = () => { points.clear(); mode = null; };
  const forget = e => {
    points.delete(e.pointerId);
    if (!points.size || (mode?.kind === 'press' && mode.id === e.pointerId)) mode = null;
    if (mode?.kind === 'pinch' && points.size < 2) mode = null;
  };

  return {
    down(e) {
      if (e.isPrimary) reset();
      if (points.size >= 2) return; // a third finger plays no part
      points.set(e.pointerId, { x: e.x, y: e.y });
      if (points.size === 2) {
        const [[ia, a], [ib, b]] = [...points.entries()];
        mode = { kind: 'pinch', ids: [ia, ib], d: Math.max(1, dist(a, b)) };
      } else mode = { kind: 'press', id: e.pointerId, x: e.x, y: e.y, last: { x: e.x, y: e.y }, moved: false, ev: e };
    },
    move(e) {
      if (!points.has(e.pointerId)) { if (!points.size) h.hover?.({ x: e.x, y: e.y }, e); return; }
      points.set(e.pointerId, { x: e.x, y: e.y });
      if (mode?.kind === 'pinch') {
        const [a, b] = mode.ids.map(id => points.get(id));
        if (!a || !b) return;
        const d = Math.max(1, dist(a, b));
        h.pinch?.((a.x + b.x) / 2, (a.y + b.y) / 2, d / mode.d);
        mode.d = d;
      } else if (mode?.kind === 'press' && mode.id === e.pointerId) {
        if (!mode.moved && dist(mode, e) > TAP_SLOP) { mode.moved = true; h.panStart?.(); }
        if (mode.moved) { h.pan?.(e.x - mode.last.x, e.y - mode.last.y); mode.last = { x: e.x, y: e.y }; }
      }
    },
    up(e) {
      if (!points.has(e.pointerId)) return;
      const tap = mode?.kind === 'press' && mode.id === e.pointerId && !mode.moved ? mode.ev : null;
      const wasPinch = mode?.kind === 'pinch';
      forget(e);
      if (wasPinch) mode = null; // the finger left behind after a pinch neither pans nor taps
      if (tap) h.tap?.({ x: e.x, y: e.y }, tap);
    },
    cancel: forget,
    lost: forget,
    reset,
    get active() { return points.size; },
  };
}
