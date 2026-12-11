// Places named on screen become links: stations and towns (to bring them into focus), and rival railroads (to their
// main station). A train's route reads Ash → Birch → Cedar.
import { mainStation, openStations, routeOf, stopNow } from '../game.js';
import { esc } from '../format.js';

export function createPlaces(game) {
  const placeLink = station => `<a class="place" data-place="s:${station.id}">${esc(station.name)}</a>`;
  // A train's route, the one way it is shown: on a line, stop by stop (Ash → Birch → Cedar), the station in focus
  // (here) marked, not a link; nothing without a route. Or (list) as a numbered list, the stop the train is at or
  // last left marked.
  function routeHTML(train, { here = null, list = false } = {}) {
    const ids = routeOf(train);
    if (list) return `<ol class="route">${ids.map((id, k) => `<li class="${k === stopNow(train) ? 'here' : ''}">${placeLink(game.stations[id])}</li>`).join('')}</ol>`;
    if (!ids.length) return '';
    return `<p class="route-line">${ids.map(id => (id === here ? `<b class="here">${esc(game.stations[id].name)}</b>` : placeLink(game.stations[id]))).join(' <span class="arrow">→</span> ')}</p>`;
  }
  // names in a news text become links: stations (yours and rivals'), else towns; preferCity for news about a town itself
  function linkPlaces(text, { preferCity = false } = {}) {
    const byName = new Map();
    const add = (name, code) => { if (name && (!byName.has(name) || (preferCity ? code[0] === 'c' : code[0] === 's'))) byName.set(name, code); };
    for (const city of game.world.cities) add(city.name, `c:${city.id}`);
    for (const station of openStations(game)) add(station.name, `s:${station.id}`);
    // railroads' names too (longer than the towns in them, so matched first): rivals' are links while they have
    // stations; yours is matched only so no town inside it becomes a link
    for (const [owner, name] of [[0, game.company], ...game.rivals.map(rival => [rival.id, rival.name])]) byName.set(name, `k:${owner}`);
    const names = [...byName.keys()].sort((a, b) => b.length - a.length).map(name => esc(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const html = esc(text ?? '');
    if (!names.length) return html;
    const re = new RegExp(`(^|[^\\p{L}])(${names.join('|')})(?![\\p{L}])`, 'gu');
    const unesc = escaped => escaped.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
    return html.replace(re, (match, pre, name) => {
      const code = byName.get(unesc(name));
      if (code[0] !== 'k') return `${pre}<a class="place" data-place="${code}">${name}</a>`;
      return pre + (+code.slice(2) !== 0 && mainStation(game, +code.slice(2)) ? `<a class="place co-link" data-company="${code.slice(2)}">${name}</a>` : name);
    });
  }
  return { placeLink, routeHTML, linkPlaces };
}
