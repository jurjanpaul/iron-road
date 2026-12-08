// A town's council offering to buy new shares (town-offers.js), asked right after you build your station there:
// accept, for the money, or decline.
import { MONTHS, acceptTownOffer } from '../game.js';
import { money, esc } from './common.js';

export function createTownOffer({ game, openModal, closeModal, toast }) {
  function showOffer(o) {
    const each = `${game.scenario?.currency ?? '$'}${o.price.toFixed(2)}`, after = (game.stock.shares + o.shares).toLocaleString('en-US');
    const sheet = openModal(`<div class="masthead"><span>Town council</span><h1>An offer</h1><span>${MONTHS[game.date.month]} ${game.date.year}</span></div><div class="rule"></div>
      <p class="dek town-offer">The council of ${esc(o.name)}, glad of the railway, offers to buy ${o.shares.toLocaleString('en-US')} new shares of ${esc(game.company)} at today’s price of ${each}: ${money(o.amount)} for your railroad, with no broker’s fee.</p>
      <p class="dek">The new shares would go to the public: ${after} shares in all, and ${o.shares.toLocaleString('en-US')} more for a rival to buy.</p>
      <div class="fin-actions"><button class="btn" data-accept-offer>Accept ${money(o.amount)}</button><button class="btn ghost" data-close>Decline</button></div>`, 'paper', { help: 'stock-market/town-offers' });
    sheet.querySelector('[data-accept-offer]').onclick = () => {
      if (!acceptTownOffer(game, o).ok) return;
      closeModal();
      toast(`${o.name} buys ${o.shares.toLocaleString('en-US')} new shares: ${money(o.amount)}`);
    };
  }
  return { showOffer };
}
