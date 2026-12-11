// The Finances dialog: bonds, the stock market, takeovers and operating a controlled railroad.
import { esc, money, byName, currency, fillSheet, patchSheet, dialogNote, companyLink, companyColor, masthead } from './common.js';
import { fmtDate, bookValue, rivalOf, stationsOf, companyName, companies, stockOf, issueBond, repayBond, nextBondRate, canIssueBond, declareBankruptcy, bankruptcyPlan, trackBanned, RESTARTED_SHARES, BOND_SIZE, BOND_RATE_LIMIT } from '../game.js';
import { MOODS, JUDGED_FROM, safeFromBoard } from '../board.js';
import { BLOCK, controller, buyShares, sellShares, floatOf, treasuryRoom, buyCost, sellProceeds, tender, tenderCost } from '../stocks.js';
import { takeOver, takeoverSummary } from '../takeover.js';
import { holdingsValue } from '../valuation.js';
import { operate, operateLimits, operateTargets } from '../operate.js';
import { servesTown } from '../rival-network.js';
import { shareChartHTML, wireShareChart } from '../sharechart.js';
import { climate } from '../climate.js';
import { YOU } from '../world.js';

const pct = rate => `${(rate * 100).toFixed(0)}%`;

export function openFinances({ game, openModal, toast, renderLedger }, tab = 'company') {
  const sheet = openModal('', 'paper finance');
  sheet.helpTopic = () => (operating != null ? 'stock-market/operate' : tab === 'stocks' ? 'stock-market' : 'money');
  const tabs = () => `<div class="tabs"><button class="${tab === 'company' ? 'on' : ''}" data-tab="company">Company</button><button class="${tab === 'stocks' ? 'on' : ''}" data-tab="stocks">Stock market</button></div>`;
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
      const who = holder => (+holder === company.owner ? 'treasury' : +holder === 0 ? 'you' : esc(companyName(game, holder)));
      const holders = [...Object.entries(stock.holders).map(([holder, shares]) => `${who(holder)} ${pctOf(stock, shares)}`), `public ${pctOf(stock, floatOf(stock))}`].join(' · ');
      const trend = stock.prev == null ? '' : stock.price > stock.prev * 1.005 ? '<span class="up">▲</span>' : stock.price < stock.prev * 0.995 ? '<span class="down">▼</span>' : '';
      const president = company.owner === YOU ? 'You' : esc(rivalOf(game, company.owner).president.name);
      const color = companyColor(game, company.owner);
      const cost = buyCost(stock);
      const canTake = company.owner !== YOU && controller(stock) === String(YOU);
      // (your own railroad: at least a tenth of its shares stays outside its treasury)
      const ownFull = company.owner === YOU && !treasuryRoom(stock, YOU, BLOCK);
      const tenders = floatOf(stock) >= BLOCK ? '' : Object.entries(stock.holders).filter(([holder]) => holder !== '0').map(([holder, shares]) =>
        `<button class="btn small" data-tender="${company.owner}" data-holder="${holder}" ${game.cash < tenderCost(stock, holder) || (company.owner === YOU && !treasuryRoom(stock, YOU, shares)) ? 'disabled' : ''}>`
        + `Tender for ${+holder === company.owner ? 'its treasury' : esc(companyName(game, holder))}’s ${pctOf(stock, shares)} · ${money(tenderCost(stock, holder))}</button>`).join('');
      return `<tr><td><b class="co" style="--c:${color}"><i class="co-dot"></i>${companyLink(game, company.owner, company.name)}</b><small>President: ${president}</small><small>${holders}</small>${ownFull ? '<small class="limit">At least 10% of its shares must stay outside its treasury</small>' : ''}</td>
        <td class="price">${money(stock.price)}${trend}</td>
        <td class="acts"><button class="btn small" data-buy="${company.owner}" ${floatOf(stock) < BLOCK || game.cash < cost || ownFull ? 'disabled' : ''}>Buy ${money(cost)}</button>
          <button class="btn ghost small" data-sell="${company.owner}" ${(stock.holders[0] ?? 0) < BLOCK ? 'disabled' : ''}>Sell ${money(sellProceeds(stock))}</button>
          ${canTake ? `<button class="btn small" data-operate="${company.owner}">Operate</button><button class="btn small" data-take="${company.owner}">Take over</button>` : ''}${tenders}</td></tr>`;
    }).join('');
    const threat = Object.entries(game.stock.holders).filter(([holder, shares]) => holder !== '0' && shares >= game.stock.shares * 0.25);
    return `${masthead('Exchange', 'Finances', fmtDate(game))}${tabs()}
      <table class="report summary">
        <tr><td>${companyLink(game, YOU, game.company)}’s cash</td><td>${money(game.cash)}</td></tr>
        <tr><td>Stock it holds in other railroads, if sold now</td><td>${money(holdingsValue(game, YOU))}</td></tr>
        <tr><td>Book value <small>what it owns less what it owes</small></td><td>${money(bookValue(game))}</td></tr>
        <tr><td>Market value <small>all ${game.stock.shares.toLocaleString('en-US')} shares at today’s price</small></td><td>${money(game.stock.price * game.stock.shares)}</td></tr>
      </table>
      ${shareChartHTML(game, currency(), chartWidth())}
      ${threat.map(([holder, shares]) => `<p class="danger-note">${companyLink(game, +holder, companyName(game, holder))} holds ${pctOf(game.stock, shares)} of ${companyLink(game, YOU, game.company)}. Above 50% it takes you over.</p>`).join('')}
      <table class="report stocks"><tr><th>Railroad</th><th>Share</th><th></th></tr>${rows}</table>
      <p class="fin-note"><i>Your railroad buys and sells stock with its own cash, in blocks of ${BLOCK.toLocaleString('en-US')},
        through a broker who buys 10% above the quoted price and sells 10% below it: its own (treasury stock) or other
        railroads’. Prices follow each railroad’s book value and profits, and the economic climate. Once the public holds
        none of a railroad’s stock, the rest can only be had by a tender offer: all of one holder’s shares at twice the
        market price. Hold over half of a rival to operate it at arm’s length or to take it over; if a rival gets over
        half of yours, it takes you over.</i></p>
      <button class="btn ghost" data-close>Close the books</button>`;
  };
  const companyHTML = () => {
    const rows = [...game.bondList].sort((a, b) => a.rate - b.rate).map(bond =>
      `<tr><td>Issued ${bond.issued}</td><td class="c">${pct(bond.rate)}</td><td>${money(bond.amount * bond.rate)}</td><td>${money(bond.amount)}</td></tr>`).join('');
    const interest = game.bondList.reduce((sum, bond) => sum + bond.amount * bond.rate, 0);
    const dearest = game.bondList.reduce((dearest, bond) => (!dearest || bond.rate > dearest.rate ? bond : dearest), null);
    const last = game.reports.at(-1);
    return `${masthead('Board of Directors', 'Finances', fmtDate(game))}${tabs()}
      <table class="report"><tr><th>Bond</th><th style="text-align:center">Rate</th><th style="text-align:right">Interest / yr</th><th>Principal</th></tr>
      ${rows || '<tr><td colspan="4" class="c">No bonds outstanding — the railroad is debt-free.</td></tr>'}
      <tr class="total"><td>Total</td><td></td><td>${money(interest)}</td><td>${money(game.bonds)}</td></tr></table>
      <table class="report summary">
        <tr><td>Economic climate</td><td>${climate(game).name}</td></tr>
        <tr><td>Cash</td><td>${money(game.cash)}</td></tr>
        <tr><td>Book value <small>what it owns (track, stations and trains at cost) less what it owes</small></td><td>${money(bookValue(game))}</td></tr>
        <tr><td>Revenue so far in ${game.date.year}</td><td>${money(game.ledger.revenue)}</td></tr>
        ${game.ledger.other ? `<tr><td>Priority shipments so far in ${game.date.year}</td><td>${money(game.ledger.other)}</td></tr>` : ''}
        ${last ? `<tr><td>Operating profit ${last.year}</td><td>${money(last.net)}</td></tr>` : ''}
        ${stockholdersRow()}
      </table>
      ${trackBanned(game) ? '<p class="danger-note">Since the bankruptcy, no new track until every bond is repaid and there is cash in hand.</p>' : ''}
      <div class="fin-actions">
        <button class="btn brass" data-issue ${canIssueBond(game) ? '' : 'disabled'}>Issue ${money(BOND_SIZE)} bond at ${pct(nextBondRate(game))}</button>
        <button class="btn brass" data-repay ${dearest && game.cash >= BOND_SIZE ? '' : 'disabled'}>${dearest ? `Repay a ${pct(dearest.rate)} bond` : 'Repay a bond'}</button>
      </div>
      ${canIssueBond(game) ? '' : `<p class="muted">The bankers will lend no more: a new bond would cost ${pct(nextBondRate(game))}.</p>`}
      <p class="fin-note"><i>Bonds come in ${money(BOND_SIZE)} blocks. Each one outstanding raises the rate on the next, and once a new one would cost ${pct(BOND_RATE_LIMIT)} the bankers lend no more. Repaying retires the dearest first. Interest is paid at year end.</i></p>
      <div class="fin-actions end"><button class="btn danger small" data-bankrupt>Declare bankruptcy…</button></div>
      <button class="btn ghost" data-close>Close the books</button>`;
  };
  // how the stockholders feel about the president (once they judge, from the third year)
  const stockholdersRow = () => {
    const board = game.board;
    if (!board || board.prices.length < JUDGED_FROM) return '';
    const note = board.mood === MOODS.length - 1 ? (safeFromBoard(game) ? 'but the treasury’s half of the stock keeps you in office' : 'another year of a falling share price and they throw you out') : 'they want a rising share price';
    return `<tr><td>Stockholders <small>${note}</small></td><td>${MOODS[board.mood]}</td></tr>`;
  };
  // bankruptcy is big and cannot be undone: first say what it means and ask again
  const bankruptHTML = () => {
    const plan = bankruptcyPlan(game);
    return `${masthead('Board of Directors', 'Bankruptcy?', fmtDate(game))}
      <div class="takeover-confirm">
        <p class="dek">${esc(game.company)} would go to court to be rid of its debts. This cannot be undone.</p>
        <table class="report summary">
          <tr><td>Bonds repaid from the cash</td><td>${plan.repaid.length}</td></tr>
          <tr><td>Bonds cancelled: half of the rest</td><td>${plan.cancelled.length}</td></tr>
          <tr><td>Bonds still owed</td><td>${plan.left.length}</td></tr>
          <tr><td>Its own stock, and what other railroads hold of it</td><td>cancelled</td></tr>
          <tr><td>Shares, all with the public</td><td>${RESTARTED_SHARES.toLocaleString('en-US')}</td></tr>
        </table>
        <p class="fin-note"><i>Until every bond is repaid and there is cash in hand, no new track may be laid. Each bankruptcy makes new bonds 1% dearer.</i></p>
        <div class="fin-actions"><button class="btn danger" data-confirm-bankrupt>Declare bankruptcy</button>
        <button class="btn ghost" data-cancel-bankrupt>Cancel</button></div>
      <button class="btn ghost" data-close>Close the books</button>
      </div>`;
  };
  // taking over is big and cannot be undone: first show what it brings and ask again
  const takeoverHTML = owner => {
    const summary = takeoverSummary(game, owner);
    const pctOf = (company, shares) => `${Math.round((100 * shares) / stockOf(game, company).shares)}%`;
    const others = summary.holdings.filter(holding => holding.owner !== YOU).map(holding => `${pctOf(holding.owner, holding.shares)} of ${esc(holding.name)}`).join(', ');
    const yours = summary.holdings.find(holding => holding.owner === YOU);
    return `${masthead('Exchange', 'Take over?', fmtDate(game))}
      <div class="takeover-confirm">
        <p class="dek">${esc(game.company)} would absorb <b>${esc(summary.name)}</b>. This cannot be undone.</p>
        <table class="report summary">
          <tr><td>Its cash, added to yours</td><td>${money(summary.cash)}</td></tr>
          <tr><td>Its bonds, owed by you from then on</td><td>${money(summary.bonds)}</td></tr>
          <tr><td>Its stations</td><td>${summary.stations} station${summary.stations === 1 ? '' : 's'}</td></tr>
          <tr><td>Its track</td><td>${summary.track} squares</td></tr>
          ${others ? `<tr><td>Stock it holds in other railroads: ${others}, if sold now</td><td>${money(summary.holdingsValue)}</td></tr>` : ''}
          ${yours ? `<tr><td>${pctOf(0, yours.shares)} of your own railroad’s stock, which becomes treasury stock</td><td>—</td></tr>` : ''}
        </table>
        <p class="fin-note"><i>Its trains ran unseen and do not come with it: run your own on its lines. Its rate wars with you end; those with other railroads become yours. The rest of its stock stays with its holders.</i></p>
        <div class="fin-actions"><button class="btn" data-confirm-take="${owner}">Take over ${esc(summary.name)}</button>
        <button class="btn ghost" data-cancel-take>Cancel</button></div>
      <button class="btn ghost" data-close>Close the books</button>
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
    const option = target => `<option value="${target.city.id}" ${target.city.id === buildTo ? 'selected' : ''}>${esc(target.city.name)} · ${target.miles} miles${target.own ? ' · link' : ''}</option>`;
    const fromOption = city => `<option value="${city.id}" ${city.id === buildFrom ? 'selected' : ''}>${esc(city.name)}</option>`;
    const blank = value => `<option value="" disabled ${value == null ? 'selected' : ''}>Choose a town</option>`;
    const profit = rival.stock.months.reduce((sum, month) => sum + month, 0);
    return `${masthead('Exchange', 'Operate', fmtDate(game))}
      <div class="operate">
        <p class="dek">You control <b>${companyLink(game, owner, rival.name)}</b>. It acts only on your orders: it builds when told to and issues no new bonds.</p>
        <table class="report summary">
          <tr><td>Its cash</td><td>${money(rival.cash)}</td></tr>
          <tr><td>Its bonds</td><td>${money(rival.bonds)}</td></tr>
          <tr><td>Its stations</td><td>${own.length}</td></tr>
          <tr><td>Its profit, last 12 months</td><td>${money(profit)}</td></tr>
        </table>
        <h3>Treasury</h3>
        <div class="fin-actions">${lim.take.map(amount => `<button class="btn small" data-op-take="${amount}" ${rival.cash < amount ? 'disabled' : ''}>Take ${money(amount)}</button>`).join('')}
          ${lim.give.map(amount => `<button class="btn ghost small" data-op-give="${amount}" ${game.cash < amount ? 'disabled' : ''}>Give ${money(amount)}</button>`).join('')}
          <button class="btn ghost small" data-op-buyback ${rival.bonds >= 500000 && rival.cash >= 500000 ? '' : 'disabled'}>Buy back a $500,000 bond</button></div>
        <h3>Build track</h3>
        ${served.length ? `<div class="op-build"><label>From <select id="op-from">${blank(buildFrom)}${served.map(fromOption).join('')}</select></label>
          <label>to <select id="op-to" ${from ? '' : 'disabled'}>${blank(buildTo)}${targets.map(option).join('')}</select></label>
          <button class="btn small" data-op-build ${from && buildTo != null ? '' : 'disabled'}>Order it to build</button></div>` : '<p class="muted">It serves no town to build from.</p>'}
        ${opResult ? `<p class="op-result ${opResult.ok ? 'ok' : 'warn'}" role="status">${esc(opResult.text)}</p>` : ''}
        <p class="fin-note"><i>Building to one of its own towns links the two. Building into a town another competitor
          serves starts a rate war there. Its earnings stay in its treasury: take them, or let them raise its share price.</i></p>
        <button class="btn ghost" data-op-back>Back to the market</button>
      </div>
      <button class="btn ghost" data-close>Close the books</button>`;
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
        : result.rateWar ? { ok: true, text: `Built into a competitor’s station in ${to.name}, for ${spent}: a rate war begins` }
        : { ok: true, text: `Built to ${to.name}, for ${spent}` };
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
