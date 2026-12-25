/**
 * Flight history from another app's file (Oliver 25 Dec). Flighty: Settings, Account Data, Export Your Flights (it
 * comes by email). myFlightradar24: Settings, Export. OpenFlights: Import/Export. Columns are found by name, so an extra
 * or missing one doesn't matter. Pure, so it can be tested (lib/__tests__/flightFile.test.ts).
 */
export interface FileFlight {
  fromCode: string;
  toCode: string;
  /** "BA 117", or the airline alone when the file has no number */
  carrier?: string;
  date: string;
  departTime?: string;
  arriveTime?: string;
  seat?: string;
  aircraft?: string;
  bookingRef?: string;
  terminal?: string;
  gate?: string;
  /** minutes late reaching the gate (minus: early), when the file has both times */
  lateMin?: number;
}
export interface FlightFile {
  app: 'Flighty' | 'myFlightradar24' | 'OpenFlights' | 'file' | 'phone';
  flights: FileFlight[];
  /** rows left out: cancelled, or no airports or date we can read */
  cancelled: number;
  unread: number;
}

/** quoted commas, doubled quotes, line breaks inside quotes, ; or tab separators, a byte order mark */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, '');
  const head = s.slice(0, s.search(/\r?\n/) < 0 ? s.length : s.search(/\r?\n/));
  const sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const airport = (v: string): string | null => {
  const t = v.trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(t)) return t;
  // "Amsterdam / Schiphol (AMS/EHAM)"
  return t.match(/\(([A-Z]{3})\/[A-Z0-9]{4}\)/)?.[1] ?? t.match(/\(([A-Z]{3})\)/)?.[1] ?? null;
};
const time = (v: string): string | undefined => {
  const m = v.trim().match(/(?:^|[T ])(\d{1,2}):(\d{2})/);
  return m && +m[1] < 24 && +m[2] < 60 ? `${m[1].padStart(2, '0')}:${m[2]}` : undefined;
};
const stamp = (v: string): number | null => {
  const m = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) / 60000 : null;
};
const day = (v: string): string | null => {
  const m = v.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? m[0] : null;
};

/** null when the file isn't a list of flights */
export function parseFlightFile(text: string, airline: (code?: string | null) => string | null): FlightFile | null {
  const rows = parseCsv(text);
  if (rows.length < 2) return null;
  const head = rows[0].map((h) => h.trim().toLowerCase().replace(/_/g, ' '));
  const col = (...names: string[]) => names.map((n) => head.indexOf(n)).find((i) => i >= 0) ?? -1;
  const C = {
    date: col('date'),
    from: col('from'),
    to: col('to'),
    air: col('airline'),
    num: col('flight', 'flight number'),
    cancelled: col('canceled', 'cancelled'),
    diverted: col('diverted to'),
    dep: [col('gate departure (scheduled)'), col('take off (scheduled)'), col('gate departure (actual)'), col('dep time')],
    arr: [col('gate arrival (scheduled)'), col('landing (scheduled)'), col('gate arrival (actual)'), col('arr time')],
    seat: col('seat', 'seat number'),
    plane: col('aircraft type name', 'aircraft', 'plane'),
    pnr: col('pnr'),
    term: col('dep terminal'),
    gate: col('dep gate'),
    arrSched: col('gate arrival (scheduled)'),
    arrReal: col('gate arrival (actual)'),
  };
  if (C.date < 0 || C.from < 0 || C.to < 0) return null;
  const app: FlightFile['app'] = head.includes('flight flighty id') ? 'Flighty' : head.includes('from oid') ? 'OpenFlights' : head.includes('dep time') && head.includes('registration') ? 'myFlightradar24' : 'file';
  const out: FlightFile = { app, flights: [], cancelled: 0, unread: 0 };
  const seen = new Set<string>();
  for (const r of rows.slice(1)) {
    const g = (i: number) => (i >= 0 ? (r[i] ?? '').trim() : '');
    if (/^(true|yes|1)$/i.test(g(C.cancelled))) {
      out.cancelled++;
      continue;
    }
    const from = airport(g(C.from));
    const to = airport(g(C.diverted)) ?? airport(g(C.to));
    const date = day(g(C.date));
    if (!from || !to || !date || from === to) {
      out.unread++;
      continue;
    }
    const num = g(C.num).toUpperCase().replace(/\s+/g, '');
    const air = airline(g(C.air).match(/\(([A-Z0-9]{2})\/[A-Z]{3}\)/)?.[1] ?? g(C.air));
    // "471" beside "CPA", or the whole "DL49" in one cell ("49" with no airline can't be named)
    const full = num.match(/^([A-Z0-9]{2}|[A-Z]{3})(\d{1,4}[A-Z]?)$/);
    const bare = num.match(/^\d{1,4}[A-Z]?$/);
    let carrier: string | undefined;
    if (bare && air) carrier = `${air} ${num.replace(/^0+(?=\d)/, '')}`;
    else if (full && airline(full[1])) carrier = `${airline(full[1])} ${full[2].replace(/^0+(?=\d)/, '')}`;
    else if (air) carrier = air;
    const first = (list: number[]) => list.map((i) => time(g(i))).find(Boolean);
    const key = `${date}|${from}|${to}|${carrier ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const seat = g(C.seat).toUpperCase().replace(/^0+/, '');
    const plane = g(C.plane).replace(/\s*\([A-Z0-9]{3,4}\)$/, '');
    const [as, ar] = [stamp(g(C.arrSched)), stamp(g(C.arrReal))];
    const late = as != null && ar != null && Math.abs(ar - as) < 2880 && !airport(g(C.diverted)) ? ar - as : undefined;
    out.flights.push({
      fromCode: from,
      toCode: to,
      carrier,
      date,
      departTime: first(C.dep),
      arriveTime: first(C.arr),
      seat: /^\d{1,3}[A-Z]$/.test(seat) ? seat : undefined,
      aircraft: plane || undefined,
      terminal: g(C.term) || undefined,
      gate: g(C.gate) || undefined,
      lateMin: late,
      bookingRef: /^[A-Z0-9]{5,7}$/i.test(g(C.pnr)) ? g(C.pnr).toUpperCase() : undefined,
    });
  }
  return out.flights.length || out.cancelled || out.unread ? out : null;
}
