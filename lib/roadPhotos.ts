/**
 * Famous roads for the Road trip pictures (Explore stories ring and the road trip planner before a route exists).
 * Oliver, 11 Dec 2026: "If it's a road trip, it should show Route 66, or famous roads in Thailand", not a hotel.
 * Every photo is freely licensed (Wikimedia Commons); authors, licences and source pages are in
 * assets/images/roads/CREDITS.md. Named on stayodds.com/credits, never on the picture (Oliver, 28 Dec 2026).
 */

export interface RoadPhoto {
  id: string;
  road: string;
  place: string;
  /** country as our hotel list writes it, used to prefer the road in the country being searched or visited */
  country: string;
  /** bundled image (require), about 1600 px wide */
  src: number;
  /** 600 px wide, for the stories ring */
  thumb: number;
  credit: string;
}

export const ROAD_PHOTOS: RoadPhoto[] = [
  {
    id: 'route-66',
    road: 'Route 66',
    place: 'Amboy, California, USA',
    country: 'United States',
    src: require('../assets/images/roads/route-66.jpg'),
    thumb: require('../assets/images/roads/route-66-thumb.jpg'),
    credit: 'Photo: Dietmar Rabich, CC BY-SA 4.0, Wikimedia Commons',
  },
  {
    id: 'big-sur',
    road: 'Pacific Coast Highway',
    place: 'Bixby Creek Bridge, Big Sur, USA',
    country: 'United States',
    src: require('../assets/images/roads/big-sur.jpg'),
    thumb: require('../assets/images/roads/big-sur-thumb.jpg'),
    credit: 'Photo: Diliff, CC BY-SA 3.0, Wikimedia Commons',
  },
  {
    id: 'great-ocean-road',
    road: 'Great Ocean Road',
    place: 'Lorne, Victoria, Australia',
    country: 'Australia',
    src: require('../assets/images/roads/great-ocean-road.jpg'),
    thumb: require('../assets/images/roads/great-ocean-road-thumb.jpg'),
    credit: 'Photo: Diliff, CC BY-SA 3.0, Wikimedia Commons',
  },
  {
    id: 'trollstigen',
    road: 'Trollstigen',
    place: 'Møre og Romsdal, Norway',
    country: 'Norway',
    src: require('../assets/images/roads/trollstigen.jpg'),
    thumb: require('../assets/images/roads/trollstigen-thumb.jpg'),
    credit: 'Photo: W. Bulach, CC BY-SA 4.0, Wikimedia Commons',
  },
  {
    id: 'atlantic-ocean-road',
    road: 'Atlantic Ocean Road',
    place: 'Møre og Romsdal, Norway',
    country: 'Norway',
    src: require('../assets/images/roads/atlantic-ocean-road.jpg'),
    thumb: require('../assets/images/roads/atlantic-ocean-road-thumb.jpg'),
    credit: 'Photo: Clementp.fr, CC BY-SA 4.0, Wikimedia Commons',
  },
  {
    id: 'transfagarasan',
    road: 'Transfăgărășan',
    place: 'Făgăraș Mountains, Romania',
    country: 'Romania',
    src: require('../assets/images/roads/transfagarasan.jpg'),
    thumb: require('../assets/images/roads/transfagarasan-thumb.jpg'),
    credit: 'Photo: Livin4wheel (Unsplash), CC0, Wikimedia Commons',
  },
  {
    id: 'stelvio',
    road: 'Stelvio Pass',
    place: 'Italian Alps',
    country: 'Italy',
    src: require('../assets/images/roads/stelvio.jpg'),
    thumb: require('../assets/images/roads/stelvio-thumb.jpg'),
    credit: 'Photo: kallerna, CC BY-SA 4.0, Wikimedia Commons',
  },
  {
    id: 'doi-inthanon',
    road: 'Doi Inthanon road',
    place: 'Chiang Mai, Thailand',
    country: 'Thailand',
    src: require('../assets/images/roads/doi-inthanon.jpg'),
    thumb: require('../assets/images/roads/doi-inthanon-thumb.jpg'),
    credit: 'Photo: Apicha.t, CC BY-SA 3.0, Wikimedia Commons',
  },
  {
    id: 'chapmans-peak',
    road: "Chapman's Peak Drive",
    place: 'Cape Town, South Africa',
    country: 'South Africa',
    src: require('../assets/images/roads/chapmans-peak.jpg'),
    thumb: require('../assets/images/roads/chapmans-peak-thumb.jpg'),
    credit: 'Photo: kallerna, CC BY-SA 4.0, Wikimedia Commons',
  },
  {
    id: 'milford-road',
    road: 'Milford Road',
    place: 'Fiordland, New Zealand',
    country: 'New Zealand',
    src: require('../assets/images/roads/milford-road.jpg'),
    thumb: require('../assets/images/roads/milford-road-thumb.jpg'),
    credit: 'Photo: Atanamir, CC BY-SA 4.0, Wikimedia Commons',
  },
  {
    id: 'amalfi-coast',
    road: 'Amalfi Coast road',
    place: 'Campania, Italy',
    country: 'Italy',
    src: require('../assets/images/roads/amalfi-coast.jpg'),
    thumb: require('../assets/images/roads/amalfi-coast-thumb.jpg'),
    credit: 'Photo: Berthold Werner, CC BY-SA 3.0, Wikimedia Commons',
  },
  {
    id: 'ring-road',
    road: 'Ring Road',
    place: 'Mýrdalur, South Iceland',
    country: 'Iceland',
    src: require('../assets/images/roads/ring-road.jpg'),
    thumb: require('../assets/images/roads/ring-road-thumb.jpg'),
    credit: 'Photo: Jakub Hałun, CC BY 4.0, Wikimedia Commons',
  },
];

/** The phone's time zone as a country we have a road for (Oliver in Reykjavik sees the Ring Road). */
const ZONE_COUNTRY: [RegExp, string][] = [
  [/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Indiana|Kentucky)|^Pacific\/Honolulu/, 'United States'],
  [/^Australia\//, 'Australia'],
  [/^Europe\/Oslo$/, 'Norway'],
  [/^Europe\/Bucharest$/, 'Romania'],
  [/^Europe\/Rome$/, 'Italy'],
  [/^Asia\/Bangkok$/, 'Thailand'],
  [/^Africa\/Johannesburg$/, 'South Africa'],
  [/^Pacific\/Auckland$/, 'New Zealand'],
  [/^Atlantic\/Reykjavik$/, 'Iceland'],
];

const ALIASES: Record<string, string> = { usa: 'United States', us: 'United States', 'united states of america': 'United States' };

function phoneCountry(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    return ZONE_COUNTRY.find(([re]) => re.test(zone))?.[1] ?? null;
  } catch {
    return null;
  }
}

function dayOfYear(d = new Date()): number {
  return Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000);
}

/**
 * Today's road: a road in `country` when we have one (the Explore search, or the route's country), else one in the
 * country the phone is in, else the next road in the list for each day of the year. Two roads in one country take
 * turns by day too.
 */
export function pickRoadPhoto(country?: string | null): RoadPhoto {
  const day = dayOfYear();
  const want = (c?: string | null) => {
    if (!c) return [];
    const k = ALIASES[c.trim().toLowerCase()] ?? c.trim();
    return ROAD_PHOTOS.filter((r) => r.country.toLowerCase() === k.toLowerCase());
  };
  const local = want(country).length ? want(country) : want(phoneCountry());
  const pool = local.length ? local : ROAD_PHOTOS;
  return pool[day % pool.length];
}
