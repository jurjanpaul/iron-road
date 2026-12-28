// Finances, declaring bankruptcy: it is big and cannot be undone, so first this says what it means and asks again.
import { money, masthead, inFull } from './common.js';
import { fmtDate, declareBankruptcy, bankruptcyPlan, RESTARTED_SHARES } from '../game.js';
import { sayHTML } from '../lang/index.js';

export const bankruptcyConfirm = ({ game, back, done }) => ({
  help: 'money',
  html: () => bankruptHTML(game),
  click(on) {
    if (on('[data-confirm-bankrupt]')) { declareBankruptcy(game); done(); } else if (on('[data-cancel-bankrupt]')) back();
  },
});

function bankruptHTML(game) {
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
}
