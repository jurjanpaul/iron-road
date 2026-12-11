// The track on the map. Drawn in blocks of the map, each redrawn only when the track in it changes: one drawing of
// the whole network grew to tens of megabytes of graphics memory on a crowded map, all of it drawn again for every
// change (and on a phone not always given back). Three layers, so no block's ballast covers its neighbour's rails.
import { Container, Graphics } from 'pixi.js';
import { rivalOf } from '../game.js';
import { tilePieces } from '../trackshape.js';
import { samplePiece } from './geometry.js';
import { walk, offsetLine, strokePaths } from './paths.js';
import { S } from './units.js';
import { YOU } from '../world.js';
import { tileIndex } from '../grid.js';

const TRACK_BLOCK = 16;

export function createTrackLayer({ game, layer }) {
  const trackLayers = [new Container(), new Container(), new Container()]; // ballast and bridges; sleepers; rails
  layer.addChild(...trackLayers);
  const trackBlocks = new Map(); // block → { sig, parts: [Graphics ×3] }
  function blockSig(world, bx, by) {
    let sig = '';
    for (let y = by; y < Math.min(world.h, by + TRACK_BLOCK); y++) for (let x = bx; x < Math.min(world.w, bx + TRACK_BLOCK); x++) {
      const i = tileIndex(world, x, y), bits = world.track[i];
      if (bits) { const owner = world.trackOwner[i]; sig += `${i}:${bits}:${owner}:${owner === YOU ? '' : rivalOf(game, owner)?.color ?? ''};`; }
    }
    return sig;
  }
  function drawBlock(world, bx, by) {
    const ballast = [], bridges = [], rails = [], railsBy = new Map();
    for (let y = by; y < Math.min(world.h, by + TRACK_BLOCK); y++) for (let x = bx; x < Math.min(world.w, bx + TRACK_BLOCK); x++) {
      const i = tileIndex(world, x, y), bits = world.track[i];
      if (!bits) continue;
      const owner = world.trackOwner[i];
      if (!railsBy.has(owner)) railsBy.set(owner, []);
      for (const piece of tilePieces(bits)) {
        const pts = samplePiece(piece, x, y, S);
        (world.river[i] ? bridges : ballast).push(pts);
        rails.push(pts);
        railsBy.get(owner).push(pts);
      }
    }
    const [base, ties, top] = [new Graphics(), new Graphics(), new Graphics()];
    strokePaths(base, ballast, { width: S * 0.42, color: 0x8f846f, alpha: 0.55 });
    strokePaths(base, ballast, { width: S * 0.32, color: 0xb3a68c, alpha: 0.9 });
    strokePaths(base, bridges, { width: S * 0.5, color: 0x3a2a1a, alpha: 0.6 });
    strokePaths(base, bridges, { width: S * 0.4, color: 0x7a5a3a });
    strokePaths(base, bridges.flatMap(path => [offsetLine(path, S * 0.2), offsetLine(path, -S * 0.2)]), { width: 1.4, color: 0x3a2a1a });
    for (const pts of rails) walk(pts, 4.2, (x, y, angle) => {
      const dx = -Math.sin(angle) * S * 0.15, dy = Math.cos(angle) * S * 0.15;
      ties.moveTo(x - dx, y - dy).lineTo(x + dx, y + dy);
    });
    if (rails.length) ties.stroke({ width: 2, color: 0x5a3f2a });
    // your rails are steel-grey; a rival's are painted in its company colour
    for (const [owner, list] of railsBy) {
      const railLines = list.flatMap(path => [offsetLine(path, S * 0.075), offsetLine(path, -S * 0.075)]);
      const color = owner === YOU ? 0x34373c : rivalOf(game, owner)?.color ?? 0x34373c;
      strokePaths(top, railLines, { width: owner === YOU ? 1.7 : 2.2, color });
      strokePaths(top, railLines, { width: 0.6, color: 0xdfe2e6, alpha: owner === YOU ? 0.8 : 0.5 });
    }
    [base, ties, top].forEach((gfx, k) => trackLayers[k].addChild(gfx));
    return [base, ties, top];
  }
  let trackRedraws = 0; // blocks drawn (for tests)
  function redraw() {
    const { world } = game;
    for (let by = 0; by < world.h; by += TRACK_BLOCK) for (let bx = 0; bx < world.w; bx += TRACK_BLOCK) {
      const key = `${bx},${by}`, sig = blockSig(world, bx, by), old = trackBlocks.get(key);
      if ((old?.sig ?? '') === sig) continue;
      // destroyed with their drawings (context), so their memory, GPU too, is freed at once
      old?.parts.forEach(gfx => gfx.destroy({ context: true }));
      if (!sig) { trackBlocks.delete(key); continue; }
      trackBlocks.set(key, { sig, parts: drawBlock(world, bx, by) });
      trackRedraws++;
    }
  }
  return { redraw, redraws: () => ({ track: trackRedraws, trackBlocks: trackBlocks.size }) };
}
