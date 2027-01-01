import { airportTimeZone, estimateFlightMinutes, localTimeToDate } from './airports';
import { airportMarks, airportsOf } from './bookingAirports';
/**
 * Reads booking confirmations (email text, a shared PDF's text, text recognised in a screenshot, or calendar
 * events) and pulls out flights, boats / seaplanes / trains / transfers and hotel stays.
 *
 * Runs entirely on the phone: nothing is sent anywhere. Only what is actually written in the booking is used; a
 * field that can't be read is left empty for the traveller to fill in.
 */
import type { Hotel } from './types';
import type { TransportMode } from './tripExport';

export interface ImportedLeg {
  kind: 'transport';
  mode: TransportMode;
  /** e.g. "QR 836" for flights, operator name for boats / transfers */
  code?: string;
  carrier?: string;
  fromCode?: string;
  toCode?: string;
  fromName?: string;
  toName?: string;
  /** local date YYYY-MM-DD */
  date?: string;
  /** local time HH:mm */
  departTime?: string;
  arriveTime?: string;
  arriveDate?: string;
  /** e.g. "2h 15m", worked out from the times and airport time zones */
  duration?: string;
  bookingRef?: string;
  seat?: string;
  terminal?: string;
  source: string;
}

export interface ImportedStay {
  kind: 'stay';
  hotelName: string;
  checkIn?: string;
  checkOut?: string;
  nights?: number;
  bookingRef?: string;
  /** as written in the confirmation, e.g. "Deluxe King Room" */
  roomType?: string;
  /** e.g. "2 adults, 1 child" or "2 guests" */
  guests?: string;
  /** the total with its currency, as written, e.g. "£1,240.00" */
  price?: string;
  /** the site or programme it was booked through, when the confirmation names one (Booking.com, Expedia, ...) */
  bookedVia?: string;
  hotelPhone?: string;
  hotelAddress?: string;
  /** StayOdds hotel this booking matched, when the name is a confident match */
  hotelId?: string;
  source: string;
}

export type ImportedItem = ImportedLeg | ImportedStay;

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6,
  jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11,
  dec: 12, december: 12,
};

const pad = (n: number) => String(n).padStart(2, '0');

function isoDate(y: number, m: number, d: number): string | undefined {
  if (!(m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2000 && y <= 2100)) return undefined;
  return `${y}-${pad(m)}-${pad(d)}`;
}

function guessYear(m: number, d: number, now = new Date()): number {
  // bookings are for the future: a date that has already passed this year means next year
  const y = now.getFullYear();
  const candidate = new Date(y, m - 1, d);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return candidate < yesterday ? y + 1 : y;
}

const WEEKDAY = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** "Wed 30 Dec": the weekday in front says which year. Read on 1 January it became next December, a year after its own check-out (1 Jan 2027) */
function yearOf(text: string, index: number, m: number, d: number, now: Date): number {
  const y = guessYear(m, d, now);
  const w = WEEKDAY.indexOf(/\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s*(?:the\s+)?$/i.exec(text.slice(Math.max(0, index - 16), index))?.[1].toLowerCase() ?? '');
  return w < 0 ? y : [y, y - 1, y + 1].find((n) => new Date(Date.UTC(n, m - 1, d)).getUTCDay() === w) ?? y;
}

/** Every date written in the text, in order, with the position it was found at. */
export function findDates(text: string, now = new Date()): { iso: string; index: number }[] {
  const out: { iso: string; index: number }[] = [];
  /** dates written without a year */
  const guessed = new Set<number>();
  const push = (iso: string | undefined, index: number, guess = false) => {
    if (!iso || out.some((o) => o.index === index)) return;
    out.push({ iso, index });
    if (guess) guessed.add(index);
  };
  let m: RegExpExecArray | null;
  // 2027-10-10
  const reIso = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g;
  while ((m = reIso.exec(text))) push(isoDate(+m[1], +m[2], +m[3]), m.index);
  // 10 Oct 2027, 10 October, Sat 10 Oct 2027, 10OCT27, 10-Oct-2027
  const reDmy = /\b(\d{1,2})(?:st|nd|rd|th)?[\s\-\/.]?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[a-z]*\.?,?[\s\-\/.]?(\d{4}|\d{2}(?![:.h]\d{2}))?(?![\d:])/gi;
  while ((m = reDmy.exec(text))) {
    const d = +m[1];
    const mo = MONTHS[m[2].toLowerCase().slice(0, m[2].toLowerCase().startsWith('sept') ? 4 : 3)] ?? MONTHS[m[2].toLowerCase()];
    let y = m[3] ? +m[3] : yearOf(text, m.index, mo, d, now);
    if (y < 100) y += 2000;
    push(isoDate(y, mo, d), m.index, !m[3]);
  }
  // October 10, 2027 / Oct 10
  const reMdy = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?(?![\d:])/gi;
  while ((m = reMdy.exec(text))) {
    const key = m[1].toLowerCase();
    const mo = MONTHS[key] ?? MONTHS[key.slice(0, 3)];
    const d = +m[2];
    const y = m[3] ? +m[3] : yearOf(text, m.index, mo, d, now);
    push(isoDate(y, mo, d), m.index, !m[3]);
  }
  // 10/10/2027 (day first, as in the UK and most of the world, unless the first number can't be a day)
  const reNum = /\b(\d{1,2})[\/.](\d{1,2})[\/.](20\d{2})\b/g;
  while ((m = reNum.exec(text))) {
    let d = +m[1];
    let mo = +m[2];
    if (mo > 12 && d <= 12) [d, mo] = [mo, d];
    push(isoDate(+m[3], mo, d), m.index);
  }
  out.sort((a, b) => a.index - b.index);
  // "30 Dec to 3 Jan" read on 1 January: the first is the December just gone, not the one a year after the second
  for (let i = out.length - 2; i >= 0; i--) {
    const a = out[i], b = out[i + 1];
    if (guessed.has(a.index) && b.index - a.index < 200 && Date.parse(a.iso) - Date.parse(b.iso) > 300 * 86400000) a.iso = `${+a.iso.slice(0, 4) - 1}${a.iso.slice(4)}`;
  }
  return out;
}

/** Times like 14:30, 2:30 pm, 1430h. */
export function findTimes(text: string): { hhmm: string; index: number }[] {
  const out: { hhmm: string; index: number }[] = [];
  let m: RegExpExecArray | null;
  const re = /\b([01]?\d|2[0-3])[:.h]([0-5]\d)\s*(am|pm|a\.m\.|p\.m\.)?(?!\d)/gi;
  while ((m = re.exec(text))) {
    let h = +m[1];
    const ap = (m[3] || '').toLowerCase().replace(/\./g, '');
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    out.push({ hhmm: `${pad(h)}:${m[2]}`, index: m.index });
  }
  return out;
}

// Airline codes are two characters; a few common ones are listed so "QR836" is not mistaken for something else.
const FLIGHT_RE = /\b([A-Z][A-Z0-9]|[A-Z0-9][A-Z])\s?-?\s?(\d{1,4})\b/g;

const KNOWN_AIRLINES: Record<string, string> = {
  QR: 'Qatar Airways', EK: 'Emirates', EY: 'Etihad', BA: 'British Airways', VS: 'Virgin Atlantic', SQ: 'Singapore Airlines',
  CX: 'Cathay Pacific', TG: 'Thai Airways', GA: 'Garuda Indonesia', MH: 'Malaysia Airlines', JL: 'Japan Airlines',
  NH: 'ANA', KE: 'Korean Air', OZ: 'Asiana', LH: 'Lufthansa', AF: 'Air France', KL: 'KLM', TK: 'Turkish Airlines',
  UA: 'United', AA: 'American Airlines', DL: 'Delta', AC: 'Air Canada', QF: 'Qantas', NZ: 'Air New Zealand',
  UL: 'SriLankan', AI: 'Air India', '6E': 'IndiGo', FZ: 'flydubai', WY: 'Oman Air', SV: 'Saudia', IB: 'Iberia',
  AY: 'Finnair', SK: 'SAS', LX: 'SWISS', OS: 'Austrian', EI: 'Aer Lingus', U2: 'easyJet', FR: 'Ryanair', W6: 'Wizz Air',
  AK: 'AirAsia', FD: 'Thai AirAsia', QZ: 'Indonesia AirAsia', JQ: 'Jetstar', TR: 'Scoot', VN: 'Vietnam Airlines',
  VJ: 'VietJet', '3K': 'Jetstar Asia', GK: 'Jetstar Japan', LS: 'Jet2', TP: 'TAP Air Portugal', LO: 'LOT', A3: 'Aegean', DY: 'Norwegian', VY: 'Vueling', WN: 'Southwest', B6: 'JetBlue', AS: 'Alaska Airlines',
  HA: 'Hawaiian Airlines', LA: 'LATAM', ET: 'Ethiopian', MS: 'EgyptAir', RJ: 'Royal Jordanian', KQ: 'Kenya Airways', UX: 'Air Europa', SN: 'Brussels Airlines', BT: 'airBaltic', HU: 'Hainan Airlines', JX: 'Starlux', '5J': 'Cebu Pacific',
  VZ: 'Thai Vietjet', DD: 'Nok Air', SL: 'Thai Lion Air', OD: 'Batik Air Malaysia', JT: 'Lion Air', VA: 'Virgin Australia', PR: 'Philippine Airlines', CI: 'China Airlines', BR: 'EVA Air', CA: 'Air China', MU: 'China Eastern',
  CZ: 'China Southern', HX: 'Hong Kong Airlines', PG: 'Bangkok Airways', Q2: 'Maldivian', '8Q': 'Maldivian', ID: 'Batik Air',
};

/** two letters that are an ordinary word in front of a number: "at 1925", "to 2026", "Flight no 87" */
const WORD_CODES = new Set(['TO', 'AT', 'ON', 'IN', 'BY', 'OF', 'OR', 'NO', 'AM', 'PM', 'MR', 'RE', 'WE', 'IS', 'IT', 'AS', 'HA', 'LA', 'ID', 'DD']);
function looksLikeFlightCode(text: string, index: number, code: string, num: string, all: string): boolean {
  const before = text.slice(Math.max(0, index - 22), index), after = text.slice(index + all.length, index + all.length + 3);
  // the plane ("Airbus A321", "Boeing 737"), a terminal beside a time ("T2 19:25"), a time ("AT 19:25")
  if (/(?:airbus|boeing|aircraft|embraer)[\s:]*$/i.test(before) || (code === 'A3' && /^[1-58]\d$/.test(num) && !/aegean/i.test(text)) || /^T\d$/.test(code)) return false;
  if (/^[:.]\d/.test(after)) return false;
  // a code is written in capitals; "qr836" typed in one go is one too, "id 2027" is not
  if (text.slice(index, index + 2) !== code && all.length !== code.length + num.length) return false;
  if (WORD_CODES.has(code) && all.length !== code.length + num.length && !/flight\s*(?:number|no\.?)?\s*:?\s*$/i.test(before)) return false;
  if (KNOWN_AIRLINES[code]) return true;
  // otherwise only when the word "flight" is close by
  return /flight|flt|vuelo|vol\b|flug/i.test(text.slice(Math.max(0, index - 60), index + 60)) && num.length >= 2 && !/^\d+$/.test(code);
}

function nearest<T extends { index: number }>(list: T[], index: number, maxDistance = 400, after = false): T | undefined {
  let best: T | undefined;
  let bestD = Infinity;
  for (const x of list) {
    const d = x.index - index;
    if (after && d < -40) continue;
    const ad = Math.abs(d);
    if (ad < bestD && ad <= maxDistance) {
      best = x;
      bestD = ad;
    }
  }
  return best;
}

const REF_WORDS = new Set(['REFERENCE', 'NUMBER', 'CONFIRMED', 'BOOKING', 'RESERVATION', 'LOCATOR', 'DETAILS', 'CODE']);

function bookingRefNear(text: string): string | undefined {
  const re = /(?:booking|confirmation|reservation|record locator|PNR|reference|ref\.?|conf\.?)\s*(?:reference|number|no\.?|code|#)?\s*[:#]?\s*([A-Z0-9]{5,10})\b/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const v = m[1].toUpperCase();
    if (REF_WORDS.has(v)) continue;
    if (/\d/.test(v) || /^[A-Z]{6}$/.test(m[1])) return v;
  }
  return undefined;
}

/** "2h 15m" from local departure/arrival times and both airports' time zones. */
export function flightDuration(date?: string, dep?: string, arr?: string, from?: string, to?: string): string | undefined {
  const fz = airportTimeZone(from);
  const tz = airportTimeZone(to);
  if (!date || !dep || !arr || !fz || !tz) return undefined;
  const d = localTimeToDate(date, dep, fz);
  let a = localTimeToDate(date, arr, tz);
  if (!d || !a) return undefined;
  while (a.getTime() <= d.getTime()) a = new Date(a.getTime() + 86400000);
  const mins = Math.round((a.getTime() - d.getTime()) / 60000);
  if (mins <= 0 || mins > 20 * 60) return undefined;
  return `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, '0')}m`;
}

/** a time that is not the plane's own: check-in, bag drop, boarding, when the email was written */
const OTHER_TIME = /(?:board\w*|check-?\s?in|gate\s+(?:clos|open)\w*|bag(?:gage)?\s+drop|clos\w*|issued?|booked|sent|wrote)[^\n]{0,24}$/i;

function parseFlights(text: string, source: string, now: Date): ImportedLeg[] {
  const upper = text.toUpperCase();
  const dates = findDates(text, now);
  const times = findTimes(text)
    .filter((x) => !OTHER_TIME.test(text.slice(Math.max(0, x.index - 40), x.index)))
    // "7:25pm / 19:25" is one time said twice
    .filter((x, i, all) => !(i && all[i - 1].hhmm === x.hhmm && x.index - all[i - 1].index < 14));
  // every flight number first, so each one only reads the text up to the next flight
  const hits: { code: string; num: string; index: number }[] = [];
  let m: RegExpExecArray | null;
  FLIGHT_RE.lastIndex = 0;
  while ((m = FLIGHT_RE.exec(upper))) if (looksLikeFlightCode(text, m.index, m[1], m[2], m[0])) hits.push({ code: m[1], num: m[2], index: m.index });
  if (!hits.length) return [];
  const places = airportMarks(text);
  const within = <T,>(list: T[], at: (x: T) => number, a: number, b: number) => list.filter((x) => at(x) >= a && at(x) < b);
  const ends = (a: number, b: number) => {
    const p = airportsOf(within(places, (x) => x.at, a, b));
    const to = p.findIndex((x) => x.code !== p[0]?.code);
    return to > 0 ? [p[to - 1], p[to]] : p.slice(0, 1);
  };
  const firstBefore = ends(Math.max(0, hits[0].index - 240), hits[0].index).length === 2;
  const lastAfter = ends(hits[hits.length - 1].index, hits[hits.length - 1].index + 400).length === 2;
  // some airlines write the route above the flight number, most of them after it
  const above = firstBefore && !lastAfter;
  const found: (ImportedLeg & { sure: number })[] = [];
  for (let h = 0; h < hits.length; h++) {
    const { code, num } = hits[h];
    const start = hits[h].index;
    const end = h + 1 < hits.length ? hits[h + 1].index : Math.min(text.length, start + 400);
    const prevEnd = Math.max(h > 0 ? hits[h - 1].index + 6 : 0, start - 240);
    let from = start, till = end;
    let route = ends(start, end);
    const over = ends(prevEnd, start);
    if (over.length === 2 && (above || route.length < 2)) { route = over; from = prevEnd; till = above ? Math.min(end, start + 160) : end; }
    const [a, b] = route.length === 2 ? route : [undefined, undefined];
    const fromCode = a?.code, toCode = b?.code;
    const ownTimes = within(times, (x) => x.index, from, till);
    const t1 = ownTimes[0] ?? nearest(within(times, (x) => x.index, prevEnd, end), start, 200);
    const ownDates = within(dates, (x) => x.index, from, till);
    // the date of a table row stands in front of the flight; the one after its times belongs to the next row
    const ahead = within(dates, (x) => x.index, prevEnd, start).pop();
    const usual = estimateFlightMinutes(fromCode, toCode);
    const length = (t2: { hhmm: string }, d?: string) => minutesOf(flightDuration(d ?? '2027-01-01', t1?.hhmm, t2.hhmm, fromCode, toCode));
    const later = ownTimes.slice(1);
    // the landing time has to make sense for the distance (a check-in or boarding time does not)
    const t2 = usual ? later.find((x) => { const n = length(x, ownDates[0]?.iso ?? ahead?.iso); return n != null && n >= usual * 0.6 && n <= usual * 1.7 + 60; }) : later[0];
    const lastTime = (t2 ?? t1)?.index ?? end;
    const row = ahead && start - ahead.index < 40;
    const d = (ownDates[0] && (!ahead || ownDates[0].index <= lastTime + (row ? 0 : 30)) ? ownDates[0] : ahead) ?? nearest(within(dates, (x) => x.index, prevEnd, end), start, 400);
    if (!fromCode && !t1 && !d) continue;
    const windowText = upper.slice(start, end);
    const seat = windowText.match(/\bSEAT\s*:?\s*(\d{1,2}[A-K])\b/);
    const term = /\bTERMINAL\s*:?\s*([0-9A-Z]{1,2})\b/.exec(upper.slice(from, till));
    // under a landing place it is the terminal you land at
    const landsAt = term && b && from + term.index > b.at && b.at - (a?.end ?? b.at) > 12;
    found.push({
      sure: (fromCode ? 4 : 0) + (t1 ? 2 : 0) + (t2 ? 2 : 0) + (d ? 1 : 0),
      kind: 'transport',
      mode: 'flight',
      code: `${code} ${num}`,
      carrier: KNOWN_AIRLINES[code],
      fromCode,
      toCode,
      date: d?.iso,
      departTime: t1?.hhmm,
      arriveTime: t2?.hhmm,
      duration: flightDuration(d?.iso, t1?.hhmm, t2?.hhmm, fromCode, toCode),
      seat: seat?.[1],
      terminal: landsAt ? undefined : term?.[1],
      bookingRef: bookingRefNear(text),
      source,
    });
  }
  // the same flight in the subject, the heading and the table is one flight: the fullest wins. Twice in a booking
  // (there in June, again in July) stays two, when each has its own route and day
  const legs: ImportedLeg[] = [];
  for (const f of found) {
    const same = found.filter((x) => x.code === f.code);
    const best = same.reduce((p, q) => (q.sure > p.sure ? q : p));
    const own = f.fromCode && f.date && f.sure === best.sure && same.find((x) => x.date === f.date && x.fromCode === f.fromCode && x.sure === f.sure) === f;
    if (f !== best && !own) continue;
    const { sure: _, ...leg } = f;
    // what only the other mentions say
    for (const x of same) { leg.seat ??= x.seat; leg.date ??= x.date; leg.departTime ??= x.departTime; }
    legs.push(leg);
  }
  return legs;
}
const minutesOf = (x?: string) => { const m = /(\d+)h (\d+)m/.exec(x || ''); return m ? +m[1] * 60 + +m[2] : null; };

const MODE_WORDS: { mode: TransportMode; re: RegExp }[] = [
  { mode: 'seaplane', re: /\b(seaplane|sea\s?plane|float\s?plane|trans maldivian|TMA)\b/i },
  { mode: 'boat', re: /\b(speedboat|speed boat|ferry|fast boat|boat transfer|yacht|catamaran|launch|dhoni)\b/i },
  { mode: 'train', re: /\b(train|rail|shinkansen|eurostar|coach\s+\d+|carriage\s+\d+)\b/i },
  { mode: 'transfer', re: /\b(private (?:car|transfer|driver)|car transfer|chauffeur|limousine|taxi|pick-?up|airport transfer|drive)\b/i },
];

/** ride apps and ferry companies by name (Oliver, 28 Dec 2026: "import Grab and Uber and ferry times"). A ride app's name is also an ordinary
 *  word ("grab a towel", "bolt"), so it counts only as a name, beside a word about a ride */
const RIDE = /\b(ride|trip|pick(?:ed)?[- ]?up|drop(?:ped)?[- ]?off|driver|fare|receipt|booking|reserv\w+|car)\b/i;
const FIRMS: { mode: TransportMode; name: string; re: RegExp }[] = [
  { mode: 'transfer', name: 'Uber', re: /\bUber\b/ },
  { mode: 'transfer', name: 'Grab', re: /\bGrab(?:Car|Taxi|Van|Premium|SUV)?\b/ },
  { mode: 'transfer', name: 'Bolt', re: /\bBolt\b/ },
  { mode: 'transfer', name: 'Lyft', re: /\bLyft\b/ },
  { mode: 'transfer', name: 'Careem', re: /\bCareem\b/ },
  { mode: 'transfer', name: 'Gojek', re: /\bGojek\b/i },
  { mode: 'transfer', name: 'inDrive', re: /\binDrive\b/i },
  { mode: 'transfer', name: 'Blacklane', re: /\bBlacklane\b/i },
  { mode: 'transfer', name: 'Welcome Pickups', re: /\bWelcome Pickups\b/i },
  { mode: 'transfer', name: 'Addison Lee', re: /\bAddison Lee\b/i },
  { mode: 'boat', name: 'Lomprayah', re: /\bLomprayah\b/i },
  { mode: 'boat', name: 'Seatran', re: /\bSea ?tran(?: Discovery| Ferry)?\b/i },
  { mode: 'boat', name: 'Raja Ferry', re: /\bRaja Ferry\b/i },
  { mode: 'boat', name: 'Songserm', re: /\bSongserm\b/i },
  { mode: 'boat', name: 'Boonsiri', re: /\bBoonsiri\b/i },
  { mode: 'boat', name: 'Bundhaya', re: /\bBundhaya\b/i },
  { mode: 'boat', name: 'Blue Star Ferries', re: /\bBlue Star Ferries\b/i },
  { mode: 'boat', name: 'SeaJets', re: /\bSeajets\b/i },
  { mode: 'boat', name: 'Hellenic Seaways', re: /\bHellenic Seaways\b/i },
  { mode: 'boat', name: 'Jadrolinija', re: /\bJadrolinija\b/i },
  { mode: 'boat', name: 'Red Funnel', re: /\bRed Funnel\b/i },
  { mode: 'boat', name: 'Wightlink', re: /\bWightlink\b/i },
];
const PLACE_FROM = /^\s*(?:pick[- ]?up(?: (?:location|point|address|from))?|picked up(?: at| from)?|collected from|from|departure (?:port|pier|point|from)|departs? from|origin)\s*[:\-]?\s*(.*)$/i;
const PLACE_TO = /^\s*(?:drop[- ]?off(?: (?:location|point|address|at))?|dropped off(?: at)?|destination|to|arrival (?:port|pier|point|at)|arrives? at)\s*[:\-]?\s*(.*)$/i;
const AT_LINE = /^\s*(\d{1,2}[:.]\d{2}\s*(?:[ap]\.?m\.?)?)\s*[|·,\-]?\s*(.*)$/i;
/** a place, not a time, a price or another label */
const placeOf = (x: string | undefined) => {
  const v = (x ?? '').replace(AT_LINE, '$2').replace(/\s+/g, ' ').trim().replace(/[.,;]+$/, '');
  return v.length >= 3 && /[a-z\u00c0-\uffff]{2}/i.test(v) && !/^(?:on\b|time|date|location|address|point|code|your|the driver)\b|\d{1,2}[:.]\d{2}|[£$€฿]/i.test(v) ? v.slice(0, 60) : undefined;
};
/** the two ends as labelled ("Pick-up: Changi Airport"), the label on a line of its own, or a receipt's two lines that begin with a time */
function endsOf(text: string): { from?: string; to?: string; start?: string; end?: string } {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const out: { from?: string; to?: string; start?: string; end?: string } = {};
  const look = (re: RegExp) => {
    for (let i = 0; i < lines.length; i++) {
      const m = re.exec(lines[i]);
      const v = m ? placeOf(m[1]) ?? (m[1].replace(AT_LINE, '').trim() ? undefined : placeOf(lines[i + 1])) : undefined;
      if (v && !PLACE_FROM.test(v) && !PLACE_TO.test(v)) return v;
    }
    return undefined;
  };
  out.from = look(PLACE_FROM);
  out.to = look(PLACE_TO);
  const stops = lines.map((l, i) => ({ m: AT_LINE.exec(l), next: lines[i + 1] })).filter((x) => x.m).map((x) => ({ t: x.m![1], p: placeOf(x.m![2]) ?? (x.m![2].trim() ? undefined : placeOf(x.next)) })).filter((x) => x.p);
  if (stops.length === 2) {
    out.from ??= stops[0].p; out.to ??= stops[1].p;
    out.start = findTimes(stops[0].t)[0]?.hhmm; out.end = findTimes(stops[1].t)[0]?.hhmm;
  }
  return out;
}
function parseFirm(text: string, source: string, now: Date): ImportedLeg | undefined {
  for (const f of FIRMS) {
    const m = f.re.exec(text);
    if (!m || (f.mode === 'transfer' && !RIDE.test(text))) continue;
    const ends = endsOf(text), times = findTimes(text), dates = findDates(text, now);
    const labelled = /(?:pick[- ]?up|depart\w*|leaves?)\s*(?:time|date|at)?\s*:?/i.exec(text);
    const start = ends.start ?? (labelled ? times.find((x) => x.index >= labelled.index && x.index - labelled.index < 120)?.hhmm : undefined) ?? times[0]?.hhmm;
    // a sentence about a company with no time and no place is not a booking
    if (!start && !(ends.from && ends.to)) continue;
    const arrives = /(?:drop[- ]?off|arriv\w*)\s*(?:time|at)?\s*:?/i.exec(text);
    const end = ends.end ?? (arrives ? times.find((x) => x.index >= arrives.index && x.index - arrives.index < 60)?.hhmm : undefined);
    return { kind: 'transport', mode: f.mode, carrier: f.name, fromName: ends.from, toName: ends.to, date: dates[0]?.iso, departTime: start, arriveTime: end && end !== start ? end : undefined, bookingRef: bookingRefNear(text), source };
  }
  return undefined;
}
/** a ride app's "share my ride" is only a link to a live page: there is no time or place in it to read */
export function rideLinkOnly(text: string): boolean {
  return /https?:\/\/\S*(?:uber\.com|grab\.(?:com|onelink\.me)|bolt\.eu|lyft\.com|careem\.com|gojek\.)/i.test(text || '') && !parseFirm(text, '', new Date());
}

function parseOtherTransport(text: string, source: string, now: Date, flightCount: number): ImportedLeg[] {
  const out: ImportedLeg[] = [];
  const dates = findDates(text, now);
  const times = findTimes(text);
  const firm = flightCount ? undefined : parseFirm(text, source, now);
  if (firm) out.push(firm);
  for (const { mode, re } of MODE_WORDS) {
    if (firm?.mode === mode) continue;
    const m = re.exec(text);
    if (!m) continue;
    // a hotel email that mentions "airport transfer" in passing still counts, but only with a date or time near it
    const t = times.find((x) => x.index >= m.index && x.index - m.index < 300) ?? nearest(times, m.index, 300);
    const d = dates.find((x) => x.index >= m.index && x.index - m.index < 300) ?? nearest(dates, m.index, 400);
    if (!t && !d) continue;
    if (mode === 'transfer' && flightCount > 0 && !/private|chauffeur|driver/i.test(m[0])) continue;
    const around = text.slice(Math.max(0, m.index - 160), m.index + 260);
    const fromTo = around.match(/from\s+([A-Z][\w'’.\- ]{2,40}?)\s+to\s+([A-Z][\w'’.\- ]{2,40}?)(?:[,.\n]|\s+on\b|\s+at\b|$)/);
    const operator = around.match(/(?:operator|operated by|provider|company)\s*:?\s*([A-Z][\w&'’\- ]{2,40})/i);
    out.push({
      kind: 'transport',
      mode,
      carrier: operator?.[1]?.trim(),
      fromName: fromTo?.[1]?.trim(),
      toName: fromTo?.[2]?.trim(),
      date: d?.iso,
      departTime: t?.hhmm,
      bookingRef: bookingRefNear(around) || bookingRefNear(text),
      source,
    });
  }
  return out;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(the|hotel|resort|and|spa|a|by|at|an)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** "The Siam" or "Hotel 41": too short once "the" and "hotel" are gone, so the whole name must stand there by itself ("The Siam Heritage" is another hotel). */
function writtenInFull(text: string, h: Hotel): boolean {
  if (!/\s/.test(h.name)) return false;
  for (let at = text.indexOf(h.name); at >= 0; at = text.indexOf(h.name, at + 1)) {
    const before = text.slice(Math.max(0, at - 30), at);
    const after = text.slice(at + h.name.length, at + h.name.length + 40);
    const next = after.match(/^ (\p{Lu}[\p{L}]*)/u)?.[1];
    if (/[\p{L}\d]$/u.test(before) || /^[\p{L}\d&]/u.test(after)) continue;
    if (!/^The /.test(h.name) && /\p{Lu}[\p{L}]* $/u.test(before)) continue;
    if (next && !(h.location || '').includes(next)) continue;
    return true;
  }
  return false;
}

const LODGING = /\b(hotel|guest ?house|inn|lodge|resort|hostel|b&b|villas?|house|suites?|apartments?|aparthotel|pension|ryokan|riad|camp|cottage|residences?|retreat|manor|hacienda|posada|gasthof|auberge)\b/i;
const NOT_A_NAME = /\b(your|you|we|booking|booked|reservation|confirm\w*|check|thank\w*|details?|number|address|phone|policy|total|price|room type|cancel\w*|night|nights|guest name)\b/i;

/** The name of a hotel StayOdds does not have, only when the email plainly says it. */
function writtenHotelName(text: string): string | undefined {
  const ok = (raw?: string) => {
    const v = (raw || '').replace(/\s+/g, ' ').replace(/[\s!.,;:\-–|*]+$/, '').trim();
    return v.length >= 3 && v.length <= 70 && /^[\p{Lu}\d]/u.test(v) && !NOT_A_NAME.test(v) && !VIA.some(([re]) => re.test(v)) ? v : undefined;
  };
  const labelled = ok(text.match(/^\s*(?:hotel|property|accommodation|resort)(?: name)?\s*[:\-]\s*([^\n]{3,80})/im)?.[1]);
  if (labelled) return labelled;
  const said = /\b(?:reservation|booking|stay|staying|confirmed|welcome|choosing)(?: (?:at|with|to))? ([\p{Lu}\d][^\n!,;:]{2,80}?)(?= (?:is|are|has|was|on|from|for|in|starts|begins)\b|[!,;:]|\.(?:\s|$)|\n|$)/gu;
  for (const m of text.matchAll(said)) {
    const v = ok(m[1]);
    if (v && (LODGING.test(v) || /\b(?:at|to|choosing) $/.test(m[0].slice(0, m[0].length - m[1].length)))) return v;
  }
  // booking sites put the name on a line of its own, just above the dates
  const top = text.slice(0, Math.max(0, text.search(/check[\s-]?in/i))).split('\n').map((l) => l.trim()).filter(Boolean).slice(-4).reverse();
  return top.map((l) => (LODGING.test(l) ? ok(l) : undefined)).find(Boolean);
}

/** Street addresses of our hotels (the website's local-names list, in the local language), by hotel id. */
let streets: Record<string, { address?: string } | undefined> = {};
export function knowAddresses(table: Record<string, { address?: string } | undefined>): void {
  streets = table;
}

const COUNTRY_AS: Record<string, string> = {
  uk: 'united kingdom', 'great britain': 'united kingdom', england: 'united kingdom', scotland: 'united kingdom', wales: 'united kingdom',
  usa: 'united states', us: 'united states', 'united states of america': 'united states', uae: 'united arab emirates', turkiye: 'turkey', czechia: 'czech republic',
};
const country = (s: string) => {
  const n = norm(s);
  return COUNTRY_AS[n] || n;
};
const plain = (s: string) => ` ${norm(s.replace(/ß/g, 'ss'))} `;
const names = new WeakMap<Hotel, string>();
const nameOf = (h: Hotel) => {
  let n = names.get(h);
  if (n === undefined) names.set(h, (n = norm(h.name)));
  return n;
};

/** "Kantstraße 79, Berlin" is in the email, whichever way round the number stands */
function streetWritten(hay: string, id: string): boolean {
  const first = plain((streets[id]?.address || '').split(',')[0]).trim();
  const no = first.match(/(?:^| )(\d{1,5}[a-z]?)(?= |$)/)?.[1];
  const road = no ? first.replace(new RegExp(`(^| )${no}(?= |$)`), ' ').trim().replace(/\s+/g, ' ') : '';
  return road.length >= 5 && /[a-z]{4}/.test(road) && (hay.includes(` ${road} ${no} `) || hay.includes(` ${no} ${road} `));
}

/** How well the email's place fits the hotel: 3 its street, 2 its town, 1 its country, 0 nothing said, -1 the hotel's address is in another country. */
function placeFit(hay: string, h: Hotel, addressCountry: string | undefined): number {
  const own = nameOf(h);
  if (streetWritten(hay, h.id)) return 3;
  // the town inside the hotel's own name proves nothing ("Capella Bangkok")
  const rest = hay.split(` ${own} `).join(' | ');
  if ((h.location || '').split(/[,/]/).map(norm).some((p) => p.length >= 3 && rest.includes(` ${p} `))) return 2;
  const land = country(h.country || '');
  if (addressCountry && land && addressCountry !== land) return -1;
  return land && (addressCountry === land || rest.includes(` ${land} `)) ? 1 : 0;
}

/**
 * Finds the StayOdds hotel a booking is for. Only accepts a strong name match, and the address in the email decides between
 * hotels of the same name or says it is another hotel altogether (Oliver, 31 Dec 2026: "Use the address to confirm the hotel").
 */
export function matchHotel(text: string, hotels: Hotel[]): Hotel | undefined {
  const hay = plain(text);
  const lastPart = (stayExtras(text).hotelAddress || '').split(',').pop() || '';
  const said = lastPart ? country(lastPart) : '';
  const addressCountry = said && hotels.some((h) => country(h.country || '') === said) ? said : undefined;
  const written = norm(writtenHotelName(text) || '');
  let best: Hotel | undefined;
  let bestLen = 0;
  let bestFit = -1;
  let bestSaid = false;
  for (const h of hotels) {
    const n = nameOf(h);
    // the hotel the email names beats a longer name that is only the town ("Hotel Bo" in San Cristóbal)
    const named = n === written || (Boolean(written) && n.startsWith(`${written} `));
    if (n.length < 2 || (bestSaid && !named) || (named === bestSaid && n.length < bestLen)) continue;
    if (n.length < 5 ? !writtenInFull(text, h) : !hay.includes(` ${n} `)) continue;
    const fit = placeFit(hay, h, addressCountry);
    if (fit < 0) continue;
    // one everyday word ("Monument", "Magnolia") is a hotel only when it is said as the name or its place is there too
    if (n.length >= 5 && !n.includes(' ') && !fit && written !== n && !text.includes(h.name)) continue;
    if ((named && !bestSaid) || n.length > bestLen || fit > bestFit) {
      bestSaid = named;
      best = h;
      bestLen = n.length;
      bestFit = fit;
    }
  }
  if (best) return best;
  // the name is written another way: its street and number, with one word of its own name
  const found = hotels.filter((h) => streets[h.id]?.address && streetWritten(hay, h.id) && placeFit(hay, h, addressCountry) > 0 && nameOf(h).split(' ').some((w) => w.length >= 4 && !norm(h.location || '').includes(w) && !norm(streets[h.id]!.address!).includes(w) && hay.includes(` ${w} `)));
  return found.length === 1 ? found[0] : undefined;
}

function allBookingRefs(text: string): string[] {
  const re = /(?:booking|confirmation|reservation|record locator|PNR|reference|ref\.?|conf\.?)\s*(?:reference|number|no\.?|code|#)?\s*[:#]?\s*([A-Z0-9]{5,10})\b/gi;
  const out: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const v = m[1].toUpperCase();
    if (REF_WORDS.has(v)) continue;
    if ((/\d/.test(v) || /^[A-Z]{6}$/.test(m[1])) && !out.includes(v)) out.push(v);
  }
  return out;
}


// ---------- the rest of a hotel confirmation (only what is written; anything unclear is left out) ----------

const VIA: [RegExp, string][] = [
  [/booking\.com/i, 'Booking.com'],
  [/hotels\.com/i, 'Hotels.com'],
  [/\bexpedia\b/i, 'Expedia'],
  [/\bagoda\b/i, 'Agoda'],
  [/\btrip\.com\b/i, 'Trip.com'],
  [/\bairbnb\b/i, 'Airbnb'],
  [/mr\s*(?:&|and)\s*mrs\s*smith/i, 'Mr & Mrs Smith'],
  [/tablet\s*hotels|tablethotels\.com/i, 'Tablet Hotels'],
  [/whatahotel/i, 'WhataHotel!'],
  [/fine hotels\s*(?:\+|&|and)\s*resorts/i, 'Amex Fine Hotels + Resorts'],
  [/\bvirtuoso\b/i, 'Virtuoso'],
  [/marriott bonvoy|marriott\.com/i, 'Marriott Bonvoy'],
  [/hilton honors|hilton\.com/i, 'Hilton Honors'],
  [/world of hyatt|hyatt\.com/i, 'World of Hyatt'],
  [/\bihg\b|ihg one rewards/i, 'IHG One Rewards'],
  [/\ball\.accor\b|accor live limitless|all accor/i, 'ALL Accor'],
  [/secret escapes/i, 'Secret Escapes'],
  [/lastminute\.com/i, 'lastminute.com'],
  [/\bpriceline\b/i, 'Priceline'],
  [/\bhopper\b/i, 'Hopper'],
  [/\bkayak\b/i, 'KAYAK'],
  [/british airways holidays|ba holidays/i, 'British Airways Holidays'],
  [/\bjet2\s*holidays\b/i, 'Jet2holidays'],
  [/\btui\b/i, 'TUI'],
];

const tidy = (s: string | undefined, max: number) => {
  const v = (s || '').replace(/\s+/g, ' ').replace(/^[\s:;,.\-–]+|[\s;,\-–]+$/g, '').trim();
  return v && v.length <= max ? v : undefined;
};

/** Room, guests, price, booking site, hotel phone and address from a hotel confirmation, when written plainly. */
export function stayExtras(text: string): Pick<ImportedStay, 'roomType' | 'guests' | 'price' | 'bookedVia' | 'hotelPhone' | 'hotelAddress'> {
  const out: Pick<ImportedStay, 'roomType' | 'guests' | 'price' | 'bookedVia' | 'hotelPhone' | 'hotelAddress'> = {};
  const room =
    text.match(/\b(?:room(?:\s*type)?|accommodation|unit\s*type)\s*[:\-]\s*([^\n]{3,70})/i)?.[1] ||
    text.match(/\b\d\s*x\s+([A-Z][^\n]{0,60}?\b(?:room|suite|villa|studio|apartment|bungalow|pavilion|chalet|cabin|tent|residence)\b[^\n]{0,40})/i)?.[1];
  const roomType = tidy(room?.split(/\s{2,}|\s[|•·]\s/)[0], 70);
  if (roomType && !/^\d+$/.test(roomType) && !/\b(?:service|only|rate)\b\s*$/i.test(roomType)) out.roomType = roomType;

  const adults = text.match(/\b(\d{1,2})\s+adults?\b(?:\s*(?:,|and|&|\+)\s*(\d{1,2})\s+(?:child(?:ren)?|kids?))?/i);
  if (adults && +adults[1] > 0) {
    out.guests = `${+adults[1]} ${+adults[1] === 1 ? 'adult' : 'adults'}${adults[2] && +adults[2] > 0 ? `, ${+adults[2]} ${+adults[2] === 1 ? 'child' : 'children'}` : ''}`;
  } else {
    const g = text.match(/\b(?:number of guests|guests|occupancy)\s*[:\-]\s*(\d{1,2})\b/i);
    if (g && +g[1] > 0) out.guests = `${+g[1]} ${+g[1] === 1 ? 'guest' : 'guests'}`;
  }

  const money = String.raw`(?:[A-Z]{3} ?|[£$€¥₹฿₩₫] ?)\d[\d., ]{0,12}\d(?: ?[A-Z]{3}\b)?|\d[\d., ]{0,12}\d ?(?:[A-Z]{3}\b|[£$€])`;
  const priceM = text.match(new RegExp(String.raw`\b(?:grand total|total (?:price|amount|cost|charge|paid|due)|total for (?:your |the )?stay|total|amount paid|amount charged|price for \d+ nights?)\s*(?:\([^)\n]{0,40}\))?\s*[:\-]?\s*(${money})`, 'i'));
  const price = tidy(priceM?.[1], 24);
  if (price && /\d/.test(price)) out.price = price;

  const viaLine = text.match(/\b(?:booked (?:via|through|on|with)|thank(?:s| you) for (?:booking|reserving) (?:with|on|through))\s+([A-Z][\w.&!' ]{2,40})/i)?.[1] || '';
  let bestAt = Infinity;
  for (const [re, name] of VIA) {
    const inLine = viaLine && re.test(viaLine);
    const m = re.exec(text);
    if (inLine) {
      out.bookedVia = name;
      break;
    }
    if (m && m.index < bestAt) {
      bestAt = m.index;
      out.bookedVia = name;
    }
  }

  const phone = text.match(/\b(?:hotel\s+)?(?:tel(?:ephone)?|phone|ph)\.?\s*(?:number|no\.?)?\s*[:.]?\s*(\+?\(?\d[\d\s().\-]{6,20}\d)/i)?.[1];
  // "Address 12 Harbour Road, Whitby" in a table, without a colon
  const row = tidy(text.match(/^[ \t]*(?:hotel |property )?address[ \t]+([^\n]{8,160})$/im)?.[1], 160);
  if (row && row.includes(',') && !/@|https?:/i.test(row)) out.hotelAddress = row;

  const digits = (phone || '').replace(/\D/g, '');
  if (phone && digits.length >= 7 && digits.length <= 15) out.hotelPhone = phone.replace(/\s+/g, ' ').trim();

  const addrRe = /\b(?:hotel\s+|property\s+)?address\s*[:\-]\s*([^\n]{8,160})/gi;
  let am: RegExpExecArray | null;
  while ((am = addrRe.exec(text))) {
    const before = text.slice(Math.max(0, am.index - 8), am.index).toLowerCase();
    if (/e-?mail\s*$|web\s*$|ip\s*$|billing\s*$/.test(before) || /@|https?:/i.test(am[1])) continue;
    const a = tidy(am[1], 160);
    if (a && /[A-Za-zÀ-￿]/.test(a)) {
      out.hotelAddress = a;
      break;
    }
  }
  return out;
}

/** The address on the line under the hotel's name, as booking sites print it. */
function addressUnder(text: string, name: string): string | undefined {
  const lines = text.split('\n').map((l) => l.trim());
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].includes(name)) continue;
    const next = lines.slice(i + 1).find(Boolean) || '';
    if (next.length <= 160 && next.length >= 10 && /,/.test(next) && /\d/.test(next) && !/@|https?:|check|night|room|\d{1,2}[:.]\d{2}|[£$€¥฿]/i.test(next) && !findDates(next, new Date()).length) return tidy(next, 160);
  }
  return undefined;
}

/**
 * One confirmation or screenshot can hold several bookings (e.g. the same hotel before and after another stop).
 * Split at each "check-in" and read each part on its own, so every booking becomes its own stay.
 */
function parseStays(text: string, source: string, now: Date, hotels: Hotel[]): ImportedStay[] {
  const marks: number[] = [];
  const re = /check[\s-]?in(?![\s-]?time)/gi;
  let m: RegExpExecArray | null;
  // no real email has 40 stays: one written to freeze the phone could have thousands, each looked up in every hotel
  while (marks.length < 40 && (m = re.exec(text))) {
    // ignore a second "check-in" within a few lines of the first (e.g. "Check-in: 14:00" under the date)
    if (!marks.length || m.index - marks[marks.length - 1] > 40) marks.push(m.index);
  }
  if (marks.length >= 2) {
    const fallbackHotel = matchHotel(text, hotels);
    const refs = allBookingRefs(text);
    const parts: ImportedStay[] = [];
    // include a little text above each check-in (hotel name / reference usually sit just above it)
    const starts = marks.map((at, i) => (i === 0 ? 0 : Math.max(marks[i - 1] + 40, at - 160)));
    // the hotel named above a check-in is that stay's: the next hotel's name stands at the foot of this part, and
    // Capella Bangkok then Capella Singapore came in as Singapore twice (1 Jan 2027)
    const above = marks.map((at, i) => matchHotel(text.slice(starts[i], at), hotels));
    marks.forEach((at, i) => {
      const from = starts[i];
      const seg = text.slice(from, marks[i + 1] ?? text.length);
      const one = parseOneStay(seg, source, now, hotels, fallbackHotel)[0];
      if (!one?.checkIn) return;
      const mine = above[i];
      const written = mine ? undefined : writtenHotelName(`${text.slice(from, at)}\nCheck-in`);
      if (mine) Object.assign(one, { hotelName: mine.name, hotelId: mine.id });
      else if (written && one.hotelId && one.hotelId === above[i + 1]?.id) Object.assign(one, { hotelName: written, hotelId: undefined });
      if (refs.length === marks.length) one.bookingRef = refs[i];
      if (!parts.some((p) => p.checkIn === one.checkIn && p.hotelId === one.hotelId && (one.hotelId || p.hotelName === one.hotelName))) parts.push(one);
    });
    if (parts.length >= 2) return parts;
  }
  // lists of upcoming stays (hotel apps) often show "9 Jan – 12 Jan" with no "check-in" word: one stay per date range
  const hotel = matchHotel(text, hotels);
  if (hotel) {
    // "Departs 11 March 11:25 / Arrives 12 March 08:05" beside a stay is the flight, not a night at the hotel (31 Dec 2026)
    const planes = (at: number) => {
      // the words just around the date, never a whole endless line
      const line = (text.slice(Math.max(0, at - 80), at).split('\n').pop() ?? '') + text.slice(at, at + 80).split('\n')[0];
      return /\b(?:depart|arriv|flight|land(?:s|ing)\b|take[\s-]?off|boarding)/i.test(line) && /\b\d{1,2}[:.]\d{2}\b/.test(line) && !/check[\s-]?(?:in|out)/i.test(line);
    };
    const found = findDates(text, now).sort((x, y) => x.index - y.index), ds = found.filter((d) => !planes(d.index));
    const ranges: ImportedStay[] = [];
    for (let i = 0; i + 1 < ds.length; i++) {
      const a = ds[i];
      const b = ds[i + 1];
      const n = Math.round((Date.parse(b.iso) - Date.parse(a.iso)) / 86400000);
      if (b.index - a.index < 30 && n > 0 && n < 60) {
        if (!ranges.some((r) => r.checkIn === a.iso)) {
          ranges.push({ kind: 'stay', hotelName: hotel.name, hotelId: hotel.id, checkIn: a.iso, checkOut: b.iso, nights: n, source });
        }
        i++;
      }
    }
    if (ranges.length >= 2 || (ranges.length && ds.length < found.length && !marks.length)) {
      const refs = allBookingRefs(text);
      if (refs.length === ranges.length) ranges.forEach((r, i) => (r.bookingRef = refs[i]));
      return ranges;
    }
  }
  return parseOneStay(text, source, now, hotels);
}

function parseOneStay(text: string, source: string, now: Date, hotels: Hotel[], fallbackHotel?: Hotel): ImportedStay[] {
  const ci = /check[\s-]?in|arrival|arrive|from\b/i;
  const co = /check[\s-]?out|departure|depart|until|to\b/i;
  const ciM = text.match(new RegExp(`(?:${ci.source})[^\\n]{0,60}`, 'i'));
  const coM = text.match(new RegExp(`(?:${co.source})[^\\n]{0,60}`, 'i'));
  const looksLikeStay = /check[\s-]?in|check[\s-]?out|nights?\b|room|suite|villa|reservation/i.test(text);
  if (!looksLikeStay) return [];
  const hotel = matchHotel(text, hotels) || fallbackHotel;
  const dIn = ciM ? findDates(ciM[0], now)[0]?.iso : undefined;
  const dOut = coM ? findDates(coM[0], now)[0]?.iso : undefined;
  let checkIn = dIn;
  let checkOut = dOut;
  // each date was read on its own: the two of one stay belong together
  if (checkIn && checkOut && Date.parse(checkIn) - Date.parse(checkOut) > 300 * 86400000) {
    const before = `${+checkIn.slice(0, 4) - 1}${checkIn.slice(4)}`;
    if (before < checkOut && !new RegExp(`\\b${checkIn.slice(0, 4)}\\b`).test(ciM?.[0] ?? '')) checkIn = before;
  }
  if (!checkIn || !checkOut) {
    const all = findDates(text, now).map((d) => d.iso);
    if (!checkIn) checkIn = all[0];
    if (!checkOut) checkOut = all.find((d) => checkIn && d > checkIn);
  }
  const nightsM = text.match(/\b(\d{1,2})\s+nights?\b/i);
  let nights = nightsM ? +nightsM[1] : undefined;
  if (checkIn && checkOut) {
    // the dates are the truth; a "3 nights" nearby may belong to another booking on the same screen
    const n = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000);
    if (n > 0 && n < 60) nights = n;
  }
  if (!hotel && !checkIn) return [];
  const own = hotel ? undefined : writtenHotelName(text);
  const extras = stayExtras(text);
  if (own && !extras.hotelAddress) extras.hotelAddress = addressUnder(text, own);
  return [
    {
      kind: 'stay',
      hotelName: hotel?.name || own || 'Hotel booking',
      hotelId: hotel?.id,
      checkIn,
      checkOut,
      nights,
      bookingRef: bookingRefNear(text),
      ...extras,
      source,
    },
  ];
}

/** An email that says the booking is off. Ordinary confirmations talk about cancelling too ("free cancellation", "if it has been cancelled"), so only plain words count. */
export function isCancelled(text: string): boolean {
  const s = (text || '').slice(0, 60000);
  if (/\b(?:re-?book(?:ed|ing)|new (?:flight|booking|reservation|itinerary)|replacement)\b/i.test(s)) return false;
  if (/^Status Cancelled$/m.test(s)) return true;
  for (const m of s.matchAll(/\b(?:booking|reservation|stay|order|trip|flight)\b[^.!?\n]{0,60}?\b(?:has|have) (?:now )?been (?:successfully )?cancell?ed\b|\bcancell?ation (?:is |has been )?confirmed\b|\b(?:you have|you've|we have|we've) (?:successfully )?cancell?ed your\b|^(?:subject: *)?(?:booking|reservation) cancell?ed\b/gim)) {
    const before = s.slice(Math.max(0, m.index - 60), m.index + m[0].length).split(/[.!?\n]/).pop() ?? '';
    if (!/\b(?:if|once|when|unless|after|until|should)\b/i.test(before)) return true;
  }
  return false;
}

/** Reads one booking (an email, PDF text, screenshot text or calendar event) and returns what it found. */
export function parseBooking(text: string, hotels: Hotel[], source = 'Pasted text', now = new Date()): ImportedItem[] {
  const clean = (text || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').slice(0, 60000);
  if (clean.trim().length < 8 || isCancelled(clean)) return [];
  const flights = parseFlights(clean, source, now);
  const other = parseOtherTransport(clean, source, now, flights.length);
  const stays = flights.length && !/check[\s-]?in date|check[\s-]?out|nights?\b/i.test(clean) ? [] : parseStays(clean, source, now, hotels);
  return [...flights, ...other, ...stays];
}

/** a moment as the clock on the wall in that place shows it */
function zoneStamp(ms: number, timeZone: string): { date: string; time: string } {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** Calendar events from the native calendar reader. */
export interface CalendarEventLite {
  title: string;
  location?: string;
  notes?: string;
  start: number; // epoch ms
  end?: number;
}

export function parseCalendarEvents(events: CalendarEventLite[], hotels: Hotel[], now = new Date()): ImportedItem[] {
  const out: ImportedItem[] = [];
  for (const e of events) {
    // Android keeps an all-day event from midnight to midnight by the world's clock: in America it came in a day early
    const allDay = e.end != null && e.end > e.start && e.start % 86400000 === 0 && e.end % 86400000 === 0;
    // an all-day event ends at the midnight AFTER its last day there, and on the last day itself on an iPhone
    const last = (ms: number) => (allDay ? ms - 1 : ms);
    const local = (ms: number) => (allDay ? new Date(ms + new Date(ms).getTimezoneOffset() * 60000) : new Date(ms));
    const start = local(e.start);
    const date = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`;
    const time = `${pad(start.getHours())}:${pad(start.getMinutes())}`;
    const text = [e.title, e.location, e.notes].filter(Boolean).join('\n');
    const found = parseBooking(`${text}\n${date} ${time}`, hotels, `Calendar: ${e.title}`, now);
    // what the event itself says: a time only the calendar gave is a moment on this phone's clock, so a flight gets it on the
    // airport's own clock (Bangkok at 17:55 came in as 10:55 on a phone in London, 1 Jan 2027)
    const said = parseBooking(text, hotels, `Calendar: ${e.title}`, now).filter((x): x is ImportedLeg => x.kind === 'transport');
    for (const f of found) {
      if (f.kind === 'transport') {
        const own = said.find((x) => (x.code || x.carrier) === (f.code || f.carrier)) ?? (said.length === 1 ? said[0] : undefined);
        const zone = f.fromCode ? airportTimeZone(f.fromCode) : null;
        if (!own?.departTime) {
          const at = !allDay && zone ? zoneStamp(e.start, zone) : { date, time };
          if (!own?.date) f.date = at.date;
          f.departTime = allDay ? undefined : at.time;
        }
        f.date = f.date || date;
      } else if (f.kind === 'stay' && e.end) {
        const end = local(last(e.end));
        f.checkIn = f.checkIn || date;
        f.checkOut = f.checkOut || `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`;
      }
      out.push(f);
    }
    // a calendar event titled with a StayOdds hotel name is a stay even without the usual words
    if (!found.length) {
      const h = matchHotel(text, hotels);
      if (h && e.end) {
        const end = local(last(e.end));
        out.push({
          kind: 'stay',
          hotelName: h.name,
          hotelId: h.id,
          checkIn: date,
          checkOut: `${end.getFullYear()}-${pad(end.getMonth() + 1)}-${pad(end.getDate())}`,
          source: `Calendar: ${e.title}`,
        });
      }
    }
  }
  return dedupe(out);
}

export function dedupe(items: ImportedItem[]): ImportedItem[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = i.kind === 'transport' ? `t:${i.mode}:${i.code || i.carrier || ''}:${i.date || ''}:${i.departTime || ''}` : `s:${i.hotelId || i.hotelName}:${i.checkIn || ''}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** One-line summary for the import preview. */
export function describeItem(i: ImportedItem): { title: string; detail: string } {
  if (i.kind === 'stay') {
    const dates = [i.checkIn, i.checkOut].filter(Boolean).map((d) => fmtShort(d!)).join(' to ');
    return {
      title: i.hotelName,
      detail: [dates, i.nights ? `${i.nights} night${i.nights === 1 ? '' : 's'}` : '', i.bookingRef ? `Ref ${i.bookingRef}` : ''].filter(Boolean).join(' · '),
    };
  }
  const label = { flight: 'Flight', seaplane: 'Seaplane', boat: 'Boat', train: 'Train', transfer: 'Transfer' }[i.mode];
  const route = i.fromCode && i.toCode ? `${i.fromCode} → ${i.toCode}` : i.fromName && i.toName ? `${i.fromName} → ${i.toName}` : '';
  return {
    title: [label, i.code || i.carrier, route].filter(Boolean).join(' · '),
    detail: [i.date ? fmtShort(i.date) : '', i.departTime ? `departs ${i.departTime}` : '', i.arriveTime ? `arrives ${i.arriveTime}` : '', i.seat ? `seat ${i.seat}` : '', i.bookingRef ? `Ref ${i.bookingRef}` : '']
      .filter(Boolean)
      .join(' · '),
  };
}

function fmtShort(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${d} ${names[m - 1]} ${y}`;
}
