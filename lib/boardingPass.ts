/**
 * Reads the barcode on a boarding pass (Oliver 25 Dec: "scanning the boarding pass is a great idea"). Paper, phone and
 * Wallet passes all carry the same line of text (IATA's bar coded boarding pass), as PDF417, Aztec or QR. It holds the
 * route, flight, day of the year, seat and booking code, but no times. The passenger's name is in it too: it is never
 * kept. Pure, so it can be tested (lib/__tests__/flightFeatures.test.ts).
 */
export interface PassLeg {
  fromCode: string;
  toCode: string;
  /** "BA 117" */
  carrier: string;
  /** YYYY-MM-DD */
  date: string;
  seat?: string;
  cabin?: 'First' | 'Business' | 'Premium economy' | 'Economy';
  bookingRef?: string;
}

const CABIN: Record<string, PassLeg['cabin']> = {};
for (const c of 'FAP') CABIN[c] = 'First';
for (const c of 'CJDIZR') CABIN[c] = 'Business';
for (const c of 'WE') CABIN[c] = 'Premium economy';
for (const c of 'YBHKLMNOQSTUVXG') CABIN[c] = 'Economy';

/** day 359 -> the date nearest today with that day of the year (a pass is for now, or a stub from the last trip) */
function dateOf(day: number, now: Date, yearDigit?: number): string | null {
  if (!(day >= 1 && day <= 366)) return null;
  let best: { t: number; iso: string } | null = null;
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  for (let y = now.getFullYear() - 9; y <= now.getFullYear() + 1; y++) {
    if (yearDigit != null) {
      if (y % 10 !== yearDigit) continue;
    } else if (Math.abs(y - now.getFullYear()) > 1) continue;
    const d = new Date(Date.UTC(y, 0, day));
    if (d.getUTCFullYear() !== y) continue;
    const t = Math.abs(d.getTime() - today);
    if (!best || t < best.t) best = { t, iso: d.toISOString().slice(0, 10) };
  }
  return best?.iso ?? null;
}

/** null when the barcode isn't a boarding pass */
export function parseBoardingPass(raw: string | null | undefined, now = new Date()): PassLeg[] | null {
  const s = (raw || '').replace(/^\s+/, '');
  const count = Number(s[1]);
  if (!/^[MS][1-4]/.test(s) || s.length < 58) return null;
  const legs: PassLeg[] = [];
  let at = 23;
  let issue: { year: number; day: number } | null = null;
  for (let i = 0; i < count; i++) {
    const m = s.slice(at, at + 37);
    if (m.length < 35) break;
    const from = m.slice(7, 10);
    const to = m.slice(10, 13);
    const air = m.slice(13, 16).trim();
    const num = m.slice(16, 21).trim().replace(/^0+(?=\d)/, '');
    const day = Number(m.slice(21, 24));
    if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to) || !/^[A-Z0-9]{2,3}$/.test(air) || !/^\d{1,4}[A-Z]?$/.test(num)) break;
    const size = parseInt(m.slice(35, 37), 16) || 0;
    const extra = s.slice(at + 37, at + 37 + size);
    if (i === 0 && extra[0] === '>') {
      // version, block size, then: 3 letters, and when the pass was issued (last digit of the year, day of the year)
      const block = extra.slice(4, 4 + (parseInt(extra.slice(2, 4), 16) || 0));
      const iss = /^\d{4}$/.test(block.slice(3, 7)) ? block.slice(3, 7) : null;
      if (iss) issue = { year: Number(iss[0]), day: Number(iss.slice(1)) };
    }
    // flown in the year it was issued, or the next one when the day has already gone by (issued 30 Dec, flown 2 Jan)
    const digit = issue ? (day + 5 >= issue.day ? issue.year : (issue.year + 1) % 10) : undefined;
    const date = dateOf(day, now, digit) ?? dateOf(day, now);
    if (!date) break;
    const seat = m.slice(25, 29).trim().replace(/^0+/, '');
    const pnr = m.slice(0, 7).trim();
    legs.push({
      fromCode: from,
      toCode: to,
      carrier: `${air} ${num}`,
      date,
      seat: /^\d{1,3}[A-Z]$/.test(seat) ? seat : undefined,
      cabin: CABIN[m[24]],
      bookingRef: /^[A-Z0-9]{5,7}$/.test(pnr) ? pnr : undefined,
    });
    at += 37 + size;
  }
  return legs.length ? legs : null;
}
