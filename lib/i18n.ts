import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { setNumberLanguage } from './format';
import DICT from './i18n-dict.json';

/**
 * The app's languages. English is the source text; the others come from one small dictionary
 * (a few hundred KB at most, built into the app, nothing downloaded). The same dictionary is
 * published with stayodds.com, so the app and the website say the same thing.
 */
export const LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'pt-BR', name: 'Português (Brasil)' },
  { code: 'fr', name: 'Français' },
  { code: 'de', name: 'Deutsch' },
  { code: 'it', name: 'Italiano' },
  { code: 'ar', name: 'العربية', rtl: true },
  { code: 'ja', name: '日本語' },
  { code: 'id', name: 'Bahasa Indonesia' },
  { code: 'fa', name: 'فارسی', rtl: true },
  { code: 'zh-Hans', name: '简体中文' },
  { code: 'ko', name: '한국어' },
] as const;
export type Lang = (typeof LANGUAGES)[number]['code'];

const KEY = 'stayodds_language_v1';
const dict = DICT as Record<string, Partial<Record<Lang, string>>>;
let current: Lang = detect();
setNumberLanguage(current);
const listeners = new Set<(l: Lang) => void>();

function match(tag: string | undefined): Lang | null {
  if (!tag) return null;
  const t = tag.toLowerCase();
  if (t.startsWith('pt')) return 'pt-BR';
  if (t.startsWith('zh')) return 'zh-Hans';
  const base = t.split(/[-_]/)[0];
  return (LANGUAGES.find((l) => l.code === base)?.code as Lang) ?? null;
}

/** The phone's own language, if the app speaks it; English otherwise. */
function detect(): Lang {
  try {
    const loc = Intl.DateTimeFormat().resolvedOptions().locale;
    return match(loc) ?? 'en';
  } catch {
    return 'en';
  }
}

/** Hotel text (verdicts, highlights, caveats) translated for stayodds.com, shared with the app. */
let content: Record<string, string> = {};
let contentLang: Lang = 'en';
async function loadContent(l: Lang) {
  memo.clear();
  if (l === 'en') {
    content = {};
    contentLang = 'en';
    return;
  }
  if (contentLang === l) return;
  try {
    // hotel text, plus the website's own wording (labels, templates, video titles), so translation fixes made
    // for stayodds.com reach the app on the next launch without an app update
    const [res, common] = await Promise.all([
      fetch(`https://stayodds.com/assets/i18n/${l}/hotels.json`),
      fetch(`https://stayodds.com/assets/i18n/${l}/common.json`).catch(() => null),
    ]);
    if (!res.ok) return;
    const site = common && common.ok ? ((await common.json().catch(() => ({}))) as Record<string, string>) : {};
    content = { ...site, ...((await res.json()) as Record<string, string>) };
    contentLang = l;
    listeners.forEach((f) => f(current));
  } catch {
    // English hotel text until the translations can be fetched
  }
}

/** Translate an English phrase. `{n}`-style holes are filled from `vars`. */
export function t(en: string, vars?: Record<string, string | number>): string {
  let s =
    current === 'en'
      ? en
      : dict[en]?.[current] ?? (contentLang === current ? content[en.replace(/\s+/g, ' ').trim()] : undefined) ?? en;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}

/** Templates like "{0} reviews" or "Guests rate {0} highest", matched against finished text on screen. */
let tplList: { re: RegExp; key: string; names: string[] }[] | null = null;
function templateList() {
  if (tplList) return tplList;
  tplList = [];
  for (const key of Object.keys(dict)) {
    // only for t(): matched against finished text it turned "Four Seasons Resort and Residences" into two halves
    // (and "{0}, {1} and {2}" half translated whole sentences: "Affordable global و regional")
    if (/^\W*and\W*$/.test(key.replace(/\{\w+\}/g, ''))) continue;
    if (!/\{\w+\}/.test(key) || !/[A-Za-z]{3}/.test(key.replace(/\{\w+\}/g, ''))) continue;
    const parts = key.split(/\{\w+\}/);
    const body = parts.map((p) => p.replace(/[.*+?^$()|[\]\\]/g, '\\$&')).join('(.+?)');
    const names = (key.match(/\{\w+\}/g) || []).map((x) => x.slice(1, -1));
    tplList.push({ re: new RegExp('^' + body + '$'), key, names });
  }
  // longest first, so "{0} guest reviews" wins over "{0} reviews"
  tplList.sort((a, b) => b.key.length - a.key.length);
  return tplList;
}

const memo = new Map<string, string>();
const EDGE = /^([\s↗→←✕›‹»«·•|:\-–—▶★☆✓✗()]*)([\s\S]*?)([\s↗→←✕›‹»«·•|:\-–—▶★☆✓✗()]*)$/;

function lookup(en: string): string | undefined {
  const d = dict[en]?.[current];
  if (d) return d;
  if (contentLang === current) return content[en];
  return undefined;
}

/**
 * Translate any finished English text that is about to be drawn (used by the app-wide Text component), so
 * every label, box and button follows the language without each screen calling t(). Hotel names, numbers
 * and anything without a translation are left as they are.
 */
export function tr(raw: string): string {
  if (current === 'en' || !raw || !/[A-Za-z]{2}/.test(raw)) return raw;
  const hit = memo.get(current + '\u0000' + raw);
  if (hit !== undefined) return hit;
  const lead = raw.match(/^\s*/)![0];
  const tail = raw.match(/\s*$/)![0];
  const s = raw.replace(/\s+/g, ' ').trim();
  let out = lookup(s);
  if (out === undefined) {
    const [, a, core, b] = s.match(EDGE)!;
    const c = core ? lookup(core) : undefined;
    if (c !== undefined) out = a + c + b;
    else if (core) {
      const joined = core.includes(' · ');
      for (const tpl of templateList()) {
        // "90/100 · 5 hotels" is two labels: each is matched on its own below, not swallowed by "{0} hotels"
        if (joined && !tpl.key.includes(' · ')) continue;
        const m = core.match(tpl.re);
        if (!m) continue;
        const t2 = dict[tpl.key]?.[current];
        if (!t2) continue;
        const vals: Record<string, string> = {};
        tpl.names.forEach((n, i) => (vals[n] = m[i + 1] ?? ''));
        out = a + t2.replace(/\{(\w+)\}/g, (_x, n: string) => (n in vals ? tr(vals[n]) : _x)) + b;
        break;
      }
      if (out === undefined) {
        for (const sep of [' · ', ' • ', ' — ', ' | ']) {
          if (core.includes(sep)) {
            const parts = core.split(sep).map((p) => tr(p));
            out = a + parts.join(sep) + b;
            break;
          }
        }
      }
    }
  }
  // a translation that ends in a full-width bracket already closed it
  const res = out === undefined ? raw : lead + out.replace(/）\)/g, '）') + tail;
  if (memo.size > 5000) memo.clear();
  memo.set(current + '\u0000' + raw, res);
  return res;
}

export function getLanguage() {
  return current;
}

/** the language dates are written in: British day and month order in English */
export const dateLocale = () => (current === 'en' ? 'en-GB' : current);

export function isRtl(l: Lang = current) {
  return LANGUAGES.some((x) => x.code === l && 'rtl' in x && x.rtl);
}

/** A figure with its sign ("31°C", "°F") kept together and left to right: Arabic and Farsi turned it round ("C°31"). */
export const keepLtr = (s: string) => (isRtl() ? `\u2066${s}\u2069` : s);

export async function setLanguage(l: Lang) {
  current = l;
  setNumberLanguage(l);
  memo.clear();
  await AsyncStorage.setItem(KEY, l).catch(() => {});
  listeners.forEach((f) => f(l));
  void loadContent(l);
}

/** Loads a saved choice, and re-renders the app when the language changes. */
export function useLanguage() {
  const [lang, setLang] = useState<Lang>(current);
  const [, bump] = useState(0);
  useEffect(() => {
    const f = (l: Lang) => {
      setLang(l);
      bump((x) => x + 1); // hotel text arrived for the same language: draw again
    };
    void loadContent(current);
    listeners.add(f);
    AsyncStorage.getItem(KEY)
      .then((saved) => {
        const l = saved ? match(saved) ?? (saved as Lang) : null;
        if (l && l !== current && LANGUAGES.some((x) => x.code === l)) {
          current = l;
          setNumberLanguage(l);
          listeners.forEach((g) => g(l));
          void loadContent(l);
        }
      })
      .catch(() => {});
    return () => {
      listeners.delete(f);
    };
  }, []);
  return lang;
}
