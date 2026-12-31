import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-ignore node --test reads the .ts file directly
import { fromAdsbLol, heardSince, liveOn, liveWait, thisFlightOnly } from '../planeLive.ts';

const T = 1_798_643_271_501;
const row = { flight: 'MXY1677 ', r: 'N230BZ', alt_baro: 3650, gs: 255, track: 180.45, baro_rate: -2384, squawk: '7700', nav_altitude_mcp: 3008, lat: 28.331, lon: -81.188, seen_pos: 0.017 };

test('a plane coming down, as adsb.lol sends it', () => {
  const p = fromAdsbLol(row, T)!;
  assert.deepEqual([p.altM, p.kmh, p.track, p.climbM, p.aimM, p.callsign, p.reg], [1113, 472, 180, -727, 917, 'MXY1677', 'N230BZ']);
  assert.equal(p.squawk, undefined); // an emergency is never told by a number
});
test('old news, or none, says nothing', () => {
  assert.equal(fromAdsbLol({ ...row, seen_pos: 200 }, T), null);
  assert.equal(fromAdsbLol(undefined, T), null);
});
test('the next look keeps which plane it is and lengthens the way flown', () => {
  const had = { ...fromAdsbLol(row, T)!, type: 'BCS3', built: 2023, turn: 'left' as const, trail: [[28.5, -81.188]] as [number, number][], profile: [[T / 60000 - 2, 2000, 500], [T / 60000 - 0.1, 1200, 480]] as [number, number, number][] };
  const p = liveOn(had, fromAdsbLol({ ...row, alt_baro: 3000, lat: 28.3 }, T + 10_000)!)!;
  assert.equal(p.built, 2023);
  assert.equal(p.turn, undefined); // it has stopped turning
  assert.equal(p.trail!.length, 2);
  assert.equal(p.profile![p.profile!.length - 1][1], p.altM);
});
test('another plane with the same call sign is not taken for ours', () => {
  const had = fromAdsbLol(row, T)!;
  assert.equal(liveOn(had, fromAdsbLol({ ...row, lat: 45 }, T + 10_000)!), null);
  assert.equal(liveOn(had, fromAdsbLol({ ...row, r: 'N999ZZ' }, T + 10_000)!), null);
  assert.equal(liveOn(had, had), null);
});
test('looks often when it changes, seldom at cruise or when saving data', () => {
  const p = fromAdsbLol(row, T)!;
  const level = { ...p, climbM: 0, turn: undefined };
  assert.equal(liveWait(p, 700, false), 30_000);
  assert.equal(liveWait(p, 900, false), 60_000);
  assert.equal(liveWait(level, 700, false), 60_000);
  assert.equal(liveWait(level, 2000, false), 300_000);
  assert.equal(liveWait(level, 8000, false), 300_000);
  // just opened: quick wherever it is
  assert.equal(liveWait(level, 8000, false, 500, true), 30_000);
  assert.equal(liveWait(level, 150, false, 200), 30_000);
  assert.equal(liveWait(p, 900, true), 60_000);
  assert.equal(liveWait(level, 8000, true), 300_000);
  // the free looks run low: further apart, never stopped
  assert.equal(liveWait(p, 900, false, 200), 60_000);
  assert.equal(liveWait(p, 900, false, 100), 120_000);
  assert.equal(liveWait(p, 900, false, 40), 300_000);
});
test('a page open the whole way uses what a day allows, and has looks left for landing', () => {
  const p = fromAdsbLol(row, T)!;
  const fly = (km: number) => {
    let left = km, used = 0, atDescent = 0, slowestDown = 0;
    while (left > 5 && used < 2000) {
      const down = left < 250, up = km - left < 300;
      if (down && !atDescent) atDescent = used;
      const ms = liveWait({ ...p, turn: undefined, climbM: down ? -500 : up ? 500 : 0 }, left, false, 500 - used, used < 4);
      if (down) slowestDown = Math.max(slowestDown, ms);
      left -= ((down || up ? 600 : 900) * ms) / 3_600_000;
      used++;
    }
    return { used, atDescent, slowestDown };
  };
  const bkk = fly(9600), sin = fly(10900), short = fly(1500);
  console.log('looks: Bangkok', bkk, 'Singapore', sin, 'short', short);
  assert.ok(sin.used < 280 && sin.slowestDown === 30_000, JSON.stringify(sin));
  assert.ok(short.used < 130, JSON.stringify(short));
});
test("the plane's flight before this one is left out", () => {
  const del = { lat: 28.56, lng: 77.1 }, now = { ...fromAdsbLol(row, T)!, lat: 51.6, lng: 1 };
  // London, out over Germany and Turkey, unheard, then back the same way (VS301, 30 Dec 2026)
  const trail: [number, number][] = [[51.5, -0.4], [50, 10], [40, 40], [41, 41], [50, 11], [51.6, 1]];
  const p = thisFlightOnly({ ...now, trail, profile: [[T / 60000 - 1200, 9000, 900], [T / 60000 - 300, 11000, 900]] }, del);
  assert.deepEqual(p.trail, trail.slice(3));
  assert.equal(p.profile!.length, 1);
  // one flight only, first heard at take-off or half way: nothing is cut
  const one = { ...now, trail: [[28.6, 77], [40, 41], [51.6, 1]] as [number, number][] };
  assert.equal(thisFlightOnly(one, del), one);
  const late = { ...now, trail: [[40, 41], [50, 11], [51.6, 1]] as [number, number][] };
  assert.equal(thisFlightOnly(late, del), late);
});

test('the server\'s older line never wipes the minutes this phone heard after it (QF2, 31 Dec 2026)', () => {
  const row = (m: number) => [m, 10000, 900] as [number, number, number];
  assert.deepEqual(heardSince([row(0), row(3)], [row(0), row(3), row(3.5), row(4), row(5), row(30)])?.map((r) => r[0]), [0, 3, 4, 5, 30]);
  assert.deepEqual(heardSince([row(0), row(33)], [row(0), row(30)])?.map((r) => r[0]), [0, 33]);
  assert.equal(heardSince(undefined, [row(1)])?.length, 1);
  assert.equal(heardSince([row(1)], undefined)?.length, 1);
  assert.equal(heardSince(undefined, undefined), undefined);
});
