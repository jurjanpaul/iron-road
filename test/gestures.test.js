import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGestures } from '../src/render/gestures.js';

function rig() {
  const log = [];
  const g = createGestures({
    tap: (p, ev) => log.push(['tap', p.x, p.y, ev.button ?? 0]),
    pan: (dx, dy) => log.push(['pan', dx, dy]),
    panStart: () => log.push(['panStart']),
    pinch: (cx, cy, factor) => log.push(['pinch', Math.round(factor * 100) / 100]),
  });
  const ev = (id, x, y, extra = {}) => ({ pointerId: id, x, y, isPrimary: false, button: 0, pointerType: 'touch', ...extra });
  return { g, log, ev };
}

test('a tap is a tap; a drag pans', () => {
  const { g, log, ev } = rig();
  g.down(ev(1, 10, 10, { isPrimary: true })); g.up(ev(1, 11, 10));
  assert.deepEqual(log, [['tap', 11, 10, 0]]);
  log.length = 0;
  g.down(ev(2, 10, 10, { isPrimary: true })); g.move(ev(2, 40, 10)); g.up(ev(2, 40, 10));
  assert.deepEqual(log.map(l => l[0]), ['panStart', 'pan']);
});

test('two fingers pinch, and taps work again afterwards', () => {
  const { g, log, ev } = rig();
  g.down(ev(1, 0, 0, { isPrimary: true })); g.down(ev(2, 100, 0));
  g.move(ev(2, 200, 0));
  assert.deepEqual(log, [['pinch', 2]]);
  g.up(ev(2, 200, 0)); g.up(ev(1, 0, 0));
  log.length = 0;
  g.down(ev(3, 5, 5, { isPrimary: true })); g.up(ev(3, 5, 5));
  assert.deepEqual(log, [['tap', 5, 5, 0]]);
});

test('a finger whose lift was never reported cannot wedge the map', () => {
  const { g, log, ev } = rig();
  g.down(ev(1, 0, 0, { isPrimary: true })); // the browser never sends up or cancel for this one
  g.down(ev(2, 50, 50, { isPrimary: true })); g.up(ev(2, 50, 50)); // a new gesture starts fresh
  assert.deepEqual(log, [['tap', 50, 50, 0]]);
  log.length = 0;
  g.down(ev(3, 0, 0, { isPrimary: true })); g.down(ev(4, 100, 0)); g.move(ev(4, 50, 0));
  assert.deepEqual(log, [['pinch', 0.5]], 'pinch still works');
});

test('lost capture and cancel end a pointer; extra fingers are ignored', () => {
  const { g, log, ev } = rig();
  g.down(ev(1, 0, 0, { isPrimary: true })); g.lost(ev(1, 0, 0));
  g.down(ev(2, 0, 0)); g.cancel(ev(2, 0, 0));
  g.down(ev(3, 9, 9, { isPrimary: true })); g.up(ev(3, 9, 9));
  assert.deepEqual(log, [['tap', 9, 9, 0]]);
  log.length = 0;
  g.down(ev(5, 0, 0, { isPrimary: true })); g.down(ev(6, 100, 0)); g.down(ev(7, 300, 300));
  g.move(ev(6, 200, 0));
  assert.deepEqual(log, [['pinch', 2]], 'a third finger does not break the pinch');
});

test('mouse: right button passes through, hover moves report without a press', () => {
  const log = [];
  const g = createGestures({ tap: (p, ev) => log.push(['tap', ev.button]), hover: p => log.push(['hover', p.x]) });
  g.move({ pointerId: 1, x: 3, y: 3, pointerType: 'mouse' });
  g.down({ pointerId: 1, x: 3, y: 3, isPrimary: true, button: 2, pointerType: 'mouse' });
  g.up({ pointerId: 1, x: 3, y: 3, pointerType: 'mouse' });
  assert.deepEqual(log, [['hover', 3], ['tap', 2]]);
});
