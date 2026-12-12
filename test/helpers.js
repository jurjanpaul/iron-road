// Helpers shared by the unit tests.
import { placeStation } from '../src/game.js';

// A station of `owner`'s in or near a town: on the first site that will take one, nearest first (within 3 squares).
export function stationNear(game, city, owner) {
  for (let radius = 0; radius < 4; radius++) for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    const placed = placeStation(game, city.x + dx, city.y + dy, owner);
    if (placed.ok) return placed.station;
  }
  throw new Error(`no site near ${city.name}`);
}
