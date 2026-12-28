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
