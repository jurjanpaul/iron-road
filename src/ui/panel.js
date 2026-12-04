// The side panel's views of what is in focus: a station (yours, or a rival's), a train, a town, an industry or a
// piece of land; with no focus, or another tool in hand, the tool's own help (map-tools.js).
import { CARGO, INDUSTRY, LEVEL_OUTPUT, millCapacity, economyOf, townBuys, isMill, yieldsOf, usesOf, industryPlural } from '../economy.js';
import { YOU } from '../world.js';
import { andOr } from '../format.js';

import { STATION_TYPES, nextStationType, loadByType, rivalOf, IMPROVEMENTS, trainMaintenance, trainById, standsAt, stopNow, stopNext, routeOf, stopStation } from '../game.js';
import { T } from '../world.js';
import { warBan, banEnds } from '../ratewars.js';
import { controller, companyName } from '../stocks.js';
import { $, hex, money, esc, companyLink, companyColor, chips, fmtRate } from './common.js';
// "a", "a and b", "a, b and c"
const capital = s => s[0].toUpperCase() + s.slice(1);

const TERRAIN_NAME = { [T.OCEAN]: 'Ocean', [T.LAKE]: 'Lake', [T.CLEAR]: 'Farmland', [T.WOODS]: 'Woods', [T.HILLS]: 'Hills', [T.MOUNTAINS]: 'Mountains' };
const LEVEL_NAME = ['', 'small', 'growing', 'large', 'booming'];

export function createPanel({ game, st, places, toolHTML }) {
  const { placeLink, routeLine } = places;

  function stationHTML(s) {
    const supply = Object.fromEntries(Object.entries(s.supply).map(([k, v]) => [k, fmtRate(v)]));
    const waiting = Object.entries(s.waiting).filter(([, v]) => v > 0).map(([k, v]) =>
      `<div class="bar"><span>${CARGO[k].name}</span><i style="--w:${Math.min(100, (v / 16) * 100)}%;--c:${hex(CARGO[k].color)}"></i><b>${Math.floor(v)}</b></div>`).join('');
    const calling = game.trains.filter(t => routeOf(t).includes(s.id));
    const next = nextStationType(s);
    const upCost = next && STATION_TYPES[next].cost - STATION_TYPES[s.type].cost;
    const upgrade = next
      ? `<button class="btn small" data-upgrade="${s.id}" ${upCost > game.cash ? 'disabled' : ''}>Upgrade to ${STATION_TYPES[next].name} · ${money(upCost)}</button>`
        + (upCost > game.cash ? '<small class="warn-note">Not enough cash</small>' : '')
        + `<small class="muted"> reaches ${STATION_TYPES[next].radius * 2 + 1}×${STATION_TYPES[next].radius * 2 + 1}</small>`
      : '';
    const war = game.rateWars.find(w => w.stations.includes(s.id));
    if (s.owner) {
      const r = rivalOf(game, s.owner);
      return `<p class="sub">${STATION_TYPES[s.type].name} of <span class="co" style="--c:${hex(r.color)}"><i class="co-dot"></i>${companyLink(game, s.owner, r.name)}</span> · opened ${s.built}</p>
        ${war ? rateWarHTML(war) : ''}
        <h4>Supplies (carloads / month)</h4><div class="chips">${chips(supply)}</div>
        <h4>Accepts</h4><div class="chips">${chips(Object.fromEntries([...s.demand].map(k => [k, null])))}</div>
        ${controller(r.stock) === String(YOU) ? earnedHTML(s) : ''}
        <p class="muted">${companyLink(game, s.owner, r.name)}'s trains run unseen. ${warBan(game, s, YOU)
          ? `Having lost the rate war over it, you may challenge them here again from ${banEnds(warBan(game, s, YOU))}.`
          : 'Lay your track into this station to challenge them to a rate war for it.'}</p>`;
    }
    return `<p class="sub">${STATION_TYPES[s.type].name} · opened ${s.built}</p>${upgrade}${war ? rateWarHTML(war) : ''}${priorityStationHTML(s)}
      <h4>Supplies (carloads / month)</h4><div class="chips">${chips(supply)}</div>
      <h4>Accepts</h4><div class="chips">${chips(Object.fromEntries([...s.demand].map(k => [k, null])))}</div>
      <h4>Waiting on the platform</h4>${waiting || '<p class="muted">Nothing waiting yet</p>'}
      <h4>Trains calling</h4>${calling.map(t => `<div class="calling">
          <button class="link" data-train="${t.id}">${esc(t.name)}</button><p class="route-line">${routeLine(t, s.id)}</p></div>`).join('')
        || '<p class="muted">None — buy a train to serve this station.</p>'}
      ${earnedHTML(s)}
      <h4>Improvements</h4><div class="imps">${Object.entries(IMPROVEMENTS).filter(([, imp]) => usefulHere(imp)).map(([id, imp]) => s.improvements.includes(id)
        ? `<div class="imp owned" title="${esc(imp.desc)}"><b>✓ ${imp.name}</b><small>${esc(imp.desc)}</small></div>`
        : `<button class="imp" data-imp="${id}" data-st="${s.id}" ${imp.cost > game.cash ? 'disabled' : ''}><b>${imp.name}</b>`
          + `<span>${money(imp.cost)}${imp.cost > game.cash ? ' · not enough cash' : ''}</span><small>${esc(imp.desc)}</small></button>`).join('')}</div>`;
  }

  // what a station has earned its railroad: half of each fare picked up there, half of each delivered (yours,
  // or a railroad you control)
  const earnedHTML = s => `<h4>Earned so far</h4><p class="earned">${money(s.earned ?? 0)}</p>`;

  function rateWarHTML(w) {
    const side = k => { const o = w.owners[k]; return { owner: o, name: companyName(game, o), color: companyColor(game, o), score: w.score[k] }; };
    const [a, b] = [side(0), side(1)];
    const total = Math.max(1, a.score + b.score);
    return `<div class="war"><h4>Rate war for ${esc(game.world.cities[w.city].name)} <small class="h4note">month ${w.months} of 12</small></h4>
      <div class="war-bar"><i style="--w:${(100 * a.score) / total}%;--c:${a.color}"></i><i style="--w:${(100 * b.score) / total}%;--c:${b.color}"></i></div>
      <div class="war-names"><span>${companyLink(game, a.owner, a.name)} ${a.score.toFixed(0)}</span><span>${b.score.toFixed(0)} ${companyLink(game, b.owner, b.name)}</span></div>
      ${w.owners.includes(0) ? `<p class="muted">Each month, station size, improvements and loads handled at each side’s station
        score points; the challenger’s trains may call here and their loads count too. If the challenger wins, this station
        passes to it. The loser’s line into this station is torn up.</p>` : ''}</div>`;
  }

  function trainStatus(t) {
    if (t.route.length < 2) return '<span class="warn">No route: use “Change route &amp; cars”</span>';
    const at = standsAt(game, t);
    if (t.state === 'shop') return `Leaving the engine shop at ${placeLink(game.stations[t.builtAt])}`;
    if (t.state === 'loading') return `Loading at ${placeLink(at)}`;
    const next = stopNext(t), to = next == null ? 'its route' : placeLink(game.stations[stopStation(t, next)]);
    if (t.state === 'stuck') return `<span class="warn">Cannot reach ${to}</span>`;
    return `En route to ${to}`;
  }

  function loadHTML(t) {
    const l = loadByType(t);
    const row = (label, full, cars, percent, color) =>
      `<div class="load-row"><span>${label}</span><i style="--w:${percent}%;--c:${color}"></i><b>${full}/${cars} · ${percent}%</b></div>`;
    return `<h4>Load <small class="h4note">${l.full} of ${l.cars} wagons full · ${l.percent}%</small></h4>
      ${l.types.map(x => row(CARGO[x.type].name, x.full, x.cars, x.percent, `${hex(CARGO[x.type].color)}`)).join('')}`;
  }

  // a priority shipment at this station: waiting here (left here by a train, or where it starts), or wanted here
  function priorityStationHTML(s) {
    const pr = game.priority;
    if (!pr) return '';
    const cargo = CARGO[pr.cargo].name, fee = money(Math.round(pr.fee));
    if (s.id === pr.to) return `<div class="priority-note"><b>Priority shipment wanted here</b><span>${cargo} from ${placeLink(game.stations[pr.from])} · ${fee} if delivered now</span></div>`;
    if (pr.stocked.includes(s.id)) return `<div class="priority-note"><b>Priority shipment waiting</b><span>${cargo} for ${placeLink(game.stations[pr.to])} · ${fee} if delivered now. Any train with a ${cargo.toLowerCase()} car calling here picks it up.</span></div>`;
    return '';
  }

  function trainHTML(t) {
    const consist = t.wagons.map(({ type: c, load }) => `<span class="car ${load ? 'full' : ''}" style="--c:${hex(CARGO[c].color)}" title="${CARGO[c].name}${load ? ' (loaded)' : ''}"></span>`).join('');
    const coming = t.newCars && `<p class="sub">New cars, to go on at its next stop:</p><div class="consist">${t.newCars.map(c => `<span class="car" style="--c:${hex(CARGO[c].color)}" title="${CARGO[c].name}"></span>`).join('')}</div>`;
    const route = routeOf(t).map((id, k) => `<li class="${k === stopNow(t) ? 'here' : ''}">${placeLink(game.stations[id])}</li>`).join('');
    return `${t.route.length ? `<p class="route-line">${routeLine(t)}</p>` : ''}<p class="sub">${t.loco.wheels} ${esc(t.loco.name)} · ${t.loco.mph} mph</p>
      <button class="btn small brass" data-edit="${t.id}">Change route &amp; cars</button>
      ${t.priority && game.priority ? `<div class="priority-note"><b>Carrying the priority shipment</b><span>${CARGO[game.priority.cargo].name} for ${placeLink(game.stations[game.priority.to])} · ${money(Math.round(game.priority.fee))} if delivered now</span></div>` : ''}
      <h4>Route</h4><ol class="route">${route}</ol>
      <p>${trainStatus(t)}</p>
      <div class="consist"><span class="loco"></span>${consist}</div>
      ${coming || ''}
      ${loadHTML(t)}
      <div class="stats"><div><small>This year</small><b>${money(t.revenueYear)}</b></div><div><small>Lifetime</small><b>${money(t.revenueTotal)}</b></div><div><small>Last trip</small><b>${money(t.lastTrip)}</b></div></div>
      ${maintenanceHTML(t)}`;
  }

  // the original's train income report: what it earns against what it costs to keep
  function maintenanceHTML(t) {
    const cost = trainMaintenance(game, t), age = game.date.year - t.built;
    const shop = routeOf(t).some(id => game.stations[id].improvements.some(i => IMPROVEMENTS[i].maintains));
    const last = t.lastYear, net = last && last.revenue - last.maint;
    return `<div class="stats">
        <div><small>Maintenance a year</small><b>${money(-cost)}</b></div>
        <div><small>Last year, after maintenance</small><b class="${net < 0 ? 'loss' : ''}">${last ? money(net) : '—'}</b></div>
        <div><small>Engine age</small><b>${age} yr${age === 1 ? '' : 's'}</b></div>
      </div>
      ${shop ? '' : '<p class="muted small-note">No stop on its route has an engine or maintenance shop: it pays full maintenance and wears out twice as fast.</p>'}`;
  }

  // an improvement that keeps only cargo this map has no wagons for (Cold Storage on the first maps) is not offered
  const usefulHere = imp => !imp.keeps || imp.bonus || imp.keeps.some(k => economyOf(game.world).cars.includes(k));
  // who buys a cargo, as words: "steel mills", "towns and cities", "cities and factories"
  function buyersOf(eco, type, startOfSentence) {
    const who = [];
    if (eco.towns[2].includes(type)) who.push('towns and cities'); else if (eco.towns[3].includes(type)) who.push('cities');
    for (const t of eco.industries) if (usesOf(t).includes(type)) who.push(industryPlural(t));
    return andOr(who, 'and') || (startOfSentence ? 'No one here' : 'no one here');
  }

  function industryHTML(ind) {
    const spec = INDUSTRY[ind.type];
    const out = Object.entries(yieldsOf(ind.type)).filter(([k]) => economyOf(game.world).cars.includes(k)).map(([k, v]) => `${(v * LEVEL_OUTPUT[ind.level]).toFixed(1)} carloads of ${CARGO[k].name.toLowerCase()} a month`).join(', ');
    const pips = [1, 2, 3, 4].map(k => `<i class="${k <= ind.level ? 'on' : ''}"></i>`).join('');
    const eco = economyOf(game.world), lower = k => CARGO[k].name.toLowerCase();
    const inputs = (spec.takes ?? []).filter(k => eco.cars.includes(k));
    const what = isMill(ind.type)
      ? `Turns ${andOr(inputs.map(lower), 'and')} into ${lower(spec.makes)}, which ${buyersOf(eco, spec.makes, false)} buy. With a station covering it, it uses up to ${millCapacity(ind).toFixed(1)}
        loads a month from ${andOr(eco.industries.filter(t => inputs.some(k => yieldsOf(t)[k] || INDUSTRY[t].makes === k)).map(industryPlural), 'and')} in the same area, and every load of ${andOr(inputs.map(lower), 'or')} delivered by train becomes another load of ${lower(spec.makes)}.`
      : `Produces ${out}. ${Object.keys(yieldsOf(ind.type)).filter(k => eco.cars.includes(k)).map(k => `${capital(buyersOf(eco, k, true))} buy ${lower(k)}.`).join(' ')}`;
    const grow = (isMill(ind.type) ? `Deliver 12 loads of ${andOr(inputs.map(lower), 'or')} by train in a year to expand it.` : 'Carry away half its yearly output to expand it; two idle years and it shrinks.')
      + (spec.grows && eco.cars.includes(spec.grows) ? ` Twelve loads of ${lower(spec.grows)} delivered in a year expand it too.` : '');
    return `<p class="level">${pips} <span>${LEVEL_NAME[ind.level]}</span></p><p>${what}</p><p class="muted">${grow} This year so far: ${Math.floor(ind.carried)} loads.</p>`;
  }

  // what an industry is, in a line: 'Mill · steel → goods', 'Industry · cotton, nitrate'
  function industryKind(ind) {
    const eco = economyOf(game.world), spec = INDUSTRY[ind.type], lower = k => CARGO[k].name.toLowerCase();
    if (isMill(ind.type)) return `Mill · ${spec.takes.filter(k => eco.cars.includes(k)).map(lower).join(', ')} → ${lower(spec.makes)}`;
    return `Industry · ${Object.keys(yieldsOf(ind.type)).filter(k => eco.cars.includes(k)).map(lower).join(', ')}`;
  }

  function tileHTML({ x, y }) {
    const { world } = game;
    const i = y * world.w + x;
    const city = world.cityAt[i] >= 0 ? world.cities[world.cityAt[i]] : null;
    const ind = world.industryAt[i] >= 0 ? world.industries[world.industryAt[i]] : null;
    const bits = [TERRAIN_NAME[world.terrain[i]]];
    if (world.river[i]) bits.push('river');
    if (world.track[i]) bits.push('your track');
    return `<p class="sub">${ind ? industryKind(ind) : `${bits.join(' · ')}${city ? ` · ${['', 'village', 'town', 'city'][city.size]}` : ''}`}</p>
      ${ind ? industryHTML(ind) : ''}
      ${city ? `<p>Supplies and accepts passengers and mail${townBuys(economyOf(world), city.size).length ? `; buys ${andOr(townBuys(economyOf(world), city.size).map(k => CARGO[k].name.toLowerCase()), 'and')}` : ''}.</p>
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
    const html = (st.tool === 'inspect' && focusHTML(st.selected)) || toolHTML();
    const el = $('#context');
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
  }

  return { renderContext, trainStatus, focusHTML };
}
