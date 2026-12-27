// Writes the files stayodds.com/flight/ shares with the app, from the app's own code and airport list:
//   assets/flight/core.js        the route line and map window (lib/flightPath.ts, lib/flightLengths.ts)
//   assets/flight/dot-map.png    the dotted world
//   assets/flight/airports/L.json   {"LHR":[lat,lng,"London Heathrow","GB","Europe/London","London"]} by first letter
// Run: node --experimental-strip-types scripts/make-web-flight.mjs [website folder]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { stripTypeScriptTypes } from 'node:module';

const web = process.argv[2] || path.join(os.homedir(), 'tmp/uncharted-itinerary-live');
const out = path.join(web, 'assets/flight');
fs.mkdirSync(path.join(out, 'airports'), { recursive: true });

const plain = (f) => stripTypeScriptTypes(fs.readFileSync(f, 'utf8')).replace(/^import .*$/gm, '').replace(/^export /gm, '');
fs.writeFileSync(
  path.join(out, 'core.js'),
  `/* Made by stayscore-app/scripts/make-web-flight.mjs from the app's own route code. Do not edit by hand. */\n(function(){\n${plain('lib/flightPath.ts')}\n${plain('lib/flightLengths.ts')}\nwindow.SOFlight={flightRoute,alongRoute,distKm,routeWindow,smoothFlightPath,flightLine,flownParts};\n})();\n`,
);
const planes = fs.readFileSync('lib/aircraft.ts', 'utf8');
const aircraft = stripTypeScriptTypes(planes.slice(planes.indexOf('const CODES'), planes.indexOf('export function aircraftMaker'))).replace(/^export /gm, '');
// what the plane is over, only loaded while a plane is really heard
fs.writeFileSync(
  path.join(out, 'over.js'),
  `/* Made by stayscore-app/scripts/make-web-flight.mjs from the app's own code. Country outlines: Natural Earth (public domain). Do not edit by hand. */\n(function(){\n${plain('lib/countryShapes.ts')}\n${plain('lib/countryAt.ts')}\n${plain('lib/planeOver.ts')}\n${aircraft}\nwindow.SOOver={aircraftName,placeName,planeOver,countriesUnder,windOnNose,compassWords};\n})();\n`
);
// the same for the server, which puts the place in the flight card's pushes (messaging Wi-Fi, Oliver 27 Dec 2026)
fs.writeFileSync(
  path.join(web, 'supabase/functions/_shared/over.ts'),
  `// Made by stayscore-app/scripts/make-web-flight.mjs from the app's own code. Country outlines: Natural Earth (public domain). Do not edit by hand.\n// @ts-nocheck\n${plain('lib/countryShapes.ts')}\n${plain('lib/countryAt.ts')}\n${plain('lib/planeOver.ts')}\nexport { placeName, planeOver, windOnNose };\n`,
);
fs.copyFileSync('assets/flights/dot-map.png', path.join(out, 'dot-map.png'));

const { WORLD_AIRPORTS, WORLD_TZ } = await import(path.resolve('lib/airportsWorld.ts'));
const { MORE_AIRPORTS } = await import(path.resolve('lib/airportsMore.ts'));
const all = {};
for (const line of WORLD_AIRPORTS.split('\n')) {
  const [c, la, ln, name, iso, tz] = line.split('|');
  if (c && tz) all[c] = [Number(la), Number(ln), name, iso, WORLD_TZ[Number(tz)]];
}
// the app's hand-written names win ("London Heathrow", not "London Heathrow Airport")
const src = fs.readFileSync('lib/airports.ts', 'utf8');
const hand = { ...MORE_AIRPORTS };
for (const m of src.matchAll(/^\s+([A-Z]{3}): \[(-?[\d.]+), (-?[\d.]+), (?:'((?:[^'\\]|\\.)*)'|"([^"]*)")\]/gm)) hand[m[1]] = [Number(m[2]), Number(m[3]), (m[4] ?? m[5]).replace(/\\'/g, "'")];
for (const [c, v] of Object.entries(hand)) if (all[c]) all[c] = [v[0], v[1], v[2] || all[c][2], all[c][3], all[c][4]];
// the short town name ("London", "Bangkok"), as on the flight board
const multi = [...(/const MULTI = \[([\s\S]*?)\]/.exec(fs.readFileSync('lib/legSlots.ts', 'utf8'))?.[1] ?? '').matchAll(/'([^']+)'|"([^"]+)"/g)].map((m) => m[1] ?? m[2]);
if (!multi.length) throw new Error('MULTI not found in lib/legSlots.ts');
for (const v of Object.values(all)) {
  const hit = multi.find((c) => v[2].toLowerCase().startsWith(c.toLowerCase()));
  v.push(hit ? v[2].slice(0, hit.length) : v[2].split(/\s+/)[0]);
}
// airline logos, the same files the app shows
fs.cpSync('assets/airline-logos', path.join(out, 'airlines'), { recursive: true, filter: (f) => fs.statSync(f).isDirectory() || f.endsWith('.png') });
// the destination photos bundled in the app, by country, with their credits (the other countries use
// assets/country-photos on the website)
const COUNTRY_KEYS = JSON.parse(/const BUNDLED[^=]*= (\{.*?\});/s.exec(fs.readFileSync('lib/countryPhotos.ts', 'utf8'))[1].replace(/,\s*\}$/, '}'));
const credits = JSON.parse(fs.readFileSync('lib/regionalPhotoCredits.json', 'utf8'));
fs.mkdirSync(path.join(out, 'places'), { recursive: true });
const places = {};
for (const [iso, key] of Object.entries(COUNTRY_KEYS)) {
  const f = `assets/images/regions/${key}.webp`;
  if (!fs.existsSync(f)) continue;
  fs.copyFileSync(f, path.join(out, 'places', `${iso}.webp`));
  places[iso] = credits[key] ? { author: credits[key].author, licence: credits[key].licence, page: credits[key].page } : {};
}
fs.writeFileSync(path.join(out, 'places.json'), JSON.stringify(places));
const by = {};
for (const c of Object.keys(all).sort()) (by[c[0]] ??= {})[c] = all[c];
for (const [l, m] of Object.entries(by)) fs.writeFileSync(path.join(out, 'airports', `${l}.json`), JSON.stringify(m));
console.log(Object.keys(all).length, 'airports', 'LHR', all.LHR, 'BKK', all.BKK, 'DPS', all.DPS);
