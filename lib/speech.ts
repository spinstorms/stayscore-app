/**
 * Read text aloud in the local language (taxi card, local phrases), with the phone's own voices (free, offline once
 * the voice is on the phone). expo-speech is in builds from 1.3.6; on older builds speechAvailable() is false and
 * the speaker buttons hide.
 */
import { optionalPackage } from './nativeOptional';
import { usesTraditionalChinese } from './localLanguage';

type SpeechPkg = typeof import('expo-speech');

function speech(): SpeechPkg | null {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return optionalPackage<SpeechPkg>('ExpoSpeech', () => require('expo-speech'));
}

export function speechAvailable(): boolean {
  return speech() != null;
}

/** The region we'd like for a language in a country (Cantonese in Hong Kong, Brazilian Portuguese in Brazil…). */
function preferredLocale(lang: string, country?: string | null): string[] {
  const c = (country ?? '').trim().toLowerCase();
  switch (lang) {
    case 'zh':
      if (/hong kong|macau|macao/.test(c)) return ['zh-HK', 'yue', 'zh-TW'];
      return usesTraditionalChinese(country) ? ['zh-TW', 'zh-HK'] : ['zh-CN'];
    case 'pt':
      return c === 'brazil' ? ['pt-BR', 'pt-PT'] : ['pt-PT', 'pt-BR'];
    case 'es':
      return c === 'spain' ? ['es-ES', 'es-MX'] : ['es-MX', 'es-US', 'es-ES'];
    case 'fr':
      return c === 'canada' ? ['fr-CA', 'fr-FR'] : ['fr-FR', 'fr-CA'];
    case 'no':
      return ['nb-NO', 'no-NO', 'nn-NO'];
    case 'tl':
      return ['fil-PH', 'tl-PH'];
    case 'he':
      return ['he-IL', 'iw-IL'];
    case 'id':
      return ['id-ID', 'in-ID'];
    case 'ar':
      return ['ar-SA', 'ar-AE', 'ar-EG'];
    case 'en':
      return ['en-GB', 'en-US'];
    default:
      return [lang];
  }
}

type Voice = { identifier: string; language: string; quality?: string };
let voices: Voice[] | null = null;
const picks = new Map<string, { language: string; voice?: string } | null>();

/**
 * The voice to use for `lang` in `country`, or null when the phone has none for that language (no button then).
 * When the phone won't list its voices (some Android engines) the language is tried as it is.
 */
export async function voiceFor(lang: string | null | undefined, country?: string | null): Promise<{ language: string; voice?: string } | null> {
  const S = speech();
  if (!S || !lang) return null;
  const key = `${lang}|${country ?? ''}`;
  if (picks.has(key)) return picks.get(key) ?? null;
  const wanted = preferredLocale(lang, country);
  let pick: { language: string; voice?: string } | null = null;
  try {
    if (!voices) voices = ((await S.getAvailableVoicesAsync()) as Voice[]) ?? [];
  } catch {
    voices = [];
  }
  if (!voices.length) {
    pick = { language: wanted[0] };
  } else {
    const norm = (s: string) => s.replace('_', '-').toLowerCase();
    const enhanced = (v: Voice) => (/enhanced|premium/i.test(String(v.quality ?? '')) ? 1 : 0);
    for (const w of wanted) {
      const exact = voices.filter((v) => norm(v.language) === norm(w)).sort((a, b) => enhanced(b) - enhanced(a));
      if (exact.length) {
        pick = { language: exact[0].language, voice: exact[0].identifier };
        break;
      }
    }
    if (!pick) {
      const base = norm(wanted[0]).split('-')[0];
      const any = voices.filter((v) => norm(v.language).split('-')[0] === base).sort((a, b) => enhanced(b) - enhanced(a));
      if (any.length) pick = { language: any[0].language, voice: any[0].identifier };
    }
  }
  picks.set(key, pick);
  return pick;
}

/** Speak `text` (stopping anything already speaking). `onEnd` runs when it finishes or is stopped. */
export function speak(text: string, v: { language: string; voice?: string }, onEnd?: () => void): void {
  const S = speech();
  if (!S || !text.trim()) {
    onEnd?.();
    return;
  }
  try {
    S.stop();
    S.speak(text, {
      language: v.language,
      voice: v.voice,
      rate: 0.88, // a touch slower than normal: it's for someone who wasn't expecting it
      onDone: onEnd,
      onStopped: onEnd,
      onError: () => onEnd?.(),
    });
  } catch {
    onEnd?.();
  }
}

export function stopSpeaking(): void {
  try {
    speech()?.stop();
  } catch {}
}
