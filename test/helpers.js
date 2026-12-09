// Helpers shared by the unit tests.
import { placeStation } from '../src/game.js';

// A station of `owner`'s in or near a town: on the first site that will take one, nearest first (within 3 squares).
export function stationNear(g, city, owner) {
  for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const s = placeStation(g, city.x + dx, city.y + dy, owner);
    if (s.ok) return s.station;
  }
  throw new Error(`no site near ${city.name}`);
}
