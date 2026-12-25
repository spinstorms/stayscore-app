import type { Band } from './priceYearMath';
/** below usual, usual, above usual: teal, sand, orange. Told apart by lightness too, and always named in words. */
export function bandColors(isDark: boolean): { bar: Record<Band, string>; text: Record<Band, string> } {
  return isDark
    ? { bar: { low: '#35B39B', usual: '#6A5E52', high: '#F0682F' }, text: { low: '#5FD6BF', usual: '#D8CEC2', high: '#FF9B70' } }
    : { bar: { low: '#1F8C7B', usual: '#E3D8C6', high: '#E8501A' }, text: { low: '#14705F', usual: '#4A423A', high: '#C2410C' } };
}
