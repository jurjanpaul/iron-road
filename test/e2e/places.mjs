// Trains show their routes; every station or town they or the news mention is a link to it.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, collectErrors, pickTrain, setRoute } from '../browser.mjs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 1400, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const setup = await p.evaluate(() => {
  const { game, api } = window.__game;
  game.cash = 1e7;
  const [a, c] = game.world.cities;
  api.placeStation(game, a.x, a.y);
  api.layTrack(game, api.findBuildPath(game.world, a, c));
  api.placeStation(game, c.x, c.y);
  // a third station, so that the order of a station list means something
  const d = game.world.cities.filter(x => x !== a && x !== c).sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y))[0];
  api.layTrack(game, api.findBuildPath(game.world, c, d));
  api.placeStation(game, d.x, d.y);
  // named so that the order they were built in is not alphabetical
  ['Zeeland Junction', 'Middelburg Road', 'Arnhem Halt'].forEach((n, k) => (game.stations[k].name = n));
  const [A, B] = game.stations;
  api.buyTrain(game, api.availableLocos(game)[0].id, ['passengers'], [A.id, B.id]);
  api.announce(game, `${a.name} grows`, 'More houses go up.', 'growth'); // news about a town itself links the town
  api.announce(game, `Excitement in ${c.name}`, `Crowds gather at ${B.name} as ${a.name} looks on.`, 'news');
  return { A: { id: A.id, name: A.name, x: A.x, y: A.y }, B: { id: B.id, name: B.name, x: B.x, y: B.y }, town: { name: a.name, x: a.x, y: a.y } };
});
await closeModals(p, { max: 20, wait: 40 });
const centre = () => p.evaluate(() => { const { scene } = window.__game; const v = scene.viewport(); return { x: (v.x + v.w / 2) / 32, y: (v.y + v.h / 2) / 32 }; });
const near = async (t, what) => { await p.waitForTimeout(300); const c = await centre(); assert.ok(Math.hypot(c.x - t.x - 0.5, c.y - t.y - 0.5) < 2, `${what}: map centred near (${t.x},${t.y}), at (${c.x.toFixed(1)},${c.y.toFixed(1)})`); };
const focus = async () => [await p.textContent('#focus-kind'), await p.textContent('#focus-name')];

// 1. a train's route is in the Trains pop-up
await pickTrain(p);
const row = p.locator('#modal .train-list tr[data-row]').first();
assert.match(await row.textContent(), new RegExp(`${setup.A.name}\\s*→\\s*${setup.B.name}`), 'the route in the list');
// a station named there is a link to it: it comes into focus, and the pop-up closes
await row.locator(`[data-place="s:${setup.B.id}"]`).first().click();
assert.ok(await p.locator('#modal').isHidden(), 'the pop-up closes');
assert.deepEqual(await focus(), ['Depot', setup.B.name]);
await near(setup.B, 'from the Trains pop-up');

// 2. the train panel: its route right under its name, every stop a link
await pickTrain(p, await p.evaluate(() => window.__game.game.trains[0].id)); // the train's name selects it
assert.equal((await focus())[0], 'Train');
assert.match(await p.textContent('#context .route-line'), new RegExp(`${setup.A.name}\\s*→\\s*${setup.B.name}`));
await p.locator(`#context [data-place="s:${setup.A.id}"]`).first().click();
assert.deepEqual(await focus(), ['Depot', setup.A.name]);
await near(setup.A, 'from the train panel');

// 2b. a station's "Trains calling": each train with its route; the other stations link, this one does not
await p.locator(`#context [data-place="s:${setup.B.id}"]`).first().click(); // focus station B
assert.deepEqual(await focus(), ['Depot', setup.B.name]);
const calling = p.locator('#context .calling').first();
assert.match(await calling.textContent(), new RegExp(`${setup.A.name}\\s*→\\s*${setup.B.name}`), 'the route of the train calling');
assert.equal(await calling.locator(`[data-place="s:${setup.B.id}"]`).count(), 0, 'the station in focus is not a link');
assert.equal(await calling.locator('.route-line .here').count(), 1, 'but it is marked');
await p.locator('#side').screenshot({ path: 'shots/places-02-calling.png' });
await calling.locator(`[data-place="s:${setup.A.id}"]`).click();
assert.deepEqual(await focus(), ['Depot', setup.A.name], 'the other station is');
await near(setup.A, 'from Trains calling');
// the train itself is still a link to the train
await p.locator(`#context .calling [data-train]`).first().click();
assert.equal((await focus())[0], 'Train');

// 3. the news archive: names in a news item are links; a click closes the archive and goes there
await p.click('#date');
await p.waitForSelector('.news-log');
const item = p.locator('.news-log .news-item').first();
assert.ok(await item.locator(`[data-place="s:${setup.B.id}"]`).count() >= 1, 'the station in the story (a station named after its town is the link)');
const townNews = p.locator('.news-log .news-item').nth(1);
await townNews.locator('[data-place^="c:"]').first().click();
assert.equal(await p.locator('#modal:not([hidden])').count(), 0, 'the archive closes');
assert.match((await focus())[0], /Town|Village|City/);
await near(setup.town, 'from the news');
await p.screenshot({ path: 'shots/places-01.png' });

// 4. lists of stations are alphabetical: the stations to choose from for a route
await p.keyboard.press('b');
await p.waitForSelector('#modal [data-add-stop]');
await p.click('#modal [data-add-stop]');
const names = await p.locator('#modal .pick-pop [data-station-choice]').evaluateAll(els => els.map(e => e.childNodes[0].textContent.trim()));
await p.click('#modal [data-pick-close]'); // (closed again)
assert.ok(names.length >= 3);
assert.deepEqual(names, [...names].sort((x, y) => x.localeCompare(y)), `alphabetical: ${names.join(', ')}`);

// 5. the dialog says where a new train will be built: the engine shop nearest its first stop (the first station's)
await setRoute(p, [setup.B.id, setup.A.id]);
const built = await p.textContent('.built-at');
assert.match(built, new RegExp(`engine shop in ${setup.A.name}.*then runs to ${setup.B.name}`), built);
await p.click('[data-buy]');
const t = await p.evaluate(() => { const t = window.__game.game.trains.at(-1); return { state: t.state, builtAt: t.builtAt }; });
assert.deepEqual(t, { state: 'shop', builtAt: setup.A.id });
await pickTrain(p, await p.evaluate(() => window.__game.game.trains.at(-1).id));
assert.match(await p.textContent('#context'), new RegExp(`Leaving the engine shop at ${setup.A.name}`));
assert.deepEqual(errors, []);
console.log('places ok');
await b.close();
