import { T } from './world.js';
import { STATION_TYPES, rivalOf } from './game.js';
import { tileIndexOf } from './grid.js';

const TOOL_NAME = { inspect: 'Survey', track: 'Lay Track', depot: 'New Station', remove: 'Remove Track' };
const TERRAIN_NAME = { [T.OCEAN]: 'Ocean', [T.LAKE]: 'Lake', [T.CLEAR]: 'Farmland', [T.WOODS]: 'Woods', [T.HILLS]: 'Hills', [T.MOUNTAINS]: 'Mountains' };
const TOWN_KIND = ['', 'Village', 'Town', 'City'];

// What the information panel is about: a name, and what kind of thing it is.
export function focusOf(g, sel, tool) {
  if (tool !== 'inspect' || !sel) return { kind: 'Tool', name: TOOL_NAME[tool] ?? 'Survey' };
  if (sel.kind === 'station') {
    const s = g.stations[sel.id];
    if (s.owner) return { kind: `Rival ${STATION_TYPES[s.type].name.toLowerCase()} · ${rivalOf(g, s.owner).name}`, name: s.name };
    return { kind: STATION_TYPES[s.type].name, name: s.name };
  }
  if (sel.kind === 'train') { const t = g.trains.find(x => x.id === sel.id); if (t) return { kind: 'Train', name: t.name }; }
  const i = tileIndexOf(g.world, sel);
  if (g.world.industryAt[i] >= 0) return { kind: 'Industry', name: g.world.industries[g.world.industryAt[i]].name };
  if (g.world.cityAt[i] >= 0) { const c = g.world.cities[g.world.cityAt[i]]; return { kind: TOWN_KIND[c.size], name: c.name }; }
  return { kind: 'Terrain', name: TERRAIN_NAME[g.world.terrain[i]] };
}
