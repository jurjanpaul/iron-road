// Profiles a busy railway: many trains on a few lines at full speed; prints the hottest functions.
import { PAGE, launch, startGame } from '../browser.mjs';
const TRAINS = +(process.env.TRAINS ?? 30);
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
await page.goto(PAGE);
await startGame(page, { pause: false });
await page.evaluate(async count => {
  const { game, scene } = window.__game;
  const api = window.__game.api;
  const cs = game.world.cities.filter(city => city.size >= 2);
  const pairs = [];
  for (const city of cs) for (const other of cs) { const distance = Math.hypot(city.x - other.x, city.y - other.y); if (city !== other && distance > 12 && distance < 22) pairs.push([city, other]); }
  for (const [town, next] of pairs.slice(0, 8)) {
    if (!game.stations.length) api.placeStation(game, town.x, town.y);
    const from = game.stations.find(station => station.x === town.x && station.y === town.y) ?? game.stations[0];
    const path = api.findBuildPath(game.world, from, next);
    if (path && api.layTrack(game, path).ok && !game.stations.some(station => station.x === next.x && station.y === next.y)) api.placeStation(game, next.x, next.y);
  }
  game.cash = 1e9;
  for (let k = 0; k < count; k++) {
    const stations = game.stations, i = k % (stations.length - 1);
    api.buyTrain(game, api.availableLocos(game).at(-1).id, ['mail', 'passengers', 'passengers', 'coal'], [stations[0].id, stations[i + 1].id]);
  }
  scene.redrawTrack(); scene.redrawStations();
  scene.centerOn((game.stations[0].x + 0.5) * 32, (game.stations[0].y + 0.5) * 32, 0.7);
}, TRAINS);
await page.click('#speed [data-speed="2"]');
await page.waitForTimeout(1500);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable'); await cdp.send('Profiler.start');
const frames = await page.evaluate(() => new Promise(res => { let frames = 0; const t0 = performance.now(); const frame = () => { frames++; performance.now() - t0 < 4000 ? requestAnimationFrame(frame) : res(frames / 4); }; requestAnimationFrame(frame); }));
const { profile } = await cdp.send('Profiler.stop');
const self = {}, byId = Object.fromEntries(profile.nodes.map(node => [node.id, node]));
profile.samples.forEach((sample, i) => { const node = byId[sample]; const key = `${node.callFrame.functionName || '(anon)'}:${node.callFrame.lineNumber}`; self[key] = (self[key] ?? 0) + (profile.timeDeltas[i] ?? 0); });
const total = Object.values(self).reduce((a, b) => a + b, 0);
console.log(`${TRAINS} trains, ${await page.evaluate(() => window.__game.game.stations.length)} stations, ${frames.toFixed(1)} fps`);
Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14).forEach(([key, value]) => console.log(`${(100 * value / total).toFixed(1).padStart(5)}%  ${key}`));
await browser.close();
