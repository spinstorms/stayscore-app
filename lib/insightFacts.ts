import { t } from './i18n';
import { monthLong, num1 } from './priceYear';
import type { YearInsightsData } from './siteInsights';
import { showTemp } from './temperature';

/** One interesting thing from Insights, in a sentence, and where in Insights it comes from. */
export type InsightFact = { key: string; id: string; place: string; country: string; text: string; tab: 'prices' | 'weather'; topic?: 'sea' | 'snow' | 'warm' | 'rain' | 'air' };

/** every fact worth a box, from the same numbers the Insights page shows (never worked out again here) */
export function insightFacts(y: YearInsightsData, inches: boolean): InsightFact[] {
  const out: InsightFact[] = [];
  type P = { place: string; country: string; id: string };
  const add = (k: string, x: P, text: string, tab: InsightFact['tab'], topic?: InsightFact['topic']) => out.push({ key: `${k}:${x.id}`, id: x.id, place: x.place, country: x.country, text, tab, topic });
  const n = (x: P) => t(x.place);
  const rain = (mm: number) => (inches ? `${num1(mm / 25.4)} ${t('inches of rain')}` : `${mm} ${t('mm of rain')}`);
  y.ny.slice(0, 8).forEach((x) => add('ny', x, t('{0} costs {1} times its usual price at New Year', { 0: n(x), 1: num1(x.x) }), 'prices'));
  // against the usual price, month by month: not `save`, which sets the rainy months against the dry ones
  y.wx
    ?.map((x) => {
      const p = x.p ?? [];
      const low = Math.min(...p.map((v) => v ?? 0));
      return { ...x, low, m: p.indexOf(low) };
    })
    .filter((x) => x.low <= -20)
    .sort((a, b) => a.low - b.low)
    .slice(0, 24)
    .forEach((x) => add('less', x, t('Hotels in {0} cost {1}% less than usual in {2}', { 0: n(x), 1: -x.low, 2: monthLong(x.m) }), 'prices'));
  // "the Maldives" does not fit these two sentences
  y.sea?.filter((x) => x.place !== 'Maldives').slice(0, 10).forEach((x) => add('sea', x, t('The sea at {0} reaches {1} in {2}', { 0: n(x), 1: showTemp(x.t), 2: monthLong(x.m) }), 'weather', 'sea'));
  y.snow?.forEach((x) => add('snow', x, t('{0} has snow on the ground {1} days a year', { 0: n(x), 1: x.d }), 'weather', 'snow'));
  y.xmas?.filter((x) => x.x === 100).forEach((x) => add('xmas', x, t('{0} has had snow on the ground every Christmas Day since 1991', { 0: n(x) }), 'weather', 'snow'));
  y.clear?.slice(0, 8).forEach((x) => add('clear', x, t('{0} is at its sunniest in {1}: {2}% clear sky', { 0: n(x), 1: monthLong(x.m), 2: x.best }), 'weather', 'air'));
  y.steady?.filter((x) => x.place !== 'Maldives').slice(0, 8).forEach((x) => add('steady', x, t('Afternoons in {0} are {1} to {2} all year round', { 0: n(x), 1: showTemp(x.lo), 2: showTemp(x.hi) }), 'weather', 'warm'));
  y.wet.slice(0, 6).forEach((x) => add('wet', x, t('{0} gets {1} in {2}', { 0: n(x), 1: rain(x.mm), 2: monthLong(x.m) }), 'weather', 'rain'));
  y.light?.filter((x) => x.hi >= 1440).forEach((x) => add('light', x, t('In midsummer the sun never sets in {0}', { 0: n(x) }), 'weather', 'air'));
  y.hot?.slice(0, 6).forEach((x) => add('hot', x, t('Afternoons in {0} reach {1} in {2}', { 0: n(x), 1: showTemp(x.t), 2: monthLong(x.m) }), 'weather', 'warm'));
  return out;
}

/** for a hotel's page: its own place first, then its country, then anywhere */
export function factFor(all: InsightFact[], turn: number, hotel?: { location?: string | null; country?: string | null }, nearOnly = false): InsightFact | null {
  // the hotel's own weather chart is on its page: the area's rain and heat beside it would be a second, slightly different number
  const facts = hotel ? all.filter((f) => !/^(wet|hot|steady):/.test(f.key)) : all;
  if (!facts.length) return null;
  const loc = (hotel?.location ?? '').toLowerCase();
  const near = loc ? facts.filter((f) => loc.includes(f.place.toLowerCase())) : [];
  const home = hotel?.country ? facts.filter((f) => f.country === hotel.country) : [];
  const from = near.length ? near : home.length ? home : nearOnly ? [] : facts;
  if (!from.length) return null;
  return from[turn % from.length];
}
