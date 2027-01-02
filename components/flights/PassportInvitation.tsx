import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { boardCovers } from '../../lib/flightBoard';
import { importSheetUp, isImportSheetUp } from '../../lib/foundBooking';
import { useHomeTimeZone } from '../../lib/homeTime';
import { setGuideUp, walkSeen } from '../../lib/homeWalk';
import { routes } from '../../lib/nav';
import { buildBook } from '../../lib/passportBook';
import { invitedYears, markInvited } from '../../lib/passportHome';
import { nearFlight, readyYear, settledIn, worthOpening } from '../../lib/passportInvite';
import { useSplashVisible } from '../../lib/splashState';
import { loadAllFlights, loadFamilyFlightItems, type FlightItem } from '../FlightsScreen';
import { homeIso } from './CountrySheet';
import { BookModal, useBookData } from './PassportBook';

/**
 * "Your 2026 passport is ready" (Oliver, 1 Jan 2027). It lives on Home, the one page where nobody is in the middle of anything,
 * and waits until Home has lain still for a moment. The rules are in lib/passportInvite.ts.
 */
export function PassportInvitation({ ready }: { /** Home is on screen with nothing over it */ ready: boolean }) {
  const [year, setYear] = useState<number | null>(null);
  useEffect(() => {
    const y = readyYear(new Date());
    if (y == null || !ready || Platform.OS === 'web') return undefined;
    let on = true;
    invitedYears().then((seen) => { if (on && !seen.includes(y)) setYear(y); }).catch(() => undefined);
    return () => { on = false; };
  }, [ready]);
  return year == null ? null : <Waiting key={year} year={year} ready={ready} onDone={() => setYear(null)} />;
}

const REVIEW = 'stayodds_review_state_v2';
/** Home still for this long: after the store's rating box (1.5 seconds), before a forwarded booking is looked for (2.5) */
const STILL_MS = 2200;

function Waiting({ year, ready, onDone }: { year: number; ready: boolean; onDone: () => void }) {
  const zone = useHomeTimeZone();
  const splash = useSplashVisible();
  const [now] = useState(() => Date.now());
  const [mine, setMine] = useState<FlightItem[] | null>(null);
  const [followed, setFollowed] = useState<FlightItem[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!ready) return undefined;
    let on = true;
    Promise.all([loadAllFlights(zone), loadFamilyFlightItems(zone)]).then(([a, b]) => { if (on) { setMine(a.filter((f) => !f.demo)); setFollowed(b); } }).catch(() => undefined);
    return () => { on = false; };
  }, [zone, ready]);
  const list = useMemo(() => mine ?? [], [mine]);
  const home = useMemo(() => homeIso(list, zone), [list, zone]);
  const data = useBookData(list, now, home);
  const enough = useMemo(() => worthOpening(buildBook({ flights: data.flights, stays: data.stays, visits: data.visits, home, mode: 'all', year, now })), [data.flights, data.stays, data.visits, home, year, now]);
  useEffect(() => {
    if (!ready || splash || open || !mine || !enough) return undefined;
    let on = true;
    const id = setTimeout(() => {
      void Promise.all([walkSeen(), AsyncStorage.getItem(REVIEW).catch(() => null), invitedYears()]).then(([toured, review, seen]) => {
        const at = Date.now();
        if (!on || !toured || seen.includes(year) || !settledIn(review, at) || nearFlight(mine, followed, at)) return;
        if (AppState.currentState !== 'active' || boardCovers() || isImportSheetUp()) return;
        setOpen(true);
      }).catch(() => undefined);
    }, STILL_MS);
    return () => { on = false; clearTimeout(id); };
  }, [ready, splash, open, mine, followed, enough, year]);
  // nothing else may ask anything while it is up
  useEffect(() => {
    if (!open) return undefined;
    setGuideUp(true);
    const down = importSheetUp();
    return () => { setGuideUp(false); down(); };
  }, [open]);
  const shown = useRef(false);
  useEffect(() => {
    if (!open) return undefined;
    // another window was in the way: try again the next time Home is opened
    const id = setTimeout(() => { if (!shown.current) setOpen(false); }, 2500);
    return () => clearTimeout(id);
  }, [open]);
  if (!open) return null;
  return (
    <BookModal
      {...data}
      home={home}
      first={year}
      invite
      onShow={() => { shown.current = true; void markInvited(year); }}
      onClose={onDone}
      onOpen={(key) => { const f = list.find((v) => v.key === key); if (f) router.navigate(routes.flights(f.leg) as never); }}
    />
  );
}
