import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore
import { beforeDelay, flightLink, readFlightLink } from '../flightLink.ts';

const dep = Date.UTC(2026, 11, 24, 21, 33), arr = Date.UTC(2026, 11, 25, 8, 53);
const parts = (u: string) => Object.fromEntries(new URL(u).searchParams) as Record<string, string>;

test('a link comes back as the same flight', () => {
  const u = flightLink({ flight: 'TG 0917', from: 'lhr', to: 'BKK', dep, arr, hotel: 'park-hyatt-bangkok' })!;
  assert.match(u, /^https:\/\/stayodds\.com\/flight\/\?f=TG917&a=LHR&b=BKK&t=\w{5}&u=\w{5}&h=park-hyatt-bangkok$/);
  assert.deepEqual(readFlightLink(parts(u)), { flight: 'TG917', from: 'LHR', to: 'BKK', dep, arr });
});
test('no link without a real flight', () => {
  assert.equal(flightLink({ flight: '', from: 'LHR', to: 'BKK', dep, arr }), null);
  assert.equal(flightLink({ flight: 'TG917', from: 'LHR', to: 'BKK', dep: arr, arr: dep }), null);
  assert.equal(flightLink({ flight: 'TG917', from: 'LHR', to: '', dep, arr }), null);
});
test('a made-up link is refused', () => {
  assert.equal(readFlightLink({ f: 'TG917<script>', a: 'LHR', b: 'BKK', t: 'hucbx', u: 'hucut' }), null);
  assert.equal(readFlightLink({ f: 'TG917', a: 'LHR', b: 'BKK', t: 'hucut', u: 'hucbx' }), null);
  assert.equal(readFlightLink({}), null);
});
test('a delayed time goes back to the timetable, over midnight too', () => {
  assert.equal(beforeDelay(dep + 25 * 60000, '21:58', '21:33'), dep);
  assert.equal(beforeDelay(dep + 180 * 60000, '00:33 +1d', '21:33'), dep);
  assert.equal(beforeDelay(dep, '21:33', undefined), dep);
});

test('the link carries its own code, and a landing time read on the plane', () => {
  const x = { flight: 'TG917', from: 'LHR', to: 'BKK', dep, arr };
  const u = flightLink({ ...x, code: 'abc123def456', land: arr + 12 * 60000, landAt: dep + 3600000 })!;
  const p = parts(u);
  assert.equal(p.k, 'abc123def456');
  assert.equal(parseInt(p.l, 36) * 60000, arr + 12 * 60000);
  assert.equal(parseInt(p.m, 36) * 60000, dep + 3600000);
  assert.deepEqual(readFlightLink(p), x);
  assert.ok(!flightLink({ ...x, code: 'no', land: arr })!.match(/[?&][klm]=/));
});
