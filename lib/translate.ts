/**
 * On-device translation (build 1.3.4+, free): Apple's Translation framework on iOS 18+, Google ML Kit on Android.
 * Nothing goes to a server. A language may need a one-time download first (Apple asks in its own sheet; Android
 * fetches about 30 MB once). On older builds, older iPhones, the web or Expo Go isTranslateAvailable() is false
 * and callers just keep the English.
 * Results are cached on the phone per language pair, so a taxi card or phrase list opens instantly the next time.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { localLangFor } from './travelExtras';

type NativeTranslate = {
  isAvailable?: () => boolean;
  languageStatus?: (from: string, to: string) => Promise<'installed' | 'supported' | 'unsupported'>;
  translateBatch?: (texts: string[], from: string, to: string, allowDownload: boolean) => Promise<string[] | null>;
};

let cached: NativeTranslate | null | undefined;

function mod(): NativeTranslate | null {
  if (cached !== undefined) return cached;
  if (Platform.OS === 'web') return (cached = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo-modules-core');
    cached = (requireOptionalNativeModule('StayOddsTranslate') as NativeTranslate | null) ?? null;
  } catch {
    cached = null;
  }
  return cached;
}

export function isTranslateAvailable(): boolean {
  const m = mod();
  if (!m?.translateBatch) return false;
  try {
    return m.isAvailable ? Boolean(m.isAvailable()) : true;
  } catch {
    return false;
  }
}

/** 'installed' (works offline now), 'supported' (needs the one-time download) or 'unsupported'. */
export async function translateStatus(to: string, from = 'en'): Promise<'installed' | 'supported' | 'unsupported'> {
  const m = mod();
  if (!m?.languageStatus || !isTranslateAvailable()) return 'unsupported';
  try {
    return (await m.languageStatus(from, to)) ?? 'unsupported';
  } catch {
    return 'unsupported';
  }
}

const CACHE = 'stayodds_tx_v1';
const memo = new Map<string, Record<string, string>>();

async function loadPair(pair: string): Promise<Record<string, string>> {
  const hit = memo.get(pair);
  if (hit) return hit;
  let m: Record<string, string> = {};
  try {
    const raw = await AsyncStorage.getItem(`${CACHE}:${pair}`);
    if (raw) m = JSON.parse(raw) as Record<string, string>;
  } catch {}
  memo.set(pair, m);
  return m;
}

/**
 * Translates several texts at once, in order. null when translation isn't possible (not available, language not
 * supported, or the person said no to Apple's download). allowDownload: false never prompts for a download.
 */
export async function translateMany(texts: string[], to: string, from = 'en', allowDownload = true): Promise<string[] | null> {
  if (!texts.length) return [];
  if (!to || to === from) return texts.slice();
  const m = mod();
  if (!m?.translateBatch || !isTranslateAvailable()) return null;
  const pair = `${from}>${to}`;
  const known = await loadPair(pair);
  const missing = Array.from(new Set(texts.filter((t) => t.trim() && known[t] == null)));
  if (missing.length) {
    let out: string[] | null = null;
    try {
      out = await m.translateBatch(missing, from, to, allowDownload);
    } catch {
      out = null;
    }
    if (!out || out.length !== missing.length) return null;
    missing.forEach((t, i) => {
      if (out![i]) known[t] = out![i];
    });
    AsyncStorage.setItem(`${CACHE}:${pair}`, JSON.stringify(known)).catch(() => undefined);
  }
  return texts.map((t) => known[t] ?? t);
}

/** One text. null when it can't be translated (callers keep the English). */
export async function translate(text: string, to: string, from = 'en', allowDownload = true): Promise<string | null> {
  const out = await translateMany([text], to, from, allowDownload);
  return out ? out[0] : null;
}

// Latin-script countries the taxi card doesn't need (the English name is fine for a driver), but where phrases help.
const PHRASE_LANG: Record<string, string> = {
  france: 'fr', monaco: 'fr', belgium: 'fr', switzerland: 'de', germany: 'de', austria: 'de', spain: 'es', mexico: 'es',
  argentina: 'es', chile: 'es', peru: 'es', colombia: 'es', 'costa rica': 'es', italy: 'it', portugal: 'pt', brazil: 'pt',
  netherlands: 'nl', poland: 'pl', 'czech republic': 'cs', czechia: 'cs', croatia: 'hr', iceland: 'is', denmark: 'da',
  sweden: 'sv', norway: 'no', finland: 'fi', hungary: 'hu', romania: 'ro', ukraine: 'uk', philippines: 'tl',
};

/** The language for the "Local phrases" sheet: the taxi card's local script first, then common Latin-script ones. */
export function phraseLangFor(country?: string | null): string | null {
  return localLangFor(country) ?? PHRASE_LANG[(country ?? '').trim().toLowerCase()] ?? null;
}

const NAMES: Record<string, string> = {
  th: 'Thai', ja: 'Japanese', zh: 'Chinese', ko: 'Korean', ar: 'Arabic', el: 'Greek', ru: 'Russian', vi: 'Vietnamese',
  he: 'Hebrew', km: 'Khmer', lo: 'Lao', si: 'Sinhala', hi: 'Hindi', ka: 'Georgian', hy: 'Armenian', tr: 'Turkish',
  id: 'Indonesian', ms: 'Malay', dv: 'Dhivehi', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian', pt: 'Portuguese',
  nl: 'Dutch', pl: 'Polish', cs: 'Czech', hr: 'Croatian', is: 'Icelandic', da: 'Danish', sv: 'Swedish', no: 'Norwegian',
  fi: 'Finnish', hu: 'Hungarian', ro: 'Romanian', uk: 'Ukrainian', tl: 'Filipino',
};

export function languageName(code: string): string {
  return NAMES[code.split('-')[0]] ?? code.toUpperCase();
}
