// Taking over a rival you hold a majority of: what it would bring (shown before you confirm), and the takeover itself
// (its track, stations, cash, debts and holdings become yours; its rate wars with you end, its others become yours).
import { rivalOf, stationsOf, announce, openStations, companies, closeCompany } from './company.js';
import { controller, treasurySpace } from './stocks.js';
import { liquidationValue } from './valuation.js';
import { endWarsBetween } from './ratewars.js';
import { YOU } from './world.js';

// What taking over a railroad brings: shown before the player confirms.
export function takeoverSummary(game, owner) {
  const rival = rivalOf(game, owner);
  const holdings = companies(game).filter(company => company.owner !== owner && (company.stock.holders[owner] ?? 0) > 0)
    .map(company => ({ owner: company.owner, name: company.name, shares: company.stock.holders[owner] }));
  return {
    name: rival.name,
    cash: rival.cash,
    bonds: rival.bonds,
    stations: stationsOf(game, owner).length,
    track: game.world.trackOwner.reduce((count, squareOwner) => count + (squareOwner === owner), 0),
    holdings,
    // your own stock it holds would become treasury stock: no asset
    holdingsValue: companies(game).reduce((sum, company) => sum + (company.owner !== owner && company.owner !== YOU ? liquidationValue(company.stock, company.stock.holders[owner] ?? 0) : 0), 0),
  };
}

// With a majority of a rival you take it over: its track, stations, cash and debts become yours.
export function takeOver(game, owner) {
  const rival = rivalOf(game, owner);
  if (!rival?.active) return { ok: false, error: 'No such railroad' };
  if (controller(rival.stock) !== String(YOU)) return { ok: false, error: `You need a majority of ${rival.name}'s stock` };
  const { world } = game;
  for (let i = 0; i < world.trackOwner.length; i++) if (world.trackOwner[i] === owner) world.trackOwner[i] = 0;
  for (const station of openStations(game)) if (station.owner === owner) { station.owner = YOU; station.visited = true; } // no first-train news for these
  game.cash += rival.cash;
  if (rival.bonds > 0) game.bondList.push({ amount: rival.bonds, rate: 0.06, issued: game.date.year });
  // the stock it held in other railroads passes to you
  for (const company of companies(game)) {
    const shares = company.stock.holders[owner];
    if (!shares || company.owner === owner) continue;
    delete company.stock.holders[owner];
    // (your own stock, into your treasury: no further than its limit; the rest goes back to the public)
    const room = company.owner === YOU ? treasurySpace(company.stock, YOU) : shares;
    company.stock.holders[YOU] = (company.stock.holders[YOU] ?? 0) + Math.min(shares, room);
  }
  closeCompany(game, rival);
  announce(game, `${game.company} takes over ${rival.name}!`, `${rival.president.name} hands over the keys to the railroad.`, 'takeover');
  // its rate wars with you end (each with the news); those with other railroads are now yours to win or lose
  endWarsBetween(game, YOU, owner, war => `${game.stations[war.stations[1]].name} is ${game.company}’s, with all of ${rival.name}.`);
  for (const war of game.rateWars) war.owners = war.owners.map(who => (who === owner ? YOU : who));
  return { ok: true };
}
