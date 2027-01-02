import { t } from './i18n';

/**
 * One countdown for every screen (QA 12 Dec 2026: the flip strip said "leaves in 209 days", Home's trip card "In 210
 * days", the Home flight card "Departs · 7 months" and the widget "In 7 months" for a flight on 9 Jul and a trip
 * starting 10 Jul). Always counted from calendar days in the phone's own time zone, and always saying what it counts to: flight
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

/**
 * Far off, nobody counts in days (Oliver, 27 Dec 2026: "don't show 194 days. Show it as 2 months or 3 months or 1 year").
 * Days up to two months, then whole calendar months, then "1 year" on the year and years from two. Never rounded up:
 * 27 Dec to 9 Jul is 6 months, not 7.
 */
export function farOff(days: number, today = new Date()): { unit: 'days' | 'months' | 'year' | 'years'; n: number } {
  const to = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);
  const months = (to.getFullYear() - today.getFullYear()) * 12 + to.getMonth() - today.getMonth() - (to.getDate() < today.getDate() ? 1 : 0);
  if (months < 2) return { unit: 'days', n: days };
  if (months === 12) return { unit: 'year', n: 1 };
  if (months < 24) return { unit: 'months', n: months };
  return { unit: 'years', n: Math.floor(months / 12) };
}

const KEYS = {
  '': { days: '{0} days', months: '{0} months', year: '1 year', years: '{0} years' },
  in: { days: 'In {0} days', months: 'In {0} months', year: 'In 1 year', years: 'In {0} years' },
  ago: { days: '{0} days ago', months: '{0} months ago', year: '1 year ago', years: '{0} years ago' },
  flight: { days: 'Flight in {0} days', months: 'Flight in {0} months', year: 'Flight in 1 year', years: 'Flight in {0} years' },
  trip: { days: 'Trip starts in {0} days', months: 'Trip starts in {0} months', year: 'Trip starts in 1 year', years: 'Trip starts in {0} years' },
} as const;

function span(days: number, how: keyof typeof KEYS): string {
  const f = farOff(days);
  return t(KEYS[how][f.unit], { 0: String(f.n) });
}

/** "45 days", "6 months", "1 year" */
export const timeLength = (days: number) => span(days, '');
/** "8 days ago", "6 months ago" */
export const timeAgo = (days: number) => (days <= 0 ? t('Today') : days === 1 ? t('Yesterday') : span(days, 'ago'));
/** "Today", "Tomorrow", "In 45 days", "In 6 months", "In 1 year" */
export function inTime(days: number): string {
  return days <= 0 ? t('Today') : days === 1 ? t('Tomorrow') : span(days, 'in');
}

/** Time left in the last day, in words: "8 minutes", "2 hr 05 min", never "8m" (Oliver, 1 Jan 2027). */
export function leftWords(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000)), h = Math.floor(m / 60);
  if (m < 60) return m === 1 ? t('1 minute') : t('{n} minutes', { n: m });
  return m % 60 ? t('{h} hr {m} min', { h, m: m % 60 }) : t('{h} hr', { h });
}

/** "Flight in 6 months", "Flight in 45 days", "Flight tomorrow", "Flight today" (null once the day has gone). */
export function flightCountdown(days: number | null | undefined): string | null {
  if (days == null || days < 0) return null;
  if (days === 0) return t('Flight today');
  if (days === 1) return t('Flight tomorrow');
  return span(days, 'flight');
}

/** "Flight in 5h": the last day, in hours. */
export function flightInHours(hours: number): string {
  return t('Flight in {0}h', { 0: String(Math.max(1, Math.round(hours))) });
}

/** "Trip starts in 6 months", "Trip starts tomorrow", "Trip starts today" (null once it has started). */
export function tripCountdown(days: number | null | undefined): string | null {
  if (days == null || days < 0) return null;
  if (days === 0) return t('Trip starts today');
  if (days === 1) return t('Trip starts tomorrow');
  return span(days, 'trip');
}

/** Capitals for the small tile labels: "FLIGHT IN 6 MONTHS". */
export function upper(s: string | null | undefined): string {
  return (s ?? '').toLocaleUpperCase();
}
