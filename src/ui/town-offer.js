// A town's council offering to buy new shares (town-offers.js), asked right after you build your station there:
// accept, for the money, or decline.
import { fmtDate, acceptTownOffer } from '../game.js';
import { money, esc, masthead } from './common.js';

export function createTownOffer({ game, openModal, closeModal, toast }) {
  function showOffer(offer) {
    const each = `${game.scenario?.currency ?? '$'}${offer.price.toFixed(2)}`;
    const sheet = openModal(`${masthead('Town council', 'An offer', fmtDate(game))}
      <p class="dek town-offer">The council of ${esc(offer.name)}, glad of the railway, offers to buy ${offer.shares.toLocaleString('en-US')} new shares of ${esc(game.company)} at today’s price of ${each}: ${money(offer.amount)} for your railroad, with no broker’s fee.</p>
      <div class="fin-actions"><button class="btn" data-accept-offer>Accept ${money(offer.amount)}</button><button class="btn ghost" data-close>Decline</button></div>`, 'paper', { help: 'stock-market/town-offers' });
    sheet.querySelector('[data-accept-offer]').onclick = () => {
      if (!acceptTownOffer(game, offer).ok) return;
      closeModal();
      toast(`${offer.name} buys ${offer.shares.toLocaleString('en-US')} new shares: ${money(offer.amount)}`);
    };
  }
  return { showOffer };
}
