// Distances in miles, by each map's scale (the generated map: about 10 miles a square).
import { distance } from './grid.js';
import { GB } from './maps/gb.js';
import { US } from './maps/us.js';
import { EU } from './maps/eu.js';
import { NL } from './maps/nl.js';

const KM_A_SQUARE = { gb: GB.km, us: US.km, eu: EU.km, nl: NL.km };
export const milesBetween = (world, from, to) => Math.round((distance(from, to) * (KM_A_SQUARE[world.region] ?? 16)) / 1.609);
