// Suggested company names for the title screen: random, in the manner of the early railway companies of
// each country and in its language (places joined by "&", a "Great" this or a "Central" that), never a real company on
// purpose. Europe has no language of its own: there they are in the one spoken (`eu`, `eu-nl`).
import { spoken } from './lang/index.js';

const NAMES = {
  gb: {
    places: ['Albion', 'Avon', 'Bristol', 'Carlisle', 'Cheshire', 'Clyde', 'Cornwall', 'Derby', 'Dover', 'Durham', 'Exeter', 'Forth', 'Hull',
      'Kendal', 'Kent', 'Lancaster', 'Leeds', 'Lincoln', 'Mersey', 'Norfolk', 'Oxford', 'Severn', 'Solent', 'Stafford', 'Tees', 'Thames',
      'Trent', 'Tyne', 'Wessex', 'Whitby', 'York'],
    regions: ['Midland', 'Northern', 'Western', 'Eastern', 'Southern', 'Pennine', 'Border'],
    compass: ['Northern', 'Western', 'Eastern', 'Southern', 'Midland'],
    suffix: ['Railway', 'Railway', 'Junction Railway', 'Union Railway', 'Direct Railway'],
    patterns: ['{p} & {q} {s}', '{p} & {q} {s}', 'Great {c} Railway', '{p} & {r} Railway', '{p} {r} Railway', '{c} Counties Railway'],
  },
  us: {
    places: ['Albany', 'Allegheny', 'Atlantic', 'Berkshire', 'Brandywine', 'Catskill', 'Champlain', 'Chesapeake', 'Delaware', 'Erie',
      'Genesee', 'Hudson', 'Lackawanna', 'Lehigh', 'Mohawk', 'Monongahela', 'Ohio', 'Ontario', 'Potomac', 'Raritan', 'Saratoga',
      'Schuylkill', 'Susquehanna', 'Shenandoah', 'Wabash', 'Western'],
    regions: ['Central', 'Northern', 'Southern', 'Valley', 'Western', 'Union', 'Mountain', 'Tidewater', 'Lake Shore'],
    compass: ['Northern', 'Southern', 'Western', 'Eastern', 'Central'],
    suffix: ['Rail Road', 'Railroad', 'Railroad'],
    patterns: ['{p} & {q} {s}', '{p} & {q} {s}', '{p} {r} {s}', '{p} {r} {s}', 'Great {c} {s}', '{p} Valley {s}'],
  },
  eu: {
    places: ['Rhine', 'Danube', 'Elbe', 'Oder', 'Vistula', 'Baltic', 'Adriatic', 'Alpine', 'Orient', 'Lombard', 'Bavarian', 'Saxon', 'Silesian',
      'Flanders', 'Normandy', 'Burgundy', 'Provence', 'Iberian', 'Castile', 'Piedmont', 'Tyrol', 'Bohemian', 'Moravian', 'Galician', 'Pomeranian',
      'Hanseatic', 'Nordic', 'Carpathian', 'Dalmatian', 'Thracian', 'Lusitanian'],
    regions: ['Northern', 'Southern', 'Western', 'Eastern', 'Central', 'Imperial', 'Royal', 'Continental', 'International'],
    compass: ['Northern', 'Southern', 'Western', 'Eastern', 'Central', 'Continental'],
    suffix: ['Railway', 'Railway', 'Railways', 'Railway Company'],
    patterns: ['{p} & {q} {s}', '{p} & {q} {s}', '{r} {p} {s}', 'Great {c} {s}', '{p} {r} {s}', 'Trans-{p} {s}'],
  },
  'eu-nl': {
    places: ['Rijn', 'Donau', 'Elbe', 'Oder', 'Weichsel', 'Adria', 'Alpen', 'Oriënt', 'Lombardije', 'Beieren', 'Saksen', 'Silezië', 'Vlaanderen',
      'Normandië', 'Bourgondië', 'Provence', 'Iberië', 'Castilië', 'Piëmont', 'Tirol', 'Bohemen', 'Moravië', 'Galicië', 'Pommeren', 'Dalmatië', 'Thracië'],
    regions: ['Rijnsche', 'Baltische', 'Adriatische', 'Lombardische', 'Beiersche', 'Saksische', 'Silezische', 'Vlaamsche', 'Normandische',
      'Bourgondische', 'Iberische', 'Tiroolsche', 'Boheemsche', 'Moravische', 'Noordsche', 'Dalmatische', 'Hanzeatische'],
    compass: ['Noordelijke', 'Zuidelijke', 'Westelijke', 'Oostelijke', 'Centrale', 'Continentale', 'Keizerlijke', 'Koninklijke'],
    suffix: ['Spoorweg', 'Spoorweg', 'Spoorwegen', 'Spoorweg-Maatschappij'],
    patterns: ['{p} & {q} {s}', '{p}-{q} {s}', '{c} {r} {s}', '{c} {r} {s}', '{r} {s}', 'Trans-{p} {s}'],
  },
  // in the manner of the Dutch companies (Hollandsche IJzeren Spoorweg-Maatschappij, Nederlandsche Rhijnspoorweg)
  nl: {
    places: ['Amstel', 'Maas', 'IJssel', 'Zaan', 'Holland', 'Utrecht', 'Gelderland', 'Zeeland', 'Brabant', 'Friesland', 'Twente', 'Veluwe',
      'Kennemerland', 'Waal', 'Rijnland', 'Delfland', 'Limburg', 'Drenthe', 'Overijssel', 'Groningen', 'Schelde', 'Eemland', 'Vecht'],
    regions: ['Hollandsche', 'Geldersche', 'Brabantsche', 'Zeeuwsche', 'Friesche', 'Utrechtsche', 'Limburgsche', 'Overijsselsche',
      'Twentsche', 'Rijnlandsche', 'Noord-Hollandsche', 'Zuid-Hollandsche', 'Groningsche', 'Nederlandsche'],
    compass: ['Noordelijke', 'Zuidelijke', 'Oostelijke', 'Westelijke', 'Centrale'],
    suffix: ['Spoorweg', 'Spoorweg-Maatschappij', 'IJzeren Spoorweg'],
    patterns: ['{p} & {q} {s}', '{p}-{q} {s}', '{r} {s}', '{r} {s}', '{c} {s}', '{r} {p} {s}'],
  },
};

export function suggestCompany(map, rand = Math.random) {
  const names = NAMES[`${map}-${spoken().tag}`] ?? NAMES[map] ?? NAMES.us;
  const pick = list => list[Math.floor(rand() * list.length)];
  for (;;) {
    const place = pick(names.places), other = pick(names.places), region = pick(names.regions);
    const name = pick(names.patterns).replace('{p}', place).replace('{q}', other).replace('{r}', region).replace('{c}', pick(names.compass)).replace('{s}', pick(names.suffix));
    if (place !== other && place !== region && name.length <= 40 && !/\b(\w+) \1\b/.test(name)) return name; // no "Western Western"
  }
}
