import { T } from './world.js';
import { STATION_TYPES, rivalOf } from './game.js';
import { tileIndexOf } from './grid.js';

const TOOL_NAME = { inspect: 'Survey', track: 'Lay Track', depot: 'New Station', remove: 'Remove Track' };
const TERRAIN_NAME = { [T.OCEAN]: 'Ocean', [T.LAKE]: 'Lake', [T.CLEAR]: 'Farmland', [T.WOODS]: 'Woods', [T.HILLS]: 'Hills', [T.MOUNTAINS]: 'Mountains' };
const TOWN_KIND = ['', 'Village', 'Town', 'City'];

// What the information panel is about: a name, and what kind of thing it is.
export function focusOf(game, sel, tool) {
  if (tool !== 'inspect' || !sel) return { kind: 'Tool', name: TOOL_NAME[tool] ?? 'Survey' };
  if (sel.kind === 'station') {
    const station = game.stations[sel.id];
    if (station.owner) return { kind: `Rival ${STATION_TYPES[station.type].name.toLowerCase()} · ${rivalOf(game, station.owner).name}`, name: station.name };
    return { kind: STATION_TYPES[station.type].name, name: station.name };
  }
  if (sel.kind === 'train') { const train = game.trains.find(train => train.id === sel.id); if (train) return { kind: 'Train', name: train.name }; }
  const i = tileIndexOf(game.world, sel);
  if (game.world.industryAt[i] >= 0) return { kind: 'Industry', name: game.world.industries[game.world.industryAt[i]].name };
  if (game.world.cityAt[i] >= 0) { const city = game.world.cities[game.world.cityAt[i]]; return { kind: TOWN_KIND[city.size], name: city.name }; }
  return { kind: 'Terrain', name: TERRAIN_NAME[game.world.terrain[i]] };
}
