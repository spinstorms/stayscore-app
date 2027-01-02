import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './helpers/appModules.mjs';

const g = await load('placeGuide'), routes = await load('airlineRoutes'), airports = await load('airports');

test('every place a big airline flies to has its language and its money', () => {
  const missing = new Set<string>();
  for (const a of routes.AIRLINES) for (const code of routes.placesOf(a)) {
    const iso = airports.airportCountry(code);
    if (!iso) continue;
    const f = g.placeFacts(iso);
    if (!f || !f.languages.length || !f.money.length) missing.add(`${code} ${iso}`);
  }
  assert.deepEqual([...missing], []);
});

test('Santiago: Spanish, Chilean pesos, on the right', () => {
  const p = g.placeAt('SCL'), f = g.placeFacts(p.iso);
  assert.equal(p.town, 'Santiago'); assert.equal(p.country, 'Chile');
  assert.deepEqual(f, { languages: ['Spanish'], hello: 'Hola', money: ['Chilean Peso'], coin: 'CLP', left: false });
});

test('a year of days becomes twelve months, and a year with a hole in it is not shown', () => {
  const time: string[] = [], h: number[] = [], l: number[] = [], r: number[] = [];
  for (const y of [2023, 2024, 2025]) for (let d = new Date(Date.UTC(y, 0, 1)); d.getUTCFullYear() === y; d = new Date(d.getTime() + 86400000)) { const m = d.getUTCMonth(); time.push(d.toISOString().slice(0, 10)); h.push(m < 6 ? 25 : 10); l.push(5); r.push(1); }
  const y = g.monthsOf({ time, temperature_2m_max: h, temperature_2m_min: l, precipitation_sum: r });
  assert.equal(y.high[0], 25); assert.equal(y.high[11], 10); assert.equal(y.rain[0], 31);
  assert.deepEqual(g.pleasantMonths(y), [0, 1, 2, 3, 4, 5]);
  assert.equal(g.monthsOf({ time: time.slice(0, 200), temperature_2m_max: h, temperature_2m_min: l }), null);
});

test('every airline page has a colour white words can be read on', async () => {
  const { airlineColour } = await load('airlineBrand');
  const lum = (x: string) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const a of routes.AIRLINES) assert.ok(1.05 / (lum(airlineColour(a.code)) + 0.05) >= 4.5, a.code);
});
