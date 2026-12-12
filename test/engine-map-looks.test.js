// Each engine on the map looks like itself, from above: drawn from the same look as its picture in the dialogs
// (locoart.js LOCO_LOOKS): its colours, chimney, domes, cab and tender, or an electric or diesel's body and shape.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawEngine, drawEngineTender, engineLength, tenderLength } from '../src/render/vehicles.js';
import { LOCO_LOOKS } from '../src/render/locoart.js';
import { LOCOS, LOCOS_GB, LOCOS_EU } from '../src/rules.js';

const ALL = [...LOCOS, ...LOCOS_GB, ...LOCOS_EU];

// a stand-in for a Pixi Graphics: records what is drawn, and in which colours
function recorder() {
  const calls = [], colours = new Set();
  const gfx = new Proxy({}, {
    get: (_, name) => (...args) => {
      calls.push([name, ...args.map(arg => (typeof arg === 'number' ? Math.round(arg * 10) / 10 : arg))]);
      if (name === 'fill' || name === 'stroke') {
        const colour = typeof args[0] === 'object' ? args[0].color : args[0];
        if (colour !== undefined) colours.add(colour);
      }
      return gfx;
    },
  });
  return { gfx, calls, colours };
}
const hexOf = hex => parseInt(hex.slice(1), 16);

test('every engine has a look, and a map drawing of its own: no two alike', () => {
  const seen = new Map();
  for (const loco of ALL) {
    assert.ok(LOCO_LOOKS[loco.id], loco.id);
    const drawn = recorder();
    drawEngine(drawn.gfx, loco);
    assert.ok(drawn.calls.length > 5, `${loco.id} is drawn`);
    const sig = JSON.stringify(drawn.calls);
    assert.ok(!seen.has(sig), `${loco.id} looks just like ${seen.get(sig)}`);
    seen.set(sig, loco.id);
  }
});

test('in its own colours: a steam engine its boiler and tender, an electric or diesel its body', () => {
  for (const loco of ALL) {
    const look = LOCO_LOOKS[loco.id], drawn = recorder();
    drawEngine(drawn.gfx, loco);
    const main = look.special === 'modern' ? look.body : look.colors.boiler;
    assert.ok(drawn.colours.has(hexOf(main)), `${loco.id}: ${main}`);
    const tender = recorder();
    drawEngineTender(tender.gfx, loco);
    if ((loco.traction ?? 'steam') === 'steam') {
      assert.ok(tender.calls.length > 0, `${loco.id} has a tender`);
      const tc = look.special === 'modern' ? look.body : look.colors.tender;
      assert.ok(tender.colours.has(hexOf(tc)), `${loco.id} tender: ${tc}`);
    } else assert.equal(tenderLength(loco), 0, `${loco.id}: no tender`);
  }
});

test('a bigger tender is longer; engines and tenders have lengths for spacing the train', () => {
  const planet = LOCOS_GB.find(loco => loco.id === 'planet'), american = LOCOS.find(loco => loco.id === 'american');
  assert.ok(tenderLength(american) > tenderLength(planet));
  for (const loco of ALL) assert.ok(engineLength(loco) > 10, loco.id);
});
