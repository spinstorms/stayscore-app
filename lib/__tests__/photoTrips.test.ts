import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore
import { mergeVisits, visitsFromPhotos } from '../photoTrips.ts';

const at = (d: string) => Date.parse(`${d}T03:00:00Z`);
const jp: [number, number, number][] = [[at('2019-03-04'), 35.68, 139.7], [at('2019-03-05'), 35.68, 139.7], [at('2019-03-06'), 35.01, 135.7]];

test('picked photos from one country are a trip, not home', () => {
  assert.equal(visitsFromPhotos(jp, () => 'JP', [], null, false).visits.length, 1);
  assert.equal(visitsFromPhotos(jp, () => 'JP', [], 'GB', false).visits[0].country, 'JP');
  assert.equal(visitsFromPhotos(jp, () => 'JP', [], 'JP').visits.length, 0);
});
test('the same trip found again stays one trip and keeps the hotels', () => {
  const v = (from: string, to: string, stayed: string[], country = 'JP') => ({ id: `${country}|${from}`, country, from, to, lat: 0, lng: 0, photos: 3, hotelIds: [], stayed });
  const out = mergeVisits([v('2019-03-04', '2019-03-08', ['h1']), v('2018-01-01', '2018-01-03', []), v('2019-03-05', '2019-03-06', [], 'KR')], [v('2019-03-03', '2019-03-05', [])]);
  assert.equal(out.length, 3);
  const j = out.find((x: { id: string }) => x.id === 'JP|2019-03-03')!;
  assert.deepEqual([j.to, j.stayed], ['2019-03-08', ['h1']]);
});
