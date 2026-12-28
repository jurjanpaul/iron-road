// The names at the ends of the Stock market chart's lines: each readable, none below the axis.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { namesApart } from '../src/sharechart.js';

const FLOOR = 204, end = (x, y, name = 'Hollandsche') => ({ x, y, name });
const ys = ends => namesApart(ends, FLOOR).map(({ y }) => y);

test('names beside each other in height are nudged apart, downwards', () => assert.deepEqual(ys([end(400, 50), end(400, 55), end(400, 100)]), [50, 63, 100]));
test('at the axis they go up instead: none below it', () => assert.deepEqual(ys([end(400, 195), end(400, 200), end(400, 204)]), [178, 191, 204]));
test('names that end elsewhere along the axis (railroads dissolved long ago) stay where their lines end', () => assert.deepEqual(ys([end(80, 204), end(240, 204), end(400, 204)]), [204, 204, 204]));
test('but not through a name they would reach', () => assert.deepEqual(ys([end(350, 203), end(400, 204)]), [191, 204]));
