// A rate war lost: the loser's track round the station is cleared on the map too. A rival's lines meeting at
// Edinburgh (with triangles to the west, a loop and a dead-end branch near the station) lose it to your line from
// Berwick: the loop, the branch and its lines into the station disappear from the map; its ways between Glasgow,
// Perth and Dumfries stay. Screenshots before and after: shots/war-cleanup-before.png, -after.png.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1000, height: 760 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p, { map: 'gb' });
await closeModals(p);
const setUp = await p.evaluate(() => {
  const { game: g, api } = window.__game, w = g.world;
  const city = n => w.cities.find(c => c.name === n);
  const st = (c, owner) => { for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const s = api.placeStation(g, c.x + dx, c.y + dy, owner); if (s.ok) return s.station; } throw new Error(`no site near ${c.name}`); };
  const r = api.addRival(g, { cash: 1e8 });
  const lay = (a, b, opts = {}) => { const path = api.findBuildPath(w, a, b, r.id, { reuse: true, ...opts }); if (!path || !api.layTrack(g, path, r.id).ok) throw new Error('no way'); };
  const E = st(city('Edinburgh'), r.id);
  lay(E, city('Glasgow')); const G = st(city('Glasgow'), r.id);
  lay(E, city('Perth')); const P = st(city('Perth'), r.id);
  lay(E, city('Dumfries')); const D = st(city('Dumfries'), r.id);
  lay(G, P); lay(G, D);
  lay(E, { x: 34, y: 57 }, { reuse: false });
  const spur = [{ x: 40, y: 48 }, { x: 40, y: 49 }, { x: 41, y: 50 }, { x: 39, y: 47 }].find(t => api.findBuildPath(w, E, t, r.id, { reuse: true }));
  lay(E, spur);
  g.cash = 1e8;
  const B = st(city('Berwick'), 0);
  const war = api.layTrack(g, api.findBuildPath(w, B, E, 0), 0);
  r.cash = 0;
  const S = 32; window.__game.scene.centerOn((E.x - 3) * S, (E.y + 3) * S, 1.5);
  const owned = () => w.trackOwner.reduce((n, o) => n + (o === r.id), 0);
  return { rateWar: !!war.rateWar, E: E.id, r: r.id, spur: spur.y * w.w + spur.x, before: owned() };
});
assert.ok(setUp.rateWar, 'a rate war over Edinburgh');
await closeModals(p);
await p.waitForTimeout(800);
await p.screenshot({ path: 'shots/war-cleanup-before.png' });

// a year in, and you have done far better: the war ends at the month's end
await p.evaluate(() => { const { game: g, advance } = window.__game; const w = g.rateWars[0]; w.score = [1e6, 0]; w.months = 11; for (let k = 0; k < 3 && g.rateWars.length; k++) advance(g, 31); });
await closeModals(p);
await p.waitForTimeout(800);
const after = await p.evaluate(({ E, r, spur }) => {
  const { game: g } = window.__game, w = g.world;
  return { owner: g.stations[E].owner, spur: w.trackOwner[spur], left: w.trackOwner.reduce((n, o) => n + (o === r), 0) };
}, setUp);
assert.equal(after.owner, 0, 'Edinburgh is yours');
assert.equal(after.spur, 255, 'the dead-end branch is gone');
assert.ok(after.left < setUp.before, `less of its track (${after.left} of ${setUp.before} squares)`);
await p.screenshot({ path: 'shots/war-cleanup-after.png' });
assert.deepEqual(errors, []);
await b.close();
console.log('ok');
