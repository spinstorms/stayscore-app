/**
 * Pure-JS number and month formatters.
 * Avoids Hermes -> Apple NSNumberFormatter / libicucore.A.dylib crashes on iOS 27.3 beta
 * during rapid re-renders and foldable traitCollectionDidChange transitions.
 */
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

// 4,000 in English, 4.000 in German, 4 000 in French (Oliver's rule: each language its own). lib/i18n.ts keeps this up to date.
const NBSP = '\u00a0';
const MARKS: Record<string, [string, string]> = { es: ['.', ','], 'pt-BR': ['.', ','], fr: [NBSP, ','], de: ['.', ','], it: ['.', ','], id: ['.', ','] };
let marks: [string, string] = [',', '.'];
export function setNumberLanguage(lang: string) {
  marks = MARKS[lang] ?? [',', '.'];
}

/**
 * "10 to 26 Jul 2027 · 5 hotels · 16 nights": a line that wraps breaks between the facts, never inside a short one
 * ("16 / nights" on the folded Duo). Only short facts: a long one glued together could be wider than its box.
 */
export const wholeFacts = (s: string) =>
  s.includes(' \u00b7 ') ? s.split(' \u00b7 ').map((x) => (x.length <= 14 ? x.replace(/ /g, NBSP) : x)).join(`${NBSP}\u00b7 `) : s;

/** a place as somebody typed it, "koh samui", written as a name: "Koh Samui". Words with a capital already are left alone. */
export const placeName = (s: string) =>
  s !== s.toLowerCase() ? s : s.replace(/(^|[\s-])(\p{L})(\p{L}*)/gu, (m, gap: string, first: string, rest: string, at: number) => (at > 0 && /^(of|and|the|in|de|la|di|da|du|del|sur)$/.test(first + rest) ? m : gap + first.toUpperCase() + rest));

/** English marks whatever the language, for text the on-device AI reads (4.000 would be four to it) */
export const fmtNumEn = (value: number | null | undefined) => write(value, ',', '.');
/** a number as people write it in the app's language */
export const fmtNum = (value: number | null | undefined) => write(value, marks[0], marks[1]);

function write(value: number | null | undefined, thousands: string, point: string): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0';
  const neg = n < 0;
  const abs = Math.round(Math.abs(n) * 1000) / 1000;
  const parts = String(abs).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
  return (neg ? '-' : '') + parts.join(point);
}

export function currentMonthName(): string {
  return MONTHS[new Date().getMonth()] || 'January';
}
