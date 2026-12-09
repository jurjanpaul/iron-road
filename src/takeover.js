// Taking over a rival you hold a majority of: what it would bring (shown before you confirm), and the takeover itself
// (its track, stations, cash, debts and holdings become yours; its rate wars with you end, its others become yours).
import { rivalOf, stationsOf, announce, openStations, companies, closeCompany } from './company.js';
import { controller, treasurySpace } from './stocks.js';
import { liquidationValue } from './valuation.js';
import { endWarsBetween } from './ratewars.js';
import { YOU } from './world.js';

// What taking over a railroad brings: shown before the player confirms.
export function takeoverSummary(g, owner) {
  const r = rivalOf(g, owner);
  const holdings = companies(g).filter(c => c.owner !== owner && (c.stock.holders[owner] ?? 0) > 0)
    .map(c => ({ owner: c.owner, name: c.name, shares: c.stock.holders[owner] }));
  return {
    name: r.name,
    cash: r.cash,
    bonds: r.bonds,
    stations: stationsOf(g, owner).length,
    track: g.world.trackOwner.reduce((n, o) => n + (o === owner), 0),
    holdings,
    // your own stock it holds would become treasury stock: no asset
    holdingsValue: companies(g).reduce((n, c) => n + (c.owner !== owner && c.owner !== YOU ? liquidationValue(c.stock, c.stock.holders[owner] ?? 0) : 0), 0),
  };
}

// With a majority of a rival you take it over: its track, stations, cash and debts become yours.
export function takeOver(g, owner) {
  const r = rivalOf(g, owner);
  if (!r?.active) return { ok: false, error: 'No such railroad' };
  if (controller(r.stock) !== String(YOU)) return { ok: false, error: `You need a majority of ${r.name}'s stock` };
  const { world } = g;
  for (let i = 0; i < world.trackOwner.length; i++) if (world.trackOwner[i] === owner) world.trackOwner[i] = 0;
  for (const st of openStations(g)) if (st.owner === owner) { st.owner = YOU; st.visited = true; } // no first-train news for these
  g.cash += r.cash;
  if (r.bonds > 0) g.bondList.push({ amount: r.bonds, rate: 0.06, issued: g.date.year });
  // the stock it held in other railroads passes to you
  for (const c of companies(g)) {
    const n = c.stock.holders[owner];
    if (!n || c.owner === owner) continue;
    delete c.stock.holders[owner];
    // (your own stock, into your treasury: no further than its limit; the rest goes back to the public)
    const room = c.owner === YOU ? treasurySpace(c.stock, YOU) : n;
    c.stock.holders[YOU] = (c.stock.holders[YOU] ?? 0) + Math.min(n, room);
  }
  closeCompany(g, r);
  announce(g, `${g.company} takes over ${r.name}!`, `${r.president.name} hands over the keys to the railroad.`, 'takeover');
  // its rate wars with you end (each with the news); those with other railroads are now yours to win or lose
  endWarsBetween(g, YOU, owner, w => `${g.stations[w.stations[1]].name} is ${g.company}’s, with all of ${r.name}.`);
  for (const w of g.rateWars) w.owners = w.owners.map(o => (o === owner ? YOU : o));
  return { ok: true };
}
