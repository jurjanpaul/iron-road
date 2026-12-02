// The Finances dialog: bonds, the stock market, takeovers and operating a controlled railroad.
import { esc, hex, money, byName, currency, fillSheet, patchSheet, dialogNote, companyLink, companyColor } from './common.js';
import { MONTHS, bookValue, rivalOf, stationsOf, issueBond, repayBond, nextBondRate, BOND_SIZE, MAX_BONDS } from '../game.js';
import { BLOCK, companies, controller, companyName, buyShares, sellShares, takeOver, holdingsValue, floatOf, buyCost, sellProceeds, tender, tenderCost, takeoverSummary } from '../stocks.js';
import { operate, operateLimits, operateTargets } from '../operate.js';
import { servesTown } from '../rivals.js';
import { shareChartHTML, wireShareChart } from '../sharechart.js';
import { climate } from '../climate.js';
import { YOU } from '../world.js';

const pct = r => `${(r * 100).toFixed(0)}%`;

export function openFinances({ game, openModal, toast, renderLedger }, tab = 'company') {
  const sheet = openModal('', 'paper finance');
  sheet.helpTopic = () => (operating != null ? 'stock-market/operate' : tab === 'stocks' ? 'stock-market' : 'money');
  const tabs = () => `<div class="tabs"><button class="${tab === 'company' ? 'on' : ''}" data-tab="company">Company</button><button class="${tab === 'stocks' ? 'on' : ''}" data-tab="stocks">Stock market</button></div>`;
  // the view shown, as a function giving its html: drawn afresh after the player's every action, and kept up to date
  // as the game goes on (sheet.live: only what changed is redrawn, so a chart being read is left alone)
  let view = null;
  const show = v => { view = v; fillSheet(sheet, v()); wireShareChart(sheet, currency()); };
  let lastLive = 0;
  sheet.live = () => {
    const now = performance.now(), focus = document.activeElement;
    if (now - lastLive < 400 || (sheet.contains(focus) && focus.matches('select, input'))) return;
    lastLive = now;
    if (patchSheet(sheet, view()).some(n => n.matches('.share-chart') || n.querySelector('.share-chart'))) wireShareChart(sheet, currency());
  };
  const draw = () => show(tab === 'stocks' ? stocksHTML : companyHTML);
  const drawTakeover = owner => show(() => takeoverHTML(owner));
  const drawOperate = owner => show(() => operateHTML(owner));
  const stocksHTML = () => {
    const pctOf = (s, n) => `${Math.round((100 * n) / s.shares)}%`;
    const rows = companies(game).map(c => {
      const s = c.stock;
      const who = k => (+k === c.owner ? 'treasury' : +k === 0 ? 'you' : esc(companyName(game, k)));
      const holders = [...Object.entries(s.holders).map(([k, n]) => `${who(k)} ${pctOf(s, n)}`), `public ${pctOf(s, floatOf(s))}`].join(' · ');
      const trend = s.prev == null ? '' : s.price > s.prev * 1.005 ? '<span class="up">▲</span>' : s.price < s.prev * 0.995 ? '<span class="down">▼</span>' : '';
      const president = c.owner === YOU ? 'You' : esc(rivalOf(game, c.owner).president.name);
      const color = companyColor(game, c.owner);
      const cost = buyCost(s);
      const canTake = c.owner !== YOU && controller(s) === String(YOU);
      const tenders = floatOf(s) >= BLOCK ? '' : Object.entries(s.holders).filter(([k]) => k !== '0').map(([k, n]) =>
        `<button class="btn small" data-tender="${c.owner}" data-holder="${k}" ${game.cash < tenderCost(s, k) ? 'disabled' : ''}>`
        + `Tender for ${+k === c.owner ? 'its treasury' : esc(companyName(game, k))}’s ${pctOf(s, n)} · ${money(tenderCost(s, k))}</button>`).join('');
      return `<tr><td><b class="co" style="--c:${color}"><i class="co-dot"></i>${companyLink(game, c.owner, c.name)}</b><small>President: ${president}</small><small>${holders}</small></td>
        <td class="price">${money(s.price)}${trend}</td>
        <td class="acts"><button class="btn small" data-buy="${c.owner}" ${floatOf(s) < BLOCK || game.cash < cost ? 'disabled' : ''}>Buy ${money(cost)}</button>
          <button class="btn ghost small" data-sell="${c.owner}" ${(s.holders[0] ?? 0) < BLOCK ? 'disabled' : ''}>Sell ${money(sellProceeds(s))}</button>
          ${canTake ? `<button class="btn small" data-operate="${c.owner}">Operate</button><button class="btn small" data-take="${c.owner}">Take over</button>` : ''}${tenders}</td></tr>`;
    }).join('');
    const threat = Object.entries(game.stock.holders).filter(([k, n]) => k !== '0' && n >= game.stock.shares * 0.25);
    return `<div class="masthead"><span>Exchange</span><h1>Finances</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>${tabs()}
      <table class="report summary">
        <tr><td>${companyLink(game, YOU, game.company)}’s cash</td><td>${money(game.cash)}</td></tr>
        <tr><td>Stock it holds in other railroads, if sold now</td><td>${money(holdingsValue(game, YOU))}</td></tr>
        <tr><td>Book value <small>what it owns less what it owes</small></td><td>${money(bookValue(game))}</td></tr>
        <tr><td>Market value <small>all ${game.stock.shares.toLocaleString('en-US')} shares at today’s price</small></td><td>${money(game.stock.price * game.stock.shares)}</td></tr>
      </table>
      ${shareChartHTML(game, currency(), chartWidth())}
      ${threat.map(([k, n]) => `<p class="danger-note">${companyLink(game, +k, companyName(game, k))} holds ${pctOf(game.stock, n)} of ${companyLink(game, YOU, game.company)}. Above 50% it takes you over.</p>`).join('')}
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
    const rows = [...game.bondList].sort((a, b) => a.rate - b.rate).map(b =>
      `<tr><td>Issued ${b.issued}</td><td class="c">${pct(b.rate)}</td><td>${money(b.amount * b.rate)}</td><td>${money(b.amount)}</td></tr>`).join('');
    const interest = game.bondList.reduce((t, b) => t + b.amount * b.rate, 0);
    const dearest = game.bondList.reduce((a, b) => (!a || b.rate > a.rate ? b : a), null);
    const last = game.reports.at(-1);
    return `<div class="masthead"><span>Board of Directors</span><h1>Finances</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>${tabs()}
      <table class="report"><tr><th>Bond</th><th style="text-align:center">Rate</th><th style="text-align:right">Interest / yr</th><th>Principal</th></tr>
      ${rows || '<tr><td colspan="4" class="c">No bonds outstanding — the railroad is debt-free.</td></tr>'}
      <tr class="total"><td>Total</td><td></td><td>${money(interest)}</td><td>${money(game.bonds)}</td></tr></table>
      <table class="report summary">
        <tr><td>Economic climate</td><td>${climate(game).name}</td></tr>
        <tr><td>Cash</td><td>${money(game.cash)}</td></tr>
        <tr><td>Book value <small>what it owns (track, stations and trains at cost) less what it owes</small></td><td>${money(bookValue(game))}</td></tr>
        <tr><td>Revenue so far in ${game.date.year}</td><td>${money(game.ledger.revenue)}</td></tr>
        ${last ? `<tr><td>Operating profit ${last.year}</td><td>${money(last.net)}</td></tr>` : ''}
      </table>
      <div class="fin-actions">
        <button class="btn brass" data-issue ${game.bondList.length >= MAX_BONDS ? 'disabled' : ''}>Issue ${money(BOND_SIZE)} bond at ${pct(nextBondRate(game))}</button>
        <button class="btn brass" data-repay ${dearest && game.cash >= BOND_SIZE ? '' : 'disabled'}>${dearest ? `Repay a ${pct(dearest.rate)} bond` : 'Repay a bond'}</button>
      </div>
      <p class="fin-note"><i>Bonds come in ${money(BOND_SIZE)} blocks, at most ${MAX_BONDS}. Each one outstanding raises the rate on the next; repaying retires the dearest first. Interest is paid at year end.</i></p>
      <button class="btn ghost" data-close>Close the books</button>`;
  };
  // taking over is big and cannot be undone: first show what it brings and ask again
  const takeoverHTML = owner => {
    const t = takeoverSummary(game, owner);
    const pctOf = (c, n) => `${Math.round((100 * n) / (c === 0 ? game.stock : rivalOf(game, c).stock).shares)}%`;
    const others = t.holdings.filter(h => h.owner !== YOU).map(h => `${pctOf(h.owner, h.shares)} of ${esc(h.name)}`).join(', ');
    const yours = t.holdings.find(h => h.owner === YOU);
    return `<div class="masthead"><span>Exchange</span><h1>Take over?</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>
      <div class="takeover-confirm">
        <p class="dek">${esc(game.company)} would absorb <b>${esc(t.name)}</b>. This cannot be undone.</p>
        <table class="report summary">
          <tr><td>Its cash, added to yours</td><td>${money(t.cash)}</td></tr>
          <tr><td>Its bonds, owed by you from then on</td><td>${money(t.bonds)}</td></tr>
          <tr><td>Its stations</td><td>${t.stations} station${t.stations === 1 ? '' : 's'}</td></tr>
          <tr><td>Its track</td><td>${t.track} squares</td></tr>
          ${others ? `<tr><td>Stock it holds in other railroads: ${others}, if sold now</td><td>${money(t.holdingsValue)}</td></tr>` : ''}
          ${yours ? `<tr><td>${pctOf(0, yours.shares)} of your own railroad’s stock, which becomes treasury stock</td><td>—</td></tr>` : ''}
        </table>
        <p class="fin-note"><i>Its trains ran unseen and do not come with it: run your own on its lines. Its rate wars with you end; those with other railroads become yours. The rest of its stock stays with its holders.</i></p>
        <div class="fin-actions"><button class="btn" data-confirm-take="${owner}">Take over ${esc(t.name)}</button>
        <button class="btn ghost" data-cancel-take>Cancel</button></div>
      <button class="btn ghost" data-close>Close the books</button>
      </div>`;
  };
  // the chart is drawn at the room the dialog gives it
  const chartWidth = () => { const cs = getComputedStyle(sheet); return sheet.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); };
  // Operate Railroad, as in the original: run a railroad you control at arm's length
  let operating = null, buildFrom = null, buildTo = null, opResult = null; // opResult: the last order's outcome, shown under the buttons
  const operateHTML = owner => {
    operating = owner;
    const r = rivalOf(game, owner), lim = operateLimits(game, owner);
    const own = stationsOf(game, owner);
    const served = game.world.cities.filter(c => own.some(s => servesTown(game, s, c.id))).sort(byName);
    // From and To start empty, and are emptied again after each order to build
    if (!served.some(c => c.id === buildFrom)) buildFrom = null;
    const from = buildFrom == null ? null : game.world.cities[buildFrom];
    // towns to build to: new ones, or its own (a link between two of its towns): the nearest, and the towns and
    // cities further afield, in one list, alphabetically
    const { near, far } = from ? operateTargets(game, owner, from.id) : { near: [], far: [] };
    const targets = [...near, ...far].sort((a, b) => byName(a.city, b.city));
    if (!targets.some(t => t.city.id === buildTo)) buildTo = null;
    const option = t => `<option value="${t.city.id}" ${t.city.id === buildTo ? 'selected' : ''}>${esc(t.city.name)} · ${t.miles} miles${t.own ? ' · link' : ''}</option>`;
    const fromOption = c => `<option value="${c.id}" ${c.id === buildFrom ? 'selected' : ''}>${esc(c.name)}</option>`;
    const blank = v => `<option value="" disabled ${v == null ? 'selected' : ''}>Choose a town</option>`;
    const profit = r.stock.months.reduce((a, b) => a + b, 0);
    return `<div class="masthead"><span>Exchange</span><h1>Operate</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>
      <div class="operate">
        <p class="dek">You control <b>${companyLink(game, owner, r.name)}</b>. It acts only on your orders: it builds when told to and issues no new bonds.</p>
        <table class="report summary">
          <tr><td>Its cash</td><td>${money(r.cash)}</td></tr>
          <tr><td>Its bonds</td><td>${money(r.bonds)}</td></tr>
          <tr><td>Its stations</td><td>${own.length}</td></tr>
          <tr><td>Its profit, last 12 months</td><td>${money(profit)}</td></tr>
        </table>
        <h3>Treasury</h3>
        <div class="fin-actions">${lim.take.map(a => `<button class="btn small" data-op-take="${a}" ${r.cash < a ? 'disabled' : ''}>Take ${money(a)}</button>`).join('')}
          ${lim.give.map(a => `<button class="btn ghost small" data-op-give="${a}" ${game.cash < a ? 'disabled' : ''}>Give ${money(a)}</button>`).join('')}
          <button class="btn ghost small" data-op-buyback ${r.bonds >= 500000 && r.cash >= 500000 ? '' : 'disabled'}>Buy back a $500,000 bond</button></div>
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
  sheet.addEventListener('change', e => {
    if (e.target.id === 'op-from') { buildFrom = +e.target.value; buildTo = null; opResult = null; drawOperate(operating); }
    if (e.target.id === 'op-to') { buildTo = +e.target.value; opResult = null; drawOperate(operating); }
  });
  sheet.onclick = e => {
    const t = e.target.closest('[data-tab]');
    if (t) { tab = t.dataset.tab; return draw(); }
    const b = sel => e.target.closest(sel);
    if (b('[data-operate]')) { opResult = null; buildFrom = buildTo = null; return drawOperate(+b('[data-operate]').dataset.operate); }
    if (b('[data-op-back]')) { operating = null; opResult = null; return draw(); }
    if (operating != null) {
      const order = b('[data-op-take]') ? { take: +b('[data-op-take]').dataset.opTake } : b('[data-op-give]') ? { give: +b('[data-op-give]').dataset.opGive }
        : b('[data-op-buyback]') ? { buyBack: true } : b('[data-op-build]') ? { build: { from: buildFrom, to: buildTo } } : null;
      if (!order) return;
      const r = rivalOf(game, operating), before = r.cash;
      const res = operate(game, operating, order);
      // the outcome, right under the buttons: what was built and what it cost, or why not
      const to = order.build && game.world.cities[order.build.to], spent = money(before - r.cash);
      opResult = !res.ok ? { ok: false, text: res.error }
        : !order.build ? null
        : res.rateWar ? { ok: true, text: `Built into a competitor’s station in ${to.name}, for ${spent}: a rate war begins` }
        : { ok: true, text: `Built to ${to.name}, for ${spent}` };
      if (order.build) buildFrom = buildTo = null; // ready for the next order
      drawOperate(operating); renderLedger();
      return;
    }
    if (b('[data-take]')) return drawTakeover(+b('[data-take]').dataset.take);
    if (b('[data-cancel-take]')) return draw();
    const r = b('[data-issue]') ? issueBond(game) : b('[data-repay]') ? repayBond(game)
      : b('[data-tender]') ? tender(game, YOU, +b('[data-tender]').dataset.tender, b('[data-tender]').dataset.holder)
      : b('[data-buy]') ? buyShares(game, YOU, +b('[data-buy]').dataset.buy) : b('[data-sell]') ? sellShares(game, YOU, +b('[data-sell]').dataset.sell)
      : b('[data-confirm-take]') ? takeOver(game, +b('[data-confirm-take]').dataset.confirmTake) : null;
    if (!r) return;
    draw(); renderLedger();
    if (!r.ok) dialogNote(r.error, 'warn');
  };
  draw();
}
