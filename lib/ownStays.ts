/**
 * Hotels a person has booked that StayOdds does not have. They stay in the trip with their name, dates and booking number.
 * Kept on this phone only: never sent with the trip to our server (Oliver's rule about people's own travel data).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { BRAND } from './brand';
import type { ImportedStay } from './bookingImport';
import { ownEnds } from './pastTrips';

export type OwnStay = Pick<ImportedStay, 'hotelName' | 'checkIn' | 'checkOut' | 'nights' | 'bookingRef' | 'guests' | 'price' | 'hotelPhone' | 'hotelAddress'> & {
  /** the person asked us to add this hotel */
  asked?: boolean;
  /** where its address is, for the trip map */
  lat?: number;
  lng?: number;
  /** the address was looked up and is not on the map */
  noPlace?: boolean;
};

const KEY = 'stayodds_own_stays_v1';
const heard = new Set<() => void>();
/** one change after another, so two at once cannot undo each other */
let line: Promise<unknown> = Promise.resolve();

async function readAll(): Promise<Record<string, OwnStay[]>> {
  try {
    const v = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/** the trips that hold one last until its check-out */
function noteEnds(all: Record<string, OwnStay[]>): void {
  for (const k of Object.keys(ownEnds)) delete ownEnds[k];
  for (const [id, list] of Object.entries(all)) {
    const last = (Array.isArray(list) ? list : []).map((s) => s.checkOut || s.checkIn || '').sort().pop();
    if (last) ownEnds[id] = last;
  }
}
void readAll().then(noteEnds);

function change(tripId: string, make: (now: OwnStay[]) => OwnStay[]): Promise<void> {
  const next = line.then(async () => {
    const all = await readAll();
    const list = make(all[tripId] || []);
    if (list.length) all[tripId] = list;
    else delete all[tripId];
    noteEnds(all);
    await AsyncStorage.setItem(KEY, JSON.stringify(all));
    heard.forEach((f) => f());
  });
  line = next.catch(() => undefined);
  return next.catch(() => undefined);
}

export const sameStay = (a: OwnStay, b: OwnStay) => a.hotelName === b.hotelName && a.checkIn === b.checkIn;

/** adds the new ones, oldest first; the same booking read twice stays one */
export function mergeStays(now: OwnStay[], more: OwnStay[]): OwnStay[] {
  const out = [...now];
  for (const m of more) {
    const i = out.findIndex((o) => sameStay(o, m));
    if (i >= 0) out[i] = { ...out[i], ...Object.fromEntries(Object.entries(m).filter(([, v]) => v != null)) } as OwnStay;
    else out.push(m);
  }
  return out.sort((a, b) => (a.checkIn || '9').localeCompare(b.checkIn || '9')).slice(-40);
}

export const addOwnStays = (tripId: string, stays: ImportedStay[]) =>
  change(tripId, (now) =>
    mergeStays(now, stays.map(({ hotelName, checkIn, checkOut, nights, bookingRef, guests, price, hotelPhone, hotelAddress }) => ({ hotelName, checkIn, checkOut, nights, bookingRef, guests, price, hotelPhone, hotelAddress }))));
export const removeOwnStay = (tripId: string, stay: OwnStay) => change(tripId, (now) => now.filter((o) => !sameStay(o, stay)));
const AREAS = /^(?:city|town|village|hamlet|municipality|suburb|quarter|neighbourhood|district|borough|county|state|region|province|country|postcode|island)$/;

/** The address on OpenStreetMap (free). Only a street, a building or the hotel itself counts: a pin in the middle of a town would be a guess. */
async function findAddress(q: string): Promise<{ lat: number; lng: number } | null> {
  const r = await fetch(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=1&accept-language=en`, { headers: { 'User-Agent': 'StayOdds/1.3 (travel app)', Accept: 'application/json' } });
  if (!r.ok) throw new Error(`nominatim ${r.status}`);
  const [hit] = (await r.json()) as { lat: string; lon: string; addresstype?: string }[];
  const at = hit && !AREAS.test(hit.addresstype || '') ? { lat: Number(hit.lat), lng: Number(hit.lon) } : null;
  return at && Number.isFinite(at.lat) && Number.isFinite(at.lng) ? at : null;
}

let placing = false;
/** Gives each booked hotel with an address its place on the trip map, one lookup a second at most. Offline: tried again next time. */
export async function placeOwnStays(tripId: string, stays: OwnStay[]): Promise<void> {
  const todo = stays.filter((s) => s.hotelAddress && s.lat == null && !s.noPlace);
  if (placing || !todo.length) return;
  placing = true;
  try {
    for (const s of todo) {
      const parts = s.hotelAddress!.split(',').map((p) => p.trim());
      let at = await findAddress(s.hotelAddress!);
      if (!at && parts.length > 1) {
        await new Promise((r) => setTimeout(r, 1100));
        at = await findAddress([s.hotelName, ...parts.slice(-2)].join(', '));
      }
      await change(tripId, (now) => now.map((o) => (sameStay(o, s) ? { ...o, ...(at ?? { noPlace: true }) } : o)));
      await new Promise((r) => setTimeout(r, 1100));
    }
  } catch {
    // no signal
  } finally {
    placing = false;
  }
}

/** Sends Oliver the hotel's name and address, nothing else about the trip, when the person taps the button. */
export async function askToAddHotel(tripId: string, stay: OwnStay): Promise<boolean> {
  try {
    const res = await fetch('https://api.web3forms.com/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ access_key: BRAND.web3FormsKey, subject: 'StayOdds App - Hotel Request', botcheck: false, hotel_name: stay.hotelName, address: stay.hotelAddress || '(not in the booking)', platform: Platform.OS }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) return false;
  } catch {
    return false;
  }
  await change(tripId, (now) => now.map((o) => (sameStay(o, stay) ? { ...o, asked: true } : o)));
  return true;
}
export const forgetOwnStays = (tripId: string) => change(tripId, () => []);

export function useOwnStays(tripId?: string): OwnStay[] {
  const [list, setList] = useState<{ id?: string; stays: OwnStay[] }>({ stays: [] });
  useEffect(() => {
    let alive = true;
    const read = () => void readAll().then((all) => alive && setList({ id: tripId, stays: (tripId && all[tripId]) || [] }));
    read();
    heard.add(read);
    return () => {
      alive = false;
      heard.delete(read);
    };
  }, [tripId]);
  return list.id === tripId ? list.stays : [];
}

/** how many of these each trip holds, for the lists of trips: "My trips" said 1 hotel over a trip page with 2 (1 Jan 2027) */
export function useOwnCounts(): Record<string, number> {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    let alive = true;
    const read = () => void readAll().then((all) => alive && setCounts(Object.fromEntries(Object.entries(all).map(([id, list]) => [id, Array.isArray(list) ? list.length : 0]))));
    read();
    heard.add(read);
    return () => {
      alive = false;
      heard.delete(read);
    };
  }, []);
  return counts;
}
