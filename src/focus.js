import { rivalOf } from './game.js';
import { tileIndexOf } from './grid.js';
import { LAND } from './world.js';
import { say } from './lang/index.js';

// What the information panel is about: a name, and what kind of thing it is.
export function focusOf(game, sel, tool) {
  const train = sel?.kind === 'train' && game.trains.find(each => each.id === sel.id);
  if (tool !== 'inspect' || !sel || (sel.kind === 'train' && !train)) return { kind: say('focus.tool'), name: say(`tools.${tool === 'depot' ? 'newStation' : tool}`) };
  if (sel.kind === 'station') {
    const station = game.stations[sel.id];
    if (station.owner) return { kind: say('focus.rival', { type: say(`stationTypes.${station.type}.rival`), railroad: rivalOf(game, station.owner).name }), name: station.name };
    return { kind: say(`stationTypes.${station.type}.name`), name: station.name };
  }
  if (train) return { kind: say('focus.train'), name: train.name };
  const i = tileIndexOf(game.world, sel);
  if (game.world.industryAt[i] >= 0) return { kind: say('focus.industry'), name: game.world.industries[game.world.industryAt[i]].name };
  if (game.world.cityAt[i] >= 0) { const city = game.world.cities[game.world.cityAt[i]]; return { kind: say(`focus.towns.${city.size}`), name: city.name }; }
  return { kind: say('focus.terrain'), name: say(`focus.land.${LAND[game.world.terrain[i]]}`) };
}
