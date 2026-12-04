/**
 * Destination flag for the Live Activity's Dynamic Island ring (approved design, 4 Dec): the regional photo key
 * (thailand, united_kingdom…) to its ISO country code, drawn as the flag emoji. Text, not an image, so it is always
 * sharp and never breaks Apple's Live Activity image-size rule. Wider regions (region_europe…) have no flag.
 */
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
  const iso = ISO[regionKey.replace(/-/g, '_').toLowerCase()];
  if (!iso) return undefined;
  return String.fromCodePoint(...[...iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
