// The side panel's views of what is in focus: a station (yours, or a rival's), a train, a town, an industry or a
// piece of land; with no focus, or another tool in hand, the tool's own help (map-tools.js).
import { CARGO, INDUSTRY, LEVEL_OUTPUT, millCapacity, economyOf, townBuys, isMill, yieldsOf, usesOf, industryPlural } from '../economy.js';
import { YOU } from '../world.js';
import { andOr } from '../format.js';

import { STATION_TYPES, nextStationType, loadByType, rivalOf, companyName, IMPROVEMENTS, trainMaintenance, trainById, standsAt, stopNext, routeOf, stopStation } from '../game.js';
import { T } from '../world.js';
import { warBan, banEnds } from '../ratewars.js';
import { controller } from '../stocks.js';
import { $, hex, money, esc, companyLink, companyColor, chips, fmtRate } from './common.js';
import { tileIndex } from '../grid.js';
import { sayDate } from '../lang/index.js';
// "a", "a and b", "a, b and c"
const capital = text => text[0].toUpperCase() + text.slice(1);

const TERRAIN_NAME = { [T.OCEAN]: 'Ocean', [T.LAKE]: 'Lake', [T.CLEAR]: 'Farmland', [T.WOODS]: 'Woods', [T.HILLS]: 'Hills', [T.MOUNTAINS]: 'Mountains' };
const LEVEL_NAME = ['', 'small', 'growing', 'large', 'booming'];

export function createPanel({ game, st: uiState, places, toolHTML }) {
  const { placeLink, routeHTML } = places;

  function stationHTML(station) {
    const supply = Object.fromEntries(Object.entries(station.supply).map(([kind, rate]) => [kind, fmtRate(rate)]));
    const waiting = Object.entries(station.waiting).filter(([, amount]) => amount > 0).map(([kind, amount]) =>
      `<div class="bar"><span>${CARGO[kind].name}</span><i style="--w:${Math.min(100, (amount / 16) * 100)}%;--c:${hex(CARGO[kind].color)}"></i><b>${Math.floor(amount)}</b></div>`).join('');
    const calling = game.trains.filter(train => routeOf(train).includes(station.id));
    const next = nextStationType(station);
    const upCost = next && STATION_TYPES[next].cost - STATION_TYPES[station.type].cost;
    const upgrade = next
      ? `<button class="btn small" data-upgrade="${station.id}" ${upCost > game.cash ? 'disabled' : ''}>Upgrade to ${STATION_TYPES[next].name} · ${money(upCost)}</button>`
        + (upCost > game.cash ? '<small class="warn-note">Not enough cash</small>' : '')
        + `<small class="muted"> reaches ${STATION_TYPES[next].radius * 2 + 1}×${STATION_TYPES[next].radius * 2 + 1}</small>`
      : '';
    const war = game.rateWars.find(war => war.stations.includes(station.id));
    if (station.owner) {
      const rival = rivalOf(game, station.owner);
      return `<p class="sub">${STATION_TYPES[station.type].name} of <span class="co" style="--c:${hex(rival.color)}"><i class="co-dot"></i>${companyLink(game, station.owner, rival.name)}</span> · opened ${sayDate(station.built)}</p>
        ${war ? rateWarHTML(war) : ''}
        <h4>Supplies (carloads / month)</h4><div class="chips">${chips(supply)}</div>
        <h4>Accepts</h4><div class="chips">${chips(Object.fromEntries([...station.demand].map(kind => [kind, null])))}</div>
        ${controller(rival.stock) === String(YOU) ? earnedHTML(station) : ''}
        <p class="muted">${companyLink(game, station.owner, rival.name)}'s trains run unseen. ${warBan(game, station, YOU)
          ? `Having lost the rate war over it, you may challenge them here again from ${banEnds(warBan(game, station, YOU))}.`
          : 'Lay your track into this station to challenge them to a rate war for it.'}</p>`;
    }
    return `<p class="sub">${STATION_TYPES[station.type].name} · opened ${sayDate(station.built)}</p>${upgrade}${war ? rateWarHTML(war) : ''}${priorityStationHTML(station)}
      <h4>Supplies (carloads / month)</h4><div class="chips">${chips(supply)}</div>
      <h4>Accepts</h4><div class="chips">${chips(Object.fromEntries([...station.demand].map(kind => [kind, null])))}</div>
      <h4>Waiting on the platform</h4>${waiting || '<p class="muted">Nothing waiting yet</p>'}
      <h4>Trains calling</h4>${calling.map(train => `<div class="calling">
          <button class="link" data-train="${train.id}">${esc(train.name)}</button>${routeHTML(train, { here: station.id })}</div>`).join('')
        || '<p class="muted">None — buy a train to serve this station.</p>'}
      ${earnedHTML(station)}
      <h4>Improvements</h4><div class="imps">${Object.entries(IMPROVEMENTS).filter(([, imp]) => usefulHere(imp)).map(([id, imp]) => station.improvements.includes(id)
        ? `<div class="imp owned" title="${esc(imp.desc)}"><b>✓ ${imp.name}</b><small>${esc(imp.desc)}</small></div>`
        : `<button class="imp" data-imp="${id}" data-st="${station.id}" ${imp.cost > game.cash ? 'disabled' : ''}><b>${imp.name}</b>`
          + `<span>${money(imp.cost)}${imp.cost > game.cash ? ' · not enough cash' : ''}</span><small>${esc(imp.desc)}</small></button>`).join('')}</div>`;
  }

  // what a station has earned its railroad: half of each fare picked up there, half of each delivered (yours,
  // or a railroad you control)
  const earnedHTML = station => `<h4>Earned so far</h4><p class="earned">${money(station.earned ?? 0)}</p>`;

  function rateWarHTML(war) {
    const side = k => { const owner = war.owners[k]; return { owner, name: companyName(game, owner), color: companyColor(game, owner), score: war.score[k] }; };
    const [challenger, defender] = [side(0), side(1)];
    const total = Math.max(1, challenger.score + defender.score);
    return `<div class="war"><h4>Rate war for ${esc(game.world.cities[war.city].name)} <small class="h4note">month ${war.months} of 12</small></h4>
      <div class="war-bar"><i style="--w:${(100 * challenger.score) / total}%;--c:${challenger.color}"></i><i style="--w:${(100 * defender.score) / total}%;--c:${defender.color}"></i></div>
      <div class="war-names"><span>${companyLink(game, challenger.owner, challenger.name)} ${challenger.score.toFixed(0)}</span><span>${defender.score.toFixed(0)} ${companyLink(game, defender.owner, defender.name)}</span></div>
      ${war.owners.includes(0) ? `<p class="muted">Each month, station size, improvements and loads handled at each side’s station
        score points; the challenger’s trains may call here and their loads count too. If the challenger wins, this station
        passes to it. The loser’s line into this station is torn up.</p>` : ''}</div>`;
  }

  function trainStatus(train) {
    if (train.route.length < 2) return '<span class="warn">No route: use “Change route &amp; cars”</span>';
    const at = standsAt(game, train);
    if (train.state === 'shop') return `Leaving the engine shop at ${placeLink(game.stations[train.builtAt])}`;
    if (train.state === 'loading') return `Loading at ${placeLink(at)}`;
    const next = stopNext(train), to = next == null ? 'its route' : placeLink(game.stations[stopStation(train, next)]);
    if (train.state === 'stuck') return `<span class="warn">Cannot reach ${to}</span>`;
    return `En route to ${to}`;
  }

  function loadHTML(train) {
    const load = loadByType(train);
    const row = (label, full, cars, percent, color) =>
      `<div class="load-row"><span>${label}</span><i style="--w:${percent}%;--c:${color}"></i><b>${full}/${cars} · ${percent}%</b></div>`;
    return `<h4>Load <small class="h4note">${load.full} of ${load.cars} wagons full · ${load.percent}%</small></h4>
      ${load.types.map(loadType => row(CARGO[loadType.type].name, loadType.full, loadType.cars, loadType.percent, `${hex(CARGO[loadType.type].color)}`)).join('')}`;
  }

  // a priority shipment at this station: waiting here (left here by a train, or where it starts), or wanted here
  function priorityStationHTML(station) {
    const shipment = game.priority;
    if (!shipment) return '';
    const cargo = CARGO[shipment.cargo].name, fee = money(Math.round(shipment.fee));
    if (station.id === shipment.to) return `<div class="priority-note"><b>Priority shipment wanted here</b><span>${cargo} from ${placeLink(game.stations[shipment.from])} · ${fee} if delivered now</span></div>`;
    if (shipment.stocked.includes(station.id)) return `<div class="priority-note"><b>Priority shipment waiting</b><span>${cargo} for ${placeLink(game.stations[shipment.to])} · ${fee} if delivered now. Any train with a ${cargo.toLowerCase()} car calling here picks it up.</span></div>`;
    return '';
  }

  function trainHTML(train) {
    const consist = train.wagons.map(({ type, load }) => `<span class="car ${load ? 'full' : ''}" style="--c:${hex(CARGO[type].color)}" title="${CARGO[type].name}${load ? ' (loaded)' : ''}"></span>`).join('');
    return `${routeHTML(train)}<p class="sub">${train.loco.wheels} ${esc(train.loco.name)} · ${train.loco.mph} mph</p>
      <button class="btn small brass" data-edit="${train.id}">Change route &amp; cars</button>
      ${train.priority && game.priority ? `<div class="priority-note"><b>Carrying the priority shipment</b><span>${CARGO[game.priority.cargo].name} for ${placeLink(game.stations[game.priority.to])} · ${money(Math.round(game.priority.fee))} if delivered now</span></div>` : ''}
      <h4>Route</h4>${routeHTML(train, { list: true })}
      <p>${trainStatus(train)}</p>
      <div class="consist"><span class="loco"></span>${consist}</div>
      ${loadHTML(train)}
      <div class="stats"><div><small>This year</small><b>${money(train.revenueYear)}</b></div><div><small>Lifetime</small><b>${money(train.revenueTotal)}</b></div><div><small>Last trip</small><b>${money(train.lastTrip)}</b></div></div>
      ${maintenanceHTML(train)}`;
  }

  // the original's train income report: what it earns against what it costs to keep
  function maintenanceHTML(train) {
    const cost = trainMaintenance(game, train), age = game.date.year - train.built;
    const shop = routeOf(train).some(id => game.stations[id].improvements.some(impId => IMPROVEMENTS[impId].maintains));
    const last = train.lastYear, net = last && last.revenue - last.maint;
    return `<div class="stats">
        <div><small>Maintenance a year</small><b>${money(-cost)}</b></div>
        <div><small>Last year, after maintenance</small><b class="${net < 0 ? 'loss' : ''}">${last ? money(net) : '—'}</b></div>
        <div><small>Engine age</small><b>${age} yr${age === 1 ? '' : 's'}</b></div>
      </div>
      ${shop ? '' : '<p class="muted small-note">No stop on its route has an engine or maintenance shop: it pays full maintenance and wears out twice as fast.</p>'}`;
  }

  // an improvement that keeps only cargo this map has no wagons for (Cold Storage on the first maps) is not offered
  const usefulHere = imp => !imp.keeps || imp.bonus || imp.keeps.some(kind => economyOf(game.world).cars.includes(kind));
  // who buys a cargo, as words: "steel mills", "towns and cities", "cities and factories"
  function buyersOf(eco, type, startOfSentence) {
    const who = [];
    if (eco.towns[2].includes(type)) who.push('towns and cities'); else if (eco.towns[3].includes(type)) who.push('cities');
    for (const industryType of eco.industries) if (usesOf(industryType).includes(type)) who.push(industryPlural(industryType));
    return andOr(who, 'and') || (startOfSentence ? 'No one here' : 'no one here');
  }

  function industryHTML(ind) {
    const spec = INDUSTRY[ind.type];
    const out = Object.entries(yieldsOf(ind.type)).filter(([kind]) => economyOf(game.world).cars.includes(kind)).map(([kind, rate]) => `${(rate * LEVEL_OUTPUT[ind.level]).toFixed(1)} carloads of ${CARGO[kind].name.toLowerCase()} a month`).join(', ');
    const pips = [1, 2, 3, 4].map(level => `<i class="${level <= ind.level ? 'on' : ''}"></i>`).join('');
    const eco = economyOf(game.world), lower = kind => CARGO[kind].name.toLowerCase();
    const inputs = (spec.takes ?? []).filter(kind => eco.cars.includes(kind));
    const what = isMill(ind.type)
      ? `Turns ${andOr(inputs.map(lower), 'and')} into ${lower(spec.makes)}, which ${buyersOf(eco, spec.makes, false)} buy. With a station covering it, it uses up to ${millCapacity(ind).toFixed(1)}
        loads a month from ${andOr(eco.industries.filter(industryType => inputs.some(kind => yieldsOf(industryType)[kind] || INDUSTRY[industryType].makes === kind)).map(industryPlural), 'and')} in the same area, and every load of ${andOr(inputs.map(lower), 'or')} delivered by train becomes another load of ${lower(spec.makes)}.`
      : `Produces ${out}. ${Object.keys(yieldsOf(ind.type)).filter(kind => eco.cars.includes(kind)).map(kind => `${capital(buyersOf(eco, kind, true))} buy ${lower(kind)}.`).join(' ')}`;
    const grow = (isMill(ind.type) ? `Deliver 12 loads of ${andOr(inputs.map(lower), 'or')} by train in a year to expand it.` : 'Carry away half its yearly output to expand it; two idle years and it shrinks.')
      + (spec.grows && eco.cars.includes(spec.grows) ? ` Twelve loads of ${lower(spec.grows)} delivered in a year expand it too.` : '');
    return `<p class="level">${pips} <span>${LEVEL_NAME[ind.level]}</span></p><p>${what}</p><p class="muted">${grow} This year so far: ${Math.floor(ind.carried)} loads.</p>`;
  }

  // what an industry is, in a line: 'Mill · steel → goods', 'Industry · cotton, nitrate'
  function industryKind(ind) {
    const eco = economyOf(game.world), spec = INDUSTRY[ind.type], lower = kind => CARGO[kind].name.toLowerCase();
    if (isMill(ind.type)) return `Mill · ${spec.takes.filter(kind => eco.cars.includes(kind)).map(lower).join(', ')} → ${lower(spec.makes)}`;
    return `Industry · ${Object.keys(yieldsOf(ind.type)).filter(kind => eco.cars.includes(kind)).map(lower).join(', ')}`;
  }

  function tileHTML({ x, y }) {
    const { world } = game;
    const i = tileIndex(world, x, y);
    const city = world.cityAt[i] >= 0 ? world.cities[world.cityAt[i]] : null;
    const ind = world.industryAt[i] >= 0 ? world.industries[world.industryAt[i]] : null;
    const bits = [TERRAIN_NAME[world.terrain[i]]];
    if (world.river[i]) bits.push('river');
    if (world.track[i]) bits.push('your track');
    return `<p class="sub">${ind ? industryKind(ind) : `${bits.join(' · ')}${city ? ` · ${['', 'village', 'town', 'city'][city.size]}` : ''}`}</p>
      ${ind ? industryHTML(ind) : ''}
      ${city ? `<p>Supplies and accepts passengers and mail${townBuys(economyOf(world), city.size).length ? `; buys ${andOr(townBuys(economyOf(world), city.size).map(kind => CARGO[kind].name.toLowerCase()), 'and')}` : ''}.</p>
        <p class="muted">Towns grow when your trains carry their passengers and mail. This year so far: ${Math.floor(city.served ?? 0)} loads.</p>` : ''}`;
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
