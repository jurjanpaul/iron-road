// Every screen of the game says the same as ever, in English (1: the title screen, building, trains): a tour in a
// staged game that never differs, read line by line and compared with what is kept (test/english/*.txt; English
// changed on purpose: npm run english). The others: english-business.mjs, english-maps.mjs. The Help's own pages are
// kept as files (help/chapters); news and refusals not staged on screen: test/english.test.js.
import { addStop } from '../browser.mjs';
import { tour, STAGEHANDS } from '../english/tour.js';

const t = await tour('english');
const { read, panel, toasts, tile, point, station, stage, cash, click, key, close, closeAll, run, town, note } = t;

// ---------- the title screen ----------
await t.open({ before: STAGEHANDS });
await read('the title screen');
for (const map of ['us', 'eu', 'nl', 'gb']) { await click(`.map-option[data-map="${map}"]`); await read(`the title screen: ${map} chosen`, '.intro > p, .company-field', { wait: 50 }); }
note('the page’s name', await t.page.title());

// ---------- building, in Great Britain ----------
await t.start({ map: 'gb' });
note('the loading screen', ...await stage(() => [...window.__loading]));
await read('the first day', 'body');
await click('#news-btn'); await read('Back issues, none yet', undefined, { whole: true }); await close();
await key('t'); await panel('Lay Track, no station yet');
await tile({ x: 60, y: 60 }); await toasts('Lay Track, no station yet: a click');
const [liverpool, manchester, leeds, york, belfast] = [await town('Liverpool'), await town('Manchester'), await town('Leeds'), await town('York'), await town('Belfast')];
await key('s'); await point({ x: 2, y: 2 }); await panel('Station, at sea');
await point(liverpool); await panel('Station, over a town');
await tile(liverpool); await toasts('the first station built'); await panel('Lay Track, from the first station');
await point(manchester); await panel('Lay Track, a route surveyed');
await cash(20000); await tile(manchester); await toasts('Lay Track, too dear');
await cash(5e6); await tile(manchester); await toasts('Lay Track, laid');
await tile(belfast); await toasts('Lay Track, no way there');
await tile(liverpool); await toasts('Lay Track, along your own');
await key('Numpad2'); await key('Numpad8'); await toasts('Lay Track, a step by numpad');
await key('Escape'); await panel('Lay Track, the railhead lifted');
await tile(york); await toasts('Lay Track, not from your line');
await key('b'); await toasts('Buy Train with one station');
await key('s'); await cash(100); await tile(manchester); await toasts('Station, too dear'); await panel('Station, too dear');
await cash(5e6); await tile(york); await toasts('Station, off your line');
await tile(manchester); await toasts('the second station built'); await panel('the second station in focus');
await key('r'); await panel('Remove Track'); await tile(york); await toasts('Remove Track, none there'); await tile(manchester); await toasts('Remove Track, a station there');
await key('i'); await tile({ x: 2, y: 2 }); await panel('Survey, the sea in focus');

// (more stations: Leeds, and the nearest pit to it)
await stage(leeds => {
  const { game, scene, api } = window.__game, [, east] = window.__line(1, 'Leeds');
  const pit = game.world.industries.filter(industry => industry.type === 'coalmine').sort((a, b) => Math.hypot(a.x - leeds.x, a.y - leeds.y) - Math.hypot(b.x - leeds.x, b.y - leeds.y))[0], beside = { x: pit.x + 1, y: pit.y };
  api.layTrack(game, api.findBuildPath(game.world, game.stations[east], beside, 0, { reuse: true })); window.__stationNear(beside);
  scene.redrawTrack(); scene.redrawStations();
}, leeds);
const [LIVERPOOL, MANCHESTER, LEEDS, PIT] = [0, 1, 2, 3];

// ---------- buying a train ----------
await click('#trains-btn'); await read('Trains, none yet'); await close();
await key('b'); await read('Buy a Train');
await addStop(t.page, PIT); await read('Buy a Train: one stop');
await click('#modal [data-pick-station="0"]'); await click(`#modal [data-station-choice="${LIVERPOOL}"]`);
await addStop(t.page, MANCHESTER); await read('Buy a Train: two stops');
await click('#modal [data-pick-engine]'); await read('Buy a Train: the engines', '#modal .pick-pop', { whole: true }); await click('#modal [data-pick-close]');
await click('#modal [data-add-stop]'); await read('Buy a Train: a stop to add', '#modal .pick-pop'); await click('#modal [data-pick-close]');
await click('#modal [data-pick-station="1"]'); await read('Buy a Train: a stop’s station', '#modal .pick-pop'); await click('#modal [data-pick-close]');
await click('#modal [data-pick-wagon="1"]'); await read('Buy a Train: the wagons', '#modal .pick-pop'); await click('#modal [data-wagon-choice="coal"]');
await read('Buy a Train: a wagon more');
await click('#modal .plan-stop[data-k="1"] .train .w >> nth=0'); await read('Buy a Train: a wagon tapped', '#modal .wagon-tag'); await click('#modal .wagon-tag .wagon-x');
await click('#modal .plan-stop[data-k="1"] .train .engine'); await read('Buy a Train: its engine tapped', '#modal .engine-tag');
for (let k = 0; k < 5; k++) { await click('#modal [data-pick-wagon="1"]'); await click('#modal [data-wagon-choice="mail"]'); }
await addStop(t.page, LEEDS); await read('Buy a Train: three stops');
// a wagon, and a stop, dragged out of the list
for (const [name, from, sign] of [['a wagon', '.plan-stop[data-k="1"] .train .w >> nth=1', '.wagon-drag'], ['a stop', '.plan-stop[data-k="1"] .handle', '.plan-stop .release']]) {
  await t.page.locator(`#modal ${from}`).scrollIntoViewIfNeeded();
  const box = await t.page.locator(`#modal ${from}`).boundingBox();
  await t.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await t.page.mouse.down(); await t.page.mouse.move(box.x + 30, box.y + 5, { steps: 4 }); await t.page.mouse.move(8, box.y, { steps: 6 });
  await read(`Buy a Train: ${name} dragged out`, sign); await t.page.mouse.up();
}
await read('Buy a Train: a stop removed'); await click('#modal [data-undo]');
const shops = await stage(() => { const { stations } = window.__game.game, had = stations.map(station => station.improvements); for (const station of stations) station.improvements = []; return had; });
await click('#modal [data-pick-station="0"]'); await click('#modal [data-pick-close]'); await read('Buy a Train: no engine shop', '#modal .built-at');
await stage(shops => window.__game.game.stations.forEach((station, k) => { station.improvements = shops[k]; }), shops); await click('#modal [data-pick-station="0"]'); await click('#modal [data-pick-close]');
await cash(1000); await read('Buy a Train: too dear', '#modal footer', { wait: 400 });
await cash(5e6); await t.page.waitForTimeout(400);
await click('#modal [data-buy]'); await toasts('a train bought'); await panel('a new train in focus');
await stage(() => { const [train] = window.__game.game.trains; window.__was = { state: train.state, builtAt: train.builtAt }; Object.assign(train, { state: 'shop', builtAt: 2 }); }); await panel('a train leaving its engine shop'); await stage(() => Object.assign(window.__game.game.trains[0], window.__was));

// ---------- trains ----------
await stage(([liverpool, manchester, leeds, pit]) => { const { game, api } = window.__game, [loco] = api.availableLocos(game); api.buyTrain(game, loco.id, ['coal', 'coal'], [pit, leeds]); api.buyTrain(game, loco.id, [], [liverpool, manchester]); }, [LIVERPOOL, MANCHESTER, LEEDS, PIT]);
await run(3); await click('#trains-btn'); await read('Trains'); await click('[data-pick-filter-station]'); await read('Trains: the stations to choose from', '#modal .pick-pop', { whole: true });
await click(`#modal [data-station-choice="${LIVERPOOL}"]`); await t.page.fill('[name="find-train"]', 'zzz'); await read('Trains: none matching'); await close();
await run(25); await closeAll();
for (const [id, how] of [[0, 'on its way'], [1, 'another'], [2, 'without wagons']]) { await click('#trains-btn'); await click(`#modal .train-list button[data-train="${id}"]`); await panel(`a train in focus, ${how}`); }
await click('#focus'); await read('a train’s view in a dialog'); await close();
await click('#side [data-edit]'); await read('Refit');
await click('#modal [data-pick-next]'); await read('Refit: where to next', '#modal .pick-pop'); await click('#modal [data-next-choice="1"]');
await click('#modal [data-pick-engine]'); await read('Refit: the engines', '#modal .pick-pop'); await click('#modal .engines-pop [data-loco] >> nth=0'); await read('Refit: a new engine');
await click('#modal [data-pick-wagon="0"]'); await click('#modal [data-wagon-choice="wool"]'); await read('Refit: a new engine and a wagon', '#modal .plan .summary, #modal footer');
await click('#modal [data-pick-wagon="0"]'); await click('#modal [data-wagon-choice="wool"]'); await read('Refit: a new engine and more wagons', '#modal .plan .summary, #modal footer');
await addStop(t.page, LEEDS); await click('#modal [data-unstop="1"]'); await read('Refit: the stop it heads for removed', '#modal .plan ~ *');
await click('#modal [data-undo]');
await t.page.fill('#modal [name="train-name"]', 'The Trial'); await click('#modal [data-buy]'); await toasts('refitted, and renamed');
await click('#side [data-edit]'); await click('#modal [data-buy]'); await toasts('refitted');
await click('#side [data-edit]'); await click('#modal [data-retire]'); await read('Retire?');
await click('#modal [data-confirm-retire]'); await toasts('a train retired');
// (in every state, a year old and more)
await stage(() => { const { game } = window.__game, [first, second] = game.trains;
  Object.assign(first, { state: 'stuck', built: first.built - 1, lastYear: { revenue: 100, maint: 5000 } }); Object.assign(second, { state: 'loading', at: 2, built: second.built - 7, lastYear: { revenue: 90000, maint: 5000 } }); });
await click('#trains-btn'); await read('Trains: one stuck, one loading');
await stage(() => { const { trains } = window.__game.game; trains[1].route = trains[1].route.slice(0, 1); });
await click('#modal .train-list button[data-train="1"]'); await panel('a train without a route, in focus');
await stage(() => { window.__game.game.trains[0].state = 'loading'; }); await click('#trains-btn'); await click('#modal .train-list button[data-train="0"]'); await panel('a train a year old, loading');
await t.end();
