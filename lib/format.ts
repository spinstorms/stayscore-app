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

export function fmtNum(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '0';
  const neg = n < 0;
  const abs = Math.abs(n);
  const parts = String(abs).split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (neg ? '-' : '') + parts.join('.');
}

export function currentMonthName(): string {
  return MONTHS[new Date().getMonth()] || 'January';
}
