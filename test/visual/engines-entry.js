// Every engine as drawn on the map, from above, with its tender, beside its picture from the dialogs (engines.mjs).
import { Application, Graphics, Container } from 'pixi.js';
import { drawEngine, drawEngineTender, engineLength, tenderLength } from '../../src/render/vehicles.js';
import { locoArt } from '../../src/render/locoart.js';
import { LOCOS, LOCOS_GB, LOCOS_EU } from '../../src/rules.js';

const ALL = [...LOCOS, ...LOCOS_GB, ...LOCOS_EU], Z = 7, ROW = 16;
(async () => {
const app = new Application();
await app.init({ width: 64 * Z, height: ALL.length * ROW * Z, background: 0x9fb36a, antialias: true });
const list = document.createElement('div');
list.style.cssText = 'display:flex;gap:12px;align-items:flex-start';
const pics = document.createElement('div');
document.body.append(list); list.append(app.canvas, pics);
ALL.forEach((loco, k) => {
  const row = new Container(); row.position.set(0, (k + 0.5) * ROW * Z); row.scale.set(Z);
  const e = new Graphics(); drawEngine(e, loco);
  const t = new Graphics(); drawEngineTender(t, loco);
  const el = engineLength(loco) / 1.2, tl = tenderLength(loco) / 1.2;
  e.position.set(6 + tl + 1.5 + el / 2, 0); t.position.set(6 + tl / 2, 0);
  row.addChild(t, e); app.stage.addChild(row);
  const d = document.createElement('div');
  d.style.cssText = `height:${ROW * Z}px;display:flex;align-items:center;gap:8px;font:14px sans-serif`;
  d.innerHTML = `${locoArt(loco).replace('<svg', '<svg height="80"')}<span>${loco.name}</span>`;
  pics.append(d);
});
window.done = true;
})();
