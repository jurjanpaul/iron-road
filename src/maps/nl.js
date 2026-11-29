// The Netherlands in 1839, with Flanders' north, the Rhineland and the Ruhr, at 2 km a square: from Ostend to Emden,
// from the Wadden islands to Liège, Aachen and Cologne. Coastline: OpenStreetMap's (simplified to 100 m; ODbL), cut out
// by scripts/extract-real.mjs; rivers and the Lauwerszee and IJsselmeer outlines: Natural Earth 1:10m (public domain).
// Today's coast is turned back to 1839's by hand (approximately): the Zuiderzee open sea (no Afsluitdijk, Flevoland,
// Noordoostpolder or Wieringermeer; Urk, Schokland and Wieringen islands), the IJ an inlet as far as Velsen, the
// Haarlemmermeer still a lake (drained 1849–52), and the Delta open (Haringvliet, Hollandsch Diep, Volkerak, Krammer,
// Grevelingen, the Veerse Gat, the Sloe, the Kreekrak). See real.js for how the map is built.
import GEO from './nl-geo.json' with { type: 'json' };
import { generateReal, mapFrame } from './real.js';
import { T } from '../world.js';
import { NL_BBOX, NL_SNUG_BBOX } from './nl-bbox.js';

const FRAME = { bbox: NL_BBOX, km: 2, midLat: 52.1 };

// [lat, lon] outlines, turned to [lon, lat] rings
const ring = pts => pts.map(([lat, lon]) => [lon, lat]);

// The sea of 1839 where there is land (or a lake) today.
const ZUIDERZEE = [
  // Flevoland, the Noordoostpolder and the Ketelmeer: the old coast from Muiden by the Gooi, Eemland and the Veluwe
  // to Kampen, then by Vollenhove and Kuinre to Lemmer (and back across today's IJsselmeer)
  ring([[52.335, 5.07], [52.315, 5.14], [52.302, 5.2], [52.297, 5.25], [52.272, 5.3], [52.258, 5.36], [52.252, 5.42], [52.268, 5.5],
    [52.31, 5.57], [52.345, 5.612], [52.37, 5.68], [52.4, 5.75], [52.443, 5.818], [52.49, 5.855], [52.53, 5.865], [52.565, 5.885],
    [52.59, 5.92], [52.61, 5.975], [52.625, 6.015], [52.648, 5.99], [52.668, 5.955], [52.69, 5.942], [52.72, 5.935], [52.74, 5.925],
    [52.765, 5.89], [52.79, 5.84], [52.812, 5.78], [52.832, 5.72], [52.85, 5.66], [52.8, 5.4], [52.6, 5.25], [52.45, 5.1], [52.38, 5.06]]),
  // the Wieringermeer, the Amsteldiep (Wieringen an island) and where the Afsluitdijk is
  ring([[52.775, 5.115], [52.782, 5.05], [52.79, 4.99], [52.8, 4.93], [52.83, 4.885], [52.862, 4.86], [52.885, 4.84], [52.92, 4.815],
    [52.945, 4.86], [52.91, 4.885], [52.893, 4.925], [52.885, 5.0], [52.89, 5.055], [52.912, 5.085], [52.94, 5.1], [52.98, 5.1],
    [53.05, 5.24], [53.09, 5.305], [53.065, 5.33], [53.0, 5.3], [52.9, 5.25], [52.8, 5.18]]),
  // the IJ and the Wijkermeer, from Amsterdam to Velsen (the North Sea Canal was dug in 1865–76)
  ring([[52.372, 5.0], [52.378, 4.94], [52.376, 4.9], [52.382, 4.85], [52.388, 4.8], [52.393, 4.76], [52.408, 4.715], [52.435, 4.665],
    [52.46, 4.635], [52.478, 4.66], [52.465, 4.71], [52.44, 4.77], [52.418, 4.82], [52.402, 4.875], [52.395, 4.93], [52.39, 5.0]]),
];
const DELTA = [
  // the Haringvliet and the Hollandsch Diep
  ring([[51.88, 3.98], [51.848, 4.06], [51.836, 4.13], [51.818, 4.21], [51.8, 4.28], [51.775, 4.35], [51.748, 4.41], [51.73, 4.46],
    [51.722, 4.53], [51.72, 4.6], [51.722, 4.7], [51.703, 4.7], [51.7, 4.62], [51.694, 4.54], [51.7, 4.46], [51.705, 4.4],
    [51.713, 4.33], [51.722, 4.28], [51.737, 4.23], [51.757, 4.17], [51.782, 4.1], [51.81, 4.04], [51.83, 3.96], [51.86, 3.92]]),
  // the Volkerak and the Krammer
  ring([[51.665, 4.06], [51.683, 4.12], [51.69, 4.2], [51.688, 4.28], [51.69, 4.35], [51.705, 4.39], [51.712, 4.45], [51.7, 4.46],
    [51.697, 4.43], [51.685, 4.42], [51.665, 4.4], [51.648, 4.34], [51.636, 4.27], [51.628, 4.21], [51.632, 4.14], [51.645, 4.07]]),
  // the Grevelingen, between Goeree-Overflakkee and Schouwen-Duiveland
  ring([[51.795, 3.75], [51.775, 3.82], [51.77, 3.88], [51.755, 3.95], [51.735, 4.02], [51.715, 4.07], [51.695, 4.12], [51.675, 4.13],
    [51.682, 4.06], [51.7, 3.98], [51.722, 3.91], [51.735, 3.85], [51.745, 3.75]]),
  // the Veerse Gat and the Zandkreek, between Walcheren, Noord- and Zuid-Beveland
  ring([[51.6, 3.64], [51.578, 3.68], [51.562, 3.72], [51.556, 3.78], [51.553, 3.84], [51.556, 3.88], [51.565, 3.91], [51.545, 3.905],
    [51.542, 3.84], [51.543, 3.78], [51.545, 3.72], [51.552, 3.68], [51.57, 3.635]]),
  // the Sloe, between Walcheren and Zuid-Beveland
  ring([[51.55, 3.695], [51.522, 3.698], [51.492, 3.688], [51.462, 3.698], [51.44, 3.715], [51.44, 3.76], [51.468, 3.735],
    [51.5, 3.722], [51.525, 3.725], [51.55, 3.72]]),
  // the Kreekrak and the Zoom: the Eastern Scheldt by Bergen op Zoom, and its way through to the Western Scheldt
  ring([[51.505, 4.19], [51.495, 4.275], [51.46, 4.262], [51.43, 4.232], [51.405, 4.2], [51.395, 4.14], [51.42, 4.16], [51.45, 4.19],
    [51.48, 4.185]]),
];
// islands in that sea: Urk and Schokland
const ISLES = [
  ring([[52.672, 5.585], [52.67, 5.605], [52.66, 5.61], [52.652, 5.598], [52.656, 5.583]]),
  ring([[52.665, 5.765], [52.66, 5.78], [52.635, 5.79], [52.61, 5.785], [52.612, 5.775], [52.635, 5.775]]),
];
// the narrowest of them, kept open water (see separateCoasts in real.js)
const STRAITS = [
  [[51.545, 3.71], [51.45, 3.725]], // the Sloe
  [[51.475, 4.215], [51.41, 4.18]], // the Kreekrak
  [[52.92, 4.84], [52.87, 4.865]], // the Amsteldiep
  [[51.585, 3.655], [51.553, 3.76]], [[51.553, 3.76], [51.552, 3.89]], // the Veerse Gat and the Zandkreek
  [[51.665, 4.11], [51.61, 4.12]], // the Zijpe, between Duiveland and Sint Philipsland
  [[51.612, 3.95], [51.607, 4.06]], [[51.607, 4.06], [51.615, 4.12]], // the Keeten and the Mastgat, between Duiveland and Tholen
];

// lakes: the Haarlemmermeer, and Friesland's Tjeukemeer and Fluessen
const HAARLEMMERMEER = ring([[52.37, 4.66], [52.355, 4.72], [52.34, 4.758], [52.305, 4.78], [52.265, 4.77], [52.232, 4.72],
  [52.212, 4.665], [52.235, 4.605], [52.27, 4.582], [52.31, 4.605], [52.345, 4.628]]);
const FRISIAN_LAKES = [
  ring([[52.905, 5.79], [52.91, 5.84], [52.89, 5.87], [52.875, 5.83], [52.885, 5.79]]),
  ring([[52.97, 5.53], [52.955, 5.58], [52.935, 5.6], [52.93, 5.565], [52.95, 5.53]]),
];

// [lat, lon] lines; width in km; height in elevation units (hills > 0.44, mountains > 0.6). The Netherlands is flat but
// for the Veluwe and South Limburg; the Ardennes, the Eifel, the Bergisches Land and the Sauerland rise to the south-east.
const RANGES = [
  { name: 'Veluwe', line: [[52.3, 5.75], [52.15, 5.85], [52.05, 5.9]], w: 14, h: 0.2 },
  { name: 'Utrechtse Heuvelrug', line: [[52.2, 5.3], [52.02, 5.5]], w: 5, h: 0.12 },
  { name: 'South Limburg', line: [[50.85, 5.75], [50.8, 5.95]], w: 9, h: 0.3 },
  { name: 'Hautes Fagnes', line: [[50.55, 5.9], [50.5, 6.15]], w: 16, h: 0.45 },
  { name: 'Eifel', line: [[50.55, 6.3], [50.5, 6.9]], w: 20, h: 0.45 },
  { name: 'Siebengebirge', line: [[50.67, 7.2]], w: 7, h: 0.35 },
  { name: 'Bergisches Land', line: [[51.05, 7.1], [51.2, 7.35]], w: 16, h: 0.32 },
  { name: 'Sauerland', line: [[51.3, 7.6], [51.15, 7.8]], w: 18, h: 0.42 },
  { name: 'Ardennes edge', line: [[50.55, 5.4], [50.52, 5.7]], w: 10, h: 0.32 },
];

// Towns of 1839: name, lat, lon, size (1 village or small town, 2 town, 3 city).
export const NL_CITIES = [
  // the Netherlands
  ['Amsterdam', 52.373, 4.893, 3], ['Rotterdam', 51.922, 4.479, 3], ["'s-Gravenhage", 52.078, 4.31, 2], ['Utrecht', 52.091, 5.122, 2],
  ['Leiden', 52.16, 4.49, 2], ['Groningen', 53.219, 6.567, 2], ['Haarlem', 52.381, 4.636, 2], ['Leeuwarden', 53.2, 5.8, 2],
  ['Maastricht', 50.851, 5.69, 2], ["'s-Hertogenbosch", 51.689, 5.304, 2], ['Nijmegen', 51.842, 5.858, 2], ['Dordrecht', 51.81, 4.67, 2],
  ['Arnhem', 51.985, 5.899, 2], ['Zwolle', 52.512, 6.094, 2], ['Delft', 52.012, 4.357, 2], ['Middelburg', 51.499, 3.61, 2],
  ['Breda', 51.589, 4.776, 2], ['Gouda', 52.017, 4.708, 2], ['Deventer', 52.255, 6.163, 2], ['Schiedam', 51.919, 4.399, 1],
  ['Tilburg', 51.555, 5.091, 2], ['Amersfoort', 52.156, 5.388, 1], ['Alkmaar', 52.632, 4.748, 1], ['Hoorn', 52.643, 5.06, 1],
  ['Enkhuizen', 52.703, 5.29, 1], ['Kampen', 52.555, 5.911, 1], ['Zaandam', 52.438, 4.826, 1], ['Den Helder', 52.958, 4.76, 1],
  ['Harlingen', 53.175, 5.42, 1], ['Vlissingen', 51.443, 3.574, 1], ['Zierikzee', 51.65, 3.918, 1], ['Goes', 51.504, 3.889, 1],
  ['Bergen op Zoom', 51.495, 4.292, 1], ['Eindhoven', 51.441, 5.478, 1], ['Helmond', 51.476, 5.661, 1], ['Venlo', 51.37, 6.172, 1],
  ['Roermond', 51.194, 5.987, 1], ['Zutphen', 52.138, 6.2, 1], ['Doetinchem', 51.965, 6.297, 1], ['Enschede', 52.221, 6.894, 1],
  ['Almelo', 52.357, 6.663, 1], ['Assen', 52.993, 6.562, 1], ['Meppel', 52.696, 6.194, 1], ['Sneek', 53.033, 5.659, 1],
  ['Franeker', 53.187, 5.54, 1], ['Dokkum', 53.326, 5.999, 1], ['Heerenveen', 52.96, 5.92, 1], ['Hilversum', 52.223, 5.176, 1],
  ['Naarden', 52.296, 5.162, 1], ['Edam', 52.512, 5.048, 1], ['Purmerend', 52.505, 4.96, 1], ['Brielle', 51.902, 4.162, 1],
  ['Hellevoetsluis', 51.832, 4.133, 1], ['Gorinchem', 51.835, 4.975, 1], ['Tiel', 51.887, 5.43, 1], ['Zaltbommel', 51.81, 5.25, 1],
  ['Wageningen', 51.969, 5.665, 1], ['Apeldoorn', 52.211, 5.969, 1], ['Harderwijk', 52.342, 5.62, 1], ['Heerlen', 50.888, 5.98, 1],
  ['Sittard', 51.0, 5.869, 1], ['Weert', 51.252, 5.706, 1], ['Oss', 51.765, 5.518, 1], ['Woerden', 52.086, 4.883, 1],
  ['Vlaardingen', 51.912, 4.342, 1], ['Steenwijk', 52.787, 6.12, 1], ['Coevorden', 52.661, 6.741, 1], ['Winschoten', 53.144, 7.035, 1],
  ['Appingedam', 53.322, 6.858, 1], ['Medemblik', 52.771, 5.106, 1], ['Schagen', 52.787, 4.8, 1], ['Den Burg', 53.054, 4.797, 1],
  ['Middelharnis', 51.757, 4.165, 1], ['Hulst', 51.28, 4.053, 1], ['Sluis', 51.308, 3.386, 1], ['Culemborg', 51.955, 5.227, 1],
  ['Kerkrade', 50.866, 6.063, 1], ['Hengelo', 52.266, 6.793, 1], ['Bolsward', 53.064, 5.531, 1], ['Workum', 52.98, 5.447, 1],
  // Belgium's north
  ['Brussels', 50.847, 4.357, 3], ['Ghent', 51.054, 3.725, 3], ['Antwerp', 51.219, 4.402, 3], ['Liège', 50.633, 5.567, 3],
  ['Bruges', 51.209, 3.225, 2], ['Mechelen', 51.026, 4.478, 2], ['Leuven', 50.88, 4.7, 2], ['Verviers', 50.589, 5.862, 2],
  ['Ostend', 51.229, 2.917, 1], ['Hasselt', 50.931, 5.338, 1], ['Tongeren', 50.781, 5.464, 1], ['Sint-Truiden', 50.816, 5.186, 1],
  ['Lier', 51.131, 4.57, 1], ['Turnhout', 51.322, 4.944, 1], ['Aalst', 50.937, 4.04, 1], ['Dendermonde', 51.028, 4.101, 1],
  ['Sint-Niklaas', 51.165, 4.143, 1], ['Lokeren', 51.104, 3.993, 1], ['Eeklo', 51.185, 3.565, 1], ['Tienen', 50.807, 4.938, 1],
  ['Diest', 50.989, 5.051, 1], ['Seraing', 50.6, 5.5, 1],
  // Germany's west
  ['Cologne', 50.938, 6.957, 3], ['Aachen', 50.776, 6.084, 2], ['Elberfeld', 51.256, 7.15, 2], ['Barmen', 51.27, 7.2, 2],
  ['Düsseldorf', 51.227, 6.774, 2], ['Krefeld', 51.333, 6.563, 2], ['Münster', 51.962, 7.626, 2], ['Essen', 51.456, 7.012, 1],
  ['Dortmund', 51.514, 7.465, 1], ['Duisburg', 51.435, 6.762, 1], ['Bochum', 51.481, 7.216, 1], ['Mülheim', 51.427, 6.883, 1],
  ['Wesel', 51.658, 6.618, 1], ['Kleve', 51.79, 6.139, 1], ['Emmerich', 51.835, 6.247, 1], ['Neuss', 51.2, 6.692, 1],
  ['Gladbach', 51.192, 6.442, 1], ['Bonn', 50.734, 7.099, 1], ['Solingen', 51.165, 7.067, 1], ['Remscheid', 51.18, 7.19, 1],
  ['Hagen', 51.36, 7.475, 1], ['Recklinghausen', 51.614, 7.198, 1], ['Emden', 53.367, 7.206, 1], ['Leer', 53.231, 7.461, 1],
  ['Lingen', 52.523, 7.317, 1], ['Rheine', 52.276, 7.437, 1], ['Nordhorn', 52.432, 7.068, 1], ['Meppen', 52.692, 7.297, 1],
  ['Papenburg', 53.077, 7.395, 1], ['Düren', 50.803, 6.483, 1], ['Jülich', 50.922, 6.361, 1], ['Bocholt', 51.838, 6.616, 1],
  ['Coesfeld', 51.946, 7.168, 1], ['Witten', 51.443, 7.335, 1], ['Iserlohn', 51.375, 7.7, 1],
];

// Coalfields worked in 1839: Liège's, Aachen's (the Wurm and Inde), South Limburg's (Kerkrade) and the Ruhr valley's.
const COALFIELDS = [
  [50.62, 5.52], [50.65, 5.62], [50.6, 5.43], [50.83, 6.08], [50.82, 6.27], [50.865, 6.05], [51.44, 7.33], [51.4, 7.18],
  [51.39, 7.0], [51.47, 7.2], [51.42, 6.9], [51.46, 7.45],
];
// Ironworks: Cockerill at Seraing, Liège's forges, Eschweiler, the Gutehoffnungshütte (Sterkrade), Hörde, and Ulft.
const IRONWORKS = [[50.605, 5.5], [50.64, 5.58], [50.82, 6.25], [51.51, 6.85], [51.48, 7.5], [51.89, 6.38]];

const RIVERS = [
  ...GEO.rivers.map(r => ({ name: r.name, line: r.line.map(([lon, lat]) => [lat, lon]) })),
  // the Delta's lesser rivers, and the Ruhr, the Lippe, the Vecht and the Berkel
  { name: 'Oude Maas', line: [[51.89, 4.42], [51.86, 4.36], [51.845, 4.31], [51.83, 4.4], [51.82, 4.5], [51.81, 4.6], [51.815, 4.65]] },
  { name: 'Spui', line: [[51.845, 4.33], [51.82, 4.34], [51.795, 4.32]] },
  { name: 'Dordtsche Kil', line: [[51.8, 4.64], [51.76, 4.62], [51.725, 4.62]] },
  { name: 'Noord', line: [[51.82, 4.66], [51.86, 4.62], [51.89, 4.6]] },
  { name: 'Ruhr', line: [[51.43, 6.75], [51.42, 6.9], [51.39, 7.02], [51.41, 7.18], [51.44, 7.32], [51.42, 7.45], [51.43, 7.6], [51.42, 7.75]] },
  { name: 'Lippe', line: [[51.65, 6.6], [51.67, 6.85], [51.65, 7.1], [51.65, 7.35], [51.66, 7.6], [51.67, 7.75]] },
  { name: 'Vecht', line: [[52.6, 6.08], [52.55, 6.3], [52.5, 6.55], [52.45, 6.75], [52.4, 6.95], [52.33, 7.08], [52.25, 7.2]] },
  { name: 'Berkel', line: [[52.14, 6.2], [52.1, 6.45], [52.08, 6.65], [52.05, 6.8], [52.0, 6.95]] },
];

// the box around the map, a little larger: the land before the seas are cut out of it (see real.js)
const PAD = 0.3;
const frameRing = b => [[b.west - PAD, b.south - PAD], [b.east + PAD, b.south - PAD], [b.east + PAD, b.north + PAD], [b.west - PAD, b.north + PAD]];

export const NL = {
  id: 'nl', seed: 'netherlands', ...FRAME,
  land: [frameRing(NL_BBOX)], seas: [...GEO.seas, ...GEO.lakes.map(l => l.ring), ...ZUIDERZEE, ...DELTA], isles: [...GEO.land, ...ISLES],
  lakes: { rings: [HAARLEMMERMEER, ...FRISIAN_LAKES] }, ranges: RANGES, rivers: RIVERS, riversEnter: true,
  cities: NL_CITIES, coal: COALFIELDS, iron: IRONWORKS, farms: 45, straits: STRAITS,
};

// The Low Countries' economy in the 1840s (games since December 2026; see economy.js): Groningen's and Zeeland's
// grain for the jenever of Schiedam and Hasselt; dairy from Friesland and Holland; cotton landed at Rotterdam,
// Amsterdam and Antwerpen for the mills of Twente, Helmond and Gent, and Kempen and Veluwe wool for Tilburg, Leiden and
// Aken; peat dug in Drenthe, the Groningen moors and the Peel for the towns; steel for the works of Amsterdam,
// Rotterdam, Antwerpen and the Rhineland.
const NL_SITES = {
  factory: [[52.37, 4.93, 'Amsterdam'], [51.9, 4.5, 'Fijenoord'], [51.45, 7.01, 'Essen'], [50.94, 6.98, 'Deutz'],
    [51.22, 4.42, 'Antwerpen'], [50.85, 4.35, 'Brussel'], [51.45, 6.73, 'Ruhrort'], [50.77, 6.1, 'Aken']],
  grainfarm: [[53.35, 6.6, 'Usquert'], [53.3, 6.85, 'Appingedam'], [53.4, 6.4, 'Warffum'], [51.5, 3.85, 'Walcheren'],
    [51.3, 4.0, 'Axel'], [53.25, 5.65, 'Het Bildt'], [51.75, 4.45, 'Hoeksche Waard'], [51.8, 4.0, 'Goeree']],
  distillery: [[51.92, 4.4, 'Schiedam'], [51.915, 4.39, 'Schiedam'], [50.93, 5.34, 'Hasselt'],
    [51.53, 4.46, 'Roosendaal'], [53.22, 6.57, 'Groningen'], [52.37, 4.89, 'Amsterdam']],
  dairy: [[53.1, 5.8, 'Leeuwarden'], [53.0, 5.6, 'Sneek'], [53.2, 5.95, 'Dokkum'], [52.95, 5.85, 'Heerenveen'],
    [52.02, 4.71, 'Gouda'], [52.5, 4.95, 'Edam'], [52.63, 4.75, 'Alkmaar'], [52.15, 4.6, 'Leiden'],
    [52.08, 4.88, 'Woerden']],
  harbour: [[51.91, 4.48, 'Rotterdam'], [52.38, 4.9, 'Amsterdam'], [51.23, 4.4, 'Antwerpen']],
  textilemill: [[52.22, 6.89, 'Enschede'], [52.27, 6.79, 'Hengelo'], [52.36, 6.66, 'Almelo'],
    [52.31, 6.93, 'Oldenzaal'], [52.36, 6.47, 'Nijverdal'], [51.56, 5.08, 'Tilburg'], [52.16, 4.49, 'Leiden'],
    [51.48, 5.66, 'Helmond'], [51.06, 3.72, 'Gent'], [50.77, 6.08, 'Aken'], [51.19, 6.44, 'Gladbach'],
    [51.33, 6.56, 'Krefeld']],
  sheepfarm: [[53.07, 4.8, 'Texel'], [52.2, 5.85, 'Veluwe'], [52.85, 6.5, 'Drenthe'], [51.35, 5.3, 'Kempen'],
    [52.25, 5.2, 'Gooi']],
  peatbog: [[53.1, 6.88, 'Veendam'], [52.99, 6.95, 'Stadskanaal'], [52.72, 6.48, 'Hoogeveen'],
    [52.95, 6.45, 'Smilde'], [51.4, 5.85, 'Peel'], [52.96, 5.92, 'Heerenveen'], [52.21, 4.93, 'Vinkeveen'],
    [52.79, 6.9, 'Emmen']],
  fertiliserworks: [[51.25, 4.38, 'Antwerpen'], [51.91, 4.34, 'Vlaardingen'], [51.08, 3.73, 'Gent']],
};
// The Dutch names of Belgian and German towns, as on new games' map (towns with no Dutch name of their own, such as
// Düsseldorf or Essen, keep theirs; games saved before keep the names their stations were built with)
const DUTCH = { Brussels: 'Brussel', Ghent: 'Gent', Antwerp: 'Antwerpen', Cologne: 'Keulen', Aachen: 'Aken', Kleve: 'Kleef', Emmerich: 'Emmerik', Jülich: 'Gulik' };
const filterSites = sites => Object.fromEntries(Object.entries(sites).map(([t, l]) => [t, l.filter(([lat, lon]) => onSnug([lat, lon]))]));

// New games (since December 2026): just the Netherlands (see NL_SNUG_BBOX); towns and industry beyond its edges left
// out (they would be pushed onto the edge), and fewer farms on the smaller map.
const inside = b => ([lat, lon]) => lat > b.south && lat < b.north && lon > b.west && lon < b.east;
const onSnug = inside(NL_SNUG_BBOX);
export const NL_SNUG = {
  ...NL, bbox: NL_SNUG_BBOX, land: [frameRing(NL_SNUG_BBOX)],
  cities: NL_CITIES.filter(([, lat, lon]) => onSnug([lat, lon])).map(([name, ...rest]) => [DUTCH[name] ?? name, ...rest]), coal: COALFIELDS.filter(onSnug), iron: IRONWORKS.filter(onSnug),
  farms: 32, sites: filterSites(NL_SITES), scatter: { grainfarm: { n: 6, on: [T.CLEAR] }, dairy: { n: 10, on: [T.CLEAR] }, sheepfarm: { n: 4, on: [T.CLEAR, T.WOODS] } },
  // the Sloe kept open as far as the Western Scheldt: on this map's squares its mouth would be joined by a corner
  straits: [[[51.545, 3.71], [51.42, 3.73]], ...STRAITS.slice(1)],
};

// The Netherlands; `vary` (a seed for the game) shifts town sizes and industries a little: see real.js. `snug`: the
// smaller map of new games.
export const generateNL = ({ vary, islets, straits, snug, chains } = {}) => generateReal(snug ? NL_SNUG : NL, { vary, islets, straits, chains });
