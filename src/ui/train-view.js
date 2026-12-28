// The panel's view of a train: its route, where it is, what it carries, and what it earns and costs.
import { CARGO } from '../economy.js';
import { loadByType, IMPROVEMENTS, trainMaintenance, standsAt, stopNext, routeOf, stopStation } from '../game.js';
import { hex, money, esc, priorityNote } from './common.js';
import { wheelsOf } from '../titles.js';
import { sayHTML } from '../lang/index.js';

export function trainHTML(game, places, train) {
  const consist = train.wagons.map(({ type, load }) => `<span class="car ${load ? 'full' : ''}" style="--c:${hex(CARGO[type].color)}" title="${load ? sayHTML('train.loaded', { goods: CARGO[type].name }) : esc(CARGO[type].name)}"></span>`).join('');
  return `${places.routeHTML(train)}<p class="sub">${sayHTML('train.speed', { wheels: wheelsOf(train.loco), engine: train.loco.name, mph: train.loco.mph })}</p>
    <button class="btn small brass" data-edit="${train.id}">${sayHTML('train.change')}</button>
    ${train.priority && game.priority ? priorityNote('train.priorityAboard', sayHTML('train.priorityTo', { goods: game.priority.cargo, station: { html: places.placeLink(game.stations[game.priority.to]) }, fee: money(Math.round(game.priority.fee)) })) : ''}
    <h4>${sayHTML('train.route')}</h4>${places.routeHTML(train, { list: true })}
    <p>${trainStatus(game, places, train)}</p>
    <div class="consist"><span class="loco"></span>${consist}</div>
    ${loadHTML(train)}
    <div class="stats"><div><small>${sayHTML('train.thisYear')}</small><b>${money(train.revenueYear)}</b></div><div><small>${sayHTML('train.lifetime')}</small><b>${money(train.revenueTotal)}</b></div><div><small>${sayHTML('train.lastTrip')}</small><b>${money(train.lastTrip)}</b></div></div>
    ${maintenanceHTML(game, train)}`;
}

// where it is, or is going
export function trainStatus(game, places, train) {
  if (train.route.length < 2) return `<span class="warn">${sayHTML('train.noRoute')}</span>`;
  const link = station => ({ html: places.placeLink(station) });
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

// the original's train income report: what it earns against what it costs to keep
function maintenanceHTML(game, train) {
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

