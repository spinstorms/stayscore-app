/** The rules of lib/flightPlus.ts with nothing native in them, so they can be tested on their own. */
export type PlusProduct = { id: string; price: string; name?: string; period?: 'year' | 'month' | 'week' | 'day'; trialDays?: number };
export type PlusFlags = { on: boolean; ids: string[]; freeFlights: number; iconPreview: string[] };

/** data/app-flags.json; anything missing or odd means off */
export function readPlusFlags(j: unknown, os: string): PlusFlags {
  const f = (j as { flightPlus?: Record<string, unknown> } | null)?.flightPlus;
  const raw = f?.[os === 'android' ? 'android' : 'ios'];
  const ids = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && !!x) : [];
  const free = Number(f?.freeFlights);
  const pre = (j as { icons?: { preview?: unknown } } | null)?.icons?.preview;
  const iconPreview = Array.isArray(pre) ? pre.filter((x): x is string => typeof x === 'string') : [];
  return { on: f?.on === true && ids.length > 0, ids, freeFlights: Number.isFinite(free) && free > 0 ? Math.floor(free) : 0, iconPreview };
}

/**
 * What is free (Oliver, 26 Dec 2026): two new flights a month, and any flight somebody shared with you. A flight once
 * opened stays open. Each line in `used` is the flight's key and how it was opened: "BA117|2026-12-27@2026-12" (one of
 * that month's two) or "...@shared" (never counted).
 */
export const plusMonth = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
export const plusKnown = (used: string[], key: string) => used.some((u) => u.split('@')[0] === key);
export const plusUsedIn = (used: string[], month: string) => used.filter((u) => u.endsWith(`@${month}`)).length;

export function plusLocked(s: { on: boolean; owned: boolean; products: PlusProduct[]; freeFlights: number; used: string[] }, key: string, month = plusMonth()): boolean {
  if (!s.on || s.owned || !s.products.length) return false;
  return !plusKnown(s.used, key) && plusUsedIn(s.used, month) >= s.freeFlights;
}

/**
 * What a destination app icon does (Oliver, 25 Dec evening: "just unlock them all", and lock them with flight tracking
 * once that is sold). Open to everyone until there is something to buy, then shown with a lock; always open to people
 * who bought it. icons.preview in app-flags.json only matters to the code built into 1.7.0 to 1.7.3, which hid them.
 */
export function plusIcon(s: { on: boolean; owned: boolean; products: PlusProduct[] }): 'open' | 'locked' {
  return !s.owned && s.on && s.products.length ? 'locked' : 'open';
}

export type PlusPass = { pass: string; until: number };

/** the server's answer ({ ok, pass, until }) or the saved copy of one; anything else is no pass */
export function readPass(text: string | null): PlusPass | null {
  try {
    const j = JSON.parse(text || 'null');
    return typeof j?.pass === 'string' && typeof j.until === 'number' && j.ok !== false ? { pass: j.pass, until: j.until } : null;
  } catch {
    return null;
  }
}
