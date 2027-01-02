import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

/** What someone paid for a hotel, and what breakfast out costs there. On this phone only: never sent anywhere (the rule for people's own travel). */
export interface Paid { amount: number; currency: string; nights: number; breakfast: boolean }
export interface PaidBook { h: Record<string, Paid>; /** breakfast out for two in pounds, by country */ out: Record<string, number> }
const KEY = 'stayodds_paid_v1';
let book: PaidBook | null = null;
const listeners = new Set<(b: PaidBook) => void>();
async function load(): Promise<PaidBook> {
  if (!book) {
    try { const b = JSON.parse((await AsyncStorage.getItem(KEY)) || 'null') as PaidBook | null; book = b?.h && b.out ? b : { h: {}, out: {} }; } catch { book = { h: {}, out: {} }; }
  }
  return book;
}
async function keep(next: PaidBook) {
  book = next;
  listeners.forEach((f) => f(next));
  await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
}
export async function savePaid(id: string, p: Paid | null) { const b = await load(), h = { ...b.h }; if (p) h[id] = p; else delete h[id]; await keep({ ...b, h }); }
export async function saveOut(country: string, gbp: number) { const b = await load(); await keep({ ...b, out: { ...b.out, [country]: gbp } }); }
export function usePaid(): PaidBook {
  const [b, set] = useState<PaidBook>(book ?? { h: {}, out: {} });
  useEffect(() => {
    let on = true;
    const f = (x: PaidBook) => { if (on) set(x); };
    listeners.add(f);
    void load().then(f);
    return () => { on = false; listeners.delete(f); };
  }, []);
  return b;
}
