// The map's pointer input: taps (and right clicks), drags that pan, two-finger pinches and the wheel that zoom,
// mouse hover; turned into calls to the handlers the game screen sets (scene.on).
import { createGestures } from './gestures.js';

export function wireInput({ app, camera, handlers }) {
  const { zoomAt, panBy, toTile } = camera;
  const canvas = app.canvas;
  canvas.style.touchAction = 'none';
  const local = event => { const rect = canvas.getBoundingClientRect(); return { x: event.clientX - rect.left, y: event.clientY - rect.top }; };
  const gestures = createGestures({
    tap: (point, event) => { const tile = toTile(point.x, point.y); if (tile) (event.button === 2 ? handlers.rightClick : handlers.click)(tile, event.pointerType); },
    panStart: () => { canvas.style.cursor = 'grabbing'; handlers.panStart?.(); },
    pan: (dx, dy) => panBy(dx, dy),
    pinch: (cx, cy, factor) => zoomAt(cx, cy, factor),
    hover: (point, event) => { if (event.pointerType === 'mouse') handlers.hover(toTile(point.x, point.y)); },
  });
  const ptr = event => ({ pointerId: event.pointerId, isPrimary: event.isPrimary, button: event.button, pointerType: event.pointerType, ...local(event) });
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('pointerdown', event => { try { canvas.setPointerCapture(event.pointerId); } catch {} gestures.down(ptr(event)); });
  canvas.addEventListener('pointermove', event => gestures.move(ptr(event)));
  canvas.addEventListener('pointerup', event => { gestures.up(ptr(event)); if (!gestures.active) canvas.style.cursor = ''; });
  canvas.addEventListener('pointercancel', event => gestures.cancel(ptr(event)));
  canvas.addEventListener('lostpointercapture', event => gestures.lost(ptr(event)));
  canvas.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') handlers.hover(null); });
  // a lift that happens over another element (a dialog that just opened) still ends the pointer
  window.addEventListener('pointerup', event => gestures.lost(ptr(event)));
  window.addEventListener('blur', () => gestures.reset());
  canvas.addEventListener('wheel', event => { event.preventDefault(); const point = local(event); zoomAt(point.x, point.y, Math.exp(-event.deltaY * 0.0015)); }, { passive: false });

}
