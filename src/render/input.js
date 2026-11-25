// The map's pointer input: taps (and right clicks), drags that pan, two-finger pinches and the wheel that zoom,
// mouse hover; turned into calls to the handlers the game screen sets (scene.on).
import { createGestures } from './gestures.js';

export function wireInput({ app, camera, handlers }) {
  const { zoomAt, panBy, toTile } = camera;
  const canvas = app.canvas;
  canvas.style.touchAction = 'none';
  const local = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const gestures = createGestures({
    tap: (p, ev) => { const t = toTile(p.x, p.y); if (t) (ev.button === 2 ? handlers.rightClick : handlers.click)(t, ev.pointerType); },
    panStart: () => { canvas.style.cursor = 'grabbing'; handlers.panStart?.(); },
    pan: (dx, dy) => panBy(dx, dy),
    pinch: (cx, cy, f) => zoomAt(cx, cy, f),
    hover: (p, ev) => { if (ev.pointerType === 'mouse') handlers.hover(toTile(p.x, p.y)); },
  });
  const ptr = e => ({ pointerId: e.pointerId, isPrimary: e.isPrimary, button: e.button, pointerType: e.pointerType, ...local(e) });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointerdown', e => { try { canvas.setPointerCapture(e.pointerId); } catch {} gestures.down(ptr(e)); });
  canvas.addEventListener('pointermove', e => gestures.move(ptr(e)));
  canvas.addEventListener('pointerup', e => { gestures.up(ptr(e)); if (!gestures.active) canvas.style.cursor = ''; });
  canvas.addEventListener('pointercancel', e => gestures.cancel(ptr(e)));
  canvas.addEventListener('lostpointercapture', e => gestures.lost(ptr(e)));
  canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') handlers.hover(null); });
  // a lift that happens over another element (a dialog that just opened) still ends the pointer
  window.addEventListener('pointerup', e => gestures.lost(ptr(e)));
  window.addEventListener('blur', () => gestures.reset());
  canvas.addEventListener('wheel', e => { e.preventDefault(); const p = local(e); zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });

}
