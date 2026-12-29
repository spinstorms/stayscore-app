/**
 * Airline status, kept on this phone only: the traveller's tier and membership number per frequent flyer
 * programme. Used for their own Wallet status card (made by them, never presented as the airline's card) and on
 * flight passes for that airline.
 *
 * Programmes, tier names, alliance levels and card colours checked on 29 Dec 2026, each with its source, in
 * docs/status-cards.json ("air"). An alliance level nobody could confirm is left out, never guessed. Kept back until it
 * starts: American's new entry tier Silverbird (4 May 2027). Closed: ITA's Volare (now Miles & More), HawaiianMiles.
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
  { id: 'ba', airline: 'BA', airlineName: 'British Airways', programme: 'The British Airways Club', alliance: 'oneworld', tiers: [{ name: 'Blue' }, { name: 'Bronze', alliance: 'Ruby' }, { name: 'Silver', alliance: 'Sapphire' }, { name: 'Gold', alliance: 'Emerald' }, { name: 'Gold Guest List', alliance: 'Emerald' }] },
  { id: 'qr', airline: 'QR', airlineName: 'Qatar Airways', programme: 'Privilege Club', alliance: 'oneworld', tiers: [{ name: 'Burgundy' }, { name: 'Silver', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }, { name: 'Platinum', alliance: 'Emerald' }] },
  { id: 'rj', airline: 'RJ', airlineName: 'Royal Jordanian', programme: 'Royal Club', alliance: 'oneworld', tiers: [{ name: 'Bronze Sunbird' }, { name: 'Silver Jay', alliance: 'Ruby' }, { name: 'Gold Sparrow', alliance: 'Sapphire' }, { name: 'Platinum Hawk', alliance: 'Emerald' }] },
  { id: 'aa', airline: 'AA', airlineName: 'American Airlines', programme: 'AAdvantage', alliance: 'oneworld', tiers: [{ name: 'Member' }, { name: 'Gold', alliance: 'Ruby' }, { name: 'Platinum', alliance: 'Sapphire' }, { name: 'Platinum Pro', alliance: 'Emerald' }, { name: 'Executive Platinum', alliance: 'Emerald' }] },
  { id: 'cx', airline: 'CX', airlineName: 'Cathay Pacific', programme: 'Cathay', alliance: 'oneworld', tiers: [{ name: 'Green' }, { name: 'Silver', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }, { name: 'Diamond', alliance: 'Emerald' }, { name: 'Diamond Exec', alliance: 'Emerald' }, { name: 'Diamond Plus', alliance: 'Emerald' }] },
  { id: 'qf', airline: 'QF', airlineName: 'Qantas', programme: 'Qantas Frequent Flyer', alliance: 'oneworld', tiers: [{ name: 'Bronze' }, { name: 'Silver', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }, { name: 'Platinum', alliance: 'Emerald' }, { name: 'Platinum One', alliance: 'Emerald' }] },
  { id: 'ek', airline: 'EK', airlineName: 'Emirates', programme: 'Emirates Skywards', tiers: [{ name: 'Blue' }, { name: 'Silver' }, { name: 'Gold' }, { name: 'Platinum' }] },
  { id: 'ey', airline: 'EY', airlineName: 'Etihad Airways', programme: 'Etihad Guest', tiers: [{ name: 'Bronze' }, { name: 'Silver' }, { name: 'Gold' }, { name: 'Platinum' }, { name: 'Emerald' }] },
  { id: 'lh', airline: 'LH', airlineName: 'Lufthansa', programme: 'Lufthansa Group Miles & More', alliance: 'Star Alliance', tiers: [{ name: 'Member' }, { name: 'Frequent Traveller', alliance: 'Silver' }, { name: 'Senator', alliance: 'Gold' }, { name: 'HON Circle', alliance: 'Gold' }] },
  { id: 'sq', airline: 'SQ', airlineName: 'Singapore Airlines', programme: 'KrisFlyer / PPS Club', alliance: 'Star Alliance', tiers: [{ name: 'KrisFlyer' }, { name: 'KrisFlyer Elite Silver', alliance: 'Silver' }, { name: 'KrisFlyer Elite Gold', alliance: 'Gold' }, { name: 'PPS Club', alliance: 'Gold' }, { name: 'Solitaire PPS Club', alliance: 'Gold' }] },
  { id: 'tk', airline: 'TK', airlineName: 'Turkish Airlines', programme: 'Miles&Smiles', alliance: 'Star Alliance', tiers: [{ name: 'Classic' }, { name: 'Classic Plus', alliance: 'Silver' }, { name: 'Elite', alliance: 'Gold' }, { name: 'Elite Plus', alliance: 'Gold' }] },
  { id: 'tg', airline: 'TG', airlineName: 'Thai Airways', programme: 'Royal Orchid Plus', alliance: 'Star Alliance', tiers: [{ name: 'Silk' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Platinum', alliance: 'Gold' }] },
  { id: 'ua', airline: 'UA', airlineName: 'United Airlines', programme: 'MileagePlus', alliance: 'Star Alliance', tiers: [{ name: 'Member' }, { name: 'Premier Silver', alliance: 'Silver' }, { name: 'Premier Gold', alliance: 'Gold' }, { name: 'Premier Platinum', alliance: 'Gold' }, { name: 'Premier 1K', alliance: 'Gold' }, { name: 'Global Services', alliance: 'Gold' }] },
  { id: 'dl', airline: 'DL', airlineName: 'Delta Air Lines', programme: 'SkyMiles', alliance: 'SkyTeam', tiers: [{ name: 'Member' }, { name: 'Silver Medallion', alliance: 'Elite' }, { name: 'Gold Medallion', alliance: 'Elite Plus' }, { name: 'Platinum Medallion', alliance: 'Elite Plus' }, { name: 'Diamond Medallion', alliance: 'Elite Plus' }] },
  { id: 'fb', airline: 'AF', airlineName: 'Air France-KLM', programme: 'Flying Blue', alliance: 'SkyTeam', tiers: [{ name: 'Explorer' }, { name: 'Silver', alliance: 'Elite' }, { name: 'Gold', alliance: 'Elite Plus' }, { name: 'Platinum', alliance: 'Elite Plus' }, { name: 'Ultimate', alliance: 'Elite Plus' }] },
  { id: 'vs', airline: 'VS', airlineName: 'Virgin Atlantic', programme: 'Flying Club', alliance: 'SkyTeam', tiers: [{ name: 'Red' }, { name: 'Silver', alliance: 'Elite' }, { name: 'Gold', alliance: 'Elite Plus' }] },
  { id: 'ib', airline: 'IB', airlineName: 'Iberia', programme: 'Iberia Club', alliance: 'oneworld', tiers: [{ name: 'Clásica' }, { name: 'Plata', alliance: 'Ruby' }, { name: 'Oro', alliance: 'Sapphire' }, { name: 'Platino', alliance: 'Emerald' }, { name: 'Platino Prime', alliance: 'Emerald' }, { name: 'Infinita', alliance: 'Emerald' }, { name: 'Infinita Prime', alliance: 'Emerald' }] },
  { id: 'ay', airline: 'AY', airlineName: 'Finnair', programme: 'Finnair Plus', alliance: 'oneworld', tiers: [{ name: 'Basic' }, { name: 'Silver', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }, { name: 'Platinum', alliance: 'Emerald' }, { name: 'Platinum Lumo', alliance: 'Emerald' }] },
  { id: 'jl', airline: 'JL', airlineName: 'Japan Airlines', programme: 'JAL Mileage Bank', alliance: 'oneworld', tiers: [{ name: 'Member' }, { name: 'Crystal', alliance: 'Ruby' }, { name: 'Sapphire', alliance: 'Sapphire' }, { name: 'JGC Premier', alliance: 'Emerald' }, { name: 'Diamond', alliance: 'Emerald' }, { name: 'Diamond Metal', alliance: 'Emerald' }] },
  { id: 'nh', airline: 'NH', airlineName: 'ANA', programme: 'ANA Mileage Club', alliance: 'Star Alliance', tiers: [{ name: 'Member' }, { name: 'Bronze', alliance: 'Silver' }, { name: 'Platinum', alliance: 'Gold' }, { name: 'Diamond', alliance: 'Gold' }, { name: 'Super Flyers', alliance: 'Gold' }] },
  { id: 'mh', airline: 'MH', airlineName: 'Malaysia Airlines', programme: 'Enrich', alliance: 'oneworld', tiers: [{ name: 'Blue' }, { name: 'Silver', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }, { name: 'Platinum', alliance: 'Emerald' }] },
  { id: 'as', airline: 'AS', airlineName: 'Alaska / Hawaiian', programme: 'Atmos Rewards', alliance: 'oneworld', tiers: [{ name: 'Member' }, { name: 'Silver', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }, { name: 'Platinum', alliance: 'Emerald' }, { name: 'Titanium', alliance: 'Emerald' }] },
  { id: 'ac', airline: 'AC', airlineName: 'Air Canada', programme: 'Aeroplan', alliance: 'Star Alliance', tiers: [{ name: 'Member' }, { name: '25K', alliance: 'Silver' }, { name: '35K', alliance: 'Silver' }, { name: '50K', alliance: 'Gold' }, { name: '75K', alliance: 'Gold' }, { name: 'Super Elite', alliance: 'Gold' }] },
  { id: 'sk', airline: 'SK', airlineName: 'SAS', programme: 'EuroBonus', alliance: 'SkyTeam', tiers: [{ name: 'Member' }, { name: 'Silver', alliance: 'Elite' }, { name: 'Gold', alliance: 'Elite Plus' }, { name: 'Diamond', alliance: 'Elite Plus' }] },
  { id: 'tp', airline: 'TP', airlineName: 'TAP Air Portugal', programme: 'TAP Miles&Go', alliance: 'Star Alliance', tiers: [{ name: 'Miles' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Navigator', alliance: 'Gold' }] },
  { id: 'a3', airline: 'A3', airlineName: 'Aegean Airlines', programme: 'Miles+Bonus', alliance: 'Star Alliance', tiers: [{ name: 'Blue' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Platinum', alliance: 'Gold' }] },
  { id: 'br', airline: 'BR', airlineName: 'EVA Air', programme: 'Infinity MileageLands', alliance: 'Star Alliance', tiers: [{ name: 'Green' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Diamond', alliance: 'Gold' }] },
  { id: 'ai', airline: 'AI', airlineName: 'Air India', programme: 'Maharaja Club', alliance: 'Star Alliance', tiers: [{ name: 'Red' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Platinum', alliance: 'Gold' }] },
  { id: 'av', airline: 'AV', airlineName: 'Avianca', programme: 'LifeMiles', alliance: 'Star Alliance', tiers: [{ name: 'Member' }, { name: 'Red Plus', alliance: 'Silver' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Diamond', alliance: 'Gold' }, { name: 'Magno', alliance: 'Gold' }] },
  { id: 'cm', airline: 'CM', airlineName: 'Copa Airlines', programme: 'ConnectMiles', alliance: 'Star Alliance', tiers: [{ name: 'Member' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Platinum', alliance: 'Gold' }, { name: 'Presidential Platinum', alliance: 'Gold' }] },
  { id: 'et', airline: 'ET', airlineName: 'Ethiopian Airlines', programme: 'ShebaMiles', alliance: 'Star Alliance', tiers: [{ name: 'Blue' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Platinum', alliance: 'Gold' }] },
  { id: 'nz', airline: 'NZ', airlineName: 'Air New Zealand', programme: 'Koru', alliance: 'Star Alliance', tiers: [{ name: 'Bronze' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Platinum', alliance: 'Gold' }, { name: 'Black', alliance: 'Gold' }] },
  { id: 'ke', airline: 'KE', airlineName: 'Korean Air', programme: 'SKYPASS', alliance: 'SkyTeam', tiers: [{ name: 'Member' }, { name: 'Morning Calm', alliance: 'Elite' }, { name: 'Morning Calm Select', alliance: 'Elite Plus' }, { name: 'Morning Calm Premium', alliance: 'Elite Plus' }, { name: 'Million Miler', alliance: 'Elite Plus' }] },
  { id: 'sv', airline: 'SV', airlineName: 'Saudia', programme: 'AlFursan', alliance: 'SkyTeam', tiers: [{ name: 'Green' }, { name: 'Silver', alliance: 'Elite' }, { name: 'Gold', alliance: 'Elite Plus' }] },
  { id: 'va', airline: 'VA', airlineName: 'Virgin Australia', programme: 'Velocity', tiers: [{ name: 'Red' }, { name: 'Silver' }, { name: 'Gold' }, { name: 'Platinum' }, { name: 'Platinum Plus' }, { name: 'Forever Gold' }] },
  { id: 'wy', airline: 'WY', airlineName: 'Oman Air', programme: 'Sindbad', alliance: 'oneworld', tiers: [{ name: 'Blue' }, { name: 'Silver', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }] },
  { id: 'gf', airline: 'GF', airlineName: 'Gulf Air', programme: 'Falconflyer', tiers: [{ name: 'Blue' }, { name: 'Silver' }, { name: 'Gold' }, { name: 'Black' }] },
  { id: 'vn', airline: 'VN', airlineName: 'Vietnam Airlines', programme: 'Lotusmiles', alliance: 'SkyTeam', tiers: [{ name: 'Silver' }, { name: 'Titanium', alliance: 'Elite' }, { name: 'Gold', alliance: 'Elite' }, { name: 'Platinum', alliance: 'Elite Plus' }, { name: 'Million Miler', alliance: 'Elite Plus' }] },
  { id: 'ci', airline: 'CI', airlineName: 'China Airlines', programme: 'Dynasty Flyer', alliance: 'SkyTeam', tiers: [{ name: 'Member' }, { name: 'Gold' }, { name: 'Emerald' }, { name: 'Paragon' }] },
  { id: 'ca', airline: 'CA', airlineName: 'Air China', programme: 'PhoenixMiles', alliance: 'Star Alliance', tiers: [{ name: 'Member' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Platinum', alliance: 'Gold' }] },
  { id: 'ul', airline: 'UL', airlineName: 'SriLankan Airlines', programme: 'FlySmiLes', alliance: 'oneworld', tiers: [{ name: 'Blue' }, { name: 'Classic', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }, { name: 'Platinum', alliance: 'Emerald' }] },
  { id: 'ei', airline: 'EI', airlineName: 'Aer Lingus', programme: 'AerClub', tiers: [{ name: 'Green' }, { name: 'Silver' }, { name: 'Platinum' }, { name: 'Concierge' }] },
  { id: 'la', airline: 'LA', airlineName: 'LATAM', programme: 'LATAM Pass', tiers: [{ name: 'LATAM' }, { name: 'Gold' }, { name: 'Platinum' }, { name: 'Black' }, { name: 'Black Signature' }] },
  { id: 'wn', airline: 'WN', airlineName: 'Southwest Airlines', programme: 'Rapid Rewards', tiers: [{ name: 'Member' }, { name: 'A-List' }, { name: 'A-List Preferred' }] },
  { id: 'ga', airline: 'GA', airlineName: 'Garuda Indonesia', programme: 'GarudaMiles', alliance: 'SkyTeam', tiers: [{ name: 'Blue' }, { name: 'Silver' }, { name: 'Gold', alliance: 'Elite' }, { name: 'Platinum', alliance: 'Elite Plus' }] },
  { id: 'am', airline: 'AM', airlineName: 'Aeromexico', programme: 'Aeromexico Rewards', alliance: 'SkyTeam', tiers: [{ name: 'Member' }, { name: 'Plata' }, { name: 'Oro' }, { name: 'Platino' }, { name: 'Titanio', alliance: 'Elite Plus' }] },
  { id: 'sa', airline: 'SA', airlineName: 'South African Airways', programme: 'Voyager', alliance: 'Star Alliance', tiers: [{ name: 'Blue' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Platinum', alliance: 'Gold' }, { name: 'Lifetime Platinum', alliance: 'Gold' }] },
  { id: 'at', airline: 'AT', airlineName: 'Royal Air Maroc', programme: 'Safar Flyer', alliance: 'oneworld', tiers: [{ name: 'Blue' }, { name: 'Silver', alliance: 'Ruby' }, { name: 'Gold', alliance: 'Sapphire' }, { name: 'Platinum', alliance: 'Emerald' }] },
  { id: 'cz', airline: 'CZ', airlineName: 'China Southern', programme: 'Sky Pearl Club', tiers: [{ name: 'Classic' }, { name: 'Silver' }, { name: 'Gold' }, { name: 'Platinum' }] },
  { id: 'mu', airline: 'MU', airlineName: 'China Eastern', programme: 'Eastern Miles', alliance: 'SkyTeam', tiers: [{ name: 'Member' }, { name: 'Silver' }, { name: 'Gold' }, { name: 'Platinum' }] },
  { id: 'ms', airline: 'MS', airlineName: 'EgyptAir', programme: 'EgyptAir Plus', alliance: 'Star Alliance', tiers: [{ name: 'Blue' }, { name: 'Silver', alliance: 'Silver' }, { name: 'Gold', alliance: 'Gold' }, { name: 'Elite', alliance: 'Gold' }, { name: 'Platinum', alliance: 'Gold' }] },
  { id: 'kq', airline: 'KQ', airlineName: 'Kenya Airways', programme: 'Asante Rewards', alliance: 'SkyTeam', tiers: [{ name: 'Ruby' }, { name: 'Silver', alliance: 'Elite' }, { name: 'Gold', alliance: 'Elite Plus' }, { name: 'Platinum', alliance: 'Elite Plus' }] },
  { id: 'ws', airline: 'WS', airlineName: 'WestJet', programme: 'WestJet Rewards', tiers: [{ name: 'Teal' }, { name: 'Silver' }, { name: 'Gold' }, { name: 'Platinum' }] },
  { id: 'ad', airline: 'AD', airlineName: 'Azul', programme: 'Azul Fidelidade', tiers: [{ name: 'Básico' }, { name: 'Topázio' }, { name: 'Safira' }, { name: 'Diamante' }, { name: 'Diamante Unique' }] },
];

/** A programme whose levels change on a known day: the list to pick from changes by itself, and a saved level gets its new name. */
export const LEVEL_CHANGES: Record<string, { from: string; tiers: AirlineTier[]; renamed: Record<string, string> }> = {
  // announced 15 October 2026: A-List becomes Silver, A-List Preferred becomes Gold, and Platinum is new
  wn: { from: '2027-01-01', tiers: [{ name: 'Member' }, { name: 'Silver' }, { name: 'Gold' }, { name: 'Platinum' }], renamed: { 'A-List': 'Silver', 'A-List Preferred': 'Gold' } },
};
const changed = (id: string, now: Date) => {
  const c = LEVEL_CHANGES[id];
  if (!c) return undefined;
  const [y, m, d] = c.from.split('-').map(Number);
  return now >= new Date(y, m - 1, d) ? c : undefined;
};
/** The levels to pick from today. */
export const tiersOn = (p: AirlineProgramme, now = new Date()): AirlineTier[] => changed(p.id, now)?.tiers ?? p.tiers;
/** A saved level by today's name. */
export const tierNameOn = (id: string, tier?: string, now = new Date()) => (tier && changed(id, now)?.renamed[tier]) || tier;

/** Airlines whose flights also count for a programme above (e.g. KLM flights for Flying Blue). */
const ALSO: Record<string, string> = { KL: 'fb', AZ: 'lh', FJ: 'aa', LX: 'lh', OS: 'lh', SN: 'lh', EW: 'lh', HA: 'as' };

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
    for (const [id, x] of Object.entries(memo!)) if (x?.tier) memo![id] = { ...x, tier: tierNameOn(id, x.tier) };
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
  return tiersOn(p).find((x) => x.name === tier)?.alliance;
}
