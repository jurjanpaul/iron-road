// Every engine as drawn on the map, from above, with its tender, beside its picture from the dialogs (engines.mjs).
import { Application, Graphics, Container } from 'pixi.js';
import { drawEngine, drawEngineTender, engineLength, tenderLength } from '../../src/render/vehicles.js';
import { locoArt } from '../../src/render/locoart.js';
import { LOCOS, LOCOS_GB, LOCOS_EU } from '../../src/rules.js';

const ALL = [...LOCOS, ...LOCOS_GB, ...LOCOS_EU], ZOOM = 7, ROW = 16;
(async () => {
const app = new Application();
await app.init({ width: 64 * ZOOM, height: ALL.length * ROW * ZOOM, background: 0x9fb36a, antialias: true });
const list = document.createElement('div');
list.style.cssText = 'display:flex;gap:12px;align-items:flex-start';
const pics = document.createElement('div');
document.body.append(list); list.append(app.canvas, pics);
ALL.forEach((loco, k) => {
  const row = new Container(); row.position.set(0, (k + 0.5) * ROW * ZOOM); row.scale.set(ZOOM);
  const engine = new Graphics(); drawEngine(engine, loco);
  const tender = new Graphics(); drawEngineTender(tender, loco);
  const el = engineLength(loco) / 1.2, tl = tenderLength(loco) / 1.2;
  engine.position.set(6 + tl + 1.5 + el / 2, 0); tender.position.set(6 + tl / 2, 0);
  row.addChild(tender, engine); app.stage.addChild(row);
  const caption = document.createElement('div');
  caption.style.cssText = `height:${ROW * ZOOM}px;display:flex;align-items:center;gap:8px;font:14px sans-serif`;
  caption.innerHTML = `${locoArt(loco).replace('<svg', '<svg height="80"')}<span>${loco.name}</span>`;
  pics.append(caption);
});
window.done = true;
})();
