import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateSync } from 'node:zlib';
import type { BookFlight } from '../passportBook';
// @ts-ignore node's test runner needs the .ts extension
import { bookPages, bookYears, buildBook } from '../passportBook.ts';
// @ts-ignore node's test runner needs the .ts extension
import { decodeRings } from '../countryAt.ts';
// @ts-ignore node's test runner needs the .ts extension
import { COUNTRY_SHAPES } from '../countryShapes.ts';
// @ts-ignore node's test runner needs the .ts extension
import { countryPicture, countryWindow, mainRings, placeAt, WHOLE, worldPicture } from '../mapPicture.ts';

const H = 3600000;
const f = (key: string, from: string, fromIso: string, to: string, toIso: string, dep: string, hours: number, miles = 1000): BookFlight => {
  const d = Date.parse(dep);
  return { key, from, to, fromIso, toIso, dep: d, arr: d + hours * H, day: new Date(d + hours * H).toISOString().slice(0, 10), miles, airline: 'BA', flight: key };
};
const flights = [
  f('a', 'LHR', 'GB', 'DOH', 'QA', '2025-03-01T08:00:00Z', 7, 3250),
  f('b', 'DOH', 'QA', 'BKK', 'TH', '2025-03-01T18:00:00Z', 7, 3280),
  f('c', 'BKK', 'TH', 'LHR', 'GB', '2025-03-10T10:00:00Z', 13, 5950),
  f('d', 'LHR', 'GB', 'KEF', 'IS', '2026-02-01T08:00:00Z', 3, 1180),
  f('late', 'LHR', 'GB', 'BKK', 'TH', '2027-01-15T21:00:00Z', 12, 5950),
];
const stays = [
  { hotelId: 'siam', iso: 'TH', from: '2025-03-02', to: '2025-03-05' },
  { hotelId: 'samui', iso: 'TH', from: '2025-03-05', to: '2025-03-10' },
  { hotelId: 'manor', iso: 'GB', from: '2026-05-01', to: '2026-05-03' },
];
const base = { flights, stays, visits: [{ iso: 'TH', from: '2025-03-02', to: '2025-03-10' }, { iso: 'IT', from: '2024-06-01', to: '2024-06-08' }], home: 'GB', now: Date.parse('2026-12-26T00:00:00Z') };

test('a stop on the way is a transit stamp, a flight to come has none, and home only shows for its hotels', () => {
  const b = buildBook({ ...base, mode: 'all', year: 'all' });
  assert.deepEqual(b.countries.map((c: any) => c.iso), ['IS', 'TH', 'QA', 'IT', 'GB']);
  assert.equal(b.countries.find((c: any) => c.iso === 'QA')!.stamps[0].kind, 'transit');
  assert.equal(b.countries.find((c: any) => c.iso === 'TH')!.stamps.length, 1); // the photo trip is the same visit
  assert.equal(b.flights, 4);
  assert.equal(b.nights, 10);
  assert.equal(b.longest?.key, 'c');
});
test('one year, hotels only and flights only', () => {
  const y = buildBook({ ...base, mode: 'all', year: 2025 });
  assert.deepEqual(y.countries.map((c: any) => c.iso), ['QA', 'TH']);
  const h = buildBook({ ...base, mode: 'hotels', year: 'all' });
  assert.deepEqual([h.flights, h.hotels, h.countries.map((c: any) => c.iso).join()], [0, 3, 'TH,GB']);
  const l = buildBook({ ...base, mode: 'flights', year: 'all' });
  assert.equal(l.hotels, 0);
  assert.equal(l.countries[l.countries.length - 1].iso, 'GB');
  assert.deepEqual(bookYears(flights, stays, base.visits, base.now), [2026, 2025, 2024]);
});
test('the open book always ends on the back of a sheet, and long hotel lists run on', () => {
  const many = Array.from({ length: 11 }, (_, i) => ({ hotelId: `h${i}`, iso: 'ID', from: `2025-01-${10 + i}`, to: `2025-01-${11 + i}` }));
  const b = buildBook({ ...base, flights: [], visits: [], stays: many, mode: 'hotels', year: 'all' });
  assert.deepEqual(bookPages(b, false).filter((p: any) => p.kind === 'country').map((p: any) => p.hotels.length), [4, 6, 1]);
  assert.equal(bookPages(b, true).length % 2, 0);
  assert.equal(bookPages(b, true).at(-1)?.kind, 'back');
});
test('maps: a real picture, pins in the right place, and no far-off islands', () => {
  const rings = decodeRings(COUNTRY_SHAPES);
  const w = worldPicture(rings, ['TH'], 600, [200, 180, 120, 120], [232, 80, 26, 255]);
  const bytes = Buffer.from(w.uri.split(',')[1], 'base64');
  assert.equal(bytes.subarray(1, 4).toString(), 'PNG');
  const at = bytes.indexOf('IDAT');
  const len = bytes.readUInt32BE(at - 4);
  assert.equal(inflateSync(bytes.subarray(at + 4, at + 4 + len)).length, (300 + 1) * w.height);
  const b = w.at({ lat: 13.7, lng: 100.5 });
  assert.ok(b.x > 0.77 && b.x < 0.79 && b.y > 0.4 && b.y < 0.65, JSON.stringify(b));
  for (const [iso, most] of [['FR', 16], ['US', 62], ['ES', 16], ['ID', 48], ['NO', 30]] as const) {
    const r = mainRings(rings, iso, []);
    const span = Math.max(...r.map((q: any) => q.x1)) - Math.min(...r.map((q: any) => q.x0));
    assert.ok(span <= most, `${iso} ${span}`);
    assert.ok(countryPicture(rings, iso, [], 300, 200, [1, 2, 3, 255]));
  }
  const hawaii = mainRings(rings, 'US', [{ lat: 21.3, lng: -157.8 }]);
  assert.ok(Math.max(...hawaii.map((q: any) => q.x1)) < -150);
});

test('a country too small for this map data has no outline, a real one does', () => {
  const rings = decodeRings(COUNTRY_SHAPES);
  assert.equal(countryPicture(rings, 'SG', [], 200, 200, [0, 0, 0, 255]), null);
  for (const iso of ['TH', 'JP', 'IS', 'IT', 'GB', 'ID']) assert.ok(countryPicture(rings, iso, [], 200, 200, [0, 0, 0, 255]), iso);
});

test('a tap on the world map finds the place under it, zoomed in or not', () => {
  const rings = decodeRings(COUNTRY_SHAPES);
  const ink: [number, number, number, number] = [1, 2, 3, 255];
  for (const [iso, lat, lng] of [['JP', 35.68, 139.69], ['ES', 40.4, -3.7], ['SG', 1.35, 103.99], ['US', 40.64, -73.78]] as const) {
    const near = countryWindow(rings, iso, [{ lat, lng }]);
    assert.ok(near.s < 0.4, `${iso} is not zoomed in`);
    for (const win of [WHOLE, near]) {
      const q = worldPicture(rings, [iso], 720, ink, ink, win).at({ lat, lng });
      assert.ok(q.x > 0 && q.x < 1 && q.y > 0 && q.y < 1, `${iso} is off the map`);
      const back = placeAt(win, q.x, q.y);
      assert.ok(Math.abs(back.lat - lat) < 0.2 && Math.abs(back.lng - lng) < 0.01, `${iso}: ${JSON.stringify(back)}`);
    }
  }
});
