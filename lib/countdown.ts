import { t } from './i18n';

/**
 * One countdown for every screen (QA 12 Dec 2026: the flip strip said "leaves in 209 days", Home's trip card "In 210
 * days", the Home flight card "Departs · 7 months" and the widget "In 7 months" for a flight on 9 Jul and a trip
 * starting 10 Jul). Always calendar days in the phone's own time zone, and always saying what it counts to: flight
 * things count to the flight's departure day, the trip card to the trip's first day.
 */

/** Calendar days from today to a "YYYY-MM-DD" day (or a time's day): 0 today, 1 tomorrow, negative once past. */
export function calendarDaysUntil(day: string | Date | number | null | undefined): number | null {
  if (day == null || day === '') return null;
  let target: Date;
  if (typeof day === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(day);
    if (!m) return null;
    target = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  } else {
    const d = new Date(day);
    if (Number.isNaN(d.getTime())) return null;
    target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  // round, not floor: a clock change between today and then makes the gap 23 or 25 hours
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

/** Whole days under a year ("209 days"), months beyond ("14 months"). */
function span(days: number, dayKey: string, monthKey: string): string {
  if (days >= 365) return t(monthKey, { 0: String(Math.round(days / 30.44)) });
  return t(dayKey, { 0: String(days) });
}

/** "Flight in 209 days", "Flight tomorrow", "Flight today" (null once the day has gone). */
export function flightCountdown(days: number | null | undefined): string | null {
  if (days == null || days < 0) return null;
  if (days === 0) return t('Flight today');
  if (days === 1) return t('Flight tomorrow');
  return span(days, 'Flight in {0} days', 'Flight in {0} months');
}

/** "Flight in 5h": the last day, in hours. */
export function flightInHours(hours: number): string {
  return t('Flight in {0}h', { 0: String(Math.max(1, Math.round(hours))) });
}

/** "Trip starts in 210 days", "Trip starts tomorrow", "Trip starts today" (null once it has started). */
export function tripCountdown(days: number | null | undefined): string | null {
  if (days == null || days < 0) return null;
  if (days === 0) return t('Trip starts today');
  if (days === 1) return t('Trip starts tomorrow');
  return span(days, 'Trip starts in {0} days', 'Trip starts in {0} months');
}

/** Capitals for the small tile labels: "FLIGHT IN 209 DAYS". */
export function upper(s: string | null | undefined): string {
  return (s ?? '').toLocaleUpperCase();
}
