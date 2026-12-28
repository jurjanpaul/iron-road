// Finances, the stock market: every railroad's shares, to buy, sell or bid for, and from there the railroads you control.
import { money, currency, companyLink, companyColor, masthead, partOf, inFull } from './common.js';
import { fmtDate, bookValue, rivalOf, companyName, companies } from '../game.js';
import { BLOCK, controller, buyShares, sellShares, floatOf, treasuryRoom, buyCost, sellProceeds, tender, tenderCost } from '../stocks.js';
import { holdingsValue } from '../valuation.js';
import { shareChartHTML } from '../sharechart.js';
import { operateRailroad } from './operate-railroad.js';
import { takeoverConfirm } from './takeover-confirm.js';
import { YOU } from '../world.js';
import { sayHTML } from '../lang/index.js';

export const stockMarket = dialog => ({
  help: 'stock-market',
  html: () => stocksHTML(dialog),
  click(on) {
    const { game, show, done } = dialog;
    const bid = on('[data-tender]'), buy = on('[data-buy]'), sell = on('[data-sell]'), run = on('[data-operate]'), take = on('[data-take]');
    if (bid) done(tender(game, YOU, +bid.tender, bid.holder));
    else if (buy) done(buyShares(game, YOU, +buy.buy));
    else if (sell) done(sellShares(game, YOU, +sell.sell));
    else if (run) show(operateRailroad(dialog, +run.operate));
    else if (take) show(takeoverConfirm(dialog, +take.take));
  },
});

function stocksHTML({ game, tabs, chartWidth }) {
  const rows = companies(game).map(company => {
    const stock = company.stock;
    const holding = ([holder, shares]) => { const percent = partOf(stock, shares); return +holder === company.owner ? sayHTML('stocks.treasury', { percent }) : +holder === YOU ? sayHTML('stocks.you', { percent }) : sayHTML('stocks.holding', { holder: companyName(game, holder), percent }); };
    const holders = [...Object.entries(stock.holders).map(holding), sayHTML('stocks.public', { percent: partOf(stock, floatOf(stock)) })].join(' · ');
    const trend = stock.prev == null ? '' : stock.price > stock.prev * 1.005 ? '<span class="up">▲</span>' : stock.price < stock.prev * 0.995 ? '<span class="down">▼</span>' : '';
    const president = company.owner === YOU ? sayHTML('stocks.youPresident') : sayHTML('stocks.president', { president: rivalOf(game, company.owner).president.name });
    const color = companyColor(game, company.owner);
    const cost = buyCost(stock);
    const canTake = company.owner !== YOU && controller(stock) === String(YOU);
    // (your own railroad: at least a tenth of its shares stays outside its treasury)
    const ownFull = company.owner === YOU && !treasuryRoom(stock, YOU, BLOCK);
    const tenders = floatOf(stock) >= BLOCK ? '' : Object.entries(stock.holders).filter(([holder]) => holder !== '0').map(([holder, shares]) =>
      `<button class="btn small" data-tender="${company.owner}" data-holder="${holder}" ${game.cash < tenderCost(stock, holder) || (company.owner === YOU && !treasuryRoom(stock, YOU, shares)) ? 'disabled' : ''}>`
      + `${+holder === company.owner ? sayHTML('stocks.tenderTreasury', { percent: partOf(stock, shares), cost: money(tenderCost(stock, holder)) }) : sayHTML('stocks.tender', { holder: companyName(game, holder), percent: partOf(stock, shares), cost: money(tenderCost(stock, holder)) })}</button>`).join('');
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
    ${threat.map(([holder, shares]) => `<p class="danger-note">${sayHTML('stocks.danger', { railroad: { html: companyLink(game, +holder, companyName(game, holder)) }, percent: partOf(game.stock, shares), company: game.company })}</p>`).join('')}
    <table class="report stocks"><tr><th>${sayHTML('stocks.railroad')}</th><th>${sayHTML('stocks.share')}</th><th></th></tr>${rows}</table>
    <p class="fin-note"><i>${sayHTML('stocks.note', { block: inFull(BLOCK) })}</i></p>
    <button class="btn ghost" data-close>${sayHTML('common.closeBooks')}</button>`;
}
