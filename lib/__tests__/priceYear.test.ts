import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { afterPeak, band, busyName, chartNames, easter, eventIn, eventsFor, extremes, groupMonths, holidayWeeks, hotelYear, monthRatios, peaks, perksYear, placeOf, rightNow, spread, startDays, stayPrice, yearPrices } from '../priceYearMath.ts';

const D = '0123456789abcdefghijklmnopqrstuvwxyz';
const enc = (v: number | null) => {
  if (!v) return '--';
  const n = Math.round((Math.log(v / 20) / Math.log(2500)) * 1295);
  return D[Math.floor(n / 36)] + D[n % 36];
};
const from = '2026-12-21';
const flat: (number | null)[] = Array.from({ length: 52 }, () => 1000);
const file = (w: (number | null)[], days = '') => ({ v: 1, from, updatedAt: '', h: { x: w.map(enc).join('') + days } });
const near = (a: number | null, b: number, tol = 0.006) => assert.ok(a != null && Math.abs(a / b - 1) < tol, `${a} is not ${b}`);

test('prices come back within half a per cent, and past weeks are left out', () => {
  const y = hotelYear(file(flat.map((_, i) => 100 + i * 37)), 'x', '2027-01-05')!;
  assert.equal(y.weeks[0].from, '2027-01-04');
  assert.equal(y.weeks.length, 50);
  near(y.weeks[0].gbp, 174);
});
test('half a year or less of prices draws nothing; unknown hotels and new file versions too', () => {
  assert.equal(hotelYear(file(flat.map((v, i) => (i < 25 ? v : null))), 'x', from), null);
  // a hotel's own chart can be about four months: only the stretch we know, and how many months it is
  const part = hotelYear(file(flat.map((v, i) => (i >= 10 && i < 30 && i !== 15 ? v : null))), 'x', from, 16)!;
  assert.equal(part.weeks.length, 20);
  assert.equal(part.weeks[5].gbp, null);
  assert.equal(part.months, 5);
  assert.equal(hotelYear(file(flat.map((v, i) => (i < 15 ? v : null))), 'x', from, 16), null);
  assert.equal(hotelYear(file(flat), 'x', from, 16)!.months, undefined);
  assert.equal(hotelYear(file(flat), 'nope', from), null);
  assert.equal(hotelYear({ ...file(flat), v: 2 }, 'x', from), null);
  assert.equal(hotelYear(null, 'x', from), null);
});
test('right now: the middle of the next five weeks, and nothing when fewer than two have a price', () => {
  const now = (first: (number | null)[]) => rightNow(hotelYear(file([...first, ...flat.slice(first.length)]), 'x', from)!);
  near(now([700, 700, 5000, 700, 700])!.gbp, 700);
  assert.equal(now([700, 700, 700, 700, 700])!.band, 'low');
  assert.equal(now([1500, 1500, 1500, null, null])!.band, 'high');
  assert.equal(now([])!.band, 'usual');
  assert.equal(now([700, null, null, null, null]), null);
});
test('a stay uses each night, its weekday, and says nothing when a night has no price', () => {
  // Friday and Saturday (index 4, 5) cost 1.25 times their week, other nights the same
  const wk = D[Math.round(0.35 / 0.02)];
  const we = D[Math.round(0.6 / 0.02)];
  const y = hotelYear(file(flat.map((v, i) => (i === 10 ? null : v)), wk.repeat(4) + we + we + wk), 'x', from)!;
  const plain = stayPrice(y, '2027-02-01', '2027-02-03')!;
  const weekend = stayPrice(y, '2027-02-05', '2027-02-07')!;
  assert.ok(weekend / plain > 1.2 && weekend / plain < 1.3);
  assert.equal(stayPrice(y, '2027-03-01', '2027-03-03'), null);
  assert.equal(startDays(y, '2026-12-23', '2026-12-25', from).length, 5);
});
test('Kyoto: blossom and leaves are named only over weeks that really are dear', () => {
  const w = flat.map((v, i) => (i === 14 ? 2400 : i === 48 ? 1700 : i === 30 ? 1800 : v));
  const y = hotelYear(file(w), 'x', from)!;
  const ev = eventsFor({ location: 'Kyoto', country: 'Japan' }, [2026, 2027]);
  assert.deepEqual(peaks(y, ev).map((p: { name: string }) => p.name), ['Cherry blossom', 'Autumn leaves']);
  assert.deepEqual(peaks(hotelYear(file(flat), 'x', from)!, ev), []);
  assert.equal(extremes(y).high.from, '2027-03-29');
  assert.equal(afterPeak(y)!.weeks, 1);
  // three peaks fit; the week already under way is never the dearest one offered
  const x = hotelYear(file(w.map((v, i) => (i < 2 ? 3000 : v))), 'x', '2026-12-25')!;
  assert.deepEqual(peaks(x, ev).map((p: { name: string }) => p.name), ['Christmas and New Year', 'Cherry blossom', 'Autumn leaves']);
  assert.equal(extremes(x, '2026-12-25').high.from, '2026-12-28');
});
test('Easter and Oktoberfest dates', () => {
  assert.equal(easter(2027), '2027-03-28');
  assert.equal(easter(2028), '2028-04-16');
  const o = eventsFor({ location: 'Munich', country: 'Germany' }, [2027]).find((e: { name: string }) => e.name === 'Oktoberfest')!;
  assert.deepEqual([o.from, o.to], ['2027-09-18', '2027-10-03']);
});
test('months, groups and bands', () => {
  const y = hotelYear(file(flat.map((v, i) => (i >= 6 && i <= 9 ? 700 : v))), 'x', from)!;
  const m = monthRatios(y);
  near(m[1], 0.7, 0.01);
  near(m[6], 1, 0.01);
  assert.equal(groupMonths([m, m], 3)[1], null);
  near(groupMonths([m, m, m], 3)[1], 0.7, 0.01);
  assert.deepEqual([band(90, 100), band(100, 100), band(113, 100)], ['low', 'usual', 'high']);
  assert.deepEqual(spread([1, 2, 3, 4, 5]), { mid: 3, lo: 2, hi: 4 });
});
test('places', () => {
  assert.equal(placeOf({ location: 'Seminyak, Bali', country: 'Indonesia' }), 'Bali');
  assert.equal(placeOf({ location: 'Baa Atoll', country: 'Maldives' }), 'Maldives');
  assert.equal(placeOf({ location: 'Costa Adeje, Tenerife', country: 'Spain' }), 'Tenerife');
  assert.equal(placeOf({ location: 'Midtown Manhattan, New York', country: 'United States' }), 'New York');
  assert.equal(placeOf({ location: 'Gion, Kyoto', country: 'Japan' }), 'Kyoto');
  assert.equal(placeOf({ location: 'Udaipur, Rajasthan', country: 'India' }), 'Udaipur');
});

test('perks rate against the standard rate: winners, gaps, past months and too few months', () => {
  const pd = ['2027-01-12', '2027-02-09', '2027-03-09', '2027-04-13', '2027-05-11'];
  const pair = (a: number | null, b: number | null) => enc(a) + enc(b);
  const p = pair(800, 1000) + pair(1010, 1000) + pair(1300, 1000) + pair(null, null) + pair(900, 1000);
  const f = { ...file(flat), pd, p: { x: p }, pc: '2026-12-25' };
  const y = perksYear(f, 'x', '2026-12-25')!;
  assert.deepEqual(y.map((m: { win: string }) => m.win), ['perks', 'same', 'standard', 'perks']);
  assert.ok(Math.abs(y[0].diff + 200) < 8);
  assert.equal(perksYear(f, 'x', '2027-01-12'), null, 'three months left is too few');
  assert.equal(perksYear(file(flat), 'x', '2026-12-25'), null, 'an older file has no perks prices');
});

test('a comparison uses the year of prices only when every hotel has one', () => {
  const one = (v: number) => flat.map(() => enc(v)).join('');
  const f = { v: 1, from, updatedAt: '', h: { a: one(300), b: one(445) } };
  const got = yearPrices([{ id: 'a', gbp: 310 }, { id: 'b', gbp: 585 }], f, '2026-12-25');
  assert.deepEqual(got.map((x: { gbp: number | null }) => x.gbp), [300, 445]);
  assert.deepEqual(yearPrices([{ id: 'a', gbp: 310 }, { id: 'zz', gbp: 585 }], f, '2026-12-25').map((x: { gbp: number | null }) => x.gbp), [310, 585]);
});

test('local holidays: Bali, Thailand and Greece have their own, whatever the price that week', () => {
  const y = hotelYear(file(flat), 'x', from)!;
  const at = (location: string, country: string, today = from) => holidayWeeks(y, { location, country }, today).map((h: { name: string; from: string }) => `${h.name} ${h.from}`);
  assert.deepEqual(at('Ubud', 'Indonesia'), ['Galungan and Kuningan 2027-01-13', 'Nyepi 2027-03-08', 'Galungan and Kuningan 2027-08-11']);
  assert.ok(at('Jakarta', 'Indonesia').includes('Eid al-Fitr 2027-03-09') && !at('Jakarta', 'Indonesia').some((n: string) => /Nyepi/.test(n)));
  assert.deepEqual(at('Koh Samui', 'Thailand'), ['Songkran 2027-04-13', 'Loy Krathong 2027-11-14']);
  assert.deepEqual(at('Koh Samui', 'Thailand', '2027-04-16'), ['Loy Krathong 2027-11-14']);
  // Greece keeps the Orthodox Easter, 2 May in 2027
  assert.ok(at('Oia', 'Greece').includes('Easter 2027-04-30'));
  assert.ok(at('Paris', 'France').includes('Easter 2027-03-26'));
  assert.ok(at('Las Vegas', 'United States').includes('Thanksgiving 2027-11-25'));
  const w = holidayWeeks(y, { location: 'Koh Samui', country: 'Thailand' }, from);
  assert.equal(y.weeks[w[0].week].from, '2027-04-12');
  assert.deepEqual(chartNames([], w).map((n: { name: string }) => n.name), ['Songkran', 'Loy Krathong']);
});
test('the dearest week still ahead has a reason even when Christmas week itself was dearer', () => {
  const y = hotelYear(file(flat.map((v, i) => (i === 0 ? 3000 : i === 1 ? 2900 : v))), 'x', '2026-12-25')!;
  const ev = eventsFor({ location: 'Ubud', country: 'Indonesia' }, [2026, 2027]);
  assert.equal(eventIn(extremes(y, '2026-12-25').high, ev)!.name, 'Christmas and New Year');
});
test('a month-long holiday is priced over all its weeks, not one of them', () => {
  // Ramadan 2027 is 8 February to 8 March: four whole weeks (7 to 10) and a day
  const y = hotelYear(file(flat.map((v, i) => (i === 7 ? 2000 : v))), 'x', from)!;
  const h = holidayWeeks(y, { location: 'Doha', country: 'Qatar' }, from)[0];
  assert.equal(h.name, 'Ramadan');
  near(h.gbp!, (2000 * 7 + 1000 * 22) / 29, 15);
  near(h.bar!, 2000, 15);
});

test('once Christmas has gone the busy weeks are New Year', () => {
  assert.equal(busyName('Christmas and New Year', new Date(2026, 11, 20)), 'Christmas and New Year');
  assert.equal(busyName('Christmas and New Year', new Date(2026, 11, 28)), 'New Year');
  assert.equal(busyName('Christmas and New Year', new Date(2027, 0, 20)), 'Christmas and New Year');
  assert.equal(busyName('Cherry blossom', new Date(2026, 11, 28)), 'Cherry blossom');
});
