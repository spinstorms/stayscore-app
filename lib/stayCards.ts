/** minutes ahead of UTC on that day (zoneOffsetMinutes in lib/airports.ts), given in so this file can be tested alone */
type Offset = (zone: string, at: Date) => number;

/** "2026-01-15" at this hour on the hotel's own clock, as a moment */
export function hotelMoment(day: string, hour: number, zone: string | null | undefined, off: Offset): number {
  const plain = Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00Z`);
  if (!zone) return new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).getTime();
  const guess = plain - off(zone, new Date(plain)) * 60000;
  return plain - off(zone, new Date(guess)) * 60000;
}

/** When each stay's cards come up: check-in day from 08:00 (after you land, if you fly in that day), each full day at 10:00, the last
 * morning at 08:00. `landings` are the flights' landing times; only one around the first day is you arriving, not the flight home. */
export function stayCardTimes(r: { checkIn: string; checkOut: string; nights: number }, zone: string | null | undefined, landings: number[], off: Offset): { kind: 'checkin' | 'stay'; night: number; startAt: number; targetAt: number }[] {
  const inAt = hotelMoment(r.checkIn, 15, zone, off), outAt = hotelMoment(r.checkOut, 11, zone, off);
  if (!Number.isFinite(inAt) || !Number.isFinite(outAt) || outAt <= inAt) return [];
  const dayStart = hotelMoment(r.checkIn, 0, zone, off);
  // the flight keeps the Lock Screen until two hours after it lands, as in startStayLiveIfDue
  const landed = Math.max(0, ...landings.filter((x) => x > dayStart - 6 * 3600000 && x < Math.min(outAt, dayStart + 30 * 3600000))) + 2 * 3600000;
  const first = Math.max(hotelMoment(r.checkIn, 8, zone, off), landed);
  const out: ReturnType<typeof stayCardTimes> = [];
  if (first < inAt) out.push({ kind: 'checkin', night: 1, startAt: first, targetAt: inAt });
  else if (first < outAt - 3 * 3600000 && first < dayStart + 30 * 3600000) out.push({ kind: 'stay', night: 1, startAt: first, targetAt: outAt });
  for (let k = 1; k <= r.nights; k++) {
    const day = new Date(Date.parse(`${r.checkIn}T00:00:00Z`) + k * 86400000).toISOString().slice(0, 10);
    const last = k === r.nights;
    out.push({ kind: 'stay', night: last ? r.nights : k + 1, startAt: hotelMoment(day, last ? 8 : 10, zone, off), targetAt: outAt });
  }
  return out.filter((c, i) => i === 0 || c.startAt > out[0].startAt + 6 * 3600000);
}
