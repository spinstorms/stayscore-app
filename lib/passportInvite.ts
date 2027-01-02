/**
 * "Your 2026 passport is ready" (Oliver, 1 Jan 2027). When it may come up, as plain rules:
 *  - only in January, for the year that has just ended by the phone's own calendar;
 *  - once for each year;
 *  - only when that year has enough in it: three flights and hotels together, and a country;
 *  - never from a day before one of your flights until three hours after it, nor while a flight you follow is in the air;
 *  - never in somebody's first day with the app, nor within ten minutes of the store's rating box.
 */
import type { Book } from './passportBook';

const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
export const readyYear = (now: Date): number | null => (now.getMonth() === 0 ? now.getFullYear() - 1 : null);
export const worthOpening = (b: Pick<Book, 'flights' | 'hotels' | 'been'>): boolean => b.been > 0 && b.flights + b.hotels >= 3;
type Flying = { dep: number; arr: number };
export const nearFlight = (mine: Flying[], followed: Flying[], now: number): boolean =>
  mine.some((f) => now > f.dep - DAY && now < f.arr + 3 * HOUR) || followed.some((f) => now > f.dep && now < f.arr);

/** the years it has been shown for, as kept on the phone */
export function seenYears(raw: string | null): number[] {
  try {
    const v: unknown = JSON.parse(raw || '[]');
    return Array.isArray(v) ? v.filter((y): y is number => typeof y === 'number') : [];
  } catch {
    return [];
  }
}
/** the store rating's own notes (lib/storeReview.ts) say when the app was new and when the box last came up */
export function settledIn(raw: string | null, now: number): boolean {
  try {
    const v = JSON.parse(raw || 'null') as { installDate?: number; lastPromptDate?: number } | null;
    return !!v?.installDate && now - v.installDate >= DAY && now - (v.lastPromptDate ?? 0) >= 10 * MIN;
  } catch {
    return false;
  }
}
