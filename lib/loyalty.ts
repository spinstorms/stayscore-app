/**
 * Hotel loyalty status: the traveller's status and membership number per programme, kept on this phone only
 * (AsyncStorage). It leaves the phone only inside a Wallet pass the traveller asks for, for a hotel in that
 * programme. Also the points estimate for a stay.
 *
 * Tier names are the programmes' own (all checked again 29 Dec 2026, with where each was found, in docs/status-cards.json).
 * Where we couldn't confirm a programme's current tiers, `tiers` is null and the
 * traveller types their status as their card shows it (or leaves it blank and keeps just the number).
 *
 * Points estimates use only earning rates checked on the programme's own site (11 Dec 2026):
 * - Marriott Bonvoy: Program Rules 2.1.a and 4.3, marriott.com/loyalty/terms/default.mi. 10 base points per USD of
 *   Qualifying Charges; 5 at Element (and Residence Inn, TownePlace Suites, Apartments, Homes & Villas, Protea,
 *   City Express, Four Points Flex, Marriott Executive Apartments; none of those are in StayOdds). Elite bonus:
 *   Silver 10%, Gold 25%, Platinum 50%, Titanium 75%; Ambassador gets every Titanium benefit (4.3.e), so 75%.
 * - Hilton Honors: Terms, hilton.com/en/hilton-honors/terms/ ("At most brands, Members earn ten (10) Base Points per
 *   U.S. dollar on Eligible Spend"); tier bonus from hilton.com/en/help-center/hilton-honors-benefits/
 *   tiers-and-benefits: Silver 20%, Gold 80%, Diamond 100%, Diamond Reserve 120%.
 * - IHG One Rewards: benefits chart, ihg.com/content/gb/en/customer-care/member-tc/2nd-page ("ten (10) Points per US
 *   dollar ... at most IHG branded hotels", Staybridge and Candlewood 5); bonus Silver 20%, Gold 40%, Platinum 60%,
 *   Diamond 100%. Six Senses is listed among IHG's exceptions, so it gets no estimate.
 * - ALL Accor: all.accor.com/loyalty-program/earn/stay/index.en.shtml, Reward points per EUR 10 at "all
 *   participating brands": Classic 25, Silver 31, Gold 37, Platinum 44, Diamond 50, Limitless 50. Only Raffles,
 *   Fairmont, Sofitel and Orient Express are estimated (Banyan Tree isn't in that chart).
 * Not estimated: World of Hyatt (its site refused our checks, so its bonus couldn't be confirmed) and every other
 * programme (their own currencies or rules we couldn't confirm).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { getBrandCategories } from './insights';
import { convert, loadAllFx } from './perksRates';
import type { Hotel } from './types';

export type ProgrammeId =
  | 'marriott'
  | 'hilton'
  | 'hyatt'
  | 'ihg'
  | 'accor'
  | 'gha'
  | 'wyndham'
  | 'radisson'
  | 'leaders'
  | 'mo'
  | 'shangrila'
  | 'slh'
  | 'iprefer'
  | 'langham'
  | 'jumeirah'
  | 'withbanyan'
  | 'dusit'
  | 'oberoi'
  | 'taj'
  | 'clubitc'
  | 'melia'
  | 'centara'
  | 'seibuprince'
  | 'oneharmony'
  | 'lotte'
  | 'mymillennium'
  | 'ascott'
  | 'omni'
  | 'choice'
  | 'worldhotels'
  | 'sonesta'
  | 'scandic'
  | 'strawberry'
  | 'fraserworld'
  | 'barcelo'
  | 'rotana';

export interface Programme {
  id: ProgrammeId;
  name: string;
  /** short name for the pass header, e.g. "BONVOY" */
  short: string;
  /** what its points are called, e.g. "Bonvoy points" */
  pointsName?: string;
  /** the programme's own tier names, lowest first; null = typed by the traveller */
  tiers: string[] | null;
  /** short tier names for the pass header (same order as tiers) */
  tierShort?: string[];
  /** whose logo goes on the card: a brand in assets/brand-logos */
  logo?: string;
  /** the programme's own site, where the points price for given dates can be checked */
  site?: string;
}

export const PROGRAMMES: Programme[] = [
  {
    id: 'marriott', logo: 'marriott-bonvoy', site: 'https://www.marriott.com/',
    name: 'Marriott Bonvoy',
    short: 'BONVOY',
    pointsName: 'Bonvoy points',
    tiers: ['Member', 'Silver Elite', 'Gold Elite', 'Platinum Elite', 'Titanium Elite', 'Ambassador Elite'],
    tierShort: ['Member', 'Silver', 'Gold', 'Platinum', 'Titanium', 'Ambassador'],
  },
  {
    id: 'hilton', logo: 'hilton-honors', site: 'https://www.hilton.com/',
    name: 'Hilton Honors',
    short: 'HILTON HONORS',
    pointsName: 'Hilton Honors points',
    tiers: ['Member', 'Silver', 'Gold', 'Diamond', 'Diamond Reserve'],
  },
  { id: 'hyatt', logo: 'world-of-hyatt', site: 'https://www.hyatt.com/', name: 'World of Hyatt', short: 'HYATT', pointsName: 'Hyatt points', tiers: ['Member', 'Discoverist', 'Explorist', 'Globalist'] },
  {
    id: 'ihg', logo: 'ihg-one-rewards', site: 'https://www.ihg.com/',
    name: 'IHG One Rewards',
    short: 'IHG',
    pointsName: 'IHG points',
    tiers: ['Club', 'Silver Elite', 'Gold Elite', 'Platinum Elite', 'Diamond Elite'],
    tierShort: ['Club', 'Silver', 'Gold', 'Platinum', 'Diamond'],
  },
  { id: 'accor', logo: 'accor', site: 'https://all.accor.com/', name: 'ALL Accor', short: 'ALL', pointsName: 'ALL Reward points', tiers: ['Classic', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Limitless'] },
  { id: 'gha', site: 'https://www.ghadiscovery.com/', name: 'GHA DISCOVERY', short: 'GHA DISCOVERY', tiers: ['Silver', 'Gold', 'Platinum', 'Titanium', 'Red'] },
  { id: 'wyndham', site: 'https://www.wyndhamhotels.com/', name: 'Wyndham Rewards', short: 'WYNDHAM', tiers: ['Blue', 'Gold', 'Platinum', 'Diamond'] },
  { id: 'radisson', logo: 'radisson', site: 'https://www.radissonhotels.com/', name: 'Radisson Rewards', short: 'RADISSON', tiers: ['Club', 'Premium', 'VIP'] },
  { id: 'shangrila', logo: 'shangri-la', site: 'https://www.shangri-la.com/', name: 'Shangri-La Circle', short: 'SHANGRI-LA CIRCLE', tiers: ['Gold', 'Jade', 'Diamond', 'Polaris'] },
  { id: 'mo', logo: 'mandarin-oriental', site: 'https://www.mandarinoriental.com/', name: 'Fans of M.O.', short: 'FANS OF M.O.', tiers: ['Fan of M.O.', 'Silk', 'Pearl'] },
  { id: 'leaders', logo: 'leading-hotels-of-the-world', site: 'https://www.lhw.com/', name: 'Leaders Club (LHW)', short: 'LEADERS CLUB', tiers: ['Club', 'Sterling', 'Aurelian'] },
  { id: 'slh', logo: 'small-luxury-hotels', site: 'https://slh.com/', name: 'SLH Club', short: 'SLH CLUB', tiers: ['Club 01', 'Club 02', 'Club 03'] },
  { id: 'iprefer', logo: 'preferred-hotels', site: 'https://iprefer.com/', name: 'I Prefer Hotel Rewards', short: 'I PREFER', tiers: ['Silver', 'Gold', 'Titanium'] },
  { id: 'langham', logo: 'langham', site: 'https://www.brilliantbylangham.com/', name: 'Brilliant by Langham', short: 'LANGHAM', tiers: ['Onyx', 'Topaz', 'Diamond', 'Sapphire', 'Ruby'] },
  { id: 'jumeirah', logo: 'jumeirah', site: 'https://www.jumeirah.com/', name: 'Jumeirah One', short: 'JUMEIRAH ONE', tiers: ['Member', 'Silver', 'Gold', 'Platinum'] },
  { id: 'withbanyan', logo: 'banyan-tree', site: 'https://www.withbanyan.com/', name: 'withBanyan', short: 'WITHBANYAN', tiers: ['Wanderer', 'Explorer', 'Voyager', 'Luminary'] },
  { id: 'dusit', logo: 'dusit-thani', site: 'https://www.dusit.com/loyalty/', name: 'Dusit Gold', short: 'DUSIT GOLD', tiers: ['Silver', 'Gold', 'Platinum'] },
  { id: 'oberoi', logo: 'oberoi', site: 'https://www.oberoihotels.com/', name: 'Oberoi One', short: 'OBEROI ONE', tiers: ['Blue', 'Silver', 'Gold', 'Platinum'] },
  { id: 'taj', logo: 'taj-hotels', site: 'https://www.tajhotels.com/', name: 'Taj InnerCircle NeuPass', short: 'TAJ', tiers: ['Copper', 'Silver', 'Gold', 'Platinum'] },
  { id: 'clubitc', site: 'https://www.itchotels.com/', name: 'Club ITC', short: 'CLUB ITC', tiers: ['Member', 'Silver', 'Gold', 'Platinum', 'Platinum Select'] },
  { id: 'melia', logo: 'meli', site: 'https://www.melia.com/', name: 'MeliáRewards', short: 'MELIÁ', tiers: ['White', 'Silver', 'Gold', 'Platinum', 'Platinum for Life'] },
  { id: 'centara', logo: 'centara-hotels-and-resorts', site: 'https://www.centarahotelsresorts.com/centarathe1', name: 'CentaraThe1', short: 'CENTARA', tiers: ['Preferred', 'Silver', 'Gold', 'Platinum Elite'] },
  { id: 'seibuprince', site: 'https://www.seibuprince.com/loyalty', name: 'Seibu Prince Global Rewards', short: 'SEIBU PRINCE', tiers: ['Blue', 'Gold', 'Platinum', 'Diamond'] },
  { id: 'oneharmony', logo: 'okura', site: 'https://www.ohm.okura-nikko.com/en/', name: 'One Harmony (Okura Nikko)', short: 'ONE HARMONY', tiers: ['Member', 'Loyal', 'Exclusive', 'Exclusive Plus'] },
  { id: 'lotte', logo: 'lotte', site: 'https://www.lottehotel.com/', name: 'Lotte Hotel Rewards', short: 'LOTTE', tiers: ['Member', 'Silver', 'Gold', 'Platinum', 'Diamond'] },
  { id: 'mymillennium', site: 'https://www.millenniumhotels.com/', name: 'MyMillennium', short: 'MILLENNIUM', tiers: ['Classic', 'Silver', 'Prestige'] },
  { id: 'ascott', site: 'https://www.discoverasr.com/', name: 'Ascott Star Rewards', short: 'ASCOTT', tiers: ['Classic', 'Silver', 'Gold', 'Platinum'] },
  { id: 'omni', site: 'https://www.omnihotels.com/loyalty', name: 'Omni Select Guest', short: 'OMNI', tiers: ['Member', 'Insider', 'Champion', 'Icon'] },
  { id: 'choice', site: 'https://www.choicehotels.com/choice-privileges', name: 'Choice Privileges', short: 'CHOICE', tiers: ['Member', 'Gold', 'Platinum', 'Diamond', 'Titanium'] },
  { id: 'worldhotels', site: 'https://www.bestwestern.com/en_US/best-western-rewards.html', name: 'WorldHotels Rewards (Best Western)', short: 'WORLDHOTELS', tiers: ['Bronze', 'Silver', 'Gold'] },
  { id: 'sonesta', site: 'https://www.sonesta.com/', name: 'Sonesta Travel Pass', short: 'SONESTA', tiers: ['Bronze', 'Silver', 'Gold', 'Platinum'] },
  { id: 'scandic', site: 'https://www.scandichotels.com/scandic-friends', name: 'Scandic Friends', short: 'SCANDIC', tiers: ['New Friend', 'Good Friend', 'Close Friend', 'Dear Friend', 'Loyal Friend', 'True Friend', 'Best Friend'] },
  { id: 'strawberry', site: 'https://www.strawberryhotels.com/membership', name: 'Strawberry', short: 'STRAWBERRY', tiers: ['Blue', 'Silver', 'Gold', 'Platinum'] },
  { id: 'fraserworld', site: 'https://www.frasershospitality.com/en/fraser-world/', name: 'Fraser World', short: 'FRASER', tiers: ['Crystal', 'Sapphire', 'Diamond'] },
  { id: 'barcelo', logo: 'barcel', site: 'https://www.barcelo.com/en-us/mybarcelo/', name: 'my Barceló', short: 'BARCELÓ', tiers: ['Essential', 'Special', 'Unique'] },
  { id: 'rotana', site: 'https://www.rotana.com/rotanarewards', name: 'Rotana DISCOVERY', short: 'ROTANA', tiers: ['Silver', 'Gold', 'Platinum', 'Titanium'] },
];

export const programmeById = (id: string): Programme | undefined => PROGRAMMES.find((p) => p.id === id);

/** GHA DISCOVERY member brands we can name with confidence */
const GHA = /\b(kempinski|anantara|corinthia|pan pacific|parkroyal|avani|tivoli|nh collection)\b/i;

const OWN_PROGRAMMES: [RegExp, ProgrammeId][] = [
  [/^(the )?langham|^cordis/i, 'langham'],
  [/^jumeirah/i, 'jumeirah'],
  [/^(banyan tree|angsana)/i, 'withbanyan'],
  [/^dusit/i, 'dusit'],
  [/^(the )?oberoi/i, 'oberoi'],
  [/^taj\b/i, 'taj'],
  [/^(gran )?meli[aá]|^paradisus|^me by meli/i, 'melia'],
  [/^centara/i, 'centara'],
  [/^(the )?okura/i, 'oneharmony'],
  [/^lotte/i, 'lotte'],
  [/^(royal hideaway|barcel[oó])/i, 'barcelo'],
];

/** The programme a hotel belongs to, from the app's brand data; null when it has none (or we can't be sure). */
export function programmeForHotel(h: Pick<Hotel, 'brand' | 'name'> & Partial<Hotel>): Programme | null {
  let primary = '';
  let parent: string | null = null;
  try {
    const c = getBrandCategories(h as Hotel);
    primary = c.primaryBrand;
    parent = c.parentGroup;
  } catch {
    return null;
  }
  const raw = `${h.brand || ''}`;
  const hay = `${raw} ${h.name || ''}`;
  // Bulgari hotels are Marriott's but don't take part in Bonvoy
  if (primary === 'Bulgari Hotels' || primary === 'Bulgari') return null;
  const group = parent || primary;
  const byGroup: Record<string, ProgrammeId> = {
    'Marriott Bonvoy': 'marriott',
    'World of Hyatt': 'hyatt',
    'Hilton Honors': 'hilton',
    'IHG One Rewards': 'ihg',
    Accor: 'accor',
    'Mandarin Oriental': 'mo',
    'Shangri-La': 'shangrila',
    'Small Luxury Hotels': 'slh',
    Kempinski: 'gha',
  };
  let id: ProgrammeId | undefined = byGroup[group];
  if (!id && primary === 'Design Hotels' && /marriott/i.test(raw)) id = 'marriott';
  if (!id && GHA.test(hay)) id = 'gha';
  if (!id && /leading hotels of the world|\blhw\b/i.test(raw)) id = 'leaders';
  if (!id && /preferred hotels/i.test(raw)) id = 'iprefer';
  if (!id && /wyndham/i.test(raw)) id = 'wyndham';
  if (!id && /radisson/i.test(raw)) id = 'radisson';
  // the hotel groups with a programme of their own (checked 29 Dec 2026, docs/status-cards.json)
  if (!id && !parent) id = OWN_PROGRAMMES.find(([rx]) => rx.test(primary || raw))?.[1];
  return id ? programmeById(id) ?? null : null;
}

// ---------- the traveller's status (this phone only) ----------

export interface LoyaltyStatus {
  programme: ProgrammeId;
  /** a tier from the programme's list, or what the traveller typed */
  tier?: string;
  number?: string;
  /** name as on the card (optional) */
  name?: string;
}

const KEY = 'stayodds_loyalty_v1';
let memo: Record<string, LoyaltyStatus> | null = null;
const listeners = new Set<(all: Record<string, LoyaltyStatus>) => void>();

export async function loyaltyStatuses(): Promise<Record<string, LoyaltyStatus>> {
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

export async function statusFor(id: ProgrammeId | undefined | null): Promise<LoyaltyStatus | null> {
  if (!id) return null;
  const s = (await loyaltyStatuses())[id];
  return s && (s.tier || s.number) ? s : null;
}

/** Saves (or, with nothing in it, removes) the status for one programme. */
export async function saveStatus(s: LoyaltyStatus): Promise<void> {
  const all = { ...(await loyaltyStatuses()) };
  const tier = (s.tier || '').replace(/\s+/g, ' ').trim().slice(0, 40);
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

/** All saved statuses, kept up to date when one is saved anywhere in the app. */
export function useLoyaltyStatuses(): Record<string, LoyaltyStatus> {
  const [all, setAll] = useState<Record<string, LoyaltyStatus>>(memo || {});
  useEffect(() => {
    let live = true;
    void loyaltyStatuses().then((v) => live && setAll(v));
    const f = (v: Record<string, LoyaltyStatus>) => setAll(v);
    listeners.add(f);
    return () => {
      live = false;
      listeners.delete(f);
    };
  }, []);
  return all;
}

/** "Titanium" for the pass header (short form when the programme has one). */
export function tierShortName(p: Programme, tier?: string): string | undefined {
  if (!tier) return undefined;
  const i = p.tiers ? p.tiers.indexOf(tier) : -1;
  return i >= 0 && p.tierShort ? p.tierShort[i] : tier;
}

// ---------- money ----------

const SYMBOLS: [RegExp, string][] = [
  [/£/, 'GBP'],
  [/€/, 'EUR'],
  [/A\$|AU\$/, 'AUD'],
  [/C\$|CA\$/, 'CAD'],
  [/S\$/, 'SGD'],
  [/HK\$/, 'HKD'],
  [/US\$|\$/, 'USD'],
  [/¥|円/, 'JPY'],
  [/₹/, 'INR'],
  [/฿/, 'THB'],
  [/₩/, 'KRW'],
  [/₫/, 'VND'],
];

/** "£1,842.60" / "USD 2,310.00" / "2.310,00 EUR" -> { amount, currency }; null when either part is unclear. */
export function parseMoney(s?: string | null): { amount: number; currency: string } | null {
  if (!s) return null;
  const code = s.match(/\b([A-Z]{3})\b/)?.[1];
  let currency = code && code !== 'NIG' ? code : undefined;
  if (!currency) for (const [re, c] of SYMBOLS) if (re.test(s)) { currency = c; break; }
  if (!currency) return null;
  let num = (s.match(/\d[\d.,\s]*\d|\d/)?.[0] || '').replace(/\s/g, '');
  if (!num) return null;
  // "2.310,00" (comma decimals) vs "2,310.00"
  const lastComma = num.lastIndexOf(',');
  const lastDot = num.lastIndexOf('.');
  if (lastComma > lastDot && num.length - lastComma === 3) num = num.replace(/\./g, '').replace(',', '.');
  else num = num.replace(/,/g, '');
  const amount = Number(num);
  return Number.isFinite(amount) && amount > 0 ? { amount, currency } : null;
}

// ---------- points estimate ----------

interface EarnRule {
  /** base points per unit of `currency` */
  base: number;
  currency: 'USD' | 'EUR';
  /** total points per unit for each tier (same order as the programme's tiers), when the programme publishes totals */
  perTier?: number[];
  /** bonus on base points for each tier (same order as tiers) */
  bonus?: number[];
}

function earnRule(p: Programme, h: Pick<Hotel, 'brand' | 'name'> & Partial<Hotel>): EarnRule | null {
  const hay = `${h.brand || ''} ${h.name || ''}`;
  if (p.id === 'marriott') return { base: /\belement\b|residence inn|towneplace/i.test(hay) ? 5 : 10, currency: 'USD', bonus: [0, 0.1, 0.25, 0.5, 0.75, 0.75] };
  if (p.id === 'hilton') return /home2|\btru\b|homewood|spark by hilton|yotel/i.test(hay) ? null : { base: 10, currency: 'USD', bonus: [0, 0.2, 0.8, 1, 1.2] };
  if (p.id === 'ihg') return /six senses|staybridge|candlewood/i.test(hay) ? null : { base: 10, currency: 'USD', bonus: [0, 0.2, 0.4, 0.6, 1] };
  if (p.id === 'accor') return /\b(raffles|fairmont|sofitel|orient express)\b/i.test(hay) ? { base: 2.5, currency: 'EUR', perTier: [2.5, 3.1, 3.7, 4.4, 5, 5] } : null;
  return null;
}

export interface PointsEstimate {
  points: number;
  /** e.g. "Bonvoy points" */
  pointsName: string;
  /** the tier the bonus is for, when there is one */
  tier?: string;
}

/**
 * About how many points the stay earns: what was paid, in the programme's currency, times its base rate plus the
 * tier bonus. Rounded to the nearest 100. null when the programme or price can't be estimated.
 */
export async function estimatePoints(
  h: Pick<Hotel, 'brand' | 'name'> & Partial<Hotel>,
  price: { amount: number; currency: string } | null,
  status: LoyaltyStatus | null,
): Promise<PointsEstimate | null> {
  const p = programmeForHotel(h);
  if (!p || !price || !p.tiers) return null;
  const rule = earnRule(p, h);
  if (!rule) return null;
  let amount: number | null = price.amount;
  if (price.currency !== rule.currency) {
    const fx = await loadAllFx();
    amount = convert(price.amount, price.currency, rule.currency, fx);
  }
  if (amount == null || !(amount > 0)) return null;
  const tierIdx = status?.tier ? Math.max(0, p.tiers.indexOf(status.tier)) : 0;
  const perUnit = rule.perTier ? rule.perTier[tierIdx] ?? rule.base : rule.base * (1 + (rule.bonus?.[tierIdx] ?? 0));
  const points = Math.round((amount * perUnit) / 100) * 100;
  if (!(points > 0)) return null;
  return { points, pointsName: p.pointsName || `${p.name} points`, tier: tierIdx > 0 ? p.tiers[tierIdx] : undefined };
}
