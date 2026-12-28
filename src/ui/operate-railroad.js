// Finances, Operate Railroad: as in the original, run a railroad you control at arm's length.
import { esc, money, byName, companyLink, masthead } from './common.js';
import { fmtDate, rivalOf, stationsOf, BOND_SIZE } from '../game.js';
import { operate, operateLimits, operateTargets } from '../operate.js';
import { servesTown } from '../rival-network.js';
import { say, sayHTML } from '../lang/index.js';

export function operateRailroad({ game, back, redraw, renderLedger }, owner) {
  let buildFrom = null, buildTo = null, opResult = null; // opResult: the last order's outcome, shown under the buttons
  const operateHTML = () => {
    const rival = rivalOf(game, owner), lim = operateLimits(game, owner);
    const own = stationsOf(game, owner);
    const served = game.world.cities.filter(city => own.some(station => servesTown(game, station, city.id))).sort(byName);
    // From and To start empty, and are emptied again after each order to build
    if (!served.some(city => city.id === buildFrom)) buildFrom = null;
    const from = buildFrom == null ? null : game.world.cities[buildFrom];
    // towns to build to: new ones, or its own (a link between two of its towns): the nearest, and the towns and
    // cities further afield, in one list, alphabetically
    const { near, far } = from ? operateTargets(game, owner, from.id) : { near: [], far: [] };
    const targets = [...near, ...far].sort((a, b) => byName(a.city, b.city));
    if (!targets.some(target => target.city.id === buildTo)) buildTo = null;
    const option = target => `<option value="${target.city.id}" ${target.city.id === buildTo ? 'selected' : ''}>${sayHTML(target.own ? 'operate.milesLink' : 'operate.miles', { town: target.city.name, miles: target.miles })}</option>`;
    const fromOption = city => `<option value="${city.id}" ${city.id === buildFrom ? 'selected' : ''}>${esc(city.name)}</option>`;
    const blank = value => `<option value="" disabled ${value == null ? 'selected' : ''}>${sayHTML('operate.choose')}</option>`;
    const profit = rival.stock.months.reduce((sum, month) => sum + month, 0);
    return `${masthead(sayHTML('finances.exchange'), sayHTML('operate.title'), fmtDate(game))}
      <div class="operate">
        <p class="dek">${sayHTML('operate.text', { railroad: { html: companyLink(game, owner, rival.name) } })}</p>
        <table class="report summary">
          <tr><td>${sayHTML('operate.cash')}</td><td>${money(rival.cash)}</td></tr>
          <tr><td>${sayHTML('operate.bonds')}</td><td>${money(rival.bonds)}</td></tr>
          <tr><td>${sayHTML('operate.stations')}</td><td>${own.length}</td></tr>
          <tr><td>${sayHTML('operate.profit')}</td><td>${money(profit)}</td></tr>
        </table>
        <h3>${sayHTML('operate.treasury')}</h3>
        <div class="fin-actions">${lim.take.map(amount => `<button class="btn small" data-op-take="${amount}" ${rival.cash < amount ? 'disabled' : ''}>${sayHTML('operate.take', { amount: money(amount) })}</button>`).join('')}
          ${lim.give.map(amount => `<button class="btn ghost small" data-op-give="${amount}" ${game.cash < amount ? 'disabled' : ''}>${sayHTML('operate.give', { amount: money(amount) })}</button>`).join('')}
          <button class="btn ghost small" data-op-buyback ${rival.bonds >= 500000 && rival.cash >= 500000 ? '' : 'disabled'}>${sayHTML('operate.buyBack', { amount: money(BOND_SIZE) })}</button></div>
        <h3>${sayHTML('operate.build')}</h3>
        ${served.length ? `<div class="op-build"><label>${sayHTML('operate.from')} <select id="op-from">${blank(buildFrom)}${served.map(fromOption).join('')}</select></label>
          <label>${sayHTML('operate.to')} <select id="op-to" ${from ? '' : 'disabled'}>${blank(buildTo)}${targets.map(option).join('')}</select></label>
          <button class="btn small" data-op-build ${from && buildTo != null ? '' : 'disabled'}>${sayHTML('operate.order')}</button></div>` : `<p class="muted">${sayHTML('operate.noTown')}</p>`}
        ${opResult ? `<p class="op-result ${opResult.ok ? 'ok' : 'warn'}" role="status">${esc(opResult.text)}</p>` : ''}
        <p class="fin-note"><i>${sayHTML('operate.note')}</i></p>
        <button class="btn ghost" data-op-back>${sayHTML('operate.back')}</button>
      </div>
      <button class="btn ghost" data-close>${sayHTML('common.closeBooks')}</button>`;
  };
  function order(orders) {
    const rival = rivalOf(game, owner), before = rival.cash;
    const result = operate(game, owner, orders);
    // the outcome, right under the buttons: what was built and what it cost, or why not
    const to = orders.build && game.world.cities[orders.build.to], spent = money(before - rival.cash);
    opResult = !result.ok ? { ok: false, text: result.error }
      : !orders.build ? null
      : result.rateWar ? { ok: true, text: say('operate.builtWar', { town: to.name, cost: spent }) }
      : { ok: true, text: say('operate.built', { town: to.name, cost: spent }) };
    if (orders.build) buildFrom = buildTo = null; // ready for the next order
    redraw(); renderLedger();
  }
  return {
    help: 'stock-market/operate',
    html: operateHTML,
    click(on) {
      const take = on('[data-op-take]'), give = on('[data-op-give]');
      if (take) order({ take: +take.opTake });
      else if (give) order({ give: +give.opGive });
      else if (on('[data-op-buyback]')) order({ buyBack: true });
      else if (on('[data-op-build]')) order({ build: { from: buildFrom, to: buildTo } });
      else if (on('[data-op-back]')) back();
    },
    change({ id, value }) {
      if (id === 'op-from') { buildFrom = +value; buildTo = null; } else if (id === 'op-to') buildTo = +value; else return;
      opResult = null; redraw();
    },
  };
}
