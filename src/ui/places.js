// Places named on screen become links: stations and towns (to bring them into focus), and rival railroads (to their
// main station). A train's route reads Ash → Birch → Cedar.
import { mainStation, openStations, routeOf } from '../game.js';
import { esc } from '../format.js';

export function createPlaces(game) {
  const placeLink = s => `<a class="place" data-place="s:${s.id}">${esc(s.name)}</a>`;
  // a train's route, stop by stop: Ash → Birch → Cedar; the station in focus (here) is marked, not a link
  const routeLine = (t, here = null) => routeOf(t).map(id => (id === here ? `<b class="here">${esc(game.stations[id].name)}</b>` : placeLink(game.stations[id]))).join(' <span class="arrow">→</span> ');
  // names in a news text become links: stations (yours and rivals'), else towns; preferCity for news about a town itself
  function linkPlaces(text, { preferCity = false } = {}) {
    const byName = new Map();
    const add = (name, code) => { if (name && (!byName.has(name) || (preferCity ? code[0] === 'c' : code[0] === 's'))) byName.set(name, code); };
    for (const c of game.world.cities) add(c.name, `c:${c.id}`);
    for (const st of openStations(game)) add(st.name, `s:${st.id}`);
    // railroads' names too (longer than the towns in them, so matched first): rivals' are links while they have
    // stations; yours is matched only so no town inside it becomes a link
    for (const [owner, name] of [[0, game.company], ...game.rivals.map(r => [r.id, r.name])]) byName.set(name, `k:${owner}`);
    const names = [...byName.keys()].sort((a, b) => b.length - a.length).map(n => esc(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    const html = esc(text ?? '');
    if (!names.length) return html;
    const re = new RegExp(`(^|[^\\p{L}])(${names.join('|')})(?![\\p{L}])`, 'gu');
    const unesc = h => h.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
    return html.replace(re, (m, pre, name) => {
      const code = byName.get(unesc(name));
      if (code[0] !== 'k') return `${pre}<a class="place" data-place="${code}">${name}</a>`;
      return pre + (+code.slice(2) !== 0 && mainStation(game, +code.slice(2)) ? `<a class="place co-link" data-company="${code.slice(2)}">${name}</a>` : name);
    });
  }
  return { placeLink, routeLine, linkPlaces };
}
