// @ts-ignore node's test runner needs the .ts ending; Metro and tsc resolve it either way
import { bestTime, goodMonths, hotelClimate, type ClimateFile } from './climateMath.ts';
// @ts-ignore node's test runner needs the .ts ending; Metro and tsc resolve it either way
import { extremes, hotelYear, monthRatios, roundPrice, type PriceYearFile } from './priceYearMath.ts';

const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A hotel's year in plain lines for the phone's own AI (Apple Intelligence, Gemini Nano): the usual weather and price in
 * every month, and the months where both are good (Oliver, 27 Dec 2026: "so that Apple Intelligence and Gemini can
 * understand what's going on"). Real figures only; what isn't known is left out. Short: a phone's model reads little.
 */
export function yearFacts(id: string, best: number[], climate: ClimateFile | null, prices: PriceYearFile | null, today: string, money: (gbp: number) => string): string[] {
  const out: string[] = [];
  const c = hotelClimate(climate, id);
  const y = hotelYear(prices, id, today);
  const r = y ? monthRatios(y) : null;
  if (c) out.push(`Usual weather by month (afternoon high, rain in the month): ${M.map((m, i) => `${m} ${Math.round(c.high[i])}°C ${Math.round(c.rain[i])} mm`).join('; ')}`);
  if (c?.sea) out.push(`Usual sea temperature by month: ${M.map((m, i) => `${m} ${c.sea?.[i]}°C`).join('; ')}`);
  if (y && r) {
    const { low, high } = extremes(y, today);
    out.push(`Usual price a night: ${money(roundPrice(y.usual))}. By month: ${r.flatMap((x, i) => (x == null ? [] : [`${M[i]} ${money(roundPrice(y.usual * x))}`])).join('; ')}`);
    out.push(`Cheapest week starts ${low.from}: ${money(roundPrice(low.gbp))} a night. Most expensive week starts ${high.from}: ${money(roundPrice(high.gbp))} a night.`);
  }
  if (c) {
    const b = bestTime(goodMonths(best, c), r);
    if (b) {
      const months = b.months.map((m) => M[m]).join(', ');
      const p = Math.round(Math.abs(b.diff) * 100);
      out.push(b.kind === 'both' ? `Good weather and good price together: ${months}${p ? ` (about ${p}% under the usual price)` : ''}` : b.kind === 'least' ? `Good weather always costs more here; least in: ${months} (about ${p}% over the usual price)` : `Best weather: ${months}`);
    }
  }
  if (out.length) out.push('Weather is the average of past years, not a forecast. Prices are typical, not live quotes.');
  return out;
}
