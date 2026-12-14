/**
 * Airline status, kept on this phone only: the traveller's tier and membership number per frequent flyer
 * programme. Used for their own Wallet status card (made by them, never presented as the airline's card) and on
 * flight passes for that airline.
 *
 * Tier names and alliance levels checked on each airline's own site (11 Dec 2026): britishairways.com (Executive
 * Club compare the tiers: Bronze = oneworld Ruby, Silver = Sapphire, Gold = Emerald), qatarairways.com (Privilege Club
 * membership tiers: Silver = Ruby, Gold = Sapphire, Platinum = Emerald), rj.com (Royal Club: Bronze Sunbird, Silver
 * Jay, Gold Sparrow, Platinum Hawk = Ruby, Sapphire, Emerald), emirates.com (Skywards membership tiers), etihad.com
 * (Etihad Guest tiers and benefits), miles-and-more.com (status levels), singaporeair.com (PPS Club and KrisFlyer),
 * cathaypacific.com (Cathay membership), qantas.com (status and clubs), turkishairlines.com (Miles&Smiles membership
 * statuses), aa.com (AAdvantage status overview), united.com (Premier status), delta.com (Medallion status levels),
 * thaiairways.com (Royal Orchid Plus status and benefits), klm.com / airfrance (Flying Blue status levels),
 * virginatlantic.com (Flying Club membership tiers). Alliance levels are only given where they are standard
 * (oneworld Ruby / Sapphire / Emerald, Star Alliance Silver / Gold, SkyTeam Elite / Elite Plus).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';

export type Alliance = 'oneworld' | 'Star Alliance' | 'SkyTeam';

export interface AirlineTier {
  name: string;
  /** the alliance level this tier carries, when it carries one */
  alliance?: string;
}

export interface AirlineProgramme {
  id: string;
  /** IATA code of the airline whose logo goes on the card */
  airline: string;
  airlineName: string;
  programme: string;
  alliance?: Alliance;
  tiers: AirlineTier[];
}

export const AIRLINE_PROGRAMMES: AirlineProgramme[] = [
  { id: 'ba', airline: 'BA', airlineName: 'British Airways', programme: 'Executive Club', alliance: 'oneworld', tiers: [{ name: 'Blue' }, { name: 'Bronze', alliance: 'Ruby' }, { name: 'Silver', alliance: 'Sapphire' }, { name: 'Gold', alliance: 'Emerald' }] },
  { id: 'qr', airline: 'QR', airlineName: 'Qatar Airways', programme: 'Privilege Club', alliance: 'oneworld', tiers: [{ name: 'Burgundy' }, { name: 'Silver', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }, { name: 'Platinum', alliance: 'Emerald' }] },
  { id: 'rj', airline: 'RJ', airlineName: 'Royal Jordanian', programme: 'Royal Club', alliance: 'oneworld', tiers: [{ name: 'Bronze Sunbird' }, { name: 'Silver Jay', alliance: 'Ruby' }, { name: 'Gold Sparrow', alliance: 'Sapphire' }, { name: 'Platinum Hawk', alliance: 'Emerald' }] },
  { id: 'aa', airline: 'AA', airlineName: 'American Airlines', programme: 'AAdvantage', alliance: 'oneworld', tiers: [{ name: 'Member' }, { name: 'Gold', alliance: 'Ruby' }, { name: 'Platinum', alliance: 'Sapphire' }, { name: 'Platinum Pro', alliance: 'Emerald' }, { name: 'Executive Platinum', alliance: 'Emerald' }] },
  { id: 'cx', airline: 'CX', airlineName: 'Cathay Pacific', programme: 'Cathay', alliance: 'oneworld', tiers: [{ name: 'Green' }, { name: 'Silver', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }, { name: 'Diamond', alliance: 'Emerald' }] },
  { id: 'qf', airline: 'QF', airlineName: 'Qantas', programme: 'Qantas Frequent Flyer', alliance: 'oneworld', tiers: [{ name: 'Bronze' }, { name: 'Silver', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }, { name: 'Platinum', alliance: 'Emerald' }, { name: 'Platinum One', alliance: 'Emerald' }] },
  { id: 'ek', airline: 'EK', airlineName: 'Emirates', programme: 'Emirates Skywards', tiers: [{ name: 'Blue' }, { name: 'Silver' }, { name: 'Gold' }, { name: 'Platinum' }] },
  { id: 'ey', airline: 'EY', airlineName: 'Etihad Airways', programme: 'Etihad Guest', tiers: [{ name: 'Bronze' }, { name: 'Silver' }, { name: 'Gold' }, { name: 'Platinum' }] },
  { id: 'lh', airline: 'LH', airlineName: 'Lufthansa', programme: 'Miles & More', alliance: 'Star Alliance', tiers: [{ name: 'Member' }, { name: 'Frequent Traveller', alliance: 'Silver' }, { name: 'Senator', alliance: 'Gold' }, { name: 'HON Circle', alliance: 'Gold' }] },
  { id: 'sq', airline: 'SQ', airlineName: 'Singapore Airlines', programme: 'KrisFlyer', alliance: 'Star Alliance', tiers: [{ name: 'KrisFlyer' }, { name: 'KrisFlyer Elite Silver', alliance: 'Silver' }, { name: 'KrisFlyer Elite Gold', alliance: 'Gold' }, { name: 'PPS Club', alliance: 'Gold' }, { name: 'Solitaire PPS Club', alliance: 'Gold' }] },
  { id: 'tk', airline: 'TK', airlineName: 'Turkish Airlines', programme: 'Miles&Smiles', alliance: 'Star Alliance', tiers: [{ name: 'Classic' }, { name: 'Classic Plus', alliance: 'Silver' }, { name: 'Elite', alliance: 'Gold' }, { name: 'Elite Plus', alliance: 'Gold' }] },
  { id: 'tg', airline: 'TG', airlineName: 'Thai Airways', programme: 'Royal Orchid Plus', alliance: 'Star Alliance', tiers: [{ name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Platinum', alliance: 'Gold' }] },
  { id: 'ua', airline: 'UA', airlineName: 'United Airlines', programme: 'MileagePlus', alliance: 'Star Alliance', tiers: [{ name: 'Member' }, { name: 'Premier Silver', alliance: 'Silver' }, { name: 'Premier Gold', alliance: 'Gold' }, { name: 'Premier Platinum', alliance: 'Gold' }, { name: 'Premier 1K', alliance: 'Gold' }] },
  { id: 'dl', airline: 'DL', airlineName: 'Delta Air Lines', programme: 'SkyMiles', alliance: 'SkyTeam', tiers: [{ name: 'Member' }, { name: 'Silver Medallion', alliance: 'Elite' }, { name: 'Gold Medallion', alliance: 'Elite Plus' }, { name: 'Platinum Medallion', alliance: 'Elite Plus' }, { name: 'Diamond Medallion', alliance: 'Elite Plus' }] },
  { id: 'fb', airline: 'AF', airlineName: 'Air France-KLM', programme: 'Flying Blue', alliance: 'SkyTeam', tiers: [{ name: 'Explorer' }, { name: 'Silver', alliance: 'Elite' }, { name: 'Gold', alliance: 'Elite Plus' }, { name: 'Platinum', alliance: 'Elite Plus' }, { name: 'Ultimate', alliance: 'Elite Plus' }] },
  { id: 'vs', airline: 'VS', airlineName: 'Virgin Atlantic', programme: 'Flying Club', alliance: 'SkyTeam', tiers: [{ name: 'Red' }, { name: 'Silver', alliance: 'Elite' }, { name: 'Gold', alliance: 'Elite Plus' }] },
];

/** Airlines whose flights also count for a programme above (e.g. KLM flights for Flying Blue). */
const ALSO: Record<string, string> = { KL: 'fb' };

export const airlineProgrammeById = (id: string) => AIRLINE_PROGRAMMES.find((p) => p.id === id);

/** The programme for a flight's airline (IATA code, e.g. "BA" from "BA 15"). */
export function airlineProgrammeForCode(code?: string | null): AirlineProgramme | undefined {
  const c = (code || '').trim().toUpperCase().slice(0, 2);
  if (!c) return undefined;
  return AIRLINE_PROGRAMMES.find((p) => p.airline === c) || (ALSO[c] ? airlineProgrammeById(ALSO[c]) : undefined);
}

export interface AirlineStatus {
  programme: string;
  tier?: string;
  number?: string;
  /** name as on the card (optional) */
  name?: string;
}

const KEY = 'stayodds_airline_status_v1';
let memo: Record<string, AirlineStatus> | null = null;
const listeners = new Set<(v: Record<string, AirlineStatus>) => void>();

export async function airlineStatuses(): Promise<Record<string, AirlineStatus>> {
  if (memo) return memo;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const v = raw ? JSON.parse(raw) : {};
    memo = v && typeof v === 'object' ? v : {};
  } catch {
    memo = {};
  }
  return memo!;
}

export async function saveAirlineStatus(s: AirlineStatus): Promise<void> {
  const all = { ...(await airlineStatuses()) };
  const tier = (s.tier || '').trim().slice(0, 40);
  const number = (s.number || '').replace(/\s+/g, ' ').trim().slice(0, 30);
  const name = (s.name || '').replace(/\s+/g, ' ').trim().slice(0, 50);
  if (tier || number) all[s.programme] = { programme: s.programme, tier: tier || undefined, number: number || undefined, name: name || undefined };
  else delete all[s.programme];
  memo = all;
  listeners.forEach((f) => f(all));
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}

export function useAirlineStatuses(): Record<string, AirlineStatus> {
  const [all, setAll] = useState<Record<string, AirlineStatus>>(memo || {});
  useEffect(() => {
    let live = true;
    void airlineStatuses().then((v) => live && setAll(v));
    const f = (v: Record<string, AirlineStatus>) => setAll(v);
    listeners.add(f);
    return () => {
      live = false;
      listeners.delete(f);
    };
  }, []);
  return all;
}

/** The alliance level for a saved tier ("oneworld Sapphire"), when the tier carries one. */
export function allianceTierFor(p: AirlineProgramme, tier?: string): string | undefined {
  return p.tiers.find((x) => x.name === tier)?.alliance;
}
