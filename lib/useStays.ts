import { useEffect, useMemo, useState } from 'react';
import { SHOWCASE_ID } from './demoTrip';
import { joinStays, type Stay } from './hotelPassport';
import { readAllTripMeta, todayIso, tripStartDate, tripStopDates } from './packing';
import { usePastPlaces } from './pastPlaces';
import { useStayOdds } from './store';

/** every hotel you ticked in your photo trips, and the stays of your own trips that are over */
export function useStays(): Stay[] {
  const places = usePastPlaces();
  const { hotels, tripCollections } = useStayOdds();
  const [planned, setPlanned] = useState<Stay[]>([]);
  useEffect(() => {
    let on = true;
    void readAllTripMeta().then((meta) => {
      const today = todayIso();
      const out: Stay[] = [];
      for (const tr of tripCollections) {
        if (tr.id === SHOWCASE_ID || !tr.hotelIds.length) continue;
        for (const x of tripStopDates(tr, meta[tr.id], hotels, tripStartDate(meta[tr.id]))) if (x.checkOut <= today) out.push({ hotelId: x.hotel.id, from: x.checkIn, to: x.checkOut, trip: tr.id });
      }
      if (on) setPlanned(out);
    });
    return () => { on = false; };
  }, [hotels, tripCollections]);
  return useMemo(() => joinStays([...planned, ...places.flatMap((v) => v.stayed.map((id) => ({ hotelId: id, from: v.from, to: v.to, trip: v.id })))]), [planned, places]);
}
