import AsyncStorage from '@react-native-async-storage/async-storage';
import { Appearance } from 'react-native';
import { useEffect, useState } from 'react';

/**
 * The app's own Light / Dark choice (Oliver, 7 Dec 2026), like Apple Books, X and Google Maps: "Automatic" follows the
 * phone, "Light" and "Dark" fix the whole app whatever the phone is set to. Appearance.setColorScheme makes
 * useColorScheme() (and so useThemeColors(), the status bar, sheets, keyboards and date pickers) switch together, on
 * iPhone, iPad and Android alike, with no restart.
 */
export type AppearanceMode = 'system' | 'light' | 'dark' | 'midnight' | 'sunset';
/** The two extra dark looks (7 Dec 2026): Midnight = true black (OLED), Sunset = deep warm brown with amber. */
export type DarkVariant = 'midnight' | 'sunset';

const KEY = 'stayodds_appearance_v1';
let current: AppearanceMode = 'system';
const listeners = new Set<(m: AppearanceMode) => void>();

function apply(m: AppearanceMode) {
  try {
    // 'unspecified' hands control back to the phone ('null' on older React Native)
    Appearance.setColorScheme((m === 'system' ? 'unspecified' : m === 'light' ? 'light' : 'dark') as never);
  } catch {
    try {
      Appearance.setColorScheme((m === 'system' ? null : m === 'light' ? 'light' : 'dark') as never);
    } catch {
      /* very old runtime: the app keeps following the phone */
    }
  }
}

/** Call once at start-up: re-applies the saved choice before the first screen draws (as near as possible). */
export async function restoreAppearance(): Promise<void> {
  try {
    const v = (await AsyncStorage.getItem(KEY)) as AppearanceMode | null;
    if (v === 'light' || v === 'dark' || v === 'midnight' || v === 'sunset') {
      current = v;
      apply(v);
      listeners.forEach((l) => l(v));
    }
  } catch {
    /* keep following the phone */
  }
}

export function getAppearance(): AppearanceMode {
  return current;
}

export function setAppearance(m: AppearanceMode): void {
  current = m;
  apply(m);
  listeners.forEach((l) => l(m));
  AsyncStorage.setItem(KEY, m).catch(() => {});
}

export function useAppearanceMode(): AppearanceMode {
  const [m, setM] = useState(current);
  useEffect(() => {
    listeners.add(setM);
    return () => {
      listeners.delete(setM);
    };
  }, []);
  return m;
}

/** Midnight or Sunset when one is chosen, else null (the normal warm-charcoal Dark). */
export function getDarkVariant(): DarkVariant | null {
  return current === 'midnight' || current === 'sunset' ? current : null;
}

function parse(hex: string): [number, number, number] | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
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
    return Math.round(Math.max(0, Math.min(1, c)) * 255).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

/**
 * Re-tone a dark surface, border or tint for Midnight / Sunset. Light colours (text, scores, logos) are left alone,
 * so only the backgrounds change. Midnight: the base becomes pure black, cards and borders neutral greys a step up.
 * Sunset: every dark surface takes the same deep amber-brown hue.
 */
export function toneFor(variant: DarkVariant | null, hex: string): string {
  if (!variant) return hex;
  const c = parse(hex);
  if (!c) return hex;
  const { h, s, l } = hsl(c);
  if (l >= 0.4) return hex;
  if (variant === 'midnight') {
    const nl = l < 0.085 ? 0 : Math.min(0.4, l - 0.085 + 0.05);
    return toHex(h, s > 0.3 ? s * 0.6 : s * 0.15, nl);
  }
  // sunset: keep strong tints' hue (teal/amber chips), warm everything neutral
  if (s > 0.35 && l > 0.12) return toHex(h, Math.min(s, 0.6), Math.min(0.4, l * 1.05));
  return toHex(0.045, Math.min(0.5, Math.max(s, 0.32)), Math.min(0.4, l * 1.1));
}

/** For fixed dark colours written in components (`isDark ? dkTone("#1E1C1A") : ...`). */
export function dkTone(hex: string): string {
  return toneFor(getDarkVariant(), hex);
}
