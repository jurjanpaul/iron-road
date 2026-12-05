// Editing a train's route (in the train dialog): the stops so far, each removable, and the stations it may call at.
// Works on `d.stops` (station ids, in calling order); click() takes the editor's buttons and says if it took one.
import { esc, byName } from './common.js';
import { MAX_STOPS, callable, routeProblem, openStations } from '../game.js';
import { YOU } from '../world.js';

export function routeEditor(game, d) {
  // a station the train may call at: a tap adds it to the route (again, if it is there already); marked with its
  // places on the route; not straight after itself, nor once the route is full
  const stopButton = s => {
    const at = d.stops.flatMap((id, k) => (id === s.id ? [k + 1] : []));
    const no = d.stops.at(-1) === s.id || d.stops.length >= MAX_STOPS;
    return `<button class="stop ${at.length ? 'on' : ''}" data-stop="${s.id}" ${no ? 'disabled' : ''}><i>${at.join(' · ')}</i>${esc(s.name)}${s.owner !== YOU ? ' <small>· rate war</small>' : ''}</button>`;
  };
  // the route so far, in calling order, each stop removable; then back to the first (or why not yet)
  const routeList = () => {
    if (!d.stops.length) return '<p class="muted">Tap stations in the order the train should call; a station may come more than once.</p>';
    const items = d.stops.map((id, k) => `<li data-station="${id}"><i>${k + 1}</i>${esc(game.stations[id].name)}<button class="unstop" data-unstop="${k}" title="Remove this stop" aria-label="Remove this stop">×</button></li>`).join('');
    const problem = d.stops.length >= 2 && routeProblem(game, d.stops);
    const after = problem ? `<p class="route-note warn-note">${esc(problem)}</p>`
      : d.stops.length >= 2 ? `<p class="route-back muted">then back to ${esc(game.stations[d.stops[0]].name)}</p>` : '';
    return `<ol class="route-list">${items}</ol>${after}`;
  };
  const html = () => `${routeList()}
          <div class="stops">${openStations(game).filter(s => callable(game, s)).sort(byName).map(stopButton).join('')}</div>`;
  function click(b) {
    if (b.dataset.stop) {
      const id = +b.dataset.stop;
      if (d.stops.at(-1) !== id && d.stops.length < MAX_STOPS) d.stops.push(id);
    } else if (b.dataset.unstop) {
      d.stops.splice(+b.dataset.unstop, 1);
      d.stops = d.stops.filter((id, k) => k === 0 || id !== d.stops[k - 1]); // the same station left side by side: once
    } else return false;
    return true;
  }
  return { html, click };
}
