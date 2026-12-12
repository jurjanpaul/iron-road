// Trains show their routes; every station or town they or the news mention is a link to it.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, collectErrors, pickTrain, setRoute } from '../browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const setup = await page.evaluate(() => {
  const { game, api } = window.__game;
  game.cash = 1e7;
  const [first, second] = game.world.cities;
  api.placeStation(game, first.x, first.y);
  api.layTrack(game, api.findBuildPath(game.world, first, second));
  api.placeStation(game, second.x, second.y);
  // a third station, so that the order of a station list means something
  const third = game.world.cities.filter(candidate => candidate !== first && candidate !== second).sort((p, q) => Math.hypot(p.x - second.x, p.y - second.y) - Math.hypot(q.x - second.x, q.y - second.y))[0];
  api.layTrack(game, api.findBuildPath(game.world, second, third));
  api.placeStation(game, third.x, third.y);
  // named so that the order they were built in is not alphabetical
  ['Zeeland Junction', 'Middelburg Road', 'Arnhem Halt'].forEach((name, k) => (game.stations[k].name = name));
  const [firstStation, secondStation] = game.stations;
  api.buyTrain(game, api.availableLocos(game)[0].id, ['passengers'], [firstStation.id, secondStation.id]);
  api.announce(game, `${first.name} grows`, 'More houses go up.', 'growth'); // news about a town itself links the town
  api.announce(game, `Excitement in ${second.name}`, `Crowds gather at ${secondStation.name} as ${first.name} looks on.`, 'news');
  return { firstStation: { id: firstStation.id, name: firstStation.name, x: firstStation.x, y: firstStation.y }, secondStation: { id: secondStation.id, name: secondStation.name, x: secondStation.x, y: secondStation.y }, town: { name: first.name, x: first.x, y: first.y } };
});
await closeModals(page, { max: 20, wait: 40 });
const centre = () => page.evaluate(() => { const { scene } = window.__game; const view = scene.viewport(); return { x: (view.x + view.w / 2) / 32, y: (view.y + view.h / 2) / 32 }; });
const near = async (tile, what) => { await page.waitForTimeout(300); const middle = await centre(); assert.ok(Math.hypot(middle.x - tile.x - 0.5, middle.y - tile.y - 0.5) < 2, `${what}: map centred near (${tile.x},${tile.y}), at (${middle.x.toFixed(1)},${middle.y.toFixed(1)})`); };
const focus = async () => [await page.textContent('#focus-kind'), await page.textContent('#focus-name')];

// 1. a train's route is in the Trains pop-up
await pickTrain(page);
const row = page.locator('#modal .train-list tr[data-row]').first();
assert.match(await row.textContent(), new RegExp(`${setup.firstStation.name}\\s*→\\s*${setup.secondStation.name}`), 'the route in the list');
// a station named there is a link to it: it comes into focus, and the pop-up closes
await row.locator(`[data-place="s:${setup.secondStation.id}"]`).first().click();
assert.ok(await page.locator('#modal').isHidden(), 'the pop-up closes');
assert.deepEqual(await focus(), ['Depot', setup.secondStation.name]);
await near(setup.secondStation, 'from the Trains pop-up');

// 2. the train panel: its route right under its name, every stop a link
await pickTrain(page, await page.evaluate(() => window.__game.game.trains[0].id)); // the train's name selects it
assert.equal((await focus())[0], 'Train');
assert.match(await page.textContent('#context .route-line'), new RegExp(`${setup.firstStation.name}\\s*→\\s*${setup.secondStation.name}`));
await page.locator(`#context [data-place="s:${setup.firstStation.id}"]`).first().click();
assert.deepEqual(await focus(), ['Depot', setup.firstStation.name]);
await near(setup.firstStation, 'from the train panel');

// 2b. a station's "Trains calling": each train with its route; the other stations link, this one does not
await page.locator(`#context [data-place="s:${setup.secondStation.id}"]`).first().click(); // focus the second station
assert.deepEqual(await focus(), ['Depot', setup.secondStation.name]);
const calling = page.locator('#context .calling').first();
assert.match(await calling.textContent(), new RegExp(`${setup.firstStation.name}\\s*→\\s*${setup.secondStation.name}`), 'the route of the train calling');
assert.equal(await calling.locator(`[data-place="s:${setup.secondStation.id}"]`).count(), 0, 'the station in focus is not a link');
assert.equal(await calling.locator('.route-line .here').count(), 1, 'but it is marked');
await page.locator('#side').screenshot({ path: 'shots/places-02-calling.png' });
await calling.locator(`[data-place="s:${setup.firstStation.id}"]`).click();
assert.deepEqual(await focus(), ['Depot', setup.firstStation.name], 'the other station is');
await near(setup.firstStation, 'from Trains calling');
// the train itself is still a link to the train
await page.locator(`#context .calling [data-train]`).first().click();
assert.equal((await focus())[0], 'Train');

// 3. the news archive: names in a news item are links; a click closes the archive and goes there
await page.click('#date');
await page.waitForSelector('.news-log');
const item = page.locator('.news-log .news-item').first();
assert.ok(await item.locator(`[data-place="s:${setup.secondStation.id}"]`).count() >= 1, 'the station in the story (a station named after its town is the link)');
const townNews = page.locator('.news-log .news-item').nth(1);
await townNews.locator('[data-place^="c:"]').first().click();
assert.equal(await page.locator('#modal:not([hidden])').count(), 0, 'the archive closes');
assert.match((await focus())[0], /Town|Village|City/);
await near(setup.town, 'from the news');
await page.screenshot({ path: 'shots/places-01.png' });

// 4. lists of stations are alphabetical: the stations to choose from for a route
await page.keyboard.press('b');
await page.waitForSelector('#modal [data-add-stop]');
await page.click('#modal [data-add-stop]');
const names = await page.locator('#modal .pick-pop [data-station-choice]').evaluateAll(els => els.map(element => element.childNodes[0].textContent.trim()));
await page.click('#modal [data-pick-close]'); // (closed again)
assert.ok(names.length >= 3);
assert.deepEqual(names, [...names].sort((x, y) => x.localeCompare(y)), `alphabetical: ${names.join(', ')}`);

// 5. the dialog says where a new train will be built: the engine shop nearest its first stop (the first station's)
await setRoute(page, [setup.secondStation.id, setup.firstStation.id]);
const built = await page.textContent('.built-at');
assert.match(built, new RegExp(`engine shop in ${setup.firstStation.name}.*then runs to ${setup.secondStation.name}`), built);
await page.click('[data-buy]');
const seen = await page.evaluate(() => { const train = window.__game.game.trains.at(-1); return { state: train.state, builtAt: train.builtAt }; });
assert.deepEqual(seen, { state: 'shop', builtAt: setup.firstStation.id });
await pickTrain(page, await page.evaluate(() => window.__game.game.trains.at(-1).id));
assert.match(await page.textContent('#context'), new RegExp(`Leaving the engine shop at ${setup.firstStation.name}`));
assert.deepEqual(errors, []);
console.log('places ok');
await browser.close();
