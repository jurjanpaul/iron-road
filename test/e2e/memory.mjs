// Memory stays flat however often the map is redrawn: old drawings are destroyed, not just removed.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals } from '../browser.mjs';
const b = await launch(['--js-flags=--expose-gc']);
const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
await p.goto(PAGE);
await startGame(p);
// a big game: twenty years of rivals building
// (failing rivals are kept in business, so that the network grows as big as it can: this is about memory)
await p.evaluate(() => { const { game, advance } = window.__game; for (let y = 0; y < 20; y++) { advance(game, 360); for (const r of game.rivals) r.lowMonths = 0; } game.news.length = 0; });
await closeModals(p, { max: 80, wait: 20 });
const cdp = await p.context().newCDPSession(p);
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(200); await cdp.send('HeapProfiler.collectGarbage'); return (await cdp.send('Runtime.getHeapUsage')).usedSize; };
const redraw = n => p.evaluate(n => { const { scene, game } = window.__game; for (let k = 0; k < n; k++) { game.trackVersion++; scene.redrawTrack(); scene.redrawStations(); } }, n);
const stats = () => p.evaluate(() => {
  const { scene, game } = window.__game;
  let alive = 0;
  const smoke = scene.app.stage.children[0].children.find(c => c.label === 'smoke'); // a pool of at most 260 puffs, reused: not a leak
  const count = o => { if (o === smoke) return; alive++; for (const c of o.children ?? []) count(c); };
  count(scene.app.stage);
  const r = scene.app.renderer;
  const list = m => Object.values(m?.items ?? {}).filter(Boolean);
  const bufs = list(r.buffer?._managedBuffers), texs = list(r.texture?._managedTextures);
  const mb = n => Math.round(n / 1e5) / 10;
  return {
    stations: game.stations.length, objects: alive, buffers: bufs.length, textures: texs.length,
    bufferMB: mb(bufs.reduce((n, b) => n + (b.data?.byteLength ?? 0), 0)),
    textureMB: mb(texs.reduce((n, t) => n + (t.pixelWidth ?? t.width ?? 0) * (t.pixelHeight ?? t.height ?? 0) * 4 * (t.autoGenerateMipmaps ? 1.33 : 1), 0)),
  };
});
await redraw(5);
// what drops out of the scene on a redraw must be destroyed, or its memory (GPU too) is never freed
const leaked = await p.evaluate(() => {
  const { scene, game } = window.__game;
  const all = o => [o, ...(o.children ?? []).flatMap(all)];
  const before = all(scene.app.stage);
  game.trackVersion++; scene.redrawTrack(); scene.redrawStations();
  const now = new Set(all(scene.app.stage));
  return before.filter(o => !now.has(o) && !o.destroyed).map(o => o.constructor.name);
});
console.log('removed but not destroyed:', leaked.length, [...new Set(leaked)].join(', '));
const kinds = () => p.evaluate(() => {
  const { scene } = window.__game; const m = {};
  const walk = (o, path) => { const k = path; m[k] = (m[k] ?? 0) + 1; (o.children ?? []).forEach((c, i) => walk(c, path.split('/').length < 3 ? `${path}/${i}` : path)); };
  walk(scene.app.stage, 'stage'); return m;
});
const k0 = await kinds();
const h0 = await heap(), s0 = await stats();
await redraw(60);
await p.waitForTimeout(500);
const h1 = await heap(), s1 = await stats();
const k1 = await kinds();
console.log('grew in:', Object.entries(k1).filter(([k, n]) => n !== k0[k]).map(([k, n]) => `${k} ${k0[k]}→${n}`).join(' '));
console.log(`${s0.stations} stations; scene objects ${s0.objects} → ${s1.objects}; GPU buffers ${s0.buffers} (${s0.bufferMB} MB) → ${s1.buffers} (${s1.bufferMB} MB); GPU textures ${s0.textures} (${s0.textureMB} MB) → ${s1.textures} (${s1.textureMB} MB); heap ${(h0 / 1e6).toFixed(1)} → ${(h1 / 1e6).toFixed(1)} MB`);
assert.equal(leaked.length, 0, 'everything a redraw removes is destroyed');
assert.equal(s1.objects, s0.objects, 'no drawings pile up in the scene');
assert.ok(s1.buffers <= s0.buffers + 2, 'no GPU buffers pile up');
assert.ok(s1.textures <= s0.textures + 2, 'no GPU textures pile up');
assert.ok(h1 - h0 < 4e6, `heap grew by ${((h1 - h0) / 1e6).toFixed(1)} MB over 60 redraws`);

// and with trains running for a while at fast speed: nothing piles up either
await p.evaluate(() => {
  const { game, api } = window.__game;
  // (the biggest rival still in business: failing ones fold; and the test's idle president is kept in office)
  const r = game.rivals.filter(x => x.active).sort((x, y) => api.stationsOf(game, y.id).length - api.stationsOf(game, x.id).length)[0];
  game.over = null; game.board.mood = 0;
  r.stock.holders = { 0: 60000 };
  api.takeOver(game, r.id);
  game.cash = 1e8;
  const own = game.stations.filter(s => s.owner === 0);
  const loco = api.availableLocos(game).at(-1).id;
  for (let k = 0; k < 10 && k + 1 < own.length; k++) api.buyTrain(game, loco, ['passengers', 'mail', 'coal'], [own[k].id, own[k + 1].id]);
  game.news.length = 0;
});
await closeModals(p, { max: 40, wait: 20 });
await p.evaluate(() => { const { scene, game } = window.__game; const s = game.stations.find(x => x.owner === 0); scene.centerOn((s.x + 0.5) * 32, (s.y + 0.5) * 32, 1); });
await p.click('#speed [data-speed="2"]');
const dismissAll = async () => { for (let i = 0; i < 10 && await p.locator('#modal:not([hidden]) [data-close]').count(); i++) await p.click('#modal [data-close]', { noWaitAfter: true }).catch(() => {}); };
for (let t = 0; t < 8; t++) { await p.waitForTimeout(1000); await dismissAll(); }
const t0 = await stats(), th0 = await heap();
for (let t = 0; t < 20; t++) { await p.waitForTimeout(1000); await dismissAll(); }
const t1 = await stats(), th1 = await heap();
console.log(`running trains: scene objects ${t0.objects} → ${t1.objects}; GPU buffers ${t0.buffers} → ${t1.buffers}; GPU textures ${t0.textures} → ${t1.textures}; heap ${(th0 / 1e6).toFixed(1)} → ${(th1 / 1e6).toFixed(1)} MB`);
assert.ok(t1.buffers <= t0.buffers + 6, 'no GPU buffers pile up while trains run');
// (textures for each kind of car, empty and loaded, are made once, when first needed: so compare two
// later moments for textures, when every kind running has been drawn)
for (let t = 0; t < 15; t++) { await p.waitForTimeout(1000); await dismissAll(); }
const t2 = await stats();
console.log(`later: GPU textures ${t1.textures} → ${t2.textures}`);
assert.ok(t2.textures <= t1.textures + 2, 'no GPU textures pile up while trains run');
assert.ok(th1 - th0 < 8e6, 'the heap stays put while trains run');

// a phone: the landscape counted with its smaller copies (the US drawn at 0.75), and no smoothing of edges (MSAA),
// which keeps a second, four-times-larger copy of the screen
const phone = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
await phone.goto(PAGE);
await startGame(phone, { map: 'us' });
const how = await phone.evaluate(() => ({ k: window.__game.terrain.k, aa: window.__game.scene.app.renderer.gl.getContextAttributes().antialias }));
assert.deepEqual(how, { k: 0.75, aa: false }, JSON.stringify(how));
assert.equal(await p.evaluate(() => window.__game.scene.app.renderer.gl.getContextAttributes().antialias), true, 'a computer keeps it');
console.log('memory ok');
await b.close();
