// The panel's view of a square of the map: the town or industry on it (what it buys, makes and turns into what), or the
// land.
import { INDUSTRY, LEVEL_OUTPUT, millCapacity, economyOf, townBuys, isMill, yieldsOf, usesOf } from '../economy.js';
import { LAND } from '../world.js';
import { tileIndex } from '../grid.js';
import { sayHTML } from '../lang/index.js';

// who buys a cargo, as the texts have it: towns (0: none; 3: cities; 2: towns too) and kinds of industry
const buyersOf = (eco, type) => ({ towns: [2, 3].find(size => eco.towns[size].includes(type)) ?? 0, buyers: eco.industries.filter(industryType => usesOf(industryType).includes(type)) });

function industryHTML(game, ind) {
  const spec = INDUSTRY[ind.type], eco = economyOf(game.world), pips = [1, 2, 3, 4].map(level => `<i class="${level <= ind.level ? 'on' : ''}"></i>`).join('');
  const yields = Object.entries(yieldsOf(ind.type)).filter(([goods]) => eco.cars.includes(goods)).map(([goods, rate]) => ({ goods, loads: rate * LEVEL_OUTPUT[ind.level] }));
  const takes = (spec.takes ?? []).filter(kind => eco.cars.includes(kind)), makes = spec.makes;
  const suppliers = () => eco.industries.filter(type => takes.some(kind => yieldsOf(type)[kind] || INDUSTRY[type].makes === kind));
  const what = isMill(ind.type) ? sayHTML('industry.turns', { takes, makes, ...buyersOf(eco, makes), loads: millCapacity(ind), suppliers: suppliers() })
    : [sayHTML('industry.produces', { yields }), ...yields.map(({ goods }) => sayHTML('industry.buys', { goods, ...buyersOf(eco, goods) }))].join(' ');
  const grow = [isMill(ind.type) ? sayHTML('industry.millGrows', { takes }) : sayHTML('industry.producerGrows'), ...(spec.grows && eco.cars.includes(spec.grows) ? [sayHTML('industry.growsOn', { goods: spec.grows })] : [])];
  return `<p class="level">${pips} <span>${sayHTML(`industry.levels.${ind.level}`)}</span></p><p>${what}</p><p class="muted">${grow.join(' ')} ${sayHTML('industry.soFar', { loads: Math.floor(ind.carried) })}</p>`;
}

// what an industry is, in a line: 'Mill · steel → goods', 'Industry · cotton, nitrate'
function industryKind(game, ind) {
  const { cars } = economyOf(game.world), spec = INDUSTRY[ind.type], here = kinds => kinds.filter(kind => cars.includes(kind));
  return isMill(ind.type) ? sayHTML('industry.mill', { takes: here(spec.takes), makes: spec.makes }) : sayHTML('industry.producer', { yields: here(Object.keys(yieldsOf(ind.type))) });
}

export function squareHTML(game, { x, y }) {
  const { world } = game;
  const i = tileIndex(world, x, y);
  const city = world.cityAt[i] >= 0 ? world.cities[world.cityAt[i]] : null;
  const ind = world.industryAt[i] >= 0 ? world.industries[world.industryAt[i]] : null;
  const bits = [`focus.land.${LAND[world.terrain[i]]}`, ...(world.river[i] ? ['focus.river'] : []), ...(world.track[i] ? ['focus.yourTrack'] : []), ...(city ? [`townSizes.${city.size}`] : [])];
  const buys = city ? townBuys(economyOf(world), city.size) : [];
  return `<p class="sub">${ind ? industryKind(game, ind) : bits.map(name => sayHTML(name)).join(' · ')}</p>
    ${ind ? industryHTML(game, ind) : ''}
    ${city ? `<p>${buys.length ? sayHTML('town.tradesAndBuys', { goods: buys }) : sayHTML('town.trades')}</p>
      <p class="muted">${sayHTML('town.grows', { loads: Math.floor(city.served ?? 0) })}</p>` : ''}`;
}
