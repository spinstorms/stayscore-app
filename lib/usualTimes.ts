import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadFamilyFlights, setFamilyFlightTimes } from './familyFlights';
import { fetchFlightSchedule, partOfSchedule } from './flightStatus';
import { setFlightTimes } from './flightTrips';
import { readTripMeta } from './demoTrip';
import { allTripLegs, flightLegKey, type TransportLeg } from './tripExport';
import { askAgain } from './usualDays';

const ASKED = 'stayodds_usual_times_asked_v1';
let running = false;
/** flights that went in with their usual times get that day's own as soon as the airline has them out (see usualDays) */
export async function checkUsualTimes(now = new Date()): Promise<void> {
  if (running) return;
  running = true;
  try {
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const trips = Object.values(readTripMeta(await AsyncStorage.getItem('stayodds_trip_plan_meta_v2').catch(() => null)));
    const todo = new Map<string, { leg: TransportLeg; family: string[]; trip: boolean }>();
    const add = (leg: TransportLeg, family?: string) => {
      if (!leg.usualTimes || !leg.date || !leg.carrier || !leg.fromCode || !leg.toCode) return;
      const k = flightLegKey(leg);
      const x = todo.get(k) ?? { leg, family: [], trip: false };
      if (family) x.family.push(family);
      else x.trip = true;
      todo.set(k, x);
    };
    trips.forEach((m) => allTripLegs(m).forEach((l) => add(l)));
    (await loadFamilyFlights()).forEach((f) => add(f, f.id));
    if (!todo.size) return;
    let asked: Record<string, number> = {};
    try {
      asked = JSON.parse((await AsyncStorage.getItem(ASKED)) || '{}') || {};
    } catch {}
    const next: Record<string, number> = {};
    for (const [k, x] of todo) {
      if (asked[k]) next[k] = asked[k];
      if (!askAgain(x.leg.date!, today, asked[k] ?? 0, now.getTime())) continue;
      next[k] = now.getTime();
      const s = partOfSchedule(await fetchFlightSchedule(x.leg.carrier, x.leg.date), { from: x.leg.fromCode!, to: x.leg.toCode! });
      if (s?.day !== 'matched' || !s.departTime || !s.arriveTime) continue;
      if (x.trip) await setFlightTimes(k, s.departTime, s.arriveTime);
      for (const id of x.family) await setFamilyFlightTimes(id, s.departTime, s.arriveTime);
    }
    await AsyncStorage.setItem(ASKED, JSON.stringify(next)).catch(() => undefined);
  } catch {
    // no connection: asked again next time
  } finally {
    running = false;
  }
}
