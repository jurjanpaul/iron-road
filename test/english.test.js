// The simulation speaks the same English as ever: its news, its refusals, its names (test/english/simulation.txt).
// The screens' English: test/e2e/english.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sameEnglish, difference } from './english/golden.js';
import { createGame } from '../src/game.js';
import { encodeGame, decodeGame, encodeSaveFile, decodeSaveFile } from '../src/save.js';
import { simulationLines } from './english/simulation.js';

test('the news, the refusals and the names are word for word as they were', async () => {
  sameEnglish('simulation', [...simulationLines(), ...await savesRefused()]);
});

// why a saved game is refused, where the tours of the screens do not come (test/e2e/english-business.mjs)
async function savesRefused() {
  const why = async refused => { try { await refused(); } catch (error) { return `saved game refused: ${error.message}`; } throw new Error('not refused'); };
  const current = (await encodeGame(createGame({ seed: 'english' }))).slice(0, 6), before = current.replace(/\d/, digit => digit - 1);
  return Promise.all([() => decodeGame('nonsense'), () => decodeGame(before), () => encodeSaveFile('nonsense'), () => decodeSaveFile(Uint8Array.of(1, 2, 3, 4))].map(why));
}

test('a difference is told screen by screen: what is gone, what is new, what has moved', () => {
  const before = ['## A', 'one', 'two', '## B', 'three', 'four'];
  assert.deepEqual(difference(before, before), []);
  assert.deepEqual(difference(before, ['## A', 'one', '2', '## B', 'four', 'three']), ['## A', '− two', '+ 2', '## B', '(the same lines in another order)']);
  assert.deepEqual(difference(before, ['## A', 'one', 'two', '## C']), ['## B', '− (this screen is gone)', '− three', '− four', '## C', '+ (a new screen)']);
});
