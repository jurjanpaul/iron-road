// The rules as tables: calendar, station types, engines of each era, scenarios (maps), costs and limits,
// station improvements, and how fast the calendar runs.
import { T } from './world.js';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYS_PER_MONTH = 30;

export const STATION_TYPES = {
  // upkeep a year, as in the original
  depot: { name: 'Depot', radius: 2, cost: 25000, upkeep: 2000 },
  station: { name: 'Station', radius: 3, cost: 50000, upkeep: 3000 },
  terminal: { name: 'Terminal', radius: 4, cost: 100000, upkeep: 4000 },
};

// The locomotive roster of the American map, in order of introduction.
export const LOCOS = [
  { id: 'grasshopper', name: 'Grasshopper', wheels: '0-4-0', year: 1830, mph: 15, power: 2, price: 20000, upkeep: 3000 },
  { id: 'norris', name: 'Norris', wheels: '4-2-0', year: 1838, mph: 25, power: 3, price: 30000, upkeep: 4000 },
  { id: 'american', name: 'American', wheels: '4-4-0', year: 1848, mph: 35, power: 4, price: 40000, upkeep: 5000 },
  { id: 'mogul', name: 'Mogul', wheels: '2-6-0', year: 1863, mph: 35, power: 6, price: 50000, upkeep: 6000 },
  { id: 'tenwheeler', name: 'Ten-Wheeler', wheels: '4-6-0', year: 1868, mph: 45, power: 6, price: 60000, upkeep: 7000 },
  { id: 'consolidation', name: 'Consolidation', wheels: '2-8-0', year: 1878, mph: 40, power: 8, price: 70000, upkeep: 8000 },
];
// The British roster.
export const LOCOS_GB = [
  // Stephenson's engine for the Stockton & Darlington (1825), the first on a public railway: 15 mph at best
  { id: 'locomotion', name: 'Locomotion No. 1', wheels: '0-4-0', year: 1825, mph: 15, power: 2, price: 18000, upkeep: 2500 },
  { id: 'planet', name: 'Planet', wheels: '2-2-0', year: 1830, mph: 20, power: 2, price: 20000, upkeep: 3000 },
  { id: 'patentee', name: 'Patentee', wheels: '2-2-2', year: 1834, mph: 28, power: 3, price: 28000, upkeep: 4000 },
  { id: 'ironduke', name: 'Iron Duke', wheels: '4-2-2', year: 1847, mph: 45, power: 3, price: 45000, upkeep: 5500 },
  { id: 'dxgoods', name: 'DX Goods', wheels: '0-6-0', year: 1858, mph: 30, power: 6, price: 45000, upkeep: 5500 },
  { id: 'stirling', name: 'Stirling Single', wheels: '4-2-2', year: 1870, mph: 55, power: 4, price: 60000, upkeep: 7000 },
  { id: 'gladstone', name: 'Gladstone', wheels: '0-4-2', year: 1882, mph: 50, power: 6, price: 70000, upkeep: 8000 },
];

// The European roster, from 1900 (as in the original's Europe, which ran to 2000 and ended with the TGV):
// steam, then electric and diesel. `traction` other than steam: no tender, no smoke.
export const LOCOS_EU = [
  { id: 's3', name: 'S 3', wheels: '4-4-0', year: 1893, mph: 56, power: 5, price: 60000, upkeep: 7000 },
  { id: 'deglehn', name: 'de Glehn Atlantic', wheels: '4-4-2', year: 1900, mph: 70, power: 5, price: 75000, upkeep: 8500 },
  { id: 'p8', name: 'P 8', wheels: '4-6-0', year: 1906, mph: 62, power: 8, price: 80000, upkeep: 9000 },
  { id: 's36', name: 'S 3/6', wheels: '4-6-2', year: 1908, mph: 75, power: 8, price: 95000, upkeep: 10000 },
  { id: 'g81', name: 'G 8.1', wheels: '0-8-0', year: 1913, mph: 34, power: 12, price: 80000, upkeep: 9000 },
  { id: 'crocodile', name: 'Crocodile', wheels: 'C-C', year: 1919, mph: 40, power: 14, price: 120000, upkeep: 9000, traction: 'electric' },
  { id: 'br01', name: 'Class 01', wheels: '4-6-2', year: 1926, mph: 80, power: 10, price: 110000, upkeep: 11000 },
  { id: 'hamburger', name: 'Flying Hamburger', wheels: '2-car', year: 1933, mph: 100, power: 4, price: 130000, upkeep: 10000, traction: 'diesel' },
  { id: 'br05', name: 'Class 05', wheels: '4-6-4', year: 1935, mph: 110, power: 9, price: 140000, upkeep: 13000 },
  { id: 'cc7100', name: 'CC 7100', wheels: 'C-C', year: 1952, mph: 100, power: 14, price: 160000, upkeep: 11000, traction: 'electric' },
  { id: 'v200', name: 'V 200', wheels: 'B-B', year: 1953, mph: 87, power: 12, price: 150000, upkeep: 11000, traction: 'diesel' },
  { id: 'br103', name: 'Class 103', wheels: 'C-C', year: 1965, mph: 125, power: 14, price: 200000, upkeep: 12000, traction: 'electric' },
  { id: 'tgv', name: 'TGV', wheels: 'Bo-Bo', year: 1981, mph: 170, power: 12, price: 300000, upkeep: 15000, traction: 'electric' },
];

export const SCENARIOS = {
  us: { id: 'us', name: 'Eastern United States', blurb: 'The real states, from Maine to Georgia, and the Great Lakes', currency: '$', gazette: 'The Railway Gazette', locos: LOCOS, startYear: 1830 },
  gb: { id: 'gb', name: 'Great Britain', blurb: 'The real island, from Penzance to Inverness', currency: '£', gazette: 'The Railway Times', locos: LOCOS_GB, startYear: 1828 }, // (as in the original),
  eu: { id: 'eu', name: 'Europe', blurb: 'Lisbon to Moscow, Sicily to Trondheim. Very large: best on a computer', currency: '£', gazette: 'The Continental Railway Journal', locos: LOCOS_EU, startYear: 1900,
    clock: 1 / 3, mphFrom: 56, trainPace: 0.5 }, // a calendar at a third of the pace, and speeds compressed (see trainSpeed)
  // (the first Dutch engines, De Arend and Snelheid of 1839, were British-built Patentees: the British roster, from the Planet on)
  nl: { id: 'nl', name: 'The Netherlands', blurb: 'In detail, from Cadzand to Delfzijl, from Rottumeroog to Vaals; the Zuiderzee still open sea.', currency: 'ƒ', gazette: 'De Spoorweg-Courant', locos: LOCOS_GB.filter(loco => loco.id !== 'locomotion'), startYear: 1839 },
};

export const CAR_PRICE = 5000; // each car, as in the original
// Train maintenance, as in the original: the engine's, plus each car's, plus wear that builds up
// every year; a train that called at an engine or maintenance shop that year pays a quarter, and wears slower.
export const CAR_UPKEEP = 500;
export const WEAR = { maintained: 500, neglected: 1000 }; // added each year
export const SERVICED_SHARE = 0.25;
export const TRACK_UPKEEP = 150; // a year, per segment
export const OVERDRAFT_RATE = 0.12;
export const MAX_CARS = 8;
export const MAX_STOPS = 9; // stops on a train's route (the original allowed four)
export const BOND_SIZE = 500000;
// Station improvements, as in the original.
export const IMPROVEMENTS = {
  // as in the original: trains are built only at engine shops; a railroad's first station gets one free
  engineshop: { name: 'Engine Shop', cost: 100000, desc: 'New trains are built here, and trains calling here are maintained.', maintains: true },
  maintshop: { name: 'Maintenance Shop', cost: 25000, desc: 'Trains calling here are maintained: a quarter of the maintenance, and slower wear.', maintains: true },
  postoffice: { name: 'Post Office', cost: 50000, desc: 'Mail delivered here pays 25% more; waiting mail keeps.', keeps: ['mail'], bonus: { mail: 0.25 } },
  restaurant: { name: 'Restaurant', cost: 25000, upkeep: 2000, desc: 'Passengers arriving here pay 10% more.', bonus: { passengers: 0.1 } },
  hotel: { name: 'Hotel', cost: 100000, upkeep: 5000, desc: 'Passengers arriving here pay 25% more; travellers wait patiently.', keeps: ['passengers'], bonus: { passengers: 0.25 } },
  pens: { name: 'Livestock Pens', cost: 25000, desc: 'Livestock keeps, and twice as much can wait.', keeps: ['livestock'] },
  storage: { name: 'Goods Storage', cost: 25000, desc: 'Freight keeps (coal, steel, goods and the like), and twice as much can wait.',
    keeps: ['coal', 'steel', 'goods', 'textiles', 'paper', 'cotton', 'wool', 'wood', 'salt', 'chemicals', 'oil', 'petroleum', 'peat', 'grain', 'wine', 'jenever', 'nitrate', 'fertiliser'] },
  cold: { name: 'Cold Storage', cost: 25000, desc: 'Food, grapes and beer keep, and twice as much can wait.', keeps: ['food', 'grapes', 'beer'] },
  yard: { name: 'Switching Yard', cost: 50000, desc: 'Trains load in half the time.' },
};
export const GRADE_FACTOR = { [T.HILLS]: 0.8, [T.MOUNTAINS]: 0.6 };
// a train's speed on a square of `terrain`, as a share of its speed on the flat (the same for every engine and load)
export const gradeFactor = terrain => GRADE_FACTOR[terrain] ?? 1;

export const DEFAULT_COMPANY = { us: 'Atlantic & Western Railroad', gb: 'Albion & Northern Railway' };

// Game days per real second at each speed (pause, play, fast); Europe's calendar runs at its own pace
// (scenario.clock), so its trains can be watched.
const SPEEDS = [0, 3, 7];
export const GAME_SPEEDS = SPEEDS.length;
export const daysPerSecond = (scenario, i) => SPEEDS[i] * (scenario?.clock ?? 1);

// The stock market: stock is traded in blocks; as in the original, the broker buys 10% above the quoted price and
// sells 10% below it.
export const BLOCK = 10000;
export const BROKER_FEE = 0.1;
