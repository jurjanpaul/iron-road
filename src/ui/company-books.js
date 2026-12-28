// Finances, the company's own books: its bonds, cash, revenue and stockholders.
import { money, masthead } from './common.js';
import { fmtDate, bookValue, issueBond, repayBond, nextBondRate, canIssueBond, trackBanned, BOND_SIZE, BOND_RATE_LIMIT } from '../game.js';
import { ANGRY, JUDGED_FROM, safeFromBoard } from '../board.js';
import { bankruptcyConfirm } from './bankruptcy-confirm.js';
import { sayHTML } from '../lang/index.js';

const pct = rate => `${(rate * 100).toFixed(0)}%`; // (12%)

export const companyBooks = dialog => ({
  help: 'money',
  html: () => companyHTML(dialog),
  click(on) {
    if (on('[data-issue]')) dialog.done(issueBond(dialog.game));
    else if (on('[data-repay]')) dialog.done(repayBond(dialog.game));
    else if (on('[data-bankrupt]')) dialog.show(bankruptcyConfirm(dialog));
  },
});

function companyHTML({ game, tabs }) {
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
      ${stockholdersRow(game)}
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
}
// how the stockholders feel about the president (once they judge, from the third year)
function stockholdersRow(game) {
  const board = game.board;
  if (!board || board.prices.length < JUDGED_FROM) return '';
  const about = board.mood < ANGRY ? 'stockholdersNote' : safeFromBoard(game) ? 'stockholdersOutvoted' : 'stockholdersAngry';
  return `<tr><td>${sayHTML('finances.stockholders')} <small>${sayHTML(`finances.${about}`)}</small></td><td>${sayHTML(`moods.${board.mood}`)}</td></tr>`;
}
