/**
 * Dark Mode for screens whose styles were written with fixed light colours (Dec 2026).
 * Apple's rule of thumb: dark surfaces get darker as they sit lower, text stays high-contrast (light on dark),
 * tinted backgrounds become deep tints of the same hue, and coloured text is lifted so it still reads.
 * These helpers turn a light colour into its dark-mode partner; colours that already work on dark are left alone.
 */
import { DarkColors, LightColors } from './theme';
import { getDarkVariant, toneFor, type DarkVariant } from './appearance';

const CARD = '#26211D';
const BORDER = '#342B24';
const INK = '#F5F2EC';
const SUB = '#C4B9AD';
const MUTED = '#9A8E82';

function parse(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function hsl([r, g, b]: [number, number, number]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  return { h, s, l };
}
function toHex(h: number, s: number, l: number) {
  const f = (n: number) => {
    const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l);
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}
const chroma = (c: [number, number, number]) => Math.max(...c) - Math.min(...c);
const bright = (c: [number, number, number]) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;

const PALETTE = new Map<string, keyof typeof LightColors>();
(Object.keys(LightColors) as (keyof typeof LightColors)[]).forEach((k) => {
  if (!PALETTE.has(LightColors[k].toUpperCase())) PALETTE.set(LightColors[k].toUpperCase(), k);
});

const SURFACE = new Map<string, keyof typeof LightColors>();
(Object.keys(LightColors) as (keyof typeof LightColors)[]).forEach((k) => {
  if (/Soft|Tint|sand|bg/.test(k) && !SURFACE.has(LightColors[k].toUpperCase())) SURFACE.set(LightColors[k].toUpperCase(), k);
});

/** text and icon colours */
export function dkFg(v: string): string {
  const c = parse(v);
  if (!c) return v;
  const u = v.toUpperCase();
  if (u === LightColors.inkPrimary.toUpperCase()) return INK;
  if (u === LightColors.inkSecondary.toUpperCase()) return SUB;
  if (u === LightColors.inkMuted.toUpperCase()) return MUTED;
  const key = PALETTE.get(u);
  if (key) {
    const d = parse(DarkColors[key]);
    if (d && bright(d) > 0.45) return DarkColors[key];
  }
  const b = bright(c), { h, s, l } = hsl(c);
  if (b >= 0.6) return v;
  if (l < 0.2 || chroma(c) < 60) return b < 0.3 ? INK : b < 0.45 ? SUB : MUTED;
  return toHex(h, Math.min(s, 0.9), Math.max(l, 0.66));
}
/** surfaces */
export function dkBg(v: string): string {
  return toneFor(getDarkVariant(), dkBgBase(v));
}
function dkBgBase(v: string): string {
  const c = parse(v);
  if (!c) return v;
  if (bright(c) < 0.6) return v;
  if (chroma(c) < 24) return CARD;
  const key = SURFACE.get(v.toUpperCase());
  if (key) return DarkColors[key];
  const { h, s } = hsl(c);
  return toHex(h, Math.min(s, 0.45), 0.17);
}
/** borders and hairlines */
export function dkBorder(v: string): string {
  return toneFor(getDarkVariant(), dkBorderBase(v));
}
function dkBorderBase(v: string): string {
  const c = parse(v);
  if (!c || bright(c) < 0.55) return v;
  if (chroma(c) < 24) return BORDER;
  const { h, s } = hsl(c);
  return toHex(h, Math.min(s, 0.4), 0.26);
}

const FG = /^(color|tintColor|textDecorationColor)$/;
const BG = /^(backgroundColor)$/;
const BD = /^border(Top|Bottom|Left|Right)?Color$/;

/** Map a whole StyleSheet-style object to its dark partner. */
export function darkifyStyles<T extends Record<string, any>>(raw: T, variant: DarkVariant | null = null): T {
  const out: Record<string, any> = {};
  for (const name of Object.keys(raw)) {
    const st = raw[name];
    const o: Record<string, any> = {};
    for (const k of Object.keys(st)) {
      const v = st[k];
      o[k] = typeof v !== 'string' ? v : FG.test(k) ? dkFg(v) : BG.test(k) ? toneFor(variant, dkBgBase(v)) : BD.test(k) ? toneFor(variant, dkBorderBase(v)) : v;
    }
    out[name] = o;
  }
  return out as T;
}
export const DARK_TEXT = { ink: INK, sub: SUB, muted: MUTED };

/** darkifyStyles for each dark look, made once per look and kept. */
const _cache = new Map<string, any>();
export function darkStylesFor<T extends Record<string, any>>(id: string, raw: T): T {
  const v = getDarkVariant();
  const key = `${id}:${v ?? 'dark'}`;
  if (!_cache.has(key)) _cache.set(key, darkifyStyles(raw, v));
  return _cache.get(key);
}
