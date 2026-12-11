/**
 * Booking details of hotel stays, kept on the phone from the confirmations the traveller imports (Trip Planner >
 * Import booking: pasted or forwarded email, PDF, screenshot, calendar). Only what the confirmation actually said:
 * confirmation number, room, guests, price, where it was booked, the hotel's phone and address. Used by the Apple
 * Wallet pass (lib/walletPass.ts). Nothing here leaves the phone except inside a pass the traveller asks for.
 *
 * Keyed by hotel id + check-in date, so two stays at the same hotel keep their own details.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ImportedItem, ImportedStay } from './bookingImport';

export interface StayBooking {
  hotelId: string;
  checkIn?: string;
  checkOut?: string;
  bookingRef?: string;
  roomType?: string;
  guests?: string;
  price?: string;
  bookedVia?: string;
  hotelPhone?: string;
  hotelAddress?: string;
  /** what the traveller typed in "What did you pay?" (when the confirmation had no total) */
  paidAmount?: number;
  paidCurrency?: string;
  savedAt: number;
}

const KEY = 'stayodds_stay_bookings_v1';
const MAX = 200;

const keyOf = (hotelId: string, checkIn?: string) => `${hotelId}|${checkIn || ''}`;

async function readAll(): Promise<Record<string, StayBooking>> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

const DETAIL_KEYS = ['bookingRef', 'roomType', 'guests', 'price', 'bookedVia', 'hotelPhone', 'hotelAddress'] as const;

/** Saves the details of every imported stay matched to a StayOdds hotel that has at least one detail. Never throws. */
export async function rememberStayBookings(items: ImportedItem[]): Promise<void> {
  const stays = items.filter((i): i is ImportedStay => i.kind === 'stay' && Boolean(i.hotelId));
  const withDetails = stays.filter((s) => DETAIL_KEYS.some((k) => s[k]));
  if (!withDetails.length) return;
  try {
    const all = await readAll();
    for (const s of withDetails) {
      const k = keyOf(s.hotelId!, s.checkIn);
      const prev = all[k];
      const next: StayBooking = { ...(prev || {}), hotelId: s.hotelId!, checkIn: s.checkIn, checkOut: s.checkOut, savedAt: Date.now() };
      // a later import of the same booking fills gaps and corrects values, but never blanks one out
      for (const d of DETAIL_KEYS) if (s[d]) next[d] = s[d];
      all[k] = next;
    }
    const keys = Object.keys(all).sort((a, b) => (all[b].savedAt || 0) - (all[a].savedAt || 0));
    for (const k of keys.slice(MAX)) delete all[k];
    await AsyncStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // nothing to do: the trip itself is saved by the planner
  }
}

/**
 * The saved details for a stay: the booking with this hotel and check-in date; else, when the import had no date,
 * the dateless booking for this hotel. null when there is none.
 */
export async function stayBookingFor(hotelId: string, checkIn?: string | null): Promise<StayBooking | null> {
  const all = await readAll();
  return all[keyOf(hotelId, checkIn || undefined)] || all[keyOf(hotelId)] || null;
}

/**
 * "What did you pay?" for a stay (Wallet button sheet): kept with the stay's booking details. An amount of 0 or less
 * removes it. Never throws.
 */
export async function setStayPaid(hotelId: string, checkIn: string | undefined, checkOut: string | undefined, amount: number, currency: string): Promise<void> {
  try {
    const all = await readAll();
    const k = keyOf(hotelId, checkIn);
    const prev: StayBooking = all[k] || { hotelId, checkIn, checkOut, savedAt: Date.now() };
    const next: StayBooking = { ...prev, savedAt: Date.now() };
    if (amount > 0 && /^[A-Z]{3}$/.test(currency)) {
      next.paidAmount = Math.round(amount * 100) / 100;
      next.paidCurrency = currency;
    } else {
      delete next.paidAmount;
      delete next.paidCurrency;
    }
    all[k] = next;
    await AsyncStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}
