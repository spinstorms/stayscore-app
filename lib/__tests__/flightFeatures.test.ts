// Run: node --experimental-strip-types --test lib/__tests__/flightFeatures.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// @ts-ignore node's test runner needs the .ts extension
import { parseBoardingPass } from '../boardingPass.ts';
// @ts-ignore
import { parseFlightFile } from '../flightFile.ts';
// @ts-ignore
import { iataAirline, UK_AIRLINES, EU_AIRLINES } from '../airlineCodes.ts';
// @ts-ignore
import { delayRight } from '../delayRights.ts';
// @ts-ignore
import { sunAt, windowPick, windowLetter, seatSide } from '../windowSeat.ts';
// @ts-ignore
import { flightRoute, alongRoute } from '../flightPath.ts';
// @ts-ignore
import { makeCountryAt } from '../countryAt.ts';
// @ts-ignore
import { COUNTRY_SHAPES } from '../countryShapes.ts';
// @ts-ignore
import { visitsFromPhotos } from '../photoTrips.ts';

const now = new Date(2026, 11, 25);
test('boarding pass: IATA sample, one leg with seat and class', () => {
  // the example in IATA's implementation guide
  const l = parseBoardingPass('M1DESMARAIS/LUC       EABC123 YULFRAAC 0834 326J001A0025 100', now)!;
  assert.equal(l.length, 1);
  assert.deepEqual({ ...l[0] }, { fromCode: 'YUL', toCode: 'FRA', carrier: 'AC 834', date: '2026-11-22', seat: '1A', cabin: 'Business', bookingRef: 'ABC123' });
  assert.ok(!JSON.stringify(l).includes('DESMARAIS'));
});
test('boarding pass: two legs with extra data, and the year from the issue date', () => {
  const l = parseBoardingPass('M2DESMARAIS/LUC       EABC123 YULFRAAC 0834 226F001A0025 14D>6181WW6225BAC 00141234560032A0141234567890 1AC AC 1234567890123    20KYLX58ZDEF456 FRAGVALH 3664 227C012C0002 12E2A0140987654321 1AC AC 1234567890123    2PCNWQ', now)!;
  assert.equal(l.length, 2);
  assert.equal(l[0].date, '2026-08-14');
  assert.equal(l[1].fromCode + l[1].toCode + l[1].carrier + l[1].seat, 'FRAGVALH 366412C');
  assert.equal(l[1].bookingRef, 'DEF456');
});
test('boarding pass: other codes are not passes; new year', () => {
  assert.equal(parseBoardingPass('https://stayodds.com', now), null);
  assert.equal(parseBoardingPass('M1SHORT', now), null);
  assert.equal(parseBoardingPass('M1SMITH/A             EXYZ789 LHRHNDBA 0007 003Y032K0100 100', now)![0].date, '2027-01-03');
});
test('Flighty file', () => {
  const head = 'Date,Airline,Flight,From,To,Dep Terminal,Dep Gate,Arr Terminal,Arr Gate,Canceled,Diverted To,Gate Departure (Scheduled),Gate Departure (Actual),Take off (Scheduled),Take off (Actual),Landing (Scheduled),Landing (Actual),Gate Arrival (Scheduled),Gate Arrival (Actual),Aircraft Type Name,Tail Number,PNR,Seat,Seat Type,Cabin Class,Flight Reason,Notes,Flight Flighty ID\n';
  const f = parseFlightFile(head + '2014-08-16,CPA,471,TPE,HKG,1,B6,1,,false,,2014-08-16T08:55,2014-08-16T11:22,,,,,2014-08-16T10:40,2014-08-16T13:14,Airbus A340-300,,,,,ECONOMY,LEISURE,"a, ""b""\nc",x\n2019-01-02,BAW,007,LHR,HND,,,,,true,,,,,,,,,,,,,,,,,,y\n2020-01-02,BAW,0117,LHR,JFK,,,,,false,BOS,2020-01-02T08:25,,,,,,,,,,ABC123,12A,,,,,z\n', iataAirline)!;
  assert.equal(f.app, 'Flighty');
  assert.equal(f.cancelled, 1);
  assert.equal(f.flights.length, 2);
  assert.deepEqual([f.flights[0].carrier, f.flights[0].departTime, f.flights[0].arriveTime, f.flights[0].aircraft], ['CX 471', '08:55', '10:40', 'Airbus A340-300']);
  assert.equal(f.flights[0].lateMin, 154);
  assert.deepEqual([f.flights[1].carrier, f.flights[1].toCode, f.flights[1].seat, f.flights[1].bookingRef], ['BA 117', 'BOS', '12A', 'ABC123']);
});
test('Flighty: the real sample file', { skip: !process.env.FLIGHTY }, () => {
  const f = parseFlightFile(readFileSync(process.env.FLIGHTY!, 'utf8'), iataAirline)!;
  console.log(f.app, f.flights.length, 'cancelled', f.cancelled, 'unread', f.unread, 'no carrier', f.flights.filter((x: any) => !x.carrier).length);
  assert.equal(f.unread, 0);
});
test('myFlightradar24 file, and a file that is something else', () => {
  const f = parseFlightFile('Date,Flight number,From,To,Dep time,Arr time,Airline,Aircraft,Registration,Seat number\n2024-10-12,DL49,Amsterdam / Schiphol (AMS/EHAM),New York / John F Kennedy (JFK/KJFK),12:10:00,14:30:00,Delta Air Lines (DL/DAL),Airbus A330-900neo (A339),,1A', iataAirline)!;
  assert.deepEqual({ ...f.flights[0] }, { fromCode: 'AMS', toCode: 'JFK', carrier: 'DL 49', date: '2024-10-12', departTime: '12:10', arriveTime: '14:30', seat: '1A', aircraft: 'Airbus A330-900neo', bookingRef: undefined, terminal: undefined, gate: undefined, lateMin: undefined });
  assert.equal(parseFlightFile('Name,Price\nA,1', iataAirline), null);
});
test('delay rights', () => {
  const r = (fromCountry: string, toCountry: string, airline: string, km: number, lateMin: number, cancelled = false) => {
    const x = delayRight({ fromCountry, toCountry, airline, km, lateMin, cancelled, ukAirlines: UK_AIRLINES, euAirlines: EU_AIRLINES });
    return x ? `${x.rules} ${x.amount} ${x.due}` : null;
  };
  assert.equal(r('GB', 'JP', 'JL', 9600, 250), 'UK £520 true');
  assert.equal(r('GB', 'JP', 'JL', 9600, 190), 'UK £260 true');
  assert.equal(r('GB', 'ES', 'FR', 1400, 179), 'UK £220 false');
  assert.equal(r('US', 'GB', 'BA', 5500, 300), 'UK £520 true');
  assert.equal(r('US', 'GB', 'AA', 5500, 300), null);
  assert.equal(r('FR', 'GB', 'BA', 350, 200), 'EU €250 true');
  assert.equal(r('TH', 'DE', 'TG', 8900, 400), null);
  assert.equal(r('TH', 'DE', 'LH', 8900, 400), 'EU €600 true');
  assert.equal(r('PT', 'FI', 'AY', 3700, 300), 'EU €400 true');
  assert.equal(r('GB', 'GR', 'BA', 2400, 0, true), 'UK £350 true');
});
const at = (a: number[], b: number[]) => { const pts = flightRoute({ lat: a[0], lng: a[1] }, { lat: b[0], lng: b[1] }); return (f: number) => alongRoute(pts, f); };
const LHR = [51.47, -0.4543], HND = [35.5494, 139.7798], ITM = [34.7855, 135.438], BKK = [13.69, 100.75], JFK = [40.6413, -73.7781];
test('the sun: London at noon and at midnight, midsummer', () => {
  const p = { lat: 51.5, lng: 0 };
  const s = sunAt(p, Date.UTC(2026, 5, 21, 12, 2));
  assert.ok(Math.abs(s.alt - 61.9) < 0.5 && Math.abs(s.az - 180) < 2, JSON.stringify(s));
  assert.ok(sunAt(p, Date.UTC(2026, 5, 21, 0, 0)).alt < -10);
  const e = sunAt({ lat: 0, lng: 0 }, Date.UTC(2026, 2, 20, 18, 5));
  assert.ok(Math.abs(e.alt) < 1.5 && Math.abs(e.az - 270) < 2, JSON.stringify(e));
});
test('Mount Fuji: on the left from Osaka to Tokyo, on the right going back', () => {
  const d = Date.UTC(2027, 3, 10, 1, 0);
  const go = windowPick(at(ITM, HND), d, d + 70 * 60000, 'HND')!;
  assert.equal(go.see.find((x: any) => x.name === 'Mount Fuji')?.side, 'left', JSON.stringify(go));
  const back = windowPick(at(HND, ITM), d, d + 70 * 60000, 'ITM')!;
  assert.equal(back.see.find((x: any) => x.name === 'Mount Fuji')?.side, 'right', JSON.stringify(back));
  assert.equal(windowPick(at(ITM, HND), d + 12 * 3600000, d + 12 * 3600000 + 70 * 60000, 'HND')?.see.some((x: any) => x.name === 'Mount Fuji') ?? false, false);
});
test('sunset: flying south west to Tenerife it is on the right; Everest is on the left from Delhi to Bhutan', () => {
  const d = Date.UTC(2026, 11, 20, 15, 30);
  const w = windowPick(at(LHR, [28.0445, -16.5725]), d, d + 4.5 * 3600000, 'TFS')!;
  assert.equal(w.side, 'right', JSON.stringify(w));
  assert.equal(w.see[0].kind, 'sunset');
  const e = Date.UTC(2027, 3, 10, 4);
  assert.ok(windowPick(at([28.57, 77.1], [27.4, 89.42]), e, e + 2.2 * 3600000, 'PBH')!.see.some((x: any) => x.name === 'Mount Everest' && x.side === 'left'));
});
test('window letters', () => {
  assert.equal(windowLetter('right', 'Boeing 787-9'), 'K');
  assert.equal(windowLetter('right', 'Airbus A320neo'), 'F');
  assert.equal(windowLetter('right', undefined), '');
  assert.equal(seatSide('32K'), 'right');
  assert.equal(seatSide('14A'), 'left');
  assert.equal(seatSide('14C', 'A320'), null);
});
const country = makeCountryAt(COUNTRY_SHAPES);
test('countries from a point', () => {
  const t: [string, number, number, string][] = [['London', 51.5, -0.12, 'GB'], ['Singapore', 1.2838, 103.859, 'SG'], ['Johor Bahru', 1.48, 103.74, 'MY'], ['Male', 4.175, 73.509, 'MV'], ['North Male resort', 4.41, 73.52, 'MV'], ['Geneva', 46.204, 6.143, 'CH'], ['Monaco', 43.7384, 7.4246, 'MC'], ['Vatican', 41.9029, 12.4534, 'VA'], ['Rome', 41.89, 12.49, 'IT'], ['Nice', 43.70, 7.26, 'FR'], ['Reykjavik', 64.147, -21.94, 'IS'], ['Hong Kong', 22.28, 114.158, 'HK'], ['Lombok', -8.9, 116.28, 'ID'], ['Tromso', 69.65, 18.96, 'NO'], ['Mahe', -4.62, 55.45, 'SC'], ['Fiji', -17.75, 177.45, 'FJ'], ['Santorini', 36.46, 25.37, 'GR'], ['Paris', 48.857, 2.352, 'FR'], ['Komodo', -8.49, 119.88, 'ID'], ['Dubai Palm', 25.13, 55.117, 'AE'], ['mid Atlantic', 40, -40, '-']];
  const bad = t.filter(([, a, b, c]) => (country(a, b) ?? '-') !== c).map((x) => `${x[0]} ${country(x[1], x[2])}`);
  assert.deepEqual(bad, []);
});
test('trips from photos', () => {
  const H = 3600000;
  const p: any[] = [];
  for (let d = 0; d < 60; d++) p.push([Date.UTC(2025, 0, 1 + d, 12), 51.5, -0.12]);
  for (let d = 0; d < 5; d++) { p.push([Date.UTC(2025, 3, 1 + d, 4), 35.67, 139.75], [Date.UTC(2025, 3, 1 + d, 13), 35.6857, 139.7645]); }
  p.push([Date.UTC(2025, 3, 7, 4), 1.2834, 103.8607], [Date.UTC(2025, 3, 7, 14), 1.2836, 103.8606], [Date.UTC(2025, 3, 7, 22), 1.2836, 103.8606]);
  p.push([Date.UTC(2025, 6, 7, 4), 48.85, 2.35]);
  const r = visitsFromPhotos(p, country, [{ id: 'mbs', lat: 1.2834, lng: 103.8607 }, { id: 'aman-tokyo', lat: 35.6855, lng: 139.7650 }]);
  assert.equal(r.home, 'GB');
  assert.deepEqual(r.visits.map((v: any) => [v.country, v.from, v.to, v.hotelIds.join()]), [['JP', '2025-04-01', '2025-04-05', 'aman-tokyo'], ['SG', '2025-04-07', '2025-04-08', 'mbs']]);
});
test('a flight with nothing famous to see still gets a side: the one out of the sun', () => {
  // Oliver 25 Dec: BR 68, London to Bangkok overnight; the widget said "Add a flight"
  const p = windowPick(at(LHR, [13.69, 100.75]), Date.UTC(2027, 0, 15, 21, 20), Date.UTC(2027, 0, 16, 9, 0));
  assert.equal(p?.side, 'left');
  assert.equal(p?.see[0].kind, 'shade');
  const when = p!.see[0].at;
  assert.ok(when > Date.UTC(2027, 0, 16, 3) && when < Date.UTC(2027, 0, 16, 9), new Date(when).toISOString());
  // dark from take-off to landing: no side to give
  assert.equal(windowPick(at(LHR, [41.3, 2.08]), Date.UTC(2027, 0, 15, 20, 0), Date.UTC(2027, 0, 15, 22, 0)), null);
});
