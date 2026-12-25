/**
 * What a late or cancelled flight could be worth under the UK's rules (UK261) and the EU's (Regulation 261/2004).
 * Checked 25 Dec 2026: the EU's new rules only apply from 23 October 2027 and keep the 3 hours and these amounts.
 * It never says money is owed for certain: airlines don't pay for things outside their control (weather, air traffic
 * control strikes). Pure, so it can be tested (lib/__tests__/delayRights.test.ts).
 */
const EU = new Set('AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS NO LI CH GP MQ RE YT GF MF'.split(' '));
const UK = new Set(['GB', 'GG', 'JE', 'IM', 'GI']);

export interface DelayRight {
  rules: 'UK' | 'EU';
  /** "£520", "€600" */
  amount: string;
  /** late by enough already, or how late it has to land */
  due: boolean;
  /** the official page that explains it */
  url: string;
}

export function delayRight(x: {
  fromCountry?: string | null;
  toCountry?: string | null;
  /** two-letter airline code */
  airline?: string | null;
  km?: number | null;
  /** minutes late landing (what it shows now) */
  lateMin?: number | null;
  cancelled?: boolean;
  ukAirlines: Set<string>;
  euAirlines: Set<string>;
}): DelayRight | null {
  const from = (x.fromCountry || '').toUpperCase();
  const to = (x.toCountry || '').toUpperCase();
  const air = (x.airline || '').toUpperCase();
  if (!from || !to || !x.km) return null;
  const isUk = x.ukAirlines.has(air);
  const isEu = x.euAirlines.has(air);
  let rules: 'UK' | 'EU' | null = null;
  // the country you leave from decides first; coming in from anywhere else, it depends on the airline
  if (UK.has(from) && from !== 'GG' && from !== 'JE' && from !== 'IM') rules = 'UK';
  else if (EU.has(from)) rules = 'EU';
  else if (to === 'GB' && (isUk || isEu)) rules = 'UK';
  else if (EU.has(to) && isEu) rules = 'EU';
  else if (EU.has(to) && isUk) rules = 'UK';
  if (!rules) return null;
  const late = x.lateMin ?? 0;
  const long = x.km > 3500 && !(rules === 'EU' && EU.has(from) && EU.has(to));
  // more than 3,500 km and between 3 and 4 hours late: half
  const half = long && !x.cancelled && late >= 180 && late < 240;
  const amount = rules === 'UK' ? (x.km <= 1500 ? '£220' : !long ? '£350' : half ? '£260' : '£520') : x.km <= 1500 ? '€250' : !long ? '€400' : half ? '€300' : '€600';
  return {
    rules,
    amount,
    due: Boolean(x.cancelled) || late >= 180,
    url: rules === 'UK' ? 'https://www.caa.co.uk/passengers-and-public/resolving-travel-problems/delays-and-cancellations/' : 'https://europa.eu/youreurope/citizens/travel/passenger-rights/air/index_en.htm',
  };
}

/** a short claim to paste into the airline's form */
export function claimText(r: DelayRight, f: { flight: string; from: string; to: string; date: string; lateMin?: number | null; cancelled?: boolean; bookingRef?: string }): string {
  const h = Math.floor((f.lateMin ?? 0) / 60);
  const m = (f.lateMin ?? 0) % 60;
  const what = f.cancelled ? 'was cancelled' : `landed ${h} hours${m ? ` ${m} minutes` : ''} late`;
  const law = r.rules === 'UK' ? 'UK261 (Regulation EC 261/2004 as it applies in the UK)' : 'Regulation EC 261/2004';
  return [
    `Flight ${f.flight} from ${f.from} to ${f.to} on ${f.date} ${what}.`,
    f.bookingRef ? `Booking reference: ${f.bookingRef}.` : '',
    `I am claiming compensation of ${r.amount} for each passenger under ${law}.`,
    'If you believe the cause was outside your control, please tell me exactly what it was.',
  ].filter(Boolean).join('\n');
}
