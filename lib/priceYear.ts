/**
 * Loads "A year of prices" (stayodds.com/data/price-year.json, about 400 KB, new prices every day) once, keeps it on
 * the phone, and shares it between the hotel page, "Where is cheap" and "What each brand costs". Nothing about the
 * person is sent: it is the same file for everyone.
 */
import { useEffect, useMemo, useState } from 'react';
import { LIVE_BASE_URL } from './api';
import { readBig, writeBig } from './bigStore';
import { shortMoney } from './datePrices';
import { fmtDate } from './dates';
import { useUserCurrency } from './deviceCurrency';
import { getLanguage, t } from './i18n';
import { loadAllFx } from './perksRates';
import { extremes, hotelYear, roundPrice, type HotelYear, type PriceYearFile } from './priceYearMath';

const KEY = 'stayodds_price_year_v1';
const FRESH = 12 * 60 * 60 * 1000; // new prices come every day, more often while gaps are being filled
// a copy saved before the last big fill (1 Jan 2027, hotels with only some weeks too) is fetched again once, whatever its age
const BIG_FILL = Date.parse('2027-01-01T18:30:00Z');
let file: PriceYearFile | null = null;
let started: Promise<void> | null = null;
const listeners = new Set<() => void>();

const ok = (j: unknown): j is PriceYearFile => {
  const f = j as PriceYearFile | null;
  return Boolean(f && f.v === 1 && /^\d{4}-\d{2}-\d{2}$/.test(f.from) && f.h && typeof f.h === 'object');
};
const put = (f: PriceYearFile) => {
  file = f;
  listeners.forEach((l) => l());
};

function load(): Promise<void> {
  started ??= (async () => {
    let savedAt = 0;
    try {
      const raw = await readBig(KEY);
      const s = raw ? (JSON.parse(raw) as { at: number; f: unknown }) : null;
      if (s && ok(s.f)) {
        savedAt = s.at;
        put(s.f);
      }
    } catch {}
    if (savedAt >= BIG_FILL && Date.now() - savedAt < FRESH) return;
    try {
      const r = await fetch(`${LIVE_BASE_URL}/data/price-year.json?d=${fmtDate(new Date())}-${Math.floor(new Date().getHours() / 6)}`, { headers: { Accept: 'application/json' } });
      const j = r.ok ? await r.json() : null;
      if (!ok(j)) throw new Error('no file');
      put(j);
      await writeBig(KEY, JSON.stringify({ at: Date.now(), f: j }));
    } catch {
      started = null; // offline: the saved copy stays, and the next screen that needs it tries again
    }
  })();
  return started;
}

/** the file, for anything that isn't a screen (the phone's AI) */
export const priceYearFile = () => load().then(() => file);

export function usePriceYearFile(): { file: PriceYearFile | null; done: boolean } {
  const [, bump] = useState(0);
  const [done, setDone] = useState(Boolean(file));
  useEffect(() => {
    let on = true;
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    load().then(() => on && setDone(true));
    return () => {
      on = false;
      listeners.delete(l);
    };
  }, []);
  return { file, done };
}

export const todayIso = () => fmtDate(new Date());

export function useHotelYear(id: string, least?: number): HotelYear | null {
  const { file: f } = usePriceYearFile();
  return useMemo(() => hotelYear(f, id, todayIso(), least), [f, id, least]);
}

/** pounds in the person's own currency, rounded: these are typical prices, not quotes. Null until the rates are in. */
export function useGuideMoney(): ((gbp: number) => string) | null {
  const cur = useUserCurrency();
  const [fx, setFx] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    let on = true;
    loadAllFx().then((x) => on && setFx(x));
    return () => {
      on = false;
    };
  }, []);
  return useMemo(() => {
    const rate = cur === 'GBP' ? 1 : fx?.GBP && fx[cur] ? fx[cur] / fx.GBP : 0;
    if (!rate) return cur !== 'GBP' && fx ? (g) => shortMoney(guide(g), 'GBP') : null;
    return (g) => shortMoney(guide(g * rate), cur);
  }, [cur, fx]);
}
const guide = roundPrice;

const at = (d: string) => new Date(`${d}T12:00:00`);
const say = (d: string, o: Intl.DateTimeFormatOptions) => {
  const l = getLanguage();
  try {
    return at(d).toLocaleDateString(l === 'en' ? 'en-GB' : l, o);
  } catch {
    return at(d).toLocaleDateString('en-GB', o);
  }
};
export const dayMonth = (d: string) => say(d, { day: 'numeric', month: 'short' });
export const dayName = (d: string) => say(d, { weekday: 'short' });
export const dayNumber = (d: string) => String(at(d).getDate());
export const monthLong = (m: number) => say(`2027-${String(m + 1).padStart(2, '0')}-15`, { month: 'long' });
export const monthShort = (m: number) => say(`2027-${String(m + 1).padStart(2, '0')}-15`, { month: 'short' });
export const monthLetter = (m: number) => say(`2027-${String(m + 1).padStart(2, '0')}-15`, { month: 'narrow' });
export const weekSpan = (monday: string, sunday: string) => t('{0} to {1}', { 0: dayMonth(monday), 1: dayMonth(sunday) });

const EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "May–Oct" in the reader's own language ("Mai–Okt.") */
export const monthsLabel = (label: string) =>
  t(label).replace(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, (m) => say(`2027-${String(EN.indexOf(m) + 1).padStart(2, '0')}-15`, { month: 'short' }));

/** 4.2 → "4,2" in German */
export const num1 = (v: number) => {
  const l = getLanguage();
  const s = v.toFixed(1);
  try {
    return v.toLocaleString(l === 'en' ? 'en-GB' : l, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  } catch {
    return s;
  }
};

/** the cheapest week's price, for "from ..." on cards, so they agree with the year's chart. Null when we have no year of prices. */
export function useCheapest(id: string): string | null {
  const y = useHotelYear(id);
  const money = useGuideMoney();
  return y && money ? money(extremes(y, todayIso()).low.gbp) : null;
}
