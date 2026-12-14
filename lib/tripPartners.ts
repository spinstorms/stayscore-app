import type { AffiliateDeal } from './types';
import { affiliateUrl } from './affiliate';

/**
 * Oliver's partner links, put where they help on the day (Oliver 11 Dec: "tie the eSIM affiliate links into the
 * get an eSIM, get a SIM thing, and any other affiliate links which could help there"). The links come from the deals
 * list the app already loads (affiliates.json, from Oliver's Google Sheet); a few are built for the destination
 * (Airalo's country page, GetYourGuide / Klook searches for the city), all tracked through lib/affiliate.ts.
 */
export interface PartnerOption {
  id: string;
  name: string;
  line: string;
  url: string;
  code?: string;
}

export type PartnerTopic = 'esim' | 'money' | 'plugs' | 'transfer' | 'tours';

const byId = (deals: AffiliateDeal[], id: string) => deals.find((d) => d.id === id);
const slug = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function partnerOptions(topic: PartnerTopic, deals: AffiliateDeal[], place: { country?: string | null; city?: string | null }): PartnerOption[] {
  const out: PartnerOption[] = [];
  const add = (d: AffiliateDeal | undefined, name: string, line: string, url?: string) => {
    if (!d && !url) return;
    out.push({ id: d?.id ?? name, name, line, url: affiliateUrl(url ?? d!.url), code: d?.promoCode || undefined });
  };
  const country = place.country ?? '';
  const city = place.city ?? country;
  if (topic === 'esim') {
    add(byId(deals, 'sheet-1'), 'Holafly', 'Unlimited data, set up before you fly');
    add(byId(deals, 'trending-5'), 'Airalo', country ? `${country} data plans from a few days` : 'Data plans for 200+ countries', country ? `https://www.airalo.com/${slug(country)}-esim` : undefined);
    add(byId(deals, 'trending-22'), 'Saily', 'Pay as you go data by Nord Security');
  } else if (topic === 'money') {
    add(byId(deals, 'trending-10'), 'Wise card', 'Spend in local money at the real exchange rate');
    add(byId(deals, 'sheet-3'), 'Currensea', 'Marriott Bonvoy debit card, earn points abroad');
  } else if (topic === 'plugs') {
    add(byId(deals, 'trending-16'), 'Universal travel adapter', 'One plug for every country, fast USB-C charging');
  } else if (topic === 'transfer') {
    add(undefined, 'Kiwitaxi', `Book a fixed-price car to your hotel${city ? ` in ${city}` : ''}`, 'https://kiwitaxi.com/');
    add(byId(deals, 'trending-8'), 'Klook', 'Airport transfers and trains', city ? `https://www.klook.com/search/?query=${encodeURIComponent(`${city} airport transfer`)}` : undefined);
  } else if (topic === 'tours') {
    add(byId(deals, 'trending-7'), 'GetYourGuide', `Tours and tickets${city ? ` in ${city}` : ''}`, city ? `https://www.getyourguide.com/s/?q=${encodeURIComponent(city)}` : undefined);
    add(byId(deals, 'trending-8'), 'Klook', `Experiences${city ? ` in ${city}` : ''}`, city ? `https://www.klook.com/search/?query=${encodeURIComponent(city)}` : undefined);
    add(byId(deals, 'trending-9'), 'Viator', 'Tripadvisor experiences');
  }
  return out;
}

export const PARTNER_TITLES: Record<PartnerTopic, string> = {
  esim: 'Get an eSIM',
  money: 'Travel money',
  plugs: 'Plug adapter',
  transfer: 'Airport transfer',
  tours: 'Tours and tickets',
};
