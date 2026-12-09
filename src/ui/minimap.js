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
    const k = scale * S;
    mctx.fillStyle = '#2b2418';
    const { world } = game;
    if (trackLayer.version !== game.trackVersion || trackLayer.k !== k) {
      // redraw the minimap's rails only when the track changed
      trackLayer.canvas.width = Math.ceil(world.w * k * 2); trackLayer.canvas.height = Math.ceil(world.h * k * 2);
      const tctx = trackLayer.canvas.getContext('2d');
      tctx.scale(2, 2);
      for (let y = 0; y < world.h; y++) for (let x = 0; x < world.w; x++) {
        const i = tileIndex(world, x, y);
        if (!world.track[i]) continue;
        const o = world.trackOwner[i];
        tctx.fillStyle = o === YOU || o === 255 ? '#2b2418' : hex(rivalOf(game, o)?.color ?? 0x2b2418);
        tctx.fillRect(x * k, y * k, k, k);
      }
      trackLayer.version = game.trackVersion; trackLayer.k = k;
    }
    mctx.drawImage(trackLayer.canvas, 0, 0, world.w * k, world.h * k);
    for (const s of openStations(game)) { mctx.fillStyle = s.owner ? hex(rivalOf(game, s.owner).color) : '#f0c75e'; mctx.fillRect(s.x * k - 1.5, s.y * k - 1.5, k + 3, k + 3); }
    mctx.fillStyle = '#ffffff';
    for (const t of game.trains) { const hd = scene.trainHead(t.id); if (hd) { mctx.beginPath(); mctx.arc(hd.x * scale, hd.y * scale, 2.2, 0, 7); mctx.fill(); } }
    const v = scene.viewport();
    mctx.strokeStyle = 'rgba(255,248,225,0.95)'; mctx.lineWidth = 1.2;
    mctx.strokeRect(v.x * scale, v.y * scale, v.w * scale, v.h * scale);
  }
  const miniJump = e => {
    const r = mini.getBoundingClientRect();
    const { scale, ox, oy } = miniFit();
    scene.centerOn((e.clientX - r.left - ox) / scale, (e.clientY - r.top - oy) / scale);
  };
  mini.addEventListener('pointerdown', e => { miniJump(e); mini.setPointerCapture(e.pointerId); mini.onpointermove = miniJump; }, sig);
  mini.addEventListener('pointerup', () => (mini.onpointermove = null), sig);
  return { render: renderMini };
}
