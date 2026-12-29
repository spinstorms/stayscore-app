/** Well-known sights for the drawn postcard (lib/postcardScene.ts): only ones that really stand there. */

/** the first line whose words are in the hotel's place wins, so a town stands above its country */
const SIGHTS: [RegExp, string, string][] = [
  [/mexico city|ciudad de m/i, 'Mexico City', 'the Palacio de Bellas Artes with its orange dome, purple jacaranda trees, the Popocatepetl volcano far behind, warm sunset'],
  [/bangkok/i, 'Bangkok', 'the spires of Wat Arun beside a wide river, a long wooden boat, palm trees, warm sunset'],
  [/phuket|krabi|phi phi|phang.?nga/i, 'southern Thailand', 'tall limestone cliffs rising from a turquoise bay, a wooden longtail boat on white sand, bright morning sky'],
  [/chiang mai|chiang rai/i, 'northern Thailand', 'a golden temple on a green forest hill, misty mountains, soft morning light'],
  [/samui|phangan|koh tao/i, 'Koh Samui', 'leaning coconut palms over white sand, a wooden longtail boat, calm turquoise sea, bright sky'],
  [/ubud/i, 'Ubud', 'green rice terraces with palm trees, a small stone temple gate, soft morning light'],
  [/\bbali\b|seminyak|uluwatu|nusa dua|jimbaran|canggu/i, 'Bali', 'a tiered temple at the edge of the sea, palm trees, Mount Agung behind, warm sunset'],
  [/maldives/i, 'the Maldives', 'wooden villas on stilts over a turquoise lagoon, palm trees, white sand, bright morning sky'],
  [/seychelles/i, 'the Seychelles', 'smooth granite boulders on a white beach, leaning palm trees, clear turquoise sea, bright sky'],
  [/mauritius/i, 'Mauritius', 'the steep Le Morne mountain above a turquoise lagoon, palm trees, white sand, bright sky'],
  [/bora bora/i, 'Bora Bora', 'Mount Otemanu above a turquoise lagoon, wooden villas on stilts, palm trees, bright sky'],
  [/tokyo/i, 'Tokyo', 'the red and white Tokyo Tower above a city skyline, cherry blossom, Mount Fuji far behind, soft pink dawn'],
  [/kyoto/i, 'Kyoto', 'a tall wooden pagoda on a hill, red maple trees, wooden rooftops, warm evening light'],
  [/hong kong/i, 'Hong Kong', 'a harbour with a red-sailed junk boat, tall towers, green Victoria Peak behind, warm dusk'],
  [/singapore/i, 'Singapore', 'the three towers of Marina Bay Sands, tall steel garden trees, a calm bay, warm dusk'],
  [/shanghai/i, 'Shanghai', 'the Oriental Pearl Tower across the river, old stone riverfront buildings, warm dusk'],
  [/beijing/i, 'Beijing', 'red palace walls and golden roofs of the Forbidden City, green trees, clear morning sky'],
  [/hanoi|ha long|halong/i, 'northern Vietnam', 'limestone islands in a green bay, a wooden boat with brown sails, soft morning mist'],
  [/siem reap|angkor/i, 'Siem Reap', 'the towers of Angkor Wat reflected in a pond, sugar palm trees, orange sunrise'],
  [/dubai/i, 'Dubai', 'the Burj Khalifa above a city skyline, golden desert dunes, warm sunset'],
  [/abu dhabi/i, 'Abu Dhabi', 'the white domes of the Sheikh Zayed Grand Mosque, palm trees, still water, warm sunset'],
  [/marrak/i, 'Marrakech', 'the Koutoubia minaret above terracotta walls, palm trees, snowy Atlas mountains behind, warm sunset'],
  [/istanbul/i, 'Istanbul', 'the domes and minarets of the Blue Mosque above the Bosphorus, a small ferry, warm sunset'],
  [/cairo|giza/i, 'Cairo', 'the pyramids of Giza, palm trees, golden desert, warm sunset'],
  [/cape town/i, 'Cape Town', 'flat-topped Table Mountain above the bay, white houses, pink flowers, bright morning sky'],
  [/\blondon\b(?!.*united states)/i, 'London', 'the Big Ben clock tower beside the Thames, a red double-decker bus on the bridge, soft evening light'],
  [/edinburgh/i, 'Edinburgh', 'Edinburgh Castle on its rock, stone rooftops, green hills, soft morning light'],
  [/\bparis\b/i, 'Paris', 'the Eiffel Tower beside the Seine, a stone bridge, grey zinc rooftops, soft pink dawn'],
  [/\bnice\b|cannes|antibes|cap ferrat|saint-tropez|st tropez|monaco|monte.carlo/i, 'the French Riviera', 'pastel houses above a blue bay, sailing boats, umbrella pines, bright sky'],
  [/\brome\b|\broma\b/i, 'Rome', 'the Colosseum, umbrella pines, terracotta rooftops, warm sunset'],
  [/\bvenice\b(?!.*(california|united states|los angeles))|venezia/i, 'Venice', 'a gondola on the Grand Canal, the white dome of Santa Maria della Salute, warm sunset'],
  [/florence|firenze/i, 'Florence', 'the red dome of the cathedral above terracotta rooftops, cypress trees, green hills, warm sunset'],
  [/amalfi|positano|ravello|sorrento|\bcapri\b/i, 'the Amalfi Coast', 'pastel houses stacked on a cliff above a blue sea, lemon trees, small boats, bright sky'],
  [/\bcomo\b|bellagio|cernobbio/i, 'Lake Como', 'an elegant villa at the edge of a deep blue lake, cypress trees, steep green mountains, soft morning light'],
  [/barcelona/i, 'Barcelona', 'the tall spires of the Sagrada Familia above the city, palm trees, blue sea behind, bright sky'],
  [/madrid/i, 'Madrid', 'the Royal Palace above green gardens, warm stone rooftops, clear evening sky'],
  [/lisbon|lisboa/i, 'Lisbon', 'a yellow tram on a steep street of tiled houses, terracotta rooftops, the river behind, warm light'],
  [/amsterdam/i, 'Amsterdam', 'tall gabled houses along a canal, a small stone bridge, bicycles, soft evening light'],
  [/\bvienna\b|\bwien\b/i, 'Vienna', 'the yellow Schonbrunn Palace above formal gardens, clear morning sky'],
  [/prague|praha/i, 'Prague', 'Charles Bridge over the river, Prague Castle on the hill, red rooftops, soft pink dawn'],
  [/zermatt/i, 'Zermatt', 'the Matterhorn above wooden chalets, pine trees, snow, clear blue sky'],
  [/santorini/i, 'Santorini', 'white houses and blue domes on a cliff above the sea, pink flowers, warm sunset'],
  [/mykonos/i, 'Mykonos', 'white windmills on a hill above a blue bay, white houses, pink flowers, bright sky'],
  [/athens(?!.*united states)/i, 'Athens', 'the Parthenon on its hill, white houses below, olive trees, warm sunset'],
  [/iceland|reykjav/i, 'Iceland', 'a tall waterfall in green cliffs, snowy mountains, clear cold light'],
  [/new york/i, 'New York', 'the Empire State Building above the skyline, the Brooklyn Bridge over the river, warm sunset'],
  [/san francisco(?!.*mexico)/i, 'San Francisco', 'the red Golden Gate Bridge in low fog, green headlands, soft morning light'],
  [/los angeles|beverly hills|santa monica|malibu/i, 'Los Angeles', 'tall thin palm trees along a wide beach, a wooden pier, warm sunset'],
  [/miami/i, 'Miami', 'pastel art deco buildings, palm trees, a wide beach and turquoise sea, bright sky'],
  [/las vegas/i, 'Las Vegas', 'desert mountains behind tall bright towers, palm trees, warm dusk'],
  [/havana/i, 'Havana', 'pastel colonnaded buildings along the sea wall, an old round-shaped car, warm sunset'],
  [/rio de janeiro/i, 'Rio de Janeiro', 'Sugarloaf Mountain above a blue bay, palm trees, a curved beach, warm sunset'],
  [/cusco|machu|sacred valley/i, 'the Andes of Peru', 'the stone terraces of Machu Picchu, steep green mountains, soft morning mist'],
  [/sydney/i, 'Sydney', 'the white sails of the Opera House, the Harbour Bridge, a blue harbour, bright sky'],
  [/queenstown/i, 'Queenstown', 'a deep blue lake below jagged snowy mountains, pine trees, clear morning light'],
  [/costa rica/i, 'Costa Rica', 'the cone of Arenal volcano above green rainforest, a toucan on a branch, soft morning light'],
  [/st\.? lucia|saint lucia/i, 'Saint Lucia', 'the two steep green Pitons rising from a blue bay, palm trees, a small sailing boat, bright sky'],
  [/hawaii|maui|oahu|kauai|honolulu/i, 'Hawaii', 'steep green mountains above a palm beach, rolling blue surf, warm sunset'],
];

export function sightFor(where: string): { place: string; scene: string } | null {
  const hit = SIGHTS.find(([re]) => re.test(where));
  return hit ? { place: hit[1], scene: hit[2] } : null;
}

/**
 * The big name on the card: the city the drawing is of, not its district ("Ratchaprasong, Bangkok" is Bangkok, 29 Dec 2026).
 * A town with its own line keeps its name ("Ubud, Bali" is Ubud), and a place with no sight keeps the first part, as before.
 */
export function postcardTown(location?: string | null, country?: string | null): string {
  const land = (country || '').trim();
  if (/^(Singapore|Hong Kong|Macau|Monaco)$/i.test(land)) return land;
  const parts = (location || '').split(',').map((x) => x.trim()).filter(Boolean);
  const known = parts.find((x) => x.toLowerCase() !== land.toLowerCase() && sightFor(x));
  return known ?? parts[0] ?? land;
}

export const allSights = SIGHTS;
