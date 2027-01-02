import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { BookFlight, BookStay } from '../passportBook';
// @ts-ignore node's test runner needs the .ts extension
import { bookPages, buildBook } from '../passportBook.ts';
// @ts-ignore node's test runner needs the .ts extension
import { airportsLeft, bearing, bestHotels, busiestMonth, endsOf, extraPages, homeAirport, lapsOf, printRows, recordRows, twoYears, yearsLine } from '../passportPages.ts';
// @ts-ignore node's test runner needs the .ts extension
import { APART, compassLayout, HUB, MOST_LEAN, MOST_ROUTES } from '../compassLayout.ts';
// @ts-ignore node's test runner needs the .ts extension
import { nearFlight, readyYear, seenYears, settledIn, worthOpening } from '../passportInvite.ts';
// @ts-ignore node's test runner needs the .ts extension
import { globePicture, loopGap, threadMarks, threadPicture } from '../passportArt.ts';

const H = 3600000, D = 24 * H;
const ISO: Record<string, string> = { LHR: 'GB', EDI: 'GB', JFK: 'US', DOH: 'QA', BKK: 'TH', KEF: 'IS', CDG: 'FR' };
let n = 0;
const f = (from: string, to: string, dep: string, hours = 3, miles = 1000): BookFlight => {
  const d = Date.parse(dep), arr = d + hours * H;
  return { key: `k${n++}`, from, to, fromIso: ISO[from], toIso: ISO[to], dep: d, arr, day: new Date(arr).toISOString().slice(0, 10), miles, airline: 'BA', flight: 'BA 1' };
};
const stay = (hotelId: string, from: string, to: string, shared = false): BookStay => ({ hotelId, iso: 'TH', from, to, shared });
const now = Date.parse('2027-01-05T12:00:00Z');
const book = (flights: BookFlight[], stays: BookStay[] = [], year: number | 'all' = 'all', mode: 'all' | 'flights' | 'hotels' = 'all') => buildBook({ flights, stays, visits: [], home: 'GB', mode, year, now });

test('laps: the distance round the world, and home only when the last flight came home', () => {
  const there = f('LHR', 'BKK', '2026-02-01T10:00:00Z', 12, 49802), back = f('BKK', 'LHR', '2026-02-10T10:00:00Z', 13, 37351);
  assert.deepEqual(lapsOf(book([there, back]), 'GB'), { n: 3.5, turns: 87153 / 24901, miles: 87153, back: true });
  assert.equal(lapsOf(book([there]), 'GB')?.back, false);
  assert.equal(lapsOf(book([f('LHR', 'CDG', '2026-02-01T10:00:00Z', 1, 214)]), 'GB'), null);
  assert.equal(lapsOf(book([f('LHR', 'JFK', '2026-02-01T10:00:00Z', 8, 24901 * 300)]), 'GB')?.turns, 40);
});

test('this year and last: hidden when the year before is empty, and for a lifetime', () => {
  const list = [f('LHR', 'KEF', '2025-02-01T10:00:00Z'), f('LHR', 'CDG', '2026-02-01T10:00:00Z', 1), f('CDG', 'LHR', '2026-02-04T10:00:00Z', 1)];
  const two = twoYears({ year: 2026, now, mode: 'all', book: book(list, [], 2026), before: book(list, [], 2025) });
  assert.deepEqual(two?.rows, [{ key: 'flights', now: 2, before: 1 }, { key: 'countries', now: 1, before: 1 }, { key: 'miles', now: 2000, before: 1000 }]);
  assert.equal(two?.over, true);
  assert.equal(twoYears({ year: 2025, now, mode: 'all', book: book(list, [], 2025), before: book(list, [], 2024) }), null);
  assert.equal(twoYears({ year: 'all', now, mode: 'all', book: book(list), before: null }), null);
});

test('the sentence under the two years is only ever true', () => {
  const rows = (fl: [number, number], ni: [number, number], mi: [number, number] = fl) => [{ key: 'flights', now: fl[0], before: fl[1] }, { key: 'nights', now: ni[0], before: ni[1] }, { key: 'miles', now: mi[0], before: mi[1] }] as any;
  assert.equal(yearsLine(rows([20, 11], [30, 33]), true), 'More sky, a little less room service.');
  assert.equal(yearsLine(rows([20, 11], [5, 33]), true), 'More sky, less room service.');
  assert.equal(yearsLine(rows([5, 11], [40, 33]), true), 'Less sky, more room service.');
  assert.equal(yearsLine(rows([20, 11], [40, 33]), true), 'More of everything.');
  assert.equal(yearsLine(rows([2, 11], [4, 33]), true), 'A quieter year. Your suitcase had a rest.');
  assert.equal(yearsLine(rows([2, 11], [4, 33]), false), 'And the year is not over yet.');
  assert.equal(yearsLine(rows([11, 11], [33, 33]), true), null);
});

test('home airport: the one left most, and changing planes there does not count', () => {
  const trip = (day: string, back: string) => [f('EDI', 'LHR', `${day}T07:00:00Z`, 1), f('LHR', 'JFK', `${day}T11:00:00Z`, 8), f('JFK', 'LHR', `${back}T20:00:00Z`, 7), f('LHR', 'EDI', `${back.slice(0, 8)}${Number(back.slice(8)) + 1}T08:00:00Z`, 1)];
  const list = [...trip('2026-02-01', '2026-02-10'), ...trip('2026-05-01', '2026-05-10')];
  const b = book(list);
  assert.equal(airportsLeft(b.flown, 'GB')[0].code, 'EDI'); // level with New York, but in your own country
  assert.deepEqual(homeAirport(b.flown, 'GB', null), { code: 'EDI', takeOffs: 2, routes: [{ code: 'LHR', n: 2, miles: 1000 }] });
  assert.equal(homeAirport(b.flown, 'GB', 'LHR')?.takeOffs, 4); // corrected by hand
  assert.equal(homeAirport(b.flown, 'GB', 'DOH'), null);
  assert.equal(homeAirport(book([f('LHR', 'JFK', '2026-02-01T10:00:00Z')]).flown, 'GB', null), null);
  // there and back in a day: both take-offs count
  assert.deepEqual(airportsLeft([f('LHR', 'CDG', '2026-03-01T07:00:00Z', 1), f('CDG', 'LHR', '2026-03-01T18:00:00Z', 1)], 'GB').map((a: any) => a.n), [1, 1]);
});

test('bearings are the real ones', () => {
  const lhr = { lat: 51.47, lng: -0.4543 };
  const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1.5, `${a} is not about ${b}`);
  near(bearing(lhr, { lat: 40.64, lng: -73.78 }), 288); // New York
  near(bearing(lhr, { lat: 25.25, lng: 55.36 }), 100); // Dubai
  near(bearing(lhr, { lat: 61.47, lng: -0.4543 }), 0);
});

test('a country where you only changed planes is not counted', () => {
  const b = book([f('LHR', 'DOH', '2026-02-01T08:00:00Z', 7), f('DOH', 'BKK', '2026-02-01T18:00:00Z', 7), f('BKK', 'LHR', '2026-02-10T10:00:00Z', 13)]);
  assert.equal(b.countries.length, 2);
  assert.equal(b.been, 1);
  const stopped = book([f('LHR', 'DOH', '2026-02-01T08:00:00Z', 7), f('DOH', 'BKK', '2026-02-04T18:00:00Z', 7)]);
  assert.equal(stopped.been, 2);
  const day = book([f('LHR', 'CDG', '2026-03-01T07:00:00Z', 1), f('CDG', 'LHR', '2026-03-01T18:00:00Z', 1)]);
  assert.equal(day.been, 1); // a day in Paris is a visit
});

test('longest and shortest: a half with nothing to compare is left out', () => {
  const known = (id: string) => id !== 'gone';
  const b = book([f('LHR', 'BKK', '2026-02-01T08:00:00Z', 12, 5950), f('LHR', 'CDG', '2026-03-01T08:00:00Z', 1, 214)], [stay('a', '2026-02-02', '2026-02-09'), stay('b', '2026-02-09', '2026-02-10'), stay('gone', '2026-04-01', '2026-04-30'), stay('pics', '2026-05-01', '2026-05-20', true)]);
  const e = endsOf(b, known)!;
  assert.equal(e.flights?.times, 28);
  assert.deepEqual(e.stays, { long: { id: 'a', nights: 7 }, short: { id: 'b', nights: 1 } });
  const same = book([f('LHR', 'CDG', '2026-02-01T08:00:00Z', 1, 214), f('CDG', 'LHR', '2026-03-01T08:00:00Z', 1, 214)], [stay('a', '2026-02-02', '2026-02-04'), stay('b', '2026-02-04', '2026-02-06')]);
  assert.equal(endsOf(same, known), null);
});

test('best hotels: by score, no score no place, and nights only when they are known', () => {
  const score: Record<string, number> = { a: 91, b: 97, c: 0, d: 91 };
  const b = book([], [stay('a', '2026-02-02', '2026-02-04'), stay('b', '2026-02-04', '2026-02-06', true), stay('c', '2026-02-06', '2026-02-08'), stay('d', '2026-03-06', '2026-03-09')]);
  assert.deepEqual(bestHotels(b, (id: string) => score[id]), [{ id: 'b', score: 97, nights: 0 }, { id: 'd', score: 91, nights: 3 }, { id: 'a', score: 91, nights: 2 }]);
  assert.equal(bestHotels(book([], [stay('a', '2026-02-02', '2026-02-04')]), () => 90), null);
  for (const k of [2, 3, 4, 5]) assert.equal(printRows(k).reduce((a: number, v: number) => a + v, 0), k);
});

test('the pages stand between the world and the countries, and records needs two rows', () => {
  const b = book([f('LHR', 'BKK', '2026-02-01T08:00:00Z', 12, 20000), f('BKK', 'LHR', '2026-02-10T08:00:00Z', 12, 20000)]);
  const extras = extraPages({ laps: lapsOf(b, 'GB'), years: null, home: null, ends: null, best: null });
  assert.deepEqual(extras, ['laps']);
  const kinds = bookPages(b, false, extras, recordRows(b).length).map((p: any) => p.kind);
  assert.equal(kinds.includes('records'), false);
  assert.ok(kinds.indexOf('laps') > kinds.indexOf('world') && kinds.indexOf('laps') < kinds.indexOf('country'));
  assert.equal(bookPages(b, true, ['laps', 'years'], 3).length % 2, 0);
});

test('records: the page needs three, and the busiest month is one of them', () => {
  const b = book([f('LHR', 'BKK', '2026-04-01T10:00:00Z', 12), f('BKK', 'LHR', '2026-04-09T10:00:00Z', 13), f('LHR', 'JFK', '2026-06-01T10:00:00Z', 8)]);
  assert.deepEqual(busiestMonth(b), { month: 4, year: 2026, n: 2 });
  assert.equal(busiestMonth(book([f('LHR', 'JFK', '2026-06-01T10:00:00Z', 8)])), null);
  assert.equal(bookPages(b, false, [], 2).some((p: any) => p.kind === 'records'), false);
  assert.equal(bookPages(b, false, [], 3).some((p: any) => p.kind === 'records'), true);
});

test('the compass: names never touch, and a line never points far from the truth', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const names = ['Oslo', 'New York', 'Frankfurt am Main', 'San Francisco', 'Rome', 'Ho Chi Minh City', 'Palma de Mallorca', 'Dubai', 'Nice', 'Thiruvananthapuram', 'Santa Cruz de Tenerife'];
  let drawn = 0;
  for (let run = 0; run < 120; run++) {
    const crowd = run % 3 === 0 ? 40 : 360;
    const routes = Array.from({ length: 1 + (run % 14) }, (_, i) => ({ code: `A${i}`, name: names[Math.floor(rnd() * names.length)], n: 14 - i, miles: 200 + rnd() * 9000, deg: (100 + rnd() * crowd) % 360 }));
    const g = { w: 350 + (run % 4) * 30, cx: 175 + (run % 4) * 15, cy: 226, r: 154 };
    const { spokes, left } = compassLayout(routes, g);
    assert.equal(spokes.length + left, routes.length);
    assert.ok(spokes.length >= 1 && spokes.length <= MOST_ROUTES);
    if (crowd === 360) drawn += spokes.length / Math.min(MOST_ROUTES, routes.length);
    spokes.forEach((s: any, i: number) => {
      assert.ok(Math.abs(s.drawn - s.deg) <= MOST_LEAN);
      assert.ok(s.label.x >= 0 && s.label.x + s.label.w <= g.w);
      assert.ok(Math.hypot(Math.max(s.label.x - g.cx, 0, g.cx - s.label.x - s.label.w), Math.max(s.label.y - g.cy, 0, g.cy - s.label.y - s.label.h)) >= HUB);
      for (const o of spokes.slice(i + 1)) {
        assert.ok(Math.abs(((s.drawn - o.drawn + 540) % 360) - 180) >= APART - 1e-6);
        const a = s.label, b = o.label;
        assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, 'two names overlap');
      }
    });
  }
  assert.ok(drawn / 80 > 0.7, `only ${drawn / 80} of the routes found a place`); // made-up crowds of long names
});

test('the compass: eight usual routes from Heathrow all find a place', () => {
  const r = (name: string, n: number, miles: number, deg: number) => ({ code: name, name, n, miles, deg });
  const real = [r('New York', 2, 3451, 288), r('Nice', 2, 646, 144), r('Singapore', 1, 6762, 78), r('Bangkok', 1, 5950, 73), r('Dubai', 1, 3400, 100), r('Lisbon', 1, 972, 209), r('Madrid', 1, 774, 192), r('Edinburgh', 1, 332, 340)];
  assert.deepEqual([compassLayout(real, { w: 350, cx: 175, cy: 226, r: 154 })].map((c: any) => [c.spokes.length, c.left]), [[8, 0]]);
});

test('the globe and its thread are real pictures, with a number for every lap', () => {
  assert.match(globePicture([], 62, 40), /^data:image\/png;base64,/);
  assert.match(threadPicture(3.5, 60, 50, 24, 2), /^data:image\/png;base64,/);
  assert.deepEqual(threadMarks(3.5, 1).marks.map((m: any) => m.k), [1, 2, 3]);
  assert.deepEqual(threadMarks(0.6, 1).marks, []);
  assert.ok(loopGap(40) > 0);
});

test('the January invitation: last year by the date, once, and never near a flight or on a first day', () => {
  assert.equal(readyYear(new Date(2027, 0, 1)), 2026);
  assert.equal(readyYear(new Date(2031, 0, 31, 23)), 2030);
  assert.equal(readyYear(new Date(2027, 1, 1)), null);
  assert.equal(readyYear(new Date(2026, 11, 31)), null);
  assert.equal(worthOpening({ flights: 0, hotels: 0, been: 0 }), false);
  assert.equal(worthOpening({ flights: 2, hotels: 1, been: 1 }), true);
  const fl = { dep: now, arr: now + 3 * H };
  assert.equal(nearFlight([fl], [], now - 23 * H), true);
  assert.equal(nearFlight([fl], [], now - 25 * H), false);
  assert.equal(nearFlight([fl], [], now + 5 * H), true);
  assert.equal(nearFlight([fl], [], now + 7 * H), false);
  assert.equal(nearFlight([], [fl], now + H), true);
  assert.equal(nearFlight([], [fl], now - H), false);
  assert.deepEqual(seenYears('[2026,"x"]'), [2026]);
  assert.deepEqual(seenYears('nonsense'), []);
  assert.equal(settledIn(null, now), false);
  assert.equal(settledIn(JSON.stringify({ installDate: now - 2 * D }), now), true);
  assert.equal(settledIn(JSON.stringify({ installDate: now - H }), now), false);
  assert.equal(settledIn(JSON.stringify({ installDate: now - 9 * D, lastPromptDate: now - 60000 }), now), false);
});
