// The side panel's views of what is in focus: a station (yours, or a rival's), a train, a town, an industry or a
// piece of land; with no focus, or another tool in hand, the tool's own help (map-tools.js).
import { CARGO, INDUSTRY, LEVEL_OUTPUT, millCapacity, economyOf, townBuys, isMill, yieldsOf, usesOf } from '../economy.js';
import { YOU, LAND } from '../world.js';
import { STATION_TYPES, nextStationType, loadByType, rivalOf, companyName, IMPROVEMENTS, trainMaintenance, trainById, standsAt, stopNext, routeOf, stopStation } from '../game.js';
import { warBan, banEnds } from '../ratewars.js';
import { controller } from '../stocks.js';
import { $, hex, money, esc, companyLink, companyColor, chips, rates } from './common.js';
import { tileIndex } from '../grid.js';
import { wheelsOf } from '../titles.js';
import { sayHTML, sayDate } from '../lang/index.js';

export function createPanel({ game, st: uiState, places, toolHTML }) {
  const { placeLink, routeHTML } = places;

  function stationHTML(station) {
    const supply = rates(station.supply);
    const waiting = Object.entries(station.waiting).filter(([, amount]) => amount > 0).map(([kind, amount]) =>
      `<div class="bar"><span>${CARGO[kind].name}</span><i style="--w:${Math.min(100, (amount / 16) * 100)}%;--c:${hex(CARGO[kind].color)}"></i><b>${Math.floor(amount)}</b></div>`).join('');
    const calling = game.trains.filter(train => routeOf(train).includes(station.id));
    const next = nextStationType(station);
    const upCost = next && STATION_TYPES[next].cost - STATION_TYPES[station.type].cost;
    const side = next && STATION_TYPES[next].radius * 2 + 1;
    const upgrade = next
      ? `<button class="btn small" data-upgrade="${station.id}" ${upCost > game.cash ? 'disabled' : ''}>${sayHTML('station.upgrade', { type: next, cost: money(upCost) })}</button>`
        + (upCost > game.cash ? `<small class="warn-note">${sayHTML('refused.noCash')}</small>` : '')
        + `<small class="muted"> ${sayHTML('station.reaches', { side })}</small>`
      : '';
    const war = game.rateWars.find(war => war.stations.includes(station.id));
    const type = sayHTML(`stationTypes.${station.type}.name`), date = sayDate(station.built);
    const trade = `<h4>${sayHTML('station.supplies')}</h4><div class="chips">${chips(supply)}</div>
      <h4>${sayHTML('station.accepts')}</h4><div class="chips">${chips(Object.fromEntries([...station.demand].map(kind => [kind, null])))}</div>`;
    if (station.owner) {
      const rival = rivalOf(game, station.owner), link = { html: companyLink(game, station.owner, rival.name) }, ban = warBan(game, station, YOU);
      const railroad = { html: `<span class="co" style="--c:${hex(rival.color)}"><i class="co-dot"></i>${link.html}</span>` };
      return `<p class="sub">${sayHTML('station.ofRival', { type, railroad, date })}</p>
        ${war ? rateWarHTML(war) : ''}
        ${trade}
        ${controller(rival.stock) === String(YOU) ? earnedHTML(station) : ''}
        <p class="muted">${ban ? sayHTML('station.rivalAgain', { railroad: link, date: banEnds(ban) }) : sayHTML('station.rivalUnseen', { railroad: link })}</p>`;
    }
    const improvement = ([id, imp]) => {
      const name = sayHTML(`improvements.${id}.name`), desc = sayHTML(`improvements.${id}.desc`);
      return station.improvements.includes(id) ? `<div class="imp owned" title="${desc}"><b>✓ ${name}</b><small>${desc}</small></div>`
        : `<button class="imp" data-imp="${id}" data-st="${station.id}" ${imp.cost > game.cash ? 'disabled' : ''}><b>${name}</b>`
          + `<span>${money(imp.cost)}${imp.cost > game.cash ? ` · ${sayHTML('common.noCashInText')}` : ''}</span><small>${desc}</small></button>`;
    };
    return `<p class="sub">${sayHTML('station.yours', { type, date })}</p>${upgrade}${war ? rateWarHTML(war) : ''}${priorityStationHTML(station)}
      ${trade}
      <h4>${sayHTML('station.waiting')}</h4>${waiting || `<p class="muted">${sayHTML('station.nothingWaiting')}</p>`}
      <h4>${sayHTML('station.calling')}</h4>${calling.map(train => `<div class="calling">
          <button class="link" data-train="${train.id}">${esc(train.name)}</button>${routeHTML(train, { here: station.id })}</div>`).join('')
        || `<p class="muted">${sayHTML('station.noneCalling')}</p>`}
      ${earnedHTML(station)}
      <h4>${sayHTML('station.improvements')}</h4><div class="imps">${Object.entries(IMPROVEMENTS).filter(([, imp]) => usefulHere(imp)).map(improvement).join('')}</div>`;
  }

  // what a station has earned its railroad: half of each fare picked up there, half of each delivered (yours,
  // or a railroad you control)
  const earnedHTML = station => `<h4>${sayHTML('station.earned')}</h4><p class="earned">${money(station.earned ?? 0)}</p>`;

  function rateWarHTML(war) {
    const side = k => { const owner = war.owners[k]; return { owner, name: companyName(game, owner), color: companyColor(game, owner), score: war.score[k] }; };
    const [challenger, defender] = [side(0), side(1)];
    const total = Math.max(1, challenger.score + defender.score);
    return `<div class="war"><h4>${sayHTML('station.warFor', { town: game.world.cities[war.city].name })} <small class="h4note">${sayHTML('station.warMonth', { month: war.months })}</small></h4>
      <div class="war-bar"><i style="--w:${(100 * challenger.score) / total}%;--c:${challenger.color}"></i><i style="--w:${(100 * defender.score) / total}%;--c:${defender.color}"></i></div>
      <div class="war-names"><span>${companyLink(game, challenger.owner, challenger.name)} ${challenger.score.toFixed(0)}</span><span>${defender.score.toFixed(0)} ${companyLink(game, defender.owner, defender.name)}</span></div>
      ${war.owners.includes(0) ? `<p class="muted">${sayHTML('station.warHelp')}</p>` : ''}</div>`;
  }

  function trainStatus(train) {
    if (train.route.length < 2) return `<span class="warn">${sayHTML('train.noRoute')}</span>`;
    const link = station => ({ html: placeLink(station) });
    if (train.state === 'shop') return sayHTML('train.leavingShop', { station: link(game.stations[train.builtAt]) });
    if (train.state === 'loading') return sayHTML('train.loadingAt', { station: link(standsAt(game, train)) });
    const next = stopNext(train), stuck = train.state === 'stuck', to = next == null ? null : { station: link(game.stations[stopStation(train, next)]) };
    const status = to ? sayHTML(stuck ? 'train.cannotReach' : 'train.enRoute', to) : sayHTML(stuck ? 'train.cannotReachRoute' : 'train.enRouteToRoute');
    return stuck ? `<span class="warn">${status}</span>` : status;
  }

  function loadHTML(train) {
    const load = loadByType(train);
    const row = (label, full, cars, percent, color) =>
      `<div class="load-row"><span>${label}</span><i style="--w:${percent}%;--c:${color}"></i><b>${full}/${cars} · ${percent}%</b></div>`;
    return `<h4>${sayHTML('train.load')} <small class="h4note">${sayHTML('train.loadPart', { full: load.full, wagons: load.cars, percent: load.percent })}</small></h4>
      ${load.types.map(loadType => row(CARGO[loadType.type].name, loadType.full, loadType.cars, loadType.percent, `${hex(CARGO[loadType.type].color)}`)).join('')}`;
  }

  const priorityNote = (title, text) => `<div class="priority-note"><b>${sayHTML(title)}</b><span>${text}</span></div>`;
  // a priority shipment at this station: waiting here (left here by a train, or where it starts), or wanted here
  function priorityStationHTML(station) {
    const shipment = game.priority;
    if (!shipment) return '';
    const goods = shipment.cargo, fee = money(Math.round(shipment.fee)), link = id => ({ html: placeLink(game.stations[id]) });
    if (station.id === shipment.to) return priorityNote('station.priorityWanted', sayHTML('station.priorityFrom', { goods, station: link(shipment.from), fee }));
    if (shipment.stocked.includes(station.id)) return priorityNote('station.priorityWaiting', sayHTML('station.priorityFor', { goods, station: link(shipment.to), fee }));
    return '';
  }

  function trainHTML(train) {
    const consist = train.wagons.map(({ type, load }) => `<span class="car ${load ? 'full' : ''}" style="--c:${hex(CARGO[type].color)}" title="${load ? sayHTML('train.loaded', { goods: CARGO[type].name }) : esc(CARGO[type].name)}"></span>`).join('');
    return `${routeHTML(train)}<p class="sub">${sayHTML('train.speed', { wheels: wheelsOf(train.loco), engine: train.loco.name, mph: train.loco.mph })}</p>
      <button class="btn small brass" data-edit="${train.id}">${sayHTML('train.change')}</button>
      ${train.priority && game.priority ? priorityNote('train.priorityAboard', sayHTML('train.priorityTo', { goods: game.priority.cargo, station: { html: placeLink(game.stations[game.priority.to]) }, fee: money(Math.round(game.priority.fee)) })) : ''}
      <h4>${sayHTML('train.route')}</h4>${routeHTML(train, { list: true })}
      <p>${trainStatus(train)}</p>
      <div class="consist"><span class="loco"></span>${consist}</div>
      ${loadHTML(train)}
      <div class="stats"><div><small>${sayHTML('train.thisYear')}</small><b>${money(train.revenueYear)}</b></div><div><small>${sayHTML('train.lifetime')}</small><b>${money(train.revenueTotal)}</b></div><div><small>${sayHTML('train.lastTrip')}</small><b>${money(train.lastTrip)}</b></div></div>
      ${maintenanceHTML(train)}`;
  }

  // the original's train income report: what it earns against what it costs to keep
  function maintenanceHTML(train) {
    const cost = trainMaintenance(game, train), age = game.date.year - train.built;
    const shop = routeOf(train).some(id => game.stations[id].improvements.some(impId => IMPROVEMENTS[impId].maintains));
    const last = train.lastYear, net = last && last.revenue - last.maint;
    return `<div class="stats">
        <div><small>${sayHTML('train.maintenance')}</small><b>${money(-cost)}</b></div>
        <div><small>${sayHTML('train.lastYearNet')}</small><b class="${net < 0 ? 'loss' : ''}">${last ? money(net) : '—'}</b></div>
        <div><small>${sayHTML('train.engineAge')}</small><b>${sayHTML('train.age', { years: age })}</b></div>
      </div>
      ${shop ? '' : `<p class="muted small-note">${sayHTML('train.noShop')}</p>`}`;
  }

  // an improvement that keeps only cargo this map has no wagons for (Cold Storage on the first maps) is not offered
  const usefulHere = imp => !imp.keeps || imp.bonus || imp.keeps.some(kind => economyOf(game.world).cars.includes(kind));
  // who buys a cargo, as the texts have it: towns (0: none; 3: cities; 2: towns too) and kinds of industry
  const buyersOf = (eco, type) => ({ towns: [2, 3].find(size => eco.towns[size].includes(type)) ?? 0, buyers: eco.industries.filter(industryType => usesOf(industryType).includes(type)) });

  function industryHTML(ind) {
    const spec = INDUSTRY[ind.type], eco = economyOf(game.world), pips = [1, 2, 3, 4].map(level => `<i class="${level <= ind.level ? 'on' : ''}"></i>`).join('');
    const yields = Object.entries(yieldsOf(ind.type)).filter(([goods]) => eco.cars.includes(goods)).map(([goods, rate]) => ({ goods, loads: rate * LEVEL_OUTPUT[ind.level] }));
    const takes = (spec.takes ?? []).filter(kind => eco.cars.includes(kind)), makes = spec.makes;
    const suppliers = () => eco.industries.filter(type => takes.some(kind => yieldsOf(type)[kind] || INDUSTRY[type].makes === kind));
    const what = isMill(ind.type) ? sayHTML('industry.turns', { takes, makes, ...buyersOf(eco, makes), loads: millCapacity(ind), suppliers: suppliers() })
      : [sayHTML('industry.produces', { yields }), ...yields.map(({ goods }) => sayHTML('industry.buys', { goods, ...buyersOf(eco, goods) }))].join(' ');
    const grow = [isMill(ind.type) ? sayHTML('industry.millGrows', { takes }) : sayHTML('industry.producerGrows'), ...(spec.grows && eco.cars.includes(spec.grows) ? [sayHTML('industry.growsOn', { goods: spec.grows })] : [])];
    return `<p class="level">${pips} <span>${sayHTML(`industry.levels.${ind.level}`)}</span></p><p>${what}</p><p class="muted">${grow.join(' ')} ${sayHTML('industry.soFar', { loads: Math.floor(ind.carried) })}</p>`;
  }

  // what an industry is, in a line: 'Mill · steel → goods', 'Industry · cotton, nitrate'
  function industryKind(ind) {
    const { cars } = economyOf(game.world), spec = INDUSTRY[ind.type], here = kinds => kinds.filter(kind => cars.includes(kind));
    return isMill(ind.type) ? sayHTML('industry.mill', { takes: here(spec.takes), makes: spec.makes }) : sayHTML('industry.producer', { yields: here(Object.keys(yieldsOf(ind.type))) });
  }

  function tileHTML({ x, y }) {
    const { world } = game;
    const i = tileIndex(world, x, y);
    const city = world.cityAt[i] >= 0 ? world.cities[world.cityAt[i]] : null;
    const ind = world.industryAt[i] >= 0 ? world.industries[world.industryAt[i]] : null;
    const bits = [`focus.land.${LAND[world.terrain[i]]}`, ...(world.river[i] ? ['focus.river'] : []), ...(world.track[i] ? ['focus.yourTrack'] : []), ...(city ? [`townSizes.${city.size}`] : [])];
    const buys = city ? townBuys(economyOf(world), city.size) : [];
    return `<p class="sub">${ind ? industryKind(ind) : bits.map(name => sayHTML(name)).join(' · ')}</p>
      ${ind ? industryHTML(ind) : ''}
      ${city ? `<p>${buys.length ? sayHTML('town.tradesAndBuys', { goods: buys }) : sayHTML('town.trades')}</p>
        <p class="muted">${sayHTML('town.grows', { loads: Math.floor(city.served ?? 0) })}</p>` : ''}`;
  }

  // the view of a thing on the map (a station, a train, a square: town, industry or land); null for none
  function focusHTML(sel) {
    if (sel?.kind === 'station' && game.stations[sel.id] && !game.stations[sel.id].gone) return stationHTML(game.stations[sel.id]);
    if (sel?.kind === 'train' && trainById(game, sel.id)) return trainHTML(trainById(game, sel.id));
    if (sel?.kind === 'tile') return tileHTML(sel);
    return null;
  }

  function renderContext() {
    const html = (uiState.tool === 'inspect' && focusHTML(uiState.selected)) || toolHTML();
    const el = $('#context');
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  }

  return { renderContext, trainStatus, focusHTML };
}
