import { flightDuration, type ImportedItem, type ImportedLeg } from './bookingImport';
import { airportTown } from './legSlots';
import { airportByCode } from './airports';
import { lookupFlightRoute } from './flightLookup';
import { t } from './i18n';

/** What a booking says, in one sentence, and the way a found booking gets into Trips from any page (Oliver, 31 Dec 2026: "it
 *  should say, we found a trip. You're flying from Singapore to Bali... do you want to make a trip?") */

const flightsOf = (items: ImportedItem[]) => items.filter((i): i is ImportedLeg => i.kind === 'transport' && i.mode === 'flight');

/** where the booking takes you: the furthest end of its flights, so a way back does not count as going home */
export function routeOf(items: ImportedItem[]): { from: string; to: string; back: boolean } | null {
  const legs = flightsOf(items).filter((l) => l.fromCode && l.toCode);
  if (!legs.length) return null;
  const from = legs[0].fromCode!, end = legs[legs.length - 1].toCode!;
  if (airportTown(end) !== airportTown(from)) return { from, to: end, back: false };
  const home = airportByCode(from);
  const far = (code: string) => { const a = airportByCode(code); return a && home ? Math.hypot(a.lat - home.lat, a.lng - home.lng) : 0; };
  const to = legs.map((l) => l.toCode!).reduce((p, q) => (far(q) > far(p) ? q : p));
  return to === from ? null : { from, to, back: true };
}

export function bookingSentence(items: ImportedItem[]): string {
  const r = routeOf(items);
  const stay = items.find((i) => i.kind === 'stay');
  const hotel = stay?.kind === 'stay' && stay.hotelName !== 'Hotel booking' ? stay.hotelName : '';
  if (r) {
    const x = { a: airportTown(r.from), b: airportTown(r.to) };
    return r.back ? t("You're flying from {a} to {b} and back", x) : t("You're flying from {a} to {b}", x);
  }
  if (hotel) return t("You're staying at {hotel}", { hotel });
  return '';
}

/** a flight whose airports the booking does not say gets them from the free route list, by its number */
export async function withRoutes(items: ImportedItem[]): Promise<ImportedItem[]> {
  return Promise.all(
    items.map(async (it) => {
      if (it.kind !== 'transport' || it.mode !== 'flight' || (it.fromCode && it.toCode)) return it;
      const r = await lookupFlightRoute(it.code || it.carrier).catch(() => null);
      if (!r) return it;
      const ok = (!it.fromCode && !it.toCode) || (it.fromCode && it.fromCode === r.fromCode) || (it.toCode && it.toCode === r.toCode);
      if (!ok) return it;
      const fromCode = it.fromCode || r.fromCode;
      const toCode = it.toCode || r.toCode;
      return { ...it, fromCode, toCode, duration: it.duration || flightDuration(it.date, it.departTime, it.arriveTime, fromCode, toCode) } as ImportedLeg;
    })
  );
}

// ---------- from any page into Trips ----------

interface Waiting { items: ImportedItem[]; into: string; at: number }
let waiting: Waiting | null = null;
const listeners = new Set<() => void>();
/** the trips page makes the trip: it takes this as soon as it is on screen */
export function sendToTrips(items: ImportedItem[], into: string): void {
  waiting = { items, into, at: Date.now() };
  listeners.forEach((l) => l());
}
export function takeForTrips(): Waiting | null {
  const w = waiting;
  waiting = null;
  return w && Date.now() - w.at < 60000 ? w : null;
}
export const onSentToTrips = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

/** import sheets on screen: one reads new mail itself, so the card that comes up by itself stays away */
let sheets = 0;
export const importSheetUp = (): (() => void) => { sheets += 1; return () => { sheets -= 1; }; };
export const isImportSheetUp = () => sheets > 0;
