// Europe in 1900 at about 12 km a square: from Ireland and Lisbon to Moscow, from Sicily and the
// Peloponnese to Trondheim. Coastline, natural lakes and rivers: Natural Earth 1:10m (public domain),
// cut out by scripts/extract-real.mjs. Mountains, cities of 1900, coalfields and ironworks from real
// coordinates; see real.js for how the map is built.
import GEO from './eu-geo.json' with { type: 'json' };
import { generateReal, mapFrame } from './real.js';
import { T } from '../world.js';
import { EU_BBOX } from './eu-bbox.js';

const FRAME = { bbox: EU_BBOX, km: 12, midLat: 50 };
const { w: EU_W, h: EU_H, latLonToTile } = mapFrame(FRAME);
export { EU_W, EU_H, latLonToTile };

// [lat, lon] lines; width in km; height in elevation units (hills > 0.44, mountains > 0.6).
const RANGES = [
  { name: 'Alps', line: [[44.1, 7.0], [45.0, 6.9], [45.9, 7.2], [46.4, 8.2], [46.6, 9.6], [46.9, 10.9], [47.1, 12.2], [47.2, 13.6], [47.5, 15.0]], w: 55, h: 0.58 },
  { name: 'Pyrenees', line: [[43.0, -1.5], [42.7, 0.5], [42.5, 2.0], [42.4, 3.0]], w: 30, h: 0.55 },
  { name: 'Cantabrian Mountains', line: [[43.0, -6.8], [43.1, -5.0], [43.0, -3.5]], w: 30, h: 0.42 },
  { name: 'Sistema Central', line: [[40.3, -7.5], [40.3, -5.5], [40.8, -3.7]], w: 28, h: 0.38 },
  { name: 'Betic Cordillera', line: [[36.8, -5.0], [37.1, -3.2], [37.8, -2.0]], w: 32, h: 0.42 },
  { name: 'Meseta', line: [[40.5, -5.0], [41.0, -2.5], [39.0, -3.0]], w: 140, h: 0.16 },
  { name: 'Massif Central', line: [[45.6, 2.7], [44.8, 3.4]], w: 60, h: 0.34 },
  { name: 'Jura', line: [[46.6, 6.2], [47.3, 7.3]], w: 20, h: 0.3 },
  { name: 'Vosges & Black Forest', line: [[48.1, 7.0], [48.3, 8.2]], w: 30, h: 0.32 },
  { name: 'Apennines', line: [[44.2, 9.8], [43.8, 11.5], [43.0, 12.8], [42.0, 13.6], [41.0, 15.0], [40.0, 16.0], [39.0, 16.3], [38.2, 15.9]], w: 38, h: 0.44 },
  { name: 'Sicilian mountains', line: [[37.9, 14.0], [37.75, 15.0]], w: 30, h: 0.38 },
  { name: 'Dinaric Alps', line: [[45.6, 14.5], [44.5, 16.0], [43.3, 17.8], [42.5, 19.5], [41.5, 20.5]], w: 55, h: 0.44 },
  { name: 'Pindus', line: [[40.5, 21.0], [39.5, 21.5], [38.5, 22.0]], w: 45, h: 0.44 },
  { name: 'Balkan Mountains', line: [[43.5, 22.5], [42.8, 24.5], [42.7, 26.5]], w: 30, h: 0.4 },
  { name: 'Rhodopes', line: [[41.7, 24.0], [42.0, 23.4]], w: 40, h: 0.4 },
  { name: 'Carpathians', line: [[49.4, 19.5], [49.2, 21.5], [48.5, 23.5], [47.7, 25.0], [46.5, 25.8], [45.6, 25.5], [45.4, 23.5], [45.2, 22.0]], w: 45, h: 0.44 },
  { name: 'Tatras', line: [[49.2, 20.0]], w: 22, h: 0.4 },
  { name: 'Ore Mountains & Sudetes', line: [[50.4, 12.6], [50.8, 15.5], [50.2, 17.0]], w: 26, h: 0.3 },
  { name: 'Bohemian Forest', line: [[49.3, 12.8], [48.8, 13.9]], w: 26, h: 0.3 },
  { name: 'Harz', line: [[51.75, 10.6]], w: 22, h: 0.3 },
  { name: 'Rhenish Massif', line: [[50.3, 6.5], [50.6, 8.0]], w: 40, h: 0.24 },
  { name: 'Scandinavian Mountains', line: [[59.0, 7.0], [60.5, 7.5], [61.8, 8.5], [62.6, 10.0], [63.5, 12.0], [64.0, 13.0]], w: 80, h: 0.58 },
  { name: 'Scottish Highlands', line: [[56.6, -5.2], [57.0, -4.2], [57.3, -3.5]], w: 55, h: 0.42 },
  { name: 'Welsh mountains', line: [[53.0, -3.9], [52.3, -3.7]], w: 30, h: 0.32 },
  { name: 'Pennines', line: [[55.0, -2.4], [53.7, -2.0]], w: 25, h: 0.3 },
  { name: 'Crimean Mountains', line: [[44.6, 34.2]], w: 18, h: 0.3 },
];

// Cities of 1900: name, lat, lon, size (1 under 100,000; 2 to 400,000; 3 over).
export const EU_CITIES = [
  ['London', 51.51, -0.13, 3], ['Paris', 48.86, 2.35, 3], ['Berlin', 52.52, 13.4, 3], ['Vienna', 48.21, 16.37, 3], ['St. Petersburg', 59.94, 30.31, 3],
  ['Moscow', 55.76, 37.62, 3], ['Constantinople', 41.01, 28.97, 3], ['Glasgow', 55.86, -4.25, 3], ['Liverpool', 53.41, -2.98, 3], ['Manchester', 53.48, -2.24, 3],
  ['Birmingham', 52.49, -1.89, 3], ['Hamburg', 53.55, 9.99, 3], ['Budapest', 47.5, 19.04, 3], ['Warsaw', 52.23, 21.01, 3], ['Brussels', 50.85, 4.35, 3],
  ['Naples', 40.85, 14.27, 3], ['Madrid', 40.42, -3.7, 3], ['Barcelona', 41.39, 2.17, 3], ['Amsterdam', 52.37, 4.9, 3], ['Milan', 45.46, 9.19, 3],
  ['Munich', 48.14, 11.58, 3], ['Lyon', 45.76, 4.84, 3], ['Marseille', 43.3, 5.37, 3], ['Leipzig', 51.34, 12.37, 3], ['Breslau', 51.11, 17.03, 3],
  ['Dresden', 51.05, 13.74, 3], ['Rome', 41.9, 12.5, 3], ['Leeds', 53.8, -1.55, 3], ['Copenhagen', 55.68, 12.57, 3], ['Odessa', 46.48, 30.72, 3],
  ['Sheffield', 53.38, -1.47, 2], ['Prague', 50.08, 14.43, 2], ['Lisbon', 38.72, -9.14, 2], ['Dublin', 53.35, -6.26, 2], ['Edinburgh', 55.95, -3.19, 2],
  ['Turin', 45.07, 7.69, 2], ['Palermo', 38.12, 13.36, 2], ['Kiev', 50.45, 30.52, 2], ['Riga', 56.95, 24.11, 2], ['Stockholm', 59.33, 18.07, 2],
  ['Lodz', 51.76, 19.46, 2], ['Cologne', 50.94, 6.96, 2], ['Frankfurt', 50.11, 8.68, 2], ['Belfast', 54.6, -5.93, 2], ['Antwerp', 51.22, 4.4, 2],
  ['Rotterdam', 51.92, 4.48, 2], ['Bristol', 51.45, -2.59, 2], ['Newcastle', 54.97, -1.61, 2], ['Bordeaux', 44.84, -0.58, 2], ['Lille', 50.63, 3.06, 2],
  ['Genoa', 44.41, 8.93, 2], ['Florence', 43.77, 11.26, 2], ['Venice', 45.44, 12.33, 2], ['Trieste', 45.65, 13.78, 2], ['Bucharest', 44.43, 26.1, 2],
  ['Kharkov', 49.99, 36.23, 2], ['Lemberg', 49.84, 24.03, 2], ['Athens', 37.98, 23.73, 2], ['Christiania', 59.91, 10.75, 2], ['Gothenburg', 57.71, 11.97, 2],
  ['Seville', 37.39, -5.98, 2], ['Valencia', 39.47, -0.38, 2], ['Porto', 41.15, -8.61, 2], ['Zurich', 47.38, 8.54, 2], ['Hanover', 52.37, 9.73, 2],
  ['Nuremberg', 49.45, 11.08, 2], ['Stuttgart', 48.78, 9.18, 2], ['Königsberg', 54.71, 20.51, 2], ['Stettin', 53.43, 14.55, 2], ['Danzig', 54.35, 18.65, 2],
  ['Chemnitz', 50.83, 12.92, 2], ['Magdeburg', 52.13, 11.63, 2], ['Essen', 51.46, 7.01, 2], ['Düsseldorf', 51.23, 6.78, 2], ['Bremen', 53.08, 8.8, 2],
  ['Strasbourg', 48.57, 7.75, 2], ['Nantes', 47.22, -1.55, 2], ['Toulouse', 43.6, 1.44, 2], ['Le Havre', 49.49, 0.11, 2], ['Saint-Étienne', 45.44, 4.39, 2],
  ['Bologna', 44.49, 11.34, 2], ['Catania', 37.5, 15.09, 2], ['Graz', 47.07, 15.44, 2], ['Brünn', 49.2, 16.61, 2], ['Vilna', 54.69, 25.28, 2],
  ['Tula', 54.19, 37.62, 2], ['Ekaterinoslav', 48.46, 35.04, 2], ['Kishinev', 47.01, 28.86, 2], ['Málaga', 36.72, -4.42, 2], ['Nottingham', 52.95, -1.15, 2],
  ['Hull', 53.74, -0.33, 2], ['Cardiff', 51.48, -3.18, 2], ['Plymouth', 50.38, -4.14, 2], ['Aberdeen', 57.15, -2.09, 2], ['Dortmund', 51.51, 7.47, 2],
  ['Krakow', 50.06, 19.94, 1], ['Bratislava', 48.15, 17.11, 1], ['Sofia', 42.7, 23.32, 1], ['Belgrade', 44.79, 20.45, 1], ['Helsingfors', 60.17, 24.94, 1],
  ['Geneva', 46.2, 6.14, 1], ['Bilbao', 43.26, -2.93, 1], ['Zaragoza', 41.65, -0.89, 1], ['Valladolid', 41.65, -4.72, 1], ['La Coruña', 43.36, -8.41, 1],
  ['Cádiz', 36.53, -6.29, 1], ['Cartagena', 37.6, -0.99, 1], ['Rouen', 49.44, 1.1, 1], ['Nice', 43.7, 7.27, 1], ['Brest', 48.39, -4.49, 1],
  ['Tours', 47.39, 0.69, 1], ['Dijon', 47.32, 5.04, 1], ['Nancy', 48.69, 6.18, 1], ['Montpellier', 43.61, 3.88, 1], ['Limoges', 45.83, 1.26, 1],
  ['Clermont-Ferrand', 45.78, 3.08, 1], ['Bari', 41.12, 16.87, 1], ['Ancona', 43.62, 13.52, 1], ['Taranto', 40.46, 17.25, 1], ['Cagliari', 39.22, 9.11, 1],
  ['Innsbruck', 47.27, 11.39, 1], ['Salzburg', 47.81, 13.05, 1], ['Linz', 48.31, 14.29, 1], ['Basel', 47.56, 7.59, 1], ['Bern', 46.95, 7.45, 1],
  ['Kassel', 51.31, 9.48, 1], ['Halle', 51.48, 11.97, 1], ['Erfurt', 50.98, 11.03, 1], ['Kiel', 54.32, 10.14, 1], ['Lübeck', 53.87, 10.69, 1],
  ['Posen', 52.41, 16.93, 1], ['Bromberg', 53.12, 18.0, 1], ['Aarhus', 56.15, 10.2, 1], ['Malmö', 55.6, 13.0, 1], ['Bergen', 60.39, 5.32, 1],
  ['Trondheim', 63.43, 10.4, 1], ['Uppsala', 59.86, 17.64, 1], ['Åbo', 60.45, 22.27, 1], ['Reval', 59.44, 24.75, 1], ['Dorpat', 58.38, 26.72, 1],
  ['Kovno', 54.9, 23.9, 1], ['Minsk', 53.9, 27.56, 1], ['Smolensk', 54.78, 32.05, 1], ['Vitebsk', 55.19, 30.2, 1], ['Mogilev', 53.9, 30.33, 1],
  ['Brest-Litovsk', 52.1, 23.7, 1], ['Lublin', 51.25, 22.57, 1], ['Zhitomir', 50.25, 28.66, 1], ['Poltava', 49.59, 34.55, 1], ['Kursk', 51.73, 36.19, 1],
  ['Orel', 52.97, 36.07, 1], ['Kaluga', 54.51, 36.26, 1], ['Tver', 56.86, 35.9, 1], ['Novgorod', 58.52, 31.27, 1], ['Pskov', 57.82, 28.33, 1],
  ['Kherson', 46.64, 32.62, 1], ['Nikolaev', 46.97, 32.0, 1], ['Sevastopol', 44.62, 33.53, 1], ['Taganrog', 47.21, 38.94, 1], ['Iași', 47.16, 27.59, 1],
  ['Czernowitz', 48.29, 25.94, 1], ['Kolozsvár', 46.77, 23.6, 1], ['Temesvár', 45.75, 21.23, 1], ['Szeged', 46.25, 20.15, 1], ['Debrecen', 47.53, 21.63, 1],
  ['Zagreb', 45.81, 15.98, 1], ['Sarajevo', 43.86, 18.41, 1], ['Salonica', 40.64, 22.94, 1], ['Varna', 43.21, 27.91, 1], ['Adrianople', 41.68, 26.56, 1],
  ['Patras', 38.25, 21.73, 1], ['Cork', 51.9, -8.47, 1], ['Limerick', 52.66, -8.63, 1], ['Inverness', 57.48, -4.22, 1], ['Norwich', 52.63, 1.3, 1],
  ['Southampton', 50.9, -1.4, 1], ['Dover', 51.13, 1.31, 1], ['Calais', 50.95, 1.86, 1], ['Ostend', 51.23, 2.92, 1], ['Liège', 50.63, 5.57, 1],
  ['Luxembourg', 49.61, 6.13, 1], ['Metz', 49.12, 6.18, 1], ['Groningen', 53.22, 6.57, 1], ['Utrecht', 52.09, 5.12, 1], ['Granada', 37.18, -3.6, 1],
  ['Córdoba', 37.89, -4.78, 1], ['Badajoz', 38.88, -6.97, 1], ['Salamanca', 40.97, -5.66, 1], ['Burgos', 42.34, -3.7, 1], ['Perpignan', 42.7, 2.9, 1],
];

// Coalfields of 1900: Britain's, northern France and Belgium, Aachen, the Ruhr, the Saar, Saxony,
// Bohemia, Silesia, Ostrava, Pécs, Asturias, Puertollano, Pernik, the Moscow basin and the Donbas.
const COALFIELDS = [
  [51.75, -3.4], [51.65, -3.8], [53.6, -1.5], [54.8, -1.6], [55.85, -4.0], [53.55, -2.6], [52.6, -2.0], [53.1, -1.3], [50.42, 2.83], [50.37, 3.5],
  [50.41, 4.44], [50.45, 3.95], [50.63, 5.57], [50.8, 6.1], [50.9, 5.9], [51.5, 7.2], [51.45, 7.5], [51.55, 6.9], [49.3, 7.0], [50.72, 12.5],
  [50.15, 14.1], [50.5, 13.65], [50.77, 16.28], [50.3, 18.9], [50.25, 19.2], [49.83, 18.28], [46.07, 18.23], [45.43, 4.39], [43.3, -5.7],
  [38.69, -4.1], [42.6, 23.03], [54.0, 37.5], [48.0, 37.8], [48.3, 38.0], [48.6, 38.3],
];
const IRONWORKS = [
  [53.38, -1.47], [54.57, -1.23], [55.79, -3.99], [51.75, -3.37], [54.11, -3.23], [52.58, -2.1], [51.45, 7.0], [51.51, 7.47], [51.43, 6.76],
  [49.25, 6.85], [49.52, 5.76], [49.33, 6.06], [46.8, 4.43], [50.6, 5.5], [50.41, 4.44], [50.3, 18.95], [49.82, 18.28], [50.15, 14.1],
  [48.0, 37.8], [48.46, 35.04], [47.91, 33.39], [43.26, -2.93], [42.56, 12.64], [59.9, 15.0], [47.38, 15.07], [59.87, 30.26], [54.2, 37.6],
  [48.1, 20.7], [45.3, 21.9], [48.72, 37.55], [50.5, 8.0],
];

const LAKES = { rings: GEO.lakes.map(l => l.ring) };
const RIVERS = GEO.rivers.map(r => ({ name: r.name, line: r.line.map(([lon, lat]) => [lat, lon]) }));

// The rest of Europe's economy around 1900 (games since December 2026; see economy.js): the vineyards of Bordeaux,
// Champagne, Burgundy, the Rhine and the Douro for their wineries; hops from Saaz, the Hallertau and Poperinge for
// Pilsen, Munich, Dortmund and Burton; the wool of the Meseta, the Massif Central and the Balkans for the mills of
// Lille, Verviers, Brno and Łódź; steel for the works of the Ruhr, Liège, Le Creusot, Milan and Vienna; Stassfurt's
// salts for the chemical works of Ludwigshafen, Leverkusen and Solvay, and chemicals and Chilean nitrate (landed at
// Hamburg, Antwerp and Rotterdam) for fertiliser.
const SITES = {
  factory: [[48.9, 2.35, 'Paris'], [51.45, 7.0, 'Essen'], [50.63, 5.57, 'Liège'], [52.52, 13.4, 'Berlin'],
    [48.2, 16.37, 'Vienna'], [45.47, 9.18, 'Milan'], [46.8, 4.42, 'Le Creusot'], [50.41, 4.44, 'Charleroi'],
    [45.07, 7.69, 'Turin'], [52.48, -1.89, 'Birmingham'], [53.47, -2.25, 'Manchester'], [55.86, -4.25, 'Glasgow'],
    [59.93, 30.32, 'St Petersburg'], [52.23, 21.01, 'Warsaw'], [41.38, 2.17, 'Barcelona'], [49.74, 13.37, 'Pilsen'],
    [47.5, 19.05, 'Budapest'], [50.83, 12.92, 'Chemnitz']],
  vineyard: [[44.9, -0.3, 'Médoc'], [47.02, 4.84, 'Côte d’Or'], [49.04, 3.96, 'Champagne'],
    [49.98, 7.93, 'Rheingau'], [49.92, 7.05, 'Mosel'], [47.3, 0.7, 'Touraine'], [44.95, 4.85, 'Hermitage'],
    [48.1, 7.3, 'Alsace'], [48.12, 21.4, 'Tokaj'], [42.5, -2.6, 'Rioja'], [41.15, -7.8, 'Douro'],
    [43.47, 11.25, 'Chianti'], [44.7, 8.0, 'Barolo'], [43.4, 3.2, 'Languedoc'], [36.7, -6.1, 'Jerez'],
    [44.5, 34.2, 'Massandra'], [47.0, 28.8, 'Cricova'], [45.45, 11.0, 'Valpolicella'], [48.37, 15.42, 'Wachau']],
  winery: [[44.84, -0.58, 'Bordeaux'], [49.26, 4.03, 'Reims'], [47.03, 4.84, 'Beaune'], [50.0, 8.27, 'Mainz'],
    [41.14, -8.61, 'Porto'], [36.69, -6.14, 'Jerez'], [43.77, 11.25, 'Florence'], [44.9, 8.21, 'Asti'],
    [42.47, -2.45, 'Logroño'], [43.61, 3.88, 'Montpellier'], [48.12, 21.41, 'Tokaj']],
  hopgarden: [[50.33, 13.55, 'Saaz'], [48.6, 11.8, 'Hallertau'], [49.17, 10.93, 'Spalt'], [50.86, 2.73, 'Poperinge'],
    [48.7, 7.6, 'Hagenau'], [51.22, 0.45, 'Kent'], [46.35, 15.1, 'Žalec'], [47.67, 9.59, 'Tettnang']],
  brewery: [[49.75, 13.38, 'Pilsen'], [48.14, 11.58, 'Munich'], [51.51, 7.47, 'Dortmund'],
    [48.14, 16.47, 'Schwechat'], [48.97, 14.47, 'Budweis'], [50.85, 4.35, 'Brussels'], [55.67, 12.53, 'Copenhagen'],
    [51.5, -0.08, 'London'], [52.8, -1.63, 'Burton'], [53.34, -6.29, 'Dublin'], [52.36, 4.89, 'Amsterdam'],
    [48.58, 7.75, 'Strasbourg'], [52.52, 13.38, 'Berlin']],
  sheepfarm: [[40.5, -4.5, 'Segovia'], [41.5, -5.5, 'Zamora'], [39.5, -3.0, 'La Mancha'], [55.4, -3.2, 'Ettrick'],
    [52.5, -3.6, 'Radnor'], [45.3, 2.8, 'Cantal'], [42.3, 13.5, 'Abruzzo'], [40.1, 9.0, 'Sardinia'],
    [42.5, 23.5, 'Rhodope'], [46.5, 24.0, 'Transylvania'], [54.2, -2.2, 'Wensleydale']],
  textilemill: [[50.69, 3.18, 'Roubaix'], [50.59, 5.86, 'Verviers'], [51.05, 3.72, 'Ghent'],
    [53.48, -2.24, 'Manchester'], [53.79, -1.75, 'Bradford'], [47.75, 7.34, 'Mulhouse'], [41.39, 2.17, 'Barcelona'],
    [51.76, 19.46, 'Łódź'], [49.2, 16.61, 'Brno'], [50.77, 15.06, 'Reichenberg'], [51.26, 7.15, 'Elberfeld'],
    [50.78, 6.08, 'Aachen'], [45.57, 8.05, 'Biella'], [43.88, 11.1, 'Prato'], [49.25, 4.02, 'Reims'],
    [55.75, 37.62, 'Moscow'], [50.83, 12.92, 'Chemnitz']],
  harbour: [[53.54, 9.97, 'Hamburg'], [51.23, 4.4, 'Antwerp'], [51.91, 4.48, 'Rotterdam'], [53.08, 8.8, 'Bremen'], [51.03, 2.37, 'Dunkirk'],
    [53.41, -3.0, 'Liverpool']],
  saltworks: [[51.86, 11.57, 'Stassfurt'], [47.8, 7.24, 'Wittelsheim'], [49.98, 20.06, 'Wieliczka'], [47.72, 12.88, 'Reichenhall'],
    [48.62, 6.35, 'Dombasle'], [53.26, -2.52, 'Northwich'], [47.68, 13.1, 'Hallein']],
  chemicalworks: [[49.49, 8.43, 'Ludwigshafen'], [51.03, 6.98, 'Leverkusen'], [45.73, 4.82, 'Lyon'], [50.1, 8.54, 'Höchst'],
    [48.63, 6.34, 'Dombasle'], [53.36, -2.73, 'Widnes'], [50.39, 4.46, 'Couillet'], [51.62, 12.32, 'Bitterfeld']],
  fertiliserworks: [[49.48, 8.45, 'Ludwigshafen'], [51.24, 4.41, 'Antwerp'], [53.55, 10.02, 'Hamburg'], [51.48, -0.03, 'London']],
};

export const EU = {
  id: 'eu', seed: 'europe', ...FRAME, land: GEO.land, lakes: LAKES, ranges: RANGES, rivers: RIVERS, riversThroughLakes: true,
  cities: EU_CITIES, coal: COALFIELDS, iron: IRONWORKS, farms: 160,
  // (see separateCoasts in real.js) joined by rail by 1900: Anglesey (the Britannia Bridge, 1850);
  // straits within one coast, open water in 1900: the Bosporus and the Dardanelles
  joined: [[53.27, -4.35]],
  straits: [[[41.23, 29.12], [41.0, 28.98]], [[40.45, 26.7], [40.02, 26.22]]],
  sites: SITES, scatter: { sheepfarm: { n: 15, on: [T.HILLS] } },
};

// Europe; `vary` (a seed for the game) shifts town sizes and industries a little: see real.js.
export const generateEU = ({ vary, islets, straits, chains } = {}) => generateReal(EU, { vary, islets, straits, chains });
