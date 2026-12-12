import { test } from 'node:test';
import assert from 'node:assert/strict';
import { samplePiece, routePolyline, pointAt } from '../src/render/geometry.js';
import { tilePieces } from '../src/trackshape.js';

const TILE = 32;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test('straight-through tile is one straight piece edge to edge', () => {
  const pieces = tilePieces((1 << 2) | (1 << 6)); // E + W
  assert.equal(pieces.length, 1);
  assert.equal(pieces[0].kind, 'line');
});

test('a 45° bend becomes a single curve; dead ends stay stubs', () => {
  const bend = tilePieces((1 << 0) | (1 << 3)); // N + SE
  assert.deepEqual(bend.map(piece => piece.kind), ['curve']);
  const stub = tilePieces(1 << 2);
  assert.deepEqual(stub.map(piece => piece.kind), ['stub']);
});

test('hairpins are not drawn as curves', () => {
  const sharp = tilePieces((1 << 0) | (1 << 2)); // N + E: a 90° corner
  assert.ok(sharp.every(piece => piece.kind !== 'curve'));
});

test('curve samples start and end on tile edges', () => {
  const [piece] = tilePieces((1 << 0) | (1 << 3));
  const pts = samplePiece(piece, 3, 2, TILE, 8);
  const [sx, sy] = pts[0], [ex, ey] = pts.at(-1);
  const cx = 3.5 * TILE, cy = 2.5 * TILE;
  const ends = [[cx, cy - TILE / 2], [cx + TILE / 2, cy + TILE / 2]];
  const onEnd = (x, y) => ends.some(([endX, endY]) => near(x, endX) && near(y, endY));
  assert.ok(onEnd(sx, sy) && onEnd(ex, ey));
});

test('route polyline runs centre to centre with monotonic length', () => {
  const poly = routePolyline([[0, 0], [1, 0], [2, 1], [3, 2]], TILE);
  assert.deepEqual(poly.pts[0], [0.5 * TILE, 0.5 * TILE]);
  assert.deepEqual(poly.pts.at(-1), [3.5 * TILE, 2.5 * TILE]);
  for (let i = 1; i < poly.cum.length; i++) assert.ok(poly.cum[i] >= poly.cum[i - 1]);
  assert.ok(poly.length > 2.5 * TILE && poly.length < 4 * TILE);
});

test('pointAt interpolates position and heading, extrapolating behind the start', () => {
  const poly = routePolyline([[0, 0], [1, 0], [2, 0]], TILE);
  const mid = pointAt(poly, poly.length / 2);
  assert.ok(near(mid.x, 1.5 * TILE, 1e-3) && near(mid.y, 0.5 * TILE, 1e-3));
  assert.ok(near(mid.angle, 0, 1e-6));
  const behind = pointAt(poly, -10);
  assert.ok(near(behind.x, 0.5 * TILE - 10, 1e-3));
});

import { extendTrail } from '../src/render/geometry.js';

test('a new train starts with no trail: wagons behind the engine are still inside the station', () => {
  const trail = extendTrail(null, routePolyline([[0, 0], [1, 0], [2, 0], [3, 0]], TILE));
  assert.equal(trail.legStart, 0);
  assert.equal(trail.hiddenBefore, 0, 'anything behind the starting point is inside the station');
});

test('reversing folds the train over itself instead of jumping', () => {
  const out = routePolyline([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]], TILE);
  const back = routePolyline([[4, 0], [3, 0], [2, 0], [1, 0], [0, 0]], TILE);
  let trail = extendTrail(null, out);
  trail = extendTrail(trail, back);
  assert.ok(Math.abs(trail.legStart - out.length) < 1e-6, 'the old journey is kept behind the new one');
  const station = 4.5 * TILE;
  const head = pointAt(trail, trail.legStart + 20); // engine 20px out on the way back
  const wagon = pointAt(trail, trail.legStart - 20); // a wagon still finishing the run in
  assert.ok(Math.abs(head.x - (station - 20)) < 1e-6, 'engine heads back west');
  assert.ok(Math.abs(wagon.x - (station - 20)) < 1e-6, 'wagon is on the same stretch, still arriving');
  assert.ok(Math.abs(head.angle - Math.PI) < 1e-6 && Math.abs(wagon.angle) < 1e-6, 'facing opposite ways: folded');
  assert.equal(trail.hiddenBefore, 0, 'still remembers where the train was born');
});

test('the trail keeps only as much history as a train can need', () => {
  const long = routePolyline(Array.from({ length: 40 }, (_, k) => [k, 0]), TILE);
  let trail = extendTrail(null, long);
  trail = extendTrail(trail, routePolyline([[39, 0], [39, 1], [39, 2]], TILE), 300);
  assert.ok(Math.abs(trail.legStart - 300) < 1e-6, 'keeps 300px of the old leg');
  assert.equal(trail.hiddenBefore, -Infinity, 'its birthplace is long gone, so nothing is hidden');
  const point = pointAt(trail, 0);
  assert.ok(Math.abs(point.x - (39.5 * TILE - 300)) < 1e-6, 'history begins 300px back along the line');
});

import { stationAngle } from '../src/trackshape.js';
const bit = (...ds) => ds.reduce((bits, dir) => bits | (1 << dir), 0);
const deg = radians => Math.round((radians * 180) / Math.PI);

test('a station lies along the track through its square', () => {
  assert.equal(deg(stationAngle(0)), 0, 'no track yet: horizontal');
  assert.equal(deg(stationAngle(bit(2, 6))), 0, 'east-west');
  assert.equal(deg(stationAngle(bit(0, 4))), 90, 'north-south');
  assert.equal(deg(stationAngle(bit(3, 7))), 45, 'NW-SE diagonal (screen y points down)');
  assert.equal(deg(stationAngle(bit(1, 5))), -45, 'NE-SW diagonal');
});

test('on a bend or a dead end a station follows the track as well as it can', () => {
  assert.equal(deg(stationAngle(bit(6, 3))), 23, 'W to SE: halfway between the two');
  assert.equal(deg(stationAngle(bit(5))), -45, 'dead end towards SW');
  assert.equal(deg(stationAngle(bit(4))), 90, 'dead end towards S');
});

test('at a junction the straight line through the square wins', () => {
  assert.equal(deg(stationAngle(bit(0, 4, 3))), 90);
});
