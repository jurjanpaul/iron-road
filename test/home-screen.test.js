// On an iPhone, a page saved to the Home Screen draws below the status bar but tells a frame inside it that it
// reaches the screen's top: the frame's bottom then lies that much below the screen. The game cannot measure the
// status bar from inside a frame, so it knows it per screen size (the top safe area, the larger where phones differ).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeScreenCut } from '../src/ui/home-screen.js';

const at = (w, h, more = {}) => homeScreenCut({ framed: true, standalone: true, width: w, height: h, portrait: true, ...more });

test('iPhones with a home button: 20pt', () => {
  for (const [w, h] of [[320, 568], [375, 667], [414, 736]]) assert.equal(at(w, h), 20, `${w}×${h}`);
});
test('iPhones with a notch or the Dynamic Island, by screen size', () => {
  assert.equal(at(375, 812), 50); // X, XS, 11 Pro 44; 12 and 13 mini 50
  assert.equal(at(414, 896), 48); // XR, 11 48; XS Max, 11 Pro Max 44
  assert.equal(at(390, 844), 47);
  assert.equal(at(428, 926), 47);
  assert.equal(at(393, 852), 59);
  assert.equal(at(430, 932), 59);
  assert.equal(at(402, 874), 62);
  assert.equal(at(440, 956), 62);
});
test('a screen size not in the table: a tall phone gets the largest known, a short one 20', () => {
  assert.equal(at(420, 912), 62);
  assert.equal(at(360, 640), 20);
});
test('nothing hidden outside a Home Screen frame, or turned sideways', () => {
  assert.equal(at(375, 667, { framed: false }), 0);
  assert.equal(at(375, 667, { standalone: false }), 0);
  assert.equal(at(375, 667, { portrait: false }), 0);
});
