/**
 * The colours of the real membership cards (Oliver, 29 Dec 2026: "I know myself as somebody that wants to be proud of
 * my status... incorporate the color into the wallet"). One place for the app's own cards, the tier buttons and the
 * Apple and Google Wallet cards. `bg`: the card's colour, and a second one where the real card changes across or is
 * metallic. `ink`: its writing. Sources and how each was checked: assets/data/status-card-colours.json.
 */
import COLOURS from '../assets/data/status-card-colours.json';

export interface CardColours {
  bg: string[];
  ink: string;
  /** the small words over each value, where the real card has them in another colour */
  label?: string;
  /** the status's own colour where the real card keeps one colour for everyone and shows the status on a band (Thai, Qantas) */
  band?: string;
}
type Tier = CardColours;
const TABLE = COLOURS as unknown as { hotel: Record<string, Record<string, Tier>>; air: Record<string, Record<string, Tier>> };

const light = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const x = parseInt(hex.slice(i, i + 2), 16) / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** how far apart two colours read, 1 to 21 */
export const colourContrast = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

/** a status the traveller typed, or a tier the table doesn't have yet: by the words in its name */
function byName(tier: string): CardColours {
  const n = tier.toLowerCase();
  if (/black|diamond|obsidian/.test(n)) return { bg: ['#1c1c1e', '#3a3a3e'], ink: '#ffffff' };
  if (/titanium|platinum/.test(n)) return { bg: ['#5b6067', '#8b9198'], ink: '#ffffff' };
  if (/gold/.test(n)) return { bg: ['#c9a242', '#e3c677'], ink: '#211908' };
  if (/silver/.test(n)) return { bg: ['#c9cdd2', '#e8eaed'], ink: '#181c22' };
  if (/bronze/.test(n)) return { bg: ['#96603a', '#b98257'], ink: '#ffffff' };
  return { bg: ['#1a366e', '#2c4f97'], ink: '#ffffff' };
}

export function statusColours(kind: 'hotel' | 'air', programme: string, tier?: string | null): CardColours {
  const c = tier ? TABLE[kind][programme]?.[tier] : undefined;
  const own = c ?? byName(tier || '');
  // small labels in the status's colour only where they can be read (Lotte's navy on plum could not, 29 Dec 2026)
  const got = own.label && colourContrast(own.label, own.bg[0]) < 3 ? { ...own, label: undefined } : own;
  // the writing is always readable on the card's main colour
  // (3 to 1: Royal Jordanian's own gold card has cream writing at 3.4)
  if (colourContrast(got.ink, got.bg[0]) >= 3) return got;
  return { bg: got.bg, ink: colourContrast('#ffffff', got.bg[0]) >= colourContrast('#141416', got.bg[0]) ? '#ffffff' : '#141416' };
}
