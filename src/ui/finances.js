// The Finances dialog: bonds, the stock market, takeovers and operating a controlled railroad.
import { esc, money, byName, currency, fillSheet, patchSheet, dialogNote, companyLink, companyColor, masthead } from './common.js';
import { fmtDate, bookValue, rivalOf, stationsOf, companyName, companies, stockOf, issueBond, repayBond, nextBondRate, canIssueBond, declareBankruptcy, bankruptcyPlan, trackBanned, RESTARTED_SHARES, BOND_SIZE, BOND_RATE_LIMIT } from '../game.js';
import { ANGRY, JUDGED_FROM, safeFromBoard } from '../board.js';
import { BLOCK, controller, buyShares, sellShares, floatOf, treasuryRoom, buyCost, sellProceeds, tender, tenderCost } from '../stocks.js';
import { takeOver, takeoverSummary } from '../takeover.js';
import { holdingsValue } from '../valuation.js';
import { operate, operateLimits, operateTargets } from '../operate.js';
import { servesTown } from '../rival-network.js';
import { shareChartHTML, wireShareChart } from '../sharechart.js';
import { YOU } from '../world.js';
import { say, sayHTML, spoken } from '../lang/index.js';

const pct = rate => `${(rate * 100).toFixed(0)}%`, inFull = count => spoken().number(count); // (12%; 100,000)

export function openFinances({ game, openModal, renderLedger }, tab = 'company') {
  const sheet = openModal('', 'paper finance');
  sheet.helpTopic = () => (operating != null ? 'stock-market/operate' : tab === 'stocks' ? 'stock-market' : 'money');
  const tabs = () => `<div class="tabs"><button class="${tab === 'company' ? 'on' : ''}" data-tab="company">${sayHTML('finances.company')}</button><button class="${tab === 'stocks' ? 'on' : ''}" data-tab="stocks">${sayHTML('finances.stockMarket')}</button></div>`;
  // the view shown, as a function giving its html: drawn afresh after the player's every action, and kept up to date
  // as the game goes on (sheet.live: only what changed is redrawn, so a chart being read is left alone)
  let view = null;
  const show = makeHtml => { view = makeHtml; fillSheet(sheet, makeHtml()); wireShareChart(sheet, currency()); };
  let lastLive = 0;
  sheet.live = () => {
    const now = performance.now(), focus = document.activeElement;
    if (now - lastLive < 400 || (sheet.contains(focus) && focus.matches('select, input'))) return;
    lastLive = now;
    if (patchSheet(sheet, view()).some(node => node.matches('.share-chart') || node.querySelector('.share-chart'))) wireShareChart(sheet, currency());
  };
  const draw = () => show(tab === 'stocks' ? stocksHTML : companyHTML);
  const drawTakeover = owner => show(() => takeoverHTML(owner));
  const drawOperate = owner => show(() => operateHTML(owner));
  const stocksHTML = () => {
    const pctOf = (stock, shares) => `${Math.round((100 * shares) / stock.shares)}%`;
    const rows = companies(game).map(company => {
      const stock = company.stock;
      const holding = ([holder, shares]) => { const percent = pctOf(stock, shares); return +holder === company.owner ? sayHTML('stocks.treasury', { percent }) : +holder === YOU ? sayHTML('stocks.you', { percent }) : sayHTML('stocks.holding', { holder: companyName(game, holder), percent }); };
      const holders = [...Object.entries(stock.holders).map(holding), sayHTML('stocks.public', { percent: pctOf(stock, floatOf(stock)) })].join(' · ');
      const trend = stock.prev == null ? '' : stock.price > stock.prev * 1.005 ? '<span class="up">▲</span>' : stock.price < stock.prev * 0.995 ? '<span class="down">▼</span>' : '';
      const president = company.owner === YOU ? sayHTML('stocks.youPresident') : sayHTML('stocks.president', { president: rivalOf(game, company.owner).president.name });
      const color = companyColor(game, company.owner);
      const cost = buyCost(stock);
      const canTake = company.owner !== YOU && controller(stock) === String(YOU);
      // (your own railroad: at least a tenth of its shares stays outside its treasury)
      const ownFull = company.owner === YOU && !treasuryRoom(stock, YOU, BLOCK);
      const tenders = floatOf(stock) >= BLOCK ? '' : Object.entries(stock.holders).filter(([holder]) => holder !== '0').map(([holder, shares]) =>
        `<button class="btn small" data-tender="${company.owner}" data-holder="${holder}" ${game.cash < tenderCost(stock, holder) || (company.owner === YOU && !treasuryRoom(stock, YOU, shares)) ? 'disabled' : ''}>`
        + `${+holder === company.owner ? sayHTML('stocks.tenderTreasury', { percent: pctOf(stock, shares), cost: money(tenderCost(stock, holder)) }) : sayHTML('stocks.tender', { holder: companyName(game, holder), percent: pctOf(stock, shares), cost: money(tenderCost(stock, holder)) })}</button>`).join('');
      return `<tr><td><b class="co" style="--c:${color}"><i class="co-dot"></i>${companyLink(game, company.owner, company.name)}</b><small>${president}</small><small>${holders}</small>${ownFull ? `<small class="limit">${sayHTML('stocks.limit')}</small>` : ''}</td>
        <td class="price">${money(stock.price)}${trend}</td>
        <td class="acts"><button class="btn small" data-buy="${company.owner}" ${floatOf(stock) < BLOCK || game.cash < cost || ownFull ? 'disabled' : ''}>${sayHTML('stocks.buy', { cost: money(cost) })}</button>
          <button class="btn ghost small" data-sell="${company.owner}" ${(stock.holders[0] ?? 0) < BLOCK ? 'disabled' : ''}>${sayHTML('stocks.sell', { price: money(sellProceeds(stock)) })}</button>
          ${canTake ? `<button class="btn small" data-operate="${company.owner}">${sayHTML('stocks.operate')}</button><button class="btn small" data-take="${company.owner}">${sayHTML('stocks.takeOver')}</button>` : ''}${tenders}</td></tr>`;
    }).join('');
    const threat = Object.entries(game.stock.holders).filter(([holder, shares]) => holder !== '0' && shares >= game.stock.shares * 0.25);
    return `${masthead(sayHTML('finances.exchange'), sayHTML('finances.title'), fmtDate(game))}${tabs()}
      <table class="report summary">
        <tr><td>${sayHTML('stocks.cashOf', { company: game.company })}</td><td>${money(game.cash)}</td></tr>
        <tr><td>${sayHTML('stocks.holdings')}</td><td>${money(holdingsValue(game, YOU))}</td></tr>
        <tr><td>${sayHTML('stocks.bookValue')} <small>${sayHTML('stocks.bookValueNote')}</small></td><td>${money(bookValue(game))}</td></tr>
        <tr><td>${sayHTML('stocks.marketValue')} <small>${sayHTML('stocks.marketValueNote', { shares: inFull(game.stock.shares) })}</small></td><td>${money(game.stock.price * game.stock.shares)}</td></tr>
      </table>
      ${shareChartHTML(game, currency(), chartWidth())}
      ${threat.map(([holder, shares]) => `<p class="danger-note">${sayHTML('stocks.danger', { railroad: { html: companyLink(game, +holder, companyName(game, holder)) }, percent: pctOf(game.stock, shares), company: game.company })}</p>`).join('')}
      <table class="report stocks"><tr><th>${sayHTML('stocks.railroad')}</th><th>${sayHTML('stocks.share')}</th><th></th></tr>${rows}</table>
      <p class="fin-note"><i>${sayHTML('stocks.note', { block: inFull(BLOCK) })}</i></p>
      <button class="btn ghost" data-close>${sayHTML('common.closeBooks')}</button>`;
  };
  const companyHTML = () => {
    const rows = [...game.bondList].sort((a, b) => a.rate - b.rate).map(bond =>
      `<tr><td>${sayHTML('finances.issued', { year: bond.issued })}</td><td class="c">${pct(bond.rate)}</td><td>${money(bond.amount * bond.rate)}</td><td>${money(bond.amount)}</td></tr>`).join('');
    const interest = game.bondList.reduce((sum, bond) => sum + bond.amount * bond.rate, 0);
    const dearest = game.bondList.reduce((dearest, bond) => (!dearest || bond.rate > dearest.rate ? bond : dearest), null);
    const last = game.reports.at(-1);
    return `${masthead(sayHTML('finances.board'), sayHTML('finances.title'), fmtDate(game))}${tabs()}
      <table class="report"><tr><th>${sayHTML('finances.bond')}</th><th style="text-align:center">${sayHTML('finances.rate')}</th><th style="text-align:right">${sayHTML('finances.interest')}</th><th>${sayHTML('finances.principal')}</th></tr>
      ${rows || `<tr><td colspan="4" class="c">${sayHTML('finances.noBonds')}</td></tr>`}
      <tr class="total"><td>${sayHTML('finances.total')}</td><td></td><td>${money(interest)}</td><td>${money(game.bonds)}</td></tr></table>
      <table class="report summary">
        <tr><td>${sayHTML('finances.climate')}</td><td>${sayHTML(`climates.${game.economy.state}`)}</td></tr>
        <tr><td>${sayHTML('finances.cash')}</td><td>${money(game.cash)}</td></tr>
        <tr><td>${sayHTML('finances.bookValue')} <small>${sayHTML('finances.bookValueNote')}</small></td><td>${money(bookValue(game))}</td></tr>
        <tr><td>${sayHTML('finances.revenue', { year: game.date.year })}</td><td>${money(game.ledger.revenue)}</td></tr>
        ${game.ledger.other ? `<tr><td>${sayHTML('finances.priority', { year: game.date.year })}</td><td>${money(game.ledger.other)}</td></tr>` : ''}
        ${last ? `<tr><td>${sayHTML('finances.profit', { year: last.year })}</td><td>${money(last.net)}</td></tr>` : ''}
        ${stockholdersRow()}
      </table>
      ${trackBanned(game) ? `<p class="danger-note">${sayHTML('finances.trackBanned')}</p>` : ''}
      <div class="fin-actions">
        <button class="btn brass" data-issue ${canIssueBond(game) ? '' : 'disabled'}>${sayHTML('finances.issue', { amount: money(BOND_SIZE), rate: pct(nextBondRate(game)) })}</button>
        <button class="btn brass" data-repay ${dearest && game.cash >= BOND_SIZE ? '' : 'disabled'}>${dearest ? sayHTML('finances.repayAt', { rate: pct(dearest.rate) }) : sayHTML('finances.repay')}</button>
      </div>
      ${canIssueBond(game) ? '' : `<p class="muted">${sayHTML('finances.noMoreBonds', { rate: pct(nextBondRate(game)) })}</p>`}
      <p class="fin-note"><i>${sayHTML('finances.note', { amount: money(BOND_SIZE), rate: pct(BOND_RATE_LIMIT) })}</i></p>
      <div class="fin-actions end"><button class="btn danger small" data-bankrupt>${sayHTML('finances.bankrupt')}</button></div>
      <button class="btn ghost" data-close>${sayHTML('common.closeBooks')}</button>`;
  };
  // how the stockholders feel about the president (once they judge, from the third year)
  const stockholdersRow = () => {
    const board = game.board;
    if (!board || board.prices.length < JUDGED_FROM) return '';
    const about = board.mood < ANGRY ? 'stockholdersNote' : safeFromBoard(game) ? 'stockholdersOutvoted' : 'stockholdersAngry';
    return `<tr><td>${sayHTML('finances.stockholders')} <small>${sayHTML(`finances.${about}`)}</small></td><td>${sayHTML(`moods.${board.mood}`)}</td></tr>`;
  };
  // bankruptcy is big and cannot be undone: first say what it means and ask again
  const bankruptHTML = () => {
    const plan = bankruptcyPlan(game);
    return `${masthead(sayHTML('finances.board'), sayHTML('finances.bankruptTitle'), fmtDate(game))}
      <div class="takeover-confirm">
        <p class="dek">${sayHTML('finances.bankruptText', { company: game.company })}</p>
        <table class="report summary">
          <tr><td>${sayHTML('finances.bondsRepaid')}</td><td>${plan.repaid.length}</td></tr>
          <tr><td>${sayHTML('finances.bondsCancelled')}</td><td>${plan.cancelled.length}</td></tr>
          <tr><td>${sayHTML('finances.bondsLeft')}</td><td>${plan.left.length}</td></tr>
          <tr><td>${sayHTML('finances.ownStock')}</td><td>${sayHTML('finances.cancelled')}</td></tr>
          <tr><td>${sayHTML('finances.sharesPublic')}</td><td>${inFull(RESTARTED_SHARES)}</td></tr>
        </table>
        <p class="fin-note"><i>${sayHTML('finances.bankruptNote')}</i></p>
        <div class="fin-actions"><button class="btn danger" data-confirm-bankrupt>${sayHTML('finances.confirmBankrupt')}</button>
        <button class="btn ghost" data-cancel-bankrupt>${sayHTML('common.cancel')}</button></div>
      <button class="btn ghost" data-close>${sayHTML('common.closeBooks')}</button>
      </div>`;
  };
  // taking over is big and cannot be undone: first show what it brings and ask again
  const takeoverHTML = owner => {
    const summary = takeoverSummary(game, owner);
    const pctOf = (owner, shares) => `${Math.round((100 * shares) / stockOf(game, owner).shares)}%`;
    const others = summary.holdings.filter(holding => holding.owner !== YOU).map(holding => say('takeover.partOf', { percent: pctOf(holding.owner, holding.shares), railroad: holding.name }));
    const yours = summary.holdings.find(holding => holding.owner === YOU);
    return `${masthead(sayHTML('finances.exchange'), sayHTML('takeover.title'), fmtDate(game))}
      <div class="takeover-confirm">
        <p class="dek">${sayHTML('takeover.text', { company: game.company, railroad: summary.name })}</p>
        <table class="report summary">
          <tr><td>${sayHTML('takeover.cash')}</td><td>${money(summary.cash)}</td></tr>
          <tr><td>${sayHTML('takeover.bonds')}</td><td>${money(summary.bonds)}</td></tr>
          <tr><td>${sayHTML('takeover.stations')}</td><td>${sayHTML('takeover.stationCount', { count: summary.stations })}</td></tr>
          <tr><td>${sayHTML('takeover.track')}</td><td>${sayHTML('takeover.squares', { count: summary.track })}</td></tr>
          ${others.length ? `<tr><td>${sayHTML('takeover.holdings', { holdings: others })}</td><td>${money(summary.holdingsValue)}</td></tr>` : ''}
          ${yours ? `<tr><td>${sayHTML('takeover.yourStock', { percent: pctOf(0, yours.shares) })}</td><td>—</td></tr>` : ''}
        </table>
        <p class="fin-note"><i>${sayHTML('takeover.note')}</i></p>
        <div class="fin-actions"><button class="btn" data-confirm-take="${owner}">${sayHTML('takeover.confirm', { railroad: summary.name })}</button>
        <button class="btn ghost" data-cancel-take>${sayHTML('common.cancel')}</button></div>
      <button class="btn ghost" data-close>${sayHTML('common.closeBooks')}</button>
      </div>`;
  };
  // the chart is drawn at the room the dialog gives it
  const chartWidth = () => { const style = getComputedStyle(sheet); return sheet.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight); };
  // Operate Railroad, as in the original: run a railroad you control at arm's length
  let operating = null, buildFrom = null, buildTo = null, opResult = null; // opResult: the last order's outcome, shown under the buttons
  const operateHTML = owner => {
    operating = owner;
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
  sheet.addEventListener('change', event => {
    if (event.target.id === 'op-from') { buildFrom = +event.target.value; buildTo = null; opResult = null; drawOperate(operating); }
    if (event.target.id === 'op-to') { buildTo = +event.target.value; opResult = null; drawOperate(operating); }
  });
  sheet.onclick = event => {
    const tabBtn = event.target.closest('[data-tab]');
    if (tabBtn) { tab = tabBtn.dataset.tab; return draw(); }
    const match = sel => event.target.closest(sel);
    if (match('[data-operate]')) { opResult = null; buildFrom = buildTo = null; return drawOperate(+match('[data-operate]').dataset.operate); }
    if (match('[data-op-back]')) { operating = null; opResult = null; return draw(); }
    if (operating != null) {
      const order = match('[data-op-take]') ? { take: +match('[data-op-take]').dataset.opTake } : match('[data-op-give]') ? { give: +match('[data-op-give]').dataset.opGive }
        : match('[data-op-buyback]') ? { buyBack: true } : match('[data-op-build]') ? { build: { from: buildFrom, to: buildTo } } : null;
      if (!order) return;
      const rival = rivalOf(game, operating), before = rival.cash;
      const result = operate(game, operating, order);
      // the outcome, right under the buttons: what was built and what it cost, or why not
      const to = order.build && game.world.cities[order.build.to], spent = money(before - rival.cash);
      opResult = !result.ok ? { ok: false, text: result.error }
        : !order.build ? null
        : result.rateWar ? { ok: true, text: say('operate.builtWar', { town: to.name, cost: spent }) }
        : { ok: true, text: say('operate.built', { town: to.name, cost: spent }) };
      if (order.build) buildFrom = buildTo = null; // ready for the next order
      drawOperate(operating); renderLedger();
      return;
    }
    if (match('[data-take]')) return drawTakeover(+match('[data-take]').dataset.take);
    if (match('[data-bankrupt]')) return show(bankruptHTML);
    if (match('[data-cancel-bankrupt]')) return draw();
    if (match('[data-confirm-bankrupt]')) { declareBankruptcy(game); draw(); renderLedger(); return; }
    if (match('[data-cancel-take]')) return draw();
    const result = match('[data-issue]') ? issueBond(game) : match('[data-repay]') ? repayBond(game)
      : match('[data-tender]') ? tender(game, YOU, +match('[data-tender]').dataset.tender, match('[data-tender]').dataset.holder)
      : match('[data-buy]') ? buyShares(game, YOU, +match('[data-buy]').dataset.buy) : match('[data-sell]') ? sellShares(game, YOU, +match('[data-sell]').dataset.sell)
      : match('[data-confirm-take]') ? takeOver(game, +match('[data-confirm-take]').dataset.confirmTake) : null;
    if (!result) return;
    draw(); renderLedger();
    if (!result.ok) dialogNote(result.error, 'warn');
  };
  draw();
}
