/**
 * The language a taxi driver reads in each country the app has hotels in (Oliver 11 Dec: "in the country's own
 * language for every country", not only the non-Latin scripts), and a hand-written "Please take me to" line for each,
 * so the taxi card's heading never depends on machine translation.
 *
 * Countries where English is the everyday language (UK, US, Australia, the English-speaking Caribbean and so on) are
 * left out on purpose: localLangFor gives null there and the card stays in English.
 * Codes are the ones OpenStreetMap uses for name:<code> and Nominatim for accept-language.
 */

const LANG: Record<string, string> = {
  // East and South-East Asia
  japan: 'ja', china: 'zh', 'hong kong': 'zh', macau: 'zh', macao: 'zh', taiwan: 'zh', 'south korea': 'ko', korea: 'ko',
  thailand: 'th', vietnam: 'vi', cambodia: 'km', laos: 'lo', malaysia: 'ms', indonesia: 'id', philippines: 'tl',
  mongolia: 'mn',
  // South Asia
  india: 'hi', 'sri lanka': 'si', nepal: 'ne', pakistan: 'ur', bangladesh: 'bn',
  // Middle East and North Africa
  'united arab emirates': 'ar', uae: 'ar', qatar: 'ar', oman: 'ar', 'saudi arabia': 'ar', bahrain: 'ar', kuwait: 'ar',
  jordan: 'ar', egypt: 'ar', morocco: 'ar', tunisia: 'ar', israel: 'he', türkiye: 'tr', turkey: 'tr',
  // Caucasus and Central Asia (Russian is what most Kazakh taxi drivers read)
  georgia: 'ka', armenia: 'hy', azerbaijan: 'az', kazakhstan: 'ru', uzbekistan: 'uz', russia: 'ru', ukraine: 'uk',
  // Europe
  france: 'fr', monaco: 'fr', belgium: 'fr', luxembourg: 'fr', switzerland: 'de', germany: 'de', austria: 'de',
  liechtenstein: 'de', spain: 'es', andorra: 'ca', italy: 'it', portugal: 'pt', netherlands: 'nl', greece: 'el',
  cyprus: 'el', poland: 'pl', 'czech republic': 'cs', czechia: 'cs', slovakia: 'sk', hungary: 'hu', romania: 'ro',
  bulgaria: 'bg', serbia: 'sr', montenegro: 'sr', croatia: 'hr', slovenia: 'sl', estonia: 'et', latvia: 'lv',
  lithuania: 'lt', finland: 'fi', sweden: 'sv', norway: 'no', denmark: 'da', iceland: 'is',
  // Latin America and the Spanish, French and Dutch Caribbean
  mexico: 'es', argentina: 'es', chile: 'es', peru: 'es', colombia: 'es', ecuador: 'es', uruguay: 'es',
  'costa rica': 'es', panama: 'es', guatemala: 'es', honduras: 'es', nicaragua: 'es', cuba: 'es',
  'dominican republic': 'es', 'puerto rico': 'es', brazil: 'pt',
  'french polynesia': 'fr', guadeloupe: 'fr', martinique: 'fr', 'saint barthélemy': 'fr', 'st. barths': 'fr',
  'st barths': 'fr', 'saint martin': 'fr', aruba: 'nl', 'curaçao': 'nl', curacao: 'nl', bonaire: 'nl',
  // Africa and the Indian Ocean
  mauritius: 'fr', senegal: 'fr', benin: 'fr', 'ivory coast': 'fr', "côte d'ivoire": 'fr', mozambique: 'pt',
  tanzania: 'sw',
};

// Countries with more than one language: the city decides (Geneva in French, Lugano in Italian, Montreal in French)
const BY_CITY: Record<string, Array<[RegExp, string]>> = {
  switzerland: [
    [/gen[eè]v|lausanne|montreux|vevey|neuch[aâ]tel|fribourg|sion|crans|verbier|villars|nyon|la chaux|martigny|les diablerets|champ[eé]ry|zinal|grimentz/i, 'fr'],
    [/lugano|locarno|ascona|bellinzona|ticino|morcote|brissago/i, 'it'],
  ],
  belgium: [[/antwerp|antwerpen|bruges|brugge|ghent|gent|leuven|knokke|ostend|oostende|mechelen|hasselt/i, 'nl']],
  canada: [[/montr[eé]al|qu[eé]bec|mont[- ]tremblant|gatineau|charlevoix|la malbaie|sherbrooke/i, 'fr']],
};

/** The local language for the taxi card, or null when English is the local language (or the country isn't known). */
export function localLangFor(country?: string | null, city?: string | null): string | null {
  const c = (country ?? '').trim().toLowerCase();
  const where = (city ?? '').trim();
  if (where && BY_CITY[c]) {
    for (const [re, lang] of BY_CITY[c]) if (re.test(where)) return lang;
  }
  return LANG[c] ?? null;
}

/** Traditional Chinese characters where people read them (Hong Kong, Macau, Taiwan), simplified elsewhere. */
export function usesTraditionalChinese(country?: string | null): boolean {
  return /^(hong kong|macau|macao|taiwan)$/i.test((country ?? '').trim());
}

/** Languages written in Latin letters: the hotel's English or brand name is readable there, so it's never translated. */
const LATIN = new Set([
  'fr', 'de', 'es', 'ca', 'it', 'pt', 'nl', 'pl', 'cs', 'sk', 'hu', 'ro', 'hr', 'sl', 'et', 'lv', 'lt', 'fi', 'sv',
  'no', 'da', 'is', 'tr', 'az', 'uz', 'vi', 'ms', 'id', 'tl', 'sw',
]);

export function isLatinScript(lang: string): boolean {
  return LATIN.has(lang.split('-')[0]);
}

/**
 * "Please take me to" written by hand for every language in the map, so it's always right. Where a language needs a
 * case ending on the place name, the line says "to this address" or "here" instead, so it reads well whatever follows.
 */
const TAKE_ME_TO: Record<string, string> = {
  ja: 'ここまでお願いします',
  zh: '请带我去',
  'zh-Hant': '請帶我去',
  ko: '여기로 가 주세요',
  th: 'กรุณาไปส่งที่',
  vi: 'Làm ơn chở tôi đến',
  km: 'សូមជូនខ្ញុំទៅ',
  lo: 'ກະລຸນາພາຂ້ອຍໄປ',
  ms: 'Tolong hantar saya ke',
  id: 'Tolong antar saya ke',
  tl: 'Pakihatid po ako sa',
  mn: 'Намайг энд хүргэж өгнө үү',
  hi: 'कृपया मुझे यहाँ ले चलिए',
  si: 'කරුණාකර මාව මෙතැනට ගෙන යන්න',
  ne: 'कृपया मलाई यहाँ लैजानुहोस्',
  ur: 'براہ کرم مجھے یہاں لے چلیں',
  bn: 'দয়া করে আমাকে এখানে নিয়ে চলুন',
  ar: 'من فضلك خذني إلى',
  he: 'נא לקחת אותי אל',
  tr: 'Lütfen beni şuraya götürün',
  ka: 'გთხოვთ, წამიყვანეთ აქ',
  hy: 'Խնդրում եմ, տարեք ինձ այստեղ',
  az: 'Zəhmət olmasa, məni bura aparın',
  uz: 'Iltimos, meni shu manzilga olib boring',
  ru: 'Отвезите меня, пожалуйста, по адресу',
  uk: 'Відвезіть мене, будь ласка, за адресою',
  fr: "S'il vous plaît, emmenez-moi à",
  de: 'Bitte bringen Sie mich zu',
  es: 'Por favor, lléveme a',
  ca: "Si us plau, porti'm a",
  it: 'Per favore, mi porti a',
  pt: 'Por favor, leve-me a',
  nl: 'Breng mij alstublieft naar',
  el: 'Παρακαλώ, πηγαίνετέ με εδώ',
  pl: 'Proszę mnie zawieźć pod adres',
  cs: 'Prosím, odvezte mě na adresu',
  sk: 'Prosím, odvezte ma na adresu',
  hu: 'Kérem, vigyen el erre a címre',
  ro: 'Vă rog să mă duceți la',
  bg: 'Моля, закарайте ме до',
  sr: 'Молим вас, одвезите ме до',
  hr: 'Molim vas, odvezite me do',
  sl: 'Prosim, peljite me do',
  et: 'Palun viige mind aadressile',
  lv: 'Lūdzu, aizvediet mani uz šo adresi',
  lt: 'Prašau nuvežti mane šiuo adresu',
  fi: 'Viekää minut tähän osoitteeseen, kiitos',
  sv: 'Kan du köra mig till',
  no: 'Kan du kjøre meg til',
  da: 'Kør mig venligst til',
  is: 'Vinsamlegast keyrðu mig á þetta heimilisfang',
  sw: 'Tafadhali nipeleke hapa',
};

/** The hand-written heading for the taxi card, or null when there isn't one (the card then keeps the English). */
export function takeMeTo(lang: string | null | undefined, country?: string | null): string | null {
  if (!lang) return null;
  if (lang === 'zh' && usesTraditionalChinese(country)) return TAKE_ME_TO['zh-Hant'];
  return TAKE_ME_TO[lang] ?? null;
}

/** Every language in the map has a heading (checked by hand: keep this true when adding a country). */
export const TAXI_LANGS = Array.from(new Set(Object.values(LANG)));
