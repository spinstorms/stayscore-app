import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { knowAddresses } from '../lib/bookingImport';
import { readTripMeta, SHOWCASE_ID } from '../lib/demoTrip';
import { boardCovers } from '../lib/flightBoard';
import { isImportSheetUp, sendToTrips } from '../lib/foundBooking';
import { localNamesTable } from '../lib/travelExtras';
import { t } from '../lib/i18n';
import type { ImportTrip } from '../lib/importTrip';
import { importTripsOf } from '../lib/importTripsOf';
import { visitFullPage } from '../lib/simpleHome';
import { useStayOdds } from '../lib/store';
import { collectTripMail, markMailShown, nextNewMail, tripMailAddress, tripMailOn, type WaitingMail } from '../lib/tripMail';
import { BookingImportModal } from './BookingImportModal';

/**
 * A booking forwarded to the person's StayOdds address comes up by itself, whatever page is open (Oliver, 31 Dec 2026: "why do I
 * even need to check for the email? The app should automatically pick it up"). It looks when the app opens, when it comes back,
 * and once a minute while it is in use. Nobody without an address ever asks the postbox anything.
 */
export function FoundTripHost() {
  const { hotels, tripCollections } = useStayOdds();
  const byId = useMemo(() => new Map(hotels.map((h) => [h.id, h])), [hotels]);
  const now = useRef({ tripCollections, byId });
  useEffect(() => { now.current = { tripCollections, byId }; }, [tripCollections, byId]);
  const [mail, setMail] = useState<WaitingMail | null>(null);
  const [trips, setTrips] = useState<ImportTrip[]>([]);
  const [open, setOpen] = useState(false);
  const busy = useRef(false);
  const shown = useRef(false);

  useEffect(() => {
    if (!tripMailOn() || !hotels.length) return;
    let alive = true;
    let streets: Promise<unknown> | null = null;
    const look = async () => {
      if (busy.current || isImportSheetUp() || boardCovers() || AppState.currentState !== 'active') return;
      busy.current = true;
      try {
        if (await tripMailAddress()) await collectTripMail().catch(() => null);
        const m = await nextNewMail();
        if (!alive || !m || isImportSheetUp() || boardCovers()) return;
        // our hotels' addresses first, so a booking is matched by name and address
        streets ??= localNamesTable().then((x) => knowAddresses(x as Parameters<typeof knowAddresses>[0])).catch(() => undefined);
        await Promise.race([streets, new Promise((r) => setTimeout(r, 2500))]);
        const meta = readTripMeta(await AsyncStorage.getItem('stayodds_trip_plan_meta_v2').catch(() => null));
        if (!alive) return;
        setTrips(importTripsOf(now.current.tripCollections.filter((x) => x.id !== SHOWCASE_ID), meta, now.current.byId));
        shown.current = false;
        setMail(m);
        setOpen(true);
        // another sheet was in the way: put it back, and try again at the next look
        setTimeout(() => { if (!shown.current) setOpen(false); }, 2500);
      } finally {
        busy.current = false;
      }
    };
    const first = setTimeout(() => void look(), 2500);
    const id = setInterval(() => void look(), 60000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') setTimeout(() => void look(), 600); });
    return () => { alive = false; clearTimeout(first); clearInterval(id); sub.remove(); };
  }, [hotels.length]);

  if (!mail) return null;
  return (
    <BookingImportModal
      visible={open}
      onClose={() => setOpen(false)}
      onShown={() => { shown.current = true; void markMailShown(mail.k); }}
      hotels={hotels}
      initialText={mail.text}
      initialLabel={t('Forwarded email')}
      initialMail={mail.k}
      trips={trips}
      openTripId={null}
      onApply={(items, into) => {
        setOpen(false);
        visitFullPage('trips');
        sendToTrips(items, into);
        // the sheet has to be gone before the page under it changes
        setTimeout(() => router.navigate('/my-trips'), 380);
      }}
    />
  );
}
