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

export function plusLocked(s: { on: boolean; owned: boolean; products: PlusProduct[]; freeFlights: number; used: string[] }, key: string): boolean {
  if (!s.on || s.owned || !s.products.length) return false;
  return !s.used.includes(key) && s.used.length >= s.freeFlights;
}

/**
 * What an app icon that comes with the paid version does (Oliver, 25 Dec: "hide some of them in the paid version").
 * Hidden until there is something to buy, then shown with a lock; open to people who bought it, and to everyone on a
 * test version listed in app-flags.json icons.preview.
 */
export function plusIcon(s: { on: boolean; owned: boolean; products: PlusProduct[]; iconPreview: boolean }): 'open' | 'locked' | 'hidden' {
  if (s.owned || s.iconPreview) return 'open';
  return s.on && s.products.length ? 'locked' : 'hidden';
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
