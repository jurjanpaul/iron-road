// The help's tables of cargo (help/chapters/06-cargo.html), from the game's own economy: node scripts/cargo-tables.mjs
// prints them; paste them over the old ones when the economy changes.
import { CARGO, INDUSTRY, ECONOMIES } from '../src/economy.js';
import { INDUSTRY_LABEL } from '../src/world.js';

const real = Object.keys(ECONOMIES).filter(id => id !== 'classic');
const plural = t => { const l = INDUSTRY_LABEL[t].toLowerCase(); return /works$/.test(l) ? l : /y$/.test(l) ? `${l.slice(0, -1)}ies` : `${l}s`; };
const works = t => `<span class="works"><img src="img/works-${t}.webp" alt="${INDUSTRY_LABEL[t]} on the map">${INDUSTRY_LABEL[t]}</span>`;
const cargo = Object.keys(CARGO).filter(k => real.some(id => ECONOMIES[id].cars.includes(k))).sort((a, b) => CARGO[a].name.localeCompare(CARGO[b].name));
// pay per square, against passengers (100); and the original's classes by it
const pay = k => Math.round((CARGO[k].perTile / CARGO.passengers.perTile) * 100);
const CLASSES = [['Mail', k => k === 'mail'], ['Fast freight', k => k !== 'passengers' && pay(k) >= 100], ['Passengers', k => k === 'passengers'], ['Slow freight', k => pay(k) >= 75 && pay(k) < 100], ['Bulk', k => pay(k) < 75]];
const classOf = k => CLASSES.find(([, is]) => is(k))[0];
const name = k => CARGO[k].name;
const SHORT = { us: 'US', gb: 'GB', nl: 'NL', eu: 'EU' };
const mapsOf = k => { const ms = real.filter(id => ECONOMIES[id].cars.includes(k)); return ms.length === real.length ? 'all' : ms.map(id => SHORT[id]).join(', '); };
const out = [];

out.push('<!-- fare classes -->', '<table class="fare-classes">', '  <tr><th>Class</th><th>Pays</th><th>Cargo</th></tr>');
for (const [c] of CLASSES) {
  const ks = cargo.filter(k => classOf(k) === c), ps = ks.map(pay);
  out.push(`  <tr><td>${c}</td><td>${Math.min(...ps) === Math.max(...ps) ? ps[0] : `${Math.min(...ps)}–${Math.max(...ps)}`}</td><td>${ks.map(name).join(', ')}</td></tr>`);
}
out.push('</table>');

out.push('<!-- wagons -->', '<table class="cargo-table">', '  <tr><th>Wagon</th><th>Cargo</th><th>Class</th><th>Pays</th><th>Maps</th></tr>');
for (const k of cargo) out.push(`  <tr><td><img src="img/wagon-${k}.webp" alt="${name(k)} wagon"></td><td><b>${name(k)}</b></td><td>${classOf(k)}</td><td>${pay(k)}</td><td>${mapsOf(k)}</td></tr>`);
out.push('</table>');

out.push('<!-- from and to -->', '<table class="cargo-table">', '  <tr><th>Cargo</th><th>Comes from</th><th>Goes to</th></tr>');
for (const k of cargo) {
  if (['passengers', 'mail'].includes(k)) { out.push(`  <tr><td><b>${name(k)}</b></td><td>every town</td><td>every town</td></tr>`); continue; }
  const maps = real.filter(id => ECONOMIES[id].cars.includes(k)), from = new Set(), to = new Set();
  for (const id of maps) for (const t of ECONOMIES[id].industries) {
    if (INDUSTRY[t].supply[k] || INDUSTRY[t].makes === k) from.add(t);
    if (INDUSTRY[t].demand.includes(k) || (k === 'fertiliser' && INDUSTRY[t].fertilise)) to.add(t);
  }
  const towns = maps.some(id => ECONOMIES[id].towns[2].includes(k)) ? 'towns and cities' : maps.some(id => ECONOMIES[id].towns[3].includes(k)) ? 'cities' : null;
  out.push(`  <tr><td><b>${name(k)}</b></td><td>${[...from].sort((a, b) => INDUSTRY_LABEL[a].localeCompare(INDUSTRY_LABEL[b])).map(works).join(' ')}</td><td>${[towns, ...[...to].map(plural).sort()].filter(Boolean).join(', ')}</td></tr>`);
}
out.push('</table>');

// the industries that produce: what each yields, and on which maps (a port lands what its map carries)
out.push('<!-- producers -->', '<table class="cargo-table">', '  <tr><th>Industry</th><th>Produces</th><th>Maps</th></tr>');
for (const t of Object.keys(INDUSTRY).filter(t => !INDUSTRY[t].makes && real.some(id => ECONOMIES[id].industries.includes(t))).sort((a, b) => INDUSTRY_LABEL[a].localeCompare(INDUSTRY_LABEL[b]))) {
  const maps = real.filter(id => ECONOMIES[id].industries.includes(t));
  const yields = Object.keys(INDUSTRY[t].supply).map(k => {
    const on = maps.filter(id => ECONOMIES[id].cars.includes(k));
    return on.length === maps.length ? name(k).toLowerCase() : `${name(k).toLowerCase()} (${on.map(id => SHORT[id]).join(', ')})`;
  });
  out.push(`  <tr><td>${works(t)}</td><td>${yields.join(', ')}</td><td>${maps.length === real.length ? 'all' : maps.map(id => SHORT[id]).join(', ')}</td></tr>`);
}
out.push('</table>');

out.push('<!-- mills -->', '<table class="cargo-table">', '  <tr><th>Mill</th><th>Takes</th><th>Makes</th></tr>');
for (const t of Object.keys(INDUSTRY).filter(t => INDUSTRY[t].makes && real.some(id => ECONOMIES[id].industries.includes(t))).sort((a, b) => INDUSTRY_LABEL[a].localeCompare(INDUSTRY_LABEL[b]))) {
  const takes = [...new Set(real.filter(id => ECONOMIES[id].industries.includes(t)).flatMap(id => INDUSTRY[t].demand.filter(k => ECONOMIES[id].cars.includes(k))))];
  out.push(`  <tr><td>${works(t)}</td><td>${takes.map(k => name(k).toLowerCase()).join(' or ')}</td><td>${name(INDUSTRY[t].makes).toLowerCase()}</td></tr>`);
}
out.push('</table>');
console.log(out.join('\n'));
