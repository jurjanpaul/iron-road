// Profiles a busy railway: many trains on a few lines at full speed; prints the hottest functions.
import { PAGE, launch, startGame } from '../browser.mjs';
const N = +(process.env.TRAINS ?? 30);
const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto(PAGE);
await startGame(p, { pause: false });
await p.evaluate(async n => {
  const { game, scene } = window.__game;
  const m = window.__game.api;
  const cs = game.world.cities.filter(c => c.size >= 2);
  const pairs = [];
  for (const a of cs) for (const c of cs) { const d = Math.hypot(a.x - c.x, a.y - c.y); if (a !== c && d > 12 && d < 22) pairs.push([a, c]); }
  for (const [a, c] of pairs.slice(0, 8)) {
    if (!game.stations.length) m.placeStation(game, a.x, a.y);
    const from = game.stations.find(s => s.x === a.x && s.y === a.y) ?? game.stations[0];
    const path = m.findBuildPath(game.world, from, c);
    if (path && m.layTrack(game, path).ok && !game.stations.some(s => s.x === c.x && s.y === c.y)) m.placeStation(game, c.x, c.y);
  }
  game.cash = 1e9;
  for (let k = 0; k < n; k++) {
    const s = game.stations, i = k % (s.length - 1);
    m.buyTrain(game, m.availableLocos(game).at(-1).id, ['mail', 'passengers', 'passengers', 'coal'], [s[0].id, s[i + 1].id]);
  }
  scene.redrawTrack(); scene.redrawStations();
  scene.centerOn((game.stations[0].x + 0.5) * 32, (game.stations[0].y + 0.5) * 32, 0.7);
}, N);
await p.click('#speed [data-speed="2"]');
await p.waitForTimeout(1500);
const cdp = await p.context().newCDPSession(p);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.start');
const frames = await p.evaluate(() => new Promise(res => { let n = 0; const t0 = performance.now(); const f = () => { n++; performance.now() - t0 < 4000 ? requestAnimationFrame(f) : res(n / 4); }; requestAnimationFrame(f); }));
const { profile } = await cdp.send('Profiler.stop');
const self = {}, byId = Object.fromEntries(profile.nodes.map(n => [n.id, n]));
profile.samples.forEach((s, i) => { const n = byId[s]; const k = `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber}`; self[k] = (self[k] ?? 0) + (profile.timeDeltas[i] ?? 0); });
const total = Object.values(self).reduce((a, b) => a + b, 0);
console.log(`${N} trains, ${await p.evaluate(() => window.__game.game.stations.length)} stations, ${frames.toFixed(1)} fps`);
Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14).forEach(([k, v]) => console.log(`${(100 * v / total).toFixed(1).padStart(5)}%  ${k}`));
await b.close();
