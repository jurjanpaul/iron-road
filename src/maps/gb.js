// Great Britain (and the north-east corner of Ireland) at about 6 km a square.
// Coastline: Natural Earth 1:10m land (public domain), cut out by scripts/extract-gb.mjs.
// Hills, rivers, towns and coalfields are placed from real coordinates; see real.js for how.
import LAND from './gb-land.json' with { type: 'json' };
import { generateReal, mapFrame } from './real.js';
import { T } from '../world.js';

const FRAME = { bbox: { west: -6.7, south: 49.85, east: 2.0, north: 58.75 }, km: 6, midLat: 54.3 };
const { w: GB_W, h: GB_H, latLonToTile } = mapFrame(FRAME);
export { GB_W, GB_H, latLonToTile };

// [lat, lon] polylines; width in km; height in elevation units (hills > 0.44, mountains > 0.6).
const RANGES = [
  { name: 'Highlands (south)', line: [[56.3, -5.2], [56.75, -4.4], [57.0, -3.5], [57.05, -2.9]], w: 45, h: 0.28 },
  { name: 'Highlands (north)', line: [[56.9, -5.3], [57.5, -5.0], [58.2, -4.7]], w: 45, h: 0.28 },
  { name: 'Lochaber & Grampians', line: [[56.65, -5.3], [56.8, -5.0], [56.85, -4.4], [56.95, -3.8]], w: 20, h: 0.28 },
  { name: 'Cairngorms', line: [[57.08, -3.65]], w: 18, h: 0.3 },
  { name: 'North-West Highlands', line: [[58.4, -4.9], [57.9, -5.1], [57.4, -5.3], [57.1, -5.4]], w: 22, h: 0.25 },
  { name: 'Monadhliath', line: [[57.15, -4.2]], w: 20, h: 0.15 },
  { name: 'Southern Uplands', line: [[55.05, -4.7], [55.3, -3.9], [55.45, -3.3], [55.55, -2.8], [55.75, -2.5]], w: 18, h: 0.36 },
  { name: 'Cheviots', line: [[55.42, -2.2]], w: 12, h: 0.32 },
  { name: 'Pennines', line: [[55.0, -2.45], [54.7, -2.35], [54.25, -2.15], [53.9, -2.05], [53.6, -1.95], [53.35, -1.85], [53.1, -1.85]], w: 16, h: 0.42 },
  { name: 'Lake District', line: [[54.48, -3.1]], w: 14, h: 0.52 },
  { name: 'North York Moors', line: [[54.38, -0.95]], w: 14, h: 0.34 },
  { name: 'Snowdonia', line: [[53.07, -3.95]], w: 12, h: 0.56 },
  { name: 'Cambrian Mountains', line: [[52.9, -3.75], [52.5, -3.75], [52.15, -3.85]], w: 20, h: 0.38 },
  { name: 'Brecon Beacons', line: [[51.88, -3.75], [51.88, -3.43], [51.92, -3.1]], w: 10, h: 0.44 },
  { name: 'South Wales Valleys', line: [[51.7, -3.4]], w: 15, h: 0.2 },
  { name: 'Exmoor', line: [[51.13, -3.65]], w: 10, h: 0.36 },
  { name: 'Dartmoor', line: [[50.58, -3.92]], w: 9, h: 0.46 },
  { name: 'Bodmin Moor', line: [[50.55, -4.6]], w: 7, h: 0.3 },
  { name: 'Cotswolds', line: [[52.0, -1.85], [51.6, -2.25]], w: 10, h: 0.12 },
  { name: 'Mourne Mountains', line: [[54.18, -6.0]], w: 9, h: 0.42 },
  { name: 'Antrim Plateau', line: [[54.95, -6.2]], w: 18, h: 0.25 },
  { name: 'Isle of Man', line: [[54.25, -4.5]], w: 8, h: 0.3 },
  { name: 'Arran', line: [[55.6, -5.25]], w: 6, h: 0.35 },
  { name: 'Skye', line: [[57.25, -6.2]], w: 10, h: 0.35 },
  { name: 'Mull', line: [[56.45, -5.95]], w: 8, h: 0.3 },
];

const LAKES = [
  { name: 'Loch Ness', line: [[57.15, -4.75], [57.42, -4.35]] },
  { name: 'Loch Lomond', line: [[56.05, -4.6], [56.28, -4.68]] },
  { name: 'Lough Neagh', line: [[54.62, -6.42]], radius: 13 },
];

// Source to sea.
const RIVERS = [
  { name: 'Thames', line: [[51.69, -2.03], [51.75, -1.6], [51.75, -1.26], [51.6, -1.12], [51.47, -0.97], [51.45, -0.6], [51.42, -0.3], [51.5, -0.12], [51.49, 0.2], [51.48, 0.45], [51.5, 0.75]] },
  { name: 'Severn', line: [[52.49, -3.73], [52.52, -3.3], [52.7, -3.0], [52.71, -2.75], [52.63, -2.48], [52.4, -2.3], [52.19, -2.22], [51.99, -2.16], [51.86, -2.25], [51.7, -2.45], [51.58, -2.7]] },
  { name: 'Trent', line: [[53.08, -2.14], [52.9, -2.0], [52.8, -1.63], [52.87, -1.3], [52.94, -1.13], [53.08, -0.81], [53.4, -0.77], [53.65, -0.7]] },
  { name: 'Ouse', line: [[54.1, -1.45], [53.96, -1.08], [53.8, -1.0], [53.7, -0.87], [53.7, -0.6]] },
  { name: 'Mersey', line: [[53.42, -2.1], [53.42, -2.4], [53.39, -2.75], [53.4, -2.95]] },
  { name: 'Tyne', line: [[54.97, -2.2], [54.97, -1.7], [54.97, -1.6], [55.0, -1.43]] },
  { name: 'Tees', line: [[54.65, -2.2], [54.55, -1.8], [54.57, -1.3], [54.62, -1.15]] },
  { name: 'Wye', line: [[52.45, -3.7], [52.25, -3.4], [52.05, -2.72], [51.75, -2.65], [51.62, -2.66]] },
  { name: 'Dee', line: [[52.9, -3.6], [52.97, -3.2], [53.08, -2.95], [53.19, -2.89], [53.25, -3.05]] },
  { name: 'Great Ouse', line: [[52.1, -0.9], [52.13, -0.46], [52.33, -0.2], [52.4, 0.26], [52.6, 0.38], [52.78, 0.38]] },
  { name: 'Avon', line: [[51.6, -2.1], [51.38, -2.36], [51.45, -2.6], [51.49, -2.7]] },
  { name: 'Exe', line: [[51.1, -3.6], [50.9, -3.5], [50.72, -3.53], [50.62, -3.43]] },
  { name: 'Tamar', line: [[50.85, -4.45], [50.55, -4.22], [50.37, -4.18]] },
  { name: 'Clyde', line: [[55.45, -3.6], [55.7, -3.85], [55.86, -4.25], [55.9, -4.45], [55.95, -4.7]] },
  { name: 'Forth', line: [[56.2, -4.4], [56.12, -3.95], [56.05, -3.7]] },
  { name: 'Tay', line: [[56.5, -4.2], [56.6, -3.6], [56.4, -3.45], [56.42, -3.1]] },
  { name: 'Spey', line: [[57.0, -4.4], [57.2, -3.85], [57.45, -3.3], [57.67, -3.1]] },
  { name: 'Aberdeen Dee', line: [[57.0, -3.6], [57.05, -3.0], [57.1, -2.4], [57.14, -2.08]] },
  { name: 'Tweed', line: [[55.5, -3.3], [55.6, -2.8], [55.65, -2.3], [55.77, -2.0]] },
];

// Towns of 1830: name, lat, lon, size (1 village, 2 town, 3 city).
export const GB_CITIES = [
  ['London', 51.507, -0.128, 3], ['Birmingham', 52.486, -1.89, 3], ['Manchester', 53.48, -2.24, 3], ['Liverpool', 53.41, -2.98, 3],
  ['Glasgow', 55.86, -4.25, 3], ['Edinburgh', 55.95, -3.19, 3], ['Bristol', 51.454, -2.587, 3], ['Leeds', 53.8, -1.55, 3],
  ['Sheffield', 53.38, -1.47, 2], ['Newcastle', 54.97, -1.61, 2], ['Hull', 53.74, -0.33, 2], ['Norwich', 52.63, 1.3, 2],
  ['Nottingham', 52.95, -1.15, 2], ['Leicester', 52.64, -1.13, 2], ['Plymouth', 50.37, -4.14, 2], ['Portsmouth', 50.8, -1.09, 2],
  ['York', 53.96, -1.08, 2], ['Preston', 53.76, -2.7, 2], ['Merthyr Tydfil', 51.75, -3.38, 2], ['Dundee', 56.46, -2.97, 2],
  ['Aberdeen', 57.15, -2.09, 2], ['Belfast', 54.6, -5.93, 2], ['Exeter', 50.72, -3.53, 1], ['Oxford', 51.75, -1.26, 1],
  ['Cambridge', 52.205, 0.12, 1], ['Brighton', 50.82, -0.14, 1], ['Dover', 51.13, 1.31, 1], ['Ipswich', 52.06, 1.15, 1],
  ['Northampton', 52.24, -0.9, 1], ['Gloucester', 51.86, -2.24, 1], ['Worcester', 52.19, -2.22, 1], ['Shrewsbury', 52.71, -2.75, 1],
  ['Chester', 53.19, -2.89, 1], ['Stoke', 53.0, -2.18, 1], ['Lincoln', 53.23, -0.54, 1], ['Lancaster', 54.05, -2.8, 1],
  ['Carlisle', 54.89, -2.93, 1], ['Scarborough', 54.28, -0.4, 1], ['Cardiff', 51.48, -3.18, 1], ['Swansea', 51.62, -3.94, 1],
  ['Aberystwyth', 52.41, -4.08, 1], ['Bangor', 53.23, -4.13, 1], ['Perth', 56.4, -3.43, 1], ['Inverness', 57.48, -4.22, 1],
  ['Stirling', 56.12, -3.94, 1], ['Ayr', 55.46, -4.63, 1], ['Dumfries', 55.07, -3.61, 1], ['Berwick', 55.77, -2.0, 1],
  ['Fort William', 56.82, -5.11, 1], ['Penzance', 50.12, -5.54, 1], ['Salisbury', 51.07, -1.79, 1], ['Reading', 51.45, -0.97, 1],
  ['Colchester', 51.89, 0.9, 1], ["King's Lynn", 52.75, 0.4, 1], ['Darlington', 54.52, -1.55, 1], ['Kendal', 54.33, -2.75, 1],
];

const COALFIELDS = [
  [51.7, -3.55], [51.68, -3.15], [51.8, -4.1], [51.3, -2.45], [51.8, -2.55], [52.6, -2.05], [53.03, -2.25], [52.5, -1.55],
  [53.1, -1.3], [52.98, -1.42], [53.55, -1.45], [53.7, -1.65], [53.55, -2.6], [53.6, -2.25], [53.05, -3.05], [54.6, -3.5],
  [54.75, -1.65], [55.0, -1.5], [55.15, -1.6], [55.8, -4.0], [55.7, -4.2], [55.5, -4.4], [56.12, -3.3], [55.88, -3.0],
];
const IRONWORKS = [[51.73, -3.3], [52.63, -2.48], [52.55, -1.98], [53.42, -1.4], [56.03, -3.8], [55.86, -4.02], [53.75, -1.75], [54.57, -1.22]];

// The rest of the economy of Victorian Britain (games since December 2026; see economy.js): cotton landed at
// Liverpool and the Clyde for the mills of Lancashire and Paisley; the wool of the Pennines, Wales and the Downs for
// those of the West Riding and the Borders; hops from Kent and Herefordshire for Burton, London and Edinburgh; salt from
// Cheshire for the alkali works of Widnes and Tyneside, whose chemicals the factories take with their steel, and
// the fertiliser works of Deptford and Ipswich, with nitrate landed at the ports, for the farms.
const SITES = {
  factory: [[52.48, -1.89, 'Birmingham'], [52.59, -2.13, 'Wolverhampton'], [53.38, -1.47, 'Sheffield'],
    [53.47, -2.25, 'Manchester'], [54.97, -1.62, 'Newcastle'], [51.51, -0.05, 'London'], [55.86, -4.25, 'Glasgow'],
    [53.79, -1.52, 'Leeds'], [52.92, -1.47, 'Derby'], [51.45, -2.58, 'Bristol']],
  harbour: [[53.41, -3.0, 'Liverpool'], [55.86, -4.29, 'Glasgow'], [51.5, 0.0, 'London']],
  textilemill: [[53.49, -2.22, 'Manchester'], [53.54, -2.12, 'Oldham'], [53.76, -2.7, 'Preston'],
    [53.75, -2.48, 'Blackburn'], [53.58, -2.43, 'Bolton'], [53.41, -2.15, 'Stockport'], [53.8, -1.55, 'Leeds'],
    [53.79, -1.75, 'Bradford'], [53.72, -1.86, 'Halifax'], [53.65, -1.78, 'Huddersfield'], [55.85, -4.42, 'Paisley'],
    [55.62, -2.81, 'Galashiels'], [52.63, 1.3, 'Norwich'], [51.75, -2.22, 'Stroud'], [52.95, -1.15, 'Nottingham'],
    [56.46, -2.97, 'Dundee']],
  sheepfarm: [[54.3, -2.3, 'Wensleydale'], [53.9, -2.1, 'Rossendale'], [54.5, -3.0, 'Lakeland'],
    [52.5, -3.6, 'Radnor'], [52.9, -3.8, 'Merioneth'], [51.8, -1.9, 'Cotswold'], [50.9, -0.4, 'South Downs'],
    [55.4, -2.2, 'Cheviot'], [55.5, -3.2, 'Ettrick'], [53.3, -0.1, 'Lincoln Wolds'], [51.1, -3.8, 'Exmoor'],
    [50.6, -3.9, 'Dartmoor'], [57.2, -4.0, 'Strathspey']],
  hopgarden: [[51.22, 0.45, 'Maidstone'], [51.27, 0.75, 'Faversham'], [51.15, 0.6, 'Paddock Wood'],
    [52.12, -2.6, 'Hereford'], [52.25, -2.4, 'Worcester'], [51.21, -0.8, 'Farnham'], [50.98, 0.4, 'Hawkhurst']],
  brewery: [[52.8, -1.63, 'Burton'], [51.52, -0.08, 'London'], [55.94, -3.21, 'Edinburgh'],
    [53.88, -1.26, 'Tadcaster'], [51.15, -0.97, 'Alton'], [51.32, 0.89, 'Faversham'], [53.39, -2.59, 'Warrington'],
    [56.12, -3.79, 'Alloa']],
  saltworks: [[53.26, -2.52, 'Northwich'], [53.19, -2.44, 'Middlewich'], [53.07, -2.52, 'Nantwich'],
    [52.27, -2.15, 'Droitwich'], [53.92, -2.97, 'Preesall']],
  chemicalworks: [[53.36, -2.73, 'Widnes'], [53.34, -2.7, 'Runcorn'], [53.45, -2.74, 'St Helens'],
    [55.87, -4.23, 'St Rollox'], [54.98, -1.49, 'Jarrow']],
  fertiliserworks: [[51.48, -0.03, 'Deptford'], [52.05, 1.16, 'Ipswich'], [52.19, 0.99, 'Stowmarket'], [55.97, -3.17, 'Leith']],
};

export const GB = {
  id: 'gb', seed: 'great-britain', ...FRAME, land: LAND, lakes: { lines: LAKES }, ranges: RANGES, rivers: RIVERS,
  cities: GB_CITIES, coal: COALFIELDS, iron: IRONWORKS, farms: 26,
  sites: SITES, scatter: { sheepfarm: { n: 12, on: [T.HILLS] } },
};

// Great Britain; `vary` (a seed for the game) shifts town sizes and industries a little: see real.js.
export const generateGB = ({ vary, islets, straits, chains } = {}) => generateReal(GB, { vary, islets, straits, chains });
