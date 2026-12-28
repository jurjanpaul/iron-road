// The panel's view of a station: yours (what it supplies and accepts, what waits, the trains calling, its improvements), or
// a rival's.
import { CARGO, economyOf } from '../economy.js';
import { YOU } from '../world.js';
import { STATION_TYPES, nextStationType, rivalOf, companyName, IMPROVEMENTS, routeOf } from '../game.js';
import { warBan, banEnds } from '../ratewars.js';
import { controller } from '../stocks.js';
import { hex, money, esc, companyLink, companyColor, chips, rates, priorityNote } from './common.js';
import { sayHTML, sayDate } from '../lang/index.js';

export function stationHTML(game, places, station) {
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
      ${war ? rateWarHTML(game, war) : ''}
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
  return `<p class="sub">${sayHTML('station.yours', { type, date })}</p>${upgrade}${war ? rateWarHTML(game, war) : ''}${priorityHTML(game, places, station)}
    ${trade}
    <h4>${sayHTML('station.waiting')}</h4>${waiting || `<p class="muted">${sayHTML('station.nothingWaiting')}</p>`}
    <h4>${sayHTML('station.calling')}</h4>${calling.map(train => `<div class="calling">
        <button class="link" data-train="${train.id}">${esc(train.name)}</button>${places.routeHTML(train, { here: station.id })}</div>`).join('')
      || `<p class="muted">${sayHTML('station.noneCalling')}</p>`}
    ${earnedHTML(station)}
    <h4>${sayHTML('station.improvements')}</h4><div class="imps">${Object.entries(IMPROVEMENTS).filter(([, imp]) => usefulHere(game, imp)).map(improvement).join('')}</div>`;
}

// what a station has earned its railroad: half of each fare picked up there, half of each delivered (yours,
// or a railroad you control)
const earnedHTML = station => `<h4>${sayHTML('station.earned')}</h4><p class="earned">${money(station.earned ?? 0)}</p>`;

function rateWarHTML(game, war) {
  const side = k => { const owner = war.owners[k]; return { owner, name: companyName(game, owner), color: companyColor(game, owner), score: war.score[k] }; };
  const [challenger, defender] = [side(0), side(1)];
  const total = Math.max(1, challenger.score + defender.score);
  return `<div class="war"><h4>${sayHTML('station.warFor', { town: game.world.cities[war.city].name })} <small class="h4note">${sayHTML('station.warMonth', { month: war.months })}</small></h4>
    <div class="war-bar"><i style="--w:${(100 * challenger.score) / total}%;--c:${challenger.color}"></i><i style="--w:${(100 * defender.score) / total}%;--c:${defender.color}"></i></div>
    <div class="war-names"><span>${companyLink(game, challenger.owner, challenger.name)} ${challenger.score.toFixed(0)}</span><span>${defender.score.toFixed(0)} ${companyLink(game, defender.owner, defender.name)}</span></div>
    ${war.owners.includes(0) ? `<p class="muted">${sayHTML('station.warHelp')}</p>` : ''}</div>`;
}

// a priority shipment at this station: waiting here (left here by a train, or where it starts), or wanted here
function priorityHTML(game, places, station) {
  const shipment = game.priority;
  if (!shipment) return '';
  const goods = shipment.cargo, fee = money(Math.round(shipment.fee)), link = id => ({ html: places.placeLink(game.stations[id]) });
  if (station.id === shipment.to) return priorityNote('station.priorityWanted', sayHTML('station.priorityFrom', { goods, station: link(shipment.from), fee }));
  if (shipment.stocked.includes(station.id)) return priorityNote('station.priorityWaiting', sayHTML('station.priorityFor', { goods, station: link(shipment.to), fee }));
  return '';
}

// an improvement that keeps only cargo this map has no wagons for (Cold Storage on the first maps) is not offered
const usefulHere = (game, imp) => !imp.keeps || imp.bonus || imp.keeps.some(kind => economyOf(game.world).cars.includes(kind));
