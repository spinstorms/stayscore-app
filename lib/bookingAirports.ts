import { airportByCode, namedAirports } from './airports';
import { townName } from './townName';

/**
 * The airports written in a booking, in the order they are written. A Jetstar email said "SCAN THIS BARCODE AT OUR AIRPORT
 * KIOSKS" and "$138.82 AUD": both are real codes, of an airfield in Cameroon and one in Australia, and the flight from
 * Singapore to Bali became OUR to AUD (Oliver, 31 Dec 2026). So three letters are an airport only when they are written as
 * one: in brackets, in a pair (SIN to DPS), or a well-known code that is not also a word. Otherwise the place's name counts.
 * Nothing sure = nothing said: the route is then looked up by the flight number.
 */

/** never an airport in a booking, not even in brackets: money, and what stands in brackets for other reasons */
const NEVER = new Set(
  ('USD GBP EUR AUD CAD CHF JPY SGD AED NZD HKD THB IDR MYR PHP VND INR KRW TWD CNY SEK NOK DKK PLN CZK HUF TRY ZAR SAR QAR MXN BRL ' +
    'GMT UTC BST CET EST PST CST MST EDT PDT IST AST VAT TAX GST REF PNR MON TUE WED THU FRI SAT SUN JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC ' +
    'THE AND FOR YOU ARE NOT ALL YES NON ADT CHD INF MRS KGS PDF APP WEB FAQ TBC TBA NIL').split(' ')
);
/** well-known airports whose code is also a word or a name: counted only in brackets, in a pair, or on a line of codes */
const WORDS = new Set('CAN MAN SIN PEN HER SEA DEN MAD HAM DAD BUD LAS PER NAN BOB GOT ADD LOS RUN ACE BRI POS TAB CUR SUB HAN DEL TAS ALA ANC SAN PUS PAT ACC DAR HUI REC EXT INV INN CAG GUA AUS REP DOH BOO NAV'.split(' '));

const APART = "(?![\\p{L}\\p{N}])";
const plainChar = (c: string) => (c === 'ø' || c === 'Ø' ? 'o' : c === 'ł' || c === 'Ł' ? 'l' : c === 'ı' ? 'i' : c.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').charAt(0) || c).toLowerCase();
/** the same length as the text, so places found in it are at the same spot */
const plain = (s: string) => Array.from({ length: s.length }, (_, i) => plainChar(s[i])).join('').replace(/[’‘]/g, "'");

/** names bookings use that our own list says another way */
const ALSO: Record<string, string> = {
  'changi': 'SIN', 'ngurah rai': 'DPS', 'kuta': 'DPS', 'samui': 'USM', 'ko samui': 'USM', 'velana': 'MLE', 'hulhule': 'MLE', 'hamad international': 'DOH', 'zayed international': 'AUH',
  'soekarno': 'CGK', 'soekarno-hatta': 'CGK', 'noi bai': 'HAN', 'tan son nhat': 'SGN', 'saigon': 'SGN', 'danang': 'DAD', 'chek lap kok': 'HKG', 'taoyuan': 'TPE', 'ninoy aquino': 'MNL',
  'schiphol': 'AMS', 'kastrup': 'CPH', 'gardermoen': 'OSL', 'vantaa': 'HEL', 'barajas': 'MAD', 'el prat': 'BCN', 'leonardo da vinci': 'FCO', 'marco polo': 'VCE', 'roissy': 'CDG', 'kloten': 'ZRH',
  'heathrow': 'LHR', 'gatwick': 'LGW', 'bombay': 'BOM', 'chhatrapati shivaji': 'BOM', 'indira gandhi': 'DEL', 'bandaranaike': 'CMB', 'kingsford smith': 'SYD', 'tullamarine': 'MEL',
  'ben gurion': 'TLV', "o'hare": 'ORD', 'john f kennedy': 'JFK', 'john f. kennedy': 'JFK', 'liberty international': 'EWR', 'logan international': 'BOS', 'hartsfield': 'ATL', 'pearson': 'YYZ', 'mahe': 'SEZ',
  'dalaman': 'DLM', 'kos island': 'KGS', 'corfu': 'CFU', 'copenhagen': 'CPH', 'cologne': 'CGN', 'gothenburg': 'GOT', 'marrakesh': 'RAK', 'penh': 'PNH', 'jogjakarta': 'YIA', 'ciudad de mexico': 'MEX',
};
/** places whose name is also a word: only alone on a line, after from or to, or beside a country or a code */
const PLACE_WORDS = new Set('nice split male kos hue fez alta leh cork bari pula varna reading mobile kerry jersey trang paro faro malta florence charlotte austin phoenix victoria georgia lagos sofia san jose salvador kona'.split(' '));
/** what is left of an airport's name once its town is gone, when it says nothing by itself */
const VAGUE = new Set(['city', 'airport', 'international', 'north', 'south', 'east', 'west', 'central', 'charles', 'island', 'islands', 'hawaii', 'crete', 'corsica', 'azores', 'samoa', 'lofoten', 'baltics']);

interface Name { code: string; town: string; exact: boolean }
let names: { re: RegExp; of: Map<string, Name> } | null = null;
function known() {
  if (names) return names;
  const of = new Map<string, Name>();
  const put = (word: string, n: Name) => { const k = plain(word).trim(); if (k.length >= 3 && !of.has(k)) of.set(k, n); };
  const all = namedAirports().map((a) => ({ code: a.code, name: a.name, town: plain(townName(a.name)) }));
  for (const a of all) put(a.name, { code: a.code, town: a.town, exact: true });
  for (const a of all) {
    const rest = a.name.slice(a.town.length).replace(/^[\s\-/]+/, '');
    if (rest.length >= 5 && !VAGUE.has(plain(rest))) put(rest, { code: a.code, town: a.town, exact: true });
  }
  for (const [word, code] of Object.entries(ALSO)) { const a = all.find((x) => x.code === code); if (a) put(word, { code, town: a.town, exact: true }); }
  // the town by itself is its first, main airport
  for (const a of all) put(a.town, { code: a.code, town: a.town, exact: false });
  const words = [...of.keys()].sort((x, y) => y.length - x.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+'));
  return (names = { re: new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join('|')})${APART}`, 'gu'), of });
}

export interface WrittenAirport { code: string; /** where it starts and ends in the text */ at: number; end: number }
interface Mark extends WrittenAirport { town: string; sure: number }

const lineAround = (text: string, at: number, end: number) => {
  const a = text.lastIndexOf('\n', at - 1) + 1, b = text.indexOf('\n', end);
  return { before: text.slice(a, at), after: text.slice(end, b < 0 ? undefined : b) };
};
const PAIR = /(?<![\p{L}\p{N}])([A-Z]{3})\)?\s*(?:[-–—→➔➜>/✈]+|to|TO|a|À|nach)\s*\(?([A-Z]{3})(?![\p{L}\p{N}])/gu;

/** every mention of an airport, each on its own */
export function airportMarks(text: string): Mark[] {
  const marks: Mark[] = [];
  const add = (code: string, at: number, end: number, sure: number, town?: string) => {
    if (marks.some((m) => at < m.end && end > m.at && m.sure >= sure)) return;
    marks.push({ code, at, end, sure, town: town ?? plain(townName(airportByCode(code)?.name ?? code)) });
  };
  for (const m of text.matchAll(PAIR)) {
    const [, a, b] = m;
    if (a === b || NEVER.has(a) || NEVER.has(b) || !airportByCode(a) || !airportByCode(b)) continue;
    // "PEN to OUR": two words that happen to be codes are not a route
    const main = (c: string) => namedCodes().has(c) && !WORDS.has(c);
    if (!main(a) && !main(b) && /\p{L}/u.test(lineAround(text, m.index, m.index + m[0].length).before + lineAround(text, m.index, m.index + m[0].length).after)) continue;
    add(a, m.index, m.index + 3, 3);
    add(b, m.index + m[0].length - 3, m.index + m[0].length, 3);
  }
  for (const m of text.matchAll(/\(([A-Z]{3})\b/g)) if (!NEVER.has(m[1]) && airportByCode(m[1])) add(m[1], m.index + 1, m.index + 4, 3);
  for (const m of text.matchAll(/(?<![\p{L}\p{N}])([A-Z]{3})(?![\p{L}\p{N}])/gu)) {
    const c = m[1];
    if (NEVER.has(c) || !airportByCode(c)) continue;
    const l = lineAround(text, m.index, m.index + 3);
    // a line of nothing but codes, times and dates says it is one, however small the airport
    const alone = !/\p{L}{2,}/u.test(`${l.before} ${l.after}`.replace(/(?<!\p{L})(?:[A-Z]{3}|am|pm|jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun|[A-Z\d]{2}\s?\d{1,4})(?!\p{L})/giu, ' '));
    if (alone || (namedCodes().has(c) && !WORDS.has(c))) add(c, m.index, m.index + 3, 2);
  }
  const low = plain(text);
  const { re, of } = known();
  for (const m of low.matchAll(re)) {
    const word = m[0].replace(/\s+/g, ' '), n = of.get(word), at = m.index, end = at + m[0].length;
    if (!n || !/[\p{Lu}]/u.test(text[at])) continue;
    const l = lineAround(text, at, end);
    // "Singapore Airlines" is who flies, "Bangkok time" is a clock, "Montreal or Warsaw Convention" is the law
    if (/^\s*(?:airlines?|airways|air\b|time\b|convention|or\s+\p{Lu}\p{L}+\s+convention|office|branch)/iu.test(l.after)) continue;
    if (/(?:\bbox|street|road|st\.|\bvia)\s*[\d,\s]*$/iu.test(l.before)) continue;
    if (PLACE_WORDS.has(word) && !/(?:\bfrom|\bto|→|>|-|–|\bin|departs?|arrives?|departing|arriving|:)\s*$/i.test(l.before) && !/^\s*(?:[(,→>–-]|to\b|\d|$)/.test(l.after)) continue;
    if (PLACE_WORDS.has(word) && l.before.trim() && !/(?:\bfrom|\bto|→|>|-|–|:|departs?|arrives?|departing|arriving)\s*$/i.test(l.before)) continue;
    add(n.code, at, end, n.exact ? 1 : 0, n.town);
  }
  return marks.sort((x, y) => x.at - y.at);
}

/** the mentions in one stretch of text as airports, in order */
export function airportsOf(marks: Mark[]): WrittenAirport[] {
  // "Bangkok Suvarnabhumi (BKK)" is one airport said three times: the surest wins
  const runs: Mark[][] = [];
  for (const m of marks) {
    const last = runs[runs.length - 1];
    if (last && (last.some((x) => x.code === m.code) || last[0].town === m.town) && !(m.sure === 3 && last.some((x) => x.sure === 3 && x.code !== m.code))) last.push(m);
    else runs.push([m]);
  }
  return runs.map((r) => {
    const best = r.reduce((p, q) => (q.sure > p.sure ? q : p));
    return { code: best.code, at: r[0].at, end: r[r.length - 1].end };
  });
}

export const airportsWritten = (text: string) => airportsOf(airportMarks(text));

let codes: Set<string> | null = null;
const namedCodes = () => (codes ??= new Set(namedAirports().map((a) => a.code)));
