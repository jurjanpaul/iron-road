// The eastern United States (and the Canadas along the St. Lawrence) at about 11 km a square:
// from Lake Michigan to the Atlantic, from the St. Lawrence to Georgia and the Gulf.
// Coastline, natural lakes and rivers: Natural Earth 1:10m (public domain), cut out by
// scripts/extract-us.mjs. Mountains, towns of 1830, coalfields and ironworks from real coordinates;
// see real.js for how the map is built.
import GEO from './us-geo.json' with { type: 'json' };
import { generateReal, mapFrame } from './real.js';
import { T } from '../world.js';
import { US_BBOX } from './us-bbox.js';

const FRAME = { bbox: US_BBOX, km: 11, midLat: 38.8 };
const { w: US_W, h: US_H, latLonToTile } = mapFrame(FRAME);
export { US_W, US_H, latLonToTile };

// [lat, lon] lines; width in km; height in elevation units (hills > 0.44, mountains > 0.6).
const RANGES = [
  { name: 'Blue Ridge', line: [[34.9, -84.0], [35.6, -82.6], [36.3, -81.6], [37.3, -80.2], [38.3, -78.7], [39.3, -77.7], [39.9, -77.4]], w: 24, h: 0.42 },
  { name: 'Great Smokies', line: [[35.3, -84.1], [35.6, -83.5], [36.1, -82.4]], w: 24, h: 0.5 },
  { name: 'Ridge and Valley', line: [[34.6, -85.6], [36.3, -83.6], [37.4, -81.6], [38.6, -79.7], [39.7, -78.7], [40.6, -77.9], [41.1, -76.6], [41.4, -75.6]], w: 35, h: 0.33 },
  { name: 'Allegheny & Cumberland Plateaus', line: [[34.4, -86.2], [36.0, -84.7], [37.5, -82.6], [38.8, -80.5], [40.4, -79.1], [41.6, -77.9], [42.1, -75.6]], w: 60, h: 0.22 },
  { name: 'Catskills', line: [[42.15, -74.3]], w: 22, h: 0.42 },
  { name: 'Adirondacks', line: [[43.8, -74.4], [44.15, -74.0], [44.4, -73.9]], w: 40, h: 0.5 },
  { name: 'Green Mountains', line: [[42.8, -72.95], [43.6, -72.9], [44.5, -72.75], [45.0, -72.6]], w: 18, h: 0.38 },
  { name: 'White Mountains', line: [[44.0, -71.6], [44.27, -71.3], [44.5, -71.1]], w: 22, h: 0.5 },
  { name: 'Berkshires', line: [[42.1, -73.2], [42.6, -73.1]], w: 16, h: 0.3 },
  { name: 'Maine highlands', line: [[44.9, -70.9], [45.4, -70.0], [45.9, -69.1]], w: 40, h: 0.32 },
  { name: 'Notre Dame Mountains', line: [[45.9, -71.3], [46.5, -70.2], [47.0, -69.3]], w: 30, h: 0.28 },
  { name: 'Laurentians', line: [[46.4, -75.5], [46.9, -73.8], [47.3, -72.0], [47.6, -70.8]], w: 55, h: 0.34 },
];

// Towns of 1830: name, lat, lon, size (1 village, 2 town, 3 city).
export const US_CITIES = [
  ['New York', 40.71, -74.01, 3], ['Philadelphia', 39.95, -75.17, 3], ['Baltimore', 39.29, -76.61, 3], ['Boston', 42.36, -71.06, 3],
  ['Charleston', 32.78, -79.93, 2], ['Cincinnati', 39.1, -84.51, 2], ['Albany', 42.65, -73.76, 2], ['Washington', 38.9, -77.04, 2],
  ['Richmond', 37.54, -77.44, 2], ['Providence', 41.82, -71.41, 2], ['Montreal', 45.5, -73.57, 2], ['Quebec', 46.81, -71.21, 2],
  ['Pittsburgh', 40.44, -80.0, 2], ['Louisville', 38.25, -85.76, 2], ['Portland', 43.66, -70.26, 2], ['Norfolk', 36.85, -76.29, 2],
  ['Savannah', 32.08, -81.09, 2], ['New Haven', 41.31, -72.92, 2], ['Hartford', 41.76, -72.67, 2], ['Rochester', 43.16, -77.61, 2],
  ['Buffalo', 42.89, -78.88, 2], ['Salem', 42.52, -70.9, 1], ['New Bedford', 41.64, -70.93, 1], ['Lancaster', 40.04, -76.31, 1],
  ['Augusta', 33.47, -81.97, 1], ['Hallowell', 44.29, -69.79, 1], ['Bangor', 44.8, -68.77, 1], ['Portsmouth', 43.07, -70.76, 1],
  ['Concord', 43.21, -71.54, 1], ['Burlington', 44.48, -73.21, 1], ['Montpelier', 44.26, -72.58, 1], ['Springfield', 42.1, -72.59, 1],
  ['Worcester', 42.26, -71.8, 1], ['Newport', 41.49, -71.31, 1], ['New London', 41.36, -72.1, 1], ['Utica', 43.1, -75.23, 1],
  ['Syracuse', 43.05, -76.15, 1], ['Kingston', 44.23, -76.49, 1], ['York', 43.65, -79.38, 1], ['Detroit', 42.33, -83.05, 1],
  ['Cleveland', 41.5, -81.69, 1], ['Erie', 42.13, -80.09, 1], ['Columbus', 39.96, -83.0, 1], ['Dayton', 39.76, -84.19, 1],
  ['Zanesville', 39.94, -82.01, 1], ['Wheeling', 40.06, -80.72, 1], ['Lexington', 38.04, -84.5, 1], ['Nashville', 36.16, -86.78, 1],
  ['Knoxville', 35.96, -83.92, 1], ['Huntsville', 34.73, -86.59, 1], ['Tuscaloosa', 33.21, -87.57, 1], ['Indianapolis', 39.77, -86.16, 1],
  ['Vincennes', 38.68, -87.53, 1], ['Chicago', 41.88, -87.63, 1], ['Fort Wayne', 41.08, -85.14, 1], ['Lynchburg', 37.41, -79.14, 1],
  ['Petersburg', 37.23, -77.4, 1], ['Fredericksburg', 38.3, -77.46, 1], ['Harrisburg', 40.27, -76.88, 1], ['Reading', 40.34, -75.93, 1],
  ['Pottsville', 40.69, -76.2, 1], ['Wilkes-Barre', 41.25, -75.88, 1], ['Easton', 40.69, -75.22, 1], ['Trenton', 40.22, -74.76, 1],
  ['Wilmington', 39.74, -75.55, 1], ['Annapolis', 38.98, -76.49, 1], ['Hagerstown', 39.64, -77.72, 1], ['Cumberland', 39.65, -78.76, 1],
  ['Winchester', 39.19, -78.16, 1], ['Staunton', 38.15, -79.07, 1], ['Raleigh', 35.78, -78.64, 1], ['Fayetteville', 35.05, -78.88, 1],
  ['Wilmington (N.C.)', 34.23, -77.94, 1], ['New Bern', 35.11, -77.04, 1], ['Salisbury', 35.67, -80.47, 1], ['Charlotte', 35.23, -80.84, 1],
  ['Columbia', 34.0, -81.03, 1], ['Georgetown', 33.37, -79.29, 1], ['Milledgeville', 33.08, -83.23, 1], ['Macon', 32.84, -83.63, 1],
  ['Athens', 33.96, -83.38, 1], ['Columbus (Ga.)', 32.46, -84.99, 1], ['Montgomery', 32.37, -86.3, 1], ['Tallahassee', 30.44, -84.28, 1],
  ['Mobile', 30.69, -88.04, 1], ['Pensacola', 30.42, -87.22, 1], ['Binghamton', 42.1, -75.91, 1], ['Ithaca', 42.44, -76.5, 1],
  ['Oswego', 43.46, -76.51, 1], ['Plattsburgh', 44.7, -73.45, 1], ['Poughkeepsie', 41.7, -73.92, 1], ['Trois-Rivières', 46.35, -72.55, 1],
  ['Bytown', 45.42, -75.7, 1],
];

// Where coal was (or soon would be) mined: the anthracite fields of north-east Pennsylvania, the
// bituminous fields round Pittsburgh, Maryland, the Kanawha, Ohio, the Richmond basin, Kentucky,
// Tennessee, Alabama, Indiana and Illinois.
const COALFIELDS = [
  [40.69, -76.2], [40.87, -75.73], [41.3, -75.85], [40.79, -76.56], [40.4, -79.95], [40.02, -79.59], [39.66, -78.93], [40.33, -78.92],
  [41.03, -78.44], [38.35, -81.63], [39.9, -82.0], [39.03, -82.03], [37.5, -77.65], [37.3, -81.35], [37.5, -83.2], [36.1, -84.3],
  [33.52, -86.8], [40.12, -87.63], [39.5, -87.2],
];
const IRONWORKS = [
  [40.44, -80.0], [40.62, -75.37], [40.33, -78.92], [42.73, -73.69], [37.53, -77.44], [39.28, -76.6], [40.13, -75.51], [40.96, -76.61],
  [41.41, -75.66], [40.06, -80.72], [35.05, -85.31], [41.98, -73.42], [44.05, -73.46], [38.55, -82.73],
];

const LAKES = { rings: GEO.lakes.map(l => l.ring) };
const RIVERS = GEO.rivers.map(r => ({ name: r.name, line: r.line.map(([lon, lat]) => [lat, lon]) }));

// The rest of the economy of the eastern states (games since December 2026; see economy.js): cotton shipped from
// Charleston, Savannah and Mobile, and through New York and Boston, for the mills of Lowell, Lawrence and Fall River;
// lumber from Maine, the Adirondacks, Pennsylvania and Michigan for the paper mills of Holyoke and the Berkshires; the
// stockyards of Cincinnati, Chicago and the seaboard cities; and from 1859 the oil of western Pennsylvania, refined at
// Pittsburgh, Cleveland and the harbour of New York.
const SITES = {
  factory: [[40.44, -80.0, 'Pittsburgh'], [39.97, -75.13, 'Philadelphia'], [40.74, -74.17, 'Newark'],
    [39.29, -76.6, 'Baltimore'], [42.1, -72.59, 'Springfield'], [41.77, -72.67, 'Hartford'],
    [39.11, -84.5, 'Cincinnati'], [41.5, -81.69, 'Cleveland'], [41.88, -87.63, 'Chicago'],
    [37.53, -77.45, 'Richmond'], [42.73, -73.69, 'Troy'], [42.26, -71.8, 'Worcester']],
  stockyard: [[39.12, -84.53, 'Cincinnati'], [41.82, -87.66, 'Chicago'], [40.46, -79.97, 'Pittsburgh'],
    [39.95, -75.2, 'Philadelphia'], [39.3, -76.65, 'Baltimore'], [42.66, -73.78, 'Albany'],
    [42.35, -71.15, 'Brighton'], [42.88, -78.85, 'Buffalo'], [40.76, -74.0, 'New York'], [38.25, -85.76, 'Louisville']],
  papermill: [[42.2, -72.62, 'Holyoke'], [42.3, -73.25, 'Lee'], [39.77, -75.57, 'Brandywine'],
    [43.31, -73.64, 'Glens Falls'], [43.68, -70.36, 'Westbrook'], [44.55, -70.55, 'Rumford'],
    [44.26, -88.42, 'Appleton'], [43.97, -75.91, 'Watertown'], [43.13, -72.44, 'Bellows Falls']],
  forest: [[41.24, -77.0, 'Williamsport'], [44.8, -68.77, 'Bangor'], [44.0, -74.3, 'Adirondack'],
    [43.42, -83.95, 'Saginaw'], [43.23, -86.25, 'Muskegon'], [45.2, -69.5, 'Moosehead'],
    [44.9, -71.5, 'White Mountain']],
  harbour: [[32.78, -79.93, 'Charleston'], [32.08, -81.09, 'Savannah'], [36.85, -76.29, 'Norfolk'],
    [34.23, -77.94, 'Wilmington'], [40.7, -74.01, 'New York'], [42.36, -71.05, 'Boston'], [30.69, -88.04, 'Mobile']],
  textilemill: [[42.64, -71.32, 'Lowell'], [42.71, -71.16, 'Lawrence'], [42.99, -71.46, 'Manchester'],
    [41.7, -71.15, 'Fall River'], [41.88, -71.38, 'Pawtucket'], [40.92, -74.17, 'Paterson'],
    [40.03, -75.22, 'Manayunk'], [43.49, -70.45, 'Biddeford'], [32.46, -84.99, 'Columbus'], [33.47, -81.97, 'Augusta']],
  oilwell: [[41.63, -79.67, 'Titusville'], [41.43, -79.71, 'Oil City'], [41.52, -79.58, 'Pithole'],
    [41.4, -79.83, 'Franklin'], [41.96, -78.64, 'Bradford'], [39.1, -81.25, 'Burning Springs']],
  refinery: [[40.47, -79.95, 'Pittsburgh'], [41.49, -81.67, 'Cleveland'], [40.67, -74.11, 'Bayonne'],
    [39.91, -75.2, 'Point Breeze'], [41.62, -79.65, 'Titusville']],
};

export const US = {
  id: 'us', seed: 'eastern-united-states', ...FRAME, land: GEO.land, lakes: LAKES, ranges: RANGES, rivers: RIVERS, riversThroughLakes: true,
  cities: US_CITIES, coal: COALFIELDS, iron: IRONWORKS, farms: 60,
  sites: SITES, scatter: { forest: { n: 24, on: [T.WOODS] } }, opens: { oilwell: 1859, refinery: 1859 },
};

// The eastern United States; `vary` (a seed for the game) shifts town sizes and industries a little: see real.js.
export const generateUS = ({ vary, islets, straits, chains } = {}) => generateReal(US, { vary, islets, straits, chains });
