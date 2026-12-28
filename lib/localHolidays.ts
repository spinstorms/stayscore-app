/**
 * Holidays and big local events, by country and place, for "A year of prices". Nothing from React Native, so node can test it.
 * Fixed days repeat every year. Days set by the moon are only given for the years that were looked up (Dec 2026): add the
 * next year's when they are published. `about` = still an estimate, or a season rather than a set day.
 */
// @ts-ignore node's test runner needs the .ts ending; Metro and tsc resolve it either way
import { onWeekday } from './dateLimits.ts';
// @ts-ignore
import { addDays, easter, orthodoxEaster, weekday } from './priceDates.ts';

export interface LocalHoliday {
  /** an i18n key */
  name: string;
  from: string;
  to: string;
  about?: boolean;
  /** fills hotels, so it may be given as the reason a week is dear */
  pull?: boolean;
}

type Span = [from: string, to: string];
const LUNAR: Record<number, string> = { 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-03' };
const NYEPI: Record<number, string> = { 2027: '2027-03-08', 2028: '2028-03-26' };
const GALUNGAN: Record<number, string[]> = { 2027: ['2027-01-13', '2027-08-11'], 2028: ['2028-03-08', '2028-10-04'] };
const KRATHONG: Record<number, string> = { 2027: '2027-11-14' };
const VEGETARIAN: Record<number, Span> = { 2027: ['2027-09-30', '2027-10-08'] };
const RAMADAN: Record<number, Span> = { 2027: ['2027-02-08', '2027-03-08'] };
const EID_FITR: Record<number, Span> = { 2027: ['2027-03-09', '2027-03-12'] };
const EID_ADHA: Record<number, Span> = { 2027: ['2027-05-16', '2027-05-19'] };
const HOLI: Record<number, Span> = { 2027: ['2027-03-22', '2027-03-23'] };
const DIWALI: Record<number, string> = { 2027: '2027-10-29' };
const CHUSEOK: Record<number, Span> = { 2027: ['2027-09-14', '2027-09-16'] };
const CANNES: Record<number, Span> = { 2027: ['2027-05-11', '2027-05-22'] };
const GRAND_PRIX: Record<number, [RegExp, string, string][]> = {
  2027: [
    [/monaco|monte.carlo/, '2027-06-04', '2027-06-06'],
    [/singapore/, '2027-10-08', '2027-10-10'],
    [/las vegas/, '2027-11-18', '2027-11-20'],
    [/doha|lusail/, '2027-12-03', '2027-12-05'],
    [/abu dhabi/, '2027-12-10', '2027-12-12'],
  ],
};

export const isBali = (p: { location: string; country: string }) =>
  p.country === 'Indonesia' && /bali|ubud|seminyak|canggu|uluwatu|jimbaran|nusa dua|payangan/i.test(p.location);

export function localHolidays(p: { location: string; country: string }, years: number[]): LocalHoliday[] {
  const c = p.country.toLowerCase();
  const loc = p.location.toLowerCase();
  const out: LocalHoliday[] = [];
  for (const y of years) {
    const full = (d: string) => (d.length === 5 ? `${y}-${d}` : d);
    const add = (name: string, from?: string, to = from, more: { about?: boolean; pull?: boolean } = {}) => {
      if (from && to) out.push({ name, from: full(from), to: full(to), ...more });
    };
    const span = (name: string, s: Span | undefined, more: { about?: boolean; pull?: boolean } = {}) => add(name, s?.[0], s?.[1], more);
    const pull = { pull: true };
    const about = { about: true };
    const both = { about: true, pull: true };

    if (/thailand/.test(c)) {
      add('Songkran', '04-13', '04-15', pull);
      add('Loy Krathong', KRATHONG[y], KRATHONG[y], about);
      if (/phuket/.test(loc)) span('Vegetarian Festival', VEGETARIAN[y], about);
    }
    if (isBali(p)) {
      add('Nyepi', NYEPI[y]);
      for (const g of GALUNGAN[y] ?? []) add('Galungan and Kuningan', g, addDays(g, 10));
    } else if (/indonesia|malaysia|emirates|^uae$|saudi|qatar|oman|bahrain|kuwait|jordan|egypt|morocco|t[uü]rk/.test(c)) {
      if (!/indonesia|malaysia/.test(c)) span('Ramadan', RAMADAN[y], about);
      span('Eid al-Fitr', EID_FITR[y], both);
      span('Eid al-Adha', EID_ADHA[y], both);
    }
    if (/emirates|^uae$/.test(c)) add('National Day', '12-02', '12-03');
    if (/vietnam/.test(c)) {
      if (LUNAR[y]) add('Tet', addDays(LUNAR[y], -2), addDays(LUNAR[y], 4), pull);
      add('National Day', '09-02');
    }
    if (/^china$|hong kong|macau|taiwan|singapore|malaysia|korea/.test(c) && LUNAR[y]) add('Lunar New Year', LUNAR[y], addDays(LUNAR[y], 2), pull);
    if (/^china$/.test(c)) add('October holiday week', '10-01', '10-07', pull);
    if (/singapore/.test(c)) add('National Day', '08-09');
    if (/korea/.test(c)) span('Chuseok', CHUSEOK[y], pull);
    if (/japan/.test(c)) {
      if (/kyoto|tokyo|osaka|nara|hakone|nagoya|kanazawa/.test(loc)) add('Cherry blossom', '03-20', '04-12', both);
      add('Golden Week', '04-29', '05-05', pull);
      add('Obon', '08-13', '08-16', pull);
      if (/kyoto|nara|hakone|nikko|kanazawa/.test(loc)) add('Autumn leaves', '11-05', '12-05', both);
    }
    if (/india$/.test(c)) {
      span('Holi', HOLI[y]);
      add('Diwali', DIWALI[y], DIWALI[y], pull);
    }
    if (/cambodia/.test(c)) add('Khmer New Year', '04-14', '04-16', pull);
    if (/laos/.test(c)) add('Lao New Year', '04-14', '04-16', pull);
    for (const [re, a, b] of GRAND_PRIX[y] ?? []) if (re.test(loc) || re.test(c)) add('Grand Prix', a, b, pull);

    const e = /greece|cyprus|montenegro|serbia|romania|bulgaria|georgia/.test(c)
      ? orthodoxEaster(y)
      : /united kingdom|ireland|italy|spain|portugal|france|germany|austria|switzerland|netherlands|belgium|malta|croatia|poland|hungary|czech|slovakia|denmark|sweden|norway|finland|mexico|brazil|argentina|chile|peru|colombia|costa rica|panama|ecuador|philippines|australia|new zealand|south africa|canada|united states|^usa$|bahamas|jamaica|barbados|dominican|st\. lucia|grenada/.test(c)
        ? easter(y)
        : '';
    if (e) add('Easter', addDays(e, -2), addDays(e, 1), pull);
    if (/brazil/.test(c)) add('Carnival', addDays(easter(y), -51), addDays(easter(y), -47), pull);
    if (/venice/.test(loc)) add('Carnival', addDays(easter(y), -57), addDays(easter(y), -47), both);
    if (/france/.test(c)) add('Bastille Day', '07-14');
    if (/cannes/.test(loc)) span('Cannes Film Festival', CANNES[y], pull);
    if (/italy/.test(c)) add('Ferragosto', '08-15');
    if (/netherlands/.test(c)) add("King's Day", '04-27');
    if (/mexico/.test(c)) add('Day of the Dead', '11-01', '11-02');
    if (/peru/.test(c) && /cusco|sacred valley|urubamba|machu/.test(loc)) add('Inti Raymi', '06-24', '06-24', pull);
    if (/united states|^usa$/.test(c)) {
      add('Independence Day', '07-04');
      // the fourth Thursday of November
      const d = onWeekday(`${y}-11-22`, 3, weekday, addDays);
      add('Thanksgiving', d, addDays(d, 1));
    }
    if (/canada/.test(c)) add('Canada Day', '07-01');
    if (/australia/.test(c)) add('Australia Day', '01-26');
    if (/munich/.test(loc)) {
      const o = oktoberfest(y);
      add('Oktoberfest', o[0], o[1], pull);
    }
    if (/edinburgh/.test(loc)) add('Edinburgh festivals', '08-06', '08-30', both);
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
}

/** the Saturday after 15 September, to the first Sunday in October (3 October at the earliest) */
export function oktoberfest(y: number): Span {
  const a = onWeekday(`${y}-09-16`, 5, weekday, addDays);
  const b = onWeekday(`${y}-10-01`, 6, weekday, addDays);
  return [a, b < `${y}-10-03` ? `${y}-10-03` : b];
}
