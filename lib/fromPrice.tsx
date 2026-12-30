import React from 'react';
import { t } from './i18n';
import { useLocalPriceRange } from './localPriceRange';
import { useCheapest } from './priceYear';
import type { Hotel } from './types';

/**
 * The one price a hotel shows on a card, "from £1,150": its cheapest week in the nightly price checks, and only without
 * those our old guide price, in the person's own currency. Quick view, Compare and the folded view said "£900+/night"
 * for W Maldives while Explore said "from £1,150" (30 Dec 2026).
 */
export function useNightFrom(h: Pick<Hotel, 'id' | 'priceRange'>): string | null {
  const cheapest = useCheapest(h.id);
  const local = useLocalPriceRange();
  return cheapest ?? local(h.priceRange).match(/(?:[A-Z]{1,3}\s?)?[£$€¥][\d,]+|[A-Z]{3}\s?[\d,]+/)?.[0] ?? null;
}

/** "from £1,150", or "" */
export function useFromPrice(h: Pick<Hotel, 'id' | 'priceRange'>): string {
  const v = useNightFrom(h);
  return v ? t('from {0}', { 0: v }) : '';
}

/** The same inside a line of text: `before` ("Baa Atoll · ") only when there is a price. */
export function FromPrice({ h, before = '' }: { h: Pick<Hotel, 'id' | 'priceRange'>; before?: string }) {
  const v = useFromPrice(h);
  return <>{v ? `${before}${v}` : ''}</>;
}
