// Pointer gestures for the map: tap, drag-to-pan, two-finger pinch, mouse hover.
// Built to recover from browsers (notably iOS) that sometimes never report a
// finger lifting: the first finger of a new gesture always starts from a clean slate.
const TAP_SLOP = 6; // pixels a press may wander and still count as a tap
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function createGestures(handlers) {
  const points = new Map(); // pointerId -> {x, y}
  let mode = null; // { kind: 'press', ... } | { kind: 'pinch', ... } | null

  const reset = () => { points.clear(); mode = null; };
  const forget = event => {
    points.delete(event.pointerId);
    if (!points.size || (mode?.kind === 'press' && mode.id === event.pointerId)) mode = null;
    if (mode?.kind === 'pinch' && points.size < 2) mode = null;
  };

  return {
    down(event) {
      if (event.isPrimary) reset();
      if (points.size >= 2) return; // a third finger plays no part
      points.set(event.pointerId, { x: event.x, y: event.y });
      if (points.size === 2) {
        const [[idA, pointA], [idB, pointB]] = [...points.entries()];
        mode = { kind: 'pinch', ids: [idA, idB], d: Math.max(1, dist(pointA, pointB)) };
      } else mode = { kind: 'press', id: event.pointerId, x: event.x, y: event.y, last: { x: event.x, y: event.y }, moved: false, ev: event };
    },
    move(event) {
      if (!points.has(event.pointerId)) { if (!points.size) handlers.hover?.({ x: event.x, y: event.y }, event); return; }
      points.set(event.pointerId, { x: event.x, y: event.y });
      if (mode?.kind === 'pinch') {
        const [pointA, pointB] = mode.ids.map(id => points.get(id));
        if (!pointA || !pointB) return;
        const distance = Math.max(1, dist(pointA, pointB));
        handlers.pinch?.((pointA.x + pointB.x) / 2, (pointA.y + pointB.y) / 2, distance / mode.d);
        mode.d = distance;
      } else if (mode?.kind === 'press' && mode.id === event.pointerId) {
        if (!mode.moved && dist(mode, event) > TAP_SLOP) { mode.moved = true; handlers.panStart?.(); }
        if (mode.moved) { handlers.pan?.(event.x - mode.last.x, event.y - mode.last.y); mode.last = { x: event.x, y: event.y }; }
      }
    },
    up(event) {
      if (!points.has(event.pointerId)) return;
      const tap = mode?.kind === 'press' && mode.id === event.pointerId && !mode.moved ? mode.ev : null;
      const wasPinch = mode?.kind === 'pinch';
      forget(event);
      if (wasPinch) mode = null; // the finger left behind after a pinch neither pans nor taps
      if (tap) handlers.tap?.({ x: event.x, y: event.y }, tap);
    },
    cancel: forget,
    lost: forget,
    reset,
    get active() { return points.size; },
  };
}
