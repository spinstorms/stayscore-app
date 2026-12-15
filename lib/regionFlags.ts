/**
 * Destination flag for the Live Activity's Dynamic Island ring (approved design, 4 Dec): the regional photo key
 * (thailand, united_kingdom…) to its ISO country code, drawn as the flag emoji. Text, not an image, so it is always
 * sharp and never breaks Apple's Live Activity image-size rule. Wider regions (region_europe…) have no flag.
 */
/** Every country in the world (Oliver 10 Dec: only 69 had flags, hotels are in 144), by name and common aliases. */
const COUNTRY: Record<string, string> = {
  afghanistan: 'AF', aland_islands: 'AX', albania: 'AL', algeria: 'DZ', american_samoa: 'AS', andorra: 'AD',
  angola: 'AO', anguilla: 'AI', antigua: 'AG', antigua_and_barbuda: 'AG', argentina: 'AR', armenia: 'AM',
  aruba: 'AW', australia: 'AU', austria: 'AT', azerbaijan: 'AZ', bahamas: 'BS', bahrain: 'BH', bali: 'ID',
  bangladesh: 'BD', barbados: 'BB', belarus: 'BY', belgium: 'BE', belize: 'BZ', benin: 'BJ', bermuda: 'BM',
  bhutan: 'BT', bolivia: 'BO', bonaire: 'BQ', bora_bora: 'PF', bosnia_and_herzegovina: 'BA', botswana: 'BW',
  brazil: 'BR', british_virgin_islands: 'VG', brunei: 'BN', bulgaria: 'BG', burkina_faso: 'BF', burundi: 'BI',
  cabo_verde: 'CV', cambodia: 'KH', cameroon: 'CM', canada: 'CA', cape_verde: 'CV', caribbean_netherlands: 'BQ',
  cayman_islands: 'KY', central_african_republic: 'CF', chad: 'TD', chile: 'CL', china: 'CN', colombia: 'CO',
  comoros: 'KM', congo: 'CG', cook_islands: 'CK', costa_rica: 'CR', cote_d_ivoire: 'CI', croatia: 'HR', cuba: 'CU',
  curacao: 'CW', cyprus: 'CY', czech_republic: 'CZ', czechia: 'CZ', democratic_republic_of_the_congo: 'CD',
  denmark: 'DK', djibouti: 'DJ', dominica: 'DM', dominican_republic: 'DO', dr_congo: 'CD', east_timor: 'TL',
  ecuador: 'EC', egypt: 'EG', el_salvador: 'SV', england: 'GB', equatorial_guinea: 'GQ', eritrea: 'ER',
  estonia: 'EE', eswatini: 'SZ', ethiopia: 'ET', falkland_islands: 'FK', faroe_islands: 'FO', fiji: 'FJ',
  finland: 'FI', france: 'FR', french_guiana: 'GF', french_polynesia: 'PF', gabon: 'GA', gambia: 'GM', georgia: 'GE',
  germany: 'DE', ghana: 'GH', gibraltar: 'GI', great_britain: 'GB', greece: 'GR', greenland: 'GL', grenada: 'GD',
  guadeloupe: 'GP', guam: 'GU', guatemala: 'GT', guernsey: 'GG', guinea: 'GN', guinea_bissau: 'GW', guyana: 'GY',
  haiti: 'HT', hawaii: 'US', honduras: 'HN', hong_kong: 'HK', hungary: 'HU', iceland: 'IS', india: 'IN',
  indonesia: 'ID', iran: 'IR', iraq: 'IQ', ireland: 'IE', isle_of_man: 'IM', israel: 'IL', italy: 'IT',
  ivory_coast: 'CI', jamaica: 'JM', japan: 'JP', jersey: 'JE', jordan: 'JO', kazakhstan: 'KZ', kenya: 'KE',
  kiribati: 'KI', korea: 'KR', kosovo: 'XK', kuwait: 'KW', kyrgyzstan: 'KG', laos: 'LA', latvia: 'LV', lebanon: 'LB',
  lesotho: 'LS', liberia: 'LR', libya: 'LY', liechtenstein: 'LI', lithuania: 'LT', luxembourg: 'LU', macao: 'MO',
  macau: 'MO', madagascar: 'MG', malawi: 'MW', malaysia: 'MY', maldives: 'MV', mali: 'ML', malta: 'MT',
  marshall_islands: 'MH', martinique: 'MQ', mauritania: 'MR', mauritius: 'MU', mayotte: 'YT', mexico: 'MX',
  micronesia: 'FM', moldova: 'MD', monaco: 'MC', mongolia: 'MN', montenegro: 'ME', montserrat: 'MS', morocco: 'MA',
  mozambique: 'MZ', myanmar: 'MM', namibia: 'NA', nauru: 'NR', nepal: 'NP', netherlands: 'NL', new_caledonia: 'NC',
  new_zealand: 'NZ', nicaragua: 'NI', niger: 'NE', nigeria: 'NG', north_korea: 'KP', north_macedonia: 'MK',
  northern_ireland: 'GB', northern_mariana_islands: 'MP', norway: 'NO', oman: 'OM', pakistan: 'PK', palau: 'PW',
  palestine: 'PS', panama: 'PA', papua_new_guinea: 'PG', paraguay: 'PY', peru: 'PE', philippines: 'PH', poland: 'PL',
  portugal: 'PT', puerto_rico: 'PR', qatar: 'QA', reunion: 'RE', romania: 'RO', russia: 'RU', rwanda: 'RW',
  saint_barth: 'BL', saint_barthelemy: 'BL', saint_kitts_and_nevis: 'KN', saint_lucia: 'LC', saint_martin: 'MF',
  saint_vincent_and_the_grenadines: 'VC', samoa: 'WS', san_marino: 'SM', sao_tome_and_principe: 'ST',
  saudi_arabia: 'SA', scotland: 'GB', senegal: 'SN', serbia: 'RS', seychelles: 'SC', sierra_leone: 'SL',
  singapore: 'SG', sint_maarten: 'SX', slovakia: 'SK', slovenia: 'SI', solomon_islands: 'SB', somalia: 'SO',
  south_africa: 'ZA', south_korea: 'KR', south_sudan: 'SS', spain: 'ES', sri_lanka: 'LK', st_barth: 'BL',
  st_barths: 'BL', st_kitts_and_nevis: 'KN', st_lucia: 'LC', st_martin: 'MF', st_vincent_and_the_grenadines: 'VC',
  sudan: 'SD', suriname: 'SR', sweden: 'SE', switzerland: 'CH', syria: 'SY', tahiti: 'PF', taiwan: 'TW',
  tajikistan: 'TJ', tanzania: 'TZ', thailand: 'TH', the_bahamas: 'BS', timor_leste: 'TL', togo: 'TG', tonga: 'TO',
  trinidad_and_tobago: 'TT', tunisia: 'TN', turkey: 'TR', turkiye: 'TR', turkmenistan: 'TM', turks_and_caicos: 'TC',
  turks_and_caicos_islands: 'TC', tuvalu: 'TV', u_s_virgin_islands: 'VI', uae: 'AE', uganda: 'UG', uk: 'GB',
  ukraine: 'UA', united_arab_emirates: 'AE', united_kingdom: 'GB', united_states: 'US',
  united_states_of_america: 'US', uruguay: 'UY', us_virgin_islands: 'VI', usa: 'US', uzbekistan: 'UZ', vanuatu: 'VU',
  vatican_city: 'VA', venezuela: 'VE', vietnam: 'VN', virgin_islands_uk: 'VG', virgin_islands_us: 'VI', wales: 'GB',
  western_sahara: 'EH', yemen: 'YE', zambia: 'ZM', zanzibar: 'TZ', zimbabwe: 'ZW',
};

const ISO: Record<string, string> = {
  argentina: 'AR', australia: 'AU', austria: 'AT', belgium: 'BE', bhutan: 'BT', botswana: 'BW', brazil: 'BR',
  cambodia: 'KH', canada: 'CA', chile: 'CL', china: 'CN', colombia: 'CO', costa_rica: 'CR', croatia: 'HR',
  czech_republic: 'CZ', denmark: 'DK', dominican_republic: 'DO', egypt: 'EG', france: 'FR', french_polynesia: 'PF',
  germany: 'DE', greece: 'GR', hong_kong: 'HK', hungary: 'HU', iceland: 'IS', india: 'IN', indonesia: 'ID',
  bali: 'ID', ireland: 'IE', italy: 'IT', jamaica: 'JM', japan: 'JP', kenya: 'KE', macau: 'MO', malaysia: 'MY',
  maldives: 'MV', mauritius: 'MU', mexico: 'MX', montenegro: 'ME', morocco: 'MA', netherlands: 'NL',
  new_zealand: 'NZ', norway: 'NO', peru: 'PE', philippines: 'PH', poland: 'PL', portugal: 'PT', qatar: 'QA',
  russia: 'RU', rwanda: 'RW', saudi_arabia: 'SA', seychelles: 'SC', singapore: 'SG', south_africa: 'ZA',
  south_korea: 'KR', spain: 'ES', sri_lanka: 'LK', sweden: 'SE', switzerland: 'CH', taiwan: 'TW', tanzania: 'TZ',
  thailand: 'TH', turkey: 'TR', united_arab_emirates: 'AE', united_kingdom: 'GB', united_states: 'US',
  uruguay: 'UY', vietnam: 'VN', bora_bora: 'PF',
};

export function flagForRegion(regionKey?: string | null): string | undefined {
  if (!regionKey) return undefined;
  const k = regionKey.replace(/-/g, '_').toLowerCase();
  const iso = ISO[k] ?? COUNTRY[k];
  if (!iso) return undefined;
  return String.fromCodePoint(...[...iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}

const norm = (s: string) =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z]+/g, '_').replace(/^_+|_+$/g, '');

/** The flag for a country name ("Fiji", "St. Barths", "Turks & Caicos", "USA") or a two-letter code. */
export function flagForCountry(country?: string | null): string | undefined {
  if (!country) return undefined;
  const c = country.trim();
  const iso = /^[A-Z]{2}$/.test(c) ? c : COUNTRY[norm(c)];
  if (!iso) return undefined;
  return String.fromCodePoint(...[...iso].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

/** "Iceland" or "IS" -> "IS" */
export function isoForCountry(country?: string | null): string | undefined {
  if (!country) return undefined;
  const c = country.trim();
  return /^[A-Z]{2}$/.test(c) ? c : COUNTRY[norm(c)];
}

/** the country's own name where this file also lists a place in it (ID is listed as Bali too) */
const NAME: Record<string, string> = {
  ID: 'Indonesia', GB: 'United Kingdom', US: 'United States', PF: 'French Polynesia', AE: 'United Arab Emirates', TZ: 'Tanzania',
  BS: 'Bahamas', AG: 'Antigua and Barbuda', CZ: 'Czechia', KR: 'South Korea', TR: 'Türkiye', MO: 'Macau', BL: 'St Barths',
  KN: 'St Kitts and Nevis', LC: 'St Lucia', MF: 'St Martin', VC: 'St Vincent', TC: 'Turks and Caicos', VG: 'British Virgin Islands',
  VI: 'US Virgin Islands', CV: 'Cape Verde', CI: "Côte d'Ivoire", CD: 'DR Congo', TL: 'Timor-Leste', BQ: 'Bonaire',
};

/** "GB" -> "United Kingdom": the system's own country names, else the name this file knows the code by. */
export function countryName(iso: string): string {
  try {
    const n = new (Intl as unknown as { DisplayNames: new (l: string[], o: { type: string }) => { of: (c: string) => string | undefined } }).DisplayNames(['en'], { type: 'region' }).of(iso);
    if (n && n !== iso) return n;
  } catch { /* older engines: fall through */ }
  if (NAME[iso]) return NAME[iso];
  const k = Object.keys(COUNTRY).find((x) => COUNTRY[x] === iso && x.length > 3);
  return k ? k.split('_').map((w) => (w === 'and' || w === 'of' ? w : w[0].toUpperCase() + w.slice(1))).join(' ') : iso;
}

/** the flag emoji for a two-letter country code */
export function flagEmoji(iso: string): string {
  return String.fromCodePoint(...[...iso.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
