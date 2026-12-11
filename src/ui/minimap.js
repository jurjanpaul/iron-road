// The minimap: the whole map with track, stations, trains and the view; click or drag it to move there.
import { $, hex } from './common.js';
import { rivalOf, openStations } from '../game.js';
import { S } from '../render/scene.js';
import { YOU } from '../world.js';
import { tileIndex } from '../grid.js';

export function createMinimap({ game, scene, terrain, signal }) {
  const sig = { signal };
  const mini = $('#minimap');
  const mctx = mini.getContext('2d');
  const trackLayer = { canvas: document.createElement('canvas'), version: -1, k: 0 };
  // The whole map, letterboxed into the minimap box whatever its shape.
  function miniFit() {
    const w = mini.clientWidth || 260, maxH = 200;
    const W = game.world.w * S, H = game.world.h * S;
    const scale = Math.min(w / W, maxH / H);
    const h = Math.round(Math.min(maxH, H * (w / W)));
    return { w, h, scale, ox: (w - W * scale) / 2, oy: (h - H * scale) / 2 };
  }
  function renderMini() {
    const { w, h, scale, ox, oy } = miniFit();
    if (mini.width !== w * 2 || mini.height !== h * 2) { mini.width = w * 2; mini.height = h * 2; mini.style.height = `${h}px`; }
    mctx.setTransform(2, 0, 0, 2, 0, 0);
    mctx.fillStyle = '#10171a'; mctx.fillRect(0, 0, w, h);
    mctx.translate(ox, oy);
    mctx.drawImage(terrain.mini, 0, 0, game.world.w * S * scale, game.world.h * S * scale);
    const tileSize = scale * S;
    mctx.fillStyle = '#2b2418';
    const { world } = game;
    if (trackLayer.version !== game.trackVersion || trackLayer.k !== tileSize) {
      // redraw the minimap's rails only when the track changed
      trackLayer.canvas.width = Math.ceil(world.w * tileSize * 2); trackLayer.canvas.height = Math.ceil(world.h * tileSize * 2);
      const tctx = trackLayer.canvas.getContext('2d');
      tctx.scale(2, 2);
      for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) {
        const i = tileIndex(world, x, y);
        if (!world.track[i]) continue;
        const owner = world.trackOwner[i];
        tctx.fillStyle = owner === YOU || owner === 255 ? '#2b2418' : hex(rivalOf(game, owner)?.color ?? 0x2b2418);
        tctx.fillRect(x * tileSize, y * tileSize, tileSize, tileSize);
      }
      trackLayer.version = game.trackVersion; trackLayer.k = tileSize;
    }
    mctx.drawImage(trackLayer.canvas, 0, 0, world.w * tileSize, world.h * tileSize);
    for (const station of openStations(game)) { mctx.fillStyle = station.owner ? hex(rivalOf(game, station.owner).color) : '#f0c75e'; mctx.fillRect(station.x * tileSize - 1.5, station.y * tileSize - 1.5, tileSize + 3, tileSize + 3); }
    mctx.fillStyle = '#ffffff';
    for (const train of game.trains) { const head = scene.trainHead(train.id); if (head) { mctx.beginPath(); mctx.arc(head.x * scale, head.y * scale, 2.2, 0, 7); mctx.fill(); } }
    const view = scene.viewport();
    mctx.strokeStyle = 'rgba(255,248,225,0.95)'; mctx.lineWidth = 1.2;
    mctx.strokeRect(view.x * scale, view.y * scale, view.w * scale, view.h * scale);
  }
  const miniJump = event => {
    const rect = mini.getBoundingClientRect();
    const { scale, ox, oy } = miniFit();
    scene.centerOn((event.clientX - rect.left - ox) / scale, (event.clientY - rect.top - oy) / scale);
  };
  mini.addEventListener('pointerdown', event => { miniJump(event); mini.setPointerCapture(event.pointerId); mini.onpointermove = miniJump; }, sig);
  mini.addEventListener('pointerup', () => (mini.onpointermove = null), sig);
  return { render: renderMini };
}
