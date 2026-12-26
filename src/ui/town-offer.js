// A town's council offering to buy new shares (town-offers.js), asked right after you build your station there:
// accept, for the money, or decline.
import { fmtDate, acceptTownOffer } from '../game.js';
import { money, currency, masthead } from './common.js';
import { say, sayHTML, spoken } from '../lang/index.js';

export function createTownOffer({ game, openModal, closeModal, toast }) {
  function showOffer(offer) {
    const facts = { town: offer.name, shares: spoken().number(offer.shares), amount: money(offer.amount) };
    const sheet = openModal(`${masthead(sayHTML('townOffer.kicker'), sayHTML('townOffer.title'), fmtDate(game))}
      <p class="dek town-offer">${sayHTML('townOffer.text', { ...facts, company: game.company, price: spoken().price(offer.price, currency()) })}</p>
      <div class="fin-actions"><button class="btn" data-accept-offer>${sayHTML('townOffer.accept', { amount: facts.amount })}</button><button class="btn ghost" data-close>${sayHTML('townOffer.decline')}</button></div>`, 'paper', { help: 'stock-market/town-offers' });
    sheet.querySelector('[data-accept-offer]').onclick = () => {
      if (!acceptTownOffer(game, offer).ok) return;
      closeModal();
      toast(say('townOffer.done', facts));
    };
  }
  return { showOffer };
}
