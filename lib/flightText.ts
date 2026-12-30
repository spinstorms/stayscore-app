import { ALSO as also, ICAO as icao, NAMES as names } from './flightAirlines';

/**
 * What people type for a flight, read as its number: "qf 2", "QF002", "Qantas 2", "QFA2", "BA–15", "flight BA15 to Sydney" (Oliver, 28 Dec
 * 2026: "it needs to be simple to input the flight data, and it shouldn't require a degree"). The same rules as the website's
 * assets/flight/number.js: change both together. Only for boxes that ask for a flight: a train called "ICE 123" must not become an
 * Icelandair flight. The three-letter codes are from OpenFlights' airline list (openflights.org, ODbL).
 */
const plain = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
let known: Record<string, string> | null = null;
const two = new Set<string>();
function byName(): Record<string, string> {
  if (known) return known;
  known = {};
  for (const c of Object.values(icao)) two.add(c);
  for (const [c, n] of Object.entries(names)) { two.add(c); known[plain(n)] ??= c; }
  return Object.assign(known, also);
}
function airline(words: string): string | null {
  const k = byName(), n = plain(words), short = plain(words.replace(/ (?:AIR ?WAYS|AIR ?LINES?|AIR)$/, ''));
  return k[n] || k[short] || k[short + 'airlines'] || k[short + 'airways'] || k[short + 'air'] || null;
}

export function flightFromText(text?: string | null): string | null {
  byName();
    const s = String(text || '').normalize('NFKC').toUpperCase().replace(/[\u0660-\u0669]/g, (d: string) => { return String(d.charCodeAt(0) - 0x660); }).replace(/[\u06f0-\u06f9]/g, (d: string) => { return String(d.charCodeAt(0) - 0x6f0); })
      .replace(/[\u200b-\u200f\u2060-\u2069\ufeff]/g, '').replace(/['\u2019]/g, '').replace(/[\s.,:;()\-_/\u2010-\u2015\u2212#]+/g, ' ').trim().replace(/^(?:MY )?(?:FLIGHT|FLT)(?: NUMBER| NO)? (?=.)/, '');
    const ok = (c: string | null, n: string) => { return c && !/^\d\d$/.test(c) && +n > 0 ? c + (+n) : null; };
    let m: RegExpExecArray | null;
    // the two characters on the ticket
    if ((m = /^([A-Z0-9]) ?([A-Z0-9]) ?0*(\d{1,4}) ?[A-Z]?$/.exec(s)) && !/^\d\d$/.test(m[1] + m[2])) return ok(m[1] + m[2], m[3]);
    // the airline's three letters
    if ((m = /^([A-Z]{3}) ?0*(\d{1,4}) ?[A-Z]?$/.exec(s)) && icao[m[1]]) return ok(icao[m[1]], m[2]);
    // the airline's name
    if ((m = /^([A-Z0-9\u00c0-\u024f][A-Z0-9\u00c0-\u024f ]*?) ?(?:FLIGHT )?0*(\d{1,4})$/.exec(s)) && airline(m[1])) return ok(airline(m[1]), m[2]);
    // a number with more around it, copied from a booking: "Qantas QF2", "BA15 LHR SYD", "BA 15 on 3 January"
    const re = /(?:^| )([A-Z][A-Z0-9]|[0-9][A-Z]) ?0*(\d{1,4})[A-Z]?(?= |$)/g;
    while ((m = re.exec(s))) { if (two.has(m[1]) && !/^(?:ON|AT|TO|IN|NO)$/.test(m[1])) return ok(m[1], m[2]); re.lastIndex = m.index + 1; }
    if ((m = /^([A-Z\u00c0-\u024f][A-Z\u00c0-\u024f ]*?) 0*(\d{1,4})(?= )/.exec(s)) && airline(m[1])) return ok(airline(m[1]), m[2]);
    return null;
}

/** nothing but a flight number, for the box on Home, which also takes hotels, places and whole trips: "BA277", "tg 607", "BAW 15".
 *  A name with a number after it ("Studio 9", "Moxy 2") is left to the hotels */
export function onlyFlight(text?: string | null): string | null {
  const x = String(text || '').normalize('NFKC').trim();
  return /^(?:[a-z][a-z0-9]|[0-9][a-z]|[a-z]{3})[\s-]?\d{1,4}[a-z]?$/i.test(x) ? flightFromText(x) : null;
}

/**
 * The flights a number makes, in order. trips: our own list; from, to: what the free lookup says, which knows one part only and is
 * often a season behind; heard: a plane with this number is on that route now, which settles it.
 */
export function flightWays(trips: string[][], from?: string | null, to?: string | null, heard = false): { from: string; to: string }[] {
  const cut = (x: string[]) => x.slice(1).map((c, i) => ({ from: x[i], to: c }));
  const hit = from && to ? trips.find((x) => x.includes(from) && x.indexOf(to, x.indexOf(from) + 1) > 0) : undefined;
  if (hit) return cut(hit);
  if (from && to && (heard || !trips.length)) return [{ from, to }];
  const legs: { from: string; to: string }[] = [];
  for (const l of trips.flatMap(cut)) if (!legs.some((x) => x.from === l.from && x.to === l.to)) legs.push(l);
  return legs.slice(0, 6);
}
