// Every screen of the game says the same as ever, in English (2: stations, towns and industries, money, rivals, the
// news, saved games, the game over, the Help's frame). See english.mjs.
import { PRESS } from '../browser.mjs';
import { tour, STAGEHANDS, SHEET } from '../english/tour.js';

const t = await tour('english-business');
const { read, panel, toasts, tile, station, stage, cash, click, key, close, closeAll, run, town, note } = t;
const SUMMARY = '#modal .report.summary, #modal .danger-note';

await t.open({ before: STAGEHANDS });
await t.start({ map: 'gb' });
const [LIVERPOOL, MANCHESTER, LEEDS] = [0, 1, 2];
await stage(() => { window.__game.game.cash = 5e6; window.__line('Liverpool', 'Manchester'); window.__line(1, 'Leeds'); });

// ---------- stations, towns, industries, land ----------
await station(MANCHESTER); await panel('a depot in focus');
await cash(10); await panel('a depot in focus, too little cash');
await cash(5e6); await t.page.waitForTimeout(700); await click('#side [data-imp="hotel"]'); await toasts('an improvement built');
for (const type of ['a station', 'a terminal']) { await click('#side [data-upgrade]'); await toasts(`upgraded to ${type}`); await panel(`${type} in focus`); }
await stage(id => { const { game, api } = window.__game; for (const improvement of Object.keys(api.IMPROVEMENTS)) api.buyImprovement(game, id, improvement); Object.assign(game.stations[id], { waiting: { mail: 3.4, coal: 20 }, earned: 12345 }); }, MANCHESTER);
await panel('a terminal with every improvement');
await stage(() => { window.__game.game.stations[0].waiting = {}; }); await station(LIVERPOOL); await panel('a depot with nothing waiting');
await t.industries('an industry');
for (const level of [1, 2, 3, 4]) { const at = await stage(level => { const industry = window.__game.game.world.industries.find(({ type }) => type === 'coalmine'); industry.level = level; return { x: industry.x, y: industry.y }; }, level); await tile(at); await panel(`a coal mine of level ${level}`); }
for (const size of [1, 2, 3]) {
  const at = await stage(size => { const { game } = window.__game, { x, y } = game.world.cities.find(city => city.size === size && !game.stations.some(station => Math.hypot(station.x - city.x, station.y - city.y) < 8)); return { x, y }; }, size);
  await tile(at); await panel(`a town of size ${size}`);
}
await tile(await town('Leeds')); await panel('a town served, or its station');
for (const terrain of [0, 1, 2, 3, 4, 5]) {
  const at = await stage(terrain => { const { world } = window.__game.game; const i = world.terrain.findIndex((kind, k) => kind === terrain && !world.river[k] && world.cityAt[k] < 0 && world.industryAt[k] < 0 && !world.track[k] && k % world.w > 20 && k % world.w < world.w - 20 && k > world.w * 15 && k < world.w * (world.h - 15)); return i < 0 ? null : { x: i % world.w, y: Math.floor(i / world.w) }; }, terrain);
  if (at) { await tile(at); await panel(`land ${terrain}`); }
}
const where = test => stage(test => { const { world } = window.__game.game; const i = world.terrain.findIndex((_, k) => world.cityAt[k] < 0 && world.industryAt[k] < 0 && world.stationAt[k] < 0 && (test === 'river' ? world.river[k] && !world.track[k] : world.track[k])); return { x: i % world.w, y: Math.floor(i / world.w) }; }, test);
await tile(await where('river')); await panel('land with a river');
await tile(await where('track')); await panel('land with track');

// ---------- a priority shipment ----------
await stage(([from, to]) => { const { game, api } = window.__game; api.offerPriority(game, { cargo: 'mail', from, to }); }, [MANCHESTER, LEEDS]);
await t.page.waitForSelector('#modal [data-show-me]'); await read('a priority shipment: the news'); await click('#modal [data-show-me]'); await panel('a priority shipment waiting');
await station(LEEDS); await panel('a priority shipment wanted');
await stage(([from, to]) => { const { game, api } = window.__game; api.buyTrain(game, api.availableLocos(game)[0].id, ['mail'], [from, to]); game.trains.at(-1).priority = true; }, [LIVERPOOL, MANCHESTER]);
await click('#trains-btn'); await read('Trains, with a priority shipment'); await click('#modal .train-list button[data-train]'); await panel('a train with the priority shipment');
await stage(() => { const { game } = window.__game; game.priority = null; game.trains.splice(0); });

// ---------- money ----------
const stocks = async () => { await key('f'); await click('[data-tab="stocks"]'); };
await key('f'); await read('Finances');
await click('#modal [data-issue]'); await read('Finances: a bond more');
for (let k = 0; k < 12 && await t.page.locator('#modal [data-issue]:not([disabled])').count(); k++) await click('#modal [data-issue]');
await read('Finances: the bankers will lend no more');
await click('[data-tab="stocks"]'); await read('the stock market, the first month');
await click('[data-tab="company"]'); await click('#modal [data-bankrupt]'); await read('Bankruptcy?'); await click('#modal [data-cancel-bankrupt]');
await close();
const bonds = await stage(() => { const { game } = window.__game; game.bonds = 0; return game.bondList.splice(0); }); await key('f'); await read('Finances: no debts'); await close();
await stage(bonds => { const { game } = window.__game; game.bondList.push(...bonds.slice(0, 2)); game.bonds = 1e6; }, bonds);

// rivals, their stations, and shares in one another
const rivals = await stage(() => {
  const { game, api } = window.__game, [first, second] = [api.addRival(game), api.addRival(game)];
  for (const rival of [first, second]) Object.assign(rival, { cash: 3e6, bonds: 1e6 });
  const [bristol] = window.__line('Bristol', 'Gloucester', first.id); window.__line('Edinburgh', 'Glasgow', second.id);
  return { first: first.id, second: second.id, bristol };
});
await t.page.waitForTimeout(200); await closeAll();
await station(rivals.bristol); await panel('a rival’s station');
const war = more => stage(({ rivals, more }) => { const { game } = window.__game; game.rateWars = more.war ? [{ stations: [0, rivals.bristol], owners: [0, rivals.first], city: game.world.cities.find(city => city.name === 'Bristol').id, score: [12, 34], months: 5 }] : []; game.warBans = more.ban ? [{ station: rivals.bristol, owner: 0, until: game.date.year * 12 + 14 }] : []; }, { rivals, more });
await war({ war: true }); await panel('a rate war'); await war({ ban: true }); await panel('after a rate war lost'); await war({});
// (your line into it, by hand: from a station of yours beside)
await stage(({ bristol }) => { const { game, scene } = window.__game, { x, y } = game.stations[bristol], mine = game.stations.filter(station => station.owner === 0); for (const station of mine) station.owner = -9; const { id } = window.__stationNear({ x: x - 6, y: y + 6 }); for (const station of mine) station.owner = 0; window.__beside = id; scene.redrawStations(); }, rivals);
const at = id => stage(id => { const { x, y } = window.__game.game.stations[id]; return { x, y }; }, id);
await stage(() => window.__toasts.splice(0)); await key('t'); await tile(await at(await stage(() => window.__beside))); await tile(await at(rivals.bristol)); await toasts('Lay Track, into a rival’s station'); await key('i'); await closeAll(); await war({});
await run(75); await closeAll(); // (the chart of share values begins after two months)
const shares = holders => stage(({ rivals, holders }) => { const { game } = window.__game, [one, two] = game.rivals, of = ({ you, first, second }) => Object.fromEntries([[0, you], [rivals.first, first], [rivals.second, second]].filter(([, count]) => count));
  game.stock.holders = of(holders.yours); one.stock.holders = of(holders.firsts); two.stock.holders = of(holders.seconds); }, { rivals, holders });
await stage(() => { const { game } = window.__game, [one, two] = game.rivals; game.cash = 3e6; game.stock.prev = game.stock.price; one.stock.prev = one.stock.price * 2; two.stock.prev = two.stock.price / 2; });
await shares({ yours: { you: 10000, first: 30000 }, firsts: { you: 20000, first: 30000, second: 50000 }, seconds: { you: 60000, first: 10000 } });
await stocks(); await read('the stock market, with rivals');
await click(`#modal [data-operate="${rivals.second}"]`); await read('Operate');
await t.page.selectOption('#op-from', { index: 1 }); await read('Operate: from a town');
const orderTo = async to => { await t.page.selectOption('#op-from', { label: 'Glasgow' }); await t.page.selectOption('#op-to', { index: await t.page.$$eval('#op-to option', (options, to) => options.findIndex(option => option.textContent.startsWith(to)), to) }); await click('#modal [data-op-build]'); };
await orderTo('Dundee'); await read('Operate: built', '#modal .op-result');
await stage(({ second }) => { window.__game.game.rivals.find(rival => rival.id === second).cash = 1; }, rivals); await orderTo('Aberdeen'); await read('Operate: not enough cash', '#modal .op-result');
await stage(({ second }) => { window.__game.game.rivals.find(rival => rival.id === second).cash = 3e6; }, rivals);
await stage(({ first }) => { const { game } = window.__game, city = game.world.cities.find(city => city.name === 'Newcastle' || city.name === 'Newcastle upon Tyne') ?? game.world.cities.find(city => city.name === 'Carlisle'); window.__war = city.name; for (const station of game.stations) if (station.owner === first) station.owner = -9; window.__stationNear(city, first); for (const station of game.stations) if (station.owner === -9) station.owner = first; }, rivals);
await orderTo(await stage(() => window.__war)); await read('Operate: built into a competitor’s station', '#modal .op-result');
await click('#modal [data-op-back]'); await click(`#modal [data-take="${rivals.second}"]`); await read('Take over?'); await click('#modal [data-cancel-take]');
await close(); await war({});
await shares({ yours: { you: 90000, second: 10000 }, firsts: { first: 30000 }, seconds: { you: 60000 } });
await stocks(); await read('the stock market, your treasury full'); await click(`#modal [data-take="${rivals.second}"]`); await read('Take over? It holds your stock', SUMMARY);
await click('#modal [data-confirm-take]'); await read('the stock market, one taken over'); await close();
await stage(({ first }) => { const { game, api } = window.__game; api.dissolveRival(game, game.rivals.find(rival => rival.id === first)); }, rivals); await t.page.waitForTimeout(200); await closeAll();
await stocks(); await read('the stock market, one dissolved'); await close();

// ---------- years, and the news ----------
const lonely = await stage(() => { const { game, api } = window.__game, rival = api.addRival(game); rival.stock.holders = { 0: rival.stock.shares * 0.6 }; return rival.id; }); await t.page.waitForTimeout(200); await closeAll();
await stocks(); await click(`#modal [data-operate="${lonely}"]`); await read('Operate: a railroad without a town'); await close();
await stage(() => { const { game } = window.__game; game.stock.holders = {}; game.cash = 2e6; });
for (let k = 0; k < 24; k++) { await run(15); await closeAll(); }
await click('#news-btn'); await read('Back issues'); await click('#modal [data-report]'); await read('an annual report, from the back issues'); await click('#modal [data-back-news]'); await close();
// a town’s offer: after the first year, for a new town
await stage(() => { const { game, api, scene } = window.__game; game.cash = 5e6; game.stock.price = 5; api.layTrack(game, api.findBuildPath(game.world, game.stations[2], game.world.cities.find(city => city.name === 'York'), 0, { reuse: true })); scene.redrawTrack(); window.__townOfferRoll = 0; });
await key('s'); await tile(await town('York')); await read('an offer from the town'); await t.page.evaluate(() => window.__toasts.splice(0)); await click('[data-accept-offer]'); await toasts('the offer accepted');
// the economy, in every climate
for (const climate of ['panic', 'recession', 'normal', 'prosperity', 'boom']) { await stage(climate => { window.__game.game.economy = { state: climate, months: 0 }; }, climate); await key('f'); await read(`Finances: the economy, ${climate}`, '#modal .report.summary tr:first-child'); await close(); }
await stage(() => { window.__game.game.economy = { state: 'normal', months: 0 }; });
// the stockholders, in every mood
await stage(() => { const { game } = window.__game; Object.assign(game.reports.at(-1), { mood: 1, other: 5000 }); game.ledger.other = 700; });
for (const mood of [0, 1, 2, 3]) { await stage(mood => { window.__game.game.board = { mood, prices: [9, 8, 7, 6] }; }, mood); await key('f'); await read(`Finances: the stockholders, mood ${mood}`, SUMMARY); await close(); }
await stage(() => { const { game } = window.__game; game.stock.holders = { 0: game.stock.shares / 2 }; }); await key('f'); await read('Finances: angry, but outvoted', SUMMARY); await close();
await click('#news-btn'); await click('#modal [data-report]'); await read('an annual report, once the stockholders judge'); await close();
const announce = (...news) => stage(news => { const { game, api } = window.__game; for (const item of news) api.announce(game, ...item); }, news);
await announce(['A headline', 'A body.', 'economy']); await t.page.waitForSelector(SHEET); await read('the gazette'); await close();
const engine = await stage(() => window.__game.game.scenario.locos[1].id);
await announce(['Now available', 'A body.', 'engine', { loco: engine }]); await t.page.waitForSelector(SHEET); await read('an advertisement'); await close();
await click('#trains-btn'); await announce(['One', 'A body.', 'economy'], ['Two', 'A body.', 'engine', { loco: engine }], ['Three', 'A body.', 'economy']); await t.page.waitForTimeout(200);
await announce(['Urgent', 'A body.', 'threat', { urgent: true, show: { stocks: true } }]);
await t.page.waitForSelector(PRESS); await read('Stop press', '#stop-press'); await click(PRESS); await click('#modal .close-x'); await read('While you were busy'); await closeAll();
// something gone wrong
await stage(() => { window.dispatchEvent(new ErrorEvent('error', { message: 'staged', error: new Error('staged') })); }); await t.page.waitForSelector('#ticker .tick.error');
await click('#news-btn'); await read('Back issues: something went wrong', '#modal .news-log > :nth-child(-n+4)'); await click('#modal [data-error-news]'); await read('something went wrong');
await click('#modal [data-copy-error]'); await read('something went wrong: copied', '#modal .copy-note');
await stage(() => { Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); document.execCommand = () => false; }); await click('#modal [data-copy-error]'); await read('something went wrong: not copied', '#modal .copy-note'); await close();
if (t.errors.length !== 1) throw new Error(`errors: ${t.errors.join(' | ')}`); t.errors.length = 0; // (the staged one)

// bankrupt, with bonds still to repay
await stage(() => { const { game } = window.__game; game.cash = -1000; game.bondList = [1, 2, 3].map(() => ({ amount: 500000, rate: 0.04, issued: 1828 })); game.bonds = 1500000; });
await key('f'); await click('#modal [data-bankrupt]'); await click('#modal [data-confirm-bankrupt]'); await read('Finances: bankrupt', SUMMARY); await closeAll();
await t.page.mouse.move(0, 0); await key('Escape');

// ---------- saved games ----------
await key('g'); await read('Game'); await click('#modal [data-save]'); await t.page.waitForSelector('#modal .save-row'); await read('Game: saved');
const nonsense = { name: 'x.sav', mimeType: 'application/octet-stream', buffer: Buffer.from('nonsense') };
await t.page.setInputFiles('#modal input[type=file]', nonsense); await read('Game: a file that is no saved game', '#modal .dialog-note');
const [download] = await Promise.all([t.page.waitForEvent('download'), click('#modal [data-export]')]); note('a saved game’s file', download.suggestedFilename());
await stage(async () => { // (saves from other versions, one altered, one gone, and the automatic one)
  const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  const altered = async text => { const at = text.indexOf(':') + 1, bytes = await through(Uint8Array.from(atob(text.slice(at)), ch => ch.charCodeAt(0)), new DecompressionStream('deflate-raw')); bytes[0] ^= 1;
    return text.slice(0, at) + btoa((await through(bytes, new CompressionStream('deflate-raw'))).reduce((all, byte) => all + String.fromCharCode(byte), '')); };
  const INDEX = 'ironhorse:saves', [save] = JSON.parse(localStorage.getItem(INDEX)), text = localStorage.getItem(`ironhorse:save:${save.id}`);
  const more = [{ id: 'old', format: 1, version: '0.1.0' }, { id: 'new', format: 999, version: '99.0.0' }, { id: 'altered' }, { id: 'gone' }, { id: 'auto', auto: true }];
  for (const { id } of more) localStorage.setItem(`ironhorse:save:${id}`, id === 'altered' ? await altered(text) : text);
  localStorage.setItem(INDEX, JSON.stringify([save, ...more.map((other, k) => ({ ...save, savedAt: save.savedAt - 1000 * (k + 1), ...other }))]));
});
await close(); await key('g'); await read('Game: saves of other versions', '#modal .saves-slot');
await click('#modal [data-load="altered"]'); await t.page.waitForTimeout(400); await read('Game: a save that was altered', '#modal .dialog-note');
await stage(() => localStorage.removeItem('ironhorse:save:gone'));
await click('#modal [data-export="gone"]'); await read('Game: a file of a save that is gone', '#modal .dialog-note'); await click('#modal [data-load="gone"]'); await t.page.waitForTimeout(200); await read('Game: a save that is gone', '#modal .dialog-note');
await click('#modal [data-del="altered"]'); await read('Game: really delete?', '#modal .save-row .danger');
await stage(() => { window.__setItem = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('full'); }; });
await click('#modal [data-save]'); await t.page.waitForTimeout(400); await read('Game: no room to save', '#modal .dialog-note');
const { readFile } = await import('node:fs/promises');
await t.page.setInputFiles('#modal input[type=file]', { ...nonsense, buffer: await readFile(await download.path()) }); await t.page.waitForTimeout(400); await read('Game: no room to import', '#modal .dialog-note');
await stage(() => { Storage.prototype.setItem = window.__setItem; }); await close();

// ---------- the game over ----------
await stage(() => { const { game, api } = window.__game; game.over = { reason: 'The reason.', short: 'In short' }; api.announce(game, 'President thrown out!', 'The reason.', 'over'); });
await t.page.waitForSelector(SHEET); await read('the game over'); await click('#modal .close-x'); await read('the banner after it', '#over-banner'); await stage(() => window.__toasts.splice(0)); await key('t'); await toasts('a tool, the game over');
await key('g'); await click('#modal [data-new]'); await t.page.waitForSelector('.intro .save-row'); await read('the title screen, with saved games', '.intro .saves-title, .intro .saves-slot');

// ---------- the Help’s frame ----------
await click('[data-help-here]'); await t.page.waitForSelector('#help .help-page h1'); await read('the Help: its bar', '#help .help-head'); await read('the Help: turning the page', '#help .help-pager');
for (const [query, name] of [['bond', 'found'], ['stockpile', 'found once, or not'], ['zzzz', 'nothing found']]) { await t.page.fill('#help input[type=search]', query); await t.page.waitForTimeout(500); await read(`the Help: ${name}`, '#help .search-results .count'); }
await t.end();
