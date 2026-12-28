import { useEffect, useState } from 'react';
import { fmtNum } from './format';

/**
 * Guide prices in the user's own currency (QA 12 Dec 2026: Compare showed "£600+/night" next to "$1,500/night").
 * The stored guide price ("$1,500/night (Villa)") keeps its wording; only the money part is converted with the
 * ECB rates and rounded, so two hotels side by side always show one currency.
 */
const SYM: Record<string, string> = { $: 'USD', '£': 'GBP', '€': 'EUR', '¥': 'JPY' };
const CODE_SYM: Record<string, string> = { GBP: '£', USD: '$', EUR: '€', JPY: '¥', AUD: 'A$', CAD: 'C$', SGD: 'S$', NZD: 'NZ$', HKD: 'HK$', CHF: 'CHF ', AED: 'AED ' };

let cache: { cur: string; fx: Record<string, number> } | null = null;
let pending: Promise<void> | null = null;

function prime(): Promise<void> {
  if (!pending) {
    pending = (async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { userCurrency } = require('./deviceCurrency') as typeof import('./deviceCurrency');
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { loadAllFx } = require('./perksRates') as typeof import('./perksRates');
        const [cur, fx] = await Promise.all([userCurrency(), loadAllFx()]);
        cache = { cur, fx };
      } catch {
        pending = null;
      }
    })();
  }
  return pending;
}

function niceRound(v: number): number {
  if (v >= 1000) return Math.round(v / 50) * 50;
  if (v >= 100) return Math.round(v / 10) * 10;
  return Math.round(v);
}

/** "$1,500/night (Villa)" → "£1,200/night (Villa)" for a UK phone; unchanged when already local or no rate is known */
export function localPriceRange(range: string | null | undefined): string {
  const s = String(range || '');
  if (!s || !cache) return s;
  const { cur, fx } = cache;
  return s.replace(/([$£€¥])\s?(\d[\d,]{1,8})/g, (all, sym: string, num: string) => {
    const from = SYM[sym];
    if (from === cur) return `${sym}${fmtNum(Number(num.replace(/,/g, '')))}`;
    if (!from) return all;
    const a = fx[from];
    const b = fx[cur];
    const n = Number(num.replace(/,/g, ''));
    if (!a || !b || !Number.isFinite(n)) return all;
    const v = niceRound((n / a) * b);
    return `${CODE_SYM[cur] || `${cur} `}${fmtNum(v)}`;
  });
}

/** re-renders once the user's currency and rates are known, then returns the converter */
export function useLocalPriceRange(): (range: string | null | undefined) => string {
  const [, setReady] = useState(!!cache);
  useEffect(() => {
    if (cache) return;
    let live = true;
    prime().then(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, []);
  return localPriceRange;
}
