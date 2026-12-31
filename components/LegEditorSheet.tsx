import { Ionicons } from '../lib/SystemIcon';
import { useSafeAreaInsets } from '../lib/safeArea';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { aircraftName } from '../lib/aircraft';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../lib/TText';
import { airportByCode, estimateFlightMinutes } from '../lib/airports';
import { lookupFlightRoute, normaliseFlightNumber } from '../lib/flightLookup';
import { flightFromText } from '../lib/flightText';
import { airportTown } from '../lib/legSlots';
import { RouteNumbers } from './flights/RouteNumbers';
import { fetchFlightSchedule, fetchUsualTimes, fetchRouteFlights, routeMissText, type RouteFlight, type RouteMiss } from '../lib/flightStatus';
import { AirlineBadge } from './AirlineBadge';
import { isDemoFlight, isDemoLeg } from '../lib/demoTrip';
import { HOME_ZONES, homeZoneLabel, legTimes, parseDurationMinutes } from '../lib/homeTime';
import { lightImpact } from '../lib/haptics';
import { openExternalUrl } from '../lib/api';
import { t } from '../lib/i18n';
import { TRANSPORT_MODES, type TransportLeg, type TransportMode } from '../lib/tripExport';
import FlightTimesStrip from './FlightTimesStrip';
import { DateRangePicker } from './DateRangePicker';
import { FlightWalletButton } from './WalletPassButton';
import { closeUnlessTyping } from '../lib/tapAway';

export interface LegForm {
  mode: TransportMode;
  carrier: string;
  fromCode: string;
  toCode: string;
  date: string;
  departTime: string;
  arriveTime: string;
  /** the usual times that were filled in, with their flight and day: changed by hand, they are no longer "usual" */
  usual?: string;
  duration: string;
  cost: string;
  notes: string;
  seat: string;
  terminal: string;
  /** optional so older callers keep working */
  gate?: string;
  aircraft?: string;
  bookingRef: string;
}

export interface LegEditorSeed {
  eyebrow: string;
  title: string;
  form: LegForm;
  /** codes we guessed (nearest airport, home): a flight-number lookup may replace them */
  guessedCodes: boolean;
  isNew: boolean;
}

type Colors = {
  pageBg: string;
  cardBg: string;
  cardBorder: string;
  pillBg: string;
  ink: string;
  sub: string;
  muted: string;
  orange: string;
  deep: string;
  accent: string;
};

/** "0725", "7.25", "7:25" → "07:25"; anything else → "" */
export function normTime(v: string): string {
  // full-width digits and colons from some Android/Asian keyboards, "7:25 am", "07 25", "7-25"
  let s = v
    .replace(/[\uFF10-\uFF19]/g, (d) => String.fromCharCode(d.charCodeAt(0) - 0xff10 + 48))
    .replace(/[\uFF1A\uFE13]/g, ':')
    .trim()
    .toLowerCase();
  const ap = s.match(/\s*([ap])\.?\s*m?\.?$/);
  if (ap) s = s.slice(0, ap.index).trim();
  s = s.replace(/[.h\s-]+/g, ':');
  let m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) m = s.match(/^(\d{1,2})(\d{2})$/);
  if (!m && ap) m = s.match(/^(\d{1,2})()$/);
  if (!m) return '';
  let h = +m[1];
  const mi = m[2] ? +m[2] : 0;
  if (ap) {
    if (h < 1 || h > 12) return '';
    h = (h % 12) + (ap[1] === 'p' ? 12 : 0);
  }
  return h < 24 && mi < 60 ? `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}` : '';
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** "2026-12-11", "11/12/2026", "11 Dec 2026", "11 Dec" → "2026-12-11"; anything else → "" */
export function normDate(v: string, fallbackYear = new Date().getFullYear()): string {
  // "Sun 13 Dec", "13th Dec", "Dec 13", "13-Dec-2026", "2026/12/13", "13/12" all read as a date
  const s = v
    .trim()
    .toLowerCase()
    .replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/, '')
    .replace(/(\d)(st|nd|rd|th)\b/g, '$1')
    .replace(/,/g, ' ')
    .replace(/\s+/g, ' ');
  const nextTime = (mo: number, d: number) => {
    // no year typed: the next time that date comes round (13 Jan typed in December means next January)
    const thisYear = iso(fallbackYear, mo, d);
    return thisYear && thisYear < new Date().toISOString().slice(0, 10) ? iso(fallbackYear + 1, mo, d) : thisYear;
  };
  const yr = (y: string) => (y.length === 2 ? 2000 + +y : +y);
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/);
  if (m) return iso(yr(m[3]), +m[2], +m[1]) || iso(yr(m[3]), +m[1], +m[2]); // day first; month first if that can't be
  m = s.match(/^(\d{1,2})[/.](\d{1,2})$/);
  if (m) return nextTime(+m[2], +m[1]);
  const mon = (w: string) => MONTHS.indexOf(w.slice(0, 3)) + 1;
  m = s.match(/^(\d{1,2})[\s-]*([a-z]{3,})\.?(?:[\s-]+(\d{2}|\d{4}))?$/);
  if (m && mon(m[2])) return m[3] ? iso(yr(m[3]), mon(m[2]), +m[1]) : nextTime(mon(m[2]), +m[1]);
  m = s.match(/^([a-z]{3,})\.?[\s-]*(\d{1,2})(?:[\s-]+(\d{2}|\d{4}))?$/);
  if (m && mon(m[1])) return m[3] ? iso(yr(m[3]), mon(m[1]), +m[2]) : nextTime(mon(m[1]), +m[2]);
  return '';
}
function iso(y: number, mo: number, d: number): string {
  // a real calendar day only: "31 Feb" is not a date (it used to roll over into March)
  if (mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(y, mo, 0)).getUTCDate()) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}
function fmtMins(m: number): string {
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`;
}

const usualMark = (carrier?: string, date?: string, dep?: string | null, arr?: string | null) => [(carrier || '').replace(/\s/g, '').toUpperCase(), date, dep, arr].join('|');

/** What gets saved: arrival typed in wins (delays), else the flight length, else nothing (the app estimates). */
export function formToLeg(form: LegForm, base: TransportLeg | undefined, homeZone: string, costToUsd: (n: number) => number | undefined): TransportLeg {
  const date = normDate(form.date);
  const departTime = normTime(form.departTime);
  const arriveTyped = normTime(form.arriveTime);
  const code = (c: string) => (/^[A-Za-z]{3}$/.test(c.trim()) ? c.trim().toUpperCase() : undefined);
  const parsedCost = Number(form.cost.replace(/[^0-9.]/g, ''));
  const leg: TransportLeg = {
    ...(base || {}),
    mode: form.mode,
    carrier: form.carrier.trim() || undefined,
    notes: form.notes.trim() || undefined,
    date: date || undefined,
    departTime: departTime || undefined,
    fromCode: code(form.fromCode),
    toCode: code(form.toCode),
    seat: form.seat.trim() || undefined,
    terminal: form.terminal.trim().replace(/^t\s*/i, '') || undefined,
    gate: form.gate?.trim().toUpperCase() || undefined,
    aircraft: form.aircraft?.trim() || undefined,
    bookingRef: form.bookingRef.trim().toUpperCase() || undefined,
    cost: Number.isFinite(parsedCost) && parsedCost > 0 ? costToUsd(parsedCost) : undefined,
    arriveTime: undefined,
    duration: undefined,
    usualTimes: undefined,
  };
  const mark = usualMark(form.carrier, date, departTime, arriveTyped);
  if (form.usual === mark || (base?.usualTimes && usualMark(base.carrier, base.date, base.departTime, base.arriveTime) === mark)) leg.usualTimes = true;
  const durMins = parseDurationMinutes(form.duration);
  if (arriveTyped) {
    leg.arriveTime = arriveTyped;
    const lt = legTimes({ ...leg, duration: undefined }, homeZone);
    leg.duration = lt.durationLabel && !lt.estimated ? lt.durationLabel : durMins ? fmtMins(durMins) : undefined;
  } else if (durMins) {
    leg.duration = fmtMins(durMins);
    const lt = legTimes(leg, homeZone);
    if (lt.arriveHHMM) leg.arriveTime = lt.arriveHHMM;
  }
  return leg;
}

const FLIGHT_EXAMPLES = ['SQ 322', 'EK 7', 'QF 1', 'TG 917', 'CX 251', 'AA 100', 'LH 400', 'QR 7', 'NH 212', 'DL 1', 'AF 22', 'BA 15'];

export default function LegEditorSheet({
  seed,
  base,
  homeZone,
  onChangeHomeZone,
  onSave,
  onClear,
  onClose,
  colors: c,
  curSymbol,
  costToUsd,
}: {
  seed: LegEditorSeed | null;
  base?: TransportLeg;
  homeZone: string;
  onChangeHomeZone: (zone: string) => void;
  onSave: (leg: TransportLeg) => void;
  onClear: () => void;
  onClose: () => void;
  colors: Colors;
  curSymbol: string;
  costToUsd: (n: number) => number | undefined;
}) {
  // Android's three buttons lay over the last button on the sheet (Oliver, 29 Dec 2026)
  const insets = useSafeAreaInsets();
  const [f, setF] = useState<LegForm | null>(seed?.form ?? null);
  const [more, setMore] = useState(false);
  const [zonesOpen, setZonesOpen] = useState(false);
  // the page's own safe areas: inside a see-through pop-up the native ones are zero on a folded Duo (28 Dec 2026)
  const side = useSafeAreaInsets();
  const [routeNote, setRouteNote] = useState<string | null>(null);
  /** a number that makes two flights (QF1): tap the part you fly */
  const [parts, setParts] = useState<{ flight: string; all: { from: string; to: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const guessed = useRef(false);

  useEffect(() => {
    setF(seed?.form ?? null);
    setMore(Boolean(seed && (seed.form.seat || seed.form.terminal || seed.form.gate || seed.form.aircraft || seed.form.bookingRef || seed.form.cost || seed.form.notes)));
    setZonesOpen(false);
    setRouteNote(null);
    setSchedOffer(null);
    guessed.current = Boolean(seed?.guessedCodes);
  }, [seed]);

  const set = (patch: Partial<LegForm>) => setF((cur) => (cur ? { ...cur, ...patch } : cur));
  const flying = f?.mode === 'flight' || f?.mode === 'seaplane';
  const [longAgo] = useState(() => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const numberOf = (x: string) => (flying ? flightFromText(x) : normaliseFlightNumber(x));
  const flightNo = f ? numberOf(f.carrier) : null;
  const liveFlight = useRef<string | null>(null);
  liveFlight.current = flightNo;

  // usual times offered when the ones typed differ from the airline's schedule
  const [schedOffer, setSchedOffer] = useState<{ departTime: string; arriveTime: string } | null>(null);

  /**
   * Flight number → airports and usual times. The airline schedule (looked up by the real flight number) wins;
   * the free route database is only a fallback, because it is keyed by radio callsign, which for some airlines
   * (e.g. BA 803) belongs to a different route. Airports or times you typed are never replaced without asking.
   */
  const findRoute = async (force: boolean) => {
    if (!f || !flightNo) return;
    // demo flights on the example trip: no lookups at all
    // only while it is still the example flight: change the number or date and it's your own flight, so look it up
    if (isDemoLeg(f as never) && isDemoFlight(f.carrier, normDate(f.date))) return;
    const userAirports = Boolean(f.fromCode && f.toCode && !guessed.current);
    if (!force && userAirports && normTime(f.departTime) && normTime(f.arriveTime)) return;
    setBusy(true);
    setSchedOffer(null);
    // no date yet: the free list first, so a timetable lookup is only spent once the day is known (Oliver, 26 Dec 2026)
    const when = normDate(f.date) || null;
    // a short number looked up by itself may be half typed (BA1 of BA117): the free list only, never a timetable lookup (28 Dec 2026)
    const quick = !force && !/\d{3}/.test(flightNo.slice(2));
    const free = when && !quick ? null : await lookupFlightRoute(flightNo);
    const sch0 = free || quick ? null : await fetchFlightSchedule(flightNo, when);
    // a number that makes two flights: the times of the part whose airports are here, never the other part's (28 Dec 2026)
    const here = userAirports ? sch0?.legs?.find((l) => l.fromCode === f.fromCode.toUpperCase() && l.toCode === f.toCode.toUpperCase()) : undefined;
    const sch = sch0 && here ? { ...sch0, ...here } : sch0;
    const r0 = free ?? (sch?.fromCode && sch?.toCode && !sch.legs?.length ? null : await lookupFlightRoute(flightNo));
    // the airports already here are one of its parts: that part it is
    const own = userAirports ? r0?.parts?.find((x) => x.from === f.fromCode.toUpperCase() && x.to === f.toCode.toUpperCase()) : undefined;
    const r = r0 && own ? { ...r0, fromCode: own.from, toCode: own.to } : r0;
    setBusy(false);
    // the flight number was changed (or another leg opened) while we waited: this answer is for something else
    if (liveFlight.current !== flightNo) return;
    const setIfSame = (patch: Partial<LegForm>) =>
      setF((cur) => (cur && numberOf(cur.carrier) === flightNo ? { ...cur, ...patch } : cur));
    setParts(r0?.parts && r0.parts.length > 1 && !own ? { flight: flightNo, all: r0.parts } : null);
    const from = sch?.fromCode || r?.fromCode || null;
    const to = sch?.toCode || r?.toCode || null;
    const fromName = (from && airportByCode(from)?.name) || r?.fromCity || from || '';
    const toName = (to && airportByCode(to)?.name) || r?.toCity || to || '';
    const notes: string[] = [];
    if (from && to) {
      const differs = userAirports && (f.fromCode.toUpperCase() !== from || f.toCode.toUpperCase() !== to);
      if (!userAirports || (force && !sch)) {
        // an automatic lookup's airports stay "guessed", so the full number (BA8 → BA80 → BA800) can still replace them
        guessed.current = !force;
        setIfSame({ fromCode: from, toCode: to });
        notes.push(t('{flight} usually flies {from} → {to}.', { flight: flightNo, from: fromName, to: toName }));
      } else if (differs) {
        // a schedule match is reliable; the callsign database is not, so we only mention it
        if (sch && force) {
          setIfSame({ fromCode: from, toCode: to });
          notes.push(t('{flight} usually flies {from} → {to}.', { flight: flightNo, from: fromName, to: toName }));
        } else {
          notes.push(
            t('Our lookup says {flight} flies {from} → {to}; your airports are kept. Check the flight number.', {
              flight: flightNo,
              from: fromName,
              to: toName,
            })
          );
        }
      }
    }
    if (sch?.aircraft && !f.aircraft) {
      setF((cur) => (cur && numberOf(cur.carrier) === flightNo && !cur.aircraft ? { ...cur, aircraft: aircraftName(sch.aircraft) } : cur));
    }
    // times only when the airline's data has this flight on this exact date; never another day's times
    // (Oliver 17 Dec 2026: "You're literally creating a fake time for a flight that people rely on")
    const sameAirports = !userAirports || (force && !!sch) || (f.fromCode.toUpperCase() === from && f.toCode.toUpperCase() === to);
    let datedTimes = sameAirports && sch?.day === 'matched' && Boolean(sch.departTime && sch.arriveTime);
    const day = normDate(f.date) || null;
    // (that day's whole list costs two paid lookups, so only when the button was pressed, never by itself)
    // far off, that day's own times are not out yet: the usual ones go in, marked, and are checked again nearer the day
    const usual = !datedTimes && !quick && day && from && to && !normTime(f.departTime) && !normTime(f.arriveTime) ? await fetchUsualTimes(flightNo, day, { from, to }) : null;
    if (liveFlight.current !== flightNo) return;
    if (usual) {
      setF((cur) =>
        cur && numberOf(cur.carrier) === flightNo && normDate(cur.date) === day && !normTime(cur.departTime) && !normTime(cur.arriveTime)
          ? { ...cur, departTime: usual.departTime!, arriveTime: usual.arriveTime!, usual: usualMark(cur.carrier, day, usual.departTime, usual.arriveTime) }
          : cur
      );
      autoTimes.current = `${usual.departTime}|${usual.arriveTime}`;
      notes.push(t('Usual times filled in. We check them again nearer the day.'));
    } else if (sch && !datedTimes && from && to && force) {
      const ans = await fetchRouteFlights(from, to, day);
      if (liveFlight.current !== flightNo) return;
      const mine = ans?.flights?.find((x) => x.flight === flightNo);
      if (mine) {
        sch.departTime = mine.departTime;
        sch.arriveTime = mine.arriveTime;
        sch.day = 'matched';
        datedTimes = true;
      } else if (!normTime(f.departTime)) {
        notes.push(t(routeMissText(ans && !ans.flights ? ans.reason : 'not_found')));
      }
    } else if (!datedTimes && !normTime(f.departTime) && !(quick && (day || !from))) notes.push(t(routeMissText(day ? 'not_found' : 'need_date')));
    if (sch && datedTimes && sch.departTime && sch.arriveTime) {
      const typedDep = normTime(f.departTime);
      const typedArr = normTime(f.arriveTime);
      if (!typedDep) {
        setF((cur) =>
          cur && numberOf(cur.carrier) === flightNo
            ? {
                ...cur,
                departTime: normTime(cur.departTime) ? cur.departTime : sch.departTime || '',
                arriveTime: normTime(cur.arriveTime) ? cur.arriveTime : sch.arriveTime || '',
              }
            : cur
        );
        // times we filled in follow the date: change the day and they are looked up again
        autoTimes.current = `${sch.departTime}|${sch.arriveTime}`;
        notes.push(t('Times for that date filled in.'));
      } else if (typedDep !== sch.departTime || (typedArr && typedArr !== sch.arriveTime)) {
        setSchedOffer({ departTime: sch.departTime, arriveTime: sch.arriveTime });
        notes.push(t('On that date it is timetabled {dep} → {arr}.', { dep: sch.departTime, arr: sch.arriveTime }));
      }
    }
    if (notes.length) setRouteNote(`${notes.join(' ')} ${t('Check against your booking.')}`);
    else if (force && from && to) {
      // found, and it matches what's already there: say so (this used to say "Couldn't find")
      const times = datedTimes ? ` ${sch!.departTime} → ${sch!.arriveTime}` : '';
      setRouteNote(t('{flight} found: {from} → {to}{times}. It matches your details.', { flight: flightNo, from, to, times }));
    } else if (force) setRouteNote(t('Couldn’t find {flight}. Add the airports from your booking.', { flight: flightNo }));
  };
  // the times the lookup filled in (not typed): a new date looks them up again for that weekday
  const autoTimes = useRef<string | null>(null);
  const legDate = f ? normDate(f.date) : '';
  useEffect(() => {
    if (!f || !flightNo || !flying || !legDate || !autoTimes.current) return;
    if (`${normTime(f.departTime)}|${normTime(f.arriveTime)}` !== autoTimes.current) return;
    setF((cur) => (cur ? { ...cur, departTime: '', arriveTime: '' } : cur));
    autoTimes.current = null;
    const tm = setTimeout(() => void findRoute(false), 300);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legDate]);
  useEffect(() => {
    // "BA8" and "BA80" are real flights on other routes: don't look up a number that is still being typed
    // (short ones like QF1 are real too, 28 Dec 2026: they wait a little longer)
    if (!flightNo || !flying) return;
    const tm = setTimeout(() => void findRoute(false), /\d{3}/.test(flightNo.slice(2)) ? 1200 : 2600);
    return () => clearTimeout(tm);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flightNo, flying]);

  /**
   * Both airports typed and no flight yet: list the flights on that route with their usual times, so you pick
   * yours instead of guessing (Oliver 15 Dec 2026). The numbers come from the free list (RouteNumbers); that day's own
   * list with times costs two paid lookups, so it is only asked for when the button is pressed (Oliver, 26 Dec 2026).
   */
  const [routeFlights, setRouteFlights] = useState<RouteFlight[] | null>(null);
  const [routeMiss, setRouteMiss] = useState<RouteMiss | null>(null);
  const [routeBusy, setRouteBusy] = useState(false);
  // the date is part of the search: flights and times are that day's own (Oliver 17 Dec 2026: "No guesses ever")
  const routeKey = f && f.mode === 'flight' && airportByCode(f.fromCode) && airportByCode(f.toCode) && f.fromCode.toUpperCase() !== f.toCode.toUpperCase()
    ? `${f.fromCode.toUpperCase()}${f.toCode.toUpperCase()}@${normDate(f.date) || ''}`
    : null;
  const liveRoute = useRef<string | null>(null);
  liveRoute.current = routeKey;
  const demoFlight = Boolean(f && isDemoLeg(f as never) && isDemoFlight(f.carrier, normDate(f.date)));
  useEffect(() => {
    setRouteFlights(null);
    setRouteMiss(null);
  }, [routeKey]);
  const seeTimes = async () => {
    if (!routeKey || routeBusy) return;
    lightImpact();
    setRouteBusy(true);
    const ans = await fetchRouteFlights(routeKey.slice(0, 3), routeKey.slice(3, 6), routeKey.slice(7) || null).catch(() => null);
    setRouteBusy(false);
    if (liveRoute.current !== routeKey || !ans) return;
    setRouteFlights(ans.flights);
    setRouteMiss(ans.flights ? null : ans.reason);
  };
  const pickRouteFlight = (x: RouteFlight) => {
    lightImpact();
    guessed.current = false;
    setSchedOffer(null);
    setF((cur) =>
      cur
        ? {
            ...cur,
            carrier: `${x.flight.slice(0, 2)} ${x.flight.slice(2)}`,
            // that date's own timetable
            departTime: x.departTime,
            arriveTime: x.arriveTime,
            aircraft: cur.aircraft || (x.aircraft ? aircraftName(x.aircraft) : cur.aircraft),
          }
        : cur
    );
    setRouteNote(t('Times for that date filled in.'));
  };

  // live preview: typed arrival wins, then flight length, then a typical time for the distance
  // a different airline's flight as the example each time (Oliver 10 Dec: always "BA 800" read as if only BA worked)
  const [flightExample] = useState(() => FLIGHT_EXAMPLES[Math.floor(Math.random() * FLIGHT_EXAMPLES.length)]);
  const preview = useMemo(() => {
    if (!f) return null;
    const leg = formToLeg(f, undefined, homeZone, () => undefined);
    const lt = legTimes(leg, homeZone);
    const est = !leg.duration && !leg.arriveTime ? estimateFlightMinutes(leg.fromCode, leg.toCode) : null;
    return { leg, lt, est };
  }, [f, homeZone]);

  if (!seed || !f) return null;
  const inputStyle = [styles.input, { backgroundColor: c.pillBg, borderColor: c.cardBorder, color: c.ink }];
  const label = (s: string) => <Text style={[styles.label, { color: c.sub }]}>{s}</Text>;
  const lt = preview?.lt;
  const autoArrive = !normTime(f.arriveTime) && lt?.arriveLocal ? lt.arriveLocal : '';
  const durHint =
    normTime(f.arriveTime) && lt?.durationLabel && !lt.estimated
      ? t('{d} from your times', { d: lt.durationLabel })
      : preview?.est
        ? t('About {d} for this distance', { d: fmtMins(preview.est) })
        : '';

  // the flight number box: first for ferries and trains; for flights it comes after the list of flights on the route
  const whichFlight = f ? (
            <View style={{ gap: 6 }}>
              {label(flying ? t('Flight number (filled in when you pick a flight)') : t('Operator (optional)'))}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={f.carrier}
                  onChangeText={(v) => set({ carrier: v })}
                  placeholder={flying ? `e.g. ${flightExample}` : t('e.g. Lomprayah ferry')}
                  placeholderTextColor={c.muted}
                  autoCapitalize={flying ? 'characters' : 'words'}
                  autoCorrect={false}
                  style={[...inputStyle, { flex: 1, fontSize: 17, fontWeight: '800' }]}
                />
                {flying && flightNo ? (
                  <Pressable
                    onPress={() => void findRoute(true)}
                    style={[styles.smallBtn, { backgroundColor: c.orange }]}
                    accessibilityRole="button"
                  >
                    {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 13 }}>{t('Find')}</Text>}
                  </Pressable>
                ) : null}
              </View>
              {routeNote ? <Text style={{ color: c.sub, fontSize: 12 }}>{routeNote}</Text> : null}
              {parts && parts.flight === flightNo ? (
                <View style={{ gap: 7 }}>
                  <Text style={{ color: c.ink, fontSize: 15, fontWeight: '800' }}>{t('Which flight is yours?')}</Text>
                  {parts.all.map((x) => {
                    const on = f.fromCode.toUpperCase() === x.from && f.toCode.toUpperCase() === x.to;
                    return (
                      <Pressable
                        key={`${x.from}${x.to}`}
                        // times found for another part are never left on this one
                        onPress={() => { if (on) return; autoTimes.current = null; setSchedOffer(null); setRouteNote(null); set({ fromCode: x.from, toCode: x.to, departTime: '', arriveTime: '' }); }}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: on }}
                        style={{ minHeight: 46, justifyContent: 'center', borderRadius: 14, borderWidth: 2, borderColor: on ? c.orange : c.cardBorder, backgroundColor: c.pillBg, paddingHorizontal: 12, paddingVertical: 8 }}
                      >
                        <Text style={{ color: c.ink, fontSize: 15.5, fontWeight: '800' }}>{airportTown(x.from)} {t('to')} {airportTown(x.to)}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              {schedOffer ? (
                <Pressable
                  onPress={() => {
                    set({ departTime: schedOffer.departTime, arriveTime: schedOffer.arriveTime });
                    setSchedOffer(null);
                  }}
                  style={{ alignSelf: 'flex-start', backgroundColor: c.pillBg, borderColor: c.cardBorder, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}
                  accessibilityRole="button"
                >
                  <Text style={{ color: c.orange, fontWeight: '900', fontSize: 13 }}>
                    {t('Use {dep} → {arr}', { dep: schedOffer.departTime, arr: schedOffer.arriveTime })}
                  </Text>
                </Pressable>
              ) : null}
            </View>
  ) : null;

  return (
    <Modal visible transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        {/* Duo: clear of the status rail down the right edge (Oliver 19 Dec, close X under it) */}
        <View style={{ flex: 1, justifyContent: 'flex-end', paddingRight: side.right, paddingLeft: side.left }}>
        <Pressable accessibilityRole="button" style={StyleSheet.absoluteFill} onPress={closeUnlessTyping(onClose)} />
        <View style={[styles.card, Platform.OS === 'android' && { paddingBottom: insets.bottom + 16 }, { backgroundColor: c.pageBg, borderColor: c.cardBorder }]}>
          <View style={styles.head}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.eyebrow, { color: c.deep }]}>{seed.eyebrow}</Text>
              <Text style={[styles.title, { color: c.ink }]} numberOfLines={2}>
                {seed.title}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Close')}>
              <Ionicons name="close" size={24} color={c.ink} />
            </Pressable>
          </View>

          <ScrollView keyboardDismissMode="on-drag"
            style={{ flexGrow: 0, flexShrink: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: 14, paddingBottom: 6 }}
            showsVerticalScrollIndicator={false}
          >
            {/* 1. how */}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {TRANSPORT_MODES.map((m) => {
                const on = f.mode === m.key;
                return (
                  <Pressable accessibilityRole="button"
                    key={m.key}
                    onPress={() => set({ mode: m.key })}
                    style={[styles.chip, { backgroundColor: on ? c.orange : c.cardBg, borderColor: on ? c.orange : c.cardBorder }]}
                  >
                    <Text style={{ color: on ? '#FFFFFF' : c.ink, fontWeight: '800', fontSize: 13 }}>
                      {m.emoji} {m.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {flying ? null : whichFlight}
            {flying ? (
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                {(['fromCode', 'toCode'] as const).map((k, i) => {
                  const ap = airportByCode(f[k]);
                  return (
                    <React.Fragment key={k}>
                      {i === 1 ? <Ionicons name="arrow-forward" size={18} color={c.muted} style={{ marginTop: 14 }} /> : null}
                      <View style={{ flex: 1, gap: 4 }}>
                        {label(k === 'fromCode' ? t('From') : t('To'))}
                        <TextInput
                          value={f[k]}
                          onChangeText={(v) => {
                            guessed.current = false;
                            set({ [k]: v.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() } as Partial<LegForm>);
                          }}
                          placeholder={k === 'fromCode' ? 'LHR' : 'KEF'}
                          placeholderTextColor={c.muted}
                          autoCapitalize="characters"
                          autoCorrect={false}
                          maxLength={3}
                          style={[...inputStyle, { fontSize: 17, fontWeight: '900', textAlign: 'center' }]}
                        />
                        <Text style={{ color: c.sub, fontSize: 11 }} numberOfLines={1}>
                          {ap ? ap.name : ' '}
                        </Text>
                      </View>
                    </React.Fragment>
                  );
                })}
              </View>
            ) : null}

            {/* flights: where from, where to, which day, then pick the flight (Oliver 15 Dec 2026) */}
            {flying ? (
              <View style={{ gap: 6 }}>
                {label(t('Date'))}
                <Pressable
                  onPress={() => setDateOpen(true)}
                  accessibilityRole="button"
                  accessibilityLabel={t('Date')}
                  style={[...inputStyle, { flexDirection: 'row', alignItems: 'center', gap: 10 }]}
                >
                  <Ionicons name="calendar-outline" size={18} color={c.orange} />
                  <Text style={{ color: normDate(f.date) ? c.ink : c.muted, fontSize: 17, fontWeight: '800', flex: 1 }}>
                    {normDate(f.date)
                      ? new Date(`${normDate(f.date)}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
                      : t('Pick the day you fly')}
                  </Text>
                  <Ionicons name="chevron-down" size={16} color={c.muted} />
                </Pressable>
              </View>
            ) : null}

            {flying && routeKey && !demoFlight && !flightNo && !routeFlights && !routeBusy ? (
              <View style={{ gap: 12 }}>
                <RouteNumbers from={routeKey.slice(0, 3)} to={routeKey.slice(3, 6)} ink={c.ink} sub={c.sub} tile={c.pillBg} line={c.cardBorder} label={[styles.label, { color: c.sub }]} note={false} onPick={(n) => { lightImpact(); guessed.current = false; set({ carrier: `${n.slice(0, 2)} ${n.slice(2)}` }); }} />
                {routeKey.length > 7 ? (
                  <Pressable onPress={() => void seeTimes()} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
                    <Text style={{ color: c.deep, fontSize: 15, fontWeight: '800' }}>{t('See every flight that day, with times')}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            {flying && routeKey && routeMiss && !flightNo ? (
              <Text style={{ color: c.sub, fontSize: 13, lineHeight: 18 }}>{t(routeMissText(routeMiss))}</Text>
            ) : null}
            {flying && routeKey && (routeBusy || (routeFlights && (!flightNo || routeFlights.some((x) => x.flight === flightNo)))) ? (
              <View style={{ gap: 6 }}>
                {label(t('Flights on this route'))}
                {routeBusy && !routeFlights ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
                    <ActivityIndicator size="small" color={c.orange} />
                    <Text style={{ color: c.sub, fontSize: 13 }}>{t('Finding flights…')}</Text>
                  </View>
                ) : null}
                {(routeFlights || []).map((x) => {
                  const picked = x.flight === flightNo;
                  return (
                    <Pressable
                      key={x.flight}
                      onPress={() => pickRouteFlight(x)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: picked }}
                      accessibilityLabel={`${x.airline || ''} ${x.flight}, ${x.departTime} to ${x.arriveTime}`}
                      style={[
                        styles.routeRow,
                        { backgroundColor: picked ? c.orange + '14' : c.pillBg, borderColor: picked ? c.orange : c.cardBorder },
                      ]}
                    >
                      <View style={{ width: 120, alignItems: 'flex-start', overflow: 'hidden' }}>
                        <AirlineBadge carrier={x.flight} height={24} />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        {/* that date's own timetable */}
                        <Text style={{ color: c.ink, fontSize: 16, fontWeight: '900' }} numberOfLines={1}>
                          {x.departTime} → {x.arriveTime}
                          {x.days > 0 ? <Text style={{ color: c.orange, fontSize: 12, fontWeight: '900' }}>{` +${x.days}`}</Text> : null}
                        </Text>
                        <Text style={{ color: c.sub, fontSize: 12 }} numberOfLines={1}>
                          {[`${x.flight.slice(0, 2)} ${x.flight.slice(2)}`, x.airline, x.aircraft ? aircraftName(x.aircraft) : null].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <Ionicons name={picked ? 'checkmark-circle' : 'add-circle-outline'} size={22} color={c.orange} />
                    </Pressable>
                  );
                })}
                {routeFlights ? (
                  <Text style={{ color: c.muted, fontSize: 11 }}>{t('That day’s times, local at each airport. Tap yours, or type the flight number.')}</Text>
                ) : null}
              </View>
            ) : null}

            {flying ? whichFlight : null}

            {/* 3. when (local times at each end) */}
            <View style={{ gap: 6 }}>
              {label(flying ? t('Times (local at each airport)') : t('When'))}
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {flying ? null : (
                <View style={{ flex: 1.3, gap: 3 }}>
                  <Text style={[styles.mini, { color: c.muted }]}>{t('Date')}</Text>
                  <TextInput
                    value={f.date}
                    onChangeText={(v) => set({ date: v })}
                    onBlur={() => normDate(f.date) && set({ date: normDate(f.date) })}
                    placeholder="e.g. 13 Jan"
                    placeholderTextColor={c.muted}
                    autoCorrect={false}
                    style={inputStyle}
                  />
                </View>
                )}
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.mini, { color: c.muted }]}>{t('Departs')}</Text>
                  <TextInput
                    value={f.departTime}
                    onChangeText={(v) => set({ departTime: v })}
                    onBlur={() => normTime(f.departTime) && set({ departTime: normTime(f.departTime) })}
                    placeholder="hh:mm"
                    placeholderTextColor={c.muted}
                    keyboardType="numbers-and-punctuation"
                    style={inputStyle}
                  />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={[styles.mini, { color: c.muted }]}>{t('Lands')}</Text>
                  <TextInput
                    value={f.arriveTime}
                    onChangeText={(v) => set({ arriveTime: v })}
                    onBlur={() => normTime(f.arriveTime) && set({ arriveTime: normTime(f.arriveTime) })}
                    placeholder={autoArrive ? `≈${autoArrive}` : 'hh:mm'}
                    placeholderTextColor={c.muted}
                    keyboardType="numbers-and-punctuation"
                    style={inputStyle}
                  />
                </View>
              </View>
              {f.date.trim() && !normDate(f.date) ? (
                <Text style={[styles.mini, { color: c.accent }]}>{t('Date not recognised: try 13 Dec or 13/12/2026')}</Text>
              ) : !f.date.trim() && (normTime(f.departTime) || normTime(f.arriveTime)) ? (
                <Text style={[styles.mini, { color: c.accent }]}>{t('Add the date so the countdown and landing time can show')}</Text>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[styles.mini, { color: c.muted }]}>{flying ? t('Flight time') : t('Journey time')}</Text>
                <TextInput
                  value={f.duration}
                  onChangeText={(v) => set({ duration: v, arriveTime: '' })}
                  placeholder={normTime(f.arriveTime) && lt?.durationLabel && !lt.estimated ? lt.durationLabel : preview?.est ? fmtMins(preview.est) : '1h 05m'}
                  placeholderTextColor={c.muted}
                  style={[...inputStyle, { flex: 1, paddingVertical: 8 }]}
                />
              </View>
              {/* last night's flight, or last week's added for the record, is no mistake; months ago is mostly the wrong year */}
              {normDate(f.date) && normDate(f.date) < longAgo ? (
                <Text style={{ color: '#F59E0B', fontSize: 12, fontWeight: '700' }}>
                  {t('That date has already passed. Check the year.')}
                </Text>
              ) : null}
              {!normTime(f.departTime) && flying ? (
                <Text style={{ color: c.sub, fontSize: 11.5 }}>
                  {t('Add the departure time to see when you land, in local and {home} time, and to follow the flight on the map.', { home: homeZoneLabel(homeZone) })}
                </Text>
              ) : null}
              {durHint ? <Text style={{ color: c.sub, fontSize: 11.5 }}>{durHint}</Text> : null}
              {flying ? (
                <Text style={{ color: c.muted, fontSize: 11.5 }}>
                  {t('Delayed? Type the new landing time and the map and progress update.')}
                </Text>
              ) : null}
            </View>

            {/* 4. the result, in local and home time */}
            {flying && lt ? (
              <View style={{ gap: 6 }}>
                <FlightTimesStrip
                  lt={lt}
                  fromCode={preview?.leg.fromCode}
                  toCode={preview?.leg.toCode}
                  colors={{ ink: c.ink, sub: c.sub, accent: c.accent, bg: c.cardBg, border: c.cardBorder }}
                />
                <Pressable onPress={() => setZonesOpen((o) => !o)} hitSlop={6} accessibilityRole="button">
                  <Text style={{ color: c.sub, fontSize: 12 }}>
                    {t('Home time: {zone}', { zone: homeZoneLabel(homeZone) })}
                    <Text style={{ color: c.orange, fontWeight: '800' }}>  {zonesOpen ? t('Done') : t('Change')}</Text>
                  </Text>
                </Pressable>
                {zonesOpen ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {HOME_ZONES.map((z) => {
                      const on = z.zone === homeZone;
                      return (
                        <Pressable accessibilityRole="button"
                          key={z.zone}
                          onPress={() => {
                            lightImpact();
                            onChangeHomeZone(z.zone);
                            setZonesOpen(false);
                          }}
                          style={[styles.zoneChip, { backgroundColor: on ? c.orange : c.cardBg, borderColor: on ? c.orange : c.cardBorder }]}
                        >
                          <Text style={{ color: on ? '#FFFFFF' : c.ink, fontSize: 12, fontWeight: '700' }}>{z.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
                {flightNo && f.mode === 'flight' ? (
                  <Pressable
                    onPress={() => void openExternalUrl(`https://www.google.com/search?q=${encodeURIComponent(`${flightNo} flight status`)}`)}
                    hitSlop={6}
                    accessibilityRole="link"
                  >
                    <Text style={{ color: c.orange, fontSize: 12.5, fontWeight: '800' }}>{t('Live status and delays on Google ↗')}</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}

            {/* 5. extras, folded away */}
            <Pressable onPress={() => setMore((m) => !m)} style={styles.moreRow} accessibilityRole="button">
              <Text style={{ color: c.ink, fontWeight: '800', fontSize: 14 }}>{t('Seat, terminal, gate, aircraft, booking ref, cost, notes')}</Text>
              <Ionicons name={more ? 'chevron-up' : 'chevron-down'} size={18} color={c.muted} />
            </Pressable>
            {more ? (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput value={f.seat} onChangeText={(v) => set({ seat: v })} placeholder={t('Seat')} placeholderTextColor={c.muted} style={[...inputStyle, { flex: 1 }]} />
                  <TextInput value={f.terminal} onChangeText={(v) => set({ terminal: v })} placeholder={t('Terminal')} placeholderTextColor={c.muted} style={[...inputStyle, { flex: 1 }]} />
                  <TextInput value={f.gate ?? ''} onChangeText={(v) => set({ gate: v })} placeholder={t('Gate')} placeholderTextColor={c.muted} autoCapitalize="characters" style={[...inputStyle, { flex: 1 }]} />
                </View>
                <TextInput
                  value={f.aircraft ?? ''}
                  onChangeText={(v) => set({ aircraft: v })}
                  onBlur={() => f.aircraft && set({ aircraft: aircraftName(f.aircraft) })}
                  placeholder={t('Aircraft (e.g. 787-9, A350)')}
                  placeholderTextColor={c.muted}
                  style={inputStyle}
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={f.bookingRef}
                    onChangeText={(v) => set({ bookingRef: v })}
                    placeholder={t('Booking ref')}
                    placeholderTextColor={c.muted}
                    autoCapitalize="characters"
                    style={[...inputStyle, { flex: 1.3 }]}
                  />
                  <TextInput
                    value={f.cost}
                    onChangeText={(v) => set({ cost: v })}
                    placeholder={`${t('Cost')} (${curSymbol.trim()})`}
                    placeholderTextColor={c.muted}
                    keyboardType="numeric"
                    style={[...inputStyle, { flex: 1 }]}
                  />
                </View>
                <TextInput
                  value={f.notes}
                  onChangeText={(v) => set({ notes: v })}
                  placeholder={t('Notes (e.g. transfer included)')}
                  placeholderTextColor={c.muted}
                  style={inputStyle}
                />
              </View>
            ) : null}
            {/* a saved flight's details in Apple Wallet (never a boarding pass) */}
            {!seed.isNew && f.mode === 'flight' ? <FlightWalletButton leg={formToLeg(f, base, homeZone, costToUsd)} /> : null}
          </ScrollView>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable
              onPress={() => {
                lightImpact();
                onSave(formToLeg(f, base, homeZone, costToUsd));
              }}
              style={[styles.save, { backgroundColor: c.orange }]}
              accessibilityRole="button"
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 15.5 }}>{t('Save')}</Text>
            </Pressable>
            {!seed.isNew ? (
              <Pressable
                onPress={onClear}
                style={[styles.del, { backgroundColor: c.pillBg, borderColor: c.cardBorder }]}
                accessibilityRole="button"
                accessibilityLabel={t('Delete this transport')}
              >
                <Ionicons name="trash-outline" size={18} color="#DC2626" />
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
      </KeyboardAvoidingView>
      {f ? (
        <DateRangePicker
          single
          past
          title={t('Flight date')}
          visible={dateOpen}
          checkin={normDate(f.date) || undefined}
          checkout={normDate(f.date) || undefined}
          onClose={() => setDateOpen(false)}
          onDone={(d) => {
            setDateOpen(false);
            set({ date: d });
          }}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(12,10,8,0.55)', justifyContent: 'flex-end' },
  card: {
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    padding: 18,
    paddingBottom: 28,
    gap: 12,
    maxHeight: '92%',
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  eyebrow: { fontSize: 11, fontWeight: '900', letterSpacing: 1 },
  title: { fontSize: 20, fontWeight: '900', letterSpacing: -0.4 },
  label: { fontSize: 12, fontWeight: '800', letterSpacing: 0.3, textTransform: 'uppercase' },
  mini: { fontSize: 11, fontWeight: '700' },
  input: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, fontWeight: '700' },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  zoneChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10 },
  smallBtn: { paddingHorizontal: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  moreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  save: { flex: 1, borderRadius: 16, paddingVertical: 15, alignItems: 'center' },
  del: { width: 54, borderRadius: 16, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
