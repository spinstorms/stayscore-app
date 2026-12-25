import assert from 'node:assert/strict';
import { test } from 'node:test';
// @ts-ignore node's test runner needs the .ts extension
import { readPassportFile, writePassportFile } from '../passportFile.ts';
// @ts-ignore node's test runner needs the .ts extension
import { mergeVisits } from '../photoTrips.ts';

const flight = { mode: 'flight', id: 'x', carrier: 'BA 304', date: '2025-12-28', fromCode: 'LHR', toCode: 'CDG', departTime: '19:30', arriveTime: '21:50', seat: '12A', lateMin: -4, source: 'Flighty' };
const visit = { id: 'JP|2025-04-01', country: 'JP', from: '2025-04-01', to: '2025-04-05', lat: 35.6, lng: 139.7, photos: 40, hotelIds: ['aman-tokyo', 'peninsula'], stayed: ['aman-tokyo'] };

test('what goes in the file comes out on the other phone', () => {
  const { mode: _m, id: _i, ...f } = flight;
  const got = readPassportFile(writePassportFile([flight], [visit]))!;
  assert.deepEqual(got, { flights: [f], visits: [visit], unread: 0 });
});
test('booking codes, notes and costs never go in the file', () => {
  const text = writePassportFile([{ ...flight, bookingRef: 'QX7PLM', notes: 'aisle for Sam', cost: 412 }], []);
  assert.doesNotMatch(text, /QX7PLM|Sam|412/);
});
test('odd characters, and a copy saved again by a spreadsheet', () => {
  const text = writePassportFile([{ ...flight, aircraft: 'A320 "neo", new;' }], []);
  assert.equal(readPassportFile(text)!.flights[0].aircraft, 'A320 "neo", new;');
  const quoted = `\uFEFF${text.replace(/^StayOdds Passport,/, '"StayOdds Passport",').replace(/\r\n/g, '\n')}`;
  assert.equal(readPassportFile(quoted)!.flights.length, 1);
});
test('another app\'s file is not a Passport file; damaged rows are counted, not kept', () => {
  assert.equal(readPassportFile('Date,Airline,Flight,From,To\n2025-01-01,BAW,1,LHR,JFK\n'), null);
  assert.equal(readPassportFile(''), null);
  const text = writePassportFile([flight], []) + 'Flight,2025-01-01,,,,,,{broken\r\nTrip,2025-01-01,,,,,,"{""country"":""JP""}"\r\n';
  assert.deepEqual([readPassportFile(text)!.flights.length, readPassportFile(text)!.unread], [1, 2]);
});
test('a photo trip found on both phones stays one trip and keeps the hotels of both', () => {
  const coming = readPassportFile(writePassportFile([], [visit, { ...visit, country: 'FR', from: '2025-07-01', to: '2025-07-03' }]))!.visits;
  const all = mergeVisits([{ ...visit, id: 'JP|2025-04-02', from: '2025-04-02', stayed: [] }], coming);
  assert.deepEqual(all.map((v: any) => [v.id, v.stayed.join()]), [['FR|2025-07-01', 'aman-tokyo'], ['JP|2025-04-01', 'aman-tokyo']]);
  assert.deepEqual(mergeVisits(all, coming), all);
});
