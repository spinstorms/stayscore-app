import assert from 'node:assert/strict';
import { test } from 'node:test';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (s, c, n) => (/^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? n(`${s}.ts`, c) : n(s, c)) });
const { parseBooking } = await import('../bookingImport.ts' as string);
const { airportsWritten } = await import('../bookingAirports.ts' as string);
const now = new Date('2026-12-31T12:00:00Z');
/** "JQ87 SIN-DPS 2027-01-01 19:25-22:15" for each flight found. All names and references here are made up. */
const read = (x: string) => parseBooking(x, [], 'test', now).filter((i: any) => i.kind === 'transport').map((l: any) => `${(l.code || l.mode).replace(' ', '')} ${l.fromCode ?? '?'}-${l.toCode ?? '?'} ${l.date ?? '?'} ${l.departTime ?? '?'}-${l.arriveTime ?? '?'}`);
const codes = (x: string) => airportsWritten(x).map((a: { code: string }) => a.code);

test('Jetstar: ordinary words and money are not airports (Oliver, 31 Dec 2026)', () => {
  const mail = `Fwd: Jetstar Flight Itinerary for (Booking ref# QTX4RB) JQ87 01/01/2027
SCAN THIS BARCODE AT OUR AIRPORT KIOSKS:
[image: Jetstar]
*This is not a boarding pass*
Your Flight Itinerary
*Itinerary issue date: *
30 Dec 2026
Passenger Details
Name MR SAM EXAMPLE
Australia
Payment of $138.82 AUD received
Check-in options
Check in online, opens 48 hours before your flight.
Your flights Booking date: 30 Dec 2026
Date Flight number Departing Arriving
Fri 01 Jan 2027
7:25pm / 19:25
Change/Refund Flight
JQ87
Airbus A321neo
Fare: Economy Stand by
Flight duration:
2hr 50min
Singapore
Fri 01 Jan 2027
7:25pm / 19:25
Changi Airport - Terminal 2
Denpasar
Fri 01 Jan 2027
10:15pm / 22:15
Ngurah Rai Airport
Passenger: Seat: Carry-on Baggage: Checked Baggage:
Operated by: Jetstar Airways
Intra Asia check-in times
Flight #1: Singapore > Denpasar
the Montreal or Warsaw Convention may govern and limit liability
GPO Box 4713 Melbourne, VIC 3001 AUSTRALIA`;
  assert.deepEqual(read(mail), ['JQ87 SIN-DPS 2027-01-01 19:25-22:15']);
  const [l] = parseBooking(mail, [], 'test', now);
  assert.equal(l.duration, '2h 50m'); assert.equal(l.terminal, '2'); assert.equal(l.bookingRef, 'QTX4RB');
  // the same mail as one line per cell, all in one row
  assert.deepEqual(read(mail.replace(/\n/g, ' ').replace('KIOSKS:', 'KIOSKS:\n')), ['JQ87 SIN-DPS 2027-01-01 19:25-22:15']);
});

test('British Airways, there and back', () => {
  assert.deepEqual(read(`Your booking is confirmed\nBooking reference: ABC2DE\nOutbound\nBA0015 British Airways | Economy\n21 Jan 2027 21:10 London Heathrow (LHR) Terminal 5\n22 Jan 2027 18:10 Singapore Changi (SIN) Terminal 1\nInbound\nBA0016 British Airways | Economy\n30 Jan 2027 23:15 Singapore Changi (SIN) Terminal 1\n31 Jan 2027 05:25 London Heathrow (LHR) Terminal 5`), ['BA0015 LHR-SIN 2027-01-21 21:10-18:10', 'BA0016 SIN-LHR 2027-01-30 23:15-05:25']);
});

test('a table row: date, flight, route, times', () => {
  assert.deepEqual(read(`Thank you for flying Thai Airways\nDate Flight From To Departs Arrives\n14 Jan 2027 TG 917 London Heathrow Bangkok Suvarnabhumi 21:35 16:00\n28 Jan 2027 TG 916 Bangkok Suvarnabhumi London Heathrow 13:20 19:45`), ['TG917 LHR-BKK 2027-01-14 21:35-16:00', 'TG916 BKK-LHR 2027-01-28 13:20-19:45']);
});

test('the route above the flight number', () => {
  assert.deepEqual(read(`Emirates e-ticket\nDubai (DXB) to Malé (MLE)\nSat 16 Jan 2027\n10:20 - 15:30\nFlight EK 656\nSeat 24A\n\nMalé (MLE) to Dubai (DXB)\nSat 23 Jan 2027\n22:35 - 01:50\nFlight EK 659`), ['EK656 DXB-MLE 2027-01-16 10:20-15:30', 'EK659 MLE-DXB 2027-01-23 22:35-01:50']);
});

test('codes in a pair, with arrows, dashes or "to"', () => {
  assert.deepEqual(read('QR 836 DOH → BKK 14 Jan 2027 02:25 13:05'), ['QR836 DOH-BKK 2027-01-14 02:25-13:05']);
  assert.deepEqual(read('Flight FR2437\nSTN - AGP\n12 Feb 2027 06:30 10:20'), ['FR2437 STN-AGP 2027-02-12 06:30-10:20']);
  assert.deepEqual(read('PG 103 BKK to USM on 15 Jan 2027, departs 06:00, arrives 07:05'), ['PG103 BKK-USM 2027-01-15 06:00-07:05']);
});

test('easyJet, Ryanair and AirAsia wording', () => {
  assert.deepEqual(read(`EJ booking K5TEST\nFlight U28021\nLondon Gatwick to Barcelona\nDep Fri 5 Mar 2027 07:05\nArr Fri 5 Mar 2027 10:15\nBag drop closes 06:20`), ['U28021 LGW-BCN 2027-03-05 07:05-10:15']);
  assert.deepEqual(read(`Your AirAsia booking\nFD 3437\nBangkok - Don Mueang (DMK) 09:15 Mon 18 Jan 2027\nKrabi (KBV) 10:35 Mon 18 Jan 2027`), ['FD3437 DMK-KBV 2027-01-18 09:15-10:35']);
});

test('American times, and a check-in time before the flight', () => {
  assert.deepEqual(read(`Delta confirmation HZTEST\nDL 1\nNew York JFK\n7:30 PM\nSun, Jan 17, 2027\nLondon Heathrow\n7:40 AM\nMon, Jan 18, 2027`), ['DL1 JFK-LHR 2027-01-17 19:30-07:40']);
  assert.deepEqual(read(`SQ 322\nCheck-in opens 20:00\nSingapore to London Heathrow\n12 Apr 2027\nBoarding 22:45\nDeparts 23:45\nArrives 06:05`), ['SQ322 SIN-LHR 2027-04-12 23:45-06:05']);
});

test('a connection is two flights', () => {
  assert.deepEqual(read(`Booking LO TEST22\nLO 492 Tromsø (TOS) - Warsaw Chopin (WAW) 20 Feb 2027 13:35 16:55\nLO 281 Warsaw Chopin (WAW) - London Heathrow (LHR) 20 Feb 2027 18:10 20:00`), ['LO492 TOS-WAW 2027-02-20 13:35-16:55', 'LO281 WAW-LHR 2027-02-20 18:10-20:00']);
});

test('what cannot be read is left open, never guessed', () => {
  // no route in the words: it is looked up by the flight number later
  assert.deepEqual(read('Your flight VN 207 on 3 March 2027 departs at 09:00. WE CAN SEE YOU AT THE GATE AND PAY FOR ANY BAG YOU ADD.'), ['VN207 ?-? 2027-03-03 09:00-?']);
  assert.deepEqual(codes('SCAN THIS BARCODE AT OUR AIRPORT KIOSKS'), []);
  assert.deepEqual(codes('$138.82 AUD, 200 USD (EUR), CAN WE HELP, MR SAM EXAMPLE, PEN AND PAPER'), []);
  assert.deepEqual(codes('Singapore Airlines, Bangkok time, the Montreal or Warsaw Convention, a nice place, split the bill'), []);
});

test('the plane, a terminal and a time are not flight numbers', () => {
  assert.deepEqual(read('Flight BA15 on an Airbus A380, Boeing 777\nLHR to SIN, 21 Jan 2027\nT5 21:10, flight lands at T1 18:10'), ['BA15 LHR-SIN 2027-01-21 21:10-18:10']);
});

test('places by name alone, whatever the airport calls itself', () => {
  assert.deepEqual(codes('Singapore\nChangi Airport - Terminal 2\nDenpasar\nNgurah Rai Airport'), ['SIN', 'DPS']);
  assert.deepEqual(codes('From: Tokyo Haneda\nTo: Osaka Itami'), ['HND', 'ITM']);
  assert.deepEqual(codes('Paris Orly to Nice (NCE)'), ['ORY', 'NCE']);
  assert.deepEqual(codes('Nice\nRome Fiumicino'), ['NCE', 'FCO']);
  assert.deepEqual(codes('São Paulo to Buenos Aires').length, 2);
  assert.deepEqual(codes('SIN 19:25\nDPS 22:15'), ['SIN', 'DPS']);
  assert.deepEqual(codes('BKK to DMK'), ['BKK', 'DMK']);
});
