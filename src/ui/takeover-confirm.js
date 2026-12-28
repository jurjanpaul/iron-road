// Finances, taking over a railroad: it is big and cannot be undone, so first this shows what it brings and asks again.
import { money, masthead, partOf } from './common.js';
import { fmtDate, stockOf } from '../game.js';
import { takeOver, takeoverSummary } from '../takeover.js';
import { YOU } from '../world.js';
import { say, sayHTML } from '../lang/index.js';

export const takeoverConfirm = ({ game, back, done }, owner) => ({
  help: 'stock-market',
  html: () => takeoverHTML(game, owner),
  click(on) {
    if (on('[data-confirm-take]')) done(takeOver(game, owner)); else if (on('[data-cancel-take]')) back();
  },
});

function takeoverHTML(game, owner) {
  const summary = takeoverSummary(game, owner);
  const others = summary.holdings.filter(holding => holding.owner !== YOU).map(holding => say('takeover.partOf', { percent: partOf(stockOf(game, holding.owner), holding.shares), railroad: holding.name }));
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
        ${yours ? `<tr><td>${sayHTML('takeover.yourStock', { percent: partOf(game.stock, yours.shares) })}</td><td>—</td></tr>` : ''}
      </table>
      <p class="fin-note"><i>${sayHTML('takeover.note')}</i></p>
      <div class="fin-actions"><button class="btn" data-confirm-take="${owner}">${sayHTML('takeover.confirm', { railroad: summary.name })}</button>
      <button class="btn ghost" data-cancel-take>${sayHTML('common.cancel')}</button></div>
    <button class="btn ghost" data-close>${sayHTML('common.closeBooks')}</button>
    </div>`;
}
