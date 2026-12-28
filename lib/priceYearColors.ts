import type { Band } from './priceYearMath';
/** below usual, usual, above usual: teal, sand, orange. Told apart by lightness too, and always named in words. */
/** green is good news, amber is take care (lib/palette.ts); orange stays StayOdds' own */
export function bandColors(isDark: boolean): { bar: Record<Band, string>; text: Record<Band, string> } {
  return isDark
    ? { bar: { low: '#35B39B', usual: '#6A5E52', high: '#E0A04A' }, text: { low: '#5FD6BF', usual: '#D8CEC2', high: '#FFC478' } }
    : { bar: { low: '#0F7A5C', usual: '#E3D8C6', high: '#C47A12' }, text: { low: '#0F7A5C', usual: '#4A423A', high: '#8A4B0A' } };
}
