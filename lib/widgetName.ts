/**
 * A hotel's name for widgets, complications and the watches (Oliver 24 Dec: "I don't want anything cut off or missing...
 * or anything with ... in it"). Real names run to 117 letters, which no small widget can hold, so the trailing chain
 * wording goes ("The Wellesley Knightsbridge, a Luxury Collection Hotel, London" is "The Wellesley Knightsbridge") and
 * whatever is left is cut only between words. The app's own pages keep the full name.
 */
export const WIDGET_NAME_MAX = 35;

const DANGLING = /[\s,&+\-–—·|:(]+(?:(?:los|las|san|santa|saint|st\.?|ft\.?|phu|koh|ras|abu|par|and|the|at|of|by|a|an|in|on|de|la|le|du|des|del|della|di|und|am|im|et|y|e|the leading|part)\s*)*$/i;

/**
 * Brand and area, nothing more (Oliver 24 Dec: "you don't need the full name. You just need like the area. Four Seasons
 * Jimbaran for example. InterContinental Phu Quoc"): "Four Seasons Resort Bali at Jimbaran Bay" in "Jimbaran, Bali" is
 * "Four Seasons Jimbaran", "Hyatt Place Bangkok Sukhumvit" is "Hyatt Place Bangkok".
 */
function brandAndArea(s: string, location?: string): string {
  if (!location || s.length <= 22) return s;
  // most local first, as the data writes it ("Jimbaran, Bali")
  const places = location.split(/[,/(]/).map((x) => x.replace(/\)/g, '').trim()).filter((x) => x.length >= 3);
  const at = (place: string) => new RegExp(`(^|[\\s,])${place.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[\\s,]|$)`, 'i').exec(s);
  const found = places.map(at).filter((m): m is RegExpExecArray => !!m);
  if (!found.length) return s;
  const first = found.reduce((x, y) => (y.index < x.index ? y : x));
  let head = s.slice(0, first.index).replace(/[\s,\-–]+$/, '');
  // the area must follow the hotel's own name: "Bangkok Marriott Hotel" and "The Retreat at Blue Lagoon" stay whole
  if (!head || /^(?:the|hotel|le|la|el|das|der|villa|casa)$/i.test(head) || /(?:^|\s)(?:at|of|by|near|de|di|du|in|and|&|do|da)$/i.test(head)) return s;
  const short = head.replace(/\s+(?:resorts?|hotels?)(?:\s*(?:&|and)\s*(?:spa|suites|residences|villas|resorts?))?$/i, '');
  if (short.split(/\s+/).filter((w) => !/^the$/i.test(w)).length >= 2) head = short;
  return `${head} ${found[0][0].replace(/^[\s,]+/, '')}`;
}

/** a chain's name with nothing of the hotel's own after it: here the city has to stay ("The Ritz-Carlton Istanbul") */
const CHAIN_ONLY =
  /^(?:the\s+)?(?:ritz-carlton|st\.? regis|four seasons|omni|mandarin oriental|peninsula|langham|westin|sheraton|w|edition|standard|hoxton|savoy|park hyatt|grand hyatt|hyatt(?: regency| centric| place| house)?|andaz|conrad|hilton|doubletree|waldorf astoria|fairmont|raffles|sofitel|pullman|novotel|mercure|swiss[oô]tel|intercontinental|kimpton|hotel indigo|crowne plaza|holiday inn|regent|six senses|rosewood|aman|banyan tree|anantara|shangri-la|kempinski|jumeirah|oberoi|taj|leela|capella|como|bulgari|bvlgari|nobu|marriott|jw marriott|renaissance|le m[eé]ridien|autograph|aloft|moxy|courtyard|radisson(?: blu| red| collection)?|dorchester|belmond|lodge|palace|grand|ned|datai|chedi|siam|upper house|soho house|hard rock|pan pacific|dusit thani|corinthia|viceroy|thompson|montage|pendry|auberge|one&only|equinox|public|ace|citizenm|mama shelter|nh collection|melia|meli[aá]|iberostar|riu|lopesan)(?:\s+(?:hotel|hotels|resort|residences?|grand|suites?))*$/i;

/** two hotels of one chain in one town that would end up with the same short name: each keeps its own part */
const OWN_PART: Record<string, string> = {
  'Four Seasons Hotel Dubai International Financial Centre': 'Four Seasons DIFC Dubai',
  'Waldorf Astoria Dubai International Financial Centre': 'Waldorf Astoria DIFC Dubai',
  'Waldorf Astoria Dubai Palm Jumeirah': 'Waldorf Astoria Palm Jumeirah',
  'Waldorf Astoria Doha Lusail': 'Waldorf Astoria Lusail',
  'Waldorf Astoria Doha West Bay': 'Waldorf Astoria West Bay Doha',
  "The St. Regis Shenzhen Bao'an": "The St. Regis Bao'an Shenzhen",
  'The Ritz-Carlton Ras Al Khaimah, Al Wadi Desert': 'The Ritz-Carlton Al Wadi Desert',
  'The Ritz-Carlton Ras Al Khaimah, Al Hamra Beach': 'The Ritz-Carlton Al Hamra Beach',
  'The Ritz-Carlton Jakarta, Pacific Place': 'The Ritz-Carlton Pacific Place',
  'The Ritz-Carlton Jakarta, Mega Kuningan': 'The Ritz-Carlton Mega Kuningan',
  'The Ritz-Carlton New York, NoMad': 'The Ritz-Carlton NoMad',
  'The Ritz-Carlton New York, Central Park': 'The Ritz-Carlton Central Park',
  'Katikies Santorini - Pelagos House': 'Katikies Pelagos House',
  'Katikies Santorini - Gea House': 'Katikies Gea House',
  'Four Seasons Hotel New York Downtown': 'Four Seasons Downtown New York',
  'Airelles Saint-Tropez, Pan Dei Palais': 'Airelles Pan Dei Palais',
  'Airelles Saint-Tropez Château de la Messardière': 'Airelles La Messardière',
  'Hyatt House Johannesburg Sandton': 'Hyatt House Sandton',
  'Hyatt House Johannesburg Rosebank': 'Hyatt House Rosebank',
  'JW Marriott Miami Turnberry Resort & Spa': 'JW Marriott Turnberry Miami',
  'JW Marriott Orlando Bonnet Creek Resort & Spa': 'JW Marriott Bonnet Creek',
  'JW Marriott Orlando Grande Lakes': 'JW Marriott Grande Lakes',
  'Aleenta Resort & Spa, Phuket': 'Aleenta Phuket',
  'Aleenta Resort & Spa, Hua-Hin': 'Aleenta Hua-Hin',
  'The Oberoi Beach Resort, Sahl Hasheesh': 'The Oberoi Sahl Hasheesh',
  'The Oberoi Beach Resort, Bali': 'The Oberoi Bali',
  'The Oberoi Beach Resort, Lombok': 'The Oberoi Lombok',
  'The Oberoi Beach Resort, Mauritius': 'The Oberoi Mauritius',
  'THE HIRAMATSU HOTELS & RESORTS Ginoza': 'The Hiramatsu Ginoza',
  'THE HIRAMATSU HOTELS & RESORTS Kashikojima': 'The Hiramatsu Kashikojima',
  'THE HIRAMATSU HOTELS & RESORTS SENGOKUHARA': 'The Hiramatsu Sengokuhara',
  'Blind Tiger Portland – Carleton Street': 'Blind Tiger Carleton Street',
  'Blind Tiger Portland – Danforth Street': 'Blind Tiger Danforth Street',
  'Four Seasons Tented Camp Golden Triangle': 'Four Seasons Golden Triangle',
  'Andaz Costa Rica Resort at Peninsula Papagayo': 'Andaz Papagayo',
  'The Ritz-Carlton Beijing Financial Street': 'The Ritz-Carlton Financial Street',
  'The Ritz-Carlton, Millenia Singapore': 'The Ritz-Carlton Singapore',
  'Four Seasons Hotel Lion Palace St. Petersburg': 'Four Seasons Lion Palace',
  'The State Hermitage Museum Official Hotel': 'The State Hermitage Hotel',
  'Los Poblanos Historic Inn & Organic Farm': 'Los Poblanos',
  "Villa Spalletti Trivelli Dimora d'Epoca": "Villa Spalletti Trivelli",
  'Acqualina Resort & Residences On The Beach': 'Acqualina Resort',
  'Hôtel Restaurant Origines par Adrien Descouls': 'Origines Le Broc',
  'Genießer - & Romantikhotel DAS SCHIFF': 'Romantikhotel Das Schiff',
  'The Hiramatsu Hotels & Resorts Atami': 'The Hiramatsu Atami',
  'Riverview Ranch Retreat & Western Adventures': 'Riverview Ranch Retreat',
  'Hyatt Centric Victoria Harbour Hong Kong': 'Hyatt Centric Victoria Harbour',
  'InterContinental Danang Sun Peninsula Resort': 'InterContinental Danang',
  'Fairmont Chateau Laurier Gold Experience': 'Fairmont Chateau Laurier',
  'The Ritz-Carlton Residences, Waikiki Beach': 'The Ritz-Carlton Waikiki Beach',
  'Fairmont Washington DC Gold Experience': 'Fairmont Washington DC',
  'Althoff Grandhotel Schloss Bensberg': 'Grandhotel Schloss Bensberg',
  'Trump International Hotel & Tower® Chicago': 'Trump International Chicago',
  'Trump International Hotel & Tower New York': 'Trump International New York',
  'Anantara Golden Triangle Elephant Camp & Resort': 'Anantara Golden Triangle',
  'Nickelodeon Hotels & Resorts Punta Cana': 'Nickelodeon Punta Cana',
  'Ansitz Heufler by Norbert Niederkofler': 'Ansitz Heufler',
  'InterContinental Hayman Great Barrier Reef': 'InterContinental Hayman',
  'Radisson Collection Hotel, Magdalena Plaza Sevilla': 'Radisson Collection Sevilla',
};

export function widgetName(full: string, location?: string, max: number = WIDGET_NAME_MAX): string {
  if (OWN_PART[(full || '').trim()]) return OWN_PART[full.trim()];
  let s = (full ?? '').replace(/\s+/g, ' ').trim();
  // "…, a Luxury Collection Hotel, London", "…, An Autograph Collection Resort", "…, A Belmond Hotel": never needed
  const chain = /,\s+(?:an?|part of|member of)\s/i.exec(s);
  if (chain && chain.index >= 4) s = s.slice(0, chain.index).trim();
  // "Mandarin Oriental Pudong, Shanghai" already says where it is: the city after the comma goes (Oliver 24 Dec)
  s = s.replace(/,?\s+by (?:hyatt|hilton|ihg|marriott)$/i, '');
  // "Four Seasons Resort Bali at Jimbaran Bay" is "Four Seasons Jimbaran Bay"
  const local = s.match(/^(.+?)\s+(?:Resort|Hotel)(?:\s+[^,]+?)?\s+at\s+(?:the\s+)?(.+)$/i) || s.match(/^(Omni)\s+.+?\s+at\s+(.+)$/i);
  if (s.length > 22 && local && CHAIN_ONLY.test(local[1])) s = `${local[1]} ${local[2]}`;
  s = s.replace(/^(Four Seasons)\s+(?:Resort|Hotel)\s+(?=\S+)/i, '$1 ');
  const comma = s.lastIndexOf(', ');
  if (s.length > 24 && comma > 0 && !CHAIN_ONLY.test(s.slice(0, comma).trim())) s = s.slice(0, comma).trim();
  s = brandAndArea(s, location);
  // the general words at the end go from a long name: "The Oberoi Vindhyavilas Wildlife Resort" is "The Oberoi Vindhyavilas"
  const TAIL = /[\s,]+(?:&\s+|and\s+|\+\s+)?(?:resorts?|hotels?|spa|wildlife|family|luxury|nature|private|boutique|beach|golf|suites?|residences?|villas?|palace|all[- ]inclusive|adults only|collection|wellness|retreat|convention|conference|cent(?:er|re))$/i;
  const plain = () => {
    while (s.length > 28 && TAIL.test(s)) {
      const next = s.replace(TAIL, '').replace(/[\s,&\-–]+$/, '');
      if (next.replace(/^the\s+/i, '').split(' ').length < 2 || /(?:\b(?:grand|royal)|&\s+\S+)$/i.test(next)) break;
      s = next;
    }
  };
  plain();
  s = s.replace(/[\s,&\-–]+$/, '');
  if (s.length <= max) return s;
  const cut = (re: RegExp) => {
    const m = re.exec(s);
    if (s.length > max && m && m.index >= 6 && s.slice(0, m.index).trim().includes(' ')) s = s.slice(0, m.index).trim();
  };
  // "…, Tapestry Collection by Hilton", "…, Curio Collection"
  cut(/,\s+[^,]*\b(?:collection|by (?:hilton|marriott|hyatt|ihg|accor))\b/i);
  cut(/\s+\([^)]*\)?.*$/);
  cut(/\s+[–—|·]\s+/);
  cut(/\s+-\s+/);
  // "DoubleTree by Hilton Bodrum Isil Club" is "DoubleTree Bodrum Isil Club"
  if (s.length > max) s = s.replace(/\s+by\s+(?:hilton|marriott|hyatt|ihg|accor|sheraton|wyndham|radisson|anantara)\b/i, '');
  // a brand on its own says nothing, so "The Ritz-Carlton, Dubai International Financial Centre" keeps its "Dubai"
  while (s.length > max && s.lastIndexOf(',') >= 20) s = s.slice(0, s.lastIndexOf(',')).trim();
  cut(/(?<=\S+\s+\S+\s+\S+)\s+by\s+\S+.*$/i);
  // the general words, from the end: "Four Seasons Maldives at Landaa Giraavaru"
  for (const w of [/\s+&\s+(?:spa|suites|residences|villas)\b/i, /\s+(?:and|&)\s+(?:residences|suites|spa)\b/i, /\s+(?:resort|hotel)(?:\s+(?:&|and)\s+spa)?(?=\s|,|$)/i]) if (s.length > max) s = s.replace(w, '');
  plain();
  if (s.length > max) {
    const words = s.split(' ');
    while (words.length > 1 && words.join(' ').length > max) words.pop();
    s = words.join(' ').replace(DANGLING, '');
  }
  return s;
}

const NAME_KEYS = new Set(['name', 'hotelName', 'hotel']);
/** the snapshot every widget and watch reads, with each hotel's name in its widget form (a trip's own name comes through untouched unless it is very long) */
export function withWidgetNames<T>(o: T): T {
  if (Array.isArray(o)) return o.map((x) => withWidgetNames(x)) as T;
  if (!o || typeof o !== 'object') return o;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o as Record<string, unknown>)) out[k] = typeof v === 'string' ? (NAME_KEYS.has(k) ? widgetName(v, k === 'name' && typeof (o as { location?: unknown }).location === 'string' ? (o as { location?: string }).location : undefined) : v) : withWidgetNames(v);
  return out as T;
}
