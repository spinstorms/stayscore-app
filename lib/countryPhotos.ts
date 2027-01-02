import { Platform } from 'react-native';
import { atLeastVersion } from './nativeVersion';
import { REGIONAL_PHOTO_ASSETS } from './regionalPhotoAssets';

/**
 * A landmark for each country (Oliver 25 Dec: a country's picture must be a place everyone knows, never a random house):
 * the ones bundled in the app, then from 1.7.0 the rest built into the app itself (plugins/withCountryPhotos.js), and on
 * older versions or the web the same photos from the website (uncharted-itinerary-live/scripts/country_photos.py).
 * Every one is a free-licence photo, credited on the page it shows on.
 */
// prettier-ignore
const BUNDLED: Record<string, string> = {"US": "united-states", "IT": "italy", "FR": "france", "ES": "spain", "GB": "united-kingdom", "JP": "japan", "DE": "germany", "MX": "mexico", "TH": "thailand", "CN": "china", "CH": "switzerland", "ID": "indonesia", "GR": "greece", "AT": "austria", "PT": "portugal", "IN": "india", "AU": "australia", "ZA": "south-africa", "AE": "united-arab-emirates", "CA": "canada", "MV": "maldives", "MA": "morocco", "VN": "vietnam", "NZ": "new-zealand", "TR": "turkey", "CR": "costa-rica", "NL": "netherlands", "BR": "brazil", "MO": "macau", "IE": "ireland", "SA": "saudi-arabia", "MY": "malaysia", "CL": "chile", "EG": "egypt", "KR": "south-korea", "PE": "peru", "DO": "dominican-republic", "SG": "singapore", "BE": "belgium", "HR": "croatia", "AR": "argentina", "QA": "qatar", "CZ": "czech-republic", "LK": "sri-lanka", "PL": "poland", "TZ": "tanzania", "NO": "norway", "HK": "hong-kong", "KE": "kenya", "MU": "mauritius", "KH": "cambodia", "HU": "hungary", "PH": "philippines", "JM": "jamaica", "CO": "colombia", "SC": "seychelles", "RU": "russia", "SE": "sweden", "TW": "taiwan", "DK": "denmark", "PF": "french-polynesia", "IS": "iceland", "BT": "bhutan", "RW": "rwanda", "ME": "montenegro"};

type Credit = { author?: string; licence?: string; page?: string };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const CREDITS = require('./countryPhotoCredits.json') as Record<string, Credit>;

export const countryPhotoOnline = (iso: string) => ({ uri: `https://stayodds.com/assets/country-photos/${iso}.jpg` });

/** the photo inside the store app (1.7.0+), or null */
function builtIn(iso: string): { uri: string } | null {
  if (Platform.OS === 'web' || !CREDITS[iso] || !atLeastVersion(1, 7, 0)) return null;
  const file = `country_${iso.toLowerCase()}.jpg`;
  if (Platform.OS === 'android') return { uri: `file:///android_asset/country-photos/${file}` };
  try {
    const { Paths } = require('expo-file-system') as typeof import('expo-file-system');
    return { uri: `${Paths.bundle.uri.replace(/\/?$/, '/')}${file}` };
  } catch {
    return null;
  }
}

const MIDDLE_EAST = new Set(['AE', 'BH', 'IL', 'IQ', 'IR', 'JO', 'KW', 'LB', 'OM', 'PS', 'QA', 'SA', 'SY', 'YE']);
const CARIBBEAN = new Set(['AG', 'AI', 'AN', 'AW', 'BB', 'BL', 'BM', 'BQ', 'BS', 'CU', 'CW', 'DM', 'DO', 'GD', 'GP', 'HT', 'JM', 'KN', 'KY', 'LC', 'MF', 'MQ', 'MS', 'PR', 'SX', 'TC', 'TT', 'VC', 'VG', 'VI']);
const PARTS: [RegExp, string][] = [[/^Europe\//, 'region_europe'], [/^Africa\//, 'region_africa'], [/^America\//, 'region_americas'], [/^(Pacific|Australia)\//, 'region_pacific'], [/^Indian\//, 'region_indian_ocean'], [/^Asia\//, 'region_asia'], [/^Atlantic\//, 'region_europe']];

/**
 * The photo built into the widgets for an airport: its own country's ('united_kingdom'), else the general one for its part of the
 * world ('region_europe'), never a neighbour's (N354: Helsinki could show Stockholm).
 */
export function airportPhotoKey(code?: string | null): string | undefined {
  const { airportCountry, airportTimeZone } = require('./airports') as typeof import('./airports');
  const iso = airportCountry(code), zone = airportTimeZone(code);
  if (iso && BUNDLED[iso]) return BUNDLED[iso].replace(/-/g, '_');
  if (iso && MIDDLE_EAST.has(iso)) return 'region_middle_east';
  if (iso && CARIBBEAN.has(iso)) return 'caribbean';
  return zone ? PARTS.find(([r]) => r.test(zone))?.[1] : undefined;
}

export function countryPhoto(iso: string): number | { uri: string } {
  const k = BUNDLED[iso];
  return k && REGIONAL_PHOTO_ASSETS[k] ? REGIONAL_PHOTO_ASSETS[k] : builtIn(iso) ?? countryPhotoOnline(iso);
}

/** the city itself, where the country's photo shows another one: Big Ben is not in Edinburgh, a Phi Phi beach not in Bangkok */
// prettier-ignore
const CITIES: Record<string, Credit & { file: string }> = {
  PER: { file: 'perth', author: "Balou46", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:AU-perth-pano.jpg" },
  MEL: { file: 'melbourne', author: "-wuppertaler", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:AUS_Melbourne,_Central_Business_District,_Flinders_Street_Station_005.jpg" },
  NCE: { file: 'nice', author: "1001beach", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:Baie_des_Anges_and_Promenade_des_Anglais,_Nice.jpg" },
  MAN: { file: 'manchester', author: "Julius (User:Juliux)", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Manchester_town_hall.jpg" },
  GLA: { file: 'glasgow', author: "W. Bulach", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:00_104_0403_Glasgow_-_Rathaus.jpg" },
  FCO: { file: 'rome', author: "Rabax63", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:PonteSantAngeloRom.jpg" },
  CIA: { file: 'rome', author: "Rabax63", licence: 'CC BY-SA 4.0', page: "https://commons.wikimedia.org/wiki/File:PonteSantAngeloRom.jpg" },
  BCN: { file: 'barcelona', author: "Felix König", licence: 'CC BY 3.0', page: "https://commons.wikimedia.org/wiki/File:Palau_Nacional_Barcelona_Pano_2013.jpg" },
  MAD: { file: 'madrid', author: "Carlos Delgado", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Palacio_de_Comunicaciones_-_47.jpg" },
  IST: { file: 'istanbul', author: "SegLig", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:Istanbul_skyline_03.jpg" },
  SAW: { file: 'istanbul', author: "SegLig", licence: 'CC BY 4.0', page: "https://commons.wikimedia.org/wiki/File:Istanbul_skyline_03.jpg" },
  HND: { file: 'tokyo', author: "Morio", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Skyscrapers_of_Shinjuku_2009_January.jpg" },
  NRT: { file: 'tokyo', author: "Morio", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:Skyscrapers_of_Shinjuku_2009_January.jpg" },
  LAX: { file: 'los-angeles', author: "Nserrano", licence: 'CC BY-SA 3.0', page: "https://commons.wikimedia.org/wiki/File:LA_Skyline_Mountains2.jpg" },
  MIA: { file: 'miami', author: "Mike McBey", licence: 'CC BY 2.0', page: "https://commons.wikimedia.org/wiki/File:Miami_(49471683943).jpg" },
  MUC: { file: 'munich', author: "Diliff", licence: 'CC BY 2.5', page: "https://commons.wikimedia.org/wiki/File:Frauenkirche_Munich_-_View_from_Peterskirche_Tower2.jpg" },
  LYS: { file: 'lyon', author: "Herbert Frank from Wien (Vienna), AT", licence: 'CC BY 2.0', page: 'https://commons.wikimedia.org/wiki/File:Lyon,_an_der_Sa%C3%B4ne,_Cath%C3%A9drale_Saint-Jean-Baptiste_(12.),_hinten_Notre-Dame_de_Fourvi%C3%A8re_(19.)_(41976210304).jpg' },
  HAM: { file: 'hamburg', author: "Dietmar Rabich", licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Hamburg,_Schwedische_Gustaf-Adolfs-Kirche_(und_Elbphilharmonie)_--_2016_--_3171.jpg' },
  GVA: { file: 'geneva', author: "Terragio67", licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:Arc-en-ciel_sur_le_jet_d%27eau_de_Gen%C3%A8ve_-_GT_2025.jpg' },
  TLV: { file: 'tel-aviv', author: "israeltourism from Israel", licence: 'CC BY-SA 2.0', page: 'https://commons.wikimedia.org/wiki/File:Tel_Aviv_Promenade_panoramics.jpg' },
  BKK: { file: 'bangkok', author: "กสิณธร ราชโอรส", licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:(2023)_%E0%B8%A7%E0%B8%B1%E0%B8%94%E0%B8%AD%E0%B8%A3%E0%B8%B8%E0%B8%93%E0%B8%A3%E0%B8%B2%E0%B8%8A%E0%B8%A7%E0%B8%A3%E0%B8%B2%E0%B8%A3%E0%B8%B2%E0%B8%A1%E0%B8%A3%E0%B8%B2%E0%B8%8A%E0%B8%A7%E0%B8%A3%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%A7%E0%B8%B4%E0%B8%AB%E0%B8%B2%E0%B8%A3_%E0%B9%80%E0%B8%82%E0%B8%95%E0%B8%9A%E0%B8%B2%E0%B8%87%E0%B8%81%E0%B8%AD%E0%B8%81%E0%B9%83%E0%B8%AB%E0%B8%8D%E0%B9%88_%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3_(14).jpg' },
  DMK: { file: 'bangkok', author: "กสิณธร ราชโอรส", licence: 'CC BY-SA 4.0', page: 'https://commons.wikimedia.org/wiki/File:(2023)_%E0%B8%A7%E0%B8%B1%E0%B8%94%E0%B8%AD%E0%B8%A3%E0%B8%B8%E0%B8%93%E0%B8%A3%E0%B8%B2%E0%B8%8A%E0%B8%A7%E0%B8%A3%E0%B8%B2%E0%B8%A3%E0%B8%B2%E0%B8%A1%E0%B8%A3%E0%B8%B2%E0%B8%8A%E0%B8%A7%E0%B8%A3%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%A7%E0%B8%B4%E0%B8%AB%E0%B8%B2%E0%B8%A3_%E0%B9%80%E0%B8%82%E0%B8%95%E0%B8%9A%E0%B8%B2%E0%B8%87%E0%B8%81%E0%B8%AD%E0%B8%81%E0%B9%83%E0%B8%AB%E0%B8%8D%E0%B9%88_%E0%B8%81%E0%B8%A3%E0%B8%B8%E0%B8%87%E0%B9%80%E0%B8%97%E0%B8%9E%E0%B8%A1%E0%B8%AB%E0%B8%B2%E0%B8%99%E0%B8%84%E0%B8%A3_(14).jpg' },
  EDI: { file: 'edinburgh', author: "Saffron Blaze", licence: 'CC BY-SA 3.0', page: 'https://commons.wikimedia.org/wiki/File:Edinburgh_Castle_Rock.jpg' },
};
export function cityPhoto(code?: string | null): { uri: string } | null {
  const c = CITIES[(code || '').toUpperCase()];
  return c ? { uri: `https://stayodds.com/assets/places/${c.file}.webp` } : null;
}
export function cityPhotoCredit(code?: string | null): { text: string; page?: string } | null {
  const c = CITIES[(code || '').toUpperCase()];
  return c ? { text: [c.author, c.licence].filter(Boolean).join(', '), page: c.page } : null;
}

/** who took it and the licence, with the page it came from */
export function countryPhotoCredit(iso: string): { text: string; page?: string } | null {
  const k = BUNDLED[iso];
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const c = k ? (require('./regionalPhotoCredits.json') as Record<string, Credit>)[k] : CREDITS[iso];
  return c ? { text: [c.author, c.licence].filter(Boolean).join(', '), page: c.page } : null;
}
